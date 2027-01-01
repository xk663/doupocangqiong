const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const {functionSource}=require('./helpers/app-source.cjs');
const core=require('../assets/js/content-pack-core.js');
const doupo=require('../assets/js/doupo-content-pack.js');
const catalog=require('../assets/js/lore-catalog.js');
const world=require('../assets/js/world-data.js');
const wiring=require('../assets/js/tavern-wiring.js');
const lore=require('../assets/js/lorebook-core.js');

test('content pack core validates and freezes a reusable lore package',()=>{
 const id='sample-content-'+Date.now().toString(36);
 const pack=core.register({id,version:2,metadata:{name:'星海纪元',genre:'星际冒险',description:'可替换的星际世界观样例'},rules:['航行需要坐标与燃料'],lore:{name:'星海世界书',entries:[{id:'station',keys:['空间站','港口'],content:'空间站由多个势力共同维护。',category:'地点',enabled:true}]}});
 assert.equal(pack.id,id);assert.equal(pack.version,2);assert.equal(pack.lore.entries.length,1);
 assert.equal(Object.isFrozen(pack),true);assert.equal(Object.isFrozen(pack.lore.entries),true);
 assert.equal(core.get(id),pack);assert.ok(core.list().some(item=>item.id===id));
 assert.throws(()=>core.register({...pack}),/already registered/);
});

test('registered packs create regular lorebooks with source metadata',()=>{
 const id='factory-content-'+Date.now().toString(36);
 core.register({id,metadata:{name:'雾海志',genre:'奇幻探险',description:'测试内容包'},rules:['保持地理连续'],lore:{entries:[{id:'harbor',keys:['雾港'],content:'雾港是商旅汇聚之地。'}]}});
 let bookInput,entryInput;
 const book=core.createLorebook(id,input=>{bookInput=input;return {id:'book-id',...input};},input=>{entryInput=input;return {...input};});
 assert.equal(book.id,'book-id');assert.equal(book.contentPackId,id);assert.equal(book.contentPackVersion,1);
 assert.deepEqual(book.contentPackRules,['保持地理连续']);assert.equal(bookInput.id,undefined);
 assert.equal(entryInput.contentPackId,id);assert.equal(book.entries[0].keys[0],'雾港');
});

test('the Doupo default pack preserves the curated catalogue contract',()=>{
 assert.equal(doupo.id,'doupo');assert.equal(doupo.version,3);assert.equal(doupo.lore.entries.length,202);
 assert.equal(doupo.lore.catalogVersion,3);assert.equal(doupo.lore.catalogRevision,1);
 assert.equal(doupo.metadata.genre,'修炼奇幻');
 const book=core.createLorebook('doupo',input=>({id:'generated-book',...input}),input=>({id:'generated-entry',...input}));
 assert.equal(book.id,'generated-book');assert.equal(book.contentPackId,'doupo');assert.equal(book.catalogVersion,3);
 assert.equal(book.catalogRevision,1);assert.equal(book.entries.length,202);assert.equal(book.entries[0].contentPackId,'doupo');
});

test('game startup creates the default book through the registered pack',()=>{
 const sandbox={ContentPackCore:core,LoreCatalog:catalog,
  createLorebook:input=>({id:'startup-book',...input}),createLorebookEntry:input=>({...input})};
 vm.createContext(sandbox);vm.runInContext(functionSource('createDefaultLorebook'),sandbox);
 const book=vm.runInContext('createDefaultLorebook()',sandbox);
 assert.equal(book.id,'startup-book');assert.equal(book.contentPackId,'doupo');assert.equal(book.catalogVersion,3);
});

test('content pack browser scripts parse and expose the same registry API',()=>{
 const sandbox={LoreCatalog:catalog};vm.createContext(sandbox);
 for(const file of ['content-pack-core.js','doupo-content-pack.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../assets/js',file),'utf8'),sandbox,{filename:file});
 assert.equal(typeof sandbox.ContentPackCore.register,'function');
 assert.equal(sandbox.DoupoContentPack.id,'doupo');
 assert.equal(sandbox.ContentPackCore.get('doupo').lore.entries.length,202);
});

test('invalid packages fail before entering the registry',()=>{
 const id='bad-content-'+Date.now().toString(36);
 assert.throws(()=>core.register({id:'Bad ID',metadata:{name:'坏',genre:'坏',description:'坏'},lore:{entries:[]}}),/lowercase/);
 assert.throws(()=>core.register({id,metadata:{name:'坏',genre:'坏',description:'坏'},lore:{entries:[{id:'same',keys:['a'],content:'a'},{id:'same',keys:['b'],content:'b'}]}}),/Duplicate/);
 assert.equal(core.get(id),null);
});

const caravan=doupo.scenarios[0];
function bind(lifeId,source=world){
 return core.bindScenario('doupo','wutan-caravan',lifeId,source,
  fields=>({id:'book-'+lifeId,...fields}),fields=>({id:'entry',enabled:true,...fields}));
}

test('caravan references the lazy map and exposes only its opening to a life',()=>{
 const {scenario,book}=bind('one');
 for(const value of [doupo.scenarios,caravan,caravan.npcIds,caravan.placeIds,caravan.schedule,
   ...caravan.schedule,caravan.events,...caravan.events])assert.ok(Object.isFrozen(value));
 assert.equal(core.resolveScenario(scenario),caravan);
 assert.deepEqual(scenario,{scenarioId:'wutan-caravan',revision:1,basePackId:'doupo',basePackVersion:3,ruleSet:'caravan-v1',
  npcIds:['su-merchant','lin-guard'],placeIds:['wutan-market','wutan-guild','wutan-inn'],lorebookId:book.id,events:[]});
 assert.equal(book.entries[0].content,caravan.opening);
 for(const event of caravan.events)assert.ok(!JSON.stringify({book,scenario}).includes(event.content));
 assert.throws(()=>bind('one',{...world,nodes:world.nodes.filter(n=>n.id!=='wutan-inn')}),/地图/);
 assert.throws(()=>bind('one',{...world,npcs:[]}),/人物/);
});

test('only a valid confirmation in the pinned revision can identify a long-term or daily clue',()=>{
 const {scenario}=bind('saved');
 const first={id:'recruitment',npcId:'su-merchant',revision:1,day:30};
 const second={id:'destination',npcId:'lin-guard',revision:1,day:31};
 assert.equal(core.resolveScenario({...scenario,events:[first,second],dailyEvents:[second]}),caravan);
 for(const record of [{...first,revision:2},{...first,day:0},{...first,id:'absent'},
   {...first,npcId:'lin-guard'},null]){
  assert.throws(()=>core.resolveScenario({...scenario,events:[record]}),/事件记录/);
 }
 for(const patch of [{events:[first,first]},{dailyEvents:[first]},{events:[first,second],dailyEvents:[first,second]},
   {events:[second],dailyEvents:[{...second,day:30}]},{dailyEvents:'invalid'}]){
  assert.throws(()=>core.resolveScenario({...scenario,...patch}),/事件记录/);
 }
});

test('invalid scenarios cannot partially register a pack',()=>{
 const cases=[
  [s=>s.basePackVersion++,/version/],[s=>s.revision=0,/version/],
  [s=>s.ruleSet='not-registered',/rule set/],[s=>s.npcIds.push('other'),/NPC/],
  [s=>s.npcIds.push(s.npcIds[0]),/Duplicate/],[s=>s.placeIds.pop(),/place/],
  [s=>s.schedule[0].start=-1,/interval/],[s=>s.schedule[0].end++,/Overlapping/],
  [s=>s.schedule.pop(),/Incomplete/],[s=>s.schedule[0].npcId='other',/NPC/],
  [s=>s.events[0].placeId='wutan-inn',/condition/],[s=>s.events[0].action='script',/condition/],
  [s=>s.events.push(s.events[0]),/Duplicate/],[(s,list)=>list.push(s),/Duplicate/]
 ];
 for(const [mutate,message] of cases){
  const id='invalid-drama',s={...structuredClone(caravan),basePackId:id},scenarios=[s];
  mutate(s,scenarios);
  assert.throws(()=>core.register({...doupo,id,scenarios,lore:{entries:[]}}),message);
  assert.equal(core.get(id),null);
 }
});

test('shared narrator, paused IDs and legacy card migration cannot mix scenario books',()=>{
 const one=bind('one'),two=bind('two');
 const shared={id:'general',name:'自建资料',entries:[{id:'hint',constant:true,content:'通用见闻'}]};
 const books=[one.book,two.book,shared];
 const card={...lore.defaultCard(),lorebookIds:books.map(b=>b.id),pausedLorebookIds:[two.book.id]};
 const chat={lifeId:'one',id:'first',lorebookIds:[one.book.id,two.book.id],characterCard:card};
 const player={lifeId:'one',scenario:one.scenario};
 const selection=wiring.resolve({player,card,books,chat,input:'药车 苏掌柜 林护卫'});
 assert.deepEqual(selection.books.map(b=>b.id),[shared.id,one.book.id]);
 assert.deepEqual(selection.inactiveBooks,[]);
 assert.ok(selection.matches.some(m=>m.content===caravan.opening));
 assert.ok(!JSON.stringify(selection).includes(two.book.id));
 const original=wiring.resolve({player:{lifeId:'old'},card,books,chat:{lifeId:'old',lorebookIds:[one.book.id]}});
 assert.deepEqual(original.books.map(b=>b.id),[shared.id]);
 assert.ok(!JSON.stringify(original).includes('药车'));
 const legacy={...chat,characterCard:{name:'旧卡'}};
 const migrated=lore.cardAssignments(card,[legacy,chat],books,()=>assert.fail('no scenario copies'));
 assert.deepEqual(migrated.card.lorebookIds,[shared.id]);
 assert.deepEqual(chat.characterCard.lorebookIds,[shared.id]);
 assert.deepEqual(legacy.characterCard.lorebookIds,[]);
 assert.deepEqual(chat.lorebookIds,[one.book.id,two.book.id]);
 assert.throws(()=>lore.importBook(one.book,'scenario.json',()=>1,structuredClone),/完整人生/);
});

test('missing or mismatched dependencies stop request assembly without mutating a save',()=>{
 const {book,scenario}=bind('one'),player={lifeId:'one',scenario};
 const chat={id:'chat',lifeId:'one',lorebookIds:[book.id]},books=[book];
 for(const patch of [{revision:2},{basePackVersion:4},{basePackId:'missing'},{ruleSet:'other'},{placeIds:[]}]){
  const saved={...player,scenario:{...scenario,...patch}},before=JSON.stringify(saved);
  assert.throws(()=>wiring.resolve({player:saved,chat,books}),/版本/);
  assert.equal(JSON.stringify(saved),before);
 }
 assert.throws(()=>wiring.resolve({player,chat,books:[]}),/世界书/);
 assert.throws(()=>wiring.resolve({player,chat,books:[{...book,entries:[]}]}),/世界书/);
 assert.throws(()=>wiring.resolve({player,chat:{...chat,lifeId:'other'},books}),/会话/);
 assert.throws(()=>wiring.resolve({player,chat:{...chat,lorebookIds:[]},books}),/会话/);
 assert.throws(()=>wiring.resolve({player,chat,books:[{...book,scenarioOwner:{...book.scenarioOwner,lifeId:'other'}}]}),/世界书/);
});
