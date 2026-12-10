'use strict';
// Dedicated test credentials only. Never uses application Redis or Discord secrets.
const {test}=require('node:test'),assert=require('node:assert/strict');
const {randomUUID,randomBytes}=require('node:crypto');
const {createRedisStore}=require('../../tools/discord-redis-store.cjs');
const url=process.env.REDIS_TEST_REST_URL,token=process.env.REDIS_TEST_REST_TOKEN;
test('real Redis: atomic OAuth, cross-instance revocation, expiry and refresh races', {skip:!url||!token,timeout:60000},async t=>{
 const namespace='doupo-backend-test:'+randomUUID(),options={url,token,namespace};
 const a=createRedisStore(options),b=createRedisStore(options),opaque=()=>randomBytes(32).toString('base64url'),ids=[];
 const session=()=>({version:1,token:'SYNTHETIC-TEST-TOKEN',userId:'444444444444444444',checked:Date.now(),expires:Date.now()+60000});
 try{
  await t.test('state is consumed once across instances',async()=>{
   const binding=opaque(),state=opaque();assert.equal(await a.start(binding,state,'','192.0.2.1',opaque()),true);
   const results=await Promise.all([a,b,a,b].map(store=>store.consume(binding,state)));assert.equal(results.filter(Boolean).length,1);
  });
  await t.test('logout is immediately visible to independent clients',async()=>{
   for(let i=0;i<5;i++){const id=opaque();ids.push(id);assert.equal(await a.setSession(id,session()),true);assert.ok(await b.getSession(id));await b.deleteSession(id);assert.equal(await a.getSession(id),undefined);}
  });
  await t.test('concurrent refresh cannot recreate a logged-out session',async()=>{
   const id=opaque();ids.push(id);await a.setSession(id,session());let release,entered;const began=new Promise(r=>entered=r);
   const refreshing=a.refreshSession(id,async()=>{const old=await a.getSession(id);entered();await new Promise(r=>release=r);return a.setSession(id,old,true);});
   refreshing.catch(()=>{});await began;
   try{await b.deleteSession(id);}finally{release();}
   assert.equal(await refreshing,false);assert.equal(await b.getSession(id),undefined);
  });
  await t.test('expired sessions cannot authenticate',async()=>{
   const id=opaque();ids.push(id);await a.setSession(id,{...session(),expires:Date.now()+250});await new Promise(r=>setTimeout(r,300));assert.equal(await b.getSession(id),undefined);
  });
  await t.test('failed lock owner releases the lease for another instance',async()=>{
   const id=opaque();await assert.rejects(a.refreshSession(id,async()=>{throw Error('Synthetic failure');}));assert.equal(await b.refreshSession(id,async()=>true),true);
  });
 }finally{for(const id of ids)await a.deleteSession(id);}
});
