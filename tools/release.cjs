/* Static release allowlist. No upload, credential access or Git mutations. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{execFileSync}=require('node:child_process');
const {writeBundle}=require('./bundle.cjs');
const root=path.resolve(__dirname,'..');
const excluded=/^assets\/images\/xiaoyan-xuner\//;
const extensions=new Set(['.html','.css','.js','.json','.png','.jpg','.jpeg','.webp','.svg','.mp4','.woff','.woff2','.ttf','.txt']);
const backendFiles=['package.json','package-lock.json','vercel.json','hosting/vercel-proxy.ts','hosting/vercel-gate.cjs',...['serve','serve-discord','discord-gate','discord-access','discord-session-store','discord-redis-store','session-record','client-address','backend-observability','static-files','gemini-relay','release','bundle'].map(name=>'tools/'+name+'.cjs')];
function files(dir='assets'){
 return fs.readdirSync(path.join(root,dir),{withFileTypes:true}).flatMap(e=>{
  const name=dir+'/'+e.name;
  if(excluded.test(name)||e.isSymbolicLink())return [];
  return e.isDirectory()?files(name):extensions.has(path.extname(name))?[name]:[];
 });
}
function plan(){return ['index.html','map.html',...files()].sort();}
function references(file,source){
 const found=[];
 // Definite HTML/CSS references; dynamic asset literals relative to the main page.
 const pattern=file.endsWith('.html')?/(?:src|href)\s*=\s*["']([^"']+)["']/g:file.endsWith('.css')?/url\(\s*["']?([^\s)'"<>]+)["']?\s*\)/g:null;
 if(pattern)for(const m of source.matchAll(pattern))if(!m[1].includes('${'))found.push(m[1]);
 // Responsive image candidates: "url 1280w, url 2x".
 if(file.endsWith('.html'))for(const m of source.matchAll(/(?:imagesrcset|srcset)\s*=\s*["']([^"']+)["']/g))for(const candidate of m[1].split(','))if(candidate.trim())found.push(candidate.trim().split(/\s+/)[0]);
 for(const m of source.matchAll(/["'`](assets\/[\w./-]+\.(?:js|css|json|png|jpg|webp|svg|mp4)(?:\?[^"'`\s]*)?)["'`]/g))found.push('/'+m[1]);
 return [...new Set(found)].filter(x=>! /^(?:https?:|data:|blob:|#|mailto:|javascript:)/i.test(x)).map(x=>{
  x=x.split(/[?#]/)[0];return x.startsWith('/')?x.slice(1):path.posix.normalize(path.posix.join(path.posix.dirname(file),x));
 });
}
function audit(){
 const selected=plan(),set=new Set(selected),missing=[],external=new Set();
 for(const file of selected.filter(x=>/\.(html|css|js)$/.test(x)&&!x.startsWith('assets/vendor/'))){
  const source=fs.readFileSync(path.join(root,file),'utf8');
  for(const ref of references(file,source))if(!set.has(ref))missing.push({file,ref});
  if(file.endsWith('.html'))for(const m of source.matchAll(/(?:src|href)\s*=\s*["'](https?:\/\/[^"']+)["']/g))external.add(m[1]);
 }
 const tracked=fs.existsSync(path.join(root,'.git'))
  ? new Set(execFileSync('git',['ls-files','-z'],{cwd:root,encoding:'utf8'}).split('\0')) : null;
 const inventory=selected.map(file=>{const bytes=fs.readFileSync(path.join(root,file));return{file,bytes:bytes.length,sha256:crypto.createHash('sha256').update(bytes).digest('hex'),tracked:tracked?.has(file)??null};});
 return {inventory,missing,backendMissing:backendFiles.filter(file=>!fs.existsSync(path.join(root,file))),backendUntracked:tracked?backendFiles.filter(file=>!tracked.has(file)):null,external:[...external],bytes:inventory.reduce((sum,x)=>sum+x.bytes,0),untracked:tracked?inventory.filter(x=>!x.tracked).map(x=>x.file):null};
}
function build(report,{vercel=false}={}){
 if(report.missing.length||report.backendMissing.length)throw Error('引用或后端运行文件检查未通过，未生成发布包');
 const dist=path.join(root,'dist');
 fs.mkdirSync(dist,{recursive:true});
 if(fs.lstatSync(dist).isSymbolicLink())throw Error('dist must be a local directory');
 const output=fs.mkdtempSync(path.join(dist,vercel?'vercel-stage-':'release-'));
 for(const {file,sha256}of report.inventory){
  const target=path.join(output,file);fs.mkdirSync(path.dirname(target),{recursive:true});fs.copyFileSync(path.join(root,file),target);
  if(crypto.createHash('sha256').update(fs.readFileSync(target)).digest('hex')!==sha256)throw Error('文件在检查后发生变化，请重新生成发布包：'+file);
 }
 // The published entry page loads one script and one stylesheet built from the verified copies.
 const bundled=writeBundle(output);
 const unresolved=references('index.html',bundled.html).filter(ref=>!fs.existsSync(path.join(output,ref)));
 if(unresolved.length)throw Error('合并后的入口页引用缺失：'+unresolved.join(', '));
 if(vercel){
  const target=path.join(dist,'vercel');
  if(!target.startsWith(root+path.sep)||path.dirname(target)!==dist)throw Error('Invalid release target');
  const previous=fs.lstatSync(target,{throwIfNoEntry:false});
  if(previous&&!previous.isDirectory())throw Error('Vercel output must be a local directory');
  fs.rmSync(target,{recursive:true,force:true});
  fs.renameSync(output,target);
  return target;
 }
 fs.writeFileSync(path.join(output,'release-manifest.json'),JSON.stringify({createdAt:new Date().toISOString(),...report,bundle:{scripts:bundled.scripts,styles:bundled.styles,sha256:bundled.sha256}},null,2));
 fs.writeFileSync(path.join(output,'_headers'),'/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: no-referrer\n  Cache-Control: no-store\n/assets/*\n  Cache-Control: private, no-cache\n');
 return output;
}
if(require.main===module){
 const report=audit();
 console.log(JSON.stringify({files:report.inventory.length,totalMiB:Number((report.bytes/1024/1024).toFixed(2)),missing:report.missing,backendMissing:report.backendMissing,untracked:report.untracked,backendUntracked:report.backendUntracked,external:report.external,largest:report.inventory.slice().sort((a,b)=>b.bytes-a.bytes).slice(0,6)},null,2));
 const vercel=process.argv.includes('--vercel');
 if(report.missing.length||report.backendMissing.length||(process.argv.includes('--require-tracked')&&(report.untracked?.length!==0||report.backendUntracked?.length!==0)))process.exitCode=1;
 else if(vercel||process.argv.includes('--build'))console.log('发布目录：'+build(report,{vercel}));
}
module.exports={plan,references,audit};
