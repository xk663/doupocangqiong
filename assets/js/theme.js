/* Reading surfaces follow the saved preference. Title, sidebar and toasts stay dark. */
var Theme = (function () {
  'use strict';
  var KEY = 'doupo_theme';
  var root = document.documentElement;
  var media = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  // WebKit can execute deferred scripts before stylesheets are available.
  // Capture the page's two fallbacks before changing either tag.
  var bars = document.querySelectorAll('meta[name="theme-color"]');
  var paper = {};
  bars.forEach(function (meta) {
    if (meta.media === '(prefers-color-scheme: dark)') paper.night = meta.content;
    if (meta.media === '(prefers-color-scheme: light)') paper.light = meta.content;
  });
  var mode = 'auto';
  var storage;
  function normalize(value) {
    return value === 'night' || value === 'light' ? value : 'auto';
  }
  function resolved(value) {
    if (value === 'night' || value === 'light') return value;
    return media && media.matches ? 'night' : 'light';
  }
  function apply(choice) {
    var value = resolved(choice);
    if (value === 'night') root.setAttribute('data-theme', 'night');
    else root.removeAttribute('data-theme');
    root.style.colorScheme = value === 'night' ? 'dark' : 'light';
    if (paper[value]) bars.forEach(function (meta) { meta.content = paper[value]; });
    return value;
  }
  function set(value) {
    mode = normalize(value);
    try { storage.setItem(KEY, mode); } catch (_) { /* Keep the choice for this page. */ }
    return apply(mode);
  }
  function current() { return mode; }
  function effective() { return root.getAttribute('data-theme') === 'night' ? 'night' : 'light'; }
  function onSystemChange() { if (mode === 'auto') apply(mode); }

  try {
    storage = window.localStorage;
    mode = normalize(storage.getItem(KEY));
  } catch (_) { /* Storage may be disabled. */ }
  if (media && media.addEventListener) media.addEventListener('change', onSystemChange);
  window.addEventListener('storage', function (event) {
    if (event.storageArea !== storage || (event.key !== null && event.key !== KEY)) return;
    try { mode = normalize(storage.getItem(KEY)); } catch (_) { return; }
    apply(mode);
    if (typeof syncThemeChoice === 'function') syncThemeChoice();
  });
  apply(mode);
  return { set: set, current: current, effective: effective, apply: apply };
})();
