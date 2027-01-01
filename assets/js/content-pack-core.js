(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.ContentPackCore=factory();})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const packs=new Map();
 const ruleSets=new Map();
 function text(value,label){if(typeof value!=='string'||!value.trim())throw Error(label+' must be a non-empty string');return value.trim();}
 function identifier(value,label){
  const id=text(value,label);
  if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id))throw Error('Invalid '+label);
  return id;
 }
 function uniqueIds(values,label,allowed){
  if(!Array.isArray(values)||!values.length)throw Error(label+' list is required');
  const ids=values.map(value=>identifier(value,label));
  if(new Set(ids).size!==ids.length)throw Error('Duplicate '+label);
  for(const id of ids)if(allowed&&!allowed.includes(id))throw Error('Unknown '+label+' '+id);
  return Object.freeze(ids);
 }
 // Only application code registers rule contracts. A pack can name a contract,
 // never supply a callback. Check the actual lazy map again before committing.
 function registerRuleSet(id,{npcIds,placeIds}){
  id=identifier(id,'rule set');
  if(ruleSets.has(id))throw Error('Duplicate rule set '+id);
  ruleSets.set(id,{npcIds:uniqueIds(npcIds,'NPC'),placeIds:uniqueIds(placeIds,'place')});
 }
 function scenarios(rows,packId,version){
  if(!Array.isArray(rows))throw Error('Scenarios must be an array');
  const ids=new Set();
  return Object.freeze(rows.map(row=>{
   const scenarioId=identifier(row.scenarioId,'scenario id');
   if(ids.has(scenarioId))throw Error('Duplicate scenario id '+scenarioId);
   ids.add(scenarioId);
   const {revision,basePackId,basePackVersion,ruleSet}=row;
   if(basePackId!==packId||basePackVersion!==version||!Number.isSafeInteger(revision)||revision<1)
    throw Error('Invalid scenario version '+scenarioId);
   const rules=ruleSets.get(ruleSet);
   if(!rules)throw Error('Unknown scenario rule set '+ruleSet);
   const npcIds=uniqueIds(row.npcIds,'NPC',rules.npcIds);
   const placeIds=uniqueIds(row.placeIds,'place',rules.placeIds);
   function interval({npcId,placeId,start,end}){
    if(!npcIds.includes(npcId)||!placeIds.includes(placeId))throw Error('Unknown schedule NPC or place');
    if(!Number.isInteger(start)||!Number.isInteger(end)||start<0||start>=end||end>1440)
     throw Error('Invalid schedule interval');
    return Object.freeze({npcId,placeId,start,end});
   }
   if(!Array.isArray(row.schedule)||!Array.isArray(row.events))throw Error('Invalid scenario schedule or events');
   const schedule=row.schedule.map(interval);
   for(const npcId of npcIds){
    const slots=schedule.filter(s=>s.npcId===npcId).sort((a,b)=>a.start-b.start);
    let cursor=0;
    for(const slot of slots){
     if(slot.start<cursor)throw Error('Overlapping schedule for '+npcId);
     if(slot.start!==cursor)throw Error('Incomplete schedule for '+npcId);
     cursor=slot.end;
    }
    if(cursor!==1440)throw Error('Incomplete schedule for '+npcId);
   }
   const eventIds=new Set();
   const events=row.events.map(event=>{
    const id=identifier(event.id,'event id');
    if(eventIds.has(id))throw Error('Duplicate event id '+id);
    eventIds.add(id);
    const slot=interval(event);
    if(event.action!=='talk'||!schedule.some(s=>s.npcId===slot.npcId&&s.placeId===slot.placeId&&s.start<=slot.start&&s.end>=slot.end))
     throw Error('Invalid event condition '+id);
    return Object.freeze({id,action:event.action,...slot,content:text(event.content,'event content')});
   });
   return Object.freeze({scenarioId,revision,basePackId,basePackVersion,ruleSet,npcIds,placeIds,
    name:text(row.name,'scenario name'),opening:text(row.opening,'scenario opening'),
    schedule:Object.freeze(schedule),events:Object.freeze(events)});
  }));
 }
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
  const version=Number.isInteger(pack.version)&&pack.version>0?pack.version:1;
  return Object.freeze({
   id,version,scenarios:scenarios(pack.scenarios===undefined?[]:pack.scenarios,id,version),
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
 function identity({scenarioId,revision,basePackId,basePackVersion,ruleSet}){
  return {scenarioId,revision,basePackId,basePackVersion,ruleSet};
 }
 function matches(definition,saved){
  return Object.entries(identity(definition)).every(([key,value])=>saved?.[key]===value);
 }
 function scenarioDay({year,month,day}){
  const index=(year-1)*360+(month-1)*30+day;
  if(!Number.isSafeInteger(year)||year<1||!Number.isInteger(month)||month<1||month>12||!Number.isInteger(day)||day<1||day>30||!Number.isSafeInteger(index))
   throw Error('剧本日期无效，请核对存档。');
  return index;
 }
 function atScenarioTime(player,time){
  const saved=player?.scenario;
  if(!saved?.dailyEvents?.length)return player;
  const day=scenarioDay(time);
  if(saved.dailyEvents.every(record=>record.day===day))return player;
  return {...player,scenario:{...saved,dailyEvents:[]}};
 }
 function validEvents(definition,records){
  return Array.isArray(records)&&records.length<=definition.events.length&&
   records.every(record=>record?.revision===definition.revision&&Number.isSafeInteger(record.day)&&record.day>0&&
    definition.events.some(event=>event.id===record.id&&event.npcId===record.npcId))&&
   new Set(records.map(record=>record.id)).size===records.length;
 }
 function resolveScenario(saved){
  const definition=get(saved?.basePackId)?.scenarios.find(row=>matches(row,saved));
  if(!definition||!Array.isArray(saved.events)||!['npcIds','placeIds'].every(key=>Array.isArray(saved[key])&&
    definition[key].length===saved[key].length&&definition[key].every((id,i)=>saved[key][i]===id)))
   throw Error('找不到对应版本的剧本「'+String(saved?.scenarioId||'未知')+'」或规则，请恢复原版内容包。');
  const {events,dailyEvents=[]}=saved;
  if(!validEvents(definition,events)||!validEvents(definition,dailyEvents)||dailyEvents.some(record=>
   record.day!==dailyEvents[0].day||!events.some(first=>first.id===record.id&&first.day<=record.day)))
   throw Error('剧本事件记录无效，请恢复完整存档。');
  return definition;
 }
 function bindScenario(packId,scenarioId,lifeId,world,createBook,createEntry){
  const row=get(packId)?.scenarios.find(s=>s.scenarioId===scenarioId);
  if(!row||!lifeId)throw Error('剧本或人生不存在，请重新选择。');
  if(!row.npcIds.every(id=>world?.npcs?.some(n=>n.id===id))||!row.placeIds.every(id=>world?.nodes?.some(n=>n.id===id)))
   throw Error('剧本所需的地图或人物尚未载入，请重试。');
  // Keep undiscovered facts exclusively in the immutable local definition.
  const book=createBook({name:row.name,engineVersion:2,scenarioOwner:{lifeId,...identity(row)},
   entries:[createEntry({comment:row.name,category:'剧本',keys:[row.name],constant:true,noRecurse:true,content:row.opening})]});
  const scenario={...identity(row),npcIds:[...row.npcIds],placeIds:[...row.placeIds],lorebookId:book.id,events:[]};
  return {scenario,book};
 }
 function scenarioBook(player,chat,books){
  const saved=player?.scenario;
  if(saved===undefined)return null;
  const row=resolveScenario(saved);
  const book=books.find(b=>b.id===saved.lorebookId);
  if(!player.lifeId||!book||book.catalogArchive||book.scenarioOwner?.lifeId!==player.lifeId||!matches(row,book.scenarioOwner)||
     book.entries?.length!==1||book.entries[0]?.content!==row.opening||!book.entries[0].constant||book.entries[0].enabled===false)
   throw Error('本人生的「'+row.name+'」剧本世界书缺失或与版本不符，请恢复完整存档。');
  if(chat?.id&&(chat.lifeId!==player.lifeId||!Array.isArray(chat.lorebookIds)||!chat.lorebookIds.includes(book.id)))
   throw Error('当前会话未绑定本人生的剧本，请读取对应存档。');
  return book;
 }
 return Object.freeze({registerRuleSet,register,get,list,createLorebook,bindScenario,resolveScenario,scenarioBook,scenarioDay,atScenarioTime});
});
