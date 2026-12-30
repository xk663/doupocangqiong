'use strict';
// Runs only with the isolated writer used by game-tabs.browser.cjs.
// Both load orders matter because the residence also requests world-regions.css.
const assert = require('node:assert/strict');

async function exercise(width, height, mapFirst) {
  const $ = selector => document.querySelector(selector);
  function check(ok, message) {
    if (!ok) throw Error(width + 'x' + height + ' ' + message);
  }
  const settle = async () => {
    await document.fonts.ready;
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  };
  const fits = selectors => {
    for (const selector of selectors.split(',')) {
      const node = $(selector);
      check(node?.clientWidth > 0, selector + ' is missing or hidden');
      check(node.scrollWidth <= node.clientWidth + 1, selector + ' overflows by ' + (node.scrollWidth - node.clientWidth));
    }
  };
  const targets = selector => {
    const size = width <= 1024 ? 44 : 40;
    const visible = [...document.querySelectorAll(selector)].filter(n => n.offsetWidth);
    check(visible.length, selector + ' has no controls');
    for (const button of visible) {
      check(Math.min(button.offsetWidth,button.offsetHeight) >= size, (button.id || button.className) + ' is too small');
    }
  };
  Theme.set('light');
  showView('view-title');
  await settle();
  fits('.landing-body,#title-menu');
  targets('#title-menu button');
  check($('#view-title').classList.contains('motion-paused'), 'title should respect reduced motion');
  startNewGame();
  await FeatureModules.ensureShared('birthplaces');
  for (let step = 0; step < CreationRules.chapters.length; step++) {
    CreationUI.go(CreationRules.chapterId(step), true);
    check($('#creation-steps [aria-current=step]').dataset.chapter === CreationRules.chapterId(step), 'incorrect step');
    check(document.querySelectorAll('#creation-steps .done').length === step - Number(step>0) - Number(step>5), 'incorrect completed steps');
    fits('.creation-masthead,#creation-content,#creation-steps,#creation-nav');
    targets('#creation-steps button,#creation-nav button');
    if(step===5)fits('.creation-attribute-panel,.creation-spirit-orb,#creation-body,#creation-effect-summary');
    if(step===4){fits('.creation-realm,#creation-realm-major');targets('.creation-realm select');}
    const editor=$('.creation-custom');
    if(editor){
      editor.open=true;
      fits('.creation-custom,.creation-custom form');
      targets('.creation-custom input,.creation-custom select,.creation-custom button');
    }
    if(step===6){fits('.fate-toolbar,#creation-fate');targets('.fate-toolbar select,#creation-fate button');}
    if(step===7){fits('#creation-opportunity,.keepsake-body');targets('#creation-opportunity button');}
    if(step===8){
      $('.kit-options').open=true;$('#add-contact').click();
      fits('#contact-editor,#creation-kits,.packing,#creation-relationships');
      targets('#contact-editor input,#contact-editor select,#contact-editor button,.supply-row button,#kit-tool');
      CreationUI.cancelContact();
      fits('.birth-map,.birth-info,.birth-search');targets('#creation-places button,#creation-confirm-place,.birth-tools button,.birth-list button');}
    const back = $('.creation-rail-back');
    const rect = back.getBoundingClientRect();
    check(back.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)),
      'return to title is hidden or covered at step ' + step);
    targets('.creation-rail-back');
    check(rect.right <= $('.creation-masthead-title').getBoundingClientRect().left, 'back button overlaps title');
  }
  CreationUI.go('family', true);
  check(CreationUI.currentChapter() === 'family','stable chapter navigation');
  check($('#creation-steps [aria-current=step]').dataset.chapter === 'family','stable chapter indicator');
  check(!$('#creation-steps [data-chapter=destiny]').classList.contains('done') && $('#creation-steps [data-chapter=bloodline]').classList.contains('done'),'stable chapter progress');
  $('.creation-rail-back').click();
  check($('#view-title').classList.contains('active'), 'return from creation');
  GameState.phase = 'game';
  GameState.player.name = '山行客';
  GameState.player.race = '人族';
  showView('view-game');
  initGameWorld();
  if (!getActiveChat()) await createNewTavernChat();
  const chat = getActiveChat();
  chat.messages = [
    {role:'user',content:'沿石阶去往山门。'},
    {role:'assistant',content:'暮色渐沉，远处灯火初明。\n\n'.repeat(24)}
  ];
  renderTavernMessages();
  const input = $('#tavern-input'), prose = $('.msg-maintext');
  const normal = getComputedStyle(prose).color;
  const bubble = $('.msg.user');
  const checkWallpaper = () => {
    const original = getComputedStyle(bubble).backgroundColor;
    document.documentElement.classList.add('has-user-background');
    try {
      const style = getComputedStyle(bubble);
      check(style.backgroundColor.startsWith('rgb(') && style.backgroundImage.includes('linear-gradient'),
        'wallpaper must not bleed through the jade message surface');
    } finally { document.documentElement.classList.remove('has-user-background'); }
    check(getComputedStyle(bubble).backgroundColor === original, 'wallpaper reset changed the default bubble');
  };
  checkWallpaper();
  const proposal = $('#tavern-map-proposal');
  check(!proposal.offsetWidth,'hidden map proposal occupies space');
  proposal.hidden = false;
  $('#tavern-rewind-label').textContent = '回溯 · 100';
  setTavernSendingUI(true);
  prose.classList.add('typing');
  Theme.set('night');
  await settle();
  checkWallpaper();
  check(getComputedStyle(prose).color !== normal,'night theme did not reach prose');
  const cs = getComputedStyle(prose);
  check(prose.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) <= 761,'reading width');
  check(parseFloat(cs.lineHeight) >= parseFloat(cs.fontSize) * 1.9,'line height');
  check(input.disabled && $('#tavern-send-btn').textContent === '阻断','stream controls');
  check(getComputedStyle(prose,'::after').animationIterationCount !== 'infinite','typing cursor still animates');
  fits('#game-sidebar,#game-main,.tavern-toolbar,.tavern-tools,#tavern-messages,.tavern-input-bar');
  targets('#game-sidebar button,.tavern-tool,#tavern-send-btn');
  check($('#tavern-messages').clientHeight > 120,'no room for messages');
  const bottom = input.getBoundingClientRect().bottom;
  $('#tavern-messages').scrollTop = 0;
  check(input.getBoundingClientRect().bottom === bottom && bottom <= height,'composer moved or clipped');
  if (width <= 700 && height > 500) {
    check($('#game-main').clientWidth === width && $('#game-sidebar').getBoundingClientRect().top >= bottom,'bottom navigation');
  }
  setTavernSendingUI(false);
  if (width === 390) {
    const messages = chat.messages;
    const root = document.documentElement;
    try {
      chat.messages = Array.from({length:102}, () => ({role:'assistant',content:'## thinking\n记录\n## maintext\n正文'}));
      root.classList.add('has-user-background');
      renderTavernMessages();
      for (const selector of ['#tavern-messages > .text-btn','.msg-thinking-fold']) {
        check(getComputedStyle($(selector)).backgroundColor.startsWith('rgb('),selector+' has no reading surface');
      }
    } finally {
      root.classList.remove('has-user-background');
      chat.messages = messages;
      renderTavernMessages();
    }
  }
  const unfocused = getComputedStyle(input.parentElement).boxShadow;
  input.focus();
  await settle();
  check(input.parentElement.matches(':focus-within') &&
    getComputedStyle(input.parentElement).boxShadow !== unfocused,'input focus ring');
  prose.classList.remove('typing');
  TavernFailureUI.record({chatId:chat.id,id:'layout',phase:'response',receivedText:'未完成片段'.repeat(30)},Error('测试错误'));
  renderTavernMessages();
  const error = $('.msg-request-error');
  check(error?.getAttribute('role') === 'alert','request error not separated from story');
  error.querySelector('details').open = true;
  fits('.msg-request-error,.msg-request-error pre');
  TavernFailureUI.clear(chat.id);
  Theme.set('light');
  const views = mapFirst ? ['worldmap','studio'] : ['studio','worldmap'];
  for (const name of [...views,'summary','personnel','quests','beauties','tavern']) {
    await switchGameView(name);
    const current = name === 'beauties' ? 'flames' : name;
    if (name === 'worldmap') await WorldMapUI.mount($('#game-view-worldmap'));
    await settle();
    check($('.game-subview.active').id === 'game-view-' + current, name + ' navigation');
    check([...document.querySelectorAll('.game-subview')].filter(n => n.offsetWidth).length === 1,'background page visible');
    fits('#game-main,.game-subview.active');
    if (name === 'worldmap') {
      fits('.world-navigation-bar,.world-map-tools,.world-workspace,.world-map-frame');
      const tiny = width <= 539 && height <= 520;
      if (tiny) {
        $('.world-return-map').click();
        check($('.world-return-map').getAttribute('aria-expanded') === 'true','compact destinations did not expand');
        fits('.world-scenes,.world-side,.world-search');
        targets('.world-scenes button,.world-scenes select');
        $('.world-return-map').click();
      } else fits('.world-scenes');
      targets('.world-map-tools button');
      check($('.world-map-tools').offsetHeight < 76,'map toolbar wrapped');
      if (width <= 700) {
        const side = $('.world-side'), sideStyle = getComputedStyle(side);
        check(sideStyle.position === 'sticky','mobile details should be a sticky bottom panel');
        check(sideStyle.overflowY === 'auto','mobile details should scroll internally');
        check(sideStyle.maxHeight !== 'none','mobile details should have a bounded height');
        check($('.world-return-map').offsetHeight >= 44,'mobile return control is too small');
      }
      const toggle = $('.world-travel-toggle');
      if (toggle.getAttribute('aria-expanded') === 'true') toggle.click();
      check($('.world-canvas').offsetHeight >= 240,'map collapsed '+['masthead','workspace','feedback','stage','canvas','side'].map(k=>k+'='+$('.world-'+k).offsetHeight).join(' '));
      toggle.click();
      await settle();
      check($('#world-travel-controls').offsetHeight > 0 && $('.world-canvas').offsetHeight >= 240,'travel controls displaced map');
      toggle.click();
    }
    if (name === 'studio') targets('.res-proposal .res-text-button');
    if (name === 'summary') fits('.summary-container,.summary-tabs,.summary-body');
    if (name === 'personnel') fits('.people-book,.people-toolbar');
    if (name === 'beauties') fits('.beauty-atlas');
  }
  openSettings();
  for (const name of ['core','lorebook','presets']) {
    switchSettingsTab(name);
    await settle();
    fits('#settings-panel,#settings-body');
    targets('.settings-tab-btn,.settings-close-btn');
  }
  closeSettings();
  openSaveManager();
  await settle();
  fits('.modal-content,.save-library,.save-library-grid');
  targets('.save-library .save-action-btn,.modal-close');
  $('.modal-close').click();
  return true;
}

module.exports = async ({a,send,until}) => {
  const mapFirst = process.argv.includes('--map-first');
  const sizes = [[390,844],[320,480],[600,920],[768,1024],[844,390],[876,889],[1024,768],[1051,889],[1440,900],[2560,1080]];
  await send('Page.bringToFront',{},a.sessionId);
  await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]},a.sessionId);
  for (const [width,height] of sizes) {
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false},a.sessionId);
    assert.equal(await a.run('('+exercise.toString()+')('+[width,height,mapFirst].join(',')+')'),true);
    await until(()=>a.run('!document.getElementById("settings-panel") && !document.querySelector(".modal-overlay")'),'settings close');
  }
  console.log('Passed: '+sizes.length+' responsive layouts, two themes, reduced motion, '+(mapFirst?'map':'residence')+' first');
};
