const localMode=location.protocol==='file:';
const storageKey='shanhai-questions-v3';
const flatten=banks=>banks.flatMap(b=>b.items.map(q=>({id:q.id,subject:b.subject,grade:b.grade,unit:b.name,q:q.q,options:q.options,answer:q.answer})));
let questions=DEFAULT_QUESTIONS.slice(),revision=0,libSubject='全部',pageIndex=0,saving=false;
const PAGE_SIZE=12;
function legacyRows(){
  try{return flatten(JSON.parse(localStorage.getItem('shanhai-banks-v1')||'[]')).filter(r=>SUBJECTS.includes(r.subject)&&r.q&&r.options?.length===4)}catch{return []}
}
let migrationTask=null;
async function loadQuestions(){
  arenaPolicy=await gamePolicy('arena');
  if(localMode){
    const stored=localStorage.getItem(storageKey);
    if(stored){
      const d=JSON.parse(stored);
      if(!d.gradeCorePack){
        if(!d.gradeSevenPack)d.questions=upgradeQuestionBank(d.questions,!!d.gradedPack);
        d.questions=addGradeCore(d.questions);d.gradeCorePack=true;
        d.revision=(d.revision||0)+1;d.gradedPack=true;d.gradeSevenPack=true;
        localStorage.setItem(storageKey,JSON.stringify(d));
      }
      questions=d.questions;revision=d.revision;
    }
    else {
      const old=legacyRows(),ids=new Set(old.map(r=>r.id)),keys=new Set(old.map(rowKey));
      questions=old.length?addGradeCore([...DEFAULT_QUESTIONS.filter(r=>!r.id.startsWith('grade-core-')&&!ids.has(r.id)&&!keys.has(rowKey(r))),...old]):DEFAULT_QUESTIONS.slice();
      revision=0;
    }
  }else{
    const res=await fetch('/api/questions',{cache:'no-store'});
    if(!res.ok)throw Error('题库连接失败，请重试');
    const d=await res.json();questions=d.questions;revision=d.revision;
    if(!localStorage.getItem('shanhai-old-bank-imported')&&legacyRows().length){
      if(!migrationTask)migrationTask=migrateOldBank().finally(()=>migrationTask=null);
      await migrationTask;
    }
  }
}
async function migrateOldBank(){
  const ids=new Set(questions.map(q=>q.id));
  const imported=legacyRows().filter(q=>!ids.has(q.id));
  const merged=mergeRows(imported);
  if(merged.next.length!==questions.length){
    const res=await fetch('/api/questions',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({questions:merged.next,revision})});
    if(!res.ok)throw Error('旧题库迁移失败，请刷新重试');
    questions=merged.next;revision++;
  }
  localStorage.setItem('shanhai-old-bank-imported','1');
}
async function commit(next){
  if(saving)throw Error('正在保存，请稍候');
  saving=true;
  try{
    if(localMode){
      const current=JSON.parse(localStorage.getItem(storageKey)||'null');
      if((current?.revision||0)!==revision){await loadQuestions();throw Error('题库已更新，请重新打开后再修改')}
      localStorage.setItem(storageKey,JSON.stringify({questions:next,revision:revision+1,gradedPack:true,gradeSevenPack:true,gradeCorePack:true}));
    }else{
      const res=await fetch('/api/questions',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({questions:next,revision})});
      if(res.status===409){await loadQuestions();throw Error('题库已更新，请重新打开后再修改')}
      if(!res.ok)throw Error('保存失败，请检查连接后重试');
    }
    questions=next;revision++;
  }finally{saving=false;listBanks()}
}
const errorText=e=>e?.message||'操作失败';
const rowKey=r=>r.kind==='spelling'?'spell/'+r.q.toLowerCase():JSON.stringify([r.subject,r.grade,r.unit,r.q]);
function mergeRows(rows,previous=questions){
  const next=previous.slice(),seen=new Map(previous.map(r=>[rowKey(r),r]));let skipped=0;
  for(const r of rows){
    const other=seen.get(rowKey(r));
    if(other){
      if(r.kind==='spelling'&&other.kind==='spelling'){
        if(r.meaning&&r.meaning!==wordMeaning(other))throw Error('同一单词已有记录，请在题库编辑释义：'+r.q);
        skipped++;continue;
      }
      if(r.options[r.answer]!==other.options[other.answer]||r.options.slice().sort().join('\n')!==other.options.slice().sort().join('\n'))throw Error('同一单元已有不同选项或答案：'+r.q);
      skipped++;continue;
    }
    seen.set(rowKey(r),r);next.push(r);
  }
  return {next,skipped};
}
function listBanks(){
  const term=$('#search').value.trim().toLowerCase();
  const filtered=questions.filter(r=>(libSubject==='全部'||libSubject===r.subject)&&(!term||(r.q+' '+r.grade+' '+r.unit+' '+(r.kind==='spelling'?wordMeaning(r):'')).toLowerCase().includes(term)));
  const pages=Math.max(1,Math.ceil(filtered.length/PAGE_SIZE));
  pageIndex=Math.max(0,Math.min(pageIndex,pages-1));
  $('#filterSubjects').innerHTML=['全部',...SUBJECTS].map(s=>'<button aria-pressed="'+(s===libSubject)+'" class="'+(s===libSubject?'on':'')+'" data-filter="'+s+'">'+s+'</button>').join('');
  $('#libCount').textContent=libSubject+' · '+filtered.length+' 题';
  $('#storageLabel').textContent=localMode?'保存在此浏览器':'本机共享题库';
  $('#banks').innerHTML=filtered.slice(pageIndex*PAGE_SIZE,(pageIndex+1)*PAGE_SIZE).map(r=>'<article class="bankrow"><div><div class="banktitle"><span class="pill">'+esc(r.subject)+'</span><b>'+esc(r.q)+'</b></div><small>'+esc(r.grade)+' · '+esc(r.unit)+(r.kind==='spelling'?' · '+esc(wordMeaning(r)||'待补中文释义'):'　答案 '+esc(r.options[r.answer]))+'</small></div><div class="rowtools"><button class="plain" data-edit="'+esc(r.id)+'">编辑</button><button class="plain" data-delete="'+esc(r.id)+'">删除</button></div></article>').join('')||'<div class="empty">没有匹配的题目</div>';
  $('#pagination').innerHTML='<button class="plain" data-page="-1" '+(pageIndex===0?'disabled':'')+'>上一页</button><span>'+(pageIndex+1)+' / '+pages+'</span><button class="plain" data-page="1" '+(pageIndex+1>=pages?'disabled':'')+'>下一页</button>';
}
$('#filterSubjects').onclick=e=>{if(e.target.dataset.filter){libSubject=e.target.dataset.filter;pageIndex=0;listBanks()}};
$('#search').oninput=()=>{pageIndex=0;listBanks()};
$('#pagination').onclick=e=>{if(e.target.dataset.page){pageIndex+=Number(e.target.dataset.page);listBanks()}};
function entry(r=null){
  const values=r?[r.subject,r.grade,r.unit,r.q,...(r.kind==='spelling'?['','','','']:r.options),'ABCD'[r.answer],r.kind==='spelling'?'拼写':'选择',r.meaning||'']:[libSubject==='全部'?'语文':libSubject,'三年级','', '', '', '', '', '', 'A','选择',''];
  const version=revision;
  dialog(r?'编辑题目':'新增题目','<form id="entry" class="formgrid">'+[0,9,1,2,3,10,4,5,6,7,8].map(i=>{
    const name=FIELDS[i],opts=i===0?SUBJECTS:i===8?[...'ABCD']:i===9?['选择','拼写']:null;
    return '<label class="'+(i===3||i===10?'wide':'')+'"><span>'+name+'</span>'+(opts?'<select name="'+name+'">'+opts.map(o=>'<option value="'+o+'" '+(o===values[i]?'selected':'')+'>'+(i===9&&o==='拼写'?'单词':o)+'</option>').join('')+'</select>':'<input '+(i===10?'maxlength="80"':'required maxlength="300"')+' name="'+name+'" value="'+esc(values[i])+'">')+'</label>';
  }).join('')+'<button class="goldbtn wide">保存题目</button><span id="entryError" role="alert" class="warn wide"></span></form>');
  const form=$('#entry'),type=form.elements.namedItem('题型'),sub=form.elements.namedItem('科目');
  function showType(){
    const spelling=type.value==='拼写';
    const meaning=form.elements.namedItem('中文释义');
    meaning.disabled=!spelling;meaning.parentElement.style.display=spelling?'':'none';
    if(spelling){
      const known=wordMeaning({q:form.elements.namedItem('题目').value});
      meaning.placeholder=known?'内置释义：'+known:'填写后可用于中英互选题';
    }
    if(spelling)sub.value='英语';
    form.elements.namedItem('题目').parentElement.querySelector('span').textContent=spelling?'英文单词':'题目';
    FIELDS.slice(4,9).forEach(name=>{
      const input=form.elements.namedItem(name);input.disabled=spelling;input.parentElement.style.display=spelling?'none':'';
    });
  }
  type.onchange=showType;form.elements.namedItem('题目').oninput=showType;
  sub.onchange=()=>{if(sub.value!=='英语')type.value='选择';showType()};
  showType();
  $('#entry').onsubmit=async e=>{e.preventDefault();try{
    if(version!==revision)throw Error('题库已更新，请重新打开编辑');
    const f=new FormData(e.target),row=formRow(FIELDS.map(k=>f.get(k)));
    if(r)row.id=r.id;
    if(questions.some(x=>x.id!==row.id&&rowKey(x)===rowKey(row)))throw Error('题库中已有此题');
    await commit(r?questions.map(x=>x.id===r.id?row:x):[row,...questions]);closeDialog();message('题目已保存');
  }catch(err){$('#entryError').textContent=errorText(err)}};
}
$('#single').onclick=()=>entry();
$('#banks').onclick=e=>{
  const id=e.target.dataset.edit||e.target.dataset.delete,r=questions.find(x=>x.id===id);if(!r)return;
  if(e.target.dataset.edit){entry(r);return}
  const version=revision;
  dialog('删除题目','<p>'+esc(r.q)+'</p><div class="againbar"><button class="plain" id="cancelDelete">取消</button><button class="goldbtn" id="deleteQuestion">确认删除</button></div><p id="delError" class="warn"></p>');
  $('#cancelDelete').onclick=closeDialog;
  $('#deleteQuestion').onclick=async()=>{try{if(version!==revision)throw Error('题库已更新，请重新选择');await commit(questions.filter(x=>x.id!==id));closeDialog();message('题目已删除')}catch(err){$('#delError').textContent=errorText(err)}};
};
$('#quizPrompt').onclick=()=>{
  dialog('AI 出题与审题','<p>复制下方提示词，把方括号里的内容换成本班的教学目标。</p><textarea id="quizGuide" aria-label="出题与审题提示词" readonly rows="14" style="width:100%"></textarea>');
  $('#quizGuide').value=$('#quizPromptText').content.textContent.trim();
};
function previewImport(table){
  const {rows,errors}=parseQuestionTable(table);
  let merged;try{merged=mergeRows(rows)}catch(err){errors.push(errorText(err))}
  const version=revision,added=merged?rows.length-merged.skipped:0;
  dialog('导入预览','<p>新增 '+added+' 题 · 重复 '+(merged?.skipped||0)+' 题 · 错误 '+errors.length+' 条</p><div class="warn">'+errors.slice(0,20).map(esc).join('<br>')+'</div><ol class="importlist">'+rows.slice(0,60).map(r=>'<li>'+r.subject+' · '+esc(r.q)+' <small class="muted">'+esc(r.kind==='spelling'?wordMeaning(r)||'待补中文释义':r.options[r.answer])+'</small></li>').join('')+'</ol><button class="goldbtn" id="confirmImport" '+(errors.length||!added?'disabled':'')+'>确认入库</button><p class="warn" id="importError"></p>');
  $('#confirmImport').onclick=async()=>{try{if(version!==revision)throw Error('题库已更新，请重新导入');await commit(merged.next);closeDialog();message('已导入 '+added+' 题')}catch(err){$('#importError').textContent=errorText(err)}};
}
$('#upload').onclick=()=>$('#file').click();
$('#file').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;try{
  if(f.size>8*1024*1024)throw Error('请选择小于 8 MB 的文件');
  const csv=/\.csv$/i.test(f.name),book=XLSX.read(csv?await f.text():await f.arrayBuffer(),{type:csv?'string':'array',raw:true,sheetRows:10003});
  const table=XLSX.utils.sheet_to_json(book.Sheets[book.SheetNames[0]],{header:1,defval:'',blankrows:true,raw:false});
  if(table.length>10001)throw Error('每次最多一万题');previewImport(table);
}catch(err){dialog('导入失败','<p class="warn">'+esc(errorText(err))+'</p>')}};
