// The workshop and the custom commander's in-game close-up use the same cast.
const siegeCommanderCast = (() => {
  const unit=n=>Math.max(0,Math.min(1,n));
  function smooth(n){n=unit(n);return n*n*(3-2*n)}
  function draw(ctx,pack,phase,x,y,size,facing,reach,showMagic=true){
    const bookend=phase<.1?'idle':phase>.91?'exit':null;
    if(bookend&&pack.images[bookend]){
      HeroPacks.draw(ctx,pack,bookend,0,x,y,size,facing);
      return;
    }
    const tip=HeroPacks.drawCastPose(ctx,pack,phase,x,y,size,facing);
    if(!showMagic)return;
    const {x:px,y:py}=tip;
    const charge=smooth(phase/.31)*smooth((.65-phase)/.22);
    const release=(phase-.43)/.48;
    if(pack.preset==='thunder'){
      if(charge>0){
        const radius=size*(.025+.038*charge),glow=ctx.createRadialGradient(px,py,0,px,py,radius);
        glow.addColorStop(0,'#f5fcff');glow.addColorStop(.30,'#9bcfff');glow.addColorStop(1,'rgba(70,120,245,0)');
        ctx.save();ctx.globalAlpha=charge*.9;ctx.fillStyle=glow;ctx.fillRect(px-radius,py-radius,radius*2,radius*2);ctx.restore();
        for(let k=0;k<3;k++){
          const a=phase*8+k*2*Math.PI/3;
          siegeSpellVfx.lightning(ctx,px,py,px+Math.cos(a)*radius,py+Math.sin(a)*radius,.5,11+k,size*.003,charge);
        }
      }
      siegeSpellVfx.lightning(ctx,px,py,px+facing*reach,py-size*.16,release,42,size*.007);
      siegeSpellVfx.sparks(ctx,px,py,size*.16,release,17,'#e0f0ff');
    }else{
      const extend=smooth((phase-.19)/.35),withdraw=smooth((phase-.67)/.33);
      const length=extend*(1-withdraw);
      if(length<=0)return;
      const point=u=>[px+facing*(reach*u*length+Math.sin(u*8-phase*7)*size*.08*u),
        py+size*(.13*Math.sin(u*9-phase*7)*u-.12*u-.09*Math.sin(Math.PI*u))];
      siegeSpellVfx.silk(ctx,point,0,1,size*.039,phase*7,length,true);
    }
  }
  return {draw};
})();
