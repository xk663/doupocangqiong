(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.MemoryCore=factory();})(globalThis,function(){
 'use strict';
 const clone=v=>JSON.parse(JSON.stringify(v==null?null:v));
 const list=v=>Array.isArray(v)?v:[];
 const text=(v,n=1000)=>String(v??'').trim().slice(0,n);
 function normalize(raw){const m=clone(raw||{});return {version:2,...(m.automatic===true?{automatic:true}:{}),
  small:list(m.small).filter(x=>x&&x.id&&x.text).slice(-60),large:list(m.large).filter(x=>x&&x.id&&x.text).slice(-20),
  facts:list(m.facts).filter(x=>x&&x.id&&x.text).slice(-80),threads:list(m.threads).filter(x=>x&&x.id&&x.text).slice(-30),
  stats:{messages:Number(m.stats?.messages)||0,compressed:Number(m.stats?.compressed)||0,updatedAt:Number(m.stats?.updatedAt)||0}};}
 function visible(raw){
  const s=String(raw||'').replace(/<(think|thinking|branches|option|upstore|vars|sum|world_action|\w+_updates)\b[^>]*>[\s\S]*?<\/\1>/gi,'').replace(/<(?:think|thinking)\b[^>]*>[\s\S]*$/i,'');
  const body=s.match(/<(?:maintext|content)>([\s\S]*?)<\/(?:maintext|content)>/i)||s.match(/(?:^|\n)##\s*maintext\s*\n([\s\S]*?)(?=\n##\s|$)/i);
  return (body?body[1]:s.replace(/<([\w]+_updates|vars|sum|option|upstore|world_action)>[\s\S]*?<\/\1>/gi,'').replace(/(?:^|\n)##\s*(thinking|think|vars|sum|option)\s*\n[\s\S]*?(?=\n##\s|$)/gi,'')).replace(/<[^>]*>/g,'').trim();
 }
 // Extractive excerpts, not semantic summaries; keep the beginning and the result.
 function excerpt(value,limit=420){const s=visible(value);if(s.length<=limit)return s;const half=Math.floor((limit-12)/2);return s.slice(0,half)+'\n…〔中段省略〕…\n'+s.slice(-half);}
 function build(messages,old,incremental=false){
  const m=normalize(old),rows=list(messages);
  const resume=incremental&&m.automatic&&m.stats.messages===rows.length-2 ? Math.floor(m.stats.messages/8)*8 : 0;
  const small=resume ? m.small.filter(row=>row.range?.end<=resume) : [];
  for(let start=Math.max(resume,(Math.ceil(rows.length/8)-60)*8);start<rows.length;start+=8){
   const group=rows.slice(start,start+8).map(({role,id,content},index)=>({role,id,content,position:start+index})).filter(row=>['user','assistant'].includes(row.role)&&visible(row.content));
   if(!group.length)continue;
   small.push({id:'excerpt-'+start,kind:'extractive',text:group.map(x=>'['+(x.position+1)+'楼] '+(x.role==='user'?'用户：':'正文：')+excerpt(x.content)).join('\n'),range:{start,end:start+Math.min(8,rows.length-start)},sourceMessageIds:group.map(x=>x.id).filter(Boolean),weight:group.length});
  }
  m.small=small.slice(-60);m.large=[];
  const older=m.small.slice(0,-6);
  for(let i=0;i<older.length;i+=4){const group=older.slice(i,i+4);m.large.push({id:'index-'+group[0].range.start,kind:'extractive',text:group.map(x=>'['+(x.range.start+1)+'–'+x.range.end+'楼] '+excerpt(x.text,800)).join('\n'),range:{start:group[0].range.start,end:group.at(-1).range.end},sourceMessageIds:group.flatMap(x=>x.sourceMessageIds)});}
  m.stats={messages:rows.length,compressed:m.small.length,updatedAt:Date.now()};return m;
 }
 function record(messages,previous){
  return {...build(messages,previous,true),automatic:true};
 }
 function snapshot(table){
  if(!table?.automatic)return clone(table);
  const {small,large,...manual}=table;
  return clone(manual);
 }
 function restore(table,messages){
  if(!table.automatic)return clone(table);
  const rebuilt=build(messages,table);
  rebuilt.stats.updatedAt=table.stats?.updatedAt||0;
  return rebuilt;
 }
 function recall(table,removed,budget,estimate,{query='',history=[],summaries=[],trace=[]}={}){
  const limit=Math.min(1800,budget), title='【历史记忆 · 仅作剧情参考】\n';
  if(limit<=estimate(title))return '';
  const terms=new Set();
  for(const word of query.toLowerCase().slice(0,240).match(/[\p{L}\d]+/gu)||[]){
   if(word.length>=2)terms.add(word);
   for(let index=1;index<word.length;index++)terms.add(word.slice(index-1,index+1));
  }
  const candidates=[];
  function include(start,end,content,kind,priority){
   if(!content||end>removed)return;
   const lower=content.toLowerCase();
   let score=priority;
   for(const term of terms)if(lower.includes(term))score+=Math.min(8,term.length);
   candidates.push({start,end,content,kind,score});
  }
  for(const row of summaries)include(row.start,row.end,row.text,row.kind==='chapter'?'章节':'短摘要',row.kind==='chapter'?1.5:1);
  if(history.length){
   for(let index=0;index<removed;index++){
    const row=history[index];
    if(!row||!['user','assistant'].includes(row.role))continue;
    const body=excerpt(row.content,360);
    if(body)include(index+1,index+1,body,row.role==='user'?'用户':'正文',0);
   }
  }else for(const row of list(table.small)){
   if(row.range)include(row.range.start+1,row.range.end,row.text,'摘录',0);
  }
  const picked=[],seen=new Set();
  for(const row of candidates.sort((left,right)=>right.score-left.score||right.end-left.end)){
   if(seen.has(row.content)||picked.some(item=>item.start<=row.end&&row.start<=item.end))continue;
   const label=`[${row.start===row.end?row.end:row.start+'–'+row.end}楼 · ${row.kind}] `;
   const available=limit-estimate(title+picked.map(item=>item.line).join('\n'))-estimate(label);
   if(available<10)break;
   const value=estimate(row.content)>available?excerpt(row.content,Math.max(16,Math.floor(available/1.5))):row.content;
   const line=label+value;
   if(estimate(title+[...picked.map(item=>item.line),line].join('\n'))>limit)continue;
   picked.push({...row,line});seen.add(row.content);
   if(picked.length===12)break;
  }
  picked.sort((left,right)=>left.start-right.start);
  for(const {start,end,kind,score} of picked)trace.push({start,end,kind,score});
  return picked.length?title+picked.map(item=>item.line).join('\n'):'';
 }
 function context(raw,options={}){
  const m=normalize(raw),parts=[],used=new Set(),recent=m.small.slice(-(options.smallLimit||6));
  const recentIds=new Set(recent.flatMap(x=>x.sourceMessageIds||[]));
  const old=m.large.filter(x=>x.kind==='extractive'&&!(x.sourceMessageIds||[]).some(id=>recentIds.has(id))).slice(-(options.largeLimit||4));
  function add(label,rows){const unique=rows.map(x=>x.text).filter(s=>{if(used.has(s))return false;used.add(s);return true;});if(unique.length)parts.push(label+'：\n'+unique.map(s=>'- '+s).join('\n'));}
  add('历史摘录索引',old);add('近期正文摘录',recent);add('已确认事实',m.facts.slice(-(options.factLimit||12)));add('未完事项',m.threads.slice(-8));
  return parts.length?'【内置记忆表】\n'+parts.join('\n')+'\n摘录包含省略，不是完整事实库；可按楼层核对原文。与当前状态冲突时，以最近明确消息和当前世界状态为准。':'';
 }
 function add(raw,key,value,source={}){const m=normalize(raw),t=text(value,600);if(!t||m[key].some(x=>x.text===t))return m;m[key].push({id:key+'-'+Date.now()+'-'+m[key].length,text:t,source:source.kind||'player',sourceMessageId:text(source.messageId,100),sourceId:text(source.id,100),createdAt:Date.now()});return normalize(m);}
 return {version:2,normalize,visible,excerpt,build,record,snapshot,restore,recall,context,addFact:(m,v,s)=>add(m,'facts',v,s),addThread:(m,v,s)=>add(m,'threads',v,s)};
});
