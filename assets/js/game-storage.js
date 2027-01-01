/* Persistence for the current life. Manual saves, portable archives and
 * rewind compression remain the responsibility of SaveManager. */
var GameStorage = (function () {
  'use strict';
  const databaseName = 'DoupocangqiongTavern';
  const runtimeKey = 'doupo_runtime';

  const gameTables = {
    lorebooks: 'id,name,createdAt',
    presets: 'id,name,createdAt',
    characterCard: 'id',
    tavernSettings: 'id',
    chats: 'id,name,characterName,createdAt,updatedAt'
  };

  function guardedDatabase() {
    const database = new Dexie(databaseName);
    if (typeof GameTabs !== 'undefined') GameTabs.guardDatabase(database);
    return database;
  }

  async function openDatabase(signal) {
    signal?.throwIfAborted();
    let database = guardedDatabase();
    const close = () => database.close();
    signal?.addEventListener('abort', close, {once:true});
    try {
      database.version(1).stores(gameTables);
      try {
        // Open explicitly so that a version conflict is reported before the first query.
        await database.open();
      } catch (error) {
        if (error?.name !== 'VersionError' && error?.inner?.name !== 'VersionError') throw error;
        close();
        signal?.throwIfAborted();
        // The engine can add llm* stores at v2. Discover the existing schema
        // without requesting an upgrade, downgrading, or replacing any stores.
        database = guardedDatabase();
        await database.open();
        const tables = new Map(database.tables.map(table => [table.name, table.schema]));
        if (!Object.keys(gameTables).every(name => tables.get(name)?.primKey.keyPath === 'id') ||
            !tables.get('chats').indexes.some(index => index.name === 'updatedAt' && index.keyPath === 'updatedAt')) {
          throw new DOMException('当前游戏无法使用此存档库的表结构', 'VersionError');
        }
        // Dexie 3 exposes discovered tables via table(name), not db.<name>.
        for (const name of Object.keys(gameTables)) database[name] = database.table(name);
      }
      signal?.throwIfAborted();
      return database;
    } catch (error) {
      close();
      throw error;
    } finally {
      signal?.removeEventListener('abort', close);
    }
  }

  // Retire only the old feature switches. Never mutate a backup or its gameplay records.
  function currentSettings(settings) {
    const {featureModules, featureModulesUpdatedAt, ...current} = settings || {};
    return current;
  }

  async function readLibrary(database) {
    const books = await database.lorebooks.toArray();
    const presets = await database.presets.toArray();
    const card = await database.characterCard.get('active');
    const settings = await database.tavernSettings.get('main');
    const chats = await database.chats.orderBy('updatedAt').reverse().toArray();
    return {books, presets, card, settings:settings && currentSettings(settings), chats};
  }

  function time(value) {
    return Number.isSafeInteger(value) && value >= 0 && value < Number.MAX_SAFE_INTEGER ? value : 0;
  }

  // When both stores change within one millisecond a later commit must win,
  // including a database-only commit after a failed local mirror.
  function nextStamp(settings, main) {
    return Math.max(Date.now(), time(settings?.playerSavedAt) + 1,
      time(main?.playerStateAt) + 1, time(main?.runtimeStateAt) + 1);
  }

  function progressRecord(state, settings, activeChatId) {
    const stamp = nextStamp(GameState.settings, tavernState.tavernSettings);
    const {gameTime, worldState, economy, studioState, questSystem, openWorldState = {}} = state;
    const runtime = {gameTime, worldState, economy, studioState, questSystem, openWorldState};
    return {...currentSettings(settings), id:'main', activeChatId, playerState:TavernCore.clone(state.player),
      playerStateAt:stamp, openWorldState:TavernCore.clone(openWorldState),
      runtimeState:TavernCore.clone(runtime), runtimeStateAt:stamp};
  }

  function persistedPlayer(runtime, main) {
    const local = runtime?.phase === 'creation' || GameStore.unfinished(runtime?.player) ? null : runtime?.player;
    const stored = main?.playerState;
    if (GameStore.hasFormalPlayer(stored) && (!GameStore.hasFormalPlayer(local) ||
        time(main.playerStateAt) > time(runtime?.settings?.playerSavedAt))) return stored;
    return local;
  }

  function recover(main) {
    const local = GameStore.read();
    const nextPlayer = persistedPlayer(local, main);
    if (nextPlayer && nextPlayer !== local.player) {
      GameStore.apply({player:TavernCore.clone(nextPlayer)});
      if (main.runtimeState) GameStore.restoreWorld(main.runtimeState);
      if (main.openWorldState) GameStore.apply({openWorldState:TavernCore.clone(main.openWorldState)});
    } else if (!GameStore.unfinished(main?.playerState) && main?.runtimeState && time(main.runtimeStateAt) > time(local.settings.playerSavedAt)) {
      GameStore.restoreWorld(main.runtimeState);
    }
  }

  function saveRuntime() {
    if (!GameStore.canWrite()) return false;
    const state = GameStore.persistedRead();
    if (state.phase==='title' && !state.player?.name && !state.player?.lifeId) state.player=null;
    const ts = tavernState?.tavernSettings;
    try {
      const stamp = nextStamp(state.settings, ts);
      const settings = TavernCore.clone(state.settings);
      if (typeof regexScripts !== 'undefined') settings.regexScripts = TavernCore.clone(regexScripts);
      settings.playerSavedAt = stamp;
      if (ts) {
        settings.pureTextMode = !!ts.pureTextMode;
        settings.customTags = ts.customTags || ['maintext','option','sum','vars','thinking','think'];
        settings.activeSecondaryApi = ts.activeSecondaryApi || '';
        settings.tavernUserName = ts.userName || '玩家';
        settings.tavernActivePresetId = ts.activePresetId || '';
        settings.tavernActiveLorebookIds = ts.activeLorebookIds || [];
      }
      const mirror = ts && {playerState:TavernCore.clone(state.player), playerStateAt:stamp,
        openWorldState:TavernCore.clone(state.openWorldState || {})};
      const runtime = {version:2, ...state, settings, openWorldState:state.openWorldState || {}};
      localStorage.setItem(runtimeKey, JSON.stringify(runtime));
      Object.assign(state.settings, settings);
      if (ts) Object.assign(ts, mirror);
    } catch (_) { return false; }

    // The v2 write has committed. Compatibility copies cannot undo it.
    try {
      localStorage.setItem('doupo_settings', JSON.stringify(state.settings));
      if (state.player) localStorage.setItem('doupo_player', JSON.stringify(state.player));
      else localStorage.removeItem?.('doupo_player');
      localStorage.setItem('doupo_phase', state.phase);
    } catch (_) {}
    if (!GameStore.isCreating() && typeof SaveManager !== 'undefined' && typeof TimeRewind !== 'undefined') {
      try { SaveManager.persistRewind(); }
      catch (_) {
        if (typeof showToast === 'function') showToast('回溯点未写入，请导出完整备份','error');
      }
    }
    return true;
  }

  function stageSettings(changes, theme) {
    const previous = new Map();
    function replace(key, value) {
      const before = localStorage.getItem(key);
      localStorage.setItem(key, value);
      previous.set(key, before);
    }
    function rollback() {
      for (const [key, value] of [...previous].reverse()) {
        if (value === null) localStorage.removeItem(key);
        else localStorage.setItem(key, value);
      }
    }
    try {
      const raw = localStorage.getItem(runtimeKey);
      const runtime = raw === null ? null : TavernCore.parseJSON(raw);
      const original = raw === null ? TavernCore.parseJSON(localStorage.getItem('doupo_settings') || '{}') : runtime?.settings;
      if (!original || typeof original !== 'object' || Array.isArray(original)) throw Error('本机设置格式异常');
      const settings = {...original, ...changes};
      if (runtime) replace(runtimeKey, JSON.stringify({...runtime, settings}));
      replace('doupo_settings', JSON.stringify(settings));
      if (theme) replace('doupo_theme', theme);
      return rollback;
    } catch (error) {
      rollback();
      throw error;
    }
  }

  function readRuntime() {
    const raw = localStorage.getItem(runtimeKey);
    if (raw) return TavernCore.parseJSON(raw);
    return {
      settings:TavernCore.parseJSON(localStorage.getItem('doupo_settings') || 'null'),
      player:TavernCore.parseJSON(localStorage.getItem('doupo_player') || 'null'),
      phase:localStorage.getItem('doupo_phase')
    };
  }

  function loadRuntime() {
    try {
      const runtime = readRuntime();
      const {settings, player} = runtime;
      const unfinishedCreation = runtime.phase === 'creation' || GameStore.unfinished(player);
      if (unfinishedCreation) {
        if (GameState.phase === 'creation' && GameStore.cancelCreation) GameStore.cancelCreation();
        else GameState.phase = 'title';
      }
      if(typeof regexScripts!=='undefined' && Array.isArray(settings?.regexScripts))regexScripts=TavernCore.clone(settings.regexScripts);
      GameState.settings = currentSettings({...GameState.settings, ...settings});
      if ((GameState.settings.discordWebhook || '').includes('/webhooks/1515659474730225695/')) GameState.settings.discordWebhook = '';
      GameState.settings.discordConnected = false; delete GameState.settings.discordAuthCode;
      if (!Array.isArray(GameState.settings.apis)) GameState.settings.apis = [];
      GameState.settings.apis.forEach(function(api) { if (api.key && !api.apiKey) api.apiKey = api.key; if (!api.key && api.apiKey) api.key = api.apiKey; });
      if (!GameState.settings.customTags) GameState.settings.customTags = ['maintext','option','sum','vars','thinking','think'];
      if (GameState.settings.activeSecondaryApi === undefined) GameState.settings.activeSecondaryApi = '';
      // Old builds persisted the unfinished form. It is deliberately ignored
      // so a reload starts from the title screen instead of reviving a draft.
      if (player && !unfinishedCreation) GameStore.apply({player});
      if (!unfinishedCreation && (runtime.version || runtime.openWorldState || runtime.gameTime || runtime.worldState)) GameStore.restoreWorld(runtime);
      if (runtime.phase && !unfinishedCreation) GameState.phase = runtime.phase;
      return !!(settings || (player && !unfinishedCreation));
    } catch (_) { return false; }
  }

  function syncSettings() {
    if (!tavernState || !tavernState.tavernSettings) return;
    var s = GameState.settings;
    if (s.pureTextMode !== undefined) tavernState.tavernSettings.pureTextMode = !!s.pureTextMode;
    if (s.customTags) tavernState.tavernSettings.customTags = s.customTags;
    if (s.activeSecondaryApi) tavernState.tavernSettings.activeSecondaryApi = s.activeSecondaryApi;
    if (s.tavernUserName) tavernState.tavernSettings.userName = s.tavernUserName;
    if (s.tavernActivePresetId) tavernState.tavernSettings.activePresetId = s.tavernActivePresetId;
    if (!Object.hasOwn(tavernState.tavernSettings,'activeLorebookIds') && Array.isArray(s.tavernActiveLorebookIds)) {
      tavernState.activeLorebookIds = s.tavernActiveLorebookIds;
      tavernState.tavernSettings.activeLorebookIds = s.tavernActiveLorebookIds;
    }
  }

  return {databaseName, currentSettings, openDatabase, readLibrary, progressRecord, persistedPlayer,
    recover, saveRuntime, stageSettings, readRuntime, loadRuntime, syncSettings};
})();
