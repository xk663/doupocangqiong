'use strict';

const {createHistory, historyFile} = require('./presence-history.cjs');
const {emit} = require('./backend-observability.cjs');
const WINDOW_MS = 90_000;
const HEARTBEAT_PATH = '/api/presence/heartbeat';
const HISTORY_PATH = '/api/presence/history';

// Ordered by last accepted heartbeat. The rate limit is also a timestamp, never a request log.
function createCounter({now = Date.now, capacity = 100_000, history} = {}) {
  const seen = new Map();
  let retryAt = 0;
  function historyError() {
    if (!retryAt) emit('presence-history-unavailable', {reason:'unavailable'});
    retryAt = now() + 5000;
  }
  function prune(at) {
    // Updates move an entry to the end, so only expired entries need scanning.
    for (const [key, value] of seen) {
      if (at - value.at < WINDOW_MS) break;
      seen.delete(key);
    }
  }
  const sweep = setInterval(() => {
    const at = now();
    prune(at);
    try { history?.prune(at); } catch { historyError(); }
  }, 15_000);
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
    const entry = {at, next:next + 2000};
    seen.set(key, entry);
    if (history && at >= retryAt) {
      try {
        history.record(key, at, seen.size, previous?.savedAt);
        entry.savedAt = at;
        retryAt = 0;
      }
      catch { historyError(); }
    }
    return {status:200, body:{online:seen.size, asOf:at, nextHeartbeatSeconds:30}};
  }
  function query(date) {
    if (history && !retryAt) {
      try { return history.query(date); }
      catch { historyError(); }
    }
    return {status:503, body:{error:'History unavailable'}};
  }
  return {heartbeat, history:query, close() { clearInterval(sweep); seen.clear(); history?.close(); }};
}

function configurePresence(env = process.env, {origin = env.DISCORD_PUBLIC_ORIGIN, root, now = Date.now} = {}) {
  if (env.PRESENCE_ENABLED !== '1') return;
  const secret = env.PRESENCE_HMAC_SECRET;
  if (typeof secret !== 'string' || secret.trim().length < 32 || secret === env.DISCORD_CLIENT_SECRET) {
    throw Error('Set an independent PRESENCE_HMAC_SECRET of at least 32 characters');
  }
  // The publication entry always supplies the canonical site origin. Isolated
  // fixtures without an origin use an in-memory database.
  const filename = origin ? historyFile({origin, root, directory:env.PRESENCE_DATA_DIR}) : ':memory:';
  const history = createHistory({filename, now});
  return {secret, ...createCounter({now, history})};
}

module.exports = {createCounter, configurePresence, HEARTBEAT_PATH, HISTORY_PATH, WINDOW_MS};
