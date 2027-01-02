const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const Wutan = require('../assets/js/wutan-journey-core.js');
const Summary = require('../assets/js/summary-core.js');
const Story = require('../assets/js/story-quests.js');
const Tavern = require('../assets/js/tavern-core.js');

function fixture() {
  return {player:{name:'任务行旅者',realm:'斗之气一段',inventory:[],history:[],
    exploration:{locationId:'wutan-market',pose:{sceneId:'wutan'}},storyQuests:{active:[],completed:[],failed:[]}},
    economy:{gold:20},gameTime:{year:1,month:1,day:1,hour:8,minute:0,totalHours:0},worldState:{location:'乌坦城'}};
}
function command(ctx,type,choice) {
  const s=Wutan.state(ctx.player.wutanJourney);
  return {type,choice,revision:s.revision,id:s.active?.id,source:'player'};
}
function move(ctx,type,choice) { return Wutan.transition(ctx,command(ctx,type,choice)); }
function complete(ctx) {
  ctx=move(ctx,'accept');ctx=move(ctx,'prepare',Wutan.state(ctx.player.wutanJourney).reputation>=2?'trusted':'patient');
  ctx=move(ctx,'resolve','verify');return move(ctx,'claim');
}

test('task projections retain pending payment as active and never copy rule records into story quests',()=>{
  let ctx=fixture(); const stories=JSON.stringify(ctx.player.storyQuests);
  ctx=move(ctx,'accept');let list=Wutan.tasks(ctx.player);
  assert.equal(list.counts.active,1);assert.equal(list.active[0].source,'wutan-journey');
  ctx=move(move(ctx,'prepare','patient'),'resolve','verify');list=Wutan.tasks(ctx.player);
  assert.equal(list.counts.active,1);assert.match(list.active[0].progress,/报酬尚未领取/);assert.equal(list.completed.length,0);
  ctx=move(ctx,'claim');list=Wutan.tasks(ctx.player);
  assert.equal(list.active.length,0);assert.equal(list.completed.length,1);assert.equal(list.counts.completed,1);
  assert.match(list.completed[0].evidence,/金币 \+10/);
  assert.equal(JSON.stringify(ctx.player.storyQuests),stories);
  const before=JSON.stringify(ctx.player);list.completed[0].name='改名';assert.equal(JSON.stringify(ctx.player),before);
});

test('failed attempts appear once, and retry creates a separate active record without erasing the failure',()=>{
  let ctx=move(move(move(fixture(),'accept'),'prepare','quick'),'resolve','press');
  let list=Wutan.tasks(ctx.player);assert.equal(list.failed.length,1);assert.equal(list.active.length,0);assert.equal(list.counts.failed,1);
  const failedId=list.failed[0].id;ctx=move(ctx,'retry');list=Wutan.tasks(ctx.player);
  assert.equal(list.failed.length,1);assert.equal(list.active.length,1);assert.notEqual(list.active[0].id,failedId);
});

test('task totals remain cumulative when only the last 30 settlement details are retained',()=>{
  let ctx=fixture();for(let i=0;i<32;i++)ctx=complete(ctx);
  const list=Wutan.tasks(ctx.player);assert.equal(list.counts.completed,32);assert.equal(list.completed.length,30);
});

test('the page keeps a cumulative outcome even after its last detail leaves the shared history',()=>{
  let ctx=move(move(move(fixture(),'accept'),'prepare','quick'),'resolve','press');
  ctx=move(ctx,'close');
  for(let i=0;i<30;i++){
    ctx=move(ctx,'accept');
    ctx=move(ctx,'prepare',ctx.player.wutanJourney.round===3?'witness':'patient');
    ctx=move(move(ctx,'resolve',ctx.player.wutanJourney.round>3?'mediate':'verify'),'claim');
  }
  const list=Wutan.tasks(ctx.player);
  assert.deepEqual(list.counts,{active:0,completed:30,failed:1});
  assert.equal(list.failed.length,0);
  const h=harness(ctx);
  h.c.DoupoPanels.quests();
  const html=h.nodes['game-view-quests'].innerHTML;
  assert.match(html,/已失败<span>1<\/span>/);
  assert.match(html,/已完成<span>30<\/span>/);
  assert.doesNotMatch(html,/最近 0 条|本次办理失败/);
  assert.equal((html.match(/data-quest-source="wutan-journey"/g)||[]).length,30);
});

function harness(initial=fixture()) {
  const nodes={'game-view-quests':{innerHTML:''},'summary-body':{innerHTML:''},'tavern-input':{value:'已有草稿，请保留'}},navigations=[];
  const c={WutanJourneyCore:Wutan,SummaryCore:Summary,StoryQuests:Story,TavernCore:Tavern,escapeHtml:Tavern.escapeHtml,
    GameState:{phase:'game',player:initial.player,settings:{}},Economy:initial.economy,GameTime:initial.gameTime,WorldState:initial.worldState,
    QuestSystem:{quests:[],completed:[],failed:[]},tavernState:{tavernSettings:{}},showToast(){},saveToLocalStorage:()=>true,
    document:{addEventListener(){},getElementById:id=>nodes[id]||null,querySelector:()=>null},
    switchGameView:view=>navigations.push(view)};
  require('./helpers/game-services.cjs')(c);
  for(const name of ['journal-panels','summary-ui','wutan-journey-ui'])vm.runInContext(fs.readFileSync('assets/js/'+name+'.js','utf8'),c);
  let builds=0;c.buildQuestsView=()=>{builds++;c.DoupoPanels.quests();};
  function act(type,choice){return c.WutanJourneyUI.act(command({player:c.GameState.player},type,choice));}
  return {c,nodes,navigations,act,get builds(){return builds;}};
}

test('the actual task page refreshes its count, progress, and settled rows after each Wutan action',()=>{
  const h=harness();assert.equal(h.act('accept'),true);
  let html=h.nodes['game-view-quests'].innerHTML;
  assert.match(html,/<strong>1<\/strong><span>进行中/);assert.match(html,/进行中<span>1<\/span>/);
  assert.match(html,/data-quest-source="wutan-journey"/);assert.match(html,/已登记，尚未调查/);assert.doesNotMatch(html,/继续故事 ↗/);
  h.act('prepare','patient');h.act('resolve','verify');
  assert.match(h.nodes['game-view-quests'].innerHTML,/报酬尚未领取/);
  h.act('claim');
  for(let i=0;i<2;i++){h.act('accept');h.act('prepare',i===0?'patient':'trusted');h.act('resolve','verify');h.act('claim');}
  html=h.nodes['game-view-quests'].innerHTML;
  assert.match(html,/进行中<span>0<\/span>/);assert.match(html,/已完成<span>3<\/span>/);assert.equal(h.builds,12);
  assert.equal((html.match(/data-quest-source="wutan-journey"/g)||[]).length,3);
  assert.equal(h.c.GameState.player.storyQuests.completed.length,0);
});

test('task aggregation adds rule, map, and narrative counts without changing their original ledgers',()=>{
  const h=harness(move(fixture(),'accept'));
  h.c.QuestSystem.quests=[{id:'map-one',name:'地图委托'}];
  h.c.GameState.player.storyQuests.active=[{id:'story-one',name:'正文委托',grade:'黄'}];
  const before=JSON.stringify([h.c.QuestSystem,h.c.GameState.player.storyQuests]);h.c.DoupoPanels.quests();
  const html=h.nodes['game-view-quests'].innerHTML;
  assert.match(html,/进行中<span>3<\/span>/);assert.match(html,/乌坦行旅/);assert.match(html,/地图委托/);assert.match(html,/正文委托/);
  assert.equal(JSON.stringify([h.c.QuestSystem,h.c.GameState.player.storyQuests]),before);
});

test('summary goals and suggested next step open tasks instead of writing a settlement draft',()=>{
  let ctx=move(fixture(),'accept');
  const model=Summary.model(ctx);
  assert.equal(model.goals[0].source,'wutan-journey');assert.match(model.goals[0].progress,/已登记/);
  assert.equal(model.suggestions[0].kind,'rule-task');assert.equal(model.suggestions[0].targetView,'quests');
  const h=harness(ctx);h.c.SummaryUI.render(h.nodes['summary-body']);
  const html=h.nodes['summary-body'].innerHTML;
  assert.match(html,/药箱错签/);assert.match(html,/前往任务页办理/);assert.doesNotMatch(html,/暂无进行中的委托/);
  h.c.SummaryUI.draft(0);assert.deepEqual(h.navigations,['quests']);assert.equal(h.nodes['tavern-input'].value,'已有草稿，请保留');
  ctx=move(move(move(ctx,'prepare','patient'),'resolve','verify'),'claim');
  assert.equal(Summary.model(ctx).goals.length,0);
});

test('failed persistence never refreshes the list with a task that was not saved',()=>{
  const h=harness();h.c.saveToLocalStorage=()=>false;
  assert.equal(h.act('accept'),false);assert.equal(h.builds,0);assert.equal(Wutan.tasks(h.c.GameState.player).active.length,0);
});
