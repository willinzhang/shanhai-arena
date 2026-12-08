// Run against a fresh private build and server. Arguments: host base URL, peer base URL, offline build directory.
const {chromium}=require('playwright-core'),assert=require('node:assert/strict');
const path=require('node:path'),{pathToFileURL}=require('node:url');
const [hostBase,peerBase,offlineDir]=process.argv.slice(2);
if(!hostBase||!peerBase||!offlineDir)throw Error('用法：node qa-hero-packs.cjs 主机URL 客机URL 离线目录');

(async()=>{
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--no-proxy-server',...(process.env.HERO_PEER_HOST_ALIAS?['--host-resolver-rules=MAP '+new URL(peerBase).hostname+' 127.0.0.1,EXCLUDE localhost']:[])]});
try{
const hostURL=new URL('./',hostBase).href,peerURL=new URL('./',peerBase).href,file=pathToFileURL(path.resolve(offlineDir)+'/').href;
const host=await browser.newPage(),peer=await browser.newPage(),offline=await browser.newPage({viewport:{width:390,height:844}}),errs=[];
for(const p of [host,peer,offline]){p.on('pageerror',e=>{errs.push(e.message);console.error('PAGE ERROR',e.message)});p.setDefaultTimeout(15000)}
const expect=async(p,fn)=>p.waitForFunction(fn,null,{timeout:18000});
await offline.goto(file+'角色工坊.html');
await offline.locator('#enable').click();
console.log('offline enabled:',await offline.locator('#status').innerText());
await offline.locator('#play').click();await expect(offline,()=>typeof ready!=='undefined'&&ready);
assert.equal(await offline.evaluate(()=>HERO[0].key),'qinglan');
await offline.locator('#selectHeroes').click();assert.equal(await offline.locator('[data-general]').count(),9);await offline.locator('#close').click();
await offline.locator('#skills').click();await offline.locator('[data-preview="qinglan"]').click();await expect(offline,()=>moves[0]?.spell===true);await expect(offline,()=>!moves[0]);
await expect(offline,()=>document.querySelector('[data-pose="qinglan"]'));await offline.locator('[data-pose="qinglan"]').click();
await expect(offline,()=>victoryRun?.hero.key==='qinglan');await offline.locator('#skipVictory').click();await offline.locator('#close').click();
await offline.locator('#start').click();await expect(offline,()=>phase==='question');await offline.evaluate(()=>{const {q,order}=dealt[0];applyAnswer(0,q.kind==='spelling'?q.q.trim():order.indexOf(q.answer))});await expect(offline,()=>players[1].hp<500);console.log('offline hero selected; super, victory, first damage ok');
// Advance browser timers to exercise complete rounds without waiting for every flourish.
await expect(offline,()=>phase==='question');
await offline.clock.install();
for(let step=0;step<45;step++){
  const state=await offline.evaluate(()=>({phase,victory:!!victoryRun,score:dialogKind==='score'&&dlg.open}));
  if(state.victory){await offline.evaluate(()=>document.querySelector('#skipVictory').click());continue}
  if(state.phase==='finished'&&state.score)break;
  if(state.phase==='between'&&state.score){await offline.evaluate(()=>document.querySelector('#advance').click());continue}
  if(state.phase==='question')await offline.evaluate(()=>{const {q,order}=dealt[0];answer(0,q.kind==='spelling'?q.q.trim():order.indexOf(q.answer))});
  await offline.clock.fastForward(3100);
}
assert.deepEqual(await offline.evaluate(()=>history.map(r=>r.winner)),[0,0]);
assert.match(await offline.locator('#dialogBody').innerText(),/青岚 获胜/);
await offline.evaluate(()=>document.querySelector('#advance').click());
const originals=await offline.evaluate(async()=>{
  const results=[];
  for(const hero of ROSTER.filter(h=>!h.pack)){
    HERO=[hero,ROSTER.find(h=>h.pack)];equipFighters();await prepareVictory(hero.id).decode();
    await Promise.all(sourceSheets.get(hero.id).map(img=>img.decode()));
    startMove(0,true,75,425);const m=moves[0];cancelAnimationFrame(motionFrame);
    for(const time of [0,...m.warp.hitStarts,m.duration]){
      renderMotion(m.start+time);cancelAnimationFrame(motionFrame);
    }
    clearMoves();playVictory(0,'胜利演出',null,hero);paintVictory(victoryRun,victoryRun.start+1300);dismissVictory();
    results.push([hero.id,m.baseDuration,m.contacts.length]);
  }
  return results;
});
assert.deepEqual(originals.map(r=>r.slice(1)),[[3184,4],[2380,3],[2450,4],[2700,3],[2250,4],[2300,4],[3184,2],[2350,4]]);
console.log('offline match 2–0 and all eight original super timelines and victories passed');
await host.goto(hostURL+'hero-workshop.html');
const png=await host.evaluate(()=>HeroPacks.art(pack,'portrait').url);
const custom=await host.evaluate(()=>({...pack,motion:{tip:[177,87],hitFrame:1,sound:'hit_magic'},images:{portrait:HeroPacks.art(pack,'portrait').url}}));
await host.locator('#file').setInputFiles({name:'hero.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(custom))});
await expect(host,()=>document.querySelector('#status').textContent.includes('已预览'));
await host.locator('#enable').click();await expect(host,()=>document.querySelector('#status').textContent.includes('已启用'));
await host.goto(hostURL+'arena.html');await peer.goto(peerURL+'arena.html');
await expect(host,()=>net.state?.online.every(Boolean));await expect(peer,()=>ROSTER.some(h=>h.key==='qinglan'));
for(const page of [host,peer]){await page.locator('#selectHeroes').click();await page.locator('[data-general="qinglan"]').click();await page.locator('#useGenerals').click()}
await expect(host,()=>HERO.every(h=>h.key==='qinglan'));await expect(peer,()=>HERO.every(h=>h.key==='qinglan'));
assert.equal(await peer.evaluate(()=>heroPortrait(HERO[1])),png);assert.equal(await peer.evaluate(()=>HeroPacks.motion(HERO[1].pack).hitFrame),1);await host.locator('#start').click();await expect(host,()=>net.state?.phase==='question');await expect(peer,()=>net.state?.phase==='question');
const locked=await host.evaluate(async()=>{try{await api('/api/play',{name:'hero-packs',match:net.state.match,packs:[]});return false}catch(e){return e.status===409}});assert(locked);
await peer.reload();await expect(peer,()=>net.state?.phase==='question'&&HERO[0].key==='qinglan');console.log('arena room both seats chose custom hero, raster matches and reconnect lock passed');
await host.goto(hostURL+'hero-workshop.html?game=siege');await host.locator('#field-side').selectOption('1');await host.locator('#enable').click();await expect(host,()=>document.querySelector('#status').textContent.includes('已启用'));
await Promise.all([host.goto(hostURL+'siege.html'),peer.goto(peerURL+'siege.html')]);
for(const page of [host,peer])await page.locator('#siegeMode').selectOption('online');
await host.locator('#siegeAnswersPerSkill').fill('1');await host.locator('#siegeStart').click();
await expect(host,()=>/房间 \d{6}/.test(document.querySelector('#siegeRoomStatus').textContent));
const code=(await host.locator('#siegeRoomStatus').innerText()).match(/房间 (\d{6})/)[1];
await peer.locator('#siegeRoomCode').fill(code);await peer.locator('#siegeStart').click();
await expect(host,()=>!!siegeMatch);await expect(peer,()=>!!siegeMatch);
for(const page of [host,peer]){assert.equal(await page.evaluate(()=>siegeCommanders[1].name),'云霁');assert.match(await page.locator('#zhouTitle').innerText(),/云霁/)}
await peer.evaluate(()=>siegeMatch.answer(1,true));await expect(peer,()=>siegeMatch.s.armyStats[1].charges===1);
await peer.locator('#siegeSkill1').click();await expect(host,()=>siegeMatch.s.cast?.side===1);
await expect(host,()=>siegeMatch.s.hp[0]===348);await expect(peer,()=>siegeMatch.s.hp[0]===348);
await expect(host,()=>!siegeMatch.s.cast&&document.querySelector('#siegeCutin').hidden);
assert.deepEqual(errs,[]);console.log('siege room mirror, side-1 thunder hit opponent gate, battlefield restored');
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
