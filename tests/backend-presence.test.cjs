'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {randomBytes, createHmac} = require('node:crypto');
const {createCounter, configurePresence, HEARTBEAT_PATH, HISTORY_PATH} = require('../tools/presence.cjs');
const {createHistory, historyFile} = require('../tools/presence-history.cjs');
const {createServer} = require('../tools/serve.cjs');
const {createGate} = require('../tools/discord-gate.cjs');
const {createMemoryStore} = require('../tools/discord-session-store.cjs');
const {policy} = require('../tools/discord-access.cjs');
const random = () => randomBytes(32).toString('base64url');

async function fixture(t, {enabled = true, protectedSite = true, fetcher, concurrent = false} = {}) {
  let at = 1_000_000, gate, calls = 0;
  const now = () => at, events = [], keys = [], secret = random();
  const counter = createCounter({now, history:createHistory({now})});
  if(!enabled) t.after(counter.close);
  const presence = enabled ? {secret, close:counter.close, history:counter.history, heartbeat(key) {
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
  const history = (date='',i=0,options={}) => fetch(origin + HISTORY_PATH + date, {
    method:'POST', ...options, headers:{Origin:origin, ...cookie(i), ...options.headers}
  });
  return {post,get,history,advance:ms => at+=ms,events,keys,origin,ids,secret,users,store,calls:() => calls};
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

test('history is read-only, private, uncached and confined to a single calendar date per query', async t => {
  for (const options of [{enabled:false}, {protectedSite:false}]) {
    assert.equal((await (await fixture(t,options)).history()).status,404);
  }
  const f = await fixture(t);
  const empty = await (await f.history()).json();
  assert.equal(empty.active,0);
  assert.equal(empty.record,null);
  assert.deepEqual(empty.hours,[]);
  for (const [query,i,options,status] of [
    ['',null,{},401],['',0,{method:'GET'},405],['',0,{headers:{Origin:'null'}},403],
    ['',0,{body:'1'},400],['?date=1970-01-01&date=1970-01-01',0,{},400],
    ['?x=1',0,{},400],['?date=1970-02-31',0,{},400],['?date=1970-01-02',0,{},400]
  ]) {
    const res=await f.history(query,i,options);
    assert.equal(res.status,status);
    assert.equal(res.headers.get('cache-control'),'no-store');
    assert.doesNotMatch(await res.text(),/active|hours|days|peakAt/);
  }
  assert.equal(f.keys.length,0);
  await f.post(0);
  await f.post(1);
  assert.equal((await (await f.history('',2)).json()).active,1);
  await f.post(2);
  const res=await f.history('?date=1970-01-01');
  assert.equal(res.status,200);
  assert.equal(res.headers.get('cache-control'),'no-store');
  assert.equal(res.headers.get('set-cookie'),null);
  const report=await res.json();
  assert.equal(report.active,2);
  assert.deepEqual(report.record,{peak:2,peakAt:1_000_000});
  assert.deepEqual(report.days,[{date:'1970-01-01',active:2,...report.record}]);
  assert.deepEqual(report.hours,[{hour:8,...report.record}]);
  assert.equal(f.keys.length,3);
  const text=JSON.stringify([report,f.events]);
  for (const value of [...f.keys,...f.ids,...f.users,f.secret,'SYNTHETIC','?date=']) assert.ok(!text.includes(value));
  f.advance(900_000);
  assert.equal((await f.history()).status,401);
});

test('Beijing day rollover, hourly highs, ties, 7-day windows and durable site-scoped active counts', t => {
  const fs=require('node:fs'), path=require('node:path'), os=require('node:os');
  const {DatabaseSync}=require('node:sqlite');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'doupo-history-'));
  const origin='https://game.invalid';
  const env={PRESENCE_ENABLED:'1',PRESENCE_HMAC_SECRET:random(),PRESENCE_DATA_DIR:dir};
  const file=historyFile({directory:dir, origin});
  assert.throws(()=>historyFile({directory:dir, root:dir, origin}));
  assert.throws(()=>historyFile({directory:'assets', origin}));
  let at=Date.parse('2028-02-29T23:59:30+08:00');
  const now=()=>at, start=at, a=random(), b=random(), c=random();
  let p=configurePresence(env,{origin,now});
  t.after(()=>{p.close(); fs.rmSync(dir,{recursive:true,force:true});});
  p.heartbeat(a);
  p.heartbeat(b);
  p.heartbeat(a);
  assert.equal(p.history().body.active,2);
  at+=30_000;
  assert.equal(p.history().body.active,0);
  p.heartbeat(a);
  let data=p.history().body;
  assert.equal(data.active,1);
  assert.equal(data.today,'2028-03-01');
  assert.equal(data.hours[0].hour,0);
  assert.equal(data.hours[0].peak,2); // 90-second online window crosses midnight.
  assert.equal(data.record.peakAt,start);
  at+=90_000;
  p.heartbeat(b);
  p.heartbeat(a);
  p.heartbeat(c);
  const peakAt=at;
  at+=90_000;
  p.heartbeat(c);
  assert.equal(p.history().body.active,3);
  p.close();
  const db=new DatabaseSync(file,{readOnly:true});
  const tags=db.prepare('SELECT date,tag FROM visitors').all();
  db.close();
  assert.equal(tags.length,3);
  assert.ok(tags.every(row=>row.date==='2028-03-01' && ![a,b,c].includes(Buffer.from(row.tag).toString('base64url'))));
  p=configurePresence(env,{origin,now});
  assert.equal(p.heartbeat(c).body.online,1);
  assert.equal(p.history().body.active,3);
  assert.equal(p.history().body.record.peak,3);
  at+=3_600_000;
  p.heartbeat(c);
  data=p.history().body;
  assert.deepEqual(data.hours.map(x=>[x.hour,x.peak]),[[0,3],[1,1]]);
  assert.equal(data.record.peakAt,peakAt);
  assert.equal(p.history('2028-02-30').status,400);
  assert.equal(p.history('2028-02-29').body.hours[0].hour,23);
  for(let i=0;i<10;i++) { at+=86_400_000; p.heartbeat(a); }
  assert.equal(p.history().body.days.length,7);
  assert.equal(p.history().body.days[6].date,'2028-03-05');
  assert.equal(p.history().body.since,'2028-02-29');
  assert.equal(p.history().body.record.peakAt,peakAt);
  assert.equal(p.history('2028-03-01').body.days[0].active,3);
  p.close();
  p=configurePresence(env,{origin:'https://another.invalid',now});
  assert.equal(p.history().body.record,null);
});

test('rejected pulses never write history and a temporary storage failure leaves live counts intact', t => {
  let at=0, fail=true;
  const now=()=>at, db=createHistory({now}), a=random(), b=random();
  const counter=createCounter({now,capacity:1,history:{...db,record(...args){
    if(fail) throw Error('Storage unavailable');
    db.record(...args);
  }}});
  t.after(counter.close);
  assert.equal(counter.heartbeat(a).body.online,1);
  assert.equal(counter.history().status,503);
  fail=false;
  at+=5000;
  counter.heartbeat(a);
  assert.equal(counter.history().body.active,1);
  assert.equal(counter.heartbeat(b).status,503);
  at+=90_000;
  counter.heartbeat(b);
  assert.equal(counter.history().body.active,2);
  assert.equal(counter.history().body.record.peak,1);
});
