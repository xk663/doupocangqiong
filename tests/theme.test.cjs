'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8').replace(/\r\n/g, '\n');
const source = read('assets/js/theme.js');
function page(value, dark, blocked = false) {
  const events = {}, data = new Map(), bar = [
    {media:'(prefers-color-scheme: dark)',content:'#13151b'},
    {media:'(prefers-color-scheme: light)',content:'#f3f0e9'}
  ];
  const root = {
    style: {}, setAttribute: (name, val) => data.set(name, val),
    removeAttribute: name => data.delete(name), getAttribute: name => data.get(name)
  };
  const media = {matches: dark, addEventListener(type, fn) { events.media = fn; }};
  const storage = {
    getItem(key) { assert.equal(key, 'doupo_theme'); if (blocked) throw Error('blocked'); return value; },
    setItem(key, val) { assert.equal(key, 'doupo_theme'); if (blocked) throw Error('quota'); value = val; }
  };
  const env = {
    document: {documentElement: root, querySelectorAll: q => q.includes('theme-color') ? bar : []},
    localStorage: storage, matchMedia: () => media, addEventListener(type, fn) { events[type] = fn; }
  };
  env.window = env;
  vm.runInNewContext(source, env);
  return {
    api: env.Theme,
    system(next) { media.matches = next; events.media(); },
    sync(next, key = 'doupo_theme', storageArea = storage) { value = next; events.storage({key, storageArea, newValue: next}); },
    verify(mode, effective) {
      assert.equal(env.Theme.current(), mode);
      assert.equal(env.Theme.effective(), effective);
      assert.equal(root.style.colorScheme, effective === 'night' ? 'dark' : 'light');
      for (const meta of bar) assert.equal(meta.content, effective === 'night' ? '#13151b' : '#f3f0e9');
    }
  };
}
test('manual reading mode wins until auto is selected, including browser colours', () => {
  const p = page('night', false);
  p.verify('night', 'night');
  p.api.set('light');
  p.system(true);
  p.verify('light', 'light');
  p.api.set('auto');
  p.verify('auto', 'night');
  p.system(false);
  p.verify('auto', 'light');
});
test('invalid saved preferences still follow subsequent system changes', () => {
  const p = page('stale', true);
  p.verify('auto', 'night');
  p.system(false);
  p.verify('auto', 'light');
});
test('storage denial keeps a manual choice for this page only', () => {
  const p = page(null, true, true);
  p.verify('auto', 'night');
  p.api.set('light');
  p.system(false);
  p.system(true);
  p.verify('light', 'light');
  p.api.set('invalid');
  p.verify('auto', 'night');
});
test('other tabs can change, remove or clear a preference without changing game data', () => {
  const p = page('auto', false);
  p.sync('night');
  p.verify('night', 'night');
  p.sync(null, 'doupo-world-demo-v1');
  p.sync('light', 'doupo_theme', {});
  p.verify('night', 'night');
  p.sync(null);
  p.verify('auto', 'light');
  p.sync('night');
  p.sync(null, null);
  p.verify('auto', 'light');
});

test('both HTML entry points provide the paper colours even before CSS is ready', () => {
  const [day, night] = read('assets/css/tokens.css').split(':root[data-theme="night"]');
  for (const entry of ['index.html', 'map.html']) {
    const html = read(entry);
    for (const [scheme, css] of [['light',day],['dark',night]]) {
      const paper = /--paper-0:\s*(#[a-f0-9]+)/i.exec(css)[1];
      assert.ok(html.includes('<meta name="theme-color" content="'+paper+'" media="(prefers-color-scheme: '+scheme+')">'), entry+' '+scheme);
    }
  }
});
