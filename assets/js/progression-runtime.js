/* Connect local progression to the existing atomic autosave and rewind history. */
var ProgressionRuntime = (function () {
  'use strict';
  let saving = false;
  const enabled = () => typeof FeatureRuntime === 'undefined' || FeatureRuntime.enabled('progression');
  const clone = value => TavernCore.clone(value);
  function fingerprint() {
    return JSON.stringify([GameState.phase, GameState.player, Economy, GameTime, WorldState,
      tavernState.activeChatId]);
  }
  function read() {
    return {player:GameState.player, economy:Economy, gameTime:GameTime,
      worldState:WorldState, fingerprint:fingerprint()};
  }
  function blocked() {
    if (!enabled()) return '委托与规则修炼已关闭，可在偏好设置中重新开启';
    if (saving) return '修行记录正在保存';
    if (typeof GameTabs !== 'undefined' && !GameTabs.canWrite()) return '此页面只读，请先接管游戏';
    if (GameState.phase !== 'game') return '请先进入当前人生，再选择修炼方式';
    if (typeof db === 'undefined' || !db || tavernState.isLoading || tavernState.isSending ||
        tavernState.isEditingMemory || tavernState.isEditingLore) return '请先结束推演或档案保存';
    if ((typeof SaveManager !== 'undefined' && SaveManager.isBusy()) ||
        (typeof WorldMapBridge !== 'undefined' && WorldMapBridge.isBusy()) ||
        (typeof BattleBridge !== 'undefined' && BattleBridge.isBusy()) ||
        (typeof WutanJourneyUI !== 'undefined' && WutanJourneyUI.isBusy()) ||
        (typeof SummaryUI !== 'undefined' && SummaryUI.isBusy()) ||
        (typeof ResidenceUI !== 'undefined' && ResidenceUI.isBusy()) ||
        (typeof BeautyRoster !== 'undefined' && BeautyRoster.isBusy()) ||
        (typeof PersonnelUI !== 'undefined' && PersonnelUI.isBusy())) return '请先结束当前行动或编辑';
    return '';
  }
  function commit(next, before) {
    const reason = blocked();
    if (reason) throw Error(reason);
    if (before.fingerprint !== fingerprint()) throw Error('当前进度已变化，请重新选择修炼操作');
    const previous = {player:GameState.player, economy:Economy, gameTime:GameTime,
      settings:clone(GameState.settings), tavernSettings:clone(tavernState.tavernSettings),
      snapshots:TimeRewind.snapshots.slice()};
    saving = true;
    try {
      const chat = typeof getActiveChat === 'function' ? getActiveChat() : null;
      if (chat) takeSnapshot(chat.messages, chat.variables);
      const player = clone(next.player);
      GameState.player = player;
      Economy = next.economy;
      GameTime = next.gameTime;
      const time = '第' + GameTime.year + '年' + GameTime.month + '月' + GameTime.day + '日 ' +
        String(GameTime.hour).padStart(2,'0') + ':' + String(GameTime.minute || 0).padStart(2,'0');
      player.history = [{time,
        text:next.message, source:'cultivation'}].concat(player.history || []).slice(0,100);
      if (!saveToLocalStorage()) throw Error('浏览器未能保存，本次修行已撤回');
      return true;
    } catch (error) {
      GameState.player = previous.player;
      Economy = previous.economy;
      GameTime = previous.gameTime;
      GameState.settings = previous.settings;
      tavernState.tavernSettings = previous.tavernSettings;
      TimeRewind.snapshots = previous.snapshots;
      throw error;
    } finally { saving = false; }
  }
  function refresh() {
    try {
      if (typeof renderTimeDisplay === 'function') renderTimeDisplay();
      if (typeof renderEconomyBar === 'function') renderEconomyBar();
      if (typeof updateTavernInfo === 'function') updateTavernInfo();
      if (typeof SummaryUI !== 'undefined' && document.getElementById('summary-body')) SummaryUI.render();
    } catch (error) { console.warn('修行已保存，界面刷新未完成：' + error.message); }
  }
  function mount(body) {
    if (!enabled() || typeof CultivationUI === 'undefined') return;
    configure();
    const caption = body.querySelector('.sum-caption');
    if (!caption) return;
    const section = document.createElement('div');
    section.className = 'progression-summary';
    const panel = document.createElement('div');
    section.appendChild(panel);
    const link = document.createElement('button');
    link.type = 'button'; link.className = 'sum-link';
    link.textContent = '去任务页办理乌坦委托，获取历练 ↗';
    link.onclick = openQuests; section.appendChild(link);
    caption.insertAdjacentElement('afterend', section);
    CultivationUI.render(panel);
  }
  function mountQuests() {
    if (!enabled() || typeof WutanJourneyUI === 'undefined') return;
    const page = document.querySelector('#game-view-quests .journal-page');
    if (!page) return;
    let host = document.getElementById('wutan-journey-panel');
    if (!host) {
      host = document.createElement('div'); host.id = 'wutan-journey-panel';
      const heading = page.querySelector('header');
      if (heading) heading.insertAdjacentElement('afterend',host); else page.prepend(host);
    }
    WutanJourneyUI.mount(host);
    let link = document.getElementById('wutan-cultivation-link');
    if (!link) {
      link = document.createElement('button'); link.id = 'wutan-cultivation-link';
      link.type = 'button'; link.className = 'journal-button';
      link.textContent = '前往修行概要 · 使用历练 ↗';
      link.onclick = openSummary; host.insertAdjacentElement('afterend',link);
    }
  }
  function mountSettings(body) {
    if (!enabled()) return;
    const column = body.querySelector('.core-settings-grid > section');
    if (!column) return;
    const section = document.createElement('section');
    section.className = 'cultivation-panel';
    const inGame = GameState.phase === 'game';
    section.innerHTML = '<h2>修炼方式</h2><p>自由叙事：境界依据正文记录。规则修炼：历练、进展与境界由本地规则结算，模型负责叙事。</p>' +
      '<p>乌坦委托的代价与奖励始终由任务面板结算。规则修炼当前覆盖斗之气到斗者一星，其他境界保留。</p>' +
      '<p>' + (inGame ? '当前人生：' + (CultivationCore.isRules(GameState.player) ? '规则修炼' : '自由叙事') : '进入人生后，可在修行概要中选择。旧存档默认沿用自由叙事。') + '</p>';
    if (inGame) {
      const button = document.createElement('button'); button.type = 'button';
      button.textContent = '前往修行概要';
      button.onclick = () => { closeSettings(); openSummary(); };
      section.appendChild(button);
    }
    column.appendChild(section);
  }
  function openSummary() {
    if (!enabled()) return;
    switchGameView('summary', document.querySelector('[data-view="summary"]'));
    switchSummaryTab('basic');
  }
  function openQuests() {
    if (!enabled()) return;
    switchGameView('quests', document.querySelector('[data-view="quests"]'));
  }
  function configure() {
    if (typeof CultivationUI !== 'undefined') CultivationUI.configure({read, commit, isBusy:() => !!blocked(), notify:showToast, onChange:refresh});
  }
  configure();
  return {read, commit, blocked, mount, mountQuests, mountSettings, openSummary, openQuests,
    isBusy:() => saving};
})();
