/* Two commit boundaries. Local actions are synchronous. Database actions
 * publish only after Dexie commits, with a best-effort local mirror. */
var GameTransactions = (function () {
  'use strict';
  let phase = 'idle';

  function assertWriter() {
    if (!GameStore.canWrite()) throw Error('此页面只读，请先接管游戏');
  }
  function begin(next) {
    assertWriter();
    if (phase !== 'idle') throw Error('进度正在保存，请稍后重试');
    phase = next;
  }

  // The proposal must contain replacements, never changes to live objects.
  function local(changes, {snapshot = false, failure = '浏览器未能保存，本次操作已撤回'} = {}) {
    if (GameStore.isCreating()) throw Error('请先完成创角或返回首页');
    GameStore.validate(changes);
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

  function startChat(chat, settings, sameLife) {
    const owner = GameState.player, current = tavernState.activeChatId;
    const main = GameStorage.progressRecord(GameStore.read(), settings, chat.id);
    function check() {
      if (GameState.player !== owner || tavernState.activeChatId !== current || (sameLife && !sameLife()))
        throw Error('当前人生或会话已变化，请重新创建对话');
    }
    return write([db.chats, db.tavernSettings], async () => {
      await db.chats.put(chat);
      check();
      await db.tavernSettings.put(main);
    }, {check, publish() {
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

  // A character-only backup still replaces the life and its rewind history.
  // Only a full backup carries library rows to upsert alongside that progress.
  function restore(main, points, library, check) {
    const tables = [db.tavernSettings];
    if (library) tables.push(db.chats, db.lorebooks, db.presets, db.characterCard);
    return write(tables, async () => {
      await db.tavernSettings.put(SaveManager.rewindRecord(main.playerState.lifeId, points));
      if (library) {
        await db.chats.bulkPut(library.chats);
        await db.lorebooks.bulkPut(library.lorebooks);
        await db.presets.bulkPut(library.presets);
        if (library.characterCard) await db.characterCard.put({...library.characterCard, id:'active'});
      }
      await db.tavernSettings.put(main);
    }, {check});
  }

  // Once committed, input survives a failed generation. Until then cancellation
  // rolls back the put and the composer retains its draft.
  function saveInput(chat, check, signal) {
    return write([db.chats], () => db.chats.put(chat), {
      check, signal,
      publish() { GameStore.replaceChat(TavernCore.clone(chat)); }
    });
  }

  return {local, write, commit, startChat, deleteChat, resetChat, restore, saveInput, mirror,
    isBusy:() => phase !== 'idle', isDatabasePending:() => phase === 'database'};
})();
