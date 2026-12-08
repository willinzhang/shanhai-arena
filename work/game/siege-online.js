// Both devices simulate the existing siege engine with the same 60 Hz ticks and ordered inputs.
// Each device draws its own questions. Only the final true/false result leaves the device.
const siegeOnline = (() => {
  let session = null, attempt = 0;
  const api = {
    get active(){ return !!session; },
    get side(){ return session?.side ?? null; },
    get paused(){ return !!session && (session.desired.manual || session.manual.length > 0 || session.absent.length > 0 || session.unreachable); },
    get frozen(){ return api.paused || !!session?.media.length; },
    held(reason){ return !!session?.desired[reason]; },
    bank(){return post('bank',{code:session.code},session.token)},
    onStatus: null, onClose: null, create, join, ready, battle, hold, leave
  };

  async function post(op, body, token, keepalive=false){
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4500);
    try {
      const headers = {'Content-Type':'application/json'};
      if (token) headers.Authorization = 'Bearer ' + token;
      const response = await fetch('/api/siege/room/' + op, {
        method:'POST', headers, body:JSON.stringify(body), signal:controller.signal, keepalive, cache:'no-store'
      });
      const reply = await response.json().catch(() => ({}));
      if (!response.ok) {
        const error = Error(reply.error || '房间连接失败，请重试。');
        error.status = response.status;
        throw error;
      }
      return reply;
    } finally {
      clearTimeout(timeout);
    }
  }

  function status(s, message){
    if (s.message === message) return;
    s.message = message;
    api.onStatus?.(message);
  }

  function describe(s){
    const peer = 1 - s.side;
    if (s.absent.includes(peer)) return '对方暂时掉线，战斗已暂停，正在等待重连。';
    if (!s.joined) return '等待对方输入房间号加入。';
    if (!s.started) return '双方已入房，等待两台设备准备就绪。';
    if (s.manual.includes(s.side)) return '你已暂停，点击继续。';
    if (s.manual.length) return '对方已暂停，等待对方继续。';
    if (s.media.includes(peer)) return '对方正在使用听说题，战斗计时已暂停。';
    if (s.media.length) return '听说题进行中，战斗计时已暂停。';
    return '';
  }

  function close(s, message, remote){
    if (session !== s) return;
    clearTimeout(s.timer);
    session = null;
    if (s.waiter) s.waiter.reject(Error(message));
    if (remote && !s.engine?.s.over) api.onClose?.(message);
  }

  async function enter(op, body){
    leave();
    const current = ++attempt;
    const ticket = await post(op, body);
    if (current !== attempt) {
      post('leave', {code:ticket.code}, ticket.token, true).catch(() => {});
      throw Error('已取消进入房间。');
    }
    const s = session = {
      ...ticket, joined:ticket.side === 1, started:false, wantsReady:false, after:0, seq:0,
      commands:[], events:[], tick:0, manual:[], media:[], absent:[], desired:{manual:false,media:false},
      timer:null, busy:false, waiter:null, engine:null, pendingSkill:null, missedAt:null, unreachable:false
    };
    status(s, describe(s));
    schedule(s, 0);
    return {code:s.code, side:s.side, config:s.config};
  }

  function create(config){ return enter('create', {config}); }
  function join(code){ return enter('join', {code:String(code).trim()}); }

  function ready(){
    const s = session;
    if (!s) return Promise.reject(Error('请先进入房间。'));
    if (s.started) return Promise.resolve();
    if (!s.waiter) {
      let resolve, reject;
      const promise = new Promise((yes,no) => {resolve=yes; reject=no;});
      s.waiter = {promise,resolve,reject};
    }
    s.wantsReady = true;
    schedule(s, 0);
    return s.waiter.promise;
  }

  function schedule(s, delay){
    if (session !== s || s.busy) return;
    clearTimeout(s.timer);
    s.timer = setTimeout(() => sync(s), delay);
  }

  async function sync(s){
    if (session !== s || s.busy) return;
    s.busy = true;
    let delay = 110;
    try {
      const body = {code:s.code, after:s.after, ready:s.wantsReady};
      if (s.commands.length) body.cmd = s.commands[0];
      const result = await post('sync', body, s.token);
      if (session !== s) return;
      s.unreachable = false;
      s.missedAt = null;
      if (body.cmd && result.ack >= body.cmd.seq) s.commands.shift();
      s.events.push(...result.events);
      s.after = result.events.at(-1)?.id ?? s.after;
      for (const key of ['joined','started','tick','manual','media','absent']) s[key] = result[key];
      status(s, describe(s));
      if (s.started && s.waiter) {
        s.waiter.resolve();
        s.waiter = null;
      }
      if (s.commands.length || result.more) delay = 0;
      else if (!s.started) delay = 300;
    } catch (error) {
      if (session !== s) return;
      if (error.status >= 400 && error.status < 500) {
        close(s, error.message, true);
        return;
      }
      s.unreachable = true;
      s.missedAt ??= Date.now();
      if (Date.now() - s.missedAt > 90000) {
        close(s, '连接已超时，请重新开房。', true);
        return;
      }
      status(s, '网络中断，战斗已暂停，正在重连。');
      delay = 650;
    } finally {
      s.busy = false;
      schedule(s, delay);
    }
  }

  function enqueue(s, command){
    command.seq = ++s.seq;
    s.commands.push(command);
    schedule(s, 0);
    return command.seq;
  }

  function hold(reason, on){
    const s = session;
    if (!s || !['manual','media'].includes(reason) || s.desired[reason] === !!on) return;
    s.desired[reason] = !!on;
    enqueue(s, {kind:'hold',reason,on:!!on});
  }

  function battle(){
    const s = session;
    if (!s || !s.started) throw Error('双方准备好后才能开始。');
    if (s.engine) return s.engine;
    const {duration, gateHp, answersPerSkill} = s.config;
    const original = createSiegeBattle(duration, gateHp, answersPerSkill, s.config.commanders);
    let tick = 0, fraction = 0;

    function apply(){
      while (s.events.length && s.events[0].tick <= tick) {
        const event = s.events.shift();
        if (event.kind === 'answer') original.answer(event.side, event.correct);
        else {
          original.skill(event.side);
          if (event.side === s.side && event.seq === s.pendingSkill) s.pendingSkill = null;
        }
      }
    }

    function step(dt){
      if (session !== s || original.s.over) return;
      // Keep a small playout buffer. Interpolate time only through confirmed ticks.
      const gap = s.tick - tick;
      fraction += Math.max(0, dt) * 60;
      const steps = gap > 24 ? gap - 8 : Math.min(gap, Math.floor(fraction));
      fraction = steps < Math.floor(fraction) ? fraction % 1 : Math.max(0, fraction - steps);
      apply();
      for (let i=0; i<steps && !original.s.over; i++) {
        original.step(1/60);
        tick++;
        // Trim sub-nanosecond rounding at the timer boundary.
        if (tick === duration * 60 && original.s.time < duration) original.step(duration-original.s.time);
        apply();
      }
    }

    function answer(side, correct){
      if (session !== s || side !== s.side || original.s.over || typeof correct !== 'boolean') return;
      enqueue(s, {kind:'answer',correct});
      return correct ? ((original.s.armyStats[side].correct+1)%3 === 0 ? 'ram':'soldier') : undefined;
    }

    function skill(side){
      if (session !== s || side !== s.side || original.s.over || original.s.cast || api.paused
          || !original.s.armyStats[side].charges || s.pendingSkill !== null) return false;
      s.pendingSkill = enqueue(s, {kind:'skill'});
      return true;
    }
    s.engine = {s:original.s, answer, skill, step};
    return s.engine;
  }

  function leave(){
    attempt++;
    const s = session;
    if (!s) return;
    close(s, '已退出房间。', false);
    post('leave', {code:s.code,finished:!!s.engine?.s.over}, s.token, true).catch(() => {});
  }
  return api;
})();
