// Staging for the nine-ring staff and the twin sabers. All points are in stage coordinates.
(() => {
  const circle = Math.PI * 2, radians = Math.PI / 180;
  const reveal = (t, a, b) => ease((t-a)/(b-a));
  const windowAt = (t,a,b,c,d) => reveal(t,a,b)*(1-reveal(t,c,d));
  const xy = (x,y) => ({x,y});
  const screenX = (side,w,x) => side ? w-x : x;
  function floorShadow(c,x,y,r,alpha) {
    c.save(); c.translate(x,y); c.scale(1,.13);
    const g=c.createRadialGradient(0,0,0,0,0,r);
    g.addColorStop(0,'rgba(9,6,12,'+alpha+')');g.addColorStop(1,'rgba(9,6,12,0)');
    c.fillStyle=g;c.fillRect(-r,-r,r*2,r*2);c.restore();
  }
  // A multilayer gilded roundel. Each leaf has a filled almond, midrib and dot of lapis.
  let halo;
  function gildedHalo() {
    if(halo)return halo;
    halo=document.createElement('canvas');halo.width=halo.height=512;
    const p=halo.getContext('2d');p.translate(256,256);
    function circ(r,color,width){p.beginPath();p.arc(0,0,r,0,circle);p.strokeStyle=color;p.lineWidth=width;p.stroke()}
    function leaf(rad,tip,breadth,body){
      p.beginPath();p.moveTo(0,-rad);
      p.bezierCurveTo(-breadth,-rad-7,-breadth*.65,-tip+10,0,-tip);
      p.bezierCurveTo(breadth*.65,-tip+10,breadth,-rad-7,0,-rad);p.closePath();
      p.fillStyle=body;p.fill();p.strokeStyle='#f6c883';p.lineWidth=1.65;p.stroke();
      p.beginPath();p.moveTo(0,-rad);p.quadraticCurveTo(-2,-(rad+tip)*.5,0,-tip+4);p.stroke();
    }
    const wash=p.createRadialGradient(0,0,0,0,0,250);
    wash.addColorStop(0,'#d3a16c22');wash.addColorStop(.71,'#163a39aa');wash.addColorStop(1,'#152b2c00');
    p.fillStyle=wash;p.fillRect(-255,-255,510,510);
    for(const r of [61,69,122,127,172,178,210,218,239])circ(r,r===178?'#a2ccbb':'#e5b574',r===210?4:1.6);
    for(let j=0;j<24;j++){
      p.save();p.rotate(circle*j/24);leaf(179,207,9,j%2?'#a15f4a':'#39766e');
      p.fillStyle='#f4d697';p.beginPath();p.arc(0,-230,j%2?1.8:3,0,circle);p.fill();p.restore();
    }
    for(let j=0;j<12;j++){
      p.save();p.rotate(circle*j/12);leaf(128,172,23,'#3d7266');p.rotate(circle/24);leaf(70,121,22,'#974f42');p.restore();
    }
    for(let j=0;j<8;j++){p.save();p.rotate(circle*j/8);leaf(10,57,12,'#c08349');p.restore()}
    return halo;
  }
  function haloAt(c,x,y,rx,ry,angle,alpha) {
    if(alpha<=0)return;
    c.save();c.globalAlpha*=alpha;c.translate(x,y);c.scale(rx/250,ry/250);c.rotate(angle);
    c.drawImage(gildedHalo(),-256,-256);c.restore();
  }
  const petalSheets=new Map(),frescoCache=new Map();
  function cinemaPaint(id) {
    return typeof CINE_PAINT==='undefined'?null:CINE_PAINT[id];
  }
  function fresco(id) {
    const im=cinemaPaint(id);
    if(!im?.naturalWidth)return null;
    if(frescoCache.has(id))return frescoCache.get(id);
    const img=document.createElement('canvas');img.width=448;img.height=274;
    const ctx=img.getContext('2d'),monk=id==='tangseng';
    if(monk)ctx.drawImage(im,0,0,im.width*.251,im.height*.98,0,0,img.width,img.height);
    else ctx.drawImage(im,im.width*.80,0,im.width*.20,im.height*.35,0,0,img.width,img.height);
    ctx.globalCompositeOperation='destination-in';
    const edge=ctx.createLinearGradient(0,0,img.width,0);edge.addColorStop(0,'#000');edge.addColorStop(.47,'#000');edge.addColorStop(1,'#0000');
    ctx.fillStyle=edge;ctx.fillRect(0,0,img.width,img.height);
    const fade=ctx.createLinearGradient(0,0,0,img.height);fade.addColorStop(0,'#000');fade.addColorStop(.65,'#000');fade.addColorStop(1,'#0000');
    ctx.fillStyle=fade;ctx.fillRect(0,0,img.width,img.height);frescoCache.set(id,img);return img;
  }
  function leafPainting(variant) {
    const im=cinemaPaint('tangseng'),ready=!!im?.naturalWidth,key=variant+'-'+ready;
    if(petalSheets.has(key))return petalSheets.get(key);
    const img=document.createElement('canvas');img.width=144;img.height=256;
    const p=img.getContext('2d');p.translate(72,252);
    const curl=variant%3-1;
    const silhouette=new Path2D();
    silhouette.moveTo(0,0);silhouette.bezierCurveTo(-42,-26,-66,-108,-42,-166);
    silhouette.bezierCurveTo(-28,-197,-8,-219,5+curl*9,-250);
    silhouette.bezierCurveTo(3+curl*4,-197,51,-155,52,-103);
    silhouette.bezierCurveTo(52,-59,29,-17,0,0);silhouette.closePath();p.clip(silhouette);
    const wash=p.createLinearGradient(-40,-14,28,-225);
    wash.addColorStop(0,'#355951');wash.addColorStop(.22,'#86524b');wash.addColorStop(.55,variant%2?'#a65249':'#bd7162');wash.addColorStop(1,'#f9c59a');
    p.fillStyle=wash;p.fillRect(-72,-252,144,256);
    if(ready){
      // Dry mineral pigment and cracks come from the lotus at the bottom of the same mural.
      const sx=(variant%2?.147:.057)*im.width,sy=(variant%3===0?.56:.65)*im.height;
      p.globalAlpha=.69;p.globalCompositeOperation='soft-light';
      p.drawImage(im,sx,sy,im.width*.065,im.height*.32,-72,-252,144,256);
      p.globalCompositeOperation='source-over';p.globalAlpha=1;
    }
    p.beginPath();p.moveTo(0,0);p.bezierCurveTo(11,-68,-11,-183,5+curl*9,-250);
    p.bezierCurveTo(-8,-190,-36,-155,-31,-104);p.bezierCurveTo(-25,-112,-16,-64,0,0);
    p.fillStyle='#eeb19156';p.fill();
    p.lineCap='round';
    // Fine longitudinal silk and tapering mineral-gold veins follow the curl of the blade.
    for(let j=-10;j<=10;j++){
      const n=j/10;
      p.beginPath();p.moveTo(n*7,-9-Math.abs(j));
      p.bezierCurveTo(n*52,-72,n*65-8,-145,n*29+curl*6,-219+Math.abs(j)*1.1);
      p.strokeStyle=j%3===0?'#e8c089b8':'#713e3c75';p.lineWidth=j===0?2.3:.65;p.stroke();
    }
    for(let j=0;j<6;j++){
      p.beginPath();p.moveTo(-1,-36-j*23);p.bezierCurveTo(10,-46-j*23,21+j*.7,-63-j*22,27+j*.5,-84-j*19);
      p.strokeStyle='#f1c8958a';p.lineWidth=.8;p.stroke();
    }
    let seed=93+variant*147;
    function noise(){seed=(seed*1664525+1013904223)>>>0;return seed/4294967296}
    for(let i=0;i<510;i++){
      const px=noise()*142-71,py=-noise()*251;
      p.fillStyle=i%4?'#ede0c134':'#352d3252';p.fillRect(px,py,noise()*2+.25,noise()*.9+.25);
    }
    p.lineWidth=3.2;p.strokeStyle='#efca94';p.stroke(silhouette);
    petalSheets.set(key,img);return img;
  }
  function lotusPetal(c,x,y,length,width,angle,alpha,bright,variant=0) {
    if(alpha<=0)return;
    c.save();c.translate(x,y);c.rotate(angle);c.globalAlpha*=alpha;
    const art=leafPainting(variant+(bright?3:0));
    c.drawImage(art,-width*1.32,-length,width*2.64,length);c.restore();
  }
  function petals(c,front,t,vx,ground,size,dir) {
    const close=reveal(t,.40,.58),release=1-reveal(t,.80,.94);
    for(let j=0;j<11;j++){
      const az=(j+.35)*circle/11,depth=Math.sin(az),xdir=Math.cos(az);
      if((depth>0)!==front)continue;
      const u=reveal(t,.29+(j%4)*.021,.48+(j%3)*.017);
      if(!u||!release)continue;
      const spread=xdir*size*.205;
      const destX=vx+spread,destY=ground+depth*size*.05;
      const startX=vx+dir*size*(Math.cos(az+1.24)*.84-.15),startY=ground-size*(.42+.57*((j*7)%11)/10);
      const x=mix(startX,destX,u),y=mix(startY,destY,u)-Math.sin(Math.PI*u)*size*.18;
      const len=size*mix(.06,(front?.32:.66)+Math.abs(xdir)*.18,u);
      lotusPetal(c,x,y,len,size*mix(.021,.161+depth*.02,u),
        (1-u)*(j-5)*.54+xdir*mix(.94,.30,close),Math.min(1,u*4)*release*(front?.97:.95),front,j%3);
    }
  }
  // The wavefront is an expanding ellipse on the ground plane, centred on the ferrule.
  const chimes = monkChimeBeats;
  function soundFloor(c,t,rootX,vx,y,s,dir) {
    const gap=Math.abs(vx-rootX),dy=s*.032;
    for(let i=0;i<9;i++){
      const flight=.091+.015*(i%3),u=cap((t-chimes[i])/(flight+.032));
      if(!u||u===1)continue;
      const r=mix(s*.018,gap*(1+.032/flight),u),ry=s*(.013+.108*u);
      const a=Math.sin(Math.PI*Math.min(1,u*1.08))*(.70+.19*(i%3===0)),col=i%3===0?'#fff0bf':'#e1ae64';
      c.save();c.globalAlpha=a*.27;c.strokeStyle='#f4bd72';c.lineWidth=s*.021;
      c.beginPath();c.ellipse(rootX,y,r,ry,0,0,circle);c.stroke();
      c.globalAlpha=a;c.strokeStyle=col;c.lineWidth=s*(i%3===0?.009:.006);
      c.beginPath();c.ellipse(rootX,y,r,ry,0,0,circle);c.stroke();
      c.strokeStyle='#f3ca8a';c.lineWidth=s*.009;c.beginPath();
      c.ellipse(rootX,y,r,ry,0,dir===1?-.21:Math.PI-.21,dir===1?.21:Math.PI+.21);c.stroke();
      const x=rootX+dir*r;
      c.beginPath();c.moveTo(x,y-dy);c.lineTo(x+s*.012,y);c.lineTo(x,y+dy);c.lineTo(x-s*.012,y);c.closePath();
      c.fillStyle='#ffefc5';c.fill();c.restore();
    }
  }
  function goldSeal(c,t,goal,ground,w,h,dir,quiet,short) {
    const alpha=windowAt(t,.62,.694,.818,.90);
    if(!alpha)return;
    const impact=ultimateScores.tangseng.hits.at(-1);
    const descent=quiet?1:reveal(t,.677,impact);
    const x=goal.x,radius=Math.min(w*(short?.16:.21),h*.48),stamp=Math.min(radius*.59,h*.27);
    // The launched defender rises into the hit point. Hang the face of the seal above the inside shoulder.
    const stampX=x-dir*stamp*1.05,impactY=goal.y-h*.055;
    const startY=Math.min(impactY,h*.21),base=mix(startY,impactY,descent);
    c.save();c.globalAlpha*=alpha*(quiet?.68:1);
    // A fan of gilt brocade opens downward. Its central ray connects the seal to the scored point.
    const light=c.createLinearGradient(x-radius,0,x+radius,0);
    light.addColorStop(0,'#eabe5b00');light.addColorStop(.15,'#f7cc7560');
    light.addColorStop(.38,'#f4d39338');light.addColorStop(.5,'#fff1b4ad');
    light.addColorStop(.62,'#f4d39338');light.addColorStop(.85,'#f7cc7560');light.addColorStop(1,'#eabe5b00');
    const end=mix(mix(startY,goal.y,descent),ground,reveal(t,impact,.775));
    c.fillStyle=light;c.beginPath();c.moveTo(x-radius*.68,0);c.lineTo(x+radius*.68,0);
    c.lineTo(x+radius,end);c.lineTo(x-radius,end);c.closePath();c.fill();
    const ribs=short||quiet?2:4;
    for(let i=-ribs;i<=ribs;i++){
      const u=i/ribs;
      c.beginPath();c.moveTo(x+u*radius*.68,0);c.lineTo(x+u*radius,end);
      c.strokeStyle=i%2?'#f6c46e68':'#fff1ba9c';c.lineWidth=Math.max(.7,h*.004);c.stroke();
    }
    c.strokeStyle='#ffe8a8';c.lineWidth=Math.max(1,h*.006);
    c.beginPath();c.moveTo(stampX,base-stamp*.21);c.quadraticCurveTo(stampX,base,x,end);c.stroke();
    // The impression remains on the floor when the travelling face lifts away.
    if(t>=impact){
      const press=quiet?1:reveal(t,impact,impact+.04),r=stamp*(.42+.64*press);
      c.save();c.translate(x,ground);c.scale(1,.24);c.rotate(Math.PI/4);
      c.fillStyle='#884b3366';c.fillRect(-r,-r,2*r,2*r);
      c.strokeStyle='#ffe897';c.lineWidth=stamp*.055;c.strokeRect(-r,-r,2*r,2*r);
      c.lineWidth=stamp*.023;c.strokeRect(-r*.82,-r*.82,r*1.64,r*1.64);c.restore();
    }
    c.translate(stampX,base-stamp*.52);c.rotate(-Math.PI*.25);
    const r=stamp*.365,metal=c.createLinearGradient(-r,-r,r,r);
    metal.addColorStop(0,'#ffe4a6');metal.addColorStop(.16,'#997742');metal.addColorStop(.24,'#385647');
    metal.addColorStop(.67,'#1f413b');metal.addColorStop(1,'#87703d');
    c.fillStyle='#69472b';c.fillRect(-r-stamp*.045,-r+stamp*.045,2*r,2*r);
    c.fillStyle=metal;c.fillRect(-r,-r,2*r,2*r);
    c.strokeStyle='#ffdc88';c.lineWidth=stamp*.034;c.strokeRect(-r,-r,2*r,2*r);
    c.lineWidth=stamp*.011;c.strokeRect(-r*.84,-r*.84,r*1.68,r*1.68);
    c.rotate(Math.PI*.25);c.fillStyle='#ffeab3';c.textAlign='center';c.textBaseline='middle';
    c.font='bold '+Math.round(stamp*.48)+'px serif';c.fillText('鎮',0,stamp*.03);
    c.restore();
  }
  function sealCurtain(c,t,x,floor,s){
    const f=windowAt(t,.712,.742,.80,.89);
    if(!f)return;
    c.save();c.globalAlpha=f;
    const r=s*.34,top=floor-s*.87;
    for(const side of [-1,1]){
      const g=c.createLinearGradient(x+side*r*.74,0,x+side*r*1.12,0);
      g.addColorStop(0,'#ebbf6d00');g.addColorStop(.46,'#f9d1797a');g.addColorStop(.53,'#fff8c4a6');g.addColorStop(1,'#f3c56f00');
      c.fillStyle=g;c.beginPath();c.moveTo(x+side*r*.47,top+s*.045);
      c.lineTo(x+side*r*1.14,floor);c.lineTo(x+side*r*.66,floor);c.closePath();c.fill();
      for(let j=0;j<5;j++){
        const v=(j/5+t*.96)%1,xx=x+side*r*(.67+.25*v),yy=top+s*(.08+.77*v);
        c.strokeStyle='#ffe0a0';c.lineWidth=Math.max(.7,s*.006);c.beginPath();
        c.moveTo(xx,yy-s*.021);c.lineTo(xx+s*.012,yy);c.lineTo(xx,yy+s*.021);c.lineTo(xx-s*.012,yy);c.closePath();c.stroke();
      }
    }
    c.restore();
  }
  function plantedMonk(c,m,t,x,ground,s,dir) {
    const rig=m.rig;
    if(!rig?.ready){drawTile(c,'tangseng',0,0,x,ground,s,dir);return x-dir*s*.13}
    const scale=s/rig.height,anchor=rig.width*rig.anchor,w=rig.weapons[0];
    const planted=rig.height-w.y-w.buttY+w.gripY;
    const full=!reducedMotion.matches&&m.warp.freezeMs!==COMBAT_TIMING.compact.superFreeze;
    // A lifted staff, a clean pause, then a single plant on the first bell.
    const lift=full?sample([[0,0],[.09,-40],[.133,-74],[.158,-74],[.176,planted],[1,planted]],t):
      sample([[0,0],[.122,-45],[.155,-55],[.176,planted],[1,planted]],t);
    const angle=full?sample([[0,-.07],[.095,-.24],[.15,-.24],[.176,0],[1,0]],t):
      sample([[0,-.07],[.15,-.12],[.176,0],[1,0]],t);
    c.save();c.translate(x,ground);c.scale(dir*scale,scale);c.translate(-anchor,-rig.height);
    if(full){
      // Pivot around the staff's planted end: the whole painted grip and forearm travel together.
      const final=ultimateScores.tangseng.hits.at(-1);
      const gather=windowAt(t,.58,.655,.710,final);
      const bow=windowAt(t,.710,final,final+.044,.866);
      const pivot=w.x+w.buttX-w.gripX;
      c.translate(pivot,rig.height);c.rotate(-.075*gather+.085*bow);
      c.scale(1,1+.032*gather-.048*bow);c.translate(-pivot,-rig.height);
    }
    c.drawImage(rig.body,0,0,rig.width,rig.height);
    c.save();c.translate(w.x,w.y+lift);c.rotate(angle);c.drawImage(w.image,-w.gripX,-w.gripY);c.restore();
    if(rig.hand)c.drawImage(rig.hand,0,0,rig.width,rig.height);
    c.restore();return x+dir*(w.x-anchor+w.buttX-w.gripX)*scale;
  }
  HERO_SUPERS.tangseng=function(c,m,t,w,h) {
    const dir=m.side?-1:1,foe=1-m.side;
    const ground=h*.87, size=Math.min(h*.70,w*.39),gx=homeX(m.side),vx=homeX(foe);
    const stageOn=windowAt(t,0,.085,.91,1),actor=fighters[m.side],target=fighters[foe];
    const feet=mix(actor.offsetTop+actor.offsetHeight,ground,stageOn),s=mix(actor.offsetHeight,size,stageOn);
    const foeFeet=mix(target.offsetTop+target.offsetHeight,ground,stageOn),vs=mix(target.offsetHeight,size*.90,stageOn);
    const quiet=reducedMotion.matches,short=m.warp.freezeMs===COMBAT_TIMING.compact.superFreeze;
    const hover=windowAt(t,.48,.65,.79,.92),castFeet=feet-s*hover*(quiet?.022:short?.07:.14);
    const castSize=s*(1-hover*(quiet?.012:short?.034:w<520?.13:.08));
    const castX=gx+(w<520?dir*w*.035*hover:0);
    m.cameraActor=xy(castX,castFeet-castSize*.62);
    const lift=size*(quiet?.04:.24)*windowAt(t,.493,.58,.70,.744),vfeet=foeFeet-lift;
    m.goals=[xy(vx,foeFeet-vs*.06),xy(vx,vfeet-vs*.33),xy(vx,vfeet-vs*.62)];
    c.save();
    const wash=c.createLinearGradient(0,0,0,h);
    wash.addColorStop(0,'#162d2c');wash.addColorStop(.61,'#173c39');wash.addColorStop(.88,'#27382f');wash.addColorStop(1,'#5c4031');
    c.globalAlpha=.75*stageOn;c.fillStyle=wash;c.fillRect(0,0,w,h);c.globalAlpha=1;
    const mural=fresco('tangseng');
    if(mural){
      const panelW=Math.min(w*.34,h*.94),panelH=panelW*.64,drift=h*.018*Math.sin(t*Math.PI);
      for(let side=0;side<2;side++){
        c.save();if(side){c.translate(w,0);c.scale(-1,1)}c.globalAlpha=stageOn*.6;
        c.drawImage(mural,-panelW*.09,drift,panelW,panelH);c.restore();
      }
    }
    superKOBackdrop(c,m,w,h);
    const casting=windowAt(t,.025,.19,.84,.96),rx=Math.min(h*.39,w*.18);
    haloAt(c,castX,castFeet-castSize*.72,rx,rx,.15+t*.22,casting*.83);
    const lotus=windowAt(t,.62,.687,.81,.90);
    if(lotus){
      const lotusH=Math.min(h*(short||quiet?.56:.75),w*.48);
      // The wheel blooms behind the monk's blessing hand, leaving clear space above the target for the seal.
      climaxSpirit(c,'tangseng',castX+dir*lotusH*.42,castFeet-s*.57,lotusH,dir,lotus*(quiet?.76:.94));
    }
    haloAt(c,vx,ground,size*.57,size*.108,-t*.39,windowAt(t,.21,.39,.82,.95));
    const staffX=castX-dir*castSize*.117;
    if(hover>0){
      c.save();c.globalAlpha=hover*.8;c.strokeStyle='#f4d798';c.lineWidth=Math.max(1,s*.006);
      c.beginPath();c.moveTo(staffX,castFeet);c.lineTo(staffX,ground);c.stroke();c.restore();
    }
    haloAt(c,staffX,ground,s*.32,s*.071,t*.32,casting);
    soundFloor(c,t,staffX,vx,ground,s,dir);
    floorShadow(c,gx,feet,size*.40,.64);floorShadow(c,vx,foeFeet,vs*.35,.62);
    goldSeal(c,t,m.goals.at(-1),foeFeet,w,h,dir,quiet,short);
    petals(c,false,t,vx,foeFeet,size,dir);
    directedHurt(c,m,vx,vfeet,foeFeet,vs,foe?-1:1,ink=>paintGuard(ink,foe,vx,vfeet,vs,duelRecoil(m,t*m.baseDuration),1));
    sealCurtain(c,t,vx,foeFeet,size);
    // The front row parts as the seal falls, revealing the guard's landing at its base.
    c.save();c.globalAlpha*=1-.90*reveal(t,.70,.744);
    petals(c,true,t,vx,foeFeet,size,dir);c.restore();
    const portrait=windowAt(t,.025,.085,.925,.99);
    if(portrait<1)paintGuard(c,m.side,gx,feet,s,0,1-portrait);
    if(portrait){c.save();c.globalAlpha=portrait;plantedMonk(c,m,t,castX,castFeet,castSize,dir);c.restore()}
    const after=windowAt(t,.732,.755,.80,.9);
    if(after){
      for(let j=0;j<12;j++){
        const a=j*circle/12,travel=reveal(t,.737,.89),r=size*(.13+.39*travel);
        lotusPetal(c,vx+Math.cos(a)*r,foeFeet-size*.34+Math.sin(a)*r*.65,size*.055,size*.017,a+travel*.81,after*.9,true);
      }
    }
    c.restore();
  };
  // Distal tips registered by hand against both painted blades in each of the 32 source cels.
  // Numbers are in a 278×180 inspection tile. The origin for rendering is its bottom centre.
  const wuEdges=[
    [138,136,194,129],[139,138,205,135],[125,142,227,151],[126,145,230,154],
    [126,155,228,156],[121,174,201,175],[114,174,194,174],[125,171,190,173],
    [252,175,264,177],[257,176,268,177],[245,175,257,174],[164,175,241,170],
    [152,175,230,166],[153,165,222,159],[139,146,197,143],[138,136,194,129],
    [138,136,194,129],[148,139,206,131],[177,8,137,15],[187,5,144,14],
    [180,16,138,19],[171,31,126,33],[161,41,118,41],[139,39,99,45],
    [176,151,108,153],[166,155,102,157],[182,160,120,168],[216,171,192,169],
    [220,171,188,175],[216,167,190,174],[202,146,141,151],[138,136,194,129]
  ];
  function bladePoint(cell,i,actor) {
    const p=wuEdges[cell],dx=(p[i*2]-139)/180,dy=(p[i*2+1]-180)/180;
    const sn=Math.sin(actor.tilt),cs=Math.cos(actor.tilt);
    return xy(actor.x+actor.dir*actor.s*(dx*cs-dy*sn),actor.y+actor.s*(dx*sn+dy*cs));
  }
  const wuCels=[[0,0],[.06,4],[.13,6],[.195,7],[.226,9],[.251,10],[.277,11],[.32,12],
    [.373,7],[.387,9],[.411,10],[.456,12],[.513,6],[.525,8],[.548,10],
    [.571,16],[.603,19],[.654,22],[.694,23],[.730,25],[.758,25],[.795,28],[.84,29],[.91,31],[1,31]];
  function wuState(t,scene,coil=0) {
    const {side,w,h,dir,scale,s,ground,enemy,home}=scene;
    const travel=sample([[0,(home-enemy)/(dir*s)],[.11,-.94],[.165,-.79],[.226,-.55],[.254,-.05],
      [.297,.53],[.336,.67],[.387,.51],[.452,.66],[.524,.49],[.568,.70],
      [.627,.35],[.684,.10],[.733,.15],[.763,.10],[.83,-.46],[.90,-.65],[1,(home-enemy)/(dir*s)]],t);
    const z=sample([[0,0],[.18,0],[.25,-.015],[.31,.025],[.53,0],[.568,.02],[.636,.24],[.684,.29],[.733,.19],[.757,.17],[.803,0],[1,0]],t);
    const cell=Math.round(sample(wuCels,t)),turn=t<.298||t>.834?dir:-dir;
    const a=sample([[0,0],[.1,-3],[.22,-15],[.25,-14],[.33,-8],[.387,-23],[.45,-6],[.524,-32],[.58,-3],[.65,-11],[.694,-14],[.733,15],[.76,15],[.81,4],[.90,0]],t)*radians-coil*.155;
    const x=enemy+dir*travel*s;
    const y=ground-z*s+coil*s*.023;
    const idx=cell,kind=cell>=16?2:1,pose=(cell%16)/15;
    // Use the same margin fit as drawTile before calculating trails and hit points.
    const [l,top,r,b]=duelTileBounds.wusong[1][idx],sn=Math.sin(a),cs=Math.cos(a);
    const corners=[[l,top],[r,top],[r,b],[l,b]];
    const xs=corners.map(([xx,yy])=>turn*scale*(xx*cs-yy*sn)),ys=corners.map(([xx,yy])=>scale*(xx*sn+yy*cs));
    return {x:Math.max(.024*w-Math.min(...xs),Math.min(x,.976*w-Math.max(...xs))),
      y:Math.max(.045*h-Math.min(...ys),Math.min(y,.977*h-Math.max(...ys))),s:scale,tilt:a,dir:turn,cell,kind,pose};
  }
  function wuPaint(c,state,alpha) {
    drawTile(c,'wusong',state.kind,state.pose,state.x,state.y,state.s,state.dir,state.tilt,alpha);
  }
  function wuRibbon(c,samples,blade,color,width,alpha) {
    c.save();c.lineCap='round';c.lineJoin='round';c.strokeStyle=color;
    for(let i=1;i<samples.length;i++){
      const a=bladePoint(samples[i-1].cell,blade,samples[i-1]),b=bladePoint(samples[i].cell,blade,samples[i]);
      c.globalAlpha=alpha*i/samples.length;c.lineWidth=Math.max(.5,width*i/samples.length);
      c.beginPath();c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);c.stroke();
    }
    c.restore();
  }
  // Groves and dry-brush ground strokes give the ambush a separate graphic space from the shrine.
  let ricePaper;
  function paperFibers(){
    if(ricePaper)return ricePaper;
    ricePaper=document.createElement('canvas');ricePaper.width=396;ricePaper.height=176;
    const p=ricePaper.getContext('2d');let seed=49875;
    function step(){seed=(1664525*seed+1013904223)>>>0;return seed/4294967296}
    for(let i=0;i<9500;i++){
      const x=step()*396,y=step()*176,light=i%4;
      p.fillStyle=light?'#a78c5e15':'#fff7dc88';p.fillRect(x,y,step()*2+.3,step()*.8+.3);
      if(i%19)continue;
      p.strokeStyle='#a6885026';p.lineWidth=.6;p.beginPath();p.moveTo(x,y);
      p.quadraticCurveTo(x+step()*3,y-step()*2,x+step()*9,y+step()*1.9);p.stroke();
    }
    return ricePaper;
  }
  function printHills(c,w,h) {
    for(let j=0;j<3;j++){
      c.beginPath();c.moveTo(0,h);
      for(let i=0;i<=80;i++){
        const k=i/80,height=.57+j*.12+.077*Math.sin(k*16+j*1.63)+.040*Math.sin(k*39+j*3)+.014*Math.sin(k*144+j);
        c.lineTo(k*w,h*height);
      }
      c.lineTo(w,h);c.closePath();c.fillStyle=['#ad957033','#ae967638','#d6bf9345'][j];c.fill();
    }
    c.save();c.fillStyle=c.createPattern(paperFibers(),'repeat');c.fillRect(0,0,w,h);c.restore();
  }
  function inkGrove(c,w,h,t,alpha,reverse) {
    if(alpha<=0)return;
    c.save();c.globalAlpha=alpha;
    const bg=c.createLinearGradient(0,0,w,h);
    bg.addColorStop(0,reverse?'#e5d6b7':'#121621');bg.addColorStop(.51,reverse?'#fff2cf':'#363733');bg.addColorStop(1,reverse?'#d4bb93':'#4d302b');
    c.fillStyle=bg;c.fillRect(0,0,w,h);
    if(reverse)printHills(c,w,h);
    const ink=fresco('wusong');
    if(ink&&!reverse){
      const pw=Math.min(w*.36,h*1.22);
      for(let side=0;side<2;side++){
        c.save();if(side){c.translate(w,0);c.scale(-1,1)}
        c.globalAlpha*=.46;c.drawImage(ink,-pw*.09,-h*.03,pw,h*(.76+.03*Math.sin(t*4)));c.restore();
      }
    }
    for(const side of [0,1]){
      c.save();if(side){c.translate(w,0);c.scale(-1,1)}
      c.fillStyle=reverse?'#443e3f':'#141c20';
      for(let i=0;i<5;i++){
        const x=w*(.024+i*.047)+Math.sin(i*7.75+t*.8)*h*.015,r=h*(.006+.002*(i%3));
        const lean=h*(i%2?.13:-.07);
        for(let j=-1;j<6;j++){
          const y=h*(j*.19+(i%3)*.035),bx=x+lean*y/h,end=bx+lean*.19;
          c.beginPath();c.moveTo(bx-r,y);c.lineTo(bx+r,y);c.lineTo(end+r*.68,y+h*.185);c.lineTo(end-r*.74,y+h*.185);c.closePath();c.fill();
          c.strokeStyle=reverse?'#837567':'#51524b';c.lineWidth=Math.max(.6,r*.30);
          c.beginPath();c.moveTo(bx+r*.32,y+h*.012);c.lineTo(end+r*.28,y+h*.17);c.stroke();
          if((j+i)%2)continue;
          const direction=(j+3*i)%3===0?-1:1;
          const dx=h*(.09+.044*Math.sin(i*1.9+j)),dy=h*(.04+.023*Math.cos(i+j));
          c.strokeStyle=c.fillStyle;c.lineWidth=Math.max(.8,r*.49);c.beginPath();c.moveTo(bx,y);
          c.quadraticCurveTo(bx+direction*dx*.36,y-dy,bx+direction*dx,y-dy*1.3);c.stroke();
          for(let k=0;k<7;k++){
            const f=k/7,baseX=bx+direction*dx*f,baseY=y-dy*f*(1.6-.30*f);
            const lx=direction*h*(.040+.035*((k*5+i*2)%7)/7),ly=h*(k%2?-.055:.035)*(1.18-.40*f);
            c.beginPath();c.moveTo(baseX,baseY);c.quadraticCurveTo(baseX+lx*.54,baseY+ly*.14-h*.016,baseX+lx,baseY+ly);
            c.quadraticCurveTo(baseX+lx*.32,baseY+ly*.48+h*.005,baseX,baseY);c.fill();
          }
        }
      }
      c.restore();
    }
    c.strokeStyle=reverse?'#887a66':'#987153';c.lineWidth=1;
    for(let i=0;i<22;i++){
      const u=(i*.61803)%1,x=w*u,y=h*(.82+(i*37%19)*.009);
      c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+w*.037,y-h*.007,x+w*(.06+(i%4)*.014),y-h*.002);c.stroke();
    }
    c.restore();
  }
  function saberInk(c,t,actor,center,s,dir,negative) {
    const u=reveal(t,.690,.736),fade=windowAt(t,.685,.724,.768,.835);
    if(!fade)return;
    c.save();c.globalAlpha=fade;
    for(let i=0;i<2;i++){
      const tip=bladePoint(actor.cell,i,actor),sign=i?-1:1;
      // Each broad brush stroke ends at the metal. Their control points cross the defender's guard.
      const a=xy(center.x+dir*sign*s*.49,center.y-s*.49);
      const end=xy(mix(a.x,tip.x,u),mix(a.y,tip.y,u));
      const b=xy(mix(a.x,end.x,.52)-dir*sign*s*.14,mix(a.y,end.y,.51)-s*.09);
      const points=[];
      for(let k=0;k<=22;k++){
        const f=k/22,g=1-f;
        const x=g*g*a.x+2*g*f*b.x+f*f*end.x,y=g*g*a.y+2*g*f*b.y+f*f*end.y;
        const dx=2*(g*(b.x-a.x)+f*(end.x-b.x)),dy=2*(g*(b.y-a.y)+f*(end.y-b.y));
        const dist=Math.hypot(dx,dy)||1,thick=s*(.009+.036*Math.sin(f*Math.PI)**.7)*(1-f*.65);
        points.push({x,y,nx:-dy/dist,ny:dx/dist,thick});
      }
      function brush(edge0,edge1,col) {
        c.fillStyle=col;c.beginPath();
        for(const [pass,edge] of [[0,edge0],[1,edge1]]){
          for(let k=0;k<points.length;k++){
            const q=points[pass?points.length-1-k:k];
            const t=q.thick*edge*(.88+.12*Math.sin(k*5.7+i*1.5));
            const x=q.x+q.nx*t,y=q.y+q.ny*t;
            if(!pass&&!k)c.moveTo(x,y);else c.lineTo(x,y);
          }
        }
        c.closePath();c.fill();
      }
      brush(-.48,.78,negative?(i?'#842f27':'#242529'):(i?'#cd784b':'#afa69c'));
      brush(-1.1,-.9,negative?'#5d3c37':'#e9b68c');brush(.93,1.06,negative?'#5d3c37':'#f9dbaf');
      brush(.12,.24,negative?'#e7b99a':'#fff6cd');
    }
    c.restore();
  }
  function tigerStrike(c,t,m,state,ground,w,h,quiet,short) {
    const alpha=windowAt(t,.58,.667,.79,.88);
    if(!alpha)return;
    const hit=ultimateScores.wusong.hits.at(-1),goal=m.goals.at(-1),facing=m.side?1:-1;
    const leap=quiet?1:reveal(t,.585,hit),pass=quiet?0:reveal(t,hit,.86);
    const height=Math.min(h*(short||quiet?.64:.86),w*.85)*(quiet?1:mix(.68,1,leap));
    // On the fourth strike Wu has already crossed his opponent and cuts back towards his starting side.
    // Its forepaws cross the guard during the wind-up. On contact its body clears both overlapping fighters.
    const reach=mix(-Math.min(height*.94,w*.31),Math.min(height*.63,w*.28),leap)+height*.07*pass;
    const margin=height*.40+(w<520?w*.075:0);
    const tx=Math.max(margin,Math.min(w-margin,goal.x+facing*reach));
    const ty=Math.max(height*.5,h*.50)-Math.sin(leap*Math.PI)*h*.047;
    climaxSpirit(c,'wusong',tx,ty,height,facing,alpha*(quiet?.78:.96),quiet?0:mix(-.09,.045,leap));
    const cut=windowAt(t,.687,hit,.766,.832);
    if(cut){
      c.save();c.globalAlpha*=cut;
      for(let i=0;i<2;i++){
        const sign=i?-1:1,tip=bladePoint(state.cell,i,state);
        const arm=Math.min(h*.65,w*.33),half=arm*(quiet?.71:mix(.20,1,reveal(t,i?.712:.68,hit)));
        c.save();c.translate(goal.x,goal.y);c.scale(facing,1);c.rotate(sign*(i?.43:.72));
        const fire=c.createLinearGradient(-half,0,half,0);
        fire.addColorStop(0,'#c4371b00');fire.addColorStop(.25,'#be3b1bf2');fire.addColorStop(.52,'#fff2a0');
        fire.addColorStop(.78,'#ff9733');fire.addColorStop(.91,'#e45920b8');fire.addColorStop(1,'#fb672500');
        const thick=half*(short||quiet?.043:i?.055:.062);
        c.fillStyle=fire;c.beginPath();c.moveTo(-half,0);
        c.quadraticCurveTo(-half*.74,-thick*.12,-half*.52,-thick*.93);
        c.lineTo(-half*.46,-thick*.48);c.lineTo(-half*.23,-thick*1.65);
        c.quadraticCurveTo(-half*.22,-thick*.5,0,-thick*.55);
        c.quadraticCurveTo(half*.49,-thick*.67,half,0);
        c.quadraticCurveTo(half*.21,thick,-half,0);c.fill();
        c.strokeStyle='#ffeabe';c.lineWidth=Math.max(.85,thick*.16);
        c.beginPath();c.moveTo(-half*.87,0);c.bezierCurveTo(-half*.47,-thick*.22,half*.14,thick*.21,half*.83,0);c.stroke();
        if(!short&&!quiet){
          for(const f of [-.66,-.38,.32,.61]){
            const p=half*f,flame=thick*(.81+.28*Math.cos(f*12));
            c.fillStyle=f<0?'#ef6c25ba':'#ffce66d9';
            c.beginPath();c.moveTo(p-thick*2,-thick*.12);
            c.bezierCurveTo(p-thick,-flame*.66,p-thick*1.74,-flame*1.18,p-thick*1.89,-flame*1.77);
            c.bezierCurveTo(p-thick*.35,-flame*.74,p+thick*.52,-flame*.8,p+thick,0);
            c.closePath();c.fill();
          }
        }
        c.restore();
        c.strokeStyle='#ffe6a1';c.lineWidth=Math.max(1,h*.006);
        c.beginPath();c.moveTo(tip.x,tip.y);c.quadraticCurveTo(mix(tip.x,goal.x,.5),goal.y+h*.026,goal.x,goal.y);c.stroke();
      }
      c.restore();
    }
    const burn=windowAt(t,hit,.765,.826,.88);
    if(burn){
      c.save();c.translate(goal.x,ground);c.scale(facing,.19);c.globalAlpha=burn*.87;
      for(const sign of [-1,1]){
        c.save();c.rotate(sign*.61);const r=Math.min(h*.34,w*.18);
        c.fillStyle='#301d19';c.beginPath();c.moveTo(-r,0);c.quadraticCurveTo(-r*.19,-r*.14,r,r*.012);
        c.quadraticCurveTo(r*.39,r*.09,-r,0);c.fill();
        c.strokeStyle='#e67f37';c.lineWidth=Math.max(1,h*.007);c.beginPath();c.moveTo(-r*.76,0);c.lineTo(r*.71,r*.014);c.stroke();c.restore();
      }
      c.restore();
    }
  }
  function bladeSparks(c,t,m,s,dir){
    for(let n=0;n<3;n++){
      const hit=ultimateScores.wusong.hits[n],p=(t-hit)/.084;
      if(p<0||p>=1)continue;
      const strike=m.goals[n],f=1-ease(p);
      c.save();c.translate(strike.x,strike.y);c.scale(n===0?dir:-dir,1);
      for(let j=0;j<9;j++){
        const a=(-.94+j*.23)+(n===2?-.54:.02),mag=s*(.105+.155*((j*13)%8)/8);
        const x=Math.cos(a)*mag,y=Math.sin(a)*mag;
        c.beginPath();c.moveTo(x*p,y*p+s*p*p*.025);
        c.lineTo(x*(p+.29*f),y*(p+.29*f)+s*p*p*.025);
        c.strokeStyle=j%3?'#d78e57':'#ffefd5';c.lineWidth=Math.max(.7,s*.009*f);c.globalAlpha=f;c.stroke();
      }
      c.restore();
    }
  }
  HERO_SUPERS.wusong=function(c,m,t,w,h) {
    const side=m.side,dir=side?-1:1,foe=1-side,actor=fighters[side],opponent=fighters[foe];
    const home=homeX(side),enemyHome=homeX(foe),on=windowAt(t,0,.125,.875,1);
    const front=screenX(side,w,w*.525),enemy=mix(enemyHome,front,on);
    const s=Math.min(h*.79,w*.43),scale=mix(actor.offsetHeight/.78,s,on);
    const ground=mix(actor.offsetTop+actor.offsetHeight,h*.875,on);
    const scene={side,w,h,dir,scale,s,ground,enemy,home};
    const quiet=reducedMotion.matches,short=m.warp.freezeMs===COMBAT_TIMING.compact.superFreeze;
    const negative=!quiet&&!short&&t>=.729&&t<.762;
    const beat=negative?.738:t;
    const poseAt=at=>wuState(superPoseTime(m,at),scene,superWindup(m,at));
    const state=poseAt(beat);
    m.cameraActor=xy(state.x+state.dir*state.s*.45*Math.sin(state.tilt),state.y-state.s*.45*Math.cos(state.tilt));
    const guardH=mix(opponent.offsetHeight,Math.min(h*.6,w*.35),on);
    const last=reveal(t,.74,.81),returnHome=1-reveal(t,.86,1);
    const victimX=enemy+dir*s*.13*last*returnHome,feet=ground;
    const chest=xy(victimX,feet-guardH*.52);
    // Record the actual leading blade at each scored beat from the same registered transforms.
    m.goals=ultimateScores.wusong.hits.map(v=>{
      const snap=wuState(v,scene);
      return bladePoint(snap.cell,0,snap);
    });
    c.save();
    inkGrove(c,w,h,t,(negative?1:.86)*on,negative);
    superKOBackdrop(c,m,w,h);
    floorShadow(c,victimX,feet,guardH*.31,.70);
    floorShadow(c,state.x,ground,s*.33,.63);
    tigerStrike(c,t,m,state,ground,w,h,quiet,short);
    const sw=windowAt(t,.17,.211,.25,.285)+windowAt(t,.347,.373,.407,.43)+windowAt(t,.482,.508,.536,.563)+windowAt(t,.681,.716,.758,.801);
    if(sw&&!quiet&&!short){
      const trace=[];
      for(let i=0;i<=10;i++){const u=beat-(10-i)*.0036;trace.push(poseAt(u))}
      for(let i=0;i<2;i++){wuRibbon(c,trace,i,negative?'#763c2f':'#c58257',s*.029,sw*.80);wuRibbon(c,trace,i,negative?'#302627':'#fff2ce',s*.007,sw)}
    }
    saberInk(c,beat,state,chest,s,dir,negative);
    const guardDir=t<.305||t>.846?(foe?-1:1):(foe?1:-1);
    if(negative)c.filter='grayscale(1) sepia(.74) brightness(1.28) contrast(.86)';
    const recoil=duelRecoil(m,beat*m.baseDuration);
    // The defender turns after the cross-through to follow the swordsman.
    directedHurt(c,m,victimX,feet,ground,guardH,guardDir,ink=>drawTile(ink,HERO[foe].id,0,0,victimX-guardDir*recoil*guardH*.06,feet-recoil*guardH*.032,guardH,guardDir,-recoil*.17,1));
    if(t>.19&&t<.287&&!reducedMotion.matches){
      const ghost=poseAt(Math.max(.18,t-.021));wuPaint(c,ghost,.14);
    }
    if(negative)c.filter='saturate(.44) sepia(.28) brightness(.94) contrast(1.1)';
    wuPaint(c,state,1);c.filter='none';
    if(!reducedMotion.matches)bladeSparks(c,t,m,s,dir);
    c.restore();
  };
})();
