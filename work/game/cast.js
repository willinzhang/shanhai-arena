// Buffer a button press during a hit so it takes effect as soon as the next action can start.
let cpuCastTimer=0;
const pendingCasts=new Set();
function resetCast(){
  pendingCasts.clear();$('#cards').inert=false;clearTimeout(cpuCastTimer);$('#castActions').hidden=true;
}
function readyToCast(side){
  return players.every(p=>p.hp>0)&&players[side]?.charge===3&&(!net.enabled||net.connected&&net.state?.online.every(Boolean));
}
function refreshCastActions(){
  const wrap=$('#castActions');
  for(const b of wrap.children){
    const side=Number(b.dataset.cast);
    b.hidden=!(view==='arena'&&['question','resolving'].includes(phase)&&readyToCast(side)&&
      (!net.enabled||side===net.side)&&(!solo||side===0));
    const key=net.enabled||solo?'Ctrl':side?'右 Ctrl':'左 Ctrl';
    b.textContent=pendingCasts.has(side)?'已准备出招':playerName(side)+' · 释放超必杀（'+key+'）';
  }
  wrap.hidden=[...wrap.children].every(b=>b.hidden);
  if(phase!=='question'||net.enabled&&(net.busy||net.revealed!==net.state?.qid||net.state.opens===null))return;
  const [side]=pendingCasts;
  if(side!==undefined)queueMicrotask(()=>{if(pendingCasts.delete(side))requestCast(side)});
}
function maybeQueueCpuCast(){
  clearTimeout(cpuCastTimer);
  if(!solo||!readyToCast(1)||players[1].locked||phase!=='question')return;
  cpuCastTimer=setTimeout(()=>{
    if(phase!=='question'||!readyToCast(1))return;
    if(document.hidden||dlg.open||view!=='arena'){maybeQueueCpuCast();return}
    requestCast(1);
  },difficultyLevels[level].castDelay);
}
function requestCast(side){
  if(view!=='arena'||dlg.open||!readyToCast(side)||net.enabled&&side!==net.side)return;
  if(phase==='resolving'||phase==='question'&&net.enabled&&(net.busy||net.state.opens===null||net.state.qid!==net.revealed)){
    pendingCasts.add(side);refreshCastActions();return;
  }
  if(phase!=='question')return;
  if(net.enabled){
    const match=net.state.match,currentRound=round;
    sendNet('ultimate',{qid:net.state.qid}).then(state=>{
      if(state&&net.state.match===match&&round===currentRound&&state.phase==='resolving'&&readyToCast(side)){
        pendingCasts.add(side);refreshCastActions();
      }
    });return;
  }
  clearTimeout(cpuCastTimer);phase='resolving';syncComputerClock();
  players[side].charge=0;power(side,0);
  const foe=players[1-side],damage=Math.min(foe.hp,75);
  foe.hp-=damage;$('#questionStatus').textContent=HERO[side].spell;
  $('#cards').inert=true;startMove(side,true,damage,foe.hp,0,0);refreshCastActions();
  const savedEpoch=epoch;
  setTimeout(()=>{
    if(savedEpoch!==epoch||phase!=='resolving')return;
    $('#cards').inert=false;
    if(!foe.hp){clearComputerTurn();finishRound(side);return}
    phase='question';$('#questionStatus').textContent='继续抢答';
    players.forEach((p,i)=>{if(p.locked)replaceMissedCard(i)});
    syncComputerClock();refreshCastActions();maybeQueueCpuCast();
  },moves[side].duration+110);
}
$('#castActions').onclick=e=>{const b=e.target.closest('[data-cast]');if(b)requestCast(+b.dataset.cast)};
window.addEventListener('keydown',e=>{
  if(e.repeat||e.metaKey||e.altKey||e.isComposing||dlg.open||view!=='arena'||!['resolving','question'].includes(phase)||e.target.closest?.('input,textarea,select'))return;
  const ctrl=e.key==='Control';
  if(!ctrl&&(e.ctrlKey||e.code!=='Space'&&(e.code!=='Enter'||solo||net.enabled)))return;
  const side=net.enabled?net.side:!solo&&(e.code==='Enter'||e.code==='ControlRight')?1:0;
  if(readyToCast(side)){e.preventDefault();requestCast(side)}
});
