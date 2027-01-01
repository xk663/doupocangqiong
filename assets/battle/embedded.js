'use strict';
const $=id=>document.getElementById(id);
const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const sides=['player','enemy'],statuses={burn:'灼烧',slow:'减速',haste:'加速'};
const labels={attack:'普通攻击',release:'蓄力重击',charge:'蓄力',guard:'防御',pass:'放弃行动',surrender:'认输',burn:'灼烧'};
function effectLabel(sk){
 if(sk.effect==='burn')return '命中后有 '+Math.round(sk.chance*100)+'% 概率灼烧';
 return ({haste:'自身速度提升 20%',slow:'命中后减速 20%',interrupt:'命中可打断'})[sk.effect]||'';
}
let token='',battle,state,settings,practice,waiting=false,playing=false,frame=0;
let selected,favorite,choices=[],choice=-1,autoTimer,finishPlayback;
function host(type,extra={}){
 if(token)parent.postMessage({channel:'doupo-battle',token,type,revision:battle.revision||0,...extra},location.origin);
}
const dynamic=()=>settings.mode!=='static'&&!reduced.matches;
const skill=id=>state.player.skills.find(x=>x.id===id);
function checkRunners(){
 for(const el of document.querySelectorAll('.runner-sprite')){
  const url=getComputedStyle(el).backgroundImage.match(/^url\(["']?(.+?)["']?\)$/)?.[1];
  if(!url||el.dataset.checked===url)continue;
  el.dataset.checked=url;
  const img=new Image();
  img.onerror=()=>el.classList.add('missing');
  img.src=url;
 }
}
function intent(){
 if(!settings.showIntent||state.phase!=='battle')return '';
 if(state.charging)return '对方正在蓄力';
 return ({charge:'对方准备蓄力',guard:'对方准备防御',skill:'对方准备施展斗技',
  attack:'对方准备普攻',release:'对方将使出重击'})[state.enemyIntent?.type]||'';
}
function applyPreferences(){
 document.body.classList.toggle('race',settings.style==='race');
 document.body.classList.toggle('beast-opponent',state.kind==='beast');
 document.body.classList.toggle('female-hero',['女','female'].includes(state.heroGender));
 if(settings.style==='race')checkRunners();
 $('enemy-intent').textContent=intent();
 $('enemy-intent').hidden=!$('enemy-intent').textContent;
 $('rate').textContent=settings.playback+'×';
 $('rate').hidden=!dynamic();
 $('reset').hidden=!practice;
}
function conditions(side,view){
 const s=view.status[side];
 const marks={burn:'✦',slow:'↓',haste:'↑'};
 const status=Object.entries(s).filter(([key,n])=>statuses[key]&&n>0)
  .map(([key,n])=>marks[key]+statuses[key]+' '+n);
 if(view.guard[side])status.push('◇防御');
 return status;
}
function fighter(side,view){
 const p=view[side],status=conditions(side,view);
 $(side).title=[p.name,p.realm,...status,'速度 '+BattleEngine.speed(view,side),'查看详情'].join(' · ');
 const bar=(key,max,title)=>`<span class="value">${title}<span>${p[key]} / ${p[max]}</span></span>
  <span class="bar ${key}"><i style="width:${100*p[key]/p[max]}%"></i></span>`;
 $(side).innerHTML=`<span class="identity"><b>${esc(p.name)}</b><small>${esc(p.realm)}</small></span>
  ${bar('hp','maxHp','气血')}${bar('qi','maxQi','斗气')}
  <span class="condition">${esc(status.join(' · ')||'速度 '+BattleEngine.speed(view,side))}</span>`;
}
function breakdown(side){
 const actor=state[side],detail=BattleEngine.speedDetails(state,side);
 $('detailName').textContent=actor.name+' · '+actor.realm;
 const mods=detail.modifiers.map(([name,v])=>name+' '+Math.round(100*v)+'%').join(' · ');
 const rows=[['speed','基础速度'],['attack','攻击'],['defense','防御']];
 $('stats').innerHTML=`<b>当前速度 ${detail.value}</b><p>${esc(mods||'无速度修正')}</p>`+
  rows.map(([k,label])=>`<b>${label} ${actor[k]}</b><p>${esc(actor.breakdown?.[k]||'旧存档未记录构成')}</p>`).join('');
 if(state.phase==='battle'){
  const first=BattleEngine.initiative(state).first;
  const hint=document.createElement('p');
  hint.textContent='若速度不变，下次行动条'+(first?(first==='player'?'我方':'敌方')+'先满。':'先手未定。');
  $('stats').append(hint);
 }
 const status=conditions(side,state);
 if(status.length){
  const p=document.createElement('p');p.textContent=status.join(' · ')+(Object.keys(state.status[side]).length?'（数字为剩余自身行动次数）':'');
  $('stats').prepend(p);
 }
 $('details').showModal();
}
function meters(values){
 for(const side of sides){
  const n=Math.min(100,Math.max(0,values[side])),course=$('course-'+side);
  course.style.setProperty('--filled',n+'%');
  $('meter-'+side).textContent=(side==='player'?'我方 ':'敌方 ')+Math.floor(n)+'%';
  course.setAttribute('aria-valuenow',Math.floor(n));
 }
}
function hud(view){
 $('round').textContent='第 '+view.round+' 回合';
 for(const side of sides){
  fighter(side,view);
  const marker=$('marker-'+side);
  marker.classList.toggle('is-slow',!!view.status[side].slow);
  marker.classList.toggle('is-haste',!!view.status[side].haste);
  marker.classList.toggle('is-wounded',view[side].hp/view[side].maxHp<=.5);
 }
}
function unavailable(p){
 if(p.blocked)return p.blocked;
 return p.remaining?'冷却 '+p.remaining+' 次自身行动':p.shortage?'还差 '+p.shortage+' 斗气':'';
}
function forecast(action){
 const p=BattleEngine.preview(state,'player',action);
 const sk=action.type==='skill'?BattleEngine.technique(state.player,action):null;
 const title=sk?.name||labels[action.type];
 const stats=[];
 if(p.hit!==null)stats.push('命中 '+Math.round(100*p.hit)+'%','常规伤害 '+p.damage);
 stats.push(p.cost?p.cost+' 斗气':'无消耗');
 if(p.cooldown)stats.push('冷却 '+p.cooldown+' 次');
 const notes=[];
 if(action.type==='guard')notes.push('下次行动前，直接伤害减半');
 if(action.type==='pass')notes.push('跳过本次行动，不会额外回气');
 const effect=p.effects?[p.segments.length>1?p.segments.join('+'):'',...p.effects.map(effect=>effectLabel({...sk,effect}))].filter(Boolean).join(' · '):sk&&effectLabel(sk);
 if(effect)notes.push(effect);
 if(p.fire){
  if(!p.effects?.includes('burn') && sk.effect!=='burn')notes.push(effectLabel({...sk,effect:'burn'}));
  notes.push(p.fire.source,'灼烧每次 30，持续 2 次行动，与原招共用冷却');
 }else if(sk?.fireNote)notes.push(sk.fireNote);
 if(settings.showIntent){
  const broken=state.charging&&(p.effects?.includes('interrupt')||sk?.effect==='interrupt');
  const counter=broken?{type:'attack'}:state.enemyIntent;
  if(counter){
   const threat=BattleEngine.preview(state,'enemy',counter,action.type==='guard');
   if(threat.hit!==null){
    if(broken)notes[0]+='，仍须防普攻';
    notes.push((action.type==='guard'?'格挡后预计承伤 ':broken?'打断后预计承伤 ':'对方命中预计承伤 ')+threat.damage);
   }
  }
 }
 if(!notes.length&&p.hit!==null)notes.push('暴击伤害 '+p.critical);
 return {title,stats,text:[title,...stats].join(' · '),note:notes.join(' · '),disabled:unavailable(p)};
}
function decision(){
 const favoriteAction=selected.type==='skill'?selected:{type:'skill',id:favorite};
 const chosen=BattleEngine.technique(state.player,favoriteAction),fav=$('favorite');
 fav.hidden=!chosen;
 if(chosen){
  const p=BattleEngine.preview(state,'player',favoriteAction);
  fav.querySelector('b').textContent=chosen.name;
  fav.querySelector('small').textContent=p.remaining?'冷却 '+p.remaining+' 次':unavailable(p)||p.cost+' 斗气';
  fav.classList.toggle('has-palm',Choreography.resolve({type:'skill',skill:chosen}).motion==='palm');
  fav.disabled=!!unavailable(p);
  fav.title=chosen.name+' · '+fav.querySelector('small').textContent;
  fav.setAttribute('aria-pressed',String(selected.type==='skill'));
 }
 const fireOptions=state.player.skills.some(sk=>sk.fireKeys) || state.player.fireReasons?.length;
 $('skillsButton').hidden=state.player.skills.length<2&&!fireOptions;
 $('skillsButton').querySelector('small').textContent=fireOptions?'异火选用':state.player.skills.length+' 招';
 document.querySelectorAll('[data-action]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.action===selected.type)));
 const f=forecast(selected);
 $('forecast').replaceChildren();
 for(const label of [f.title,...f.stats]){
  const part=document.createElement('span');part.textContent=label;
  $('forecast').append(part);
 }
 $('forecast').title=f.text;
 $('confirm').setAttribute('aria-description',f.text);
 $('risk').textContent=f.disabled||f.note;
 $('confirm').disabled=!!f.disabled;
 $('confirm').textContent=selected.type==='pass'?'确认放弃':'确认出招';
}
function choose(action){
 if(playing||waiting)return;
 selected=action;if(action.type==='skill')favorite=action.id;
 decision();
}
function listSkills(){
 const list=$('skillList');list.replaceChildren();
 for(const sk of state.player.skills){
  for(const fire of [null,...(sk.fireKeys||[])]){
   if(!fire && sk.requiresFire && sk.fireKeys.length)continue;
   const action={type:'skill',id:sk.id,...(fire?{fire}:{})},f=forecast(action);
   const btn=document.createElement('button');btn.dataset.skill=sk.id;
   btn.innerHTML=`<b>${esc(f.text)}</b><small>${esc(sk.grade?sk.grade+'阶 · ':'')}${esc(f.note)}</small><strong>${esc(f.disabled)}</strong>`;
   btn.disabled=!!f.disabled;
   btn.onclick=()=>{$('skills').close();choose(action);$('confirm').focus();};
   if(fire)btn.dataset.fire=fire;
   list.append(btn);
  }
 }
 for(const line of state.player.fireReasons||[]){
  const info=document.createElement('p');info.textContent=line;list.append(info);
 }
 $('skills').showModal();list.scrollTop=0;
}
function name(e){return (e.skill?.name||labels[e.type]||'出招')+(e.beats>1?' '+e.beat+'/'+e.beats:'');}
function outcome(e){
 if(e.hit===false)return '闪避';
 const parts=[];
 if(e.critical)parts.push('暴击');
 if(e.blocked)parts.push('格挡');
 if(e.interrupted)parts.push('破招');
 if(e.appliedEffects)parts.push(...e.appliedEffects.map(effect=>statuses[effect]));
 else if(e.applied)parts.push(statuses[e.applied]);
 const lost=e.lostHp??e.before[e.target].hp-e.after[e.target].hp;
 if(lost>0)parts.push('−'+lost);
 if(e.death)parts.push('倒地');
 return parts.join(' ')||name(e);
}
function history(){
 $('log').replaceChildren();
 for(const line of state.log.slice().reverse()){
  const p=document.createElement('p');p.textContent=line;$('log').append(p);
 }
 $('journal').showModal();
}
function cancelAuto(){
 clearTimeout(autoTimer);autoTimer=null;
}
function result(automatic){
 const final=state.events?.filter(e=>e.type!=='meter').at(-1);
 const decisive=final?.type==='burn'?state[final.target].name+'因灼烧倒地':
  final?.death?state[final.actor].name+'使出'+name(final):'';
 $('resultTitle').textContent=({win:'获胜',lose:'落败',surrender:'已认输'})[state.result]+
  (decisive?' · '+decisive:'');
 $('resources').textContent='剩余气血 '+state.player.hp+'，斗气 '+state.player.qi+'。'+
  (practice?'仅供试招，不影响正式角色。':'气血与斗气会按剩余比例继承到下一场。');
 const retry=!!battle.reportUserId,done=battle.status==='reported';
 const hint=$('reportHint'),send=$('copy');
 const auto=automatic&&!practice&&settings.autoReport&&!retry&&!done;
 hint.textContent=practice?'演武结束，不发送战报。':done?'战报已续写。':retry?'重试将复用已保存的战报，调用模型继续正文。':
  auto?'即将自动发送战报并调用模型，选择去向或展开预览可改为手动。':'发送战报将调用模型续写正文，可先选择战后去向。';
 $('preview').hidden=practice||done;
 $('aftermath').replaceChildren();
 if(!practice&&!retry&&!done)choices.forEach((label,index)=>{
  const button=document.createElement('button');button.textContent=label;button.setAttribute('aria-pressed',String(index===choice));
  button.onclick=()=>{
   cancelAuto();choice=choice===index?-1:index;
   hint.textContent='已切换为手动发送，确认后将调用模型。';
   [...$('aftermath').children].forEach((b,i)=>b.setAttribute('aria-pressed',String(i===choice)));
   send.disabled=true;host('preview',{choice});
  };
  $('aftermath').append(button);
 });
 $('restart').textContent=practice?'返回偏好':'收起';
 send.hidden=done;send.disabled=false;
 send.textContent=practice?'重试残局':retry?'重试战后续写':'发送战报并续写';
 if(auto)autoTimer=setTimeout(()=>{send.disabled=true;host('complete');},3200);
}
function render(automatic=false){
 waiting=false;playing=false;document.body.classList.remove('playing');
 $('battle').hidden=false;
 applyPreferences();hud(state);BattleStage.rest(state);
 meters(state.queue[0]==='player'?{...state.meter,player:100}:state.meter);
 $('turn').textContent=state.result?'交锋结束':'轮到你出手';
 $('controls').inert=false;$('skip').hidden=true;
 $('minor').hidden=!!state.result;
 $('replay').hidden=!dynamic()||!state.events?.some(e=>e.type!=='meter');
 for(const id of ['reset','history','player','enemy','rate','replay'])$(id).disabled=false;
 $('playback').hidden=true;$('during').hidden=!!state.result;$('result').hidden=!state.result;
 const events=state.events?.filter(e=>e.type!=='meter')||[];
 $('recent').textContent=events.slice(-2).map(e=>e.damage||e.hit===false||e.applied?name(e)+' '+outcome(e):name(e)).join(' · ')||
  (practice?'选招比较预估，确认后出招':'点击人物面板查看数值');
 if(state.result)result(automatic);else decision();
}

// A replay consumes only the published frames. Ending or skipping it never posts an action.
function snapshot(snap){
 return {...state,...snap,player:{...state.player,...snap.player},enemy:{...state.enemy,...snap.enemy}};
}
function run(automatic=false){
 cancelAuto();
 const plan=dynamic()?Choreography.plan(state.events,settings):[];
 if(!plan.length){render(automatic);return;}
 playing=true;waiting=false;
 document.body.classList.add('playing');
 $('battle').hidden=false;$('during').hidden=true;$('result').hidden=true;$('playback').hidden=false;
 $('stepLabel').textContent='行动进度';
 $('moveName').textContent='交锋';
 $('feedback').textContent='';
 const count=plan.filter(x=>x.event.type!=='meter').length;
 let step=0;
 const progress=$('progress').firstElementChild;
 $('enemy-intent').hidden=true;$('skip').hidden=false;$('replay').hidden=true;
 $('controls').inert=true;
 $('minor').hidden=true;
 for(const id of ['reset','history','player','enemy','rate'])$(id).disabled=true;
 let index=0,start,paid,landed,view;
 const first=plan.find(x=>x.event.type!=='meter');
 view=first?snapshot(first.event.before):state;
 hud(view);BattleStage.rest(view);
 $('recent').textContent='行动进度累计中';
 function stopRunning(){
  for(const side of sides)$('marker-'+side).classList.remove('is-running');
 }
 finishPlayback=()=>{
  cancelAnimationFrame(frame);finishPlayback=null;stopRunning();
  render(automatic);
 };
 function play(now){
  const part=plan[index],e=part.event;
  if(start===undefined){
   start=now;paid=false;landed=false;
   if(e.type==='meter'){
    $('turn').textContent='行动中';
    for(const side of sides){
     const marker=$('marker-'+side);
     marker.classList.toggle('is-running',e.after[side]>e.before[side]);
     marker.style.setProperty('--stride',Math.max(.15,.46*105/e.speeds[side]/settings.playback)+'s');
    }
   }else{
    view=snapshot(e.before);
    hud(view);meters({...view.meter,[e.actor]:100});
    BattleStage.rest(view);BattleStage.prepare(part,settings.mode==='simple');
    $('turn').textContent=e.actor==='player'?'我方出手':'敌方出手';
    $('stepLabel').textContent=(++step)+' / '+count+'　'+(e.actor==='player'?'我方':'敌方');
    $('moveName').textContent=name(e);
    $('feedback').textContent=({guard:'收臂立盾',skill:'凝气起势',burn:'灼烧发作',attack:'起势',release:'重击落下'})[e.type]||name(e);
    $('recent').textContent=state[e.actor].name+' · '+name(e);
   }
  }
  const t=Math.min(1,(now-start)/part.ms);
  progress.style.transform='scaleX('+((index+t)/plan.length)+')';
  if(e.type==='meter'){
   const values={};
   for(const side of sides)values[side]=e.before[side]+(e.after[side]-e.before[side])*t;
   meters(values);
  }else{
   if(!paid&&t>=part.impact*.42){
    paid=true;view[e.actor].qi=e.after[e.actor].qi;fighter(e.actor,view);
    if(e.cost)$('feedback').textContent='消耗 '+e.cost+' 斗气';
    if(e.cost)$('recent').textContent=name(e)+' · 消耗 '+e.cost+' 斗气';
   }
   if(!landed&&t>=part.impact){
    landed=true;view=snapshot(e.after);hud(view);meters(view.meter);
    $('feedback').textContent=outcome(e);
    $('recent').textContent=state[e.actor].name+' · '+name(e)+(e.damage||e.hit===false||e.applied?' · '+outcome(e):'');
   }
   BattleStage.animate(part,t,view,outcome(e));
  }
  if(t>=1){
   stopRunning();BattleStage.rest(view);
   index++;start=undefined;
   if(index===plan.length){finishPlayback();return;}
  }
  frame=requestAnimationFrame(tick);
 }
 function tick(now){
  try{play(now);}catch(err){
   console.warn('跳过不可用的演出片段',err);finishPlayback?.();
  }
 }
 frame=requestAnimationFrame(tick);
}
function submit(action){
 if(playing||waiting||state.phase!=='battle')return;
 waiting=true;$('controls').inert=true;$('minor').hidden=true;$('replay').disabled=true;$('reset').disabled=true;
 $('recent').textContent=practice?'正在试招…':'正在保存行动…';
 host('action',{action});
}
function reset(){
 if(!practice||waiting||playing)return;
 waiting=true;host('reset');
}
for(const side of sides)$(side).onclick=()=>breakdown(side);
document.querySelectorAll('[data-action]').forEach(btn=>btn.onclick=()=>choose({type:btn.dataset.action}));
$('favorite').onclick=()=>choose(selected.type==='skill'?selected:{type:'skill',id:favorite});
$('skillsButton').onclick=listSkills;
$('history').onclick=history;
$('confirm').onclick=()=>submit(selected);
$('surrender').onclick=()=>$('surrenderDialog').showModal();
$('cancelSurrender').onclick=()=>$('surrenderDialog').close();
$('confirmSurrender').onclick=()=>{$('surrenderDialog').close();submit({type:'surrender'});};
$('reset').onclick=reset;
$('restart').onclick=()=>host('close');
$('copy').onclick=()=>{
 if(practice)return reset();
 cancelAuto();$('copy').disabled=true;host('report',{choice});
};
$('preview').ontoggle=()=>{
 if($('preview').open&&autoTimer){
  cancelAuto();$('reportHint').textContent='已暂停自动发送，确认后将调用模型。';
 }
};
$('replay').onclick=()=>{if(!waiting&&!playing)run(false);};
$('skip').onclick=()=>finishPlayback?.();
$('rate').onclick=()=>{
 settings.playback=({1:2,2:.5,0.5:1})[settings.playback];
 $('rate').textContent=settings.playback+'×';
};
reduced.addEventListener('change',()=>{
 if(!state)return;
 if(playing)finishPlayback?.();
 else if(!waiting){cancelAuto();render();}
});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&!document.querySelector('dialog[open]'))host('close');
});
window.addEventListener('message',e=>{
 const m=e.data;
 if(e.source!==parent||e.origin!==location.origin||m?.channel!=='doupo-battle')return;
 if(m.type==='init'){
  if(token||!m.token)return;
  token=m.token;settings=m.settings;practice=m.practice;document.body.dataset.theme=m.theme;
 }else if(!token||token!==m.token)return;
 if(m.type==='state'||m.type==='init'){
  cancelAuto();battle=m.battle;state=battle.state;
  // Old saves have no replay, and an unusable replay never invalidates a saved fight.
  if(!Choreography.usable(state.events))state={...state,events:[]};
  choice=-1;choices=m.choices||[];$('report').value=m.report||'';$('preview').open=false;
  selected={type:'attack'};
  if(!skill(favorite))favorite=skill(settings.preferredSkill)?.id||state.player.skills[0]?.id;
  if(practice&&!state.events?.length){
   favorite=state.player.skills[0]?.id;
   if(favorite&&settings.showIntent)selected={type:'skill',id:favorite};
  }
  if(m.play){applyPreferences();run(true);}else render();
 }else if(m.type==='preview'&&m.choice===choice){
  $('report').value=m.report;$('preview').open=true;$('copy').disabled=false;
 }else if(m.type==='preferences'){
  settings=m.settings;applyPreferences();
  if(!playing&&!waiting)render();
 }else if(m.type==='error'){
  render();$('recent').textContent=m.message;
 }
});
