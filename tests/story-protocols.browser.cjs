'use strict';
const assert = require('node:assert/strict');
const {once} = require('node:events');
const path = require('node:path');
const {chromium, firefox} = require('playwright');
const {createServer} = require('../tools/serve.cjs');

async function check(browser, url, width) {
  const page = await browser.newPage({viewport:{width,height:840},reducedMotion:'reduce'});
  const errors = [], calls = [];
  const scene = '0001年09月15日 08:00｜乌坦城 · 坊市｜晴';
  const next = '0001年09月15日 09:30';
  const lines = ['你的斗气境界暂时提升至斗皇三星。','你的斗气境界已稳固在斗者二星。'];
  const replies = lines.map((evidence,i) => {
    const opening = i ? '' : '<ui_sys>'+scene+'</ui_sys>';
    const travel = i ? '' : '<scene_checkpoint data-time="'+next+'" data-location="乌坦城 · 后山" data-weather="小雨">后山</scene_checkpoint>';
    return opening+'<content>老者道：“火候尚浅。”\n\n你收起《焚诀》，掌心的「青莲地心火」渐渐熄灭。'+travel+evidence+
      '</content><summary_updates>'+JSON.stringify([{field:'realm',value:i?'斗者二星':'斗皇三星',evidence}])+'</summary_updates>';
  });
  page.setDefaultTimeout(9500);
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    const req = route.request();
    if (!req.url().startsWith(url)) return route.abort();
    if (req.method()==='GET') return route.continue();
    if (!req.url().endsWith('/v1/chat/completions')) return route.abort();
    calls.push(req.postDataJSON().messages.map(m=>m.content).join('\n'));
    return route.fulfill({json:{choices:[{message:{content:replies.shift()},finish_reason:'stop'}]}});
  });
  const ready = () => page.waitForFunction(() => typeof tavernState !== 'undefined' &&
    !tavernState.isLoading && db && !initializeGamePage.pending && GameStore.canWrite());
  const preview = () => page.evaluate(async () => (await TurnRuntime.previewRequest('继续。')).result.systemMsg);
  async function shot(locator, name) {
    await locator.waitFor({state:'visible'});
    await page.evaluate(() => document.fonts.ready);
    await locator.scrollIntoViewIfNeeded();
    assert.ok(await locator.evaluate(el=>el.scrollWidth<=el.clientWidth+1),name+' overflow');
    if (process.env.STORY_SHOTS) await locator.screenshot({animations:'disabled',
      path:path.join(process.env.STORY_SHOTS,browser.browserType().name()+'-'+width+'-'+name+'.png')});
  }
  try {
    await page.goto(url);
    await ready();
    await page.evaluate(async () => {
      GameState.phase='game';
      Object.assign(GameState.player,{name:'云舟',age:19,race:'human',realm:'斗者一星'});
      showView('view-game');
      await initGameWorld();
      await createNewTavernChat();
      const preset=TavernWiring.presetFor(getActiveChat(),tavernState.presets,tavernState.tavernSettings);
      preset.settings.stream_openai=false;
      GameState.settings.apis=[{id:'local',backend:'openai',url:location.origin+'/v1',model:'mock',enabled:true}];
      GameState.settings.activeApi='local';
      GameState.settings.battle={enabled:false};
      GameState.settings.protocols={
        statusBar:{custom:false,content:'旧状态模板',enabled:false},
        semantic:{custom:false,content:'旧正文模板',customContent:'我的正文草稿',enabled:true},
        settlement:{custom:true,content:'旧修为模板',enabled:true},
        autoBattle:{custom:true,content:'旧战斗模板',enabled:true}
      };
      openSettings();
    });
    await page.locator('[data-core-page="rules"]').click();
    const rules = page.locator('[data-section="rules"]');
    const names = await rules.locator('h4').allTextContents();
    console.log(browser.browserType().name(),width,names);
    await shot(rules,'rules');
    assert.deepEqual(names,['时空状态栏','正文润色呈现']);
    assert.equal(await rules.locator('input').count(),1);
    await rules.locator('[data-rule="semantic"]').click();
    await rules.locator('[data-command="resume"]').click();
    assert.equal(await rules.locator('textarea').inputValue(),'我的正文草稿');
    await rules.locator('[data-command="default"]').click();
    assert.match(await rules.locator('textarea').inputValue(),/斗技/);
    await rules.locator('[data-command="back"]').click();
    await rules.locator('input').uncheck();
    await page.locator('.settings-close-btn').click();
    await page.locator('#settings-panel').waitFor({state:'detached'});
    assert.doesNotMatch(await preview(),/【正文润色】/);
    await page.evaluate(()=>openSettings());
    await page.locator('[data-core-page="rules"]').click();
    await rules.locator('input').check();
    await page.locator('.settings-close-btn').click();
    await page.locator('#settings-panel').waitFor({state:'detached'});
    const normal = await preview();
    assert.match(normal,/【交手】/);
    assert.match(normal,/【正文润色】/);
    assert.match(normal,/天火三玄变/);
    assert.doesNotMatch(normal,/旧.{2}模板|我的正文草稿|Mortal|道友|暴击系数|cultivation_card|mortal-prose|\$\{current_time\}/);
    await page.evaluate(()=>{ GameState.settings.battle.enabled=true; });
    const local = await preview();
    assert.match(local,/【本地战斗模式】/);
    assert.doesNotMatch(local,/【交手】|旧战斗模板/);
    await page.evaluate(()=>{ GameState.settings.battle.enabled=false; tavernState.tavernSettings.pureTextMode=true; });
    const plain = await preview();
    assert.match(plain,/【交手】/);
    assert.doesNotMatch(plain,/<ui_sys>|<scene_checkpoint|cultivation_card/);
    await page.evaluate(()=>{ tavernState.tavernSettings.pureTextMode=false; switchGameView('tavern'); });
    await page.evaluate(()=>runTavernTurn('收回秘法。',false));
    assert.equal(calls.length,1);
    assert.match(calls[0],/【交手】/);
    assert.equal(await page.evaluate(()=>GameState.player.realm),'斗者一星');
    const body=page.locator('#tavern-messages .msg-maintext').last();
    await shot(body,'story');
    assert.equal(await body.locator('.prose-speech').count(),1);
    assert.equal(await body.locator('.prose-term').count(),2);
    assert.equal(await body.locator('.prose-scene').count(),2);
    assert.match(await body.innerText(),/09:30.*后山.*小雨/);
    const stored = await page.evaluate(()=>getActiveChat().messages.at(-1).content);
    await page.evaluate(()=>openSettings());
    await page.locator('[data-core-page="rules"]').click();
    await rules.locator('input').uncheck();
    assert.equal(await body.locator('.prose-speech,.prose-term').count(),0);
    assert.equal(await body.locator('.prose-scene').count(),2);
    await rules.locator('input').check();
    assert.equal(await body.locator('.prose-term').count(),2);
    assert.equal(await page.evaluate(()=>getActiveChat().messages.at(-1).content),stored);
    await page.locator('.settings-close-btn').click();
    await page.locator('#settings-panel').waitFor({state:'detached'});
    const following = await preview();
    assert.match(following,/09:30.*后山.*小雨/);
    await page.evaluate(()=>runTavernTurn('查验修为。',false));
    assert.equal(calls.length,2);
    assert.equal(await page.evaluate(()=>GameState.player.realm),'斗者二星');
    await page.reload(); await ready(); await page.evaluate(()=>continueGame());
    assert.equal(await page.evaluate(()=>GameState.player.realm),'斗者二星');
    assert.deepEqual(await page.evaluate(()=> {
      const p=GameState.settings.protocols;
      return [p.semantic.customContent,p.settlement.content,p.autoBattle.content];
    }),['我的正文草稿','旧修为模板','旧战斗模板']);
    await page.evaluate(()=>rewindToSnapshot(TimeRewind.snapshots.at(-1).id));
    assert.equal(await page.evaluate(()=>GameState.player.realm),'斗者一星');
    assert.deepEqual(errors,[]);
    console.log('settings, prompts, scene, realm, reload, rewind passed',calls.length);
  } finally { await page.close(); }
}

async function main(){
  const server=createServer({root:path.resolve(__dirname,'..'),enableRelay:false});
  server.listen(0,'127.0.0.1'); await once(server,'listening');
  const url='http://127.0.0.1:'+server.address().port+'/';
  console.log('pid',process.pid,url);
  try {
    for (const engine of [chromium,firefox]) {
      const browser=await engine.launch();
      try { for(const width of [1280,390]) await check(browser,url,width); }
      finally { await browser.close(); }
    }
  } finally {
    await new Promise(resolve=>server.close(resolve));
    assert.equal(server.listening,false);
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
