/* A single witnessed act can be indexed by several fires. Keep its original
 * order for absorption, and use a sorted set only when grouping combinations. */
(function(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.FlameBonds = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function() {
  'use strict';
  const labels = {
    pending:'待核实', study:'理论研究', attempt:'实际尝试', interrupted:'尝试中断', failed:'失败',
    temporary:'临时合招', success:'融合成功', stable:'稳定融合', coexist:'多火共存',
    swallowed:'吞噬炼化', borrowed:'本场借火', learned:'习得焚诀', practice:'修炼焚诀', evolved:'焚诀进化'
  };
  const kinds = ['fusion','relation','lotus','swallow','borrow','fenjue'];
  const isBond = kind => kinds.includes(kind);
  const list = value => Array.isArray(value) ? value : [];
  const valid = n => Number.isInteger(n) && n >= 1 && n <= 23;
  const members = ranks => [...new Set(list(ranks).filter(valid))].sort((a,b)=>a-b);
  const confirmed = source => source === 'confirmed' || source === 'seen';
  const uncertain = /据说|听[说闻]|听到|听人|传[闻说言]|有人说|号称|声称|转述|假[如设使]|如果|倘|若|或许|可能|也许|似乎|有望|将会|将要|打算|计划|准备|想要|试图说|尚未|未曾|曾经|当年|昔日|过去|曾将|曾把|曾[经在与]|此前|从前|回忆|梦[中见境]|幻[境象觉]|并未|没有|不曾|不会|并非|并不|未[能成将进融获]|不可能|否认|谣言|目睹|旁观|见到|看[着见到]|发现|见证|帮助|协助|模仿|原著|记载|预言|推测|猜测|设想|是假|并不是|未遂|不代表|意图|不等于|夸口|谎称|还需|仍需|事实并非|[?？“”「」"]/;
  const cut = (v,n) => typeof v === 'string' ? v.trim().slice(0,n) : '';
  const grade = /[黄玄地天]阶(?:低级|中级|高级|初级|[初中高]等)?/;
  function normalize(value) {
    const rows = [], seen = new Set();
    for (const e of list(value)) {
      const id = cut(e?.id,100), evidence = cut(e?.evidence,500);
      if (!id || seen.has(id) || !evidence || !isBond(e.kind)) continue;
      const order = [...new Set(list(e.order).filter(valid))];
      const source = ['rumor','told','refuted'].includes(e.source) || confirmed(e.source) ? e.source : 'rumor';
      const result = confirmed(source) && Object.hasOwn(labels,e.result) && !uncertain.test(evidence) ? e.result : 'pending';
      const row = {id,kind:e.kind,source,evidence,time:cut(e.time,100),order,result};
      if (e.turn) row.turn = cut(e.turn,180);
      if (result==='borrowed' && e.expired===true) row.expired=true;
      if (result === 'evolved') {
        for (const field of ['before','after']) {
          const g = cut(e[field],12);
          row[field] = g && g.match(grade)?.[0] === g && evidence.includes(g) ? g : '';
        }
      }
      rows.push(row);
      seen.add(id);
    }
    return rows;
  }

  function methodResult(action,names) {
    if (/秘籍|残卷|残页|副本|失败|未能|只差|即将|接近|有待|能否|是否|险些|若|尝试/.test(action)) return {};
    // Match the complete predicate, including its ending. A condition for a
    // promotion or a manual with a grade in its title is not an advancement.
    const compact = action.replace(/[。；;！!]$/,'').replace(/《焚[决诀]》|焚决/g,'焚诀');
    const learned = compact.match(/^(?:已经|已|正式|成功|终于|初步){0,4}(学会|习得|修成|掌握|修炼|运转)了?焚诀$/);
    if (learned) return {result:/修炼|运转/.test(learned[1])?'practice':'learned'};
    if (/^(?:正在|开始|已开始|持续)(?:修炼|运转)焚诀$/.test(compact)) return {result:'practice'};
    const [stem,tail,...rest] = compact.split('焚诀');
    if (tail===undefined || rest.length) return {};
    let context = stem+tail;
    for (const name of names) context = context.replaceAll(name,'#');
    // Only connect a named fire if it belongs to the causal phrase.
    if (names.length) {
      const cause = /(?:在|因)?(?:成功)?(?:炼化|吞噬)了?#(?:的?(?:本体|子火|幼生火种))?(?:[与和、及]#)*(?:之后|后)(?:，|,)?/;
      if (!cause.test(context)) return {};
      context=context.replace(cause,'');
    }
    const verb = context.replace(/^的/,'').replace(/^(?:功法|品阶)/,'')
      .replace(/(?:，|,)(?:具体)?(?:新)?品阶(?:未知|不明|未明|未写明|尚不明确)$/,'');
    if (!/^的?$/.test(stem) && !names.length) return {};
    const match = verb.match(/^(?:(?:从|由)([黄玄地天]阶(?:[初低中高][级等])?))?(?:再次|终于|已经|已|顺利|成功|完成了?|迎来|正式|再度){0,5}(?:进化|晋升|进阶|晋级|提升)(?:成功|完成|了)?(?:(?:至|为|到了?|成为|成|，现为|，达到|，晋入|，升至)([黄玄地天]阶(?:[初低中高][级等])?))?$/);
    if (!match || (!match[2] && !/成功|完成|已|了|终于|顺利|正式|再度|迎来/.test(verb))) return {};
    return {result:'evolved',before:match[1]||'',after:match[2]||''};
  }

  // Every participant must belong to one action. Multiple sentences or an
  // incidental name in a neighbouring clause are retained as unverified text.
  function outcome(kind, action, names) {
    if (kind === 'fenjue') return methodResult(action,names);
    if (!names.length) return {};
    if (kind === 'borrow') {
      return names.length === 1 && /^(?:已)?获准(?:[在于]?(?:本场|本次|此刻|当场|此次|这一场))?(?:临时)?借用/.test(action) &&
        /本场|本次|此刻|当场|此次|这一场/.test(action) && /(?:用于|用来|进行|参与|尝试|用于尝试)(?:融合|战斗|实战|炼药|修炼|控火练习)[。；;]?$/.test(action) &&
        !/归还|用尽|撤回|结束|取消|痕迹|残留|只许|不得/.test(action) ? {result:'borrowed'} : {};
    }
    if (/^的|[#@]|不稳定|没能|不能|否定|无法|尚不|失败的|的想法|的可能|的说法/.test(action)) return {};
    let clause = action.split(/[，,。！？；]/)[0];
    if (!names.every(n => clause.includes(n))) return {};
    for (const n of names) clause = clause.replaceAll(n,'#');
    if (/^(?:开始|正在|继续|一同)?(?:研究|讨论|推演|探讨|查证|试算|思考|商议)/.test(clause)) return {result:'study'};
    if (/能否|是否|怎么|如何|办法|原理|只是|差点|险些|几乎|似[要是]|未|假|意欲|即将|欲|期待|希望|愿|尚需|资料|方法|失败后|成功率|仅凭|痕迹|残留/.test(clause)) return {};
    const simplified = clause.replace(/(?:的)?(?:本体|子火|分火|幼生火种|幼火|本源|火种)|借来的?|借用的|临时借用的/g,'');
    if (!/^(?:已|经|正式|再次|终于|开始|尝试|正在|成功|暂时|短暂|稳定|彻底|同时|强行|决定中断|中断|停止|终止|了|将|把|让|令|以|借用|用|施展|融合|合并|吞噬|炼化|运转|焚[决诀]|使|控制|调动|催动|完成|引导|动用|的|这次|《|》){0,12}#/.test(simplified)) return {};
    if (names.length > 1) {
      const operands = simplified.slice(simplified.indexOf('#'),simplified.lastIndexOf('#')+1);
      if (!/^#(?:(?:与|和|同|及|、|融合|吞噬|成功|相融|了|将|把|一并|共同|再|以|为主|为辅|借用)+#)+$/.test(operands)) return {};
    }
    const lotus = /佛怒火莲/.test(clause);
    if (!/融合|相融|合为|融为|合招|共存|吞噬|佛怒火莲|炼化/.test(clause)) return {};
    if (/失败|失控|反噬/.test(clause)) return {result:'failed'};
    if (/中断|停止|终止|放弃/.test(clause)) return {result:'interrupted'};
    if (/尝试|开始|正在/.test(clause) && !/(?:融合|合招|相融|炼化|吞噬)成功$/.test(clause)) return {result:'attempt'};
    if (/成功(?:吞噬|炼化)|(?:吞噬|炼化).*(?:成功|完成)$/.test(clause)) return {result:'swallowed'};
    if (names.length<2) return {};
    const combined = simplified.replace(/#(?:(?:与|和|同|及|、|一并|共同|借用)+#)+/,'@');
    if (!combined.includes('@') || combined.includes('#')) return {};
    if (/(?:稳定|成功|和平|平稳)共存$|共存成功$/.test(combined)) return {result:'coexist'};
    // Limit both sides of the operand list. For example "将两火交给他人融合成功"
    // and "成功调动两火" cannot use the success of a different predicate.
    const [prefix,suffix] = combined.split('@');
    const resultFirst = /^(?:已|已经|再次|终于|顺利|暂时|短暂|稳定|临时|借用|以|用){0,5}(?:成功|完成)(?:将|把|让|令|用|以)?(?:稳定|短暂|暂时|临时)?(?:融合了?)?$/.test(prefix);
    const resultLast = /^(?:的|已|成功|永久|稳定|临时|短暂|暂时|彻底|持久|一并|共同){0,4}(?:融合|相融|合招)(?:成功|完成|成功了)$/.test(suffix);
    const formed = /^(?:已|成功|永久|短暂|暂时|临时){0,3}(?:稳定融合|融为一体|成功融合|合为一体)(?:了)?$/.test(suffix);
    const joined = resultFirst && (/^(?:的|彻底|稳定|永久|短暂|临时|暂时|持久|完全|一并|共同){0,3}(?:融合|相融|合招)(?:了|为一体|成新火|为新火)?$/.test(suffix) ||
      (!suffix && /融合了?$/.test(prefix)));
    const cast = /^(?:(?:成功|已经|已)(?:完成|凝成|施展|使出|凝聚|结成)了?(?:一朵)?(?:佛怒火莲|临时合招)|(?:凝成|施展)了佛怒火莲)$/.test(suffix);
    if (!joined && !formed && !resultLast && !cast) return {};
    if (/借|一击|暂时|短暂|临时|一瞬|片刻|一招|合招/.test(action) || lotus) return {result:'temporary'};
    return {result:/稳定|永久|持久/.test(clause) ? 'stable' : 'success'};
  }

  function record(u, {story,sentences,catalog,turn,time,playerName,hash}, next, changes, errors) {
    const evidence = cut(u.evidence,500), kind = u.kind;
    const names = catalog.filter(f=>evidence.includes(f.name)).sort((a,b)=>evidence.indexOf(a.name)-evidence.indexOf(b.name));
    const order = names.map(f=>f.rank);
    if (!evidence || !story.includes(evidence) || u.evidence.trim().length > 500 ||
        (kind !== 'fenjue' && !order.length) || (kind === 'fenjue' && !/焚[诀决]/.test(evidence)) ||
        (u.rank != null && !order.includes(Number(u.rank))) ||
        (u.members != null && (!Array.isArray(u.members) || !u.members.every(valid) ||
          members(u.members).join() !== members(order).join()))) {
      errors.push('火种与正文参与者不符');
      return;
    }
    const source = confirmed(u.source) || ['told','refuted'].includes(u.source) ? u.source : 'rumor';
    const id = 'act-'+hash(JSON.stringify([turn,kind === 'fenjue' ? 'method' : 'fires',evidence.replace(/[。；;]$/,'')]));
    if (next.bonds.some(e=>e.id===id)) return;
    const date = cut(u.time,100);
    const row = {id,kind,source,evidence,time:date && story.includes(date) ? date : cut(time,100)||'正文时间未明确',order,result:'pending'};
    if (confirmed(source) && playerName && evidence.startsWith(playerName) && sentences.has(evidence) && !uncertain.test(evidence)) {
      Object.assign(row,outcome(kind,evidence.slice(playerName.length),names.map(f=>f.name)));
    }
    if (turn) row.turn = cut(turn,180);
    if (row.result === 'pending' && confirmed(source)) errors.push('合火或功法结果待核实');
    next.bonds.push(row);
    if (!order.length) changes.push('fenjue');
    for (const rank of order) {
      const r = next.records[rank] ||= {stage:'unknown',holder:'',events:[]};
      // This entry never claims ownership, even if the update requests it.
      r.events = r.events.concat({id,turn:row.turn||'',kind,source,evidence,time:row.time,place:'',nodeId:''});
      if (!changes.includes(rank)) changes.push(rank);
    }
  }

  function method(player = {}, rows = normalize(player.flameChronicle?.bonds)) {
    const inherited = list(player.talents).includes('l2');
    const skills = list(player.skills).filter(s => s && s.learned !== false && !/^(?:火|技|斗技|秘籍|残卷|道具|线索)$/.test(s.type || ''));
    const matches = skills.filter(s => /^《?焚[决诀]》?$/.test(cut(s.name || s,80)));
    const manual = list(player.inventory).some(i => /焚[诀决]/.test(i?.name) && Number(i.qty ?? 1)>0);
    const history = rows.filter(e=>e.kind === 'fenjue').map(e=>({...e,members:members(e.order)}));
    const latest = history.findLast(e=>e.result === 'evolved');
    const practiced = history.some(e=>['practice','evolved'].includes(e.result));
    const learned = matches.length>0 || practiced || history.some(e=>e.result==='learned');
    const grade = latest ? latest.after : matches.length===1 ? cut(matches[0].grade,20) : '';
    return {inherited,manual,learned,practiced,grade,history,latest,skill:matches.length===1 ? matches[0] : null};
  }

  function formOf(evidence) {
    if (/残留|残焰|痕迹|气息|余烬|残火/.test(evidence)) return '残留痕迹';
    if (/子火|分火/.test(evidence)) return '子火';
    if (/幼生|幼火/.test(evidence)) return '幼生火种';
    if (/本体|本源|成熟火/.test(evidence)) return '本体';
    return '形态未明';
  }
  function access(f, r, player, rows, turn) {
    const events = list(r?.events);
    const owned = r?.stage === 'owned' && !!player.name && r.holder === player.name;
    const control = r?.control;
    const loan = rows.findLast(e=>e.result==='borrowed' && e.order.includes(f.rank));
    const granted = !!turn && loan?.turn === turn && !loan.expired && r?.stage !== 'lost' && !owned &&
      loan.evidence.includes(f.name) && !!player.name && loan.evidence.startsWith(player.name);
    const proof = granted ? loan : control || events.findLast(e=>confirmed(e.source) && !isBond(e.kind) && e.evidence.includes(f.name));
    const form = formOf(proof?.evidence || '');
    const scope = /用于|用来|进行|参与|尝试/.test(loan?.evidence) ?
      loan.evidence.match(/(融合|战斗|实战|炼药|修炼|控火练习)[。；;]?$/)?.[1] : '';
    const borrowed = granted && scope==='融合';
    const start = events.findLastIndex(e=>proof?.id && e.id===proof.id);
    let blocked='', stable=false;
    for(const e of events.slice(start+1)){
      if(e.kind!=='control'||!confirmed(e.source)||!player.name||!e.evidence.startsWith(player.name)||
          !e.evidence.includes(f.name)||uncertain.test(e.evidence)) continue;
      const subject = formOf(e.evidence);
      if(subject!=='形态未明' && subject!==form) continue;
      const act=e.evidence.slice(player.name.length).replace(f.name,'#').replace(/#(?:的?(?:本体|本源|子火|分火|幼生火种|成熟火|幼火))?/,'#').replace(/[。；;]$/,'');
      if(/^(?:已|已经|成功)?(?:暂时)?(?:将#封存|封存了?#)$/.test(act)) {blocked='火种已封存';stable=false;}
      if(/^(?:已|已经|不再)?(?:失去对#的控制|无法控制#|不能调动#|归还了?#|失去了?#|的#失控|对#失去控制)$/.test(act)) {blocked='当前无法调动';stable=false;}
      if(/^(?:已|已经|成功)?(?:解除#的封存|解封了?#)$/.test(act) && blocked==='火种已封存') blocked='';
      if(subject===form && subject!=='形态未明' && /^(?:已|已经|能够|可以|已能|能|重新)*(?:稳定控制|稳定掌控|稳定调动)了?#$/.test(act) && blocked!=='火种已封存'){blocked='';stable=true;}
    }
    const validForm = ['本体','子火','幼生火种'].includes(form);
    const held = !!control && confirmed(control.source) && control.kind==='refine' && control.evidence.includes(f.name) &&
      (owned || (stable && ['子火','幼生火种'].includes(form)));
    const usable = validForm && !blocked && (borrowed || held);
    const gift = list(player.skills).some(s=>s?.name===f.name && s.type==='火');
    const flags = [(r?.failed || r?.stage==='failed') && '败', (r?.lost || r?.stage==='lost') && '失'].filter(Boolean);
    return {...f,stage:r?.stage || 'unknown',holder:r?.holder || '',owned,borrowed,granted,scope,loan,proof,form,usable,blocked,stable,held,gift,flags};
  }

  function inspect(player,catalog,turn = '') {
    const {records = {},bonds} = player.flameChronicle || {};
    const rows = normalize(bonds);
    const fires = Object.fromEntries(catalog.map(f=>[f.rank,access(f,records[f.rank],player,rows,turn)]));
    // Old per-fire events have neither an authenticated actor nor a shared
    // turn key. Keep their text, without promoting them to successes.
    const known = new Set(rows.map(e=>e.id));
    const legacy = [];
    for (const f of catalog) for (const e of list(records[f.rank]?.events)) {
      if (!isBond(e.kind) || known.has(e.id) || !e.evidence) continue;
      const order = catalog.filter(item=>e.evidence.includes(item.name)).map(item=>item.rank);
      legacy.push({...e,result:'pending',order:order.includes(f.rank) ? order : [f.rank]});
    }
    const byKey = new Map();
    for (const row of [...legacy,...rows]) {
      if (row.kind === 'fenjue' || row.kind === 'borrow') continue;
      const ranks = members(row.order), key = ranks.join('-');
      if (!key || !ranks.every(rank=>fires[rank])) continue;
      if (!byKey.has(key)) byKey.set(key,{key,members:ranks,events:[]});
      byKey.get(key).events.push(row);
    }
    const groups = [...byKey.values()];
    for (const group of groups) {
      const last = group.events.at(-1);
      group.link = group.members.length>1 && group.events.some(e=>['success','temporary','stable'].includes(e.result));
      const ready = group.members.every(rank=>fires[rank].owned && fires[rank].usable);
      // The current combination requires owned main fires. Preserve other
      // forms in the same history without transferring their success.
      const lastStable = group.events.findLast(e=>e.result==='stable' &&
        !['子火','幼生火种','残留痕迹'].includes(formOf(e.evidence)));
      const stable = !!lastStable && group.members.every(rank=>{
        const events=list(records[rank]?.events);
        const loss=events.findLastIndex(e=>e.kind==='loss' && confirmed(e.source));
        return loss<0 || events.findIndex(e=>e.id===lastStable.id)>loss;
      });
      const succeeded = group.events.some(e=>e.result==='stable' || e.result==='success');
      group.ready = stable && ready;
      group.status = group.ready ? '当前可用' : succeeded ? '历史成功' : group.link ? '临时合招' : labels[last.result];
    }
    return {fires,groups,method:method(player,rows),rows};
  }
  const protocol = '多火事件只报一次，kind 用 fusion（融合）、relation（共存）、lotus（佛怒火莲）、swallow（吞噬）、borrow（玩家获准在本场借用某火本体或子火用于战斗、融合、炼药或修炼，限一种用途）或 fenjue（焚诀/焚决习得、修炼、进化）。用 source=confirmed，evidence 逐字摘录以玩家全名开头、含所有参与异火全名和明确结果的完整正文单句，members 为参与名次数组，rank 可省略。区分研究、尝试、中断、失败、临时合招和稳定融合。吞噬保留主次。焚诀单独报，品阶仅照录明确的进化前后品阶。借用、合招不代表收服、习得或进阶。';
  return {labels,protocol,isBond,members,normalize,record,method,formOf,inspect};
});
