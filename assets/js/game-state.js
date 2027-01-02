/* The session is created once in game-core. Read live bindings on each call:
 * older UI handlers can still replace a player, a clock or an entire settings object. */
var GameStore = (function () {
  'use strict';

  let creationSource = null;

  function createGame() {
    return {
      phase: 'title', // 'title' | 'creation' | 'game'
      // Open-world runtime: structured memory with flexible, non-linear events.
      openWorldState: {version:1,mode:'character',facts:[],events:[],knowledge:[],changes:[],focus:[]},
      player: {
        name: '', gender: '', age: 18,
        difficulty: '', points: 0, pointsSpent: 0,
        race: '', identity: '',
        // Stable creation draft fields. The numeric creationStep remains a
        // compatibility summary for old callers and old saves.
        creationDraftVersion: 0,
        creationChapterId: '',
        creationDraft: null,
         creationExplicit: {name:false, age:false, gender:false, difficulty:false},
        familyId: 'ordinary',
        fateId: 'ordinary',
        opportunityId: 'none',
        creationMethod: 'custom', quickBuildId: '', randomSeed: 0, randomLocks: [], randomPreview: null,
        bloodlinePurity: 'common', bloodlineAwakening: 'dormant', bodyId: 'ordinary', traitIds: [], relationshipId: 'solo',
        baseStats: { strength: 0, agility: 0, endurance: 0, douqi: 0, soul: 0, speed: 0 },
        performanceStats: {},
        talents: [],
        freeTalents: [],
        douqiAttributes: [],
        // 装备
        equipment: { weapon: null, armor: null, accessory: null, ring: null },
        // 储物袋
        inventory: [],
        // 技能功法
        skills: [],
        // 关系
        relationships: [],
        // 经历日志
        history: [],
        // 隐秘 - 身体秘辛
        bodySecrets: {
          mouth:    { count:0, lastPartner:'', currentState:'', reaction:'low', normalState:'唇色淡粉，齿若编贝，吐气如兰' },
          breasts:  { count:0, lastPartner:'', currentState:'', reaction:'low', normalState:'盈盈一握，柔软挺翘，两点嫣红' },
          hands:    { count:0, lastPartner:'', currentState:'', reaction:'low', normalState:'十指纤纤，肤若凝脂，柔若无骨' },
          pussy:    { count:0, lastPartner:'', currentState:'', reaction:'low', normalState:'粉嫩含苞，未经人事，紧致如初', isVirgin:true },
          anus:     { count:0, lastPartner:'', currentState:'', reaction:'low', normalState:'紧致无痕，浅粉娇嫩，未经开拓' },
          feet:     { count:0, lastPartner:'', currentState:'', reaction:'low', normalState:'玉足纤纤，足弓微弯，踝骨玲珑' }
        },
        // 隐秘 - 敏感部位
        sensitiveZones: [],
        // 隐秘 - 欲念波动
        desireLust: 0,     // 情欲值 0-100
        desirePleasure: 0, // 快感值 0-100
        // 隐秘 - 性器状态
        sexOrgan: { appearance:'', depth:'', width:'', isVirgin:true },
        // 隐秘 - 性情观念
        sexMindset: { philosophy:'', surfaceKinks:[], deepKinks:[] }
      },
      settings: {
        apis: [],
        activeApi: null,
        systemRules: '',
        useCustomRules: false,
        discordWebhook: '',
        discordConnected: false,
        discordClientId: '',
        discordAuthCode: ''
      }
    };
  }

  function startCreation() {
    if (!creationSource) {
      // Keep the formal objects intact. The candidate replaces these bindings only
      // while rendering its chat, and can be discarded without touching history.
      creationSource = {...read(), activeChatId:tavernState.activeChatId,
        chats:tavernState.chats, snapshots:TimeRewind.snapshots};
    }
    const player = createGame().player;
    Object.assign(player, {
       age:'', gender:'male', mapAvatarId:'xiaoyan', difficulty:'normal', points:100, race:'human', identity:'wanderer',
      worldMode:'free', initialRealm:'斗之气·三段', customChoices:{}, startLocation:'wutan', starterKit:'traveller', kitTool:'', supplies:{}, startContacts:[], woodAffinity:false,
      creationDraftVersion:3, creationChapterId:'destiny',
      creationDraft:{version:3,chapterId:'destiny',familyId:'ordinary',fateId:'ordinary',opportunityId:'none'},
       creationExplicit:{name:false, age:false, gender:false, difficulty:false},
      familyId:'ordinary', fateId:'ordinary', opportunityId:'none',
      creationMethod:'custom', quickBuildId:'', randomSeed:0, randomLocks:[], randomPreview:null,
      bloodlinePurity:'common', bloodlineAwakening:'dormant', bodyId:'ordinary', traitIds:[], relationshipId:'solo',
      creationStep:0, isInHeat:false
    });
    GameState.phase = 'creation';
    GameState.player = player;
  }

  function unfinished(player) {
    return !!(player && !player.realm && (player.creationDraft || player.creationChapterId ||
      (player.worldMode && player.creationStep!=null)));
  }
  function hasFormalPlayer(player) {
    return !!(player && !unfinished(player) && typeof player === 'object' && String(player.name || '').trim() &&
      (player.lifeId || String(player.realm || '').trim()));
  }

  // Settings may be saved while the creation screen is open. Those writes must
  // carry the previous formal life, never the in-memory creation choices.
  function persistedRead() {
    if (!creationSource) return read();
    const {activeChatId, chats, snapshots, ...state} = creationSource;
    return {...state, settings:GameState.settings,
      player:hasFormalPlayer(state.player) ? state.player : null,
      phase:hasFormalPlayer(state.player) ? state.phase : 'title'};
  }

  function restoreCreationRuntime() {
    if (!creationSource) return false;
    const {player, phase, settings, activeChatId, chats, snapshots, ...runtime} = creationSource;
    apply(runtime);
    tavernState.activeChatId = activeChatId;
    tavernState.chats = chats;
    TimeRewind.snapshots = snapshots;
    return true;
  }

  function cancelCreation() {
    if (!creationSource) return false;
    restoreCreationRuntime();
    GameState.player = creationSource.player;
    GameState.phase = 'title';
    creationSource = null;
    return true;
  }

  function finishCreation() {
    creationSource = null;
  }

  function isCreating() {
    return !!creationSource;
  }

  function createSession() {
    const StudioState = {
      activeRoom: null,
      cultivating: false,
      cultivatingStart: 0,
      cultivatingDuration: 0,
      logs: []
    };
    const QuestSystem = {
      quests: [],
      completed: [],
      failed: []
    };
    const TimeRewind = {
      snapshots: [],
      maxSnapshots: 20
    };
    const GameTime = {
      era: '开局纪年（游戏）',
      year: 1,
      month: 9,   // 1-12
      day: 15,    // 1-30
      hour: 0,    // 0-23 (小时)
      minute: 0,  // 0-59
      totalHours: 0 // 累计时辰
    };
    const WorldState = {
      location: '加玛帝国 · 乌坦城',
      specificSpot: '萧家后院',
      weather: '晴 · 微风',
      environment: '庭院幽静，远处偶闻坊市喧声与魔兽低吼',
      spaceLayer: '地表 · 斗气大陆',
      timeline: '当前独立时间线'
    };
    const Economy = {
      gold: 0,       // 金币
      silver: 0,     // 银币
      copper: 0,     // 铜币
      spiritStones: 0 // 灵石
    };
    const tavernState = {
      lorebooks: [],
      presets: [],
      characterCard: null,
      tavernSettings: null,
      activeLorebookIds: [],
      chats: [],
      activeChatId: null,
      isSending: false,
      isLoading: true,
      streamBuffer: '',
      currentStreamData: null
    };
    return {StudioState, QuestSystem, TimeRewind, GameTime, WorldState, Economy, tavernState};
  }

  function read() {
    return {
      player: GameState.player, settings: GameState.settings, phase: GameState.phase,
      openWorldState: GameState.openWorldState,
      gameTime: typeof GameTime === 'undefined' ? undefined : GameTime,
      worldState: typeof WorldState === 'undefined' ? undefined : WorldState,
      economy: typeof Economy === 'undefined' ? undefined : Economy,
      studioState: typeof StudioState === 'undefined' ? undefined : StudioState,
      questSystem: typeof QuestSystem === 'undefined' ? undefined : QuestSystem
    };
  }

  // Only these slots can be replaced by a gameplay proposal. Keep the old
  // references available until its synchronous storage write has succeeded.
  const setters = {
    player: value => { GameState.player = value; },
    openWorldState: value => { GameState.openWorldState = value; },
    economy: value => { Economy = value; },
    gameTime: value => { GameTime = value; },
    worldState: value => { WorldState = value; },
    questSystem: value => { QuestSystem = value; },
    studioState: value => { StudioState = value; },
    settings: value => { GameState.settings = value; }
  };
  function validate(changes) {
    for (const key of Object.keys(changes)) {
      if (!Object.hasOwn(setters, key)) throw Error('未知进度字段 ' + key);
    }
  }
  function apply(changes) {
    validate(changes);
    for (const key of Object.keys(changes)) setters[key](changes[key]);
  }

  // Old saves may only contain some of these fields. Retain defaults and
  // identity for the panels which still hold a reference to a world object.
  function restoreWorld(source) {
    const state = read();
    for (const key of ['gameTime','worldState','economy','studioState','questSystem']) {
      if (source[key] && state[key]) Object.assign(state[key], TavernCore.clone(source[key]));
    }
    // Creation saves can omit optional prompt labels. Injecting their display
    // defaults here would change a saved turn's replay stamp on every reload.
    if (source.worldState && state.worldState) {
      for (const key of ['spaceLayer','timeline']) {
        if (!Object.hasOwn(source.worldState,key)) delete state.worldState[key];
      }
    }
    GameState.openWorldState = TavernCore.clone(source.openWorldState || {});
  }

  function snapshot(messages, variables, battleOverride) {
    if (isCreating()) return;
    const chat = getActiveChat();
    const state = read();
    // Keep operational settings (including local credentials) out of history.
    const point = TavernCore.clone({
      id:crypto.randomUUID(), chatId:tavernState.activeChatId, time:new Date().toLocaleString(),
      messages:messages || [], variables:variables || {},
      ...(chat?.variableLocks?.length ? {variableLocks:chat.variableLocks} : {}),
      ...(chat?.variableHistory?.length ? {variableHistory:chat.variableHistory} : {}),
      battle:arguments.length > 2 ? battleOverride : chat?.battle || null,
      player:state.player, gameTime:state.gameTime, worldState:state.worldState,
      memoryTable:chat?.memoryTable || {}, loreEffects:chat?.loreEffects || [],
      pendingBattleSkills:chat?.pendingBattleSkills || [], openWorldState:state.openWorldState || {},
      economy:state.economy ?? null, studioState:state.studioState ?? null, questSystem:state.questSystem ?? null
    });
    TimeRewind.snapshots.push(point);
    if (TimeRewind.snapshots.length > TimeRewind.maxSnapshots) TimeRewind.snapshots.shift();
  }

  function replaceChat(chat) {
    tavernState.chats = tavernState.chats.map(row => row.id === chat.id ? chat : row);
  }

  function canWrite() {
    return typeof GameTabs === 'undefined' || GameTabs.canWrite();
  }

  return {createGame, createSession, startCreation, cancelCreation, finishCreation, isCreating, persistedRead, restoreCreationRuntime,
    unfinished, hasFormalPlayer, read, validate, apply, restoreWorld, snapshot, replaceChat, canWrite};
})();
