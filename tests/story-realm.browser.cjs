// Run an isolated local preview. No external model calls.
'use strict';
const assert = require('node:assert/strict');
const {once} = require('node:events');
const path = require('node:path');
const {chromium, firefox} = require('playwright');
const {createServer} = require('../tools/serve.cjs');
const retired = /自由叙事|规则修炼|修炼模式|去修行概要切换|修炼两小时|本段进展|境界怎么提升|使用历练/;
const oldIntro = '【角色档案】\n姓名：云舟\n天赋词条：先天道体：规则修炼进展 +30%。；心明眼亮\n斗气属性：火\n修炼境界：斗者·一星';

async function checkCommission(page, width, go, inspect) {
  const draft='我还想向师父请教吐纳的诀窍。';
  const input=page.locator('#tavern-input');
  const state=()=>page.evaluate(()=>({
    realm:GameState.player.realm, xp:GameState.player.cultivation.xp,
    progress:GameState.player.cultivation.progress, gold:Economy.gold,
    messages:getActiveChat().messages.length, awards:GameState.player.cultivation.awards.length
  }));
  const quests=page.locator('#game-view-quests.active');
  const board=quests.locator('#wutan-journey-panel');
  const list=quests.locator('.quest-ledger');
  const action=(type,choice)=>board.locator('[data-wutan-action="'+type+'"]'+(choice?'[data-choice="'+choice+'"]':'')).click();
  await go('tavern');
  await input.fill(draft);
  const before=await state();
  await go('quests');
  assert.equal(await quests.locator('.quest-ledger,.quest-counts').count(),0);
  await action('accept');
  await inspect('accepted','#game-view-quests .journal-page');
  const active=await quests.innerText();
  await go('summary');
  await page.evaluate(()=>switchSummaryTab('basic'));
  await inspect('goal','.summary-dashboard');
  assert.match(await page.locator('.sum-goal').innerText(),/药箱错签[\s\S]*已登记，尚未调查/);
  const summary=page.locator('.summary-dashboard');
  const links=summary.getByRole('button',{name:/任务|药箱错签/});
  console.log('commission',width,active.match(/进行中/g)?.length,await links.allTextContents());
  assert.equal(await links.count(),1);
  await summary.getByRole('button',{name:/干粮与水囊.*拟为草稿/}).click();
  await page.getByText(/聊天中已有草稿/).first().waitFor();
  assert.equal(await input.inputValue(),draft);
  await links.click();
  await board.waitFor({state:'visible'});
  assert.equal(await input.inputValue(),draft);
  assert.deepEqual(await state(),before);
  assert.equal(active.match(/进行中/g)?.length,1);
  if(width===390){
    await quests.getByRole('button',{name:/1\s*进行中/}).click();
    await page.waitForFunction(()=>document.activeElement.id==='quest-active' &&
      document.querySelector('.quest-ledger').getBoundingClientRect().top < innerHeight);
  }else{
    assert.match(await list.innerText(),/进行中\s*1/);
    await list.scrollIntoViewIfNeeded();
  }
  await inspect('active-list','#game-view-quests .quest-ledger');
  await list.getByRole('button',{name:/办理乌坦委托/}).click();
  await page.waitForFunction(()=>document.querySelector('#wutan-journey-panel').getBoundingClientRect().top>=0);
  const inView=await board.evaluate(el=>{
    const viewport=el.closest('.journal-page').getBoundingClientRect();
    return ['h3','[data-choice="patient"]'].every(selector=>{
      const rect=el.querySelector(selector).getBoundingClientRect();
      return rect.top>=viewport.top && rect.bottom<=viewport.bottom;
    });
  });
  assert.equal(inView,true);
  await action('prepare','patient');
  await action('resolve','verify');
  assert.match(await list.innerText(),/报酬尚未领取/);
  assert.deepEqual(await state(),before);
  await action('claim');
  await inspect('claimed','#game-view-quests .journal-page');
  assert.match(await quests.locator('.quest-counts').innerText(),/进行中\s*0/);
  assert.match(await list.innerText(),/已完成\s*1[\s\S]*报酬已结清/);
  assert.equal(await board.locator('[data-wutan-action="claim"]').count(),0);
  await go('summary');
  assert.equal(await summary.getByRole('button',{name:/查看任务/}).count(),1);
  assert.equal(await page.locator('.sum-goal').count(),0);
  await go('tavern');
  assert.equal(await input.inputValue(),draft);
  assert.deepEqual(await state(),{...before,xp:before.xp+6,gold:before.gold+10,awards:before.awards+1});
  await input.fill('');
  await go('summary');
  await summary.getByRole('button',{name:/干粮与水囊.*拟为草稿/}).click();
  await input.waitFor({state:'visible'});
  assert.equal(await input.inputValue(),'出行前检查干粮与水囊');
}

async function check(browser, width, url) {
  const page = await browser.newPage({viewport:{width, height:840}, reducedMotion:'reduce'});
  const problems = [], requests = [], views = {};
  const reply = (value, evidence, body=evidence) => '<maintext>' + body + '</maintext><summary_updates>' +
    JSON.stringify([{field:'realm',value,evidence}]) + '</summary_updates>';
  const responses = [
    reply('斗师','你的斗气境界可能达到斗师。'),
    reply('斗圣','你突破至斗圣，便能开辟空间。','若你突破至斗圣，便能开辟空间。'),
    reply('斗尊','你突破至斗尊，随即发现这只是幻觉。'),
    reply('斗师','你的斗气境界已稳固在斗师。','斗气宛若潮水般奔涌，你的斗气境界已稳固在斗师。')
  ];
  page.on('pageerror', error => problems.push(error.message));
  page.setDefaultTimeout(8500);
  await page.route('**/*', route => {
    const request = route.request();
    if (!request.url().startsWith(url)) return route.abort();
    if (request.method() === 'GET') return route.continue();
    if (!request.url().endsWith('/v1/chat/completions')) return route.abort();
    requests.push(JSON.stringify(request.postDataJSON().messages));
    return route.fulfill({json:{choices:[{message:{content:responses.shift()},finish_reason:'stop'}]}});
  });
  const ready = () => page.waitForFunction(() => typeof tavernState !== 'undefined' &&
    !tavernState.isLoading && db && !initializeGamePage.pending && GameStore.canWrite());
  const read = () => page.evaluate(() => ({
    realm:GameState.player.realm, ledger:GameState.player.cultivation, gold:Economy.gold, time:GameTime
  }));
  async function inspect(name, selector) {
    const target = page.locator(selector);
    await target.waitFor({state:'visible'});
    await page.evaluate(() => document.fonts.ready);
    views[name] = (await target.innerText()).match(retired)?.[0] || null;
    const spill = await target.evaluate(el => el.scrollWidth - el.clientWidth);
    if (spill > 1) problems.push(name + ' overflow ' + spill);
    if (process.env.REALM_SHOTS) {
      const bounds = await target.boundingBox();
      const x = Math.max(0,bounds.x), y = Math.max(0,bounds.y);
      await page.screenshot({path:path.join(process.env.REALM_SHOTS,browser.browserType().name()+'-'+width+'-'+name+'.png'),
        animations:'disabled',clip:{x,y,width:Math.min(bounds.width,width-x),height:Math.min(bounds.height,520,840-y)}});
    }
  }
  try {
    await page.goto(url);
    await ready();
    await page.evaluate(async () => {
      startNewGame();
      await FeatureModules.ensureShared('birthplaces');
      CreationUI.field('name','云舟');
      CreationUI.field('age','19');
      CreationUI.pick('gender','male');
      CreationUI.difficulty('normal');
      CreationUI.preset('balanced');
      CreationUI.go('talent');
      CreationUI.talentFilter('epic');
      CreationUI.talent('e2');
      CreationUI.pick('bodyId','damaged_meridians');
      CreationUI.trait('restless_mind');
    });
    await page.locator('#creation-effect-summary').scrollIntoViewIfNeeded();
    await inspect('creation','#creation-effect-summary');
    assert.doesNotMatch(await page.locator('#creation-content').innerText(),retired);
    assert.match(await page.locator('#creation-content').innerText(),/天生亲和天地斗气/);
    await page.reload();
    await ready();
    await page.evaluate(async intro => {
      GameState.phase='game';
      Object.assign(GameState.player,{name:'云舟',race:'human',realm:'斗者·一星',
        history:[{source:'cultivation',text:'已启用规则修炼，现有境界与资源保持不变。'},
          {source:'cultivation',text:'突破完成：斗之气·九段 → 斗者·一星。'}],
        cultivation:{mode:'rules',xp:9,progress:95,revision:3,awards:[{id:'old',amount:9}]}});
      showView('view-game');
      await initGameWorld();
      await createNewTavernChat();
      getActiveChat().messages.unshift(createChatMessage('system',intro));
      const preset=TavernWiring.presetFor(getActiveChat(),tavernState.presets,tavernState.tavernSettings);
      preset.settings.stream_openai=false;
      GameState.settings.apis=[{id:'local',backend:'openai',url:location.origin+'/v1',model:'mock',enabled:true}];
      GameState.settings.activeApi='local';
      openSettings();
    },oldIntro);
    const original = await read();
    await page.locator('[data-core-page="rules"]').click();
    await inspect('rules','#settings-body');
    assert.ok(await page.locator('[data-section="rules"] [data-rule]').count());
    await page.locator('.settings-close-btn').click();
    await page.locator('#settings-panel').waitFor({state:'detached'});
    const go = name => page.evaluate(view => switchGameView(view), name);
    await go('summary');
    await page.evaluate(() => switchSummaryTab('basic'));
    await inspect('summary','.summary-dashboard');
    assert.equal(await page.locator('.sum-masthead strong').innerText(),original.realm);
    await page.evaluate(() => switchSummaryTab('history'));
    const history = await page.locator('#summary-body').innerText();
    assert.doesNotMatch(history,retired);
    assert.match(history,/突破完成/);
    assert.equal(await page.evaluate(() => GameState.player.history.length),2);
    await go('quests');
    await inspect('quests','#game-view-quests .journal-page');
    await go('tavern');
    assert.deepEqual(await read(),original);
    await page.evaluate(() => runTavernTurn('我想尝试突破。',false));
    assert.deepEqual(await read(),original);
    assert.doesNotMatch(requests[0].match(/天赋词条：[^\\]*/)?.[0] || '',retired);
    assert.ok(requests[0].includes('先天道体：天生亲和天地斗气，吐纳时更容易引气入体。；心明眼亮'));
    assert.ok(requests[0].includes('开局斗气：斗者·一星'));
    assert.ok(!requests[0].includes('修炼境界：斗者·一星'));
    for(const input of ['日后突破会如何？','辨明眼前的幻象。']) {
      await page.evaluate(value => runTavernTurn(value,false),input);
      assert.deepEqual(await read(),original);
    }
    await page.evaluate(() => runTavernTurn('收功，查验此刻修为。',false));
    const result = await read();
    console.log(width, {views, problems, requests:requests.length, oldPrompt:requests.some(r=>retired.test(r)), realm:result.realm});
    assert.deepEqual(views,{creation:null,rules:null,summary:null,quests:null});
    assert.equal(requests.length,4);
    assert.equal(requests.some(request => retired.test(request)),false);
    assert.deepEqual(result,{...original,realm:'斗师'});
    await page.reload(); await ready(); await page.evaluate(() => continueGame());
    assert.deepEqual(await read(),result);
    assert.equal(await page.evaluate(()=>getActiveChat().messages[0].content),oldIntro);
    await page.evaluate(() => rewindToSnapshot(TimeRewind.snapshots.at(-1).id));
    assert.deepEqual(await read(),original);
    await go('summary');
    await page.evaluate(() => switchSummaryTab('basic'));
    const editor=page.locator('details').filter({has:page.locator('#sum-correct-field')});
    await editor.locator('summary').click();
    assert.equal(await editor.locator('#sum-correct-field').inputValue(),'realm');
    await page.locator('#sum-correct-field').selectOption('soulRealm');
    await page.locator('#sum-correct-value').fill('斗皇');
    await page.locator('#sum-correct-reason').fill('核对灵魂境界');
    await editor.getByRole('button',{name:'保存',exact:true}).click();
    await page.getByText(/灵魂境界无效/).first().waitFor();
    assert.notEqual(await page.evaluate(()=>GameState.player.soulRealm),'斗皇');
    await page.locator('#sum-correct-field').selectOption('realm');
    await page.locator('#sum-correct-value').fill('斗者·二星');
    await page.locator('#sum-correct-reason').fill('核对先前的突破记录');
    await editor.getByRole('button',{name:'保存',exact:true}).click();
    await page.waitForFunction(()=>GameState.player.realm==='斗者·二星' && !SummaryUI.isBusy());
    assert.equal(await page.locator('.sum-masthead strong').innerText(),'斗者·二星');
    await page.reload(); await ready(); await page.evaluate(() => continueGame());
    assert.deepEqual(await read(),{...original,realm:'斗者·二星'});
    assert.equal(await page.evaluate(()=>getActiveChat().messages[0].content),oldIntro);
    await checkCommission(page,width,go,inspect);
    assert.ok(Object.values(views).every(match=>match===null));
    assert.equal(requests.length,4);
    assert.deepEqual(problems,[]);
    console.log('passed: unchanged old dossier, confirmed realm, rewind, correction, reload, commission and draft',width);
  } finally { await page.close(); }
}

(async () => {
  const server=createServer({root:path.resolve(__dirname,'..'),enableRelay:false});
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const url='http://127.0.0.1:'+server.address().port+'/';
  console.log('pid',process.pid,url);
  try {
    for (const engine of [chromium,firefox]) {
      const browser=await engine.launch();
      try {
        console.log(engine.name());
        for (const width of [1280,390]) await check(browser,width,url);
      } finally { await browser.close(); }
    }
  } finally {
    await new Promise(resolve=>server.close(resolve));
    assert.equal(server.listening,false);
  }
})().catch(error => {console.error(error);process.exitCode=1;});
