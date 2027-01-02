// Use the isolated profile from game-tabs.browser.cjs. Optionally serve an actual
// old build from the same origin before reloading into the current game.
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const {createServer} = require('../tools/serve.cjs');

function upgradeServer(current, directory) {
  let active = createServer({root:path.resolve(directory),enableRelay:false});
  const server = http.createServer((req,res) => active.emit('request',req,res));
  return {server, useCurrent() { active=current; }};
}

async function seed(legacy) {
  const disabled={version:1,enabled:{world:false,residence:false,atlas:false,progression:false}};
  if(legacy) {
    if(typeof FeatureRuntime.toggle!=='function' || Object.values(GameState.settings.featureModules.enabled).some(Boolean))
      throw Error('expected a legacy release with all four switches off');
  } else if('featureModules' in GameState.settings || 'featureModules' in tavernState.tavernSettings) {
    throw Error('fresh profile generated retired preferences');
  }
  GameState.phase='game';
  Object.assign(GameState.player,{name:'旧档旅人',race:'human',realm:'斗之气·一段',
    relationships:[{name:'雅妃',role:'拍卖师',status:'已相识'}],
    cultivation:{mode:'rules',xp:0,progress:75},
    flameCase:{seen:[0,1,2],answer:2},
    breathPractice:[{turn:'old-turn',method:'数息收气',observation:'气息渐稳。'}]});
  Object.assign(WorldState,{location:'乌坦城',specificSpot:'坊市'});
  Economy.gold=20;
  GameState.settings.sceneDialogue={enabled:false};
  GameState.settings.battle={enabled:false};
  GameState.settings.beautyApi={enabled:false};
  showView('view-game');initGameWorld();await createNewTavernChat();
  getActiveChat().messages.push(createChatMessage('assistant','旧档中的乌坦城。'));
  if(!createSave() || !await confirmReturnToTitle())throw Error('legacy save failed');
  const slots=getSaves(),saved=slots[0],main=await db.tavernSettings.get('main');
  if(!legacy) {
    // Simulate both old stores on disk. Current progress writes intentionally discard those fields.
    const runtime=JSON.parse(localStorage.doupo_runtime);
    for(const row of [saved.settings,saved.tavern.settings,main,runtime.settings]){
      Object.assign(row,{featureModules:disabled,featureModulesUpdatedAt:Date.now()});
    }
    localStorage.doupo_runtime=JSON.stringify(runtime);
    localStorage.doupo_saves=JSON.stringify(slots);
    await db.tavernSettings.put(main);
  }
  for(const settings of [saved.settings,saved.tavern.settings,main,JSON.parse(localStorage.doupo_runtime).settings]){
    if(!settings?.featureModules || Object.values(settings.featureModules.enabled).some(Boolean))
      throw Error('expected disabled switches in the original backup, database and local progress');
  }
  // Compare the exact serialized manual slot after upgrade and after another reload.
  sessionStorage.setItem('original-slots',localStorage.doupo_saves);
  return getActiveChat().id;
}

async function verifyUpgrade(id) {
  await continueGame();
  const check=()=>{
    const snapshot=buildGameSnapshot();
    for(const settings of [GameState.settings,tavernState.tavernSettings,snapshot.settings,snapshot.tavern.settings]){
      if('featureModules' in settings || 'featureModulesUpdatedAt' in settings)throw Error('retired switch restored');
    }
    if(!['world','residence','atlas','progression'].every(key=>FeatureModules.isEnabled(key)))throw Error('missing built-in');
    for(const key of ['battle','sceneDialogue','beautyApi'])if(GameState.settings[key].enabled!==false)throw Error(key+' preference lost');
    if(getActiveChat()?.id!==id || getActiveChat().messages.at(-1)?.content!=='旧档中的乌坦城。')throw Error('history changed');
    if(GameState.player.breathPractice?.[0]?.turn!=='old-turn'||GameState.player.flameCase?.answer!==2)throw Error('lost progress');
    if(sessionStorage.getItem('original-slots')!==localStorage.doupo_saves)throw Error('manual save mutated');
    for(const key of ['worldmap','studio','flames','quests','summary']){
      const btn=document.querySelector('#game-sidebar [data-view="'+key+'"]');
      if(!btn?.getClientRects().length || btn.hidden || btn.getAttribute('aria-hidden')==='true')throw Error('missing '+key);
    }
  };
  check();
  const saved=getSaves()[0];
  const old=JSON.stringify(saved);
  const restored=await restoreGameSnapshot(JSON.parse(old));
  if(!restored.persisted || JSON.stringify(getSaves()[0])!==old)throw Error('import changed the original');
  check();
  if(document.querySelector('[data-feature-resource]'))throw Error('restoring a backup eagerly downloaded a panel');
  const main=await db.tavernSettings.get('main');
  if('featureModules' in main || 'featureModulesUpdatedAt' in main)throw Error('import kept old switches in IndexedDB');
  const go=async view=>{
    if(!await switchGameView(view))throw Error('unable to enter '+view);
    return document.querySelector('#game-view-'+view+'.active');
  };
  const summary=await go('summary');
  const verifySummary=()=>{
    if(!summary.querySelector('.sum-masthead')?.textContent.includes('斗之气·一段'))throw Error('realm missing');
    if(summary.querySelector('.cultivation-panel,.cultivation-actions,.cultivation-modes') ||
        /规则修炼|自由叙事|修炼两小时/.test(summary.innerText))throw Error('retired training controls visible');
  };
  verifySummary();
  const quests=await go('quests');
  if(quests.querySelector('#wutan-cultivation-link') || /规则修炼|使用历练/.test(quests.innerText))
    throw Error('retired training link on commission page');
  for(const [type,choice] of [['accept'],['prepare','patient'],['resolve','verify'],['claim']]){
    const selector='[data-wutan-action="'+type+'"]'+(choice?'[data-choice="'+choice+'"]':'');
    const btn=quests.querySelector(selector);
    if(!btn || btn.disabled)throw Error('commission '+type+' blocked: '+quests.querySelector('.wutan-notice')?.textContent);
    btn.click();
    if(type==='accept' && !quests.querySelector('[data-quest-source="wutan-journey"]')?.textContent.includes('办理乌坦委托'))
      throw Error('old task action survived');
  }
  const earned=CultivationCore.read(GameState.player).xp;
  if(earned!==6 || GameState.player.wutanJourney.completed!==1)throw Error('commission reward failed');
  const afterClaim=JSON.stringify([GameState.player,Economy,GameTime]);
  await go('summary');
  verifySummary();
  const stats=CultivationCore.read(GameState.player);
  if(stats.xp!==6 || stats.progress!==75 || afterClaim!==JSON.stringify([GameState.player,Economy,GameTime]))
    throw Error('viewing summary modified this life');
  const before=JSON.stringify(GameState.player);
  const studio=await go('studio');
  if(!studio.textContent.includes('气息渐稳。'))throw Error('missing old practice');
  const atlas=await go('flames');
  if(atlas.querySelector('#fire-list [data-rank="19"]'))throw Error('old notebook revealed an undiscovered flame');
  if(!document.querySelector('#game-view-flames')?.textContent.includes('沙井青光'))throw Error('missing notebook');
  await go('beauties');
  if(!document.querySelector('.beauty-portrait img'))throw Error('missing ranking');
  const known=Array.from(document.querySelectorAll('.beauty-list .portrait-card'),card=>card.dataset.name);
  if(known.length!==1 || known[0]!=='雅妃')throw Error('known contacts changed on import');
  const map=await go('worldmap');
  if(!(await WorldMapUI.mount(map))?.renderer)throw Error('missing map renderer');
  if(before!==JSON.stringify(GameState.player))throw Error('viewing a panel changed player progress');
  check();
  if(!await confirmReturnToTitle())throw Error('could not persist upgraded save');
  return [earned,stats.xp,stats.progress,Economy.gold];
}

async function run({a,send,until,writer,upgrade}) {
  const reload=async()=>{
    const previous=await a.run('performance.timeOrigin');
    await send('Page.reload',{ignoreCache:true},a.sessionId);
    await until(()=>a.run('performance.timeOrigin!=='+previous+' && typeof tavernState!=="undefined" && !tavernState.isLoading && !!db'),'upgrade reload');
    await writer(a);
  };
  const id=await a.run('('+seed.toString()+')('+Boolean(upgrade)+')');
  upgrade?.useCurrent();
  await reload();
  const result=await a.run('('+verifyUpgrade.toString()+')('+JSON.stringify(id)+')');
  assert.deepEqual(result.slice(0,3),[6,6,75]);
  await reload();
  const after=await a.run('(async()=>{await continueGame(); const p=GameState.player,stats=CultivationCore.read(p);'+
    'return [getActiveChat().id,p.wutanJourney.completed,stats.xp,stats.progress,Economy.gold,stats.mode,'+
    'localStorage.doupo_saves===sessionStorage.getItem("original-slots"),"featureModules" in GameState.settings];})()');
  assert.deepEqual(after,[id,1,6,75,result[3],'rules',true,false]);
  console.log('Passed:',upgrade?'legacy release upgrade':'disabled preferences fixture',
    'and full import, all panels, unchanged manual slot, one commission, XP 6, unchanged old progress without training controls, reload');
}

module.exports={upgradeServer,run};
