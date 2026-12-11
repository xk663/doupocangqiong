'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),vm=require('node:vm');
const {bundle,writeBundle}=require('../tools/bundle.cjs');
const {references}=require('../tools/release.cjs');
const root=path.join(__dirname,'..');

function fixture(t,html,files){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'doupo-bundle-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 for(const [file,text] of Object.entries(files)){fs.mkdirSync(path.dirname(path.join(dir,file)),{recursive:true});fs.writeFileSync(path.join(dir,file),text);}
 fs.writeFileSync(path.join(dir,'index.html'),html);
 return dir;
}
const page=head=>'<!DOCTYPE html>\n<html>\n<head>\n'+head+'\n</head>\n<body><p>kept</p></body>\n</html>\n';
const sources={'assets/js/a.js':'var a=1;function twice(x){return x*2}','assets/js/b.js':'const b=twice(a)+1;var shared=b;','assets/css/a.css':'p{color:red}','assets/css/b.css':'p{color:blue}'};
const head='<link rel="stylesheet" href="assets/css/a.css">\n<script defer src="assets/js/a.js"></script>\n<script defer src="assets/js/b.js?v=1"></script>\n<link rel="stylesheet" href="assets/css/b.css">';

test('the entry page bundles into one deferred script and one stylesheet, in document order',()=>{
 const html=fs.readFileSync(path.join(root,'index.html'),'utf8'),result=bundle(root);
 const scripts=[...html.matchAll(/<script\b[^>]*\bsrc="([^"?]+)/g)].map(m=>m[1]);
 const styles=[...html.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*href="([^"?]+)/g)].map(m=>m[1]);
 assert.deepEqual(result.scripts,scripts);assert.deepEqual(result.styles,styles);
 assert.equal(result.html.match(/<script\b/g).length,1);assert.equal(result.html.match(/rel="stylesheet"/g).length,1);
 assert.match(result.html,/<script defer src="assets\/js\/app\.js\?v=[0-9a-f]{8}"><\/script>/);
 assert.match(result.html,/<link rel="stylesheet" href="assets\/css\/app\.css\?v=[0-9a-f]{8}">/);
 for(const [file,list] of [['assets/js/app.js',scripts],['assets/css/app.css',styles]]){
  const at=list.map(name=>result.files[file].indexOf('/* '+name+' */\n'));
  assert.ok(at.every((p,i)=>p>=0&&(i===0||p>at[i-1])),file+' keeps document order');
 }
 // Everything except script and stylesheet tags is byte-for-byte the same page.
 const rest=s=>s.replace(/<script\b[^>]*>[\s\S]*?<\/script>|<link\b[^>]*rel="stylesheet"[^>]*>/g,'').replace(/^[ \t]*\r?\n/gm,'');
 assert.equal(rest(result.html),rest(html));
 assert.deepEqual(bundle(root),result,'bundling is deterministic');
});

test('joined scripts share one global scope and the cascade keeps stylesheet order',t=>{
 const dir=fixture(t,page(head),sources),result=writeBundle(dir);
 const sandbox={};vm.runInNewContext(fs.readFileSync(path.join(dir,'assets/js/app.js'),'utf8'),sandbox);
 assert.equal(sandbox.shared,3);
 const css=fs.readFileSync(path.join(dir,'assets/css/app.css'),'utf8');
 assert.ok(css.indexOf('color:red')<css.indexOf('color:blue'));
 assert.equal(fs.readFileSync(path.join(dir,'index.html'),'utf8'),result.html);
 assert.equal(result.html,'<!DOCTYPE html>\n<html>\n<head>\n<link rel="stylesheet" href="assets/css/app.css?v='+result.sha256['assets/css/app.css'].slice(0,8)+'">\n<script defer src="assets/js/app.js?v='+result.sha256['assets/js/app.js'].slice(0,8)+'"></script>\n</head>\n<body><p>kept</p></body>\n</html>\n');
});

test('bundling refuses pages whose loading or scoping it cannot reproduce',t=>{
 for(const [label,markup,changed] of [
  ['inline script',head+'\n<script>var c=1;</script>'],
  ['async script',head.replace('<script defer src="assets/js/b.js?v=1">','<script async src="assets/js/b.js">')],
  ['module script',head.replace('<script defer src="assets/js/a.js">','<script type="module" src="assets/js/a.js">')],
  ['parser-blocking script',head.replace('<script defer src="assets/js/a.js">','<script src="assets/js/a.js">')],
  ['media-scoped stylesheet',head.replace('<link rel="stylesheet" href="assets/css/b.css">','<link rel="stylesheet" media="print" href="assets/css/b.css">')],
  ['remote script',head+'\n<script defer src="https://example.com/x.js"></script>'],
  ['file listed twice',head+'\n<script defer src="assets/js/a.js"></script>'],
  ['top-level use strict',head,{'assets/js/b.js':"/* note */\n'use strict';\nconst b=twice(a);"}],
  ['@import',head,{'assets/css/b.css':'@import url(c.css);p{color:blue}'}],
  ['duplicate lexical declaration',head,{'assets/js/a.js':'let b=1;function twice(x){return x}var a=1;'}],
 ])assert.throws(()=>bundle(fixture(t,page(markup),{...sources,...changed})),/^Error: Cannot bundle /,label);
});

test('release references include responsive image candidates',()=>{
 const refs=references('index.html','<link rel="preload" as="image" imagesrcset="assets/a-1.webp 1x, assets/a-2.webp 2x"><img src="assets/b.webp" srcset="assets/b-640.webp 640w,assets/b-1280.webp 1280w">');
 for(const file of ['assets/a-1.webp','assets/a-2.webp','assets/b.webp','assets/b-640.webp','assets/b-1280.webp'])assert.ok(refs.includes(file),file);
});
