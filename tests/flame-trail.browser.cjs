// npm start, then node tests/flame-trail.browser.cjs [local origin] [screenshot directory]
'use strict';
const {chromium,firefox} = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const url = new URL(process.argv[2] || 'http://127.0.0.1:8090/'), output = process.argv[3];
if(!['localhost','127.0.0.1'].includes(url.hostname)) throw Error('Use the isolated local preview');

async function capture(page,name,align) {
  if (align) await page.locator(align).first().evaluate(el=>el.scrollIntoView({block:'start'}));
  await page.evaluate(()=>document.fonts.ready);
  const spill = await page.evaluate(()=>[...document.querySelectorAll('#fire-atlas, #fire-detail, .fire-panel, .fire-direction, .fire-profile, .fire-timeline')]
    .filter(el=>el.clientWidth && el.scrollWidth>el.clientWidth+1).map(el=>el.id || el.className));
  assert.deepEqual(spill,[],name);
  if(output) await page.screenshot({path:path.join(output,name+'.png'), animations:'disabled'});
}
async function open(page) {
  if(!await page.locator('#sidebar-flames').isVisible()) await page.click('#sidebar-more');
  await page.click('#sidebar-flames');
  await page.locator('#game-view-flames.active #fire-atlas').waitFor();
}
async function verifyTurn(page) {
  const round = await page.evaluate(async()=>{
    await switchGameView('tavern');
    const player = GameState.player, settings = GameState.settings;
    const preset = TurnRuntime.openingPreset().settings, stream = preset.stream_openai;
    const original = {apis:settings.apis,activeApi:settings.activeApi};
    const before = JSON.stringify(player.flameChronicle);
    const evidence = '林岚在石漠城发现青莲地心火的新踪迹。';
    const change = {rank:19,stage:'traced',source:'seen',kind:'discovery',evidence,nodeId:'shimo',place:'石漠城'};
    const reply = evidence + '<flame_updates>'+JSON.stringify([change,change])+'</flame_updates>';
    const fetch = window.fetch, calls=[];
    try {
      settings.apis=[{id:'test',url:'https://story.invalid/v1',model:'test'}];
      settings.activeApi='test';
      preset.stream_openai=false;
      window.fetch=async(url,opts)=>{
        if (!String(url).startsWith('https://story.invalid/')) throw Error('Unexpected request');
        calls.push(opts.body);
        return Response.json({choices:[{message:{content:reply},finish_reason:'stop'}]});
      };
      await runTavernTurn('我想核查向导提过的青光。',false);
      const latest = GameState.player.flameChronicle.records[19].events;
      const text = getActiveChat().messages.at(-1)?.content;
      const point = TimeRewind.snapshots.at(-1);
      await switchGameView('flames');
      const displayed = document.querySelector('#fire-panel-trail .fire-timeline')?.innerText;
      if (point) await rewindToSnapshot(point.id);
      return {text,calls:calls.length,fullArchive:calls.some(s=>s.includes(FlameArchive[1].question)),
        last:latest.at(-1).evidence, length:latest.length, displayed,
        restored: JSON.stringify(GameState.player.flameChronicle)===before};
    } finally {
      window.fetch=fetch;
      Object.assign(settings,original);
      preset.stream_openai=stream;
    }
  });
  assert.equal(round.calls,1);
  assert.equal(round.fullArchive,false);
  assert.equal(round.length,5);
  assert.match(round.text,/新踪迹/);
  assert.doesNotMatch(round.text,/flame_updates/);
  assert.ok(round.displayed.includes(round.last));
  assert.equal(round.restored,true);
  console.log('PASS simulated turn / visible evidence, deduplication, current panel, rewind');
}
async function exercise(browser,mobile) {
  const title = mobile ? 'phone' : 'desktop';
  const page = await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1440,height:960},
    hasTouch:mobile,reducedMotion:'reduce'});
  page.setDefaultTimeout(9000);
  const errors = [];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{
    const r = route.request();
    if(r.method()==='GET' && new URL(r.url()).origin===url.origin) return route.continue();
    errors.push('Blocked '+r.method()+' '+r.url());
    return route.abort();
  });
  try {
    await page.goto(url.href);
    await page.waitForFunction(()=>typeof tavernState!=='undefined' && !tavernState.isLoading && db &&
      !initializeGamePage.pending && GameStore.canWrite());
    await page.evaluate(async()=>{
      GameState.phase='game';
      Object.assign(GameState.player,{name:'林岚',race:'human',realm:'斗者 · 一星'});
      showView('view-game');
      await initGameWorld();
      if(!getActiveChat())await createNewTavernChat();
      await FeatureRuntime.ensureConversation();
      const f = (stage, source, evidence, time, extra={})=>({stage,source,evidence,time,...extra});
      const node = {nodeId:'shimo',place:'石漠城'};
      const p = GameState.player;
      p.exploration = WorldCore.initial(DoupoWorldData);
      if(!p.exploration.discovered.includes('shimo'))p.exploration.discovered.push('shimo');
      const records = {
        1:{stage:'unknown',events:[]},
        2:{stage:'heard',events:[f('heard','rumor','有人听说虚无吞炎的子火曾在黑市现身。','二月初六')]},
        5:{stage:'failed',events:[f('failed','confirmed','林岚尝试炼化生灵之焱失败。','二月初九')]},
        6:{stage:'attempt',events:[f('attempt','seen','林岚开始尝试收服八荒破灭焱。','二月十二')]},
        10:{stage:'lost',events:[f('lost','confirmed','林岚失去了九幽风炎。','二月十七')]},
        11:{stage:'owned',holder:'林岚',events:[f('owned','confirmed','林岚成功收服了骨灵冷火。','二月廿一',{kind:'refine'}),
          f('heard','rumor','据说另有人也使出了骨灵冷火。','二月廿三')]},
        14:{stage:'contact',events:[f('contact','seen','林岚接触到了陨落心炎的幼生火种。','二月廿六')]},
        19:{stage:'traced',events:[
          f('heard','told','向导说石漠城有人见过青莲地心火的青光。','三月初二',node),
          f('heard','rumor','青莲地心火藏在石漠城的废窑中。','三月初五',node),
          f('heard','refuted','“青莲地心火藏在石漠城的废窑中”已被推翻。','三月初七',node),
          f('traced','seen','林岚在岩浆湖底发现了青莲地心火的空莲台，四周还有新鲜的断痕。','三月十一',{place:'岩浆湖底',nodeId:'shimo'})
        ]}
      };
      for (const r of Object.values(records)) for (const [i,e] of r.events.entries()) e.id='sample-'+i;
      p.flameChronicle={version:1,records};
    });
    const snapshot = ()=>page.evaluate(()=>JSON.stringify([GameState.player,getActiveChat().messages]));
    const before = await snapshot();
    await open(page);
    const count = async()=>page.locator('.fire-total b').allTextContents();
    assert.deepEqual(await count(),['7','6','1']);
    for (const [filter,n] of [['discovered',6],['owned',1],['known',7],['all',23]]) {
      await page.selectOption('#fire-filter',filter);
      assert.equal(await page.locator('.fire-row').count(),n);
    }
    if(!mobile){
      for (let rank=1;rank<=23;rank++) {
        await page.click('.fire-row[data-rank="'+rank+'"]');
        const facts=await page.evaluate(()=>({
          profile:document.querySelector('#fire-panel-lore').innerText,
          expected:FlameArchive[Number(document.querySelector('.fire-row.selected').dataset.rank)]
        }));
        for (const field of ['intro','origin','sign','power','question']) assert.ok(facts.profile.includes(facts.expected[field]),rank+' '+field);
        assert.ok(!facts.profile.includes(facts.expected.story));
      }
    }
    await page.click('.fire-row[data-rank="19"]');
    await page.click('#fire-panel-lore .fire-reference summary');
    await capture(page,title+'-archive','.fire-tabs');
    await page.click('#fire-tab-trail');
    await page.click('.fire-history summary');
    const panel=page.locator('#fire-panel-trail');
    assert.equal(await panel.locator('button[data-node]').count(),1);
    assert.equal(await panel.locator('.fire-refuted').count(),2);
    assert.equal(await panel.locator('.fire-refuted button').count(),0);
    assert.equal(await panel.locator('.fire-investigate').count(),2);
    assert.match(await panel.innerText(),/最新动态.*亲眼所见/);
    assert.match(await panel.innerText(),/取走/);
    assert.doesNotMatch(await panel.innerText(),/美杜莎|萧炎/);
    await capture(page,title+'-trail','.fire-tabs');
    await page.click('.fire-history summary');
    await capture(page,title+'-lead','.fire-tabs');
    await page.click('.fire-history summary');
    assert.equal(await snapshot(),before);
    const trigger = panel.locator('.fire-history .fire-investigate');
    await page.evaluate(()=>document.getElementById('tavern-input').value='旧草稿');
    await trigger.click();
    assert.equal(await page.inputValue('#tavern-input'),'旧草稿');
    await page.evaluate(()=>document.getElementById('tavern-input').value='');
    await trigger.click();
    const draft = await page.inputValue('#tavern-input');
    assert.match(draft,/向导说石漠城/);
    assert.match(draft,/三月初二/);
    assert.doesNotMatch(draft,/空莲台|废窑中|已被推翻/);
    assert.equal(await snapshot(),before);
    await page.fill('#tavern-input','');
    await open(page);
    await panel.locator('.fire-investigate').first().click();
    assert.match(await page.inputValue('#tavern-input'),/空莲台.*[\s\S]+取走/);
    assert.equal(await snapshot(),before);
    await page.fill('#tavern-input','');
    await open(page);
    if (!mobile) {
      await page.click('.fire-history summary');
      await panel.locator('button[data-node]').click();
      await page.waitForFunction(()=>document.querySelector('#game-view-worldmap.active')?.innerText.includes('已查看线索地点'));
      assert.equal(await snapshot(),before);
      await verifyTurn(page);
      await open(page);
    }
    await page.evaluate(()=>{
      const r = GameState.player.flameChronicle.records[19];
      r.events=[{source:'refuted',time:'<svg onload=alert(1)>',nodeId:'shimo',evidence:'石漠城里的青莲地心火是假象。<img src=x onerror=alert(1)>'}];
      r.holder='<b>证人</b>';
      FlameUI.render();
    });
    assert.equal(await panel.locator('.fire-timeline img, .fire-timeline svg, .fire-timeline button, .fire-facts b b').count(),0);
    await page.evaluate(()=>FlameUI.map('shimo'));
    assert.ok(await panel.isVisible());
    assert.deepEqual(errors,[]);
    console.log('PASS '+title+' / filters, sources, trail, selected quote, no side effects and safe text');
  } catch(e) {
    console.error(errors);
    throw e;
  } finally { await page.close(); }
}
(async()=>{
  const browser=await (process.env.FLAME_BROWSER==='firefox'?firefox:chromium).launch();
  try { await exercise(browser,false); await exercise(browser,true); }
  finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
