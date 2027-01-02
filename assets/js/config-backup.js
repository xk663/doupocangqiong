var ConfigBackup = (function () {
  'use strict';
  const backupId = 'config-backup:v1';
  const legacyKey = 'doupo_api_backup';
  const object = value => !!value && typeof value === 'object' && !Array.isArray(value);
  const strings = value => Array.isArray(value) && value.every(item => typeof item === 'string');
  const shared = book => !book.scenarioOwner && !book.catalogArchive;
  const secretFields = /^(?:api[-_]?key|key|authorization|access[-_]?token|refresh[-_]?token|token|password|secret|discord.*|webhook|proxy_password|custom_include_headers)$/i;
  const progressFields = /^(?:player|playerState|playerSavedAt|chats?|activeChatId|chatId|messages|history|memory|memoryTable|snapshots|variables|lifeId|scenarioOwner|characterCard|tavern|runtimeState|openWorldState|gameTime|worldState|economy|questSystem|studioState|saves|rewind|turnBefore|lastBackupIds|lastBackupTime)$/i;
  let busy = false;

  function requireValid(condition, name) {
    if (!condition) throw Error(name+'格式无效');
  }

  function fields(source, types) {
    requireValid(object(source), '配置');
    const result = {};
    for (const [key, type] of Object.entries(types)) {
      const value = source[key];
      if (value === undefined) continue;
      requireValid(typeof type === 'function' ? type(value) : typeof value === type, key);
      result[key] = value;
    }
    return result;
  }

  function rows(list, name, limit, convert) {
    requireValid(Array.isArray(list) && list.length <= limit, name);
    const ids = new Set();
    return list.map(row => {
      requireValid(object(row) && typeof row.id === 'string' && row.id.trim() && !ids.has(row.id), name+' ID');
      ids.add(row.id);
      return convert(row);
    });
  }

  function connection(api, withKeys) {
    const result = fields(api, {id:'string', name:'string', url:'string', backend:'string', model:'string',
      enabled:'boolean', localRelay:'boolean', thinkingLevel:'string', allowUnmarkedEOF:'boolean',
      idleTimeoutSeconds:Number.isFinite, models:strings, lastSync:value => value === null || Number.isFinite(value)});
    requireValid(typeof result.url === 'string', '接口地址');
    if (withKeys) {
      const key = api.apiKey || api.key || '';
      requireValid(typeof key === 'string', '接口密钥');
      result.apiKey = result.key = key;
    } else if (result.url) {
      result.url = TavernCore.redact({url:result.url}).url.split('#')[0];
    }
    return result;
  }

  function connections(source, withKeys) {
    const reference = value => value === null || typeof value === 'string';
    const result = fields(source, {activeApi:reference, activeSecondaryApi:reference});
    result.apis = rows(source.apis, '接口列表', 1000, api => connection(api, withKeys));
    result.activeApi ||= null;
    result.activeSecondaryApi ||= '';
    return result;
  }

  function settings(source, withKeys) {
    const result = connections(source, withKeys);
    Object.assign(result, fields(source, {systemRules:'string', useCustomRules:'boolean'}));
    if (source.beautyApi) result.beautyApi = connection(source.beautyApi, withKeys);
    if (source.sceneDialogue) result.sceneDialogue = fields(source.sceneDialogue, {enabled:'boolean', map:'string', residence:'string'});
    if (source.battle) result.battle = BattleCore.settings(source.battle);
    requireValid(source.protocols == null || object(source.protocols), '正文规则');
    result.protocols = {};
    // Keep retired user templates portable, without registering them as active rules.
    for (const key of [...Object.keys(PROTOCOL_DEFAULTS),'settlement','battleTrigger','autoBattle']) {
      if (!source.protocols?.[key]) continue;
      const rule = fields(source.protocols[key], {enabled:'boolean', custom:'boolean', content:'string', customContent:'string'});
      if (!PROTOCOL_DEFAULTS[key]) {
        if (!rule.custom && typeof rule.customContent !== 'string') continue;
        if (!rule.custom) rule.content = '';
      } else if (!rule.custom) rule.content = PROTOCOL_DEFAULTS[key].content;
      requireValid(typeof rule.content === 'string', '正文规则');
      result.protocols[key] = rule;
    }
    const prompt = {enabled:'boolean', text:'string'};
    if (source.gameplayPrompt) result.gameplayPrompt = fields(source.gameplayPrompt, prompt);
    if (source.gameplayExtras) {
      result.gameplayExtras = {};
      for (const key of ['clear','shushan','intense']) {
        if (source.gameplayExtras[key]) result.gameplayExtras[key] = fields(source.gameplayExtras[key], prompt);
      }
    }
    return result;
  }

  function preferences(source) {
    return fields(source, {activePresetId:'string', activeLorebookIds:strings, userName:'string',
      customTags:strings, pureTextMode:'boolean', styleGuide:'string', loreScanDepth:Number.isFinite,
      loreBudget:Number.isFinite, loreContextPercent:Number.isFinite, loreRecursionDepth:Number.isFinite,
      loreMinActivations:Number.isFinite, loreMaxScanDepth:Number.isFinite, loreIncludeNames:'boolean',
      loreCaseSensitive:'boolean', loreWholeWords:'boolean', loreGroupScoring:'boolean'});
  }

  function cleanLibrary(value) {
    if (Array.isArray(value)) return value.map(cleanLibrary);
    if (!object(value)) return value;
    const result = {};
    for (const [key, field] of Object.entries(value)) {
      if (['__proto__','prototype','constructor'].includes(key) || progressFields.test(key) || secretFields.test(key)) continue;
      result[key] = cleanLibrary(field);
    }
    return result;
  }

  function script(row) {
    const result = fields(row, {id:'string', scriptName:'string', findRegex:'string', replaceString:'string',
      trimStrings:strings, placement:value => Array.isArray(value) ? value.every(Number.isInteger) : [0,1,2,'0','1','2'].includes(value),
      targetRole:'string', disabled:'boolean', markdownOnly:'boolean', promptOnly:'boolean', runOnEdit:'boolean',
      substituteRegex:Number.isFinite, minDepth:value => value == null || Number.isFinite(value),
      maxDepth:value => value == null || Number.isFinite(value)});
    requireValid(typeof result.findRegex === 'string', '正则脚本');
    return result;
  }

  function scopedScripts(list) {
    requireValid(Array.isArray(list) && list.length <= 256, '正则脚本');
    return list.map(script);
  }

  function preset(row) {
    const result = cleanLibrary(PresetCore.portable(row));
    requireValid(typeof result.name === 'string' && object(result.settings), '预设');
    if (typeof row.settings.apiId === 'string') result.settings.apiId = row.settings.apiId;
    for (const extension of [result.extensions, result.st_fields?.extensions]) {
      if (extension?.regex_scripts !== undefined) extension.regex_scripts = scopedScripts(extension.regex_scripts);
    }
    PresetCore.validatePreset({...result, prompts:result.prompts ?? [], prompt_order:result.prompt_order ?? []});
    return result;
  }

  function lorebook(book) {
    requireValid(shared(book) && typeof book.name === 'string' && Array.isArray(book.entries) && book.entries.every(entry =>
      object(entry) && typeof entry.content === 'string' && (entry.keys == null || strings(entry.keys)) &&
      (entry.secondaryKeys == null || strings(entry.secondaryKeys))), '通用世界书');
    return TavernCore.redact(cleanLibrary(book));
  }

  function normalize(data) {
    if (data?.type !== 'doupo-config' || data.version !== 1 || Object.keys(data).some(key => progressFields.test(key))) {
      throw Error('请选择配置备份 JSON，游戏存档请在首页「存档管理」导入');
    }
    requireValid(typeof data.withKeys === 'boolean' && ['auto','night','light'].includes(data.theme), '配置备份');
    const result = {type:'doupo-config', version:1, withKeys:data.withKeys, theme:data.theme,
      settings:settings(data.settings, data.withKeys), preferences:preferences(data.preferences),
      lorebooks:rows(data.lorebooks, '世界书', 4096, lorebook), presets:rows(data.presets, '预设', 4096, preset),
      regexScripts:rows(data.regexScripts, '全局正则', 256, script)};
    requireValid(typeof result.preferences.userName === 'string' && strings(result.preferences.customTags) &&
      typeof result.preferences.pureTextMode === 'boolean', '阅读偏好');
    const books = new Set(result.lorebooks.map(book => book.id));
    if (!result.presets.some(preset => preset.id === result.preferences.activePresetId)) {
      result.preferences.activePresetId = result.presets[0]?.id || '';
    }
    const available = ids => ids.filter(id => books.has(id));
    result.preferences.activeLorebookIds = available(result.preferences.activeLorebookIds || []);
    if (data.card) {
      const card = fields(data.card, {loreCardId:'string', lorebookIds:strings, pausedLorebookIds:strings});
      requireValid(card.loreCardId && !card.loreCardId.startsWith('legacy-'), '卡片标识');
      card.lorebookIds = available(card.lorebookIds || []);
      card.pausedLorebookIds = available(card.pausedLorebookIds || []);
      card.regexScripts = scopedScripts(data.card.regexScripts);
      result.card = card;
    }
    return result;
  }

  function capture(withKeys) {
    const main = tavernState.tavernSettings, selected = tavernState.characterCard;
    const card = selected?.loreCardId && !selected.loreCardId.startsWith('legacy-') ? {
      loreCardId:selected.loreCardId, lorebookIds:selected.lorebookIds, pausedLorebookIds:selected.pausedLorebookIds,
      regexScripts:selected.extensions?.regex_scripts || []
    } : null;
    return normalize({type:'doupo-config', version:1, withKeys, theme:Theme.current(),
      settings:{...GameState.settings, activeSecondaryApi:main.activeSecondaryApi ?? GameState.settings.activeSecondaryApi},
      preferences:{...createDefaultTavernSettings(), ...main}, lorebooks:tavernState.lorebooks.filter(shared),
      presets:tavernState.presets, regexScripts, card});
  }

  function merge(current, incoming) {
    const byId = new Map(current.map(row => [row.id, row]));
    for (const row of incoming) byId.set(row.id, row);
    return [...byId.values()];
  }

  function keepKey(api, local) {
    const match = local && api.url === local.url && api.backend === local.backend && !!api.localRelay === !!local.localRelay;
    const key = match ? local.apiKey || local.key || '' : '';
    return {...api, apiKey:key, key};
  }

  function prepare(data) {
    const local = GameState.settings, changes = {...data.settings};
    const main = {activeSecondaryApi:changes.activeSecondaryApi};
    if (data.legacy) return {changes, main};
    if (!data.withKeys) {
      changes.apis = changes.apis.map(api => keepKey(api, local.apis.find(row => row.id === api.id)));
      if (changes.beautyApi) changes.beautyApi = keepKey(changes.beautyApi, local.beautyApi);
    }
    for (const key of ['beautyApi','sceneDialogue','battle','gameplayPrompt','gameplayExtras']) {
      if (!Object.hasOwn(changes, key)) changes[key] = undefined;
    }
    Object.assign(main, data.preferences);
    Object.assign(changes, {regexScripts:data.regexScripts, pureTextMode:main.pureTextMode, customTags:main.customTags,
      tavernUserName:main.userName, tavernActivePresetId:main.activePresetId, tavernActiveLorebookIds:main.activeLorebookIds});
    const reserved = new Set(tavernState.lorebooks.filter(book => !shared(book)).map(book => book.id));
    if (data.lorebooks.some(book => reserved.has(book.id))) throw Error('与人生专属世界书或归档冲突，未恢复');
    const selected = tavernState.characterCard, binding = data.card;
    const card = binding && binding.loreCardId === selected?.loreCardId ? {...selected,
      lorebookIds:binding.lorebookIds, pausedLorebookIds:binding.pausedLorebookIds,
      extensions:{...selected.extensions, regex_scripts:binding.regexScripts}} : null;
    return {changes, main, card, lorebooks:merge(tavernState.lorebooks, data.lorebooks), presets:merge(tavernState.presets, data.presets)};
  }

  function ready() {
    if (!db || tavernState.isLoading || !tavernState.tavernSettings) throw Error('配置库尚未就绪，请稍后重试');
    if (!GameStore.canWrite()) throw Error('此页面只读，请先接管游戏');
    if (tavernState.isSending || tavernState.isEditingLore || tavernState.isEditingMemory ||
        GameTransactions.isBusy() || SaveManager.isBusy()) throw Error('请在当前操作结束后再试');
  }

  async function restore(data) {
    ready();
    const proposal = prepare(data);
    const tables = [db.tavernSettings];
    if (!data.legacy) tables.push(db.lorebooks, db.presets);
    if (proposal.card) tables.push(db.characterCard);
    let rollback;
    try {
      await GameTransactions.write(tables, async () => {
        if (!data.legacy) {
          await db.lorebooks.bulkPut(data.lorebooks);
          await db.presets.bulkPut(data.presets);
          if (proposal.card) await db.characterCard.put(proposal.card);
        }
        if (!await db.tavernSettings.update('main', proposal.main)) throw Error('本机设置尚未就绪');
        rollback = GameStorage.stageSettings(proposal.changes, data.theme);
      });
    } catch (error) {
      rollback?.();
      throw error;
    }
    GameState.settings = {...GameState.settings, ...proposal.changes};
    Object.assign(tavernState.tavernSettings, proposal.main);
    if (!data.legacy) {
      regexScripts = data.regexScripts;
      tavernState.activeLorebookIds = proposal.main.activeLorebookIds;
      tavernState.lorebooks = proposal.lorebooks;
      tavernState.presets = proposal.presets;
      if (proposal.card) tavernState.characterCard = proposal.card;
      Theme.set(data.theme);
      syncThemeChoice();
    }
    ApiSettings.resetChecks();
  }

  function totals(data) {
    const apiCount = data.settings.apis.length + Number(!!data.settings.beautyApi);
    const counts = [`${apiCount} 个接口`];
    if (!data.legacy) counts.push(`${data.lorebooks.length} 本世界书`, `${data.presets.length} 套预设`, `${data.regexScripts.length} 条全局正则`);
    return counts;
  }

  function confirmRestore(data, action) {
    const keys = data.withKeys ? '包含明文密钥，将替换当前接口和密钥。' : '将替换接口列表，仅保留同一接口、地址、协议和中转方式的本机密钥。';
    const scope = data.legacy ? '其他配置不变。' : '覆盖偏好、全局正则和同 ID 的世界书与预设，保留本机独有的世界书与预设。';
    const skipped = data.card && data.card.loreCardId !== tavernState.characterCard?.loreCardId;
    const card = skipped ? '\n当前角色卡不同，跳过卡片正则和世界书绑定。' : '';
    return confirm(`${action}？\n${totals(data).join(' · ')}\n${keys}\n${scope}${card}\n不改动聊天和游戏进度。`);
  }

  function download(data) {
    const blob = new Blob([JSON.stringify(data)], {type:'application/json'});
    SaveManager.checkBytes(blob.size, '配置文件');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `doupo-config-${Date.now()}${data.withKeys ? '-含密钥' : ''}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  function render(body) {
    body.innerHTML = `<article class="core-hero">
      <div class="core-kicker">仅保存在本地</div><h4>配置备份</h4>
      <p>含正文规则、阅读主题等偏好。聊天和游戏进度请在首页「存档管理」备份。</p>
      <p data-backup-counts></p>
    </article>
    <article class="core-row"><div><h4>本机副本</h4>
      <p>包含接口密钥。仅保留最近一次，清除网站数据后会丢失。</p>
      <small data-backup-time>正在读取本机副本…</small></div>
      <div class="core-actions"><button class="core-primary" data-local-save>备份到本机</button>
      <button data-local-restore disabled>恢复本机备份</button></div>
    </article>
    <article class="core-row"><div><h4>配置文件</h4>
      <p>导出当前配置为 JSON，方便换设备。仅导入可信文件。</p>
      <label class="core-check"><input type="checkbox" data-include-keys>导出时包含密钥（明文）</label></div>
      <div class="core-actions"><button data-config-export>导出配置</button><button data-config-import>导入配置</button>
      <input type="file" id="config-import" accept=".json,application/json" hidden></div>
    </article>
    <article class="core-row" data-legacy hidden><div><h4>旧版接口副本</h4><p>只恢复接口和密钥。</p></div>
      <button data-legacy-restore>恢复旧版接口</button></article>
    <p data-backup-status role="status" aria-live="polite"></p>`;
    const find = selector => body.querySelector(selector);
    const status = find('[data-backup-status]'), time = find('[data-backup-time]');
    const restoreButton = find('[data-local-restore]'), fileInput = find('#config-import');
    const keys = find('[data-include-keys]');
    let hasBackup = false;

    function counts() {
      const counts = totals({settings:GameState.settings,
        lorebooks:tavernState.lorebooks.filter(shared), presets:tavernState.presets, regexScripts});
      find('[data-backup-counts]').replaceChildren(...counts.map(label => {
        const item = document.createElement('span');
        item.textContent = label;
        return item;
      }));
    }
    function localInfo(record) {
      hasBackup = !!record;
      restoreButton.disabled = busy || !hasBackup;
      time.textContent = record ? '上次备份：'+new Date(record.savedAt).toLocaleString('zh-CN') : '尚无本机副本';
    }
    function lock(value) {
      busy = value;
      body.querySelectorAll('button,input').forEach(control => { control.disabled = value; });
      restoreButton.disabled = busy || !hasBackup;
    }
    async function run(action) {
      if (busy) return;
      lock(true);
      status.removeAttribute('data-failed');
      status.textContent = '正在处理…';
      try {
        ready();
        status.textContent = await action() || '已取消，未做更改';
        counts();
      } catch (error) {
        status.setAttribute('data-failed','');
        const reason = error instanceof SyntaxError ? '不是有效的 JSON 文件' :
          error.name === 'QuotaExceededError' ? '本机存储空间不足' :
          error.name === 'Error' ? error.message : '请检查文件或本机存储后重试';
        status.textContent = '操作失败：'+reason;
      } finally { lock(false); }
    }
    async function apply(data, label, done) {
      if (!confirmRestore(data, label)) return;
      await restore(data);
      return done+' · '+totals(data).join(' · ');
    }
    counts();
    try { find('[data-legacy]').hidden = !localStorage.getItem(legacyKey); } catch {}
    if (db) db.tavernSettings.get(backupId).then(localInfo).catch(() => { time.textContent = '读取本机副本失败，请重新打开备份页'; });
    else time.textContent = '配置库尚未就绪，请稍后重新打开';
    find('[data-local-save]').onclick = () => run(async () => {
      if (!confirm('将当前配置和接口密钥备份到此浏览器？已有的本机副本将被替换。')) return;
      const record = {id:backupId, savedAt:Date.now(), data:capture(true)};
      await GameTransactions.write([db.tavernSettings], () => db.tavernSettings.put(record));
      localInfo(record);
      return '已备份到本机';
    });
    restoreButton.onclick = () => run(async () => {
      const record = await db.tavernSettings.get(backupId);
      if (!record) { localInfo(null); throw Error('未找到本机副本'); }
      return apply(normalize(record.data), '恢复本机备份', '已恢复');
    });
    find('[data-legacy-restore]').onclick = () => run(() => {
      const source = TavernCore.parseJSON(localStorage.getItem(legacyKey));
      return apply({legacy:true, withKeys:true, settings:connections(source, true)}, '恢复旧版接口', '已恢复旧版接口');
    });
    find('[data-config-export]').onclick = () => run(() => {
      const withKeys = keys.checked;
      keys.checked = false;
      if (withKeys && !confirm('文件会包含明文接口密钥，请妥善保管，不要分享。确定导出？')) return;
      download(capture(withKeys));
      return withKeys ? '已导出含密钥的配置文件，请妥善保管' : '已导出配置文件，不含接口密钥';
    });
    find('[data-config-import]').onclick = () => fileInput.click();
    fileInput.onchange = () => {
      const file = fileInput.files[0];
      fileInput.value = '';
      if (file) run(async () => {
        SaveManager.checkBytes(file.size, '配置文件');
        const data = normalize(SaveManager.parseBackup(await file.text(), '配置文件'));
        return apply(data, '导入配置', '已导入');
      });
    };
  }

  return {render, isBusy:() => busy};
})();
