const {test}=require('node:test'),assert=require('node:assert/strict'),S=require('../assets/js/summary-core.js'),fs=require('node:fs'),vm=require('node:vm');
test('the new realm and its sheet are saved together, even before visiting stats',()=>{
 const p={name:'云舟',race:'human',initialRealm:'斗之气·三段',realm:'斗之气·三段',soulRealm:'凡境',talents:[],
   baseStats:{strength:5,agility:5,speed:5,endurance:5,douqi:5,soul:5},performanceStats:{hp:100,dp:100}};
 const next=S.apply(p,[],{body:'你突破到了斗师。'}).player;
 assert.deepEqual([next.performanceStats.hp,next.performanceStats.dp],[280,280]);
 assert.deepEqual(p.performanceStats,{hp:100,dp:100});
 const soul=S.edit(next,{type:'correct',field:'soulRealm',value:'天境',reason:'核实'});
 assert.deepEqual(soul.performanceStats,next.performanceStats);
 const back=S.edit(next,{type:'correct',field:'realm',value:'斗之气·三段',reason:'核实'});
 assert.deepEqual([back.performanceStats.hp,back.performanceStats.dp],[100,100]);
});

test('soul and cultivation have distinct vocabularies in the editor and the reply',()=>{
 const p={name:'云舟',realm:'斗师',soulRealm:'灵境'};
 const correct=(field,value)=>S.edit(p,{type:'correct',field,value,reason:'核对正文'});
 for(const value of ['凡境中期','凡境巅峰','灵境后期','天境初期','天境·中期','天境大圆满','帝境']){
   assert.equal(correct('soulRealm',value).soulRealm,value);
 }
 for(const [field,value] of [['realm','帝境'],['realm','斗宗十星'],['realm','斗圣一星巅峰'],['soulRealm','斗皇'],['soulRealm','灵境九星'],['soulRealm','天境斗王']]){
   const evidence='你的'+(field==='realm'?'斗气':'灵魂')+'境界已稳固在'+value+'。';
   assert.deepEqual(S.apply(p,[{field,value,evidence}],{body:evidence}).player,p);
   assert.deepEqual(S.apply(p,[],{body:evidence}).player,p);
   assert.throws(()=>correct(field,value),/境界/);
 }
 assert.equal(correct('soulRealm','').soulRealm,'');
});

test('equivalent spellings never rewrite old values or produce progress or correction history',()=>{
 const battle=require('../assets/js/battle-rules.js'),world=require('../assets/js/world-core.js');
 for(const aliases of [['三星斗皇','斗皇三星','斗皇·三星','斗皇3星','斗皇 三 星','斗 皇三星'],['斗之气四段','四段斗之气'],
   ['斗尊·巅峰九转','九转斗尊','斗尊九星巅峰九转','斗尊九转'],['高阶半圣','半圣·高阶'],['七星斗圣中期','斗圣·七星中期']]){
   const old={realm:aliases[0],name:'云舟'};
   for(const realm of aliases.slice(1)){
     const evidence='你的斗气境界达到'+realm+'。';
     assert.equal(battle.realmInfo(realm).scale,battle.realmInfo(old.realm).scale);
     assert.equal(world.rank(realm),battle.realmInfo(old.realm).tier);
     assert.deepEqual(S.compare(old,{...old,realm}),[]);
     for(const updates of [[],[{field:'realm',value:realm,evidence}]]){
       assert.deepEqual(S.apply(old,updates,{body:evidence}),{player:old,changes:[],errors:[]});
     }
     assert.throws(()=>S.edit(old,{type:'correct',field:'realm',value:realm,reason:'核实'}),/没有变化/);
   }
 }
});

test('summary aggregates existing facts without inventing health or changing input',()=>{const player={name:'测试旅人',realm:'斗者',inventory:[],skills:[]},before=JSON.stringify(player);const v=S.model({player,world:{location:'青山镇'},economy:{gold:0}});assert.equal(v.current.gold,0);assert.match(v.current.condition,/尚无/);assert.equal(v.current.soul,'未记录');assert.equal(v.events.length,0);assert.equal(JSON.stringify(player),before);assert.ok(v.suggestions.some(s=>s.kind==='supply'));});
test('state comparison distinguishes quantities and learned skills without treating every unchanged stack as gained',()=>{const a={realm:'斗者',inventory:[{name:'回气丹',qty:3}],skills:[]},b={realm:'斗师',inventory:[{name:'回气丹',qty:2}],skills:[{name:'吐纳术'}]};const rows=S.compare(a,b);assert.equal(rows.length,3);assert.ok(rows.some(c=>c.text==='回气丹 -1'));assert.deepEqual(S.compare(b,b),[]);});
test('self goals round-trip, require valid input and cannot mutate unrelated resources',()=>{const p={realm:'斗者',inventory:[],name:'测试旅人'},a=S.edit(p,{type:'goal',text:'准备进山'},'1年3月1日','g1');assert.equal(p.summaryLedger,undefined);const b=S.edit(a,{type:'toggle',id:'g1'},'','');assert.equal(b.summaryLedger.goals[0].done,true);assert.deepEqual(S.ledger(JSON.parse(JSON.stringify(b.summaryLedger))),b.summaryLedger);assert.throws(()=>S.edit(p,{type:'correct',field:'gold',value:'9999',reason:'作弊'},''),/对应模块/);assert.throws(()=>S.edit(p,{type:'correct',field:'realm',value:'斗圣',reason:''},''),/原因/);});
test('corrections change only whitelisted fields and record before, after and reason',()=>{const p={name:'测试旅人',realm:'斗者',gold:3},next=S.edit(p,{type:'correct',field:'realm',value:'斗师',reason:'正文明确突破'},'1年3月2日');assert.equal(next.realm,'斗师');assert.equal(p.realm,'斗者');assert.equal(next.gold,3);assert.equal(next.summaryLedger.audit[0].before,'斗者');assert.match(S.context(next),/正文明确突破/);});
test('timeline sorts story dates numerically, deduplicates and locates a source message',()=>{const evidence='你在营帐休整。',p={history:[{time:'1年9月1日',text:'启程'},{time:'1年10月1日',text:evidence}],residence:{events:[{time:'1年10月1日',evidence}]}};const v=S.model({player:p,chat:{messages:[{id:'m1',role:'assistant',content:evidence}]}});assert.equal(v.events.length,2);assert.equal(v.events[0].source,'m1');assert.ok(S.timeKey('1年10月1日')>S.timeKey('1年9月1日'));});
test('only explicit current player field evidence can update the overview and incomplete controls stay hidden',()=>{const p={name:'测试旅人',realm:'斗者'},u={field:'realm',value:'斗师',evidence:'你的斗气境界为斗师，突破已完成。'};const apply=body=>S.apply(p,[u],{body,time:'1年3月1日'});assert.equal(apply(u.evidence).player.realm,'斗师');assert.equal(apply('<thinking>'+u.evidence+'</thinking>平静一天').changes.length,0);assert.equal(S.apply(p,[{...u,evidence:'云韵的斗气境界为斗师，突破已完成。'}],{body:'云韵的斗气境界为斗师，突破已完成。'}).changes.length,0);assert.equal(S.visible('正文<summary_updates>[{}]'),'正文');assert.equal(S.extract('正文<summary_updates>bad</summary_updates>').errors.length,1);});
function harness(mode){const ctx={TavernCore:require('../assets/js/tavern-core.js'),SummaryCore:S,GameState:{phase:'game',player:{name:'测试旅人',realm:'斗者'}},WorldState:{location:'乌坦城'},tavernState:{activeChatId:'a',tavernSettings:{}},crypto:{randomUUID:()=> 'g1'},document:{getElementById:()=>null},showToast:t=>ctx.toast=t,saveToLocalStorage:()=>true,db:{tavernSettings:{async put(){if(mode==='failure')throw Error('quota');if(mode==='stale')ctx.tavernState.activeChatId='b';}},async transaction(_,__,fn){await fn();}}};require('./helpers/game-services.cjs')(ctx);vm.runInContext(fs.readFileSync(require.resolve('../assets/js/summary-ui.js'),'utf8'),ctx);return ctx;}
for(const mode of ['ok','failure','stale'])test('overview persistence '+mode+' respects current-life ownership',async()=>{const c=harness(mode),old=c.GameState.player;const ok=await c.SummaryUI.commit({type:'goal',text:'准备进山'});assert.equal(ok,mode==='ok');if(mode==='ok')assert.equal(c.GameState.player.summaryLedger.goals.length,1);else{assert.equal(c.GameState.player,old);assert.match(c.toast,/未保存/);}assert.equal(c.SummaryUI.isBusy(),false);});
