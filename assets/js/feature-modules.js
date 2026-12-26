/* Load trusted optional code without changing saved gameplay data or starting its UI. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(root);
  else root.FeatureModules = factory(root);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';
  let catalog = new Map(), shared = new Map(), configured = false, started = false, catalogSignature = '';
  const enabled = new Map(), epochs = new Map(), ready = new Set(), resources = new Map(), runs = new Map();

  function assetPath(value, extension) {
    if (typeof value !== 'string' || !/^assets\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_.-]+$/.test(value) ||
        !value.endsWith(extension) || value.split('/').some(part => part === '.' || part === '..')) {
      throw Error('模块资源必须是 assets/ 下可信的本地 ' + extension + ' 路径');
    }
    return value;
  }
  function list(value, field, validate) {
    if (value === undefined) return [];
    if (!Array.isArray(value)) throw Error('模块 ' + field + ' 必须是数组');
    return [...new Set(value.map(validate))];
  }
  function identifier(value) {
    if (typeof value !== 'string' || !/^[a-z][a-z0-9-]{0,63}$/.test(value)) throw Error('模块标识无效');
    return value;
  }
  function requireModule(id) {
    const entry = catalog.get(id);
    if (!entry) throw Error('未知模块：' + String(id));
    return entry;
  }
  function viewAssets(entry) {
    return {
      scripts: list(entry.scripts, 'scripts', path => assetPath(path, '.js')),
      styles: list(entry.styles, 'styles', path => assetPath(path, '.css'))
    };
  }
  function configure(entries, sharedViews = {}) {
    if (!Array.isArray(entries)) throw Error('模块目录必须是数组');
    const next = new Map();
    // Standalone panels and shared scene data never become saved switches.
    const views = new Map(Object.entries(sharedViews).map(([id, entry]) => [identifier(id), viewAssets(entry)]));
    for (const entry of entries) {
      if (!entry || typeof entry !== 'object') throw Error('模块目录条目无效');
      const id = identifier(entry.id);
      if (next.has(id)) throw Error('模块标识重复：' + id);
      for (const field of ['defaultEnabled', 'legacyEnabled']) {
        if (entry[field] !== undefined && typeof entry[field] !== 'boolean') throw Error('模块默认开关必须是布尔值');
      }
      next.set(id, { id, deps: list(entry.deps, 'deps', identifier),
        contextScripts: list(entry.contextScripts, 'contextScripts', path => assetPath(path, '.js')),
        ...viewAssets(entry),
        defaultEnabled: entry.defaultEnabled === true,
        legacyEnabled: entry.legacyEnabled === undefined ? entry.defaultEnabled === true : entry.legacyEnabled });
    }
    const visited = new Set(), visiting = new Set();
    function visit(id) {
      if (!next.has(id)) throw Error('缺少依赖模块：' + id);
      if (visiting.has(id)) throw Error('模块依赖形成循环：' + id);
      if (visited.has(id)) return;
      visiting.add(id);
      next.get(id).deps.forEach(visit);
      visiting.delete(id); visited.add(id);
    }
    next.forEach(entry => visit(entry.id));
    const signature = JSON.stringify([[...next.values()], [...views]]);
    if (configured && signature === catalogSignature) return config();
    if (started) throw Error('模块已开始加载，不能在当前页面替换目录');
    catalog = next; shared = views; catalogSignature = signature; configured = true;
    enabled.clear(); epochs.clear(); ready.clear();
    next.forEach(entry => { enabled.set(entry.id, entry.defaultEnabled); epochs.set(entry.id, 0); });
    return config();
  }
  function config() {
    return { version: 1, enabled: Object.fromEntries([...catalog.keys()].map(id => [id, enabled.get(id) === true])) };
  }
  function change(values) {
    const closed = new Set();
    for (const [id, value] of values) {
      if (enabled.get(id) === value) continue;
      enabled.set(id, value); epochs.set(id, (epochs.get(id) || 0) + 1);
      if (!value) closed.add(id);
    }
    for (const run of runs.values()) {
      const id = run.snapshot.find(([key]) => closed.has(key))?.[0];
      if (id) run.cancel(Error('模块已关闭：' + id));
    }
    return config();
  }
  function sync(settings = {}, { legacy = false } = {}) {
    if (!configured) throw Error('请先配置模块目录');
    const raw = settings?.featureModules;
    if (raw != null && (raw.version !== 1 || !raw.enabled || typeof raw.enabled !== 'object' || Array.isArray(raw.enabled))) {
      throw Error('模块设置格式或版本不受支持');
    }
    const next = new Map();
    for (const entry of catalog.values()) {
      const value = raw && Object.hasOwn(raw.enabled, entry.id) ? raw.enabled[entry.id]
        : legacy ? entry.legacyEnabled : entry.defaultEnabled;
      if (typeof value !== 'boolean') throw Error('模块开关必须是布尔值：' + entry.id);
      next.set(entry.id, value);
    }
    return change(next);
  }
  function setEnabled(id, value) {
    requireModule(id);
    if (typeof value !== 'boolean') throw Error('模块开关必须是布尔值');
    return change([[id, value]]);
  }
  function isEnabled(id) { return enabled.get(id) === true; }
  function loaded(id, scope = 'view') { return ready.has(scope + ':' + id); }
  function dependencySnapshot(id) {
    const result = new Map();
    function visit(key) {
      const entry = requireModule(key);
      if (result.has(key)) return;
      result.set(key, epochs.get(key)); entry.deps.forEach(visit);
    }
    visit(id);
    return [...result];
  }
  function check(snapshot) {
    for (const [id, epoch] of snapshot) {
      if (!isEnabled(id)) throw Error('模块已关闭：' + id);
      if (epochs.get(id) !== epoch) throw Error('模块设置已变化，请重新打开：' + id);
    }
  }
  function loadResource(path, kind) {
    if (resources.has(path)) return resources.get(path).promise;
    const document = root.document;
    if (!document?.createElement || !(document.head || document.documentElement)) return Promise.reject(Error('当前环境无法加载模块资源'));
    const element = document.createElement(kind === 'script' ? 'script' : 'link');
    if (kind === 'script') { element.async = false; element.src = path; }
    else { element.rel = 'stylesheet'; element.href = path; }
    element.setAttribute('data-feature-resource', path);
    const record = { element, promise: null };
    record.promise = new Promise((resolve, reject) => {
      const failed = () => {
        element.onload = null; element.onerror = null;
        if (resources.get(path) === record) resources.delete(path);
        element.remove();
        reject(Error('模块资源加载失败，可重试：' + path));
      };
      element.onload = () => {
        element.onload = null; element.onerror = null;
        element.setAttribute('data-feature-loaded', 'true');
        resolve();
      };
      element.onerror = failed;
      // Publish before insertion: synchronous mocks and parallel callers see one request.
      resources.set(path, record);
      try { (document.head || document.documentElement).appendChild(element); } catch (_) { failed(); }
    });
    return record.promise;
  }
  async function ensureShared(id) {
    const assets = shared.get(id);
    if (!assets) throw Error('未知共享资源：' + id);
    started = true;
    for (const path of assets.styles) await loadResource(path, 'style');
    for (const path of assets.scripts) await loadResource(path, 'script');
  }
  function ensure(id, scope = 'view') {
    if (scope !== 'view' && scope !== 'context') return Promise.reject(Error('未知模块加载范围'));
    let entry, snapshot;
    try { entry = requireModule(id); snapshot = dependencySnapshot(id); check(snapshot); }
    catch (error) { return Promise.reject(error); }
    if (loaded(id, scope)) return Promise.resolve(id);
    const key = scope + ':' + id;
    const signature = JSON.stringify(snapshot), previous = runs.get(key);
    if (previous?.signature === signature) return previous.promise;
    started = true;
    let cancel;
    const cancelled = new Promise((_, reject) => { cancel = reject; });
    const record = { snapshot, signature, cancel, promise: null };
    const loading = Promise.resolve().then(async () => {
      check(snapshot);
      for (const dependency of entry.deps) { await ensure(dependency, scope); check(snapshot); }
      if (scope === 'view') {
        for (const path of entry.styles) { check(snapshot); await loadResource(path, 'style'); }
      }
      for (const path of entry.contextScripts) { check(snapshot); await loadResource(path, 'script'); }
      // A failed panel can be retried without invalidating working turn rules.
      ready.add('context:' + id);
      if (scope === 'view') {
        for (const path of entry.scripts) { check(snapshot); await loadResource(path, 'script'); }
      }
      // Physical readiness remains true even if the final download completed after closing.
      ready.add(key);
      check(snapshot);
      return id;
    });
    record.promise = Promise.race([loading, cancelled]);
    runs.set(key, record);
    const clear = () => { if (runs.get(key) === record) runs.delete(key); };
    record.promise.then(clear, clear);
    return record.promise;
  }
  return { configure, sync, config, setEnabled, isEnabled, loaded, ensure, ensureShared };
});
