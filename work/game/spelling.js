// Each subject gets one turn per cycle. English question types rotate within its turns.
function battleCategory(row){
  if(row.subject!=='英语')return 'choice';
  if(row.kind==='spelling'||row.kind==='vocabulary')return row.kind;
  if(row.kind==='phrase'||/词组|短语/.test(row.unit))return 'phrase';
  if(row.kind==='sentence'||/句子|句型/.test(row.unit))return 'sentence';
  return 'choice';
}
function battleOptionOrder(row){
  const order=shuffle(row.options.map((_,i)=>i));
  if(row.studyReview&&order.length>1&&order.every((value,index)=>value===index))order.push(order.shift());
  return order;
}
// A cycle covers the whole selected pool. A small category stops competing once it is exhausted.
function createBattleDraw(rows, progress={}) {
  const anagrams=new Map();
  const items=rows.map(row=>{
    if(row.kind==='spelling'){
      const word=row.q.trim().toLowerCase(),letters=[...word].sort().join('');
      if(!anagrams.has(letters))anagrams.set(letters,new Set());
      anagrams.get(letters).add(word);
    }
    return {row,id:row.id,subject:row.subject,type:battleCategory(row),family:drawFamily(row)};
  });
  const ids=new Set(items.map(i=>i.id));
  const seen=[0,1].map(i=>new Set((progress.seen?.[i]||[]).filter(id=>ids.has(id))));
  const recent=(progress.recent||[]).filter(id=>ids.has(id));
  const families=new Map(items.map(i=>[i.id,i.family]));
  const subjects=new Map(),types=new Map(),units=new Map(),difficulties=new Map();
  const last=Array.isArray(progress.last)?progress.last.slice():[null,null];
  let turn=0;
  function prefer(list,test){
    const subset=list.filter(test);
    return subset.length?subset:list;
  }
  function oldest(list,key,usage){
    let min=Infinity;
    for(const item of list)min=Math.min(min,usage.get(key(item))||0);
    return list.filter(item=>(usage.get(key(item))||0)===min);
  }
  const typeKey=item=>item.subject+'|'+item.type;
  const unitKey=item=>item.subject+'|'+(item.row.topic||item.row.unit||'');
  const difficultyKey=item=>String(item.row.difficulty??'');
  function pick(list,other,partner){
    list=prefer(list,item=>item.id!==last[1-other]);
    list=prefer(list,item=>!seen[other].has(item.id));
    const cool=new Set(recent.slice(-Math.min(12,Math.floor(items.length/2))));
    list=prefer(list,item=>!cool.has(item.id));
    if(partner){
      list=prefer(list,item=>item.row.q!==partner.row.q);
      list=prefer(list,item=>item.subject===partner.subject);
      list=prefer(list,item=>item.type===partner.type);
    }
    const lastFamily=families.get(last[1-other]);
    list=prefer(list,item=>!item.family||item.family!==lastFamily);
    const recentFamilies=new Set(recent.slice(-4).map(id=>families.get(id)));
    if(partner)recentFamilies.add(partner.family);
    list=prefer(list,item=>!item.family||!recentFamilies.has(item.family));
    list=oldest(list,item=>item.subject,subjects);
    list=oldest(list,typeKey,types);
    list=oldest(list,unitKey,units);
    return choose(oldest(list,difficultyKey,difficulties));
  }
  function remember(picked){
    turn++;
    for(const [i,item] of picked){
      seen[i].add(item.id);recent.push(item.id);last[i]=item.id;
      subjects.set(item.subject,turn);types.set(typeKey(item),turn);
      units.set(unitKey(item),turn);difficulties.set(difficultyKey(item),turn);
    }
    recent.splice(0,Math.max(0,recent.length-12));
    progress.seen=seen.map(set=>[...set]);progress.recent=recent;progress.last=last;
    progress.save?.();
  }
  function replacement(side,previous,opponent,avoid,reserved){
    if(seen[side].size===items.length)seen[side].clear();
    let choices=prefer(items,item=>item.id!==previous);
    choices=prefer(choices,item=>item.id!==opponent);
    const ordinary=choices.filter(item=>!avoid.has(item.id));
    choices=ordinary.length?ordinary:prefer(choices,item=>!reserved.has(item.id));
    const item=pick(prefer(choices,item=>!seen[side].has(item.id)),1-side);
    remember([[side,item]]);
    return item.row;
  }
  return {anagrams,replacement,next(rules={}){
    const allowed=seen.map((_,i)=>{
      const forced=rules.include?.[i];
      if(forced!=null)return items.filter(item=>item.id===forced);
      const avoid=rules.avoid?.[i];
      const otherForced=rules.include?.[1-i];
      const viable=otherForced!=null?prefer(items,item=>item.id!==otherForced):items;
      const ordinary=avoid?.size?viable.filter(item=>!avoid.has(item.id)):viable;
      return ordinary.length?ordinary:prefer(viable,item=>!rules.reserved?.[i]?.has(item.id));
    });
    const available=seen.map((used,i)=>{
      if(used.size===items.length)used.clear();
      // Review reservations can shrink a seat's playable pool for this round.
      if(allowed[i].length>1&&allowed[i].every(item=>used.has(item.id))){
        for(const item of allowed[i])used.delete(item.id);
      }
      return prefer(allowed[i],item=>!used.has(item.id));
    });
    // Give the seat with a single remaining question first choice.
    const first=rules.include?.[0]!=null?0:rules.include?.[1]!=null?1:available[0].length===1?0:available[1].length===1?1:turn%2;
    const other=1-first,pair=[];
    pair[first]=pick(available[first],other);
    let rest=available[other].filter(item=>item.id!==pair[first].id);
    if(!rest.length&&items.length>1){
      // Both seats need the same last item. Swap with a different first-seat option if possible.
      let choices=available[first].filter(item=>item.id!==pair[first].id);
      if(!choices.length&&rules.avoid?.[other]?.size&&allowed[other].length===1){
        choices=allowed[first].filter(item=>item.id!==pair[first].id);
      }
      if(choices.length){pair[first]=pick(choices,other);rest=available[other]}
      else rest=prefer(items.filter(item=>item.id!==pair[first].id),item=>allowed[other].includes(item));
    }
    pair[other]=pick(rest.length?rest:available[other],first,pair[first]);
    remember(pair.entries());
    return pair.map(item=>item.row);
  }};
}
const localDrawSessions=new Map();
function localDrawProgress(){
  const scope=[localGrade,...[...chosen].sort()];
  if(arenaPolicy.only)scope.push('pack',arenaPolicy.pack);
  const key='shanhai-draw-v1:'+JSON.stringify(scope);
  let progress=localDrawSessions.get(key)||{};
  try{
    const stored=JSON.parse(localStorage.getItem(key));
    if(stored&&Array.isArray(stored.seen)&&stored.seen.length===2&&stored.seen.every(Array.isArray)&&Array.isArray(stored.recent))progress=stored;
  }catch{}
  localDrawSessions.set(key,progress);
  progress.save=()=>{
    try{localStorage.setItem(key,JSON.stringify({seen:progress.seen,recent:progress.recent,last:progress.last}))}catch{}
  };
  return progress;
}
function spellClues(row,anagrams){
  const word=row.q.trim().toLowerCase(),letters=[...word],mask=letters.map((c,i)=>i===0?c:'_');
  let others=[...(anagrams.get([...letters].sort().join(''))||[])].filter(x=>x!==word&&x[0]===word[0]);
  while(others.length){
    const i=letters.findIndex((c,j)=>others.some(other=>other[j]!==c));
    mask[i]=letters[i];others=others.filter(x=>x[i]===letters[i]);
  }
  const tiles=shuffle(letters);
  if(tiles.join('')===word){
    const i=tiles.findIndex(c=>c!==tiles[0]);
    if(i>0)[tiles[0],tiles[i]]=[tiles[i],tiles[0]];
  }
  return {mask:mask.join(''),tiles};
}
function spellPanel(clue,side,cpu=false){
  const cells=[...clue.mask].map(c=>'<i>'+esc(c==='_'?'·':c.toUpperCase())+'</i>').join('');
  const tiles=clue.tiles.map(c=>'<button type="button" data-letter="'+esc(c)+'" aria-label="字母 '+esc(c)+'">'+esc(c.toUpperCase())+'</button>').join('');
  return '<fieldset class="spellpanel" data-side="'+side+'" '+(cpu?'disabled':'')+'><legend class="spelltitle">单词拼写 · '+clue.mask.length+' 个字母</legend><div class="spellmask" aria-label="位置提示 '+esc([...clue.mask].join(' '))+'">'+cells+'</div><div class="spelltiles">'+tiles+'</div><div class="spellentry"><input aria-label="P'+(side+1)+' 的拼写" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" inputmode="text" enterkeyhint="done" maxlength="'+clue.mask.length+'" placeholder="'+(cpu?'电脑思考中':'点击字母或键入单词')+'"><button type="button" data-spell-erase aria-label="删除末尾字母">退格</button><button type="button" data-spell-submit>提交</button></div><small class="spellresult" role="status"></small></fieldset>';
}
function updateSpellEntry(panel){
  const input=panel.querySelector('input'),value=input.value,used=new Map();
  for(const c of value.toLowerCase())used.set(c,(used.get(c)||0)+1);
  for(const b of panel.querySelectorAll('[data-letter]')){
    const c=b.dataset.letter,n=used.get(c)||0;
    b.disabled=n>0||value.length>=input.maxLength;
    if(n>0)used.set(c,n-1);
  }
  panel.querySelector('[data-spell-erase]').disabled=!value.length;
  panel.querySelector('[data-spell-submit]').disabled=value.length!==input.maxLength;
}
function spellFeedback(panel,word,won=false){
  panel.disabled=true;
  panel.querySelector('.spellresult').textContent='正确拼写　'+word;
  panel.classList.toggle('solved',won);
}
function spellControl(button){
  const panel=button.closest('.spellpanel'),input=panel?.querySelector('input');
  if(!panel||panel.disabled||button.disabled||phase!=='question')return;
  if(button.hasAttribute('data-spell-submit')){answer(+panel.dataset.side,input.value);return}
  if(button.hasAttribute('data-letter'))input.value+=button.dataset.letter;
  else if(button.hasAttribute('data-spell-erase'))input.value=input.value.slice(0,-1);
  updateSpellEntry(panel);
}
const spellButtonSelector='[data-letter],[data-spell-erase],[data-spell-submit]';
$('#cards').addEventListener('input',e=>{
  const panel=e.target.closest('.spellpanel');
  if(!panel||e.target.tagName!=='INPUT')return;
  e.target.value=e.target.value.replace(/[^a-z]/gi,'').slice(0,e.target.maxLength);
  updateSpellEntry(panel);
});
$('#cards').addEventListener('keydown',e=>{
  const panel=e.target.closest('.spellpanel');
  if(!panel)return;
  if(e.key==='Enter'&&e.target.tagName==='INPUT'&&!e.isComposing){
    e.preventDefault();spellControl(panel.querySelector('[data-spell-submit]'));
  }
});
