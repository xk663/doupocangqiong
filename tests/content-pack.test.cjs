const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const {functionSource}=require('./helpers/app-source.cjs');
const core=require('../assets/js/content-pack-core.js');
const doupo=require('../assets/js/doupo-content-pack.js');
const catalog=require('../assets/js/lore-catalog.js');

test('content pack core validates and freezes a reusable lore package',()=>{
 const id='sample-content-'+Date.now().toString(36);
 const pack=core.register({id,version:2,metadata:{name:'星海纪元',genre:'星际冒险',description:'可替换的星际世界观样例'},rules:['航行需要坐标与燃料'],lore:{name:'星海世界书',entries:[{id:'station',keys:['空间站','港口'],content:'空间站由多个势力共同维护。',category:'地点',enabled:true}]}});
 assert.equal(pack.id,id);assert.equal(pack.version,2);assert.equal(pack.lore.entries.length,1);
 assert.equal(Object.isFrozen(pack),true);assert.equal(Object.isFrozen(pack.lore.entries),true);
 assert.equal(core.get(id),pack);assert.ok(core.list().some(item=>item.id===id));
 assert.throws(()=>core.register({...pack}),/already registered/);
});

test('registered packs create regular lorebooks with source metadata',()=>{
 const id='factory-content-'+Date.now().toString(36);
 core.register({id,metadata:{name:'雾海志',genre:'奇幻探险',description:'测试内容包'},rules:['保持地理连续'],lore:{entries:[{id:'harbor',keys:['雾港'],content:'雾港是商旅汇聚之地。'}]}});
 let bookInput,entryInput;
 const book=core.createLorebook(id,input=>{bookInput=input;return {id:'book-id',...input};},input=>{entryInput=input;return {...input};});
 assert.equal(book.id,'book-id');assert.equal(book.contentPackId,id);assert.equal(book.contentPackVersion,1);
 assert.deepEqual(book.contentPackRules,['保持地理连续']);assert.equal(bookInput.id,undefined);
 assert.equal(entryInput.contentPackId,id);assert.equal(book.entries[0].keys[0],'雾港');
});

test('the Doupo default pack preserves the curated catalogue contract',()=>{
 assert.equal(doupo.id,'doupo');assert.equal(doupo.version,3);assert.equal(doupo.lore.entries.length,202);
 assert.equal(doupo.lore.catalogVersion,3);assert.equal(doupo.lore.catalogRevision,1);
 assert.equal(doupo.metadata.genre,'修炼奇幻');
 const book=core.createLorebook('doupo',input=>({id:'generated-book',...input}),input=>({id:'generated-entry',...input}));
 assert.equal(book.id,'generated-book');assert.equal(book.contentPackId,'doupo');assert.equal(book.catalogVersion,3);
 assert.equal(book.catalogRevision,1);assert.equal(book.entries.length,202);assert.equal(book.entries[0].contentPackId,'doupo');
});

test('game startup creates the default book through the registered pack',()=>{
 const sandbox={ContentPackCore:core,LoreCatalog:catalog,
  createLorebook:input=>({id:'startup-book',...input}),createLorebookEntry:input=>({...input})};
 vm.createContext(sandbox);vm.runInContext(functionSource('createDefaultLorebook'),sandbox);
 const book=vm.runInContext('createDefaultLorebook()',sandbox);
 assert.equal(book.id,'startup-book');assert.equal(book.contentPackId,'doupo');assert.equal(book.catalogVersion,3);
});

test('content pack browser scripts parse and expose the same registry API',()=>{
 const sandbox={LoreCatalog:catalog};vm.createContext(sandbox);
 for(const file of ['content-pack-core.js','doupo-content-pack.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../assets/js',file),'utf8'),sandbox,{filename:file});
 assert.equal(typeof sandbox.ContentPackCore.register,'function');
 assert.equal(sandbox.DoupoContentPack.id,'doupo');
 assert.equal(sandbox.ContentPackCore.get('doupo').lore.entries.length,202);
});

test('invalid packages fail before entering the registry',()=>{
 const id='bad-content-'+Date.now().toString(36);
 assert.throws(()=>core.register({id:'Bad ID',metadata:{name:'坏',genre:'坏',description:'坏'},lore:{entries:[]}}),/lowercase/);
 assert.throws(()=>core.register({id,metadata:{name:'坏',genre:'坏',description:'坏'},lore:{entries:[{id:'same',keys:['a'],content:'a'},{id:'same',keys:['b'],content:'b'}]}}),/Duplicate/);
 assert.equal(core.get(id),null);
});
