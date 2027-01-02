'use strict';
const assert = require('node:assert/strict');
const {once} = require('node:events');
const path = require('node:path');
const {chromium, firefox} = require('playwright');
const {createServer} = require('../tools/serve.cjs');

async function exercise(engine, url) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({viewport:{width:1040,height:760}});
    const errors = [], calls = [], summaries=[], toolRounds=[];
    let failSummary=false;
    page.setDefaultTimeout(9000);
    page.on('pageerror', error => errors.push(error.message));
    page.on('dialog', dialog => dialog.accept());
    const replies = ['约定三日后到药铺交货。', '改为当场交货。', '掌柜取出账簿。'];
    await page.route('**/v1/chat/completions', route => {
      const request=route.request().postDataJSON();
      const messages=request.messages;
      const reply=content=>route.fulfill({json:{choices:[{message:{content},finish_reason:'stop'}]}});
      if(messages[0].content.startsWith('你是故事记录员')){
        const chapter=messages[0].content.includes('章节摘要');
        summaries.push(chapter?'chapter':'short');
        if(failSummary)return route.fulfill({status:503,body:'整理失败'});
        return reply(chapter?'本章药铺交易结束。':'药铺约定 '+summaries.length);
      }
      if(request.tools){
        toolRounds.push(request);
        if(messages.at(-1).role==='tool')return reply('<maintext>行囊核对完毕。</maintext>');
        return route.fulfill({json:{choices:[{message:{content:'不应保存',tool_calls:[{id:'bag',type:'function',function:{name:'list_inventory',arguments:'{}'}}]},finish_reason:'tool_calls'}]}});
      }
      calls.push(JSON.stringify(messages));
      const text = replies.shift();
      return route.fulfill(text ? {json:{choices:[{message:{content:`<maintext>${text}</maintext><upstore>addSmallSum:账本:3</upstore>`},finish_reason:'stop'}]}} : {status:503,body:'模拟失败'});
    });
    const ready = () => page.waitForFunction(() => typeof tavernState !== 'undefined' && !tavernState.isLoading && db && !initializeGamePage.pending && GameStore.canWrite());
    await page.goto(url);
    await ready();
    await page.evaluate(async () => {
      startNewGame();
      await FeatureModules.ensureShared('birthplaces');
      CreationUI.field('name','云舟'); CreationUI.field('age','19');
      CreationUI.pick('gender','male'); CreationUI.difficulty('normal');
      CreationUI.method('quick'); CreationUI.quickBuild('steady');
      await confirmCreation();
      GameState.settings.apis=[{id:'test',url:location.origin+'/v1',model:'test'}];
      GameState.settings.activeApi='test';
      const preset=PresetCore.importPreset({name:'行旅',stream_openai:false,
        prompts:[{identifier:'visits',content:'{{incvar::到访}}{{incglobalvar::行程}}本店第{{getvar::到访}}次，行程{{getglobalvar::行程}}。{{if {{getvar::到访}} >= 2}}熟客{{else}}初见{{/if}}'}],
        prompt_order:[{character_id:100001,order:[{identifier:'visits',enabled:true},{identifier:'chatHistory',enabled:true}]}]
      },'visits');
      await db.presets.put(preset);
      tavernState.presets.push(preset);
      tavernState.tavernSettings.activePresetId = preset.id;
      getActiveChat().presetId = preset.id;
    });
    const read = () => page.evaluate(() => {
      const chat=getActiveChat();
      return {visits:chat.variables.到访, counter:chat.variables.账本, global:GameState.player.storyGlobals?.行程,
        entries:chat.memoryTable?.small?.length || 0, memory:chat.memoryTable?.small?.at(-1)?.text || ''};
    });
    const first = await read();
    const previews = await page.evaluate(async () => {
      const results = [];
      for (let index=0; index<3; index++) results.push(JSON.stringify((await TurnRuntime.previewRequest('到药铺')).result.messages));
      return results;
    });
    assert.deepEqual(await read(), first);
    assert.equal(calls.length,0);
    await page.evaluate(() => runTavernTurn('到药铺问一问交货的事。',false));
    const visit = await read();
    console.log(engine.name(), {requests:calls.length, unexpanded:calls[0]?.includes('{{incvar'), excerpts:visit.entries});
    await page.evaluate(() => switchGameView('summary'));
    await page.locator('[data-tab="memory"]').click();
    async function shot(name) {
      if (!process.env.TURN_SHOTS || engine!==chromium) return;
      await page.locator('#game-view-summary').screenshot({path:path.join(process.env.TURN_SHOTS,name+'.png'),animations:'disabled'});
    }
    await shot('memory');
    assert.equal(calls.length,1);
    for (const request of [...previews,calls[0]]) assert.ok(request.includes('本店第1次，行程1。初见'));
    assert.deepEqual([visit.visits,visit.global,visit.counter],[1,1,3]);
    assert.match(visit.memory,/约定三日/);
    assert.doesNotMatch(visit.memory,/upstore|addSmallSum/);
    await page.locator('[data-tab="variables"]').click();
    await shot('variables');
    await page.evaluate(() => switchGameView('tavern'));
    await page.evaluate(() => runTavernTurn('',true));
    const revised = await read();
    assert.deepEqual([revised.visits,revised.global,revised.counter],[1,1,3]);
    assert.match(revised.memory,/当场交货/);
    assert.doesNotMatch(revised.memory,/约定三日/);
    await page.evaluate(() => runTavernTurn('再来药铺。',false));
    assert.ok(calls[2].includes('本店第2次，行程2。熟客'));
    assert.equal(calls[2].split('当场交货').length-1,1);
    assert.equal((await read()).counter,6);
    await page.evaluate(() => rewindToSnapshot(TimeRewind.snapshots.at(-1).id));
    assert.deepEqual(await read(),revised);
    await page.evaluate(() => runTavernTurn('请求失败时不要改账本',false));
    assert.equal(calls.length,4);
    assert.deepEqual(await read(),revised);
    await page.reload(); await ready(); await page.evaluate(() => continueGame());
    assert.deepEqual(await read(),revised);
    assert.equal(summaries.length+toolRounds.length,0);
    await page.evaluate(async()=>{
      GameState.settings.apis=[{id:'test',url:location.origin+'/v1',model:'test'}];
      GameState.settings.activeApi='test';
      await rewindToSnapshot(TimeRewind.snapshots.at(-1).id);
      await switchGameView('summary');
    });
    await page.locator('[data-tab="memory"]').click();
    const assist=page.locator('[data-story-assist]');
    const settings=()=>page.locator('[data-tab="variables"]').click();
    await settings();
    await assist.locator('[name=tools]').check();
    await assist.locator('[name=enabled]').check();
    await assist.locator('[name=interval]').selectOption('1');
    await assist.locator('[name=chapters]').selectOption('2');
    await page.evaluate(()=>switchGameView('tavern'));
    for(let index=0;index<2;index++){
      const count=await page.evaluate(()=>getActiveChat().messages.length);
      await page.evaluate(()=>runTavernTurn('查看行囊。',false));
      const state=await page.evaluate(()=>({count:getActiveChat().messages.length,reply:getActiveChat().messages.at(-1).content}));
      assert.equal(state.count,count+2);
      assert.match(state.reply,/行囊核对完毕/);
      await page.waitForFunction(expected=>StoryAssist.context(getActiveChat(),getActiveChat().messages).summaries.length===expected,index?3:1);
    }
    assert.deepEqual(summaries,['short','short','chapter']);
    assert.equal(toolRounds.length,4);
    assert.equal(toolRounds[1].messages.at(-1).tool_call_id,'bag');
    assert.ok(Array.isArray(JSON.parse(toolRounds[1].messages.at(-1).content).items));
    await page.evaluate(()=>switchGameView('summary'));
    await page.locator('[data-tab="memory"]').click();
    await assist.locator('[data-notes] summary').first().click();
    await assist.evaluate(element=>element.scrollIntoView({block:'center'}));
    await shot('assist');
    await page.setViewportSize({width:390,height:844});
    await assist.evaluate(element=>element.scrollIntoView({block:'center'}));
    await shot('assist-mobile');
    assert.ok(await assist.evaluate(element=>element.scrollWidth<=element.clientWidth+1));
    await page.evaluate(()=>rewindToSnapshot(TimeRewind.snapshots.at(-1).id));
    assert.deepEqual(await page.evaluate(()=>StoryAssist.context(getActiveChat(),getActiveChat().messages).summaries.map(row=>row.kind)),['short']);
    await settings();
    await assist.locator('[name=enabled]').uncheck();
    await page.locator('[data-tab="variables"]').click();
    const visitRow=page.locator('#summary-body .summary-kv').filter({hasText:'到访'});
    await visitRow.getByRole('button',{name:'锁定'}).click();
    await visitRow.getByRole('button',{name:'解锁'}).waitFor();
    const locked=await read();
    await page.evaluate(async()=>{await switchGameView('tavern');await runTavernTurn('再次查看行囊。',false);});
    assert.equal((await read()).visits,locked.visits);
    assert.equal((await read()).global,locked.global+1);
    assert.equal(summaries.length,3);
    const saved=await page.evaluate(()=>{
      const archive=buildGameSnapshot();
      const single=JSON.parse(SaveManager.serialize(buildGameSnapshot('life')));
      const full=JSON.parse(SaveManager.serialize(archive));
      return [full,single].map(item=>{
        const chat=item.tavern.chats.find(candidate=>candidate.id===item.tavern.activeChatId);
        return [chat.variableLocks,chat.variables.到访,item.player.storyGlobals.行程];
      });
    });
    for(const row of saved)assert.deepEqual(row,[['到访'],locked.visits,locked.global+1]);
    const longPreview=await page.evaluate(async()=>{
      const chat=TavernCore.clone(getActiveChat());
      const preset=TavernCore.clone(tavernState.presets.find(item=>item.id===chat.presetId));
      const history=Array.from({length:500},(_,index)=>({id:String(index),role:index%2?'assistant':'user',content:index===1?'青玉商号的白瓷瓶寄放在南门。':`${index}山道行走。`.repeat(12)}));
      chat.messages=history;
      chat.memoryTable=MemoryCore.record(history,{});
      preset.settings.openai_max_context=8192;
      preset.settings.openai_max_tokens=1024;
      const preview=await prepareTavernRequest(chat,'青玉商号的白瓷瓶呢？',history,true,undefined,'normal',preset);
      return {found:JSON.stringify(preview.wire).includes('寄放在南门'),removed:preview.result.removedMessages,
        estimate:preview.result.estimatedTokens,source:preview.result.budget.memoryTrace.some(row=>row.start===2)};
    });
    assert.ok(longPreview.found&&longPreview.source&&longPreview.removed>0&&longPreview.estimate<=7168,JSON.stringify(longPreview));
    await page.evaluate(()=>switchGameView('summary'));
    await page.locator('[data-tab="variables"]').click();
    await visitRow.getByRole('button',{name:'解锁'}).click();
    await visitRow.getByRole('button',{name:'锁定'}).waitFor();
    await page.evaluate(()=>rewindToSnapshot(TimeRewind.snapshots.at(-1).id));
    assert.deepEqual(await page.evaluate(()=>getActiveChat().variableLocks),['到访']);
    await settings();
    await assist.locator('[name=enabled]').check();
    failSummary=true;
    await page.evaluate(async()=>{await switchGameView('tavern');await runTavernTurn('再核对一次行囊。',false);});
    await page.evaluate(()=>switchGameView('summary'));
    await page.locator('[data-tab="memory"]').click();
    await assist.getByText(/摘要未保存/).waitFor();
    assert.equal((await read()).global,locked.global+1);
    assert.equal((await read()).visits,locked.visits);
    assert.equal(await page.evaluate(()=>StoryAssist.context(getActiveChat(),getActiveChat().messages).summaries.length),1);
    await settings();
    await assist.locator('[name=enabled]').uncheck();
    console.log(engine.name(),'500-message prompt budget and summary error isolation passed');
    await page.evaluate(()=>createNewTavernChat(true));
    const second=await read();
    assert.equal(second.visits,undefined);
    assert.equal(second.global,locked.global+1);
    assert.equal(await page.evaluate(()=>StoryAssist.context(getActiveChat(),getActiveChat().messages,{backend:'openai'}).tools),null);
    console.log(engine.name(),'lock / archives / independent sessions passed');
    console.log(engine.name(),'read-only tool rounds, short/chapter notes, rewind source filtering passed');
    assert.deepEqual(errors,[]);
    console.log(engine.name(),'preview / send / regenerate / rewind / failure / reload passed');
  } finally { await browser.close(); }
}

async function main() {
  const server=createServer({root:path.resolve(__dirname,'..'),enableRelay:false});
  server.listen(0,'127.0.0.1'); await once(server,'listening');
  const url='http://127.0.0.1:'+server.address().port+'/';
  console.log('pid',process.pid,url);
  try { for (const engine of [chromium,firefox]) await exercise(engine,url); }
  finally { await new Promise(resolve=>server.close(resolve)); assert.equal(server.listening,false); }
}
main().catch(error=>{ console.error(error);process.exitCode=1; });
