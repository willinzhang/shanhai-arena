// Shared materials for the hero close-up and the battlefield. All paths use the match clock.
const siegeSpellVfx = (() => {
  const tau=2*Math.PI;
  const fabric=new Image();
  fabric.src=SIEGE_ART['magic-damask'];
  const clamp=n=>Math.max(0,Math.min(1,n));
  const smooth=n=>{n=clamp(n);return n*n*(3-2*n)};
  const noise=n=>{const a=Math.sin(n*127.1+23.17)*43758.5453;return a-Math.floor(a)};
  function lightningPath(x,y,tx,ty,key,reach,roughness){
    const dx=tx-x,dy=ty-y,len=Math.max(1,Math.hypot(dx,dy));
    const nx=-dy/len,ny=dx/len,points=[];
    const bend=(i,t)=>Math.sin(Math.PI*t)*(Math.sin(t*9+key)*.48+Math.sin(t*19-key)*.18+(noise(key+i)-.5)*.78)*roughness;
    let last=0;
    for(let i=0;i<=28;i++){
      const t=i/28,d=bend(i,t);
      if(t>reach){
        const f=(reach-(i-1)/28)*28,tail=last+(d-last)*f;
        points.push([x+dx*reach+nx*tail,y+dy*reach+ny*tail]);break;
      }
      points.push([x+dx*t+nx*d,y+dy*t+ny*d]);last=d;
    }
    return points;
  }
  function stroke(ctx,points){
    if(points.length<2)return;
    ctx.beginPath();ctx.moveTo(...points[0]);
    for(let i=1;i<points.length;i++)ctx.lineTo(...points[i]);
    ctx.stroke();
  }
  function lightning(ctx,x,y,tx,ty,t,seed,width,alpha=1){
    if(t<=0||t>=1||alpha<=0)return;
    const distance=Math.hypot(tx-x,ty-y);
    const reach=smooth(t/.23),fade=smooth((1-t)/.35);
    const channel=Math.floor(Math.max(0,t-.36)*3.4);
    const shape=seed+channel*31;
    const main=lightningPath(x,y,tx,ty,shape,reach,distance*.11);
    const branches=[];
    for(let i=0;i<7;i++){
      const index=4+i*3;
      if(index>=main.length-1)break;
      const [bx,by]=main[index];
      const dx=tx-x,dy=ty-y,flip=i%2?1:-1;
      const spread=flip*(.09+.19*noise(seed+i));
      const length=.09+.14*noise(seed+i+8);
      const branch=lightningPath(bx,by,bx+dx*length-dy*spread,by+dy*length+dx*spread,
        shape+i+17,smooth((reach-index/28)*6),distance*.033);
      branches.push(branch);
      if(i%2===0&&branch.length>16){
        const [sx,sy]=branch[15];
        branches.push(lightningPath(sx,sy,sx+dx*.07+dy*spread*.23,sy+dy*.07-dx*spread*.23,
          shape+i+56,1,distance*.015));
      }
    }
    ctx.save();ctx.globalCompositeOperation='lighter';ctx.lineCap='round';ctx.lineJoin='round';
    const returnStroke=.56+.44*Math.exp(-((t-.38)**2)/.02);
    const power=alpha*fade*returnStroke;
    for(const [weight,colour,intensity] of [[9,'#3c63ff',.14],[4.2,'#7899ff',.30],[1.5,'#beeaff',.75],[.58,'#fffbeb',1]]){
      ctx.globalAlpha=power*intensity;ctx.strokeStyle=colour;ctx.lineWidth=Math.max(.35,width*weight);stroke(ctx,main);
      ctx.lineWidth=Math.max(.3,width*weight*.36);
      for(const branch of branches)stroke(ctx,branch);
    }
    // Pockets of hot plasma gather at kinks during the return stroke.
    for(let i=5;i<main.length;i+=8){
      const [px,py]=main[i],r=width*(3.5+2*noise(shape+i));
      const corona=ctx.createRadialGradient(px,py,0,px,py,r);
      corona.addColorStop(0,'rgba(235,249,255,.95)');
      corona.addColorStop(.18,'rgba(129,178,255,.56)');
      corona.addColorStop(1,'rgba(64,90,245,0)');
      ctx.globalAlpha=power*(.4+.5*noise(shape+i));ctx.fillStyle=corona;
      ctx.fillRect(px-r,py-r,2*r,2*r);
    }
    ctx.restore();
  }

  // A two-sided strip: signed width turns the cloth over; both hems and the woven motif follow its face.
  function silk(ctx,point,start,end,width,phase,alpha=1,looseTip=false){
    if(end<=start||width<.3||alpha<=0)return;
    const count=Math.max(10,Math.min(96,Math.ceil((end-start)*90)));
    const edge=[],weft=[];
    for(let i=0;i<=count;i++){
      const u=start+(end-start)*i/count;
      const [x,y]=point(u),next=point(u+.001),dx=next[0]-x,dy=next[1]-y;
      const len=Math.hypot(dx,dy)||1;
      const twist=Math.cos(u*8.2-phase+.34*Math.sin(u*13+phase*.5));
      const taper=looseTip?.17+.83*smooth((end-u)/.12):.88+.12*Math.sin(Math.PI*u);
      const half=width*.5*taper*(.035+.965*Math.abs(twist))*(twist<0?-1:1);
      const nx=-dy/len*half,ny=dx/len*half;
      edge.push({x,y,nx,ny,light:.5+.5*Math.sin(u*12-phase+.4),front:twist>=0});
      weft.push(.32*Math.sin(u*61+phase*.15));
    }
    function at(v,k){return [v.x+v.nx*k,v.y+v.ny*k]}
    ctx.save();ctx.globalAlpha*=alpha;ctx.lineJoin='round';
    for(let i=0;i<count;i++){
      const a=edge[i],b=edge[i+1],q=a.light;
      const grad=ctx.createLinearGradient(...at(a,-1),...at(a,1));
      const base=a.front?1:.64;
      const red=Math.round((157+79*q)*base),green=Math.round((15+34*q)*base);
      grad.addColorStop(0,'#6a1124');grad.addColorStop(.18,`rgb(${red},${green},${34+q*18})`);
      grad.addColorStop(.52,`rgb(${Math.min(255,red+33)},${green+28},${52+q*25})`);
      grad.addColorStop(.83,`rgb(${red},${green},35)`);grad.addColorStop(1,'#790e25');
      ctx.fillStyle=grad;
      ctx.beginPath();ctx.moveTo(...at(a,-1));ctx.lineTo(...at(b,-1));ctx.lineTo(...at(b,1));ctx.lineTo(...at(a,1));ctx.closePath();ctx.fill();
      // Map the photographed silk across the strip; the reverse face turns into shade.
      if(fabric.naturalWidth){
        const dx=b.x-a.x,dy=b.y-a.y,nx=(a.nx+b.nx)/2,ny=(a.ny+b.ny)/2;
        const u=start+(end-start)*(i+.5)/count;
        const tile=Math.abs((u*2.4)%2-1);
        const sw=Math.max(1,fabric.width*(end-start)*2.4/count);
        const sample=Math.min(fabric.width-sw,tile*(fabric.width-sw));
        ctx.save();ctx.clip();ctx.transform(dx,dy,2*nx,2*ny,a.x,a.y);
        ctx.globalAlpha*=a.front?.90:.66;
        ctx.drawImage(fabric,sample,0,sw,fabric.height,-.06,-.60,1.12,1.20);
        ctx.fillStyle=a.front?`rgba(255,183,121,${.24*q**3})`:'rgba(87,5,22,.32)';
        ctx.fillRect(-.06,-.60,1.12,1.20);ctx.restore();
      }
      // Anisotropic satin has a narrow grazing highlight that travels across the weave as it turns.
      const sheen=ctx.createLinearGradient(...at(a,-1),...at(a,1));
      const peak=.34+.23*q;
      sheen.addColorStop(0,'rgba(45,3,22,.25)');
      sheen.addColorStop(peak-.21,'rgba(255,118,90,.02)');
      sheen.addColorStop(peak,`rgba(255,174,147,${a.front?.16+.29*q:.10+.17*q})`);
      sheen.addColorStop(peak+.16,'rgba(255,118,88,.06)');
      sheen.addColorStop(1,'rgba(83,4,22,.27)');
      ctx.fillStyle=sheen;ctx.fill();
      // The fine cross seam also covers subpixel cracks between neighboring facets.
      ctx.strokeStyle=`rgba(${red},${green},38,.6)`;ctx.lineWidth=.7;stroke(ctx,[at(a,-.94),at(a,.94)]);
    }
    for(const pos of [-.86,.86]){
      ctx.lineWidth=Math.max(.65,width*.034);ctx.strokeStyle='#edba68';stroke(ctx,edge.map(v=>at(v,pos)));
    }
    if(!fabric.naturalWidth){
      ctx.strokeStyle='rgba(255,195,104,.78)';ctx.lineWidth=Math.max(.55,width*.021);
      stroke(ctx,edge.map((v,i)=>at(v,weft[i])));
    }
    ctx.restore();
  }

  function sparks(ctx,x,y,radius,phase,seed,colour){
    if(phase<=0||phase>=1)return;
    ctx.save();ctx.globalCompositeOperation='lighter';ctx.strokeStyle=colour;ctx.lineCap='round';
    for(let i=0;i<18;i++){
      const a=tau*noise(i+seed),speed=.25+.77*noise(i+seed+23),progress=1-(1-phase)**2;
      const dx=Math.cos(a)*radius*speed,dy=Math.sin(a)*radius*speed;
      ctx.globalAlpha=(1-phase)**1.4*(.36+.62*speed);ctx.lineWidth=Math.max(.7,radius*(.009+.012*speed));
      const px=x+dx*progress,py=y+dy*progress+radius*.24*phase*phase;
      stroke(ctx,[[px-dx*.075,py-dy*.075],[px,py]]);
    }
    ctx.restore();
  }
  return {lightning,silk,sparks};
})();
