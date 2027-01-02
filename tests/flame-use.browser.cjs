// npm start, then node tests/flame-use.browser.cjs http://127.0.0.1:8090 [output]
'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const {chromium}=require('playwright');
const origin=new URL(process.argv[2]||'http://127.0.0.1:8090').origin, output=process.argv[3];
if(!['localhost','127.0.0.1'].includes(new URL(origin).hostname))throw Error('Local preview only');
async function run(browser,phone) {
  const size=phone?'phone':'desktop', errors=[];
  const page=await browser.newPage({viewport:phone?{width:390,height:844}:{width:1440,height:960},isMobile:phone,hasTouch:phone,reducedMotion:'reduce'});
  page.setDefaultTimeout(6600);
  page.on('pageerror',err=>{errors.push(err.message);console.error(err.message);});
  await page.route('**/*',route=>{
    if(route.request().method()==='GET' && new URL(route.request().url()).origin===origin)return route.continue();
    errors.push('blocked unexpected request');return route.abort();
  });
  const $=s=>page.locator(s);
  const ready=()=>page.waitForFunction(()=>typeof tavernState!=='undefined'&&!tavernState.isLoading&&db&&!initializeGamePage.pending&&GameStore.canWrite());
  const go=view=>page.evaluate(view=>switchGameView(view),view);
  const shot=async(name,selector)=>{
    if(selector)await $(selector).first().evaluate(el=>el.scrollIntoView({block:'center'}));
    await page.evaluate(()=>document.fonts.ready);
    const spill=await page.evaluate(()=>[...document.querySelectorAll('.game-subview.active .use-card,.game-subview.active .use-note,.game-subview.active .res-action-panel')]
      .filter(e=>e.clientWidth>0 && e.scrollWidth>e.clientWidth+2).map(e=>[e.className,e.scrollWidth,e.clientWidth]));
    assert.deepEqual(spill,[]);
    if(output)await page.screenshot({path:path.join(output,size+'-'+name+'.png'),animations:'disabled'});
  };
  const send=async(content,reply)=>{
    const result=await page.evaluate(async({content,reply})=>{
      const fetch=window.fetch;
      let calls=0;
      window.fetch=async url=>{
        if(!String(url).startsWith('https://mock.invalid/')) throw Error('unexpected request');
        calls++;return Response.json({choices:[{message:{content:reply},finish_reason:'stop'}]});
      };
      try {
        if(content)document.getElementById('tavern-input').value=content;
        await sendTavernMessage();
        return {calls,body:getActiveChat().messages.at(-1).content};
      }finally{window.fetch=fetch;}
    },{content,reply});
    assert.equal(result.calls,1,await $('#notifications-container').innerText());
    assert.equal(result.body,reply.split('<')[0]);
  };
  try{
    await page.goto(origin);await ready();
    await page.evaluate(async()=>{
      GameState.phase='game';
      Object.assign(GameState.player,{name:'林岚',race:'human',realm:'斗之气三段',condition:'经脉平稳，灵魂无恙',
        inventory:[{name:'青莲座',qty:1},{name:'药鼎',qty:1},{name:'回气丹丹方',qty:1},{name:'灵草',qty:2}],
        relationships:[{name:'白老',relation:'师友'}],skills:[{name:'焚诀',type:'功',grade:'黄'}],
        baseStats:{speed:35,endurance:20,douqi:45},cultivation:{mode:'rules',xp:9,progress:50},
        douqiAttributes:['fire'],woodAffinity:true,soulPerception:true,alchemyLevel:'一品'});
      showView('view-game');await initGameWorld();await createNewTavernChat();await FeatureRuntime.ensureConversation();
      GameState.player.exploration=WorldCore.initial(DoupoWorldData);
      if(!GameState.player.exploration.discovered.includes('shimo'))GameState.player.exploration.discovered.push('shimo');
      Economy.gold=20;
      WorldState.specificSpot='小院'; WorldState.location='乌坦城';
      const preset=TavernWiring.presetFor(getActiveChat(),tavernState.presets,tavernState.tavernSettings);
      preset.settings.stream_openai=false;
      GameState.settings.apis=[{id:'fake',backend:'openai',url:'https://mock.invalid/v1',model:'mock',enabled:true}];
      GameState.settings.activeApi='fake';
      GameState.settings.battle={enabled:true,mode:'static',autoReport:false};
      GameState.settings.sceneDialogue={enabled:false};
    });
    const trail='白老告诉林岚石漠城有青莲地心火的踪迹。';
    const own='林岚成功炼化了青莲地心火本体。';
    const skill='林岚已掌握玄阶《青岚掌》，火属性掌法轰击对手。';
    await go('tavern');
    await send('询问白老',trail+'<flame_updates>'+JSON.stringify([{rank:19,source:'told',evidence:trail,place:'石漠城',nodeId:'shimo',stage:'heard'}])+'</flame_updates>');
    await send('尝试炼化',own+skill+'<flame_updates>'+JSON.stringify([{rank:19,evidence:own,holder:'林岚',source:'confirmed',kind:'refine',stage:'owned'}])+'</flame_updates>'+
      '<battle_updates>'+JSON.stringify({skills:[{name:'青岚掌',grade:'玄',effect:'none',evidence:skill}]})+'</battle_updates>');
    const rewind=await page.evaluate(()=>TimeRewind.snapshots.at(-1).id);
    assert.equal(await page.evaluate(()=>typeof FlameUI),'undefined');
    await page.evaluate(()=>FlameLinks.studio());
    await $('#res-fire').selectOption('19');
    assert.match(await $('#res-fire-preview').innerText(),/青莲地心火/);
    await $('#res-recipe').selectOption('回气丹丹方');
    await shot('preparation','#res-fire');
    await page.evaluate(()=>{document.getElementById('tavern-input').value='保留草稿';ResidenceUI.prepare();});
    assert.equal(await $('#tavern-input').inputValue(),'保留草稿');
    await page.evaluate(()=>{document.getElementById('tavern-input').value='';ResidenceUI.prepare();});
    assert.match(await $('#tavern-input').inputValue(),/回气丹丹方[\s\S]*青莲地心火/);
    const stale=await page.evaluate(()=>{
      const editor=document.getElementById('tavern-input');
      FeatureModules.setEnabled('atlas',false);
      try{FlameLinks.validateDraft(editor,editor.value);return false;}
      catch(e){return e.message.includes('关闭');}
      finally{FeatureModules.setEnabled('atlas',true);}
    });
    assert.ok(stale);
    const result='林岚用青莲地心火炼制回气丹，炼制失败。';
    await send('',result+'<residence_updates>'+JSON.stringify([{action:'record',kind:'alchemy',title:'炼药失手',evidence:result}])+'</residence_updates>');
    await go('summary');await page.evaluate(()=>switchSummaryTab('basic'));
    assert.equal(await $('.cultivation-panel,.cultivation-modes,.cultivation-actions').count(),0);
    const read=()=>page.evaluate(()=>[Economy.gold,GameState.player.cultivation,GameState.player.realm,GameTime]);
    const original=await read();
    await $('#use-training').selectOption('19-control');
    await shot('training','#use-training');
    await $('#use-draft').click();
    assert.match(await $('#tavern-input').inputValue(),/青莲地心火.*控火练习/);
    assert.deepEqual(await read(),original);
    const practice='林岚用青莲地心火完成了一次控火练习。';
    await send('',practice+'<residence_updates>'+JSON.stringify([{action:'record',kind:'meditation',title:'控火练习',evidence:practice}])+'</residence_updates>');
    assert.deepEqual(await read(),original);
    await go('summary');
    assert.equal(await $('#use-training').inputValue(),'');
    await go('tavern');
    const encounter='斗者一星的刀客向林岚发起挑战。';
    await send('应战',encounter+'<battle_updates>'+JSON.stringify({encounter:{enemyName:'刀客',realm:'斗者一星',evidence:encounter,enemyStats:{endurance:25}}})+'</battle_updates>');
    assert.equal(await page.evaluate(()=>typeof FlameUI),'undefined');
    await page.evaluate(()=>BattleBridge.accept());
    const frame=page.frameLocator('.battle-overlay iframe');
    await frame.locator('#skillsButton').click();
    const fire=frame.locator('[data-fire="19"]');
    assert.match(await fire.innerText(),/青莲地心火.*斗气.*冷却/);
    await shot('battle');
    await fire.click();
    const before=await page.evaluate(()=>JSON.stringify(getActiveChat().battle));
    await page.evaluate(()=>{
      const commit=GameTransactions.commit;
      GameTransactions.commit=async()=>{GameTransactions.commit=commit;throw Error('模拟保存失败');};
    });
    await frame.locator('#confirm').click();
    await page.waitForFunction(()=>document.body.innerText.includes('模拟保存失败'));
    assert.equal(await page.evaluate(()=>JSON.stringify(getActiveChat().battle)),before);
    await frame.locator('#confirm').click();
    await page.waitForFunction(()=>getActiveChat().battle.state.flameUses?.length===1);
    const after=await page.evaluate(()=>JSON.stringify(getActiveChat().battle));
    await page.reload();await ready();await page.evaluate(()=>continueGame());
    assert.equal(await page.evaluate(()=>JSON.stringify(getActiveChat().battle)),after);
    await page.evaluate(()=>BattleBridge.open());
    await frame.locator('#surrender').click();
    await frame.locator('#confirmSurrender').click();
    await page.waitForFunction(()=>getActiveChat().battle.status==='report-pending');
    assert.match(await frame.locator('#report').inputValue(),/青莲地心火/);
    await page.evaluate(()=>BattleBridge.close());
    const snapshot=()=>page.evaluate(()=>JSON.stringify([GameState.player.exploration,GameState.player.inventory,Economy,GameTime]));
    const prior=await snapshot();
    await go('summary');await page.evaluate(()=>switchSummaryTab('basic'));
    await $('#summary-body .use-card summary').filter({hasText:/^查看经历$/}).click();
    assert.match(await $('#summary-body').innerText(),/炼制失败/);
    assert.match(await $('#summary-body').innerText(),/实战结算/);
    assert.match(await $('#summary-body').innerText(),/控火练习/);
    await shot('history','#summary-body article:has-text("实战结算")');
    await page.evaluate(()=>switchSummaryTab('inventory'));
    assert.match(await $('#summary-body').innerText(),/伴生物/);
    await page.evaluate(()=>switchSummaryTab('skills'));
    assert.match(await $('#summary-body').innerText(),/已登记 青岚掌/);
    await $('#summary-body .use-link').first().click();
    await $('#fire-panel-trail .use-note [data-contact]').click();
    await $('.people-card .use-note[open]').waitFor();
    assert.match(await $('.people-card .use-note[open]').innerText(),/提供线索/);
    await $('.people-card .use-note .use-link').first().click();
    await $('#fire-panel-trail .fire-history summary').click();
    await $('#fire-panel-trail [data-node="shimo"]').click();
    await $('.world-detail .use-card').waitFor();
    assert.match(await $('.world-detail .use-card').innerText(),/白老/);
    await shot('map','.world-detail .use-card');
    await $('.world-detail .use-link').click();
    await $('#fire-panel-trail').waitFor();
    assert.equal(await snapshot(),prior);
    await go('summary');await page.evaluate(()=>switchSummaryTab('basic'));
    await page.evaluate(id=>rewindToSnapshot(id),rewind);
    assert.equal(await $('#use-training').count(),0);
    assert.equal(await page.evaluate(()=>FlameUse.inspect(GameState.player).fires[19].available),false);
    await page.evaluate(()=>FlameLinks.studio());
    assert.equal(await $('#res-fire option[value="19"]:enabled').count(),0);
    await go('summary');await page.evaluate(()=>switchSummaryTab('basic'));
    assert.equal(await $('#use-training').count(),0);
    assert.equal(await page.evaluate(()=>GameState.player.flameActions?.length||0),0);
    assert.deepEqual(errors,[]);
    console.log('PASS',size,'cold entry, preserved draft, mock turns, battle storage failure/retry, reload, report, summary, links, rewind');
  }catch(err){
    console.error(size,await $('body').innerText().then(t=>t.slice(-480)));
    throw err;
  }finally{await page.close();}
}
(async()=>{const browser=await chromium.launch();try{for(const phone of [false,true])await run(browser,phone);}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
