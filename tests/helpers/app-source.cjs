/* One definition of "the application's logic source" for the test suite.
 *
 * index.html keeps its game logic in one inline <script>. That script is being
 * moved to assets/js/game-core.js so the browser can cache it separately; the
 * tests must not care where it lives. Use appSource() for anything that reads
 * function bodies or declarations out of the page, and inlineScripts() when a
 * test needs the page's own inline scripts only.
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..', '..');
const ENTRY = 'index.html';
const CORE = 'assets/js/game-core.js';

function read(relative) {
  return fs.readFileSync(path.join(root, relative), 'utf8');
}

/* Inline scripts of an entry page, in document order. */
function inlineScripts(file = ENTRY) {
  const html = read(file);
  return [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(match => match[1]).filter(source => source.trim());
}

/* Inline scripts followed by the externalised core, in execution order. */
function appScripts() {
  const parts = inlineScripts();
  if (fs.existsSync(path.join(root, CORE))) parts.push(read(CORE));
  return parts;
}

/* The same scripts joined, for tests that search the logic source as text. */
function appSource() {
  return appScripts().join('\n');
}

/* Source of one named function, ending at the first column-0 closing brace. */
function functionSource(name, source = appSource()) {
  const match = source.match(new RegExp('(?:async )?function ' + name + '\\([^]*?\\n\\}'));
  if (!match) throw new Error('function not found in application source: ' + name);
  return match[0];
}

module.exports = { root, ENTRY, CORE, read, inlineScripts, appScripts, appSource, functionSource };
