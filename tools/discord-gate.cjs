/* Discord OAuth and community access live on the server. Nothing is persisted to game storage. */
'use strict';
const {randomBytes,createHmac}=require('node:crypto');
const access=require('./discord-access.cjs');
const {createMemoryStore}=require('./discord-session-store.cjs');
const {validSession,MAX_SESSION_MS}=require('./session-record.cjs');
const {clientAddress,trustedProxyConfiguration}=require('./client-address.cjs');
const {emit,context}=require('./backend-observability.cjs');
const {HISTORY_PATH}=require('./presence.cjs');
const {LOGIN_BACKGROUND_PATH}=require('./static-files.cjs');
const random=()=>randomBytes(32).toString('base64url');
const opaque=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{43}$/.test(value);
const snowflake=value=>typeof value==='string'&&/^[0-9]{15,20}$/.test(value);
// Community ID supplied by the owner. No role restriction is requested.
const defaultGuildId='1134557553011998840';
const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const reasons={
 'login-required':'请使用已加入类脑社区的 Discord 账号登录。',
 'not-member':'当前账号尚未加入类脑社区。请确认社区和登录账号，加入后重新验证。',
 'membership-pending':'尚未完成社区的成员筛选，请在 Discord 内完成后重新验证。',
 'login-expired':'登录已过期，请重新授权。',
 'permission-denied':'没有取得社区成员读取权限，请重新授权。',
 'rate-limited':'Discord 暂时限制了查询频率，请稍后重试。',
 unavailable:'暂时无法向 Discord 核验成员资格，请稍后重试。'
};
// Only fixed error categories cross the server boundary. Never log provider bodies,
// authorization codes, cookies, client secrets or user access tokens.
const failures={
 session:'授权会话已过期或浏览器校验未通过，请重新点击下方按钮登录。',
 code:'授权回调缺少有效的授权码，请重新登录。',
 network:'服务端无法连接 Discord，请检查服务器网络或代理后重新登录。',
 'network-blocked':'服务端访问 Discord 被运行环境拒绝，请让维护者检查联网权限后重新登录。',
 client:'Discord 应用凭据未通过验证，请让维护者核对本机应用 ID 与 Client Secret。',
 grant:'Discord 授权码已失效或回调地址不一致，请核对回调配置并重新登录。',
 provider:'Discord 暂时无法完成授权，请稍后重新登录。',
 token:'Discord 没有返回所需的登录权限，请重新登录并确认身份与社区成员读取权限。',
 identity:'未能核验 Discord 登录身份，请重新登录。',
 capacity:'服务器登录会话已满，请稍后重新登录。',
 unknown:'Discord 授权未完成，请重新登录；若持续出现，请联系站点维护者。'
};
const networkCodes=new Set(['EACCES','EPERM','ENOTFOUND','EAI_AGAIN','ECONNRESET','ECONNREFUSED','ETIMEDOUT','UND_ERR_CONNECT_TIMEOUT','UND_ERR_HEADERS_TIMEOUT','UND_ERR_SOCKET','ERR_TLS_CERT_ALTNAME_INVALID','CERT_HAS_EXPIRED','DEPTH_ZERO_SELF_SIGNED_CERT','TIMEOUT']);
class DiscordFailure extends Error{constructor(reason,stage,networkCode){super('Discord authorization failed');this.reason=reason;this.stage=stage;this.networkCode=networkCode;}}
function configuration(env=process.env){
 const origin=new URL(env.DISCORD_PUBLIC_ORIGIN||'http://127.0.0.1:8090');
 if(origin.username||origin.password||origin.search||origin.hash||origin.pathname!=='/'||!['http:','https:'].includes(origin.protocol))throw Error('DISCORD_PUBLIC_ORIGIN must be an origin without a path');
 if(origin.protocol!=='https:'&&!['127.0.0.1','localhost'].includes(origin.hostname))throw Error('Public Discord access requires HTTPS');
 if(!snowflake(env.DISCORD_CLIENT_ID))throw Error('Set DISCORD_CLIENT_ID to your public Application ID');
 if(typeof env.DISCORD_CLIENT_SECRET!=='string'||!env.DISCORD_CLIENT_SECRET.trim())throw Error('Set DISCORD_CLIENT_SECRET on the server only');
 const requirements=access.policy({guildId:env.DISCORD_GUILD_ID||defaultGuildId});
 if(!requirements.configured)throw Error('Set DISCORD_GUILD_ID to the verified community server ID');
 return {origin:origin.origin,clientId:env.DISCORD_CLIENT_ID,clientSecret:env.DISCORD_CLIENT_SECRET,requirements,trustedProxies:trustedProxyConfiguration(env.TRUSTED_PROXY_IPS||'')};
}
function createGate({origin,clientId,clientSecret,requirements,fetcher=fetch,now=Date.now,store=createMemoryStore(now),trustedProxies=[],onDiagnostic=event=>console.warn('[Discord authorization]',JSON.stringify(event))}={}){
 // Validate again for callers that do not use the environment helper.
 const config=configuration({DISCORD_PUBLIC_ORIGIN:origin,DISCORD_CLIENT_ID:clientId,DISCORD_CLIENT_SECRET:clientSecret,DISCORD_GUILD_ID:requirements?.guildId});
 if(!requirements?.configured||requirements.roleIds?.length)throw Error('This gate is configured for community membership only');
 origin=config.origin;requirements=config.requirements;
 const secure=origin.startsWith('https:'),prefix=secure?'__Host-':'',sessionName=prefix+'doupo_discord_session',stateName=prefix+'doupo_discord_state',browserName=prefix+'doupo_discord_client';
 const callback=origin+'/auth/discord/callback',recheck=5*60*1000;
 const sessionReads=new Map(),sessionGenerations=new Map();
 const generation=id=>sessionGenerations.get(id)||0;
 const invalidateSession=id=>{sessionGenerations.set(id,generation(id)+1);sessionReads.delete(id);};
 async function readSession(id){
  const existing=sessionReads.get(id);
  if(existing?.generation===generation(id))return existing.promise;
  const currentGeneration=generation(id);
  const promise=Promise.resolve().then(()=>store.getSession(id)).then(value=>generation(id)===currentGeneration?value:undefined);
  const record={generation:currentGeneration,promise};
  sessionReads.set(id,record);
  promise.finally(()=>{if(sessionReads.get(id)===record)sessionReads.delete(id);}).catch(()=>{});
  return promise;
 }
 async function writeSession(id,session,refresh=false){
  const saved=await store.setSession(id,session,refresh);
  if(saved)invalidateSession(id);
  return saved;
 }
 async function removeSession(id){
  invalidateSession(id);
  return store.deleteSession(id);
 }
 const cookie=(name,value,age)=>name+'='+value+'; Path=/; HttpOnly; SameSite=Lax; Max-Age='+age+(secure?'; Secure':'');
 const readCookie=(req,name)=>{
  const entries=String(req.headers.cookie||'').slice(0,8192).split(';').map(x=>x.trim()).filter(x=>x.startsWith(name+'='));
  return entries.length===1?entries[0].slice(name.length+1):'';
 };
 const headers=(res,loginDocument=false)=>{
  res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Content-Security-Policy',"default-src 'none'; style-src 'unsafe-inline'; "+(loginDocument?"img-src 'self'; ":'')+"form-action 'self' https://discord.com; base-uri 'none'; frame-ancestors 'none'");
 };
 const page=(res,status,message,canLogin=true)=>{
  headers(res,true);
  // no-referrer makes native form POSTs send Origin:null in Chromium. Keep the
  // same-origin login POST identifiable while suppressing cross-origin referrers.
  res.setHeader('Referrer-Policy','same-origin');
  res.writeHead(status,{'Content-Type':'text/html; charset=utf-8'});
  res.end(`<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark">
<title>类脑社区验证 · 斗破苍穹</title>
<style>
* { box-sizing: border-box }
body {
 --shade: linear-gradient(90deg, #081525e6 0%, #081525af 33%, #08152500 66%);
 margin: 0; min-height: 100vh; min-height: 100dvh; display: grid; align-items: center;
 padding: 28px clamp(22px, 10vw, 152px); background: var(--shade), #102337 url("${LOGIN_BACKGROUND_PATH}") center / cover no-repeat;
 color: #e3ebf2; font: 16px/1.65 system-ui, "Microsoft YaHei", sans-serif;
}
main { width: min(100%, 404px); text-align: center }
h1 {
 display: flex; gap: clamp(8px, 2vw, 18px); align-items: center; justify-content: center; margin: 0;
 color: #fff0d0; font: 600 clamp(26px, 4vw, 38px)/1.35 "Songti SC", SimSun, "Noto Serif CJK SC", serif;
 letter-spacing: .1em;
}
h1::before, h1::after { content: ""; flex: 1 1 0; max-width: 66px; height: 1px; background: linear-gradient(90deg, transparent, #c7ab76) }
h1::after { transform: scaleX(-1) }
p { margin: 20px 0 0; overflow-wrap: anywhere }
form { margin-top: 28px }
button {
 width: 100%; min-height: 54px; padding: 10px 16px; border: 1px solid #ffe6af; border-radius: 6px;
 background: linear-gradient(180deg, #f6dfac, #e4c58b); color: #152438; font: inherit; font-weight: 700; cursor: pointer;
 box-shadow: inset 0 0 0 3px #f8e1ad, inset 0 0 0 4px #b8955f, 0 8px 24px #0815255c;
}
button:hover { background: #f7e4b8 }
button:focus-visible { outline: 3px solid #fff2cb; outline-offset: 4px }
footer { margin-top: 18px; font-size: 14px; color: #c6d1dd }
@media (max-width: 680px) and (orientation: portrait) {
 body {
  --shade: linear-gradient(180deg, #08152500 27%, #081525a8 53%, #081525f5 87%);
  justify-items: center; align-items: end; padding: clamp(116px, 40svh, 450px) clamp(22px, 8vw, 36px) clamp(26px, 12svh, 110px);
  background-position: center, 78% center;
 }
 p { margin-top: 16px; font-size: 15px }
 form { margin-top: 22px }
}
@media (max-width: 820px) and (max-height: 560px) and (orientation: landscape) {
 body { --shade: linear-gradient(110deg, #081525ed, #0815259c 72%, #0815256b); justify-content: center; padding: 16px; background-position: center, 62% center }
 main { padding: 19px clamp(16px, 4vw, 30px); border: 1px solid #d7e0ea3d; border-radius: 8px; background: #081525cf; box-shadow: 0 16px 48px #02081055; backdrop-filter: blur(5px) }
 p { margin-top: 12px }
 form { margin-top: 17px }
 footer { margin-top: 13px }
}
</style>
</head>
<body><main>
<h1>类脑社区验证</h1>
<p role="status">${escape(message)}</p>
${canLogin ? '<form method="post" action="/auth/discord/login"><button type="submit">使用 Discord 登录并验证</button></form>' : ''}
<footer>仅核验 Discord 身份与社区成员资格</footer>
</main></body></html>`);
 };
 const json=(res,status,body)=>{headers(res);res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(body));};
 const redirect=(res,to,cookies)=>{headers(res);res.writeHead(303,{Location:to,...(cookies?{'Set-Cookie':cookies}:{})});res.end();};
 const fail=(res,reason,error)=>{
  reason=Object.hasOwn(failures,reason)?reason:'unknown';
  const event={event:'authorization-failed',reason};
  if(['token','identity'].includes(error?.stage))event.stage=error.stage;
  if(networkCodes.has(error?.networkCode))event.networkCode=error.networkCode;
  try{onDiagnostic(event);}catch{}
  redirect(res,'/auth/discord/failed?reason='+reason);
 };
 async function discord(url,options={}){
  let response;const stage=url.endsWith('/token')?'token':'identity';
  try{const signal=AbortSignal.any([AbortSignal.timeout(10000),...[context.getStore()?.authSignal].filter(Boolean)]);signal.throwIfAborted();response=await fetcher(url,{...options,signal,redirect:'error'});}
  catch(error){
   const codes=[error?.code,error?.cause?.code,...(Array.isArray(error?.cause?.errors)?error.cause.errors.map(item=>item?.code):[])];
   const code=codes.find(value=>networkCodes.has(value))||(['TimeoutError','AbortError'].includes(error?.name)?'TIMEOUT':undefined);
   throw new DiscordFailure(['EACCES','EPERM'].includes(code)?'network-blocked':'network',stage,code);
  }
  if(!response.ok){
   if(url==='https://discord.com/api/oauth2/token'){
    let kind;try{kind=(await response.json())?.error;}catch{}
    if(kind==='invalid_client'||response.status===401)throw new DiscordFailure('client');
    if(kind==='invalid_grant')throw new DiscordFailure('grant');
   }
   throw new DiscordFailure(url.endsWith('/users/@me')&&response.status===401?'identity':'provider');
  }
  try{return await response.json();}catch{throw new DiscordFailure(url.endsWith('/token')?'token':'identity');}
 }
 async function authorized(req){
  const id=readCookie(req,sessionName);
  if(!id)return {allowed:false,reason:'login-required'};
  const session=opaque(id)&&await readSession(id);
  if(!validSession(session,now())){if(opaque(id)&&session){await removeSession(id);emit('session-invalid',{reason:'invalid-record'});}return {allowed:false,reason:'login-expired'};}
  const cooling=value=>value.retryAt>now()?{allowed:false,reason:value.retryReason||'unavailable',retryAfter:Math.max(1,Math.ceil((value.retryAt-now())/1000))}:null;
  if(cooling(session))return cooling(session);
  if(now()-session.checked>=recheck){
   return store.refreshSession(id,async signal=>{
    const current=await readSession(id);
    if(!validSession(current,now())){if(current)await removeSession(id);return {allowed:false,reason:'login-expired'};}
    if(cooling(current))return cooling(current);
    if(now()-current.checked<recheck)return {allowed:true,userId:current.userId};
    const result=await access.verify({accessToken:current.token,requirements,userId:current.userId,fetcher,signal});
    if(!result.allowed){
     if(['rate-limited','unavailable','cancelled','invalid-member','wrong-user'].includes(result.reason)){
      const retryAfter=access.retrySeconds(result.retryAfter),reason=result.reason==='rate-limited'?'rate-limited':'unavailable';
      const saved=await writeSession(id,{...current,retryAt:Math.min(current.expires,now()+retryAfter*1000),retryReason:reason},true);
      emit('authorization-unavailable',{reason});
      return saved?{allowed:false,reason,retryAfter}:{allowed:false,reason:'login-expired'};
     }
     await removeSession(id);return result;
    }
    const {retryAt,retryReason,...clean}=current;
    const updated=current.expires>now()&&await writeSession(id,{...clean,checked:now()},true);
    return updated?{allowed:true,userId:current.userId}:{allowed:false,reason:'login-expired'};
   });
  }
  return {allowed:true,userId:session.userId};
 }
 return async function gate(req,res,url,presence){
  if(req.url===LOGIN_BACKGROUND_PATH&&url.pathname===LOGIN_BACKGROUND_PATH&&['GET','HEAD'].includes(req.method))return false;
  if(url.pathname==='/auth/discord/login'){
   if(req.method!=='POST')return json(res,405,{error:'Use POST to sign in'}),true;
   if(req.headers.origin!==origin)return json(res,403,{error:'Origin denied'}),true;
   const address=clientAddress(req,trustedProxies),previous=readCookie(req,stateName),existingBrowser=readCookie(req,browserName);
   if(!address){emit('authorization-unavailable',{reason:'missing-address'});return json(res,503,{error:'Client address unavailable'}),true;}
   const browser=opaque(existingBrowser)?existingBrowser:random();
   const state=random(),binding=random();
   if(!await store.start(binding,state,opaque(previous)?previous:'',address,browser,{ip:60,browser:5})){res.setHeader('Retry-After','60');emit('login-limited');return page(res,429,'登录尝试过于频繁，请稍后重试。',false),true;}
   const target=new URL('https://discord.com/oauth2/authorize');
   target.search=new URLSearchParams({client_id:clientId,redirect_uri:callback,response_type:'code',scope:access.scopes.join(' '),state}).toString();
   redirect(res,target.href,[cookie(stateName,binding,600),cookie(browserName,browser,3600)]);return true;
  }
  if(url.pathname==='/auth/discord/callback'){
   if(req.method!=='GET')return json(res,405,{error:'Use GET for the callback'}),true;
   const state=url.searchParams.get('state'),binding=readCookie(req,stateName);
   if(url.searchParams.getAll('state').length!==1||!opaque(state)||!opaque(binding)||!await store.consume(binding,state))return fail(res,'session'),true;
   res.setHeader('Set-Cookie',cookie(stateName,'',0));
   if(url.searchParams.has('error'))return redirect(res,'/auth/discord/cancelled'),true;
   const code=url.searchParams.get('code');
   if(url.searchParams.getAll('code').length!==1||!code||code.length>2048)return fail(res,'code'),true;
   try{
    const token=await discord('https://discord.com/api/oauth2/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:clientId,client_secret:clientSecret,grant_type:'authorization_code',code,redirect_uri:callback}).toString()});
    const granted=new Set(typeof token?.scope==='string'?token.scope.split(' '):[]);
    if(token?.token_type?.toLowerCase()!=='bearer'||typeof token.access_token!=='string'||!token.access_token||token.access_token.length>4096||!Number.isFinite(token.expires_in)||token.expires_in<=0||!access.scopes.every(scope=>granted.has(scope)))throw new DiscordFailure('token');
    const user=await discord('https://discord.com/api/v10/users/@me',{headers:{Authorization:'Bearer '+token.access_token}});
    if(!snowflake(user?.id))throw new DiscordFailure('identity');
    const result=await access.verify({accessToken:token.access_token,requirements,userId:user.id,fetcher,signal:context.getStore()?.authSignal});
    if(!result.allowed)return redirect(res,'/auth/discord/denied?reason='+encodeURIComponent(reasons[result.reason]?result.reason:'unavailable')),true;
    const id=random(),seconds=Math.min(MAX_SESSION_MS/1000,Math.floor(token.expires_in));
    if(seconds<1)throw new DiscordFailure('token');
    const old=readCookie(req,sessionName);
    if(opaque(old))await removeSession(old);
    if(!await writeSession(id,{version:1,token:token.access_token,userId:user.id,expires:now()+seconds*1000,checked:now()}))throw new DiscordFailure('capacity');
    redirect(res,'/',[cookie(stateName,'',0),cookie(sessionName,id,seconds)]);return true;
   }catch(error){return fail(res,error instanceof DiscordFailure?error.reason:'unknown',error),true;}
  }
  if(url.pathname==='/auth/discord/logout'){
   if(req.method!=='POST')return json(res,405,{error:'Use POST to sign out'}),true;
   if(req.headers.origin!==origin)return json(res,403,{error:'Origin denied'}),true;
   const id=readCookie(req,sessionName);
   if(opaque(id))await removeSession(id);
   redirect(res,'/',[cookie(sessionName,'',0)]);return true;
  }
  if(url.pathname==='/auth/discord/cancelled')return page(res,401,'你已取消 Discord 授权，可以重新登录。'),true;
  if(url.pathname==='/auth/discord/failed')return page(res,503,Object.hasOwn(failures,url.searchParams.get('reason'))?failures[url.searchParams.get('reason')]:failures.unknown),true;
  if(url.pathname==='/auth/discord/denied')return page(res,403,Object.hasOwn(reasons,url.searchParams.get('reason'))?reasons[url.searchParams.get('reason')]:reasons.unavailable),true;
  const result=await authorized(req);
  const temporary=['unavailable','rate-limited','cancelled'].includes(result.reason);
  const status=result.allowed?200:temporary?503:['not-member','permission-denied','membership-pending','missing-role'].includes(result.reason)?403:401;
  if(temporary)res.setHeader('Retry-After',String(result.retryAfter||5));
  if(url.pathname==='/auth/discord/status')return json(res,status,{authenticated:result.allowed,community:'类脑',...(!result.allowed?{reason:result.reason}:{}),...(temporary?{retryAfter:result.retryAfter||5}:{})}),true;
  if(presence){
   if(req.headers.origin!==origin)return json(res,403,{error:'Origin denied'}),true;
   if(!result.allowed)return json(res,status,{error:temporary?'Unavailable':'Authorization required'}),true;
   if(url.pathname===HISTORY_PATH){
    const report=presence.history(url.searchParams.get('date'));
    return json(res,report.status,report.body),true;
   }
   // Keep the verified account and all session material inside this boundary.
   const key=createHmac('sha256',presence.secret).update('presence:v1|'+origin+'|'+result.userId).digest('base64url');
   const pulse=presence.heartbeat(key);
   if(pulse.retry)res.setHeader('Retry-After',String(pulse.retry));
   return json(res,pulse.status,pulse.body||{error:'Presence unavailable'}),true;
  }
  if(!result.allowed){
   if(!temporary)res.setHeader('Set-Cookie',cookie(sessionName,'',0));
   if(req.method==='GET'&&String(req.headers.accept||'').includes('text/html'))page(res,status,reasons[result.reason]||reasons['login-required'],!temporary);
   else json(res,status,{error:temporary?'Authorization temporarily unavailable':'Community verification required',reason:result.reason});
   return true;
  }
  // Apply these to the protected app without imposing the login page's restrictive CSP.
  res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Content-Type-Options','nosniff');
  return false;
 };
}
module.exports={configuration,createGate};
