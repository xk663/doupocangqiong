// Uses only the temporary Chromium profile and synthetic model responses.
const assert = require('node:assert/strict');

async function dialogs({a,run,size,key,until}){
  for(const [w,h] of [[390,844],[1366,768]]){
    await size(w,h);
    for(const id of ['btn-changelog','btn-about']){
      await run(id=>document.getElementById(id).focus(),id);
      await key('Enter');
      await until(()=>a.run('!!document.querySelector(".modal-overlay.show")'),'opening '+id);
      const info=await run(()=>{
        const layer=document.querySelector(".modal-overlay:not([inert]),#settings-panel.show"), dialog=layer.querySelector('[role=dialog]');
        const body=dialog.querySelector('.title-info-content');
        const title=document.getElementById(dialog.getAttribute('aria-labelledby'));
        return [dialog.getAttribute('aria-modal'),title===document.activeElement,body.innerText,
          body.clientHeight>50&&dialog.scrollWidth<=dialog.clientWidth+1];
      });
      assert.equal(info[0],'true');assert.equal(info[1],true);assert.equal(info[3],true);
      assert.match(info[2],id==='btn-changelog'?/开发版.*[\s\S]*存档兼容/:/离线体验[\s\S]*连接与备份[\s\S]*IndexedDB/);
      for(const shift of [false,false,true]){
        await key('Tab',shift);
        assert.equal(await a.run('document.activeElement===document.querySelector(".modal-overlay:not([inert]),#settings-panel.show").querySelector(".modal-close")'),true);
      }
      await key('Escape');
      assert.equal(await a.run('document.activeElement.id'),id);
    }
  }
  const empty=await run(()=>{
    const records=TitleMenu.releases;
    try { delete TitleMenu.releases;openChangelog();return document.querySelector(".modal-overlay:not([inert]),#settings-panel.show").innerText; }
    finally { TitleMenu.releases=records; }
  });
  assert.match(empty,/暂无可显示的更新记录/);
  await key('Escape');
  await run(()=>document.getElementById('btn-settings').focus());
  await key('Enter');
  assert.deepEqual(await a.run('[document.activeElement.id,document.querySelector(".settings-close-btn").getAttribute("aria-label")]'),
    ['settings-header-title','关闭偏好设置']);
  await key('Tab',true);
  assert.equal(await a.run('document.querySelector(".modal-overlay:not([inert]),#settings-panel.show").contains(document.activeElement)'),true);
  await key('Tab');
  assert.equal(await a.run('document.activeElement===document.querySelector(".settings-tab-btn")'),true);
  await run(()=>{
    showModal('<h3>第一层</h3><button id="nested-btn">下一层</button>');
    document.getElementById('nested-btn').focus();
    showModal('<h3>第二层</h3>');
  });
  await key('Escape');
  assert.deepEqual(await a.run('[document.activeElement.id,document.querySelectorAll(".modal-overlay:not([inert])").length]'),['nested-btn',1]);
  await key('Escape');
  assert.equal(await a.run('document.querySelector(".modal-overlay:not([inert]),#settings-panel.show").id'),'settings-panel');
  await run(()=>{
    PresetUI.open(tavernState.presets[0].id);
    const name=document.querySelector('#preset-workbench-name');
    name.focus();name.value='尚未保存的预设';name.dispatchEvent(new Event('input',{bubbles:true}));
  });
  await key('Escape');
  await until(()=>a.run('document.querySelector("#preset-leave-guard")?.hidden===false'),'unsaved preset guard');
  await run(()=>document.querySelector('#preset-leave-guard button:last-child').click());
  assert.equal(await a.run('document.querySelector("#preset-workbench-name").value'),'尚未保存的预设');
  await key('Escape');
  await run(()=>document.querySelector('#preset-leave-guard button:nth-child(2)').click());
  assert.equal(await a.run('document.querySelector(".modal-overlay:not([inert]),#settings-panel.show").id'),'settings-panel');
  await key('Escape');
  assert.deepEqual(await run(()=>{
    const panel=document.querySelector('#settings-panel');
    return [document.activeElement.id,document.activeElement.tagName,panel.returnFocus?.id,panel.inert,
      document.querySelectorAll('.modal-overlay:not([inert])').length];
  }),['btn-settings','BUTTON','btn-settings',true,0]);
  console.log('Passed: title dialogs, empty state, keyboard focus, nested Escape and preset guard');
}

async function creationChecks({a,run,key}){
  await run(async()=>{
    document.querySelector('#btn-new-game').click();
    document.querySelector('#creation-methods .creation-mode:nth-child(2)').click();
    CreationUI.field('name','快速旅人');CreationUI.field('age','17');CreationUI.pick('gender','female');CreationUI.difficulty('hard');
    document.querySelector('#creation-quick-builds [data-choice="martial"]').click();
    if(GameState.player.creationMethod!=='quick'||GameState.player.quickBuildId!=='martial'||GameState.player.name!=='快速旅人'||GameState.player.age!=='17'||GameState.player.gender!=='female'||GameState.player.worldMode!=='free'||GameState.player.difficulty!=='hard')throw Error('quick build or personal choices not applied');
    if(CreationUI.currentChapter()!=='enter')throw Error('quick build must reach review');
    CreationUI.go('destiny');
    document.querySelector('#creation-methods .creation-mode:nth-child(3)').click();
    CreationUI.field('name','锁定姓名');CreationUI.toggleRandomLock('name');const ask=window.confirm;window.confirm=()=>true;try{await CreationUI.randomize();}finally{window.confirm=ask;}
    if(GameState.player.creationMethod!=='random'||GameState.player.name!=='锁定姓名'||CreationUI.currentChapter()!=='enter')throw Error('random lock not preserved');
    startNewGame();
    document.querySelector('[data-step="5"]').click();
  });
  assert.deepEqual(await a.run('[creationCurrentStep,document.activeElement.id]'),[0,'input-name']);
  const attr=await run(()=>{
    const name=document.querySelector('#input-name');
    name.value='林舟';name.dispatchEvent(new Event('input'));
    const age=document.querySelector('#input-age');age.value='18';age.dispatchEvent(new Event('input'));
    document.querySelector('#gender-group button').click();
    document.querySelector('[data-choice="mortal"]').click();
    document.querySelector('[data-step="5"]').click();
    const box=document.querySelector('#creation-content').getBoundingClientRect();
    const rect=document.activeElement.getBoundingClientRect();
    return [creationCurrentStep,document.activeElement.className,GameState.player.name,rect.top>=box.top-1&&rect.bottom<=box.bottom+1];
  });
  assert.deepEqual(attr,[4,'creation-attr-grid','林舟',true]);
  await run(()=>{
    document.querySelector('[data-step="3"]').click();
    if(GameState.player.pointsSpent!==0||document.querySelector('#stat-less-strength').disabled!==true)throw Error('preallocated stats');
    document.querySelector('.creation-stat-presets button').click();
    document.getElementById('slider-strength').focus();
  });
  assert.equal(await a.run('document.querySelectorAll("[id^=stat-more-]:disabled").length'),6);
  await key('ArrowLeft');
  assert.deepEqual(await a.run('[GameState.player.baseStats.strength,document.querySelector("#stat-more-agility").disabled]'),[4,false]);
  await run(()=>document.querySelector('#stat-more-agility').click());
  assert.deepEqual(await a.run('[GameState.player.baseStats.agility,GameState.player.pointsSpent,document.querySelector("#stat-more-agility").disabled]'),[6,30,true]);
  await run(()=>{
    CreationUI.preset('martial');CreationUI.go(4);
    CreationUI.talent('c1'); CreationUI.talent('c4');
    const ask=window.confirm,player=GameState.player;
    try {
      CreationUI.attribute('wind');
      window.confirm=()=>false;document.querySelector('.creation-alchemy-button').click();
      if(player.douqiAttributes[0]!=='wind'||player.woodAffinity)throw Error('cancel changed selection');
      window.confirm=()=>true;document.querySelector('.creation-alchemy-button').click();
      if(player.douqiAttributes[0]!=='fire'||!player.woodAffinity)throw Error('missing wood');
      document.querySelector('#alchemy-undo').click();
      if(player.douqiAttributes[0]!=='wind'||player.woodAffinity||player.pointsSpent!==30)throw Error('undo failed');
      CreationUI.alchemy();CreationUI.attribute('fire');CreationUI.attribute('wind');
      if(player.woodAffinity)throw Error('wood persisted');
      CreationUI.alchemy();
    } finally { window.confirm=ask; }
    document.querySelector('[data-step="5"]').click();
  });
  assert.deepEqual(await a.run('[creationCurrentStep,document.activeElement.id,document.getElementById("creation-next").textContent]'),[5,'creation-page-title','确认创建并离线入场']);
  assert.deepEqual(await run(()=>{
    const review=document.querySelector('.creation-build-review');
    review.querySelector('summary').click();
    const title=review.querySelector('summary').textContent;
    const talents=review.innerText.includes('身强体健、精力充沛');
    review.querySelector('button:last-child').click();
    if(creationCurrentStep!==4)throw Error('edit talents');
    document.querySelector('[data-choice="c4"]').click();CreationUI.go(5);
    const changed=document.querySelector('.creation-build-review summary').textContent;
    CreationUI.go(4);CreationUI.talent('c4');CreationUI.go(5);
    return [title,talents,changed];
  }),['凡人修炼 · 近战 · 2 项天赋 · 生命 132 / 斗气 66',true,'凡人修炼 · 近战 · 1 项天赋 · 生命 132 / 斗气 60']);
  const focused=await run(()=>{
    GameState.player.douqiAttributes=[];confirmCreation();
    return [creationCurrentStep,document.activeElement.className,GameState.player.name];
  });
  assert.deepEqual(focused,[4,'creation-attr-grid','林舟']);
  await run(()=>{
    CreationUI.alchemy();CreationUI.go(5);
    const search=document.querySelector('#creation-place-search');
    search.value='青山';search.dispatchEvent(new Event('input'));
    document.querySelector('[data-place="qingshan"]').click();
    if(GameState.player.startLocation!=='wutan')throw Error('preview moved player');
    document.querySelector('#creation-confirm-place').click();
    CreationUI.pick('starterKit','herbalist');
    settingsActiveTab='presets';document.querySelector('#creation-connection button').focus();
  });
  await key('Enter');
  assert.equal(await a.run('document.activeElement.id'),'connection-heading');
  await key('Escape');
  assert.equal(await a.run('document.activeElement===document.querySelector("#creation-connection button")'),true);
  console.log('Passed: invalid step focus, correction, keyboard budget and connection shortcut');
}

async function summaries(){
  const $=id=>document.getElementById(id);
  const owner=tavernState.activeChatId, length=getActiveChat().messages.length;
  await switchGameView('summary');
  switchSummaryTab('stats');
  const stats=$('summary-body').innerText;
  if(!stats.includes('132')||!stats.includes('66'))throw Error('stat mismatch '+stats.slice(0,240));
  SummaryUI.render($('summary-body'));
  const button=document.querySelector('.sum-suggestions button[title="写入行动草稿"]');
  if(!button||!button.textContent.includes('写入行动草稿'))throw Error('draft label missing');
  $('tavern-input').value='旧草稿';
  button.click();
  if($('tavern-input').value!=='旧草稿')throw Error('summary replaced prior draft');
  $('tavern-input').value='';
  button.click();
  const text=$('tavern-input').value;
  if(!text.includes('下一步打算')||getActiveChat().messages.length!==length||tavernState.isSending)
    throw Error('summary sent action');
  const second=createChatSession({name:'另一段故事'});
  await GameTransactions.startChat(second,tavernState.tavernSettings);
  renderTavernMessages();
  if($('tavern-input').value||$('tavern-input').sceneDraft)throw Error('draft crossed chat');
  $('tavern-input').value='另一段草稿';
  switchTavernChat(owner);
  if($('tavern-input').value!==text)throw Error('lost draft on switch');
  $('tavern-input').value='';
  await deleteTavernChat(second.id);
  return true;
}

async function offline() {
  const $=id=>document.getElementById(id), composer=()=>$('tavern-input');
  const current=getActiveChat(), calls=[], original=window.fetch;
  const state=async()=>JSON.stringify([await db.chats.get(current.id),getActiveChat(),TimeRewind.snapshots,
    GameState.player,GameState.openWorldState,GameTime,WorldState,Economy,TavernFailureUI.get(current.id)]);
  const before=await state();
  const bar=$('tavern-connection');
  if(bar.hidden||!bar.textContent.includes('可先浏览开场'))throw Error('missing offline reminder');
  window.fetch=async (url,request)=>{
    if(!String(url).startsWith('https://fixture.invalid/')) throw Error('unexpected request');
    calls.push(JSON.parse(request.body));
    return Response.json({choices:[{message:{content:'药师指向镇外。'},finish_reason:'stop'}]});
  };
  try {
    for (const option of document.querySelectorAll('.msg-option-btn')){
      composer().value='';
      option.click();
      if(composer().value!==option.textContent||bar.hidden||!bar.textContent.includes('尚未配置'))throw Error('option draft');
      if(tavernState.isSending||await state()!==before)throw Error('offline option changed game');
    }
    composer().value='手写草稿';
    await sendTavernMessage();
    await continueTavernStream();
    if(!document.querySelector('.msg-option-caption').textContent.includes('填入行动草稿'))throw Error('missing action warning');
    const option=document.querySelector('.msg-option-btn');
    option.click();
    document.querySelector('.modal-overlay:not([inert]) [data-keep-draft]').click();
    if(composer().value!=='手写草稿'||calls.length||await state()!==before)throw Error('lost draft');
    option.click();
    document.querySelector('.modal-overlay:not([inert]) [data-replace-draft]').click();
    buildTavern();
    if(composer().value!=='询问采药队的出发计划'||await state()!==before||calls.length)throw Error('offline replacement');
    settingsActiveTab='lorebook';
    $('tavern-connection').querySelector('button').click();
    if(settingsActiveTab!=='core'||!$('connection-heading')||$('connection-heading').getBoundingClientRect().bottom>innerHeight)
      throw Error('wrong settings destination');
    ApiSettings.add();
    const id=GameState.settings.activeApi;
    if(!ApiSettings.change(id,'url','https://fixture.invalid/v1'))throw Error('configuration failed');
    closeSettings();
    if(calls.length||!$('tavern-connection').hidden||composer().value!==option.textContent)throw Error('configuration sent or lost draft');
    const preset=TavernWiring.presetFor(current,tavernState.presets,tavernState.tavernSettings);
    preset.settings.stream_openai=false;
    await sendTavernMessage();
    const saved=await db.chats.get(current.id);
    return [calls.length,saved.messages.map(m=>m.role),saved.messages[2]?.content,composer().value,TimeRewind.snapshots.length];
  } finally {window.fetch=original;}
}

async function failures(mode) {
  const $ = id => document.getElementById(id);
  const frame = () => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
  const preset = TavernWiring.presetFor(getActiveChat(),tavernState.presets,tavernState.tavernSettings);
  GameState.settings.apis = [{id:'demo',url:'https://story.invalid/v1',model:'demo'}];
  GameState.settings.activeApi = 'demo';
  preset.settings.stream_openai = true;
  TavernFailureUI.clear(getActiveChat().id);
  const chat = getActiveChat();
  chat.messages = chat.messages.slice(0,2);
  if (mode === 'reading') chat.messages.push(createChatMessage('assistant','最早的段落。\n'.repeat(100)));
  buildTavern();
  const box = $('tavern-messages');
  await frame();
  const trace = [];
  const sample = stage => trace.push([stage,box.scrollTop,box.scrollHeight,box.clientHeight]);
  sample('before');
  const render = renderTavernMessages, original = window.fetch;
  let readAt;
  renderTavernMessages = (...args) => { render(...args); sample('render'); };
  window.fetch = async url => {
    if(!String(url).startsWith('https://story.invalid/')) throw Error('unexpected request');
    sample('preview');
    if(mode==='first')throw Error('等待响应超时');
    return new Response(new ReadableStream({async start(controller) {
      const content='## maintext\n'+('风过山林，草木摇曳。\n'.repeat(100));
      controller.enqueue(new TextEncoder().encode('data: '+JSON.stringify({choices:[{delta:{content}}]})+'\n\n'));
      await frame();
      sample('stream');
      if(mode==='reading'){
        box.scrollTo({top:178,behavior:'instant'});
        await frame();
        readAt=box.scrollTop;
      }
      controller.error(Error('途中断开'));
    }}),{headers:{'Content-Type':'text/event-stream'}});
  };
  try {
    $('tavern-input').value='询问采药队的出发计划';
    await sendTavernMessage();
    await frame();
    sample('failed');
    const card=box.querySelector('.msg-request-error');
    if(!card)throw Error('missing failure '+JSON.stringify(trace));
    const jump=$('tavern-failure-jump');
    const beforeJump=box.scrollTop, offered=!!jump?.getClientRects().length;
    if(mode==='reading' && offered) { jump.click(); await frame(); }
    const bounds=box.getBoundingClientRect();
    const rect = el => el && [el.getBoundingClientRect().top,el.getBoundingClientRect().bottom];
    return {trace,readAt,beforeJump,offered,
      viewport:[Math.max(visualViewport.offsetTop,bounds.top),Math.min(visualViewport.offsetTop+visualViewport.height,bounds.bottom)],
      cause:rect(card.querySelector('.failure-reason')||card.querySelector('p')),
      action:rect(card.querySelector('button')),body:TavernFailureUI.get(chat.id).body.length};
  } finally {window.fetch=original; renderTavernMessages=render;}
}

async function legacyFailure(){
  const id=getActiveChat().id;
  const key=Object.keys(sessionStorage).find(k=>{
    try {return JSON.parse(sessionStorage.getItem(k))?.rows?.some(r=>r.chatId===id);}catch{return false;}
  });
  if(!key)throw Error('missing session recovery record');
  const data=JSON.parse(sessionStorage.getItem(key));
  const failure=data.rows.find(row=>row.chatId===id);
  delete failure.inputId;
  delete failure.replayStamp;
  failure.message='未配置可用 API，请在设置中添加并启用接口';
  failure.body='';
  if(getTavernReplayStamp()!==getActiveChat().replayStamp)throw Error('stale before reload');
  sessionStorage.setItem(key,JSON.stringify(data));
  GameState.settings.apis=[];
  saveToLocalStorage();
  return performance.timeOrigin;
}

async function retry(){
  await continueGame();
  ReplayGuard.assertCurrent(getActiveChat().replayStamp,getTavernReplayStamp());
  const btn=document.querySelector('.msg-request-error button');
  if(!btn||!btn.textContent.includes('重试原行动'))throw Error('legacy retry missing');
  const chat=getActiveChat(), length=chat.messages.length, last=chat.messages.at(-1).id, snaps=TimeRewind.snapshots.length;
  let calls=0;
  const original=window.fetch;
  try {
    window.fetch=async ()=>{
      calls++;
      return Response.json({choices:[{message:{content:'成功接续。'},finish_reason:'stop'}]});
    };
    await btn.onclick();
    if(calls||!TavernFailureUI.get(chat.id)||getActiveChat().messages.length!==length)
      throw Error('unconfigured retry changed game');
    GameState.settings.apis=[{id:'local',url:'http://localhost:11434/v1'}];
    TavernWiring.presetFor(chat,tavernState.presets,tavernState.tavernSettings).settings.stream_openai=false;
    await btn.onclick();
    const saved=await db.chats.get(chat.id);
    if(!calls)throw Error('matching replay rejected after reload');
    return [calls,saved.messages.length-length,saved.messages.filter(m=>m.id===last).length,
      saved.messages.at(-1).role,TimeRewind.snapshots.length-snaps,!!TavernFailureUI.get(chat.id)];
  } finally {window.fetch=original;}
}

async function interruptedReplay(){
  const fetcher=window.fetch;
  const chat=getActiveChat(),before=JSON.stringify(chat.messages),snaps=TimeRewind.snapshots.length;
  let calls=0;
  try {
    window.fetch=async()=>{calls++;throw Error('重演中断');};
    await regenerateLastTavern();
    if(JSON.stringify(getActiveChat().messages)!==before)throw Error('failed regeneration replaced prior reply');
    const button=document.querySelector('.msg-request-error button');
    if(!button)throw Error('missing regeneration recovery');
    window.fetch=async()=>{
      calls++;
      return Response.json({choices:[{message:{content:'重演已接续。'},finish_reason:'stop'}]});
    };
    await button.onclick();
    const updated=getActiveChat();
    return [calls,updated.messages.length-chat.messages.length,updated.messages.at(-1).content,
      TimeRewind.snapshots.length-snaps,!!TavernFailureUI.get(chat.id)];
  } finally {window.fetch=fetcher;}
}

async function returns() {
  const messages=[], original=showToast;
  showToast=(text,type)=>messages.push({text,type});
  try {
    const manual=()=>localStorage.getItem('doupo_saves');
    if(!createSave() || messages.length!==1)throw Error('manual save failed '+JSON.stringify(messages));
    const previous=manual(), count=getSaves().length;
    for(let i=0;i<10;i++){
      if(i)await continueGame();
      messages.length=0;
      await confirmReturnToTitle();
      if(GameState.phase!=='title'||manual()!==previous||messages.length!==1)
        throw Error('return '+i+' changed manual saves or notices '+JSON.stringify([getSaves().length,messages]));
    }
    await continueGame();
    if(!createSave()||getSaves().length!==count+1)throw Error('manual count');
    const saved=manual(), id=tavernState.activeChatId;
    GameState.player.name='林舟归来'; WorldState.specificSpot='采药队营地'; Economy.gold=376;
    getActiveChat().messages.push(createChatMessage('assistant','营地已到。'));
    const put=db.tavernSettings.put, set=Storage.prototype.setItem;
    const checkFailure=kind=>{
      if(GameState.phase!=='game'||manual()!==saved||messages.some(n=>n.type==='success'||n.text.includes('已返回')))
        throw Error(kind+' unexpectedly succeeded '+JSON.stringify(messages));
    };
    tavernState.isEditingMemory=true;
    messages.length=0;
    await confirmReturnToTitle();
    tavernState.isEditingMemory=false;
    checkFailure('busy');
    db.tavernSettings.put=async function(row){
      if(row.id==='main')throw Error('database quota');
      return put.call(this,row);
    };
    messages.length=0;
    try { await confirmReturnToTitle(); } finally {db.tavernSettings.put=put;}
    checkFailure('db');
    if((await db.chats.get(id)).messages.at(-1).content==='营地已到。')throw Error('partial database save');
    let writes=0;
    db.tavernSettings.put=function(row){if(row.id==='main')writes++;return put.call(this,row);};
    Storage.prototype.setItem=function(key,value){
      if(key==='doupo_runtime')throw new DOMException('quota','QuotaExceededError');
      return set.call(this,key,value);
    };
    messages.length=0;
    try { await confirmReturnToTitle(); } finally {Storage.prototype.setItem=set;}
    checkFailure('mirror');
    if((await db.tavernSettings.get('main')).playerState.name!=='林舟归来'||!messages.some(n=>n.text.includes('数据库')))
      throw Error('mirror failure not distinguished');
    messages.length=0;
    await Promise.all([confirmReturnToTitle(),confirmReturnToTitle()]);
    db.tavernSettings.put=put;
    if(writes!==1||GameState.phase!=='title'||manual()!==saved||messages.filter(n=>n.text.includes('已返回')).length!==1)
      throw Error('mirror retry duplicated save '+JSON.stringify([writes,messages]));
    return [id,getSaves().length,performance.timeOrigin];
  } finally { showToast=original; }
}

module.exports = async function ({a,b,send,until,writer}) {
  const run = (fn,...args) => a.run('('+fn.toString()+')(...'+JSON.stringify(args)+')');
  const size = async(width,height) => {
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false},a.sessionId);
    await a.run('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))');
  };
  await send('Target.closeTarget',{targetId:b.targetId});
  await send('Page.bringToFront',{},a.sessionId);
  await until(()=>a.run('!tavernState.isLoading && !!db'),'storage ready');
  const key=async(key,shift=false)=>{
    const code={Enter:13,Escape:27,Tab:9,ArrowLeft:37}[key];
    for(const type of ['keyDown','keyUp'])await send('Input.dispatchKeyEvent',
      {type,key,text:type==='keyDown'&&key==='Enter'?'\r':'',code:key,windowsVirtualKeyCode:code,modifiers:shift?8:0},a.sessionId);
  };
  await dialogs({a,run,size,key,until});
  await size(390,844);
  assert.equal(await a.run('document.querySelector("#btn-continue").disabled'),true);
  await creationChecks({a,run,key});
  await run(()=>{
    document.querySelector('#creation-next').click();
  });
  await until(()=>a.run('getActiveChat()?.messages.length===2 && document.querySelectorAll(".msg-option-btn").length===3'),'offline opening');
  assert.deepEqual(await a.run('[GameState.player.performanceStats.hp,GameState.player.performanceStats.dp,GameState.player.inventory.map(i=>[i.name,i.qty]),getActiveChat().messages[1].content.includes("青山镇")]'),
    [132,66,[['低阶药材',5],['采药札记',1],['水囊',1]],true]);
  assert.equal(await run(summaries),true);
  console.log('Passed: entry stats, summary suggestions, saved drafts and chat isolation');
  assert.deepEqual(await run(offline),[1,['system','assistant','user','assistant'],'询问采药队的出发计划','',1]);
  console.log('Passed: offline choices, draft, settings and one confirmed send');
  for(const [w,h] of [[390,844],[360,800],[1366,768]]) {
    await size(w,h);
    for(const mode of ['first','stream','reading']) {
      const info=await run(failures,mode);
      console.log(w,mode,JSON.stringify({cause:info.cause,action:info.action,viewport:info.viewport,top:info.beforeJump}));
      if(mode==='reading'){
        assert.equal(info.readAt,178);
        assert.equal(info.beforeJump,info.readAt);
        assert.equal(info.offered,true);
      } else assert.equal(info.offered,false);
      if(mode!=='first')assert.ok(info.body>500);
      for(const rect of [info.cause,info.action])assert.ok(rect && rect[1]>rect[0] && rect[0]>=info.viewport[0]-1 && rect[1]<=info.viewport[1]+1, 'error or action outside viewport');
    }
  }
  const savedAt=await run(legacyFailure);
  await send('Page.reload',{},a.sessionId);
  await until(()=>a.run('performance.timeOrigin!=='+savedAt+' && typeof tavernState!=="undefined" && !tavernState.isLoading && !!db'),'legacy reload');
  await writer(a);
  assert.deepEqual(await run(retry),[1,1,1,'assistant',0,false]);
  console.log('Passed: saved pre-upgrade action retried without appending another input or rewind');
  assert.deepEqual(await run(interruptedReplay),[2,0,'重演已接续。',0,false]);
  console.log('Passed: interrupted regeneration retained original reply and recovered once');
  const [id,count,origin]=await run(returns);
  assert.equal(count,2);
  await send('Page.reload',{},a.sessionId);
  await until(()=>a.run('performance.timeOrigin!=='+origin+' && typeof tavernState!=="undefined" && !tavernState.isLoading && !!db'),'reload');
  await writer(a);
  assert.deepEqual(await run(async()=>{
    await continueGame();
    const header=document.querySelector('.tavern-heading');
    if(!header.textContent.includes('欢迎回来')||document.querySelector('.toast')?.textContent.includes('欢迎回来'))throw Error('welcome still overlays controls');
    for(const selector of ['#tavern-rewind-btn','.tavern-tool.danger']){
      const button=document.querySelector(selector),r=button.getBoundingClientRect();
      if(!button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))throw Error('covered '+selector);
    }
    return [tavernState.activeChatId,GameState.player.name,WorldState.specificSpot,Economy.gold,
      getActiveChat().messages.at(-1).content,getSaves().length,getSaves()[0].player.name];
  }),[id,'林舟归来','采药队营地',376,'营地已到。',2,'林舟']);
  console.log('Passed: ten returns, manual snapshots, storage rollback, mirror retry and reload');
  await run(async()=>{
    document.querySelector('#tavern-input').value='上一段人生的草稿';
    await confirmReturnToTitle();
    startNewGame();
    GameState.settings.apis=[];
    CreationUI.field('name','林舟');CreationUI.field('age','18');CreationUI.pick('gender','male');CreationUI.difficulty('mortal');
    CreationUI.go(3);CreationUI.preset('martial');CreationUI.go(4);CreationUI.alchemy();
    CreationUI.talent('c1');CreationUI.talent('c4');CreationUI.go(5);
    document.querySelector('.creation-build-review button:last-child').click();
    CreationUI.talent('c4');CreationUI.go(5);
    if(!document.querySelector('.creation-build-review summary').textContent.includes('生命 132 / 斗气 60'))throw Error('wrong review');
    confirmCreation();
  });
  await until(()=>a.run('getActiveChat()?.messages.length===2 && !GameTransactions.isBusy()'),'new life');
  assert.deepEqual(await run(async()=>{
    const input=document.getElementById('tavern-input');
    await switchGameView('summary');switchSummaryTab('stats');
    const body=document.getElementById('summary-body').innerText;
    return [input.value,GameState.player.performanceStats.hp,GameState.player.performanceStats.dp,
      body.includes('132')&&body.includes('60'),getSaves().length];
  }),['',132,60,true,2]);
  console.log('Passed: talent edit, new life isolation and in-game character stats');
};
