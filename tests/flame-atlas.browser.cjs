// node tests/flame-atlas.browser.cjs [local URL] [screenshot directory]
'use strict';
const {chromium,firefox} = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const {once} = require('node:events');
const {createServer} = require('../tools/serve.cjs');
const [, , origin, output] = process.argv;

async function shot(page, name) {
  if (!output) return;
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].filter(img => img.currentSrc && img.complete && img.naturalWidth).map(img => img.decode()));
  });
  await page.screenshot({path:path.join(output,name+'.png'),animations:'disabled'});
}

async function fits(page) {
  const spills = await page.evaluate(() =>
    [...document.querySelectorAll('#fire-atlas, .fire-layout, .fire-index, .fire-tools, #fire-list, .fire-row, .fire-detail, .fire-tabs, .fire-panel, #fire-viewer')]
      .filter(el => el.clientWidth && el.scrollWidth > el.clientWidth+1)
      .map(el => [el.id || el.className,el.clientWidth,el.scrollWidth]));
  assert.deepEqual(spills,[],JSON.stringify(page.viewportSize()));
}

async function select(page, rank) {
  const row = page.locator('.fire-row[data-rank="'+rank+'"]');
  const name = await row.locator('strong').innerText();
  await row.click();
  assert.equal(await page.locator('#fire-name').textContent(),name);
  assert.equal(await page.locator('.fire-art').getAttribute('src'),'assets/images/flames/flame-'+String(rank).padStart(2,'0')+'.webp');
  await page.locator('.fire-plate.art-ready').waitFor();
  await fits(page);
}

async function inspect(page, key) {
  const before = await page.locator('#fire-atlas').evaluate(el=>el.scrollTop);
  if(key) await page.locator('.fire-showcase').click({position:{x:24,y:26}});
  else await page.locator('.fire-inspect').click();
  await page.locator('#fire-viewer[open]').waitFor();
  await page.locator('#fire-viewer img').evaluate(el=>el.decode());
  assert.equal(await page.locator('#fire-viewer img').evaluate(el=>getComputedStyle(el).objectFit),'contain');
  await fits(page);
  if (key) await page.keyboard.press('Escape');
  else await page.getByRole('button',{name:'关闭鉴赏'}).click();
  await page.waitForFunction(()=>document.activeElement?.classList.contains('fire-inspect'));
  assert.equal(await page.locator('#fire-atlas').evaluate(el=>el.scrollTop),before);
}

async function fixture(page,url) {
  await page.route('**/flame-12.webp',route=>route.abort());
  await page.goto(url+'/tests/fixtures/flames.html');
  await page.locator('.fire-plate.art-ready').waitFor();
  await page.waitForFunction(()=>window.flameFrames.size>=16,undefined,{timeout:9000});
  const cells = await page.evaluate(()=>Array.from(window.flameFrames).sort());
  assert.deepEqual(cells,Array.from({length:16},(_,i)=>[i%4*408,Math.floor(i/4)*304].join(',')).sort());
  const original = await page.evaluate(()=>JSON.stringify(GameState.player));
  assert.equal(await page.locator('.fire-row').count(),23);
  assert.equal(await page.locator('#fire-name').innerText(),'青莲地心火');
  const effects = {1:'spectrum',2:'void',3:'lotus',11:'frost',19:'jade'};
  for (const [rank, effect] of Object.entries(effects)) {
    await select(page,rank);
    assert.equal(await page.locator('flame-light').count(),1);
    assert.equal(await page.locator('flame-light').getAttribute('effect'),effect);
    await page.waitForFunction(()=>window.paintCount>1);
  }
  const count = () => page.evaluate(()=>window.paintCount);
  const paused = async () => {
    await page.waitForTimeout(120);
    const value = await count();
    await page.waitForTimeout(160);
    assert.equal(await count(), value);
  };
  await page.emulateMedia({reducedMotion:'reduce'});
  await paused();
  assert.equal(await page.locator('flame-light').isVisible(),false);
  const before = await count();
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.waitForFunction(n=>window.paintCount>n,before);
  await page.locator('#fire-tab-lore').focus();
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.locator('#fire-tab-trail').getAttribute('aria-selected'),'true');
  await inspect(page,true);
  await inspect(page,false);
  await page.locator('#fire-filter').selectOption('known');
  assert.equal(await page.locator('.fire-row').count(),1);
  assert.match(await page.locator('#fire-panel-trail').innerText(),/石漠城/);
  await page.locator('#fire-filter').selectOption('supplement');
  assert.deepEqual(await page.locator('.fire-row').evaluateAll(rows=>rows.map(el=>el.dataset.rank)),['18','20','21']);
  for (const rank of [18,20,21]) {
    await select(page,rank);
    await page.locator('#fire-tab-lore').click();
    assert.match(await page.locator('#fire-panel-lore').innerText(),/项目补充/);
    assert.doesNotMatch(await page.locator('#fire-panel-trail').innerText(),/石漠城/);
  }
  await page.locator('#fire-search').fill('幽冥');
  assert.equal(await page.locator('#fire-name').innerText(),'幽冥毒火');
  await page.locator('#fire-search').fill('无此火');
  assert.equal(await page.locator('#fire-name,flame-light').count(),0);
  await page.locator('.fire-reset').click();
  await page.locator('#fire-filter').selectOption('owned');
  assert.equal(await page.locator('.fire-row').count(),0);
  assert.equal(await page.evaluate(()=>JSON.stringify(GameState.player)),original);
  await page.evaluate(()=>{
    GameState.player.flameChronicle.records[11] = {stage:'owned',holder:GameState.player.name,events:[
      {kind:'fusion',time:'三月',source:'confirmed',evidence:'测试旅人尝试将骨灵冷火与其他火种融合。'},
      {kind:'refine',time:'二月',source:'confirmed',evidence:'测试旅人已成功收服骨灵冷火。'}
    ]};
    FlameUI.render();
  });
  assert.equal(await page.locator('.fire-row').count(),1);
  assert.equal(await page.locator('#fire-name').innerText(),'骨灵冷火');
  assert.match(await page.locator('.fire-total').innerText(),/已收服\s*1/);
  await page.locator('#fire-tab-fusion').click();
  assert.match(await page.locator('#fire-panel-fusion').innerText(),/尝试将骨灵冷火/);
  await page.locator('#fire-filter').selectOption('all');
  await select(page,19);
  await page.locator('#fire-tab-trail').click();
  await page.locator('button[data-node="shimo"]').first().click();
  await page.waitForFunction(()=>document.getElementById('status').textContent.includes('没有执行移动'));
  await paused();
  await page.evaluate(()=>switchGameView('flames'));
  await page.locator('.fire-row[data-rank="12"]').click();
  await page.locator('.art-missing .fire-emblem').waitFor();
  assert.ok(!await page.locator('.fire-inspect').isVisible());
  console.log('PASS fixture / filters, known node, fallback, keyboard, motion and read-only browsing');
}

async function game(page,url,mobile) {
  await page.goto(url);
  await page.waitForFunction(()=>typeof tavernState!=='undefined' && !tavernState.isLoading && db && !initializeGamePage.pending && GameStore.canWrite());
  await page.evaluate(async()=>{
    GameState.phase='game';
    Object.assign(GameState.player,{name:'山行客',race:'human',realm:'斗者 · 一星',skills:[{name:'吐纳术'}],inventory:[{name:'回气丹'}]});
    showView('view-game');
    await initGameWorld();
    if(!getActiveChat()) await createNewTavernChat();
  });
  async function openAtlas() {
    if (await page.locator('#sidebar-more').isVisible()) await page.click('#sidebar-more');
    await page.click('#sidebar-flames');
    await page.locator('#game-view-flames.active #fire-atlas').waitFor();
  }
  await openAtlas();
  await fits(page);
  const original = await page.evaluate(()=>JSON.stringify(GameState.player));
  if (mobile) {
    await shot(page,'phone-list');
    await page.locator('#fire-filter').selectOption('canon');
    await page.locator('#fire-search').fill('火');
    // Wait for the filtered row to settle after Firefox scrolls to the search caret.
    await page.locator('#fire-search').blur();
    const row = page.locator('.fire-row[data-rank="19"]');
    await row.scrollIntoViewIfNeeded();
    const top = await page.locator('#fire-atlas').evaluate(el=>el.scrollTop);
    assert.ok(top>0);
    await select(page,19);
    await shot(page,'phone-detail');
    await inspect(page,true);
    await page.click('.fire-back');
    assert.equal(await page.locator('#fire-atlas').evaluate(el=>el.scrollTop),top);
    assert.equal(await page.inputValue('#fire-search'),'火');
    assert.equal(await page.inputValue('#fire-filter'),'canon');
    await select(page,19);
  } else {
    await page.locator('.fire-plate.art-ready').waitFor();
    await shot(page,'desktop');
    for (const rank of [1,2,3,19]) {
      await select(page,rank);
      await shot(page,'rank-'+rank);
    }
    await page.locator('.ranking-tabs button').last().click();
    await page.locator('.beauty-atlas').waitFor();
    await page.locator('.ranking-tabs button').first().click();
    for (const width of [1024,820,768,701,651]) {
      await page.setViewportSize({width,height:956});
      await fits(page);
      if(width===768)await shot(page,'tablet');
    }
    await page.setViewportSize({width:1440,height:900});
    await page.locator('#fire-tab-refine').click();
    assert.match(await page.locator('#fire-panel-refine').innerText(),/吐纳术/);
    await page.locator('#fire-tab-fusion').click();
    await inspect(page,false);
    assert.equal(await page.locator('#fire-tab-fusion').getAttribute('aria-selected'),'true');
  }
  assert.equal(await page.evaluate(()=>JSON.stringify(GameState.player)),original);
  await page.click('#fire-tab-trail');
  for (const label of ['翻查守井人','翻查驼队','翻查旧窑','井底藏着','两处可能']) {
    await page.locator('#fire-panel-trail button').filter({hasText:label}).click();
    assert.ok(await page.locator('#fire-panel-trail').isVisible());
    assert.equal(await page.locator('#fire-name').textContent(),'青莲地心火');
    await fits(page);
  }
  assert.equal(await page.evaluate(()=>GameState.player.flameCase.answer),2);
  assert.deepEqual(await page.evaluate(()=>GameState.player.flameCase.seen),[0,1,2]);
  const carry = page.locator('#fire-panel-trail button').filter({hasText:'带入正文'});
  await carry.scrollIntoViewIfNeeded();
  if (mobile) await shot(page,'phone-case');
  await page.evaluate(()=>document.getElementById('tavern-input').value='已有草稿');
  await carry.click();
  assert.equal(await page.inputValue('#tavern-input'),'已有草稿');
  assert.ok(await carry.isVisible());
  await page.evaluate(()=>document.getElementById('tavern-input').value='');
  await carry.click();
  assert.match(await page.inputValue('#tavern-input'),/沙井青光/);
  await page.fill('#tavern-input','');
  await openAtlas();
  assert.ok(await page.locator('#fire-panel-trail').isVisible());
  await page.locator('#fire-panel-trail .fire-actions button').filter({hasText:'询问线索'}).click();
  assert.match(await page.inputValue('#tavern-input'),/青莲地心火/);
  assert.ok(await page.locator('#game-view-tavern.active').isVisible());
  console.log('PASS game / '+(mobile?'mobile':'desktop + tablet')+' / notebook persistence, read-only browsing, existing draft and unsent action');
}

async function run() {
  const server = origin ? null : createServer({enableRelay:false});
  if (server) {
    server.listen(0,'127.0.0.1');
    await once(server,'listening');
  }
  const url = origin || 'http://127.0.0.1:'+server.address().port;
  const engine = process.env.FLAME_BROWSER === 'firefox' ? firefox : chromium;
  const browser = await engine.launch();
  try {
    for(const test of ['fixture','desktop','phone']) {
      const mobile = test==='phone', errors=[];
      const page = await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1440,height:900},hasTouch:mobile});
      page.setDefaultTimeout(5500);
      page.on('pageerror',error=>{errors.push(error.message);console.error(error.message);});
      await page.route('**/*', route => {
        if (route.request().url().startsWith(url+'/') && route.request().method()==='GET') return route.continue();
        errors.push(route.request().method()+' blocked');
        return route.abort();
      });
      await page.addInitScript(()=>{
        window.paintCount=0;
        window.flameFrames=new Set();
        const draw=CanvasRenderingContext2D.prototype.drawImage;
        CanvasRenderingContext2D.prototype.drawImage=function(image,...args) {
          if(this.canvas.parentElement?.localName==='flame-light' && image.src?.endsWith('/motion/jade.webp')) {
            window.flameFrames.add(args.slice(0,2).join(','));
          }
          return draw.call(this,image,...args);
        };
        const clear=CanvasRenderingContext2D.prototype.clearRect;
        CanvasRenderingContext2D.prototype.clearRect=function(...args) {
          if(this.canvas.parentElement?.localName==='flame-light') window.paintCount++;
          return clear.apply(this,args);
        };
      });
      try {
        if(test==='fixture')await fixture(page,url);
        else await game(page,url,mobile);
        assert.deepEqual(errors,[]);
      } catch(error) {
        console.error(test,await page.locator('body').innerText().then(text=>text.slice(-430)));
        throw error;
      } finally { await page.close(); }
    }
  } finally { await browser.close(); server?.close(); }
}
run().catch(error=>{console.error(error); process.exitCode=1;});
