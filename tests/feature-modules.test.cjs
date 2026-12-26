const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require.resolve('../assets/js/feature-modules.js'), 'utf8');
const copy = value => JSON.parse(JSON.stringify(value));

function harness(catalog) {
  const inserted = [], active = [], storage = new Map([['player', '{"realm":"斗师"}']]);
  const document = {
    createElement(tagName) {
      return { tagName, attributes: {}, setAttribute(name, value) { this.attributes[name] = value; },
        remove() { const index = active.indexOf(this); if (index >= 0) active.splice(index, 1); } };
    },
    head: { appendChild(element) { inserted.push(element); active.push(element); } }
  };
  const context = { document, localStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) } };
  vm.runInNewContext(source, context);
  const api = context.FeatureModules;
  api.configure(catalog);
  const flush = () => new Promise(resolve => setImmediate(resolve));
  const finish = async (path, error = false) => {
    await flush();
    const element = active.find(item => (item.src || item.href) === path && typeof item.onload === 'function');
    assert.ok(element, 'expected pending resource ' + path);
    element[error ? 'onerror' : 'onload']();
    await flush();
  };
  return { api, inserted, active, storage, document, flush, finish,
    paths: () => inserted.map(element => element.src || element.href) };
}

test('configuration is inert, old settings use legacy defaults, and explicit saved switches win', () => {
  const catalog = [{ id: 'world', defaultEnabled: false, legacyEnabled: true, scripts: ['assets/js/world-ui.js'] },
    { id: 'battle', defaultEnabled: false, legacyEnabled: false }];
  const h = harness(catalog), settings = { featureModules: { version: 1, enabled: { world: false, battle: true } }, keep: 'original' };
  assert.deepEqual(copy(h.api.config()), { version: 1, enabled: { world: false, battle: false } });
  assert.deepEqual(copy(h.api.sync({}, { legacy: true })).enabled, { world: true, battle: false });
  assert.deepEqual(copy(h.api.sync(settings, { legacy: true })).enabled, { world: false, battle: true });
  assert.equal(settings.keep, 'original');
  assert.equal(h.inserted.length, 0);
  assert.equal(h.api.loaded('world'), false);
  const exported = h.api.config(); exported.enabled.battle = false;
  assert.equal(h.api.isEnabled('battle'), true, 'returned config must not alias internal state');
  assert.equal(h.storage.get('player'), '{"realm":"斗师"}');
});

test('concurrent opens share a single promise and load styles before ordered scripts', async () => {
  const h = harness([{ id: 'world', defaultEnabled: true,
    styles: ['assets/css/world.css'], scripts: ['assets/js/world-core.js', 'assets/js/world-ui.js'] }]);
  const first = h.api.ensure('world'), second = h.api.ensure('world');
  assert.equal(first, second);
  await h.flush(); assert.deepEqual(h.paths(), ['assets/css/world.css']);
  await h.finish('assets/css/world.css'); assert.deepEqual(h.paths(), ['assets/css/world.css', 'assets/js/world-core.js']);
  assert.equal(h.active[1].async, false);
  await h.finish('assets/js/world-core.js');
  assert.deepEqual(h.paths(), ['assets/css/world.css', 'assets/js/world-core.js', 'assets/js/world-ui.js']);
  await h.finish('assets/js/world-ui.js');
  assert.equal(await first, 'world'); assert.equal(await second, 'world');
  assert.equal(h.api.loaded('world'), true);
  await h.api.ensure('world'); assert.equal(h.inserted.length, 3);
});

test('dependencies finish before dependent scripts and sibling modules share resources', async () => {
  const h = harness([
    { id: 'rules', defaultEnabled: true, scripts: ['assets/js/shared.js'] },
    { id: 'battle', deps: ['rules'], defaultEnabled: true, scripts: ['assets/js/battle.js'] },
    { id: 'journey', defaultEnabled: true, scripts: ['assets/js/shared.js', 'assets/js/journey.js'] }
  ]);
  const battle = h.api.ensure('battle'), journey = h.api.ensure('journey');
  await h.flush(); assert.deepEqual(h.paths(), ['assets/js/shared.js']);
  assert.equal(h.api.loaded('rules'), false);
  await h.finish('assets/js/shared.js');
  assert.equal(h.api.loaded('rules'), true);
  assert.deepEqual(new Set(h.paths()), new Set(['assets/js/shared.js', 'assets/js/battle.js', 'assets/js/journey.js']));
  await h.finish('assets/js/battle.js'); await h.finish('assets/js/journey.js');
  await Promise.all([battle, journey]);
  assert.equal(h.paths().filter(path => path === 'assets/js/shared.js').length, 1);
});

test('network failure rejects all callers, removes the failed resource, and retries only what failed', async () => {
  const h = harness([{ id: 'world', defaultEnabled: true, scripts: ['assets/js/core.js', 'assets/js/view.js'] }]);
  const first = h.api.ensure('world'), rejected = assert.rejects(first, /加载失败.*view\.js/);
  await h.finish('assets/js/core.js'); await h.finish('assets/js/view.js', true); await rejected;
  assert.equal(h.api.loaded('world'), false);
  assert.equal(h.active.length, 1);
  const retry = h.api.ensure('world');
  await h.finish('assets/js/view.js'); await retry;
  assert.deepEqual(h.paths(), ['assets/js/core.js', 'assets/js/view.js', 'assets/js/view.js']);
  assert.equal(h.api.loaded('world'), true);
});

test('a disabled module refuses loading even after its resources are physically ready', async () => {
  const h = harness([{ id: 'world', scripts: ['assets/js/world.js'] }]);
  await assert.rejects(h.api.ensure('world'), /已关闭/);
  assert.equal(h.inserted.length, 0);
  const old = h.api.config(); h.api.setEnabled('world', true);
  const opening = h.api.ensure('world'); await h.finish('assets/js/world.js'); await opening;
  h.api.sync({ featureModules: old });
  assert.equal(h.api.loaded('world'), true);
  await assert.rejects(h.api.ensure('world'), /已关闭/);
  h.api.setEnabled('world', true); await h.api.ensure('world');
  assert.equal(h.inserted.length, 1);
  assert.equal(h.storage.get('player'), '{"realm":"斗师"}');
});

test('closing during loading immediately rejects the open, does not enable itself, and skips subsequent scripts', async () => {
  const h = harness([{ id: 'world', defaultEnabled: true, scripts: ['assets/js/core.js', 'assets/js/view.js'] }]);
  const opening = h.api.ensure('world'), rejected = assert.rejects(opening, /已关闭/);
  await h.flush(); h.api.setEnabled('world', false); await rejected;
  assert.equal(h.api.isEnabled('world'), false);
  await h.finish('assets/js/core.js');
  assert.deepEqual(h.paths(), ['assets/js/core.js']);
  assert.equal(h.api.loaded('world'), false);
  h.api.setEnabled('world', true);
  const retry = h.api.ensure('world'); await h.finish('assets/js/view.js'); await retry;
  assert.deepEqual(h.paths(), ['assets/js/core.js', 'assets/js/view.js']);
});

test('closing then reopening a pending final resource never revives the cancelled consumer', async () => {
  const h = harness([{ id: 'world', defaultEnabled: true, scripts: ['assets/js/world.js'] }]);
  const obsolete = h.api.ensure('world'), rejected = assert.rejects(obsolete, /已关闭/);
  await h.flush(); h.api.setEnabled('world', false); h.api.setEnabled('world', true);
  const fresh = h.api.ensure('world'); assert.notEqual(fresh, obsolete);
  await rejected; await h.finish('assets/js/world.js'); await fresh;
  assert.equal(h.api.loaded('world'), true);
  assert.equal(h.api.isEnabled('world'), true);
  assert.equal(h.inserted.length, 1);
});

test('closing a dependency cancels its parent without silently enabling that dependency', async () => {
  const h = harness([{ id: 'rules', defaultEnabled: true, scripts: ['assets/js/rules.js'] },
    { id: 'battle', defaultEnabled: true, deps: ['rules'], scripts: ['assets/js/battle.js'] }]);
  const opening = h.api.ensure('battle'), rejected = assert.rejects(opening, /已关闭.*rules/);
  await h.flush(); h.api.setEnabled('rules', false); await rejected;
  await h.finish('assets/js/rules.js');
  assert.equal(h.api.loaded('rules'), true);
  assert.equal(h.api.loaded('battle'), false);
  await assert.rejects(h.api.ensure('battle'), /已关闭.*rules/);
  assert.equal(h.api.isEnabled('rules'), false);
  assert.deepEqual(h.paths(), ['assets/js/rules.js']);
});

test('catalog validation rejects remote, traversing, executable and cyclic input before loading', () => {
  const h = harness([{ id: 'stable', defaultEnabled: true }]), original = copy(h.api.config());
  for (const path of ['https://example.invalid/a.js', '//example.invalid/a.js', 'javascript:alert(1)', '/assets/a.js',
    'assets/../secret.js', 'assets/js/%2e%2e/a.js', 'assets\\js\\a.js', 'assets/js/a.js?key=x', 'assets/js/a.js#fragment', 'assets/js/a.html']) {
    assert.throws(() => h.api.configure([{ id: 'bad', scripts: [path] }]), /本地/);
  }
  assert.throws(() => h.api.configure([{ id: 'a', deps: ['b'] }]), /缺少依赖/);
  assert.throws(() => h.api.configure([{ id: 'a', deps: ['b'] }, { id: 'b', deps: ['a'] }]), /循环/);
  assert.throws(() => h.api.configure([{ id: 'a' }, { id: 'a' }]), /重复/);
  assert.deepEqual(copy(h.api.config()), original);
  assert.equal(h.inserted.length, 0);
});

test('invalid settings are atomic and a started catalog cannot be replaced', async () => {
  const catalog = [{ id: 'a', defaultEnabled: true }, { id: 'b', defaultEnabled: true }];
  const h = harness(catalog), before = copy(h.api.config());
  assert.throws(() => h.api.sync({ featureModules: { version: 1, enabled: { a: false, b: 'yes' } } }), /布尔值/);
  assert.deepEqual(copy(h.api.config()), before);
  assert.throws(() => h.api.sync({ featureModules: { version: 2, enabled: {} } }), /版本/);
  assert.throws(() => h.api.setEnabled('a', 1), /布尔值/);
  await assert.rejects(h.api.ensure('missing'), /未知模块/);
  await h.api.ensure('a');
  assert.doesNotThrow(() => h.api.configure(catalog));
  assert.throws(() => h.api.configure([{ id: 'different' }]), /不能.*替换目录/);
});

test('context and view requests share running rules, but the context never waits for the panel', async () => {
  const h=harness([{id:'map',defaultEnabled:true,contextScripts:['assets/js/data.js','assets/js/core.js'],
    scripts:['assets/js/map.js']}]);
  const view=h.api.ensure('map'), context=h.api.ensure('map','context');
  assert.equal(h.api.ensure('map','context'),context);
  assert.notEqual(view,context);
  await h.finish('assets/js/data.js');await h.finish('assets/js/core.js');
  assert.equal(await context,'map');
  assert.equal(h.api.loaded('map','context'),true);
  assert.equal(h.api.loaded('map'),false);
  await h.finish('assets/js/map.js');await view;
  assert.deepEqual(h.paths(),['assets/js/data.js','assets/js/core.js','assets/js/map.js']);
  assert.equal(h.api.loaded('map'),true);
});

test('turn rules and shared views use the same validation and reject unregistered requests', async () => {
  const h=harness([{id:'safe'}]);
  assert.throws(()=>h.api.configure([{id:'a',contextScripts:['https://example.invalid/a.js']}]), /本地/);
  assert.throws(()=>h.api.configure([],{scenes:{scripts:['assets/../a.js']}}), /本地/);
  await assert.rejects(h.api.ensureShared('unknown'), /未知共享资源/);
  await assert.rejects(h.api.ensure('safe','unknown'), /加载范围/);
  assert.deepEqual(h.paths(),[]);
});

test('close cancels both consumers and retrying a failed context reuses completed scripts', async () => {
  const h=harness([{id:'a',defaultEnabled:true,contextScripts:['assets/js/data.js','assets/js/core.js'],
    scripts:['assets/js/view.js']}]);
  const gone=Promise.all(['context','view'].map(scope=>assert.rejects(h.api.ensure('a',scope),/已关闭/)));
  await h.flush();h.api.setEnabled('a',false);await gone;
  await h.finish('assets/js/data.js');
  assert.deepEqual(h.paths(),['assets/js/data.js']);
  h.api.setEnabled('a',true);
  const failure=assert.rejects(h.api.ensure('a','context'), /加载失败/);
  await h.finish('assets/js/core.js',true);await failure;
  assert.equal(h.api.loaded('a','context'),false);
  const turn=h.api.ensure('a','context');
  await h.finish('assets/js/core.js');await turn;
  assert.deepEqual(h.paths(),['assets/js/data.js','assets/js/core.js','assets/js/core.js']);
  assert.equal(h.api.loaded('a'),false);
});
