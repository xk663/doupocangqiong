const test=require('node:test');
const assert=require('node:assert/strict');
const macros=require('../assets/js/story-macros.js');
const core=require('../assets/js/tavern-core.js');
const memory=require('../assets/js/memory-core.js');

test('only authored templates can mutate; player labels, history, input, variable values and unselected blocks cannot',()=>{
  const payload='{{incvar::意外}}';
  const preset={prompts:[{identifier:'intro',content:'{{user}} {{getvar::书名}}{{incvar::已读}}'},{identifier:'off',enabled:false,content:payload}]};
  const plan=core.promptPlan({preset,userName:payload,protectText:macros.literal});
  const result=core.composePrompt({plan,history:[{role:'assistant',content:payload}],userInput:payload,
    createMacros:()=>macros.create({local:{书名:payload}})});
  assert.deepEqual(result.macroDraft.local,{书名:payload,已读:1});
  assert.equal(result.messages.map(row=>row.content).join(' ').split(payload).length-1,4);
});

test('player realms take precedence over colliding local and shared variables without deleting them',()=>{
  const local={境界:'斗王',realm:'斗皇',灵魂境界:'帝境',soulRealm:'天境',记录:{境界:'斗者'}};
  const game=macros.facts({realm:'斗师',soulRealm:'灵境'});
  const state=macros.create({game,local,shared:local});
  assert.equal(state.expand('{{game.境界}}/{{getvar::境界}}/{{getglobalvar::realm}}/{{.realm}}/{{$斗气境界}}'),'斗师/斗师/斗师/斗师/斗师');
  assert.equal(state.expand('{{game.灵魂境界}}/{{getvar::soulRealm}}/{{$灵魂境界}}/{{.记录.境界}}'),'灵境/灵境/灵境/斗者');
  assert.equal(state.expand('{{setvar::境界::斗帝}}{{.境界}}'),'斗师');
  assert.equal(state.result().local.境界,'斗帝');
  assert.equal(local.境界,'斗王');
  assert.equal(game.境界,'斗师');
  assert.equal(macros.create({local,game:macros.facts({})}).expand('{{.境界}}{{.灵魂境界}}'),'');
});

test('structured variables, short circuit and invalid conditions keep scopes and locks separate',()=>{
  const local={档案:{到访:1},锁:'保留'};
  const state=macros.create({local,localLocks:['锁'],shared:{到访:5}});
  const text=state.expand('{{incvar::档案.到访}}{{if ({{.档案.到访}} == 2) and not false}}已到{{else}}{{incvar::错误}}{{/if}}{{setvar::锁::x}}{{.锁}}{{$到访}}');
  assert.equal(text,'已到保留5');
  state.expand('{{if {{getvar::无}} > 3}}{{incvar::错误}}{{/if}}{{unknown::{{incvar::错误}}}}');
  assert.deepEqual(state.result().local,{档案:{到访:2},锁:'保留'});
  assert.equal(local.档案.到访,1);
});

test('budget keeps recent dialogue and retrieves a relevant old event without charging writes twice',()=>{
  const history=Array.from({length:100},(_,index)=>({id:String(index),role:index%2?'assistant':'user',content:index===1?'朱砂药铺欠一张收据。':`${index}山中行路。`.repeat(8)}));
  const table=memory.record(history,{});
  const plan=core.promptPlan({preset:{prompts:[{identifier:'main',content:'{{incvar::遍数}}行程'}]}});
  const result=core.composePrompt({plan,history,userInput:'朱砂药铺的收据呢？',maxContext:1000,maxOutput:200,
    createMacros:()=>macros.create(),recall:(removed,budget)=>memory.recall(table,removed,budget,core.estimateTokens,{query:'朱砂药铺的收据呢？',history})});
  assert.equal(result.macroDraft.local.遍数,1);
  assert.ok(result.estimatedTokens<=800);
  assert.ok(result.messages.some(row=>row.content.includes('欠一张收据')));
  assert.ok(result.messages.some(row=>row.content===history.at(-1).content));
});

test('500-message retrieval uses older text, excludes repeated sources and keeps snapshots compact',()=>{
  const history=Array.from({length:500},(_,index)=>({id:String(index),role:index%2?'assistant':'user',content:index===1?'南门药坊尚欠一张凭据':`路过${index}处` }));
  const table=memory.record(history,{}),snapshot=memory.snapshot(table);
  assert.equal(snapshot.small,undefined);assert.equal(snapshot.large,undefined);
  assert.equal(JSON.stringify(snapshot).length<250,true);
  assert.deepEqual(memory.restore(snapshot,history),table);
  const trace=[];
  const recall=memory.recall(table,490,300,core.estimateTokens,{history,query:'凭据',trace,summaries:[
    {start:1,end:8,text:'南门药坊的凭据',kind:'chapter'},
    {start:1,end:2,text:'南门药坊的凭据',kind:'short'},
    {start:489,end:496,text:'未裁历史的凭据',kind:'short'}]});
  assert.match(recall,/章节/);assert.doesNotMatch(recall,/未裁历史|尚欠/);
  assert.equal(trace.filter(row=>row.start<=8).length,1);
  assert.ok(core.estimateTokens(recall)<=300);
});

test('disabled lore and rewritten worldbook text do not execute macros',()=>{
  const content='{{incvar::改写}}';
  const lorebookMatches=[{bookId:'book',entry:{id:'one'},literal:true,content,placement:{slot:'before'}}];
  const plan=core.promptPlan({preset:{},lorebookMatches,protectText:macros.literal});
  const result=core.composePrompt({plan,createMacros:()=>macros.create()});
  assert.ok(result.messages.some(row=>row.content===content));
  assert.equal(result.macroDraft.changes.length,0);
  const disabled=core.promptPlan({preset:{explicitOrder:true,prompt_order:[{identifier:'worldInfoBefore',enabled:false}]},
    lorebookMatches:[{...lorebookMatches[0],literal:false}]});
  assert.equal(core.composePrompt({plan:disabled,createMacros:()=>macros.create()}).macroDraft.changes.length,0);
});
