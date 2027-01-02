(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('./world-navigation.js'),require('./content-pack-core.js'));else root.WorldCore=factory(root.WorldNavigation,root.ContentPackCore);})(typeof globalThis!=='undefined'?globalThis:this,function(Nav,packs){
 'use strict';
 const clone=x=>JSON.parse(JSON.stringify(x));
 const finite=(v,f=0)=>Number.isFinite(Number(v))?Number(v):f;
 const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
 const unique=a=>[...new Set(a)];
 function hash(text){let h=2166136261;for(const c of String(text)){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}return h>>>0;}
 const realmNames=['斗之气','斗者','斗师','大斗师','斗灵','斗王','斗皇','斗宗','斗尊','半圣','斗圣','斗帝'];
 function rank(realm){
  const label=String(realm).replace(/[·・\s]/g,'');
  for(let i=realmNames.length-1;i>=0;i--)if(label.includes(realmNames[i]))return i;
  return 0;
 }
 function node(data,id){return data.nodes.find(n=>n.id===id);}
 function rootOf(data,id){const n=node(data,id);return n?.root||n?.id;}
 function inferLocation(data,player,world){
  const text=(world?.location||'')+' '+(world?.specificSpot||'')+' '+(player.location||'');
  const match=data.nodes.slice().sort((a,b)=>b.name.length-a.name.length).find(n=>text.includes(n.name));
  return match?.id||(node(data,player.startLocation)?player.startLocation:'wutan');
 }
 function initial(data,id='wutan',seed='journey',gender='male'){
  if(!node(data,id))id='wutan';
  const publicIds=data.nodes.filter(Nav.publicLandmark).map(n=>n.id);
  const root=rootOf(data,id);
  const known=publicIds.concat(data.nodes.filter(n=>!n.secret&&(n.root&&publicIds.includes(n.root)||n.root===root||n.id===root)).map(n=>n.id));
  const state={version:1,avatarId:Nav.avatar(gender).id,movementMode:'walk',caravanCredit:0,roamMinutes:0,seed:String(seed).slice(0,80),locationId:id,scene:data.scenes.some(s=>s.id===root)?root:'world',discovered:unique(known.concat(id)),visited:[id],visitCounts:{[id]:1},explored:{},vigor:100,minutes:0,turn:0,trust:Object.fromEntries(data.npcs.map(n=>[n.id,0])),quests:[],journal:[],flags:{}};state.pose=Nav.position(data,state);return state;
 }
 function normalize(data,s,player={},world={}){
  if(!s){const created=initial(data,node(data,player.startLocation)?player.startLocation:inferLocation(data,player,world),player.name||'journey');created.avatarId=Nav.avatar(player.gender,player.mapAvatarId).id;created.movementMode='walk';return created;}
  if(s.version!==1)throw Error('地图存档版本不受支持，请先导出原存档');
  const allowed=new Set(data.nodes.map(n=>n.id));const base=initial(data,allowed.has(s.locationId)?s.locationId:inferLocation(data,player,world),s.seed||player.name,player.gender);
  base.scene=data.scenes.some(x=>x.id===s.scene)?s.scene:'world';
  base.discovered=unique((Array.isArray(s.discovered)?s.discovered:base.discovered).filter(id=>allowed.has(id)).concat(base.locationId));
  base.discovered=unique(base.discovered.concat(data.nodes.filter(Nav.publicLandmark).map(n=>n.id)));
  // Publish newly added public landmarks to old saves without moving the actor or granting a visit.
  for(const n of data.nodes)if(!n.secret&&base.discovered.includes(n.root)&&!base.discovered.includes(n.id))base.discovered.push(n.id);
  base.pose=Nav.position(data,{...base,pose:null});
  base.visited=unique((Array.isArray(s.visited)?s.visited:[]).filter(id=>allowed.has(id)).concat(base.locationId));
  for(const key of ['visitCounts','explored'])for(const id of allowed)if(Number.isFinite(Number(s[key]?.[id])))base[key][id]=clamp(Math.floor(Number(s[key][id])),0,1000000);
  base.vigor=clamp(finite(s.vigor,100),0,100);base.minutes=clamp(Math.floor(finite(s.minutes)),0,1e9);base.turn=clamp(Math.floor(finite(s.turn)),0,1e7);
  for(const npc of data.npcs)base.trust[npc.id]=clamp(finite(s.trust?.[npc.id]),0,100);
  base.quests=(Array.isArray(s.quests)?s.quests:[]).filter(q=>q&&typeof q.id==='string'&&data.npcs.some(n=>q.id==='map-'+n.id)).slice(0,20).map(q=>({id:q.id,npcId:q.npcId,kind:['herbs','road'].includes(q.kind)?q.kind:'road',target:allowed.has(q.target)?q.target:'qingshan',status:['active','completed'].includes(q.status)?q.status:'active',name:String(q.name||'地方委托').slice(0,60)}));
  base.journal=(Array.isArray(s.journal)?s.journal:[]).slice(-60).filter(e=>e&&typeof e.text==='string').map(e=>({id:String(e.id||'record').slice(0,90),type:String(e.type||'event').slice(0,20),text:e.text.slice(0,400),at:clamp(finite(e.at),0,1e9)}));
  for(const [key,value] of Object.entries(s.flags||{}))if(/^[a-z0-9-]{1,100}$/.test(key)&&typeof value==='boolean')base.flags[key]=value;
  base.caravanCredit=clamp(finite(s.caravanCredit),0,25);base.roamMinutes=clamp(Math.floor(finite(s.roamMinutes)),0,1e9);base.avatarId=Nav.avatar(player.gender,s.avatarId).id;base.movementMode=['walk','convoy','flight'].includes(s.movementMode)?s.movementMode:'walk';if(base.movementMode==='flight'&&rank(player.realm)<5)base.movementMode='walk';
  const pose=s.pose;if(pose&&[pose.x,pose.y].every(Number.isFinite)&&(pose.sceneId===base.pose.sceneId||base.scene==='world'&&pose.sceneId==='world')&&pose.x>=0&&pose.x<=100&&pose.y>=0&&pose.y<=100){const segments=Nav.geometry(data,pose.sceneId);if(pose.airborne&&rank(player.realm)>=5||!segments||Nav.nearest(segments,pose).distance<=7){base.pose={sceneId:pose.sceneId,x:pose.x,y:pose.y,direction:[0,1,2,3].includes(pose.direction)?pose.direction:0};if(pose.airborne&&rank(player.realm)>=5)base.pose.airborne=true;}}
  return base;
 }
 function inventoryCount(ctx,name){return (ctx.player.inventory||[]).filter(i=>i.name===name).reduce((sum,i)=>sum+Math.max(0,finite(i.qty)),0);}
 function addItem(ctx,name,qty,icon='物'){
  const list=ctx.player.inventory||(ctx.player.inventory=[]);const item=list.find(i=>i.name===name&&!i.usable);
  if(item)item.qty=Math.max(0,finite(item.qty))+qty;else list.push({id:'map-item-'+hash(name),name,qty,icon,desc:'探索与行旅获得的物资'});
 }
 function removeItem(ctx,name,count){
  if(count<=0)return;
  if(inventoryCount(ctx,name)<count)throw Error(name+'不足');
  for(const item of ctx.player.inventory||[]){if(item.name!==name)continue;const take=Math.min(count,Math.max(0,finite(item.qty)));item.qty-=take;count-=take;if(!count)break;}
  ctx.player.inventory=ctx.player.inventory.filter(i=>finite(i.qty)>0);
 }
 const returnLines={
  'su-merchant':['上回说的三份药材，账上还给你空着一格。凑不齐也别拿碎根充数。','上回那批药我记在你名下。今日帮我看看这包切片，哪几片不该混装？'],
  'lin-guard':['去青山镇的路，若看见哪段车辙忽然变浅，回来也讲给我听。','你走过那条路，我才敢问你：下趟药车若遇拦路，是先护车还是先护人？若愿随行，先和车主说清责任。'],
  'shen-herbalist':['药材先别洗净。把根上沾的土带回来，我好辨它长在哪种坡上。','你交的药没混错。想借炉的话，先把打算炼什么、谁来看火讲明白，我再答你。'],
  'he-guide':['到瀑布别只看水声。回来告诉我，哪一岸能让伤员坐着歇脚。','你去过那处瀑布。要是雨后水涨，你上回走的那段路还能带人过吗？'],
  'yan-supplier':['你应下的药材我还等着。沙里晒过的和阴干的，交时分开说。','上次你交过药，我认得你。若有人拿沙井青光当火种卖，先让他说清亲见的是光还是热。'],
  'mo-guide':['绿洲的旧桩还在不在？先把人带回来，别为一个地名钻进流沙。','你的探路账已清。下回我想让驼队沿旧桩走，你愿说说哪一段最该绕开吗？']
 };
 function revisit(state,npc){
   const quest=state.quests?.find(q=>q.id==='map-'+npc.id);
   return quest && returnLines[npc.id]?.[quest.status==='completed'?1:0] || '';
 }
 function log(s,type,text){s.turn++;s.journal.push({id:s.seed+'-'+s.turn,type,text,at:s.minutes});s.journal=s.journal.slice(-60);}
 function discover(s,id){if(id&&!s.discovered.includes(id))s.discovered.push(id);}
 function advance(ctx,hours){
  const minutes=Math.round(hours*60);ctx.state.minutes+=minutes;
  const t=ctx.gameTime;t.minute=Math.floor(finite(t.minute))+minutes;t.hour=Math.floor(finite(t.hour))+Math.floor(t.minute/60);t.minute%=60;
  t.day=Math.max(1,Math.floor(finite(t.day,1)))+Math.floor(t.hour/24);t.hour%=24;
  t.month=Math.max(1,Math.floor(finite(t.month,1)))+Math.floor((t.day-1)/30);t.day=(t.day-1)%30+1;
  t.year=Math.max(1,Math.floor(finite(t.year,1)))+Math.floor((t.month-1)/12);t.month=(t.month-1)%12+1;t.totalHours=finite(t.totalHours)+hours;
  if(ctx.player?.scenario?.dailyEvents?.length)ctx.player=packs.atScenarioTime(ctx.player,t);
 }
 function gate(data,s,id,player){const n=node(data,id);if(!n)return '地点不存在';if(!s.discovered.includes(id))return '尚未获得地点线索';if(n.lateOnly)return '属于终局之后的时间层，当前未开放';if(rank(player.realm)<(n.minRank||0))return '该入口需要更高境界与进入条件';return '';}
 function path(data,s,from,to,player){
  if(!node(data,from)||!node(data,to))return null;
  const cost=new Map([[from,0]]),prev=new Map(),open=new Set([from]);
  while(open.size){const cur=[...open].sort((a,b)=>cost.get(a)-cost.get(b))[0];open.delete(cur);if(cur===to)break;
   for(const e of data.edges){const next=e.a===cur?e.b:e.b===cur?e.a:null;if(!next||gate(data,s,next,player))continue;const val=cost.get(cur)+e.hours;if(val<(cost.get(next)??Infinity)){cost.set(next,val);prev.set(next,{id:cur,edge:e});open.add(next);}}
  }
  if(!cost.has(to))return null;const edges=[],ids=[to];let cur=to;while(cur!==from){const p=prev.get(cur);if(!p)return null;edges.unshift(p.edge);ids.unshift(p.id);cur=p.id;}
  return {edges,ids};
 }
 function plan(data,ctx,to,mode='walk'){
  const s=ctx.state,reason=gate(data,s,to,ctx.player);if(reason)return {ok:false,reason};
  if(!['walk','convoy','flight'].includes(mode))return {ok:false,reason:'未知旅行方式'};
  if(to===s.locationId)return {ok:false,reason:'你已在此地'};
  if(mode==='flight'&&rank(ctx.player.realm)<5)return {ok:false,reason:'斗王之前需另有已验证的飞行斗技；当前不能选择化翼飞行'};
  const found=path(data,s,s.locationId,to,ctx.player);if(!found)return {ok:false,reason:'尚无已知可通行路线；先寻找入口线索'};
  const baseHours=found.edges.reduce((n,e)=>n+e.hours,0);
  const hours=Math.round(found.edges.reduce((n,e)=>n+e.hours*(e.kind==='wormhole'||e.kind==='portal'?1:mode==='flight'?.3:mode==='convoy'?.8:1),0)*60)/60;
  const resources=ctx.travelResourcesEnabled!==false,gold=resources?found.edges.reduce((n,e)=>n+e.gold,0)+(mode==='convoy'?Math.ceil(baseHours/12)*3:0):0;
  const food=resources&&hours>8?Math.ceil(hours/18):0,water=resources&&hours>8?Math.ceil(hours/14):0,energy=resources?Math.min(80,Math.ceil(hours*(mode==='convoy'?.7:1.5))):0;
  const problems=[];if(resources){if(finite(ctx.economy.gold)<gold)problems.push('金币不足');if(inventoryCount(ctx,'干粮')<food)problems.push('干粮不足');if(inventoryCount(ctx,'水囊')<water)problems.push('水囊不足');if(s.vigor<energy)problems.push('行旅精力不足，先休整');}
  return {ok:!problems.length,reason:problems.join('；'),to,mode,ids:found.ids,edges:found.edges.map(e=>e.id),hours,gold,food,water,energy};
 }
 function walkPlan(data,ctx,sceneId,target,mode='walk'){
  const pose=Nav.position(data,ctx.state);if(sceneId!==pose.sceneId||sceneId==='world')return {ok:false,reason:'请先进入角色当前所在的地区'};
  if(!Object.hasOwn(Nav.forms,mode))return {ok:false,reason:'未知移动方式'};if(mode==='flight'&&rank(ctx.player.realm)<5)return {ok:false,reason:'化翼飞行需要斗王境界，选择形象不会解锁飞行'};
  let trip;if(mode==='flight'){if(![target.x,target.y].every(Number.isFinite)||target.x<2||target.x>98||target.y<2||target.y>98)return {ok:false,reason:'请在地图有效范围内选择落点'};trip={ok:true,points:[pose,{x:target.x,y:target.y}],target:{x:target.x,y:target.y},length:Nav.distance(pose,target)};}else trip=Nav.route(data,sceneId,pose,target);
  if(!trip.ok)return trip;if(trip.length<.15)return {ok:false,reason:'已经到达这里'};
  const resources=ctx.travelResourcesEnabled!==false,hours=Math.max(1,Math.ceil(trip.length/(mode==='flight'?20:mode==='convoy'?10:8)))/60,energy=resources?Math.round(trip.length*(mode==='flight'?.045:mode==='convoy'?.05:.08)*10)/10:0,gold=resources&&mode==='convoy'?Math.ceil(Math.max(0,trip.length-(ctx.state.caravanCredit||0))/25):0;const rideRemaining=resources&&mode==='convoy'?(ctx.state.caravanCredit||0)+gold*25-trip.length:(ctx.state.caravanCredit||0);
  const ground=resources&&mode==='flight'?Nav.geometry(data,sceneId):null,landingReserve=ground?Math.ceil(Nav.nearest(ground,trip.target).distance*.045*10)/10:0;
  if(resources&&ctx.state.vigor<energy+landingReserve)return {ok:false,reason:landingReserve?'精力不足以飞到此处并安全返回道路，先休整':'行旅精力不足，先休整'};if(resources&&finite(ctx.economy.gold)<gold)return {ok:false,reason:'金币不足，随商队骑乘需要支付费用'};return {...trip,hours,energy,gold,mode,rideRemaining};
 }
 function roamPlan(data,ctx,target,mode='walk',partial=false){
  if(!Object.hasOwn(Nav.forms,mode))return {ok:false,reason:'未知移动方式'};
  if(mode==='flight'&&rank(ctx.player.realm)<5)return {ok:false,reason:'化翼飞行需要斗王境界'};
  if(!target||![target.x,target.y].every(Number.isFinite)||target.x<0||target.x>100||target.y<0||target.y>100)return {ok:false,reason:'位置超出大陆地图范围'};
  const resources=ctx.travelResourcesEnabled!==false,s=ctx.state,start=Nav.worldPosition(data,s),fullLength=Nav.distance(start,target),elapsed=s.roamMinutes||0;
  if(fullLength<.15)return {ok:false,reason:'已经到达这里'};
  function estimate(ratio){
   const end={x:start.x+(target.x-start.x)*ratio,y:start.y+(target.y-start.y)*ratio},length=fullLength*ratio,minutes=Math.max(1,Math.round(length*30*(mode==='flight'?.3:mode==='convoy'?.8:1))),hours=minutes/60;
   const food=resources?Math.floor((elapsed+minutes)/1080)-Math.floor(elapsed/1080):0,water=resources?Math.floor((elapsed+minutes)/840)-Math.floor(elapsed/840):0,energy=resources?Math.max(.1,Math.round(hours*(mode==='convoy'?.7:1.5)*10)/10):0,gold=resources&&mode==='convoy'?Math.ceil(Math.max(0,length-(s.caravanCredit||0))/25):0;
   const problems=[];if(resources){if(s.vigor+1e-9<energy)problems.push('行旅精力不足，先休整');if(finite(ctx.economy.gold)<gold)problems.push('金币不足');if(inventoryCount(ctx,'干粮')<food)problems.push('干粮不足');if(inventoryCount(ctx,'水囊')<water)problems.push('水囊不足');}
   return {ok:!problems.length,reason:problems.join('；'),points:[start,end],target:end,length,sceneId:'world',mode,minutes,hours,food,water,energy,gold,rideRemaining:resources&&mode==='convoy'?(s.caravanCredit||0)+gold*25-length:s.caravanCredit||0,free:true};
  }
  const trip=estimate(1);if(trip.ok||!partial)return trip;
  let low=0,high=1;for(let i=0;i<24;i++){const mid=(low+high)/2;if(estimate(mid).ok)low=mid;else high=mid;}
  const affordable=estimate(low);return affordable.ok&&affordable.length>=.15?{...affordable,limited:true,limitReason:trip.reason}:trip;
 }
 function scenarioDefinition(saved){
  if(saved===undefined)return null;
  if(!packs)throw Error('剧本内容包尚未载入，请恢复原版内容包。');
  return packs.resolveScenario(saved);
 }
 function resolveNpcSchedule(data,ctx,npcId){
  const npc=data.npcs.find(person=>person.id===npcId);
  if(!npc)throw Error('地图人物不存在');
  const saved=ctx.player?.scenario,definition=scenarioDefinition(saved);
  const time=ctx.gameTime;
  if(!definition?.npcIds.includes(npcId)){
   const hour=finite(time.hour,8);
   return {locationId:hour>=6&&hour<20?npc.day:npc.night};
  }
  const day=packs.scenarioDay(time);
  if(!Number.isInteger(time.hour)||time.hour<0||time.hour>23||!Number.isInteger(time.minute)||time.minute<0||time.minute>59)
   throw Error('剧本时刻无效，请核对存档。');
  const minute=time.hour*60+time.minute;
  const active=slot=>slot.npcId===npcId&&slot.start<=minute&&minute<slot.end;
  const locationId=definition.schedule.find(active).placeId;
  if(node(data,locationId)?.scene!==npc.scene)throw Error('剧本人物所在地点缺失，请恢复地图。');
  const event=definition.events.find(row=>row.action==='talk'&&row.placeId===locationId&&active(row)&&
   !saved.dailyEvents?.some(record=>record.revision===saved.revision&&record.day===day&&record.npcId===npcId&&record.id===row.id));
  return {locationId,day,talkEventId:event?.id};
 }
 function nearbyNpcs(data,ctx){
  const root=rootOf(data,ctx.state.locationId),pose=Nav.position(data,ctx.state);
  return data.npcs.filter(npc=>npc.scene===root).map(npc=>{
   const {locationId}=resolveNpcSchedule(data,ctx,npc.id);
   return {...npc,locationId,available:pose.sceneId===npc.scene&&Nav.distance(pose,node(data,locationId))<=5};
  });
 }
 function currentNpc(data,ctx,id){const npc=nearbyNpcs(data,ctx).find(n=>n.id===id&&n.available);if(!npc)throw Error('先到达人物所在位置，再进行互动');return npc;}
 function talkClue(data,ctx,npcId){
  if(ctx.player.scenario===undefined)return '';
  const {talkEventId,day}=resolveNpcSchedule(data,ctx,npcId);
  if(!talkEventId)return '';
  ctx.player=packs.atScenarioTime(ctx.player,ctx.gameTime);
  const saved=ctx.player.scenario;
  const event=scenarioDefinition(saved).events.find(row=>row.id===talkEventId);
  const record={id:event.id,npcId,revision:saved.revision,day};
  saved.dailyEvents=[...(saved.dailyEvents||[]),record];
  if(!saved.events.some(first=>first.id===event.id))saved.events.push({...record});
  return event.content;
 }
 function scenarioClues(player){
  const saved=player.scenario,definition=scenarioDefinition(saved);
  if(!definition)return [];
  return saved.events.map(record=>definition.events.find(event=>event.id===record.id).content);
 }
 function journalView(ctx){
  const recent=ctx.state.journal.slice(-5).map(entry=>entry.text);
  const clues=scenarioClues(ctx.player).filter(clue=>!recent.some(text=>text.includes(clue)));
  return {recent,clues};
 }
 function syncQuests(ctx){
  const make=q=>({id:q.id,name:q.name,desc:q.kind==='herbs'?'交付3份低阶药材':'到访目的地并回到委托人处交付',reward:q.kind==='herbs'?'12金币':'8金币',difficulty:'地方委托',source:'world-map'});
  const q=ctx.questSystem;
  q.quests=(q.quests||[]).filter(x=>!String(x.id).startsWith('map-')).concat(ctx.state.quests.filter(x=>x.status==='active').map(make));
  q.completed=(q.completed||[]).filter(x=>!String(x.id).startsWith('map-')).concat(ctx.state.quests.filter(x=>x.status==='completed').map(make));
 }
 function transition(data,input,action){
  if(!action||typeof action.type!=='string')throw Error('行动无效');
  const ctx=clone(input);delete ctx.cosmetic;ctx.state=normalize(data,input.state,ctx.player,ctx.worldState);ctx.player.inventory=ctx.player.inventory||[];ctx.economy=ctx.economy||{gold:0};ctx.gameTime=ctx.gameTime||{year:1,month:1,day:1,hour:8,minute:0,totalHours:0};ctx.questSystem=ctx.questSystem||{quests:[],completed:[],failed:[]};
  const s=ctx.state,here=node(data,s.locationId);let message='';
  if(action.type==='appearance'||action.type==='movement-mode'){
   if(action.type==='appearance'){if(!Nav.avatars.some(a=>a.id===action.avatarId))throw Error('未知地图形象');s.avatarId=action.avatarId;message='地图形象已切换为'+Nav.avatar(ctx.player.gender,s.avatarId).name+'。';}
   else{if(!Object.hasOwn(Nav.forms,action.mode))throw Error('未知移动方式');if(action.mode==='flight'&&rank(ctx.player.realm)<5)throw Error('化翼飞行需要斗王境界');if(action.mode!=='flight'&&s.pose.airborne){const segments=Nav.geometry(data,s.pose.sceneId);if(segments&&Nav.nearest(segments,s.pose).distance>7)throw Error('请先飞到道路附近，再降落切换移动方式');delete s.pose.airborne;}s.movementMode=action.mode;message='移动方式：'+Nav.forms[action.mode].name+'。';}
   ctx.player.exploration=s;ctx.cosmetic=true;ctx.message=message;return ctx;
  }
  if(action.type==='roam'){
   const trip=roamPlan(data,ctx,action,action.mode||'walk');if(!trip.ok)throw Error(trip.reason);
   const oldRoot=rootOf(data,s.locationId);if(Nav.position(data,s).sceneId!=='world')s.locationId=oldRoot;
   if(ctx.travelResourcesEnabled!==false){ctx.economy.gold-=trip.gold;removeItem(ctx,'干粮',trip.food);removeItem(ctx,'水囊',trip.water);s.vigor=Math.max(0,Math.round((s.vigor-trip.energy)*10)/10);s.caravanCredit=trip.rideRemaining;}s.roamMinutes+=trip.minutes;s.movementMode=trip.mode;advance(ctx,trip.hours);
   s.scene='world';s.pose={sceneId:'world',x:trip.target.x,y:trip.target.y,direction:Nav.direction(trip.points[0],trip.target)};
   if(trip.mode==='flight')s.pose.airborne=true;
   const arrival=Nav.arrival(data,s,'world',s.pose),from=Nav.arrival(data,s,'world',trip.points[0]),newArrival=arrival&&(from?.id!==arrival.id||!s.visited.includes(arrival.id));if(arrival&&!gate(data,s,arrival.id,ctx.player)){s.locationId=arrival.id;s.visited=unique(s.visited.concat(arrival.id));if(newArrival)s.visitCounts[arrival.id]=(s.visitCounts[arrival.id]||0)+1;for(const n of data.nodes)if(!n.secret&&n.root===arrival.id)discover(s,n.id);}
   message=arrival?(newArrival?'自由行旅抵达'+arrival.name+'。':'在'+arrival.name+'周边自由行进。'):'自由行旅，停在大陆旷野。';log(s,'roam',message);
  }else if(action.type==='enter-region'){
   const dest=node(data,action.targetId);if(!dest||!data.scenes.some(x=>x.id===dest.id&&x.id!=='world'))throw Error('此地暂无街巷地图');
   const reason=gate(data,s,dest.id,ctx.player);if(reason)throw Error(reason);
   const pose=Nav.position(data,s);if(pose.sceneId!=='world'||Nav.distance(pose,dest)>4)throw Error('请先走到该地区入口附近，再进入街巷');
   s.locationId=dest.id;s.scene=dest.id;s.pose=Nav.position(data,{...s,pose:null});s.visited=unique(s.visited.concat(dest.id));for(const n of data.nodes)if(!n.secret&&n.root===dest.id)discover(s,n.id);message='进入'+dest.name+'街巷。';log(s,'enter',message);
  }else if(action.type==='leave-region'){
   const pose=Nav.position(data,s),dest=node(data,pose.sceneId);if(pose.sceneId==='world'||!dest)throw Error('角色已在斗气大陆地图');if(action.targetId&&action.targetId!==dest.id)throw Error('只能离开角色当前所在的地区');
   s.locationId=dest.id;s.scene='world';s.pose={sceneId:'world',x:dest.x,y:dest.y,direction:pose.direction||0};if(s.movementMode==='flight')s.pose.airborne=true;s.visited=unique(s.visited.concat(dest.id));message='离开'+dest.name+'，返回斗气大陆。';log(s,'leave',message);
  }else if(action.type==='travel'){
   const trip=plan(data,ctx,action.targetId,action.mode||'walk');if(!trip.ok)throw Error(trip.reason);
   if(ctx.travelResourcesEnabled!==false){ctx.economy.gold-=trip.gold;removeItem(ctx,'干粮',trip.food);removeItem(ctx,'水囊',trip.water);s.vigor-=trip.energy;}advance(ctx,trip.hours);
   s.locationId=action.targetId;discover(s,s.locationId);s.visited=unique(s.visited.concat(trip.ids));for(const id of trip.ids)s.visitCounts[id]=(s.visitCounts[id]||0)+1;
   s.movementMode=action.mode||'walk';const root=rootOf(data,s.locationId);s.scene=data.scenes.some(x=>x.id===root)?root:'world';s.pose=Nav.position(data,{...s,pose:null});if(s.movementMode==='flight')s.pose.airborne=true;
   for(const n of data.nodes)if(!n.secret&&(n.root===root||n.id===root))discover(s,n.id);
   for(const e of data.edges){const other=e.a===s.locationId?e.b:e.b===s.locationId?e.a:null;if(other&&!node(data,other).secret)discover(s,other);}
   message='沿已知路线抵达'+node(data,s.locationId).name+'，耗时'+trip.hours+'小时。';
   const key='road-'+hash(trip.edges.join('-')+'-'+Math.floor(s.minutes/1440));
   if(ctx.travelResourcesEnabled!==false&&trip.hours>=4&&!s.flags[key]){s.flags[key]=true;const choice=hash(s.seed+key)%3;if(choice===0){addItem(ctx,'低阶药材',1,'药');message+=' 在休息处辨认出一份低阶药材。';}else if(choice===1){s.vigor=Math.max(0,s.vigor-3);message+=' 一段泥泞道路额外消耗了3点行旅精力。';}else message+=' 商队传来的路况与地图相符。';}
   log(s,'travel',message);
  }else if(action.type==='walk'){
   const trip=walkPlan(data,ctx,action.sceneId,action,action.mode||'walk');if(!trip.ok)throw Error(trip.reason);
   if(ctx.travelResourcesEnabled!==false){ctx.economy.gold-=trip.gold;s.caravanCredit=trip.rideRemaining;s.vigor=Math.max(0,Math.round((s.vigor-trip.energy)*10)/10);}s.movementMode=trip.mode;advance(ctx,trip.hours);
   s.pose={sceneId:action.sceneId,x:trip.target.x,y:trip.target.y,direction:trip.points.length>1?Nav.direction(trip.points.at(-2),trip.points.at(-1)):0};
   if(trip.mode==='flight')s.pose.airborne=true;
   const arrival=Nav.arrival(data,s,action.sceneId,trip.target);if(arrival&&!gate(data,s,arrival.id,ctx.player)){s.locationId=arrival.id;s.visited=unique(s.visited.concat(arrival.id));s.visitCounts[arrival.id]=(s.visitCounts[arrival.id]||0)+1;}
   s.scene=action.sceneId;message=arrival?(trip.mode==='flight'?'飞抵':trip.mode==='convoy'?'随商队抵达':'步行抵达')+arrival.name+'。':trip.mode==='flight'?'御空飞行，停在当前空域。':'沿街巷与小径行进，停在附近道路。';log(s,'walk',message);
  }else if(action.type==='explore'){
   if(s.vigor<8)throw Error('行旅精力不足，先休整');const last=s.explored[here.id];if(last!==undefined&&s.minutes-last<180)throw Error('这一带刚刚调查过，至少间隔3个游戏小时再探索');
   advance(ctx,2);s.vigor-=8;s.explored[here.id]=s.minutes;
   const first=!s.flags['explored-'+here.id];s.flags['explored-'+here.id]=true;
   const field=s.pose.sceneId==='world'&&!Nav.arrival(data,s,'world',s.pose);
   if(first&&!field&&['wild','mountain-range','cave','desert','ruin'].includes(here.type)){addItem(ctx,'低阶药材',2,'药');message='调查'+here.name+'，记录地形并采得2份低阶药材。';}else message='调查'+(field?'当前旷野':here.name)+'，记录了周边环境与往来动向。';
   if(['forest-trail','forest-waterfall'].includes(here.id)){discover(s,'forest-grotto');message+=' 溪流旁的痕迹指向一处隐蔽岩隙。';}
   if(first&&!field)for(const e of data.edges){const other=e.a===here.id?e.b:e.b===here.id?e.a:null;if(other&&node(data,other).secret&&!node(data,other).lateOnly){discover(s,other);message+=' 获得受限入口的线索，仍需满足进入条件。';}}
   if(['shimo-watch','shimo-oasis'].includes(here.id)){discover(s,'lotus-cave');message+=' 你记录了地底岩浆的传闻，这仍不代表拥有异火。';}
   if(here.id==='forest-grotto'&&first){addItem(ctx,'山路札记',1,'册');message+=' 留下一份山路札记，可在对话中继续调查。';}
   log(s,'explore',message);
  }else if(action.type==='rest'){
   if(s.pose.airborne){const ground=Nav.geometry(data,s.pose.sceneId);if(ground&&Nav.nearest(ground,s.pose).distance>7)throw Error('请先飞到道路附近并落地，再休整');delete s.pose.airborne;s.movementMode='walk';}
   const restingPose=Nav.position(data,s),restingSpot=here.id===restingPose.sceneId?{x:here.localPosition[0],y:here.localPosition[1]}:here;
   const comfortable=['city','town','inn','market','academy'].includes(here.type)&&Nav.distance(restingPose,restingSpot)<=4,price=comfortable?2:0;
   if(finite(ctx.economy.gold)<price)throw Error('金币不足，可在野外扎营或出售物资');ctx.economy.gold-=price;advance(ctx,comfortable?6:8);s.vigor=Math.min(100,s.vigor+(comfortable?65:40));message=comfortable?'在'+here.name+'歇息6小时，支付2金币，恢复65点行旅精力。':'在'+(s.pose.sceneId==='world'&&!Nav.arrival(data,s,'world',s.pose)?'大陆旷野':here.name)+'扎营8小时，恢复40点行旅精力。';log(s,'rest',message);
  }else if(action.type==='talk'){
   const npc=currentNpc(data,ctx,action.npcId);
   const clue=talkClue(data,ctx,npc.id);
   advance(ctx,.25);
   s.trust[npc.id]=Math.min(100,(s.trust[npc.id]||0)+1);
   discover(s,npc.rumor);
   const prior=revisit(s,npc);
   message=clue&&!prior?clue:npc.name+'：'+(prior||npc.topic)+(clue?' '+clue:'');
   log(s,'talk',message);
  }else if(action.type==='buy'||action.type==='sell'){
   const npc=currentNpc(data,ctx,action.npcId);if(!npc.shop)throw Error('此人不经营物资');const item=data.trade.find(x=>x.id===action.itemId);const qty=Number(action.qty||1);if(!item||!Number.isInteger(qty)||qty<1||qty>10)throw Error('交易数量无效');
   if(action.type==='buy'){const price=item.price*qty;if(finite(ctx.economy.gold)<price)throw Error('金币不足');ctx.economy.gold-=price;addItem(ctx,item.name,qty,item.icon);message='向'+npc.name+'购买'+item.name+'×'+qty+'，支付'+price+'金币。';}
   else{if(!item.sell)throw Error('此物资当前不收购');removeItem(ctx,item.name,qty);ctx.economy.gold+=item.sell*qty;message='出售'+item.name+'×'+qty+'，获得'+item.sell*qty+'金币。';}advance(ctx,.1);log(s,'trade',message);
  }else if(action.type==='accept'){
   const npc=currentNpc(data,ctx,action.npcId),id='map-'+npc.id;if(s.quests.some(q=>q.id===id))throw Error('这项委托已经记录，不能重复领取');
   const target=npc.scene==='wutan'?'qingshan':npc.scene==='qingshan'?'forest-waterfall':'shimo-oasis';
   s.quests.push({id,npcId:npc.id,kind:npc.quest,target,status:'active',name:npc.quest==='herbs'?npc.name+'的药材委托':npc.name+'的探路委托'});discover(s,target);message='接受'+s.quests.at(-1).name+'。完成后回到委托人所在处交付。';log(s,'quest',message);
  }else if(action.type==='complete'){
   const npc=currentNpc(data,ctx,action.npcId),q=s.quests.find(q=>q.id==='map-'+npc.id&&q.status==='active');if(!q)throw Error('没有可交付的委托');
   if(q.kind==='herbs'){removeItem(ctx,'低阶药材',3);ctx.economy.gold+=12;}else{if(!s.visited.includes(q.target))throw Error('尚未到访委托目的地');ctx.economy.gold+=8;}
   q.status='completed';s.trust[npc.id]=Math.min(100,(s.trust[npc.id]||0)+10);message='完成'+q.name+'，报酬已入账，信任增加。';log(s,'quest',message);
  }else throw Error('暂不支持该地图行动');
  const dest=node(data,s.locationId),parent=dest.root?node(data,dest.root):null;
  ctx.worldState={...ctx.worldState,location:parent?parent.name:data.scenes.some(scene=>scene.id===dest.id)?dest.name:(dest.parent||dest.name),specificSpot:dest.name,environment:dest.desc,weather:['晴 · 微风','薄云 · 轻风','晴 · 温暖'][hash(s.seed+Math.floor(s.minutes/360))%3]};
  if(['walk','roam'].includes(action.type)&&!Nav.arrival(data,s,s.pose.sceneId,s.pose))ctx.worldState.specificSpot=dest.name+(s.pose.airborne?'附近空域':action.type==='roam'?'附近旷野':'附近道路');
  if(s.pose.sceneId==='world'&&!Nav.arrival(data,s,'world',s.pose)){ctx.worldState.location='斗气大陆';ctx.worldState.specificSpot='大陆'+(s.pose.airborne?'空域':'旷野')+'（'+s.pose.x.toFixed(1)+'，'+s.pose.y.toFixed(1)+'）';ctx.worldState.environment='山野行旅，尚未抵达已知聚落。';}
  ctx.player.location=ctx.worldState.location+' · '+ctx.worldState.specificSpot;ctx.player.exploration=s;syncQuests(ctx);
  ctx.message=message;return ctx;
 }
 function promptContext(data,ctx){
  const s=ctx.state;if(!s)return '';const here=node(data,s.locationId);if(!here)return '';
  const npcs=nearbyNpcs(data,ctx).filter(n=>n.available).map(n=>n.name+'（'+n.role+'，原创地方人物，ID:'+n.id+'）').join('、');
  const currentRoot=rootOf(data,s.locationId),known=s.discovered.filter(id=>node(data,id)),local=known.filter(id=>rootOf(data,id)===currentRoot),contextIds=unique(local.concat(known.filter(id=>Nav.publicLandmark(node(data,id))))).slice(0,18);
  const {recent,clues}=journalView(ctx);
  const time=ctx.gameTime;
  const scenario=ctx.player.scenario===undefined?'':'\n地图时刻：'+time.year+'年'+time.month+'月'+time.day+'日 '+String(time.hour).padStart(2,'0')+':'+String(time.minute).padStart(2,'0')+
   (clues.length?'\n手札线索：'+clues.join(' '):'')+
   '\n剧本线索仅由玩家在地图当面打听后确认。只依据已确认的记录回应，不得用正文、变量或行动建议授予线索或改变人物位置。';
  return '【地图已确认事实】\n地图形象：'+Nav.avatar(ctx.player.gender,s.avatarId).name+'（仅外观，不获得原著身份、能力或关系）；移动方式：'+Nav.forms[s.movementMode||'walk'].name+'\n当前位置：'+(ctx.worldState.specificSpot||here.name)+'；环境：'+here.desc+(ctx.travelResourcesEnabled===false?'\n地图行旅资源消耗暂已停用；移动不要求或扣除体力、金币、干粮、水囊。':('\n行旅精力：'+s.vigor+'/100；金币：'+finite(ctx.economy.gold)+'；干粮：'+inventoryCount(ctx,'干粮')+'；水囊：'+inventoryCount(ctx,'水囊')))+'\n附近可交谈人物：'+(npcs||'尚无已知人物')+'\n近期经历：'+recent.join('；')+scenario+'\n已发现地点：'+contextIds.map(id=>node(data,id).name+'('+id+')').join('、')+'\n地图位置、物品、金币、委托结算以程序记录为准。叙事不可自动更改地图状态；秘密地点只按已获得线索提及。新增对话事实不等于已经执行旅行或交易。';
 }
 function proposal(data,ctx,text){
  const match=String(text).match(/<world_action>\s*([\s\S]{1,500}?)\s*<\/world_action>/i);if(!match)return null;
  let a;try{a=JSON.parse(match[1]);}catch{return null;}
  if(!a||typeof a!=='object'||Array.isArray(a)||!['travel','explore','rest','talk'].includes(a.type))return null;
  if(ctx.travelResourcesEnabled===false&&['explore','rest'].includes(a.type))return null;
  if(a.type==='travel'){if(!ctx.state.discovered.includes(a.targetId)||!node(data,a.targetId))return null;return {type:'travel',targetId:a.targetId,mode:['walk','convoy','flight'].includes(a.mode)?a.mode:'walk'};}
  if(a.type==='talk'){if(!nearbyNpcs(data,ctx).some(n=>n.id===a.npcId&&n.available))return null;return {type:'talk',npcId:a.npcId};}
  return {type:a.type};
 }
 return {clone,hash,rank,node,rootOf,initial,normalize,inferLocation,inventoryCount,plan,walkPlan,roamPlan,resolveNpcSchedule,nearbyNpcs,scenarioClues,journalView,transition,promptContext,proposal,gate,advance,revisit};
});
