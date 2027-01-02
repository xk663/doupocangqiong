(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('./tavern-core.js'));else root.TavernWiring=factory(root.TavernCore);})(typeof globalThis!=='undefined'?globalThis:this,function(core){
 const lore = typeof module === 'object' && module.exports ? require('./lorebook-core.js') : globalThis.LorebookCore;
 'use strict';
 function pattern(value,legacy=false){
  const text=String(value);
  if(text.length>4096)throw Error('正则表达式超过 4096 字符');
  const m=text.match(/^\/([\s\S]*)\/([a-z]*)$/i);
  return new RegExp(m?m[1]:text,m?m[2]:legacy?'g':'');
 }
 function macros(value,params,escape){
  return String(value??'').replace(/\{\{\s*(user|char|location|scenario|personality|description)\s*\}\}/gi,(whole,key)=>{
   const name=key.toLowerCase();
   if(!Object.hasOwn(params||{},name))return whole;
   const text=String(params[name]??'');
   return escape?text.replace(/[\n\r\t\v\f\0.^$*+?{}[\]\\/|()]/g,ch=>({'\n':'\\n','\r':'\\r','\t':'\\t','\v':'\\v','\f':'\\f','\0':'\\0'})[ch]||'\\'+ch):text;
  });
 }
 function applies(s,row){
  if(!s||s.disabled||typeof s.findRegex!=='string'||!s.findRegex)return false;
  if(Array.isArray(s.placement)){
   const mode=row.layer===0?'display':row.layer===1?'prompt':row.layer;
   const source=row.source??({user:1,assistant:2})[row.role];
   if(mode!=='test'&&(!s.placement.includes(source)||
    !(mode==='display'?s.markdownOnly:mode==='prompt'?s.promptOnly||(source===5&&!s.markdownOnly):!s.markdownOnly&&!s.promptOnly)))return false;
   if(row.edit&&!s.runOnEdit)return false;
  }else{
   const p=Number(s.placement??0);
   if(![0,1,2].includes(p)||(p!==2&&p!==row.layer)||(s.promptOnly&&row.layer===0))return false;
   if(s.targetRole&&s.targetRole!=='all'&&s.targetRole!==row.role)return false;
  }
  const depth=row.depth;
  return typeof depth!=='number'||!(s.minDepth!=null&&s.minDepth!==''&&Number(s.minDepth)>=-1&&depth<Number(s.minDepth)||
   s.maxDepth!=null&&s.maxDepth!==''&&Number(s.maxDepth)>=0&&depth>Number(s.maxDepth));
 }
 function transform(row,scripts){
  return (scripts||[]).reduce((out,s)=>{
   if(!out||!applies(s,row))return out;
   try{
    if(!Array.isArray(s.placement))return out.replace(pattern(s.findRegex,true),String(s.replaceString||'').replace(/\{\{match\}\}/g,()=>'$&'));
    const mode=Number(s.substituteRegex);
    const find=mode===1||mode===2?macros(s.findRegex,row.params,mode===2):s.findRegex;
    const trims=(Array.isArray(s.trimStrings)?s.trimStrings:[]).map(t=>macros(t,row.params)).filter(Boolean);
    const replacement=String(s.replaceString??'').replace(/\{\{match\}\}/gi,'$0');
    return out.replace(pattern(find),(...args)=>{
     const last=args.at(-1),named=typeof last==='object'&&last!==null;
     const groups=args.slice(0,named?-3:-2);
     const expanded=replacement.replace(/\$(\d+)|\$<([^>]+)>/g,(_,n,name)=>{
      const captured=n?groups[Number(n)]:named&&Object.hasOwn(last,name)?last[name]:'';
      return trims.reduce((v,trim)=>v.replaceAll(trim,''),String(captured??''));
     });
     return macros(expanded,row.params);
    });
   }catch{return out;}
  },String(row.text??''));
 }
 function regex(text,scripts,layer,role,depth,params){
  return transform({text,layer,role,depth,params},scripts);
 }
 const builtinPattern = '<upstore>([\\s\\S]*?)</upstore>';
 function isolated(scripts,layer){
  return (scripts||[]).some(s=>s&&!s.disabled&&s.findRegex&&(Array.isArray(s.placement)?
   [1,2,3,5,6].some(source=>applies(s,{layer,source})):
   (s.findRegex!==builtinPattern||s.replaceString)&&[0,1].includes(layer)&&(Number(s.placement)===layer||Number(s.placement)===2)));
 }
 function nativeScript(s,id){
  const native=Array.isArray(s.placement),legacy=Number(s.placement??0);
  return {...s,id,scriptName:String(s.scriptName||'').trim(),findRegex:native?s.findRegex:(/^\/[\s\S]*\/[a-z]*$/i.test(s.findRegex)?s.findRegex:'/'+s.findRegex.replace(/(^|[^\\])\//g,'$1\\/')+'/g'),
   replaceString:String(s.replaceString??''),trimStrings:Array.isArray(s.trimStrings)?s.trimStrings:[],
   placement:native?s.placement:[...(legacy!==0&&(!s.targetRole||['all','user'].includes(s.targetRole))?[1]:[]),...(s.targetRole==='user'?[]:[2])],
   disabled:!!s.disabled,markdownOnly:native?!!s.markdownOnly:legacy!==1&&!s.promptOnly,
   promptOnly:native?!!s.promptOnly:legacy!==0,runOnEdit:!!s.runOnEdit,substituteRegex:Number(s.substituteRegex)||0,
   minDepth:s.minDepth==null||s.minDepth===''?null:Number(s.minDepth),maxDepth:s.maxDepth==null||s.maxDepth===''?null:Number(s.maxDepth)};
 }
 function importScripts(data,makeId){
  const rows=Array.isArray(data)?data:[data];
  if(!rows.length||rows.length>256)throw Error('文件须包含 1 至 256 条正则脚本');
  return rows.map((s,i)=>{
   if(!s||typeof s.scriptName!=='string'||!s.scriptName.trim()||typeof s.findRegex!=='string'||
    !Array.isArray(s.placement)||s.placement.some(n=>!Number.isInteger(n))||
    (s.trimStrings!=null&&(!Array.isArray(s.trimStrings)||s.trimStrings.some(t=>typeof t!=='string')))||
    (s.replaceString!=null&&typeof s.replaceString!=='string'))throw Error('第 '+(i+1)+' 条不是有效的酒馆正则脚本');
   return nativeScript(s,makeId());
  });
 }
 function presetFor(chat,presets,settings,override){
  return override||(presets||[]).find(p=>p.id===chat?.presetId)||(presets||[]).find(p=>p.id===settings?.activePresetId)||(presets||[])[0]||{};
 }
 function scriptsFor(global,card,preset){
  const list=value=>Array.isArray(value)?value:[];
  return [...list(global),...list(preset?.st_fields?.extensions?.regex_scripts??preset?.extensions?.regex_scripts),
   ...list(card?.extensions?.regex_scripts)];
 }
 let worker=null,queue=Promise.resolve(),blocked=new Set();
 function run(rows,scripts){
  const signature=JSON.stringify(scripts);
  async function job(){
   if(blocked.has(signature))throw Error('正则执行超时，请修改或停用该规则');
   if(!worker){
    const code=[pattern,macros,applies,transform].map(fn=>fn.toString()).join('\n')+'\nonmessage=e=>{try{const {rows,scripts}=e.data;postMessage({result:rows.map(r=>{if(r.text.length>500000)throw Error("单段正则输入超过 50 万字符");const s=transform(r,scripts);if(s.length>1000000)throw Error("正则输出过长");return s;})});}catch(err){postMessage({error:String(err.message)});}}';
    if(typeof Worker==='undefined' && typeof module==='object' && module.exports){
      const Thread=require('node:worker_threads').Worker;
      const thread=new Thread("const {parentPort}=require('node:worker_threads');global.postMessage=v=>parentPort.postMessage(v);"+code+"; parentPort.on('message',data=>onmessage({data}));",{eval:true});
      worker={postMessage:v=>thread.postMessage(v),terminate:()=>thread.terminate()};
      const adapter=worker;thread.on('message',data=>adapter.onmessage({data}));thread.on('error',e=>adapter.onerror(e));thread.unref();
    }else{
      const url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));
      try{worker=new Worker(url);}finally{URL.revokeObjectURL(url);}
    }
   }
   return new Promise((resolve,reject)=>{
    function stop(){worker.terminate();worker=null;}
    const timer=setTimeout(()=>{stop();if(blocked.size>=64)blocked.clear();blocked.add(signature);reject(Error('正则执行超时，请修改或停用该规则'));},1500);
    worker.onmessage=e=>{clearTimeout(timer);e.data.error?reject(Error(e.data.error)):resolve(e.data.result);};
    worker.onerror=()=>{clearTimeout(timer);stop();reject(Error('正则工作线程不可用'));};
    worker.postMessage({rows,scripts});
   });
  }
  const task=queue.then(job);queue=task.catch(()=>{});return task;
 }
 async function prepared(assemble, args, scripts){
  args[9]=true;
  args[8]={scripts};
  return assemble(...args);
 }
 function options(settings){return lore.settings(settings);}

 function runLoreInWorker(input, books, opts) {
  const code = 'const lore=('+lore.createLorebookCore.toString()+')();const estimateTokens='+core.estimateTokens.toString()+';'
    +'onmessage=e=>{try{const {input,books,opts}=e.data;const trace=[];postMessage({evaluation:lore.evaluate(input,books,{...opts,trace},estimateTokens),trace});}'
    +'catch(error){postMessage({error:error.message});}}';
  return new Promise((resolve,reject)=>{
    let worker, timer;
    function done(error,value) {
      clearTimeout(timer);
      if(worker) worker.terminate();
      if(error) reject(error); else resolve(value);
    }
    if(typeof Worker==='undefined' && typeof module==='object' && module.exports){
      const Thread=require('node:worker_threads').Worker;
      worker=new Thread("const {parentPort}=require('node:worker_threads');global.postMessage=v=>parentPort.postMessage(v);"+code+";parentPort.on('message',data=>onmessage({data}));",{eval:true});
      worker.on('message',receive);
      worker.on('error',()=>done(Error('世界书工作线程不可用')));
    } else {
      const url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));
      try{worker=new Worker(url);}finally{URL.revokeObjectURL(url);}
      worker.onmessage=e=>receive(e.data);
      worker.onerror=()=>done(Error('世界书工作线程不可用'));
    }
    function receive(data){done(data.error?Error(data.error):null,data);}
    timer=setTimeout(()=>done(Error('世界书正则匹配超时，请修改或关闭耗时条目')),1500);
    try{worker.postMessage({input,books,opts});}catch(error){done(error);}
  });
 }

 function authorNote(chat,history,input) {
  const note=chat.authorNote||{}, interval=Math.max(0,Math.min(100,Math.trunc(Number(note.interval)||0)));
  const count=history.filter(m=>m.role==='user').length+Number(!!input);
  return {active:interval>0&&count>0&&count%interval===0,content:String(note.content||''),
    role:lore.roles.includes(note.role)?note.role:'system',depth:Math.max(0,Math.min(999,Math.trunc(Number(note.depth??4)||0)))};
 }

 // The browser loads content packs after this adapter. Legacy lives need
 // neither a registry nor a new field, even in standalone preview hosts.
 function scenarioBook(player,chat,library){
  if(player?.scenario===undefined)return null;
  const registry=typeof module==='object'&&module.exports?require('./content-pack-core.js'):globalThis.ContentPackCore;
  if(!registry)throw Error('缺少剧本组件，请恢复原版内容包。');
  return registry.scenarioBook(player,chat,library);
 }

 function resolve(v){
  const s=v.settings||{}, chat=v.chat||{}, card=v.card||{}, cfg=options(s), trace=[];
  const ids=new Set(Array.isArray(card.lorebookIds)?card.lorebookIds:[]);
  const paused=new Set(Array.isArray(card.pausedLorebookIds)?card.pausedLorebookIds:[]);
  const library=v.books||[];
  const books=library.filter(b=>!b.scenarioOwner&&ids.has(b.id)&&!paused.has(b.id)&&!b.catalogArchive);
  const bound=scenarioBook(v.player,chat,library);
  if(bound)books.push(bound);
  const preset=presetFor(chat,v.presets,s,v.presetOverride);
  const userName=String(v.player?.name||'').trim()||'玩家', characterName=card.name||'角色';
  const macros=parameters(v.player,card,v.location);
  const scripts=scriptsFor(v.regexes,card,preset);
  const original=v.history||[];
  const rows=[{text:String(v.input??''),layer:1,role:'user',depth:0,params:macros},
   ...original.map((m,i)=>({text:String(m.content??''),layer:1,role:m.role,depth:original.length-i-Number(!v.input),params:macros}))];
  if(!v.transformed&&v.isolatedLore&&isolated(scripts,1))return run(rows,scripts).then(transformed=>resolve({...v,transformed}));
  const [input,...messages]=v.transformed||rows.map(row=>transform(row,scripts));
  const history=original.map((m,i)=>({role:m.role,content:messages[i]}));
  const conversation=history.filter(m=>m.role==='user'||m.role==='assistant');
  const note=authorNote(chat,conversation,input), generationType=v.generationType||'normal';
  const budgetPercent=Math.round(Math.max(0,(Number(preset.settings?.openai_max_context)||32768)-(Number(preset.settings?.openai_max_tokens)||1024))*cfg.contextPercent/100);
  const budget=cfg.contextPercent?Math.min(cfg.budget,budgetPercent):cfg.budget;
  const scanInput=cfg.includeNames&&input?userName+': '+input:input;
  const scanHistory=conversation.map(m=>cfg.includeNames?(m.role==='user'?userName:characterName)+': '+m.content:m.content);
  const evaluationOptions={...cfg,budget,history:scanHistory,characterName,characterTags:card.tags||[],macros,generationType,
    scanSources:{...macros,characterNote:card.extensions?.depth_prompt?.prompt||'',creatorNotes:card.creator_notes||card.creatorNotes||'',persona:v.player?.description||''},
    effects:chat.loreEffects,seed:v.seed};
  function finish(evaluation,trace) {
    const payload=evaluation.matches.map(m=>({text:m.content,layer:1,source:5,depth:m.placement.slot==='depth'?m.placement.depth:undefined,params:macros}));
    function result(values){
     const matches=evaluation.matches.map((entry,index)=>{
      const content=values[index];
      const substituted=Object.values(macros).some(value=>String(value).includes('{{')&&content.includes(value));
      return {...entry,content,...(content!==entry.content||substituted?{literal:true}:{})};
     }).filter(entry=>entry.content.trim());
     return {userName,preset,input,history,matches,trace,effects:evaluation.effects,used:evaluation.used,note,
      options:{...cfg,budget},books:books.map(b=>({id:b.id,name:b.name})),inactiveBooks:library.filter(b=>!b.scenarioOwner&&paused.has(b.id)&&ids.has(b.id)).map(b=>({id:b.id,name:b.name})),
      missingIds:[...ids].filter(id=>!library.some(b=>b.id===id)),scripts,regexParams:macros};
    }
    const worldScripts=scripts.filter(script=>Array.isArray(script.placement)&&applies(script,{layer:1,source:5}));
    if(v.isolatedLore&&worldScripts.length&&payload.length)return run(payload,worldScripts).then(result);
    return result(payload.map(row=>transform(row,worldScripts)));
  }
  if(v.isolatedLore&&lore.hasRegex(books,macros))return runLoreInWorker(scanInput,books,evaluationOptions).then(result=>finish(result.evaluation,result.trace));
  return finish(core.evaluateLorebooks(scanInput,books,{...evaluationOptions,trace}),trace);
 }
 function parameters(player,card,location){
  return {user:String(player?.name||'').trim()||'玩家',char:card?.name||'角色',location:location||'',
   scenario:card?.scenario||'',personality:card?.personality||'',description:card?.description||''};
 }
 async function stored(text,role,scripts,params){
  const row={text,role,layer:'stored',params};
  const matching=(scripts||[]).filter(s=>Array.isArray(s.placement)&&applies(s,row));
  return matching.length?(await run([row],matching))[0]:text;
 }
 return {regex,pattern,resolve,scenarioBook,options,isolated,run,prepared,applies,nativeScript,importScripts,scriptsFor,presetFor,parameters,stored};
});
