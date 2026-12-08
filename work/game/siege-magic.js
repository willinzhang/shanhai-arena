const siegeMagic = (() => {
  const textures = new Map();
  const clamp = (n, min=0, max=1) => Math.min(max,Math.max(min,n));
  const ease = t => {t=clamp(t);return t*t*(3-2*t);};
  const tau = Math.PI*2;

  function texture(key) {
    if (!textures.has(key)) {
      const img=new Image();
      if (typeof SIEGE_ART !== 'undefined' && SIEGE_ART['magic-'+key]) img.src=SIEGE_ART['magic-'+key];
      textures.set(key,img);
    }
    const img=textures.get(key);
    return img.complete && img.naturalWidth ? img : null;
  }
  // The spell can start on the first playable frame of an offline match.
  for (const key of ['cloud','circle','impact','halo','rock','band','surprise']) texture(key);

  function plate(ctx,key,x,y,w,h,opacity=1) {
    const img=texture(key);
    if (!img || opacity<=0 || w<=0 || h<=0) return;
    ctx.save();
    ctx.globalAlpha*=clamp(opacity);
    ctx.drawImage(img,x-w/2,y-h/2,w,h);
    ctx.restore();
  }

  function glow(ctx,x,y,rx,ry,color,opacity) {
    if (rx<=0 || ry<=0 || opacity<=0) return;
    ctx.save();ctx.translate(x,y);ctx.scale(rx,ry);ctx.globalAlpha*=clamp(opacity);
    const g=ctx.createRadialGradient(0,0,0,0,0,1);
    g.addColorStop(0,color);g.addColorStop(1,'rgba(255,215,61,0)');
    ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore();
  }

  function stoneBurst(ctx,x,y,width,size,t) {
    const rock=texture('rock');
    if (!rock || t<=0 || t>=.58) return;
    const p=t/.58;
    for(let i=0;i<8;i++){
      const direction=i%2?1:-1, reach=(.22+(i%4)*.085)*width;
      const sx=x+direction*(.12*width+p*reach);
      const sy=y-size*(.04+Math.sin(Math.PI*p)*(.31+(i%3)*.21));
      const diameter=size*(.08+i%3*.034);
      ctx.save();ctx.translate(sx,sy);ctx.rotate(direction*(i*.9+p*4.4));
      ctx.globalAlpha*=clamp((1-p)*3);
      ctx.drawImage(rock,-diameter/2,-diameter/2,diameter,diameter);ctx.restore();
    }
  }

  function storm(ctx,group,ground,size,height) {
    const age=group[0].effect.age;
    if (age<0 || age>1.17) return;
    const left=group[0].x,right=group[group.length-1].x;
    const x=(left+right)/2,w=Math.max(size*1.82,right-left+size*1.13);
    const charge=ease(age/.18),vanish=ease((1.17-age)/.38);
    const cloudW=w*(1+.17*charge),cloudH=Math.min(size*.99,height*.39);
    const cloudY=Math.max(height*.28,ground-size*1.72)-size*.06*(1-charge);
    const landing=ground+size*.038;
    ctx.save();ctx.translate(x,(cloudY+landing)/2);ctx.scale(cloudW*.80,(landing-cloudY)*.77);
    const shade=ctx.createRadialGradient(0,0,0,0,0,1);
    shade.addColorStop(0,'rgba(26,29,65,.28)');shade.addColorStop(.68,'rgba(34,34,70,.19)');
    shade.addColorStop(1,'rgba(36,38,65,0)');ctx.globalAlpha*=charge*vanish;
    ctx.fillStyle=shade;ctx.fillRect(-1,-1,2,2);ctx.restore();
    if(age<.79) {
      const ringAlpha=ease(age/.13)*ease((.79-age)/.20);
      const circleW=w*(.83+.21*charge);
      glow(ctx,x,landing,circleW*.55,size*.22,'#ffda50',ringAlpha*.50);
      plate(ctx,'circle',x,landing,circleW,size*.37,ringAlpha);
    }
    const strike=age-.45;
    if (strike>=-.038 && strike<.46) {
      const attack=ease((strike+.038)/.052),fade=ease((.46-strike)/.24);
      const pulse=(.77+.23*Math.cos(strike*34)**2)*attack*fade;
      const from=cloudY+cloudH*.12,length=Math.max(size*.61,landing-from);
      const width=Math.min(w*.99,length*1.88);
      glow(ctx,x,from+length*.50,width*.70,length*.79,'#ffe661',pulse*.53);
      for(const {effect,x:hitX,y:hitY} of group){
        const endY=hitY??landing,seed=18+(effect.targetId??0)*7;
        siegeSpellVfx.lightning(ctx,x,from,hitX,endY,(strike+.038)/.50,seed,size*.026,pulse);
        siegeSpellVfx.sparks(ctx,hitX,endY,size*.66,strike/.53,seed,'#ffdf95');
        if(strike>.045){
          for(const dir of [-1,1])siegeSpellVfx.lightning(ctx,hitX,endY,hitX+dir*size*.53,endY+dir*size*.042,
            (strike-.045)/.38,seed+9*dir,size*.011,.83);
        }
      }
      if (strike>=0) {
        const bloom=ease(strike/.055)*ease((.45-strike)/.25);
        const h=size*(.71+.23*Math.sin(Math.PI*clamp(strike/.4)));
        plate(ctx,'impact',x,landing-h*.5+size*.05,w*1.04,h,bloom);
        glow(ctx,x,landing,w*.39,size*.21,'#fff1a2',bloom*.76);
      }
    }
    stoneBurst(ctx,x,landing,w,size,strike);
    plate(ctx,'cloud',x,cloudY,cloudW,cloudH,charge*vanish);
    if (strike>=-.05 && strike<.23) {
      glow(ctx,x,cloudY+cloudH*.23,cloudW*.30,cloudH*.52,'#fff09e',.69*ease((strike+.05)/.055)*ease((.23-strike)/.18));
    }
  }

  function flyingSilk(ctx,source,target,ground,size,age){
    const delta=target-source,reach=ease(age/.49),begin=.99*ease((age-.44)/.65);
    function curve(u){
      const wave=Math.sin(Math.PI*u);
      return [source+delta*u,ground-size*(.55+wave*(.37+.48*Math.sin(u*9.3-age*6)))];
    }
    siegeSpellVfx.silk(ctx,curve,begin,reach,size*.27,age*6,
      ease(age/.045)*ease((1.1-age)/.24),true);
  }

  function clusters(items,gap) {
    const groups=[];
    for(const item of items.sort((a,b)=>a.x-b.x)){
      const group=groups[groups.length-1];
      if(!group || item.x-group[group.length-1].x>gap) groups.push([item]);
      else group.push(item);
    }
    return groups;
  }

  function drawArea(ctx,effects,laneX,width,ground,size,height,models) {
    const casts=new Map();
    for(const effect of effects){
      if(effect.type!=='bolt' && effect.type!=='ribbon') continue;
      const model=models.get(effect.targetId),x=model?.x??laneX(effect.targetX,width);
      if(!Number.isFinite(x))continue;
      const key=effect.castId??effect.type;
      if(!casts.has(key)) casts.set(key,[]);
      casts.get(key).push({effect,x,y:model?.y??ground});
    }
    for (const items of casts.values()){
      for(const group of clusters(items,size*1.63)){
        const {effect}=group[0];
        if(effect.type==='bolt') storm(ctx,group,ground,size,height);
        else{
          const nearest=effect.side?group.at(-1).x:group[0].x;
          flyingSilk(ctx,laneX(effect.x,width),nearest+(effect.side?1:-1)*size*.23,ground,size,effect.age);
        }
      }
    }
  }

  // Split each coil at its depth crossings. Back arcs pass behind armor; front arcs close over it.
  function drawBinding(ctx,model,time,front){
    const {u,x,y,size}=model;
    if(!u.bound||u.dead!=null)return;
    const age=time-u.bindUntil+3.6,progress=ease(age/.34);
    const ram=u.kind==='ram',radius=size*(ram?.73:.39)*(1.18-.18*progress);
    const mid=y-size*(ram?.50:.43),height=size*(ram?.40:.36);
    function loop(v){
      const angle=v*tau*1.75;
      return [x+Math.cos(angle)*radius,mid+(.5-v)*height+Math.sin(angle)*size*.085];
    }
    const end=.12+.88*progress,fade=ease((u.bindUntil-time)/.21);
    for(let i=0;i<4;i++){
      if((i%2===0)!==front)continue;
      siegeSpellVfx.silk(ctx,loop,i/3.5,Math.min(end,(i+1)/3.5),size*.16,
        .3+.12*Math.sin(time*3+u.id),fade*(front?1:.75));
    }
  }

  function drawTarget(ctx,effect,x,y,size,height) {
    const age=effect.age;
    if (!Number.isFinite(x)||!Number.isFinite(y))return;
    if (effect.type==='ribbon') {
      if(age<.38 || age>1.02) return;
      if(effect.targetId==null){
        const p=ease((age-.40)/.16);
        plate(ctx,'band',x,y-size*.51,size*1.15*p,size*.36,ease((1.02-age)/.32));
      }else{
        const p=ease((age-.38)/.12), opacity=p*ease((1.02-age)/.27);
        plate(ctx,'surprise',x,y-size*(1.04+.06*p),size*.31,size*.23,opacity);
      }
    }else if (effect.type==='bolt' && effect.targetId!=null && age>=.79 && age<1.70) {
      const p=ease((age-.79)/.13),opacity=p*ease((1.70-age)/.24);
      const width=size*(.70+.032*Math.sin(age*9));
      const head=effect.fallen?.64:1.05;
      const haloX=x+(effect.fallen?(effect.side===0?.34:-.34)*size:0);
      const cy=Math.max(size*.095,y-size*(head+.030*Math.sin(age*10+(effect.targetId||0))));
      plate(ctx,'halo',haloX,cy,width,width*(.40+.05*Math.sin(age*7)),opacity);
    }
  }
  // Registered source coordinates in 464 × 500 cells. The emissive point follows the prop on each drawing.
  const exposures=[
    {hero:'wenzhong',order:[0,1,2,3,5,4,6,7],cuts:[0,.12,.23,.34,.49,.61,.72,.88]},
    {hero:'nezha',order:[0,1,2,3,4,5,6,7],cuts:[0,.11,.22,.36,.49,.60,.74,.89]}
  ];
  for(const {hero} of exposures)texture('actor-'+hero);
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
  function commanderSilk(ctx,px,py,scale,w,phase){
    const radius=65*scale;
    const swing=ease((phase-.34)/.24)*(1-ease((phase-.77)/.23));
    const wave=(u)=>{
      const lag=u*.105,angle=u*tau*1.13+phase*.8;
      const unfurl=ease((phase-.35-lag)/.24)*(1-ease((phase-.77-lag)/.23));
      const coilX=px-radius*(Math.sin(angle)-Math.sin(phase*.8))-94*scale*u;
      const coilY=py+radius*(Math.cos(phase*.8)-Math.cos(angle))*.88+scale*15*u;
      const broad=Math.sin(Math.PI*clamp(u))**1.5;
      const flightX=px-(px+w*.12)*u;
      const flightY=py+scale*(68*broad*Math.sin(u*10-phase*6)-80*ease(u));
      return [coilX+(flightX-coilX)*unfurl,coilY+(flightY-coilY)*unfurl];
    };
    // Both ends are part of one strip through the casting palm.
    const tail=u=>[px+scale*(225*u+44*Math.sin(u*8+phase*6)*u),
      py+scale*(28*Math.sin(u*8-phase*5)*u-(74+43*swing)*Math.sin(Math.PI*u))];
    siegeSpellVfx.silk(ctx,tail,0,1,29*scale,phase*6+.8,.93,true);
    siegeSpellVfx.silk(ctx,wave,0,1,(29+11*swing)*scale,phase*5,1,true);
    if(phase>.52 && phase<.9){
      const end=wave(1);
      siegeSpellVfx.sparks(ctx,end[0],end[1],53*scale,(phase-.52)/.38,23,'#ffd389');
    }
  }
  function drawCommander(canvas,side,phase){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    const resolution=Math.min(devicePixelRatio||1,1.6,2000/w,1750/h);
    const width=Math.round(w*resolution),height=Math.round(h*resolution);
    if(width!==canvas.width||height!==canvas.height){canvas.width=width;canvas.height=height}
    const ctx=canvas.getContext('2d');
    ctx.setTransform(resolution,0,0,resolution,0,0);ctx.clearRect(0,0,w,h);
    const pack=typeof siegeCommanders==='undefined'?null:siegeCommanders[side];
    if(pack){
      const center=w*(w<h?.5:side?.69:.31),feet=h*.88,size=Math.min(h*.91,w*.78);
      const face=side?-1:1;
      siegeCommanderCast.draw(ctx,pack,reducedMotion.matches?.55:phase,center,feet,size,face,w*.65,!reducedMotion.matches);
      return;
    }
    const details=exposures[side],actor=texture('actor-'+details.hero);
    if(!actor)return;
    const upright=h>w*1.15;
    const scale=Math.min(h*(upright?.65:.91)/500,w*(upright?.99:.59)/464);
    const anchorX=w*(upright?.5:(side?.71:.29));
    const baseline=h*(upright?.79:.90),x=anchorX-232*scale,y=baseline-484*scale;
    const slot=reducedMotion.matches?4:details.cuts.findLastIndex(t=>phase>=t);
    const frame=details.order[Math.max(0,slot)],tip=SIEGE_CAST_PIVOTS[details.hero][frame];
    const px=x+tip[0]*scale,py=y+tip[1]*scale;
    glow(ctx,anchorX,baseline+scale*2,182*scale,17*scale,'rgba(19,13,29,.82)',.92);
    for(const foot of [-1,1])glow(ctx,anchorX+foot*92*scale,baseline,49*scale,7*scale,'rgba(22,18,29,.85)',.88);
    if(side)commanderSilk(ctx,px,py,scale,w,reducedMotion.matches?.32:phase);
    ctx.drawImage(actor,(frame%4)*464,Math.floor(frame/4)*500,464,500,x,y,464*scale,500*scale);
    if(reducedMotion.matches)return;
    const charge=ease(phase/.28)*ease((.64-phase)/.22),release=(phase-.475)/.43;
    if(!side){
      const rad=scale*(18+charge*26);
      glow(ctx,px,py,rad,rad,'#a4ccff',charge*.79);
      // Short arcs crawl around the raised bronze head before the main channel opens.
      if(phase<.49)for(let i=0;i<3;i++){
        const a=i*tau/3+phase*9;
        siegeSpellVfx.lightning(ctx,px+rad*.50*Math.cos(a),py+rad*.50*Math.sin(a),
          px+rad*.96*Math.cos(a+1.8),py+rad*.96*Math.sin(a+1.8),
          .24+.47*phase,13+i,Math.max(.6,scale*1.15),charge*.83);
      }
      const endX=w*(upright?1.14:1.01),endY=h*(upright?.31:.22);
      siegeSpellVfx.lightning(ctx,px,py,endX,endY,release,42,scale*3.3);
      siegeSpellVfx.lightning(ctx,px,py,w*1.04,h*(upright?.56:.73),release-.12,19,scale*1.6,.72);
      siegeSpellVfx.sparks(ctx,px,py,98*scale,release,11,'#e6f3ff');

    }
  }
  function updateCutin(overlay,cast,time){
    if(!cast||!cast.portrait||time<cast.start){
      if(!overlay.hidden)overlay.hidden=true;
      return;
    }
    const length=.85+SIEGE_CAST_WINDUP,age=time-cast.start;
    const pack=typeof siegeCommanders==='undefined'?null:siegeCommanders[cast.side];
    overlay.setAttribute('aria-label',(pack?.name||['闻仲','哪吒'][cast.side])+' · '+(pack?.spell||['九天神雷','混天绫'][cast.side]));
    overlay.dataset.side=String(cast.side);
    overlay.hidden=false;
    overlay.style.opacity=String(ease(age/.105)*ease((length-age)/.18));
    drawCommander(overlay.querySelector('canvas'),cast.side,clamp(age/length));
  }
  return {drawArea,drawTarget,drawBinding,updateCutin};
})();
