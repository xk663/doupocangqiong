const {appSource}=require('./helpers/app-source.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const core = require('../assets/js/tavern-core.js');
const source = appSource();
const marker = `O'Brian"><img src=x onerror=alert(1)>`;

function setup(player, functions, extra = {}) {
  const context = vm.createContext({ CreationRules:require('../assets/js/creation-rules.js'), GameState: { player }, escapeHtml: core.escapeHtml, ...extra });
  for (const name of ['summaryNumber', ...functions]) {
    const code = source.match(new RegExp('function ' + name + '\\([^]*?\\n\\}'))[0];
    vm.runInContext(code, context);
  }
  return context;
}

test('inventory keeps labels inert and dispatches clicks with the original item identity', () => {
  const clicks = [], details = [], used = [];
  const items = [
    { id: 'book', name: marker, desc: marker, icon: marker, qty: 2 },
    { id: marker, name: '礼包', usable: true, action: 'openFireGift', qty: 1 }
  ];
  const body = { querySelectorAll: () => items.map(() => ({
    addEventListener: (event, listener) => { assert.equal(event, 'click'); clicks.push(listener); }
  })) };
  const page = setup({ inventory: items }, ['renderSummaryInventory', 'useInventoryItem'], {
    showToast: msg => details.push(msg), openFireGift: index => used.push(index)
  });
  page.renderSummaryInventory(body);
  assert.doesNotMatch(body.innerHTML, /<img| onclick="/);
  assert.ok(body.innerHTML.includes(core.escapeHtml(marker)));
  clicks.forEach(click => click());
  assert.deepEqual(details, [marker + '：' + marker]);
  assert.deepEqual(used, [1]);
});

test('summary renders free text as text and restricts inline progress widths to numbers', () => {
  const details = { lastPartner: marker, currentState: marker, normalState: marker };
  const player = {
    gender:'female', age:20,
    equipment: { weapon: { name: marker, desc: marker } },
    skills: [{ name: marker, desc: marker, type: marker, grade: marker, mastery: marker }],
    relationships: [{ name: marker, status: marker, affinity: marker }],
    history: [{ time: marker, text: marker }],
    bodySecrets: Object.fromEntries(['mouth','breasts','hands','pussy','anus','feet'].map(k => [k, details])),
    sensitiveZones: [{ name: marker }], sexOrgan: { appearance: marker, depth: marker, width: marker },
    sexMindset: { philosophy: marker, surfaceKinks: [marker], deepKinks: [marker] }
  };
  const renderers = ['renderSummaryEquipment','renderSummarySkills','renderSummaryRelationships','renderSummaryHistory','renderSummarySecret'];
  const page = setup(player, [...renderers, 'renderDesireOrb']);
  for (const name of renderers) {
    const body = {};
    page[name](body);
    assert.doesNotMatch(body.innerHTML, /<img/);
    assert.ok(body.innerHTML.includes(core.escapeHtml(marker)), name);
    if (['renderSummarySkills', 'renderSummaryRelationships'].includes(name)) {
      assert.match(body.innerHTML, /style="width:0%/);
    }
  }
});

test('summary header and base stats handle imported text in numeric fields', () => {
  const nodes = {};
  const page = setup({ baseStats: { power: marker }, douqiAttributes: [], performanceStats: {} },
    ['kv','renderSummaryStats','renderEconomyBar','renderTimeDisplay','padNum','getSeason'], {
      Economy: { gold: marker, silver: 2, copper: 3, spiritStones: 4 },
      GameTime: { era: marker, year: marker, month: 1, day: 2, hour: 3, minute: 4 },
      STAT_CONFIG: [{ key: 'power', label: '力量' }], RACES: [], PERF_STAT_LABELS: {},
      TIME_MONTH_NAMES: ['一月'], updatePerformanceStats() {},
      document: { getElementById: id => nodes[id] ||= {} }
    });
  const body = {};
  page.renderSummaryStats(body);
  page.renderEconomyBar();
  page.renderTimeDisplay();
  for (const el of [body, ...Object.values(nodes)]) assert.doesNotMatch(el.innerHTML, /<img/);
  assert.ok(nodes['time-display'].innerHTML.includes(core.escapeHtml(marker)));
  assert.match(nodes['time-display'].innerHTML, /03:04/);
});
