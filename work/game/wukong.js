// Each painted frame records its feet, weapon tip, grip, heel and head in the same coordinate system.
const cutPages=new Map(),twinProps=new Map();
function homeX(side){const f=fighters[side];return f.offsetLeft+f.offsetWidth*.5}
function sceneImage(cache,key,src){
  if(cache.has(key))return cache.get(key);
  const im=new Image();im.decoding='async';im.src=src;cache.set(key,im);
  im.decode().catch(()=>{if(cache.get(key)===im)cache.delete(key)});return im;
}
function cutPage(hero,index){
  const key=hero+'-'+index;
  if(cutPages.has(key)){
    const im=cutPages.get(key);cutPages.delete(key);cutPages.set(key,im);return im;
  }
  if(cutPages.size>=12)cutPages.delete(cutPages.keys().next().value);
  return sceneImage(cutPages,key,DUEL_CUTS[hero].pages[index]);
}
function warmCut(id){
  if(!DUEL_CUTS[id])return;
  for(const n of [0,1,2])cutPage(id,n);
  for(const key of [id,id==='wukong'?'ghosts':'dragon'])sceneImage(twinProps,key,TWIN_ART[key]);
}
const span=(t,a,b)=>ease((t-a)/(b-a));
const envelope=(t,a,b,c,d)=>span(t,a,b)*(1-span(t,c,d));
const homeFeet=side=>fighters[side].offsetTop+fighters[side].offsetHeight;
function twinPose(id,ms,w,h,lean=0){
  const idx=Math.min(190,Math.max(0,Math.floor(ms*.06))),r=DUEL_CUTS[id].frames[idx];
  const monkey=id==='wukong',quiet=reducedMotion.matches;
  const k=Math.min(h*(monkey?.00318:.00222),w*(monkey?.00148:.00152));
  const face=monkey?(ms>=953&&ms<1211?-1:1):(ms<1750?1:-1);
  const contactX=w*(monkey?.55:.54);
  let x,y;
  if(monkey){
    const reach=236*k,dx=sample([[0,-.16],[350,-.17],[560,-.20],[810,0],[885,.005],[949,.19],[957,.21],[1080,0],[1130,0],[1206,-.21],[1216,-.21],[1370,0],[1460,0],[1650,-.08],[2020,-.06],[2210,-.03],[2430,.02],[2570,.025],[2930,-.07],[3184,-.19]],ms);
    x=contactX-face*reach+dx*w;
    // Pivot on the feet during rushes and preserve the painted jump during the final staff blow.
    y=h*.9+(r[8]-410)*k*span(ms,1490,1790)*(1-span(ms,2460,2680));
  }else{
    const first=contactX-186*k,last=contactX+218*k;
    x=sample([[0,w*.22],[425,w*.23],[730,w*.29],[1020,first],[1250,first+.018*w],[1450,first+.028*w],[1640,contactX-.041*w],[1760,contactX+.055*w],[1920,last+.058*w],[2080,last+.023*w],[2340,last],[2460,last],[2640,last+.035*w],[2960,last+.06*w],[3184,last+.06*w]],ms);
    y=h*.90-Math.sin(Math.PI*span(ms,1460,1990))*h*(quiet?0:.033);
  }
  // Clamp the entire painted silhouette, including both ends of the weapon, during every pass.
  const cs=Math.cos(lean),sn=Math.sin(lean);
  const local=(a,b)=>{const dx=(a-r[7])*k,dy=(b-r[8])*k;return [face*(dx*cs-dy*sn),dx*sn+dy*cs]};
  const [cx,cy]=local(r[5]+r[3]/2,r[6]+r[4]/2);
  const rx=k*(r[3]*Math.abs(cs)+r[4]*Math.abs(sn))/2,ry=k*(r[3]*Math.abs(sn)+r[4]*Math.abs(cs))/2;
  x=Math.max(w*.016-cx+rx,Math.min(w*.984-cx-rx,x));
  y=Math.max(h*.025-cy+ry,Math.min(h*.984-cy-ry,y));
  const map=(a,b)=>{const [dx,dy]=local(a,b);return [x+dx,y+dy]};
  return {idx,r,x,y,k,face,lean,tip:map(r[9],r[10]),grip:map(r[11],r[12]),head:map(r[15],r[16])};
}
function cutActor(c,id,pose,opacity){
  const {r,face,k,x,y,lean}=pose,sheet=cutPage(id,r[0]);if(!sheet.naturalWidth||opacity<=0)return false;
  c.save();c.globalAlpha*=opacity;c.translate(x,y);c.scale(face*k,k);c.rotate(lean);
  c.drawImage(sheet,r[1],r[2],r[3],r[4],r[5]-r[7],r[6]-r[8],r[3],r[4]);c.restore();return true;
}
function twinBackdrop(c,id,ms,w,h){
  const im=twinProps.get(id),monkey=id==='wukong';
  const enter=span(ms,0,155),out=span(ms,2860,3184);
  c.save();c.globalAlpha=enter*(1-out);
  c.fillStyle=monkey?'#07040c':'#081816';c.fillRect(0,0,w,h);
  if(im?.naturalWidth){
    const p=span(ms,0,2950),zoom=reducedMotion.matches?1:1.04+.07*p;
    const k=Math.max(w/im.width,h/im.height)*zoom,dw=k*im.width,dh=k*im.height;
    c.save();c.globalAlpha*=monkey?span(ms,435,680):span(ms,70,330);
    c.drawImage(im,(w-dw)*(.25+p*.47),(h-dh)*.63,dw,dh);c.restore();
  }
  if(monkey&&ms<545){
    const v=envelope(ms,85,165,395,545);
    const x=w*.27,y=h*.59,g=c.createRadialGradient(x,y,0,x,y,h*.52);
    g.addColorStop(0,'rgba(153,65,223,'+.50*v+')');g.addColorStop(1,'rgba(45,8,80,0)');c.fillStyle=g;c.fillRect(0,0,w,h);
  }
  c.restore();
}
function staffClones(c,ms,w,h){
  const sheet=twinProps.get('ghosts');if(!sheet?.naturalWidth||reducedMotion.matches)return;
  // Each duplicate arrives from a different distance and height and finishes its own staff thrust.
  const strikes=[[532,920,810,1.72,.74],[604,960,810,.88,.9],
    [826,1160,1080,1.65,.75],[900,1200,1080,.82,.89],
    [1090,1470,1370,1.75,.76],[1170,1515,1370,.86,.91]];
  for(const [start,end,impact,distance,size] of strikes){
    if(ms<start||ms>end)continue;
    const u=(ms-start)/(end-start),idx=Math.min(6,Math.floor(u*8)),r=STAFF_ECHOES[idx];
    const key=[34,41,47,55,64,75,81][idx],src=DUEL_CUTS.wukong.frames[key];
    const caster=twinPose('wukong',impact,w,h),dir=caster.face,k=caster.k*size;
    const gap=Math.min(w*.135,h*.44);
    let anchor=caster.x-dir*gap*(distance+.47*(1-span(u,0,.73)));
    const lo=dir*(r[2]-src[7])*k,hi=dir*(r[2]+r[4]-src[7])*k;
    anchor=Math.max(w*.013-Math.min(lo,hi),Math.min(w*.987-Math.max(lo,hi),anchor));
    const y=h*(distance>1?.77:.85)-h*.052*Math.sin(u*Math.PI);
    c.save();c.globalAlpha=.88*envelope(u,0,.12,.76,1);c.translate(anchor,y);c.scale(dir*k,k);
    c.drawImage(sheet,r[0],r[1],r[4],r[5],r[2]-src[7],r[3]-src[8],r[4],r[5]);c.restore();
  }
}
function edgeRibbon(c,id,t,w,h,life,alpha,poseAt){
  if(!alpha||reducedMotion.matches)return;
  const main=poseAt(t),green=id==='guanyu';
  for(let i=10;i>0;i--){
    const a=poseAt(t-i*life/10),b=poseAt(t-(i-1)*life/10);
    if(a.face!==main.face||b.face!==main.face)continue;
    const d=Math.hypot(a.tip[0]-b.tip[0],a.tip[1]-b.tip[1]);if(d<.6)continue;
    const edge=(p,j)=>mix(p.tip[j],p.grip[j],green?.30:.20);
    c.save();c.globalAlpha=alpha*(1-i/11);
    c.fillStyle=green?'#6bdfb7':'#ae67fc';c.beginPath();c.moveTo(...a.tip);c.lineTo(...b.tip);
    c.lineTo(edge(b,0),edge(b,1));c.lineTo(edge(a,0),edge(a,1));c.closePath();c.fill();
    c.strokeStyle=green?'#e2fff3':'#f6d3ff';c.lineWidth=1.4;c.beginPath();c.moveTo(...a.tip);c.lineTo(...b.tip);c.stroke();c.restore();
  }
}
function azureDragon(c,ms,w,h){
  const im=twinProps.get('dragon');if(!im?.naturalWidth)return;
  const rise=ms<1560,a=rise?650:1580,b=rise?1540:2710;if(ms<a||ms>b)return;
  const u=(ms-a)/(b-a),v=span(u,0,1),width=Math.min(w*.78,h*2.18)*(rise?.77:1);
  const height=width*im.height/im.width;
  const noseX=rise?mix(w*.22,w*.67,v):mix(w*.91,w*.23,v);
  const noseY=h*(rise?mix(.85,.14,v):mix(.215,.76,v));
  c.save();c.globalAlpha=(rise?.55:.8)*(1-.84*span(ms,2090,2310))*envelope(u,0,.20,.74,1);c.translate(noseX,noseY);
  c.scale(rise?1:-1,1);c.rotate(rise?-.46:.24);
  // Animate the supple tail in strips; keep the whiskers, horns and face together as a rigid painted unit.
  const neck=.71,n=28;
  for(let i=0;i<=n;i++){
    const q=neck*i/n,next=i===n?1:neck*(i+1)/n;
    const swing=reducedMotion.matches?0:Math.pow(1-q/neck,2)*Math.sin(u*10+q*10)*h*.036;
    c.drawImage(im,q*im.width,0,(next-q)*im.width,im.height,(q-1)*width,-height*.52+swing,(next-q)*width+.5,height);
  }
  c.restore();
}
function ironSparks(c,ms,w,h){
  if(ms<240||ms>840||reducedMotion.matches)return;
  c.save();c.lineCap='round';
  for(let i=0;i<25;i++){
    const birth=240+i*19,age=(ms-birth)/225;if(age<0||age>1)continue;
    const p=twinPose('guanyu',birth,w,h),x=p.tip[0]-age*(.05+(i%4)*.012)*w;
    const y=Math.min(h*.94,p.tip[1])-h*.08*Math.sin(Math.PI*age)*(1+(i%3)*.21);
    c.globalAlpha=(1-age)*.88;c.strokeStyle=i%3?'#ffc173':'#fff3c0';c.lineWidth=1.3;
    c.beginPath();c.moveTo(x,y);c.lineTo(x+w*.012,y-h*.009);c.stroke();
  }c.restore();
}
function quake(c,t,x,y,w,h){
  const u=(t-2425)/570;if(u<0||u>1)return;
  c.save();c.translate(x,y);const reveal=ease(u/.40),fade=1-span(u,.55,1);
  for(let sign of [-1,1]){
    c.save();c.scale(sign,1);c.beginPath();c.rect(0,-h*.18,w*.44*reveal,h*.33);c.clip();
    for(let row=0;row<3;row++){
      c.beginPath();c.moveTo(0,0);let px=0,py=0;
      for(let i=1;i<11;i++){
        px=w*(.029*i+.009*Math.sin(i*11+row));py=h*((row-1)*i*.008+.012*Math.sin(i*13+row));c.lineTo(px,py);
        if(i%3===1){c.lineTo(px+w*.026,py-h*(row?.022:.045));c.moveTo(px,py)}
      }
      c.strokeStyle='rgba(28,11,42,'+fade+')';c.lineWidth=h*.014;c.stroke();
      c.strokeStyle='rgba(255,199,95,'+.89*fade+')';c.lineWidth=h*.0045;c.stroke();
    }
    c.restore();
  }
  if(!reducedMotion.matches)for(let i=0;i<32;i++){
    const a=i*2.4,v=(.14+i%7*.035)*h,dx=Math.cos(a)*v*2.25*u,dy=-v*4*u*(1-u)+u*u*h*.05;
    c.save();c.translate(dx,dy);c.rotate(a+u*(i%5-2)*3);c.fillStyle=i%4?'#77668a':'#ffd98a';c.globalAlpha=fade;
    const k=h*(.005+(i%5)*.002);c.beginPath();c.moveTo(-k,-k*.4);c.lineTo(k,-k);c.lineTo(k*.4,k);c.closePath();c.fill();c.restore();
  }c.restore();
}
function twinDefender(c,m,id,ms,w,h,goals,blend){
  const side=1-m.side,mirror=x=>m.side?w-x:x,rest=mirror(homeX(side)),monkey=id==='wukong';
  const height=Math.min(h*(monkey?.62:.66),w*.48),floor=h*.91;
  let x,y,tilt;
  if(monkey){
    const [a,b,d,e]=goals;
    x=sample([[0,rest],[470,rest],[785,a[0]],[865,a[0]+.018*w],[1060,b[0]],[1145,b[0]-.023*w],[1350,d[0]],[1500,d[0]+.034*w],[1890,e[0]+.027*w],[2425,e[0]-height*.10],[2465,e[0]-height*.05],[2540,e[0]+w*.058],[2740,e[0]+w*.104],[3184,rest]],ms);
    y=sample([[0,floor],[785,a[1]+height*.44],[898,a[1]+height*.31],[1060,b[1]+height*.43],[1150,b[1]+height*.25],[1360,d[1]+height*.47],[1620,d[1]+height*.07],[1970,d[1]+height*.22],[2430,e[1]+height*.38],[2540,floor],[2650,floor-h*.065],[2820,floor],[3184,floor]],ms);
    tilt=sample([[0,0],[815,0],[900,-.30],[1080,.07],[1160,.31],[1370,0],[1610,-.48],[1960,-.36],[2430,-.20],[2520,-1.15],[2640,-1.23],[2850,-.32],[3184,0]],ms);
  }else{
    const [a,b]=goals;
    x=sample([[0,rest],[670,rest],[1020,a[0]],[1300,a[0]+w*.04],[1650,a[0]+w*.06],[1980,b[0]+w*.04],[2340,b[0]],[2500,b[0]-w*.066],[2780,b[0]-w*.095],[3184,rest]],ms);
    y=sample([[0,floor],[795,floor],[1020,a[1]+height*.38],[1320,h*.47],[1580,h*.48],[1890,h*.60],[2180,h*.76],[2340,b[1]+height*.13],[2540,floor],[2680,floor-h*.035],[2830,floor],[3184,floor]],ms);
    tilt=sample([[0,0],[1020,.05],[1340,-.77],[1640,-1.03],[1970,-.74],[2340,-.1],[2490,.78],[2740,.50],[3184,0]],ms);
  }
  if(reducedMotion.matches)tilt*=.25;
  const s=mix(fighters[side].offsetHeight,height,blend);
  const px=mix(rest,x,blend),py=mix(homeFeet(side),y,blend);
  directedHurt(c,m,px,py,floor,s,-1,ink=>drawTile(ink,HERO[side].id,0,0,px,py,s,-1,tilt*blend,1));
}
function twinHit(c,id,ms,goals,w,h){
  const hits=ultimateScores[id].times;
  for(let i=0;i<hits.length;i++){
    const last=i===hits.length-1,monkey=id==='wukong';
    const age=(ms-hits[i])/(last?310:180);if(age<0||age>1)continue;
    const [x,y]=goals[i],f=1-age,r=h*(last?.23:.115);
    c.save();c.translate(x,y);c.globalAlpha=f;
    if(!reducedMotion.matches){
      const g=c.createRadialGradient(0,0,0,0,0,r*.72);g.addColorStop(0,monkey?'#fff0acdc':'#eaffdddb');g.addColorStop(.24,monkey?'#e9a639ad':'#8de1b18f');g.addColorStop(1,'#ccaaff00');c.fillStyle=g;c.fillRect(-r,-r,r*2,r*2);
    }
    // Staff contact sheds short brass chips; the blade leaves one narrow, directional incision.
    if(monkey){
      for(let j=0;j<(last?19:10);j++){
        const a=j*2.399+i,v=(.42+j%5*.14)*r,tail=(.15+age*.85)*v,tip=tail+(.12+.12*f)*r;
        c.strokeStyle=j%4?'#fbb86a':'#fff5c5';c.lineWidth=h*(j%4?.004:.009)*f+.3;
        c.beginPath();c.moveTo(Math.cos(a)*tail,Math.sin(a)*tail);c.lineTo(Math.cos(a)*tip,Math.sin(a)*tip);c.stroke();
      }
    }else{
      c.rotate(last?-.61:-.83);c.fillStyle='#deffea';const len=r*(.40+ease(age)*1.45);
      c.beginPath();c.moveTo(-len,0);c.lineTo(-len*.13,-h*.009*f);c.lineTo(len,0);c.lineTo(len*.07,h*.009*f);c.closePath();c.fill();
    }
    c.restore();
  }
}
function heavenStaff(c,m,ms,w,h,p,tip){
  const quiet=reducedMotion.matches,short=m.warp.freezeMs===COMBAT_TIMING.compact.superFreeze;
  const charge=envelope(ms,60,175,405,610),final=envelope(ms,2120,2385,2540,2750);
  if(!charge&&!final)return;
  const sourceX=charge?p.x:tip[0],floor=charge?h*.91:tip[1];
  const spiritH=Math.min(h*(short?.72:.95),w*.66);
  if(final){
    // The apparition closes from the far side. Its profile and the attacking monkey read separately.
    const spiritX=Math.min(w-spiritH*.39,tip[0]+spiritH*.62);
    climaxSpirit(c,'wukong',spiritX,h*.49,spiritH,-1,.90*final,.10*(1-span(ms,2120,2430)));
  }
  const strike=span(ms,2280,2430);
  const width=h*(charge?.055:.088)*(.46+.54*strike),x=sourceX;
  const beam=c.createLinearGradient(x-width,0,x+width,0);
  beam.addColorStop(0,'#7027d500');beam.addColorStop(.20,'#d05be36a');
  beam.addColorStop(.38,'#fc8e36dc');beam.addColorStop(.48,'#ffcc65');beam.addColorStop(.53,'#fff3c1');
  beam.addColorStop(.65,'#e78932e0');beam.addColorStop(.84,'#9f3fd670');beam.addColorStop(1,'#9829dc00');
  c.save();c.globalAlpha=charge?charge*.65:final*strike*(quiet?.65:.96);c.fillStyle=beam;
  // The end cap descends onto the painted staff tip and kicks the floor out from there.
  const toe=charge?floor:mix(-h*.10,floor,strike);
  c.fillRect(x-width,0,width*2,Math.max(0,toe));
  if(final&&toe>0){
    for(const distance of [.023,.052,.26,.29]){
      const y=toe-h*distance;if(y<0)continue;
      c.fillStyle='#774321';c.fillRect(x-width*.53,y,width*1.06,h*.013);
      c.fillStyle='#ffe09d';c.fillRect(x-width*.50,y,width,h*.0045);
    }
    const rebound=span(ms,2430,2660);
    for(const side of [-1,1]){
      const r=h*(.12+.52*rebound);
      c.fillStyle='#ffce73';c.beginPath();c.moveTo(x+side*width*.32,floor);
      c.quadraticCurveTo(x+side*r*.49,floor+h*.018,x+side*r,floor-h*(.019+.06*rebound));
      c.quadraticCurveTo(x+side*r*.53,floor+h*.039,x+side*width*.32,floor);c.fill();
    }
  }
  if(final&&!quiet&&!short){
    for(let j=0;j<6;j++){
      c.strokeStyle=j%2?'#f5b46e':'#e4a5ff';c.lineWidth=Math.max(1,h*.006);
      c.beginPath();c.moveTo(x,floor);
      for(let k=1;k<=7;k++){
        const progress=k/7,offset=(j-2.5)*h*.095*progress+Math.sin(k*13+j*7+ms*.008)*width*.22;
        c.lineTo(x+offset,floor-h*progress*(.27+.07*(j%3)));
      }
      c.stroke();
    }
  }
  c.restore();
}
function jadeCrescent(c,m,ms,w,h,p,tip){
  const u=span(ms,2100,2340),env=envelope(ms,2100,2300,2480,2720);
  if(!env)return;
  // Guan has crossed the defender and cuts back toward his original side.
  const quiet=reducedMotion.matches,short=m.warp.freezeMs===COMBAT_TIMING.compact.superFreeze;
  const headX=mix(p.x,tip[0],quiet?.55:u);
  const dragonH=Math.min(h*(short?.68:.84),w*.63);
  climaxSpirit(c,'guanyu',headX-dragonH*.33,h*.47,dragonH,-1,env*(quiet?.62:.92));
  const spread=Math.min(w*.46,h*1.12)*(quiet?.72:mix(.22,1,u));
  c.save();c.translate(tip[0],tip[1]);c.globalAlpha=env*(short?.68:.96);
  // Two bevels grow from the registered blade point; the long bevel opens in the cutting direction.
  for(const side of [-1,1]){
    const reach=spread*(side<0?1:.44),rise=h*(side<0?.27:.11);
    const wash=c.createLinearGradient(0,0,side*reach,-rise);
    wash.addColorStop(0,'#f0ffe7');wash.addColorStop(.30,'#95ffd3');
    wash.addColorStop(.68,'#46bb96');wash.addColorStop(1,'#266d5f33');
    c.fillStyle=wash;c.beginPath();c.moveTo(0,0);
    c.quadraticCurveTo(side*reach*.56,h*.055,side*reach,-rise);
    c.quadraticCurveTo(side*reach*.55,-rise*.13,0,-h*.016);c.closePath();c.fill();
    c.lineWidth=Math.max(.85,h*.005);c.strokeStyle='#dcffe5';c.beginPath();c.moveTo(0,0);
    c.quadraticCurveTo(side*reach*.56,h*.055,side*reach,-rise);c.stroke();
  }
  if(!quiet&&!short)for(let i=0;i<16;i++){
    const f=(i+.5)/16,x=(f*2-1)*spread,y=h*(.09-.76*(f-.5)**2)-h*.14*Math.sin(i*2.3+u);
    c.fillStyle=i%3?'#75dcb1':'#fff1a4';c.beginPath();c.moveTo(x-6,y+4);c.quadraticCurveTo(x-2,y-5,x+7,y-4);c.quadraticCurveTo(x+3,y+3,x-6,y+4);c.fill();
  }
  c.restore();
}
function drawCut(c,m,ms,w,h){
  const id=HERO[m.side].id,monkey=id==='wukong',cut=DUEL_CUTS[id];
  const poseAt=at=>{
    const t=at/m.baseDuration;
    return twinPose(id,superPoseTime(m,t)*m.baseDuration,w,h,superWindup(m,t)*(monkey?.092:-.16));
  };
  const p=poseAt(ms);
  const mirror=x=>m.side?w-x:x;
  const blend=span(ms,0,165)*(1-span(ms,2870,3184));
  if(!m.goalStage||m.goalStage[0]!==w||m.goalStage[1]!==h){
    m.goalStage=[w,h];m.twinGoals=ultimateScores[id].times.map(at=>twinPose(id,at,w,h).tip);
    m.goals=m.twinGoals.map(([x,y])=>({x:mirror(x),y}));
  }
  const goals=m.twinGoals;
  m.cameraActor={x:mirror(mix(p.head[0],p.grip[0],.4)),y:mix(p.head[1],p.grip[1],.5)};
  for(const d of [9,22,38])cutPage(id,cut.frames[Math.min(190,p.idx+d)][0]);
  m.cutFrame=p.idx;
  c.save();if(m.side){c.translate(w,0);c.scale(-1,1)}
  twinBackdrop(c,id,ms,w,h);
  superKOBackdrop(c,m,w,h);
  if(monkey){staffClones(c,ms,w,h);quake(c,ms,goals[3][0],h*.907,w,h);heavenStaff(c,m,ms,w,h,p,goals[3])}
  else{azureDragon(c,ms,w,h);ironSparks(c,ms,w,h);jadeCrescent(c,m,ms,w,h,p,goals.at(-1))}
  const fade=monkey?1-span(ms,110,228)*(1-span(ms,435,588))*.75:1;
  c.save();c.globalAlpha=fade;twinDefender(c,m,id,ms,w,h,goals,blend);c.restore();
  const trail=monkey?Math.max(envelope(ms,480,580,1485,1540),envelope(ms,1940,2080,2490,2540)):
    Math.max(envelope(ms,650,810,1260,1420),envelope(ms,1780,1990,2430,2500));
  edgeRibbon(c,id,ms,w,h,monkey?107:186,trail*(monkey?.68:.88),poseAt);
  // One painted afterimage marks a fast staff pass; the heavier blade leaves just its cutting edge.
  if(monkey&&!reducedMotion.matches&&m.warp.freezeMs!==COMBAT_TIMING.compact.superFreeze){
    const rushing=ultimateScores.wukong.times.slice(0,3).some(hit=>ms>=hit-48&&ms<hit+14);
    if(rushing){const previous=poseAt(ms-44);if(previous.face===p.face)cutActor(c,id,previous,.27)}
  }
  const disappear=monkey?Math.max(envelope(ms,895,942,971,1010),envelope(ms,1140,1198,1225,1260)):
    envelope(ms,1680,1738,1760,1830);
  const drawn=cutActor(c,id,p,blend*(1-disappear*.96));
  if(!drawn||blend<1){
    drawTile(c,id,0,0,mirror(homeX(m.side)),homeFeet(m.side),fighters[m.side].offsetHeight,1,0,drawn?1-blend:1);
  }
  twinHit(c,id,ms,goals,w,h);c.restore();
}

function monkeySound(phase){
  if(!sound)return;
  try{
    ctx=ctx||new (window.AudioContext||window.webkitAudioContext)();if(ctx.state==='suspended')ctx.resume();
    playMonkeyCue(ctx,phase,ctx.currentTime);
  }catch{}
}
function playMonkeyCue(audio,phase,t){
  const heavy=phase==='heavy',draw=phase==='draw';
  const len=draw?.29:heavy?.24:.085,o=audio.createOscillator(),g=audio.createGain();
  o.type=draw?'sine':heavy?'triangle':'sawtooth';
  o.frequency.setValueAtTime(draw?186:heavy?137:410,t);
  o.frequency.exponentialRampToValueAtTime(draw?610:heavy?39:100,t+len);
  g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(heavy?.17:.052,t+.009);
  g.gain.exponentialRampToValueAtTime(.0001,t+len);o.connect(g).connect(audio.destination);o.start(t);o.stop(t+len+.01);
}
