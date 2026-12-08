// The combat rig ID selects established mechanics. The roster key identifies a playable character.
const ROSTER=HERO_RULES.arenaBuiltin.map(h=>({...h,key:h.id}));
const builtInCount=ROSTER.length;
function registerArenaPacks(packs){
  ROSTER.splice(builtInCount);
  for(const pack of packs){
    HeroPacks.check(pack);
    ROSTER.push({id:HERO_RULES.types['arena-hero'].timingHero,key:pack.id,name:pack.name,book:'自制英雄',
      spell:pack.spell,weapon:pack.weapon,color:pack.color,pack});
  }
}
function heroPortrait(h){return h.pack?HeroPacks.art(h.pack,'portrait').url:MOTIONS[h.id].portrait}
function arenaPackList(){try{return HeroPacks.active('arena')}catch{return []}}
registerArenaPacks(arenaPackList());
let HERO=[ROSTER[0],ROSTER[6]];
try{
  const saved=JSON.parse(localStorage.getItem('shanhai-generals-v1')||'null');
  if(Array.isArray(saved)&&saved.length===2){
    const choices=saved.map(id=>ROSTER.find(h=>h.key===id));
    if(choices.every(Boolean))HERO=choices;
  }
}catch{}
