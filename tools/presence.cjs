'use strict';

const WINDOW_MS = 90_000;
const HEARTBEAT_PATH = '/api/presence/heartbeat';

// Ordered by last accepted heartbeat. The rate limit is also a timestamp, never a request log.
function createCounter({now = Date.now, capacity = 100_000} = {}) {
  const seen = new Map();
  function prune(at) {
    // Updates move an entry to the end, so only expired entries need scanning.
    for (const [key, value] of seen) {
      if (at - value.at < WINDOW_MS) break;
      seen.delete(key);
    }
  }
  const sweep = setInterval(() => prune(now()), 15_000);
  sweep.unref();

  function heartbeat(key) {
    if (typeof key !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(key)) throw Error('Invalid presence key');
    const at = now();
    prune(at);
    const previous = seen.get(key);
    if (!previous && seen.size >= capacity) return {status:503, retry:5};

    // Allow simultaneous devices, but limit rapid retries across all sessions.
    const next = Math.max(previous?.next ?? at, at);
    if (next - at > 10_000) return {status:429, retry:2};
    seen.delete(key);
    seen.set(key, {at, next:next + 2000});
    return {status:200, body:{online:seen.size, asOf:at, nextHeartbeatSeconds:30}};
  }
  return {heartbeat, close() { clearInterval(sweep); seen.clear(); }};
}

function configurePresence(env = process.env) {
  if (env.PRESENCE_ENABLED !== '1') return;
  const secret = env.PRESENCE_HMAC_SECRET;
  if (typeof secret !== 'string' || secret.trim().length < 32 || secret === env.DISCORD_CLIENT_SECRET) {
    throw Error('Set an independent PRESENCE_HMAC_SECRET of at least 32 characters');
  }
  return {secret, ...createCounter()};
}

module.exports = {createCounter, configurePresence, HEARTBEAT_PATH, WINDOW_MS};
