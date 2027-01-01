'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const battle=require('../assets/js/battle-core');
const engine=require('../assets/js/battle-engine');
const practice=require('../assets/js/battle-practice');
const library=require('../assets/js/skill-library');
const choreography=require('../assets/battle/choreography');
const example=practice.example(),base=battle.skill(example),form=example.form;
const action={type:'skill',id:example.id};
const chat={id:'chat',lifeId:'life',messages:[{role:'assistant',id:base.messageId,content:base.evidence}]};
const owner={lifeId:'life',name:'沈砚',realm:'斗师三星',battleSkills:[base]};
const edit=(player,operation,blueprint)=>library.edit(player,base,operation,blueprint,chat.id);
const active=()=>edit(edit(owner,'draft',form),'activate');
const actions=state=>state.events.filter(event=>event.actor==='player'&&event.type==='skill');

test('proof comes from the original sentence, not the title, speculation or model instructions',()=>{
 const name='玄阶三重灼烧掌';
 const skill=battle.skill({name,messageId:'proof',grade:'玄',evidence:`你已掌握玄阶《${name}》，可击碎岩石。`});
 const neutral=library.sketch(skill);
 assert.deepEqual(neutral.beats,[{weight:1,effects:[]}]);
 assert.equal(neutral.element,'neutral');
 assert.equal(neutral.motion,'pulse');
 for(const evidence of [`你已掌握《${name}》，击碎岩石。`,`你已掌握玄阶《${name}》，无法灼烧。`,
  `你已掌握玄阶《${name}》，获得护盾，造成伤害。`,`你已掌握玄阶《${name}》，攻击后使敌人加速。`]){
  assert.throws(()=>library.sketch({...skill,evidence}));
 }
 for(const invalid of [{schema:2},{motion:'blade'},{element:'fire'},{name:'伪造'},{script:'loop'},{power:9000},
  {beats:[]},{beats:[...form.beats,...form.beats]},{beats:[{weight:9,effects:['slow']},...form.beats.slice(1)]},
  {beats:[{weight:1,effects:['interrupt']},...form.beats.slice(1)]},{beats:[{weight:1,effects:['burn']},...form.beats.slice(1)]}]){
  assert.throws(()=>library.compile(base,{...form,...invalid}));
 }
 assert.throws(()=>library.accept(owner,'chat',[base],JSON.stringify([form,form]),3));
 assert.throws(()=>library.accept(owner,'chat',[base],' '.repeat(6001),1));
 assert.equal(owner.skillLibrary,undefined);
});

test('one attack roll, shared critical and guard, one qi charge and one cooldown',()=>{
 const start=practice(example),snapshot=structuredClone(start);
 const preview=engine.preview(start.state,'player',action);
 assert.deepEqual(preview.segments,[86,85,171]);
 assert.deepEqual(preview.effects,['slow','interrupt']);
 assert.equal(preview.cost,95);assert.equal(preview.cooldown,3);
 assert.equal(preview.damage,342);assert.equal(preview.critical,512);
 const {state}=battle.transition(start,action);
 const frames=actions(state);
 assert.deepEqual(frames.map(event=>event.lostHp),preview.segments);
 assert.deepEqual(frames.map(event=>event.cost),[95,0,0]);
 assert.deepEqual(frames.map(event=>event.after.status.enemy.slow),[2,2,2]);
 assert.deepEqual(frames.map(event=>event.interrupted),[false,false,true]);
 assert.ok(state.events.some(event=>event.type==='attack'&&event.lostHp===249));
 assert.equal(state.cooldowns.player[example.id],3);
 assert.throws(()=>battle.transition({...start,state},action),/不可使用/);
 assert.deepEqual(start,snapshot);
 start.state.player.qi=94;
 assert.throws(()=>battle.transition(start,action),/不可使用/);
 start.state.player.qi=95;start.state.guard.enemy=true;
 const rolls=[.3,.05];
 const crit=actions(battle.transition(start,action,()=>rolls.shift()??.99).state);
 assert.ok(crit.every(event=>event.hit&&event.critical&&event.blocked));
 assert.equal(crit.reduce((sum,event)=>sum+event.lostHp,0),engine.preview(start.state,'player',action).critical);
});

test('dodge costs qi, non-charging targets cannot be interrupted and lethal hits stop the form',()=>{
 const missed=battle.transition(practice(example),action,()=>.99).state;
 const dodge=actions(missed);
 assert.equal(dodge.length,1);assert.equal(dodge[0].hit,false);assert.equal(dodge[0].cost,95);
 assert.equal(dodge[0].after.status.enemy.slow,undefined);assert.equal(dodge[0].after.charging,true);
 assert.equal(missed.cooldowns.player[example.id],3);
 assert.ok(missed.events.some(event=>event.type==='release'));
 const idle=actions(battle.transition(practice(example,'idle'),action).state);
 assert.ok(idle.every(event=>!event.interrupted));
 const finish=battle.transition(practice(example,'finish'),action).state;
 assert.deepEqual(actions(finish).map(event=>event.lostHp),[86,14]);
 assert.equal(finish.result,'win');assert.equal(actions(finish).at(-1).death,true);
 assert.ok(actions(finish).every(event=>!event.interrupted));
});

test('pure haste skips the hit roll; burn ticks on the opponent action, not on cast',()=>{
 function create(name,proof){
  const skill=battle.skill({name,messageId:'source',grade:'玄',evidence:`你已掌握玄阶《${name}》，${proof}。`});
  return library.compile(skill,library.sketch(skill));
 }
 const haste=create('掠影步','身法侧移，自身加速');
 const start=practice(haste,'idle'),use={type:'skill',id:haste.id};
 assert.equal(engine.preview(start.state,'player',use).hit,null);
 const [frame]=actions(battle.transition(start,use,()=>.99).state);
 assert.equal(frame.hit,null);assert.equal(frame.lostHp,0);assert.equal(frame.after.status.player.haste,2);
 const burn=create('烬纹指','火焰命中使敌人灼烧并减速');
 const outcome=battle.transition(practice(burn,'idle'),{type:'skill',id:burn.id},()=>.5).state;
 assert.deepEqual(actions(outcome)[0].appliedEffects,['slow','burn']);
 assert.equal(outcome.events.find(event=>event.type==='burn').lostHp,30);
 assert.equal(outcome.status.enemy.burn,1);
});

test('replays are read-only; static mode and changing the rhythm never recalculate the results',()=>{
 const next=battle.transition(practice(example),action),before=structuredClone(next);
 for(const mode of ['simple','full','static']){
  const plan=choreography.plan(next.state.events,{mode,playback:2});
  if(mode==='static')assert.equal(plan.length,0);
  else assert.deepEqual(plan.filter(item=>item.event.beat).map(item=>item.visual.phase),[0,.5,1]);
 }
 assert.deepEqual(before,next);
 const alternate=library.compile(base,{...form,rhythm:'swift'});
 assert.deepEqual({...alternate,form},example);
 assert.equal(practice().state.player.skills.length,9);
});

test('versions, locking, repeated acquisition and fallback keep the actual learned record intact',()=>{
 let current=active();
 assert.equal(battle.fighter(current,chat).skills[0].form.rhythm,'rising');
 const frozen=battle.begin({id:'offer',status:'offered',enemyName:'刀客',realm:'斗者'},current,undefined,chat);
 current=edit(current,'lock');
 assert.throws(()=>edit(current,'draft',form),/解锁/);
 assert.throws(()=>edit(current,'rollback'),/解锁/);
 for(const evidence of [base.evidence,base.evidence.replace('玄阶','天阶')]){
  const again=battle.apply(current,{skills:[{...base,evidence}]},evidence,'new',true);
  assert.deepEqual(again.player.battleSkills,[base]);
 }
 current=edit(edit(edit(current,'lock'),'draft',{...form,rhythm:'swift'}),'activate');
 assert.equal(battle.fighter(current,chat).skills[0].form.rhythm,'swift');
 assert.deepEqual(frozen.state.player.skills[0].form,form);
 assert.equal(battle.validate(structuredClone(frozen)),true);
 frozen.state.player.skills[0].power=100;
 assert.throws(()=>battle.validate(frozen),/数值/);
 current=edit(current,'rollback');
 assert.deepEqual(battle.fighter(current,chat).skills[0].form,form);
 assert.equal(battle.fighter(edit(active(),'rollback'),chat).skills[0].form,undefined);
});

test('wrong life, ambiguous source, unknown revision or rewound message never equip a blueprint',()=>{
 const current=active();
 for(const changed of [{messages:[]},{messages:[...chat.messages,...chat.messages]},{lifeId:'other'},{id:'other'}]){
  assert.equal(battle.fighter(current,{...chat,...changed}).skills[0].form,undefined);
 }
 const fake=structuredClone(current);fake.skillLibrary.owner='other';
 assert.throws(()=>battle.validateLibrary(fake));
 assert.equal(battle.fighter(fake,chat).skills[0].form,undefined);
 const newer=structuredClone(current);newer.skillLibrary.version=2;
 assert.equal(battle.fighter(newer,chat).skills[0].form,undefined);
 assert.throws(()=>edit(newer,'draft',form));
 const duplicate=structuredClone(current);duplicate.skillLibrary.entries.push(duplicate.skillLibrary.entries[0]);
 assert.throws(()=>battle.validateLibrary(duplicate));
 const npc=structuredClone(current);npc.battleSkills[0].evidence=base.evidence.replace('你','敌人');
 npc.skillLibrary.entries[0].evidence=npc.battleSkills[0].evidence;
 assert.throws(()=>battle.validateLibrary(npc));
 const mixed={messages:[...chat.messages,{role:'assistant',id:'conflict',content:base.evidence.replace('玄阶','天阶')}]};
 assert.equal(battle.auditSkills({},mixed)[0].ready,false);
 assert.equal(battle.backfillSkills({},mixed).added,0);
});

test('a damaged optional block cannot consume the encounter or leak into the visible text',()=>{
 const encounter='<battle_updates>{"skills":[]}</battle_updates>';
 for(const body of ['<skill_blueprints>{','<skill_blueprints>bad</skill_blueprints>','<skill_blueprints>'+'x'.repeat(6001)+'</skill_blueprints>','<skill_blue','<ski']){
  const raw=base.evidence+encounter+body;
  assert.equal(battle.visible(raw),base.evidence);
  assert.equal(library.extract(raw).cleaned,base.evidence+encounter);
 }
 assert.equal(library.extract('正文<skill_blueprints>{'+encounter).cleaned,'正文'+encounter);
});
