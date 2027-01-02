/* The atlas owns reading position only. The chronicle and case belong to this life. */
var FlameUI = (() => {
  'use strict';
  const esc = TavernCore.escapeHtml;
  const byId = id => document.getElementById(id);
  const page = () => byId('fire-atlas');
  function read() {
    const player=GameState.player, records=FlameTrail.read(HEAVENLY_FLAMES,player.flameChronicle);
    if(typeof FlameUse!=='undefined'){
      const model=FlameUse.inspect(player,{chat:typeof getActiveChat==='function'?getActiveChat():null});
      for(const f of model.entries){
        const row=records[f.rank];
        if(f.gift||f.items.some(item=>item.name.includes(f.name))||f.available)row.recorded=true;
        row.available=f.available;
      }
    }
    return records;
  }
  const known = () => GameState.player.exploration?.discovered || [];
  const nodes = () => typeof DoupoWorldData === 'undefined' ? [] : DoupoWorldData.nodes;
  const mobile = matchMedia('(max-width: 650px)');
  const initial = () => ({rank:null, tab:'trail', query:'', filter:'all', detailOpen:false, listTop:0});
  let ui = initial(), life, displayed, catalogue;
  const filters = {all:'全部线索', discovered:'已发现', owned:'已收服'};
  const chapters = {lore:'火性', trail:'线索', refine:'炼化', fusion:'融合'};
  const supplement = f => f.sourceType === 'user-supplement';
  const art = f => 'assets/images/flames/flame-' + String(f.rank).padStart(2,'0') + '.webp';
  const color = f => /^#[a-f\d]{6}$/i.test(f.color) ? f.color : '#83cfbd';
  const selected = () => HEAVENLY_FLAMES.find(f => f.rank === ui.rank);
  const rankNames = '一 二 三 四 五 六 七 八 九 十 十一 十二 十三 十四 十五 十六 十七 十八 十九 二十 二十一 二十二 二十三'.split(' ');

  function matches(f, r) {
    if (!r.recorded || !f.name.includes(ui.query.trim())) return false;
    switch (ui.filter) {
      case 'discovered': return r.discovered;
      case 'owned': return r.owned;
      default: return true;
    }
  }
  function rows(list, records) {
    if (!list.length) return '<p class="fire-empty" role="status">没有符合条件的异火。</p><button class="fire-reset" onclick="FlameUI.reset()">清除筛选</button>';
    return list.map(f => {
      const r = records[f.rank], active = f.rank === ui.rank;
      return `<button class="fire-row${active ? ' selected' : ''}" data-rank="${f.rank}" aria-pressed="${active}" onclick="FlameUI.select(${f.rank})">
        <span class="fire-number">${String(f.rank).padStart(2,'0')}</span>
        <span class="fire-thumb" style="--tint:${color(f)}"><img src="${art(f)}" alt="" loading="lazy" decoding="async" onerror="this.hidden=true"></span>
        <span class="fire-entry"><strong>${esc(f.name)}</strong><small data-stage="${r.stage}">${FlameCore.stages[r.stage]}</small></span>
        <span class="fire-chevron" aria-hidden="true">›</span>
      </button>`;
    }).join('');
  }

  // The catalogue remains a distinct reading position even when its filter
  // excludes the fire being inspected on the chart.
  function chart() {
    if (!catalogue) {
      const rank=ui.rank || ui.ranks[0];
      if(!rank)return;
      catalogue = {ui,scroll:page().scrollTop,list:byId('fire-list').scrollTop,
        expanded:[...page().querySelectorAll('details')].map(d=>d.open)};
      ui = {...initial(),rank,picks:ui.picks || (ui.tab==='fusion' && ui.rank ? [ui.rank] : [])};
    }
    ui.detailOpen = false;
    render();
    page().scrollTop = ui.boardTop || 0;
    page().querySelector('.bond-node[aria-pressed="true"]')?.focus({preventScroll:true});
  }
  function resume() {
    const saved = catalogue;
    if (!saved) return;
    ui = saved.ui;
    catalogue = null;
    render();
    page().querySelectorAll('details').forEach((el,i)=>{el.open=!!saved.expanded[i];});
    byId('fire-list').scrollTop=saved.list;
    page().scrollTop=saved.scroll;
    page().querySelector('.bond-enter')?.focus({preventScroll:true});
  }
  function openNode(id) {
    if (!catalogue) return;
    ui.boardTop = page().scrollTop;
    ui.detailOpen = true;
    ui.tab = id;
    render();
    page().scrollTop = 0;
    byId('fire-tab-'+ui.tab)?.scrollIntoView({block:'start'});
    byId('fire-tab-'+ui.tab)?.focus({preventScroll:true});
  }
  function node(rank) {
    if (!catalogue || !read()[rank]?.recorded) return;
    ui.rank = rank;
    ui.group = '';
    render();
    page().querySelector('.bond-node[aria-pressed="true"]').focus({preventScroll:true});
  }
  function mode() {
    ui.names=!ui.names;
    render();
    page().querySelector('.bond-mode').focus({preventScroll:true});
  }
  function updatePicks(picks) {
    ui.picks=FlameBonds.members(picks);
    if (catalogue && !ui.detailOpen) {
      render();
      byId('bond-pick').focus({preventScroll:true});
    } else {
      byId('fire-panel-fusion').innerHTML=FlameFusion.panel(ui);
      byId('bond-more').focus({preventScroll:true});
    }
  }
  function pick(rank) {
    if(!ui.discovered.includes(rank))return;
    const picks = catalogue && !ui.detailOpen ? ui.picks : ui.picks?.length ? ui.picks : [ui.rank];
    if (picks.length===1 && picks[0]===rank && (!catalogue || ui.detailOpen)) {
      return showToast('先加入另一种异火，再移除最后一种','info');
    }
    updatePicks(picks.includes(rank) ? picks.filter(n=>n!==rank) : [...picks,rank]);
  }
  function group(key) {
    if (!catalogue || !FlameFusion.read().groups.some(g=>g.key===key)) return;
    ui.group=key;
    render();
    const summary=page().querySelector('.bond-record[data-group="'+key+'"] summary');
    summary.focus({preventScroll:true});
    summary.scrollIntoView({block:'nearest'});
  }
  function revisit(key) {
    const entry=FlameFusion.read().groups.find(g=>g.key===key);
    if (!entry) return;
    updatePicks(entry.members);
    if (byId('bond-more')) byId('bond-more').scrollIntoView({block:'center'});
  }
  function renderChart(host, records, count) {
    page().classList.add('bond-view');
    page().style.setProperty('--fire',color(selected()));
    if (ui.detailOpen) {
      page().insertAdjacentHTML('beforeend','<section class="fire-detail bond-detail" id="fire-detail" aria-label="阵盘异火详情"></section>');
      detail(records);
      return;
    }
    page().insertAdjacentHTML('beforeend',`<header class="bond-top">
      <h1>异火阵盘</h1><span>已收服 <b>${count('owned')}</b> / 23</span>
      <button class="bond-mode" onclick="FlameUI.mode()">${ui.names?'查看阵盘':'文字列表'}</button>
      <button class="bond-return" onclick="FlameUI.resume()">返回名录</button></header>
      ${FlameFusion.board(ui,art,color)}`);
    const dial=host.querySelector('.bond-dial');
    dial.onkeydown = e=>{
      const delta={ArrowLeft:-1,ArrowUp:-1,ArrowRight:1,ArrowDown:1};
      if (!Object.hasOwn(delta,e.key)) return;
      e.preventDefault();
      const ranks=HEAVENLY_FLAMES.filter(f=>records[f.rank].recorded).map(f=>f.rank);
      node(ranks[(ranks.indexOf(ui.rank)+delta[e.key]+ranks.length)%ranks.length]);
      page().querySelector('.bond-node[aria-pressed="true"]').scrollIntoView({block:'nearest'});
    };
  }

  function refreshActive() {
    if (page() && byId('game-view-flames')?.classList.contains('active')) render();
  }
  function render() {
    const host = byId('game-view-flames');
    if (!host) return;
    const sameLife = life === GameState.player.lifeId;
    if (!sameLife) {
      life = GameState.player.lifeId;
      ui = initial();
      catalogue = null;
    }
    const records = read(), old = sameLife && page();
    const ranks=HEAVENLY_FLAMES.filter(f=>records[f.rank].recorded).map(f=>f.rank);
    if(catalogue&&!ranks.includes(ui.rank)){catalogue=null;ui=initial();}
    ui.picks=ui.picks?.filter(rank=>records[rank]?.discovered||records[rank]?.available);
    ui.ranks=ranks;
    ui.discovered=ranks.filter(rank=>records[rank].discovered||records[rank].available);
    if (ui.group && !FlameFusion.read().groups.some(g=>g.key===ui.group)) ui.group='';
    const scroll = old ? old.scrollTop : 0, listScroll = old ? byId('fire-list')?.scrollTop || 0 : 0;
    const viewing = old && byId('fire-viewer')?.open;
    const count = flag => Object.values(records).filter(r => r[flag]).length;
    const nav=`<nav class="ranking-tabs" aria-label="排行榜分支">
      <button aria-pressed="true" onclick="DoupoPanels.rankings('flames')">异火榜</button>
      <button aria-pressed="false" onclick="DoupoPanels.rankings('beauties')">美人榜</button></nav>`;
    if(!ranks.length){
      const oldCase=GameState.player.flameCase?.seen?.length&&typeof JourneyNotes!=='undefined';
      host.innerHTML=`<div class="journal-page flame-atlas" id="fire-atlas">${nav}
        <div class="journal-empty"><h3>暂无异火线索</h3><button class="journal-button" onclick="FlameUI.ask()">打听异火 ↗</button></div>
        ${oldCase?JourneyNotes.cluePanel():''}</div>`;
      return;
    }
    host.innerHTML = `<div class="journal-page flame-atlas" id="fire-atlas">
      ${nav}
      ${catalogue ? '' : `<header class="journal-heading">
        <h1><svg viewBox="0 0 32 39" aria-hidden="true"><path d="M15 2C19 13 6 13 9 24Q5 22 4 16C-3 32 12 36 16 37C32 33 32 18 24 12Q25 19 21 21C25 10 19 5 15 2Z"/><path d="M16 37C6 30 16 26 16 20C23 28 22 32 16 37Z"/></svg>异火榜</h1>
        <button class="bond-enter" onclick="FlameUI.chart()">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 1v4m0 14v4M1 12h4m14 0h4M12 5l5 7-5 7-5-7z"/></svg>异火阵盘</button>
        <div class="fire-counts"><span class="fire-total"><span>已记录 <b>${ranks.length}</b></span><span>已收服 <b>${count('owned')}</b></span></span></div>
      </header>
      <div class="fire-layout">
        <aside class="fire-index" aria-label="异火名录">
          <div class="fire-tools">
            <label class="fire-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="M15 15L21 21"/></svg>
              <input id="fire-search" type="search" aria-label="搜索异火名称" placeholder="搜索火名" maxlength="60" value="${esc(ui.query)}" oninput="FlameUI.search(this.value)">
            </label>
            <select id="fire-filter" aria-label="查阅范围" onchange="FlameUI.filter(this.value)">${Object.entries(filters).map(([id,name]) =>
              `<option value="${id}" ${ui.filter === id ? 'selected' : ''}>${name}</option>`).join('')}</select>
          </div>
          <div id="fire-list"></div>
        </aside>
        <section id="fire-detail" class="fire-detail" aria-label="异火详情"></section>
      </div>`}
    </div>`;
    if (catalogue) {
      renderChart(host,records,count);
      page().scrollTop = scroll;
      if (viewing) inspect();
      return;
    }
    refresh(records);
    if (old) byId('fire-list').scrollTop = listScroll;
    page().scrollTop = scroll;
    if (viewing) inspect();
  }

  // Refresh only the results while typing so focus, IME composition and selection survive.
  function refresh(records = read()) {
    const list = HEAVENLY_FLAMES.filter(f => matches(f, records[f.rank]));
    if (!list.some(f => f.rank === ui.rank)) {
      ui.picks=null;
      ui.rank = list[0]?.rank ?? null;
      ui.detailOpen = false;
    }
    byId('fire-list').innerHTML = rows(list, records);
    detail(records);
    if (!mobile.matches) {
      const index = byId('fire-list'), active = index.querySelector('.selected');
      if (active) index.scrollTop += active.getBoundingClientRect().top - index.getBoundingClientRect().top
        - (index.clientHeight - active.offsetHeight) / 2;
    }
  }
  function search(value) {
    ui.query = String(value).slice(0,60);
    if (byId('fire-search').value !== ui.query) byId('fire-search').value = ui.query;
    setFilter(ui.filter);
  }
  function setFilter(value) {
    ui.filter = Object.hasOwn(filters, value) ? value : 'all';
    byId('fire-filter').value = ui.filter;
    ui.detailOpen = false;
    ui.listTop = page().scrollTop = byId('fire-list').scrollTop = 0;
    refresh();
  }
  function reset() {
    ui.rank = null;
    ui.filter = 'all';
    search('');
    byId('fire-search').focus({preventScroll:true});
  }
  function select(rank) {
    const row = byId('fire-list').querySelector(`[data-rank="${Number(rank)}"]`);
    if (!row) return;
    if (mobile.matches && !ui.detailOpen) ui.listTop = page().scrollTop;
    if (ui.rank !== Number(rank)){ui.picks=null;ui.tab='trail';}
    ui.rank = Number(rank);
    ui.detailOpen = true;
    for (const el of byId('fire-list').querySelectorAll('.fire-row')) {
      el.classList.toggle('selected', el === row);
      el.setAttribute('aria-pressed', String(el === row));
    }
    detail(read());
    page().scrollTop = 0;
    if (mobile.matches) byId('fire-name').focus({preventScroll:true});
  }
  function back() {
    if (catalogue) return chart();
    ui.detailOpen = false;
    page().classList.remove('fire-detail-open');
    page().scrollTop = ui.listTop;
    byId('fire-list').querySelector('.selected')?.focus({preventScroll:true});
  }

  function showcase(f, r) {
    const effect = ({1:'spectrum', 2:'void', 3:'lotus', 11:'frost', 19:'jade'})[f.rank] || 'ember';
    return `<div class="fire-showcase" data-effect="${effect}">
      <div class="fire-plate">
        <img class="fire-art" src="${art(f)}" alt="${esc(f.name)} · 异火意象图" decoding="async" onload="this.parentElement.classList.add('art-ready')" onerror="this.hidden=true;this.parentElement.classList.add('art-missing')">
        <span class="fire-emblem" aria-hidden="true"><i></i><i></i><i></i></span>
        <flame-light rank="${f.rank}" effect="${effect}" tint="${color(f)}" aria-hidden="true"></flame-light>
      </div>
      <div class="fire-showcase-copy">
        <span class="fire-rank">第${rankNames[f.rank-1]}位</span>
        <h2 id="fire-name" tabindex="-1">${esc(f.name)}</h2>
        <span class="fire-stage" data-stage="${r.stage}">${FlameCore.stages[r.stage]}</span>
        <button class="fire-inspect" aria-haspopup="dialog" onclick="FlameUI.inspect()">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9V3H9M15 3H21V9M21 15V21H15M9 21H3V15"/></svg>鉴赏原画
        </button>
      </div>
    </div>
    <dialog id="fire-viewer" aria-label="${esc(f.name)}原画鉴赏">
      <header><span>第${rankNames[f.rank-1]}位　${esc(f.name)}</span><button autofocus aria-label="关闭鉴赏" onclick="this.closest('dialog').close()">关闭 <span aria-hidden="true">×</span></button></header>
      <img alt="${esc(f.name)}完整原画" onerror="this.hidden=true;this.nextElementSibling.hidden=false"><p hidden>原画暂时无法载入。</p>
    </dialog>`;
  }

  function inspect() {
    const f = selected(), viewer = byId('fire-viewer');
    if (!f || !viewer || viewer.open) return;
    const entry = page().querySelector('.fire-inspect');
    const scroll = page().scrollTop;
    viewer.querySelector('img').src = art(f);
    viewer.onclose = () => {
      if (!entry.isConnected || viewer.open) return;
      page().scrollTop = scroll;
      entry.focus({preventScroll:true});
    };
    viewer.showModal();
  }
  function detail(records) {
    const f = selected(), host = byId('fire-detail');
    page().classList.toggle('fire-detail-open', ui.detailOpen);
    if (!f) {
      page().style.removeProperty('--fire');
      host.replaceChildren();
      return;
    }
    const r = displayed = records[f.rank];
    page().style.setProperty('--fire', color(f));
    const panels={trail:trail(f,r)};
    if(r.discovered||r.available){
      panels.lore=lore(f);
      panels.refine=refine(f,r);
      panels.fusion=FlameFusion.panel(ui);
    }
    if(!Object.hasOwn(panels,ui.tab))ui.tab='trail';
    host.innerHTML = `<button class="fire-back" onclick="FlameUI.back()">‹　${catalogue ? '返回阵盘' : '返回名录'}</button>
      ${showcase(f,r)}
      <div class="fire-tabs" role="tablist" aria-label="异火卷页">
        ${Object.keys(panels).map(id=>[id,chapters[id]]).map(([id,name]) => `<button role="tab" id="fire-tab-${id}" data-tab="${id}" aria-controls="fire-panel-${id}" aria-selected="${id === ui.tab}" tabindex="${id === ui.tab ? 0 : -1}" onclick="FlameUI.tab('${id}')">${name}</button>`).join('')}
      </div>
      ${Object.entries(panels).map(([id,html]) => `<article class="fire-panel" role="tabpanel" id="fire-panel-${id}" tabindex="0" aria-labelledby="fire-tab-${id}" ${id === ui.tab ? '' : 'hidden'}>${html}</article>`).join('')}`;
    // A restored life can be opened before the map's node catalogue has loaded.
    if (typeof DoupoWorldData === 'undefined' && typeof FeatureModules !== 'undefined' &&
        r.events.some(e => e.usable && e.nodeId && known().includes(e.nodeId))) {
      FeatureModules.ensureShared('birthplaces').then(() => {
        if (displayed !== r || !host.isConnected) return;
        const latest = read()[f.rank];
        for (const el of host.querySelectorAll('[data-fire-location]')) {
          const index = Number(el.dataset.fireLocation), e = latest.events[index];
          if (e && e.evidence === r.events[index].evidence) el.innerHTML = mapLink(e);
        }
      }).catch(() => showToast('地点资料暂时无法载入','info'));
    }
    host.querySelector('.fire-tabs').onkeydown = event => {
      const ids = Object.keys(panels), i = ids.indexOf(ui.tab);
      const next = {Home:0, End:ids.length-1, ArrowLeft:(i+ids.length-1)%ids.length, ArrowRight:(i+1)%ids.length};
      if (!Object.hasOwn(next,event.key)) return;
      event.preventDefault();
      tab(ids[next[event.key]]);
    };
  }
  function tab(id, reveal = false) {
    if (!Object.hasOwn(chapters,id) || !selected() || !byId('fire-tab-'+id)) return;
    ui.tab = id;
    for (const button of byId('fire-detail').querySelectorAll('[role=tab]')) {
      const active = button.dataset.tab === id;
      button.setAttribute('aria-selected', String(active));
      button.tabIndex = active ? 0 : -1;
      byId(button.getAttribute('aria-controls')).hidden = !active;
    }
    const current = byId('fire-tab-' + id);
    current.focus({preventScroll:true});
    if (reveal) current.scrollIntoView({block:'start'});
  }

  function lore(f) {
    const a=FlameArchive[f.rank];
    return `<section class="fire-section"><dl class="fire-profile">
      <div><dt>辨识</dt><dd>${esc(a.sign)}</dd></div>
      <div><dt>火性</dt><dd>${esc(a.power)}</dd></div></dl></section>`;
  }

  function mapLink(e) {
    const node = FlameTrail.nodeFor(e,nodes(),known());
    if (!node) return '';
    return `<button class="fire-map-link" data-node="${esc(node.id)}" onclick="FlameUI.map(this.dataset.node)">查看已知地点 · ${esc(node.name)} ↗</button>`;
  }
  function timeline(events, empty, mode = '') {
    if (!events.length) return `<p class="fire-empty">${empty}</p>`;
    return `<ol class="fire-timeline">${events.slice().reverse().map((e,i) => {
      const source = FlameCore.sources[e.source];
      return `<li data-source="${e.source}" class="${e.refuted ? 'fire-refuted' : ''}">
        <small>${mode === 'latest' && i === 0 ? '最新动态 · ' : ''}${esc(e.time || '时间未明')} · <b>${source}</b>${e.refuted && e.source !== 'refuted' ? ' · 已被推翻' : ''}${e.expired?' · 已过期':''}${e.place ? ' · ' + esc(e.place) : ''}</small>
        <p>${esc(e.evidence)}</p>
        <span data-fire-location="${e.index}">${mapLink(e)}</span>
        ${mode && e.usable ? `<button class="fire-investigate" onclick="FlameUI.draft('investigate',${e.index})">追查出处 ↗</button>` : ''}
      </li>`;
    }).join('')}</ol>`;
  }
  function actions(...items) {
    return `<div class="fire-actions">${items.map(([id,title]) =>
      `<button onclick="FlameUI.draft('${id}')">${title} ↗</button>`).join('')}
      </div>`;
  }
  function locate(rank) {
    if (!read()[rank]?.recorded) return;
    catalogue=null;
    ui={...initial(),rank,tab:'trail',detailOpen:true};
    render();
    tab('trail',true);
  }
  function trail(f,r) {
    return `<section class="fire-section">
      ${r.holder?'<p>持有者 · '+esc(r.holder)+'</p>':''}
      ${typeof FlameLinks==='undefined'?'':FlameLinks.trail(f.rank)}
      ${r.events.length?timeline(r.events.slice(-1),'','latest'):''}
      ${r.events.length>1?`<details class="fire-history"><summary>更早的记录 · ${r.events.length-1} 条</summary>${timeline(r.events.slice(0,-1),'','history')}</details>`:''}
      ${actions(['ask','打听消息'])}
    </section>${f.rank===19 && typeof JourneyNotes!=='undefined'?JourneyNotes.cluePanel():''}`;
  }
  function assessment(flame, record) {
    const world = typeof WorldState === 'undefined' ? {} : WorldState;
    return FlameRefinement.assess(flame, GameState.player, world, record, {knownOnly:true});
  }
  function refine(flame, record) {
    const model = assessment(flame, record);
    const {contact, history, warnings, missing, stage} = model;
    const owned = stage === 'owned';
    return `<section class="fire-section fire-refine">
      <h3>${owned ? '收服记录' : '炼化风险'}<small>${esc(model.risk)}</small></h3>
      <div class="fire-facts"><span>最近接触　<b>${esc(model.form)}</b></span><span>当前归属　<b>${esc(model.holder)}</b></span></div>
      ${contact ? `<p class="fire-note">${esc(contact.time || '时间未明')} · ${FlameCore.sources[contact.source]}　${esc(contact.evidence)}</p>` :
        ''}
      ${model.lead ? `<p class="fire-note">${esc(model.lead)}</p>` : ''}
      ${owned ? '' : `<div class="fire-risk"><strong>火性</strong>　${esc(model.focus)}
        ${warnings.length ? `<ul>${warnings.map(value => `<li>${esc(value)}</li>`).join('')}</ul>` : ''}
        ${missing.length ? `<div>待核实：${esc(missing.join('、'))}</div>` : ''}</div>`}
      <div class="fire-actions">${model.actions.filter(a=>history.length||!['review','recap'].includes(a.id)).map(({id,label}) => id === 'review' || id === 'recap' ?
        `<button onclick="document.getElementById('fire-attempts').focus()">${label} ↓</button>` :
        `<button onclick="FlameUI.draft('refine','${id}')">${label} ↗</button>`).join('')}
        </div>
    </section>
    <section class="fire-section"><h3>筹备清单</h3>
      <dl class="fire-checks">${model.checks.map(check => `<div data-tone="${check.tone}"><dt>${esc(check.name)}</dt>
        <dd><b>${esc(check.status)}</b><span>${esc(check.detail)}</span></dd></div>`).join('')}</dl>
    </section>
    ${history.length ? `<section class="fire-section" id="fire-attempts" tabindex="-1"><h3>历次尝试 <small>${history.length} 条</small></h3>
      <ol class="fire-timeline">${history.slice().reverse().map(row => `<li>
        <strong>${esc(row.label)}</strong>　<small>${esc(row.time)} · ${esc(row.form)} · ${FlameCore.sources[row.source]}</small>
        <p>${esc(row.evidence)}</p>
        ${['failed','interrupted','lost'].includes(row.result) ? `<div>原因　${esc(row.cause)}</div>` : ''}
        <div>代价与后果　${esc(row.cost)}</div></li>`).join('')}</ol></section>` : ''}`;


  }
  const tasks = {
    verifyCase:'我想查证沙井青光抄本的出处，询问当夜风向与热痕是否有独立记录。',
  };
  function ask(){
    if(byId('tavern-input')?.value)return showToast('聊天中已有草稿，请先整理','info');
    switchGameView('tavern',byId('sidebar-tavern'));
    const editor=byId('tavern-input');
    if(!editor||editor.value)return;
    editor.value='我想向过往商旅打听，最近可有人听说过异火的消息？';
    editor.focus();
  }
  function draft(kind, index) {
    const f = selected(), input = byId('tavern-input');
    const inquiry = kind === 'ask' || kind === 'investigate';
    if(kind==='verifyCase'&&!f&&GameState.player.flameCase?.answer===2){
      if(input&&!input.value&&!tavernState.isSending){switchGameView('tavern',byId('sidebar-tavern'));input.value=tasks.verifyCase;input.focus();}
      return;
    }
    if (!f || life !== GameState.player.lifeId || (!inquiry && kind !== 'bond' && kind !== 'refine' && !Object.hasOwn(tasks,kind))) return;
    if (kind === 'verifyCase' && (f.rank !== 19 || GameState.player.flameCase?.answer !== 2)) return;
    if (tavernState.isSending || tavernState.isLoading) return showToast('请等本轮结束','info');
    const busy = () => showToast('聊天中已有草稿，请先整理后再拟定行动','info');
    if (input?.value) return busy();

    const r = read()[f.rank];
    let message;
    if (kind === 'bond') {
      message = FlameFusion.draft(ui,index);
      if (!message) return showToast('火种或功法条件已变化，请重新核对','info');
    } else if (kind === 'refine') {
      message = FlameRefinement.draft(assessment(f, r), index, true);
      if (!message) return showToast('筹备条件已变化，请重新查阅炼化页','info');
    } else if (inquiry) {
      const chosen = index ?? displayed.lead?.index;
      if (chosen !== undefined && (!r.events[chosen]?.usable || r.events[chosen].evidence !== displayed.events[chosen]?.evidence)) {
        return showToast('这条线索已变化，请重新查阅寻火录','info');
      }
      message = kind==='ask'?'我想打听'+f.name+'的消息。':
        '我想查清'+f.name+'这条消息的出处。'+(chosen!=null?'\n「'+r.events[chosen].evidence+'」':'');
    } else {
      message=tasks[kind];
    }
    if (!message) return;
    switchGameView('tavern',byId('sidebar-tavern'));
    // The chat rebuilds its editor and may restore a draft for this life.
    const editor = byId('tavern-input');
    if (!editor || editor.value) return busy();
    delete editor.flameDraft;
    if (kind==='bond' && typeof FlameLinks!=='undefined') FlameFusion.bind(editor,ui,index);
    editor.value = message;
    editor.focus();
    showToast('已写入草稿','info');
  }
  async function map(id) {
    const f = selected();
    const authorized = () => f && f === selected() && life === GameState.player.lifeId &&
      read()[f.rank].events.some(e => FlameTrail.nodeFor(e,nodes(),known())?.id === id);
    if (!id || !authorized()) return showToast('该地点尚未获得地图线索','info');
    try {
      if (await switchGameView('worldmap',document.querySelector('[data-view="worldmap"]')) === false || !authorized()) return;
      await WorldMapUI.focus(byId('game-view-worldmap'),id);
    } catch (error) { showToast('无法定位：' + error.message,'info'); }
  }
  return {render,ask,refreshActive,locate,chart,resume,openNode,node,mode,pick,group,revisit,select,search,filter:setFilter,reset,back,tab,inspect,draft,map};
})();
