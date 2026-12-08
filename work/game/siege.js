'use strict';
const siegeNames=['商军','周军'],siegeSkills=['九天神雷','混天绫'];
const siegeField=$('#siegeField'),siegeQuizSlots=[$('#siegeQuiz0'),$('#siegeQuiz1')];
const siegeKeys=[['a','s','d','f'],['j','k','l',';']];
let siegeMatch=null,siegeDeck=null,siegeRows=null,siegePaused=false,siegeSolo=true,siegeRaf=0,siegeLastTime=0;
let siegeReviewSchedule=[[],[]];
let siegeNext=[],siegeTurns=[],siegeWrong=[],siegePrior=[],siegePlayerKeys=[],siegeRound=null;
let siegeContext=null,siegeAudible=true,siegeLatestFx=null,siegeStarting=false;
let siegeMediaBusy=false,siegeDeferredReview=[[],[]],siegeMediaLog=[[],[]],siegeReviewed=[new Set(),new Set()];
let siegeOnlineMode=false,siegeRoomMessage='',siegeRoomLabel='';
let siegeCommanders=[null,null];
function localCommanders(){try{return HeroPacks.active('siege')}catch{return []}}
function applyCommanders(packs){
  siegeCommanders=[null,null];for(const p of packs){HeroPacks.check(p);siegeCommanders[p.side]=p}
  for(const i of [0,1]){
    const p=siegeCommanders[i],face=document.querySelector(i?'.face-zhou':'.face-shang');
    siegeSkills[i]=p?.spell||['九天神雷','混天绫'][i];
    face.style.backgroundImage=p?'url("'+HeroPacks.art(p,'portrait').url+'")':'';
    if(p)HeroPacks.art(p,'cast');
    face.title=p?.name||['闻仲','哪吒'][i];
  }
}
function siegeOwn(side){return siegeOnlineMode?side===siegeOnline.side:!siegeSolo||side===0}
function siegeMediaHold(on){
  siegeMediaBusy=on;siegeLastTime=0;
  if(siegeOnlineMode)siegeOnline.hold('media',on);
}
function siegeRead(key,fallback){
  try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}
}
function siegeSave(key,value){
  try{localStorage.setItem(key,JSON.stringify(value));return true}catch{return false}
}
const siegeLevels={
  easy:{seconds:12,accuracy:.60},
  normal:{seconds:8,accuracy:.78},
  hard:{seconds:4,accuracy:.92}
};
let siegeCpuConfig=null,siegeCpuQuestion=null,siegeOpeningBoard=false;
function siegeRestoreCpu(){
  const saved=siegeRead('fengshen-cpu-v1',{}),level=Object.hasOwn(siegeLevels,saved.level)?saved.level:'easy';
  $('#siegeLevel').value=level;
  $('#siegePace').value=Number.isInteger(saved.seconds)&&saved.seconds>=2&&saved.seconds<=60?saved.seconds:siegeLevels[level].seconds;
}
function siegeCommanderSetup(){
  const packs=localCommanders(),note=$('#siegeCommanderSummary');
  note.hidden=packs.length===0;
  note.textContent=packs.map(p=>['商军','周军'][p.side]+'主将 · '+p.name+' v'+p.version).join('　');
}
siegeCommanderSetup();window.addEventListener('storage',siegeCommanderSetup);
function siegeModeOptions(){
  const solo=$('#siegeMode').value==='solo';
  for(const label of document.querySelectorAll('.cpu-option'))label.hidden=!solo;
  siegeLobby.render();siegeSetupTypes();
}
function siegeCpuOptions(){
  const input=$('#siegePace'),level=$('#siegeLevel').value;
  if(!input.checkValidity())throw Error('电脑每题用时可设为 2 到 60 秒，请输入整数。');
  return {level,seconds:input.valueAsNumber,accuracy:siegeLevels[level].accuracy};
}
$('#siegeLevel').onchange=()=>{$('#siegePace').value=siegeLevels[$('#siegeLevel').value].seconds};
$('#siegeMode').onchange=siegeModeOptions;
siegeRestoreCpu();
function siegeTone(freq,end,length,volume=.045,type='sine'){
  if(!siegeAudible||!siegeContext||siegeContext.state!=='running')return;
  const now=siegeContext.currentTime,osc=siegeContext.createOscillator(),gain=siegeContext.createGain();
  osc.type=type;osc.frequency.setValueAtTime(freq,now);osc.frequency.exponentialRampToValueAtTime(end,now+length);
  gain.gain.setValueAtTime(volume,now);gain.gain.exponentialRampToValueAtTime(.0001,now+length);
  osc.connect(gain).connect(siegeContext.destination);osc.start(now);osc.stop(now+length);
}
function siegeAudioStart(){
  try{siegeContext??=new AudioContext();siegeContext.resume().catch(()=>{})}catch{}
}
let siegePolicyRequest=0;
let siegePackPolicy={only:false,types:['choice','spelling'],questions:[]};
async function siegeBank(roomPolicy=null,online=false){
  const request=++siegePolicyRequest;
  const policy=roomPolicy||await gamePolicy('siege');
  let base=DEFAULT_QUESTIONS;
  if(!policy.only&&!online){
    if(usesLocalContent())base=siegeRead('shanhai-questions-v3',{}).questions??base;
    else{
      const info=await fetch('/api/info',{cache:'no-store'});
      if(!info.ok)throw Error('题库连接失败，请重试');
      if((await info.json()).host){
        const res=await fetch('/api/questions',{cache:'no-store'});
        if(!res.ok)throw Error('题库读取失败，请重试');
        base=(await res.json()).questions;
      }
    }
  }
  if(request!==siegePolicyRequest)return gameRows(base,policy);
  siegePackPolicy=policy;
  siegeLobby.render();
  const label=$('#activeSiegePack');label.textContent=policy.name?'题包 · '+policy.name+(policy.only?'（仅此包）':'（混合）'):'';
  label.hidden=!policy.name;
  return gameRows(base,policy);
}
function siegeScreen(id){
  for(const name of ['Setup','Battle','Result'])$('#siege'+name).hidden=name!==id;
}
const siegeFormatDialog=$('#siegeFormatDialog'),siegeFormatFields=$('#siegeFormatFields');
const siegeDisplay=siegeRead('fengshen-display-v1',{});
const siegeTypeInputs=[$('#siegeType0'),$('#siegeType1')];
let siegeFilters=['',''],siegeSetupBank=DEFAULT_QUESTIONS,siegeResumeAfterFormat=false;
const siegeLayouts=['auto','columns','rows'];
function siegeStoredTypes(){
  const saved=siegeDisplay.types?.[$('#siegeSubject').value];
  return Array.isArray(saved)?saved:['',''];
}
function siegeTypeMenu(types,desired){
  siegeTypeInputs.forEach((select,side)=>{
    select.replaceChildren(new Option('混合轮换',''));
    for(const type of types){
      if(side===1&&$('#siegeMode').value==='solo'&&Object.hasOwn(siegeMedia.labels,type))continue;
      select.add(new Option(siegeQuiz.labels[type],type));
    }
    select.value=[...select.options].some(o=>o.value===desired[side])?desired[side]:'';
  });
}
function siegeCurriculumEnabled(){return !siegePackPolicy.only&&siegePackPolicy.types?.includes('choice')!==false}
function siegeSetupTypes(desired=siegeStoredTypes()){
  const grade=$('#siegeGrade').value,subject=$('#siegeSubject').value;
  const rows=siegeSetupBank.filter(r=>r.subject===subject&&(!grade||r.grade===grade));
  siegeTypeMenu([...siegeQuiz.create(rows,()=>{},{formats:siegePackPolicy.formats,includeCurriculum:siegeCurriculumEnabled()}).types,...(siegePackPolicy.only?[]:siegeLobby.enabled())],desired);
}
$('#siegeDuration').value=Number.isInteger(siegeDisplay.duration)&&siegeDisplay.duration>=30&&siegeDisplay.duration<=1800?siegeDisplay.duration:90;
const siegeGateInput=$('#siegeGateHp');
const siegeSkillInput=$('#siegeAnswersPerSkill');
for(const [input,saved] of [[siegeGateInput,siegeDisplay.gateHp],[siegeSkillInput,siegeDisplay.answersPerSkill]]){
  if(Number.isInteger(saved))input.value=saved;
  if(!input.checkValidity())input.value=input.defaultValue;
}
$('#siegeArrangement').value=siegeLayouts.includes(siegeDisplay.layout)?siegeDisplay.layout:'auto';
siegeTypeInputs.forEach(select=>select.add(new Option('混合轮换','')));
$('#siegeFormatSetup').addEventListener('toggle',async()=>{
  if(!$('#siegeFormatSetup').open||siegeMatch||siegeStarting)return;
  const subject=$('#siegeSubject').value;
  siegeSetupTypes(siegeTypeInputs.map((el,i)=>el.options.length>1?el.value:siegeStoredTypes()[i]));
  try{
    const bank=await siegeBank();
    if(siegeMatch||siegeStarting||subject!==$('#siegeSubject').value)return;
    siegeSetupBank=bank;siegeSetupTypes(siegeTypeInputs.map(el=>el.value));
  }catch{}
});
for(const id of ['siegeGrade','siegeSubject'])$('#'+id).addEventListener('change',()=>{siegeLobby.render();siegeSetupTypes()});
function siegeApplyDisplay(){
  siegeFilters=siegeTypeInputs.map(el=>el.value);
  siegeDisplay.types??={};
  siegeDisplay.types[$('#siegeSubject').value]=siegeFilters.slice();
  siegeDisplay.duration=$('#siegeDuration').valueAsNumber;
  siegeDisplay.gateHp=siegeGateInput.valueAsNumber;
  siegeDisplay.answersPerSkill=siegeSkillInput.valueAsNumber;
  siegeDisplay.layout=$('#siegeArrangement').value;
  $('#siegeBattle').dataset.arrangement=siegeDisplay.layout;
  siegeSave('fengshen-display-v1',siegeDisplay);
}
const siegeWideBoard=matchMedia('(min-width:640px)');
function siegeLayoutChoices(){
  const option=$('#siegeArrangement option[value="columns"]');
  option.disabled=!siegeWideBoard.matches;
  option.textContent=option.disabled?'左右并排（宽屏可用）':'左右并排';
}
siegeLayoutChoices();siegeWideBoard.addEventListener('change',siegeLayoutChoices);
for(const slot of siegeQuizSlots){
  const showFormats=e=>{
    if(slot.inert||!e.target.closest('.sq-ribbon'))return;
    if(e.type==='keydown'&&e.key!=='Enter'&&e.key!==' ')return;
    e.preventDefault();$('#siegeFormats').click();
  };
  slot.addEventListener('click',showFormats);
  slot.addEventListener('keydown',showFormats);
}
$('#siegeFormats').onclick=()=>{
  if(!siegeMatch||siegeMatch.s.over||siegeOnlineMode)return;
  siegeResumeAfterFormat=!siegePaused;
  if(siegeResumeAfterFormat)siegePause();
  $('#siegeDialogFields').append(siegeFormatFields);
  siegeFormatDialog.returnValue='cancel';siegeFormatDialog.showModal();
};
function siegeCloseFormat(apply){
  const previous=siegeFilters.slice();
  $('#siegeFormatHome').append(siegeFormatFields);
  if(apply){
    siegeApplyDisplay();
    for(const side of [0,1]){
      const type=siegeFilters[side],shown=siegeQuizSlots[side].firstElementChild?.dataset.sqType;
      if(type&&type!==previous[side]&&type!==shown&&siegeNext[side]===null)siegeDeal(side,true);
    }
  }else{
    siegeTypeInputs.forEach((el,i)=>el.value=siegeFilters[i]);
    $('#siegeArrangement').value=$('#siegeBattle').dataset.arrangement;
  }
  siegeFormatDialog.close();
  if(siegeResumeAfterFormat&&siegePaused&&!document.hidden)siegePause();
}
siegeFormatDialog.addEventListener('submit',e=>{
  e.preventDefault();siegeCloseFormat(e.submitter?.value==='apply');
});
siegeFormatDialog.addEventListener('cancel',e=>{e.preventDefault();siegeCloseFormat(false)});
function siegeDeal(side,replacing=false){
  const n=replacing?siegeTurns[side]:++siegeTurns[side];
  const reviewId=n===2?siegeReviewSchedule[side][0]:n===5?siegeReviewSchedule[side][1]:null;
  const opening=n===1&&siegeOpeningBoard?['siege/spelling/七年级/1','siege/chunks/七年级/1'][side]:null;
  const type=siegeDeck.deal(side,siegeQuizSlots[side],reviewId||opening,siegeFilters[side],!!reviewId);
  if(siegeSolo&&side===1&&type){
    siegeQuizSlots[side].inert=true;
    const total=Number(siegeQuizSlots[side].firstElementChild.dataset.sqTotal);
    const now=siegeMatch.s.time;
    const deadline=replacing?siegeCpuQuestion.deadline:(siegeCpuQuestion?.deadline||0)+siegeCpuConfig.seconds;
    // The display time of the previous answer is included in the interval between submissions.
    siegeCpuQuestion={start:now,deadline,total,done:0,
      miss:Math.random()<siegeCpuConfig.accuracy?-1:Math.floor(Math.random()*total)};
  }
  return type;
}
function siegeAnswer(side,result){
  const engine=siegeMatch;
  if(!engine||engine.s.over||siegePaused||siegeNext[side]!==null)return;
  if(siegeOnlineMode&&!siegeOwn(side))return;
  const kind=engine.answer(side,result.correct);
  siegeReviewed[side].add(result.id);
  if(Object.hasOwn(siegeMedia.labels,result.type)){
    siegeMediaLog[side].push(result);
  }
  if(!result.correct)siegeWrong[side].push(result);
  if(side===0||!siegeSolo){
    if(result.correct)siegeTone(kind==='ram'?190:370,kind==='ram'?85:550,.14);
    else siegeTone(160,95,.16,.035);
  }
  siegeNext[side]=engine.s.time+(Object.hasOwn(siegeMedia.labels,result.type)?3:result.correct?.6:1.4);
  siegeHUD();
}
function siegeCPU(s){
  const q=siegeCpuQuestion;
  if(!q||siegeNext[1]!==null)return;
  const progress=Math.min(1,(s.time-q.start)/(q.deadline-q.start));
  const due=Math.floor(progress*q.total+1e-8);
  while(q.done<due){
    if(!siegeDeck.computerKey(1,q.done!==q.miss))break;
    q.done++;
  }
}
function siegeSkill(side){
  if(!siegeMatch||siegePaused||!siegeMatch.skill(side))return;
  if(siegeOnlineMode)return;
  const overlay=$('#siegeCutin');
  siegeMagic.updateCutin(overlay,siegeMatch.s.cast,siegeMatch.s.time);
  const thunder=(siegeCommanders[side]?.preset||['thunder','binding'][side])==='thunder';
  siegeTone(thunder?160:440,thunder?46:840,.47,.07,'triangle');siegeHUD();
}
let siegeHudToken='';
function siegeHUD(){
  const s=siegeMatch.s;
  const remaining=Math.ceil(s.duration-s.time);
  const token=[remaining,...s.hp,s.cast?.side,s.cast?.portrait,siegePaused,s.over,...s.armyStats.map(a=>a.correct+'-'+a.charges)].join('/');
  if(token===siegeHudToken)return;
  siegeHudToken=token;
  $('#siegeClock').textContent=String(Math.floor(remaining/60)).padStart(2,'0')+':'+String(remaining%60).padStart(2,'0');
  for(const side of [0,1]){
    const hp=s.hp[side],a=s.armyStats[side];
    const progress=$('#siegeHp'+side);
    progress.max=s.maxGateHp;progress.value=hp;
    $('#siegeHpText'+side).textContent=String(hp);
    progress.parentElement.style.setProperty('--lost',(100*(1-hp/s.maxGateHp))+'%');
    $('#siegeCount'+side).textContent='答对 '+a.correct+' 题　·　再对 '+(3-a.correct%3)+' 题出车';
    const bar=$('#siegeCharge'+side),threshold=s.answersPerSkill;
    const skillProgress=(a.correct%threshold)+'/'+threshold;
    if(threshold===6){
      const lit=a.charges?threshold:a.correct%threshold;
      [...bar.children].forEach((cell,i)=>cell.classList.toggle('lit',i<lit));
    }else{
      bar.textContent=a.charges?'可释放 ×'+a.charges:'蓄力 '+skillProgress;
    }
    bar.setAttribute('aria-label','技能蓄力 '+skillProgress+'，可用 '+a.charges+' 次');
    const btn=$('#siegeSkill'+side);btn.disabled=siegePaused||s.over||!a.charges||!!s.cast||!siegeOwn(side);
    btn.textContent=siegeSkills[side]+(a.charges?' ×'+a.charges:' '+skillProgress);
  }

}
function siegeReport(report){
  // Earlier reports stored a 100-point scale and showed three points for each.
  const hp=report.maxGateHp?report.hp:report.hp.map(value=>value*3);
  siegeScreen('Result');
  $('#siegeWinner').textContent=report.winner===null?'两军战平':siegeNames[report.winner]+'获胜';
  $('#siegeSummary').innerHTML='<p>'+ (report.hp.includes(0)?'城门攻破':'时间到，按城门耐久结算')+'</p>'+
    report.stats.map((a,i)=>'<p><b>'+siegeNames[i]+'</b>　城防 '+hp[i]+'　答对 '+a.correct+' / '+(a.correct+a.wrong)+'　步兵 '+a.soldiers+'　攻城车 '+a.rams+'　技能 '+a.casts+'</p>').join('');
  $('#siegeReview').innerHTML='<h2>本场错题</h2>'+report.wrong.map((items,i)=>{
    if((report.solo&&i===1)||(report.onlineSide!=null&&report.onlineSide!==i))return '';
    return '<div><h3>'+siegeNames[i]+'</h3>'+(items.length?items.map(x=>'<p><b>'+esc(x.stem)+'</b><br>作答　'+esc(x.wrong)+'<br>正确　'+esc(x.answer)+'</p>').join(''):'<p>本场没有错题</p>')+'</div>';
  }).join('');
  const log=(report.media||[]).flat();
  if(log.length){
    const review=$('#siegeReview'),title=document.createElement('h2');title.textContent='听说题复盘';review.append(title);
    for(const r of log){
      const block=document.createElement('p'),lines=[(r.correct?'✓ ':'✗ ')+r.stem];
      if(r.transcript)lines.push('识别结果　'+r.transcript);
      if(r.script)lines.push('听力原文　'+r.script);
      if(r.answer)lines.push('参考答案　'+r.answer);
      if(r.feedback)lines.push(r.feedback);
      for(const diff of r.diffs||[])lines.push('原文「'+(diff.expected||'')+'」／读作「'+(diff.actual||'')+'」');
      block.textContent=lines.join('\n');block.style.whiteSpace='pre-line';review.append(block);
      const key=siegeLobby.find(r.id)?.audio;
      if(key&&(SIEGE_MEDIA_AUDIO[key]||/^\/api\/siege\/media\/audio\/custom-[a-f0-9]{32}$/.test(key))){
        const player=document.createElement('audio');player.controls=true;player.preload='none';player.src=SIEGE_MEDIA_AUDIO[key]||key;review.append(player);
      }
    }
  }
}
function siegeFinish(){
  const s=siegeMatch.s;
  siegeDeck.suspend?.();
  siegeRound={winner:s.winner,maxGateHp:s.maxGateHp,hp:s.hp.slice(),stats:s.armyStats,wrong:siegeWrong,solo:siegeSolo,onlineSide:siegeOnlineMode?siegeOnline.side:null,media:siegeMediaLog};
  for(const i of [0,1]){
    if(!siegeOwn(i))continue;
    const retained=[...siegeDeferredReview[i],...siegePrior[i].filter(r=>!siegeReviewed[i].has(r.id)),...siegeWrong[i]];
    const unique=[...new Map(retained.map(r=>[r.id,r])).values()];
    siegeSave(siegePlayerKeys[i],unique);
  }
  siegeSave('fengshen-last-v1',siegeRound);
  siegeHUD();siegeTone(240,480,.43,.06,'triangle');siegeReport(siegeRound);
  if(siegeOnlineMode)siegeOnline.leave();
}
function siegeFrame(stamp){
  if(!siegeMatch||(!siegeOnlineMode&&siegePaused))return;
  if(siegeOnlineMode){
    const paused=siegeOnline.paused;
    if(paused&&!siegePaused)siegeDeck.suspend?.();
    siegePaused=paused;
    $('#siegePause').textContent=siegeOnline.held('manual')?'继续':'暂停';
    for(const i of [0,1])siegeQuizSlots[i].inert=paused||!siegeOwn(i);
  }
  const s=siegeMatch.s;
  let dt=siegeLastTime?Math.min(.16,Math.max(0,(stamp-siegeLastTime)/1000)):0;
  siegeLastTime=stamp;
  if(siegeMediaBusy&&!siegeOnlineMode)dt=0;
  while(dt>.00001&&!s.over){const slice=Math.min(1/60,dt);siegeMatch.step(slice);dt-=slice}
  if(!s.over){
    for(const side of [0,1])if(siegeNext[side]!==null&&s.time>=siegeNext[side]){
      siegeNext[side]=null;siegeDeal(side);
    }
    if(siegeSolo){siegeCPU(s);if(s.units.some(u=>u.side===0&&u.dead===null)&&s.armyStats[1].charges)siegeSkill(1)}
  }
  const fx=s.effects.findLast(f=>(f.type==='thunder'||f.type==='silkSnap')&&f.age<.15)||s.effects.findLast(f=>f.type==='hit');
  if(fx&&fx.age<.18&&fx!==siegeLatestFx){
    siegeLatestFx=fx;
    if(fx.type==='thunder'){siegeTone(130,35,.64,.11,'sawtooth');siegeTone(910,70,.12,.07,'square')}
    else if(fx.type==='silkSnap'){siegeTone(780,180,.27,.05,'triangle');siegeTone(180,400,.20,.04)}
    else{siegeTone(740,230,.065,.024,'square');siegeTone(145,58,.11,.028,'triangle')}
  }
  siegeHUD();siegeMagic.updateCutin($('#siegeCutin'),s.cast,s.time);renderSiege(siegeField,s);
  if(s.over){siegeFinish();return}
  siegeRaf=requestAnimationFrame(siegeFrame);
}
function siegePause(){
  if(!siegeMatch||siegeMatch.s.over||$('#siegeBattle').hidden)return;
  if(siegeOnlineMode){
    siegeDeck.suspend?.();
    siegeOnline.hold('manual',!siegeOnline.held('manual'));return;
  }
  siegePaused=!siegePaused;
  if(siegePaused)siegeDeck.suspend?.();
  for(let i=0;i<2;i++)siegeQuizSlots[i].inert=siegePaused||(siegeSolo&&i===1);
  $('#siegePause').textContent=siegePaused?'继续':'暂停';siegeHUD();
  $('#siegeBattle').classList.toggle('paused',siegePaused);
  siegeMagic.updateCutin($('#siegeCutin'),siegePaused?null:siegeMatch.s.cast,siegeMatch.s.time);
  if(siegePaused)cancelAnimationFrame(siegeRaf);
  else{siegeLastTime=0;siegeRaf=requestAnimationFrame(siegeFrame)}
}
function siegeExit(){
  cancelAnimationFrame(siegeRaf);siegeMatch=null;siegeDeck?.clear();siegeOnline.leave();
  siegeOnlineMode=false;siegeMediaBusy=false;siegeRoomMessage='';siegeRoomLabel='';
  $('#siegeRoomStatus').textContent='';$('#siegeNetStatus').textContent='';siegeScreen('Setup');
  $('#siegeHistory').disabled=!siegeRound&&!siegeRead('fengshen-last-v1',null);
}
async function siegeStart(){
  if(siegeStarting)return;
  siegeStarting=true;$('#siegeStart').disabled=true;$('#siegeStartError').textContent='';siegeAudioStart();
  try{
    const mode=$('#siegeMode').value,online=mode==='online';
    siegeOnlineMode=online;siegeSolo=mode==='solo';siegeCpuQuestion=null;
    if(siegeSolo)siegeCpuConfig=siegeCpuOptions();
    const code=$('#siegeRoomCode').value.trim(),joining=online&&!!code;
    if(!joining){
      if(!$('#siegeDuration').checkValidity())throw Error('本局时长可设为 30 到 1800 秒，请输入整数。');
      if(!siegeGateInput.checkValidity())throw Error('城门血量可设为 1 到 9999，请输入整数。');
      if(!siegeSkillInput.checkValidity())throw Error('每次技能所需答对题数可设为 1 到 99，请输入整数。');
    }
    if(online&&usesLocalContent())throw Error('请通过游戏服务地址创建或加入房间。');
    if(joining&&!/^\d{6}$/.test(code))throw Error('请输入六位房间号。');
    let [bank]=await Promise.all([siegeBank(null,online),siegeLobby.refresh()]);
    let desired=siegeTypeInputs.map((el,i)=>el.options.length===1?siegeStoredTypes()[i]:el.value);
    let config={duration:$('#siegeDuration').valueAsNumber,gateHp:siegeGateInput.valueAsNumber,answersPerSkill:siegeSkillInput.valueAsNumber,
      grade:$('#siegeGrade').value,subject:$('#siegeSubject').value,types:desired,mediaTypes:siegeLobby.enabled()};
    config.commanders=joining?[]:localCommanders();
    let side=0;
    if(online){
      const ticket=joining?await siegeOnline.join(code):await siegeOnline.create(config);
      config=ticket.config;side=ticket.side;desired=config.types;
      bank=await siegeBank(await siegeOnline.bank(),true);
      const roster=(config.commanders||[]).map(p=>p.name+' v'+p.version).join('、');
      siegeRoomLabel='房间 '+ticket.code+' · '+siegeNames[side]+(roster?' · '+roster:'');
      $('#siegeRoomStatus').textContent=siegeRoomLabel+'　'+siegeRoomMessage;
      $('#siegeRoomCancel').hidden=false;$('#siegeSetup').classList.add('room-waiting');
      for(const el of document.querySelectorAll('#siegeSetup .deployment,#siegeMediaSetup,#siegeRoomCode,#siegeFormatSetup'))el.inert=true;
      $('#siegeGrade').value=config.grade;$('#siegeSubject').value=config.subject;
      $('#siegeDuration').value=config.duration;siegeGateInput.value=config.gateHp;siegeSkillInput.value=config.answersPerSkill;
      await siegeOnline.ready();
    }
    applyCommanders(config.commanders||[]);
    const {grade,subject}=config;
    siegeRows=bank.filter(r=>r.subject===subject&&(!grade||r.grade===grade));
    const mediaRows=mode==='duo'||siegePackPolicy.only?[]:siegeLobby.rows().filter(r=>config.mediaTypes.includes(r.type));
    if(!siegeRows.length&&!mediaRows.length)throw Error('所选科目和年级没有题目，请换一个组合。');
    cancelAnimationFrame(siegeRaf);siegeDeck?.clear();
    siegePaused=false;siegeMediaBusy=false;
    const slots=siegeRead('shanhai-study-v1:slots',[]);
    siegePlayerKeys=[0,1].map(i=>'fengshen-review-v1:'+(slots[online?0:i]||'seat'+(online?0:i))+':'+subject+':'+grade);
    const eligible=new Set(mediaRows.map(r=>r.id));
    siegePrior=siegePlayerKeys.map(key=>siegeRead(key,[]));
    siegeDeferredReview=siegePrior.map(items=>items.filter(r=>Object.hasOwn(siegeMedia.labels,r.type)&&!eligible.has(r.id)));
    siegePrior=siegePrior.map((items,i)=>items.filter(r=>!siegeDeferredReview[i].includes(r)));
    siegeWrong=[[],[]];siegeMediaLog=[[],[]];siegeReviewed=[new Set(),new Set()];siegeNext=[null,null];siegeTurns=[0,0];
    siegeOpeningBoard=siegeCurriculumEnabled()&&grade==='七年级'&&subject==='英语'&&!siegeRead('fengshen-board-seen-v1',false);
    siegeSetupBank=bank;
    siegeMatch=online?siegeOnline.battle():createSiegeBattle(config.duration,config.gateHp,config.answersPerSkill,config.commanders);
    const drawKeys=siegePlayerKeys.map((key,i)=>key.replace('fengshen-review-v1:','fengshen-draw-v1:')+(siegePackPolicy.only?':pack:'+siegePackPolicy.pack:'')+(siegeSolo&&i===1?':cpu':''));
    siegeDeck=siegeQuiz.create(siegeRows,siegeAnswer,{mode,side,mediaRows,onBusy:siegeMediaHold,formats:siegePackPolicy.formats,includeCurriculum:siegeCurriculumEnabled(),
      progress:drawKeys.map(key=>siegeRead(key,{})),
      save:(i,progress)=>siegeSave(drawKeys[i],progress)});
    if(!siegeDeck.types.length)throw Error('所选年级、学科和模式没有已启用的题型。请调整开局设置，或在教师管理中更改攻城题型范围。');
    siegeTypeMenu(siegeDeck.types,desired);siegeApplyDisplay();
    siegeReviewSchedule=siegePrior.map((records,i)=>siegeDeck.scheduleReviews(i,records.map(record=>record.id),siegeFilters[i]));
    for(const i of [0,1]){
      siegeQuizSlots[i].inert=!siegeOwn(i);
      if(online&&i!==side){
        const note=document.createElement('p');note.className='sq-empty';note.textContent='对方在自己的设备上作答';siegeQuizSlots[i].replaceChildren(note);
      }else if(!siegeDeal(i))throw Error('题库中没有可出的完整题，请换一个年级或科目。');
    }
    $('#siegeFormats').disabled=online;$('#siegeNetStatus').textContent=online?siegeRoomLabel:'';
    if(siegeOpeningBoard)siegeSave('fengshen-board-seen-v1',true);
    $('#shangTitle').textContent='商军'+(siegeCommanders[0]?' · '+siegeCommanders[0].name:'');
    $('#zhouTitle').textContent='周军'+(siegeCommanders[1]?' · '+siegeCommanders[1].name:'')+(siegeSolo?' · 电脑':'');
    if(siegeSolo)siegeSave('fengshen-cpu-v1',{level:siegeCpuConfig.level,seconds:siegeCpuConfig.seconds});
    $('#siegePause').textContent='暂停';$('#siegeBattle').classList.remove('paused');
    for(const side of [0,1]){
      const bar=$('#siegeCharge'+side),threshold=siegeMatch.s.answersPerSkill;
      bar.classList.toggle('numeric-charge',threshold!==6);
      bar.innerHTML=threshold===6?'<i></i>'.repeat(threshold):'';
    }
    siegeHudToken='';siegeScreen('Battle');siegeLastTime=0;siegeHUD();
    siegeMagic.updateCutin($('#siegeCutin'),null,0);renderSiege(siegeField,siegeMatch.s);siegeRaf=requestAnimationFrame(siegeFrame);
  }catch(e){siegeExit();$('#siegeStartError').textContent=e.message}
  finally{siegeStarting=false;$('#siegeStart').disabled=false;$('#siegeRoomCancel').hidden=true;$('#siegeSetup').classList.remove('room-waiting');
    for(const el of document.querySelectorAll('#siegeSetup .deployment,#siegeMediaSetup,#siegeRoomCode,#siegeFormatSetup'))el.inert=false;
  }
}
$('#siegeStart').onclick=siegeStart;
$('#siegeStart').disabled=false;
$('#siegePause').onclick=siegePause;
$('#siegeQuit').onclick=siegeExit;
$('#siegeReplay').onclick=()=>{if(siegeOnlineMode||(!siegeMatch&&$('#siegeMode').value==='online')){siegeExit();$('#siegeRoomCode').value='';siegeModeOptions()}else siegeStart()};
$('#siegeToSetup').onclick=siegeExit;
$('#siegeHistory').disabled=!siegeRead('fengshen-last-v1',null);
$('#siegeHistory').onclick=()=>{const report=siegeRound||siegeRead('fengshen-last-v1',null);if(report)siegeReport(report)};
for(const i of [0,1])$('#siegeSkill'+i).onclick=()=>siegeSkill(i);
$('#siegeSound').onclick=()=>{siegeAudible=!siegeAudible;if(siegeAudible)siegeAudioStart();$('#siegeSound').textContent=siegeAudible?'音效开':'音效关'};
document.addEventListener('visibilitychange',()=>{if(document.hidden){if(siegeOnlineMode)siegeDeck?.suspend?.();else if(!siegePaused)siegePause()}});
document.addEventListener('keydown',e=>{
  if(siegeFormatDialog.open||e.repeat||e.metaKey||e.ctrlKey||e.altKey||$('#siegeBattle').hidden)return;
  const k=e.key.toLowerCase();
  if(k==='escape'){e.preventDefault();siegePause();return}
  if(siegePaused)return;
  if(!$('#siegeCutin').hidden){e.preventDefault();return}
  for(const i of [0,1].filter(siegeOwn)){
    if(k===(i===0?'q':'u')){e.preventDefault();siegeSkill(i);return}
    const idx=siegeKeys[i].indexOf(k);
    if(idx>=0){e.preventDefault();siegeDeck.key(i,idx);return}
  }
});
const siegePads=new Map();
function siegePadPoll(){
  for(const pad of Array.from(navigator.getGamepads?.()||[]).filter(Boolean)){
    const prev=siegePads.get(pad.index)||[],down=pad.buttons.map((b,j)=>b.pressed&&!prev[j]);
    siegePads.set(pad.index,pad.buttons.map(b=>b.pressed));
    if(!$('#siegeSetup').hidden&&down[3]){$('#siegeMode').value='duo';siegeModeOptions();siegeStart();continue}
    if(siegeFormatDialog.open||$('#siegeBattle').hidden||!siegeMatch)continue;
    if(down[9]){siegePause();continue}
    if(siegePaused||!$('#siegeCutin').hidden)continue;
    const side=siegeOnlineMode?siegeOnline.side:siegeSolo?0:(pad.index%2===0?1:0);
    if(down[4]||down[5])siegeSkill(side);
    for(let j=0;j<4;j++)if(down[j])siegeDeck.key(side,j);
  }
  requestAnimationFrame(siegePadPoll);
}
if(navigator.getGamepads)requestAnimationFrame(siegePadPoll);

siegeOnline.onStatus=message=>{
  siegeRoomMessage=message;
  $('#siegeRoomStatus').textContent=[siegeRoomLabel,message].filter(Boolean).join('　');
  $('#siegeNetStatus').textContent=message||siegeRoomLabel;
};
siegeOnline.onClose=message=>{
  if(siegeMatch&&!siegeMatch.s.over){siegeExit();$('#siegeStartError').textContent=message}
};
$('#siegeRoomCancel').onclick=()=>siegeOnline.leave();
$('#siegeRoomCode').oninput=()=>siegeLobby.render();
$('#siegeMediaSetup').addEventListener('toggle',()=>{
  if($('#siegeMediaSetup').open)siegeLobby.refresh().then(()=>siegeSetupTypes(siegeTypeInputs.map(el=>el.value)));
});
window.addEventListener('pagehide',()=>siegeOnline.leave());
siegeModeOptions();
Promise.all([siegeBank(),siegeLobby.refresh()]).then(([bank])=>{
  if(!siegeMatch&&!siegeStarting){siegeSetupBank=bank;siegeSetupTypes(siegeStoredTypes())}
}).catch(error=>{if(!siegeMatch&&!siegeStarting)$('#siegeStartError').textContent=error.message});
