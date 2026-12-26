const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const core = require('../assets/js/wutan-journey-core.js');

function fixture(gold = 20) {
  return {player:{name:'测试行旅者',realm:'斗之气一段',history:[],exploration:{locationId:'wutan-market',pose:{sceneId:'wutan'}}},
    economy:{gold},gameTime:{year:1,month:1,day:1,hour:8,minute:0,totalHours:0},worldState:{location:'乌坦城',specificSpot:'坊市'}};
}
function command(ctx, type, choice) {
  const s = core.state(ctx.player.wutanJourney);
  return {type,choice,revision:s.revision,id:s.active?.id,source:'player'};
}
function move(ctx,type,choice) { return core.transition(ctx,command(ctx,type,choice)); }
function success(ctx,preparation='patient',resolution='verify') {
  ctx = move(ctx,'accept'); ctx = move(ctx,'prepare',preparation); ctx = move(ctx,'resolve',resolution);
  return move(ctx,'claim');
}

test('a complete local investigation pays once, shares cultivation experience, and advances the calendar',()=>{
  const initial = fixture(), before = JSON.stringify(initial);
  let ctx = move(initial,'accept');
  assert.equal(ctx.gameTime.totalHours,1); assert.equal(ctx.player.wutanJourney.active.deadline,9);
  ctx = move(ctx,'prepare','patient'); ctx = move(ctx,'resolve','verify');
  assert.equal(ctx.economy.gold,20); assert.equal(ctx.player.wutanJourney.active.stage,'ready');
  const claim = command(ctx,'claim');
  ctx = core.transition(ctx,claim);
  assert.equal(ctx.economy.gold,30); assert.equal(ctx.player.cultivation.xp,6);
  assert.equal(ctx.player.wutanJourney.reputation,1); assert.equal(ctx.player.wutanJourney.round,2);
  assert.equal(ctx.gameTime.totalHours,7); assert.equal(ctx.gameTime.hour,15);
  assert.equal(ctx.player.history[0].source,'wutan-journey');
  assert.throws(()=>core.transition(ctx,claim),/已处理|已变化/);
  assert.equal(JSON.stringify(initial),before,'pure rules must not mutate the source');
});

test('failed unsupported accusations consume costs, reduce reputation, and require a paid-time retry',()=>{
  let ctx = success(fixture());
  ctx = move(ctx,'accept'); ctx = move(ctx,'prepare','quick');
  const gold = ctx.economy.gold, hours = ctx.gameTime.totalHours, firstId = ctx.player.wutanJourney.active.id;
  ctx = move(ctx,'resolve','press');
  assert.equal(ctx.player.wutanJourney.active.stage,'failed'); assert.equal(ctx.economy.gold,gold-2);
  assert.equal(ctx.player.wutanJourney.reputation,0); assert.equal(ctx.player.cultivation.xp,6);
  assert.equal(ctx.gameTime.totalHours,hours+1); assert.equal(ctx.player.wutanJourney.failed,1);
  assert.throws(()=>move(ctx,'claim'),/尚未成功/);
  ctx = move(ctx,'retry');
  assert.equal(ctx.gameTime.totalHours,hours+2); assert.notEqual(ctx.player.wutanJourney.active.id,firstId);
  assert.equal(ctx.player.wutanJourney.active.clues,0); assert.equal(ctx.economy.gold,gold-2);
  assert.throws(()=>move(ctx,'resolve','verify'),/先调查/);
});

test('previews expose the same outcomes as resolution, including time spent in other activities',()=>{
  let ctx = move(move(fixture(),'accept'),'prepare','patient');
  let view = core.view(ctx);
  assert.equal(view.resolutions.find(x=>x.id==='verify').success,true);
  assert.equal(view.resolutions.find(x=>x.id==='press').success,false);
  ctx.gameTime.totalHours += 8;
  view = core.view(ctx); assert.equal(view.remaining,0);
  assert.ok(view.resolutions.every(x=>!x.success));
  ctx = move(ctx,'resolve','verify');
  assert.equal(ctx.player.wutanJourney.active.stage,'failed');
  assert.equal(ctx.player.cultivation,undefined);
});

test('three handcrafted cases rotate and reputation unlocks a materially different preparation',()=>{
  let ctx = fixture(), names = [];
  names.push(core.view(ctx).event.id);
  ctx = success(ctx); names.push(core.view(ctx).event.id);
  assert.equal(core.view(ctx).preparation.find(x=>x.id==='trusted').locked,true);
  ctx = success(ctx); names.push(core.view(ctx).event.id);
  assert.equal(new Set(names).size,3); assert.equal(ctx.player.wutanJourney.reputation,2);
  assert.equal(core.view(ctx).preparation.find(x=>x.id==='trusted').locked,false);
  const coins = ctx.economy.gold, hours = ctx.gameTime.totalHours;
  ctx = success(ctx,'trusted','press');
  assert.equal(ctx.gameTime.totalHours,hours+3); assert.equal(ctx.economy.gold,coins-1+18);
  assert.equal(ctx.player.cultivation.xp,20); assert.equal(core.view(ctx).event.id,names[0]);
});

test('zero-money characters can investigate but cannot bypass charges or the reputation gate',()=>{
  let ctx = move(fixture(0),'accept');
  assert.throws(()=>move(ctx,'prepare','witness'),/金币不足/);
  assert.throws(()=>move(ctx,'prepare','trusted'),/声望达到2/);
  ctx = move(ctx,'prepare','quick');
  assert.throws(()=>move(ctx,'resolve','mediate'),/金币不足/);
  ctx = move(ctx,'resolve','press');
  assert.equal(ctx.economy.gold,0); assert.equal(ctx.player.wutanJourney.active.stage,'failed');
  ctx = move(ctx,'retry'); ctx = move(ctx,'prepare','patient'); ctx = move(ctx,'resolve','verify'); ctx = move(ctx,'claim');
  assert.equal(ctx.economy.gold,10); assert.equal(ctx.player.cultivation.xp,6);
  assert.ok(ctx.gameTime.totalHours>0);
});

test('every write requires being inside Wutan, including claims and retries',()=>{
  for (const exploration of [
    {locationId:'qingshan',pose:{sceneId:'qingshan'}},
    {locationId:'wutan',pose:{sceneId:'world'}}
  ]) {
    const ctx = fixture(); ctx.player.exploration = exploration;
    assert.equal(core.view(ctx).local,false); assert.throws(()=>move(ctx,'accept'),/进入乌坦城街区/);
  }
  let ctx = move(move(move(fixture(),'accept'),'prepare','patient'),'resolve','verify');
  ctx.player.exploration = {locationId:'shimo',pose:{sceneId:'shimo'}};
  assert.throws(()=>move(ctx,'claim'),/进入乌坦城街区/);
  const legacy = fixture(); delete legacy.player.exploration;
  assert.equal(core.view(legacy).local,true);
  legacy.worldState.location = '青山镇'; assert.equal(core.view(legacy).local,false);
});

test('model-originated, overprivileged, duplicate, and stale actions cannot mutate rewards',()=>{
  const ctx = fixture(), action = command(ctx,'accept');
  assert.throws(()=>core.transition(ctx,{...action,source:'model'}),/只能由玩家/);
  assert.throws(()=>core.transition(ctx,{...action,reward:999999}),/只能由玩家/);
  const next = core.transition(ctx,action);
  assert.throws(()=>core.transition(next,action),/已处理|已变化/);
  assert.throws(()=>core.transition(next,{...command(next,'prepare','patient'),id:'other'}),/委托已变化/);
  assert.throws(()=>core.transition(next,command(next,'claim')),/尚未成功/);
  assert.equal(ctx.player.wutanJourney,undefined);
});

test('cached reward display data is not trusted when claiming',()=>{
  let ctx = move(move(move(fixture(),'accept'),'prepare','patient'),'resolve','verify');
  ctx.player.wutanJourney.active.reward = {gold:999999,xp:999999,reputation:999999};
  ctx = move(ctx,'claim');
  assert.equal(ctx.economy.gold,30); assert.equal(ctx.player.cultivation.xp,6); assert.equal(ctx.player.wutanJourney.reputation,1);
});

test('game date rolls across a month and year together with totalHours',()=>{
  let ctx = fixture(); ctx.gameTime = {year:2,month:12,day:30,hour:23,minute:30,totalHours:100};
  ctx = move(ctx,'accept');
  assert.deepEqual(ctx.gameTime,{year:3,month:1,day:1,hour:0,minute:30,totalHours:101});
  ctx = move(move(move(ctx,'prepare','patient'),'resolve','verify'),'claim');
  assert.match(ctx.player.history[0].time,/06:30$/);
  const bad = fixture(); bad.gameTime.totalHours = -1;
  assert.throws(()=>move(bad,'accept'),/时间记录无效/);
});

test('cart repairs require a different time tradeoff and show concrete investigation evidence',()=>{
  let base = success(success(fixture()));
  base = move(base,'accept');
  assert.equal(core.view(base).event.id,'cart-dispute');
  const slow = core.view(base).preparation.find(x=>x.id==='patient');
  assert.equal(slow.hours,5); assert.deepEqual(slow.paths,['付费调解']);
  let patient = move(base,'prepare','patient');
  assert.match(patient.player.wutanJourney.active.evidence[0],/轴套.*细裂/);
  assert.equal(core.view(patient).resolutions.find(x=>x.id==='verify').success,false);
  const mediated = move(patient,'resolve','mediate');
  assert.equal(mediated.player.wutanJourney.active.stage,'ready'); assert.match(mediated.player.wutanJourney.active.result,/共同出钱/);
  assert.equal(mediated.player.wutanJourney.active.reward.gold,10);
  let paid = move(base,'prepare','witness');
  assert.equal(core.view(paid).resolutions.find(x=>x.id==='verify').success,true);
  paid = move(paid,'resolve','verify');
  assert.match(paid.player.wutanJourney.active.result,/车行承担旧损维修/);
  assert.notEqual(paid.player.wutanJourney.active.result,mediated.player.wutanJourney.active.result);
});

test('the inn witness offers only partial evidence while documentary investigation can clear the traveler',()=>{
  let base = move(success(fixture()),'accept');
  assert.equal(core.view(base).event.id,'missing-receipt');
  let witness = move(base,'prepare','witness');
  assert.equal(witness.player.wutanJourney.active.clues,1);
  assert.match(witness.player.wutanJourney.active.evidence[0],/没有亲眼/);
  assert.equal(core.view(witness).resolutions.find(x=>x.id==='verify').success,false);
  let documents = move(base,'prepare','patient');
  documents = move(documents,'resolve','verify');
  assert.equal(documents.player.wutanJourney.active.stage,'ready'); assert.match(documents.player.wutanJourney.active.result,/补开了收据/);
});

test('story context carries discovered evidence and distinguishes resolved cases from paid rewards',()=>{
  let ctx = move(move(fixture(),'accept'),'prepare','quick');
  assert.match(core.context(ctx.player),/双方都承认签条/);
  ctx = move(ctx,'resolve','mediate');
  const text = core.context(ctx.player);
  assert.match(text,/报酬尚未领取/); assert.match(text,/双方同意重新抽样/);
  assert.doesNotMatch(text,/药材与底账逐一吻合/); assert.match(text,/不得重复奖励/);
});

function uiHarness(mode) {
  const initial = fixture(), notices = [], snapshots = [];
  const c = {WutanJourneyCore:core,GameState:{phase:'game',player:initial.player,settings:{}},
    Economy:initial.economy,GameTime:initial.gameTime,WorldState:initial.worldState,tavernState:{tavernSettings:{}},
    TimeRewind:{snapshots},document:{getElementById:()=>null},showToast:text=>notices.push(text),
    GameTabs:{canWrite:()=>mode!=='reader'},WorldMapBridge:{isBusy:()=>mode==='moving'},SaveManager:{isBusy:()=>mode==='loading'},
    BattleBridge:{isBusy:()=>mode==='battle'},getActiveChat:()=>({messages:[],variables:{}}),
    takeSnapshot:()=>snapshots.push({before:true}),saveToLocalStorage:()=>mode!=='failure'};
  if(mode==='sending')c.tavernState.isSending=true;
  if(mode==='lore')c.tavernState.isEditingLore=true;
  require('./helpers/game-services.cjs')(c); vm.runInContext(fs.readFileSync(path.join(__dirname,'../assets/js/wutan-journey-ui.js'),'utf8'),c);
  return {c,notices};
}

test('UI rolls back player, gold, game clock, and rewind snapshot when persistence fails',()=>{
  const {c,notices} = uiHarness('failure'), before = {player:c.GameState.player,economy:c.Economy,time:c.GameTime};
  const ok = c.WutanJourneyUI.act(command({player:c.GameState.player},'accept'));
  assert.equal(ok,false); assert.equal(c.GameState.player,before.player); assert.equal(c.Economy,before.economy); assert.equal(c.GameTime,before.time);
  assert.equal(c.TimeRewind.snapshots.length,0); assert.equal(c.WutanJourneyUI.isBusy(),false); assert.match(notices.at(-1),/保存.*撤回/);
});

for(const mode of ['reader','moving','loading','battle','sending','lore'])test('UI refuses '+mode+' mutations before touching game state',()=>{
  const {c} = uiHarness(mode), before = c.GameState.player;
  assert.equal(c.WutanJourneyUI.act(command({player:before},'accept')),false);
  assert.equal(c.GameState.player,before); assert.equal(c.GameTime.totalHours,0); assert.equal(c.TimeRewind.snapshots.length,0);
});

test('UI commits a valid player choice and reports saved progress',()=>{
  const {c,notices} = uiHarness();
  assert.equal(c.WutanJourneyUI.act(command({player:c.GameState.player},'accept')),true);
  assert.equal(c.GameState.player.wutanJourney.active.stage,'accepted'); assert.equal(c.GameTime.totalHours,1);
  assert.match(notices.at(-1),/已接下/); assert.equal(c.WutanJourneyUI.isBusy(),false);
});
