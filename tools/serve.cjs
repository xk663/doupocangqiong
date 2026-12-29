/* Local preview and authenticated publication share the same HTTP transport. */
'use strict';
const http=require('node:http'),path=require('node:path');
const {createStaticFiles}=require('./static-files.cjs');
const {HEARTBEAT_PATH,HISTORY_PATH}=require('./presence.cjs');
const {createRelay}=require('./gemini-relay.cjs');
const {context,requestContext,finish,emit,diagnostic}=require('./backend-observability.cjs');
function createServer({root=path.resolve(__dirname,'..'),fetcher=fetch,gate,publicOrigin,enableRelay=true,relayOptions={},presence,onDiagnostic=diagnostic,staticOptions={}}={}){
 const trusted=publicOrigin?new URL(publicOrigin):null;
 const serve=createStaticFiles({...staticOptions,root,protectedSite:!!gate,enablePresence:!!(gate&&presence)});
 const relay=createRelay({...relayOptions,fetcher});
 let connections=0;
 const server=http.createServer({requestTimeout:30000,headersTimeout:15000,keepAliveTimeout:5000},(req,res)=>{
  const deny=(status,message)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(req.method==='HEAD'?undefined:JSON.stringify({error:message}));};
  let url;
  try{url=new URL(req.url,trusted?.origin||'http://'+req.headers.host);}catch{return deny(400,'Invalid URL');}
  const ctx=requestContext(url.pathname,onDiagnostic);res.setHeader('X-Request-ID',ctx.id);
  let recorded=false;
  const done=()=>{if(!recorded){recorded=true;finish(ctx,res.writableFinished?res.statusCode:499,{activeConnections:connections,rssBytes:process.memoryUsage().rss});}};
  res.once('finish',done);res.once('close',done);
  void context.run(ctx,async()=>{
   try{
    const host=req.headers.host||'';
    if(trusted?host!==trusted.host:!/^(localhost|127\.0\.0\.1):\d+$/.test(host))return deny(403,'Host denied');
    const origins=trusted?[trusted.origin]:['http://'+host,'http://localhost:'+host.split(':')[1],'http://127.0.0.1:'+host.split(':')[1]];
    if(req.headers.origin&&!origins.includes(req.headers.origin))return deny(403,'Origin denied');
    if(trusted&&url.origin!==trusted.origin)return deny(400,'Invalid URL');
    const history=url.pathname===HISTORY_PATH;
    const presenceRequest=history||url.pathname===HEARTBEAT_PATH;
    if(presenceRequest){
     if(!gate||!presence)return deny(404,'Presence disabled');
     if(req.method!=='POST'){res.setHeader('Allow','POST');return deny(405,'Method not allowed');}
     if(req.headers.origin!==(trusted?.origin||'http://'+host))return deny(403,'Origin denied');
     const validPath=history ? req.url===HISTORY_PATH || (req.url===HISTORY_PATH+url.search && /^\?date=\d{4}-\d{2}-\d{2}$/.test(url.search)) : req.url===HEARTBEAT_PATH;
     if(!validPath||req.headers['transfer-encoding']!==undefined||(req.headers['content-length']||'0')!=='0'){
      req.resume();return deny(400,'Invalid presence request');
     }
    }
    if(gate){try{if(await gate(req,res,url,presenceRequest?presence:undefined))return;}catch{emit('authorization-unavailable',{reason:'unavailable'});res.setHeader('Retry-After','5');return deny(503,'Authorization unavailable');}}
    if(presenceRequest)return deny(403,'Authorization required');
    if(url.pathname.startsWith('/__gemini_proxy'))return enableRelay?await relay(req,res,url):deny(404,'Relay disabled');
    await serve(req,res,url);
   }catch{if(!res.headersSent&&!res.destroyed)deny(500,'Request unavailable');else if(!res.destroyed)res.destroy();}
  });
 });
 server.on('connection',socket=>{connections++;socket.once('close',()=>connections--);});
 if(presence)server.once('close',()=>presence.close());
 server.maxRequestsPerSocket=1000;
 return server;
}
function gracefulShutdown(server){
 const shutdown=()=>{server.close(()=>process.exitCode=0);server.closeIdleConnections();const timer=setTimeout(()=>server.closeAllConnections(),10000);timer.unref();};
 process.once('SIGTERM',shutdown);process.once('SIGINT',shutdown);
}
if(require.main===module){const port=Number(process.env.PORT)||8090;const server=createServer();gracefulShutdown(server);server.listen(port,'127.0.0.1',()=>console.log('Doupo: http://127.0.0.1:'+port));}
module.exports={createServer,gracefulShutdown};
