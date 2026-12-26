'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {buildSync} = require('esbuild');
const root = path.resolve(__dirname, '..');
const entries = [
  {source:'src/llm-engine/index.mts', target:'assets/js/llm-engine.js', global:'TavernLiteEngine'},
  {source:'src/gameplay/practice-core.mts', target:'assets/js/practice-core.js', global:'PracticeCore'},
  {source:'src/turn/replay-guard.mts', target:'assets/js/replay-guard.js', global:'ReplayGuard'},
  {source:'src/turn/turn-engine.mts', target:'assets/js/turn-engine.js', global:'createTurnEngine', named:true},
  {source:'src/turn/turn-effects.mts', target:'assets/js/turn-effects.js', global:'applyTurnEffects', named:true}
];

// Compile each entry on its own so a lazy feature cannot become an eager dependency.
function compile({source, global, named = false}) {
  const returned = named ? 'return api.' + global + ';' : 'return api;';
  const exported = named ? 'module.exports = {' + global + '};' : 'module.exports = ' + global + ';';
  const browserGlobal = global === 'TavernLiteEngine'
    ? "\nvar __tavernLiteRoot = typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : null); if (__tavernLiteRoot) __tavernLiteRoot.TavernLiteEngine = TavernLiteEngine;"
    : '';
  const result = buildSync({
    absWorkingDir:root, entryPoints:[source], bundle:true, write:false,
    format:'iife', globalName:'api', platform:'browser', target:'es2022', charset:'utf8',
    // Scope the emitted strict-mode directive inside this entry. An eager script
    // is later concatenated with classic scripts that rely on their own scope.
    banner:{js:'/* Generated from '+source+' by npm run build:modules. */\nvar '+global+' = (function () {'},
    footer:{js:returned+"\n})();"+browserGlobal+"\nif (typeof module !== 'undefined' && module.exports) "+exported}
  });
  return result.outputFiles[0].text;
}

function build(check) {
  const outputs = entries.map(entry => ({target:entry.target, code:compile(entry)}));
  // The standalone map is served directly, including in releases. Keep a single
  // deferred entry for the shared theme and the map's own startup code.
  const standalone = 'src/world/standalone.js';
  outputs.push({
    target:'assets/js/world-standalone.js',
    code:'/* Generated from '+standalone+' by npm run build:modules. */\n' +
      fs.readFileSync(path.join(root,standalone),'utf8').replace(/\r\n/g,'\n')
  });
  const stale = [];
  for (const {target, code} of outputs) {
    const file = path.join(root,target);
    const current = fs.existsSync(file) ? fs.readFileSync(file,'utf8').replace(/\r\n/g,'\n') : null;
    if (current === code) continue;
    if (check) stale.push(target);
    else fs.writeFileSync(file,code);
  }
  if (stale.length) throw Error('模块产物缺失或已过期，请运行 npm run build:modules 更新 '+stale.join(', '));
  console.log((check ? 'Verified ' : 'Built ') + outputs.map(x=>x.target).join(', '));
}
if (require.main === module) build(process.argv.includes('--check'));
