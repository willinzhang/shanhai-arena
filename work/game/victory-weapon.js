// Multi-pose martial choreography, sub-frame kinematics, painted weapon slash arcs and finisher impacts.
// Every frame preserves its full hand-painted body/limb/garment anatomy anchored cleanly at the boots.
const victoryRad=Math.PI/180;

// In Canvas 2D (+x right, +y down): -90 deg is overhead, 180/-180 is left, 0 is right, +90 is down.
// Standing height in atlas space is ~535px (boots at y=0, waist y=-255, chest y=-355, crown y=-515).
// arc: [cx, cy, rx, ry, degStart, degEnd, thickness, tiltRad]
// thrust: [x0, y0, x1, y1, width] (for piercing linear spear thrusts with twin shock rings)
const victoryChoreo={
  guanyu:{
    lockTime:1.62,plantX:96,idleFrames:[11,12,13],
    colors:['#4fd6a5','#d8fff0','#f2c86b'],
    cues:[[.34,'swish_light'],[1.06,'storm'],[1.62,'ground_thud'],[1.65,'jadeCall']],
    beats:[
      {t:0,   f:0, dx:14, dy:12, lean:-2.4,sx:1.022,sy:.974,blend:0},
      {t:.32, f:1, dx:-8, dy:9,  lean:-3.0,sx:1.016,sy:.982,blend:.048,arc:[-16,-275,218,86,25,168,22,-.10]},
      {t:.58, f:2, dx:-4, dy:-4, lean:1.6, sx:.992, sy:1.012,blend:.046,arc:[-18,-350,236,142,148,242,26,-.14]},
      {t:.82, f:3, dx:4,  dy:-9, lean:1.2, sx:.986, sy:1.022,blend:.046,arc:[6,-395,244,128,195,328,28,-.06]},
      {t:1.06,f:4, dx:-18,dy:8,  lean:-3.4,sx:1.024,sy:.976,blend:.040,arc:[-28,-338,278,96,-28,-192,34,.06]},
      {t:1.36,f:5, dx:-6, dy:4,  lean:-1.4,sx:1.008,sy:.992,blend:.046,arc:[-18,-295,222,126,-168,-285,22,-.22]},
      {t:1.60,f:6, dx:2,  dy:10, lean:.6,  sx:1.018,sy:.972,blend:.044},
      {t:1.84,f:7, dx:0,  dy:0,  lean:0,   sx:1,    sy:1,   blend:.058},
      {t:1.96,f:8, dx:0,  dy:0,  lean:0,   sx:1,    sy:1,   blend:.058},
      {t:2.07,f:9, dx:0,  dy:0,  lean:0,   sx:1,    sy:1,   blend:.058},
      {t:2.18,f:10,dx:0,  dy:0,  lean:0,   sx:1,    sy:1,   blend:.058},
      {t:2.30,f:11,dx:0,  dy:0,  lean:0,   sx:1,    sy:1,   blend:.058},
      {t:2.42,f:12,dx:0,  dy:0,  lean:0,   sx:1,    sy:1,   blend:.058},
      {t:2.54,f:13,dx:0,  dy:0,  lean:0,   sx:1,    sy:1,   blend:.058}
    ]
  },
  wukong:{
    lockTime:2.10,plantX:-102,idleFrames:[9],
    colors:['#ff9b2f','#fff0b8','#e83a24'],
    cues:[[.30,'swish_light'],[.86,'shadow'],[1.46,'swish_heavy'],[2.10,'quake']],
    beats:[
      {t:0,   f:0, dx:-12,dy:13, lean:-2.0,sx:1.025,sy:.968,blend:0},
      {t:.30, f:1, dx:9,  dy:3,  lean:2.6, sx:.994, sy:1.010,blend:.044,arc:[10,-325,228,132,140,-36,24,-.36]},
      {t:.56, f:2, dx:0,  dy:5,  lean:-1.2,sx:1.012,sy:.988,blend:.042,arc:[0,-332,238,72,-18,-192,24,.03]},
      {t:.86, f:3, dx:11, dy:-5, lean:2.8, sx:.990, sy:1.016,blend:.042,arc:[14,-352,244,136,-195,-26,26,-.32]},
      {t:1.14,f:4, dx:0,  dy:-12,lean:0,   sx:.982, sy:1.028,blend:.044,arc:[0,-408,246,112,-162,-18,28,0]},
      {t:1.46,f:5, dx:-11,dy:7,  lean:-3.0,sx:1.020,sy:.978,blend:.040,arc:[6,-335,248,142,-142,36,32,.36]},
      {t:1.85,f:6, dx:4,  dy:6,  lean:1.0, sx:1.012,sy:.986,blend:.044},
      {t:1.96,f:7, dx:2,  dy:2,  lean:.5,  sx:1,    sy:1,   blend:.046},
      {t:2.03,f:8, dx:1,  dy:-2, lean:.2,  sx:.995, sy:1.006,blend:.042},
      {t:2.10,f:9, dx:0,  dy:9,  lean:0,   sx:1.020,sy:.972,blend:.040}
    ]
  },
  bajie:{
    lockTime:1.50,plantX:0,idleFrames:[7,8,9],
    colors:['#6ad1c9','#e2fbff','#89b8d6'],
    cues:[[.34,'swell'],[1.12,'tidalRise'],[1.50,'ground_thud'],[1.54,'surf']],
    beats:[
      {t:0,   f:0, dx:-10,dy:14, lean:-1.8,sx:1.028,sy:.962,blend:0},
      {t:.34, f:1, dx:8,  dy:10, lean:2.2, sx:1.018,sy:.978,blend:.048,arc:[18,-245,236,84,155,16,24,.08]},
      {t:.62, f:2, dx:10, dy:2,  lean:2.4, sx:1.004,sy:.995,blend:.046,arc:[24,-305,246,128,42,-38,26,-.18]},
      {t:.88, f:3, dx:12, dy:-4, lean:2.6, sx:.992, sy:1.012,blend:.046,arc:[30,-345,250,136,12,-68,26,-.24]},
      {t:1.12,f:4, dx:14, dy:-8, lean:3.0, sx:.986, sy:1.020,blend:.044,arc:[20,-375,232,138,4,-118,30,-.16]},
      {t:1.48,f:5, dx:-4, dy:14, lean:-1.2,sx:1.032,sy:.956,blend:.042,arc:[-8,-392,212,102,-28,-162,26,-.04]},
      {t:1.74,f:6, dx:0,  dy:3,  lean:0,   sx:1.006,sy:.994,blend:.052},
      {t:1.90,f:7, dx:0,  dy:0,  lean:0,   sx:1,    sy:1,   blend:.058},
      {t:2.06,f:8, dx:0,  dy:0,  lean:0,   sx:1,    sy:1,   blend:.058},
      {t:2.22,f:9, dx:0,  dy:0,  lean:0,   sx:1,    sy:1,   blend:.058}
    ]
  },
  shaseng:{
    lockTime:1.66,plantX:42,idleFrames:[8,9,10],
    colors:['#63b4cf','#d9f4ff','#b89c64'],
    cues:[[.34,'vortex'],[1.12,'whirlpool'],[1.66,'surf']],
    beats:[
      {t:0,   f:0, dx:-12,dy:12, lean:-2.2,sx:1.024,sy:.968,blend:0},
      {t:.34, f:1, dx:8,  dy:7,  lean:2.0, sx:1.012,sy:.985,blend:.046,arc:[16,-240,242,88,148,14,24,.10]},
      {t:.60, f:2, dx:12, dy:-2, lean:2.5, sx:.996, sy:1.008,blend:.046,arc:[22,-318,248,134,36,-44,26,-.22]},
      {t:.86, f:3, dx:16, dy:-8, lean:3.2, sx:.986, sy:1.022,blend:.042,arc:[32,-370,262,146,8,-76,30,-.28]},
      {t:1.12,f:4, dx:-10,dy:3,  lean:-2.4,sx:1.010,sy:.988,blend:.042,arc:[-8,-382,252,96,-24,-188,30,-.06]},
      {t:1.40,f:5, dx:-8, dy:5,  lean:-1.6,sx:1.008,sy:.990,blend:.044,arc:[-6,-335,244,136,-152,32,26,.34]},
      {t:1.64,f:6, dx:3,  dy:10, lean:.8,  sx:1.020,sy:.972,blend:.044},
      {t:1.86,f:7, dx:1,  dy:3,  lean:.3,  sx:1.004,sy:.996,blend:.052},
      {t:2.02,f:8, dx:0,  dy:0,  lean:0,   sx:1,    sy:1,   blend:.058},
      {t:2.16,f:9, dx:0,  dy:0,  lean:0,   sx:1,    sy:1,   blend:.058},
      {t:2.30,f:10,dx:0,  dy:0,  lean:0,   sx:1,    sy:1,   blend:.058}
    ]
  },
  tangseng:{
    lockTime:1.82,plantX:-74,idleFrames:[11,12,13],
    colors:['#f3c669','#fff7d6','#e38b6b'],
    cues:[[.42,'chime'],[1.14,'lotusBell'],[1.82,'temple']],
    beats:[
      {t:0,   f:0, dx:-8, dy:6,  lean:-1.0,sx:1.008,sy:.990,blend:0},
      {t:.34, f:1, dx:-4, dy:4,  lean:-.8, sx:1.005,sy:.994,blend:.050},
      {t:.58, f:2, dx:-10,dy:-2, lean:-1.8,sx:.996, sy:1.006,blend:.048,arc:[-14,-335,226,132,32,-142,20,.28]},
      {t:.86, f:3, dx:12, dy:-4, lean:2.2, sx:.994, sy:1.010,blend:.048,arc:[16,-348,240,132,-165,-24,22,-.22]},
      {t:1.14,f:4, dx:0,  dy:-9, lean:0,   sx:.988, sy:1.018,blend:.048,arc:[0,-402,242,116,-158,-18,26,-.04]},
      {t:1.46,f:5, dx:-12,dy:5,  lean:-2.0,sx:1.010,sy:.988,blend:.046,arc:[-18,-315,248,134,-28,154,24,-.18]},
      {t:1.80,f:6, dx:0,  dy:6,  lean:0,   sx:1.012,sy:.986,blend:.048},
      {t:1.98,f:7, dx:0,  dy:0,  lean:0,   sx:1,    sy:1,   blend:.058},
      {t:2.09,f:8, dx:0,  dy:0,  lean:0,   sx:1,    sy:1,   blend:.058},
      {t:2.20,f:9, dx:0,  dy:0,  lean:0,   sx:1,    sy:1,   blend:.058},
      {t:2.31,f:10,dx:0,  dy:0,  lean:0,   sx:1,    sy:1,   blend:.058},
      {t:2.42,f:11,dx:0,  dy:0,  lean:0,   sx:1,    sy:1,   blend:.058},
      {t:2.52,f:12,dx:0,  dy:0,  lean:0,   sx:1,    sy:1,   blend:.058},
      {t:2.62,f:13,dx:0,  dy:0,  lean:0,   sx:1,    sy:1,   blend:.058}
    ]
  },
  wusong:{
    lockTime:1.78,plantX:0,idleFrames:[7,8,9],
    colors:['#f07c38','#ffe8ba','#c93824'],
    cues:[[.32,'blades'],[.86,'blades'],[1.18,'tigerRoar'],[1.78,'blades']],
    beats:[
      {t:0,   f:0, dx:0,  dy:12, lean:0,   sx:1.026,sy:.966,blend:0},
      {t:.32, f:1, dx:12, dy:-4, lean:2.8, sx:.992, sy:1.014,blend:.042,arc:[32,-345,216,148,72,-52,24,-.22]},
      {t:.58, f:2, dx:-12,dy:-4, lean:-2.8,sx:.992, sy:1.014,blend:.042,arc:[-32,-345,216,148,108,232,24,.22]},
      {t:.86, f:3, dx:0,  dy:9,  lean:0,   sx:1.018,sy:.978,blend:.042,arc:[0,-255,182,78,22,158,22,0]},
      {t:1.18,f:4, dx:0,  dy:5,  lean:0,   sx:1.024,sy:.982,blend:.040,arc:[0,-318,258,98,-168,-12,28,0]},
      {t:1.50,f:5, dx:0,  dy:-4, lean:0,   sx:.994, sy:1.010,blend:.044},
      {t:1.76,f:6, dx:0,  dy:8,  lean:0,   sx:1.020,sy:.974,blend:.042,arc:[0,-325,176,96,-155,-25,24,0]},
      {t:1.94,f:7, dx:0,  dy:2,  lean:0,   sx:1.004,sy:.996,blend:.052},
      {t:2.08,f:8, dx:0,  dy:0,  lean:0,   sx:1,    sy:1,   blend:.055},
      {t:2.22,f:9, dx:0,  dy:0,  lean:0,   sx:1,    sy:1,   blend:.055}
    ]
  },
  linchong:{
    lockTime:1.96,plantX:-116,idleFrames:[8],
    colors:['#8ad8ff','#f0fbff','#5599cc'],
    cues:[[.34,'northwind'],[1.30,'breach'],[1.96,'ground_thud']],
    beats:[
      {t:0,   f:0, dx:-10,dy:11, lean:-2.0,sx:1.020,sy:.974,blend:0},
      {t:.34, f:1, dx:12, dy:-3, lean:2.6, sx:.994, sy:1.012,blend:.044,arc:[18,-335,256,142,148,-36,24,-.32]},
      {t:.62, f:2, dx:-6, dy:-5, lean:-1.6,sx:.994, sy:1.010,blend:.044,arc:[-10,-395,242,115,-28,-158,22,-.10]},
      {t:.94, f:3, dx:10, dy:-7, lean:2.4, sx:.990, sy:1.016,blend:.044,arc:[16,-415,258,108,-165,-16,24,.05]},
      {t:1.30,f:4, dx:-16,dy:7,  lean:-3.2,sx:1.024,sy:.976,blend:.038,thrust:[92,-334,-268,-324,26]},
      {t:1.66,f:5, dx:8,  dy:8,  lean:1.8, sx:1.014,sy:.984,blend:.044,arc:[14,-258,252,132,-165,38,24,.32]},
      {t:1.82,f:6, dx:2,  dy:2,  lean:.4,  sx:1.004,sy:.996,blend:.046},
      {t:1.96,f:7, dx:-2, dy:7,  lean:-.4, sx:1.014,sy:.984,blend:.044},
      {t:2.14,f:8, dx:0,  dy:0,  lean:0,   sx:1,    sy:1,   blend:.048}
    ]
  },
  zhaoyun:{
    lockTime:2.04,plantX:22,idleFrames:[8],
    colors:['#8fc6ff','#ffffff','#d9c08c'],
    cues:[[.32,'swish_light'],[.88,'silverCry'],[1.34,'standard'],[2.04,'ground_thud']],
    beats:[
      {t:0,   f:0, dx:10, dy:11, lean:-2.0,sx:1.020,sy:.974,blend:0},
      {t:.32, f:1, dx:10, dy:-3, lean:2.4, sx:.994, sy:1.012,blend:.044,arc:[14,-332,254,142,142,-36,24,-.34]},
      {t:.60, f:2, dx:-8, dy:-6, lean:-1.8,sx:.992, sy:1.014,blend:.044,arc:[-16,-402,245,118,-30,-156,22,-.14]},
      {t:.88, f:3, dx:16, dy:5,  lean:3.0, sx:1.022,sy:.978,blend:.038,thrust:[-82,-356,266,-324,28]},
      {t:1.10,f:4, dx:-8, dy:3,  lean:-2.0,sx:1.010,sy:.988,blend:.042,arc:[8,-355,252,88,-12,-176,26,-.05]},
      {t:1.34,f:5, dx:8,  dy:4,  lean:1.8, sx:1.010,sy:.990,blend:.044,arc:[14,-318,248,122,-168,32,26,.24]},
      {t:1.62,f:6, dx:-3, dy:3,  lean:-.6, sx:1.006,sy:.994,blend:.046},
      {t:1.84,f:7, dx:-1, dy:-2, lean:-.2, sx:.996, sy:1.006,blend:.046},
      {t:2.04,f:8, dx:0,  dy:7,  lean:0,   sx:1.016,sy:.980,blend:.044}
    ]
  }
};

// Keep 8 outer extremity slots per weapon so existing white-box QA framing checks inspect real painted bounds.
const victoryWeaponEdges={
  wukong:[Array.from({length:8},(_,i)=>[i,0])],
  bajie:[Array.from({length:8},(_,i)=>[i,0])],
  shaseng:[Array.from({length:8},(_,i)=>[i,0])],
  tangseng:[Array.from({length:8},(_,i)=>[i,0])],
  wusong:[Array.from({length:4},(_,i)=>[i,0]),Array.from({length:4},(_,i)=>[i+4,0])],
  linchong:[Array.from({length:8},(_,i)=>[i,0])],
  guanyu:[Array.from({length:8},(_,i)=>[i,0])],
  zhaoyun:[Array.from({length:8},(_,i)=>[i,0])]
};

function victoryBeatState(id,t){
  const cfg=victoryChoreo[id],beats=cfg.beats;
  let idx=0;
  while(idx<beats.length-1&&t>=beats[idx+1].t)idx++;
  const cur=beats[idx],prev=beats[Math.max(0,idx-1)];
  const next=beats[idx+1],span=next?Math.max(.05,next.t-cur.t):.36;
  const age=Math.max(0,t-cur.t),u=cap(age/span);
  // Crisp arrival snap + damped settle + slight anticipation toward next beat
  const arrive=1-Math.exp(-age*22)*Math.cos(Math.min(Math.PI,age*28));
  const targetDx=cur.dx*(1-.45*ease((u-.35)/.65));
  const targetDy=cur.dy*(1-.55*ease((u-.28)/.72));
  let dx=mix(prev.dx*.35,targetDx,cap(arrive));
  let dy=mix(prev.dy*.35,targetDy,cap(arrive));
  let lean=mix(prev.lean*.3,cur.lean*(1-.35*u),cap(arrive));
  let sx=mix(1,cur.sx,1-ease(u/.75));
  let sy=mix(1,cur.sy,1-ease(u/.75));

  // Heavy damped impact thud when the finisher pose locks / plants
  const lockAge=t-cfg.lockTime;
  if(lockAge>=0&&lockAge<.34){
    const damp=Math.exp(-lockAge*14)*Math.sin(lockAge*36);
    dy+=damp*7.5;
    sy-=damp*.022;
    sx+=damp*.014;
  }

  // Continuous living idle breath after settling so the hero is never a frozen JPEG
  let frameIndex=cur.f,idleBlend=0,idleAlt=cur.f;
  const lastBeat=beats[beats.length-1];
  if(t>lastBeat.t+.18&&!reducedMotion.matches){
    const idleT=t-(lastBeat.t+.18);
    const breath=Math.sin(idleT*2.4);
    sy+=.0055*breath;
    sx-=.0024*breath;
    lean+=.28*Math.sin(idleT*1.7);
    const pool=cfg.idleFrames;
    if(pool.length>1){
      const cyc=(1-Math.cos(idleT*1.85))*.5*(pool.length-1);
      const base=Math.min(pool.length-2,Math.floor(cyc));
      frameIndex=pool[pool.length-1-base];
      idleAlt=pool[pool.length-2-base];
      idleBlend=cyc-base;
    }
  }

  return {cfg,beats,idx,cur,prev,age,u,dx,dy,lean,sx,sy,frameIndex,idleAlt,idleBlend};
}

function transformAtlasPoint(state,px,py){
  const x0=px*state.sx,y0=py*state.sy;
  const a=state.lean*victoryRad,cs=Math.cos(a),sn=Math.sin(a);
  return [state.dx+x0*cs-y0*sn,state.dy+x0*sn+y0*cs];
}

function atlasToRig(asset,x,y){
  const unit=asset.height/(asset.refHeight||asset.height);
  return [asset.width*asset.anchor+x*unit,asset.height+y*unit];
}

function weaponPoint(run,w,i,t,px,py){
  const asset=run.image,id=run.hero.id;
  if(!asset.frames?.length)return [asset.width*asset.anchor,asset.height*.5];
  const st=victoryBeatState(id,t);
  const frame=asset.frames[st.frameIndex]||asset.frames[asset.frames.length-1];
  const edges=frame.edges;
  let slot=0;
  if(Number.isInteger(px)&&py===0&&px>=0&&px<edges.length)slot=px;
  else if(w&&px===w.tipX&&py===w.tipY)slot=-1;
  else if(w&&px===w.buttX&&py===w.buttY)slot=2;
  const [ex,ey]=slot<0?frame.tip:edges[slot%edges.length];
  const [tx,ty]=transformAtlasPoint(st,ex,ey);
  return atlasToRig(asset,tx,ty);
}

function victoryBounds(asset,id,from=0,to=2.65){
  if(!asset.frames?.length)return {left:0,right:asset.width,top:0,bottom:asset.height};
  const cx=asset.width*asset.anchor;
  let left=cx-40,right=cx+40,top=asset.height-80,bottom=asset.height;
  function include([x,y]){
    left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
  }
  const steps=Math.max(2,Math.ceil((to-from)*55));
  for(let j=0;j<=steps;j++){
    const t=mix(from,to,j/steps),st=victoryBeatState(id,t);
    const frame=asset.frames[st.frameIndex];
    for(const [ex,ey] of frame.edges){
      include(atlasToRig(asset,...transformAtlasPoint(st,ex,ey)));
    }
    include(atlasToRig(asset,...transformAtlasPoint(st,...frame.tip)));
  }
  return {left:left-12,right:right+12,top:top-12,bottom:bottom+10};
}

function drawAtlasFrame(c,atlas,frame,alpha=1){
  if(alpha<=.004||!frame)return;
  const [sx,sy,sw,sh]=frame.rect,[ax,by]=frame.anchor;
  c.save();c.globalAlpha*=alpha;
  c.drawImage(atlas,sx,sy,sw,sh,-ax,-by,sw,sh);
  c.restore();
}

function drawVictorySlashArc(c,arc,age,colors){
  const dur=.21;
  if(!arc||age<0||age>dur)return;
  const p=age/dur,fade=1-ease((p-.28)/.72);
  if(fade<=.01)return;
  const [cx,cy,rx,ry,deg0,deg1,thick,tilt]=arc;
  // Sweep head leads quickly, tail catches up for a tapered crescent blade wave
  let a0=deg0*victoryRad,a1=deg1*victoryRad;
  let delta=a1-a0;
  if(Math.abs(delta)>Math.PI*1.35)delta=delta>0?delta-Math.PI*2:delta+Math.PI*2;
  const head=ease(Math.min(1,p*1.75)),tail=ease(Math.max(0,(p-.16)/0.84))*.72;
  const start=a0+delta*tail,end=a0+delta*head;
  if(Math.abs(end-start)<.04)return;

  c.save();
  c.translate(cx,cy);c.rotate(tilt||0);
  const steps=22;
  const outer=[],inner=[];
  for(let i=0;i<=steps;i++){
    const u=i/steps,ang=mix(start,end,u);
    // Taper smoothly to razor points at both ends
    const profile=Math.sin(u*Math.PI)**0.78*(0.35+0.65*u);
    const w=thick*profile*(.7+.3*fade);
    const cs=Math.cos(ang),sn=Math.sin(ang);
    outer.push([(rx+w*.5)*cs,(ry+w*.5)*sn]);
    inner.push([(rx-w*.65)*cs,(ry-w*.65)*sn]);
  }
  // Outer colored aura crescent
  c.beginPath();
  outer.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
  for(let i=inner.length-1;i>=0;i--)c.lineTo(inner[i][0],inner[i][1]);
  c.closePath();
  c.globalAlpha*=fade*.68;
  const grad=c.createLinearGradient(outer[0][0],outer[0][1],outer[steps][0],outer[steps][1]);
  grad.addColorStop(0,colors[0]+'00');
  grad.addColorStop(.38,colors[0]);
  grad.addColorStop(.82,colors[1]);
  grad.addColorStop(1,colors[1]);
  c.fillStyle=grad;c.fill();

  // Inner hot core rib
  c.beginPath();
  for(let i=3;i<=steps;i++){
    const u=i/steps,ang=mix(start,end,u);
    const x=rx*Math.cos(ang),y=ry*Math.sin(ang);
    i===3?c.moveTo(x,y):c.lineTo(x,y);
  }
  c.globalAlpha*=fade*.88;
  c.strokeStyle=colors[1];c.lineWidth=Math.max(1.8,thick*.18);c.lineCap='round';c.stroke();

  // Trailing elemental sparks along the sweep arc
  for(let k=0;k<7;k++){
    const u=.22+.76*(k/6),ang=mix(start,end,u)+(k%2?.05:-.05);
    const drift=(p*26)*(k%3+1)*.45;
    const x=(rx+drift)*Math.cos(ang),y=(ry+drift*.7)*Math.sin(ang);
    const sz=(1.8+(k%3)*1.3)*fade;
    c.fillStyle=k%2?colors[1]:colors[2];
    c.beginPath();c.arc(x,y,sz,0,Math.PI*2);c.fill();
  }
  c.restore();
}

function drawVictoryThrust(c,thrust,age,colors){
  const dur=.22;
  if(!thrust||age<0||age>dur)return;
  const p=age/dur,fade=1-ease((p-.25)/.75);
  if(fade<=.01)return;
  const [x0,y0,x1,y1,thick]=thrust;
  const dx=x1-x0,dy=y1-y0,len=Math.hypot(dx,dy),ang=Math.atan2(dy,dx);
  const reach=len*ease(Math.min(1,p*2.1)),tail=len*ease(Math.max(0,(p-.18)/.82))*.45;
  c.save();
  c.translate(x0,y0);c.rotate(ang);
  // Tapered piercing spear jet cone
  const g=c.createLinearGradient(tail,0,reach,0);
  g.addColorStop(0,colors[0]+'00');g.addColorStop(.55,colors[0]);g.addColorStop(.92,colors[1]);g.addColorStop(1,'#ffffff');
  c.globalAlpha*=fade*.78;
  c.fillStyle=g;
  c.beginPath();
  c.moveTo(tail,0);
  c.lineTo(mix(tail,reach,.72),-thick*.48*fade);
  c.lineTo(reach+14,0);
  c.lineTo(mix(tail,reach,.72),thick*.48*fade);
  c.closePath();c.fill();
  // Twin sonic shockwave ellipses pierced by the spear shaft
  for(const [pos,rad,alpha] of [[.58,thick*1.35,.72],[.82,thick*.92,.90]]){
    c.save();c.translate(reach*pos,0);c.scale(.28,1);
    c.globalAlpha*=fade*alpha;c.strokeStyle=colors[1];c.lineWidth=1.5+2.2*fade;
    c.beginPath();c.arc(0,0,rad*(.65+.45*p),0,Math.PI*2);c.stroke();
    c.restore();
  }
  c.restore();
}

function drawVictorySnowBurst(c,t){
  for(const [beat,ox,oy,dir] of [[1.30,-238,-326,-1],[1.66,185,-145,1]]){
    const age=(t-beat)/.52;if(age<0||age>=1)continue;
    const fade=1-age;
    c.save();c.globalAlpha*=fade*.92;
    for(let j=0;j<18;j++){
      const vx=dir*(38+j*11)*age+(j%5-2)*14*age;
      const vy=-(34+(j%4)*16)*age+96*age*age;
      const x=ox+vx,y=oy+vy,sz=2.2+(j%3)*1.2;
      c.save();c.translate(x,y);c.rotate(dir*(age*3.4+j*.7));
      c.fillStyle=j%3?'#e6f8ff':'#ffffff';
      c.beginPath();c.moveTo(0,-sz*1.4);c.lineTo(sz,0);c.lineTo(0,sz*1.4);c.lineTo(-sz,0);c.closePath();c.fill();
      c.restore();
    }
    c.restore();
  }
}

function drawVictoryFinisherImpact(c,id,cfg,t){
  const age=t-cfg.lockTime;
  if(age<0||age>.75)return;
  const p=age/.75,fade=(1-p)**1.5,e=ease(Math.min(1,age/.42));
  const [c0,c1,c2]=cfg.colors;

  if(id==='wusong'){
    // Twin-saber X-clash metallic star flash right over the crossed blades
    if(age>.46)return;
    const f=1-age/.46;
    c.save();c.translate(0,-305);c.globalAlpha*=f*.92;
    for(const ang of [-.62,.62,0,Math.PI*.5]){
      const len=(ang===0||ang>1?54:118)*(.45+.55*ease(age/.18));
      c.save();c.rotate(ang);
      const g=c.createLinearGradient(-len,0,len,0);
      g.addColorStop(0,c0+'00');g.addColorStop(.5,c1);g.addColorStop(1,c0+'00');
      c.strokeStyle=g;c.lineWidth=(ang===0||ang>1?2.4:4.2)*f;
      c.beginPath();c.moveTo(-len,0);c.lineTo(len,0);c.stroke();
      c.restore();
    }
    c.restore();
    return;
  }

  // Ground shockwave ring + rising elemental dust/sparks at the planted weapon or stance center
  const px=cfg.plantX;
  c.save();c.translate(px,-4);
  c.save();c.scale(1,.22);
  c.globalAlpha*=fade*.78;
  c.strokeStyle=c1;c.lineWidth=1.5+3.5*fade;
  c.beginPath();c.arc(0,0,34+155*e,0,Math.PI*2);c.stroke();
  c.strokeStyle=c0;c.lineWidth=1+2*fade;
  c.beginPath();c.arc(0,0,18+98*e,0,Math.PI*2);c.stroke();
  c.restore();

  // Rising motes / dust puffs
  c.globalAlpha*=fade*.82;
  for(let i=0;i<12;i++){
    const side=i%2?1:-1,spread=(18+(i>>1)*19)*e*side;
    const lift=-(16+(i%4)*18)*e+18*p*p;
    const r=(2.2+(i%3)*1.2)*fade;
    c.fillStyle=i%3===0?c1:i%2?c0:c2;
    c.beginPath();c.arc(spread,lift,r,0,Math.PI*2);c.fill();
  }
  c.restore();
}

function drawVictoryAmbientMotes(c,id,cfg,t){
  const [c0,c1]=cfg.colors;
  c.save();
  for(let i=0;i<10;i++){
    const phase=((t*.26+i*.137)%1);
    const sway=Math.sin(t*1.6+i*1.9)*24;
    const x=((i*73)%320-160)+sway;
    const y=id==='linchong'?-520+phase*510:-24-phase*460;
    const a=Math.sin(phase*Math.PI)*.55;
    c.globalAlpha=a;
    c.fillStyle=i%2?c1:c0;
    const r=1.4+(i%3)*.85;
    c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();
  }
  c.restore();
}

function paintVictoryHero(c,run,t,x,feet,scale,alpha){
  const asset=run.image,id=run.hero.id;
  if(!asset.atlas?.naturalWidth||!asset.frames?.length)return;
  const st=victoryBeatState(id,t),{cfg,cur,prev,idx,age}=st;
  const unit=asset.height/(asset.refHeight||asset.height),drawScale=scale*unit;
  const full=!run.compact&&!reducedMotion.matches;

  c.save();
  c.translate(x,feet);
  c.scale(drawScale,drawScale);
  c.globalAlpha*=alpha;

  // Entry landing dust puff at t = 0.08..0.46s
  if(full&&t>.05&&t<.48){
    const ep=(t-.05)/.43,ef=1-ep;
    c.save();c.globalAlpha*=ef*.45;c.fillStyle=cfg.colors[1];
    for(let k=0;k<8;k++){
      const sgn=k%2?1:-1,dx=sgn*(20+k*14)*ease(ep),dy=-4-ep*18;
      c.beginPath();c.arc(dx,dy,(3+k%3)*ef,0,Math.PI*2);c.fill();
    }
    c.restore();
  }

  // Whole-body foot-anchored kinematics (preserves 100% painted anatomy without waist tearing)
  c.save();
  c.translate(st.dx,st.dy);
  c.rotate(st.lean*victoryRad);
  c.scale(st.sx,st.sy);

  const flowStep=!cur.arc&&!cur.thrust&&idx>0&&cur.f-prev.f===1&&idx>=6;
  if(full&&idx>0&&cur.blend>0){
    if(flowStep&&age<cur.blend){
      // Adjacent optical-flow gesture frames share stationary weapon geometry and cross-dissolve seamlessly.
      const mixU=ease(age/cur.blend);
      drawAtlasFrame(c,asset.atlas,asset.frames[prev.f],1-mixU);
      drawAtlasFrame(c,asset.atlas,asset.frames[st.frameIndex],mixU);
    }else{
      if(age<.034){
        const ghostFade=1-ease(age/.034);
        c.save();
        c.globalCompositeOperation='lighter';
        c.translate((prev.dx-cur.dx)*.22,(prev.dy-cur.dy)*.22);
        drawAtlasFrame(c,asset.atlas,asset.frames[prev.f],ghostFade*.14);
        c.restore();
      }
      drawAtlasFrame(c,asset.atlas,asset.frames[st.frameIndex],1);
    }
  }else{
    drawAtlasFrame(c,asset.atlas,asset.frames[st.frameIndex],1);
  }
  if(st.idleBlend>.01&&st.idleAlt!==st.frameIndex){
    drawAtlasFrame(c,asset.atlas,asset.frames[st.idleAlt],st.idleBlend);
  }

  // Painted weapon slash/smear arcs across active and recent beats
  if(full){
    for(let b=Math.max(0,idx-1);b<=idx;b++){
      const beat=cfg.beats[b];
      if(beat.arc)drawVictorySlashArc(c,beat.arc,t-beat.t,cfg.colors);
      if(beat.thrust)drawVictoryThrust(c,beat.thrust,t-beat.t,cfg.colors);
    }
    if(id==='linchong')drawVictorySnowBurst(c,t);
  }
  c.restore();

  if(full){
    drawVictoryFinisherImpact(c,id,cfg,t);
    drawVictoryAmbientMotes(c,id,cfg,t);
  }
  c.restore();
}
