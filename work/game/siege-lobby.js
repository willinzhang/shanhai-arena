// A shared screen never contributes media rows, including rows from last round's review.
const siegeLobby=(()=>{
  let catalog=SIEGE_MEDIA_BANK, service=false, voice=false, loading=null;
  const choices=$('#siegeMediaChoices'), selected=new Set(siegeRead('fengshen-media-types-v1',[]));
  const subject=()=>$('#siegeSubject').value, grade=()=>$('#siegeGrade').value;
  const rows=()=>siegePackPolicy.only?[]:catalog.filter(r=>siegeTypePolicy.allows(siegePackPolicy.formats,r.type)
    &&r.subject===subject()&&(!grade()||r.grade===grade()));
  const listening=t=>t.startsWith('listen');
  function available(type){
    const mode=$('#siegeMode').value;
    if(mode==='duo')return false;
    if(listening(type))return service||(mode==='solo'&&typeof SIEGE_OFFLINE_LISTENING!=='undefined');
    return service&&voice&&window.isSecureContext&&!!navigator.mediaDevices?.getUserMedia;
  }
  function render(){
    choices.querySelectorAll('label').forEach(el=>el.remove());
    const types=[...new Set(rows().map(r=>r.type))];
    for(const type of types){
      if(document.documentElement.hasAttribute('data-static-demo')&&!available(type))continue;
      const label=document.createElement('label'),box=document.createElement('input');
      box.type='checkbox';box.value=type;box.disabled=!available(type);box.checked=!box.disabled&&selected.has(type);
      box.onchange=()=>{
        if(box.checked)selected.add(type);else selected.delete(type);
        siegeSave('fengshen-media-types-v1',[...selected]);
        siegeSetupTypes(siegeTypeInputs.map(el=>el.value));
      };
      label.append(box,' '+siegeQuiz.labels[type]);choices.append(label);
    }
    const hint=$('#siegeMediaHint');
    if(document.documentElement.hasAttribute('data-static-demo'))hint.textContent=$('#siegeMode').value==='duo'?'双人同屏使用普通题。':'单人模式支持普通题和内置听力题。';
    else if($('#siegeMode').value==='duo')hint.textContent='双人同屏只出普通题。听说题可在单人或双设备联网时开启。';
    else if(!types.length)hint.textContent='当前科目和年级没有听说题。';
    else if(typeof SIEGE_OFFLINE_LISTENING!=='undefined'&&$('#siegeMode').value==='solo')hint.textContent='听力可离线作答。麦克风题请从已配置语音评分的服务地址进入。';
    else if(!service)hint.textContent='请从游戏服务地址进入听说题。';
    else if(!voice)hint.textContent='服务器尚未启用语音评分。听力只需播放声音。';
    else if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia)hint.textContent='麦克风需要 HTTPS 或本机地址。';
    else hint.textContent='播放、录音和评分时暂停战斗计时。';
    $('#siegeTeacher').hidden=usesLocalContent();
    const online=$('#siegeMode').value==='online';
    $('#siegeRoomSetup').hidden=!online;
    $('#siegeStart').textContent=online?($('#siegeRoomCode').value.trim()?'加入房间':'创建房间'):'擂鼓出征 ›';
  }
  async function refresh(){
    if(usesLocalContent())return;
    if(loading)return loading;
    loading=(async()=>{
      try{
        const [a,b]=await Promise.all(['/catalog','/status'].map(path=>fetch('/api/siege/media'+path,{cache:'no-store'})));
        if(!a.ok||!b.ok)throw Error();
        const [bank,status]=await Promise.all([a.json(),b.json()]);
        catalog=bank.questions;voice=status.configured;service=true;
      }catch{service=false;voice=false}
      finally{loading=null;render()}
    })();
    return loading;
  }
  return {render,refresh,rows,find:id=>catalog.find(r=>r.id===id),
    enabled:()=>[...choices.querySelectorAll('input:checked:not(:disabled)')].map(el=>el.value)};
})();
