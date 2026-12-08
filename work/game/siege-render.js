const renderSiege = (() => {
  const pictures = new Map();
  const TAU = 2 * Math.PI;
  const clamp = (n, min = 0, max = 1) => Math.min(max, Math.max(min, n));

  function picture(key) {
    if (!pictures.has(key)) {
      const image = new Image();
      if (typeof SIEGE_ART !== 'undefined' && SIEGE_ART[key]) image.src = SIEGE_ART[key];
      pictures.set(key, image);
    }
    const image = pictures.get(key);
    return image.complete && image.naturalWidth > 0 ? image : null;
  }

  // Gate polygons measured on the 1672 × 383 battle region of the approved board.
  const gates=[
    [[185,244],[193,234],[232,232],[245,243],[250,297],[195,303]],
    [[1464,242],[1475,234],[1516,235],[1523,242],[1515,301],[1462,298]]
  ];
  const gateBounds=[[184,231,67,73],[1461,232,64,70]];
  const laneGates=[.095,.905],paintedDoors=[.130,.893];
  function laneX(x,width) {
    return (paintedDoors[0]+(x-laneGates[0])*(paintedDoors[1]-paintedDoors[0])/(laneGates[1]-laneGates[0]))*width;
  }

  function trace(ctx, vertices) {
    ctx.beginPath();
    ctx.moveTo(vertices[0][0], vertices[0][1]);
    for (const [x,y] of vertices.slice(1)) ctx.lineTo(x,y);
    ctx.closePath();
  }

  function opening(ctx, field, side, amount, width, height) {
    if (!field || amount < .015) return;
    const [x,y,w,h] = gateBounds[side];
    ctx.save();
    ctx.scale(width / 1672, height / 383);
    trace(ctx,gates[side]);
    ctx.clip();
    const dark = ctx.createLinearGradient(0,y,0,y+h);
    dark.addColorStop(0,'#140e13'); dark.addColorStop(.65,'#241319'); dark.addColorStop(1,'#774627');
    ctx.fillStyle = dark;
    ctx.fillRect(x,y,w,h);
    const sx = field.naturalWidth / 1672, sy = field.naturalHeight / 383;
    for (let panel=0; panel<2; panel++) {
      const px=x+panel*w/2, hinge=x+panel*w, fraction=1-.75*amount;
      ctx.save();
      ctx.translate(hinge,0);ctx.scale(fraction,1);ctx.translate(-hinge,0);
      ctx.drawImage(field,px*sx,y*sy,w/2*sx,h*sy,px,y,w/2,h);
      ctx.restore();
    }
    ctx.restore();
  }

  function damagedDoor(ctx,side,hp,maxHp,width,height) {
    if (hp==null || hp>maxHp*.6) return;
    const [x,y,w,h]=gateBounds[side];
    ctx.save();ctx.scale(width/1672,height/383);
    trace(ctx,gates[side]);ctx.clip();
    ctx.translate(x,y);ctx.scale(w,h);
    const fractures=[[[.28,.09],[.32,.27],[.28,.37],[.38,.52],[.34,.58]],
      [[.75,.97],[.64,.77],[.70,.68],[.61,.55],[.62,.45]],
      [[.64,.77],[.52,.70],[.48,.75]],[[.31,.27],[.43,.28],[.48,.35]]];
    ctx.globalAlpha=.6;
    for(const points of fractures.slice(0,hp>maxHp*.3?1:4)){
      for(const [color,dx,lineWidth] of [['#fdb96c',.009,.019],['#30180f',0,.025]]) {
        ctx.beginPath();points.forEach(([px,py],index)=>index?ctx.lineTo(px+dx,py):ctx.moveTo(px+dx,py));
        ctx.strokeStyle=color;ctx.lineWidth=lineWidth;ctx.stroke();
      }
    }
    ctx.restore();
  }

  function shadow(ctx, x, y, radius, opacity) {
    ctx.save();
    ctx.translate(x,y);ctx.scale(radius,radius*.18);
    const gradient=ctx.createRadialGradient(0,0,0,0,0,1);
    gradient.addColorStop(0,'rgba(63,36,19,'+opacity+')');
    gradient.addColorStop(.55,'rgba(79,44,18,'+opacity*.66+')');
    gradient.addColorStop(1,'rgba(86,55,26,0)');
    ctx.fillStyle=gradient;ctx.fillRect(-1,-1,2,2);
    ctx.restore();
  }

  function dust(ctx,x,y,size,phase,dir) {
    ctx.save();ctx.translate(x,y);ctx.scale(dir*size,size);
    for(let i=0;i<4;i++) {
      const p=(phase+i*.24)%1;
      ctx.globalAlpha=(1-p)*.48;
      ctx.fillStyle=i%2?'#f6d49c':'#fff0c1';
      ctx.beginPath();ctx.ellipse(-.18-p*.42,-.008-.10*p,.018+.04*p,.012+.023*p,0,0,TAU);ctx.fill();
    }
    ctx.restore();
  }

  function centeredSprite(ctx, key, width, bottom=0) {
    const img=picture(key);
    if (!img) return;
    const height=width*img.naturalHeight/img.naturalWidth;
    ctx.drawImage(img,-width/2,bottom-height,width,height);
  }

  // The hit frame is shared by simulation and art, including a short contact hold.
  function swingPose(swing) {
    if (!swing) return {draw:0,thrust:0};
    const {age,hitAt,duration}=swing;
    const release=hitAt*.62,hold=hitAt+.065;
    const ease=n=>n*n*(3-2*n);
    if (age<release) return {draw:ease(clamp(age/release)),thrust:0};
    if (age<hitAt) {
      const thrust=ease(clamp((age-release)/(hitAt-release)));
      return {draw:1-thrust,thrust};
    }
    return {draw:0,thrust:1-ease(clamp((age-hold)/(duration-hold)))};
  }

  function soldier(ctx,u,size,time,contact) {
    const atlas=picture('melee'+u.side);
    if (!u.attacking&&!u.waiting&&!u.bound&&!(time<u.shockUntil)) {
      const march=picture('march'+u.side);
      if (!march) return;
      const frame=Math.floor(((time*2.35+u.id*.391)%1)*4);
      const stride=march.naturalWidth/4,box=size*1.23;
      ctx.save();
      ctx.translate(-size*.05*(u.hit||0),0);ctx.rotate(-.08*(u.hit||0));
      ctx.drawImage(march,stride*frame,0,stride,march.naturalHeight,-box*.49,-box*.892,box,box);
      ctx.restore();
      return;
    }
    if (!atlas) return;
    const {draw,thrust}=swingPose(u.swing);
    const recoil=(u.hit||0)*(1-thrust*.85);
    const lean=.15*draw-.32*thrust+.20*recoil;
    const height=1-.085*draw-.045*thrust-.055*recoil;
    const slide=.065*thrust-.035*recoil;
    const pixel=1.23/220;
    ctx.save();ctx.scale(size,size);
    // Both feet plant while the shoulders shift over the forward leg.
    ctx.save();ctx.transform(1,0,lean,height,slide,0);
    ctx.drawImage(atlas,0,0,220,220,-108*pixel,-192*pixel,220*pixel,220*pixel);
    ctx.restore();

    const shoulderY=-75*pixel*height;
    const shoulderX=-14*pixel+lean*(-75*pixel)+slide;
    const guardAngle=(-20-46*draw+12*recoil)*Math.PI/180;
    const armLength=117.1*pixel;
    const guardX=armLength*Math.cos(guardAngle),guardY=armLength*Math.sin(guardAngle);
    const dx=guardX*(1-thrust)+(contact.x-shoulderX)*thrust;
    const dy=guardY*(1-thrust)+(contact.y-shoulderY)*thrust;
    ctx.save();ctx.translate(shoulderX,shoulderY);
    ctx.rotate(Math.atan2(dy,dx));ctx.scale(Math.hypot(dx,dy)/armLength,1);
    ctx.rotate(Math.atan2(4,117));
    ctx.drawImage(atlas,220,0,220,220,-94*pixel,-117*pixel,220*pixel,220*pixel);
    ctx.restore();

    // The far hand keeps its buckler forward in guard and tucks it during the stab.
    ctx.save();ctx.translate(.15+.025*draw-.12*thrust-.07*recoil,-.37-.08*draw+.045*thrust);
    ctx.rotate(.12-.18*draw+.34*thrust-.20*recoil);
    ctx.drawImage(atlas,440,0,71,97,-.13,-.19,.26,.38);
    ctx.restore();
    ctx.restore();
  }

  function engine(ctx,u,size,time,fieldWidth,contact) {
    const width=size*1.69,height=width*295/408;
    const {draw,thrust}=swingPose(u.swing);
    const active=u.attacking&&!u.bound;
    const roll=!active&&!u.waiting&&!u.bound&&!(time<u.shockUntil);
    ctx.save();
    ctx.translate(size*(.035*thrust-.03*(u.hit||0)),roll?-size*.007*Math.abs(Math.sin(time*10+u.id)):0);
    if (u.hit>.68&&!active) {
      centeredSprite(ctx,'crack'+u.side,width*1.02);
      ctx.restore();return;
    }
    const base=picture('ram'+u.side);
    if (!base) {ctx.restore();return}
    const sx=width/base.naturalWidth,sy=height/base.naturalHeight;
    // The decorated carriage and its wheels stay planted as the dragon-headed log travels.
    const headX=221,headTop=44,splitY=140,w=base.naturalWidth,h=base.naturalHeight;
    ctx.drawImage(base,0,0,w,headTop,-width/2,-height,width,headTop*sy);
    ctx.drawImage(base,0,headTop,headX,splitY-headTop,-width/2,-height+headTop*sy,headX*sx,(splitY-headTop)*sy);
    ctx.drawImage(base,0,splitY,w,h-splitY,-width/2,-height+splitY*sy,width,(h-splitY)*sy);
    const nose=(w-4)*sx-width/2;
    const extension=-size*.11*draw+(contact.x*size-nose-size*.035)*thrust;
    const headLeft=headX*sx-width/2;
    if (extension>0) {
      ctx.drawImage(base,218,81,4,56,headLeft-.01*size,-height+81*sy,extension+.02*size,56*sy);
    }
    ctx.drawImage(base,headX,headTop,w-headX,splitY-headTop,headLeft+extension,-height+headTop*sy,(w-headX)*sx,(splitY-headTop)*sy);
    const wheel=picture('wheel');
    if (wheel) {
      const travelled=Math.abs(laneX(u.x,fieldWidth)-laneX(laneGates[u.side],fieldWidth));
      const rot=travelled/(width*48.5/408);
      for(const column of [109,255]) {
        ctx.save();
        ctx.translate(-width/2+width*column/408,-height+height*232/295);
        const diameter=width*97/408;
        ctx.rotate(rot+(column===109?.66:0));
        ctx.drawImage(wheel,-diameter/2,-diameter/2,diameter,diameter);
        ctx.restore();
      }
    }
    ctx.restore();
  }

  function casualty(ctx,u,size) {
    const t=Math.max(0,u.dead);
    if (u.kind==='ram') {
      if (t<.18) {
        ctx.rotate(-.07*Math.sin(t*Math.PI/.18));
        centeredSprite(ctx,'crack'+u.side,size*1.73);
        return;
      }
      const p=clamp((t-.18)/.47);
      ctx.translate(-size*.045*p,-Math.sin(p*Math.PI)*size*.06);
      centeredSprite(ctx,'wreck'+u.side,size*1.8);
      if (p<1) {
        const wheel=picture('wheel'),diameter=size*.33*(1-p*.38);
        if (wheel) {
          ctx.save();ctx.translate(size*(.3+.59*p),-size*(.11+.35*Math.sin(p*Math.PI)));
          ctx.rotate(p*8);ctx.globalAlpha*=1-p;
          ctx.drawImage(wheel,-diameter/2,-diameter/2,diameter,diameter);ctx.restore();
        }
      }
      return;
    }
    if (t<.37) {
      const p=t/.37;
      ctx.translate(-size*.23*p,-size*.22*Math.sin(p*Math.PI));
      ctx.rotate(-.48*p);
      centeredSprite(ctx,'fall'+u.side,size*1.08);
    } else {
      const p=clamp((t-.37)/.24);
      ctx.translate(-size*.23,-size*.06*Math.sin(p*Math.PI));
      ctx.rotate(-.055*(1-p));
      centeredSprite(ctx,'fallen'+u.side,size*1.23);
    }
  }

  function spark(ctx,x,y,size,age,strength=1) {
    const p=clamp(age/.38);
    if (p>=1) return;
    ctx.save();ctx.translate(x,y);ctx.globalAlpha=(1-p)*strength;
    ctx.fillStyle='#fff8c4';ctx.strokeStyle='#ffb32c';ctx.lineWidth=size*.015;
    const radius=size*(.13+.24*Math.sin(Math.PI*p));
    ctx.beginPath();
    for(let i=0;i<16;i++){
      const a=i*Math.PI/8-.24, r=i%2?radius*.22:radius*(i%4?.66:1);
      if (!i) ctx.moveTo(Math.cos(a)*r,Math.sin(a)*r);else ctx.lineTo(Math.cos(a)*r,Math.sin(a)*r);
    }
    ctx.closePath();ctx.fill();ctx.stroke();
    for(let i=0;i<6;i++) {
      const a=i*1.077-.35,r=size*(.15+p*.40);
      ctx.beginPath();ctx.moveTo(Math.cos(a)*r,Math.sin(a)*r);
      ctx.lineTo(Math.cos(a)*(r+size*.08),Math.sin(a)*(r+size*.08));ctx.stroke();
    }
    ctx.restore();
  }

  function impactRing(ctx,x,y,r,p,color) {
    ctx.save();ctx.globalAlpha*=1-p;ctx.strokeStyle=color;ctx.lineWidth=Math.max(1,r*.045*(1-p*.6));
    ctx.beginPath();ctx.ellipse(x,y,r*(.55+p*.6),r*(.12+p*.11),0,0,TAU);ctx.stroke();ctx.restore();
  }

  return function renderSiege(canvas,state) {
    if (!canvas || !state) return;
    const width=canvas.clientWidth||canvas.width, height=canvas.clientHeight||canvas.height;
    if (!width||!height) return;
    const pixelRatio=Math.min(2,window.devicePixelRatio||1);
    const rw=Math.round(width*pixelRatio),rh=Math.round(height*pixelRatio);
    if (canvas.width!==rw||canvas.height!==rh) {canvas.width=rw;canvas.height=rh;}
    const ctx=canvas.getContext('2d');
    if(!ctx) return;
    ctx.setTransform(rw/width,0,0,rh/height,0,0);
    const time=state.time||0,units=state.units||[],effects=state.effects||[];
    const field=picture('field');
    if (field) ctx.drawImage(field,0,0,width,height);
    else {ctx.fillStyle='#9fdcd8';ctx.fillRect(0,0,width,height);}
    for(let side=0;side<2;side++) {
      let amount=0;
      for(const e of effects) {
        if(e.type==='spawn'&&e.side===side&&e.age>=0&&e.age<.95) {
          amount=Math.max(amount,clamp(e.age/.15)*clamp((.95-e.age)/.35));
        }
      }
      if (amount<.1) damagedDoor(ctx,side,state.hp?.[side],state.maxGateHp??100,width,height);
      opening(ctx,field,side,amount,width,height);
    }
    const size=Math.min(height*.33,width*.083);
    const ground=height*.833;
    const formation=units.filter(u=>!u.reserve).map(u=>{
      const lane=(u.rank??(u.id%2))===0?-1:1;
      const emerge=clamp(Math.abs(u.x-laneGates[u.side])/.038);
      const scale=.78+.22*emerge;
      return {u,x:laneX(u.x,width)+lane*size*.22*emerge,y:ground+lane*height*.035*emerge-(1-emerge)*height*.067,
        size:size*(1+lane*.044)*scale,emerge};
    }).sort((a,b)=>a.y-b.y);
    const models=new Map(formation.map(model=>[model.u.id,model]));
    function strikePoint(side,sourceId,targetId,targetX) {
      const attacker=models.get(sourceId),target=models.get(targetId),dir=side?-1:1;
      const ram=attacker?.u.kind==='ram';
      if (!target) return {x:laneX(targetX,width),y:attacker?attacker.y-attacker.size*(ram?.65:.47):ground-size*.47};
      const cart=target.u.kind==='ram',pose=swingPose(target.u.swing);
      if(cart&&ram)return {x:(target.x+attacker.x)*.5,y:attacker.y-attacker.size*.65};
      const edge=cart?.66:ram?.13:.24-pose.thrust*.10;
      return {x:target.x-dir*target.size*edge,
        y:ram?attacker.y-attacker.size*.65:target.y-target.size*(cart?.66:.42+pose.draw*.07-pose.thrust*.04)};
    }
    siegeMagic.drawArea(ctx,effects,laneX,width,ground,size,height,models);
    for(const model of formation) {
      const {u,x,y,size,emerge}=model;
      const dead=u.dead!=null;
      const opacity=dead?clamp((1.9-u.dead)/.35):clamp(.36+emerge*3);
      shadow(ctx,x,y+size*.005,size*(u.kind==='ram'?.83:dead?.60:.46),(dead?.3:.43)*opacity);
      siegeMagic.drawBinding(ctx,model,time,false);
      const direction=u.side?-1:1;
      if (!dead&&!u.bound&&!u.attacking&&!u.waiting&&!(time<u.shockUntil)) dust(ctx,x,y,size,(time*1.6+u.id*.29)%1,direction);
      const launch=(time-(u.boltAt??-2))/.37;
      const lift=launch>=0&&launch<=1?4*launch*(1-launch):0;
      ctx.save();ctx.translate(x,y-lift*size*(u.kind==='ram'?.18:.44));ctx.scale(direction,1);
      if(lift)ctx.rotate(-lift*.18);
      ctx.globalAlpha=opacity;
      if (dead) casualty(ctx,u,size);
      else {
        let contact={x:.8,y:-.43};
        if(u.swing){
          const point=strikePoint(u.side,u.id,u.swing.targetId,u.swing.targetX);
          contact={x:(point.x-x)*direction/size,y:(point.y-y)/size};
        }
        if (u.kind==='ram') engine(ctx,u,size,time,width,contact);else soldier(ctx,u,size,time,contact);
      }
      ctx.restore();
      siegeMagic.drawBinding(ctx,model,time,true);
    }
    for(const e of effects) {
      const xx=laneX(e.targetX??e.x,width),source=laneX(e.x??laneGates[e.side],width);
      const age=e.age??0;
      if(!Number.isFinite(xx))continue;
      if(e.type==='bolt'||e.type==='ribbon'){
        const target=formation.find(model=>model.u.id===e.targetId);
        const fx={...e,fallen:!!target&&target.u.dead!==null};
        siegeMagic.drawTarget(ctx,fx,target?.x??xx,target?.y??ground,target?.size??size,height);
      }
      else if(e.type==='hit') {
        const point=strikePoint(e.side,e.sourceId,e.targetId,e.targetX);
        spark(ctx,point.x,point.y,size*.78,age*1.48,.87);
      }
      else if(e.type==='spawn'&&age>=0&&age<.52) impactRing(ctx,source,ground,size*.57,age/.52,e.side?'#b2f6ff':'#ffdf85');
    }
  };
})();
