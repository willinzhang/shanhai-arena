// Media belongs to its question card. Pausing or replacing the card invalidates pending callbacks.
const siegeMedia = (() => {
  const labels = {
    listenPicture: '听词选图', listenDialogue: '听对话答题',
    oral: '英语口语', readAloud: '语文朗读', recite: '语文背诵'
  };
  const busyPhases = new Set(['permission', 'recording', 'listening', 'preview', 'grading']);
  const rate = 16000, durationLimit = 30;

  function audioSource(key) {
    if (typeof SIEGE_MEDIA_AUDIO !== 'undefined' && Object.hasOwn(SIEGE_MEDIA_AUDIO, key)) return SIEGE_MEDIA_AUDIO[key];
    return typeof key === 'string' && /^\/api\/siege\/media\/audio\/[A-Za-z0-9_-]+$/.test(key) ? key : '';
  }

  function wav(chunks, length, sampleRate) {
    const samples = new Float32Array(length);
    let offset = 0;
    for (const chunk of chunks) {
      samples.set(chunk, offset);
      offset += chunk.length;
    }
    const ratio = sampleRate / rate;
    const count = Math.min(Math.floor(length / ratio), durationLimit * rate);
    const buffer = new ArrayBuffer(44 + count * 2), view = new DataView(buffer);
    function ascii(at, text) {
      for (let i = 0; i < text.length; i++) view.setUint8(at + i, text.charCodeAt(i));
    }
    ascii(0, 'RIFF');
    view.setUint32(4, buffer.byteLength - 8, true);
    ascii(8, 'WAVE');
    ascii(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, rate, true);
    view.setUint32(28, rate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    ascii(36, 'data');
    view.setUint32(40, count * 2, true);
    for (let i = 0; i < count; i++) {
      // Average the source samples covered by each output frame, including fractional edges.
      const start = i * ratio, end = Math.min(length, (i + 1) * ratio);
      let sum = 0;
      for (let j = Math.floor(start); j < Math.ceil(end); j++)
        sum += samples[j] * (Math.min(end, j + 1) - Math.max(start, j));
      const value = Math.max(-1, Math.min(1, sum / (end - start)));
      view.setInt16(44 + i * 2, Math.round(value * (value < 0 ? 32768 : 32767)), true);
    }
    return new Blob([buffer], {type: 'audio/wav'});
  }
  async function base64(blob) {
    const bytes = new Uint8Array(await blob.arrayBuffer()), segments = [];
    for (let i = 0; i < bytes.length; i += 16384)
      segments.push(String.fromCharCode(...bytes.subarray(i, i + 16384)));
    return btoa(segments.join(''));
  }
  function stopStream(stream) {
    stream?.getTracks().forEach(track => track.stop());
  }
  function microphoneMessage(error) {
    if (error?.name === 'NotAllowedError' || error?.name === 'SecurityError') return '未取得麦克风权限。请在浏览器中允许录音后重试。';
    if (error?.name === 'NotFoundError') return '未找到麦克风，请连接设备后重试。';
    if (error?.name === 'NotReadableError') return '麦克风被占用或无法读取，请检查设备后重试。';
    return '录音中断，请检查麦克风后重试。';
  }

  function mount(container, item, {side = 0, mode, scheduledReview = false, skipLabel = '换普通题', onAnswer, onSkip, onBusy = () => {}}) {
    const listening = item.type === 'listenPicture' || item.type === 'listenDialogue';
    const permitted = mode === 'solo' || mode === 'online';
    const keys = side === 0 ? ['A', 'S', 'D', 'F'] : ['J', 'K', 'L', ';'];
    const panel = document.createElement('section');
    panel.className = 'sq-panel sq-media sq-seat-' + side;
    panel.dataset.sqType = item.type;
    panel.dataset.sqLayout = 'media';
    panel.dataset.sqId = item.id;
    panel.dataset.sqSide = side;
    container.replaceChildren(panel);
    let phase = 'idle', message = '', take = null, playback = null, capture = null, request = null;
    let generation = 0, destroyed = false, plays = 0, heard = false;
    let review = [];
    const current = token => !destroyed && generation === token;
    function change(next, note = '') {
      const wasBusy = busyPhases.has(phase);
      phase = next;
      message = note;
      if (wasBusy !== busyPhases.has(next)) onBusy(!wasBusy);
      if (!destroyed) render();
    }
    function button(action, title, disabled = false) {
      return '<button type="button" data-sm-action="' + action + '"' + (disabled ? ' disabled' : '') + '>' + esc(title) + '</button>';
    }
    function render() {
      panel.dataset.sqLocked = String(phase === 'done');
      const busy = busyPhases.has(phase), locked = phase === 'done';
      let body = '', tip = message;
      if (locked) {
        body = '<dl class="sm-review">' + review.map(([label, text]) => '<div><dt>' + esc(label) + '</dt><dd>' + esc(text) + '</dd></div>').join('') + '</dl>';
      } else if (!permitted) {
        body = '<p>双人同屏共用音频设备，请换一道普通题。</p>';
      } else if (listening) {
        body = '<div class="sm-tools">' + button('listen', phase === 'listening' ? '正在播放…' : '播放录音（剩 ' + (2 - plays) + ' 次）', busy || locked || plays >= 2) + '</div>';
        body += '<div class="sm-choices">' + item.choices.map((choice, i) => {
          const desc = item.choiceLabels?.[i] || choice;
          return '<button type="button" class="' + (item.type === 'listenPicture' ? 'sm-picture' : 'sm-choice') + '" aria-label="' + esc(keys[i] + ' ' + desc) + '" data-sm-index="' + i + '"' +
            (busy || locked || !heard ? ' disabled' : '') + '><kbd>' + keys[i] + '</kbd><span>' + esc(choice) + '</span></button>';
        }).join('') + '</div>';
        if (!tip) tip = heard ? '请选择听到的答案。' : '先听录音，再选择答案。';
      } else {
        if (item.passage) body += '<blockquote lang="' + (item.subject === '英语' ? 'en' : 'zh-CN') + '">' + esc(item.passage) + '</blockquote>';
        body += '<div class="sm-tools">' + (phase === 'recording' ? button('stop', '结束录音') :
          button('record', phase === 'permission' ? '等待麦克风…' : take ? '重新录音' : '开始录音', busy || locked));
        if (take) body += button('preview', phase === 'preview' ? '正在回听…' : '回听', busy || locked) +
          button('submit', phase === 'grading' ? '正在评分…' : '提交评分', busy || locked);
        body += '</div>';
        if (!tip) tip = take ? '录音已就绪，可以回听或提交。' : '最多录 30 秒，录完后可以回听。';
      }
      panel.innerHTML = '<header class="sq-ribbon" role="button" tabindex="0" aria-haspopup="dialog" aria-label="切换题型与布局"><b>' + esc(labels[item.type]) + (scheduledReview ? ' · 错题复习' : '') +
        '</b></header><div class="sq-workspace sm-card"><div class="sm-body"><p class="sm-prompt">' + esc(item.prompt) + '</p>' + body +
        '</div><footer><span class="sm-status" role="status">' + esc(tip) + '</span>' +
        (locked || !skipLabel ? '' : button('skip', skipLabel)) + '</footer></div>';
    }
    function releaseCapture() {
      if (!capture) return;
      const rec = capture;
      capture = null;
      clearTimeout(rec.timer);
      clearInterval(rec.progress);
      if (rec.processor) rec.processor.onaudioprocess = null;
      rec.source?.disconnect();
      rec.processor?.disconnect();
      rec.silent?.disconnect();
      stopStream(rec.stream);
      if (rec.context && rec.context.state !== 'closed') rec.context.close().catch(() => {});
    }
    function releasePlayback() {
      if (!playback) return;
      const {audio, url, timer} = playback;
      playback = null;
      clearTimeout(timer);
      audio.onplaying = audio.onended = audio.onerror = null;
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      if (url) URL.revokeObjectURL(url);
    }
    function suspend() {
      if (destroyed || phase === 'done') return;
      const interrupted = busyPhases.has(phase);
      generation++;
      releaseCapture();
      if (phase === 'listening' && playback?.audio.currentTime > 0) heard = true;
      releasePlayback();
      request?.abort();
      request = null;
      if (interrupted) change('idle', '操作已暂停，可以重试或换题。');
    }
    function visibility() { if (document.hidden) suspend(); }
    function destroy() {
      if (destroyed) return;
      destroyed = true;
      generation++;
      releaseCapture();
      releasePlayback();
      request?.abort();
      take = null;
      if (busyPhases.has(phase)) onBusy(false);
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('pagehide', suspend);
      panel.removeEventListener('click', click);
      panel.remove();
    }
    async function play(preview) {
      if (phase !== 'idle' || !permitted || (preview ? !take : plays >= 2)) return;
      const token = ++generation;
      let counted = false;
      function failed() {
        if (!current(token) || !playback) return;
        if (counted) plays--;
        releasePlayback();
        change('idle', '播放失败，请检查扬声器或耳机后重试。');
      }
      const url = preview ? URL.createObjectURL(take) : null;
      const audio = new Audio(), source = url || audioSource(item.audio);
      playback = {audio, url, timer: setTimeout(failed, 45000)};
      if (!source) { failed(); return; }
      audio.onplaying = () => {
        if (!current(token) || playback?.audio !== audio || counted || preview) return;
        counted = true;
        plays++;
      };
      audio.onended = () => {
        if (!current(token) || playback?.audio !== audio) return;
        releasePlayback();
        if (!preview) { if (!counted) plays++; heard = true; }
        change('idle', preview ? '回听完毕，可提交或重新录音。' : '播放完毕，请选择答案。');
      };
      audio.onerror = failed;
      change(preview ? 'preview' : 'listening', preview ? '正在回听你的录音。' : '正在播放题目录音。');
      try { audio.src = source; await audio.play(); } catch { failed(); }
    }
    function finishTake() {
      const rec = capture;
      if (phase !== 'recording' || !rec) return;
      const sampleRate = rec.context.sampleRate;
      releaseCapture();
      if (rec.length < sampleRate * .3) {
        change('idle', '录音太短，请重新录音。');
        return;
      }
      take = wav(rec.chunks, rec.length, sampleRate);
      change('idle', '已录 ' + (take.size / (2 * rate)).toFixed(1) + ' 秒。可先回听，提交后由通义千问识别评分。');
    }
    async function record() {
      if (!permitted || phase !== 'idle') return;
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!navigator.mediaDevices?.getUserMedia || !Context) {
        change('idle', '此页面无法使用麦克风。请通过 HTTPS 或本机地址打开，或换普通题。');
        return;
      }
      const token = ++generation, rec = {chunks: [], length: 0};
      capture = rec;
      change('permission', '请允许本页使用麦克风。');
      function failed(error) {
        if (!current(token) || capture !== rec) return;
        generation++;
        releaseCapture();
        change('idle', microphoneMessage(error));
      }
      try {
        // Resume during the original user gesture for browsers with audio activation requirements.
        rec.context = new Context();
        const resumed = rec.context.resume().catch(failed);
        const stream = await navigator.mediaDevices.getUserMedia({audio: {channelCount: 1, echoCancellation: true}, video: false});
        if (!current(token)) { stopStream(stream); return; }
        rec.stream = stream;
        await resumed;
        if (!current(token)) return;
        stream.getAudioTracks().forEach(track => track.addEventListener('ended', () => failed(), {once: true}));
        rec.source = rec.context.createMediaStreamSource(stream);
        rec.processor = rec.context.createScriptProcessor(2048, 1, 1);
        rec.silent = rec.context.createGain();
        rec.silent.gain.value = 0;
        const limit = Math.ceil(rec.context.sampleRate * durationLimit);
        rec.processor.onaudioprocess = event => {
          if (!current(token) || capture !== rec || phase !== 'recording') return;
          const frame = event.inputBuffer.getChannelData(0);
          const data = frame.slice(0, Math.min(frame.length, limit - rec.length));
          rec.chunks.push(data);
          rec.length += data.length;
          if (rec.length >= limit) finishTake();
        };
        rec.source.connect(rec.processor);
        rec.processor.connect(rec.silent);
        rec.silent.connect(rec.context.destination);
        const started = performance.now();
        rec.timer = setTimeout(finishTake, durationLimit * 1000);
        rec.progress = setInterval(() => {
          const status = panel.querySelector('.sm-status');
          if (status) status.textContent = '录音中 · ' + Math.floor((performance.now() - started) / 1000) + ' / 30 秒';
        }, 500);
        change('recording', '录音中 · 0 / 30 秒');
      } catch (error) { failed(error); }
    }
    async function getVerdict(index, signal) {
      if (listening && mode === 'solo' && location.protocol === 'file:') {
        const record = typeof SIEGE_OFFLINE_LISTENING !== 'undefined' && SIEGE_OFFLINE_LISTENING[item.id];
        if (!record || !item.choices.includes(record.answer)) return {verdict: 'retry', feedback: '本地缺少此题的答案，请换普通题。'};
        return {verdict: item.choices[index] === record.answer ? 'correct' : 'incorrect', answer: record.answer, script: record.script};
      }
      const data = {questionId: item.id};
      if (listening) data.choice = item.choices[index];
      else data.audioBase64 = await base64(take);
      if (signal.aborted) throw new Error('cancelled');
      const response = await fetch('/api/siege/media/grade', {
        method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(data), signal
      });
      const result = await response.json();
      return response.ok ? result : {verdict: 'retry', feedback: result.feedback};
    }
    async function grade(index) {
      if (!permitted || phase !== 'idle' || (listening ? !heard || !Number.isInteger(index) || index < 0 || index >= item.choices.length : !take)) return;
      const token = ++generation, controller = new AbortController();
      request = controller;
      const timeout = setTimeout(() => controller.abort(), 25000);
      change('grading', '正在提交评分…');
      try {
        const result = await getVerdict(index, controller.signal);
        if (!current(token)) return;
        if (!['correct','incorrect'].includes(result.verdict)) {
          const note = result.feedback || '评分服务暂时无法判定，请重试或换题。';
          change('idle', note);
          return;
        }
        const correct = result.verdict === 'correct';
        const feedback = result.feedback || '';
        const script = Array.isArray(result.script) ? result.script.join('\n') : result.script || '';
        const diffs = Array.isArray(result.diffs) ? result.diffs : [];
        if (script) review.push(['听力原文', script]);
        if (result.transcript) review.push(['识别结果', result.transcript]);
        if (result.answer) review.push(['参考答案', result.answer]);
        if (diffs.length) {
          const notes = diffs.map(d => {
            if (d.kind === 'omission') return '漏读「' + d.expected + '」';
            if (d.kind === 'insertion') return '多读「' + d.actual + '」';
            return (d.kind === 'order' ? '顺序有误' : '读错') + '，读作「' + d.actual + '」，应为「' + d.expected + '」';
          });
          review.push(['逐字对照', notes.join('；')]);
        }
        change('done', (correct ? '答对了。' : '答错了。') + feedback);
        onAnswer({
          correct, id: item.id, stem: item.prompt + (item.passage ? ' ' + item.passage : ''),
          answer: result.answer || '', wrong: correct ? '' : listening ? item.choices[index] : result.transcript || '（未识别）',
          subject: item.subject, grade: item.grade, unit: item.unit, transcript: result.transcript || '',
          feedback, script, diffs
        });
      } catch {
        if (current(token) && phase !== 'done') change('idle', '评分服务未响应，请重试或换题。');
      } finally {
        clearTimeout(timeout);
        if (request === controller) request = null;
      }
    }
    function key(index) {
      if (!permitted || !listening || phase !== 'idle' || !heard || !Number.isInteger(index) || index < 0 || index >= item.choices.length) return false;
      grade(index);
      return true;
    }
    function click(event) {
      const target = event.target.closest('button');
      if (!target || target.disabled || destroyed || phase === 'done') return;
      if (target.dataset.smIndex !== undefined) { key(Number(target.dataset.smIndex)); return; }
      switch (target.dataset.smAction) {
        case 'skip': destroy(); onSkip(); break;
        case 'listen': play(false); break;
        case 'preview': play(true); break;
        case 'record': record(); break;
        case 'stop': finishTake(); break;
        case 'submit': grade(); break;
      }
    }
    panel.addEventListener('click', click);
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('pagehide', suspend);
    render();
    return {key, destroy, suspend};
  }
  return {mount, labels};
})();
