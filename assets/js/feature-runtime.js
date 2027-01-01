/* Built-in gameplay. Register paths only. Rules and panels load on first use. */
var FeatureRuntime = (function () {
  'use strict';
  const scenes = ['world-regions','place-scenes','place-interactions'];
  const scriptPath = name => 'assets/js/' + name + '.js';
  const stylePath = name => 'assets/css/' + name + '.css';
  const shared = {
    birthplaces:{scripts:[scriptPath('world-data')]},
    scenes:{scripts:scenes.map(scriptPath)},
    summary:{scripts:[scriptPath('summary-ui')], styles:[stylePath('summary-dashboard')]},
    personnel:{scripts:['beauty-art','personnel-ui'].map(scriptPath), styles:[stylePath('personnel')]}
  };
  const definitions = [
    {id:'world', name:'大世界地图',
      contextScripts:['world-data','world-flight-frames','world-navigation','world-core','world-bridge'],
      scripts:[...scenes,'world-ui'],
      styles:['world-map','world-regions','place-scenes']},
    {id:'residence', name:'驻地与场景',
      contextScripts:['practice-core'],
      scripts:['residence-art','residence-ui','journey-notes',...scenes],
      styles:['residence','world-regions','place-scenes']},
    {id:'atlas', name:'异火与美人名录',
      scripts:['beauty-art','flame-motion','journey-notes','flame-archive','flame-trail','flame-refinement','flame-fusion','flame-ui'], styles:['flame-atlas','flame-fusion','beauty-art']},
    {id:'progression', name:'委托与规则修炼',
      scripts:['cultivation-ui','wutan-journey-ui','progression-runtime'], styles:['cultivation','wutan-journey']}
  ];
  const catalog = definitions.map(item => ({id:item.id, defaultEnabled:true,
    contextScripts:item.contextScripts?.map(scriptPath),
    scripts:item.scripts.map(scriptPath), styles:item.styles.map(stylePath)}));
  const conversation = catalog.filter(item => item.contextScripts?.length).map(item => item.id);
  const viewModules = {
    worldmap:'world', studio:'residence', flames:'atlas', beauties:'atlas',
    summary:'progression', quests:'progression'
  };
  FeatureModules.configure(catalog, shared);

  function forView(viewId) {
    return Object.hasOwn(viewModules, viewId) ? viewModules[viewId] : null;
  }
  async function ensureModule(id, scope = 'view') {
    try { return await FeatureModules.ensure(id, scope); }
    catch (error) {
      const name = definitions.find(item => item.id === id).name;
      throw Error(name + '加载失败：' + (error?.message || '资源暂时不可用') + '。请重新打开此页面重试。');
    }
  }
  async function ensureView(viewId) {
    const id = forView(viewId);
    if (viewId === 'summary' || viewId === 'personnel') {
      await FeatureModules.ensureShared(viewId);
    }
    return id ? ensureModule(id) : null;
  }
  function ensureScenes() {
    return FeatureModules.ensureShared('scenes');
  }
  function conversationReady() {
    return conversation.every(id => FeatureModules.loaded(id, 'context'));
  }
  function ensureConversation({signal} = {}) {
    const aborted = () => { const error = Error('已取消等待玩法资源'); error.name = 'AbortError'; return error; };
    if (signal?.aborted) return Promise.reject(aborted());
    const loading = Promise.all(conversation.map(id => ensureModule(id, 'context')));
    if (!signal) return loading;
    // Cancelling one turn releases its UI immediately; shared downloads can still serve another view.
    return new Promise((resolve, reject) => {
      const cancel = () => { signal.removeEventListener('abort', cancel); reject(aborted()); };
      signal.addEventListener('abort', cancel, {once:true});
      loading.then(value => { signal.removeEventListener('abort', cancel); resolve(value); },
        error => { signal.removeEventListener('abort', cancel); reject(error); });
    });
  }
  return {forView, ensureView, ensureScenes, conversationReady, ensureConversation};
})();
