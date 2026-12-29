/* Publication entry point: missing Discord configuration stops startup, never falls back to anonymous access. */
'use strict';
const {createServer,gracefulShutdown}=require('./serve.cjs');
const path=require('node:path'),fs=require('node:fs');
const {configuration,createGate}=require('./discord-gate.cjs');
const {createRedisStore}=require('./discord-redis-store.cjs');
const {configurePresence}=require('./presence.cjs');
if(require.main===module){
 try{
  const config=configuration(),url=new URL(config.origin);
  const port=Number(process.env.PORT||url.port||(url.protocol==='https:'?8090:80));
  if(!Number.isInteger(port)||port<1||port>65535)throw Error('PORT must be between 1 and 65535');
  const loopback=['localhost','127.0.0.1'].includes(url.hostname);
  // Keep the Gemini relay local. A public authorization server must not expose its own localhost:8080.
  const root=process.env.STATIC_ROOT?path.resolve(process.env.STATIC_ROOT):path.resolve(__dirname,'..');
  if(!fs.existsSync(path.join(root,'index.html')))throw Error('Build the release first or set STATIC_ROOT to a release directory');
  const hasRedis=!!(process.env.UPSTASH_REDIS_REST_URL||process.env.UPSTASH_REDIS_REST_TOKEN);
  const store=hasRedis?createRedisStore({url:process.env.UPSTASH_REDIS_REST_URL,token:process.env.UPSTASH_REDIS_REST_TOKEN,namespace:[config.origin,config.clientId,config.requirements.guildId].join('|')}):undefined;
  const presence=configurePresence(process.env,{origin:config.origin,root});
  const relayOptions={};
  for(const [key,name]of Object.entries({uploadMs:'RELAY_UPLOAD_MS',firstByteMs:'RELAY_FIRST_BYTE_MS',idleMs:'RELAY_IDLE_MS',totalMs:'RELAY_TOTAL_MS',maxConcurrent:'RELAY_MAX_CONCURRENT'}))if(process.env[name])relayOptions[key]=Number(process.env[name]);
  const server=createServer({root,gate:createGate({...config,store}),presence,publicOrigin:config.origin,enableRelay:loopback,relayOptions});
  gracefulShutdown(server);
  server.on('error',()=>{console.error('Discord server could not start; check PORT and binding.');process.exitCode=1;});
  server.listen(port,'127.0.0.1',()=>console.log('Discord community gate: '+config.origin));
 }catch(error){console.error('Discord gate configuration: '+error.message);process.exitCode=1;}
}
