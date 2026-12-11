'use strict';
// Read-only checks. An optional test session is supplied through a local env file.
const assert=require('node:assert/strict');
async function main(){
 const origin=new URL(process.env.PREVIEW_ORIGIN||'');
 if(origin.protocol!=='https:'||origin.pathname!=='/'||origin.username||origin.password||origin.search||origin.hash)throw Error('Set PREVIEW_ORIGIN to the exact HTTPS test origin');
 const request=(pathname,headers={})=>fetch(new URL(pathname,origin),{method:'GET',headers,redirect:'manual',signal:AbortSignal.timeout(15000)});
 const paths=['/','/map.html','/assets/js/tavern-core.js','/assets/images/title/title-gu-reunion-1280.webp'];
 for(const pathname of paths){const r=await request(pathname);assert.equal(r.status,401,'Anonymous resource must be denied');assert.equal(r.headers.get('cache-control'),'no-store');await r.arrayBuffer();}
 console.log('PASS anonymous HTML, script and image access is denied');
 const cookie=process.env.PREVIEW_SESSION_COOKIE;
 if(!cookie){console.log('NOT RUN authenticated caching/range checks: PREVIEW_SESSION_COOKIE is absent');return;}
 if(!/^__Host-doupo_discord_session=[A-Za-z0-9_-]{43}$/.test(cookie))throw Error('Use only the dedicated test session cookie');
 const r=await request('/assets/js/tavern-core.js',{Cookie:cookie});assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'private, no-cache');const etag=r.headers.get('etag');await r.arrayBuffer();
 if(etag){const cached=await request('/assets/js/tavern-core.js',{Cookie:cookie,'If-None-Match':etag});assert.equal(cached.status,304);await cached.arrayBuffer();const denied=await request('/assets/js/tavern-core.js',{'If-None-Match':etag});assert.equal(denied.status,401);await denied.arrayBuffer();}
 const video=await request('/assets/images/title/title-gu-reunion-1280.webp',{Cookie:cookie,Range:'bytes=0-15'});assert.equal(video.status,206);assert.match(video.headers.get('content-type'),/^image\/webp/);assert.equal((await video.arrayBuffer()).byteLength,16);
 console.log('PASS authenticated cache revalidation, anonymous cache isolation and byte range');
 console.log('Manual acceptance remains: real member/non-member OAuth and logout in the browser');
}
if(require.main===module)main().catch(()=>{console.error('Preview check failed. Verify test configuration and inspect the matching request in deployment logs. Credentials and response bodies are suppressed.');process.exitCode=1;});
module.exports={main};
