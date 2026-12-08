// Exercise the Pages build through its public, repository-relative links.
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');

async function main() {
  const base = new URL(process.argv[2]);
  const browser = await chromium.launch({executablePath: process.env.CHROME_BIN || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
  const page = await browser.newPage({viewport: {width: 1280, height: 820}});
  page.setDefaultTimeout(60000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', req => {
    if (/^https?:/.test(req.url()) && new URL(req.url()).pathname.startsWith('/api/')) errors.push(req.url());
  });
  page.on('response', res => { if (res.status() >= 400) errors.push(res.status() + ' ' + res.url()); });
  try {
    await page.goto(new URL('#gameplay', base).href);
    await page.waitForFunction(() => document.querySelector('#gameplay')?.open);
    assert.equal(await page.locator('.demo-stills a[href$="-super.webp"]').count(), 4);
    for (const img of await page.locator('.demo-stills img').all()) {
      await img.scrollIntoViewIfNeeded();
      await img.evaluate(el => el.decode());
    }
    await page.locator('video').scrollIntoViewIfNeeded();
    await page.locator('video').evaluate(v => { v.muted = true; return v.play(); });
    await page.waitForFunction(() => document.querySelector('video').currentTime > 0.2);
    await page.locator('video').evaluate(v => v.pause());
    console.log('Screenshots loaded and video played');
    for (const mode of ['solo', 'duo']) {
      await page.goto(base.href);
      await page.locator('a[href="arena.html"]').click();
      await page.waitForURL(new URL('arena.html', base).href, {waitUntil: 'domcontentloaded'});
      await page.waitForFunction(() => typeof ready !== 'undefined' && ready);
      if (mode === 'duo') await page.click('#switchLocal');
      assert.equal(await page.evaluate(() => solo), mode === 'solo');
      for (const button of await page.locator('.subject').all()) {
        if ((await button.getAttribute('data-sub') === '数学') !== (await button.getAttribute('aria-pressed') === 'true')) await button.click();
      }
      await page.click('#start');
      await page.locator('#card0 .opt').first().waitFor();
      assert.equal(await page.locator('#card1 .opt').first().isEnabled(), mode === 'duo');
      const side = mode === 'solo' ? 0 : 1;
      const correct = await page.evaluate(s => dealt[s].order.indexOf(dealt[s].q.answer), side);
      await page.click('#card' + side + ' [data-pos="'+correct+'"]');
      await page.waitForFunction(s => players[s].correct > 0, side);
      console.log('Arena', mode, 'accepted answer');
      await page.goto(base.href);
      await page.locator('a[href="siege.html"]').click();
      await page.waitForURL(new URL('siege.html', base).href, {waitUntil: 'domcontentloaded'});
      assert.deepEqual(await page.locator('#siegeMode option').evaluateAll(els => els.map(el => el.value)), ['solo', 'duo']);
      await page.selectOption('#siegeMode', mode);
      await page.selectOption('#siegeSubject','数学');
      await page.click('#siegeStart');
      await page.locator('#siegeBattle').waitFor({state: 'visible'});
      for (const s of mode === 'solo' ? [0] : [0,1]) {
        await page.locator('#siegeQuiz'+s+' button:not(:disabled)').first().click();
        await page.waitForFunction(i => siegeMatch.s.armyStats[i].correct + siegeMatch.s.armyStats[i].wrong > 0,s);
      }
      console.log('Siege', mode, 'accepted answer');
    }
    await page.goto(new URL('teacher.html', base).href);
    assert.equal(await page.locator('#importPack').count(), 1);
    await page.goto(new URL('hero-workshop.html?game=siege', base).href);
    await page.locator('#frames button').first().waitFor();
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
}
main().catch(err => { console.error(err); process.exitCode = 1; });
