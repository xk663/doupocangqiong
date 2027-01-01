'use strict';
// Touch layouts against an isolated origin. Optionally pass a built release directory.
const assert = require('node:assert/strict');
const {once} = require('node:events');
const path = require('node:path');
const {chromium, firefox} = require('playwright');
const {createServer} = require('../tools/serve.cjs');

async function geometry(page, selector) {
  return page.locator(selector).evaluate(el => {
    const {left, right, top, bottom, width, height} = el.getBoundingClientRect();
    const viewport = window.visualViewport;
    const hit = document.elementFromPoint(left + width / 2, top + height / 2);
    return {
      width, height, top, bottom, spill: el.scrollWidth - el.clientWidth, hit: hit?.id || hit?.className,
      visible: left >= -1 && right <= innerWidth + 1 && top >= viewport.offsetTop - 1 &&
        bottom <= viewport.offsetTop + viewport.height + 1 && el.contains(hit)
    };
  });
}

async function reachable(page, ...selectors) {
  for (const selector of selectors) {
    const rect = await geometry(page, selector);
    assert.ok(rect.visible && Math.min(rect.height,rect.width) >= 43.99,
      selector+' is clipped, covered or too small at '+JSON.stringify(page.viewportSize())+' '+JSON.stringify(rect));
  }
}

async function fits(page, ...selectors) {
  for (const selector of selectors) {
    const {width, spill} = await geometry(page, selector);
    assert.ok(width > 0 && spill <= 1, selector+' width '+width+', horizontal overflow '+spill);
  }
}

async function keyboard(page, height, offsetTop=0) {
  // A real resize would change the layout viewport too, concealing overlay-keyboard bugs.
  await page.evaluate(async ({height, offsetTop}) => {
    for (const [key, value] of Object.entries({height, offsetTop})) {
      if (height) Object.defineProperty(visualViewport,key,{value,configurable:true});
      else delete visualViewport[key];
    }
    visualViewport.dispatchEvent(new Event('resize'));
    visualViewport.dispatchEvent(new Event('scroll'));
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  }, {height,offsetTop});
  assert.equal(await page.evaluate(() => document.body.classList.contains('keyboard-active')),!!height);
}

async function entry(page, height) {
  await reachable(page,'#btn-new-game','#btn-continue','#btn-settings','#btn-saves','#btn-about','#btn-changelog','.title-motion-toggle');
  await page.tap('#btn-new-game');
  await page.evaluate(() => FeatureModules.ensureShared('birthplaces'));
  await reachable(page,'.creation-rail-back','#creation-next');
  assert.ok((await geometry(page,'#creation-content')).height >= 155,'creation content is too short');
  const chapters=await page.locator('#creation-steps button').evaluateAll(nodes=>nodes.map(n=>n.dataset.chapter));
  for (const chapter of chapters) {
    await page.evaluate(id=>CreationUI.go(id,true),chapter);
    await fits(page,'#creation-content','#creation-steps','#creation-nav');
    await reachable(page,'#creation-steps [aria-current=step]','#creation-next');
  }
  await page.evaluate(()=>CreationUI.go('destiny',true));
  await page.tap('#input-name');
  await keyboard(page,height,20);
  await reachable(page,'#input-name','#creation-next');
  await page.locator('#input-name').fill('山行客');
  await keyboard(page,0);
  await page.tap('.creation-rail-back');
  await page.tap('#btn-saves');
  await page.locator('.modal-overlay.show').waitFor();
  await page.tap('.save-new-options summary');
  await page.tap('#save-new-note');
  await keyboard(page,height,24);
  await reachable(page,'#save-new-note','.modal-close');
  await keyboard(page,0);
  await page.locator('.save-library').evaluate(el=>{ el.scrollTop=el.scrollHeight; });
  await fits(page,'.modal-content','.save-library','.save-library-toolbar');
  await reachable(page,'.modal-close');
  await page.tap('.modal-close');
  await page.locator('.modal-overlay').waitFor({state:'detached'});
}

async function game(page) {
  await page.evaluate(async () => {
    GameState.phase='game';
    GameState.player.name='山行客';
    GameState.player.race='人族';
    showView('view-game');
    initGameWorld();
    if(!getActiveChat())await createNewTavernChat();
    getActiveChat().messages=[{role:'assistant',content:'暮色渐沉，远处灯火初明。少年沿着石阶，一步步走向山门。\n\n'.repeat(12)}];
    renderTavernMessages();
  });
}

async function navigation(page, width) {
  if(width<500){
    await reachable(page,'#sidebar-tavern','#sidebar-worldmap','#sidebar-studio','#sidebar-personnel','#sidebar-more');
    await page.tap('#sidebar-more');
    await reachable(page,'#sidebar-summary','#sidebar-flames','#sidebar-quests','#sidebar-save','#sidebar-settings','#sidebar-return');
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(()=>document.activeElement.id),'sidebar-more');
    await page.tap('#sidebar-more');
    // In short landscape layouts the menu drops down over the middle of the page.
    const bounds=await page.locator('#tavern-messages').boundingBox();
    const panel=await page.locator('#sidebar-more-panel').boundingBox();
    const outside=panel.y>bounds.y?bounds.y+16:bounds.y+bounds.height-16;
    await page.touchscreen.tap(width/2,outside);
    assert.equal(await page.locator('#sidebar-more').getAttribute('aria-expanded'),'false');
    await page.tap('#sidebar-more');
    await page.tap('#sidebar-quests');
    await page.locator('#game-view-quests.active').waitFor();
    assert.equal(await page.locator('#sidebar-quests').getAttribute('aria-current'),'page');
    await page.tap('#sidebar-tavern');
    await page.tap('#sidebar-more');
  }
  await page.tap('#sidebar-settings');
  await page.tap('[data-core-page=connection]');
  await page.tap('[onclick="ApiSettings.add()"]');
  await reachable(page,'[data-field=url]');
  await keyboard(page,page.viewportSize().height>=480?240:170,30);
  await reachable(page,'[data-field=url]','.settings-close-btn');
  await fits(page,'#settings-body','.core-types');
  await keyboard(page,0);
  await page.tap('.settings-close-btn');
  await page.locator('#settings-panel').waitFor({state:'detached'});
  if(width<500)assert.equal(await page.evaluate(()=>document.activeElement.id),'sidebar-more');
}

async function chat(page, width, height) {
  await page.evaluate(()=>{
    document.getElementById('tavern-map-proposal').hidden=false;
    document.getElementById('tavern-rewind-label').textContent='回溯 · 100';
  });
  await fits(page,'#game-sidebar','#game-main','.tavern-tools','#tavern-messages');
  await reachable(page,'#tavern-send-btn','#tavern-input','#tavern-map-proposal','#tavern-rewind-btn');
  const messages = await geometry(page,'#tavern-messages');
  assert.ok(messages.height >= (page.viewportSize().height>=480?240:145),'message height '+messages.height);
  const list=page.locator('#tavern-messages');
  await list.evaluate(el=>el.scrollTo({top:el.scrollHeight,behavior:'instant'}));
  await page.tap('#tavern-input');
  await page.locator('#tavern-input').fill('走向山门。');
  if(width===390){
    // Some keyboards resize the document, even across the landscape breakpoint.
    const original=page.viewportSize();
    await page.setViewportSize({width,height:330});
    await page.waitForFunction(()=>document.body.classList.contains('keyboard-active'));
    await reachable(page,'#tavern-input','#tavern-send-btn');
    await page.setViewportSize(original);
    await page.waitForFunction(()=>!document.body.classList.contains('keyboard-active'));
    await reachable(page,'#sidebar-more');
  }
  await keyboard(page,height);
  assert.ok(await list.evaluate(el=>el.scrollHeight-el.clientHeight-el.scrollTop<=1),'lost latest message');
  await reachable(page,'#tavern-input','#tavern-send-btn');
  await list.evaluate(el=>el.scrollTo({top:60,behavior:'instant'}));
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  await keyboard(page,height-12,46);
  assert.ok(await list.evaluate(el=>Math.abs(el.scrollTop-60)<=2),'moved while reading earlier messages');
  await keyboard(page,height,46);
  await reachable(page,'#tavern-input','#tavern-send-btn');
  await page.tap('#tavern-send-btn');
  await page.waitForFunction(()=>document.querySelector('#tavern-connection span').textContent.includes('尚未发送'));
  assert.equal(await page.inputValue('#tavern-input'),'走向山门。');
  await keyboard(page,0);
  await reachable(page,'#sidebar-worldmap','#tavern-send-btn');
}

async function mapSearch(page, width, height) {
  await page.tap('#sidebar-worldmap');
  await page.locator('.world-atlas').waitFor();
  await page.tap(width<540?'.world-return-map':'[data-map-action=show-location]');
  await page.tap('.world-search input');
  await keyboard(page,height,42);
  await reachable(page,'.world-search input');
  const place=await page.locator('.world-place-list button').first().evaluate(button=>button.firstChild.textContent.trim());
  await page.locator('.world-search input').fill(place);
  await reachable(page,'.world-place-list button:first-child');
  await page.tap('.world-place-list button:first-child');
  await keyboard(page,0);
  await reachable(page,'#sidebar-tavern');
}

async function exercise(engine, url, width, height, visibleHeight) {
  const browser=await engine.launch();
  try {
    const page=await browser.newPage({viewport:{width,height},isMobile:engine===chromium,hasTouch:true,reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.setDefaultTimeout(6000);
    await page.goto(url);
    await page.waitForFunction(()=>typeof tavernState!=='undefined' && !tavernState.isLoading && db && !initializeGamePage.pending && GameStore.canWrite());
    await page.evaluate(()=>document.fonts.ready);
    await entry(page,visibleHeight);
    await game(page);
    await navigation(page,width);
    await chat(page,width,visibleHeight);
    await mapSearch(page,width,visibleHeight);
    assert.deepEqual(errors,[]);
    console.log(engine.name(),width+'x'+height,'passed');
  } finally {await browser.close();}
}

async function main(){
  const root=process.argv[2]?path.resolve(process.argv[2]):path.resolve(__dirname,'..');
  const server=createServer({root,enableRelay:false});
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  try {
    const url='http://127.0.0.1:'+server.address().port+'/';
    for(const engine of [chromium,firefox]){
      for(const size of [[320,480,240],[390,844,465],[480,320,170],[568,320,170],[844,390,190]]){
        await exercise(engine,url,...size);
      }
    }
  } finally {server.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
