(function(root,factory){
 if(typeof module==='object'&&module.exports)module.exports=factory(require('./wutan-journey-core.js'),require('./tavern-core.js'));
 else root.SummaryCore=factory(root.WutanJourneyCore,root.TavernCore);
})(typeof globalThis!=='undefined'?globalThis:this,function(WutanJourney,core){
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
  else if(action.type==='correct'){
    const field=action.field;
    if(!Object.hasOwn(fields,field))throw Error('此字段请到对应模块修改');
    const reason=text(action.reason,300);
    if(!reason)throw Error('请填写纠错依据或原因');
    const value=text(action.value,180),old=text(p[field],180);
    if(isRank(field)&&value&&!rankKey(field,value))throw Error(field==='realm'?'斗气境界无效':'灵魂境界无效，请填写凡境、灵境、天境或帝境及其阶段');
    if(sameValue(field,value,old))throw Error('字段没有变化');
    setFact(p,field,value);
    s.audit.push({field,before:old,after:value,reason,time:text(time,100)});
    s.audit=s.audit.slice(-100);
  }
  else throw Error('未知操作');p.summaryLedger=s;return p;
 }
 function quantities(items){const out=new Map();for(const i of Array.isArray(items)?items:[]){const name=text(i?.name,100);if(name)out.set(name,(out.get(name)||0)+(Number.isFinite(Number(i.qty))?Number(i.qty):1));}return out;}
 function compare(before,after){if(!before)return [];const result=[];for(const [key,label]of Object.entries({...fields,age:'年龄'})){const a=before[key]??'未记录',b=after[key]??'未记录';if(!sameValue(key,a,b))result.push({field:key,text:label+'：'+a+' → '+b});}const a=quantities(before.inventory),b=quantities(after.inventory);for(const name of new Set([...a.keys(),...b.keys()])){const delta=(b.get(name)||0)-(a.get(name)||0);if(delta)result.push({field:'inventory',text:name+' '+(delta>0?'+':'')+delta});}const old=new Set((before.skills||[]).map(s=>s.name));for(const s of after.skills||[])if(s?.name&&!old.has(s.name))result.push({field:'skills',text:'新增法门：'+s.name});return result.slice(0,30);}
 function messages(chat){return (Array.isArray(chat?.messages)?chat.messages:[]).filter(m=>m?.role==='assistant'&&typeof m.content==='string'&&!m.error&&!m.incomplete);}
 function source(chat,evidence){return messages(chat).slice().reverse().find(m=>evidence&&m.content.includes(evidence))?.id||'';}
 function timeKey(s){const m=String(s).match(/(\d+)年\s*(\d+)月\s*(\d+)日(?:\s*(\d+):(\d+))?/);if(!m)return null;return ((Number(m[1])*12+Number(m[2]))*32+Number(m[3]))*1440+(Number(m[4])||0)*60+(Number(m[5])||0);}
 // Old saves contain system notices about settings alongside actual events.
 function history(p){
  return (p.history||[]).filter(row=>!(row.source==='cultivation'&&/^已启用(?:自由叙事|规则修炼)，/.test(row.text)))
    .map(row=>({...row,time:String(row.time||'').replace(/^开局纪年（游戏） · /,''),
      text:String(row.text||'').replace(/^(初始盘缠：\d+金币。)随身物资以所选行囊为准。$/,'$1')}));
 }
 function events(p,chat){const rows=[],push=(entry,type)=>{const evidence=text(entry.evidence||entry.text,500);if(evidence)rows.push({text:evidence,time:text(entry.time,100)||'正文日期未明确',kind:type,source:source(chat,evidence)});};for(const e of history(p))push(e,'历程');for(const e of p.exploration?.journal||[])push(e,'行旅');for(const e of p.residence?.events||[])push(e,'驻地');for(const r of Object.values(p.flameChronicle?.records||{}))for(const e of r.events||[])push(e,'异火');for(const [name,r]of Object.entries(p.beautyChronicle?.records||{}))for(const e of r.events||[])push({...e,text:name+'：'+e.text,evidence:e.evidence||e.text},'人物');for(const e of ledger(p.summaryLedger).facts)push(e,'正文状态');for(const e of ledger(p.summaryLedger).audit)push({text:'纠错 '+(fields[e.field]||e.field)+'：'+(e.before||'未知')+' → '+(e.after||'未知')+'；'+e.reason,time:e.time},'玩家纠错');const unique=new Map();rows.forEach((r,i)=>unique.set(r.time+'|'+r.text,{...r,order:i}));return [...unique.values()].sort((a,b)=>{const x=timeKey(a.time),y=timeKey(b.time);return (y===null?-Infinity:y)-(x===null?-Infinity:x)||b.order-a.order;}).slice(0,80);}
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
  for(const r of p.relationships||[])if(['单方听闻','线索待确认'].includes(r.status)||String(r.id).startsWith('rel-user-')){
    const lead=['单方听闻','线索待确认'].includes(r.status);
    const info=[r.source,r.role,!lead&&r.relation,r.status,r.location,r.status!=='单方听闻'&&r.attitude,r.history||r.desc,r.unfinished].filter(Boolean);
    relationships.push({name:r.name,text:info.join(' · '),source:''});
  }
  if(p.traitIds?.includes('blood_debt'))relationships.push({name:'身负血仇',text:'来历待查，尚未确认仇家',source:''});
  for(const [name,r]of Object.entries(p.beautyChronicle?.records||{})){const bits=['promises','grievance','stance'].filter(k=>text(r[k],400)).map(k=>({promises:'承诺',grievance:'恩怨',stance:'立场'}[k]+'：'+r[k]));if(bits.length)relationships.push({name,text:bits.join('；'),source:source(chat,r.events?.at(-1)?.text)});}
  const flames=flameSummary(p,chat);
  const clues=[];
  const leads=flames ? (flames.active?flames.entries.map(f=>[String(f.rank),{events:f.events.filter(e=>e.usable)}]):[]) :
    Object.entries(p.flameChronicle?.records||{});
  for(const [rank,r]of leads)for(const e of (r.events||[]).slice(-2))clues.push({rank,evidence:e.evidence,time:e.time,quality:e.source,place:e.place,source:source(chat,e.evidence)});
  const current={name:p.name||'修炼者',realm:p.realm||'未记录',soul:p.soulRealm||'未记录',alchemy:p.alchemyLevel||'未记录',condition:p.condition||'尚无明确身体状态记录',place:core.placeLabel(world.location,world.specificSpot)||'未明确',time:time||'正文时间尚未明确',gold:Number.isFinite(Number(economy.gold))?Number(economy.gold):'未记录'};
  const supplies=quantities(p.inventory),suggestions=[];if(goals.length)suggestions.push(goals[0].source==='wutan-journey'?{kind:'rule-task',targetView:'quests',text:'去任务页处理：'+goals[0].name}:{kind:'goal',text:'推进当前目标：'+goals[0].name});if(clues.length)suggestions.push({kind:'clue',text:'核实最近的异火线索'});if((supplies.get('水囊')||0)<1||(supplies.get('干粮')||0)<1)suggestions.push({kind:'supply',text:'出行前检查干粮与水囊'});suggestions.push({kind:'rest',text:'核对身体状况并安排休整'});
  return {current,flames,changes:changes.slice(-15).reverse(),goals,customGoals:s.goals,relationships,clues:clues.slice(-6).reverse(),events:events(p,chat),audit:s.audit.slice(-10).reverse(),suggestions:suggestions.slice(0,3)};
 }
 function context(p){const s=ledger(p.summaryLedger);return '【玩家概要校正与自定目标】当前斗气与灵魂境界以 fields 为准。校正不授予额外物品、金币或旅行。未知值不自动补全。\n'+JSON.stringify({fields:Object.fromEntries(Object.keys(fields).map(k=>[k,p[k]||'未知'])),goals:s.goals.filter(g=>!g.done),recentCorrections:s.audit.slice(-4)});}
 function visible(raw){return String(raw||'').replace(/<summary_updates>[\s\S]*?(?:<\/summary_updates>|$)/gi,'').trim();}
 function extract(raw){const updates=[],errors=[];let cleaned=String(raw||'').replace(/<summary_updates>([\s\S]*?)<\/summary_updates>/gi,(_,s)=>{try{if(s.length>10000)throw Error('概要数据过长');const a=JSON.parse(s);if(!Array.isArray(a)||a.length>4)throw Error('概要最多4个字段');updates.push(...a);}catch(e){errors.push(e.message);}return '';});if(/<summary_updates>/i.test(cleaned)){errors.push('概要块未结束');cleaned=visible(cleaned);}return {updates,errors,cleaned:cleaned.trim()};}
 // Keep the original spelling in saves and source quotes. Compare only fully parsed ranks.
 const isRank=field=>field==='realm'||field==='soulRealm';
 function rankKey(field,value){
   const compact=text(value,180).replace(/[·・\s]/g,'').replace(/[1-9]/g,d=>'〇一二三四五六七八九'[d]);
   if(field==='soulRealm')return /^(?:凡境|灵境|天境|帝境)(?:初期|中期|后期|巅峰|大?圆满)?$/.test(compact)?compact:'';
   const rank=compact.replace(/^([一二三四五六七八九]段)(斗之气)$/,'$2$1')
     .replace(/^([一二三四五六七八九]星)(斗者|大?斗师|斗灵|斗王|斗皇|斗宗|斗尊|斗圣)/,'$2$1')
     .replace(/^([低中高]阶)半圣$/,'半圣$1')
     .replace(/^([一二三四五六七八九]转)斗尊(?:巅峰)?$/,'斗尊巅峰$1')
     .replace(/^斗尊([一二三四五六七八九]转)$/,'斗尊巅峰$1')
     .replace(/^斗尊九星巅峰/,'斗尊巅峰');
   if(/^斗之气(?:[一二三四五六七八九]段)?$/.test(rank))return rank;
   if(/^(?:斗者|大?斗师|斗灵|斗王|斗皇|斗宗|斗尊)(?:[一二三四五六七八九]星)?$/.test(rank))return rank;
   if(/^斗尊巅峰(?:[一二三四五六七八九]转)?$/.test(rank))return rank;
   if(/^半圣(?:[低中高]阶)?$/.test(rank))return rank;
   if(/^斗圣(?:[一二三四五六七八九]星(?:初期|中期|后期)?|九星巅峰)?$/.test(rank))return rank;
   return rank==='斗帝'?rank:'';
 }
 function setFact(p,field,value){
   p[field]=value;
   // Only sheets with an initial realm use the creation multiplier. Leave legacy sheets intact.
   if(field!=='realm'||!p.initialRealm||!p.baseStats||!Array.isArray(p.talents))return;
   const common=typeof module==='object'&&module.exports;
   const rules=common?require('./creation-rules.js'):globalThis.CreationRules;
   const catalog=common?require('./doupo-content.js'):globalThis.DoupoContent;
   if(rules&&catalog)p.performanceStats=rules.performance(p,catalog.RACES);
 }
 function sameValue(field,a,b){
   if(String(a)===String(b))return true;
   if(!isRank(field))return false;
   const key=rankKey(field,a);
   return !!key && key===rankKey(field,b);
 }
 const subjectLabels={alchemyLevel:['炼药水平','炼药品阶','炼药等级'],condition:['身体状态','身体状况','伤势','中毒状态']};
 const uncertain=/(?<![宛犹恍仿])若|倘|假使|要是|一旦|即便|哪怕|只要|假设|除非|如果|假如|即使|万一|有朝一日|到时候|将来|日后|等到|便能|或许|可能|似乎|仿佛|好像|以为|猜测|传闻|据说|曾经|当年|昔日|回忆|想象|有望|即将|尝试|未能|尚未|险些|差点|[还尚仍只]差|并未|并非|没有|未曾|失败|不曾|没能|不是|[？?]/;
 const dream=/梦中|梦里|梦境|梦见|做梦|场梦|梦醒|惊醒|幻觉|幻境|幻象|幻术|错觉|假象|伪装|假扮|佯装|推演|看似/;
 const temporary=/暂时|暂借|暂且|短暂|短时间|临时|天火三玄变|秘法|借力|借来|堪比|媲美|相当于|只(?:维持|持续)了?|一瞬间便|伤势压制|药效(?:过去|消退|散去)/;
 function retracted(next){
   const lead=next.slice(0,48);
   if(/从梦中|梦醒|惊醒|并未突破|没有突破|未能突破|突破失败/.test(lead))return true;
   return /原来|发现|意识到|才知|实则|只是|不过是|这一切/.test(lead) && (dream.test(lead)||temporary.test(lead));
 }
 const modifiers='(?:已然|已经|已|终于|一举|成功|如今|正式|顺利|真正|也|再次|现在|又|彻底|一跃|一口气|最终|刚|重新|直接|竟然|竟|得以)*';
 const action=new RegExp('^'+modifiers+'(?:[从由](.{2,20}?)'+modifiers+')?'+
   '(晋入|晋升|晋级|升入|升|提升|踏入|迈入|步入|突破|达到|达|跃升|跌落|跌回|跌|退回|退|降落|降|回落|稳固|稳定|恢复|重回|为|是|处于)'+
   '(?:到了|到|至|在|了|为)?(.{2,24}?)(?:了|之境)?$');
 function readRank(clause,subject){
   const rest=clause.slice(subject.length);
   const label=rest.match(/^的?(灵魂境界|灵魂修为|斗气境界|斗气实力|斗气修为|境界|修为|实力)/)?.[0]||'';
   const field=label.includes('灵魂')?'soulRealm':'realm';
   const match=action.exec(rest.slice(label.length).trim());
   if(!match)return;
   const [,from,verb,target]=match;
   if(from&&!rankKey(field,from))return;
   if(!label && /^(?:是|为|处于)$/.test(verb))return;
   const value=target.trim();
   if(!rankKey(field,value))return;
   return {field,value};
 }
 function storyRanks(story,player){
   const found=[];
   const subjects=[player.name,'你'].filter(s=>typeof s==='string'&&s);
   // Quoted dialogue, code and hypothetical questions are not narration.
   const narration=story.replace(/```[\s\S]*?(?:```|$)|“[^”]*(?:”|$)|「[^」]*(?:」|$)|『[^』]*(?:』|$)|"[^"\n]*"/g,'…');
   const lines=narration.match(/[^。！？!?\n]+[。！？!?]?/g)||[];
   for(const [i,line] of lines.entries()){
     if(uncertain.test(line)||dream.test(line)||temporary.test(line)||retracted(lines[i+1]||''))continue;
     if(/(?:随即|突然|猛然|旋即)醒来/.test(line))continue;
     if(/梦境|梦中|幻境|做了个梦/.test(lines[i-1]||'') && !/醒来|清醒|脱离/.test(line))continue;
     for(const m of line.matchAll(/[^，,；;。！？!?]+/g)){
       const clause=m[0].trim().replace(/^(?:如今|此刻|此时|现在|最终|终于|随后)/,'');
       const subject=subjects.find(s=>clause.startsWith(s));
       if(!subject)continue;
       const rank=readRank(clause,subject);
       if(!rank)continue;
       const start=m.index+m[0].indexOf(clause);
       const quote=line.slice(start);
       found.push({...rank,clause,quote,evidence:quote.length<=500&&!quote.includes('…')?quote:clause});
     }
   }
   return found;
 }
 function apply(player,updates,{body='',time='',infer=true}={}){
   const p=JSON.parse(JSON.stringify(player)),s=ledger(p.summaryLedger),changes=[],errors=[];
   const raw=String(body).replace(/<(ui_sys|scene_checkpoint)\b[^>]*>[\s\S]*?(?:<\/\1>|$)/gi,'\n');
   const story=core.storyParts(raw).map(part=>part.text||'').join('\n').split(/^\s*【选项】/m,1)[0];
   const ranks=storyRanks(story,p);
   const rows=Array.isArray(updates)?updates.slice(0,4):[];
   const invalid=()=>errors.push('概要字段缺少明确的玩家正文证据');
   function record(field,value,evidence){
     if(sameValue(field,p[field],value))return;
     setFact(p,field,value);
     s.facts.push({field,value,evidence,time:text(time,100)||'正文日期未明确'});
     changes.push(field);
   }
   for(const u of rows){
     if(!u||!Object.hasOwn(fields,u.field))continue;
     const value=text(u.value,180),evidence=text(u.evidence,500);
     if(!value||!evidence||!raw.includes(evidence)||!story.includes(evidence)||!evidence.includes(value)){
       invalid();
       continue;
     }
     if(isRank(u.field)){
       const match=ranks.findLast(r=>r.field===u.field && r.value===value &&
         evidence.startsWith(r.clause) && r.quote.startsWith(evidence));
       if(!match)invalid();
       else if(match===ranks.findLast(r=>r.field===u.field))record(u.field,value,evidence);
       continue;
     }
     const anchored=[p.name,'你'].some(name=>name&&subjectLabels[u.field].some(label=>evidence.startsWith(name+'的'+label)));
     if(!anchored||evidence.length<8||/据说|传闻|或许|可能|假如|如果|曾经|当年|昔日/.test(evidence)||
        (u.field!=='condition'&&/并非|不是|未达到|尚未达到/.test(evidence))){
       invalid();
       continue;
     }
     record(u.field,value,evidence);
   }
   // Missing fields may be inferred. A rejected explicit update must never be retried as prose.
   if(infer)for(const field of ['realm','soulRealm']){
     if(rows.some(u=>u?.field===field))continue;
     const last=ranks.findLast(r=>r.field===field);
     if(last && raw.includes(last.evidence))record(field,last.value,last.evidence);
   }
   if(changes.length){s.facts=s.facts.slice(-60);p.summaryLedger=s;}
   return {player:p,changes,errors};
 }
 const protocol='【玩家概要事实】仅在正文明确写出玩家当前状态变化时，文末追加 <summary_updates>JSON数组</summary_updates>，最多4项。例 [{"field":"realm","value":"斗者二星","evidence":"你的斗气境界已稳固在斗者二星。"}]。'+
   '字段 realm、soulRealm、alchemyLevel、condition 分别对应斗气境界、灵魂境界、炼药水平、身体状态。证据逐字摘录以“你”或玩家姓名为主语的明确原句，值取原句连续文字。境界可直接写“你终于晋入二星斗者。”，其余字段写明对应状态。'+
   '只记实际升星、突破或跌境。灵魂仅用凡境、灵境、天境、帝境及其阶段。天火三玄变等秘法增幅、借力、伤势压制与越阶战力不改修为。休息不等于痊愈。不硬加句子，不摘录旁人、幻觉、传闻、设想或旧事。';
 return {fields,ledger,edit,compare,flameSummary,history,model,context,timeKey,visible,extract,apply,protocol};
});
