// Run inside the isolated profile created by game-tabs.browser.cjs.
const assert = require('node:assert/strict');

module.exports = async function ({a,b,send,writer,reader,until}) {
  const before = await a.run(`(async () => {
    GameState.player.name = '本地旧进度';
    await createNewTavernChat();
    if (!saveToLocalStorage()) throw Error('baseline save failed');
    const original = getActiveChat(), input = TavernCore.clone(original);
    input.messages.push(createChatMessage('user','测试输入'));
    const controller = new AbortController();
    const put = db.chats.put;
    let cancelled = false;
    try {
      db.chats.put = async function (row) {
        await put.call(this,row);
        controller.abort();
      };
      await GameTransactions.saveInput(input, () => {}, controller.signal);
    } catch (error) {
      if (!controller.signal.aborted || error.name !== 'AbortError') throw error;
      cancelled = true;
    } finally { db.chats.put = put; }
    const stored = await db.chats.get(original.id);
    if (!cancelled || GameTransactions.isBusy() || original !== getActiveChat() ||
        stored.messages.length !== original.messages.length) throw Error('aborted input leaked');
    await GameTransactions.saveInput(input, () => {});

    const prior = localStorage.getItem('doupo_runtime'), setItem = Storage.prototype.setItem;
    const player = {...GameState.player, name:'数据库新进度'};
    const chat = {...input, playerState:player,
      messages:[...input.messages,createChatMessage('assistant','测试回复<flame_updates>旧档元数据</flame_updates>')]};
    Storage.prototype.setItem = function (key,value) {
      if (key === 'doupo_runtime') throw new DOMException('quota','QuotaExceededError');
      return setItem.call(this,key,value);
    };
    try {
      const result = await GameTransactions.commit({chat,player});
      if (!result.committed || result.mirrored || localStorage.getItem('doupo_runtime') !== prior)
        throw Error('failed mirror reported as success');
    } finally { Storage.prototype.setItem = setItem; }
    return performance.timeOrigin;
  })()`);

  await reader(b);
  await b.run('document.getElementById("game-tab-refresh").click()');
  await until(() => b.run(`document.getElementById('game-tab-player').textContent === '数据库新进度' &&
    document.getElementById('game-tab-story').textContent.includes('测试回复')`), 'reader recovery');
  assert.doesNotMatch(await b.run('document.getElementById("game-tab-story").textContent'), /旧档元数据/);
  // Reproduce a real engine opening the game's v1 database before the next startup.
  assert.equal(await a.run(`(async () => {
    db.close();
    const storage = await TavernLiteEngine.createDexieStorage().init();
    try {
      await storage.put('llmSettings', {key:'upgrade-marker', value:'保留引擎记录'});
      return storage.db.verno;
    } finally { storage.db.close(); }
  })()`), 2);
  await send('Page.reload',{ignoreCache:true},a.sessionId);
  await until(() => a.run('performance.timeOrigin !== ' + before), 'writer reload');
  await writer(a);
  assert.equal(await a.run('GameState.player.name'),'数据库新进度');
  assert.deepEqual(await a.run('getActiveChat().messages.slice(-2).map(m=>m.content)'),
    ['测试输入','测试回复<flame_updates>旧档元数据</flame_updates>']);
  assert.equal(await a.run('GameStorage.readRuntime().player.name'),'数据库新进度');
  assert.deepEqual(await a.run(`(async () => {
    await GameTransactions.write([db.chats], () => db.chats.update(getActiveChat().id, {name:'恢复后写入'}));
    return [db.verno, (await db.chats.get(getActiveChat().id)).name,
      (await db.table('llmSettings').get('upgrade-marker')).value];
  })()`), [2, '恢复后写入', '保留引擎记录']);
  console.log('Passed: Dexie input abort, failed mirror, reader recovery, v2 writer and engine data preservation');
};
