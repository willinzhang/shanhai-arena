// Player profiles belong to this browser. In a network room its first local
// profile always represents the seat assigned by the host, including P2.
const playerPanel = (() => {
  const body = $('#dialogBody');
  let screen = 0;
  let returnScore = null;

  function show(title, content) {
    ++screen;
    dialog(title, `<div class="player-dialog">${content}</div>`, 'players');
    return screen;
  }
  function stillOpen(ticket) {
    return ticket === screen && dlg.open && dialogKind === 'players';
  }
  function owned(side) { return !net.enabled || net.side === side; }
  function localSlot(side) { return net.enabled ? 0 : side; }
  function profileAt(side) {
    return net.enabled ? net.state?.profiles?.[side] : study.active(side);
  }
  function seats() { return solo ? [0] : [0, 1]; }
  function avatar(id) {
    const hero = ROSTER.find(item => item.id === id);
    return hero ? `<img class="player-face" src="${MOTIONS[hero.id].portrait}" alt="">` : '<span class="player-face guest-face" aria-hidden="true">客</span>';
  }
  function small(text) { return `<p class="player-note">${esc(text)}</p>`; }
  function backButton() {
    return returnScore ? '<button class="plain" type="button" data-back-score>返回战报</button>' : '';
  }
  function refresh() {
    const profiles = seats().map(profileAt);
    const host = $('#playerSeats');
    host.innerHTML = seats().map(side => {
      const profile = profiles[side], mine = owned(side);
      return `<button type="button" class="player-seat" data-player-seat="${side}" ${mine ? '' : 'disabled'}>${avatar(profile?.avatar)}<span><small>P${side + 1}${net.enabled && mine ? ' · 我' : ''}</small><strong>${esc(profile?.name || '游客')}</strong></span>${mine ? '<span class="seat-action">切换</span>' : ''}</button>`;
    }).join('');
    host.querySelectorAll('[data-player-seat]').forEach(button => button.onclick = () => pick(+button.dataset.playerSeat));
    const hint = $('#playerRankHint');
    hint.hidden = !net.enabled;
    if (net.enabled) hint.textContent = profiles.every(Boolean) && net.state?.grade ? '本场计入所选年级的周榜' : '双方选择选手和出题年级后，对战可计入周榜';
  }
  function pick(side, after = null) {
    if (phase !== 'lobby' || !owned(side)) return;
    const slot = localSlot(side), current = study.active(slot), saved = study.profiles();
    const taken = !net.enabled && !solo ? study.active(1 - slot)?.key : null;
    const choices = [null, ...saved];
    const rows = choices.map((p, index) => {
      const selected = (p?.key || null) === (current?.key || null), unavailable = p && p.key === taken;
      const label = unavailable ? `P${2 - side} 使用中` : selected ? '当前' : '选择';
      return `<button type="button" class="player-choice" data-profile-index="${index}" ${unavailable ? 'disabled' : ''}>${avatar(p?.avatar)}<b>${esc(p?.name || '游客')}</b><small>${label}</small></button>`;
    }).join('');
    const icons = ROSTER.filter(h=>!h.pack).map((h, i) => `<label class="avatar-option"><input type="radio" name="player-avatar" value="${h.id}" ${i === 0 ? 'checked' : ''}>${avatar(h.id)}<span>${h.name}</span></label>`).join('');
    const ticket = show(`P${side + 1} · 选择选手`, `<div class="profile-choices">${rows}</div>${small('选择昵称可保存个人答题记录。')}<form id="newPlayer" class="player-form"><h3>新建选手</h3><label>昵称<input id="playerNickname" name="nickname" type="text" required autocomplete="off" placeholder="输入昵称"></label><fieldset><legend>头像</legend><div class="avatar-options">${icons}</div></fieldset><p class="player-error" role="alert" hidden></p><button class="goldbtn" type="submit">创建并使用</button></form>`);
    let saving = false;
    async function apply(getPlayer) {
      if (saving) return;
      saving = true;
      const errorBox = body.querySelector('.player-error');
      errorBox.hidden = true;
      try {
        const p = getPlayer();
        await choosePlayer(slot, p?.key || null);
        if (!stillOpen(ticket)) return;
        refresh();
        if (after && p) after(); else closeDialog();
      } catch (err) {
        if (stillOpen(ticket)) { errorBox.textContent = err.message; errorBox.hidden = false; }
      } finally { saving = false; }
    }
    body.querySelectorAll('[data-profile-index]').forEach(button => button.onclick = () => apply(() => choices[+button.dataset.profileIndex]));
    $('#newPlayer').onsubmit = e => {
      e.preventDefault();
      const form = e.currentTarget;
      apply(() => study.create(form.nickname.value.trim(), form.elements['player-avatar'].value));
    };
  }

  const gradeOptions = () => [...gradeSelect.options].map(o => o.value).filter(Boolean);
  function options(values, selected) {
    return values.map(v => `<option value="${esc(v)}" ${v === selected ? 'selected' : ''}>${esc(v)}</option>`).join('');
  }
  async function board(grade = gradeSelect.value || gradeOptions()[0], slot = 0) {
    const sameScreen = !solo && !net.enabled && !localMode;
    const who = study.active(slot);
    const tabs = sameScreen ? '<div class="book-tabs">' + seats().map(i => `<button type="button" class="plain" data-board-slot="${i}" aria-pressed="${slot === i}">P${i + 1} · ${esc(study.active(i)?.name || '游客')}</button>`).join('') + '</div>' : '';
    const ticket = show('年级周榜', `${tabs}<label class="board-grade">年级<select id="boardGrade">${options(gradeOptions(), grade)}</select></label>${small('联机对战胜方得 10 分，负方得 3 分。每周一重新计分，各年级取个人得分最高的五场相加，同分并列。')}<div id="boardRows" aria-live="polite"></div>`);
    $('#boardGrade').onchange = e => board(e.target.value, slot);
    body.querySelectorAll('[data-board-slot]').forEach(button => button.onclick = () => board(grade, +button.dataset.boardSlot));
    const content = $('#boardRows');
    if (localMode) { content.innerHTML = small('打开主机的局域网地址，即可查看本周排名。'); return; }
    content.textContent = '正在读取周榜…';
    try {
      const data = await weeklyBoard(grade, slot);
      if (!stillOpen(ticket)) return;
      const row = p => `<div class="board-row${p.mine ? ' own' : ''}"><strong class="board-rank">${esc(p.rank)}</strong>${avatar(p.avatar)}<span>${esc(p.name)}${p.mine ? '（我）' : ''}</span><b>${esc(p.score)} 分</b></div>`;
      let html = '<h3>本周前十名</h3>' + (data.rows.length ? data.rows.map(row).join('') : small('本年级本周还没有联机对战积分。'));
      html += '<h3>我的排名</h3>' + (data.own ? row(data.own) : small(who ? '这位选手本周在该年级还没有积分。' : '选择选手后可查看自己的排名。'));
      content.innerHTML = html;
    } catch (err) {
      if (stillOpen(ticket)) { content.innerHTML = small(err.message) + '<button class="plain" id="retryBoard">重新读取</button>'; $('#retryBoard').onclick = () => board(grade, slot); }
    }
  }

  function roundRecord(side) {
    return (net.enabled ? net.state?.learningRound?.[side] : study.roundStats(side)) || {wrongIds: [], reviewed: 0, correct: 0};
  }
  function summary() {
    const canReview = !net.enabled || net.side === 0 || phase === 'finished';
    return '<section class="score-study"><h3>学习战报</h3>' + seats().map(side => {
      const p = profileAt(side), record = roundRecord(side), award = net.state?.award?.[side];
      const scope = phase === 'finished' ? '全场' : '本局';
      const wrongCount = record.wrongCount ?? record.wrongIds?.length ?? 0;
      const local = owned(side) && study.active(localSlot(side));
      let content = `<strong>P${side + 1} · ${esc(p?.name || '游客')}</strong>`;
      if (award) {
        content += `<b class="award-points">本场 +${esc(award.points)} 分</b><span>周积分 ${esc(award.before)} → ${esc(award.after)}</span>`;
        if (award.rankAfter) content += `<span>排名 ${award.rankBefore ? '第 ' + esc(award.rankBefore) + ' 名' : '未上榜'} → 第 ${esc(award.rankAfter)} 名</span>`;
      }
      if (p) {
        content += `<span>${scope}错题 ${wrongCount} 道 · 穿插复习答对 ${esc(record.correct)} / ${esc(record.reviewed)} 道</span>`;
        if (local && record.wrongIds?.length) content += canReview ? `<button type="button" class="plain" data-score-book="${side}">查看${scope}错题</button>` : '<small>全场结束后可重练</small>';
      }
      return `<div class="study-result">${content}</div>`;
    }).join('') + '</section>';
  }
  function wireScore() {
    body.querySelectorAll('[data-score-book]').forEach(button => button.onclick = () => {
      clearTimeout(roundAdvanceTimer);
      returnScore = {epoch, round, match: net.state?.match};
      const side = +button.dataset.scoreBook;
      openBook(side, roundRecord(side).wrongIds);
    });
  }
  function restoreScore() {
    const origin = returnScore;
    returnScore = null;
    if (origin && view === 'arena' && origin.epoch === epoch && origin.round === round && origin.match === net.state?.match && ['between', 'finished'].includes(phase)) roundDialog();
  }
  dlg.addEventListener('close', () => { if (!dlg.open && returnScore) restoreScore(); });
  body.addEventListener('click', e => { if (e.target.closest('[data-back-score]')) restoreScore(); });

  function weekStart() {
    const today = new Date();
    today.setDate(today.getDate() - (today.getDay() + 6) % 7);
    return [today.getFullYear(), ...[today.getMonth() + 1, today.getDate()].map(n => String(n).padStart(2, '0'))].join('-');
  }
  function bookTabs(side) {
    if (solo || net.enabled || returnScore) return '';
    return '<div class="book-tabs">' + seats().map(i => `<button class="plain" data-book-side="${i}" aria-pressed="${side === i}">P${i + 1} · ${esc(study.active(i)?.name || '游客')}</button>`).join('') + '</div>';
  }
  function wireTabs() {
    body.querySelectorAll('[data-book-side]').forEach(b => b.onclick = () => openBook(+b.dataset.bookSide));
  }
  function statsHTML(data) {
    const start = weekStart(), items = data.mistakes;
    const mastered = items.filter(item => item.mastered && item.masteredOn >= start).length;
    const pending = items.filter(item => !item.mastered);
    const recent = pending.filter(item => item.lastWrong >= start).length;
    const rows = SUBJECTS.map(subject => {
      const {total, correct} = data.stats[subject] || {total: 0, correct: 0};
      return `<tr><th scope="row">${esc(subject)}</th><td>${esc(total)}</td><td>${esc(correct)}</td><td>${total ? Math.round(correct * 100 / total) + '%' : '—'}</td></tr>`;
    });
    return `<div class="book-overview"><span>本周新掌握 <b>${mastered}</b> 道</span><span>待复习 <b>${pending.length}</b> 道（本周错过 ${recent} 道）</span></div><details class="subject-stats" open><summary>分科答题统计</summary><table><thead><tr><th>学科</th><th>答题</th><th>答对</th><th>正确率</th></tr></thead><tbody>${rows.join('')}</tbody></table></details>`;
  }
  async function openBook(side = net.enabled ? net.side : 0, roundIds = null) {
    if (!owned(side)) return;
    const p = study.active(localSlot(side));
    const title = roundIds ? (phase === 'finished' ? '全场错题' : '本局错题') : '个人错题本';
    const ticket = show(title, bookTabs(side) + small(p ? '正在读取错题…' : '游客没有个人错题本。选择选手后，对战中的错题会保存在这里。') + (!p && phase === 'lobby' ? '<button id="bookPick" class="goldbtn">选择选手</button>' : '') + backButton());
    wireTabs();
    if (!p) { if ($('#bookPick')) $('#bookPick').onclick = () => pick(side, () => openBook(side)); return; }
    const filters = {grade: '', subject: '', unit: '', state: roundIds ? '' : 'pending'};
    try {
      const data = await study.read(p.key);
      if (stillOpen(ticket)) drawBook({side, p, roundIds, data, filters, page: 0});
    } catch (err) {
      if (!stillOpen(ticket)) return;
      show(title, bookTabs(side) + small(err.message) + '<button class="plain" id="retryBook">重新读取</button>' + backButton());
      wireTabs(); $('#retryBook').onclick = () => openBook(side, roundIds);
    }
  }
  function drawBook(book) {
    const {p, side, data, filters, roundIds} = book;
    const source = roundIds ? data.mistakes.filter(m => roundIds.includes(m.id)) : data.mistakes;
    const filterSelect = (field, label, subset) => `<label>${label}<select data-book-filter="${field}"><option value="">全部</option>${options([...new Set(subset.map(m => m[field]).filter(Boolean))].sort(), filters[field])}</select></label>`;
    const byGrade = source.filter(m => !filters.grade || m.grade === filters.grade);
    const bySubject = byGrade.filter(m => !filters.subject || m.subject === filters.subject);
    const filtered = bySubject.filter(m => (!filters.unit || m.unit === filters.unit) && (!filters.state || m.mastered === (filters.state === 'mastered')));
    const currentWrong = new Set(roundIds || []);
    const priority = m => currentWrong.has(m.id) || Boolean(data.previousRound && data.previousRound === m.lastRound);
    filtered.sort((a, b) => Number(a.mastered) - Number(b.mastered) || Number(priority(b)) - Number(priority(a)) || b.count - a.count || String(b.lastWrong).localeCompare(String(a.lastWrong)));
    const pages = Math.max(1, Math.ceil(filtered.length / 10));
    book.page = Math.min(book.page, pages - 1);
    const list = filtered.slice(book.page * 10, book.page * 10 + 10).map(m => `<details class="mistake"><summary><small>${esc([m.grade,m.subject,m.unit].filter(Boolean).join(' · '))}</small><strong>${esc(m.q)}</strong><span>${m.mastered ? '已掌握' : '待复习'} · 错 ${esc(m.count)} 次</span></summary><div><p>上次错答　${esc(m.wrong)}</p><p>正确答案　${esc(m.answer)}</p></div></details>`).join('');
    const filterBar = filterSelect('grade', '年级', source) + filterSelect('subject', '学科', byGrade) + filterSelect('unit', '单元', bySubject) + `<label>掌握情况<select data-book-filter="state"><option value="">全部</option><option value="pending" ${filters.state === 'pending' ? 'selected' : ''}>待复习</option><option value="mastered" ${filters.state === 'mastered' ? 'selected' : ''}>已掌握</option></select></label>`;
    const pageBar = pages > 1 ? `<div class="book-paging"><button class="plain" data-page="-1" ${book.page === 0 ? 'disabled' : ''}>上一页</button><span>${book.page + 1} / ${pages}</span><button class="plain" data-page="1" ${book.page + 1 === pages ? 'disabled' : ''}>下一页</button></div>` : '';
    const heading = `${p.name} · ${roundIds ? (phase === 'finished' ? '全场错题' : '本局错题') : '错题本'}`;
    show(heading, bookTabs(side) + (roundIds ? '' : statsHTML(data) + small('同一道错题在两个不同的日期答对，就会标记为已掌握。')) + `<div class="book-filters">${filterBar}</div><div class="book-actions"><b>共 ${filtered.length} 道</b><button class="goldbtn" id="startPractice" ${filtered.length ? '' : 'disabled'}>重练${filtered.length ? ' ' + Math.min(5, filtered.length) + ' 道' : '错题'}</button>${backButton()}</div>` + (list || small(source.length ? '没有符合筛选条件的错题。' : '这里还没有错题。')) + pageBar);
    wireTabs();
    body.querySelectorAll('[data-book-filter]').forEach(select => select.onchange = () => {
      const field = select.dataset.bookFilter;
      filters[field] = select.value;
      if (field === 'grade') filters.subject = '';
      if (field === 'grade' || field === 'subject') filters.unit = '';
      book.page = 0; drawBook(book);
    });
    body.querySelectorAll('[data-page]').forEach(b => b.onclick = () => { book.page += +b.dataset.page; drawBook(book); });
    $('#startPractice').onclick = () => practice(book, filtered.slice(0, 5));
  }

  function practice(book, items) {
    let index = 0, correct = 0;
    function ask() {
      const m = items[index];
      const buttons = shuffle(m.options).map((option, i) => `<label class="practice-option"><input type="radio" name="response" value="${esc(option)}" required><span>${String.fromCharCode(65 + i)}</span>${esc(option)}</label>`).join('');
      const ticket = show('错题重练', `<p class="practice-progress">${esc(book.p.name)} · 第 ${index + 1} / ${items.length} 道</p><h3>${esc(m.q)}</h3><form id="practiceAnswer">${buttons}<p id="practiceFeedback" aria-live="polite"></p><div class="book-actions"><button type="submit" class="goldbtn">提交答案</button><button type="button" class="plain" data-exit-practice>返回错题本</button></div></form>`);
      body.querySelector('[data-exit-practice]').onclick = () => drawBook(book);
      const form = $('#practiceAnswer');
      const attempt = freshId();
      let pending = false, submitted = null;
      form.onsubmit = async event => {
        event.preventDefault();
        const answer = submitted ?? new FormData(form).get('response');
        if (pending || answer === null) return;
        pending = true; submitted = answer;
        const submit = form.querySelector('[type=submit]');
        for (const control of form.elements) control.disabled = true;
        try {
          book.data = await study.practice(book.p.key, m.id, answer, attempt);
          if (!stillOpen(ticket)) return;
          const right = answer === m.answer;
          if (right) ++correct;
          const latest = book.data.mistakes.find(item => item.id === m.id);
          const result = right ? (latest?.mastered ? '答对了，已掌握。' : '答对了。') : `你选了「${answer}」，正确答案是「${m.answer}」。`;
          $('#practiceFeedback').textContent = result;
          submit.type = 'button'; submit.disabled = false; submit.textContent = index + 1 === items.length ? '查看结果' : '下一题';
          submit.onclick = () => {
            ++index;
            if (index < items.length) { ask(); return; }
            show('重练完成', `<p class="practice-total">答对 <b>${correct}</b> / ${items.length} 道</p><div class="book-actions"><button class="goldbtn" id="finishPractice">返回错题本</button>${backButton()}</div>`);
            $('#finishPractice').onclick = () => drawBook(book);
          };
          form.querySelector('[data-exit-practice]').disabled = false;
          submit.focus();
        } catch (err) {
          if (stillOpen(ticket)) {
            pending = false; submit.disabled = false; submit.textContent = '重新提交';
            form.querySelector('[data-exit-practice]').disabled = false;
            $('#practiceFeedback').textContent = err.message;
          }
        }
      };
    }
    if (items.length) ask();
  }
  $('#openBoard').onclick = () => board();
  $('#openBook').onclick = () => openBook();
  return {refresh, summary, wireScore};
})();
function refreshPlayerPanel() { playerPanel.refresh(); }
function playerResultHTML() { return playerPanel.summary(); }
function wirePlayerResult() { playerPanel.wireScore(); }
