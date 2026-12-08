// Negative space at the center leaves the performer's silhouette and the weapon readable.
const victoryCrests={
  guanyu(c,r){
    c.save();c.scale(r,r);c.lineCap='round';
    // Twin emerald crescent dragon-blade arcs and golden compass ticks
    for(const [rad,w,col,span] of [[.94,.016,'#62d6a87c',2.45],[.82,.008,'#e5c98280',2.10]]){
      for(const s of [-1,1]){
        c.save();c.scale(s,1);c.strokeStyle=col;c.lineWidth=w;
        c.beginPath();c.arc(0,0,rad,-span*.5,span*.5);c.stroke();c.restore();
      }
    }
    for(let j=0;j<12;j++){
      const a=j*Math.PI/6;c.strokeStyle=j%3===0?'#f0d48fa8':'#6bcfa76e';c.lineWidth=j%3===0?.013:.007;
      c.beginPath();c.moveTo(Math.cos(a)*.86,Math.sin(a)*.86);c.lineTo(Math.cos(a)*1.02,Math.sin(a)*1.02);c.stroke();
    }
    c.restore();
  },
  wukong(c,r){
    c.save();c.scale(r,r);c.lineCap='round';
    // Golden Ruyi circlet halo and eight compass staves
    c.strokeStyle='#f7c25884';c.lineWidth=.014;
    c.beginPath();c.arc(0,0,.92,.18,Math.PI-.18);c.stroke();
    c.beginPath();c.arc(0,0,.92,Math.PI+.18,Math.PI*2-.18);c.stroke();
    c.strokeStyle='#ff87386b';c.lineWidth=.008;
    c.beginPath();c.arc(0,0,.80,0,Math.PI*2);c.stroke();
    for(let j=0;j<8;j++){
      const a=j*Math.PI/4;c.save();c.rotate(a);
      c.strokeStyle=j%2?'#ffd98896':'#ff993e82';c.lineWidth=j%2?.010:.015;
      c.beginPath();c.moveTo(0,-.84);c.lineTo(0,-1.04);c.stroke();c.restore();
    }
    c.restore();
  },
  bajie(c,r){
    c.save();c.scale(r,r);c.lineCap='round';
    for(let i=0;i<6;i++){
      c.strokeStyle=i%2?'#70c4b87a':'#b8dccb58';c.lineWidth=i%2?.014:.005;
      for(const d of [-1,1]){c.save();c.scale(d,1);c.beginPath();c.moveTo(.21,.61+i*.041);
        c.bezierCurveTo(.51,.51,.62,.95,.96,.56+i*.05);c.bezierCurveTo(1.28,.24,1.10,.13,1.03,.26+i*.035);c.stroke();c.restore()}
    }
    for(let j=-4;j<=4;j++){const x=j*.141,y=-.77+Math.abs(j)*.039;c.strokeStyle='#cdb78091';c.lineWidth=.013;c.beginPath();c.moveTo(x-.046,y+.16);c.quadraticCurveTo(x+.044,y+.06,x+.006,y-.09);c.stroke()}c.restore();
  },
  shaseng(c,r){
    c.save();c.scale(r,r);c.lineCap='round';
    for(let k=0;k<5;k++){c.beginPath();for(let n=0;n<=76;n++){const a=n/76*3.1+k*1.257,rad=.3+.78*n/76;const x=Math.cos(a)*rad,y=Math.sin(a)*rad*.82;n?c.lineTo(x,y):c.moveTo(x,y)}c.lineWidth=.008+(k%2)*.006;c.strokeStyle=k%2?'#69b5bc78':'#9dcece81';c.stroke()}
    for(let j=0;j<18;j++){const a=j*Math.PI/9;c.beginPath();c.arc(Math.cos(a)*.98,Math.sin(a)*.77,.022,0,Math.PI*2);c.strokeStyle='#c0ac83b0';c.lineWidth=.009;c.stroke()}c.restore();
  },
  tangseng(c,r){
    c.save();c.scale(r,r);
    for(let row=0;row<3;row++){for(let j=0;j<12;j++){c.save();c.rotate(j*Math.PI/6+row*.13);const len=.79+row*.13;
      c.beginPath();c.moveTo(0,-.46);c.bezierCurveTo(-.19,-.61,-.16,-.74,0,-len);c.bezierCurveTo(.16,-.74,.19,-.61,0,-.46);
      c.lineWidth=row===2?.011:.006;c.strokeStyle=row===1?'#d9938469':'#d9b05c9c';c.stroke();c.restore()}}
    c.restore();
  },
  wusong(c,r){
    c.save();c.scale(r,r);
    for(let i=0;i<6;i++){let x=-1.03+i*.12;for(const d of [-1,1]){
      c.save();c.scale(d,1);c.beginPath();c.moveTo(x,.76-i*.038);c.bezierCurveTo(x+.10,.11,x+.37,-.37,x+.82,-.87);c.quadraticCurveTo(x+.34,-.52,x+.19,-.18);c.closePath();
      c.fillStyle=i%2?'#be6c3b63':'#a5493269';c.fill();c.restore()}}
    c.restore();
  },
  linchong(c,r){
    c.save();c.scale(r,r);c.lineCap='round';
    for(let j=0;j<6;j++){c.save();c.rotate(j*Math.PI/3+.12);c.beginPath();c.moveTo(0,-.41);c.lineTo(0,-1.06);
      for(let k=0;k<4;k++){const y=-.60-k*.098,z=.13-k*.018;c.moveTo(-z,y-z);c.lineTo(0,y);c.lineTo(z,y-z)}c.lineWidth=.011;c.strokeStyle='#b5d9e7a4';c.stroke();c.restore()}
    c.restore();
  },
  zhaoyun(c,r){
    c.save();c.scale(r,r);c.strokeStyle='#b8cddd9c';c.lineWidth=.009;
    for(const d of [-1,1]){c.save();c.scale(d,1);
      for(let j=0;j<4;j++){const x=.57+j*.13,y=-.83+j*.072;
        c.beginPath();c.moveTo(x-.17,.76-j*.024);c.lineTo(x,y);c.stroke();c.beginPath();c.moveTo(x,y+.06);c.quadraticCurveTo(x+.16,y+.02,x+.25,y+.12);c.lineTo(x+.17,y+.16);c.lineTo(x+.21,y+.23);c.quadraticCurveTo(x+.095,y+.16,x-.02,y+.20);c.closePath();c.fillStyle=j%2?'#50758f74':'#c0ad8670';c.fill()}
      c.restore()}
    c.restore();
  }
};

// Each panorama borrows only scenery from the painted scrolls. Coordinates for the
// architecture are in units of 1/600 of the viewport height, keeping roofs and moons round.
const drawVictorySetting=(()=>{
  const scenes={
    wukong:  {sky:'#292346',haze:'#b77d73',ink:'#382635',near:'#211e33',light:'#fbd99b',plate:['wukong',.64,.353],opacity:.65},
    guanyu:  {sky:'#102d2d',haze:'#749485',ink:'#243c38',near:'#152a2a',light:'#d8ba82',plate:['guanyu',.61,.385],opacity:.83},
    bajie:   {sky:'#17333e',haze:'#a0bdb2',ink:'#34575b',near:'#17323d',light:'#deecce',plate:['bajie',.76,.238],opacity:.85},
    shaseng: {sky:'#413c42',haze:'#c5a784',ink:'#705e55',near:'#35333d',light:'#f0c89a',plate:['shaseng',.006,.237],opacity:.65},
    tangseng:{sky:'#733f37',haze:'#e6b26c',ink:'#774d3a',near:'#3e3133',light:'#f5d693',plate:['tangseng',.822,.173],opacity:.48},
    wusong:  {sky:'#243e34',haze:'#9aa772',ink:'#354b39',near:'#1f312c',light:'#d9bb73',plate:['guanyu',.655,.34],opacity:.62},
    linchong:{sky:'#34455b',haze:'#b3c6d0',ink:'#43546a',near:'#233448',light:'#e4efee',plate:['linchong',.795,.20],opacity:.95},
    zhaoyun: {sky:'#534b67',haze:'#dca47c',ink:'#5d5262',near:'#30394b',light:'#f3d49d',plate:['zhaoyun',.80,.195],opacity:.84}
  };
  // Local values separate green silk, bright silver plate and the dark river robes from their scenery.
  const stageMist={
    guanyu:'#86ad9f',wukong:'#745470',bajie:'#568087',shaseng:'#dac4a0',
    tangseng:'#61433e',wusong:'#c7b78a',linchong:'#778898',zhaoyun:'#3d5067'
  };
  const tau=2*Math.PI;
  const seed=n=>{const v=Math.sin(n*13.67+.79)*4315.679;return v-Math.floor(v)};
  function fill(c,color,draw){c.beginPath();draw(c);c.fillStyle=color;c.fill()}
  function stroke(c,color,width,draw){c.beginPath();draw(c);c.strokeStyle=color;c.lineWidth=width;c.stroke()}
  function hill(c,w,y,relief,offset,color){
    // Ridge lines have a long watershed and short broken outcrops drawn at two scales.
    fill(c,color,p=>{
      p.moveTo(-8,608);
      for(let i=0;i<=100;i++){
        const x=w*i/100,from=x/460+offset;
        const ridge=Math.sin(from*4.1)+.43*Math.sin(from*9.7+.6)+.25*Math.sin(from*21.3)+.13*(seed(i+offset)-.5);
        p.lineTo(x,y-ridge*relief);
      }
      p.lineTo(w+8,608);p.closePath();
    });
  }
  function roof(c,x,y,size,ink,light,tiers=2){
    c.save();c.translate(x,y);c.scale(size,size);
    c.fillStyle=ink;c.fillRect(-15,-33,30,34);
    for(let i=0;i<tiers;i++){
      const z=-23-i*17,r=36-i*8;
      c.fillStyle=ink;c.fillRect(-r*.44,z-12,r*.88,13);
      fill(c,ink,p=>{p.moveTo(-r,z-6);p.quadraticCurveTo(-r*.67,z-2,0,z-19);
        p.quadraticCurveTo(r*.75,z-1,r,z-6);p.lineTo(r-4,z-1);p.quadraticCurveTo(0,z+4,-r+4,z-1);p.closePath()});
      stroke(c,light,1.1,p=>{p.moveTo(-r,z-6);p.quadraticCurveTo(-r*.67,z-2,0,z-19);p.quadraticCurveTo(r*.75,z-1,r,z-6)});
      c.fillStyle=light;for(let b=-1;b<2;b++)c.fillRect(b*8-1.3,z-9,2.6,4.2);
    }
    c.restore();
  }
  function flags(c,x,y,size,ink,light){
    c.save();c.translate(x,y);c.scale(size,size);
    for(let i=0;i<5;i++){
      const px=i*19,head=-57-(i%3)*15;
      stroke(c,ink,2,p=>{p.moveTo(px,2);p.lineTo(px+9,head-6)});
      fill(c,i%2?ink:light,p=>{p.moveTo(px+8,head);p.quadraticCurveTo(px+20,head-7,px+31,head+2);
        p.lineTo(px+45,head);p.lineTo(px+34,head+8);p.lineTo(px+39,head+12);p.quadraticCurveTo(px+23,head+9,px+6,head+18);p.closePath()});
    }
    c.restore();
  }
  function bamboo(c,x,y,size,dir,ink){
    c.save();c.translate(x,y);c.scale(size*dir,size);
    for(let k=0;k<5;k++){
      const base=k*17,lean=16+seed(k+5)*79,ht=245+82*seed(k+16);
      const px=t=>base+lean*t*t;
      stroke(c,ink,5.8-k*.6,p=>{p.moveTo(base,0);p.quadraticCurveTo(base+1,-ht*.56,px(1),-ht)});
      for(let n=1;n<=6;n++){
        const t=n/7,xx=px(t),yy=-ht*t,d=n%2?1:-1,len=20+seed(k*7+n)*23;
        stroke(c,ink,1.6,p=>{p.moveTo(xx,yy+3);p.lineTo(xx+len*d,yy-17);p.lineTo(xx+(len+16)*d,yy-29)});
        for(let l=0;l<3;l++){
          const bx=xx+(12+9*l)*d,by=yy-6-l*5,dx=d*(21+l*2),dy=l===1?-19:9;
          fill(c,ink,p=>{p.moveTo(bx,by);p.quadraticCurveTo(bx+dx*.41,by+dy*.28-6,bx+dx,by+dy);
            p.quadraticCurveTo(bx+dx*.39,by+dy*.65+4,bx,by)});
        }
      }
    }c.restore();
  }
  function pine(c,x,y,s,ink,snow){
    c.save();c.translate(x,y);c.scale(s,s);
    stroke(c,ink,4,p=>{p.moveTo(0,0);p.quadraticCurveTo(-6,-37,0,-83)});
    for(let i=0;i<5;i++){
      const top=-88+i*14,span=10+4.7*i;
      fill(c,ink,p=>{p.moveTo(-span,top+23);p.quadraticCurveTo(-span*.39,top+15,0,top);
        p.quadraticCurveTo(span*.46,top+16,span,top+19);p.quadraticCurveTo(4,top+31,-span,top+23)});
      stroke(c,snow,1.7,p=>{p.moveTo(-span,top+23);p.quadraticCurveTo(-span*.39,top+15,0,top)});
    }c.restore();
  }
  function lotus(c,x,y,s,ink,gold){
    c.save();c.translate(x,y);c.scale(s,s);stroke(c,ink,2,p=>{p.moveTo(0,0);p.quadraticCurveTo(4,19,2,32)});
    for(const a of [-1.16,1.16,-.67,.67,0]){
      c.save();c.rotate(a);c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(-11,-11,0,-26);
      c.quadraticCurveTo(10,-13,0,0);c.fillStyle=ink;c.fill();c.strokeStyle=gold;c.lineWidth=1.2;c.stroke();c.restore();
    }c.restore();
  }
  function drawPlate(c,im,scene,x,y,w,h){
    if(!im?.naturalWidth)return;
    const [,left,span]=scene.plate,sw=im.naturalWidth*span,sh=im.naturalHeight;
    const fit=Math.max(w/sw,h/sh),cw=w/fit,ch=h/fit;
    c.save();c.globalAlpha=scene.opacity;
    c.drawImage(im,left*im.naturalWidth+(sw-cw)*.5,(sh-ch)*.5,cw,ch,x,y,w,h);c.restore();
  }
  function landscape(c,id,s,w,image){
    const sky=c.createLinearGradient(0,0,w*.12,565);
    sky.addColorStop(0,s.sky);sky.addColorStop(.69,s.haze);sky.addColorStop(1,s.ink);
    c.fillStyle=sky;c.fillRect(0,0,w,600);
    const water=id==='bajie'||id==='shaseng';
    if(!water)drawPlate(c,image,s,0,0,w,id==='tangseng'?600:520);
    if(water||id==='wukong'){
      const mx=w*(id==='shaseng'?.83:.17),my=id==='wukong'?122:146,r=id==='bajie'?43:32;
      const glow=c.createRadialGradient(mx,my,r*.82,mx,my,r*2.7);
      glow.addColorStop(0,s.light+'5c');glow.addColorStop(1,s.light+'00');
      c.fillStyle=glow;c.fillRect(mx-3*r,my-3*r,6*r,6*r);fill(c,s.light+'cd',p=>p.arc(mx,my,r,0,tau));
    }
    hill(c,w,water?292:385,id==='shaseng'?14:26,1.8,s.ink+'79');
    hill(c,w,water?329:434,id==='shaseng'?9:20,4.9,s.ink+'ab');
    if(water){
      const plane=c.createLinearGradient(0,322,0,600);
      plane.addColorStop(0,s.haze);plane.addColorStop(1,s.near);c.fillStyle=plane;c.fillRect(0,339,w,261);
      drawPlate(c,image,s,0,339,w,261);
      const mist=c.createLinearGradient(0,339,0,458);mist.addColorStop(0,s.haze);mist.addColorStop(.42,s.haze+'bc');mist.addColorStop(1,s.haze+'00');
      c.fillStyle=mist;c.fillRect(0,339,w,119);
      for(let i=0;i<25;i++){
        const y=339+seed(i+20)*48,x=seed(i+49)*w,len=7+seed(i+52)*58;
        stroke(c,s.light+'58',.8+seed(i)*1.2,p=>{p.moveTo(x,y);p.quadraticCurveTo(x+len*.48,y-2,x+len,y-1)});
      }
    }
    switch(id){
      case 'guanyu':{
        const y=417;c.fillStyle=s.ink;c.fillRect(0,y-15,w*.22,30);
        for(let x=0;x<w*.22;x+=16)c.fillRect(x,y-21,7,8);
        roof(c,w*.124,y-14,1.55,s.ink,s.light+'95');flags(c,w*.012,y-7,.7,s.ink,s.light+'95');break;
      }
      case 'bajie':{
        const bridgeX=w*.70;
        for(let k=0;k<3;k++)roof(c,w*(.065+.081*k),339,1.39-k*.22,s.ink,s.light+'ac',k===1?3:2);
        // Open arches let the reflected moonlit bank show between the piers.
        fill(c,s.ink,p=>{
          p.moveTo(bridgeX,339);p.quadraticCurveTo(bridgeX+w*.15,320,w+3,330);p.lineTo(w+3,355);
          for(let k=2;k>=0;k--){const x=bridgeX+k*w*.101,span=w*.101;p.lineTo(x+span,355);p.bezierCurveTo(x+span*.91,330,x+span*.18,330,x,355)}
          p.closePath();
        });break;
      }
      case 'shaseng':{
        // Broken stone gate emerging from the ochre banks of the Liusha River.
        const bx=w*.115;
        fill(c,s.ink+'b5',p=>{p.moveTo(0,338);p.quadraticCurveTo(w*.15,331,w*.29,340);p.quadraticCurveTo(w*.40,343,w*.44,352);
          p.quadraticCurveTo(w*.25,345,w*.21,354);p.quadraticCurveTo(w*.17,361,0,368);p.closePath()});
        fill(c,s.ink+'aa',p=>{p.moveTo(w,344);p.quadraticCurveTo(w*.83,335,w*.66,351);p.quadraticCurveTo(w*.75,352,w*.78,356);
          p.quadraticCurveTo(w*.9,354,w,369);p.closePath()});
        for(let i=0;i<3;i++){
          const x=bx+i*22,y=331+i*1.8,ht=51-i*14;
          fill(c,s.ink,p=>{p.moveTo(x-7,y);p.lineTo(x-5,y-ht+5);p.lineTo(x+1,y-ht-2);p.lineTo(x+6,y-ht+1);p.lineTo(x+8,y);p.closePath()});
          stroke(c,s.light+'87',1.4,p=>{p.moveTo(x-6,y-2);p.lineTo(x-4,y-ht+6);p.lineTo(x+1,y-ht-2)});
        }
        stroke(c,s.ink,7,p=>{p.moveTo(bx-13,293);p.lineTo(bx+28,296)});break;
      }
      case 'tangseng':
        roof(c,w*.12,414,1.64,s.ink,s.light+'bd',4);
        for(let i=0;i<10;i++){const side=i%2===0?-1:1;lotus(c,side<0?w*(.02+.035*i):w*(1-.014*i),439+seed(i)*52,.83+seed(i+10)*1.30,s.ink,s.light+'da')}
        break;
      case 'wusong':
        for(const side of [-1,1]){bamboo(c,side<0?-10:w+2,465,.80,-side,s.ink+'af');bamboo(c,side<0?-42:w+35,515,1.38,-side,s.near+'ec')}break;
      case 'linchong':
        roof(c,w*.84,397,1.02,s.ink,s.light+'d9');
        for(let i=0;i<12;i++){const x=i%2?w*(.85+seed(i)*.15):w*seed(i)*.22;pine(c,x,436+seed(i+6)*32,.56+seed(i+25)*1.13,s.ink,s.light+'c9')}
        break;
      case 'zhaoyun':
        for(let i=0;i<4;i++)flags(c,i<2?w*.015+i*75:w*.85+(i-2)*57,426+i*6,.7+i*.13,s.ink,i%2?'#89666c':'#63758b');break;
      case 'wukong':{
        const x=w*.15;
        fill(c,s.ink,p=>{p.moveTo(0,344);p.lineTo(x-24,315);p.lineTo(x+14,302);p.lineTo(x+23,308);
          p.lineTo(x-2,338);p.lineTo(x+4,361);p.lineTo(x-11,398);p.lineTo(x-44,439);p.lineTo(0,462);p.closePath()});
        for(let k=0;k<9;k++){
          const xx=x-12+k*2.7;stroke(c,s.light+'95',1.3,p=>{p.moveTo(xx,311);p.quadraticCurveTo(xx-21,353,xx-15,400+k*2);p.lineTo(xx-21,415+k)});
        }break;
      }
    }
    const floor=c.createLinearGradient(0,431,0,600);floor.addColorStop(0,s.near+'00');floor.addColorStop(.69,s.near+'b0');floor.addColorStop(1,s.near+'eb');
    c.fillStyle=floor;c.fillRect(0,431,w,169);
    // A soft, static pocket of mist sits behind the performer; edge landmarks retain their texture.
    c.save();
    c.translate(w*(w>=625?.38:.50),235);c.scale(Math.min(w*.46,340),255);
    const pocket=c.createRadialGradient(0,0,0,0,0,1),tint=stageMist[id];
    pocket.addColorStop(0,tint+'99');pocket.addColorStop(.57,tint+'65');pocket.addColorStop(1,tint+'00');
    c.fillStyle=pocket;c.fillRect(-1,-1,2,2);c.restore();
    // Broad tonal space preserves the painted texture behind the final calligraphy.
    const wide=w>=670,shade=wide?c.createLinearGradient(w*.50,0,w,0):c.createLinearGradient(0,408,0,600);
    shade.addColorStop(0,s.near+'00');shade.addColorStop(.5,s.near+'4b');shade.addColorStop(1,s.near+'65');
    c.fillStyle=shade;c.fillRect(0,0,w,600);
  }
  return function drawVictorySetting(c,run,w,h,clock,quiet){
    const id=run.hero.id,s=scenes[id];if(!s||!w||!h)return;
    const plateId=s.plate[0];
    if(!run.settingPrimed){primeCinePaint(plateId);run.settingPrimed=true}
    const image=CINE_PAINT[plateId],hasPlate=Boolean(image?.complete&&image.naturalWidth);
    let frame=run.setting;
    if(!frame||frame.w!==w||frame.h!==h||frame.hasPlate!==hasPlate){
      const canvas=document.createElement('canvas'),ratio=Math.min(1.6,1500/Math.max(w,h),devicePixelRatio||1);
      canvas.width=Math.max(1,Math.round(w*ratio));canvas.height=Math.max(1,Math.round(h*ratio));
      const p=canvas.getContext('2d'),unit=canvas.height/600;
      p.scale(unit,unit);landscape(p,id,s,canvas.width/unit,hasPlate?image:null);
      frame=run.setting={canvas,w,h,hasPlate};
    }
    const still=quiet||compactEnabled(),t=still?2.9:Math.min(clock,4.8);
    c.save();
    const reveal=quiet?1:ease((clock+.06)/.60);
    c.globalAlpha*=reveal;
    // Gentle camera drift at the rear, independently moving mist on the nearer ground.
    const drift=still?0:Math.sin(t*.57)*.008;
    c.drawImage(frame.canvas,-w*(.008+drift),-h*.006,w*1.016,h*1.012);
    const water=id==='bajie'||id==='shaseng',snow=id==='linchong';
    if(water||id==='wukong'){
      for(let i=0;i<7;i++){
        const x=((seed(i+18)+t*(.006+i*.0007))%1)*w,y=h*(water?.62+seed(i+61)*.16:.56+seed(i+61)*.12);
        const ww=w*(.036+.064*seed(i+14));
        stroke(c,s.light+(water?'65':'47'),Math.max(.75,h*.002),p=>{p.moveTo(x-ww,y);p.bezierCurveTo(x-ww*.4,y-h*.006,x,y+h*.003,x+ww,y-h*.004)});
      }
    }else{
      for(let i=0;i<(snow?22:10);i++){
        const u=(seed(i+93)+t*(snow?.042:.017))%1,xx=(seed(i+36)+.018*Math.sin(u*5+i))*w;
        const yy=(snow?u:1-u)*h*.85;
        stroke(c,s.light+(snow?'9f':'74'),Math.max(.8,h*.002),p=>{p.moveTo(xx,yy);p.lineTo(xx+(snow?-2:2),yy+(snow?3:-1))});
      }
    }
    c.restore();
  };
})();
