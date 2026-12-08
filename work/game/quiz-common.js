'use strict';
const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function battleStem(row){
  if(row.subject!=='英语')return row.q;
  const vocabulary=row.q.trim().match(/^[“‘"']?([A-Za-z][A-Za-z’' .-]*?)[”’"']?\s*是(?:什么意思|什么)\s*[？?]?$/u);
  return vocabulary?vocabulary[1].trim():row.q;
}
// Relate different presentations of a source word and numerical variants of one exercise.
function drawFamily(row){
  if(row.family)return String(row.family);
  const stem=(row.q||'').trim().normalize('NFKC');
  if(row.subject==='数学')return stem.replace(/\d+(?:\.\d+)?/g,'#').replace(/\s+/g,'');
  if(row.subject==='语文'&&/上一句|下一句/.test(stem))return '诗句衔接';
  if(row.subject==='英语'&&stem){
    const word=/^[a-z]+(?:[-'][a-z]+)*$/i;
    const prompt=battleStem(row).trim();
    const answer=row.options?.[row.answer];
    if(word.test(prompt))return 'word:'+prompt.toLowerCase();
    if(/[\u3400-\u9fff]/.test(prompt)&&typeof answer==='string'&&word.test(answer))return 'word:'+answer.toLowerCase();
  }
  return '';
}
const choose=a=>a[Math.floor(Math.random()*a.length)];
function shuffle(a){const r=a.slice();for(let j=r.length-1;j>0;j--){const k=Math.floor(Math.random()*(j+1));[r[k],r[j]]=[r[j],r[k]]}return r}
function wordMeaning(row){
  const own=typeof row.meaning==='string'?row.meaning.trim():'';
  const key=row.q.trim().toLowerCase();
  return own||(Object.hasOwn(WORD_MEANINGS,key)?WORD_MEANINGS[key]:'');
}
// Exclude common near-synonyms as distractors in both translation directions.
const wordFamilies=[
  'hello hi','goodbye bye','mother mom','father dad','grandmother grandma','grandfather grandpa',
  'infant baby','small little tiny','big large','nice good','see look watch observe','listen hear',
  'speak say tell talk','like love enjoy','get take receive','make create produce build','home house',
  'picture photo photograph image drawing painting','road street avenue highway path','shop store market',
  'forest wood jungle','pool pond','stone pebble rock','cup glass','cap hat','blanket cover',
  'scared afraid','glad happy pleased cheerful','present gift','package parcel','bag backpack',
  'gather collect','start begin','end finish complete','reach arrive','below under','above over','beside near by',
  'round circle','line thread string','father dad parent','mother mom parent','sometimes occasionally',
  'silly stupid','clever wise','difficult hard','pretty cute beautiful','nice kind friendly',
  'large big huge','fast quick','strong powerful','almost nearly','maybe perhaps probably','too also',
  'and with','because since','very quite really','usually often','choose select','argue debate discuss',
  'attend join participate','act behave','please satisfy','affect influence','check examine','reply answer',
  'country nation','visitor tourist guest','job profession occupation career','duty responsibility',
  'skill talent ability','newspaper magazine journal','reporter journalist','cardboard board',
  'college university','trouble difficulty','region area district','luggage baggage suitcase',
  'coast shore beach','journey trip tour travel','holiday festival','internet network web',
  'tool device equipment','schedule timetable','detail fact','sunlight sunshine','spirit ghost',
  'victory success','tale story fiction','myth legend','transportation traffic','suitable proper',
  'ordinary common general','condition situation','research study','careful cautious','funny comic',
  'wonder guess','solution answer','puzzle mystery','motivate encourage','result ending',
  'offer provide','task assignment homework','report record','activity action act','arrangement plan',
  'connect link','function purpose','value worth','rest break','nearby local','international global',
  'recommend suggest advise','important major','select choose choice','hardly almost nearly','among between',
  'sound audio','center middle','toward to','far distant','ahead front','every each','several some',
  'happy happiness','well healthy','match competition game','picture painting drawing','society community',
  'test exam examination','food meal','arm hand','come arrive','out outside','in inside into',
  'on onto','them they their','us we our','he him his','she her','you your yours','my mine me','it its',
  'idea opinion','habit routine','problem question','motion movement','honor respect admire'
].map(group=>group.split(' '));
const wordFamiliesByWord=new Map();
wordFamilies.forEach((group,index)=>group.forEach(word=>{
  if(!wordFamiliesByWord.has(word))wordFamiliesByWord.set(word,[]);
  wordFamiliesByWord.get(word).push(index);
}));
function lexicalEntry(row){
  const meaning=wordMeaning(row);
  if(!meaning)return null;
  const word=row.q.trim(),key=word.toLowerCase();
  const senses=meaning.replace(/（[^）]*）|\([^)]*\)/g,'').split(/[；;、，,／/]/)
    .map(v=>v.replace(/[\s…。的]/g,'')).filter(Boolean);
  return {word,key,meaning,senses,unit:row.unit,grade:row.grade,families:wordFamiliesByWord.get(key)||[]};
}
function differentWord(a,b){
  return a.key!==b.key&&a.meaning!==b.meaning&&!a.senses.some(s=>b.senses.includes(s))
    &&!a.families.some(f=>b.families.includes(f));
}
let baseQuizLexicon;
function normalQuizRows(rows){
  const targets=new Map(),byGrade=new Map();
  for(const row of rows){
    if(row.kind!=='spelling'||row.subject!=='英语')continue;
    const entry=lexicalEntry(row);
    if(!entry)continue;
    targets.set(row,entry);
    if(!byGrade.has(row.grade))byGrade.set(row.grade,[]);
    byGrade.get(row.grade).push(entry);
  }
  if(!targets.size)return rows.filter(row=>row.kind!=='spelling');
  if(!baseQuizLexicon)baseQuizLexicon=DEFAULT_QUESTIONS.filter(row=>row.kind==='spelling').map(lexicalEntry).filter(Boolean);
  function drawOptions(target){
    const chosen=[target];
    function fill(pool,differentUnit){
      // Walk a shuffled pool from a random point; a tiny custom bank can
      // exhaust it safely before borrowing other dictionary words.
      const start=Math.floor(Math.random()*pool.length);
      for(let i=0;i<pool.length&&chosen.length<4;i++){
        const item=pool[(start+i)%pool.length];
        if((!differentUnit||item.unit!==target.unit)&&chosen.every(other=>differentWord(item,other)))chosen.push(item);
      }
    }
    const peers=byGrade.get(target.grade);
    fill(peers,true);
    if(chosen.length<4)fill(peers,false);
    if(chosen.length<4)fill(baseQuizLexicon,false);
    return shuffle(chosen);
  }
  for(const [grade,entries] of byGrade)byGrade.set(grade,shuffle(entries));
  const reserved=new Set(rows.filter(r=>r.subject==='英语').map(r=>r.q.trim().toLowerCase()));
  const glossCounts=new Map();
  for(const e of targets.values())glossCounts.set(e.meaning,(glossCounts.get(e.meaning)||0)+1);
  return rows.flatMap(row=>{
    if(row.kind!=='spelling')return [row];
    const target=targets.get(row);
    if(!target)return [];
    const entries=drawOptions(target),toChinese=glossCounts.get(target.meaning)>1||reserved.has(target.meaning.toLowerCase())||Math.random()<.5;
    const q=toChinese?target.word:target.meaning;
    return [{...row,kind:'vocabulary',unit:row.unit.replace(/^单词拼写/,'单词释义'),q,
      options:entries.map(entry=>toChinese?entry.meaning:entry.word),answer:entries.indexOf(target)}];
  });
}
