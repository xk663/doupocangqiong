'use strict';
const { Readable, Transform }=require('node:stream');
const { pipeline }=require('node:stream/promises');
const { emit }=require('./backend-observability.cjs');

function createRelay({fetcher=fetch,uploadMs=15000,firstByteMs=30000,idleMs=60000,totalMs=600000,maxBytes=2*1024*1024,maxConcurrent=4}={}){
 if(![uploadMs,firstByteMs,idleMs,totalMs,maxBytes,maxConcurrent].every(x=>Number.isSafeInteger(x)&&x>0))throw Error('Invalid relay limits');
 let active=0;
 return async function relay(req,res,url){
  const deny=(status,message)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify({error:message}));};
  const route=url.pathname.slice('/__gemini_proxy'.length),listing=/^\/v1beta\/models(?:\/[A-Za-z0-9._-]+)?$/.test(route),generation=/^\/v1beta\/models\/[A-Za-z0-9._-]+:(?:generateContent|streamGenerateContent)$/.test(route);
  if(!((req.method==='GET'&&listing)||(req.method==='POST'&&generation))||[...url.searchParams.keys()].some(k=>k!=='alt')||url.searchParams.getAll('alt').length>1||(url.search&&url.searchParams.get('alt')!=='sse'))return deny(400,'Unsupported relay route');
  if(active>=maxConcurrent){res.setHeader('Retry-After','2');emit('relay-failed',{reason:'concurrency'});return deny(429,'Local relay busy');}
  active++;
  const controller=new AbortController();let phaseTimer,totalTimer,reason='upstream';
  const abort=value=>{if(!controller.signal.aborted){reason=value;controller.abort();}};
  const phase=(ms,value)=>{clearTimeout(phaseTimer);phaseTimer=setTimeout(()=>abort(value),ms);};
  const close=()=>{if(!res.writableFinished)abort('cancelled');};res.on('close',close);
  totalTimer=setTimeout(()=>abort('total-timeout'),totalMs);
  try{
   let body;
   if(req.method==='POST'){
    phase(uploadMs,'upload-timeout');
    body=await new Promise((resolve,reject)=>{
     const chunks=[];let bytes=0;
     const clean=()=>{req.removeListener('data',data);req.removeListener('end',end);req.removeListener('error',error);req.removeListener('aborted',aborted);controller.signal.removeEventListener('abort',aborted);};
     const error=err=>{clean();reject(err);};
     const aborted=()=>{req.pause();error(new Error('Request interrupted'));};
     const end=()=>{clean();resolve(Buffer.concat(chunks));};
     const data=chunk=>{bytes+=chunk.length;if(bytes>maxBytes){reason='too-large';req.pause();return error(new Error('Request too large'));}chunks.push(chunk);};
     req.on('data',data);req.once('end',end);req.once('error',error);req.once('aborted',aborted);controller.signal.addEventListener('abort',aborted,{once:true});
     if(controller.signal.aborted)aborted();
    });
   }
   phase(firstByteMs,'first-byte-timeout');
   const headers={Accept:req.headers.accept||'*/*'};
   if(req.headers['content-type'])headers['Content-Type']=req.headers['content-type'];
   if(req.headers['x-goog-api-key'])headers['x-goog-api-key']=req.headers['x-goog-api-key'];
   const upstream=await fetcher('http://localhost:8080'+route+url.search,{method:req.method,headers,body,signal:controller.signal,redirect:'error'});
   controller.signal.throwIfAborted();
   const responseHeaders={'Content-Type':upstream.headers.get('content-type')||'application/json','Cache-Control':'no-store','X-Accel-Buffering':'no'};
   for(const name of ['x-actual-model','x-upstream-model','x-model-version','retry-after']){const value=upstream.headers.get(name);if(value&&value.length<=200)responseHeaders[name]=value;}
   res.writeHead(upstream.status,responseHeaders);res.flushHeaders();
   if(!upstream.body){res.end();return;}
   phase(idleMs,'idle-timeout');
   const activity=new Transform({transform(chunk,encoding,callback){phase(idleMs,'idle-timeout');callback(null,chunk);}});
   await pipeline(Readable.fromWeb(upstream.body),activity,res,{signal:controller.signal});
  }catch{
   emit('relay-failed',{reason});
   if(!res.headersSent&&!res.destroyed){
    if(!req.complete){res.setHeader('Connection','close');res.once('finish',()=>req.destroy());}
    deny(reason==='too-large'?413:reason.endsWith('timeout')?504:502,reason==='too-large'?'Request too large':'Local Gemini relay unavailable');
   }else if(!res.destroyed)res.destroy();
  }finally{
   clearTimeout(phaseTimer);clearTimeout(totalTimer);res.removeListener('close',close);controller.abort();active--;
  }
 };
}
module.exports={createRelay};
