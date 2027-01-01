const {test}=require('node:test'),assert=require('node:assert/strict'),F=require('../assets/js/flame-core.js');
const catalog=[{rank:19,name:'青莲地心火'},{rank:11,name:'骨灵冷火'}],nodes=[{id:'lotus',name:'岩浆洞穴'}];
const apply=(u,options={})=>F.apply(null,[u],{catalog,nodes,known:['lotus'],body:u.evidence,time:'1年3月1日',turn:'one',playerName:'测试旅人',...options});
test('flame parsing hides split and malformed metadata without destroying narrative',()=>{assert.equal(F.visible('正文<flame_updates>[{}]'),'正文');assert.equal(F.extract('正文<flame_updates>bad</flame_updates>').cleaned,'正文');assert.equal(F.extract('正文<flame_updates>[]').errors.length,1);});
test('only literal visible evidence naming the selected fire is accepted',()=>{const u={rank:19,evidence:'青莲地心火出现了。',stage:'heard'};assert.equal(apply(u,{body:'<thinking>'+u.evidence+'</thinking>平静的一天。'}).changes.length,0);assert.equal(apply({...u,rank:11}).changes.length,0);assert.equal(apply(u).changes.length,1);});
test('rumors, historical claims and another holder never grant player ownership',()=>{for(const evidence of ['据说测试旅人已经成功炼化青莲地心火。','测试旅人曾经成功炼化青莲地心火。','萧炎已经成功炼化青莲地心火。','测试旅人没有成功炼化青莲地心火。']){const r=apply({rank:19,evidence,stage:'owned',source:'confirmed',holder:'测试旅人'});assert.notEqual(r.state.records[19].stage,'owned');}const r=apply({rank:19,evidence:'测试旅人成功炼化青莲地心火。',stage:'owned',source:'confirmed',holder:'测试旅人'});assert.equal(r.state.records[19].stage,'owned');assert.equal(r.state.records[19].holder,'测试旅人');});
test('clues only link already discovered matching map nodes, without revealing any new ones',()=>{const u={rank:19,stage:'heard',source:'told',evidence:'向导说岩浆洞穴有青莲地心火的踪迹。',nodeId:'lotus',place:'岩浆洞穴'};assert.equal(apply(u).state.records[19].events[0].nodeId,'lotus');assert.equal(apply(u,{known:[]}).state.records[19].events[0].nodeId,'');assert.equal(apply({...u,nodeId:'secret',place:'古族'}).state.records[19].events[0].place,'');});
test('retries are idempotent, failed attempts stay visible and unexpected fields cannot grant resources',()=>{const u={rank:19,evidence:'测试旅人尝试炼化青莲地心火失败，未能驯服火种。',stage:'failed',kind:'failure',source:'seen',gold:9000};const first=apply(u);assert.equal(first.state.records[19].stage,'failed');assert.equal(first.state.gold,undefined);const again=F.apply(first.state,[u],{catalog,body:u.evidence,turn:'one'});assert.equal(again.changes.length,0);assert.equal(again.state.records[19].events.length,1);assert.deepEqual(F.state(JSON.parse(JSON.stringify(first.state))),first.state);});
test('refuted intelligence records a rebuttal without upgrading progress or granting ownership',()=>{const u={rank:19,evidence:'关于青莲地心火在古井中的传闻已被推翻。',source:'refuted',stage:'owned',holder:'测试旅人'};const r=apply(u);assert.notEqual(r.state.records[19].stage,'owned');assert.equal(r.state.records[19].events[0].source,'refuted');});

function recordLotus(previous, turn, evidence, stage, holder = '', source = 'confirmed') {
  return F.apply(previous, [{rank:19, evidence, stage, holder, source}],
    {catalog, body:evidence, turn, playerName:'林岚'}).state;
}
const ownedLotus = recordLotus(null, 'own', '林岚已经成功炼化了青莲地心火。', 'owned', '林岚');

for (const [stage, evidence, source] of [
  ['heard', '据说青莲地心火最近再次出现。', 'rumor'],
  ['failed', '另一名修士尝试炼化青莲地心火失败。', 'confirmed']
]) {
  test(`new ${stage} evidence is not a change of ownership`, () => {
    const record = recordLotus(ownedLotus, 'next', evidence, stage, '', source).records[19];
    assert.equal(record.stage, 'owned');
    assert.equal(record.holder, '林岚');
    assert.equal(record.events.at(-1).evidence, evidence);
  });
}

test('explicit loss by the player clears current ownership without deleting the acquisition', () => {
  const record = recordLotus(ownedLotus, 'loss', '林岚失去了青莲地心火。', 'lost').records[19];
  assert.equal(record.stage, 'lost');
  assert.equal(record.holder, '');
  assert.equal(record.events.length, 2);
});

test('the player must be the actor, not a witness, namesake, narrator or beneficiary', () => {
  for (const evidence of [
    '林岚见证了药老成功炼化青莲地心火。', '林岚的师父成功收服了青莲地心火。',
    '药老代林岚成功炼化青莲地心火。', '林岚风成功炼化青莲地心火。', '叶林岚成功炼化青莲地心火。',
    '如果林岚成功炼化青莲地心火，局面会改变。', '林岚差点成功炼化了青莲地心火。',
    '林岚成功炼化青莲地心火了吗？', '林岚并没有成功炼化青莲地心火。',
    '林岚声称自己成功收服了青莲地心火。', '林岚成功炼化骨灵冷火后看见青莲地心火。',
    '林岚成功炼化了借来的青莲地心火。', '林岚成功收服青莲地心火的子火。',
    '林岚成功炼化了青莲地心火本体，但这只是幻境。', '林岚成功收服了青莲地心火本体，这只是梦境。',
    '林岚成功炼化青莲地心火的幼生火种。', '林岚成功收服了青莲地心火的残留痕迹。',
    '林岚成功收服青莲地心火，但只得到了子火。', '林岚成功收服了青莲地心火，其实只是借力。',
    '传信人说，林岚成功收服了青莲地心火。', '林岚成功炼化了青莲地心火，这只是一个猜测。'
  ]) {
    const record = recordLotus(null, 'false', evidence, 'owned', '林岚').records[19];
    assert.notEqual(record?.stage, 'owned', evidence);
    assert.notEqual(record?.holder, '林岚', evidence);
  }
  for (const holder of ['','萧炎']) {
    const record = recordLotus(null, 'wrong', '林岚成功炼化青莲地心火。', 'owned', holder).records[19];
    assert.notEqual(record.stage, 'owned');
    assert.equal(record.holder, '');
  }
});

test('successful mastery and explicit loss name the same fire, including passive voice', () => {
  for (const evidence of ['青莲地心火已被林岚成功炼化。','林岚已将青莲地心火本体彻底炼化。']) {
    const state = recordLotus(null,'master',evidence,'owned','林岚');
    assert.equal(state.records[19].stage,'owned',evidence);
    const lost = recordLotus(state,'lost','林岚的青莲地心火被药师夺走了。','lost');
    assert.equal(lost.records[19].stage,'lost');
    assert.equal(lost.records[19].holder,'');
  }
});

test('shortening testimony or quoting non-narrative blocks cannot manufacture ownership', () => {
  const evidence = '林岚成功收服了青莲地心火';
  for (const body of [`传闻${evidence}。`, `如果${evidence}。`, `向导说：“${evidence}。”`, `${evidence}的子火。`,
    `旁白。<option>${evidence}</option>`, `旁白。<summary_updates>${evidence}</summary_updates>`,
    `旁白。<branches>${evidence}</branches>`, `<thinking><maintext>${evidence}</maintext></thinking>没有动静。`]) {
    const result = apply({rank:19, evidence, holder:'林岚', stage:'owned', source:'confirmed'}, {body, playerName:'林岚'});
    assert.notEqual(result.state.records[19]?.stage, 'owned', body);
  }
});

test('loss of a loan, another holder or a child flame is not loss of this fire', () => {
  for (const evidence of ['林岚只是失去了青莲地心火的子火。','林岚没有失去青莲地心火。',
    '林岚亲眼看到萧炎失去了青莲地心火。','林岚失去了借用青莲地心火的机会。']) {
    const record = recordLotus(ownedLotus, 'loss', evidence, 'lost').records[19];
    assert.equal(record.stage, 'owned', evidence);
    assert.equal(record.holder, '林岚');
  }
});
