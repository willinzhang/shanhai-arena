const singleWordPattern=/^[a-z]{2,}$/i;

function upgradeQuestionBank(existing,gradedPack=true){
  const defaults=new Map(DEFAULT_QUESTIONS.map(row=>[row.id,row]));
  const original=new Map(PREVIOUS_ENGLISH.map(row=>[row.id,row]));
  const next=existing.map(row=>{
    const old=original.get(row.id),fresh=defaults.get(row.id);
    if(old&&fresh&&row.subject===old.subject&&row.q===old.q&&row.answer===old.answer&&
        JSON.stringify(row.options)===JSON.stringify(old.options)){
      return {...row,...fresh,grade:row.grade===old.grade?fresh.grade:row.grade,
        unit:row.unit===old.unit?fresh.unit:row.unit};
    }
    return row;
  });
  const ids=new Set(next.map(row=>row.id));
  const key=row=>row.kind==='spelling'?'spell/'+row.q.toLowerCase():JSON.stringify([row.subject,row.grade,row.unit,row.q]);
  const stems=new Set(next.map(key));
  for(const row of DEFAULT_QUESTIONS){
    if(row.id.startsWith('grade-core-'))continue;
    if(PREVIOUS_BANK_IDS.has(row.id)&&(gradedPack||!row.id.startsWith('g35-')))continue;
    if(ids.has(row.id)||stems.has(key(row)))continue;
    next.push(row);ids.add(row.id);stems.add(key(row));
  }
  return next;
}

// Use the match's stem identity within each grade. An edited ID or a custom
// question with the same stem takes precedence over the new default.
function addGradeCore(existing){
  const key=row=>JSON.stringify([row.grade,row.subject,row.q.trim().toLowerCase()]);
  const ids=new Set(existing.map(r=>r.id)),stems=new Set(existing.map(key));
  const added=DEFAULT_QUESTIONS.filter(r=>r.id.startsWith('grade-core-')&&!ids.has(r.id)&&!stems.has(key(r)));
  return existing.concat(added);
}
