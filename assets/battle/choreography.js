(function(root,factory){
 if(typeof module==='object'&&module.exports)module.exports=factory();
 else root.Choreography=factory();
})(globalThis,function(){
 'use strict';
 const motions=[
  ['fusion',/异火融合|融合异火/],['step',/身法|侧移/],['heavy',/重尺|重兵|重锤|重劈/],
  ['blade',/刀法|剑法|拔剑|斩击|横斩|剑气|刀光/],['palm',/推掌|掌法|掌风|掌印/],
  ['fist',/拳法|出拳|挥拳|拳劲/],['soul',/灵魂攻击|灵魂冲击|魂力/]
 ];
 const specials=[
  {name:'断潮掌',proof:/潮汐|潮水/,motion:'palm',element:'water',shape:'fan',special:'tide'}
 ];
 const defaults={step:'trail',palm:'fan',fist:'ring',blade:'crescent',heavy:'quake',
  soul:'ripple',fusion:'orb',guard:'ward',charge:'charge',pulse:'wave',burn:'ember'};
 function resolve(event){
  const sk=event.skill||{};
  // Strip the entire title before considering the source sentence. Appearance never grants an effect.
  const proof=sk.name?String(sk.evidence||'').split(sk.name).join(''):'';
  const special=specials.find(x=>sk.name===x.name&&x.proof.test(proof));
  const scale=({黄:.86,玄:1,地:1.2,天:1.4})[sk.grade]||1;
  if(sk.fire){
   const fused=sk.fire.members.length>1;
   const base=resolve({...event,skill:{...sk,fire:null,name:sk.name.slice(0,-sk.fire.name.length-3)}});
   return {...base,element:'fire',motion:fused?'fusion':base.motion,shape:fused?'orb':base.shape};
  }
  if(sk.form?.schema===1){
   const {motion,shape,element,rhythm}=sk.form;
   const phase=event.beats>1?(event.beat-1)/(event.beats-1):1;
   const size=rhythm==='rising'?.7+.52*phase:1;
   return {motion,shape,element,rhythm,phase,scale:scale*size};
  }
  if(special)return {special:special.special,motion:special.motion,shape:special.shape,element:special.element,scale};
  let motion=event.type;
  if(motion==='skill')motion=motions.find(([,re])=>re.test(proof))?.[0]||
   (sk.effect==='haste'?'step':'pulse');
  if(motion==='attack')motion=event.weaponStyle==='blade'?'blade':'fist';
  if(motion==='release')motion='heavy';
  const element=/引雷|雷电|雷属性|电弧|紫电|落雷/.test(proof)?'thunder':
   /火焰|火属性|火球|异火|火浪/.test(proof)||sk.effect==='burn'||motion==='burn'?'fire':
   /水属性|潮汐|水浪/.test(proof)?'water':motion==='soul'?'soul':'neutral';
  const shape=/龙形|化龙|游龙/.test(proof)?'dragon':/火球/.test(proof)?'orb':
   /雷柱|落雷/.test(proof)?'bolt':defaults[motion]||'still';
  return {motion,element,scale,shape};
 }
 function usable(events){
  const side=x=>x==='player'||x==='enemy';
  const view=x=>x?.player&&x.enemy&&x.meter&&x.status?.player&&x.status.enemy&&x.guard;
  return Array.isArray(events)&&events.every(e=>side(e?.actor)&&(e.type==='meter'?
   e.before&&e.after&&e.speeds:side(e.target)&&view(e.before)&&view(e.after)));
 }
 function plan(events,settings){
  if(!Array.isArray(events)||settings.mode==='static')return [];
  const race=settings.style==='race',short=settings.mode==='simple',rate=settings.playback||1;
  return events.map(e=>{
   const visual=resolve(e);
   let impact=.55;
   let ms=({skill:1165,attack:815,charge:800,release:1080,guard:620,burn:620,pass:380,surrender:450})[e.type];
   if(e.beat){
    if(e.beats>1)ms=e.beat===1?640:e.beat===e.beats?570:420;
    if(visual.rhythm==='swift')ms*=.8;
    if(visual.rhythm==='rising')impact=e.beat===1?.65:.47;
   }
   if(e.type==='meter')ms=Math.min(race?1300:100,e.elapsed*(race?1300:250));
   if(e.critical)ms+=120;
   if(e.type==='attack'&&e.actor==='enemy')impact=.36;
   return {event:e,visual,impact,ms:ms*(short?.51:1)/rate};
  }).filter(x=>x.ms>0);
 }
 return {resolve,plan,usable};
});
