/* Saved, optional gameplay switches. Loading is deferred until a view is opened. */
var FeatureRuntime = (function () {
  'use strict';
  const scenes = ['world-regions','place-scenes','place-interactions'];
  const scriptPath = name => 'assets/js/' + name + '.js';
  const stylePath = name => 'assets/css/' + name + '.css';
  const shared = {
    scenes:{scripts:scenes.map(scriptPath)},
    summary:{scripts:[scriptPath('summary-ui')], styles:[stylePath('summary-dashboard')]},
    personnel:{scripts:['beauty-art','personnel-ui'].map(scriptPath), styles:[stylePath('personnel')]}
  };
  const definitions = [
    {id:'world', name:'大世界地图', description:'开启地图探索、地点互动与旅行；关闭后暂停地图联动。',
      contextScripts:['world-data','world-flight-frames','world-navigation','world-core','world-bridge'],
      scripts:[...scenes,'world-ui'],
      styles:['world-map','world-regions','place-scenes']},
    {id:'residence', name:'驻地与场景', description:'开启驻地画景、设施记录和场景互动，已有住所与设施记录会保留。',
      contextScripts:['practice-core'],
      scripts:['residence-art','residence-ui','journey-notes',...scenes],
      styles:['residence','world-regions','place-scenes']},
    {id:'atlas', name:'异火与美人名录', description:'开启异火名录、美人榜与自动档案记录；关闭后保留已有档案、人物记录和原画。',
      scripts:['beauty-art','journey-notes','flame-ui'], styles:['flame-atlas','beauty-art']},
    {id:'progression', name:'委托与规则修炼', description:'开启本地委托和规则修炼。关闭后保留修炼与委托进度，仍可查看玩家概要和目标。',
      scripts:['cultivation-ui','wutan-journey-ui','progression-runtime'], styles:['cultivation','wutan-journey']}
  ];
  const catalog = definitions.map(item => ({id:item.id, defaultEnabled:false, legacyEnabled:true,
    contextScripts:item.contextScripts?.map(scriptPath),
    scripts:item.scripts.map(scriptPath), styles:item.styles.map(stylePath)}));
  const conversation = catalog.filter(item => item.contextScripts?.length).map(item => item.id);
  const viewModules = {worldmap:'world', studio:'residence', flames:'atlas', beauties:'atlas'};
  let configured = false, initialized = false, saving = false;
  const copy = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  const definition = id => definitions.find(item => item.id === id);
  function loader() {
    if (typeof FeatureModules === 'undefined') throw Error('模块加载器尚未就绪，请刷新后重试');
    return FeatureModules;
  }
  function configure() {
    if (!configured) { loader().configure(catalog, shared); configured = true; }
  }
  function normalize(settings = {}, {legacy = false} = {}) {
    const raw = settings?.featureModules;
    if (raw != null && (raw.version !== 1 || !raw.enabled || typeof raw.enabled !== 'object' || Array.isArray(raw.enabled))) {
      throw Error('扩展玩法设置格式或版本不受支持');
    }
    const values = {};
    for (const item of definitions) {
      const value = raw && Object.hasOwn(raw.enabled, item.id) ? raw.enabled[item.id] : legacy === true;
      if (typeof value !== 'boolean') throw Error('扩展玩法开关必须是布尔值：' + item.id);
      values[item.id] = value;
    }
    return {version:1, enabled:values};
  }
  function sync(settings, options) {
    if (!settings || typeof settings !== 'object' || Array.isArray(settings)) throw Error('无法写入扩展玩法设置');
    const next = normalize(settings, options);
    const suspend = enabled('world') && !next.enabled.world;
    configure();
    loader().sync({featureModules:next});
    settings.featureModules = copy(next);
    if (suspend) suspendWorld();
    refreshNavigation();
    return copy(next);
  }
  function init(settings, options) {
    if (initialized) return loader().config();
    const result = sync(settings, options);
    initialized = true;
    return result;
  }
  function enabled(id) { return configured && !!definition(id) && loader().isEnabled(id); }
  function forView(viewId) {
    if (viewId === 'summary' || viewId === 'quests') return enabled('progression') ? 'progression' : null;
    return Object.hasOwn(viewModules, viewId) ? viewModules[viewId] : null;
  }
  async function ensureModule(id, scope = 'view') {
    if (!enabled(id)) throw Error(definition(id).name + '已关闭，可在设置 → 扩展玩法中开启');
    try { return await loader().ensure(id, scope); }
    catch (error) {
      if (!enabled(id)) throw Error(definition(id).name + '已关闭，原有进度仍已保留');
      throw Error(definition(id).name + '加载失败：' + (error?.message || '资源暂时不可用') + '。请重新打开此页面重试。');
    }
  }
  async function ensureView(viewId) {
    const id = forView(viewId);
    if (viewId === 'summary' || viewId === 'personnel') {
      configure();
      await loader().ensureShared(viewId);
    }
    return id ? ensureModule(id) : null;
  }
  function ensureScenes() {
    configure();
    return loader().ensureShared('scenes');
  }
  function conversationReady() {
    return conversation.every(id => !enabled(id) || loader().loaded(id, 'context'));
  }
  function ensureConversation({signal} = {}) {
    const aborted = () => { const error = Error('已取消等待玩法资源'); error.name = 'AbortError'; return error; };
    if (signal?.aborted) return Promise.reject(aborted());
    const loading = Promise.all(conversation.filter(enabled).map(id => ensureModule(id, 'context')));
    if (!signal) return loading;
    // Cancelling one turn releases its UI immediately; shared downloads can still serve another view.
    return new Promise((resolve, reject) => {
      const cancel = () => { signal.removeEventListener('abort', cancel); reject(aborted()); };
      signal.addEventListener('abort', cancel, {once:true});
      loading.then(value => { signal.removeEventListener('abort', cancel); resolve(value); },
        error => { signal.removeEventListener('abort', cancel); reject(error); });
    });
  }
  function readOnly() { return typeof GameTabs !== 'undefined' && typeof GameTabs.canWrite === 'function' && !GameTabs.canWrite(); }
  function blocked() {
    if (saving) return '扩展玩法设置正在保存，请稍后操作';
    if (readOnly()) return '此页面只读，请先接管游戏';
    if (typeof tavernState !== 'undefined' && (tavernState.isLoading || tavernState.isSending || tavernState.isEditingMemory || tavernState.isEditingLore)) {
      return '请先结束推演、加载或档案编辑，再切换玩法';
    }
    const modules = [
      typeof SaveManager === 'undefined' ? null : SaveManager,
      typeof WorldMapBridge === 'undefined' ? null : WorldMapBridge,
      typeof BattleBridge === 'undefined' ? null : BattleBridge,
      typeof WutanJourneyUI === 'undefined' ? null : WutanJourneyUI,
      typeof CultivationUI === 'undefined' ? null : CultivationUI,
      typeof ProgressionRuntime === 'undefined' ? null : ProgressionRuntime,
      typeof SummaryUI === 'undefined' ? null : SummaryUI,
      typeof ResidenceUI === 'undefined' ? null : ResidenceUI,
      typeof BeautyRoster === 'undefined' ? null : BeautyRoster,
      typeof PersonnelUI === 'undefined' ? null : PersonnelUI
    ];
    if (modules.some(api => api && ((typeof api.isBusy === 'function' && api.isBusy()) ||
        (typeof api.isMoving === 'function' && api.isMoving())))) return '请先结束当前行动、战斗、编辑或保存，再切换玩法';
    return '';
  }
  function refreshNavigation() {
    if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return;
    for (const button of document.querySelectorAll('#game-sidebar [data-view]')) {
      const view = button.dataset?.view || button.getAttribute?.('data-view');
      if (!Object.hasOwn(viewModules, view) && view !== 'summary' && view !== 'quests') continue;
      const hidden = Object.hasOwn(viewModules, view) && !enabled(viewModules[view]);
      button.hidden = hidden;
      if (button.style) button.style.display = hidden ? 'none' : '';
      button.setAttribute?.('aria-hidden', String(hidden));
    }
    for (const input of document.querySelectorAll('[data-feature-toggle]')) {
      input.checked = enabled(input.dataset?.featureToggle || input.getAttribute?.('data-feature-toggle'));
      input.disabled = saving || readOnly();
    }
  }
  function renderSettings(body) {
    if (!body || typeof document === 'undefined') return;
    body.innerHTML = '';
    const section = document.createElement('section');
    section.setAttribute('data-feature-settings', '');
    body.appendChild(section);
    section.innerHTML = '<div class="settings-section-title">扩展玩法</div>' +
      '<p class="wiring-help">按需开启，在进入页面或聊天需要联动时加载。关闭只暂停玩法，不删除已有进度与档案；图片和视频始终保留原始画质，不降分辨率、不转码。</p>' +
      definitions.map(item => '<div class="settings-card"><label><input type="checkbox" data-feature-toggle="' + item.id + '" ' +
        (enabled(item.id) ? 'checked' : '') + '> ' + item.name + '</label><p class="wiring-help">' + item.description + '</p></div>').join('');
    for (const input of section.querySelectorAll('[data-feature-toggle]')) {
      input.onchange = async () => {
        try {
          await toggle(input.dataset.featureToggle, input.checked);
          if (typeof showToast === 'function') showToast('扩展玩法设置已保存', 'success');
        } catch (error) {
          if (typeof showToast === 'function') showToast(error.message, 'error');
        } finally { refreshNavigation(); }
      };
    }
    refreshNavigation();
  }
  function stamp(value) { return Number.isSafeInteger(value) && value >= 0 ? Math.min(value, Number.MAX_SAFE_INTEGER - 1) : 0; }
  function restore(target, snapshot) {
    for (const key of Object.keys(target)) delete target[key];
    Object.assign(target, copy(snapshot));
  }
  function activeView() {
    if (typeof document === 'undefined' || typeof document.querySelector !== 'function') return '';
    return (document.querySelector('.game-subview.active')?.id || '').replace(/^game-view-/, '');
  }
  function suspendWorld() {
    if (typeof WorldMapUI !== 'undefined' && typeof WorldMapUI.suspend === 'function') {
      WorldMapUI.suspend(typeof document === 'undefined' ? null : document.getElementById?.('game-view-worldmap'));
    }
  }
  function afterToggle(id, value) {
    const view = activeView();
    if (!value && id === 'world') suspendWorld();
    if (!value && viewModules[view] === id && typeof switchGameView === 'function') switchGameView('tavern');
    if (id === 'progression' && !value) {
      if (view === 'summary' && typeof renderSummaryTab === 'function') renderSummaryTab(typeof summaryActiveTab === 'undefined' ? 'basic' : summaryActiveTab);
      if (view === 'quests' && typeof buildQuestsView === 'function') buildQuestsView();
    }
    if (id === 'progression' && value && (view === 'summary' || view === 'quests') && typeof switchGameView === 'function') switchGameView(view);
  }
  async function toggle(id, value) {
    if (!definition(id)) throw Error('未知扩展玩法：' + String(id));
    if (typeof value !== 'boolean') throw Error('扩展玩法开关必须是布尔值');
    const reason = blocked();
    if (reason) throw Error(reason);
    if (typeof GameState === 'undefined' || !GameState.settings || typeof saveToLocalStorage !== 'function') throw Error('游戏设置尚未就绪');
    configure();
    const settings = GameState.settings;
    const tavern = typeof tavernState === 'undefined' ? null : tavernState;
    const tavernSettings = tavern?.tavernSettings;
    const previous = copy(settings), previousTavern = copy(tavernSettings), previousConfig = loader().config();
    if (enabled(id) === value) { refreshNavigation(); return copy(previousConfig); }
    saving = true;
    try {
      settings.featureModules = loader().setEnabled(id, value);
      settings.featureModulesUpdatedAt = Math.max(Date.now(), stamp(previous.featureModulesUpdatedAt) + 1, stamp(previousTavern?.featureModulesUpdatedAt) + 1);
      if (tavernSettings) {
        tavernSettings.featureModules = copy(settings.featureModules);
        tavernSettings.featureModulesUpdatedAt = settings.featureModulesUpdatedAt;
      }
      if (saveToLocalStorage() !== true) throw Error('扩展玩法设置保存失败，已恢复原设置');
    } catch (error) {
      restore(settings, previous); GameState.settings = settings;
      if (tavernSettings) restore(tavernSettings, previousTavern);
      if (tavern) tavern.tavernSettings = tavernSettings;
      loader().sync({featureModules:previousConfig});
      throw error;
    } finally { saving = false; refreshNavigation(); }
    // Physical teardown and navigation happen only after the preference is durable.
    afterToggle(id, value);
    return loader().config();
  }
  return {init, normalize, sync, enabled, forView, ensureView, ensureScenes, conversationReady,
    ensureConversation, renderSettings, toggle, refreshNavigation, isBusy:() => saving};
})();
