/* Optional bridge from the independent engine to the existing game's settings panel. */
(function(root) {
  'use strict';
  var state = {engine:null, sessionId:'', ready:false, busy:false, connectionId:'', presetId:'', worldbookIds:[], regexProfileId:''};
  var api = root.TavernLiteEngine;

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function(c) {
      return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];
    });
  }
  function text(value) { return value == null ? '' : String(value); }
  function gameState() {
    var player = root.GameState && root.GameState.player || {};
    var world = root.WorldState || {};
    var time = root.GameTime || {};
    return {
      player: player,
      scene: {description: world.environment || world.specificSpot || '', location: world.location || ''},
      world: world,
      time: time,
      description: root.GameState && root.GameState.settings && root.GameState.settings.systemRules || '',
      behavior: root.tavernState && root.tavernState.tavernSettings && root.tavernState.tavernSettings.styleGuide || '',
      scenario: world.environment || world.location || ''
    };
  }
  function activeChat() {
    if (!root.tavernState) return null;
    return root.tavernState.chats && root.tavernState.chats.find(function(row) { return row.id === root.tavernState.activeChatId; }) || null;
  }
  function activePreset() {
    var settings = root.tavernState && root.tavernState.tavernSettings || {};
    var rows = root.tavernState && root.tavernState.presets || [];
    return rows.find(function(row) { return row.id === settings.activePresetId; }) || rows[0] || null;
  }
  function activeWorldbookIds() {
    var settings = root.tavernState && root.tavernState.tavernSettings || {};
    var chat = activeChat();
    var card = chat && chat.characterCard || root.tavernState && root.tavernState.characterCard || {};
    return Array.from(new Set([].concat(settings.activeLorebookIds || [], card.lorebookIds || [])));
  }
  function activeRegexes() { return Array.isArray(root.regexScripts) ? root.regexScripts : []; }

  async function ensure() {
    if (state.engine) return state.engine;
    api = root.TavernLiteEngine;
    if (!api || !root.db) throw Error('独立引擎或游戏数据库尚未就绪，请稍后重试');
    var settings = root.GameState && root.GameState.settings || {};
    var credentials = {};
    var connections = [];
    (settings.apis || []).forEach(function(row) {
      var id = 'legacy-' + row.id;
      var credentialId = 'legacy-key-' + row.id;
      if (row.apiKey || row.key) credentials[credentialId] = row.apiKey || row.key;
      connections.push({id:id, name:row.name || '现有接口', provider:'openai-compatible', baseUrl:row.url || '', model:row.model || '', credentialId:credentialId, stream:true, timeout:120000});
    });
    var adapter = api.createDexieStorage({db:root.db});
    state.engine = new api.TavernEngine({
      storage:adapter,
      credentials:credentials,
      getGameState:gameState,
      getPlayer:function() { return root.GameState && root.GameState.player; },
      getScene:function() { var world = root.WorldState || {}; return {description:world.environment || '', location:world.location || ''}; }
    });
    await state.engine.init();
    var storedConnections = await adapter.list('llmConnections');
    for (var i = 0; i < connections.length; i++) if (!storedConnections.some(function(row) { return row.id === connections[i].id; })) await adapter.put('llmConnections', connections[i]);
    var preset = activePreset();
    if (preset) {
      state.presetId = 'legacy-preset-' + preset.id;
      if (!(await adapter.get('llmPresets', state.presetId))) await state.engine.importPreset(Object.assign({}, preset, {id:state.presetId}));
    }
    var books = root.tavernState && root.tavernState.lorebooks || [];
    state.worldbookIds = [];
    for (var b = 0; b < books.length; b++) if (activeWorldbookIds().includes(books[b].id)) {
      var bookId = 'legacy-worldbook-' + books[b].id;
      state.worldbookIds.push(bookId);
      if (!(await adapter.get('llmWorldbooks', bookId))) await state.engine.importWorldbook(Object.assign({}, books[b], {id:bookId}));
    }
    state.regexProfileId = 'legacy-regex-default';
    if (!(await adapter.get('llmRegexProfiles', state.regexProfileId))) await state.engine.importRegexProfile({id:state.regexProfileId, name:'现有正则规则', scripts:activeRegexes()});
    state.connectionId = connections.find(function(row) { return row.id === 'legacy-' + settings.activeApi; })?.id || connections[0]?.id || '';
    state.engine.current = {connectionId:state.connectionId, presetId:state.presetId, worldbookIds:state.worldbookIds, regexProfileId:state.regexProfileId};
    var chat = activeChat();
    var saveId = 'doupo:' + text(root.GameState && root.GameState.player && root.GameState.player.lifeId || 'current') + ':' + text(chat && chat.id || 'session');
    state.sessionId = await state.engine.sessions.forSave(saveId);
    var existing = await adapter.messages(state.sessionId);
    if (!existing.length && chat && Array.isArray(chat.messages)) for (var m = 0; m < chat.messages.length; m++) {
      var message = chat.messages[m];
      await adapter.put('llmMessages', {id:'legacy-message-' + state.sessionId + '-' + m, sessionId:state.sessionId, sequence:m, role:message.role === 'assistant' ? 'assistant' : 'user', rawContent:text(message.content), content:text(message.content), displayContent:text(message.content), source:'legacy-history', metadata:{}, createdAt:Date.now()});
    }
    state.ready = true;
    return state.engine;
  }
  function setStatus(node, message, warning) { if (!node) return; node.textContent = message; node.classList.toggle('llm-engine-warning', !!warning); }
  function render(body) {
    if (!body) return;
    body.innerHTML = '<div class="llm-engine-settings">' +
      '<div class="llm-engine-card"><h4>TavernLite Engine 检查器</h4><p>读取当前游戏的公开状态、活跃预设、世界书和正则。预览不会发送请求，也不会推进存档。</p><div class="llm-engine-actions"><button type="button" class="text-btn" data-engine-init>初始化引擎</button><button type="button" class="text-btn" data-engine-export>导出脱敏配置</button></div><p class="llm-engine-status" data-engine-status>等待初始化</p></div>' +
      '<div class="llm-engine-card"><h4>本轮输入</h4><textarea data-engine-input placeholder="输入一句玩家行动"></textarea><div class="llm-engine-actions"><button type="button" class="text-btn" data-engine-preview disabled>预览最终请求</button></div></div>' +
      '<div class="llm-engine-card"><h4>提示词检查器</h4><pre data-engine-inspector>尚未生成预览</pre></div>' +
      '</div>';
    var status = body.querySelector('[data-engine-status]'), previewButton = body.querySelector('[data-engine-preview]'), input = body.querySelector('[data-engine-input]');
    body.querySelector('[data-engine-init]').addEventListener('click', function() { ensure().then(function() { previewButton.disabled = false; setStatus(status, '引擎已初始化，可预览当前请求。'); }).catch(function(error) { setStatus(status, error.message, true); }); });
    previewButton.addEventListener('click', async function() {
      if (state.busy) return; state.busy = true; previewButton.disabled = true;
      try { var result = await (await ensure()).preview({sessionId:state.sessionId, input:input.value}); body.querySelector('[data-engine-inspector]').textContent = JSON.stringify(result, null, 2); setStatus(status, '预览完成，未发起请求。'); }
      catch (error) { setStatus(status, error.message, true); }
      finally { state.busy = false; previewButton.disabled = false; }
    });
    body.querySelector('[data-engine-export]').addEventListener('click', async function() { try { var result = await (await ensure()).exportConfig(); body.querySelector('[data-engine-inspector]').textContent = JSON.stringify(result, null, 2); setStatus(status, '已生成脱敏配置。'); } catch (error) { setStatus(status, error.message, true); } });
    ensure().then(function() { previewButton.disabled = false; setStatus(status, '引擎已初始化，可预览当前请求。'); }).catch(function(error) { setStatus(status, error.message, true); });
  }
  root.TavernLiteEngineUI = {render:render, ensure:ensure};
})(typeof globalThis !== 'undefined' ? globalThis : window);
