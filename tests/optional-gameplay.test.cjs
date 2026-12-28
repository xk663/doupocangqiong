const {appSource}=require('./helpers/app-source.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const TavernCore = require('../assets/js/tavern-core.js');
const ResidenceCore = require('../assets/js/residence-core.js');
const WorldCore = require('../assets/js/world-core.js');
const DoupoWorldData = require('../assets/js/world-data.js');
const CultivationCore = require('../assets/js/cultivation-core.js');
const WutanJourneyCore = require('../assets/js/wutan-journey-core.js');
const clone = value => JSON.parse(JSON.stringify(value));

function fixture() {
  const notices = [], input = {value:'',focus(){}}, requests = [];
  const c = {TavernCore,ResidenceCore,WorldCore,DoupoWorldData,CultivationCore,WutanJourneyCore,
    GameState:{phase:'game',player:{name:'行旅者',lifeId:'life-one',realm:'斗之气一段',history:[],inventory:[]},settings:{}},
    WorldState:{location:'乌坦城',specificSpot:'坊市'},Economy:{gold:20},QuestSystem:{quests:[]},
    GameTime:{year:1,month:2,day:3,hour:8,minute:5,totalHours:0},
    tavernState:{activeChatId:'chat-one',tavernSettings:{}},
    document:{getElementById:id=>id==='tavern-input'?input:null,querySelector:()=>null},
    showToast:message=>notices.push(message),switchGameView:view=>requests.push(view),
    saveToLocalStorage:()=>true,db:{},console};
  require('./helpers/game-services.cjs')(c);
  function load(...names) {for(const name of names)vm.runInContext(fs.readFileSync(require.resolve('../assets/js/'+name+'.js'),'utf8'),c);}
  c.GameState.settings.featureModules={version:1,enabled:{world:false,residence:false,atlas:false,progression:false}};
  return {c,notices,input,requests,load};
}

test('ordinary scene capture works without any map or residence UI and preserves the saved clock',()=>{
  const h=fixture();h.load('scene-dialogue');
  let scene=h.c.SceneDialogue.capture(null);
  assert.equal(scene.time,'1年2月3日 08:05');assert.equal(scene.mapFacts,'');assert.equal(scene.target,null);
  h.c.GameState.player.beautyChronicle={clock:{label:'正文时刻'}};
  assert.equal(h.c.SceneDialogue.capture(null).time,'正文时刻');
});

test('disabling scene linking detaches its routing while retaining draft text and its existing scene ledger',()=>{
  const h=fixture();h.load('scene-dialogue');const s=h.c.SceneDialogue;
  s.draft('【驻地行动】\n等人来访。','residence');assert.ok(h.input.sceneDraft);
  const draft=h.input.value;h.c.GameState.settings.sceneDialogue={enabled:false,residence:'missing-api'};
  assert.equal(s.intent(draft),null);assert.equal(s.capture({source:'residence'}).target,null);
  assert.equal(s.draft('替换现有草稿','residence'),false);assert.equal(h.input.value,draft);
  const options={};s.route(options,{target:{source:'residence'}});assert.deepEqual(options,{});
  const ledger={version:1,items:[{id:'old',kind:'visit',status:'open',subject:'来客'}]};
  const scene={world:h.c.WorldState,target:null};
  assert.equal(s.context(ledger,scene),'');assert.equal(s.apply(ledger,[], '',scene,'turn',[]),ledger);
});

test('an old map can provide prompt facts and receive a suggestion without changing the save',()=>{
  const h=fixture();h.load('world-bridge');const b=h.c.WorldMapBridge;
  const old=WorldCore.initial(DoupoWorldData,'wutan-market','old-world');old.extra={keep:true};
  h.c.GameState.player.exploration=old;const before=JSON.stringify(h.c.GameState);
  assert.match(b.promptContext(),/地图已确认事实/);
  assert.equal(b.offerProposal('<world_action>{"type":"travel","targetId":"qingshan"}</world_action>','chat-one'),true);
  assert.equal(b.getProposal().targetId,'qingshan');
  assert.equal(h.c.GameState.player.exploration,old);assert.equal(JSON.stringify(h.c.GameState),before);
});

test('unsupported map data is left intact and never overwritten by a read-only preview',()=>{
  const h=fixture();h.load('world-bridge');const b=h.c.WorldMapBridge;
  const old={version:9,locationId:'custom-old-place',unknown:{mustStay:true}};
  h.c.GameState.player.exploration=old;const before=JSON.stringify(h.c.GameState);
  assert.equal(b.promptContext(),'');assert.throws(()=>b.getContext(false),/版本不受支持/);
  assert.equal(JSON.stringify(h.c.GameState),before);
});

test('a cancelled move cannot settle and the same world can resume walking',()=>{
  const h=fixture();h.load('world-bridge');const b=h.c.WorldMapBridge;
  h.c.GameState.player.exploration=WorldCore.initial(DoupoWorldData,'wutan-market','optional-world');
  const id=b.beginMovement();assert.ok(id);const before=JSON.stringify([h.c.GameState.player,h.c.Economy,h.c.GameTime]);
  b.cancelMovement();assert.equal(b.finishMovement(id,{type:'walk',sceneId:'wutan',x:32,y:65,mode:'walk'}),null);
  assert.equal(b.isMoving(),false);assert.equal(JSON.stringify([h.c.GameState.player,h.c.Economy,h.c.GameTime]),before);
  assert.ok(b.beginMovement());b.cancelMovement();
});

test('residence is accessible without a loaded map and does not grant property or overwrite a draft',()=>{
  const h=fixture();h.load('scene-dialogue','residence-ui');const r=h.c.ResidenceUI;
  const before=JSON.stringify(h.c.GameState.player);
  assert.equal(r.draft('驻地草稿'),true);assert.equal(h.input.value,'驻地草稿');
  assert.equal(h.input.sceneDraft.source,'residence');
  assert.equal(r.draft('新行动'),false);assert.equal(h.input.value,'驻地草稿');
  assert.equal(JSON.stringify(h.c.GameState.player),before);
});

test('notebook and practice are available while evidence and practice prerequisites remain enforced',()=>{
  const h=fixture();h.load('scene-dialogue','practice-core','journey-notes');const n=h.c.JourneyNotes;
  n.clue(0);n.conclude(2);assert.equal(h.c.GameState.player.flameCase.answer,undefined);
  n.clue(1);n.clue(2);n.conclude(2);
  assert.deepEqual(clone(h.c.GameState.player.flameCase),{seen:[0,1,2],answer:2});
  assert.match(n.cluePanel(),/沙井青光/);
  n.practice('verify');assert.equal(h.input.value,'');
  n.practice('breath');assert.match(h.input.value,/静修课/);
  const user={id:'turn',content:h.input.value};
  n.recordPractice(h.c.GameState.player,user,'屋外下雨了。');
  assert.equal(h.c.GameState.player.breathPractice,undefined);
  n.recordPractice(h.c.GameState.player,user,'气息散去。');
  assert.match(n.practicePanel(),/气息散去/);
});

test('case actions cannot invalidate an in-flight reply or memory/lore edit when the world is absent',()=>{
  const h=fixture();h.load('journey-notes');
  const c=h.c,n=c.JourneyNotes;let saves=0;c.saveToLocalStorage=()=>{saves++;return true;};
  assert.equal(typeof c.WorldMapBridge,'undefined');
  for(const flag of ['isSending','isLoading','isEditingMemory','isEditingLore']){
    c.GameState.player.flameCase={seen:[0,1,2],answer:0};
    const owner=c.GameState.player,stamp=JSON.stringify(owner);c.tavernState[flag]=true;
    n.clue(1);n.conclude(2);
    assert.equal(c.GameState.player,owner,flag+' must keep the pending operation owner');
    assert.equal(JSON.stringify(owner),stamp,flag+' must keep its validation fingerprint');
    assert.equal(saves,0,flag+' must not write a competing save');c.tavernState[flag]=false;
  }
  n.conclude(2);assert.equal(c.GameState.player.flameCase.answer,2);assert.equal(saves,1);
});

test('case actions respect independent UI transactions and read-only tabs without a loaded map',()=>{
  const h=fixture();h.load('journey-notes');
  const c=h.c,n=c.JourneyNotes;let saves=0;c.saveToLocalStorage=()=>{saves++;return true;};
  c.GameState.player.flameCase={seen:[0,1,2],answer:0};
  const owner=c.GameState.player,stamp=JSON.stringify(owner);
  for(const name of ['SaveManager','BattleBridge','SummaryUI','ResidenceUI','BeautyRoster','PersonnelUI','CultivationUI','WutanJourneyUI','ProgressionRuntime']){
    const previous=c[name];c[name]={...previous,isBusy:()=>true};n.conclude(2);
    assert.equal(c.GameState.player,owner,name);assert.equal(JSON.stringify(owner),stamp,name);assert.equal(saves,0,name);
    if(previous)c[name]=previous;else delete c[name];
  }
  c.GameTabs={canWrite:()=>false};n.conclude(2);assert.equal(c.GameState.player,owner);assert.equal(saves,0);
  c.GameTabs.canWrite=()=>true;n.conclude(2);assert.equal(c.GameState.player.flameCase.answer,2);assert.equal(saves,1);
});

function inventoryFixture(action) {
  const h=fixture(),c=h.c;
  const html=appSource();
  const source=html.match(/function commitInventoryUse\([^]*?\n\}/);assert.ok(source);
  vm.runInContext(source[0],c);c.getTimeString=()=> '测试时刻';
  c.GameState.player.inventory=[{id:'item',qty:2,usable:true,action}];
  let writes=0,effects=0;
  c.saveToLocalStorage=()=>{writes++;return true;};
  return {...h,use:()=>c.commitInventoryUse('item',action,next=>{effects++;next.used=true;return '使用道具';}),
    get writes(){return writes;},get effects(){return effects;}};
}

test('inventory use cannot invalidate a pending reply or edit when world code has never loaded',()=>{
  for(const action of ['openFireGift','useGenderCapsule']){
    const h=inventoryFixture(action),c=h.c,owner=c.GameState.player,stamp=JSON.stringify(owner);
    assert.equal(typeof c.WorldMapBridge,'undefined');
    for(const flag of ['isSending','isLoading','isEditingMemory','isEditingLore']){
      c.tavernState[flag]=true;assert.equal(h.use(),false,action+':'+flag);
      assert.equal(c.GameState.player,owner);assert.equal(JSON.stringify(owner),stamp);
      assert.equal(h.effects,0);assert.equal(h.writes,0);c.tavernState[flag]=false;
    }
    assert.equal(h.use(),true);assert.equal(h.effects,1);assert.equal(h.writes,1);
    assert.equal(c.GameState.player.inventory[0].qty,1);assert.equal(c.GameState.player.history.length,1);
  }
});

test('inventory use waits for independent UI transactions and write ownership without consuming the item',()=>{
  const h=inventoryFixture('useGenderCapsule'),c=h.c,owner=c.GameState.player,stamp=JSON.stringify(owner);
  for(const name of ['SaveManager','BattleBridge','SummaryUI','ResidenceUI','BeautyRoster','PersonnelUI','CultivationUI','WutanJourneyUI','ProgressionRuntime']){
    const previous=c[name];c[name]={...previous,isBusy:()=>true};assert.equal(h.use(),false,name);
    assert.equal(c.GameState.player,owner);assert.equal(JSON.stringify(owner),stamp);assert.equal(h.writes,0);assert.equal(h.effects,0);
    if(previous)c[name]=previous;else delete c[name];
  }
  c.GameTabs={canWrite:()=>false};assert.equal(h.use(),false);assert.equal(c.GameState.player,owner);assert.equal(h.writes,0);
  c.GameTabs.canWrite=()=>true;assert.equal(h.use(),true);assert.equal(h.writes,1);assert.equal(h.effects,1);
  assert.equal(c.GameState.player.inventory[0].qty,1);
});

test('built-in progression retains rule mode and rewards while respecting read-only tabs and stale actions',()=>{
  const h=fixture();h.load('wutan-journey-ui','progression-runtime');
  h.c.GameState.player=CultivationCore.setMode(CultivationCore.awardXP(h.c.GameState.player,{id:'old-reward',amount:6,source:'旧委托'}),'rules');
  h.c.GameState.player.wutanJourney={version:1,revision:4,history:[{id:'old-order',text:'已结清'}]};
  const before=JSON.stringify([h.c.GameState.player,h.c.Economy,h.c.GameTime]);
  const r=h.c.ProgressionRuntime;assert.equal(r.blocked(),'');
  h.c.GameTabs={canWrite:()=>false};
  assert.match(r.blocked(),/只读/);assert.throws(()=>r.commit({},r.read()),/只读/);
  assert.equal(h.c.WutanJourneyUI.act({type:'accept',source:'player',revision:4}),false);
  h.c.GameTabs.canWrite=()=>true;assert.equal(r.blocked(),'');
  assert.equal(h.c.WutanJourneyUI.act({type:'accept',source:'player',revision:3}),false);
  assert.equal(JSON.stringify([h.c.GameState.player,h.c.Economy,h.c.GameTime]),before);
  assert.equal(CultivationCore.isRules(h.c.GameState.player),true);
});
