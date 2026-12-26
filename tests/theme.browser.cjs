'use strict';
// Reuse the isolated writer and navigate its read-only peer to the standalone map.
const assert = require('node:assert/strict');

module.exports = async ({a, b, send, until, url}) => {
  const system = (tab, value) => send('Emulation.setEmulatedMedia', {features:[
    {name:'prefers-color-scheme',value}, {name:'prefers-reduced-motion',value:'reduce'}
  ]}, tab.sessionId);
  function state() {
    const root = document.documentElement;
    const bars = [...document.querySelectorAll('meta[name="theme-color"]')];
    return [Theme.current(),Theme.effective(),getComputedStyle(root).colorScheme,
      getComputedStyle(root).getPropertyValue('--paper-0').trim(),
      bars.find(m => !m.media || matchMedia(m.media).matches)?.content];
  }
  async function check(tab, choice, value) {
    await until(() => tab.run('Theme.current()==="' + choice + '" && Theme.effective()==="' + value + '"'),
      choice + ' resolving to ' + value);
    const night = value === 'night', paper = night ? '#13151b' : '#f3f0e9';
    assert.deepEqual(await tab.run('('+state.toString()+')()'),[choice,value,night?'dark':'light',paper,paper]);
  }
  const ready = () => until(() => b.run(
    '!!document.querySelector("#world-demo-root .world-canvas[data-actor-error=false][data-actor-loading=false]")'
  ), 'standalone atlas');
  await system(a,'light');
  await system(b,'light');
  await a.run("Theme.set('night');openSettings();switchSettingsTab('core')");
  await send('Page.navigate',{url:url+'map.html?practice=1&mapRenderer=lightweight'},b.sessionId);
  await ready();
  await check(a,'night','night');
  await check(b,'night','night');
  assert.equal(await b.run("getComputedStyle(document.querySelector('.world-atlas')).backgroundColor"),'rgb(19, 21, 27)');
  await b.run("window.terrain = document.querySelector('.world-fallback > img');" +
    "window.talkButton = document.querySelector('[data-map-action=llm]:enabled'); talkButton.focus(); talkButton.click()");
  assert.equal(await b.run("document.activeElement.matches('#demo-talk textarea') && !!document.activeElement.value"),true);
  await a.run("setThemeChoice('light')");
  await check(b,'light','light');
  assert.equal(await b.run("getComputedStyle(document.activeElement).backgroundColor"),'rgb(255, 253, 250)');
  // Chromium defers media change events for hidden pages. Emulate the system
  // switch on the visible map and let it paint before changing it back.
  await send('Page.bringToFront',{},b.sessionId);
  await system(b,'dark');
  await b.run('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))');
  await check(b,'light','light');
  await b.run("Theme.set('auto')");
  await check(b,'auto','night');
  await check(a,'auto','light');
  assert.equal(await a.run("document.querySelector('[data-theme-choice][aria-pressed=true]').dataset.themeChoice"),'auto');
  await system(b,'light');
  await check(b,'auto','light');
  await b.run("document.getElementById('demo-talk-close').click()");
  assert.equal(await b.run("document.activeElement === talkButton && terrain && terrain === document.querySelector('.world-fallback > img')"),true);
  assert.equal(await b.run("['doupo-world-demo-v1','doupo-world-practice-v1'].every(key=>localStorage.getItem(key)===null)"),true);
  await a.run("setThemeChoice('night')");
  await check(b,'night','night');
  await send('Page.navigate',{url:url+'map.html?mapRenderer=lightweight'},b.sessionId);
  await until(()=>b.run("!location.search.includes('practice') && !!document.querySelector('#world-demo-root .world-atlas')"),'regular map');
  await ready();
  await check(b,'night','night');
  await a.run("localStorage.removeItem('doupo_theme')");
  await check(b,'auto','light');
  console.log('Passed: map, practice and game share the reading theme, focus and save boundaries');
};
