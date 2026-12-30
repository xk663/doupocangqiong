'use strict';
const fs = require('node:fs/promises');
const { createReadStream } = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const { promisify } = require('node:util');
const { pipeline } = require('node:stream/promises');
const { emit } = require('./backend-observability.cjs');
const LOGIN_BACKGROUND_PATH = '/assets/images/backgrounds/discord-moon.webp';
const compress = { br: promisify(zlib.brotliCompress), gzip: promisify(zlib.gzip) };
const compressible = new Set(['.html', '.js', '.css', '.json', '.svg', '.txt']);
const mime = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.json':'application/json; charset=utf-8', '.svg':'image/svg+xml', '.txt':'text/plain; charset=utf-8', '.png':'image/png', '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.webp':'image/webp', '.gif':'image/gif', '.ico':'image/x-icon', '.mp4':'video/mp4', '.webm':'video/webm', '.mp3':'audio/mpeg', '.ogg':'audio/ogg', '.woff':'font/woff', '.woff2':'font/woff2', '.ttf':'font/ttf' };
function qualities(header = '') {
 const values = new Map();
 for (const part of header.toLowerCase().split(',')) {
  const [name, ...params] = part.trim().split(';');
  if (!name) continue;
  let q = 1;
  for (const param of params) if (/^\s*q\s*=/.test(param)) {
   const raw = param.split('=')[1]?.trim();
   q = /^(?:0(?:\.\d{0,3})?|1(?:\.0{0,3})?)$/.test(raw) ? Number(raw) : 0;
  }
  values.set(name, q);
 }
 return name => values.get(name) ?? (name === 'identity' ? (values.get('*') === 0 ? 0 : 1) : values.get('*') ?? 0);
}
function rangeOf(header, size) {
 if (!header || !header.startsWith('bytes=')) return null;
 // Multiple ranges are intentionally ignored; a full representation is valid.
 if (header.includes(',')) return null;
 const match = /^bytes=(\d*)-(\d*)$/.exec(header);
 if (!match || (!match[1] && !match[2])) return null;
 let start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
 let end = match[1] && match[2] ? Number(match[2]) : size - 1;
 if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || size === 0 || start >= size || end < start) return false;
 return { start, end: Math.min(end, size - 1) };
}
function representationTag(stat, encoding) {
 return 'W/"' + stat.size.toString(16) + '-' + stat.mtimeMs.toString(16) + '-' + encoding + '"';
}
function isFresh(requestHeaders, stat, etag) {
 const tags = requestHeaders['if-none-match'];
 if (tags !== undefined) {
  return tags.split(',').some(value => {
   const tag = value.trim();
   return tag === '*' || tag.replace(/^W\//, '') === etag.slice(2);
  });
 }
 const since = Date.parse(requestHeaders['if-modified-since']);
 return Math.floor(stat.mtimeMs / 1000) <= since / 1000;
}
function createStaticFiles({ root, protectedSite = false, cacheBytes = 32 * 1024 * 1024, maxCompressBytes = 4 * 1024 * 1024, enablePresence = false }) {
 const absoluteRoot = path.resolve(root), cache = new Map(), pending = new Map();
 if(!Number.isSafeInteger(cacheBytes)||cacheBytes<0||!Number.isSafeInteger(maxCompressBytes)||maxCompressBytes<0)throw Error('Invalid static cache limits');
 let bytes = 0;
 const within = (parent, file) => file.startsWith(parent + path.sep);
 async function read(file, mark) {
  if (!mark) return fs.readFile(file);
  // A fixed-size, identity-free flag keeps HEAD and compressed representations consistent.
  const source = await fs.readFile(file, 'utf8');
  return Buffer.from(source.replace('<meta name="doupo-presence" content="0">','<meta name="doupo-presence" content="1">'));
 }
 async function compressed(file, stat, encoding, mark) {
  const key = [file, stat.size, stat.mtimeMs, encoding, mark].join('|');
  if (cache.has(key)) { const body=cache.get(key);cache.delete(key);cache.set(key,body);emit('static-cache',{reason:'cache-hit'});return body; }
  if (pending.has(key)) return pending.get(key);
  if (pending.size >= 4) return null;
  const task = (async () => {
   emit('static-cache',{reason:'cache-miss'});
   const source = await read(file, mark);
   const body = await compress[encoding](source, encoding === 'br' ? { params:{[zlib.constants.BROTLI_PARAM_QUALITY]:5} } : {level:6});
   if (body.length > cacheBytes) return body;
   while (bytes + body.length > cacheBytes && cache.size) { const oldest=cache.keys().next().value;bytes-=cache.get(oldest).length;cache.delete(oldest); }
   cache.set(key,body);
   bytes += body.length;
   return body;
  })().finally(() => pending.delete(key));
  pending.set(key,task);return task;
 }
 return async function serve(req, res, url) {
  const fail = (status, message) => { res.writeHead(status, {'Content-Type':'application/json','Cache-Control':'no-store'});res.end(req.method==='HEAD'?undefined:JSON.stringify({error:message})); };
  if (!['GET','HEAD'].includes(req.method)) { res.setHeader('Allow','GET, HEAD');return fail(405,'Method not allowed'); }
  let name;
  try { name=decodeURIComponent(url.pathname); } catch { return fail(400,'Invalid path'); }
  if (name.includes('\\') || name.includes(':') || name.includes('\0') || name.split('/').some(x=>x.startsWith('.'))) return fail(403,'Path denied');
  if (protectedSite && !(/^(?:\/|\/(?:index|map)\.html)$/.test(name)||name.startsWith('/assets/'))) return fail(403,'Path denied');
  const target=path.resolve(absoluteRoot,'.'+(name==='/'?'/index.html':name));
  if (!within(absoluteRoot,target)) return fail(403,'Path denied');
  let real, stat;
  try {
   const realRoot=await fs.realpath(absoluteRoot);real=await fs.realpath(target);
   if(!within(realRoot,real)||(protectedSite&&name===LOGIN_BACKGROUND_PATH&&real!==path.join(realRoot,LOGIN_BACKGROUND_PATH)))return fail(403,'Path denied');
   stat=await fs.stat(real);if(!stat.isFile())return fail(404,'Not found');
  }
  catch { return fail(404,'Not found'); }
  const ext=path.extname(real).toLowerCase(), html=ext==='.html', quality=qualities(req.headers['accept-encoding']);
  const mark=protectedSite && enablePresence && (name==='/' || name==='/index.html');
  let range=null;
  if (!mark && req.method==='GET' && req.headers.range) {
   const condition=req.headers['if-range'];
   if (!condition || (!condition.startsWith('"')&&!condition.startsWith('W/')&&Number.isFinite(Date.parse(condition))&&Math.floor(stat.mtimeMs/1000)<=Date.parse(condition)/1000)) range=rangeOf(req.headers.range,stat.size);
  }
  const headers={'Content-Type':mime[ext]||'application/octet-stream','Cache-Control':html?'no-store':'private, no-cache','X-Content-Type-Options':'nosniff','Last-Modified':stat.mtime.toUTCString(),'Accept-Ranges':'bytes'};
  if (protectedSite) headers.Vary='Cookie';
  if(range===false){res.setHeader('Content-Range','bytes */'+stat.size);return fail(416,'Range not satisfiable');}
  if (mark) headers['Accept-Ranges']='none';
  let body, encoding='identity';
  if (!range && compressible.has(ext) && stat.size>=1024 && stat.size<=maxCompressBytes) {
   headers.Vary=[headers.Vary,'Accept-Encoding'].filter(Boolean).join(', ');
   const ranked=['br','gzip','identity'].filter(x=>quality(x)>0).sort((a,b)=>quality(b)-quality(a));
   if (!ranked.length)return fail(406,'No acceptable encoding');
   encoding=ranked[0];
  } else if (!quality('identity')) return fail(406,'No acceptable encoding');

  function revalidated() {
   headers.ETag = representationTag(stat, encoding);
   if (encoding === 'identity') delete headers['Content-Encoding'];
   else headers['Content-Encoding'] = encoding;
   if (html || !isFresh(req.headers, stat, headers.ETag)) return false;
   res.writeHead(304, headers);
   res.end();
   return true;
  }

  if (revalidated()) return;
  if (encoding !== 'identity') {
   body = await compressed(real, stat, encoding, mark);
   if (body === null) {
    if (!quality('identity')) {
     res.setHeader('Retry-After','1');
     return fail(503,'Compression busy');
    }
    encoding = 'identity';
    if (revalidated()) return;
   }
  }
  headers['Content-Length']=range?range.end-range.start+1:body?body.length:stat.size;
  if(range)headers['Content-Range']=`bytes ${range.start}-${range.end}/${stat.size}`;
  res.writeHead(range?206:200,headers);
  if(req.method==='HEAD')return res.end();
  if(body)return res.end(body);
  if(mark)return res.end(await read(real, true));
  await pipeline(createReadStream(real,range||{}),res);
 };
}
module.exports={createStaticFiles,qualities,rangeOf,LOGIN_BACKGROUND_PATH};
