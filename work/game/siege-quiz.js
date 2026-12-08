// Each seat advances its own deck. Only a completed question reaches the battle controller.
const siegeQuiz=(()=>{
  const labels=siegeTypePolicy.labels;
  const instructions={
    translation:'选出对应的英文',context:'选出加粗单词在句中的意思',missing:'依次补上空缺字母',
    gap:'选出能填入空格的一项',pairs:'依次给每个英文词选择中文',chunks:'按正确语序点击词块',
    spelling:'按顺序拼出完整单词',phrase:'选出短语中缺少的词',error:'点出句中用错的词',
    classify:'给每张词卡选择类别',choice:'选出正确答案'
  };
  const hotkeys=[['A','S','D','F'],['J','K','L',';']];
  // Text between stars is the target word or the error to replace.
  const curriculum={
    '三年级':{
      context:['Put your *ruler* next to your pencil.','The *frog* jumps into the water.','Please close the *window*.','The *moon* is bright tonight.'],
      chunks:[['那只猫在椅子下面。','The cat|is|under|the chair.'],['请把书放在桌上。','Please|put|the book|on the desk.'],['我能看见三只小鸟。','I|can see|three|little birds.']],
      error:[['These *is* my pencils.','are'],['I have two *book*.','books'],['She *have* a red bag.','has']],
      categories:[['颜色','red blue green yellow pink purple black white'],['动物','rabbit frog horse sheep duck tiger cow pig'],['身体部位','head eye ear nose neck finger knee foot']]
    },
    '四年级':{
      context:['Our class borrows books from the *library*.','We crossed the river on a long *bridge*.','Wear a coat when it is *windy*.','I put my keys in my *pocket*.'],
      chunks:[['我的妹妹正在厨房里。','My sister|is|in|the kitchen.'],['放学后我们一起踢足球。','We|play football|together|after school.'],['那件蓝色的雨衣是谁的？','Whose|blue raincoat|is|that?']],
      error:[['There *is* two bikes outside.','are'],['Can Lily *rides* a bike?','ride'],['These *child* are playing outside.','children']],
      categories:[['星期','Monday Tuesday Wednesday Thursday Friday Saturday Sunday'],['季节','spring summer autumn winter'],['衣物','sweater jacket blouse shorts trousers jeans raincoat']]
    },
    '五年级':{
      context:['The *audience* clapped after the concert.','The *pilot* flew us safely home.','My aunt sent me a *postcard* from France.','We had to *borrow* a map from the guide.'],
      chunks:[['昨天我们乘公交去了机场。','We went|to the airport|by bus|yesterday.'],['他正在给朋友写明信片。','He is|writing|a postcard|to his friend.'],['我的姐姐比我高。','My sister|is|taller|than me.']],
      error:[['Mia *walk* to school every Monday.','walks'],['Listen! The birds are *sing*.','singing'],['We *buy* this umbrella yesterday.','bought']],
      categories:[['乐器','violin guitar piano flute trumpet'],['月份','January February March April May June July August September October November December'],['职业','pilot farmer actor doctor nurse dentist sailor']]
    },
    '六年级':{
      context:['The bus took a different *route* today.','The path leads to the *entrance* of the park.','The doctor checked my *ankle* after I fell.','The king lived in a large *castle*.'],
      chunks:[['下雨的话我们会留在家里。','If it rains,|we|will stay|at home.'],['老师让我们比较这两张地图。','The teacher|asked us|to compare|the two maps.'],['在院子里跑步的女孩是我的朋友。','The girl|running|in the yard|is my friend.']],
      error:[['She finished *write* the letter at noon.','writing'],['This road is *longest* than that one.','longer'],['We have already *saw* the film.','seen']],
      categories:[['身体部位','stomach throat chest shoulder elbow ankle wrist thumb'],['交通及道路','ferry railway tunnel sidewalk avenue highway vehicle'],['故事角色','hero heroine villain knight fairy dragon']]
    },
    '七年级':{
      context:['Earth’s *gravity* pulls the ball downward.','The *reporter* interviewed the winning team.','Use a strong *password* for your account.','Their *teamwork* helped them finish on time.'],
      chunks:[['我让坐在我后面的男孩停下来。','I asked|the boy|behind me|to stop'],['这就是她昨天买的书。','This is|the book|she bought|yesterday.'],['如果明天放晴，我们就出发。','If it clears up|tomorrow,|we will|set off.']],
      error:[['The news *were* surprising to everyone.','was'],['Neither of the two answers *seem* right.','seems'],['I look forward to *meet* your team.','meeting']],
      categories:[['电子设备','laptop tablet smartphone device'],['自然科学概念','gravity oxygen friction molecule atmosphere mineral'],['描述品质的形容词','confident creative grateful accurate efficient effective']]
    }
  };

  function optionsStep(options,answer,extra={}){
    return {options:shuffle(options),answer,...extra};
  }
  function question(stem,answer,steps,extra={}){
    return {stem,answer,steps,...extra};
  }
  function markParts(text){
    const [before,marked,after]=text.split('*');
    return {plain:before+marked+after,marked,html:esc(before)+'<strong>'+esc(marked)+'</strong>'+esc(after)};
  }
  function bankChoice(row){
    const answer=row.options[row.answer];
    return question(battleStem(row),answer,[optionsStep(row.options,answer)]);
  }
  // Keep review prompts reproducible even when the visible answer buttons are reshuffled.
  function stableOrder(values,seed,key=String){
    function rank(value){
      let hash=2166136261;
      for(const c of seed+'|'+key(value))hash=Math.imul(hash^c.charCodeAt(0),16777619);
      return hash>>>0;
    }
    return values.slice().sort((a,b)=>rank(a)-rank(b));
  }
  function neighbors(target,entries,stable=false){
    const picked=[target];
    const others=entries.filter(e=>e!==target);
    const peers=stable?stableOrder(others,target.row.id,e=>e.key):shuffle(others);
    const ranked=peers.sort((a,b)=>neighborScore(b)-neighborScore(a));
    function neighborScore(entry){
      return (entry.unit===target.unit?16:0)+(entry.key[0]===target.key[0]?3:0)+
        (entry.key.slice(-2)===target.key.slice(-2)?2:0)-Math.min(3,Math.abs(entry.key.length-target.key.length));
    }
    for(const entry of ranked){
      if(picked.every(other=>differentWord(entry,other)))picked.push(entry);
      if(picked.length===4)break;
    }
    return picked;
  }
  function translate(entry,entries,context){
    const peers=neighbors(entry,entries);
    const target=context?entry.meaning:entry.word;
    const words=peers.map(e=>context?e.meaning:e.word);
    if(words.length<2)return null;
    if(context){
      const marked=markParts(context);
      return question(marked.plain,target,[optionsStep(words,target)],{stemHTML:marked.html});
    }
    return question(entry.meaning,target,[optionsStep(words,target)]);
  }
  function letters(entry,missing){
    const letters=[...entry.word.toLowerCase()];
    const positions=letters.map((_,index)=>index);
    const holes=missing?stableOrder(positions,entry.row.id).slice(0,Math.max(1,Math.min(3,Math.floor(letters.length/2)))).sort((a,b)=>a-b):positions;
    const steps=holes.map(i=>{
      const right=letters[i],alternatives=new Set([right]);
      const related=shuffle([...new Set(letters.filter(c=>c!==right))]);
      const alphabet=shuffle([...('aeiou'.includes(right)?'aeiou':'bcdfghjklmnpqrstvwxyz')]);
      for(const c of [...related.slice(0,2),...alphabet,...'abcdefghijklmnopqrstuvwxyz']){
        alternatives.add(c);
        if(alternatives.size===4)break;
      }
      return optionsStep([...alternatives],right);
    });
    return question(entry.meaning,entry.word,steps,{layout:'letters',letters,holes});
  }
  function pairing(entry,entries){
    const chosen=neighbors(entry,entries,true).slice(0,3);
    if(chosen.length<2)return null;
    const ordered=shuffle(chosen),options=shuffle(chosen.map(e=>e.meaning));
    const steps=ordered.map(e=>({options,answer:e.meaning,card:e.word}));
    return question(ordered.map(e=>e.word).join(' / '),ordered.map(e=>e.word+'＝'+e.meaning).join('，'),steps,{layout:'pairs',distinct:true});
  }
  function chunks(record){
    const [stem,sequence]=record,parts=sequence.split('|');
    const options=stem==='我让坐在我后面的男孩停下来。'?['behind me','to stop','the boy','I asked']:shuffle(parts);
    if(options.every((x,i)=>x===parts[i]))options.push(options.shift());
    return question(stem,parts.join(' '),parts.map(answer=>({options,answer})),{layout:'chunks',distinct:true});
  }
  function phrase(row,peers){
    const text=row.options[row.answer],parts=text.split(/\s+/);
    const possible=parts.map((_,i)=>i).filter(i=>/^[a-z]+$/i.test(parts[i]));
    const pos=stableOrder(possible,row.id)[0];
    if(pos===undefined)return null;
    const answer=parts[pos],options=new Set([answer]);
    const phrases=[...shuffle(row.options),...shuffle(peers.map(r=>r.options[r.answer]))];
    for(const phrase of phrases){
      const part=phrase.split(/\s+/)[pos];
      if(part&&/^[a-z]+$/i.test(part)&&part.toLowerCase()!==answer.toLowerCase())options.add(part);
      if(options.size>=4)break;
    }
    if(options.size<2)return null;
    parts[pos]='____';
    return question(row.q+' · '+parts.join(' '),text,[optionsStep([...options],answer)]);
  }
  function sentenceError(record){
    const [text,replacement]=record,[before,error,after]=text.split('*');
    const stem=before+error+after;
    const tokens=[...stem.matchAll(/[a-z]+(?:['’][a-z]+)*/gi)];
    const others=tokens.filter(t=>t.index!==before.length&&t[0].toLowerCase()!==error.toLowerCase());
    const candidates=new Set([before.length]);
    const words=new Set([error.toLowerCase()]);
    for(const token of stableOrder(others,stem,t=>t.index)){
      if(words.has(token[0].toLowerCase()))continue;
      candidates.add(token.index);words.add(token[0].toLowerCase());
      if(candidates.size===4)break;
    }
    const peers=tokens.filter(t=>candidates.has(t.index)).map(t=>({at:t.index,word:t[0]}));
    return question(stem,before+replacement+after,[{options:peers.map(t=>t.word),answer:error}],
      {layout:'error',peers,before,error,replacement,after});
  }
  function classify(groups){
    const selected=shuffle(groups).slice(0,2);
    const options=selected.map(group=>group.label);
    const cards=shuffle(selected.flatMap(group=>shuffle(group.entries).slice(0,2).map(e=>({card:e.word,answer:group.label,options}))));
    return question(cards.map(c=>c.card).join(' / '),cards.map(c=>c.card+'＝'+c.answer).join('，'),cards,{layout:'classify'});
  }

  function buildDeck(rows,mediaRows,includeCurriculum){
    const byId=new Map(),english=new Map();
    function add(row,type,make,id='siege/'+type+'/'+row.id){
      if(byId.has(id))return;
      const family=drawFamily(row)||(row.q?row.id:id);
      byId.set(id,{id,row,type,make,family});
    }
    for(const row of rows){
      if(!row?.q||!row.id)continue;
      if(row.subject==='英语'){
        if(!english.has(row.grade))english.set(row.grade,[]);
        english.get(row.grade).push(row);
      }else if(row.options?.length>1&&row.options[row.answer]!=null){
        add(row,'choice',()=>bankChoice(row));
      }
    }
    for(const [grade,group] of english){
      const entries=[],phrases=[];
      const content=curriculum[grade];
      for(const row of group){
        if(row.kind==='spelling'){
          const entry=lexicalEntry(row);
          if(entry)entries.push({...entry,row});
        }else if(row.options?.length>1&&row.options[row.answer]!=null){
          if(/词组|短语/.test(row.unit)&&row.options[row.answer].includes(' '))phrases.push(row);
          else add(row,/填空/.test(row.unit)||/_{2,}/.test(row.q)?'gap':'choice',()=>bankChoice(row));
        }
      }
      for(const row of phrases)add(row,'phrase',()=>phrase(row,phrases)||bankChoice(row));
      for(const e of entries){
        const plain=/^[a-z]{1,24}$/i.test(e.word);
        if(entries.length>=2){
          add(e.row,'translation',()=>translate(e,entries));
          add(e.row,'pairs',()=>pairing(e,entries));
        }
        if(plain){
          add(e.row,'spelling',()=>letters(e,false));
          if(e.word.length>=3)add(e.row,'missing',()=>letters(e,true));
        }
      }
      if(!includeCurriculum||!content)continue;
      function extra(type,i,make){
        const row={id:grade+'/'+(i+1),grade,subject:'英语',unit:labels[type]};
        add(row,type,make);
      }
      if(grade==='七年级'){
        // The opening board's six-letter exercise is also available in ordinary draws and reviews.
        const entry={row:{id:'spread'},word:'spread',meaning:'传播'};
        extra('spelling',0,()=>{
          const exercise=letters(entry,false);
          exercise.steps[2]={options:['r','e','a','d'],answer:'r'};
          return exercise;
        });
      }
      for(const line of content.context){
        const word=markParts(line).marked.toLowerCase(),e=entries.find(entry=>entry.key===word);
        if(e&&entries.length>=2)add(e.row,'context',()=>translate(e,entries,line));
      }
      content.chunks.forEach((record,i)=>extra('chunks',i,()=>chunks(record)));
      content.error.forEach((record,i)=>extra('error',i,()=>sentenceError(record)));
      const groups=content.categories.map(([label,raw])=>{
        const keys=new Set(raw.toLowerCase().split(' '));
        return {label,entries:entries.filter(e=>keys.has(e.key))};
      }).filter(g=>g.entries.length>=2);
      for(let a=0;a<groups.length;a++){
        for(let b=a+1;b<groups.length;b++){
          const pair=[groups[a],groups[b]],n=Math.max(...pair.map(g=>Math.ceil(g.entries.length/2)));
          for(let i=0;i<n;i++){
            const preset=pair.map(g=>({label:g.label,entries:[g.entries[(2*i)%g.entries.length],g.entries[(2*i+1)%g.entries.length]]}));
            const row={id:grade+'/'+preset.flatMap(g=>g.entries.map(e=>e.key)).join('-'),grade,subject:'英语',unit:labels.classify};
            add(row,'classify',()=>classify(preset));
          }
        }
      }
    }
    for(const row of mediaRows)add(row,row.type,()=>({media:row}),row.id);
    return byId;
  }

  function create(rows,onAnswer,options={}){
    const mediaRows=['solo','online'].includes(options.mode)?options.mediaRows||[]:[];
    const deck=buildDeck(rows,mediaRows,options.includeCurriculum!==false);
    const mediaTypes=new Set(mediaRows.map(r=>r.type));
    const permitted=type=>siegeTypePolicy.allows(options.formats,type);
    const seats=[0,1].map(side=>{
      const history=options.progress?.[side]||{};
      const validIds=value=>Array.isArray(value)?value.filter(id=>deck.has(id)):[];
      return {seen:new Set(validIds(history.seen)),recent:validIds(history.recent).slice(-32),
        reserved:new Set(),current:null,container:null};
    });
    const items=[...deck.values()],invalid=new Set();
    const playableTypes=new Set();
    for(const item of items){
      if(playableTypes.has(item.type))continue;
      if(item.make())playableTypes.add(item.type);
      else invalid.add(item.id);
    }
    const types=[...playableTypes].filter(permitted);
    // The solo opponent cannot hear or speak. A media-only lesson keeps its existing computer practice.
    const cpuNeedsPlain=options.mode==='solo'&&!types.some(type=>!mediaTypes.has(type));
    function allowed(side,type){
      if(mediaTypes.has(type))return side===options.side&&permitted(type);
      return permitted(type)||(cpuNeedsPlain&&side!==options.side);
    }
    function eligible(item,side,filter){
      return playableTypes.has(item.type)&&!invalid.has(item.id)&&allowed(side,item.type)
        &&(!filter||(filter==='plain'?!mediaTypes.has(item.type):item.type===filter));
    }
    function scheduleReviews(side,records,filter){
      const selected=records.filter(id=>deck.has(id)&&eligible(deck.get(id),side,filter)).slice(0,2);
      seats[side].reserved=new Set(selected);
      return selected;
    }
    if(options.reviews)seats.forEach((_,side)=>scheduleReviews(side,options.reviews[side]||[]));
    function prefer(list,test){
      const matches=list.filter(test);
      return matches.length?matches:list;
    }
    function rotate(list,history,key){
      const last=new Map(history.map((item,index)=>[key(item),index+1]));
      let oldest=Infinity;
      for(const item of list)oldest=Math.min(oldest,last.get(key(item))||0);
      return list.filter(item=>(last.get(key(item))||0)===oldest);
    }
    function pick(side,filter){
      const seat=seats[side],other=seats[1-side];
      let candidates=items.filter(item=>eligible(item,side,filter));
      if(!candidates.length)return null;
      candidates=prefer(candidates,item=>!seat.reserved.has(item.id));
      let fresh=candidates.filter(item=>!seat.seen.has(item.id));
      if(!fresh.length){
        for(const item of candidates)seat.seen.delete(item.id);
        fresh=candidates;
      }
      const recent=seat.recent.map(id=>deck.get(id));
      fresh=prefer(fresh,item=>item.id!==seat.recent.at(-1));
      fresh=prefer(fresh,item=>item.id!==other.current?.item.id);
      fresh=prefer(fresh,item=>!other.seen.has(item.id));
      const families=new Set(recent.slice(-3).map(item=>item.family));
      if(other.current)families.add(other.current.item.family);
      fresh=prefer(fresh,item=>item.family!==recent.at(-1)?.family);
      fresh=prefer(fresh,item=>!families.has(item.family));
      fresh=rotate(fresh,recent,item=>item.row.subject);
      fresh=rotate(fresh,recent,item=>item.type);
      fresh=rotate(fresh,recent,item=>item.row.topic||item.row.unit||'');
      return choose(rotate(fresh,recent,item=>item.row.difficulty??''));
    }
    function deal(side,container,preferredId,filter,scheduledReview=false){
      const seat=seats[side];
      if(!seat||!container)return null;
      const preferred=deck.get(preferredId);
      let item=preferred&&eligible(preferred,side,filter)?preferred:pick(side,filter);
      let q=item?.make();
      // Some imported word banks have no valid distractors. Retry through the same draw.
      while(item&&!q){
        invalid.add(item.id);
        item=pick(side,filter);q=item?.make();
      }
      seat.media?.destroy();seat.media=null;
      if(seat.container&&seat.container!==container)seat.container.replaceChildren();
      seat.container=container;
      if(!q){
        seat.current=null;
        container.innerHTML='<div class="sq-empty">当前题库没有可用题目</div>';
        return null;
      }
      const review=scheduledReview&&item===preferred;
      if(review)seat.reserved.delete(item.id);
      else seat.seen.add(item.id);
      seat.recent.push(item.id);
      if(seat.recent.length>32)seat.recent.shift();
      options.save?.(side,{seen:[...seat.seen],recent:seat.recent});
      seat.current={item,q,picks:[],locked:false,review};
      if(q.media){
        const state=seat.current;
        const hasPlain=types.some(type=>!mediaTypes.has(type));
        const anotherMedia=items.some(other=>other.id!==item.id&&eligible(other,side));
        seat.media=siegeMedia.mount(container,q.media,{side,mode:options.mode,scheduledReview:review,
          skipLabel:hasPlain?'换普通题':anotherMedia?'换一道听说题':null,
          onBusy:busy=>options.onBusy?.(busy),
          onSkip:()=>{if(seat.current===state&&!state.locked)deal(side,container,null,hasPlain?'plain':null)},
          onAnswer:result=>{
            if(seat.current!==state||state.locked)return;
            state.locked=true;onAnswer(side,{...result,id:item.id,type:item.type,review});
          }});
      }else render(side);
      return item.type;
    }
    function cells(values,active,wide=false){
      const crowded=!wide&&values.length>8;
      const columns=crowded?' style="--sq-columns:'+values.length+';--sq-narrow-columns:'+Math.ceil(values.length/2)+'"':'';
      return '<div class="sq-cells'+(wide?' sq-wide':crowded?' sq-many-letters':'')+'"'+columns+' aria-hidden="true">'+values.map((v,i)=>
        '<span class="'+(i===active?'sq-next':'')+'">'+esc(v||'　')+'</span>').join('')+'</div>';
    }
    function render(side){
      const seat=seats[side],state=seat.current,{item,q,picks,locked}=state;
      const index=picks.length,step=q.steps[Math.min(index,q.steps.length-1)];
      const layout=q.layout||'choices',assembly=layout==='letters'||layout==='chunks';
      const correct=locked&&picks.every((p,i)=>p===q.steps[i].answer);
      const solution=layout==='error'?q.error+' → '+q.replacement:q.answer;
      const verdict=locked?'<div class="sq-verdict '+(correct?'sq-correct':'sq-wrong')+'" role="status"><b>'+
        (correct?'答对了':'答错了')+'</b><span>'+esc(solution)+'</span></div>':'';
      const optionButton=(value,i,inner)=>{
        const disabled=locked||(q.distinct&&picks.includes(value));
        const chosen=locked&&value===picks.at(-1);
        return '<button type="button" data-sq-key="'+i+'"'+(disabled?' disabled':'')+
          (chosen?' aria-pressed="true"':'')+'>'+inner+'</button>';
      };
      const buttons=step.options.map((value,i)=>optionButton(value,i,
        '<kbd aria-hidden="true">'+hotkeys[side][i]+'</kbd><span>'+esc(value)+'</span>'));
      const long=step.options.some(value=>value.length>12);
      const shortWords=layout==='choices'&&step.options.every(v=>/^[a-z-]{1,10}$/i.test(v));
      const options='<div class="sq-options'+(long?' sq-long':shortWords?' sq-short-words':'')+'">'+buttons.join('')+'</div>';
      const stem=q.stemHTML||esc(q.stem);
      const caption=text=>'<small class="sq-instruction">'+esc(text)+'</small>';
      const brief=layout==='choices'&&q.stem.length<=8&&(item.type==='translation'||item.type==='choice');
      const prompt=(title,subtitle)=>'<div class="sq-paper'+(brief?' sq-brief':'')+'"><div class="sq-stem">'+title+'</div>'+(verdict||caption(subtitle))+'</div>';
      const count=Math.min(index+1,q.steps.length)+' / '+q.steps.length;
      let body;
      if(assembly){
        let trail;
        if(layout==='letters'){
          const display=q.letters.slice();
          q.holes.forEach((position,i)=>display[position]=picks[i]||'');
          trail=cells(display,locked?-1:q.holes[index]);
        }else{
          trail=cells(q.steps.map((_,i)=>picks[i]||''),locked?-1:index,true);
        }
        const densePrompt=layout==='letters'?q.stem.length>7:q.stem.length>19;
        body='<div class="sq-paper">'+caption(instructions[item.type])+'<div class="sq-stem'+(densePrompt?' sq-dense-prompt':'')+'">'+stem+'</div>'+trail+'</div>'+options;
      }else if(layout==='error'){
        let cursor=0;
        const sentence=locked?esc(q.before)+'<strong class="sq-replacement">'+esc(q.replacement)+'</strong>'+esc(q.after):
          q.peers.map((token,i)=>{
            const preceding=esc(q.stem.slice(cursor,token.at));
            cursor=token.at+token.word.length;
            return preceding+optionButton(token.word,i,'<span>'+esc(token.word)+'</span><kbd aria-hidden="true">'+hotkeys[side][i]+'</kbd>');
          }).join('')+esc(q.stem.slice(cursor));
        body=prompt('找出用错的词','点击句中有下划线的词')+
          '<div class="sq-sentence"><div class="sq-sentence-text">'+sentence+'</div></div>';
      }else if(layout==='pairs'){
        // Keep the left column in place when a player chooses a different word to match first.
        state.pairOrder??=q.steps.map(s=>s.card);
        const sources=state.pairOrder.map((word,n)=>{
          const turn=q.steps.findIndex(s=>s.card===word);
          return '<button type="button" data-sq-pair="'+n+'" aria-pressed="'+(turn===index)+'"'+
            (turn<index||locked?' disabled':'')+'><span>'+esc(word)+'</span></button>';
        });
        body=prompt('把左右两列配成对','先选英文，再选中文 · '+count)+
          '<div class="sq-pairs"><div class="sq-sources">'+sources.join('')+'</div>'+options+'</div>';
      }else if(layout==='classify'){
        const bins=step.options.map((label,i)=>{
          const sorted=q.steps.slice(0,index).filter((_,j)=>picks[j]===label).map(s=>'<span>'+esc(s.card)+'</span>');
          return '<div class="sq-bin"><div class="sq-bin-words">'+sorted.join('')+'</div>'+buttons[i]+'</div>';
        });
        body=prompt('这个单词属于哪一类？','选择下方类别 · '+count)+
          '<div class="sq-classify"><div class="sq-word-card">'+esc(step.card)+'</div><div class="sq-options">'+bins.join('')+'</div></div>';
      }else{
        body=prompt(stem,instructions[item.type])+options;
      }
      if(!assembly)body='<div class="sq-workspace">'+body+'</div>';
      const label=item.type==='translation'?'中译英':labels[item.type];
      seat.container.innerHTML='<section class="sq-panel sq-seat-'+side+'" data-sq-type="'+item.type+'" data-sq-layout="'+layout+
        '" data-sq-id="'+esc(item.id)+'" data-sq-side="'+side+'" data-sq-step="'+index+
        '" data-sq-total="'+q.steps.length+'" data-sq-locked="'+locked+'"><header class="sq-ribbon" role="button" tabindex="0" aria-haspopup="dialog" aria-label="切换题型与布局" title="切换题型与布局"><b>'+esc(label)+(state.review?' · 错题复习':'')+'</b></header>'+body+(assembly?verdict:'')+'</section>';
      const panel=seat.container.firstElementChild;
      panel.onclick=event=>{
        const button=event.target.closest('button');
        if(!button||button.disabled||panel!==seat.container.firstElementChild)return;
        if(button.hasAttribute('data-sq-key'))key(side,Number(button.dataset.sqKey));
        if(button.hasAttribute('data-sq-pair')){
          const word=state.pairOrder[Number(button.dataset.sqPair)];
          const turn=q.steps.findIndex(s=>s.card===word);
          if(turn>index){
            [q.steps[index],q.steps[turn]]=[q.steps[turn],q.steps[index]];
            render(side);
          }
        }
      };
    }
    function key(side,index){
      const seat=seats[side],state=seat?.current;
      if(!state||state.locked||!Number.isInteger(index))return false;
      if(seat.media)return seat.media.key(index);
      const {q,picks,item}=state,step=q.steps[picks.length],value=step.options[index];
      if(value===undefined||(q.distinct&&picks.includes(value)))return false;
      picks.push(value);
      state.locked=picks.length===q.steps.length;
      render(side);
      if(state.locked){
        const correct=picks.every((v,i)=>v===q.steps[i].answer);
        let wrong=picks.join(q.layout==='letters'?'':' / ');
        if(q.layout==='pairs')wrong=q.steps.map((step,i)=>step.card+'＝'+picks[i]).join('，');
        if(q.layout==='letters'){
          const result=q.letters.slice();
          q.holes.forEach((p,i)=>result[p]=picks[i]);
          wrong=result.join('');
        }
        const {subject,grade,unit}=item.row;
        onAnswer(side,{correct,id:item.id,type:item.type,review:state.review,stem:q.stem,answer:q.answer,wrong:correct?'':wrong,subject,grade,unit});
      }
      return true;
    }
    function clear(){
      for(const seat of seats){
        seat.media?.destroy();seat.media=null;
        seat.current=null;
        seat.container?.replaceChildren();
        seat.container=null;
      }
    }
    function computerKey(side,accurate){
      const state=seats[side]?.current;
      if(!state||state.locked||state.q.media)return false;
      const step=state.q.steps[state.picks.length];
      const available=step.options.map((value,i)=>({value,i})).filter(o=>
        !state.q.distinct||!state.picks.includes(o.value));
      const target=available.find(o=>(o.value===step.answer)===accurate)||available[0];
      return target?key(side,target.i):false;
    }
    return {deal,key,clear,computerKey,types,scheduleReviews,suspend:()=>seats.forEach(seat=>seat.media?.suspend())};
  }
  return {create,labels};
})();
