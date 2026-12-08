const sfxBuffers=new Map(),sfxLoads=new Map(),playingSfx=new Set();
const sfxLevels={swish_light:.25,swish_heavy:.36,hit_blunt:.80,hit_slash:.76,hit_pierce:.72,
  hit_magic:.72,sub_boom:.53,ground_thud:.53,super_freeze:.68,ko_gong:.86,counter_sting:.49,
  kiai_strike:.61,kiai_super:.76,groan_ko:.65};
const weaponSounds={wukong:'hit_blunt',bajie:'hit_blunt',shaseng:'hit_slash',guanyu:'hit_slash',
  wusong:'hit_slash',linchong:'hit_pierce',zhaoyun:'hit_pierce',tangseng:'hit_magic'};
// Swing air, striking resonance, recovery in seconds, then an optional single reflected tap.
const weaponMix={
  wukong: {air:1450,ring:540, tail:.092,tap:0,    wet:0},    // hollow staff crack
  guanyu: {air:900, ring:870, tail:.148,tap:.034,wet:.14}, // broad, heavy iron blade
  bajie:  {air:1180,ring:1710,tail:.130,tap:.041,wet:.33}, // rattling rake teeth
  shaseng:{air:2340,ring:1420,tail:.112,tap:.023,wet:.17}, // curved spade edge
  tangseng:{air:3210,ring:2460,tail:.238,tap:.049,wet:.22}, // ringing pilgrim staff
  wusong: {air:4590,ring:3260,tail:.084,tap:.028,wet:.27}, // paired quick blades
  linchong:{air:5570,ring:4110,tail:.071,tap:0,   wet:0},   // short spear-point snap
  zhaoyun:{air:2980,ring:2190,tail:.111,tap:.021,wet:.19}  // silver spear shaft
};
const sfxMasterGain=.70;
let sfxBus,sfxOutput,sfxEpoch=0;
function unlockAudio(){
  if(!sound)return;
  try{
    if(!ctx){
      ctx=new (window.AudioContext||window.webkitAudioContext)();
      const limiter=ctx.createDynamicsCompressor();
      limiter.threshold.value=-7;limiter.knee.value=6;limiter.ratio.value=8;
      limiter.attack.value=.003;limiter.release.value=.10;
      sfxBus=ctx.createGain();sfxOutput=ctx.createGain();sfxOutput.gain.value=sfxMasterGain;
      sfxBus.connect(limiter).connect(sfxOutput).connect(ctx.destination);
    }
    if(ctx.state!=='running')ctx.resume().catch(()=>{});
    for(const [name,encoded] of Object.entries(SFX_BANK)){
      if(sfxLoads.has(name))continue;
      const bytes=Uint8Array.from(atob(encoded),ch=>ch.charCodeAt(0));
      const load=ctx.decodeAudioData(bytes.buffer).then(buffer=>{
        sfxBuffers.set(name,buffer);return buffer;
      }).catch(()=>{sfxLoads.delete(name);return null});
      sfxLoads.set(name,load);
    }
  }catch{/* Browsers without Web Audio still run the match. */}
}
for(const event of ['pointerdown','pointerup','keydown'])window.addEventListener(event,unlockAudio,{once:true,capture:true});
const vocalRates={wukong:1.08,guanyu:.86,bajie:.86,shaseng:.86,tangseng:1,wusong:.86,linchong:1.08,zhaoyun:1.08};
const heroCuesPlaying=new Set();
function stopMoveAudio(m){
  if(!m)return;
  m.audioClosed=true;
  for(const cue of heroCuesPlaying)if(cue.move===m)cue.stop();
  if(m.frame?.mode!=='done')for(const src of playingSfx)if(src.move===m)src.stop();
}
function stopAllSfx(){
  sfxEpoch++;
  for(const src of playingSfx)src.stop();
  for(const cue of heroCuesPlaying){
    if(cue.move.dragCue===cue)cue.move.dragCue=null;
    cue.stop();
  }
}
function shapeWeaponSample(audio,src,volume,profile,name,move){
  const swing=name.startsWith('swish_'),now=audio.currentTime;
  const force=move.counter?1:(move.kind===2||move.ko)?0.8:move.kind===1?0.34:0;
  const level=sfxLevels[name]*(.79+.16*force);
  const tail=(swing?.095:profile.tail)*(move.counter?1.16:1+.72*force);
  const air=audio.createBiquadFilter(),ring=audio.createBiquadFilter();
  air.type='lowpass';air.Q.value=.58;
  const cutoff=swing?profile.air*(1.38+.34*force):5800+2300*force;
  air.frequency.setValueAtTime(cutoff,now);
  air.frequency.exponentialRampToValueAtTime(swing?profile.air*.61:profile.ring*(1.21+.36*force),now+tail);
  ring.type='peaking';ring.Q.value=swing?1.15:1.9;
  const resonance=(swing?profile.air:profile.ring)*(1-.14*force);
  ring.frequency.setValueAtTime(move.counter?resonance*1.7:resonance,now);
  ring.frequency.exponentialRampToValueAtTime(resonance,now+.034);
  ring.gain.value=(swing?3.0:2.8)+force*1.8;
  src.connect(air).connect(ring).connect(volume);
  const nodes=[air,ring];
  if(profile.tap){
    const echo=audio.createDelay(.1),wet=audio.createGain();
    echo.delayTime.value=profile.tap*(swing?.78:1);
    wet.gain.value=profile.wet*(swing?.76:1);
    ring.connect(echo).connect(wet).connect(volume);
    nodes.push(echo,wet);
  }
  volume.gain.setValueAtTime(level,now);
  volume.gain.setValueAtTime(level,now+(swing?tail*.38:.015+.009*force));
  volume.gain.exponentialRampToValueAtTime(level*.10,now+tail);
  volume.gain.exponentialRampToValueAtTime(.0001,now+tail*1.65);
  return nodes;
}
function playSfx(name,side,move){
  if(!sound||!sfxBus||document.hidden)return;
  const deadline=performance.now()+85,epoch=sfxEpoch;
  function start(buffer){
    if(!buffer||ctx.state!=='running'||!sound||epoch!==sfxEpoch||move?.audioClosed||document.hidden||performance.now()>deadline)return;
    const src=ctx.createBufferSource(),volume=ctx.createGain();
    src.buffer=buffer;
    // A separate entropy source keeps variation out of the question and CPU random sequence.
    const voice=name==='groan_ko'||name.startsWith('kiai_');
    src.move=move;
    src.playbackRate.value=voice?vocalRates[HERO[side].id]:.96+.08*crypto.getRandomValues(new Uint16Array(1))[0]/65535;
    volume.gain.value=sfxLevels[name];
    const id=HERO[side].id;
    const normalWeapon=move&&!move.spell&&(name===weaponSounds[id]||name.startsWith('swish_'));
    const shape=normalWeapon?shapeWeaponSample(ctx,src,volume,weaponMix[id],name,move):[];
    if(name==='ground_thud'){
      // The same floor sample follows the body that actually landed, even during an opponent's super.
      const landing=ctx.createBiquadFilter(),spring=receiverMotion[id].bounce;
      landing.type='lowshelf';landing.frequency.value=235;landing.gain.value=(1-spring)*9;
      volume.gain.value*=.92+.20*(1-spring);
      src.connect(landing).connect(volume);shape.push(landing);
    }else if(!normalWeapon)src.connect(volume);
    const pan=ctx.createStereoPanner();
    pan.pan.value=name==='ko_gong'||name==='sub_boom'?0:side===1?.21:-.21;
    volume.connect(pan).connect(sfxBus);
    playingSfx.add(src);src.onended=()=>{playingSfx.delete(src);src.disconnect();for(const node of shape)node.disconnect();volume.disconnect();pan.disconnect()};
    src.start();
  }
  const buffer=sfxBuffers.get(name);
  if(buffer)start(buffer);else sfxLoads.get(name)?.then(start);
}
function heroAudioScore(id){
  const {times,duration}=ultimateScores[id],last=times.at(-1);
  switch(id){
    case 'wukong':return [[530,'shadow'],[830,'shadow'],[1090,'shadow'],[2120,'sageCry'],[2430,'quake']];
    case 'guanyu':return [[650,'jadeCall'],[1580,'storm'],[2100,'jadeRoar']];
    case 'bajie':return [[420,'swell'],[.60*duration,'tidalRise'],[last,'surf']];
    case 'shaseng':return [[420,'vortex'],[.64*duration,'whirlpool'],[last,'surf']];
    case 'tangseng':return [...monkChimeBeats.map((beat,i)=>[beat*duration,'chime',i]),[.62*duration,'lotusBell'],[last,'temple']];
    case 'wusong':return [...times.slice(0,-1).map(at=>[at,'blades']),[.58*duration,'tigerRoar'],[last,'blades']];
    case 'linchong':return [[.135*duration,'northwind'],[.65*duration,'leopardSnarl'],[last,'breach']];
    case 'zhaoyun':return [...times.slice(0,-1).flatMap(at=>[[at,'hooves'],[at,'standard']]),[.65*duration,'silverCry'],[last,'hooves'],[last,'standard']];
  }
}
function startHeroSound(m,id,kind,options={}){
  if(!sound||!sfxBus||ctx.state!=='running'||document.hidden||m.audioClosed)return;
  let cue;
  const finished=()=>heroCuesPlaying.delete(cue);
  cue=playHeroCue(ctx,id,kind,ctx.currentTime,sfxBus,{...options,onended:finished});
  cue.move=m;heroCuesPlaying.add(cue);
  return cue;
}
function renderMoveAudio(m,elapsed){
  // A move can be created after this animation frame's timestamp but before its callback.
  elapsed=Math.max(0,elapsed);
  const id=HERO[m.side].id,times=m.warp.hitStarts;
  const join=m.audioJoinAt||0;
  const fresh=(at,window)=>elapsed>=at&&elapsed-at<window&&(join<=at||at===0&&join<85);
  while(m.nextSwish<times.length&&elapsed>=times[m.nextSwish]-75){
    const n=m.nextSwish++,heavy=n===times.length-1&&(m.kind>=2||m.ko);
    if(fresh(times[n]-75,63))playSfx(heavy?'swish_heavy':'swish_light',m.side,m);
  }
  if(!m.voiceStrike&&!m.spell&&(m.counter||m.kind===2)&&elapsed>=times[0]){
    m.voiceStrike=true;if(fresh(times[0],95))playSfx('kiai_strike',m.side,m);
  }
  if(m.ko&&!m.voiceGroan&&elapsed>=m.warp.releaseAt){
    m.voiceGroan=true;if(fresh(m.warp.releaseAt,95))playSfx('groan_ko',1-m.side,m);
  }
  if(!m.spell)return;
  if(!m.heroAudio){
    if(fresh(0,100))playSfx('kiai_super',m.side,m);
    const score=ultimateScores[id];
    m.heroAudio=heroAudioScore(id).map(([at,kind,index])=>{
      // All released notes occur at or before the final hit. The next hit's real
      // start already includes the freeze and every preceding hitstop.
      const n=score.times.findIndex(hit=>hit>=at);
      return {at,kind,index,real:times[n]-(score.times[n]-at)};
    });
    m.audioNote=0;
  }
  const anim=m.frame.animMs;
  if(id==='guanyu'){
    if(anim>=260&&anim<780){
      if(!m.dragCue)m.dragCue=startHeroSound(m,id,'drag',{duration:(780-anim)/1000});
    }else if(m.dragCue){m.dragCue.stop();m.dragCue=null}
  }
  while(m.audioNote<m.heroAudio.length&&anim>=m.heroAudio[m.audioNote].at){
    const {real,kind,index}=m.heroAudio[m.audioNote++];
    if(fresh(real,95))startHeroSound(m,id,kind,{index,strength:kind==='chime'?.46+.0675*index:1});
  }
}
function paintAudioButton(){
  const button=$('#audio');button.textContent=sound?'音效开':'音效关';button.setAttribute('aria-pressed',String(sound));
}
try{sound=localStorage.getItem('shanhai-sound')!=='0'}catch{}
paintAudioButton();
$('#audio').onclick=()=>{
  sound=!sound;
  try{localStorage.setItem('shanhai-sound',sound?'1':'0')}catch{}
  if(sound)unlockAudio();
  if(sfxOutput)sfxOutput.gain.setValueAtTime(sound?sfxMasterGain:0,ctx.currentTime);
  if(!sound)stopAllSfx();
  paintAudioButton();
};
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopAllSfx()});
