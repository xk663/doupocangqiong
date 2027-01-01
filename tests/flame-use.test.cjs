'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const F=require('../assets/js/flame-core');
const U=require('../assets/js/flame-use');
const {HEAVENLY_FLAMES:catalog}=require('../assets/js/doupo-content');
const B=require('../assets/js/battle-core'), E=require('../assets/js/battle-engine');
const C=require('../assets/js/cultivation-core'), R=require('../assets/js/residence-core');
const S=require('../assets/js/summary-core');
const {applyTurnEffects}=require('../assets/js/turn-effects');
const node={id:'shimo',name:'石漠城'};
const world={location:'石漠城',specificSpot:'客栈'};
const hero=()=>({lifeId:'life',name:'林岚',realm:'斗师三星',baseStats:{speed:30,endurance:12,douqi:40},
  inventory:[],skills:[],relationships:[{name:'白老'}],exploration:{discovered:['shimo']},
  battleSkills:[{name:'青岚掌',grade:'玄',effect:'none',evidence:'林岚已掌握玄阶《青岚掌》，火属性掌法轰击对手。'}]});
const offer={status:'offered',id:'offer',enemyName:'刀客',realm:'斗师三星',enemyStats:{endurance:30}};
const name=n=>catalog.find(f=>f.rank===n).name;
function add(p,rank,evidence,extra={},turn='c|'+evidence){
  const result=F.apply(p.flameChronicle,[{rank,evidence,source:'confirmed',...extra}],
    {catalog,turn,body:evidence,playerName:p.name,nodes:[node],known:p.exploration.discovered});
  return {...p,flameChronicle:result.state};
}
const own=(p=hero(),rank=19,form='本体')=>add(p,rank,'林岚成功炼化了'+name(rank)+form+'。',{stage:'owned',holder:p.name});
const lose=(p,rank=19)=>add(p,rank,'林岚失去了'+name(rank)+'。',{stage:'lost'});
const available=(p,rank=19)=>U.inspect(p).fires[rank];
test('all ranks use actual proof and round-trip. Items, gifts and legacy stages stay separate',()=>{
  for(const {rank} of catalog){
    const p=own(hero(),rank);
    const f=available(JSON.parse(JSON.stringify(p)),rank);
    assert.ok(f.allowed.alchemy&&f.allowed.training&&f.allowed.battle&&f.owned,name(rank));
    assert.equal(f.stable,false);
    assert.equal(available(lose(p,rank),rank).available,false);
    assert.equal(available(p,rank).available,true);
    const old=hero();
    old.flameChronicle={records:{[rank]:{holder:old.name,stage:'owned'}}};
    assert.equal(available(old,rank).available,false);
    assert.equal(available(own(hero(),rank,''),rank).available,false);
    assert.equal(available(own(hero(),rank,'子火'),rank).owned,false);
  }
  const p={...hero(),skills:[{type:'火',name:name(19)}],inventory:[{name:'青莲地心火子火',status:'封存',qty:1},
    {name:'血莲丹',qty:0},{name:'空莲台',qty:1},{name:'纳灵',qty:2}]};
  const model=U.inspect(p);
  assert.equal(model.fires[19].available,false);
  assert.deepEqual(model.items.map(i=>i.type),['封存 · 子火','护持材料','伴生物','护持材料']);
  assert.equal(model.items[1].qty,0);
  assert.deepEqual(B.fighter(p).skills[0].fireKeys,[]);
  assert.deepEqual(U.inspect(hero()).entries,[]);
});
test('explicit restrictions supersede possession, purpose and current turn constrain a loan',()=>{
  const sealed=add(own(),19,'林岚封存了青莲地心火本体。',{kind:'control'});
  assert.ok(available(sealed).owned&&!available(sealed).available);
  const unsealed=add(sealed,19,'林岚解封了青莲地心火本体。',{kind:'control'});
  assert.equal(available(unsealed).available,true);
  assert.equal(available(add(unsealed,19,'林岚失去对青莲地心火的控制。',{kind:'control'})).available,false);
  for(const [purpose,key] of [['战斗','battle'],['修炼','training'],['炼药','alchemy'],['融合','fusion']]){
    const loan=add(hero(),19,'林岚获准在本场借用青莲地心火子火用于'+purpose+'。',{kind:'borrow'},'c|u');
    const chat={id:'c',lifeId:'life',messages:[{id:'u',role:'user'},{role:'assistant'}]};
    const f=U.inspect(loan,{chat}).fires[19];
    assert.equal(f.owned,false);
    assert.deepEqual(Object.keys(f.allowed).filter(k=>f.allowed[k]),[key],purpose);
    assert.equal(U.inspect(loan,{turn:'c|next'}).fires[19].available,false);
    assert.equal(U.inspect(loan,{chat:{...chat,lifeId:'another'}}).fires[19].available,false);
    assert.equal(U.inspect(loan,{chat,active:false}).fires[19].available,false);
  }
});
test('one battle snapshot and one cooldown for normal and attached techniques, playback and reload are read only',()=>{
  const p=own(), start=B.begin(offer,p), saved=JSON.stringify(start),s=start.state;
  const id=s.player.skills[0].id, action={type:'skill',id,fire:'19'};
  const base=E.preview(s,'player',{type:'skill',id}), preview=E.preview(s,'player',action);
  assert.equal(preview.damage,base.damage);
  assert.equal(preview.cooldown,base.cooldown+1);
  assert.equal(preview.cost,base.cost+20);
  assert.equal(JSON.stringify(start),saved);
  const hit=B.transition(start,action,()=>.5), event=hit.state.events[0];
  assert.equal(event.damage,preview.damage);
  assert.equal(event.cost,preview.cost);
  assert.equal(event.applied,'burn');
  assert.equal(hit.state.player.qi,s.player.qi-preview.cost);
  assert.equal(hit.state.cooldowns.player[id],preview.cooldown);
  assert.equal(require('../assets/battle/choreography').resolve(event).element,'fire');
  assert.throws(()=>B.transition(hit,{type:'skill',id}),/不可使用/);
  assert.throws(()=>B.transition(start,{...action,fire:'11'}),/不可使用/);
  assert.deepEqual(B.transition(JSON.parse(saved),action),B.transition(start,action));
  assert.ok(B.validate(hit));
  const end=B.transition(hit,{type:'surrender'}), first=B.settle(p,end);
  assert.deepEqual(B.settle(first,end),first);
  assert.match(B.report(end),/青莲地心火.*消耗.*冷却/);
  assert.equal(first.flameActions.length,1);
  assert.equal(S.model({player:first}).flames.history.filter(e=>e.local).length,1);
  assert.throws(()=>B.transition(B.begin(offer,lose(p)),action),/不可使用/);
  assert.throws(()=>B.begin(offer,p,null,{lifeId:'other'}),/人生/);
  assert.equal(B.begin({...offer,id:'practice'},p).state.player.flames,undefined);
});
test('stable fusion and registered learning are independent. No substitute base move on loss',()=>{
  const pair='九幽金祖火与火山石焰';
  let p=own(own(hero(),7),17);
  const skill={name:'佛怒火莲',grade:'地',effect:'burn',evidence:'林岚已掌握地阶《佛怒火莲》，融合异火后造成灼烧。'};
  p.battleSkills=[skill];
  const fight=()=>B.begin(offer,p);
  const id=B.registered(p)[0].id;
  const cast={type:'skill',id,fire:'7-17'};
  for(const line of ['林岚研究'+pair+'能否融合。','林岚借用'+pair+'成功凝成佛怒火莲。']){
    p=add(p,7,line,{kind:'fusion'});
    assert.throws(()=>B.transition(fight(),cast),/不可使用/);
    assert.throws(()=>B.transition(fight(),{type:'skill',id}),/不可使用/);
  }
  p=add(p,7,'林岚成功将'+pair+'稳定融合。',{kind:'fusion'});
  assert.equal(B.fighter({...p,battleSkills:[]}).skills.length,0);
  const frozen=fight();
  assert.equal(B.transition(frozen,cast,()=>.5).state.flameUses.length,1);
  p=lose(p,17);
  assert.throws(()=>B.transition(fight(),cast),/不可使用/);
  assert.equal(S.model({player:p}).flames.history.filter(e=>e.label==='稳定融合').length,1);
  assert.equal(B.transition(frozen,cast,()=>.5).state.flameUses.length,1);
});
test('clues round-trip through a discovered location, contacts and a single source. No forged identities or fog changes',()=>{
  const clue='白老告诉林岚石漠城有青莲地心火的踪迹。';
  const p=add(hero(),19,clue,{stage:'heard',kind:'clue',source:'told',nodeId:'shimo',place:'石漠城'},'c|u');
  const m=U.inspect(p),copy=structuredClone(p);
  assert.equal(U.contacts(p,m)[0].role,'提供线索');
  assert.equal(U.contacts({...p,relationships:[...p.relationships,{name:'白老'}]},m).length,0);
  assert.equal(U.atNode(m,node,['shimo']).length,1);
  assert.equal(U.atNode(m,{...node,name:'南井'},['shimo']).length,0);
  assert.equal(U.atNode(m,node,[]).length,0);
  assert.deepEqual(copy,p);
  const rebut=add(p,19,'“'+clue.slice(0,-1)+'”已被推翻。',{source:'refuted'});
  assert.equal(U.contacts(rebut,U.inspect(rebut)).length,0);
  assert.equal(U.atNode(U.inspect(rebut),node,['shimo'])[0].refuted,true);
  const chat={id:'c',messages:[{role:'user',id:'u'},{role:'assistant',id:'source',content:clue}]};
  const view=S.model({player:own(p),chat});
  assert.equal(view.flames.history.find(r=>r.text===clue).source,'source');
  assert.ok(!U.inspect(p).fires[19].available);
  const rumored=add(hero(),19,clue,{source:'rumor',nodeId:'shimo'});
  assert.equal(U.atNode(U.inspect(rumored),node,['shimo']).length,0);
});
test('recipe, stock and control remain checks. Simulated success and failure are evidence only, once per reply',async()=>{
  const p=own();
  p.inventory=[{name:'药鼎',qty:1},{name:'回气丹丹方',qty:1,ingredients:[{name:'灵草',qty:2}]},{name:'灵草',qty:0}];
  const options={kind:'alchemy',fire:19,player:p,world,recipe:'回气丹丹方'};
  assert.match(R.plan(options),/青莲地心火.*\n.*\n.*火中附木.*灵草缺 2/);
  assert.throws(()=>R.plan({...options,player:lose(p)}),/失去/);
  Object.assign(p,{soulPerception:true,douqiAttributes:['fire'],woodAffinity:true,alchemyLevel:'二品'});
  p.inventory[2].qty=2;
  const before=structuredClone(p);
  assert.doesNotMatch(R.plan(options),/灵草缺/);
  assert.match(R.plan({...options,fire:0}),/普通火源/);
  assert.deepEqual(p,before);
  let player=p;
  for(const result of ['成功成丹','炼制失败']){
    const evidence='林岚用青莲地心火炼制回气丹，'+result+'。';
    const row={action:'record',kind:'alchemy',title:result,evidence};
    const input={before:{player,variables:{}},working:{id:'c',messages:[{id:result,role:'user'}]},current:{player,worldState:world},
      selection:{},check(){},full:evidence+'<residence_updates>'+JSON.stringify([row,row])+'</residence_updates>'};
    const deps={residence:R,flame:F,catalog,core:require('../assets/js/tavern-core'),id:()=>result,now:()=>1,
      message:(role,content)=>({role,content}),parseUpstore:cleaned=>({cleaned,operations:[]}),
      extractVariables:cleanedText=>({cleanedText,updates:{}}),mergeVariables:a=>a};
    const turn=await applyTurnEffects(input,deps);
    assert.deepEqual(turn.player,(await applyTurnEffects(input,deps)).player);
    player=turn.player;
    assert.deepEqual(player.inventory,before.inventory);
  }
  assert.equal(S.model({player}).flames.history.filter(e=>e.label.includes('炼药')).length,2);
});
test('rules training validates the current life, proof, injury, cooldown of receipts and preserves local authority',()=>{
  const p=own();
  Object.assign(p,{realm:'斗之气三段',cultivation:{mode:'rules',xp:9}});
  const ctx={player:p,economy:{gold:10},gameTime:{year:1,month:3,day:1,hour:8,minute:0,totalHours:0}};
  const action={type:'train',id:'r',expectedRevision:0,fire:{rank:19,goal:'control',life:p.lifeId}};
  const next=C.transition(ctx,action);
  assert.equal(next.player.cultivation.xp,6);
  assert.equal(next.player.cultivation.progress,25);
  assert.equal(next.economy.gold,8);
  assert.equal(next.player.realm,p.realm);
  assert.equal(next.player.flameActions.length,1);
  assert.equal(C.transition(next,action).changed,false);
  assert.throws(()=>C.transition({...ctx,player:lose(p)},action),/失去/);
  assert.throws(()=>C.transition({...ctx,player:{...p,lifeId:'other'}},action),/人生/);
  assert.throws(()=>C.transition({...ctx,player:{...p,condition:'重伤'}},action),/调养/);
  assert.throws(()=>C.transition(ctx,{...action,fire:{...action.fire,goal:'body'}}),/稳定/);
  const stable=add(p,19,'林岚已稳定掌控青莲地心火本体。',{kind:'control'});
  assert.equal(U.inspect(stable).fires[19].stable,true);
  assert.match(U.train(U.inspect(stable),19,'body'),/淬体/);
  assert.equal(C.protectPlayer(next.player,{realm:'斗帝'}).realm,p.realm);
});

test('a consumed or superseded permission cannot be restored by reopening an old chat',()=>{
  const p=add(hero(),19,'林岚获准在本场借用青莲地心火子火用于战斗。',{kind:'borrow'},'c|u');
  const chat={id:'c',messages:[{id:'u',role:'user'},{id:'r',role:'assistant'}]};
  const start=B.begin(offer,p,undefined,chat);
  const expired=F.apply(p.flameChronicle,[],{catalog,playerName:p.name,turn:'other|turn'}).state;
  assert.equal(U.inspect({...p,flameChronicle:expired},{chat}).fires[19].available,false);
  const cast=B.transition(start,{type:'skill',id:start.state.player.skills[0].id,fire:'19'},()=>.5);
  const next=B.settle(p,B.transition(cast,{type:'surrender'}));
  assert.equal(U.inspect(next,{chat}).fires[19].available,false);
  assert.ok(U.inspect(p,{chat}).fires[19].available);
});
test('a child flame needs separate stable control. Losing it does not lose an owned main flame',()=>{
  const sub=own(hero(),19,'子火');
  assert.equal(available(sub).available,false);
  const control=add(sub,19,'林岚已稳定掌控青莲地心火子火。',{kind:'control'});
  assert.ok(available(control).available&&!available(control).owned);
  const line='林岚失去了青莲地心火的子火。';
  assert.equal(available(add(control,19,line,{stage:'lost'})).available,false);
  assert.equal(available(add(own(),19,line,{stage:'lost'})).available,true);
});
test('a split flame needs explicit control of the same form, and expires independently',()=>{
  const sub=own(hero(),19,'分火');
  assert.equal(available(sub).form,'子火');
  assert.equal(available(sub).owned,false);
  assert.equal(available(sub).available,false);
  for (const form of ['','本体','幼生火种']) {
    const vague=add(sub,19,'林岚已稳定掌控青莲地心火'+form+'。',{kind:'control'});
    assert.equal(available(vague).available,false);
  }
  const stable=add(sub,19,'林岚已稳定掌控青莲地心火的分火。',{kind:'control'});
  assert.equal(available(stable).available,true);
  const loss='林岚失去了青莲地心火的分火。';
  assert.equal(available(add(stable,19,loss,{stage:'lost'})).available,false);
  assert.equal(available(add(own(),19,loss,{stage:'lost'})).available,true);
  const only=add(hero(),19,'林岚成功收服青莲地心火，但只得到了分火。',{stage:'owned',holder:'林岚'});
  assert.equal(available(only).owned,false);
});

test('combat respects the exact form specified by a registered technique',()=>{
  const sub=add(own(hero(),19,'子火'),19,'林岚已稳定掌控青莲地心火子火。',{kind:'control'});
  for(const [p,required,allowed] of [
    [sub,'青莲地心火本体',false],[sub,'异火本体',false],[sub,'青莲地心火的分火',true],
    [own(),'青莲地心火子火',false],[own(),'青莲地心火本源',true],[own(),'青莲地心火幼生火种',false]
  ]){
    p.battleSkills[0].evidence='林岚已掌握玄阶《青岚掌》，须用'+required+'轰击对手。';
    const b=B.begin(offer,p), sk=b.state.player.skills[0];
    const action={type:'skill',id:sk.id,fire:'19'};
    assert.deepEqual(sk.fireKeys,allowed?['19']:[],required);
    assert.equal(Boolean(E.preview(b.state,'player',action).blocked),!allowed);
    if(!allowed){
      assert.match(sk.fireNote,/形态/);
      assert.throws(()=>B.transition(b,action),/不可使用/);
    }
  }
});

test('reacquiring a fire does not make an older stable combination current',()=>{
  const p=add(own(own(hero(),7),17),7,'林岚成功将九幽金祖火与火山石焰稳定融合。',{kind:'fusion'});
  const back=add(lose(p,17),17,'林岚成功收服了火山石焰本体。',{stage:'owned',holder:p.name},'again');
  assert.equal(available(back,17).available,true);
  assert.equal(U.inspect(back).ready.length,0);
});
test('an attached multi-hit form spends qi once, preserves its base form and rolls burn once',()=>{
  const lib=require('../assets/js/skill-library');
  const p=own();
  const move=B.skill({name:'流云掌',messageId:'a',grade:'玄',evidence:'林岚已掌握玄阶《流云掌》，推掌三重火浪攻击对手。'});
  p.battleSkills=[move];
  const start=B.begin(offer,p);
  start.state.player.skills[0]=lib.compile(start.state.player.skills[0],lib.sketch(move));
  const action={type:'skill',id:move.id,fire:'19'};
  const preview=E.preview(start.state,'player',action);
  const cast=B.transition(start,action,()=>.5);
  const frames=cast.state.events.filter(e=>e.actor==='player' && e.type==='skill');
  assert.equal(frames.length,3);
  assert.equal(frames.reduce((sum,f)=>sum+f.cost,0),preview.cost);
  assert.equal(frames.reduce((sum,f)=>sum+f.damage,0),preview.damage);
  assert.equal(frames.filter(f=>f.applied==='burn').length,1);
  assert.equal(cast.state.flameUses.length,1);
  assert.ok(B.validate(cast));
  assert.deepEqual(cast.state.player.skills[0].form,start.state.player.skills[0].form);
});
test('a journal of ordinary rests does not evict alchemy evidence or fabricate missing results',()=>{
  const p=own();
  const claim='林岚使用青莲地心火炼制回气丹成功。';
  const event={kind:'alchemy',action:'record',evidence:claim,title:'成丹'};
  assert.equal(R.apply(null,[event],{body:'听说'+claim,source:'rumor',world}).state.events.length,0);
  const accepted=R.apply(null,[event,{...event,title:'重复标题'}],{body:claim,source:'a|b',world});
  assert.equal(accepted.changes.length,1);
  let state=accepted.state;
  for(let i=0;i<110;i++)state=R.apply(state,[{action:'record',kind:'rest',title:'休息',evidence:'林岚歇息片刻。'}],
    {body:'林岚歇息片刻。',source:'a|'+i,world}).state;
  assert.equal(S.model({player:{...p,residence:state}}).flames.history.filter(row=>row.text===claim).length,1);
});
