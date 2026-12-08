const $=s=>document.querySelector(s),offline=location.protocol==='file:';
const SUBJECTS=['语文','数学','英语'],singleWordPattern=/^[a-z]{2,}$/i,errorText=e=>e.message;
const gameNames={arena:'山海斗场',siege:'封神攻城'};
let current=null,draft=null,busy=false,skippedRows=0;
function report(text,error=false){$('#status').textContent=text;$('#status').dataset.error=String(error)}
function button(text,action){const b=document.createElement('button');b.textContent=text;b.onclick=action;return b}
function safeId(id,limit){return typeof id==='string'&&id.length<=limit&&/^[a-zA-Z0-9_-]+$/.test(id)}
function rowKey(r){return JSON.stringify([r.grade,r.subject,r.kind||'choice',r.q.trim().toLowerCase()])}
function validatePack(pack){
  if(!pack||!safeId(pack.id,64)||!Number.isSafeInteger(pack.version)||pack.version<1||pack.version>1000000)throw Error('题包标识或版本无效');
  if(![pack.name,pack.author,pack.license].every(v=>typeof v==='string'&&v.length<=120)||!pack.name.trim())throw Error('请填写有效的题包名称、作者与授权字段');
  if(!Array.isArray(pack.questions)||!pack.questions.length||pack.questions.length>10000)throw Error('每个题包应有 1 至 10000 题');
  const ids=new Set(), stems=new Set();
  for(const [i,r] of pack.questions.entries()){
    try{
      if(!r||!safeId(r.id,80)||ids.has(r.id)||!Array.isArray(r.options))throw Error('题目标识重复或无效');
      const word=r.kind==='spelling';
      if(!['choice','spelling'].includes(r.kind)||!Number.isInteger(r.answer)||r.answer<0||r.answer>=r.options.length)throw Error('题型或答案无效');
      if(![r.subject,r.grade,r.unit,r.q,...r.options].every(v=>typeof v==='string'&&v.trim()&&v.length<=2000))throw Error('题目字段无效');
      if(word&&(r.options.length!==1||r.options[0]!==r.q||r.answer!==0)||!word&&r.options.length!==4)throw Error('选项格式无效');
      formRow([r.subject,r.grade,r.unit,r.q,...(word?['','','','']:r.options),word?'':'ABCD'[r.answer],word?'单词':'选择',r.meaning||'']);
      const key=rowKey(r);if(stems.has(key))throw Error('同年级同科目已有相同题干');stems.add(key);ids.add(r.id);
      for(const k of ['topic','difficulty','family','explanation'])if(r[k]!==undefined&&(typeof r[k]!=='string'||r[k].length>2000))throw Error('附加字段无效');
    }catch(e){throw Error('第 '+(i+1)+' 题 · '+e.message)}
  }
}
async function read(){
  if(offline)return localTeaching();
  const res=await fetch('/api/teacher/packs',{cache:'no-store'});
  if(!res.ok)throw Error(res.status===403?'请在运行游戏服务的主机上打开教师管理。':'无法读取教师配置');
  return res.json();
}
async function write(next,restore=false){
  if(busy)return false;busy=true;
  try{
    if(!restore){
      const cfg=next.games.siege,rows=next.packs.find(pack=>pack.id===cfg.pack)?.questions||[];
      if(!siegeTypePolicy.compatible(cfg,rows))throw Error('所选题源无法生成已勾选的攻城题型，请调整题包或攻城题型范围。');
    }
    if(offline){
      const old=localTeaching();if(old.revision!==current.revision)throw Error('其他窗口已更新配置，请重新载入');
      const state=restore?old.previous:next;if(!state)throw Error('没有可恢复的版本');
      localStorage.setItem(teachingStorageKey,JSON.stringify({revision:old.revision+1,state,previous:old.state}));
    }else{
      const update=restore?{restore:current.revision-1}:{state:next};
      const res=await fetch('/api/teacher/packs',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision:current.revision,...update})});
      if(!res.ok)throw Error((await res.json().catch(()=>({}))).error||'保存失败');
    }
    current=await read();render();return true;
  }catch(e){report(e.message,true);return false}finally{busy=false}
}
function nearDuplicates(rows){
  const first=new Map(),pairs=[];
  rows.forEach((r,index)=>{
    const core=r.q.toLowerCase().replace(/\d+(?:[.．]\d+)?/g,'#').replace(/[\s，。！？、,?!]+/g,'');
    const key=JSON.stringify([r.subject,r.grade,core]);
    if(first.has(key))pairs.push([first.get(key)+1,index+1]);else first.set(key,index);
  });
  return pairs;
}
const draftPageSize=2;
function review(container,rows,editable=false,start=0){
  const pageSize=editable?draftPageSize:10;
  const list=document.createElement('ol');list.start=start+1;container.replaceChildren(list);
  for(const [offset,r] of rows.slice(start,start+pageSize).entries()){
    const index=start+offset,entry=document.createElement('li');
    function line(tag,style,text){
      const element=document.createElement(tag);element.className=style;element.textContent=text;entry.append(element);
    }
    line('small','review-meta',r.grade+' · '+r.subject+' · '+r.unit);
    line('strong','review-stem',(index+1)+'. '+r.q);
    if(r.kind!=='spelling')line('p','review-options',r.options.map((v,i)=>'ABCD'[i]+'. '+v).join('　'));
    line('p','review-answer',r.kind==='spelling'?'释义：'+(r.meaning||r.q):'答案：'+'ABCD'[r.answer]+'. '+r.options[r.answer]);
    if(r.explanation)line('p','review-explanation','解析：'+r.explanation);
    if(editable){
      const actions=document.createElement('div');actions.className='row-actions';
      actions.append(button('修改',()=>editRow(index)),button('移除',()=>{
        if(!confirm('从本次导入草稿移除这一题？'))return;
        draft.questions.splice(index,1);
        const lastPage=Math.floor(Math.max(0,draft.questions.length-1)/pageSize)*pageSize;
        refreshDraftRows(Math.min(start,lastPage));
      }));entry.append(actions);
    }
    list.append(entry);
  }
  if(rows.length>pageSize){
    const nav=document.createElement('div');nav.className='page-turn';
    const prev=button('上一页',()=>review(container,rows,editable,start-pageSize));
    const next=button('下一页',()=>review(container,rows,editable,start+pageSize));
    prev.disabled=start===0;next.disabled=start+pageSize>=rows.length;
    nav.append(prev,Math.floor(start/pageSize)+1+' / '+Math.ceil(rows.length/pageSize),next);container.append(nav);
  }
}
function editRow(index){
  const r=draft.questions[index],word=r.kind==='spelling',form=$('#editForm'),fields=$('#editOptions');
  fields.replaceChildren();form.elements.q.value=r.q;form.elements.explanation.value=r.explanation||'';$('#rowError').textContent='';
  function input(label,value){
    const l=document.createElement('label'),i=document.createElement('input');i.value=value;i.required=true;l.append(label,i);fields.append(l);return i;
  }
  const options=word?[input('中文释义',r.meaning||'')]:r.options.map((v,i)=>input('选项 '+'ABCD'[i],v));
  const key=word?null:input('正确选项','ABCD'[r.answer]);
  form.onsubmit=e=>{
    e.preventDefault();
    try{
      const q=form.elements.q.value,answers=options.map(i=>i.value);
      const revised=formRow([r.subject,r.grade,r.unit,q,...(word?['','','','']:answers),word?'':key.value,word?'单词':'选择',word?answers[0]:'']);
      const updated={...r,...revised,id:r.id,explanation:form.elements.explanation.value.trim()};
      if(draft.questions.some((item,i)=>i!==index&&rowKey(item)===rowKey(updated)))throw Error('草稿中已有相同题干');
      draft.questions[index]=updated;$('#editRow').close();refreshDraftRows(Math.floor(index/draftPageSize)*draftPageSize);
    }catch(err){$('#rowError').textContent=err.message}
  };
  $('#editRow').showModal();
}
$('#closeEdit').onclick=()=>$('#editRow').close();
function showPack(pack){
  $('#inspectTitle').textContent=pack.name;review($('#inspectBody'),pack.questions);$('#inspect').showModal();
}
function tryPack(pack){
  const items=pack.questions,body=$('#inspectBody');
  function deal(i){
    const r=items[i],title=document.createElement('p'),feedback=document.createElement('p');title.textContent=(i+1)+' / '+items.length+'　'+(r.kind==='spelling'?(r.meaning||'拼写单词'):r.q);
    body.replaceChildren(title);
    function result(correct){
      feedback.textContent=(correct?'正确':'答案：'+(r.kind==='spelling'?r.q:r.options[r.answer]))+(r.explanation?'　'+r.explanation:'');
      body.querySelectorAll('button,input').forEach(el=>el.disabled=true);
      if(i+1<items.length)body.append(button('下一题',()=>deal(i+1)));
    }
    if(r.kind==='spelling'){
      const input=document.createElement('input');input.setAttribute('aria-label','拼写答案');body.append(input,button('核对',()=>result(input.value.trim().toLowerCase()===r.q.toLowerCase())));
    }else r.options.forEach((v,j)=>body.append(button(v,()=>result(j===r.answer))));
    body.append(feedback);
  }
  $('#inspectTitle').textContent='试答 · '+pack.name;deal(0);$('#inspect').showModal();
}
function exportPack(pack){
  const url=URL.createObjectURL(new Blob([JSON.stringify({format:'shanhai-question-pack',schema:1,...pack},null,2)],{type:'application/json'}));
  const a=document.createElement('a');a.download=pack.name+'.json';a.href=url;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function render(){
  const target=$('#packs');target.replaceChildren();
  $('#packCount').textContent='（'+current.state.packs.length+'）';
  const live=$('#liveGames');live.replaceChildren();
  for(const [key,title] of Object.entries(gameNames)){
    const cfg=current.state.games[key],pack=current.state.packs.find(p=>p.id===cfg.pack);
    const item=document.createElement('span');
    item.textContent=title+' · '+(pack?pack.name+(cfg.only?'（仅此包）':' + 原题库'):'原题库');live.append(item);
  }
  $('#importPack').disabled=false;
  const importTarget=$('#importTarget');importTarget.replaceChildren(new Option('按题包名匹配或新建',''));
  if(!current.state.packs.length)target.textContent='还没有题包，导入文件即可开始。';
  for(const p of current.state.packs){
    importTarget.add(new Option('更新 · '+p.name,p.id));
    const div=document.createElement('div'),name=document.createElement('strong');div.className='row';name.textContent=p.name+' · '+p.questions.length+' 题 · v'+p.version;
    div.append(name,button('查看',()=>showPack(p)),button('试答',()=>tryPack(p)),button('导出',()=>exportPack(p)),button('移除',async()=>{
      if(!confirm('移除「'+p.name+'」？使用该包的游戏将恢复原题库。'))return;
      const next=structuredClone(current.state);next.packs=next.packs.filter(entry=>entry.id!==p.id);
      for(const g of Object.values(next.games))if(g.pack===p.id){g.pack='';g.only=false}
      if(await write(next))report('已移除题包');
    }));target.append(div);
  }
  const controls=$('#games');controls.replaceChildren();
  for(const [key,title] of Object.entries(gameNames)){
    const cfg=current.state.games[key],f=document.createElement('fieldset'),legend=document.createElement('legend');legend.textContent=title;
    f.append(legend);const select=document.createElement('select');select.id=key+'Pack';select.setAttribute('aria-label',title+'题包');
    select.add(new Option('原题库',''));for(const p of current.state.packs)select.add(new Option(p.name,p.id));select.value=cfg.pack;f.append(select);
    for(const [id,title,checked] of [['Only','仅用此包',cfg.only],['Choice','普通选择题',cfg.types.includes('choice')],['Spelling','英语词条',cfg.types.includes('spelling')]]){
      const l=document.createElement('label'),b=document.createElement('input');l.style.display='inline-block';b.type='checkbox';b.id=key+id;b.checked=checked;l.append(b,' '+title);f.append(l);
    }
    select.onchange=()=>{const c=document.getElementById(key+'Only');c.disabled=!select.value;if(!select.value)c.checked=false};
    if(key==='siege')siegeTypePolicy.render(f,cfg.formats);
    controls.append(f);select.onchange();
  }
  $('#revision').textContent='配置版本 '+current.revision;$('#restore').disabled=!current.revision;
}
function refreshDraftRows(start=0){
  const prior=current.state.packs.find(p=>p.id===draft.id),pairs=nearDuplicates(draft.questions);
  $('#summary').textContent=(prior?'更新已有题包 v'+prior.version+'。':'新题包。')+'请核对 '+draft.questions.length+' 道题及答案。'+(skippedRows?'已跳过 '+skippedRows+' 道完全重复题。':'');
  $('#similar').textContent=pairs.length?'发现 '+pairs.length+' 组相似题干，请核对题号：'+pairs.slice(0,8).map(p=>p.join(' / ')).join('、'):'';
  $('#savePack').disabled=!draft.questions.length;updateUseChoices();
  review($('#review'),draft.questions,true,start);
}
function selectedGames(){return Array.from(document.querySelectorAll('.toggles input:checked'),box=>box.value)}
function updateUseChoices(){
  const games=selectedGames();
  $('#usePack').disabled=!draft?.questions.length||!games.length;
  $('#useHint').textContent=games.length?games.map(key=>gameNames[key]+'：'+(current.state.games[key].only?'仅用此包':'与原题库混用')).join('；')+'。下次开局生效。':'可多选，下次开局生效。';
}
document.querySelectorAll('.toggles input').forEach(box=>box.onchange=updateUseChoices);
function closeDraft(){
  draft=null;$('#draft').hidden=true;$('#importArea').hidden=false;$('#importPack').focus();
}
function previewDraft(){
  document.querySelectorAll('.toggles input').forEach(box=>box.checked=false);
  $('#credits').open=false;$('#importArea').hidden=true;
  $('#packName').value=draft.name;$('#packAuthor').value=draft.author;$('#packLicense').value=draft.license;
  refreshDraftRows();$('#draft').hidden=false;$('#reviewHeading').focus();report('');
}
$('#importPack').onchange=async event=>{
  const file=event.target.files[0];event.target.value='';draft=null;skippedRows=0;$('#draft').hidden=true;if(!file)return;
  try{
    if(file.size>8*1024*1024)throw Error('单个题包文件最大 8 MB');
    if(/\.json$/i.test(file.name)){
      const {format,schema,...pack}=JSON.parse(await file.text());
      if(format!=='shanhai-question-pack'||schema!==1)throw Error('不支持的题包文件版本');
      validatePack(pack);draft=pack;
    }else{
      const csv=/\.csv$/i.test(file.name),wb=XLSX.read(csv?await file.text():await file.arrayBuffer(),{type:csv?'string':'array',raw:true,sheetRows:10003});
      const table=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1,defval:'',raw:false});
      if(table.length>10001)throw Error('单个题包最多 10000 题');
      const {rows:parsed,errors}=parseQuestionTable(table);if(errors.length)throw Error(errors.slice(0,8).join('；'));
      const rows=[],unique=new Map();
      for(const row of parsed){
        const key=rowKey(row),found=unique.get(key);
        if(!found){unique.set(key,row);rows.push(row);continue}
        const same=found.options[found.answer]===row.options[row.answer]&&JSON.stringify([...found.options].sort())===JSON.stringify([...row.options].sort())&&
          ['unit','meaning','topic','difficulty','family','explanation'].every(field=>found[field]===row[field]);
        if(!same)throw Error('相同题干的答案、选项或教学标注有冲突：'+row.q);
        skippedRows++;
      }
      const name=file.name.replace(/\.[^.]+$/,'').slice(0,120),existing=current.state.packs.find(p=>p.id===$('#importTarget').value)||current.state.packs.find(p=>p.name===name);
      const prior=new Map((existing?.questions||[]).map(r=>[rowKey(r),r.id]));
      for(const row of rows)row.id=prior.get(rowKey(row))||row.id;
      draft={id:existing?.id||freshId(),version:(existing?.version||0)+1,name:existing?.name||name,author:existing?.author||'',license:existing?.license||'',questions:rows};
      validatePack(draft);
    }
    previewDraft();
  }catch(e){draft=null;report(e.message,true)}
};
$('#fromBank').onclick=async()=>{
  skippedRows=0;draft=null;$('#draft').hidden=true;
  try{
    let rows;
    if(offline)rows=JSON.parse(localStorage.getItem('shanhai-questions-v3')||'null')?.questions;
    else{const r=await fetch('/api/questions',{cache:'no-store'});if(!r.ok)throw Error('无法读取原题库');rows=(await r.json()).questions}
    if(!rows)throw Error('此浏览器尚无离线保存的原题库，可先导入 Excel 或 CSV');
    const unit=$('#sourceUnit').value.trim(),grade=$('#sourceGrade').value.trim(),subject=$('#sourceSubject').value;
    if(!unit&&!grade)throw Error('请填写年级或单元以选取题目');
    const selected=rows.filter(r=>r.subject===subject&&(!unit||r.unit===unit)&&(!grade||r.grade===grade));
    if(!selected.length)throw Error('没有符合条件的题，请核对年级和单元名称');
    const entries=selected.map(r=>({id:safeId(r.id,80)?r.id:freshId(),kind:r.kind==='spelling'?'spelling':'choice',
      subject:r.subject,grade:r.grade,unit:r.unit,q:r.q,options:r.options,answer:r.answer,...(r.meaning?{meaning:r.meaning}:{})}));
    draft={id:freshId(),version:1,name:[grade,subject,unit].filter(Boolean).join(' · '),author:'',license:'',questions:entries};
    validatePack(draft);previewDraft();
  }catch(e){draft=null;report(e.message,true)}
};
async function saveDraft(games){
  if(!draft||!current||busy)return;
  try{
    Object.assign(draft,{name:$('#packName').value.trim(),author:$('#packAuthor').value.trim(),license:$('#packLicense').value.trim()});validatePack(draft);
    const next=structuredClone(current.state),prior=next.packs.findIndex(p=>p.id===draft.id);
    let changed=false;
    if(prior<0){
      next.packs.push(draft);changed=true;
    }else{
      const old=next.packs[prior];
      if(JSON.stringify({...old,version:0})!==JSON.stringify({...draft,version:0})){
        if(draft.version<=old.version)throw Error('此版本已存在；要替换内容，请先提高题包版本');
        if(!confirm('将更新已有题包。已选用该包的游戏将在下次开局使用新版，继续？'))return;
        next.packs[prior]=draft;changed=true;
      }
    }
    for(const key of games){
      const cfg=next.games[key];
      if(!draft.questions.some(r=>cfg.types.includes(r.kind)))throw Error(gameNames[key]+'当前启用的题型与题包不匹配，可先仅保存，再到游戏出题设置调整。');
      if(cfg.pack!==draft.id){cfg.pack=draft.id;changed=true}
    }
    const name=draft.name;
    if(changed){
      $('#draft').inert=true;
      try{if(!await write(next))return}
      finally{$('#draft').inert=false}
    }
    closeDraft();
    if(games.length)report('「'+name+'」已用于'+games.map(key=>gameNames[key]).join('、')+'，下次开局生效。');
    else report(changed?'「'+name+'」已保存到题包库。':'相同题包已在库中。');
  }catch(e){report(e.message,true)}
}
$('#savePack').onclick=()=>saveDraft([]);
$('#usePack').onclick=()=>saveDraft(selectedGames());
$('#publish').onclick=async()=>{
  const next=structuredClone(current.state);
  for(const [key,title] of Object.entries(gameNames)){
    const types=['choice','spelling'].filter(k=>document.getElementById(key+(k==='choice'?'Choice':'Spelling')).checked);
    if(!types.length){report(title+'至少启用一种题型',true);return}
    const pack=document.getElementById(key+'Pack').value,only=!!pack&&document.getElementById(key+'Only').checked;
    if(only&&!next.packs.find(p=>p.id===pack)?.questions.some(r=>types.includes(r.kind))){report(title+'的所选题包没有该题型',true);return}
    next.games[key]={pack,only,types};
    if(key==='siege')next.games[key].formats=siegeTypePolicy.read($('#siegePack').closest('fieldset'));
  }
  if(await write(next))report('游戏设置已发布，下次开局生效');
};
$('#restore').onclick=async()=>{if(confirm('恢复上次保存前的题包与游戏设置？')&&await write(null,true))report('已恢复上一版')};
$('#cancel').onclick=()=>{closeDraft();report('')};
$('#closeInspect').onclick=()=>$('#inspect').close();
$('#media').hidden=offline;$('#mediaOffline').hidden=!offline;
read().then(record=>{current=record;render()}).catch(e=>{document.querySelectorAll('button,input,select').forEach(el=>el.disabled=true);report(e.message,true)});
