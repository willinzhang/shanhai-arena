// Tianpeng levers his catch out of the sea. Wujing turns the entire river around the planted monk.
// Stage geometry and painted grips share the same coordinate system. The victim is always the live opponent.
(() => {
  const pi = Math.PI, turn = pi * 2;
  const phase = (t, a, b) => ease((t-a)/(b-a));
  const windowAt = (t,a,b,c,d) => phase(t,a,b)*(1-phase(t,c,d));
  const noise = i => {const f=Math.sin(i*12.9898+2.33)*43758.5453;return f-Math.floor(f)};
  const polar=(x,y,a) => [x*Math.cos(a)-y*Math.sin(a),x*Math.sin(a)+y*Math.cos(a)];
  function path(c, color, draw, width) {
    c.beginPath();draw(c);
    if(width){c.strokeStyle=color;c.lineWidth=width;c.stroke()}else{c.fillStyle=color;c.fill()}
  }
  function ellipse(c,x,y,rx,ry,color) {
    if(rx>0&&ry>0)path(c,color,p=>p.ellipse(x,y,rx,ry,0,0,turn));
  }
  function ground(c,x,span,opacity=1){
    c.save();c.globalAlpha*=opacity; const g=c.createRadialGradient(0,0,0,0,0,1);
    g.addColorStop(0,'rgba(0,5,11,.75)');g.addColorStop(1,'rgba(0,5,11,0)');
    c.translate(x,1);c.scale(span,span*.15);ellipse(c,0,0,1,1,g);c.restore();
  }
  function geometry(m,w,h,t){
    const side=m.side,dir=side?-1:1,base=h*.892,monk=HERO[side].id==='shaseng';
    const scale=Math.min(w/(monk?716:758),h/(monk?373:396));
    const envelope=windowAt(t,0,.155,.865,1);
    function home(i){const f=fighters[i];return {x:(homeX(i)-w/2)/(dir*scale),y:(f.offsetTop+f.offsetHeight-base)/scale,size:f.offsetHeight/scale}}
    return {dir,w,h,scale,base,envelope,att:home(side),foe:home(1-side),screen:(x,y)=>({x:w/2+dir*scale*x,y:base+y*scale})};
  }
  function backdrop(c,g,t,palette){
    if(g.envelope<=0)return;
    c.save();c.globalAlpha*=g.envelope;
    const grad=c.createLinearGradient(0,0,0,g.h);palette.forEach(([v,s])=>grad.addColorStop(v,s));
    c.fillStyle=grad;c.fillRect(0,0,g.w,g.h);c.restore();
  }
  function world(c,g){c.translate(g.w/2,g.base);c.scale(g.dir*g.scale,g.scale);c.lineCap='round';c.lineJoin='round'}
  function cameraChest(m,g,a){
    const [dx,dy]=polar(0,-a.size*.64*mix(1,a.squash,g.envelope),a.lean);
    m.cameraActor=g.screen(a.x+dx,a.y+dy);
  }
  function climaxDetail(m){
    if(reducedMotion.matches)return 0;
    return m.warp.freezeMs===COMBAT_TIMING.compact.superFreeze ? .45 : 1;
  }
  function sprite(c,id,pose,x,y,height,facing,tilt=0,alpha=1){
    const img=sourceSheets.get(id)?.[0];if(!img?.naturalWidth||alpha<=0)return;
    const i=Math.round(cap(pose)*24),sw=img.naturalWidth/5,sh=img.naturalHeight/5;
    c.save();c.globalAlpha*=alpha;c.translate(x,y);c.rotate(tilt);c.scale(facing,1);
    c.drawImage(img,i%5*sw,Math.floor(i/5)*sh,sw,sh,-height*sw/sh/2,-height,height*sw/sh,height);c.restore();
  }
  function held(c,m,a,amount){
    const rig=m.rig,id=HERO[m.side].id;
    if(!rig?.ready)amount=0;
    sprite(c,id,a.pose,a.x,a.y,a.size,1,a.lean,1-amount);
    if(amount<=0)return;
    const s=a.size/rig.height,weapon=rig.weapons[0];
    c.save();c.globalAlpha*=amount;c.translate(a.x,a.y);c.rotate(a.lean);c.scale(s,s*a.squash);
    c.translate(-rig.width*rig.anchor,-rig.height);c.drawImage(rig.body,0,0,rig.width,rig.height);
    c.save();c.translate(weapon.x,weapon.y);c.rotate(a.angle);c.scale(a.metal,a.metal);
    c.drawImage(weapon.image,-weapon.gripX,-weapon.gripY);c.restore();
    if(rig.hand)c.drawImage(rig.hand,0,0,rig.width,rig.height);c.restore();
  }
  function tip(m,a){
    const rig=m.rig,weapon=rig?.weapons[0];if(!weapon)return [a.x+a.size*.47,a.y-a.size*.2];
    const [wx,wy]=polar((weapon.tipX-weapon.gripX)*a.metal,(weapon.tipY-weapon.gripY)*a.metal,a.angle);
    const s=a.size/rig.height;
    const [x,y]=polar((wx+weapon.x-rig.width*rig.anchor)*s,(wy+weapon.y-rig.height)*s*a.squash,a.lean);
    return [a.x+x,a.y+y];
  }
  function rakePose(t,g){
    const v=g.envelope,S=keys=>sample(keys,t);
    return {x:mix(g.att.x,S([[0,-155],[.13,-157],[.19,-131],[.269,-44],[.282,-44],[.392,-105],[.454,-126],[.54,-133],[.64,-111],[.731,-48],[.753,-48],[.84,-89],[1,-155]]),v),
      y:mix(g.att.y,S([[0,0],[.39,0],[.51,-5],[.61,-12],[.731,0],[1,0]]),v),size:mix(g.att.size,231,v),
      lean:S([[0,0],[.18,-.11],[.269,.18],[.282,.18],[.38,-.10],[.454,-.22],[.523,-.18],[.64,-.10],[.731,.22],[.753,.22],[.87,.03],[1,0]]),
      squash:S([[0,1],[.18,.91],[.269,.72],[.282,.72],[.38,.78],[.454,1],[.61,1],[.731,.73],[.753,.73],[.87,.94],[1,1]]),
      angle:S([[0,6],[.12,-40],[.18,-37],[.269,50],[.282,50],[.355,53],[.39,35],[.454,-10],[.47,-10],[.56,-39],[.63,-56],[.731,56],[.753,56],[.85,43],[1,6]])*pi/180,metal:1.16+.22*windowAt(t,.16,.267,.34,.46),pose:windowAt(t,.14,.27,.8,1)*.51};
  }
  function rakeFoe(t,g,m){
    const v=g.envelope,S=k=>sample(k,t),size=mix(g.foe.size,175,v);
    const contact=ultimateScores.bajie.hits[0],release=.469;
    const catchTip=tip(m,rakePose(contact,{...g,envelope:1})),holdTip=tip(m,rakePose(Math.min(t,release),{...g,envelope:1}));
    const fixedTip=tip(m,rakePose(release,{...g,envelope:1}));
    const x0=catchTip[0]+7,y0=catchTip[1]+15;
    const landed=t>release;
    const x=landed?S([[release,fixedTip[0]+7],[.59,47],[.68,107],[.731,144],[.751,144],[.81,165],[.86,162],[1,158]]):t>=contact?holdTip[0]+7:x0;
    const y=landed?S([[release,fixedTip[1]+15],[.545,-174],[.60,-168],[.68,-121],[.731,0],[.81,-16],[.865,0],[.92,0],[1,0]]):t>=contact?holdTip[1]+15:mix(0,y0,phase(t,.25,contact));
    const frame={x:mix(g.foe.x,x,v),y:mix(g.foe.y,y,v),size,tilt:0,pose:windowAt(t,.267,.36,.84,.95)*.17};
    // Keep the flipped guard and his entire carried weapon in the camera aperture.
    return t<contact?fitVictim(frame,HERO[1-m.side].id,g):frame;
  }
  function fitVictim(b,id,g){
    const bb=duelTileBounds[id][0][Math.round(b.pose*24)];
    const pts=[[bb[0],bb[1]],[bb[2],bb[1]],[bb[0],bb[3]],[bb[2],bb[3]]].map(([x,y])=>polar(-x*b.size,y*b.size,b.tilt));
    const yy=pts.map(p=>p[1]),xx=pts.map(p=>p[0]),limit=g.w/g.scale*.492;
    b.y=Math.max((-g.base+g.h*.035)/g.scale-Math.min(...yy),Math.min(b.y,(g.h*.96-g.base)/g.scale-Math.max(...yy)));
    b.x=Math.max(-limit-Math.min(...xx),Math.min(b.x,limit-Math.max(...xx)));return b;
  }
  function waterPanel(id){return typeof CINE_PAINT==='undefined'?null:CINE_PAINT[id]}
  function paintWater(c,id,x,y,w,h,alpha,shift=0){
    const im=waterPanel(id);if(!im?.naturalWidth)return;
    const left=id==='bajie'?.747:.005,span=id==='bajie'?.243:.246;
    c.save();c.globalAlpha*=alpha;
    c.drawImage(im,(left+shift*.005)*im.naturalWidth,.02*im.naturalHeight,span*im.naturalWidth,im.naturalHeight*.96,x,y,w,h);c.restore();
  }
  // Paint an annular water surface once. Texture runs along each spiral streamline;
  // a mirrored repeat carries the original pigments continuously across the seam.
  let riverDisk=null,riverFall=null;
  function diskTexture(){
    if(riverDisk)return riverDisk;
    const im=waterPanel('shaseng');if(!im?.naturalWidth)return null;
    const n=380,src=document.createElement('canvas');src.width=src.height=240;
    const sc=src.getContext('2d');paintWater(sc,'shaseng',0,0,240,240,1);
    const ink=sc.getImageData(0,0,240,240).data;
    const out=document.createElement('canvas');out.width=out.height=n;const oc=out.getContext('2d'),outIm=oc.createImageData(n,n),d=outIm.data;
    const mirror=v=>1-Math.abs(((v%2)+2)%2-1);
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      const x=(i+.5)*2/n-1,y=(j+.5)*2/n-1,r=Math.hypot(x,y);if(r>=1)continue;
      const phi=Math.atan2(y,x),twist=phi+3.25*(1-r)+.17*Math.sin(phi*2+r*8);
      const u=mirror(twist/pi*2.0+r*.75+.21),v=mirror(r*2.28+.18*Math.sin(2*phi)+.23);
      const f=4*(Math.round(v*239)*240+Math.round(u*239)),j0=(j*n+i)*4;
      const light=(.18+.82*r**.64)*(.85+.15*Math.sin(phi+1.45));
      d[j0]=ink[f]*light;d[j0+1]=ink[f+1]*light+7;d[j0+2]=ink[f+2]*light+10;
      d[j0+3]=255*Math.min(1,(1-r)*n*.45);
    }
    oc.putImageData(outIm,0,0);riverDisk=out;
    // Unwrap a second patch around the falling curtain. Broad ribbons spiral around a
    // bending throat, in contrast to the nearly horizontal foam spirals seen from above.
    const fall=document.createElement('canvas');fall.width=340;fall.height=225;
    const fc=fall.getContext('2d'),fi=fc.createImageData(fall.width,fall.height),fd=fi.data;
    for(let y=0;y<225;y++)for(let x=0;x<340;x++){
      const z=y/224,dx=(x-169.5)/169.5,rad=(1-z)**.78*(1-.13*Math.sin(pi*z))+.035;
      const center=.14*Math.sin(pi*z*1.56)*Math.sin(z*pi),q=(dx-center)/rad;if(Math.abs(q)>=1)continue;
      const theta=Math.asin(q),u=mirror(theta/pi*1.63+z*1.8+.145*Math.sin(3*theta+z*8));
      const v=mirror(z*1.43+.37*Math.cos(theta+z*2.8)+.36),f=(Math.round(v*239)*240+Math.round(u*239))*4;
      const strand=(.5+.5*Math.cos(theta*5+z*14))**3,light=(.66+.29*Math.cos(theta)-.20*z+.27*strand);
      const k=(y*340+x)*4;fd[k]=ink[f]*light+4*strand;fd[k+1]=ink[f+1]*light+10*strand+7;fd[k+2]=ink[f+2]*light+10*strand+10;
      fd[k+3]=240*Math.min(1,(1-Math.abs(q))*24)*(.98-.33*z);
    }
    fc.putImageData(fi,0,0);riverFall=fall;return out;
  }
  function waterSlab(c,t,boost){
    const rise=windowAt(t,.285,.54,.748,.847);if(rise<.001)return;
    const crush=phase(t,.652,.748),riseHeight=(.12+1.01*rise)*(1-.72*crush),swell=phase(t,.285,.65);
    c.save();c.translate(-142+109*crush,7);c.scale((.57+.67*swell)*boost,riseHeight*boost);c.globalAlpha*=Math.min(1,rise*3);
    const body=new Path2D();body.moveTo(-140,9);body.bezierCurveTo(8,6,70,-34,101,-107);body.bezierCurveTo(129,-177,164,-238,233,-246);body.bezierCurveTo(272,-253,306,-224,297,-198);
    body.bezierCurveTo(271,-225,246,-211,259,-187);body.bezierCurveTo(239,-199,221,-179,223,-157);body.bezierCurveTo(203,-180,184,-151,188,-131);
    body.bezierCurveTo(177,-131,155,-112,164,-92);body.bezierCurveTo(186,-65,236,-28,294,-15);body.bezierCurveTo(331,-4,367,-8,403,7);body.closePath();
    const fill=c.createLinearGradient(0,0,65,-252);fill.addColorStop(0,'#0a253c');fill.addColorStop(.38,'#10536a');fill.addColorStop(.70,'#177280');fill.addColorStop(1,'#d7e7ce');
    c.fillStyle=fill;c.fill(body);
    c.save();c.clip(body);
    paintWater(c,'bajie',-107,-252,500,273,.94,Math.sin(t*7));
    // Narrow sweeps of the same engraving slide up the underside of the overturning lip.
    c.save();c.translate(197,-157);c.rotate(-.40);paintWater(c,'bajie',-50,-92,120,192,.23);c.restore();
    // The rake combs nine separately curved channels all the way through the heaving slab.
    for(let i=0;i<9;i++){
      const q=i/8,f=3*Math.sin(t*13+i*.32),start=-164+25*i;
      const draw=p=>{p.moveTo(start,13);p.bezierCurveTo(48+q*70,2,88+q*60,-51,108+q*70,-114+f);p.bezierCurveTo(154+q*31,-223+q*41,204+q*27,-255+q*50,307-q*16,-215+q*13)};
      path(c,'rgba(15,44,56,.72)',draw,4.2-i*.21);path(c,i%2?'rgba(157,204,195,.83)':'rgba(100,160,165,.78)',draw,1.5-i*.06);
    }
    for(let j=0;j<60;j++){
      const q=noise(13+j),x=-80+q*350,y=4-noise(j+88)*267;
      path(c,'rgba(181,224,209,.36)',p=>{p.moveTo(x,y);p.quadraticCurveTo(x+3,y-1,x+6+noise(j+38)*10,y-5-q*5)},.85);
    }
    c.restore();
    // Breaking lip with carved foam fingers, forked tips and falling foam beads.
    path(c,'rgba(207,223,203,.47)',p=>{p.moveTo(88,-75);p.bezierCurveTo(134,-212,168,-266,248,-248);p.bezierCurveTo(280,-247,307,-228,307,-204);p.bezierCurveTo(291,-224,284,-214,288,-199);p.bezierCurveTo(278,-213,263,-209,265,-194);p.bezierCurveTo(244,-216,231,-193,235,-178);p.bezierCurveTo(221,-195,208,-175,212,-157);p.bezierCurveTo(192,-178,186,-149,188,-131);p.bezierCurveTo(187,-152,175,-157,170,-141);p.bezierCurveTo(164,-124,157,-123,154,-116);p.bezierCurveTo(158,-139,180,-169,181,-184);p.bezierCurveTo(160,-172,149,-142,146,-129);p.bezierCurveTo(152,-174,174,-195,178,-211);p.bezierCurveTo(150,-203,136,-157,130,-142);p.bezierCurveTo(133,-163,137,-170,139,-179);p.bezierCurveTo(116,-149,107,-111,88,-75)});
    for(let i=0;i<11;i++){
      const z=i/10,x=128+z*163,y=-162-Math.sin(z*pi*.86)*80,drift=Math.sin(16*t+i)*2;
      path(c,i%3?'#ebefdc':'#a6d1c5',p=>{p.moveTo(x-7,y+12);p.quadraticCurveTo(x+2,y-6-drift,x+8,y-4);p.quadraticCurveTo(x+12,y-3,x+10,y+2)},1.8);
    }
    for(let j=0;j<48;j++){
      const r=noise(j+42),q=noise(j+110),u=(t*1.5+r)%1,x=148+q*147+u*(10+q*34),y=-197-35*Math.sin(q*pi)-Math.sin(u*pi)*(8+r*52)+10*u;
      ellipse(c,x,y,(1-u)*(1+r*2.3)+.25,(1-u)*(1+r*3.3)+.3,j%4?'#d7e4d5':'#8ec5c3');
    }
    c.restore();
  }
  function breaker(c,t,x,y){
    const u=cap((t-.728)/.22);if(!u||u>=1)return;
    c.save();c.globalAlpha*=Math.sin(pi*Math.pow(u,.61));c.translate(x,y);
    for(const dir of [-1,1]){c.save();c.scale(dir,1);
      for(let j=0;j<10;j++){
        const z=noise(53+j),d=(25+z*135)*Math.pow(u,.65),lift=(18+55*noise(499+j))*Math.sin(pi*u);
        path(c,j%3?'#94c6c2':'#e3ecdb',p=>{p.moveTo(d*.2,3);p.quadraticCurveTo(d*.53,-lift*.65,d,-lift);p.quadraticCurveTo(d*.73,-lift*.88,d*.76,-lift*.43);p.quadraticCurveTo(d*.42,-3,d*.2,3)});
      }
      for(let k=0;k<17;k++){
        const z=noise(k+123),d=(40+noise(k+111)*175)*u,yy=-(18+z*93)*Math.sin(pi*u)+u*u*17;
        ellipse(c,d,yy,1+1.7*z,1+2.9*z,'#c6ded5');
      }
      c.restore();
    }c.restore();
  }
  function rakeClimax(c,t,a,hitX,detail){
    const alpha=windowAt(t,.60,.661,.798,.86);
    if(alpha<=0)return;
    const strike=ultimateScores.bajie.hits[2],swing=phase(t,.658,strike);
    const height=248+82*detail;
    const x=mix(hitX-height*.22,a.x+12,(1-swing)*detail);
    const y=-144-58*(1-swing)*detail;
    climaxSpirit(c,'bajie',x,y,height,1,alpha*(.71+.20*detail),mix(-.63,.24,swing)*detail);

    // The nine channels of the comb vent in three unequal columns as the wave folds.
    const burst=windowAt(t,strike-.026,strike+.003,.803,.86);
    if(!burst)return;
    const rise=.42+.58*phase(t,strike-.026,strike+.012);
    c.save();c.translate(hitX,3);c.globalAlpha*=burst*(.62+.32*detail);
    for(let j=-4;j<=4;j++){
      const foot=j*5,top=(208-19*Math.abs(j)+9*(j%2))*rise*(.55+.45*detail),drift=j*(20+2*detail);
      const lip=j%2===0?9:5;
      const jet=c.createLinearGradient(0,-top,0,0);
      jet.addColorStop(0,'#e3f6ea');jet.addColorStop(.33,'#81cbc9');jet.addColorStop(1,'rgba(12,84,103,.7)');
      path(c,jet,p=>{
        p.moveTo(foot-lip,0);p.bezierCurveTo(foot+drift*.4,-top*.38,foot+drift-lip,-top*.87,foot+drift+7,-top);
        p.quadraticCurveTo(foot+drift+1,-top*.85,foot+drift+lip,-top*.78);
        p.bezierCurveTo(foot+drift+lip,-top*.64,foot+lip,-top*.36,foot+lip,0);p.closePath();
      });
      path(c,'rgba(225,249,240,.85)',p=>{p.moveTo(foot+5,-4);p.quadraticCurveTo(foot-5,-top*.41,foot+drift-4,-top*.70)},1.8);
    }
    c.restore();
  }
  function firstCut(c,m,t,w,h){
    const g=geometry(m,w,h,t),id=HERO[1-m.side].id;
    const targets=ultimateScores.bajie.hits.map((v,i)=>{
      const a=rakePose(v,{...g,envelope:1}),b=rakeFoe(v,{...g,envelope:1},m);
      if(i<2)return g.screen(...tip(m,a));const p=polar(0,-b.size*.46,b.tilt);return g.screen(b.x+p[0],b.y+p[1]);
    });m.goals=targets;
    backdrop(c,g,t,[[0,'rgba(7,22,26,.89)'],[.47,'rgba(96,83,58,.54)'],[.69,'rgba(41,65,62,.51)'],[1,'rgba(2,19,29,.9)']]);
    superKOBackdrop(c,m,w,h);
    // Follow the rake while its teeth carry the opponent; release to the scored flight trajectory.
    const actorTime=superPoseTime(m,t);
    c.save();world(c,g);const a=rakePose(actorTime,g),b=rakeFoe(t>=ultimateScores.bajie.hits[0]&&t<.469?actorTime:t,g,m);
    const brace=superWindup(m,t);
    a.lean-=brace*.13;a.squash-=brace*.075;a.angle-=brace*.23;
    if(t>=ultimateScores.bajie.hits[0]&&t<.469){
      const grip=tip(m,a);b.x=grip[0]+7;b.y=grip[1]+15;
    }
    cameraChest(m,g,a);
    const detail=climaxDetail(m);
    c.save();c.globalAlpha*=g.envelope;
    for(let i=0;i<7;i++){
      const y=-26+i*8;path(c,i%2?'rgba(115,161,155,.29)':'rgba(174,192,172,.18)',p=>{p.moveTo(-660,y);p.bezierCurveTo(-120,y-8+i,130,y+9*Math.sin(t*8+i),680,y-4)},i%3+.7);
    }c.restore();
    ground(c,a.x,74,g.envelope);ground(c,b.x,57,g.envelope*(1-cap(-b.y/340)));
    const swell=windowAt(t,.60,.651,.765,.86);
    waterSlab(c,t,1+.32*detail*swell);
    const landing=(targets[2].x-w/2)/(g.dir*g.scale);
    rakeClimax(c,t,a,landing,detail);
    directedHurt(c,m,b.x,b.y,0,b.size,-1,ink=>sprite(ink,id,b.pose,b.x,b.y,b.size,-1,b.tilt));
    held(c,m,a,g.envelope);breaker(c,t,landing,1);c.restore();
  }
  // The river rolls open into a visibly deep, elliptically projected cone. The actor goes
  // round its rim, behind the front lip, and down the same narrowing current as the spray.
  function monk(t,g){
    const v=g.envelope,S=k=>sample(k,t);
    return {x:mix(g.att.x,S([[0,-168],[.16,-147],[.248,-127],[.42,-145],[.59,-131],[.7,-156],[.768,-138],[.80,-138],[.9,-158],[1,-168]]),v),
      y:mix(g.att.y,S([[0,0],[.43,-3],[.59,-7],[.71,-4],[.768,1],[.79,1],[.9,0]]),v),size:mix(g.att.size,199,v),
      lean:S([[0,0],[.17,-.11],[.249,.11],[.35,-.09],[.416,.09],[.49,-.07],[.555,.08],[.68,-.16],[.768,.16],[.8,.16],[.91,.01],[1,0]]),
      squash:S([[0,1],[.24,.94],[.49,.97],[.68,1],[.768,.84],[.805,.84],[.89,1]]),
      angle:S([[0,4],[.115,-48],[.249,95],[.257,95],[.416,285],[.425,285],[.555,462],[.566,462],[.68,595],[.715,606],[.768,738],[.782,738],[.86,754],[1,724]])*pi/180,
      metal:1.24,pose:windowAt(t,.12,.24,.81,.98)*.49};
  }
  function funnel(t){
    const grow=phase(t,.112,.41),collapse=phase(t,.652,.773),out=1-phase(t,.782,.91);
    return {cx:49+12*collapse,cy:-17-107*grow+124*collapse,rx:(40+140*grow)*(1-.92*collapse),ry:(9+40*grow)*(1-.78*collapse),depth:(15+105*grow)*(1-collapse),visible:grow*out,collapse};
  }
  function flowPoint(f,t,angle,r,level=0){
    const twist=angle+3.7*(1-r),x=f.cx+f.rx*r*Math.cos(twist),y=f.cy+f.ry*r*Math.sin(twist)+f.depth*Math.max(0,1-r)**1.25;
    return [x,y-level];
  }
  function flowRibbon(c,f,t,angle,rr,rrEnd,arc,thick,color){
    const spine=(z,dr)=>{let r=mix(rr,rrEnd,z)+dr;return flowPoint(f,t,angle+arc*z,r,Math.sin(z*pi*2+angle+t*8)*1.5*r)};
    path(c,color,p=>{let q=spine(0,0);p.moveTo(...q);
      for(let j=1;j<=28;j++){const z=j/28;p.lineTo(...spine(z,Math.sin(z*pi)*thick))}
      for(let j=27;j>=0;j--){const z=j/28;p.lineTo(...spine(z,0))}p.closePath()});
  }
  function current(c,t,f,foreground){
    if(f.visible<.001)return;c.save();c.globalAlpha*=Math.min(1,f.visible*2.4);
    const cx=f.cx,cy=f.cy,rx=f.rx,ry=f.ry,depth=f.depth,disk=diskTexture();
    if(!foreground){
      const skirt=c.createLinearGradient(0,cy,0,cy+depth+11);
      skirt.addColorStop(0,'rgba(22,114,145,.84)');skirt.addColorStop(.35,'rgba(15,81,112,.71)');skirt.addColorStop(1,'rgba(19,50,87,.42)');
      const flank=p=>{p.moveTo(cx-rx,cy);p.bezierCurveTo(cx-rx*.74,cy+ry*.65,cx-rx*.29,cy+depth*.96,cx-12,cy+depth+9);p.quadraticCurveTo(cx,cy+depth+14,cx+11,cy+depth+9);p.bezierCurveTo(cx+rx*.42,cy+depth*.86,cx+rx*.85,cy+ry*.30,cx+rx,cy);p.ellipse(cx,cy,rx,ry,0,0,pi,true);p.closePath()};
      path(c,skirt,flank);c.save();c.beginPath();flank(c);c.clip();paintWater(c,'shaseng',cx-rx-1,cy-ry,2*rx+2,depth+ry+14,.49,Math.sin(8*t));
      const shadow=c.createLinearGradient(0,cy+ry*.35,0,cy+depth+11);shadow.addColorStop(0,'rgba(9,42,63,0)');shadow.addColorStop(1,'rgba(7,31,48,.80)');c.fillStyle=shadow;c.fillRect(cx-rx-1,cy-ry,2*rx+2,depth+ry+14);c.restore();
      if(riverFall){
        c.save();c.globalAlpha*=.98;c.drawImage(riverFall,cx-rx*1.02,cy,rx*2.04,depth+12);c.restore();
      }
      for(let i=0;i<14;i++){
        const a=i*turn/14+4*t,hue=i%3?'rgba(133,184,193,.51)':'rgba(202,216,200,.61)';
        // Fresnel glints travel over the near half of the helical curtain.
        c.beginPath();let drawing=false;
        for(let j=0;j<=30;j++){
          const z=j/30,p=a-3.75*z,r=(1-z)**.78*(1-.13*Math.sin(pi*z))+.035;
          const bend=.14*Math.sin(pi*z*1.56)*Math.sin(z*pi);
          const x=cx+rx*(bend+r*Math.cos(p)),y=cy+z*(depth+9)+ry*r*Math.sin(p);
          if(Math.sin(p)<.12||z>.97){drawing=false;continue}if(drawing)c.lineTo(x,y);else c.moveTo(x,y);drawing=true;
        }
        c.lineWidth=i%3?.8:1.4;c.strokeStyle=hue;c.stroke();
      }
      const surface=c.createLinearGradient(0,cy-ry,0,cy+ry);surface.addColorStop(0,'#a8c9c5');surface.addColorStop(.15,'#387e96');surface.addColorStop(.55,'#14465e');surface.addColorStop(1,'#416e85');ellipse(c,cx,cy,rx,ry,surface);
      // Looking down through the lip is a blue-black well. Inside, streams move down and inward.
      const well=c.createRadialGradient(cx+rx*.07,cy+ry*.33,0,cx+rx*.07,cy+ry*.33,rx*.75);
      well.addColorStop(0,'#041520');well.addColorStop(.26,'#0c3449');well.addColorStop(1,'rgba(27,86,103,0)');ellipse(c,cx,cy,rx*.94,ry*.97,well);
      if(disk){c.save();c.translate(cx,cy);c.scale(rx,ry);c.rotate(t*2.8);c.drawImage(disk,-1,-1,2,2);c.restore()}
      const inner={...f,depth:ry*.56};
      c.save();c.globalAlpha*=disk?.37:.95;
      for(let i=0;i<19;i++){
        const seed=noise(i+15),a=i*turn/19+turn*t*.82,r=.95+.045*seed;
        flowRibbon(c,inner,t,a,r,.17+.22*seed,1.5+.65*seed,.016+seed*.042,i%4===0?'#aacfc9':i%3?'#548da2':'#1a5a78');
        flowRibbon(c,inner,t,a+.06,r,.36+.1*seed,1.26,.007,'rgba(206,228,216,.79)');
      }
      for(let i=0;i<9;i++)flowRibbon(c,inner,t,turn*i/9+t*3.7,.26,.06,.91,.047,i%2?'#204b63':'#518593');c.restore();
    }
    // In front of the airborne victim, only foam on the rim is opaque.
    const z0=foreground?0:pi,z1=foreground?pi:turn;
    const thickness=foreground?1:1.3;
    for(let i=0;i<22;i++){
      const a=(i/22*turn+t*2.3)%turn;if(a<z0||a>=z1)continue;
      const len=.13+.23*noise(i+82),r=1+.035*noise(i+75);
      for(let j=0;j<2;j++){
        const aa=a+j*.021,rad=r+j*.046;
        path(c,j?'rgba(169,207,207,.70)':'#e3e6d4',p=>{for(let q=0;q<=11;q++){const z=q/11,b=aa+len*z,k=rad+Math.sin(z*pi)*.035,x=cx+rx*k*Math.cos(b),y=cy+ry*k*Math.sin(b)-Math.sin(z*pi)*(3+5*noise(i+69));if(!q)p.moveTo(x,y);else p.lineTo(x,y)}},(j?.8:1.75)*thickness);
      }
    }
    for(let i=0;i<37;i++){
      const seed=noise(i+27),u=(t*1.75+seed)%1,a=(i/37*turn+t*2.1+u*.18)%turn;if(a<z0||a>=z1)continue;
      const rad=1+.16*u+.045*seed,x=cx+rx*rad*Math.cos(a),y=cy+ry*rad*Math.sin(a)-Math.sin(pi*u)*(4+18*seed);
      ellipse(c,x,y,.5+seed*1.25,.8+2*seed,'rgba(201,223,218,.84)');
    }c.restore();
  }
  function riverFoe(t,g){
    const v=g.envelope,f=funnel(t),first=ultimateScores.shaseng.hits[0];
    const a=sample([[.18,.08],[first,-.58],[.257,-.58],[.416,1.93],[.425,1.93],[.555,4.43],[.565,4.43],[.674,6.34],[.731,7.34],[.768,7.8],[1,7.8]],t);
    const r=1.01-.22*phase(t,.49,.72),p=flowPoint(f,t,a,r);
    const grabbed=phase(t,.172,first),fall=phase(t,.655,.768),release=phase(t,.777,.89);
    const x=mix(mix(138,p[0],grabbed),135,release),lift=15+Math.sin(a)*11;
    const y=mix(mix(0,p[1]+lift,grabbed),-7,fall)-(1-phase(t,.87,.93))*Math.sin(release*pi)*32;
    let tilt=grabbed*(-.17+.34*Math.cos(a)+.39*Math.sin(a));tilt=mix(tilt,-1.12,phase(t,.70,.768))*(1-phase(t,.79,.92));
    const size=mix(g.foe.size,mix(155,166,release)+grabbed*(1-release)*14*Math.sin(a),v);
    return {x:mix(g.foe.x,x,v),y:mix(g.foe.y,y,v),size,tilt,pose:windowAt(t,.225,.34,.81,.92)*.16};
  }
  function abbeyLight(c,t,g){
    const range=g.w/g.scale,top=-g.base/g.scale,bottom=(g.h-g.base)/g.scale;
    c.save();c.globalAlpha*=g.envelope;
    for(let i=0;i<9;i++){
      const x=(noise(i+15)-.5)*range,ray=c.createLinearGradient(0,top,0,-14);
      ray.addColorStop(0,'rgba(104,169,193,.11)');ray.addColorStop(1,'rgba(100,164,186,0)');
      path(c,ray,p=>{p.moveTo(x,top);p.lineTo(x+8+7*noise(i),top);p.lineTo(x-68,-14);p.lineTo(x-117,-14);p.closePath()});
    }
    for(let j=0;j<42;j++){
      const z=noise(j+83),x=(noise(j+17)-.5)*range+Math.sin(t*4+j)*8,y=bottom-((z+t*.20)%1)*(bottom-top);
      ellipse(c,x,y,.65+z*.6,.8+z,'rgba(136,192,201,.5)');
    }
    for(let i=0;i<6;i++){
      const x=22+i*17,y=4+i*4,rx=30+i*24+phase(t,.19,.89)*49;
      path(c,'rgba(125,173,188,.24)',p=>p.ellipse(x,y,rx,3+i*.8,0,i*.6,i*.6+3.8),1.2);
    }
    c.restore();
  }
  function undertow(c,t){
    const u=cap((t-.757)/.16);if(u<=0||u>=1)return;
    const x=61,y=0;c.save();c.globalAlpha*=Math.sin(pi*Math.pow(u,.6));
    for(let j=0;j<4;j++){
      const z=Math.max(.01,u-j*.065),rx=(66+13*j)*Math.sqrt(z);
      path(c,j%2?'#719fac':'#dee5d7',p=>p.ellipse(x,y+j*.8,rx,rx*.21,0,0,turn),2.5-j*.38);
    }
    for(let i=0;i<18;i++){
      const a=turn*i/18,r=21+noise(i+65)*55,px=x+r*u*Math.cos(a),py=y+r*.2*u*Math.sin(a),lift=Math.sin(u*pi)*(16+noise(i+55)*78);
      path(c,i%3?'rgba(122,180,192,.76)':'rgba(219,229,217,.87)',p=>{p.moveTo(x+(px-x)*.36,y);p.quadraticCurveTo(px-4,py-lift*.49,px,py-lift);p.quadraticCurveTo(px+2,py-lift*.32,x+(px-x)*.45,y);p.closePath()});
    }c.restore();
  }
  function blackWaterspout(c,t,f,detail,g){
    const alpha=windowAt(t,.64,.708,.803,.88);
    if(!alpha)return;
    const strike=ultimateScores.shaseng.hits[3],swing=phase(t,.674,strike);
    const lift=(.78+.22*swing*detail)*(g.base/g.scale)*(.67+.19*detail);
    const width=58+45*detail,spin=.7+(t-.64)*18*detail;
    c.save();c.translate(f.cx,1);c.globalAlpha*=alpha*(.68+.29*detail);
    const center=z=>z*(48+33*z)+11*Math.sin(pi*z*1.7);
    const radius=z=>8+(width-8)*z**1.55;
    const point=(z,a)=>[center(z)+radius(z)*Math.cos(a),-lift*z+radius(z)*.19*Math.sin(a)];
    const wall=p=>{
      p.moveTo(...point(0,pi));
      for(let k=1;k<=18;k++)p.lineTo(...point(k/18,pi));
      p.ellipse(center(1),-lift,width,width*.19,0,pi,turn);
      for(let k=18;k>=0;k--)p.lineTo(...point(k/18,0));
      p.closePath();
    };
    const shade=c.createLinearGradient(-width,0,width*.8,0);
    shade.addColorStop(0,'#31596a');shade.addColorStop(.30,'#0a2136');shade.addColorStop(.56,'#06121e');shade.addColorStop(.78,'#183f51');shade.addColorStop(1,'#527383');
    path(c,shade,wall);
    c.save();c.beginPath();wall(c);c.clip();
    paintWater(c,'shaseng',center(1)-width,-lift-width*.19,width*2,lift+width*.19,.20);
    // Each spiral traces the near side of the column and disappears behind the black water.
    for(let i=0;i<6;i++){
      const offset=spin+i*turn/6;
      c.beginPath();let visible=false;
      for(let k=0;k<=52;k++){
        const z=k/52,a=offset+z*7.9;
        if(Math.sin(a)<0){visible=false;continue}
        const p=point(z,a);
        if(visible)c.lineTo(...p);else c.moveTo(...p);
        visible=true;
      }
      c.lineWidth=i%2?2.4:5;c.strokeStyle=i%2?'rgba(188,223,220,.72)':'rgba(4,15,27,.89)';c.stroke();
    }
    c.restore();
    for(let i=0;i<4;i++){
      const z=.30+i*.16,r=radius(z),cx=center(z),cy=-lift*z;
      path(c,i%2?'#77a3af':'#aad1d2',p=>{
        p.moveTo(cx-r,cy-r*.23);p.bezierCurveTo(cx-r*.9,cy+r*.45,cx+r*.46,cy+r*.35,cx+r,cy-r*.23);
        p.bezierCurveTo(cx+r*.40,cy+r*.19,cx-r*.77,cy+r*.21,cx-r,cy-r*.23);
      });
    }
    ellipse(c,center(1),-lift,width,width*.19,'#0d2638');
    path(c,'#759aa5',p=>p.ellipse(center(1),-lift,width,width*.19,0,.2,pi*.93),2.8);
    c.restore();
  }
  function secondCut(c,m,t,w,h){
    const g=geometry(m,w,h,t),id=HERO[1-m.side].id;
    m.goals=ultimateScores.shaseng.hits.map((at,i)=>{const b=riverFoe(at,{...g,envelope:1});const [x,y]=polar(0,-b.size*(i===3?.44:.16),b.tilt);return g.screen(b.x+x,b.y+y)});
    backdrop(c,g,t,[[0,'rgba(4,15,36,.96)'],[.42,'rgba(10,43,75,.86)'],[.81,'rgba(15,48,66,.69)'],[1,'rgba(3,20,33,.94)']]);
    superKOBackdrop(c,m,w,h);
    c.save();world(c,g);abbeyLight(c,t,g);const a=monk(superPoseTime(m,t),g),b=riverFoe(t,g),f=funnel(t);
    const coil=superWindup(m,t);
    a.angle-=coil*.42;a.lean-=coil*.07;
    cameraChest(m,g,a);
    const detail=climaxDetail(m);
    const spirit=windowAt(t,.64,.696,.819,.88),boost=1+.35*detail*spirit;
    const water={...f,rx:f.rx*boost,ry:f.ry*boost};
    ground(c,a.x,65,g.envelope);ground(c,b.x,48,g.envelope*(1-cap(-b.y/190)));
    current(c,t,water,false);blackWaterspout(c,t,f,detail,g);
    if(spirit>0){
      const swing=phase(t,.68,ultimateScores.shaseng.hits[3]),height=232+68*detail;
      climaxSpirit(c,'shaseng',a.x+92+37*swing*detail,-178-17*(1-swing)*detail,height,1,
        spirit*(.73+.19*detail),(-.73+1.18*swing)*detail);
    }
    // A narrow strand unwinds from the moving crescent and drains into the foot of the column.
    const strand=windowAt(t,.638,.704,.784,.846);
    if(strand){
      const [sx,sy]=tip(m,a),reach=phase(t,.66,.767),bend=24+39*detail;
      const endX=mix(sx,f.cx,reach),endY=mix(sy,-3,reach);
      c.save();c.globalAlpha*=strand;
      for(let i=0;i<2;i++){
        path(c,i?'#c4edef':'#23536b',p=>{
          p.moveTo(sx,sy);p.bezierCurveTo(sx+22,sy-bend,endX-30,endY+bend*(i?.16:.23),endX,endY);
        },i?1.8:6);
      }
      c.restore();
    }
    directedHurt(c,m,b.x,b.y,0,b.size,-1,ink=>sprite(ink,id,b.pose,b.x,b.y,b.size,-1,b.tilt));current(c,t,water,true);
    held(c,m,a,g.envelope);undertow(c,t);c.restore();
  }
  HERO_SUPERS.bajie=firstCut;
  HERO_SUPERS.shaseng=secondCut;
  secondCut.warmWater=diskTexture;
})();
