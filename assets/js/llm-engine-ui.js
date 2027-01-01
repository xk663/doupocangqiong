/* Live, read-only inspector. The standalone sandbox keeps its own storage. */
var TavernLiteEngineUI = (function createEngineInspector(){
  'use strict';
  const esc = TavernCore.escapeHtml;
  const number = value => Number(value || 0).toLocaleString('zh-CN');
  const included = row => row.status === 'included';
  const example = '我去乌坦城的坊市打听萧炎的消息。';

  // Only export known numeric settings and aggregate counts. Never serialize
  // a chat, provider, imported preset, prompt text or the request body.
  function diagnostic(p) {
    const {selection:s, requestOptions:opts, result:r, route} = p;
    const sampling = {};
    for (const key of ['temperature','top_p','top_k','frequency_penalty','presence_penalty','max_tokens','num_ctx']) {
      if (Number.isFinite(opts[key])) sampling[key] = opts[key];
    }
    return {
      backend:['openai','gemini','anthropic','responses','kobold','ollama'].includes(route?.backend) ? route.backend : null,
      stream:!!opts.stream, sampling,
      inputTokensEstimate:r.estimatedTokens, removedMessages:r.removedMessages,
      worldbooks:{active:s.books.length, paused:s.inactiveBooks.length, missing:s.missingIds.length,
        included:s.trace.filter(included).length, budget:s.options.budget, used:s.used},
      regexScripts:s.scripts.length
    };
  }

  function download(p) {
    const blob = new Blob([JSON.stringify(diagnostic(p),null,2)], {type:'application/json'});
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'doupo-engine-report.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  function loreDetails(box, s) {
    const names = books => esc(books.map(book => book.name).join('、') || '无');
    const rows = [...s.trace].sort((a,b) => Number(included(b))-Number(included(a)));
    const causes = {constant:'常驻',keyword:'关键词命中',sticky:'持续生效',decorator:'强制激活'};
    const reason = row => [
      TavernInspector.statusName(row.status),
      causes[row.cause],
      row.depth ? `递归第 ${row.depth} 层` : '',
      row.tokens ? `约 ${number(row.tokens)} Token` : ''
    ].filter(Boolean).join(' · ');
    box.innerHTML = `<p>参与扫描　${names(s.books)}</p>
      ${s.inactiveBooks.length ? `<p>已暂停　${names(s.inactiveBooks)}</p>` : ''}
      <p>世界书预算已用约 ${number(s.used)} / ${number(s.options.budget)} Token。</p>
      <div class="engine-search">
        <input type="search" aria-label="搜索世界书或条目" placeholder="搜索世界书或条目">
        <select aria-label="按是否注入筛选"><option value="all">全部条目</option><option value="yes">已注入</option><option value="no">未注入</option></select>
      </div>
      <div class="engine-entries" tabindex="0" aria-label="世界书扫描结果"></div>
      <button type="button" data-more>显示更多</button>`;
    const query = box.querySelector('input');
    const filter = box.querySelector('select');
    const list = box.querySelector('.engine-entries');
    const more = box.querySelector('[data-more]');
    let matches, count;
    function append() {
      const next = matches.slice(count,count+60);
      list.insertAdjacentHTML('beforeend',next.map(row =>
        `<div><span>${esc(row.bookName)} · ${esc(row.label)}</span><span class="${included(row)?'engine-ok':''}">${esc(reason(row))}</span></div>`
      ).join(''));
      count += next.length;
      more.hidden = count >= matches.length;
      more.textContent = `显示更多（剩余 ${matches.length-count} 条）`;
    }
    function search() {
      const term = query.value.trim().toLowerCase();
      matches = rows.filter(row => (filter.value==='all' || included(row)===(filter.value==='yes')) &&
        `${row.bookName} ${row.label}`.toLowerCase().includes(term));
      count = 0;
      list.textContent = matches.length ? '' : '没有符合条件的条目。';
      list.scrollTop = 0;
      append();
    }
    query.oninput = filter.onchange = search;
    more.onclick = append;
    search();
  }

  function report(box, p, past, raw) {
    const {selection:s, result:r, route, requestOptions:opts} = p;
    const hits = s.trace.filter(included);
    const labels = hits.slice(0,6).map(row => row.label).join('、');
    const limit = opts.num_ctx - opts.max_tokens;
    const percent = Math.round(r.estimatedTokens * 100 / limit);
    const issue = past ? '' : connectionIssue(opts);
    const notes = [];
    if (issue) notes.push(esc(issue) + ' 仍可在本地预览。 <button type="button" data-connect>设置模型</button>');
    if (!s.books.length) notes.push('没有世界书参与扫描。可在「世界书」中检查当前角色的绑定。');
    if (s.missingIds.length) notes.push(`有 ${s.missingIds.length} 本世界书绑定已失效，请重新选择。`);
    if (s.trace.some(row => row.status === 'budget')) notes.push('部分命中条目超出世界书预算，未进入请求。');
    if (s.trace.some(row => row.status === 'preset-disabled')) notes.push('部分命中条目未进入请求，请检查预设中的世界书插入位置。');
    if (r.removedMessages) notes.push(`输入空间不足，已裁去最早的 ${r.removedMessages} 条消息。可在「预设」中调整上下文容量。`);
    const audit = past && p.modelAudit;
    const changed = !past && raw.trim() && s.input !== raw.trim();
    const metric = (label, value, detail) => `<div><dt>${label}</dt><dd>${value}</dd><small>${detail}</small></div>`;
    box.innerHTML = `
      <div class="engine-heading">
        <h4>${past ? '最近一次推演' : '请求概览'}</h4>
        <button type="button" data-engine-export title="只含采样参数和统计，不含接口地址、密钥或对话">导出脱敏配置</button>
      </div>
      <div class="engine-route">
        <span>模型 <b>${esc(route?.model || '未连接')}</b>${route ? ` · ${esc(route.backend)}` : ''}</span>
        <span>预设 <b>${esc(s.preset.name || '默认预设')}</b></span>
        <span>玩家 <b>${esc(s.userName)}</b></span>
      </div>
      ${audit?.observedModel ? `<p>服务返回的模型名为 ${esc(audit.observedModel)}。</p>` : ''}
      <dl class="engine-stats">
        ${metric('预计输入',number(r.estimatedTokens),`可用 ${number(limit)} Token`)}
        ${metric('世界书注入',`${hits.length} 条`,`${s.books.length} 本参与扫描`)}
        ${metric('历史裁剪',`${r.removedMessages} 条`,`共 ${s.history.length} 条历史`)}
      </dl>
      <progress max="${limit}" value="${r.estimatedTokens}" aria-label="输入空间占用"></progress>
      <p>输入占用约 ${percent}%，另为回复预留 ${number(opts.max_tokens)} Token。</p>
      ${hits.length ? `<p class="engine-hits"><b>已注入</b>　${esc(labels)}${hits.length>6 ? `等 ${hits.length} 条` : ''}</p>` : ''}
      ${notes.length ? `<div class="engine-notes">${notes.map(note=>`<p>${note}</p>`).join('')}</div>` : ''}
      <div class="engine-detail">
        ${past || changed ? `<details open><summary>${changed ? '正则处理后的行动' : '本轮行动'}</summary><pre>${esc(s.input || '无')}</pre></details>` : ''}
        ${s.trace.length ? `<details data-lore><summary>世界书扫描记录 · ${s.trace.length} 条</summary><div></div></details>` : ''}
        <details data-messages><summary>模型上下文 · ${r.messages.length} 条消息</summary><div></div></details>
        ${p.wire ? '<details data-wire><summary>接口请求体与参数兼容报告</summary><div></div></details>' : ''}
      </div>`;
    const connect = box.querySelector('[data-connect]');
    if (connect) connect.onclick = openConnectionSettings;
    box.querySelector('[data-engine-export]').onclick = () => download(p);
    // Long histories and worldbooks are rendered only on demand.
    function onOpen(selector, populate) {
      const detail = box.querySelector(selector);
      if (detail) detail.ontoggle = () => {
        if (!detail.open) return;
        detail.ontoggle = null;
        populate(detail.querySelector('div'));
      };
    }
    onOpen('[data-lore]', node => loreDetails(node,s));
    onOpen('[data-messages]', node => {
      const roles = {system:'系统', user:'玩家', assistant:'助手'};
      node.className = 'engine-messages';
      node.innerHTML = r.messages.map(m=>`<strong>${esc(roles[m.role] || m.role)}</strong><pre>${esc(m.content)}</pre>`).join('');
    });
    onOpen('[data-wire]', node => {
      const pre = document.createElement('pre');
      pre.textContent = JSON.stringify({body:p.wire, parameters:p.parameterReport},null,2);
      node.append(pre);
    });
  }

  function connectionIssue(options) {
    try { TavernCore.connection(GameState.settings,options); return ''; }
    catch (error) { return error.message; }
  }

  function render(body) {
    body.innerHTML = `<section class="llm-engine-settings">
      <nav class="engine-mode" aria-label="检查范围">
        <button type="button" data-next aria-pressed="true">下轮预览</button>
        <button type="button" data-last aria-pressed="false">最近推演</button>
      </nav>
      <div class="engine-editor">
        <div class="engine-heading">
          <label for="engine-action">本轮行动</label>
          <div class="engine-tools">
            <button type="button" data-draft>读取聊天草稿</button>
            <button type="button" data-example>试用示例</button>
          </div>
        </div>
        <textarea id="engine-action" data-engine-input rows="3" placeholder="输入想尝试的行动，或留空检查现有上下文"></textarea>
        <div class="engine-submit">
          <p>仅在本地预览，不调用模型、不推进存档。正式推演时会加入骰池，概率条目可能变化。</p>
          <button type="button" data-engine-preview>预览请求</button>
        </div>
      </div>
      <p data-engine-status role="status"></p>
      <div data-engine-inspector></div>
    </section>`;
    const pane = body.firstElementChild;
    const find = selector => pane.querySelector(selector);
    const editor = find('.engine-editor');
    const input = find('[data-engine-input]');
    const next = find('[data-next]');
    const last = find('[data-last]');
    const status = find('[data-engine-status]');
    const output = find('[data-engine-inspector]');
    const preview = find('[data-engine-preview]');
    const composer = () => document.getElementById('tavern-input')?.value || '';
    let revision = 0;

    function reset(message) {
      revision++;
      output.replaceChildren();
      output.setAttribute('aria-busy','false');
      preview.disabled = false;
      status.classList.remove('engine-warning');
      status.textContent = message;
    }
    async function inspect() {
      const raw = input.value;
      reset('正在检查当前会话…');
      const version = revision;
      output.setAttribute('aria-busy','true');
      preview.disabled = true;
      try {
        const prepared = await TurnRuntime.previewRequest(raw);
        if (version !== revision || !pane.isConnected) return;
        report(output,prepared,false,raw);
        status.textContent = raw.trim() ? '已按当前会话生成预览，未发送。' :
          prepared.selection.input ? '使用了预设中的空输入替代文本。' : '当前仅预览已有上下文。';
      } catch (error) {
        if (version !== revision) return;
        status.classList.add('engine-warning');
        status.textContent = '无法生成预览。' + error.message;
      } finally {
        if (version === revision) {
          preview.disabled = false;
          output.setAttribute('aria-busy','false');
        }
      }
    }
    function mode(past) {
      next.setAttribute('aria-pressed',String(!past));
      last.setAttribute('aria-pressed',String(past));
      editor.hidden = past;
      if (!past) return inspect();
      const prepared = TavernInspector.recent();
      reset(prepared ? '本页保留的请求快照。仅表示已组装，不代表模型已成功回复。' :
        '当前会话暂无记录。推演后可在这里回看最近一次请求，刷新页面后记录会清空。');
      if (prepared) report(output,prepared,true);
    }
    last.onclick = () => mode(true);
    next.onclick = () => mode(false);
    input.oninput = () => reset('行动已修改，点击「预览请求」查看结果。');
    preview.onclick = inspect;
    find('[data-draft]').hidden = !composer().trim();
    find('[data-draft]').onclick = () => {
      const draft = composer();
      if (!draft.trim()) { status.textContent = '聊天输入框里还没有草稿。'; return; }
      input.value = draft;
      inspect();
    };
    find('[data-example]').onclick = () => { input.value = example; inspect(); };
    input.value = composer();
    inspect();
  }
  return {render, diagnostic};
})();
