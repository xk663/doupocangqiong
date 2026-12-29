/* One foreground writer reports for the game, including views outside the title. */
(function () {
  'use strict';

  const IDLE = 15 * 60_000, WINDOW = 90_000;
  function retryDelay(value, now) {
    if (!value) return 0;
    const ms = /^\d+$/.test(value) ? Number(value) * 1000 : Date.parse(value) - now;
    return Number.isFinite(ms) && ms > 0 ? ms : 0;
  }

  function createMonitor({ready, visible, connected, generating, onTitle, request, paint,
                          now = Date.now, random = Math.random, later = setTimeout, cancel = clearTimeout}) {
    let activity = now(), due = 0, retryAt = 0, failures = 0;
    let sample, terminal, running, timer, active = false, continuous = false;
    let home = onTitle();

    function update(force = false) {
      cancel(timer);
      const at = now(), foreground = ready() && visible();
      const idle = at - activity >= IDLE && !generating();
      const enabled = foreground && connected() && !idle && !terminal;
      const returned = onTitle() && !home;
      home = onTitle();
      if (!enabled || !home || returned) continuous = false;
      if (!enabled && running) running.abort();
      if (enabled && (!active || force || returned)) due = at;
      active = enabled;

      const age = sample ? Math.max(0, at - sample.time) : Infinity;
      let status = sample ? 'live' : 'initial';
      if (!connected() || failures || (sample && age >= WINDOW)) status = age < WINDOW ? 'recent' : 'lost';
      if (idle) status = 'idle';
      if (terminal) status = terminal;
      if (age >= WINDOW) continuous = false;
      paint(status, sample, age);
      if (terminal || !foreground) return;
      if (enabled && !running && at >= Math.max(due, retryAt)) {
        pulse();
        return;
      }
      // Keep sample expiry independent of network timeouts and long Retry-After values.
      const next = [];
      if (enabled && !running) next.push(Math.max(due, retryAt) - at);
      if (age < WINDOW) next.push(WINDOW - age);
      if (status === 'recent') next.push(1000);
      if (activity + IDLE > at) next.push(activity + IDLE - at);
      else if (!idle) next.push(1000);
      if (next.length) timer = later(update, Math.max(1, Math.min(...next, 2_147_483_647)));
    }

    async function pulse() {
      const controller = running = new AbortController();
      const start = now();
      let delay = 0, arrival = false, timeout = false;
      const deadline = later(() => { timeout = true; controller.abort(); }, 10_000);
      update();
      try {
        const response = await request('/api/presence/heartbeat', {
          method:'POST', credentials:'same-origin', mode:'same-origin', cache:'no-store',
          redirect:'error', referrerPolicy:'same-origin', signal:controller.signal
        });
        if (controller.signal.aborted) return;
        if ([404,410].includes(response.status)) { terminal = 'disabled'; return; }
        // A proxy can also return 403. Only an explicit eligibility denial is terminal.
        if (response.status === 401 ||
            (response.status === 403 && (await response.json()).error === 'Authorization required')) {
          if (!controller.signal.aborted) terminal = 'expired';
          return;
        }
        if (!response.ok) {
          delay = retryDelay(response.headers.get('Retry-After'), now());
          throw Error('Unavailable');
        }
        const {online, asOf, nextHeartbeatSeconds:seconds} = await response.json();
        if (controller.signal.aborted) return;
        if (!Number.isSafeInteger(online) || online < 1 || !Number.isSafeInteger(asOf) || asOf < 0 ||
            !Number.isSafeInteger(seconds) || seconds < 10 || seconds > 60 || now() - start >= WINDOW) {
          throw Error('Invalid sample');
        }
        arrival = continuous && home && sample?.online === 1 && online === 2 &&
          now() - sample.time < WINDOW && asOf > sample.asOf && asOf - sample.asOf < WINDOW;
        sample = {online, asOf, time:start, seconds};
        continuous = home;
        failures = retryAt = 0;
        due = now() + Math.round(seconds * (925 + random() * 150));
      } catch {
        if (!controller.signal.aborted || timeout) {
          continuous = false;
          const backoff = Math.min(120_000, 5000 * 2 ** Math.min(5, failures++));
          retryAt = due = now() + Math.max(delay, backoff);
        }
      } finally {
        cancel(deadline);
        running = null;
        update();
        if (arrival && continuous) paint('live', sample, now() - start, true);
      }
    }

    function interact() {
      const resumed = now() - activity >= IDLE;
      activity = now();
      if (resumed) update(true);
    }
    return {update, interact};
  }

  if (typeof module === 'object' && module.exports) {
    module.exports = {createMonitor, retryDelay};
    return;
  }
  if (!/^https?:$/.test(location.protocol) ||
      document.querySelector('meta[name="doupo-presence"]')?.content !== '1') return;

  const get = id => document.getElementById('presence-' + id);
  const shell = get('shell'), title = document.getElementById('view-title');
  if (!shell || !title) return;
  const toggle = get('toggle'), panel = get('panel'), close = get('close');
  const onTitle = () => title.classList.contains('active');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const motion = () => !reduced.matches && !title.classList.contains('motion-paused') &&
    !document.documentElement.classList.contains('has-user-background');
  let label, ageTimer, animation, lastRender, leaving = false;
  const points = [[20,65],[74,54],[37,55],[86,46],[53,60],[10,48],
                  [67,48],[92,42],[31,63],[61,64],[47,50],[78,61]];
  // Extra distant lights gradually form a band. Their positions are purely decorative.
  for (let i = 0; i < 30; i++) {
    const x = 5 + (i * 37 % 90);
    points.push([x, 43 + 19 * Math.sin(x * Math.PI / 100) + i * 13 % 14]);
  }
  const dots = points.map(([x,y], i) => {
    const dot = document.createElement('i');
    dot.className = 'presence-light' + (i === 0 ? ' near' : i >= 12 ? ' distant' : '');
    dot.style.cssText = 'left:' + x + '%;top:' + y + '%;opacity:0';
    get('lights').append(dot);
    return dot;
  });

  function expanded(open, restore = true) {
    panel.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', '山河灯火，' + label + (open ? '，收起详情' : '，展开详情'));
    if (open) close.focus({preventScroll:true});
    else if (restore) toggle.focus({preventScroll:true});
    if (!open) stopEffect();
  }
  function stopEffect() {
    clearTimeout(animation);
    shell.classList.remove('presence-arrival','presence-spark');
    if (lastRender?.status === 'live') get('caption').textContent = lastRender.caption;
  }

  function paint(status, sample, age, arrival) {
    if (!onTitle() || status === 'disabled' || document.hidden) {
      if (!panel.hidden) expanded(false, false);
      stopEffect();
    }
    shell.hidden = status === 'disabled' || document.body.inert || leaving;
    clearTimeout(ageTimer);
    if (shell.hidden || !onTitle() || document.hidden) return;
    const live = status === 'live', recent = status === 'recent';
    const n = live || recent ? sample.online : 0;
    const seconds = Math.floor(age / 1000);
    const ago = seconds < 5 ? '刚刚更新' : seconds + ' 秒前';
    let short, summary, caption, updated;
    if (live) {
      short = String(n);
      summary = n + ' 人在线';
      caption = n === 1 ? '山河静好，一盏灯也照得见归路。' :
        n === 2 ? '隔着万里山河，也有人与你同游。' : '近处这一盏是你。远山那边，还有 ' + (n-1) + ' 人。';
      updated = ago + ' · 约每 ' + sample.seconds + ' 秒刷新';
      if (!panel.hidden) ageTimer = setTimeout(monitor.update, 1000);
    } else if (recent) {
      short = '上次 ' + n + ' 人';
      summary = short + ' · ' + ago;
      caption = '暂时无法获取在线人数';
      updated = '灯讯恢复后会自动更新';
    } else if (status === 'expired') {
      short = '登录已过期'; summary = '登录已过期，统计已暂停';
      caption = '重新登录后，山河灯火会恢复。';
    } else if (status === 'idle') {
      short = summary = '统计已暂停'; caption = '继续游玩即可恢复灯讯。';
    } else if (status === 'initial') {
      short = '—'; summary = '正在获取在线人数…'; caption = '近处这一盏，正在等你点亮。';
    } else {
      short = summary = '灯讯暂断'; caption = '暂时无法获取在线人数';
      updated = '灯讯恢复后会自动更新';
    }
    if (!live || lastRender?.n !== n || !motion()) stopEffect();
    // Only the visible timestamp ticks. Keep the focused button's accessible name stable.
    if (lastRender?.status !== status || lastRender?.n !== n) {
      shell.dataset.state = status;
      get('count').textContent = short;
      get('label').hidden = !live;
      get('summary').textContent = summary;
      if (live) {
        const self = document.createElement('small');
        self.textContent = '含你在内';
        get('summary').append(self);
      }
      get('caption').textContent = caption;
      label = recent ? short : (live ? '当前 ' : '') + summary;
      toggle.setAttribute('aria-label', '山河灯火，' + label + (panel.hidden ? '，展开详情' : '，收起详情'));
      const lit = n <= 12 ? n : 12 + Math.ceil(5 * Math.log2(1 + (n - 12) / 5));
      dots.forEach((dot,index) => { dot.style.opacity = index < lit ? '1' : '0'; });
    } else if (recent) get('summary').textContent = summary;
    lastRender = {status, n, caption};
    get('updated').textContent = updated || '';
    if (arrival && motion()) {
      shell.classList.add(panel.hidden ? 'presence-spark' : 'presence-arrival');
      if (!panel.hidden) get('caption').textContent = '远处，也亮起了一盏灯。';
      animation = setTimeout(stopEffect, 2600);
    }
  }

  const monitor = createMonitor({
    ready:() => !leaving && !document.body.inert && GameTabs.canWrite(),
    visible:() => !document.hidden, connected:() => navigator.onLine !== false,
    generating:() => !!tavernState.isSending, onTitle, request:window.fetch.bind(window), paint
  });
  toggle.addEventListener('click', () => { expanded(panel.hidden); monitor.update(); });
  close.addEventListener('click', () => expanded(false));
  document.addEventListener('click', e => {
    if (!panel.hidden && !shell.contains(e.target)) expanded(false);
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !panel.hidden) { e.preventDefault(); e.stopPropagation(); expanded(false); }
  }, true);
  for (const name of ['pointerdown','keydown','wheel','touchstart','scroll']) {
    document.addEventListener(name, e => {
      if (e.isTrusted && !document.hidden) monitor.interact();
    }, {capture:true, passive:true});
  }
  // GameTabs only releases inert after boot completes, including a reader takeover.
  const sync = () => monitor.update();
  const observer = new MutationObserver(sync);
  observer.observe(document.body, {attributes:true, attributeFilter:['inert']});
  observer.observe(title, {attributes:true, attributeFilter:['class']});
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('offline', sync);
  window.addEventListener('online', sync);
  window.addEventListener('pagehide', () => { leaving = true; sync(); observer.disconnect(); });
})();
