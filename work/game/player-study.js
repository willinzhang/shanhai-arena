// Named profiles belong to a device slot. Anonymous seats and the CPU have no stored history.
const study = (() => {
  const prefix='shanhai-study-v1:';
  const states=new Map(), requests=new Map(), pending=new Map();
  const hexKey=/^[a-f0-9]{32,128}$/;
  let currentRound='', seats=[], matchStats=[], dealNumber=0;
  let warned=false;

  function nonce(){
    const bytes=crypto.getRandomValues(new Uint8Array(16));
    return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
  }
  function load(path,fallback){
    const value=localStorage.getItem(prefix+path);
    return value===null?fallback:JSON.parse(value);
  }
  function save(path,value){
    try{localStorage.setItem(prefix+path,JSON.stringify(value))}
    catch{throw Error('浏览器存储不可用，学习记录未保存')}
  }
  function profiles(){return load('profiles',[])}
  function create(name,avatar){
    name=String(name||'').trim();
    if(!name||[...name].length>32||/[\u0000-\u001f\u007f]/.test(name))throw Error('请输入 1 到 32 个字的昵称');
    if(!ROSTER.some(hero=>hero.id===avatar))throw Error('请选择头像');
    const profile={key:nonce(),name,avatar};
    save('profiles',[...profiles(),profile]);
    return profile;
  }
  function profileFor(key){return profiles().find(p=>p.key===key&&hexKey.test(key))||null}
  function active(slot){
    try{
      const key=load('slots',[null,null])[slot];
      return key?profileFor(key):null;
    }catch{return null}
  }
  function select(slot,key){
    if(slot!==0&&slot!==1)throw Error('玩家位置无效');
    const slots=load('slots',[null,null]);
    if(key!==null){
      if(!profileFor(key))throw Error('找不到玩家档案');
      if(slots[1-slot]===key){
        if(!solo&&!net.enabled)throw Error('另一位玩家已选用这个档案');
        slots[1-slot]=slots[slot]; // Move the two saved players together when changing the single active seat.
      }
    }
    slots[slot]=key;save('slots',slots);
    return key===null?null:profileFor(key);
  }

  function empty(){
    return {mistakes:[],stats:Object.fromEntries(SUBJECTS.map(s=>[s,{total:0,correct:0}])),previousRound:null};
  }
  function today(){
    const d=new Date();
    return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
  }
  function snapshot(row){
    const {id,grade,subject,unit,q,options}=row;
    const answer=typeof row.answer==='number'?options[row.answer]:row.answer;
    return {id,grade,subject,unit,q,options:options.slice(),answer};
  }
  function apply(record,action,day){
    const practice=action.op==='practice';
    const item=record.mistakes.find(m=>m.id===(practice?action.id:action.row.id));
    const row=practice?item:action.row;
    if(!row||!row.options.includes(action.value))throw Error('题目或所选答案已更新，请重新打开');
    const correct=action.value===row.answer;
    const stats=record.stats[row.subject]??={total:0,correct:0};
    stats.total++;if(correct)stats.correct++;
    if(!practice)record.previousRound=action.round;
    if(!correct){
      const updated={...snapshot(row),wrong:action.value,count:(item?.count||0)+1,days:[],mastered:false,
        lastRound:action.round||null,lastWrong:day,masteredOn:null};
      if(item)Object.assign(item,updated);else record.mistakes.push(updated);
    }else if(item&&!item.mastered&&!item.days.includes(day)){
      item.days.push(day);
      if(item.days.length>=2){item.mastered=true;item.masteredOn=day}
    }
    return record;
  }

  // Keep each unconfirmed answer under its own key. Other windows can retry an
  // event safely, including a POST which reached the host before a disconnect.
  function restoreQueue(key){
    const entries=new Map();
    const start=prefix+'pending:'+key+':';
    for(let i=0;i<localStorage.length;i++){
      const name=localStorage.key(i);
      if(name?.startsWith(start)){
        const value=localStorage.getItem(name);
        if(value){const item=JSON.parse(value);entries.set(item.action.event,item)}
      }
    }
    for(const [event,item] of pending.get(key)||[])entries.set(event,item);
    pending.set(key,new Map([...entries].sort((a,b)=>a[1].time-b[1].time)));
  }
  function historyFor(key){
    if(localMode)return load('history:'+key,empty());
    const record=JSON.parse(JSON.stringify(states.get(key)||empty()));
    for(const item of pending.get(key)?.values()||[])apply(record,item.action,item.day);
    return record;
  }
  function serial(key,run){
    const task=(requests.get(key)||Promise.resolve()).catch(()=>{}).then(run);
    requests.set(key,task);
    return task.finally(()=>{if(requests.get(key)===task)requests.delete(key)});
  }
  async function send(profile,action){
    let res;
    try{
      res=await fetch('/api/records',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({...profile,...action}),signal:AbortSignal.timeout(8000)});
    }catch{throw Error('学习记录连接失败，请重试')}
    const data=await res.json().catch(()=>({}));
    if(!res.ok||!Array.isArray(data.mistakes)||!data.stats)throw Error(data.error||'学习记录读取失败，请重试');
    states.set(profile.key,data);return data;
  }
  function warnPending(){
    if(!warned){warned=true;message('学习记录等待同步，下次连接后重试')}
  }
  async function flush(profile){
    const queue=pending.get(profile.key);
    if(!queue)return;
    for(const [event,item] of queue){
      await send(profile,item.action);
      localStorage.removeItem(prefix+'pending:'+profile.key+':'+event);
      queue.delete(event);
    }
    warned=false;
  }
  async function read(key){
    const profile=profileFor(key);
    if(!profile)throw Error('请先选择玩家档案');
    if(localMode)return historyFor(key);
    return serial(key,async()=>{
      restoreQueue(key);await flush(profile);
      return send(profile,{op:'read'});
    });
  }
  async function prepare(){
    const people=(solo?[0]:[0,1]).map(active).filter(Boolean);
    await Promise.all(people.map(p=>read(p.key)));
  }
  function write(profile,action){
    const key=profile.key,day=today();
    if(localMode){
      const record=apply(historyFor(key),action,day);
      save('history:'+key,record);
      return record;
    }
    const item={action,day,time:Date.now()};
    save('pending:'+key+':'+action.event,item);
    if(!pending.has(key))pending.set(key,new Map());
    pending.get(key).set(action.event,item);
    return serial(key,async()=>{await flush(profile);return historyFor(key)});
  }
  async function practice(key,id,value,event=nonce()){
    const profile=profileFor(key);
    if(!profile)throw Error('请先选择玩家档案');
    const item=historyFor(key).mistakes.find(m=>m.id===id);
    if(!item||!item.options.includes(value))throw Error('题目或所选答案已更新，请重新打开');
    return write(profile,{op:'practice',event,id,value});
  }

  function begin(){
    currentRound=nonce();dealNumber=0;
    if(round===1||!matchStats.length)matchStats=[0,1].map(()=>({wrong:new Set(),reviewed:0,correct:0}));
    seats=[0,1].map(side=>{
      const profile=solo&&side===1?null:active(side);
      let candidates=[];
      if(profile){
        const data=historyFor(profile.key);
        const previous=round>1&&seats[side]?.profile?.key===profile.key?seats[side].roundId:data.previousRound;
        candidates=data.mistakes.filter(m=>!m.mastered).sort((a,b)=>
          Number(!!previous&&b.lastRound===previous)-Number(!!previous&&a.lastRound===previous)
          ||b.count-a.count||b.lastWrong.localeCompare(a.lastWrong));
      }
      return {profile,roundId:currentRound,candidates,planned:[],reserved:new Set(),unresolved:new Set(candidates.map(m=>m.id)),
        wrong:new Set(),reviewed:0,correct:0,reviewId:null,answered:false};
    });
  }
  function planReviews(pool){
    const byId=new Map(pool.map(q=>[q.id,q]));
    const remaining=seats.map(s=>s.candidates.filter(m=>{
      const q=byId.get(m.id);return q&&q.grade===m.grade&&q.subject===m.subject;
    }));
    for(const n of [2,5]){
      const first=remaining[1].length&&remaining[1].length<remaining[0].length?1:0;
      for(const i of [first,1-first]){
        const partner=seats[1-i].planned[n]?.id;
        const pos=remaining[i].findIndex(m=>m.id!==partner);
        if(pos<0)continue;
        const [m]=remaining[i].splice(pos,1);
        seats[i].planned[n]=m;seats[i].reserved.add(m.id);
      }
    }
  }
  function deal(draw,pool){
    dealNumber++;
    if(dealNumber===1)planReviews(pool);
    for(const seat of seats){seat.reviewId=null;seat.answered=false}
    const reviews=seats.map(s=>s.planned[dealNumber]);
    const rows=draw.next({include:reviews.map(m=>m?.id),avoid:seats.map(s=>s.unresolved),reserved:seats.map(s=>s.reserved)});
    return rows.map((q,i)=>{
      const seat=seats[i],review=reviews[i];
      if(!review||review.id!==q.id)return q;
      seat.reviewId=q.id;
      return {...q,studyReview:true,q:review.q,unit:review.unit,options:review.options.slice(),answer:review.options.indexOf(review.answer)};
    });
  }
  function replacement(draw,side,previous,opponent){
    const seat=seats[side];
    seat.answered=false;seat.reviewId=null;
    return draw.replacement(side,previous,opponent,seat.unresolved,seat.reserved);
  }
  function answer(side,row,value,correct){
    const seat=seats[side];
    if(!seat||seat.answered||!seat.profile||typeof value!=='string')return;
    const rendered=snapshot(row);
    if(!rendered.options.includes(value)||!rendered.options.includes(rendered.answer))return;
    seat.answered=true;
    if(seat.reviewId===row.id){
      seat.reviewed++;matchStats[side].reviewed++;
      if(correct){seat.correct++;matchStats[side].correct++}
    }
    if(!correct){
      seat.wrong.add(row.id);matchStats[side].wrong.add(row.id);seat.unresolved.add(row.id);
    }
    try{
      const result=write(seat.profile,{op:'localAnswer',event:nonce(),round:currentRound,row:rendered,value});
      if(!localMode)result.catch(warnPending);
      return result;
    }catch(err){message(err.message)}
  }
  function roundStats(side){
    const counters=phase==='finished'?matchStats[side]:seats[side];
    return {wrongIds:[...counters?.wrong||[]],reviewed:counters?.reviewed||0,correct:counters?.correct||0};
  }
  return {profiles,create,select,active,read,practice,prepare,begin,deal,replacement,answer,roundStats};
})();
