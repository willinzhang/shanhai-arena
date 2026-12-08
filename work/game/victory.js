// The same timeline drives character motion, camera framing, crest bloom, medal impact and multi-beat sound.
const victoryLayer=$('#victory'),victoryCanvas=$('#victoryFilm'),victoryPen=victoryCanvas.getContext('2d');
const victoryCache=new Map(),victoryMedal=new Image();
victoryMedal.src=VICTORY_ART.seal;
let victoryRun=null;

function prepareVictory(id){
  if(victoryCache.has(id))return victoryCache.get(id);
  if(victoryCache.size>=3)victoryCache.delete(victoryCache.keys().next().value);
  const asset=VICTORY_ART[id];
  const load=src=>{const image=new Image();image.decoding='async';image.src=src;return image};
  const arms=(asset.arms||[]).map(a=>({...a,image:load(a.image),hand:a.hand?load(a.hand):null}));
  if(asset.arm)arms.push({image:load(asset.arm),hand:asset.hand?load(asset.hand):null,
    elbowX:asset.elbowX,elbowY:asset.elbowY,weaponIndex:0});
  const film={
    ...asset,
    atlas:asset.sheet?load(asset.sheet):null,
    arms,
    body:asset.body?load(asset.body):null,
    hand:!arms.length&&asset.hand?load(asset.hand):null,
    weapons:(asset.weapons||[]).map(w=>({...w,image:w.image?load(w.image):null})),
    ready:false,
    decode:()=>ready
  };
  const layers=[film.atlas,film.body,film.hand,...arms.flatMap(a=>[a.image,a.hand]),...film.weapons.map(w=>w.image)].filter(Boolean);
  const ready=Promise.all(layers.map(image=>image.decode())).then(()=>{
    film.bounds=victoryBounds(film,id);
    // Adjacent windows overlap the current pose so the lens tracks smoothly without clipping any weapon extremity.
    film.framing=Array.from({length:14},(_,i)=>victoryBounds(film,id,Math.max(0,(i-1)*.2),Math.min(2.65,(i+1)*.2)));
    film.finalBounds=victoryBounds(film,id,2.30,2.65);
    film.ready=true;
  });
  ready.catch(()=>{if(victoryCache.get(id)===film)victoryCache.delete(id)});
  victoryCache.set(id,film);
  return film;
}

function dismissVictory(complete=false){
  const run=victoryRun;if(!run)return;
  victoryRun=null;cancelAnimationFrame(run.raf);clearTimeout(run.timer);
  for(const cue of run.cues)cue.stop();
  fighters[run.side].classList.remove('victory-origin');
  $('#victoryLoad').hidden=true;$('#retryVictory').onclick=null;
  if(victoryLayer.open)victoryLayer.close();
  if(complete)run.done?.();
}
$('#skipVictory').onclick=()=>dismissVictory(true);
victoryLayer.addEventListener('cancel',e=>{e.preventDefault();dismissVictory(true)});

function victoryFanfare(run){
  if(!sound||ctx?.state!=='running')return;
  const gain=ctx.createGain();gain.connect(sfxBus);playVictoryChord(ctx,ctx.currentTime,gain);
  run.cues.push({stop:()=>gain.disconnect()});
}

function playVictoryChord(audio,start,output=audio.destination){
  // Crisp percussive seal impact + warm heroic pentatonic brass/bell swell
  for(const [delay,hz,len,gain,type] of [
    [0,73.4,.32,.11,'triangle'],
    [0,146.8,.36,.075,'triangle'],
    [.03,293.7,.42,.048,'sine'],
    [.09,440,.44,.044,'sine'],
    [.17,587.3,.62,.052,'sine'],
    [.24,880,.58,.032,'sine'],
    [.24,369.99,.54,.028,'sine']
  ]){
    const o=audio.createOscillator(),g=audio.createGain(),t=start+delay;
    o.type=type;o.frequency.value=hz;
    g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(gain,t+.016);
    g.gain.exponentialRampToValueAtTime(.0001,t+len);o.connect(g).connect(output);o.start(t);o.stop(t+len+.01);
  }
}

function triggerVictoryAudio(run,clock,quiet){
  if(quiet||!sound||ctx?.state!=='running'||!sfxBus)return;
  const cues=victoryChoreo[run.hero.id]?.cues||[];
  while(run.cueIdx<cues.length&&clock>=cues[run.cueIdx][0]){
    const [,kind]=cues[run.cueIdx++];
    run.swishes++;
    if(SFX_BANK?.[kind]){
      playSfx(kind,run.side,null);
    }else{
      const cue=playHeroCue(ctx,run.hero.id,kind,ctx.currentTime,sfxBus,{strength:.46,duration:.38});
      if(cue)run.cues.push(cue);
    }
  }
}

function victoryStamp(c,x,y,size,t){
  if(t<2.39||!victoryMedal.naturalWidth)return;
  const u=t-2.39;
  const scale=sample([[0,1.92],[.24,.91],[.36,1.07],[.55,1]],u);
  const arrive=ease(u/.24);
  c.save();c.translate(x,y-(1-arrive)*size*.34);
  c.rotate(-.24*(1-arrive)-.055);c.scale(scale*(.45+.55*arrive),scale);c.globalAlpha=cap(u/.14);
  const aspect=victoryMedal.naturalWidth/victoryMedal.naturalHeight;
  c.drawImage(victoryMedal,-size/2,-size/aspect/2,size,size/aspect);
  c.restore();
  const burst=u-.24;
  if(burst<0||burst>.65)return;
  const v=burst/.65,f=1-v;
  c.save();c.translate(x,y);c.globalAlpha=f*.82;c.strokeStyle='#ffe5a0';c.lineWidth=1.2+3.2*f;
  c.beginPath();c.arc(0,0,size*(.37+.58*ease(v)),0,Math.PI*2);c.stroke();
  for(let j=0;j<26;j++){
    const a=j*2.39996,dx=Math.cos(a),dy=Math.sin(a),dist=size*(.38+(.45+j%6*.08)*ease(v));
    c.lineWidth=j%4===0?2.8:1.25;c.beginPath();c.moveTo(dx*dist,dy*dist);c.lineTo(dx*(dist+size*.17*f),dy*(dist+size*.17*f));c.stroke();
  }
  c.restore();
}

const victorySignatures={
  wukong:['齐天大圣','shadow'],guanyu:['美髯公','drag'],bajie:['净坛使者','swell'],shaseng:['金身罗汉','vortex'],
  tangseng:['三藏法师','chime'],wusong:['行者','blades'],linchong:['豹子头','northwind'],zhaoyun:['常山子龙','hooves']
};
// Begin the lettering as the martial flourish locks into its signature stance. The medal lands at 2.63 s.
const victoryNameTimes={wukong:2.12,guanyu:2.06,bajie:2.04,shaseng:2.08,tangseng:2.13,wusong:2.12,linchong:2.04,zhaoyun:2.12};

function victoryInscription(c,run,w,h,t,portrait){
  const {hero}=run;
  const reveal=ease((t-victoryNameTimes[hero.id])/.32);if(!reveal)return;
  const fs=portrait?Math.min(w*.174,h*.085):Math.min(w*.084,h*.157,148);
  const x=w*(portrait?.50:.765),y=h*(portrait?.824:.50);
  c.save();c.translate(x+(1-reveal)*fs*.16,y);c.globalAlpha=reveal;c.textAlign='center';c.textBaseline='middle';
  c.font='600 '+Math.round(fs*.24)+'px "Kaiti SC","STKaiti","Songti SC",serif';
  c.fillStyle='#f2d392';c.fillText(victorySignatures[hero.id][0],0,-fs*.87);
  c.save();c.transform(1,-.035,-.10,1,0,0);
  c.font='900 '+Math.round(fs)+'px "Xingkai SC","STKaiti","Kaiti SC","Songti SC",serif';
  const gold=c.createLinearGradient(0,-fs*.56,0,fs*.43);
  gold.addColorStop(0,'#fff5d3');gold.addColorStop(.6,'#efd19a');gold.addColorStop(1,'#c89351');
  c.lineWidth=fs*.045;c.strokeStyle='#241b18';c.strokeText(hero.name,0,0);c.fillStyle=gold;c.fillText(hero.name,0,0);c.restore();
  const lw=Math.min(w*.29,fs*2.25);
  const rule=c.createLinearGradient(-lw/2,0,lw/2,0);
  rule.addColorStop(0,'#dabb7700');rule.addColorStop(.5,'#eac27c');rule.addColorStop(1,'#dabb7700');
  c.fillStyle=rule;c.fillRect(-lw/2,fs*.64,lw,1.5);
  c.font='600 '+Math.max(14,Math.round(fs*.235))+'px "PingFang SC",sans-serif';c.fillStyle='#fff0d3';
  c.fillText(run.caption,0,fs*.99);c.restore();
  const seal=Math.min(fs*.65,w*.072);
  victoryStamp(c,Math.min(w-seal*.75,x+fs*hero.name.length*.51+seal*.43),y+fs*.26,seal,t);
}

function drawHeroCrest(c,id,x,feet,heroH,clock,quiet,short){
  const fn=victoryCrests[id];if(!fn)return;
  const lock=victoryChoreo[id]?.lockTime||1.75;
  const bloom=quiet?1:ease((clock-(lock-.32))/.52);
  if(bloom<=.01)return;
  const spin=!quiet&&!short&&(id==='tangseng'||id==='shaseng'||id==='wukong')?(clock-lock)*.085:0;
  const pulse=quiet||short?1:.96+.04*ease(bloom)+.012*Math.sin(Math.max(0,clock-lock)*2.2);
  c.save();
  c.translate(x,feet-heroH*.52);
  if(spin)c.rotate(spin);
  c.globalAlpha*=bloom*(short?.55:.78);
  fn(c,heroH*.54*pulse);
  c.restore();
}

function paintVictory(run,now){
  const t=(now-run.start)/1000,c=victoryPen,canvas=victoryCanvas;
  const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(devicePixelRatio||1,2);
  if(!w||!h)return;
  if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)}
  c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,w,h);
  const quiet=reducedMotion.matches,short=run.compact,clock=quiet?3.05:t;
  const exit=ease((t-(quiet?.97:3.60))/(quiet?.18:.35));
  canvas.style.opacity=String(1-exit);
  if(exit>0)fighters[run.side].classList.remove('victory-origin');

  if(run.hero.pack){
    const p=run.hero.pack,size=Math.min(w*.76,h*.75),feet=h*.76;
    const gradient=c.createRadialGradient(w*.5,h*.45,1,w*.5,h*.45,Math.max(w,h)*.7);
    gradient.addColorStop(0,p.color);gradient.addColorStop(1,'#101a22');c.fillStyle=gradient;c.fillRect(0,0,w,h);
    HeroPacks.draw(c,p,'victory',Math.min(3,Math.floor(clock*2)),w/2,feet,size,run.side?-1:1);
    c.textAlign='center';c.fillStyle='#fff0c7';c.font='700 '+Math.min(42,w*.085,h*.085)+'px serif';c.fillText(p.name,w*.5,h*.84);
    c.font='500 '+Math.min(22,w*.045,h*.05)+'px serif';c.fillText(run.caption,w*.5,h*.93);
    if(!run.cued&&clock>1){run.cued=true;victoryFanfare(run)}return;
  }
  const portrait=w<h*1.04,asset=run.image;
  const bgReveal=quiet?1:ease(clock/.28);
  const strideIn=quiet?1:ease(clock/.36);

  // Subtle camera impact micro-shake on weapon plant/lock and when the gold seal lands at 2.63s
  let shakeX=0,shakeY=0;
  if(!quiet&&!short){
    const lockAge=clock-(victoryChoreo[run.hero.id]?.lockTime||1.8);
    if(lockAge>0&&lockAge<.22){
      const m=Math.exp(-lockAge*19)*3.4;
      shakeY+=Math.sin(lockAge*58)*m;
    }
    const stampAge=clock-2.63;
    if(stampAge>0&&stampAge<.18){
      const m=Math.exp(-stampAge*24)*2.6;
      shakeX+=Math.cos(stampAge*72)*m*.7;
      shakeY+=Math.sin(stampAge*64)*m;
    }
  }

  c.save();
  if(shakeX||shakeY)c.translate(shakeX,shakeY);

  c.save();c.globalAlpha=bgReveal;drawVictorySetting(c,run,w,h,clock,quiet||short);c.restore();
  // Reserve the right side in landscape and the lower portion on a phone for the winner's calligraphy.
  const veil=portrait?c.createLinearGradient(0,h*.61,0,h):c.createLinearGradient(w*.46,0,w,0);
  veil.addColorStop(0,'#0c101400');veil.addColorStop(.64,'#0b101ac4');veil.addColorStop(1,'#100e17df');
  c.save();c.globalAlpha=bgReveal;c.fillStyle=veil;c.fillRect(0,0,w,h);c.restore();

  const endX=w*(portrait?.50:.38),endY=h*(portrait?.697:.90);
  const anchor=asset.width*asset.anchor;
  const maxIdx=asset.framing.length-1;
  const step=Math.min(maxIdx,Math.max(0,clock*5)),i=Math.floor(step),u=ease(step-i);
  const a=asset.framing[i],b=asset.framing[Math.min(maxIdx,i+1)];
  const settle=ease((clock-2.06)/.38);

  function framing(bounds,held){
    const left=w*(portrait?.032:.040),right=w*(portrait?.968:held?.655:.752);
    const top=h*(portrait?.068:.054),floor=portrait?endY:h*.946;
    const scale=Math.min(h*(portrait?(held?.644:.605):(held?.835:.785))/asset.height,
      (right-left)/Math.max(80,bounds.right-bounds.left),(floor-top)/Math.max(80,bounds.bottom-bounds.top),1.75);
    const x=Math.max(left+(anchor-bounds.left)*scale,Math.min(endX,right-(bounds.right-anchor)*scale));
    const feet=Math.max(top+(asset.height-bounds.top)*scale,Math.min(endY,floor-(bounds.bottom-asset.height)*scale));
    return {x,feet,scale};
  }

  const frameA=framing(short||quiet?asset.bounds:a,false),frameB=short||quiet?frameA:framing(b,false);
  const held=framing(asset.finalBounds,true);
  const position=key=>mix(mix(frameA[key],frameB[key],u),held[key],settle);

  // Grounded martial stride-in on the stage floor (never floating down through the sky!)
  const baseScale=position('scale');
  const scale=baseScale*mix(.91,1,strideIn);
  const heroH=scale*asset.height;
  const entryDir=run.side?1:-1;
  const x=position('x')+entryDir*heroH*.11*(1-strideIn);
  const feet=position('feet')-heroH*.018*(1-strideIn);

  // Ground contact shadow
  c.save();c.translate(x,feet-2);c.scale(1,.18);c.globalAlpha=bgReveal*.68;
  const shadow=c.createRadialGradient(0,0,0,0,0,heroH*.34);shadow.addColorStop(0,'#0b0a12');shadow.addColorStop(1,'#0b0a1200');
  c.fillStyle=shadow;c.fillRect(-heroH*.34,-heroH*.34,heroH*.68,heroH*.68);c.restore();

  drawHeroCrest(c,run.hero.id,x,feet,heroH,clock,quiet,short);
  paintVictoryHero(c,run,clock,x,feet,scale,cap(clock/.14+.15));
  victoryInscription(c,run,w,h,clock,portrait);
  c.restore();

  triggerVictoryAudio(run,clock,quiet);
  if(!run.cued&&(quiet?t>=.20:clock>=2.63)){run.cued=true;victoryFanfare(run)}
}

function playVictory(side,caption,done=null,hero=HERO[side]){
  dismissVictory();stopShowcase();
  const image=hero.pack?{ready:true}:prepareVictory(hero.id),rect=poses[side].getBoundingClientRect();
  const origin={x:rect.left+rect.width/2,feet:rect.bottom,height:rect.height};
  const run={hero,image,side,caption,origin,done,guard:sourceSheets.get(hero.id)?.[0],start:performance.now(),raf:0,timer:0,cued:false,cueIdx:0,swishes:0,cues:[],compact:compactEnabled()};
  victoryRun=run;
  victoryLayer.setAttribute('aria-label',hero.name+' · '+caption);
  victoryLayer.showModal();
  function paint(now){if(victoryRun!==run)return;paintVictory(run,now);run.raf=requestAnimationFrame(paint)}
  function start(){
    if(victoryRun!==run)return;
    $('#victoryLoad').hidden=true;run.start=performance.now();
    fighters[side].classList.add('victory-origin');victoryCanvas.style.opacity='1';
    run.timer=setTimeout(()=>dismissVictory(true),reducedMotion.matches?1150:3950);
    paint(run.start);
  }
  if(image.ready){start();return}
  victoryCanvas.style.opacity='0';
  const status=$('#victoryLoad'),retry=$('#retryVictory');
  status.querySelector('span').textContent='正在载入'+hero.name+'的胜利演出…';
  status.hidden=false;retry.hidden=true;
  image.decode().then(start,()=>{
    if(victoryRun!==run)return;
    status.querySelector('span').textContent='胜利演出载入失败';
    retry.hidden=false;retry.onclick=()=>playVictory(side,caption,done,hero);
  });
}

function showRoundVictory(showScores){
  const roundWinner=history.at(-1).winner,loser=1-roundWinner;
  if(moves[roundWinner]?.ko){clearSide(roundWinner);clearEchoStage()}
  if(!fighters[loser].classList.contains('hurting')||hitStates[loser]?.name!=='down')
    paintHurtPose(loser,hurtState('down',3));
  resetCombatAccents();
  if(phase!=='finished'){
    playVictory(roundWinner,'第 '+round+' 回合胜者',showScores);return;
  }
  const wins=score(),champion=wins[0]>wins[1]?0:1;
  const finale=()=>playVictory(champion,'全场胜者　'+wins[champion]+' ∶ '+wins[1-champion],showScores);
  if(champion===roundWinner)finale();else playVictory(roundWinner,'第 '+round+' 回合胜者',finale);
}
