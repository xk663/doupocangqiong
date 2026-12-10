'use strict';
const { validSession } = require('./session-record.cjs');

function createMemoryStore(now = Date.now) {
 const states = new Map(), sessions = new Map(), attempts = new Map(), refreshes = new Map();
 const limit = 1000;
 function prune(map) {
  for (const [key, value] of map) if (value.expires <= now()) map.delete(key);
 }
 return {
  start(binding, state, previous, address, browser = '', limits = { ip: 10, browser: 5 }) {
   prune(states);
   prune(attempts);
   const keys = [['ip:'+address, limits.ip], ...(browser ? [['browser:'+browser, limits.browser]] : [])];
   if (states.size >= limit && !states.has(previous)) return false;
   for (const [key, maximum] of keys) {
    const attempt = attempts.get(key) || { count: 0, expires: now() + 60_000 };
    if (attempt.count >= maximum || (!attempts.has(key) && attempts.size >= limit)) return false;
   }
   for (const [key] of keys) { const attempt=attempts.get(key)||{count:0,expires:now()+60_000};attempt.count++;attempts.set(key,attempt); }
   states.delete(previous);
   states.set(binding, { state, expires: now() + 600_000 });
   return true;
  },
  consume(binding, state) {
   const pending = states.get(binding);
   if (pending?.state !== state || pending.expires <= now()) return false;
   return states.delete(binding);
  },
  getSession(id) { const session=sessions.get(id);if(!validSession(session,now())){sessions.delete(id);return undefined;}return {...session}; },
  setSession(id, session, refresh = false) {
   prune(sessions);
   if (!validSession(session,now()) || (refresh ? !sessions.has(id) : sessions.size >= limit || sessions.has(id))) return false;
   sessions.set(id, {...session,version:1});
   return true;
  },
  deleteSession: id => sessions.delete(id),
  async refreshSession(id, refresh) {
   if (!refreshes.has(id)) refreshes.set(id, Promise.resolve().then(()=>refresh()).finally(() => refreshes.delete(id)));
   return refreshes.get(id);
  }
 };
}

module.exports = { createMemoryStore };
