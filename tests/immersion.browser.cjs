'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {once} = require('node:events');
const {chromium} = require('playwright');
const {createServer} = require('../tools/serve.cjs');

async function inspect(page,url,start) {
  const problems=[], shots=process.env.UI_SHOTS;
  page.on('pageerror',e=>problems.push(e.message));
  page.setDefaultTimeout(7000);
  await page.route('**/*',route=>route.request().url().startsWith(url)&&route.request().method()==='GET'?route.continue():route.abort());
  const capture=async(name,selector,pattern)=>{
    const target=page.locator(selector);
    await target.waitFor({state:'visible'});
    await page.evaluate(()=>document.fonts.ready);
    const text=(await target.innerText()).replace(/\s+/g,' ');
    console.log(name,text.substring(0,560));
    if(pattern?.test(text))problems.push(name+': '+text.match(pattern)[0]);
    if(await target.evaluate(el=>el.scrollWidth>el.clientWidth+2))problems.push(name+' overflow');
    if(name==='contacts'||name==='personnel'){
      const buttons=target.locator('.people-tabs button');
      assert.equal(await buttons.count(),4);
      const wrapped=await buttons.evaluateAll(nodes=>nodes.filter(el=>{
        const range=document.createRange();
        range.selectNodeContents(el);
        return range.getClientRects().length>1;
      }).map(el=>el.innerText));
      if(wrapped.length)problems.push(name+' wrapped actions: '+wrapped.join(', '));
    }
    if(shots)await page.screenshot({path:path.join(shots,name+'.png'),animations:'disabled'});
  };
  const gallery=async count=>{
    const view=page.locator('.beauty-gallery');
    assert.equal(await page.locator('.ranking-tabs button[aria-pressed=true]').innerText(),'美人榜');
    assert.equal(await view.locator('#beauty-count').innerText(),count+' 位入榜');
    const heading=view.getByRole('heading',{level:1,name:'美人榜'});
    check(await heading.evaluate(el=>el.getBoundingClientRect().height<=1),'gallery repeats the active tab');
    check(await view.getByRole('searchbox').isVisible()===Boolean(count),'gallery search without entries');
    if(page.viewportSize().width<=480){
      const tools=view.locator('.beauty-toolbar > details > summary');
      const tops=await tools.evaluateAll(nodes=>nodes.map(node=>Math.round(node.getBoundingClientRect().top)));
      check(tops.length===2&&tops[0]===tops[1],'gallery controls split across rows');
    }
  };
  const go=async name=>{assert.ok(await page.evaluate(view=>switchGameView(view),name));};
  const check=(condition,message)=>{if(!condition)problems.push(message);};
  const input=page.locator('#tavern-input');
  const tab=name=>page.locator('[data-tab="'+name+'"]').click();
  const locationPanel=async()=>{
    const side=page.locator('.world-side');
    if(!await side.locator('.world-location-heading').isVisible()){
      await page.locator('[data-map-action="toggle-details"]:visible, [data-map-action="show-location"]:visible').first().click();
    }
    await side.locator('.world-location-heading').waitFor({state:'visible'});
    return side;
  };
  await page.goto(url);
  await page.waitForFunction(()=>typeof tavernState!=='undefined'&&!tavernState.isLoading&&db&&!initializeGamePage.pending&&GameStore.canWrite());
  await page.evaluate(async()=>{
    startNewGame();
    await FeatureModules.ensureShared('birthplaces');
    CreationUI.field('name','云舟');CreationUI.field('age','19');
    CreationUI.pick('gender','male');CreationUI.difficulty('normal');
    CreationUI.method('quick');CreationUI.quickBuild('steady');
  });
  if(start){
    const {id,name}=start;
    await page.evaluate(()=>CreationUI.go('enter'));
    await page.locator('#creation-place-search').fill(name);
    await page.locator('[data-place="'+id+'"]').click();
    await page.locator('#creation-confirm-place').click();
    await page.locator('#creation-next').click();
    await page.locator('.profile-summary').click();
    const spoiler=/青莲|大会区域|交由正文|不自动|专属地图|入口网络|不预设|尚待辨认/;
    await capture(id+'-profile','#game-view-tavern',spoiler);
    assert.ok((await page.locator('#game-view-tavern').innerText()).includes(name));
    const origin=await page.locator('.profile-field').filter({hasText:'起点'}).locator('dd').innerText();
    check(!/(?:^| · )([^·]+) · \1(?: · |$)/.test(origin),'duplicate location '+origin);
    if(id==='lotus-cave'){
      assert.equal(origin,'石漠城附近 · 地底岩浆洞穴');
      await go('summary');await tab('basic');
      await capture('cave-summary','#summary-body',spoiler);
      assert.ok((await page.locator('#summary-body').innerText()).includes(origin));
      await go('tavern');
      await page.evaluate(()=>openSaveManager());
      await page.locator('.save-library').getByText('＋ 新建完整存档').click();
      await page.locator('.save-library').getByText('读取存档',{exact:true}).first().waitFor();
      await capture('cave-save','.save-library',spoiler);
      const saved=await page.locator('.save-library').innerText();
      assert.ok(saved.includes(origin));
      assert.doesNotMatch(saved,/地底岩浆洞穴 · 地底岩浆洞穴/);
      await page.evaluate(()=>closeAllModals());
    }
    await go('worldmap');
    await page.waitForFunction(()=>document.querySelector('.world-status')?.textContent==='');
    const side=await locationPanel();
    await capture(id+'-map','.world-side',spoiler);
    assert.ok((await side.locator('.world-location-heading').innerText()).includes(name));
    const state=await page.evaluate(()=>{
      const {state}=WorldMapBridge.getContext(false);
      return [GameState.player.startLocation,state.locationId,...state.visited];
    });
    assert.deepEqual(state,[id,id,id]);
    if(id==='beast-mountains-local-1'){
      await go('studio');
      await page.locator('[data-res-point="'+id+'-action-2"]').click();
      await capture('camp','#game-view-studio',/交由正文|不自动|实际队伍|旁人物资/);
      const header=page.locator('.res-header');
      check(await header.locator('h1').innerText()==='林缘驿棚','camp repeats the region in its title');
      assert.match(await header.locator('p').innerText(),/^魔兽山脉 · /);
      check(await page.locator('.res-scene-caption').count()===0,'camp repeats the title on the image');
      assert.deepEqual(await page.evaluate(()=>[WorldState.location,WorldState.specificSpot]),['魔兽山脉','魔兽山脉 · 林缘驿棚']);
      await page.locator('#res-action-panel').getByText('写入草稿 ↗',{exact:true}).click();
      const camp=await input.inputValue();
      console.log('camp draft',camp);
      assert.match(camp,/歇脚.*15分钟/);
      assert.doesNotMatch(camp,/正文|权限|不自动/);
      await page.evaluate(()=>{
        GameState.player.residence=ResidenceCore.register(GameState.player.residence,
          {kind:'temporary',name:'魔兽山脉 · 我的歇脚处'},WorldState,'清早');
      });
      await go('studio');
      await capture('named-home','#game-view-studio');
      assert.equal(await header.locator('h1').innerText(),'魔兽山脉 · 我的歇脚处');
      check(await header.locator('h1').evaluate(el=>{
        const range=document.createRange();
        range.selectNodeContents(el);
        return Array.from(range.getClientRects()).at(-1).width>parseFloat(getComputedStyle(el).fontSize)*1.5;
      }),'home name ends on a single character');
      assert.equal(await page.locator('.res-scene-caption').innerText(),'林缘驿棚');
      await page.getByRole('button',{name:'编辑居所'}).click();
      await capture('home-editor','.res-editor');
      assert.equal(await page.locator('.res-editor p').innerText(),'魔兽山脉 · 林缘驿棚');
      assert.equal(await page.locator('#res-home-name').inputValue(),'魔兽山脉 · 我的歇脚处');
      await page.evaluate(()=>closeAllModals());
      assert.equal(await input.inputValue(),camp);
    }
    assert.deepEqual(problems,[]);
    return;
  }
  for(const chapter of await page.evaluate(()=>CreationRules.chapters.map(row=>row.id))){
    await page.evaluate(id=>CreationUI.go(id),chapter);
    assert.equal(await page.evaluate(()=>CreationUI.currentChapter()),chapter);
    if(chapter==='enter')await page.locator('.creation-build-review').evaluate(el=>{el.open=true;});
    await capture('create-'+chapter,'#creation-content',/来源已记录|潜力与代价写入档案|从一个名字开始|直接授予|先有证据|按境界、装备与战斗风格另算|不授予物资|不会替你取得|游戏效果：|不默认|此版部分段落/);
    if(chapter==='destiny'){
      const cards=page.locator('.creation-difficulty .creation-choice');
      assert.equal(await cards.count(),7);
      check((await cards.allInnerTexts()).every(t=>(t.match(/\d+ 点/g)||[]).length===1),'repeated difficulty budget');
      assert.match(await page.locator('#creation-content').innerText(),/退出或刷新会放弃/);
    }
    check(!/固定种子生成|师承在开局中建立|面板与种族基础值一致|保留出生地的行动|额外物品 ×0/.test(await page.locator('#creation-content').innerText()),chapter+' internal copy');
    if(chapter==='enter'){
      const places=page.locator('#creation-place-search');
      await places.fill('风雷山脉');
      check(await page.locator('[data-place="leishan"]').isVisible(),'lost mountain range search');
      await places.fill('岩浆洞穴');
      await page.locator('[data-place="lotus-cave"]').click();
      await page.locator('.birth-info').scrollIntoViewIfNeeded();
      await capture('birth-cave','.birth-info',/青莲|章节|取决于|尚待辨认/);
      check((await page.locator('#creation-pin-lotus-cave').getAttribute('aria-label'))==='地底岩浆洞穴','spoiler in pin');
      await page.locator('#creation-confirm-place').click();
      assert.equal(await page.evaluate(()=>GameState.player.startLocation),'lotus-cave');
      await page.locator('.creation-opening-preview summary').click();
      await capture('cave-opening','.creation-opening-preview',/青莲|异火|章节/);
      assert.match(await page.locator('.creation-opening-preview').innerText(),/地底岩浆洞穴/);
      await places.fill('乌坦城');
      await page.locator('[data-place="wutan"]').click();
      await page.locator('#creation-confirm-place').click();
      assert.equal(await page.evaluate(()=>GameState.player.startLocation),'wutan');
      await places.fill('');
      await page.locator('#contact-book summary').click();
      const search=page.locator('#contact-book input');
      assert.equal(await page.locator('#contact-book-results button').count(),0);
      await search.fill('天毒女');
      await page.locator('#contact-book-results button').filter({hasText:'小医仙'}).click();
      await capture('contact-edit','#contact-editor',/乌坦城的萧炎|青山镇的小医仙|仅早期有属地依据|厄难毒体|天毒女|毒宗经历/);
      assert.equal(await page.locator('#contact-editor [name=name]').inputValue(),'小医仙');
      const locations=page.locator('#contact-editor [name=locationId] option');
      assert.equal(await locations.count(),323);
      check(!/拓扑未定|后期炎盟|青莲相关|结尾中州|大会区域|星陨阁总部/.test((await locations.allTextContents()).join(' ')),'editor location spoilers');
      await page.locator('#contact-editor').getByText('取消编辑').click();
      await search.fill('');
      assert.equal(await page.locator('#contact-book-results button').count(),0);
    }
  }
  await page.evaluate(()=>confirmCreation());
  await page.locator('.profile-summary').click();
  await capture('profile','#game-view-tavern',/世界边界|叙事规则|给予|不默认|已计入|创建方式/);
  await page.locator('.profile-summary').click();
  await capture('chat','#game-view-tavern',/请按档案|生成规则|未因此获得/);
  await go('summary');
  for(const tab of ['basic','skills','relationships','history','memory']){
    await page.locator('[data-tab="'+tab+'"]').click();
    await capture(tab,'#summary-body',/暂无可比较|各模块|参考资料|近期楼层|剧情助手|组摘录|OpenAI|真实记事|离线试招/);
    if(tab==='skills'){
      for(const summary of await page.locator('.skill-forge details>summary').all())await summary.click();
      await capture('skill-audit','#summary-body',/缺少可核实的正文习得原句|正文未明确|核对招式/);
    }
  }
  for(const view of ['personnel','studio','quests','worldmap','flames']){
    await go(view);
    if(view==='worldmap')await page.waitForFunction(()=>document.querySelector('.world-status')?.textContent==='');
    await capture(view,'#game-view-'+view,/山河之间|第一位故人|含全书|直接读取|本地结算|正文不会|接入模型|模块|生成规则/);
    if(view==='studio'){
      assert.equal(await page.locator('.res-header h1').innerText(),'乌坦城坊市');
      assert.equal(await page.locator('.res-scene-caption').innerText(),'坊市长街');
    }
    if(view==='worldmap'){
      await page.locator('[data-map-region]').selectOption('qingshan');
      const side=await locationPanel();
      await capture('route','.world-side',/小医仙|厄难毒体|正式游戏|专属画景/);
      assert.match(await side.innerText(),/青山镇/);
      assert.equal(await side.locator('.world-place-art,.world-location-heading p').count(),0);
      const known=await page.evaluate(()=>WorldMapBridge.getContext(false).state.discovered);
      const places=await side.locator('.world-place-list [data-id]').evaluateAll(rows=>rows.map(r=>r.dataset.id));
      assert.ok(places.includes('qingshan')&&places.every(id=>known.includes(id)));
      const search=side.locator('[aria-label="搜索已知地点"]');
      await search.fill('风雷山脉');
      assert.equal(await side.locator('.world-place-list [data-id=leishan]').count(),1);
      await capture('mountain-search','.world-side',/大会区域/);
      await search.fill('石漠城附近');
      assert.equal(await side.locator('.world-place-list [data-id="lotus-cave"]').count(),0);
    }
  }
  await page.evaluate(()=>DoupoPanels.rankings('beauties'));
  await capture('beauties','#game-view-flames',/美杜莎|云韵|古族|熏儿/);
  await gallery(0);
  await go('tavern');
  await page.evaluate(()=>openSaveManager());
  await capture('saves','.save-library',/SAVE LIBRARY|尚未落笔/);
  await page.locator('.save-new-options summary').click();
  await page.locator('#save-new-name').fill('行前');
  await page.locator('.save-library').getByText('＋ 新建完整存档').click();
  await page.locator('.save-library').getByText('读取存档',{exact:true}).first().waitFor();
  await capture('saved','.save-library',/SAVE LIBRARY|尚未落笔/);
  assert.match(await page.locator('.save-library').innerText(),/行前/);
  await page.evaluate(()=>closeAllModals());
  await go('summary');await tab('skills');
  await page.locator('.skill-forge').getByText('试招',{exact:true}).first().click();
  await page.frameLocator('.battle-overlay iframe').locator('#recent').waitFor({state:'attached'});
  await page.waitForFunction(()=>document.querySelector('.battle-overlay iframe').contentDocument.body.innerText.includes('赤衣刀客'));
  await capture('practice','.battle-overlay',/隔离/);
  const battle=page.frameLocator('.battle-overlay iframe').locator('body');
  const battleText=(await battle.innerText()).replace(/\s+/g,' ');
  console.log('battle',battleText.slice(0,380));
  assert.doesNotMatch(battleText,/隔离|测试桩|开发者|本地结算/);
  assert.match(battleText,/确认出招/);
  await page.locator('.battle-modal-bar button').click();
  await go('studio');
  await page.locator('#res-intent').fill('我只问价。');
  await page.locator('#game-view-studio').getByText('写入草稿 ↗',{exact:true}).first().click();
  const draft=await input.inputValue();
  console.log('market draft',draft);
  assert.match(draft,/药草|药材/);assert.match(draft,/我只问价/);
  assert.doesNotMatch(draft,/结算|不得|不代表|地点校验|模型|系统/);
  await capture('market','#game-view-tavern');
  await go('quests');
  await page.locator('[data-wutan-action=accept]').click();
  await page.locator('[data-wutan-action=prepare]').first().waitFor();
  await capture('accepted','#game-view-quests',/本地规则|模块|正文不会/);
  if(await page.locator('.quest-jump').isVisible()){
    await page.locator('.quest-jump').click();
    assert.equal(await page.evaluate(()=>document.activeElement.id),'quest-active');
  }
  await go('summary');await tab('basic');
  await capture('goal','#summary-body',/去任务页处理.*查看任务/);
  const quest=page.locator('#summary-body button').filter({hasText:/前往任务页办理/});
  await quest.click();
  await page.locator('[data-wutan-action=prepare][data-choice=patient]').click();
  await capture('investigation','#game-view-quests');
  await page.locator('[data-wutan-action=resolve][data-choice=verify]').click();
  await page.locator('[data-wutan-action=claim]').click();
  await capture('settled','#game-view-quests');
  assert.equal(await page.locator('#quest-active').count(),0);
  assert.match(await page.locator('.quest-ledger').innerText(),/已完成\s*1[\s\S]*报酬已结清/);
  assert.equal(await input.inputValue(),draft);
  await go('tavern');await input.fill('');
  await go('summary');await tab('memory');
  page.once('dialog',dialog=>dialog.accept('桥头的药摊只在清早开张。'));
  await page.getByText('记一件事',{exact:true}).click();
  await page.locator('#summary-body').getByText('桥头的药摊只在清早开张。').waitFor();
  await capture('note','#summary-body',/楼层|组摘录|记忆表|自动索引/);
  // Imported life with an unconfirmed lead, a friend and a single rumor.
  await page.evaluate(()=>{
    GameState.player.relationships=[
      {name:'云韵',status:'单方听闻',role:'过路剑客',location:'青山镇',affinity:91,realm:'斗皇'},
      {name:'雅妃',status:'已相识',role:'拍卖师',affinity:12,desc:'曾在坊市碰面。'},
      {name:'周掌柜',status:'线索待确认',attitude:'观望',location:'青山镇药铺'}];
    GameState.player.flameChronicle={version:2,records:{19:{stage:'heard',events:[
      {source:'rumor',kind:'clue',id:'trail',time:'午后',evidence:'客商说曾在沙漠中见过青莲地心火。'}]}}};
  });
  await tab('relationships');
  await capture('relations','#summary-body',/好感度 91|斗皇/);
  assert.match(await page.locator('#summary-body').innerText(),/好感度 12/);
  await go('personnel');
  await capture('contacts','#game-view-personnel',/信任 91|好感 91|斗皇/);
  const lead=page.locator('.people-card').filter({hasText:'云韵'});
  assert.equal(await lead.locator('img').count(),0);
  check(/线索待确认.*观望/s.test(await page.locator('.people-card').filter({hasText:'周掌柜'}).innerText()),'missing known lead context');
  check((await lead.innerText()).includes('青山镇'),'missing rumor location');
  await lead.locator('[data-person-action=chat]').click();
  assert.match(await input.inputValue(),/打听.*云韵/);
  await input.fill('');
  await go('flames');await page.evaluate(()=>DoupoPanels.rankings('flames'));
  await page.locator('.fire-row[data-rank="19"]').click();
  await capture('rumor','#fire-atlas',/陨落心炎|净莲妖火|美杜莎|佛怒火莲|已收服本体/);
  assert.match(await page.locator('#fire-detail').innerText(),/客商说/);
  assert.equal(await page.locator('.fire-row').count(),1);
  assert.equal(await page.locator('#fire-tab-refine,#fire-tab-lore,#fire-tab-fusion').count(),0);
  check(!(await page.locator('#fire-detail').innerText()).includes('尚无可调动的火种'),'unneeded control status for hearsay');
  await page.locator('.fire-investigate').first().click();
  assert.match(await input.inputValue(),/查清.*青莲地心火.*\n.*客商说/);
  await input.fill('');
  await page.evaluate(()=>{
    const record=GameState.player.flameChronicle.records[19];
    record.stage='contact';
    record.events.push({source:'seen',kind:'discovery',id:'contact',time:'夜半',evidence:'云舟在石室接触到了青莲地心火本体。'});
    GameState.player.skills.push({name:'落叶掌',type:'技',grade:'黄'});
  });
  await go('summary');await tab('skills');
  await page.locator('.skill-forge details>summary').first().click();
  await capture('technique','#summary-body',/正文习得原句|基础斗气修炼法 · /);
  assert.match(await page.locator('.skill-forge').innerText(),/落叶掌/);
  await go('flames');
  if(await page.locator('.fire-back').isVisible())await page.locator('.fire-back').click();
  await page.locator('.fire-row[data-rank="19"]').click();
  await page.locator('#fire-tab-refine').click();
  await capture('refine','#fire-panel-refine',/仅拟定聊天草稿|原句|焚诀|血莲丹|冰灵寒泉|纳灵|不计入|合火规则/);
  assert.match(await page.locator('#fire-panel-refine').innerText(),/护持材料/);
  await page.locator('#fire-tab-fusion').click();
  await capture('fusion','#fire-panel-fusion',/正文已证实|创角天赋|佛怒火莲|焚诀|调用权/);
  await page.locator('#fire-tab-trail').click();
  if(await page.locator('.fire-back').isVisible())await page.locator('.fire-back').click();
  await page.locator('button.bond-enter').click();
  await capture('chart','#fire-atlas',/陨落心炎|净莲妖火|美杜莎|佛怒火莲/);
  assert.equal(await page.locator('.bond-node').count(),1);
  await page.evaluate(()=>DoupoPanels.rankings('beauties'));
  await capture('roster','#game-view-flames',/云韵|小医仙|云芝|美杜莎/);
  await gallery(1);
  assert.equal(await page.locator('.portrait-card').count(),1);
  const lookup=page.locator('#beauty-search');
  await lookup.fill('药师');
  await capture('roster-no-match','.beauty-gallery');
  assert.equal(await page.locator('.portrait-card:visible').count(),0);
  await page.locator('#beauty-no-match button').click();
  assert.equal(await lookup.inputValue(),'');
  assert.equal(await page.locator('.portrait-card:visible').count(),1);
  await page.locator('.beauty-open').click();
  await capture('friend','.beauty-reader',/萧炎|云韵|原著|尚未接触|尚无关系记录/);
  assert.match(await page.locator('.beauty-reader').innerText(),/雅妃/);
  assert.match(await page.locator('.beauty-reader').innerText(),/曾在坊市碰面/);
  assert.deepEqual(problems,[]);
}

(async()=>{
  const server=createServer({enableRelay:false});
  server.listen(0,'127.0.0.1');await once(server,'listening');
  const url='http://127.0.0.1:'+server.address().port+'/';
  console.log('preview',process.pid,url);
  try{
    const browser=await chromium.launch();
    try{
      const width=Number(process.env.UI_WIDTH)||1100;
      for(const start of [null,{id:'lotus-cave',name:'地底岩浆洞穴'},
        {id:'beast-mountains-local-1',name:'林缘驿棚'},{id:'leishan',name:'雷山'}]){
        const page=await browser.newPage({viewport:{width,height:800},reducedMotion:'reduce'});
        try{await inspect(page,url,start);}finally{await page.close();}
      }
    }finally{await browser.close();}
  }finally{server.close();await once(server,'close');console.log('closed',!server.listening);}
})().catch(e=>{console.error(e);process.exitCode=1;});
