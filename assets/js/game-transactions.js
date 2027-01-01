/* Two commit boundaries. Local actions are synchronous. Database actions
 * publish only after Dexie commits, with a best-effort local mirror. */
var GameTransactions = (function () {
  'use strict';
  let phase = 'idle';

  function assertWriter() {
    if (!GameStore.canWrite()) throw Error('此页面只读，请先接管游戏');
  }
  function assertScenario(chat, newBook) {
    if (GameState.player?.scenario === undefined && !newBook) return;
    const bound = TavernWiring.scenarioBook(GameState.player, chat, newBook ? [newBook] : tavernState.lorebooks);
    if (!bound) throw Error('剧本世界书缺少对应的人生');
  }
  function begin(next) {
    assertWriter();
    if (phase !== 'idle') throw Error('进度正在保存，请稍后重试');
    phase = next;
  }

  // The proposal must contain replacements, never changes to live objects.
  function local(changes, {snapshot = false, failure = '浏览器未能保存，本次操作已撤回'} = {}) {
    if (GameStore.isCreating()) throw Error('请先完成创角或返回首页');
    assertScenario();
    GameStore.validate(changes);
    const player = changes.player ?? GameState.player;
    if (changes.gameTime && player?.scenario?.dailyEvents?.length) {
      const next = ContentPackCore.atScenarioTime(player, changes.gameTime);
      if (next !== player) changes = {...changes, player:next};
    }
    begin('local');
    try {
      const state = GameStore.read();
      const previous = {};
      for (const key of Object.keys(changes)) previous[key] = state[key];
      const settings = TavernCore.clone(state.settings);
      const tavern = typeof tavernState === 'undefined' ? null : tavernState;
      const main = TavernCore.clone(tavern?.tavernSettings);
      const points = snapshot && typeof TimeRewind !== 'undefined' && TimeRewind.snapshots.slice();
      try {
        if (snapshot && typeof takeSnapshot === 'function' && typeof getActiveChat === 'function') {
          const chat = getActiveChat();
          if (chat) takeSnapshot(chat.messages, chat.variables);
        }
        GameStore.apply(changes);
        if (saveToLocalStorage() !== true) throw Error(failure);
        return true;
      } catch (error) {
        GameStore.apply(previous);
        GameState.settings = settings;
        if (tavern) tavern.tavernSettings = main;
        if (points) TimeRewind.snapshots = points;
        throw error;
      }
    } finally { phase = 'idle'; }
  }

  // Only database I/O belongs inside persist. Cancellation stays wired until
  // the transaction settles, including the interval after its last put.
  async function write(tables, persist, {check, signal, publish} = {}) {
    begin('database');
    let abort;
    function validate() {
      assertWriter();
      if (signal?.aborted) throw TavernCore.abortError();
      check?.();
    }
    try {
      validate();
      await db.transaction('rw', tables, async tx => {
        validate();
        if (signal) {
          abort = () => { try { tx.abort(); } catch (_) {} };
          signal.addEventListener('abort', abort, {once:true});
        }
        await persist();
        validate();
      });
      phase = 'publish';
      return publish?.();
    } finally {
      if (abort) signal.removeEventListener('abort', abort);
      phase = 'idle';
    }
  }

  // The caller retains ownership of notices. A mirror failure cannot undo a
  // committed database write or turn a completed battle into a retry.
  function mirror() {
    try { return saveToLocalStorage() === true; }
    catch (_) { return false; }
  }

  function commit({chat, player, openWorldState, check, checkStored, signal}) {
    if (GameStore.isCreating()) throw Error('请先完成创角或返回首页');
    assertScenario(chat);
    if (!chat && !player) throw Error('缺少待保存的会话或角色');
    const tables = chat ? [db.chats, db.tavernSettings] : [db.tavernSettings];
    const changes = {};
    if (player) changes.player = player;
    if (openWorldState !== undefined) changes.openWorldState = openWorldState;
    let main;
    return write(tables, async () => {
      if (chat) {
        if (checkStored && db.chats.get) checkStored(await db.chats.get(chat.id));
        await db.chats.put(chat);
      }
      if (player || openWorldState !== undefined) {
        main = GameStorage.progressRecord({...GameStore.read(), ...changes},
          tavernState.tavernSettings, chat?.id ?? tavernState.activeChatId);
        await db.tavernSettings.put(main);
      }
    }, {check, signal, publish() {
      if (chat) GameStore.replaceChat(chat);
      GameStore.apply(changes);
      if (main) tavernState.tavernSettings = main;
      return {committed:true, mirrored:main ? mirror() : null};
    }});
  }

  function startChat(chat, settings, sameLife, newBook) {
    const owner = GameState.player, current = tavernState.activeChatId;
    const tables = [db.chats, db.tavernSettings];
    if (newBook) tables.push(db.lorebooks);
    assertScenario(chat, newBook);
    const main = GameStorage.progressRecord(GameStore.read(), settings, chat.id);
    function check() {
      if (GameState.player !== owner || tavernState.activeChatId !== current || (sameLife && !sameLife()))
        throw Error('当前人生或会话已变化，请重新创建对话');
    }
    return write(tables, async () => {
      if (newBook) await db.lorebooks.add(newBook);
      await db.chats.put(chat);
      check();
      await db.tavernSettings.put(main);
    }, {check, publish() {
      if (newBook) tavernState.lorebooks.push(newBook);
      // During creation the pending chat is already rendered in memory.
      if (!tavernState.chats.includes(chat)) tavernState.chats.unshift(chat);
      tavernState.activeChatId = chat.id;
      tavernState.tavernSettings = main;
    }});
  }

  function deleteChat(id) {
    const current = tavernState.activeChatId, owner = GameState.player;
    const remaining = tavernState.chats.filter(row => row.id !== id);
    const activeChatId = current !== id ? current :
      remaining.find(row => !row.lifeId || row.lifeId === owner.lifeId)?.id ?? null;
    return write([db.chats, db.tavernSettings], async () => {
      await db.chats.delete(id);
      if (current === id) await db.tavernSettings.update('main', {activeChatId});
    }, {
      check() {
        if (GameState.player !== owner || tavernState.activeChatId !== current)
          throw Error('当前人生或会话已变化，已取消删除');
      },
      publish() {
        tavernState.chats = remaining;
        tavernState.activeChatId = activeChatId;
        if (tavernState.tavernSettings) tavernState.tavernSettings.activeChatId = activeChatId;
      }
    });
  }

  function resetChat(source, next) {
    const life = GameState.player.lifeId;
    const points = TimeRewind.snapshots.filter(point => point.chatId !== source.id);
    return write([db.chats, db.tavernSettings], async () => {
      await db.chats.put(next);
      if (life) await db.tavernSettings.put(SaveManager.rewindRecord(life, points));
    }, {
      check() {
        if (getActiveChat() !== source || GameState.player.lifeId !== life)
          throw Error('当前人生或会话已变化，已取消重置');
      },
      publish() {
        GameStore.replaceChat(next);
        TimeRewind.snapshots = points;
      }
    });
  }

  function assertLifeChats(lifeId, incoming, existing) {
    const ids = new Set(incoming.map(chat => chat.id));
    for (const chat of existing) {
      if (!chat.lifeId) throw Error('本机已有归属不明的会话，请先备份并核对。');
      if (chat.lifeId === lifeId) {
        if (GameState.player?.lifeId !== lifeId || !GameState.player.name)
          throw Error('本机已有该人生的其他进度，请先读取该人生并备份。');
      } else if (ids.has(chat.id)) throw Error('会话编号与其他人生冲突，已停止导入。');
    }
  }

  function assertLifeTarget(save) {
    assertLifeChats(save.player.lifeId, save.tavern.chats, tavernState.chats);
    const books = new Map(tavernState.lorebooks.map(book => [book.id, book]));
    for (const book of save.tavern.lorebooks) {
      const existing = books.get(book.id);
      if (book.scenarioOwner && existing && JSON.stringify(existing) !== JSON.stringify(book))
        throw Error('剧本专属书与本机资料冲突，不能安全替换。');
    }
  }

  function prepareLife(save) {
    assertLifeTarget(save);
    const library = save.tavern;
    const cards = [tavernState.characterCard, ...tavernState.chats.filter(chat => chat.lifeId !== save.player.lifeId)
      .map(chat => chat.characterCard)].filter(Boolean);
    const cardId = card => LorebookCore.cardIdentity(card);
    const occupiedCards = new Set(cards.map(cardId));
    const occupiedBooks = new Set(cards.flatMap(card => card.lorebookIds || []));
    const renamedCards = new Map();
    for (const chat of library.chats) {
      const card = chat.characterCard, original = cardId(card);
      if (occupiedCards.has(original) && !renamedCards.has(original)) renamedCards.set(original, crypto.randomUUID());
      card.loreCardId = renamedCards.get(original) || original;
    }
    function aliases(rows, local, owned) {
      const existing = new Map(local.map(row => [row.id, row]));
      const changes = new Map();
      for (const row of rows) {
        const previous = existing.get(row.id);
        if (row.scenarioOwner || (!owned?.has(row.id) && (!previous || JSON.stringify(previous) === JSON.stringify(row)))) continue;
        const original = row.id;
        row.id = crypto.randomUUID();
        changes.set(original, row.id);
      }
      return changes;
    }
    const books = aliases(library.lorebooks, tavernState.lorebooks, occupiedBooks);
    const presets = aliases(library.presets, tavernState.presets);
    function remap(value) {
      if (!value || typeof value !== 'object') return;
      for (const [key, field] of Object.entries(value)) {
        if (key === 'lorebookId' || key === 'bookId') value[key] = books.get(field) || field;
        else if (key === 'presetId' || key === 'activePresetId') value[key] = presets.get(field) || field;
        else if (['lorebookIds','activeLorebookIds','pausedLorebookIds'].includes(key) && Array.isArray(field))
          value[key] = field.map(id => books.get(id) || id);
        else if (key === 'loreEffects' && Array.isArray(field)) {
          for (const effect of field) {
            const [bookId, entryId] = JSON.parse(effect[0]);
            if (books.has(bookId)) effect[0] = JSON.stringify([books.get(bookId), entryId]);
          }
        } else remap(field);
      }
    }
    if (books.size || presets.size) remap(save);
  }

  async function replaceLife(lifeId, library) {
    const stored = await db.chats.toArray();
    assertLifeChats(lifeId, library.chats, stored);
    const current = new Set(tavernState.chats.filter(chat => chat.lifeId === lifeId).map(chat => chat.id));
    const ids = new Set(library.chats.map(chat => chat.id));
    if (stored.some(chat => chat.lifeId === lifeId && !current.has(chat.id)))
      throw Error('本机已有未加载的同人生会话，请刷新后重试。');
    if (GameState.player?.lifeId !== lifeId && (await db.tavernSettings.get('rewind:'+lifeId))?.snapshots?.length)
      throw Error('本机已有该人生的回溯记录，不能直接覆盖。');
    for (const key of ['lorebooks','presets']) {
      const rows = library[key];
      const existing = await db[key].bulkGet(rows.map(row => row.id));
      if (existing.some((row,index) => row && JSON.stringify(row) !== JSON.stringify(rows[index])))
        throw Error('本机资料发生冲突，请刷新后重新导入。');
    }
    const removed = [...current].filter(id => !ids.has(id));
    if (removed.length) await db.chats.bulkDelete(removed);
  }

  function restore(main, points, library, check, singleLife = false) {
    const tables = [db.tavernSettings];
    if (library) tables.push(db.chats, db.lorebooks, db.presets, db.characterCard);
    return write(tables, async () => {
      if (singleLife) await replaceLife(main.playerState.lifeId, library);
      await db.tavernSettings.put(SaveManager.rewindRecord(main.playerState.lifeId, points));
      if (library) {
        await db.chats.bulkPut(library.chats);
        await db.lorebooks.bulkPut(library.lorebooks);
        await db.presets.bulkPut(library.presets);
        if (!singleLife && library.characterCard) await db.characterCard.put({...library.characterCard, id:'active'});
      }
      await db.tavernSettings.put(main);
    }, {check});
  }

  // Once committed, input survives a failed generation. Until then cancellation
  // rolls back the put and the composer retains its draft.
  function saveInput(chat, check, signal) {
    assertScenario(chat);
    return write([db.chats], () => db.chats.put(chat), {
      check, signal,
      publish() { GameStore.replaceChat(TavernCore.clone(chat)); }
    });
  }

  return {local, write, commit, startChat, deleteChat, resetChat, assertLifeTarget, prepareLife, restore, saveInput, mirror,
    isBusy:() => phase !== 'idle', isDatabasePending:() => phase === 'database'};
})();
