/* Read-only views of the current save. Selection and navigation live in FlameUI. */
var FlameFusion = (() => {
  'use strict';
  const esc = TavernCore.escapeHtml;
  const number = rank => String(rank).padStart(2,'0');
  const label = f => FlameCore.stages[f.stage] || '待核实';
  const kinds = {fusion:'融合',lotus:'佛怒火莲',relation:'共存',swallow:'吞噬',borrow:'借火',fenjue:'焚诀'};
  const names = (model,ranks) => ranks.map(n=>model.fires[n].name).join(' · ');
  const title = e => /佛怒火莲/.test(e.evidence) ? '佛怒火莲' : kinds[e.kind];
  function read() {
    const player = GameState.player, chat = typeof getActiveChat === 'function' && getActiveChat();
    if (typeof FlameUse!=='undefined') {
      const model = FlameUse.inspect(player,{chat});
      for (const f of Object.values(model.fires)) f.usable=f.allowed.fusion;
      for (const g of model.groups) if (g.ready && !model.ready.includes(g)) g.status='历史成功';
      return model;
    }
    const messages = chat?.messages || [];
    const user = messages.at(-2);
    const turn = messages.at(-1)?.role === 'assistant' && user?.role === 'user' ? chat.id+'|'+(user.id||user.content) : '';
    return FlameBonds.inspect({...player,flameChronicle:FlameCore.state(player.flameChronicle)},HEAVENLY_FLAMES,turn);
  }
  function point(rank) {
    if (rank===1) return [300,300];
    const inner = rank<=9, radius = inner ? 145 : 254;
    const angle = (inner ? (rank-2+.5)/8 : (rank-10)/14)*Math.PI*2 - Math.PI/2;
    return [Math.round(300+radius*Math.cos(angle)),Math.round(300+radius*Math.sin(angle))];
  }
  function path(group) {
    const points = group.members.map(point);
    const [x,y] = [0,1].map(i=>points.reduce((sum,p)=>sum+p[i],0)/points.length);
    if (points.length===2) {
      const [[a,b],[c,d]] = points;
      const scale = Math.hypot(x-300,y-300)<65 ? .36 : .12;
      return `M${a} ${b} Q${x+(b-d)*scale} ${y+(c-a)*scale} ${c} ${d}`;
    }
    // One junction per multi-fire act. A triangle would imply three independent successes.
    const hub = Math.hypot(x-300,y-300)<80 ? [300,212] : [x,y];
    return points.map(p=>`M${p} L${hub}`).join(' ');
  }
  function engravings() {
    const circles = [62,70,91,143,146,194,200,205,251,255,294].map(r=>`<circle cx="300" cy="300" r="${r}"/>`).join('');
    const rays = Array.from({length:24},(_,i)=>`<g transform="rotate(${i*15} 300 300)">
      <path d="M300 9v8 M300 94v6 M300 87Q254 143 300 189Q346 143 300 87Z"/>
      <path d="M300 106L294 150L300 184L306 150Z M300 191l4 8-4 8-4-8Z"/>
    </g>`).join('');
    return `<g class="bond-etch">${circles}${rays}<circle cx="300" cy="300" r="212" stroke-dasharray="1 4" stroke-width="6"/></g>`;
  }
  function chart(model,ui,art,color) {
    const links = model.groups.filter(g=>g.link).map(g=>{
      const isActive = ui.group ? g.key===ui.group : g.members.includes(ui.rank);
      const d = path(g);
      return `<g class="bond-link ${isActive?'lit':''}" data-key="${g.key}" onclick="FlameUI.group('${g.key}')">
        <title>${esc(names(model,g.members))} · ${g.status}</title>
        <path class="bond-hit" d="${d}"/><path class="bond-thread" d="${d}"/><path class="bond-stream" d="${d}"/></g>`;
    }).join('');
    const nodes = Object.values(model.fires).map(f=>{
      const [x,y] = point(f.rank), active = ui.rank===f.rank, picked = ui.picks?.includes(f.rank);
      const flags = f.flags.join(''), state = f.borrowed ? '本场借火' : label(f);
      const info = `第${f.rank}位 ${f.name}，${state}${flags?'，曾'+flags:''}${picked?'，已选入组合':''}`;
      const mark = f.owned ? '◆' : f.borrowed ? '借' : ({heard:'闻',traced:'迹',contact:'触',attempt:'试',failed:'败',lost:'失'})[f.stage];
      const image = `<img src="${art(f)}" alt="" draggable="false" onerror="this.hidden=true">`;
      return `<button type="button" class="bond-node" aria-label="${esc(info)}" title="${esc(info)}"
        style="--tint:${color(f)};left:${x/6}%;top:${y/6}%" data-rank="${f.rank}" data-stage="${f.borrowed?'contact':f.stage}"
        aria-pressed="${active}" onclick="FlameUI.node(${f.rank})">
        <span class="bond-seal">${image}</span><b>${number(f.rank)}</b>
        ${ui.names ? `<strong>${esc(f.name)}</strong><small>${state}</small>` : ''}
        ${mark ? `<i>${mark}</i>` : ''}${picked ? '<em>✓</em>' : ''}
        ${flags && !flags.includes(mark) ? `<u>${flags}</u>` : ''}
      </button>`;
    }).join('');
    return `<section class="bond-sky" aria-label="异火阵盘">
      <div class="bond-dial${ui.names?' as-list':''}" role="group" aria-label="按排名选择异火">
        ${ui.names?'':`<svg viewBox="0 0 600 600" aria-hidden="true">${engravings()}${links}</svg>`}${nodes}
      </div>
      <div class="bond-legend"><span>○ 未知</span><span>闻 / 迹　线索</span><span>触 / 试　接触中</span><span>◆ 已收服</span><span>败 / 失　曾失败或失去</span></div>
    </section>`;
  }
  function history(model,events) {
    return `<ol class="fire-timeline bond-history">${events.slice().reverse().map(e=>`<li>
      <small>${esc(e.time || '日期未明')} · ${title(e)} · ${FlameBonds.labels[e.result]} · ${FlameCore.sources[e.source]}</small>
      ${e.result==='evolved'?`<strong>${e.before||'原品阶未明'} → ${e.after||'新品阶未明'}</strong>`:''}
      ${e.order.length?`<span>${esc(names(model,e.order))}</span>`:''}
      <p>${esc(e.evidence)}</p></li>`).join('')}</ol>`;
  }
  function groups(model,ui,board) {
    const shown = model.groups.filter(g=>board || g.members.includes(ui.rank) || g.key===ui.picks?.join('-'));
    if (!shown.length) return '<p class="fire-empty">还没有相关经历。正文证实此生合火成功后，阵盘会留下连线。</p>';
    shown.sort((a,b)=>Number(b.members.includes(ui.rank))-Number(a.members.includes(ui.rank)));
    return shown.map(g=>{
      const here = g.members.includes(ui.rank);
      const open = board ? g.key===ui.group : here || g.key===ui.picks?.join('-');
      return `<details class="bond-record ${here?'related':''}" data-group="${g.key}" ${open?'open':''}>
        <summary>${esc(names(model,g.members))} <small>${g.status} · ${g.events.length} 条</small></summary>
        ${history(model,g.events)}
        <button class="text-btn" onclick="FlameUI.revisit('${g.key}')">选用这些火种</button>
      </details>`;
    }).join('');
  }
  function board(ui,art,color) {
    const model = read(), f = model.fires[ui.rank];
    const picked = ui.picks.includes(ui.rank);
    return `<div class="bond-board">
      ${chart(model,ui,art,color)}
      <aside class="bond-side">
        <div class="bond-portrait">
          <img src="${art(f)}" alt="">
          <div aria-live="polite"><small>第 ${number(f.rank)} 位　·　${label(f)}</small>
          <h2>${esc(f.name)}</h2><span>${esc(f.borrowed?'本场借火':f.form)}${f.holder?' · '+esc(f.holder):''}</span></div>
        </div>
        <div class="fire-actions">
          <button id="bond-pick" aria-pressed="${picked}" onclick="FlameUI.pick(${f.rank})">${picked?'移出组合':'加入组合'}</button>
          <button onclick="FlameUI.openNode('lore')">查看详情</button>
          <button onclick="FlameUI.openNode('fusion')">进入融合 ↗</button>
        </div>
        <div class="bond-tray" aria-live="polite">${ui.picks.length?'已选 '+ui.picks.length+' 种　'+esc(names(model,ui.picks)):'点选阵中异火，加入两种或更多火种即可研究。'}</div>
        <section class="fire-section"><h3>合火纪事 <small>${model.groups.filter(g=>g.link).length} 组成功</small></h3>
          ${groups(model,ui,true)}
        </section>
        <p class="bond-foot">帝炎居中代表榜首，集齐其余异火也不会自动获得。多火合招共用一个交点，点按连线可查原文。</p>
      </aside>
    </div>`;
  }

  const intents = {
    coexist:['研究共存','只研究各火如何隔离、共存和安全撤回，先查证缺失的条件，不引火。'],
    attempt:['尝试融合','逐一确认此刻能调动的形态和借用许可，先确认护持和退路。条件允许才小幅引火尝试融合，失稳就停。'],
    lotus:['研究佛怒火莲','推演佛怒火莲的分火、控火与凝莲次序，辨明不同火性相冲时如何散去。只研究，不施招。'],
    source:['查证焚诀','查验功法来源、修炼资格及篇章是否完整，也打听其他可行法门，不直接习得。'],
    digest:['尝试吞噬','先以焚诀核实能否逐一吞噬下列火种，辨明主次和本源归属，条件允许才试行。'],
    steady:['稳固火种','核实焚诀运转和火种共存条件，尝试稳固已有控制，察觉异常就停下。'],
    evolve:['尝试进化','核实此前吞噬炼化与功法瓶颈，条件允许才运转焚诀尝试进化，品阶以实际结果为准。']
  };
  function plan(ui) {
    const model = read(), selected = (ui.picks?.length ? ui.picks : [ui.rank]).map(n=>model.fires[n]);
    const player = GameState.player, method = model.method;
    const canTry = selected.length>=2 && selected.every(f=>f.usable);
    const canCultivate = (method.learned || method.inherited) && selected.length>0 && selected.every(f=>f.usable && !f.borrowed);
    const world = typeof WorldState==='undefined' ? {} : WorldState;
    const sample = FlameRefinement.assess(selected[0],player,world);
    const checks = sample.checks.filter(c=>['斗气境界','灵魂境界','已学法门','肉身','经脉','灵魂状态','炼化环境','护法'].includes(c.name));
    const gaps = selected.filter(f=>!f.usable).map(f=>f.name+'的形态或调用权').concat(checks.filter(c=>c.tone==='unknown').map(c=>c.name));
    const cautions = checks.filter(c=>c.tone==='danger').map(c=>c.detail);
    const notes = [];
    if (selected.some(f=>f.blocked)) notes.push('有火种暂时无法调动，先核实控制状态。');
    if (selected.length < 2) notes.push('合火需要两种不同的火种。单火可先查资料。');
    if (selected.some(f=>f.borrowed)) notes.push('借火仅限本场获准的融合，须先核实许可仍然有效。');
    if (selected.some(f=>f.rank===18)) notes.push('风怒龙炎随风卷扩散，需评估卷入另一火后能否及时截断火路。');
    if (selected.some(f=>f.rank===21)) notes.push('阴阳双炎须分辨生机与毁灭两种力量，不能预设阳火会消解另一火的反噬。');
    if (selected.some(f=>f.rank===14)) notes.push('陨落心炎可由体内引发灼伤，需确认控住另一火时仍压得住心火。');
    if (selected.some(f=>f.rank===20)) notes.push('幽冥毒火星火带毒，分火时也要隔毒。另一火的护热效果不能证明可解毒。');
    if (selected.some(f=>f.rank===2)) notes.push('虚无吞炎可能吞夺另一火的能量，需核对子火与本体的差异。');
    if (selected.some(f=>f.rank===11)) notes.push('骨灵冷火寒热并存，分神驾驭另一火时须核实能否持续护持。');
    if (selected.some(f=>f.rank===3)) notes.push('净莲妖火能制造幻境，需先排除另一火只是幻象的可能。');
    if (cautions.length) notes.push('已有负担 · '+cautions.join('、')+'。先评估是否需要休养。');
    notes.push('同时控火会分散心神，火性相冲可能反噬经脉。先核实隔火与中止办法，榜次无法说明相性。');
    return {model,selected,checks,gaps,notes,canTry,canCultivate};
  }
  function status(f) {
    return [f.form,f.borrowed?'本场获准借火':label(f),f.holder && '持有者 '+f.holder,
      f.blocked || (f.usable?'可调动，须复核条件':f.granted?'许可不含融合':f.reason||'调用权待核实'),f.gift && '另有火类技能记录，来源可能为礼包'].filter(Boolean).join(' · ');
  }
  function methodText(m) {
    return [m.inherited && '创角天赋 · 焚决传承（可修炼并探索吞噬进化）',m.skill && '已有功法记录',
      m.manual && '行囊有相关资料',m.practiced?'正文已证实修炼':m.learned?'已习得，修炼经过待查':'尚无习得实证',
      '当前品阶 · '+(m.grade||'未知')].filter(Boolean).join('　');
  }
  const action = id => `<button data-action="${id}" onclick="FlameUI.draft('bond','${id}')">${intents[id][0]} ↗</button>`;
  function panel(ui) {
    const {model,selected,checks,gaps,notes,canTry,canCultivate} = plan(ui);
    const method = model.method, picks = selected.map(f=>f.rank);
    const candidates = Object.values(model.fires).filter(f=>!picks.includes(f.rank));
    const past = model.rows.filter(e=>e.kind==='swallow' || e.kind==='fenjue');
    return `<section class="fire-section bond-lab">
      <h3>异火融合 <small>已选 ${selected.length} 种</small></h3>
      <div class="bond-choose">
        <select id="bond-more" aria-label="选择要加入的异火" onchange="if(this.value)FlameUI.pick(+this.value)">
          <option value="">＋ 选择火种</option>${candidates.map(f=>`<option value="${f.rank}">${number(f.rank)}　${esc(f.name)} · ${label(f)}</option>`).join('')}
        </select>
        <button class="text-btn" onclick="FlameUI.chart()">阵盘选火</button>
      </div>
      ${selected.map(f=>`<div class="bond-member"><div><strong>${esc(f.name)}</strong>
        <button aria-label="移除${esc(f.name)}" onclick="FlameUI.pick(${f.rank})">移除 ×</button></div>
        <small>${esc(status(f))}</small>
        <p>${esc(f.proof?.evidence || '暂无此生掌控依据。')}</p>
        <details><summary>${f.sourceType==='user-supplement'?'项目补充':'原著参考'} · 火性与风险</summary>
        <p>${esc(FlameArchive[f.rank].power)}</p></details></div>`).join('')}
      <details><summary>功法、身体、灵魂与环境</summary>
      <dl class="fire-conditions">${checks.map(c=>`<div><dt>${c.name}</dt><dd>${esc(c.status)} · ${esc(c.detail)}</dd></div>`).join('')}</dl></details>
      <p>${esc(notes.join(''))}</p>
      ${gaps.length?`<p class="fire-note">待核实　${esc(gaps.join('、'))}</p>`:''}
      <div class="fire-actions">${action('coexist')}${canTry?action('attempt'):''}${action('lotus')}<small>仅拟定聊天草稿</small></div>
      ${canTry?'':'<p class="fire-note">两种以上火种的形态和调用权有据可查后，才能拟定实际尝试。</p>'}
      <details class="fire-reference"><summary>原著参考 · 佛怒火莲与合火</summary>
        <p>佛怒火莲有不同配火与规模，需分别研究控火次序、凝形与负担。可参看第 261、270、608、1397 章。九幽金祖火与火山石焰曾由炎烬融合使用（第 1584 章），此生需另行验证。</p>
      </details>
    </section>
    <section class="fire-section"><h3>此生合火经历</h3>${groups(model,ui,false)}</section>
    <section class="fire-section bond-method">
      <h3>焚诀 <small>亦作焚决</small></h3><p>${esc(methodText(method))}</p>
      <p class="fire-note">${method.learned || method.inherited?'已炼化的火种能否共存？运转功法后，经脉与魂力是否足以承受下一步？':'可先查传承与篇章，也可研究其他控火方法。'}收服与吞噬分开记载，进化须有正文实证。</p>
      <div class="fire-actions">${canCultivate?['digest','steady','evolve'].map(action).join(''):action('source')}</div>
      ${past.length?history(model,past):'<p class="fire-empty">尚未记录吞噬或焚诀进展。</p>'}
    </section>`;
  }
  function draft(ui,id) {
    const {model,selected,checks,gaps,notes,canTry,canCultivate} = plan(ui);
    if (!Object.hasOwn(intents,id) || !selected.length || (id==='attempt' && !canTry) ||
        (['digest','steady','evolve'].includes(id) && !canCultivate)) return '';
    const paired = model.groups.find(g=>g.key===selected.map(f=>f.rank).join('-'))?.events.at(-1);
    return ['【异火行动 · '+intents[id][0]+'】',intents[id][1],
      ...selected.map(f=>f.name+'　'+status(f)+(f.proof?'。依据「'+f.proof.evidence+'」':'')),
      paired && '上次记录（'+FlameBonds.labels[paired.result]+'）「'+paired.evidence+'」',
      '焚诀　'+methodText(model.method),...checks.filter(c=>c.tone!=='unknown').map(c=>c.name+'　'+(c.status==='已有记录'?c.detail:c.status)),
      gaps.length && '待核实　'+gaps.join('、'),'风险　'+notes.join(''),
      '只依据此生实际经过，允许中断、失败和代价。不要预设永久合并、吞噬本源、习得斗技或功法进化。'].filter(Boolean).join('\n');
  }
  function bind(editor,ui,id) {
    if (!['attempt','digest','steady','evolve'].includes(id)) return;
    const {selected} = plan(ui);
    editor.flameDraft = {
      use:'fusion', life:GameState.player.lifeId || '', target:id, name:intents[id][0],
      place:ResidenceCore.key(WorldState),
      members:selected.map(f=>({rank:f.rank,proof:f.proof.id}))
    };
  }
  return {read,board,panel,draft,bind};
})();
