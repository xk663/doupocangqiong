'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {HEAVENLY_FLAMES:catalog} = require('../assets/js/doupo-content.js');
const core = require('../assets/js/flame-core.js');
const trail = require('../assets/js/flame-trail.js');
const archive = require('../assets/js/flame-archive.js');
const lotus = catalog.find(f => f.rank===19);
const nodes = [{id:'city',name:'石漠城'},{id:'well',name:'南井'}];
const playerName = '林岚';
const read = value => trail.read(catalog,value)[19];
function step(previous,stage,evidence,extra={},turn=evidence,body=evidence) {
  const update = {rank:19,stage,evidence,source:'confirmed',...extra};
  const {state} = core.apply(previous,[update],{body,catalog,playerName,turn,nodes,known:['city','well'],time:'三月初二'});
  return state;
}
const heard = '城主说石漠城外有青莲地心火的线索。';
const traced = '林岚在石漠城发现青莲地心火的踪迹。';
const owned = '林岚成功收服了青莲地心火。';

test('all 23 fresh lives can ask distinct questions without importing story or player history',()=>{
  const records = trail.read(catalog,undefined);
  const drafts = catalog.map(f=>{
    const r = records[f.rank], a = archive[f.rank];
    assert.deepEqual([r.recorded,r.discovered,r.owned,r.stage,r.holder],[false,false,false,'unknown','']);
    const draft = trail.inquiry(f,r,'ask');
    for (const value of [a.topic,a.question,f.name]) assert.ok(draft.includes(value));
    assert.ok(!draft.includes(a.story) && !draft.includes('所选记录'));
    return draft;
  });
  assert.equal(new Set(drafts).size,23);
});

test('one ledger drives stage, counts and recommendations through retries, loss and rollback',()=>{
  let state;
  const actions = new Set([read().action]);
  const snapshots = [];
  for (const [stage,evidence,extra] of [
    ['heard',heard,{source:'told'}],
    ['traced',traced,{source:'seen'}],
    ['contact','林岚接触到了青莲地心火的本体。'],
    ['attempt','林岚开始尝试炼化青莲地心火。',{kind:'refine'}],
    ['failed','林岚尝试炼化青莲地心火失败。',{kind:'failure'}],
    ['owned',owned,{kind:'refine',holder:playerName}],
    ['lost','林岚失去了青莲地心火。',{kind:'loss'}]
  ]){
    const before = JSON.stringify(state);
    const next = step(state,stage,evidence,extra);
    assert.equal(JSON.stringify(state),before);
    state = step(next,stage,evidence,extra);
    assert.deepEqual(state,next);
    snapshots.push(JSON.parse(JSON.stringify(next)));
    const r = read(state);
    assert.equal(r.stage,stage,evidence);
    assert.equal(r.recorded,true);
    assert.equal(r.discovered,stage!=='heard');
    assert.equal(r.owned,stage==='owned');
    assert.equal(r.events.length,snapshots.length);
    assert.equal(r.events.at(-1).evidence,evidence);
    assert.equal(r.holder,stage==='owned'?playerName:'');
    actions.add(r.action);
  }
  assert.equal(actions.size,8);
  assert.equal(read(snapshots[5]).owned,true);
  assert.equal(read(snapshots[4]).stage,'failed');
  assert.equal(read(snapshots[1]).events.length,2);
  assert.equal(read(step(null,'owned',owned,{holder:playerName})).events.length,1);
});

test('fresh rumors, contrary testimony and unrelated outcomes stay visible without undoing the recorded stage',()=>{
  let state = step(null,'traced',traced);
  state = step(state,'heard',heard,{source:'told'});
  assert.equal(read(state).stage,'traced');
  state = step(state,'owned',owned,{holder:playerName});
  for (const [stage,evidence,extra] of [
    ['heard','据说石漠城的青莲地心火已易主。',{source:'rumor'}],
    ['lost','药师失去了青莲地心火。',{kind:'loss'}],
    ['failed','另一位炼药师收服青莲地心火失败。',{kind:'failure'}],
    ['heard','另一人持有青莲地心火的子火。',{holder:'另一人'}],
    ['heard','青莲地心火从未出现的说法已被推翻。',{source:'refuted'}]
  ]){
    state = step(state,stage,evidence,extra);
    const r = read(state);
    assert.equal(r.stage,'owned',evidence);
    assert.equal(r.holder,playerName);
    assert.equal(r.events.at(-1).evidence,evidence);
  }
  assert.equal(read(state).events.length,8);
  assert.equal(read(state).lead.evidence,owned);
});

test('confirmed holders are independent of player ownership and cannot be inferred from borrowed fire',()=>{
  const held = step(null,'heard','药师持有青莲地心火。',{holder:'药师'});
  assert.equal(read(held).holder,'药师');
  const rumor = step(held,'heard','听说掌柜持有青莲地心火。',{holder:'掌柜',source:'rumor'});
  const borrowed = step(rumor,'heard','学徒借用青莲地心火的力量炼药。',{holder:'学徒'});
  assert.equal(read(borrowed).holder,'药师');
  assert.equal(read(borrowed).owned,false);
  const other = step(borrowed,'heard','林师傅持有青莲地心火。',{holder:'林师傅'});
  assert.equal(read(other).holder,'林师傅');
  assert.equal(read(other).stage,'heard');
});

test('only an explicit player success can establish ownership, even inside a longer statement',()=>{
  for (const [evidence,body] of [
    ['林岚目睹药师成功炼化了青莲地心火。'],
    ['林岚的师父成功收服了青莲地心火。'],
    ['林岚成功收服了青莲地心火的子火。'],
    ['林岚成功炼化了青莲地心火的残留气息。'],
    ['林岚打算成功收服青莲地心火。'],
    [owned,'据说'+owned], [owned,'<thinking>'+owned+'</thinking>正文中没有此事。']
  ]){
    const r = read(step(null,'owned',evidence,{holder:playerName},'attempt',body));
    assert.equal(r.owned,false,body||evidence);
    assert.equal(r.holder,'',body||evidence);
  }
});

test('only the selected live lead goes into the editable draft, with its own time, place and question',()=>{
  let state = step(null,'heard',heard,{source:'told',nodeId:'city',place:'石漠城'});
  const empty = '林岚在南井发现了青莲地心火的空莲台。';
  state = step(state,'traced',empty,{source:'seen',nodeId:'well',place:'南井'});
  const snapshot = JSON.stringify(state), r = read(state);
  const first = trail.inquiry(lotus,r,'investigate',0);
  for(const word of [heard,'三月初二','人物告知','石漠城']) assert.ok(first.includes(word));
  assert.ok(!first.includes(empty));
  const second = trail.inquiry(lotus,r,'investigate',1);
  for(const word of [empty,'亲眼所见','取走']) assert.ok(second.includes(word));
  assert.ok(!second.includes(heard) && !second.includes('抄本'));
  assert.equal(trail.inquiry(lotus,r,'investigate',99),'');
  assert.equal(JSON.stringify(state),snapshot);
  const rumor = read(step(null,'heard',empty,{source:'rumor'}));
  assert.doesNotMatch(trail.inquiry(lotus,rumor,'investigate',0),/取走/);
});

test('rebuttals preserve history, block location and inquiry, and never invalidate unrelated leads',()=>{
  const maps = {place:'石漠城',nodeId:'city'};
  const claim = '青莲地心火藏在石漠城南门。';
  let state = step(null,'heard',heard,{source:'told',...maps});
  state = step(state,'heard',claim,{source:'rumor',...maps});
  const unrelated = step(state,'heard','石漠城里关于青莲地心火的一则传言已被推翻。',{source:'refuted',...maps});
  assert.deepEqual(read(unrelated).events.map(e=>e.usable),[true,true,false]);
  const rebutted = step(state,'heard','“青莲地心火藏在石漠城南门”已被推翻。',{source:'refuted',...maps});
  const r = read(rebutted);
  assert.deepEqual(r.events.map(e=>e.usable),[true,false,false]);
  assert.equal(r.lead.evidence,heard);
  const prompt = core.context(rebutted,catalog);
  assert.ok(prompt.includes(heard));
  assert.ok(prompt.includes('已被推翻'));
  assert.ok(!prompt.includes(claim));
  assert.equal(trail.nodeFor(r.lead,nodes,['city']).name,'石漠城');
  assert.equal(trail.nodeFor(r.lead,nodes,[]),undefined);
  for(const index of [1,2]){
    assert.equal(trail.nodeFor(r.events[index],nodes,['city']),undefined);
    assert.equal(trail.inquiry(lotus,r,'investigate',index),'');
  }
  assert.equal(read(state).events[1].refuted,false);
  const only = read(step(null,'traced','石漠城有青莲地心火的说法被推翻。',{source:'refuted',...maps}));
  assert.equal(only.lead,undefined);
  assert.ok(only.recorded && !only.discovered);
});

test('expired evidence stays readable but does not reopen a map node or a draft',()=>{
  const expired = step(null,'heard','青莲地心火在石漠城的线索已过期。',{source:'told',nodeId:'city'});
  const r = read(expired);
  assert.equal(r.events[0].expired,true);
  assert.equal(r.lead,undefined);
  assert.equal(trail.nodeFor(r.events[0],nodes,['city']),undefined);
  assert.equal(trail.inquiry(lotus,r,'investigate',0),'');
  assert.doesNotMatch(core.context(expired,catalog),/线索已过期/);
});

test('empty and incomplete legacy records cannot supply a location or invented history',()=>{
  const empty = read({records:{19:{events:[null,{}]}}});
  assert.ok(!empty.recorded && !empty.discovered && !empty.owned);
  const legacy = read({records:{19:{stage:'lost',events:[{evidence:heard,place:'南井',nodeId:'well'}]}}});
  assert.ok(legacy.discovered && !legacy.owned);
  assert.equal(legacy.holder,'');
  assert.equal(legacy.events[0].place,'');
  assert.equal(trail.nodeFor(legacy.events[0],nodes,['well']),undefined);
  const old = read({records:{19:{stage:'owned',holder:'旧档旅人'}}});
  assert.ok(old.recorded && old.discovered && old.owned);
  assert.deepEqual(old.events,[]);
});
