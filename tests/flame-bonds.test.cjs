const {test} = require('node:test');
const assert = require('node:assert/strict');
const {HEAVENLY_FLAMES:catalog} = require('../assets/js/doupo-content.js');
const core = require('../assets/js/flame-core.js');
const bonds = require('../assets/js/flame-bonds.js');
const playerName = '林岚';
const pair = '九幽金祖火与火山石焰';
const joined = '林岚成功将' + pair + '稳定融合。';
function run(state, turn, evidence, kind = 'fusion', ranks = [7], extra = {}, body = evidence) {
  return core.apply(state, ranks.map(rank => ({rank, kind, evidence, source:'confirmed', ...extra})),
    {body,catalog,turn,playerName,time:'第'+turn+'日'});
}
function own(state, rank, form = '本体') {
  return run(state,'收服'+rank,'林岚成功炼化了'+catalog[rank-1].name+form+'。','refine',[rank],
    {stage:'owned',holder:playerName}).state;
}
function view(state, fields = {}, turn = '') {
  return bonds.inspect({name:playerName,flameChronicle:core.state(state), ...fields},catalog,turn);
}
test('the same successful act has one identity across both fires, a replay and a save', () => {
  const start = own(own(null,7),17);
  const first = run(start,'1',joined,'fusion',[17,7],{members:[17,7,7]});
  assert.deepEqual(first.errors,[]);
  assert.deepEqual(first.changes.sort((a,b)=>a-b),[7,17]);
  const saved = JSON.parse(JSON.stringify(first.state));
  assert.deepEqual(core.state(saved),first.state);
  assert.deepEqual(run(saved,'1',joined).changes,[]);
  const model = view(saved);
  const sealed = run(saved,'封存','林岚封存了火山石焰本体。','control',[17]).state;
  assert.equal(view(sealed).groups[0].status,'历史成功');
  assert.equal(view(sealed).fires[17].usable,false);
  assert.deepEqual(bonds.members([17,7,7,0,99]),[7,17]);
  assert.equal(model.groups.length,1);
  assert.equal(model.groups[0].status,'当前可用');
  assert.equal(model.groups[0].events.length,1);
  assert.equal(model.groups[0].events[0].time,'第1日');
  assert.deepEqual(model.groups[0].members,[7,17]);
  assert.equal(view(run(saved,'2',joined).state).groups[0].events.length,2);
  const lost = run(saved,'3','林岚失去了火山石焰。','loss',[17],{stage:'lost'}).state;
  assert.equal(view(lost).groups[0].status,'历史成功');
  assert.equal(view(lost).fires[17].usable,false);
  assert.equal(view(saved).groups[0].status,'当前可用');
});
test('invalid sources, uncertain speech, bystanders, incomplete clauses and forged members never make links', () => {
  const old = {records:{7:{stage:'heard',events:[{kind:'fusion',source:'confirmed',evidence:joined}]}}};
  assert.equal(view(old).groups.some(g=>g.link),false);
  for (const [line,extra,body] of [
    ['炎烬成功将'+pair+'融合。'],['林岚目睹炎烬成功将'+pair+'融合。'],
    ['林岚的师父成功将'+pair+'融合。'],['林岚未能成功将'+pair+'融合。'],
    ['林岚准备将'+pair+'融合。'],['林岚尝试将'+pair+'稳定融合。'],
    ['林岚成功调动'+pair+'尝试融合。'],['林岚的'+pair+'被炎烬成功融合。'],
    ['林岚将'+pair+'融合成功的传言已被证伪。'],['林岚将'+pair+'稳定融合的设想尚待验证。'],['如果'+joined],['林岚当年成功将'+pair+'融合。'],
    ['林岚成功融合九幽金祖火，身旁的火山石焰仍在燃烧。'],['林岚将'+pair+'交给炎烬融合成功。'],
    ['林岚成功收服九幽金祖火，尝试与火山石焰融合。'],
    ['林岚成功将九幽金祖火与九幽金祖火融合。'],
    [joined,{members:[7,11]}],[joined,{source:'told'}],[joined,{source:'rumor'}],
    [joined,{},'传闻'+joined],[joined,{},'<option>'+joined+'</option>'],
    [joined,{},'<summary_updates>'+joined+'</summary_updates>'],[joined,{},'<thinking>'+joined+'</thinking>']
  ]) {
    const result = run(null,'test',line,'fusion',[7],{outcome:'stable',stage:'owned',holder:playerName,...extra},body);
    assert.ok(!view(result.state).groups.some(g=>g.link),line);
    assert.notEqual(result.state.records[7]?.stage,'owned');
  }
});
test('an illusion cannot light a link or authorize a combination, including after reload', () => {
  const start = own(own(null,7),17);
  const illusion = joined.slice(0,-1)+'，但这只是幻象。';
  const state = run(start,'幻象',illusion).state;
  assert.equal(view(state).groups[0].link,false);
  // Older saves could mark this sentence as a success.
  state.bonds[0].result='stable';
  assert.equal(view(state).groups[0].link,false);
  assert.equal(view(state).groups[0].ready,false);
  assert.equal(view(state).groups[0].events[0].evidence,illusion);
});

test('a stable combination of secondary fires cannot authorize their primary counterparts', () => {
  const start = own(own(null,7),17);
  for (const form of ['子火','分火','幼生火种']) {
    const quote = '林岚成功将九幽金祖火的'+form+'与火山石焰稳定融合。';
    const state = run(start,'1',quote).state;
    const pair = view(state).groups[0];
    assert.equal(pair.status,'历史成功',quote);
    assert.equal(pair.ready,false);
    assert.equal(pair.link,true);
    const verified = run(state,'2',joined).state;
    assert.equal(view(verified).groups[0].ready,true);
    assert.equal(view(run(verified,'3',quote).state).groups[0].ready,true);
  }
});

test('discussion, actual attempt, interruption, failure and temporary lotus do not collapse into stable fusion', () => {
  let state;
  for (const [i,line] of [
    '林岚研究'+pair+'能否共存。','林岚开始尝试融合'+pair+'。',
    '林岚中断了'+pair+'的融合。','林岚尝试融合'+pair+'失败，遭到反噬。',
    '林岚借用火山石焰与九幽金祖火成功凝成佛怒火莲。'
  ].entries()) state = run(state,String(i),line).state;
  const model = view(state);
  assert.deepEqual(model.groups[0].events.map(e=>e.result),['study','attempt','interrupted','failed','temporary']);
  assert.equal(model.groups[0].status,'临时合招');
  assert.equal(model.groups[0].link,true);
  assert.equal(model.fires[17].usable,false);
  assert.equal(model.method.learned,false);
  const triple = view(run(state,'6','林岚成功将火山石焰、骨灵冷火与九幽金祖火融合。').state);
  assert.deepEqual(triple.groups.map(g=>g.members).sort((a,b)=>a.length-b.length),[[7,17],[7,11,17]]);
  assert.equal(triple.groups.find(g=>g.members.length===3).status,'历史成功');
});
test('only verified forms permit actions, borrowing is scoped to explicit permission and the current turn', () => {
  const state = own(null,7);
  for (const form of ['','的残留气息','的痕迹']) assert.equal(view(own(state,17,form)).fires[17].usable,false);
  const gifted = view(state,{skills:[{name:'火山石焰',type:'火'}]});
  assert.ok(gifted.fires[17].gift);
  assert.equal(gifted.fires[17].usable,false);
  const loan = run(state,'3','林岚获准在本场借用火山石焰子火进行融合。','borrow',[17]).state;
  assert.equal(view(loan,{},'3').fires[17].usable,true);
  assert.equal(view(loan,{},'4').fires[17].usable,false);
  assert.notEqual(loan.records[17].stage,'owned');
  assert.equal(view(run(state,'4','林岚获准借用火山石焰子火炼药。','borrow',[17]).state,{},'4').fires[17].usable,false);
});
test('method source and witnessed evolution are separate, with unknown grades preserved', () => {
  const legacy = {talents:['l2'],inventory:[{name:'焚诀残卷'}]};
  assert.equal(view(null,legacy).method.inherited,true);
  assert.equal(view(null,legacy).method.grade,'');
  assert.equal(view(null,{inventory:legacy.inventory,skills:[{name:'焚决',learned:false}]}).method.learned,false);
  const custom = {skills:[{name:'焚诀',type:'功',grade:'黄',desc:'自定义功法'}]};
  assert.equal(view(null,custom).method.grade,'黄');
  const line = '林岚的焚决在炼化九幽金祖火后从黄阶高级进化为玄阶低级。';
  const one = run(null,'1',line,'fenjue',[7,undefined]);
  const next = run(one.state,'1',line,'fenjue');
  assert.deepEqual(next.changes,[]);
  const method = view(next.state,custom).method;
  assert.equal(method.history.length,1);
  assert.equal(method.history[0].before,'黄阶高级');
  assert.equal(method.grade,'玄阶低级');
  assert.deepEqual(method.history[0].members,[7]);
  assert.equal(custom.skills[0].grade,'黄');
  const unknown = run(next.state,'2','林岚的焚诀再次成功进化。','fenjue',[undefined],{after:'天阶'});
  assert.equal(view(unknown.state,custom).method.grade,'');
  assert.equal(view(unknown.state).method.history.length,2);
  for(const text of ['林岚听说焚诀进化为地阶。','林岚拿到了焚诀秘籍。','林岚的焚诀尚未进化。','林岚看见药老的焚诀进化为天阶。','林岚的焚诀有望进化为天阶。','林岚的焚诀进化仍需时日。','林岚的焚诀进化为天阶只是设想。',
    '林岚的焚诀进阶条件已经齐备。','林岚修炼焚决的计划落空。','林岚习得焚诀的消息是假的。']) {
    assert.equal(view(run(null,'3',text,'fenjue',[undefined]).state).method.learned,false,text);
  }
  assert.equal(view(run(null,'4','林岚已经习得焚决。','fenjue',[undefined]).state).method.learned,true);
});
test('coexistence, directional absorption and research remain independent of fusion and grade', () => {
  let state = run(null,'1','林岚让九幽金祖火与火山石焰稳定共存。','relation').state;
  state = run(state,'2','林岚以火山石焰成功吞噬九幽金祖火。','swallow').state;
  state = run(state,'3','林岚研究九幽金祖火与火山石焰凝成佛怒火莲的办法。','lotus').state;
  const model = view(state);
  assert.deepEqual(model.groups[0].events.map(e=>e.result),['coexist','swallowed','study']);
  assert.deepEqual(model.groups[0].events[1].order,[17,7]);
  assert.equal(model.groups[0].link,false);
  assert.equal(model.method.grade,'');
});
test('explicit advances reach the refinement page without changing an inherited method or inventing skill data', () => {
  const refine = require('../assets/js/flame-refinement.js');
  const check = p=>refine.assess(catalog[18],p).checks.find(c=>c.name==='焚诀');
  assert.equal(check({talents:['l2']}).status,'焚决传承');
  const player = {name:playerName,skills:[],flameChronicle:run(null,'1',
    '林岚的焚诀由黄阶高级进化到了玄阶低级。','fenjue',[undefined]).state};
  assert.match(check(player).detail,/玄阶低级/);
  assert.deepEqual(player.skills,[]);
  assert.match(core.context(player.flameChronicle,catalog,player),/玄阶低级/);
});

test('recent clues do not evict achievements, weaken ownership or flood the next prompt', () => {
  let state = run(own(own(null,7),17),'0',joined).state;
  for(let i=0;i<26;i++)state=run(state,String(i),'据说九幽金祖火有线索第'+i+'条。','clue',[7],{source:'rumor',stage:'heard'}).state;
  assert.equal(view(state).groups[0].status,'当前可用');
  assert.ok(!core.context(state,catalog).includes('线索第1条'));
  assert.equal(view(null).groups.length,0);
});
