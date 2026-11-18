'use strict';

const { createHash, randomUUID } = require('node:crypto');
const { setTimeout: sleep } = require('node:timers/promises');

const startLogin = `
local attempts = redis.call('INCR', KEYS[1])
if attempts == 1 then redis.call('EXPIRE', KEYS[1], 60) end
if attempts > 10 then return 0 end
redis.call('DEL', KEYS[3])
redis.call('SET', KEYS[2], ARGV[1], 'EX', 600)
return 1`;

const removeIfEqual = `
if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) end
return 0`;

function createRedisStore({ url, token, namespace, fetcher = fetch, now = Date.now }) {
 const endpoint = new URL(url);
 if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password || endpoint.pathname !== '/' || endpoint.search || endpoint.hash || !token) {
  throw new Error('Invalid Redis REST configuration');
 }
 const prefix = 'doupo:discord:' + createHash('sha256').update(namespace).digest('hex') + ':';
 const key = (kind, id) => prefix + kind + ':' + id;
 const pending = new Map();

 async function command(...args) {
  const response = await fetcher(endpoint.href, {
   method: 'POST',
   headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
   body: JSON.stringify(args),
   cache: 'no-store',
   redirect: 'error',
   signal: AbortSignal.timeout(3500)
  });
  if (!response.ok) throw new Error('Discord session store unavailable');
  const reply = await response.json();
  if (!Object.hasOwn(reply, 'result') || reply.error) throw new Error('Discord session store command failed');
  return reply.result;
 }

 async function refreshWithLease(id, refresh) {
  const lock = key('refresh', id), owner = randomUUID();
  const deadline = performance.now() + 14_000;
  while (performance.now() < deadline) {
   if (await command('SET', lock, owner, 'NX', 'EX', 30) === 'OK') {
    try { return await refresh(); }
    finally { await command('EVAL', removeIfEqual, 1, lock, owner).catch(() => {}); }
   }
   await sleep(500);
  }
  throw new Error('Discord session refresh unavailable');
 }

 return {
  async start(binding, state, previous, address) {
   const addressKey = createHash('sha256').update(address).digest('hex');
   return await command('EVAL', startLogin, 3, key('rate', addressKey), key('state', binding), key('state', previous), state) === 1;
  },
  async consume(binding, state) {
   return await command('EVAL', removeIfEqual, 1, key('state', binding), state) === 1;
  },
  async getSession(id) {
   const value = await command('GET', key('session', id));
   return value === null ? undefined : JSON.parse(value);
  },
  async setSession(id, session, refresh = false) {
   const ttl = session.expires - now();
   if (ttl <= 0) return false;
   // XX prevents a refresh in flight from recreating a session after logout.
   const options = refresh ? ['XX', 'KEEPTTL'] : ['NX', 'PX', ttl];
   return await command('SET', key('session', id), JSON.stringify(session), ...options) === 'OK';
  },
  deleteSession: id => command('DEL', key('session', id)),
  async refreshSession(id, refresh) {
   if (!pending.has(id)) pending.set(id, refreshWithLease(id, refresh).finally(() => pending.delete(id)));
   return pending.get(id);
  }
 };
}

module.exports = { createRedisStore };
