// Each director owns the spatial choreography through its final recovery frame.
const HERO_SUPERS=Object.create(null);
const CINE_PAINT=Object.create(null);
function primeCinePaint(id){
  if(!CINE_URLS[id]||CINE_PAINT[id])return;
  const im=new Image();im.decoding='async';im.src=CINE_URLS[id];CINE_PAINT[id]=im;
  im.decode().then(()=>{
    const warm=HERO_SUPERS[id]?.warmWater;
    if(warm){if(window.requestIdleCallback)window.requestIdleCallback(warm,{timeout:450});else setTimeout(warm,0)}
  }).catch(()=>{if(CINE_PAINT[id]===im)delete CINE_PAINT[id]});
}
const openingEnd=440;
// Horizontal face positions after orienting each painting for the left player.
const openingFaces={wukong:.222,guanyu:.234,bajie:.322,tangseng:.50,
  wusong:.442,linchong:.224,zhaoyun:.405};
function openingAura(c,m,ms,w,h){
  const x=homeX(m.side),y=homeFeet(m.side),radius=Math.min(w*.17,h*.42),u=cap(ms/380);
  c.save();c.strokeStyle='#f8d191';c.lineWidth=1.5;
  for(let i=0;i<2;i++){
    const r=radius*(.36+.64*u)*(1-i*.14);
    c.globalAlpha=.9-i*.24;c.beginPath();c.ellipse(x,y-h*.03,r,r*.20,0,0,TAU);c.stroke();
  }
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4+u*.22,ex=x+Math.cos(a)*radius,ey=y-h*.03+Math.sin(a)*radius*.2;
    c.beginPath();c.moveTo(ex-4,ey);c.lineTo(ex+4,ey+1);c.stroke();
    if(i%2===0){c.beginPath();c.moveTo(ex,ey);c.lineTo(mix(ex,x,.48)+6,y-h*.20);c.lineTo(x,y-h*.53);c.stroke()}
  }
  c.restore();
}
function paintedOpening(c,m,ms,w,h){
  const hero=HERO[m.side],im=CINE_PAINT[hero.id],quiet=reducedMotion.matches;
  if(!quiet&&ms<COMBAT_TIMING.superFreeze)openingAura(c,m,ms,w,h);
  if(ms<20||ms>=openingEnd)return;
  const reveal=quiet?1:Math.min(ease((ms-20)/76),ease((openingEnd-ms)/78));
  const push=quiet?0:cap((ms-20)/(openingEnd-20));
  const band=h*.66,top=(h-band)/2,slant=h*.035;
  c.save();
  if(m.side){c.translate(w,0);c.scale(-1,1)}
  c.beginPath();c.rect(0,0,w*reveal,h);c.clip();
  c.beginPath();c.moveTo(0,top+slant);c.lineTo(w,top-slant);
  c.lineTo(w,top+band-slant);c.lineTo(0,top+band+slant);c.closePath();c.clip();
  c.fillStyle='#18141c';c.fillRect(0,0,w,h);
  if(im?.naturalWidth){
    const ih=im.naturalHeight,iw=im.naturalWidth;
    const scale=Math.max(w/iw,band/ih)*(1+.055*push);
    const sw=w/scale,sh=band/scale,overflow=Math.max(0,iw-sw);
    const pan=hero.id==='shaseng'?overflow*.72:openingFaces[hero.id]*iw-sw*(hero.id==='zhaoyun'?.375:.30);
    const sx=Math.max(0,Math.min(overflow,pan+(quiet?0:(1-reveal)*sw*.045)));
    c.save();
    c.transform(1,-2*slant/w,0,1,0,top+slant);
    const flipped=hero.id==='zhaoyun'||hero.id==='wusong';
    if(flipped){c.translate(w,0);c.scale(-1,1)}
    c.drawImage(im,flipped?iw-sx-sw:sx,(ih-sh)*.47,sw,sh,0,0,w,band);
    c.restore();
  }
  const wash=c.createLinearGradient(w*.43,0,w,0);
  wash.addColorStop(0,'rgba(12,10,16,0)');wash.addColorStop(.6,'rgba(12,10,16,.52)');wash.addColorStop(1,'rgba(12,10,16,.78)');
  c.fillStyle=wash;c.fillRect(0,0,w,h);
  for(const [offset,width,color] of [[1,2.4,'#f4d590'],[4,.9,'#bd8e4c']]){
    c.strokeStyle=color;c.lineWidth=width;
    for(const y of [top+offset,top+band-offset]){
      c.beginPath();c.moveTo(0,y+slant);c.lineTo(w,y-slant);c.stroke();
    }
  }
  c.restore();
  // Keep the title and seal legible after mirroring the landscape for P2.
  const tx=w*(m.side?.245:.755),ty=top+band*.54,fs=Math.min(80,w*.096,band*.39);
  const jolt=quiet?0:Math.sin((ms-20)*.083)*Math.max(0,1-(ms-20)/140)*fs*.045;
  c.save();c.globalAlpha=reveal;
  c.translate(tx+(m.side?1:-1)*(1-reveal)*fs*.22+jolt,ty);c.rotate(-Math.PI/36);
  c.textAlign='center';c.textBaseline='middle';c.lineJoin='round';
  c.font='700 '+fs+'px "Xingkai SC","Kaiti SC",KaiTi,"Songti SC",serif';
  const gold=c.createLinearGradient(0,-fs*.52,0,fs*.5);
  gold.addColorStop(0,'#fff2ce');gold.addColorStop(.52,'#ffdc8e');gold.addColorStop(1,'#cb9143');
  c.strokeStyle='#2c1d16';c.lineWidth=Math.max(2,fs*.065);c.strokeText(hero.spell,0,0,w*.435);
  c.fillStyle=gold;c.fillText(hero.spell,0,0,w*.435);
  const seal=Math.max(13,fs*.41),sx=Math.min(w*.155,fs*1.44),sy=fs*.43;
  c.translate(sx,sy);c.fillStyle='#9e2d23';c.fillRect(0,0,seal,seal);
  c.strokeStyle='#e3a57c';c.lineWidth=.9;c.strokeRect(1.5,1.5,seal-3,seal-3);
  c.fillStyle='#ffe3bd';c.font='bold '+seal*.7+'px "Kaiti SC",KaiTi,serif';
  c.fillText('武',seal/2,seal*.52);c.restore();
}
// The monk's painter and instrument use the same nine release beats.
const monkChimeBeats=[.176,.198,.224,.262,.29,.318,.348,.378,.405];
const cueNoise=new WeakMap();
function playHeroCue(audio,id,kind,when,output=audio.destination,options={}){
  const base=when??audio.currentTime, group=audio.createGain(), sources=new Set();
  const strength=options.strength??1;
  group.gain.value=strength;group.connect(output);
  function schedule(src,chain,delay,duration){
    const start=base+delay;
    for(let i=1;i<chain.length;i++)chain[i-1].connect(chain[i]);
    src.connect(chain[0]);chain.at(-1).connect(group);
    sources.add(src);
    src.onended=()=>{
      src.disconnect();chain.forEach(node=>node.disconnect());sources.delete(src);
      if(!sources.size){group.disconnect();options.onended?.()}
    };
    src.start(start);src.stop(start+duration);
  }
  function envelope(delay,seconds,level,attack){
    const g=audio.createGain(),t=base+delay;
    g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(level,t+seconds*attack);
    g.gain.exponentialRampToValueAtTime(.0001,t+seconds);
    return g;
  }
  function tone(type,hz,to,seconds,level,delay=0){
    const o=audio.createOscillator(),t=base+delay;
    o.type=type;o.frequency.setValueAtTime(hz,t);o.frequency.exponentialRampToValueAtTime(to,t+seconds);
    schedule(o,[envelope(delay,seconds,level,Math.min(.06,.008/seconds))],delay,seconds);
  }
  function air(hz,to,seconds,level,delay=0,attack=.14,q=.82){
    if(!cueNoise.has(audio)){
      const b=audio.createBuffer(1,audio.sampleRate,audio.sampleRate),d=b.getChannelData(0);
      let seed=4927;
      for(let i=0;i<d.length;i++){seed=(1664525*seed+1013904223)>>>0;d[i]=seed/2147483648-1}
      cueNoise.set(audio,b);
    }
    const s=audio.createBufferSource(),f=audio.createBiquadFilter(),t=base+delay;
    s.buffer=cueNoise.get(audio);s.loop=true;
    f.type='bandpass';f.Q.value=q;
    f.frequency.setValueAtTime(hz,t);f.frequency.exponentialRampToValueAtTime(to,t+seconds);
    schedule(s,[f,envelope(delay,seconds,level,attack)],delay,seconds);
  }
  // A pitched throat with a moving mouth resonance, a sustained vowel and a rough tail.
  function throat(seconds,pitches,formants,level,delay=0){
    const src=audio.createOscillator(),mouth=audio.createBiquadFilter(),gain=audio.createGain();
    const t=base+delay;
    src.type='sawtooth';mouth.type='bandpass';mouth.Q.value=1.35;
    for(const [i,f] of pitches.entries()){
      const at=t+seconds*i/(pitches.length-1);
      if(i===0){src.frequency.setValueAtTime(f,at);mouth.frequency.setValueAtTime(formants[i],at)}
      else{src.frequency.exponentialRampToValueAtTime(f,at);mouth.frequency.exponentialRampToValueAtTime(formants[i],at)}
    }
    gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(level,t+.033);
    gain.gain.exponentialRampToValueAtTime(level*.70,t+seconds*.63);
    gain.gain.exponentialRampToValueAtTime(.0001,t+seconds);
    schedule(src,[mouth,gain],delay,seconds);
  }
  // Old offline recorders use draw / strike / heavy. They render into their own destination.
  const aliases={
    wukong:['shadow','shadow','quake'],guanyu:['drag','jadeCall','jadeRoar'],
    bajie:['swell','swell','surf'],shaseng:['vortex','vortex','surf'],
    tangseng:['chime','chime','temple'],wusong:['blades','blades','blades'],
    linchong:['northwind','northwind','breach'],zhaoyun:['hooves','hooves','standard']
  };
  const legacy=['draw','strike','heavy'].indexOf(kind);
  if(legacy>=0)kind=aliases[id]?.[legacy];
  switch(kind){
    case 'sageCry':
      throat(.14,[146,275,160],[660,1040,480],.69);
      throat(.25,[205,380,185],[810,1380,590],.74,.108);
      air(2280,650,.17,.32,.16);break;
    case 'tigerRoar':
      throat(.51,[59,89,75,44],[285,553,432,162],1.10);
      throat(.40,[39,51,42],[176,273,139],.84,.025);
      air(2090,430,.37,.88,.021,.14,1.12);
      throat(.16,[64,45,35],[328,202,113],.55,.385);break;
    case 'leopardSnarl':
      for(const [d,span,pitch] of [[0,.113,130],[.109,.15,146],[.242,.23,114]]){
        throat(span,[pitch,pitch*1.21,pitch*.63],[680,1080,440],.85,d);
        air(3170,790,span,.69,d,.1,1.60);
      }
      break;
    case 'silverCry':
      throat(.49,[144,246,388,309,143],[610,1080,1770,1330,510],.79);
      throat(.38,[218,368,523,258],[1060,1740,2190,950],.41,.050);
      air(4170,1460,.33,.42,.033,.24,1.5);break;
    case 'shadow':
      air(1350,8200,.15,.63,0,.19);tone('triangle',930,128,.12,.19);
      air(800,180,.18,.48,.047);break;
    case 'quake':
      tone('sine',142,33,.62,.49);air(1250,95,.62,.82,0,.04);
      for(const d of [.037,.102,.183,.296])air(4600,420,.135,.44,d,.025);
      break;
    case 'drag':{
      const span=options.duration??.52;
      air(2300,6600,span,.82,0,.25,1.4);
      for(let i=0;i*.046<span-.004;i++){
        const d=i*.046,life=Math.min(.051,span-d);
        tone('triangle',1650+(i*739)%3700,1100+(i*527)%2300,life,.070,d);
        air(6900,3200,life,.49,d,.08);
      }
      break;
    }
    case 'jadeCall':
      throat(.52,[108,218,190,86],[440,970,730,284],.85);
      throat(.48,[56,97,81,45],[236,460,340,156],.61,.018);
      air(920,2570,.19,.35,0,.22);break;
    case 'jadeRoar':
      throat(.69,[89,148,155,89,54],[389,668,839,384,165],1.02);
      throat(.62,[43,76,68,40],[228,396,310,178],.78,.023);
      air(1750,350,.54,.61,.026,.16);break;
    case 'dragon': // Earlier offline recorders request the original wind bed by name.
    case 'storm':
      air(360,4300,.67,.88,0,.33);air(1900,175,.60,.75,.068,.18);
      tone('sine',112,46,.48,.29,.052);tone('triangle',610,138,.50,.105);break;
    case 'swell':
      air(140,700,.74,.99,0,.34);air(490,1700,.62,.55,.095,.3);
      tone('sine',96,54,.59,.28);break;
    case 'tidalRise':
      air(390,1930,.39,.88,0,.40,1.10);air(3330,930,.29,.72,.113,.19);
      tone('sine',77,116,.28,.22);break;
    case 'vortex':
      for(const [d,hz] of [[0,230],[.16,420],[.34,650]]){
        air(hz,hz*3.2,.42,.73,d,.36,1.3);tone('sine',hz*.43,hz*.23,.31,.095,d);
      }
      break;
    case 'surf':
      air(id==='bajie'?830:1460,115,.71,.99,0,.045);
      air(5400,950,.53,.72,.03,.10);tone('sine',id==='bajie'?129:104,36,.42,.40);
      break;
    case 'whirlpool':
      for(const [d,hz] of [[0,780],[.089,1080],[.196,1510]]){
        air(hz,hz*.26,.25,.84,d,.22,1.7);tone('sine',hz*.28,hz*.089,.14,.13,d);
      }
      break;
    case 'lotusBell':
      for(const [d,root] of [[0,824],[.095,1235]]){
        [1,2.42,3.77].forEach((r,i)=>tone('sine',r*root,r*root*.997,.48-.074*i,.24/(1+i),d));
      }
      break;
    case 'chime':{
      const root=[1190,1325,1410,1250,1480,1580,1380,1690,1850][options.index??0];
      [1,2.42,3.77].forEach((r,i)=>tone('sine',r*root,r*root*.998,.35-.052*i,.18/(1+i)));
      break;
    }
    case 'temple':
      [1,1.51,2.38,3.89,5.31].forEach((r,i)=>tone('sine',173*r,170*r,.88-.065*i,.34/(1+i)));
      air(2700,430,.063,.39);break;
    case 'blades':
      air(890,7600,.135,.68,0,.26,1.3);air(6700,1070,.145,.67,.052,.17,1.7);
      tone('triangle',2860,860,.13,.093,.046);break;
    case 'northwind':
      air(370,1850,1.04,.82,0,.42);air(1500,850,.89,.56,.14,.38,2.6);break;
    case 'breach':
      air(8100,340,.19,.97,0,.018);tone('triangle',1560,67,.18,.26);
      air(950,150,.39,.63,.062);break;
    case 'hooves':
      for(const [d,weight] of [[0,1],[.048,.66],[.121,.90],[.152,.57]]){
        tone('triangle',163,48,.083,.28*weight,d);air(2200,270,.072,.66*weight,d,.045);
      }
      break;
    case 'standard':
      for(const d of [0,.055,.104])air(1800,5700,.074,.51,d,.10);
      tone('triangle',1930,580,.057,.15,.014);break;
  }
  if(!sources.size)group.disconnect();
  return {stop(){
    group.disconnect();
    for(const src of sources)src.stop(audio.currentTime);
  }};
}
