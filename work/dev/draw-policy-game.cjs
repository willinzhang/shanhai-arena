// Run against freshly built offline games. All settings live in a disposable Chromium profile.
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright-core');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
  try{
    const base=path.resolve(process.env.ARENA_BUILD_DIR||process.env.SIEGE_QA_DIR||path.resolve(__dirname,'../../outputs'));
    const url=name=>pathToFileURL(path.join(base,name)).href;
    const page=await browser.newPage(),errors=[];
    page.on('dialog',dialog=>dialog.accept());
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(url('教师管理.html'));
    await page.getByRole('heading',{name:'导入题包'}).waitFor();
    const rows=Array.from({length:30},(_,i)=>({id:'q'+i,kind:'choice',grade:'七年级',subject:'数学',unit:'应用题',q:'第 '+(i+1)+' 题等于多少？',options:['一','二','三','四'],answer:0}));
    const pack={format:'shanhai-question-pack',schema:1,id:'drawqa',version:1,name:'30 题抽题验收',author:'QA',license:'测试用',questions:rows};
    await page.locator('#importPack').setInputFiles({name:'drawqa.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(pack))});
    await page.getByRole('button',{name:'仅保存到题包库'}).click();
    await page.locator('#settingsPanel > summary').click();
    await page.selectOption('#siegePack','drawqa');
    await page.check('#siegeOnly');
    const chooseFormat=async id=>{
      const box=page.locator('[data-siege-format="'+id+'"]');
      if(!await box.isVisible())await page.getByText('攻城题型范围',{exact:true}).click();
      await box.click();
    };
    await chooseFormat('chunks');
    await page.click('#publish');
    await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('无法生成'));
    assert.equal(await page.evaluate(()=>current.revision),1);
    await chooseFormat('chunks');
    await chooseFormat('choice');
    await page.click('#publish');
    await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('已发布'));
    await page.getByText('恢复上一版',{exact:true}).click();
    await page.click('#restore');
    await page.waitForFunction(()=>current.revision===3);
    assert.equal(await page.evaluate(()=>Object.hasOwn(current.state.games.siege,'formats')),false);
    assert.equal(await page.locator('[data-siege-format]:checked').count(),0);
    await page.selectOption('#siegePack','drawqa');await page.check('#siegeOnly');await chooseFormat('choice');
    await page.click('#publish');await page.waitForFunction(()=>current.revision===4);
    await page.goto(url('封神攻城.html'));
    await page.clock.install();
    await page.selectOption('#siegeMode','duo');await page.selectOption('#siegeSubject','数学');
    const click=s=>page.locator(s).evaluate(el=>el.click());
    async function start(){
      await click('#siegeStart');
      await page.locator('#siegeBattle').waitFor({state:'visible'});
    }
    await start();
    const seen=[[],[]];
    for(let turn=0;turn<30;turn++){
      const pair=await page.locator('.sq-panel').evaluateAll(panels=>panels.map(p=>[p.dataset.sqType,p.dataset.sqId]));
      assert.equal(pair.length,2);
      assert.notEqual(pair[0][1],pair[1][1]);
      pair.forEach(([type,id],side)=>{assert.equal(type,'choice');assert.match(id,/^siege\/choice\/pack\/drawqa\/q\d+$/);seen[side].push(id)});
      if(turn===29)break;
      if(turn===10){
        await click('#siegeQuit');await page.reload();await page.selectOption('#siegeMode','duo');await page.selectOption('#siegeSubject','数学');await start();
      }else{
        for(const side of [0,1])await page.locator('#siegeQuiz'+side+' button').filter({has:page.locator('span',{hasText:/^一$/})}).evaluate(el=>el.click());
        await page.clock.runFor(800);
      }
    }
    assert.deepEqual(seen.map(ids=>new Set(ids).size),[30,30]);
    await click('#siegeQuit');
    await page.goto(url('教师管理.html'));await page.locator('#settingsPanel > summary').click();await page.selectOption('#siegePack','');
    await chooseFormat('choice');await chooseFormat('chunks');
    await page.click('#publish');await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('已发布'));
    await page.goto(url('封神攻城.html'));await page.selectOption('#siegeMode','duo');await start();
    assert.deepEqual(await page.locator('.sq-panel').evaluateAll(ps=>ps.map(p=>p.dataset.sqType)),['chunks','chunks']);
    assert.deepEqual(errors,[]);
    console.log('Offline teacher publish → 30-question pack → both seats 30 unique through quit and reload → teacher limits both seats to chunks');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
