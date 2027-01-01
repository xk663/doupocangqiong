(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('./tavern-core.js'));else root.SaveManager=factory(root.TavernCore);})(typeof globalThis!=='undefined'?globalThis:this,function(core){
 'use strict';
 const esc=core.escapeHtml,arg=core.handlerArg;let busy=false,ui={search:'',tab:'all',sort:'recent'};
 const text=(s,n)=>typeof s==='string'?s.trim().slice(0,n):'';
 const field=(id,key)=>'save-'+key+'-'+encodeURIComponent(id);
 // v3 stores only the differing tail of each rewind history. Message IDs alone
 // are insufficient because editing or regenerating can change a message in place.
 const backupLimit = 32 * 1024 * 1024;
 const expandedPrefixLimit = 128 * 1024 * 1024;
 function checkBytes(size, label = '完整备份') {
   if (size > backupLimit) throw Error(label+'超过 32 MiB 限制');
 }
 function parseBackup(raw, label) {
   checkBytes(new Blob([raw]).size, label);
   let depth=0,quoted=false;
   for(let i=0;i<raw.length;i++){
     const c=raw[i];
     if(quoted){if(c==='\\')i++;else if(c==='"')quoted=false;}
     else if(c==='"')quoted=true;
     else if(c==='{'||c==='['){if(++depth>128)throw Error((label||'存档')+'嵌套超过 128 层');}
     else if(c==='}'||c===']')depth--;
   }
   return core.parseJSON(raw, backupLimit);
 }
 function pack(save) {
   if (save.version !== 2 || !Array.isArray(save.snapshots) || save.snapshots.length > 20) return save;
   const chats = new Map((save.tavern?.chats || []).map(chat => [chat.id, chat.messages]));
   const prefixes = [];
   const snapshots = save.snapshots.map(point => {
     const history = chats.get(point?.chatId);
     let count = 0;
     if (Array.isArray(history) && Array.isArray(point?.messages)) {
       const end = Math.min(history.length, point.messages.length);
       while (count < end && JSON.stringify(history[count]) === JSON.stringify(point.messages[count])) count++;
     }
     prefixes.push(count);
     return count ? {...point, messages:point.messages.slice(count)} : point;
   });
   if (!prefixes.some(Boolean)) return save;
   const packed = {...save, version:3, rewindPrefixes:prefixes, snapshots};
   checkPrefixes(packed);
   return packed;
 }
 function checkPrefixes(save) {
   if (save.version !== 3) return;
   const points = save.snapshots, counts = save.rewindPrefixes;
   if (!Array.isArray(points) || !Array.isArray(counts) || points.length !== counts.length || points.length > 20)
     throw Error('回溯索引格式无效');
   const chats = new Map((save.tavern?.chats || []).map(chat => [chat.id, chat.messages]));
   const sizes = new Map();
   let expandedBytes = 0;
   counts.forEach((count, index) => {
     if (count === 0) return;
     const point = points[index], history = chats.get(point?.chatId);
     if (!Number.isSafeInteger(count) || count < 0 || !Array.isArray(history) || count > history.length || !Array.isArray(point.messages))
       throw Error('回溯点引用了无效的聊天记录');
     // Cache cumulative byte lengths so each referenced message is measured once.
     const prefix = sizes.get(history) || [0];
     while (prefix.length <= count) {
       const last = prefix.length - 1;
       prefix.push(prefix[last] + new Blob([JSON.stringify(history[last])]).size + 1);
     }
     sizes.set(history, prefix);
     expandedBytes += prefix[count];
     if (expandedBytes > expandedPrefixLimit) throw Error('回溯记录展开超过 128 MiB 限制');
   });
 }
 function restorePoints(save) {
   if (save.version !== 3) return core.clone(Array.isArray(save.snapshots) ? save.snapshots : []);
   checkPrefixes(save);
   const chats = new Map((save.tavern?.chats || []).map(chat => [chat.id, chat.messages]));
   return save.snapshots.map((point, index) => {
     const count = save.rewindPrefixes[index];
     if (!count) return core.clone(point);
     return core.clone({...point, messages:chats.get(point.chatId).slice(0, count).concat(point.messages)});
   });
 }
 function serialize(save) {
   const packed = pack(core.redact(save));
   checkPrefixes(packed);
   if (usable(packed.previous)) {
     packed.previous = pack(packed.previous);
     checkPrefixes(packed.previous);
   }
   const json = JSON.stringify(packed);
   checkBytes(new Blob([json]).size);
   return json;
 }
 const object = v => !!v && typeof v === 'object' && !Array.isArray(v);
 function validateShape(save) {
   const battles=typeof module==='object'&&module.exports?require('./battle-core.js'):globalThis.BattleCore;
   function fail(path) { throw Error('存档字段格式无效：'+path); }
   function record(v,path){ if(v!=null && !object(v)) fail(path); }
   function rows(v,path,valid,max=100000){ if(v!=null && (!Array.isArray(v)||v.length>max||v.some(x=>!valid(x)))) fail(path); }
   function player(p) {
     if(!object(p))fail('player');
     if(p.skillLibrary!=null)battles.validateLibrary(p);
     for(const key of ['equipment','baseStats','performanceStats','bodySecrets','sexOrgan','sexMindset','beautyChronicle','sceneAgenda','storyQuests','summaryLedger'])record(p[key],'player.'+key);
     for(const key of ['inventory','skills','relationships','history','sensitiveZones'])rows(p[key],'player.'+key,object);
     for(const key of ['talents','freeTalents','douqiAttributes'])rows(p[key],'player.'+key,x=>typeof x==='string');
     for(const key of ['active','completed','failed','pending'])rows(p.storyQuests?.[key],'storyQuests.'+key,object);
     record(p.flameCase,'flameCase');
     rows(p.flameCase?.seen,'flameCase.seen',i=>Number.isInteger(i)&&i>=0&&i<=2,3);
     rows(p.breathPractice,'breathPractice',r=>object(r)&&typeof r.method==='string'&&typeof r.observation==='string',12);
     record(p.beautyChronicle?.records,'beautyChronicle.records');
     for(const r of Object.values(p.beautyChronicle?.records||{})){
       if(!object(r))fail('beautyChronicle.records');
       rows(r.events,'beautyChronicle.events',object);record(r.locks,'beautyChronicle.locks');
     }
     rows(p.beautyChronicle?.pending,'beautyChronicle.pending',object);
     for(const item of Object.values(p.equipment||{}))record(item,'equipment');
     for(const item of Object.values(p.bodySecrets||{}))record(item,'bodySecrets');
     for(const key of ['surfaceKinks','deepKinks'])rows(p.sexMindset?.[key],key,x=>typeof x==='string');
   }
   player(save.player);
   for(const k of ['settings','gameTime','worldState','economy','studioState','questSystem','tavern'])record(save[k],k);
   record(save.settings?.beautyApi,'settings.beautyApi');
   record(save.settings?.sceneDialogue,'settings.sceneDialogue');
   for(const key of ['quests','completed','failed'])rows(save.questSystem?.[key],'questSystem.'+key,object);
   rows(save.settings?.apis,'settings.apis',x=>object(x)&&typeof x.id==='string'&&typeof x.url==='string',1000);
   rows(save.settings?.regexScripts,'regexScripts',r=>object(r)&&typeof r.id==='string'&&typeof r.findRegex==='string',256);
   rows(save.snapshots,'snapshots',p=>object(p)&&typeof p.id==='string'&&Array.isArray(p.messages),20);
   for(const p of save.snapshots||[]){player(p.player);if(p.battle)battles.validate(p.battle);if(typeof p.chatId!=='string')fail('snapshot.chatId');rows(p.messages,'snapshot.messages',validMessage);}
   function validMessage(m){
     if(!object(m)||!['user','assistant','system'].includes(m.role)||typeof m.content!=='string')return false;
     if(m.turnBefore?.player)player(m.turnBefore.player);
     if(m.turnBefore?.battle)battles.validate(m.turnBefore.battle);
     return true;
   }
   const t=save.tavern;if(!t)return;
   for(const key of ['chats','presets','lorebooks']){
     const list=t[key];if(!Array.isArray(list)||new Set(list.map(x=>x?.id)).size!==list.length)fail('tavern.'+key);
   }
   if(t.activeChatId && !t.chats.some(c=>c.id===t.activeChatId))fail('activeChatId');
   for(const c of t.chats){
    rows(c.messages,'chat.messages',validMessage);record(c.variables,'chat.variables');
    if(c.playerState?.skillLibrary!=null)battles.validateLibrary(c.playerState);
    if(c.battle)battles.validate(c.battle);
   }
   for(const b of t.lorebooks)rows(b.entries,'lorebook.entries',e=>object(e)&&
     [e.keys,e.secondaryKeys].every(v=>v==null||Array.isArray(v)&&v.every(k=>typeof k==='string'))&&
     (e.content==null||typeof e.content==='string'));
   for(const p of t.presets){
     record(p.settings,'preset.settings');rows(p.prompts,'preset.prompts',object);
     rows(p.prompt_order,'preset.prompt_order',group=>object(group)&&Array.isArray(group.order)&&group.order.every(object));
   }
   record(t.settings,'tavern.settings');record(t.characterCard,'characterCard');
   rows(t.activeLorebookIds,'activeLorebookIds',x=>typeof x==='string');
 }
 const lifeFields=['player','gameTime','worldState','openWorldState','economy','studioState','questSystem'];
 const deviceField=/^(?:prototype|constructor|previous|(?:active|secondary|activeSecondary|beauty)?api(?:s|Id|Key|Url|Model|Settings|Config)?|key|authorization|(?:access|refresh|auth|id)?token|password|secret|clientSecret|session(?:Id|Token)?|cookie|login|credentials|discord.*|webhook.*|lastBackup.*|backupUrl|cloudBackup.*|deviceSettings|preferences|theme|tavernSettings|sceneDialogue|modelAudit|modelProbeTarget|.*model|chatCompletionSource|backend|url|endpoint|baseUrl|headers|proxyPassword|reverseProxy|customUrl|customIncludeHeaders|customIncludeBody|customExcludeBody|azureBaseUrl|vertexaiExpressProjectId|workersAiAccountId)$/i;
 function lifeIdValid(value){return typeof value==='string'&&value.trim().length>0;}
 function checkLifeTime(time){
  if(!object(time)||!Number.isSafeInteger(time.year)||time.year<1||!Number.isFinite(time.totalHours)||time.totalHours<0||
     !Number.isInteger(time.month)||time.month<1||time.month>12||!Number.isInteger(time.day)||time.day<1||time.day>30||
     !Number.isInteger(time.hour)||time.hour<0||time.hour>23||!Number.isInteger(time.minute)||time.minute<0||time.minute>59)
   throw Error('单人生文件中的游戏时间无效。');
 }
 function lifeRows(rows,label){
  if(!Array.isArray(rows)||rows.some(row=>!object(row)||!lifeIdValid(row.id))||new Set(rows.map(row=>row.id)).size!==rows.length)
   throw Error('单人生文件的'+label+'缺少有效标识或标识重复。');
  return new Map(rows.map(row=>[row.id,row]));
 }
 function lifeContents(source,reading){
  const {player,tavern,snapshots}=source,lifeId=player?.lifeId;
  if(!lifeIdValid(lifeId)||!lifeIdValid(player.name)||!object(tavern))throw Error('请先确认当前人生、角色和会话归属。');
  const sessions=lifeRows(tavern.chats,'会话'),books=lifeRows(tavern.lorebooks,'世界书'),presets=lifeRows(tavern.presets,'预设');
  const points=lifeRows(snapshots,'回溯点');
  const active=tavern.activeChatId??null;
  if(active!==null&&sessions.get(active)?.lifeId!==lifeId)throw Error('当前会话不属于本人生。');
  const selectedBooks=new Set(),selectedPresets=new Set(),pending=[];
  const scenarioId=player.scenario?.lorebookId;
  const registry=typeof module==='object'&&module.exports?require('./content-pack-core.js'):globalThis.ContentPackCore;
  function checkPlayer(owner,chat){
   if(!object(owner)||owner.lifeId!==lifeId)throw Error('角色记录与当前人生归属不符。');
   if((owner.scenario===undefined)!==(player.scenario===undefined)||owner.scenario?.lorebookId!==scenarioId)
    throw Error('存在不属于本人生的剧本记录。');
   if(owner.scenario!==undefined){
    if(!registry)throw Error('缺少剧本组件，请恢复原版内容包。');
    registry.scenarioBook(owner,chat,[books.get(scenarioId)].filter(Boolean));
   }
  }
  function includeBook(id,privateAllowed=false){
   const book=books.get(id);
   if(!book||!Array.isArray(book.entries)||book.catalogArchive)throw Error('单人生文件缺少关联世界书。');
   if(book.scenarioOwner&&(!privateAllowed||id!==scenarioId))throw Error('世界书归属与当前人生不符。');
   if(!selectedBooks.has(id)){selectedBooks.add(id);pending.push(book);}
  }
  function includePreset(id){
   if(id===''&&!presets.size)return;
   const preset=presets.get(id);
   if(!preset)throw Error('单人生文件缺少关联预设。');
   if(!selectedPresets.has(id)){selectedPresets.add(id);pending.push(preset);}
  }
  function checkEffects(effects){
   if(!Array.isArray(effects))throw Error('世界书效果记录无效。');
   for(const row of effects){
    let pair;
    if(Array.isArray(row)&&typeof row[0]==='string')try{pair=JSON.parse(row[0]);}catch{}
    if(!Array.isArray(pair)||pair.length!==2||!object(row[1]))throw Error('世界书效果引用无效。');
    includeBook(pair[0],true);
   }
  }
  function copy(value,depth=1){
   if(depth>128)throw Error('存档嵌套超过 128 层');
   if(Array.isArray(value))return value.map(item=>copy(item,depth+1));
   if(!object(value))return value;
   const result={};
   for(const [field,entry] of Object.entries(value)){
    if(deviceField.test(field.replace(/[-_]/g,''))||['__proto__','chats','lorebooks','presets','snapshots','tavern'].includes(field)||
       (field==='settings'&&presets.get(value.id)!==value)){
     if(reading)throw Error('单人生文件混入了设备配置或多余资料。');
     continue;
    }
    if(field==='lifeId'&&entry!==lifeId)throw Error('发现跨人生引用，请先核对归属。');
    if((field==='chatId'||field==='activeChatId')&&sessions.get(entry)?.lifeId!==lifeId)throw Error('会话引用与本人生不符。');
    if(field==='playerState'&&entry!==null)checkPlayer(entry);
    if(field==='turnBefore')checkPlayer(entry?.player);
    if(field==='characterCard'&&!object(entry))throw Error('角色卡格式无效。');
    if(field==='presetId'||field==='activePresetId'){
     if(!reading&&field==='presetId'&&sessions.get(value.id)===value&&!entry)continue;
     includePreset(entry);
    }
    if(field==='lorebookId'||field==='bookId')includeBook(entry,true);
    if(field==='loreEffects')checkEffects(entry);
    if(['lorebookIds','pausedLorebookIds','activeLorebookIds'].includes(field)){
     if(!Array.isArray(entry)||new Set(entry).size!==entry.length)throw Error('世界书引用格式无效。');
     for(const bookId of entry)includeBook(bookId,field==='lorebookIds'&&sessions.get(value.id)===value);
    }
    result[field]=copy(entry,depth+1);
   }
   return result;
  }
  const activePresetId=tavern.settings?.activePresetId||sessions.get(active)?.presetId||tavern.presets[0]?.id||'';
  includePreset(activePresetId);
  const activeLorebookIds=tavern.activeLorebookIds??tavern.settings?.activeLorebookIds??[];
  const library={chats:[],activeChatId:active,settings:{activePresetId},...copy({activeLorebookIds})};
  checkPlayer(player);
  for(const chat of sessions.values()){
   if(!lifeIdValid(chat.lifeId))throw Error('存在归属不清的旧会话，请先核对人生。');
   if(chat.lifeId!==lifeId){if(reading)throw Error('文件含有其他人生的会话。');continue;}
   checkPlayer(player,chat);
   if(!Array.isArray(chat.messages))throw Error('聊天消息格式无效。');
   const stored=copy(chat);
   if(!reading){
    if(!chat.characterCard)stored.characterCard=copy(tavern.characterCard);
    if(!chat.presetId)stored.presetId=activePresetId;
   }
   if(!object(stored.characterCard)||typeof stored.presetId!=='string')throw Error('会话缺少角色卡或预设。');
   library.chats.push(stored);
  }
  const selected={type:'doupo-save',scope:'life',lifeVersion:1,version:source.version,id:source.id,timestamp:source.timestamp};
  for(const field of lifeFields)selected[field]=copy(source[field]);
  selected.snapshots=[];
  for(const point of points.values()){
   const owner=sessions.get(point.chatId)?.lifeId;
   if(!owner||point.player?.lifeId!==owner)throw Error('回溯点与所属会话或人生不符。');
   if(owner!==lifeId){if(reading)throw Error('文件含有其他人生的回溯点。');continue;}
   checkPlayer(point.player);
   if(lifeFields.some(field=>!object(point[field])))throw Error('回溯点缺少完整的世界进度，请改用完整备份。');
   checkLifeTime(point.gameTime);
   selected.snapshots.push(copy(point));
  }
  const records=new Map();
  for(const record of pending)records.set(record,copy(record));
  if(reading&&records.size!==books.size+presets.size)throw Error('文件含有未关联的资料。');
  library.lorebooks=tavern.lorebooks.filter(book=>records.has(book)).map(book=>records.get(book));
  library.presets=tavern.presets.filter(preset=>records.has(preset)).map(preset=>records.get(preset));
  selected.tavern=library;
  return selected;
 }
 function validateLife(save){
  if(save?.type!=='doupo-save'||save.scope!=='life'||save.lifeVersion!==1||![2,3].includes(save.version)||
     !lifeIdValid(save.id)||!Number.isSafeInteger(save.timestamp)||save.timestamp<=0)throw Error('单人生文件标识或版本无效。');
  function fieldsOnly(record,allowed){
   if(!object(record)||Object.keys(record).some(field=>!allowed.includes(field)))throw Error('单人生文件混入了无关字段。');
  }
  fieldsOnly(save,['type','scope','lifeVersion','version','id','timestamp',...lifeFields,'tavern','snapshots',...(save.version===3?['rewindPrefixes']:[])]);
  fieldsOnly(save.tavern,['chats','activeChatId','settings','activeLorebookIds','lorebooks','presets']);
  fieldsOnly(save.tavern.settings,['activePresetId']);
  if(lifeFields.some(field=>!object(save[field])))throw Error('单人生文件缺少完整的世界进度。');
  checkLifeTime(save.gameTime);
  if(typeof save.tavern.settings.activePresetId!=='string'||!Array.isArray(save.tavern.activeLorebookIds))throw Error('单人生文件缺少启用资料。');
  checkPrefixes(save);
  validateShape(save);
  lifeContents(save,true);
  return save;
 }
 function selectLife(source){
  if(source?.version!==2||source.rewindPrefixes!==undefined)throw Error('请先展开完整存档，再导出单人生文件。');
  return validateLife(lifeContents(source,false));
 }
 let lastRewind=null;
 function rewindRecord(lifeId,points){
   const pool=[],ids=new Map();
   const snapshots=points.map(p=>({...p,messages:p.messages.map(m=>{
     const key=JSON.stringify(m);
     if(!ids.has(key)){ids.set(key,pool.length);pool.push(m);}
     return ids.get(key);
   })}));
   return {id:'rewind:'+lifeId,version:1,pool,snapshots};
 }
 function loadRewind(row){
   if(!row)return [];
   if(row.version!==1||!Array.isArray(row.pool)||!Array.isArray(row.snapshots)||row.snapshots.length>20)throw Error('回溯索引损坏');
   return row.snapshots.map(p=>({...p,messages:p.messages.map(i=>{
     if(!Number.isSafeInteger(i)||i<0||i>=row.pool.length)throw Error('回溯引用无效');
     return core.clone(row.pool[i]);
   })}));
 }
 function persistRewind(){
    if(typeof GameStore!=='undefined' && GameStore.isCreating?.())return;
   if(typeof db==='undefined'||!db||!GameState.player.lifeId||tavernState.isLoading)return;
   const life=GameState.player.lifeId,points=TimeRewind.snapshots;
   if(lastRewind?.life===life&&points.length===lastRewind.points.length&&points.every((p,i)=>p===lastRewind.points[i]))return;
   const current={life,points:points.slice()};lastRewind=current;
   const failed=()=>{if(lastRewind===current){lastRewind=null;showToast('回溯点未写入，请导出完整备份','error');}};
   try{db.tavernSettings.put(rewindRecord(life,points)).catch(failed);}catch{failed();}
 }
 function key(){return typeof SAVES_KEY==='undefined'?'doupo_saves':SAVES_KEY;}
 function read(storage=localStorage){const raw=storage.getItem(key());if(!raw)return [];const rows=parseBackup(raw);if(!Array.isArray(rows))throw Error('存档库格式异常，已停止写入以保护原数据');return rows;}
 function write(rows,storage=localStorage){if(typeof GameTabs!=='undefined'&&!GameTabs.canWrite())return false;try{if(!Array.isArray(rows))throw Error('存档库格式异常');const raw=JSON.stringify(rows);checkBytes(new Blob([raw]).size);storage.setItem(key(),raw);try{if(typeof TitleMenu!=='undefined')TitleMenu.render();}catch{}return true;}catch(e){showToast('存档写入失败，请先导出备份或释放浏览器空间','error');return false;}}
 function usable(s){return !!s&&typeof s.id==='string'&&!!s.player&&typeof s.player==='object'&&!Array.isArray(s.player);}
 function withoutPrevious(s){const c=core.clone(s);delete c.previous;return c;}
 function transition(rows,action,now=Date.now()){
  const out=core.clone(rows);const index=out.findIndex(s=>s?.id===action.id),old=out[index];
  if(action.type==='add'){
   const s=core.redact(action.snapshot);if(!usable(s)||out.some(x=>x?.id===s.id))throw Error('存档标识无效或重复');out.push({...s,name:text(action.name,60)||text(s.player.name,30)+' · 新的篇章',note:text(action.note,300),kind:'manual',updatedAt:now});return out;
  }
  if(action.type==='checkpoint'){
   const s=core.redact(action.snapshot);if(!usable(s))throw Error('恢复点无效');
   const kept=out.filter(x=>!x?.recoveryBeforeLoad||x.pinned||x.deletedAt);kept.push({...s,name:'读档前 · '+text(s.player.name,30),kind:'recovery',recoveryBeforeLoad:true,updatedAt:now});return kept;
  }
  if(index<0||!usable(old))throw Error('存档不存在或已损坏');
  if(action.type==='purge'){if(!old.deletedAt)throw Error('请先移入回收站');out.splice(index,1);return out;}
  if(action.type==='restore'){delete old.deletedAt;return out;}
  if(old.deletedAt)throw Error('请先从回收站恢复存档');
  if(action.type==='trash'){old.deletedAt=now;return out;}
  if(action.type==='pin'){old.pinned=!old.pinned;return out;}
  if(action.type==='edit'){const name=text(action.name,60);if(!name)throw Error('请输入存档名称');old.name=name;old.note=text(action.note,300);old.updatedAt=now;return out;}
  if(action.type==='overwrite'){
   const s=core.redact(action.snapshot);if(!usable(s))throw Error('当前进度无效');out[index]={...s,id:old.id,name:old.name,note:old.note,pinned:!!old.pinned,kind:old.kind||'manual',updatedAt:now,previous:withoutPrevious(old)};return out;
  }
  if(action.type==='previous'){
   if(!usable(old.previous))throw Error('没有可恢复的上一版');out[index]={...withoutPrevious(old.previous),id:old.id,name:old.name,note:old.note,pinned:!!old.pinned,updatedAt:now,previous:withoutPrevious(old)};return out;
  }
  throw Error('未知存档操作');
 }
 function rowsFiltered(rows,options=ui){return rows.filter(s=>{
  if(options.tab==='trash'?!s?.deletedAt:!!s?.deletedAt)return false;
  if(options.tab==='pinned'&&!s?.pinned)return false;if(options.tab==='recovery'&&s?.kind!=='recovery')return false;
  const q=String(options.search||'').toLocaleLowerCase();return !q||[s?.name,s?.note,s?.player?.name,s?.player?.realm,s?.worldState?.location,s?.worldState?.specificSpot].join(' ').toLocaleLowerCase().includes(q);
 }).slice().sort((a,b)=>{if(options.tab!=='trash'&&!!a?.pinned!==!!b?.pinned)return a?.pinned?-1:1;if(options.sort==='name')return String(a?.name||'').localeCompare(String(b?.name||''),'zh-CN');const delta=Number(b?.updatedAt||b?.timestamp||0)-Number(a?.updatedAt||a?.timestamp||0);return options.sort==='oldest'?-delta:delta;});}
 const size=s=>{let n=0;try{n=new Blob([typeof s==='string'?s:JSON.stringify(s)]).size;}catch{}return n>=1048576?(n/1048576).toFixed(1)+' MB':n>=1024?(n/1024).toFixed(1)+' KB':n+' B';};
 const date=value=>Number.isFinite(Number(value))&&Number(value)>0?new Date(Number(value)).toLocaleString('zh-CN'):'日期未记录';
 function summary(s){const p=s.player||{},w=s.worldState||{},t=s.gameTime||{};const chats=Array.isArray(s.tavern?.chats)?s.tavern.chats:[],active=chats.find(c=>c.id===s.tavern?.activeChatId);return {player:p.name||'未命名角色',realm:p.realm||'实力未记录',place:[w.location,w.specificSpot].filter(Boolean).join(' · ')||p.location||'地点未记录',time:t.year?`${t.year}年${t.month||'?'}月${t.day||'?'}日`:'故事日期未记录',messages:Array.isArray(active?.messages)?active.messages.length:0,full:!!s.tavern};}
 function cards(rows){const list=rowsFiltered(rows);if(!list.length)return '<div class="save-library-empty"><span>卷</span><h3>'+((ui.search||ui.tab!=='all')?'没有符合条件的存档':'尚未留下这一卷')+'</h3><p>新建存档记录完整进度，或导入已有 JSON 存档。</p></div>';
  return list.map(s=>{
   if(!usable(s))return '<article class="save-library-card"><h3>异常存档</h3><p>此条数据已保留，无法加载。请先备份浏览器数据后检查。</p></article>';
   const m=summary(s),id=arg(s.id);return `<article class="save-library-card"><div class="save-card-top"><span class="save-kind">${s.deletedAt?'回收站':s.kind==='recovery'?'读档恢复点':'手动存档'}${s.pinned?' · 已置顶':''}</span><small>${size(s)}</small></div><h3>${esc(s.name||'未命名存档')}</h3><p class="save-person">${esc(m.player)} <span>${esc(m.realm)}</span></p><p>${esc(m.place)}</p><div class="save-facts"><span>${esc(m.time)}</span><span>${m.full?m.messages+' 条当前会话消息':'旧版角色存档'}</span></div><p class="save-note">${esc(s.note||'尚未填写备注')}</p><small>${s.deletedAt?'移入回收站于':'记录于'} ${date(s.deletedAt||s.updatedAt||s.timestamp)}</small><div class="save-library-actions">${s.deletedAt?`<button class="save-action-btn primary" onclick="SaveManager.act('restore',${id})">恢复存档</button><button class="save-action-btn" onclick="exportSave(${id})">导出</button><button class="save-action-btn danger" onclick="SaveManager.act('purge',${id})">永久删除</button>`:`<button class="save-action-btn primary" onclick="loadSave(${id})">读取此卷</button><button class="save-action-btn" onclick="exportSave(${id})">导出</button><button class="save-action-btn" onclick="SaveManager.act('pin',${id})">${s.pinned?'取消置顶':'置顶'}</button>`}</div>${s.deletedAt?'':`<details><summary>管理这一卷</summary><label>存档名称<input id="${esc(field(s.id,'name'))}" maxlength="60" value="${esc(s.name||'未命名存档')}"></label><label>备注<textarea id="${esc(field(s.id,'note'))}" maxlength="300">${esc(s.note||'')}</textarea></label><div class="save-library-actions"><button class="save-action-btn" onclick="SaveManager.edit(${id})">保存名称与备注</button><button class="save-action-btn" onclick="SaveManager.act('overwrite',${id})">用当前进度覆盖</button>${usable(s.previous)?`<button class="save-action-btn" onclick="SaveManager.act('previous',${id})">恢复上一版</button>`:''}<button class="save-action-btn danger" onclick="deleteSave(${id})">移入回收站</button></div></details>`}</article>`;
  }).join('');
 }
 function blocked(){
    if(typeof GameStore!=='undefined' && GameStore.isCreating?.())return true;
    return tavernState.isLoading||(tavernState.isSending||tavernState.isEditingMemory||tavernState.isEditingLore)||((typeof SummaryUI!=='undefined'&&SummaryUI.isBusy())||(typeof ResidenceUI!=='undefined'&&ResidenceUI.isBusy()))||(typeof WorldMapBridge!=='undefined'&&WorldMapBridge.isMoving())||(typeof BeautyRoster!=='undefined'&&BeautyRoster.isBusy())||(typeof BattleBridge!=='undefined'&&BattleBridge.isSaving());}
 function checkedRead(){try{return read();}catch(e){showToast('存档库读取失败：'+e.message,'error');return null;}}
 // A title return has no entry in the manual archive. If only the local
 // mirror failed, retry just that write while the committed state is current.
 let pendingMirror=null;
 async function saveProgress(){
  if(busy||blocked()||GameTransactions.isBusy()){
   showToast('请先结束推演、移动或人物编辑，再保存进度','info');return false;
  }
  busy=true;
  try{
   if(!GameStore.canWrite())throw Error('此页面只读，请先接管游戏');
   const owner=GameState.player,chat=getActiveChat(),id=tavernState.activeChatId;
   if(!owner?.name||GameState.phase!=='game')throw Error('请先进入当前人生');
   if(!db||!tavernState.tavernSettings)throw Error('聊天数据库尚未就绪');
   if((id&&!chat)||(chat?.lifeId&&chat.lifeId!==owner.lifeId))throw Error('当前会话与人生不匹配');
   const unchanged=()=>{
    if(blocked()||GameState.phase!=='game'||GameState.player!==owner||tavernState.activeChatId!==id||getActiveChat()!==chat)
     throw Error('当前人生或会话已变化，请重新保存');
   };
   const fingerprint=()=>{
    const {settings,...progress}=GameStore.read();
    return JSON.stringify([progress,chat,TimeRewind.snapshots.map(point=>point.id)]);
   };
   if(!pendingMirror||pendingMirror.main!==tavernState.tavernSettings||pendingMirror.state!==fingerprint()){
    pendingMirror=null;
    const main=GameStorage.progressRecord(GameStore.read(),tavernState.tavernSettings,id);
    const life=owner.lifeId,points=TimeRewind.snapshots.slice();
    const rewind=life&&rewindRecord(life,points);
    await GameTransactions.write([db.chats,db.tavernSettings],async()=>{
     if(chat)await db.chats.put(chat);
     if(rewind)await db.tavernSettings.put(rewind);
     await db.tavernSettings.put(main);
    },{check:unchanged,publish(){
     tavernState.tavernSettings=main;
     if(rewind)lastRewind={life,points};
    }});
   }
   if(!GameTransactions.mirror()){
    pendingMirror={main:tavernState.tavernSettings,state:fingerprint()};
    showToast('进度已写入数据库，本地副本写入失败。请导出备份或释放空间后重试。','error');
    return false;
   }
   pendingMirror=null;
   return true;
  }catch(error){showToast('无法保存当前进度：'+error.message,'error');return false;}
  finally{busy=false;}
 }
 function create(){
  if(busy||blocked()){showToast('请先结束推演、移动或人物编辑，再保存进度','info');return false;}
  try{if(!GameState.player?.name)throw Error('请先创建角色');const rows=read(),snapshot=buildGameSnapshot(),name=document.getElementById('save-new-name')?.value,note=document.getElementById('save-new-note')?.value;const next=transition(rows,{type:'add',snapshot,name,note});if(!write(next))return false;refresh();showToast('完整进度已保存，不含 API 密钥','success');return true;}catch(e){showToast('无法存档：'+e.message,'error');return false;}
 }
 function act(type,id,details={}){
  if(busy){showToast('正在读取存档，请稍后操作','info');return false;}
  try{const rows=read(),save=rows.find(s=>s?.id===id);if(!save)throw Error('存档不存在');
   if(type==='overwrite'){if(blocked())throw Error('请先结束推演或移动');if(!GameState.player?.name)throw Error('当前没有可保存的角色');if(!confirm('用当前完整进度覆盖「'+(save.name||'存档')+'」？将保留一份上一版以便恢复。'))return false;details.snapshot=buildGameSnapshot();}
   if(type==='previous'&&!confirm('恢复「'+(save.name||'存档')+'」的上一版？当前版本也会保留，游戏进度不会立即加载。'))return false;
   if(type==='purge'&&!confirm('永久删除回收站中的「'+(save.name||'存档')+'」？此操作不可撤销，请先确认已导出备份。'))return false;
   const next=transition(rows,{...details,type,id});if(!write(next))return false;refresh();showToast(type==='trash'?'已移入回收站，可以恢复':type==='restore'?'存档已从回收站恢复':'存档更新已保存','success');return true;
  }catch(e){showToast('未更改存档：'+e.message,'error');return false;}
 }
 function edit(id){return act('edit',id,{name:document.getElementById(field(id,'name'))?.value,note:document.getElementById(field(id,'note'))?.value});}
 let restoreGeneration=0;
 const restoreGuards=new WeakMap();
 function ensureRestoreReady(){
  if(typeof GameTabs!=='undefined'&&!GameTabs.canWrite())throw Error('此页面只读，请先接管游戏');
  if(busy||blocked())throw Error('请先停止推演、移动或人物编辑，再读取存档');
 }
 function restoreFingerprint(){
  const settings=core.clone(GameState.settings||{}),tavernSettings=core.clone(tavernState.tavernSettings||{});
  // Persistence timestamps alone do not mean the player advanced the story.
  delete settings.playerSavedAt;delete tavernSettings.playerStateAt;delete tavernSettings.runtimeStateAt;
  return JSON.stringify({phase:GameState.phase,player:GameState.player,settings,
   activeChatId:tavernState.activeChatId,chats:tavernState.chats,tavernSettings,
   lorebooks:tavernState.lorebooks,presets:tavernState.presets,characterCard:tavernState.characterCard,
   activeLorebookIds:tavernState.activeLorebookIds,openWorldState:GameState.openWorldState,
   gameTime:typeof GameTime==='undefined'?null:GameTime,worldState:typeof WorldState==='undefined'?null:WorldState,
   economy:typeof Economy==='undefined'?null:Economy,studioState:typeof StudioState==='undefined'?null:StudioState,
   questSystem:typeof QuestSystem==='undefined'?null:QuestSystem,snapshots:typeof TimeRewind==='undefined'?null:TimeRewind.snapshots});
 }
 function captureRestoreGuard(){
  ensureRestoreReady();
  const guard=Object.freeze({});
  restoreGuards.set(guard,{generation:++restoreGeneration,player:GameState.player,fingerprint:restoreFingerprint()});
  return guard;
 }
 function assertRestoreGuard(guard){
  const captured=restoreGuards.get(guard);
  if(!captured||captured.generation!==restoreGeneration)throw Error('已有更新的恢复请求，已取消这次过期恢复');
  if(typeof GameTabs!=='undefined'&&!GameTabs.canWrite())throw Error('此页面只读，请先接管游戏');
  if(captured.player!==GameState.player||captured.fingerprint!==restoreFingerprint())throw Error('读取备份期间人生进度或配置已变化，请重新发起恢复');
 }
 async function restore(input,options={}){
  let guard=options.guard,locked=false,checkpointSaved=false;
  try{
   ensureRestoreReady();
   const save=validateGameSnapshot(core.redact(input));
   if(!guard)guard=captureRestoreGuard();
   assertRestoreGuard(guard);
   if(save.scope==='life')GameTransactions.assertLifeTarget(save);
   const protect=!!GameState.player?.name&&GameState.phase!=='creation';
   const name=text(options.name,60)||text(save.name,60)||text(save.player?.name,30)||'未命名存档';
   const prompt=save.scope==='life'?lifeSummary(save,options.fileSize||size(save))+'\n\n导入并进入这段人生？本机设置和其他人生将保留。'+
    (save.player.lifeId===GameState.player?.lifeId?'这会替换当前人生的会话和回溯点。':''):'读取「'+name+'」？';
   if(!confirm(prompt+(protect?'会先保存当前进度为读档恢复点。':'此操作会进入该存档的人生。')))return false;
   ensureRestoreReady();assertRestoreGuard(guard);
   busy=true;locked=true;refresh();
   if(protect){
    const next=transition(read(),{type:'checkpoint',snapshot:buildGameSnapshot()});
    assertRestoreGuard(guard);
    if(!write(next))return false;
    checkpointSaved=true;
   }
   const entering=GameState.phase!=='game';
   const result=await restoreGameSnapshot(save,{assertCurrent:()=>assertRestoreGuard(guard)});
   let persisted=result?.persisted!==false;
   if(entering){
    GameState.phase='game';showView('view-game');initGameWorld();
    if(typeof saveToLocalStorage==='function')persisted=saveToLocalStorage()!==false;
   }
   closeAllModals();
   if(!persisted)showToast('进度已加载，浏览器本地备份未保存；'+(checkpointSaved?'读档前恢复点已保留，':'')+'请导出备份','info');
   else showToast(save.scope==='life'?'人生已导入，继续对话前请确认本机模型连接':save.tavern?'完整进度已恢复':'角色已恢复；旧版存档不包含聊天历史','success');
   return true;
  }catch(e){showToast('读取未完成：'+e.message+(checkpointSaved?'；读档前恢复点仍已保留':''),'error');return false;}
  finally{
   if(guard){if(restoreGuards.get(guard)?.generation===restoreGeneration)restoreGeneration++;restoreGuards.delete(guard);}
   if(locked){busy=false;refresh();}
  }
 }
 async function load(id){
  const rows=checkedRead();if(!rows)return false;const save=rows.find(s=>s?.id===id&&!s.deletedAt);if(!usable(save)){showToast('存档不存在或已损坏','error');return false;}
  return restore(save);
 }
 function download(save,json=serialize(save)){
  const name=text(save.player?.name,30).replace(/[\\/:*?"<>|]/g,'_')||'角色';
  const blob=new Blob([json],{type:'application/json'}),url=URL.createObjectURL(blob),link=document.createElement('a');
  link.href=url;
  link.download=(save.scope==='life'?'单人生_':'斗破苍穹_')+name+'_'+String(save.id).replace(/[^\w-]/g,'_').slice(0,60)+'.json';
  link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 function lifeSummary(save,fileSize){
  const {chats,lorebooks,presets}=save.tavern;
  const info=summary(save);
  return `单人生 · ${text(info.player,30)}\n${info.time} · ${text(info.place,80)}\n${chats.length} 个会话 · ${save.snapshots.length} 个回溯点\n${lorebooks.length} 本世界书 · ${presets.length} 份预设 · ${fileSize}`;
 }
 function exportLife(){
  try{
   if(busy||blocked()||GameTransactions.isBusy())throw Error('请先结束当前操作再导出');
   if(!GameState.player?.lifeId||!GameState.player.name)throw Error('请先进入要导出的人生');
   const save=buildGameSnapshot('life');
   const json=serialize(save);
   if(!confirm(lifeSummary(save,size(json))+'\n\n仅下载这段人生，不含其他人生、模型连接或设备设置。文件包含私人聊天和角色资料，未加密，请妥善保管。\n\n确认下载？'))return false;
   download(save,json);
   showToast('已发起单人生文件下载','info');
   return true;
  }catch(error){showToast('单人生导出失败：'+error.message,'error');return false;}
 }
 async function importLife(file){
  if(!file)return false;
  try{
   checkBytes(file.size);
   const guard=captureRestoreGuard();
   const raw=await file.text();
   assertRestoreGuard(guard);
   const save=parseBackup(raw);
   if(save?.scope!=='life')throw Error('请选择单人生文件。完整存档请使用「导入 JSON」。');
   validateLife(save);
   return await restore(save,{guard,fileSize:size(raw)});
  }catch(error){showToast('单人生导入失败：'+error.message,'error');return false;}
 }
 function exportOne(id){const rows=checkedRead();if(!rows)return false;const save=rows.find(s=>s?.id===id);if(!usable(save)){showToast('存档不存在或已损坏','error');return false;}try{download(save);}catch(e){showToast('无法导出：'+e.message,'error');return false;}showToast('已发起 JSON 存档下载，请妥善保管聊天与角色资料','info');return true;}
 async function importFile(file){
  if(!file)return false;if(busy){showToast('正在读档，请稍后导入','info');return false;}
  try{checkBytes(file.size);const raw=await file.text();if(busy)throw Error('正在读档，请稍后重新导入');const save=pack(core.redact(validateGameSnapshot(parseBackup(raw))));if(!usable(save)||!Number.isFinite(Number(save.timestamp))||Number(save.timestamp)<=0)throw Error('缺少有效的存档标识或日期');const rows=read();
   if(save.scope==='life')throw Error('请使用「导入单人生」读取此文件。');
   const copy=core.clone(save);copy.id='save-'+crypto.randomUUID();delete copy.deletedAt;delete copy.recoveryBeforeLoad;copy.kind='manual';copy.name=text(copy.name,60)||'导入存档';if(rows.some(s=>s?.id===save.id))copy.name=text(copy.name+' · 导入副本',60);copy.importedAt=Date.now();if(!write([...rows,copy]))return false;refresh();showToast('存档已导入为独立副本，尚未加载','success');return true;
  }catch(e){showToast('导入失败：'+e.message,'error');return false;}
 }
 function controls(){return '<div class="save-library-toolbar"><label>搜索存档<input id="save-search" placeholder="名称、角色、地点或备注" oninput="SaveManager.filter(\'search\',this.value)"></label><label>显示<select id="save-tab" onchange="SaveManager.filter(\'tab\',this.value)"><option value="all">全部存档</option><option value="pinned">已置顶</option><option value="recovery">读档恢复点</option><option value="trash">回收站</option></select></label><label>排序<select id="save-sort" onchange="SaveManager.filter(\'sort\',this.value)"><option value="recent">最近更新</option><option value="oldest">最早更新</option><option value="name">存档名称</option></select></label></div>';}
 function open(){
  ui={search:'',tab:'all',sort:'recent'};
  showModal(`<section class="save-library"><header><span>山河留卷 · SAVE LIBRARY</span><h2>存档管理</h2><p>换设备续玩时，导出当前人生即可。完整存档还包含本机其他会话和资料库。</p></header>
   <div class="save-library-top">
    <button class="save-action-btn primary" onclick="createSave()">＋ 新建完整存档</button>
    <button class="save-action-btn" onclick="document.getElementById('save-import-file').click()">导入 JSON</button>
    <input id="save-import-file" type="file" accept=".json" hidden onchange="importSave(this.files[0]);this.value=''">
    <button class="save-action-btn" id="save-export-life" onclick="SaveManager.exportLife()">导出当前人生</button>
    <button class="save-action-btn" onclick="document.getElementById('save-import-life').click()">导入单人生</button>
    <input id="save-import-life" type="file" accept=".json" hidden onchange="SaveManager.importLife(this.files[0]);this.value=''">
   </div>
   <details class="save-new-options"><summary>新存档名称与备注（可选）</summary><label>名称<input id="save-new-name" maxlength="60" placeholder="默认使用角色名"></label><label>备注<textarea id="save-new-note" maxlength="300" placeholder="例如：进入魔兽山脉之前"></textarea></label></details>
   ${controls()}<p id="save-library-status" class="save-library-status"></p><div id="save-list-container" class="save-library-grid"></div><p class="save-library-help">移入回收站后可恢复；覆盖保留上一版。读取前保留最近一次恢复点，置顶可保留旧恢复点。导出文件包含聊天与角色资料，不含 API 密钥。</p></section>`);
  refresh();
 }
 function refresh(){const container=document.getElementById('save-list-container');if(!container)return;try{const rows=read();container.innerHTML=cards(rows);const status=document.getElementById('save-library-status');if(status)status.textContent=(busy?'正在读取存档… · ':'')+'显示 '+rowsFiltered(rows).length+' 份 · 本机 '+rows.filter(s=>!s?.deletedAt).length+' 份存档 · 回收站 '+rows.filter(s=>s?.deletedAt).length+' 份 · 存档库约 '+size(rows);}catch(e){container.innerHTML='<div class="save-library-empty"><h3>存档库暂时无法读取</h3><p>'+esc(e.message)+'</p><p>原数据未被覆盖，请保留浏览器数据并检查备份。</p></div>';}}
 function filter(key,value){if(key==='search')ui.search=text(value,120);else if(key==='tab'&&['all','pinned','recovery','trash'].includes(value))ui.tab=value;else if(key==='sort'&&['recent','oldest','name'].includes(value))ui.sort=value;refresh();}
 return {selectLife,validateLife,exportLife,importLife,validateShape,rewindRecord,loadRewind,persistRewind,pack,serialize,parseBackup,checkBytes,checkPrefixes,restorePoints,read,write,transition,rowsFiltered,summary,cards,create,saveProgress,act,edit,captureRestoreGuard,assertRestoreGuard,restore,load,exportOne,importFile,open,refresh,filter,isBusy:()=>busy};
});
