// Contact points in the four authored attack cells, measured on a 144px wide tile.
const strikeTips = {
  wukong:[[118,47],[141,87],[139,89],[73,59]], bajie:[[143,31],[122,87],[123,88],[130,83]],
  shaseng:[[135,29],[135,85],[135,84],[140,84]], tangseng:[[134,29],[108,72],[108,71],[57,56]],
  wusong:[[139,30],[136,91],[132,89],[86,81]], linchong:[[143,36],[138,82],[137,82],[90,87]],
  guanyu:[[140,36],[121,86],[120,86],[80,82]], zhaoyun:[[143,40],[142,80],[139,78],[85,72]]
};
const cameraRig=$('#cameraRig'), projectionHud=$('#hud');
const sparkImages=Object.fromEntries(Object.entries(HIT_SPARKS).map(([key,art])=>{
  const image=new Image();image.src=art.url;return [key,image];
}));

function createTimeWarp(plan,spell,counter,ko,compact=false){
  const pace=compact?COMBAT_TIMING.compact:COMBAT_TIMING;
  const rules=COMBAT_TIMING, stops=plan.times.map((_,index)=>{
    const last=index===plan.times.length-1;
    if(last&&ko)return spell?rules.superKO:rules.normalKO;
    if(spell)return last?rules.superFinal:rules.superStop;
    return plan.stops[index]+(last&&counter?rules.counterExtra:0);
  });
  const segments=[],hitStarts=[];
  let real=0,anim=0;
  function add(end,speed,span,mode,index=-1){
    if(span>0)segments.push({start:real,end:real+span,anim,speed,mode,index});
    real+=span;anim=end;
  }
  if(spell)add(0,0,pace.superFreeze,'super-freeze');
  plan.times.forEach((at,index)=>{
    add(at,1,at-anim,'play');hitStarts.push(real);
    add(at,0,stops[index],'hitstop',index);
  });
  const tail=ko?Math.min(rules.slowTail,plan.duration-anim):0;
  // Slow the release of the lethal hit while the defender is still in motion.
  const releaseAt=real;
  add(anim+tail,1/pace.slowFactor,tail*pace.slowFactor,'ko-slow');
  add(plan.duration,1,plan.duration-anim,'play');
  return {totalRealMs:real,hitStarts,releaseAt,freezeMs:pace.superFreeze,slowMs:tail*pace.slowFactor,sample(elapsed){
    const r=Math.max(0,elapsed),s=segments.find(s=>r<s.end);
    if(!s)return {animMs:plan.duration,mode:'done'};
    const age=r-s.start;
    return {animMs:s.anim+age*s.speed,mode:s.mode,index:s.index,age,length:s.end-s.start};
  }};
}
function hitResponse(m){
  const s=m.frame;
  if(reducedMotion.matches||s?.mode!=='hitstop')return {dx:0,tint:null};
  const strength=m.spell&&s.index===m.hits.length-1?6:m.kind>=2?5:3;
  const force=weaponFootwork[HERO[m.side].id].weight*(m.counter?1.15:1);
  return {dx:(m.side?-1:1)*(Math.floor(s.age/16)%2?-1:1)*strength*force*(1-s.age/s.length),
    tint:s.age<36?(m.counter?'#ff3b2f':'#fff8e7'):null};
}
const tintLayer=document.createElement('canvas'),tintCtx=tintLayer.getContext('2d');
function drawVictim(c,m,draw){
  const {dx,tint}=hitResponse(m);
  c.save();
  const matrix=c.getTransform(),dpr=echoPlate.width/echoPlate.clientWidth;
  matrix.e+=dx*dpr;c.setTransform(matrix);
  if(tint){
    if(tintLayer.width!==c.canvas.width||tintLayer.height!==c.canvas.height){
      tintLayer.width=c.canvas.width;tintLayer.height=c.canvas.height;
    }
    tintCtx.resetTransform();tintCtx.clearRect(0,0,tintLayer.width,tintLayer.height);
    tintCtx.save();tintCtx.setTransform(matrix);draw(tintCtx);tintCtx.restore();
    tintCtx.globalCompositeOperation='source-in';tintCtx.fillStyle=tint;tintCtx.fillRect(0,0,tintLayer.width,tintLayer.height);
    tintCtx.globalCompositeOperation='source-over';
    c.resetTransform();c.drawImage(tintLayer,0,0);
  }else draw(c);
  c.restore();
}
// All anchors are untransformed stage pixels shared by the actor, weapon and impact canvases.
function superCamera(m,now,w,h){
  if(!m?.spell||!m.frame||m.frame.mode==='super-freeze'||reducedMotion.matches)return null;
  const times=ultimateScores[HERO[m.side].id].times,ms=m.frame.animMs,first=times[0],last=times.at(-1);
  const dir=m.side?-1:1,short=m.warp.freezeMs===COMBAT_TIMING.compact.superFreeze;
  const actor=m.cameraActor||{x:homeX(m.side),y:h*.53};
  const targets=m.goals||[],end=targets.at(-1)||actor;
  const toward=(a,b,t)=>({x:mix(a.x,b.x,t),y:mix(a.y,b.y,t)});
  const lock=toward(actor,end,.34);
  const chargeEnd=first*.65,lockStart=last-240;
  let focus=actor,zoom,angle=0;
  if(ms<chargeEnd){
    zoom=.22*ease((ms-52)/(chargeEnd-92));
  }else if(ms<lockStart){
    const pan=ease((ms-chargeEnd)/(first-chargeEnd));
    let target=targets[0]||actor,tilt=1;
    for(let i=1;i<times.length;i++){
      const lead=times[i]-Math.min(200,(times[i]-times[i-1])*.55),u=ease((ms-lead)/(times[i]-lead));
      if(u>0){target=toward(target,targets[i]||target,u);tilt=mix(tilt,i%2?-1:1,u)}
    }
    focus=toward(actor,target,pan);angle=dir*1.25*pan*tilt;
    zoom=mix(.22,.12,pan);
  }else if(ms<last){
    const u=ease((ms-lockStart)/240);
    focus=toward(targets.at(-2)||end,lock,u);
    angle=dir*(times.length%2?-1:1)*1.25*(1-u);
    zoom=mix(.12,.24,u);
  }else{
    const age=now-m.start-m.warp.hitStarts.at(-1);
    const pull=ease(age/140);
    focus=toward(lock,end,pull);zoom=.24*(1-pull);
    if(age>=140)return null;
  }
  const widthGain=w<580?.82:1;
  return {x:Math.max(w*.15,Math.min(w*.85,focus.x)),y:Math.max(h*.22,Math.min(h*.78,focus.y)),
    zoom:zoom*widthGain*(short?.34:1),angle:short?0:angle*widthGain};
}
function applyRig(now){
  let x=0,y=0,zoom=0,angle=0,focus=null;
  if(!reducedMotion.matches)for(const m of moves)if(m)for(const hit of m.contacts){
    const age=now-m.start-hit.realAt,heavy=hit.heavy,decay=heavy?290:205;
    const impact=heavy&&(m.spell||m.ko),pulseAge=impact&&age>=48?age-48:age;
    if(age<0||age>=decay)continue;
    const short=m.spell&&m.warp.freezeMs===COMBAT_TIMING.compact.superFreeze;
    const strength=Math.exp(-3*pulseAge/decay)*(1-pulseAge/decay)*(short?.55:1),dir=m.side?-1:1;
    const weapon=weaponFootwork[HERO[m.side].id];
    const vertical=m.spell?(heavy?1:0):m.kind===2?Math.min(1,weapon.arc):0;
    x+=dir*mix(heavy?10:7,3,vertical)*Math.cos(age*.091)*strength*weapon.weight;
    y+=mix(3,m.spell&&heavy?12:10,vertical)*Math.cos(.11*age)*strength*weapon.weight;
    // The finishing hit keeps its shake while the cinematic zoom releases in real time.
    if(!(m.spell&&heavy))zoom=Math.max(zoom,(impact?.075:heavy?.07:.045)*strength);
    focus=hit;
  }
  for(const m of moves)if(m?.groundPulse&&!reducedMotion.matches){
    const g=m.groundPulse;focus=g;y+=5*Math.cos(g.age*.12)*(1-g.age/65);zoom=Math.max(.022,zoom);
  }
  for(const m of moves)if(m?.ko&&!reducedMotion.matches){
    const elapsed=now-m.start,hit=m.contacts.at(-1);
    if(hit&&elapsed>=m.warp.hitStarts.at(-1)){
      const releaseAge=elapsed-m.warp.releaseAt;
      const pullback=(m.spell?ease(releaseAge/150):1)*(1-ease(releaseAge/Math.max(1,m.warp.slowMs)));
      if(pullback>0){focus=hit;zoom=Math.max(zoom,.09*pullback)}
    }
  }
  const spell=moves.findLast(m=>m?.spell);
  const shot=superCamera(spell,now,cameraRig.clientWidth,cameraRig.clientHeight);
  if(shot){focus=shot;zoom=Math.max(shot.zoom,zoom);angle=shot.angle}
  cameraRig.style.transform=focus?'translate3d('+x+'px,'+y+'px,0) scale('+(1+zoom)+')'+(angle?' rotate('+angle+'deg)':''):'';
  cameraRig.style.transformOrigin=focus?focus.x+'px '+focus.y+'px':'';
  projectionHud.style.transform=focus?'translate('+(-.35*x)+'px,'+(-.35*y)+'px)':'';
}
function sparkType(m,heavy){
  const id=HERO[m.side].id;
  if(['bajie','tangseng'].includes(id)||id==='wukong'&&heavy)return 'blunt';
  if(['guanyu','wusong'].includes(id)||id==='shaseng'&&m.kind===1)return 'slash';
  return 'pierce';
}
function drawInkSplatter(m,hit,age,h){
  const unit=Math.min(1.3,h/320),dir=m.side?-1:1;
  const u=cap(age/360),color=HERO[m.side].color;
  pen.save();
  if(hit.heavy&&age<740){
    // Ground stains outlast the airborne ink spray.
    pen.globalAlpha=.78*ease(age/80)*(1-ease((age-520)/220));
    const floor=m.spell?(m.releaseOrigin?.floor||.92)*h:homeFeet(1-m.side);
    for(let i=0;i<5;i++){
      pen.fillStyle=i%2?'#22161b':'#100c14';pen.strokeStyle='#dba75e';pen.lineWidth=1;
      pen.beginPath();pen.ellipse(hit.x+dir*(i-1)*14*unit,floor-3-(i%3)*2,
        (9+(i*7)%13)*unit,(2+i%3)*unit,dir*(i%2)*.08,0,2*Math.PI);pen.fill();pen.stroke();
    }
  }
  if(u<1){
    pen.translate(hit.x,hit.y);pen.scale(dir*unit,unit);
    // Low sweeps scatter off the stone into view.
    pen.rotate(hit.y>h*.78?Math.min(-.42,hit.angle):hit.angle);
    const superContact=m.spell&&hit.heavy;
    pen.globalAlpha=(1-u)**.72*(superContact?.79:1);
    for(let i=0;i<(superContact?6:hit.heavy||m.counter?10:7);i++){
      const seed=(i*47+Math.round(hit.realAt))%101;
      const a=((i*.618+seed*.002)%1-.5)*1.60;
      const length=(28+seed%46)*(.5+.5*ease(u/.18))*(superContact?.67:1),width=(4+(seed%9)*.63)*(superContact?.75:1);
      const spread=(10+seed%32)+(26+seed%62)*ease(u);
      pen.save();pen.rotate(a);pen.translate(spread,u*u*26);
      pen.beginPath();pen.moveTo(0,0);
      pen.bezierCurveTo(length*.32,-width*.3,length*.80,-width,length,-width*.52);
      pen.bezierCurveTo(length+width*.55,width*.64,length*.8,width,length*.60,width*.30);pen.closePath();
      pen.strokeStyle=m.counter?'#ff9577':'#f8c77f';pen.lineWidth=2.6;pen.stroke();
      pen.fillStyle=m.counter&&i%3===0?'#ff3828':['#120e15',color,'#120e15','#ffe89e',color][i%5];
      pen.fill();
      // A dry-brush slit and a separated droplet break up the silhouette.
      pen.fillStyle='#ffe7ac';pen.fillRect(length*.38,-width*.16,length*.32,1.2);
      pen.beginPath();pen.ellipse(length+6+seed%6,-width*.65,2.6+seed%3,1.8+seed%2,-.3,0,2*Math.PI);pen.fill();
      pen.restore();
    }
  }
  pen.restore();
}
function drawSpark(m,hit,age,h){
  if(hit.heavy&&(m.spell||m.ko))age-=48;
  if(age<0||age>=740||reducedMotion.matches)return;
  drawInkSplatter(m,hit,age,h);
  if(age>=110)return;
  const type=sparkType(m,hit.heavy),dir=m.side?-1:1;
  const scale=hit.heavy||m.counter?Math.min(h*.52,210):Math.min(h*.29,125);
  pen.save();pen.translate(hit.x,hit.y);pen.scale(dir,1);pen.rotate(hit.angle);
  if(age<110){
    const u=age/110,fade=cap((110-age)/45);
    function stamp(key,opacity){
      const art=HIT_SPARKS[key],im=sparkImages[key];if(!im.naturalWidth)return;
      const w=scale*(age<22?1.30:1+u*.35),height=w*im.height/im.width*(1-.28*u);
      pen.globalAlpha=opacity*fade;pen.drawImage(im,-w*art.cx,-height*art.cy,w,height);
    }
    pen.save();if(age<22)pen.globalCompositeOperation='lighter';
    if(type==='slash')stamp('arc',.64);
    stamp(type,1);pen.restore();
  }
  pen.restore();
}

const impactLayer=$('#impactFlash'),impactInk=impactLayer.getContext('2d');
const callouts=$('#combatCallout'),firstCall=callouts.querySelector('.first-hit'),counterCall=callouts.querySelector('.counter-hit'),koBanner=$('#koBanner');
const superKOSeal=$('#superKOSeal');
function resetKOSeal(){
  superKOSeal.hidden=true;koBanner.classList.remove('super-finish');
  koBanner.setAttribute('aria-label','胜负已分 K.O.');
}
// Generate crack joints and brush silhouettes once in stage coordinates. Both clients
// use the same geometry; only the sign of the screen transform changes for P2.
function makeFinishInk(w,h,id,compact){
  let seed=0;
  for(const ch of id)seed=(31*seed+ch.charCodeAt(0))>>>0;
  function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  const extent=Math.hypot(w,h)*1.18;
  const ink=new Path2D(),color=new Path2D(),gold=new Path2D(),fibers=new Path2D();
  const cracks=new Path2D(),splinters=new Path2D(),facets=new Path2D();
  const count=compact?12:36,arms=compact?5:11;
  function xy(a,r){return [Math.cos(a)*r,Math.sin(a)*r]}
  for(let i=0;i<count;i++){
    const a=(i+rand()*.7)*2*Math.PI/count,wide=.016+rand()*.066;
    const start=h*(.13+rand()*.31),mid=h*(.55+rand()*.4);
    const brush=[ink,color,color,gold][i%4];
    brush.moveTo(...xy(a,start));brush.lineTo(...xy(a+wide*.27,mid));
    brush.lineTo(...xy(a+wide,extent));brush.lineTo(...xy(a-wide,extent));
    brush.lineTo(...xy(a-wide*.54,mid*.80));brush.closePath();
    fibers.moveTo(...xy(a-wide*.52,mid));fibers.lineTo(...xy(a-wide*.72,extent));
  }
  for(let i=0;i<arms;i++){
    const angle=(i+rand()*.67)*2*Math.PI/arms;
    let previous=xy(angle,2),bend=angle;
    cracks.moveTo(...previous);
    for(let j=0;j<8;j++){
      bend=angle+(rand()-.5)*.23;
      const length=(.045+j*.034+rand()*.048)*extent;
      const next=[previous[0]+length*Math.cos(bend),previous[1]+length*Math.sin(bend)];
      cracks.lineTo(...next);
      if(j%2===1){
        const side=rand()>.5?1:-1,branch=bend+side*(.36+rand()*.47);
        const elbow=[next[0]+length*.39*Math.cos(branch),next[1]+length*.39*Math.sin(branch)];
        splinters.moveTo(...next);splinters.lineTo(...elbow);
        splinters.lineTo(elbow[0]+length*.47*Math.cos(bend),elbow[1]+length*.47*Math.sin(bend));
        if(j===3){facets.moveTo(...previous);facets.lineTo(...elbow);facets.lineTo(...next);facets.closePath()}
      }
      previous=next;
    }
  }
  return {w,h,compact,ink,color,gold,fibers,cracks,splinters,facets};
}
function paintSuperKOField(c,m,w,h){
  const compact=m.warp.freezeMs===COMBAT_TIMING.compact.superFreeze,id=HERO[m.side].id;
  let art=m.finishInk;
  if(!art||art.w!==w||art.h!==h)art=m.finishInk=makeFinishInk(w,h,id,compact);
  const u=cap(m.frame.age/m.warp.slowMs);
  const fade=(1-ease((u-.82)/.18))*(compact?.55:.87)*(1-.63*u);
  const hit=m.goals?.at(-1)||{x:w*.5,y:h*.58};
  c.save();
  // Directors may be inside their own mirrored space. This layer shares the contact's stage origin.
  c.setTransform(c.canvas.width/w,0,0,c.canvas.height/h,0,0);
  c.globalAlpha=fade;c.fillStyle='rgba(15,13,24,.48)';c.fillRect(0,0,w,h);
  c.translate(hit.x,hit.y);c.scale(m.side?-1:1,1);
  c.save();c.rotate(compact?0:.035*ease(u));
  c.fillStyle='#100d1ba8';c.fill(art.ink);c.fillStyle=HERO[m.side].color+'95';c.fill(art.color);
  c.fillStyle='#cf974b83';c.fill(art.gold);c.lineWidth=1.4;c.strokeStyle='#f2d7a065';c.stroke(art.fibers);
  c.restore();
  c.fillStyle=HERO[m.side].color+'52';c.fill(art.facets);
  const unit=Math.min(1.4,Math.max(.85,h/330));
  c.lineJoin='bevel';c.strokeStyle='#28192b';c.lineWidth=4.1*unit;c.stroke(art.cracks);
  c.strokeStyle='#ffe0a4';c.lineWidth=1.75*unit;c.stroke(art.cracks);
  c.strokeStyle='#f6d498';c.lineWidth=.96*unit;c.stroke(art.splinters);
  c.restore();
}
function superKOBackdrop(c,m,w,h){
  if(m.spell&&m.ko&&m.frame.mode==='ko-slow'&&!reducedMotion.matches)paintSuperKOField(c,m,w,h);
}
function resetCombatAccents(){
  resetKOSeal();impactLayer.hidden=true;cameraRig.classList.remove('ink-impact');
  firstCall.hidden=counterCall.hidden=koBanner.hidden=true;
}
function impactFrame(hit,age,side,w,h,dpr){
  const ink=age>=16&&age<48,white=age>=0&&age<16;
  cameraRig.classList.toggle('ink-impact',ink);impactLayer.hidden=!(ink||white);
  if(impactLayer.hidden)return;
  if(impactLayer.width!==Math.round(w*dpr)||impactLayer.height!==Math.round(h*dpr)){
    impactLayer.width=Math.round(w*dpr);impactLayer.height=Math.round(h*dpr);
  }
  const c=impactInk;c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,w,h);
  if(white){c.fillStyle='rgba(255,250,232,.78)';c.fillRect(0,0,w,h);return}
  c.save();c.translate(hit.x,hit.y);
  const r=Math.hypot(w,h);
  for(let i=0;i<58;i++){
    const a=i*2.39996,near=h*(.13+(i*37%31)/58),width=.003+(i%4)*.001;
    c.fillStyle=i%4?'#181316c9':'#fff5def2';c.beginPath();c.moveTo(near*Math.cos(a),near*Math.sin(a));
    c.lineTo(r*Math.cos(a-width),r*Math.sin(a-width));c.lineTo(r*Math.cos(a+width),r*Math.sin(a+width));c.fill();
  }
  c.rotate(side?.14:-.14);c.fillStyle=HERO[side].color;c.beginPath();
  c.moveTo(-w,5);c.lineTo(0,-3);c.lineTo(w,-8);c.lineTo(0,4);c.fill();
  c.restore();
}
function renderCombatAccents(m,elapsed,w,h,dpr){
  const quiet=reducedMotion.matches,firstAge=elapsed-m.warp.hitStarts[0];
  const announce=firstAge>=0&&firstAge<620;
  firstCall.hidden=!(announce&&m.first);counterCall.hidden=!(announce&&m.counter);
  if(announce&&(m.first||m.counter)){
    callouts.classList.toggle('p2-call',!!m.side);
    const slide=quiet?0:(m.side?1:-1)*24*(1-ease(firstAge/85));
    callouts.style.transform='translateX('+slide+'px)';callouts.style.opacity=quiet?1:cap((620-firstAge)/120);
    if(m.counter&&!m.counterCued){m.counterCued=true;if(firstAge<120&&(m.audioJoinAt||0)<=m.warp.hitStarts[0])playSfx('counter_sting',m.side,m)}
  }
  const age=elapsed-m.warp.hitStarts.at(-1),hit=m.contacts.at(-1);
  impactFrame(hit,!quiet&&(m.spell||m.ko)&&hit?age:-1,m.side,w,h,dpr);
  if(!m.ko)return;
  const stampAge=elapsed-m.warp.releaseAt-COMBAT_TIMING.koStampDelay;
  koBanner.hidden=stampAge<0;
  if(stampAge>=0){
    if(m.spell&&superKOSeal.hidden){
      superKOSeal.hidden=false;koBanner.classList.add('super-finish');
      koBanner.setAttribute('aria-label','超必杀·绝杀 K.O.');
    }
    const scale=quiet?1:1+(m.spell?.19:.8)*(1-ease(stampAge/145));
    koBanner.style.transform='translate(-50%,-50%) rotate(-5deg) scale('+scale+')';
    if(!m.koCued){m.koCued=true;if(stampAge<160&&(m.audioJoinAt||0)<=m.warp.releaseAt+COMBAT_TIMING.koStampDelay)playSfx('ko_gong',m.side,m)}
  }
}
