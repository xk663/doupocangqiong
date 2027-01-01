'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const saves=require('../assets/js/save-manager.js');
const packs=require('../assets/js/content-pack-core.js');
const pack=require('../assets/js/doupo-content-pack.js');
const world=require('../assets/js/world-data.js');

function source(){
  const {book,scenario}=packs.bindScenario(pack.id,'wutan-caravan','chosen',world,
    fields=>({id:'private',...fields}),fields=>({id:'opening',...fields}));
  const player={lifeId:'chosen',name:'旅人',scenario,history:[]};
  const other={lifeId:'elsewhere',name:'OTHER_LIFE'};
  const messages=[{role:'user',content:'询问',turnBefore:{player:structuredClone(player),variables:{}}},
    {role:'assistant',content:'答复',modelAudit:{source:'DEVICE_MODEL'},modelProbeTarget:{url:'DEVICE_URL'}}];
  const chat={id:'first',lifeId:'chosen',playerState:structuredClone(player),messages,presetId:'story',lorebookIds:['private'],
    characterCard:{loreCardId:'card',lorebookIds:['shared','paused'],pausedLorebookIds:['paused']},
    loreEffects:[[JSON.stringify(['shared','note']),{cooldownUntil:4}]]};
  return {type:'doupo-save',id:'test-save',timestamp:123,version:2,player,
    settings:{apis:[{url:'DEVICE_ADDRESS'}]},previous:{player:other},
    gameTime:{year:1,month:3,day:1,hour:8,minute:0,totalHours:0},worldState:{location:'坊市'},
    openWorldState:{facts:[]},economy:{gold:3},questSystem:{quests:[]},studioState:{},
    tavern:{activeChatId:'first',characterCard:{name:'后续',loreCardId:'next',lorebookIds:['next-book']},
      activeLorebookIds:['enabled'],settings:{activePresetId:'default',discordWebhook:'DEVICE_HOOK'},
      chats:[chat,{id:'second',lifeId:'chosen',messages:[],lorebookIds:['private']},
        {id:'remote',lifeId:'elsewhere',playerState:other,messages:[{role:'assistant',content:'OTHER_TEXT'}]}],
      lorebooks:[book,{id:'shared',entries:[{id:'note',content:'手札'}]},
        ...['next-book','paused','enabled','OTHER_BOOK'].map(id=>({id,entries:[]}))],
      presets:[{id:'story',settings:{temperature:0.7,openai_model:'DEVICE_MODEL',apiId:'DEVICE_ID'}},
        {id:'default',settings:{stream_openai:false}},{id:'OTHER_PRESET'}]},
    snapshots:[{id:'earlier',chatId:'first',player:structuredClone(player),messages:structuredClone(messages),
      gameTime:{year:1,month:3,day:1,hour:7,minute:0,totalHours:0},worldState:{},economy:{},questSystem:{},studioState:{},openWorldState:{}},
      {id:'other-point',chatId:'remote',player:other,messages:[]}]};
}

test('single-life selection keeps only linked data, fills effective card and preset, and packs after selection',()=>{
  const original=source(),before=structuredClone(original);
  const selected=saves.selectLife(original);
  assert.deepEqual(original,before);
  assert.equal(selected.version,2);
  assert.equal(selected.lifeVersion,1);
  assert.equal(selected.scope,'life');
  assert.deepEqual(selected.tavern.chats.map(chat=>chat.id),['first','second']);
  assert.equal(selected.tavern.chats[1].characterCard.name,'后续');
  assert.equal(selected.tavern.chats[1].presetId,'default');
  assert.equal(selected.tavern.presets[0].settings.temperature,0.7);
  assert.deepEqual(selected.tavern.lorebooks.map(book=>book.id),['private','shared','next-book','paused','enabled']);
  assert.equal(selected.snapshots.length,1);
  assert.doesNotMatch(JSON.stringify(selected),/DEVICE_|OTHER_|elsewhere|previous/);
  const packed=saves.parseBackup(saves.serialize(selected));
  assert.equal(saves.validateLife(packed),packed);
  assert.deepEqual(packed.rewindPrefixes,[2]);
  assert.deepEqual(saves.restorePoints(packed),selected.snapshots);
  selected.player.scenario.events.push({id:'example'});
  assert.deepEqual(original,before);
});

test('ambiguous ownership, partial dependency graphs and invalid rewind points stop export',()=>{
  for(const mutate of [
    save=>delete save.tavern.chats[2].lifeId,
    save=>save.tavern.activeChatId='remote',
    save=>save.tavern.chats[0].playerState.lifeId='elsewhere',
    save=>save.tavern.chats[0].messages[0].turnBefore.player.scenario.revision++,
    save=>save.tavern.chats[0].characterCard.lorebookIds.push('absent'),
    save=>save.tavern.chats[0].presetId='absent',
    save=>save.tavern.lorebooks[0].scenarioOwner.lifeId='elsewhere',
    save=>save.tavern.chats[0].lorebookIds=[],
    save=>save.snapshots[0].player.lifeId='elsewhere',
    save=>save.snapshots[0].chatId='remote',
    save=>save.snapshots[0].chatId='removed',
    save=>save.snapshots[0].messages[0].turnBefore.player.lifeId='elsewhere',
    save=>save.snapshots.push(save.snapshots[0]),
    save=>save.tavern.chats[0].loreEffects[0][0]=JSON.stringify(['absent','note'])
  ]){
    const original=source();mutate(original);
    assert.throws(()=>saves.selectLife(original),Error,String(mutate));
  }
});

test('a life label alone does not authorize imports of extra, missing, cross-life or device fields',()=>{
  for(const mutate of [
    save=>save.lifeVersion=2,
    save=>delete save.gameTime,
    save=>save.gameTime.minute=60,
    save=>save.snapshots[0].gameTime={day:32},
    save=>delete save.snapshots[0].gameTime,
    save=>delete save.snapshots[0].worldState,
    save=>delete save.economy,
    save=>save.openWorldState=null,
    save=>save.tavern.lorebooks[1].entries=null,
    save=>save.settings={apis:[]},
    save=>save.previous={player:{lifeId:'other'}},
    save=>save.tavern.settings.activeApi='device',
    save=>save.tavern.chats[0].characterCard.extensions={apiKey:'device'},
    save=>save.tavern.presets[0].settings.apiId='device',
    save=>save.tavern.chats[0].messages[1].modelProbeTarget={model:'device'},
    save=>save.tavern.chats[0].messages[0].turnBefore.player.lifeId='elsewhere',
    save=>save.tavern.chats[0].characterCard.lorebookIds.push('private'),
    save=>save.tavern.presets.push({id:'extra'}),
    save=>save.tavern.lorebooks.push({id:'extra',entries:[]}),
    save=>save.tavern.chats[1].lifeId='elsewhere',
    save=>save.tavern.chats[1].messages.push({role:'user',content:'冒名',turnBefore:{player:{lifeId:'chosen'}}}),
    save=>save.rewindPrefixes[0]=20
  ]){
    const packed=saves.pack(saves.selectLife(source()));mutate(packed);
    assert.throws(()=>saves.validateLife(packed),Error,String(mutate));
  }
});

test('nested device metadata and unrelated selected library cards stay out of an original life',()=>{
  const original=source(),chat=original.tavern.chats[0];
  original.tavern.chats=[chat];original.snapshots=[];
  original.tavern.characterCard.name='OTHER_CARD';
  delete original.player.scenario;delete chat.playerState.scenario;
  delete chat.messages[0].turnBefore.player.scenario;
  chat.lorebookIds=[];
  chat.characterCard.extensions={apiKey:'DEVICE_KEY',settings:{theme:'DEVICE_THEME'},author:'卡片作者'};
  chat.messages[0].turnBefore.variables={discordWebhook:'DEVICE_HOOK',count:1};
  original.tavern.lorebooks[1].entries[0].metadata={api:{url:'DEVICE_URL'}};
  const selected=saves.selectLife(original);
  assert.doesNotMatch(JSON.stringify(selected),/DEVICE_|OTHER_|private|next-book/);
  assert.equal(selected.tavern.chats[0].characterCard.extensions.author,'卡片作者');
  assert.equal(selected.tavern.chats[0].messages[0].turnBefore.variables.count,1);
  assert.ok(!Object.hasOwn(selected.player,'scenario'));
  assert.equal(saves.validateLife(selected),selected);
});

test('combatants, gauges and pending battle reports are not mistaken for separate life owners',()=>{
  const battles=require('../assets/js/battle-core.js');
  const original=source(),chat=original.tavern.chats[0];
  chat.battle=battles.begin({id:'encounter',status:'offered',enemyName:'护卫',realm:'斗者一星'},original.player);
  original.snapshots[0].battle=structuredClone(chat.battle);
  chat.presetId='';
  const selected=saves.selectLife(original);
  assert.equal(selected.tavern.chats[0].presetId,'default');
  assert.deepEqual(selected.tavern.chats[0].battle,chat.battle);
  assert.deepEqual(selected.snapshots[0].battle,chat.battle);
  assert.equal(battles.validate(selected.tavern.chats[0].battle),true);
});

test('single-life archives keep skill versions, validate ownership, and reject invalid form instructions',()=>{
  const original=source(),chat=original.tavern.chats[0];
  const library=require('../assets/js/skill-library');
  const skill=require('../assets/js/battle-practice').example();
  chat.messages.push({id:skill.messageId,role:'assistant',content:skill.evidence});
  original.player.battleSkills=[require('../assets/js/battle-core').skill(skill)];
  for(const rhythm of ['rising','swift']){
    original.player=library.edit(original.player,skill,'draft',{...skill.form,rhythm},chat.id);
    original.player=library.edit(original.player,skill,'activate',null,chat.id);
  }
  const selected=saves.selectLife(original);
  assert.deepEqual(selected.player.skillLibrary,original.player.skillLibrary);
  const entry=selected.player.skillLibrary.entries[0];
  assert.equal(entry.prior.rhythm,'rising');
  assert.equal(entry.active.rhythm,'swift');
  entry.active.beats[0].effects.push('shield');
  assert.throws(()=>saves.validateLife(selected));
  original.player.skillLibrary.owner='other';
  assert.throws(()=>saves.selectLife(original));
});

test('references from nested lore and presets are transitive, bounded and closed over the selected life',()=>{
  const original=source();
  original.tavern.lorebooks[1].entries[0].metadata={presetId:'nested-preset'};
  original.tavern.presets.push({id:'nested-preset',settings:{lorebookId:'nested-book'}});
  original.tavern.lorebooks.push({id:'nested-book',entries:[],bookId:'shared'});
  const selected=saves.selectLife(original);
  assert.equal(selected.tavern.presets.at(-1).id,'nested-preset');
  assert.equal(selected.tavern.lorebooks.at(-1).id,'nested-book');
  selected.tavern.lorebooks.at(-1).chatId='remote';
  assert.throws(()=>saves.validateLife(selected),/会话/);
});
