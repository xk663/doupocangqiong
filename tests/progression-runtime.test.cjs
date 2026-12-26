const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const CultivationCore = require('../assets/js/cultivation-core.js');
const copy = value => JSON.parse(JSON.stringify(value));

function harness() {
  let nextId = 0, writes = 0, snapshotCalls = 0, saveBehavior = null;
  const busy = new Set(), notices = [], saved = [], observed = [];
  let player = { name: '修行旅人', lifeId: 'life-one', realm: '斗之气·三段',
    history: [{ time: '此前', text: '到达乌坦城' }], inventory: [{ name: '干粮', qty: 2 }] };
  player = CultivationCore.setMode(CultivationCore.awardXP(player, { id: 'first-commission', amount: 6, source: '乌坦委托' }), 'rules');
  const context = {
    CultivationCore, TavernCore: { clone: copy }, crypto: { randomUUID: () => 'runtime-' + ++nextId }, console,
    GameState: { phase: 'game', player, settings: { playerSavedAt: 10, nested: { value: 'original' } } },
    Economy: { gold: 20, silver: 9 },
    GameTime: { year: 1, month: 1, day: 2, hour: 8, minute: 30, totalHours: 4 },
    WorldState: { location: '乌坦城', specificSpot: '清居' },
    tavernState: { activeChatId: 'chat-one', tavernSettings: { playerStateAt: 10, nested: { value: 'original' } } },
    TimeRewind: { snapshots: [{ id: 'existing-snapshot', player: copy(player) }] }, db: {},
    GameTabs: { canWrite: () => !busy.has('reader') },
    getActiveChat: () => ({ id: 'chat-one', messages: [{ id: 'message-one', role: 'assistant', content: '此前的正文' }], variables: { chapter: 1 } }),
    getTimeString: () => context.GameTime.hour + ':' + context.GameTime.minute,
    showToast: (message, type) => notices.push({ message, type }),
    document: { getElementById: () => null },
    takeSnapshot: (messages, variables) => {
      snapshotCalls++;
      context.TimeRewind.snapshots.push({ id: 'new-snapshot-' + snapshotCalls,
        messages: copy(messages), variables: copy(variables), player: copy(context.GameState.player),
        economy: copy(context.Economy), gameTime: copy(context.GameTime) });
    },
    saveToLocalStorage: () => {
      writes++;
      observed.push({ runtimeBusy: context.ProgressionRuntime.isBusy(), uiBusy: context.CultivationUI.isBusy() });
      if (saveBehavior) return saveBehavior(context);
      context.GameState.settings.playerSavedAt = 20;
      context.tavernState.tavernSettings.playerStateAt = 20;
      saved.push(capture(context));
      return true;
    }
  };
  for (const name of ['SaveManager', 'WorldMapBridge', 'BattleBridge', 'WutanJourneyUI', 'SummaryUI', 'ResidenceUI', 'BeautyRoster', 'PersonnelUI']) {
    context[name] = { isBusy: () => busy.has(name) };
  }
  require('./helpers/game-services.cjs')(context);
  for (const file of ['cultivation-ui.js', 'progression-runtime.js']) {
    vm.runInContext(fs.readFileSync(require.resolve('../assets/js/' + file), 'utf8'), context);
  }
  return { context, busy, notices, saved, observed,
    get writes() { return writes; }, get snapshotCalls() { return snapshotCalls; },
    setSave: value => { saveBehavior = value; } };
}

function capture(context) {
  return copy({ player: context.GameState.player, economy: context.Economy, time: context.GameTime,
    settings: context.GameState.settings, tavernSettings: context.tavernState.tavernSettings,
    snapshots: context.TimeRewind.snapshots });
}

function request(context) {
  const before = context.ProgressionRuntime.read();
  const next = CultivationCore.transition(before, { type: 'train', id: 'direct-train',
    expectedRevision: CultivationCore.read(before.player).revision });
  return { before, next };
}

for (const failure of ['false', 'throw']) test('a storage ' + failure + ' restores player, money, time, both settings objects and rewind snapshots', () => {
  const h = harness(), c = h.context, original = capture(c);
  const references = { player: c.GameState.player, economy: c.Economy, time: c.GameTime, snapshot: c.TimeRewind.snapshots[0] };
  const { before, next } = request(c);
  h.setSave(() => {
    // Exercise rollback after a persistence adapter has already touched nested metadata.
    c.GameState.settings.playerSavedAt = 999;
    c.GameState.settings.nested.value = 'modified';
    c.tavernState.tavernSettings.playerStateAt = 999;
    c.tavernState.tavernSettings.nested.value = 'modified';
    if (failure === 'throw') throw Error('storage adapter failed');
    return false;
  });
  assert.throws(() => c.ProgressionRuntime.commit(next, before), /撤回|storage adapter failed/);
  assert.deepEqual(capture(c), original);
  assert.equal(c.GameState.player, references.player);
  assert.equal(c.Economy, references.economy);
  assert.equal(c.GameTime, references.time);
  assert.equal(c.TimeRewind.snapshots[0], references.snapshot);
  assert.equal(h.writes, 1);
  assert.equal(h.saved.length, 0);
  assert.equal(c.ProgressionRuntime.isBusy(), false);
  h.setSave(null);
  assert.equal(c.ProgressionRuntime.commit(next, before), true, 'failed saves must release the runtime lock');
});

const staleChanges = {
  player: c => { c.GameState.player.condition = '新的伤势'; },
  economy: c => { c.Economy.gold++; },
  time: c => { c.GameTime.totalHours++; },
  location: c => { c.WorldState.specificSpot = '坊市'; },
  chat: c => { c.tavernState.activeChatId = 'chat-two'; }
};
for (const [field, change] of Object.entries(staleChanges)) test('a stale ' + field + ' fingerprint rejects the proposal before snapshots or storage', () => {
  const h = harness(), c = h.context, { before, next } = request(c);
  change(c);
  const current = capture(c);
  assert.throws(() => c.ProgressionRuntime.commit(next, before), /进度已变化/);
  assert.deepEqual(capture(c), current);
  assert.equal(h.writes, 0);
  assert.equal(h.snapshotCalls, 0);
  assert.equal(c.ProgressionRuntime.isBusy(), false);
});

for (const blocked of ['reader', 'BattleBridge']) test(blocked + ' becoming active after proposal creation prevents committing', () => {
  const h = harness(), c = h.context, { before, next } = request(c);
  h.busy.add(blocked);
  const current = capture(c);
  assert.throws(() => c.ProgressionRuntime.commit(next, before), blocked === 'reader' ? /只读/ : /当前行动/);
  assert.deepEqual(capture(c), current);
  assert.equal(h.writes, 0);
  assert.equal(h.snapshotCalls, 0);
  assert.equal(c.ProgressionRuntime.isBusy(), false);
});

test('a successful UI training commits while its own saving flag is set and snapshots the previous state', async () => {
  const h = harness(), c = h.context, original = capture(c);
  assert.equal(await c.CultivationUI.train(CultivationCore.read(c.GameState.player).revision), true);
  assert.equal(h.writes, 1);
  assert.deepEqual(h.observed, [{ runtimeBusy: true, uiBusy: true }]);
  assert.equal(c.GameState.player.cultivation.xp, 3);
  assert.equal(c.GameState.player.cultivation.progress, 25);
  assert.equal(c.Economy.gold, 18);
  assert.equal(c.GameTime.totalHours, 6);
  assert.equal(c.GameState.player.history[0].source, 'cultivation');
  assert.match(c.GameState.player.history[0].text, /修炼完成/);
  assert.equal(c.TimeRewind.snapshots.length, 2);
  assert.deepEqual(copy(c.TimeRewind.snapshots[1].player), original.player);
  assert.deepEqual(copy(c.TimeRewind.snapshots[1].economy), original.economy);
  assert.deepEqual(copy(c.TimeRewind.snapshots[1].gameTime), original.time);
  assert.equal(h.saved[0].player.cultivation.progress, 25);
  assert.equal(h.notices.at(-1).type, 'success');
  assert.equal(c.ProgressionRuntime.isBusy(), false);
  assert.equal(c.CultivationUI.isBusy(), false);
});

test('the same accepted proposal cannot be committed twice and the caller result remains unchanged', () => {
  const h = harness(), c = h.context, { before, next } = request(c), proposal = copy(next);
  assert.equal(c.ProgressionRuntime.commit(next, before), true);
  const current = capture(c);
  assert.throws(() => c.ProgressionRuntime.commit(next, before), /进度已变化/);
  assert.deepEqual(capture(c), current);
  assert.deepEqual(copy(next), proposal);
  assert.equal(h.writes, 1);
  assert.equal(h.snapshotCalls, 1);
});

test('reentrant commits during persistence cannot start a second write', () => {
  const h = harness(), c = h.context, { before, next } = request(c);
  h.setSave(() => {
    const nested = request(c);
    assert.throws(() => c.ProgressionRuntime.commit(nested.next, nested.before), /正在保存/);
    return true;
  });
  assert.equal(c.ProgressionRuntime.commit(next, before), true);
  assert.equal(h.writes, 1);
  assert.equal(h.snapshotCalls, 1);
  assert.equal(c.Economy.gold, 18);
  assert.equal(c.ProgressionRuntime.isBusy(), false);
});

test('snapshot construction failure never reaches persistence and releases the runtime lock', () => {
  const h = harness(), c = h.context, { before, next } = request(c), original = capture(c);
  c.takeSnapshot = () => {
    c.TimeRewind.snapshots.push({ id: 'partial-snapshot' });
    throw Error('snapshot failed');
  };
  assert.throws(() => c.ProgressionRuntime.commit(next, before), /snapshot failed/);
  assert.deepEqual(capture(c), original);
  assert.equal(h.writes, 0);
  assert.equal(c.ProgressionRuntime.isBusy(), false);
});
