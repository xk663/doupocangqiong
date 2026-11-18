const test = require('node:test');
const assert = require('node:assert/strict');
const lore = require('../assets/js/lorebook-core.js');
const core = require('../assets/js/tavern-core.js');
const wiring = require('../assets/js/tavern-wiring.js');

const entry = (id,keys,content,extra={}) => ({id,keys,content,...extra});
const book = (id,entries) => ({id,name:id,entries});
const ids = result => result.matches.map(m=>m.entry.id);

test('ST imports distinguish numeric slots from old local depths and preserve unknown fields on round trip',()=>{
  let next = 0;
  const makeId = () => 'new'+(++next);
  const imported = lore.importBook({entries:{0:{uid:0,key:['城'],keysecondary:['街'],content:'市集',position:4,depth:3,role:2,order:150,custom:{notes:'preserved'}},
    1:{uid:1,key:['城'],content:'作者旁白',position:2},2:{uid:2,key:['城'],content:'出口',position:7,outletName:'market',vectorized:true}}},'书',makeId,core.clone);
  assert.deepEqual(imported.book.entries.map(e=>lore.placement(e).slot),['depth','an-top','outlet']);
  assert.deepEqual(lore.placement(imported.book.entries[0]),{slot:'depth',depth:3,role:'assistant'});
  assert.match(imported.warnings[0],/向量/);
  imported.book.entries[2].placement = 'after';
  imported.book.entries[2].noRecurse = true;
  const reimported = lore.importBook(JSON.parse(JSON.stringify(imported.book)),'书',makeId,core.clone);
  assert.notEqual(reimported.book.id,imported.book.id);
  assert.deepEqual(reimported.book.entries[0].custom,{notes:'preserved'});
  assert.equal(lore.placement(reimported.book.entries[2]).slot,'after');
  assert.equal(reimported.book.entries[2].noRecurse,true);
  const legacy = lore.importBook({entries:[{id:'old',keys:[],content:'原文',position:7}]},'旧书',makeId,core.clone);
  assert.deepEqual(lore.placement(legacy.book.entries[0]),{slot:'depth',depth:5,role:'system',legacy:true});
  const card = lore.importBook({data:{character_book:{entries:[{keys:['城'],content:'文本',enabled:false,extensions:{position:6,sticky:3}}]}}},'卡书',makeId,core.clone);
  assert.equal(card.book.entries[0].enabled,false);
  assert.equal(card.book.entries[0].placement,'examples-after');
  assert.equal(card.book.entries[0].sticky,3);
  assert.throws(()=>lore.importBook({entries:[{keys:'坏格式',content:'正文'}]},'书',makeId,core.clone),/关键词/);
});

test('matching respects local scan overrides, gates and cumulative recursive evidence',()=>{
  const trace = [];
  const entries = [
    entry('a',['begin'],'first',{priority:200}),entry('b',['begin'],'second'),
    entry('c',['first'], 'joint',{secondaryKeys:['second'],selective:true,delayUntilRecursion:1}),
    entry('d',['joint'],'too deep',{delayUntilRecursion:3}),
    entry('type',['begin'],'no',{triggers:['quiet']}),
    entry('case',['BEGIN'],'no',{caseSensitive:true}),
    entry('group-winner',['begin'],'selected',{group:'variant',groupOverride:true,priority:150}),
    entry('group-loser',['begin'],'excluded',{group:'variant'}),
    entry('probability',['begin'],'excluded',{probability:0}),
    entry('guard',['begin'],'excluded',{characterFilter:{names:['其他']}}),
    entry('historical',['previous'],'past',{scanDepth:2})
  ];
  const result=core.evaluateLorebooks('begin',[book('b',entries)],{history:['previous','latest'],scanDepth:0,maxDepth:3,trace,seed:'test',characterName:'角色'});
  assert.deepEqual(ids(result),['a','group-winner','b','historical','c','d']);
  for (const [id,status] of [['type','generation'],['case','no-match'],['group-loser','group'],['probability','probability'],['guard','character']])
    assert.equal(trace.find(row=>row.entryId===id).status,status);
});

test('timed effects are returned separately, scoped by book and invalidated by edits',()=>{
  const row = entry('same',['start'],'lore',{sticky:3,cooldown:2});
  const books = [book('a',[row]),book('b',[entry('same',['different'],'other')])];
  const initial = core.evaluateLorebooks('start',books,{messageCount:2});
  const after = (at,input,effects=initial.effects) => core.evaluateLorebooks(input,books,{messageCount:at,effects});
  assert.deepEqual(ids(after(3,'')),['same']);
  assert.deepEqual(ids(after(5,'start')),[]);
  assert.deepEqual(ids(after(7,'start')),['same']);
  row.content = 'edited';
  assert.deepEqual(ids(after(3,'')),[]);
  assert.equal(initial.effects[0][1].stickyUntil,5);
});

test('request identity survives content formatting, role/depth and Outlet routing',()=>{
  const entries = [
    entry('first',['city'],'first',{placement:'before',priority:50}),entry('later',['city'],'later',{placement:'before',priority:150}),
    entry('depth',['city'],'nearby',{placement:'depth',depth:0,role:'assistant'}),
    entry('note',['city'],'top note',{placement:'an-top'}),
    entry('sample',['city'],'example text',{placement:'examples-before'}),
    entry('out',['city'],'from outlet',{placement:'outlet',outletName:'city'}),
    entry('missing',['city'],'never added',{placement:'outlet',outletName:'other'})
  ];
  const preset={prompts:[{identifier:'main',content:'rules {{outlet::city}}'}],
    prompt_order:['main','worldInfoBefore','dialogueExamples','chatHistory','userInput'].map(identifier=>({identifier}))};
  const selection = wiring.resolve({card:{lorebookIds:['b']},books:[book('b',entries)],input:'city',presets:[preset],
    chat:{authorNote:{content:'note',role:'user',depth:1,interval:1}}});
  const plan = core.promptPlan({preset,lorebookMatches:selection.matches,authorNote:selection.note,characterCard:{mes_example:'card example'}});
  const composed = core.composePrompt({plan,userInput:selection.input});
  assert.deepEqual(composed.messages,[
    {role:'system',content:'rules from outlet'},{role:'system',content:'first\n\nlater'},
    {role:'system',content:'example text\n\ncard example'},{role:'user',content:'top note\n\nnote'},
    {role:'user',content:'city'},{role:'assistant',content:'nearby'}
  ]);
  assert.deepEqual(new Set(composed.includedLore),new Set(['first','later','depth','note','sample','out'].map(id=>lore.identity('b',id))));
});

test('regex keys with commas and flags use the worker in the request path',async()=>{
  assert.deepEqual(lore.splitKeys('甲，/City, North/i\n乙'),['甲','/City, North/i','乙']);
  const result = await wiring.resolve({card:{lorebookIds:['a']},books:[book('a',[entry('x',['/City, North/i'],'regex')])],
    input:'CITY, NORTH',isolatedLore:true});
  assert.deepEqual(ids(result),['x']);
});


test('NovelAI PNG metadata uses the same bounded reader as embedded character books',async()=>{
  const payload=Buffer.from(JSON.stringify({lorebookVersion:1,entries:[{keys:['坊市'],text:'坊市正文',enabled:true}]})).toString('base64');
  const metadata=Buffer.from('naidata\0'+payload);
  const header=Buffer.alloc(8);
  header.writeUInt32BE(metadata.length);
  header.write('tEXt',4);
  const png=new File([Uint8Array.from([137,80,78,71,13,10,26,10]),header,metadata,Buffer.alloc(4)],'book.png');
  const raw=await core.importPngMetadata(png,['chara','ccv3','naidata']);
  const out=lore.importBook(raw,'书',()=>crypto.randomUUID(),core.clone);
  assert.equal(out.kind,'novel');
  assert.equal(out.book.entries[0].content,'坊市正文');
});

test('native SillyTavern export uses its entries map and round-trips edited runtime fields',()=>{
  let serial=0;
  const id=()=>String(++serial);
  const source={name:'世界',entries:{9:{uid:9,key:['城'],keysecondary:['街'],content:'正文',selective:true,selectiveLogic:2,
    position:4,depth:3,role:2,order:50,sticky:3,matchWholeWords:true,matchScenario:true,vectorized:true,
    automationId:'trigger',extensions:{custom:{known:true}}}}};
  const {book:local}=lore.importBook(source,'世界',id,core.clone);
  const entry=local.entries[0];
  Object.assign(entry,{content:'修改',priority:150,wholeWords:false,noRecurse:true,disable:true,enabled:false});
  const exported=lore.exportBook(local,core.clone);
  assert.equal(Array.isArray(exported.entries),false);
  assert.deepEqual(Object.keys(exported.entries),['9']);
  const row=exported.entries[9];
  assert.deepEqual(row.key,['城']);
  assert.deepEqual(row.keysecondary,['街']);
  assert.equal(row.content,'修改');
  assert.equal(row.order,150);
  assert.equal(row.position,4);
  assert.equal(row.role,2);
  assert.equal(row.depth,3);
  assert.equal(row.matchWholeWords,false);
  assert.equal(row.matchScenario,true);
  assert.equal(row.preventRecursion,true);
  assert.equal(row.disable,true);
  assert.equal(row.vectorized,true);
  assert.equal(row.automationId,'trigger');
  assert.deepEqual(row.extensions.custom,{known:true});
  const reread=lore.importBook(exported,'世界',id,core.clone).book.entries[0];
  assert.equal(reread.content,'修改');
  assert.equal(reread.placement,'depth');
  assert.equal(reread.priority,150);
  assert.equal(reread.enabled,false);
});

test('legacy books shared by two cards are copied once and old global selections cannot leak into other cards',()=>{
  const oldA={name:'A',description:'A',lorebookIds:['shared']};
  const chats=[{id:'a1',characterCard:{...oldA}},{id:'b1',lorebookIds:['shared'],characterCard:{name:'B'}},
    {id:'b2',characterCard:{name:'B'}},{id:'c1',characterCard:{name:'C'}}];
  const books=[{...book('shared',[entry('one',['城'],'正文')]),enabled:false},book('global',[entry('two',['城'],'泄漏')])];
  const migrated=lore.cardAssignments(oldA,chats,books,()=> 'independent-copy');
  assert.deepEqual(migrated.card.lorebookIds,['shared']);
  assert.deepEqual(chats[1].characterCard.lorebookIds,['independent-copy']);
  assert.deepEqual(chats[2].characterCard.pausedLorebookIds,['independent-copy']);
  assert.deepEqual(chats[3].characterCard.lorebookIds,[]);
  assert.equal(migrated.books.length,1);
  assert.equal(migrated.books[0].entries[0].content,'正文');
  const data=[...books,...migrated.books];
  const before=wiring.resolve({input:'城',books:data,card:chats[3].characterCard,globalIds:['global'],chat:{lorebookIds:['shared']}});
  assert.deepEqual(ids(before),[]);
  const second=lore.cardAssignments(migrated.card,chats,data,()=>{throw Error('already migrated');});
  assert.equal(second.books.length,0);
  assert.equal(second.chats.length,0);
});

test('the old built-in character and narrator migrate to one Doupo project configuration',()=>{
  const rule={id:'rule',scriptName:'名称宏',findRegex:'X',replaceString:'{{char}}',placement:[1],promptOnly:true};
  const old={id:'active',loreCardId:'doupo-default',name:'萧薰儿',description:'古族后裔，自幼被送往萧家寄养',
    firstMessage:'萧炎哥哥',lorebookIds:['seed'],extensions:{regex_scripts:[rule]}};
  const narrator={...lore.defaultCard(),name:'斗气大陆',lorebookIds:['copy','custom'],pausedLorebookIds:['custom']};
  const imported={loreCardId:'imported',name:'萧薰儿',description:old.description};
  const chat={id:'narrator',characterCard:narrator,characterName:'斗气大陆',messages:[{role:'user',content:'旧聊天'}]};
  const other={id:'import',characterCard:imported};
  const seed={...book('seed',[entry('e',[],'原设定')]),name:'世界观',catalogVersion:3};
  const books=[seed,{...seed,id:'copy'},book('custom',[])];
  const result=lore.cardAssignments(old,[chat,other],books,()=>{throw Error('duplicate generated');});
  assert.equal(result.card.name,'斗破苍穹');
  assert.equal(result.card.firstMessage,'');
  assert.equal(chat.characterName,'斗破苍穹');
  assert.deepEqual(chat.characterCard.lorebookIds,['seed','custom']);
  assert.deepEqual(chat.characterCard.pausedLorebookIds,['custom']);
  assert.deepEqual(chat.characterCard.extensions.regex_scripts,[rule]);
  assert.equal(other.characterCard.name,'萧薰儿');
  assert.equal(chat.messages[0].content,'旧聊天');
  assert.equal(wiring.resolve({input:'X',card:chat.characterCard}).input,'斗破苍穹');
  assert.equal(lore.cardAssignments(result.card,[chat,other],books,()=>{}).chats.length,0);
});
