// Run against an isolated Chromium profile: node tests/game-tabs.browser.cjs path/to/browser
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { setTimeout: delay } = require('node:timers/promises');
const { createServer } = require('../tools/serve.cjs');

async function until(probe, label) {
  let last;
  for (let i=0; i<100; i++) {
    try { const result = await probe(); if (result) return result; } catch (e) { last=e; }
    await delay(100);
  }
  throw Error(label + ' timed out' + (last ? ': ' + last.message : ''));
}
async function main() {
  const binary = process.argv[2];
  assert.ok(binary, 'Pass a Chromium executable path');
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'doupo-tabs-'));
  // --root <dir> runs the same checks against a built release (for example dist/release-*).
  const rootFlag = process.argv.indexOf('--root');
  const current = createServer(rootFlag > 0 ? { root: path.resolve(process.argv[rootFlag + 1]) } : {});
  const upgradeFlag = process.argv.indexOf('--upgrade-from');
  const builtins = process.argv.includes('--builtins') ? require('./builtin-gameplay.browser.cjs') : null;
  const upgrade = builtins && upgradeFlag > 0 ? builtins.upgradeServer(current,process.argv[upgradeFlag + 1]) : null;
  const server = upgrade?.server || current;
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  const url = 'http://127.0.0.1:' + server.address().port + '/';
  const child = spawn(binary, ['--headless=new','--no-first-run','--disable-gpu','--disable-extensions','--disable-background-networking',
    '--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'], {windowsHide:true,stdio:'ignore'});
  let socket;
  try {
    const [,port,endpoint] = await until(() => {
      const file = path.join(profile,'DevToolsActivePort');
      return fs.existsSync(file) && fs.readFileSync(file,'utf8').match(/^(\d+)\s+(\/devtools\/browser\/[^\s]+)/);
    },'browser launch');
    socket = new WebSocket('ws://127.0.0.1:'+port+endpoint);
    await new Promise((resolve,reject) => {socket.onopen=resolve;socket.onerror=reject;});
    const calls = new Map(); let seq = 0;
    socket.onclose = () => {
      for (const waiter of calls.values()) waiter.reject(Error('isolated browser disconnected'));
      calls.clear();
    };
    socket.onmessage = event => {
      const msg=JSON.parse(event.data), waiter=calls.get(msg.id);
      if (waiter) { calls.delete(msg.id); if(msg.error)waiter.reject(Error(msg.error.message));else waiter.resolve(msg.result); }
    };
    const send = (method,params={},sessionId) => new Promise((resolve,reject) => {
      const id=++seq;
      const timeout = setTimeout(() => { calls.delete(id); reject(Error('CDP timeout: '+method)); },60000);
      calls.set(id,{resolve:value=>{clearTimeout(timeout);resolve(value);},reject:e=>{clearTimeout(timeout);reject(e);}});
      socket.send(JSON.stringify({id,method,params,sessionId}));
    });
    async function tab() {
      const {targetId} = await send('Target.createTarget',{url:'about:blank'});
      const {sessionId} = await send('Target.attachToTarget',{targetId,flatten:true});
      await send('Page.navigate',{url},sessionId);
      return {targetId,sessionId,run:async expression => {
        const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true},sessionId);
        if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
        return r.result.value;
      }};
    }
    const writer = tab => until(()=>tab.run('GameTabs.canWrite() && !document.body.inert'),'writer startup');
    const reader = tab => until(()=>tab.run('document.querySelector("#game-tab-reader")?.open'),'read-only entry');
    async function take(tab) {
      // Closing the other tab can resize the formerly hidden viewport. Wait
      // for layout before measuring, otherwise a real click can miss the button.
      await send('Page.bringToFront',{},tab.sessionId);
      const [x,y] = await until(() => tab.run(`(async()=>{
        if (document.visibilityState !== 'visible') return null;
        await document.fonts.ready;
        const button = document.querySelector('#game-tab-take');
        if (!button || button.disabled) return null;
        const before = button.getBoundingClientRect();
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
        const r = button.getBoundingClientRect(), x = r.x+r.width/2, y = r.y+r.height/2;
        return before.x === r.x && before.y === r.y && document.elementFromPoint(x,y) === button ? [x,y] : null;
      })()`), 'visible takeover button');
      for (const type of ['mousePressed','mouseReleased'])
        await send('Input.dispatchMouseEvent',{type,x,y,button:'left',clickCount:1},tab.sessionId);
    }
    const tabs=await Promise.all([tab(),tab()]);
    const owner=await until(async()=>{
      const states=await Promise.all(tabs.map(t=>t.run('GameTabs.canWrite() ? "writer" : document.querySelector("#game-tab-reader").open ? "reader" : ""')));
      assert.ok(states.filter(x=>x==='writer').length<=1);
      return states.includes('writer') && states.includes('reader') && tabs[states.indexOf('writer')];
    },'simultaneous startup');
    const a=owner, b=tabs.find(t=>t!==owner); await writer(a);
    if(builtins){
      await send('Target.closeTarget',{targetId:b.targetId});
      await builtins.run({a,send,until,writer,upgrade});
      await send('Browser.close').catch(()=>{});
      return;
    }
    if(process.argv.includes('--player-flow')){
      await require('./player-flow.browser.cjs')({a,b,send,until,writer});
      await send('Browser.close').catch(()=>{});
      return;
    }
    if(process.argv.includes('--creation-specials')){
      await require('./creation-specials.browser.cjs')({a,send,until});
      await send('Browser.close').catch(()=>{});
      return;
    }
    if(process.argv.includes('--theme')){
      await require('./theme.browser.cjs')({a,b,send,until,url});
      await send('Browser.close').catch(()=>{});
      return;
    }
    if(process.argv.includes('--layout')){
      await require('./ui-layout.browser.cjs')({a,send,until});
      await send('Browser.close').catch(()=>{});
      return;
    }
    if(process.argv.includes('--world-map')){
      await require('./world-map.browser.cjs')({a,b,until,send,url});
      await send('Browser.close').catch(()=>{});
      return;
    }
    if(process.argv.includes('--battle-fixture')){
      const page=await tab();
      await send('Page.navigate',{url:url+'tests/fixtures/battle.html'},page.sessionId);
      await until(()=>page.run('!!document.querySelector("#new-offer") && typeof BattleBridge !== "undefined"'),'battle fixture');
      assert.deepEqual(await page.run(`(async()=>{
        await document.querySelector('#new-offer').onclick();
        const chat=getActiveChat();
        chat.battle=BattleCore.transition(BattleCore.begin(chat.battle,GameState.player),{type:'surrender'});
        GameState.player=BattleCore.settle(GameState.player,chat.battle);
        await db.chats.put(chat);
        failNetwork=true;
        await BattleBridge.sendReport();
        const pending=getActiveChat().battle.status;
        failNetwork=false;
        await BattleBridge.sendReport();
        return [pending,getActiveChat().battle.status,calls,getActiveChat().messages.filter(m=>m.battleReportId).length];
      })()`),['report-pending','reported',2,1]);
      await send('Target.closeTarget',{targetId:page.targetId});
      console.log('Passed: isolated battle fixture retry with real turn engine');
    }
    if(process.argv.includes('--turns'))await require('./turn-engine.browser.cjs')({a});
    if(process.argv.includes('--modules'))await require('./turn-modules.browser.cjs')({a});
    if(process.argv.includes('--loading'))await require('./feature-loading.browser.cjs')({a,root:rootFlag>0?process.argv[rootFlag+1]:'.'});
    if(process.argv.includes('--services'))await require('./game-services.browser.cjs')({a,b,send,writer,reader,until});
    if(process.argv.includes('--editors'))await require('./frontend-editors.browser.cjs')({a,send});
    if(process.argv.includes('--journey')){
      const outcome=await a.run(`(async()=>{
        GameState.phase='game';GameState.player.name='合成旅人';showView('view-game');initGameWorld();
        await createNewTavernChat();
        await switchGameView('flames',document.querySelector('[data-view="flames"]'));
        FlameUI.select(19);
        const click=(root,text)=>{const btn=[...document.querySelectorAll(root+' button')].find(b=>b.textContent.includes(text));if(!btn)throw Error('missing '+text);btn.click();};
        for(const title of ['翻查守井人','翻查驼队','翻查旧窑','井底藏着','两处可能'])click('#game-view-flames',title);
        click('#game-view-flames','带入正文');
        if(!document.querySelector('#tavern-input').value.includes('沙井青光'))throw Error('missing investigation draft');
        document.querySelector('#tavern-input').value='';
        await loadGameScenes();await switchGameView('studio',document.querySelector('[data-view="studio"]'));
        click('#game-view-studio','数息收气');
        const input=document.querySelector('#tavern-input');
        if(!input.value.startsWith('【静修课'))throw Error('missing practice draft');
        const originalFetch=window.fetch, requests=[];
        let reply='肩头一紧，气息在换息时散去。', fail=false;
        GameState.settings.apis=[{id:'fixture',backend:'openai',url:'https://journey.invalid/v1',model:'fixture',enabled:true}];
        GameState.settings.activeApi='fixture';
        window.fetch=async(url,opts)=>{
          if(!String(url).startsWith('https://journey.invalid/'))throw Error('unexpected test URL');
          requests.push(JSON.parse(opts.body));
          return fail ? new Response('',{status:503}) : Response.json({choices:[{message:{content:reply},finish_reason:'stop'}]});
        };
        try {
          await sendTavernMessage();
          if(GameState.player.breathPractice?.at(-1)?.observation!==reply)throw Error('practice observation did not commit: '+document.querySelector('#notifications-container')?.textContent);
          reply='放松肩头后，气息在第三次换息时稳住了。';
          await regenerateLastTavern();
          if(GameState.player.breathPractice.length!==1 || GameState.player.breathPractice[0].observation!==reply)throw Error('practice replay kept stale observations');
          await switchGameView('studio',document.querySelector('[data-view="studio"]'));
          click('#game-view-studio','复验并尝试过关');
          if(!document.querySelector('#tavern-input').value.includes(reply))throw Error('follow-up lost evidence');
          document.querySelector('#tavern-input').value='';SceneDialogue.detach();
          const saved=JSON.parse(SaveManager.serialize(buildGameSnapshot()));
          GameState.player.flameCase.answer=0;GameState.player.breathPractice=[];
          await restoreGameSnapshot(saved);
          if(GameState.player.flameCase.answer!==2 || GameState.player.breathPractice[0].observation!==reply)throw Error('notebook round trip failed');
          const chat=getActiveChat();
          const offer={id:'escort-fixture',sourceMessageId:chat.messages.at(-1).id,status:'offered',kind:'human',enemyName:'拦路者',realm:'斗之气',evidence:'护送药车时遇袭。'};
          chat.battle=BattleCore.transition(BattleCore.begin(offer,GameState.player),{type:'surrender'});
          GameState.player=BattleCore.settle(GameState.player,chat.battle);
          await db.chats.put(chat);
          const vitals=JSON.stringify(GameState.player.combatVitals), count=requests.length;
          BattleBridge.refresh();fail=true;
          click('#battle-banner','车夫安全撤离');
          while(tavernState.isSending)await new Promise(r=>setTimeout(r,5));
          const last=getActiveChat().messages.at(-1);
          if(last.role!=='user'||!last.content.includes('玩家战后意图：先谈车夫安全撤离的条件')||getActiveChat().battle.status!=='report-pending')throw Error('failed escort report did not preserve selected intention');
          fail=false;reply='车夫还在车旁，对方示意先放下兵器。';
          await BattleBridge.sendReport();
          if(getActiveChat().battle.status!=='reported'||getActiveChat().messages.filter(m=>m.id===last.id).length!==1||requests.length!==count+2||JSON.stringify(GameState.player.combatVitals)!==vitals)throw Error('battle report retry duplicated settlement or lost report');
        } finally {window.fetch=originalFetch;}
        const payload=buildGameSnapshot();
        if(payload.player.flameCase.answer!==2)throw Error('missing case in save');
        return 'Passed: atlas evidence, revised conclusion, investigation draft, practice send/replay/follow-up, notebook JSON restore, selected escort report failure/retry';
      })()`);
      console.log(outcome);
    }
    if(process.argv.includes('--boundaries'))await require('./gameplay-boundaries.browser.cjs')({a,b,send,writer,until});
    await a.run("(async()=>{ GameState.player.name='合成旅人'; await createNewTavernChat(); buildTavern(); document.querySelector('#tavern-input').value='保留的草稿'; Economy.gold=11; if(!saveToLocalStorage())throw Error('save failed'); })()");
    await reader(b);
    assert.equal(await b.run('saveToLocalStorage()'),false);
    assert.equal(await b.run("SaveManager.write([])"),false);
    assert.equal(await b.run(`(async()=>{
      const testDB = new Dexie('DoupocangqiongTavern');
      GameTabs.guardDatabase(testDB);
      try { await testDB.open(); await testDB.table('chats').put({id:'forbidden'}); return false; }
      catch(e){return e.message.includes('只读');} finally { testDB.close(); }
    })()`),true);
    await a.run('tavernState.isSending=true');
    await take(b);
    await until(()=>b.run('document.querySelector("#game-tab-status").textContent.includes("正在操作") && !document.querySelector("#game-tab-take").disabled'),'busy refusal');
    assert.equal(await a.run('GameTabs.canWrite()'),true);
    await a.run('tavernState.isSending=false');
    await take(b); await writer(b); await reader(a);
    assert.equal(await b.run('Economy.gold'),11);
    await until(()=>a.run('document.querySelector("#game-tab-draft").textContent==="保留的草稿"'),'draft in old tab');
    await b.run("Economy.gold+=2;if(!saveToLocalStorage())throw Error('save failed')");
    await send('Target.closeTarget',{targetId:b.targetId});
    await take(a); await writer(a);
    assert.equal(await a.run('Economy.gold'),13);
    assert.equal(await a.run("buildTavern();document.querySelector('#tavern-input').value"),'保留的草稿');
    console.log('Passed: single writer, reader fences, busy refusal, handoff, latest progress, close recovery, draft restore');
    await send('Browser.close').catch(()=>{});
  } finally {
    socket?.close(); child.kill(); server.closeAllConnections(); server.close();
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
