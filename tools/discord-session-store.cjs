'use strict';

function createMemoryStore(now = Date.now) {
 const states = new Map(), sessions = new Map(), attempts = new Map(), refreshes = new Map();
 const limit = 1000;
 function prune(map) {
  for (const [key, value] of map) if (value.expires <= now()) map.delete(key);
 }
 return {
  start(binding, state, previous, address) {
   prune(states);
   prune(attempts);
   const attempt = attempts.get(address) || { count: 0, expires: now() + 60_000 };
   if (attempt.count >= 10 || states.size >= limit || (!attempts.has(address) && attempts.size >= limit)) return false;
   attempt.count++;
   attempts.set(address, attempt);
   states.delete(previous);
   states.set(binding, { state, expires: now() + 600_000 });
   return true;
  },
  consume(binding, state) {
   const pending = states.get(binding);
   if (pending?.state !== state || pending.expires <= now()) return false;
   return states.delete(binding);
  },
  getSession: id => sessions.get(id),
  setSession(id, session, refresh = false) {
   prune(sessions);
   if (refresh ? !sessions.has(id) : sessions.size >= limit) return false;
   sessions.set(id, session);
   return true;
  },
  deleteSession: id => sessions.delete(id),
  async refreshSession(id, refresh) {
   if (!refreshes.has(id)) refreshes.set(id, refresh().finally(() => refreshes.delete(id)));
   return refreshes.get(id);
  }
 };
}

module.exports = { createMemoryStore };
