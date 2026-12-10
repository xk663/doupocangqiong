(function(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./cultivation-core.js'));
  else root.WutanJourneyCore = factory(root.CultivationCore);
})(typeof globalThis !== 'undefined' ? globalThis : this, function(Cultivation) {
  'use strict';
  const clone = value => JSON.parse(JSON.stringify(value));
  const events = [
    {id:'herb-labels', title:'药箱错签', client:'坊市苏掌柜', hours:8, reward:10,
      intro:'两箱药材的签条被雨水泡花，买家拒收。苏掌柜请你查清货源，在交货时限内给双方一个能核对的答复。',
      slow:'逐包核对药材与进货底账', paid:'请搬货伙计陪同核对', trusted:'凭坊市信用调取封存副账',
      careful:'对照底账重新标签', compromise:'承担重验费用，请双方各退一步', bold:'出示完整凭证，请买家履约',
      evidence:{patient:['药材根茎与进货底账的品种一致。','两箱签条的线绳颜色恰好相反，错误发生在挂签时。'],witness:['搬货伙计确认两箱始终没有开封。','伙计留存的交货条记着各箱正确品种。'],quick:['双方都承认签条被同一场雨泡花。'],trusted:['封存副账列明了两箱药材的来源和品种。','交货副本留有买家认可货品的签字。','封蜡印记与副本编号逐一对应。']},
      results:{verify:'药材与底账逐一吻合；你重挂签条，买家核对后收货。',mediate:'你支付了重验费用，双方同意重新抽样；买家接受暂时交货，账房扣留部分报酬作复验费用。',press:'你出示签字副本与封蜡凭证，买家依原约签收；苏掌柜额外支付追回货款的报酬。'},
      loss:'证据不足或过了交货时间，买家拒绝签收，药箱被暂扣。'},
    {id:'missing-receipt', title:'遗失的收据', client:'临街客栈账房', hours:7, reward:12,
      intro:'一位旅人说已付房钱，账房却找不到收据。你要在换班前找到可核对的记录，避免把无辜的人留下。',
      slow:'查验两班账册与房间记录', paid:'请当班小二回来作证', trusted:'凭办事信用查验钱柜封条',
      careful:'用账册和证人对照补签', compromise:'垫付核验费用，先保留双方申诉', bold:'提交完整账证，当场撤回追款',
      preparationOverrides:{witness:{gold:2}},
      evidence:{patient:['前一班流水记有一笔未写房号的房钱。','该笔款项的时间与旅人入住登记一致。'],witness:['小二只见过旅人递来钱袋，没有亲眼清点或入账。'],quick:['旅人记得交款时铜壶刚刚添过水。'],trusted:['钱柜封存金额比当前账目多出一晚房钱。','旧班底联写明了旅人的姓名与房号。','封条交接时间证明款项在换班前已经收到。']},
      results:{verify:'两班流水与入住时间对上，账房补录房号，给旅人补开了收据。',mediate:'你垫付核验费用，账房允许旅人先行离店，保留申诉与待查账目；旅人不再被扣留。',press:'钱柜金额、底联和交接封条构成完整凭证，账房当场撤回追款，并支付查账报酬。'},
      loss:'账目未核清或错过换班，争执仍未解决，客栈另请人接手。'},
    {id:'cart-dispute', title:'驿道车损', client:'城门车行', hours:6, reward:14,
      intro:'货车轴套裂开，车行与押货人互相推责。双方请你在下一批货出发前辨清旧损与新伤，谈妥修理分担。',
      slow:'查看旧保养记录和车轴磨痕', paid:'请修车师傅现场验伤', trusted:'凭行旅口碑调取车行验收存根',
      careful:'按磨损记录划分修理责任', compromise:'承担验车费用，促成共同修理', bold:'出示完整验收凭证，要求责任方承担',
      preparationOverrides:{patient:{hours:5}},
      evidence:{patient:['旧保养记录曾标注轴套出现细裂。','新鲜断口没有撞击痕迹，属于旧损扩大。'],witness:['修车师傅确认断面锈迹早于本次运货。','现场量尺显示装货没有超过车行标称限重。'],quick:['双方都承认货车出城前没有重新验车。'],trusted:['验收存根记录车行应先更换旧轴套。','押货人的签收条注明更换尚未完成。','限重记录表明押货人并未超载。']},
      results:{verify:'师傅的验伤和限重记录厘清责任，车行承担旧损维修，押货人配合卸货，车辆及时修好。',mediate:'你承担验车费用，双方暂不追究旧损责任、先共同出钱修车；下一批货赶上出发时间，你的报酬相应减少。',press:'验收存根与限重记录证明责任在车行，车行承担维修并补偿误工，委托方加付取证报酬。'},
      loss:'证据不足或耽误发车，双方拒绝你的方案，改由车行自行处理。'}
  ];
  const integer = (value, fallback = 0) => Number.isSafeInteger(value) && value >= 0 ? value : fallback;
  function state(value) {
    if (value == null) return {version:1, revision:0, round:1, reputation:0, completed:0, failed:0, active:null, history:[]};
    if (value.version !== 1) throw Error('乌坦委托存档版本不受支持，请先导出原存档');
    const result = clone(value);
    for (const key of ['revision','round','reputation','completed','failed']) {
      if (!Number.isSafeInteger(result[key]) || result[key] < (key === 'round' ? 1 : 0)) throw Error('乌坦委托记录不完整');
    }
    result.history = Array.isArray(result.history) ? result.history.slice(-30) : [];
    if (result.active) {
      const a = result.active;
      if (!events.some(e => e.id === a.eventId) || !['accepted','prepared','ready','failed'].includes(a.stage) ||
          !Number.isSafeInteger(a.attempt) || a.attempt < 1 || a.id !== orderId(result.round,a.attempt) ||
          !Number.isFinite(a.deadline) || !Number.isFinite(a.startedAt) || !Number.isSafeInteger(a.clues) || a.clues < 0) {
        throw Error('当前乌坦委托记录无效，请恢复此前存档');
      }
    }
    return result;
  }
  function orderId(round, attempt) { return 'wutan-commission-' + round + '-attempt-' + attempt; }
  function currentEvent(s) { return events.find(e => e.id === s.active?.eventId) || events[(s.round - 1) % events.length]; }
  function isLocal(ctx) {
    const exploration = ctx.player?.exploration;
    if (exploration?.pose && exploration.pose.sceneId !== 'wutan') return false;
    if (exploration?.locationId) return exploration.locationId === 'xiao-home' || /^wutan(?:-|$)/.test(exploration.locationId);
    return /乌坦城/.test(String(ctx.worldState?.location || ''));
  }
  function now(ctx) { return Number.isFinite(ctx.gameTime?.totalHours) && ctx.gameTime.totalHours >= 0 ? ctx.gameTime.totalHours : 0; }
  function gold(ctx) { return Number.isFinite(ctx.economy?.gold) && ctx.economy.gold >= 0 ? ctx.economy.gold : 0; }
  function advance(time, hours) {
    time.totalHours = (Number.isFinite(time.totalHours) ? time.totalHours : 0) + hours;
    let minutes = integer(time.minute) + Math.round(hours * 60);
    time.minute = minutes % 60;
    let hour = integer(time.hour, 8) + Math.floor(minutes / 60);
    time.hour = hour % 24;
    let day = Math.max(1, integer(time.day, 1)) + Math.floor(hour / 24);
    time.day = (day - 1) % 30 + 1;
    let month = Math.max(1, integer(time.month, 1)) + Math.floor((day - 1) / 30);
    time.month = (month - 1) % 12 + 1;
    time.year = Math.max(1, integer(time.year, 1)) + Math.floor((month - 1) / 12);
  }
  function preparationOptions(ctx, s = state(ctx.player?.wutanJourney)) {
    const e = currentEvent(s);
    return [
      {id:'patient', label:e.slow, hours:4, gold:0, reputation:0},
      {id:'witness', label:e.paid, hours:2, gold:3, reputation:0},
      {id:'quick', label:'只听双方口述，先去交涉', hours:1, gold:0, reputation:0},
      {id:'trusted', label:e.trusted, hours:1, gold:1, reputation:2}
    ].map(base => {
      const option = {...base,...e.preparationOverrides?.[base.id]}, evidence = e.evidence[option.id];
      const after = now(ctx) + option.hours, deadline = s.active?.deadline ?? now(ctx) + e.hours, paths = [];
      if (evidence.length >= 2 && after + 2 <= deadline) paths.push('核对责任');
      if (evidence.length >= 1 && after + 1 <= deadline && gold(ctx) >= option.gold + 3) paths.push('付费调解');
      if (evidence.length >= 3 && after + 1 <= deadline) paths.push('凭证追责');
      return {...option,evidence,clues:evidence.length,paths,locked:s.reputation < option.reputation,affordable:gold(ctx) >= option.gold};
    });
  }
  function resolutionOptions(ctx, s = state(ctx.player?.wutanJourney)) {
    const e = currentEvent(s), a = s.active;
    return [
      {id:'verify', label:e.careful, hours:2, gold:0, clues:2, reward:e.reward, xp:6, reputation:1},
      {id:'mediate', label:e.compromise, hours:1, gold:3, clues:1, reward:e.reward - 4, xp:3, reputation:1},
      {id:'press', label:e.bold, hours:1, gold:0, clues:3, reward:e.reward + 4, xp:8, reputation:2}
    ].map(option => ({...option, affordable:gold(ctx) >= option.gold,
      success:!!a && a.clues >= option.clues && now(ctx) + option.hours <= a.deadline,
      inTime:!!a && now(ctx) + option.hours <= a.deadline}));
  }
  function view(ctx) {
    const s = state(ctx.player?.wutanJourney), event = currentEvent(s);
    return {state:s, event, local:isLocal(ctx), gold:gold(ctx), now:now(ctx),
      remaining:s.active ? Math.max(0,s.active.deadline - now(ctx)) : event.hours,
      preparation:preparationOptions(ctx,s), resolutions:resolutionOptions(ctx,s)};
  }
  function record(ctx, s, text, outcome) {
    const entry = {id:s.active.id, eventId:s.active.eventId, text, outcome, at:now(ctx)};
    s.history.push(entry); s.history = s.history.slice(-30);
    ctx.player.history = Array.isArray(ctx.player.history) ? ctx.player.history : [];
    ctx.player.history.unshift({time:'第' + ctx.gameTime.year + '年' + ctx.gameTime.month + '月' + ctx.gameTime.day + '日 ' + String(ctx.gameTime.hour).padStart(2,'0') + ':' + String(ctx.gameTime.minute).padStart(2,'0'),
      text, source:'wutan-journey', sourceId:entry.id});
    ctx.player.history = ctx.player.history.slice(0,100);
  }
  function begin(ctx, s, attempt) {
    const e = currentEvent(s);
    advance(ctx.gameTime,1);
    s.active = {id:orderId(s.round,attempt), eventId:e.id, attempt, stage:'accepted', clues:0,
      startedAt:now(ctx), deadline:now(ctx) + e.hours};
    ctx.message = '已接下「' + e.title + '」，登记耗时1小时；须在' + e.hours + '小时内完成交涉。';
  }
  function transition(input, action) {
    if (!input?.player || !input?.economy || !input?.gameTime) throw Error('请先创建角色');
    if (!action || action.source !== 'player' || Object.keys(action).some(k => !['type','revision','id','choice','source'].includes(k))) {
      throw Error('委托只能由玩家在任务面板操作，不能由正文或外部奖励字段结算');
    }
    const ctx = clone(input), s = state(ctx.player.wutanJourney);
    if (action.revision !== s.revision) throw Error('此行动已处理或委托已变化，请重新选择');
    if (!isLocal(ctx)) throw Error('请先进入乌坦城街区，再办理此处委托');
    if (!Number.isFinite(ctx.economy.gold) || ctx.economy.gold < 0) throw Error('金币记录无效，请先核对存档');
    if (!Number.isFinite(ctx.gameTime.totalHours) || ctx.gameTime.totalHours < 0) throw Error('游戏时间记录无效，请先核对存档');
    const a = s.active, event = currentEvent(s);
    if (action.type !== 'accept' && (!a || action.id !== a.id)) throw Error('委托已变化，请重新打开任务面板');
    if (action.type === 'accept') {
      if (a) throw Error('请先处理当前委托');
      begin(ctx,s,1);
    } else if (action.type === 'prepare') {
      if (a.stage !== 'accepted') throw Error('已经调查过本单，不能重复投入');
      const choice = preparationOptions(ctx,s).find(x => x.id === action.choice);
      if (!choice) throw Error('请选择有效调查方案');
      if (choice.locked) throw Error('乌坦声望达到2后才能借阅内部凭证');
      if (!choice.affordable) throw Error('金币不足，选择不花金币的调查方案');
      ctx.economy.gold -= choice.gold; advance(ctx.gameTime,choice.hours);
      a.stage = 'prepared'; a.clues = choice.clues; a.preparation = choice.id; a.evidence = clone(choice.evidence);
      ctx.message = choice.label + '：耗时' + choice.hours + '小时，支出' + choice.gold + '金币，取得' + choice.clues + '份有效线索。';
    } else if (action.type === 'resolve') {
      if (a.stage !== 'prepared') throw Error('请先调查，再选择交涉方案');
      const choice = resolutionOptions(ctx,s).find(x => x.id === action.choice);
      if (!choice) throw Error('请选择有效交涉方案');
      if (!choice.affordable) throw Error('金币不足以承担交涉费用');
      ctx.economy.gold -= choice.gold; advance(ctx.gameTime,choice.hours);
      a.resolution = choice.id;
      if (choice.success) {
        a.stage = 'ready'; a.reward = {gold:choice.reward, xp:choice.xp, reputation:choice.reputation};
        a.result = event.results[choice.id];
        ctx.message = a.result + ' 请核对后领取本单报酬。';
      } else {
        const penalty = Math.min(2,ctx.economy.gold);
        ctx.economy.gold -= penalty; s.reputation = Math.max(0,s.reputation - 1); s.failed++;
        a.stage = 'failed'; a.result = event.loss;
        ctx.message = event.loss + ' 支付善后费' + penalty + '金币，声望减少1（最低为0）；没有奖励。';
        record(ctx,s,'乌坦委托「' + event.title + '」未成：' + ctx.message,'failed');
      }
    } else if (action.type === 'claim') {
      if (a.stage !== 'ready') throw Error('本单尚未成功，或报酬已经领取');
      if (!Cultivation?.awardXP) throw Error('修炼模块尚未加载，报酬未结算');
      // Rewards are reconstructed from the catalog; a save's cached display values cannot mint rewards.
      const reward = resolutionOptions(ctx,s).find(x => x.id === a.resolution);
      if (!reward || a.clues < reward.clues) throw Error('本单的结算记录不完整');
      ctx.player = Cultivation.awardXP(ctx.player,{id:a.id + '-reward', amount:reward.xp, source:'乌坦行旅：' + event.title});
      ctx.economy.gold += reward.reward; s.reputation += reward.reputation; s.completed++;
      ctx.message = '「' + event.title + '」已结清：金币 +' + reward.reward + '，历练 +' + reward.xp + '，乌坦声望 +' + reward.reputation + '。';
      record(ctx,s,ctx.message + ' ' + a.result,'completed');
      s.active = null; s.round++;
    } else if (action.type === 'retry') {
      if (a.stage !== 'failed') throw Error('只有失败委托可以重新登记');
      begin(ctx,s,a.attempt + 1);
    } else if (action.type === 'close') {
      if (a.stage !== 'failed') throw Error('请先完成本单的调查与交涉');
      s.active = null; s.round++;
      ctx.message = '此单已结案，损失保留；可查看下一项委托。';
    } else throw Error('未知委托行动');
    s.revision++; ctx.player.wutanJourney = s;
    return ctx;
  }
  function context(player) {
    const s = state(player?.wutanJourney);
    if (!s.active && !s.history.length) return '';
    return '【乌坦行旅已结算事实】声望' + s.reputation + '；完成' + s.completed + '单。' +
      (s.active ? '当前委托：' + currentEvent(s).title + '，阶段' + ({accepted:'调查前',prepared:'待交涉',ready:'交涉成功，报酬尚未领取',failed:'失败待处理'}[s.active.stage]) + '。' +
        (s.active.evidence?.length ? '已取得的证据：' + s.active.evidence.join('；') + '。' : '') +
        (s.active.result ? '已发生结果：' + s.active.result + '。' : '') : '') +
      '近期：' + s.history.slice(-3).map(x => x.text).join('；') + '。金币、历练、声望与委托结果由任务面板结算；正文只能承接，不得重复奖励、改写结果或代替玩家操作。';
  }
  // Read-only projection: the general task list must never become a second owner of rule state.
  function tasks(player) {
    const s = state(player?.wutanJourney), a = s.active;
    const base = event => ({name:event.title,desc:event.intro,grade:'黄',source:'wutan-journey',targetView:'quests'});
    const completed = [], failed = [], active = [];
    for (const entry of s.history) {
      const event = events.find(e => e.id === entry.eventId);
      if (!event || !['completed','failed'].includes(entry.outcome)) continue;
      const row = {...base(event),id:entry.id,status:entry.outcome,evidence:entry.text,
        progress:entry.outcome === 'completed' ? '报酬已结清' : '本次办理失败，投入与损失已记录',
        reward:entry.outcome === 'completed' ? '已结算，详见结案记录' : '未获报酬'};
      (entry.outcome === 'completed' ? completed : failed).push(row);
    }
    if (a && a.stage !== 'failed') {
      const event = currentEvent(s);
      const objective = {accepted:'选择调查方案，取得可核对的证据',prepared:'根据已得证据与剩余期限选择交涉方案',ready:'核对交涉结果，领取本单报酬'}[a.stage];
      active.push({...base(event),id:a.id,status:'active',objective,
        progress:a.stage === 'accepted' ? '已登记，尚未调查' : a.stage === 'prepared' ? '已取得' + a.clues + '份线索，待交涉' : '交涉成功，报酬尚未领取',
        reward:a.stage === 'ready' ? a.reward.gold + '金币、' + a.reward.xp + '历练、声望+' + a.reward.reputation : '标准' + event.reward + '金币、6历练、1声望；按所选方案结算'});
    }
    return {active,completed,failed,counts:{active:active.length,completed:s.completed,failed:s.failed}};
  }
  return {events,state,view,transition,context,tasks,isLocal,preparationOptions,resolutionOptions};
});
