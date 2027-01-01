(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CultivationCore = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const TRAINING = Object.freeze({ gold: 2, xp: 3, hours: 2, progress: 25, threshold: 100 });
  const numerals = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
  const clone = value => JSON.parse(JSON.stringify(value));
  const integer = (value, fallback = 0, max = 1000000000) =>
    Number.isSafeInteger(value) && value >= 0 && value <= max ? value : fallback;
  const text = (value, limit = 160) => typeof value === 'string' ? value.trim().slice(0, limit) : '';

  function realmInfo(realm) {
    const label = text(realm, 80);
    const match = label.match(/^斗之气[\s·・]*([一二三四五六七八九1-9])段$/);
    if (match) {
      const stage = numerals.indexOf(match[1]) > 0 ? numerals.indexOf(match[1]) : Number(match[1]);
      return { supported: true, stage, key: 'douqi-' + stage, label,
        next: stage === 9 ? '斗者·一星' : '斗之气·' + numerals[stage + 1] + '段' };
    }
    const complete = /^斗者[\s·・]*[一1]星$/.test(label);
    return { supported: false, stage: null, key: complete ? 'fighter-1' : 'other:' + label, label,
      reason: complete ? '已到达本版规则修炼终点：斗者一星。' : '当前境界不在本版规则修炼范围，原有境界会保留。' };
  }

  function read(player = {}) {
    const raw = player.cultivation && typeof player.cultivation === 'object' ? player.cultivation : {};
    const realm = realmInfo(player.realm);
    const progressRealm = text(raw.progressRealm, 100) || realm.key;
    const awards = [], ids = new Set();
    for (const row of Array.isArray(raw.awards) ? raw.awards : []) {
      const id = text(row?.id, 160);
      if (!id || ids.has(id)) continue;
      ids.add(id);
      awards.push({ id, amount: integer(row.amount), source: text(row.source) });
    }
    return { version: 1, mode: raw.mode === 'rules' ? 'rules' : 'free',
      xp: integer(raw.xp), progress: progressRealm === realm.key ? typeof raw.progress === 'number' ? integer(raw.progress * 2, 0, TRAINING.threshold * 2) / 2 : 0 : 0,
      progressRealm: realm.key, revision: integer(raw.revision), awards,
      receipts: [...new Set((Array.isArray(raw.receipts) ? raw.receipts : []).map(id => text(id)).filter(Boolean))].slice(-32) };
  }

  const isRules = player => player?.cultivation?.mode === 'rules';

  function setMode(player, mode) {
    if (mode !== 'free' && mode !== 'rules') throw Error('请选择自由叙事或规则修炼');
    const next = clone(player), state = read(player);
    if (state.mode !== mode) state.revision++;
    state.mode = mode;
    next.cultivation = state;
    return next;
  }

  function awardXP(player, reward) {
    const id = text(reward?.id, 160), amount = reward?.amount;
    if (!id || !Number.isSafeInteger(amount) || amount <= 0 || amount > 10000) throw Error('历练奖励记录无效');
    const next = clone(player), state = read(player);
    if (state.awards.some(row => row.id === id)) return next;
    if (state.xp + amount > 1000000000) throw Error('历练点超过可记录范围，未领取奖励');
    state.xp += amount;
    state.revision++;
    state.awards.push({ id, amount, source: text(reward.source) || '行旅委托' });
    next.cultivation = state;
    return next;
  }

  function trainingProgress(player) {
    const bonus = player.talents?.includes('e2') ? 30 : 0;
    const injury = player.bodyId === 'damaged_meridians' || player.pastId === 'meridian_loss' ? 10 : 0;
    const distraction = player.traitIds?.includes('restless_mind') ? 10 : 0;
    return TRAINING.progress * (100 + bonus - injury - distraction) / 100;
  }
  function status(player = {}, economy = {}) {
    const state = read(player), realm = realmInfo(player.realm);
    const gold = typeof economy.gold === 'number' && Number.isFinite(economy.gold) ? economy.gold : 0;
    let reason = '';
    if (state.mode !== 'rules') reason = '自由叙事中，境界按正文记录；切换规则修炼后可消耗资源修炼。';
    else if (!realm.supported) reason = realm.reason;
    else if (state.progress >= TRAINING.threshold) reason = '当前进展已满，可突破到' + realm.next + '。';
    else if (state.xp < TRAINING.xp) reason = '历练不足：完成乌坦城委托并领取回报后再来。';
    else if (gold < TRAINING.gold) reason = '金币不足：本次修炼需要 ' + TRAINING.gold + ' 金币。';
    const cost = {...TRAINING, progress:trainingProgress(player)};
    const nextGain = realm.supported ? Math.min(cost.progress, cost.threshold - state.progress) : 0;
    return { ...state, realm, gold, cost, nextGain, reason,
      canTrain: state.mode === 'rules' && realm.supported && state.progress < TRAINING.threshold && state.xp >= TRAINING.xp && gold >= TRAINING.gold,
      canBreakthrough: state.mode === 'rules' && realm.supported && state.progress === TRAINING.threshold };
  }

  function advanceTime(current) {
    const time = clone(current || {});
    const ranges = { year: [1, 999999], month: [1, 12], day: [1, 30], hour: [0, 23], minute: [0, 59] };
    for (const [key, [min, max]] of Object.entries(ranges)) {
      if (!Number.isSafeInteger(time[key]) || time[key] < min || time[key] > max) throw Error('当前游戏时间无效，修炼未结算');
    }
    if (typeof time.totalHours !== 'number' || !Number.isFinite(time.totalHours) || time.totalHours < 0) throw Error('当前累计时间无效，修炼未结算');
    time.totalHours += TRAINING.hours;
    time.hour += TRAINING.hours;
    if (time.hour >= 24) { time.hour -= 24; time.day++; }
    if (time.day > 30) { time.day = 1; time.month++; }
    if (time.month > 12) { time.month = 1; time.year++; }
    return time;
  }

  function transition(context, action) {
    if (!context?.player || !action) throw Error('缺少当前人物或修炼操作');
    const result = { ...context, player: clone(context.player), economy: clone(context.economy || {}),
      gameTime: clone(context.gameTime || {}), changed: false, message: '' };
    const state = read(context.player);
    if (action.type === 'mode') {
      result.player = setMode(context.player, action.mode);
      result.changed = state.mode !== action.mode || !context.player.cultivation;
      result.message = action.mode === 'rules' ? '已启用规则修炼，现有境界与资源保持不变。' : '已启用自由叙事，修炼记录与历练保留。';
      return result;
    }
    if (!['train', 'breakthrough'].includes(action.type)) throw Error('未知修炼操作');
    const id = text(action.id);
    if (!id) throw Error('修炼操作缺少记录编号');
    if (state.receipts.includes(id)) { result.message = '这次修炼操作已经结算。'; return result; }
    if (!Number.isSafeInteger(action.expectedRevision) || action.expectedRevision !== state.revision) throw Error('修炼记录已变化，请刷新后再操作');
    if (state.mode !== 'rules') throw Error('请先选择规则修炼');
    const view = status(context.player, context.economy);
    if (!view.realm.supported) throw Error(view.realm.reason);
    if (action.type === 'train') {
      if (!view.canTrain) throw Error(view.reason);
      const fire=action.fire;
      let practice='',loanId;
      const api=fire && (typeof module==='object'&&module.exports?require('./flame-use.js'):globalThis.FlameUse);
      if(fire){
        if (fire.life!==(context.player.lifeId||'')) throw Error('当前人生已变化，请重新核对火种');
        const model=api.inspect(context.player,{chat:context.chat});
        practice=api.train(model,fire.rank,fire.goal);
        if(model.fires[fire.rank].granted)loanId=model.fires[fire.rank].loan.id;
      }
      result.gameTime = advanceTime(context.gameTime);
      result.economy.gold -= TRAINING.gold;
      state.xp -= TRAINING.xp;
      state.progress = Math.min(TRAINING.threshold, state.progress + view.cost.progress);
      result.message = '修炼完成：消耗 ' + TRAINING.gold + ' 金币、' + TRAINING.xp + ' 历练和 ' + TRAINING.hours + ' 小时，进展 ' + state.progress + '/' + TRAINING.threshold + '。';
      if(practice){
        result.message=practice+' · '+result.message;
        const t=result.gameTime;
        api.record(result.player,{id,kind:'training',loans:loanId?[loanId]:[],members:[fire.rank],time:t.year+'年'+t.month+'月'+t.day+'日 '+t.hour+':'+String(t.minute).padStart(2,'0'),text:result.message});
      }
    } else {
      if (!view.canBreakthrough) throw Error('修炼进展尚未达到 ' + TRAINING.threshold + '，不能突破');
      result.player.realm = view.realm.next;
      state.progress = 0;
      state.progressRealm = realmInfo(result.player.realm).key;
      result.message = '突破完成：' + context.player.realm + ' → ' + result.player.realm + '。';
    }
    state.revision++;
    state.receipts = state.receipts.concat(id).slice(-32);
    result.player.cultivation = state;
    result.changed = true;
    return result;
  }

  function protectPlayer(before, candidate) {
    const next = clone(candidate);
    for (const key of ['cultivation', 'wutanJourney']) {
      if (Object.hasOwn(before, key)) next[key] = clone(before[key]);
      else delete next[key];
    }
    if (isRules(before)) {
      if (Object.hasOwn(before, 'realm')) next.realm = before.realm;
      else delete next.realm;
    }
    return next;
  }

  function context(player) {
    const state = read(player), realm = realmInfo(player.realm);
    if (state.mode === 'free') return '【修炼模式：自由叙事】境界可按明确正文证据记录。历练 ' + state.xp + ' 点由本地委托结算，正文不能发放历练或切换修炼模式。';
    return '【修炼模式：规则修炼】以下为程序已结算的权威状态：' + JSON.stringify({ realm: player.realm || '未记录', xp: state.xp, progress: state.progress, threshold: TRAINING.threshold, next: realm.next || null }) +
      '。境界、历练、修炼进展只由本地委托、修炼与突破按钮结算；不能在正文、summary_updates、vars 或 upstore 中宣称升级或发放进展。可以叙述修炼感受、人物反应、伤势、灵魂与炼药方面已有明确证据的变化。' +
      (realm.supported ? '当前每次修炼消耗2金币、3历练、2小时，进展增加' + trainingProgress(player) + '；100进展后按钮一次突破一段。' : realm.reason);
  }

  const protocol = '【修炼状态权限】遵守当前修炼模式。自由叙事沿用正文事实记录；规则修炼时 realm、cultivation、wutanJourney 都由本地规则管理，任何模型变量或元数据均不得覆盖。描述行动意图不代表已经扣费、修炼完成或突破；以注入的已结算状态为准。';

  return { TRAINING, trainingProgress, realmInfo, read, isRules, setMode, awardXP, status, transition, protectPlayer, context, protocol };
});
