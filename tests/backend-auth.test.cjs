'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {randomBytes}=require('node:crypto');
const {createGate}=require('../tools/discord-gate.cjs');
const {createMemoryStore}=require('../tools/discord-session-store.cjs');
const {validSession}=require('../tools/session-record.cjs');
const {clientAddress,trustedProxyConfiguration}=require('../tools/client-address.cjs');
const access=require('../tools/discord-access.cjs');
const origin='http://127.0.0.1:8090',id=()=>randomBytes(32).toString('base64url');
const config={origin,clientId:'111111111111111111',clientSecret:'SYNTHETIC',requirements:access.policy({guildId:'1134557553011998840'}),onDiagnostic:()=>{}};
function response(){return {status:200,headers:{},setHeader(k,v){this.headers[k.toLowerCase()]=v;},writeHead(s,h){this.status=s;for(const[k,v]of Object.entries(h))this.setHeader(k,v);},end(v){this.body=v;}};}
async function request(gate,{sid,pathname='/auth/discord/status',method='GET',headers={},ip='127.0.0.1'}={}){const res=response();await gate({method,headers:{...(sid?{cookie:'doupo_discord_session='+sid}:{}),...headers},socket:{remoteAddress:ip}},res,new URL(pathname,origin));return res;}
const record=time=>({version:1,token:'SYNTHETIC-TOKEN',userId:'444444444444444444',expires:time+600000,checked:time-300001});

test('malformed session records never authenticate, including raw store adapters',async()=>{
 const time=1_000_000;
 for(const value of [{},[],null,'text',Object.create(record(time)),{...record(time),checked:undefined},{...record(time),expires:'never'},{...record(time),expires:time},{...record(time),checked:NaN},{...record(time),userId:'bad'},{...record(time),token:''},{...record(time),version:99},{...record(time),retryAt:Infinity}]){
  let removed=0;
  const gate=createGate({...config,now:()=>time,store:{getSession:()=>value,deleteSession:()=>{removed++;}},fetcher:()=>{throw Error('Unexpected provider call');}});
  assert.equal((await request(gate,{sid:id()})).status,401);
  assert.equal(validSession(value,time),false);
 }
 assert.equal(validSession(record(time),time),true);
 assert.equal(validSession({...record(time),version:undefined},time),true);
});
test('parallel protected resources share one session read without weakening revocation',async()=>{
 const time=1_000_000,sid=id(),raw=createMemoryStore(()=>time);raw.setSession(sid,{...record(time),checked:time});let reads=0,release;
 const firstRead=new Promise(resolve=>{release=resolve;});
 let startedResolve;const firstStarted=new Promise(resolve=>{startedResolve=resolve;});
 const store={...raw,getSession:async key=>{reads++;if(reads===1){startedResolve();await firstRead;}return raw.getSession(key);}};
 const gate=createGate({...config,now:()=>time,store});
 const requests=Array.from({length:40},()=>request(gate,{sid,pathname:'/assets/js/app.js'}));
 await firstStarted;release();
 const results=await Promise.all(requests);
 assert.equal(reads,1);assert.ok(results.every(result=>result.status===200));
 await store.deleteSession(sid);
 const denied=await request(gate,{sid,pathname:'/assets/js/app.js'});
 assert.equal(denied.status,401);
});
test('provider failures retain sessions, share cooldown, and recover without OAuth',async()=>{
 for(const failure of [429,503,0]){
  let time=1_000_000,status=failure,calls=0;
  const sid=id(),store=createMemoryStore(()=>time);store.setSession(sid,record(time));
  const gate=createGate({...config,now:()=>time,store,fetcher:async()=>{calls++;if(status===0)throw Error('synthetic outage');return status===200?Response.json({user:{id:'444444444444444444'},roles:[]}):Response.json({retry_after:7},{status,headers:{'Retry-After':'7'}});}});
  const first=await request(gate,{sid,pathname:'/assets/js/a.js'});
  assert.equal(first.status,503);assert.equal(first.headers['set-cookie'],undefined);assert.ok(store.getSession(sid));
  assert.equal(first.headers['retry-after'],failure===429?'7':'5');
  await Promise.all(Array.from({length:20},()=>request(gate,{sid})));assert.equal(calls,1);
  time+=8000;status=200;
  const recovered=await request(gate,{sid});assert.equal(recovered.status,200);assert.equal(calls,2);assert.equal(store.getSession(sid).retryAt,undefined);
 }
});
test('definitive membership loss revokes the session; concurrent logout cannot resurrect it',async()=>{
 const time=1_000_000,sid=id(),store=createMemoryStore(()=>time);store.setSession(sid,record(time));
 const gate=createGate({...config,now:()=>time,store,fetcher:async()=>new Response(null,{status:404})});
 assert.equal((await request(gate,{sid})).status,403);assert.equal(store.getSession(sid),undefined);assert.equal((await request(gate,{sid})).status,401);
 store.setSession(sid,record(time));let resolve,entered;const began=new Promise(r=>entered=r);
 const racing=createGate({...config,now:()=>time,store,fetcher:()=>{entered();return new Promise(r=>resolve=r);}});
 const check=request(racing,{sid});await began;await store.deleteSession(sid);resolve(Response.json({user:{id:'444444444444444444'},roles:[]}));
 assert.equal((await check).status,401);assert.equal(store.getSession(sid),undefined);
});
test('trusted proxies identify clients without trusting spoofed leftmost hops',async()=>{
 const req=(peer,forwarded)=>({socket:{remoteAddress:peer},headers:{'x-forwarded-for':forwarded}});
 assert.equal(clientAddress(req('198.51.100.1','192.0.2.9'),['127.0.0.1']),'198.51.100.1');
 assert.equal(clientAddress(req('127.0.0.1','192.0.2.9, 198.51.100.1'),['127.0.0.1']),'198.51.100.1');
 assert.equal(clientAddress(req('127.0.0.1','bad'),['127.0.0.1']),'');
 assert.throws(()=>trustedProxyConfiguration('*'));
 const gate=createGate({...config,trustedProxies:['127.0.0.1']});
 for(let i=0;i<70;i++)assert.equal((await request(gate,{method:'POST',pathname:'/auth/discord/login',headers:{origin,'x-forwarded-for':'192.0.2.'+(i+1)}})).status,303);
 const first=await request(gate,{method:'POST',pathname:'/auth/discord/login',headers:{origin,'x-forwarded-for':'198.51.100.1'}});
 const cookie=first.headers['set-cookie'].find(x=>x.startsWith('doupo_discord_client=')).split(';')[0];
 for(let i=0;i<4;i++)assert.equal((await request(gate,{method:'POST',pathname:'/auth/discord/login',headers:{origin,cookie,'x-forwarded-for':'198.51.100.1'}})).status,303);
 const limited=await request(gate,{method:'POST',pathname:'/auth/discord/login',headers:{origin,cookie,'x-forwarded-for':'198.51.100.1'}});
 assert.equal(limited.status,429);assert.equal(limited.headers['retry-after'],'60');
});
test('Discord retry delays honor documented fields and remain bounded',async()=>{
 for(const [header,body,expected]of [['2.1',{},3],[null,{retry_after:12.3},13],['999999',{},300],['bad',{},5]]){
  const result=await access.verify({accessToken:'SYNTHETIC',requirements:config.requirements,fetcher:async()=>Response.json(body,{status:429,headers:header?{'Retry-After':header}:{}})});
  assert.equal(result.retryAfter,expected);
 }
});
