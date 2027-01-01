// An isolated exercise. No live player, persistence, chat or model dependencies.
(function(root,factory){
 if(typeof module==='object'&&module.exports)module.exports=factory(require('./battle-core.js'),require('./skill-library.js'));
 else root.BattlePractice=factory(root.BattleCore,root.SkillLibrary);
})(globalThis,function(core,library){
 'use strict';
 const moves=[
  ['断潮掌','玄','interrupt','推掌卷起潮汐，命中可打断蓄力'],
  ['九霄雷龙拳','地','none','拳法引雷，紫电沿龙形轨迹轰击'],
  ['照月剑','玄','none','剑法横斩，剑气如月牙'],
  ['飞燕回身','黄','haste','身法侧移，提升速度'],
  ['无名式','黄','none','击打对手'],
  ['坠岳尺','地','slow','抡起重尺下劈，命中使敌人减速'],
  ['流萤','玄','burn','投出火球使敌人持续燃烧'],
  ['听澜','地','none','灵魂攻击化作波纹'],
  ['双焰归一','天','burn','异火融合后投掷，造成灼烧']
 ];
 function practice(skill,scenario){
  const sample={name:'沈砚',realm:'斗师三星',baseStats:{endurance:4,douqi:4,speed:7,strength:26},
   combatVitals:{hpRatio:.58,qiRatio:.32},
   battleSkills:moves.map(([name,grade,effect,desc])=>({name,grade,effect,source:'演武',
    evidence:'你已掌握'+grade+'阶《'+name+'》，'+desc+'。'}))};
  const offer={id:'practice',status:'offered',seed:'snow-1',kind:'human',enemyName:'赤衣刀客',
   realm:'斗师二星',behavior:'aggressive',enemyStats:{endurance:5,speed:3,strength:17}};
  let b=core.begin(offer,sample);
  for(let i=0;i<2;i++)b=core.transition(b,{type:'attack'});
  b.state.enemy.weaponStyle='blade';
  b.state.events=[];b.state.trace=[];
  if(skill?.form){
   const technique=library.compile(core.skill(skill),skill.form);
   b.state.player.qi=Math.max(b.state.player.qi,Math.min(b.state.player.maxQi,technique.cost));
   b.state.player.skills=[technique,...b.state.player.skills.filter(sk=>sk.id!==technique.id)];
   if(scenario==='finish')b.state.enemy.hp=100;
   if(scenario==='idle'){b.state.charging=false;b.state.enemyIntent={type:'attack'};}
  }
  return b;
 }
 practice.example=()=>{
  const skill=core.skill({name:'回澜三叠掌',grade:'玄',messageId:'practice-three-wave',source:'演武',
   evidence:'你已掌握玄阶斗技《回澜三叠掌》，推掌激起三重水浪，前两重减速，末重可打断对手蓄力。'});
  return library.compile(skill,library.sketch(skill));
 };
 return practice;
});
