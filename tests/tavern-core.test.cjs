const {appSource,inlineScripts,CORE}=require('./helpers/app-source.cjs');
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {webcrypto} = require('node:crypto');
const core = require('../assets/js/tavern-core.js');
const html = appSource();
test('location labels collapse only adjacent repeats and preserve distinct places',()=>{
  assert.equal(core.placeLabel('魔兽山脉','魔兽山脉 · 林缘驿棚'),'魔兽山脉 · 林缘驿棚');
  assert.equal(core.placeLabel('石漠城附近 · 地底岩浆洞穴 · 地底岩浆洞穴'),'石漠城附近 · 地底岩浆洞穴');
  assert.equal(core.placeLabel('加玛帝国 · 乌坦城','乌坦城坊市'),'加玛帝国 · 乌坦城 · 乌坦城坊市');
  assert.equal(core.placeLabel('甲 · 乙 · 甲'),'甲 · 乙 · 甲');
  assert.equal(core.placeLabel(undefined,'某处'),'某处');
});
function source(name) {
  const match = html.match(new RegExp('(?:async )?function ' + name + '\\([^]*?\\n\\}'));
  assert.ok(match, name + ' exists'); return match[0];
}
function context(names, overrides = {}) {
  const elements = new Map();
  function el(id) {
    if (!elements.has(id)) elements.set(id,{id,value:'',textContent:'',style:{},appendChild(child){elements.set(child.id,child);},remove(){elements.delete(this.id);}});
    return elements.get(id);
  }
  const records = new Map(), notices = [], storage = new Map();
  function table(name) { return {async put(value){records.set(name + ':' + value.id,core.clone(value));},async bulkPut(values){for(const value of values)await this.put(value);}}; }
  const db = {chats:table('chats'),lorebooks:table('lorebooks'),presets:table('presets'),characterCard:table('characterCard'),tavernSettings:table('tavernSettings'),
    async transaction(mode,tables,callback){const previous=new Map(records);let aborted=false;try{await callback({abort(){aborted=true;}});if(aborted)throw core.abortError();}catch(e){records.clear();for(const [k,v]of previous)records.set(k,v);throw e;}}};
  const chat={id:'chat-a',messages:[],variables:{gold:10},presetId:'preset',lorebookIds:[]};
  const state = {BeautyRoster:require('../assets/js/beauty-roster.js'),BeautyChronicle:require('../assets/js/beauty-chronicle.js'),StoryQuests:require('../assets/js/story-quests.js'),TavernCore:core,LoreCatalog:require('../assets/js/lore-catalog.js'),TavernWiring:require('../assets/js/tavern-wiring.js'),DoupoUserFlames:require('../assets/js/user-flames.js'),console,AbortController,crypto:webcrypto,URL,FormData,Blob,Set,Date,
    document:{getElementById:el,createElement(){return {id:'',textContent:'',className:'',remove(){elements.delete(this.id);}};}},
    db,tavernState:{isLoading:false,isSending:false,chats:[chat],activeChatId:'chat-a',presets:[{id:'preset',settings:{}}],lorebooks:[],activeLorebookIds:[],tavernSettings:{},characterCard:{id:'active',name:'角色'}},
    GameState:{player:{name:'玩家',desireLust:0},settings:{apis:[{id:'api',url:'https://example.com/v1',apiKey:'LOCAL-SECRET'}]},phase:'title'},GameTime:{day:1},WorldState:{location:'A'},TimeRewind:{snapshots:[],maxSnapshots:20},SAVES_KEY:'doupo_saves',RACES:[],
    localStorage:{getItem(k){return storage.get(k)||null;},setItem(k,v){storage.set(k,v);}},
    showToast(msg,type){notices.push({msg,type});},renderTavernMessages(){},renderTavernSessionList(){},updateTavernInfo(){},initGameWorld(){},closeAllModals(){},renderSaveList(){},
    createChatMessage(role,content){return {id:webcrypto.randomUUID(),role,content};},getActiveChat(){return state.tavernState.chats.find(c=>c.id===state.tavernState.activeChatId);},
    assembleTavernPrompt(){return {messages:[],estimatedTokens:4,removedMessages:0};},matchLorebookEntries(){return [];},StreamParser:core.streamParser,
    applyRegexScripts(text){return text;},saveToLocalStorage(){return true;},takeSnapshot(){},createDefaultTavernSettings(){return {id:'main'};},
    ...overrides};
  require('./helpers/game-services.cjs')(state);vm.runInContext(fs.readFileSync(path.join(__dirname,'../assets/js/save-manager.js'),'utf8'),state);if(names.includes('runTavernTurn'))vm.runInContext(source('prepareTavernRequest'),state);for(const name of names)vm.runInContext(source(name),state);
  return {state,records,notices,storage,el};
}

test('all HTML entry scripts remain syntactically valid',()=>{
  for(const file of ['index.html','game.html','sillytavern.html'])for(const script of inlineScripts(file))new vm.Script(script);
  if(fs.existsSync(path.join(__dirname,'..',CORE)))new vm.Script(fs.readFileSync(path.join(__dirname,'..',CORE),'utf8'));
});
const entry=(id,keys,content,extra={})=>({id,keys,content,enabled:true,...extra});
test('lorebooks recurse through eligible entries, skip disabled entries and stop cycles',()=>{
  const books=[{id:'book',name:'book',entries:[entry('a',['alpha'],'beta'),entry('b',['beta'],'gamma'),entry('c',['gamma'],'alpha'),entry('disabled',['beta'],'secret',{enabled:false})]}];
  assert.deepEqual(core.matchLorebooks('alpha',books).map(m=>m.entry.id),['a','b','c']);
  assert.deepEqual(core.matchLorebooks('alpha',books,{maxDepth:0}).map(m=>m.entry.id),['a']);
  books[0].entries[0].noRecurse=true;
  assert.deepEqual(core.matchLorebooks('alpha',books).map(m=>m.entry.id),['a']);
});
test('selective secondary keys require primary plus the configured secondary logic',()=>{
  const book={id:'b',entries:[entry('x',['castle'],'lore',{selective:true,secondaryKeys:['rain','night'],selectiveLogic:'and'})]};
  assert.equal(core.matchLorebooks('castle rain',[book]).length,0);
  assert.equal(core.matchLorebooks('rain night',[book]).length,0);
  assert.equal(core.matchLorebooks('castle rain night',[book]).length,1);
  assert.equal(core.matchLorebooks('castle rain night',[book],{budget:1}).length,0);
});
test('custom preset keeps character/lore, nested order and message roles',()=>{
  const plan=core.promptPlan({preset:{prompts:[{identifier:'main',content:'MAIN',enabled:true},{identifier:'jailbreak',content:'LAST',role:'user',enabled:true}],prompt_order:[{character_id:100000,order:[{identifier:'main'},{identifier:'charDescription'},{identifier:'worldInfoBefore'},{identifier:'chatHistory'},{identifier:'jailbreak'},{identifier:'userInput'}]}]},characterCard:{name:'角色',description:'CHARACTER'},lorebookMatches:[{position:0,bookName:'b',entry:{content:'LORE'}}]});
  const result=core.composePrompt({plan,history:[{role:'user',content:'old'}],userInput:'CURRENT'});
  assert.deepEqual(result.messages.map(m=>m.content),['MAIN','CHARACTER','[b] LORE','old','LAST','CURRENT']);
  assert.equal(result.messages.find(m=>m.content==='LAST').role,'user');
  assert.equal(result.messages.filter(m=>m.content==='CURRENT').length,1);
});
test('disabled preset block stays excluded and depth injections use history distance',()=>{
  const plan=core.promptPlan({preset:{prompts:[{identifier:'main',content:'SECRET'},{identifier:'d',content:'DEPTH',injection_position:1,injection_depth:1}],prompt_order:[{identifier:'main',enabled:false},{identifier:'d'}]}});
  const out=core.composePrompt({plan,history:[{role:'user',content:'u'},{role:'assistant',content:'a'}],userInput:'now'});
  assert.equal(out.messages.some(m=>m.content==='SECRET'),false);
  assert.deepEqual(out.messages.map(m=>m.content),['u','DEPTH','a','now']);
});
test('context budget reserves output capacity and prunes complete old turns',()=>{
  const plan=core.promptPlan({characterCard:{description:'fixed'}});
  const result=core.composePrompt({plan,userInput:'current',history:[{role:'user',content:'x'.repeat(1000)},{role:'assistant',content:'old reply'},{role:'user',content:'recent'}],maxContext:120,maxOutput:40});
  assert.equal(result.removedMessages,2);assert.ok(result.estimatedTokens<=80);assert.equal(result.messages.at(-1).content,'current');
  assert.throws(()=>core.composePrompt({plan:core.promptPlan({characterCard:{description:'x'.repeat(1000)}}),maxContext:100,maxOutput:50}),/预算/);
});

test('runtime format instructions retain an enabled preset length rule without demanding a second short maintext',()=>{
 const {state}=context(['assembleTavernPrompt']);
 const preset={settings:{openai_max_context:131072,openai_max_tokens:65535},prompts:[{identifier:'length',role:'system',content:'可见正文不少于1500字。'},{identifier:'format',content:'正文使用<game></game>包裹。'}],prompt_order:[{character_id:100001,order:[{identifier:'length',enabled:true},{identifier:'format',enabled:true}]}]};
 const result=state.assembleTavernPrompt({preset,characterCard:{name:'角色'},userInput:'继续辨药。',preview:true});
 assert.equal(result.messages.filter(m=>m.content==='可见正文不少于1500字。').length,1);
 assert.match(result.systemMsg,/整轮只写一份完整正文/);assert.match(result.systemMsg,/字数要求统计可见正文/);
 assert.doesNotMatch(result.systemMsg,/请使用以下 Markdown 二级标题组织正文与总结/);
 assert.equal(core.requestBody({backend:'gemini',model:'gemini-fixture'},result.messages,core.presetOptions(preset),true).generationConfig.maxOutputTokens,65535);
});
test('content parsing accumulates split sections and plain text',()=>{
  let shown='';const p=core.streamParser();p.onTag((tag,text)=>{if(tag==='maintext')shown=text;});
  p.feed('## main');p.feed('text\n你好');p.feed('，世界');assert.equal(shown,'你好，世界');
  p.feed('\n## option\n- 继续');assert.equal(shown,'你好，世界');
  const plain=core.streamParser();plain.onTag((tag,text)=>shown=text);plain.feed('Hello');plain.feed(' world');assert.equal(shown,'Hello world');
});
function streamResponse(text,step=1,type='text/event-stream'){
  const bytes=new TextEncoder().encode(text);let offset=0;
  return new Response(new ReadableStream({pull(controller){if(offset>=bytes.length)return controller.close();controller.enqueue(bytes.slice(offset,offset+step));offset+=step;}}),{headers:{'content-type':type}});
}
test('SSE handles UTF-8 boundaries, CRLF, data without space, DONE and EOF remainder',async()=>{
  const payload='data:{"choices":[{"delta":{"content":"你好"}}]}\r\n\r\ndata: {"choices":[{"delta":{"content":"世界"}}]}\r\n\r\ndata:[DONE]\r\n\r\n';
  assert.equal(await core.readStream(streamResponse(payload),'openai',()=>{}),'你好世界');
  assert.equal(await core.readStream(streamResponse('data:{"choices":[{"delta":{"content":"尾部"},"finish_reason":"stop"}]}'),'openai'),'尾部');
  await assert.rejects(core.readStream(streamResponse('data:{"error":{"message":"provider failed"}}\n\n'),'openai'),/provider failed/);
});
test('Ollama NDJSON preserves final record without newline',async()=>{
  assert.equal(await core.readStream(streamResponse('{"message":{"content":"a"}}\n{"message":{"content":"b"},"done":true}'),'ollama'),'ab');
});
test('endpoint normalization accepts both base URLs and full local endpoints',()=>{
  assert.equal(core.endpoint('http://localhost:11434/api/chat','ollama'),'http://localhost:11434/api/chat');
  assert.equal(core.endpoint('http://localhost:5001/api/v1/generate/','kobold'),'http://localhost:5001/api/v1/generate');
  assert.equal(core.endpoint('https://example.com/v1/','openai'),'https://example.com/v1/chat/completions');
  assert.throws(()=>core.endpoint('javascript:alert(1)','openai'),/HTTP/);
});
test('requests pass signal and zero sampling values; Kobold JSON is decoded as text',async()=>{
  const controller=new AbortController();let sent;
  const fetcher=async(url,opts)=>{sent={url,...opts};return Response.json({results:[{text:'story'}]});};
  assert.equal(await core.request({backend:'kobold',url:'http://localhost:5001/api/v1/generate'},[],{temperature:0,top_p:0,signal:controller.signal},()=>{},fetcher),'story');
  assert.equal(sent.signal,controller.signal);assert.equal(JSON.parse(sent.body).temperature,0);
  controller.abort();await assert.rejects(core.request({url:'https://example.com'},[],{signal:controller.signal},null,fetcher),{name:'AbortError'});
});
test('redaction and JSON parsing remove credential fields and prototype keys',()=>{
  const data=core.parseJSON('{"__proto__":{"polluted":true},"settings":{"apis":[{"id":"a","apiKey":"SECRET","key":"SECRET"}],"discordWebhook":"SECRET"}}');
  const safe=core.redact(data);assert.equal(JSON.stringify(safe).includes('SECRET'),false);assert.equal({}.polluted,undefined);
  assert.deepEqual(core.applyOperations(core.parseJSON('{"gold":10}'),[{type:'addSmallSum',key:'gold',amount:3},{type:'toggle',key:'active'},{type:'set',key:'__proto__',value:'bad'}]),{gold:13,active:true});
});
test('JSON and PNG tEXt character cards preserve Unicode; invalid cards fail clearly',async()=>{
  const data={spec:'chara_card_v2',data:{name:'萧薰儿',description:'人物描述',first_mes:'你好'}};
  const chunk=Buffer.from('chara\0'+Buffer.from(JSON.stringify(data)).toString('base64'));const png=Buffer.alloc(8+12+chunk.length);Buffer.from([137,80,78,71,13,10,26,10]).copy(png);png.writeUInt32BE(chunk.length,8);png.write('tEXt',12);chunk.copy(png,16);
  const card=await core.importCard({name:'card.png',size:png.length,arrayBuffer:async()=>png.buffer.slice(png.byteOffset,png.byteOffset+png.length)});
  assert.equal(card.name,'萧薰儿');assert.equal(card.firstMessage,'你好');
  await assert.rejects(core.importCard({name:'bad.json',size:2,text:async()=>'{}'}),/名称和描述/);
});
const turnFunctions=['runTavernTurn','setTavernSendingUI','stopTavernStream','regenerateLastTavern','parseUpstore','extractVariables','mergeVariables'];
test('fixed turn trace keeps separate input and reply commits, with no new input on replay',async()=>{
  const events=[],requests=[];
  let sequence=0;
  const {state:s,notices,records}=context(turnFunctions,{
    Date:class extends Date {static now(){return 12345;}},
    crypto:{randomUUID:()=> 'fixed-'+(++sequence)},
    createChatMessage:(role,content)=>({id:role+'-fixed',role,content}),
    assembleTavernPrompt:({userInput,history,generationType})=>{
      requests.push([generationType,userInput,history.length]);
      return {messages:[{role:'user',content:userInput}],estimatedTokens:2,removedMessages:0};
    },
    callLLMStream:async messages=>{
      events.push('model:'+messages[0].content);
      return '记录'+requests.length+'<upstore>addSmallSum:gold:2</upstore>';
    }
  });
  const transaction=s.db.transaction;
  s.db.transaction=async(...args)=>{
    await transaction(...args);
    events.push('stored:'+records.get('chats:chat-a').messages.map(m=>m.role).join('/'));
  };
  await s.runTavernTurn('出发',false);
  await s.regenerateLastTavern();
  assert.deepEqual(requests,[['normal','出发',0],['regenerate','出发',0]]);
  assert.deepEqual(events,['stored:user','model:出发','stored:user/assistant','model:出发','stored:user/assistant']);
  const chat=records.get('chats:chat-a');
  assert.deepEqual(chat.messages.map(m=>m.content),['出发','记录2']);
  assert.equal(chat.messages[0].id,'user-fixed');
  assert.equal(chat.updatedAt,12345);
  assert.equal(chat.variables.gold,12);
  assert.equal(s.tavernState.isSending,false);
  assert.deepEqual(notices,[]);
});

test('stream completion gates the real turn commit and preserves an incomplete final packet', async () => {
  const partial = '正文。<upstore>addSmallSum:gold:3</upstore>';
  for (const scenario of [
    {reason:'stop', commits:true}, {done:true, commits:true},
    {reason:'length',done:true}, {}, {allow:true, commits:true},
    {allow:true,reason:'length',done:true}, {allow:true,invalid:true}, {allow:true,abort:true}
  ]) {
    const failure = require('../assets/js/tavern-failure-ui.js').create();
    const api = {backend:'openai',url:'https://example.invalid',allowUnmarkedEOF:scenario.allow};
    const packet = {choices:[{delta:{content:partial},finish_reason:scenario.reason}]};
    let calls = 0;
    const wire = 'data: ' + JSON.stringify(packet) + '\n\n' +
      (scenario.done ? 'data: [DONE]\n\n' : scenario.invalid ? 'data: {bad}\n\n' : '');
    const {state} = context(turnFunctions, {
      TavernFailureUI:failure, callLLMStream:(messages, opts, onChunk) =>
        core.request(api, messages, opts, chunk => {
          onChunk(chunk);
          if (scenario.abort) state.stopTavernStream();
        }, async () => { calls++; return streamResponse(wire); })
    });
    const player = JSON.stringify(state.GameState.player);
    await state.runTavernTurn('观察', false);
    assert.equal(calls, 1);
    assert.equal(state.getActiveChat().messages.length, scenario.commits ? 2 : 1);
    assert.equal(state.getActiveChat().variables.gold, scenario.commits ? 13 : 10);
    assert.equal(state.tavernState.isSending, false);
    if (scenario.commits || scenario.abort) assert.equal(failure.get('chat-a'), null);
    else {
      const row = failure.get('chat-a');
      assert.equal(row.phase,'response');
      assert.equal(row.body,partial);
      assert.equal(JSON.stringify(state.GameState.player),player);
    }
  }
});

test('Ollama terminal records and JSON fallback respect explicit truncation on a tolerant channel', async () => {
  const api = {backend:'ollama',url:'http://localhost:11434',allowUnmarkedEOF:true};
  const packet = {message:{content:'尾部'},done:true,done_reason:'length'};
  for (const response of [streamResponse(JSON.stringify(packet),3,'application/x-ndjson'),Response.json(packet)]) {
    let received = '';
    await assert.rejects(core.request(api,[],{onResponseText:t=>received+=t},()=>{},async()=>response),/长度上限/);
    assert.equal(received,'尾部');
  }
  await assert.rejects(core.readStream(streamResponse('{"message":{"content":"片段"},"done":false}'),'ollama'),/结束标记/);
});

function sceneGame() {
  const requests=[];
  let reply='待客如常。';
  const h=context([...turnFunctions,'assembleTavernPrompt','selectTavernOption','sendTavernMessage','continueTavernStream','callLLM','callLLMStream','resolveModel','getTavernApi'],{
    ResidenceCore:require('../assets/js/residence-core.js'),PresetCore:require('../assets/js/preset-core.js'),
    TavernCore:{...core,request:(api,msgs,opts,chunk)=>core.request(api,msgs,opts,chunk,async(url,req)=>{
      requests.push({url,body:JSON.parse(req.body)});
      if(chunk)return new Response('data: '+JSON.stringify({choices:[{delta:{content:reply}}]})+'\n\ndata: [DONE]\n\n',{headers:{'content-type':'text/event-stream'}});
      return Response.json({choices:[{message:{content:reply}}]});
    })},switchGameView(){},ResidenceUI:{clock:()=>'年一·初一',isBusy:()=>false}
  });
  const s=h.state;
  installWorldBridge(s);
  s.WorldState.specificSpot='坊市';
  h.el('tavern-input').focus=()=>{};
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../assets/js/scene-dialogue.js'),'utf8'),s);
  s.GameState.settings.apis.push(...['map','residence'].map(id=>({id,url:'https://'+id+'.example/v1',model:id+'-model'})));
  s.GameState.settings.sceneDialogue={map:'map',residence:'residence'};
  return {...h,requests,respond(text,updates=[]){reply=text+'<residence_updates>'+JSON.stringify(updates)+'</residence_updates>';}};
}

test('connection preflight honors primary, secondary, explicit and scene routes, rejecting malformed endpoints locally',async()=>{
  const h=sceneGame(), s=h.state, configs=s.GameState.settings;
  configs.activeSecondaryApi='residence';
  assert.equal(core.connection(configs,{purpose:'secondary'}).model,'residence-model');
  assert.equal(core.connection(configs,{apiId:'map',model:'override'}).model,'override');
  assert.throws(()=>core.connection(configs,{apiId:'gone'}),/停用/);
  assert.throws(()=>core.connection({apis:[{url:'https://api.openai.com/v1'}]}),/Key/);
  for(const url of ['','wrong','file:///fixture'])assert.throws(()=>core.connection({apis:[{url}]}),/地址/);
  assert.throws(()=>core.connection({apis:[{url:'https://sample.invalid',backend:'gemini'}]},{model:'!'}),/模型/);
  assert.equal(core.connection({apis:[{url:'http://localhost:11434',backend:'ollama'}]}).api.backend,'ollama');
  const input=h.el('tavern-input');
  input.value='先询问药师';
  s.tavernState.presets[0].settings.apiId='gone';
  await s.sendTavernMessage();
  assert.equal(s.getActiveChat().messages.length,0);
  assert.equal(input.value,'先询问药师');
  s.tavernState.activeChatId=null;
  s.createNewTavernChat=()=>assert.fail('must not create a chat offline');
  await s.sendTavernMessage();
  assert.equal(h.records.size,0);
  assert.equal(h.requests.length,0);
});

test('offline opening blocks every action before input, rewind or failure writes, then sends exactly once',async()=>{
  const h=sceneGame(), s=h.state, input=h.el('tavern-input');
  const options=require('../assets/js/creation-rules.js').places.find(p=>p.id==='qingshan').options;
  const chat=s.getActiveChat();
  chat.messages.push(s.createChatMessage('assistant','## maintext\n青山镇\n## option\n'+options.join('\n')));
  s.GameState.settings.apis.forEach(api=>api.enabled=false);
  s.TavernFailureUI=require('../assets/js/tavern-failure-ui.js').create();
  s.takeSnapshot=()=>s.TimeRewind.snapshots.push({});
  const snapshot=()=>JSON.stringify([s.getActiveChat(),s.TimeRewind,s.GameState.player,s.GameState.openWorldState,s.WorldState,
    h.requests.length,h.records.size,s.TavernFailureUI.get(chat.id)]);
  const before=snapshot();
  for(const option of options){
    input.value='';
    await s.selectTavernOption(option);
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(s.getActiveChat().messages.length,1);
    assert.equal(snapshot(),before);
    assert.equal(input.value,option);
  }
  input.value='打听采药的路线';
  await s.sendTavernMessage();
  await s.continueTavernStream();
  assert.equal(snapshot(),before);
  assert.equal(input.value,'打听采药的路线');
  s.GameState.settings.apis=[{id:'local',url:'http://localhost:11434/v1',backend:'openai'}];
  s.tavernState.presets[0].settings.stream_openai=false;
  await s.sendTavernMessage();
  assert.equal(h.requests.length,1);
  assert.equal(h.requests[0].body.model,'gpt-4o-mini');
  assert.deepEqual(s.getActiveChat().messages.map(m=>m.role),['assistant','user','assistant']);
  assert.equal(input.value,'');
  assert.equal(s.TimeRewind.snapshots.length,1);
  s.GameState.settings.apis=[];
  const sent=snapshot();
  await s.regenerateLastTavern();
  assert.equal(snapshot(),sent);
});

test('map and residence drafts use their configured HTTP endpoints and resolve one evidenced visit in the main chat',async()=>{
  const h=sceneGame(),s=h.state,input=h.el('tavern-input');
  const before=JSON.stringify(s.GameState.player);
  input.value='未发草稿';s.WorldMapBridge.talkIntent('su-merchant');assert.equal(input.value,'未发草稿');
  input.value='';s.WorldMapBridge.talkIntent('su-merchant');assert.equal(input.sceneDraft.npcId,'su-merchant');
  input.value='这几天坊市的生意如何？';s.SceneDialogue.edited(input);
  const preview=s.prepareTavernRequest(s.getActiveChat(),input.value,[],true);
  assert.equal(preview.requestOptions.apiId,'map');assert.equal(JSON.stringify(s.GameState.player),before);assert.equal(h.requests.length,0);
  const line='苏掌柜答应明早来访。';
  h.respond(line,[{action:'track',kind:'visit',subject:'苏掌柜',evidence:line},{action:'record',kind:'visit',title:'已经抵达',evidence:line}]);
  await s.sendTavernMessage();
  assert.equal(h.requests.length,1,JSON.stringify(h.notices));
  assert.match(h.requests[0].url,/map\.example/);assert.equal(h.requests[0].body.model,'map-model');
  assert.equal(h.requests[0].body.messages.filter(m=>m.role==='user').length,1);
  const item=s.GameState.player.sceneAgenda.items[0];assert.equal(item.status,'open');assert.equal(s.GameState.player.residence,undefined);
  assert.equal(input.value,'');assert.equal(s.GameState.player.exploration.trust['su-merchant'],0);
  s.SceneDialogue.draft('【驻地行动 · 等候】\n在门前等候。','residence');
  const arrived='苏掌柜推门而入。';h.respond(arrived,[{action:'resolve',id:item.id,evidence:arrived},{action:'record',title:'有人来了',kind:'visit',evidence:arrived}]);
  s.tavernState.presets[0].settings.stream_openai=false;
  await s.sendTavernMessage();
  assert.match(h.requests[1].url,/residence\.example/);assert.equal(h.requests[1].body.model,'residence-model');
  assert.ok(h.requests[1].body.messages[0].content.includes(item.id));
  assert.equal(s.GameState.player.sceneAgenda.items[0].status,'done');
  await s.runTavernTurn('',true);
  assert.equal(s.GameState.player.residence.events.length,1);assert.equal(s.getActiveChat().messages.length,4);
  const sent=h.requests.length, beforeReplay=JSON.stringify(s.getActiveChat());
  s.GameState.settings.apis.find(api=>api.id==='residence').enabled=false;
  await s.regenerateLastTavern();
  assert.equal(h.requests.length,sent);assert.equal(JSON.stringify(s.getActiveChat()),beforeReplay);
  assert.equal(h.records.get('tavernSettings:main').playerState.sceneAgenda.items[0].status,'done');
  assert.doesNotMatch(JSON.stringify(s.getActiveChat()),/LOCAL-SECRET/);
});

test('stale scene draft stays editable, disabled routes never silently contact another API, failed commits leave no agenda',async()=>{
  const h=sceneGame(),s=h.state,input=h.el('tavern-input');
  s.WorldMapBridge.talkIntent('su-merchant');s.WorldState.specificSpot='别处';
  await s.sendTavernMessage();assert.equal(h.requests.length,0);assert.ok(input.value);assert.equal(s.getActiveChat().messages.length,0);
  input.value='';s.SceneDialogue.draft('【驻地行动】\n看看药炉。','residence');
  s.GameState.settings.apis.find(a=>a.id==='residence').enabled=false;
  await s.sendTavernMessage();assert.equal(h.requests.length,0);assert.ok(h.notices.some(n=>n.msg.includes('停用')));
  s.GameState.settings.apis.find(a=>a.id==='residence').enabled=true;
  const line='药炉暂时停用。';h.respond(line,[{action:'track',kind:'facility',subject:'药炉',evidence:line}]);
  s.db.tavernSettings.put=async()=>{throw Error('quota');};
  assert.equal(s.getActiveChat().messages.length,0);assert.ok(input.sceneDraft);
  await s.sendTavernMessage();assert.equal(h.requests.length,1);assert.equal(s.GameState.player.sceneAgenda,undefined);
  assert.equal(s.getActiveChat().messages.length,1);
});

test('scene records stay scoped to the subject and site and reject hidden, future and negated evidence',()=>{
  const {state:s}=sceneGame(),link=s.SceneDialogue,scene=link.capture({source:'map',npcId:'su-merchant',name:'苏掌柜'});
  const line='苏掌柜答应明日来访。',track={action:'track',kind:'visit',subject:'苏掌柜',evidence:line};
  assert.equal(link.apply(undefined,[track],'<think>\n'+line+'\n</think>\n无事发生。',scene,'u1',[]),undefined);
  const agenda=link.apply(undefined,[track],line,scene,'u1',[]);
  const away={...scene,world:{location:'他城'},target:{source:'residence'}};
  assert.equal(link.relevant(agenda,away).length,0);
  assert.equal(link.relevant(agenda,{...scene,target:{npcId:'someone-else'}}).length,0);
  for(const evidence of ['苏掌柜尚未到访。','苏掌柜明天来到此地。','听说苏掌柜已经到场。']){
    const change={action:'resolve',id:agenda.items[0].id,evidence};
    assert.equal(link.apply(agenda,[change],evidence,{...scene,target:{source:'residence'}},'u2',[]).items[0].status,'open');
  }
  const cancel='苏掌柜取消了约定。';
  assert.equal(link.apply(agenda,[{action:'cancel',id:agenda.items[0].id,evidence:cancel}],cancel,{...scene,target:null},'u2',[]).items[0].status,'cancelled');
});

test('scene progress survives export/import, follows rewind and the off switch, and reads an old save without backfilling it',async()=>{
  const h=sceneGame(),s=h.state;
  for(const name of ['takeSnapshot','rewindToSnapshot','buildGameSnapshot','validateGameSnapshot','restoreGameSnapshot'])vm.runInContext(source(name),s);
  const old=s.buildGameSnapshot();
  const line='药炉暂时停用。';
  s.SceneDialogue.draft('【驻地行动】\n看一看药炉。','residence');
  h.respond(line,[{action:'track',kind:'facility',subject:'药炉',evidence:line}]);
  await s.sendTavernMessage();
  const item=s.GameState.player.sceneAgenda.items[0],save=JSON.parse(JSON.stringify(s.buildGameSnapshot()));
  assert.ok(!JSON.stringify(save).includes('LOCAL-SECRET'));
  const progress='药炉正在检修。';
  h.respond(progress,[{action:'progress',id:item.id,evidence:progress}]);
  await s.runTavernTurn('回来看看',false);
  assert.equal(s.GameState.player.sceneAgenda.items[0].evidence,progress);
  assert.equal(s.GameState.player.sceneAgenda.items[0].status,'open');
  await s.rewindToSnapshot(s.TimeRewind.snapshots.at(-1).id);
  assert.equal(s.GameState.player.sceneAgenda.items[0].evidence,line);
  await s.restoreGameSnapshot(save);
  assert.equal(s.GameState.player.sceneAgenda.items[0].id,item.id);
  s.GameState.settings.sceneDialogue.enabled=false;
  const prior=JSON.stringify(s.GameState.player.sceneAgenda);
  await s.runTavernTurn('再查看',false);
  assert.doesNotMatch(JSON.stringify(h.requests.at(-1).body.messages[0]),/【本轮场景联动】/);
  assert.equal(JSON.stringify(s.GameState.player.sceneAgenda),prior);
  await s.restoreGameSnapshot(old);
  assert.equal(s.GameState.player.sceneAgenda,undefined);
  delete s.GameState.player.exploration;
  s.prepareTavernRequest(s.getActiveChat(),'普通输入',[],true);
  assert.equal(s.GameState.player.exploration,undefined);
});
test('a failed streamed turn retains its response separately from story data with a persistent failure phase',async()=>{
 const failure=require('../assets/js/tavern-failure-ui.js').create();
 const {state}=context(turnFunctions,{TavernFailureUI:failure,callLLMStream:async(messages,opts,onChunk)=>{opts.onResponseText('已接收的片段');onChunk('已接收的片段');throw Error('模拟传输结束异常');}});
 const before=JSON.stringify(state.GameState.player);await state.runTavernTurn('继续观察',false);
 const entry=failure.get('chat-a');assert.equal(entry.phase,'response');assert.equal(entry.body,'已接收的片段');assert.equal(state.getActiveChat().messages.length,1);assert.equal(state.getActiveChat().messages[0].role,'user');assert.equal(JSON.stringify(state.GameState.player),before);
});
test('post-processing and save failures retain the full received response, and a successful replay clears the failure',async()=>{
 for(const phase of ['process','save']){
  const failure=require('../assets/js/tavern-failure-ui.js').create(),reply='完整正文。<upstore>addSmallSum:gold:3</upstore>';
  const {state}=context(turnFunctions,{TavernFailureUI:failure,callLLMStream:async()=>reply});
  let restore;
  if(phase==='process'){const original=state.StoryQuests;state.StoryQuests={...original,extract(){throw Error('模拟处理失败');}};restore=()=>state.StoryQuests=original;}
  else{const put=state.db.chats.put;state.db.chats.put=async chat=>{if(chat.messages.at(-1)?.role==='assistant')throw Error('模拟写入失败');return put(chat);};restore=()=>state.db.chats.put=put;}
  await state.runTavernTurn('行动',false);assert.equal(failure.get('chat-a').phase,phase);assert.equal(failure.get('chat-a').body,reply);assert.equal(state.getActiveChat().variables.gold,10);assert.equal(state.getActiveChat().messages.length,1);
  restore();await state.regenerateLastTavern();assert.equal(failure.get('chat-a'),null);assert.equal(state.getActiveChat().messages.length,2);assert.equal(state.getActiveChat().variables.gold,13);
 }
});

test('route warnings appear only after the response and narrative commit, and metadata survives saving',async()=>{
  const route=require('../assets/js/model-route-core.js').create('gemini-4-argon-high');route.observe({modelVersion:'gemini-3.8-flash-high'});const audit=route.result();let notices=0,finished=false;
  const {state,records}=context(turnFunctions,{ModelRouteUI:{notify(value){notices++;assert.equal(value.status,'mismatch');assert.equal(finished,true);assert.equal(state.tavernState.isSending,false);assert.equal(records.get('chats:chat-a').messages.at(-1).modelAudit.status,'mismatch');}},callLLMStream:async(messages,opts,onChunk)=>{onChunk('正文');assert.equal(notices,0);opts.onModelAudit(audit);assert.equal(notices,0);finished=true;return '正文';}});
  await state.runTavernTurn('观察',false);assert.equal(notices,1);assert.equal(state.getActiveChat().messages.at(-1).content,'正文');assert.equal(state.getActiveChat().messages.at(-1).modelAudit.requestedModel,'gemini-4-argon-high');
});

test('request target metadata shares the assistant transaction without changing narrative or secrets',async()=>{
  const target=await require('../assets/js/model-probe-core.js').target({id:'original-api',backend:'gemini',url:'http://localhost:8080',apiKey:'DO-NOT-SAVE'},'resolved-model');
  const {state,records}=context(turnFunctions,{callLLMStream:async(messages,opts)=>{opts.onRequestTarget(target);return '正常正文';}});
  await state.runTavernTurn('观察',false);
  const saved=records.get('chats:chat-a').messages.at(-1);assert.equal(saved.content,'正常正文');assert.equal(saved.modelProbeTarget.apiId,'original-api');assert.equal(saved.modelProbeTarget.model,'resolved-model');assert.doesNotMatch(JSON.stringify(saved),/DO-NOT-SAVE|apiKey/);
  const failed=context(turnFunctions,{callLLMStream:async(messages,opts)=>{opts.onRequestTarget(target);return '未保存';}});
  failed.state.db.tavernSettings.put=async()=>{throw Error('quota');};
  await failed.state.runTavernTurn('观察',false);
  assert.equal(failed.state.getActiveChat().messages.length,1);
  assert.ok(!failed.state.getActiveChat().messages.some(m=>m.modelProbeTarget));
});

test('ordinary turns do not request or persist the retired text-profile analysis',async()=>{
  const h=context(turnFunctions,{callLLMStream:async(messages,opts)=>{
    assert.equal(opts.onResponseProfile,undefined);assert.equal(opts.profileContext,undefined);return '正常正文';
  }});
  await h.state.runTavernTurn('观察',false);
  assert.equal(h.records.get('chats:chat-a').messages.at(-1).modelResponseProfile,undefined);
});

test('cancelled or failed saves cannot show a route warning for an uncommitted reply',async()=>{
  const route=require('../assets/js/model-route-core.js').create('requested');route.observe({model:'returned'});const audit=route.result();
  for(const mode of ['abort','storage','switch']){
    let warned=0;const {state}=context(turnFunctions,{ModelRouteUI:{notify(){warned++;}},callLLMStream:async(messages,opts)=>{opts.onModelAudit(audit);if(mode==='abort')state.stopTavernStream();if(mode==='switch')state.tavernState.activeChatId='other';return '正文';}});
    if(mode==='storage')state.db.tavernSettings.put=async()=>{throw Error('quota');};
    await state.runTavernTurn('观察',false);assert.equal(warned,0,mode);assert.equal(state.tavernState.chats[0].messages.filter(m=>m.role==='assistant').length,0,mode);
  }
});

test('primary game turn passes complete preset options to the non-stream transport and inspection',async()=>{
 let received;const {state}=context(turnFunctions,{callLLM:async(messages,opts)=>{received=opts;return {choices:[{message:{content:'你在院中静候。'}}]};}});
 state.tavernState.presets[0].settings={temp_openai:0,top_p_openai:.9,top_k:30,min_p:.07,repetition_penalty:1.15,seed:0,stop:['STOP'],stream_openai:false,extended_sampling:true,parameter_enabled:{presence_penalty:false}};
 await state.runTavernTurn('静候',false);
 assert.equal(received.temperature,0);assert.equal(received.top_k,30);assert.equal(received.min_p,.07);assert.equal(received.repetition_penalty,1.15);assert.equal(received.seed,0);assert.equal(received.presence_penalty,undefined);assert.deepEqual(Array.from(received.stop),['STOP']);assert.ok(received.signal);
 assert.equal(state.tavernState.lastRequestInspection.wire.top_k,30);assert.equal(state.getActiveChat().messages.at(-1).content,'你在院中静候。');
});

test('residence metadata commits with the visible reply and regeneration does not duplicate events',async()=>{
 const ResidenceCore=require('../assets/js/residence-core.js'),line='你在营帐里调息了一刻。';
 const reply=line+'<residence_updates>'+JSON.stringify([{action:'record',kind:'meditation',title:'调息一刻',evidence:line}])+'</residence_updates>';
 const {state,records}=context(turnFunctions,{ResidenceCore,callLLMStream:async()=>reply});
 state.WorldState={location:'石漠城',specificSpot:'向导营地'};
 await state.runTavernTurn('在驻地调息',false);
 assert.equal(state.GameState.player.residence.events.length,1);
 assert.ok(!state.getActiveChat().messages.at(-1).content.includes('residence_updates'));
 assert.equal(records.get('tavernSettings:main').playerState.residence.events.length,1);
 await state.runTavernTurn('',true);assert.equal(state.GameState.player.residence.events.length,1);
});
test('flame events persist atomically with narrative, hide metadata and survive regeneration without duplicates',async()=>{
 const FlameCore=require('../assets/js/flame-core.js'),line='向导听说青莲地心火藏在岩浆之中。';
 const reply=line+'<flame_updates>'+JSON.stringify([{rank:19,stage:'heard',source:'told',evidence:line}])+'</flame_updates>';
 const {state,records}=context(turnFunctions,{FlameCore,HEAVENLY_FLAMES:[{rank:19,name:'青莲地心火'}],callLLMStream:async()=>reply});
 await state.runTavernTurn('询问异火线索',false);
 assert.equal(state.GameState.player.flameChronicle.records[19].stage,'heard');assert.equal(records.get('tavernSettings:main').playerState.flameChronicle.records[19].events.length,1);assert.ok(!state.getActiveChat().messages.at(-1).content.includes('flame_updates'));
 await state.runTavernTurn('',true);assert.equal(state.GameState.player.flameChronicle.records[19].events.length,1);
});
test('failed flame turn persistence cannot advance the current life fire record',async()=>{
 const FlameCore=require('../assets/js/flame-core.js'),line='向导听说青莲地心火藏在岩浆之中。';
 const {state}=context(turnFunctions,{FlameCore,HEAVENLY_FLAMES:[{rank:19,name:'青莲地心火'}],callLLMStream:async()=>line+'<flame_updates>'+JSON.stringify([{rank:19,stage:'heard',source:'told',evidence:line}])+'</flame_updates>'});
 state.db.tavernSettings.put=async()=>{throw Error('quota');};await state.runTavernTurn('打听消息',false);assert.equal(state.GameState.player.flameChronicle,undefined);
});
test('a failed transaction cannot publish multi-fire links or a method grade, retry is atomic',async()=>{
  const fusion='林岚成功将九幽金祖火与火山石焰稳定融合。';
  const method='林岚的焚决从黄阶高级进化为玄阶低级。';
  const rows=[{rank:7,kind:'fusion',evidence:fusion},{rank:17,kind:'fusion',evidence:fusion},
    {kind:'fenjue',evidence:method}].map(row=>({...row,source:'confirmed'}));
  const {state,records}=context([...turnFunctions,'getTavernReplayStamp','retryTavernInput'],{
    ReplayGuard:require('../assets/js/replay-guard.js'),TavernFailureUI:require('../assets/js/tavern-failure-ui.js').create(),
    FlameCore:require('../assets/js/flame-core.js'),HEAVENLY_FLAMES:require('../assets/js/doupo-content.js').HEAVENLY_FLAMES,
    callLLMStream:async()=>fusion+method+'<flame_updates>'+JSON.stringify(rows)+'</flame_updates>'
  });
  const skills=[{name:'焚诀',type:'功',grade:'黄',mastery:39,desc:'自定义'}];
  Object.assign(state.GameState.player,{name:'林岚',lifeId:'duet',talents:['l2'],skills});
  state.getActiveChat().lifeId='duet';
  const put=state.db.tavernSettings.put;
  state.db.tavernSettings.put=async row=>{if(row.id==='main')throw Error('quota');return put(row);};
  await state.runTavernTurn('尝试融合',false);
  assert.equal(state.GameState.player.flameChronicle,undefined);
  assert.deepEqual(records.get('chats:chat-a').messages.map(m=>m.role),['user']);
  assert.equal(records.has('tavernSettings:main'),false);
  state.db.tavernSettings.put=put;
  const pending=state.TavernFailureUI.get('chat-a');
  assert.equal(pending.phase,'save');
  await state.retryTavernInput(pending,state.getActiveChat().messages[0].id);
  for(const player of [state.GameState.player,records.get('chats:chat-a').playerState,records.get('tavernSettings:main').playerState]) {
    assert.deepEqual(Array.from(player.flameChronicle.bonds,e=>e.result),['stable','evolved']);
    assert.equal(player.flameChronicle.bonds[1].after,'玄阶低级');
    assert.deepEqual(core.clone(player.skills),skills);
  }
});
function refinementGame() {
  const failure='林岚尝试炼化青莲地心火失败，经脉受损，消耗了血莲丹。';
  const injury='你的身体状态为经脉受损。';
  const success='林岚成功收服了青莲地心火。';
  const update=event=>'<flame_updates>'+JSON.stringify([{rank:19,source:'confirmed',...event}])+'</flame_updates>';
  const replies={
    failed:failure+injury+update({stage:'failed',kind:'failure',evidence:failure})+
      '<summary_updates>'+JSON.stringify([{field:'condition',value:'经脉受损',evidence:injury}])+'</summary_updates>',
    owned:success+update({stage:'owned',kind:'refine',holder:'林岚',evidence:success})
  };
  const fixture=context([...turnFunctions,'getTavernReplayStamp','retryTavernInput','takeSnapshot','rewindToSnapshot',
    'buildGameSnapshot','validateGameSnapshot','restoreGameSnapshot'],{
    ReplayGuard:require('../assets/js/replay-guard.js'), TavernFailureUI:require('../assets/js/tavern-failure-ui.js').create(),
    FlameCore:require('../assets/js/flame-core.js'), SummaryCore:require('../assets/js/summary-core.js'),
    HEAVENLY_FLAMES:[{rank:19,name:'青莲地心火'}],callLLMStream:async()=>replies.failed
  });
  const {state,records}=fixture;
  Object.assign(state.GameState.player,{lifeId:'refinement',name:'林岚',inventory:[{name:'血莲丹',qty:2}],skills:[{name:'焚诀',mastery:1}]});
  state.getActiveChat().lifeId='refinement';
  function check(stage) {
    for(const player of [state.GameState.player,records.get('tavernSettings:main').playerState,records.get('chats:chat-a').playerState]) {
      const record=player.flameChronicle.records[19];
      assert.equal(record.stage,stage);
      assert.equal(record.holder,stage==='owned'?'林岚':'');
      assert.deepEqual(Array.from(record.events,event=>event.evidence),stage==='owned'?[failure,success]:[failure]);
      assert.equal(player.condition,'经脉受损');
      assert.equal(player.summaryLedger.facts.length,1);
      assert.deepEqual(core.clone(player.inventory),[{name:'血莲丹',qty:2}]);
      assert.deepEqual(core.clone(player.skills),[{name:'焚诀',mastery:1}]);
    }
  }
  return {...fixture,replies,check};
}
test('a failed refinement save rolls back the reply and injury together, then retries and replays only once',async()=>{
  const {state,records,check}=refinementGame();
  const put=state.db.tavernSettings.put;
  state.db.tavernSettings.put=async row=>{if(row.id==='main')throw Error('quota');return put(row);};
  await state.runTavernTurn('尝试炼化青莲地心火',false);
  assert.equal(state.GameState.player.flameChronicle,undefined);
  assert.equal(state.GameState.player.condition,undefined);
  assert.equal(records.has('tavernSettings:main'),false);
  assert.deepEqual(records.get('chats:chat-a').messages.map(message=>message.role),['user']);
  const pending=state.TavernFailureUI.get('chat-a');
  assert.equal(pending.phase,'save');
  state.db.tavernSettings.put=put;
  await state.retryTavernInput(pending,state.getActiveChat().messages[0].id);
  assert.equal(state.TavernFailureUI.get('chat-a'),null);
  check('failed');
  await state.regenerateLastTavern();
  check('failed');
  assert.equal(state.getActiveChat().messages.length,2);
});
test('refinement success keeps the earlier failure across replay, rewind and JSON restore without settling extra rewards',async()=>{
  const {state,replies,check}=refinementGame();
  await state.runTavernTurn('尝试炼化青莲地心火',false);
  check('failed');
  state.callLLMStream=async()=>replies.owned;
  await state.runTavernTurn('重新筹备后再试',false);
  check('owned');
  const save=JSON.parse(JSON.stringify(state.buildGameSnapshot()));
  state.callLLMStream=async()=>'林岚决定休整。';
  await state.regenerateLastTavern();
  check('failed');
  await state.restoreGameSnapshot(save);
  check('owned');
  await state.rewindToSnapshot(state.TimeRewind.snapshots.at(-1).id);
  check('failed');
  assert.equal(state.getActiveChat().messages.length,2);
});
test('overview fields commit with their literal narrative evidence and regeneration stays idempotent',async()=>{
 const SummaryCore=require('../assets/js/summary-core.js'),line='你的身体状态为轻伤，伤口尚未完全恢复。',reply=line+'<summary_updates>'+JSON.stringify([{field:'condition',value:'轻伤',evidence:line}])+'</summary_updates>';
 const {state,records}=context(turnFunctions,{SummaryCore,callLLMStream:async()=>reply});await state.runTavernTurn('查看伤势',false);assert.equal(state.GameState.player.condition,'轻伤');assert.equal(records.get('tavernSettings:main').playerState.summaryLedger.facts.length,1);assert.ok(!state.getActiveChat().messages.at(-1).content.includes('summary_updates'));await state.runTavernTurn('',true);assert.equal(state.GameState.player.summaryLedger.facts.length,1);
});
test('overview field updates are not applied when turn persistence fails',async()=>{
 const SummaryCore=require('../assets/js/summary-core.js'),line='你的身体状态为轻伤，伤口尚未完全恢复。';const {state}=context(turnFunctions,{SummaryCore,callLLMStream:async()=>line+'<summary_updates>'+JSON.stringify([{field:'condition',value:'轻伤',evidence:line}])+'</summary_updates>'});state.db.tavernSettings.put=async()=>{throw Error('quota');};await state.runTavernTurn('查看伤势',false);assert.equal(state.GameState.player.condition,undefined);
});

test('failed residence turn storage never advances the in-memory residence ledger',async()=>{
 const ResidenceCore=require('../assets/js/residence-core.js'),line='杜青禾在门前向你问好。';
 const {state}=context(turnFunctions,{ResidenceCore,callLLMStream:async()=>line+'<residence_updates>'+JSON.stringify([{action:'record',kind:'visit',title:'故人来访',evidence:line}])+'</residence_updates>'});
 state.WorldState={location:'青山镇',specificSpot:'客栈'};
 state.db.tavernSettings.put=async()=>{throw Error('quota');};
 await state.runTavernTurn('等候故人',false);assert.equal(state.GameState.player.residence,undefined);
});

function installWorldBridge(state){
  state.WorldCore=require('../assets/js/world-core.js');state.DoupoWorldData=require('../assets/js/world-data.js');
  state.Economy={gold:40};state.GameTime={era:'斗气历',year:1,month:1,day:1,hour:8,minute:0,totalHours:0};state.WorldState={location:'乌坦城'};
  state.QuestSystem={quests:[],completed:[],failed:[]};state.StudioState={};
  Object.assign(state.GameState.player,{realm:'斗之气·三段',inventory:[{name:'干粮',qty:4},{name:'水囊',qty:4}]});
  state.getTimeString=()=>state.GameTime.hour+':'+state.GameTime.minute;state.renderTimeDisplay=()=>{};
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../assets/js/world-bridge.js'),'utf8'),state);
  state.WorldMapBridge.ensure();state.GameState.player.exploration.pose={sceneId:'wutan',x:48,y:50,direction:0};return state.WorldMapBridge;
}

test('actual map commit persists one runtime envelope and rewind restores location, time and goods',async()=>{
 const {state,storage}=context(['saveToLocalStorage','takeSnapshot','rewindToSnapshot','stopTavernStream']);
 const bridge=installWorldBridge(state);const before=core.clone(state.GameState.player.exploration);
 assert.ok(bridge.execute({type:'travel',targetId:'qingshan'}));assert.equal(state.GameState.player.exploration.locationId,'qingshan');assert.equal(state.GameTime.hour,14);
 const saved=JSON.parse(storage.get('doupo_runtime'));assert.equal(saved.player.exploration.locationId,'qingshan');assert.equal(saved.gameTime.hour,14);assert.equal(saved.worldState.specificSpot,'青山镇');
 const snap=state.TimeRewind.snapshots[0];assert.ok(snap);await state.rewindToSnapshot(snap.id);assert.equal(state.GameState.player.exploration.locationId,'wutan');assert.equal(state.GameTime.hour,8);assert.equal(state.GameState.player.exploration.vigor,before.vigor);
});

test('actual map quota failure rolls back player, economy, time and added snapshot',()=>{
 const {state}=context(['saveToLocalStorage','takeSnapshot']);const bridge=installWorldBridge(state);const before=JSON.stringify({player:state.GameState.player,economy:state.Economy,time:state.GameTime,world:state.WorldState,settings:state.GameState.settings});state.localStorage.setItem=()=>{throw Error('quota');};
 assert.equal(bridge.execute({type:'buy',npcId:'su-merchant',itemId:'food',qty:1}),null);
 assert.equal(JSON.stringify({player:state.GameState.player,economy:state.Economy,time:state.GameTime,world:state.WorldState,settings:state.GameState.settings}),before);assert.equal(state.TimeRewind.snapshots.length,0);
});

test('actual assembler injects map facts once and respects pure-text mode',()=>{
 const {state}=context(['assembleTavernPrompt','createPreset']);installWorldBridge(state);const opts={preset:state.createPreset(),userInput:'查看附近'};
 let text=state.assembleTavernPrompt(opts).messages.map(m=>m.content).join('\n');assert.equal((text.match(/【地图已确认事实】/g)||[]).length,1);assert.match(text,/苏掌柜/);assert.match(text,/world_action/);
 state.tavernState.tavernSettings.pureTextMode=true;text=state.assembleTavernPrompt(opts).messages.map(m=>m.content).join('\n');assert.ok(!text.includes('地图行动可选协议'));
});

test('LLM response offers a validated map action without executing or displaying the control tag',async()=>{
 const {state}=context(turnFunctions,{callLLMStream:async()=>'<maintext>可以先到青山镇看看。</maintext><world_action>{"type":"travel","targetId":"qingshan","mode":"walk"}</world_action>'});const bridge=installWorldBridge(state);
 await state.runTavernTurn('问路',false);assert.equal(state.GameState.player.exploration.locationId,'wutan');assert.equal(state.GameTime.hour,8);assert.equal(bridge.getProposal().targetId,'qingshan');assert.ok(!state.getActiveChat().messages.at(-1).content.includes('world_action'));
});

test('regenerating narrative after map travel preserves map-owned inventory and position',async()=>{
 const {state}=context(turnFunctions,{callLLMStream:async()=>'<maintext>新的叙述。</maintext>'});const bridge=installWorldBridge(state);
 await state.runTavernTurn('问路',false);assert.ok(bridge.execute({type:'travel',targetId:'qingshan'}));const before=core.clone(state.GameState.player);
 await state.runTavernTurn('',true);assert.equal(state.GameState.player.exploration.locationId,'qingshan');assert.deepEqual(state.GameState.player.inventory,before.inventory);assert.equal(state.GameTime.hour,14);
});

test('a walking character cannot start an overlapping LLM turn',async()=>{
 let calls=0;const {state,notices}=context(turnFunctions,{callLLMStream:async()=>{calls++;return 'reply';}});const bridge=installWorldBridge(state);const token=bridge.beginMovement();await state.runTavernTurn('交谈',false);assert.equal(calls,0);assert.equal(state.getActiveChat().messages.length,0);assert.ok(notices.some(n=>n.msg.includes('停步')));bridge.finishMovement(token,null);
});

test('avatar and form saves do not crowd rewind history, while the next real movement still snapshots',()=>{
 const {state,storage}=context(['saveToLocalStorage','takeSnapshot']);const bridge=installWorldBridge(state);bridge.execute({type:'appearance',avatarId:'xiaoyixian'});bridge.execute({type:'movement-mode',mode:'convoy'});assert.equal(state.TimeRewind.snapshots.length,0);assert.equal(state.GameState.player.history,undefined);assert.equal(JSON.parse(storage.get('doupo_runtime')).player.exploration.avatarId,'xiaoyixian');assert.ok(bridge.execute({type:'walk',sceneId:'wutan',x:49,y:65,mode:'convoy'}));assert.equal(state.TimeRewind.snapshots.length,1);assert.ok(state.GameState.player.history.length);assert.equal(state.GameState.player.exploration.movementMode,'convoy');
});
test('successful replay replaces one assistant and applies state updates exactly once',async()=>{
  const {state}=context(turnFunctions,{callLLMStream:async()=> '正文<upstore>addSmallSum:gold:3 toggle:active</upstore>'});
  await state.runTavernTurn('前往坊市',false);assert.equal(state.getActiveChat().variables.gold,13);assert.equal(state.getActiveChat().variables.active,true);
  await state.regenerateLastTavern();assert.equal(state.getActiveChat().messages.length,2);assert.equal(state.getActiveChat().variables.gold,13);assert.equal(state.getActiveChat().variables.active,true);
});
test('a new-life request uses its session narrator and selected location without overwriting imported cards',async()=>{
 let assembled;
 const {state}=context(turnFunctions,{WorldState:{location:'魔兽山脉外围',specificSpot:'青山镇药铺外'},assembleTavernPrompt(opts){assembled=opts;return {messages:[],estimatedTokens:0,removedMessages:0};},callLLMStream:async()=> '新的故事'});
 state.tavernState.characterCard={name:'用户导入角色',description:'保留'};
 state.getActiveChat().characterCard={name:'斗气大陆',description:'独立叙事'};
 await state.runTavernTurn('打听采药队',false);
 assert.equal(assembled.characterCard.name,'斗气大陆');assert.equal(assembled.location,'魔兽山脉外围 · 青山镇药铺外');assert.equal(state.tavernState.characterCard.name,'用户导入角色');
});
test('stopping during the input write keeps the draft and leaves no hidden message on disk',async()=>{
  let calls=0;
  const {state,records,el,notices}=context(turnFunctions,{callLLMStream:async()=>{calls++;return '成功';}});
  const composer=el('tavern-input'), put=state.db.chats.put;
  composer.value='先观察';
  state.db.chats.put=async chat=>{await put(chat);state.stopTavernStream();};
  await state.runTavernTurn(composer.value,false,undefined,{composer});
  assert.equal(calls,0);
  assert.equal(composer.value,'先观察');
  assert.doesNotMatch(notices.at(-1).msg,/重演/);
  assert.equal(state.getActiveChat().messages.length,0);
  assert.equal(records.has('chats:chat-a'),false);
  assert.equal(state.GameTransactions.isBusy(),false);
  state.db.chats.put=put;
  await state.runTavernTurn(composer.value,false,undefined,{composer});
  assert.equal(calls,1);
  assert.equal(composer.value,'');
  assert.deepEqual(records.get('chats:chat-a').messages.map(m=>m.role),['user','assistant']);
});
test('a replacement draft survives the earlier input commit even on the same element',async()=>{
  const {state,el}=context(turnFunctions,{callLLMStream:async()=>'已收到'});
  const composer=el('tavern-input'), put=state.db.chats.put;
  composer.value='首条输入';
  state.db.chats.put=async chat=>{await put(chat);composer.value='新草稿';};
  await state.runTavernTurn(composer.value,false,undefined,{composer});
  assert.equal(composer.value,'新草稿');
  assert.equal(state.getActiveChat().messages[0].content,'首条输入');
});
test('a failed post-commit map prompt does not mark the saved reply for retry',async()=>{
  const failure = require('../assets/js/tavern-failure-ui.js').create();
  const {state,records,notices}=context(turnFunctions,{
    TavernFailureUI:failure,callLLMStream:async()=>'正文已保存',
    WorldMapBridge:{isMoving:()=>false,ensure(){},offerProposal(){throw Error('map offline');},refresh(){}}
  });
  await state.runTavernTurn('观察',false);
  assert.equal(records.get('chats:chat-a').messages.at(-1).content,'正文已保存');
  assert.equal(state.getActiveChat().messages.length,2);
  assert.equal(failure.get('chat-a'),null);
  assert.equal(state.tavernState.isSending,false);
  assert.match(notices.at(-1).msg,/已保存.*地图/);
});
test('stop never falls back and restores usable UI; pending input can be replayed',async()=>{
  let calls=0,start;const started=new Promise(r=>start=r);
  const {state,el}=context(turnFunctions,{callLLMStream:async(messages,opts)=>{calls++;start();return new Promise((resolve,reject)=>opts.signal.addEventListener('abort',()=>reject(core.abortError()),{once:true}));},callLLM:async()=>{throw Error('Unexpected fallback');}});
  const send=state.runTavernTurn('继续',false);await started;state.stopTavernStream();await send;
  assert.equal(calls,1);assert.equal(state.tavernState.isSending,false);assert.equal(el('tavern-input').disabled,false);assert.equal(state.getActiveChat().messages.length,1);
  state.callLLMStream=async()=> '重试成功';await state.regenerateLastTavern();assert.equal(state.getActiveChat().messages.length,2);
});
test('reset or chat switch cannot be overwritten by a delayed completion',async()=>{
  let finish,start;const started=new Promise(r=>start=r);
  const {state,records}=context(turnFunctions,{callLLMStream:async()=>{start();return new Promise(r=>finish=r);}});
  const send=state.runTavernTurn('行动',false);await started;state.stopTavernStream();state.getActiveChat().messages=[];await state.db.chats.put(state.getActiveChat());state.tavernState.activeChatId='other';finish('旧回复');await send;
  assert.equal(records.get('chats:chat-a').messages.length,0);assert.equal(state.GameState.player.name,'玩家');
});
test('snapshot round trip includes chat/world state and keeps only matching local credentials',async()=>{
  const names=['buildGameSnapshot','validateGameSnapshot','restoreGameSnapshot','stopTavernStream'];
  const {state,records}=context(names);
  const save=state.buildGameSnapshot();assert.equal(JSON.stringify(save).includes('LOCAL-SECRET'),false);
  state.GameTime.day=9;state.getActiveChat().variables.gold=999;await state.restoreGameSnapshot(save);
  assert.equal(state.GameTime.day,1);assert.equal(state.getActiveChat().variables.gold,10);assert.equal(state.GameState.settings.apis[0].apiKey,'LOCAL-SECRET');assert.ok(records.has('chats:chat-a'));
});
test('quota failure does not show a false save success',()=>{
  const {state,notices}=context(['buildGameSnapshot','createSave','saveSaves','getSaves'],{localStorage:{getItem(){return null;},setItem(){throw Error('QuotaExceeded');}}});
  assert.equal(state.createSave(),false);assert.equal(notices.some(n=>n.type==='success'),false);
});

test('a 500-message life with 20 rewind points round-trips through JSON import and actual restore', async t => {
  const {state} = context(['buildGameSnapshot','validateGameSnapshot','restoreGameSnapshot','stopTavernStream']);
  const saves = state.SaveManager;
  const player = {name:'备份旅人', lifeId:'roundtrip', inventory:[{id:'food', qty:3}]};
  state.GameState.player = core.clone(player);
  const chat = state.getActiveChat();
  chat.lifeId = player.lifeId;
  chat.messages = Array.from({length:500}, (_,i) => ({
    id:'m'+i, role:i%2?'assistant':'user', content:'x'.repeat(2048)
  }));
  const originalChat = core.clone(chat);
  const points = Array.from({length:20}, (_,i) => ({
    id:'rewind'+i, chatId:chat.id, player:{...player, chapter:i}, variables:{floor:i},
    gameTime:{day:i+1}, messages:chat.messages.slice(0,460+i*2)
  }));
  // Same message ID, different historic content and metadata after a replay.
  points[3].messages[430] = {...chat.messages[430], content:'重演前的正文', turnBefore:{branch:'old'}};
  state.TimeRewind.snapshots = points;
  const packed = state.buildGameSnapshot();
  assert.equal(packed.version,3);
  assert.equal(packed.rewindPrefixes[3],430);
  const json = saves.serialize(packed);
  const legacy = {...packed, version:2, snapshots:points};
  delete legacy.rewindPrefixes;
  const oldJson = JSON.stringify(legacy);
  assert.ok(Buffer.byteLength(oldJson) > 20*1024*1024);
  assert.ok(Buffer.byteLength(json) < 2*1024*1024);
  t.diagnostic('Backup bytes: ' + Buffer.byteLength(oldJson) + ' (v2), ' + Buffer.byteLength(json) + ' (v3)');
  for (const file of [json, oldJson]) {
    assert.equal(await saves.importFile(new Blob([file])), true);
    const row = saves.read().at(-1);
    assert.equal(row.version,3);
    state.TimeRewind.snapshots = [];
    state.GameState.player = {name:'临时角色'};
    state.tavernState.chats = [];
    await state.restoreGameSnapshot(row);
    assert.equal(JSON.stringify(state.getActiveChat()), JSON.stringify(originalChat));
    assert.equal(JSON.stringify(state.GameState.player), JSON.stringify(player));
    assert.equal(JSON.stringify(state.TimeRewind.snapshots), JSON.stringify(points));
    state.TimeRewind.snapshots[0].messages[0].content = '独立修改';
    assert.equal(state.getActiveChat().messages[0].content, originalChat.messages[0].content);
    assert.equal(state.TimeRewind.snapshots[1].messages[0].content, originalChat.messages[0].content);
  }
});

test('invalid rewind references fail before restore publishes player or database changes', async () => {
  const {state,records} = context(['buildGameSnapshot','validateGameSnapshot','restoreGameSnapshot','stopTavernStream']);
  const save = {...state.buildGameSnapshot(), version:3, snapshots:[{chatId:'missing',messages:[]}], rewindPrefixes:[1]};
  const original = state.GameState.player;
  assert.equal(await state.SaveManager.importFile(new Blob([JSON.stringify(save)])), false);
  assert.deepEqual(Array.from(state.SaveManager.read()), []);
  await assert.rejects(state.restoreGameSnapshot(save), /回溯/);
  assert.equal(records.size,0);
  assert.equal(state.GameState.player,original);
});
test('save names and handler arguments remain escaped',()=>{
  const {state}=context(['renderSaveListInner','escapeHtml']);
  const result=state.renderSaveListInner([{id:'x\');alert(1);//',name:'<img src=x onerror=alert(1)>',timestamp:1,player:{name:'<svg>'}}]);
  assert.equal(result.includes('<img'),false);assert.equal(result.includes('<svg>'),false);assert.ok(result.includes('&quot;'));
});

test('restoring saves retains beauty credentials only for the matching local endpoint and backend',async()=>{
 const {state}=context(['restoreGameSnapshot','validateGameSnapshot','stopTavernStream'],{Economy:{},StudioState:{},QuestSystem:{}});
 state.GameState.settings.beautyApi={url:'http://localhost:8080',backend:'gemini',apiKey:'LOCAL-BEAUTY-KEY'};
 const data={player:{name:'恢复角色'},settings:{beautyApi:{url:'http://localhost:8080',backend:'gemini',apiKey:'IMPORTED-SECRET'}}};await state.restoreGameSnapshot(data);assert.equal(state.GameState.settings.beautyApi.apiKey,'LOCAL-BEAUTY-KEY');
 await state.restoreGameSnapshot({...data,settings:{beautyApi:{url:'https://other.example',backend:'gemini'}}});assert.equal(state.GameState.settings.beautyApi.apiKey,'');
});

test('an asynchronous restore rolls back its database writes if the current life changes',async()=>{
 const {state,records}=context(['restoreGameSnapshot','validateGameSnapshot','stopTavernStream','buildGameSnapshot'],{Economy:{},StudioState:{},QuestSystem:{}});const saved=state.buildGameSnapshot();state.db.presets.bulkPut=async()=>{state.GameState.player={name:'新人生'};};await assert.rejects(state.restoreGameSnapshot(saved),/已变化/);assert.equal(state.GameState.player.name,'新人生');assert.equal(records.size,0);
});

test('the actual application assembler includes defaults alongside custom preset content',()=>{
  const {state}=context(['assembleTavernPrompt','createPreset']);
  state.tavernState.characterCard={name:'薰儿',description:'UNIQUE_CHARACTER'};
  const preset=state.createPreset();preset.prompts[0].content='CUSTOM_MAIN';
  const result=state.assembleTavernPrompt({preset,userInput:'CURRENT_INPUT',lorebookMatches:[{bookName:'世界书',position:0,entry:{content:'UNIQUE_LORE'}}]});
  const text=result.messages.map(m=>m.content).join('\n');
  for(const value of ['CUSTOM_MAIN','UNIQUE_CHARACTER','UNIQUE_LORE'])assert.ok(text.includes(value));
  assert.equal(result.messages.filter(m=>m.content==='CURRENT_INPUT').length,1);
});

test('actual outbound chat request includes role-card lore, prompt regex and player name once',async()=>{
  let outbound;
  const {state}=context([...turnFunctions,'assembleTavernPrompt'],{regexScripts:[{findRegex:'原词',replaceString:'青莲',placement:1}],callLLMStream:async(messages)=>{outbound=messages;return '回复';}});
  state.GameState.player.name='测试旅人';state.getActiveChat().userName='玩家';
  state.tavernState.characterCard.lorebookIds=['global'];
  state.tavernState.lorebooks=[{id:'global',name:'已启用',entries:[entry('l',['青莲'],'{{user}}的 UNIQUE_GLOBAL_LORE')]}];
  await state.runTavernTurn('原词',false);
  assert.ok(outbound);const all=outbound.map(m=>m.content).join('\n');assert.ok(all.includes('测试旅人的 UNIQUE_GLOBAL_LORE'));
  assert.equal(outbound.filter(m=>m.role==='user'&&m.content==='青莲').length,1);
  assert.equal(state.getActiveChat().messages[0].content,'原词');
  assert.equal(state.tavernState.lastRequestInspection.selection.trace[0].status,'included');
});

test('request inspection detects preset-blocked lore and preview does not generate dice',()=>{
  let rolls=0;const {state}=context(['prepareTavernRequest','assembleTavernPrompt'],{generateDicePool(){rolls++;},getDicePoolText(){return 'DICE';}});
  state.GameState.player.name='测试者';state.tavernState.characterCard.lorebookIds=['b'];
  state.tavernState.lorebooks=[{id:'b',name:'书',entries:[entry('e',['关键词'],'HIDDEN_LORE')]}];
  state.tavernState.presets=[{id:'preset',prompt_order:[{identifier:'worldInfoBefore',enabled:false}],settings:{}}];
  const before=JSON.stringify(state.GameState);const out=state.prepareTavernRequest(state.getActiveChat(),'关键词',[],true);
  assert.equal(rolls,0);assert.equal(out.selection.trace[0].status,'preset-disabled');assert.equal(JSON.stringify(state.GameState),before);
  assert.ok(!out.result.messages.some(m=>m.content.includes('HIDDEN_LORE')));
});

function inspectorContext(){
  const fixture=context(['prepareTavernRequest','assembleTavernPrompt'],{
    PresetCore:require('../assets/js/preset-core.js'), regexScripts:[]
  });
  for(const name of ['tavern-inspector','llm-engine-ui']){
    const file=path.join(__dirname,'../assets/js/'+name+'.js');
    vm.runInContext(fs.readFileSync(file,'utf8'),fixture.state);
  }
  return fixture;
}

test('engine preview follows live API, chat preset and history without saving or retaining credentials',async()=>{
  const {state:s,records}=inspectorContext();
  const chat=s.getActiveChat();
  s.GameState.player.lifeId='life-a';
  s.GameState.settings.apis[0].model='primary';
  const before=JSON.stringify(s.tavernState);
  const first=await s.TurnRuntime.previewRequest('  出发  ');
  assert.equal(first.route.model,'primary');
  assert.equal(first.selection.input,'出发');
  assert.equal(JSON.stringify(s.tavernState),before);
  assert.equal(s.TavernInspector.recent(),null);
  s.GameState.settings.apis.push({id:'new',model:'new-model',backend:'responses',url:'https://example.org'});
  s.tavernState.presets.push({id:'bound',settings:{apiId:'new',openai_model:'override',openai_max_tokens:777}});
  chat.presetId='bound';
  chat.messages.push({role:'assistant',content:'history-only'});
  const next=await s.TurnRuntime.previewRequest('private-input');
  assert.equal(next.route.model,'override');
  assert.equal(next.wire.model,'override');
  assert.ok(next.wire.input.some(row=>row.content==='history-only'));
  assert.equal(next.selection.preset.id,'bound');
  assert.equal(records.size,0);
  assert.doesNotMatch(JSON.stringify(next),/LOCAL-SECRET|example\.org/);
  const report=s.TavernLiteEngineUI.diagnostic(next);
  assert.equal(report.sampling.max_tokens,777);
  assert.doesNotMatch(JSON.stringify(report),/private-input|history-only|LOCAL-SECRET|example\.org/);
  s.tavernState.lastRequestInspection=next;
  s.GameState.settings.apis=[];
  assert.equal((await s.TurnRuntime.previewRequest('离线')).wire,null);
  assert.equal(s.TavernInspector.recent().route.model,'override');
  s.GameState.player.lifeId='other';
  assert.equal(s.TavernInspector.recent(),null);
  s.GameState.player.lifeId='life-a';
  s.tavernState.activeChatId='other';
  assert.equal(s.TavernInspector.recent(),null);
});

test('inspector applies stored then prompt regex, preserving the scene binding and the original draft',async()=>{
  const {state:s,el}=inspectorContext();
  const input=el('tavern-input');
  input.value='原稿';
  s.GameState.settings.apis.push({id:'scene',model:'scene-model'});
  s.SceneDialogue={
    enabled:()=>true, intent:value=>{assert.equal(value,'原稿');return 'scene';},
    context:()=>'',capture:target=>({target}),route:(opts,scene)=>{if(scene.target)opts.apiId=scene.target;}
  };
  const preset={id:'draft',settings:{},extensions:{regex_scripts:[
    {placement:[1],findRegex:'原稿',replaceString:'中间值'},
    {placement:[1],promptOnly:true,findRegex:'中间值',replaceString:'最终值'}
  ]}};
  const result=await s.TurnRuntime.previewRequest(input.value,preset);
  assert.equal(result.route.model,'scene-model');
  assert.equal(result.selection.input,'最终值');
  assert.equal(input.value,'原稿');
  assert.equal(s.getActiveChat().messages.length,0);
  assert.equal(s.getActiveChat().presetId,'preset');
  preset.extensions.regex_scripts[0].replaceString='';
  await assert.rejects(s.TurnRuntime.previewRequest(input.value,preset),/正则处理后的用户输入为空/);
});

test('lorebook effects commit with the reply and regeneration uses the pre-turn state',async()=>{
  const sent=[];
  let fail=true;
  const {state}=context([...turnFunctions,'assembleTavernPrompt'],{callLLMStream:async messages=>{
    sent.push(messages);
    if(fail)throw Error('network');
    return '回复';
  }});
  state.tavernState.characterCard.lorebookIds=['effects'];
  state.tavernState.lorebooks=[{id:'effects',name:'测试世界书',entries:[
    entry('sticky',['触发词'],'TIMED_LORE',{placement:'before',sticky:5,cooldown:3})
  ]}];
  await state.runTavernTurn('触发词',false);
  assert.equal(state.getActiveChat().loreEffects,undefined);
  assert.equal(state.getActiveChat().messages.length,1);
  fail=false;
  await state.runTavernTurn('',true);
  const active=state.getActiveChat().loreEffects;
  assert.equal(active.length,1);
  assert.equal(state.getActiveChat().messages.length,2);
  await state.runTavernTurn('其他话题',false);
  assert.ok(sent[2].some(m=>m.content.includes('TIMED_LORE')));
  assert.deepEqual(state.getActiveChat().loreEffects,active);
});

test('a failed cloud upload retains the old backup and performs no deletion',async()=>{
  const calls=[];
  const {state,notices}=context(['syncToCloud','validateWebhook','buildGameSnapshot'],{fetch:async(url,opts)=>{calls.push({url,...opts});return new Response('',{status:503});}});
  state.GameState.settings.discordWebhook='https://discord.com/api/webhooks/123/TEST';state.GameState.settings.lastBackupIds=['old'];
  await state.syncToCloud();assert.equal(calls.length,1);assert.equal(state.GameState.settings.lastBackupIds[0],'old');assert.equal(notices.some(n=>n.type==='success'),false);
  const upload=await calls[0].body.get('file').text();assert.equal(upload.includes('LOCAL-SECRET'),false);
});
test('a successful cloud backup records the new backup before deleting the old one',async()=>{
  const calls=[];
  const {state,storage}=context(['syncToCloud','validateWebhook','buildGameSnapshot'],{fetch:async(url,opts)=>{calls.push({url,...opts});if(opts.method==='DELETE')return new Response('',{status:200});return Response.json({id:'new'});}});
  state.GameState.settings.discordWebhook='https://discord.com/api/webhooks/123/TEST';state.GameState.settings.lastBackupIds=['old'];
  await state.syncToCloud();assert.equal(state.GameState.settings.lastBackupIds[0],'new');assert.equal(calls[1].method,'DELETE');assert.ok(storage.has('doupo_cloud_backup'));
});
test('database startup preserves edited default and empty user lorebooks',async()=>{
  const books=[{id:'default',name:'斗破苍穹世界观',engineVersion:2,entries:[entry('user-edited',['x'],'my edited lore')]},{id:'empty',name:'新世界书',entries:[]}];
  const {state,records}=context(['initTavernDB'],{createDefaultLorebook(){throw Error('Existing books must not be overwritten');},createDefaultCharacterCard(){return {id:'active'};},syncTavernSettingsFromLocal(){}});
  state.db.lorebooks.toArray=async()=>core.clone(books);state.db.presets.toArray=async()=>[{id:'p',settings:{}}];state.db.characterCard.get=async()=>({id:'active'});state.db.tavernSettings.get=async()=>({id:'main'});state.db.chats.orderBy=()=>({reverse:()=>({toArray:async()=>[]})});
  await state.initTavernDB();assert.equal(state.tavernState.lorebooks.length,2);assert.equal(state.tavernState.lorebooks[0].entries[0].content,'my edited lore');assert.equal(state.tavernState.isLoading,false);
});
test('legacy non-recursion selection migrates without dropping book contents',async()=>{
  const {state,records}=context(['initTavernDB'],{createDefaultLorebook(){throw Error('No seed needed');},createDefaultCharacterCard(){return {id:'active'};},syncTavernSettingsFromLocal(){}});
  state.db.lorebooks.toArray=async()=>[{id:'old',entries:[entry('a',['x'],'saved content',{selective:true})]}];state.db.presets.toArray=async()=>[{id:'p',settings:{}}];state.db.characterCard.get=async()=>({id:'active'});state.db.tavernSettings.get=async()=>({id:'main'});state.db.chats.orderBy=()=>({reverse:()=>({toArray:async()=>[]})});
  await state.initTavernDB();const migrated=records.get('lorebooks:old');assert.equal(migrated.entries[0].excludeRecursion,true);assert.equal(migrated.entries[0].selective,false);assert.equal(migrated.entries[0].content,'saved content');
});
test('rewind uses its own chat and cloned snapshot state',async()=>{
  const {state,records}=context(['rewindToSnapshot','stopTavernStream']);state.TimeRewind.snapshots=[{id:'snap',chatId:'chat-a',messages:[{role:'user',content:'old'}],variables:{gold:2},player:{name:'old player'}}];
  await state.rewindToSnapshot('snap');assert.equal(state.getActiveChat().variables.gold,2);state.getActiveChat().variables.gold=9;assert.equal(state.TimeRewind.snapshots[0].variables.gold,2);assert.equal(records.get('tavernSettings:main').playerState.name,'old player');
  state.tavernState.activeChatId='other';await state.rewindToSnapshot('snap');assert.equal(state.GameState.player.name,'old player');
});
test('runtime persistence restores one atomic player/settings/world revision',()=>{
  const {state,storage}=context(['saveToLocalStorage','loadFromLocalStorage'],{Economy:{gold:8},StudioState:{level:2},QuestSystem:{quests:[{id:'q'}]}});
  assert.equal(state.saveToLocalStorage(),true);
  state.GameState.player.name='changed';state.GameTime.day=99;state.Economy.gold=0;state.QuestSystem.quests=[];
  storage.set('doupo_player','{"name":"stale compatibility copy"}');
  assert.equal(state.loadFromLocalStorage(),true);assert.equal(state.GameState.player.name,'玩家');assert.equal(state.GameTime.day,1);assert.equal(state.Economy.gold,8);assert.equal(state.QuestSystem.quests.length,1);
});
test('quota failure during runtime write preserves the previous valid envelope',()=>{
  const {state,storage}=context(['saveToLocalStorage'],{Economy:{},StudioState:{},QuestSystem:{}});
  assert.equal(state.saveToLocalStorage(),true);const previous=storage.get('doupo_runtime');state.GameState.player.name='not persisted';
  state.localStorage.setItem=()=>{throw Error('QuotaExceeded');};assert.equal(state.saveToLocalStorage(),false);assert.equal(storage.get('doupo_runtime'),previous);
});

test('supplemented flame lore reaches actual assembled requests and respects disabled entries',()=>{
  const supplement=require('../assets/js/user-flames.js');
  const {state}=context(['createDefaultLorebook','createLorebook','createLorebookEntry','assembleTavernPrompt','createPreset']);
  const book=state.createDefaultLorebook();
  for(const fire of supplement.flames){
    const matches=core.matchLorebooks('寻找'+fire.name,[book]);
    const text=state.assembleTavernPrompt({preset:state.createPreset(),userInput:'寻找'+fire.name,lorebookMatches:matches}).messages.map(m=>m.content).join('\n');
    assert.ok(text.includes(fire.summary));
    assert.ok(!text.includes('项目补充'));
    const own=book.entries.find(e=>e.keys.includes(fire.name));
    own.enabled=false;
    assert.equal(core.matchLorebooks(fire.name,[book]).some(m=>m.entry.id===own.id),false);
    own.enabled=true;
  }
});

test('old bundled flame lore migrates once while edited and imported lore remains unchanged',()=>{
  const supplement=require('../assets/js/user-flames.js');
  const code=fs.readFileSync(path.join(__dirname,'../assets/js/user-flames.js'),'utf8');
  const old=JSON.parse(code.match(/var legacy=(\[[\s\S]*?\]);/)[1]);
  const book={name:'斗破苍穹世界观',entries:old.map((e,i)=>({...e,id:'old-'+i,enabled:false,position:2}))};
  book.entries.push({...old[0],id:'custom',keys:[...old[0].keys],content:'用户修改内容'});
  assert.equal(supplement.migrateBook(book),true);
  assert.equal(supplement.migrateBook(book),false);
  for(const e of book.entries.slice(0,3)){assert.equal(e.enabled,false);assert.equal(e.position,2);assert.ok(e.id.startsWith('old-'));assert.equal(e.sourceType,'user-supplement');}
  assert.equal(book.entries[3].content,'用户修改内容');
  const imported={name:'导入世界书',entries:old};
  assert.equal(supplement.migrateBook(imported),false);
});

test('flame catalogue has unique ranks and names matching user modifications',()=>{
  const table=html.match(/const HEAVENLY_FLAMES = ([^;]+);/)[1];
  const fires=vm.runInNewContext(table,{DoupoContent:require('../assets/js/doupo-content.js')});
  assert.equal(fires.length,23);assert.equal(new Set(fires.map(f=>f.name)).size,23);
  assert.equal(new Set(fires.map(f=>f.id)).size,23);
  for(let i=0;i<23;i++)assert.equal(fires[i].rank,i+1);
  for(const [rank,name] of [[16,'火云水炎'],[17,'火山石焰'],[18,'风怒龙炎'],[19,'青莲地心火'],[20,'幽冥毒火'],[21,'阴阳双炎'],[22,'万兽灵火'],[23,'玄黄炎']])assert.equal(fires[rank-1].name,name);
  const {state}=context(['buildFlamesView'],{HEAVENLY_FLAMES:fires});
  state.document.addEventListener=()=>{};
  state.escapeHtml=core.escapeHtml;
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../assets/js/journal-panels.js'),'utf8'),state);
  state.buildFlamesView();
  const unseen=state.document.getElementById('game-view-flames').innerHTML;
  for(const f of fires)assert.ok(!unseen.includes(f.name));
  const known=fires.filter(f=>f.sourceType==='user-supplement');
  state.GameState.player.flameChronicle={records:Object.fromEntries(known.map(f=>[f.rank,{stage:'contact'}]))};
  state.buildFlamesView();
  const rendered=state.document.getElementById('game-view-flames').innerHTML;
  for(const f of fires.filter(f=>!known.includes(f)))assert.ok(!rendered.includes(f.name));
  assert.equal(rendered.includes('undefined'),false);
  assert.equal((rendered.match(/>项目补充<\/span>/g)||[]).length,0);
  for(const f of fires.filter(f=>f.sourceType==='user-supplement')){assert.ok(f.summary.length<65);assert.ok(rendered.includes(f.summary));assert.ok(!rendered.includes(f.desc));}
});

test('gameplay preference appears once after the current user input in the budgeted payload',()=>{
 const {state}=context(['assembleTavernPrompt']);const history=[{role:'user',content:'旧对话'}];
 state.GameState.settings.gameplayPrompt={enabled:true,text:'CUSTOM_GAMEPLAY_MARKER'};
 const opts={history,userInput:'本轮输入',preview:true};const r=state.assembleTavernPrompt(opts);
 const containingPrompt=r.messages.filter(m=>m.content.includes('CUSTOM_GAMEPLAY_MARKER'));
 assert.equal(containingPrompt.length,1);
 assert.equal(containingPrompt[0].role,'user');
 assert.match(containingPrompt[0].content,/^本轮输入\n\n【本轮附加提示】/);
 assert.equal(r.messages.filter(m=>m.content.includes('本轮输入')).length,1);
 assert.equal(r.messages.find(m=>m.content==='旧对话').role,'user');
 assert.equal(history.length,1);assert.equal(history[0].content,'旧对话');
 state.GameState.settings.gameplayPrompt.enabled=false;
 assert.ok(!JSON.stringify(state.assembleTavernPrompt(opts)).includes('CUSTOM_GAMEPLAY_MARKER'));
 state.GameState.settings.gameplayPrompt={enabled:true,text:'   '};
 assert.ok(!JSON.stringify(state.assembleTavernPrompt(opts)).includes('【本轮附加提示】'));
});

test('gameplay preferences travel with each turn and regenerate without entering chat saves',async()=>{
 const requests=[];
 const {state,records}=context([...turnFunctions,'assembleTavernPrompt'],{
  callLLMStream:async messages=>{requests.push(messages);return '回复';}
 });
 state.GameState.settings.gameplayPrompt={enabled:true,text:'HIDDEN_GAMEPLAY_MARKER'};
 await state.runTavernTurn('第一句',false);
 await state.runTavernTurn('第二句',false);
 await state.regenerateLastTavern();
 assert.equal(requests.length,3);
 for(const [index,messages] of requests.entries()){
  const withPrompt=messages.filter(m=>m.content.includes('HIDDEN_GAMEPLAY_MARKER'));
  assert.equal(withPrompt.length,1);
  assert.equal(withPrompt[0].role,'user');
  assert.match(withPrompt[0].content,index===0?/^第一句\n\n/:/^第二句\n\n/);
  if(index>0)assert.ok(messages.some(m=>m.role==='user'&&m.content==='第一句'));
 }
 for(const chat of [state.getActiveChat(),records.get('chats:chat-a')]){
  assert.equal(JSON.stringify(chat.messages).includes('HIDDEN_GAMEPLAY_MARKER'),false);
  assert.deepEqual(Array.from(chat.messages,m=>m.content),['第一句','回复','第二句','回复']);
 }
});

test('assistant prefill stays verbatim while gameplay prompts accompany continuation',()=>{
 const {state}=context(['assembleTavernPrompt']);
 state.GameState.settings.gameplayPrompt={enabled:true,text:'CONTINUATION_GAMEPLAY_MARKER'};
 const result=state.assembleTavernPrompt({preset:{settings:{continue_prefill:true}},generationType:'continue',userInput:'原有续写前缀'});
 assert.equal(result.messages.filter(m=>m.role==='assistant'&&m.content==='原有续写前缀').length,1);
 const withPrompt=result.messages.filter(m=>m.content.includes('CONTINUATION_GAMEPLAY_MARKER'));
 assert.equal(withPrompt.length,1);
 assert.equal(withPrompt[0].role,'system');
});
test('gameplay save persists enabled text and rolls back in-memory config on storage error',()=>{
 const {state,el,notices}=context(['saveGameplayPrompt','saveToLocalStorage'],{Economy:{},StudioState:{},QuestSystem:{}});
 el('gameplay-enabled').checked=true;el('gameplay-prompt').value='慢节奏探索';state.saveGameplayPrompt();
 assert.equal(state.GameState.settings.gameplayPrompt.text,'慢节奏探索');
 const original=state.GameState.settings.gameplayPrompt;
 state.localStorage.setItem=()=>{throw Error('quota')};el('gameplay-prompt').value='未保存';state.saveGameplayPrompt();
 assert.equal(state.GameState.settings.gameplayPrompt,original);assert.equal(notices.at(-1).type,'error');
});

test('four gameplay slots independently inject enabled nonempty text in stable order',()=>{
 const {state}=context(['assembleTavernPrompt']);
 state.GameState.settings.gameplayPrompt={enabled:true,text:'CUSTOM_SLOT'};
 state.GameState.settings.gameplayExtras={clear:{enabled:true,text:'CLEAR_SLOT'},shushan:{enabled:false,text:'SHUSHAN_SLOT'},intense:{enabled:true,text:'INTENSE_SLOT'}};
 const r=state.assembleTavernPrompt({userInput:'行动',preview:true});const payload=JSON.stringify(r.messages);
 for(const marker of ['CUSTOM_SLOT','CLEAR_SLOT','INTENSE_SLOT'])assert.equal(payload.split(marker).length-1,1);
 assert.ok(!payload.includes('SHUSHAN_SLOT'));assert.ok(payload.indexOf('CLEAR_SLOT')<payload.indexOf('INTENSE_SLOT'));assert.ok(payload.indexOf('INTENSE_SLOT')<payload.indexOf('CUSTOM_SLOT'));
});

test('optional gameplay switches never alter the enabled clear prompt',()=>{
 const {state}=context(['assembleTavernPrompt']);
 const line='不主动引入色情情节，不将人物外貌、身体接触或日常交流色情化。';
 const original='保留前文。\n'+line+'\n保留后文。';
 state.GameState.settings.gameplayExtras={clear:{enabled:true,text:original},shushan:{enabled:false,text:''},intense:{enabled:false,text:''}};
 const extras=state.GameState.settings.gameplayExtras;
 for(const [a,b] of [[false,false],[true,false],[false,true],[true,true],[true,false],[false,false]]){
  extras.shushan.enabled=a;extras.intense.enabled=b;
  const messages=state.assembleTavernPrompt({userInput:'行动',preview:true}).messages;
  const block=messages.find(m=>m.role==='user'&&m.content.includes('【本轮附加提示】')).content;
  assert.ok(block.includes(line));assert.ok(block.includes('保留前文。'));assert.ok(block.includes('保留后文。'));
  assert.equal(extras.clear.text,original);
 }
});

test('story quests commit with the assistant turn, survive saving and regenerate without duplicates',async()=>{
 const update={action:'create',name:'商道补给',desc:'商人提出补水建议',objective:'买到水囊',grade:'黄',reward:'约定报酬'};
 const {state,records}=context(turnFunctions,{callLLMStream:async()=> '商人提出补水建议。<quest_updates>'+JSON.stringify([update])+'</quest_updates>'});
 await state.runTavernTurn('问商人',false);assert.equal(state.GameState.player.storyQuests.active.length,1);
 assert.ok(!state.getActiveChat().messages.at(-1).content.includes('quest_updates'));
 assert.equal(records.get('tavernSettings:main').playerState.storyQuests.active.length,1);
 const id=state.GameState.player.storyQuests.active[0].id;await state.regenerateLastTavern();assert.equal(state.GameState.player.storyQuests.active.length,1);assert.equal(state.GameState.player.storyQuests.active[0].id,id);
});

test('an assistant save failure leaves no phantom story quest',async()=>{
 const {state,notices}=context(turnFunctions,{callLLMStream:async()=>'<quest_updates>'+JSON.stringify([{action:'create',name:'测试',desc:'情景',objective:'目标',grade:'玄'}])+'</quest_updates>'});
 const put=state.db.chats.put;state.db.chats.put=async v=>{if(v.messages.at(-1)?.role==='assistant')throw Error('quota');return put(v);};
 await state.runTavernTurn('行动',false);assert.equal(state.GameState.player.storyQuests,undefined);assert.ok(notices.some(n=>n.type==='error'));
});

test('beauty records share the narrative transaction and regeneration restores pre-turn records',async()=>{
 const module=require('../assets/js/beauty-chronicle.js');let runs=0;
 const {state,records}=context(turnFunctions,{callLLMStream:async()=>'<ui_sys>2年9月16日 08:00</ui_sys>小医仙今年18岁，修为斗师。',BeautyChronicle:{update:(previous,body,config,signal,id)=>module.update(previous,body,{enabled:true,url:'https://example.com/v1',model:'test'},signal,id,async()=>{runs++;return JSON.stringify({characters:[{name:'小医仙',age:18,realm:'斗师',event:'拜访青山镇',evidence:'小医仙今年18岁，修为斗师。'}]});})}});
 await state.runTavernTurn('拜访',false);assert.equal(state.GameState.player.beautyChronicle.records['小医仙'].events.length,1);assert.equal(records.get('tavernSettings:main').playerState.beautyChronicle.clock.year,2);
 await state.regenerateLastTavern();assert.equal(runs,2);assert.equal(state.GameState.player.beautyChronicle.records['小医仙'].events.length,1);
 const saved=JSON.stringify(state.GameState.player);const put=state.db.chats.put;state.db.chats.put=async v=>{if(v.messages.at(-1)?.role==='assistant')throw Error('quota');return put(v);};await state.runTavernTurn('继续',false);assert.equal(JSON.stringify(state.GameState.player),saved);
});

test('actual outbound prompts carry original characters, independent relations and correction locks once',()=>{
 const {state}=context(['assembleTavernPrompt']);const roster=require('../assets/js/beauty-roster.js');let s=roster.edit(null,{type:'add',name:'柳知秋',bio:'山中药师'});s=roster.edit(s,{type:'correct',name:'柳知秋',values:{realm:'斗师',trust:'信任',closeness:'疏远'},locks:{realm:true}});state.GameState.player.beautyChronicle=s;
 const out=state.assembleTavernPrompt({userInput:'拜访',preview:true});const text=JSON.stringify(out.messages);assert.equal(text.split('【本次人生人物档案】').length-1,1);for(const v of ['柳知秋','山中药师','斗师','信任','疏远','locks'])assert.ok(text.includes(v));
 const before=roster.edit(null,{type:'add',name:'旧分支人物'});const regenerated=JSON.stringify(state.assembleTavernPrompt({userInput:'拜访',preview:true,beautyState:before}).messages);assert.ok(regenerated.includes('旧分支人物'));assert.ok(!regenerated.includes('柳知秋'));
});
