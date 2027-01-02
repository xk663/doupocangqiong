'use strict';
const path=require('node:path');
const {chromium,firefox}=require('playwright'),{createServer}=require('../tools/serve.cjs');
const {once}=require('node:events');
const assert=require('node:assert/strict');
async function run(engine,url){
 const browser=await engine.launch({headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1080,height:800}});
  page.setDefaultTimeout(6000);
  const requests=[], errors=[], dialogs=[], answers=[];
  let reply='<maintext>掌柜核对了账簿。</maintext>';
  const log=(name,obj)=>console.log(engine.name(),name,JSON.stringify(obj));
  page.on('pageerror',error=>errors.push(error.message));
  page.on('dialog',dialog=>{
   dialogs.push([dialog.type(),dialog.defaultValue()]);
   const answer=answers.shift();
   return answer===null?dialog.dismiss():dialog.accept(answer==='__default__'?dialog.defaultValue():answer);
  });
  await page.route('**/*',route=>{
   const target=route.request().url();
   if(!target.startsWith(url))return route.abort();
   if(!target.endsWith('/v1/chat/completions'))return route.continue();
   requests.push(route.request().postDataJSON().messages.map(row=>row.content).join('\n'));
   return route.fulfill({json:{choices:[{message:{content:reply},finish_reason:'stop'}]}});
  });
  const ready=()=>page.waitForFunction(()=>typeof tavernState!=='undefined'&&!tavernState.isLoading&&db&&!initializeGamePage.pending&&GameStore.canWrite());
  const create=(name,scenario)=>page.evaluate(async ({name,scenario})=>{
   GameState.settings.apis=[];
   startNewGame();
   await FeatureModules.ensureShared('birthplaces');
   CreationUI.field('name',name);CreationUI.field('age','23');
   CreationUI.pick('gender','male');CreationUI.difficulty('normal');
   CreationUI.method('quick');CreationUI.quickBuild('steady');
   if(scenario)CreationUI.selectScenario(scenario);
   if(!await confirmCreation())throw Error('创角失败');
   GameState.settings.apis=[{id:'test',url:location.origin+'/v1',model:'test'}];
   GameState.settings.activeApi='test';
   return GameState.player.lifeId;
  },{name,scenario});
  await page.goto(url);await ready();
  const firstLife=await create('青云');
  await page.evaluate(async()=>{
   const preset=PresetCore.importPreset({name:'记账',stream_openai:false,
    prompts:[{identifier:'visits',content:'{{incvar::到访}}{{incglobalvar::到访}}{{incvar::档案.次数}}核对/{{.到访}}/{{$到访}}/{{.档案.次数}}/金币[{{game.金币}}]'},
       {identifier:'main',content:'主提示'},{identifier:'disabled',content:'{{incvar::未选}}'}],
    prompt_order:[{character_id:100001,order:[{identifier:'visits',enabled:true},{identifier:'main',enabled:true},{identifier:'disabled',enabled:false},{identifier:'worldInfoBefore',enabled:true},{identifier:'chatHistory',enabled:true}]}]
   },'visits');
   await db.presets.put(preset);tavernState.presets.push(preset);
   tavernState.tavernSettings.activePresetId=preset.id;
   const chat=getActiveChat();chat.presetId=preset.id;
   chat.characterCard={...chat.characterCard,system_prompt:'卡片提示{{incvar::卡片}}',description:'{{incvar::描述}}',lorebookIds:['shop']};
   tavernState.lorebooks.push({id:'shop',name:'店铺',entries:[
    {id:'hit',keys:['药铺'],content:'店铺{{incvar::世界书}}',placement:'before'},
    {id:'miss',keys:['XYZ未命中'],content:'{{incvar::漏选}}',placement:'before'}]});

  });
  const read=()=>page.evaluate(async()=>{
   const c=getActiveChat(), player=GameState.player;
   const stored=await db.chats.get(c.id);
   return {history:c.variableHistory||[],local:c.variables,shared:player.storyGlobals??{},locks:c.variableLocks??[],glocks:player.storyGlobalLocks??[],
    last:[c.messages.at(-1)?.role,c.messages.at(-1)?.content?.length],stored:JSON.stringify(c.variables)===JSON.stringify(stored.variables),
    historyStored:JSON.stringify(c.variableHistory)===JSON.stringify(stored.variableHistory),gold:Economy.gold};
  });
  const send=async(input,content)=>{
   const count=requests.length;
   reply=content;
   const result=await page.evaluate(text=>runTavernTurn(text,false),input);
   assert.equal(requests.length,count+1);
   const sent=requests.at(-1);
   return {result, sent};
  };
  const open=async()=>{
   await page.evaluate(()=>switchGameView('summary'));
   await page.locator('[data-tab="variables"]').click();
  };
  const close=()=>page.evaluate(()=>switchGameView('tavern'));
  const section=scope=>page.locator('#summary-body section').filter({has:page.locator('h4',{hasText:scope})});
  const row=(scope,key)=>section(scope).locator('.summary-kv').filter({has:page.locator('.key',{hasText:new RegExp('^'+key+'$')})});
  const action=async(scope,key,label,...args)=>{
   answers.push(...args);
   await (key?row(scope,key):section(scope)).getByRole('button',{name:label,exact:true}).click();
   await page.waitForFunction(()=>!MemoryUI.isBusy());
  };
  const local='会话变量';
  async function shot(name) {
   if (!process.env.VAR_SHOTS || engine!==chromium) return;
   await page.evaluate(()=>document.fonts.ready);
   await page.locator('#summary-body').screenshot({path:path.join(process.env.VAR_SHOTS,name+'.png'),animations:'disabled'});
  }
  const first=await send('去药铺。{{incvar::输入}}','<maintext>来客。</maintext><upstore>set:账簿:一</upstore>');
  assert.equal(first.result.status,'committed');
  await open();
  await shot('variables');
  await page.setViewportSize({width:390,height:844});
  await shot('mobile');
  assert.ok(await page.locator('#summary-body').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  const buttonTops=await row(local,'档案').getByRole('button').evaluateAll(items=>items.map(item=>item.offsetTop));
  assert.equal(buttonTops.length,3);
  assert.equal(new Set(buttonTops).size,1);
  await page.setViewportSize({width:1080,height:800});
  await action(local,'档案','编辑','__default__');
  assert.deepEqual((await read()).local.档案,{次数:1});
  assert.equal(dialogs.at(-1)[1],'{"次数":1}');
  assert.ok(first.sent.includes('档案: {"次数":1}'));
  assert.ok(first.sent.includes('金币['+(await read()).gold+']'));
  assert.equal((await read()).local.卡片,undefined);
  assert.equal((await read()).local.世界书,1);
  assert.equal((await read()).local.输入,undefined);
  assert.equal((await read()).local.未选,undefined);
  await action(local,'档案','编辑','{');
  assert.deepEqual((await read()).local.档案,{次数:1});
  await action(local,'档案','编辑','{"次数":4,"书名":"药方"}');
  await shot('edited');
  assert.equal(await page.locator('#summary-body [data-story-assist] [name=tools]').count(),1);
  await page.locator('[data-variables] details summary').click();
  await page.locator('[data-variables] input[type=search]').fill('档案');
  await action(local,'档案','锁定');
  assert.equal(await page.locator('[data-variables] details[open]').count(),1);
  assert.equal(await page.locator('[data-variables] input[type=search]').inputValue(),'档案');
  await page.locator('[data-variables] input[type=search]').clear();
  await action(local,'','新增变量','档案.旁支','误写');
  answers.length=0;
  assert.equal((await read()).local['档案.旁支'],undefined);
  await close();
  const second=await send('查账','正文<upstore>set:档案.次数:88 set:行程:乌坦城 南门 toggle:在场</upstore><var name="档案.旧值" value="99"/>');
  assert.equal(second.result.status,'committed');
  assert.ok(second.sent.includes('核对/2/2/4/'));
  const locked=await read();
  assert.ok(locked.historyStored);
  assert.equal(locked.local.在场,true);
  assert.equal(locked.local.行程,'乌坦城 南门');
  assert.equal(locked.local['档案.次数'],undefined);
  assert.equal(locked.local['档案.旧值'],undefined);
  assert.deepEqual(locked.local.档案,{次数:4,书名:'药方'});
  assert.ok(locked.history.some(h=>h.blocked&&h.name==='档案.次数'));
  await open();
  const history=page.locator('#summary-body details').filter({hasText:'变更记录'});
  await history.locator('summary').click();
  for(const label of ['手动','预设','世界书','回复','锁定'])assert.ok((await history.innerText()).includes(label),label);
  await history.scrollIntoViewIfNeeded();
  await shot('history');
  await close();
  const empty=await send('空回合','<upstore>addSmallSum:清单:3</upstore>');
  assert.equal(empty.result.status,'failed');
  const after=await read();
  assert.equal(after.last[0],'user');
  for(const key of ['local','shared','history'])assert.deepEqual(after[key],locked[key]);
  reply='本次有正文。<upstore>addSmallSum:清单:3</upstore>';
  const retry=()=>page.evaluate(()=>runTavernTurn('',true));
  assert.equal((await retry()).status,'committed');
  const retried=await read();
  assert.equal(retried.local.清单,3);
  assert.equal(retried.shared.到访,3);
  assert.equal((await retry()).status,'committed');
  assert.equal((await read()).history.length,retried.history.length);
  assert.equal((await read()).history.filter(entry=>entry.name==='清单').length,1);
  await page.evaluate(()=>rewindToSnapshot(TimeRewind.snapshots.at(-1).id));
  assert.deepEqual((await read()).history,locked.history);
  assert.deepEqual((await read()).local,locked.local);
  const tooMany=await send('再查账','正文<upstore>'+Array.from({length:513},(_,i)=>'set:记录'+i+':1').join('\n')+'</upstore>');
  assert.equal(tooMany.result.status,'failed');
  assert.deepEqual((await read()).local,locked.local);
  reply='正常的回复。';
  assert.equal((await retry()).status,'committed');
  const saved=await read();
  assert.ok(saved.historyStored);
  await page.reload();await ready();await page.evaluate(()=>continueGame());
  assert.deepEqual((await read()).history,saved.history);
  assert.equal((await read()).local.档案.次数,4);
  assert.equal((await read()).shared.到访,3);
  await page.evaluate(async()=>{
   await createNewTavernChat();
   const c=TavernCore.clone(getActiveChat());
   delete c.variables;
   await db.chats.put(c);
  });
  await page.reload();await ready();await page.evaluate(()=>continueGame());
  await open();
  await action(local,'','新增变量','初值','新 记录');
  const old=await read();
  assert.equal(old.local.初值,'新 记录');
  assert.ok(old.stored);
  await action(local,'','新增变量','清单.次数','3');
  await action(local,'清单','锁定');
  await action(local,'','新增变量','清单["药名"]','不写入');
  answers.length=0;
  assert.deepEqual((await read()).local.清单,{次数:'3'});
  await action(local,'清单','解锁');
  await action(local,'清单','删除');
  assert.equal((await read()).local.清单,undefined);
  assert.ok((await read()).stored);
  await action('共享变量','到访','锁定');
  await close();
  const beforeCancel=await read();
  const archives=await page.evaluate(()=>[buildGameSnapshot(),buildGameSnapshot('life')].map(snapshot=>{
   const save=JSON.parse(SaveManager.serialize(snapshot));
   const chat=save.tavern.chats.find(item=>item.id===save.tavern.activeChatId);
   return {history:chat.variableHistory,locks:save.player.storyGlobalLocks};
  }));
  for(const archive of archives)assert.deepEqual(archive,{history:beforeCancel.history,locks:['到访']});
  await page.evaluate(()=>{
   GameState.settings.apis=[{id:'test',url:location.origin+'/v1',model:'test'}];
   GameState.settings.activeApi='test';
  });
  await page.evaluate(()=>TurnRuntime.previewRequest('暂不记账').then(()=>true));
  assert.deepEqual(await read(),beforeCancel);
  let interrupted=false;
  await page.route('**/v1/chat/completions',async route=>{
   interrupted=true;
   await page.evaluate(()=>stopTavernStream());
   await route.abort('aborted');
  },{times:1});
  const cancelled=await page.evaluate(()=>runTavernTurn('暂不记账',false));
  assert.ok(interrupted);
  assert.equal(cancelled.status,'cancelled');
  const afterCancel=await read();
  for(const key of ['local','shared','history','glocks'])assert.deepEqual(afterCancel[key],beforeCancel[key]);
  assert.ok(afterCancel.stored && afterCancel.historyStored);
  const other=await send('另一间店','掌柜问好。');
  assert.equal(other.result.status,'committed');
  assert.equal((await read()).shared.到访,3);
  assert.equal((await read()).local.到访,1);
  assert.ok((await read()).history.some(entry=>entry.scope==='shared'&&entry.name==='到访'&&entry.blocked));
  await page.evaluate(async()=>{if(!await confirmReturnToTitle())throw Error('未返回标题')});
  assert.notEqual(await create('江河','wutan-caravan'),firstLife);
  assert.deepEqual((await read()).shared,{});
  assert.deepEqual((await read()).glocks,[]);
  assert.ok(await page.evaluate(()=>!!GameState.player.scenario));
  const guarded=await send('查看药车','药车停在路边。<upstore>set:player.location:新址 set:player.约定:南门</upstore>');
  assert.equal(guarded.result.status,'committed');
  const final=await read();
  assert.deepEqual(final.local.player,{约定:'南门'});
  assert.ok(final.historyStored);
  assert.ok(final.history.some(entry=>entry.name==='player.location'&&entry.blocked&&entry.reason==='protected'));
  await open();
  await history.locator('summary').click();
  assert.match(await history.innerText(),/player\.location\s+受游戏规则保护，未更改/);
  await shot('protected');
  assert.deepEqual(errors,[]);
  log('passed',{object:true,locks:true,emptyRejected:true,retry:true,history:true,capacity:true,legacy:true,settings:true,scenario:true,newLife:true});
 }finally{await browser.close()}
}
(async()=>{
 const server=createServer({root:path.resolve(__dirname,'..'),enableRelay:false});
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const url='http://127.0.0.1:'+server.address().port+'/';
 console.log(process.pid,url);
 try{for(const engine of [chromium,firefox])await run(engine,url)}
 finally{await new Promise(resolve=>server.close(resolve));assert.equal(server.listening,false)}
})().catch(error=>{console.error(error);process.exitCode=1});
