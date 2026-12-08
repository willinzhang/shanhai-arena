// Run against an isolated instance serving the current built siege.html. Requires Node 20+ and Chrome.
const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require('playwright-core');
const bank = require(path.resolve(__dirname,'../game/siege-media-bank.json'));
const hostUrl = process.env.SIEGE_QA_URL || 'http://127.0.0.1:8196/siege.html';
const peerUrl = process.env.SIEGE_QA_PEER_URL || hostUrl;

async function openDetails(page, id){
  const details = page.locator(id);
  if (!await details.evaluate(el => el.open)) await details.locator('summary').click();
}

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_BIN || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    args:['--autoplay-policy=no-user-gesture-required']
  });
  try {
    const pages = await Promise.all([browser.newPage(),browser.newPage({viewport:{width:390,height:844}})]);
    const [host,peer] = pages, errors = [], roomCommands = [];
    for (const page of pages) {
      page.on('pageerror',e => errors.push(e.message));
      page.on('request',req => {
        if (req.url().endsWith('/api/siege/room/sync')) {
          const command = req.postDataJSON()?.cmd;
          if (command) roomCommands.push(command);
        }
      });
    }
    await Promise.all([host.goto(hostUrl),peer.goto(peerUrl)]);
    await Promise.all(pages.map(page => page.selectOption('#siegeMode','online')));
    await host.selectOption('#siegeSubject','英语');
    await host.selectOption('#siegeGrade','七年级');
    await host.fill('#siegeDuration','30');
    await host.fill('#siegeAnswersPerSkill','1');
    await openDetails(host,'#siegeMediaSetup');
    await host.locator('#siegeMediaChoices input[value="listenPicture"]').check();
    await openDetails(host,'#siegeFormatSetup');
    for (const i of [0,1]) await host.selectOption('#siegeType'+i,'listenPicture');
    await host.click('#siegeStart');
    await host.waitForFunction(() => /[0-9]{6}/.test(document.querySelector('#siegeRoomStatus').textContent));
    const code = (await host.locator('#siegeRoomStatus').innerText()).match(/[0-9]{6}/)[0];
    await peer.fill('#siegeRoomCode',code);
    await peer.click('#siegeStart');
    for (const [side,page] of pages.entries()) {
      await page.locator('#siegeBattle').waitFor({state:'visible'});
      await page.locator('#siegeQuiz'+side+' [data-sq-type="listenPicture"]').waitFor({state:'visible'});
      assert.equal(await page.locator('#siegeQuiz'+(1-side)+' [data-sq-type]').count(),0);
      assert.ok(await page.locator('#siegeSkill'+(1-side)).isDisabled());
    }

    const cards = pages.map((page,i) => page.locator('#siegeQuiz'+i+' [data-sq-type="listenPicture"]'));
    const answers = await Promise.all(cards.map(async card => {
      const id = await card.getAttribute('data-sq-id');
      const row = bank.find(row => row.id === id);
      assert.ok(row, 'Use the bundled English listening exercise in the isolated QA database');
      return card.locator('[data-sm-index="'+row.answerIndex+'"]');
    }));
    for (const answer of answers) assert.ok(await answer.isDisabled());
    // Finish playback on one device. The peer still has to listen on its own device.
    await cards[0].locator('[data-sm-action="listen"]').click();
    await peer.waitForFunction(() => siegeOnline.frozen);
    await host.waitForFunction(() => !!document.querySelector('#siegeQuiz0 [data-sm-index]:enabled'));
    assert.ok(await answers[1].isDisabled());
    async function submit(page,button){
      const [reply] = await Promise.all([
        page.waitForResponse(r => r.url().endsWith('/api/siege/media/grade') && r.request().method() === 'POST'),
        button.click()
      ]);
      assert.ok(reply.ok());
      assert.equal((await reply.json()).verdict,'correct');
    }
    await submit(host,answers[0]);
    await Promise.all(pages.map(page => page.waitForFunction(() => siegeMatch.s.armyStats[0].correct === 1)));
    assert.equal(await peer.evaluate(() => siegeMatch.s.armyStats[1].correct),0);
    await cards[1].locator('[data-sm-action="listen"]').click();
    await host.waitForFunction(() => siegeOnline.frozen);
    await submit(peer,answers[1]);
    await Promise.all(pages.map(page => page.waitForFunction(() => siegeMatch.s.armyStats.every(a => a.correct === 1))));
    for (const [side,page] of pages.entries()) {
      assert.ok(await page.locator('#siegeSkill'+(1-side)).isDisabled());
      await page.click('#siegeSkill'+side);
      await Promise.all(pages.map(p => p.waitForFunction(i => siegeMatch.s.armyStats[i].casts === 1,side)));
      await Promise.all(pages.map(p => p.waitForFunction(() => !siegeMatch.s.cast)));
    }
    const submissions = roomCommands.filter(c => c.kind === 'answer');
    assert.ok(submissions.length >= 2);
    assert.ok(submissions.every(c => Object.keys(c).sort().join() === 'correct,kind,seq'));
    await host.click('#siegeQuit');
    await Promise.all(pages.map(page => page.locator('#siegeSetup').waitFor({state:'visible'})));
    assert.deepEqual(errors,[]);
    console.log('PASS full siege.html, desktop creates/mobile joins, two local-only audio cards, real playback and grading, synchronized summons and both skills, exit');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
