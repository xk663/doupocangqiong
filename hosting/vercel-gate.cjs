'use strict';

const { configuration, createGate } = require('../tools/discord-gate.cjs');
const { createRedisStore } = require('../tools/discord-redis-store.cjs');
const {context,requestContext,finish,emit,diagnostic}=require('../tools/backend-observability.cjs');

function createHandler({ next, ipAddress, env = process.env, fetcher = fetch, now = Date.now, onDiagnostic=diagnostic }) {
 let gate, settings;

 function unavailable(status, message) {
  return Response.json({ error: message }, { status, headers: { 'Cache-Control': 'no-store' } });
 }

 return async request => {
  const ctx=requestContext(new URL(request.url).pathname,onDiagnostic);
  return context.run(ctx,async()=>{
  let response;
  try { response=await handle(request);response.headers.set('X-Request-ID',ctx.id);return response; }
  finally{finish(ctx,response?.status||503);}
  });
 };
 async function handle(request) {
  try {
   if (!gate) {
    settings = configuration(env);
    if (!settings.origin.startsWith('https:')) throw new Error('Vercel requires a configured HTTPS origin');
    const store = createRedisStore({
     url: env.UPSTASH_REDIS_REST_URL,
     token: env.UPSTASH_REDIS_REST_TOKEN,
     namespace: [settings.origin, settings.clientId, settings.requirements.guildId].join('|'),
     fetcher,
     now
    });
    gate = createGate({ ...settings, trustedProxies:[], store, fetcher, now });
   }
   const url = new URL(request.url);
   if (url.origin !== settings.origin) return unavailable(403, 'Host denied');
   const headers = new Headers();
   const incoming = {
    method: request.method,
    headers: Object.fromEntries(request.headers),
    socket: { remoteAddress: ipAddress(request) }
   };
   let status = 200, body = null;
   const outgoing = {
    setHeader(name, value) { headers.set(name, value); },
    writeHead(code, fields) {
     status = code;
     for (const [name, value] of Object.entries(fields)) {
      headers.delete(name);
      for (const line of Array.isArray(value) ? value : [value]) headers.append(name, line);
     }
    },
    end(value) { body = value ?? null; }
   };
   if (await gate(incoming, outgoing, url)) {
    return new Response(request.method === 'HEAD' ? null : body, { status, headers });
   }
   if(url.pathname.startsWith('/assets/')&&!url.pathname.toLowerCase().endsWith('.html')){
    headers.set('Cache-Control','private, no-cache');headers.set('Vary','Cookie, Accept-Encoding');
   }
   // Prevent a downstream CDN policy from caching authenticated content or errors.
   headers.set('CDN-Cache-Control','no-store');headers.set('Vercel-CDN-Cache-Control','no-store');
   return next({ headers });
  } catch {
   emit('authorization-unavailable',{reason:'unavailable'});
   const response=unavailable(503, 'Authorization unavailable');response.headers.set('Retry-After','5');return response;
  }
 }
}

module.exports = { createHandler };
