const {test} = require('node:test');
const assert = require('node:assert/strict');
const archive = require('../assets/js/flame-archive.js');
const core = require('../assets/js/flame-core.js');
const refinement = require('../assets/js/flame-refinement.js');

const catalog = Object.entries(archive).map(([rank, entry]) => ({rank:Number(rank), name:entry.name}));
const traveler = {
  name:'林岚', realm:'斗师', soulRealm:'凡境', condition:'轻伤', skills:[{name:'焚诀'}],
  inventory:[{name:'血莲丹', qty:1}], relationships:[{name:'白老', relation:'恩师'}]
};
function update(player, evidence, stage, options = {}) {
  const rank = options.rank || 19;
  const turn = String((player.flameChronicle?.records[rank]?.events.length || 0) + 1);
  const change = {rank, stage, evidence, source:'confirmed', ...options};
  const result = core.apply(player.flameChronicle, [change], {catalog, playerName:player.name, body:evidence, turn, time:`第${turn}日`});
  assert.deepEqual(result.errors, []);
  return {...player, flameChronicle:result.state};
}
const assess = (player, rank = 19, world = {}) => refinement.assess(catalog[rank-1], player, world);
const find = (model, name) => model.checks.find(check => check.name === name);
const options = model => model.actions.map(action => action.label);

test('each rank has its own focus; neither reference material nor a solved case supplies a fire', () => {
  const models = catalog.map(flame => assess({flameCase:{answer:2}}, flame.rank));
  assert.equal(models.length, 23);
  assert.equal(new Set(models.map(model => model.focus)).size, 23);
  for (const model of models) {
    assert.ok(model.focus);
    assert.equal(model.risk, '暂难判断');
    assert.equal(model.history.length, 0);
    assert.ok(!options(model).includes('冒险尝试'));
    if (model.rank !== 19) assert.equal(find(model, '纳灵'), undefined);
  }
  assert.match(models[0].focus, /万火|汇聚/);
  assert.match(models[2].focus, /幻境.*意志/);
  assert.match(models[10].focus, /极寒.*炽热/);
  assert.match(models[13].focus, /成熟.*幼生/);
  assert.match(models[19].focus, /毒/);
  assert.match(models[15].focus, /未知|有限|不详/);
});

test('lotus reference separates actual skills, supplies, injuries, soul and protection; drafts are read only', () => {
  const player = update(traveler, '向导听说青莲地心火在山中。', 'heard', {source:'told'});
  const original = structuredClone(player);
  const model = assess(player);
  assert.equal(find(model, '焚诀').status, '已习得');
  assert.equal(find(model, '血莲丹').status, '持有 ×1');
  for (const name of ['冰灵寒泉', '纳灵']) assert.equal(find(model, name).status, '未在行囊找到');
  for (const name of ['灵魂状态', '经脉', '炼化环境', '护法']) assert.equal(find(model, name).status, '待核实');
  assert.equal(model.risk, '暂难判断');
  assert.match(model.warnings.join(''), /轻伤/);
  assert.match(options(model)[0], /查证/);
  for (const label of ['搜集材料', '寻求护法', '寻找炼化环境']) assert.ok(options(model).includes(label));
  const draft = refinement.draft(model, 'materials');
  for (const word of ['青莲地心火','焚诀','血莲丹','冰灵寒泉','纳灵','轻伤','暂难判断','护法']) assert.ok(draft.includes(word), word);
  assert.equal(refinement.draft(model, 'attempt'), '');
  assert.deepEqual(player, original);
});

test('the bag and preparation exclude sealed supplies until they can be used', () => {
  const use = require('../assets/js/flame-use.js');
  const sealed = {name:'血莲丹', qty:2, status:'已封存'};
  const player = {...traveler, inventory:[sealed]};
  const check = find(assess(player), '血莲丹');
  assert.equal(check.tone, 'gap');
  assert.match(check.status, /解封/);
  assert.match(use.itemInfo(sealed).reason, /解封/);
  assert.doesNotMatch(use.itemInfo(sealed).reason, /控火/);
  player.inventory.push({name:'血莲丹', qty:1});
  assert.equal(find(assess(player), '血莲丹').status, '持有 ×1');
});

test('recipes, invalid quantities, manuals and a gift skill are not prerequisites or ownership', () => {
  const model = assess({...traveler, skills:[{name:'青莲地心火', type:'火'}, {name:'焚诀', learned:false}], inventory:[
    {name:'焚诀', qty:1}, {name:'血莲丹', qty:0}, {name:'血莲丹丹方', qty:2}, {name:'血莲丹', qty:2, category:'丹方'},
    {name:'纳灵残页', qty:8}, {name:'纳灵', qty:-1}, {name:'纳灵', qty:3, type:'线索'}, {name:'纳灵', qty:'未知'},
    {name:'冰灵寒泉', qty:1}, {name:'冰灵寒泉', qty:'2'}, {name:'冰灵寒泉', qty:0.5}, {name:'冰心丹', qty:1}
  ]});
  assert.notEqual(find(model, '焚诀').status, '已习得');
  assert.match(find(model, '焚诀').detail, /秘籍|行囊/);
  assert.equal(find(model, '血莲丹').status, '数量不足');
  assert.equal(find(model, '纳灵').status, '待核实');
  assert.equal(find(model, '冰灵寒泉').status, '持有 ×3');
  assert.equal(model.stage, 'unknown');
  assert.ok(model.gift);
  assert.deepEqual(model.history, []);
});

test('contact, form, control and present access are separate; no attempt from a trace or borrowed strength', () => {
  for (const [evidence, stage] of [
    ['林岚发现了青莲地心火的痕迹。','traced'], ['林岚接触到青莲地心火的残留气息。','contact'],
    ['林岚接触到借来的青莲地心火。','contact'], ['林岚接触到青莲地心火。','contact'],
    ['林岚亲眼见到青莲地心火本体。','contact'], ['林岚发现了青莲地心火本体的画像。','contact']
  ]) {
    const model = assess(update(traveler, evidence, stage));
    assert.ok(!options(model).includes('冒险尝试'), evidence);
    assert.ok(!options(model).includes('暂时封存'));
  }
  const contact = update(traveler, '林岚接触到了青莲地心火的本体。', 'contact');
  const model = assess(contact);
  assert.equal(model.form, '本体');
  assert.ok(options(model).includes('冒险尝试'));
  assert.ok(options(model).includes('询问封存方法'));
  assert.match(refinement.draft(model, 'attempt'), /失败/);
  const controlled = update(contact, '林岚已暂时控制住青莲地心火本体。', 'contact');
  assert.ok(options(assess(controlled)).includes('暂时封存'));
  assert.ok(!options(assess(update(traveler, '林岚接触到了帝炎的本体。', 'contact', {rank:1}), 1)).includes('冒险尝试'));
});

test('confirmed alternatives, location and actual assistance are evidence, not permanent guarantees', () => {
  const player = update(traveler, '林岚在石室接触到青莲地心火本体，已用寒玉替代冰灵寒泉，石室已布好隔火阵，白老正在为林岚护法。', 'contact', {place:'石室'});
  const model = assess(player, 19, {specificSpot:'石室'});
  assert.equal(find(model, '冰灵寒泉').status, '已有替代方案');
  assert.equal(find(model, '炼化环境').status, '已有记录');
  assert.equal(find(model, '护法').status, '已有记录');
  const moved = assess(player, 19, {specificSpot:'客栈'});
  assert.equal(find(moved, '炼化环境').status, '待核实');
  assert.equal(find(moved, '护法').status, '待核实');
  assert.ok(!options(moved).includes('冒险尝试'));
  const rumor = assess(update(traveler, '据说林岚在石室接触到青莲地心火本体，已用寒玉替代冰灵寒泉，白老正在为林岚护法。', 'heard', {source:'rumor'}), 19, {specificSpot:'石室'});
  assert.equal(find(rumor, '冰灵寒泉').status, '未在行囊找到');
  assert.equal(find(rumor, '护法').status, '待核实');
});

test('a plan is not an attempt; interrupted, failed, successful and lost outcomes survive reload in order', () => {
  let player = update(traveler, '林岚打算尝试炼化青莲地心火。', 'attempt');
  assert.equal(assess(player).history.length, 0);
  player = update(player, '林岚开始炼化青莲地心火本体。', 'attempt');
  player = update(player, '林岚中断了炼化青莲地心火本体的尝试。', 'attempt');
  player = update(player, '林岚尝试炼化青莲地心火失败，原因是经脉受损，消耗了血莲丹，火种脱离控制。', 'failed');
  const failed = assess(player);
  assert.match(options(failed).join(''), /复盘.*重新筹备/);
  assert.ok(!options(failed).includes('冒险尝试'));
  assert.match(failed.history.at(-1).cause, /经脉受损/);
  assert.match(failed.history.at(-1).cost, /消耗了血莲丹.*火种脱离/);
  assert.doesNotMatch(failed.history.at(-1).cost, /原因是/);
  player = update(player, '林岚成功收服了青莲地心火。', 'owned', {holder:'林岚'});
  const owned = assess(player);
  assert.match(options(owned)[0], /回看/);
  assert.ok(!options(owned).includes('冒险尝试'));
  assert.equal(owned.history.at(-1).cost, '待核实');
  player = update(player, '林岚失去了青莲地心火。', 'lost');
  const lost = assess(JSON.parse(JSON.stringify(player)));
  assert.deepEqual(lost.history.map(row => row.label), ['开始尝试','尝试中断','尝试失败','成功收服','已失去']);
  assert.equal(lost.history.at(-1).time, '第6日');
  assert.equal(lost.holder, '尚未确认');
  assert.ok(!options(lost).includes('冒险尝试'));
  assert.deepEqual(player.inventory, traveler.inventory);
  assert.deepEqual(player.skills, traveler.skills);
});

test('the outcome of a child flame is never presented as acquiring the parent', () => {
  const child = update(traveler, '林岚成功收服了青莲地心火的子火。', 'owned', {holder:'林岚'});
  const model = assess(child);
  assert.notEqual(model.stage, 'owned');
  assert.equal(model.form, '子火');
  assert.equal(model.history.at(-1).label, '仅收服子火');
  assert.equal(model.holder, '尚未确认');
  assert.ok(!options(model).includes('冒险尝试'));
  const young = assess(update(traveler, '林岚接触到了陨落心炎的幼生火种。', 'contact', {rank:14}), 14);
  assert.equal(young.form, '幼生火种');
  assert.match(refinement.draft(young, 'attempt'), /幼生火种/);
});

test('review groups repeated claims within a turn but retains evidence and unrelated life events', () => {
  const first = '林岚尝试炼化青莲地心火失败。';
  const second = '林岚收服青莲地心火失败，消耗了一枚血莲丹。';
  const updates = [first, second, first].map(evidence => ({rank:19, stage:'failed', evidence, kind:'failure', source:'confirmed'}));
  const {state} = core.apply(null, updates, {turn:'turn-1', body:first+second, playerName:traveler.name, catalog});
  const player = {...traveler, flameChronicle:state};
  const history = assess(player).history;
  assert.equal(history.length, 1);
  assert.match(history[0].evidence, /尝试炼化/);
  assert.match(history[0].cost, /消耗了一枚血莲丹/);
  const another = update(player, first, 'failed');
  assert.equal(assess(another).history.length, 2);
  assert.equal(assess({...traveler,flameChronicle:{records:{19:{stage:'owned',holder:'林岚'}}}}).history.length, 0);
});

test('known dangers and missing evidence stay distinct when preparation is strong or stale', () => {
  const stocked = {...traveler, condition:'肉身完好，经脉通畅，灵魂无恙', inventory:['血莲丹','冰灵寒泉','纳灵'].map(name => ({name,qty:1}))};
  const world = {specificSpot:'石室'};
  const proof = '林岚已控制住青莲地心火本体，石室已布好隔火阵，白老正在为林岚护法。';
  const ready = update(stocked, proof, 'contact', {place:'石室'});
  const model = assess(ready, 19, world);
  assert.equal(model.risk, '仍须谨慎');
  assert.equal(assess({...ready,condition:'肉身轻伤，经脉通畅，灵魂无恙'}, 19, world).risk, '风险较高');
  const changed = update(ready, '林岚仍在接触青莲地心火本体，白老已离开石室，隔火阵已经损毁。', 'contact', {place:'石室'});
  const current = assess(changed, 19, world);
  for (const name of ['护法','炼化环境']) assert.equal(find(current, name).status, '待核实');
  assert.equal(current.controlled, false);
  assert.equal(find(assess({...stocked,skills:[{name:'焚诀',type:'秘籍'}]}), '焚诀').status, '待核实');
});

test('personal failures do not inherit injuries from an observer, an old rumor or a hypothetical', () => {
  for (const evidence of ['林岚目睹萧炎尝试炼化青莲地心火失败。', '林岚尚未开始炼化青莲地心火。',
    '林岚想尝试炼化青莲地心火。','长老说，林岚已经成功收服青莲地心火。']) {
    assert.equal(assess(update(traveler, evidence, 'failed', {kind:'failure'})).history.length, 0);
  }
  const failed = assess(update(traveler, '林岚尝试炼化青莲地心火失败，未受伤，未消耗血莲丹。', 'failed'));
  assert.equal(failed.history.at(-1).cost, '待核实');
  assert.equal(failed.history.at(-1).cause, '待核实');
});

test('separate reasons, consequences, and actual interruptions are not promises of a later success', () => {
  const failure = '林岚尝试炼化青莲地心火，因魂力不足而失败，经脉灼伤，耗尽了冰灵寒泉。';
  const model = assess(update(traveler, failure, 'failed'));
  assert.equal(model.stage, 'failed');
  assert.equal(model.history[0].cause, '魂力不足');
  assert.equal(model.history[0].cost, '经脉灼伤，耗尽了冰灵寒泉');
  const interruption = assess(update(traveler, '林岚开始炼化青莲地心火，因外敌侵入而中断。','attempt'));
  assert.equal(interruption.history[0].label, '尝试中断');
  assert.equal(interruption.history[0].cause, '外敌侵入');
  assert.ok(!options(interruption).includes('冒险尝试'));
});

test('rumored, historical and present holders are not interchangeable evidence', () => {
  const rumor = update(traveler, '据说药师持有青莲地心火。','heard',{source:'rumor',holder:'药师'});
  assert.equal(assess(rumor).holder,'尚未确认');
  assert.match(assess(rumor).lead, /传闻.*药师/);
  const past = update(rumor, '药师曾经持有青莲地心火。','heard',{holder:'药师'});
  assert.match(assess(past).lead, /历史.*药师/);
  const current = update(past, '药师持有青莲地心火。','heard',{holder:'药师'});
  assert.equal(assess(current).holder,'药师');
  assert.equal(assess(current).lead,'');
  assert.ok(!options(assess(update(current, '林岚接触到了青莲地心火的本体。','contact'))).includes('冒险尝试'));
  assert.equal(assess(update(traveler, '林岚借用了青莲地心火。','contact')).form,'借用力量');
  assert.equal(assess(update(traveler, '林岚接触到了青莲地心火的残留痕迹。','contact')).form,'残留痕迹');
});

test('a place-bound protection record may supplement contact, but is never supplied by a relationship alone', () => {
  const world = {location:'山谷',specificSpot:'石室'};
  const contact = update(traveler, '林岚在石室接触到青莲地心火本体。','contact',{place:'石室'});
  const next = update(contact, '林岚为炼化青莲地心火已用冰晶替代冰灵寒泉，石室已设下隔火阵，白老正在为林岚护法。','contact',{place:'石室'});
  const model = assess(next, 19, world);
  assert.equal(find(model,'冰灵寒泉').status,'已有替代方案');
  assert.equal(find(model,'护法').status,'已有记录');
  assert.equal(find(model,'炼化环境').status,'已有记录');
  assert.match(refinement.draft(model,'materials'),/冰晶/);
  const later = update(next,'林岚为炼化青莲地心火留在石室，白老已离开石室，隔火阵已被撤去。','contact',{place:'石室'});
  assert.equal(find(assess(later,19,world),'护法').status,'待核实');
  assert.equal(find(assess(later,19,world),'炼化环境').status,'待核实');
});

test('a dangerous site and absent guard remain visible even with incomplete information', () => {
  const healthy = {...traveler, condition:'肉身无伤，经脉无损，灵魂无异常'};
  const player = update(healthy,'林岚在石室接触到青莲地心火本体，岩浆暴涨，无人护法。','contact',{place:'石室'});
  const model = assess(player,19,{specificSpot:'石室'});
  assert.equal(find(model,'炼化环境').status, '有危险');
  assert.equal(find(model,'护法').status, '无人护法');
  assert.match(model.warnings.join(''), /岩浆暴涨.*撤离.*无人护法/);
  assert.ok(!options(model).includes('调养伤势'));
});
