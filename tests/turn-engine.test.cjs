const test = require('node:test');
const assert = require('node:assert/strict');
const {createTurnEngine} = require('../assets/js/turn-engine.js');
const core = require('../assets/js/tavern-core.js');

const command = {chatId:'a',content:'观察'};
test('engine and settlement run together without DOM, database or game globals',async()=>{
  const {applyTurnEffects}=require('../assets/js/turn-effects.js');
  const f=fixture(), outputs=[];
  f.deps.applyEffects=input=>applyTurnEffects(input,{
    core, id:f.deps.id, now:f.deps.now, message:f.deps.message, enabled:()=>false,
    parseUpstore:cleaned=>({cleaned,operations:[]}),
    extractVariables:cleanedText=>({cleanedText,updates:{}}),
    mergeVariables:(a,b)=>({...a,...b})
  });
  const persist=f.deps.commit;
  f.deps.commit=async proposal=>{outputs.push(proposal.chat);return persist(proposal);};
  assert.equal((await f.engine.run(command)).status,'committed');
  const [chat]=outputs;
  assert.deepEqual(chat.messages.map(row=>row.content),['观察','正文']);
  assert.deepEqual(chat.playerState,{name:'甲'});
  assert.deepEqual(chat.messages[0].turnBefore,chat.messages[1].turnBefore);
  assert.deepEqual(f.writes,['user','reply']);
});

function fixture() {
  let serial = 0, current = true, revision = 0, callbacks;
  const events = [], writes = [], signals = [];
  const chat = {id:'a',messages:[]};
  const deps = {
    id:()=>String(++serial), now:()=>100, clone:core.clone, abortError:core.abortError,
    message:(role,content)=>({role,content,id:'u'}),
    isCurrent:()=>current, stamp:()=>revision, capture:()=>({chat,player:{name:'甲'}}),
    ensureConversation:async(cmd,signal)=>{signals.push(signal);},
    async saveInput(row,check,signal){signals.push(signal);check();writes.push('user');},
    async prepare({generationType,working}) {
      assert.equal(working.loreSeed,'u');
      return {selection:{},result:{},generationType};
    },
    async generate(prepared,{signal,onResponse}){
      signals.push(signal);callbacks=onResponse;
      onResponse('chunk','正文');
      return '正文';
    },
    async applyEffects({working,full,signal}){
      signals.push(signal);
      working.messages.push({role:'assistant',content:full});
      return {player:{},chat:working,openWorldState:{},notices:[]};
    },
    async commit({chat,check,signal}){
      signals.push(signal);check();
      assert.deepEqual(chat.messages.map(m=>m.role),['user','assistant']);
      assert.equal(Object.hasOwn(chat,'loreSeed'),false);
      writes.push('reply');return {committed:true,mirrored:false};
    },
    emit:event=>events.push(event)
  };
  return {deps,events,writes,signals,engine:createTurnEngine(deps),
    switchChat(){current=false;}, mutate(){revision++;}, late:()=>callbacks('chunk','迟到')};
}
test('headless turn uses one signal and returns durable success despite a missing mirror',async()=>{
  const f=fixture();
  assert.deepEqual(await f.engine.run(command),{
    status:'committed',phase:'save',inputSaved:true,committed:true,mirrored:false});
  assert.deepEqual(f.writes,['user','reply']);
  assert.equal(f.signals.length,5);
  assert.equal(new Set(f.signals).size,1);
  f.late();
  assert.deepEqual(f.events.map(e=>e.type),['start','inputSaved','prepared','chunk','complete','committed','finish']);
  assert.ok(f.events.every(e=>e.chatId==='a'&&e.requestId==='1'));
  assert.equal(f.engine.isBusy(),false);
});

for (const step of ['ensureConversation','storeInput','saveInput','prepare','generate','applyEffects','commit']) {
  test('cancel while waiting on '+step+' fences late writes and rejects a second turn',async()=>{
    const f=fixture(), gate=Promise.withResolvers(), entered=Promise.withResolvers();
    const original=f.deps[step] || (value=>value);
    f.deps[step]=async(...args)=>{entered.resolve();await gate.promise;return original(...args);};
    const job=f.engine.run(command);
    await entered.promise;
    f.engine.stop();
    assert.equal(f.engine.isBusy(),true);
    assert.equal((await f.engine.run(command)).status,'busy');
    gate.resolve();
    const outcome=await job;
    assert.equal(outcome.status,'cancelled');
    assert.equal(outcome.committed,false);
    const saved=!['ensureConversation','storeInput','saveInput'].includes(step);
    assert.deepEqual(f.writes,saved?['user']:[]);
    assert.equal(outcome.inputSaved,saved);
    assert.equal(f.engine.isBusy(),false);
    assert.equal(f.events.at(-1).type,'finish');
  });
}
for(const change of ['switchChat','mutate']){
  test('ignore a delayed reply after '+change,async()=>{
    const f=fixture(), gate=Promise.withResolvers(), entered=Promise.withResolvers();
    f.deps.generate=async()=>{entered.resolve();return gate.promise;};
    const job=f.engine.run(command);
    await entered.promise;f[change]();gate.resolve('过去的回复');
    assert.equal((await job).committed,false);
    assert.deepEqual(f.writes,['user']);
    assert.ok(!f.events.some(e=>e.type==='committed'));
    assert.equal(f.engine.isBusy(),false);
  });
}
test('a failed reply write can be replayed without saving another input',async()=>{
  const f=fixture(), persist=f.deps.commit;
  let input;
  f.deps.saveInput=async row=>{input=core.clone(row);f.writes.push('user');};
  f.deps.commit=async()=>{throw Error('quota');};
  assert.equal((await f.engine.run(command)).status,'failed');
  f.deps.commit=persist;
  f.deps.capture=()=>({chat:input,player:{}});
  f.deps.replay=core.regeneration;
  const next=await f.engine.run({...command,regenerate:true});
  assert.equal(next.status,'committed');
  assert.deepEqual(f.writes,['user','reply']);
});
test('cleanup rendering errors release the engine without changing the durable result',async()=>{
  const f=fixture(),errors=[];
  f.deps.emit=e=>{if(e.type==='finish')throw Error('render failed');};
  f.deps.onDisplayError=(error,request)=>errors.push([error.message,request.committed]);
  assert.equal((await f.engine.run(command)).status,'committed');
  assert.deepEqual(errors,[['render failed',true]]);
  assert.equal(f.engine.isBusy(),false);
});
test('a post-commit rendering error does not enter the failure or retry path',async()=>{
  const f=fixture();
  f.deps.emit=event=>{
    if(event.type==='committed')throw Error('display error');
    f.events.push(event);
  };
  assert.equal((await f.engine.run(command)).committed,true);
  assert.deepEqual(f.events.slice(-2).map(e=>e.type),['displayError','finish']);
  assert.equal(f.engine.isBusy(),false);
});
