'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {createRedisStore}=require('../tools/discord-redis-store.cjs');
const {context,requestContext,emit,finish}=require('../tools/backend-observability.cjs');
const record=()=>({version:1,userId:'444444444444444444',token:'SYNTHETIC',checked:Date.now(),expires:Date.now()+600000});
function fixture(){
 const values=new Map(),calls=[];
 const get=key=>{const row=values.get(key);return row&&row.expires>Date.now()?row.value:null;};
 const fetcher=async(url,{body,signal})=>{
  signal.throwIfAborted();const [command,...args]=JSON.parse(body);calls.push([command,...args]);let result;
  if(command==='GET')throw Error('Replica read forbidden');
  if(command==='SET'){
   const[k,v,condition,unit,ttl]=args,exists=get(k)!==null;
   result=(condition==='NX'&&exists)||(condition==='XX'&&!exists)?null:'OK';
   if(result)values.set(k,{value:v,expires:unit==='KEEPTTL'?values.get(k).expires:Date.now()+ttl*(unit==='EX'?1000:1)});
  }else if(command==='DEL')result=Number(values.delete(args[0]));
  else if(command==='EVAL'){
   const[script,num,key,expected]=args;
   if(num!==1)throw Error('Unexpected script');
   if(script.trim()==="return redis.call('GET', KEYS[1])")result=get(key);
   else result=get(key)===expected?Number(values.delete(key)):0;
  }else throw Error('Unsupported command');
  return Response.json({result});
 };
 return{values,calls,store:(options={})=>createRedisStore({url:'https://redis.example',token:'SYNTHETIC',namespace:'test',fetcher,pollMs:5,...options})};
}
test('session reads use the primary; malformed JSON is conditionally removed',async()=>{
 const f=fixture(),a=f.store(),b=f.store();await a.setSession('id',record());assert.ok(await b.getSession('id'));assert.equal(f.calls.some(x=>x[0]==='GET'),false);
 const key=[...f.values.keys()].find(x=>x.endsWith(':session:id'));
 f.values.set(key,{value:'{broken',expires:Date.now()+60000});assert.equal(await b.getSession('id'),undefined);assert.equal(f.values.has(key),false);
 for(const value of ['{}','[]','null','"text"']){f.values.set(key,{value,expires:Date.now()+60000});assert.equal(await a.getSession('id'),undefined);}
});
test('two instances serialize refresh and logout prevents session recreation',async()=>{
 const f=fixture(),a=f.store(),b=f.store();await a.setSession('id',record());let inside=0,maximum=0;
 await Promise.all([a,b].map(store=>store.refreshSession('id',async signal=>{inside++;maximum=Math.max(maximum,inside);await new Promise(r=>setTimeout(r,20));signal.throwIfAborted();inside--;})));assert.equal(maximum,1);
 let release,entered;const began=new Promise(r=>entered=r);
 const refresh=a.refreshSession('id',async()=>{const old=await a.getSession('id');entered();await new Promise(r=>release=r);return a.setSession('id',old,true);});
 await began;await b.deleteSession('id');release();assert.equal(await refresh,false);assert.equal(await a.getSession('id'),undefined);
});
test('lock owner failure releases its lock, and contention has a total deadline',async()=>{
 const f=fixture(),a=f.store({refreshTimeoutMs:70});
 await assert.rejects(a.refreshSession('id',async()=>{throw Error('synthetic failure');}));
 assert.equal(await a.refreshSession('id',async()=>42),42);
 const lock=f.calls.find(x=>x[0]==='SET'&&x[1].includes(':refresh:'))[1];f.values.set(lock,{value:'other-owner',expires:Date.now()+60000});
 const start=performance.now();await assert.rejects(a.refreshSession('id',async()=>{throw Error('Must not run');}),e=>e.code==='timeout');assert.ok(performance.now()-start<500);
});
test('Redis network timeout exposes only classified errors',async()=>{
 const store=createRedisStore({url:'https://redis.example',token:'DO-NOT-LOG',namespace:'test',commandTimeoutMs:40,fetcher:async(url,{signal})=>new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('unexpected long wait')),1000);signal.addEventListener('abort',()=>{clearTimeout(timer);reject(Error('SENSITIVE provider failure'));},{once:true});})});
 await assert.rejects(store.getSession('id'),e=>e.code==='timeout'&&!/SENSITIVE|DO-NOT-LOG/.test(e.message));
});
test('request diagnostics retain correlation and counts without user-controlled fields',()=>{
 const events=[],ctx=requestContext('/auth/discord/callback?code=SECRET',e=>events.push(e));
 context.run(ctx,()=>{emit('redis-command',{durationMs:3,token:'SECRET'});emit('redis-failed',{reason:'upstream',body:'SECRET'});emit('request',{reason:'SECRET',cookie:'SECRET'});});finish(ctx,503,{rssBytes:100});
 assert.equal(events.at(-1).redisCommands,1);assert.equal(events.at(-1).route,'auth');assert.ok(events.every(x=>x.requestId===ctx.id));assert.doesNotMatch(JSON.stringify(events),/SECRET|callback\?/);
});
