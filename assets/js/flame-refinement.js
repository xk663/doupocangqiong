(function(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./flame-core.js'));
  else root.FlameRefinement = factory(root.FlameCore);
})(typeof globalThis !== 'undefined' ? globalThis : this, function(core) {
  'use strict';
  const focus = {
    1:'帝炎关乎万火汇聚。先考证名号与传承，不能当成一簇野外火种。',
    2:'先分清有灵智的本体、子火与借力，再查吞噬之力会不会反噬操火者。',
    3:'幻境会动摇意志，先与同伴核对所见，约定如何唤醒彼此。',
    4:'先查金焰的传承条件与引火资格，仅凭火色不能认定本源。',
    5:'催生药材会耗力。查清施火后的余力，不要把药材长势当作自身恢复。',
    6:'火浪可能冲破护持，先试防护能否隔绝外卷的黑焰，留出退路。',
    7:'先核实这道金焰是否已经与别火相融，分辨单火时的控制条件。',
    8:'辨清红莲是本源还是斗技凝成的莲影，先看收招后是否还留有火种。',
    9:'星力能滋养火焰，需核对封印与星力供给，不能指望受伤后立刻恢复。',
    10:'留意阴风与火势的走向，查明附近是否有能避开风暴的退路。',
    11:'极寒与炽热并存。分别核对御寒、隔热手段和维持护火的魂力。',
    12:'血魂印记可能阻碍掌控，先查传承许可与灵魂所能承受的灼炼。',
    13:'火灵受创可能牵连操火者，先核实彼此联系，别凭龟形判断防护力。',
    14:'成熟火与幼生火种应分开查证。核对心火在体内失控时如何止住内灼。',
    15:'蓝焰曾有入体后暴动的记录，先查功法是否完整、能否持续压制。',
    16:'独用记载有限，火性与护持要求未知。先向见过施火的人求证。',
    17:'多见于合火记录，单独炼化的负担未知。先查分离前的火性。',
    18:'风眼随龙卷迁移，先辨风势与火路，从上次目击处接近可能扑空或遇险。',
    19:'先辨清本源，再分别防范近火灼伤、经脉受损和入体后失控。',
    20:'毒瘴和星火都有剧毒。隔热不能替代防毒，接近前先查隔毒与解毒手段。',
    21:'黑白双炎一生一灭。先查能否分辨并约束阴火，不能指望阳火抵消伤害。',
    22:'全盛时的火性未知。先辨别遗迹中的残焰与完整火种，不能据兽影推算威力。',
    23:'微弱黄焰可能已经流失力量，先核实本源是否完整，勿凭残火判断承受力。'
  };
  const lotusSupplies = {
    血莲丹:'接近火源时护住体表，抵御灼伤。',
    冰灵寒泉:'护住体内经脉，缓解引火入体时的灼热。',
    纳灵:'在体内开辟容纳本源的空间，不能用纳戒代替。'
  };
  const results = {attempt:'开始尝试', interrupted:'尝试中断', failed:'尝试失败', owned:'成功收服', partial:'仅收服', lost:'已失去'};
  const text = value => typeof value === 'string' ? value.trim() : '';
  const list = value => Array.isArray(value) ? value : [];
  const line = (name, status, detail, tone = 'known') => ({name, status, detail, tone});
  const pending = (name, detail) => line(name, '待核实', detail, 'unknown');
  const negative = /未能|未曾|并未|没有|尚未|并非|不曾|不能|无法|拒绝|打算|考虑|计划|可能|或许|若是|假如|据说|传闻|听说|曾经|当年/;

  function outcome(event) {
    const {evidence, result, form, time, source} = event;
    const reason = evidence.match(/(?:原因(?:在于|是|为)|因为|由于|败在|因)([^，。；！？\n]{1,80}?)(?:而|导致|以致|[，。；！？\n]|$)/)?.[1];
    const costs = evidence.split(/[，。；！？\n]/).map(part => part.trim()).filter(part =>
      !negative.test(part) && !/未受|无伤|无需|未消耗|未损|未失|原因|因为|由于|败在/.test(part) &&
      /受伤|负伤|灼伤|烧伤|轻伤|重伤|受创|受损|断裂|中毒|反噬|消耗|耗尽|用去|用掉|损失|脱离|逃走|逃逸|逸散|夺走|剥离|转交/.test(part));
    const label = result === 'partial' ? results[result]+form : results[result];
    return {label, result, evidence, form, time:time || '时间未明', source,
      cause:reason || '待核实', cost:costs.join('，') || '待核实'};
  }

  function attempts(events) {
    const entries = new Map();
    for (const event of events) {
      if (!Object.hasOwn(results, event.result)) continue;
      const key = event.turn ? JSON.stringify([event.turn, event.result, event.form]) : event.id || event;
      const previous = entries.get(key);
      if (!previous) entries.set(key, {...event});
      else if (!previous.evidence.includes(event.evidence)) previous.evidence += '\n'+event.evidence;
    }
    return Array.from(entries.values(), outcome);
  }

  function character(player, flame) {
    const skills = list(player.skills).filter(skill => skill && skill.learned !== false && !/^(火|秘籍|残卷|道具|线索)$/.test(skill.type))
      .map(skill => text(skill.name || skill)).filter(name => name && name !== flame.name);
    const method = core.method(player);
    if (method.learned && !skills.some(name=>/^《?焚[决诀]》?$/.test(name))) skills.push('焚诀');
    const checks = [
      text(player.realm) ? line('斗气境界', player.realm, '留意运气时的负担。') : pending('斗气境界','尚无实力记录。'),
      text(player.soulRealm) ? line('灵魂境界', player.soulRealm, '检查魂力损耗。') : pending('灵魂境界','尚无灵魂境界记录。'),
      skills.length ? line('已学法门', '已有记录', skills.join('、')) : pending('已学法门','未记录已学法门，行囊中的秘籍不计入。')
    ];
    if (flame.rank === 19) {
      const {learned, manual, inherited, grade} = method;
      checks.push(learned ? line('焚诀','已习得','当前品阶 · '+(grade||'待核实')+'。可参考其运转路线引导异火。') :
        inherited ? line('焚诀','焚决传承','身怀焚决，可探索吞噬进化。实际修炼经过待核实。') :
        pending('焚诀', (manual ? '行囊里有相关物品，不等于已习得。' : '没有习得记录。') + '可另查能引导异火的功法。'));
    }
    const parts = text(player.condition).split(/[、，,；;。\n]/).filter(Boolean);
    const soul = /灵魂|魂力|神魂|心神|识海/;
    const channels = /经脉|脉络|筋脉/;
    const status = (name, match, detail) => {
      const value = parts.filter(match).join('、');
      if (!value || /未知|不明|待核实/.test(value)) return pending(name, value || detail);
      const burden = value.replace(/无伤|无恙|完好|痊愈|已恢复|未受损|无损|无异常|没有异常|未受伤|未中毒/g, '');
      const injured = /伤|损|虚弱|虚浮|不稳|疲|衰|亏|中毒|体弱|痛|枯竭|堵塞|断裂|紊乱|异常|反噬/.test(burden);
      return line(name, injured ? '有负担' : '已有记录', value, injured ? 'danger' : 'known');
    };
    checks.push(status('肉身', part => !soul.test(part) && !channels.test(part), '检查伤势和体力。'),
      status('经脉', part => channels.test(part), '确认运气是否通畅，能否承受引火入体。'),
      status('灵魂状态', part => soul.test(part), '先查心神、魂力有无损耗。'));
    return checks;
  }

  function material(player, name, purpose, proof) {
    const related = list(player.inventory).filter(item => text(item?.name).includes(name));
    const items = related.filter(item => text(item.name) === name).map(core.supply).filter(item => item.physical);
    const total = items.reduce((sum,item) => sum + (item.usable ? item.qty : 0), 0);
    const sealed = items.some(item => item.sealed && item.qty > 0);
    const excluded = related.length > items.length ? '另有同名线索或丹方。' : '';
    const detail = purpose + excluded + (sealed ? '封存的材料须先解封。' : '');
    if (total) return line(name, `持有 ×${total}`, detail);
    const alternative = proof.find(part => new RegExp(`(?:已|确认).{1,28}(?:代替|替代)了?${name}|${name}已由.{1,24}替代`).test(part));
    if (alternative) return line(name, '已有替代方案', purpose + '记录：' + alternative);
    if (!Array.isArray(player.inventory) || items.some(item => item.qty === null)) {
      return pending(name, detail + '没有可靠的库存数量。');
    }
    if (sealed) return line(name, '待解封', detail, 'gap');
    return line(name, items.length ? '数量不足' : '未在行囊找到', detail, 'gap');
  }

  function protection(player, rank, scene, place) {
    const statements = scene ? scene.evidence.split(/[，。；！？\n]/) : [];
    const clauses = statements.filter(part => !negative.test(part) && !/未到|未布|未设|未在场|已离开|已损毁|失效|撤去/.test(part));
    const checks = [];
    if (rank === 19) {
      for (const [name, purpose] of Object.entries(lotusSupplies)) checks.push(material(player, name, purpose, clauses));
    } else {
      const method = clauses.find(part => /(?:已|正在).{0,24}(?:护住经脉|护持肉身|隔绝毒瘴|抵御火毒|稳住心神)/.test(part));
      checks.push(method ? line('护持手段','已有记录',method) : pending('护持手段','查明此火需要什么防护，再对照行囊与可替代的法门。'));
    }
    const location = place.join(' · ');
    const local = location && scene && (scene.place || place.some(value => scene.evidence.includes(value)));
    const field = local && clauses.find(part => /(?:已布好|已设下|已备好|已开启|已布下).{0,12}(?:阵|结界)|(?<!不)适合炼化|四周安全/.test(part));
    const guard = local && clauses.find(part => (part.includes('为'+player.name) || part.includes('为你')) &&
      /(?:正在|在场|亲自|已到场|守在).{0,24}护法/.test(part));
    const hazard = local && statements.find(part => /不适合炼化|无法隔火|无处撤离|岩浆暴涨|毒瘴弥漫|敌人逼近/.test(part));
    const alone = local && statements.find(part => /无人护法|没有人护法|无人(?:愿意)?为.{1,16}护法/.test(part));
    checks.push(hazard ? line('炼化环境','有危险',hazard,'danger') : field ? line('炼化环境','已有记录',location+' · '+field) : pending('炼化环境',
      (location ? '当前位置：'+location : '当前位置未记录')+'。查明隔火、外扰和撤离条件。'));
    checks.push(alone ? line('护法','无人护法',alone,'danger') : guard ? line('护法','已有记录',guard) : pending('护法','确认谁在场并愿意相助，约定失控时如何中止。'));
    return checks;
  }

  const intents = {
    verify:['查证火种','先核对线索的来源、形态、所在与现任持有者，不把过去的接触当作仍在手中。'],
    trace:['追查去向','从最后一次失去的经过查起，先查明火种的下落与现任持有者。'],
    review:['回看收服经历'], recap:['复盘上次尝试'],
    retry:['重新筹备','根据上次受阻之处复查伤势、材料和火种去向，重新安排准备，不直接重试。'],
    tend:['调养伤势','先查身体、经脉和灵魂所受的损伤，寻求可行的调养办法。'],
    materials:['搜集材料','核对尚缺的护持材料或可行替代品，只打听现实可及的来源和代价。'],
    guard:['寻求护法','向眼下能接触的人询问能否到场护法，允许拒绝，约定意外时的救援。'],
    site:['寻找炼化环境','先勘察附近能隔火、少外扰且有退路的地方，不预设已经到达。'],
    method:['询问封存方法','只询问如何安全隔离、暂存这道火，先弄清是否能控制它。'],
    seal:['暂时封存','核实现有控制与容器，条件允许才尝试暂时封存，不能把尝试直接算作封存成功。'],
    attempt:['冒险尝试','核实眼前仍是同一道火后，愿承担风险尝试炼化。只处理已接触的形态，允许中断、失败、受伤或失去火种。']
  };

  function actions(model) {
    const ids = [];
    if (model.stage === 'owned') ids.push('review');
    else {
      if (model.stage === 'lost') ids.push('trace');
      else if (model.stage === 'failed' || model.stage === 'attempt') ids.push('recap','retry');
      else if (!model.access) ids.push('verify');
      if (model.checks.some(check => check.status === '有负担')) ids.push('tend');
      if (model.rank !== 1) {
        ids.push('materials','guard','site');
        if (model.access) ids.push(model.controlled ? 'seal' : 'method', 'attempt');
        else if (model.stage === 'contact') ids.push('method');
      }
    }
    return ids.map(id => ({id, label:intents[id][0]}));
  }

  function assess(flame, player, world = {}, record = core.state(player.flameChronicle).records[flame.rank], {knownOnly=false} = {}) {
    const {rank, name} = flame, stage = record?.stage || 'unknown';
    const events = core.eventsFor(flame, record?.events || []).filter(event => event.usable)
      .map(event => ({...event, ...core.eventFact(flame, event, player.name)}));
    const latest = events.at(-1);
    const historical = /曾经|当年|过去|曾持有|昔日/.test(latest?.evidence);
    const lead = latest && (historical || ['rumor','told'].includes(latest.source)) ?
      `${historical ? '历史记载' : core.sources[latest.source]} · ${latest.evidence}` : '';
    const history = attempts(events);
    const contact = events.findLast(event => ['contact','attempt','interrupted','failed','owned','partial'].includes(event.result));
    const place = [text(world.location), text(world.specificSpot)].filter(Boolean);
    const moved = !!contact?.place && !place.some(value => value.includes(contact.place));
    const form = contact?.form || '待核实';
    const heldByOther = record?.holder && record.holder !== player.name;
    const later = contact ? events.slice(events.indexOf(contact)+1) : [];
    const closed = later.some(event => event.kind === 'control' && ['seen','confirmed'].includes(event.source) &&
      event.evidence.startsWith(player.name) && /封存|失去控制|失去对|无法控制|归还|失控/.test(event.evidence));
    const access = rank !== 1 && stage === 'contact' && contact?.result === 'contact' && !!(contact.touched || contact.controlled) &&
      !moved && !closed && !heldByOther && ['本体','成熟火','子火','幼生火种'].includes(form) &&
      !/脱离|逃走|逃逸|消散|已离开|已封存/.test(contact.evidence);
    const controlled = access && !!contact.controlled;
    const supplement = later.findLast(event => ['seen','confirmed'].includes(event.source) &&
      event.evidence.startsWith(player.name+'为炼化'+name) && !/传闻|计划|打算|听说|如果|假如/.test(event.evidence));
    const scene = access && (!supplement?.place || place.some(value => value.includes(supplement.place))) ? supplement || contact : null;
    let checks = [...character(player, flame), ...protection(player, rank, scene, place)];
    if (knownOnly && rank === 19) {
      const facts = [...events.map(event => event.evidence), ...list(player.inventory).map(item => item?.name),
        ...list(player.skills).map(skill => skill?.name || skill)].join('\n');
      const method = core.method(player);
      if (!method.inherited && !method.learned && !method.manual && !/焚[诀决]/.test(facts)) {
        checks = checks.map(c => c.name === '焚诀' ? pending('引火功法','打听能引导异火的功法。') : c);
      }
      const visible = checks.filter(c => !Object.hasOwn(lotusSupplies,c.name) || facts.includes(c.name) || c.status==='已有替代方案');
      if (visible.length < checks.length) visible.push(pending('护持材料','打听如何护住经脉、容纳火种。'));
      checks = visible;
    }
    const remedies = {炼化环境:'先撤离，再寻找能隔绝火势的地方。', 护法:'先联系能及时中止炼化的人。'};
    const warnings = checks.filter(check => check.tone === 'danger').map(check =>
      check.detail+'，'+(remedies[check.name] || '先调养并复查'+check.name+'。'));
    const gaps = checks.filter(check => check.tone === 'gap').map(check => check.name);
    if (gaps.length) warnings.push('还缺'+gaps.join('、')+'，先补足或确认替代办法。');
    const missing = checks.filter(check => check.tone === 'unknown').map(check => check.name);
    if (stage !== 'owned') {
      if (rank === 1) missing.unshift('榜首名号与传承依据');
      else if (!access) missing.unshift(moved ? '异地火种是否仍可接触' : heldByOther ? '现任持有者的许可' : '火种形态与当前接触');
      else if (!controlled) warnings.push('尚未确认能控制火种，先问明如何中止或隔离。');
    }
    const risk = stage === 'owned' ? '已收服' : missing.length ? '暂难判断' : warnings.length ? '风险较高' : '仍须谨慎';
    const model = {rank, name, stage, form, contact, lead, access, controlled, focus:focus[rank], checks, warnings, missing, risk, history,
      holder:record?.holder || '尚未确认', gift:list(player.skills).some(skill => skill?.name === name || skill === name)};
    return {...model, actions:actions(model)};
  }

  function draft(model, id, playerText=false) {
    if (!model.actions.some(action => action.id === id) || !intents[id][1]) return '';
    if(playerText){
      const wish={verify:'打听这道火的来历和如今的去向',trace:'从上次失去火种的地方追查下落',
        retry:'查清上次受阻的原因，再做准备',tend:'检查经脉与魂力，先养好伤',materials:'打听所缺材料的出处和价钱',
        guard:'找人护法，约好失控时如何救援',site:'在附近找一处能隔绝火势、又能及时撤离的地方',
        method:'请教如何安全地封存这道火',seal:'先检查容器，再试着暂时封住火种',attempt:'确认火种和护持都妥当后，冒险尝试炼化'};
      return '【'+model.name+'】我想'+wish[id]+'。';
    }
    const evidence = model.history.at(-1)?.evidence;
    const facts = model.checks.filter(check => check.tone !== 'unknown').map(check =>
      check.name+'：'+(check.status === '已有记录' || check.status === '已有替代方案' || check.tone === 'danger' ? check.detail : check.status));
    return [`【异火行动 · ${model.name}】`, intents[id][1],
      `此生进度：${core.stages[model.stage]}；上次接触形态：${model.form}；持有者：${model.holder}。`,
      model.contact && '接触记录：'+model.contact.evidence,
      model.lead && '待查线索（不作当前归属依据）：'+model.lead,
      evidence && evidence !== model.contact?.evidence && '上次经过：'+evidence,
      facts.length && '核对结果：'+facts.join('；'), model.missing.length && '待核实：'+model.missing.join('、'),
      `风险：${model.risk}。${model.focus}${model.warnings.join('')}`,
      '参考路线并非唯一方案；按正文实际经过判断，不凭筹备获得火种、物品或能力。'].filter(Boolean).join('\n');
  }
  return {assess, draft};
});
