const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const C = require('../assets/js/cultivation-core.js');
const S = require('../assets/js/summary-core.js');

function fixture(realm = '斗之气·三段') {
  return { player: { name: '旅人', realm, condition: '轻伤', inventory: [{ name: '干粮', qty: 2 }] },
    economy: { gold: 40, silver: 7, spiritStones: 0 },
    gameTime: { era: '开局纪年', year: 1, month: 12, day: 30, hour: 23, minute: 30, totalHours: 5 } };
}
let seq = 0;
function act(context, type, extra = {}) {
  return C.transition(context, { type, id: 'action-' + ++seq, expectedRevision: C.read(context.player).revision, ...extra });
}
function prepared(realm) {
  const context = fixture(realm);
  context.player = C.setMode(C.awardXP(context.player, { id: 'commission-1', amount: 12, source: '乌坦委托' }), 'rules');
  return context;
}

test('old saves remain free narrative and mode selection preserves realm, resources and progress', () => {
  const old = fixture(), original = structuredClone(old);
  assert.equal(C.read(old.player).mode, 'free');
  assert.equal(old.player.cultivation, undefined);
  const rules = act(old, 'mode', { mode: 'rules' });
  assert.equal(rules.player.realm, old.player.realm);
  assert.equal(rules.player.cultivation.xp, 0);
  assert.deepEqual(rules.economy, old.economy);
  assert.deepEqual(rules.gameTime, old.gameTime);
  assert.deepEqual(old, original);
  const free = act(rules, 'mode', { mode: 'free' });
  assert.equal(free.player.realm, old.player.realm);
  assert.throws(() => act(free, 'train'), /规则修炼/);
  assert.throws(() => C.setMode(old.player, 'automatic'), /选择/);
});

test('new commissions only write the reward ledger and preserve legacy progress after a story change', () => {
  const reward = {id:'reward',amount:6};
  const fresh = C.awardXP(fixture().player,reward);
  assert.deepEqual(Object.keys(fresh.cultivation).sort(),['awards','revision','version','xp']);
  const legacy = {mode:'rules',progress:95,progressRealm:'douqi-3',receipts:['old-action']};
  const next = C.awardXP({...fresh,realm:'斗师',cultivation:legacy},reward);
  for (const [key,value] of Object.entries(legacy)) assert.deepEqual(next.cultivation[key],value);
  assert.equal(next.realm,'斗师');
  assert.equal(next.cultivation.xp,6);
});

test('a commission reward is credited exactly once in either mode and survives serialization', () => {
  for (const mode of ['free', 'rules']) {
    let player = C.setMode(fixture().player, mode);
    const reward = { id: 'wutan-commission-1-attempt-1-reward', amount: 6, source: '乌坦行旅' };
    player = C.awardXP(player, reward);
    const once = structuredClone(player);
    player = C.awardXP(JSON.parse(JSON.stringify(player)), { ...reward, amount: 9999 });
    assert.deepEqual(player, once);
    assert.equal(C.read(player).xp, 6);
    assert.equal(player.realm, '斗之气·三段');
  }
  assert.throws(() => C.awardXP(fixture().player, { id: 'bad', amount: -1 }), /无效/);
});

test('training spends gold, XP and time once, then a full cycle advances precisely one stage', () => {
  let current = prepared();
  const before = structuredClone(current);
  const request = { type: 'train', id: 'once', expectedRevision: C.read(current.player).revision };
  current = C.transition(current, request);
  assert.equal(current.player.cultivation.progress, 25);
  assert.equal(current.player.cultivation.xp, 9);
  assert.equal(current.economy.gold, 38);
  assert.equal(current.economy.silver, 7);
  assert.deepEqual(current.gameTime, { era: '开局纪年', year: 2, month: 1, day: 1, hour: 1, minute: 30, totalHours: 7 });
  const duplicate = C.transition(current, request);
  assert.equal(duplicate.changed, false);
  assert.deepEqual(duplicate.player, current.player);
  assert.deepEqual(duplicate.economy, current.economy);
  assert.deepEqual(duplicate.gameTime, current.gameTime);
  for (let i = 0; i < 3; i++) current = act(current, 'train');
  assert.equal(current.player.realm, '斗之气·三段');
  assert.equal(current.player.cultivation.progress, 100);
  assert.equal(current.economy.gold, 32);
  assert.equal(current.player.cultivation.xp, 0);
  assert.throws(() => act(current, 'train'), /突破/);
  const breakRequest = { type: 'breakthrough', id: 'break-once', expectedRevision: C.read(current.player).revision };
  const next = C.transition(current, breakRequest);
  assert.equal(next.player.realm, '斗之气·四段');
  assert.equal(next.player.cultivation.progress, 0);
  assert.deepEqual(next.economy, current.economy);
  assert.deepEqual(next.gameTime, current.gameTime);
  assert.equal(C.transition(next, breakRequest).changed, false);
  assert.throws(() => act(next, 'breakthrough'), /尚未达到/);
  assert.deepEqual(prepared().player, before.player);
});

test('training preview uses the current life and stops at the threshold or realm limit', () => {
  const context = prepared();
  context.player.talents = ['e2'];
  assert.equal(C.status(context.player).nextGain, 32.5);
  context.player.cultivation.progress = 95;
  const gain = C.status(context.player).nextGain;
  const result = act(context, 'train');
  assert.equal(gain, 5);
  assert.equal(result.player.cultivation.progress, 95 + gain);
  assert.equal(C.status(result.player).nextGain, 0);
  assert.equal(C.status(fixture('斗者·一星').player).nextGain, 0);
});

test('insufficient resources, stale requests and invalid time do not change any input state', () => {
  for (const change of [context => { context.economy.gold = 1; }, context => { context.player.cultivation.xp = 2; }, context => { context.gameTime.month = 20; }]) {
    const context = prepared(); change(context);
    const before = structuredClone(context);
    assert.throws(() => act(context, 'train'), /不足|时间无效/);
    assert.deepEqual(context, before);
  }
  const context = prepared(), before = structuredClone(context);
  assert.throws(() => act(context, 'train', { expectedRevision: -1 }), /已变化/);
  assert.deepEqual(context, before);
});

test('ninth stage reaches fighter one star, and higher or ambiguous old realms are preserved', () => {
  let context = prepared('斗之气 九段');
  for (let i = 0; i < 4; i++) context = act(context, 'train');
  context = act(context, 'breakthrough');
  assert.equal(context.player.realm, '斗者·一星');
  assert.match(C.status(context.player, context.economy).reason, /终点/);
  for (const realm of ['斗者·一星', '斗师九星', '斗圣', '未知境界', '斗之气', '斗之气·十段', '据说斗之气三段']) {
    const original = prepared(realm), before = structuredClone(original);
    assert.throws(() => act(original, 'train'), /范围|终点/);
    assert.throws(() => act(original, 'breakthrough'), /范围|终点/);
    assert.equal(C.setMode(original.player, 'free').realm, realm);
    assert.deepEqual(original, before);
  }
  for (const realm of ['斗之气一段', '斗之气·3段', '斗之气 九段']) assert.equal(C.realmInfo(realm).supported, true);
});

test('switching modes does not refill XP or progress and progress cannot follow a changed realm', () => {
  let context = act(prepared(), 'train');
  const original = structuredClone(context);
  context = act(act(context, 'mode', { mode: 'free' }), 'mode', { mode: 'rules' });
  assert.equal(context.player.cultivation.progress, 25);
  assert.equal(context.player.cultivation.xp, 9);
  assert.deepEqual(context.economy, original.economy);
  assert.deepEqual(context.gameTime, original.gameTime);
  context.player = C.setMode(context.player, 'free');
  context.player.realm = '斗之气·五段';
  context.player = C.setMode(context.player, 'rules');
  assert.equal(context.player.cultivation.progress, 0);
  assert.equal(context.player.cultivation.xp, 9);
  assert.equal(context.player.realm, '斗之气·五段');
});

test('a legacy mode flag cannot block an evidenced realm, injury, soul change or manual correction', () => {
  const player = prepared().player;
  const updates = [
    { field: 'realm', value: '斗圣', evidence: '你的斗气境界为斗圣，突破已经完成。' },
    { field: 'condition', value: '右臂轻伤', evidence: '你的身体状态为右臂轻伤，尚需休息。' },
    { field: 'soulRealm', value: '灵境', evidence: '你的灵魂境界为灵境，已有明确感应。' }
  ];
  const body = updates.map(row => row.evidence).join('\n');
  const result = S.apply(player, updates, { body });
  assert.equal(result.player.realm, '斗圣');
  assert.equal(result.player.condition, '右臂轻伤');
  assert.equal(result.player.soulRealm, '灵境');
  assert.deepEqual(result.changes, ['realm', 'condition', 'soulRealm']);
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.player.cultivation, player.cultivation);
  assert.throws(() => S.edit(player, {type:'correct',field:'realm',value:'斗帝',reason:''}), /依据/);
  const corrected = S.edit(player, {type:'correct',field:'realm',value:'斗帝',reason:'正文已核对'});
  assert.equal(corrected.realm, '斗帝');
  assert.deepEqual(corrected.cultivation, player.cultivation);
  assert.equal(S.edit(player, { type: 'correct', field: 'condition', value: '右臂轻伤', reason: '已核对伤势' }).condition, '右臂轻伤');
  const free = C.setMode(player, 'free');
  assert.equal(S.apply(free, updates, { body }).player.realm, '斗圣');
  assert.equal(S.edit(free, { type: 'correct', field: 'realm', value: '斗师', reason: '明确记录' }).realm, '斗师');
});

test('final player protection blocks mode, reward and realm injection without dropping narrative facts', () => {
  const before = prepared().player;
  before.wutanJourney = { revision: 2, commission: { status: 'active' } };
  const injected = { ...structuredClone(before), realm: '斗帝', cultivation: { mode: 'free', xp: 999999 },
    wutanJourney: { revision: 999 }, condition: '擦伤', soulRealm: '灵境', skills: [{ name: '吐纳术' }] };
  const result = C.protectPlayer(before, injected);
  assert.equal(result.realm, before.realm);
  assert.deepEqual(result.cultivation, before.cultivation);
  assert.deepEqual(result.wutanJourney, before.wutanJourney);
  assert.equal(result.condition, '擦伤');
  assert.equal(result.soulRealm, '灵境');
  assert.deepEqual(result.skills, injected.skills);
  const old = fixture().player;
  const free = C.protectPlayer(old, injected);
  assert.equal(free.realm, old.realm);
  assert.equal(C.protectPlayer(before, injected, '斗师').realm, '斗师');
  assert.equal(free.cultivation, undefined);
  assert.equal(free.wutanJourney, undefined);
  assert.equal(C.context(before), '【委托历练】12 点。');
  assert.equal(C.context(old), '');
  assert.doesNotMatch(C.context(before) + C.protocol, /自由叙事|规则修炼|进展|突破按钮/);
});

test('the overview has no training controls even for old saves with enough progress', () => {
  const sandbox = {
    GameState:{player:{...prepared().player,realm:'<img src=x onerror=1>'}}, SummaryCore:S,
    WorldState:{},Economy:{gold:40},TavernCore:require('../assets/js/tavern-core.js'),
    document:{getElementById:()=>null}
  };
  sandbox.GameState.player.cultivation.progress = 100;
  const body = {}, original = JSON.stringify(sandbox.GameState);
  vm.runInNewContext(fs.readFileSync(require.resolve('../assets/js/summary-ui.js'),'utf8'),sandbox);
  sandbox.SummaryUI.render(body);
  assert.match(body.innerHTML,/&lt;img/);
  assert.doesNotMatch(body.innerHTML,/cultivation-|修炼两小时|自由叙事|规则修炼|手动突破|<img/);
  assert.match(body.innerHTML,/sum-correct-field/);
  assert.equal(JSON.stringify(sandbox.GameState),original);
});

test('repeated or stale story updates cannot spend resources or duplicate a confirmed change', () => {
  const player = prepared().player, original = structuredClone(player);
  const evidence = '你的斗气境界已经提升至斗师。';
  const row = {field:'realm',value:'斗师',evidence};
  const stale = S.apply(player,[row],{body:'你坐下来凝神静气。'});
  assert.deepEqual(stale.player,original);
  assert.equal(stale.errors.length,1);
  const once = S.apply(player,[row],{body:evidence});
  const repeated = S.apply(once.player,[row],{body:evidence});
  assert.deepEqual(once.changes,['realm']);
  assert.deepEqual(repeated.changes,[]);
  assert.deepEqual(repeated.player,once.player);
  assert.deepEqual(repeated.player.cultivation,original.cultivation);
  assert.equal(repeated.player.summaryLedger.facts.length,1);
  assert.deepEqual(player,original);
});

test('a cropped quote cannot turn a hypothetical, illusion or incomplete rank into a breakthrough', () => {
  const cases = [
    ['若你突破至斗圣，便能开辟空间。','你突破至斗圣，便能开辟空间。','斗圣'],
    ['倘若有朝一日，你突破至斗圣，便能开辟空间。','你突破至斗圣','斗圣'],
    ['你突破至斗尊，随即发现这只是幻觉。','你突破至斗尊，随即发现这只是幻觉。','斗尊'],
    ['梦中，你突破至斗尊。','你突破至斗尊。','斗尊'],
    ['你突破至斗尊了吗？','你突破至斗尊','斗尊'],
    ['你突破至斗尊九星。','你突破至斗尊','斗尊'],
    ['你突破至斗尊，气息只维持了一瞬。','你突破至斗尊','斗尊'],
    ['林云舟突破至斗尊。','云舟突破至斗尊。','斗尊']
  ];
  for(const mode of ['free','rules']) {
    const player = {...prepared().player,name:'云舟'};
    player.cultivation.mode = mode;
    for(const [body,evidence,value] of cases) {
      const next = S.apply(player,[{field:'realm',value,evidence}],{body});
      assert.deepEqual(next.player,player,body);
      assert.equal(next.errors.length,1,body);
    }
  }
});

test('completed narrative breakthroughs are recorded independently of the old training balance', () => {
  for (const cultivation of [undefined,{mode:'rules',xp:0,progress:0}]) {
    const player = {name:'云舟',realm:'斗宗九星',...(cultivation && {cultivation})};
    for (const evidence of ['你一举突破到了斗尊。','云舟终于一举晋入斗尊！','你已从斗宗九星突破至斗尊。']) {
      const next = S.apply(player,[{field:'realm',value:'斗尊',evidence}],{body:'雷声渐息，'+evidence});
      assert.equal(next.player.realm,'斗尊',evidence);
      assert.deepEqual(next.player.cultivation,cultivation);
      assert.deepEqual(next.changes,['realm']);
    }
  }
});

test('a real breakthrough can follow a simile or hypothetical in a separate sentence', () => {
  const player={name:'云舟',realm:'斗者'};
  const evidence='你一举突破至斗师。';
  const body='若要再进一星，还得闭关。斗气宛若潮水般奔涌，你一举突破至斗师。';
  const next=S.apply(player,[{field:'realm',value:'斗师',evidence}],{body});
  assert.equal(next.player.realm,'斗师');
});

test('a Douqi rank must not replace the independent soul realm when a reply mixes both fields', () => {
  const player={name:'云舟',realm:'斗者',soulRealm:'灵境'};
  const updates=[
    {field:'realm',value:'斗师',evidence:'你的斗气境界已稳固在斗师。'},
    {field:'soulRealm',value:'斗皇',evidence:'你的灵魂境界已稳固在斗皇。'}
  ];
  const next=S.apply(player,updates,{body:updates.map(row=>row.evidence).join('')});
  assert.equal(next.player.realm,'斗师');
  assert.equal(next.player.soulRealm,'灵境');
  assert.deepEqual(next.changes,['realm']);
  assert.equal(next.errors.length,1);
});
