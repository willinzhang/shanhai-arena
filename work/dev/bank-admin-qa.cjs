const {chromium}=require('playwright-core');
const assert=require('node:assert/strict'),fs=require('node:fs'),{pathToFileURL}=require('node:url'),path=require('node:path');
const url=pathToFileURL(path.resolve('outputs/山海斗场.html')).href;
const old=JSON.parse(fs.readFileSync('work/game/question_source/legacy.json'));
const seed=JSON.parse(fs.readFileSync('work/game/seed.json'));
const custom={id:'custom-a',grade:'自定义',subject:'数学',unit:'自定义',q:'10 + 1000 = ?',options:['1010','2','42','100'],answer:0};
const edited=old.find(q=>q.id==='b2-2');
edited.q='Nina ___ ready.';edited.grade='自定义';
const removed=old.splice(old.findIndex(q=>q.id==='extra-2-0'),1)[0];
(async()=>{
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
try{
 const p=await browser.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(({old,custom})=>{if(!localStorage.getItem('shanhai-questions-v3'))localStorage.setItem('shanhai-questions-v3',JSON.stringify({questions:[...old,custom],revision:8,gradedPack:true}))},{old,custom});
 await p.goto(url);await p.waitForFunction(()=>ready);await p.locator('#libraryNav').click();
 const before=await p.evaluate(()=>[questions.length,revision,questions.find(x=>x.id==='custom-a'),questions.find(x=>x.id==='b2-2'),questions.some(x=>x.id==='extra-2-0'),questions.filter(x=>x.kind==='spelling').length]);
 const expected=seed.filter(r=>r.id!==removed.id).concat(custom);
 assert.deepEqual(before,[expected.length,9,custom,edited,false,expected.filter(r=>r.kind==='spelling').length]);
 assert.deepEqual(new Set(await p.evaluate(()=>questions.map(r=>r.id))),new Set(expected.map(r=>r.id)));
 await p.locator('#single').click();const field=name=>p.locator('[name="'+name+'"]');
 await field('题型').selectOption('拼写');assert.equal(await field('科目').inputValue(),'英语');
 await field('单元').fill('课后练习');await field('题目').fill('seahorse');assert.ok(await field('A').isHidden());
 await p.getByRole('button',{name:'保存题目'}).click();await p.locator('#dialog').waitFor({state:'hidden'});
 await p.locator('#search').fill('seahorse');await p.locator('#banks [data-edit]').click();
 assert.equal(await field('题型').inputValue(),'拼写');await field('题目').fill('starfish');await p.getByRole('button',{name:'保存题目'}).click();
 await p.locator('#dialog').waitFor({state:'hidden'});
 async function upload(csv){await p.locator('#file').setInputFiles({name:'题库.csv',mimeType:'text/csv',buffer:Buffer.from(csv)});await p.locator('#confirmImport').waitFor();assert.equal(await p.locator('#confirmImport').isDisabled(),false);await p.locator('#confirmImport').click();await p.locator('#dialog').waitFor({state:'hidden'})}
 await upload('科目,年级,单元,题目,题型\n英语,七年级,课后练习,seahorse,拼写');
 await upload('科目,年级,单元,题目,A,B,C,D,答案\n数学,六年级,课后练习,10+8=?,20,18,19,17,B');
 await p.reload();await p.waitForFunction(()=>ready);const result=await p.evaluate(()=>[revision,questions.filter(x=>['seahorse','starfish'].includes(x.q)).map(r=>[r.kind,r.q,r.options,r.answer]),questions.find(x=>x.q==='10+8=?')?.answer]);
 assert.equal(result[0],13);assert.equal(result[2],1);assert.ok(result[1].every(([k,q,opts,a])=>k==='spelling'&&opts.length===1&&opts[0]===q&&a===0));assert.equal(result[1].length,2);assert.deepEqual(errors,[]);
 console.log('offline upgrade, custom rows/edits/deletions, reload/idempotence, add/edit, spelling CSV, legacy four-choice CSV all passed');
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
