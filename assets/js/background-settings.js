/* Device-local appearance, deliberately independent of characters and story saves. */
(function () {
  'use strict';
  const TEMPLATES = [
    { id: 'original-title', name: '初见 · 原始主界面', src: 'assets/images/title/title-gu-reunion-1440.webp', original: true },
    { id: 'cloud-dawn', name: '云海晨曦 · 萧炎与薰儿', src: 'assets/images/backgrounds/cloud-dawn.webp' },
    { id: 'herb-valley', name: '药谷清溪 · 萧炎与小医仙', src: 'assets/images/backgrounds/herb-valley.webp' },
    { id: 'wutan-lanterns', name: '乌坦灯夜 · 萧炎与薰儿', src: 'assets/images/backgrounds/wutan-lanterns.webp' },
    { id: 'snow-pass', name: '雪岭同行 · 萧炎与小医仙', src: 'assets/images/backgrounds/snow-pass.webp' },
    { id: 'magma-ruins', name: '地宫异火 · 萧炎与美杜莎', src: 'assets/images/backgrounds/magma-ruins.webp' },
    { id: 'moon-lake', name: '月下湖畔 · 萧炎与薰儿', src: 'assets/images/backgrounds/moon-lake.webp' },
    { id: 'poison-gorge', name: '幽谷毒雾 · 萧炎与小医仙', src: 'assets/images/backgrounds/poison-gorge.webp' }
  ];
  const DEFAULT = { mode: 'default', dim: 25, position: 50, custom: null, name: '' };
  let state = { ...DEFAULT }, database, ready, activeURL = '', busy = false, loadError = '';

  function normalize(value) {
    const v = value || {};
    const template = TEMPLATES.find(t => !t.original && t.id === v.templateId);
    const number = (n, fallback) => Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : fallback;
    return {
      mode: v.mode === 'custom' || (v.mode === 'template' && template) ? v.mode : 'default',
      templateId: template?.id ?? TEMPLATES[0].id,
      dim: number(v.dim, 25), position: number(v.position, 50),
      custom: v.custom instanceof Blob && ['image/png', 'image/jpeg', 'image/webp'].includes(v.custom.type) ? v.custom : null,
      name: typeof v.name === 'string' ? v.name.slice(0, 180) : ''
    };
  }
  function imageLoaded(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('图片无法读取，请换一张 PNG、JPG 或 WebP 图片。'));
      img.src = src;
    });
  }
  async function prepare(value) {
    const template = TEMPLATES.find(t => t.id === value.templateId);
    // CSS resolves relative URLs against the stylesheet, not the page used by the image preview.
    const url = value.mode === 'template' ? new URL(template.src, document.baseURI).href : value.mode === 'custom' && value.custom ? URL.createObjectURL(value.custom) : '';
    if (value.mode === 'custom' && !url) throw new Error('请先上传自定义背景。');
    try { if (url) await imageLoaded(url); return url; }
    catch (error) { if (url.startsWith('blob:')) URL.revokeObjectURL(url); throw error; }
  }
  function paint(value, url) {
    const root = document.documentElement;
    root.classList.toggle('has-user-background', !!url);
    root.style.setProperty('--user-background-image', url ? 'url("' + url + '")' : 'none');
    root.style.setProperty('--user-background-dim', String(value.dim / 100));
    root.style.setProperty('--user-background-position', value.position + '%');
  }
  function adopt(value, url) {
    const previous = activeURL;
    state = value; activeURL = url; paint(state, activeURL);
    if (previous.startsWith('blob:') && previous !== url) URL.revokeObjectURL(previous);
  }
  function init() {
    if (!ready) ready = (async () => {
      try {
        database = new Dexie('DoupoAppearance');
        database.version(1).stores({ preferences: 'id' });
        const value = normalize(await database.preferences.get('background'));
        adopt(value, await prepare(value));
      } catch (error) {
        loadError = '背景读取失败，暂时使用默认背景。可重新选择：' + error.message;
      }
    })();
    return ready;
  }
  function notify(text, type) { if (typeof showToast === 'function') showToast(text, type); }
  function currentPanel() { return document.querySelector('#settings-body > .background-settings'); }
  function lock(locked) {
    const panel = currentPanel();
    if (panel) { panel.setAttribute('aria-busy', String(locked)); panel.querySelectorAll('button,input').forEach(el => { el.disabled = locked; }); }
  }
  async function change(build, successMessage = '背景已保存') {
    if (busy) return;
    busy = true; lock(true);
    let url = '';
    try {
      await init();
      const next = normalize(await build({ ...state }));
      url = await prepare(next);
      if (!database) throw new Error('浏览器存储不可用。');
      // Commit the image and its selection together. Keep the old image on failure.
      await database.transaction('rw', database.preferences, () => database.preferences.put({ id: 'background', ...next }));
      adopt(next, url); url = ''; loadError = '';
      notify(successMessage, 'success');
    } catch (error) {
      if (url.startsWith('blob:')) URL.revokeObjectURL(url);
      paint(state, activeURL);
      loadError = '背景未保存：' + error.message;
      notify(loadError, 'error');
    } finally {
      busy = false;
      const panel = currentPanel();
      if (panel) render(panel.parentElement);
    }
  }
  async function upload(file) {
    if (!file) return;
    return change(async next => {
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) throw new Error('支持 PNG、JPG、WebP 格式。');
      if (file.size > 12 * 1024 * 1024) throw new Error('图片不能超过 12 MB。');
      const url = URL.createObjectURL(file);
      try {
        const img = await imageLoaded(url);
        if (!img.naturalWidth || !img.naturalHeight || img.naturalWidth * img.naturalHeight > 40000000) throw new Error('图片尺寸过大，请缩小到 4000 万像素以内。');
        const scale = Math.min(1, 2560 / Math.max(img.naturalWidth, img.naturalHeight));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('浏览器无法处理这张图片。');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', 0.9));
        if (!blob) throw new Error('图片处理失败，请重试。');
        return { ...next, custom: blob, name: file.name };
      } finally { URL.revokeObjectURL(url); }
    }, '图片已保存，可点击“使用已上传图片”启用');
  }
  function element(tag, className, text) {
    const el = document.createElement(tag); if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  }
  function viewImage(title, source) {
    let ownsFullscreen = false;
    const blobURL = source instanceof Blob ? URL.createObjectURL(source) : '';
    const dialog = element('dialog', 'background-lightbox');
    dialog.setAttribute('aria-label', title + ' · 全屏预览');
    const toolbar = element('div', 'background-lightbox-toolbar');
    const caption = element('h3', '', title);
    const close = element('button', '', '关闭 ×'); close.type = 'button';
    const img = element('img'); img.src = blobURL || source; img.alt = title;
    toolbar.append(caption, close); dialog.append(toolbar, img); document.body.append(dialog);
    dialog.addEventListener('close', () => {
      if (ownsFullscreen && document.fullscreenElement === document.documentElement) document.exitFullscreen().catch(() => {});
      dialog.remove(); if (blobURL) URL.revokeObjectURL(blobURL);
    }, { once: true });
    close.onclick = () => dialog.close();
    dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
    dialog.showModal(); close.focus();
    // Some embedded browsers disallow native fullscreen; the viewport-sized dialog remains usable.
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().then(() => {
        ownsFullscreen = true;
        if (!dialog.open) document.exitFullscreen().catch(() => {});
      }).catch(() => {});
    }
  }
  function media(title, source) {
    const wrap = element('div', 'background-card-media');
    const blobURL = source instanceof Blob ? URL.createObjectURL(source) : '';
    const img = element('img'); img.src = blobURL || source; img.alt = title; img.loading = 'lazy';
    if (blobURL) img.onload = img.onerror = () => URL.revokeObjectURL(blobURL);
    const enlarge = element('button', 'background-enlarge', '⛶'); enlarge.type = 'button';
    enlarge.title = '全屏查看'; enlarge.setAttribute('aria-label', '全屏查看：' + title);
    enlarge.onclick = () => viewImage(title, source);
    wrap.append(img, enlarge); return wrap;
  }
  async function render(body) {
    const panel = element('div', 'background-settings');
    body.replaceChildren(panel); panel.textContent = '正在读取背景…';
    await init();
    if (!panel.isConnected) return;
    panel.replaceChildren();
    panel.append(element('p', 'background-help', '默认保留原有背景，模板仅供选择，点击“使用”后才会更换首页和聊天页背景。图片铺满显示，正文保留阅读底色。'));
    if (loadError) { const warning = element('p', 'background-error', loadError); warning.setAttribute('role', 'alert'); panel.append(warning); }
    const selectedTemplate = TEMPLATES.find(t => t.id === state.templateId) || TEMPLATES[0];
    const status = element('p', 'background-status', '当前：' + ({ default: '默认背景', template: '模板 · ' + selectedTemplate.name, custom: '自定义 · ' + state.name }[state.mode]));
    status.setAttribute('role', 'status'); panel.append(status);
    const grid = element('div', 'background-options'); panel.append(grid);
    function card(title, src, mode, action, label, templateId) {
      const box = element('section', 'background-card');
      if (src) box.append(media(title, src));
      else box.append(element('div', 'background-placeholder', '选择你的风景'));
      box.append(element('h4', '', title));
      const button = element('button', 'settings-action-btn', label);
      button.type = 'button'; button.setAttribute('aria-pressed', String(state.mode === mode && (mode !== 'template' || state.templateId === templateId))); button.addEventListener('click', action);
      box.append(button); grid.append(box); return box;
    }
    TEMPLATES.forEach(template => {
      card(template.name, template.src, template.original ? 'default' : 'template', () => change(s => ({ ...s, mode: template.original ? 'default' : 'template', templateId: template.id, ...(template.original ? { dim: 25, position: 50 } : {}) })), '使用此模板', template.id);
    });
    const custom = card('自定义背景', '', 'custom', () => input.click(), state.custom ? '上传替换图片' : '上传图片');
    if (state.custom) {
      custom.firstChild.replaceWith(media('自定义背景 · ' + state.name, state.custom));
      const name = element('p', 'background-help', state.name); custom.append(name);
      const use = element('button', 'settings-action-btn', '使用已上传图片'); use.type = 'button';
      use.onclick = () => change(s => ({ ...s, mode: 'custom' })); custom.append(use);
      const remove = element('button', 'background-text-button', '删除自定义图片'); remove.type = 'button';
      remove.onclick = () => change(s => ({ ...s, mode: s.mode === 'custom' ? 'default' : s.mode, custom: null, name: '' })); custom.append(remove);
    }
    const input = element('input'); input.type = 'file'; input.accept = 'image/png,image/jpeg,image/webp'; input.hidden = true;
    input.addEventListener('change', () => upload(input.files[0])); custom.append(input);
    panel.append(element('p', 'background-help', '支持 PNG / JPG / WebP，最大 12 MB。上传图片仅保存在当前浏览器，不上传服务器，也不随角色存档导出。'));
    if (activeURL) {
      const preview = element('div', 'background-preview');
      preview.style.backgroundImage = 'linear-gradient(rgb(0 0 0 / var(--preview-dim)),rgb(0 0 0 / var(--preview-dim))),url("' + activeURL + '")';
      preview.style.setProperty('--preview-dim', state.dim / 100); preview.style.backgroundPosition = state.position + '% center';
      preview.setAttribute('role', 'img'); preview.setAttribute('aria-label', '当前背景裁切与遮罩预览'); panel.append(preview);
      [['dim', '背景遮罩', '越高越暗'], ['position', '横向裁切位置', '左侧 → 右侧']].forEach(([key, title, hint]) => {
        const label = element('label', 'background-slider'), text = element('span', '', title + ' · ' + hint), output = element('output', '', state[key] + '%');
        const slider = element('input'); slider.type = 'range'; slider.min = '0'; slider.max = '100'; slider.value = state[key]; slider.setAttribute('aria-label', title);
        slider.oninput = () => {
          output.value = slider.value + '%';
          if (key === 'dim') preview.style.setProperty('--preview-dim', slider.value / 100);
          else preview.style.backgroundPosition = slider.value + '% center';
        };
        slider.onchange = () => change(s => ({ ...s, [key]: Number(slider.value) }));
        label.append(text, output, slider); panel.append(label);
      });
    }
    const reset = element('button', 'settings-action-btn', '恢复默认背景'); reset.type = 'button';
    reset.onclick = () => change(s => ({ ...s, mode: 'default', dim: 25, position: 50 })); panel.append(reset);
    lock(busy);
  }
  window.BackgroundSettings = { render };
  document.addEventListener('DOMContentLoaded', init);
})();
