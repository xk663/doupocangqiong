var WutanJourneyUI = (function() {
  'use strict';
  let host = null, saving = false;
  const enabled = () => typeof FeatureRuntime === 'undefined' || FeatureRuntime.enabled('progression');
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function read() { return {player:GameState.player,economy:Economy,gameTime:GameTime,worldState:WorldState}; }
  function blocked() {
    if (!enabled()) return '委托与规则修炼已关闭，可在偏好设置中重新开启';
    if (saving) return '委托正在保存';
    if (typeof GameTabs !== 'undefined' && !GameTabs.canWrite()) return '此页面只读，请先接管游戏';
    if (GameState.phase !== 'game') return '请先进入当前人生';
    if (typeof tavernState !== 'undefined' && (tavernState.isLoading || tavernState.isSending || tavernState.isEditingMemory || tavernState.isEditingLore)) return '请先结束正文推演、记忆或世界书保存';
    if (typeof SaveManager !== 'undefined' && SaveManager.isBusy()) return '请先等待存档操作完成';
    if (typeof WorldMapBridge !== 'undefined' && WorldMapBridge.isBusy()) return '请先结束地图移动或当前操作';
    if (typeof BattleBridge !== 'undefined' && BattleBridge.isBusy()) return '请先完成当前战斗与战报';
    if (typeof CultivationUI !== 'undefined' && CultivationUI.isBusy?.()) return '请先完成修炼操作';
    if ((typeof ResidenceUI !== 'undefined' && ResidenceUI.isBusy()) || (typeof SummaryUI !== 'undefined' && SummaryUI.isBusy()) ||
        (typeof BeautyRoster !== 'undefined' && BeautyRoster.isBusy()) || (typeof PersonnelUI !== 'undefined' && PersonnelUI.isBusy())) return '请先完成当前档案编辑';
    return '';
  }
  function button(label, type, choice, disabled, hint) {
    return '<button type="button" data-wutan-action="' + type + '"' + (choice ? ' data-choice="' + choice + '"' : '') +
      (disabled ? ' disabled' : '') + '><strong>' + escape(label) + '</strong>' + (hint ? '<small>' + escape(hint) + '</small>' : '') + '</button>';
  }
  function render(target) {
    if (!enabled()) return;
    if (target) host = typeof target === 'string' ? document.getElementById(target) : target;
    if (!host || host.isConnected === false) host = document.getElementById('wutan-journey-panel');
    if (!host) return;
    try {
      const v = WutanJourneyCore.view(read()), s = v.state, a = s.active, busy = blocked(), disabled = !!busy || !v.local;
      let body = '';
      if (!a) body = '<p>' + escape(v.event.intro) + '</p><p class="wutan-terms">登记耗时1小时。随后有' + v.event.hours + '小时完成调查与交涉。标准报酬 ' + v.event.reward + '金币、6历练、1声望；不同方案会改变投入和收益。</p>' +
        button('接下这单 · 登记1小时','accept','',disabled,'调查投入与交涉条件会逐步列明，结算由你的选择决定');
      else if (a.stage === 'accepted') body = '<p>' + escape(v.event.intro) + '</p><h4>先调查 · 选择时间或盘缠的投入</h4><div class="wutan-options">' + v.preparation.map(o =>
        button(o.label,'prepare',o.id,disabled || o.locked || !o.affordable,
          o.hours + '小时 · ' + o.gold + '金币 · 线索' + o.clues + '份' + (o.locked ? ' · 声望2解锁' : '') + (!o.affordable ? ' · 金币不足' : '') + '。按当前时限和盘缠，随后可行：' + (o.paths.join('、') || '暂无，期限或盘缠不足'))).join('') + '</div>';
      else if (a.stage === 'prepared') body = '<h4>调查所得</h4><ul class="wutan-evidence">' + (a.evidence || []).map(item=>'<li>' + escape(item) + '</li>').join('') + '</ul><p>已取得' + a.clues + '份有效线索。以下结果按现有证据与时限确定，选择前即可核对。</p><div class="wutan-options">' + v.resolutions.map(o =>
        button(o.label,'resolve',o.id,disabled || !o.affordable,
          o.hours + '小时 · ' + o.gold + '金币；需要线索' + o.clues + '份。' + (o.success ? '成功：' + o.reward + '金币 / ' + o.xp + '历练 / 声望+' + o.reputation : '必定失败：' + (!o.inTime ? '超过交涉期限' : '证据不足')) + (!o.affordable ? '；金币不足' : ''))).join('') + '</div>';
      else if (a.stage === 'ready') body = '<p class="wutan-result">' + escape(a.result) + '</p>' + button('核对并领取报酬','claim','',disabled,
        a.reward.gold + '金币 · ' + a.reward.xp + '历练 · 声望+' + a.reward.reputation + '；本单仅结算一次');
      else body = '<p class="wutan-result failed">' + escape(a.result) + '</p><p>已付出的金币和时间不会退回。没有获得奖励；重新调查仍需支付投入。</p><div class="wutan-options">' +
        button('重新登记这一单','retry','',disabled,'再耗时1小时，重新计算期限') + button('结案，查看下一单','close','',disabled,'保留本次失败与损失') + '</div>';
      const placeHint = !v.local ? '此处委托只在乌坦城街区办理；请先在大世界中进入乌坦城。' : busy;
      host.innerHTML = '<section class="wutan-journey" aria-label="乌坦行旅委托"><header><div><span class="journal-eyebrow">乌坦行旅 · 第' + s.round + '单</span><h3>' + escape(v.event.title) + '</h3><p>' + escape(v.event.client) + '</p></div><dl><div><dt>声望</dt><dd>' + s.reputation + '</dd></div><div><dt>结清</dt><dd>' + s.completed + '</dd></div><div><dt>金币</dt><dd>' + v.gold + '</dd></div></dl></header>' +
        (placeHint ? '<p class="wutan-notice" role="status">' + escape(placeHint) + '</p>' : '') +
        (a && ['accepted','prepared'].includes(a.stage) ? '<p class="wutan-clock">距离交涉期限：' + v.remaining + '小时 · 在其他地方经过的游戏时间也会计入</p>' : '') + body +
        '<p class="wutan-footnote">失败会支付至多2金币善后费、声望降低1（最低为0）。声望2解锁内部凭证；三类委托轮换。历练可用于规则修炼。</p>' +
        (s.history.length ? '<details><summary>最近的委托记录</summary><ol>' + s.history.slice(-3).reverse().map(x => '<li>' + escape(x.text) + '</li>').join('') + '</ol></details>' : '') + '</section>';
      host.querySelectorAll('[data-wutan-action]').forEach(el => {
        el.onclick = () => act({type:el.dataset.wutanAction,choice:el.dataset.choice,revision:s.revision,id:a?.id,source:'player'});
      });
    } catch (error) { host.innerHTML = '<p class="wutan-notice">' + escape(error.message) + '</p>'; }
  }
  function act(action) {
    const reason = blocked();
    if (reason) { showToast(reason,'info'); return false; }
    const previous = {player:GameState.player,economy:Economy,time:GameTime,settings:GameState.settings,
      tavern:typeof tavernState !== 'undefined' ? tavernState.tavernSettings : null,
      snapshots:typeof TimeRewind !== 'undefined' ? TimeRewind.snapshots.slice() : null};
    saving = true;
    let result;
    try {
      const next = WutanJourneyCore.transition(read(),action);
      if (typeof takeSnapshot === 'function' && typeof getActiveChat === 'function') {
        const chat = getActiveChat(); if (chat) takeSnapshot(chat.messages,chat.variables);
      }
      GameState.player = next.player; Economy = next.economy; GameTime = next.gameTime;
      if (!saveToLocalStorage()) throw Error('浏览器未能保存，委托行动已撤回');
      result = next.message;
    } catch (error) {
      GameState.player = previous.player; Economy = previous.economy; GameTime = previous.time;
      GameState.settings = previous.settings;
      if (typeof tavernState !== 'undefined') tavernState.tavernSettings = previous.tavern;
      if (previous.snapshots) TimeRewind.snapshots = previous.snapshots;
      showToast(error.message,'error');
      return false;
    } finally { saving = false; render(); }
    // Display refreshes occur only after the atomic runtime envelope has been saved.
    try {
      if (typeof buildQuestsView === 'function') buildQuestsView();
      if (typeof renderTimeDisplay === 'function') renderTimeDisplay();
      if (typeof updateTavernInfo === 'function') updateTavernInfo();
    } catch (_) {}
    showToast(result,'success');
    return true;
  }
  return {mount:render,render,act,isBusy:() => saving};
})();
