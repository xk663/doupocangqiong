const test = require('node:test');
const assert = require('node:assert/strict');
const {applyTurnEffects} = require('../assets/js/turn-effects.js');
const core = require('../assets/js/tavern-core.js');

function freeze(value) {
  if (value && typeof value === 'object') {
    Object.freeze(value);
    for (const child of Object.values(value)) freeze(child);
  }
  return value;
}
function fixture() {
  const input = freeze({
    requestId:'request', check(){}, full:'正文<world_action>移动</world_action>',
    before:{player:{name:'甲',flameCase:{answer:1},residence:{old:true}}, variables:{gold:10}},
    working:{id:'a',messages:[{role:'user',id:'u'}],battle:{status:'offered'}},
    current:{player:{name:'甲',lifeId:'life',residence:{kept:true}},openWorldState:{facts:['a']}},
    selection:{effects:['entry']}, regenerate:true
  });
  const deps = {
    core, enabled:()=>true, id:()=> 'answer', now:()=>42, message:(role,content)=>({role,content}),
    parseUpstore:cleaned=>({cleaned,operations:[]}),
    extractVariables:cleanedText=>({cleanedText,updates:{gold:15}}),
    mergeVariables:(a,b)=>({...a,...b})
  };
  return {input,deps};
}
test('the built turn accepts narrative ranks but never grants them from controls or malformed updates',async()=>{
  const {input,deps}=fixture();
  const summary=require('../assets/js/summary-core.js');
  const cultivation=require('../assets/js/cultivation-core.js');
  const player={...input.before.player,realm:'斗者',soulRealm:'凡境'};
  const before={...input.before,player};
  const body='你突破至斗师。你的灵魂境界已稳固在灵境。';
  const settle=full=>applyTurnEffects({...input,full,before},{...deps,summary,cultivation});
  const ok=await settle(body);
  assert.deepEqual([ok.player.realm,ok.player.soulRealm],['斗师','灵境']);
  assert.deepEqual(ok.chat.playerState,ok.player);
  assert.equal(ok.player.summaryLedger.facts.length,2);
  for(const full of [body+'<summary_updates>bad</summary_updates>',body+'<summary_updates>[',
    '休息。<branches>'+body+'</branches>','休息。<sum>'+body+'</sum>']){
    const next=await settle(full);
    assert.deepEqual([next.player.realm,next.player.soulRealm],['斗者','凡境'],full);
    assert.equal(next.player.summaryLedger,undefined);
  }
  assert.equal(player.realm,'斗者');
});

test('settlement leaves frozen inputs untouched and publishes only the candidate',async()=>{
  const {input,deps}=fixture();
  const {chat,player,openWorldState,notices}=await applyTurnEffects(input,deps);
  assert.equal(chat.messages.length,2);
  assert.equal(chat.messages[1].content,'正文');
  assert.equal(chat.messages[1].id,'answer');
  assert.equal(chat.variables.gold,15);
  assert.equal(chat.battle.status,'declined');
  assert.equal(input.working.battle.status,'offered');
  assert.equal(player.lifeId,'life');
  assert.notEqual(chat.playerState,player);
  assert.notEqual(chat.openWorldState,openWorldState);
  assert.deepEqual(notices,[]);
});
test('paused gameplay strips hidden blocks and keeps current records without reviving removed ones',async()=>{
  const {input,deps}=fixture();
  const full='正文<residence_updates>[]</residence_updates><flame_updates>[]</flame_updates>';
  const result=await applyTurnEffects({...input,full},{...deps,enabled:()=>false,
    residence:require('../assets/js/residence-core.js'),flame:require('../assets/js/flame-core.js'),
    updateChronicle:()=>assert.fail('disabled chronicle')});
  assert.equal(result.chat.messages.at(-1).content,'正文');
  assert.deepEqual(result.player.residence,{kept:true});
  assert.equal(Object.hasOwn(result.player,'flameCase'),false);
});
test('a reply cannot grant scenario clues, move the player or rewrite the local journal, even on replay',async()=>{
  const {input,deps}=fixture();
  const saved=freeze({lifeId:'life',scenario:{revision:1,events:[{id:'recruitment'}]},
    exploration:{locationId:'wutan-market',journal:[{text:'打听过招募'}]},location:'坊市长街',history:[]});
  for (const regenerate of [false,true]) {
    const before={...input.before,player:regenerate?{...saved,scenario:{events:[]}}:saved};
    const result=await applyTurnEffects({...input,regenerate,before,current:{player:saved},
      full:'正文<world_action>{"type":"talk","npcId":"lin-guard"}</world_action>'},
      {...deps,enabled:()=>!regenerate,recordPractice(player){
        player.scenario.events.push({id:'destination'});
        player.location='青山镇';
        player.exploration.locationId='qingshan';
        player.exploration.journal.push({text:'已知去向'});
        player.history.push({text:'到了青山镇'});
        player.note='其他记录';
      }});
    assert.deepEqual(result.player,{...saved,note:'其他记录'});
    assert.deepEqual(result.chat.playerState,result.player);
    assert.notEqual(result.player.scenario.events,saved.scenario.events);
    assert.equal(result.chat.messages.at(-1).content,'正文');
  }
});
test('turns never invent a binding for an original life, or a map for an unexplored scenario',async()=>{
  const {input,deps}=fixture();
  for (const saved of [{},{scenario:{events:[]}}]) {
    const result=await applyTurnEffects({...input,regenerate:false,before:{...input.before,player:saved},
      current:{player:saved}}, {...deps,recordPractice(player){
        player.scenario={events:['destination']};
        if(saved.scenario) player.exploration={locationId:'qingshan'};
      }});
    assert.deepEqual(result.player,saved);
  }
});
test('scenario turns reject map-shaped chat variables without changing unrelated keys or original lives',async()=>{
  const {input,deps}=fixture();
  const updates={'player.scenario.events[0]':'destination','exploration.journal':'伪造消息',location:'青山镇',locationHint:'原有约定'};
  const previous={location:'原有标记'};
  const parsed={...deps,parseUpstore:cleaned=>({cleaned,operations:[{type:'set',key:'scenario',value:'伪造'}]}),
    extractVariables:cleanedText=>({cleanedText,updates})};
  for (const player of [{scenario:{events:[]}},{}]) {
    const result=await applyTurnEffects({...input,regenerate:false,before:{player,variables:previous},current:{player}}, parsed);
    assert.deepEqual(result.chat.variables,player.scenario?{...previous,locationHint:'原有约定'}:{...updates,scenario:'伪造'});
  }
});
for (const paused of [null, 'atlas', 'residence']) {
  test('gameplay order and control block cleanup with '+(paused || 'nothing')+' paused',async()=>{
    const {input,deps}=fixture(), trace=[];
    const names=['story','residence','flame','summary','battle'];
    const full='正文'+names.map(name=>'['+name+']').join('');
    function moduleFor(name) {
      return {
        extract(text) {
          trace.push('parse:'+name);
          assert.ok(text.includes('['+name+']'));
          return {cleaned:text.replace('['+name+']',''),updates:[],errors:[]};
        },
        apply(player) {
          trace.push('apply:'+name);
          return {player,changes:[],ledger:{},errors:[]};
        }
      };
    }
    const modules=Object.fromEntries(names.map(name=>[name,moduleFor(name)]));
    const result=await applyTurnEffects({...input,full,selection:{scripts:[{}]}},{
      ...deps,...modules,enabled:key=>key!==paused,
      recordPractice(player,user,text){trace.push('practice');assert.equal(text,'正文');},
      async updateChronicle(previous,text){trace.push('chronicle');assert.equal(text,'正文');return {};},
      async storeReply(text){trace.push('regex');return text+'。';},
      cultivation:{protectPlayer(before,player){trace.push('protect');return player;}},
      completeReport(chat,reply){trace.push('report');assert.equal(reply.content,'正文。');}
    });
    const expected=[
      'parse:story','apply:story','parse:residence','apply:residence','parse:flame','apply:flame',
      'parse:summary','apply:summary','parse:battle','apply:battle','practice','chronicle','regex','protect','report'
    ];
    const skipped=paused==='atlas'?['apply:flame','chronicle']:paused==='residence'?['apply:residence']:[];
    assert.deepEqual(trace,expected.filter(step=>!skipped.includes(step)));
    assert.equal(result.chat.messages.at(-1).content,'正文。');
    if (paused==='residence') assert.deepEqual(result.player.residence,{kept:true});
    if (paused==='atlas') assert.equal(Object.hasOwn(result.player,'flameCase'),false);
  });
}
test('secondary processing checks cancellation before regex or publishing',async()=>{
  const {input,deps}=fixture(),controller=new AbortController();
  await assert.rejects(applyTurnEffects({...input,selection:{scripts:[{}]},signal:controller.signal,
    check(){controller.signal.throwIfAborted();}}, {...deps,
    async updateChronicle(previous,text,signal,id){
      assert.equal(signal,controller.signal);assert.equal(id,'request');
      controller.abort();return {};
    },storeReply:()=>assert.fail('late transform')}),{name:'AbortError'});
  assert.equal(input.working.messages.length,1);
});

test('injected modules operate on the candidate and protect it after reply transforms',async()=>{
  const {create}=require('../assets/js/turn-modules.js');
  const {input,deps}=fixture(), trace=[];
  const modules=create([{
    id:'example',
    parse:text=>({cleaned:text.replace('[token]',''), value:42}),
    settle(turn,parsed){
      trace.push('settle');
      turn.player.note=parsed.value;
      turn.chat.battle.status='declined';
      turn.notices.push(turn.source);
    },
    protect(turn){trace.push('protect');turn.player.protected=true;}
  }]);
  const result=await applyTurnEffects({...input,full:'正文[token]',selection:{scripts:[{}]}},{
    ...deps,modules,async storeReply(text){trace.push('regex');return text+'。';}
  });
  assert.deepEqual(trace,['settle','regex','protect']);
  assert.deepEqual(result.notices,['a|u']);
  assert.equal(result.chat.messages.at(-1).content,'正文。');
  assert.equal(result.chat.playerState.note,42);
  assert.equal(result.chat.playerState.protected,true);
  assert.equal(input.working.battle.status,'offered');
  assert.equal(input.before.player.note,undefined);
});

test('disabled battle and map controls are hidden even with a truncated map suggestion',async()=>{
  const {input,deps}=fixture();
  const full='前文<battle_updates>{"skills":[]}</battle_updates>后文<world_action>{"type":"travel"';
  const result=await applyTurnEffects({...input,full},{
    ...deps,enabled:()=>false,battleEnabled:false,
    battle:{...require('../assets/js/battle-core.js'),apply:()=>assert.fail('battle disabled')}
  });
  assert.equal(result.chat.messages.at(-1).content,'前文后文');
  assert.equal(result.chat.battle.status,'declined');
  assert.deepEqual(result.notices,[]);
});
