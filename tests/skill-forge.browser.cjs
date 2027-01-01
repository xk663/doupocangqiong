'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {once}=require('node:events');
const {chromium,firefox}=require('playwright');
const {createServer}=require('../tools/serve.cjs');

async function ready(page){
 await page.waitForFunction(()=>typeof tavernState!=='undefined'&&!tavernState.isLoading&&db&&!initializeGamePage.pending&&GameStore.canWrite());
}
async function skills(page){
 await page.evaluate(()=>switchGameView('summary'));
 await page.locator('#summary-tabs [data-tab=skills]').click();
 await page.locator('.skill-forge').waitFor();
}
async function staleRequests(page){
 const states=await page.evaluate(async()=>{
  const player=GameState.player,chat=getActiveChat();
  const skill=SkillForge.rows(player,chat).find(row=>row.skill.name==='逐潮掌').skill;
  const api=GameState.settings.apis.find(item=>item.id==='forge'),endpoint=api.url;
  const original={callLLM,canWrite:GameStore.canWrite,commit:GameTransactions.commit};
  const stored=async()=>JSON.stringify([GameState.player,getActiveChat(),await db.chats.get(chat.id)]);
  const before=await stored(),checks=[];
  for(const reason of ['cancel','readOnly','progress','routeChanged','saveError']){
   let deliver,signal,writes=0;
   window.callLLM=(messages,options)=>{
    if(options.purpose!=='skill')throw Error('unexpected request');
    signal=options.signal;
    const content=JSON.stringify([JSON.parse(messages.at(-1).content).techniques[0].example]);
    return new Promise(resolve=>{deliver=()=>resolve({choices:[{message:{content}}]});});
   };
   GameTransactions.commit=()=>{writes++;throw Error('simulated draft write failure');};
   try{
    const pending=SkillForge.request([skill]);
    if(reason==='cancel')SkillForge.cancel();
    if(reason==='readOnly')GameStore.canWrite=()=>false;
    if(reason==='progress')GameState.player={...player,realm:'斗王'};
    if(reason==='routeChanged')api.url='https://changed.invalid/v1';
    deliver();await pending;
    checks.push([reason,signal.aborted,writes,SkillForge.isBusy()]);
   }finally{
    api.url=endpoint;
    GameState.player=player;window.callLLM=original.callLLM;GameStore.canWrite=original.canWrite;GameTransactions.commit=original.commit;
   }
   if(before!==await stored())throw Error(reason+' changed the player or chat');
  }
  return checks;
 });
 assert.deepEqual(states,[['cancel',true,0,false],['readOnly',false,0,false],['progress',false,0,false],['routeChanged',false,0,false],['saveError',false,1,false]]);
}
async function exercise(engine,url){
 const browser=await engine.launch();
 const page=await browser.newPage({viewport:{width:390,height:815}});
 const errors=[],calls=[],dialogs=[];
 page.setDefaultTimeout(10000);
 page.on('pageerror',error=>errors.push(error.message));
 page.on('dialog',dialog=>{dialogs.push(dialog.message());dialog.accept();});
 let reply='';
 await page.route('https://*.invalid/**',async route=>{
  const request=route.request(),body=request.postDataJSON();
  const forge=body.messages[0].content.includes('斗技编排师');
  calls.push({host:new URL(request.url()).hostname,model:body.model,forge,body});
  const content=forge?JSON.stringify(JSON.parse(body.messages.at(-1).content).techniques.map(item=>item.example)):reply;
  await route.fulfill({json:{choices:[{message:{content},finish_reason:'stop'}]}});
 });
 try{
  await page.goto(url);await ready(page);
  assert.equal(await page.evaluate(async()=>{
   startNewGame();await FeatureModules.ensureShared('birthplaces');
   CreationUI.field('name','试招旅人');CreationUI.field('age','19');CreationUI.pick('gender','male');
   CreationUI.difficulty('normal');CreationUI.method('quick');CreationUI.quickBuild('steady');
   return confirmCreation();
  }),true);
  await page.evaluate(async()=>{
   const settings=GameState.settings;
   settings.apis=['default','story','forge'].map(id=>({id,url:`https://${id}.invalid/v1`,model:id+'-model'}));
   settings.activeApi='default';
   const preset=TavernWiring.presetFor(getActiveChat(),tavernState.presets,tavernState.tavernSettings);
   Object.assign(preset.settings,{apiId:'story',openai_model:'override',stream_openai:false});
   await db.presets.put(preset);
   tavernState.tavernSettings.pureTextMode=true;
   settings.battle={enabled:true,mode:'static',skillApiId:'forge',skillMode:'off'};
  });
  async function turn(mode,name,block='',operation='normal'){
   const before=calls.length;
   const sample=await page.evaluate(({mode,name,block})=>{
    GameState.settings.battle.skillMode=mode;
    const skill=BattlePractice.example(),evidence=skill.evidence.replace(skill.name,name);
    const blueprint={...skill.form,name};
    return name?evidence+'<battle_updates>'+JSON.stringify({skills:[{name,grade:'玄',effect:'slow',evidence}]})+'</battle_updates>'+
      (block|| (mode==='inline'?'<skill_blueprints>'+JSON.stringify([blueprint])+'</skill_blueprints>':'')):'你驻足听潮。';
   },{mode,name,block});
   reply=sample;
   await page.evaluate(async operation=>{
    const commit=GameTransactions.commit;
    if(operation==='failSave')GameTransactions.commit=proposal=>{
     if(proposal.chat?.messages.at(-1)?.role==='assistant')throw Error('simulated story write failure');
     return commit(proposal);
    };
    try{
     const text='在断潮台试练。';
     if(operation==='residence'){
      GameState.settings.sceneDialogue={enabled:true,residence:'scene'};
      GameState.settings.apis.push({id:'scene',url:'https://scene.invalid/v1',model:'scene-model'});
      if(!SceneDialogue.draft(text,'residence'))throw Error('scene draft unavailable');
      await runTavernTurn(text,false,'normal',{sceneTarget:SceneDialogue.intent(text)});
     }else await runTavernTurn(text,operation==='replay');
    }
    finally{GameTransactions.commit=commit;}
   },operation);
   await page.waitForFunction(()=>!SkillForge.isBusy()&&!MemoryUI.isBusy());
   const output=await page.evaluate(()=>({text:getActiveChat().messages.at(-1).content,entries:GameState.player.skillLibrary?.entries||[]}));
   assert.equal(output.text,operation==='failSave'?'在断潮台试练。':sample.split('<battle_updates>')[0],JSON.stringify({output,errors,calls:calls.length}));
   const sent=calls.slice(before);
   assert.equal(sent[0].host,operation==='residence'?'scene.invalid':'story.invalid');
   assert.equal(sent[0].model,operation==='residence'?'scene-model':'override');
   assert.equal(JSON.stringify(sent[0].body.messages).includes('<skill_blueprints>'),mode==='inline');
   return {sent,entries:output.entries};
  }
  assert.equal((await turn('reuse','')).sent.length,1);
  assert.equal((await turn('inline','残潮掌','<skill_blueprints>{')).entries.length,0);
  for(const [mode,name,host,model] of [['inline','回澜三叠掌'],['reuse','叠浪掌','story.invalid','override'],['custom','落潮掌','forge.invalid','forge-model']]){
   const {sent,entries}=await turn(mode,name);
   assert.equal(sent.length,host?2:1);
   if(host){
    assert.deepEqual([sent[1].host,sent[1].model,sent[1].forge],[host,model,true]);
    assert.doesNotMatch(JSON.stringify(sent[1].body.messages),/断潮台试练|你驻足听潮|playerState/);
   }
   assert.equal(entries.at(-1)?.draft?.name,name,JSON.stringify(entries));
  }
  assert.equal((await turn('custom','落潮掌')).sent.length,1);
  assert.equal((await turn('reuse','试水掌')).sent.length,2);
  const replay=await turn('reuse','穿浪掌','','replay');
  assert.equal(replay.sent.length,1);
  assert.equal(replay.entries.some(entry=>['试水掌','穿浪掌'].includes(entry.name)),false);
  await page.evaluate(()=>{GameState.settings.apis[2].enabled=false;});
  assert.equal((await turn('custom','逐潮掌')).sent.length,1);
  await page.evaluate(()=>{GameState.settings.apis[2].enabled=true;});
  await staleRequests(page);
  let count=calls.length;
  await skills(page);
  const panel=page.locator('.skill-forge');
  const row=panel.locator('details').filter({has:page.locator('summary',{hasText:'回澜三叠掌'})});
  assert.equal(await panel.evaluate(element=>element.scrollWidth<=element.clientWidth+1),true);
  const before=await page.evaluate(()=>JSON.stringify([GameState.player,getActiveChat()]));
  await row.getByRole('button',{name:'试招',exact:true}).click();
  const frame=page.frameLocator('.battle-overlay iframe');
  await frame.locator('#confirm').waitFor();
  assert.match(await frame.locator('#forecast').innerText(),/342/);
  assert.match(await frame.locator('#risk').innerText(),/86\+85\+171/);
  await frame.locator('#confirm').click();
  await frame.locator('#favorite small',{hasText:'冷却 3 次'}).waitFor();
  await page.locator('.battle-modal-bar button').click();
  assert.equal(await page.evaluate(()=>JSON.stringify([GameState.player,getActiveChat()])),before);
  await row.getByRole('button',{name:'用于实战'}).click();
  await row.locator('summary',{hasText:'已启用'}).waitFor();
  assert.equal(calls.length,count);
  await page.reload();await ready(page);await page.evaluate(()=>continueGame());await skills(page);
  assert.match(await row.locator('summary').innerText(),/已启用/);
  await row.locator('summary').click();
  await row.getByRole('button',{name:'锁定',exact:true}).click();
  await row.locator('summary',{hasText:'已锁定'}).waitFor();
  await row.locator('summary').click();
  await row.getByRole('button',{name:'解锁',exact:true}).click();
  await page.waitForFunction(()=>!GameState.player.skillLibrary.entries.some(entry=>entry.locked));
  await row.locator('summary').click();
  await row.getByRole('button',{name:'恢复前版'}).click();
  await row.locator('summary',{hasText:'基础版'}).waitFor();
  await row.locator('summary').click();
  await row.getByRole('button',{name:'本地制稿'}).click();
  await row.locator('summary',{hasText:'待试招'}).waitFor();
  assert.equal(calls.length,count);
  const batch=panel.locator('details').filter({hasText:'批量精修'});
  await batch.locator('summary').click();
  for(const name of ['残潮掌','穿浪掌','逐潮掌'])await batch.getByLabel(name,{exact:true}).check();
  await batch.getByRole('button',{name:'预览材料并制作'}).click();
  await page.waitForFunction(()=>!SkillForge.isBusy()&&!MemoryUI.isBusy());
  assert.match(dialogs.at(-1),/另调用 1 次：[\s\S]*forge-model[\s\S]*1800 tokens/);
  assert.equal(calls.length,++count);
  assert.equal(calls.at(-1).host,'forge.invalid');
  assert.equal(JSON.parse(calls.at(-1).body.messages.at(-1).content).techniques.length,3);
  assert.equal(await page.evaluate(()=>GameState.player.skillLibrary.entries.filter(entry=>entry.draft).length),6);
  await row.getByRole('button',{name:/回到第/}).click();
  await page.locator('#game-view-tavern.active').waitFor();
  const failed=await turn('reuse','卷浪掌','','failSave');
  assert.equal(failed.sent.length,1);
  assert.equal(failed.entries.length,6);
  assert.equal(await page.evaluate(()=>BattleCore.registered(GameState.player).some(skill=>skill.name==='卷浪掌')),false);
  count++;
  await page.evaluate(async()=>{
   const first=TimeRewind.snapshots[0];
   await rewindToSnapshot(first.id);
  });
  assert.equal(await page.evaluate(()=>GameState.player.skillLibrary),undefined);
  assert.equal(calls.length,count);
  const scene=await turn('reuse','回波掌','','residence');
  assert.equal(scene.sent.length,2);
  assert.deepEqual([scene.sent[1].host,scene.sent[1].model,scene.sent[1].forge],['scene.invalid','scene-model',true]);
  assert.equal(scene.entries.at(-1).draft.name,'回波掌');
  assert.deepEqual(errors,[]);
  console.log(engine.name(),'passed: 1/2/2 routes, no-op, broken block, replay, late results, failed writes, offline rehearsal, reload, lock, rollback, batch, source, rewind');
 }catch(error){
  console.error({errors,calls:calls.map(call=>call.host),dialogs:dialogs.length,screen:await page.locator('body').innerText().then(text=>text.slice(-480))});throw error;
 }finally{await browser.close();}
}
async function run(){
 const root=process.argv[2]?path.resolve(process.argv[2]):path.resolve(__dirname,'..');
 const server=createServer({root,enableRelay:false});server.listen(0,'127.0.0.1');await once(server,'listening');
 try{for(const engine of [chromium,firefox])await exercise(engine,'http://127.0.0.1:'+server.address().port+'/');}
 finally{server.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
