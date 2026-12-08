// Distances are fractions of the lane. All timers belong to the match clock.
// The extra windup belongs to the illustrated cast. Battlefield cues keep their offsets from impact.
const SIEGE_CAST_WINDUP=.65;
function createSiegeBattle(duration=90,maxGateHp=360,answersPerSkill=6,commanders=[]){
  const presets=['thunder','binding'];
  for(const p of commanders)presets[p.side]=p.preset;
  const gates=[.095,.905],armyStats=[0,1].map(()=>({correct:0,wrong:0,soldiers:0,rams:0,charges:0,casts:0}));
  const gateAttackSlots=[0,0];
  const s={time:0,duration,maxGateHp,answersPerSkill,hp:[maxGateHp,maxGateHp],units:[],effects:[],armyStats,cast:null,over:false,winner:null};
  let nextUnit=0;
  function effect(type,side,x,targetX){s.effects.push({type,side,x,targetX,age:0})}
  function queueSpace(unit,front){
    if(!front)return Infinity;
    const distance=(front.x-unit.x)*(unit.side===0?1:-1);
    return distance-(front.kind==='ram'?.078:.047)-(unit.kind==='ram'?.078:.047);
  }
  function answer(side,correct){
    if(s.over)return;
    const stats=armyStats[side];
    if(!correct){stats.wrong++;return}
    stats.correct++;
    const ram=stats.correct%3===0,kind=ram?'ram':'soldier';
    stats[ram?'rams':'soldiers']++;
    if(stats.correct%answersPerSkill===0)stats.charges++;
    const hp=ram?140:110,rank=(stats.correct-1)%2;
    const unit={id:++nextUnit,kind,side,rank,x:gates[side],hp,maxHp:hp,attacking:false,bound:false,
      hit:0,dead:null,cooldown:0,bindUntil:0,swing:null,waiting:false,nextDamageAt:0};
    let front=null;
    for(const ally of s.units)if(ally.side===side&&ally.rank===rank&&ally.dead===null)front=ally;
    unit.reserve=queueSpace(unit,front)<0;
    s.units.push(unit);
    if(!unit.reserve)effect('spawn',side,gates[side],gates[side]);
    return kind;
  }
  function damage(unit,n){
    if(unit.dead!==null||s.time+1e-8<unit.nextDamageAt)return 0;
    const taken=Math.min(unit.hp,n,unit.maxHp/5);
    unit.hp-=taken;
    unit.hit=1;unit.nextDamageAt=s.time+.34;
    if(unit.hp===0){unit.dead=0;unit.attacking=false;unit.bound=false;unit.swing=null}
    return taken;
  }
  function contactFx(attacker,target,amount){
    s.effects.push({type:'hit',side:attacker.side,x:attacker.x,sourceId:attacker.id,damage:amount,
      targetX:target?.x??gates[1-attacker.side],targetId:target?.id??null,age:0});
  }
  function skill(side){
    if(s.over||s.cast||!armyStats[side].charges)return false;
    armyStats[side].charges--;armyStats[side].casts++;
    s.cast={side,start:s.time,marked:false,portrait:true,landed:false};
    return true;
  }
  function markTargets(cast){
    const side=cast.side,enemy=1-side,dir=side===0?1:-1;
    const thunder=presets[side]==='thunder';
    const targets=s.units.filter(u=>u.side===enemy&&u.dead===null&&!u.reserve)
      .sort((a,b)=>dir*(a.x-b.x)).slice(0,thunder?4:3);
    for(const unit of targets.length?targets:[null]){
      s.effects.push({type:thunder?'bolt':'ribbon',side,x:gates[side],targetX:unit?.x??gates[enemy],
        targetId:unit?.id??null,castId:cast.start,age:0});
    }
    cast.marked=true;
  }
  function stepMagic(dt){
    for(const fx of s.effects){
      fx.age+=dt;
      if(fx.targetId!=null&&fx.castId!==undefined){
        const unit=s.units.find(u=>u.id===fx.targetId);
        if(unit)fx.targetX=unit.x;
      }
    }
    s.effects=s.effects.filter(f=>f.age<(f.castId===undefined?1.25:1.75));
    const cast=s.cast;
    if(!cast)return;
    const t=s.time-cast.start-SIEGE_CAST_WINDUP,side=cast.side,enemy=1-side;
    const thunder=presets[side]==='thunder';
    if(!cast.marked&&t>=.54)markTargets(cast);
    cast.portrait=t<.85;
    if(!cast.landed&&t>=(thunder?.99:1.04)){
      cast.landed=true;
      for(const fx of s.effects.filter(f=>f.castId===cast.start)){
        if(fx.targetId===null){s.hp[enemy]=Math.max(0,s.hp[enemy]-(thunder?12:8));continue}
        const unit=s.units.find(u=>u.id===fx.targetId);
        if(!unit||unit.dead!==null)continue;
        if(thunder){unit.shockUntil=s.time+1.05;unit.boltAt=s.time}
        else{unit.bindUntil=s.time+3.6;unit.bound=true}
        fx.damage=damage(unit,thunder?34:12);
      }
      effect(thunder?'thunder':'silkSnap',side,gates[side],gates[enemy]);
    }
    if(t>=2.24)s.cast=null;
  }
  function step(dt){
    if(s.over||!(dt>0))return;
    dt=Math.min(.1,dt);
    s.time=Math.min(s.duration,s.time+dt);
    stepMagic(dt);
    const strikes=[],hits=[0,0],fronts=[[null,null],[null,null]];
    for(const u of s.units){
      u.hit=Math.max(0,u.hit-3.8*dt);
      if(u.dead!==null){u.dead+=dt;continue}
      const front=fronts[u.side][u.rank],space=queueSpace(u,front);
      fronts[u.side][u.rank]=u;
      if(u.reserve){
        if(space<0)continue;
        u.reserve=false;effect('spawn',u.side,u.x,u.x);
      }
      u.waiting=false;
      u.bound=s.time<u.bindUntil;
      if(u.bound||s.time<(u.shockUntil||0)){u.attacking=false;u.swing=null;continue}
      const enemy=1-u.side,dir=u.side===0?1:-1,ram=u.kind==='ram';
      let gap=Math.max(0,(gates[enemy]-u.x)*dir),target=null;
      for(const v of s.units){
        if(v.side!==enemy||v.dead!==null||v.reserve)continue;
        const d=(v.x-u.x)*dir;
        if(d<-.025)continue;
        const sameRank=v.rank===u.rank&&target&&target.rank!==u.rank;
        if((!target&&d<=gap)||d<gap-.003||(sameRank&&Math.abs(d-gap)<=.003)){gap=d;target=v}
      }
      const reach=target?(ram?.060:.037)+(target.kind==='ram'?.060:.037):(ram?.074:.056);
      if(u.swing&&u.swing.targetId!==(target?.id??null)&&!u.swing.landed)u.swing=null;
      if(gap>reach+.000001&&!u.swing){
        const move=Math.min(gap-reach,(ram?.043:.070)*dt,Math.max(0,space));
        u.attacking=false;u.waiting=move<.000001;u.x+=dir*move;continue;
      }
      if(!u.attacking)u.cooldown=((2*u.id+4)%5)*.072;
      u.attacking=true;
      u.cooldown-=dt;
      if(!u.swing){
        if(u.cooldown>0)continue;
        const hitAt=ram?.51:.31;
        // Stagger contacts at the same unit or gate before starting the windup.
        const contactTime=s.time-dt+Math.ceil(hitAt/dt-1e-8)*dt;
        const nextSlot=target?Math.max(target.nextDamageAt,target.nextAttackSlot||0):gateAttackSlots[enemy];
        if(contactTime+1e-8<nextSlot)continue;
        if(target)target.nextAttackSlot=contactTime+.34;
        else gateAttackSlots[enemy]=contactTime+.25;
        u.swing={age:0,hitAt,duration:ram?1.05:.66,landed:false,
          targetId:target?.id??null,targetX:target?.x??gates[enemy]};
        u.cooldown=ram?1.35:.83;
      }
      const swing=u.swing;
      swing.age+=dt;
      if(!swing.landed&&swing.age>=swing.hitAt){
        swing.age=swing.hitAt;swing.landed=true;
        if(target)strikes.push([u,target,ram?12:8]);
        else{const amount=ram?15:4;hits[enemy]+=amount;contactFx(u,null,amount)}
      }
      if(swing.age>=swing.duration)u.swing=null;
    }
    for(const [attacker,target,amount] of strikes){
      const taken=damage(target,amount);
      if(taken)contactFx(attacker,target,taken);
    }
    for(let i=0;i<2;i++)s.hp[i]=Math.max(0,s.hp[i]-hits[i]);
    s.units=s.units.filter(u=>u.dead===null||u.dead<1.9);
    if(s.time>=s.duration||Math.min(...s.hp)===0){
      s.over=true;s.winner=s.hp[0]===s.hp[1]?null:Number(s.hp[1]>s.hp[0]);
    }
  }
  return {s,answer,skill,step};
}
