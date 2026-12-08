let phase='lobby',round=0,turn=0,battleDraw=null,pool=[],dealt=[],history=[],ready=false;
let solo=false,computerTurn=null,roundAdvanceTimer=0;
const difficultyLevels={
  practice:{fixedDelay:25000,castDelay:1150,accuracy:.79,hint:'电脑在 25 秒后作答'},
  easy:{base:6500,reading:2300,jitter:1400,castDelay:1150,accuracy:.79,hint:'电脑约 6–10 秒作答'},
  normal:{base:3200,reading:1700,jitter:1000,castDelay:850,accuracy:.89,hint:'电脑约 3–6 秒作答'},
  hard:{base:1150,reading:2200,jitter:850,accuracy:.97,hint:'电脑约 1–4 秒作答'}
};
let level='easy';
try{const saved=localStorage.getItem('shanhai-cpu-level');if(Object.hasOwn(difficultyLevels,saved))level=saved}catch{}
function updateDifficulty(){
  $('#difficulty').hidden=!solo;
  document.querySelectorAll('[data-level]').forEach(b=>{const on=b.dataset.level===level;b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on))});
  $('#paceHint').textContent=difficultyLevels[level].hint;
}
$('#difficulty').onclick=e=>{
  const next=e.target.closest('[data-level]')?.dataset.level;
  if(!solo||phase!=='lobby'||!Object.hasOwn(difficultyLevels,next))return;
  level=next;try{localStorage.setItem('shanhai-cpu-level',level)}catch{}updateDifficulty();
};
function playerName(side){
  if(solo&&side===1)return '电脑';
  const profile=net.enabled?net.state?.profiles?.[side]:study.active(side);
  return profile?.name||'P'+(side+1);
}
function clearComputerTurn(){
  if(computerTurn)clearTimeout(computerTurn.timer);
  computerTurn=null;
}
function syncComputerClock(){
  const plan=computerTurn;
  if(!plan)return;
  const paused=phase!=='question'||view!=='arena'||dlg.open||document.hidden;
  if(paused&&plan.timer!==null){
    clearTimeout(plan.timer);plan.remaining=Math.max(0,plan.due-performance.now());plan.timer=null;
  }else if(!paused&&plan.timer===null){
    plan.due=performance.now()+plan.remaining;
    plan.timer=setTimeout(()=>{
      plan.timer=null;
      if(computerTurn!==plan||phase!=='question'||!solo)return;
      if(document.hidden||view!=='arena'||dlg.open){plan.remaining=0;return}
      computerTurn=null;applyAnswer(1,plan.pos);
    },plan.remaining);
  }
}
function planComputerTurn(){
  clearComputerTurn();
  if(!solo)return;
  const {q:current,order}=dealt[1];
  const spelling=current.kind==='spelling';
  const reading=spelling?current.q.length*6:current.q.length+current.options.join('').length*.45;
  const steps=current.subject==='数学'?(current.q.match(/[+−×÷]/g)||[]).length:0;
  const effort=Math.min(1,reading/85+Math.max(0,steps-1)*.23);
  const liningUpSuper=players[1].charge===2;
  const pressing=players[1].hp<players[0].hp&&!liningUpSuper;
  const settings=difficultyLevels[level];
  const accuracy=settings.accuracy-.12*effort+(liningUpSuper?.025:0)-(pressing?.035:0);
  let pos=spelling?current.q.trim():order.indexOf(current.answer);
  if(Math.random()>=accuracy){
    if(spelling){
      pos=pos.slice(0,-1)+(pos.at(-1).toLowerCase()==='x'?'z':'x');
    }else{
      let misses=order.map((_,i)=>i).filter(i=>i!==pos);
      const values=current.options.map(v=>Number.parseFloat(v));
      if(current.subject==='数学'&&values.every(Number.isFinite)){
        const distance=i=>Math.abs(values[order[i]]-values[current.answer]);
        const closest=Math.min(...misses.map(distance));
        misses=misses.filter(i=>distance(i)===closest);
      }
      pos=choose(misses);
    }
  }
  const pace=settings.fixedDelay??(settings.base+effort*settings.reading+Math.random()*settings.jitter+(liningUpSuper?190:pressing?-250:0));
  computerTurn={pos,remaining:Math.round(pace),timer:null};
  syncComputerClock();
}
document.addEventListener('visibilitychange',syncComputerClock);
new MutationObserver(syncComputerClock).observe(dlg,{attributes:true,attributeFilter:['open']});
let chosen=new Set(SUBJECTS);
try{const ids=JSON.parse(localStorage.getItem('shanhai-subjects')||'null');if(Array.isArray(ids))chosen=new Set(ids.filter(x=>SUBJECTS.includes(x)))}catch{}
const compactCombat=$('#compactCombat');
let localCompact=false;
try{localCompact=localStorage.getItem('shanhai-compact')==='1'}catch{}
function compactEnabled(){return net.enabled?!!net.state?.compact:localCompact}
compactCombat.onchange=async()=>{
  if(phase!=='lobby')return;
  if(net.enabled){
    await sendNet('compact',{compact:compactCombat.checked});
    compactCombat.checked=compactEnabled();
  }else{
    localCompact=compactCombat.checked;
    try{localStorage.setItem('shanhai-compact',localCompact?'1':'0')}catch{}
  }
};
const gradeSelect=$('#gradeSelect');
let localGrade='';
try{gradeSelect.value=localStorage.getItem('shanhai-grade')||'';localGrade=gradeSelect.value}catch{}
function matchesGrade(row){
  const grade=net.enabled?net.state?.grade:localGrade;
  return !grade||row.grade===grade;
}
gradeSelect.onchange=async()=>{
  if(phase!=='lobby')return;
  if(net.enabled){
    await sendNet('grade',{grade:gradeSelect.value});
    gradeSelect.value=net.state?.grade||'';
  }else{
    localGrade=gradeSelect.value;
    try{localStorage.setItem('shanhai-grade',localGrade)}catch{}
    lobbyCounts();
  }
};
function freshPlayers(){return HERO.map(()=>({hp:MAX_HP,charge:0,correct:0,count:0,questionNumber:0,locked:false,missed:new Map()}))}
let arenaPolicy={types:['choice','spelling'],only:false,questions:[],name:''};
let arenaPlayable=[];
function refreshArenaPlayable(){
  arenaPlayable=gameRows(questions,arenaPolicy);
}
function poolForMatch(){
  const used=new Set();
  const selected=arenaPlayable.filter(r=>{
    const key=JSON.stringify([r.subject,r.kind==='spelling',r.q.trim().toLowerCase()]);
    if(!chosen.has(r.subject)||!matchesGrade(r)||used.has(key))return false;
    used.add(key);return true;
  });
  return normalQuizRows(selected);
}
function lobbyCounts(){
  refreshArenaPlayable();
  const packLabel=$('#activeArenaPack');packLabel.hidden=!arenaPolicy.name;packLabel.textContent='题包 · '+arenaPolicy.name+(arenaPolicy.only?'（仅此包）':'（混合）');
  refreshPlayerPanel();
  compactCombat.checked=compactEnabled();compactCombat.disabled=net.enabled&&net.side!==0;
  gradeSelect.value=(net.enabled?net.state?.grade:localGrade)||'';gradeSelect.disabled=net.enabled&&net.side!==0;
  $('#subjects').innerHTML=SUBJECTS.map(s=>{
    const n=arenaPlayable.filter(q=>q.subject===s&&matchesGrade(q)&&(q.kind!=='spelling'||wordMeaning(q))).length,active=chosen.has(s);
    return '<button class="subject '+(active?'on':'')+'" aria-pressed="'+active+'" data-sub="'+s+'"><i aria-hidden="true">✓</i><b>'+s+'</b><span>'+n+' 题</span></button>';
  }).join('');
  const count=poolForMatch().length;
  $('#poolSize').textContent=count?'已选 '+chosen.size+' 科 · '+count+' 道备选题':'请选择有题目的学科';
  $('#start').disabled=!ready||!count;
  $('#bankLabel').textContent=SUBJECTS.filter(s=>chosen.has(s)).join(' / ')||'待选学科';
}
function score(){
  return [0,1].map(side=>history.filter(r=>r.winner===side).length);
}
function updateScore(){
  $('#roundScore').textContent=phase==='lobby'?'':('第 '+round+' 回合　'+score().join(' ∶ '));
}
function toLobby(){
  resetCast();clearTimeout(roundAdvanceTimer);dismissVictory();clearComputerTurn();epoch++;phase='lobby';round=0;turn=0;history=[];players=freshPlayers();closeDialog();clearMoves();hud();
  $('#lobby').hidden=false;$('#prompt').hidden=true;$('#cards').hidden=true;
  $('#selectHeroes').hidden=false;$('#skills').hidden=false;$('#restart').hidden=true;$('#restart').textContent='重新开局';
  updateScore();lobbyCounts();
}
$('#subjects').onclick=e=>{
  const s=e.target.closest('[data-sub]')?.dataset.sub;if(!s||phase!=='lobby')return;
  if(net.enabled){if(net.side===0&&net.state){const subs=new Set(net.state.subjects);if(subs.has(s))subs.delete(s);else subs.add(s);sendNet('subjects',{subjects:[...subs]})}return}
  if(chosen.has(s))chosen.delete(s);else chosen.add(s);
  try{localStorage.setItem('shanhai-subjects',JSON.stringify([...chosen]))}catch{}lobbyCounts();
};
$('#start').onclick=async()=>{
  if(net.enabled){if(net.side===0)sendNet('start');return}
  if(phase!=='lobby'||!chosen.size)return;
  const id=epoch;$('#start').disabled=true;
  try{await loadQuestions();await study.prepare();if(epoch!==id||view!=='arena'||phase!=='lobby')return;pool=poolForMatch();if(!pool.length){message('所选学科暂无题目');return}
    battleDraw=createBattleDraw(pool,localDrawProgress());dealt=[];round=0;history=[];stopShowcase();beginRound();
  }catch(err){message(errorText(err))}finally{if(phase==='lobby')lobbyCounts()}
};
function beginRound(){
  resetCast();
  clearTimeout(roundAdvanceTimer);dismissVictory();epoch++;round++;turn=0;closeDialog();players=freshPlayers();clearMoves();hud();phase='question';
  $('#lobby').hidden=true;$('#prompt').hidden=false;$('#cards').hidden=false;
  $('#selectHeroes').hidden=true;$('#skills').hidden=true;$('#restart').hidden=false;
  study.begin();updateScore();nextQuestion();
}
function questionCard(q){
  return q.kind==='spelling'?{q,clue:spellClues(q,battleDraw.anagrams)}:{q,order:battleOptionOrder(q)};
}
function renderQuestionCard(p,i){
  const {q,order}=dealt[i],cpu=solo&&i===1;
  const badge=q.studyReview?'错题复习':cpu?'思考中':p.charge?'气 '+p.charge+' / 3':'待抢答';
  const clue=dealt[i].clue;
  const controls=clue?spellPanel(clue,i,cpu):'<div class="opts">'+order.map((v,j)=>'<button class="opt" data-player="'+i+'" data-pos="'+j+'" '+(cpu?'disabled':'')+'><span class="key">'+(cpu?'ABCD'[j]:keysets[i][j])+'</span><span>'+esc(q.options[v])+'</span></button>').join('')+'</div>';
  return '<section class="qcard p'+(i+1)+'" id="card'+i+'"><div class="ctop"><div class="qmeta"><b>'+esc(playerName(i))+'</b><span>'+HERO[i].name+'</span></div><span class="qnum">'+badge+'</span></div>'+(clue?'':'<h2>'+esc(battleStem(q))+'</h2>')+controls+'</section>';
}
function updateQuestionNumber(){
  const [a,b]=players.map(p=>p.questionNumber);
  $('#questionMeta').textContent=solo||a===b?'第 '+a+' 题':'P1 第 '+a+' 题 · P2 第 '+b+' 题';
}
function nextQuestion(){
  dealt=study.deal(battleDraw,pool).map(questionCard);
  turn++;phase='question';
  $('#questionStatus').textContent='抢答中';$('#stem').hidden=true;$('#stem').textContent='';
  for(const p of players){p.locked=false;p.questionNumber++}
  updateQuestionNumber();
  $('#cards').innerHTML=players.map(renderQuestionCard).join('');
  document.querySelectorAll('#cards .spellpanel').forEach(updateSpellEntry);
  if(solo&&dealt[0].clue&&matchMedia('(pointer:fine)').matches)$('#card0 input').focus({preventScroll:true});
  planComputerTurn();refreshCastActions();maybeQueueCpuCast();
}
function replaceMissedCard(side){
  const p=players[side];
  if(phase!=='question'||!p.locked)return;
  const row=study.replacement(battleDraw,side,dealt[side].q.id,dealt[1-side].q.id);
  dealt[side]=questionCard(row);
  p.locked=false;p.questionNumber++;
  $('#card'+side).outerHTML=renderQuestionCard(p,side);
  updateQuestionNumber();
  const panel=$('#card'+side+' .spellpanel');
  if(panel){
    updateSpellEntry(panel);
    if(solo&&side===0&&matchMedia('(pointer:fine)').matches)panel.querySelector('input').focus({preventScroll:true});
  }
  $('#questionStatus').textContent='抢答中';
  if(solo&&side===1){planComputerTurn();maybeQueueCpuCast()}
}
function resolveQuestion(winner,superMove=false){
  clearComputerTurn();phase='resolving';refreshCastActions();
  document.querySelectorAll('#cards .opt').forEach(b=>{const {q,order}=dealt[+b.dataset.player];b.disabled=true;if(order[+b.dataset.pos]===q.answer)b.classList.add('good')});
  document.querySelectorAll('#cards .spellpanel').forEach(panel=>{
    const side=+panel.dataset.side;spellFeedback(panel,dealt[side].q.q,side===winner);
  });
  let delay=850;
  if(winner!==null){
    const p=players[winner],foe=players[1-winner],variant=(p.correct-1)%3;
    const first=players.every(player=>player.hp===MAX_HP);
    const damage=Math.min(foe.hp,superMove?75:48);foe.hp-=damage;
    if(superMove)power(winner,3);
    startMove(winner,superMove,damage,foe.hp,variant,superMove?0:p.charge,{first,counter:foe.locked});
    delay=moves[winner].duration+110;
    const moveName=superMove?'超必杀 · '+HERO[winner].spell:normalMoveName(HERO[winner],variant);
    $('#questionStatus').textContent=playerName(winner)+'抢答成功'+(solo?' · '+moveName:'');
    $('#card'+winner+' .qnum').textContent=moveName;
    if(!foe.locked)$('#card'+(1-winner)+' .qnum').textContent='未作答';
  }else $('#questionStatus').textContent='双方答错';
  const id=epoch;
  setTimeout(()=>{
    if(epoch!==id||phase!=='resolving')return;
    const [a,b]=players.map(p=>p.hp);
    if(a===0||b===0)finishRound(a>b?0:1);
    else nextQuestion();
  },delay);
}
function answer(side,pos){
  if(phase!=='question'||view!=='arena'||dlg.open)return;
  if(net.enabled){networkAnswer(side,pos);return}
  if(solo&&side!==0)return;
  applyAnswer(side,pos);
}
function applyAnswer(side,pos){
  const {q:current,order}=dealt[side];
  const p=players[side],foe=players[1-side];if(p.locked)return;
  const spelling=current.kind==='spelling';
  if(spelling?(typeof pos!=='string'||pos.length!==current.q.trim().length):(!Number.isInteger(pos)||pos<0||pos>=order.length))return;
  p.locked=true;p.count++;
  const card=$('#card'+side),buttons=[...card.querySelectorAll('.opt')];
  const correct=spelling?pos.toLowerCase()===current.q.trim().toLowerCase():order[pos]===current.answer;
  if(!spelling&&(!solo||side===0)){
    const row={...current,q:battleStem(current),options:order.map(index=>current.options[index]),answer:order.indexOf(current.answer)};
    study.answer(side,row,row.options[pos],correct);
  }
  if(spelling){
    card.querySelector('input').value=pos;
    card.querySelector('.spellpanel').disabled=true;
  }else{
    buttons[pos].classList.add('picked');
    buttons.forEach(b=>b.disabled=true);
  }
  if(!correct){
    if(p.charge<3){p.charge=0;power(side,0)}p.missed.set(current.id,current);
    if(spelling)spellFeedback(card.querySelector('.spellpanel'),current.q);
    else{buttons[pos].classList.add('bad');buttons[order.indexOf(current.answer)].classList.add('good')}
    card.querySelector('.qnum').textContent='答错';missTone();
    if(foe.locked)resolveQuestion(null);
    else{
      $('#questionStatus').textContent=playerName(side)+'答错，即将换题';
      const missed=dealt[side],id=epoch;
      setTimeout(()=>{
        if(epoch===id&&dealt[side]===missed)replaceMissedCard(side);
      },800);
    }
    return;
  }
  p.correct++;p.missed.delete(current.id);p.charge=Math.min(3,p.charge+1);
  resolveQuestion(side);
}
const touchTargets=new Map(),touchClicks=new WeakMap(),battleButtonSelector='[data-pos],'+spellButtonSelector;
function pressBattleButton(b){
  if(b.matches('[data-pos]'))answer(+b.dataset.player,+b.dataset.pos);
  else spellControl(b);
}
$('#cards').addEventListener('pointerdown',e=>{
  const b=e.target.closest(battleButtonSelector);if(!b||b.matches(':disabled'))return;
  if(e.pointerType==='touch')touchTargets.set(e.pointerId,b);
  // A tile tap on the other card must leave a keyboard player's input focused.
  if(b.closest('.spellpanel')&&document.activeElement?.matches('.spellentry input'))e.preventDefault();
});
$('#cards').addEventListener('pointercancel',e=>touchTargets.delete(e.pointerId));
$('#cards').addEventListener('pointerup',e=>{
  const b=touchTargets.get(e.pointerId);touchTargets.delete(e.pointerId);
  if(!b||!b.isConnected||b.matches(':disabled'))return;
  const r=b.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)return;
  e.preventDefault();touchClicks.set(b,performance.now());pressBattleButton(b);
});
$('#cards').addEventListener('click',e=>{
  const b=e.target.closest(battleButtonSelector);
  if(!b||b.matches(':disabled')||(e.detail>0&&performance.now()-(touchClicks.get(b)??-Infinity)<700))return;
  pressBattleButton(b);
});
window.addEventListener('keydown',e=>{
  if(view!=='arena'||phase!=='question'||dlg.open||victoryLayer.open||e.repeat||e.metaKey||e.ctrlKey||e.altKey||e.isComposing||e.target.closest?.('input,textarea,select'))return;
  const letter=e.code==='Semicolon'?';':e.code?.replace('Key','');
  for(let i=0;i<2;i++){
    const j=keysets[i].indexOf(letter),side=net.enabled?net.side:i;
    if(j>=0&&(net.enabled?net.state?.question:dealt[side]?.q)?.kind!=='spelling'){
      e.preventDefault();answer(side,j);return;
    }
  }
});

function finishRound(winner){
  resetCast();
  players.forEach((p,i)=>displayHp(i,p.hp,++actionSerial));
  history.push({winner,turn,hp:players.map(p=>p.hp)});phase=score()[winner]>=WINS_TO_MATCH?'finished':'between';updateScore();
  $('#questionStatus').textContent='第 '+round+' 回合结束';
  $('#restart').textContent=phase==='finished'?'查看赛果':'回合战报';
  if(view==='arena')showRoundVictory(roundDialog);
}
function roundDialog(){
  const done=phase==='finished',wins=score(),last=history.at(-1);
  const who=done?(wins[0]>wins[1]?0:1):last.winner;
  dialog(done?'全场赛果':'回合战报','<p class="bigwin">'+esc(playerName(who))+' · '+HERO[who].name+' 获胜</p><p>回合比分　'+wins.join(' ∶ ')+'</p>'+history.map((r,i)=>'<div class="resultline"><b>第 '+(i+1)+' 回合</b><span>'+r.turn+' 题 · 血量 '+r.hp.join(' ∶ ')+'</span><span>'+esc(playerName(r.winner))+' 胜</span></div>').join('')+playerResultHTML()+'<div class="againbar"><button class="goldbtn" id="advance">'+(done?'返回开局':'开始第 '+(round+1)+' 回合')+'</button></div>','score');
  clearTimeout(roundAdvanceTimer);
  wirePlayerResult();
  const advance=$('#advance'),guest=net.enabled&&net.side===1;
  if(guest){advance.textContent='等待主机';advance.disabled=true;return}
  const fromRound=round,fromEpoch=epoch,matchId=net.state?.match;
  const proceed=()=>{
    if(view!=='arena'||round!==fromRound||epoch!==fromEpoch||net.state?.match!==matchId||phase!==(done?'finished':'between'))return;
    clearTimeout(roundAdvanceTimer);
    if(net.enabled){sendNet(done?'reset':'next',{round:fromRound});return}
    if(done)toLobby();else{$('#restart').textContent='重新开局';beginRound()}
  };
  advance.onclick=proceed;
  if(!done){
    advance.insertAdjacentHTML('afterend','<small class="muted">2 秒后自动开战</small>');
    roundAdvanceTimer=setTimeout(proceed,2200);
  }
}
$('#restart').onclick=()=>{if(net.enabled){netRestart();return}if(phase==='finished'||phase==='between'){roundDialog();return}dialog('重新开局','<p>本场比分将清零。</p><button id="yesRestart" class="goldbtn">返回开局选科</button>');$('#yesRestart').onclick=toLobby};
async function page(v){
  clearTimeout(roundAdvanceTimer);dismissVictory();stopShowcase();closeDialog();view=v;syncComputerClock();$('#arena').hidden=v!=='arena';$('#library').hidden=v!=='library';
  $('#arenaNav').classList.toggle('active',v==='arena');$('#libraryNav').classList.toggle('active',v==='library');
  if((v==='library'||phase==='lobby')&&(!net.enabled||net.side===0)){try{await loadQuestions();ready=true}catch{message('题库读取失败，请重试')}}
  if(view!==v)return;
  if(v==='library')listBanks();else if(net.enabled&&net.state){paintNet(net.state,true)}else if(phase==='lobby')lobbyCounts();else if(phase==='between'||phase==='finished')roundDialog();
}
$('#arenaNav').onclick=$('#return').onclick=()=>page('arena');$('#libraryNav').onclick=()=>page('library');if(!document.documentElement.hasAttribute('data-static-demo'))$('.brand').onclick=e=>{e.preventDefault();page('arena')};
let previewRoster=null;
function restorePreviewRoster(){
  if(!previewRoster)return;
  HERO=previewRoster;previewRoster=null;equipFighters();hud();
}
function previewSuper(side,hero=HERO[side],returnToGallery=false){
  stopShowcase();
  if(hero!==HERO[side]){
    previewRoster=HERO;HERO=HERO.slice();HERO[side]=hero;equipFighters();hud();
  }
  previewSide=side;power(side,3,true);
  startMove(side,true,0,null,0,0);previewTimers.push(setTimeout(()=>{
    stopShowcase();if(returnToGallery&&view==='arena'&&phase==='lobby'&&!dlg.open)$('#skills').click();
  },moves[side].duration+110));
}
$('#skills').onclick=()=>{
  stopShowcase();
  const cards=ROSTER.map(h=>{
    const img=h.pack?heroPortrait(h):CINE_URLS[h.id]||MOTIONS[h.id].portrait;
    return '<article class="film-card" data-hero="'+h.key+'"><div class="film-cover'+(CINE_URLS[h.id]?'':' portrait')+'"><img src="'+img+'" alt=""><div><strong>'+h.name+'</strong><span>'+h.spell+'</span></div></div><div class="film-controls"><button class="goldbtn" data-preview="'+h.key+'">看超杀</button><button class="plain" data-pose="'+h.key+'">胜利演出</button></div></article>';
  });
  dialog('招式图鉴','<div class="film-library">'+cards.join('')+'</div>','gallery');
  document.querySelectorAll('[data-pose]').forEach(b=>b.onclick=()=>{
    const hero=ROSTER.find(h=>h.key===b.dataset.pose);
    closeDialog();prepareEchoes(hero.id);
    playVictory(Math.max(0,HERO.indexOf(hero)),'胜利演出',()=>{
      if(view==='arena'&&phase==='lobby')$('#skills').click();
    },hero);
  });
  document.querySelectorAll('[data-preview]').forEach(b=>b.onclick=()=>{
    closeDialog();const h=ROSTER.find(hero=>hero.key===b.dataset.preview);previewSuper(Math.max(0,HERO.indexOf(h)),h,true);
  });
};
async function initialize(){
  const params=new URLSearchParams(location.search),demo=params.get('demo'),previewId=params.get('victory');
  const starting=ROSTER.find(h=>h.pack&&h.key===params.get('hero'));if(starting)HERO=[starting,HERO[1]];
  const previewHero=ROSTER.find(h=>h.key===previewId);if(previewHero&&!HERO.includes(previewHero))HERO=[previewHero,HERO[1]];
  const selected=ROSTER.find(h=>h.key===demo);if(selected&&!HERO.includes(selected))HERO=[selected,HERO[1]];
  equipFighters();toLobby();
  if(localMode)await useLocal(new URLSearchParams(location.search).get('mode')!=='local');
  else{await connectMode(!!(selected||previewHero));if(net.enabled)return}
  if(location.hash==='#library'){await page('library');return}
  if(params.has('gallery')&&phase==='lobby'&&!selected&&!previewId){$('#skills').click();return}
  if(previewId&&phase==='lobby'){
    const side=HERO.findIndex(h=>h.key===previewId);
    if(side>=0){if(!HERO[side].pack)await prepareVictory(HERO[side].id).decode().catch(()=>{});if(phase==='lobby'&&view==='arena')playVictory(side,'胜利演出')}
  }
  if(selected&&phase==='lobby'){
    const replay=document.createElement('button');replay.className='plain';replay.textContent='重播'+selected.name+'超杀';
    replay.onclick=()=>{if(phase==='lobby'&&!net.enabled&&HERO.includes(selected))previewSuper(HERO.indexOf(selected))};
    $('#lobby').append(replay);replay.click();
  }
}
