const net={enabled:false,side:null,token:'',info:null,state:null,serial:0,busy:false,answerBusy:false,ack:'',revealed:'',timer:0,actionId:'',connected:false};
async function api(route,body){
  const headers={};if(net.heroRevision)headers['X-Hero-Revision']=net.heroRevision;if(net.token)headers.Authorization='Bearer '+net.token;
  const options={headers,cache:'no-store'};
  if(body){headers['Content-Type']='application/json';options.method='POST';options.body=JSON.stringify(body)}
  const res=await fetch(route,options);
  if(!res.ok){
    const d=await res.json().catch(()=>({}));const err=Error(d.error||'连接失败，请重试');err.status=res.status;throw err;
  }
  return res.json();
}
async function connectMode(preview,mode=new URLSearchParams(location.search).get('mode')){
  solo=false;clearComputerTurn();updateModeLabels();
  net.enabled=true;$('#start').disabled=true;
  try{
    net.info=await api('/api/info');net.side=net.info.host?0:1;
    $('#libraryNav').hidden=!net.info.host;
    if(net.info.host)await loadQuestions();
    if(net.info.host&&(preview||mode==='local'||mode==='solo')){await useLocal(mode==='solo');return}
    await joinNetwork();
  }catch(err){showConnectError(err)}
}
function showConnectError(err){
  net.connected=false;$('#netPanel').hidden=false;$('#lobby').hidden=false;$('#cards').hidden=true;$('#prompt').hidden=true;
  $('#netPanel').innerHTML='<strong>局域网联机</strong><p role="status">'+esc(errorText(err))+'</p><button class="plain" id="retryJoin">重新连接</button>'+(net.info?.host?' <button class="goldbtn" id="useSolo">单人挑战</button> <button class="plain" id="useLocal">同屏对战</button>':'');
  if(err.status===409&&net.info?.host){const takeover=document.createElement('button');takeover.className='goldbtn';takeover.textContent='在此接管 P1';takeover.onclick=()=>joinNetwork(true).catch(showConnectError);$('#netPanel').append(' ',takeover)}
  $('#retryJoin').onclick=()=>connectMode(false);if($('#useLocal'))$('#useLocal').onclick=()=>useLocal();if($('#useSolo'))$('#useSolo').onclick=()=>useLocal(true);
  $('#start').disabled=true;$('#selectHeroes').hidden=true;
}
function updateModeLabels(){
  updateDifficulty();
  $('#arena h1').textContent=solo?'单人挑战':'双人对战';
  $('.bottombar span:last-child').textContent='键盘 / 触控';
}
function setModeURL(value){
  if(localMode)return;
  const u=new URL(location.href);
  if(value)u.searchParams.set('mode',value);else u.searchParams.delete('mode');
  window.history.replaceState(null,'',u);
}
async function useLocal(single=false){
  registerArenaPacks(arenaPackList());HERO=HERO.map((h,i)=>ROSTER.find(x=>x.key===h.key)||ROSTER[i?6:0]);equipFighters();
  net.heroRevision='';net.serial++;net.enabled=false;net.state=null;net.connected=false;net.busy=false;net.answerBusy=false;clearTimeout(net.timer);$('#netStatus').hidden=true;
  solo=single;updateModeLabels();setModeURL(solo?'solo':'local');
  $('#netPanel').hidden=false;
  $('#netPanel').innerHTML='<div class="modebar"><b>'+(solo?'单人挑战 · 对战电脑':'双人同屏')+'</b><button class="plain" id="switchLocal">'+(solo?'双人同屏':'单人挑战')+'</button>'+(net.info?.host?'<button class="plain" id="useNetwork">局域网联机</button>':'')+'</div>';
  $('#switchLocal').onclick=()=>useLocal(!solo);
  if($('#useNetwork'))$('#useNetwork').onclick=()=>{setModeURL(null);connectMode(false,'network')};
  $('#start').textContent=solo?'开始单人挑战':'开始对战';$('#selectHeroes').textContent=solo?'选将':'双人选将';
  ready=false;toLobby();
  try{await loadQuestions();if(!net.enabled&&phase==='lobby'){ready=true;lobbyCounts()}}catch{message('题库读取失败，请重试')}
}
async function leaveForLocal(single){
  if(net.busy||net.state?.phase!=='lobby')return;
  net.busy=true;net.serial++;
  try{
    await api('/api/play',{name:'leave',match:net.state.match});
  }catch(err){
    if(err.status!==401){net.busy=false;message(errorText(err));pollNet(net.serial);return}
  }
  await useLocal(single);
}
async function joinNetwork(takeover=false){
  const serial=++net.serial;net.heroRevision='';net.enabled=true;net.state=null;net.ack='';net.actionId='';net.revealed='';
  net.token=sessionStorage.getItem('arena-seat')||'';
  const d=await api('/api/join',{takeover});if(serial!==net.serial)return;
  net.side=d.side;net.token=d.token;sessionStorage.setItem('arena-seat',d.token);
  let state=d.state;
  if(state.phase==='lobby'){
    if(net.side===0){
      const local=arenaPackList();
      if(JSON.stringify(local)!==JSON.stringify(state.heroPacks||[]))
        state=await api('/api/play',{name:'hero-packs',match:state.match,packs:local});
    }
    const profile=study.active(0);
    if(profile||state.profiles?.[net.side]){
      try{state=await api('/api/play',{name:'profile',match:state.match,profile:profile||{key:null}})}
      catch(err){
        if(serial!==net.serial)return;
        const latest=await api('/api/state?since=-1');
        if(latest.phase==='lobby'){
          if(err.status!==409||latest.profiles?.[net.side])throw err;
          study.select(0,null);message(errorText(err));
        }
        state=latest;
      }
    }
  }
  if(serial!==net.serial)return;
  net.connected=true;ready=true;
  paintNet(state);pollNet(serial);
}
async function choosePlayer(slot,key){
  if(phase!=='lobby')throw Error('请回到大厅选择玩家');
  if(!net.enabled){study.select(slot,key);lobbyCounts();hud();return}
  if(slot!==0||!net.connected||net.busy||net.state?.phase!=='lobby')throw Error('请稍后再选择玩家');
  const serial=net.serial;
  const profile=key===null?null:study.profiles().find(p=>p.key===key);
  if(key!==null&&!profile)throw Error('找不到玩家档案');
  net.busy=true;
  try{
    const state=await api('/api/play',{name:'profile',match:net.state.match,profile:profile||{key:null}});
    if(serial===net.serial){study.select(0,key);paintNet(state)}
  }
  finally{if(serial===net.serial){net.busy=false;refreshPlayerPanel()}}
}
async function weeklyBoard(grade,slot=0){
  if(localMode)return {rows:[],own:null,week:'',offline:true};
  return api('/api/records',{op:'board',grade,...(study.active(net.enabled?0:slot)||{key:null})});
}
async function pollNet(serial){
  while(net.enabled&&serial===net.serial){
    try{
      const state=await api('/api/state?since='+(net.state?.version??-1));if(serial!==net.serial)return;
      const recovered=!net.connected;net.connected=true;paintNet(state,recovered);
    }catch(err){
      if(serial!==net.serial)return;
      net.connected=false;refreshCastActions();$('#netStatus').hidden=false;$('#netStatus').textContent='连接中断，正在重连…';
      if(err.status===401){try{await joinNetwork()}catch(e){showConnectError(e)}return}
      await new Promise(r=>setTimeout(r,700));
    }
  }
}
async function sendNet(name,extra={}){
  if(!net.enabled||!net.state)return;
  if(net.busy&&name!=='ready')return;
  const serial=net.serial;
  if(name!=='ready')net.busy=true;
  try{
    const state=await api('/api/play',{name,match:net.state.match,...extra});if(serial===net.serial){paintNet(state);return state}
  }catch(err){if(serial===net.serial){message(errorText(err));if(name==='ready')net.ack=''}}
  finally{if(serial===net.serial&&name!=='ready'){net.busy=false;refreshCastActions()}}
}
function netLobby(s){
  const host=net.side===0,other=s.online[1-net.side],counts=s.counts||net.info.counts;
  $('#netPanel').hidden=false;
  $('#netPanel').innerHTML='<div class="modebar"><b>局域网联机 · P'+(net.side+1)+'</b><span class="seat '+(other?'online':'')+'">'+(other?'对手已连接':'等待 P'+(2-net.side)+' 加入')+'</span>'+(host?'<button class="goldbtn" id="useSolo">单人挑战</button> <button class="plain" id="useLocal">同屏对战</button>':'')+'</div>'+
    (host?'<div class="invite"><span>另一台电脑打开</span> <code>'+esc(new URL('arena.html',net.info.join).href)+'</code> <button class="plain" id="copyJoin">复制地址</button></div>':'');
  const content=ROSTER.filter(h=>h.pack).map(h=>h.name+' v'+h.pack.version).join('、');
  if(content){const note=document.createElement('p');note.textContent='本局英雄 · '+content;$('#netPanel').append(note)}
  if(host){
    $('#useLocal').onclick=()=>leaveForLocal(false);
    $('#useSolo').onclick=()=>leaveForLocal(true);
    $('#copyJoin').onclick=async()=>{try{await navigator.clipboard.writeText(new URL('arena.html',net.info.join).href);message('联机地址已复制')}catch{message(new URL('arena.html',net.info.join).href)}};
  }
  chosen=new Set(s.subjects);lobbyCounts();
  document.querySelectorAll('[data-sub]').forEach(b=>{b.disabled=!host;b.querySelector('span').textContent=counts[b.dataset.sub]+' 题'});
  const n=s.subjects.reduce((sum,sub)=>sum+counts[sub],0);
  $('#poolSize').textContent='已选 '+s.subjects.length+' 科 · '+n+' 题';
  $('#start').textContent=host?'开始联机对战':'等待主机开战';$('#start').disabled=!host||!other||!n;
  $('#selectHeroes').textContent='选择我的英雄';$('#selectHeroes').hidden=false;$('#skills').hidden=false;
  $('#bankLabel').textContent=s.subjects.join(' / ')||'待选学科';
}
function paintNet(s,force=false){
  const old=net.state;
  if(old&&s.version<old.version)return;
  if(old&&s.version===old.version&&!force){if(s.phase==='question'&&net.ack!==s.qid)acknowledge(s);return}
  net.state=s;
  const fresh=!old||old.match!==s.match,roundChange=fresh||old.round!==s.round;
  const roster=previewRoster||HERO;
  const packChange=Array.isArray(s.heroPacks)&&net.heroRevision!==s.heroRevision;
  if(packChange){registerArenaPacks(s.heroPacks);net.heroRevision=s.heroRevision}
  const heroChange=packChange||s.heroes.some((id,i)=>roster[i].key!==id);
  if(heroChange){stopShowcase();HERO=s.heroes.map(id=>ROSTER.find(h=>h.key===id));equipFighters()}
  if(roundChange||old?.phase!==s.phase&&s.phase==='lobby'){
    resetCast();clearTimeout(roundAdvanceTimer);dismissVictory();clearTimeout(net.timer);stopShowcase();clearMoves();players=freshPlayers();net.actionId='';net.revealed='';
    if(view==='arena'||dialogKind==='score')closeDialog();
  }
  round=s.round;turn=s.turn;phase=s.phase;history=s.history;
  players.forEach((p,i)=>{p.hp=s.hp[i];p.charge=s.charge[i];p.correct=s.correct[i]});
  updateScore();$('#netStatus').hidden=false;
  $('#netStatus').textContent='P'+(net.side+1)+' · '+HERO[net.side].name+'　'+(s.online[1-net.side]?'对手在线':'等待对手重新连接');
  $('#lobby').hidden=phase!=='lobby';$('#prompt').hidden=phase==='lobby';$('#cards').hidden=phase==='lobby';
  $('#restart').hidden=phase==='lobby'||net.side===1&&phase!=='between'&&phase!=='finished';
  refreshCastActions();
  if(phase==='lobby'){netLobby(s);hud();$('#netStatus').hidden=true;return}
  $('#stem').hidden=false;$('#selectHeroes').hidden=true;$('#skills').hidden=true;$('#restart').textContent=phase==='between'||phase==='finished'?'查看赛果':'重新开局';
  $('#bankLabel').textContent=s.subjects.join(' / ');
  if(phase==='between'||phase==='finished'){
    for(let i=0;i<2;i++){displayHp(i,s.hp[i],++actionSerial);power(i,s.charge[i])}
    s.hp.forEach((hp,i)=>{if(hp===0&&!moves[1-i]&&!fighters[i].classList.contains('hurting'))paintHurtPose(i,hurtState('down',3))});
    $('#questionStatus').textContent='本回合结束';
    if(view==='arena'&&(fresh||old?.phase!==phase))showRoundVictory(roundDialog);
    else if(view==='arena'&&force&&!victoryRun)roundDialog();
    return;
  }
  if(s.qid!==old?.qid||roundChange){net.revealed='';net.answerBusy=false;clearTimeout(net.timer);$('#stem').textContent='准备抢答…';$('#cards').innerHTML='';$('#questionStatus').textContent='同步题目'}
  $('#questionMeta').textContent=s.question.subject+' · 第 '+s.questionNumber+' 题'+(s.question.studyReview?' · 错题复习':'');
  if(phase==='question'){
    s.hp.forEach((hp,i)=>{displayHp(i,hp,++actionSerial);power(i,s.charge[i])});
    acknowledge(s);
    if(s.opens===null)return;
    const ms=Math.max(0,(s.opens-s.now)*1000);
    if(net.revealed!==s.qid&&ms>4){clearTimeout(net.timer);net.timer=setTimeout(()=>{if(net.state?.qid===s.qid&&net.state.phase==='question')netQuestion(net.state)},ms);return}
    netQuestion(s);return;
  }
  const a=s.action;if(!a)return;
  if(a.resume){
    $('#questionStatus').textContent=HERO[a.winner].spell;
    $('#cards').querySelectorAll('button').forEach(b=>b.disabled=true);
  }else netQuestion(s);
  const i=a.winner,actionKey=s.qid+'-'+a.at;
  if(net.actionId!==actionKey){
    net.actionId=actionKey;
    if(i!==null){
      const elapsed=Math.max(0,(s.now-a.at)*1000);
      if(elapsed<(a.duration??1500)){
        displayHp(1-i,s.hp[1-i]+a.damage,++actionSerial);power(1-i,s.charge[1-i]);if(a.spell)power(i,3);
        startMove(i,a.spell,a.damage,s.hp[1-i],a.variant,a.spell?0:s.charge[i],{first:a.first,counter:a.counter});
        moves[i].start-=elapsed;moves[i].audioJoinAt=elapsed;
      }else{
        for(let k=0;k<2;k++){displayHp(k,s.hp[k],++actionSerial);power(k,s.charge[k])}
        if(a.ko)paintHurtPose(1-i,hurtState('down',3));
      }
    }else for(let k=0;k<2;k++)power(k,s.charge[k]);
  }
}
function acknowledge(s){
  if(net.ack===s.qid)return;net.ack=s.qid;
  if(!s.ready[net.side])sendNet('ready',{qid:s.qid});
}
function netQuestion(s){
  const side=net.side,ended=s.phase==='resolving',locked=s.choices[side]!==null;
  net.revealed=s.qid;refreshCastActions();
  const spelling=s.question.kind==='spelling';
  $('#stem').textContent=spelling?'按提示拼出英文单词':battleStem(s.question);
  $('#questionStatus').textContent=ended?(s.action.winner===null?'双方答错':'P'+(s.action.winner+1)+(s.action.spell?' 超必杀':' 抢答成功')):locked?'本题答错，即将换题':s.choices[1-side]!==null?'对手答错，继续抢答':'抢答中';
  const card=$('#cards .netcard');
  if(!card||card.dataset.qid!==s.qid){
    const controls=spelling?spellPanel(s.question,side):'<div class="opts">'+s.question.options.map((v,j)=>'<button class="opt" data-player="'+side+'" data-pos="'+j+'"><span class="key">'+keysets[side][j]+'</span><span>'+esc(v)+'</span></button>').join('')+'</div>';
    $('#cards').innerHTML='<section class="qcard netcard p'+(side+1)+'"><div class="ctop"><div class="qmeta"><b>'+esc(playerName(side))+'</b><span>'+HERO[side].name+'</span></div><span class="qnum"></span></div>'+controls+'</section>';
    $('#cards .netcard').dataset.qid=s.qid;
    if(spelling){
      const panel=$('#cards .spellpanel');updateSpellEntry(panel);
      if(!ended&&!locked&&view==='arena'&&!dlg.open&&matchMedia('(pointer:fine)').matches)panel.querySelector('input').focus({preventScroll:true});
    }
  }
  const head=ended&&s.action.spell?HERO[s.action.winner].spell:'气 '+s.charge[side]+' / 3';
  $('#cards .qnum').textContent=head;
  for(const b of document.querySelectorAll('#cards .opt')){
    const pos=Number(b.dataset.pos);
    b.disabled=ended||locked||!s.online[1-side];
    b.classList.toggle('good',ended&&pos===s.action.answer);
    b.classList.toggle('bad',locked&&s.choices[side]===pos&&(!ended||pos!==s.action.answer));
  }
  if(spelling){
    const panel=$('#cards .spellpanel');
    panel.disabled=ended||locked||!s.online[1-side];
    if(ended)spellFeedback(panel,s.action.answer,s.action.winner===side);
    else panel.querySelector('.spellresult').textContent=locked?'拼写有误，即将换题':'';
  }
}
async function networkAnswer(side,value){
  const s=net.state;if(!s||s.phase!=='question'||net.answerBusy||!net.connected||net.revealed!==s.qid||side!==net.side||s.choices[side]!==null||!s.online[1-side])return;
  const spelling=s.question.kind==='spelling';
  if(spelling?(typeof value!=='string'||value.length!==s.question.mask.length):!Number.isInteger(value))return;
  net.answerBusy=true;
  try{await sendNet('answer',{qid:s.qid,...(spelling?{word:value}:{pos:value})})}finally{net.answerBusy=false}
}
function netRestart(){
  if(phase==='between'||phase==='finished'){roundDialog();return}
  if(net.side!==0)return;
  dialog('重新开局','<p>两端的比赛将一同返回选科。</p><button id="yesRestart" class="goldbtn">返回开局</button>','netRestart');
  $('#yesRestart').onclick=()=>sendNet('reset');
}
