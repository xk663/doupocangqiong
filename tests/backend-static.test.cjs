'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {createServer}=require('../tools/serve.cjs');
async function start(t,{gate}={}){
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'doupo-http-'));await fs.mkdir(path.join(root,'assets'));
 await fs.writeFile(path.join(root,'assets/test.js'),'const text="'+('hello '.repeat(2000))+'";');await fs.writeFile(path.join(root,'assets/test.mp4'),Buffer.from(Array.from({length:128},(_,i)=>i)));await fs.writeFile(path.join(root,'index.html'),'<html>test</html>');
 const events=[],server=createServer({root,gate,enableRelay:false,onDiagnostic:e=>events.push(e)});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 t.after(async()=>{server.closeAllConnections();await new Promise(r=>server.close(r));await fs.rm(root,{recursive:true,force:true});});
 return {base:'http://127.0.0.1:'+server.address().port,events};
}
test('video range, suffix, HEAD and invalid ranges use correct lengths and MIME types',async t=>{
 const {base}=await start(t);
 for(const[range,status,bytes,first]of [['bytes=0-15',206,16,0],['bytes=-8',206,8,120],['bytes=120-',206,8,120],['bytes=128-',416,undefined,undefined],['bytes=12-5',416,undefined,undefined]]){
  const r=await fetch(base+'/assets/test.mp4',{headers:{Range:range}});assert.equal(r.status,status);
  if(bytes){assert.equal(r.headers.get('content-type'),'video/mp4');assert.equal(r.headers.get('content-length'),String(bytes));const body=new Uint8Array(await r.arrayBuffer());assert.equal(body.length,bytes);assert.equal(body[0],first);}else{assert.equal(r.headers.get('content-range'),'bytes */128');await r.text();}
 }
 const head=await fetch(base+'/assets/test.mp4',{method:'HEAD',headers:{Range:'bytes=0-15'}});assert.equal(head.status,200);assert.equal(head.headers.get('content-length'),'128');assert.equal(await head.text(),'');
 const stale=await fetch(base+'/assets/test.mp4',{headers:{Range:'bytes=0-15','If-Range':'Thu, 01 Jan 1970 00:00:00 GMT'}});assert.equal(stale.status,200);await stale.arrayBuffer();
});
test('compression negotiation respects quality zero and cached output is reused',async t=>{
 const {base,events}=await start(t);
 for(const[accept,encoding,status]of [['br;q=0, gzip;q=1','gzip',200],['br;q=1, gzip;q=0.5','br',200],['br;q=1, gzip;q=0.5','br',200],['gzip;q=0, br;q=0',null,200],['identity;q=0, *;q=0',null,406]]){
  const r=await fetch(base+'/assets/test.js',{headers:{'Accept-Encoding':accept}});assert.equal(r.status,status);assert.equal(r.headers.get('content-encoding'),encoding);await r.arrayBuffer();
 }
 assert.ok(events.some(e=>e.event==='static-cache'&&e.reason==='cache-hit'));
});
test('conditional requests remain protected after logout and HTML stays uncached',async t=>{
 let authorized=true;
 const gate=async(req,res)=>{if(authorized)return false;res.writeHead(401,{'Cache-Control':'no-store'});res.end();return true;};
 const {base}=await start(t,{gate});
 const r=await fetch(base+'/assets/test.js');const etag=r.headers.get('etag');assert.equal(r.headers.get('cache-control'),'private, no-cache');await r.arrayBuffer();
 const cached=await fetch(base+'/assets/test.js',{headers:{'If-None-Match':etag}});assert.equal(cached.status,304);
 const html=await fetch(base+'/index.html');assert.equal(html.headers.get('cache-control'),'no-store');const htmltag=html.headers.get('etag');await html.text();
 const page=await fetch(base+'/index.html',{headers:{'If-None-Match':htmltag}});assert.equal(page.status,200);await page.text();
 authorized=false;const denied=await fetch(base+'/assets/test.js',{headers:{'If-None-Match':etag}});assert.equal(denied.status,401);assert.equal(denied.headers.get('cache-control'),'no-store');
});

test('revalidating a compressed asset needs no compression cache lookup', async t => {
 const {base, events} = await start(t);
 const headers = {'Accept-Encoding':'gzip'};
 const url = base + '/assets/test.js';
 const initial = await fetch(url, {headers});
 await initial.arrayBuffer();
 const count = () => events.filter(e => e.event === 'static-cache').length;
 const before = count();
 const cached = await fetch(url, {headers:{...headers, 'If-None-Match':initial.headers.get('etag')}});
 assert.equal(cached.status, 304);
 assert.equal(cached.headers.get('content-encoding'), 'gzip');
 assert.equal(count(), before);
});
