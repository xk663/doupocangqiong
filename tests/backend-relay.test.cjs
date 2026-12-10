'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),http=require('node:http');
const {createServer}=require('../tools/serve.cjs');
const route='/__gemini_proxy/v1beta/models/example:streamGenerateContent?alt=sse';
async function start(t,fetcher,relayOptions={}){const events=[],server=createServer({fetcher,relayOptions,onDiagnostic:e=>events.push(e)});await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>{server.closeAllConnections();server.close(r);}));return{base:'http://127.0.0.1:'+server.address().port,port:server.address().port,events};}
function waiting(signal){return new Promise((resolve,reject)=>{if(signal.aborted)return reject(signal.reason);signal.addEventListener('abort',()=>reject(signal.reason),{once:true});});}
test('first-byte timeout cancels upstream and releases the concurrency slot',async t=>{
 let calls=0,aborted=false;
 const {base}=await start(t,async(url,{signal})=>{calls++;if(calls===1){signal.addEventListener('abort',()=>aborted=true);return waiting(signal);}return Response.json({ok:true});},{firstByteMs:40,totalMs:1000,maxConcurrent:1});
 const r=await fetch(base+route,{method:'POST',body:'{}'});assert.equal(r.status,504);await r.text();assert.equal(aborted,true);
 const next=await fetch(base+route,{method:'POST',body:'{}'});assert.equal(next.status,200);await next.text();
});
test('slow uploads and oversized bodies stop before invoking the model',async t=>{
 let calls=0;const {base,port}=await start(t,async()=>{calls++;return Response.json({ok:true});},{uploadMs:60,maxBytes:20});
 const over=await fetch(base+route,{method:'POST',body:'x'.repeat(21)});assert.equal(over.status,413);await over.text();
 const status=await new Promise((resolve,reject)=>{const req=http.request({host:'127.0.0.1',port,path:route,method:'POST',headers:{'Content-Length':'15'}},res=>{res.resume();res.once('end',()=>resolve(res.statusCode));});req.on('error',reject);req.write('{');});
 assert.equal(status,504);assert.equal(calls,0);
});
test('idle streams are terminated while regularly active streams can finish',async t=>{
 let cancelled=false;const {base,events}=await start(t,async()=>new Response(new ReadableStream({start(c){c.enqueue(Buffer.from('data: first\n\n'));},cancel(){cancelled=true;}}),{headers:{'Content-Type':'text/event-stream'}}),{idleMs:40,totalMs:1000});
 const r=await fetch(base+route,{method:'POST',body:'{}'});await assert.rejects(r.text());assert.equal(cancelled,true);
 const active=await start(t,async()=>{let timer,count=0;return new Response(new ReadableStream({start(c){timer=setInterval(()=>{c.enqueue(Buffer.from('data: '+count+'\n\n'));if(++count===5){clearInterval(timer);c.close();}},20);},cancel(){clearInterval(timer);}}));},{idleMs:100,totalMs:1000});
 const good=await fetch(active.base+route,{method:'POST',body:'{}'});assert.match(await good.text(),/data: 4/);
 assert.ok(events.some(e=>e.event==='relay-failed'&&e.reason==='idle-timeout'));
});
test('disconnect cancels a running model and concurrent requests are bounded',async t=>{
 let notify,aborted;const started=new Promise(r=>notify=r),done=new Promise(r=>aborted=r);
 const {base}=await start(t,async(url,{signal})=>{notify();signal.addEventListener('abort',()=>aborted(),{once:true});return waiting(signal);},{maxConcurrent:1,firstByteMs:2000});
 const ctl=new AbortController(),first=fetch(base+route,{method:'POST',body:'{}',signal:ctl.signal});first.catch(()=>{});await started;
 const other=await fetch(base+route,{method:'POST',body:'{}'});assert.equal(other.status,429);assert.equal(other.headers.get('retry-after'),'2');await other.text();
 ctl.abort();await assert.rejects(first);await done;
});
test('total deadline ends even an active stream',async t=>{
 let cancelled=false,timer;
 const {base}=await start(t,async()=>new Response(new ReadableStream({start(c){timer=setInterval(()=>c.enqueue(Buffer.from('data: pulse\n\n')),10);},cancel(){clearInterval(timer);cancelled=true;}})),{idleMs:100,totalMs:100});
 const r=await fetch(base+route,{method:'POST',body:'{}'});await assert.rejects(r.text());assert.equal(cancelled,true);
});
