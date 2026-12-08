const FIELDS=['科目','年级','单元','题目','A','B','C','D','正确选项','题型','中文释义'];
const freshId=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
function formRow(values){
  const [subject,grade,unit,q,...tail]=values.map(v=>String(v??'').trim());
  const options=tail.slice(0,4),answer='ABCD'.indexOf(tail[4]?.toUpperCase());
  if(!SUBJECTS.includes(subject))throw Error('科目须为语文、数学或英语');
  if(!grade||!unit||!q)throw Error('请填写年级、单元和题目');
  const type=(tail[5]||'').toLowerCase();
  if(!['','单词','拼写','拼写题','spelling','选择','选择题','choice'].includes(type))throw Error('题型请填“单词”或“选择”');
  if(['单词','拼写','拼写题','spelling'].includes(type)){
    if(subject!=='英语'||!singleWordPattern.test(q)||q.length>64)throw Error('单词须由 2 到 64 个英文字母组成，科目选英语');
    if(options.some((v,i)=>v&&(i!==0||v!==q))||tail[4]&&!/^a$/i.test(tail[4]))throw Error('拼写题的选项和正确选项可留空，答案取自单词');
    const meaning=tail[6]||'';
    if(meaning&&(meaning.length>80||!/[\u3400-\u9fff]/u.test(meaning)))throw Error('中文释义须含汉字，最多 80 字');
    return {id:freshId(),kind:'spelling',subject,grade,unit,q,options:[q],answer:0,...(meaning?{meaning}:{})};
  }
  if(options.length!==4||options.some(x=>!x)||new Set(options).size!==4)throw Error('需要四个不同的非空选项');
  if(!/^[A-D]$/i.test(tail[4]||''))throw Error('正确选项请填 A、B、C 或 D');
  return {id:freshId(),kind:'choice',subject,grade,unit,q,options,answer};
}
function parseQuestionTable(table){
  if(!table.length)throw Error('文件为空');
  const headers=table[0].map(x=>String(x??'').replace(/^\uFEFF/,'').trim());
  const cols=FIELDS.map(k=>headers.findIndex(h=>h===k||(k==='正确选项'&&h==='答案')));
  const missingCore=FIELDS.slice(0,4).filter((_,i)=>cols[i]===-1);
  if(missingCore.length)throw Error('缺少表头 '+missingCore.join('、'));
  if(cols[9]===-1&&cols.slice(4,9).includes(-1))throw Error('选择题模板需提供 A 到 D 和正确选项，拼写题模板需提供题型');
  const errors=[],rows=[];
  table.slice(1).forEach((line,i)=>{if(line.every(x=>!String(x??'').trim()))return;try{const row=formRow(cols.map(j=>j===-1?'':line[j]));
    for(const [column,field] of [['知识点','topic'],['难度','difficulty'],['同类题','family'],['解析','explanation']]){
      const value=String(line[headers.indexOf(column)]??'').trim();
      if(value){if(value.length>2000)throw Error(column+'过长');row[field]=value}
    }
    rows.push(row)}catch(err){errors.push('第 '+(i+2)+' 行 · '+errorText(err))}});
  if(!rows.length&&!errors.length)throw Error('没有题目行');
  return {rows,errors};
}
