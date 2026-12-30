// ==============================
// GAME DATA
// ==============================

const DIFFICULTY = DoupoContent.DIFFICULTY;

const RACES = DoupoContent.RACES;

const IDENTITIES = DoupoContent.IDENTITIES;

const STAT_CONFIG = DoupoContent.STAT_CONFIG;

const PERF_STAT_LABELS = DoupoContent.PERF_STAT_LABELS;

const TALENTS = DoupoContent.TALENTS;

const TALENT_TIERS = DoupoContent.TALENT_TIERS;

const DOUQI_ATTRS = DoupoContent.DOUQI_ATTRS;

var REGION_DATA = DoupoContent.REGION_DATA;

const ROOM_DATA = DoupoContent.ROOM_DATA;

var {StudioState, QuestSystem, TimeRewind, GameTime, WorldState, Economy, tavernState} = GameStore.createSession();

// ==============================
// HEAVENLY FLAMES (异火榜)
// ==============================

// ==============================
// BEAUTY RANKINGS (美人榜)
// ==============================
// Canon character profiles live in journal-panels.js.
var BEAUTY_RANKINGS = [];

// ==============================
// QUEST SYSTEM (任务系统)
// ==============================
function addQuest(name, desc, reward, penalty, difficulty) {
  difficulty = difficulty || '普通';
  var q = { id:'q'+Date.now(), name:name, desc:desc, reward:reward, penalty:penalty || '无惩罚', difficulty:difficulty, createdAt:new Date().toLocaleString() };
  QuestSystem.quests.push(q);
  return q;
}
function completeQuest(qid) {
  if(String(qid).startsWith('map-')){showToast('地图委托请到委托人处交付，进度由地图记录','info');return;}
  var idx = QuestSystem.quests.findIndex(function(q){return q.id===qid;});
  if (idx<0) return;
  var q = QuestSystem.quests.splice(idx,1)[0];
  q.completedAt = new Date().toLocaleString();
  QuestSystem.completed.push(q);
  showToast('任务完成：'+q.name+' · 奖励：'+q.reward,'success');
}
function failQuest(qid) {
  if(String(qid).startsWith('map-')){showToast('地图委托请到委托人处交付，进度由地图记录','info');return;}
  var idx = QuestSystem.quests.findIndex(function(q){return q.id===qid;});
  if (idx<0) return;
  var q = QuestSystem.quests.splice(idx,1)[0];
  q.failedAt = new Date().toLocaleString();
  QuestSystem.failed.push(q);
  var hasPenalty = q.penalty && q.penalty !== '无惩罚' && Math.random() > 0.1;
  showToast('任务失败：'+q.name+(hasPenalty ? ' · '+q.penalty : ' · 侥幸无惩罚'), hasPenalty ? 'error' : 'info');
}

// ==============================
// TIME REWIND (时空回溯)
// ==============================
function takeSnapshot(chatMessages, variables, battleOverride) {
  return GameStore.snapshot(...arguments);
}
async function rewindToSnapshot(sid) {
  if(tavernState.isEditingLore)return;
  if(tavernState.isEditingMemory){showToast('记忆正在保存，请稍后操作','info');return;}
  if(typeof BattleBridge!=='undefined'&&BattleBridge.isSaving())return;
  if(typeof BattleBridge!=='undefined')BattleBridge.close();
  var snap = TimeRewind.snapshots.find(function(s) { return s.id === sid; });
  var active = getActiveChat();
  if (!snap || !active || snap.chatId !== active.id || (snap.player?.lifeId&&GameState.player.lifeId&&snap.player.lifeId!==GameState.player.lifeId)) { showToast('此快照不属于当前会话', 'error'); return; }
  stopTavernStream();
  try {
    var restored = TavernCore.clone(active); restored.messages = TavernCore.clone(snap.messages); restored.variables = TavernCore.clone(snap.variables); restored.updatedAt = Date.now();restored.battle=snap.battle?TavernCore.clone(snap.battle):null;
    restored.playerState=TavernCore.clone(snap.player);if(!restored.playerState.lifeId&&GameState.player.lifeId)restored.playerState.lifeId=GameState.player.lifeId;
    restored.memoryTable=TavernCore.clone(snap.memoryTable||{});restored.loreEffects=TavernCore.clone(snap.loreEffects||[]);restored.pendingBattleSkills=TavernCore.clone(snap.pendingBattleSkills||[]);
    restored.openWorldState=TavernCore.clone(snap.openWorldState||{});
    const points = TimeRewind.snapshots.slice(0,TimeRewind.snapshots.indexOf(snap) + 1);
    const owner = GameState.player;
    const main = GameStorage.progressRecord({...snap, player:restored.playerState}, tavernState.tavernSettings, restored.id);
    await GameTransactions.write([db.chats,db.tavernSettings],async function() {
      await db.chats.put(restored);
      if (restored.playerState?.lifeId && typeof SaveManager !== 'undefined')
        await db.tavernSettings.put(SaveManager.rewindRecord(restored.playerState.lifeId,points));
      await db.tavernSettings.put(main);
    }, {check() {
      if (GameState.player !== owner || getActiveChat() !== active || tavernState.isSending)
        throw Error('当前角色或会话已变化，已取消回溯');
    }});
    GameStore.replaceChat(restored);
    tavernState.tavernSettings = main;
    GameStore.apply({player:TavernCore.clone(restored.playerState)});
    GameStore.restoreWorld(snap);
    TimeRewind.snapshots = points;
    if(typeof WorldMapBridge!=='undefined')WorldMapBridge.clearProposal();
    var localSaved=GameTransactions.mirror(); renderTavernMessages();if(typeof BattleBridge!=='undefined')BattleBridge.refresh(); showToast(localSaved?'时空回溯完成：'+snap.time:'回溯已存入数据库，本地备份失败',localSaved?'success':'info');
  } catch(e) { showToast('回溯失败：' + e.message,'error'); }
}

const HEAVENLY_FLAMES = DoupoContent.HEAVENLY_FLAMES;

const LLM_MOCK_RESPONSES = {
  '开始修炼': '好的，已为你开启闭关修炼模式。当前修炼室聚灵阵运转正常，预计修炼效率为基础值的110%。是否立即开始？',
  '查看地图': '当前位于加玛帝国乌坦城。周边可探索区域：魔兽山脉（危险 ★★）、塔戈尔大沙漠（危险 ★★★）、黑角域（危险 ★★★★）。建议斗者五星以上再探索魔兽山脉。',
  '炼药': '当前炼药房配备凡品药鼎。可炼制丹药：聚气散（基础）、凝血散（基础）、回气丹（一阶）。需要消耗对应药材。是否开始炼制？',
  '探索周边': '正在扫描周边区域...发现乌坦城集市有药材摊位，拍卖行正在筹备本月拍卖会。建议前往集市补充修炼资源。',
  '角色状态': ''
};

// ==============================
// TIME SYSTEM
// ==============================

const TIME_MONTH_NAMES = ['一月','二月','三月','四月','五月','六月','七月','八月','九月','十月','十一月','十二月'];
const TIME_HOUR_NAMES = ['子时','丑时','寅时','卯时','辰时','巳时','午时','未时','申时','酉时','戌时','亥时'];
const TIME_SEASONS = ['春','夏','秋','冬'];


function getSeason(clock = GameTime) {
  var m = clock.month;
  if (m >= 1 && m <= 3) return '春';
  if (m >= 4 && m <= 6) return '夏';
  if (m >= 7 && m <= 9) return '秋';
  return '冬';
}

function getTimeString(clock = GameTime) {
  return clock.era + ' · ' + clock.year + '年 ' + TIME_MONTH_NAMES[clock.month - 1] + ' ' + clock.day + '日 ' + (padNum(clock.hour,2)+':'+padNum(clock.minute||0,2)) + ' · ' + getSeason(clock);
}

// ==============================
// WORLD STATE — Location & Weather
// ==============================

function getTimeFormatRule() {
  return '时间格式：YYYY年MM月DD日 HH:mm（24小时制），禁用子时/辰时等传统时辰';
}

function getTimeFormatExample() {
  var h = GameTime.hour || 0;
  var m = GameTime.minute || 0;
  return padNum(GameTime.year, 4) + '年' + padNum(GameTime.month, 2) + '月' + padNum(GameTime.day, 2) + '日 ' + padNum(h, 2) + ':' + padNum(m, 2);
}

function padNum(n, len) {
  var s = String(n);
  while (s.length < len) s = '0' + s;
  return s;
}

function getCurrentTimeString() {
  return getTimeFormatExample();
}

function advanceTime(hours) {
  if(!Number.isFinite(hours)||hours<=0)return;
  GameTime.totalHours=(GameTime.totalHours||0)+hours;
  var minutes=(GameTime.minute||0)+Math.round(hours*60);
  GameTime.minute=minutes%60;GameTime.hour+=Math.floor(minutes/60);
  while(GameTime.hour>=24){GameTime.hour-=24;GameTime.day++;if(GameTime.day>30){GameTime.day=1;GameTime.month++;if(GameTime.month>12){GameTime.month=1;GameTime.year++;}}}
}

// ==============================
// ECONOMY SYSTEM
// ==============================


// 1 金币 = 100 银币 = 10000 铜币, 1 灵石 ≈ 100 金币
function normalizeCurrency() {
  // Normalize copper → silver → gold
  while (Economy.copper >= 100) {
    Economy.copper -= 100;
    Economy.silver += 1;
  }
  while (Economy.silver >= 100) {
    Economy.silver -= 100;
    Economy.gold += 1;
  }
  while (Economy.copper < 0 && Economy.silver > 0) {
    Economy.silver -= 1;
    Economy.copper += 100;
  }
  while (Economy.silver < 0 && Economy.gold > 0) {
    Economy.gold -= 1;
    Economy.silver += 100;
  }
  // Floor at 0
  if (Economy.copper < 0) Economy.copper = 0;
  if (Economy.silver < 0) Economy.silver = 0;
  if (Economy.gold < 0) Economy.gold = 0;
  if (Economy.spiritStones < 0) Economy.spiritStones = 0;
}

function addGold(g) { Economy.gold += (g || 0); normalizeCurrency(); }
function addSilver(s) { Economy.silver += (s || 0); normalizeCurrency(); }
function addCopper(c) { Economy.copper += (c || 0); normalizeCurrency(); }
function addSpiritStones(ss) { Economy.spiritStones += (ss || 0); if (Economy.spiritStones < 0) Economy.spiritStones = 0; }

function getTotalGoldValue() {
  return Economy.gold + Economy.silver / 100 + Economy.copper / 10000;
}

// Market price table (base prices at 加玛帝国, ×1.0 multiplier)
const MARKET_ITEMS = DoupoContent.MARKET_ITEMS;

const MARKET_LOCATIONS = DoupoContent.MARKET_LOCATIONS;

function getMarketPrice(itemId, locationId) {
  var item = MARKET_ITEMS.find(function(i) { return i.id === itemId; });
  if (!item) return null;
  var loc = MARKET_LOCATIONS[locationId] || MARKET_LOCATIONS['jiama'];
  return {
    gold: Math.round(item.baseGold * loc.multiplier),
    spirit: item.baseSpirit > 0 ? Math.max(1, Math.round(item.baseSpirit * loc.multiplier)) : 0,
    location: loc.name
  };
}

function getIdentityStartingFunds(identityId) {
  switch(identityId) {
    case 'wanderer': return { gold:5, silver:0, copper:0, spiritStones:0 };
    case 'mercenary': return { gold:20, silver:0, copper:0, spiritStones:0 };
    case 'wanderingSwordsman': return { gold:10, silver:0, copper:0, spiritStones:0 };
    case 'caravanGuard': return { gold:15, silver:0, copper:0, spiritStones:0 };
    case 'blackCornerFugitive': return { gold:25, silver:0, copper:0, spiritStones:1 };
    case 'sectDisciple': return { gold:30, silver:0, copper:0, spiritStones:3 };
    case 'academyStudent': return { gold:25, silver:0, copper:0, spiritStones:5 };
    case 'noble': return { gold:100, silver:0, copper:0, spiritStones:5 };
    case 'auctioneer': return { gold:60, silver:0, copper:0, spiritStones:2 };
    case 'beastTamer': return { gold:20, silver:0, copper:0, spiritStones:2 };
    case 'mercenaryLeader': return { gold:50, silver:0, copper:0, spiritStones:3 };
    case 'poisonMaster': return { gold:35, silver:0, copper:0, spiritStones:4 };
    case 'swordsmith': return { gold:40, silver:0, copper:0, spiritStones:3 };
    case 'exiledPrince': return { gold:80, silver:0, copper:0, spiritStones:8 };
    case 'alchemist': return { gold:45, silver:0, copper:0, spiritStones:6 };
    case 'artifactRefiner': return { gold:40, silver:0, copper:0, spiritStones:5 };
    case 'formationMaster': return { gold:35, silver:0, copper:0, spiritStones:5 };
    case 'spiritHunter': return { gold:30, silver:0, copper:0, spiritStones:4 };
    case 'soulHallOuter': return { gold:60, silver:0, copper:0, spiritStones:8 };
    case 'pillTowerDisciple': return { gold:55, silver:0, copper:0, spiritStones:10 };
    case 'medicineClanRemnant': return { gold:70, silver:0, copper:0, spiritStones:12 };
    case 'ancientClanHeir': return { gold:120, silver:0, copper:0, spiritStones:15 };
    case 'hiddenSectHeir': return { gold:150, silver:0, copper:0, spiritStones:20 };
    case 'ancientDragonKin': return { gold:200, silver:0, copper:0, spiritStones:25 };
    default: return { gold:10, silver:0, copper:0, spiritStones:0 };
  }
}

// ==============================
// GAME STATE
// ==============================

const GameState = GameStore.createGame();

// ==============================
// VIEW CONTROLLER
// ==============================

function showView(viewId) {
  if (viewId === 'view-title' && GameStore.isCreating?.()) {
    if (confirmCreation.pending) return;
    CreationUI.reset();
    GameStore.cancelCreation();
  }
  document.querySelectorAll('.view').forEach(function(v) { v.classList.remove('active'); });
  var target = document.getElementById(viewId);
  if (target) target.classList.add('active');
  var skip = document.getElementById('skip-link');
  if (skip && target) skip.setAttribute('href', '#' + viewId);
}

var gameViewRevision = 0;
async function switchGameView(viewId, btn) {
  var revision = ++gameViewRevision;
  if(viewId==='beauties'){DoupoPanels.rankTab='beauties';viewId='flames';btn=document.getElementById('sidebar-flames');}
  var target = document.getElementById('game-view-' + viewId);
  if (!target) return;
  if(typeof FeatureRuntime!=='undefined'){
    var feature = FeatureRuntime.forView(viewId);
    // Keep ordinary chat navigation synchronous; older draft actions rely on it.
    if(feature || viewId==='personnel'){
      try { await FeatureRuntime.ensureView(viewId); }
      catch(error){if(revision===gameViewRevision)showToast(error.message+'；再次点击可重试','error');return false;}
      if(revision!==gameViewRevision)return false;
    }
  }
  btn = document.querySelector('#game-sidebar [data-view="' + viewId + '"]') || btn;
  document.querySelectorAll('.game-subview').forEach(function(v) { v.classList.toggle('active', v === target); });
  document.querySelectorAll('.sidebar-btn').forEach(function(b) { b.classList.toggle('active', b === btn); });
  document.querySelectorAll('#game-sidebar [data-view]').forEach(function(b){if(b===btn)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
  // Refresh time/economy on view switch
  if (viewId === 'summary') {
    buildPlayerSummary();
  } else if (viewId === 'worldmap') {
    renderTimeDisplay();
    buildWorldMap();
  } else if (viewId === 'tavern') {
    buildTavern();
  } else if (viewId === 'personnel') {
    buildPersonnel();
  } else if (viewId === 'studio') {
    buildStudio();
  } else if (viewId === 'flames') {
    buildFlamesView();
  } else if (viewId === 'beauties') {
    buildBeautiesView();
  } else if (viewId === 'quests') {
    buildQuestsView();
  }
  return true;
}

// ==============================
// POINTS SYSTEM
// ==============================

function updatePointsDisplay() {
  var el=document.getElementById('creation-points-value');
  if(!el)return;
  var remaining=GameState.player.points-GameState.player.pointsSpent;
  el.textContent=remaining.toLocaleString();
  el.classList.toggle('over-budget',remaining<0);
  if(typeof CreationUI!=='undefined')CreationUI.summary();
}

function recalculatePoints() {
  GameState.player.pointsSpent = CreationRules.spent(GameState.player, {races:RACES,identities:IDENTITIES,tiers:TALENT_TIERS,talents:TALENTS});
  updatePointsDisplay();
}

// ==============================
// PERFORMANCE STATS
// ==============================

function updatePerformanceStats() {
  var perf = CreationRules.performance(GameState.player,RACES);
  GameState.player.performanceStats=perf;
  Object.keys(perf).forEach(function(k) {
    var el=document.getElementById('perf-stat-'+k);
    if(el)el.textContent=k==='cr'?perf[k]+'%':perf[k];
  });
}

// ==============================
// CHARACTER CREATION NAVIGATION
// ==============================

var creationCurrentStep = -1;

const initialPlayer = TavernCore.clone(GameState.player);
function fillPlayerDefaults(target, defaults) {
  for(const [key,value] of Object.entries(defaults)){
    if(target[key]==null)target[key]=TavernCore.clone(value);
    else if(value && typeof value==='object' && !Array.isArray(value) && target[key] && typeof target[key]==='object' && !Array.isArray(target[key]))fillPlayerDefaults(target[key],value);
  }
  return target;
}
function startNewGame() {
  if (confirmCreation.pending || initializeGamePage.pending || tavernState.isSending) {
    showToast('请稍候，当前进度正在处理','info');return;
  }
  if(tavernState.isEditingLore)return;
  if(tavernState.isEditingMemory){showToast('记忆正在保存，请稍后操作','info');return;}
  if((typeof SummaryUI!=='undefined'&&SummaryUI.isBusy())||(typeof ResidenceUI!=='undefined'&&ResidenceUI.isBusy())){showToast('人生档案正在保存，请稍后开启新人生','info');return;}
  CreationUI.reset();
  GameStore.startCreation();
  CreationRules.normalizeDraft(GameState.player);
  showView('view-creation');
  recalculatePoints();
  updatePerformanceStats();
  CreationUI.go('destiny',true);
  CreationUI.loadMap();
}

function creationNext() {
  var current=CreationUI.currentIndex?CreationUI.currentIndex():Math.max(0,creationCurrentStep);
  if (current === CreationRules.chapters.length-1) { confirmCreation(); return; }
  if (CreationUI.returning() || (current===0 && GameState.player.creationMethod!=='custom')) {
    CreationUI.go('enter');return;
  }
  CreationUI.go(CreationRules.chapters[current+1].id);
}

function creationPrev() {
  var current=CreationUI.currentIndex?CreationUI.currentIndex():Math.max(0,creationCurrentStep);
  CreationUI.go(CreationRules.chapters[Math.max(0,current-1)].id);
}

function updateStepIndicator() {
  var current=CreationUI.currentIndex?CreationUI.currentIndex():Math.max(0,creationCurrentStep);
  var errors=CreationRules.validate(GameState.player,CreationUI.catalog());
  document.querySelectorAll('#creation-steps .step-indicator').forEach(function(el) {
    var index=CreationRules.chapterIndex(el.dataset.chapter);
    var active=index===current;
    var invalid=errors.some(issue=>issue.step===index);
    var done=!invalid && (index<current || CreationUI.visited(index)) && !active;
    el.classList.toggle('needs-fix',invalid && (index<current || CreationUI.visited(index)));
    el.classList.toggle('active',active);
    el.classList.toggle('done',done);
    if (active) el.setAttribute('aria-current','step'); else el.removeAttribute('aria-current');
  });
}

// ==============================
// STEP 0: BASIC INFO
// ==============================

function renderCreationStep0() { CreationUI.render(0);
}

function randomName() {
  var surnames = ['萧','林','叶','苏','云','楚','秦','沈','韩','柳','白','墨','凌','慕容','纳兰','独孤'];
  var given = ['炎','动','尘','风','霆','逸','玄','渊','澈','皓','煜','朔','澜','墨','羽','辰','霄','焱','淼','垚'];
  var name = surnames[Math.floor(Math.random() * surnames.length)] +
             given[Math.floor(Math.random() * given.length)] +
             (Math.random() > 0.5 ? given[Math.floor(Math.random() * given.length)] : '');
  document.getElementById('input-name').value = name;
  GameState.player.name = name;
  GameState.player.creationExplicit.name = false;
  if(GameState.player.randomPreview){
    GameState.player.randomPreview.name=name;GameState.player.buildModified=true;
  }
  CreationUI.summary();
}

function selectGender(val) { CreationUI.pick('gender',val);
}

function updateAge(val) { CreationUI.field('age',val);
}

function selectDifficulty(id) { CreationUI.difficulty(id);
}

// ==============================
// STEP 1: RACE SELECTION
// ==============================

function renderCreationStep1() { CreationUI.render(1);
}

function selectRace(id) { CreationUI.pick('race',id);
}

// ==============================
// STEP 2: IDENTITY SELECTION
// ==============================

function renderCreationStep2() { CreationUI.render(2);
}

function selectIdentity(id) { CreationUI.pick('identity',id);
}

// ==============================
// STEP 3: STATS ALLOCATION
// ==============================

function renderCreationStep3() { CreationUI.render(3);
}

function updateStat(key,val) { CreationUI.setStat(key,val);
}

// ==============================
// STEP 4: TALENTS + ATTRIBUTES
// ==============================

function renderCreationStep4() { CreationUI.render(4);
}

// ==============================
// LOTTERY WHEEL
// ==============================

function renderCreationStep5() { CreationUI.render(5);
}

function confirmCreation() {
  if(GameState.phase!=='creation'||confirmCreation.pending)return;
  if(CreationUI.finishContactEdit?.()===false)return;
  CreationRules.normalizeDraft(GameState.player);
  recalculatePoints();updatePerformanceStats();
  const errors=CreationRules.validate(GameState.player,CreationUI.catalog());
  if(errors.length){CreationUI.showError(errors[0]);return;}
  if(tavernState.isLoading||!db||tavernState.isSending||tavernState.isEditingLore||
     tavernState.isEditingMemory||GameTransactions.isBusy()||!GameStore.canWrite()){
    showToast('聊天数据正在准备，请稍后再启程','info');return;
  }
  confirmCreation.pending=true;
  document.getElementById('creation-next').disabled=true;
  return startGame().finally(function(){
    confirmCreation.pending=false;
    document.getElementById('creation-next').disabled=false;
  });
}

async function startGame() {
  if(GameState.phase!=='creation')return;
  if(!confirmCreation.pending)return confirmCreation();
  const draft=TavernCore.clone(GameState.player);
  const view=document.getElementById('view-game');
  const tavern=document.getElementById('game-view-tavern');
  const previousContent=Array.from(tavern?.childNodes||[]);
  try {
    const p=GameState.player, initial=CreationRules.initialState(p);
    const session=GameStore.createSession();
    const funds=getIdentityStartingFunds(p.identity);
    const effects=CreationRules.creationEffects(p);
    p.lifeId=crypto.randomUUID();
    p.name=p.name.trim();
    p.age=CreationRules.ageText(p.age);
    p.realm=initial.realm;p.soulRealm=initial.soulRealm;
    p.inventory=initial.inventory;p.relationships=initial.relationships;
    p.skills=getIdentityStartingSkills(p.identity);
    if(CreationRules.isAlchemy(p))p.alchemyLevel='入门知识，尚未取得炼制资格';
    const conditions=[effects.hasMeridianDamage&&'经脉旧损',p.traitIds.includes('frail_body')&&'体弱多病'].filter(Boolean);
    if(conditions.length)p.condition=conditions.join('、');
    if(p.gender!=='custom')delete p.genderLabel;
    if(p.gender==='custom'||CreationRules.isMinor(p))CreationRules.clearIntimateFields(p);
    for(const key of ['creationExplicit','creationDraft','creationDraftVersion','creationChapterId','creationStep',
        'randomLocks','randomPreview','quickBuildId','buildModified','ageEdited','pendingLocation','startContacts'])delete p[key];
    if(p.creationMethod!=='random')delete p.randomSeed;
    GameState.phase='game';
    GameState.openWorldState=GameStore.createGame().openWorldState;
    GameTime=initial.time;WorldState=initial.world;
    Economy={...session.Economy,gold:funds.gold+initial.extraGold,spiritStones:CreationRules.isFree(p)?funds.spiritStones:0};
    StudioState=session.StudioState;QuestSystem=session.QuestSystem;TimeRewind.snapshots=[];
    if(typeof WorldMapBridge!=='undefined')WorldMapBridge.ensure();
    addHistory('从'+WorldState.specificSpot+'启程，以'+getIdentityName()+'的身份踏入斗气大陆。');
    addHistory('初始盘缠：'+Economy.gold+'金币。随身物资以所选行囊为准。');
    const fate=CreationRules.fateFor(p);
    if(fate.action){
      p.fateProgress='未查';
      addHistory('命格 · '+fate.name+'。'+fate.benefit+'。'+fate.desc);
    }
    const {opportunity}=CreationRules.storyLead(p,p.inventory);
    if(opportunity.action)addHistory('机缘 · '+CreationRules.opportunityText(opportunity)+'。'+opportunity.desc+opportunity.direction);
    for(const row of CreationRules.customEntries(p))if(row.key!=='opportunity')addHistory(CreationRules.customText(row));
    if(effects.hasBloodDebt)addHistory('身负血仇，来源待查。');
    view.inert=true;
    return await generateOpeningScene(true);
  } catch(e) {
    if (!GameStore.isCreating()) {
      showToast('人生已保存，请在当前会话重试开场。'+e.message,'error');
      return true;
    }
    GameStore.restoreCreationRuntime();
    tavern?.replaceChildren?.(...previousContent);
    GameState.player=draft;GameState.phase='creation';
    showView('view-creation');CreationUI.go(draft.creationChapterId||'destiny',true);
    showToast('未能进入聊天：'+e.message+'，可以重试','error');
    return false;
  } finally {view.inert=false;}
}

function buildCharacterIntro() {
  var p=GameState.player;
  var talentNames=p.talents.map(function(id){for(var tier of TALENT_TIERS){var found=TALENTS[tier.key].find(function(t){return t.id===id;});if(found)return found.name+'：'+found.desc;}return id;});
  var attrNames=p.douqiAttributes.map(function(id){return (DOUQI_ATTRS.find(function(a){return a.id===id;})||{}).name||id;});
  var kit=CreationRules.kitFor(p);
  var draft=CreationRules.draftSummary(p),opening=CreationRules.openingFor(p,p.inventory);
  const relations=CreationRules.relationshipsFor(p),fate=CreationRules.fateFor(p);
  const relationLine=relations.length?'人物关系：\n'+relations.map(r=>'· '+CreationRules.contactText(r,p.startLocation)).join('\n')+
    '\n这些前史仅描述关系，未授予物资、功法、资格或好感。失联须先寻人，单方听闻与待确认均不算相识。':
    '人物关系：尚未建立，不默认拜师或结识原著人物。';
  return '【角色档案】\n'+
    '姓名：'+p.name+'\n性别：'+(CreationRules.genderText(p)||'未说明')+'\n年龄：'+p.age+'岁\n'+
    '难度：'+(DIFFICULTY.find(function(d){return d.id===p.difficulty;})||{}).name+'\n'+
    '种族：'+(RACES.find(function(r){return r.id===p.race;})||{}).name+'\n身份：'+getIdentityName()+'\n'+
    STAT_CONFIG.map(function(s){return s.label+'：'+p.baseStats[s.key];}).join(' | ')+'\n'+
    '天赋词条：'+(talentNames.join('；')||'无')+'\n斗气属性：'+attrNames.join('、')+(p.woodAffinity?'（火属性夹带一丝木气）':'')+'\n'+
    '当前所在地：'+WorldState.location+' · '+WorldState.specificSpot+'\n当前时间：'+getTimeString()+'\n'+
    '修炼境界：'+p.realm+'\n灵魂境界：'+p.soulRealm+'\n持有物品：'+p.inventory.map(function(i){return i.name+'×'+i.qty;}).join('、')+'\n'+
    '初始盘缠：'+Economy.gold+'金币'+(Economy.spiritStones?'、'+Economy.spiritStones+'灵石':'')+'\n已学：'+(p.skills||[]).map(s=>s.name+'（'+s.desc+'）').join('、')+'\n'+
    '血脉表现：'+CreationRules.bloodlineSummary(p).state+'。'+CreationRules.bloodlineSummary(p).limit+'。\n'+
    '创建方式：'+({custom:'自定义创建',quick:'快速创建',random:'随机人生'}[p.creationMethod]||'自定义创建')+'\n'+
    '血脉层次：'+draft.bloodlinePurity+' · '+draft.bloodlineAwakening+'\n家世：'+draft.family+'\n命格：'+draft.fate+'（'+fate.benefit+'，已计入初始状态）'+'\n机缘：'+draft.opportunity+'（线索仍需验证，未因此获得未学会的技能或关系）\n'+
    CreationRules.customEntries(p).map(row=>'自定义'+CreationRules.customText(row)+'\n').join('')+
    '特殊体质：'+draft.body+'\n正负面特质：'+(draft.traits.join('、')||'无')+'\n开局关系：'+draft.relationship+'\n'+relationLine+'\n'+
    '开场线索：'+opening.opening+'\n推荐行动：'+opening.options.join('、')+'\n'+
    '地图形象：'+draft.avatar+'。仅改变外观，玩家保持独立身份。\n'+
    '叙事规则：'+(CreationRules.isFree(p)?'自由演绎，超常禀赋为游戏改编，仍需追踪条件与代价。':'依原著框架独立成长；不自动授予异火、斗王化翼、斗尊空间能力或高品炼药资格。')+'\n'+
    '世界边界：炼药身份仅获入门知识。实际炼制须核实火中附木、灵魂感知、材料、完整药方与训练。待确认线索不作相识，异地只能打听；灵魂境界与斗气境界独立；功法斗技分天地玄黄。开局纪年是游戏时间，不是原著历法。高阶族群秘密不能作为所有NPC的共同常识。\n'+
    '行囊方案：'+(kit?kit.name:'旧存档物资');
}

async function generateOpeningScene(creating=false) {
  if (creating && (tavernState.isLoading || !db || tavernState.isSending)) throw Error('聊天尚未就绪');
  if (tavernState.isLoading || !db) { showToast('聊天数据库仍在加载，请稍后重试', 'error'); return; }
  if (tavernState.isSending) return;
  var openingPlayer=GameState.player;
  var intro = buildCharacterIntro(), preset = TurnRuntime.openingPreset();
  var chat = createChatSession({name:(GameState.player.name || '修炼者') + ' - 新人生',characterName:'斗破苍穹',presetId:preset ? preset.id : '',lorebookIds:[]});
  var projectConfig=[tavernState.characterCard,...tavernState.chats.map(c=>c.characterCard)]
    .find(card=>card?.loreCardId==='doupo-narrator');
  var defaultLore=(tavernState.lorebooks||[]).find(b=>b.catalogVersion>=3&&!b.catalogArchive);
  chat.characterCard=TavernCore.clone(projectConfig||Object.assign(createDefaultCharacterCard(),{
    lorebookIds:defaultLore?[defaultLore.id]:[],pausedLorebookIds:[]
  }));
  chat.messages.push(createChatMessage('system',intro));
  const connectionIssue=TurnRuntime.connectionIssue(chat);
  const hasConfiguredApi=Array.isArray(GameState.settings?.apis)&&GameState.settings.apis.some(function(api){return api&&api.enabled!==false&&String(api.url||'').trim();});
  const offline = !!connectionIssue || !hasConfiguredApi;
  if (offline) {
    var opening=CreationRules.localOpening(GameState.player,getIdentityName(),GameState.player.inventory);
    var mockOpening=opening.opening;
    chat.messages.push(createChatMessage('assistant','## maintext\n'+mockOpening+'\n\n## option\n'+opening.options.map(function(o){return '- '+o;}).join('\n')));
  }
  // Bind the candidate session to the live composer before making any write.
  // GameStore retains the previous bindings until the transaction publishes.
  if (creating) {
    chat.playerState=TavernCore.clone(openingPlayer);
    tavernState.chats=[chat,...tavernState.chats];
    tavernState.activeChatId=chat.id;
    showView('view-game');
    if (!await initGameWorld()) throw Error('聊天界面未能打开');
  }
  const sameLife = () => GameState.player === openingPlayer && GameState.phase === 'game' &&
    (!creating || (GameStore.isCreating() && getActiveChat() === chat));
  try {
    await GameTransactions.startChat(chat, tavernState.tavernSettings || createDefaultTavernSettings(), sameLife);
  } catch (error) {
    if (!creating && !sameLife()) return;
    throw error;
  }
  if (creating) {
    GameStore.finishCreation();
    document.getElementById('view-game').inert=false;
  }
  const mirrored=GameTransactions.mirror();
  if (!mirrored) showToast('开场已保存到数据库，本地备份写入失败','info');
  if (creating) {
    CreationUI.reset();
    if(typeof WorldMapBridge!=='undefined')WorldMapBridge.clearProposal();
    if(mirrored)showToast('档案已落笔，新的旅程开始了','success');
  }
  renderTavernSessionList(); renderTavernMessages();
  if (!offline) await runTavernTurn('请按档案与开场线索，以第二人称写200—300字开场和三个可行行动。保持地点、物品、技能资格与待确认关系，不赠送资源，不改变开局事实。',false);
  return true;
}

function getIdentityName() {
  var identity = IDENTITIES.find(function(i) { return i.id === GameState.player.identity; });
  return GameState.player.customChoices?.origin?.name || (identity ? identity.name : '');
}

function getIdentityStartingSkills(identityId) {
  var base = [];
  switch(identityId) {
    case 'alchemist': case 'pillTowerDisciple': case 'medicineClanRemnant':
      base.push({ name:'炼药入门知识', grade:'黄', type:'技', mastery:15, desc:'药材与控火常识。炼制还须核实灵魂感知、材料、完整药方和训练' });
      break;
    case 'swordsmith': case 'wanderingSwordsman':
      base.push({ name:'基础剑法', grade:'黄', type:'技', mastery:20, desc:'入门剑术，凌厉迅捷' });
      break;
    case 'formationMaster':
      base.push({ name:'阵法初解', grade:'黄', type:'技', mastery:15, desc:'基础阵法布置之法' });
      break;
    case 'poisonMaster':
      base.push({ name:'毒经', grade:'玄', type:'技', mastery:10, desc:'出云帝国毒功基础，阴毒诡异' });
      break;
    default:
      base.push({ name:'基础斗气修炼法', grade:'黄', type:'功', mastery:10, desc:'大陆通用的入门功法' });
  }
  // Everyone gets the basic cultivation method too
  if (base.length === 0 || (base[0].name !== '基础斗气修炼法')) {
    base.push({ name:'基础斗气修炼法', grade:'黄', type:'功', mastery:10, desc:'大陆通用的入门功法' });
  }
  return base;
}

async function continueGame() {
  if(GameState.phase==='creation' && GameState.player.worldMode){
    showView('view-title');
    if (typeof TitleMenu !== 'undefined') TitleMenu.render();
    return;
  }
  if(tavernState.isLoading||!db){showToast('聊天数据正在恢复，请稍后继续','info');return;}
  // Current autosave owns player, world and chat state together. Never replace just
  // the player with an unrelated named save when resuming a newer life.
  if(GameStore.unfinished(GameState.player)||!GameState.player.name||!GameState.player.race){
    var latest;
    try { latest = TitleMenu.latestSave(getSaves()); }
    catch(e){showToast('存档库无法读取，请在存档管理中检查；原数据未被覆盖','error');return;}
    if(!latest){showToast('暂无有效进度，请开启新人生','warning');return;}
    if(!await SaveManager.restore(latest,{name:'继续人生'}))return;
    return;
  }
  showView('view-game');GameState.phase='game';initGameWorld();saveToLocalStorage();
  var greeting = document.querySelector('#game-view-tavern .tavern-heading p');
  if (greeting) greeting.textContent = '欢迎回来，' + GameState.player.name;
}

// ==============================
// GAME WORLD INIT
// ==============================

// ==============================
// 异火榜 VIEW
// ==============================
function buildFlamesView() {
  return DoupoPanels.rankings();
}

// ==============================
// 美人榜 VIEW
// ==============================
function buildBeautiesView() {
  return DoupoPanels.rankings('beauties');
}

// ==============================
// 任务 VIEW
// ==============================
function openTimeRewind() {
  var snaps = (TimeRewind.snapshots || []).filter(function(s) { return s.chatId === tavernState.activeChatId; });
  if (snaps.length === 0) { showToast('暂无回溯记录，请先进行对话', 'info'); return; }
  var html = '<h3 style="margin-bottom:12px;">⏪ 时空回溯</h3>';
  html += '<p style="font-size:11px;color:var(--text-muted);margin-bottom:12px;">选择要回到的回合，变量和聊天内容将一并回溯</p>';
  snaps.slice().reverse().forEach(function(s, i) {
    html += '<div class="settings-card" style="padding:10px 14px;margin-bottom:6px;cursor:pointer;" onclick="if(confirm(\'确认回溯当前会话到所选回合？\')){closeAllModals();rewindToSnapshot(' + TavernCore.handlerArg(s.id) + ');}">' +
      '<span style="color:var(--text-primary);">📸 回合 #' + (snaps.length - i) + '</span>' +
      '<span style="font-size:10px;color:var(--text-muted);margin-left:10px;">' + escapeHtml(s.time) + '</span>' +
      '<span style="font-size:10px;color:var(--text-muted);margin-left:8px;">' + (s.messages?s.messages.length:0) + ' 条消息</span>' +
    '</div>';
  });
  html += '<button class="text-btn" style="margin-top:8px;width:100%;" onclick="closeAllModals()">取消</button>';
  showModal(html);
}

function buildQuestsView() {
  DoupoPanels.quests();
  if(typeof ProgressionRuntime!=='undefined')ProgressionRuntime.mountQuests();
}

function initGameWorld() {
  // Do not render a hidden dashboard or retain another life's summary.
  document.getElementById('game-view-summary')?.replaceChildren();
  // Select tavern (游戏) by default
  var btn = document.querySelector('[data-view="tavern"]');
  return switchGameView('tavern', btn).then(ready=>!!ready &&
    !!document.querySelector('#view-game.active #game-view-tavern.active #tavern-input') &&
    !!document.getElementById('tavern-messages'));
}

// ==============================
// WORLD MAP
// ==============================

function buildWorldMap() {
  var container=document.getElementById('game-view-worldmap');
  if(!container||GameState.phase!=='game')return;
  if(typeof WorldMapUI==='undefined')return;
  // MapView marks the container itself. Replacing its children would detach the cached renderer.
  if(!container.classList.contains('world-map-root'))container.innerHTML='<div class="empty-state map-skeleton" role="status"><span class="empty-state-glyph" aria-hidden="true">图</span><p class="empty-state-title">山河尚未展开</p><p class="empty-state-text">正在载入舆图…</p></div>';
  return WorldMapUI.mount(container).catch(function(e){showToast('地图未能展开：'+e.message,'error');});
}

function openRegionDetail(regionId) {
  var r = REGION_DATA[regionId];
  if (!r) return;
  var dangerColor = ['致命','极高','高'].includes(r.danger) ? 'var(--danger-ink)' : r.danger === '中' ? 'var(--warn-ink)' : 'var(--ok)';
  showModal(
    '<div style="font-family:var(--font-serif);">' +
      '<h3 style="font-size:1.6em;margin-bottom:2px;border-bottom:2px solid var(--line);padding-bottom:6px;">' + r.name + '</h3>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px 16px;font-size:13px;margin-top:10px;">' +
        '<div class="text-muted">危险等级</div><div><span style="color:' + dangerColor + ';font-weight:700;">' + r.danger + '</span></div>' +
        '<div class="text-muted">能量浓度</div><div>' + r.energy + '</div>' +
        '<div class="text-muted">推荐境界</div><div>' + (r.danger === '致命' ? '斗尊以上' : r.danger === '极高' ? '斗宗以上' : r.danger === '高' ? '斗皇以上' : r.danger === '中' ? '斗灵以上' : '斗者以上') + '</div>' +
        '<div class="text-muted">势力分布</div><div>' + r.factions + '</div>' +
        '<div style="grid-column:1/-1;margin-top:6px;padding-top:6px;border-top:1px solid var(--line);line-height:1.7;">' + r.desc + '</div>' +
      '</div>' +
    '</div>'
  );
}

function openSubLocationDetail(regionId, index) {
  var subs = MAP_SUB_LOCATIONS[regionId] || SUB_LOCATIONS[regionId] || [];
  var s = subs[index];
  if (!s) return;
  var r = REGION_DATA[regionId];
  var regionName = r ? r.name : regionId;
  showModal(
    '<div style="font-family:var(--font-serif);">' +
      '<h3 style="font-size:1.4em;margin-bottom:2px;border-bottom:2px solid var(--line);padding-bottom:6px;">' + s.name + '</h3>' +
      '<div class="text-muted" style="font-size:12px;margin-top:4px;">' + regionName + ' · ' + (s.type || '地点') + '</div>' +
      '<p style="margin-top:10px;line-height:1.7;">' + (s.desc || '暂无详细信息') + '</p>' +
    '</div>'
  );
}

function exploreWorld() {
  var regions = ['jiama','chuyun','heijiao','northwest'];
  var r = REGION_DATA[regions[Math.floor(Math.random() * regions.length)]];
  showToast('探索触发：发现' + r.name + '附近有灵力波动...', 'info');
}

// ==============================
// STUDIO
// ==============================

function loadGameScenes(){
  return FeatureRuntime.ensureScenes();
}
function buildStudio() {
  if(typeof PlaceInteractions==='undefined')return loadGameScenes().then(()=>DoupoPanels.studio()).catch(e=>showToast(e.message,'error'));
  return DoupoPanels.studio();
}

function selectStudioRoom(key) {
  StudioState.activeRoom = key;
  buildStudio();
}

function buildStudioOverview() {
  var logs = StudioState.logs || [];
  var recentLogs = logs.slice(-5).reverse();
  return '<div style="text-align:center;padding:20px 0;">' +
    '<div style="font-size:40px;margin-bottom:8px;">🏯</div>' +
    '<div style="color:var(--text-primary);font-family:var(--font-serif);font-size:15px;margin-bottom:4px;">萧家修炼驻地</div>' +
    '<div style="color:var(--text-muted);font-size:11px;margin-bottom:20px;">点击左侧房间查看详情与操作</div>' +
    '<div style="text-align:left;">' +
      '<div style="color:var(--text-secondary);font-family:var(--font-serif);font-size:12px;margin-bottom:8px;letter-spacing:2px;">近期日志</div>' +
      (recentLogs.length === 0 ? '<div style="color:var(--text-dim);font-size:11px;text-align:center;padding:12px;">暂无记录，开始修炼吧</div>' :
        recentLogs.map(function(l) {
          return '<div style="font-size:10px;color:var(--text-muted);padding:4px 0;border-bottom:1px solid rgba(212,168,75,0.04);">' +
            '<span style="color:var(--text-dim);">' + (l.time || '') + '</span> ' + (l.text || '') +
          '</div>';
        }).join('')
      ) +
    '</div>' +
  '</div>';
}

function buildRoomPanel(key) {
  var r = ROOM_DATA[key];
  if (!r) return '';
  var lvl = r.level || 1;
  var maxLvl = r.maxLevel || 5;
  var cost = r.upgradeCost || {spirit:200,wood:100};
  var canUpgrade = lvl < maxLvl;

  var actions = '';
  if (key === 'meditation') {
    actions = '<button class="settings-action-btn" onclick="startCultivation()" style="margin-top:4px;">🧘 开始闭关修炼</button>' +
      (StudioState.cultivating ?
        '<div style="text-align:center;padding:8px;margin-top:6px;background:rgba(212,168,75,0.05);border-radius:6px;font-size:11px;color:var(--accent-green);">' +
          '修炼中… ' + getCultivationProgress() +
        '</div>' : '');
  } else if (key === 'alchemy') {
    actions = '<button class="settings-action-btn" onclick="startAlchemy()" style="margin-top:4px;">⚗️ 开始炼药</button>' +
      '<div style="font-size:10px;color:var(--text-muted);margin-top:4px;text-align:center;">可炼制：聚气散、筑基灵液、回气丹</div>';
  } else if (key === 'martial') {
    actions = '<button class="settings-action-btn" onclick="startMartialTraining()" style="margin-top:4px;">⚔️ 研习武技</button>' +
      '<div style="font-size:10px;color:var(--text-muted);margin-top:4px;text-align:center;">可研习：八极崩、焰分噬浪尺、吸掌</div>';
  }

  return '<div style="text-align:center;">' +
    '<div style="font-size:36px;">' + (r.icon || '🏠') + '</div>' +
    '<div style="color:var(--text-primary);font-family:var(--font-serif);font-size:16px;font-weight:600;">' + r.name + '</div>' +
    '<div style="font-size:10px;color:var(--text-muted);margin-bottom:10px;">Lv.' + lvl + ' / ' + maxLvl + '</div>' +
  '</div>' +
  '<div class="settings-card" style="font-size:12px;">' +
    '<div style="display:flex;justify-content:space-between;padding:4px 0;"><span style="color:var(--text-muted);">使用者</span><span>' + r.user + '</span></div>' +
    '<div style="display:flex;justify-content:space-between;padding:4px 0;"><span style="color:var(--text-muted);">设备</span><span>' + r.device + '</span></div>' +
    '<div style="display:flex;justify-content:space-between;padding:4px 0;"><span style="color:var(--text-muted);">效果</span><span style="color:var(--accent-green);">' + r.effect + '</span></div>' +
    '<div style="color:var(--text-body);margin-top:6px;font-size:11px;line-height:1.5;">' + r.desc + '</div>' +
  '</div>' +
  actions +
  (canUpgrade ?
    '<button class="settings-action-btn" onclick="upgradeRoom(\'' + key + '\')" style="margin-top:6px;border-color:rgba(192,132,252,0.2);color:var(--accent-purple);">' +
      '⬆ 升级房间 · 💎' + cost.spirit + ' 🪵' + cost.wood +
    '</button>' :
    '<div style="text-align:center;font-size:10px;color:var(--accent-green);padding:8px;">已达最高等级</div>'
  );
}

function startCultivation() {
  return DoupoPanels.draft('meditation');
}

function getCultivationProgress() {
  if (!StudioState.cultivating) return '';
  var elapsed = Date.now() - StudioState.cultivatingStart;
  var total = StudioState.cultivatingDuration;
  var pct = Math.min(100, Math.round(elapsed / total * 100));
  var remaining = Math.max(0, Math.round((total - elapsed) / 1000));
  return pct + '% · 剩余' + remaining + '秒';
}

function startAlchemy() {
  return DoupoPanels.draft('alchemy');
}

function startMartialTraining() {
  return DoupoPanels.draft('martial');
}

function upgradeRoom(key) {
  return DoupoPanels.draft('expand');
}

function openRoomDetail(type) {
  selectStudioRoom(type);
}

function expandRoom(dir) {
  return DoupoPanels.draft('expand');
}

// ==============================
// PERSONNEL
// ==============================

function buildPersonnel() {
  return DoupoPanels.personnel();
}

function openCharacterDetail(name) {
  var i=(GameState.player.relationships||[]).findIndex(function(r){return r.name===name;});if(i>=0)return DoupoPanels.person(i);showToast('尚无此人物的实际关系记录','info');
}

// ==============================
// MODAL SYSTEM
// ==============================

// Modal overlays sit above the settings drawer. Exiting layers stay mounted
// until their animation ends, but no longer participate in keyboard navigation.
var ModalFocus = (function() {
  function top() {
    const layers=document.querySelectorAll('.modal-overlay:not([inert])');
    if(layers.length)return layers[layers.length-1];
    const panel=document.getElementById('settings-panel');
    return panel && !panel.inert && panel.classList.contains('show') ? panel : null;
  }
  function enter(layer,dialog,trigger) {
    layer.returnFocus=trigger;
    const heading=dialog.querySelector('h1,h2,h3,h4');
    if(heading){
      if(!heading.id)heading.id=layer.id+'-heading';
      dialog.setAttribute('aria-labelledby',heading.id);
      heading.tabIndex=-1;
    }else dialog.setAttribute('aria-label','对话框');
    if(top()===layer)(heading||dialog.querySelector('button:not(:disabled)')||dialog).focus({preventScroll:true});
  }
  function leave(layer) {
    if(!layer||layer.inert)return;
    const wasTop=top()===layer;
    layer.classList.remove('show');
    layer.inert=true;
    if(!wasTop)return;
    const parent=top(), trigger=layer.returnFocus;
    let target=trigger?.isConnected && trigger.getClientRects().length && !trigger.disabled ? trigger : null;
    if(parent && !parent.contains(target))target=parent.querySelector('[tabindex="-1"],button:not(:disabled)');
    if(!target && trigger?.closest?.('#tavern-connection'))target=document.getElementById('tavern-input');
    if(!target && trigger?.closest?.('#creation-connection'))target=document.getElementById('creation-next');
    target?.focus({preventScroll:true});
  }
  function keydown(e) {
    if(!['Tab','Escape'].includes(e.key)||e.defaultPrevented||e.isComposing||e.keyCode===229||document.querySelector('dialog[open]'))return;
    const layer=top();
    if(!layer)return;
    if(e.key==='Escape'){
      e.preventDefault();
      if(e.repeat)return;
      if(layer.id==='settings-panel')closeSettings();
      else closeModal(layer.id);
      return;
    }
    const controls=Array.from(layer.querySelectorAll('a[href],button,input,textarea,select,summary,[tabindex],[contenteditable="true"]'))
      .filter(el=>el.tabIndex>=0&&!el.matches(':disabled')&&!el.closest('[inert],[hidden]')&&
        el.getClientRects().length&&getComputedStyle(el).visibility==='visible');
    const index=controls.indexOf(document.activeElement);
    if(index<0||(e.shiftKey?index===0:index===controls.length-1)){
      e.preventDefault();
      (e.shiftKey?controls.at(-1):controls[0])?.focus();
    }
  }
  return {enter,leave,keydown};
})();
document.addEventListener('keydown', ModalFocus.keydown);

function showModal(content) {
  var container = document.getElementById('modals-container');
  var id = 'modal-' + crypto.randomUUID();
  var trigger = document.activeElement;
  container.insertAdjacentHTML('beforeend',
    '<div class="modal-overlay" id="' + id + '" onclick="if(event.target===this)closeModal(' + TavernCore.handlerArg(id) + ')">' +
      '<div class="modal-content" role="dialog" aria-modal="true" tabindex="-1">' +
        '<button class="modal-close" type="button" aria-label="关闭弹窗" onclick="closeModal(' + TavernCore.handlerArg(id) + ')">' +
          '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12"/></svg>' +
        '</button>' +
        content +
      '</div>' +
    '</div>');
  var el = document.getElementById(id);
  ModalFocus.enter(el,el.querySelector('.modal-content'),trigger);
  requestAnimationFrame(function() {
    if (el.isConnected && !el.inert) el.classList.add('show');
  });
  return el;
}

function closeModal(id) {
  var el = document.getElementById(id);
  if (typeof PresetUI !== 'undefined' && PresetUI.guardClose(el, function() { closeModal(id); })) return;
  if (el && !el.inert) {
    ModalFocus.leave(el);
    setTimeout(function() { if (el.parentNode) el.remove(); }, 250);
  }
}

// ==============================
// SETTINGS
// ==============================

var settingsActiveTab = 'core';
var settingsTabLabels = {
  'core': '核心配置',
  'lorebook': '世界书管理', 'presets': '预设管理',
  'regex': '正则引擎', 'engine': '引擎检查器', 'depth': '破甲', 'battle':'战斗', 'background':'背景'
};
var settingsTabShortLabels = {
  'core': '核心',
  'lorebook': '世界书', 'presets': '预设',
  'regex': '正则', 'engine': '引擎', 'depth': '破甲', 'battle':'战斗', 'background':'背景'
};
var settingsTabIcons = {
  background:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8" cy="8" r="2"/><path d="m3 18 6-6 4 4 3-3 5 5"/></svg>',
  battle:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="m4 3 17 17m0-17L4 20M3 15l6 6m6-18 6 6M3 3l1 5 4-4-5-1Z"/></svg>',
  'core': '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="12" cy="12" r="3"/><path d="M12 1v4m0 14v4M4.2 4.2l2.8 2.8m10 10l2.8 2.8M1 12h4m14 0h4"/></svg>',
  'lorebook': '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M4 19.5A2.5 2.5 0 016.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 014 19.5v-15A2.5 2.5 0 016.5 2z"/></svg>',
  'presets': '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/></svg>',
  'regex': '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/></svg>',
  'engine': '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M12 3v3m0 12v3M4.2 4.2l2.1 2.1m11.4 11.4 2.1 2.1M3 12h3m12 0h3M4.2 19.8l2.1-2.1m11.4-11.4 2.1-2.1"/><circle cx="12" cy="12" r="4"/></svg>',
  'depth': '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z"/></svg>'
};

function openConnectionSettings() {
  settingsActiveTab = 'core';
  openSettings();
  var title = document.getElementById('connection-heading');
  title?.focus({preventScroll:true});
  title?.scrollIntoView({block:'start',behavior:'instant'});
}

function openSettings() {
  // Remove any existing settings panel
  var existing = document.querySelector('.settings-overlay');
  if (existing) existing.remove();
  var existingPanel = document.getElementById('settings-panel');
  var trigger = existingPanel?.contains(document.activeElement) ? existingPanel.returnFocus : document.activeElement;
  if (existingPanel) existingPanel.remove();

  var tabsHtml = '';
  Object.keys(settingsTabLabels).forEach(function(key) {
    var cls = key === settingsActiveTab ? ' active' : '';
    tabsHtml += '<button class="settings-tab-btn' + cls + '" onclick="switchSettingsTab(\'' + key + '\')" title="' + settingsTabLabels[key] + '">' +
      (settingsTabIcons[key] || '') +
      '<span class="stab-label">' + (settingsTabShortLabels[key] || key) + '</span>' +
    '</button>';
  });

  var html =
    '<div class="settings-overlay show" id="settings-overlay" onclick="closeSettings()"></div>' +
    '<div class="settings-panel show" id="settings-panel" role="dialog" aria-modal="true" aria-labelledby="settings-header-title" tabindex="-1">' +
      '<div class="settings-tab-sidebar" id="settings-tab-sidebar">' + tabsHtml + '</div>' +
      '<div class="settings-content-area">' +
        '<div class="settings-content-header">' +
          '<h3 id="settings-header-title">' + settingsTabLabels[settingsActiveTab] + '</h3>' +
          '<button type="button" class="settings-close-btn" aria-label="关闭偏好设置" onclick="closeSettings()">' +
            '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12"/></svg>' +
          '</button>' +
        '</div>' +
        '<div class="settings-content-body" id="settings-body"></div>' +
      '</div>' +
    '</div>';

  document.body.insertAdjacentHTML('beforeend', html);
  renderSettingsTab(settingsActiveTab);
  var opened = document.getElementById('settings-panel');
  ModalFocus.enter(opened,opened,trigger);
  requestAnimationFrame(function() {
    if (opened.inert || opened !== document.getElementById('settings-panel')) return;
    var overlay = document.getElementById('settings-overlay');
    var panel = document.getElementById('settings-panel');
    if (overlay) overlay.classList.add('show');
    if (panel) panel.classList.add('show');
  });
}

function closeSettings() {
  var overlay = document.getElementById('settings-overlay');
  var panel = document.getElementById('settings-panel');
  if (overlay) overlay.classList.remove('show');
  if (!panel || panel.inert) return;
  if (typeof GameState !== 'undefined') {
    if (GameState.phase === 'creation' && creationCurrentStep === 5) CreationUI.refreshConnection();
    if (GameState.phase === 'game') TurnRuntime.refreshConnection();
  }
  ModalFocus.leave(panel);
  setTimeout(function() {
    if (overlay) overlay.remove();
    if (panel) panel.remove();
  }, 350);
}

function switchSettingsTab(key) {
  settingsActiveTab = key;
  // Update vertical tab buttons
  var btns = document.querySelectorAll('#settings-tab-sidebar .settings-tab-btn');
  btns.forEach(function(b) { b.classList.remove('active'); });
  var activeBtn = document.querySelector('#settings-tab-sidebar .settings-tab-btn[onclick*="' + key + '"]');
  if (activeBtn) activeBtn.classList.add('active');
  // Update header
  var header = document.getElementById('settings-header-title');
  if (header) header.textContent = settingsTabLabels[key] || key;
  renderSettingsTab(key);
}

function renderSettingsTab(key) {
  var body = document.getElementById('settings-body');
  if (!body) return;
  switch(key) {
    case 'core': renderSettingsCore(body); break;
    case 'lorebook': renderSettingsLorebook(body); break;
    case 'presets': renderSettingsPresets(body); break;
    case 'regex': RegexUI.render(body); break;
    case 'engine': if (typeof TavernLiteEngineUI !== 'undefined') TavernLiteEngineUI.render(body); else body.textContent = '引擎模块尚未加载，请刷新页面。'; break;
    case 'depth': renderSettingsDepth(body); break;
    case 'battle': BattleBridge.settingsUI(body); break;
    case 'background': BackgroundSettings.render(body); break;
    case 'discord': renderSettingsDiscord(body); break;
  }
}

// ==============================
// PROTOCOL DEFAULTS
// ==============================
var PROTOCOL_DEFAULTS = {
  statusBar: {
    name: '时空状态栏',
    desc: '记录场景时空与跨场景跳转，保持正文中的时间地点连续',
    alwaysOn: true,
    content: '【Mortal 时空状态栏规则】\n本规则由运行时注入，约束每轮正文开头的时间地点状态栏与正文内时间/地点跨越标记，优先级高于正文预设中的任何旧有状态栏或环境描述规则。\n\n⸻ 运行时时空基准\n当前时间：${current_time}\n当前地点：${current_location}\n当前季节：${season}\n当前天气：${weather}\n当前空间层级：${space_layer}\n当前时间线：${timeline}\n\n信息边界：状态栏只显示当前视角能够确认的时空与环境事实；隐匿强者、未发现势力、远处战斗和未证实传闻不得提前显示。\n\n⸻ 一、状态栏出现条件与顺序\n场景开始、时间地点变化、空间层级变化或重要状态变化时，输出唯一的 <ui_sys> 状态栏；同一场景的短回应可沿用已知状态，不重复完整状态栏。若本轮输出状态栏，它必须位于 <content> 之前且不得出现在 <content> 内部。顺序按场景分派：\n· 普通回合：<ui_sys> → <content> → <branches>\n· 战斗回合：<ui_sys> → <content> → <battle> 或战斗结算块\n· 双修回合：<ui_sys> → <content> → <dual_cultivation>\n<ui_sys> 之前禁止出现任何文字，包括解释、标题、Markdown、思维链、剧情注释或空白行。\n\n⸻ 二、状态栏格式\n直接输出 HTML，禁止用 Markdown 代码块包裹。\n${time_format_rule}\n时间后只允许直接换行 <br>，禁止追加"（十分钟后）""（半炷香后）"等相对时间括号。\n<ui_sys> 只表开场时空，不提前透露本轮结束时的最终时间。\n本轮最终时间：正文内无跨越 → 取开头 <ui_sys>；有跨越 → 取最后一个有效 <scene_checkpoint>。\n\n固定模板：\n<ui_sys><ti>⏳</ti> ${time_format_example}<br><li>📍</li> {Location} · {Specific Spot}<br><sl>🌀</sl> {Space layer}<br><tl>🧭</tl> {Timeline}<br><we>🌤️</we> {Weather description}<br><ei>👁️</ei> <env>{Environment description}</env><warn>⚠️ 预警：{仅剧情已进入明确危险阶段时显示此行，日常/温馨/NSFW 场景中隐藏}</warn></ui_sys>\n\n⸻ 三、scene_checkpoint 时间地点跨越\n<scene_checkpoint> 仅允许出现在 <content> 内部，是时间地点同步锚点而非装饰分隔线。\n触发条件：新绝对时间 / 跨地点 / 闭关结束 / 入夜天明 / 抵达新场景 / 等待结束。\n属性约束：\n· data-time：必须与 <ui_sys> 使用相同的绝对时间格式（${time_format_example}）\n· data-location：跨越后的当前地点（仅变时间也须重复地点）\n· data-weather：可选，仅天气明确变化时书写\n正文标签：优先非数值标签（"招式初成""抵达坊市""闭关结束"），禁止手写 data-delta 或计算括号。Mortal 按相邻锚点自动附加"X分钟后""X日后"等耗时。\n若标签中出现相对时长（"十五分钟后"等），必须等于从上一锚点（<ui_sys> 或上一 <scene_checkpoint>）到当前的总耗时；不确定时改写为非数值标签。\n多段耗时须各自输出独立 checkpoint。例如 08:20 开场，08:35 修炼结束，08:50 飞行抵达，必须先输出 08:35 checkpoint 再输出 08:50 checkpoint，不可省略中间锚点。\n以下不算时间锚点：<div class="mortal-prose-break">（仅视觉转场）、<cultivation_card>、段落内"三日后"等散落文字。最终时空取最后一个有效 checkpoint。\n\n模板：\n<scene_checkpoint data-time="${time_format_example}" data-location="{Location} · {Specific Spot}" data-weather="{Weather description}">抵达坊市</scene_checkpoint>'
  },
  semantic: {
    name: '灵动正文呈现',
    desc: '让叙述中的人物、功法、斗技与重要名物保持清晰呈现',
    alwaysOn: false,
    content: '## 灵动正文·语义渲染版\n\n直接在正文中输出可渲染 HTML。禁止用 Markdown 代码块包裹。\n\n本条目的目标不是给文字随意上色，而是用少量语义 HTML 帮前端识别正文结构；最终颜色、纹理、昼夜模式、字体层级全部由前端 `.mortal-prose-*` 样式控制。\n\n若外层格式要求正文包在 `<content>...</content>` 内，本条仍然生效：所有语义 HTML 都写在 `<content>` 内。`<branches>`、`<battle>`、`<dual_cultivation>`、状态栏 `<ui_sys>` 和修炼结算占位符 `<cultivation_card>` 不使用灵动正文语义标签。\n\n### 总体审美\n- 风格必须清雅、克制、沉浸，有玉简批注、竹简留痕、卷轴正文之感。\n- 不要锐利、黑暗、戏剧化、霓虹、重阴影、强闪光。\n- 普通叙事仍以自然段为主，不要把每句话都包装成视觉块。\n- 语义标签服务叙事节奏，不服务炫技。\n\n### 角色与说话人锁定规则\n这是最高优先级规则，用于防止玩家台词被 NPC 抢走。\n- B1 是旧存档中的玩家实体 ID；新角色优先使用当前存档登记的玩家实体 ID。\n- C1、C2、C13 等 C* 仅是旧存档 NPC ID，不能据此猜测身份。\n- 语义标签只负责呈现，不负责新增世界事实、改变人物关系或授予未被正文确认的功法、斗技、异火。\n- `<user>` 输入、玩家选择、玩家行动、玩家台词、B1 发言，全部归属于 B1/"你"。\n- 不得把 B1/user 的台词、动作、心理改写成任何 NPC 的行为。\n- 模型不得为了满足 NPC 对话块规则，把玩家发言改派给 NPC。\n- NPC 台词规则只适用于 `C*` 或明确为 NPC 的角色，不适用于 B1/user。\n- 如果玩家台词需要写入正文，默认使用普通段落：`<p>你低声道："我好饿。"</p>`。\n- 一旦原始输入已指定说话者 ID，输出时必须保留说话归属；可以润色语气，但不得更换说话人。\n- `data-character-id` 必须与说话人一致：B1 的话不能写 `data-character-id="C1"`，C1 的话不能写 `data-character-id="B1"`。\n\n### 强制生效规则\n- 本条启用后，正文可以保留普通段落；仅在转场、完整台词、关键名物或需要强调的瞬间使用语义钩子。\n- 不按字数硬性凑标签数量，避免格式挤压叙事和增加无效 Token。\n- 凡是 NPC 直接台词（中文引号中的 NPC 发言）都必须使用 `<blockquote class="mortal-prose-dialogue-block" data-speaker="某称呼" data-tone="calm"><p>"……"</p></blockquote>` 独立成块。\n- `mortal-prose-dialogue` 仅用于非完整台词的小型语义片段。\n- 玩家角色/第二人称"你"的动作、台词、心理不要专门加样式。\n- 玩家台词不得被转写为 NPC 台词。\n- 出现时间、地点、回忆、气氛换段等转场时，必须用 `<div class="mortal-prose-break" data-kind="time">...</div>`、`data-kind="place"` 或 `data-kind="breath"`，不要裸写装饰分隔行。\n- 重要地点、宗门、境界、功法、法器、预兆首次或关键出现时，至少选择 1-3 处使用 `mortal-prose-term`。\n- NPC 的心声、克制情绪、异常直觉、玉简式批注，用 `mortal-prose-thought` 或 `mortal-prose-aside`。\n- 每轮回复只允许一个 `<content>...</content>` 正文外壳。\n- `<cultivation_card>` 是独立运行时组件；若判定本轮适用必须按该规则原样输出。\n- 角色释放功法/斗技/神通时，关键技能名用 `<span class="mortal-prose-term" data-kind="spell">斗技名</span>` 或 `data-kind="skill"`。\n- 技能发动、禁制响应、斗气共振、判定成功等瞬间，可少量使用 `<div class="mortal-prose-focus" data-kind="spell">斗技名</div>` 或 `data-kind="omen"`（每轮最多 0-2 次）。\n- 古篆、碑文、玉简口诀等可读线索，优先使用 `<section class="mortal-prose-block" data-kind="jade"><p>……</p></section>`。\n- 获得、确认、鉴定关键物品/功法/线索时，可输出札记：`<aside class="mortal-prose-aside" data-kind="scroll"><p><span class="mortal-prose-term" data-kind="item">物品名</span>：关键信息。</p></aside>`（每轮最多 1-2 个）。\n\n### 绝对禁止\n- 禁止输出任何 inline style，例如 `style="color:red"`。\n- 禁止输出 `<style>`、`<script>`、事件属性、复杂表格、SVG、canvas。\n- 禁止写颜色、背景、阴影、边框、字号等 CSS。\n- 禁止为了装饰而包裹 user 的行动、对话、心理。\n- 禁止把 B1/user 的发言转移给 C1、C2、C13 或任何 NPC。\n- 禁止为满足 NPC 台词格式而伪造 NPC 发言。\n- NPC 人名本身不要加样式；称呼、身份、地点、法器、功法、境界可以按规则使用语义标签。\n- 不要改写、替换或包裹状态栏、推进选项、战斗标签、双修触发标签、修炼结算占位符。\n\n### 可用语义 HTML\n1. 普通正文：`<p>正文</p>`\n2. NPC 对话块：`<blockquote class="mortal-prose-dialogue-block" data-speaker="称呼" data-tone="calm"><p>"台词"</p></blockquote>`\n3. 玩家台词默认：`<p>你低声道："台词"</p>`\n4. 内联心声：`<span class="mortal-prose-thought" data-tone="observe">（……）</span>`\n5. 关键名物：`<span class="mortal-prose-term" data-kind="item">名物</span>` — data-kind: item/place/spell/skill/realm/omen/sect\n6. 技能名：`<span class="mortal-prose-term" data-kind="spell">斗技名</span>`\n7. 焦点停顿：`<div class="mortal-prose-focus" data-kind="omen">……</div>`（每轮 0-2 次）\n8. 场景块：`<section class="mortal-prose-block" data-kind="scene/jade/bamboo"><p>……</p></section>`\n9. 卷轴批注：`<aside class="mortal-prose-aside" data-kind="scroll/seal"><p>……</p></aside>`\n10. 转场：`<div class="mortal-prose-break" data-kind="time/place/breath">……</div>`\n\n### data-tone 建议\ncalm/warm/wary/austere/mist/omen/spirit/injury\n\n### 输出示例\n<content>\n<section class="mortal-prose-block" data-kind="scene"><p>雾气贴着山路缓缓流动，远处竹叶上的水珠被晨光压成一线淡金。</p></section>\n<p>你沿着石阶往上，指尖掠过一截湿冷的青苔，忽然察觉袖中那枚 <span class="mortal-prose-term" data-kind="item">残玉符</span> 微微一热。老药农抬手一引，<span class="mortal-prose-term" data-kind="spell">青木回春诀</span> 的灵光在指间一闪而过。</p>\n<section class="mortal-prose-block" data-kind="jade"><p>石壁上浮出一行古篆：水不惊蝉，蝉自渡渊。</p></section>\n<aside class="mortal-prose-aside" data-kind="scroll"><p><span class="mortal-prose-term" data-kind="item">残玉符</span>：符中残留一缕木属性斗气余韵，似可引开山雾。</p></aside>\n<div class="mortal-prose-focus" data-kind="omen">禁制认出了这枚残符</div>\n<blockquote class="mortal-prose-dialogue-block" data-speaker="老药农" data-tone="wary"><p>"这条路不好走，若真要进山，先把风向看清。"</p></blockquote>\n<aside class="mortal-prose-thought" data-tone="observe"><p>这股灵气来得太细，似有人在远处拨动了一根弦。</p></aside>\n<div class="mortal-prose-break" data-kind="place">竹林深处</div>\n</content>\n\n### 输出前自检\n- 历史正文若呈纯文本只代表为节省 token 已剥离 HTML；本轮仍必须重新生成 `<content>` 与 `mortal-prose-*` 语义标签。\n- 只在转场、完整台词、关键名物或需要强调的瞬间使用语义钩子，不为凑数量增加标签。\n- 若出现 NPC 完整直接台词，每一句都必须使用 `mortal-prose-dialogue-block`。\n- 若出现 B1/user/玩家台词，必须核对其仍归属于玩家/"你"，不得写成任何 `C*` 或 NPC 发言。\n\n### 对话头像语义扩展\n- `mortal-prose-dialogue-block` 可额外写入 `data-character-id="角色ID"`，用于前端匹配当前存档角色头像。\n- 只有能明确确认台词说话者对应存档角色时才写 `data-character-id`；不确定时只保留 `data-speaker`，禁止编造 ID。\n- `data-speaker` 继续写读者可见称呼或身份，`data-character-id` 只写内部角色 ID。\n- `data-character-id` 必须与说话人一致，B1 的话不能写 `data-character-id="C1"`，C1 的话不能写 `data-character-id="B1"`。\n- 玩家 B1 的台词默认不使用 NPC 对话块；如确需头像渲染，必须使用 `data-character-id="B1"` 且 `data-speaker="你"`。\n- 有明确角色 ID 的 NPC 台词推荐模板：`<blockquote class="mortal-prose-dialogue-block" data-character-id="C1" data-speaker="老药农" data-tone="wary"><p>"这条路不好走，若真要进山，先把风向看清。"</p></blockquote>`。'
  },
  settlement: {
    name: '修为成长记录',
    desc: '记录修炼、炼化、突破与跌境造成的修为变化',
    alwaysOn: false,
    content: '【Mortal 修为成长记录】\n以下规则由 Mortal 运行时注入，只约束主聊天正文里的修炼/炼化/突破可见结算卡。它高于正文预设中关于修炼结算块位置与旧 HTML 模板的描述。\n\n双修接管例外：若本轮触发手动双修面板并输出 <dual_cultivation ...></dual_cultivation>，主聊天不得输出 <cultivation_card>；双修过程与修为结算由双修面板接管。\n适用条件：仅当本轮真实发生 <user>/B1 的斗气境界、星级、修炼进展、资源炼化、突破或跌境变化时输出结算卡；百分比只能作为界面显示估计，不能替代斗破世界观中的境界与瓶颈判定；无修为变化时不要输出结算卡。\n强制目标限制：修为卡只允许用于 <user>/B1 的修为进度、突破或跌境结算。其他所有角色（NPC、手下、同伴、魔兽、临时角色等）的修为变化一律不得生成 <cultivation_card>，只能写入正文描述、状态栏或 <state> 指令。\n摆放位置：<ui_sys> 仍必须是最终可见输出第一段。结算卡不再固定放在正文开头；应在 <content> 内输出 <cultivation_card>...</cultivation_card> 占位符，贴近实际修炼/炼化/突破发生的位置，通常置于触发段落之后、结果承接段落之前。若本轮开场时修炼结算已经完成，后文只是承接结果，才可放在 <ui_sys> 之后、<content> 之前。\n叙事承接：占位符只写关键字段和一句短批注；详细体感、斗气威压变化、环境反馈必须在相邻正文段落里自然承接，不要塞进 note。\n关键字段语义：同境界进展可使用 realm + old/new；只要本轮发生小境界变化、连续突破或跌境，必须使用 fromRealm/old + toRealm/new。fromRealm/old 是结算前状态，toRealm/new 是本卡结算完成后 B1 应写入存档的最终境界与最终进度。\n境界字段约束：斗者至斗王阶段使用具体星级（斗者一星、斗师三星、大斗师五星、斗灵七星、斗王九星等）；不得使用初期/中期/后期或模糊表述。斗皇及以上可使用初期/中期/后期/巅峰（斗皇初期、斗宗中期、斗尊后期、斗圣巅峰等）。\n\n状态变化记录：结算卡只负责显示，实际写回必须由运行时验证。每次变化应尽量关联 changeType、before、after、cause、evidence、sourceMessageId、reversible 和 writeBackTarget；没有正文证据时不得授予境界、功法、斗技、异火或血脉能力。\n\n输出限制：不要输出结算卡 HTML，不要写 Markdown 代码块，不要输出 mortal-cultivation-* class。只输出单行 JSON 占位符；前端会解析字段并自动渲染固定 HTML 卡片。\n\n同境界修炼/炼化/双修进展固定格式：\n<cultivation_card>{"type":"progress","time":"{耗时}","efficiency":"{效率}","realm":"{当前境界}","old":{旧进度},"new":{新进度},"gain":{提升},"bottleneck":{距瓶颈},"note":"{短批注}"}</cultivation_card>\n\n跨境界/连续突破/跌境进展固定格式：\n<cultivation_card>{"type":"progress","time":"{耗时}","efficiency":"{效率}","fromRealm":"{结算前境界}","old":{结算前进度},"toRealm":"{结算后最终境界}","new":{结算后最终进度},"gain":{提升},"bottleneck":{距最终境界瓶颈},"note":"{短批注}"}</cultivation_card>\n\n突破判定固定格式：\n<cultivation_card>{"type":"breakthrough","from":"{原境界}","to":"{目标境界}","foundation":{积淀},"heartDemon":"{心魔}","material":"{辅材}","result":"{结果}","note":"{短批注}"}</cultivation_card>'
  },
  battleTrigger: {
    name: '战斗进入判定',
    desc: '检测到战斗意图时自动切换为回合制战斗模式',
    alwaysOn: false,
    content: '【Mortal 战斗进入判定】\n以下规则由 Mortal 运行时注入，仅在战斗模式开启时约束主聊天如何触发手动战斗。它高于正文预设中关于战斗触发、战斗结尾、<battle> 标签或战斗推演的旧描述；若内置主聊天预设含有自己的战斗判定，也必须按本规则的三锁口径执行。\n\n# [战斗模式触发]\n**核心原则：战斗进入手动推演；你只负责判断是否触发并输出 <battle></battle> 标签。严禁输出任何战斗结果或伤害结算。**\n\n## 触发条件：三锁同时成立，但锁的判定按"卷入战斗"而非"已经打完前一招"理解\n\n**锁一 · 玩家卷入锁**\n<user> 已被卷入战斗冲突：主动攻击/封印/镇压/偷袭/搜魂/追杀/切磋/对战练习；救援、解围、支援正在战斗的角色；拦截、阻挡、阻止正在攻击的敌人；冲入或实际介入已有战斗场景；明确约战、示意对方出手、要求对练。若 NPC 已经攻击、追杀、拦截或强行逼战 <user>，也视为 <user> 已被卷入，不要求 <user> 先出手。\n以下情况不成立：只是远处观望、单纯威慑或口头挑衅、询问、谈判、撤退、隐藏等待、尚在决策，且没有攻击临近、救援/拦截/介入动作，也没有明确约战或逼战。\n\n**锁二 · 冲突临界锁**\n场景已经到达战斗临界：NPC 攻击 <user>；NPC 迎击、反击、格挡并进入交锋；已有战斗正在发生且 <user> 的救援/解围/拦截会直接撞上敌方攻击；NPC 接受约战/切磋/对练并进入出手前摇；或 <user> 的行动必然/极大概率导致 NPC 立刻以战斗方式回应。这里不要求双方已经完成一次伤害交换，只要下一拍应进入手动战斗推演即可。\n以下情况不成立：双方只是对峙、口头威胁、蓄势未发、观察、退让、撤退、谈判、等待，且用户没有主动把局面推进到战斗、救援、拦截、约战或逼战。\n\n**锁三 · 具名敌方锁**\n战斗面板只接管与具名敌方的交锋：必须能在当前人物、魔兽或妖兽名单中识别出至少一个有效敌方角色 ID。环境、禁制、伤势、毒素、心魔、天劫、阵法、刑具、柱子、封印、突破、破禁、修炼或生存压力本身都不是可进入手动战斗的敌方。\n以下情况不成立：<user> 只是在与环境/禁制/伤势/封印/心魔/天劫/阵法/柱子/刑具搏斗，或只是进行突破、破禁、疗伤、挣脱束缚、承受反噬、生存挣扎，且没有可识别的具名 NPC、敌对魔兽或妖兽正在作为敌方交战。\n\n仅当锁一、锁二与锁三同时成立，且冲突涉及 <user>，才输出 <battle></battle>。NPC之间的战斗不触发；没有有效具名敌方时不得触发。\n\n## 互斥规则\n- 若三锁未同时成立，继续正常叙事并输出 <branches>，不得提前进入战斗模式。\n\n## 输出位置法则\n- <battle></battle> 必须是正文最后内容。\n- 标签前只写战前临界描写：双方气势、身体蓄势、法力将发未发、环境氛围收紧，或一方攻击彻底触碰另一方前的临界瞬间。\n- 标签后严禁追加任何内容：无叙事、无总结、无选项、无提示。\n- 禁止输出任何战斗过程、招式结果、伤害结算或胜负。\n\n正文结构：\n[剧情正文]\n[战前临界描写：对峙 / 蓄势 / 环境收紧 / 攻击触碰前一瞬]\n\n<battle></battle>\n\n## 判定模板（只在原生 reasoning 中执行，不输出）\n- 锁一：<user> 是否已经被卷入战斗冲突？证据是什么？\n- 锁二：场景是否已经到达战斗临界，或 <user> 的行动是否必然/极大概率引发 NPC 立刻战斗回应？证据是什么？\n- 锁三：当前是否存在至少一个有效具名敌方角色/魔兽/妖兽 ID？若只是环境、禁制、伤势、心魔、柱子、阵法、突破或破禁，必须判定为否。\n- 结论：三锁是否同时成立？若成立，正文以 <battle></battle> 结束；若不成立，正常输出正文与 <branches>。'
  },
  autoBattle: {
    name: '战斗自动推演',
    desc: '在本地战斗未接管时，以叙事方式推演战斗结果',
    alwaysOn: false,
    content: '【Mortal 战斗自动推演】\n以下规则由 Mortal 运行时注入，仅在战斗模式关闭时约束主聊天直接完成自动战斗推演。它高于正文预设中关于战斗触发、自动战斗或战斗卡片的旧描述。\n\n# [战斗推演]\n**核心原则：本地战斗引擎优先；本规则只在本地战斗未接管时作为叙事回退。战斗结果必须服从已确认的境界、斗气、功法、斗技、异火、灵魂力、伤势、环境与敌我情报，不得为<user>凭空制造优势。**\n\n本地战斗已接管时，禁止模型自行推演回合、伤害、胜负或重复扣除资源；只续写遭遇前后和已确认的战报。回退模式也不得补造不存在的技能、装备、异火或数值。\n\n战斗模式触发逻辑：\n- NPC攻击, <user>主动战斗(攻击/封印/镇压/偷袭/搜魂/追杀/躲避)\n**最高优先级，必须在生成任何剧情前完成**\n\n重要规则：\n- 禁止锁血、禁止机械降神、禁止主角光环（虚高伤害/虚低承伤）\n- life_anchor_gt_0 = ["重伤", "力竭", "逃遁", "投降"]\n- life_anchor_le_0 = ["死亡", "陨落", "肉身崩毁", "灵魂逃逸"]\n- 当HP≤0时，严禁描写任何形式的存活、反击或同归于尽。\n- 严禁<user>和NPC使用不存在的斗技、功法、异火或物品。\n- 没有人会站着等待<user>技能，即使是再羸弱的对手也会使用防御或闪避斗技来弱化<user>的攻击效果\n- 除非出现大境界压制、受击方重伤、属性克制，否则不许编撰暴击，即使出现暴击也应视情况在1-2之间选取暴击系数，不能擅自夸大伤害\n\n可视化法则\n- 正文必须输出卡片\n- 卡片必须严格在正文战斗位置\n- 必须严格使用 UI_Output_Template 定义的 <xxx> 标签，严禁使用 div/span 或 markdown 代码块包裹。\n\n【固定模板】\n\n<!-- 战斗推演:\n\nStep1_数据罗列: \n- 强制读取并加载 <store> 中 B1(<user>) 及在场 NPC 的`属性`数据，罗列参战角色数据，只罗列，不计算\nCharacter_Block:\n  - Role [Name_1] : \n      · 境界: \n      · status : [HP: ??/??, 斗气: ??/??, 斗气攻/斗气防: ??/??, 属性攻/属性防: ??/??, 物穿/法穿: ??/??, 身法: ??, 灵魂力: ??]\n      · 天赋血脉: [血脉/天赋名称及效果]\n      · 功法: [功法名称/效果]\n      · 技能: [技能名称/效果]\n      · Equipment: [武器名称/数值/特殊效果]、[护甲名称/数值/特殊效果]、[法宝名称/数值/特殊效果]\n      · Buffs: [丹药/阵法/状态加成]\n\n  - Role [Name_2]:\n...\n\nStep2 战斗回合:\n- 根据数据进行战斗推演\n- 技能倍率严格依据<万物品阶数值参考表>\n- 伤害计算公式：\nDamage = [(Atk_Base + Atk_Bonus) × 技能倍率] − [(Def_Target + Def_Bonus − Penetration) × 防御技能倍率]\n\nR1: \n{攻击方} 祭出{使用的神通/法宝/符箓}\n  - Math: [执行伤害计算公式]\n  - Status_Update: [扣除消耗] -> [更新受击方剩余HP] \nR2: \n{反击方} 祭出{使用的神通/法宝/符箓}\n  - Math: [执行伤害计算公式]\n  - Status_Update: [扣除消耗] -> [更新受击方剩余HP] \nR3: \n...\n\n-->\n\nUI_Output_Template:\n- 上述推演结束后，必须在正文战斗位置插入以下输出模板 (直接复制使用)\n\n      <card><head><atk>⚔️ {攻击方}</atk><vs>vs</vs><def>{防御方}</def><tog>展开推演</tog></head><main><pan><pa><pha>{攻击方名称}<rem>[{攻击方境界}]</rem></pha><sta><hpr><hp_l>💗 HP</hp_l><hp_v>{A血}/{A血限}</hp_v></hpr><mpr><mp_l>💧 斗气</mp_l><mp_v>{A蓝}/{A蓝限}</mp_v></mpr><statl>⚔️ 攻:{A斗气攻}/{A属性攻}</statl><statl>🛡️ 防:{A斗气防}/{A属性防}</statl><stats>👁️{A灵魂力} 🦵{A身法}</stats><itm>🗡️ {A武器}</itm><itm>🏺 {A宝物}</itm><itm>📖 {A功法}</itm><buf>✨Buff:[{A_Buff列表}]</buf></sta></pa><pb><phb><rem>[{防御方境界}]</rem>{防御方名称}</phb><sta><hpr><hp_v>{B血}/{B血限}</hp_v><hp_l>HP 💗</hp_l></hpr><mpr><mp_v>{B蓝}/{B蓝限}</mp_v><mp_l>斗气 💧</mp_l></mpr><statr>攻:{B斗气攻}/{B属性攻} ⚔️</statr><statr>防:{B斗气防}/{B属性防} 🛡️</statr><stats>{B身法}🦵 {B灵魂感知}👁️</stats><itm>{B武器} 🗡️</itm><itm>{B法宝} 🏺</itm><itm>{B功法} 📖</itm><buf>Buff:[{B_Buff列表}]✨</buf></sta></pb></pan><log><lm><gold>[R1]</gold>{攻击方} 祭出<ask>「{使用的神通/法宝技能}」</ask><cst>(耗气:{技能耗气})</cst></lm><lc>🧮 算式:((攻{A斗气攻}+加成)×倍率)-(防-穿)</lc><ld>💥<b>命中! -{最终伤害}</b><hprm>(敌余HP:{B当前}/{B最大})</hprm></ld></log><res><winfo><win>🏆 胜者:{胜利方}</win><rnd>(共{X}回合)</rnd></winfo><mvp>🔑 MVP:[{MVP装备/功法/Buff}]</mvp></res></main></card>'
  }
};

function getProtocolState(key) {
  if (!GameState.settings.protocols) GameState.settings.protocols = {};
  if (!GameState.settings.protocols[key]) {
    var def = PROTOCOL_DEFAULTS[key];
    GameState.settings.protocols[key] = {
      enabled: def.alwaysOn ? true : true,
      custom: false,
      content: def.content
    };
  }
  var existing = GameState.settings.protocols[key];
  if (existing && !existing.custom && /正文开头状态栏协议|灵动正文语义渲染协议|修为结算卡协议|自动战斗推演协议/.test(existing.content || '')) {
    existing.content = PROTOCOL_DEFAULTS[key].content;
  }
  return GameState.settings.protocols[key];
}

function buildProtocolCards() {
  var html = '';
  Object.keys(PROTOCOL_DEFAULTS).forEach(function(key) {
    if(key==='battleTrigger')return;
    var def = PROTOCOL_DEFAULTS[key];
    var state = getProtocolState(key);
    var enabled = state.enabled;
    var custom = state.custom;
    html += '<div class="settings-card' + (!def.alwaysOn && !enabled ? '' : ' active-card') + '" style="margin-bottom:10px;">' +
      // Header row
      '<div class="protocol-head">' +
        '<div class="protocol-title">' +
          '<span class="protocol-name">' + def.name + '</span>' +
          '<span class="protocol-desc">' + def.desc + '</span>' +
        '</div>' +
        '<div class="protocol-switches">' +
          // Enable toggle (hidden for always-on)
          (def.alwaysOn ? '<span style="font-size:12px;color:var(--accent-green);white-space:nowrap;">始终启用</span>' :
            '<div style="display:flex;align-items:center;gap:6px;cursor:pointer;" onclick="var cb=this.querySelector(\'input[type=checkbox]\');cb.checked=!cb.checked;toggleProtocolEnabled(\'' + key + '\',cb.checked)">' +
              '<span style="font-size:12px;color:' + (enabled ? 'var(--accent-green)' : 'var(--text-muted)') + ';">' + (enabled ? '已启用' : '已禁用') + '</span>' +
              '<label class="toggle-switch" onclick="event.stopPropagation()">' +
                '<input type="checkbox" ' + (enabled ? 'checked' : '') + ' onchange="toggleProtocolEnabled(\'' + key + '\',this.checked)">' +
                '<span class="toggle-slider"></span>' +
              '</label>' +
            '</div>') +
          // Custom toggle (always present)
          '<div style="display:flex;align-items:center;gap:6px;cursor:pointer;" onclick="var cb=this.querySelector(\'input[type=checkbox]\');cb.checked=!cb.checked;toggleProtocolCustom(\'' + key + '\',cb.checked)">' +
            '<span style="font-size:12px;color:' + (custom ? 'var(--accent-blue)' : 'var(--text-muted)') + ';">自定义</span>' +
            '<label class="toggle-switch" onclick="event.stopPropagation()">' +
              '<input type="checkbox" ' + (custom ? 'checked' : '') + ' onchange="toggleProtocolCustom(\'' + key + '\',this.checked)">' +
              '<span class="toggle-slider"></span>' +
            '</label>' +
          '</div>' +
        '</div>' +
      '</div>' +
      // Content area
      '<textarea id="protocol-content-' + key + '" class="settings-form-input settings-textarea" ' +
        'style="min-height:' + (def.alwaysOn ? '70' : '50') + 'px;font-size:13px;line-height:1.6;"' +
        (custom ? '' : ' readonly') + ' oninput="saveProtocolContent(\'' + key + '\',this.value)">' + state.content + '</textarea>' +
      '<div style="display:flex;gap:8px;margin-top:8px;">' +
        '<button class="save-action-btn" onclick="resetProtocolContent(\'' + key + '\')" style="font-size:10px;">↺ 恢复默认</button>' +
        '<button class="save-action-btn primary" onclick="saveProtocolContentManual(\'' + key + '\')" style="font-size:10px;">✓ 保存自定义</button>' +
      '</div>' +
    '</div>';
  });
  return html;
}

function toggleProtocolEnabled(key, checked) {
  var state = getProtocolState(key);
  state.enabled = checked;
  saveToLocalStorage();
  renderSettingsTab('core');
}

function toggleProtocolCustom(key, checked) {
  var state = getProtocolState(key);
  state.custom = checked;
  if (!checked) {
    state.content = PROTOCOL_DEFAULTS[key].content;
  }
  saveToLocalStorage();
  renderSettingsTab('core');
}

function saveProtocolContent(key, value) {
  var state = getProtocolState(key);
  state.content = value;
  saveToLocalStorage();
}

function resetProtocolContent(key) {
  var state = getProtocolState(key);
  state.content = PROTOCOL_DEFAULTS[key].content;
  state.custom = true;
  saveToLocalStorage();
  renderSettingsTab('core');
  showToast('「' + PROTOCOL_DEFAULTS[key].name + '」已恢复默认内容', 'success');
}

function saveProtocolContentManual(key) {
  var ta = document.getElementById('protocol-content-' + key);
  if (!ta) return;
  var state = getProtocolState(key);
  state.content = ta.value;
  state.custom = true;
  saveToLocalStorage();
  showToast('「' + PROTOCOL_DEFAULTS[key].name + '」自定义已保存', 'success');
}

function resolveProtocolVariables(text) {
  return text
    .replace(/\$\{current_time\}/g, getCurrentTimeString())
    .replace(/\$\{current_location\}/g, WorldState.location + ' · ' + WorldState.specificSpot)
    .replace(/\$\{season\}/g, getSeason())
    .replace(/\$\{weather\}/g, WorldState.weather)
    .replace(/\$\{space_layer\}/g, WorldState.spaceLayer || '地表 · 斗气大陆')
    .replace(/\$\{timeline\}/g, WorldState.timeline || '当前独立时间线')
    .replace(/\$\{time_format_rule\}/g, getTimeFormatRule())
    .replace(/\$\{time_format_example\}/g, getTimeFormatExample());
}

function buildProtocolSystemPrompt() {
  var parts = [];
  Object.keys(PROTOCOL_DEFAULTS).forEach(function(key) {
    if(key==='battleTrigger'||key==='autoBattle'&&typeof BattleCore!=='undefined'&&BattleCore.settings(GameState.settings.battle).enabled)return;
    var state = getProtocolState(key);
    if (state.enabled && state.content) {
      parts.push(resolveProtocolVariables(state.content));
    }
  });
  return parts.join('\n\n');
}

function renderSettingsCore(body) {
  body.innerHTML='<div class="core-settings-grid"><section><div class="settings-section-title">外观主题</div><div class="settings-card" style="margin-bottom:16px;"><p class="wiring-help" style="margin-top:0;">阅读区配色；标题页与侧栏保持固定的玄墨仪式色。</p><div class="theme-choice" role="radiogroup" aria-label="阅读区主题"><button type="button" data-theme-choice="auto" onclick="setThemeChoice(this.dataset.themeChoice)">跟随系统</button><button type="button" data-theme-choice="light" onclick="setThemeChoice(this.dataset.themeChoice)">暖纸白</button><button type="button" data-theme-choice="night" onclick="setThemeChoice(this.dataset.themeChoice)">玄墨夜</button></div></div><div class="settings-section-title" id="connection-heading" tabindex="-1">连接与备份</div><p class="wiring-help">按步骤配置，填写后自动保存；模型查询只验证列表接口，不消耗聊天额度。</p><div id="api-cards-container"></div><div class="api-actions"><button class="settings-action-btn" onclick="addNewApi()">添加接口</button><button class="text-btn" onclick="forceSaveAllSettings()">保存全部配置</button></div><div id="discord-settings-container"></div></section><section><div class="settings-section-title">正文规则</div>'+buildProtocolCards()+'</section></div>';
  renderApiCards();renderSettingsDiscord(document.getElementById('discord-settings-container'));
  syncThemeChoice();
  if(typeof ProgressionRuntime!=='undefined')ProgressionRuntime.mountSettings(body);
}
function setThemeChoice(mode){ if(typeof Theme!=='undefined')Theme.set(mode); syncThemeChoice(); }
function syncThemeChoice(){ if(typeof Theme==='undefined')return; var cur=Theme.current(); document.querySelectorAll('[data-theme-choice]').forEach(function(b){ b.setAttribute('aria-pressed',String(b.dataset.themeChoice===cur)); }); }

function renderSettingsApi(body) {
  body.innerHTML =
    '<div class="settings-section-title">API 配置</div>' +
    '<div class="settings-card-grid" id="api-cards-container" style="margin-bottom:12px;"></div>' +
    '<div style="display:flex;gap:8px;">' +
      '<button class="settings-action-btn" onclick="addNewApi()" style="flex:1;">＋ 添加 API 接口</button>' +
      '<button class="settings-action-btn primary" onclick="forceSaveAllSettings()" style="flex:1;background:rgba(136,204,136,0.12);border-color:var(--accent-green);color:var(--accent-green);">💾 强制保存配置</button>' +
    '</div>';
  setTimeout(function() { renderApiCards(); }, 50);
}

function forceSaveAllSettings() {
  // Force-save GameState settings to localStorage
  if (!saveToLocalStorage()) { showToast('配置未保存：浏览器拒绝写入本地存储', 'error'); return; }
  // Also persist tavern settings to IndexedDB if available
  if (db && tavernState && tavernState.tavernSettings) {
    try {
      db.tavernSettings.put(tavernState.tavernSettings).then(function() {
        showToast('✅ 配置已强制保存（localStorage + IndexedDB 双写）', 'success');
      }).catch(function() {
        showToast('✅ 配置已保存到本地', 'success');
      });
    } catch(e) {
      showToast('✅ 配置已保存到本地', 'success');
    }
  } else {
    showToast('✅ 配置已保存到本地', 'success');
  }
}

function renderSettingsRules(body) {
  body.innerHTML =
    '<div class="settings-section-title">正文规则</div>' +
    '<div class="settings-card" style="display:flex;align-items:center;gap:16px;margin-bottom:14px;">' +
      '<span style="font-size:13px;color:var(--text-body);font-family:var(--font-serif);letter-spacing:1px;">启用自定义规则</span>' +
      '<label class="toggle-switch">' +
        '<input type="checkbox" id="toggle-custom-rules" ' + (GameState.settings.useCustomRules ? 'checked' : '') + ' onchange="toggleCustomRules(this.checked)">' +
        '<span class="toggle-slider"></span>' +
      '</label>' +
      '<span style="font-size:10px;color:var(--text-muted);">关闭时使用当前版本内置默认</span>' +
    '</div>' +
    '<textarea id="system-rules-input" class="settings-form-input settings-textarea" placeholder="输入正文规则..." ' +
      'style="min-height:160px;"' +
      (GameState.settings.useCustomRules ? '' : ' disabled') + ' oninput="GameState.settings.systemRules=this.value;saveToLocalStorage()">' + (GameState.settings.systemRules || '') + '</textarea>';
}


function renderSettingsLorebook(body) {
  LoreCatalogUI.library(body);
}

function renderSettingsPresets(body) {
  return PresetUI.list(body);
}

// === Preset Prompt Editor ===
async function activatePresetOnly(id) {
  try { await applyActivePreset(id); renderSettingsTab('presets'); showToast('已切换活跃预设','success'); }
  catch(e) { showToast('预设切换失败：' + e.message,'error'); }
}

async function applyActivePreset(id) {
  if (!tavernState.presets.some(function(p) { return p.id === id; })) throw new Error('预设不存在');
  stopTavernStream();
  var settings = Object.assign({},tavernState.tavernSettings,{activePresetId:id});
  var chat = getActiveChat(), next = chat ? Object.assign({},chat,{presetId:id}) : null;
  await GameTransactions.write([db.chats,db.tavernSettings],async function() {
    if (next) await db.chats.put(next);
    var storedSettings = await db.tavernSettings.get(settings.id || 'main');
    await db.tavernSettings.put(Object.assign({},storedSettings || settings,{id:settings.id || 'main',activePresetId:id}));
  });
  tavernState.tavernSettings = settings;
  if (next) tavernState.chats = tavernState.chats.map(function(c) { return c.id === next.id ? next : c; });
  saveToLocalStorage();
}

function openPresetPromptEditor(presetId) {
  return PresetUI.open(presetId,'prompts');
}

function addPresetPrompt(presetId) {
  var preset = tavernState.presets.find(function(p) { return p.id === presetId; });
  if (!preset) return;
  if (!preset.prompts) preset.prompts = [];
  preset.prompts.push(createPresetPrompt());
  openPresetPromptEditor(presetId);
}

function deletePresetPrompt(presetId, idx) {
  var preset = tavernState.presets.find(function(p) { return p.id === presetId; });
  if (!preset || !preset.prompts) return;
  preset.prompts.splice(idx, 1);
  syncPresetPromptOrder(preset);
  openPresetPromptEditor(presetId);
}

function syncPresetPromptOrder(preset) {
  preset.prompt_order = [{character_id:100000,order:(preset.prompts || []).map(function(pr) { return {identifier:pr.identifier,enabled:pr.enabled !== false}; })}];
}

function movePresetPrompt(presetId, idx, dir) {
  var preset = tavernState.presets.find(function(p) { return p.id === presetId; });
  if (!preset || !preset.prompts) return;
  var newIdx = idx + dir;
  if (newIdx < 0 || newIdx >= preset.prompts.length) return;
  var tmp = preset.prompts[idx];
  preset.prompts[idx] = preset.prompts[newIdx];
  preset.prompts[newIdx] = tmp;
  syncPresetPromptOrder(preset);
  openPresetPromptEditor(presetId);
}

function togglePresetPrompt(presetId, idx, checked) {
  var preset = tavernState.presets.find(function(p) { return p.id === presetId; });
  if (!preset || !preset.prompts) return;
  preset.prompts[idx].enabled = checked;
  syncPresetPromptOrder(preset);
}

function editPresetPrompt(presetId, idx) {
  var preset = tavernState.presets.find(function(p) { return p.id === presetId; });
  if (!preset || !preset.prompts) return;
  var pr = preset.prompts[idx];
  var html = '<h3 style="margin-bottom:12px;">编辑提示词：' + escapeHtml(pr.name || '未命名') + '</h3>' +
    '<div class="form-group"><label class="form-label">名称</label><input type="text" id="pp-name" class="form-input" value="' + escapeHtml(pr.name || '') + '"></div>' +
    '<div style="display:flex;gap:12px;">' +
      '<div class="form-group" style="flex:1;"><label class="form-label">角色</label><select id="pp-role" class="form-input"><option value="system"' + (pr.role === 'system' ? ' selected' : '') + '>System</option><option value="user"' + (pr.role === 'user' ? ' selected' : '') + '>User</option></select></div>' +
      '<div class="form-group" style="flex:1;"><label class="form-label">注入位置</label><select id="pp-position" class="form-input"><option value="0"' + (pr.injection_position === 0 ? ' selected' : '') + '>按预设顺序</option><option value="1"' + (pr.injection_position === 1 ? ' selected' : '') + '>按聊天深度插入</option><option value="6"' + (pr.injection_position === 6 ? ' selected' : '') + '>D4（安全深度）</option></select></div>' +
    '</div>' +
    '<div class="form-group"><label class="form-label">注入深度</label><input type="number" id="pp-depth" class="form-input" value="' + (pr.injection_depth || 4) + '" min="0" max="9999"></div>' +
    '<div class="form-group"><label class="form-label">内容（支持 {{user}} {{char}} 等占位符）</label><textarea id="pp-content" class="form-input settings-textarea" rows="8">' + escapeHtml(pr.content || '') + '</textarea></div>' +
    '<div style="display:flex;gap:12px;margin-bottom:12px;">' +
      '<label style="font-size:11px;color:var(--text-body);display:flex;align-items:center;gap:4px;cursor:pointer;"><input type="checkbox" id="pp-sysprompt" ' + (pr.system_prompt ? 'checked' : '') + '> 系统提示词</label>' +
      '<label style="font-size:11px;color:var(--text-body);display:flex;align-items:center;gap:4px;cursor:pointer;"><input type="checkbox" id="pp-marker" ' + (pr.marker ? 'checked' : '') + '> 标记位</label>' +
      '<label style="font-size:11px;color:var(--text-body);display:flex;align-items:center;gap:4px;cursor:pointer;"><input type="checkbox" id="pp-forbid" ' + (pr.forbid_overrides ? 'checked' : '') + '> 禁止覆盖</label>' +
    '</div>' +
    '<div style="display:flex;gap:10px;justify-content:flex-end;">' +
      '<button class="text-btn" onclick="openPresetPromptEditor(' + TavernCore.handlerArg(presetId) + ')">返回</button>' +
      '<button class="summary-action-btn" onclick="savePresetPromptEdit(' + TavernCore.handlerArg(presetId) + ',' + idx + ')">保存</button>' +
    '</div>';
  showModal(html);
}

function savePresetPromptEdit(presetId, idx) {
  var preset = tavernState.presets.find(function(p) { return p.id === presetId; });
  if (!preset || !preset.prompts) return;
  var pr = preset.prompts[idx];
  pr.name = document.getElementById('pp-name').value;
  pr.role = document.getElementById('pp-role').value;
  pr.injection_position = parseInt(document.getElementById('pp-position').value) || 0;
  pr.injection_depth = Math.max(0, Number(document.getElementById('pp-depth').value) || 0);
  pr.content = document.getElementById('pp-content').value;
  pr.system_prompt = document.getElementById('pp-sysprompt').checked;
  pr.marker = document.getElementById('pp-marker').checked;
  pr.forbid_overrides = document.getElementById('pp-forbid').checked;
  syncPresetPromptOrder(preset);
  closeAllModals();
  openPresetPromptEditor(presetId);
}

function savePresetPrompts(presetId) {
  var preset = tavernState.presets.find(function(p) { return p.id === presetId; });
  if (!preset) return;
  db.presets.put(preset).then(function() {
    showToast('提示词已保存 ✓', 'success');
  }).catch(function(e) {
    showToast('保存失败：' + e.message, 'error');
  });
}

// === Import / Export ===
function exportActivePreset() {
  return PresetUI.exportActive();
}

function importPresetFromFile() {
  return PresetUI.importFile();
}

function renderSettingsDiscord(body) {
  return ApiSettings.backup(body);
}

function toggleCustomRules(enabled) {
  GameState.settings.useCustomRules = enabled;
  var ta = document.getElementById('system-rules-input');
  if (ta) ta.disabled = !enabled;
  if (!enabled) {
    GameState.settings.systemRules = '';
    if (ta) ta.value = '';
  }
  saveToLocalStorage();
}

function addApiForm() {
  var name = prompt('API 名称（如：OpenAI / Claude）：');
  if (!name) return;
  var url = prompt('API 地址：');
  if (!url) return;
  GameState.settings.apis = GameState.settings.apis || [];
  var api = { id: 'api-' + Date.now(), name: name, url: url };
  GameState.settings.apis.push(api);
  if (!GameState.settings.activeApi) GameState.settings.activeApi = api.id;
  showToast('API 接口已添加', 'success');
  renderSettingsTab('core');
}

function setActiveApi(id) {
  return ApiSettings.select(id);
}

function removeApi(id) {
  GameState.settings.apis = GameState.settings.apis.filter(function(a) { return a.id !== id; });
  if (GameState.settings.activeApi === id) {
    GameState.settings.activeApi = GameState.settings.apis.length > 0 ? GameState.settings.apis[0].id : null;
  }
  showToast('API 接口已删除', 'info');
  renderSettingsTab('core');
}

// ==============================
// NEW API CONFIGURATION SYSTEM
// ==============================

function renderApiCards() {
  return ApiSettings.render();
}

function addNewApi() {
  return ApiSettings.add();
}

function updateApiSetting(apiId, field, value) {
  return ApiSettings.change(apiId,field,value);
}

function toggleApiEnabled(apiId, checked) {
  return ApiSettings.change(apiId,'enabled',checked);
}

function toggleApiKeyVisibility(apiId) {
  var input = document.getElementById('api-key-' + apiId);
  if (!input) return;
  input.type = input.type === 'password' ? 'text' : 'password';
}

// 天机之源切换 — 自动预填端点与模型
function onApiBackendChange(apiId, backend) {
  var api = (GameState.settings.apis || []).find(function(a) { return a.id === apiId; });
  if (!api) return;
  if (backend === 'ollama') {
    if (!api.url || api.url.indexOf('api.openai.com') >= 0 || api.url.indexOf('localhost:5001') >= 0) api.url = 'http://localhost:11434/api/chat';
    if (!api.model || api.model === 'gpt-3.5-turbo' || api.model === 'gpt-4o-mini' || api.model === 'deepseek-chat') api.model = 'llama3';
  } else if (backend === 'kobold') {
    if (!api.url || api.url.indexOf('api.openai.com') >= 0 || api.url.indexOf('localhost:11434') >= 0) api.url = 'http://localhost:5001/api/v1/generate';
    if (!api.model || api.model === 'gpt-3.5-turbo' || api.model === 'gpt-4o-mini' || api.model === 'llama3') api.model = '';
  } else {
    if (!api.url || api.url.indexOf('localhost:11434') >= 0 || api.url.indexOf('localhost:5001') >= 0) api.url = 'https://api.openai.com/v1';
    if (!api.model || api.model === 'llama3') api.model = 'gpt-4o-mini';
  }
  api.backend = backend;
  saveToLocalStorage();
  renderApiCards();
}

function clearModelList(apiId) {
  var api = (GameState.settings.apis || []).find(function(a) { return a.id === apiId; });
  if (api) {
    api.models = [];
    saveToLocalStorage();
  }
  var select = document.getElementById('model-select-' + apiId);
  var input = document.getElementById('model-' + apiId);
  if (select) {
    select.innerHTML = '<option value="">选择模型...</option>';
    select.style.display = 'none';
  }
  if (input) { input.style.display = 'inline-block'; input.value = ''; }
}

function syncModels(apiId) {
  return ApiSettings.sync(apiId);
}

function deleteApiConfirmed(apiId) {
  return ApiSettings.remove(apiId);
}

// ==============================
// DISCORD OAUTH2 + CLOUD SYNC
// ==============================

function connectDiscord() {
  renderSettingsTab('discord');
}

function completeDiscordAuth() {
  showToast('请使用自己的 Webhook 备份地址，无需账号授权', 'info');
}

function updateDiscordStatus() {
  var dot = document.getElementById('discord-status-dot');
  var text = document.getElementById('discord-status-text');
  var syncBtns = document.getElementById('discord-sync-buttons');
  var connectBtn = document.getElementById('discord-connect-btn');
  var clientIdInput = document.getElementById('discord-client-id');
  if (clientIdInput && GameState.settings.discordClientId) {
    clientIdInput.value = GameState.settings.discordClientId;
  }
  if (GameState.settings.discordConnected) {
    if (dot) { dot.style.background = '#57F287'; dot.style.boxShadow = '0 0 6px #57F28788'; }
    if (text) text.textContent = '已连接 Discord';
    if (syncBtns) { syncBtns.style.display = 'flex'; }
    if (connectBtn) { connectBtn.textContent = '已连接 Discord'; connectBtn.style.borderColor = 'var(--ok)'; connectBtn.style.color = 'var(--ok)'; }
  } else {
    if (dot) { dot.style.background = '#666'; dot.style.boxShadow = 'none'; }
    if (text) text.textContent = '未连接';
    if (syncBtns) { syncBtns.style.display = 'none'; }
    if (connectBtn) { connectBtn.textContent = '连接 Discord'; connectBtn.style.borderColor = ''; connectBtn.style.color = ''; }
  }
}

function saveDiscordConfig() {
  var input = document.getElementById('discord-webhook-input');
  if (!input) return;
  var previous = TavernCore.clone(GameState.settings);
  try {
    var webhook = input.value.trim() ? validateWebhook(input.value.trim()) : '';
    if (webhook !== GameState.settings.discordWebhook) { GameState.settings.lastBackupIds = []; GameState.settings.lastBackupTime = null; }
    GameState.settings.discordWebhook = webhook;
    if (!saveToLocalStorage()) throw new Error('浏览器拒绝保存配置');
    showToast('备份地址已保存', 'success');
  } catch(e) { GameState.settings=previous;showToast(e.message,'error'); }
}

function getDiscordUserName() {
  return GameState.settings.discordUserName || 'player';
}

async function syncToCloud() {
  try {
    var webhook = validateWebhook(GameState.settings.discordWebhook);
    var save = buildGameSnapshot(), json = SaveManager.serialize(save);
    var form = new FormData();
    form.append('file',new Blob([json],{type:'application/json'}),'doupo-save.json');
    form.append('username','斗破苍穹·云同步');
    var oldId = (GameState.settings.lastBackupIds || [])[0];
    var response = await fetch(webhook + '?wait=true',{method:'POST',body:form});
    if (!response.ok) throw new Error('HTTP ' + response.status);
    var result = await response.json(); if (!result.id) throw new Error('云端未返回备份凭据');
    GameState.settings.lastBackupIds = [result.id]; GameState.settings.lastBackupTime = Date.now();
    if (typeof GameTabs !== 'undefined' && !GameTabs.canWrite()) return;
    var saved = saveToLocalStorage();
    try { localStorage.setItem('doupo_cloud_backup',json); } catch(e) { saved = false; }
    showToast(saved ? '完整进度已备份，API 密钥未上传' : '云端备份成功，但本地记录写入失败，请保存备份消息编号：' + result.id, saved ? 'success' : 'info');
    // Keep the old backup unless the new one and its recovery pointer are confirmed.
    if (saved && oldId) fetch(webhook + '/messages/' + encodeURIComponent(oldId),{method:'DELETE'}).catch(function() {});
  } catch(e) { showToast('备份失败：' + e.message,'error'); }
}

function validateWebhook(value) {
  var url; try { url = new URL(value); } catch(e) { throw new Error('请先填写你自己的 Discord Webhook 地址'); }
  if (url.protocol !== 'https:' || url.hostname !== 'discord.com' || !/^\/api(?:\/v\d+)?\/webhooks\/\d+\/[A-Za-z0-9_-]+\/?$/.test(url.pathname)) throw new Error('Webhook 地址格式无效');
  return url.origin + url.pathname.replace(/\/$/,'');
}

function restoreFromLocal() {
  var localJson = localStorage.getItem('doupo_cloud_backup');
  if (!localJson) { showToast('没有本地备份，请先备份存档', 'error'); return; }
  return applyRestoreData(localJson,{name:'本地备份'});
}

function restoreFromCloud() {
  var webhookUrl; try { webhookUrl = validateWebhook(GameState.settings.discordWebhook); } catch(e) { showToast(e.message,'error'); return; }
  var msgIds = GameState.settings.lastBackupIds;
  if (!webhookUrl || !msgIds || msgIds.length === 0) {
    showToast('没有云端备份记录，请先备份', 'error');
    return;
  }
  var guard;try{guard=SaveManager.captureRestoreGuard();}catch(e){showToast(e.message,'info');return;}
  showToast('正在从云端读取...', 'info');

  var apiUrl = webhookUrl + '/messages/' + encodeURIComponent(msgIds[0]);

  return fetch(apiUrl)
    .then(function(r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(function(msg) {
      SaveManager.assertRestoreGuard(guard);
      if (msg.attachments && msg.attachments.length > 0) {
        return fetch(msg.attachments[0].url);
      }
      throw new Error('没有找到附件');
    })
    .then(function(r) { if (!r.ok) throw new Error('下载失败'); return r.text(); })
    .then(function(json) {
      return applyRestoreData(json,{guard:guard,name:'云端备份'});
    })
    .catch(function(e) {
      showToast('云端读取失败：' + e.message, 'error');
    });
}

function doManualRestore() {
  var ta = document.getElementById('restore-json-input');
  if (!ta || !ta.value.trim()) { showToast('请粘贴备份内容', 'error'); return; }
  return applyRestoreData(ta.value.trim(),{name:'粘贴的备份'});
}

async function applyRestoreData(raw, options) {
  try {
    var data = SaveManager.parseBackup(raw);
    if (data.type !== 'doupo-save') throw new Error('无效的备份格式');
    return await SaveManager.restore(data,options);
  } catch(e) { showToast('恢复失败：' + e.message, 'error'); return false; }
}

function backupApiConfig() {
  if (typeof GameTabs !== 'undefined' && !GameTabs.canWrite()) return;
  try{var apiData={apis:GameState.settings.apis,activeApi:GameState.settings.activeApi,activeSecondaryApi:GameState.settings.activeSecondaryApi};localStorage.setItem('doupo_api_backup',JSON.stringify(apiData));showToast('API配置已备份到本浏览器','success');}catch(e){showToast('配置备份失败：浏览器拒绝写入','error');}
}

function restoreApiConfig() {
  try{var raw=localStorage.getItem('doupo_api_backup');if(!raw)throw Error('没有API配置备份');var data=TavernCore.parseJSON(raw);if(!Array.isArray(data.apis)||data.apis.some(function(a){return !a||typeof a.id!=='string'||typeof a.url!=='string';}))throw Error('API备份格式无效');var next=Object.assign({},GameState.settings,{apis:data.apis,activeApi:data.activeApi||null,activeSecondaryApi:data.activeSecondaryApi||null});if(!ApiSettings.commit(next))return;renderSettingsTab('core');showToast('API配置已恢复','success');}catch(e){showToast('恢复失败：'+e.message,'error');}
}

function syncApiToCloud() {
  showToast('API 密钥仅保存在当前浏览器，不会上传；请使用完整存档备份', 'info');
}

function closeAllModals() {
  if (typeof PresetUI !== 'undefined' && PresetUI.guardClose(null, closeAllModals)) return;
  Array.from(document.querySelectorAll('.modal-overlay:not([inert])')).reverse().forEach(function(m) {
    ModalFocus.leave(m);
    setTimeout(function() { if (m.parentNode) m.remove(); }, 250);
  });
}

// ==============================
// LOCALSTORAGE PERSISTENCE (dual-save: GameState.settings + tavernState.tavernSettings key fields)
// ==============================

function saveToLocalStorage() {
  // A legacy settings save would stamp the old player while a new one is in flight.
  return !GameTransactions.isDatabasePending() && GameStorage.saveRuntime();
}

function loadFromLocalStorage() {
  return GameStorage.loadRuntime();
}

function syncTavernSettingsFromLocal() {
  GameStorage.syncSettings();
}

// ==============================
// CHANGELOG + ABOUT
// ==============================

function openChangelog() {
  const entries = Array.isArray(TitleMenu.releases) ? TitleMenu.releases : [];
  const body = entries.map(row =>
    '<article><header><strong>'+escapeHtml(row.version)+'</strong><time>'+escapeHtml(row.date)+'</time></header>'+
    '<ul>'+row.changes.map(change=>'<li>'+escapeHtml(change)+'</li>').join('')+'</ul>'+
    '<p><b>存档兼容</b>　'+escapeHtml(row.saves)+'</p></article>'
  ).join('');
  showModal('<h3>更新日志</h3><div class="title-info-content">'+
    (body ? '<p>以下为本卷的开发记录，线上版本以实际部署为准。</p>'+body :
      '<p>本卷暂无可显示的更新记录。可在「关于此卷」查看游玩和备份方法。</p>')+'</div>');
}
function openAbout() {
  showModal('<h3>关于此卷</h3><div class="title-info-content">'+
    '<p>写下名字，选择出身、天赋与行囊，从斗气大陆的一处城镇启程。</p>'+
    '<article><strong>离线体验</strong><p>无需连接模型即可创建角色、阅读本地开场、查看人物与物品。推演新剧情、续写和重演需要连接模型。</p></article>'+
    '<article><strong>连接模型</strong><p>打开「偏好设置 → 核心 → 连接与备份」，添加并启用接口，按服务要求填写地址、密钥和模型。回到对话后，确认草稿再点「推演」。</p></article>'+
    '<article><strong>保存与迁移</strong><p>进度保存在当前浏览器的本地存储和 IndexedDB 中。返回首页会保存进度，点「存档」可另留一份手动快照。</p>'+
    '<p>清理网站数据或更换设备前，请在「连接与备份 → 存档与备份」导出当前进度。存档不含接口密钥。</p></article></div>');
}

// ==============================
// TOAST NOTIFICATIONS
// ==============================

// A repeated message refreshes its toast instead of stacking a copy; at most three stay on screen.
var TOAST_LIMIT = 3, TOAST_MS = { info: 3000, success: 3000, warning: 4500, error: 5500 };
function showToast(msg, type) {
  type = TOAST_MS[type] ? type : 'info';
  var container = document.getElementById('notifications-container');
  if (!container) return;
  var text = String(msg == null ? '' : msg), key = type + '\u0000' + text;
  var toast = Array.prototype.find.call(container.querySelectorAll('.toast'), function(t) { return t.__toastKey === key && !t.classList.contains('leaving'); });
  if (toast) {
    var repeat = (toast.__toastRepeat || 1) + 1, count = toast.querySelector('.toast-count');
    toast.__toastRepeat = repeat;
    if (!count) { count = document.createElement('span'); count.className = 'toast-count'; toast.appendChild(count); }
    count.textContent = '×' + repeat;
    container.appendChild(toast);
  } else {
    toast = document.createElement('div');
    toast.className = 'toast toast-' + type;
    toast.__toastKey = key;
    // The container is a polite live region; errors interrupt as alerts.
    if (type === 'error') toast.setAttribute('role', 'alert');
    var icon = document.createElement('span'), body = document.createElement('span');
    icon.className = 'toast-icon'; icon.setAttribute('aria-hidden', 'true');
    icon.textContent = { info: 'i', success: '✓', warning: '!', error: '✕' }[type];
    body.className = 'toast-message'; body.textContent = text;
    toast.appendChild(icon); toast.appendChild(body);
    container.appendChild(toast);
    var live = container.querySelectorAll('.toast:not(.leaving)');
    for (var i = 0; i < live.length - TOAST_LIMIT; i++) dismissToast(live[i]);
  }
  clearTimeout(toast.__toastTimer);
  toast.__toastTimer = setTimeout(function() { dismissToast(toast); }, TOAST_MS[type]);
}
function dismissToast(toast) {
  if (!toast || toast.classList.contains('leaving')) return;
  clearTimeout(toast.__toastTimer);
  toast.classList.add('leaving');
  setTimeout(function() { if (toast.parentNode) toast.remove(); }, 250);
}

// ==============================
// LLM CHAT PANEL
// ==============================

function initLLMPanel() {
  var panel = document.getElementById('llm-panel');
  panel.innerHTML =
    '<button id="llm-trigger" style="position:fixed;bottom:24px;right:24px;width:48px;height:48px;background:var(--bg-card);border:1px solid var(--border-gold);border-radius:50%;display:flex;align-items:center;justify-content:center;cursor:pointer;z-index:var(--z-llm);transition:all var(--transition-normal);" onclick="toggleLLM()">' +
      '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#d4a84b" stroke-width="1.5">' +
        '<path d="M12 2C6.5 2 2 6.5 2 12s4.5 7 10 5c0 0 3 3 6 2 0 0-1-3 1-7s1-10-7-10z"/>' +
      '</svg>' +
      '<div class="llm-pulse"></div>' +
    '</button>' +
    '<div id="llm-chat-panel" style="position:fixed;bottom:0;right:16px;width:420px;height:520px;background:var(--bg-panel);border:1px solid var(--border-gold);border-bottom:none;border-radius:12px 12px 0 0;display:none;flex-direction:column;z-index:calc(var(--z-llm)-1);box-shadow:0 -4px 30px rgba(0,0,0,0.5);">' +
      '<div style="padding:12px 16px;border-bottom:1px solid var(--border-subtle);display:flex;justify-content:space-between;align-items:center;">' +
        '<span style="font-family:var(--font-serif);color:var(--text-primary);font-size:13px;">修炼助手</span>' +
        '<span style="font-size:10px;color:var(--text-muted);">当前：乌坦城 · 萧家后院</span>' +
        '<button onclick="toggleLLM()" style="background:transparent;color:var(--text-dim);cursor:pointer;font-size:14px;padding:0 4px;">' +
          '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12"/></svg>' +
        '</button>' +
      '</div>' +
      '<div id="llm-messages" style="flex:1;overflow-y:auto;padding:12px;display:flex;flex-direction:column;gap:10px;">' +
        '<div class="msg ai">欢迎来到斗气大陆。我是你的修炼助手，有什么可以帮你的？</div>' +
      '</div>' +
      '<div style="padding:8px 12px;display:flex;gap:6px;flex-wrap:wrap;border-top:1px solid var(--border-subtle);">' +
        '<button class="quick-cmd" onclick="sendQuickCmd(\'开始修炼\')">开始修炼</button>' +
        '<button class="quick-cmd" onclick="sendQuickCmd(\'查看地图\')">查看地图</button>' +
        '<button class="quick-cmd" onclick="sendQuickCmd(\'炼药\')">炼药</button>' +
        '<button class="quick-cmd" onclick="sendQuickCmd(\'探索周边\')">探索周边</button>' +
        '<button class="quick-cmd" onclick="sendQuickCmd(\'角色状态\')">角色状态</button>' +
      '</div>' +
      '<div style="padding:10px 12px;border-top:1px solid var(--border-subtle);display:flex;gap:8px;">' +
        '<input id="llm-input" class="form-input" placeholder="输入指令..." style="flex:1;font-size:12px;" onkeydown="if(event.key===\'Enter\')sendLLMMessage()">' +
        '<button onclick="sendLLMMessage()" style="padding:6px 14px;background:rgba(212,168,75,0.1);border:1px solid var(--border-gold);color:var(--text-primary);border-radius:4px;font-size:12px;">发送</button>' +
      '</div>' +
    '</div>';
}

function toggleLLM() {
  var panel = document.getElementById('llm-chat-panel');
  if (panel) {
    panel.style.display = panel.style.display === 'flex' ? 'none' : 'flex';
  }
}

function sendQuickCmd(cmd) {
  var input = document.getElementById('llm-input');
  if (input) input.value = cmd;
  sendLLMMessage();
}

function sendLLMMessage() {
  var input = document.getElementById('llm-input');
  if (!input) return;
  var msg = input.value.trim();
  if (!msg) return;
  var container = document.getElementById('llm-messages');
  if (!container) return;
  container.innerHTML += '<div class="msg user">' + msg + '</div>';
  input.value = '';
  container.scrollTop = container.scrollHeight;

  // Build mock response
  var response;
  if (msg === '角色状态') {
    response = '当前角色：' + (GameState.player.name || '未知') +
      '，境界：斗者·三星，斗气属性：' + (GameState.player.douqiAttributes.join('、') || '无') +
      '，下一境界所需经验：500/1000';
  } else {
    response = LLM_MOCK_RESPONSES[msg] || '收到。「' + msg + '」——此功能正在完善中，请尝试快捷指令或重新描述你的需求。';
  }

  var msgDiv = document.createElement('div');
  msgDiv.className = 'msg ai typing';
  container.appendChild(msgDiv);
  var i = 0;
  var interval = setInterval(function() {
    msgDiv.textContent += response[i];
    container.scrollTop = container.scrollHeight;
    i++;
    if (i >= response.length) {
      clearInterval(interval);
      msgDiv.classList.remove('typing');
    }
  }, 30);
}

// ==============================
// TITLE PARTICLES
// ==============================

function initTitleParticles() {
  var canvas = document.getElementById('title-particles');
  if (!canvas) return;
  var ctx = canvas.getContext('2d');
  var particles = [];

  function resize() {
    canvas.width = canvas.offsetWidth || window.innerWidth;
    canvas.height = canvas.offsetHeight || window.innerHeight;
  }
  resize();
  window.addEventListener('resize', resize);

  for (var i = 0; i < 60; i++) {
    particles.push({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: Math.random() * 1.5 + 0.5,
      vx: (Math.random() - 0.5) * 0.3,
      vy: -Math.random() * 0.5 - 0.1,
      opacity: Math.random() * 0.6 + 0.2
    });
  }

  function animate() {
    if (!canvas.parentNode) return;
    if (canvas.width !== canvas.offsetWidth || canvas.height !== canvas.offsetHeight) {
      canvas.width = canvas.offsetWidth;
      canvas.height = canvas.offsetHeight;
    }
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      p.x += p.vx;
      p.y += p.vy;
      if (p.y < -10) { p.y = canvas.height + 10; p.x = Math.random() * canvas.width; }
      if (p.x < -10 || p.x > canvas.width + 10) { p.x = Math.random() * canvas.width; }
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(212,168,75,' + p.opacity + ')';
      ctx.fill();
    }
    requestAnimationFrame(animate);
  }
  animate();
}

// ==============================
// SAVE MANAGEMENT SYSTEM
// ==============================

var SAVES_KEY = 'doupo_saves';

function getSaves() {
  return SaveManager.read();
}

function saveSaves(saves) {
  return SaveManager.write(saves);
}

function createSave() {
  return SaveManager.create();
}

function buildGameSnapshot() {
  if(typeof GameStore!=='undefined' && GameStore.isCreating?.())throw Error('请先完成创角或返回首页');
  if(tavernState.isEditingLore)throw Error('世界书正在保存，请稍后备份');
  if(tavernState.isEditingMemory)throw Error('记忆正在保存，请稍后操作');
  if(typeof BattleBridge!=='undefined'&&BattleBridge.isSaving())throw Error("战斗行动正在保存，请稍后再存档");
  if (tavernState.isLoading || !db) throw new Error('聊天数据库尚未就绪，请稍后再试');
  if (tavernState.isSending) throw new Error('请先停止推演，再保存完整进度');
  if((typeof WorldMapBridge!=='undefined'&&WorldMapBridge.isMoving())||(typeof BeautyRoster!=='undefined'&&BeautyRoster.isBusy()))throw new Error('请先结束移动或人物编辑，再保存完整进度');
  return TavernCore.redact(SaveManager.pack({type:'doupo-save', version:2, id:'save-' + crypto.randomUUID(), timestamp:Date.now(),
    player:GameState.player, settings:GameState.settings, gameTime:GameTime, worldState:WorldState, openWorldState:typeof OpenWorldRuntime!=='undefined'?OpenWorldRuntime.normalize(GameState.openWorldState||{}):GameState.openWorldState||{},
    questSystem:typeof QuestSystem !== 'undefined' ? QuestSystem : null,
    economy:typeof Economy !== 'undefined' ? Economy : null, studioState:typeof StudioState !== 'undefined' ? StudioState : null,
    tavern:{chats:tavernState.chats, activeChatId:tavernState.activeChatId, lorebooks:tavernState.lorebooks,
      presets:tavernState.presets, characterCard:tavernState.characterCard,
      settings:Object.assign({}, tavernState.tavernSettings, {activeChatId:tavernState.activeChatId}),
      activeLorebookIds:tavernState.activeLorebookIds}, snapshots:TimeRewind.snapshots}));
}

function validateGameSnapshot(data) {
  if(typeof GameStore!=='undefined' && GameStore.unfinished?.(data?.player))throw Error('未完成的创角记录不能作为人生读取');
  if (!data || typeof data !== 'object' || !data.player || typeof data.player !== 'object' || Array.isArray(data.player)) throw new Error('存档缺少有效的玩家数据');
  if(data.type && data.type!=='doupo-save')throw Error('文件不是人生存档');
  if(data.version!=null && (!Number.isInteger(Number(data.version)) || Number(data.version)<1))throw Error('存档版本号无效');
  if (data.version && Number(data.version) > 3) throw new Error('该存档版本高于当前支持版本');
  if (data.tavern) {
    if(typeof BattleCore!=='undefined'&&Array.isArray(data.tavern.chats))data.tavern.chats.forEach(c=>BattleCore.validate(c?.battle));
    ['chats','lorebooks','presets'].forEach(function(k) {
      if (!Array.isArray(data.tavern[k]) || data.tavern[k].some(function(v) { return !v || typeof v.id !== 'string'; })) throw new Error('存档数据无效：' + k);
    });
    if (data.tavern.chats.some(function(c) { return !Array.isArray(c.messages) || c.messages.some(function(m) { return !m || !['user','assistant','system'].includes(m.role) || typeof m.content !== 'string'; }); })) throw new Error('聊天消息格式无效');
    if (data.tavern.lorebooks.some(function(b) { return !Array.isArray(b.entries); })) throw new Error('世界书条目格式无效');
  }
  SaveManager.checkPrefixes(data);
  SaveManager.validateShape(data);
  return data;
}

async function restoreGameSnapshot(input, restoreOptions) {
  if(tavernState.isEditingLore)throw Error('世界书正在保存，请稍后读档');
  if(tavernState.isEditingMemory)throw Error('记忆正在保存，请稍后操作');
  if(typeof BattleBridge!=='undefined'&&BattleBridge.isSaving())throw Error("战斗行动正在保存，请稍后读档");
  if(typeof BattleBridge!=='undefined')BattleBridge.close();
  if(tavernState.isSending||(typeof WorldMapBridge!=='undefined'&&WorldMapBridge.isMoving())||(typeof BeautyRoster!=='undefined'&&BeautyRoster.isBusy()))throw new Error('请先结束推演、移动或人物编辑，再恢复存档');
  if (tavernState.isLoading || !db) throw new Error('聊天数据库尚未就绪，请稍后重试');
  var data = validateGameSnapshot(TavernCore.redact(input));
  var restoredPoints = SaveManager.restorePoints(data);
  if(typeof initialPlayer!=='undefined'){
    fillPlayerDefaults(data.player,initialPlayer);
  if(typeof CreationRules!=='undefined'&&(CreationRules.isMinor(data.player)||data.player.gender==='custom'))CreationRules.clearIntimateFields(data.player);
    restoredPoints.forEach(p=>{if(p.player){
    fillPlayerDefaults(p.player,initialPlayer);
    if(typeof CreationRules!=='undefined'&&(CreationRules.isMinor(p.player)||p.player.gender==='custom'))CreationRules.clearIntimateFields(p.player);
  }});
  }
  if(!data.player.lifeId)data.player.lifeId=crypto.randomUUID();
  if(data.tavern?.chats)data.tavern.chats.forEach(c=>{if(!c.lifeId)c.lifeId=data.player.lifeId;});
  stopTavernStream();
  var restoreOwner=GameState.player,restoreFingerprint=JSON.stringify(GameState.player),restoreChat=tavernState.activeChatId;
  function ensureRestoreCurrent(){if(GameState.player!==restoreOwner||JSON.stringify(GameState.player)!==restoreFingerprint||tavernState.activeChatId!==restoreChat||tavernState.isSending)throw new Error('当前角色或会话已变化，已取消过期读档');if(restoreOptions?.assertCurrent)restoreOptions.assertCurrent();}
  var localSettings = GameState.settings;
  // Credentials belong to this browser, never to imported/shared saves.
  var settings = GameStorage.currentSettings({...localSettings, ...data.settings});
  settings.discordWebhook = localSettings.discordWebhook || '';
  settings.discordAuthCode = ''; settings.discordConnected = false;
  if (data.settings && Array.isArray(data.settings.apis)) {
    settings.apis = data.settings.apis.map(function(a) {
      var local = (localSettings.apis || []).find(function(v) { return v.id === a.id && v.url === a.url; });
      return Object.assign({},a,{apiKey:local ? (local.apiKey || local.key || '') : '', key:local ? (local.apiKey || local.key || '') : ''});
    });
  }
  if(data.settings&&data.settings.beautyApi){
    var localBeauty=localSettings.beautyApi||{},savedBeauty=data.settings.beautyApi;
    settings.beautyApi=Object.assign({},savedBeauty,{apiKey:savedBeauty.url===localBeauty.url&&savedBeauty.backend===localBeauty.backend?(localBeauty.apiKey||''):''});
  }
  var snapshot = data.tavern;
  if (snapshot && typeof LorebookCore!=='undefined') {
    var assignments=LorebookCore.cardAssignments(snapshot.characterCard,snapshot.chats,snapshot.lorebooks,()=>crypto.randomUUID());
    snapshot.characterCard=assignments.card;
    snapshot.lorebooks.push(...assignments.books);
  }
  const main = GameStorage.progressRecord(data, snapshot ? snapshot.settings : tavernState.tavernSettings,
    snapshot ? snapshot.activeChatId : tavernState.activeChatId);
  if (snapshot) main.activeLorebookIds = snapshot.activeLorebookIds || [];
  await GameTransactions.restore(main, restoredPoints, snapshot, ensureRestoreCurrent);
  if (snapshot) {
    function combine(saved, current) { var ids = new Set(saved.map(function(v) { return v.id; })); return saved.concat(current.filter(function(v) { return !ids.has(v.id); })); }
    tavernState.chats = combine(snapshot.chats,tavernState.chats);
    tavernState.lorebooks = combine(snapshot.lorebooks,tavernState.lorebooks);
    tavernState.presets = combine(snapshot.presets,tavernState.presets);
    tavernState.characterCard = snapshot.characterCard || tavernState.characterCard;
    tavernState.tavernSettings = Object.assign(createDefaultTavernSettings(), main);
    tavernState.activeLorebookIds = snapshot.activeLorebookIds || [];
    tavernState.activeChatId = snapshot.activeChatId || null;
  } else {
    tavernState.tavernSettings = main;
  }
  GameStore.apply({player:TavernCore.clone(data.player), settings});
  if(typeof regexScripts!=='undefined' && Array.isArray(settings.regexScripts))regexScripts=TavernCore.clone(settings.regexScripts);
  GameStore.restoreWorld(data);
  if(typeof OpenWorldRuntime!=='undefined') GameState.openWorldState=OpenWorldRuntime.normalize(data.openWorldState||{});
  TimeRewind.snapshots = restoredPoints;
  var persisted = GameTransactions.mirror();
  if (GameState.phase === 'game') initGameWorld();
  renderTavernMessages(); renderTavernSessionList(); updateTavernInfo();
  return {persisted:persisted};
}

async function loadSave(id) {
  return SaveManager.load(id);
}

function exportSave(id) {
  return SaveManager.exportOne(id);
}

function deleteSave(id) {
  return SaveManager.act('trash',id);
}

function importSave(file) {
  return SaveManager.importFile(file);
}

function openSaveManager() {
  return SaveManager.open();
}

function renderSaveList() {
  return SaveManager.refresh();
}

function renderSaveListInner(saves) {
  return SaveManager.cards(saves);
}

// ==============================
// ECONOMY DISPLAY
// ==============================

function summaryNumber(value, fallback = 0) {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return fallback;
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function renderEconomyBar() {
  var g = summaryNumber(Economy.gold).toLocaleString();
  var s = summaryNumber(Economy.silver);
  var c = summaryNumber(Economy.copper);
  var ss = summaryNumber(Economy.spiritStones);
  var html =
    '<span class="currency-badge gold"><span class="currency-icon" aria-hidden="true">🪙</span><span class="currency-value">' + g + '</span><span class="currency-unit">金</span></span>' +
    '<span class="currency-badge silver"><span class="currency-icon" aria-hidden="true">⬤</span><span class="currency-value">' + s + '</span><span class="currency-unit">银</span></span>' +
    '<span class="currency-badge copper"><span class="currency-icon" aria-hidden="true">⬤</span><span class="currency-value">' + c + '</span><span class="currency-unit">铜</span></span>' +
    '<span class="currency-badge spirit"><span class="currency-icon" aria-hidden="true">💎</span><span class="currency-value">' + ss + '</span><span class="currency-unit">灵石</span></span>';
  var el = document.getElementById('economy-display');
  if (el) el.innerHTML = html;
}

function renderTimeDisplay() {
  var html = '<span class="time-era">' + escapeHtml(GameTime.era) + '</span> · ' +
    summaryNumber(GameTime.year) + '年 ' + TIME_MONTH_NAMES[GameTime.month - 1] + ' ' +
    summaryNumber(GameTime.day) + '日 ' + (padNum(summaryNumber(GameTime.hour),2)+':'+padNum(summaryNumber(GameTime.minute),2)) + ' · ' + getSeason();
  var el1 = document.getElementById('time-display');
  if (el1) el1.innerHTML = html;
  var el2 = document.getElementById('time-display-map');
  if (el2) el2.innerHTML = html;
}

// ==============================
// PLAYER SUMMARY
// ==============================

var summaryActiveTab = 'basic';

function buildPlayerSummary() {
  var container = document.getElementById('game-view-summary');
  if (!container) return;
  container.innerHTML =
    '<div class="summary-container">' +
      // Header
      '<div class="summary-header">' +
        '<span style="font-family:var(--font-serif);color:var(--text-primary);font-size:15px;">玩家概要</span>' +
        '<div class="summary-resources">' +
          '<div id="economy-display" class="currency-row"></div>' +
          '<span id="time-display" class="time-display"></span>' +
        '</div>' +
      '</div>' +
      // Tabs
      '<div class="summary-tabs" id="summary-tabs">' +
        buildSummaryTab('basic','总览') +
        (['female','futa'].includes(GameState.player.gender) && !CreationRules.isMinor(GameState.player) ? buildSummaryTab('secret','隐秘') : '') +
        buildSummaryTab('stats','属性') +
        buildSummaryTab('inventory','储物袋') +
        buildSummaryTab('equipment','装备') +
        buildSummaryTab('skills','技能') +
        buildSummaryTab('relationships','关系') +
        buildSummaryTab('talents','天赋') +
        buildSummaryTab('history','经历') +
        buildSummaryTab('memory','记忆表') +
      '</div>' +
      // Body
      '<div class="summary-body" id="summary-body"></div>' +
    '</div>';
  renderEconomyBar();
  renderTimeDisplay();
  renderSummaryTab(summaryActiveTab);
}

function buildSummaryTab(key, label) {
  var cls = key === summaryActiveTab ? ' active' : '';
  return '<button class="summary-tab' + cls + '" data-tab="' + key + '" onclick="switchSummaryTab(\'' + key + '\')">' + label + '</button>';
}

function switchSummaryTab(key) {
  if(typeof SummaryUI!=='undefined'&&SummaryUI.isBusy()){showToast('概要正在保存，请稍后切换','info');return;}
  summaryActiveTab = key;
  var tabs = document.querySelectorAll('#summary-tabs .summary-tab');
  tabs.forEach(function(t) {
    t.classList.remove('active');
    if (t.getAttribute('data-tab') === key) t.classList.add('active');
  });
  renderSummaryTab(key);
}

function renderSummaryTab(key) {
  var body = document.getElementById('summary-body');
  if (!body) return;
  switch(key) {
    case 'basic': renderSummaryBasic(body); break;
    case 'secret': renderSummarySecret(body); break;
    case 'stats': renderSummaryStats(body); break;
    case 'inventory': renderSummaryInventory(body); break;
    case 'equipment': renderSummaryEquipment(body); break;
    case 'skills': renderSummarySkills(body); break;
    case 'relationships': renderSummaryRelationships(body); break;
    case 'talents': renderSummaryTalents(body); break;
    case 'history': renderSummaryHistory(body); break;
    case 'memory': renderMemoryTable(body); break;
  }
}

function renderMemoryTable(body) {
  var chat=typeof getActiveChat==='function'?getActiveChat():null, memory=typeof MemoryCore!=='undefined'?MemoryCore.normalize(chat&&chat.memoryTable):{small:[],large:[],facts:[],threads:[],stats:{}};
  var esc=typeof escapeHtml==='function'?escapeHtml:function(v){return String(v||'').replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});};
  var html='<div class="summary-section"><h4>内置记忆表</h4><p class="text-muted">本地提取正文首尾并保留楼层来源，不调用模型生成摘要。摘录含省略；重要事实请单独记录，记忆随当前会话保存。</p><div class="summary-kv"><span class="key">消息量</span><span class="val">'+(memory.stats.messages||0)+' · 已整理 '+(memory.stats.compressed||0)+' 组摘录</span></div><div style="display:flex;gap:8px;flex-wrap:wrap;margin:12px 0;"><button class="summary-action-btn" onclick="rebuildMemoryTable()">整理正文摘录</button><button class="summary-action-btn" onclick="addMemoryFact()">新增确认事实</button><button class="summary-action-btn" onclick="addMemoryThread()">新增未完事项</button></div>';
  html+='<div class="summary-section"><h4>历史摘录索引</h4>'+(memory.large.length?memory.large.slice().reverse().map(function(x){return '<div class="summary-kv"><span class="key">跨楼层</span><span class="val">'+esc(x.text)+'</span></div>';}).join(''):'<p class="text-muted">历史积累后生成索引。</p>')+'</div>';
  html+='<div class="summary-section"><h4>近期正文摘录</h4>'+(memory.small.length?memory.small.slice().reverse().slice(0,8).map(function(x){return '<div class="summary-kv"><span class="key">近期楼层</span><span class="val">'+esc(x.text)+'</span></div>';}).join(''):'<p class="text-muted">尚未整理正文摘录。</p>')+'</div>';
  html+='<div class="summary-section"><h4>待核对技能</h4>'+((chat?.pendingBattleSkills||[]).map(function(x){return '<p>'+esc(x.name)+' · '+esc(x.reason)+'<br>'+esc(x.evidence)+'</p>';}).join('')||'<p>暂无待核对技能。</p>')+'</div>';
  html+='<div class="summary-section"><h4>确认事实与未完事项</h4>'+(memory.facts.concat(memory.threads).slice().reverse().map(function(x){return '<div class="summary-kv"><span class="key">'+(memory.facts.includes(x)?'事实':'事项')+'</span><span class="val">'+esc(x.text)+'</span></div>';}).join('')||'<p class="text-muted">暂无记录。</p>')+'</div></div>';body.innerHTML=html;
}
async function rebuildMemoryTable(){return MemoryUI.rebuild();}
async function addMemoryFact(){return MemoryUI.add('fact');}
async function addMemoryThread(){return MemoryUI.add('thread');}

// -- Tab: 基本信息 --
function renderSummaryBasic(body) {
  return DoupoPanels.summaryBasic(body);
}

function kv(key, val) {
  return '<div class="summary-kv"><span class="key">' + key + '</span><span class="val">' + val + '</span></div>';
}

// -- Tab: 隐秘 --
function renderSummarySecret(body) {
  var p = GameState.player;
  if (CreationRules.isMinor(p) || !['female','futa'].includes(p.gender) || !p.bodySecrets) return renderSummaryBasic(body);
  var bs = p.bodySecrets;
  var isFuta = p.gender === 'futa';
  var parts = [
    { key:'mouth', label:'口', icon:'👄', hint: isFuta ? '唇齿含锋，柔舌蕴火' : '唇齿之间' },
    { key:'breasts', label: isFuta ? '酥胸' : '乳房', icon:'🍑', hint: isFuta ? '柔韧峰峦，兼具刚柔' : '柔软峰峦' },
    { key:'hands', label:'手', icon:'🤝', hint: isFuta ? '十指修长，可柔可刚' : '十指纤纤' }
  ];
  if (isFuta) {
    parts.push({ key:'shaft', label:'玉茎', icon:'🗡️', hint:'藏锋纳气，非勃不发' });
  }
  parts.push({ key:'pussy', label: isFuta ? '幽穴' : '小穴', icon:'🌸', hint: isFuta ? '幽谷含露，双相通灵' : '幽谷秘境' });
  parts.push({ key:'anus', label:'后庭', icon:'💫', hint: isFuta ? '紧致秘道，禁忌幽径' : '紧致秘境' });
  parts.push({ key:'feet', label:'足', icon:'🦶', hint: isFuta ? '玉足纤长，踝骨如雕' : '玉足纤纤' });
  var reactionLabels = { low:'低经验', medium:'熟练', high:'敏感' };
  var reactionCSS = { low:'low', medium:'medium', high:'high' };
  var reactionGradients = {
    low: 'linear-gradient(135deg, rgba(100,180,100,0.08), rgba(100,180,100,0.02))',
    medium: 'linear-gradient(135deg, rgba(200,180,60,0.1), rgba(200,180,60,0.03))',
    high: 'linear-gradient(135deg, rgba(220,100,100,0.12), rgba(220,100,100,0.03))'
  };

  var html = '';

  // ── 身体秘辛 ──
  html += '<div class="summary-section"><h4>✦ 身体秘辛</h4>';
  html += '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:10px;">';
  parts.forEach(function(part) {
    var b = bs[part.key] || {};
    var grad = reactionGradients[b.reaction] || reactionGradients.low;
    var borderColor = b.reaction === 'high' ? 'rgba(220,120,120,0.4)' : b.reaction === 'medium' ? 'rgba(200,170,60,0.35)' : 'rgba(130,180,130,0.3)';
    html +=
      '<div style="background:' + grad + ';border:1px solid ' + borderColor + ';border-radius:10px;padding:14px 16px;position:relative;overflow:hidden;">' +
        // Decorative corner
        '<div style="position:absolute;top:-8px;right:-8px;font-size:40px;opacity:0.06;">' + part.icon + '</div>' +
        // Header
        '<div style="display:flex;align-items:center;gap:10px;margin-bottom:10px;">' +
          '<span style="font-size:24px;">' + part.icon + '</span>' +
          '<div>' +
            '<span style="font-family:var(--font-serif);font-size:15px;color:var(--text-primary);font-weight:600;">' + part.label + '</span>' +
            '<span style="font-size:10px;color:var(--text-muted);margin-left:6px;">' + part.hint + '</span>' +
          '</div>' +
        '</div>' +
        // Stats grid
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px 12px;font-size:11px;">' +
          '<div><span style="color:var(--text-muted);">经验</span></div><div><span style="color:var(--text-body);font-weight:500;">' + (summaryNumber(b.count) > 0 ? summaryNumber(b.count) + ' 次' : '<span style="color:var(--text-dim);">—</span>') + '</span></div>' +
          '<div><span style="color:var(--text-muted);">对象</span></div><div><span style="color:var(--text-body);">' + (escapeHtml(b.lastPartner || '') || '<span style="color:var(--text-dim);">—</span>') + '</span></div>' +
          '<div><span style="color:var(--text-muted);">当前</span></div><div><span style="color:var(--text-primary);font-weight:500;">' + (escapeHtml(b.currentState || '') || '<span style="color:var(--text-dim);">自然</span>') + '</span></div>' +
          '<div><span style="color:var(--text-muted);">反应</span></div><div><span class="reaction-tier ' + (reactionCSS[b.reaction] || 'low') + '" style="font-weight:500;">' + (reactionLabels[b.reaction] || '低经验') + '</span></div>' +
          '<div style="grid-column:1/-1;margin-top:2px;"><span style="color:var(--text-muted);">常态 </span><span style="color:var(--text-body);font-size:10px;">' + escapeHtml(b.normalState || '自然状态') + '</span></div>' +
          (part.key === 'pussy' ? '<div style="grid-column:1/-1;"><span style="color:var(--text-muted);">' + (isFuta ? '幽穴处子' : '处子') + ' </span><span style="color:' + (b.isVirgin ? 'var(--accent-green)' : 'var(--accent-fire)') + ';font-weight:500;">' + (b.isVirgin ? '✦ 是' : '◇ 否') + '</span></div>' : '') +
          (part.key === 'shaft' ? '<div style="grid-column:1/-1;"><span style="color:var(--text-muted);">初经人事 </span><span style="color:' + (b.isVirgin ? 'var(--accent-green)' : 'var(--accent-fire)') + ';font-weight:500;">' + (b.isVirgin ? '✦ 是' : '◇ 否') + '</span></div>' : '') +
        '</div>' +
      '</div>';
  });
  html += '</div></div>';

  // ── 敏感部位 + 欲念波动（并排） ──
  html += '<div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;">';

  // 敏感部位
  html += '<div class="summary-section"><h4>✦ 敏感部位</h4>';
  html += '<div style="background:var(--bg-card);border:1px solid var(--border-subtle);border-radius:10px;padding:16px;min-height:80px;">';
  if (p.sensitiveZones.length === 0) {
    html += '<div style="text-align:center;padding:20px;color:var(--text-dim);font-size:12px;">尚未探索</div>';
  } else {
    html += '<div style="display:flex;flex-wrap:wrap;gap:6px;">';
    p.sensitiveZones.forEach(function(z) {
      html += '<span style="display:inline-block;padding:6px 14px;background:rgba(212,168,75,0.1);border:1px solid var(--border-gold);border-radius:20px;font-size:11px;color:var(--text-primary);font-family:var(--font-serif);">✦ ' + escapeHtml(z.name) + '</span>';
    });
    html += '</div>';
  }
  html += '</div></div>';

  // 欲念波动（mini）
  html += '<div class="summary-section"><h4>✦ 欲念波动</h4>';
  html += '<div style="background:var(--bg-card);border:1px solid var(--border-subtle);border-radius:10px;padding:16px;">';
  html += '<div style="display:flex;justify-content:center;gap:24px;flex-wrap:wrap;">';
  var heatLabel = p.isInHeat ? '情欲值 🔥发情中' : '情欲值';
  html += renderDesireOrb(heatLabel, p.desireLust, '#ee5599', '#ff88bb', 'lust');
  html += renderDesireOrb('快感值', p.desirePleasure, '#ee3333', '#ff5544', 'pleasure');
  html += '</div>';
  html += '</div></div>';

  html += '</div>';

  // ── 性器状态 ──
  html += '<div class="summary-section"><h4>✦ 性器状态</h4>';
  html += '<div style="background:var(--bg-card);border:1px solid var(--border-subtle);border-radius:10px;padding:16px;">';
  var so = p.sexOrgan;
  html += '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px 24px;font-size:12px;">';
  html += '<div><span style="color:var(--text-muted);">外观</span></div><div><span style="color:var(--text-body);">' + (escapeHtml(so.appearance || '') || '<span style="color:var(--text-dim);">未记录</span>') + '</span></div>';
  html += '<div><span style="color:var(--text-muted);">深度</span></div><div><span style="color:var(--text-body);">' + (escapeHtml(so.depth || '') || '<span style="color:var(--text-dim);">未测量</span>') + '</span></div>';
  html += '<div><span style="color:var(--text-muted);">宽度</span></div><div><span style="color:var(--text-body);">' + (escapeHtml(so.width || '') || '<span style="color:var(--text-dim);">未测量</span>') + '</span></div>';
  html += '<div><span style="color:var(--text-muted);">处女</span></div><div><span style="color:' + (so.isVirgin ? 'var(--accent-green)' : 'var(--accent-fire)') + ';font-weight:500;">' + (so.isVirgin ? '✦ 是' : '◇ 否') + '</span></div>';
  html += '</div></div></div>';

  // ── 性情观念 ──
  html += '<div class="summary-section"><h4>✦ 性情观念</h4>';
  html += '<div style="background:var(--bg-card);border:1px solid var(--border-subtle);border-radius:10px;padding:16px;">';
  html += '<div style="margin-bottom:10px;"><span style="color:var(--text-muted);font-size:11px;">性观念</span><p style="color:var(--text-body);font-size:12px;margin-top:4px;line-height:1.7;">' + (escapeHtml(p.sexMindset.philosophy || '') || '<span style="color:var(--text-dim);">尚未形成</span>') + '</p></div>';

  html += '<div style="margin-bottom:8px;"><span style="color:var(--text-muted);font-size:11px;">表性癖</span>';
  html += '<div style="margin-top:4px;display:flex;flex-wrap:wrap;gap:6px;">';
  if (p.sexMindset.surfaceKinks.length === 0) {
    html += '<span style="color:var(--text-dim);font-size:11px;">暂无</span>';
  } else {
    p.sexMindset.surfaceKinks.forEach(function(k) {
      html += '<span style="display:inline-block;padding:4px 14px;background:rgba(255,200,180,0.08);border:1px solid rgba(255,180,150,0.25);border-radius:16px;font-size:11px;color:var(--text-body);">' + escapeHtml(k) + '</span>';
    });
  }
  html += '</div></div>';

  html += '<div><span style="color:var(--text-muted);font-size:11px;">里性癖</span>';
  html += '<div style="margin-top:4px;display:flex;flex-wrap:wrap;gap:6px;">';
  if (p.sexMindset.deepKinks.length === 0) {
    html += '<span style="color:var(--text-dim);font-size:11px;">暂无</span>';
  } else {
    p.sexMindset.deepKinks.forEach(function(k) {
      html += '<span style="display:inline-block;padding:4px 14px;background:var(--seal-soft);border:1px solid var(--line);border-radius:16px;font-size:12px;color:var(--danger-ink);">' + escapeHtml(k) + '</span>';
    });
  }
  html += '</div></div>';
  html += '</div></div>';

  body.innerHTML = html;
}

function renderDesireOrb(label, value, color1, color2, cssClass) {
  var pct = Math.min(100, Math.max(0, summaryNumber(value)));
  var r = 56, cx = 64, cy = 64;
  // Water level: fill from bottom
  var waterH = (pct / 100) * (r * 2 - 8);
  var waterY = cy + r - 4 - waterH;

  return '<div style="display:flex;flex-direction:column;align-items:center;gap:6px;">' +
    // Orb container
    '<div style="position:relative;width:128px;height:128px;">' +
      // Outer glow ring
      '<svg width="128" height="128" viewBox="0 0 128 128" style="position:absolute;top:0;left:0;">' +
        // Glow ring
        '<circle cx="64" cy="64" r="58" fill="none" stroke="' + color1 + '" stroke-width="2" opacity="0.5"/>' +
        '<circle cx="64" cy="64" r="60" fill="none" stroke="' + color1 + '" stroke-width="1" opacity="0.25"/>' +
        // Background circle
        '<defs>' +
          '<radialGradient id="orbBg-' + cssClass + '" cx="50%" cy="40%" r="50%">' +
            '<stop offset="0%" stop-color="' + color1 + '" stop-opacity="0.15"/>' +
            '<stop offset="100%" stop-color="#050508" stop-opacity="0.9"/>' +
          '</radialGradient>' +
          '<clipPath id="orbClip-' + cssClass + '">' +
            '<circle cx="64" cy="64" r="52"/>' +
          '</clipPath>' +
          // Water gradient
          '<linearGradient id="waterGrad-' + cssClass + '" x1="0" y1="0" x2="0" y2="1">' +
            '<stop offset="0%" stop-color="' + color2 + '" stop-opacity="0.95"/>' +
            '<stop offset="40%" stop-color="' + color1 + '" stop-opacity="0.85"/>' +
            '<stop offset="100%" stop-color="' + color1 + '" stop-opacity="0.5"/>' +
          '</linearGradient>' +
        '</defs>' +
        // Dark orb background
        '<circle cx="64" cy="64" r="54" fill="url(#orbBg-' + cssClass + ')" stroke="' + color1 + '" stroke-width="1" opacity="0.4"/>' +
        // Water fill (clipped to circle)
        '<g clip-path="url(#orbClip-' + cssClass + ')">' +
          '<rect x="12" y="' + waterY + '" width="104" height="' + (104 - (waterY - 12)) + '" fill="url(#waterGrad-' + cssClass + ')" rx="0">' +
            // Surface wave
            '<animate attributeName="y" values="' + waterY + ';' + (waterY - 2) + ';' + waterY + '" dur="3s" repeatCount="indefinite"/>' +
          '</rect>' +
          // Surface shimmer line
          '<ellipse cx="64" cy="' + waterY + '" rx="48" ry="3" fill="' + color2 + '" opacity="0.5">' +
            '<animate attributeName="opacity" values="0.5;0.8;0.5" dur="2s" repeatCount="indefinite"/>' +
          '</ellipse>' +
        '</g>' +
        // Inner highlight (glassy reflection)
        '<ellipse cx="48" cy="40" rx="20" ry="12" fill="white" opacity="0.06"/>' +
        // Rim light
        '<circle cx="64" cy="64" r="52" fill="none" stroke="' + color1 + '" stroke-width="1.5" opacity="0.6"/>' +
      '</svg>' +
      // Center text
      '<div class="summary-orb-value">' +
        '<strong>' + pct + '</strong><span>/ 100</span>' +
      '</div>' +
    '</div>' +
    // Label below
    '<span style="font-family:var(--font-serif);font-size:13px;color:var(--ink);letter-spacing:2px;">' + label + '</span>' +
  '</div>';
}

// -- Tab: 属性 --
function renderSummaryStats(body) {
  var p = GameState.player;
  var race = RACES.find(function(r) { return r.id === p.race; });
  updatePerformanceStats();
  var html = '<div class="summary-section"><h4>基础属性</h4>';
  STAT_CONFIG.forEach(function(s) {
    html += kv(s.label, summaryNumber(p.baseStats[s.key]));
  });
  html += '</div><div class="summary-section"><h4>表现属性';
  if (race) html += '<span style="font-size:11px;color:var(--text-muted);margin-left:8px;">（' + race.name + '系数加成）</span>';
  html += '</h4>';
  var perf = p.performanceStats;
  for (var pk in PERF_STAT_LABELS) {
    if (PERF_STAT_LABELS.hasOwnProperty(pk)) {
      var val = summaryNumber(perf[pk]);
      html += kv(PERF_STAT_LABELS[pk], pk === 'cr' ? val + '%' : val);
    }
  }
  html += '</div>';
  if (p.douqiAttributes.length > 0) {
    html += '<div class="summary-section"><h4>斗气属性</h4>';
    var tags = p.douqiAttributes.map(function(aid) {
      var a = DOUQI_ATTRS.find(function(x) { return x.id === aid; });
      return a ? '<span class="attr-record-tag" style="color:var(--ink);border-left:4px solid ' + a.color + ';background:' + a.color + '11;">' + a.name + '</span>' : '';
    }).join(' ');
    html += '<div>' + tags + '</div></div>';
  }
  body.innerHTML = html;
}

// -- Tab: 储物袋 --
function useInventoryItem(itemId) {
  var inv = GameState.player.inventory;
  var idx = -1;
  for (var i = 0; i < inv.length; i++) {
    if (inv[i].id === itemId && inv[i].usable) { idx = i; break; }
  }
  if (idx === -1) { showToast('该物品无法使用', 'warning'); return; }
  var item = inv[idx];
  if (!item.action) return;
  switch(item.action) {
    case 'openFireGift': openFireGift(idx); break;
    case 'useGenderCapsule': useGenderCapsule(idx); break;
  }
}

function commitInventoryUse(id, action, change) {
  if(typeof GameTabs!=='undefined'&&!GameTabs.canWrite()){showToast('此页面只读，请先接管游戏','info');return false;}
  const transactions=[
    typeof SaveManager==='undefined'?null:SaveManager,
    typeof WorldMapBridge==='undefined'?null:WorldMapBridge,
    typeof BattleBridge==='undefined'?null:BattleBridge,
    typeof SummaryUI==='undefined'?null:SummaryUI,
    typeof ResidenceUI==='undefined'?null:ResidenceUI,
    typeof BeautyRoster==='undefined'?null:BeautyRoster,
    typeof PersonnelUI==='undefined'?null:PersonnelUI,
    typeof CultivationUI==='undefined'?null:CultivationUI,
    typeof WutanJourneyUI==='undefined'?null:WutanJourneyUI,
    typeof ProgressionRuntime==='undefined'?null:ProgressionRuntime
  ];
  if(tavernState.isSending||tavernState.isLoading||tavernState.isEditingMemory||tavernState.isEditingLore||
      transactions.some(api=>api&&typeof api.isBusy==='function'&&api.isBusy())){
    showToast('请先结束推演、行动或档案保存，再使用道具','info');return false;
  }
  const next=TavernCore.clone(GameState.player);
  const index=next.inventory.findIndex(i=>i.id===id && i.usable && i.action===action);
  if(index<0){showToast('道具已变化，请重新打开储物袋','info');return false;}
  const quantity=Number(next.inventory[index].qty??1);
  if(!Number.isSafeInteger(quantity)||quantity<1){showToast('道具数量无效','error');return false;}
  if(quantity===1)next.inventory.splice(index,1);else next.inventory[index].qty=quantity-1;
  const entry=change(next);
  next.history=[{time:getTimeString(),text:entry},...(next.history||[])].slice(0,100);
  try { return GameTransactions.local({player:next}, {failure:'道具未使用：浏览器拒绝保存，本次消耗已撤回'}); }
  catch (error) { showToast(error.message, 'error'); return false; }
}

function openFireGift(idx) {
  var flame = HEAVENLY_FLAMES[Math.floor(Math.random() * HEAVENLY_FLAMES.length)];
  const id=GameState.player.inventory[idx]?.id;
  if(!commitInventoryUse(id,'openFireGift',next=>{
    next.skills.push({name:flame.name,grade:'天',type:'火',mastery:0,desc:'异火榜第'+flame.rank+'位。'+flame.desc});
    return '开启异火大礼包，获得【'+flame.name+'】（异火榜第'+flame.rank+'位），已自动认主！';
  }))return;
  showModal(
    '<div style="text-align:center;">' +
      '<p style="font-family:var(--font-serif);font-size:20px;color:var(--danger-ink);margin-bottom:12px;">🔥 异火降临 🔥</p>' +
      '<div style="width:80px;height:80px;border-radius:50%;margin:0 auto 16px;background:radial-gradient(circle,' + flame.color + '44,' + flame.color + '11,transparent);border:2px solid ' + flame.color + ';display:flex;align-items:center;justify-content:center;">' +
        '<span style="font-family:var(--font-serif);font-size:36px;color:var(--ink-strong);">' + flame.name[0] + '</span>' +
      '</div>' +
      '<p style="font-family:var(--font-serif);font-size:22px;color:var(--ink-strong);margin-bottom:4px;">' + flame.name + '</p>' +
      '<p style="color:var(--text-muted);font-size:12px;margin-bottom:8px;">异火榜 · 第 ' + flame.rank + ' 位</p>' +
      '<p style="color:var(--text-body);font-size:13px;line-height:1.8;">' + flame.desc + '</p>' +
      '<p style="color:var(--accent-green);font-size:12px;margin-top:8px;">已自动认主，可在「技能」标签查看</p>' +
      '<button class="summary-action-btn" style="margin-top:12px;" onclick="closeAllModals()">收下异火</button>' +
    '</div>'
  );
  // Refresh inventory view if visible
  var body = document.getElementById('summary-body');
  if (body && summaryActiveTab === 'inventory') renderSummaryInventory(body);
}

function useGenderCapsule(idx) {
  if(CreationRules.isMinor(GameState.player)||GameState.player.gender==='custom')return;
  var p = GameState.player;
  var oldGender = p.gender;
  var labels = { male:'男', female:'女', futa:'扶她' };

  const id=p.inventory[idx]?.id;
  function applyGender(newGender) {
    var old=p.gender;
    if(!changeCapsuleGender(id,newGender))return;
    showModal(
      '<div style="text-align:center;">' +
        '<p style="font-family:var(--font-serif);font-size:20px;color:var(--coin-spirit);margin-bottom:12px;">💊 性别转换 💊</p>' +
        '<div style="background:rgba(200,120,220,0.05);border:1px solid rgba(200,120,220,0.3);border-radius:8px;padding:20px;margin-bottom:16px;">' +
          '<p style="color:var(--text-body);font-size:14px;">胶囊入喉，身体微热...</p>' +
          '<p style="font-family:var(--font-serif);font-size:18px;color:var(--text-primary);margin-top:8px;">' +
            '<span style="color:var(--text-dim);">' + escapeHtml(labels[old] || old) + '</span>' +
            '<span style="margin:0 12px;">→</span>' +
            '<span style="color:var(--coin-spirit);">' + (labels[newGender] || newGender) + '</span>' +
          '</p>' +
        '</div>' +
        '<button class="summary-action-btn" onclick="closeAllModals()">确认</button>' +
      '</div>'
    );
    var body = document.getElementById('summary-body');
    if (body && summaryActiveTab === 'inventory') renderSummaryInventory(body);
    buildPlayerSummary();
  }

  if (oldGender === 'futa') {
    // 扶她 → 选择变男还是变女
    showModal(
      '<div style="text-align:center;">' +
        '<p style="font-family:var(--font-serif);font-size:18px;color:var(--coin-spirit);margin-bottom:16px;">💊 性转胶囊 💊</p>' +
        '<p style="color:var(--text-body);font-size:13px;margin-bottom:20px;">你当前为扶她之身，请选择转换方向：</p>' +
        '<div style="display:flex;gap:12px;justify-content:center;">' +
          '<button class="summary-action-btn" style="flex:1;max-width:140px;" onclick="closeAllModals();applyGenderFromCapsule(' + TavernCore.handlerArg(id) + ',\'male\')">♂ 变为男性</button>' +
          '<button class="summary-action-btn" style="flex:1;max-width:140px;" onclick="closeAllModals();applyGenderFromCapsule(' + TavernCore.handlerArg(id) + ',\'female\')">♀ 变为女性</button>' +
        '</div>' +
        '<button class="text-btn" style="margin-top:12px;width:100%;" onclick="closeAllModals()">取消</button>' +
      '</div>'
    );
  } else if (oldGender === 'male') {
    applyGender('female');
  } else {
    applyGender('male');
  }
}

function changeCapsuleGender(id,newGender){
  if(!['male','female'].includes(newGender))return false;
  const labels={male:'男',female:'女',futa:'扶她'};
  return commitInventoryUse(id,'useGenderCapsule',next=>{
    const old=next.gender;next.gender=newGender;
    return '服用性转胶囊，性别由【'+(labels[old]||old)+'】转为【'+labels[newGender]+'】';
  });
}
function applyGenderFromCapsule(id, newGender) {
  const labels={male:'男',female:'女'};
  if(!changeCapsuleGender(id,newGender))return;
  var body = document.getElementById('summary-body');
  if (body && summaryActiveTab === 'inventory') renderSummaryInventory(body);
  buildPlayerSummary();
  showToast('性别已转换为' + (labels[newGender] || newGender), 'success');
}

function renderSummaryInventory(body) {
  var inv = GameState.player.inventory;
  var html = '<div class="summary-section"><h4>储物袋';
  html += '<span style="font-size:11px;color:var(--text-muted);margin-left:8px;">共 ' + inv.length + ' 件</span></h4>';
  if (inv.length === 0) {
    html += '<div style="text-align:center;padding:40px;color:var(--text-dim);font-size:13px;">储物袋空空如也</div>';
  } else {
    html += '<div class="inv-grid">';
    inv.forEach(function(item) {
      var isUsable = item.usable && item.action;
      html += '<div class="inv-slot' + (isUsable ? ' equipped' : '') + '" title="' + escapeHtml(item.desc || item.name) + (isUsable ? '（点击使用）' : '') + '">' +
        '<span class="inv-count">' + summaryNumber(item.qty || 1, 1) + '</span>' +
        '<span style="font-size:24px;">' + escapeHtml(item.icon || '📦') + '</span>' +
        '<span class="inv-name">' + escapeHtml(item.name) + '</span>' +
        (isUsable ? '<span style="position:absolute;bottom:4px;right:6px;font-size:14px;color:var(--accent-green);">✓</span>' : '') +
      '</div>';
    });
    html += '</div>';
  }
  html += '</div>';
  body.innerHTML = html;
  body.querySelectorAll('.inv-slot').forEach(function(slot, index) {
    var item = inv[index];
    slot.addEventListener('click', function() {
      if (item.usable && item.action) useInventoryItem(item.id);
      else showToast(item.name + '：' + (item.desc || ''));
    });
  });
}

// -- Tab: 装备 --
function renderSummaryEquipment(body) {
  var eq = GameState.player.equipment;
  var slots = [
    { key:'weapon', label:'武器', icon:'⚔️' },
    { key:'armor', label:'防具', icon:'🛡️' },
    { key:'accessory', label:'饰品', icon:'💍' },
    { key:'ring', label:'纳戒', icon:'💠' }
  ];
  var html = '<div class="summary-section"><h4>装备栏</h4><div class="equip-grid">';
  slots.forEach(function(s) {
    var item = eq[s.key];
    if (item) {
      html += '<div class="equip-slot equipped"><span class="slot-label">' + s.icon + ' ' + s.label + '</span><span class="slot-item">' + escapeHtml(item.name) + '</span><span style="font-size:10px;color:var(--text-muted);">' + escapeHtml(item.desc || '') + '</span></div>';
    } else {
      html += '<div class="equip-slot"><span class="slot-label">' + s.icon + ' ' + s.label + '</span><span style="font-size:11px;color:var(--text-dim);">空</span></div>';
    }
  });
  html += '</div></div>';
  body.innerHTML = html;
}

// -- Tab: 技能 --
function renderSummarySkills(body) {
  var skills = GameState.player.skills;
  var html = '<div class="summary-section"><h4>功法与斗技';
  html += '<span style="font-size:11px;color:var(--text-muted);margin-left:8px;">共 ' + skills.length + ' 项</span></h4>';
  if (skills.length === 0) {
    html += '<div style="text-align:center;padding:40px;color:var(--text-dim);font-size:13px;">尚未习得任何功法</div>';
  } else {
    skills.forEach(function(s) {
      var gradeColors = { '黄':'#88cc88', '玄':'#4488ff', '地':'#c084fc', '天':'#ff6b35' };
      var gc = Object.hasOwn(gradeColors, s.grade) ? gradeColors[s.grade] : '#888';
      var mastery = Math.min(100, Math.max(0, summaryNumber(s.mastery)));
      html += '<div class="skill-card">' +
        '<div class="skill-header">' +
          '<span class="skill-name">' + escapeHtml(s.name) + '</span>' +
          '<span class="skill-grade" style="color:var(--ink);border:1px solid ' + gc + '88;background:' + gc + '11;">' + escapeHtml(s.grade) + '阶' + escapeHtml(s.type || '') + '</span>' +
        '</div>' +
        '<div class="skill-desc">' + escapeHtml(s.desc || '') + '</div>' +
        '<div style="display:flex;justify-content:space-between;font-size:10px;color:var(--text-muted);margin-bottom:2px;">' +
          '<span>熟练度</span><span>' + mastery + '%</span>' +
        '</div>' +
        '<div class="skill-mastery-track"><div class="skill-mastery-fill" style="width:' + mastery + '%;"></div></div>' +
      '</div>';
    });
  }
  html += '</div>';
  body.innerHTML = html;
}

// -- Tab: 关系 --
function renderSummaryRelationships(body) {
  var rels = GameState.player.relationships;
  var html = '<div class="summary-section"><h4>人物关系';
  html += '<span style="font-size:11px;color:var(--text-muted);margin-left:8px;">共 ' + rels.length + ' 人</span></h4>';
  if (rels.length === 0) {
    html += '<div style="text-align:center;padding:40px;color:var(--text-dim);font-size:13px;">暂无关系记录</div>';
  } else {
    rels.forEach(function(r) {
      if(String(r.id).startsWith('rel-user-')){
        html+='<div class="rel-card"><div class="rel-info"><div class="rel-name">'+escapeHtml(r.name)+'</div><div class="rel-status">'+
          escapeHtml(CreationRules.contactText(r,GameState.player.exploration?.locationId||GameState.player.startLocation))+'</div></div></div>';
        return;
      }
      if(r.status==='线索待确认'){
        html+='<div class="rel-card"><div class="rel-info"><div class="rel-name">'+escapeHtml(r.name)+'</div><div class="rel-status">'+
          escapeHtml([r.status,r.source,r.location,r.attitude,'好感未知'].filter(Boolean).join(' · '))+'</div></div></div>';
        return;
      }
      var affinity = summaryNumber(r.affinity);
      var affColor = affinity >= 80 ? 'var(--ok)' : affinity >= 50 ? 'var(--gold-ink)' : affinity >= 20 ? 'var(--coin-copper)' : 'var(--danger-ink)';
      html += '<div class="rel-card">' +
        '<div class="rel-avatar">' + escapeHtml(r.name ? r.name[0] : '?') + '</div>' +
        '<div class="rel-info">' +
          '<div class="rel-name">' + escapeHtml(r.name) + '</div>' +
          '<div class="rel-status" style="color:' + affColor + ';">' + escapeHtml(r.status || '中立') + ' · 好感度 ' + affinity + '</div>' +
          '<div class="rel-affinity-bar"><div class="rel-affinity-fill" style="width:' + Math.min(100, Math.max(0, affinity)) + '%;background:' + affColor + ';"></div></div>' +
        '</div>' +
      '</div>';
    });
  }
  html += '</div>';
  body.innerHTML = html;
}

// -- Tab: 天赋 --
function renderSummaryTalents(body) {
  var tids = GameState.player.talents;
  var html = '<div class="summary-section"><h4>天赋词条';
  html += '<span style="font-size:11px;color:var(--text-muted);margin-left:8px;">共 ' + tids.length + ' 项</span></h4>';
  if (tids.length === 0) {
    html += '<div style="text-align:center;padding:40px;color:var(--text-dim);font-size:13px;">暂无天赋</div>';
  } else {
    TALENT_TIERS.forEach(function(tier) {
      var hasTier = false;
      var tierHtml = '';
      TALENTS[tier.key].forEach(function(t) {
        if (tids.indexOf(t.id) >= 0) {
          hasTier = true;
          tierHtml += '<span class="talent-chip selected" style="border-color:' + tier.color + '33;cursor:default;">' + t.name + '</span> ';
        }
      });
      if (hasTier) {
        html += '<div style="margin-bottom:10px;"><span style="font-size:12px;color:var(--ink);border-left:4px solid ' + tier.color + ';padding-left:6px;font-weight:500;">' + tier.label + ' · ' + tier.cost + '点</span><div style="margin-top:4px;">' + tierHtml + '</div></div>';
      }
    });
  }
  html += '</div>';
  body.innerHTML = html;
}

// -- Tab: 经历 --
function renderSummaryHistory(body) {
  var history = GameState.player.history;
  var html = '<div class="summary-section"><h4>经历日志</h4><div class="timeline">';
  if (history.length === 0) {
    html += '<div style="text-align:center;padding:40px;color:var(--text-dim);font-size:13px;">人生尚未书写</div>';
  } else {
    history.forEach(function(h) {
      html += '<div class="timeline-entry"><div class="timeline-time">' + escapeHtml(h.time) + '</div><div class="timeline-text">' + escapeHtml(h.text) + '</div></div>';
    });
  }
  html += '</div></div>';
  body.innerHTML = html;
}

function addHistory(text) {
  GameState.player.history.unshift({
    time: getTimeString(),
    text: text
  });
  // Keep max 100 entries
  if (GameState.player.history.length > 100) GameState.player.history.length = 100;
}

// ==============================
// RETURN TO TITLE
// ==============================

function returnToTitle() {
  showModal(
    '<h3 style="margin-bottom:12px;">返回主页面</h3>' +
    '<p style="font-size:13px;color:var(--text-body);margin-bottom:16px;">返回前会保存可继续的进度，手动存档数量不变。确认返回吗？</p>' +
    '<div style="display:flex;gap:10px;justify-content:flex-end;">' +
      '<button class="text-btn" onclick="closeAllModals()">取消</button>' +
      '<button class="summary-action-btn" onclick="confirmReturnToTitle()">确认返回</button>' +
    '</div>'
  );
}

async function confirmReturnToTitle() {
  if (GameState.phase !== 'game' || confirmReturnToTitle.pending) return false;
  stopTavernStream();
  if (tavernState.isSending) { showToast('推演正在停止，请稍后再次返回', 'info'); return; }
  confirmReturnToTitle.pending = true;
  try {
    if (!await SaveManager.saveProgress()) return false;
  } finally { confirmReturnToTitle.pending = false; }
  closeAllModals();
  GameState.phase = 'title';
  showView('view-title');
  showToast('已返回主页面，进度已保存','success');
  // Reset sidebar active
  document.querySelectorAll('.sidebar-btn').forEach(function(b) { b.classList.remove('active'); });
  var worldmapBtn = document.querySelector('[data-view="worldmap"]');
  if (worldmapBtn) worldmapBtn.classList.add('active');
  if (typeof TitleMenu !== 'undefined') TitleMenu.render();
  return true;
}

// ==============================
// TAVERN / SILLYTAVERN INTEGRATION (Vanilla JS)
// ==============================

// -- Database (opened only after GameTabs grants the writer lock) --
// Opening IndexedDB before the lock is acquired lets a stalled page keep a
// connection alive while another tab is trying to start. initTavernDB opens it
// after the writer has been selected.
var db = null;

// -- Types (as factory functions) --
function createLorebookEntry(overrides) {
  var def = { id: crypto.randomUUID(), keys: [], secondaryKeys: [], content: '', enabled: true, comment: '', constant: false, selective: false, position: 0 };
  for (var k in overrides) { if (overrides.hasOwnProperty(k)) def[k] = overrides[k]; }
  return def;
}
function createLorebook(overrides) {
  var def = { id: crypto.randomUUID(), name: '新世界书', entries: [], createdAt: Date.now() };
  for (var k in overrides) { if (overrides.hasOwnProperty(k)) def[k] = overrides[k]; }
  return def;
}
function createPreset(overrides) {
  var def = {
    id: crypto.randomUUID(), name: '默认预设', createdAt: Date.now(),
    // Model settings
    settings: { openai_model:'', temp_openai:0.8, openai_max_tokens:1024, top_p_openai:1, freq_pen_openai:0, pres_pen_openai:0, stream_openai:true, top_k:0, min_p:0, repetition_penalty:1 },
    // Legacy fields (derived from prompts)
    prompt_main: '', prompt_nsfw: '', jailbreak: '',
    // SillyTavern-style prompts array
    prompts: [
      { identifier:'main', name:'主提示词', enabled:true, injection_position:0, injection_depth:4, injection_order:100, role:'system', content:'', system_prompt:true, marker:false, forbid_overrides:true, injection_trigger:[] },
      { identifier:'nsfw', name:'NSFW提示词', enabled:true, injection_position:0, injection_depth:4, injection_order:100, role:'system', content:'', system_prompt:true, marker:false, forbid_overrides:false, injection_trigger:[] },
      { identifier:'jailbreak', name:'越狱提示', enabled:true, injection_position:0, injection_depth:4, injection_order:100, role:'user', content:'', system_prompt:true, marker:false, forbid_overrides:false, injection_trigger:[] },
      { identifier:'worldInfoBefore', name:'World Info (before)', enabled:true, injection_position:0, injection_depth:4, injection_order:100, role:'system', content:'', system_prompt:true, marker:true, forbid_overrides:false, injection_trigger:[] },
      { identifier:'charDescription', name:'Char Description', enabled:true, injection_position:0, injection_depth:4, injection_order:100, role:'system', content:'', system_prompt:true, marker:true, forbid_overrides:false, injection_trigger:[] },
      { identifier:'charPersonality', name:'Char Personality', enabled:true, injection_position:0, injection_depth:4, injection_order:100, role:'system', content:'', system_prompt:true, marker:true, forbid_overrides:false, injection_trigger:[] },
      { identifier:'scenario', name:'Scenario', enabled:true, injection_position:0, injection_depth:4, injection_order:100, role:'system', content:'', system_prompt:true, marker:true, forbid_overrides:false, injection_trigger:[] },
      { identifier:'worldInfoAfter', name:'World Info (after)', enabled:true, injection_position:0, injection_depth:4, injection_order:100, role:'system', content:'', system_prompt:true, marker:true, forbid_overrides:false, injection_trigger:[] },
      { identifier:'personaDescription', name:'Persona Description', enabled:true, injection_position:0, injection_depth:4, injection_order:100, role:'system', content:'', system_prompt:true, marker:true, forbid_overrides:false, injection_trigger:[] },
      { identifier:'chatHistory', name:'Chat History', enabled:true, injection_position:0, injection_depth:4, injection_order:100, role:'system', content:'', system_prompt:true, marker:true, forbid_overrides:false, injection_trigger:[] },
      { identifier:'userInput', name:'User Input', enabled:true, injection_position:0, injection_depth:4, injection_order:100, role:'system', content:'', system_prompt:true, marker:true, forbid_overrides:false, injection_trigger:[] }
    ],
    // Prompt order (character-specific)
    prompt_order: [{ character_id: 100000, order: [] }],
    // Display order in editor
    promptOrder: [
      { id:'main', name:'主提示词', enabled:true },
      { id:'nsfw', name:'NSFW提示词', enabled:true },
      { id:'worldInfoBefore', name:'World Info (before)', enabled:true },
      { id:'charDescription', name:'Char Description', enabled:true },
      { id:'charPersonality', name:'Char Personality', enabled:true },
      { id:'scenario', name:'Scenario', enabled:true },
      { id:'worldInfoAfter', name:'World Info (after)', enabled:true },
      { id:'personaDescription', name:'Persona Description', enabled:true },
      { id:'jailbreak', name:'越狱提示', enabled:true },
      { id:'chatHistory', name:'Chat History', enabled:true },
      { id:'userInput', name:'User Input', enabled:true }
    ]
  };
  for (var k in overrides) { if (overrides.hasOwnProperty(k)) def[k] = overrides[k]; }
  return def;
}

// Helper: get prompt by identifier
function getPresetPrompt(preset, identifier) {
  if (!preset || !preset.prompts) return null;
  return preset.prompts.find(function(p) { return p.identifier === identifier; }) || null;
}

// Helper: create a new prompt entry
function createPresetPrompt(overrides) {
  var def = { identifier: crypto.randomUUID(), name:'新提示词', enabled:true, injection_position:0, injection_depth:4, injection_order:100, role:'system', content:'', system_prompt:false, marker:false, forbid_overrides:false, injection_trigger:[] };
  for (var k in overrides) { if (overrides.hasOwnProperty(k)) def[k] = overrides[k]; }
  return def;
}
function createChatSession(overrides) {
  var def = { id: crypto.randomUUID(), lifeId:GameState.player.lifeId||null, name:'', messages:[], characterName:'', userName:'玩家', presetId:'', lorebookIds:[], variables:{}, memoryTable:{version:1,small:[],large:[],facts:[],threads:[],stats:{messages:0,compressed:0,updatedAt:0}}, playerState:null, openWorldState:null, createdAt:Date.now(), updatedAt:Date.now() };
  for (var k in overrides) { if (overrides.hasOwnProperty(k)) def[k] = overrides[k]; }
  return def;
}
function createChatMessage(role, content) {
  return { id: crypto.randomUUID(), role: role, content: content, timestamp: Date.now() };
}

// -- Tavern State --

function getActiveChat() {
  return tavernState.chats.find(function(c) { return c.id === tavernState.activeChatId; }) || null;
}

// -- Lorebook Engine --
function matchLorebookEntries(userInput, lorebooks, existingMatches) {
  var s = (typeof tavernState!=='undefined' && tavernState.tavernSettings) || {};
  var cfg = TavernWiring.options(s);
  return TavernCore.matchLorebooks(userInput, lorebooks, {existing:existingMatches,budget:cfg.budget,maxDepth:cfg.maxDepth});
}

// -- Variable System --
function extractVariables(text) {
  var updates = {};
  var cleanedText = text;
  var re = /<var\s+name\s*=\s*"([^"]+)"\s+value\s*=\s*"([^"]+)"\s*\/>/gi;
  var match;
  while ((match = re.exec(text)) !== null) {
    updates[match[1]] = match[2];
    cleanedText = cleanedText.replace(match[0], '');
  }
  return { cleanedText: cleanedText.trim(), updates: updates };
}

function mergeVariables(current, updates) {
  return Object.assign(TavernCore.clone(current || {}), TavernCore.clone(updates || {}));
}

// -- Parse Game Mode Output (configurable custom tags) --
function getOutputTags() {
  // Allow user-configured custom tags via settings, default to 6 standard tags
  var s = (tavernState && tavernState.tavernSettings && tavernState.tavernSettings.customTags) ? tavernState.tavernSettings.customTags : null;
  if (!s || !s.length) return ['maintext','option','sum','vars','thinking','think'];
  // Ensure maintext and option are always present for UI compatibility
  var tags = s.slice();
  if (tags.indexOf('maintext') < 0) tags.unshift('maintext');
  if (tags.indexOf('option') < 0) tags.splice(1, 0, 'option');
  return tags;
}

function parseGameModeOutput(rawText) {
  return TavernCore.parseOutput(rawText,getOutputTags());
}

// -- Prompt Assembler --
function prepareTavernRequest(chat, content, history, preview, questPlayer, generationType, presetOverride, scene, transformed, isolatedLore, scanResult) {
  if(typeof FeatureRuntime!=='undefined' && FeatureRuntime.conversationReady && !FeatureRuntime.conversationReady()){
    var args=Array.from(arguments);
    return FeatureRuntime.ensureConversation().then(()=>prepareTavernRequest(...args));
  }
  if(preview && typeof SceneDialogue!=='undefined' && SceneDialogue.enabled() && !scanResult){
    var draft=document.getElementById('tavern-input');
    scene=SceneDialogue.capture(draft && content.trim()===draft.value.trim()?SceneDialogue.intent(content.trim()):null);
  }
  var turnPlace=scene?.world||WorldState;
  var openWorldState=(chat&&chat.turnWorldOverride)||GameState.openWorldState||{};
  var location=turnPlace.location+' · '+(turnPlace.specificSpot||'');
  var card=typeof OpenWorldRuntime!=='undefined'?OpenWorldRuntime.normalizeCharacterCard(chat.characterCard||tavernState.characterCard||{}):(chat.characterCard||tavernState.characterCard||{});
  var selection=scanResult||TavernWiring.resolve({player:GameState.player,chat:chat,card:card,settings:tavernState.tavernSettings,
    books:tavernState.lorebooks,presets:tavernState.presets,presetOverride:presetOverride,
    location:location,generationType:generationType,isolatedLore:isolatedLore,seed:chat.loreSeed,
    input:content,history:history,regexes:transformed?.scripts??(typeof regexScripts!=='undefined'?regexScripts:[])});
  if(selection.then)return selection.then(resolved=>prepareTavernRequest(chat,content,history,preview,questPlayer,generationType,presetOverride,scene,transformed,isolatedLore,resolved));
  var result=assembleTavernPrompt({preset:selection.preset,characterCard:card,userInput:selection.input,hasTurnInput:!!content,authorNote:selection.note,
    generationType:generationType||'normal',history:selection.history,variables:chat.variables||{},lorebookMatches:selection.matches,
    location:location,userName:selection.userName,preview:!!preview,openWorldState:openWorldState,memoryTable:chat.memoryTable||{},
    pendingBattleSkills:chat.pendingBattleSkills||[],summaryPlayer:questPlayer||GameState.player,scene:scene});
  var included=new Set(result.includedLore||[]);
  selection.trace.forEach(function(row){
    if(row.status!=='matched')return;
    row.status=included.has(JSON.stringify([row.bookId,row.entryId]))?'included':'preset-disabled';
  });
  var requestOptions=TavernCore.presetOptions(selection.preset);
  if(scene)SceneDialogue.route(requestOptions,scene);
  var selectedApi=TavernCore.apiFor(GameState.settings,requestOptions);
  var wire=selectedApi?TavernCore.requestBody(selectedApi,result.messages,Object.assign({},requestOptions,{model:TavernCore.modelFor(selectedApi,requestOptions)}),requestOptions.stream):null;
  return {chatId:chat.id||null,selection:selection,result:result,requestOptions:requestOptions,wire:wire,parameterReport:TavernCore.presetReport(selection.preset,selectedApi?.backend||'openai')};
}

function assembleTavernPrompt(opts) {
  opts = opts || {};
  var preset = opts.preset;
  const minor=typeof CreationRules!=='undefined' && CreationRules.isMinor(GameState.player);
  if(minor && preset) {
    preset={...preset,prompt_nsfw:'',jailbreak:''};
    if(Array.isArray(preset.prompts))preset.prompts=preset.prompts.filter(p=>!['nsfw','jailbreak'].includes(p.identifier));
  }
  var charCard = opts.characterCard || (tavernState && tavernState.characterCard) || null;
  var userName = (GameState.player.name || '').trim() || opts.userName || '玩家';
  var charName = charCard ? charCard.name : '角色';
  var userInput = opts.userInput || '';
  var history = opts.history || [];
  var variables = opts.variables || {};
  var lorebookMatches = opts.lorebookMatches || [];
  var location = opts.location || '加玛帝国·乌坦城';

  var plan = TavernCore.promptPlan({preset:preset, characterCard:charCard, userName:userName,
    location:location, lorebookMatches:lorebookMatches,authorNote:opts.authorNote,generationType:opts.generationType||'normal'});
  var gameplay = TurnRuntime.promptContext(opts, charCard, userName);
  var systemParts = gameplay.parts;
  if (minor) systemParts.unshift('主角未成年。仅生成适龄的冒险、修炼与日常互动，禁止成人内容或相关行动与状态。');

  // Style guide, dice pool, NPC rules, title rules, protocol — guarded
  try {
    if (typeof getStyleGuide === 'function') systemParts.push('【文体指导】\n' + getStyleGuide());
  } catch(e) {}
  try {
    if (!opts.preview && typeof generateDicePool === 'function' && typeof getDicePoolText === 'function') {
      generateDicePool();
      systemParts.push('[协议：公平骰池]\n检定规则：本次判定可用骰池(可根据情景选择一个骰子进行调用，只能使用以下的骰子，禁止随机)：\n' + getDicePoolText() + '\n[/协议：公平骰池]');
    }
  } catch(e) {}
  systemParts.push('【NPC生成规则】\n' + (typeof NPC_DYNAMIC_RULES !== 'undefined' ? NPC_DYNAMIC_RULES.join('\n') : ''));
  systemParts.push('【称谓规则】\n严格按境界差距使用称谓——道友(同辈或接近)、前辈(高于己者)、晚辈(低于己者)。称谓错误可能招致杀身之祸。');
  try {
    var protocolText = typeof buildProtocolSystemPrompt === 'function' ? buildProtocolSystemPrompt() : '';
    if (protocolText) systemParts.push(protocolText);
  } catch(e) {}

  // Variables injection
  var varKeys = Object.keys(variables);
  if (varKeys.length > 0) {
    var varText = '【当前状态变量】\n';
    varKeys.forEach(function(k) { varText += k + ': ' + variables[k] + '\n'; });
    systemParts.push(varText);
  }

  // Branch options + upstore format instruction
  var ts = tavernState.tavernSettings || {};
  if (ts.pureTextMode) {
    // 纯文本正文不使用 XML/HTML 标签；后台元数据仅按下述例外附加
    systemParts.push(
      '【纯文本模式 · 最高优先级】\n' +
      '可见正文使用纯文本；后台元数据仅按下述明确列出的例外附加。以下规则覆盖其他与纯文本模式冲突的格式指令：\n' +
      '1. 可见正文禁止使用标签。除下述明确允许的后台元数据块外，整个回复禁止输出 <blockquote>、<aside>、<branches>、<div>、<span>、<section>、<p>、<ui_sys>、<content>、<card>、<store>、<upstore>、<cultivation_card>、<scene_checkpoint> 或任何 <> 包裹的结构。\n' +
      '2. 可见正文禁止使用 HTML 或 XML 标签，也不得用 Markdown 代码块包裹标签来规避限制。后台元数据块仅按下述例外输出。\n' +
      '3. 请以纯文本自然段落格式输出正文。段落之间用空行分隔。\n' +
      '4. NPC 台词使用中文引号直接书写，如：薰儿轻声道："萧炎哥哥在想什么呢？"\n' +
      '5. 内心独白使用括号直接嵌入正文，如：（她心中暗想，萧炎哥哥今日似乎格外沉默。）\n' +
      '6. 如果需要在正文末尾提供选项分支，请用纯文本格式列出，格式为：【选项】\\n- 选项1\\n- 选项2\\n...\n' +
      '7. 禁止输出任何 data- 属性、class 属性、style 属性或任何 HTML 属性。\n' +
      '违反以上任何一条规则都会导致输出被拒绝。请严格遵守纯文本格式。'
    );
  } else {
    systemParts.push('【输出格式要求】\n正文沿用当前启用预设指定的容器：<game>、<content> 或 ## maintext 均可；预设没有指定时使用 ## maintext。正文直接输出自然、连贯的中文叙事，不要将整段中文转写成 Unicode 转义，也不要用同音字或生造词替换正常汉字；不要给普通词语附加原词重复、同义解释或纠错式括注（如目光（目光）、收藏（收藏））；直接描写笑声、动作与语气，避免无意义的拟声词加（笑）等编辑标记；人物、物品与地名保持既有写法。整轮只写一份完整正文，不要为兼容前端再输出一份缩写的 ## maintext，也不要把正文改成摘要。预设中的字数要求统计可见正文，不包括思考、总结、选项和后台元数据。\n\n行动选项仅使用一个 <branches></branches> 块输出，不再另写 Markdown 选项段落或重复列出同一组选项。在正文后必须生成以下选项分支:\n<branches>\n[快速推进的行动]\n[最合理的行动]\n[最中立的行动]\n[最善良的行动]\n[NSFW的行动]\n</branches>\n\n同时必须紧跟<upstore></upstore>变量更新块:\n<upstore>\naddSmallSum:变量名:增量\nset:变量名:值\n</upstore>\n\n## sum\n(一句话总结，不替代正文)\n\n如有内心独白请放入 ## thinking 标题对应的段落中。');
  }

  systemParts.push(...gameplay.afterFormat);

  // Attach preferences only to the outgoing request, after regex and lorebook scanning.
  var extraGameplay = GameState.settings.gameplayExtras || {};
  var gameplayPrompts = (minor ? [] : [extraGameplay.clear, extraGameplay.shushan, extraGameplay.intense, GameState.settings.gameplayPrompt])
    .filter(gameplay => gameplay?.enabled === true && typeof gameplay.text === 'string' && gameplay.text.trim())
    .map(gameplay => gameplay.text.trim().slice(0, 12000));
  if ((opts.hasTurnInput ?? !!userInput) && gameplayPrompts.length) {
    var gameplayText = '【本轮附加提示】\n请应用以下提示，直接回复本轮内容，无需复述提示。\n\n' + gameplayPrompts.join('\n\n');
    if (plan.generationType === 'continue' && plan.settings.continue_prefill) systemParts.push(gameplayText);
    else userInput = userInput ? userInput + '\n\n' + gameplayText : gameplayText;
  }
  if(minor)systemParts=systemParts.map(s=>s.replace('[NSFW的行动]','[谨慎观察的行动]').replaceAll('日常/温馨/NSFW','日常/温馨'));
  var systemMsg = systemParts.join('\n\n');

  var settings = preset && preset.settings || {};
  var promptOptions={plan:plan,system:systemMsg,history:history,userInput:userInput,
    maxContext:settings.openai_max_context || 32768,maxOutput:settings.openai_max_tokens || 1024};
  var sceneText=gameplay.scene?.(false) || '';
  var composed;
  if(sceneText){
    try { composed=TavernCore.composePrompt({...promptOptions,system:systemMsg+'\n\n'+sceneText});systemMsg+='\n\n'+sceneText; }
    catch(error){
      if(!error.message.includes('超出上下文预算'))throw error;
      var shortScene=gameplay.scene(true);
      composed=TavernCore.composePrompt({...promptOptions,system:systemMsg+'\n\n'+shortScene});systemMsg+='\n\n'+shortScene;
    }
  }
  if(!composed)composed=TavernCore.composePrompt(promptOptions);
  composed.sceneIncluded=!!sceneText&&systemMsg.endsWith(sceneText);
  composed.systemMsg = systemMsg;
  return composed;
}

// -- Stream Parser (robust with buffer cap & partial-chunk recovery) --
function StreamParser() { return TavernCore.streamParser();
}

// -- API Router (SillyTavern-style routing) --
function getTavernApi(purpose) {
  return TavernCore.apiFor(GameState.settings,{purpose});
}

function resolveModel(api, opts) {
  return TavernCore.modelFor(api,opts);
}

async function callLLM(messages, opts) {
  opts = Object.assign({}, opts || {});
  var target = TavernCore.connection(GameState.settings, opts);
  var api = TavernCore.clone(target.api);
  opts.model = target.model;
  if(typeof opts.onRequestTarget==='function'&&typeof ModelProbeCore!=='undefined')opts.onRequestTarget(ModelProbeCore.target(api,opts.model));
  var text = await TavernCore.request(api, messages, opts);
  return {choices:[{message:{content:text}}]};
}

// 将 messages 数组转为 KoboldCPP prompt 格式
function messagesToKoboldPrompt(messages) {
  var prompt = '';
  messages.forEach(function(m) {
    if (m.role === 'system') prompt += '[设定: ' + m.content + ']\n';
    else if (m.role === 'user') prompt += '\n修士: ' + m.content + '\n';
    else if (m.role === 'assistant') prompt += '\n天道: ' + m.content + '\n';
  });
  prompt += '\n天道:';
  return prompt;
}

async function callLLMStream(messages, opts, onChunk) {
  opts = Object.assign({}, opts || {});
  var target = TavernCore.connection(GameState.settings, opts);
  var api = TavernCore.clone(target.api);
  opts.model = target.model;
  if(typeof opts.onRequestTarget==='function'&&typeof ModelProbeCore!=='undefined')opts.onRequestTarget(ModelProbeCore.target(api,opts.model));
  return TavernCore.request(api, messages, opts, onChunk);
}

// -- Tavern Database Operations --
async function initTavernDB(signal) {
  const active=()=>!signal?.aborted&&(typeof GameTabs==='undefined'||GameTabs.canWrite());
  if(!active())return;
  tavernState.isLoading = true;
  try {
    const database = db || (db = GameStorage.openDatabase());
    var {books:l, presets:p, card, settings:s, chats:c} = await GameStorage.readLibrary(database);
    if(!active())return;

    if (!l.length) { var defaultBook = createDefaultLorebook(); await database.lorebooks.put(defaultBook); l = [defaultBook]; }
    if(!active())return;
    if(typeof upgradeLoreCatalogBooks==='function')l=await upgradeLoreCatalogBooks(l,signal,database);
    if(!active())return;
    for (var bi = 0; bi < l.length; bi++) {
      if(!active())return;
      if(l[bi].catalogVersion>=3||l[bi].catalogArchive)continue;
      if (DoupoUserFlames.migrateBook(l[bi])) await database.lorebooks.put(l[bi]);
      if(!active())return;
      if (typeof LoreCanon!=='undefined' && LoreCanon.migrateBook(l[bi])) await database.lorebooks.put(l[bi]);
      if(!active())return;
      if (l[bi].engineVersion === 2) continue;
      (l[bi].entries || []).forEach(function(e) { if (e.selective && !(e.secondaryKeys || []).length) { e.excludeRecursion = true; e.selective = false; } });
      l[bi].engineVersion = 2; await database.lorebooks.put(l[bi]);
    }
    if(!active())return;
    tavernState.lorebooks = l;

    tavernState.presets = p.length > 0 ? p : [createPreset()];
    tavernState.characterCard = card || createDefaultCharacterCard();
    tavernState.tavernSettings = s || createDefaultTavernSettings();
    GameStorage.recover(s);
    // 迁移旧配置——补充缺少的字段
    if (tavernState.tavernSettings.pureTextMode === undefined) tavernState.tavernSettings.pureTextMode = false;
    if(!GameState.player.lifeId && GameState.player.name && GameState.player.race)GameState.player.lifeId=c.find(chat=>chat.id===s?.activeChatId)?.lifeId||crypto.randomUUID();
    if(GameState.player.lifeId && typeof TimeRewind!=='undefined' && typeof SaveManager!=='undefined'){
      try{
        const rewind = await database.tavernSettings.get('rewind:'+GameState.player.lifeId);
        if(!active())return;
        TimeRewind.snapshots=SaveManager.loadRewind(rewind);
      } catch{if(active())showToast('旧回溯点无法读取，可从完整备份恢复','error');}
    }
    if(!active())return;
    var legacyChats=GameState.player.lifeId?c.filter(function(chat){return !chat.lifeId;}):[];
    legacyChats.forEach(function(chat){chat.lifeId=GameState.player.lifeId;});
    if(legacyChats.length)await database.chats.bulkPut(legacyChats);
    if(!active())return;
    tavernState.chats = c;
    var lifeChats=GameState.player.lifeId?c.filter(function(chat){return !chat.lifeId||chat.lifeId===GameState.player.lifeId;}):[];
    tavernState.activeChatId = s && lifeChats.some(function(chat) { return chat.id === s.activeChatId; }) ? s.activeChatId : (lifeChats[0] ? lifeChats[0].id : null);
    tavernState.activeLorebookIds = tavernState.tavernSettings.activeLorebookIds || [];
    // Restore tavern settings from localStorage (dual-save — takes priority over DB defaults)
    syncTavernSettingsFromLocal();
    if (typeof LorebookCore!=='undefined' && active()) {
      var assignments=LorebookCore.cardAssignments(tavernState.characterCard,c,l,()=>crypto.randomUUID());
      var changedCard=assignments.card!==tavernState.characterCard;
      if(changedCard||assignments.chats.length||assignments.books.length)await GameTransactions.write([database.characterCard,database.chats,database.lorebooks],async function(){
        if(changedCard)await database.characterCard.put(assignments.card);
        if(assignments.chats.length)await database.chats.bulkPut(assignments.chats);
        if(assignments.books.length)await database.lorebooks.bulkPut(assignments.books);
      },{signal});
      if(!active())return;
      tavernState.characterCard=assignments.card;
      tavernState.lorebooks.push(...assignments.books);
    }
    if (p.length === 0) await database.presets.put(tavernState.presets[0]);
    if(!active())return;
    if (!card) await database.characterCard.put(tavernState.characterCard);
    if(!active())return;
    if (!s) await database.tavernSettings.put(tavernState.tavernSettings);
    if(!active())return;
    saveToLocalStorage();
    tavernState.isLoading = false;
  } catch(e) {
    if(!active())return;
    console.error('Tavern DB init error:', e);
    throw e;
  }
}

async function upgradeLoreCatalogBooks(books, signal, database=db) {
  if(typeof LoreCatalog==='undefined')return books;
  var output=[],archives=[];
  for(var book of books){
    try{
      var upgraded=await LoreCatalog.upgrade(book);
      if(signal?.aborted)return books;
      if(!upgraded){output.push(book);continue;}
      await GameTransactions.write([database.lorebooks],async function(){
        if(!await database.lorebooks.get(upgraded.archive.id))await database.lorebooks.put(upgraded.archive);
        await database.lorebooks.put(upgraded.book);
      },{signal});
      output.push(upgraded.book);
      if(!books.some(function(b){return b.id===upgraded.archive.id;}))archives.push(upgraded.archive);
    }catch(error){if(signal?.aborted)return books;console.warn('世界书升级未写入，保留旧版：'+error.message);output.push(book);}
  }
  return output.concat(archives);
}

function createDefaultLorebook() {
  if(typeof ContentPackCore!=='undefined'&&ContentPackCore.get('doupo'))return ContentPackCore.createLorebook('doupo',createLorebook,createLorebookEntry);
  return LoreCatalog.create(createLorebook,createLorebookEntry);
}

function createDefaultCharacterCard() {
  return {...LorebookCore.defaultCard(),createdAt:Date.now()};
}

function createDefaultTavernSettings() {
  return {
    id: 'main',
    characterName: '斗破苍穹',
    userName: '玩家',
    activePresetId: '',
    activeLorebookIds: [],
    customTags: ['maintext','option','sum','vars','thinking','think'],
    activeSecondaryApi: '',
    pureTextMode: false,  // 纯文本模式：开启后禁止模型输出 XML/HTML 标签
    createdAt: Date.now()
  };
}

// -- Build Tavern UI --
function buildTavern() {
  var container = document.getElementById('game-view-tavern');
  if (!container) return;
  var previousInput=document.getElementById('tavern-input');
  container.innerHTML =
    '<div class="tavern-container">' +
      '<div class="tavern-body">' +
        '<div class="tavern-main" style="flex:1;">' +
          "<header class=\"tavern-toolbar\"><div class=\"tavern-heading\"><span class=\"tavern-heading-mark\">卷</span><div><h2>命途 · 修行录</h2><p>斗气大陆 · 你的故事正在继续</p></div></div><nav class=\"tavern-tools\" aria-label=\"对话操作\"><button class=\"tavern-tool\" onclick=\"regenerateLastTavern()\" title=\"重新生成本轮回复\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M4 10a8 8 0 1 1 2 8M4 4v6h6\"/></svg><span>重演</span></button><button class=\"tavern-tool\" onclick=\"continueTavernStream()\" title=\"继续当前故事\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"m8 5 7 7-7 7M18 5v14\"/></svg><span>续写</span></button><span class=\"tavern-tools-divider\" aria-hidden=\"true\"></span><button id=\"tavern-rewind-btn\" class=\"tavern-tool\" onclick=\"openTimeRewind()\" title=\"恢复当前会话的历史快照\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M3 11a9 9 0 1 1 3 8M3 5v6h6M12 7v5l3 2\"/></svg><span id=\"tavern-rewind-label\">回溯 · 0</span></button><button id=\"tavern-map-proposal\" class=\"tavern-tool\" hidden onclick=\"switchGameView('worldmap',document.getElementById('sidebar-worldmap'))\" title=\"查看并确认模型提出的地图行动\"><span>地图建议</span></button><button class=\"tavern-tool danger\" onclick=\"resetTavernContext()\" title=\"清空当前会话，会再次确认\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5m4-5v5\"/></svg><span>重置</span></button></nav></header>" +
          '<div class="tavern-messages" id="tavern-messages"></div>' +
          '<button type="button" id="tavern-failure-jump" class="text-btn" hidden>推演失败，查看原因</button>' +
          '<div class="tavern-connection" id="tavern-connection" hidden><span role="status"></span><button type="button" class="text-btn" onclick="openConnectionSettings()">去配置</button></div>' +
          '<div id="scene-draft-label" class="composer-caption" hidden><span></span> <button type="button" class="text-btn" onclick="SceneDialogue.detach()">解除场景关联</button></div>' +
          '<div class="tavern-input-bar">' +
            '<textarea class="tavern-input" id="tavern-input" rows="2" aria-label="书写你的行动" placeholder="此刻，你想做些什么？" oninput="SceneDialogue.edited(this)" onkeydown="handleTavernKeydown(event)"></textarea>' +
            '<button class="tavern-send-btn" id="tavern-send-btn" onclick="sendTavernMessage()">推演</button>' +
          '</div>' +
        '</div>' +
      '</div>' +
    '</div>';
  var nextInput=document.getElementById('tavern-input');
  TurnRuntime.bindComposer(nextInput, previousInput);
  if(typeof GameTabs!=='undefined')GameTabs.restoreDraft(nextInput);
  if(typeof SceneDialogue!=='undefined')SceneDialogue.showBinding();
  renderTavernMessages();
  updateTavernInfo();
}

function renderTavernSessionList() {
  var list = document.getElementById('tavern-session-list');
  if (!list) return;
  if (tavernState.chats.length === 0) {
    list.innerHTML = '<div style="padding:12px;text-align:center;color:var(--text-dim);font-size:11px;">暂无对话<br/>点击 + 新建开始</div>';
    return;
  }
  list.innerHTML = tavernState.chats.map(function(c) {
    var active = c.id === tavernState.activeChatId;
    var date = new Date(c.updatedAt);
    var dateStr = date.getMonth()+1 + '/' + date.getDate() + ' ' + date.getHours() + ':' + String(date.getMinutes()).padStart(2,'0');
    return '<div class="tavern-session-item' + (active ? ' active' : '') + '" onclick="switchTavernChat(' + TavernCore.handlerArg(c.id) + ')">' +
      '<div class="sess-name">' + escapeHtml(c.name || '未命名') + '</div>' +
      '<div class="sess-meta">' + c.messages.length + '条消息 · ' + dateStr + (c.battle?.status==='active'?' · 战斗中':c.battle?.status==='report-pending'?' · 待发送战报':'') + '</div>' +
    '</div>';
  }).join('');
}

function renderTavernMessages(sourceId) {
  if(typeof ModelProbeUI!=='undefined')ModelProbeUI.sync();
  var msgs = document.getElementById('tavern-messages');
  if (!msgs) return;
  var chat = getActiveChat();
  var jump = document.getElementById('tavern-failure-jump');
  if (jump && (sourceId || !chat || msgs._renderedChatId !== chat.id)) jump.hidden = true;
  var editor = document.getElementById('tavern-input');
  if (editor?.draftOwner !== undefined) {
    TurnRuntime.bindComposer(editor,editor);
    TurnRuntime.refreshConnection();
  }
  var previousTop = msgs.scrollTop;
  var followBottom = msgs._renderedChatId !== (chat && chat.id) || msgs.scrollHeight - msgs.clientHeight - previousTop <= 48;
  function restoreScroll() {
    // Restore synchronously so later source-link navigation is never overridden.
    var behavior = msgs.style.scrollBehavior;
    msgs.style.scrollBehavior = 'auto';
    msgs.scrollTop = followBottom ? msgs.scrollHeight : previousTop;
    msgs.style.scrollBehavior = behavior;
    msgs._renderedChatId = chat ? chat.id : null;
  }
  if (!chat) {
    msgs.innerHTML = '<div style="text-align:center;padding:40px;color:var(--text-dim);">选择一个对话或创建新对话开始角色扮演</div>';
    msgs._lastRenderedCount = 0;
    restoreScroll();
    return;
  }
  if (chat.messages.length === 0) {
    msgs.innerHTML = '<div style="text-align:center;padding:40px;color:var(--text-dim);">发送第一条消息开始对话...</div>';
    if(typeof TavernFailureUI!=='undefined'){var emptyFailure=TavernFailureUI.render(chat.id);if(emptyFailure)msgs.appendChild(emptyFailure);}
    msgs._lastRenderedCount = 0;
    restoreScroll();
    return;
  }

    var frag = document.createDocumentFragment();
    if(msgs._renderedChatId!==chat.id)msgs._historyCount=100;
    const target=sourceId?chat.messages.findIndex(m=>m.id===sourceId):-1;
    if(target>=0)msgs._historyCount=Math.max(msgs._historyCount||100,chat.messages.length-target);
    const start=Math.max(0,chat.messages.length-(msgs._historyCount||100));
    if(start){
      const earlier=document.createElement('button');
      earlier.type='button';earlier.className='text-btn';earlier.textContent='查看更早的 '+Math.min(100,start)+' 条消息';
      earlier.onclick=()=>{
        const height=msgs.scrollHeight,top=msgs.scrollTop;
        msgs._historyCount=(msgs._historyCount||100)+100;renderTavernMessages();
        msgs.scrollTop=top+msgs.scrollHeight-height;
      };
      frag.appendChild(earlier);
    }
    const rules=typeof regexScripts==='undefined'?[]:TavernWiring.scriptsFor(regexScripts,chat.characterCard||tavernState.characterCard,
      TavernWiring.presetFor(chat,tavernState.presets,tavernState.tavernSettings));
    const params=rules.length?TavernWiring.parameters(GameState.player,chat.characterCard||tavernState.characterCard,WorldState.location):undefined;
    chat.messages.slice(start).forEach(function(msg,index) {
      const depth=chat.messages.length-start-index-1;
      if (msg.role === 'system') {
        if (msg.content.indexOf('【角色档案】') >= 0) {
          frag.appendChild(buildCharacterProfileDOM(msg.content));
        }
        return;
      }
      if(msg.id){var anchor=document.createElement('span');anchor.className='summary-message-anchor';anchor.dataset.summaryMessage=msg.id;frag.appendChild(anchor);}
      if (msg.role === 'user') {
        var d = document.createElement('div');
        d.className = 'msg user';
        d.textContent = msg.content;
        const row={text:msg.content,layer:0,role:'user',depth,params};
        if(rules.some(rule=>TavernWiring.applies(rule,row))){
          TavernWiring.run([row],rules).then(([value])=>{d.textContent=value;}).catch(error=>{d.title=error.message;});
        }
        frag.appendChild(d);
      } else if (msg.role === 'assistant') {
        frag.appendChild(buildAssistantMessageDOM(msg,undefined,rules,depth,params));
      }
    });
    if(typeof TavernFailureUI!=='undefined'){var failureCard=TavernFailureUI.render(chat.id,chat,retryTavernInput);if(failureCard)frag.appendChild(failureCard);}
    msgs.textContent = '';
    msgs.appendChild(frag);
  msgs._lastRenderedCount = chat.messages.length;
  restoreScroll();
}

function buildCharacterProfileDOM(content) {
  var card = document.createElement('details'); card.className = 'msg-profile-card';
  var summary = document.createElement('summary'); summary.className = 'profile-summary';
  var avatar = document.createElement('span'); avatar.className = 'profile-avatar'; avatar.textContent = (GameState.player.name || '修')[0];
  var heading = document.createElement('div'); heading.className = 'profile-heading';
  var title = document.createElement('strong'); title.textContent = GameState.player.name || '修炼者';
  var subtitle = document.createElement('small'); subtitle.textContent = '人物档案 · 初始命书';
  var toggle = document.createElement('span'); toggle.className = 'profile-toggle'; toggle.textContent = '查看档案';
  heading.appendChild(title); heading.appendChild(subtitle); summary.appendChild(avatar); summary.appendChild(heading); summary.appendChild(toggle); card.appendChild(summary);
  var grid = document.createElement('dl'); grid.className = 'profile-grid';
  content.replace('【角色档案】','').split('\n').filter(function(line) { return line.trim(); }).forEach(function(line) {
    var split = line.indexOf('：');
    var field = document.createElement('div'); field.className = 'profile-field' + (line.length > 35 ? ' wide' : '');
    var term = document.createElement('dt'); term.textContent = split >= 0 ? line.slice(0,split) : '修行记事';
    var value = document.createElement('dd'); value.textContent = split >= 0 ? line.slice(split + 1) : line;
    field.appendChild(term); field.appendChild(value); grid.appendChild(field);
  });
  card.appendChild(grid); return card;
}

// Helper: build a single assistant message as a DOM fragment
function buildAssistantMessageDOM(msg, transformed, rules, depth=0, params) {
  var frag = document.createDocumentFragment();
  var displayContent=TurnRuntime.visible(msg.content);
  if(transformed===undefined && rules && TavernWiring.isolated(rules,0)){
    const holder=document.createElement('div');holder.style.display='contents';
    holder.appendChild(buildAssistantMessageDOM(msg,displayContent));
    TavernWiring.run([{text:displayContent,layer:0,role:'assistant',depth,params}],rules).then(([text])=>{
      holder.replaceChildren(buildAssistantMessageDOM(msg,text));
    }).catch(error=>{holder.title=error.message;});
    return holder;
  }
  var parsed = parseGameModeOutput(TavernCore.visibleBranches(transformed??(rules?TavernWiring.regex(displayContent,rules,0,'assistant',depth,params):applyRegexScripts(displayContent, 0))));

  if (parsed.thinking) {
    var det = document.createElement('details');
    det.className = 'msg-thinking-fold';
    det.innerHTML = '<summary>💭 内心独白</summary><div class="think-content">' + escapeHtml(parsed.thinking) + '</div>';
    frag.appendChild(det);
  }
  if (parsed.think) {
    var det2 = document.createElement('details');
    det2.className = 'msg-thinking-fold';
    det2.innerHTML = '<summary>💭 思考</summary><div class="think-content">' + escapeHtml(parsed.think) + '</div>';
    frag.appendChild(det2);
  }
  if (parsed.vars) {
    var v = document.createElement('div');
    v.className = 'msg-vars';
    v.textContent = '📊 ' + parsed.vars;
    frag.appendChild(v);
  }
  if (parsed.sum) {
    var s = document.createElement('div');
    s.className = 'msg-summary';
    s.textContent = '📝 ' + parsed.sum;
    frag.appendChild(s);
  }
  // Main text
  var mt = document.createElement('div');
  mt.className = 'msg-maintext';
  mt.textContent = TavernCore.proseText(parsed.maintext);
  frag.appendChild(mt);
  if(msg.modelAudit&&typeof ModelProbeUI!=='undefined')frag.appendChild(ModelProbeUI.button(msg));

  // ## option tag buttons
  function optionLabel() {
    var label=document.createElement('p');
    label.className='msg-option-caption';
    label.textContent='选择行动 · '+(typeof TurnRuntime!=='undefined' && TurnRuntime.connectionIssue(getActiveChat())?'填入行动草稿':'点击立即推演');
    frag.appendChild(label);
  }
  if (parsed.option.length > 0) {
    optionLabel();
    var optDiv = document.createElement('div');
    optDiv.className = 'msg-options';
    parsed.option.forEach(function(opt) {
      var btn = document.createElement('button');
      btn.className = 'msg-option-btn';
      btn.textContent = opt;
      btn.onclick = function() { selectTavernOption(opt); };
      optDiv.appendChild(btn);
    });
    frag.appendChild(optDiv);
  }

  // <branches> tag buttons; legacy ## option buttons remain supported above
  var branches = parseBranchOptions(msg.content);
  if (branches.length > 0) {
    if (!parsed.option.length) optionLabel();
    var brDiv = document.createElement('div');
    brDiv.className = 'msg-options';
    branches.forEach(function(opt) {
      var btn = document.createElement('button');
      btn.className = 'msg-option-btn';
      btn.textContent = opt;
      btn.onclick = function() { selectTavernOption(opt); };
      brDiv.appendChild(btn);
    });
    frag.appendChild(brDiv);
  }

  return frag;
}

function escapeHtml(text) { return TavernCore.escapeHtml(text);
}
function escapeHtmlAttr(text) { return TavernCore.escapeHtml(text);
}

// -- Tavern Chat Actions --
async function createNewTavernChat(useSelectedCard) {
  if(GameStore.isCreating())return;
  if(tavernState.isEditingLore)return;
  if(tavernState.isEditingMemory){showToast('记忆正在保存，请稍后操作','info');return;}
  if(typeof BattleBridge!=='undefined'&&BattleBridge.guard())return;
  if (tavernState.isLoading || !db) throw new Error('聊天数据库仍在加载，请稍后重试');
  stopTavernStream();
  var settings = tavernState.tavernSettings;
  var activeCard=TavernCore.clone(useSelectedCard?tavernState.characterCard||{}:(getActiveChat()||{}).characterCard || tavernState.characterCard || {});
  if (Object.keys(activeCard).length && !activeCard.loreCardId && typeof LorebookCore!=='undefined') activeCard.loreCardId=LorebookCore.cardIdentity(activeCard);
  var charName = activeCard.name || '角色';
  var count = tavernState.chats.filter(function(c) { return c.characterName === charName; }).length;
  var chat = createChatSession({
    name: charName + ' - 对话 ' + (count + 1),
    characterName: charName,
    characterCard: activeCard,
    presetId: settings.activePresetId || (tavernState.presets[0] ? tavernState.presets[0].id : ''),
    lorebookIds: []
  });
  // Legacy players can predate life IDs. Bind their first explicit chat
  // without allocating an identity on the empty title screen.
  if(!GameState.player.lifeId && GameState.player.name)GameState.player.lifeId=crypto.randomUUID();
  chat.lifeId=GameState.player.lifeId||null;
  chat.playerState = TavernCore.clone(GameState.player);
  chat.openWorldState = TavernCore.clone(GameState.openWorldState || {});
  // Insert first message if character card has one
  if (activeCard.firstMessage) {
    chat.messages.push(createChatMessage('assistant', activeCard.firstMessage));
  }
  await GameTransactions.startChat(chat, settings);
  renderTavernSessionList();
  renderTavernMessages();
  updateTavernInfo();
}

function switchTavernChat(id) {
  if(tavernState.isEditingLore)return;
  if(tavernState.isEditingMemory){showToast('记忆正在保存，请稍后操作','info');return;}
  if(id!==tavernState.activeChatId&&typeof BattleBridge!=='undefined'&&BattleBridge.guard())return;
  if(typeof BattleBridge!=='undefined')BattleBridge.close();
  if (id !== tavernState.activeChatId) stopTavernStream();
  var selectedChat=tavernState.chats.find(function(c){return c.id===id;});
  if(!selectedChat)return;
  if(selectedChat.lifeId&&GameState.player.lifeId&&selectedChat.lifeId!==GameState.player.lifeId){showToast('此会话属于另一个人生，请先读取对应存档','info');return;}
  // Chats are narrative records within the current life; their player snapshots are historical.
  tavernState.activeChatId = id;
  if (tavernState.tavernSettings) {
    tavernState.tavernSettings.activeChatId = id;
    // Selecting a conversation must never write an old player snapshot.
    db.tavernSettings.update('main',{activeChatId:id}).catch(() => showToast('当前会话选择未保存','info'));
  }
  renderTavernSessionList();
  renderTavernMessages();
  updateTavernInfo();
}

async function deleteTavernChat(id) {
  if(tavernState.isEditingLore)return;
  if(tavernState.isEditingMemory){showToast('记忆正在保存，请稍后操作','info');return;}
  if(typeof BattleBridge!=='undefined'&&BattleBridge.guard())return;
  if (id === tavernState.activeChatId) stopTavernStream();
  try { await GameTransactions.deleteChat(id); }
  catch (error) { showToast('删除失败：' + error.message,'error'); return; }
  renderTavernSessionList();
  renderTavernMessages();
  updateTavernInfo();
}

function selectTavernOption(optionText) {
  var input = document.getElementById('tavern-input');
  if (!input || tavernState.isSending) return;
  const owner = input.draftOwner, value = input.value;
  function sendOption() {
    if (tavernState.isSending || document.getElementById('tavern-input') !== input ||
        owner !== input.draftOwner || value !== input.value) {
      showToast('会话或草稿已变化，请重新选择行动','info');return;
    }
    if (typeof SceneDialogue !== 'undefined') SceneDialogue.detach();
    input.value = optionText;
    return sendTavernMessage();
  }
  if (!value.trim() && !input.sceneDraft) return sendOption();
  const dialog = showModal('<h3>已有行动草稿</h3>'+
    '<p class="draft-choice-copy">替换会清除当前草稿和场景关联，并立即尝试推演所选行动。尚未配置模型时，新行动会留在输入框。</p>'+
    '<blockquote class="draft-choice-text"></blockquote><footer>'+
    '<button class="text-btn" data-keep-draft>保留草稿</button>'+
    '<button class="summary-action-btn" data-replace-draft>替换并推演</button></footer>');
  dialog.querySelector('blockquote').textContent = optionText;
  dialog.querySelector('[data-keep-draft]').onclick = () => closeModal(dialog.id);
  dialog.querySelector('[data-replace-draft]').onclick = () => {
    if (dialog.inert) return;
    closeModal(dialog.id);
    return sendOption();
  };
}

function handleTavernKeydown(e) {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) {
    e.preventDefault();
    sendTavernMessage();
  }
}

async function sendTavernMessage() {
  if (tavernState.isSending) { stopTavernStream(); return; }
  var input = document.getElementById('tavern-input');
  if (!input) return;
  var preset=TavernWiring.presetFor(getActiveChat(),tavernState.presets,tavernState.tavernSettings);
  var content=input.value.trim()||PresetCore.settings(preset).send_if_empty;
  if(!content.trim())return;
  if(typeof BattleBridge!=='undefined'&&!BattleBridge.allowed(null,false)){showToast('请先完成战斗并处理战报','info');return;}
  var sceneTarget=null;
  try{if(typeof SceneDialogue!=='undefined')sceneTarget=SceneDialogue.intent(content);}
  catch(e){SceneDialogue.detach();showToast(e.message,'info');return;}
  if (!getActiveChat()) {
    if (!TurnRuntime.preflight(null,sceneTarget,false)) return;
    try { await createNewTavernChat(); } catch(e) { showToast('无法新建对话：' + e.message, 'error'); return; }
  }
  await runTavernTurn(content, false, undefined, {sceneTarget,composer:input});
}

function setTavernSendingUI(sending) {
  var btn = document.getElementById('tavern-send-btn'), input = document.getElementById('tavern-input');
  if (btn) { btn.textContent = sending ? '阻断' : '推演'; btn.disabled = false; }
  if (input) input.disabled = sending;
}

function getTavernReplayStamp(player, working, world) {
  return ReplayGuard.stamp({player:player||GameState.player,world:world||GameState.openWorldState||{},
    time:typeof GameTime==='undefined'?null:GameTime,place:typeof WorldState==='undefined'?null:WorldState,
    economy:typeof Economy==='undefined'?null:Economy,quests:typeof QuestSystem==='undefined'?null:QuestSystem,
    studio:typeof StudioState==='undefined'?null:StudioState,
    chats:tavernState.chats.filter(c=>!c.lifeId||c.lifeId===GameState.player.lifeId).map(c=>working&&working.id===c.id?working:c).map(c=>({id:c.id,
      messages:(c.messages||[]).map(m=>({id:m.id,role:m.role,content:m.content})),variables:c.variables||{},memory:c.memoryTable||{},pending:c.pendingBattleSkills||[],battle:c.battle||null})).sort((a,b)=>a.id.localeCompare(b.id))});
}

async function runTavernTurn(content, regenerate, generationType, turnMeta) {
  if(tavernState.isEditingLore){showToast('世界书正在保存，请稍后推演','info');return;}
  if(tavernState.isEditingMemory){showToast('记忆正在保存，请稍后操作','info');return;}
  if(typeof BattleBridge!=='undefined'&&!BattleBridge.allowed(turnMeta,regenerate)){showToast('请先在战斗面板完成战斗并发送战报','info');if(typeof BattleBridge!=='undefined')BattleBridge.refresh();return;}
  if((typeof SummaryUI!=='undefined'&&SummaryUI.isBusy())||(typeof ResidenceUI!=='undefined'&&ResidenceUI.isBusy())){showToast('人生档案正在保存，请稍后推演','info');return;}
  if(typeof SaveManager!=='undefined'&&SaveManager.isBusy()){showToast('正在恢复存档，请稍后推演','info');return;}
  if(typeof BeautyRoster!=='undefined'&&BeautyRoster.isBusy()){showToast('人物档案正在保存，请稍后推演','info');return;}
  if(typeof WorldMapBridge!=='undefined'&&WorldMapBridge.isMoving()){showToast('角色正在行走，停步后再开始推演','info');return;}

  if (tavernState.isSending) return;
  var original = getActiveChat();
  if (!original || !db) return;
  if(original.lifeId&&GameState.player.lifeId&&original.lifeId!==GameState.player.lifeId){showToast('请先读取此会话所属的人生存档','info');return;}
  if (!TurnRuntime.preflight(original,turnMeta?.sceneTarget,regenerate)) return;
  if(typeof ModelProbeUI!=='undefined')ModelProbeUI.cancel();
  return TurnRuntime.run({
    chatId:original.id, content, regenerate, generationType,
    sceneTarget:turnMeta?.sceneTarget, battleReportId:turnMeta?.battleReportId
  }, turnMeta?.composer);
}

function stopTavernStream() {
  if (typeof TurnRuntime !== 'undefined' && TurnRuntime.isBusy()) TurnRuntime.stop();
  else if (tavernState.activeRequest) tavernState.activeRequest.controller.abort();
  else if (tavernState.streamAbortController) tavernState.streamAbortController.abort();
}

// Retry the recorded input only if it still belongs to the current turn.
async function retryTavernInput(row, inputId) {
  if (tavernState.isSending) return;
  const chat = getActiveChat();
  if (!TavernFailureUI.matches(row,chat) || TavernCore.replaySource(chat).user.id !== inputId ||
      TavernFailureUI.get(chat.id)?.requestId !== row.requestId) {
    showToast('当前回合已变化，请核对后再操作','info');
    return;
  }
  try { ReplayGuard.assertCurrent(chat.replayStamp,getTavernReplayStamp()); }
  catch (error) { showToast(error.message,'info'); return; }
  await regenerateLastTavern();
}

async function regenerateLastTavern() {
  if (!tavernState.isSending) await runTavernTurn('', true);
}

// 续断推演 — 在当前会话最后追加"请继续"
async function continueTavernStream() {
  if(tavernState.isSending||!getActiveChat())return;
  var preset=TavernWiring.presetFor(getActiveChat(),tavernState.presets,tavernState.tavernSettings);
  var settings=PresetCore.settings(preset);
  await runTavernTurn(settings.continue_nudge_prompt||'（请继续）',false,'continue');
}

// 重置因缘 — 清空当前会话消息
async function resetTavernContext() {
  if(tavernState.isEditingLore)return;
  if(tavernState.isEditingMemory){showToast('记忆正在保存，请稍后操作','info');return;}
  if(typeof BattleBridge!=='undefined'&&BattleBridge.guard())return;
  var source = getActiveChat(),chat=source?TavernCore.clone(source):null;
  if (!chat) return;
  if (!confirm('确定要重置因缘，清空当前会话的全部对话？')) return;
  stopTavernStream();
  chat.messages = [];
  chat.variables = {};
  chat.loreEffects = [];
  chat.battle=null;chat.memoryTable={};chat.pendingBattleSkills=[];chat.openWorldState={};
  chat.updatedAt = Date.now();
  try { await GameTransactions.resetChat(source,chat); }
  catch (error) { showToast('重置失败：' + error.message,'error'); return; }
  if(typeof WorldMapBridge!=='undefined')WorldMapBridge.clearProposal();
  if(typeof TavernFailureUI!=='undefined')TavernFailureUI.clear(chat.id);
  renderTavernMessages();
  showToast('因缘已重置，因果重新开始', 'success');
}

function updateTavernInfo() {
  if(typeof BattleBridge!=='undefined')BattleBridge.refresh();
  var mapSuggestion=document.getElementById('tavern-map-proposal');
  if(mapSuggestion)mapSuggestion.hidden=!(typeof WorldMapBridge!=='undefined'&&WorldMapBridge.getProposal());
  var rewindButton = document.getElementById('tavern-rewind-label');
  if (rewindButton) rewindButton.textContent = '回溯 · ' + TimeRewind.snapshots.filter(function(s) { return s.chatId === tavernState.activeChatId; }).length;
  var chat = getActiveChat();
  var infoEl = document.getElementById('tavern-session-info');
  if (infoEl && chat) {
    infoEl.textContent = '· ' + chat.name + ' · ' + chat.messages.length + '条消息';
  }
}

// -- Tavern Modals --
function openTavernCharacterModal() {
  var card = TavernCore.clone(tavernState.characterCard || createDefaultCharacterCard());
  var html = '<h3 style="margin-bottom:16px;">角色卡管理</h3>' +
    '<div class="char-card-preview">' +
      '<div class="char-avatar-lg">' + escapeHtml(card.name ? card.name[0] : '?') + '</div>' +
      '<div class="char-meta">' +
        '<div class="char-card-name">' + escapeHtml(card.name || '未设定') + '</div>' +
        '<div class="char-card-desc">' + escapeHtml(card.description ? card.description.substring(0,80) + '...' : '无描述') + '</div>' +
      '</div>' +
    '</div>' +
    '<div class="form-group"><label class="form-label">角色名</label><input type="text" id="cc-name" class="form-input" value="' + escapeHtml(card.name||'') + '"></div>' +
    '<div class="form-group"><label class="form-label">描述</label><textarea id="cc-desc" class="form-input" rows="3">' + escapeHtml(card.description||'') + '</textarea></div>' +
    '<div class="form-group"><label class="form-label">性格</label><textarea id="cc-personality" class="form-input" rows="2">' + escapeHtml(card.personality||'') + '</textarea></div>' +
    '<div class="form-group"><label class="form-label">场景</label><textarea id="cc-scenario" class="form-input" rows="2">' + escapeHtml(card.scenario||'') + '</textarea></div>' +
    '<div class="form-group"><label class="form-label">首次对话</label><textarea id="cc-firstmsg" class="form-input" rows="3">' + escapeHtml(card.firstMessage||'') + '</textarea></div>' +
    '<div class="form-group"><label class="form-label">导入角色卡PNG/JSON</label>' +
      '<div class="import-zone" onclick="document.getElementById(\'cc-import-file\').click()">点击导入角色卡文件</div>' +
      '<input type="file" id="cc-import-file" accept=".png,.json" onchange="importCharacterCard(event)">' +
    '</div>' +
    '<div style="display:flex;gap:10px;justify-content:flex-end;">' +
      '<button class="text-btn" onclick="closeAllModals()">取消</button>' +
      '<button class="summary-action-btn" onclick="saveCharacterCard()">保存角色卡</button>' +
      '<button class="summary-action-btn" onclick="startSelectedCharacterChat()">保存并用此角色新开对话</button>' +
    '</div>';
  showModal(html);
}

async function saveCharacterCard() {
  if(tavernState.isEditingLore){showToast('世界书正在保存，请稍后再试','info');return;}
  var card = TavernCore.clone(tavernState.characterCard || createDefaultCharacterCard());
  card.name = document.getElementById('cc-name').value || '未命名';
  card.description = document.getElementById('cc-desc').value;
  card.personality = document.getElementById('cc-personality').value;
  card.scenario = document.getElementById('cc-scenario').value;
  card.firstMessage = document.getElementById('cc-firstmsg').value;
  card.createdAt = Date.now();
  await db.characterCard.put(card);
  tavernState.characterCard = card;
  closeAllModals();
  showToast('角色卡已保存');
  // Update tavern UI
  var nameEl = document.getElementById('tavern-char-name');
  if (nameEl) nameEl.textContent = getActiveChat()?.characterCard?.name||card.name;
}

async function startSelectedCharacterChat() {
  if(tavernState.isSending||tavernState.isEditingMemory||tavernState.isEditingLore||(typeof BattleBridge!=='undefined'&&BattleBridge.guard()))return;
  try{await saveCharacterCard();await createNewTavernChat(true);}catch(e){showToast('新对话未创建：'+e.message,'error');}
}

async function importCharacterCard(event) {
  var file = event.target.files[0]; if (!file) return;
  try {
    var card = await TavernCore.importCard(file);
    if (card.character_book) {
      var imported = await LoreCatalogUI.installCard(card);
      if (imported.warnings.length) showToast(imported.warnings.join('；'),'info');
    } else {
      if(tavernState.isEditingLore)throw Error('世界书正在保存，请稍后导入角色卡');
      card.loreCardId=crypto.randomUUID();
      card.lorebookIds=[];
      await db.characterCard.put(card);
      tavernState.characterCard = card;
    }
    openTavernCharacterModal(); showToast('已导入：'+card.name+'。可点击“保存并用此角色新开对话”开始游玩', 'success');
  } catch(e) { showToast('导入失败：' + e.message, 'error'); }
}

function openTavernLorebookModal() {
  LoreCatalogUI.openLibrary();
}

function openLorebookEditor(bookId) {
  LoreCatalogUI.editor(bookId);
}

function openTavernPresetModal() {
  var html = '<h3 style="margin-bottom:16px;">预设管理</h3>';
  tavernState.presets.forEach(function(p) {
    var isActive = tavernState.tavernSettings && tavernState.tavernSettings.activePresetId === p.id;
    html += '<div class="preset-card' + (isActive ? ' active' : '') + '">' +
      '<div style="flex:1;" onclick="setActiveTavernPreset(' + TavernCore.handlerArg(p.id) + ')">' +
        '<div class="preset-name">' + escapeHtml(p.name) + (isActive ? ' ●' : '') + '</div>' +
        '<div class="preset-model">模型：' + (p.settings.openai_model || '默认') + ' · Temp:' + p.settings.temp_openai + ' · MaxT:' + p.settings.openai_max_tokens + '</div>' +
      '</div>' +
      '<div style="display:flex;gap:4px;">' +
        '<button class="text-btn" onclick="editTavernPreset(' + TavernCore.handlerArg(p.id) + ')">编辑</button>' +
        '<button class="text-btn danger" onclick="deleteTavernPreset(' + TavernCore.handlerArg(p.id) + ')">删除</button>' +
      '</div>' +
    '</div>';
  });
  html += '<button class="add-api-btn" onclick="addNewTavernPreset()">+ 新建预设</button>';
  html += '<button class="text-btn" style="margin-top:8px;width:100%;" onclick="closeAllModals()">关闭</button>';
  showModal(html);
}

function editTavernPreset(id) {
  return PresetUI.open(id);
}

function updatePresetModelSelect(presetId) {
  var api = document.getElementById('preset-api'), model = document.getElementById('preset-model'), data = document.getElementById('preset-api-models');
  if (!api || !model || !data) return;
  var models = TavernCore.parseJSON(data.getAttribute('data-models'))[api.value] || [], current = model.value;
  model.textContent = '';
  [{value:'',text:'接口默认'}].concat(models.map(function(m) { return {value:m,text:m}; }),current && !models.includes(current) ? [{value:current,text:current + '（当前）'}] : []).forEach(function(item) {
    var option = document.createElement('option'); option.value = item.value; option.textContent = item.text; model.appendChild(option);
  });
  model.value = current;
}

async function saveTavernPreset(id) {
  var p = tavernState.presets.find(function(pr) { return pr.id === id; });
  if (!p) return;
  p.name = document.getElementById('preset-name').value || p.name;
  p.settings.apiId = document.getElementById('preset-api').value;
  p.settings.openai_model = document.getElementById('preset-model').value;
  p.settings.temp_openai = parseFloat(document.getElementById('preset-temp').value);
  var outputLimit = Number(document.getElementById('preset-maxtok').value), contextLimit = Number(document.getElementById('preset-context').value);
  if (!Number.isInteger(outputLimit) || outputLimit < 1 || !Number.isInteger(contextLimit) || contextLimit < 1024 || outputLimit >= contextLimit) { showToast('回复长度应为正整数，且必须小于上下文容量', 'error'); return; }
  p.settings.openai_max_tokens = outputLimit; p.settings.openai_max_context = contextLimit;
  p.prompt_main = document.getElementById('preset-main').value;
  p.jailbreak = document.getElementById('preset-jailbreak').value;
  (p.prompts || []).forEach(function(pr) { if (pr.identifier === 'main') pr.content = p.prompt_main; if (pr.identifier === 'jailbreak') pr.content = p.jailbreak; });
  await db.presets.put(p);
  closeAllModals();
  showToast('预设已保存');
}

async function importDoupoDarkSidePreset() {
  showToast('项目未附带 DarkSide 预设文件，请使用“导入预设”选择你已有的 JSON 文件', 'info');
}

async function addNewTavernPreset() {
  var p = createPreset({ name: '新预设 ' + (tavernState.presets.length + 1) });
  await db.presets.put(p);
  tavernState.presets.push(p);
  openTavernPresetModal();
}

async function deleteTavernPreset(id) {
  return PresetUI.askDelete(id);
}

async function setActiveTavernPreset(id) {
  try { await applyActivePreset(id); openTavernPresetModal(); }
  catch(e) { showToast('预设切换失败：' + e.message,'error'); }
}

// ==============================
// TRANSPLANTED SYSTEMS (from 凡人修仙传V10.9)
// ==============================

// -- 1. Regex Scripts Engine --
var regexScripts = [
  { id:'rs1', scriptName:'斗气大陆变量更新', findRegex:'<upstore>([\\s\\S]*?)</upstore>', replaceString:'', placement:'0', disabled:false, promptOnly:false, runOnEdit:true, substituteRegex:0, minDepth:null, maxDepth:null }
];

function applyRegexScripts(text, placement) {
  return TavernWiring.regex(text,regexScripts,placement,'assistant',0);
}

// -- 3. Branch Options (<branches> parser) --
function parseBranchOptions(text) {
  var re = /<branches>([\s\S]*?)<\/branches>/i;
  var match = re.exec(text);
  if (!match) return [];
  var content = match[1].trim();
  var lines = content.split('\n').filter(function(l) { return l.trim(); });
  return lines.map(function(l) {
    return l.replace(/^[\[\]]/g, '').replace(/[\[\]]$/g, '').trim();
  }).filter(Boolean);
}

// -- 4. Upstore Variable Parser --
function parseUpstore(text) {
  var re = /<upstore>([\s\S]*?)<\/upstore>/i;
  var match = re.exec(text);
  if (!match) return { cleaned: text, updates: {}, operations: [] };
  var content = match[1].trim();
  var cleaned = text.replace(match[0], '').trim();
  var updates = {};
  var ops = [];
  var parts = content.split(/\s+/);
  parts.forEach(function(p) {
    p = p.trim(); if (!p) return;
    // addSmallSum:key:amount
    if (p.startsWith('addSmallSum:')) {
      var kv = p.split(':');
      if (kv.length >= 3) {
        var k = kv[1], amt = parseFloat(kv[2]);
        if (!isNaN(amt)) { updates[k] = (updates[k] || 0) + amt; ops.push({ type:'addSmallSum', key: k, amount: amt }); }
      }
    }
    // set:key:value
    else if (p.startsWith('set:')) {
      var skv = p.split(':');
      if (skv.length >= 3) {
        var sk = skv[1], sv = skv.slice(2).join(':');
        updates[sk] = sv; ops.push({ type:'set', key: sk, value: sv });
      }
    }
    // toggle:key
    else if (p.startsWith('toggle:')) {
      var tk = p.split(':')[1];
      if (tk) { updates[tk] = '__TOGGLE__'; ops.push({ type:'toggle', key: tk }); }
    }
  });
  return { cleaned: cleaned, updates: updates, operations: ops };
}

// -- 5. DND Dice Engine --
var DICE_POOL = [
  { sides: 4,   name: 'D4',   rolls: [] },
  { sides: 6,   name: 'D6',   rolls: [] },
  { sides: 8,   name: 'D8',   rolls: [] },
  { sides: 10,  name: 'D10',  rolls: [] },
  { sides: 12,  name: 'D12',  rolls: [] },
  { sides: 20,  name: 'D20',  rolls: [] },
  { sides: 100, name: 'D100', rolls: [] }
];

function rollDice(sides) {
  // Get from pool first, fallback to random
  var die = DICE_POOL.find(function(d) { return d.sides === sides; });
  if (die && die.rolls.length > 0) {
    return die.rolls.shift();
  }
  return Math.floor(Math.random() * sides) + 1;
}

function generateDicePool() {
  DICE_POOL.forEach(function(die) {
    die.rolls = [];
    for (var i = 0; i < 5; i++) {
      die.rolls.push(Math.floor(Math.random() * die.sides) + 1);
    }
  });
}

function getDicePoolHTML() {
  return DICE_POOL.map(function(d) {
    return '<span style="display:inline-block;padding:2px 8px;margin:2px;background:var(--bg-card);border:1px solid var(--border-gold);border-radius:4px;font-size:10px;font-family:var(--font-serif);">' +
      d.name + ': <span style="color:var(--text-primary);">' + d.rolls.join(',') + '</span></span>';
  }).join(' ');
}

function getDicePoolText() {
  return DICE_POOL.map(function(d) {
    return d.name + ': ' + d.rolls.join(', ');
  }).join(' | ');
}

function computeDC(actorRealm, targetRealm) {
  // realm: number (e.g., 斗者=1, 斗师=2, ..., 斗帝=11)
  // Each realm difference doubles the DC
  var diff = Math.abs((targetRealm??1) - (actorRealm??1));
  var baseDC = 10;
  return baseDC * Math.pow(2, diff);
}

var DOUQI_REALMS = DoupoContent.DOUQI_REALMS;

function getRealmLevel(realmName) {
  var r = DOUQI_REALMS.findLast(function(r) { return realmName && realmName.indexOf(r.name) >= 0; });
  return r ? r.level : 1;
}

// -- 6. Title/Honorific Engine --
function getHonorific(speakerRealm, listenerRealm) {
  var diff = (speakerRealm||1) - (listenerRealm||1);
  if (diff >= 2) return '前辈';   // speaker << listener
  if (diff >= 0) return '道友';   // similar or speaker is slightly lower
  if (diff < -2) return '小辈';  // speaker >> listener
  return '阁下';
}

// -- 7. Expanded 11-Attribute System --
var EXPANDED_STATS = {
  physicalAttack:  { name:'物攻',   base:5, desc:'物理攻击力，影响肉身与凡兵伤害' },
  physicalDefense: { name:'物防',   base:5, desc:'物理防御力，减免物理伤害' },
  footSpeed:       { name:'脚力',   base:5, desc:'移动速度与闪避能力' },
  mana:            { name:'法力',   base:5, desc:'斗气/法力上限与恢复速度' },
  spiritSense:     { name:'神识',   base:5, desc:'灵魂感知力，探查与锁定' },
  spiritDefense:   { name:'神识防', base:5, desc:'抵御灵魂攻击的能力' },
  charm:           { name:'魅力',   base:5, desc:'影响交涉、交易与NPC好感' },
  rootBone:        { name:'根骨',   base:5, desc:'修炼速度与体质潜力' },
  spiritRoot:      { name:'灵根',   base:5, desc:'斗气亲和度，影响功法兼容性' },
  comprehension:   { name:'悟性',   base:5, desc:'功法领悟与技能学习速度' },
  alchemyExp:      { name:'炼丹经验', base:0, desc:'炼药熟练度，影响成功率与品质' }
};

function initExpandedStats() {
  GameState.player.expandedStats = {};
  for (var k in EXPANDED_STATS) {
    if (EXPANDED_STATS.hasOwnProperty(k)) {
      GameState.player.expandedStats[k] = EXPANDED_STATS[k].base;
    }
  }
}

// -- 8. NPC Dynamic World Rules --
var NPC_DYNAMIC_RULES = DoupoContent.NPC_DYNAMIC_RULES;

// -- 9. Writing Style Guide --
var DEFAULT_STYLE_GUIDE = DoupoContent.DEFAULT_STYLE_GUIDE;

function getStyleGuide() {
  return tavernState.tavernSettings && tavernState.tavernSettings.styleGuide
    ? tavernState.tavernSettings.styleGuide
    : DEFAULT_STYLE_GUIDE;
}

function renderSettingsDepth(body) {
  var extras = GameState.settings.gameplayExtras || {};
  var groups = [
    {key:'clear',name:'清水',config:extras.clear},
    {key:'shushan',name:'蜀山',config:extras.shushan},
    {key:'intense',name:'重口',config:extras.intense},
    {key:'',name:'自定义',config:GameState.settings.gameplayPrompt}
  ];
  var html = '<div class="settings-section-title">破甲</div><p class="wiring-help">已启用且填写了内容的提示词会随本轮消息发送给模型。输入框、聊天记录和存档中的对话只保留原消息。</p>';
  groups.forEach(function(group) {
    var config = group.config || {enabled:group.key === 'clear',text:''};
    var suffix = group.key ? '-' + group.key : '';
    html += '<div class="settings-card gameplay-card"><div class="gameplay-heading"><h4>' + group.name + '提示词' + (group.key === 'clear' ? '（不用关）' : '') + '</h4>' +
      '<label class="gameplay-switch"><input id="gameplay-enabled' + suffix + '" type="checkbox" ' + (config.enabled === true ? 'checked' : '') + '>启用' + group.name + '</label></div>' +
      '<label for="gameplay-prompt' + suffix + '" class="form-label">提示词内容</label>' +
      '<textarea id="gameplay-prompt' + suffix + '" class="settings-form-input settings-textarea gameplay-text" maxlength="12000" rows="5" placeholder="输入随本轮消息发送的提示词">' + escapeHtml(config.text || '') + '</textarea></div>';
  });
  body.innerHTML = (typeof SceneDialogue!=='undefined'?SceneDialogue.settingsHTML():'') + html + '<p class="wiring-help">每组最多 12,000 字符。</p><button class="settings-action-btn" onclick="saveGameplayPrompt()">保存全部破甲设置</button>';
}

function saveGameplayPrompt() {
  var previous = GameState.settings.gameplayPrompt;
  var previousExtras = GameState.settings.gameplayExtras;
  function read(suffix) {
    return {enabled:!!document.getElementById('gameplay-enabled' + suffix).checked,
      text:String(document.getElementById('gameplay-prompt' + suffix).value || '').slice(0,12000)};
  }
  GameState.settings.gameplayPrompt = read('');
  GameState.settings.gameplayExtras = {clear:read('-clear'),shushan:read('-shushan'),intense:read('-intense')};
  if (!saveToLocalStorage()) {
    if (previous === undefined) delete GameState.settings.gameplayPrompt;
    else GameState.settings.gameplayPrompt = previous;
    if (previousExtras === undefined) delete GameState.settings.gameplayExtras;
    else GameState.settings.gameplayExtras = previousExtras;
    showToast('破甲设置未保存，请重试', 'error');
    return;
  }
  showToast('全部破甲设置已保存');
}

// Extend the settings tab system
function renderSettingsTabExt(key, body) {
  switch(key) {
    case 'regex': renderSettingsRegex(body); break;
    case 'depth': renderSettingsDepth(body); break;
    default: break;
  }
}

// ==============================
// INIT (MERGED)
// ==============================

// Back/forward caches may restore the entire heap, including an unfinished form.
if(typeof window!=='undefined')window.addEventListener?.('pagehide',()=>{
  if(GameState.phase==='creation'&&GameStore.isCreating())showView('view-title');
});
document.addEventListener('DOMContentLoaded', () => GameTabs.start(initializeGamePage));

async function initializeGamePage(signal) {
  const active=()=>!signal?.aborted&&(typeof GameTabs==='undefined'||GameTabs.canWrite());
  if(!active())return;
  if(!loadFromLocalStorage()){
    try { getSaves(); }
    catch(e){showToast('存档库数据异常，请在存档管理中检查；原数据未被覆盖','error');}
  }
  initializeGamePage.pending=true;
  try { await initTavernDB(signal); } finally {if(!signal?.aborted)initializeGamePage.pending=false;}
  if(!active())return;
  if (typeof TitleMenu !== 'undefined') TitleMenu.render();
  // Auto-detect Discord OAuth code in URL
  var urlParams = new URLSearchParams(window.location.search);
  var oauthCode = urlParams.get('code');
  if (oauthCode) {
    // Discard legacy authorization codes; webhook backups do not use OAuth.
    oauthCode = null;
    // Clean URL
    if (window.history && window.history.replaceState) {
      window.history.replaceState({}, document.title, window.location.pathname);
    }
    // Store code for use when user opens Discord connection dialog
    window._pendingDiscordCode = null;
  }
}
