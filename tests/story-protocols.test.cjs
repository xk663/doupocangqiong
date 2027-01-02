'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const {appSource, functionSource} = require('./helpers/app-source.cjs');
const TavernCore = require('../assets/js/tavern-core.js');
const Summary = require('../assets/js/summary-core.js');
const content = require('../assets/js/doupo-content.js');

function setup(protocols={}) {
  const source = appSource();
  const context = {TavernCore, GameState:{settings:{protocols}},
    WorldState:{location:'乌坦城',specificSpot:'坊市',weather:'晴'},getSeason:()=>'秋',
    getCurrentTimeString:()=>'0001年09月15日 08:00',getTimeFormatRule:()=>'年月日',getTimeFormatExample:()=>'例'};
  vm.runInNewContext(source.slice(source.indexOf('var PROTOCOL_DEFAULTS ='),source.indexOf('function renderSettingsCore(')),context);
  return context;
}

test('only the two reading rules run, even for old saves with enabled custom settlement and combat',()=>{
  const protocols = {
    settlement:{custom:true,content:'修为草稿',enabled:true},autoBattle:{custom:true,content:'战斗草稿',enabled:true},
    statusBar:{enabled:false,custom:false,content:'旧时间模板'},
    semantic:{enabled:true,custom:false,content:'旧正文模板',customContent:'我的草稿'}
  };
  const ctx = setup(protocols);
  assert.deepEqual(Object.keys(ctx.PROTOCOL_DEFAULTS),['statusBar','semantic']);
  const prompt = ctx.buildProtocolSystemPrompt();
  assert.match(prompt,/乌坦城 · 坊市/);
  assert.match(prompt,/【正文润色】/);
  assert.doesNotMatch(prompt,/草稿|旧时间|旧正文|结算卡|空间层级|时间线|预警|Mortal|mortal-prose|心魔/);
  assert.ok(prompt.length<650);
  assert.equal(protocols.statusBar.enabled,true);
  assert.equal(protocols.semantic.customContent,'我的草稿');
  assert.equal(protocols.settlement.content,'修为草稿');
  Object.assign(protocols.semantic,{custom:true,content:'写意'});
  assert.match(ctx.buildProtocolSystemPrompt(),/写意/);
  protocols.semantic.enabled=false;
  assert.doesNotMatch(ctx.buildProtocolSystemPrompt(),/写意/);
  assert.doesNotMatch(ctx.buildProtocolSystemPrompt({pureText:true}),/<ui_sys>|scene_checkpoint/);
});

test('realm updates require a completed change and a Doupo rank, including high tiers',()=>{
  const player={realm:'斗者一星',name:'云舟'};
  function apply(value,evidence) {
    return Summary.apply(player,[{field:'realm',value,evidence}],{body:'<content>'+evidence+'</content>'});
  }
  for(const value of ['斗之气·九段','斗者二星','三星斗皇','斗宗九星','斗尊巅峰九转','中阶半圣','斗圣·七星中期','斗帝']){
    assert.equal(apply(value,'你的斗气境界已稳固在'+value+'。').player.realm,value);
  }
  for(const value of ['斗皇初期','斗宗十星','筑基','斗之气三星','斗帝二星']){
    assert.deepEqual(apply(value,'你的斗气境界已达到'+value+'。').changes,[]);
  }
  for(const evidence of ['你的斗气境界靠天火三玄变提升至斗师。','你的斗气境界暂时提升至斗师。','你的斗气境界尚未突破至斗师。','你的斗气境界有望达到斗师。','你的实力堪比斗师。','你的斗气境界未能稳固在斗师。']){
    assert.deepEqual(apply('斗师',evidence).changes,[],evidence);
  }
  assert.equal(apply('斗之气九段','你的斗气境界跌回斗之气九段。').player.realm,'斗之气九段');
  assert.equal(apply('二星斗者','你终于晋入二星斗者。').player.realm,'二星斗者');
  assert.equal(apply('斗皇三星','云舟突破至斗皇三星，气息逐渐平稳。').player.realm,'斗皇三星');
  for(const evidence of ['你的境界距离斗师还有一步。','你的境界未到斗师。','你的境界已从斗师跌至斗者。','你的境界能否达到斗师？','你以秘法强行晋入斗师。']){
    assert.deepEqual(apply('斗师',evidence).changes,[],evidence);
  }
  const evidence='你的斗气境界达到斗师。';
  for(const body of ['<ui_sys>'+evidence+'</ui_sys><content>闲谈。</content>','<content>闲谈。</content><branches>'+evidence+'</branches>','<maintext>秘法加持之下，'+evidence+'</maintext>']){
    assert.deepEqual(Summary.apply(player,[{field:'realm',value:'斗师',evidence}],{body}).changes,[]);
  }
});

test('only actual changes in the visible reply count, with or without a quoted update',()=>{
  const p={name:'云舟',realm:'斗之气·三段',soulRealm:'凡境'};
  for(const [body,value,field='realm'] of [
    ['你的斗气境界已稳固在斗之气四段。','斗之气四段'],
    ['你终于突破到了斗师。','斗师'],
    ['你一举突破到了斗尊。','斗尊'],
    ['你从斗宗九星成功晋升为九星斗尊。','九星斗尊'],
    ['你的斗气境界由斗者一星升至斗者二星。','斗者二星'],
    ['你一举晋级为三星斗皇。','三星斗皇'],
    ['云舟已从斗宗九星一举突破至斗尊巅峰二转。','斗尊巅峰二转'],
    ['你的修为跌落到了三星斗皇。','三星斗皇'],
    ['你已晋入高阶半圣。','高阶半圣'],
    ['你的斗气境界已稳固在斗圣·七星中期。','斗圣·七星中期'],
    ['你的灵魂境界已从凡境突破到了灵境。','灵境','soulRealm'],
    ['云舟的灵魂境界已晋入天境大圆满。','天境大圆满','soulRealm']
  ]){
    const update={field,value,evidence:body};
    const prose=Summary.apply(p,[],{body:'## maintext\n雷声渐息，'+body});
    assert.deepEqual(prose.changes,[field],body);
    assert.equal(prose.player[field],value);
    assert.equal(prose.player.summaryLedger.facts[0].evidence,body);
    const tagged=Summary.apply(p,[update,update],{body:'<game>'+body+'</game>'});
    assert.deepEqual(tagged,prose);
  }
});

test('the final result of each kind is recorded once in story order, and invalid quotes never fall back',()=>{
  const p={name:'云舟',realm:'斗师',soulRealm:'灵境'};
  const a='你突破至斗王。', b='你的斗气境界又跌回斗灵。', c='你的灵魂境界已稳固在天境后期。';
  const body=a+b+c;
  for(const updates of [[],[{field:'realm',value:'斗灵',evidence:b},{field:'realm',value:'斗王',evidence:a}]]){
    const next=Summary.apply(p,updates,{body});
    assert.equal(next.player.realm,'斗灵');
    assert.equal(next.player.soulRealm,'天境后期');
    assert.equal(next.player.summaryLedger.facts.length,2);
  }
  assert.deepEqual(Summary.apply(p,[{field:'realm',value:'斗王',evidence:a}],{body:'你突破至斗王九星。'}).changes,[]);
});

test('quotes cannot detach a rank from its narrator, conditions or later retraction',()=>{
  const p={name:'云舟',realm:'斗宗',soulRealm:'灵境'},evidence='你突破至斗尊';
  for(const body of [
    '梦中，你突破至斗尊。','你突破至斗尊，随即发现这只是幻觉。','你突破至斗尊。原来这一切只是幻象。',
    '你突破至斗尊，原来只是一场梦。','你突破至斗尊。你突然从梦中惊醒。','你突破至斗尊，随即醒来。',
    '你突破至斗尊，待药效过去便会跌回斗师。','你突破至斗尊。其实这只是秘法的短暂增幅。',
    '你突破至斗尊，尚差一线。','你突破至斗尊，但这只是一次推演。','你突破至斗尊，气息便能稳定。',
    '若你突破至斗尊，便能横渡虚空。','假如你突破至斗尊。','你突破至斗尊的尝试失败了。','你突破至斗尊，只是暂时的。',
    '他以为你突破至斗尊。','有人对你说：“你突破至斗尊。”','你回忆起当年，你突破至斗尊。','你突破至斗尊？',
    '伪装之下，你突破至斗尊。','秘法加持，你突破至斗尊。','你突破至斗尊，但并没有成功。','你突破至斗尊，实则并未突破。',
    '林云舟突破至斗尊。','云舟的师父突破至斗尊。','你看见他突破至斗尊。','你的实力堪比斗尊。',
    '<content>打坐。</content><sum>你突破至斗尊。</sum>','<think>你突破至斗尊。</think>打坐。',
    '<scene_checkpoint>你突破至斗尊。</scene_checkpoint>打坐。','打坐。\n## option\n你突破至斗尊。',
    '打坐。\n【选项】\n- 你突破至斗尊。','打坐。\n## sum\n你突破至斗尊。','<branches>你突破至斗尊。</branches>',
    '<ui_sys>你突破至斗尊。</ui_sys>打坐。','打坐。<summary_updates>你突破至斗尊。</summary_updates>'
  ]){
    for(const updates of [[],[{field:'realm',value:'斗尊',evidence}]]){
      assert.deepEqual(Summary.apply(p,updates,{body}).player,p,body);
    }
  }
});

test('all 123 ranks agree across creation, evidence, battle scaling and flight eligibility',()=>{
  const creation=require('../assets/js/creation-rules.js'),battle=require('../assets/js/battle-rules.js');
  const world=require('../assets/js/world-core.js'),data=require('../assets/js/world-data.js');
  const names=['斗之气','斗者','斗师','大斗师','斗灵','斗王','斗皇','斗宗','斗尊','半圣','斗圣','斗帝'];
  assert.deepEqual(creation.realmGroups.map(g=>g.name),names);
  assert.deepEqual(creation.realmGroups.map(g=>g.levels.length),[9,9,9,9,9,9,9,9,19,3,28,1]);
  assert.equal(new Set(creation.realmOptions.map(o=>o.label)).size,123);
  let scale=0;
  const state=world.initial(data,'wutan-market','forms');
  for(const [tier,group] of creation.realmGroups.entries())for(const {label} of group.levels){
    const body='你的斗气境界已稳固在'+label+'。';
    const player=Summary.apply({name:'云舟'},[],{body}).player;
    assert.equal(player.realm,label);
    assert.equal(Summary.edit({}, {type:'correct',field:'realm',value:label,reason:'核实'}).realm,label);
    const info=battle.realmInfo(label);
    assert.equal(info.tier,tier,label);
    assert.ok(info.scale>scale,label);
    scale=info.scale;
    assert.equal(world.rank(label),tier,label);
    const mode=world.normalize(data,{...state,movementMode:'flight'},player,{}).movementMode;
    assert.equal(mode,tier>=5?'flight':'walk',label);
  }
});

test('titles and narration respect relationships, stages and temporary power',()=>{
  const rules=content.NPC_DYNAMIC_RULES.join('\n')+content.DEFAULT_STYLE_GUIDE+Summary.protocol;
  assert.doesNotMatch(rules,/道友|境界突破伴随天地异象/);
  assert.match(rules,/斗尊巅峰.*九转/);
  assert.match(rules,/半圣/);
  assert.match(rules,/天火三玄变/);
  const ctx={};
  vm.runInNewContext(functionSource('getHonorific'),ctx);
  assert.equal(ctx.getHonorific(3,3),'阁下');
  assert.equal(ctx.getHonorific(1,5),'前辈');
});

test('the most recent visible scene carries into the next request without changing the map',()=>{
  const ctx=setup();
  const travel='<scene_checkpoint data-time="0001年09月18日 09:30" data-location="魔兽山脉 · 山洞" data-weather="小雨">入山</scene_checkpoint>';
  const history=[
    {role:'assistant',content:'<ui_sys>0001年09月15日 08:00｜乌坦城｜晴</ui_sys><content>启程。'+travel+'抵达。</content>'},
    {role:'assistant',content:'<thinking>'+travel.replace('山洞','假线索')+'</thinking><content>生火。</content>'},
    {role:'user',content:travel.replace('山洞','玩家输入')}
  ];
  assert.match(ctx.buildProtocolSystemPrompt({history}),/09:30.*山洞.*小雨/);
  assert.doesNotMatch(ctx.buildProtocolSystemPrompt({history}),/假线索|玩家输入/);
  assert.match(ctx.buildProtocolSystemPrompt({history,scene:{target:{source:'map'}}}),/坊市/);
  assert.equal(ctx.WorldState.location,'乌坦城');
});

test('plain text and marked transitions agree on the final time and keep the narrative intact',()=>{
  const start='0001年09月15日 08:00｜乌坦城｜晴',end='0001年09月15日 10:30｜青山镇｜小雨';
  const plain=start+'\n出发。\n'+end+'\n进城。';
  const xml='<ui_sys>'+start+'</ui_sys>\n## maintext\n出发。<scene_checkpoint data-location="青山镇" data-time="0001年09月15日 10:30" data-weather="小雨">转场</scene_checkpoint>进城。';
  const parts=TavernCore.storyParts(plain);
  assert.deepEqual(TavernCore.storyParts(xml),parts);
  assert.deepEqual(parts.map(part=>part.text||part.location),['乌坦城','出发。','青山镇','进城。']);
  const clock=require('../assets/js/beauty-chronicle.js').clock;
  assert.equal(clock(plain).hour,10);
  assert.equal(clock(xml).hour,10);
  const history=[{role:'assistant',content:plain,turnBefore:{scene:{world:{location:'乌坦城'}}}}];
  assert.equal(TavernCore.lastStoryScene(history,{location:'漠城'}),null);
  assert.equal(TavernCore.lastStoryScene([{role:'assistant',content:'<content>闲谈。</content><branches>'+xml+'</branches>'}],{}),null);
  assert.equal(TavernCore.lastStoryScene([{role:'assistant',content:plain.replaceAll('09月','19月')}],{}),null);
});

test('config transfer preserves inactive custom rules without re-enabling legacy prompts',()=>{
  const ctx=setup();
  const src=require('./helpers/app-source.cjs').read('assets/js/config-backup.js');
  vm.runInNewContext(src.replace('return {render, isBusy:', 'return {settings,render, isBusy:'),ctx);
  const saved=ctx.ConfigBackup.settings({apis:[],protocols:{
    autoBattle:{enabled:true,custom:true,content:'旧战斗草稿'},
    settlement:{custom:false,customContent:'旧修为草稿',content:'旧默认值'},
    semantic:{custom:false,content:'旧正文模板',enabled:false}
  }},false);
  assert.equal(saved.protocols.autoBattle.content,'旧战斗草稿');
  assert.equal(saved.protocols.settlement.customContent,'旧修为草稿');
  ctx.GameState.settings=saved;
  assert.doesNotMatch(ctx.buildProtocolSystemPrompt(),/旧战斗|旧修为|旧正文|正文润色/);
});
