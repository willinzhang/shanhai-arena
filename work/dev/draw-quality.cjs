// Exercise the playable UI modules in a fresh browser context. No server or player database is used.
const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require('playwright-core');
(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
  try {
    const page = await browser.newPage();
    await page.setContent('<div id="left"></div><div id="right"></div>');
    for (const name of ['quiz-common','siege-type-policy','siege-media','siege-quiz','spelling'])
      await page.addScriptTag({path:path.resolve(__dirname,'../game',name+'.js')});
    const summary = await page.evaluate(() => {
      const check = (pass,message) => {if (!pass) throw Error(message)};
      const slots = [document.querySelector('#left'),document.querySelector('#right')];
      const card = side => slots[side].firstElementChild.dataset.sqId;
      const rows = Array.from({length:30},(_,i)=>({id:'q'+i,subject:'数学',grade:'四年级',
        unit:'练习',topic:i%2?'面积':'行程',difficulty:i%4<2?'基础':'提高',q:'题目'+i,answer:1,options:['一','二','三','四']}));
      const counts = {};
      for (const n of [1,2,3,30]){
        const pool=rows.slice(0,n),progress=[],seen=[[],[]],arenaProgress={},arenaSeen=[[],[]];
        let deck,arena;
        for(let turn=0;turn<2*n;turn++){
          if(!deck||turn===Math.floor(n/2)){
            deck=siegeQuiz.create(pool,()=>{},{mode:'duo',progress,save:(side,value)=>progress[side]=structuredClone(value)});
            arena=createBattleDraw(pool,arenaProgress);
          }
          const pair=arena.next();
          for(const side of [0,1]){
            deck.deal(side,slots[side],null,'choice');
            seen[side].push(card(side));
            arenaSeen[side].push(pair[side].id);
          }
          if(n>1){
            check(card(0)!==card(1),'攻城两席同题，池大小 '+n+'，回合 '+turn);
            check(pair[0].id!==pair[1].id,'擂台两席同题');
          }
        }
        for(const [game,histories] of Object.entries({siege:seen,arena:arenaSeen})){
          for(const hist of histories){
            for(const cycle of [0,1])check(new Set(hist.slice(cycle*n,(cycle+1)*n)).size===n,game+' 周期内重复 '+n);
            if(n>1)check(hist.every((id,i)=>i===0||hist[i-1]!==id),game+' 连续重复 '+n);
          }
        }
        counts[n]=seen.map(hist=>new Set(hist).size);
      }
      const small=rows.slice(0,8);
      const structured=small.map((r,i)=>({...r,family:'组'+i%2,topic:'考点'+i%2,difficulty:i%4<2?'基础':'提高'}));
      const balanced=siegeQuiz.create(structured,()=>{});
      const topics=[],families=[];
      for(let i=0;i<small.length;i++){
        balanced.deal(0,slots[0]);
        const r=structured.find(r=>card(0).endsWith('/'+r.id));
        topics.push(r.topic);families.push(r.family);
      }
      check(families.every((f,i)=>!i||f!==families[i-1]),'同类相邻');
      check(topics.every((t,i)=>!i||t!==topics[i-1]),'知识点轮换');
      check(drawFamily({...rows[0],q:'计算 １.５ + 2'})===drawFamily({...rows[0],q:'计算 3+4'}),'数字变体');
      check(drawFamily({...rows[0],subject:'英语',q:'“Book” 是什么意思？'})===
        drawFamily({...rows[0],subject:'英语',q:'书',options:['book'],answer:0}),'词义方向变体');
      const media={id:'audio1',subject:'数学',type:'listenDialogue',grade:'四年级',unit:'听力',
        prompt:'请听题',choices:['一','二'],answer:'一',answerIndex:0};
      const mediaDeck=siegeQuiz.create(rows.slice(0,3),()=>{},{mode:'solo',side:0,mediaRows:[media]});
      const skipped=[];
      for(let i=0;i<3;i++){
        mediaDeck.deal(0,slots[0],null,media.type);
        slots[0].querySelector('[data-sm-action="skip"]').click();
        skipped.push(card(0));
      }
      check(new Set(skipped).size===3,'跳过媒体重复');
      check(mediaDeck.deal(1,slots[1],null,media.type)===null,'电脑拿到媒体题');
      let result;
      const reviewId='siege/choice/q0';
      const reviews=siegeQuiz.create(rows.slice(0,3),(side,r)=>result=r,{reviews:[[reviewId],[]]});
      reviews.deal(0,slots[0]);
      check(card(0)!==reviewId,'提前消耗复习题');
      reviews.deal(0,slots[0],reviewId,'choice',true);
      check(card(0)===reviewId&&slots[0].innerText.includes('错题复习'),'缺复习标签');
      reviews.computerKey(0,true);
      check(result.review&&result.correct&&result.id===reviewId,'复习判分');
      const only=siegeQuiz.create([{...rows[0],subject:'英语',grade:'七年级'}],()=>{},{includeCurriculum:false});
      check(only.types.join()==='choice','混入内置课程题');
      const field=document.createElement('fieldset');
      siegeTypePolicy.render(field,['chunks','listenDialogue']);
      check(siegeTypePolicy.read(field).join()==='chunks,listenDialogue','教师端题型回显');
      const limited=siegeQuiz.create(rows.slice(0,3),()=>{},{mode:'solo',side:0,mediaRows:[media],formats:['listenDialogue']});
      check(limited.types.join()===media.type,'显示已关闭题型');
      check(limited.deal(0,slots[0],reviewId,'choice',true)===null,'超出范围的错题覆盖教师设置');
      check(limited.deal(0,slots[0])===media.type,'纯听力配置');
      check(!slots[0].querySelector('[data-sm-action="skip"]'),'仅一题时出现不可用跳过入口');
      check(limited.deal(1,slots[1])==='choice','纯听力时电脑无法推进');
      return {cycles:counts,skipped,review:result.id};
    });
    assert.equal(summary.skipped.length,3);
    console.log(JSON.stringify(summary));
  } finally {await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
