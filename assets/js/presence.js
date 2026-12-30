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

  // Calendar arithmetic is independent of the player's time zone.
  const shiftDay = (date, offset) => new Date(Date.parse(date + 'T00:00Z') + offset * 86_400_000).toISOString().slice(0,10);
  const beijingTime = at => new Date(at + 8 * 3_600_000).toISOString().slice(0,16).replace('T',' ');
  function weekEnding({date, since, days}) {
    const rows = [];
    for (let i = 0; i < 7; i++) {
      const day = shiftDay(date, -i);
      if (!since || day < since) break;
      rows.push(days.find(item => item.date === day) || {date:day});
    }
    return rows;
  }

  if (typeof module === 'object' && module.exports) {
    module.exports = {createMonitor, retryDelay, shiftDay, beijingTime, weekEnding};
    return;
  }
  if (!/^https?:$/.test(location.protocol) ||
      document.querySelector('meta[name="doupo-presence"]')?.content !== '1') return;

  const get = id => document.getElementById('presence-' + id);
  const shell = get('shell'), title = document.getElementById('view-title');
  if (!shell || !title) return;
  const toggle = get('toggle'), panel = get('panel'), close = get('close');
  const lanternArt = toggle.querySelector('.presence-lantern-art');
  lanternArt.addEventListener('load', () => {
    toggle.querySelector('.presence-lantern-fallback').setAttribute('hidden', '');
    lanternArt.hidden = false;
    // The cord at 80% lets the tassel follow the swing using the same image.
    const tassel = lanternArt.cloneNode();
    tassel.className = 'presence-tassel';
    lanternArt.after(tassel);
  }, {once:true});
  const historyView = get('history'), calendar = get('date'), slider = get('hour');
  const isBooting = () => document.body.inert || document.body.dataset.booting === 'true';
  const onTitle = () => title.classList.contains('active');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const motion = () => !reduced.matches && !title.classList.contains('motion-paused') &&
    !document.documentElement.classList.contains('has-user-background');
  let ageTimer, animation, lastRender, leaving = false;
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

  // Only request aggregates while the reader has the panel open. Choosing a date
  // must never send an extra heartbeat or let a slower, older response win.
  let report, selection = null, selectedHour, historyRequest, lastSample;
  function notice(message = '', retry = false) {
    get('notice').hidden = !message;
    get('message').textContent = message;
    get('retry').hidden = !retry;
  }
  function clearReport() {
    report = null;
    get('active').textContent = get('peak').textContent = '—';
    get('peak-time').textContent = '';
    get('open-history').disabled = true;
    get('results').hidden = true;
  }
  function showHour(hour) {
    const point = report.hours.find(row => row.hour === hour);
    const label = String(hour).padStart(2,'0') + ' 时';
    const value = label + (point ? ' · 最高 ' + point.peak + ' 人 · ' + beijingTime(point.peakAt).slice(11) : ' · 暂无记录');
    slider.value = hour;
    slider.setAttribute('aria-valuetext', value);
    get('hour-value').textContent = value;
    Array.from(get('bars').children).forEach((bar,i) => bar.classList.toggle('selected', i === hour));
  }
  function drawHistory() {
    const {date, today, since, hours} = report;
    calendar.value = date;
    calendar.min = since || today;
    calendar.max = today;
    get('prev').disabled = date <= calendar.min;
    get('next').disabled = get('today').disabled = date >= today;
    const peak = hours.reduce((top, item) => !top || item.peak > top.peak ? item : top, null);
    const bars = Array.from({length:24}, (_,hour) => {
      const bar = document.createElement('i');
      const point = hours.find(item => item.hour === hour);
      bar.style.setProperty('--height', point ? Math.max(3, 100 * point.peak / peak.peak) + '%' : '0px');
      return bar;
    });
    get('bars').replaceChildren(...bars);
    slider.disabled = !peak;
    if (peak) showHour(selectedHour ?? peak.hour);
    else {
      get('hour-value').textContent = '当天暂无记录';
      slider.setAttribute('aria-valuetext','当天暂无记录');
    }
    const rows = weekEnding(report).map(item => {
      const tr = document.createElement('tr');
      const day = document.createElement('th');
      day.scope = 'row';
      day.textContent = item.date.slice(5).replace('-', '/');
      day.title = item.date;
      tr.append(day);
      for (const value of [item.active, item.peak, item.peak ? beijingTime(item.peakAt).slice(11) : null]) {
        const td = document.createElement('td');
        td.textContent = value ?? '—';
        tr.append(td);
      }
      return tr;
    });
    get('days').replaceChildren(...rows);
    get('since').textContent = since ? '自 ' + since + ' 起统计 · 人数按账号计' : '暂时没有记录';
    get('results').hidden = false;
  }
  async function loadHistory() {
    if (panel.hidden || lastRender?.status !== 'live' || document.hidden || !onTitle()) return;
    historyRequest?.abort();
    const controller = historyRequest = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    if (!report || (!historyView.hidden && report.date !== (selection || report.today))) {
      get('results').hidden = true;
      notice('正在读取记录…');
    }
    try {
      const response = await fetch('/api/presence/history' + (selection ? '?date=' + selection : ''), {
        method:'POST', mode:'same-origin', credentials:'same-origin', cache:'no-store',
        redirect:'error', referrerPolicy:'same-origin', signal:controller.signal
      });
      if (!response.ok) throw Error('History unavailable');
      const data = await response.json();
      if (historyRequest !== controller) return;
      if (!Number.isSafeInteger(data.active) || data.active < 0 || !Array.isArray(data.days) ||
          !Array.isArray(data.hours) || !/^\d{4}-\d{2}-\d{2}$/.test(data.today) ||
          data.date !== (selection || data.today)) throw Error('Invalid history');
      if (report?.date !== data.date) selectedHour = null;
      report = data;
      get('active').textContent = data.active;
      get('peak').textContent = data.record?.peak ?? '—';
      get('peak-time').textContent = data.record ? '首次达到 · ' + beijingTime(data.record.peakAt) + '（北京时间）' : '暂时没有记录';
      get('open-history').disabled = false;
      if (!historyView.hidden) drawHistory();
      notice();
    } catch {
      if (historyRequest !== controller) return;
      clearReport();
      notice('暂时无法读取在线记录', true);
    } finally {
      clearTimeout(timer);
      if (historyRequest === controller) historyRequest = null;
    }
  }
  function showHistory(open, focus = true) {
    historyView.hidden = get('back').hidden = !open;
    get('overview').hidden = open;
    get('title').textContent = open ? '在线记录' : '山河灯火';
    panel.scrollTop = 0;
    if (open && report) drawHistory();
    if (focus) (open ? get('back') : report ? get('open-history') : close).focus({preventScroll:true});
  }
  function selectDate(date) {
    if (!date || date < calendar.min || date > calendar.max) {
      calendar.value = selection || calendar.max;
      return;
    }
    calendar.value = date;
    selection = date === calendar.max ? null : date;
    selectedHour = null;
    loadHistory();
  }
  get('open-history').addEventListener('click', () => showHistory(true));
  get('back').addEventListener('click', () => showHistory(false));
  get('retry').addEventListener('click', loadHistory);
  calendar.addEventListener('change', () => selectDate(calendar.value));
  get('prev').addEventListener('click', () => selectDate(shiftDay(selection || calendar.max, -1)));
  get('next').addEventListener('click', () => selectDate(shiftDay(selection || calendar.max, 1)));
  get('today').addEventListener('click', () => selectDate(calendar.max));
  slider.addEventListener('input', () => { selectedHour = slider.valueAsNumber; showHour(selectedHour); });

  function stopHistory() {
    historyRequest?.abort();
    historyRequest = lastSample = null;
    clearReport();
    notice();
  }

  function expanded(open, restore = true) {
    panel.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? '山河灯火，收起详情' : '山河灯火，展开详情');
    if (open) close.focus({preventScroll:true});
    else if (restore) toggle.focus({preventScroll:true});
    if (!open) {
      stopEffect();
      stopHistory();
      selection = selectedHour = null;
      showHistory(false, false);
    }
  }
  function stopEffect() {
    clearTimeout(animation);
    shell.classList.remove('presence-arrival','presence-spark','presence-glint');
    if (lastRender?.status === 'live') get('caption').textContent = lastRender.caption;
  }

  function paint(status, sample, age, arrival) {
    if (!onTitle() || status === 'disabled' || document.hidden || isBooting() || leaving) {
      if (!panel.hidden) expanded(false, false);
      stopEffect();
    }
    shell.hidden = status === 'disabled' || isBooting() || leaving;
    clearTimeout(ageTimer);
    if (shell.hidden || !onTitle() || document.hidden) return;
    if (!lanternArt.hasAttribute('src')) lanternArt.src = lanternArt.dataset.src;
    const live = status === 'live', recent = status === 'recent';
    const n = live || recent ? sample.online : 0;
    const animate = motion();
    const countChanged = live && lastRender?.status === 'live' && lastRender.n !== n;
    const seconds = Math.floor(age / 1000);
    const ago = seconds < 5 ? '刚刚更新' : seconds + ' 秒前';
    let summary, caption, updated;
    if (live) {
      summary = n + ' 人在线';
      caption = n === 1 ? '山河静好，一盏灯也照得见归路。' :
        n === 2 ? '隔着万里山河，也有人与你同游。' : '近处这一盏是你。远山那边，还有 ' + (n-1) + ' 人。';
      updated = ago + ' · 约每 ' + sample.seconds + ' 秒刷新';
      if (!panel.hidden) ageTimer = setTimeout(monitor.update, 1000);
    } else if (recent) {
      summary = '上次 ' + n + ' 人 · ' + ago;
      caption = '暂时无法获取在线人数';
      updated = '灯讯恢复后会自动更新';
    } else if (status === 'expired') {
      summary = '登录已过期，统计已暂停';
      caption = '重新登录后，山河灯火会恢复。';
    } else if (status === 'idle') {
      summary = '统计已暂停'; caption = '继续游玩即可恢复灯讯。';
    } else if (status === 'initial') {
      summary = '正在获取在线人数…'; caption = '近处这一盏，正在等你点亮。';
    } else {
      summary = '灯讯暂断'; caption = '暂时无法获取在线人数';
      updated = '灯讯恢复后会自动更新';
    }
    if (!live || lastRender?.n !== n || !animate) stopEffect();
    // Only the timestamp needs to tick between samples.
    if (lastRender?.status !== status || lastRender?.n !== n) {
      shell.dataset.state = status;
      get('summary').textContent = summary;
      if (live) {
        const self = document.createElement('small');
        self.textContent = '含你在内';
        get('summary').append(self);
      }
      get('caption').textContent = caption;
      const lit = n <= 12 ? n : 12 + Math.ceil(5 * Math.log2(1 + (n - 12) / 5));
      dots.forEach((dot,index) => { dot.style.opacity = index < lit ? '1' : '0'; });
    } else if (recent) get('summary').textContent = summary;
    lastRender = {status, n, caption};
    if (!panel.hidden) {
      if (!live) {
        stopHistory();
        showHistory(false, false);
      } else if (sample !== lastSample) {
        lastSample = sample;
        loadHistory();
      }
    }
    get('updated').textContent = updated || '';
    if (animate && (countChanged || arrival)) {
      shell.classList.add('presence-glint');
      if (arrival) {
        shell.classList.add(panel.hidden ? 'presence-spark' : 'presence-arrival');
        if (!panel.hidden) get('caption').textContent = '远处，也亮起了一盏灯。';
      }
      clearTimeout(animation);
      animation = setTimeout(stopEffect, 2600);
    }
  }

  const monitor = createMonitor({
    ready:() => !leaving && !isBooting() && GameTabs.canWrite(),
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
  // Wait for the writer to finish booting, including a reader takeover.
  const sync = () => monitor.update();
  const observer = new MutationObserver(sync);
  observer.observe(document.body, {attributes:true, attributeFilter:['inert','data-booting']});
  observer.observe(title, {attributes:true, attributeFilter:['class']});
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('offline', sync);
  window.addEventListener('online', sync);
  window.addEventListener('pagehide', () => { leaving = true; sync(); observer.disconnect(); });
})();
