'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {randomBytes, createHmac} = require('node:crypto');
const {createCounter, configurePresence, HEARTBEAT_PATH} = require('../tools/presence.cjs');
const {createServer} = require('../tools/serve.cjs');
const {createGate} = require('../tools/discord-gate.cjs');
const {createMemoryStore} = require('../tools/discord-session-store.cjs');
const {policy} = require('../tools/discord-access.cjs');
const random = () => randomBytes(32).toString('base64url');

async function fixture(t, {enabled = true, protectedSite = true, fetcher, concurrent = false} = {}) {
  let at = 1_000_000, gate, calls = 0;
  const now = () => at, events = [], keys = [], secret = random();
  const counter = createCounter({now});
  t.after(counter.close);
  const presence = enabled ? {secret, close:counter.close, heartbeat(key) {
    keys.push(key);
    return counter.heartbeat(key);
  }} : undefined;
  const server = createServer({presence, gate:protectedSite ? (...args) => gate(...args) : undefined,
    enableRelay:false, onDiagnostic:e => events.push(e)});
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  t.after(async () => {server.closeAllConnections(); await new Promise(resolve => server.close(resolve));});
  const origin = 'http://127.0.0.1:' + server.address().port;
  const store = createMemoryStore(now), ids = [random(),random(),random()];
  const users = ['4'.repeat(18),'4'.repeat(18),'5'.repeat(18)];
  ids.forEach((id,i) => store.setSession(id, {token:'SYNTHETIC-TOKEN', userId:users[i], checked:at, expires:at+900_000}));
  if (concurrent) store.refreshSession = async (id, refresh) => {
    store.setSession(id, {...store.getSession(id), checked:at}, true);
    return refresh();
  };
  gate = createGate({origin, now, store, clientId:'1'.repeat(18), clientSecret:'SYNTHETIC',
    requirements:policy({guildId:'2'.repeat(18)}), fetcher:async () => {
      calls++;
      return fetcher ? fetcher() : Response.json({user:{id:users[0]},roles:[]});
    }});
  const cookie = i => i === null ? {} : {Cookie:'doupo_discord_session='+ids[i]};
  const post = (i=0, options={}) => fetch(origin + HEARTBEAT_PATH + (options.query || ''), {
    method:'POST', ...options, headers:{Origin:origin, ...cookie(i), ...options.headers}
  });
  const get = (path, encoding='identity') => fetch(origin+path,{headers:{...cookie(0),'Accept-Encoding':encoding}});
  return {post,get,advance:ms => at+=ms,events,keys,origin,ids,secret,users,store,calls:() => calls};
}

test('presence is opt-in and never enabled without a gate, including compressed home pages', async t => {
  assert.equal(configurePresence({}), undefined);
  assert.throws(() => configurePresence({PRESENCE_ENABLED:'1',PRESENCE_HMAC_SECRET:'short'}));
  const key=random();
  assert.throws(() => configurePresence({PRESENCE_ENABLED:'1',PRESENCE_HMAC_SECRET:key,DISCORD_CLIENT_SECRET:key}));
  const configured=configurePresence({PRESENCE_ENABLED:'1',PRESENCE_HMAC_SECRET:key});
  configured.close();
  for (const [enabled,protectedSite] of [[false,true],[true,false],[true,true]]) {
    const f = await fixture(t,{enabled,protectedSite});
    const marked=enabled && protectedSite;
    for (const encoding of ['br','gzip','identity']) {
      const r=await f.get(encoding==='br' ? '/' : '/index.html',encoding);
      assert.equal(r.headers.get('cache-control'),'no-store');
      const html=await r.text();
      assert.ok(html.includes('name="doupo-presence" content="'+Number(marked)+'"'));
      assert.ok(!html.includes(f.secret));
    }
    assert.doesNotMatch(await (await f.get('/map.html')).text(), /doupo-presence|presence\.js/);
    if (!marked) assert.equal((await f.post()).status,404);
    assert.deepEqual(f.keys,[]);
  }
});

test('same user across two devices counts once, another user on the same address counts twice, exactly 90s expires', async t => {
  const f=await fixture(t);
  for (const [i,online,advance] of [[0,1,0],[1,1,10_000],[2,2,0],[0,2,89_999],[1,1,1]]) {
    const asOf=f.advance(advance);
    const r=await f.post(i);
    assert.equal(r.status,200);
    assert.equal(r.headers.get('cache-control'),'no-store');
    assert.equal(r.headers.get('set-cookie'),null);
    assert.deepEqual(await r.json(),{online,asOf,nextHeartbeatSeconds:30});
  }
  assert.equal(f.keys[0],f.keys[1]);
  assert.notEqual(f.keys[0],f.keys[2]);
  assert.equal(f.keys[0],createHmac('sha256',f.secret).update('presence:v1|'+f.origin+'|'+f.users[0]).digest('base64url'));
  assert.equal(f.calls(),0);
  assert.equal(f.events.filter(e => e.route==='presence' && e.status===200).length,5);
  const logs=JSON.stringify(f.events);
  assert.doesNotMatch(logs,/activeConnections|rssBytes|bytes/);
  for (const value of [...f.users,...f.keys,...f.ids,f.origin,f.secret,'SYNTHETIC','127.0.0.1','/api/','cookie']) assert.ok(!logs.includes(value));
});

test('presence rejects anonymous, wrong method, missing or foreign origin, query and body before counting', async t => {
  const f=await fixture(t);
  const missing=await fetch(f.origin+HEARTBEAT_PATH,{method:'POST',headers:{Cookie:'doupo_discord_session='+f.ids[0]}});
  assert.equal(missing.status,403);
  for(const [i,status,options] of [[null,401,{}],[0,405,{method:'GET'}],[0,405,{method:'OPTIONS'}],
    [0,403,{headers:{Origin:'null'}}],[0,403,{headers:{Origin:'https://foreign.invalid'}}],
    [0,400,{body:'SYNTHETIC'}],[0,400,{query:'?test=SYNTHETIC'}]]) {
    const r=await f.post(i,options);
    assert.equal(r.status,status);
    assert.equal(r.headers.get('access-control-allow-origin'),null);
    assert.equal(r.headers.get('cache-control'),'no-store');
    assert.equal(r.headers.get('set-cookie'),null);
    assert.doesNotMatch(await r.text(),/online|SYNTHETIC/);
  }
  assert.deepEqual(f.keys,[]);
  assert.doesNotMatch(JSON.stringify(f.events),/SYNTHETIC/);
});

test('authorized account survives recheck and lease races, with no session extension or cookie writes', async t => {
  for (const concurrent of [true,false]) {
    const f=await fixture(t,{concurrent});
    await f.post();
    const expires=f.store.getSession(f.ids[0]).expires;
    f.advance(300_000);
    const replies=await Promise.all([f.post(), f.post()]);
    assert.equal(f.calls(),concurrent?0:1);
    for(const r of replies) {
      assert.equal(r.status,200);
      assert.equal((await r.json()).online,1);
      assert.equal(r.headers.get('set-cookie'),null);
    }
    assert.equal(new Set(f.keys).size,1);
    assert.equal(f.store.getSession(f.ids[0]).expires,expires);
    f.advance(600_000);
    const expired=await f.post();
    assert.equal(expired.status,401);
    assert.equal(expired.headers.get('set-cookie'),null);
    assert.equal(f.keys.length,3);
  }
});

test('temporary authorization failures and lost eligibility never reach the counter', async t => {
  for(const [upstream,status] of [[429,503],[500,503],[404,403]]) {
    const f=await fixture(t,{fetcher:() => new Response(null,{status:upstream})});
    f.advance(300_000);
    const r=await f.post();
    assert.equal(r.status,status);
    assert.equal(r.headers.get('set-cookie'),null);
    if(status===403) assert.deepEqual(await r.json(),{error:'Authorization required'});
    if(status===503) assert.ok(Number(r.headers.get('retry-after'))>0);
    assert.deepEqual(f.keys,[]);
  }
});

test('per-account burst limit is shared across devices and bounded capacity recovers on expiry or restart', async t => {
  const f=await fixture(t);
  for(let i=0;i<6;i++) assert.equal((await f.post(i%2)).status,200);
  const limited=await f.post(1);
  assert.equal(limited.status,429);
  assert.equal(limited.headers.get('retry-after'),'2');
  assert.equal((await f.post(2)).status,200);
  f.advance(2000);
  assert.equal((await f.post(0)).status,200);
  let at=0;
  const counter=createCounter({capacity:1,now:()=>at});
  t.after(counter.close);
  assert.throws(()=>counter.heartbeat('raw'));
  assert.equal(counter.heartbeat(random()).body.online,1);
  assert.equal(counter.heartbeat(random()).status,503);
  at=90_000;
  assert.equal(counter.heartbeat(random()).body.online,1);
  counter.close();
  assert.equal(counter.heartbeat(random()).body.online,1);
});
