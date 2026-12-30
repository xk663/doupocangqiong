'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const B=require('../assets/js/battle-core'), E=require('../assets/js/battle-engine');
const rehearsal=require('../assets/js/battle-practice'), V=require('../assets/battle/choreography');
const use=(b,i=0)=>({type:'skill',id:b.state.player.skills[i].id});
const actions=b=>b.state.events.filter(e=>e.type!=='meter');
const attack={type:'attack'};

test('practice reconstructs the third turn with the live rules, including the lethal exchange',()=>{
 const b=rehearsal(),s=b.state;
 assert.deepEqual([s.round,s.rngIndex,s.player.hp,s.player.qi,s.enemy.hp,s.charging],[3,6,355,165,575,true]);
 const original=JSON.stringify(b);
 const p=E.preview(s,'player',use(b));
 assert.deepEqual([p.damage,p.cost,Math.round(100*p.hit)],[425,75,82]);
 const broken=B.transition(b,use(b));
 assert.deepEqual(actions(broken).map(e=>[e.actor,e.damage,e.interrupted,e.cost]),[['player',425,true,75],['enemy',249,false,0]]);
 assert.deepEqual([broken.state.player.hp,broken.state.player.qi,broken.state.enemy.hp],[106,90,150]);
 const win=B.transition(broken,attack);
 assert.equal(win.state.trace.length,0);
 assert.deepEqual(actions(win).map(e=>[e.critical,e.damage,e.lostHp,e.death]),[[true,462,150,true]]);
 const loss=B.transition(b,attack);
 assert.equal(loss.state.result,'lose');
 assert.deepEqual(actions(loss).map(e=>e.damage),[308,557]);
 const guard=B.transition(b,{type:'guard'});
 assert.equal(guard.state.player.hp,77);
 assert.equal(actions(guard)[1].blocked,true);
 assert.equal(E.preview(s,'enemy',{type:'release'},true).damage,278);
 assert.equal(JSON.stringify(b),original);
 assert.deepEqual(rehearsal(),b);
});

test('evidence outside the title controls motion, element and shape independently',()=>{
 const resolve=(name,evidence,effect='none')=>V.resolve({type:'skill',skill:B.skill({name,evidence,grade:'地',effect})});
 for(const [proof,motion] of [['拳法','fist'],['推掌','palm'],['剑法','blade'],['重尺','heavy'],['身法','step'],['灵魂攻击','soul'],['异火融合','fusion']]){
  assert.equal(resolve('无名','你学会《无名》，施展'+proof).motion,motion);
 }
 for(const proof of ['', '你创出地阶《九霄雷龙拳》，可以攻击。']){
  const v=resolve('九霄雷龙拳',proof);
  assert.deepEqual([v.motion,v.element,v.shape],['pulse','neutral','wave']);
 }
 const d=resolve('九霄雷龙拳','你创出地阶高级《九霄雷龙拳》，这门拳法引雷，拳劲化作龙形。');
 assert.deepEqual([d.motion,d.element,d.shape,d.scale],['fist','thunder','dragon',1.2]);
 assert.equal(resolve('无名','', 'haste').motion,'step');
 assert.equal(resolve('无名','', 'burn').element,'fire');
 assert.equal(V.resolve({type:'guard'}).motion,'guard');
 assert.equal(V.resolve(actions(B.transition(rehearsal(),use(rehearsal())))[0]).special,'tide');
});

test('all practice moves use normal transitions, playback never consumes RNG or mutates the saved turn',()=>{
 const b=rehearsal(),moves=new Set();
 for(let i=0;i<b.state.player.skills.length;i++){
  const next=B.transition(b,use(b,i)),saved=JSON.stringify(next);
  const first=actions(next)[0];moves.add(V.resolve(first).motion);
  if(first.skill.effect==='haste')assert.equal(first.target,'player');
  for(const mode of ['static','simple','full'])for(const playback of [.5,1,2]){
   const plan=V.plan(next.state.events,{mode,playback});
   assert.equal(!plan.length,mode==='static');
   if(plan.length)assert.ok(plan.every(x=>x.ms>0));
  }
  assert.equal(JSON.stringify(next),saved);
  if(next.status==='active')assert.deepEqual(B.transition(JSON.parse(saved),attack),B.transition(next,attack));
  else assert.equal(B.report(JSON.parse(saved)),B.report(next));
 }
 for(const motion of ['pulse','step','palm','blade','fist'])assert.ok(moves.has(motion),motion);
});

test('miss spends qi but does not interrupt; burn ticks and kills after a guarded action',()=>{
 const b=rehearsal(),miss=B.transition(b,use(b),()=>.99),first=actions(miss)[0];
 assert.deepEqual([first.hit,first.interrupted,first.cost,first.lostHp,first.after.enemy.hp],[false,false,75,0,575]);
 assert.equal(actions(miss)[1].type,'release');
 b.state.player.hp=15;b.state.status.player.burn=1;
 const dead=B.transition(b,{type:'guard'});
 assert.deepEqual(actions(dead).map(e=>e.type),['guard','burn']);
 assert.equal(actions(dead)[1].death,true);
 assert.equal(actions(dead)[1].lostHp,15);
 assert.equal(dead.state.result,'lose');
});

test('opening, consecutive enemy turns, fresh saves without events and non-nested replay',()=>{
 const b=B.begin({status:'offered',id:'x',enemyName:'乙',realm:'斗者',enemyStats:{speed:100}}, {name:'甲',realm:'斗者',baseStats:{endurance:100}},()=>.5);
 assert.ok(actions(b).length>=2);
 assert.ok(actions(b).every(e=>e.actor==='enemy'));
 assert.equal(b.state.events.at(-1).actor,'player');
 const old=structuredClone(b);delete old.state.events;
 assert.deepEqual(B.transition(old,attack),B.transition(b,attack));
 assert.equal(V.plan(undefined,{mode:'full'}).length,0);
 assert.doesNotMatch(JSON.stringify(b.state.events),/"events"|"log"|"enemyIntent"/);
});

test('preferences migrate independently and unproven old names stay out of combat',()=>{
 assert.equal(B.settings().enabled,false);
 assert.equal(B.settings({animation:true}).style,'race');
 assert.equal(B.settings({animation:false}).mode,'static');
 assert.equal(B.settings().style,'duel');
 const prefs=B.settings({mode:'simple',style:'duel',enabled:true,autoReport:false,showIntent:false,playback:.5});
 assert.deepEqual(B.settings(prefs),prefs);
 const p={name:'甲',skills:[{name:'旧诀'}],battleSkills:[{name:'旧诀'}]};
 assert.equal(B.fighter(p).skills.length,0);
 assert.equal(B.apply(p,{},'','m',true).player.battleSkills.length,0);
 assert.equal(B.auditSkills(p,{}).find(x=>x.name==='旧诀').ready,false);
});

test('grade and effects in a title alone are never treated as evidence; later proof can complete a record',()=>{
 const name='天阶灼烧掌';
 const first='你已掌握《'+name+'》。';
 const p={name:'沈砚',skills:[{name}]};
 const out=B.apply(p,{skills:[{name,effect:'burn',evidence:first}]},first,'first',true);
 assert.equal(out.player.battleSkills[0].effect,'none');
 const chat={messages:[{id:'first',role:'assistant',content:first}]};
 const pending=B.auditSkills(p,chat)[0];
 assert.equal(pending.grade,null);assert.equal(pending.ready,false);
 chat.messages.push({id:'second',role:'assistant',content:'你掌握玄阶《天阶灼烧掌》，推掌伤害对手。'});
 const next=B.backfillSkills(p,chat);
 assert.equal(next.added,1);
 const [sk]=next.player.battleSkills;
 assert.deepEqual([sk.grade,sk.messageId,sk.effect],['玄','second','none']);
 assert.equal(V.resolve({type:'skill',skill:sk}).element,'neutral');
 assert.equal(B.settings({preferredSkill:sk.id}).preferredSkill,sk.id);
});

test('charge fallback, failed status roll, burn ticks and non-charging interrupt use actual outcomes',()=>{
 const b=rehearsal();
 b.state.charging=false;b.state.enemyIntent=attack;
 assert.equal(actions(B.transition(b,use(b),()=>.5))[0].interrupted,false);
 const fire=use(b,6);
 const rng=[.2,.2,.98];
 const failed=actions(B.transition(b,fire,()=>rng.shift()??.5));
 assert.equal(failed[0].applied,undefined);
 assert.equal(failed.some(e=>e.type==='burn'),false);
 const burning=actions(B.transition(b,fire,()=>.5));
 assert.equal(burning[0].applied,'burn');
 assert.equal(burning[2].type,'burn');
 assert.equal(burning[2].after.status.enemy.burn,1);
 assert.equal(burning[2].lostHp,30);
 b.state.enemy.qi=0;b.state.enemyIntent={type:'charge'};
 const fallback=actions(B.transition(b,{type:'pass'},()=>.5))[1];
 assert.deepEqual([fallback.type,fallback.cost],['attack',0]);
});

test('usable replay is optional, rate and detail only affect presentation',()=>{
 assert.equal(V.usable(undefined),false);
 assert.equal(V.usable([{type:'skill',actor:'player',target:'enemy'}]),false);
 const b=rehearsal(),events=B.transition(b,use(b)).state.events;
 assert.equal(V.usable(events),true);
 const time=(mode,playback)=>V.plan(events,{mode,playback}).reduce((ms,x)=>ms+x.ms,0);
 assert.equal(time('full',.5),time('full',2)*4);
 assert.ok(time('simple',1)<time('full',1));
 assert.equal(time('static',1),0);
 assert.deepEqual(events.filter(e=>e.type!=='meter').map(e=>V.resolve(e).motion),['palm','blade']);
});


test('initiative projection leaves a tie unresolved and never moves a meter',()=>{
 const b=rehearsal(),s=b.state;
 s.player.hp=s.player.maxHp;s.enemy.hp=s.enemy.maxHp;
 s.player.speed=s.enemy.speed;s.meter={player:0,enemy:0};
 const before=JSON.stringify(s);
 assert.equal(E.initiative(s).first,null);
 assert.equal(JSON.stringify(s),before);
 s.status.player.slow=1;
 assert.equal(E.initiative(s).first,'enemy');
});
