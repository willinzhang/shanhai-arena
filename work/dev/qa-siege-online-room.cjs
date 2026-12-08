// Invoked by siege-online-room-test.py against an isolated real room server.
const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require('playwright-core');

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME_BIN || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
  const config = {duration:30,gateHp:360,answersPerSkill:1,subject:'数学',grade:'七年级',
    types:['choice','choice'],mediaTypes:[]};
  try {
    const pages = await Promise.all([browser.newPage(), browser.newPage()]);
    for (const page of pages) {
      await page.goto(process.argv[2]);
      for (const file of ['quiz-common.js','siege-type-policy.js','siege-engine.js','siege-online.js','siege-quiz.js']) {
        await page.addScriptTag({path:path.resolve(__dirname, '../game',file)});
      }
    }
    const [host, peer] = pages;
    const ticket = await host.evaluate(config => siegeOnline.create(config), config);
    const joined = await peer.evaluate(code => siegeOnline.join(code), ticket.code);
    assert.deepEqual(joined.config,config);
    assert.equal(joined.side,1);
    await Promise.all(pages.map(page => page.evaluate(() => siegeOnline.ready())));
    for (const page of pages) {
      await page.evaluate(() => {
        const side = siegeOnline.side;
        const row = {subject:'数学', grade:'七年级', id:'sample', unit:'加法', q:'2 + 2', options:['1','2','3','4'], answer:3};
        window.engine = siegeOnline.battle();
        const deck = siegeQuiz.create([row],(i, result) => engine.answer(i, result.correct));
        deck.deal(side,document.querySelector('#card'));
        window.timer = setInterval(() => engine.step(.016),16);
      });
    }
    // Deliver an answer to the server but lose its first response.
    let dropped = false;
    await host.route('**/api/siege/room/sync', async route => {
      if (!dropped && route.request().postDataJSON().cmd?.kind === 'answer') {
        dropped = true;
        await route.fetch();
        return route.abort('failed');
      }
      return route.continue();
    });
    await Promise.all(pages.map(page => page.getByText('4',{exact:true}).last().click()));
    await Promise.all(pages.map(page => page.waitForFunction(() => engine.s.armyStats.every(a => a.correct === 1))));
    assert.equal(dropped,true);
    assert.equal(await host.evaluate(() => engine.skill(1)),false);
    assert.equal(await peer.evaluate(() => engine.skill(1)),true);
    await Promise.all(pages.map(page => page.waitForFunction(() => engine.s.armyStats[1].casts === 1)));
    await host.evaluate(() => siegeOnline.hold('media',true));
    await Promise.all(pages.map(page => page.waitForFunction(() => siegeOnline.frozen && !siegeOnline.paused)));
    await peer.evaluate(() => siegeOnline.hold('media',true));
    await peer.waitForTimeout(200);
    await host.evaluate(() => siegeOnline.hold('media',false));
    await host.waitForTimeout(300);
    const frozen = await Promise.all(pages.map(page => page.evaluate(() => JSON.stringify(engine.s))));
    assert.equal(frozen[0],frozen[1]);
    assert.equal(await host.evaluate(() => siegeOnline.frozen),true);
    await peer.evaluate(() => siegeOnline.hold('media',false));
    await Promise.all(pages.map(page => page.waitForFunction(() => !siegeOnline.frozen && engine.s.cast === null)));
    assert.equal(await host.evaluate(() => engine.skill(0)),true);
    await Promise.all(pages.map(page => page.waitForFunction(() => engine.s.armyStats.every(a => a.casts === 1 && a.correct === 1))));
    await peer.evaluate(() => siegeOnline.leave());
    await host.waitForFunction(() => !siegeOnline.active);
    console.log('PASS two browsers, independent real quiz submissions, retry dedup, both spells, media pause, identical battle state, leave');

    const rematch = await host.evaluate(c => siegeOnline.create({...c,gateHp:1}),config);
    await peer.evaluate(code => siegeOnline.join(code),rematch.code);
    await Promise.all(pages.map(page => page.evaluate(() => siegeOnline.ready())));
    await Promise.all(pages.map(page => page.evaluate(() => {window.engine = siegeOnline.battle();})));
    await host.evaluate(() => engine.answer(0,true));
    await Promise.all(pages.map(page => page.waitForFunction(() => engine.s.armyStats[0].correct === 1)));
    let releasePoll;
    const blocked = new Promise(resolve => {releasePoll=resolve;});
    await peer.route('**/api/siege/room/sync', async route => {await blocked; await route.continue();});
    assert.equal(await host.evaluate(() => engine.skill(0)),true);
    await host.waitForFunction(() => engine.s.over);
    assert.equal(await peer.evaluate(() => engine.s.over),false);
    await Promise.all([host.waitForResponse(r => r.url().endsWith('/room/leave')),
      host.evaluate(() => siegeOnline.leave())]);
    releasePoll();
    await peer.waitForFunction(() => engine.s.over);
    assert.deepEqual(await host.evaluate(() => engine.s), await peer.evaluate(() => engine.s));
    await peer.evaluate(() => siegeOnline.leave());
    console.log('PASS late peer replays final spell and obtains identical final result after winner leaves');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
