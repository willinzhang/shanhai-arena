// CC0-1.0. Original procedural character artwork and template poses.
// Every slot faces right. Coordinates are relative to one 192 × 192 cell.
const HeroPacks = (() => {
  const rules=HERO_RULES, storeKey='shanhai-hero-pack-library-v1', artCache=new WeakMap();
  function fail(field,message){throw Error(field+' · '+message)}
  function check(p) {
    if(!p||typeof p!=='object'||Array.isArray(p))fail('文件','需要一个角色包 JSON 对象');
    if(p.schemaVersion!==1)fail('schemaVersion','支持版本 1');
    const r=Object.hasOwn(rules.types,p.type)?rules.types[p.type]:null;
    if(!r||r.game!==p.game)fail('type / game','游戏和角色类型不匹配');
    const fields=['schemaVersion','id','version','type','game','name','author','license','weapon','spell','color','preset','images'];
    if(p.game==='siege')fields.push('side');
    if(p.game==='arena'&&Object.hasOwn(p,'motion')){
      fields.push('motion');
      if(!p.motion||typeof p.motion!=='object'||Array.isArray(p.motion))fail('motion','需要动作设置对象');
      for(const [k,v] of Object.entries(p.motion)){
        if(!Object.hasOwn(r.defaults,k))fail('motion.'+k,'未知动作设置');
        if(['grip','tip'].includes(k)&&!(Array.isArray(v)&&v.length===2&&v.every(n=>Number.isInteger(n)&&n>=0&&n<192)))fail('motion.'+k,'请输入 0–191 的 x、y 坐标');
        if(k==='hitFrame'&&!(Number.isInteger(v)&&v>=0&&v<=3))fail('motion.hitFrame','输入 0–3 的帧编号');
        if(k==='sound'&&!r.sounds.includes(v))fail('motion.sound','可用 '+r.sounds.join(' / '));
      }
    }
    for(const k of Object.keys(p))if(!fields.includes(k))fail(k,'未知字段');
    for(const k of fields)if(!Object.hasOwn(p,k))fail(k,'缺少字段');
    if(!/^[a-z][a-z0-9-]{1,39}$/.test(p.id)||typeof p.id!=='string'||(rules.builtin.includes(p.id)||rules.arenaBuiltin.some(h=>h.id===p.id)))fail('id','使用 2–40 位小写字母、数字或短横线，避开内置角色');
    if(typeof p.version!=='string'||!/^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(p.version))fail('version','示例 1.0.0');
    for(const k of ['name','author','license','weapon','spell']){
      const v=p[k];
      if(typeof v!=='string'||!v.trim()||[...v].length>60||/[<>&"\u0000-\u001f]/.test(v))fail(k,'请填 1–60 个普通文字字符');
    }
    if(typeof p.color!=='string'||!/^#[\da-f]{6}$/i.test(p.color))fail('color','使用 # 加六位十六进制颜色');
    if(!r.presets.includes(p.preset))fail('preset','允许 '+r.presets.join(' / '));
    if(p.game==='siege'&&![0,1].includes(p.side))fail('side','商军填 0，周军填 1');
    if(!p.images||Array.isArray(p.images)||typeof p.images!=='object')fail('images','默认为 {}');
    if(JSON.stringify(p).length>rules.maxChars)fail('文件','压缩 PNG，整包最多 900 KB');
    for(const [k,url] of Object.entries(p.images)){
      if(!Object.hasOwn(r.slots,k))fail('images.'+k,'未知素材槽位');
      if(typeof url!=='string'||!/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(url))fail('images.'+k,'请嵌入 PNG 文件');
      let raw;try{raw=atob(url.slice(22))}catch{fail('images.'+k,'Base64 数据无效')}
      const b=i=>raw.charCodeAt(i),num=i=>((b(i)*256+b(i+1))*256+b(i+2))*256+b(i+3);
      if(raw.slice(0,8)!=='\x89PNG\r\n\x1a\n'||raw.slice(12,16)!=='IHDR'||num(16)!==192*r.slots[k]||num(20)!==192||
        b(24)!==8||![2,6].includes(b(25))||b(26)||b(27)||b(28)||raw.slice(-8,-4)!=='IEND')fail('images.'+k,'需要 '+(192*r.slots[k])+' × 192 的 8 位 RGB/RGBA 非交错 PNG');
    }
    return p;
  }
  async function decode(p){
    check(p);
    for(const [slot,url] of Object.entries(p.images)){
      const image=new Image();image.src=url;
      try{await image.decode()}catch{fail('images.'+slot,'PNG 无法解码')}
    }
    return p;
  }
  function library(){
    const raw=localStorage.getItem(storeKey);
    return raw?JSON.parse(raw):{versions:[],enabled:[]};
  }
  let transferred=null;
  if(location.protocol==='file:'&&location.hash.startsWith('#hero-packs=')){
    try{
      const data=location.hash.slice(12);
      if(data.length>2000000)throw Error('文件过大');
      const raw=Uint8Array.from(atob(data),c=>c.charCodeAt(0));
      const packs=JSON.parse(new TextDecoder().decode(raw));
      if(!Array.isArray(packs)||packs.length>12)throw Error('角色包无效');
      transferred=packs.map(check);
    }catch(e){console.warn('离线角色选择读取失败',e.message)}
  }
  function active(game){
    if(transferred)return transferred.filter(p=>p.game===game);
    const db=library();
    return db.versions.filter(p=>p.game===game&&db.enabled.includes(p.id+'@'+p.version)).map(check);
  }
  function mutate(p,op){
    check(p);const db=library(),key=p.id+'@'+p.version,existing=db.versions.find(i=>i.id===p.id&&i.version===p.version);
    if(db.versions.some(i=>i.id===p.id&&i.game!==p.game))fail('id','此编号已用于另一款游戏');
    if(op==='enable'){
      if(existing&&JSON.stringify(stable(existing))!==JSON.stringify(stable(p)))fail('version','同编号同版本内容不同，请修改版本号');
      if(!existing)db.versions.push(p);
      const displaced=db.versions.filter(i=>i.id===p.id||(p.game==='siege'&&i.game==='siege'&&i.side===p.side)).map(i=>i.id+'@'+i.version);
      db.enabled=db.enabled.filter(k=>!displaced.includes(k)).concat(key);
      const selected=db.versions.filter(i=>i.game===p.game&&db.enabled.includes(i.id+'@'+i.version));
      if(selected.length>12||JSON.stringify(selected).length>rules.roomChars)fail('启用','已启用角色超过房间容量，请先停用一个');
    }else{
      db.enabled=db.enabled.filter(k=>k!==key);
      if(op==='delete')db.versions=db.versions.filter(i=>i!==existing);
    }
    try{localStorage.setItem(storeKey,JSON.stringify(db))}catch{fail('保存失败','浏览器空间不足，请导出并移除旧包')}
  }
  function stable(v){
    if(v&&typeof v==='object'&&!Array.isArray(v))return Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])]));
    return v;
  }
  function motion(p){return {...rules.types['arena-hero'].defaults,...p.motion}}
  function strikeCell(p,m,ms){
    const contacts=m.hits.map(t=>t*m.baseDuration),first=contacts[0],last=contacts.at(-1);
    if(contacts.some(t=>ms>=t-20&&ms<t+85))return motion(p).hitFrame;
    if(ms<first)return ms<first*.45?0:1;
    return ms>last+85?3:1;
  }
  // Local drawing coordinates are shared across the two rigs. Arm and leg sections
  // are drawn along their joints, so their painted folds stay attached as they turn.
  const actorPaths=new Map();
  function actorBrush(c,color,zhou){
    const ink='#202631';
    function shape(d,fill,stroke=ink,width=1.5){
      let path=actorPaths.get(d);
      if(!path){
        path=new Path2D(d);
        // Keep only a bounded set of paths when players experiment with custom tips.
        if(actorPaths.size>=768)actorPaths.clear();
        actorPaths.set(d,path);
      }
      if(fill){c.fillStyle=fill;c.fill(path)}
      if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke(path)}
    }
    function mark(d,color,width=1){shape(d,null,color,width)}
    function tint(target,amount){
      const rgb=[1,3,5].map((i,k)=>Math.round(parseInt(color.slice(i,i+2),16)*(1-amount)+target[k]*amount));
      return 'rgb('+rgb.join(',')+')';
    }
    function along(from,to,length,paint){
      const dx=to[0]-from[0],dy=to[1]-from[1];
      c.save();c.translate(...from);c.rotate(Math.atan2(dy,dx));c.scale(Math.hypot(dx,dy)/length,1);paint();c.restore();
    }
    return {c,shape,mark,along,ink,color,zhou,light:tint([237,248,218],.52),shade:tint([18,29,42],.55),
      deep:tint([17,25,36],.78),gold:'#d4aa68',pale:'#f6df9c',steel:'#a6b8be',skin:'#db9871'};
  }
  // Each row describes hip offset, torso lean, rear/front feet, grip offset and weapon angle.
  const wandererPoses={
    idle:   [[0,0,-.04,61,112,6,2,-1.18]],
    portrait:[[0,-2,.03,66,111,10,-5,-1.26]],
    attack: [[-7,4,-.29,45,110,-18,-5,-2.55],[-9,8,-.17,38,117,-8,-16,-1.92],[-7,9,.31,35,123,0,0,0],[4,3,.17,51,123,16,6,-.63]],
    super:  [[-5,9,-.32,36,114,-17,3,-2.8],[-2,-2,.05,46,120,-3,-19,-1.88],[-12,11,.42,31,126,0,0,0],[2,2,.10,51,120,15,-5,-.88]],
    victory:[[0,1,-.03,60,113,6,2,-1.22],[0,-2,.04,67,107,17,-7,-1.48],[1,2,.32,69,108,19,1,-1.49],[0,-2,.02,67,106,17,-5,-1.46]],
    hurt:[[-8,6,-.32,53,113,-12,5,-1.28]],
    down:[[0,0,-.12,58,116,4,3,-.88]]
  };
  const marshalPoses={
    idle:[[0,0,-.03,62,118,9,5,-1.23]],
    portrait:[[0,-1,.03,67,119,13,2,-1.24]],
    cast:[[-9,9,-.19,48,119,-14,12,-2.62],[-8,-4,-.25,56,117,-3,-17,-1.83],[2,11,.31,40,128,20,-8,-.31],[4,4,.15,48,124,20,8,-.69]],
    exit:[[0,0,-.14,55,116,4,4,-.95]]
  };
  function actorLeg(b,hip,knee,foot,armor,rear){
    const {shape,mark,along,deep,shade,color,light,gold}=b;
    along(hip,knee,29,()=>{
      shape('M-4 -8 Q7 -12 18 -10 L31 -5 32 5 24 10 8 9 -4 5Z',rear?deep:shade);
      shape('M-1 -6 Q14 -10 26 -5 L19 -2 28 2 19 4 6 1Z',rear?shade:color,null);
      mark('M11 6 Q17 3 23 3',deep);
      if(armor){
        shape('M3 -6 Q9 -10 15 -7 L25 -3 16 -4 9 -2Z',rear?shade:light,null);
        mark('M14 6 L18 3 22 3',rear?shade:color,1.2);
      }
    });
    along(knee,[foot,165],29,()=>{
      shape('M-3 -6 Q6 -10 12 -8 L30 -5 32 5 19 7 9 9 1 7Z',rear?'#293038':'#3d4141');
      if(armor){
        shape('M0 -6 Q10 -10 16 -6 L27 -4 18 1 5 5 -2 2Z',rear?shade:color);
        shape('M-3 -6 L4 -9 10 -6 7 -2 1 1 -4 -1Z',rear?shade:light);
        shape('M6 2 L21 -4 25 -2 20 1 12 4Z',rear?shade:color,null);
        mark('M-2 -5 L3 -7 7 -5 M8 3 L20 -1',gold,1.2);
      }else{
        for(const x of [3,9,15,21])mark('M'+x+' -6 l4 12',rear?'#8a9189':'#c6c6ab',2);
      }
    });
    b.c.save();b.c.translate(foot,166);
    shape('M-5 -5 Q0 -2 5 -5 L7 -1 Q11 1 15 0 Q18 2 17 5 Q9 7 -7 5 L-7 1Z',rear?'#262d32':'#3e4141');
    if(armor){
      shape('M-6 -4 L1 -2 5 -4 8 -1 6 1 -4 0Z',rear?shade:color);
      mark('M-4 -3 L2 -1 5 -2',gold,1.15);
      mark('M8 1 Q11 2 15 1','#9b947e',1);
    }
    mark('M-6 4 Q7 6 16 3',armor?gold:'#b3ac8a',1.5);b.c.restore();
  }
  function actorSleeve(b,shoulder,elbow,hand,armor,rear){
    const {shape,mark,along,shade,color,light,deep,gold,steel}=b;
    along(shoulder,elbow,23,()=>{
      if(armor){
        shape('M-4 -9 Q7 -14 17 -9 L25 -1 23 7 11 10 -2 5Z',rear?deep:shade);
        shape('M-4 -8 Q8 -16 17 -10 L22 -6 12 -5 18 -2 7 1 -4 1Z',rear?shade:color);
        mark('M-3 -7 Q7 -13 16 -9 M2 -1 L11 -3',gold,1.4);
        shape('M4 -7 Q9 -10 14 -7 L9 -7 8 -5 5 -4Z',rear?color:light,null);
        mark('M11 3 L17 1 21 2 M13 6 L20 4',steel,.8);
      }else{
        shape('M-5 -7 Q7 -12 17 -7 L27 -5 25 9 17 14 4 8 -3 5Z',rear?shade:color);
        shape('M-3 -6 Q7 -9 18 -5 L11 -2 18 1 5 1Z',rear?color:light,null);
        mark('M7 6 Q16 4 22 6',deep);
      }
    });
    along(elbow,hand,24,()=>{
      shape('M-3 -6 Q6 -9 13 -5 L24 -3 24 4 12 5 4 8 -3 6Z',armor?deep:'#55524c');
      if(armor){
        shape('M3 -6 L13 -7 21 -4 17 0 7 3 1 1Z',rear?shade:steel);
        mark('M4 -5 L12 -5 18 -3',gold,1.4);
        mark('M5 -1 L9 -3 11 -2 8 0 M14 -1 L17 -2',deep,.85);
      }else{
        for(const x of [2,7,12,17])mark('M'+x+' -5 l3 9',rear?'#9f9b85':'#d4cdb3',1.6);
      }
    });
  }
  function actorHand(b,point,angle=0){
    b.c.save();b.c.translate(...point);b.c.rotate(angle);
    b.shape('M-4 -3 Q-1 -6 2 -5 L5 -3 5 1 2 5 -2 4 -5 1Z',b.skin);
    b.shape('M-3 -3 Q0 -5 3 -3 L3 -2 0 -1Z','#f3bc8f',null);
    b.mark('M-2 -1 L0 1 M1 -2 L3 0 M2 3 L4 1','#a56952',.8);b.c.restore();
  }
  function wandererBody(b,wind){
    const {c,shape,mark,color,shade,deep,light,gold,pale}=b;
    // Split travelling cloak, indigo lining, crossed lapels and knotted sash.
    c.save();c.translate(74,83);c.rotate(wind);c.translate(-74,-83);
    shape('M83 71 Q65 73 59 91 Q51 106 38 109 L45 111 Q33 124 19 126 Q33 133 51 125 L42 138 Q68 133 80 111 L94 79Z',deep);
    shape('M75 77 Q60 94 53 108 Q44 119 28 125 Q51 125 67 104 L58 119 Q76 106 84 82Z',shade,null);
    mark('M33 126 Q54 123 66 102',light,1);
    c.restore();
    shape('M79 73 Q90 69 98 78 L105 88 Q102 98 97 107 L100 119 Q107 129 115 138 L103 139 96 135 94 145 Q78 142 69 137 L56 144 Q66 126 68 110 L65 93 Q66 81 79 73Z',color);
    shape('M74 82 L85 87 78 105 78 118 Q69 132 61 137 Q71 115 69 109Z',shade,null);
    shape('M87 106 L96 106 97 116 111 135 102 132 91 122 94 140 84 137Z',shade,null);
    shape('M77 74 L88 78 96 75 93 86 83 99 79 112 75 109 78 91Z','#e6ddbd');
    shape('M94 74 L100 78 Q92 86 86 99 L81 111 76 110 81 95Z',shade);
    mark('M96 77 Q85 92 80 107',pale,1.25);
    shape('M69 109 Q82 111 98 102 L100 110 Q87 116 69 117Z','#473d36');
    mark('M70 111 Q85 112 97 105',gold,1.3);
    shape('M72 110 L77 109 80 113 77 117 71 116Z','#c58b4c');
    shape('M72 115 Q58 124 47 143 L58 139 56 146 Q69 137 77 116Z',color);
    mark('M72 118 Q65 126 57 138',light,1.4);
    mark('M72 126 Q71 130 66 136 M81 121 Q81 128 80 132',light,1.1);
    mark('M70 119 L71 123 76 117 M91 119 L99 132',deep,1.25);
    mark('M96 127 L100 131 103 130 106 134 M85 134 L92 138',light,1.2);
    // Profile, swept hair, ochre woven hat and braided chin cord.
    shape('M82 52 Q68 50 69 61 L63 73 67 72 61 83 Q74 80 79 71 L77 80 89 69 94 58Z','#252d32');
    mark('M75 58 Q69 69 67 75 M79 62 L75 71','#546166',1.2);
    shape('M82 63 L92 62 93 76 87 81 80 76Z','#aa704e');
    shape('M77 49 Q80 41 90 44 Q101 45 101 54 L100 59 104 63 101 65 100 69 96 72 Q90 75 82 68 L78 62 Q74 60 75 55Z','#dfa27a');
    shape('M77 51 Q85 45 98 49 L100 54 91 54 85 58 83 65 79 62Z','#ad7656',null);
    shape('M73 49 Q84 41 96 46 L93 50 87 52 83 61 80 62 81 55 76 58Z','#293035');
    mark('M91 56 Q95 54 99 55','#332c2e',1.8);
    mark('M92 58 Q95 59 98 57','#f1d3ac',1.8);mark('M95 57 v1','#302b30',1.65);
    mark('M95 67 L99 66','#82594c',1.1);
    mark('M78 55 Q79 73 89 72 Q97 70 100 55','#755438',1.3);
    c.save();c.translate(84,49);c.rotate(-.075);c.translate(-84,-52);
    shape('M42 58 Q55 48 69 41 L82 29 Q86 26 91 30 Q101 41 123 48 L130 51 Q116 59 94 61 Q63 65 42 60Z','#a57a49');
    shape('M43 58 Q58 48 70 41 L83 29 Q87 26 91 30 Q106 43 128 50 Q95 49 69 55Z','#cfaa6d');
    shape('M84 31 Q79 42 67 51 L92 46 86 36 100 46 114 48 Q96 38 89 30Z','#e2bd79',null);
    for(const d of ['M82 33 Q75 46 58 54','M85 32 Q81 44 74 50','M87 32 L88 47','M90 33 L100 46','M92 34 L111 47'])mark(d,'#aa804c',.9);
    shape('M44 58 Q83 46 120 48 L130 51 Q101 54 75 60 Q57 63 43 60Z','#66513b');
    mark('M43 58 Q87 46 123 49',pale,2);
    mark('M48 60 Q67 61 86 55',gold,1.25);
    // A russet tie is the single warm accent on the celadon costume.
    shape('M71 46 Q76 40 82 38 L86 39 80 43Z','#81443b',null);
    shape('M71 46 Q64 45 57 48 L61 44 52 45 Q62 39 74 43Z','#b76a47');c.restore();
  }
  function marshalBody(b,wind){
    const {c,shape,mark,color,light,shade,deep,steel,gold,pale,zhou}=b;
    // A heavy mantle, scalloped lamellar skirt and thunder-key breastplate.
    c.save();c.translate(70,75);c.rotate(wind);c.translate(-70,-75);
    shape('M79 63 Q61 65 54 81 Q47 100 37 120 Q29 134 24 139 L39 136 35 144 Q59 140 70 126 L67 138 Q82 124 91 94Z',zhou?'#325553':'#513646');
    shape('M69 73 Q53 101 51 116 L37 135 Q58 126 63 108 L59 126 Q72 116 79 91Z',zhou?'#55988b':'#804857',null);
    mark('M35 135 Q50 123 55 101 M43 133 Q58 114 62 92',zhou?'#7cb8a0':'#a46166',1.1);
    mark('M27 137 Q42 134 49 127 M53 124 Q65 112 69 97',gold,1.4);
    c.restore();
    shape('M70 72 Q86 62 102 72 L112 85 103 104 105 119 113 137 95 141 75 137 59 144 64 118 61 92Z',deep);
    shape('M65 105 Q76 113 104 104 L109 119 Q110 128 120 140 L108 143 100 137 98 147 86 143 81 135 67 146 53 142 Q64 123 65 105Z',color);
    shape('M64 113 Q71 115 77 114 L73 129 66 140 59 140 64 125Z',shade,null);
    shape('M93 111 L100 109 Q101 123 115 137 L108 137 99 127Z',light,null);
    mark('M59 140 L65 141 72 130 M103 132 L108 138 114 138',gold,1.15);
    for(let i=0;i<3;i++){
      const x=65+i*13,y=i===2?115:117;
      shape('M'+x+' '+y+' l10 -1 3 17 -5 6 -9 -4Z',i===1?shade:deep);
      mark('M'+(x+1)+' '+(y+4)+' l8 -1 m-8 5 l9 -1 m-9 5 l10 -1',steel,1);
      mark('M'+(x-1)+' '+(y+17)+' l7 3 4 -4',gold,1.3);
      for(let j=0;j<3;j++)mark('M'+(x+3)+' '+(y+2+j*4)+' l1 2 m3 -2 l1 2',gold,.85);
    }
    shape('M65 73 L80 68 96 70 106 77 105 91 98 104 81 109 65 101 61 85Z',color);
    shape('M67 77 L76 73 81 81 98 73 104 79 98 93 85 100 69 95Z',light);
    shape('M66 83 L79 86 84 82 101 78 99 84 89 90 81 95 70 91Z',shade,null);
    shape('M69 94 L81 98 99 87 99 96 85 104 69 101Z',shade);
    if(zhou){
      mark('M67 78 Q77 74 80 82 L76 83 69 80 M83 82 Q91 73 100 75 L95 78 90 79 89 84',pale,1.5);
    }else{
      mark('M67 78 L76 75 80 81 76 85 70 83 72 80 75 81 M99 76 L90 81 92 85 99 81',pale,1.45);
    }
    mark('M72 96 L81 100 97 91 M75 101 L83 104 96 98',steel,1);
    shape('M63 105 Q79 109 101 99 L104 107 Q90 115 65 113Z','#554344');
    shape('M78 106 L84 104 89 108 84 113 78 112Z',gold);
    mark('M81 108 L84 107 86 109',pale,1.3);
    // Raised segmented pauldrons: soot-black recesses, broad cool plate, gilt lip.
    shape('M56 82 Q52 77 56 73 L52 71 58 69 54 64 Q66 67 76 71 L83 80 77 85 68 87 58 90 60 84Z',color);
    shape('M56 68 Q72 70 79 78 L72 79 66 76 60 79Z',light,null);
    shape('M60 72 Q66 70 72 75 L68 75 66 74 64 76 60 76Z',zhou?pale:gold,null);
    mark('M61 83 L66 82 70 84 M71 81 L75 81',steel,1);
    mark('M55 66 Q64 72 69 71 L76 75 77 79 72 81 68 77 62 78',gold,1.7);
    shape('M91 71 Q99 64 105 67 L111 63 111 69 118 68 114 74 119 76 Q114 83 102 86 L94 82Z',color);
    shape('M95 72 L106 69 111 68 106 74 97 78Z',light,null);
    shape('M102 75 L109 71 107 75 112 73 108 77 101 79Z',shade,null);
    mark('M94 73 L103 69 108 70 105 74 100 76 M103 82 L114 76',gold,1.6);
    shape('M78 63 L91 62 96 71 87 78 77 74 73 69Z','#634441');
    shape('M76 44 Q85 38 98 45 L102 51 101 55 106 60 103 63 102 67 97 71 87 71 78 64 73 53Z','#c58a66');
    shape('M88 48 Q95 45 100 51 L99 57 103 60 100 62 96 62 94 67 88 64Z','#e0a780',null);
    shape('M74 52 Q73 61 78 68 L76 73 84 71 89 80 93 75 95 78 Q103 72 103 65 L99 66 95 64 92 67 86 64 81 57Z','#393940');
    shape('M81 63 Q85 66 88 65 L88 68 91 71 87 69 85 67Z','#777369',null);
    shape('M97 65 L102 64 100 67 96 68 93 68 91 67Z','#504849',null);
    mark('M81 65 L85 69 M87 68 L91 74 M96 69 L94 74','#a6a092',1.1);
    mark('M94 60 L96 57 97 60 99 61','#edba91',1.3);
    mark('M87 60 Q90 62 93 60','#a66b53',1.1);
    mark('M88 55 L93 54 96 55 M98 54 L101 53','#34323a',2.15);
    mark('M89 57 L94 56 M98 56 L101 55','#f3dac1',1.6);
    mark('M93 56 v1 M100 55 v1','#282b32',1.2);
    // High plume and open bronze-edged helmet with a central lightning crest.
    c.save();c.translate(84,38);c.rotate(wind*.60);c.translate(-84,-38);
    if(zhou){
      shape('M81 38 Q69 30 50 30 Q57 28 63 27 Q54 22 47 13 Q60 17 72 20 Q67 13 66 7 Q85 17 89 32 L87 39Z','#e1d5af');
      shape('M53 16 Q64 20 74 23 L82 32 Q70 24 61 23 L71 28Z','#76a89b',null);
      mark('M68 11 Q80 21 83 30','#af995e',1.3);
    }else{
    shape('M78 43 Q72 35 65 31 Q52 28 44 20 Q52 22 57 20 Q45 16 40 9 Q51 14 64 12 Q83 10 88 29 L86 40Z','#713947');
    shape('M47 13 Q56 17 69 15 Q80 16 83 27 Q72 20 64 21 Q70 26 74 30 Q61 24 52 23 L60 22Z','#bf6558',null);
    mark('M61 15 Q74 15 81 24','#e3a178',1.2);
    }c.restore();
    shape('M70 49 Q68 37 78 34 L83 29 90 31 98 37 Q103 43 103 49 L96 52 90 50 81 56 77 64 71 59Z',shade);
    mark('M73 43 Q74 37 78 35',steel,1);
    shape('M74 46 Q73 36 83 34 L90 35 96 42 85 42Z',color,null);
    shape('M80 35 L80 30 84 27 90 30 90 34 86 32Z',gold);
    shape('M73 48 Q82 42 97 41 L105 46 102 50 96 48 91 50 84 51 79 56 72 55Z',color);
    mark('M77 46 Q80 42 84 40 L82 44 M97 42 L94 37',pale,.95);
    mark('M73 48 Q84 42 97 43 L103 46 M75 56 L78 59 80 55',gold,1.8);
    shape('M88 42 L93 32 96 39 101 37 97 47 94 51 94 45Z',gold);
    mark('M93 37 L92 41 96 40',pale,1);
  }
  function actorStaff(b,grip,angle,reach,armor){
    const {c,shape,mark,ink,gold,pale,color,deep,steel}=b;
    c.save();c.translate(...grip);c.rotate(angle);
    // The painted bamboo terminates exactly at the configured point on the impact frame.
    const heel=armor?-52:-47;
    if(armor){
      mark('M'+heel+' 0 H'+(reach-9),ink,6);
      mark('M'+heel+' 0 H'+(reach-9),'#7a6960',3.6);
      mark('M'+(heel+1)+' -1 H'+(reach-12),steel,1.1);
      for(let x=-14;x<6;x+=4)mark('M'+x+' -2 l2 4','#473f41',1.7);
      for(const x of [heel+2,-20,9,reach-24])mark('M'+x+' -2 v4',gold,3);
      c.translate(reach,0);
      shape('M-29 1 Q-29 8 -38 11 L-34 12 -41 17 Q-29 16 -25 11 L-26 16 Q-19 11 -24 2Z','#b16155');
      shape('M-26 -2 L-21 -5 -21 -12 -11 -16 -14 -8 -9 -6 -11 -3 -3 -4 0 0 -8 4 -13 4 -10 8 -18 13 -22 10 -21 5 -26 3Z',gold);
      shape('M-19 -3 L-14 -7 -12 -3 -8 -2 -13 4 -18 5Z',color);
      mark('M-21 -10 L-16 -12 M-19 8 L-16 7',pale,1.3);
      shape('M-22 0 L-17 -3 -11 -2 -15 2 -19 2Z',deep,null);
      shape('M-16 -2 L-12 -4 -10 -2 -13 0Z','#c7f4e9',null);
      mark('M-25 -2 L-22 -3 M-26 3 L-22 2',pale,1.5);
    }else{
      const back=Math.min(-heel,reach*.74);
      mark('M'+(-back)+' 0 H'+reach,ink,5.4);
      mark('M'+(-back)+' 0 H'+reach,'#9a9858',3.5);
      mark('M'+(-back+1)+' -1 H'+(reach-1),'#d7cd80',1.1);
      for(let x=-back+5;x<reach-1;x+=17){
        mark('M'+x+' -2 l1 4','#5b653b',1.8);
        mark('M'+(x+2)+' -1 v2','#ded69a',.9);
      }
    }
    c.restore();
  }
  const castPhases=Object.freeze([.10,.32,.55,.88]);
  function castFrame(phase){
    const next=castPhases.findIndex((t,i)=>i<3&&phase<(t+castPhases[i+1])/2);
    return next<0?3:next;
  }
  // Secondary motion is keyed independently: the cloth trails the weapon, and
  // the free hand unfolds into a two-finger spell seal at the release.
  const castGesture=[
    [72,102,61,101,76,116,-.12],
    [76,78,57,91,82,95,.03],
    [132,82,101,102,102,108,.38],
    [108,91,85,105,95,111,.20]
  ];
  const restGesture=[85,115,63,101,91,100,0];
  function castSample(phase,keys,rest){
    const times=[0,...castPhases,1],values=[rest,...keys,rest];
    phase=Math.max(0,Math.min(1,phase));
    let i=1;while(i<times.length-1&&phase>times[i])i++;
    let t=(phase-times[i-1])/(times[i]-times[i-1]);
    t=t*t*(3-2*t);
    return values[i].map((to,j)=>values[i-1][j]+(to-values[i-1][j])*t);
  }
  function drawActor(c,p,slot,frame,phase){
    const armor=p.game==='siege',fallen=slot==='down'||slot==='exit',sweeping=slot==='attack'||slot==='super';
    const settings=armor?null:motion(p);
    // Changing the contact frame moves the whole painted contact pose with the timing.
    let key=frame;
    if(sweeping){
      if(frame===settings.hitFrame)key=2;
      else if(frame===2)key=settings.hitFrame;
    }
    const poses=armor?marshalPoses:wandererPoses;
    const casting=armor&&slot==='cast';
    const pose=casting&&phase!==undefined?castSample(phase,marshalPoses.cast,marshalPoses.idle[0]):(poses[slot]||poses.idle)[key];
    const [dx,dy,lean,backFoot,frontFoot,gx,gy,angle]=pose;
    const b=actorBrush(c,p.color,p.side===1),baseGrip=armor?[100,98]:settings.grip;
    const grip=[baseGrip[0]+gx,baseGrip[1]+gy];
    const contact=sweeping&&key===2;
    const heading=contact?Math.atan2(settings.tip[1]-grip[1],settings.tip[0]-grip[0]):angle;
    const reach=contact?Math.hypot(settings.tip[0]-grip[0],settings.tip[1]-grip[1]):armor?71:72;
    const cos=Math.cos(lean),sin=Math.sin(lean);
    function body(x,y){return [84+dx+(x-84)*cos-(y-113)*sin,113+dy+(x-84)*sin+(y-113)*cos]}
    const rearGrip=[grip[0]-25*Math.cos(heading),grip[1]-25*Math.sin(heading)];
    // The wanderer brings his free hand to his breast, then tips his hat in salute.
    const salute=slot==='victory'&&frame>0;
    const gesture=casting?(phase===undefined?castGesture[key]:castSample(phase,castGesture,restGesture)):null;
    const free=gesture?gesture.slice(0,2):salute?body(...[[0,0],[92,83],[106,53],[90,79]][frame]):rearGrip;
    const rearElbow=gesture?gesture.slice(2,4):body(armor?63:64,salute&&frame===2?82:100);
    const wind=gesture?gesture[6]:sweeping?[-.12,.12,.32,.17][key]:0;
    c.save();c.lineCap='round';c.lineJoin='round';
    c.beginPath();c.rect(0,0,192,192);c.clip();
    if(fallen){c.translate(99,116);c.rotate(-1.29);c.scale(.82,.82);c.translate(-84,-103)}
    if(slot==='super'){
      const swirls=[
        'M34 117 Q13 109 22 90 Q18 105 38 106Z',
        'M27 109 Q12 76 42 51 Q21 75 30 99Z',
        'M14 125 Q74 137 174 88 Q111 134 43 132Z',
        'M48 130 Q134 126 176 84 Q146 124 66 133Z'
      ];
      b.shape(swirls[key],b.light,null);
    }
    actorLeg(b,body(77,118),[backFoot+5,144+dy*.4],backFoot,armor,true);
    actorLeg(b,body(93,118),[frontFoot+1,143+dy*.5],frontFoot,armor,false);
    c.save();c.translate(84+dx,113+dy);c.rotate(lean);c.translate(-84,-113);
    if(armor)marshalBody(b,wind);else wandererBody(b,wind);
    c.restore();
    actorSleeve(b,body(armor?75:74,81),rearElbow,free,armor,true);
    actorStaff(b,grip,heading,reach,armor);
    // Keep the leading forearm and its fist above the shaft in every frame.
    const elbow=gesture?gesture.slice(4,6):body(armor?91:84,armor?100:101);
    actorSleeve(b,body(armor?100:92,82),elbow,grip,armor,false);
    actorHand(b,grip,heading);actorHand(b,free,salute||casting?0:heading);
    if(casting){
      c.save();c.translate(...free);
      b.shape('M0 -3 L5 -6 10 -7 10 -5 5 -2 11 -3 12 -1 5 2 2 4 -1 3Z',b.skin);
      c.restore();
    }
    c.restore();
    return [grip[0]+reach*Math.cos(heading),grip[1]+reach*Math.sin(heading)];
  }
  function art(p,slot){
    let slots=artCache.get(p);
    if(!slots){slots={};artCache.set(p,slots)}
    if(slots[slot])return slots[slot];
    const count=rules.types[p.type].slots[slot],url=p.images[slot];
    if(url){const img=new Image();img.src=url;return slots[slot]={source:img,url,count}}
    const cv=document.createElement('canvas');cv.width=192*count;cv.height=192;
    const c=cv.getContext('2d');
    for(let i=0;i<count;i++){c.save();c.translate(i*192,0);drawActor(c,p,slot,i);c.restore()}
    return slots[slot]={source:cv,url:cv.toDataURL('image/png'),count};
  }
  function draw(c,p,slot,frame,x,y,size,facing=1){
    const {source,count}=art(p,slot);
    if(source instanceof HTMLImageElement&&!source.naturalWidth)return;
    c.save();c.translate(x,y);c.scale(facing,1);
    c.drawImage(source,192*Math.min(count-1,Math.max(0,Math.floor(frame))),0,192,192,-size/2,-size,size,size);c.restore();
  }
  function drawCastPose(c,p,phase,x,y,size,facing=1){
    const frame=castFrame(phase);
    let tip;
    if(p.images.cast){
      draw(c,p,'cast',frame,x,y,size,facing);
      // Uploaded artwork has no attachment metadata. Follow the matching reference cell.
      const pose=marshalPoses.cast[frame],angle=pose[7];
      tip=[100+pose[5]+71*Math.cos(angle),98+pose[6]+71*Math.sin(angle)];
    }else{
      c.save();c.translate(x,y);c.scale(facing*size/192,size/192);c.translate(-96,-192);
      tip=drawActor(c,p,'cast',frame,phase);c.restore();
    }
    return {x:x+(tip[0]-96)*size/192*facing,y:y+(tip[1]-192)*size/192};
  }
  return {rules,check,decode,active,library,mutate,art,draw,motion,strikeCell,castPhases,castFrame,drawCastPose};
})();
