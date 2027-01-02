var CoreSettings = (function () {
  'use strict';
  const pages = {connection:['模型连接','连接'],rules:['正文规则','规则'],reading:['阅读主题','阅读'],backup:['配置备份','备份']};
  let root, editor, dialog;
  const esc = value => TavernCore.escapeHtml(value ?? '');
  const find = selector => root.querySelector(selector);

  function dispose() {
    if (!root) return;
    ApiSettings.cancelQueries();
    dialog?.remove();
    root = editor = dialog = null;
  }

  function mount(body) {
    body.innerHTML = `<div class="core-pane">
      <nav class="core-nav" aria-label="核心配置分类">${Object.entries(pages).map(([key,labels]) =>
        `<button type="button" data-core-page="${key}" aria-label="${labels[0]}"><span>${labels[0]}</span><span>${labels[1]}</span></button>`).join('')}</nav>
      <section data-section="connection" aria-label="模型连接"><div id="api-cards-container"></div></section>
      <section data-section="rules" aria-label="${pages.rules[0]}" hidden></section>
      <section data-section="reading" hidden>
        <h4>阅读区主题</h4><p>标题页与侧栏沿用玄墨配色。</p>
        <div class="core-actions" role="group" aria-label="阅读区主题">
          <button data-theme-choice="auto">跟随系统</button><button data-theme-choice="light">暖纸白</button><button data-theme-choice="night">玄墨夜</button>
        </div>
        <blockquote class="core-sample">山雨初歇，青石阶上还留着浅浅的水光。你收起行囊，沿着灯火走进乌坦城。</blockquote>
      </section>
      <section data-section="backup" aria-label="本地配置备份" hidden></section>
    </div>`;
    root = body.firstElementChild;
    root.addEventListener('click', event => {
      const button = event.target.closest('button');
      if (!button) return;
      const {corePage,themeChoice,rule,command} = button.dataset;
      if (corePage) {
        if (root.dataset.page !== corePage || editor) {
          if (!guard(() => show(corePage))) show(corePage);
        }
      } else if (themeChoice) setThemeChoice(themeChoice);
      else if (rule) openRule(rule);
      else if (command) act(command);
    });
    syncThemeChoice();
    show('connection');
  }

  function show(page) {
    if (root.dataset.page === 'connection') ApiSettings.cancelQueries();
    editor = null;
    root.dataset.page = page;
    root.querySelectorAll('[data-section]').forEach(section => {section.hidden = section.dataset.section !== page;});
    root.querySelectorAll('[data-core-page]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.corePage === page)));
    if (page === 'connection') ApiSettings.render();
    if (page === 'rules') listRules();
    if (page === 'backup') ConfigBackup.render(find('[data-section="backup"]'));
    root.parentElement.scrollTop = 0;
  }

  function updateRule(key, changes) {
    const settings = TavernCore.clone(GameState.settings);
    const state = settings.protocols[key];
    if (state.custom) state.customContent = state.content;
    Object.assign(state,changes);
    if (state.custom) state.customContent = state.content;
    if (state.customContent === null) delete state.customContent;
    if (!ApiSettings.commit(settings)) {
      showToast('规则保存失败，原设置仍然生效，请重试。','error');
      return false;
    }
    if (key === 'semantic' && 'enabled' in changes && GameState.phase === 'game' && !tavernState.isLoading) {
      renderTavernMessages();
    }
    showToast('规则已保存到本机','success');
    return true;
  }

  function listRules(focusKey) {
    editor = null;
    const host = find('[data-section="rules"]');
    host.innerHTML = Object.entries(PROTOCOL_DEFAULTS).map(([key,definition]) => {
      const state = getProtocolState(key);
      const toggle = definition.alwaysOn ? '始终启用' :
        `<label class="core-check"><input type="checkbox" data-enable="${key}" aria-label="启用${definition.name}" ${state.enabled?'checked':''}><span>${state.enabled?'已启用':'已停用'}</span></label>`;
      return `<article class="core-row"><div><h4>${definition.name}</h4><p>${definition.desc}</p>
        ${state.custom?'<small>自定义内容</small>':typeof state.customContent === 'string'?'<small>已保留自定义副本</small>':''}</div>
        <div class="core-actions">${toggle}<button data-rule="${key}" aria-label="查看与编辑${definition.name}">查看与编辑</button></div></article>`;
    }).join('');
    host.onchange = event => {
      const toggle = event.target, key = toggle.dataset.enable;
      if (!key) return;
      if (!updateRule(key,{enabled:toggle.checked})) toggle.checked = !toggle.checked;
      toggle.nextElementSibling.textContent = toggle.checked?'已启用':'已停用';
    };
    if (focusKey) find(`[data-rule="${focusKey}"]`).focus();
  }

  function openRule(key, editing = false) {
    const state = getProtocolState(key), name = PROTOCOL_DEFAULTS[key].name;
    const hasCopy = state.custom || typeof state.customContent === 'string';
    const actions = editing ? '<button class="core-primary" data-command="save">保存自定义</button><button data-command="cancel">取消编辑</button>' :
      `<button class="core-primary" data-command="edit">编辑自定义</button>
       ${state.custom?'<button data-command="default">使用默认</button>':hasCopy?'<button data-command="resume">恢复自定义</button>':''}
       ${hasCopy?'<button class="core-danger" data-command="clear">清除自定义</button>':''}`;
    const host = find('[data-section="rules"]');
    host.innerHTML = `<div class="core-row"><div><h4>${esc(name)}</h4><p>${editing?'正在编辑草稿，保存后生效。':state.custom?'当前使用自定义内容':'当前使用默认内容'}</p></div>
      <button data-command="back">返回列表</button></div>
      <textarea class="core-text" id="protocol-content-${key}" aria-label="${esc(name)}正文" ${editing?'':'readonly'}></textarea>
      <div class="core-actions">${actions}</div>`;
    const field = host.querySelector('textarea');
    field.defaultValue = editing ? state.customContent ?? state.content : state.content;
    editor = {key,field,initial:field.value};
    root.parentElement.scrollTop = 0;
    field.focus({preventScroll:true});
  }

  function act(command) {
    const {key,field} = editor;
    const state = getProtocolState(key);
    if (command === 'back' || command === 'cancel') {
      const leave = () => command === 'back' ? listRules(key) : openRule(key);
      if (!guard(leave)) leave();
      return;
    }
    if (command === 'edit') return openRule(key,true);
    if (command === 'clear' && !confirm('清除已保存的自定义副本并使用默认内容？此操作无法撤销。')) return;
    const changes = {
      save:{custom:true,content:field.value}, resume:{custom:true,content:state.customContent},
      default:{custom:false,content:PROTOCOL_DEFAULTS[key].content},
      clear:{custom:false,content:PROTOCOL_DEFAULTS[key].content,customContent:null}
    };
    if (changes[command] && updateRule(key,changes[command])) openRule(key);
  }

  function guard(leave) {
    if (!root?.isConnected) return false;
    if (root.dataset.page === 'connection' && !ApiSettings.canLeave()) return true;
    if (dialog) return true;
    if (root.dataset.page === 'backup' && ConfigBackup.isBusy()) {
      showToast('正在处理配置备份，请稍候','info');
      return true;
    }
    const dirtyRule = editor && !editor.field.readOnly && editor.field.value !== editor.initial;
    if (!dirtyRule) return false;
    dialog = document.createElement('dialog');
    dialog.className = 'core-confirm';
    dialog.setAttribute('aria-labelledby','core-leave-title');
    dialog.innerHTML = `<h3 id="core-leave-title">规则草稿尚未保存</h3>
      <div class="core-actions"><button data-result="stay" autofocus>继续编辑</button><button data-result="discard">放弃</button><button class="core-primary" data-result="save">保存并离开</button></div>`;
    dialog.onclick = event => {
      const result = event.target.dataset.result;
      if (!result) return;
      if (result === 'save' && !updateRule(editor.key,{custom:true,content:editor.field.value})) {dialog.close();return;}
      dialog.close(result);
    };
    dialog.onclose = () => {
      const result = dialog.returnValue;
      dialog.remove(); dialog = null;
      if (result !== 'save' && result !== 'discard') return;
      editor = null;
      leave();
    };
    root.appendChild(dialog);
    dialog.showModal();
    return true;
  }
  return {mount, dispose, guard};
})();
