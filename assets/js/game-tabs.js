/* One game writer per origin. A waiting page never starts the game's migrations or autosave. */
const GameTabs = (() => {
  const lockName = 'doupo-game-writer-v1';
  const ownerKey = lockName + '-owner', signalKey = lockName + '-signal';
  const draftKey = 'doupo-tab-composer';
  const bootTimeoutMs = 30000;
  const id = Math.random().toString(36).slice(2) + Date.now();
  let mode = 'starting', boot, bootController, pending, release, viewRevision = 0, activeWrites = 0;
  const el = id => document.getElementById(id);
  const dialog = () => el('game-tab-reader');
  const message = text => { el('game-tab-status').textContent = text; };
  const bootScreen = () => el('boot-screen');
  const bootMessage = () => el('boot-message');
  function showBoot(text) {
    document.body.dataset.booting = 'true';
    document.body.setAttribute('aria-busy', 'true');
    const screen = bootScreen();
    if (screen) screen.hidden = false;
    const label = bootMessage();
    if (label) label.textContent = text;
  }
  function finishBoot() {
    document.body.removeAttribute('data-booting');
    document.body.removeAttribute('aria-busy');
    const screen = bootScreen();
    if (screen) screen.hidden = true;
  }
  function closeDatabase() {
    try {
      if (typeof db !== 'undefined' && db) {
        db.close();
        db = null;
      }
    } catch {}
  }
  function bootTimeout() {
    const error = Error('游戏启动超时');
    error.name = 'BootTimeoutError';
    return error;
  }

  function rememberDraft() {
    const input = el('tavern-input');
    if (input?.value) sessionStorage.setItem(draftKey, JSON.stringify({
      owner:input.draftOwner, text:input.value, scene:input.sceneDraft
    }));
  }
  function draft() {
    try { return JSON.parse(sessionStorage.getItem(draftKey)); } catch { return null; }
  }
  function restoreDraft(input) {
    const saved = draft();
    if (!saved || saved.owner !== input.draftOwner || input.value) return;
    input.value = saved.text;
    if (saved.scene) input.sceneDraft = saved.scene;
    try { sessionStorage.removeItem(draftKey); } catch {}
  }
  function openReader(text) {
    if (!dialog().open) dialog().showModal();
    message(text);
    el('game-tab-draft').textContent = draft()?.text || '';
    el('game-tab-draft-wrap').hidden = !el('game-tab-draft').textContent;
    el('game-tab-take').disabled = !navigator.locks || !!pending;
  }
  function showBootFailure(error) {
    mode = 'failed';
    finishBoot();
    el('game-tab-title').textContent = '游戏启动失败';
    dialog().querySelector('.tab-reader-pages').hidden = true;
    el('game-tab-refresh').hidden = true;
    el('game-tab-take').textContent = '重新加载游戏';
    el('game-tab-take').disabled = false;
    if (error?.name === 'VersionError' || error?.inner?.name === 'VersionError') {
      message('本地存档库与当前游戏版本不兼容。请更新游戏后重试，勿清除站点数据。');
    } else if (error?.name === 'BootTimeoutError') {
      message('读取本地进度超过 30 秒。请关闭其他游戏页面后重新加载。');
    } else {
      message('游戏初始化未完成。请重新加载，若仍失败请保留站点数据并反馈错误。');
    }
    dialog().showModal();
  }

  // Opening an absent database in read mode must not create or migrate a save.
  function readChat() {
    return new Promise((resolve, reject) => {
      const open = indexedDB.open(GameStorage.databaseName);
      open.onupgradeneeded = () => open.transaction.abort();
      open.onerror = () => open.error?.name === 'AbortError' ? resolve({}) : reject(open.error);
      open.onsuccess = () => {
        const database = open.result;
        let settings, chat;
        try {
          const tx = database.transaction(['tavernSettings','chats'], 'readonly');
          const get = tx.objectStore('tavernSettings').get('main');
          get.onsuccess = () => {
            settings = get.result;
            if (!settings?.activeChatId) return;
            const row = tx.objectStore('chats').get(settings.activeChatId);
            row.onsuccess = () => { chat = row.result; };
          };
          tx.oncomplete = () => { database.close(); resolve({settings,chat}); };
          tx.onabort = () => { database.close(); reject(tx.error); };
        } catch (error) { database.close(); reject(error); }
      };
    });
  }
  async function refresh() {
    const revision = ++viewRevision;
    try {
      const {settings,chat} = await readChat();
      if (!dialog().open || revision !== viewRevision) return;
      const player = GameStorage.persistedPlayer(GameStorage.readRuntime(), settings);
      el('game-tab-player').textContent = player?.name || '尚未创建角色';
      const rows = chat && (!chat.lifeId || chat.lifeId === player?.lifeId) ? chat.messages : [];
      el('game-tab-story').textContent = (rows || []).filter(m => m.role === 'user' || m.role === 'assistant')
        .map(m => m.role === 'user' ? '你 · ' + m.content
          : TavernCore.proseText(TavernCore.parseOutput(TurnRuntime.visible(m.content)).maintext))
        .join('\n\n') || '暂无已保存的正文';
    } catch { el('game-tab-story').textContent = '暂时无法读取已保存的剧情，可稍后刷新。'; }
  }
  function signal(data) {
    localStorage.setItem(signalKey, JSON.stringify({...data, from:id, nonce:Math.random()}));
  }
  function busy() {
    return document.body.inert || activeWrites > 0 || GameTransactions.isBusy() || tavernState.isLoading || tavernState.isSending || tavernState.isEditingMemory ||
      (typeof WorldMapBridge!=='undefined'&&WorldMapBridge.isBusy()) || BattleBridge.isSaving() || SaveManager.isBusy() ||
      !!document.querySelector('.modal-overlay.show, #settings-panel.show');
  }
  function onSignal(event) {
    if (event.key !== signalKey || !event.newValue) return;
    let msg;
    try { msg = JSON.parse(event.newValue); } catch { return; }
    if (msg?.to !== id) return;
    if (msg.type === 'busy' && pending && msg.request === pending.request) {
      pending.controller.abort();
      message('原页面正在操作。请结束推演、移动或关闭编辑窗口，再接管。');
    }
    if (msg.type !== 'take' || mode !== 'writer') return;
    try {
      if (busy()) { signal({type:'busy',to:msg.from,request:msg.request}); return; }
      rememberDraft();
    } catch { signal({type:'busy',to:msg.from,request:msg.request}); return; }
    // The queued requester gets the lock only after this document leaves.
    mode = 'leaving';
    document.body.inert = true;
    location.reload();
  }
  async function hold(lock) {
    if (!lock) {
      mode = 'reader';
      document.body.inert = true;
      finishBoot();
      openReader('另一个页面正在游玩。这里可以阅读已保存的剧情。');
      await refresh();
      return;
    }
    if (mode === 'leaving') return;
    mode = 'writer';
    if (dialog().open) dialog().close();
    // Keep every control fenced until the database has finished booting. The
    // writer lock alone does not mean the page is ready for a user action.
    document.body.inert = true;
    showBoot('正在读取本地进度，首次进入可能需要几秒钟。');
    const slowNotice = setTimeout(() => showBoot('本地进度读取较慢，仍在继续。超时后可重新加载。'), 6000);
    const controller = bootController = new AbortController();
    let deadline;
    try {
      try { localStorage.setItem(ownerKey,id); } catch {}
      const stopped = new Promise((_, reject) => {
        controller.signal.addEventListener('abort', () => reject(controller.signal.reason), {once:true});
        deadline = setTimeout(() => controller.abort(bootTimeout()), bootTimeoutMs);
      });
      await Promise.race([Promise.resolve().then(() => boot(controller.signal)), stopped]);
    } catch (error) {
      controller.abort();
      if (mode === 'leaving') return;
      closeDatabase();
      showBootFailure(error);
      return;
    } finally {
      bootController = null;
      clearTimeout(slowNotice);
      clearTimeout(deadline);
    }
    if (mode !== 'writer') return;
    document.body.inert = false;
    finishBoot();
    await new Promise(resolve => { release = resolve; });
    release = null;
  }
  function take() {
    if (mode === 'failed') return location.reload();
    if (mode !== 'reader' || pending || !navigator.locks) return;
    const controller = new AbortController(), request = Math.random().toString(36);
    pending = {controller, request};
    el('game-tab-take').disabled = true;
    message('正在等原页面交还写入权…');
    const timer = setTimeout(() => {
      controller.abort();
      message('原页面尚未响应。可切回该页或关闭它，再尝试接管。');
    }, 10000);
    const job = navigator.locks.request(lockName,{signal:controller.signal},lock => {
      clearTimeout(timer);
      pending = null;
      return hold(lock);
    });
    job.catch(e => { if (e.name !== 'AbortError') message('接管失败，请刷新后重试。'); })
      .finally(() => { clearTimeout(timer); pending = null; el('game-tab-take').disabled = false; });
    try { signal({type:'take',to:localStorage.getItem(ownerKey),request}); } catch {}
  }
  function start(initialize) {
    boot = initialize;
    showBoot('正在确认当前页面的写入权。');
    dialog().addEventListener('cancel', e => e.preventDefault());
    el('game-tab-take').addEventListener('click', take);
    el('game-tab-refresh').addEventListener('click', refresh);
    window.addEventListener('storage', onSignal);
    window.addEventListener('pagehide', () => {
      if (mode === 'writer') { try { rememberDraft(); } catch {} }
      mode = 'leaving';
      document.body.inert = true;
      pending?.controller.abort();
      bootController?.abort();
      closeDatabase();
      release?.();
    });
    window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
    if (!navigator.locks) {
      mode = 'reader';
      document.body.inert = true;
      finishBoot();
      openReader('当前环境无法取得浏览器写入锁。请使用 HTTPS 或 localhost 打开游戏。');
      refresh();
      return;
    }
    navigator.locks.request(lockName,{ifAvailable:true},hold).catch(() => {
      mode = 'reader';
      document.body.inert = true;
      finishBoot();
      openReader('浏览器未能取得写入权，请刷新后重试。');
    });
  }
  function guardDatabase(database) {
    database.use({stack:'dbcore',name:'game-writer',create:down => ({
      ...down,
      transaction(stores, access, ...args) {
        if (access === 'readwrite' && mode !== 'writer') throw Error('此页面只读，请先接管游戏');
        const tx = down.transaction(stores, access, ...args);
        if (access === 'readwrite') {
          activeWrites++;
          const settled = () => { activeWrites--; };
          tx.addEventListener('complete', settled, {once:true});
          tx.addEventListener('abort', settled, {once:true});
        }
        return tx;
      }
    })});
  }
  return {start, guardDatabase, restoreDraft, canWrite:() => mode === 'writer'};
})();
