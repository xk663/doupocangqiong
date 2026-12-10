'use strict';

const { createHash, randomUUID } = require('node:crypto');
const { AsyncLocalStorage } = require('node:async_hooks');
const { setTimeout: sleep } = require('node:timers/promises');
const { validSession } = require('./session-record.cjs');
const { emit, context } = require('./backend-observability.cjs');

const startLogin = `
local ip = tonumber(redis.call('GET', KEYS[1]) or '0')
local browser = tonumber(redis.call('GET', KEYS[2]) or '0')
if ip >= tonumber(ARGV[2]) or browser >= tonumber(ARGV[3]) then return 0 end
if redis.call('INCR', KEYS[1]) == 1 then redis.call('EXPIRE', KEYS[1], 60) end
if redis.call('INCR', KEYS[2]) == 1 then redis.call('EXPIRE', KEYS[2], 60) end
redis.call('DEL', KEYS[4])
redis.call('SET', KEYS[3], ARGV[1], 'EX', 600)
return 1`;
const removeIfEqual = `
if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) end
return 0`;
// EVAL (not EVAL_RO) executes on the Upstash primary. Replica GETs can be stale.
const primaryRead = "return redis.call('GET', KEYS[1])";
class StoreError extends Error {
 constructor(code = 'unavailable') { super('Discord session store unavailable'); this.code = code; }
}
function createRedisStore({ url, token, namespace, fetcher = fetch, now = Date.now, commandTimeoutMs = 3500, refreshTimeoutMs = 20000, pollMs = 100 }) {
 const endpoint = new URL(url);
 if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password || endpoint.pathname !== '/' || endpoint.search || endpoint.hash || typeof token !== 'string' || !token.trim()) throw new Error('Invalid Redis REST configuration');
 if (![commandTimeoutMs, refreshTimeoutMs, pollMs].every(x => Number.isFinite(x) && x > 0) || refreshTimeoutMs > 25000) throw new Error('Invalid Redis timeouts');
 const prefix = 'doupo:discord:' + createHash('sha256').update(namespace).digest('hex') + ':';
 const key = (kind, id) => prefix + kind + ':' + id;
 const pending = new Map(), budget = new AsyncLocalStorage();
 async function command(args, signalOverride) {
  const signal = signalOverride || AbortSignal.any([AbortSignal.timeout(commandTimeoutMs), ...[budget.getStore(),context.getStore()?.authSignal].filter(Boolean)]);
  const started = performance.now();
  try {
   signal.throwIfAborted();
   const response = await fetcher(endpoint.href, { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(args), cache: 'no-store', redirect: 'error', signal });
   if (!response.ok) throw new StoreError();
   const reply = await response.json();
   signal.throwIfAborted();
   if (!reply || !Object.hasOwn(reply, 'result') || reply.error) throw new StoreError();
   return reply.result;
  } catch {
   const reason = signal.aborted ? 'timeout' : 'upstream';
   emit('redis-failed', { reason });throw new StoreError(reason);
  } finally { emit('redis-command', { durationMs: performance.now() - started }); }
 }
 async function refreshWithLease(id, refresh) {
  const lock = key('refresh', id), owner = randomUUID(), signal = AbortSignal.timeout(refreshTimeoutMs), started = performance.now();
  let acquired = false;
  try {
   return await budget.run(signal, async () => {
    while (!signal.aborted) {
     if (await command(['SET', lock, owner, 'NX', 'EX', 30]) === 'OK') {
      acquired = true;emit('refresh-wait', { durationMs: performance.now() - started });return await refresh(signal);
     }
     await sleep(pollMs + Math.floor(Math.random() * pollMs), undefined, { signal });
    }
    throw new StoreError('timeout');
   });
  } catch (error) { throw error instanceof StoreError ? error : new StoreError(signal.aborted ? 'timeout' : 'unavailable'); }
  finally { if (acquired) await command(['EVAL', removeIfEqual, 1, lock, owner], AbortSignal.timeout(1000)).catch(() => {}); }
 }
 return {
  async start(binding, state, previous, address, browser = '', limits = { ip: 10, browser: 5 }) {
   const addressKey = createHash('sha256').update(address).digest('hex');
   return await command(['EVAL', startLogin, 4, key('rate', addressKey), key('browser', browser || binding), key('state', binding), key('state', previous), state, limits.ip, limits.browser]) === 1;
  },
  async consume(binding, state) { return await command(['EVAL', removeIfEqual, 1, key('state', binding), state]) === 1; },
  async getSession(id) {
   const value = await command(['EVAL', primaryRead, 1, key('session', id)]);
   if (value === null) return undefined;
   let session;
   try { if (typeof value === 'string' && value.length <= 8192) session = JSON.parse(value); } catch {}
   if (!validSession(session, now())) {
    await command(['EVAL', removeIfEqual, 1, key('session', id), value]);
    emit('session-invalid', { reason: 'invalid-record' });return undefined;
   }
   return session;
  },
  async setSession(id, session, refresh = false) {
   if (!validSession(session, now())) return false;
   const options = refresh ? ['XX', 'KEEPTTL'] : ['NX', 'PX', session.expires - now()];
   return await command(['SET', key('session', id), JSON.stringify({ ...session, version: 1 }), ...options]) === 'OK';
  },
  deleteSession: id => command(['DEL', key('session', id)]),
  async refreshSession(id, refresh) {
   if (!pending.has(id)) pending.set(id, refreshWithLease(id, refresh).finally(() => pending.delete(id)));
   return pending.get(id);
  }
 };
}
module.exports = { createRedisStore, StoreError };
