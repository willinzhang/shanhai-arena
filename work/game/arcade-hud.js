const MOVE_NAMES={
  wukong:['金箍探路','扫堂棍','凌空劈山'],bajie:['平耙突进','盘根扫耙','天蓬坠'],
  shaseng:['月牙探江','回澜钩','踏浪劈'],tangseng:['禅杖点穴','伏地结印','莲台落掌'],
  wusong:['迎面挑刀','伏虎双斩','跃涧断刃'],linchong:['花枪点喉','俯身扫雪','凌空扎枪'],
  guanyu:['青龙探首','横刀扫月','跃马劈山'],zhaoyun:['银枪破阵','贴地穿云','飞龙落枪']
};
function normalMoveName(hero,kind){return hero.pack?['突进','横扫','跃击'][kind]:MOVE_NAMES[hero.id][kind]}
const energy=[0,0],meters=[...document.querySelectorAll('.powermeter')];
function power(side,value,force=false){
  const el=meters[side];
  if(!force&&energy[side]===value)return;
  energy[side]=value;fighters[side].classList.toggle('full-power',value===3);fighters[side].style.setProperty('--aura',HERO[side].color);el.style.setProperty('--level',value/3);
  el.querySelector('b').textContent=value===3?'满气 · 超必杀就绪':'气 '+value+' / 3';
  el.setAttribute('aria-valuenow',String(value));el.classList.toggle('full',value===3);
  if(!force&&!reducedMotion.matches)el.animate([{filter:'brightness(1.65)'},{filter:'brightness(1)'}],{duration:340});
}
function hud(){
  const host=$('#hud');
  if(host.children.length!==2){
    host.innerHTML=HERO.map((h,i)=>'<div class="hudgroup '+(i?'right':'')+'"><div class="hname"><span class="ptag">P'+(i+1)+'</span><span class="hero-name"></span></div><div class="hp" role="meter" aria-label="P'+(i+1)+'血量" aria-valuemin="0" aria-valuemax="'+MAX_HP+'"><b class="hp-trail"></b><i></i></div><div class="meterinfo"><b></b></div></div>').join('');
  }
  [...host.children].forEach((row,i)=>{
    row.querySelector('.ptag').textContent=playerName(i);
    const hp=shownHp[i];row.querySelector('.hero-name').textContent=HERO[i].name;
    row.querySelector('.hp').setAttribute('aria-valuenow',hp);
    row.querySelector('.hp').style.setProperty('--health',hp/MAX_HP*100+'%');
    row.querySelector('.meterinfo b').textContent=hp+' / '+MAX_HP;
  });
}
