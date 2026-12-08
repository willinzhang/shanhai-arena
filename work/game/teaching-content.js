// The teacher page writes one revision; each new game reads the published selection.
const teachingStorageKey='shanhai-teaching-v1';
function usesLocalContent(){
  return location.protocol==='file:' || document.documentElement.hasAttribute('data-static-demo');
}
function initialTeachingState(){
  const config=()=>({pack:'',only:false,types:['choice','spelling']});
  return {packs:[],games:{arena:config(),siege:config()}};
}
function localTeaching(){
  const saved=localStorage.getItem(teachingStorageKey);
  return saved?JSON.parse(saved):{revision:0,state:initialTeachingState()};
}
function localPolicy(game){
  const {state,revision}=localTeaching(),cfg=state.games[game],pack=state.packs.find(p=>p.id===cfg.pack);
  return {...cfg,version:revision,name:pack?.name||'',only:!!pack&&cfg.only,
    questions:(pack?.questions||[]).map(r=>({...r,id:'pack/'+pack.id+'/'+r.id}))};
}
async function gamePolicy(game){
  if(usesLocalContent())return localPolicy(game);
  const res=await fetch(game==='siege'?'/api/siege/content':'/api/content/arena',{cache:'no-store'});
  if(!res.ok)throw Error('无法读取本局题包，请刷新后重试');
  return res.json();
}
function gameRows(base,policy){
  if(!policy.pack&&policy.types.length===2)return base;
  const seen=new Set(), rows=[];
  for(const row of [...policy.questions,...(policy.only?[]:base)]){
    const type=row.kind==='spelling'?'spelling':'choice';
    const key=JSON.stringify([row.grade,row.subject,type,row.q.trim().toLowerCase()]);
    if(!seen.has(key)&&policy.types.includes(type)){seen.add(key);rows.push(row)}
  }
  return rows;
}
