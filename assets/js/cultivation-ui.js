var CultivationUI = (function () {
  'use strict';
  let adapter = null, saving = false, host = null;
  const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));

  function markup(player, economy) {
    const view = CultivationCore.status(player, economy);
    const rules = view.mode === 'rules';
    const {cost, nextGain} = view;
    const preview = !view.realm.supported ? view.realm.reason : nextGain
      ? `修炼一次消耗 ${cost.gold} 金币、${cost.xp} 历练和 ${cost.hours} 个游戏小时，进展 +${nextGain}。满 ${cost.threshold} 后手动突破。`
      : '本段进展已满，切换到规则修炼后即可手动突破。';
    return '<section class="cultivation-panel" aria-label="修炼模式与进展"><header><div><small>修行有据</small><h2>修炼方式</h2></div><strong>' + escape(player.realm || '境界未记录') + '</strong></header>' +
      '<div class="cultivation-modes" role="group" aria-label="选择修炼模式"><button type="button" aria-pressed="' + !rules + '" onclick="CultivationUI.mode(\'free\',' + view.revision + ')">自由叙事</button><button type="button" aria-pressed="' + rules + '" onclick="CultivationUI.mode(\'rules\',' + view.revision + ')">规则修炼</button></div>' +
      '<p>' + (rules ? '境界与进展由修炼按钮结算。模型负责故事、人物反应和有正文依据的伤势变化，不能直接升级。' : '境界沿用正文事实记录。乌坦城委托仍可积累历练，切换模式不会发放资源或重置境界。') + '</p>' +
      '<dl class="cultivation-stats"><div><dt>历练</dt><dd>' + view.xp + '</dd></div><div><dt>金币</dt><dd>' + escape(view.gold) + '</dd></div><div><dt>本段进展</dt><dd>' + view.progress + ' / ' + cost.threshold + '</dd></div></dl>' +
      '<progress max="' + cost.threshold + '" value="' + view.progress + '" aria-label="本段修炼进展">' + view.progress + '%</progress>' +
      (rules && !nextGain ? '' : '<p class="cultivation-cost">' + escape(preview) + '</p>') +
      (typeof FlameLinks!=='undefined'?FlameLinks.practice(player,view):'') +
      '<div class="cultivation-actions"><button type="button" onclick="CultivationUI.train(' + view.revision + ')"' + (!view.canTrain || saving ? ' disabled' : '') + '>修炼两小时</button><button type="button" onclick="CultivationUI.breakthrough(' + view.revision + ')"' + (!view.canBreakthrough || saving ? ' disabled' : '') + '>突破' + (view.realm.next ? '至' + escape(view.realm.next) : '') + '</button></div>' +
      '<p class="cultivation-status" role="status">' + escape(view.reason || '条件齐备，可以开始本次修炼。') + '</p>' +
      '<p class="cultivation-note">当前规则覆盖斗之气一至九段，终点为斗者一星；其他境界保留原状。进展属于当前境界，自由叙事改变境界后，不沿用旧境界的进展。</p></section>';
  }

  function configure(value) { adapter = value; }
  function render(element) {
    if (element) host = element;
    if (!host || !adapter) return;
    const current = adapter.read();
    host.innerHTML = markup(current.player, current.economy);
  }
  async function act(type, mode, expectedRevision) {
    if (!adapter || saving) return false;
    if (adapter.isBusy?.()) { adapter.notify?.('请先结束推演、行走或保存，再修炼。', 'info'); return false; }
    saving = true;
    try {
      const current = adapter.read();
      const revision = CultivationCore.read(current.player).revision;
      if (expectedRevision !== undefined && expectedRevision !== revision) throw Error('修炼记录已变化，请使用刷新后的按钮');
      const fire=type==='train' && typeof FlameLinks!=='undefined'?FlameLinks.selection(host):null;
      const result = CultivationCore.transition({...current,chat:typeof getActiveChat==='function'?getActiveChat():null}, { type, mode, fire, id: crypto.randomUUID(), expectedRevision: expectedRevision ?? revision });
      if (result.changed && await adapter.commit(result, current) === false) throw Error('浏览器未能保存，本次操作已撤回');
      adapter.notify?.(result.message, 'success');
      adapter.onChange?.();
      return true;
    } catch (error) {
      adapter.notify?.('未结算：' + error.message, 'error');
      return false;
    } finally {
      saving = false;
      render();
    }
  }
  return { configure, markup, render, mode: (value, revision) => act('mode', value, revision), train: revision => act('train', undefined, revision), breakthrough: revision => act('breakthrough', undefined, revision), isBusy: () => saving };
})();
