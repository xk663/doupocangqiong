const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const {read} = require('./helpers/app-source.cjs');
const core = require('../assets/js/tavern-core.js');

async function implementations(source, name, global) {
  const browser = {};
  const path = 'assets/js/'+name+'.js';
  vm.runInNewContext(read(path),browser);
  const esm = await import('../src/'+source+'.mts');
  const cjs = require('../'+path);
  for (const api of [browser[global], cjs]) {
    assert.deepEqual(Object.keys(api).sort(),Object.keys(esm).sort());
  }
  assert.deepEqual(Object.keys(browser),[global]);
  return [esm,cjs,browser[global]];
}

test('ESM, CommonJS and classic scripts retain the phase-four replay fingerprint',async()=>{
  const variants=await implementations('turn/replay-guard','replay-guard','ReplayGuard');
  const expected='v1:79:jezte5:1kt6xqj';
  for (const {stamp,assertCurrent} of variants) {
    const state={player:{name:'旅人🌙',history:['初一',null],unknown:undefined},chats:[{id:'a',gold:12}]};
    assert.equal(stamp(state),expected);
    assertCurrent(expected,stamp({chats:[{gold:12,id:'a'}],player:{history:['初一',null],name:'旅人🌙'}}));
    state.chats[0].gold++;
    assert.throws(()=>assertCurrent(expected,stamp(state)),/已阻止重演/);
    assert.throws(()=>assertCurrent(undefined,expected),/旧回合/);
  }
});

test('all practice entry points handle evidence and replay without a notebook UI',async()=>{
  const variants=await implementations('gameplay/practice-core','practice-core','PracticeCore');
  for (const {methods,recordPractice} of variants) {
    assert.equal(JSON.stringify(methods),JSON.stringify(variants[0].methods));
    const player={};
    const user={id:'turn',content:'【静修课 · 数息收气】'};
    const body='<think>已经突破。</think>换息时气息散去。<summary_updates>气息稳定。</summary_updates>';
    recordPractice(player,user,body,core);
    assert.equal(player.breathPractice[0].observation,'换息时气息散去。');
    recordPractice(player,user,'下一个周天，气息渐稳。',core);
    assert.equal(player.breathPractice.length,1);
    assert.equal(player.breathPractice[0].observation,'下一个周天，气息渐稳。');
  }
});

test('typed turn engine keeps the same global and module contract',async()=>{
  const browser={AbortController};
  vm.runInNewContext(read('assets/js/turn-engine.js'),browser);
  const esm=await import('../src/turn/turn-engine.mts');
  const cjs=require('../assets/js/turn-engine.js');
  assert.equal(typeof browser.createTurnEngine,'function');
  assert.deepEqual(Object.keys(cjs),Object.keys(esm));
  async function run(create) {
    const chat={id:'a',messages:[]};
    let id=0;
    const engine=create({
      id:()=>String(++id),clone:core.clone,isCurrent:()=>true,
      capture:()=>({chat,player:{name:'旅人'}}),
      ensureConversation:async()=>{},message:(role,content)=>({role,content}),now:()=>1,
      saveInput:async()=>{},
      prepare:async()=>({selection:{},result:{}}),
      generate:async()=> '正文',
      applyEffects:async({working})=>({chat:working,player:{name:'旅人'},notices:[]}),
      commit:async()=>({committed:true,mirrored:true}),
      replay:()=>{throw Error('unexpected replay');},abortError:core.abortError
    });
    return engine.run({chatId:'a',content:'观察'});
  }
  const outcomes=await Promise.all([run(esm.createTurnEngine),run(cjs.createTurnEngine),run(browser.createTurnEngine)]);
  for(const outcome of outcomes) assert.deepEqual(JSON.parse(JSON.stringify(outcome)),{status:'committed',phase:'save',inputSaved:true,committed:true,mirrored:true});
});

test('typed settlement exports the same function through every loader',async()=>{
  const browser={};
  vm.runInNewContext(read('assets/js/turn-effects.js'),browser);
  const esm=await import('../src/turn/turn-effects.mts');
  const cjs=require('../assets/js/turn-effects.js');
  assert.equal(typeof browser.applyTurnEffects,'function');
  assert.deepEqual(Object.keys(cjs),Object.keys(esm));
  assert.equal(typeof esm.applyTurnEffects,'function');
});
