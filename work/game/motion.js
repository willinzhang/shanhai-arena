const FX=$('#fx'),pen=FX.getContext('2d');
const poses=fighters.map(f=>f.querySelector('.pose'));
const facings=fighters.map(f=>f.querySelector('.facing'));
const altPoses=facings.map(el=>{const a=document.createElement('div');a.className='arc-clip';el.appendChild(a);return a});
const flags=fighters.map((_,i)=>{const e=document.createElement('div');e.className='moveflag'+(i?' second':'');stage.append(e);return e});
const recoil=fighters.map(f=>f.querySelector('.recoil'));
const spiritLayers=[$('#spell'),$('#spell2')];
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
const moves=[null,null],shownHp=[MAX_HP,MAX_HP],hpVersion=[0,0],offsets=[[0,0],[0,0]],faces=[];
let motionFrame=0,actionSerial=0,previewSide=null,previewTimers=[];
const mix=(a,b,t)=>a+(b-a)*t;
const cap=t=>Math.max(0,Math.min(1,t));
const ease=t=>{t=cap(t);return t*t*(3-2*t)};
function sample(keys,t){
  for(let i=1;i<keys.length;i++)if(t<=keys[i][0]){
    const [a,v]=keys[i-1],[b,z]=keys[i];return mix(v,z,ease((t-a)/(b-a)));
  }
  return keys[keys.length-1][1];
}
/*HURT_CODE*/
/*MONKEY_MOTION*/
/*HERO_FINISHERS*/
function setPose(side,kind,fraction){
  const pack=HERO[side].pack;
  if(pack){
    const slot=fraction>0||moves[side]?'attack':'idle';
    const art=HeroPacks.art(pack,slot),el=poses[side];
    el.style.backgroundImage='url("'+art.url+'")';el.style.backgroundSize=(100*art.count)+'% 100%';
    const move=moves[side],frame=move?.frame?HeroPacks.strikeCell(pack,move,move.frame.animMs):0;
    el.style.backgroundPosition=(art.count===1?0:frame*100/3)+'% 0';
    facings[side].classList.remove('use-alt');return;
  }
  const alt=kind!==0,el=alt?altPoses[side]:poses[side],cols=alt?6:5,rows=alt?6:5;
  const index=(kind===2?16:0)+Math.round(cap(fraction)*(alt?15:24));
  facings[side].classList.toggle('use-alt',alt);
  if(el.dataset.frame!==String(index)){
    el.dataset.frame=index;el.style.backgroundPosition=(index%cols)*100/(cols-1)+'% '+Math.floor(index/cols)*100/(rows-1)+'%';
  }
}
function equipFighters(){
  for(const id of sourceSheets.keys())if(!HERO.some(h=>h.id===id))sourceSheets.delete(id);
  poses.forEach((el,i)=>{
    const h=HERO[i],m=MOTIONS[h.id],a=ARSENAL[h.id];equipHurt(i,h.id);prepareEchoes(h.id);prepareVictory(h.id);
    fighters[i].dataset.stance=h.id;
    el.dataset.frame='';altPoses[i].dataset.frame='';el.setAttribute('aria-label',h.name);
    el.style.aspectRatio=m.width+'/'+m.height;el.style.backgroundImage='url("'+m.url+'")';el.style.backgroundSize='500% 500%';
    altPoses[i].style.backgroundImage='url("'+a.sheet+'")';
    // Decode while both players read their first question.
    for(const im of sourceSheets.get(h.id))im.decode().catch(()=>{});
    faces[i]=new Image();faces[i].src=a.face;
    spiritLayers[i].querySelector('img').src=m.spell;if(h.pack){el.style.aspectRatio='1';faces[i].src=heroPortrait(h)}
    setPose(i,0,0);
  });
}
function clearSide(i,keepKO=true){
  stopMoveAudio(moves[i]);
  fighters[1-i].classList.remove('hit-flash-white','hit-flash-red');recoil[1-i].style.transform='';
  if(keepKO&&moves[i]?.ko){
    if(moves[i].spell)paintHurtPose(1-i,moves[i].restingPose||hurtState('down',3));
  }else paintHurtPose(1-i,null);
  moves[i]=null;offsets[i]=[0,0];fighters[i].style.transform='';fighters[i].classList.remove('active-move');
  flags[i].style.opacity=0;spiritLayers[i].className='spell-layer';setPose(i,0,0);

}
function clearMoves(){
  stopAllSfx();
  resetCombatAccents();
  previewTimers.forEach(clearTimeout);previewTimers=[];previewSide=null;
  cancelAnimationFrame(motionFrame);motionFrame=0;
  [0,1].forEach(i=>{clearSide(i,false);recoil[i].getAnimations().forEach(a=>a.cancel());shownHp[i]=MAX_HP;hpVersion[i]=0;power(i,0,true)});
  applyRig(performance.now());stage.classList.remove('cinema');clearEchoStage();pen.clearRect(0,0,FX.width,FX.height);
}
function displayHp(i,value,serial){
  if(serial<hpVersion[i])return;hpVersion[i]=serial;shownHp[i]=value;hud();
}
const timing=COMBAT_TIMING.normal;
function startMove(side,spell,damage=0,hpAfter=null,variant=0,stock=null,options={}){
  resetCombatAccents();
  const old=moves[side],kind=spell?3:variant;
  stopMoveAudio(old);
  const plan=spell?ultimateScores[HERO[side].id]:timing[kind];
  const counter=!spell&&!!options.counter,ko=hpAfter===0;
  const warp=createTimeWarp(plan,spell,counter,ko,compactEnabled());
  if(old&&old.hpAfter!==null){
    displayHp(1-side,old.hpAfter,old.serial);
    if(old.stock!==null)power(side,old.stock);
  }
  const m={side,kind,spell,rig:spell?prepareVictory(HERO[side].id):null,damage,stock,hpAfter,nextSwish:0,serial:++actionSerial,start:performance.now(),
    beginHp:shownHp[1-side],first:!!options.first,warp,counter,ko,baseDuration:plan.duration,duration:warp.totalRealMs,hits:plan.times.map(at=>at/plan.duration),contacts:[],spent:false,charged:false,
    entry:offsets[side].slice(),inherit:old?old.pose:null,pose:null};
  paintHurtPose(1-side,null);
  moves[side]=m;fighters[side].classList.add('active-move');
  const layer=spiritLayers[side];layer.className='spell-layer';
  flags[side].textContent=spell?HERO[side].spell:normalMoveName(HERO[side],kind);
  if(!motionFrame)motionFrame=requestAnimationFrame(renderMotion);
}
function stopShowcase(){
  if(previewSide===null)return;
  const i=previewSide;previewTimers.forEach(clearTimeout);previewTimers=[];previewSide=null;
  resetCombatAccents();clearSide(i);applyRig(performance.now());clearEchoStage();power(i,players[i].charge,true);
  restorePreviewRoster();
  if(!moves.some(m=>m&&m.spell))stage.classList.remove('cinema');
}
function track(t,kind){
  if(kind===3){
    if(t<.24)return {k:0,p:sample([[0,0],[.18,.23],[.24,.27]],t)};
    if(t<.48)return {k:0,p:sample([[.24,.27],[.40,.50],[.43,.50],[.48,.72]],t)};
    if(t<.63)return {k:1,p:sample([[.48,.22],[.58,.60],[.61,.61],[.63,.67]],t)};
    return {k:2,p:sample([[.63,.20],[.71,.41],[.79,.64],[.83,.64],[.93,.82],[1,1]],t)};
  }
  const keys=kind===0?[[0,0],[.16,.23],[.34,.50],[.39,.50],[.55,.65],[1,1]]:
    kind===1?[[0,0],[.18,.30],[.36,.55],[.39,.55],[.45,.44],[.52,.65],[.57,.65],[1,1]]:
    [[0,0],[.19,.21],[.36,.42],[.54,.62],[.60,.62],[.78,.82],[1,1]];
  return {k:kind,p:sample(keys,t)};
}
// Poses are timed around the actual strike markers. Feet can plant or recoil between them.
const weaponFootwork={
  // Dip and lift are fractions of stage height. The last value is the height at the heavy hit.
  guanyu: {weight:1.24,arc:.90,load:.65,step:.042,drive:3.4,plant:.19,recoil:.04,dip:.036,lift:.16,air:.055},
  wukong: {weight:.88,arc:.75,load:.32,step:.017,drive:1.6,plant:.035,recoil:.19,dip:-.028,lift:.26,air:.090},
  bajie:  {weight:1.30,arc:.69,load:.73,step:.047,drive:3.3,plant:.25,recoil:.035,dip:.055,lift:.10,air:.012},
  shaseng:{weight:1.04,arc:1.04,load:.49,step:.031,drive:2.0,plant:.12,recoil:.12,dip:.021,lift:.18,air:.048},
  tangseng:{weight:.95,arc:1.10,load:.38,step:.012,drive:1.5,plant:.23,recoil:.025,dip:-.040,lift:.13,air:.104},
  wusong: {weight:.92,arc:.61,load:.40,step:.026,drive:2.7,plant:.05,recoil:.23,dip:.043,lift:.21,air:.075},
  linchong:{weight:1.13,arc:.29,load:.67,step:.034,drive:4.0,plant:.095,recoil:.14,dip:.048,lift:.16,air:.025},
  zhaoyun:{weight:1.01,arc:.44,load:.47,step:.019,drive:2.9,plant:.065,recoil:.17,dip:-.018,lift:.24,air:.064}
};
// Match the advancing weapon tip to the defender in stage coordinates, including on narrow screens.
function strikeGeometry(m,index,stageW,stageH){
  const id=HERO[m.side].id,f=fighters[m.side],foe=fighters[1-m.side],alt=m.kind!==0;
  const cell=alt?altPoses[m.side]:poses[m.side],w=cell.offsetWidth,h=cell.offsetHeight;
  const slot=m.kind===0?0:m.kind===1?1+index:3;
  // The same fitted point drives the weapon, ribbon and spark throughout the hitstop.
  if(m.strikeW!==stageW||m.strikeH!==stageH||m.strikeQuiet!==reducedMotion.matches){
    m.strikeW=stageW;m.strikeH=stageH;m.strikeQuiet=reducedMotion.matches;m.strikes=[];
  }
  if(m.strikes[index])return m.strikes[index];
  const [px,py]=HERO[m.side].pack?HeroPacks.motion(HERO[m.side].pack).tip.map(n=>n*144/192):strikeTips[id][slot],dir=m.side?-1:1;
  const tip=(px/144-.5)*w,feet=f.offsetTop+f.offsetHeight;
  const targetX=homeX(1-m.side)-dir*foe.offsetHeight*.12;
  const rawY=feet-h+py/144*w-(m.kind===2?stageH*weaponFootwork[id].air:0);
  const hit=paintedContact(m,index,stageW,stageH,targetX,rawY);
  return m.strikes[index]={advance:(hit.x-homeX(m.side))*dir-tip,dy:hit.y-rawY,hit};
}
function normalOffset(m,t,w,h){
  const plan=timing[m.kind],end=plan.attackDuration||plan.duration;
  t=t*m.baseDuration/end;
  if(t>=1)return [0,0];
  const style=weaponFootwork[HERO[m.side].id],dir=m.side?-1:1;
  const first=plan.times[0]/end,last=plan.times.at(-1)/end,rush=first*style.load;
  const firstStrike=strikeGeometry(m,0,w,h),lastStrike=strikeGeometry(m,m.hits.length-1,w,h);
  const near=firstStrike.advance,far=lastStrike.advance;
  const windup=-Math.min(w*.05,h*.14)*style.step/.05;
  let x;
  if(t<rush)x=windup*ease(t/rush);
  else if(t<first)x=mix(windup,near,Math.pow((t-rush)/(first-rush),style.drive));
  else if(t<last){
    const u=(t-first)/(last-first);
    x=mix(near,far,ease(u))-Math.sin(Math.PI*u)**2*Math.min(h*.62,w*.19)*style.recoil;
  }else{
    const u=(t-last)/(1-last);
    x=far*(1-ease((u-style.plant)/(1-style.plant)));
  }
  const dip=style.dip,loadHeight=h*dip;
  let y;
  if(m.kind===2){
    y=h*sample([[0,0],[first*.27,dip],[first*.76,-style.lift],[first,-style.air],[.72,0],[1,0]],t);
  }else if(t<first){
    y=loadHeight*(t<rush?ease(t/rush):1-ease((t-rush)/(first-rush)));
  }else{
    y=t<last?loadHeight*Math.sin(Math.PI*(t-first)/(last-first)):0;
  }
  if(t<=first)y+=firstStrike.dy*ease((t-rush)/(first-rush));
  else if(t<last)y+=mix(firstStrike.dy,lastStrike.dy,ease((t-first)/(last-first)));
  else y+=lastStrike.dy*(1-ease((t-last)/(1-last)));
  const carry=1-ease(t/.36);
  return [dir*x+m.entry[0]*carry,y+m.entry[1]*carry];
}
function attackPose(m,t){
  const plan=timing[m.kind],progress=t*m.baseDuration/(plan.attackDuration||plan.duration);
  if(progress>=1)return {k:0,p:0};
  const end=plan.attackDuration||plan.duration,first=plan.times[0]/end,last=plan.times.at(-1)/end;
  const style=weaponFootwork[HERO[m.side].id];
  let phase=progress;
  if(progress<first){
    // A heavy weapon waits behind the shoulder; the fast staff starts its turn earlier.
    phase=first*Math.pow(progress/first,style.drive*.5);
  }else if(progress>last){
    const u=(progress-last)/(1-last);
    phase=last+(1-last)*cap((u-style.plant)/(1-style.plant));
  }
  return track(phase,m.kind);
}
function body(m,t,w,h){
  let pose=attackPose(m,t);
  if(m.inherit&&t<.06)pose={k:m.inherit.k,p:mix(m.inherit.p,Math.min(1,m.inherit.p+.1),ease(t/.06))};
  m.pose=pose;setPose(m.side,pose.k,pose.p);
  return reducedMotion.matches?[0,0]:normalOffset(m,t,w,h);
}
function normalContact(m,index,w,h){
  return strikeGeometry(m,index,w,h).hit;
}
function drawRush(m,t,w,h){
  if(HERO[m.side].pack||reducedMotion.matches||t<m.hits[0]*weaponFootwork[HERO[m.side].id].load||t>=m.hits[0])return;
  const f=fighters[m.side],id=HERO[m.side].id,dir=m.side?-1:1;
  const sheet=sourceSheets.get(id)?.[m.kind?1:0];if(!sheet?.naturalWidth)return;
  const n=m.kind?6:5,sw=sheet.naturalWidth/n,sh=sheet.naturalHeight/n;
  const cell=m.kind?altPoses[m.side]:poses[m.side];
  for(const delay of [44,22]){
    const earlier=Math.max(0,t-delay/m.baseDuration),[x,y]=normalOffset(m,earlier,w,h);
    const pose=attackPose(m,earlier),idx=(m.kind===2?16:0)+Math.round(pose.p*(m.kind?15:24));
    const width=cell.offsetWidth,height=cell.offsetHeight;
    const ctx=ghostInk,layer=ctx.canvas;
    if(layer.width!==sw||layer.height!==sh){layer.width=sw;layer.height=sh}
    ctx.clearRect(0,0,sw,sh);ctx.drawImage(sheet,idx%n*sw,Math.floor(idx/n)*sh,sw,sh,0,0,sw,sh);
    ctx.globalCompositeOperation='source-in';ctx.fillStyle=HERO[m.side].color;ctx.fillRect(0,0,sw,sh);ctx.globalCompositeOperation='source-over';
    pen.save();pen.translate(homeX(m.side)+x,homeFeet(m.side)+y);pen.scale(dir,1);pen.globalAlpha=delay===44?.13:.22;
    pen.drawImage(layer,-width/2,-height,width,height);pen.restore();
  }
}
const ghostInk=document.createElement('canvas').getContext('2d');
function point(i,w,h){
  const f=fighters[i];return {x:f.offsetLeft+f.offsetWidth*.5+offsets[i][0],y:h*.61+offsets[i][1]};
}
const superStrikeAngles={
  wukong:[.18,-.48,.35,-.62],guanyu:[-.82,.58],bajie:[.36,-.48,.72],
  shaseng:[-.54,.44,-.30,.65],tangseng:[0,-.30,.65],wusong:[-.55,.55,-.55,.55],
  linchong:[0,0,0,0],zhaoyun:[0,0,0,0]
};
function touch(m,index,pos){
  const last=index===m.hits.length-1, weights=m.spell?(m.hits.length===2?[.36,1]:m.hits.length===4?[.14,.30,.49,1]:[.19,.46,1]):m.kind===1?[.4,1]:[1];
  const part=Math.round(m.damage*weights[index])-Math.round(m.damage*(weights[index-1]||0));
  const angle=m.spell?superStrikeAngles[HERO[m.side].id][index]:[0,.38,-.68][m.kind];
  m.contacts.push({...pos,angle,part,realAt:m.warp.hitStarts[index],heavy:last&&(m.spell||m.kind===2||m.ko)});
  if(m.hpAfter!==null)displayHp(1-m.side,last?m.hpAfter:Math.max(m.hpAfter,m.beginHp-Math.round(m.damage*weights[index])),m.serial);
  if(last&&!m.spell&&m.stock!==null){power(m.side,m.stock);m.charged=true}
  if(m.frame.mode==='hitstop'&&m.frame.index===index&&m.frame.age<95&&(m.audioJoinAt||0)<=m.warp.hitStarts[index]){
    const actor=HERO[m.side];playSfx(actor.pack?HeroPacks.motion(actor.pack).sound:weaponSounds[actor.id],m.side,m);
    if(last&&(m.kind>=2||m.ko))playSfx('sub_boom',m.side,m);
  }
}
const normalElements={
  guanyu:{color:'#40e2aa',edge:'#b8ffce',particle:'leaf'},
  wukong:{color:'#ffaf32',edge:'#fff08f',particle:'ember'},
  bajie:{color:'#40d6df',edge:'#dcffff',particle:'water'},
  shaseng:{color:'#47a9f7',edge:'#a8f5ff',particle:'water'},
  tangseng:{color:'#ffcf62',edge:'#fff1b8',particle:'lotus'},
  wusong:{color:'#ff7238',edge:'#ffd582',particle:'ember'},
  linchong:{color:'#78cfff',edge:'#e4faff',particle:'ice'},
  zhaoyun:{color:'#829dff',edge:'#ddf3ff',particle:'bolt'},
};
function drawNormalSpirit(m,w,h){
  const at=timing[2].times[0],ms=m.frame.animMs,hero=HERO[m.side],element=normalElements[hero.id];
  if(ms<90||ms>=at+235||reducedMotion.matches)return;
  const dir=m.side?-1:1,feet=homeFeet(m.side);
  const rise=ease((ms-90)/140)*(1-ease((ms-245)/145));
  if(rise>0){
    const r=Math.min(w*.14,h*.27)*(.46+.54*ease((ms-90)/250));
    pen.save();pen.globalAlpha=.70*rise;pen.strokeStyle=element.edge;pen.lineWidth=3;
    pen.beginPath();pen.ellipse(homeX(m.side),feet-2,r,r*.19,0,0,2*Math.PI);pen.stroke();pen.restore();
  }
  const image=sourceSheets.get(hero.id)?.[2];
  const u=cap((ms-(at-170))/170);
  if(!image?.naturalWidth||u<=0)return;
  const after=ease((ms-at)/235),travel=ease(u);
  const alpha=ease(u/.65)*(1-after),target=normalContact(m,0,w,h);
  const height=Math.min(h*.70,w*.49,290)*(.76+.24*travel);
  const width=height*image.naturalWidth/image.naturalHeight;
  const x=mix(homeX(m.side)+dir*w*.04,target.x-dir*width*.36,travel)+dir*after*width*.24;
  const y=Math.max(height*.5+8,mix(feet-h*.58,target.y-height*.40,travel)-Math.sin(u*Math.PI)*h*.09);
  pen.save();pen.translate(x,y);pen.scale(dir,1);
  pen.globalAlpha=.92*alpha;pen.drawImage(image,-width/2,-height/2,width,height);
  pen.globalCompositeOperation='lighter';pen.globalAlpha=.20*alpha;
  pen.drawImage(image,-width/2,-height/2,width,height);pen.restore();
}
// One leading edge per authored contact: thrust, first sweep, return sweep, finisher.
// Cubics end at the measured weapon tip. Coordinates and maximum ink width are in reach units.
const weaponStrokes={
  guanyu:[
    [-1.18,-.14,-.81,-.32,-.34,-.23,.105],[-1.24,-.53,-.66,-.76,-.16,-.48,.20],
    [-1.31,.02,-1.08,.42,-.27,.32,.17],[-.87,-.79,-.31,-.82,-.05,-.41,.24]],
  wukong:[
    [-1.10,.06,-.77,.04,-.29,.015,.051],[-1.14,.23,-.86,.36,-.36,.17,.068],
    [-.92,-.24,-.69,-.28,-.22,-.13,.067],[-.63,-.69,-.49,-.57,-.20,-.22,.077]],
  bajie:[
    [-.96,.11,-.67,.12,-.24,.08,.053],[-1.12,-.25,-.72,-.29,-.17,-.14,.08],
    [-1.16,.18,-.83,.23,-.24,.16,.08],[-.76,-.63,-.48,-.65,-.06,-.23,.105]],
  shaseng:[
    [-.94,.12,-.51,.41,-.08,.22,.13],[-.85,-.22,-.59,-.76,.08,-.56,.15],
    [-1.08,.03,-.83,.53,-.17,.43,.14],[-.83,-.58,-.33,-.84,.10,-.44,.17]],
  tangseng:[
    [-.68,-.04,-.47,-.04,-.20,0,.038],[-.74,-.32,-.49,-.20,-.18,-.05,.054],
    [-.72,.23,-.49,.19,-.18,.06,.054],[-.33,-.66,-.29,-.48,-.10,-.19,.077]],
  wusong:[
    [-.76,.47,-.52,.42,-.16,.18,.099],[-.99,.49,-.68,.38,-.29,.21,.11],
    [-.92,-.43,-.69,-.38,-.25,-.13,.12],[-.76,-.58,-.40,-.50,-.24,-.28,.14]],
  linchong:[
    [-1.26,.035,-.91,.025,-.29,.011,.034],[-1.32,-.065,-.89,-.05,-.33,-.024,.044],
    [-1.35,.14,-.90,.13,-.29,.07,.051],[-.95,-.58,-.63,-.40,-.27,-.17,.052]],
  zhaoyun:[
    [-1.13,.29,-.82,.24,-.41,.10,.053],[-1.14,-.14,-.87,-.28,-.35,-.13,.073],
    [-1.12,.24,-.88,.30,-.32,.13,.078],[-.89,-.55,-.59,-.50,-.24,-.25,.088]]
};
const strokeLeads={
  guanyu:[96,111,113,148],wukong:[63,77,67,113],bajie:[102,113,122,162],shaseng:[93,110,108,142],
  tangseng:[110,122,120,165],wusong:[71,83,75,121],linchong:[61,73,69,105],zhaoyun:[77,94,83,132]
};
function strokePoint(curve,t){
  const [x,y,cx,cy,dx,dy]=curve,s=1-t,a=s*s*s,b=3*s*s*t,c=3*s*t*t;
  return [a*x+b*cx+c*dx,a*y+b*cy+c*dy];
}
function inkRibbon(curve,element,u){
  const edge=[],width=curve[6];
  for(let i=0;i<=20;i++)edge.push(strokePoint(curve,u*i/20));
  const wash=pen.createLinearGradient(curve[0],curve[1],0,0);
  wash.addColorStop(0,element.color+'12');wash.addColorStop(.43,element.color+'b8');wash.addColorStop(1,element.edge);
  pen.beginPath();pen.moveTo(...edge[0]);
  for(const pt of edge)pen.lineTo(...pt);
  for(let i=edge.length-1;i>=0;i--){
    const pt=edge[i],prev=edge[Math.max(0,i-1)],dx=pt[0]-prev[0],dy=pt[1]-prev[1];
    const taper=width*Math.sin(Math.PI*i/20)*u/(Math.hypot(dx,dy)||1);
    pen.lineTo(pt[0]-dy*taper,pt[1]+dx*taper);
  }
  pen.closePath();pen.fillStyle=wash;pen.fill();
  // A thin dark keyline keeps the cutting edge legible over both the moon and the fighters.
  pen.beginPath();pen.moveTo(...edge[0]);for(const pt of edge)pen.lineTo(...pt);
  pen.strokeStyle='#102327bd';pen.lineWidth=.024;pen.stroke();
  pen.strokeStyle=element.edge;pen.lineWidth=.012;pen.stroke();
}
function weaponMarks(id,slot,curve,element,u){
  const [x,y]=strokePoint(curve,u);
  const prev=strokePoint(curve,Math.max(0,u-.06));
  const angle=Math.atan2(y-prev[1],x-prev[0]);
  pen.save();pen.translate(x,y);pen.rotate(angle);pen.scale(u,u);
  pen.lineCap='round';pen.strokeStyle=element.edge;pen.fillStyle=element.color;
  pen.lineWidth=.014;pen.beginPath();
  switch(id){
    case 'guanyu':
      // Twin pressure rings remain Guan Yu's opening signature. The return edge carries a blade notch.
      if(slot===0){
        for(const [cx,rad] of [[-.65,.17],[-.28,.12]]){
          pen.moveTo(cx+rad*.31,0);pen.ellipse(cx,0,rad*.31,rad,0,0,2*Math.PI);
        }
      }else{
        pen.moveTo(-.70,.08);pen.quadraticCurveTo(-.43,.22,-.25,.14);
        pen.lineTo(-.30,.19);pen.quadraticCurveTo(-.13,.13,0,0);
      }
      break;
    case 'wukong':
      // One straight lacquered rod, with distinct gold bands and interrupted speed lines.
      pen.moveTo(-.90,-.027);pen.lineTo(-.06,-.027);pen.lineTo(0,0);
      for(const cx of [-.70,-.65,-.18,-.13]){pen.moveTo(cx,-.040);pen.lineTo(cx+.015,.036)}
      pen.moveTo(-.81,-.095);pen.lineTo(-.43,-.085);pen.moveTo(-.66,.106);pen.lineTo(-.31,.089);
      break;
    case 'bajie':
      // A curved back carries nine hooked teeth. The central tooth is the measured contact.
      pen.moveTo(-.48,-.25);pen.quadraticCurveTo(-.56,0,-.48,.25);
      for(let i=-4;i<=4;i++){
        const row=i*.060,tip=-Math.abs(i)*.032;
        pen.moveTo(-.49-.05*(1-Math.abs(i)/4),row);
        pen.quadraticCurveTo(-.29,row+.047,tip,row);
      }
      break;
    case 'shaseng':
      // The inside bevel curls back to an open throat, exposing the crescent shovel's silhouette.
      pen.moveTo(-.79,-.14);pen.bezierCurveTo(-.48,-.36,-.14,-.33,0,0);
      pen.bezierCurveTo(-.09,-.14,-.30,-.14,-.47,-.07);
      pen.moveTo(-.78,-.08);pen.quadraticCurveTo(-.66,-.26,-.49,-.24);
      break;
    case 'tangseng':{
      const cx=slot===3?-.22:-.28,r=slot===0?.135:.185;
      // Separate lotus petals meet at the ferrule. The palm strike opens a larger lotus.
      for(let i=0;i<6;i++){
        pen.save();pen.translate(cx,0);pen.rotate(i*Math.PI/3+.28*u);
        pen.moveTo(0,0);pen.quadraticCurveTo(r*.39,-r*.62,r,0);
        pen.quadraticCurveTo(r*.42,r*.57,0,0);pen.restore();
      }
      pen.moveTo(cx+r,0);pen.lineTo(0,0);break;
    }
    case 'wusong':{
      // The off-hand blade crosses the leading cut and finishes short of its tip.
      const sign=slot===2?-1:1;
      pen.moveTo(-.78,-.32*sign);pen.quadraticCurveTo(-.5,-.18*sign,-.09,.18*sign);
      pen.quadraticCurveTo(-.29,.13*sign,-.78,-.32*sign);
      pen.fillStyle=element.color+'a0';pen.fill();break;
    }
    case 'linchong':
      // Needle-straight spear with a diamond ice point and swept-back tassels.
      pen.moveTo(-.30,0);pen.lineTo(-.18,-.055);pen.lineTo(0,0);pen.lineTo(-.18,.055);pen.closePath();
      for(const offset of [.05,.10,.14]){
        pen.moveTo(-.29,.009);pen.quadraticCurveTo(-.39,offset,-.59,offset+.012);
      }
      break;
    case 'zhaoyun':
      // Two ribbons coil around the silver spear and collapse at the point.
      for(const sign of [-1,1]){
        pen.moveTo(-.98,sign*.02);pen.bezierCurveTo(-.77,sign*.25,-.65,sign*.10,-.49,0);
        pen.bezierCurveTo(-.33,-sign*.15,-.16,-sign*.09,0,0);
      }
      pen.moveTo(-.50,-.16);pen.lineTo(-.36,-.205);pen.lineTo(-.40,-.12);pen.lineTo(-.25,-.14);
      break;
  }
  pen.stroke();pen.restore();
}
function bladeParticles(element,curve,u,length){
  for(let i=0;i<10;i++){
    const t=u*(.07+.084*i),[x,y]=strokePoint(curve,t),spread=(.055+.023*(i%3))*Math.sin(t*Math.PI);
    pen.save();pen.translate(x,y-(i%2?-1:1)*spread);pen.rotate((i%3-1)*.5);
    pen.fillStyle=i%3?element.color:element.edge;pen.strokeStyle=element.edge;
    const r=Math.max(1.25/length,.014);
    pen.beginPath();
    if(element.particle==='water'){
      pen.ellipse(0,0,r*1.70,r,0,0,2*Math.PI);pen.fill();
    }else if(element.particle==='bolt'){
      pen.moveTo(-r*4,0);pen.lineTo(0,-r);pen.lineTo(-r*.6,r);pen.lineTo(r*2,0);
      pen.lineWidth=r*.75;pen.stroke();
    }else{
      const wide=element.particle==='ice'||element.particle==='lotus'?1.35:.72;
      pen.moveTo(-r*3,0);pen.quadraticCurveTo(-r,-r*wide,r*2,0);
      pen.quadraticCurveTo(0,r*wide*1.7,-r*3,0);pen.fill();
    }
    pen.restore();
  }
}
function trails(m,w,h){
  const dir=m.side?-1:1,id=HERO[m.side].id,element=normalElements[id],quiet=reducedMotion.matches;
  if(m.kind===2&&!HERO[m.side].pack)drawNormalSpirit(m,w,h);
  for(const [n,at] of timing[m.kind].times.entries()){
    const slot=m.kind===0?0:m.kind===2?3:1+n,age=m.frame.animMs-at,lead=strokeLeads[id][slot];
    if(quiet?(age<0||age>=36):(age<=-lead||age>=82))continue;
    const target=normalContact(m,n,w,h),contact=quiet?[0,0]:normalOffset(m,m.hits[n],w,h);
    const x=target.x+offsets[m.side][0]-contact[0],y=target.y+offsets[m.side][1]-contact[1];
    const u=quiet?1:ease((age+lead)/lead),curve=weaponStrokes[id][slot];
    const length=Math.min(w*(slot===3?.245:.206),h*(slot===3?.64:.54))*(quiet?.28:1);
    pen.save();pen.translate(x,y);pen.scale(dir*length,length);
    pen.globalAlpha=quiet?.60:.93*ease(u/.34)*(1-ease(age/82));
    if(!quiet){
      weaponMarks(id,slot,curve,element,u);
      if(m.kind===1)bladeParticles(element,curve,u,length);
    }
    inkRibbon(curve,element,u);
    pen.restore();
  }
}
function impact(m,elapsed,hit,n,w,h){
  const age=elapsed-hit.realAt,u=cap(age/360),last=n===m.hits.length-1;
  drawSpark(m,hit,age,h);
  if(u>=1)return;
  const c=HERO[m.side].color,dir=m.side?-1:1,size=Math.min(h/310,1.4),x=hit.x,y=hit.y;
  const label=m.kind===1?(n+1)+' HIT'+(n?'S':''):null;
  const xx=Math.max(32,Math.min(w-32,x+dir*46*size));
  const head=Math.min(y-30*size,homeFeet(1-m.side)-fighters[1-m.side].offsetHeight*.96);
  const yy=Math.max(document.getElementById('hud').offsetHeight+30,head-22*u);
  pen.save();pen.translate(xx,yy);pen.scale(size,size);pen.globalAlpha=1-ease(u);
  pen.font='italic 700 19px Georgia';pen.textAlign='center';pen.strokeStyle='#20202a';pen.lineWidth=3;
  pen.fillStyle='#fff4ce';
  if(hit.part){pen.strokeText('−'+hit.part,0,0);pen.fillText('−'+hit.part,0,0)}
  if(label){pen.font='italic 900 15px Georgia';pen.strokeText(label,0,16);pen.fillText(label,0,16)}
  pen.restore();
  if(last&&!m.spell&&!reducedMotion.matches){
    const meter=meters[m.side],endX=meter.offsetLeft+meter.offsetWidth*.50,endY=meter.offsetTop+meter.offsetHeight*.8;
    for(let j=0;j<4;j++){
      const v=cap(u*1.5-j*.08);if(!v||v===1)continue;
      const px=mix(x,endX,v),py=mix(y,endY,v)-Math.sin(v*Math.PI)*(h*.25+j*3);
      pen.fillStyle=c;pen.beginPath();pen.arc(px,py,2+j%2,0,Math.PI*2);pen.fill();
    }
  }
}
function renderMotion(now){
  const w=FX.clientWidth,h=FX.clientHeight,dpr=Math.min(devicePixelRatio||1,2);
  if(FX.width!==Math.round(w*dpr)||FX.height!==Math.round(h*dpr)){FX.width=Math.round(w*dpr);FX.height=Math.round(h*dpr)}
  pen.setTransform(dpr,0,0,dpr,0,0);pen.clearRect(0,0,w,h);
  for(const m of moves)if(m)m.frame=m.warp.sample(now-m.start);
  const shifted=moves.map(m=>m&&!m.spell?body(m,m.frame.animMs/m.baseDuration,w,h):[0,0]);
  if(moves.every(m=>m&&!m.spell)){
    const gap=fighters[1].offsetLeft+fighters[1].offsetWidth/2-fighters[0].offsetLeft-fighters[0].offsetWidth/2;
    const overlap=Math.max(0,w*.13-gap-shifted[1][0]+shifted[0][0]);shifted[0][0]-=overlap/2;shifted[1][0]+=overlap/2;
  }
  shifted.forEach((xy,i)=>{offsets[i]=xy;if(moves[i])fighters[i].style.transform='translate3d('+xy[0]+'px,'+xy[1]+'px,0)'});
  for(const m of moves)if(m){m.groundPulse=null;m.floorEffect=null}
  paintEchoStage(now,w,h);
  for(const m of moves)if(m){
    const t=m.frame.animMs/m.baseDuration,i=m.side,target=point(1-i,w,h);
    if(!m.spell){
      const hurt=normalHurt(m,w,h);
      paintHurtPose(1-i,hurt);drawScrape(hurt?.scrape);groundImpact(m,hurt?.ground);
      const response=hitResponse(m),foe=fighters[1-i];
      foe.classList.toggle('hit-flash-white',response.tint==='#fff8e7');
      foe.classList.toggle('hit-flash-red',response.tint==='#ff3b2f');
      recoil[1-i].style.transform=response.dx?'translateX('+response.dx+'px)':'';
    }
    renderMoveAudio(m,now-m.start);
    if(m.spell){groundImpact(m,m.floorEffect);drawScrape(m.floorEffect?.scrape)}
    if(m.spell&&!m.spent){m.spent=true;if(m.stock!==null)power(i,0);if(now-m.start<100&&(m.audioJoinAt||0)<85)playSfx('super_freeze',m.side,m)}
    while(m.contacts.length<m.hits.length&&now-m.start>=m.warp.hitStarts[m.contacts.length]){
      const n=m.contacts.length;touch(m,n,m.spell?(m.goals?.[n]||target):normalContact(m,n,w,h));
    }
    flags[i].style.opacity=m.spell?0:Math.min(ease(t/.09),1-ease((t-.62)/.33));
    if(w&&h){
      if(!m.spell){drawRush(m,t,w,h);trails(m,w,h)}
      m.contacts.forEach((hit,n)=>impact(m,now-m.start,hit,n,w,h));
    }
    renderCombatAccents(m,now-m.start,w,h,dpr);
    if(t>=1)clearSide(i);
  }
  applyRig(now);
  if(!moves.some(m=>m?.spell)&&!echoPlate.hidden)clearEchoStage();
  motionFrame=moves.some(Boolean)?requestAnimationFrame(renderMotion):0;
}
