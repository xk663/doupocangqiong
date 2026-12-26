/* Persistence for the current life. Manual saves, portable archives and
 * rewind compression remain the responsibility of SaveManager. */
var GameStorage = (function () {
  'use strict';
  const databaseName = 'DoupocangqiongTavern';
  const runtimeKey = 'doupo_runtime';

  function openDatabase() {
    const database = new Dexie(databaseName);
    if (typeof GameTabs !== 'undefined') GameTabs.guardDatabase(database);
    database.version(1).stores({
      lorebooks: 'id,name,createdAt',
      presets: 'id,name,createdAt',
      characterCard: 'id',
      tavernSettings: 'id',
      chats: 'id,name,characterName,createdAt,updatedAt'
    });
    return database;
  }

  async function readLibrary(database) {
    const books = await database.lorebooks.toArray();
    const presets = await database.presets.toArray();
    const card = await database.characterCard.get('active');
    const settings = await database.tavernSettings.get('main');
    const chats = await database.chats.orderBy('updatedAt').reverse().toArray();
    return {books, presets, card, settings, chats};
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
    return {...settings, id:'main', activeChatId, playerState:TavernCore.clone(state.player),
      playerStateAt:stamp, openWorldState:TavernCore.clone(openWorldState),
      runtimeState:TavernCore.clone(runtime), runtimeStateAt:stamp};
  }

  function persistedPlayer(runtime, main) {
    return main?.playerState && time(main.playerStateAt) > time(runtime?.settings?.playerSavedAt)
      ? main.playerState : runtime?.player;
  }

  function recover(main) {
    const local = GameStore.read();
    if (main?.runtimeState && time(main.runtimeStateAt) > time(local.settings.playerSavedAt)) {
      GameStore.restoreWorld(main.runtimeState);
    }
    if (persistedPlayer(local, main) !== local.player) {
      GameStore.apply({player:TavernCore.clone(main.playerState)});
      if (main.openWorldState) GameStore.apply({openWorldState:TavernCore.clone(main.openWorldState)});
    }
  }

  function saveRuntime() {
    if (!GameStore.canWrite()) return false;
    const state = GameStore.read();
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
      localStorage.setItem('doupo_player', JSON.stringify(state.player));
      localStorage.setItem('doupo_phase', state.phase);
    } catch (_) {}
    if (typeof SaveManager !== 'undefined' && typeof TimeRewind !== 'undefined') {
      try { SaveManager.persistRewind(); }
      catch (_) {
        if (typeof showToast === 'function') showToast('回溯点未写入，请导出完整备份','error');
      }
    }
    return true;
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
      if(typeof regexScripts!=='undefined' && Array.isArray(settings?.regexScripts))regexScripts=TavernCore.clone(settings.regexScripts);
      if (settings) GameState.settings = Object.assign({},GameState.settings,settings);
      if ((GameState.settings.discordWebhook || '').includes('/webhooks/1515659474730225695/')) GameState.settings.discordWebhook = '';
      GameState.settings.discordConnected = false; delete GameState.settings.discordAuthCode;
      if (!Array.isArray(GameState.settings.apis)) GameState.settings.apis = [];
      GameState.settings.apis.forEach(function(api) { if (api.key && !api.apiKey) api.apiKey = api.key; if (!api.key && api.apiKey) api.key = api.apiKey; });
      if (!GameState.settings.customTags) GameState.settings.customTags = ['maintext','option','sum','vars','thinking','think'];
      if (GameState.settings.activeSecondaryApi === undefined) GameState.settings.activeSecondaryApi = '';
      if (player) GameStore.apply({player});
      if (runtime.version || runtime.openWorldState || runtime.gameTime || runtime.worldState) GameStore.restoreWorld(runtime);
      if (runtime.phase) GameState.phase = runtime.phase;
      return !!(player || settings);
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

  return {databaseName, openDatabase, readLibrary, progressRecord, persistedPlayer,
    recover, saveRuntime, readRuntime, loadRuntime, syncSettings};
})();
