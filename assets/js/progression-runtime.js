/* Connect local progression to the existing atomic autosave and rewind history. */
var ProgressionRuntime = (function () {
  'use strict';
  let saving = false;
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
    saving = true;
    try {
      const player = clone(next.player);
      const {gameTime, economy} = next;
      const time = '第' + gameTime.year + '年' + gameTime.month + '月' + gameTime.day + '日 ' +
        String(gameTime.hour).padStart(2,'0') + ':' + String(gameTime.minute || 0).padStart(2,'0');
      player.history = [{time, text:next.message, source:'cultivation'}].concat(player.history || []).slice(0,100);
      return GameTransactions.local({player, economy, gameTime},
        {snapshot:true, failure:'浏览器未能保存，本次修行已撤回'});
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
    if (typeof CultivationUI === 'undefined') return;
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
    if (typeof WutanJourneyUI === 'undefined') return;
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
  function openSummary() {
    switchGameView('summary', document.querySelector('[data-view="summary"]'));
    switchSummaryTab('basic');
  }
  function openQuests() {
    switchGameView('quests', document.querySelector('[data-view="quests"]'));
  }
  function configure() {
    if (typeof CultivationUI !== 'undefined') CultivationUI.configure({read, commit, isBusy:() => !!blocked(), notify:showToast, onChange:refresh});
  }
  configure();
  return {read, commit, blocked, mount, mountQuests, openSummary, openQuests,
    isBusy:() => saving};
})();
