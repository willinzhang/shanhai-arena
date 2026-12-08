function openRoster(initialSide=0){
  let side=net.enabled?net.side:initialSide;
  const draft=HERO.slice();
  function paint(){
    const tabs=draft.map((h,i)=>'<button '+(net.enabled&&i!==side?'disabled ':'')+'class="slot '+(i===side?'current':'')+'" data-slot="'+i+'" aria-pressed="'+(side===i)+'"><b>'+esc(playerName(i))+'</b> '+h.name+'</button>').join('');
    const cards=[...new Set(ROSTER.map(h=>h.book))].map(book=>
      '<section class="lineup"><h3>'+book+'</h3><div class="lineupgrid">'+
      ROSTER.filter(h=>h.book===book).map(h=>'<button class="general '+(draft[side]===h?'chosen':'')+'" aria-pressed="'+(draft[side]===h)+'" data-general="'+h.key+'"><img alt="" src="'+heroPortrait(h)+'"><span><strong>'+h.name+'</strong><small>'+h.spell+'</small></span></button>').join('')+'</div></section>').join('');
    dialog(solo?'选择对战英雄':'双人选将','<div class="slots">'+tabs+'</div>'+cards+'<div class="rosterfoot"><span>'+(solo?'为你和电脑各选一名英雄':'为两位玩家各选一名英雄')+'</span><button class="goldbtn" id="useGenerals">确定选将</button></div>','roster');
    $('#dialogBody').querySelectorAll('[data-slot]').forEach(b=>b.onclick=()=>{side=+b.dataset.slot;paint()});
    $('#dialogBody').querySelectorAll('[data-general]').forEach(b=>b.onclick=()=>{draft[side]=ROSTER.find(h=>h.key===b.dataset.general);paint()});
    $('#useGenerals').onclick=()=>{
      if(net.enabled){closeDialog();sendNet('hero',{hero:draft[side].key});return}
      HERO=draft;
      try{localStorage.setItem('shanhai-generals-v1',JSON.stringify(HERO.map(h=>h.key)))}catch{}
      stopShowcase();equipFighters();toLobby();
    };
  }
  paint();
}
$('#selectHeroes').onclick=()=>openRoster();
