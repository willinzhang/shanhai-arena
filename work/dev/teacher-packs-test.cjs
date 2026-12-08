// Exercise the two game clients through an isolated server and a real teacher upload.
const assert=require('node:assert/strict');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {spawn}=require('node:child_process');
const {setTimeout:delay}=require('node:timers/promises');
const {chromium}=require('playwright-core');
const {pathToFileURL}=require('node:url');

(async()=>{
 const project=path.resolve(__dirname,'../..'),tmp=await fs.mkdtemp(path.join(os.tmpdir(),'arena-teacher-'));
 const listener=require('node:net').createServer();
 await new Promise(resolve=>listener.listen(0,'127.0.0.1',resolve));const port=listener.address().port;
 await new Promise(resolve=>listener.close(resolve));
 const base='http://127.0.0.1:'+port,guest='http://arena.test:'+port;
 const buildDir=process.env.ARENA_BUILD_DIR||path.join(project,'outputs');
 const url=(page,local)=>local?pathToFileURL(path.join(buildDir,page)).href:base+'/'+page;
 const proc=spawn(process.env.PYTHON||'python3',['-B',path.join(buildDir,'联机服务','serve.py')],{stdio:['ignore','ignore','pipe'],env:{...process.env,
   ARENA_PORT:String(port),ARENA_DATABASE:path.join(tmp,'main.sqlite3'),SIEGE_MEDIA_DATABASE:path.join(tmp,'media.sqlite3'),ARENA_LAN_IP:'arena.test'}});
 let stderr='';proc.stderr.on('data',buf=>{stderr=(stderr+buf).slice(-2500)});
 let browser;
 try{
  for(let i=0;i<60;i++){if(await fetch(base+'/api/info').then(r=>r.ok).catch(()=>false))break;if(proc.exitCode!==null)throw Error(stderr);await delay(100)}
  browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
   args:['--host-resolver-rules=MAP arena.test 127.0.0.1','--no-proxy-server']});
  const errors=[];
  const stems=['27支笔每盒装6支，装满几盒？','哪一个数除以5的余数是3？','每条船最多坐4人，9人至少坐几条？','一周7天，23天是几周零几天？','每袋装8颗，哪袋的余数合理？','20朵花平均分给6人，余几朵？','哪道除法正好分完？','17个球分成每组5个，还差几个可多成一组？','商是3、除数是4、余数是2，被除数是几？','24只鞋可组成几双？','除数为7时，余数最大是几？','余数是4，除数最小是几？'];
  const choices=[['4','3','5','6'],['13','12','11','10'],['3','2','4','5'],['3周零2天','2周零3天','3周零1天','4周零1天'],['7颗','8颗','9颗','10颗'],['2','3','4','5'],['24÷6','23÷4','21÷5','19÷3'],['3','2','4','1'],['14','12','13','15'],['12','24','6','10'],['6','5','7','8'],['5','4','3','2']];
  const csv='科目,年级,单元,题目,A,B,C,D,正确选项,题型,中文释义\n'+stems.map((s,i)=>['数学','三年级','整除练习',s,...choices[i],'A','选择',''].join(',')).join('\n');
  for(const local of [false,true]){
   const ctx=await browser.newContext();ctx.on('page',page=>page.on('pageerror',e=>errors.push(String(e))));
   const teacher=await ctx.newPage();teacher.setDefaultTimeout(6000);teacher.on('dialog',d=>d.accept());
   await teacher.goto(url(local?'教师管理.html':'teacher.html',local));await teacher.waitForFunction(()=>current!==null);
   await teacher.locator('#importPack').setInputFiles({name:'课堂验收.csv',mimeType:'text/csv',buffer:Buffer.from(csv)});
   await teacher.getByRole('heading',{name:'核对题目'}).waitFor();
   assert.match(await teacher.locator('#summary').innerText(),/12 道题/);
   assert.equal(await teacher.locator('#review li').count(),2);
   assert(await teacher.getByRole('button',{name:'保存并启用'}).isDisabled());
   await teacher.getByRole('button',{name:'下一页'}).click();
   assert((await teacher.locator('#review').innerText()).includes(stems[2]));
   await teacher.getByRole('button',{name:'上一页'}).click();
   await teacher.getByRole('button',{name:'修改',exact:true}).first().click();
   await teacher.locator('#editForm [name=explanation]').fill('27 除以 6 等于 4 余 3。');
   await teacher.getByRole('button',{name:'保存到草稿'}).click();
   await teacher.getByRole('checkbox',{name:'山海斗场',exact:true}).check();
   await teacher.getByRole('button',{name:'保存并启用'}).click();await teacher.waitForFunction(()=>current.revision===1);
   assert.match(await teacher.locator('#liveGames').innerText(),/山海斗场 · 课堂验收 \+ 原题库/);
   assert.match(await teacher.locator('#liveGames').innerText(),/封神攻城 · 原题库/);
   await teacher.locator('#libraryPanel > summary').click();
   await teacher.getByRole('button',{name:'试答'}).click();await teacher.locator('#inspectBody button').first().click();
   assert((await teacher.locator('#inspectBody').innerText()).includes('正确'));await teacher.locator('#closeInspect').click();
   const id=await teacher.evaluate(()=>current.state.packs[0].id);
   const saved=await teacher.evaluate(()=>current.state.packs[0]);
   const reimport=async(pack)=>{
    await teacher.locator('#importPack').setInputFiles({name:'验收.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({format:'shanhai-question-pack',schema:1,...pack}))});
    await teacher.getByRole('heading',{name:'核对题目'}).waitFor();
   };
   await reimport(saved);
   for(const game of ['山海斗场','封神攻城'])await teacher.getByRole('checkbox',{name:game,exact:true}).check();
   await teacher.getByRole('button',{name:'保存并启用'}).click();await teacher.waitForFunction(()=>current.revision===2);
   const published=await teacher.evaluate(()=>current.state.games);
   for(const policy of Object.values(published))assert.deepEqual(policy,{pack:id,types:['choice','spelling'],only:false});
   await reimport({...saved,id:'spare-pack',name:'备用练习'});
   await teacher.getByRole('button',{name:'仅保存到题包库'}).click();await teacher.waitForFunction(()=>current.revision===3);
   assert.deepEqual(await teacher.evaluate(()=>current.state.games),published);
   await teacher.locator('#settingsPanel > summary').click();
   for(const game of ['arena','siege'])await teacher.locator('#'+game+'Only').check();
   await teacher.locator('#publish').click();await teacher.waitForFunction(()=>current.revision===4);
   const arena=await ctx.newPage();arena.setDefaultTimeout(8000);await arena.goto(url(local?'山海斗场.html':'arena.html?mode=local',local));
   await arena.waitForFunction(()=>ready);await arena.locator('#gradeSelect').selectOption('三年级');
   await arena.locator('#start').click();await arena.waitForFunction(()=>phase==='question');
   assert.equal(await arena.evaluate(()=>pool.length),12);
   assert(await arena.evaluate(()=>pool.every(r=>r.id.startsWith('pack/'))));
   await arena.close();
   const siege=await ctx.newPage();siege.setDefaultTimeout(8000);
   await siege.goto(url(local?'封神攻城.html':'siege.html',local));
   await siege.selectOption('#siegeSubject','数学');await siege.selectOption('#siegeGrade','三年级');
   if(local){
    await siege.selectOption('#siegeMode','solo');await siege.locator('#siegeStart').click();await siege.waitForFunction(()=>siegeMatch&&siegeRows?.length===12);
   }else{
    await siege.selectOption('#siegeMode','online');await siege.locator('#siegeStart').click();await siege.waitForFunction(()=>/房间 \d{6}/.test(siegeRoomLabel));
    const code=await siege.evaluate(()=>siegeRoomLabel.match(/\d{6}/)[0]);
    await teacher.locator('#siegePack').selectOption('');await teacher.locator('#publish').click();await teacher.waitForFunction(()=>current.revision===5);
    const peer=await browser.newPage();peer.on('pageerror',e=>errors.push(String(e)));
    await peer.goto(guest+'/siege.html');await peer.selectOption('#siegeMode','online');await peer.fill('#siegeRoomCode',code);await peer.click('#siegeStart');
    for(const side of [siege,peer]){
      await side.waitForFunction(()=>siegeMatch&&siegeRows?.length===12);
      const own=await side.evaluate(()=>siegeOnline.side);
      const content=await side.locator('#siegeQuiz'+own).innerText();assert(stems.some(s=>content.includes(s)),content);
    }
    assert.equal(await peer.evaluate(async()=>(await fetch('/api/teacher/packs')).status),403);await peer.close();
    const online=await fetch(base+'/api/siege/content').then(r=>r.json());assert.equal(online.pack,'');
    await teacher.getByText('恢复上一版',{exact:true}).click();
    await teacher.locator('#restore').click();await teacher.waitForFunction(()=>current.revision===6);
    assert.equal(await teacher.locator('#siegePack').inputValue(),id);
    const stale=await fetch(base+'/api/teacher/packs',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision:1,restore:0})});assert.equal(stale.status,409);
   }
   await ctx.close();console.log(local?'Offline: pack-only arena and siege passed':'Hosted: 12-question pack, arena, two siege clients, room snapshot, rollback, stale write and guest permissions passed');
  }
  assert.deepEqual(errors,[]);
 }finally{await browser?.close();proc.kill();await fs.rm(tmp,{force:true,recursive:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
