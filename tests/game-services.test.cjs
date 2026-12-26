const {test} = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const {webcrypto} = require('node:crypto');
const install = require('./helpers/game-services.cjs');
const {functionSource, read} = require('./helpers/app-source.cjs');

function harness({storage = new Map(), records = new Map()} = {}) {
  const hooks = {}, notices = [];
  const state = install({
    crypto:webcrypto, Date:class extends Date { static now() { return 1000; } },
    GameTabs:{canWrite:() => !hooks.reader},
    localStorage:{
      getItem:key => storage.get(key) ?? null,
      setItem(key, value) {
        if (hooks.reject === key) throw Error('quota');
        storage.set(key,value);
      }
    },
    showToast:text => notices.push(text)
  });
  Object.assign(state, state.GameStore.createSession(), {GameState:state.GameStore.createGame()});
  const player = state.GameState.player = {name:'旅人',lifeId:'life'};
  state.GameState.settings.apis = [{apiKey:'local-only'}];
  state.tavernState.tavernSettings = {id:'main',activeChatId:'a'};
  state.tavernState.activeChatId = 'a';
  state.tavernState.chats = [{id:'a',messages:[],variables:{}}];
  state.getActiveChat = () => state.tavernState.chats[0];
  for (const name of ['saveToLocalStorage','loadFromLocalStorage','takeSnapshot']) {
    vm.runInContext(functionSource(name),state);
  }
  function table(name) {
    return {
      get:async id => records.get(name + ':' + id),
      delete:async id => records.delete(name + ':' + id),
      async update(id, patch) {
        const old = records.get(name + ':' + id);
        if (old) await this.put({...old,...patch});
        return old ? 1 : 0;
      },
      async put(row) {
        records.set(name + ':' + row.id,structuredClone(row));
        await hooks.put?.(name,row);
      }
    };
  }
  state.db = {
    chats:table('chats'), tavernSettings:table('settings'),
    async transaction(mode,tables,persist) {
      assert.equal(mode,'rw');
      const old = new Map(records);
      let aborted = false;
      try {
        await persist({abort() { aborted = true; }});
        await hooks.beforeCommit?.();
        if (aborted) throw state.TavernCore.abortError();
      } catch (error) {
        records.clear();
        for (const [key,row] of old) records.set(key,row);
        throw error;
      }
    }
  };
  return {state, player, hooks, notices, records, storage, tx:state.GameTransactions};
}

test('source and release load the state dependencies before the main entry', () => {
  const {bundle} = require('../tools/bundle.cjs');
  const scripts = bundle(require('node:path').resolve(__dirname,'..')).scripts;
  const ordered = ['game-state','game-storage','game-transactions','game-tabs',
    'turn-modules','turn-effects','turn-engine','turn-runtime','game-core'];
  const files = ordered.map(name => 'assets/js/' + name + '.js');
  assert.deepEqual(scripts.filter(file=>files.includes(file)),files);
  assert.ok(read('index.html').includes('assets/js/game-storage.js'));
});

test('local progress rolls back all changed slots and even the oldest evicted snapshot on quota failure', () => {
  const {state:s,tx,player,hooks} = harness();
  const old = s.GameStore.read(), oldPoint = {id:'first'};
  s.TimeRewind.maxSnapshots = 1;
  s.TimeRewind.snapshots.push(oldPoint);
  const next = {player:{...player,realm:'斗者'}, economy:{gold:8}, gameTime:{day:5},
    worldState:{location:'乌坦城'},questSystem:{quests:['trial']},openWorldState:{facts:['new']}};
  hooks.reject = 'doupo_runtime';
  assert.throws(()=>tx.local(next,{snapshot:true}),/撤回/);
  for (const key of Object.keys(next)) assert.equal(s.GameStore.read()[key],old[key]);
  assert.equal(s.TimeRewind.snapshots[0],oldPoint);
  assert.equal(tx.isBusy(),false);
  hooks.reject = null;
  assert.equal(tx.local(next,{snapshot:true}),true);
  assert.equal(s.TimeRewind.snapshots[0].player.name,player.name);
  assert.equal(JSON.stringify(s.TimeRewind.snapshots).includes(s.GameState.settings.apis[0].apiKey),false);
});

test('legacy and rewind copy failures cannot roll back the canonical envelope', () => {
  const {state:s,tx,player,hooks,notices,storage} = harness();
  hooks.reject = 'doupo_settings';
  s.SaveManager = {persistRewind(){throw Error('rewind unavailable');}};
  tx.local({player:{...player,name:'new'}});
  assert.equal(s.GameState.player.name,'new');
  assert.equal(JSON.parse(storage.get('doupo_runtime')).player.name,'new');
  assert.match(notices[0],/回溯/);
});

test('a failed mirror leaves a newer database revision for readers and the next writer at the same clock tick', async () => {
  const h = harness(), {state:s,tx,player,storage,records,hooks} = h;
  assert.equal(s.saveToLocalStorage(),true);
  const old = storage.get('doupo_runtime');
  hooks.reject = 'doupo_runtime';
  s.Economy.gold = 42;
  const next = {...player,name:'database'};
  const status = await tx.commit({player:next,chat:{id:'a',messages:[{role:'assistant'}]},
    openWorldState:{facts:['new']}});
  const main = records.get('settings:main');
  assert.equal(status.committed,true);
  assert.equal(status.mirrored,false);
  assert.equal(storage.get('doupo_runtime'),old);
  assert.ok(main.playerStateAt > JSON.parse(old).settings.playerSavedAt);
  assert.equal(main.runtimeStateAt,main.playerStateAt);
  assert.equal(s.GameStorage.persistedPlayer(JSON.parse(old),main).name,'database');
  assert.equal(JSON.stringify(main).includes(s.GameState.settings.apis[0].apiKey),false);
  assert.equal(s.tavernState.tavernSettings.playerStateAt,main.playerStateAt);
  const {state:reload} = harness(h);
  reload.loadFromLocalStorage();
  reload.tavernState.tavernSettings = structuredClone(main);
  reload.GameStorage.recover(main);
  assert.equal(reload.GameState.player.name,'database');
  assert.equal(reload.Economy.gold,42);
  assert.equal(reload.GameState.openWorldState.facts[0],'new');
  reload.GameTransactions.local({player:{...next,name:'latest'}});
  reload.GameStorage.recover(main);
  assert.equal(reload.GameState.player.name,'latest');
  assert.ok(reload.GameState.settings.playerSavedAt > main.playerStateAt);
});

for (const phase of ['second put','stale','lost lock','abort before commit']) {
  test('database failure does not publish a partial reply or leak the write lock — ' + phase, async () => {
    const {state:s,tx,hooks,records,storage,player} = harness();
    const input = {id:'a',messages:[{role:'user'}]};
    await tx.saveInput(input,()=>{});
    const chat = {...input,messages:[...input.messages,{role:'assistant'}]};
    const controller = new AbortController();
    let stale = false;
    hooks.put = name => {
      assert.equal(s.GameState.player,player);
      assert.equal(s.getActiveChat().messages.length,1);
      if (name !== 'settings') return;
      if (phase === 'second put') throw Error('quota');
      if (phase === 'stale') stale = true;
      if (phase === 'lost lock') hooks.reader = true;
    };
    if (phase === 'abort before commit') hooks.beforeCommit = () => controller.abort();
    await assert.rejects(tx.commit({chat,player:{...player,name:'new'},signal:controller.signal,
      check(){if (stale) throw Error('stale');}}),/quota|stale|只读|阻断/);
    assert.equal(records.get('chats:a').messages.length,1);
    assert.equal(records.has('settings:main'),false);
    assert.equal(s.GameState.player,player);
    assert.equal(storage.size,0);
    assert.equal(tx.isBusy(),false);
    hooks.reader = false;
    hooks.put = hooks.beforeCommit = null;
    assert.equal((await tx.commit({chat,player})).mirrored,true);
    assert.equal(s.getActiveChat().messages.length,2);
  });
}

test('abort after putting input but before commit leaves the original chat available for retry', async () => {
  const {state:s,tx,records,hooks} = harness();
  const original = s.getActiveChat(), controller = new AbortController();
  const input = {id:'a',messages:[{role:'user',content:'继续'}]};
  records.set('chats:a',structuredClone(original));
  hooks.beforeCommit = () => controller.abort();
  await assert.rejects(tx.saveInput(input,()=>{},controller.signal),{name:'AbortError'});
  assert.equal(s.getActiveChat(),original);
  assert.equal(records.get('chats:a').messages.length,0);
  assert.equal(tx.isBusy(),false);
  hooks.beforeCommit = null;
  await tx.saveInput(input,()=>{});
  input.messages.push({role:'assistant'});
  assert.equal(s.getActiveChat().messages.length,1);
  assert.equal(records.get('chats:a').messages.length,1);
});

test('one writer rejects overlapping local changes and read-only actions before taking snapshots', async () => {
  const {state:s,tx,hooks,player} = harness();
  const waiting = Promise.withResolvers(), entered = Promise.withResolvers();
  hooks.put = () => { entered.resolve(); return waiting.promise; };
  const job = tx.commit({player:{...player,name:'saving'}});
  await entered.promise;
  assert.throws(()=>tx.local({player},{snapshot:true}),/正在保存/);
  await assert.rejects(tx.commit({player}),/正在保存/);
  waiting.resolve();
  await job;
  hooks.reader = true;
  assert.throws(()=>tx.local({player},{snapshot:true}),/只读/);
  await assert.rejects(tx.saveInput({id:'a'},()=>{}),/只读/);
  assert.equal(s.TimeRewind.snapshots.length,0);
  assert.equal(s.GameState.player.name,'saving');
});

test('a legacy local save cannot outrank a pending database commit when its mirror fails', async () => {
  const h = harness(), {state:s,tx,hooks,player,storage,records} = h;
  assert.equal(s.saveToLocalStorage(),true);
  const before = storage.get('doupo_runtime');
  let saved;
  hooks.put = name => {
    if (name !== 'settings') return;
    saved = s.saveToLocalStorage();
    hooks.reject = 'doupo_runtime';
  };
  const result = await tx.commit({player:{...player,name:'数据库进度'}});
  assert.equal(result.mirrored,false);
  assert.equal(saved,false);
  assert.equal(storage.get('doupo_runtime'),before);
  const main = records.get('settings:main');
  assert.equal(s.GameStorage.persistedPlayer(JSON.parse(before),main).name,'数据库进度');
  hooks.reject = null;
  assert.equal(s.saveToLocalStorage(),true);
});

test('an opening and its active chat pointer commit together or neither is visible', async () => {
  const {state:s,tx,records,hooks} = harness();
  hooks.put = table => { if (table === 'settings') throw Error('quota'); };
  await assert.rejects(tx.startChat({id:'new'},{}),/quota/);
  assert.equal(s.tavernState.activeChatId,'a');
  assert.equal(records.size,0);
  hooks.put = null;
  await tx.startChat({id:'new'},{});
  assert.equal(records.get('settings:main').activeChatId,'new');
  assert.equal(s.getActiveChat().id,'new');
});

test('an unknown slot is rejected before taking a rewind point or mutating the player', () => {
  const {state:s,tx,player,storage} = harness();
  assert.throws(()=>tx.local({player:{},badKey:1},{snapshot:true}),/未知进度字段/);
  assert.equal(s.TimeRewind.snapshots.length,0);
  assert.equal(s.GameState.player,player);
  assert.equal(storage.size,0);
});

test('a failed chat deletion keeps the existing session, changing selection cannot overwrite player progress', async () => {
  const {state:s,tx,records,hooks} = harness();
  const original = s.getActiveChat();
  records.set('chats:a',structuredClone(original));
  records.set('settings:main',{id:'main',activeChatId:'a',playerState:{name:'newer'}});
  s.tavernState.chats.push({id:'other',lifeId:'unrelated'},{id:'b',lifeId:'life'});
  hooks.put = () => { throw Error('quota'); };
  await assert.rejects(tx.deleteChat('a'),/quota/);
  assert.equal(records.has('chats:a'),true);
  assert.equal(s.getActiveChat(),original);
  hooks.put = null;
  await tx.deleteChat('a');
  assert.equal(s.tavernState.activeChatId,'b');
  assert.equal(records.get('settings:main').activeChatId,'b');
  assert.equal(records.get('settings:main').playerState.name,'newer');
});

test('reset preserves other rewind points and never publishes if their database write fails', async () => {
  const {state:s,tx,records,hooks} = harness();
  s.SaveManager = require('../assets/js/save-manager.js');
  const original = s.getActiveChat();
  original.messages.push({role:'user',content:'keep on failure'});
  s.TimeRewind.snapshots = [{chatId:'a',messages:[]},{chatId:'b',messages:[]}];
  const next = {...original,messages:[]};
  hooks.put = name => { if (name === 'settings') throw Error('quota'); };
  await assert.rejects(tx.resetChat(original,next),/quota/);
  assert.equal(s.getActiveChat(),original);
  assert.equal(s.TimeRewind.snapshots.length,2);
  assert.equal(records.has('chats:a'),false);
  hooks.put = null;
  await tx.resetChat(original,next);
  assert.equal(s.getActiveChat().messages.length,0);
  assert.deepEqual(records.get('settings:rewind:life').snapshots.map(p=>p.chatId),['b']);
  assert.equal(s.TimeRewind.snapshots[0].chatId,'b');
});
