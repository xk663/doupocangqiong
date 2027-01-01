(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('./battle-rules.js'));else root.BattleEngine=factory(root.BattleRules);})(globalThis,function(BattleRules){
'use strict';
const baseSkills=[{id:'baji',name:'八极崩',source:'斗技',cost:65,power:1.7,cooldown:1,effect:'interrupt',chance:1},{id:'fire',name:'青焰掌',source:'功法技能',cost:85,power:1.25,cooldown:2,effect:'burn',chance:.7},{id:'slow',name:'震步掌',source:'斗技',cost:55,power:.8,cooldown:2,effect:'slow',chance:1},{id:'step',name:'游身步',source:'功法技能',cost:45,power:0,cooldown:2,effect:'haste',chance:1}];
const templates={player:{name:'萧炎',realm:'大斗师二星',maxHp:1000,hp:1000,maxQi:500,qi:500,attack:155,defense:65,speed:105,hit:.90,dodge:.08,skills:baseSkills},enemy:{name:'黑角域劫掠者',realm:'大斗师一星',maxHp:920,hp:920,maxQi:400,qi:400,attack:145,defense:60,speed:94,hit:.88,dodge:.06,skills:[{id:'blade',name:'裂石刀',source:'斗技',cost:65,power:1.55,cooldown:2,effect:'none',chance:0},{id:'sweep',name:'绊足斩',source:'斗技',cost:50,power:1.05,cooldown:2,effect:'slow',chance:.65}]}};
const clone=x=>JSON.parse(JSON.stringify(x));const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
function skill(input){const name=String(input.name||'').trim();if(!name||name.length>20)throw Error('技能名称须为 1～20 个字符');const power=Number(input.power),effect=input.effect;if(!Number.isFinite(power)||power<.5||power>2||!['none','burn','slow'].includes(effect))throw Error('技能威力或效果不在允许范围');return{id:'custom-'+Date.now()+'-'+Math.random().toString(36).slice(2,7),name,source:'自创技能',power,effect,chance:effect==='none'?0:.55,cost:Math.round(25+power*35+(effect==='none'?0:20)),cooldown:power>=1.5||effect!=='none'?2:1};}
function fresh(custom=[]){const p=clone(templates.player),e=clone(templates.enemy);p.skills.push(...clone(custom));return{version:1,phase:'encounter',round:0,player:p,enemy:e,status:{player:{},enemy:{}},cooldowns:{player:{},enemy:{}},guard:{player:false,enemy:false},queue:[],meter:{player:0,enemy:0},actions:{player:0,enemy:0},trace:[],enemyIntent:{type:'charge'},charging:false,log:[],result:null};}
function log(s,msg){s.log.push(msg);if(s.log.length>200)s.log.shift();}
function speedDetails(s,side){const b=s[side],st=s.status[side],mod=[];if(b.hp/b.maxHp<=.25)mod.push(['重伤',-.10]);else if(b.hp/b.maxHp<=.5)mod.push(['受伤',-.05]);if(b.qi/b.maxQi<=.15)mod.push(['斗气不足',-.04]);if(st.slow)mod.push(['减速',-.20]);if(st.haste)mod.push(['加速',.20]);return{base:b.speed,modifiers:mod,value:Math.max(1,Math.round(b.speed*mod.reduce((v,x)=>v+x[1],1)))};}
function speed(s,side){return speedDetails(s,side).value;}
function migrate(s){if(!s.meter){s.meter={player:0,enemy:0};s.actions={player:Math.max(0,s.round-1),enemy:Math.max(0,s.round-1)};s.trace=[];if(s.phase==='battle')log(s,'已从旧版存档继续：行动条从当前玩家行动开始重新累计。');}if(!s.actions)s.actions={player:0,enemy:0};if(!s.enemyIntent)s.enemyIntent={type:'charge'};if(typeof s.charging!=='boolean')s.charging=false;for(const base of (s.integrated?[]:baseSkills)){const old=s.player.skills.find(x=>x.id===base.id);if(old)Object.assign(old,base);else s.player.skills.push(clone(base));}return s;}
// Project only the race to the next action. Ties are resolved exclusively in nextActor.
function initiative(s){
 const a=speed(s,'player'),b=speed(s,'enemy');
 const tp=Math.max(0,100-s.meter.player)/a,te=Math.max(0,100-s.meter.enemy)/b;
 const first=Math.abs(tp-te)<1e-9?null:tp<te?'player':'enemy';
 return {a,b,first,delta:Math.min(tp,te)};
}
function nextActor(s,rng){
 const m=s.meter,before={...m},{a,b,first,delta}=initiative(s);
 m.player=Math.min(100,m.player+delta*a);
 m.enemy=Math.min(100,m.enemy+delta*b);
 const who=first||(rng()<.5?'player':'enemy');
 const step={before,after:{...m},actor:who,elapsed:delta,speeds:{player:a,enemy:b}};
 s.trace.push(step);s.events.push({type:'meter',...step});
 m[who]=0;s.queue=[who];
 if(!s.round){s.round=1;log(s,'开战先手：'+s[who].name+'（速度 '+a+' 对 '+b+'）。');}
 return who;
}
function finish(s,result){s.phase='ended';s.result=result;s.queue=[];log(s,result==='win'?'战斗结束：你获胜。':result==='surrender'?'战斗结束：你已认输。':'战斗结束：你已落败。');}
function check(s){if(s.enemy.hp<=0){finish(s,'win');return true;}if(s.player.hp<=0){finish(s,'lose');return true;}return false;}
// The renderer receives just the changed turn. Never copy the log, RNG or prior frames.
function view(s){
 const vitals=side=>({hp:s[side].hp,qi:s[side].qi});
 return {player:vitals('player'),enemy:vitals('enemy'),status:clone(s.status),
  guard:{...s.guard},meter:{...s.meter},round:s.round,charging:s.charging};
}
const opposite=side=>side==='player'?'enemy':'player';
function technique(actor,action){
 if(action.type==='release')return {name:'蓄力重击',power:2.1,effect:'none',chance:0};
 if(action.type!=='skill')return;
 const base=actor.skills.find(x=>x.id===action.id);
 if(!base || !action.fire)return base;
 const fire=actor.flames?.find(f=>f.key===action.fire);
 if(!fire || !base.fireKeys?.includes(fire.key))return;
 const sk={...base,fire,name:base.name+' · '+fire.name,cost:base.cost+20,cooldown:base.cooldown+1};
 // An existing burn becomes reliable on hit. New burns roll once, including multi-hit techniques.
 const burning=base.form?base.form.beats.some(b=>b.effects.includes('burn')):base.effect==='burn';
 sk.chance=burning?1:.7;
 if(base.form && !burning){
  sk.form=clone(base.form);
  sk.form.beats.at(-1).effects.push('burn');
 }else if(!base.form && base.effect==='none')sk.effect='burn';
 return sk;
}
function damage(actor,target,power,critical,guarded){
 return Math.max(1,Math.round((actor.attack*power-target.defense*.55)*(critical?1.5:1)*(guarded?.5:1)));
}
function preview(s,side,action,guarded=s.guard[opposite(side)]){
 const actor=s[side],target=s[opposite(side)],sk=technique(actor,action);
 const strike=action.type==='attack'||(sk&&sk.effect!=='haste');
 const cost=sk?.cost??(action.type==='charge'?90:0);
 const blocked=action.type==='skill' && (!sk || sk.requiresFire && !sk.fire);
 return {...(blocked?{blocked:sk?.fireNote||'请选择可用异火'}:{}),
  ...(sk?.fire?{fire:sk.fire,chance:sk.chance,name:sk.name}:{}),cost,shortage:Math.max(0,cost-actor.qi),cooldown:sk?.cooldown||0,
  remaining:sk?.id?s.cooldowns[side][sk.id]||0:0,
  hit:strike?clamp(actor.hit-target.dodge,.2,.98):null,
  damage:strike?damage(actor,target,sk?.power??1,false,guarded):0,
  critical:strike?damage(actor,target,sk?.power??1,true,guarded):0,
  ...(sk?.fire&&!sk.form?{effects:[...new Set([sk.effect,'burn'])],segments:[damage(actor,target,sk.power,false,guarded)]}:{}),
  ...(sk?.form?{segments:splitDamage(strike?damage(actor,target,sk.power,false,guarded):0,sk.form.beats),
   effects:[...new Set(sk.form.beats.flatMap(beat=>beat.effects))]}:{})};
}
function splitDamage(total,beats){
 const weight=beats.reduce((sum,beat)=>sum+beat.weight,0);
 let allocated=0,cumulative=0;
 return beats.map(beat=>{
  cumulative+=beat.weight;
  const next=Math.round(total*cumulative/weight),portion=next-allocated;
  allocated=next;
  return portion;
 });
}
function event(s,side,type,target,sk){
 const e={type,actor:side,target,before:view(s),hit:null,critical:false,blocked:false,
  interrupted:false,damage:0,lostHp:0,cost:0,death:false};
 if(sk)e.skill=clone(sk);
 if(s[side].weaponStyle)e.weaponStyle=s[side].weaponStyle;
 s.events.push(e);
 return e;
}
function resolved(s,e){
 e.after=view(s);
 e.cost=e.before[e.actor].qi-e.after[e.actor].qi;
 e.lostHp=e.before[e.target].hp-e.after[e.target].hp;
 e.death=e.after[e.target].hp===0;
}
function doForm(s,side,sk,p,rng){
 const other=opposite(side),actor=s[side],target=s[other],beats=sk.form.beats;
 const strike=p.hit!==null,hit=strike?rng()<p.hit:null;
 const critical=hit&&rng()<.1,blocked=hit&&s.guard[other];
 const portions=splitDamage(hit?(critical?p.critical:p.damage):0,beats);
 for(const [index,beat] of beats.entries()){
  const frame=event(s,side,'skill',strike?other:side,sk);
  frame.beat=index+1;frame.beats=beats.length;
  frame.hit=hit;frame.critical=!!critical;frame.blocked=!!blocked;
  if(index===0){actor.qi-=sk.cost;s.cooldowns[side][sk.id]=sk.cooldown+1;s.guard[side]=false;log(s,actor.name+'施展'+sk.name+'，消耗 '+sk.cost+' 斗气。');}
  if(hit===false){
   log(s,actor.name+'使用'+sk.name+'，被'+target.name+'避开。');
   resolved(s,frame);
   break;
  }
  if(strike){
   frame.damage=portions[index];
   target.hp=Math.max(0,target.hp-frame.damage);
   log(s,actor.name+'施展'+sk.name+(beats.length>1?'（第 '+frame.beat+' 段）':'')+'，'+target.name+'损失 '+(frame.before[other].hp-target.hp)+' 点气血。');
  }
  if(!strike||target.hp>0){
   const applied=[];
   for(const effect of beat.effects){
    if(effect==='haste'){
     s.status[side].haste=3;applied.push(effect);log(s,actor.name+'速度提升，持续接下来 2 次自身行动。');
    }else if(effect==='interrupt'){
     if(side==='player'&&s.charging){
      s.charging=false;s.enemyIntent={type:'attack'};frame.interrupted=true;log(s,sk.name+'打断了蓄力重击！');
     }
    }else if(effect==='slow'||effect==='burn'&&rng()<sk.chance){
     s.status[other][effect]=2;applied.push(effect);
     log(s,target.name+(effect==='slow'?'减速':'灼烧')+'，持续至之后第 2 次行动结束。');
    }
   }
   if(applied.length){frame.applied=applied[0];frame.appliedEffects=applied;}
  }
  resolved(s,frame);
  if(strike&&!target.hp)break;
 }
}
function doAction(s,side,action,rng){
 const other=opposite(side),actor=s[side],target=s[other];
 if(action.type==='charge'&&actor.qi<90){
  log(s,actor.name+'斗气不足，改为普通攻击。');
  action={type:'attack'};
 }
 const sk=technique(actor,action),p=preview(s,side,action);
 if(action.type==='skill'&&(!sk||p.blocked||p.shortage||p.remaining>0))throw Error('该技能目前不可使用');
 if(action.type==='skill'&&sk.form){doForm(s,side,sk,p,rng);return;}
 const e=event(s,side,action.type,p.hit===null?side:other,sk);
 s.guard[side]=false;
 if(action.type==='charge'){
  actor.qi-=90;s.charging=true;
  log(s,actor.name+'开始蓄力重击，消耗 90 斗气！');
 }else if(action.type==='surrender'){
  finish(s,side==='player'?'surrender':'win');
 }else if(action.type==='guard'){
  s.guard[side]=true;log(s,actor.name+'摆出防御姿态，持续到下次行动。');
 }else if(action.type==='pass'){
  log(s,actor.name+'放弃了本次行动。');
 }else{
  if(action.type==='release')s.charging=false;
  if(action.type==='skill'){
   actor.qi-=sk.cost;s.cooldowns[side][sk.id]=sk.cooldown+1;
  }
  if(sk?.effect==='haste'){
   s.status[side].haste=2;e.applied='haste';
   log(s,actor.name+'施展'+sk.name+'，速度提升，消耗 '+sk.cost+' 斗气。');
  }else{
   if(p.hit===null)throw Error('未知行动');
   const label=sk?sk.name:'普通攻击';
   e.hit=rng()<p.hit;
   if(!e.hit)log(s,actor.name+'使用'+label+'，被'+target.name+'避开。');
   else{
    e.critical=rng()<.1;e.blocked=s.guard[other];
    e.damage=e.critical?p.critical:p.damage;
    target.hp=Math.max(0,target.hp-e.damage);
    log(s,actor.name+'使用'+label+(e.critical?'（暴击）':'')+'，对'+target.name+'造成 '+e.damage+' 点伤害'+(e.blocked?'（防御减伤）':'')+'。');
    if(sk?.effect==='interrupt'&&side==='player'&&s.charging){
     s.charging=false;s.enemyIntent={type:'attack'};e.interrupted=true;
     log(s,sk.name+'命中，打断了蓄力重击！');
    }
    if(sk?.fire && sk.effect!=='burn' && target.hp>0 && rng()<sk.chance){
     s.status[other].burn=2;e.applied='burn';e.appliedEffects=['burn'];
     log(s,target.name+'陷入灼烧，持续 2 回合。');
    }
    if(sk&&['burn','slow'].includes(sk.effect)&&rng()<(sk.fire&&sk.effect==='slow'?1:sk.chance)){
     s.status[other][sk.effect]=2;e.applied=sk.effect;
     if(e.appliedEffects)e.appliedEffects.push(sk.effect);
     log(s,target.name+'陷入'+(sk.effect==='burn'?'灼烧':'减速')+'，持续 2 回合。');
    }
   }
  }
 }
 resolved(s,e);
}
function actionEnd(s,side){
 const st=s.status[side];
 let last=s.events.at(-1);
 if(st.burn){
  last=event(s,side,'burn',side);last.damage=30;
  s[side].hp=Math.max(0,s[side].hp-30);
  log(s,s[side].name+'受到 30 点灼烧伤害。');
 }
 for(const k of Object.keys(st)){st[k]--;if(st[k]<=0)delete st[k];}
 for(const k of Object.keys(s.cooldowns[side]))s.cooldowns[side][k]=Math.max(0,s.cooldowns[side][k]-1);
 s.actions[side]++;s.round=Math.max(1,Math.floor((s.actions.player+s.actions.enemy)/2)+1);
 resolved(s,last);check(s);
}
function planEnemy(s,rng){if(s.charging)return{type:'release'};const style=typeof BattleRules!=='undefined'?BattleRules.profile(s.enemy.behavior):{guardChance:.3,chargeChance:.35,skillChance:.45};if(s.enemy.hp/s.enemy.maxHp<.3&&rng()<style.guardChance)return{type:'guard'};if(s.enemy.qi>=90&&rng()<style.chargeChance)return{type:'charge'};const options=s.enemy.skills.filter(x=>s.enemy.qi>=x.cost&&!(s.cooldowns.enemy[x.id]>0));if(options.length&&rng()<style.skillChance)return{type:'skill',id:options[Math.floor(rng()*options.length)].id};return{type:'attack'};}
function enemyIntentText(s){if(s.charging)return'正在蓄力「蓄力重击」：下次行动释放，可用具有打断效果的技能命中打断。';const x=s.enemyIntent||{type:'attack'};if(x.type==='charge')return'正在寻找机会：下次行动开始蓄力「蓄力重击」。';if(x.type==='guard')return'似乎准备防守。';if(x.type==='skill')return'斗气涌动，似乎准备施展斗技。';return'正寻机发动普通攻击。';}
function resetTurn(s){
 delete s.visualStart;
 s.trace=[];s.events=[];
}
function advance(s,rng){
 while(s.phase==='battle'){
  if(nextActor(s,rng)==='player')break;
  s.queue=[];
  doAction(s,'enemy',s.enemyIntent||{type:'attack'},rng);
  if(!check(s))actionEnd(s,'enemy');
  if(s.phase==='battle')s.enemyIntent=planEnemy(s,rng);
 }
 return s;
}
function start(s,rng=Math.random){
 if(s.phase!=='encounter')throw Error('当前无法开始战斗');
 s.phase='battle';resetTurn(s);log(s,'遭遇战开始。');
 return advance(s,rng);
}
function act(s,action,rng=Math.random){
 migrate(s);
 if(s.phase!=='battle'||s.queue[0]!=='player')throw Error('现在不是你的行动时间');
 if(action.type==='skill'){
  const sk=technique(s.player,action);
  if(!sk||sk.requiresFire&&!sk.fire||s.player.qi<sk.cost||s.cooldowns.player[sk.id]>0)throw Error('该技能目前不可使用');
 }
 resetTurn(s);s.queue=[];
 doAction(s,'player',action,rng);
 const cast=s.events[0]?.skill;
 if(cast?.fire){
  const lost=s.events.reduce((n,e)=>n+e.lostHp,0);
  const note=cast.name+'（'+cast.fire.source+'），消耗 '+cast.cost+' 斗气，冷却 '+cast.cooldown+' 次，'+
   (s.events[0].hit?'实际扣血 '+lost:'未命中');
  (s.flameUses ||= []).push({members:cast.fire.members,note,...(cast.fire.loanId?{loanId:cast.fire.loanId}:{})});
  log(s,note+'。');
 }
 if(s.phase!=='ended'&&!check(s)){
  actionEnd(s,'player');
  advance(s,rng);
 }
 return s;
}
function report(s){if(s.phase!=='ended')throw Error('战斗尚未结束');const result={win:'玩家获胜',lose:'玩家落败',surrender:'玩家认输'}[s.result];return `【战斗记录】\n对手：${s.enemy.name}（${s.enemy.realm}）\n结果：${result}\n回合：${s.round}\n${s.player.name}剩余气血 ${s.player.hp}/${s.player.maxHp}，斗气 ${s.player.qi}/${s.player.maxQi}。\n${s.enemy.name}剩余气血 ${s.enemy.hp}/${s.enemy.maxHp}。\n经过：\n${s.log.join('\n')}\n请依据上述结果继续剧情，不改变战斗结算。`;}
return{fresh,start,act,technique,preview,initiative,report,skill,speed,speedDetails,migrate,enemyIntentText};});
