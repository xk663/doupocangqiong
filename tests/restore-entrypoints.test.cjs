const {appSource}=require('./helpers/app-source.cjs');
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {webcrypto}=require('node:crypto');
const core=require('../assets/js/tavern-core.js');
const html=appSource();

function harness(){
 const storage=new Map(),records=new Map(),notices=[],confirmations=[],views=[];
 let writable=true,accept=true,failCommit=false,transactions=0;
 const table=name=>({
  async put(row){records.set(name+':'+row.id,core.clone(row));},
  async bulkPut(rows){for(const row of rows)await this.put(row);}
 });
 const db=Object.fromEntries(['chats','lorebooks','presets','characterCard','tavernSettings'].map(name=>[name,table(name)]));
 db.transaction=async(mode,tables,callback)=>{
  transactions++;
  const before=new Map(records);
  try{await callback();if(failCommit)throw Error('模拟数据库提交失败');}
  catch(error){records.clear();for(const [key,row]of before)records.set(key,row);throw error;}
 };
 const chat={id:'chat-one',lifeId:'life-one',messages:[{id:'new',role:'assistant',content:'新的故事进度'}],variables:{gold:20}};
 const state={TavernCore:core,Blob,URL,crypto:webcrypto,Date,setTimeout,clearTimeout,console,db,
  GameState:{phase:'game',player:{name:'当前旅人',lifeId:'life-one',gold:20},settings:{apis:[]},openWorldState:{facts:[]}},
  tavernState:{isLoading:false,isSending:false,chats:[chat],activeChatId:chat.id,
   lorebooks:[],presets:[],activeLorebookIds:[],characterCard:{id:'active',name:'测试角色'},tavernSettings:{}},
  GameTime:{day:2},WorldState:{location:'乌坦城'},Economy:{gold:20},StudioState:{},QuestSystem:{quests:[]},TimeRewind:{snapshots:[]},
  GameTabs:{canWrite:()=>writable},
  localStorage:{getItem:key=>storage.get(key)||null,setItem:(key,value)=>storage.set(key,value)},
  document:{getElementById:()=>null},
  confirm:message=>{confirmations.push(message);return accept;},
  showToast:(message,type)=>notices.push({message,type}),
  showView:id=>views.push(id),initGameWorld(){},closeAllModals(){},
  renderTavernMessages(){},renderTavernSessionList(){},updateTavernInfo(){},
  createDefaultTavernSettings:()=>({id:'main'}),saveToLocalStorage:()=>true
 };
 require('./helpers/game-services.cjs')(state);
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../assets/js/save-manager.js'),'utf8'),state);
 for(const name of ['buildGameSnapshot','validateGameSnapshot','restoreGameSnapshot','stopTavernStream']){
  const source=html.match(new RegExp('(?:async )?function '+name+'\\([^]*?\\n\\}'));
  assert.ok(source,name+' exists');vm.runInContext(source[0],state);
 }
 records.set('chats:'+chat.id,core.clone(chat));
 const target=state.buildGameSnapshot();
 target.name='旧备份';target.player.name='旧日旅人';target.player.gold=10;
 target.tavern.chats[0].messages=[{id:'old',role:'assistant',content:'先前的故事进度'}];
 return {state,manager:state.SaveManager,target,storage,records,notices,confirmations,views,
  setWritable:value=>{writable=value;},setAccept:value=>{accept=value;},setFailCommit:value=>{failCommit=value;},
  get transactions(){return transactions;}};
}

test('direct backup restoration saves the complete current life before overwriting matching chat IDs',async()=>{
 const h=harness(),{state,manager,target,records}=h;
 const guard=manager.captureRestoreGuard();
 assert.equal(await manager.restore(target,{guard,name:'云端备份'}),true);
 assert.equal(state.GameState.player.name,'旧日旅人');
 assert.deepEqual(records.get('chats:chat-one').messages.map(message=>message.id),['old']);
 const recovery=manager.read().find(save=>save.recoveryBeforeLoad);
 assert.equal(recovery.player.name,'当前旅人');
 assert.equal(recovery.player.gold,20);
 assert.deepEqual(Array.from(recovery.tavern.chats[0].messages,message=>message.id),['new']);
 assert.equal(h.confirmations.length,1);
 assert.match(h.confirmations[0],/云端备份.*恢复点/);
 assert.equal(manager.isBusy(),false);
});

test('cancelling backup restoration leaves player, chats, and the recovery library untouched',async()=>{
 const h=harness(),{state,manager,target,storage,records}=h;
 h.setAccept(false);
 const player=state.GameState.player,before=JSON.stringify([...records]);
 assert.equal(await manager.restore(target,{guard:manager.captureRestoreGuard()}),false);
 assert.equal(state.GameState.player,player);
 assert.equal(JSON.stringify([...records]),before);
 assert.equal(storage.size,0);
 assert.equal(h.transactions,0);
 assert.equal(manager.isBusy(),false);
});

test('recovery quota failure stops restoration before any database or player mutation',async()=>{
 const h=harness(),{state,manager,target,records}=h;
 const player=state.GameState.player,before=JSON.stringify([...records]);
 state.localStorage.setItem=()=>{throw Error('QuotaExceededError');};
 assert.equal(await manager.restore(target),false);
 assert.equal(state.GameState.player,player);
 assert.equal(JSON.stringify([...records]),before);
 assert.equal(h.transactions,0);
 assert.equal(h.notices.some(notice=>notice.type==='success'),false);
 assert.equal(manager.isBusy(),false);
});

test('database failure rolls back the restored rows and retains a recovery point and the current life',async()=>{
 const h=harness(),{state,manager,target,records}=h;
 h.setFailCommit(true);
 const player=state.GameState.player,before=JSON.stringify([...records]);
 assert.equal(await manager.restore(target),false);
 assert.equal(state.GameState.player,player);
 assert.equal(JSON.stringify([...records]),before);
 assert.equal(manager.read().find(save=>save.recoveryBeforeLoad).player.name,'当前旅人');
 assert.match(h.notices.at(-1).message,/恢复点仍已保留/);
 assert.equal(manager.isBusy(),false);
 h.setFailCommit(false);
 assert.equal(await manager.restore(target),true);
});

test('changes during a backup download reject restoration before confirmation or checkpoint writes',async()=>{
 const changes=[
  state=>{state.GameState.player.gold++;},
  state=>{state.GameState.player=core.clone(state.GameState.player);},
  state=>{state.GameState.player.lifeId='new-life';},
  state=>{state.tavernState.activeChatId='other-chat';},
  state=>{state.tavernState.chats[0].messages.push({role:'user',content:'新的行动'});},
  state=>{state.WorldState.location='青山镇';},
  state=>{state.GameTime.day++;},
  state=>{state.Economy.gold--;},
  state=>{state.GameState.settings.activeApi='different-api';},
  state=>{state.TimeRewind.snapshots.push({id:'new-point'});}
 ];
 for(const change of changes){
  const h=harness(),{state,manager,target,storage}=h;
  const guard=manager.captureRestoreGuard();change(state);
  const before=JSON.stringify(state.GameState);
  assert.equal(await manager.restore(target,{guard}),false);
  assert.equal(JSON.stringify(state.GameState),before);
  assert.equal(storage.size,0);
  assert.equal(h.transactions,0);
  assert.equal(h.confirmations.length,0);
  assert.match(h.notices.at(-1).message,/进度或配置已变化/);
 }
});

test('a later backup request supersedes older downloads and restore guards are single-use',async()=>{
 const h=harness(),{manager,target}=h;
 const older=manager.captureRestoreGuard(),newer=manager.captureRestoreGuard();
 assert.equal(await manager.restore(target,{guard:older}),false);
 assert.equal(h.transactions,0);
 assert.equal(await manager.restore(target,{guard:newer}),true);
 assert.equal(await manager.restore(target,{guard:older}),false);
 assert.equal(await manager.restore(target,{guard:newer}),false);
 assert.equal(h.transactions,1);
});

test('a cancelled newer request cannot revive a previously superseded cloud download',async()=>{
 const h=harness(),{manager,target}=h;
 const older=manager.captureRestoreGuard(),newer=manager.captureRestoreGuard();
 h.setAccept(false);
 assert.equal(await manager.restore(target,{guard:newer}),false);
 h.setAccept(true);
 assert.equal(await manager.restore(target,{guard:older}),false);
 assert.equal(h.transactions,0);
 assert.equal(h.storage.size,0);
});

test('persistence timestamps alone do not invalidate a pending backup download',async()=>{
 const h=harness(),{state,manager,target}=h;
 const guard=manager.captureRestoreGuard();
 state.GameState.settings.playerSavedAt=100;
 state.tavernState.tavernSettings.playerStateAt=100;
 state.tavernState.tavernSettings.runtimeStateAt=100;
 assert.equal(await manager.restore(target,{guard}),true);
});

test('read-only tabs and active edits cannot begin or finish a restore request',async()=>{
 const h=harness(),{state,manager,target}=h;
 h.setWritable(false);
 assert.throws(()=>manager.captureRestoreGuard(),/只读/);
 assert.equal(await manager.restore(target),false);
 h.setWritable(true);
 const guard=manager.captureRestoreGuard();
 state.tavernState.isEditingLore=true;
 assert.equal(await manager.restore(target,{guard}),false);
 state.tavernState.isEditingLore=false;
 const next=manager.captureRestoreGuard();h.setWritable(false);
 assert.equal(await manager.restore(target,{guard:next}),false);
 assert.equal(h.confirmations.length,0);
 assert.equal(h.transactions,0);
 assert.equal(h.storage.size,0);
});

test('an empty title screen or unfinished creation does not fabricate a recovery life',async()=>{
 for(const phase of ['title','creation']){
  const h=harness(),{state,manager,target,storage}=h;
  state.GameState.phase=phase;
  state.GameState.player=phase==='title'?{name:''}:{name:'尚未启程的草稿'};
  assert.equal(await manager.restore(target),true);
  assert.equal(storage.has('doupo_saves'),false);
  assert.equal(state.GameState.phase,'game');
  assert.deepEqual(h.views,['view-game']);
 }
});

test('legacy character-only backups use the same confirmation and recovery protection',async()=>{
 const h=harness(),{state,manager}=h;
 assert.equal(await manager.restore({type:'doupo-save',version:1,player:{name:'旧版旅人'}}),true);
 assert.equal(state.GameState.player.name,'旧版旅人');
 assert.equal(manager.read().find(save=>save.recoveryBeforeLoad).player.name,'当前旅人');
 assert.match(h.notices.at(-1).message,/旧版存档不包含聊天历史/);
});

test('changes made while the confirmation is open cancel the restore before writing',async()=>{
 const h=harness(),{state,manager,target}=h;
 state.confirm=()=>{state.GameState.player.gold=30;return true;};
 assert.equal(await manager.restore(target),false);
 assert.equal(state.GameState.player.gold,30);
 assert.equal(h.transactions,0);
 assert.equal(h.storage.size,0);
 assert.equal(manager.isBusy(),false);
});

test('the restore guard also rejects configuration changes before the database transaction commits',async()=>{
 const h=harness(),{state,manager,target,records}=h;
 const player=state.GameState.player,before=JSON.stringify([...records]),put=state.db.chats.bulkPut;
 state.db.chats.bulkPut=async function(rows){await put.call(this,rows);state.GameState.settings.activeApi='changed-during-restore';};
 assert.equal(await manager.restore(target,{guard:manager.captureRestoreGuard()}),false);
 assert.equal(state.GameState.player,player);
 assert.equal(JSON.stringify([...records]),before);
 assert.equal(state.GameState.settings.activeApi,'changed-during-restore');
 assert.match(h.notices.at(-1).message,/进度或配置已变化.*恢复点仍已保留/);
 assert.equal(manager.isBusy(),false);
});

test('a committed restore with a failed local mirror reports a warning and keeps its recovery point',async()=>{
 const h=harness(),{state,manager,target,records}=h;
 state.saveToLocalStorage=()=>false;
 assert.equal(await manager.restore(target),true);
 assert.equal(state.GameState.player.name,'旧日旅人');
 assert.deepEqual(records.get('chats:chat-one').messages.map(message=>message.id),['old']);
 assert.equal(manager.read().find(save=>save.recoveryBeforeLoad).player.name,'当前旅人');
 assert.equal(h.notices.at(-1).type,'info');
 assert.match(h.notices.at(-1).message,/进度已加载.*本地备份未保存.*恢复点已保留/);
 assert.equal(manager.isBusy(),false);
});

test('restoring from the title persists the game phase after entering the loaded life',async()=>{
 const h=harness(),{state,manager,target}=h,phases=[];
 state.GameState.phase='title';
 state.saveToLocalStorage=()=>{phases.push(state.GameState.phase);return true;};
 assert.equal(await manager.restore(target),true);
 assert.deepEqual(phases,['title','game']);
 assert.equal(state.GameState.phase,'game');
 assert.equal(h.notices.at(-1).type,'success');
});

test('a failed title-to-game phase mirror does not turn a committed restore into a false failure',async()=>{
 const h=harness(),{state,manager,target}=h;
 state.GameState.phase='title';
 state.GameState.player={name:''};
 state.saveToLocalStorage=()=>state.GameState.phase==='title';
 assert.equal(await manager.restore(target),true);
 assert.equal(state.GameState.phase,'game');
 assert.equal(state.GameState.player.name,'旧日旅人');
 assert.equal(h.notices.at(-1).type,'info');
 assert.match(h.notices.at(-1).message,/本地备份未保存/);
 assert.doesNotMatch(h.notices.at(-1).message,/恢复点已保留/);
 assert.equal(manager.isBusy(),false);
});
