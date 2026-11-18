'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { ipAddress, next } = require('@vercel/functions');
const { createHandler } = require('../hosting/vercel-gate.cjs');

const origin = 'https://doupo.example';
const redisEndpoint = 'https://redis.example/';
const user = '444444444444444444';
const env = {
 DISCORD_PUBLIC_ORIGIN: origin,
 DISCORD_CLIENT_ID: '111111111111111111',
 DISCORD_CLIENT_SECRET: 'TEST-CLIENT-SECRET',
 UPSTASH_REDIS_REST_URL: redisEndpoint,
 UPSTASH_REDIS_REST_TOKEN: 'TEST-REDIS-TOKEN'
};

function fixture() {
 let time = Date.now(), member = true, redisOnline = true, memberChecks = 0;
 const values = new Map();
 const get = key => values.get(key)?.expires > time ? values.get(key).value : null;

 function redis(command, ...args) {
  const [key, value, condition, unit, ttl] = args;
  if (command === 'GET') return get(key);
  if (command === 'DEL') return Number(values.delete(key));
  if (command === 'SET') {
   const existing = get(key);
   if (condition === 'NX' && existing !== null || condition === 'XX' && existing === null) return null;
   const expires = unit === 'KEEPTTL' ? values.get(key).expires : time + (unit === 'EX' ? ttl * 1000 : ttl);
   values.set(key, { value, expires });
   return 'OK';
  }
  assert.equal(command, 'EVAL');
  if (value === 1) return get(condition) === unit ? Number(values.delete(condition)) : 0;
  assert.equal(value, 3);
  const [rateKey, stateKey, oldStateKey, state] = args.slice(2);
  const count = (get(rateKey) || 0) + 1;
  values.set(rateKey, { value: count, expires: count === 1 ? time + 60_000 : values.get(rateKey).expires });
  if (count > 10) return 0;
  values.delete(oldStateKey);
  values.set(stateKey, { value: state, expires: time + 600_000 });
  return 1;
 }

 async function fetcher(url, options) {
  if (url === redisEndpoint) {
   assert.equal(options.headers.Authorization, 'Bearer TEST-REDIS-TOKEN');
   if (!redisOnline) return new Response(null, { status: 503 });
   return Response.json({ result: redis(...JSON.parse(options.body)) });
  }
  if (url.endsWith('/token')) return Response.json({ access_token: 'TEST-DISCORD-TOKEN', token_type: 'Bearer', scope: 'identify guilds.members.read', expires_in: 3600 });
  if (url.endsWith('/users/@me')) return Response.json({ id: user });
  assert.match(url, /^https:\/\/discord\.com\/api\/v10\/users\/@me\/guilds\/\d+\/member$/);
  memberChecks++;
  return member ? Response.json({ user: { id: user }, roles: [] }) : new Response(null, { status: 404 });
 }

 const instance = (settings = env) => createHandler({ next, ipAddress, env: settings, fetcher, now: () => time });
 const request = (path, init) => new Request(new URL(path, origin), init);
 async function login(first, second) {
  const begin = await first(request('/auth/discord/login', { method: 'POST', headers: { Origin: origin } }));
  assert.equal(begin.status, 303);
  const state = new URL(begin.headers.get('location')).searchParams.get('state');
  const cookie = begin.headers.getSetCookie()[0];
  assert.match(cookie, /^__Host-doupo_discord_state=.*; HttpOnly; SameSite=Lax; Max-Age=600; Secure$/);
  const callback = request('/auth/discord/callback?code=test&state=' + state, { headers: { Cookie: cookie.split(';')[0] } });
  const completed = await second(callback);
  assert.equal(completed.status, 303);
  assert.equal(completed.headers.get('location'), '/');
  assert.equal(completed.headers.getSetCookie().length, 2);
  const session = completed.headers.getSetCookie()[1].split(';')[0];
  assert.match(session, /^__Host-doupo_discord_session=/);
  assert.doesNotMatch(JSON.stringify([...completed.headers]), /TEST-/);
  const replay = await first(callback);
  assert.equal(replay.headers.get('location'), '/auth/discord/failed?reason=session');
  return session;
 }

 return { instance, request, login, advance: ms => { time += ms; }, leave: () => { member = false; }, outage: () => { redisOnline = false; }, checks: () => memberChecks };
}

test('Vercel rejects anonymous direct assets, unauthorized hosts, and missing configuration', async () => {
 const { instance, request } = fixture(), gate = instance();
 for (const path of ['/', '/map.html', '/assets/js/tavern-core.js', '/assets/images/world/world-atlas.png']) {
  const denied = await gate(request(path, { method: 'HEAD' }));
  assert.equal(denied.status, 401);
  assert.equal(denied.headers.get('cache-control'), 'no-store');
  assert.equal(denied.headers.get('x-middleware-next'), null);
  assert.equal(await denied.text(), '');
 }
 assert.match(await (await gate(request('/', { headers: { Accept: 'text/html' } }))).text(), /使用 Discord 登录并验证/);
 assert.equal((await gate(request('https://other.example/assets/js/tavern-core.js'))).status, 403);
 assert.equal((await instance({})(request('/'))).status, 503);
});

test('OAuth callback and logout work across Vercel instances with the shared session store', async () => {
 const { instance, request, login } = fixture(), first = instance(), second = instance();
 const session = await login(first, second);
 const headers = { Cookie: session };
 const staticResponse = await first(request('/assets/js/tavern-core.js', { headers }));
 assert.equal(staticResponse.headers.get('x-middleware-next'), '1');
 assert.equal(staticResponse.headers.get('cache-control'), 'no-store');
 assert.equal((await first(request('/auth/discord/status', { headers }))).status, 200);
 const logout = await second(request('/auth/discord/logout', { method: 'POST', headers: { ...headers, Origin: origin } }));
 assert.equal(logout.status, 303);
 assert.equal((await first(request('/map.html', { headers }))).status, 401);
});

test('simultaneous asset requests recheck membership once across instances and Redis errors deny access', async () => {
 const { instance, request, login, advance, leave, outage, checks } = fixture();
 const first = instance(), second = instance(), session = await login(first, second);
 const headers = { Cookie: session };
 advance(300_001);
 const results = await Promise.all([first, second, second].map(gate => gate(request('/map.html', { headers }))));
 assert.ok(results.every(response => response.headers.get('x-middleware-next') === '1'));
 assert.equal(checks(), 2);
 leave();
 advance(300_001);
 assert.equal((await first(request('/map.html', { headers }))).status, 401);
 assert.equal((await second(request('/assets/js/tavern-core.js', { headers }))).status, 401);
 outage();
 const denied = await second(request('/map.html', { headers }));
 assert.equal(denied.status, 503);
 assert.equal(denied.headers.get('x-middleware-next'), null);
});
