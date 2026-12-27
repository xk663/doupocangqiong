// Exercise the same runtime dependencies as index.html in isolated VM tests.
const fs = require('node:fs');
const vm = require('node:vm');

const services = ['game-state','game-storage','game-transactions',
  'turn-modules','turn-effects','turn-engine','turn-runtime'].map(name => {
  const filename = require.resolve('../../assets/js/' + name + '.js');
  return new vm.Script(fs.readFileSync(filename, 'utf8'), {filename});
});

module.exports = function installGameServices(context) {
  if (!vm.isContext(context)) vm.createContext(context);
  context.TavernCore ??= require('../../assets/js/tavern-core.js');
  context.TavernWiring ??= require('../../assets/js/tavern-wiring.js');
  for (const script of services) script.runInContext(context);
  return context;
};
