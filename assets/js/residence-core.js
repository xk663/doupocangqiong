(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.ResidenceCore=factory();})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const kinds={guest:'借宿',rented:'租住',owned:'自有',assigned:'获准使用',temporary:'临时落脚'};
 const facilities={rest:'休息处',meditation:'静修处',alchemy:'炼药设施',martial:'研习处'};
 const actions={rest:'休息调养',meditation:'静修调息',alchemy:'准备炼药',martial:'研习斗技',expand:'筹备居所',invite:'邀请来访'};
 const text=(v,n=300)=>typeof v==='string'?v.trim().slice(0,n):'';
 const hash=s=>{let h=2166136261;for(const c of s){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}return (h>>>0).toString(36);};
 // Residence events retain the key made from the original atlas labels.
 const oldAtlas=new Map([
  ['石漠城附近|地底岩浆洞穴','石漠城附近|青莲相关地底岩浆洞穴'],
  ['迦南学院|迦南学院内院','迦南学院区域|迦南学院内院'],
  ['圣丹城|丹塔星域','圣丹城入口网络|丹塔星域'],
  ['独立空间|星界','天星山脉入口|星陨阁总部／星界'],
  ['独立空间|古界','古圣城等入口|古界'],
  ['独立空间|天墓','古界开放入口|天墓'],
  ['独立空间|妖火空间','妖火降世入口|妖火空间'],
  ['独立空间|药界','神农山脉入口|药界'],
  ['独立空间|魂界','葬天山脉等入口关系|魂界'],
  ['地下|陀舍古帝洞府','迦南地下岩浆深处|陀舍古帝洞府'],
  ['独立空间|异火广场','陀舍古帝洞府内部|异火广场'],
  ['中州|双帝山','结尾中州|双帝山']
 ]);
 function key(world){
  const region=text(world?.location,120),spot=text(world?.specificSpot,120);
  const address=region+'|'+spot;
  if(region==='雷山'){
   const original='雷山／风雷山脉大会区域';
   return 'home-'+hash(original+'|'+(spot==='雷山'?original:spot));
  }
  return 'home-'+hash(oldAtlas.get(address)||address);
 }
 function profile(p){if(!p||typeof p!=='object')return null;const location=text(p.location,120),spot=text(p.spot,120);if(!location||!spot)return null;return {id:key({location,specificSpot:spot}),location,spot,name:text(p.name,60)||spot,kind:Object.hasOwn(kinds,p.kind)?p.kind:'temporary',facilities:[...new Set((Array.isArray(p.facilities)?p.facilities:[]).filter(v=>Object.hasOwn(facilities,v)))],note:text(p.note,500),evidence:text(p.evidence,400),source:p.source==='story'?'story':'player',updatedAt:text(p.updatedAt,100)};}
 // Keep the ordinary journal window and the quoted fire outcomes that predate it.
 function retained(events){
  if(events.length<=100)return events;
  const api=flameApi();
  return events.filter((e,i)=>i>=events.length-100 || api?.involvesFire(e));
 }
 function state(value){const v=value&&typeof value==='object'?value:{};return {version:1,places:(Array.isArray(v.places)?v.places:[]).map(profile).filter(Boolean).slice(-30),events:retained((Array.isArray(v.events)?v.events:[]).filter(e=>e&&typeof e==='object')).map(e=>({id:text(e.id,100),placeId:text(e.placeId,100),turn:text(e.turn,180),kind:text(e.kind,30),title:text(e.title,80),evidence:text(e.evidence,400),time:text(e.time,100),source:e.source==='story'?'story':'player'})),proposals:(Array.isArray(v.proposals)?v.proposals:[]).map(p=>{const home=profile(p);return home?{...home,proposalId:text(p.proposalId,100)}:null;}).filter(Boolean).slice(-8)};}
 function current(value,world){return state(value).places.find(p=>p.id===key(world))||null;}
 function scene(world){const place=text(world?.specificSpot,120)+' '+text(world?.location,120);if(/洞府|山洞|岩洞|洞窟/.test(place))return 'cave';if(/客栈|旅馆|旅店|客房/.test(place))return 'inn';if(/沙漠|石漠|营地|营帐/.test(place))return 'camp';return 'courtyard';}
 function register(value,input,world,time){const next=state(value);if(!text(world?.location,120)||!text(world?.specificSpot,120))throw Error('当前所在地尚未明确，不能登记居所');if(!Object.hasOwn(kinds,input?.kind))throw Error('请选择有效的居住方式');const home=profile({...input,location:world.location,spot:world.specificSpot,source:input.source==='story'?'story':'player',updatedAt:text(time,100)}),i=next.places.findIndex(p=>p.id===home.id);if(i<0&&next.places.length>=30)throw Error('已登记30处居所，请先整理既有记录');if(i<0)next.places.push(home);else next.places[i]=home;
  next.events.push({id:'manual-'+hash(JSON.stringify(home)),placeId:home.id,turn:'',kind:'settle',title:input.source==='story'?'据正文登记居所':'更新居所档案',evidence:home.evidence||home.note||'玩家登记：'+kinds[home.kind]+' · '+home.name,time:text(time,100)||'故事日期未明确',source:home.source});next.events=retained(next.events);return next;}
 function accept(value,id,world,time){const next=state(value),p=next.proposals.find(p=>p.proposalId===id);if(!p)throw Error('这条住所建议已不存在');if(p.id!==key(world))throw Error('此建议属于另一处地点，请到达该地后再登记');const result=register(next,{...p,source:'story'},world,time);result.proposals=result.proposals.filter(v=>v.proposalId!==id);return result;}
 function dismiss(value,id){const next=state(value);next.proposals=next.proposals.filter(p=>p.proposalId!==id);return next;}
 function extract(raw){const updates=[],errors=[];let cleaned=String(raw||'').replace(/<residence_updates>([\s\S]*?)<\/residence_updates>/gi,(_,body)=>{try{if(body.length>12000)throw Error('驻地数据过长');const a=JSON.parse(body);if(!Array.isArray(a)||a.length>8)throw Error('驻地更新须为最多8项的数组');updates.push(...a);}catch(e){errors.push(e.message);}return '';});if(/<residence_updates>/i.test(cleaned)){errors.push('驻地记录块未结束');cleaned=cleaned.replace(/<residence_updates>[\s\S]*$/gi,'');}return {cleaned:cleaned.trim(),updates,errors};}
 function visible(raw){return String(raw||'').replace(/<residence_updates>[\s\S]*?(?:<\/residence_updates>|$)/gi,'').trim();}
 function evidenceBody(raw){const body=String(raw||'').replace(/<(thinking|think|option|sum|vars|branches|upstore|[a-z_]+_updates)\b[^>]*>[\s\S]*?(?:<\/\1>|$)/gi,'\n'),main=body.match(/<maintext>([\s\S]*?)<\/maintext>/i)||body.match(/(?:^|\n)##\s*maintext\s*\n([\s\S]*?)(?=\n##\s|$)/i);return main?main[1]:body.replace(/<(thinking|think)>[\s\S]*?<\/\1>/gi,'').replace(/(?:^|\n)##\s*(?:thinking|think|sum|vars|option)\s*\n[\s\S]*?(?=\n##\s|$)/gi,'');}
 function apply(value,updates,{body='',world={},time='',source=''}={}){const next=state(value),changes=[],errors=[],visibleBody=evidenceBody(body);for(const u of (Array.isArray(updates)?updates:[]).slice(0,8)){
  if(!u||typeof u!=='object'||Array.isArray(u))continue;const evidence=text(u.evidence,400);if(evidence.length<4||!visibleBody.includes(evidence)){errors.push('驻地记录缺少可定位的正文证据');continue;}
  const at=text(u.time,100),label=at&&visibleBody.includes(at)?at:text(time,100)||'故事日期未明确';
  if(u.action==='record'){
   const title=text(u.title,80),kind=text(u.kind,30);if(!title||!['rest','meditation','alchemy','martial','visit','settle','incident'].includes(kind))continue;
   const id='event-'+hash(source+'|'+kind+'|'+title+'|'+evidence);
   if(flameApi()?.involvesFire({kind,source:'story',evidence})){
    if(!visibleBody.split(/(?<=[。！？!?；;\n])/).some(s=>s.trim()===evidence||s.trim().replace(/[。；;]$/,'')===evidence)){
     errors.push('请保留完整的修炼或炼药原句');continue;
    }
    if(next.events.some(e=>e.turn===source&&e.kind===kind&&e.evidence===evidence))continue;
   }
   if(next.events.some(e=>e.id===id))continue;next.events.push({id,placeId:key(world),turn:text(source,180),kind,title,evidence,time:label,source:'story'});changes.push(title);
  }else if(u.action==='propose'){
   if(!Object.hasOwn(kinds,u.kind)||!text(world.location,120)||!text(world.specificSpot,120))continue;
   const proposal=profile({...u,location:world.location,spot:world.specificSpot,source:'story',updatedAt:label}),proposalId='proposal-'+hash(source+'|'+JSON.stringify(proposal));
   if(next.proposals.some(p=>p.proposalId===proposalId))continue;next.proposals.push({...proposal,proposalId});changes.push('待确认住所');
  }
 }next.events=retained(next.events);next.proposals=next.proposals.slice(-8);return {state:next,changes,errors};}
 const flameApi=()=>typeof module==='object'&&module.exports?require('./flame-use.js'):globalThis.FlameUse;
 function supplies(player) {
  return (Array.isArray(player?.inventory)?player.inventory:[]).filter(i=>i?.name &&
    (typeof i.qty==='number'||/^\d+$/.test(i.qty)) && Number.isSafeInteger(Number(i.qty)) && Number(i.qty)>0 &&
    !/残页|图纸|线索|失效|耗尽|已用|已毁|假货|破损/.test([i.name,i.type,i.status,i.category].join(' ')));
 }
 function conditions(player,home,kind){
  const rows=[];
  const check=(label,value,ready=!!value)=>rows.push({label,value:value||'待核实',ready});
  const hasFacility=!!home?.facilities?.includes(kind);
  check(facilities[kind]||'居所',hasFacility?'已登记可用':'条件待核实',hasFacility);
  if(kind==='alchemy'){
   const stock=supplies(player);
   const find=re=>stock.filter(i=>re.test([i.name,i.category,i.type].join(' '))).map(i=>i.name+' ×'+i.qty).join('、');
   const affinity=typeof CreationRules!=='undefined' && CreationRules.hasAlchemy ? CreationRules.hasAlchemy(player):
    player.douqiAttributes?.includes('fire') && player.woodAffinity===true;
   check('火中附木',affinity?'火属性附木气':'先测火与木气',!!affinity);
   const perception=player.soulPerception===true||/具备灵魂感知|灵魂感知达标/.test(player.soulRealm);
   check('灵魂感知',perception?'有明确记录':(player.soulRealm||'境界未明')+' · 先测试感知',perception);
   const level=text(player.alchemyLevel,100);
   check('炼药水平',level||'先请药师考核',!!level && /[一二三四五六七八九1-9]品|宗师/.test(level) && !/未|无|不具|未知/.test(level));
   check('药鼎',find(/药鼎|炼药鼎/));
   check('丹方',find(/丹方|药方/));
   check('药材',find(/药材|灵草|药草/));
  } else if(kind==='meditation'||kind==='martial') {
   check('已学法门',(player?.skills||[]).filter(s=>s?.learned!==false).map(s=>text(s.name,100)).filter(Boolean).join('、'));
  }
  if(player?.condition)check('身体',player.condition,false);
  return rows;
 }
 function alchemy({player={},home=null,fire=0,recipe='',chat}={}) {
  const api=flameApi(),model=api?.inspect(player,{chat});
  const rows=conditions(player,home,'alchemy'),stock=supplies(player);
  const recipes=stock.filter(i=>/丹方|药方/.test([i.name,i.type,i.category].join(' ')));
  const formula=recipes.find(i=>i.name===recipe);
  if(recipe&&!formula)throw Error('所选丹方不在当前行囊，请重新选择');
  const gaps=rows.filter(r=>!r.ready).map(r=>r.label);
  const ingredients=formula?.ingredients;
  if(Array.isArray(ingredients)&&ingredients.length){
   for(const part of ingredients){
    const have=stock.filter(i=>i.name===part?.name).reduce((n,i)=>n+Number(i.qty),0);
    if(!part?.name||!Number.isSafeInteger(part.qty)||part.qty<=0)gaps.push('丹方用量');
    else if(have<part.qty)gaps.push(part.name+'缺 '+(part.qty-have)+' 份');
   }
  }else gaps.push('逐味用量与药性');
  const f=fire?api?.requireUse(model,fire,'alchemy'):null;
  if(fire&&!f)throw Error('异火资料未载入，请重新核实');
  const source=f?f.name+' · '+f.form+' · '+f.origin:'普通火源 · 先核实炉火';
  const risk=!f?'按丹方逐味试温，核对火力能否持续。':
   (f.stable?'分段调节火力，防止提炼过度。':'先低火试控，火势不稳会烧毁药材，切勿直接开炉。')+
   ({5:'催生药材耗力，不能代替缺料。',11:'冷热交替时留意凝结与焦化。',19:'青焰入鼎前先隔热，易焦药材分开提炼。',20:'先隔绝毒瘴，防止药液染毒。',21:'先分清阴阳两焰，防止药性受损。'}[f.rank]||'未能确认与药性相合时先停火。');
  if(f&&!f.stable)gaps.push('稳定控火');
  if(model?.burden)gaps.push('先调养伤势');
  const advice='目标 · '+(recipe||'先选可行丹方')+'\n火源 · '+source+'\n火候 · '+risk+
    '\n待核实 · '+gaps.join('、')+'。缺项先筹备，齐备后才尝试提炼与成丹，允许失败。仅记录正文实际使用的火源、消耗和结果。';
  return {rows,model,recipes,gaps,source,risk,advice};
 }
 function plan({kind,draft=false,minutes=60,target='',intent='',fire=0,recipe='',chat,player={},world={},home=null,person=''}={}){if(!Object.hasOwn(actions,kind))throw Error('请选择驻地行动');if(![15,60,180,720].includes(Number(minutes)))throw Error('请选择有效的预留时长');if(!text(world.location)||!text(world.specificSpot))throw Error('当前位置尚未明确');const skills=(player.skills||[]).map(s=>text(s.name,100));if(target&&!skills.includes(target))throw Error('该法门不在当前已学档案中');if(kind==='invite'&&!(player.relationships||[]).some(r=>r.name===person))throw Error('只能邀请当前关系档案中的人物');
  if(draft){
   const wish={rest:'坐下歇一歇，看看身体恢复得如何',meditation:'静坐调息'+(target?'，运转《'+target+'》':''),
    martial:'温习'+(target?'《'+target+'》':'学过的斗技'),expand:'打听附近有没有适合长住的院子，问清租金和条件',
    invite:'请'+text(person,40)+'来坐坐，问问对方何时方便'};
   if(kind==='alchemy'){
    const prep=alchemy({player,home,fire,recipe,chat});
    wish.alchemy='核对'+(recipe||'手头的丹方')+'和药材，试试'+prep.source.split(' · ')[0]+'的火候';
   }
   return (kind==='alchemy'?'【驻地行动 · 准备炼药】\n':'')+'我打算花'+minutes+'分钟，'+wish[kind]+'。'+(text(intent,500)?'\n'+text(intent,500):'');
  }
  const goals={rest:'先核对伤势、疲惫与环境，安排休息或疗养；不要自动治愈未知伤病。',meditation:'依据已学功法、身体与积累安排调息；不能因时长自动突破。',alchemy:'先核对火属性夹带木气、灵魂感知、丹方、药鼎、药材和安全性；不足时只筹备，不凭空开炉、消耗或成丹。',martial:'仅研习已实际获得的功法斗技；核对境界、传承、熟练程度和环境。',expand:'先核对产权、租赁或借宿权限、当地势力、盘缠与设施来源；先给方案，不自动购买或获得房产。',invite:'向'+text(person,40)+'提出到访邀请；核对距离、关系、意愿与居所权限，对方可以拒绝或改期。'};
  return '【驻地行动 · '+actions[kind]+'】\n所在地：'+text(world.location,120)+' · '+text(world.specificSpot,120)+'\n居所：'+(home?home.name+'（'+kinds[home.kind]+'）':'尚未确认居住权限')+'\n预留时长：'+minutes+'分钟，仅为计划，不代表已经过去。\n'+(target?'研习法门：'+target+'\n':'')+goals[kind]+(kind==='alchemy'?'\n'+alchemy({player,home,fire,recipe,chat}).advice:'')+(text(intent,500)?'\n我的打算：'+text(intent,500):'')+'\n先说明条件、时间与代价；只在正文实际发生后记录经过。资源和实力仅按实际结算，不因点击菜单而变化。';}
 function context(value,world,time){const next=state(value),home=current(next,world);return '【驻地已记录事实】未知设施和权限不得补齐；外观场景是交互示意。玩家的预留时长不等于实际经过。住所变更只能提出待确认记录，不直接授予产权、设施、资源或同伴。\n'+JSON.stringify({time:text(time,100),location:text(world?.location,120),spot:text(world?.specificSpot,120),home,recent:next.events.filter(e=>e.placeId===key(world)).slice(-5)});}
 const protocol='【驻地记录协议】仅当本轮正文实际发生休息、修炼、炼药、研习、来访或居所变化时，可在末尾追加 <residence_updates>JSON数组</residence_updates>，每轮最多8项。炼药记录须完整摘录含所用火源、目标和实际成败的正文，不把筹备当开炉。经过用 {"action":"record","kind":"rest/meditation/alchemy/martial/visit/settle/incident之一","title":"简短事件名","evidence":"逐字摘录本轮正文的原句","time":"正文明确写出的日期，可省略"}。新住所或权限变化用 {"action":"propose","name":"居所名","kind":"guest/rented/owned/assigned/temporary之一","facilities":["rest"],"note":"期限和限制","evidence":"逐字摘录本轮正文的原句"}，facilities仅可填写正文已明确可用的rest、meditation、alchemy、martial，可为空数组；由玩家确认登记。不要生成未发生的事件、未到场的访客；不把原著人物默认安排入住；此协议只记事实，不增减金币物品、年龄、时间或境界。';
 return {kinds,facilities,actions,key,state,current,scene,register,accept,dismiss,extract,visible,apply,conditions,alchemy,plan,context,protocol};
});
