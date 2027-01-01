(function(root,factory){
 if(typeof module==='object'&&module.exports) module.exports=factory(require('./flame-bonds.js'));
 else root.FlameCore=factory(root.FlameBonds);
})(typeof globalThis!=='undefined'?globalThis:this,function(bonds){
 'use strict';
 const stages={unknown:'未获线索',heard:'听闻',traced:'发现踪迹',contact:'接触',attempt:'尝试收服',owned:'已收服',lost:'已失去',failed:'尝试失败'};
 const sources={rumor:'传闻',told:'人物告知',seen:'亲眼所见',confirmed:'正文证实',refuted:'已被推翻'};
 const text=(v,n=300)=>typeof v==='string'?v.trim().slice(0,n):'';
 const hash=s=>{let n=2166136261;for(const c of s){n^=c.charCodeAt(0);n=Math.imul(n,16777619);}return (n>>>0).toString(36);};
 // Limit repeated leads without letting a run of rumors evict an achievement.
 function retain(rows) {
  let leads=0;
  return rows.slice().reverse().filter(e=>e.kind!=='clue'||++leads<=20).reverse();
 }
 function eventRow(e) {
  return {id:text(e.id,100),turn:text(e.turn,180),kind:text(e.kind,30),source:Object.hasOwn(sources,e.source)?e.source:'rumor',
   evidence:text(e.evidence,500),time:text(e.time,100),place:text(e.place,100),nodeId:text(e.nodeId,80)};
 }
 function state(value) {
  const records={};
  for (const [rank,r] of Object.entries(value?.records||{})) {
   if (!/^([1-9]|1[0-9]|2[0-3])$/.test(rank)||!r||typeof r!=='object') continue;
   const events=retain((Array.isArray(r.events)?r.events:[]).filter(e=>e&&typeof e==='object').map(eventRow));
   const record=records[rank]={stage:Object.hasOwn(stages,r.stage)?r.stage:'unknown',holder:text(r.holder,60),events};
   if (r.control?.evidence) record.control=eventRow(r.control);
   if (r.failed===true) record.failed=true;
   if (r.lost===true) record.lost=true;
  }
  return {version:2,records,bonds:bonds.normalize(value?.bonds)};
 }
 function visible(raw){return String(raw||'').replace(/<flame_updates>[\s\S]*?(?:<\/flame_updates>|$)/gi,'').trim();}
 function extract(raw){const updates=[],errors=[];let cleaned=String(raw||'').replace(/<flame_updates>([\s\S]*?)<\/flame_updates>/gi,(_,s)=>{try{if(s.length>16000)throw Error('异火记录过长');const a=JSON.parse(s);if(!Array.isArray(a)||a.length>8)throw Error('每轮最多8项异火记录');updates.push(...a);}catch(e){errors.push(e.message);}return '';});if(/<flame_updates>/i.test(cleaned)){errors.push('异火记录未结束');cleaned=visible(cleaned);}return {cleaned:cleaned.trim(),updates,errors};}
 function bodyText(raw) {
  const prose=String(raw||'').replace(/<(thinking|think|sum|vars|option|ui_sys|branches|upstore|world_action|[a-z_]+_updates)\b[^>]*>[\s\S]*?(?:<\/\1>|$)/gi,'\n')
   .replace(/(?:^|\n)##[ \t]*(?:thinking|think|sum|vars|option)[ \t]*\r?\n[\s\S]*?(?=\n##\s|$)/gi,'\n');
  const main=prose.match(/<maintext>([\s\S]*?)<\/maintext>/i)||prose.match(/(?:^|\n)##\s*maintext\s*\n([\s\S]*?)(?=\n##\s|$)/i);
  return main ? main[1] : prose;
 }
 const indirect=/据说|传闻|听说|听闻|传言|据传|转述|声称|谣言|传说|传出|告诉|据称|传来消息|说[，：]|或许|可能|假如|假设|如果|倘若|若是|一旦|要是|曾经|当年|昔日|过去|当初|往昔|打算|计划|准备(?:尝试|开始|炼化|收服)|想要|希望|决定|将要|差点|险些|能否|是否|似乎|仿佛|好像|做梦|梦[中见境]|幻[境象觉]|[“”「」？?]/;
 const denied=/尚未|未曾|并未|没有|未能|未成功|未收服|未炼化|不曾|并非|不是|没能|从未|不能|无法|未接触|未失去|未控制/;
 const eventKinds={contact:'discovery',attempt:'refine',interrupted:'refine',owned:'refine',partial:'refine',lost:'loss',failed:'failure'};
 function formOf(evidence) {
  if (/借来|借用|借助|借出|借得|借火|借力|借给/.test(evidence)) return '借用力量';
  if (/残留|残迹|残焰|残火|余烬|余焰|痕迹|气息|残影|火苗/.test(evidence)) return '残留痕迹';
  if (/子火|分火|分身/.test(evidence)) return '子火';
  if (/幼生|幼火|幼年/.test(evidence)) return '幼生火种';
  if (/成熟/.test(evidence)) return '成熟火';
  return /本体|本源/.test(evidence) ? '本体' : '待核实';
 }
 function actorClause(evidence, actor, name) {
  if (!actor || /【[火人]】/.test(evidence)) return '';
  const clauses=evidence.split(/[，,。！？；;\n]/).map(part=>part.trim());
  const clause=clauses.find(part=>part.includes(name) && (part.startsWith(actor)||part.startsWith(name)));
  if (!clause) return '';
  if (clause.startsWith(actor)) return clause.slice(actor.length).replace(name,'【火】');
  return clause.replace(name,'【火】').replace(actor,'【人】');
 }
 function study(flame, evidence, actor) {
  if (!evidence.includes(flame.name) || !actor || indirect.test(evidence)) return {};
  const action=actorClause(evidence,actor,flame.name);
  if (!action) return {};
  const form=formOf(action);
  const fragment=['子火','幼生火种','残留痕迹','借用力量'].includes(form);
  const simple=action.replace(/【火】(?:的?(?:本体|本源(?:火种)?|成熟(?:异火|火种)?|子火|分火|幼生火种|幼火))?/,'【火】');
  const act=simple.replace(/^(?:(?:已经|终于|最终|亲手|亲自|彻底|顺利|刚刚|刚|已|成功))+/,'');
  if (!denied.test(action) && !/并非|不是|不实|猜测|设想|说法有误|未成真/.test(evidence)) {
   const success=/^(?:收服|炼化)了?【火】(?:成功|完成|完毕)?$|^(?:将|把)【火】(?:成功|彻底)?(?:收服|炼化)(?:了|成功|完成)?$/.test(act) ||
    /^【火】(?:已经|终于|已)?(?:被|由)【人】(?:成功|彻底|完全)?(?:收服|炼化)了?$/.test(simple);
   if (success && /成功|彻底|已经|已将|已被|已收服|已炼化|完成|完毕|顺利/.test(simple) && !/失败|失控|暂时/.test(evidence)) {
    if (!fragment && /子火|分火|幼生|幼火|借用|借力|借来|残火|残焰/.test(evidence)) return {};
    if (form==='子火'||form==='幼生火种') return {result:'partial',form};
    if (!fragment) return {result:'owned',form};
   }
   if (!fragment && (/^(?:失去|丢失)了?【火】$|^(?:将|把)【火】转交给.+$|^被.{1,15}(?:夺走|剥离)了?【火】$|^的【火】被.{0,15}(?:夺走|剥离)了?$/.test(act) ||
     /^【火】(?:已)?从【人】(?:体内|手中)(?:被.{0,12})?(?:剥离|夺走|脱离)了?$/.test(simple))) return {result:'lost',form};
  }
  const refining=/^(?:开始|尝试|着手|试图|正在|中断|停止|中止|被迫中止|未能|没能|已|了|将|把)*(?:(?:炼化|收服)了?【火】|【火】的?(?:炼化|收服))/.test(act);
  if (refining && !/借用力量|残留痕迹/.test(form)) {
   const failure=/未能(?:成功)?(?:收服|炼化)|(?:炼化|收服).{0,20}(?:失败|未果|失控)/.test(act) ||
    /[，,](?:因.{1,24}而|最终|结果|炼化|尝试)?(?:失败|未果|失控)[，,。！；]?$|[，,]因[^，,。]{1,24}而失败[，,]/.test(evidence);
   if (failure && !/没有失败|并未失败|未曾失败|失败的可能/.test(evidence)) return {result:'failed',form};
   if (!denied.test(act) && /中断|中止|停止|被迫放弃/.test(evidence)) return {result:'interrupted',form};
   if (!denied.test(act) && /开始|尝试|着手|正在|试图/.test(act)) return {result:'attempt',form};
  }
  if (denied.test(action)) return {};
  if (/^(?:暂时)?借用(?:了)?【火】/.test(act)) return {result:'contact',form:'借用力量'};
  if (/^(?:接触|触及|触碰)(?:到|了|到了)?【火】/.test(act) && form==='残留痕迹') return {result:'contact',form};
  const controlled=/^(?:暂时|暂且|暂)?(?:控制住|掌控住|压制住|稳住)了?【火】$/.test(act);
  const touched=/^(?:仍在|正在|在.{1,20}?)?(?:亲手|首次|初次)?(?:接触|触及|触碰|碰到)(?:到|了|到了)?(?:借来的)?【火】$/.test(act) && !/目睹|看见|见到|旁观|看到|见证/.test(act);
  if (controlled || touched || /^(?:在.{1,20}?)?(?:亲眼)?(?:接近|靠近|面对|见到|发现|遇见)了?【火】/.test(act) ||
    /^【火】(?:就)?在【人】眼前/.test(simple)) return {result:'contact',form,controlled,touched};
  return {};
 }
 function eventFact(flame, event, playerName) {
  if (!['confirmed','seen'].includes(event.source)) return {};
  const fact=study(flame,event.evidence,playerName);
  return eventKinds[fact.result]===event.kind ? fact : {};
 }
 function apply(value,updates,{body='',catalog=[],nodes=[],known=[],time='',turn='',playerName=''}={}){
  const next=state(value),errors=[],changes=[];
  // A newer committed turn in any chat ends this life's one-turn permissions.
  for(const row of next.bonds){
   if(turn && row.result==='borrowed' && !row.expired && row.turn!==turn){
    row.expired=true;
    changes.push(...row.order);
   }
  }
  if(!Array.isArray(updates)||!updates.length)return {state:next,changes,errors};
  const story=bodyText(body);
  // The quote must not cut a qualifier, actor or fire form out of its sentence.
  const sentences=new Set(story.split(/(?<=[。！？!?；;\n])/).flatMap(part=>{
   const s=part.trim();
   return [s,s.replace(/[。；;]$/,'')];
  }));
  for(const u of updates.slice(0,8)){
   if (bonds.isBond(u?.kind)) {
    bonds.record(u,{story,sentences,catalog,turn,time,playerName,hash},next,changes,errors);
    continue;
   }
   const f=catalog.find(f=>f.rank===Number(u?.rank)),evidence=text(u?.evidence,500);if(!f||evidence.length<5||!story.includes(evidence)||!evidence.includes(f.name)){errors.push('异火记录缺少同名正文证据');continue;}
   const old=next.records[f.rank]||{stage:'unknown',holder:'',events:[]};
   const name=text(u.holder,60);
   const claimed=Object.hasOwn(sources,u.source)?u.source:'rumor';
   const firsthand=['confirmed','seen'].includes(claimed);
   const direct=firsthand && sentences.has(evidence) && !indirect.test(evidence);
   const source=firsthand && !direct ? 'rumor' : claimed;
   const fact=direct ? study(f,evidence,playerName) : {};
   const acquired=fact.result==='owned' && name===playerName && u.stage==='owned';
   const lost=fact.result==='lost' && u.stage==='lost';
   let stage=old.stage, holder=old.holder;
   if(source!=='refuted'){
    if(stage==='unknown'&&(u.stage==='heard'||!direct))stage='heard';
    if(lost){stage='lost';holder='';}
    else if(acquired){stage='owned';holder=name;}
    else if(stage!=='owned'&&direct){
     if(u.stage==='failed'&&fact.result==='failed')stage='failed';
     if(u.stage==='attempt'&&['attempt','interrupted'].includes(fact.result))stage='attempt';
     if(u.stage==='contact'&&fact.result==='contact' || fact.result==='partial' && u.stage==='owned' && name===playerName)stage='contact';
     if(u.stage==='traced'&&!denied.test(evidence)&&/位置|踪迹|发现|找到|气息|痕迹/.test(evidence))stage='traced';
     if(name && name!==playerName && !denied.test(evidence)){
      const action=actorClause(evidence,name,f.name);
      if(study(f,evidence,name).result==='owned' || /^(?:正|仍|已|正在|现在|目前)?(?:持有|掌控|夺得)[着了]?【火】(?:的?本体)?$/.test(action))holder=name;
     }
    }
   }
   const node=source!=='refuted'&&sentences.has(evidence)&&nodes.find(n=>n.id===u.nodeId&&known.includes(n.id)&&evidence.includes(n.name));
   const validFact=acquired||lost||['attempt','interrupted','failed','contact','partial'].includes(fact.result);
   let kind=['discovery','contest'].includes(u.kind)?u.kind:'clue';
   if (direct && (u.kind==='control' || /封存|解封|失去对|无法控制|不能调动|稳定掌控|稳定控制|稳定调动|归还|失去了?.+(?:子火|分火|幼火|幼生火种)/.test(evidence))) kind='control';
   if (validFact) kind=eventKinds[fact.result];
   // A replay can lack the original actor context. Check the stored kind before reclassifying the same quote.
   const eventId=k=>hash(turn+'|'+f.rank+'|'+k+'|'+evidence);
   if(old.events.some(e=>e.evidence===evidence && e.id===eventId(e.kind)))continue;
   const id=eventId(kind);
   const date=text(u.time,100),place=text(u.place,100);
   const event={id,turn:text(turn,180),kind,source,evidence,
    time:date&&story.includes(date)?date:text(time,100)||'正文时间未明确',
    place:evidence.includes(place)?place:'',nodeId:node?.id||''};
   const updated=next.records[f.rank]={...old,stage,holder,events:retain(old.events.concat(event))};
   const observed=validFact ? fact.result : undefined;
   if (observed==='owned' && stage==='owned' || observed==='partial' && stage!=='owned') updated.control=event;
   if (observed==='lost' && stage==='lost') {updated.lost=true; updated.control=event;}
   if (observed==='failed') updated.failed=true;
   changes.push(f.rank);
  }return {state:next,changes,errors};
 }
  // Link a rebuttal only to a previously quoted claim. A shared region or fire name is insufficient.
  function eventsFor(f, events) {
    const rows = [];
    for (const e of events) {
      if (!e.evidence) continue;
      const refuted = e.source === 'refuted';
      const expired=/线索已过期|消息已失效|火种已转移|线报已失效|线索已失效/.test(e.evidence);
      if (refuted || expired && ['confirmed','seen'].includes(e.source)) {
        const matches = rows.filter(row => {
          if (!row.usable || !['rumor','told'].includes(row.source)) return false;
          const quote = row.evidence.replace(/[。！？]$/, '');
          return quote.length > f.name.length && e.evidence.includes(quote);
        });
        if (matches.length === 1) {
          matches[0].refuted = refuted;
          matches[0].expired = !refuted;
          matches[0].usable = false;
        }
      }
      rows.push({...e, index:rows.length, refuted, expired, usable:!expired && !refuted && e.evidence.includes(f.name),
        place:e.place && e.evidence.includes(e.place) ? e.place : ''});
    }
    return rows;
  }

  function nodeFor(event, nodes, known) {
    if (!event?.usable || event.source==='rumor' || /据说|传闻|听说|相传|据传|或许|可能/.test(event.evidence) || !event.nodeId || !Array.isArray(known) || !known.includes(event.nodeId)) return;
    return nodes.find(n => n.id === event.nodeId && n.name && event.evidence.includes(n.name));
  }
 function context(value,catalog=[],player={}) {
  const {records,bonds:rows}=state(value);
  const {inherited,learned,practiced,grade}=bonds.method(player,rows);
  function recentEvidence(rank,record) {
   const f=catalog.find(item=>item.rank===Number(rank));
   const events=record.events.filter(e=>e.evidence && !bonds.isBond(e.kind));
   if(!f)return events.slice(-3);
   // Keep the rebuttal in context, without presenting the disproved claim as a lead.
   return eventsFor(f,events).filter(e=>e.usable || e.source==='refuted').slice(-3)
    .map(e=>events[e.index]);
  }
  const current=Object.fromEntries(Object.entries(records).map(([rank,r])=>[rank,{
   stage:r.stage,holder:r.holder,form:r.control?formOf(r.control.evidence):undefined,
   events:recentEvidence(rank,r)
  }]));
  const recent=rows.slice(-3).map(({kind,result,evidence,time})=>({kind,result:bonds.labels[result],evidence,time}));
  return '【本次人生异火档案】只记事实，未知持有者不可按原著补齐。借火许可须复核，临时合招不代表稳定融合。待核实记录不作成功依据。\n名录：'+
   JSON.stringify(catalog.map(f=>({rank:f.rank,name:f.name})))+'\n'+
   JSON.stringify({records:current,recent,焚诀:{传承:inherited,习得:learned,修炼记录:practiced,品阶:grade||'未知'}});
 }
 const protocol='【异火事件记录】正文实际提及异火发现、争夺、接触、炼化、失败、失去、融合或情报时，可末尾追加 <flame_updates>JSON数组</flame_updates>，最多8项。格式 {"rank":19,"stage":"heard","kind":"clue","source":"rumor","evidence":"含异火全名的逐字正文原句","holder":"仅正文明确的持有者，可省略","place":"原句中的地点，可省略","nodeId":"仅地图已知节点ID，可省略","time":"正文日期，可省略"}。stage可为heard/traced/contact/attempt/owned/lost/failed；调动、封存、解除封存、控火失效或稳定控火用kind=control，逐字记录以玩家姓名开头且含火种形态的完整原句。kind可为control/clue/discovery/contest/refine/failure/loss/fusion/relation；source可为rumor/told/seen/confirmed/refuted。接触和炼化请摘录玩家实名、火名、形态和动作同句的完整原文；实际开始或中断用attempt，计划不算。失败用failed，保留已写明的原因、伤势、耗材与火种去向。仅玩家明确成功炼化或收服才用owned且holder填玩家实名，明确失去才用lost。传闻、转述、旧主、借火、子火与幼火不能证明本体归属。不改地图、资源、能力、实力。没有发生则不输出。';
 // Inventory and refinement must agree on which units are usable for protection.
 function supply(item) {
  const info=[item.name,item.type,item.category,item.status].join(' ');
  const sealed=/封存|封印|封装/.test(info);
  const physical=!/丹方|配方|残页|线索|抄本|图纸|传闻|秘籍|碎片|空瓶|失效|耗尽|已用|已毁|假货/.test(info+' '+(item.desc||''));
  const count=typeof item.qty==='number'||/^\d+$/.test(item.qty) ? Number(item.qty) : NaN;
  const qty=Number.isSafeInteger(count)&&count>=0 ? count : null;
  return {sealed,physical,qty,usable:physical&&!sealed&&qty>0};
 }
 return {stages,sources,state,visible,extract,apply,method:bonds.method,eventFact,eventsFor,nodeFor,supply,context,protocol:protocol+bonds.protocol};
});
