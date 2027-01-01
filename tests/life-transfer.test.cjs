const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const {webcrypto}=require('node:crypto');
const {read,functionSource}=require('./helpers/app-source.cjs');

function setup(){
 const storage=new Map(),notices=[],prompts=[],downloads=[],restored=[];
 const player={name:'远行者',lifeId:'travel'};
 const chat={id:'current',lifeId:'travel',messages:[{role:'user',id:'asked',content:'去坊市看看'}],
  characterCard:{id:'actor',name:'行者',lorebookIds:[]},presetId:'standard',lorebookIds:[],variables:{}};
 const context={TavernCore:require('../assets/js/tavern-core.js'),Blob,crypto:webcrypto,db:{},
  GameState:{phase:'game',player,settings:{device:'other-device'},openWorldState:{}},
  tavernState:{chats:[chat,{...chat,id:'elsewhere',lifeId:'other',name:'不相关的对话'}],activeChatId:chat.id,
   lorebooks:[],presets:[{id:'standard',settings:{},name:'默认'}],activeLorebookIds:[],characterCard:chat.characterCard,
   tavernSettings:{activePresetId:'standard'}},
  GameTime:{year:1,month:1,day:1,hour:9,minute:0,totalHours:1},WorldState:{location:'坊市'},Economy:{gold:2},StudioState:{},QuestSystem:{},
  TimeRewind:{snapshots:[{player,id:'before',chatId:chat.id,messages:chat.messages,
   gameTime:{year:1,month:1,day:1,hour:8,minute:0,totalHours:0},worldState:{},economy:{},questSystem:{},studioState:{},openWorldState:{}}]},
  GameTabs:{canWrite:()=>true},GameTransactions:{isBusy:()=>false,assertLifeTarget(){}},
  localStorage:{getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)},
  confirm:message=>{prompts.push(message);return true;},showToast:(message,type)=>notices.push({message,type}),
  URL:{createObjectURL:blob=>{downloads.push(blob);return 'blob:test';},revokeObjectURL(){}},setTimeout:callback=>callback(),
  document:{getElementById:()=>null,createElement:()=>({click(){}})},closeAllModals(){},
  restoreGameSnapshot:async save=>{restored.push(save);return {persisted:true};}};
 vm.createContext(context);
 vm.runInContext(read('assets/js/save-manager.js'),context);
 for(const name of ['buildGameSnapshot','validateGameSnapshot'])vm.runInContext(functionSource(name),context);
 const manager=context.SaveManager;
 const file=()=>new Blob([manager.serialize(context.buildGameSnapshot('life'))]);
 return {context,manager,storage,notices,prompts,downloads,restored,file};
}

test('current-life download confirms the actual packed file without mutating or saving progress',async()=>{
 const {context,manager,storage,prompts,downloads}=setup();
 const before=JSON.stringify(context.tavernState);
 assert.equal(manager.exportLife(),true);
 assert.match(prompts[0],/远行者/);
 assert.match(prompts[0],/1 个会话/);
 assert.match(prompts[0],/1 个回溯点/);
 const raw=await downloads[0].text();
 assert.doesNotMatch(raw,/不相关的对话|other-device/);
 const saved=JSON.parse(raw);
 assert.equal(saved.scope,'life');
 assert.deepEqual(saved.rewindPrefixes,[1]);
 assert.equal(JSON.stringify(context.tavernState),before);
 assert.equal(storage.size,0);
 assert.equal(context.buildGameSnapshot().tavern.chats.length,2);
 context.confirm=()=>false;
 assert.equal(manager.exportLife(),false);
 assert.equal(downloads.length,1);
});

test('life import guards the selection, validates the file and checkpoints before loading it',async()=>{
 const {context,manager,storage,prompts,restored,file}=setup();
 const input=file();
 const full=new Blob([manager.serialize(context.buildGameSnapshot())]);
 assert.equal(await manager.importLife(full),false);
 assert.equal(await manager.importLife({size:33*1024*1024,text:()=>assert.fail('oversized file was read')}),false);
 const pending=manager.importLife(input);
 context.GameTime.minute++;
 assert.equal(await pending,false);
 assert.equal(prompts.length,0);
 assert.equal(restored.length,0);
 assert.equal(storage.size,0);
 assert.equal(await manager.importLife(input),true);
 assert.equal(restored.length,1);
 assert.equal(restored[0].scope,'life');
 assert.equal(prompts.length,1);
 const [point]=manager.read();
 assert.equal(point.recoveryBeforeLoad,true);
 assert.equal(point.tavern.chats.length,2);
 assert.equal(point.gameTime.minute,1);
});

test('cancel, lost write access and a failed recovery point never replace the local life',async()=>{
 const {context,manager,storage,restored,file}=setup();
 const input=file();
 context.confirm=()=>false;
 assert.equal(await manager.importLife(input),false);
 context.confirm=()=>true;
 const pending=manager.importLife(input);
 context.GameTabs.canWrite=()=>false;
 assert.equal(await pending,false);
 context.GameTabs.canWrite=()=>true;
 context.localStorage.setItem=()=>{throw Error('quota');};
 assert.equal(await manager.importLife(input),false);
 assert.equal(storage.size,0);
 assert.equal(restored.length,0);
 assert.equal(manager.isBusy(),false);
});
