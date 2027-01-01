const test = require('node:test');
const assert = require('node:assert/strict');
const {create, standard} = require('../assets/js/turn-modules.js');
const core = require('../assets/js/tavern-core.js');

test('registration rejects ambiguous identities, broken hooks and missing prompt order', () => {
  for (const id of [null, '', 'bad id', '__proto__']) assert.throws(()=>create([{id}]), /标识/);
  assert.throws(()=>create([{id:'story'},{id:'story'}]), /重复.*story/);
  assert.throws(()=>create([{id:'a', settle:true}]), /a\.settle/);
  assert.throws(()=>create([{id:'a', context(){}}]), /上下文顺序/);
  assert.throws(()=>create([{id:'a', pausedFields:['notes']}]), /保留字段/);
});

test('registration snapshots hooks, orders tied prompts stably and interleaves parsing with settlement', async () => {
  const steps = [];
  function entry(id, contextOrder) {
    return {id, contextOrder,
      context(input, d, out) { out.parts.push(id); },
      parse(text) {
        steps.push(id + ':' + text);
        return {cleaned:text.slice(1), removed:text[0]};
      },
      settle(turn, parsed) {
        steps.push(parsed.removed + '>' + turn.text);
        turn.player.seen.push(parsed.removed);
      }
    };
  }
  const entries = [entry('first', 20), entry('second', 10), entry('third', 10)];
  const registry = create(entries);
  entries[0].settle = () => assert.fail('mutated registration');
  entries.reverse();
  const {parts} = registry.context({}, {});
  assert.deepEqual(parts, ['second','third','first']);
  const turn = {text:'abc!', player:{seen:[]}};
  await registry.settle(turn, {});
  assert.deepEqual(turn.player.seen, ['a','b','c']);
  assert.deepEqual(steps, ['first:abc!','a>bc!','second:bc!','b>c!','third:c!','c>!']);
});

test('disabled rules still clean text and protect replay fields even without a loaded UI', async () => {
  const clean = text => text.replace('[hidden]', '');
  const entry = {
    id:'notes', feature:'atlas', pausedFields:['notes','removed'], contextOrder:10,
    context(input, d, out) { out.parts.push('enabled'); },
    visible:clean,
    parse:text => ({cleaned:clean(text)}),
    settle(turn) { turn.player.notes = ['new']; }
  };
  const registry = create([entry]);
  entry.pausedFields.pop();
  const current = {player:{notes:['saved']}};
  const turn = {regenerate:true, current, player:{removed:'stale'}, text:'正文[hidden]'};
  let enabled = false;
  const deps = {core, enabled:key => key === 'atlas' && enabled};
  assert.deepEqual(registry.context({},deps).parts, []);
  assert.equal(registry.visible(turn.text,deps), '正文');
  await registry.settle(turn,deps);
  assert.equal(turn.text, '正文');
  assert.deepEqual(turn.player, {removed:'stale'});
  registry.protect(turn,deps);
  assert.deepEqual(turn.player, current.player);
  assert.notEqual(turn.player.notes, current.player.notes);
  enabled = true;
  assert.deepEqual(registry.context({},deps).parts, ['enabled']);
  await registry.settle(turn,deps);
  registry.protect(turn,deps);
  assert.deepEqual(turn.player, {notes:['new']});
});

test('a cancelled async module cannot resume in the next parser', async () => {
  const controller = new AbortController();
  const registry = create([
    {id:'first', async settle() { await Promise.resolve(); controller.abort(); }},
    {id:'second', parse() { assert.fail('late parser'); }}
  ]);
  await assert.rejects(registry.settle({check:()=>controller.signal.throwIfAborted()}, {}), {name:'AbortError'});
});

test('standard contexts keep prompt order, scene snapshots and independent switches', () => {
  const input = {
    player:{name:'回合角色', sceneAgenda:'旧约', storyQuests:'任务', flameChronicle:'异火',
      residence:'驻地', beautyChronicle:'人物'},
    scene:{world:{location:'旧址'}, time:'昨日', mapFacts:'旧地图'}, history:['历史'],
    memoryTable:{text:'记忆'}, pendingBattleSkills:[{name:'旧招'}],
    characterCard:{name:'掌柜'}, userName:'旅人', openWorldState:{mode:'character'}
  };
  const paused = new Set();
  const deps = {
    enabled:key=>!paused.has(key),
    summary:{context:p=>'概要'+p.name, protocol:'概要协议'},
    cultivation:{context:()=> '修炼', protocol:'修炼协议'}, journey:{context:()=> '委托'},
    memory:{context:value=>value.text},
    flame:{context:value=>value, protocol:'异火协议'},
    residence:{context:(value,world,time)=>value+world.location+time, protocol:'驻地协议'},
    roster:{context:value=>value}, story:{context:value=>value, protocol:'任务协议'},
    mapContext:()=>assert.fail('must not re-read the map'),
    residenceClock:()=>assert.fail('must not re-read the clock'),
    openWorld:{context:(state, opts)=>state.mode+opts.subject, openEvents:()=>[]},
    battleSettings:{enabled:true}, battle:{context:(p,s)=>s.enabled?'战斗'+p.name:''},
    scene:{context:(agenda,scene,history,compact)=>compact?agenda:agenda+scene.time+history[0]}
  };
  const {parts, afterFormat, scene} = standard.context(input, deps);
  assert.deepEqual(parts.slice(0,6), ['概要回合角色','概要协议','修炼','修炼协议','委托','记忆']);
  assert.match(parts[6], /技能待核对.*旧招/);
  assert.deepEqual(parts.slice(7,15), ['异火协议','异火','驻地协议','驻地旧址昨日','人物','任务协议','任务','旧地图']);
  assert.match(parts[15], /地图行动可选协议/);
  assert.match(parts[16], /角色卡运行档案.*\n身份：掌柜/);
  assert.equal(parts[17], 'character旅人');
  assert.deepEqual(afterFormat, ['战斗回合角色']);
  assert.equal(scene(false), '旧约昨日历史');
  assert.equal(scene(true), '旧约');
  const pure = standard.context({...input, pureText:true}, deps);
  assert.ok(!pure.parts.includes(parts[15]));
  assert.match(pure.afterFormat[0], /纯文本模式的后台元数据例外/);
  assert.equal(pure.afterFormat[1], '战斗回合角色');
  for (const key of ['atlas','world','progression','residence']) paused.add(key);
  const off = standard.context({...input, scene:null}, deps);
  assert.deepEqual(off.parts, [parts[0],parts[1],'记忆',parts[6],'人物','任务协议','任务',parts[16],parts[17]]);
  assert.equal(off.scene, null);
  assert.deepEqual(off.afterFormat, ['战斗回合角色']);
});

test('a broken parser cannot publish an undefined reply', async () => {
  const modules = create([{id:'bad', parse:()=>({text:'wrong key'})}]);
  await assert.rejects(modules.settle({text:'正文'}, {}), /解析结果无效.*bad/);
});

test('a map-only snapshot never routes or settles a scene after the scene switch is turned on', async () => {
  const host = require('./helpers/game-services.cjs')({
    GameState:{player:{scenario:{events:[]}},settings:{}},tavernState:{},
    WorldMapBridge:{promptContext:()=>assert.fail('must not read current facts')}
  });
  const scene = {mapOnly:true,mapFacts:'原回合打听到的招募时间'};
  for (const sceneApi of [undefined,{context:()=>assert.fail('not a scene')}]) {
    host.SceneDialogue=sceneApi;
    const prompt=host.TurnRuntime.promptContext({scene});
    assert.equal(prompt.scene,null);
    assert.equal(prompt.parts[0],scene.mapFacts);
  }
  assert.deepEqual(standard.context({scene},{enabled:()=>false,mapContext:()=>assert.fail()}).parts,[]);
});
