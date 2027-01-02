const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const {appSource}=require('./helpers/app-source.cjs');
const core=require('../assets/js/tavern-core.js');
const macros=require('../assets/js/story-macros.js');
const {applyTurnEffects}=require('../assets/js/turn-effects.js');
const ctx=vm.createContext({TavernCore:core,StoryMacros:macros});
const source=appSource();
for (const fn of ['parseUpstore','mergeVariables','extractVariables']) {
  vm.runInContext(source.match(new RegExp('function '+fn+'\\([^]*?\\n\\}'))[0],ctx);
}
const settle=(full,variables={},variableLocks=[],extra={})=>applyTurnEffects({
  full, before:{player:{},variables},working:{id:'c',messages:[{id:'u',role:'user'}],variableLocks},
  current:{player:{}},selection:{},check(){},...extra
},{...ctx,core,enabled:()=>false,id:()=> 'm',now:()=>1,message:(role,content)=>({role,content}),storeReply:async()=>''});
test('reply and legacy writes respect object locks, even when using aliases',async()=>{
  const variables=Object.freeze({档案:Object.freeze({次数:1})});
  const {chat}=await settle('正文<upstore>set:档案.次数:88</upstore><var name="档案.名" value="九"/>',variables,['档案']);
  assert.deepEqual(chat.variables,variables);
  const unlocked=await settle('正文<upstore>addSmallSum:档案.次数:2</upstore><var name="档案.名" value="九"/>',variables);
  assert.deepEqual(unlocked.chat.variables,{档案:{次数:3,名:'九'}});
  assert.equal(variables.档案.次数,1);
});
test('string values keep spaces, punctuation, multiple blocks and same-line commands',async()=>{
  const {chat}=await settle('正文<upstore>set:路标:南门 书铺 8:00 toggle:开门\nset:店名:青 云</upstore><upstore>addSmallSum:账本:2</upstore>');
  assert.deepEqual(chat.variables,{路标:'南门 书铺 8:00',开门:true,店名:'青 云',账本:2});
  assert.equal(chat.messages.at(-1).content,'正文');
});
test('empty after removing metadata or storage regex must never settle',async()=>{
  for(const full of ['<upstore>set:钱:1</upstore>','<var name="钱" value="1"/>','<maintext> </maintext><branches>飞</branches>','<think>计划</think>','## sum\n总结']){
    await assert.rejects(settle(full),/正文/);
  }
  await assert.rejects(settle('正文',{},[],{selection:{scripts:[{}]}}),/正文/);
});
test('capacity is checked after merging both variable protocols',async()=>{
  const table=Object.fromEntries(Array.from({length:511},(_,i)=>['项目'+i,i]));
  const body='正文<upstore>set:末项:在</upstore>';
  assert.equal(Object.keys((await settle(body,table)).chat.variables).length,512);
  await assert.rejects(settle(body+'<var name="溢出" value="一"/>',table),/数量|512/);
  await assert.rejects(settle('正文<upstore>set:太长:'+'甲'.repeat(4097)+'</upstore>'),/4096/);
  await assert.rejects(settle('正文<var name="太长" value="'+'乙'.repeat(4097)+'"/>'),/4096/);
  await assert.rejects(settle(body,Object.fromEntries(Array.from({length:17},(_,i)=>['项'+i,'甲'.repeat(4000)]))),/长度/);
});
test('card override reads values without becoming a writable preset',()=>{
  const plan=core.promptPlan({preset:{prompts:[{identifier:'main',content:'原文'},{identifier:'jailbreak',content:'原文'}]},
    characterCard:{system_prompt:'{{incvar::次数}}读{{.次数}}',post_history_instructions:'{{incglobalvar::次数}}读{{$次数}}'},protectText:macros.literal});
  const r=core.composePrompt({plan,createMacros:()=>macros.create({local:{次数:1},shared:{次数:2}})});
  assert.deepEqual(r.macroDraft.changes,[]);
  assert.deepEqual(r.messages.map(m=>m.content),['读1','读2']);
});
test('quoted paths, existing flat keys, old collisions and disabled writes stay distinct',()=>{
  const state=macros.create({local:{'旧.键':4,档案:{次数:1},'档案.次数':88},localLocks:['档案']});
  assert.equal(state.expand('{{incvar::旧.键}}{{.旧.键}} {{incvar::档案.次数}}{{.档案.次数}}'),'5 1');
  state.expand('{{setvar::收集["药.名"]::丹}}{{incvar::收集["次数"]}}');
  assert.deepEqual(state.result().local.收集,{'药.名':'丹',次数:1});
  assert.equal(state.result().local['旧.键'],5);
});
test('shorthand assignments preserve literal values, quoted keys and both scopes',()=>{
  const state=macros.create({local:{零:0,空:'',额:4}});
  state.expand('{{.零 ??= 9}}{{.空 ??= 缺省}}{{.额++}}{{.额 += 3}}{{.额--}}{{.额 -= 2}}');
  state.expand('{{$账本.名 ??= 南门::药铺}}{{$账本.名 ??= 覆盖}}{{.记录["甲=乙"] = 值::原样}}');
  assert.equal(state.expand('{{.记录["甲=乙"]}}/{{$账本.名}}/{{.额}}'),'值::原样/南门::药铺/5');
  assert.deepEqual(state.result().local,{零:0,空:'',额:5,记录:{'甲=乙':'值::原样'}});
  assert.deepEqual(state.result().shared,{账本:{名:'南门::药铺'}});
});
test('data inside shorthand reads cannot supply operators and malformed increments do not write',()=>{
  const state=macros.create({local:{外来:'次数++',次数:2,名:'甲=乙'}});
  state.expand('{{.{{getvar::外来}}}}{{.{{getvar::名}}}}{{.次数++多余}}{{.未填 += }}');
  assert.equal(state.expand('{{.次数}}'),'2');
  assert.deepEqual(state.result().changes,[]);
  state.expand('{{.别名 = {{getvar::名}}}}');
  assert.equal(state.result().local.别名,'甲=乙');
});
test('templated names cannot turn reads into assignments and remain intact as text',()=>{
  const plan=core.promptPlan({userName:'计数++',characterCard:{name:'账本=误写'},location:'城门::南',
    preset:{prompts:[{identifier:'labels',content:'{{.{{user}}}}/{{${{char}}}}/{{user}}/{{char}}/{{location}}'}]},protectText:macros.literal});
  const result=core.composePrompt({plan,createMacros:()=>macros.create({local:{'计数++':'旧值'},shared:{'账本=误写':'原值'}})});
  assert.deepEqual(result.macroDraft.changes,[]);
  assert.equal(result.messages[0].content,'旧值/原值/计数++/账本=误写/城门::南');
});
test('locks compare path segments across spellings, descendants and parent replacement',async()=>{
  const local={档案:{药铺:{次数:1},其他:0,'药.铺':3}};
  const locks=['档案.药铺','档案["药.铺"]'];
  const state=macros.create({local,localLocks:locks,shared:local,sharedLocks:["档案['药铺']"]});
  state.expand(`{{.档案["药铺"].次数++}}{{deletevar::档案}}{{$档案.药铺.次数++}}{{.档案.其他++}}`);
  assert.deepEqual(state.result().local.档案,{...local.档案,其他:1});
  assert.equal(state.result().shared,undefined);
  assert.equal(state.result().blocked.length,3);
  const {chat}=await settle(`正文<upstore>set:档案['药铺'].次数:99 set:档案['药.铺']:90</upstore><var name="档案.药铺.次数" value="88"/>`,local,locks);
  assert.deepEqual(chat.variables,local);
  assert.equal(chat.variableHistory.filter(row=>row.blocked).length,3);
  const legacy=await settle('正文<upstore>set:旧["键"]:2</upstore>',{'旧.键':1},['旧.键']);
  assert.deepEqual(legacy.chat.variables,{'旧.键':1});
});
test('a sibling object cannot shadow a locked legacy key and a real leaf retains priority',()=>{
  const state=macros.create({local:{'旧.键':9},localLocks:['旧.键']});
  assert.equal(state.expand('{{.旧.键}}/{{.旧.其他 = 1}}{{.旧.键}}/{{.旧["键"]}}'),'9/9/9');
  assert.deepEqual(state.result().local,{'旧.键':9,旧:{其他:'1'}});
  const collision=macros.create({local:{'旧.键':9,旧:{键:0}}});
  assert.equal(collision.expand('{{.旧["键"]++}}{{.旧.键}}'),'1');
  assert.deepEqual(collision.result().local,{'旧.键':9,旧:{键:1}});
});
test('history stays bounded and replay can remove every write of a replaced turn',()=>{
  const chat={};
  const rows=Array.from({length:55},(_,index)=>({scope:'local',name:'记录'+index,source:'预设'}));
  macros.record(chat,rows,'first');
  assert.equal(chat.variableHistory.length,50);
  assert.equal(chat.variableHistory[0].name,'记录5');
  macros.record(chat,rows.slice(0,2),'second');
  macros.record(chat,[],'second');
  assert.equal(chat.variableHistory.length,48);
  assert.ok(chat.variableHistory.every(entry=>entry.turnId==='first'));
});
test('history reports only the settled result of protected or adjusted writes',async()=>{
  const variables={location:'原处',history:'原有记录'};
  const before={variables,player:{scenario:{events:[]},desireLust:0}};
  const state=macros.create({local:variables});
  state.expand('{{deletevar::history}}{{.保留 = 好}}');
  const {chat}=await settle('正文<upstore>set:location:新址 set:exploration.journal:新增 set:desirePleasure:100</upstore>',variables,[],{before,selection:{macroDraft:state.result()}});
  assert.deepEqual(chat.variables,{...variables,保留:'好',desirePleasure:60,desireLust:0});
  for(const name of ['location','history','exploration.journal']){
    const entry=chat.variableHistory.find(row=>row.name===name);
    assert.ok(entry.blocked && entry.reason==='protected',name);
    assert.equal(entry.from,entry.to);
  }
  assert.equal(chat.variableHistory.find(row=>row.name==='desirePleasure').to,'60');
  assert.equal(chat.variableHistory.find(row=>row.name==='保留').to,'"好"');
});
test('scenario protection also applies to structured player paths without dropping siblings',async()=>{
  const variables={player:{location:'原处',笔记:'旧'}};
  const before={player:{scenario:{}},variables};
  const full='正文<upstore>set:player.location:新址 set:player.笔记:新 set:GameState.player["scenario"].线索:伪造</upstore>';
  const {chat}=await settle(full,variables,[],{before});
  assert.deepEqual(chat.variables,{player:{location:'原处',笔记:'新'}});
  assert.deepEqual(chat.variableHistory.filter(row=>!row.blocked).map(row=>row.name),['player.笔记']);
  const free=await settle(full,variables);
  assert.equal(free.chat.variables.GameState.player.scenario.线索,'伪造');
  assert.equal(variables.player.location,'原处');
});
