const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const loaderSource = fs.readFileSync(require.resolve('../assets/js/feature-modules.js'), 'utf8');
const runtimeSource = fs.readFileSync(require.resolve('../assets/js/feature-runtime.js'), 'utf8');
const copy = value => JSON.parse(JSON.stringify(value));
const switches = value => ({version:1, enabled:{world:value,residence:value,atlas:value,progression:value}});

function harness(settings = {}, options = {}) {
  const inserted = [], navigated = [], suspended = [], toasts = [], bodies = [];
  const state = {settings:copy(settings), player:{realm:'斗之气三段', cultivation:{progress:75}, residence:{name:'旧居'}}, phase:'game'};
  const tavern = {tavernSettings:{theme:'night'}, isLoading:false, isSending:false};
  let saveCount = 0, active = options.active || 'tavern', saveImpl = () => true, summaryRenders = 0, questRenders = 0;
  const element = tagName => {
    const item = {tagName,attributes:{},dataset:{},style:{},children:[],inputs:[],
      setAttribute(name,value) { this.attributes[name] = value; if(name.startsWith('data-'))this.dataset[name.slice(5).replace(/-([a-z])/g,(_,c)=>c.toUpperCase())] = value; },
      getAttribute(name) { return this.attributes[name]; },
      appendChild(child) { this.children.push(child); return child; },
      remove() { this.removed = true; },
      querySelector(selector) { return selector === '[data-feature-settings]' ? this.children.find(child => Object.hasOwn(child.attributes,'data-feature-settings')) || null : null; },
      querySelectorAll(selector) { return selector === '[data-feature-toggle]' ? this.inputs : []; }
    };
    Object.defineProperty(item,'innerHTML',{get() { return this.html || ''; },set(value) {
      this.html = value; this.children = []; this.inputs = [...value.matchAll(/<input[^>]*data-feature-toggle="([a-z]+)"([^>]*)>/g)].map(match => {
        const input = element('input'); input.setAttribute('data-feature-toggle', match[1]); input.checked = /\bchecked\b/.test(match[2]); return input;
      });
    }});
    return item;
  };
  const nav = ['tavern','worldmap','studio','flames','beauties','summary','quests','personnel'].map(view => {
    const button = element('button'); button.setAttribute('data-view',view); return button;
  });
  const views = Object.fromEntries(nav.map(button => [button.dataset.view,{id:'game-view-'+button.dataset.view}]));
  const document = {
    createElement:element,
    head:{appendChild(item) {
      const path=item.src || item.href;
      assert.ok(fs.existsSync(require('node:path').join(__dirname,'..',path)),path+' must exist in the release');
      inserted.push(item);
    }},
    querySelector(selector) { return selector === '.game-subview.active' ? views[active] : null; },
    getElementById(id) { return views[id.replace(/^game-view-/,'')]; },
    querySelectorAll(selector) {
      if(selector === '#game-sidebar [data-view]') return nav;
      if(selector === '[data-feature-toggle]') return bodies.flatMap(body => body.children.flatMap(child => child.inputs));
      return [];
    }
  };
  const context = {document,__state:state,__tavern:tavern,Date,
    saveToLocalStorage() { saveCount++; return saveImpl(); },
    switchGameView(view) { navigated.push(view); active = view; },
    WorldMapUI:{suspend(host) { suspended.push(host); }},
    renderSummaryTab() { summaryRenders++; }, buildQuestsView() { questRenders++; },
    showToast(message,kind) { toasts.push({message,kind}); }};
  vm.createContext(context);
  // Match the application: the state is lexical, not a globalThis property.
  vm.runInContext('const GameState=__state;const tavernState=__tavern;',context);
  vm.runInContext(loaderSource,context);
  vm.runInContext(runtimeSource,context);
  const flush = () => new Promise(resolve => setImmediate(resolve));
  const pending = () => inserted.find(item => typeof item.onload === 'function');
  async function finish(path,error = false) {
    await flush();
    const item = inserted.find(item => (item.src || item.href) === path && typeof item.onload === 'function');
    assert.ok(item, 'pending resource ' + path);
    item[error ? 'onerror' : 'onload'](); await flush();
  }
  async function drain() {
    for(let index=0;index<60;index++) { await flush(); const item = pending(); if(!item)return;item.onload(); }
    assert.fail('unexpected resource loop');
  }
  return {api:context.FeatureRuntime,loader:context.FeatureModules,context,state,tavern,document,inserted,nav,navigated,suspended,toasts,
    saveCount:() => saveCount, saveWith(fn) { saveImpl = fn; }, setActive(view) { active = view; },
    renders:() => ({summary:summaryRenders,quests:questRenders}), paths:() => inserted.map(item => item.src || item.href),
    body() { const body=element('div');bodies.push(body);return body; },flush,finish,drain};
}

test('pure normalization uses new/legacy defaults and does not configure the loader', () => {
  const h = harness(), original = {featureModules:{version:1,enabled:{world:false,atlas:true}},keep:{value:'original'}};
  Object.freeze(original.featureModules.enabled);Object.freeze(original.featureModules);Object.freeze(original);
  assert.deepEqual(copy(h.api.normalize({})),switches(false));
  assert.deepEqual(copy(h.api.normalize({}, {legacy:true})),switches(true));
  assert.deepEqual(copy(h.api.normalize(original,{legacy:true})),{version:1,enabled:{world:false,residence:true,atlas:true,progression:true}});
  assert.deepEqual(copy(h.loader.config()),{version:1,enabled:{}});
  assert.equal(original.keep.value,'original');assert.equal(h.saveCount(),0);assert.equal(h.inserted.length,0);
  assert.throws(() => h.api.normalize({featureModules:{version:2,enabled:{}}}), /版本/);
  assert.throws(() => h.api.normalize({featureModules:{version:1,enabled:{world:1}}}), /布尔值/);
});

test('init runs once, sync can configure first and neither persists or loads assets', () => {
  const h = harness();
  h.api.sync(h.state.settings,{legacy:true});
  assert.deepEqual(copy(h.state.settings.featureModules),switches(true));
  h.api.init(h.state.settings,{legacy:true});
  const ignored = {};h.api.init(ignored,{legacy:false});assert.deepEqual(ignored,{});
  h.api.sync(h.state.settings = {featureModules:switches(false),featureModulesUpdatedAt:42});
  assert.deepEqual(copy(h.loader.config()),switches(false));assert.equal(h.state.settings.featureModulesUpdatedAt,42);
  assert.equal(h.saveCount(),0);assert.equal(h.inserted.length,0);assert.equal(h.suspended.length,1);
  assert.equal(h.nav.find(button => button.dataset.view === 'worldmap').hidden,true);
  assert.equal(h.nav.find(button => button.dataset.view === 'summary').hidden,false);
  const before = copy(h.loader.config());
  assert.throws(() => h.api.sync({featureModules:{version:1,enabled:{world:'yes'}}}),/布尔值/);
  assert.deepEqual(copy(h.loader.config()),before);
});

test('core summary and quests remain available when progression is disabled', async () => {
  const h = harness();h.api.init(h.state.settings);
  for(const view of ['quests','tavern']) {assert.equal(h.api.forView(view),null);assert.equal(await h.api.ensureView(view),null);}
  assert.equal(h.api.forView('worldmap'),'world');assert.equal(h.api.forView('studio'),'residence');
  assert.equal(h.api.forView('beauties'),'atlas');assert.equal(h.api.forView('flames'),'atlas');
  await assert.rejects(h.api.ensureView('worldmap'),/已关闭/);assert.equal(h.inserted.length,0);
  await h.api.toggle('progression',true);assert.equal(h.api.forView('summary'),'progression');assert.equal(h.api.forView('quests'),'progression');
  assert.equal(h.inserted.length,0,'saving an enabled switch does not download code');
  const opening=h.api.ensureView('summary');await h.drain();assert.equal(await opening,'progression');
  assert.ok(h.paths().includes('assets/js/progression-runtime.js'));
});

test('shared panels work without optional features and do not add settings', async () => {
  const h=harness();h.api.init(h.state.settings);
  for (const view of ['summary','personnel']) {
    assert.equal(h.api.forView(view),null);
    const opening=h.api.ensureView(view);
    await h.drain();assert.equal(await opening,null);
  }
  assert.deepEqual(h.paths(),['assets/css/summary-dashboard.css','assets/js/summary-ui.js',
    'assets/css/personnel.css','assets/js/beauty-art.js','assets/js/personnel-ui.js']);
  assert.deepEqual(copy(h.loader.config()),switches(false));
  assert.equal(h.saveCount(),0);
});

test('toggle mirrors monotonic timestamps, retains player data and never eagerly downloads', async () => {
  const h=harness({featureModulesUpdatedAt:Date.now()+1000000});h.tavern.tavernSettings.featureModulesUpdatedAt=Date.now()+2000000;
  h.api.init(h.state.settings);const player=copy(h.state.player),previousStamp=h.tavern.tavernSettings.featureModulesUpdatedAt;
  await h.api.toggle('world',true);
  assert.equal(h.api.enabled('world'),true);assert.equal(h.state.settings.featureModulesUpdatedAt,previousStamp+1);
  assert.deepEqual(copy(h.tavern.tavernSettings.featureModules),copy(h.state.settings.featureModules));
  assert.equal(h.tavern.tavernSettings.featureModulesUpdatedAt,h.state.settings.featureModulesUpdatedAt);
  assert.deepEqual(h.state.player,player);assert.equal(h.saveCount(),1);assert.equal(h.inserted.length,0);
  assert.equal(h.nav.find(button=>button.dataset.view==='worldmap').hidden,false);
  await h.api.toggle('world',true);assert.equal(h.saveCount(),1,'unchanged switches do not rewrite storage');
});

test('readonly and every transaction/edit guard reject before changing configuration', async () => {
  const flags=['isLoading','isSending','isEditingMemory','isEditingLore'];
  for(const flag of flags) {const h=harness();h.api.init(h.state.settings);h.tavern[flag]=true;await assert.rejects(h.api.toggle('world',true),/请先结束/);assert.equal(h.saveCount(),0);assert.equal(h.api.enabled('world'),false);}
  for(const name of ['SaveManager','WorldMapBridge','BattleBridge','WutanJourneyUI','CultivationUI','ProgressionRuntime','SummaryUI','ResidenceUI','BeautyRoster','PersonnelUI']) {
    const h=harness();h.api.init(h.state.settings);h.context[name]={isBusy:()=>true};await assert.rejects(h.api.toggle('world',true),/当前行动/);assert.equal(h.saveCount(),0);
  }
  const h=harness();h.api.init(h.state.settings);h.context.GameTabs={canWrite:()=>false};
  await assert.rejects(h.api.toggle('atlas',true),/只读/);assert.equal(h.saveCount(),0);
  h.context.GameTabs.canWrite=()=>true;h.context.WorldMapBridge={isMoving:()=>true};
  await assert.rejects(h.api.toggle('world',true),/当前行动/);
});

test('false or throwing saves restore both complete settings objects and loader state without teardown', async () => {
  for(const throws of [false,true]) {
    const h=harness({featureModules:switches(true),featureModulesUpdatedAt:7,keep:{value:'before'}},{active:'worldmap'});h.api.init(h.state.settings);
    h.tavern.tavernSettings.featureModules=switches(true);h.tavern.tavernSettings.featureModulesUpdatedAt=8;
    const before=copy(h.state.settings),beforeTavern=copy(h.tavern.tavernSettings),settingsRef=h.state.settings,tavernRef=h.tavern.tavernSettings;
    h.saveWith(()=>{assert.equal(h.api.isBusy(),true);h.state.settings.keep.value='mutated';h.state.settings.extra=true;h.tavern.tavernSettings.theme='changed';if(throws)throw Error('quota');return false;});
    await assert.rejects(h.api.toggle('world',false),throws?/quota/:/保存失败/);
    assert.equal(h.state.settings,settingsRef);assert.equal(h.tavern.tavernSettings,tavernRef);
    assert.deepEqual(copy(h.state.settings),before);assert.deepEqual(copy(h.tavern.tavernSettings),beforeTavern);assert.deepEqual(copy(h.loader.config()),switches(true));
    assert.equal(h.api.isBusy(),false);assert.equal(h.suspended.length,0);assert.deepEqual(h.navigated,[]);
    assert.equal(h.nav.find(button=>button.dataset.view==='worldmap').hidden,false);
  }
});

test('closing the current optional page returns to chat only after save and suspends world rendering', async () => {
  const h=harness({}, {active:'worldmap'});h.api.init(h.state.settings,{legacy:true});
  h.saveWith(()=>{assert.equal(h.suspended.length,0);assert.equal(h.navigated.length,0);return true;});
  await h.api.toggle('world',false);assert.deepEqual(h.navigated,['tavern']);assert.equal(h.suspended[0].id,'game-view-worldmap');
  for(const [view,id] of [['studio','residence'],['flames','atlas']]) {h.setActive(view);h.saveWith(()=>true);await h.api.toggle(id,false);assert.equal(h.navigated.at(-1),'tavern');}
  for(const view of ['summary','quests']) assert.equal(h.nav.find(button=>button.dataset.view===view).hidden,false);
});

test('progression closes local controls while keeping the active core page, and reopens that active page through navigation', async () => {
  const h=harness({}, {active:'summary'});h.api.init(h.state.settings,{legacy:true});
  await h.api.toggle('progression',false);assert.deepEqual(h.renders(),{summary:1,quests:0});assert.deepEqual(h.navigated,[]);
  await h.api.toggle('progression',true);assert.deepEqual(h.navigated,['summary']);
  h.setActive('quests');await h.api.toggle('progression',false);assert.deepEqual(h.renders(),{summary:1,quests:1});
});

test('failed view resource loading preserves settings/player and a second open retries', async () => {
  const h=harness();h.api.init(h.state.settings);await h.api.toggle('atlas',true);const player=copy(h.state.player),before=copy(h.state.settings);
  const opening=h.api.ensureView('flames'),rejected=assert.rejects(opening,/加载失败.*重试/);
  await h.finish('assets/css/flame-atlas.css');await h.finish('assets/css/beauty-art.css');await h.finish('assets/js/beauty-art.js');
  await h.finish('assets/js/journey-notes.js');await h.finish('assets/js/flame-ui.js',true);await rejected;
  assert.deepEqual(copy(h.state.settings),before);assert.deepEqual(h.state.player,player);assert.equal(h.api.enabled('atlas'),true);
  const retry=h.api.ensureView('beauties');await h.finish('assets/js/flame-ui.js');assert.equal(await retry,'atlas');
  assert.deepEqual(h.paths(),['assets/css/flame-atlas.css','assets/css/beauty-art.css','assets/js/beauty-art.js',
    'assets/js/journey-notes.js','assets/js/flame-ui.js','assets/js/flame-ui.js']);
  assert.equal(h.saveCount(),1);
});

test('closing while a page loads cancels the consumer without clearing data or fetching later scripts', async () => {
  const h=harness();h.api.init(h.state.settings);await h.api.toggle('atlas',true);
  const opening=h.api.ensureView('flames'),rejected=assert.rejects(opening,/已关闭/);
  await h.flush();await h.api.toggle('atlas',false);await rejected;await h.finish('assets/css/flame-atlas.css');
  assert.deepEqual(h.paths(),['assets/css/flame-atlas.css']);assert.equal(h.api.enabled('atlas'),false);assert.equal(h.state.player.realm,'斗之气三段');
});

test('conversation loads only rules, then map, studio and legacy scene entry share the same files', async () => {
  const h=harness();h.api.init(h.state.settings);assert.deepEqual(copy(await h.api.ensureConversation()),[]);
  assert.equal(h.api.conversationReady(),true);
  await h.api.toggle('world',true);await h.api.toggle('residence',true);
  assert.equal(h.api.conversationReady(),false);
  const ready=h.api.ensureConversation();await h.drain();assert.deepEqual(copy(await ready),['world','residence']);
  assert.deepEqual(h.paths().filter(path=>!path.endsWith('practice-core.js')),['world-data','world-flight-frames',
    'world-navigation','world-core','world-bridge'].map(name=>'assets/js/'+name+'.js'));
  assert.ok(h.paths().includes('assets/js/practice-core.js'));
  assert.equal(h.api.conversationReady(),true);
  for (const id of ['world','residence']) assert.equal(h.loader.loaded(id),false);
  const opening=Promise.all([h.api.ensureView('worldmap'),h.api.ensureView('studio'),h.api.ensureScenes()]);
  await h.drain();await opening;
  assert.equal(new Set(h.paths()).size,h.paths().length);
  for(const path of ['assets/js/world-regions.js','assets/js/place-scenes.js','assets/js/place-interactions.js','assets/css/place-scenes.css']) {
    assert.equal(h.paths().filter(item=>item===path).length,1,path+' must be shared');
  }
  assert.ok(h.paths().indexOf('assets/js/place-interactions.js')<h.paths().indexOf('assets/js/world-ui.js'));
  assert.ok(h.paths().includes('assets/js/journey-notes.js'));assert.equal(h.paths().some(path=>/beauty-art|flame-ui|progression-runtime/.test(path)),false);
  assert.equal(h.paths().some(path=>/\.(webp|png|jpg|mp4|webm)$/.test(path)),false);assert.equal(h.navigated.length,0);
  const count=h.inserted.length;await h.api.ensureConversation();assert.equal(h.inserted.length,count);
  await h.api.toggle('atlas',true);const atlas=h.api.ensureView('flames');await h.drain();await atlas;
  assert.equal(h.paths().filter(path=>path==='assets/js/journey-notes.js').length,1,'atlas reuses residence notebook code');
});

test('a failed studio stylesheet does not block practice, and a retry reuses the rules', async () => {
  const h=harness();h.api.init(h.state.settings);await h.api.toggle('residence',true);
  const opening=assert.rejects(h.api.ensureView('studio'), /加载失败/);
  const turn=h.api.ensureConversation();
  await h.finish('assets/css/residence.css',true);await opening;
  await h.finish('assets/js/practice-core.js');await turn;
  assert.equal(h.loader.loaded('residence'),false);assert.equal(h.api.conversationReady(),true);
  const retry=h.api.ensureView('studio');await h.drain();await retry;
  assert.equal(h.paths().filter(x=>x.endsWith('practice-core.js')).length,1);
  assert.equal(h.loader.loaded('residence'),true);
});

test('aborting conversation preparation releases only that consumer and keeps shared view downloads reusable', async () => {
  const h=harness();h.api.init(h.state.settings);await h.api.toggle('residence',true);
  const controller=new AbortController(),opening=h.api.ensureView('studio');
  const turn=h.api.ensureConversation({signal:controller.signal}),rejected=assert.rejects(turn,error=>error.name==='AbortError');
  await h.flush();controller.abort();await rejected;
  assert.equal(h.loader.loaded('residence'),false);assert.equal(h.api.enabled('residence'),true);
  assert.equal(h.inserted.some(item=>item.removed),false,'aborting a turn must not remove another consumer\'s resources');
  await h.drain();assert.equal(await opening,'residence');
  const count=h.inserted.length;await h.api.ensureConversation();assert.equal(h.inserted.length,count);
  const fresh=harness();fresh.api.init(fresh.state.settings,{legacy:true});
  await assert.rejects(fresh.api.ensureConversation({signal:controller.signal}),error=>error.name==='AbortError');
  assert.equal(fresh.inserted.length,0,'an already-cancelled turn must not begin loading');
});

test('settings tab replaces old contents, contains four accessible switches and refreshes after failed saving', async () => {
  const h=harness();h.api.init(h.state.settings);const body=h.body();body.innerHTML='<div>old api controls</div>';
  h.api.renderSettings(body);assert.equal(body.children.length,1);let section=body.children[0];
  assert.match(section.innerHTML,/原始画质/);assert.match(section.innerHTML,/不删除已有进度/);assert.equal(section.inputs.length,4);
  assert.equal(body.innerHTML.includes('old api controls'),false);
  h.api.renderSettings(body);assert.equal(body.children.length,1);section=body.children[0];
  const input=section.inputs.find(item=>item.dataset.featureToggle==='world');input.checked=true;await input.onchange();
  assert.equal(h.api.enabled('world'),true);assert.equal(input.checked,true);assert.equal(h.inserted.length,0);
  h.saveWith(()=>false);input.checked=false;await input.onchange();assert.equal(input.checked,true);assert.match(h.toasts.at(-1).message,/保存失败/);
  h.context.GameTabs={canWrite:()=>false};h.api.refreshNavigation();assert.equal(input.disabled,true);
});
