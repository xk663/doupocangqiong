// npm start, then node tests/flame-fusion.browser.cjs http://127.0.0.1:8090 [output directory]
'use strict';
const {chromium} = require('playwright');
const path = require('node:path');
const assert = require('node:assert/strict');
const origin = new URL(process.argv[2] || 'http://127.0.0.1:8090').origin;
const out = process.argv[3];
const pair = '九幽金祖火与火山石焰';
const success = '林岚成功将'+pair+'稳定融合。';
const evolution = '林岚的焚决在炼化九幽金祖火后从黄阶高级进化为玄阶低级。';
const reply = updates => [...new Set(updates.map(u=>u.evidence))].join('') +
  '<flame_updates>'+JSON.stringify(updates.map(u=>({...u,source:'confirmed'})))+'</flame_updates>';
const acquired = reply([7,17].map((rank,i)=>({rank,kind:'refine',stage:'owned',holder:'林岚',
  evidence:'林岚成功炼化了'+['九幽金祖火','火山石焰'][i]+'本体。'})));
const combined = reply([{rank:7,kind:'fusion',evidence:success},{rank:17,kind:'fusion',evidence:success},
  {kind:'fenjue',rank:7,evidence:evolution}]);
const lost = reply([{rank:17,kind:'loss',stage:'lost',evidence:'林岚失去了火山石焰。'}]);

async function exercise(browser,phone) {
  const size = phone?'phone':'desktop';
  const page = await browser.newPage({viewport:phone?{width:390,height:844}:{width:1440,height:960},
    isMobile:phone,hasTouch:phone,reducedMotion:phone?'reduce':'no-preference'});
  const errors = [];
  const $ = selector => page.locator(selector);
  const node = n => $('.bond-node[data-rank="'+n+'"]');
  const draft = id => $('#fire-panel-fusion [data-action="'+id+'"]');
  const notify = () => page.locator('#notifications-container').innerText();
  const status = () => page.evaluate(()=>JSON.stringify([GameState.player,getActiveChat().messages]));
  const open = () => page.evaluate(()=>switchGameView('flames',document.getElementById('sidebar-flames')));
  const ready = () => page.waitForFunction(()=>typeof tavernState!=='undefined' && !tavernState.isLoading &&
    db && !initializeGamePage.pending && GameStore.canWrite());
  const fits = async () => assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll(
    '#fire-atlas,.bond-board,.bond-sky,.bond-side,.bond-dial,.bond-top,.bond-lab,#fire-panel-fusion,.bond-method')]
    .filter(el=>el.clientWidth && el.scrollWidth>el.clientWidth+1).map(el=>[el.className,el.clientWidth,el.scrollWidth])),[]);
  async function shot(name) {
    await fits();
    if (!out) return;
    await page.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].filter(i=>i.currentSrc && i.complete && i.naturalWidth).map(i=>i.decode()));});
    await page.screenshot({path:path.join(out,size+'-'+name+'.png'),animations:'disabled'});
  }
  page.setDefaultTimeout(6000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{
    if(route.request().url().startsWith(origin+'/') && route.request().method()==='GET')return route.continue();
    errors.push('Unexpected '+route.request().url());
    return route.abort();
  });
  const send = async (reply,action,regenerate=false) => {
    const answer=await page.evaluate(async ({reply,action,regenerate})=>{
      const original=window.fetch;
      let calls=0;
      window.fetch=async (url,options)=>{
        if(!String(url).startsWith('https://fire.invalid/'))throw Error('unexpected request');
        if(!JSON.parse(options.body).messages.some(m=>m.content.includes('flame_updates')))throw Error('missing protocol');
        calls++;
        return Response.json({choices:[{message:{content:reply},finish_reason:'stop'}]});
      };
      try {
        if (action) document.getElementById('tavern-input').value=action;
        if (regenerate) await regenerateLastTavern();
        else await sendTavernMessage();
        const chat=await db.chats.get(getActiveChat().id);
        const main=await db.tavernSettings.get('main');
        const saved=GameState.player.flameChronicle;
        return {calls,body:chat.messages.at(-1)?.content,saved,
          synced:[chat.playerState,main.playerState].every(p=>JSON.stringify(p?.flameChronicle)===JSON.stringify(saved))};
      } finally {window.fetch=original;}
    },{reply,action,regenerate});
    assert.equal(answer.calls,1,await notify());
    assert.equal(answer.body,reply.split('<flame_updates>')[0],await notify());
    assert.ok(answer.synced);
    return answer.saved;
  };
  try {
    await page.goto(origin);
    await ready();
    await page.evaluate(async()=>{
      GameState.phase='game';
      Object.assign(GameState.player,{name:'林岚',race:'human',realm:'斗师',condition:'经脉平稳，灵魂无恙',
        talents:['l2'],skills:[{name:'焚诀',type:'功',grade:'黄',mastery:21,desc:'自定义功法'}]});
      showView('view-game');
      await initGameWorld();
      await createNewTavernChat();
      const preset=TavernWiring.presetFor(getActiveChat(),tavernState.presets,tavernState.tavernSettings);
      preset.settings.stream_openai=false;
      GameState.settings.apis=[{id:'fake',backend:'openai',url:'https://fire.invalid/v1',model:'mock',enabled:true}];
      GameState.settings.activeApi='fake';
    });
    await open();
    await $('#fire-search').fill('火');
    await $('#fire-filter').selectOption('canon');
    if (!phone) {
      await $('.fire-row[data-rank="19"]').click();
      await $('#fire-tab-trail').click();
      await $('#fire-list').evaluate(el=>el.scrollTop=177);
    }
    const before = await status();
    const listTop=await $('#fire-list').evaluate(el=>el.scrollTop);
    await $('.bond-enter').click();
    assert.equal(await $('.bond-node').count(),23);
    assert.equal(await $('.bond-link').count(),0);
    assert.match(await $('.bond-top').innerText(),/已收服\s*0/);
    await shot('fresh');
    for (const width of phone?[320,360,390]:[961,1080,1440]) {
      await page.setViewportSize({width,height:phone?844:960});
      await fits();
      const blocked=await $('.bond-node').evaluateAll(nodes=>nodes.filter(n=>{
        const r=n.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
        return y<innerHeight && (!n.contains(document.elementFromPoint(x,y)) || x<0 || x>innerWidth);
      }).map(n=>n.dataset.rank));
      assert.deepEqual(blocked,[]);
    }
    for (let i=1;i<=23;i++) {
      if(phone) await node(i).tap();else await node(i).click();
      assert.equal(await node(i).getAttribute('aria-pressed'),'true');
    }
    await node(23).press('ArrowRight');
    assert.equal(await node(1).getAttribute('aria-pressed'),'true');
    await $('.bond-mode').click();
    await node(7).click();
    await $('#bond-pick').click();
    await $('.bond-mode').click();
    await node(17).click();
    await $('#bond-pick').click();
    await $('.bond-side button').filter({hasText:'进入融合'}).click();
    assert.equal(await $('.bond-member').count(),2);
    assert.equal(await draft('attempt').count(),0);
    assert.equal(await status(),before);
    await draft('lotus').click();
    assert.match(await $('#tavern-input').inputValue(),/研究佛怒火莲[\s\S]+九幽金祖火[\s\S]+火山石焰/);
    assert.equal(await status(),before);
    await open();
    await draft('coexist').click();
    assert.match(await $('#tavern-input').inputValue(),/研究佛怒火莲/);
    await $('.fire-back').click();
    await $('.bond-return').click();
    assert.equal(await $('#fire-search').inputValue(),'火');
    assert.equal(await $('#fire-filter').inputValue(),'canon');
    if(!phone) {
      assert.equal(await $('#fire-list').evaluate(el=>el.scrollTop),listTop);
      assert.equal(await $('#fire-tab-trail').getAttribute('aria-selected'),'true');
    }
    await page.evaluate(()=>switchGameView('tavern'));
    await send(acquired,'先核实我已收服的两种异火。');
    await open();
    await $('.bond-enter').click();
    for (const i of [17,7]) { await node(i).click();await $('#bond-pick').click(); }
    await $('.bond-side button').filter({hasText:'进入融合'}).click();
    await draft('attempt').click();
    assert.match(await $('#tavern-input').inputValue(),/尝试融合[\s\S]+林岚成功炼化了九幽金祖火本体/);
    const guarded=await page.evaluate(()=>{
      const input=document.getElementById('tavern-input');
      const player=GameState.player;
      GameState.player={...player,flameChronicle:null};
      try { FlameLinks.validateDraft(input,input.value.trim());return false; }
      catch (e) {return /火种|调动/.test(e.message);}
      finally {GameState.player=player;}
    });
    assert.ok(guarded,'attempt must revalidate both participants at send time');
    const saved=await send(combined);
    assert.deepEqual(saved.bonds.map(e=>e.result),['stable','evolved']);
    assert.deepEqual((await send(combined,'',true)).bonds,saved.bonds);
    await open();
    await $('#fire-tab-fusion').scrollIntoViewIfNeeded();
    assert.match(await $('#fire-panel-fusion').innerText(),/玄阶低级/);
    assert.equal(await $('.bond-method li').count(),1);
    const grades=await page.evaluate(()=>{
      const root=document.createElement('div');
      renderSummarySkills(root);
      return [root.querySelector('.skill-grade').textContent,GameState.player.skills[0].grade,GameState.player.skills[0].mastery];
    });
    assert.deepEqual(grades,['玄阶低级功','黄',21]);
    await $('#bond-more').selectOption('11');
    assert.equal(await $('.bond-member').count(),3);
    assert.equal(await draft('attempt').count(),0);
    await page.getByRole('button',{name:'移除骨灵冷火'}).click();
    assert.equal(await draft('attempt').count(),1);
    await $('#fire-tab-fusion').evaluate(el=>el.scrollIntoView());
    await shot('fusion');
    await $('.bond-method').evaluate(el=>el.scrollIntoView({block:'center'}));
    await shot('method');
    await $('.fire-back').click();
    await page.evaluate(()=>document.getElementById('fire-atlas').scrollTop=0);
    assert.equal(await $('.bond-link').count(),1);
    assert.equal(await $('.bond-record').count(),1);
    assert.match(await $('.bond-record').innerText(),/当前可用/);
    assert.equal(await $('.bond-stream').evaluate(el=>getComputedStyle(el).animationName),phone?'none':'bond-flow');
    await shot('board');
    const xy = await $('.bond-thread').evaluate(path=>{
      const length=path.getTotalLength();
      for(let i=1;i<20;i++) {
        const {x,y}=path.getPointAtLength(length*i/20).matrixTransform(path.getScreenCTM());
        if (document.elementFromPoint(x,y)?.closest('.bond-link')) return [x,y];
      }
    });
    assert.ok(xy,'the line has a visible hit target');
    if(phone) await page.touchscreen.tap(...xy); else await page.mouse.click(...xy);
    await $('.bond-record[open]').waitFor();
    assert.match(await $('.bond-record').innerText(),/林岚成功将/);
    await node(17).click();
    await $('.bond-side button').filter({hasText:'查看详情'}).click();
    await $('#fire-tab-fusion').click();
    assert.match(await $('#fire-panel-fusion').innerText(),/林岚成功将/);
    await $('.fire-inspect').click();
    await page.keyboard.press('Escape');
    assert.equal(await $('#fire-tab-fusion').getAttribute('aria-selected'),'true');
    await page.evaluate(()=>switchGameView('tavern'));
    await send(lost,'交还火山石焰');
    await open();
    assert.equal(await draft('attempt').count(),0);
    await $('.fire-back').click();
    assert.match(await $('.bond-record').innerText(),/历史成功/);
    assert.equal(await $('.bond-link').count(),1);
    await page.reload();
    await ready();
    await page.evaluate(()=>continueGame());
    await open();
    await $('.bond-enter').click();
    assert.match(await $('.bond-record').innerText(),/历史成功/);
    for (const [index,expected,grade] of [[-1,1,'玄阶低级'],[-2,0,'黄']]) {
      const state=await page.evaluate(async index=>{
        await rewindToSnapshot(TimeRewind.snapshots.at(index).id);
        const view=FlameFusion.read();
        return [view.groups.length,view.method.grade,GameState.player.skills.length,view.fires[17].owned];
      },index);
      assert.deepEqual(state,[expected,grade,1,true]);
      assert.equal(await $('.bond-link').count(),expected);
      assert.match(await $('.bond-top').innerText(),/已收服\s*2/);
    }
    await page.evaluate(()=>{GameState.player={name:'新旅人',lifeId:'different'};FlameUI.render();});
    assert.equal(await $('.bond-board').count(),0);
    await $('.bond-enter').click();
    assert.match(await $('.bond-top').innerText(),/已收服\s*0/);
    assert.equal(await $('.bond-link').count(),0);
    assert.equal(await $('.bond-node em').count(),0);
    await page.evaluate(()=>{
      const player=GameState.player, evidence='新旅人用火山石焰、九幽金祖火与骨灵冷火成功凝成佛怒火莲。';
      player.flameChronicle=FlameCore.apply(null,[{kind:'lotus',source:'confirmed',evidence}],{
        catalog:HEAVENLY_FLAMES,turn:'three',body:evidence,playerName:player.name
      }).state;
      document.documentElement.dataset.theme='night';
      FlameUI.render();
    });
    assert.equal(await $('.bond-link').count(),1);
    assert.equal(await $('.bond-link').getAttribute('data-key'),'7-11-17');
    assert.match(await $('.bond-record').innerText(),/临时合招/);
    await shot('three');
    await page.evaluate(()=>switchGameView('tavern'));
    assert.equal(await $('.bond-stream').evaluate(el=>el.getAnimations().length),0);
    assert.deepEqual(errors,[]);
    console.log('PASS '+size+' / draft, live transaction, replay, loss, reload, rewind and new life');
  } catch(e) {
    console.error(size,errors,(await $('body').innerText()).slice(-320));
    throw e;
  } finally {await page.close();}
}
(async()=>{
  const browser=await chromium.launch();
  try {for(const phone of [false,true])await exercise(browser,phone);}
  finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
