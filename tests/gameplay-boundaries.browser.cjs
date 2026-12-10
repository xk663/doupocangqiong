const assert=require('node:assert/strict');
module.exports=async function({a,send,writer,until}){
  await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true},a.sessionId);
  await send('Emulation.setCPUThrottlingRate',{rate:4},a.sessionId);
  try {
    const result=await a.run(`(async()=>{
      const c=createChatSession({name:'合成长会话'});
      tavernState.chats.push(c);tavernState.activeChatId=c.id;
      showView('view-game');switchGameView('tavern',document.getElementById('sidebar-tavern'));
      const metrics=[];
      for(const n of [500,2000,5000]){
        c.messages=Array.from({length:n},(_,i)=>({id:'m'+i,role:i%2?'assistant':'user',content:'走进坊市。'.repeat(15)}));
        const start=performance.now();renderTavernMessages();
        const list=document.getElementById('tavern-messages');
        metrics.push({messages:n,renderMs:Math.round(performance.now()-start),anchors:list.querySelectorAll('[data-summary-message]').length});
      }
      const list=document.querySelector('#tavern-messages');
      list.querySelector('button').click();
      if(list.querySelectorAll('[data-summary-message]').length!==200)throw Error('older page missing');
      renderTavernMessages('m10');
      if(!list.querySelector('[data-summary-message="m10"]'))throw Error('source not reachable');
      tavernState.chats=[];tavernState.activeChatId=null;
      return metrics;
    })()`);
    console.log('390px viewport, CPU 4x',JSON.stringify(result));
    assert.ok(result.every(r=>r.anchors===100));
    const checks=await a.run(`(async()=>{
      const marker='<img src=x onerror="window.auditExecuted=true">';
      const chat=createChatSession({name:'合成剧情'});
      chat.messages=[createChatMessage('user','合成正文')];await db.chats.put(chat);
      tavernState.chats.push(chat);tavernState.activeChatId=chat.id;
      tavernState.tavernSettings.activeChatId=chat.id;await db.tavernSettings.put(tavernState.tavernSettings);
      GameState.player.inventory=[{id:'capsule',name:marker,qty:3,usable:true,action:'useGenderCapsule'}];
      const body=document.createElement('div');renderSummaryInventory(body);
      if(body.querySelector('img,[onclick]')||body.querySelector('.inv-name').textContent!==marker)throw Error('unsafe inventory');
      const start=JSON.stringify(GameState.player),setItem=Storage.prototype.setItem;
      Storage.prototype.setItem=function(){throw new DOMException('quota','QuotaExceededError')};
      try{if(changeCapsuleGender('capsule','male')||start!==JSON.stringify(GameState.player))throw Error('quota changed player');}
      finally{Storage.prototype.setItem=setItem;}
      if(!changeCapsuleGender('capsule','female')||GameState.player.inventory[0].qty!==2)throw Error('wrong quantity');
      const bad={id:'broken',timestamp:1,player:{inventory:'wrong'}};
      if(await SaveManager.importFile(new Blob([JSON.stringify(bad)])))throw Error('bad import accepted');
      regexScripts.push({id:'browser-check',findRegex:'needle',replaceString:'saved',placement:1});
      takeSnapshot(chat.messages,{checkpoint:7},null);if(!saveToLocalStorage())throw Error('local write');
      await db.tavernSettings.get('rewind:'+GameState.player.lifeId);
      return TimeRewind.snapshots.at(-1).id;
    })()`);
    await send('Network.enable',{},a.sessionId);
    await send('Network.emulateNetworkConditions',{offline:false,latency:100,downloadThroughput:2e6,uploadThroughput:1e6},a.sessionId);
    const before=await a.run('performance.timeOrigin');
    await send('Page.reload',{ignoreCache:true},a.sessionId);
    await until(()=>a.run('performance.timeOrigin !== '+before+' && typeof GameTabs!=="undefined" && GameTabs.canWrite() && !document.body.inert'),'weak network reload');
    await writer(a);
    assert.equal(await a.run('TimeRewind.snapshots.at(-1)?.id'),checks);
    assert.equal(await a.run("TimeRewind.snapshots.at(-1).variables.checkpoint"),7);
    assert.equal(await a.run("regexScripts.some(r=>r.id==='browser-check')"),true);
    assert.equal(await a.run("typeof WorldRegions"),'undefined');
    assert.equal(await a.run(`(async()=>{
      const snapshot=buildGameSnapshot(), chat=snapshot.tavern.chats.find(c=>c.id===snapshot.tavern.activeChatId);
      chat.messages=Array.from({length:500},(_,i)=>({id:'big'+i,role:i%2?'assistant':'user',content:'x'.repeat(2048)}));
      const legacy={...snapshot,id:'browser-large',version:2,snapshots:Array.from({length:20},(_,i)=>({id:'large'+i,chatId:chat.id,player:snapshot.player,messages:chat.messages.slice(0,460+2*i),variables:{i}}))};
      delete legacy.rewindPrefixes;
      const file=new Blob([JSON.stringify(legacy)]);
      if(file.size<=20*1024*1024||!await SaveManager.importFile(file))return false;
      const row=SaveManager.read().at(-1);
      await restoreGameSnapshot(row);
      const restored=TimeRewind.snapshots;
      return getActiveChat().messages.length===500 && restored.length===20 && restored.every((r,i)=>r.messages.length===460+2*i && r.variables.i===i);
    })()`),true);
    assert.equal(await a.run(`(()=>{
      const intervals=new Set(),start=window.setInterval,clear=window.clearInterval;
      window.setInterval=(fn,ms)=>{const id=start(fn,ms);intervals.add(id);return id;};
      window.clearInterval=id=>{intervals.delete(id);clear(id);};
      // A fresh game opens the tavern with optional gameplay disabled.
      // Re-entering it must leave no background studio refresh running.
      try{initGameWorld();initGameWorld();initGameWorld();return intervals.size===0;}
      finally{window.setInterval=start;window.clearInterval=clear;}
    })()`),true);
    await a.run('loadGameScenes()');
    assert.equal(await a.run("typeof PlaceInteractions"),'object');
    assert.equal(await a.run(`(async()=>{
      const row={text:'a'.repeat(200)+'!',layer:0,role:'assistant',depth:0};
      try{await TavernWiring.run([row],[{findRegex:'^(a+)+$',placement:0}]);return false;}
      catch(e){if(!e.message.includes('超时'))throw e;}
      const [s]=await TavernWiring.run([{...row,text:'needle'}],[{findRegex:'needle',replaceString:'saved',placement:0}]);
      return s==='saved';
    })()`),true);
    console.log('Passed: chapter reload, saved regex, quota rollback, imported field checks, lazy regional assets, worker timeout and recovery');
  } finally {
    await send('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1},a.sessionId);
    await send('Emulation.setCPUThrottlingRate',{rate:1},a.sessionId);
    await send('Emulation.clearDeviceMetricsOverride',{},a.sessionId);
  }
};
