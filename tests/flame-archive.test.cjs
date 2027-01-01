'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {HEAVENLY_FLAMES:catalog} = require('../assets/js/doupo-content.js');
const user = require('../assets/js/user-flames.js');
const archive = require('../assets/js/flame-archive.js');
const core = require('../assets/js/flame-core.js');

test('all ranks resolve to independent profiles, citations and investigation questions', () => {
  assert.deepEqual(Object.keys(archive).map(Number), Array.from({length:23}, (_,i) => i+1));
  for (const key of ['intro','origin','sign','power','story','topic','question']) {
    const values = catalog.map(f => archive[f.rank][key]);
    assert.ok(values.every(value => value?.trim()), key);
    assert.equal(new Set(values).size,23,key);
  }
  for (const f of catalog) {
    const row = archive[f.rank];
    assert.equal(row.name,f.name);
    assert.match(row.question,/？$/);
    if (f.sourceType === 'user-supplement') continue;
    assert.ok(row.chapters.length && row.chapters.every(n => Number.isInteger(n) && n>0 && n<=1646));
  }
  assert.equal(archive[19].name,'青莲地心火');
  assert.match(archive[19].topic,/沙井青光/);
  assert.match(archive[2].question,/本体、子火/);
  assert.match(archive[14].question,/成熟.*幼生/);
  assert.match(archive[11].question,/撤去护持/);
  assert.match(archive[22].sign,/兽影/);
  assert.match(archive[23].sign,/黄/);
});

test('supplements preserve the supplied text and remain separate from chapter references and chat', () => {
  assert.deepEqual(Object.keys(archive).filter(k => archive[k].sourceType === 'user-supplement'), ['18','20','21']);
  const context = core.context(null,catalog);
  for (const f of user.flames) {
    const row = archive[f.rank];
    assert.equal(row.intro,f.summary);
    assert.equal(row.story,f.desc);
    assert.deepEqual(row.chapters,[]);
    assert.ok(user.entry(f.rank).content.includes(f.desc));
  }
  for (const f of catalog) {
    assert.ok(!context.includes(archive[f.rank].question) && !context.includes(archive[f.rank].story));
    assert.equal(f.question,undefined);
  }
  assert.doesNotMatch(JSON.stringify(archive[18]),/塔戈尔/);
  assert.doesNotMatch(JSON.stringify(archive[21]),/古龙岛|虚空雷池/);
});
