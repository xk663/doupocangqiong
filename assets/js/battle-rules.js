(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(()=>require('./doupo-content.js').RACES,()=>require('./creation-rules.js'));else root.BattleRules=factory(()=>root.DoupoContent?.RACES,()=>root.CreationRules);})(globalThis,function(races,creation){
 'use strict';
 const REALMS=['斗之气','斗者','斗师','大斗师','斗灵','斗王','斗皇','斗宗','斗尊','半圣','斗圣','斗帝'];
 const PROFILES={cautious:{label:'谨慎型',guardChance:.5,chargeChance:.12,skillChance:.38},aggressive:{label:'猛攻型',guardChance:.12,chargeChance:.55,skillChance:.35},agile:{label:'灵巧型',guardChance:.2,chargeChance:.18,skillChance:.62}};
 const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
 const numerals='〇一二三四五六七八九';
 const number=value=>Number(value)||Math.max(0,numerals.indexOf(value));
 function realmInfo(value){
  const label=String(value||'斗之气');
  const rankText=label.replace(/[·・\s]/g,'');
  let tier=0;
  for(let i=REALMS.length-1;i>=0;i--)if(rankText.includes(REALMS[i])){tier=i;break;}
  const unit=kind=>number(rankText.match(new RegExp('([一二三四五六七八九1-9])'+kind))?.[1]);
  const stage=tier===0?unit('段'):0,stars=tier===0?0:unit('星'),turn=tier===8?unit('转'):0;
  const suffix=/巅峰|后期|中期|初期|[高中低初][阶级]/.exec(rankText)?.[0]||'';
  // Keep the original three-segment baseline. Extra ranks fit below the next major tier.
  let bonus=Math.max(0,stars-1)*.045;
  if(tier===0)bonus=((stage||3)-3)*.045;
  if(tier===8&&(turn||suffix==='巅峰'))bonus=.378+turn*.018;
  if(tier===9)bonus=({中:.18,高:.36})[suffix[0]]||0;
  if(tier===10)bonus+=({中期:.015,后期:.03,巅峰:.045})[suffix]||0;
  return {label,tier,stage,stars,turn,suffix,scale:Math.pow(1.58,tier)*(1+bonus)};
 }
 function rank(value){return realmInfo(value).tier;}
 function seedHash(value){let h=2166136261;for(const c of String(value||'')){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}return h>>>0;}
 function createRng(seed,start=0){
  let index=Number.isSafeInteger(start)&&start>=0?start:0;
  let state=(seedHash(seed)+Math.imul(index,0x6D2B79F5))>>>0;
  const rng=()=>{state=(state+0x6D2B79F5)|0;let t=Math.imul(state^state>>>15,1|state);t^=t+Math.imul(t^t>>>7,61|t);index++;rng.index=index;return((t^t>>>14)>>>0)/4294967296;};
  rng.index=index;return rng;
 }
 // Only explicit numeric fields on equipped items count. Names/descriptions never imply bonuses.
 function equipmentBonuses(equipment={}){
  const result={hp:0,qi:0,attack:0,defense:0,speed:0};
  const slots=['weapon','armor','accessory','ring'];
  const items=slots.some(k=>Object.hasOwn(equipment,k))?slots.map(k=>equipment[k]):[equipment];
  for(const item of items){
   if(!item||typeof item!=='object'||Array.isArray(item))continue;
   const values=item.combatBonuses||item.stats||item;
   for(const key of Object.keys(result)){
    const n=values[key];
    if(typeof n==='number'&&Number.isFinite(n))result[key]+=clamp(n,0,key==='speed'?200:100000);
   }
  }
  return result;
 }
 function styleAdjust(style){return style==='aggressive'?{attack:1.12,defense:.94,speed:1}:style==='agile'?{attack:1,defense:.96,speed:1.12}:{attack:1,defense:1.1,speed:1};}
 function baseStats(input={}){const realm=realmInfo(input.realm||input.initialRealm),b=input.baseStats||{},eq=equipmentBonuses(input.equipment||{}),style=input.behavior||'cautious',adj=styleAdjust(style),scale=realm.scale,end=clamp(Number(b.endurance)||0,0,100),douqi=clamp(Number(b.douqi)||0,0,100),strength=clamp(Number(b.strength)||0,0,100),agility=clamp(Number(b.agility)||0,0,100),speedStat=clamp(Number(b.speed)||0,0,100);const bonus={hp:Number(eq.hp)||0,qi:Number(eq.qi)||0,attack:Number(eq.attack)||0,defense:Number(eq.defense)||0,speed:Number(eq.speed)||0};const maxHp=Math.round(((300+end*12)*scale+bonus.hp)*adj.defense),maxQi=Math.round((150+douqi*10)*scale+bonus.qi),attack=Math.round(((45+strength*3)*scale+bonus.attack)*adj.attack),defense=Math.round(((15+end)*scale+bonus.defense)*adj.defense),speed=Math.max(1,Math.round((85+realm.tier*9+speedStat*2+agility+bonus.speed)*adj.speed));return{maxHp,maxQi,attack,defense,speed,breakdown:{hp:['基础300','耐力 '+end*12,'境界倍率 ×'+scale.toFixed(2),'装备 '+bonus.hp].join(' + '),qi:['基础150','斗气 '+douqi*10,'境界倍率 ×'+scale.toFixed(2),'装备 '+bonus.qi].join(' + '),attack:['基础45','力量 '+strength*3,'境界倍率 ×'+scale.toFixed(2),'装备 '+bonus.attack,'行为修正 ×'+adj.attack].join(' + '),defense:['基础15','耐力 '+end,'境界倍率 ×'+scale.toFixed(2),'装备 '+bonus.defense,'行为修正 ×'+adj.defense].join(' + '),speed:['基础85','境界 '+realm.tier*9,'身法 '+agility,'速度属性 '+speedStat*2,'装备 '+bonus.speed].join(' + ')},realm};}
 function deriveStats(input={}){
  const result=baseStats(input),notes=result.breakdown;
  const race=races()?.find(r=>r.id===input.race);
  const multiply=(key,label,ratio,reason)=>{
   if(!ratio||ratio===1)return;
   result[key]=Math.round(result[key]*ratio);
   notes[label]+='，'+reason+' ×'+ratio;
  };
  if(race){
   for(const [key,label,coeff] of [['maxHp','hp','hp'],['maxQi','qi','dp'],['attack','attack','pa'],['defense','defense','pd']])
    multiply(key,label,race.coeff[coeff],'种族');
  }
  if(input.talents?.includes('c1'))multiply('maxHp','hp',1.1,'身强体健');
  if(input.talents?.includes('c4'))multiply('maxQi','qi',1.1,'精力充沛');
  if(input.bodyId==='fire_spirit'&&input.worldMode==='free'&&input.douqiAttributes?.includes('fire'))
   multiply('attack','attack',1.1,'天生火灵体');
  const adjust=(key,label,value,reason)=>{
   result[key]=Math.max(0,result[key]+value);
   notes[label]+='，'+reason+(value>0?' +':' ')+value;
  };
  if(input.bodyId==='tide_pool')adjust('maxQi','qi',30,'潮汐气海');
  if(input.bodyId==='stone_bones'){
   adjust('defense','defense',6,'磐岩骨');
   adjust('speed','speed',-4,'磐岩骨');
  }
  if(input.bodyId==='snow_step'){
   adjust('defense','defense',-2,'踏雪轻身');
   adjust('speed','speed',10,'踏雪轻身');
  }
  if(input.bodyId==='damaged_meridians'||input.pastId==='meridian_loss'){
   multiply('maxHp','hp',.9,'经脉旧损');
   multiply('maxQi','qi',.9,'经脉旧损');
  }
  if(input.traitIds?.includes('frail_body'))multiply('maxHp','hp',.9,'体弱多病');
  const traits=input.traitIds||[];
  if(traits.includes('battle_instinct'))adjust('attack','attack',3,'战斗直觉');
  if(traits.includes('steady_guard'))adjust('defense','defense',3,'守势如山');
  if(traits.includes('light_feet'))adjust('speed','speed',6,'步履轻捷');
  result.hit=(90+(traits.includes('quick_memory')?3:0)-(traits.includes('shaky_hand')?4:0))/100;
  if(input.fateId&&!input.customChoices?.fate&&creation()?.fateFor){
   const fate=creation().fateFor(input);
   if(fate.hp)adjust('maxHp','hp',fate.hp,fate.name);
   if(fate.dp)adjust('maxQi','qi',fate.dp,fate.name);
  }
  if(input.customChoices){
   const bonus=creation().customBonuses(input);
   for(const [key,label,stat] of [['maxHp','hp','hp'],['maxQi','qi','dp'],['attack','attack','pa'],['defense','defense','pd']])
    if(bonus[stat])adjust(key,label,bonus[stat],'自定义');
  }
  result.maxHp=Math.max(1,result.maxHp);
  return result;
 }
 function profile(value){return PROFILES[value]||PROFILES.cautious;}
 return{REALMS,PROFILES,clamp,realmInfo,rank,createRng,equipmentBonuses,deriveStats,profile};
});
