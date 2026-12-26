'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const css = fs.readFileSync(path.join(__dirname, '../assets/css/tokens.css'), 'utf8');
function palette(selector) {
  const start = css.indexOf(selector);
  assert.notEqual(start, -1, `Missing ${selector}`);
  const block = css.slice(start, css.indexOf('}', start));
  return Object.fromEntries([...block.matchAll(/--([\w-]+):\s*([^;]+);/g)].map(m => [m[1], m[2]]));
}
const light = palette(':root {');
const night = { ...light, ...palette(':root[data-theme="night"] {') };

// WCAG relative luminance for solid sRGB colours. Image overlays need browser checks.
function luminance(tokens, name) {
  const value = tokens[name];
  const alias = /^var\(--([\w-]+)\)$/.exec(value);
  if (alias) return luminance(tokens, alias[1]);
  assert.match(value, /^#[\da-f]{6}$/i, `Expected a solid colour for --${name}`);
  const [r,g,b] = value.slice(1).match(/../g).map(byte => {
    const c = parseInt(byte, 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

for (const [mode, tokens] of Object.entries({ light, night })) {
  test(`${mode} theme keeps normal text and control labels at 4.5:1 or higher`, () => {
    function check(foreground, background) {
      const a = luminance(tokens, foreground), b = luminance(tokens, background);
      const ratio = (Math.max(a,b) + 0.05) / (Math.min(a,b) + 0.05);
      assert.ok(ratio >= 4.5, `--${foreground} on --${background} has contrast ${ratio.toFixed(2)}:1`);
    }
    for (const bg of ['paper-0','paper-1','paper-2','paper-tint']) {
      for (const fg of ['ink-strong','ink','ink-muted','ink-faint','ink-placeholder','action',
        'text-primary','text-secondary','jade-ink','focus-paper','gold-ink','danger-ink','warn-ink','ok','coin-gold','coin-silver','coin-copper','coin-spirit']) check(fg,bg);
    }
    for (const bg of ['night-0','night-1','night-2','night-3']) {
      for (const fg of ['night-ink-strong','night-ink','night-ink-muted','night-ink-faint','gold-1','focus']) check(fg,bg);
    }
    for (const bg of ['action','action-hover']) check('on-action',bg);
    for (const bg of ['gold-1','gold-2']) check('on-gold',bg);
  });
}
