const assert = require('node:assert/strict');
const {spawn} = require('node:child_process');
const {randomBytes} = require('node:crypto');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const readline = require('node:readline');
const {chromium} = require('playwright-core');

async function run() {
  const game = path.resolve(__dirname, '../game');
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'siege-teacher-'));
  const secret = randomBytes(18).toString('hex');
  const evidence = process.env.SIEGE_TEACHER_QA_EVIDENCE;
  let browser, server;
  try {
    await fs.mkdir(path.join(temp, 'dist'));
    await fs.copyFile(path.join(game, 'siege-teacher.html'), path.join(temp, 'dist/siege-teacher.html'));
    await fs.cp(path.join(game, 'siege-media-templates'), path.join(temp, 'siege-media-templates'), {recursive:true});
    server = spawn('python3', ['-u', '-c', [
      'import os, serve',
      'from pathlib import Path',
      'serve.ROOT = Path(os.environ["SIEGE_TEACHER_QA"])',
      'server = serve.ThreadingHTTPServer(("127.0.0.1", 0), serve.Handler)',
      'serve.PORT = server.server_port',
      'print(serve.PORT, flush=True)',
      'server.serve_forever()'
    ].join('\n')], {cwd: game, env: {...process.env, SIEGE_TEACHER_QA: temp, SIEGE_TEACHER_KEY: secret,
      SIEGE_MEDIA_DATABASE: path.join(temp, 'media.sqlite3'), ARENA_DATABASE: path.join(temp, 'arena.sqlite3'),
      ARENA_LAN_IP: '127.0.0.1', DASHSCOPE_API_KEY: ''}, stdio: ['ignore', 'pipe', 'inherit']});
    const lines = readline.createInterface({input: server.stdout});
    const port = await new Promise((resolve, reject) => {
      lines.once('line', resolve);
      server.once('exit', () => reject(new Error('Temporary HTTP server exited')));
      server.once('error', reject);
    });
    const base = 'http://127.0.0.1:' + port;
    browser = await chromium.launch({executablePath: process.env.CHROME_BIN || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
    const page = await browser.newPage({viewport: {width: 1280, height: 850}});
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(base + '/siege-teacher.html');
    assert.equal(await page.locator('#grade option').count(), 5);
    assert.equal(await page.locator('#type option').count(), 5);
    assert.equal(await page.locator('#key').getAttribute('type'), 'password');
    if (evidence) {
      await fs.mkdir(evidence, {recursive: true});
      await page.screenshot({path: path.join(evidence, 'teacher-desktop.png')});
    }
    const add = async () => {
      const reply = page.waitForResponse(r => r.url() === base + '/api/siege/media/add');
      await page.getByRole('button', {name:'保存到题库'}).click();
      return reply;
    };
    await page.locator('#prompt').fill('请用英语向店员要一杯水。');
    await page.locator('#answer').fill('A glass of water, please.');
    await page.locator('#rubric').fill('向店员要水\n使用礼貌表达');
    await page.locator('#key').fill('qa-incorrect-key');
    assert.equal((await add()).status(), 403);
    await page.locator('#status[data-error=true]').waitFor();
    assert.equal(await page.locator('#prompt').inputValue(), '请用英语向店员要一杯水。');
    let catalog = await (await fetch(base + '/api/siege/media/catalog')).json();
    assert.equal(catalog.questions.filter(q => q.unit === '教师题库').length, 0);
    await page.locator('#key').fill(secret);
    const audio = await fs.readFile(path.join(game, 'siege-media-assets/siege-media-en3-listenPicture.mp3'));
    const cases = [
      ['oral','三年级'], ['listenPicture','四年级'], ['listenDialogue','五年级'], ['readAloud','六年级'], ['recite','七年级']
    ];
    const created = [];
    for (const [type, grade] of cases) {
      await page.selectOption('#type', type);
      await page.selectOption('#grade', {label:grade});
      await page.locator('#prompt').fill('教师题 ' + type);
      if (type.startsWith('listen')) {
        await page.locator('#audio').setInputFiles({name:'听力.mp3', mimeType:'audio/mpeg', buffer:audio});
        assert.equal(await page.locator('#preview').isVisible(), true);
        await page.locator('#script').fill('A rabbit with long ears.');
        const choices = type === 'listenPicture' ? ['🐟', '🐰', '🐱', '🐭'] : ['dog', 'rabbit', 'cat', 'mouse'];
        for (const [index, choice] of choices.entries()) await page.locator('#choice' + index).fill(choice);
        await page.getByRole('radio', {name:'将 B 设为正确选项'}).check();
        if (type === 'listenPicture') {
          await page.locator('#choice3').fill(choices[0]);
          await page.locator('#save').click();
          assert.match(await page.locator('#status').innerText(), /四个不同/);
          await page.locator('#choice3').fill(choices[3]);
          await page.setViewportSize({width:375, height:740});
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
          if (evidence) await page.screenshot({path:path.join(evidence,'teacher-mobile.png'),fullPage:true});
        }
      } else {
        await page.locator('#answer').fill(type === 'oral' ? 'A glass of water, please.' : '红豆生南国。');
        if (type === 'oral') await page.locator('#rubric').fill('表达需要水\n礼貌提问');
      }
      const response = await add();
      assert.equal(response.status(), 200);
      const {id} = await response.json();
      assert.match(id, /^custom-[a-f0-9]{32}$/);
      await page.locator('#status[data-error=false]').filter({hasText:'已保存'}).waitFor();
      assert.equal(await page.locator('#prompt').inputValue(), '');
      assert.equal(await page.locator('#key').inputValue(), secret);
      created.push({id,type,grade});
    }
    await page.reload();
    assert.equal(await page.locator('#key').inputValue(), '');
    catalog = await (await fetch(base + '/api/siege/media/catalog')).json();
    assert.equal(catalog.questions.filter(q => q.unit === '教师题库').length, 5);
    for (const {id,type,grade} of created) {
      const row = catalog.questions.find(q => q.id === id);
      assert.equal(row.grade, grade);
      assert.equal(row.type, type);
      assert.equal(row.prompt, '教师题 ' + type);
      for (const privateField of ['answer', 'rubric','answerIndex','script']) assert.ok(!(privateField in row));
      if (type === 'readAloud') assert.equal(row.passage,'红豆生南国。');
      if (type === 'recite') assert.ok(!('passage' in row));
      if (type.startsWith('listen')) {
        const savedAudio = await fetch(base + row.audio);
        assert.equal(savedAudio.status,200);
        assert.deepEqual(Buffer.from(await savedAudio.arrayBuffer()),audio);
        const graded = await fetch(base + '/api/siege/media/grade', {method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({questionId:id,choice:row.choices[1]})});
        assert.equal((await graded.json()).verdict,'correct');
      }
    }
    const downloaded = await fetch(base + '/api/siege/media/templates/example.zip');
    assert.equal(downloaded.status, 200);
    const zip = Buffer.from(await downloaded.arrayBuffer());
    assert.deepEqual(zip, await fs.readFile(path.join(game, 'siege-media-templates/example.zip')));
    assert.equal((await fetch(base + '/api/siege/media/templates/blank.zip')).status, 200);
    const batchFile = page.locator('#batchFile');
    await batchFile.setInputFiles({name:'example.zip',mimeType:'application/zip',buffer:zip});
    await page.locator('#batchKey').fill('qa-incorrect-key');
    await page.locator('#batchCheck').click();
    await page.locator('#batchStatus').filter({hasText:'教师口令未配置或不正确'}).waitFor();
    await page.locator('#batchKey').fill(secret);
    await page.locator('#batchCheck').click();
    await page.locator('#batchStatus').filter({hasText:'可新增 5 题'}).waitFor();
    assert.equal(await page.locator('#reviewRows li').count(),5);
    const durations = await page.locator('#reviewRows audio').evaluateAll(async audios => {
      const decoder = new AudioContext();
      try {
        return await Promise.all(audios.map(async audio => {
          const bytes = await (await fetch(audio.src)).arrayBuffer();
          const pcm = await decoder.decodeAudioData(bytes);
          if (!pcm.getChannelData(0).some(sample => Math.abs(sample) > 0.01)) throw Error('Silent sample MP3');
          return pcm.duration;
        }));
      } finally {
        await decoder.close();
      }
    });
    assert.equal(durations.length,2);
    assert.ok(durations.every(duration => duration > 0 && Number.isFinite(duration)));
    let readCatalog = await (await fetch(base + '/api/siege/media/catalog')).json();
    assert.equal(readCatalog.questions.filter(q => q.unit === '教师题库').length,5);
    await page.locator('#batchSave').click();
    await page.locator('#batchStatus').filter({hasText:'已导入 5 题'}).waitFor();
    await page.locator('#batchCheck').click();
    await page.locator('#batchStatus').filter({hasText:'可新增 0 题，已存在 5 题'}).waitFor();
    assert.equal(await page.locator('#batchSave').isDisabled(),true);
    readCatalog = await (await fetch(base + '/api/siege/media/catalog')).json();
    assert.equal(readCatalog.questions.filter(q => q.unit === '教师题库').length,10);
    await page.reload();
    assert.equal(await page.locator('#batchKey').inputValue(), '');
    console.log('Batch import passed: template downloads, preview-only, 2 decodable audio files, five saved and duplicate retry.');
    assert.deepEqual(errors, []);
    console.log('Teacher authoring passed: 5 types, 5 grades, secret rejection, readback, audio playback URL and listening grading.');
  } finally {
    if (browser) await browser.close();
    if (server && server.exitCode === null) server.kill();
    await fs.rm(temp,{recursive:true,force:true});
  }
}
run().catch(error => {console.error(error); process.exitCode=1;});
