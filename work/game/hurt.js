// Sample choreography time directly so dropped frames and late network joins give the same pose.
const hurtImages=new Map();
const hitStates=[null,null];
const hurtPoses=recoil.map(el=>{
  const pose=document.createElement('div');pose.className='hurt-pose';el.append(pose);return pose;
});
function equipHurt(side,id){
  const art=HURT_ART[id];if(!art)return;
  if(!hurtImages.has(id)){
    const im=new Image();im.src=art.url;hurtImages.set(id,im);im.decode().catch(()=>{});
  }
  const style=hurtPoses[side].style;
  style.setProperty('--hurt-height',100*art.cellH/art.bodyH+'%');
  style.setProperty('--hurt-aspect',art.cellW+' / '+art.cellH);
  style.setProperty('--hurt-origin',100*art.baseline/art.cellH+'%');
  style.setProperty('--hurt-pad',100*(art.cellH-art.baseline)/art.cellH+'%');
  style.backgroundSize='';
  style.backgroundImage='url("'+art.url+'")';
}
function paintHurtPose(side,state){
  const f=fighters[side],pose=hurtPoses[side],face=state?.face??(side?-1:1);
  hitStates[side]=state;f.classList.toggle('hurting',!!state);
  if(!state){f.style.removeProperty('--armed');return}
  const {cell,x,y,angle,armed}=state;
  if(HERO[side].pack){
    const art=HeroPacks.art(HERO[side].pack,cell===3?'down':'hurt');
    pose.style.backgroundImage='url("'+art.url+'")';pose.style.backgroundSize='100% 100%';
    pose.style.setProperty('--hurt-height','100%');pose.style.setProperty('--hurt-aspect','1');
    pose.style.setProperty('--hurt-pad','0%');pose.style.setProperty('--hurt-origin','90%');
  }
  pose.style.backgroundPosition=(cell%2*100)+'% '+(Math.floor(cell/2)*100)+'%';
  const scale=state.scale||1,sink=state.compression||0;
  pose.style.transform='translate(-50%,var(--hurt-pad)) translate('+x+'px,'+y+'px) scale('+face*scale*(1+sink*.45)+','+scale*(1-sink)+') rotate('+angle+'rad)';
  f.style.setProperty('--armed',armed);
  f.style.setProperty('--hurt-shadow-x',x+'px');
  f.style.setProperty('--hurt-shadow-scale',Math.max(.38,1+y/190));
}
function hurtState(name,cell,x=0,y=0,angle=0,armed=0){
  return {name,cell,x,y,angle,armed};
}
function hurtFootprint(art,cell,height,angle,facing){
  const [left,top,right,bottom]=art.bounds[cell],scale=height/art.bodyH;
  const cx=((left+right-art.cellW)/2)*scale,cy=((top+bottom)/2-art.baseline)*scale;
  const hx=(right-left)*scale/2,hy=(bottom-top)*scale/2;
  const cs=Math.cos(angle),sn=Math.sin(angle);
  const x=facing*(cx*cs-cy*sn),y=cx*sn+cy*cs;
  const dx=Math.abs(cs)*hx+Math.abs(sn)*hy,dy=Math.abs(sn)*hx+Math.abs(cs)*hy;
  return {left:x-dx,right:x+dx,top:y-dy,bottom:y+dy};
}
// Ratios are relative to one attack. The receiver changes the path and the pose,
// while both clients retain the attack's scored contact, landing and recovery times.
const receiverMotion={
  wukong: {carry:1.11,apex:1.13,bounce:1.23,turn:.27,plant:.54,rise:'spring'},
  guanyu: {carry:.82, apex:.88, bounce:.72, turn:.11,plant:.69,rise:'brace'},
  bajie:  {carry:.71, apex:.78, bounce:.53, turn:.08,plant:.80,rise:'brace'},
  shaseng:{carry:1.14,apex:.97, bounce:.84, turn:.22,plant:.66,rise:'roll'},
  tangseng:{carry:.96,apex:1.08,bounce:.72, turn:.12,plant:.74,rise:'kneel'},
  wusong: {carry:1.04,apex:.99, bounce:1.09,turn:.32,plant:.60,rise:'roll'},
  linchong:{carry:1.16,apex:.89,bounce:.77, turn:.13,plant:.63,rise:'brace'},
  zhaoyun:{carry:.93,apex:1.04,bounce:1.00,turn:.20,plant:.59,rise:'spring'}
};
function rising(u,x,body,quiet){
  const plant=body.plant,first=plant*(body.rise==='roll'?.38:.55);
  const mid=cap((u-first)/(plant-first)),stand=ease((u-plant)/(1-plant));
  const spring=body.rise==='spring',roll=body.rise==='roll';
  // The heavy fighters push up from the folded pose. Acrobatics use the tucked airborne drawing.
  const cell=u<first?3:u<plant?(spring||roll?2:1):body.rise==='kneel'?1:0;
  const tilt=u<first?body.turn*ease(u/first):u<plant?mix(-body.turn,body.turn,ease(mid)):-body.turn*(1-stand);
  const lift=spring?19*Math.sin(mid*Math.PI):roll?9*Math.sin(mid*Math.PI):0;
  return hurtState('wakeup',cell,x*(1-ease(u)),quiet?0:-lift,quiet?0:tilt,stand);
}
// Skull-to-sole span on frame zero of each 384px-tall standing sprite.
// The rest of that cell includes plumes, weapons and transparent padding.
const guardBodyHeight={wukong:290,bajie:338,shaseng:337,tangseng:332,
  wusong:353,linchong:330,guanyu:316,zhaoyun:309};
function fitNormalHurt(side,state,w,h){
  const art=HURT_ART[HERO[side].id],unit=fighters[side].offsetHeight/art.bodyH;
  const face=side?-1:1,cs=Math.cos(state.angle),sn=Math.sin(state.angle);
  const sx=1+(state.compression||0)*.45,sy=1-(state.compression||0);
  let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
  // Rotate the painted silhouette, so empty atlas corners cannot push the boots
  // off the floor or make a tall plume appear too large for the stage.
  for(const [px,py] of art.hulls[state.cell]){
    const x=(px-art.cellW/2)*unit,y=(py-art.baseline)*unit;
    const rx=face*(x*cs-y*sn),ry=x*sn+y*cs;
    left=Math.min(left,rx);right=Math.max(right,rx);top=Math.min(top,ry);bottom=Math.max(bottom,ry);
  }
  const standingScale=guardBodyHeight[HERO[side].id]/MOTIONS[HERO[side].id].height;
  state.scale=Math.min(standingScale,(h-6)/((bottom-top)*sy),(w-6)/((right-left)*sx));
  const home=homeX(side),foot=homeFeet(side),ax=sx*state.scale,ay=sy*state.scale;
  state.x=Math.max(3-home-left*ax,Math.min(w-3-home-right*ax,state.x));
  state.y=Math.max(3-foot-top*ay,Math.min(h-3-foot-bottom*ay,state.y));
  if(state.scrape)state.scrape.x=home+state.x;
  return state;
}
function normalHurt(m,w,h){
  const state=sampleNormalHurt(m,w);
  return state&&fitNormalHurt(1-m.side,state,w,h);
}
function contactPose(m,index){
  const force=reducedMotion.matches?0:weaponFootwork[HERO[m.side].id].weight*(m.counter?1.15:1);
  const turn=receiverMotion[HERO[1-m.side].id].turn;
  const angle=(m.kind===0?-.71:m.kind===1&&index===0?.83:-1)*turn*force;
  const state=hurtState('freeze',m.kind===0?0:1,0,0,angle);
  state.compression=(m.kind===2?.095:.055)*force;
  return state;
}
// Find the nearest solid strip to the authored weapon tip in the fitted pose.
// Favor preserving strike height so thrusts and low sweeps keep their silhouette.
function paintedContact(m,index,w,h,tipX,tipY){
  const side=1-m.side,face=side?-1:1,art=HURT_ART[HERO[side].id];
  const pose=fitNormalHurt(side,contactPose(m,index),w,h);
  const unit=fighters[side].offsetHeight/art.bodyH*pose.scale;
  const sx=unit*face*(1+pose.compression*.45),sy=unit*(1-pose.compression);
  const cs=Math.cos(pose.angle),sn=Math.sin(pose.angle);
  const ox=homeX(side)+pose.x,oy=homeFeet(side)+pose.y;
  const vx=sx*cs,vy=sy*sn,weight=4;
  let best=Infinity,contact;
  for(const [row,left,right] of art.contacts[pose.cell]){
    const y=row-art.baseline,bx=ox-sx*sn*y,by=oy+sy*cs*y;
    const along=((tipX-bx)*vx+weight*(tipY-by)*vy)/(vx*vx+weight*vy*vy);
    const local=Math.max(left-art.cellW/2,Math.min(right-art.cellW/2,along));
    const x=bx+vx*local,hitY=by+vy*local;
    const distance=(x-tipX)**2+weight*(hitY-tipY)**2;
    if(distance<best){best=distance;contact={x,y:hitY}}
  }
  return contact;
}
function sampleNormalHurt(m,w){
  const side=1-m.side,ms=m.frame.animMs,plan=timing[m.kind];
  const index=plan.times.findLastIndex(at=>at<=ms);
  if(index<0)return null;
  const final=index===plan.times.length-1,age=ms-plan.times[index],face=m.side?-1:1;
  const body=receiverMotion[HERO[side].id];
  const freeze=contactPose(m,index),{cell,angle:lean}=freeze;
  if(m.frame.mode==='hitstop')return freeze;
  const size=Math.min(1.25,fighters[side].offsetHeight/245),quiet=reducedMotion.matches;
  const weight=weaponFootwork[HERO[m.side].id].weight,force=quiet?0:weight*(m.counter?1.15:1);
  if(!final||m.kind===0&&!m.ko){
    const span=final?210:Math.min(210,plan.times[index+1]-plan.times[index]);
    if(age>=span)return null;
    const u=age/span;
    const slide=u<.34?ease(u/.34):1-ease((u-.34)/.66);
    const state=hurtState('reel',cell,face*34*size*force*body.carry*slide,0,lean*(1-ease(u)),ease((u-.65)/.35));
    state.compression=.055*force*(1-ease(u/.38));
    state.scrape={x:homeX(side)+state.x,y:homeFeet(side),dir:face,progress:u};return state;
  }
  // Light KO uses a compact fall so the body is already down at the end of this move.
  const {gravity,speeds,bounceRatio,holdMs,wakeMs}=COMBAT_TIMING.reaction,speed=speeds[m.kind];
  const flight=2*speed/gravity,bounce=flight*bounceRatio,t=age/1000;
  const art=HURT_ART[HERO[side].id],height=fighters[side].offsetHeight;
  // The facing defender's back is on the low-X edge of its source art on either side.
  const extent=(art.cellW/2-Math.min(art.bounds[2][0],art.bounds[3][0]))*height/art.bodyH;
  const wall=Math.max(0,Math.abs((face>0?w:0)-homeX(side))-2-extent);
  const speedX=(m.kind===2?240:150)*size*Math.min(1,w/740)*weight*body.carry;
  function displacement(seconds){
    const distance=speedX*seconds;
    // A guard starting against the wall can rebound past the original foot position.
    return quiet?0:face*(distance<=wall?distance:wall-(distance-wall)*.55);
  }
  const skid=cap((t-flight)/bounce);
  const travel=displacement(Math.min(t,flight)+bounce*skid*(1-.5*skid));
  const lift=(v,sec)=>-(v*sec-gravity*sec*sec/2)*size*(quiet?.16:.64+.36*weight);
  if(t<flight){
    return hurtState(m.kind===1?'sweep':'launch',2,travel,lift(speed,t)*body.apex,lean*(1-t/flight)-body.turn*force*Math.sin(Math.PI*t/flight));
  }
  const sinceFloor=t-flight,groundX=homeX(side)+displacement(flight);
  let state;
  if(sinceFloor<bounce)state=hurtState('bounce',3,travel,lift(speed*bounceRatio,sinceFloor)*body.bounce);
  else if(m.ko||sinceFloor<bounce+holdMs/1000)state=hurtState('down',3,travel);
  else if(sinceFloor<bounce+(holdMs+wakeMs)/1000)state=rising(((sinceFloor-bounce)*1000-holdMs)/wakeMs,travel,body,quiet);
  else return null;
  if(sinceFloor<bounce)state.compression=.12*force*(1-ease(sinceFloor/.065));
  state.ground={x:groundX,y:homeFeet(side),age:sinceFloor*1000};return state;
}
function drawScrape(scrape){
  if(!scrape||reducedMotion.matches)return;
  const {x,y,dir,progress:u}=scrape;
  pen.save();pen.fillStyle='#d9c197';pen.globalAlpha=.48*Math.sin(Math.PI*u);
  for(let i=0;i<6;i++){
    pen.beginPath();pen.ellipse(x-dir*(8+i*4+u*13),y-2-Math.sin((i+u)*2)*3,3+2*u,1.8,0,0,Math.PI*2);pen.fill();
  }
  pen.restore();
}
function groundImpact(m,ground){
  if(!ground)return;
  if(ground.age<80&&!m.landingHeard){
    m.landingHeard=true;
    if(!m.audioJoinAt||m.warp.sample(m.audioJoinAt).animMs<=m.frame.animMs-ground.age)playSfx('ground_thud',1-m.side,m);
  }
  if(reducedMotion.matches)return;
  const age=ground.age;
  if(age<0||age>270)return;
  const u=age/270,scale=Math.min(1.25,FX.clientHeight/310)*(1.5-.5*receiverMotion[HERO[1-m.side].id].bounce);
  pen.save();pen.translate(ground.x,ground.y);pen.scale(scale,scale);pen.globalAlpha=(1-u)*.75;
  pen.strokeStyle='#e5cb93';pen.lineWidth=2.5*(1-u)+.5;pen.beginPath();
  pen.ellipse(0,0,14+u*61,2+u*8,0,0,Math.PI*2);pen.stroke();
  for(let i=0;i<14;i++){
    const dir=i%2?1:-1,x=dir*(12+u*(24+(i*17)%55)),y=-(5+i%4*3)*Math.sin(u*Math.PI);
    pen.fillStyle=i%3?'#ceb68d':'#8c7865';pen.beginPath();
    pen.ellipse(x,y,3+4*u,1.5+2*u,dir*.35,0,Math.PI*2);pen.fill();
  }
  pen.restore();
  if(age<65)m.groundPulse=ground;
}

// Times refer to the existing painted choreography, before hitstops are inserted.
// Each sequence specifies lift, first floor contact, second contact and the start of recovery.
const hurtCuts={
  wukong: {lift:1370,land:2680,settle:2820,rise:2960,throwX:.32,throwY:.20,koX:.62,koY:.34},
  guanyu: {lift:1020,land:2600,settle:2810,rise:2960,throwX:.45,throwY:.24,reverse:true},
  bajie:  {lift:1116,land:1960,settle:2090,rise:2190,throwX:.28,throwY:.23},
  shaseng:{lift:610, land:2100,settle:2230,rise:2300,throwX:.28,throwY:.26},
  tangseng:{lift:1330,land:2230,settle:2390,rise:2500,throwX:.28,throwY:.24},
  wusong: {lift:1650,land:1930,settle:2050,rise:2120,throwX:.24,throwY:.28},
  linchong:{lift:1730,land:1960,settle:2080,rise:2150,throwX:1.50,throwY:.29},
  zhaoyun:{lift:1735,land:1950,settle:2080,rise:2190,throwX:.36,throwY:.48,reverse:true}
};
function drawHurtHero(c,id,cell,x,feet,height,facing,angle,alpha){
  const im=hurtImages.get(id),{cellW,cellH,bodyH,baseline}=HURT_ART[id],scale=height/bodyH;
  c.save();c.translate(x,feet);c.scale(facing,1);c.rotate(angle);c.globalAlpha*=alpha;
  c.drawImage(im,cell%2*cellW,Math.floor(cell/2)*cellH,cellW,cellH,-cellW*scale/2,-baseline*scale,cellW*scale,cellH*scale);
  c.restore();
}
function directedHurt(c,m,x,y,floor,height,face,idle){
  const hero=HERO[m.side].id,side=1-m.side,id=HERO[side].id,plan=hurtCuts[hero];
  const body=receiverMotion[id];
  const ms=m.frame.animMs,times=ultimateScores[hero].times,hit=times.findLastIndex(at=>at<=ms);
  const pack=HERO[side].pack;
  if(hit<0||!hurtImages.get(id)?.naturalWidth){
    drawVictim(c,m,pack?ink=>HeroPacks.draw(ink,pack,'idle',0,x,y,height,face):idle);
    return;
  }
  // Convert mirrored and river-local coordinates once. Dust, viewport bounds and the DOM use stage pixels.
  const mat=c.getTransform(),w=echoPlate.clientWidth,h=echoPlate.clientHeight,dpr=echoPlate.width/w;
  let drawSize=height*Math.abs(mat.d)/dpr,drawDir=face*Math.sign(mat.a);
  let px=(mat.a*x+mat.e)/dpr,py=(mat.d*y+mat.f)/dpr,groundY=(mat.d*floor+mat.f)/dpr;
  const final=times.at(-1),art=HURT_ART[id];
  let state;
  if(ms<plan.lift){
    state=hurtState(m.frame.mode==='hitstop'?'freeze':'reel',(hero==='bajie'||hero==='tangseng')?1:hit%2);
    if(!reducedMotion.matches)state.angle=(state.cell?1:-1)*body.turn*(1-ease((ms-times[hit])/175));
  }else if(ms<final){
    state=hurtState('launch',2);
  }else{
    // Capture the director's exact contact, in stage coordinates, before its recovery moves the camera.
    if(!m.releaseOrigin)m.releaseOrigin={x:px/w,y:py/h,floor:groundY/h,size:drawSize/h,dir:drawDir};
    const origin=m.releaseOrigin,u=cap((ms-final)/(plan.land-final));
    drawSize=origin.size*h;drawDir=origin.dir;groundY=origin.floor*h;
    const direction=(m.side?-1:1)*(plan.reverse?-1:1),quiet=reducedMotion.matches;
    const dx=drawSize*(m.ko?(plan.koX??plan.throwX*1.35):plan.throwX)*(quiet?.18:body.carry);
    const dy=drawSize*(m.ko?(plan.koY??plan.throwY*1.35):plan.throwY)*(quiet?.2:body.apex);
    const b=cap((ms-plan.land)/(plan.settle-plan.land));
    const slide=(hero==='wukong'?28:Math.min(36,drawSize*.14))*(quiet?.18:1);
    const projected=distance=>{
      const left=(art.cellW/2-Math.min(art.bounds[2][0],art.bounds[3][0]))*drawSize/art.bodyH;
      const right=(Math.max(art.bounds[2][2],art.bounds[3][2])-art.cellW/2)*drawSize/art.bodyH;
      const edge=direction>0?w-2-(drawDir>0?right:left):2+(drawDir>0?left:right);
      const start=origin.x*w,reach=Math.max(0,(edge-start)*direction);
      return start+direction*(distance<=reach?distance:reach-(distance-reach)*.55);
    };
    px=projected(dx*u+slide*(1-(1-b)**2));
    py=mix(origin.y*h,groundY,u)-4*u*(1-u)*dy;
    state=hurtState(ms===final&&plan.lift===final?'freeze':'launch',ms===final&&plan.lift===final?1:2);
    if(!quiet)state.angle=-body.turn*Math.sin(u*Math.PI)*weaponFootwork[hero].weight;
    if(ms>=plan.land){
      py=groundY-4*b*(1-b)*drawSize*(quiet?.018:.095*body.bounce);
      state=hurtState(ms<plan.settle?'bounce':'down',3);
      if(!quiet&&b<1)state.angle=.10*Math.sin(2*b*Math.PI)*(1-b);
      m.floorEffect={x:projected(dx),y:groundY,age:ms-plan.land,
        scrape:{x:px,y:groundY,dir:Math.sign(px-projected(dx))||direction,progress:b}};
      if(!m.ko&&ms>=plan.rise){
        const rise=cap((ms-plan.rise)/(m.baseDuration-plan.rise));
        state=rising(rise,0,body,quiet);px=mix(px,homeX(side),ease(rise));py=mix(py,homeFeet(side),ease(rise))+state.y;
        drawSize=mix(drawSize,fighters[side].offsetHeight,ease(rise));
      }
    }
  }
  const box=hurtFootprint(art,state.cell,drawSize,state.angle,drawDir);
  const fit=Math.min(1,(w-4)/(box.right-box.left),(h-4)/(box.bottom-box.top));
  drawSize*=fit;
  px=Math.max(2-box.left*fit,Math.min(w-2-box.right*fit,px));
  py=Math.max(2-box.top*fit,Math.min(h*.98,h-2-box.bottom*fit,py));
  hitStates[side]=state;
  if(m.ko&&state.name==='down'){
    m.restingPose={...state,x:px-homeX(side),y:py-homeFeet(side),scale:drawSize/fighters[side].offsetHeight,face:drawDir};
  }
  c.save();c.setTransform(dpr,0,0,dpr,0,0);
  // Spear directors dissolve their set into the arena; the downed defender stays solid.
  if(ms>=plan.land)c.globalAlpha=1;
  drawVictim(c,m,ink=>{
    if(pack){
      ink.save();ink.translate(px,py);ink.rotate(state.angle*drawDir);
      HeroPacks.draw(ink,pack,state.armed?'idle':state.cell===3?'down':'hurt',0,0,0,drawSize,drawDir);
      ink.restore();return;
    }
    drawHurtHero(ink,id,state.cell,px,py,drawSize,drawDir,state.angle,1-state.armed);
    if(state.armed)drawTile(ink,id,0,0,px,py,drawSize,side?-1:1,0,state.armed);
  });c.restore();
}
