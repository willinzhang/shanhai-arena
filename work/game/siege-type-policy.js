// Teacher settings and both siege seats use the same exercise IDs.
const siegeTypePolicy=(()=>{
  const labels={
    choice:'四选一',translation:'辨词选义',context:'语境释义',missing:'补全字母',gap:'语境填空',
    pairs:'词义配对',chunks:'词块排序',spelling:'字母拼写',phrase:'短语补全',error:'句子纠错',classify:'快速分类',
    listenPicture:'听词选图',listenDialogue:'听对话答题',oral:'英语口语',readAloud:'语文朗读',recite:'语文背诵'
  };
  function allows(formats,type){
    return !formats?.length||formats.includes(type);
  }
  function compatible(cfg,packRows=[]){
    if(!cfg.formats?.length)return true;
    const possible=new Set();
    const add=types=>types.forEach(type=>possible.add(type));
    if(!cfg.only){
      add(['listenPicture','listenDialogue','oral','readAloud','recite']);
      if(cfg.types.includes('choice'))add(['choice','gap','phrase','chunks','error','spelling']);
      if(cfg.types.includes('spelling'))add(['spelling','missing','translation','pairs']);
      if(cfg.types.includes('choice')&&cfg.types.includes('spelling'))add(['context','classify']);
    }else{
      const grades=new Map();
      for(const row of packRows){
        const kind=row.kind==='spelling'?'spelling':'choice';
        if(!cfg.types.includes(kind))continue;
        if(kind==='spelling'){
          const word=row.q.trim().toLowerCase();
          if(!grades.has(row.grade))grades.set(row.grade,new Set());
          grades.get(row.grade).add(word);
          if(/^[a-z]{1,24}$/.test(word))possible.add('spelling');
          if(/^[a-z]{3,24}$/.test(word))possible.add('missing');
        }else if(row.subject==='英语'&&/词组|短语/.test(row.unit)&&row.options[row.answer].includes(' '))possible.add('phrase');
        else if(row.subject==='英语'&&(/填空/.test(row.unit)||/_{2,}/.test(row.q)))possible.add('gap');
        else possible.add('choice');
      }
      // Distinct words in the same grade might be usable peers. Runtime checks their meanings.
      if([...grades.values()].some(words=>words.size>=2))add(['translation','pairs']);
    }
    return cfg.formats.some(type=>possible.has(type));
  }
  function render(container,formats=[]){
    const more=document.createElement('details'),heading=document.createElement('summary');
    heading.textContent='攻城题型范围';more.append(heading);
    const note=document.createElement('p');
    note.textContent='留空时按题库自动轮换。听说题需在单人或联机开局时启用。';more.append(note);
    for(const [id,title] of Object.entries(labels)){
      const label=document.createElement('label'),input=document.createElement('input');
      label.style.display='inline-block';input.type='checkbox';input.dataset.siegeFormat=id;
      input.checked=!!formats?.includes(id);label.append(input,' '+title);more.append(label);
    }
    container.append(more);
  }
  function read(container){
    return Array.from(container.querySelectorAll('[data-siege-format]:checked'),input=>input.dataset.siegeFormat);
  }
  return {labels,allows,compatible,render,read};
})();
