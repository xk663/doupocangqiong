const {appScripts}=require('./helpers/app-source.cjs');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {webcrypto}=require('node:crypto');
const rules=require('../assets/js/creation-rules.js');
const core=require('../assets/js/tavern-core.js');
function harness(){
 const elements=new Map(),storage=new Map(),notices=[];
 function element(id){if(!elements.has(id))elements.set(id,{id,innerHTML:'',textContent:'',style:{},value:'',classList:{add(){},remove(){},toggle(){}},focus(){},setAttribute(){},removeAttribute(){}});return elements.get(id);}
 const sandbox={confirm:()=>true,TitleMenu:require('../assets/js/title-menu.js'),CreationRules:rules,TavernCore:core,DoupoContent:core.clone(require('../assets/js/doupo-content.js')),LoreCatalog:require('../assets/js/lore-catalog.js'),LorebookCore:require('../assets/js/lorebook-core.js'),DoupoUserFlames:require('../assets/js/user-flames.js'),LoreCanon:require('../assets/js/lore-canon.js'),crypto:webcrypto,console:{warn(){},log(){},error(){}},AbortController,URL,URLSearchParams,Blob,FormData,structuredClone,
  document:{addEventListener(){},querySelectorAll(){return [];},querySelector(){return null;},getElementById:element},
  localStorage:{getItem(k){return storage.get(k)||null;},setItem(k,v){storage.set(k,v);}},
  setInterval(){return 1;},clearInterval(){},setTimeout(){return 1;},clearTimeout(){},requestAnimationFrame(){},cancelAnimationFrame(){}};
 sandbox.window=sandbox;require('./helpers/game-services.cjs')(sandbox);
 for(const script of appScripts())vm.runInContext(script,sandbox);
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../assets/js/creation-ui.js'),'utf8'),sandbox);
 vm.runInContext('globalThis.objects={GameState,RACES,IDENTITIES,TALENTS,TALENT_TIERS,DOUQI_ATTRS,DIFFICULTY,STAT_CONFIG};',sandbox);
 sandbox.showToast=(message,type)=>notices.push({message,type});
 sandbox.startNewGame();
 return {s:sandbox,o:sandbox.objects,el:element,storage,notices,p:sandbox.objects.GameState.player,catalog:sandbox.CreationUI.catalog()};
}
function fillPersonal(s){
 s.CreationUI.field('name','林舟');s.CreationUI.field('age','18');s.CreationUI.pick('gender','male');s.CreationUI.difficulty('normal');
}
test('fresh creation has six zeros, all points available, and live ledger updates',()=>{
 const {s,p,el,catalog}=harness(),ui=s.CreationUI;
 assert.equal(p.worldMode,'free');assert.deepEqual(Object.values(p.baseStats),[0,0,0,0,0,0]);
 assert.equal(p.performanceStats.hp,1);assert.equal(p.performanceStats.dp,0);
 assert.doesNotMatch(el('creation-content').innerHTML,/故事的边界|故事模式|creation-world-mode|已用 30/);
 const check=spent=>{
   assert.equal(p.pointsSpent,spent);
   assert.equal(el('creation-points-value').textContent,String(100-spent));
   assert.equal(el('creation-budget-detail').textContent,'已用 '+spent+' / 100 点');
   assert.match(el('creation-file-label').textContent,new RegExp('已用 '+spent+' / 100 点'));
   assert.equal(rules.ledger(p,catalog).find(x=>x.chapterId==='foundation').cost,spent);
 };
 check(0);ui.go('foundation',true);ui.nudge('strength',1);check(1);ui.setStat('soul',8);check(9);
 ui.nudge('strength',-1);check(8);ui.preset('balanced');check(30);
});
test('steps guard incomplete information and cannot advance by repeated next clicks',()=>{
 const {s,p,notices}=harness();s.creationNext();assert.equal(s.creationCurrentStep,0);assert.match(notices.at(-1).message,/姓名/);
 fillPersonal(s);s.CreationUI.go(5);assert.equal(s.creationCurrentStep,4);assert.match(notices.at(-1).message,/第 06 章「天赋」选择斗气主属性/);
 s.CreationUI.attribute('fire');s.CreationUI.go(5);assert.equal(s.creationCurrentStep,5);assert.equal(p.creationStep,5);
});
test('revisiting difficulty recalculates costs instead of refunding spent points',()=>{
 const {s,p}=harness();s.CreationUI.preset('balanced');s.CreationUI.pick('race','taixu');s.CreationUI.pick('identity','alchemist');assert.equal(p.pointsSpent,75);
 s.CreationUI.difficulty('easy');assert.equal(p.pointsSpent,75);assert.equal(p.points,150);
 s.CreationUI.difficulty('mortal');assert.ok(rules.validate(p,s.CreationUI.catalog()).some(e=>e.message.includes('点数不足')));
 s.CreationUI.pick('race','human');assert.equal(p.race,'human');assert.equal(p.pointsSpent,45);s.CreationUI.pick('identity','wanderer');assert.equal(p.pointsSpent,30);
});
test('stat changes clamp to range and available budget; displayed values stay live',()=>{
 const {s,p,el}=harness();s.CreationUI.difficulty('mortal');s.CreationUI.preset('balanced');s.updateStat('strength',20);assert.equal(p.baseStats.strength,5);
 s.updateStat('endurance',0);s.updateStat('strength',20);assert.equal(p.baseStats.strength,10);assert.equal(p.pointsSpent,30);assert.equal(el('perf-stat-pa').textContent,80);
 s.updateStat('speed',-99);assert.equal(p.baseStats.speed,0);s.updateStat('__proto__',20);assert.equal(Object.getPrototypeOf(p.baseStats).polluted,undefined);
});
test('stepper, slider, budget, limit and performance follow every change',()=>{
 const {s,p,el}=harness();
 s.CreationUI.difficulty('mortal');s.CreationUI.go(3,true);s.CreationUI.preset('balanced');
 assert.equal(el('stat-more-strength').disabled,true);assert.match(el('stat-budget').textContent,/先降低另一项/);
 s.CreationUI.nudge('strength',-1);assert.equal(el('stat-more-agility').disabled,false);assert.equal(el('slider-agility').max,6);
 s.CreationUI.nudge('agility',1);assert.equal(el('stat-more-agility').disabled,true);
 assert.equal(p.pointsSpent,30);assert.equal(el('stat-val-agility').textContent,6);
 s.CreationUI.preset('martial');assert.equal(el('slider-strength').value,9);assert.equal(p.performanceStats.hp,120);
 s.CreationUI.difficulty('normal');s.CreationUI.go(3,true);s.CreationUI.setStat('strength',20);
 assert.match(el('stat-limit-strength').textContent,/上限/);assert.equal(el('stat-more-strength').disabled,true);
 assert.equal(el('stat-more-agility').disabled,false);
});
test('new custom characters can use all choices without selecting a story mode',()=>{
 const {s,p}=harness();s.CreationUI.difficulty('unlimited');s.CreationUI.pick('race','longhuang');s.CreationUI.pick('identity','formationMaster');s.CreationUI.talent('l6');s.CreationUI.attribute('space');
 assert.equal(p.race,'longhuang');assert.ok(p.talents.includes('l6'));
 assert.equal(p.identity,'formationMaster');assert.deepEqual(Array.from(p.douqiAttributes),['space']);
 assert.equal(s.CreationUI.mode,undefined);assert.equal(rules.allowedRace({worldMode:'canon'},'longhuang'),false);
});
test('the aptitude on the talent card and in the opening dossier describes breathing without a numeric training bonus',()=>{
  const {s,p,el,catalog}=harness(),ui=s.CreationUI;
  fillPersonal(s);ui.preset('balanced');ui.go('talent');ui.talentFilter('epic');ui.talent('e2');
  const description='天生亲和天地斗气，吐纳时更容易引气入体。';
  assert.equal(catalog.talents.epic.find(t=>t.id==='e2').desc,description);
  assert.ok(el('creation-content').innerHTML.includes(description));
  p.inventory=rules.initialState(p).inventory;
  const intro=s.buildCharacterIntro();
  assert.ok(intro.includes('先天道体：'+description));
  assert.doesNotMatch(intro,/规则修炼|自由叙事|修炼速度\s*\+30%/);
});
test('alchemy checks a fire attribute with a wood trace, not two full attributes',()=>{
 const {s,p,catalog}=harness();p.name='丹青';s.CreationUI.pick('identity','alchemist');s.CreationUI.attribute('wood');
 assert.ok(rules.validate(p,catalog,4).some(e=>e.message.includes('炼药')));
 s.CreationUI.alchemy();assert.deepEqual(Array.from(p.douqiAttributes),['fire']);assert.equal(p.woodAffinity,true);assert.equal(rules.validate(p,catalog,4).length,0);
 s.CreationUI.attribute('water');assert.equal(p.woodAffinity,true);
 s.CreationUI.attribute('fire');assert.equal(p.woodAffinity,false);
});
test('alchemy cancellation, undo and a second free attribute preserve selection and budget',()=>{
 const {s,p}=harness(),ui=s.CreationUI;
 ui.attribute('wind');s.confirm=()=>false;ui.alchemy();
 assert.deepEqual(Array.from(p.douqiAttributes),['wind']);assert.equal(p.woodAffinity,false);
 s.confirm=()=>true;ui.alchemy();ui.undoAlchemy();
 assert.deepEqual(Array.from(p.douqiAttributes),['wind']);assert.equal(p.woodAffinity,false);
 ui.alchemy();ui.attribute('fire');ui.attribute('wind');assert.equal(p.woodAffinity,false);
 ui.attribute('water');ui.alchemy();
 assert.deepEqual(Array.from(p.douqiAttributes),['fire','water']);assert.equal(p.pointsSpent,10);
 ui.undoAlchemy();assert.deepEqual(Array.from(p.douqiAttributes),['wind','water']);assert.equal(p.pointsSpent,10);
 ui.attribute('water');ui.attribute('fire');ui.alchemy();assert.deepEqual(Array.from(p.douqiAttributes),['fire','wind']);
 ui.undoAlchemy();assert.deepEqual(Array.from(p.douqiAttributes),['wind','fire']);assert.equal(p.woodAffinity,false);
});
test('departure review derives the build from current stats and recalculates talent effects',()=>{
 const {s,p,el}=harness(),ui=s.CreationUI;fillPersonal(s);
 ui.field('name','林舟');ui.difficulty('mortal');ui.preset('martial');ui.talent('c1');ui.talent('c4');ui.alchemy();ui.go(5);
 const markup=()=>el('creation-content').innerHTML;
 assert.match(markup(),/凡人修炼 · 近战 · 2 项天赋 · 生命 132 \/ 斗气 66/);
 assert.match(markup(),/身强体健、精力充沛/);
 ui.go(4);ui.talent('c4');ui.go(3);ui.nudge('strength',-1);ui.go(5);
 assert.equal(p.performanceStats.dp,60);assert.match(markup(),/自定义分配 · 1 项天赋 · 生命 132 \/ 斗气 60/);
});
test('talents have real declared bonuses, enforce exclusions and charge the exact tier cost',()=>{
 const {s,p}=harness();s.CreationUI.preset('balanced');s.CreationUI.talent('c1');assert.equal(p.performanceStats.hp,110);assert.equal(p.pointsSpent,30);
 s.CreationUI.talent('r1');assert.equal(p.pointsSpent,45);s.CreationUI.talent('r1');assert.equal(p.pointsSpent,30);
 s.CreationUI.talent('c8');s.CreationUI.talent('poison-body');assert.equal(p.talents.includes('poison-body'),false);
});
test('second free-mode attribute costs ten points without repeat-selection leakage',()=>{
 const {s,p}=harness();s.CreationUI.attribute('fire');s.CreationUI.attribute('water');assert.equal(p.pointsSpent,10);
 s.CreationUI.attribute('fire');assert.equal(p.pointsSpent,0);s.CreationUI.attribute('earth');assert.equal(p.pointsSpent,10);
});
test('all starting places and kits produce independent, accurate opening state',()=>{
 for(const place of rules.places.filter(x=>['wutan','qingshan','shimo','holy-pill','blackrock-local-1'].includes(x.id)))for(const kit of rules.kits){const state=rules.initialState({startLocation:place.id,starterKit:kit.id});assert.equal(state.world.specificSpot,place.spot);assert.equal(state.inventory.length,kit.items.length);assert.equal(state.realm,'斗之气·三段');assert.equal(state.soulRealm,'凡境');assert.equal(state.relationships.length,0);assert.equal(state.inventory.some(i=>i.action==='openFireGift'),false);state.inventory[0].qty=99;assert.notEqual(kit.items[0].qty,99);}
});
test('creation names are escaped in all review views; invalid numeric inputs fail validation',()=>{
 const {s,p,el,catalog}=harness();p.name='<img src=x onerror=1>';s.CreationUI.render(0);assert.equal(el('creation-content').innerHTML.includes('value="<img'),false);
 s.CreationUI.render(5);assert.ok(el('creation-content').innerHTML.includes('&lt;img'));p.age=NaN;assert.ok(rules.validate(p,catalog).some(e=>e.message.includes('年龄')));
 p.age=18;p.baseStats.soul=Infinity;assert.ok(rules.validate(p,catalog).some(e=>e.message.includes('基础属性')));
});
test('age accepts exact non-negative integer text without a safe-integer ceiling',()=>{
 const {s,p,catalog,el,storage}=harness();const valid=['0','17','18','10000','9007199254740993'];
 p.name='年龄旅人';p.gender='male';p.worldMode='canon';p.difficulty='normal';p.points=100;p.douqiAttributes=['wind'];p.creationExplicit={name:true,age:true,gender:true,difficulty:true};
 for(const age of valid){s.CreationUI.field('age',age);assert.equal(p.age,age);assert.equal(rules.validate(p,catalog).some(issue=>issue.control==='#input-age'),false,age);s.CreationUI.render(0);assert.match(el('creation-content').innerHTML,new RegExp('value="'+age+'"'));}
 for(const age of ['','-1','1.2','1e3','abc','１２']){s.CreationUI.field('age',age);assert.equal(rules.ageText(p.age),null,age);assert.ok(rules.validate(p,catalog).some(issue=>issue.message==='请填写有效年龄'),age);}
 s.CreationUI.field('age','9007199254740993');p.lifeId='life-age';p.realm='斗之气·三段';s.objects.GameState.phase='game';s.GameStore.finishCreation();assert.equal(s.saveToLocalStorage(),true);p.age='changed';s.loadFromLocalStorage();assert.equal(s.objects.GameState.player.age,'9007199254740993');assert.ok(storage.get('doupo_runtime'));
});
test('starting a new life clears previous run state and honors chosen inventory and location',()=>{
 const {s,p}=harness();fillPersonal(s);s.db={};s.tavernState.isLoading=false;p.name='新行者';p.startLocation='qingshan';p.starterKit='herbalist';s.CreationUI.attribute('fire');
 s.initGameWorld=()=>{};s.generateOpeningScene=async()=>{};s.QuestSystem.quests=[{id:'old'}];s.QuestSystem.failed=[{}];s.TimeRewind.snapshots=[{}];s.startGame();
 assert.equal(s.WorldState.specificSpot,'青山镇药铺外');assert.equal(p.relationships.length,0);assert.equal(s.QuestSystem.quests.length,0);assert.equal(s.QuestSystem.failed.length,0);assert.equal(s.TimeRewind.snapshots.length,0);assert.equal(p.inventory.some(i=>i.name==='采药札记'),true);assert.equal(p.realm,'斗之气·三段');assert.equal(s.Economy.spiritStones,0);
});
test('offline opening persists the chosen place, kit and session narrator without network calls',async()=>{
 const {s,p}=harness();p.name='行者';p.startLocation='shimo';p.starterKit='training';s.WorldState=rules.initialState(p).world;p.realm='斗之气·三段';p.soulRealm='凡境';p.inventory=rules.initialState(p).inventory;
 const records=[];s.db={transaction:(_,__,run)=>run(),chats:{async put(chat){records.push(core.clone(chat));}},tavernSettings:{async put(){}}};s.tavernState.isLoading=false;s.getTavernApi=()=>null;s.renderTavernSessionList=()=>{};s.renderTavernMessages=()=>{};
 s.objects.GameState.phase='game';s.fetch=()=>{throw Error('Network calls must not occur');};await s.generateOpeningScene();const chat=records.at(-1);
 assert.equal(chat.characterCard.name,'斗破苍穹');assert.ok(chat.messages.some(m=>m.content.includes('石漠城')));assert.ok(chat.messages[0].content.includes('训练护腕×1'));assert.ok(chat.messages.at(-1).content.includes('风沙沿城墙掠过'));assert.equal(chat.messages.at(-1).content.includes('萧家后院'),false);assert.equal(s.parseGameModeOutput(chat.messages.at(-1).content).option.length,3);
});
test('unfinished creation is discarded by exit and never resumes from storage',()=>{
 const {s,p,storage}=harness();p.name='未完';p.creationStep=2;storage.set('doupo_runtime',JSON.stringify({version:2,phase:'creation',player:{name:'旧草稿',race:'human',worldMode:'canon'},settings:{apis:[]}}));s.loadFromLocalStorage();assert.equal(s.objects.GameState.phase,'title');assert.equal(s.objects.GameState.player.name,'');s.startNewGame();p.name='未完';s.TitleMenu.render=()=>{};s.continueGame();assert.equal(s.objects.GameState.phase,'title');assert.equal(s.objects.GameState.player.name,'');
});
test('a delayed opening cannot activate a chat after starting a different creation',async()=>{
 const {s,p}=harness();p.name='旧人生';p.realm='斗之气·三段';p.soulRealm='凡境';p.inventory=[];s.objects.GameState.phase='game';s.tavernState.isLoading=false;
 let release;s.db={transaction:(_,__,run)=>run(),chats:{put(){return new Promise(r=>release=r);}},tavernSettings:{put(){assert.fail('stale opening');}}};const pending=s.generateOpeningScene();s.startNewGame();release();await pending;
 assert.equal(s.tavernState.chats.length,0);assert.equal(s.tavernState.activeChatId,null);assert.equal(s.objects.GameState.phase,'creation');
});
test('continue keeps the current life and world together instead of loading an old named player',async()=>{
 const {s,p}=harness();s.objects.GameState.phase='game';p.name='新人生';s.tavernState.isLoading=false;s.db={};s.initGameWorld=()=>{};
 s.WorldState.location='青山镇';s.getSaves=()=>[{timestamp:1,player:{name:'旧人生',race:'human'}}];await s.continueGame();
 assert.equal(s.objects.GameState.player.name,'新人生');assert.equal(s.WorldState.location,'青山镇');
});

test('an unavailable chat view or failed database write never replaces a life or rewind history',async()=>{
  const {s,storage,o}=harness();
  s.GameStore.cancelCreation();
  Object.assign(o.GameState.player,{name:'旧人生',race:'human',lifeId:'existing',realm:'斗者'});
  s.tavernState.activeChatId='old-chat';
  s.TimeRewind.snapshots=[{id:'previous'}];
  s.QuestSystem.quests=[{name:'旧委托'}];
  s.saveToLocalStorage();
  const saved=storage.get('doupo_runtime');
  s.startNewGame();fillPersonal(s);s.CreationUI.attribute('wind');s.CreationUI.pick('opportunityId','guard_token');
  let attempts=0;
  s.tavernState.isLoading=false;
  s.db={transaction:(_,__,run)=>run(),chats:{async put(){attempts++;}},tavernSettings:{async put(){throw Error('写入失败');}}};
  s.initGameWorld=async()=>false;
  await s.confirmCreation();
  assert.equal(attempts,0);
  s.initGameWorld=async()=>true;
  await Promise.all([s.confirmCreation(),s.confirmCreation()]);
  assert.equal(attempts,1);
  assert.equal(storage.get('doupo_runtime'),saved);
  assert.equal(s.TimeRewind.snapshots[0].id,'previous');
  assert.equal(s.QuestSystem.quests[0].name,'旧委托');
  assert.equal(s.tavernState.activeChatId,'old-chat');
  assert.equal(s.tavernState.chats.length,0);
  assert.equal(o.GameState.phase,'creation');
  s.db.tavernSettings.put=async()=>{};
  s.renderTavernSessionList=s.renderTavernMessages=()=>{};
  await s.confirmCreation();
  assert.equal(s.tavernState.chats.length,1);
  assert.equal(s.TimeRewind.snapshots.length,0);
  assert.equal(o.GameState.player.inventory.filter(x=>x.id==='boon-guard-token').length,1);
  assert.equal(o.GameState.player.creationExplicit,undefined);
});
test('quick entry rejects defaults and overspending without mutating choices, then goes to review',()=>{
  const {s,p,catalog}=harness(),ui=s.CreationUI;
  assert.equal(rules.applyQuickBuild(p,'steady',{catalog}),false);
  fillPersonal(s);ui.method('quick');ui.pick('bloodlinePurity','pure');
  ui.difficulty('mortal');
  const before=JSON.stringify(p);
  ui.quickBuild('herbalist');assert.equal(JSON.stringify(p),before);
  ui.quickBuild('steady');assert.equal(ui.currentChapter(),'enter');
  assert.equal(p.pointsSpent,30);assert.equal(p.worldMode,'free');
  ui.go('destiny');s.randomName();assert.ok(rules.validate(p,catalog).some(x=>x.control==='#input-name'));
});
test('all quick builds use free mode, respect difficulty and reject infeasible plans without mutations',()=>{
  const {s,p,catalog}=harness();fillPersonal(s);
  for(const mode of ['canon','free'])for(const difficulty of catalog.difficulties)for(const build of rules.quickBuilds){
    const candidate={...p,worldMode:mode,difficulty:difficulty.id,points:difficulty.points};
    const affordable=({steady:30,martial:42,herbalist:54})[build.id]<=difficulty.points;
    assert.equal(rules.applyQuickBuild(candidate,build.id,{catalog}),affordable);
    assert.equal(candidate.worldMode,affordable?'free':mode);
    if(affordable)assert.deepEqual(rules.validate(candidate,catalog),[]);
  }
});

test('continue ignores trashed slots and handles a corrupt library without overwriting current data',async()=>{
 const {s,p}=harness();s.objects.GameState.phase='title';p.name='';s.tavernState.isLoading=false;s.db={};s.initGameWorld=()=>{};s.saveToLocalStorage=()=>true;
 let restored;s.SaveManager={restore:async save=>{restored=save.id;Object.assign(p,save.player);return true;}};s.getSaves=()=>[{id:'trashed',deletedAt:1,timestamp:999,player:{name:'已删除',race:'human'}},{id:'valid',timestamp:100,player:{name:'可继续',race:'human'}}];await s.continueGame();assert.equal(restored,'valid');assert.equal(p.name,'可继续');
 p.name='';restored=null;s.getSaves=()=>{throw Error('corrupt');};await s.continueGame();assert.equal(restored,null);assert.equal(p.name,'');
});
test('novel corrections preserve custom edits, IDs and disabled flags',()=>{
 const canon=require('../assets/js/lore-canon.js');const text=fs.readFileSync(path.join(__dirname,'../assets/js/lore-canon.js'),'utf8');const corrections=JSON.parse(text.match(/const corrections=(\[[\s\S]*?\]);/)[1]);
 const old=corrections.find(c=>c.keys[0]==='天墓');const e={id:'old',keys:old.keys,content:old.content,enabled:false,position:2};const book={name:'斗破苍穹世界观',entries:[e,{...e,id:'edited',content:'我的天墓'}]};
 assert.equal(canon.migrateBook(book),true);assert.match(e.content,/三层/);assert.equal(e.enabled,false);assert.equal(e.position,2);assert.equal(e.id,'old');assert.equal(book.entries[1].content,'我的天墓');assert.equal(canon.migrateBook(book),false);
});

test('new life honors selected preset instead of the first imported preset',async()=>{
 const {s,p}=harness();p.name='预设验证';p.realm='斗之气·三段';p.soulRealm='凡境';p.inventory=[];
 s.objects.GameState.phase='game';s.tavernState.isLoading=false;s.tavernState.presets=[{id:'first'},{id:'selected'}];s.tavernState.tavernSettings={activePresetId:'selected'};
 const records=[];s.db={transaction:(_,__,run)=>run(),chats:{async put(chat){records.push(core.clone(chat));}},tavernSettings:{async put(){}}};s.getTavernApi=()=>null;s.renderTavernSessionList=()=>{};s.renderTavernMessages=()=>{};
 await s.generateOpeningScene();assert.equal(records.at(-1).presetId,'selected');
 s.tavernState.tavernSettings.activePresetId='deleted';await s.generateOpeningScene();assert.equal(records.at(-1).presetId,'first');
});

test('legacy six-step drafts migrate by semantic chapter instead of numeric position',()=>{
 const expected=['destiny','bloodline','origin','foundation','talent','enter'];
 for(let step=0;step<expected.length;step++){
  const {p}=harness();
  p.creationDraftVersion=0;p.creationDraft=null;p.creationChapterId='';p.creationStep=step;
  rules.normalizeDraft(p);
  assert.equal(p.creationDraft.version,3);
  assert.equal(p.creationChapterId,expected[step]);
  assert.equal(p.creationStep,step);
 }
});

test('ordinary opening remains unchanged while family and opportunity create a causal route',()=>{
 const {p}=harness();
 const ordinary=rules.openingFor(p);
 const defaultPlace=rules.places.find(place=>place.id===p.startLocation);
 assert.deepEqual(ordinary,{opening:defaultPlace.opening,options:defaultPlace.options});
 p.startLocation='qingshan';p.familyId='mercenary_orphan';p.opportunityId='guard_token';
 const guard=rules.openingFor(p);
 assert.match(guard.opening,/老护卫认出/);assert.deepEqual(guard.options,['询问信物来源','打听旧队去向','先随队试做护卫']);
 assert.ok(rules.initialState(p).inventory.some(item=>item.id==='boon-guard-token'&&item.status==='持有物品'));
 p.familyId='alchemy_house';p.opportunityId='formula_fragment';p.starterKit='herbalist';
 const alchemy=rules.openingFor(p);
 assert.match(alchemy.opening,/家传批注/);assert.deepEqual(alchemy.options,['请教家传批注','核对采药札记','向山中药农打听']);
 assert.ok(rules.initialState(p).inventory.some(item=>item.id==='boon-formula-fragment'&&item.learned===false));
});

test('chapter selection stays in memory and a new creation starts from the beginning',()=>{
 const {s,p,storage}=harness();
 s.CreationUI.go('family',true);s.CreationUI.pick('familyId','mercenary_orphan');
 s.CreationUI.go('past',true);assert.equal(s.CreationUI.currentChapter(),'opportunity');
 s.CreationUI.go('opportunity',true);s.CreationUI.pick('opportunityId','guard_token');
 assert.equal(p.creationChapterId,'opportunity');
 assert.deepEqual(p.creationDraft,{version:3,chapterId:'opportunity',familyId:'mercenary_orphan',fateId:'ordinary',opportunityId:'guard_token'});
 assert.equal(storage.get('doupo_runtime'),undefined);
 s.GameStore.cancelCreation();s.startNewGame();
 assert.equal(s.CreationUI.currentChapter(),'destiny');
 assert.equal(s.objects.GameState.player.familyId,'ordinary');
});

test('repeated creation confirmation starts one life and grants each opportunity item once',()=>{
 const {s,p}=harness();
 p.name='林舟';p.startLocation='qingshan';p.familyId='mercenary_orphan';p.opportunityId='guard_token';
 p.douqiAttributes=['fire'];p.woodAffinity=false;p.age='18';p.creationExplicit={name:true,age:true,gender:true,difficulty:true};s.tavernState.isLoading=false;s.db={};
 s.initGameWorld=()=>{};s.generateOpeningScene=async()=>{};
 const before=p.inventory.filter(item=>item.id==='boon-guard-token').length;
 s.confirmCreation();
 const first= s.objects.GameState.player.inventory.filter(item=>item.id==='boon-guard-token').length;
 s.confirmCreation();
 const second=s.objects.GameState.player.inventory.filter(item=>item.id==='boon-guard-token').length;
 assert.equal(before,0);assert.equal(first,1);assert.equal(second,1);assert.equal(s.objects.GameState.phase,'game');
});
test('a failed chat commit keeps the draft retryable and leaves no new local life',async()=>{
 const {s,p,storage}=harness();fillPersonal(s);p.name='待重试';p.douqiAttributes=['wind'];s.tavernState.isLoading=false;s.tavernState.tavernSettings={id:'main'};s.initGameWorld=()=>{};
 s.db={transaction:(_,__,run)=>run(),chats:{async put(){throw Error('模拟聊天写入失败');}},tavernSettings:{async put(){assert.fail('failed chat must not publish progress');}}};
 await s.confirmCreation();assert.equal(s.objects.GameState.phase,'creation');assert.equal(s.objects.GameState.player.name,'待重试');assert.equal(s.GameStore.isCreating(),true);assert.equal(storage.get('doupo_runtime'),undefined);s.GameStore.cancelCreation();assert.equal(s.objects.GameState.phase,'title');
});
test('settings saved during creation retain the previous formal life',()=>{
 const {s,storage}=harness();s.GameStore.cancelCreation();s.objects.GameState.player.name='旧人生';s.objects.GameState.player.race='human';s.objects.GameState.player.realm='斗者';s.objects.GameState.player.lifeId='old-life';s.objects.GameState.player.age='9007199254740993';s.objects.GameState.phase='title';assert.equal(s.saveToLocalStorage(),true);s.startNewGame();s.objects.GameState.settings.systemRules='保留设置';assert.equal(s.saveToLocalStorage(),true);const saved=JSON.parse(storage.get('doupo_runtime'));assert.equal(saved.player.name,'旧人生');assert.equal(saved.player.age,'9007199254740993');assert.equal(saved.phase,'title');
});

test('quick builds use the shared rules and preserve an editable causal route',()=>{
 const {s,p}=harness();
 for(const build of rules.quickBuilds){
   fillPersonal(s);const candidate=core.clone(p);assert.equal(rules.applyQuickBuild(candidate,build.id),true);candidate.name='快速角色';candidate.gender='male';candidate.age=18;candidate.creationExplicit={name:true,age:true,gender:true,difficulty:true};
  const issues=rules.validate(candidate,{races:require('../assets/js/doupo-content.js').RACES,identities:require('../assets/js/doupo-content.js').IDENTITIES,tiers:require('../assets/js/doupo-content.js').TALENT_TIERS,talents:require('../assets/js/doupo-content.js').TALENTS,attrs:require('../assets/js/doupo-content.js').DOUQI_ATTRS,difficulties:require('../assets/js/doupo-content.js').DIFFICULTY});
  assert.equal(issues.length,0,build.id+' should be legal');assert.equal(candidate.creationMethod,'quick');assert.equal(candidate.quickBuildId,build.id);
 }
});
test('quick creation requires explicit personal choices and preserves them',()=>{
 const {s,p,notices}=harness();s.CreationUI.method('quick');s.CreationUI.quickBuild('steady');assert.equal(p.quickBuildId,'');assert.match(notices.at(-1).message,/亲自填写/);
 s.CreationUI.field('name','自定旅人');s.CreationUI.field('age','10000');s.CreationUI.pick('gender','female');s.CreationUI.difficulty('hard');s.CreationUI.quickBuild('steady');
 assert.equal(p.creationMethod,'quick');assert.equal(p.name,'自定旅人');assert.equal(p.age,'10000');assert.equal(p.gender,'female');assert.equal(p.worldMode,'free');assert.equal(p.difficulty,'hard');assert.equal(rules.validate(p,s.CreationUI.catalog()).length,0);
});

test('random life is reproducible, respects locks and stays within budget',()=>{
 const {p,catalog}=harness();p.name='锁定姓名';p.age='18';p.creationExplicit={name:true,age:true,gender:true,difficulty:true};const first=core.clone(p),second=core.clone(p);
 rules.randomize(first,13579,['name']);rules.randomize(second,13579,['name']);
 assert.equal(first.name,'锁定姓名');assert.deepEqual(first.randomPreview,second.randomPreview);assert.deepEqual(first.baseStats,second.baseStats);assert.equal(rules.spent(first,catalog)<=first.points,true);assert.equal(rules.validate(first,catalog).length,0);
});

test('special body and positive or negative traits have measurable effects and exclusions',()=>{
 const {s,p,catalog}=harness();s.CreationUI.preset('balanced');p.age='18';p.creationExplicit={name:true,age:true,gender:true,difficulty:true};const ordinary=rules.performance(p,require('../assets/js/doupo-content.js').RACES);
 p.name='火灵';p.worldMode='free';p.douqiAttributes=['fire'];p.bodyId='fire_spirit';p.traitIds=['quick_memory'];
 const enhanced=rules.performance(p,require('../assets/js/doupo-content.js').RACES);assert.ok(enhanced.da>ordinary.da);assert.ok(enhanced.dh>ordinary.dh);assert.equal(rules.validate(p,catalog).length,0);
 p.traitIds=['quick_memory','battle_instinct'];assert.ok(rules.validate(p,catalog).some(e=>e.message.includes('各最多')));
 p.traitIds=['frail_body'];assert.equal(rules.spent(p,catalog),35);assert.ok(rules.performance(p,require('../assets/js/doupo-content.js').RACES).hp<ordinary.hp);
});

test('a selected relationship has a source and enters the new life as a pending contact',()=>{
 const {p,catalog}=harness();p.name='林舟';p.age='18';p.douqiAttributes=['wind'];p.relationshipId='old_guard_contact';p.familyId='mercenary_orphan';p.opportunityId='guard_token';p.creationExplicit={name:true,age:true,gender:true,difficulty:true};
 assert.equal(rules.validate(p,catalog).length,0);const state=rules.initialState(p);assert.equal(state.relationships.length,1);assert.equal(state.relationships[0].status,'线索待确认');assert.match(state.relationships[0].source,/佣兵遗孤/);
 p.relationshipId='apothecary_contact';assert.ok(rules.validate(p,catalog).some(e=>e.message.includes('来源')));
});
test('seed coverage, eligibility, rewindable locks and rejection leave the previous choices intact',()=>{
  const {s,p,catalog}=harness();fillPersonal(s);
  const pairs=new Set(),places=new Set(),jobs=new Set(),contacts=new Set(),talents=new Set();
  for(let seed=1;seed<=10000;seed++){
    const {error,next}=rules.randomPlan(p,seed,[],catalog);
    assert.equal(error,undefined,'seed '+seed);
    assert.equal(next.age,'18');assert.equal(next.gender,'male');
    assert.equal(next.worldMode,p.worldMode);assert.equal(next.difficulty,p.difficulty);
    assert.equal(rules.validate(next,catalog).length,0);
    pairs.add([next.familyId,next.fateId].join());places.add(next.startLocation);
    jobs.add(next.identity);contacts.add(next.relationshipId);
    next.talents.forEach(t=>talents.add(t));
    assert.ok(rules.openingFor(next).opening.includes(rules.places.find(x=>x.id===next.startLocation).opening));
  }
  assert.equal(pairs.size,rules.familyOptions.length*rules.fateOptions.length);
  assert.equal(places.size,rules.places.length);assert.equal(contacts.size,3);
  assert.ok(jobs.has('alchemist')&&talents.size>15);
  for(const mode of ['canon','free'])for(const difficulty of catalog.difficulties){
    for(let seed=1;seed<=80;seed++){
      const input={...p,worldMode:mode,difficulty:difficulty.id,points:difficulty.points};
      const {next,error}=rules.randomPlan(input,seed,[],catalog);
      assert.equal(error,undefined);assert.equal(next.worldMode,'free');assert.equal(next.difficulty,difficulty.id);
      assert.ok(next.pointsSpent<=input.points);
    }
  }
  Object.assign(p,{worldMode:'free',race:'longhuang',identity:'alchemist'});
  const locks=['race','identity','name'];
  const locked=rules.randomPlan(p,1,locks,catalog).next;
  assert.deepEqual([locked.race,locked.identity,locked.name],['longhuang','alchemist','林舟']);
  assert.ok(rules.hasAlchemy(locked));
  const conflict={...p,difficulty:'mortal',points:30},before=JSON.stringify(conflict);
  assert.equal(rules.randomize(conflict,1,locks,catalog),false);assert.equal(JSON.stringify(conflict),before);
});
test('opening facts and burdens agree with all kit and background combinations',()=>{
  const {s,p,catalog}=harness();fillPersonal(s);p.douqiAttributes=['wind'];
  let count=0;
  for(const family of rules.familyOptions)
  for(const item of rules.opportunityOptions)for(const fate of rules.fateOptions)
  for(const place of rules.places.filter(x=>['wutan','qingshan','shimo','holy-pill','blackrock-local-1'].includes(x.id)))for(const kit of rules.kits){
    const player={...p,familyId:family.id,opportunityId:item.id,fateId:fate.id,startLocation:place.id,starterKit:kit.id};
    assert.deepEqual(rules.validate(player,catalog),[]);
    const scene=rules.openingFor(player),text=[scene.opening,...scene.options].join();
    assert.equal(scene.options.length,3);
    if(item.item){
      assert.equal(rules.initialState(player).inventory.filter(i=>i.id===item.item.id&&i.qty===item.item.qty&&!i.learned).length,1);
      const missing=rules.openingFor(player,kit.items);
      assert.ok(!missing.opening.includes(item.desc)&&!missing.options.includes(item.action));
    }
    if(item.id!=='guard_token')assert.doesNotMatch(text,/旧护卫信物/);
    if(item.id!=='formula_fragment')assert.doesNotMatch(text,/家传批注/);
    if(kit.id!=='herbalist')assert.doesNotMatch(text,/采药札记/);
    const burden=rules.openingFor({...player,bodyId:'damaged_meridians',traitIds:['blood_debt']});
    assert.match(burden.opening,/身负血仇/);assert.match(burden.opening,/经脉旧损/);
    if(fate.id!=='ordinary')assert.ok(burden.opening.includes(fate.name));
    count++;
  }
  assert.equal(count,5*rules.familyOptions.length*rules.opportunityOptions.length*rules.fateOptions.length*rules.kits.length);
});
test('first map location, independent appearance, remote contacts and old exploration agree',()=>{
  const world=require('../assets/js/world-core.js'),data=require('../assets/js/world-data.js');
  const {p}=harness();
  Object.assign(p,{mapAvatarId:'xiaoyixian',familyId:'alchemy_house',opportunityId:'formula_fragment',relationshipId:'apothecary_contact'});
  assert.equal(rules.places.length,data.nodes.length);
  for(const place of rules.places){
    const node=data.nodes.find(n=>n.id===place.id);
    assert.deepEqual([place.name,place.x,place.y],[node.name,node.x,node.y]);
    p.startLocation=place.id;
    const initial=rules.initialState(p),map=world.normalize(data,null,p,initial.world);
    assert.equal(map.locationId,place.id);assert.equal(map.avatarId,p.mapAvatarId);
    assert.ok(map.visited.includes(place.id));assert.equal(map.scene,place.scene==='world'&&node.localPosition?node.id:place.scene);
    assert.ok(initial.world.specificSpot.includes(node.name));assert.ok(rules.openingFor(p).opening.includes(node.name));
    const action=rules.openingFor(p).options.find(a=>a.includes('周掌柜'));
    assert.match(action,place.id==='qingshan'||place.scene==='qingshan'?/核实/:/打听/);
    p.startLocation='wutan';
    assert.equal(world.normalize(data,map,p,initial.world).locationId,place.id);
  }
});
test('birthplace labels and openings give geography without plot outcomes or author notes',()=>{
  const {p}=harness(),data=rules.worldData();
  const hidden=/青莲相关|后期炎盟|结尾中州|拓扑未定|大会区域|说明性显示名|此版|原著固定|专属地图|不默认|正文|凭空刷新|入口网络|天火尊者|净莲妖圣|灭族|双帝战|星陨阁总部|救援区域|保留上下文|地表区域|事件影响/;
  const leaks=[];
  for(const place of rules.places){
    const node=data.nodes.find(n=>n.id===place.id);
    p.startLocation=place.id;
    const state=rules.initialState(p).world,scene=rules.openingFor(p);
    if(hidden.test([place.name,place.region,place.desc,place.tag,node.desc,state.location,state.specificSpot,
      state.environment,scene.opening,...scene.options].join(' ')))leaks.push(place.id);
  }
  assert.deepEqual(leaks,[]);
  assert.equal(rules.places.find(x=>x.id==='lotus-cave').name,'地底岩浆洞穴');
  assert.ok(data.nodes.find(n=>n.id==='lotus-cave').secret);
  assert.match(rules.places.find(x=>x.id==='lotus-cave').region,/石漠城/);
  assert.match(rules.places.find(x=>x.id==='wutan-herbs').desc,/药材/);
  assert.equal(rules.places.find(x=>x.id==='two-emperors').region,'中州');
});
test('budget refund, debt navigation, conflicts and invalidated bodies use one calculation',()=>{
  const {p,s,catalog}=harness(),ui=s.CreationUI;fillPersonal(s);ui.preset('balanced');
  assert.equal(p.pointsSpent,30);
  ui.pick('bodyId','damaged_meridians');assert.equal(p.pointsSpent,25);
  assert.equal(p.performanceStats.hp,90);assert.equal(rules.ledger(p,catalog).filter(x=>x.cost<0).length,1);
  ui.pick('bodyId','ordinary');
  ui.pick('bloodlineAwakening','awakened');assert.equal(p.bloodlineAwakening,'dormant');
  ui.trait('frail_body');ui.talent('c1');assert.deepEqual(Array.from(p.talents),[]);
  ui.trait('frail_body');ui.talent('c1');ui.trait('frail_body');assert.equal(p.traitIds.length,0);
  ui.talent('c1');ui.attribute('fire');ui.pick('bodyId','fire_spirit');
  s.confirm=()=>false;ui.attribute('fire');assert.equal(p.bodyId,'fire_spirit');assert.equal(p.worldMode,'free');
  s.confirm=()=>true;ui.attribute('fire');assert.equal(p.bodyId,'ordinary');assert.equal(p.performanceStats.da,40);
  ui.talent('poison-body');ui.talent('serpent-eyes');ui.difficulty('mortal');
  ui.go('talent');assert.equal(ui.currentChapter(),'talent');ui.talent('poison-body');ui.talent('serpent-eyes');
  ui.trait('blood_debt');ui.talent('n1');ui.trait('blood_debt');assert.deepEqual(Array.from(p.traitIds),['blood_debt']);
  ui.talent('n1');ui.trait('blood_debt');assert.equal(p.pointsSpent,30);
  ui.setStat('endurance',0);ui.setStat('douqi',0);assert.equal(p.performanceStats.hp,1);assert.equal(p.performanceStats.dp,0);
});
test('battle preview and cultivation apply origin modifiers once',()=>{
  const battle=require('../assets/js/battle-rules.js'),cultivation=require('../assets/js/cultivation-core.js');
  const {s,p}=harness();s.CreationUI.preset('balanced');p.realm='斗之气·三段';
  const compare=props=>{const stats=battle.deriveStats({...p,...props});return [stats.maxHp,stats.maxQi,stats.attack];};
  assert.deepEqual(compare({}),[396,200,60]);
  assert.deepEqual(compare({race:'taixu'}),[594,240,84]);
  assert.deepEqual(compare({talents:['c1','c4'],traitIds:['battle_instinct']}),[436,220,63]);
  assert.deepEqual(compare({bodyId:'damaged_meridians',pastId:'meridian_loss',traitIds:['frail_body']}),[320,180,60]);
  assert.equal(battle.deriveStats({...p,traitIds:['quick_memory']}).hit,.93);
  for(const [traits,expected] of [[{},25],[{talents:['e2']},32.5],[{pastId:'meridian_loss',bodyId:'damaged_meridians'},22.5],[{talents:['e2'],pastId:'meridian_loss'},30]]){
    const player=cultivation.setMode(cultivation.awardXP({...p,...traits},{id:'test',amount:12}),'rules');
    const ctx={player,economy:{gold:30},gameTime:{year:1,month:1,day:1,hour:0,minute:0,totalHours:0}};
    const result=cultivation.transition(ctx,{type:'train',id:'train',expectedRevision:cultivation.read(player).revision});
    assert.equal(cultivation.read(result.player).progress,expected);
    assert.equal(cultivation.context(player),'【委托历练】12 点。');
    assert.doesNotMatch(cultivation.context(player),/进展增加|规则修炼|自由叙事/);
  }
});

test('new body and trait numbers reach the panel, battle fighter and training settlement',()=>{
  const {p,s,catalog,el}=harness(),ui=s.CreationUI;
  const battle=require('../assets/js/battle-core.js'),training=require('../assets/js/cultivation-core.js');
  fillPersonal(s);ui.preset('balanced');ui.go('talent');ui.attribute('water');
  const combat=()=>battle.fighter({...p,realm:'斗之气·三段'});
  const initial=combat(),pd=p.performanceStats.pd;
  ui.pick('bodyId','stone_bones');
  assert.deepEqual([p.pointsSpent,p.performanceStats.pd,combat().defense,combat().speed],[38,pd+6,initial.defense+6,initial.speed-4]);
  ui.pick('bodyId','snow_step');ui.trait('steady_guard');ui.trait('shaky_hand');
  assert.deepEqual([p.pointsSpent,p.performanceStats.pd,combat().defense,combat().speed,combat().hit],[36,pd+1,initial.defense+1,initial.speed+10,.86]);
  ui.pick('bodyId','tide_pool');ui.trait('light_feet');ui.trait('restless_mind');
  assert.equal(p.traitIds.length,2);assert.equal(combat().speed,initial.speed+6);
  assert.deepEqual([p.pointsSpent,p.performanceStats.dp,combat().maxQi,combat().hit],[38,130,initial.maxQi+30,.9]);
  assert.deepEqual(rules.validate(p,catalog),[]);
  assert.match(el('creation-content').innerHTML,/斗气上限 100 → 130/);
  ui.pick('bodyId','damaged_meridians');
  assert.equal(p.performanceStats.dp,90);assert.equal(combat().maxQi,180);
  assert.match(el('creation-content').innerHTML,/入定时杂念丛生/);
  assert.doesNotMatch(el('creation-content').innerHTML,/规则修炼|自由叙事|每次进展|基础进展/);
  const player=training.setMode(training.awardXP({...p,realm:'斗之气·三段'},{id:'test',amount:12}),'rules');
  const result=training.transition({player,economy:{gold:30},gameTime:{year:1,month:1,day:1,hour:0,minute:0,totalHours:0}},
    {type:'train',id:'train',expectedRevision:training.read(player).revision});
  assert.equal(training.read(result.player).progress,20);
  ui.trait('restless_mind');ui.trait('light_feet');ui.pick('bodyId','ordinary');
  assert.equal(p.pointsSpent,30);assert.deepEqual(combat(),initial);
});

test('map preview requires confirmation, preserves the original, and is cleared by a new plan',()=>{
  const {s,p,catalog,storage,el}=harness(),ui=s.CreationUI;
  fillPersonal(s);ui.attribute('wind');ui.go('enter');
  ui.previewPlace('shimo');
  assert.equal(p.startLocation,'wutan');
  assert.equal(rules.validate(p,catalog)[0].control,'#creation-confirm-place');
  assert.equal(rules.quickPlan(p,'steady',catalog).issues.length,0);
  assert.equal(rules.randomPlan(p,4,[],catalog).next.pendingLocation,'');
  ui.previewPlace('wutan');assert.deepEqual(rules.validate(p,catalog),[]);
  ui.previewPlace('qingshan');ui.confirmPlace();
  assert.equal(el('creation-summary-origin').textContent,'青山镇');
  assert.equal(p.startLocation,'qingshan');assert.deepEqual(rules.validate(p,catalog),[]);
  assert.equal(storage.get('doupo_runtime'),undefined);
});

test('opportunity prices replace one another, resources are real and rumours grant no items or skills',()=>{
  const {p,s,catalog}=harness();fillPersonal(s);
  for(const x of rules.opportunityOptions){
    s.CreationUI.pick('opportunityId',x.id);
    assert.equal(p.pointsSpent,x.cost);
    assert.ok(x.grade&&x.desc&&x.direction&&Number.isInteger(x.cost));
    assert.equal(rules.ledger(p,catalog).filter(r=>r.chapterId==='opportunity').length,1);
    p.inventory=rules.initialState(p).inventory;
    const intro=s.buildCharacterIntro();
    assert.ok(intro.includes(x.name)&&intro.includes(x.grade));
    if(x.item)assert.ok(intro.includes(x.item.name+'×'+x.item.qty));
    else assert.deepEqual(p.inventory,rules.kits[0].items);
    assert.doesNotMatch(intro,/前尘/);assert.equal(p.skills.length,0);
  }
  s.CreationUI.pick('opportunityId','none');assert.equal(p.pointsSpent,0);
});

test('nine chapters bypass removed drafts, preserving legacy formal life history and injury',()=>{
  const {s,p}=harness(),ui=s.CreationUI;
  assert.deepEqual(rules.chapters.map(x=>x.id),['destiny','bloodline','family','origin','foundation','talent','fate','opportunity','enter']);
  Object.assign(p,{creationChapterId:'past',creationStep:4,creationDraft:{version:2,chapterId:'past'},pastId:'meridian_loss',randomLocks:['pastId']});
  rules.normalizeDraft(p);
  assert.equal(p.creationChapterId,'opportunity');assert.ok(!('pastId' in p));assert.equal(p.randomLocks.length,0);
  fillPersonal(s);ui.attribute('wind');ui.go('fate');s.creationNext();assert.equal(ui.currentChapter(),'opportunity');
  s.creationPrev();assert.equal(ui.currentChapter(),'fate');
  const old={name:'旧人生',realm:'斗者·一星',pastId:'meridian_loss',history:['旧事']};
  const saved=structuredClone(old);
  rules.normalizeDraft(old);assert.deepEqual(old,saved);
  s.fillPlayerDefaults(old,s.GameStore.createGame().player);
  assert.equal(old.pastId,saved.pastId);assert.deepEqual(old.history,saved.history);
  assert.equal(require('../assets/js/cultivation-core.js').trainingProgress(old),22.5);
});

test('all realm prices compound, preview and combat increase through turns, half saints and saint phases',()=>{
  const {p,s,catalog}=harness(),ui=s.CreationUI;
  const battle=require('../assets/js/battle-rules.js'),cultivation=require('../assets/js/cultivation-core.js');
  fillPersonal(s);ui.difficulty('unlimited');ui.preset('balanced');ui.attribute('wind');
  assert.deepEqual(rules.realmGroups.map(x=>x.levels.length),[9,9,9,9,9,9,9,9,19,3,28,1]);
  let prior=0;
  for(const [index,group] of rules.realmGroups.entries()){
    const previous=rules.realmGroups[index-1];
    if(index>1)assert.equal(group.levels[0].cost,previous.levels[0].cost*3);
    if(previous)assert.ok(group.levels[0].cost>=previous.levels.at(-1).cost*2);
    for(const x of group.levels){
      p.initialRealm=x.label;
      assert.deepEqual(rules.validate(p,catalog),[]);
      const state=rules.initialState(p);
      assert.equal(state.realm,x.label);assert.equal(state.soulRealm,'凡境');
      assert.equal(rules.spent(p,catalog),30+x.cost);
      const fighter=battle.deriveStats({...p,realm:state.realm});
      assert.equal(fighter.realm.tier,index);assert.ok(fighter.maxHp>prior,x.label);prior=fighter.maxHp;
      assert.equal(s.getRealmLevel(x.label),index);
      if(index>0){
        const player=cultivation.setMode({...p,realm:x.label},'rules');
        assert.equal(cultivation.status(player).canTrain,false);assert.equal(player.realm,x.label);
      }
    }
  }
  const zeros=Object.fromEntries(Object.keys(p.baseStats).map(k=>[k,0]));
  const emperor=rules.performance({...p,baseStats:zeros},catalog.races);
  assert.ok(emperor.hp>1&&emperor.dp>0&&emperor.pa>0);
  const legacy=rules.performance({...p,realm:'斗帝',initialRealm:undefined,baseStats:zeros},catalog.races);
  assert.deepEqual([legacy.hp,legacy.dp],[1,0]);
  assert.equal(battle.realmInfo('斗尊·巅峰九转').turn,9);
  assert.equal(battle.realmInfo('斗之气·七段').stage,7);
  assert.equal(p.initialRealm,'斗帝');assert.equal(rules.spent(p,catalog),944814);
  assert.equal(rules.randomPlan(p,1,['initialRealm'],catalog).next.initialRealm,'斗帝');
  const locked={...p,difficulty:'normal',points:100};
  assert.equal(rules.randomize(locked,1,['initialRealm'],catalog),false);
  assert.equal(locked.initialRealm,'斗帝');
  p.initialRealm='斗帝·一星';assert.ok(rules.validate(p,catalog).some(e=>e.control==='#creation-realm-major'));
});

test('custom effects, limits, charges and substitutions share one catalogue',()=>{
  const {s,p,catalog}=harness(),ui=s.CreationUI;
  fillPersonal(s);ui.attribute('water');ui.preset('balanced');
  const entry=(effect,rank=2)=>({name:'自定',desc:'来历与特点',effect,rank});
  p.customChoices={family:entry('gold'),talent:entry('pa'),foundation:entry('hp'),opportunity:entry('core')};
  assert.deepEqual(rules.validate(p,catalog),[]);
  assert.equal(rules.spent(p,catalog),62);
  assert.equal(rules.initialState(p).extraGold,20);
  assert.ok(rules.initialState(p).inventory.some(i=>i.name==='二阶木系魔核'&&i.qty===2));
  const stats=rules.performance(p,catalog.races),combat=require('../assets/js/battle-rules.js').deriveStats(p);
  assert.deepEqual([stats.hp,stats.pa,combat.maxHp,combat.attack],[120,44,416,64]);
  assert.ok(rules.openingFor(p).opening.includes('来历与特点'));
  ui.pick('familyId','fallen_house');assert.equal(p.pointsSpent,58);
  ui.talent('c1');assert.equal(p.customChoices.talent,undefined);
  ui.preset('balanced');assert.equal(p.customChoices.foundation,undefined);
  for(const bad of [{cost:-90},{rank:0},{rank:6},{rank:1.5},{effect:'gold'},{name:''},{desc:''}]){
    p.customChoices.opportunity={...entry('core'),...bad};
    assert.ok(rules.validate(p,catalog).some(e=>e.chapterId==='opportunity'));
  }
  p.customChoices={opportunity:entry('core',5)};
  ui.difficulty('mortal');assert.ok(rules.validate(p,catalog).some(e=>e.budget));
});

test('new free-mode creation and cancellation do not alter a formal canon character',()=>{
  const {s,o}=harness();
  s.GameStore.cancelCreation();
  const old=o.GameState.player;
  Object.assign(old,{worldMode:'canon',name:'故人',realm:'斗者',lifeId:'legacy'});
  old.baseStats.strength=13;
  const before=JSON.stringify(old);
  s.startNewGame();assert.equal(o.GameState.player.worldMode,'free');
  s.CreationUI.preset('martial');s.GameStore.cancelCreation();
  assert.equal(JSON.stringify(o.GameState.player),before);
});

test('the four map appearances keep their save IDs and never rename the player',()=>{
  const nav=require('../assets/js/world-navigation.js'),world=require('../assets/js/world-core.js');
  const {p}=harness();p.name='独行客';
  assert.deepEqual(rules.avatars.map(x=>[x.id,x.name]),[['xiaoyan','萧炎'],['xuner','萧熏儿'],['xiaoyixian','小医仙'],['medusa','彩鳞']]);
  for(const {id,name} of rules.avatars){
    p.mapAvatarId=id;
    assert.equal(nav.avatar('male',id).name,name);
    assert.equal(rules.draftSummary(p).avatar,name);
    const map=world.normalize(rules.worldData(),null,p,{});
    assert.equal(world.normalize(rules.worldData(),map,p,{}).avatarId,id);
    assert.equal(p.name,'独行客');
  }
});
test('all 24 single fates charge their grade price and apply exactly one flat benefit in each mode',()=>{
  const {p,s,catalog}=harness(),battle=require('../assets/js/battle-rules.js');
  fillPersonal(s);s.CreationUI.preset('balanced');s.CreationUI.attribute('water');
  const base=rules.performance(p,catalog.races),combat=battle.deriveStats(p);
  const grades={'凡阶':[0,0,0,0],'黄阶':[10,10,12,15,18,20],'玄阶':[20,20,22,25,25,30],'地阶':[30,30,35,38,40],'天阶':[40,45,50]};
  assert.equal(new Set(rules.fateOptions.map(x=>x.id)).size,24);
  for(const [grade,costs] of Object.entries(grades))assert.deepEqual(rules.fateOptions.filter(x=>x.grade===grade).map(x=>x.cost),costs);
  for(const x of rules.fateOptions){
    s.CreationUI.pick('fateId',x.id);
    assert.equal(p.pointsSpent,30+x.cost);
    assert.equal(rules.ledger(p,catalog).filter(r=>r.chapterId==='fate').length,1);
    for(const mode of ['free','rules']){
      const next={...p,cultivation:{mode}},perf=rules.performance(next,catalog.races),fight=battle.deriveStats(next);
      assert.deepEqual([perf.hp-base.hp,perf.dp-base.dp,fight.maxHp-combat.maxHp,fight.maxQi-combat.maxQi],[x.hp,x.dp,x.hp,x.dp]);
      assert.equal(rules.initialState(next).extraGold,x.gold);
      assert.deepEqual(rules.initialState(next).inventory,rules.kits[0].items);
      if(x.action)assert.ok(rules.openingFor(next).options.includes(x.action));
    }
  }
  const custom={name:'一梦',desc:'旧梦',effect:'hp',rank:2};
  Object.assign(p,{fateId:'ordinary',customChoices:{fate:custom}});
  assert.equal(rules.spent(p,catalog),36);
  assert.equal(rules.performance(p,catalog.races).hp,base.hp+20);
  s.CreationUI.pick('fateId','medicine_fire');
  assert.equal(p.customChoices.fate,undefined);assert.equal(p.pointsSpent,55);
  assert.match(rules.fateLead(p,'blackrock'),/补足火中附木/);
  assert.match(rules.fateLead({...p,douqiAttributes:['fire'],woodAffinity:true},'blackrock'),/预约测试/);
  s.CreationUI.pick('fateId','ordinary');assert.equal(p.pointsSpent,30);
});
test('locked fate, tool and supplies reserve the real cost before rerolling or resetting a build',()=>{
  const {p,s,catalog}=harness();fillPersonal(s);
  Object.assign(p,{fateId:'tomb_echo',starterKit:'apprentice',kitTool:'flint',supplies:{food:1,herbs:2}});
  const locks=['fateId','starterKit'],before=JSON.stringify(p);
  for(const d of catalog.difficulties){
    const input={...p,difficulty:d.id,points:d.points};
    const plan=rules.randomPlan(input,712,locks,catalog);
    if(d.points+10<58)assert.ok(plan.error);
    else{
      assert.equal(plan.next.fateId,p.fateId);
      assert.equal(plan.next.kitTool,p.kitTool);
      assert.deepEqual(plan.next.supplies,p.supplies);
      assert.ok(plan.next.pointsSpent<=d.points);
    }
    const quick=rules.quickPlan(input,'steady',catalog);
    assert.equal(quick.cost,30);assert.equal(quick.next.kitTool,'');assert.deepEqual(quick.next.supplies,{});
  }
  assert.equal(JSON.stringify(p),before);
});
test('all twelve packs swap only ordinary tools, stack add-ons and restore the legacy custom pack',()=>{
  const {s,p,catalog}=harness();fillPersonal(s);s.CreationUI.attribute('earth');
  assert.equal(rules.kits.length,12);
  for(const kit of rules.kits){
    p.starterKit=kit.id;p.kitTool='';
    for(const tool of rules.toolOptions(p)){
      p.kitTool=tool.key;
      const {inventory}=rules.initialState(p);
      assert.equal(inventory.length,kit.items.length);
      assert.ok(inventory.some(x=>x.id===tool.id));
      assert.equal(new Set(inventory.map(i=>i.id)).size,inventory.length);
      assert.deepEqual(rules.validate(p,catalog),[]);
    }
  }
  p.starterKit='apprentice';p.kitTool='';p.supplies={food:2,herbs:1};
  assert.equal(rules.spent(p,catalog),7);
  const state=rules.initialState(p);
  assert.equal(state.inventory.find(i=>i.name==='低阶药材').qty,6);
  assert.equal(state.inventory.find(i=>i.name==='干粮').qty,6);
  for(const supplies of [{food:-1},{food:2.1},{herbs:'2'},{pill:1},{herbs:Infinity}])
    assert.ok(rules.validate({...p,supplies},catalog).some(x=>x.chapterId==='enter'));
  assert.ok(rules.validate({...p,kitTool:'pill'},catalog).length);
  delete p.supplies;delete p.kitTool;
  p.starterKit='traveller';p.customChoices.kit={name:'遗物',desc:'旧包',effect:'food',rank:2};
  assert.deepEqual(rules.initialState(p).inventory.map(i=>[i.name,i.qty]),[['水囊',1],['干粮',6]]);
  assert.equal(rules.spent(p,catalog),4);
});
test('medicine fire at Qingshan has one inventory and one relationship history across review, offline and online',()=>{
  const {s,p,catalog}=harness();fillPersonal(s);
  Object.assign(p,{startLocation:'qingshan',fateId:'medicine_fire',opportunityId:'formula_fragment',douqiAttributes:['fire'],
    starterKit:'apprentice',supplies:{herbs:1},startContacts:[{id:'rel-user-a',name:'阿岑',role:'药铺伙计',relation:'旧识',
      locationId:'qingshan',status:'已相识',attitude:'心有芥蒂',history:'结伴上山采药',unfinished:'还欠他一次护送'}]});
  for(const key in p.baseStats)p.baseStats[key]=10;
  assert.deepEqual(rules.validate(p,catalog),[]);
  assert.equal(rules.spent(p,catalog),92);
  const before=JSON.stringify(p),initial=rules.initialState(p),scene=rules.localOpening(p,'散修');
  assert.equal(JSON.stringify(p),before);
  assert.deepEqual(initial.inventory.map(i=>[i.name,i.qty]),[['低阶药材',6],['药杵',1],['空药瓶',2],['残缺药方',1]]);
  assert.equal(initial.extraGold,10);
  assert.equal(rules.performance(p,catalog.races).dp,220);
  assert.match(scene.options.join(),/阿岑/);assert.match(scene.options.join(),/测火/);
  assert.match(scene.opening,/护送单/);
  assert.doesNotMatch(rules.openingFor({...p,startLocation:'wutan'}).opening,/护送单/);
  assert.doesNotMatch(rules.openingFor(p,[]).opening,/护送单/);
  Object.assign(p,{inventory:initial.inventory,relationships:initial.relationships,realm:initial.realm});delete p.creationChapterId;delete p.startContacts;
  const intro=s.buildCharacterIntro();
  for(const fact of ['阿岑','心有芥蒂','结伴上山采药','一次护送','药火相引','低阶药材×6']){
    assert.ok(scene.opening.includes(fact));assert.ok(intro.includes(fact));
  }
  assert.doesNotMatch(intro,/人物关系：尚未建立/);
  const restored=JSON.parse(JSON.stringify(p));
  assert.deepEqual(rules.relationshipsFor(restored),initial.relationships);
  assert.match(rules.contactAction(p.relationships[0],'wutan'),/捎话/);
  assert.match(rules.contactAction({...p.relationships[0],status:'失联'},'qingshan'),/行踪/);
});
test('lore provenance, same names and precondition changes preserve unrelated contacts without grants',()=>{
  const {s,p,catalog}=harness();fillPersonal(s);s.CreationUI.attribute('wind');
  const who=rules.lorePeople().find(x=>x.aliases.includes('天毒女'));
  const contact={id:'rel-user-7',name:who.name,loreId:who.id,role:'医者',mode:'canon',relation:'旧友',attitude:'友善',
    locationId:'wutan',status:'已相识',history:'曾有一面之缘',period:'early'};
  assert.match(rules.contactIssue(p,contact),/时间与地点/);
  assert.equal(rules.contactIssue(p,{...contact,locationId:'qingshan'}),'');
  assert.equal(rules.contactIssue(p,{...contact,status:'线索待确认'}),'');
  contact.mode='free';contact.affinity=999;contact.gold=999;
  p.startContacts=[contact,{...contact,id:'rel-user-8',locationId:'shimo',loreId:'',status:'失联'}];
  Object.assign(p,{familyId:'mercenary_orphan',opportunityId:'guard_token',relationshipId:'old_guard_contact'});
  assert.equal(rules.initialState(p).relationships.length,3);
  s.CreationUI.pick('familyId','ordinary');
  const initial=rules.initialState(p);
  assert.equal(p.relationshipId,'solo');assert.equal(initial.relationships.length,2);
  assert.equal(initial.extraGold,0);assert.equal(initial.relationships[0].affinity,undefined);
  assert.match(initial.relationships[0].source,/本档设定/);
  assert.deepEqual(rules.validate(p,catalog),[]);
  p.startContacts.push({...p.startContacts[1],id:'rel-user-9'});
  assert.ok(rules.validate(p,catalog).some(x=>x.message.includes('同一人物')));
  p.startContacts.pop();
  p.startContacts.push(contact);
  assert.ok(rules.validate(p,catalog).some(x=>x.message.includes('同一人物')));
});
