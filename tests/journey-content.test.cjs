const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'), vm=require('node:vm');
const core=require('../assets/js/tavern-core.js');
const battle=require('../assets/js/battle-core.js');
const world=require('../assets/js/world-core.js');
const data=require('../assets/js/world-data.js');

function notebook(){
  const state={GameState:{player:{realm:'斗之气',inventory:[]}},TavernCore:core,
    WorldMapBridge:{isBusy:()=>false},SaveManager:{isBusy:()=>false},tavernState:{},
    saveToLocalStorage:()=>true,FlameUI:{render(){}},showToast(){},ResidenceUI:{draft:s=>s}};
  require('./helpers/game-services.cjs')(state);
  state.PracticeCore=require('../assets/js/practice-core.js');
  vm.runInContext(fs.readFileSync('assets/js/journey-notes.js','utf8'),state);
  return state;
}
test('investigation requires all exhibits, allows revising a mistaken inference and rolls back failed saves',()=>{
  const s=notebook(),n=s.JourneyNotes;
  n.clue(0);n.conclude(2);assert.equal(s.GameState.player.flameCase.answer,undefined);
  n.clue(1);n.clue(2);n.conclude(0);
  assert.match(n.cluePanel(),/再对一下风向/);
  s.saveToLocalStorage=()=>false;n.conclude(2);assert.equal(s.GameState.player.flameCase.answer,0);
  s.saveToLocalStorage=()=>true;n.conclude(2);assert.match(n.cluePanel(),/带入正文/);
  assert.equal(s.GameState.player.flameChronicle,undefined);
});
test('practice follows committed visible prose, carries observations into follow-up and deduplicates replay',()=>{
  const s=notebook(),n=s.JourneyNotes,p=s.GameState.player;
  assert.equal(n.practice('verify'),undefined);
  const user={id:'turn',content:n.practice('breath')};
  const result='<think>突破成帝。</think><content>肩头一紧，气息在换息时散去。</content>';
  n.recordPractice(p,user,result);n.recordPractice(p,user,result);
  assert.equal(p.breathPractice.length,1);assert.doesNotMatch(n.practice('verify'),/成帝/);
  assert.match(n.practice('verify'),/上次正文观察：肩头一紧/);
  assert.equal(p.realm,'斗之气');
});
test('six contacts distinguish their own unfinished and delivered commissions',()=>{
  for(const npc of data.npcs){
    assert.equal(world.revisit({quests:[]},npc),'');
    const q={id:'map-'+npc.id,status:'active'};
    const active=world.revisit({quests:[q]},npc);q.status='completed';
    const completed=world.revisit({quests:[q]},npc);
    assert.ok(active&&completed&&active!==completed);
    assert.equal(world.revisit({quests:[q]},data.npcs.find(n=>n.id!==npc.id)), '');
  }
});
test('escort aftermath preserves distinct victory, defeat and surrender intentions',()=>{
  const b={kind:'human',evidence:'药车护送途中遭遇拦路者。',state:{result:'win'}};
  assert.match(battle.aftermath(b)[0],/清点货单/);
  b.state.result='lose';assert.match(battle.aftermath(b)[0],/求援/);
  b.state.result='surrender';assert.match(battle.aftermath(b)[0],/条件/);
  b.kind='beast';assert.match(battle.aftermath(b)[0],/伏低/);
});
