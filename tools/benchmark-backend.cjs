'use strict';
// Starts an isolated loopback server, uses only synthetic data, writes no player state.
const {createServer}=require('./serve.cjs');
const {performance,monitorEventLoopDelay}=require('node:perf_hooks');
async function main(){
 const requests=200,concurrency=10,events=[];
 const server=createServer({enableRelay:false,gate:async()=>false,onDiagnostic:e=>events.push(e)});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 const delay=monitorEventLoopDelay({resolution:10});delay.enable();
 try{
  const warm=await fetch(base+'/assets/js/tavern-core.js',{headers:{'Accept-Encoding':'br'}});await warm.arrayBuffer();
  const latencies=[];let next=0,failures=0,bytes=0;const start=performance.now();
  await Promise.all(Array.from({length:concurrency},async()=>{while(next++<requests){const began=performance.now();try{const r=await fetch(base+'/assets/js/tavern-core.js',{headers:{'Accept-Encoding':'br'}});if(r.status!==200)failures++;bytes+=Number(r.headers.get('content-length'));await r.arrayBuffer();}catch{failures++;}latencies.push(performance.now()-began);}}));
  const durationMs=performance.now()-start;latencies.sort((a,b)=>a-b);
  console.log(JSON.stringify({scope:'loopback static transport with synthetic authorization; excludes Discord/Redis/cloud latency',requests,concurrency,failures,durationMs:Math.round(durationMs),p50Ms:+latencies[Math.floor(latencies.length*.5)].toFixed(2),p95Ms:+latencies[Math.floor(latencies.length*.95)].toFixed(2),eventLoopP95Ms:+(delay.percentile(95)/1e6).toFixed(2),rssMiB:+(process.memoryUsage().rss/1024/1024).toFixed(2),transferredBytes:bytes,compressionCacheHits:events.filter(x=>x.event==='static-cache'&&x.reason==='cache-hit').length},null,2));
  if(failures)process.exitCode=1;
 }finally{delay.disable();server.closeAllConnections();await new Promise(r=>server.close(r));}
}
if(require.main===module)main().catch(()=>{console.error('Local benchmark failed');process.exitCode=1;});
module.exports={main};
