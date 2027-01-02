const {appSource}=require('./helpers/app-source.cjs');
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {webcrypto}=require('node:crypto');
const TavernCore=require('../assets/js/tavern-core.js');
const CultivationCore=require('../assets/js/cultivation-core.js');
const WutanJourneyCore=require('../assets/js/wutan-journey-core.js');
const SummaryCore=require('../assets/js/summary-core.js');
const html=appSource();
const copy=value=>TavernCore.clone(value);

function source(name){
 const match=html.match(new RegExp('(?:async )?function '+name+'\\([^]*?\\n\\}'));
 assert.ok(match,name+' exists');return match[0];
}
function journeyContext(mode='rules'){
 let ctx={player:{name:'测试旅人',lifeId:'life-one',realm:'斗之气·一段',history:[],
  exploration:{locationId:'wutan-market',pose:{sceneId:'wutan'}}},
  economy:{gold:20},gameTime:{year:1,month:1,day:1,hour:8,minute:0,totalHours:0},
  worldState:{location:'乌坦城',specificSpot:'坊市'}};
 ctx.player=CultivationCore.setMode(ctx.player,mode);
 for(const [type,choice]of [['accept'],['prepare','patient'],['resolve','verify'],['claim']]){
  const current=WutanJourneyCore.state(ctx.player.wutanJourney);
  ctx=WutanJourneyCore.transition(ctx,{type,choice,source:'player',revision:current.revision,id:current.active?.id});
 }
 return ctx;
}
function game(mode='rules'){
 const settled=journeyContext(mode),storage=new Map(),records=new Map(),notices=[],requests=[],confirmations=[];
 const elements=new Map();
 const el=id=>{
  if(!elements.has(id))elements.set(id,{id,value:'',textContent:'',style:{},appendChild(child){elements.set(child.id,child);},remove(){elements.delete(id);}});
  return elements.get(id);
 };
 const table=name=>({
  async put(row){records.set(name+':'+row.id,copy(row));},
  async bulkPut(rows){for(const row of rows)await this.put(row);}
 });
 const db=Object.fromEntries(['chats','lorebooks','presets','characterCard','tavernSettings'].map(name=>[name,table(name)]));
 db.transaction=async(mode,tables,fn)=>{
  const before=new Map(records);let aborted=false;
  try{await fn({abort(){aborted=true;}});if(aborted)throw TavernCore.abortError();}
  catch(error){records.clear();for(const [key,value]of before)records.set(key,value);throw error;}
 };
 const chat={id:'chat-one',lifeId:'life-one',messages:[],variables:{},presetId:'preset',lorebookIds:[]};
 let reply='你向苏掌柜告别，走出坊市。';
 const s={TavernCore,CultivationCore,WutanJourneyCore,SummaryCore,
  TavernWiring:require('../assets/js/tavern-wiring.js'),PresetCore:require('../assets/js/preset-core.js'),
  ReplayGuard:require('../assets/js/replay-guard.js'),
  console,AbortController,crypto:webcrypto,URL,FormData,Blob,Date,Set,setTimeout,clearTimeout,db,
  GameState:{phase:'game',player:copy(settled.player),settings:{apis:[{id:'fixture',url:'https://progression.invalid/v1'}]},openWorldState:{facts:[]}},
  GameTime:copy(settled.gameTime),WorldState:copy(settled.worldState),Economy:copy(settled.economy),StudioState:{},QuestSystem:{quests:[]},
  TimeRewind:{snapshots:[],maxSnapshots:20},GameTabs:{canWrite:()=>true},
  tavernState:{isLoading:false,isSending:false,chats:[chat],activeChatId:chat.id,
   presets:[{id:'preset',settings:{openai_max_context:32768,openai_max_tokens:1024}}],lorebooks:[],activeLorebookIds:[],
   characterCard:{id:'active',name:'叙述者'},tavernSettings:{}},
  document:{getElementById:el,createElement(){return {id:'',textContent:'',className:'',remove(){elements.delete(this.id);}};}},
  localStorage:{getItem:key=>storage.get(key)||null,setItem:(key,value)=>storage.set(key,value)},
  confirm:message=>{confirmations.push(message);return true;},showToast:(msg,type)=>notices.push({msg,type}),
  showView(){},initGameWorld(){},closeAllModals(){},renderTavernMessages(){},renderTavernSessionList(){},updateTavernInfo(){},
  createDefaultTavernSettings:()=>({id:'main'}),getActiveChat:()=>s.tavernState.chats.find(c=>c.id===s.tavernState.activeChatId),
  createChatMessage:(role,content)=>({id:webcrypto.randomUUID(),role,content}),
  StreamParser:TavernCore.streamParser,
  callLLMStream:async(messages,options)=>{requests.push({messages:copy(messages),options});return reply;},
 };
 require('./helpers/game-services.cjs')(s);
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../assets/js/save-manager.js'),'utf8'),s);
 const names=['assembleTavernPrompt','prepareTavernRequest','getTavernReplayStamp','runTavernTurn',
  'setTavernSendingUI','stopTavernStream','regenerateLastTavern','parseUpstore','extractVariables','mergeVariables',
  'takeSnapshot','saveToLocalStorage','buildGameSnapshot','validateGameSnapshot','restoreGameSnapshot',
  'validateWebhook','restoreFromCloud','applyRestoreData','restoreFromLocal','doManualRestore'];
 for(const name of names)vm.runInContext(source(name),s);
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../assets/js/progression-runtime.js'),'utf8'),s);
 return {s,storage,records,notices,requests,confirmations,el,setReply:value=>{reply=value;}};
}
function progressionState(s){return JSON.stringify({realm:s.GameState.player.realm,cultivation:s.GameState.player.cultivation,
 wutan:s.GameState.player.wutanJourney,economy:s.Economy,time:s.GameTime});}
function modelUpgrade(){
 const realm='你的斗气境界已经达到斗圣。',condition='你的身体状态为右臂轻伤，尚未完全恢复。';
 return '<maintext>'+realm+condition+'</maintext><summary_updates>'+JSON.stringify([
  {field:'realm',value:'斗圣',evidence:realm},{field:'condition',value:'右臂轻伤',evidence:condition}
 ])+'</summary_updates><upstore>set:realm:斗帝 addSmallSum:xp:999 set:cultivation:forged set:wutanJourney:forged</upstore>';
}
function deferred(){let resolve;const promise=new Promise(done=>{resolve=done;});return {promise,resolve};}

test('requests include settled commission facts without a mode or an upgrade requirement',async()=>{
 const h=game(),{s}=h;
 await s.runTavernTurn('询问接下来的修行安排',false);
 assert.equal(h.requests.length,1);
 const sent=h.requests[0].messages.map(message=>message.content).join('\n');
 assert.doesNotMatch(sent,/修炼模式|规则修炼|自由叙事|修炼与突破按钮|本段进展/);
 assert.match(sent,/【委托历练】6 点/);
 assert.ok(sent.includes(SummaryCore.protocol));
 assert.match(sent,/乌坦行旅已结算事实.*声望1；完成1单/);
 assert.match(sent,/药箱错签.*已结清/);
 assert.match(sent,/金币 \+10，历练 \+6/);
 assert.match(sent,/不得重复奖励/);
 assert.equal(s.getActiveChat().messages.at(-1).role,'assistant');
});

test('only the generated talent entry in a legacy opening is updated for the model',async()=>{
 const {s,requests}=game();
 s.TALENTS=require('../assets/js/doupo-content.js').TALENTS;
 const old='先天道体：修炼速度+30%';
 const opening='【角色档案】\r\n姓名：测试旅人\r\n天赋词条：天火亲和；'+old+'\r\n自定义身世：'+old;
 const history=[s.createChatMessage('system',opening),s.createChatMessage('user',opening),s.createChatMessage('assistant','旧事重提。')];
 const saved=copy(history);
 s.getActiveChat().messages.push(...history);
 await s.runTavernTurn('谈谈我的天赋。',false);
 assert.equal(requests.length,1);
 const sent=requests[0].messages;
 const expected=opening.replace(old,'先天道体：天生亲和天地斗气，吐纳时更容易引气入体。');
 assert.ok(sent.some(m=>m.role==='system' && m.content.includes(expected)));
 assert.ok(sent.some(m=>m.role==='user' && m.content===opening));
 assert.deepEqual(copy(s.getActiveChat().messages.slice(0,3)),saved);
});

test('legacy flags do not let unsupported realm claims through, but evidenced injuries still settle',async()=>{
 const h=game(),{s}=h,before=progressionState(s);
 h.setReply(modelUpgrade().replace('你的斗气境界已经达到斗圣。','你想要试着突破。'));
 await s.runTavernTurn('查看当前境界与伤势',false);
 assert.equal(s.getActiveChat().messages.length,2);
 assert.equal(s.GameState.player.realm,'斗之气·一段');
 assert.equal(s.GameState.player.condition,'右臂轻伤');
 assert.equal(progressionState(s),before);
 assert.equal(s.GameState.player.summaryLedger.facts.some(row=>row.field==='realm'),false);
 assert.equal(h.records.get('tavernSettings:main').playerState.condition,'右臂轻伤');
 assert.equal(h.records.get('tavernSettings:main').playerState.realm,'斗之气·一段');
 assert.match(h.notices.find(row=>row.type==='info').msg,/部分概要状态缺少明确依据/);
});

test('old switches do not remove rules from chat or alter ledgers without evidence',async()=>{
 const h=game(),{s}=h,before=progressionState(s);
 s.GameState.settings.featureModules={version:1,enabled:{world:false,atlas:false,residence:false,progression:false}};
 const residence=s.ResidenceCore=require('../assets/js/residence-core.js'),flame=s.FlameCore=require('../assets/js/flame-core.js');
 s.BeautyChronicle=require('../assets/js/beauty-chronicle.js');
 s.GameState.settings.beautyApi={enabled:false};
 s.GameState.player.residence={version:1,places:{saved:{note:'旧宅'}}};
 s.GameState.player.flameChronicle={version:1,records:{19:{stage:'rumor',events:[]}}};
 const records=JSON.stringify([s.GameState.player.residence,s.GameState.player.flameChronicle]);
 h.setReply(modelUpgrade().replace('你的斗气境界已经达到斗圣。','你的斗气境界尚未达到斗圣。')+'<residence_updates>[]</residence_updates><flame_updates>[]</flame_updates>');
 await s.runTavernTurn('继续正文',false);
 assert.equal(h.requests.length,1);assert.equal(s.getActiveChat().messages.length,2);
 assert.equal(progressionState(s),before);
 assert.equal(JSON.stringify([s.GameState.player.residence,s.GameState.player.flameChronicle]),records);
 const sent=h.requests[0].messages.map(m=>m.content).join('\n');
 assert.ok(sent.includes(residence.protocol));assert.ok(sent.includes(flame.protocol));
 assert.ok(sent.includes(CultivationCore.protocol));
 assert.doesNotMatch(s.getActiveChat().messages.at(-1).content,/<residence_updates>|<flame_updates>/);
});

test('ordinary conversation leaves an older exploration record intact, including unrecognized details',async()=>{
 const h=game(),{s}=h;
 s.WorldCore=require('../assets/js/world-core.js');s.DoupoWorldData=require('../assets/js/world-data.js');
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../assets/js/world-bridge.js'),'utf8'),s);
 s.GameState.settings.featureModules={version:1,enabled:{world:false}};
 const old=s.WorldCore.initial(s.DoupoWorldData,'wutan-market','saved-world');
 old.localNote={title:'故地记录'};old.minutes=1;
 s.GameState.player.exploration=copy(old);
 await s.runTavernTurn('看向旧街',false);
 assert.equal(h.requests.length,1,JSON.stringify(h.notices));
 assert.match(h.requests[0].messages.map(m=>m.content).join('\n'),/地图已确认事实/);
 assert.deepEqual(copy(s.GameState.player.exploration),old);
 assert.deepEqual(h.records.get('tavernSettings:main').playerState.exploration,old);
});

test('gameplay resource failure before a turn keeps the draft and the previous saved conversation',async()=>{
 const h=game(),{s}=h,before=progressionState(s);
 s.FeatureRuntime={ensureConversation:async()=>{throw Error('模块暂时离线，请重试');}};
 h.el('tavern-input').value='保留这段草稿';
 await s.runTavernTurn('保留这段草稿',false);
 assert.equal(h.requests.length,0);assert.equal(s.getActiveChat().messages.length,0);
 assert.equal(progressionState(s),before);assert.equal(h.el('tavern-input').value,'保留这段草稿');
 assert.equal(s.tavernState.isSending,false);assert.match(h.notices.at(-1).msg,/重试/);
});

test('stopping a turn during gameplay loading immediately releases sending and keeps its draft and saved chat',async()=>{
 const h=game(),{s}=h,gate=deferred();
 s.FeatureModules={configure(){},ensure:()=>gate.promise};
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../assets/js/feature-runtime.js'),'utf8'),s);
 s.GameState.settings.featureModules={version:1,enabled:{world:false,residence:true,atlas:false,progression:false}};
 h.el('tavern-input').value='资源尚未载入时保留的草稿';
 const before=JSON.stringify(s.GameState.player),turn=s.runTavernTurn(h.el('tavern-input').value,false);
 assert.equal(s.tavernState.isSending,true);s.stopTavernStream();
 let finished=false;turn.then(()=>{finished=true;});await new Promise(resolve=>setImmediate(resolve));
 assert.equal(finished,true,'abort must settle the turn without waiting for the resource download');
 assert.equal(s.tavernState.isSending,false);assert.equal(h.el('tavern-input').disabled,false);
 assert.equal(h.el('tavern-input').value,'资源尚未载入时保留的草稿');assert.equal(s.getActiveChat().messages.length,0);
 assert.equal(h.requests.length,0);assert.equal(h.records.size,0);assert.equal(JSON.stringify(s.GameState.player),before);
 gate.resolve('residence');await new Promise(resolve=>setImmediate(resolve));
 assert.equal(h.requests.length,0);assert.equal(s.getActiveChat().messages.length,0,'a late download cannot resume the aborted turn');
});

test('regeneration uses built-in rules and keeps the old records without duplicating new ones',async()=>{
 const h=game(),{s}=h;let practiceCalls=0;
 s.GameState.settings.featureModules={version:1,enabled:{world:false,atlas:false,residence:false,progression:false}};
 s.GameState.player.beautyChronicle={version:1,people:{prior:{name:'原记录'}}};
 s.GameState.player.flameChronicle={version:1,records:{prior:{stage:'rumor'}}};
 s.GameState.player.residence={version:1,places:{old:{name:'旧居'}}};
 s.GameState.player.flameCase={seen:[0,1,2],answer:2};
 s.BeautyChronicle={clock:()=>null,update:async previous=>({version:1,people:{...previous.people,newPerson:{name:'本轮新人物'}}})};
 s.FlameCore={protocol:'异火记录',context:()=>'',visible:body=>body,extract:body=>({cleaned:body,updates:[],errors:[]}),
  apply:previous=>({state:{...previous,records:{...previous.records,newFlame:{stage:'rumor'}}},changes:['new'],errors:[]})};
 s.ResidenceCore={protocol:'驻地记录',context:()=>'',visible:body=>body,extract:body=>({cleaned:body,updates:[],errors:[]}),
  apply:previous=>({state:{...previous,places:{...previous.places,newPlace:{name:'本轮确认的新住所'}}},changes:['new'],errors:[]})};
 s.PracticeCore={recordPractice(player){practiceCalls++;player.sceneAgenda={version:1,items:[{id:'this-turn',status:'confirmed'}]};player.breathPractice=[{turn:'this-turn',observation:'气息稳定'}];}};
 await s.runTavernTurn('记录本轮人物、异火与驻地见闻',false);
 assert.equal(h.notices.some(row=>row.type==='error'),false,JSON.stringify(h.notices));
 const keys=['beautyChronicle','flameChronicle','flameCase','residence','sceneAgenda','breathPractice','exploration'];
 const settled=Object.fromEntries(keys.map(key=>[key,copy(s.GameState.player[key])]));
 assert.ok(settled.beautyChronicle.people.newPerson);assert.ok(settled.flameChronicle.records.newFlame);assert.ok(settled.residence.places.newPlace);
 await s.regenerateLastTavern();assert.equal(practiceCalls,2);
 assert.equal(h.requests.length,2);assert.equal(s.getActiveChat().messages.length,2);
 assert.deepEqual(Object.fromEntries(keys.map(key=>[key,copy(s.GameState.player[key])])),settled);
 const persisted=h.records.get('tavernSettings:main').playerState;
 assert.deepEqual(Object.fromEntries(keys.map(key=>[key,persisted[key]])),settled);
 assert.equal(h.notices.some(row=>row.type==='error'),false);
});

test('an old failed action can replay after loading map data without creating new exploration progress',async()=>{
 const h=game(),{s}=h;
 delete s.GameState.player.exploration;
 const send=s.callLLMStream;
 s.callLLMStream=async()=>{throw Error('模拟旧版中断');};
 await s.runTavernTurn('继续当前正文',false);
 const chat=s.getActiveChat(),id=chat.messages[0].id;
 assert.equal(chat.messages.length,1);s.callLLMStream=send;
 s.WorldMapBridge={isMoving:()=>false,ensure(){throw Error('do not initialize an old map on replay');},
  promptContext:()=>'',offerProposal:()=>false};
 await s.regenerateLastTavern();
 assert.equal(h.requests.length,1,JSON.stringify(h.notices));assert.equal(s.getActiveChat().messages[0].id,id);
 assert.equal(s.getActiveChat().messages.length,2);
 assert.equal(Object.hasOwn(s.GameState.player,'exploration'),false);
 assert.equal(Object.hasOwn(h.records.get('tavernSettings:main').playerState,'exploration'),false);
});

for(const mode of ['rules','free'])test('evidenced realm changes preserve rewards for old '+mode+' records',async()=>{
 const h=game(mode),{s}=h;
 const xp=s.GameState.player.cultivation.xp,journey=JSON.stringify(s.GameState.player.wutanJourney),gold=s.Economy.gold;
 h.setReply(modelUpgrade());
 await s.runTavernTurn('查看当前境界与伤势',false);
 assert.equal(s.GameState.player.realm,'斗圣');
 assert.equal(s.GameState.player.condition,'右臂轻伤');
 assert.equal(s.GameState.player.cultivation.mode,mode);
 assert.equal(h.records.get('tavernSettings:main').playerState.realm,'斗圣');
 assert.equal(s.GameState.player.summaryLedger.facts.filter(row=>row.field==='realm').length,1);
 assert.equal(s.GameState.player.cultivation.xp,xp);
 assert.equal(JSON.stringify(s.GameState.player.wutanJourney),journey);
 assert.equal(s.Economy.gold,gold);
 assert.doesNotMatch(h.requests[0].messages.map(message=>message.content).join('\n'),/修炼模式|规则修炼|自由叙事/);
});

test('narrative turns and regeneration cannot duplicate an already claimed commission reward',async()=>{
 const h=game(),{s}=h,before=progressionState(s);
 h.setReply(modelUpgrade());
 await s.runTavernTurn('向掌柜确认已领取的报酬',false);
 await s.regenerateLastTavern();
 await s.regenerateLastTavern();
 assert.equal(h.requests.length,3);
 assert.equal(s.getActiveChat().messages.length,2);
 assert.deepEqual(JSON.parse(progressionState(s)),{...JSON.parse(before),realm:'斗圣'});
 assert.equal(s.GameState.player.summaryLedger.facts.filter(row=>row.field==='realm').length,1);
 assert.equal(s.GameState.player.cultivation.awards.length,1);
 assert.equal(s.GameState.player.cultivation.xp,6);
 assert.equal(s.GameState.player.wutanJourney.completed,1);
 assert.equal(s.GameState.player.wutanJourney.history.length,1);
 assert.equal(s.Economy.gold,30);
 assert.equal(h.records.get('chats:chat-one').messages.length,2);
});

test('a local training after a narrative turn invalidates regeneration instead of restoring spent XP',async()=>{
 const h=game(),{s}=h;
 await s.runTavernTurn('记录领取委托报酬后的状态',false);
 const current=s.ProgressionRuntime.read();
 const next=CultivationCore.transition(current,{type:'train',id:'training-after-turn',expectedRevision:CultivationCore.read(current.player).revision});
 assert.equal(s.ProgressionRuntime.commit(next,current),true);
 const trained=progressionState(s);
 await s.regenerateLastTavern();
 assert.equal(h.requests.length,1);
 assert.equal(progressionState(s),trained);
 assert.equal(s.GameState.player.cultivation.xp,3);
 assert.equal(s.Economy.gold,28);
 assert.match(h.notices.at(-1).msg,/已变化.*阻止重演覆盖/);
});

test('full backup export and actual restoration preserve cultivation, commission history and rewind states',async()=>{
 const h=game(),{s}=h;
 await s.runTavernTurn('记下首单完成后的修行安排',false);
 const expected=progressionState(s),save=s.buildGameSnapshot();
 const decoded=s.SaveManager.parseBackup(s.SaveManager.serialize(save));
 assert.equal(decoded.player.cultivation.xp,6);
 assert.equal(decoded.player.wutanJourney.completed,1);
 assert.equal(decoded.snapshots[0].player.cultivation.xp,6);
 const current=s.ProgressionRuntime.read();
 s.ProgressionRuntime.commit(CultivationCore.transition(current,{type:'train',id:'later-training',expectedRevision:CultivationCore.read(current.player).revision}),current);
 assert.notEqual(progressionState(s),expected);
 const result=await s.restoreGameSnapshot(decoded);
 assert.equal(result.persisted,true);
 assert.equal(progressionState(s),expected);
 assert.equal(s.TimeRewind.snapshots[0].player.wutanJourney.completed,1);
 assert.equal(h.records.get('tavernSettings:main').playerState.cultivation.xp,6);
 assert.equal(JSON.parse(h.storage.get('doupo_runtime')).player.wutanJourney.completed,1);
});

test('training quota failure leaves XP, money, clock, rewind history and the last runtime envelope intact',()=>{
 const h=game(),{s}=h;
 assert.equal(s.saveToLocalStorage(),true);
 const before=progressionState(s),runtime=h.storage.get('doupo_runtime'),snapshots=JSON.stringify(s.TimeRewind.snapshots);
 const current=s.ProgressionRuntime.read();
 const next=CultivationCore.transition(current,{type:'train',id:'quota-training',expectedRevision:CultivationCore.read(current.player).revision});
 s.localStorage.setItem=()=>{throw Error('quota');};
 assert.throws(()=>s.ProgressionRuntime.commit(next,current),/本次修行已撤回/);
 assert.equal(progressionState(s),before);
 assert.equal(h.storage.get('doupo_runtime'),runtime);
 assert.equal(JSON.stringify(s.TimeRewind.snapshots),snapshots);
 assert.equal(s.ProgressionRuntime.isBusy(),false);
});

test('restore checkpoint quota failure cannot roll back the newer training or commission progress',async()=>{
 const h=game(),{s}=h,save=s.buildGameSnapshot();
 const current=s.ProgressionRuntime.read();
 s.ProgressionRuntime.commit(CultivationCore.transition(current,{type:'train',id:'new-training',expectedRevision:CultivationCore.read(current.player).revision}),current);
 const before=progressionState(s),records=JSON.stringify([...h.records]);
 s.localStorage.setItem=()=>{throw Error('quota');};
 assert.equal(await s.SaveManager.restore(save),false);
 assert.equal(progressionState(s),before);
 assert.equal(JSON.stringify([...h.records]),records);
 assert.equal(s.SaveManager.isBusy(),false);
});

function cloud(h,backup){
 const {s}=h,body=deferred(),started=deferred();let calls=0,restores=0;
 s.GameState.settings.discordWebhook='https://discord.com/api/webhooks/123456789012345678/SYNTHETIC_TEST_ONLY';
 s.GameState.settings.lastBackupIds=['synthetic-message'];
 const restore=s.SaveManager.restore;
 s.SaveManager.restore=(...args)=>{restores++;return restore(...args);};
 s.fetch=async()=>{
  calls++;
  if(calls===1)return {ok:true,json:async()=>({attachments:[{url:'https://example.invalid/synthetic-backup.json'}]})};
  return {ok:true,text:()=>{started.resolve();return body.promise;}};
 };
 return {started:started.promise,release:()=>body.resolve(JSON.stringify(backup)),get restores(){return restores;},get calls(){return calls;}};
}

test('the actual cloud restore rejects a downloaded backup after a new narrative turn completes',async()=>{
 const h=game(),{s}=h,backup=s.buildGameSnapshot(),download=cloud(h,backup);
 const pending=s.restoreFromCloud();await download.started;
 await s.runTavernTurn('等待下载时继续新的剧情',false);
 const current=JSON.stringify(s.GameState.player),messages=JSON.stringify(s.getActiveChat().messages);
 download.release();assert.equal(await pending,false);
 assert.equal(download.calls,2);
 assert.equal(download.restores,1);
 assert.equal(JSON.stringify(s.GameState.player),current);
 assert.equal(JSON.stringify(s.getActiveChat().messages),messages);
 assert.equal(h.confirmations.length,0);
 assert.equal(h.storage.has('doupo_saves'),false);
 assert.match(h.notices.at(-1).msg,/读取备份期间人生进度或配置已变化/);
});

test('a successful actual cloud download uses unified restoration and preserves the displaced trained state',async()=>{
 const h=game(),{s}=h,backup=s.buildGameSnapshot();
 const current=s.ProgressionRuntime.read();
 s.ProgressionRuntime.commit(CultivationCore.transition(current,{type:'train',id:'training-before-download',expectedRevision:CultivationCore.read(current.player).revision}),current);
 const download=cloud(h,backup),pending=s.restoreFromCloud();await download.started;
 download.release();assert.equal(await pending,true);
 assert.equal(download.restores,1);
 assert.equal(h.confirmations.length,1);
 assert.match(h.confirmations[0],/云端备份/);
 assert.equal(s.GameState.player.cultivation.xp,6);
 const recovery=s.SaveManager.read().find(save=>save.recoveryBeforeLoad);
 assert.equal(recovery.player.cultivation.xp,3);
 assert.equal(recovery.player.wutanJourney.completed,1);
 assert.equal(recovery.economy.gold,28);
 assert.equal(s.SaveManager.isBusy(),false);
});

test('rebuilding the tavern keeps the rewind count aligned with persisted training and commission snapshots',()=>{
 const h=game(),{s}=h;
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../assets/js/wutan-journey-ui.js'),'utf8'),s);
 for(const name of ['updateTavernInfo','buildTavern'])vm.runInContext(source(name),s);
 s.GameTabs.restoreDraft=()=>{};
 // Replacing the toolbar recreates its label from the HTML, as the browser does.
 Object.defineProperty(h.el('game-view-tavern'),'innerHTML',{set(value){
  const label=value.match(/id="tavern-rewind-label">([^<]*)/);
  assert.ok(label,'the rebuilt toolbar has a rewind label');
  h.el('tavern-rewind-label').textContent=label[1];
 }});
 const current=s.ProgressionRuntime.read();
 assert.equal(s.ProgressionRuntime.commit(CultivationCore.transition(current,
  {type:'train',id:'toolbar-training',expectedRevision:CultivationCore.read(current.player).revision}),current),true);
 const journey=WutanJourneyCore.state(s.GameState.player.wutanJourney);
 assert.equal(s.WutanJourneyUI.act({type:'accept',revision:journey.revision,id:journey.active?.id,source:'player'}),true);
 assert.equal(s.TimeRewind.snapshots.length,2);
 assert.equal(h.el('tavern-rewind-label').textContent,'回溯 · 2');
 const expected=JSON.stringify(s.TimeRewind.snapshots);
 const restored=s.SaveManager.loadRewind(h.records.get('tavernSettings:rewind:life-one'));
 assert.equal(JSON.stringify(restored),expected);
 s.buildTavern();
 assert.equal(h.el('tavern-rewind-label').textContent,'回溯 · 2');
 assert.equal(JSON.stringify(s.TimeRewind.snapshots),expected);
 s.TimeRewind.snapshots=restored;
 s.buildTavern();
 assert.equal(h.el('tavern-rewind-label').textContent,'回溯 · 2');
 assert.equal(JSON.stringify(s.TimeRewind.snapshots),expected);
});
