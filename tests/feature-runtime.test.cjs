const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const loaderSource = fs.readFileSync(require.resolve('../assets/js/feature-modules.js'), 'utf8');
const runtimeSource = fs.readFileSync(require.resolve('../assets/js/feature-runtime.js'), 'utf8');
const copy = value => JSON.parse(JSON.stringify(value));
const switches = value => ({version:1, enabled:{world:value,residence:value,atlas:value,progression:value}});

function harness(settings = {}) {
  const inserted = [];
  const state = {settings:copy(settings), player:{realm:'斗之气三段', cultivation:{progress:75}, residence:{name:'旧居'}}, phase:'game'};
  let saveCount = 0;
  const document = {
    createElement:tagName => ({tagName, setAttribute(){}, remove(){this.removed=true;}}),
    head:{appendChild(item) {
      const path=item.src || item.href;
      assert.ok(fs.existsSync(require('node:path').join(__dirname,'..',path)),path+' must exist in the release');
      inserted.push(item);
    }}
  };
  const context = {document,__state:state,__tavern:{tavernSettings:copy(settings)},
    saveToLocalStorage() { saveCount++; return true; }};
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
  return {api:context.FeatureRuntime,loader:context.FeatureModules,state,inserted,
    saveCount:() => saveCount,paths:() => inserted.map(item => item.src || item.href),flush,finish,drain};
}

test('built-in paths register without a settings screen, storage writes, or eager downloads',async()=>{
  const h=harness();
  assert.equal(h.api.toggle,undefined);assert.equal(h.api.renderSettings,undefined);
  assert.equal(h.api.forView('tavern'),null);assert.equal(await h.api.ensureView('tavern'),null);
  assert.equal(h.api.forView('constructor'),null);
  assert.deepEqual(copy(h.loader.config()),switches(true));
  assert.deepEqual(h.paths(),[]);assert.equal(h.saveCount(),0);assert.deepEqual(h.state.settings,{});
});

for (const [view,id] of Object.entries({worldmap:'world',studio:'residence',beauties:'atlas',flames:'atlas',
  quests:'progression'})) {
  test(view+' works as the first opened panel with legacy disabled settings', async()=>{
    const h=harness({featureModules:switches(false),featureModulesUpdatedAt:99999});
    const before=copy(h.state);
    assert.equal(h.api.forView(view),id);assert.equal(h.loader.loaded(id),false);
    assert.deepEqual(h.paths(),[]);
    const opening=h.api.ensureView(view);
    await h.drain();assert.equal(await opening,id);assert.equal(h.loader.loaded(id),true);
    const paths=h.paths();assert.ok(paths.length>0);
    assert.equal(new Set(paths).size,paths.length);
    for(const other of Object.keys(switches(true).enabled))if(other!==id)assert.equal(h.loader.loaded(other),false);
    assert.equal(paths.includes('assets/js/summary-ui.js'),view==='summary');
    assert.equal(paths.includes('assets/js/world-ui.js'),view==='worldmap');
    assert.equal(paths.includes('assets/js/residence-ui.js'),view==='studio');
    assert.equal(paths.includes('assets/js/progression-runtime.js'),id==='progression');
    await h.api.ensureView(view);assert.deepEqual(h.paths(),paths);
    assert.deepEqual(h.state,before);assert.equal(h.saveCount(),0);
  });
}

test('summary opens independently of quests and the retired training panel',async()=>{
  const h=harness({featureModules:switches(false)});
  const before=copy(h.state);
  assert.equal(h.api.forView('summary'),null);
  const opening=h.api.ensureView('summary');
  await h.drain();assert.equal(await opening,null);
  assert.deepEqual(h.paths(),['assets/css/summary-dashboard.css','assets/js/summary-ui.js']);
  await h.api.ensureView('summary');
  assert.equal(h.paths().length,2);
  assert.equal(h.loader.loaded('progression'),false);
  assert.deepEqual(h.state,before);assert.equal(h.saveCount(),0);
});

test('summary and quests can open concurrently without loading training assets',async()=>{
  const h=harness();
  const opening=Promise.all(['summary','quests'].map(view=>h.api.ensureView(view)));
  await h.drain();assert.deepEqual(await opening,[null,'progression']);
  const paths=h.paths();assert.equal(paths.length,new Set(paths).size);
  for(const path of ['wutan-journey-ui','progression-runtime','summary-ui']) {
    assert.ok(paths.includes('assets/js/'+path+'.js'));
  }
  assert.equal(paths.some(path=>/cultivation/.test(path)),false);
  assert.ok(paths.indexOf('assets/js/wutan-journey-ui.js')<paths.indexOf('assets/js/progression-runtime.js'));
  assert.equal(h.saveCount(),0);
});

test('personnel shares portrait code with rankings without fetching any other gameplay first', async () => {
  const h=harness(),people=h.api.ensureView('personnel');
  await h.drain();assert.equal(await people,null);
  assert.deepEqual(h.paths(),['assets/css/personnel.css','assets/js/beauty-art.js','assets/js/personnel-ui.js']);
  const atlas=h.api.ensureView('beauties');await h.drain();await atlas;
  assert.equal(h.paths().filter(path=>path.endsWith('/beauty-art.js')).length,1);
  assert.equal(h.saveCount(),0);
});

test('failed view resource loading preserves settings/player and a second open retries', async () => {
  const h=harness();const player=copy(h.state.player),before=copy(h.state.settings);
  const opening=h.api.ensureView('flames'),rejected=assert.rejects(opening,/加载失败.*重试/);
  await h.finish('assets/css/flame-atlas.css');await h.finish('assets/css/flame-fusion.css');await h.finish('assets/css/beauty-art.css');await h.finish('assets/js/beauty-art.js');
  await h.finish('assets/js/flame-motion.js');
  await h.finish('assets/js/journey-notes.js');await h.finish('assets/js/flame-archive.js');
  await h.finish('assets/js/flame-trail.js');
  await h.finish('assets/js/flame-refinement.js');await h.finish('assets/js/flame-fusion.js');
  await h.finish('assets/js/flame-ui.js',true);await rejected;
  assert.deepEqual(copy(h.state.settings),before);assert.deepEqual(h.state.player,player);assert.equal(h.loader.isEnabled('atlas'),true);
  const retry=h.api.ensureView('beauties');await h.finish('assets/js/flame-ui.js');assert.equal(await retry,'atlas');
  assert.deepEqual(h.paths(),['assets/css/flame-atlas.css','assets/css/flame-fusion.css','assets/css/beauty-art.css','assets/js/beauty-art.js',
    'assets/js/flame-motion.js','assets/js/journey-notes.js','assets/js/flame-archive.js','assets/js/flame-trail.js','assets/js/flame-refinement.js','assets/js/flame-fusion.js','assets/js/flame-ui.js','assets/js/flame-ui.js']);
  assert.equal(h.saveCount(),0);
});

test('failed map rules retry independently of practice and other cached files',async()=>{
  const h=harness();
  const first=assert.rejects(h.api.ensureConversation(),/大世界地图加载失败.*重试/);
  await h.finish('assets/js/practice-core.js');
  await h.finish('assets/js/world-data.js');
  await h.finish('assets/js/world-flight-frames.js',true);await first;
  assert.equal(h.api.conversationReady(),false);
  assert.equal(h.loader.loaded('residence','context'),true);
  const retry=h.api.ensureConversation();await h.drain();await retry;
  assert.equal(h.api.conversationReady(),true);
  assert.equal(h.paths().length,7);assert.equal(h.paths().filter(p=>p.endsWith('world-flight-frames.js')).length,2);
  assert.equal(h.saveCount(),0);
});

test('conversation loads only rules, then map, studio and legacy scene entry share the same files', async () => {
  const h=harness();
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
  assert.equal(h.paths().some(path=>/\.(webp|png|jpg|mp4|webm)$/.test(path)),false);assert.equal(h.saveCount(),0);
  const count=h.inserted.length;await h.api.ensureConversation();assert.equal(h.inserted.length,count);
  const atlas=h.api.ensureView('flames');await h.drain();await atlas;
  assert.equal(h.paths().filter(path=>path==='assets/js/journey-notes.js').length,1,'atlas reuses residence notebook code');
});

test('a failed studio stylesheet does not block practice, and a retry reuses the rules', async () => {
  const h=harness();
  const opening=assert.rejects(h.api.ensureView('studio'), /加载失败/);
  const turn=h.api.ensureConversation();
  await h.finish('assets/css/residence.css',true);await opening;
  await h.finish('assets/js/practice-core.js');await h.drain();await turn;
  assert.equal(h.loader.loaded('residence'),false);assert.equal(h.api.conversationReady(),true);
  const retry=h.api.ensureView('studio');await h.drain();await retry;
  assert.equal(h.paths().filter(x=>x.endsWith('practice-core.js')).length,1);
  assert.equal(h.loader.loaded('residence'),true);
});

test('aborting conversation preparation releases only that consumer and keeps shared view downloads reusable', async () => {
  const h=harness();
  const controller=new AbortController(),opening=h.api.ensureView('studio');
  const turn=h.api.ensureConversation({signal:controller.signal}),rejected=assert.rejects(turn,error=>error.name==='AbortError');
  await h.flush();controller.abort();await rejected;
  assert.equal(h.loader.loaded('residence'),false);assert.equal(h.loader.isEnabled('residence'),true);
  assert.equal(h.inserted.some(item=>item.removed),false,'aborting a turn must not remove another consumer\'s resources');
  await h.drain();assert.equal(await opening,'residence');
  const count=h.inserted.length;await h.api.ensureConversation();assert.equal(h.inserted.length,count);
  const fresh=harness();
  await assert.rejects(fresh.api.ensureConversation({signal:controller.signal}),error=>error.name==='AbortError');
  assert.equal(fresh.inserted.length,0,'an already-cancelled turn must not begin loading');
});
