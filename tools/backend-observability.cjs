'use strict';
const { AsyncLocalStorage } = require('node:async_hooks');
const { randomUUID } = require('node:crypto');
const context = new AsyncLocalStorage();
const events = new Set(['request', 'redis-command', 'redis-failed', 'membership-check', 'session-invalid', 'login-limited', 'authorization-unavailable', 'relay-failed', 'refresh-wait', 'static-cache', 'presence-history-unavailable']);
const reasons = new Set(['timeout', 'upstream', 'invalid-record', 'missing-address', 'ip-limit', 'browser-limit', 'capacity', 'rate-limited', 'unavailable', 'cancelled', 'upload-timeout', 'first-byte-timeout', 'idle-timeout', 'total-timeout', 'too-large', 'concurrency', 'cache-hit', 'cache-miss']);
function route(pathname) {
 if (pathname.startsWith('/auth/discord/')) return 'auth';
 if (pathname.startsWith('/api/presence/')) return 'presence';
 if (pathname.startsWith('/__gemini_proxy')) return 'relay';
 if (pathname.startsWith('/assets/')) return 'asset';
 return 'page';
}
function diagnostic(event) {
 if (process.env.BACKEND_LOG_LEVEL === 'silent') return;
 if (process.env.BACKEND_LOG_LEVEL !== 'info' && !/failed|invalid|unavailable|limited/.test(event.event)) return;
 console.warn('[backend]', JSON.stringify(event));
}
function emit(event, fields = {}, sink = context.getStore()?.sink || diagnostic) {
 if (!events.has(event)) return;
 const ctx = context.getStore(), output = { event };
 if (ctx) { output.requestId = ctx.id; output.route = ctx.route; }
 if (reasons.has(fields.reason)) output.reason = fields.reason;
 for (const key of ['durationMs', 'status', 'redisCommands', 'bytes', 'activeConnections', 'rssBytes']) {
  if (ctx?.route === 'presence' && !['durationMs','status','redisCommands'].includes(key)) continue;
  if (Number.isFinite(fields[key]) && fields[key] >= 0) output[key] = Math.round(fields[key]);
 }
 if (event === 'redis-command' && ctx) ctx.redisCommands++;
 try { sink(output); } catch {}
}
function requestContext(pathname, sink = diagnostic) {
 return { id: randomUUID(), route: route(pathname), started: performance.now(), redisCommands: 0, sink, authSignal:AbortSignal.timeout(25000) };
}
function finish(ctx, status, fields = {}) {
 context.run(ctx, () => emit('request', { ...fields, status, durationMs: performance.now() - ctx.started, redisCommands: ctx.redisCommands }));
}
module.exports = { context, requestContext, finish, emit, diagnostic };
