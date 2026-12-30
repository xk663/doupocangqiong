// Browser coverage for the differentiated bloodline, body and relationship chapters.
const assert = require('node:assert/strict');

module.exports = async function creationSpecials({a,send,until}) {
  await send('Page.bringToFront',{},a.sessionId);
  await until(()=>a.run('!tavernState.isLoading && !!db'),'creation storage ready');
  await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true},a.sessionId);
  await a.run("(()=>{startNewGame();CreationUI.go('bloodline',true);})()");

  await until(()=>a.run('CreationRules.places.length>300'),'full birthplace directory');
  assert.deepEqual(await a.run('[CreationRules.chapters.length,!!document.querySelector("[data-chapter=past]"),GameState.player.pastId===undefined]'),[9,false,true]);
  const extendedChapterIndicators=await a.run("(()=>{CreationUI.go(0,true);return ['fate','opportunity'].map(id=>{CreationUI.go(id,true);const active=document.querySelector('#creation-steps [aria-current=step]');CreationUI.pick(id==='fate'?'fateId':'opportunityId',id==='fate'?'omens':'guard_token');const afterPick=document.querySelector('#creation-steps [aria-current=step]');return {id,active:active?.dataset.chapter,afterPick:afterPick?.dataset.chapter,chapter:CreationUI.currentChapter()};});})()");
  assert.deepEqual(extendedChapterIndicators,[
    {id:'fate',active:'fate',afterPick:'fate',chapter:'fate'},
    {id:'opportunity',active:'opportunity',afterPick:'opportunity',chapter:'opportunity'}
  ]);
  await a.run("CreationUI.go('bloodline',true)");

  const initialBloodline=await a.run("(()=>({heading:document.querySelector('#creation-page-title').textContent,track:document.querySelector('#creation-bloodline-track')?.innerText||'',nodes:document.querySelectorAll('.bloodline-track-node').length,purity:document.querySelectorAll('#creation-bloodline-purity .creation-choice').length,awakening:document.querySelectorAll('#creation-bloodline-awakening .creation-choice').length}))()");
  assert.equal(initialBloodline.heading,'你从何处而来');
  assert.equal(initialBloodline.nodes,3);
  assert.equal(initialBloodline.purity,3);
  assert.equal(initialBloodline.awakening,3);
  assert.match(initialBloodline.track,/寻常血脉/);
  assert.match(initialBloodline.track,/尚未觉醒/);

  await a.run("(()=>{CreationUI.pick('bloodlinePurity','pure');CreationUI.pick('bloodlineAwakening','trace');})()");
  const markedBloodline=await a.run("(()=>({purity:GameState.player.bloodlinePurity,awakening:GameState.player.bloodlineAwakening,track:document.querySelector('#creation-bloodline-track').innerText,source:document.querySelector('.creation-bloodline-note')?.innerText||''}))()");
  assert.deepEqual([markedBloodline.purity,markedBloodline.awakening],['pure','trace']);
  assert.match(markedBloodline.track,/纯血根基/);
  assert.match(markedBloodline.track,/留下征兆/);
  assert.match(markedBloodline.source,/可追查征兆/);

  const chapterLabels=await a.run("(()=>{CreationUI.go('origin',true);const origin=document.querySelector('#creation-page-title').parentElement.innerText;CreationUI.go('foundation',true);const foundation=document.querySelector('#creation-page-title').parentElement.innerText;CreationUI.go('talent',true);const talent=document.querySelector('#creation-page-title').parentElement.innerText;return [origin,foundation,talent];})()");
  assert.match(chapterLabels[0],/CHAPTER 04/);
  assert.match(chapterLabels[1],/CHAPTER 05/);
  assert.match(chapterLabels[2],/CHAPTER 06/);

  const body=await a.run("(()=>{CreationUI.attribute('fire');CreationUI.pick('bodyId','fire_spirit');CreationUI.trait('quick_memory');return {body:GameState.player.bodyId,traits:GameState.player.traitIds.slice(),selected:document.querySelector('#creation-body [data-choice=\"fire_spirit\"]')?.classList.contains('selected'),summary:document.querySelector('#creation-effect-summary')?.innerText||''};})()");
  assert.equal(body.body,'fire_spirit');
  assert.deepEqual(body.traits,['quick_memory']);
  assert.equal(body.selected,true);
  assert.match(body.summary,/天生火灵体/);
  assert.match(body.summary,/灵识专注/);
  assert.match(body.summary,/生命/);

  const ordinaryRelations=await a.run("(()=>{CreationUI.go('enter',true);return {disabled:document.querySelectorAll('#creation-relationships .choice-disabled').length,solo:document.querySelector('#creation-relationships [data-choice=\"solo\"]')?.disabled,note:document.querySelector('#creation-relationships [data-choice=\"old_guard_contact\"] .choice-badge')?.innerText||''};})()");
  assert.equal(ordinaryRelations.disabled,2);
  assert.equal(ordinaryRelations.solo,false);
  assert.match(ordinaryRelations.note,/家世|机缘/);

  const relation=await a.run("(()=>{CreationUI.go('family',true);CreationUI.pick('familyId','mercenary_orphan');CreationUI.go('opportunity',true);CreationUI.pick('opportunityId','guard_token');CreationUI.go('enter',true);CreationUI.pick('relationshipId','old_guard_contact');return {enabled:document.querySelector('#creation-relationships [data-choice=\"old_guard_contact\"]')?.disabled===false,detail:document.querySelector('#creation-relation-detail')?.innerText||'',record:GameState.player.relationshipId,mobileFits:document.documentElement.scrollWidth<=document.documentElement.clientWidth&&document.body.scrollWidth<=document.body.clientWidth};})()");
  assert.equal(relation.enabled,true);
  assert.equal(relation.record,'old_guard_contact');
  assert.match(relation.detail,/顾叔/);
  assert.match(relation.detail,/佣兵遗孤与旧护卫信物/);
  assert.match(relation.detail,/线索待确认/);
  assert.match(relation.detail,/青山镇采药队/);
  assert.equal(relation.mobileFits,true);

  await refreshChecks(a,send);
  await lifecycle(a,send,until);
  await send('Emulation.clearDeviceMetricsOverride',{},a.sessionId);
  console.log('Passed: bloodline ladder, chapter labels, body effects and sourced relationship UI');
};

async function refreshChecks(a,send){
  const run=(fn,...args)=>a.run('('+fn+')(...'+JSON.stringify(args)+')');
  const storage=async()=>JSON.stringify([localStorage.getItem('doupo_runtime'),await db.tavernSettings.toArray(),await db.chats.toArray()]);
  const before=await run(storage);
  await run(()=>{
    startNewGame();
    const $=s=>document.querySelector(s);
    const check=(ok,msg)=>{if(!ok)throw Error(msg);};
    const ui=CreationUI,player=GameState.player;
    ui.field('name','江澈');ui.field('age','23');ui.go('foundation');
    ui.go('destiny',true);
    check([...$('#creation-avatar').options].map(x=>x.text).join(',')==='萧炎,萧熏儿,小医仙,彩鳞','avatar names');
    ui.pick('mapAvatarId','xuner');
    check(player.name==='江澈'&&$('#creation-file').textContent.includes('萧熏儿'),'avatar independent from identity');
    ui.go('foundation');
    const budget=n=>{
      check($('#creation-file-label').innerText.includes('已用 '+n+' / 100 点'),'file price');
      check($('#creation-file').textContent.includes('六维根基　'+n+' 点'),'stat cost');
      check(Number($('#creation-points-value').textContent)===100-n,'points available');
    };
    budget(0);$('#stat-more-endurance').click();budget(1);$('#stat-less-endurance').click();budget(0);
    ui.go('talent');
    check($('.spirit-layer').dataset.element==='none','unselected orb');
    check(!$('.creation-attribute-panel').innerText.includes('药方'),'irrelevant alchemy note');
    for(const tier of TALENT_TIERS){
      ui.talentFilter(tier.key);
      check(!$('.creation-talent-layout .choice-badge')&&!/开局改编|游戏禀赋|原著体质|自由演绎/.test($('#creation-content').innerText),'talent origin');
      check($('.creation-talent-layout .choice-cost')?.textContent===tier.cost+' 点','tier price');
    }
    const artwork=new Set(),palettes=new Set();
    for(const {id} of DOUQI_ATTRS){
      ui.attribute(id);
      const layer=$('.spirit-layer');
      check(layer.dataset.element===id&&layer.offsetWidth>20,'element '+id);
      artwork.add(layer.querySelector('path').getAttribute('d'));
      palettes.add(getComputedStyle(layer).backgroundImage);
      ui.attribute(id);
    }
    check(artwork.size===DOUQI_ATTRS.length&&palettes.size===artwork.size,'distinct element art');
    ui.attribute('water');ui.attribute('fire');
    check(document.querySelectorAll('.creation-spirit-orb.dual svg').length===2&&player.pointsSpent===10,'dual spirit');
    $('#creation-body [data-choice=stone_bones]').click();
    $('#creation-positive-traits [data-choice=light_feet]').click();
    $('#creation-negative-traits [data-choice=shaky_hand]').click();
    check(player.pointsSpent===18&&$('#creation-effect-summary').innerText.includes('速度 85 → 87')&&
      $('#creation-effect-summary').innerText.includes('90% → 86%'),'combat delta');
    ui.go('fate');creationNext();
    check(ui.currentChapter()==='opportunity'&&$('#creation-progress-label').textContent==='08 / 09','chapter count');
    creationPrev();check(ui.currentChapter()==='fate','back to fate');creationNext();
    const card=$('#creation-opportunity [data-choice=skill_scroll]');
    check(card.innerText.includes('18 点')&&card.innerText.includes('缺下卷'),'grade or price');
    card.click();check(player.pointsSpent===36,'opportunity debit');
    $('#creation-opportunity [data-choice=wood_core]').click();
    check(player.pointsSpent===26,'opportunity refund');
    ui.go('enter');
    $('.creation-opening-preview summary').click();
    check($('.creation-opening-preview').innerText.includes('二阶木系魔核×1'),'opening lead');
  });
  const session=a.sessionId;
  for(const [width,height] of [[1366,768],[1051,889],[876,889],[320,480],[390,844]]){
    const touch=width<500;
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:touch},session);
    await send('Emulation.setTouchEmulationEnabled',{enabled:touch},session);
    async function click(selector){
      const point=await run(async sel=>{
        const node=document.querySelector(sel);
        node.scrollIntoView({block:'center',behavior:'instant'});
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
        const r=node.getBoundingClientRect(),x=Math.floor(r.left+r.width/2),y=Math.floor(r.top+r.height/2);
        if(!node.contains(document.elementFromPoint(x,y))&&!(node.matches('.birth-pin')&&document.elementFromPoint(x,y)?.closest('.birth-pin')))throw Error('unreachable '+sel+' at '+x+','+y);
        return {x,y};
      },selector);
      if(touch){
        await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]},session);
        await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]},session);
      }else{
        for(const type of ['mousePressed','mouseReleased'])await send('Input.dispatchMouseEvent',{type,button:'left',clickCount:1,...point},session);
      }
    }
    await run(async()=>{
      const map=document.querySelector('#creation-places');
      await map.querySelector('img').decode();
      if(map.querySelectorAll('button').length!==DoupoWorldData.nodes.filter(n=>n.scene==='world').length||map.clientHeight<170)throw Error('map area');
      for(const button of map.querySelectorAll('button')){
        const r=button.getBoundingClientRect(),m=map.getBoundingClientRect();
        const node=DoupoWorldData.nodes.find(n=>n.id===button.dataset.choice);
        if(Math.abs((r.left+r.width/2-m.left)/m.width*100-node.x)>.1||Math.abs((r.top+r.height/2-m.top)/m.height*100-node.y)>.1||r.height<44)throw Error('misplaced pin');
      }
      for(const theme of ['night','light']){
        Theme.set(theme);
        const img=map.querySelector('img');
        if(!img.naturalWidth||!img.offsetWidth||getComputedStyle(img).visibility!=='visible')throw Error('missing atlas');
        for(const pin of map.querySelectorAll('button')){
          const css=getComputedStyle(pin);
          if(css.appearance!=='none'||css.backgroundColor!=='rgba(0, 0, 0, 0)'||css.boxShadow!=='none'||css.borderWidth!=='0px'||pin.offsetWidth!==44||pin.offsetHeight!==44)throw Error('opaque pin '+theme);
        }
      }
      const search=document.querySelector('#creation-place-search');
      search.value='不存在的地方';search.dispatchEvent(new Event('input'));
      if(!document.querySelector('#creation-place-results').innerText.includes('没有匹配'))throw Error('empty search');
      search.value='丹城';search.dispatchEvent(new Event('input'));
    });
    await click('[data-place="holy-pill"]');
    await run(()=>{
      if(!document.querySelector('#creation-pin-holy-pill.selected')||GameState.player.startLocation!=='wutan')throw Error('search preview');
    });
    await click('#creation-cancel-place');
    await click('.birth-search button');
    await run(()=>{
      if(document.querySelector('#creation-place-search').value||GameState.player.pendingLocation)throw Error('cancel or clear');
    });
    for(const id of ['tower','magma']){
      await click('#creation-pin-'+id);
      assert.equal(await a.run("['tower','magma'].every(id=>document.querySelector('[data-nearby='+id+']')!==null)"),true);
      await click('[data-nearby='+id+']');
      assert.deepEqual(await a.run('[GameState.player.startLocation,GameState.player.pendingLocation]'),['wutan',id]);
      await click('#creation-cancel-place');
      await run(id=>document.getElementById('creation-pin-'+id).focus(),id);
      for(const type of ['keyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,key:'Enter',text:type==='keyDown'?'\r':'',code:'Enter',windowsVirtualKeyCode:13},session);
      assert.equal(await a.run('GameState.player.pendingLocation'),id);
      await click('#creation-cancel-place');
    }
    for(const id of ['qingshan','shimo','tianya','holy-pill','wutan']){
      const prior=await a.run('GameState.player.startLocation');
      await click('#creation-pin-'+id);
      if(await a.run("!!document.querySelector('#birth-near button')"))await click('[data-nearby='+id+']');
      assert.deepEqual(await a.run('[GameState.player.startLocation,GameState.player.pendingLocation,document.querySelector("#creation-places [aria-pressed=true]").dataset.choice]'),[prior,id,id]);
      if(id==='qingshan'){
        await a.run('confirmCreation()');
        assert.deepEqual(await a.run('[GameState.phase,document.activeElement.id]'),['creation','creation-confirm-place']);
      }
      await click('#creation-confirm-place');
      await run(id=>{
        const place=CreationRules.places.find(x=>x.id===id);
        if(GameState.player.startLocation!==id||GameState.player.pendingLocation||
          !document.querySelector('.creation-review').textContent.includes(place.name)||
          !document.querySelector('.creation-origin-summary').textContent.includes(place.spot)||
          !document.querySelector('.creation-opening-preview').textContent.includes(place.opening))
          throw Error('wrong departure '+id);
        if(document.querySelector('#creation-content').scrollWidth>document.querySelector('#creation-content').clientWidth+1)
          throw Error('map overflow');
      },id);
    }
  }
  await send('Emulation.setTouchEmulationEnabled',{enabled:false},session);
  await run(async()=>{
    const $=s=>document.querySelector(s);
    CreationUI.showMap('world',4);CreationUI.searchPlace('塔');CreationUI.previewPlace('tower');
    const view=$('#birth-viewport');view.scrollLeft=139;view.scrollTop=74;
    CreationUI.pick('starterKit','training');
    if($('#birth-viewport').scrollLeft!==139||$('#birth-viewport').scrollTop!==74||$('#creation-place-search').value!=='塔'||GameState.player.pendingLocation!=='tower')throw Error('map state lost');
    $('.birth-atlas').src='data:image/webp;base64,AAAA';
    await new Promise(resolve=>$('.birth-atlas').addEventListener('error',resolve,{once:true}));
    if(!$('.birth-failure')||$('.birth-pin'))throw Error('atlas fallback');
    $('[data-place=tower]').click();$('#creation-confirm-place').click();
    if(GameState.player.startLocation!=='tower')throw Error('list fallback');
    $('.birth-failure button').click();await $('.birth-atlas').decode();
  });
  assert.equal(await run(storage),before);
  console.log('Passed: zero ledger, five talent tiers, distinct orbs, graded rewards and mouse/touch birthplace changes');
}

async function lifecycle(a,send,until){
  const run=(fn,...args)=>a.run('('+fn+')(...'+JSON.stringify(args)+')');
  async function reload(){
    const origin=await a.run('performance.timeOrigin');
    await send('Page.reload',{},a.sessionId);
    await until(()=>a.run('performance.timeOrigin!=='+origin+' && typeof tavernState!=="undefined" && !tavernState.isLoading && !!db && GameTabs.canWrite()'),'creation reload');
  }
  async function enter(method,age,name){
    const byId=id=>document.getElementById(id);
    const fill=(id,value)=>{const box=byId(id);box.value=value;box.dispatchEvent(new Event('input',{bubbles:true}));};
    startNewGame();
    await FeatureModules.ensureShared('birthplaces');
    const mode=['custom','quick','random'].indexOf(method);
    byId('creation-methods').children[mode].click();
    fill('input-name',name);fill('input-age',age);
    if(method==='quick'){
      const build=()=>document.querySelector('#creation-quick-builds [data-choice="steady"]').click();
      build();
      if(GameState.player.quickBuildId || document.activeElement.closest('#gender-group')==null)throw Error('default personal choices accepted');
    }
    byId('gender-group').children[2].click();fill('input-gender','云游者');
    const avatar=byId('creation-avatar');avatar.value='xiaoyixian';avatar.dispatchEvent(new Event('change'));
    if(byId('creation-world-mode')||byId('creation-mode-label')||GameState.player.worldMode!=='free')throw Error('unexpected story mode');
    if(!byId('creation-file-label').textContent.includes('已用 0 / 100 点'))throw Error('unexpected initial budget');
    document.querySelector('[data-choice="normal"]').click();
    if(method==='quick')document.querySelector('#creation-quick-builds [data-choice="herbalist"]').click();
    else if(method==='random'){
      byId('creation-lock-name').nextElementSibling.click();
      fill('creation-random-seed','42');
      document.querySelector('.creation-random-controls button').click();
    }else{
      CreationUI.go('bloodline');
      const card=document.querySelector('[data-choice="snake"]');card.focus();card.click();
      if(document.activeElement.dataset.choice!=='snake')throw Error('lost keyboard focus');
      CreationUI.go('talent');CreationUI.attribute('wind');CreationUI.go('enter');
    }
    if(CreationUI.currentChapter()!=='enter'||GameState.player.age!==age||GameState.player.name!==name)throw Error('entry values or route');
    byId('creation-file-label').click();
    const host=byId('creation-content');
    if(host.scrollWidth>host.clientWidth+1||!byId('creation-file').textContent.includes(age+'岁'))throw Error('age or layout');
    document.querySelector('.creation-opening-preview summary').click();
    if(!document.querySelector('.creation-review').textContent.includes(age+'岁'))throw Error('age lost in review');
  }
  const storage=async()=>JSON.stringify([localStorage.getItem('doupo_runtime'),localStorage.getItem('doupo_player'),
    localStorage.getItem('doupo_phase'),localStorage.getItem('doupo_saves'),await db.tavernSettings.toArray(),await db.chats.toArray()]);
  const state=()=>[document.querySelector('#btn-continue').disabled,GameState.player.name,GameState.player.lifeId,
    tavernState.activeChatId,TimeRewind.snapshots.length,tavernState.chats.length,localStorage.getItem('doupo_saves')];
  await a.run("showView('view-title')");
  const ages=['0','17','18','10000','9007199254740993123456789','7'.repeat(400)];
  await run(()=>{
    startNewGame();
    const input=document.getElementById('input-age');
    if(input.type!=='text'||input.inputMode!=='numeric')throw Error('age cannot preserve long integers');
    for(const invalid of ['',' ','-1','12.5','abc','1e2',' 4']){
      input.value=invalid;input.dispatchEvent(new Event('input'));
      if(!CreationRules.validate(GameState.player,CreationUI.catalog()).some(x=>x.message==='请填写有效年龄'))throw Error('accepted '+invalid);
    }
    showView('view-title');
  });
  for(const old of [false,true]){
    for(const method of ['custom','quick','random']){
      const original=await run(state),before=await run(storage);
      await run(enter,method,'17','待放弃旅人');
      assert.equal(await run(storage),before);
      await run(()=>{
        if(!GameStore.isCreating())throw Error('creation ownership lost');
        const player=GameState.player;
        openConnectionSettings();closeSettings();
        if(GameState.player!==player)throw Error('settings lost current choices');
        GameState.settings.testPreference='保留偏好';
        if(!saveToLocalStorage())throw Error('preference write failed');
        if(SaveManager.create())throw Error('manual draft save');
        document.querySelector('.creation-rail-back').click();
        if(document.querySelector('#input-name')||GameStore.isCreating())throw Error('old input retained');
      });
      assert.equal((await run(storage)).includes('待放弃旅人'),false);
      assert.deepEqual(await run(state),original);
      await run(enter,method,'18','待刷新旅人');await reload();
      assert.deepEqual(await run(state),original);
      assert.equal((await run(storage)).includes('待刷新旅人'),false);
      assert.equal(await a.run("GameState.settings.testPreference==='保留偏好'"),true);
      await run(()=>{
        startNewGame();
        if(GameState.player.name||GameState.player.age!==''||GameState.player.randomLocks.length||CreationUI.currentChapter()!=='destiny')throw Error('unexpected resumption');
        showView('view-title');
      });
    }
    if(old)break;
    await run(enter,'quick','0','旧人生');
    await run(async()=>{
      await confirmCreation();
      if(!getActiveChat()||GameState.player.bodySecrets||GameState.player.age!=='0')throw Error('minor entry');
      const preview=assembleTavernPrompt({userInput:'继续',preview:true,preset:{prompt_nsfw:'不应发送的提示'}});
      if(/NSFW|不应发送的提示/.test(preview.systemMsg)||!preview.systemMsg.includes('主角未成年'))throw Error('minor prompt '+JSON.stringify(preview.systemMsg.match(/.{0,15}(?:NSFW|不应发送的提示|主角未成年).{0,26}/g)));
      if(!getActiveChat().messages[0].content.includes('年龄：0岁'))throw Error('missing age');
      await switchGameView('summary');if(document.querySelector('[onclick*="secret"]'))throw Error('minor tab');
      await switchGameView('personnel');
      const people=document.getElementById('game-view-personnel').innerText;
      if(!people.includes('周掌柜')||!people.includes('线索待确认')||!people.includes('观望'))throw Error('missing source');
      await FeatureRuntime.ensureConversation();
      WorldMapBridge.ensure();
      if(GameState.player.exploration.locationId!=='qingshan'||GameState.player.exploration.avatarId!=='xiaoyixian')throw Error('incorrect map');
      takeSnapshot(getActiveChat().messages,getActiveChat().variables);
      if(!SaveManager.create())throw Error('manual save failed');
      await confirmReturnToTitle();
    });
    await reload();
    assert.equal((await run(state))[4],1);
  }
  console.log('Passed: settings, exit and reload with and without a formal life on all three paths');
  const previous=await run(state),before=await run(storage);
  await run(enter,'quick',ages.at(-1),'事务旅人');
  await run(async()=>{
    const show=window.showView,put=db.tavernSettings.put;
    const notify=window.showToast,notices=[];window.showToast=(msg,type)=>notices.push(type);
    try{
      window.showView=id=>{if(id!=='view-game')show(id);};
      await confirmCreation();window.showView=show;
      if(GameState.phase!=='creation')throw Error('committed without a chat screen');
      let commits=0;
      db.tavernSettings.put=function(record){
        if(record.id!=='main')return put.call(this,record);
        if(!getActiveChat()?.messages.length||!document.querySelector('#view-game.active #game-view-tavern.active textarea'))throw Error('session not ready before put');
        commits++;throw Error('模拟主记录失败');
      };
      await Promise.all([confirmCreation(),confirmCreation()]);
      if(commits!==1||notices.includes('success')||GameState.phase!=='creation'||document.getElementById('creation-next').disabled)throw Error('unsafe commit or retry');
    }finally{window.showView=show;db.tavernSettings.put=put;window.showToast=notify;}
  });
  assert.equal(await run(storage),before);
  assert.deepEqual((await run(state)).slice(3),previous.slice(3));
  await run(async()=>{await Promise.all([confirmCreation(),confirmCreation()]);});
  await reload();
  assert.equal(await a.run('GameState.player.age'),ages.at(-1));
  assert.equal(await a.run('GameState.player.inventory.filter(x=>x.id==="boon-formula-fragment").length'),1);
  assert.equal((await run(state))[5],previous[5]+1);
  assert.equal((await run(state))[6],previous[6]);
  assert.equal((await run(state))[4],0);
  console.log('Passed: cancelled view, Dexie rollback, single retry, previous saves and 400-digit age');
  for(const [index,age] of ages.slice(0,-1).entries()){
    await run(enter,['custom','quick','random'][index%3],age,'旅人'+index);
    const destination=await run(async index=>{
      const ui=CreationUI,p=GameState.player;
      const realm=['斗之气·一段','斗王·六星','斗尊·巅峰九转','半圣·高阶','斗帝'][index];
      ui.go('destiny',true);ui.difficulty('unlimited');
      ui.go('foundation',true);
      const select=(id,value)=>{
        const field=document.getElementById(id);
        field.value=value;field.dispatchEvent(new Event('change'));
      };
      select('creation-realm-major',realm.split('·')[0]);
      if(realm!=='斗帝')select('creation-realm-minor',realm);
      else if(document.getElementById('creation-realm-minor'))throw Error('invented emperor subdivisions');
      if(p.initialRealm!==realm)throw Error('realm lost '+realm);
      const expected=BattleRules.deriveStats(p).maxHp;
      ui.go('enter');
      const place=CreationRules.places.find(x=>x.id===['capital','holy-pill','wutan-market','ancient-city','zhongzhou'][index]);
      const search=document.querySelector('#creation-place-search');
      search.value=place.name.slice(0,2);search.dispatchEvent(new Event('input'));
      document.querySelector('[data-place="'+place.id+'"]').click();
      if(!document.querySelector('#creation-pin-'+place.id+'.selected'))throw Error('pin not located');
      document.getElementById('creation-confirm-place').click();
      if(!document.querySelector('.creation-review').textContent.includes(realm))throw Error('preview realm');
      await confirmCreation();
      if(GameState.player.worldMode!=='free'||WorldState.specificSpot!==place.spot||
        !getActiveChat().messages.at(-1).content.includes(place.opening)||!getActiveChat().messages.at(-1).content.includes(realm))
        throw Error('mismatched birth location or realm');
      return [place.id,realm,expected];
    },index);
    await reload();
    assert.deepEqual(await run(async()=>{
      await FeatureRuntime.ensureConversation();WorldMapBridge.ensure();
      const p=GameState.player;
      return [p.startLocation,p.exploration.locationId,p.worldMode,'pendingLocation' in p,p.realm,BattleRules.deriveStats(p).maxHp];
    }),[destination[0],destination[0],'free',false,...destination.slice(1)]);
    assert.deepEqual(await a.run('[GameState.player.age,getActiveChat().messages[0].content.includes("年龄："+GameState.player.age+"岁"),GameState.player.genderLabel]'),[age,true,'云游者']);
  }
  console.log('Passed: numeric inputs, custom title and exact age round trips');
  await run(enter,'custom','26','自定旅人');
  const signed=await run(async()=>{
    const ui=CreationUI,p=GameState.player;
    const check=(ok,label)=>{if(!ok)throw Error(label);};
    ui.go('destiny',true);ui.difficulty('normal');
    ui.go('bloodline',true);ui.pick('race','human');
    function write(key,rank,effect){
      const config=CreationRules.customTypes[key];
      ui.go(config.chapter,true);
      const editor=document.querySelector('#custom-'+key);
      editor.open=true;
      const form=editor.querySelector('form');
      const set=(name,value)=>{
        const field=form.elements.namedItem(name);field.value=value;
        field.dispatchEvent(new Event('input',{bubbles:true}));
      };
      set('name','青竹'+config.title);set('desc','竹林小院传下的'+config.title);
      set('rank',String(rank));set('effect',effect);
      const quote=CreationRules.customValue(key,{rank,effect});
      check(form.querySelector('output').textContent.includes(quote.cost+' 点'),'missing quote '+key);
      form.querySelector('[type=submit]').click();
    }
    ui.go('foundation',true);ui.preset('balanced');
    ui.setRealm('斗师',true);check(p.pointsSpent===78,'realm purchase');
    ui.setRealm('斗帝',true);check(p.pointsSpent===78&&p.initialRealm==='斗师·一星','realm budget bypass');
    ui.setRealm('斗之气·三段');check(p.pointsSpent===30,'realm refund');
    write('family',1,'gold');check(p.pointsSpent===32,'family debit');
    write('family',3,'gold');check(p.pointsSpent===36,'family delta');
    document.querySelector('#custom-family [onclick*="clearCustom"]').click();
    check(p.pointsSpent===30&&!p.customChoices.family,'clear');
    write('family',1,'herbs');ui.pick('familyId','fallen_house');check(p.pointsSpent===30,'preset refund');
    for(const [key,effect] of Object.entries({bloodline:'hp',family:'gold',origin:'gold',foundation:'hp',talent:'pa',body:'pd',fate:'dp',opportunity:'core',kit:'food'})){
      write(key,2,effect);check(p.customChoices[key]?.rank===2,'custom '+key);
    }
    check(p.pointsSpent===88&&p.performanceStats.hp===140&&p.performanceStats.dp===120,'wrong custom totals '+p.pointsSpent);
    write('opportunity',5,'core');
    check(p.customChoices.opportunity.rank===2&&p.pointsSpent===88,'over-budget edit accepted');
    ui.cancelCustom('opportunity');
    ui.go('family',true);
    check(document.querySelector('#custom-family [name=name]').value==='青竹家世','edit lost');
    ui.go('enter');
    check(document.querySelector('#creation-content').scrollWidth<=document.querySelector('#creation-content').clientWidth+1,'custom overflow');
    check(document.querySelector('.creation-opening-preview').textContent.includes('青竹命格'),'custom preview');
    const signature=JSON.stringify(p.customChoices);
    await confirmCreation();
    check(GameState.phase==='game'&&Economy.gold===45,'custom funds');
    for(const entry of Object.values(p.customChoices))check(getActiveChat().messages[0].content.includes(entry.desc),'custom intro');
    return signature;
  });
  await reload();
  await run(async signature=>{
    const p=GameState.player;
    if(JSON.stringify(p.customChoices)!==signature||Economy.gold!==45||p.pointsSpent!==88||p.performanceStats.hp!==140||
        BattleRules.deriveStats(p).maxHp!==436||!p.inventory.some(i=>i.name==='二阶木系魔核'&&i.qty===2)||
        !p.inventory.some(i=>i.name==='干粮'&&i.qty===6))throw Error('invalid loaded custom life');
    await switchGameView('summary');
    if(!document.getElementById('creation-record')?.textContent.includes('青竹根骨'))throw Error('missing creation record');
  },signed);
  console.log('Passed: nine custom editors, adjustment, clear, refund, overrun prevention, real rewards and restored record');
  async function capture(name,selector){
    if(!process.env.CREATION_SCREENSHOTS)return;
    await run(async selector=>{
      document.querySelector(selector).scrollIntoView({block:'center',behavior:'instant'});
      await document.fonts.ready;
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    },selector);
    const result=await send('Page.captureScreenshot',{format:'png'},a.sessionId);
    require('node:fs').writeFileSync(require('node:path').join(process.env.CREATION_SCREENSHOTS,name+'.png'),Buffer.from(result.data,'base64'));
  }
  await send('Emulation.setDeviceMetricsOverride',{width:876,height:889,deviceScaleFactor:1,mobile:false},a.sessionId);
  await run(enter,'custom','21','山中行者');
  await run(async()=>{
    const ui=CreationUI;
    ui.go('bloodline');ui.pick('race','human');ui.go('foundation');
    for(const key of Object.keys(GameState.player.baseStats))ui.setStat(key,10);
    ui.go('fate');
    if(document.querySelectorAll('#creation-fate button').length!==24)throw Error('missing fates');
    const select=(id,value)=>{const e=document.getElementById(id);e.value=value;e.dispatchEvent(new Event('change'));};
    for(const fate of CreationRules.fateOptions){
      const button=document.querySelector('#creation-fate [data-choice='+fate.id+']');
      if(!button.textContent.includes(fate.grade)||!button.textContent.includes(fate.benefit)||!button.textContent.includes(fate.cost+' 点'))throw Error('wrong card '+fate.name);
    }
    select('fate-grade','玄阶');select('fate-tag','丹道');
    if(document.querySelectorAll('#creation-fate button').length!==2)throw Error('fate filters');
    document.querySelector('[data-choice=medicine_fire]').click();
    const editor=document.getElementById('custom-fate');editor.open=true;
    const form=editor.querySelector('form');
    form.elements.namedItem('name').value='江湖旧事';form.elements.namedItem('desc').value='江边传闻';
    form.elements.namedItem('effect').value='dp';form.elements.namedItem('rank').value='2';
    CreationUI.quoteCustom('fate',true);
    if(!form.querySelector('output').textContent.includes('退回 19 点'))throw Error('custom substitution quote');
    form.querySelector('[type=submit]').click();
    if(GameState.player.pointsSpent!==66||GameState.player.fateId!=='ordinary'||GameState.player.performanceStats.dp!==220)throw Error('custom substitution');
    document.querySelector('[data-choice=medicine_fire]').click();
    if(GameState.player.pointsSpent!==85||GameState.player.customChoices.fate)throw Error('preset substitution');
    if(!document.querySelector('[data-choice=clarity]').textContent.includes('退回 3 点'))throw Error('incorrect net cost');
    select('fate-grade','天阶');select('fate-tag','');
    document.querySelector('[data-choice=tomb_echo]').click();
    if(GameState.player.fateId!=='medicine_fire')throw Error('overspent');
    document.getElementById('fate-affordable').click();
    if(document.querySelectorAll('#creation-fate button').length!==1)throw Error('affordable');
    document.getElementById('fate-affordable').click();
    select('fate-grade','玄阶');
    document.querySelector('.creation-file').open=false;
  });
  await capture('creation-fates','#creation-fate');
  await run(async()=>{
    const $=s=>document.querySelector(s);
    CreationUI.go('opportunity');$('[data-choice=formula_fragment]').click();CreationUI.go('enter');
    CreationUI.previewPlace('qingshan');CreationUI.confirmPlace();
    await $('.birth-atlas').decode();
  });
  await capture('creation-atlas','.birth-map');
  await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true},a.sessionId);
  await run(()=>{
    const $=s=>document.querySelector(s),p=GameState.player;
    $('.kit-options summary').click();
    if(document.querySelectorAll('#creation-kits button').length!==12)throw Error('kit count');
    $('#creation-kits [data-choice=apprentice]').click();
    $('.kit-options summary').click();
    for(const key of ['rope','pestle']){
      const tool=$('#kit-tool');tool.value=key;tool.dispatchEvent(new Event('change'));
      if(p.kitTool!==key)throw Error('tool');
    }
    for(const label of ['加购低阶药材','加购低阶药材','减少低阶药材'])$('[aria-label="'+label+'"]').click();
    if(!$('.kit-items').textContent.includes('低阶药材 ×6')||p.pointsSpent!==92||p.inventory.length)throw Error('packing quote');
    $('#add-contact').click();
    const form=$('#contact-editor');
    confirmCreation();
    if(GameState.phase!=='creation'||confirmCreation.pending)throw Error('unsaved contact discarded');
    for(const [key,val] of Object.entries({name:'阿岑',role:'药铺伙计',relation:'旧识',attitude:'心有芥蒂',history:'结伴上山采药',unfinished:'还欠他一次护送'})){
      const input=form.elements.namedItem(key);input.value=val;input.dispatchEvent(new Event('input',{bubbles:true}));
    }
    CreationUI.previewPlace('shimo');CreationUI.previewPlace('qingshan');
    $('#contact-editor [type=submit]').click();
    if(p.startContacts.length!==1||p.startContacts[0].name!=='阿岑')throw Error('lost in-progress contact');
    const id=p.startContacts[0].id;
    CreationUI.editContact(0);$('#contact-editor [name=name]').value='取消改动';CreationUI.cancelContact();
    if(p.startContacts[0].name!=='阿岑')throw Error('cancel edit');
    $('#contact-book summary').click();
    const search=$('#contact-book input');search.value='天毒女';search.dispatchEvent(new Event('input'));
    $('#contact-book-results button').click();
    const field=(key,value)=>{$('#contact-editor [name='+key+']').value=value;};
    field('role','医者');field('status','已相识');field('history','路上有过一面之缘');
    field('locationId','shimo');$('#contact-editor [type=submit]').click();
    if(!$('#contact-editor output').textContent.includes('时间与地点'))throw Error('missing canon check');
    field('mode','free');field('status','失联');$('#contact-editor [type=submit]').click();
    $('#contact-book-results button').click();field('attitude','谨慎');$('#contact-editor [type=submit]').click();
    if(p.startContacts.length!==2||p.startContacts[1].attitude!=='谨慎')throw Error('duplicate lore person');
    $('#contact-book summary').click();
    CreationUI.removeContact(1);CreationUI.undoContacts();
    $('#creation-relationships [data-choice=solo]').click();
    if(p.startContacts.length)throw Error('solo reset');CreationUI.undoContacts();
    if(p.startContacts.length!==2||p.startContacts[0].id!==id||p.relationships.length)throw Error('undo');
    if($('#creation-content').scrollWidth>$('#creation-content').clientWidth+1)throw Error('contact overflow');
    for(const fact of ['阿岑','低阶药材×6','药火相引','一次护送','护送单','失联','异地','本档设定'])
      if(!$('.creation-opening-preview').textContent.includes(fact))throw Error('review missing '+fact);
  });
  await capture('creation-packing','.packing');
  await capture('creation-contacts','#creation-relation-detail');
  const signature=await run(async()=>{
    await confirmCreation();
    const p=GameState.player;
    if(p.pointsSpent!==92||p.performanceStats.dp!==220||Economy.gold!==15||p.relationships.length!==2||p.startContacts)throw Error('entry mismatch');
    for(const m of getActiveChat().messages.filter(m=>['system','assistant'].includes(m.role))){
      for(const fact of ['阿岑','心有芥蒂','低阶药材×6','药火相引','一次护送','失联','异地','本档设定'])
        if(!m.content.includes(fact))throw Error(m.role+' missing '+fact);
      if(m.content.includes('人物关系：尚未建立'))throw Error('false solo claim');
    }
    await switchGameView('summary');
    if(!await SummaryUI.commit({type:'fate'}))throw Error('progress save');
    return JSON.stringify([p.relationships,p.inventory]);
  });
  await reload();
  await run(async signature=>{
    const p=GameState.player;
    if(JSON.stringify([p.relationships,p.inventory])!==signature||p.fateProgress!=='已查'||Economy.gold!==15||p.pointsSpent!==92||
      p.performanceStats.dp!==220||BattleRules.deriveStats(p).maxQi!==270)throw Error('restore mismatch');
    await switchGameView('personnel');
    const people=document.getElementById('game-view-personnel').innerText;
    if(!people.includes('阿岑')||!people.includes('失联')||!people.includes('一次护送'))throw Error('missing life history');
    await switchGameView('summary');
    if(!document.getElementById('creation-record').textContent.includes('已查'))throw Error('missing fate progress');
  },signature);
  console.log('Passed: 24 fates, 12 kits, multiple contacts, 92-point preview, offline opening and restored records');
  await run(enter,'quick','17','模型重试旅人');
  await run(async()=>{
    CreationUI.editContact();
    const form=document.getElementById('contact-editor');
    for(const [key,value] of Object.entries({name:'阿岑',role:'药铺伙计',relation:'旧识',history:'曾共同上山采药',unfinished:'还有一次护送',status:'已相识'}))form.elements.namedItem(key).value=value;
    CreationUI.saveContact(form);
    const original=window.fetch;
    const count=await db.chats.count();
    const preset=TurnRuntime.openingPreset();
    GameState.settings.apis=[{id:'demo',url:'https://story.invalid/v1',model:'demo'}];
    GameState.settings.activeApi='demo';
    preset.settings.stream_openai=false;
    const calls=[];
    try{
      window.fetch=async(url,options)=>{
        if(!String(url).startsWith('https://story.invalid/'))throw Error('unexpected network request');
        calls.push(options.body);
        if(calls.length===1)throw Error('模拟开场失败');
        return Response.json({choices:[{message:{content:'青山镇还是清晨。'},finish_reason:'stop'}]});
      };
      await confirmCreation();
      const chat=getActiveChat(),life=GameState.player.lifeId;
      const button=document.querySelector('.msg-request-error button');
      if(!button||!calls.length||GameStore.isCreating()||!chat)throw Error('missing opening retry');
      for(const fact of ['青山镇','阿岑','曾共同上山采药','周掌柜','线索待确认','炼药入门知识','主角未成年','年龄：17岁']){
        if(!calls[0].includes(fact))throw Error('request missing '+fact);
      }
      if(calls[0].includes('人物关系：尚未建立'))throw Error('contradictory contacts');
      if(calls[0].includes('NSFW'))throw Error('minor request');
      await button.onclick();
      const saved=await db.chats.get(chat.id);
      if(calls.length!==2||getActiveChat().id!==chat.id||GameState.player.lifeId!==life||
         await db.chats.count()!==count+1||saved.messages.map(m=>m.role).join()!=='system,user,assistant')
        throw Error('retry did not reuse the saved session');
    }finally{window.fetch=original;}
  });
  console.log('Passed: simulated opening request, protected minor context and same-chat retry');
}
