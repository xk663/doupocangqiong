var SkillLibrary = (function () {
  'use strict';
  const motions = {palm:/推掌|掌法|掌风|掌印/, fist:/拳法|出拳|挥拳|拳劲/, blade:/剑法|刀法|拔剑|剑气|刀光|斩击|横斩/,
    heavy:/重尺|重锤|重兵|重劈/, step:/身法|侧移|步法/, soul:/灵魂攻击|灵魂冲击|魂力/, fusion:/融合异火|异火融合/};
  const elements = {water:/水浪|潮汐|水属性|水系|潮水/, fire:/火焰|火属性|火球|火浪|异火|灼烧|持续燃烧/,
    thunder:/雷电|雷属性|电弧|紫电|引雷|落雷/, soul:/灵魂攻击|魂力|灵魂冲击/};
  const effects = {slow:/减速|迟缓|行动变慢/, burn:/灼烧|持续燃烧/, interrupt:/打断[^。！？；]*蓄力/, haste:/加速|提升速度|速度提升/};
  const shapes = {palm:'fan',fist:'ring',blade:'crescent',heavy:'quake',step:'trail',pulse:'wave',soul:'ripple',fusion:'orb'};
  const rhythms = ['steady','rising','swift'];
  const keys = (value,allowed) => value && typeof value==='object' && !Array.isArray(value) && Object.keys(value).every(key=>allowed.includes(key));
  const matches = (rules,proof) => Object.keys(rules).filter(key=>rules[key].test(proof));
  const copy = value => JSON.parse(JSON.stringify(value));
  const label = {slow:'减速',burn:'灼烧',interrupt:'打断',haste:'自身加速'};
  function options(skill) {
    if(!skill?.name||!skill.messageId||!['黄','玄','地','天'].includes(skill.grade)||typeof skill.evidence!=='string'||
       !skill.evidence.includes(skill.name)||skill.evidence.length>500)throw Error('需核对习得原句和品阶');
    const proof = skill.evidence.split(skill.name).join('');
    if(!proof.includes(skill.grade+'阶')||new Set(proof.match(/[黄玄地天]阶/g)).size!==1||/[《「【][^》」】]+[》」】]|[。！？\n].+/.test(proof))throw Error('请核对招名与品阶是否唯一');
    if(/没有|未能|无法|不能|并未|尚未|不再|不会|不具|未曾|不曾|传闻|据说|或许|可能|假如|如果|不可|无效|免疫|抵御/.test(proof)) throw Error('原句含否定或不确定描述，请先核对');
    if(/护盾|吸血|反伤|反制|破防|眩晕|定身|引爆|[四五六七八九十4-9](?:重|段|击|掌|拳|连|道)/.test(proof))throw Error('原句含尚未支持的效果或段数，保留原招');
    const found=matches(effects,proof);
    const actions=matches(motions,proof);
    const attributes=matches(elements,proof);
    if(!found.length&&!/攻击|伤害|击打|击碎|劈开|轰击|命中|斩击/.test(proof)) throw Error('缺少已支持的战斗效果');
    if(found.length>2||(found.includes('haste')&&found.length>1)) throw Error('这组复合效果暂不支持，保留原招');
    const count=found.includes('haste')?1:/[三3](?:重|段|击|掌|拳|连|道)/.test(proof)?3:/[两二2](?:重|段|击|掌|拳|连|道)/.test(proof)?2:1;
    if(found.includes('haste')&&/敌[方人]|对手|造成伤害|攻击/.test(proof))throw Error('暂只支持单独施展的自身加速');
    const motion=actions[0]||(found.includes('haste')?'step':'pulse');
    const paths=[shapes[motion],'wave','ring'];
    if(/龙形|化龙|游龙/.test(proof))paths.unshift('dragon');
    if(/火球/.test(proof))paths.unshift('orb');
    if(/雷柱|落雷/.test(proof))paths.unshift('bolt');
    const repeatSlow=count===3&&/前[两二2](?:重|段|击)(?:均|都|使敌人)?减速/.test(proof);
    return {motions:[...new Set([motion,...actions,'pulse'])],elements:[...attributes,'neutral'],shapes:[...new Set(paths)],effects:found,count,repeatSlow};
  }
  function sketch(skill) {
    const allowed=options(skill);
    const beats=Array.from({length:allowed.count},(_,index)=>({
      weight:index===allowed.count-1&&index>0?2:1,
      effects:allowed.effects.filter(effect=>effect==='interrupt'?index===allowed.count-1:
        index===0||(effect==='slow'&&index===1&&allowed.repeatSlow))
    }));
    return {schema:1,name:skill.name,motion:allowed.motions[0],element:allowed.elements[0],shape:allowed.shapes[0],
      rhythm:allowed.count>1?'rising':'steady',beats};
  }
  function compile(skill,form) {
    const allowed=options(skill);
    if(!keys(form,['schema','name','motion','element','shape','rhythm','beats'])||form.schema!==1||form.name!==skill.name||
       !allowed.motions.includes(form.motion)||!allowed.elements.includes(form.element)||!allowed.shapes.includes(form.shape)||
       !rhythms.includes(form.rhythm)||!Array.isArray(form.beats)||form.beats.length!==allowed.count) throw Error('技能谱格式、动作或段数与依据不符');
    const used=new Set();
    for(const [index,beat] of form.beats.entries()) {
      if(!keys(beat,['weight','effects'])||![1,2,3,4].includes(beat.weight)||!Array.isArray(beat.effects)||beat.effects.length>2||
        beat.effects.some(effect=>!allowed.effects.includes(effect))||new Set(beat.effects).size!==beat.effects.length) throw Error('技能谱包含未经证实的效果或权重');
      for(const effect of beat.effects){
        if(effect==='interrupt'&&index!==allowed.count-1)throw Error('打断只能在末段判定');
        if(used.has(effect)&&!(effect==='slow'&&allowed.repeatSlow&&index===1))throw Error('同一效果不能重复触发');
        used.add(effect);
      }
    }
    if(used.size!==allowed.effects.length||allowed.repeatSlow&&!form.beats.slice(0,2).every(beat=>beat.effects.includes('slow')))throw Error('技能谱缺少已证实的效果');
    const grade=['黄','玄','地','天'].indexOf(skill.grade);
    const power=used.has('haste')?0:1.1+grade*.25-(used.size===2?.25:0);
    return {...skill,form:copy(form),effect:used.has('haste')?'haste':allowed.effects[0]||'none',
      power,cost:35+grade*20+used.size*20,cooldown:1+used.size,chance:used.has('burn')?.7:1};
  }
  function describe(skill) {
    const parts=skill.form?.beats.map(beat=>beat.effects.map(effect=>label[effect]).join('、')||'直伤');
    return [skill.cost+' 斗气','冷却 '+skill.cooldown+' 次',skill.power?'倍率 '+skill.power.toFixed(2):'自身增益',
      parts?parts.join(' → '):label[skill.effect]||'直伤'].join(' · ');
  }
  function records(player){
    const library=player?.skillLibrary;
    return player?.lifeId&&library?.version===1&&library.owner===player.lifeId&&Array.isArray(library.entries)&&library.entries.length<=60?library.entries:[];
  }
  function record(player,skill){
    const matches=records(player).filter(entry=>entry?.id===skill.id&&entry.name===skill.name);
    return matches.length===1?matches[0]:undefined;
  }
  function sameSource(entry,skill,chatId){
    return !!entry&&(!chatId||entry.chatId===chatId)&&entry.evidence===skill.evidence&&entry.messageId===skill.messageId&&entry.grade===skill.grade;
  }
  function equipped(player,skill,chatId){
    const entry=record(player,skill);
    if(!entry?.active||!sameSource(entry,skill,chatId))return skill;
    try{return compile(skill,entry.active);}catch{return skill;}
  }
  function validate(player,skills){
    const library=player.skillLibrary;
    if(library==null)return;
    if(!player.lifeId||library.owner!==player.lifeId||!Number.isSafeInteger(library.version)||library.version<1||
       !Array.isArray(library.entries)||library.entries.length>60)throw Error('斗技阁归属或版本异常');
    if(library.version!==1)return;
    if(!keys(library,['version','owner','entries']))throw Error('斗技阁字段无效');
    const ids=new Set();
    for(const entry of library.entries){
      const skill=skills.find(item=>item.id===entry?.id&&item.name===entry.name);
      if(!skill||ids.has(entry.id)||!sameSource(entry,skill)||typeof entry.chatId!=='string'||!entry.chatId||entry.chatId.length>100||
         !keys(entry,['id','name','evidence','grade','messageId','chatId','revision','draft','active','prior','locked'])||
         !Number.isSafeInteger(entry.revision)||entry.revision<0||('locked' in entry&&typeof entry.locked!=='boolean'))throw Error('斗技阁来源或记录无效');
      ids.add(entry.id);
      for(const key of ['draft','active','prior'])if(entry[key]!=null)compile(skill,entry[key]);
    }
  }
  function edit(player,skill,action,form,chatId){
    if(!player.lifeId||!chatId)throw Error('无法确认当前人生或会话');
    if(player.skillLibrary&&(player.skillLibrary.version!==1||player.skillLibrary.owner!==player.lifeId))throw Error('技能库归属或版本异常，未覆盖');
    const existing=record(player,skill);
    const aligned=sameSource(existing,skill,chatId);
    if(!aligned&&(existing||action!=='draft'))throw Error('习得依据或会话已变更，请核对原招');
    const entry=aligned?{...existing}:{id:skill.id,name:skill.name,evidence:skill.evidence,grade:skill.grade,
      messageId:skill.messageId,chatId,revision:0};
    if(entry.locked&&action!=='lock')throw Error('请先解锁技能');
    if(action==='draft'){
      entry.draft=compile(skill,form).form;
    }else if(action==='activate'){
      const next=compile(skill,entry.draft);
      entry.prior=entry.active||null;
      entry.active=next.form;
      entry.revision++;
      delete entry.draft;
    }else if(action==='rollback'&&Object.hasOwn(entry,'prior')){
      if(entry.prior)compile(skill,entry.prior);
      entry.active=entry.prior;
      delete entry.prior;
      entry.revision++;
    }else if(action==='lock')entry.locked=!entry.locked;
    else if(action==='discard')delete entry.draft;
    else throw Error('无可用的技能版本');
    const entries=records(player).filter(item=>item!==existing);
    if(entries.length>=60)throw Error('斗技阁已满');
    return {...player,skillLibrary:{version:1,owner:player.lifeId,entries:[...entries,entry]}};
  }
  function candidates(skills,chat,story){
    const sources=new Map();
    for(const message of chat?.messages||[])if(message.role==='assistant')sources.set(message.id,sources.has(message.id)?null:message);
    return skills.map(skill=>{
      const message=sources.get(skill.messageId);
      try{
        if(!message||!story(message.content).includes(skill.evidence))throw Error('请回到习得本招的会话核对原句');
        if(skills.filter(item=>item.id===skill.id).length!==1)throw Error('同名或重复技能，需核对来源');
        return {skill,form:sketch(skill)};
      }catch(error){return {skill,reason:error.message};}
    });
  }
  const instructions='只制作明确学会且原句含品阶和战斗效果的斗技。技能谱格式为 [{"schema":1,"name":"原招名","motion":"palm","element":"water","shape":"fan","rhythm":"rising","beats":[{"weight":1,"effects":["slow"]}]}]。motion 按明示招式选 '+Object.keys(shapes).join('/')+'，未知用 pulse；element 仅 water/fire/thunder/soul/neutral；shape 仅选对应动作默认轨迹 '+JSON.stringify(shapes)+' 或 wave/ring，明示龙形/火球/落雷可用 dragon/orb/bolt。rhythm 选 steady/rising/swift。按原句生成 1 至 3 段，未明示多段只生成 1 段。weight 为 1 至 4 的整数。effects 仅允许原句在招名外明确的 slow、burn、interrupt（仅末段）、haste（独立单段自身加速），没有则 []。不新增属性、代码、倍率、资格或永久效果。';
  const protocol='仅在本次 battle_updates.skills 新学斗技时，最多选其中一招，在所有正文及其他元数据之后附加一个 <skill_blueprints>技能谱数组</skill_blueprints>，不放入代码块；正文优先，空间不足省略。'+instructions;
  function extract(raw){
    const blocks=[];
    const cleaned=String(raw||'').replace(/<skill_blueprints\b[^>]*>([\s\S]*?)(<\/skill_blueprints>|(?=<battle_updates>)|$)/gi,(_all,body,end)=>{
      blocks.push(end&&body.length<=6000?body:null);return '';
    }).replace(/<([a-z_]+)$/i,(tag,name)=>'skill_blueprints'.startsWith(name.toLowerCase())?'':tag);
    return {cleaned,body:blocks.length===1?blocks[0]:null,present:cleaned!==raw};
  }
  function accept(player,chatId,skills,body,limit,requireAll=false){
    if(typeof body!=='string'||body.length>6000)throw Error('技能谱缺失或过长');
    let forms;
    try{forms=JSON.parse(body.trim().replace(/^```(?:json)?\s*|\s*```$/gi,''));}catch{throw Error('技能谱格式不正确');}
    if(!Array.isArray(forms)||!forms.length||forms.length>limit||requireAll&&forms.length!==skills.length||new Set(forms.map(form=>form?.name)).size!==forms.length)throw Error('技能谱数量无效');
    let next=player;
    for(const form of forms){
      const skill=skills.find(item=>item.name===form?.name);
      if(!skill)throw Error('技能谱与本次任务不符');
      next=edit(next,skill,'draft',form,chatId);
    }
    return next;
  }
  return {compile,options,sketch,describe,candidates,edit,equipped,record,sameSource,validate,rhythms,protocol,instructions,extract,accept};
})();
if(typeof module==='object'&&module.exports)module.exports=SkillLibrary;
