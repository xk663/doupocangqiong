(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('./wutan-journey-core.js'));else root.SummaryCore=factory(root.WutanJourneyCore);})(typeof globalThis!=='undefined'?globalThis:this,function(WutanJourney){
 'use strict';const fields={realm:'斗气实力',soulRealm:'灵魂境界',alchemyLevel:'炼药水平',condition:'身体与异常'};
 const text=(v,n=300)=>typeof v==='string'?v.trim().slice(0,n):'';
 function ledger(value){return {version:1,goals:(Array.isArray(value?.goals)?value.goals:[]).filter(g=>g&&typeof g.id==='string').slice(-30).map(g=>({id:text(g.id,80),text:text(g.text,300),done:!!g.done,time:text(g.time,100)})),facts:(Array.isArray(value?.facts)?value.facts:[]).filter(f=>f&&Object.hasOwn(fields,f.field)).slice(-60).map(f=>({field:f.field,value:text(f.value,180),evidence:text(f.evidence,500),time:text(f.time,100)})),audit:(Array.isArray(value?.audit)?value.audit:[]).slice(-100).map(a=>({field:text(a.field,40),before:text(a.before,300),after:text(a.after,300),reason:text(a.reason,300),time:text(a.time,100)}))};}
 function edit(player,action,time,id){const p=JSON.parse(JSON.stringify(player)),s=ledger(p.summaryLedger);
  if(action.type==='goal'){const goal=text(action.text,300);if(!goal)throw Error('请填写目标');if(s.goals.length>=30)throw Error('最多保留30个自定目标');if(s.goals.some(g=>!g.done&&g.text===goal))throw Error('已有相同目标');s.goals.push({id,text:goal,done:false,time:text(time,100)});}
  else if(action.type==='toggle'){const g=s.goals.find(g=>g.id===action.id);if(!g)throw Error('目标不存在');g.done=!g.done;}
  else if(action.type==='fate'){
    const next={'未查':'已查','已查':'已结','已结':'未查'};
    if(!Object.hasOwn(next,p.fateProgress))throw Error('没有可标记的命格线索');
    p.fateProgress=next[p.fateProgress];
  }
  else if(action.type==='correct'){if(!Object.hasOwn(fields,action.field))throw Error('此字段请到对应模块修改');if(action.field==='realm'&&p.cultivation?.mode==='rules')throw Error('规则修炼的境界由修炼与突破结算；若需自由纠错，请先切换自由叙事');const reason=text(action.reason,300);if(!reason)throw Error('请填写纠错依据或原因');const value=text(action.value,180),old=text(p[action.field],180);if(value===old)throw Error('字段没有变化');p[action.field]=value;s.audit.push({field:action.field,before:old,after:value,reason,time:text(time,100)});s.audit=s.audit.slice(-100);}
  else throw Error('未知操作');p.summaryLedger=s;return p;
 }
 function quantities(items){const out=new Map();for(const i of Array.isArray(items)?items:[]){const name=text(i?.name,100);if(name)out.set(name,(out.get(name)||0)+(Number.isFinite(Number(i.qty))?Number(i.qty):1));}return out;}
 function compare(before,after){if(!before)return [];const result=[];for(const [key,label]of Object.entries({...fields,age:'年龄'})){const a=before[key]??'未记录',b=after[key]??'未记录';if(String(a)!==String(b))result.push({field:key,text:label+'：'+a+' → '+b});}const a=quantities(before.inventory),b=quantities(after.inventory);for(const name of new Set([...a.keys(),...b.keys()])){const delta=(b.get(name)||0)-(a.get(name)||0);if(delta)result.push({field:'inventory',text:name+' '+(delta>0?'+':'')+delta});}const old=new Set((before.skills||[]).map(s=>s.name));for(const s of after.skills||[])if(s?.name&&!old.has(s.name))result.push({field:'skills',text:'新增法门：'+s.name});return result.slice(0,30);}
 function messages(chat){return (Array.isArray(chat?.messages)?chat.messages:[]).filter(m=>m?.role==='assistant'&&typeof m.content==='string'&&!m.error&&!m.incomplete);}
 function source(chat,evidence){return messages(chat).slice().reverse().find(m=>evidence&&m.content.includes(evidence))?.id||'';}
 function timeKey(s){const m=String(s).match(/(\d+)年\s*(\d+)月\s*(\d+)日(?:\s*(\d+):(\d+))?/);if(!m)return null;return ((Number(m[1])*12+Number(m[2]))*32+Number(m[3]))*1440+(Number(m[4])||0)*60+(Number(m[5])||0);}
 function events(p,chat){const rows=[],push=(entry,type)=>{const evidence=text(entry.evidence||entry.text,500);if(evidence)rows.push({text:evidence,time:text(entry.time,100)||'正文日期未明确',kind:type,source:source(chat,evidence)});};for(const e of p.history||[])push(e,'历程');for(const e of p.exploration?.journal||[])push(e,'行旅');for(const e of p.residence?.events||[])push(e,'驻地');for(const r of Object.values(p.flameChronicle?.records||{}))for(const e of r.events||[])push(e,'异火');for(const [name,r]of Object.entries(p.beautyChronicle?.records||{}))for(const e of r.events||[])push({...e,text:name+'：'+e.text,evidence:e.evidence||e.text},'人物');for(const e of ledger(p.summaryLedger).facts)push(e,'正文状态');for(const e of ledger(p.summaryLedger).audit)push({text:'纠错 '+(fields[e.field]||e.field)+'：'+(e.before||'未知')+' → '+(e.after||'未知')+'；'+e.reason,time:e.time},'玩家纠错');const unique=new Map();rows.forEach((r,i)=>unique.set(r.time+'|'+r.text,{...r,order:i}));return [...unique.values()].sort((a,b)=>{const x=timeKey(a.time),y=timeKey(b.time);return (y===null?-Infinity:y)-(x===null?-Infinity:x)||b.order-a.order;}).slice(0,80);}
 function flameSummary(p,chat={}){
  const api=typeof module==='object'&&module.exports?require('./flame-use.js'):globalThis.FlameUse;
  const flames=api?.inspect(p,{chat});
  if(flames){
   const indices=new Map((chat.messages||[]).map((e,i)=>[chat.id+'|'+e.id,i]));
   flames.history=api.history(p,flames).map(row=>{
    const at=indices.get(row.turn), message=at==null?null:chat.messages[at+1];
    const id=row.local?'':row.turn?(message?.role==='assistant'&&message.content?.includes(row.text)?message.id:''):source(chat,row.text);
    return {...row,source:id};
   }).sort((a,b)=>(timeKey(b.time)??-Infinity)-(timeKey(a.time)??-Infinity));
  }
  return flames;
 }
 function model({player:p,world={},time='',economy={},chat={},quests={}}){const s=ledger(p.summaryLedger),turns=messages(chat).filter(m=>m.turnBefore?.player).slice(-3),changes=[];turns.forEach((m,i)=>compare(m.turnBefore.player,turns[i+1]?.turnBefore.player||p).forEach(c=>changes.push({...c,source:m.id,label:i===turns.length-1?'与上轮前相比（含回合外变化）':'相邻回合记录对比'})));
  const ruleTasks=WutanJourney?.tasks(p).active||[];
  const active=[...ruleTasks,...(p.storyQuests?.active||[]),...(p.exploration?.quests||[]).filter(q=>q.status==='active'),...(quests.quests||[]).filter(q=>q.status!=='completed'&&q.status!=='failed')],goals=[...new Map(active.map(q=>[q.id||q.name,q])).values()].slice(0,10);
  const relationships=[];
  for(const r of p.relationships||[])if(r.status==='线索待确认'||String(r.id).startsWith('rel-user-')){
    const info=[r.source,r.role,r.relation,r.status,r.location,r.attitude,r.history,r.unfinished].filter(Boolean);
    relationships.push({name:r.name,text:info.join(' · '),source:''});
  }
  if(p.traitIds?.includes('blood_debt'))relationships.push({name:'身负血仇',text:'来历待查，尚未确认仇家',source:''});
  for(const [name,r]of Object.entries(p.beautyChronicle?.records||{})){const bits=['promises','grievance','stance'].filter(k=>text(r[k],400)).map(k=>({promises:'承诺',grievance:'恩怨',stance:'立场'}[k]+'：'+r[k]));if(bits.length)relationships.push({name,text:bits.join('；'),source:source(chat,r.events?.at(-1)?.text)});}
  const flames=flameSummary(p,chat);
  const clues=[];
  const leads=flames ? (flames.active?flames.entries.map(f=>[String(f.rank),{events:f.events.filter(e=>e.usable)}]):[]) :
    Object.entries(p.flameChronicle?.records||{});
  for(const [rank,r]of leads)for(const e of (r.events||[]).slice(-2))clues.push({rank,evidence:e.evidence,time:e.time,quality:e.source,place:e.place,source:source(chat,e.evidence)});
  const current={name:p.name||'修炼者',realm:p.realm||'未记录',soul:p.soulRealm||'未记录',alchemy:p.alchemyLevel||'未记录',condition:p.condition||'尚无明确身体状态记录',place:[world.location,world.specificSpot].filter(Boolean).join(' · ')||'未明确',time:time||'正文时间尚未明确',gold:Number.isFinite(Number(economy.gold))?Number(economy.gold):'未记录'};
  const supplies=quantities(p.inventory),suggestions=[];if(goals.length)suggestions.push(goals[0].source==='wutan-journey'?{kind:'rule-task',targetView:'quests',text:'去任务页处理：'+goals[0].name}:{kind:'goal',text:'推进当前目标：'+goals[0].name});if(clues.length)suggestions.push({kind:'clue',text:'核实最近的异火线索'});if((supplies.get('水囊')||0)<1||(supplies.get('干粮')||0)<1)suggestions.push({kind:'supply',text:'出行前检查干粮与水囊'});suggestions.push({kind:'rest',text:'核对身体状况并安排休整'});
  return {current,flames,changes:changes.slice(-15).reverse(),goals,customGoals:s.goals,relationships,clues:clues.slice(-6).reverse(),events:events(p,chat),audit:s.audit.slice(-10).reverse(),suggestions:suggestions.slice(0,3)};
 }
 function context(p){const s=ledger(p.summaryLedger);return '【玩家概要校正与自定目标】校正为玩家明确记录，不授予额外物品、金币或旅行。保持现有字段未知值，不自动补全。\n'+JSON.stringify({fields:Object.fromEntries(Object.keys(fields).map(k=>[k,p[k]||'未知'])),goals:s.goals.filter(g=>!g.done),recentCorrections:s.audit.slice(-4)});}
 function visible(raw){return String(raw||'').replace(/<summary_updates>[\s\S]*?(?:<\/summary_updates>|$)/gi,'').trim();}
 function extract(raw){const updates=[],errors=[];let cleaned=String(raw||'').replace(/<summary_updates>([\s\S]*?)<\/summary_updates>/gi,(_,s)=>{try{if(s.length>10000)throw Error('概要数据过长');const a=JSON.parse(s);if(!Array.isArray(a)||a.length>4)throw Error('概要最多4个字段');updates.push(...a);}catch(e){errors.push(e.message);}return '';});if(/<summary_updates>/i.test(cleaned)){errors.push('概要块未结束');cleaned=visible(cleaned);}return {updates,errors,cleaned:cleaned.trim()};}
 function apply(player,updates,{body='',time=''}={}){const p=JSON.parse(JSON.stringify(player)),s=ledger(p.summaryLedger),changes=[],errors=[];const raw=String(body),main=raw.match(/<maintext>([\s\S]*?)<\/maintext>/i)||raw.match(/(?:^|\n)##\s*maintext\s*\n([\s\S]*?)(?=\n##\s|$)/i),story=main?main[1]:raw.replace(/<(thinking|think)>[\s\S]*?<\/\1>/gi,'').replace(/(?:^|\n)##\s*(?:thinking|think|sum|vars|option)\s*\n[\s\S]*?(?=\n##\s|$)/gi,'');const labels={realm:['斗气境界','斗气实力','实力','境界'],soulRealm:['灵魂境界'],alchemyLevel:['炼药水平','炼药品阶','炼药等级'],condition:['身体状态','身体状况','伤势','中毒状态']};
  for(const u of (Array.isArray(updates)?updates:[]).slice(0,4)){if(!u||!Object.hasOwn(fields,u.field))continue;if(u.field==='realm'&&p.cultivation?.mode==='rules'){if(u.value!==p.realm)errors.push('规则修炼的境界只能由本地突破结算');continue;}const value=text(u.value,180),evidence=text(u.evidence,500);const anchored=labels[u.field].some(label=>evidence.startsWith('你的'+label)||evidence.startsWith((p.name||'玩家')+'的'+label));if(!value||evidence.length<8||!story.includes(evidence)||!evidence.includes(value)||!anchored||/据说|传闻|或许|可能|假如|如果|曾经|当年|昔日/.test(evidence)||(u.field!=='condition'&&/并非|不是|未达到|尚未达到/.test(evidence))){errors.push('概要字段缺少明确的玩家正文证据');continue;}if(p[u.field]===value)continue;p[u.field]=value;s.facts.push({field:u.field,value,evidence,time:text(time,100)||'正文日期未明确'});changes.push(u.field);}
  if(changes.length){s.facts=s.facts.slice(-60);p.summaryLedger=s;}return {player:p,changes,errors};}
 const protocol='【玩家概要事实】仅在本轮可见正文明确说明玩家当前斗气境界、灵魂境界、炼药水平或身体状态时，可追加 <summary_updates>JSON数组</summary_updates>，最多4项。格式 {"field":"condition","value":"轻伤，尚未恢复","evidence":"你的身体状态为轻伤，尚未恢复。"}。字段仅realm/soulRealm/alchemyLevel/condition。证据须逐字摘录当前正文完整明确陈述，开头必须是“你的斗气境界/你的灵魂境界/你的炼药水平/你的身体状态”等对应字段，或以玩家姓名加“的”开头。不为满足协议制造状态陈述；原文没有明确事实就不输出，不能摘NPC、传闻、设想或历史实力。value必须是原句中的连续文字，不把休息直接认定为痊愈。不更改金币、物品、经验、地点或年龄。';
 return {fields,ledger,edit,compare,flameSummary,model,context,timeKey,visible,extract,apply,protocol};
});
