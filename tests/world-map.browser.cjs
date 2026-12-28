'use strict';
// Use only the two disposable, same-origin profiles provided by game-tabs.browser.cjs.
const assert = require('node:assert/strict');

module.exports = async ({a,b,send,until,url}) => {
  const front = t => send('Page.bringToFront',{},t.sessionId);
  async function viewport(t,width,height) {
    await front(t);
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true},t.sessionId);
    await send('Emulation.setTouchEmulationEnabled',{enabled:true},t.sessionId);
    await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]},t.sessionId);
  }
  async function tap(t,selector) {
    const [x,y] = await until(()=>t.run(`(()=>{
      const e=document.querySelector(${JSON.stringify(selector)});
      if(!e||e.disabled)return false;
      const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
      return r.width>=44&&r.height>=44&&e.contains(document.elementFromPoint(x,y))&&[x,y];
    })()`),'44px touch target '+selector);
    await touch(t,x,y);
  }
  async function touch(t,x,y) {
    await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]},t.sessionId);
    await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]},t.sessionId);
  }
  const button = name => '[data-map-action="'+name+'"]';
  async function checkSearchViewport(t) {
    // The keyboard can pan the visual viewport or resize the entire layout.
    await t.run(`(async()=>{
      testMap.action('scene',{id:'world'});await testMap.renderPromise;
      testMap.setDetails(true);
      const input=document.querySelector('.world-search input');
      input.focus();
      input.value='青山';input.dispatchEvent(new Event('input',{bubbles:true}));
    })()`);
    const check=async name=>{
      const state=await t.run(`(async()=>{
        for(let i=0;i<3;i++)await new Promise(requestAnimationFrame);
        const input=document.querySelector('.world-search input'),r=input.getBoundingClientRect();
        const top=visualViewport.offsetTop;
        return {open:testMap.expanded,focused:document.activeElement===input,value:input.value,
          visible:r.top>=top-1&&r.bottom<=top+visualViewport.height+1&&
            document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===input,
          unchanged:beforeMap===JSON.stringify(WorldMapBridge.getContext(false))};
      })()`);
      assert.deepEqual(state,{open:true,focused:true,value:'青山',visible:true,unchanged:true},name);
    };
    await t.run(`(()=>{
      Object.defineProperties(visualViewport,{height:{value:300,configurable:true},offsetTop:{value:210,configurable:true}});
      visualViewport.dispatchEvent(new Event('resize'));
    })()`);
    await check('search in a panned visual viewport');
    await tap(t,'.world-place-list [data-id=qingshan]');
    assert.equal(await t.run('testMap.selected'),'qingshan','the keyboard must not move a result out from under a tap');
    await t.run("delete visualViewport.height;delete visualViewport.offsetTop;visualViewport.dispatchEvent(new Event('resize'))");
    await t.run("testMap.setDetails(true);document.querySelector('.world-search input').focus()");
    await viewport(t,390,370);
    await check('search after crossing the short-screen breakpoint');
    await viewport(t,844,170);
    await check('search on a short landscape screen');
    await viewport(t,390,844);
    await check('search after keyboard dismissal');
    await t.run("document.activeElement.blur();testMap.setDetails(false)");
  }
  async function checkLabelTargets(t) {
    const result=await t.run(`(async()=>{
      const v=testMap;
      v.action('scene',{id:'world'});await v.renderPromise;v.renderer.reset();
      for(let i=0;i<4;i++)await new Promise(requestAnimationFrame);
      const stage=document.querySelector('.world-stage'),frame=stage.getBoundingClientRect(),missed=[];
      const records=v.renderer.labelRecords.filter(item=>item.box);
      for(const {label,button,node} of records){
        let box=label.getBoundingClientRect();
        if(box.left<frame.left||box.right>frame.right){
          stage.scrollLeft+=box.left+box.width/2-frame.left-frame.width/2;
          box=label.getBoundingClientRect();
        }
        const x=box.left+box.width/2,y=box.top+box.height/2;
        const target=document.elementFromPoint(x,y);
        if(!button.contains(target))missed.push([node.name,target?.closest('button')?.title]);
      }
      return {count:records.length,missed};
    })()`);
    assert.deepEqual(result,{count:43,missed:[]},'each visible label must select its own location');
    // This label used to be covered by a later pin even though the text boxes did not overlap.
    const [x,y]=await t.run(`(()=>{
      const {label}=testMap.renderer.labelRecords.find(r=>r.node.id==='tianya');
      label.scrollIntoView({inline:'center',block:'nearest'});
      const box=label.getBoundingClientRect();return [box.left+box.width/2,box.top+box.height/2];
    })()`);
    await touch(t,x,y);
    assert.equal(await t.run('testMap.selected'),'tianya');
  }
  async function checkAtlas(t,light) {
    const initial=await t.run(`(async()=>{
      const host=document.querySelector('.world-map-root');
      const v=window.testMap=await WorldMapUI.mount(host);
      await v.renderPromise;await document.fonts.ready;
      const r=v.renderer,stage=host.querySelector('.world-stage').getBoundingClientRect();
      window.beforeMap=JSON.stringify(WorldMapBridge.getContext(false));
      return [r.host.dataset.renderer,r.actorReady,stage.height,document.documentElement.scrollWidth<=innerWidth,
        !r.motion,host.scrollHeight<=host.clientHeight+1];
    })()`);
    assert.equal(initial[0],light?'lightweight':'pixi');
    assert.equal(initial[1],true);
    assert.ok(initial[2]>=220,'visible stage height '+initial[2]);
    assert.deepEqual(initial.slice(3),[true,true,true]);
    await tap(t,'.world-travel-toggle');
    await tap(t,button('travel-close'));
    assert.equal(await t.run("document.querySelector('.world-play-controls').hidden"),true);
    if(light)await checkLabelTargets(t);
    else await checkSearchViewport(t);
    const result=await t.run(`(async()=>{
      const v=testMap,r=v.renderer;
      v.action('scene',{id:'world'});await v.renderPromise;
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      const terrain=r.layers.background,actor=r.actor,records=r.labelRecords;
      const select=document.querySelector('[data-map-region]');
      select.value='qingshan';select.dispatchEvent(new Event('change',{bubbles:true}));
      await v.renderPromise;
      const route=r.model.routeIds,legend=document.querySelector('.world-map-legend').textContent;
      // The terrain remains bright at night. Both renderers must outline only the glyphs.
      let readable=true;
      for(const theme of ['light','night']){
        Theme.set(theme);
        await new Promise(resolve=>requestAnimationFrame(resolve));
        const record=r.labelRecords.find(item=>item.box);
        const channels=color=>[color>>16,(color>>8)&255,color&255];
        readable&&=channels(r.colors.label).every(c=>c<100)&&channels(r.colors.halo).every(c=>c>200);
        if(record.label){
          const style=getComputedStyle(record.label);
          readable&&=style.backgroundColor==='rgba(0, 0, 0, 0)'&&style.textShadow!=='none'&&style.outlineStyle==='none';
        }else{
          const stroke=record.text.style.stroke;
          readable&&=stroke.width>0&&stroke.width<=3;
        }
      }
      const input=document.querySelector('.world-search input');
      input.value='青山';input.dispatchEvent(new Event('input',{bubbles:true}));
      const item=document.querySelector('.world-place-list [data-id=qingshan]');
      const selected=item?.getAttribute('aria-pressed');item.click();await v.renderPromise;
      const fog=document.querySelector('[data-map-toggle=fog]');fog.click();await v.renderPromise;
      return {route,legend,selected,readable,ready:r.actorReady,
        unchanged:beforeMap===JSON.stringify(WorldMapBridge.getContext(false)),
        noMove:!WorldMapBridge.isMoving()&&!v.preparing&&!v.running,
        expanded:v.expanded,reused:r.layers.background===terrain&&r.actor===actor&&r.labelRecords===records,
        drawn:r.mode==='dom'?r.layers.routes.childElementCount>0&&!r.layers.fog.hidden:r.layers.routes.context.instructions.length>0,
        routeText:document.querySelector('.world-trip')?.textContent||''};
    })()`);
    assert.deepEqual(result.route,light?['wutan--wutan-market','wutan--qingshan']:['wutan--qingshan']);
    assert.match(result.legend,/已高亮前往/);
    assert.match(result.routeText,/乌坦城.*青山/);
    assert.equal(result.selected,'true');
    for(const key of ['readable','ready','unchanged','noMove','expanded','reused','drawn'])assert.ok(result[key],key);
    await tap(t,'.world-sheet-action '+button('travel'));
    await until(()=>t.run("!!testMap.renderer.walking && WorldMapBridge.isMoving()"),'walking');
    assert.equal(await t.run("document.querySelector('.world-travel-toggle').disabled"),true);
    await tap(t,button('stop'));
    await until(()=>t.run("!testMap.running && !WorldMapBridge.isMoving()"),'stopped');
    assert.equal(await t.run(`(async()=>{
      const v=testMap;await v.renderPromise;
      const p=WorldNavigation.worldPosition(v.data,v.ctx().state),q=v.renderer.actorPosition;
      return document.querySelector('.world-walkbar').hidden&&WorldNavigation.distance(p,q)<.01;
    })()`),true,'animation and committed position diverged');
  }

  await viewport(a,390,844);
  await a.run(`(async()=>{
    GameState.phase='game';GameState.player.name='地图回归旅人';GameState.player.race='人族';
    showView('view-game');initGameWorld();if(!getActiveChat())await createNewTavernChat();
    await switchGameView('worldmap');
  })()`);
  await checkAtlas(a,false);
  const cycles=await a.run(`(async()=>{
    const host=document.querySelector('.world-map-root');
    let v=testMap,peak=0,count;
    for(let i=0;i<20;i++){
      WorldMapUI.suspend(host);
      if(!v.destroyed||v.cleanups.length||v.renderer.cleanups.length||v.renderer.pending.size||v.renderer.walking||
         host.childElementCount||WorldActor.assets.size||WorldMapBridge.isMoving())throw Error('leaked map resources at '+i+' '+JSON.stringify([v.cleanups.length,v.renderer.cleanups.length,v.renderer.pending.size,host.childElementCount,WorldActor.assets.size,WorldMapBridge.isMoving()]));
      v=await WorldMapUI.mount(host);
      if(!await v.renderPromise)throw Error('map did not commit at '+i);
      const size=v.cleanups.length+v.renderer.cleanups.length;
      count??=size;
      if(size!==count||host.querySelectorAll('.world-canvas').length!==1)throw Error('duplicate listeners or canvases at '+i);
      const refs=[...WorldActor.assets.values()].reduce((n,entry)=>n+entry.refs,0);
      peak=Math.max(peak,refs);
      if(refs!==2)throw Error('unbalanced texture references at '+i+' refs='+refs);
    }
    WorldMapUI.suspend(host);await Promise.all([...WorldActor.retiring.values()]);
    return {peak,count,retired:WorldActor.retiring.size};
  })()`);
  assert.equal(cycles.peak,2);
  assert.equal(cycles.retired,0);
  console.log('Passed: 20 Pixi mount cycles, '+cycles.count+' stable listeners/cleanups, two texture references, zero retained');
  const arrivals=await a.run(`(async()=>{
    const host=document.getElementById('game-view-worldmap'),before=GameState.player,world=WorldState;
    const results=[];
    try{
      const hidden=DoupoWorldData.nodes.find(n=>n.secret&&n.scene==='world');
      for(const id of ['holy-pill','ancient-city','wutan-market','tianya',hidden.id]){
        const place=CreationRules.places.find(x=>x.id===id);
        const p=GameState.player={...before,startLocation:id,exploration:null,initialRealm:'斗圣·四星中期'};
        const initial=CreationRules.initialState(p);
        p.realm=initial.realm;WorldState=initial.world;
        const v=await WorldMapUI.mount(host);await v.renderPromise;
        const pose=WorldNavigation.position(v.data,v.ctx().state);
        if(v.selected!==id||v.ctx().state.locationId!==id||v.scene!==pose.sceneId||
           WorldNavigation.distance(v.renderer.actorPosition,pose)>.01||!WorldState.specificSpot.includes(place.name))throw Error('birth map mismatch '+id);
        results.push(id);
        WorldMapUI.suspend(host);
      }
    }finally{GameState.player=before;WorldState=world;}
    return results;
  })()`);
  assert.equal(arrivals.length,5);
  console.log('Passed: selected map node and rendered actor at '+arrivals.join(', '));
  await viewport(b,844,390);
  await send('Page.navigate',{url:url+'map.html?practice=1&mapRenderer=lightweight'},b.sessionId);
  await until(()=>b.run("!!document.querySelector('#world-demo-root [data-actor-error=false]')"),'practice map');
  await checkAtlas(b,true);
  const failure=await b.run(`(async()=>{
    const v=testMap,r=v.renderer,read=()=>JSON.stringify(v.ctx());
    const before=read(),original=Storage.prototype.setItem;
    const p=WorldNavigation.worldPosition(v.data,v.ctx().state);
    const target={x:p.x+2,y:p.y};
    let attempts=0;
    Storage.prototype.setItem=function(key,value){
      if(key==='doupo-world-practice-v1'){attempts++;throw Error('模拟存储配额不足');}
      return original.apply(this,arguments);
    };
    try{await v.move({point:target,sceneId:'world'});await v.renderPromise;}
    finally{Storage.prototype.setItem=original;}
    const warning=document.querySelector('.world-status').textContent;
    const rolledBack=read()===before&&WorldNavigation.distance(r.actorPosition,p)<.01;
    const journal=v.ctx().state.journal.length;
    await v.move({point:target,sceneId:'world'});await v.renderPromise;
    const saved=JSON.parse(localStorage.getItem('doupo-world-practice-v1'));
    return {attempts,warning,rolledBack,delta:saved.state.journal.length-journal,
      saved:WorldNavigation.distance(saved.state.pose,target)<.01};
  })()`);
  assert.equal(failure.attempts,1);
  assert.match(failure.warning,/未能保存.*配额/);
  assert.equal(failure.rolledBack,true);
  assert.equal(failure.delta,1);
  assert.equal(failure.saved,true);
  console.log('Passed: two mobile orientations, touch preview and stop, route overlays, read-only browsing, save failure and retry');
};
