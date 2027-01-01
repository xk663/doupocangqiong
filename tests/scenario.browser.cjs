// Run with Playwright installed outside the static release. Pass the built
// release directory as an argument to repeat against the single-script page.
'use strict';
const assert = require('node:assert/strict');
const {readFile} = require('node:fs/promises');
const path = require('node:path');
const {once} = require('node:events');
const {chromium, firefox} = require('playwright');
const {createServer} = require('../tools/serve.cjs');

async function ready(page) {
  await page.waitForFunction(() => typeof tavernState !== 'undefined' &&
    !tavernState.isLoading && db && !initializeGamePage.pending && GameStore.canWrite());
}

async function draft(page, name) {
  await page.evaluate(async name => {
    startNewGame();
    await FeatureModules.ensureShared('birthplaces');
    CreationUI.field('name',name);
    CreationUI.field('age','19');
    CreationUI.pick('gender','male');
    CreationUI.difficulty('normal');
    CreationUI.method('quick');
    CreationUI.quickBuild('steady');
  },name);
  const selected = page.locator('#creation-scenarios [aria-pressed=true]');
  assert.equal(await selected.getAttribute('data-choice'),'original');
  assert.ok(await page.evaluate(() => {
    const host=document.querySelector('#creation-content');
    return host.scrollWidth<=host.clientWidth+1;
  }));
}

async function inspect(page, bookId) {
  const result = await page.evaluate(async () => {
    const chat=getActiveChat(), player=GameState.player;
    const before=JSON.stringify([player,chat,GameTime]);
    const input='乌坦城药车 苏掌柜 林护卫';
    const preview=await TurnRuntime.previewRequest(input);
    const request=await prepareTavernRequest(chat,input,chat.messages,false);
    const panel=document.createElement('div');
    LoreCatalogUI.library(panel);
    return {
      binding:chat.lorebookIds, card:chat.characterCard.lorebookIds,
      preview:preview.selection.books, request:request.selection.books,
      legacy:matchLorebookEntries(input,tavernState.lorebooks).some(m=>m.content.includes('罩着青布的药车')),
      prompts:[preview,request].map(p=>JSON.stringify(p.result.messages)),
      library:panel.querySelector('[data-scenario-book]')?.textContent||'',
      // The destination library may already have its own default book.
      selectable:[...panel.querySelectorAll('[data-book]')].map(el=>el.dataset.book),
      privateIds:tavernState.lorebooks.filter(b=>b.scenarioOwner).map(b=>b.id),
      unchanged:before===JSON.stringify([player,chat,GameTime]),
      scenario:Object.hasOwn(player,'scenario')
    };
  });
  assert.equal(result.unchanged,true);
  assert.equal(result.scenario,!!bookId);
  assert.equal(result.legacy,!!bookId);
  assert.deepEqual(result.binding,bookId?[bookId]:[]);
  assert.deepEqual(result.request,result.preview);
  assert.equal(result.preview.some(b=>b.name==='乌坦城药车'),!!bookId);
  assert.equal(result.preview.some(b=>b.name==='斗破苍穹世界观'),true);
  assert.equal(result.library.includes('乌坦城药车'),!!bookId);
  for(const id of result.privateIds){
    assert.ok(!result.selectable.includes(id));
    assert.equal(result.preview.some(b=>b.id===id),id===bookId);
  }
  if(bookId){
    assert.ok(!result.card.includes(bookId));
    assert.ok(result.preview.some(b=>b.id===bookId));
  }
  for(const prompt of result.prompts){
    assert.equal(prompt.includes('罩着青布的药车'),!!bookId);
    assert.doesNotMatch(prompt,/林护卫在佣兵告示处招募|把药材送往青山镇/);
  }
}

async function sendAndRewind(page,bookId){
  const result=await page.evaluate(async()=>{
    const settings=GameState.settings, preset=TurnRuntime.openingPreset().settings;
    const previous={apis:settings.apis,activeApi:settings.activeApi};
    const fetch=window.fetch,stream=preset.stream_openai,calls=[];
    const before=JSON.stringify(getActiveChat().messages);
    try {
      settings.apis=[{id:'test',url:'https://story.invalid/v1',model:'test'}];
      settings.activeApi='test';
      preset.stream_openai=false;
      window.fetch=async(url,options)=>{
        if(!String(url).startsWith('https://story.invalid/'))throw Error('Unexpected request');
        calls.push(options.body);
        return Response.json({choices:[{message:{content:'你停在路旁。'},finish_reason:'stop'}]});
      };
      await runTavernTurn('在路边停一会儿。',false);
      const chat=getActiveChat(),point=TimeRewind.snapshots.at(-1);
      const reply=chat.messages.at(-1).content;
      await rewindToSnapshot(point.id);
      return {calls,reply,restored:before===JSON.stringify(getActiveChat().messages),
        bound:GameState.player.scenario?.lorebookId,events:GameState.player.scenario?.events};
    } finally {
      Object.assign(GameState.settings,previous);
      preset.stream_openai=stream;
      window.fetch=fetch;
      saveToLocalStorage();
    }
  });
  assert.equal(result.calls.length,1);
  assert.equal(result.calls[0].includes('罩着青布的药车'),!!bookId);
  assert.doesNotMatch(result.calls[0],/林护卫在佣兵告示处招募|把药材送往青山镇/);
  assert.match(result.reply,/停在路旁/);
  assert.ok(result.restored);
  assert.equal(result.bound,bookId);
  assert.deepEqual(result.events,bookId?[]:undefined);
}

async function openMap(page){
  assert.ok(await page.evaluate(async()=>{
    if(!await switchGameView('worldmap'))return false;
    const view=await WorldMapUI.mount(document.getElementById('game-view-worldmap'));
    return view.renderPromise;
  }));
}

async function arrive(page,event,minutesLeft){
  const reached=await page.evaluate(({placeId,minute})=>{
    if(!WorldMapBridge.execute({type:'travel',targetId:placeId}))return false;
    advanceTime((minute-GameTime.hour*60-GameTime.minute)/60);
    return GameTime.hour*60+GameTime.minute===minute && saveToLocalStorage();
  },{placeId:event.placeId,minute:event.end-minutesLeft});
  assert.ok(reached,'arrive at '+event.placeId);
  await openMap(page);
}

async function mapState(page){
  return page.evaluate(()=>{
    const {scenario,exploration,history}=GameState.player;
    return {scenario,exploration,history,clock:GameTime,place:WorldState,facts:WorldMapBridge.promptContext()};
  });
}

async function checkDraft(page,npcId){
  const result=await page.evaluate(async npcId=>{
    const progress=()=>JSON.stringify([GameStore.read(),getActiveChat(),TimeRewind.snapshots,localStorage.getItem('doupo_runtime')]);
    const before=progress();
    WorldMapBridge.refresh();
    WorldMapBridge.talkIntent(npcId);
    const input=document.getElementById('tavern-input');
    const draft=input.value;
    const preview=await TurnRuntime.previewRequest(draft);
    const offered=WorldMapBridge.offerProposal('<world_action>'+JSON.stringify({type:'talk',npcId})+'</world_action>',getActiveChat().id);
    await new Promise(resolve=>setTimeout(resolve,150));
    input.value='';
    SceneDialogue.detach();
    return {offered,draft,prompt:JSON.stringify(preview.result.messages),unchanged:progress()===before};
  },npcId);
  assert.ok(result.offered && result.unchanged);
  assert.match(result.draft,/苏掌柜/);
  assert.doesNotMatch(result.prompt,/林护卫在佣兵告示处招募|把药材送往青山镇/);
  await openMap(page);
}

async function checkReplay(page){
  const before=await mapState(page);
  const committed=await page.evaluate(async()=>{
    await switchGameView('tavern');
    const first=await runTavernTurn('我看看眼前的告示。',false);
    const {sceneDialogue}=GameState.settings, {promptContext}=WorldMapBridge;
    try {
      GameState.settings.sceneDialogue={...sceneDialogue,enabled:false};
      WorldMapBridge.promptContext=()=>'不应使用重演时的地图';
      const replay=await runTavernTurn('',true);
      return [first?.committed,replay?.committed];
    } finally {
      WorldMapBridge.promptContext=promptContext;
      GameState.settings.sceneDialogue=sceneDialogue;
    }
  });
  assert.deepEqual(committed,[true,true]);
  assert.deepEqual(await mapState(page),before);
  await openMap(page);
}

async function rejectTalkSave(page,npcId){
  const failure=await page.evaluate(npcId=>{
    const read=()=>JSON.stringify([GameStore.read(),TimeRewind.snapshots,localStorage.getItem('doupo_runtime')]);
    const before=read(),set=Storage.prototype.setItem;
    let attempts=0,notice='';
    Storage.prototype.setItem=function(key,value){
      if(key!=='doupo_runtime')return set.call(this,key,value);
      attempts++;
      throw new DOMException('quota','QuotaExceededError');
    };
    try {
      const result=WorldMapBridge.execute({type:'talk',npcId},message=>{notice=message;});
      return {attempts,notice,rolledBack:result===null&&before===read(),points:TimeRewind.snapshots.length};
    } finally { Storage.prototype.setItem=set; }
  },npcId);
  assert.equal(failure.attempts,1);
  assert.ok(failure.rolledBack);
  assert.match(failure.notice,/行动已撤回/);
  return failure.points;
}

async function caravan(page){
  const calls=[];
  await page.route('**/v1/chat/completions',async route=>{
    calls.push(route.request().postData());
    await route.fulfill({json:{choices:[{message:{content:'你在告示前驻足。'},finish_reason:'stop'}]}});
  });
  const {recruitment,destination}=await page.evaluate(()=>{
    GameState.settings.apis=[{id:'test',url:location.origin+'/v1',model:'test'}];
    GameState.settings.activeApi='test';
    TurnRuntime.openingPreset().settings.stream_openai=false;
    const definition=ContentPackCore.resolveScenario(GameState.player.scenario);
    return Object.fromEntries(definition.events.map(event=>[event.id,event]));
  });
  const merchant=page.locator('.world-person').filter({hasText:'苏掌柜'});
  const guard=page.locator('.world-person').filter({hasText:'林护卫'});
  const time=page.locator('.world-weather time'),detail=page.locator('.world-detail');
  await arrive(page,recruitment,1);
  assert.equal(await time.textContent(),'09:59');
  assert.match(await merchant.innerText(),/坊市长街 · 可交谈/);
  await checkDraft(page,recruitment.npcId);
  const listing=page.locator('.world-discovery-board article').filter({hasText:'苏掌柜'});
  await page.locator('[data-map-action=encounters]').click();
  assert.match(await listing.innerText(),/坊市长街/);
  await merchant.locator('[data-map-action=talk]').click();
  assert.equal(await time.textContent(),'10:14');
  assert.match(await listing.innerText(),/佣兵告示处/);
  assert.match(await merchant.innerText(),/佣兵告示处 · 需先靠近/);
  assert.ok((await detail.innerText()).includes(recruitment.content));
  await arrive(page,destination,5);
  assert.equal(await time.textContent(),'11:55');
  for(const person of [merchant,guard])assert.match(await person.innerText(),/佣兵告示处 · 可交谈/);
  assert.equal(calls.length,0);
  await checkReplay(page);
  assert.equal(calls.length,2);
  for(const [index,request] of calls.entries()){
    const action=index?'重演':'首发';
    assert.doesNotMatch(request,/把药材送往青山镇|不应使用重演时的地图/,action);
    assert.ok(request.includes(recruitment.content),action+'应沿用已确认的招募信息');
  }
  const before=await mapState(page);
  const count=await rejectTalkSave(page,destination.npcId);
  await guard.locator('[data-map-action=talk]').click();
  assert.equal(await time.textContent(),'12:10');
  assert.match(await merchant.innerText(),/坊市长街 · 需先靠近/);
  const after=await mapState(page);
  assert.equal(after.scenario.events.length,2);
  assert.equal(after.exploration.journal.length,before.exploration.journal.length+1);
  for(const event of [recruitment,destination]){
    assert.equal(after.exploration.journal.filter(entry=>entry.text.includes(event.content)).length,1);
    assert.ok(after.facts.includes(event.content));
    assert.ok((await detail.innerText()).includes(event.content));
  }
  const points=await page.evaluate(async()=>{
    const row=await db.tavernSettings.get('rewind:'+GameState.player.lifeId);
    return row.snapshots.map(point=>point.id);
  });
  assert.equal(points.length,count+1);
  assert.equal(calls.length,2);
  await page.reload();
  await ready(page);
  await page.evaluate(()=>continueGame());
  const preview=()=>page.evaluate(async()=>JSON.stringify((await TurnRuntime.previewRequest('药车到哪？')).result.messages));
  assert.ok((await preview()).includes(destination.content));
  await openMap(page);
  assert.deepEqual(await mapState(page),after);
  assert.ok((await detail.innerText()).includes(destination.content));
  await page.evaluate(id=>rewindToSnapshot(id),points.at(-1));
  await openMap(page);
  assert.deepEqual(await mapState(page),before);
  assert.equal(await time.textContent(),'11:55');
  assert.ok(!(await detail.innerText()).includes(destination.content));
  const prompt=await preview();
  assert.ok(prompt.includes(recruitment.content));
  assert.ok(!prompt.includes(destination.content));
  assert.equal(calls.length,2);
}

async function exportLife(page){
  const expected=await page.evaluate(()=>{
    const {lifeId}=GameState.player;
    const other=tavernState.chats.find(chat=>chat.lifeId!==lifeId);
    other.messages.push(createChatMessage('user','C1-other-chat'));
    tavernState.presets.push(createPreset({name:'C1-unused-preset'}));
    tavernState.lorebooks.push(createLorebook({name:'C1-unused-book'}));
    GameState.settings.apis=[{id:'C1-source',url:location.origin+'/C1-source-url',apiKey:'C1-source-key'}];
    GameState.settings.activeApi='C1-source';
    GameState.settings.discordWebhook='C1-source-webhook';
    openSaveManager();
    return {lifeId,other:other.lifeId,active:tavernState.activeChatId,
      chats:tavernState.chats.filter(chat=>chat.lifeId===lifeId).map(chat=>chat.id).sort(),
      points:TimeRewind.snapshots.map(point=>[point.id,point.messages.map(message=>message.id)])};
  });
  const [download]=await Promise.all([page.waitForEvent('download'),page.waitForEvent('dialog'),
    page.locator('#save-export-life').click()]);
  const buffer=await readFile(await download.path());
  const raw=buffer.toString('utf8'),save=JSON.parse(raw);
  assert.deepEqual([save.type,save.scope,save.lifeVersion],['doupo-save','life',1]);
  assert.ok([2,3].includes(save.version));
  assert.ok(!raw.includes(expected.other)&&!/原版旅人|C1-other|C1-unused|C1-source/.test(raw));
  assert.equal(save.player.lifeId,expected.lifeId);
  assert.equal(save.tavern.activeChatId,expected.active);
  assert.deepEqual(save.tavern.chats.map(chat=>chat.id).sort(),expected.chats);
  assert.ok(save.tavern.chats.every(chat=>chat.lifeId===expected.lifeId));
  assert.deepEqual(save.snapshots.map(point=>point.id),expected.points.map(([id])=>id));
  const active=save.tavern.chats.find(chat=>chat.id===expected.active);
  const shared=save.tavern.lorebooks.find(book=>active.characterCard.lorebookIds.includes(book.id));
  const preset=save.tavern.presets.find(row=>row.id===active.presetId);
  assert.ok(shared&&preset);
  await page.evaluate(()=>closeAllModals());
  return {expected,bookId:shared.id,presetId:preset.id,presetName:preset.name,
    file:{name:download.suggestedFilename(),mimeType:'application/json',buffer}};
}

async function transferLife(source,target){
  const state=await mapState(source);
  const {expected,file,bookId,presetId,presetName}=await exportLife(source);
  await draft(target,'本机旅人');
  assert.equal(await target.evaluate(()=>confirmCreation()),true);
  const local=await target.evaluate(async({bookId,presetId})=>{
    const book=createLorebook({id:bookId,name:'本机资料',engineVersion:2});
    const preset=createPreset({id:presetId,name:'本机预设'});
    await db.lorebooks.add(book);
    await db.presets.add(preset);
    tavernState.lorebooks.push(book);
    tavernState.presets.push(preset);
    GameState.settings.apis=[{id:'C1-target',url:location.origin+'/v1',apiKey:'C1-target-key'}];
    GameState.settings.activeApi='C1-target';
    GameState.settings.discordWebhook='C1-target-webhook';
    if(!saveToLocalStorage())throw Error('目标环境保存失败');
    openSaveManager();
    return {lifeId:GameState.player.lifeId,chatId:getActiveChat().id,bookId,presetId};
  },{bookId,presetId});
  await Promise.all([target.waitForEvent('dialog'),target.locator('#save-import-life').setInputFiles(file)]);
  await target.waitForFunction(lifeId=>!SaveManager.isBusy()&&GameState.player.lifeId===lifeId,expected.lifeId);
  await openMap(target);
  assert.deepEqual(await mapState(target),state);
  await target.reload();
  await ready(target);
  await target.evaluate(()=>continueGame());
  const restored=await target.evaluate(async local=>{
    const preview=await TurnRuntime.previewRequest('药车到哪？');
    const {activeApi,apis,discordWebhook}=GameState.settings;
    const previous=await db.chats.get(local.chatId);
    return {active:tavernState.activeChatId,previous:previous?.lifeId,
      chats:tavernState.chats.filter(chat=>chat.lifeId===GameState.player.lifeId).map(chat=>chat.id).sort(),
      points:TimeRewind.snapshots.map(point=>[point.id,point.messages.map(message=>message.id)]),
      saves:SaveManager.read().map(row=>[row.kind,row.player.lifeId]),
      device:[activeApi,apis[0].apiKey,discordWebhook],
      local:[(await db.lorebooks.get(local.bookId))?.name,(await db.presets.get(local.presetId))?.name],
      books:preview.selection.books,preset:[preview.selection.preset.id,preview.selection.preset.name],
      prompt:JSON.stringify(preview.result.messages)};
  },local);
  assert.deepEqual(restored.device,['C1-target','C1-target-key','C1-target-webhook']);
  assert.deepEqual(restored.local,['本机资料','本机预设']);
  assert.equal(restored.previous,local.lifeId);
  assert.deepEqual(restored.saves,[['recovery',local.lifeId]]);
  assert.equal(restored.active,expected.active);
  assert.deepEqual(restored.chats,expected.chats);
  assert.deepEqual(restored.points,expected.points);
  assert.notEqual(restored.preset[0],presetId);
  assert.equal(restored.preset[1],presetName);
  assert.ok(restored.books.some(book=>book.id!==bookId&&book.name==='斗破苍穹世界观'));
  assert.ok(restored.books.some(book=>book.id===state.scenario.lorebookId));
  assert.match(restored.prompt,/林护卫在佣兵告示处招募/);
  assert.doesNotMatch(restored.prompt,/把药材送往青山镇/);
  await openMap(target);
  assert.deepEqual(await mapState(target),state);
  await target.locator('.world-person [data-map-action=talk][data-npc=lin-guard]').click();
  assert.match(await target.locator('.world-detail').innerText(),/把药材送往青山镇/);
  await target.evaluate(id=>rewindToSnapshot(id),expected.points.at(-1)[0]);
  assert.deepEqual(await mapState(target),state);
}

async function exercise(engine,url) {
  const browser=await engine.launch();
  try {
    const pages=await Promise.all([390,1280,1280].map(width=>browser.newPage({viewport:{width,height:844}})));
    const errors=[];
    for(const page of pages){
      page.setDefaultTimeout(12000);
      page.on('pageerror',error=>errors.push(error.message));
      page.on('dialog',dialog=>dialog.accept());
      await page.goto(url);
      await ready(page);
    }
    const [first,second,third]=pages;
    const select=()=>first.locator('#creation-scenarios [data-choice=wutan-caravan]').click();
    const counts=page=>page.evaluate(async()=>[await db.chats.count(),await db.lorebooks.count(),
      tavernState.chats.length,tavernState.lorebooks.length]);
    const initial=await counts(first);
    await draft(first,'弃稿');
    await select();
    await first.locator('.creation-rail-back').click();
    assert.deepEqual(await counts(first),initial);
    await draft(first,'随车旅人');
    await select();
    assert.match(await first.locator('.creation-opening-preview').textContent(),/罩着青布的药车/);
    const failure=await first.evaluate(async()=>{
      const write=db.tavernSettings.put;
      let attempted=false;
      db.tavernSettings.put=async()=>{attempted=true;throw Error('模拟写入失败');};
      try { await confirmCreation(); }
      finally { db.tavernSettings.put=write; }
      return [attempted,GameState.phase,GameState.player.creationScenarioId,GameState.player.scenario===undefined];
    });
    assert.deepEqual(failure,[true,'creation','wutan-caravan',true]);
    assert.deepEqual(await counts(first),initial);
    assert.equal(await first.evaluate(()=>confirmCreation()),true);
    const id=await first.evaluate(()=>GameState.player.scenario.lorebookId);
    assert.ok(id);
    await inspect(first,id);
    await first.evaluate(()=>createNewTavernChat(true));
    await inspect(first,id);
    await sendAndRewind(first,id);
    await first.reload();
    await ready(first);
    await first.evaluate(()=>continueGame());
    await inspect(first,id);
    const saved=await first.evaluate(()=>SaveManager.serialize(buildGameSnapshot()));
    assert.deepEqual(await counts(second),initial);
    await draft(first,'原版旅人');
    assert.equal(await first.evaluate(()=>confirmCreation()),true);
    await inspect(first,null);
    await sendAndRewind(first,undefined);
    const stamp=await first.evaluate(()=>getTavernReplayStamp());
    await first.reload();
    await ready(first);
    await first.evaluate(()=>continueGame());
    assert.equal(await first.evaluate(()=>getTavernReplayStamp()),stamp);
    await inspect(first,null);
    const original=await first.evaluate(()=>SaveManager.serialize(buildGameSnapshot()));
    const restore=(page,json)=>page.evaluate(data=>SaveManager.restore(JSON.parse(data)),json);
    assert.equal(await restore(first,saved),true);
    await inspect(first,id);
    assert.equal(await restore(first,original),true);
    await inspect(first,null);
    assert.equal(await restore(second,original),true);
    assert.equal(await restore(second,saved),true);
    await inspect(second,id);
    await caravan(second);
    await transferLife(second,third);
    await inspect(first,null);
    const missing=JSON.parse(saved);
    missing.player.scenario.revision++;
    assert.equal(await restore(second,JSON.stringify(missing)),true);
    await second.waitForFunction(()=>document.querySelector('#tavern-connection span')?.textContent.includes('存档管理'));
    await assert.rejects(second.evaluate(()=>TurnRuntime.previewRequest('继续')),/对应版本/);
    await assert.rejects(second.evaluate(()=>createNewTavernChat()),/对应版本/);
    await assert.rejects(second.evaluate(()=>GameTransactions.local({player:{...GameState.player}})),/对应版本/);
    assert.equal(await second.evaluate(()=>JSON.parse(SaveManager.serialize(buildGameSnapshot())).player.scenario.revision),2);
    assert.deepEqual(errors,[]);
    console.log(engine.name()+' passed · three isolated stores · single-life transfer');
  } finally { await browser.close(); }
}

async function main(){
  const root=process.argv[2]?path.resolve(process.argv[2]):path.resolve(__dirname,'..');
  const server=createServer({root,enableRelay:false});
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  try {
    const url='http://127.0.0.1:'+server.address().port+'/';
    for(const engine of [chromium,firefox])await exercise(engine,url);
  } finally { server.close(); }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
