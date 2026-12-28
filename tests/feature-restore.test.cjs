const {appSource}=require('./helpers/app-source.cjs');
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {webcrypto}=require('node:crypto');
const core=require('../assets/js/tavern-core.js');
const html=appSource();
const copy=value=>core.clone(value);
const names=['world','residence','atlas','progression'];
const modules=enabled=>({version:1,enabled:Object.fromEntries(names.map(name=>[name,enabled]))});
const source=name=>{
 const match=html.match(new RegExp('(?:async )?function '+name+'\\([^]*?\\n\\}'));
 assert.ok(match,name+' exists');return match[0];
};

function harness({storage=new Map(),records=new Map(),writable=true}={}){
 const notices=[],writes=[],dbWrites=[];
 let failLocal=false,failTransaction=false;
 const rows=name=>[...records].filter(([key])=>key.startsWith(name+':')).map(([,row])=>copy(row));
 const table=name=>({
  async get(id){const row=records.get(name+':'+id);return row===undefined?undefined:copy(row);},
  async toArray(){return rows(name);},
  orderBy(){return {reverse(){return this;},async toArray(){return rows(name);}};},
  async put(row){dbWrites.push({table:name,id:row.id,modules:copy(s.GameState.settings.featureModules)});records.set(name+':'+row.id,copy(row));},
  async bulkPut(items){for(const row of items)await this.put(row);}
 });
 const db=Object.fromEntries(['chats','lorebooks','presets','characterCard','tavernSettings'].map(name=>[name,table(name)]));
 db.transaction=async(mode,tables,callback)=>{
  const before=new Map([...records].map(([key,row])=>[key,copy(row)]));
  try{await callback();if(failTransaction)throw Error('synthetic database failure');}
  catch(error){records.clear();for(const [key,row]of before)records.set(key,row);throw error;}
 };
 const s={TavernCore:core,Blob,URL,URLSearchParams,crypto:webcrypto,Date,setTimeout,clearTimeout,console,db,
  GameState:{phase:'title',player:{name:'',race:'',history:[],inventory:[]},settings:{apis:[]},openWorldState:{facts:[]}},
  GameTime:{year:1,month:1,day:1,hour:8},WorldState:{location:'乌坦城'},Economy:{gold:20},StudioState:{},QuestSystem:{quests:[]},
  TimeRewind:{snapshots:[],maxSnapshots:20},
  tavernState:{isLoading:true,isSending:false,chats:[],activeChatId:null,lorebooks:[],presets:[],activeLorebookIds:[],tavernSettings:{}},
  GameTabs:{canWrite:()=>writable},
  document:{getElementById:()=>null,querySelector:()=>null,querySelectorAll:()=>[],addEventListener(){}},
  window:{location:{search:'',pathname:'/'},history:{replaceState(){}}},
  localStorage:{getItem:key=>storage.get(key)||null,setItem(key,value){
   if(failLocal)throw Error('synthetic quota');
   writes.push({key,value});storage.set(key,value);
  }},
  showToast:(message,type)=>notices.push({message,type}),
  createDefaultLorebook:()=>({id:'default-book',catalogVersion:3,entries:[]}),
  createPreset:()=>({id:'preset',prompts:[],settings:{}}),
  createDefaultCharacterCard:()=>({id:'active',name:'叙述者'}),
  createDefaultTavernSettings:()=>({id:'main'}),
  renderTavernMessages(){},renderTavernSessionList(){},updateTavernInfo(){},initGameWorld(){}
 };
 require('./helpers/game-services.cjs')(s);
 for(const file of ['feature-modules.js','feature-runtime.js','save-manager.js']){
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../assets/js',file),'utf8'),s);
 }
 for(const name of ['loadFromLocalStorage','saveToLocalStorage','syncTavernSettingsFromLocal',
  'initTavernDB','initializeGamePage','buildGameSnapshot','validateGameSnapshot','restoreGameSnapshot','stopTavernStream']){
  vm.runInContext(source(name),s);
 }
 s.getSaves=()=>s.SaveManager.read();
 return {s,storage,records,notices,writes,dbWrites,setFailLocal(value){failLocal=value;},setFailTransaction(value){failTransaction=value;}};
}

function runtime(settings={},player={name:'旧旅人',race:'human',lifeId:'old-life',history:[],inventory:[]}){
 return JSON.stringify({version:2,settings:{apis:[],...settings},player,phase:'game',economy:{gold:20}});
}
function assertCurrent(settings) {
 assert.equal(Object.hasOwn(settings,'featureModules'),false);
 assert.equal(Object.hasOwn(settings,'featureModulesUpdatedAt'),false);
}
function assertBuiltIn(s) {
 assert.ok(names.every(name=>s.FeatureModules.isEnabled(name)));
 assertCurrent(s.GameState.settings);assertCurrent(s.tavernState.tavernSettings);
 assert.equal(s.FeatureRuntime.conversationReady(),false,'startup does not fetch rules');
 for(const id of names)assert.equal(s.FeatureModules.loaded(id),false);
}

test('a fresh installation uses built-in gameplay before the first write without generating preferences',async()=>{
 const h=harness();
 await h.s.initializeGamePage();
 assertBuiltIn(h.s);
 assert.equal(h.s.GameState.player.lifeId,undefined);
 assert.equal(h.s.tavernState.activeChatId,null);
 assert.ok(h.dbWrites.length>0);
 assert.ok(h.dbWrites.every(write=>write.modules===undefined));
 const first=h.writes.find(write=>write.key==='doupo_runtime');
 assertCurrent(JSON.parse(first.value).settings);
 assertCurrent(JSON.parse(h.storage.get('doupo_settings')));
});

test('an existing local player without module settings keeps unrelated settings',async()=>{
 const storage=new Map([['doupo_runtime',runtime({systemRules:'keep these rules',battle:{enabled:false}})]]),h=harness({storage});
 await h.s.initializeGamePage();
 assertBuiltIn(h.s);
 assert.equal(h.s.GameState.settings.systemRules,'keep these rules');
 assert.equal(h.s.GameState.settings.battle.enabled,false);
 assert.equal(h.s.GameState.player.name,'旧旅人');
});

test('legacy settings-only storage is detected before startup generates a new runtime',async()=>{
 const h=harness({storage:new Map([['doupo_settings',JSON.stringify({apis:[],systemRules:'existing settings'})]])});
 await h.s.initializeGamePage();
 assertBuiltIn(h.s);
 assert.equal(h.s.GameState.settings.systemRules,'existing settings');
});

test('existing database-only chats keep their messages without gating gameplay',async()=>{
 const chat={id:'old-chat',lifeId:'old-life',messages:[{role:'assistant',content:'保留的正文'}]};
 const records=new Map([['chats:old-chat',chat],['tavernSettings:main',{id:'main',activeChatId:'old-chat',
  playerState:{name:'数据库旅人',race:'human',lifeId:'old-life',history:[],inventory:[]},playerStateAt:10}]]);
 const h=harness({records});await h.s.initializeGamePage();
 assertBuiltIn(h.s);
 assert.equal(h.s.GameState.player.name,'数据库旅人');
 assert.deepEqual(records.get('chats:old-chat'),chat);
});

test('a named save alone stays unchanged across the first autosave',async()=>{
 const saved={id:'old-save',player:{name:'存档旅人'}};
 const h=harness({storage:new Map([['doupo_saves',JSON.stringify([saved])]])});
 await h.s.initializeGamePage();
 assertBuiltIn(h.s);
 assertCurrent(JSON.parse(h.writes.find(write=>write.key==='doupo_runtime').value).settings);
 assert.equal(h.storage.get('doupo_saves'),JSON.stringify([saved]));
});

for(const [source,values] of [
 ['runtime',modules(false)],['legacy settings',modules(false)],['database',modules(false)],
 ['partial',{version:1,enabled:{world:false,progression:false}}],['unrecognized',{version:8,enabled:'old'}]
])test('retired switches from '+source+' cannot hide gameplay or block loading',async()=>{
 const settings={featureModules:values,featureModulesUpdatedAt:Number.MAX_SAFE_INTEGER,systemRules:'preserve'};
 const storage=new Map(),records=new Map();
 if(source==='database')records.set('tavernSettings:main',{id:'main',...settings});
 else if(source==='legacy settings')storage.set('doupo_settings',JSON.stringify(settings));
 else storage.set('doupo_runtime',runtime(settings));
 const h=harness({storage,records});await h.s.initializeGamePage();
 assertBuiltIn(h.s);
 assert.equal((source==='database'?h.s.tavernState.tavernSettings:h.s.GameState.settings).systemRules,'preserve');
 assertCurrent(JSON.parse(storage.get('doupo_runtime')).settings);
 const next=h.s.buildGameSnapshot();assertCurrent(next.settings);assertCurrent(next.tavern.settings);
});

test('restoring a pre-switch full save keeps gameplay records and local credentials',async()=>{
 const h=harness();await h.s.initializeGamePage();
 h.s.GameState.settings.apis=[{id:'local',url:'https://example.invalid',apiKey:'SYNTHETIC_LOCAL_KEY'}];
 const saved=h.s.buildGameSnapshot();delete saved.settings.featureModules;delete saved.settings.featureModulesUpdatedAt;
 saved.player.lifeId='restored-life';saved.player.name='还原旅人';saved.player.race='human';saved.player.cultivation={mode:'rules',xp:12};
 saved.player.wutanJourney={completed:2};saved.player.residence={places:[{name:'旧驻地'}]};
 saved.snapshots=[{id:'point',chatId:'saved-chat',messages:[],player:copy(saved.player)}];
 saved.tavern.activeChatId='saved-chat';saved.tavern.chats=[{id:'saved-chat',lifeId:saved.player.lifeId,messages:[],variables:{}}];
 const result=await h.s.restoreGameSnapshot(saved);
 assert.equal(result.persisted,true);
 assertBuiltIn(h.s);
 assert.deepEqual(copy(h.s.GameState.player),saved.player);
 assert.deepEqual(copy(h.s.TimeRewind.snapshots),saved.snapshots);
 assert.equal(h.s.GameState.settings.apis[0].apiKey,'SYNTHETIC_LOCAL_KEY');
 assertCurrent(h.records.get('tavernSettings:main'));
});

test('a full import ignores both sets of switches without changing its source, ledgers, or independent modes',async()=>{
 const h=harness();await h.s.initializeGamePage();const saved=h.s.buildGameSnapshot();
 Object.assign(saved.settings,{featureModules:modules(false),featureModulesUpdatedAt:99,
   battle:{enabled:false},sceneDialogue:{enabled:false},beautyApi:{enabled:false}});
 Object.assign(saved.tavern.settings,{featureModules:modules(false),featureModulesUpdatedAt:111,userName:'旧称'});
 Object.assign(saved.player,{lifeId:'imported-life',name:'导入旅人',race:'human',residence:{places:[{name:'仍然保留的驻地'}]},exploration:{version:1,visited:['qingshan']},
   flameChronicle:{records:{19:{stage:'heard'}}},beautyChronicle:{people:{legacy:{name:'旧识'}}},
   cultivation:{mode:'rules',xp:6},wutanJourney:{completed:1}});
 const original=copy(saved);
 await h.s.restoreGameSnapshot(saved);
 assert.deepEqual(saved,original);assertBuiltIn(h.s);
 const next=h.s.buildGameSnapshot();assertCurrent(next.settings);assertCurrent(next.tavern.settings);
 assert.deepEqual(next.player,saved.player);
 for(const key of ['battle','sceneDialogue','beautyApi'])assert.equal(next.settings[key].enabled,false,key);
 assert.equal(next.tavern.settings.userName,'旧称');
 const main=h.records.get('tavernSettings:main');assertCurrent(main);
 assert.deepEqual(main.playerState,saved.player);
});

test('stale switches in a failed local mirror cannot undo the database restore on restart',async()=>{
 const h=harness();await h.s.initializeGamePage();const saved=h.s.buildGameSnapshot();
 saved.settings.featureModules=modules(false);saved.tavern.settings.featureModules=modules(false);
 saved.player.name='重载旅人';saved.player.breathPractice=[{turn:'old',method:'数息收气',observation:'气息平稳'}];
 const old=JSON.parse(h.storage.get('doupo_runtime'));old.settings.featureModules=modules(false);
 h.storage.set('doupo_runtime',JSON.stringify(old));h.setFailLocal(true);
 const result=await h.s.restoreGameSnapshot(saved);
 assert.equal(result.persisted,false);
 assert.deepEqual(JSON.parse(h.storage.get('doupo_runtime')).settings.featureModules,modules(false));
 assertCurrent(h.records.get('tavernSettings:main'));
 const reloaded=harness(h);await reloaded.s.initializeGamePage();
 assertBuiltIn(reloaded.s);
 assert.equal(reloaded.s.GameState.player.name,saved.player.name);
 assert.deepEqual(copy(reloaded.s.GameState.player.breathPractice),saved.player.breathPractice);
 assertCurrent(JSON.parse(h.storage.get('doupo_runtime')).settings);
});

test('a player-only restore replaces the rewind record even if the local mirror fails',async()=>{
 const h=harness();await h.s.initializeGamePage();
 const player={...copy(h.s.GameState.player),name:'载入旅人'};
 const point={id:'imported',chatId:'a',messages:[],player};
 const key='tavernSettings:rewind:'+player.lifeId;
 h.records.set(key,h.s.SaveManager.rewindRecord(player.lifeId,[{...point,id:'stale'}]));
 h.setFailLocal(true);
 const result=await h.s.restoreGameSnapshot({version:2,player,snapshots:[point]});
 assert.equal(result.persisted,false);
 const reloaded=harness(h);await reloaded.s.initializeGamePage();
 assert.equal(reloaded.s.GameState.player.name,player.name);
 assert.deepEqual(copy(reloaded.s.TimeRewind.snapshots),[point]);
});

for (const stamp of [99,100,101])test('player recovery ignores conflicting preference timestamps ('+stamp+')',async()=>{
 const records=new Map([['tavernSettings:main',{id:'main',featureModules:modules(false),featureModulesUpdatedAt:100,
  playerState:{name:'数据库角色',lifeId:'life',history:[],inventory:[]},playerStateAt:1000}]]);
 const storage=new Map([['doupo_runtime',runtime({featureModules:modules(true),featureModulesUpdatedAt:stamp,playerSavedAt:50})]]);
 const h=harness({storage,records});await h.s.initializeGamePage();
 assertBuiltIn(h.s);
 assert.equal(h.s.GameState.player.name,'数据库角色');
});

test('failed database restoration leaves gameplay records and the loader unchanged',async()=>{
 const h=harness();await h.s.initializeGamePage();const saved=h.s.buildGameSnapshot();
 const player=copy(h.s.GameState.player),previous=JSON.stringify([...h.records]);
 saved.settings.featureModules=modules(false);saved.player.name='不应写入';h.setFailTransaction(true);
 await assert.rejects(h.s.restoreGameSnapshot(saved),/synthetic database failure/);
 assertBuiltIn(h.s);
 assert.deepEqual(copy(h.s.GameState.player),player);assert.equal(JSON.stringify([...h.records]),previous);
});

test('a read-only page does not initialize migrations or write module defaults',async()=>{
 const h=harness({writable:false});
 await h.s.initializeGamePage();await h.s.initTavernDB();
 assert.equal(h.storage.size,0);assert.equal(h.records.size,0);
 assert.equal(h.writes.length,0);assert.equal(h.dbWrites.length,0);
 assert.equal(h.s.GameState.settings.featureModules,undefined);
});
