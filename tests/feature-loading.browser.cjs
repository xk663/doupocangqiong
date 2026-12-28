const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

async function exercise(baseline) {
  const files = () => Array.from(document.querySelectorAll('[data-feature-resource]'), x=>x.dataset.featureResource);
  const initial = [typeof SummaryUI, typeof PersonnelUI, typeof BeautyArt];
  GameState.phase='game';
  GameState.player.name='合成旅人';
  showView('view-game');
  initGameWorld();
  await createNewTavernChat();
  const hiddenSummary = !!document.getElementById('summary-body');
  const visible = id => {
    const button=document.querySelector('#game-sidebar [data-view="'+id+'"]');
    return !!button && !button.hidden && !!button.getClientRects().length && button.getAttribute('aria-hidden')!=='true';
  };
  if (baseline && typeof FeatureRuntime.toggle==='function') {
    // Historical measurement only. These releases hid the navigation on first use.
    for (const id of ['world','residence','atlas','progression']) await FeatureRuntime.toggle(id,true);
  } else {
    for(const id of ['worldmap','studio','flames','summary','quests']){
      if(!visible(id))throw Error('missing built-in navigation on a fresh profile: '+id);
    }
    openSettings();
    const panel=document.getElementById('settings-panel');
    if(panel.querySelector('[onclick*="features"],[data-feature-toggle]')||panel.textContent.includes('扩展玩法'))
      throw Error('retired gameplay controls are still visible');
    closeSettings();
  }
  const start = files();
  const before = JSON.stringify(GameState.player);
  const preview = () => prepareTavernRequest(getActiveChat(),'观察周围',[],true);
  const t0 = performance.now();
  const prepared = await preview();
  const t1 = performance.now();
  const cold = files();
  const same = await preview();
  const t2 = performance.now();
  const warm = files();
  const prompt = prepared.result.systemMsg;
  if (before!==JSON.stringify(GameState.player) || prompt!==same.result.systemMsg) throw Error('preview changed state or prompt');
  for (const marker of ['【地图已确认事实】', ResidenceCore.protocol, FlameCore.protocol, CultivationCore.protocol]) {
    if (!prompt.includes(marker)) throw Error('missing context: '+marker.slice(0,12));
  }
  const ready = [FeatureModules.loaded('world'),FeatureModules.loaded('residence')];
  const uiBeforeViews = [typeof WorldMapUI,typeof ResidenceUI,typeof JourneyNotes,typeof PlaceInteractions,typeof WorldRegions];
  const network = performance.getEntriesByType('resource').map(r=>new URL(r.name).pathname);
  const coldNetwork = network.filter(p=>cold.includes(p.slice(1)));
  await Promise.all([FeatureRuntime.ensureView('worldmap'),FeatureRuntime.ensureView('studio')]);
  await switchGameView('worldmap');
  const host = document.getElementById('game-view-worldmap');
  const map = await WorldMapUI.mount(host);
  if (!map?.renderer || !host.querySelector('.world-canvas')) throw Error('map did not mount');
  WorldMapUI.suspend(host);
  if (host.querySelector('.world-canvas')) throw Error('map did not suspend');
  await switchGameView('worldmap');
  const reopened=await WorldMapUI.mount(host);
  if(!reopened?.renderer||reopened===map)throw Error('map did not remount');
  await switchGameView('studio');
  if (!document.querySelector('#game-view-studio')?.textContent.includes('数息收气')) throw Error('missing practice UI');
  await switchGameView('summary');
  if (!document.querySelector('.summary-dashboard')) throw Error('missing summary UI');
  await switchGameView('quests');
  if(!document.getElementById('wutan-journey-panel'))throw Error('missing commission board');
  await switchGameView('personnel');
  if (!document.querySelector('.people-grid')) throw Error('missing personnel UI');
  await switchGameView('beauties');
  if (!document.querySelector('.beauty-portrait img')) throw Error('missing portraits');
  const views = files();
  if (!(FeatureModules.loaded('world') && FeatureModules.loaded('residence'))) throw Error('views not ready');
  await FeatureRuntime.ensureConversation();
  if (files().length!==views.length) throw Error('duplicate loading after mount');
  return {initial,hiddenSummary,start,cold,warm,ready,views,uiBeforeViews,coldNetwork,
    previewMs:[Math.round(t1-t0),Math.round(t2-t1)]};
}

module.exports = async function ({a, root}) {
  const baseline = process.argv.includes('--baseline');
  const result = await a.run('('+exercise.toString()+')('+baseline+')');
  const {initial,hiddenSummary,start,cold,warm,ready,views} = result;
  const bytes = list => list.reduce((n,file)=>n+fs.statSync(path.join(root,file)).size,0);
  const manifest = path.join(root,'release-manifest.json');
  const bundle = fs.existsSync(manifest) ? JSON.parse(fs.readFileSync(manifest)).bundle
    : require('../tools/bundle.cjs').bundle(process.cwd());
  console.log('Load inventory',JSON.stringify({entryBytes:bytes([...bundle.scripts,...bundle.styles]),
    coldBytes:bytes(cold),coldRequests:cold.length,repeat:warm.length-cold.length,cold,hiddenSummary,
    previewMs:result.previewMs}));
  assert.deepEqual(start,[]);
  assert.deepEqual(warm,cold);
  assert.equal(new Set(views).size,views.length);
  assert.deepEqual(result.coldNetwork.sort(),cold.map(p=>'/'+p).sort());
  if (baseline) return;
  assert.deepEqual(initial,['undefined','undefined','undefined']);
  assert.deepEqual(result.uiBeforeViews,Array(5).fill('undefined'));
  assert.equal(hiddenSummary,false);
  assert.deepEqual(ready,[false,false]);
  assert.deepEqual(cold.slice().sort(),['practice-core','world-data','world-flight-frames','world-navigation',
    'world-core','world-bridge'].map(s=>'assets/js/'+s+'.js').sort());
  for (const name of ['world-regions','place-scenes','place-interactions','world-ui','residence-ui',
    'journey-notes','beauty-art','summary-ui','personnel-ui']) assert.ok(views.includes('assets/js/'+name+'.js'), name);
};
