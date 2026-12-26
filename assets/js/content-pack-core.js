(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.ContentPackCore=factory();})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const packs=new Map();
 function text(value,label){if(typeof value!=='string'||!value.trim())throw Error(label+' must be a non-empty string');return value.trim();}
 function normalize(pack){
  if(!pack||typeof pack!=='object')throw Error('Content pack must be an object');
  const id=text(pack.id,'Content pack id');
  if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id))throw Error('Content pack id must use lowercase letters, numbers and hyphens');
  const metadata=pack.metadata;
  if(!metadata||typeof metadata!=='object')throw Error('Content pack metadata is required');
  const lore=pack.lore;
  if(!lore||!Array.isArray(lore.entries))throw Error('Content pack lore entries are required');
  const ids=new Set();
  const entries=lore.entries.map((entry,index)=>{
   if(!entry||typeof entry!=='object')throw Error('Content entry '+index+' must be an object');
   const entryId=text(entry.id,'Content entry id');
   if(ids.has(entryId))throw Error('Duplicate content entry id '+entryId);
   ids.add(entryId);
   if(!Array.isArray(entry.keys)||!entry.keys.length||entry.keys.some(key=>typeof key!=='string'||!key.trim()))throw Error('Content entry '+entryId+' needs non-empty string keys');
   text(entry.content,'Content entry '+entryId+' content');
   return Object.freeze({...entry,id:entryId,keys:Object.freeze([...new Set(entry.keys.map(key=>key.trim()))])});
  });
  const catalogVersion=Number.isInteger(lore.catalogVersion)&&lore.catalogVersion>0?lore.catalogVersion:null;
  const catalogRevision=Number.isInteger(lore.catalogRevision)&&lore.catalogRevision>0?lore.catalogRevision:null;
  return Object.freeze({
   id,version:Number.isInteger(pack.version)&&pack.version>0?pack.version:1,
   metadata:Object.freeze({name:text(metadata.name,'Content pack name'),genre:text(metadata.genre,'Content pack genre'),description:text(metadata.description,'Content pack description')}),
   rules:Object.freeze(Array.isArray(pack.rules)?pack.rules.map((rule,index)=>text(rule,'Content rule '+index)):[]),
   lore:Object.freeze({name:text(lore.name||metadata.name+'世界书','Lorebook name'),entries:Object.freeze(entries),catalogVersion,catalogRevision,catalogSummary:lore.catalogSummary||null}),
   creation:pack.creation?Object.freeze({...pack.creation}):null
  });
 }
 function register(pack){const value=normalize(pack);if(packs.has(value.id))throw Error('Content pack already registered: '+value.id);packs.set(value.id,value);return value;}
 function get(id){return packs.get(id)||null;}
 function list(){return [...packs.values()];}
 function createLorebook(id,createBook,createEntry){
  const pack=get(id);if(!pack)throw Error('Unknown content pack: '+id);
  if(typeof createBook!=='function'||typeof createEntry!=='function')throw Error('Lorebook factories are required');
  const overrides={name:pack.lore.name,contentPackId:pack.id,contentPackVersion:pack.version,
   contentPackMetadata:{...pack.metadata},contentPackRules:[...pack.rules],engineVersion:2,
   entries:pack.lore.entries.map(entry=>createEntry({...entry,contentPackId:pack.id,contentPackVersion:pack.version}))};
  if(pack.lore.catalogVersion)overrides.catalogVersion=pack.lore.catalogVersion;
  if(pack.lore.catalogRevision)overrides.catalogRevision=pack.lore.catalogRevision;
  if(pack.lore.catalogSummary)overrides.catalogSummary={...pack.lore.catalogSummary};
  return createBook(overrides);
 }
 return Object.freeze({register,get,list,createLorebook});
});
