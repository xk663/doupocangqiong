var BattlePreferences=(function(){
 'use strict';
 const effects={none:'直接伤害',interrupt:'打断蓄力',haste:'加速',burn:'灼烧',slow:'减速'};
 function modeChoices(){
  const modes=[['static','静态','直接看结果'],['simple','简洁','只看关键动作'],['full','完整','看完整交锋']];
  return '<div class="bp-options bp-modes" role="group" aria-label="出招演出">'+modes.map(([mode,title,hint])=>
   `<button data-key="mode" data-value="${mode}" title="${hint}">
     <span aria-hidden="true"><svg viewBox="0 0 100 40" fill="none">
      <path class="bp-wake" d="M15 14 Q54 32 67 13L61 19L65 18Q49 31 15 14 M34 27L61 24L52 27Z" fill="#62e2ed"/>
      <path class="bp-crest" d="M54 6Q86 17 55 34 Q78 17 54 6 M33 15L66 17L44 20L57 18Z" fill="#e4ffff"/>
      <path class="bp-sparks" d="M70 15l5 -10m-2 12 16 -7m-16 10 19 1m-21 2 12 7m-16 -5 4 9" stroke="#ffdf90" stroke-width="1.4"/>
     </svg></span>${title}<small>${hint}</small>
    </button>`).join('')+'</div>';
 }
 function ledger(panel,api,draft,sync,refresh){
  const {known,rows,chat}=api.ledger();
  const ready=rows.filter(x=>x.ready),pending=rows.filter(x=>!x.ready);
  const summary=document.createElement('summary');
  const count=document.createElement('b'),info=document.createElement('span'),todo=document.createElement('strong');
  count.textContent='斗技核对'+(known.length?' · 已收录 '+known.length:'');
  info.className='bp-known';
  todo.textContent=[ready.length&&ready.length+' 招可补录',pending.length&&pending.length+' 招待核对'].filter(Boolean).join(' · ');
  if(todo.textContent)todo.textContent+=' · 查看原文';
  summary.append(count,info,todo);
  panel.replaceChildren(summary);
  for(const [label,items] of [['已收录',known],['可补录',ready],['待核对',pending]]){
   if(!items.length)continue;
   const h=document.createElement('h4');h.textContent=label;panel.append(h);
   const ordered=items===known?items.slice().sort((a,b)=>Number(b.id===draft.preferredSkill)-Number(a.id===draft.preferredSkill)):items;
   for(const row of ordered){
    const line=document.createElement('article'),title=document.createElement('b'),quote=document.createElement('p');
    const effect=row.effect==='none'&&row.reason?.includes('战斗效果')?'':effects[row.effect];
    title.textContent=[row.name,row.grade?row.grade+'阶':'品阶未知',effect,row.reason].filter(Boolean).join(' · ');
    quote.textContent=row.evidence?'“'+row.evidence+'”':'只有名称，暂不赋予战斗效果。';
    line.append(title,quote);
    if(items===known){
     const pin=document.createElement('button');
     pin.dataset.pin=row.id;pin.textContent='设为常用';
     pin.onclick=()=>{draft.preferredSkill=draft.preferredSkill===row.id?'':row.id;sync();};
     line.append(pin);
    }
    const index=chat?.messages?.findIndex(m=>m.id===row.messageId);
    if(row.messageId&&index>=0){
     const jump=document.createElement('button');
     jump.textContent='回到第 '+(index+1)+' 楼';
     jump.onclick=()=>{
      if(typeof closeSettings==='function')closeSettings();
      if(typeof SummaryUI!=='undefined')SummaryUI.source(row.messageId);
      else document.getElementById('tavern-messages')?.scrollIntoView();
     };
     line.append(jump);
    }
    panel.append(line);
   }
  }
  if(ready.length){
   const add=document.createElement('button');add.textContent='核对并补录 '+ready.length+' 项';
   add.disabled=!!api.pending;
   add.onclick=async()=>{if(await api.auditSkills())refresh();};
   panel.append(add);
  }
  if(!known.length&&!rows.length){
   const empty=document.createElement('p');
   empty.textContent='暂无习得记录。正文明确学会斗技后，可在这里核对原句、品阶和效果。';panel.append(empty);
  }
  return ()=>{
   const pinned=known.find(row=>row.id===draft.preferredSkill);
   info.textContent=pinned?'常用 · '+pinned.name:known.length?'选择常用招式':'可先在演武场试招';
   info.title=info.textContent;
  };
 }
 function render(body,api){
  let saved=api.settings;
  const draft={...saved};
  const sample=BattlePractice().state;
  const toggle=(id,key,title,hint)=>'<label><span><b>'+title+'</b><small>'+hint+'</small></span>'+
   '<input type="checkbox" role="switch" id="'+id+'" data-key="'+key+'"></label>';
  const options=(name,key,values)=>'<div class="bp-options" role="group" aria-label="'+name+'">'+
   values.map(([value,text])=>'<button data-key="'+key+'" data-value="'+value+'">'+text+'</button>').join('')+'</div>';
  body.innerHTML='<section class="battle-settings">'+
   '<header><div class="bp-kicker">演武场 · 第三回合</div><h2></h2>'+
   '<div class="bp-duel"><div><span></span><span></span></div></div>'+
   '<button id="battle-practice">试一回合<svg viewBox="0 0 25 12" width="25" height="12" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.5" d="M0 6H23L17 1M23 6L17 11"/></svg></button>'+
   '<small>不扣正式资源 · 不调用模型</small></header>'+
   toggle('battle-enabled','enabled','剧情遇敌时，允许我亲自出招','开启后仍可留在正文。关闭也能在演武场试招。')+
   '<div id="bp-pending" hidden>当前战斗与战报处理完成前，无法关闭。<button></button></div>'+
   '<div class="bp-columns"><section><h3>画面与速度</h3>'+modeChoices()+
   '<div class="bp-speed"><b>播放速度</b>'+options('播放速度','playback',[[.5,'0.5×'],[1,'1×'],[2,'2×']])+'</div>'+
   toggle('battle-animation','style','Q 版跑道','在行动条上显示奔跑的小人。')+
   '<small id="bp-reduced" hidden>系统已要求减少动态效果，当前使用静态展示。</small></section>'+
   '<section><h3>战术提示与战报</h3>'+toggle('battle-intent','showIntent','显示敌方意图','预告对手的下一招，估算反击伤害。')+
   toggle('battle-auto-report','autoReport','自动发送战报','实战结束后会调用模型续写正文。')+
   '<small class="bp-vitals">实战的剩余气血与斗气会带入下一场，需要在正文中明确恢复。</small></section></div>'+
   '<details class="bp-ledger"></details><details class="bp-forge"><summary><b>斗技阁 · 技能制作</b><span class="bp-known"></span></summary>'+
   '<p>修行概要 → 技能，可核对原句、试招和启用。自动制作仅在本地战斗开启时生效，不自动替换旧招。</p>'+
   '<label>新招制作<select id="bp-skill-mode"><option value="off">关闭自动制作</option><option value="inline">伴随正文 · 共 1 次</option><option value="reuse">复用本轮接口 · 共 2 次</option><option value="custom">独立接口 · 共 2 次</option></select></label>'+
   '<label id="bp-skill-binding">制作接口<select id="bp-skill-api"><option value="">请选择已启用的连接</option></select></label>'+
   '<small id="bp-skill-help"></small><button type="button" id="bp-skill-example">试放 · 回澜三叠掌</button></details>'+
   '<footer><small role="status"></small><button id="battle-save">保存偏好</button></footer></section>';
  const root=body.querySelector('.battle-settings'),find=q=>root.querySelector(q);
  const status=find('footer small'),save=find('#battle-save');
  const mode=find('#bp-skill-mode'),binding=find('#bp-skill-api');
  for(const api of GameState.settings.apis||[]){
   if(api.enabled!==false)binding.add(new Option((api.name||api.id)+' · '+(api.model||'默认模型'),api.id));
  }
  mode.value=draft.skillMode;binding.value=draft.skillApiId;
  mode.onchange=()=>{draft.skillMode=mode.value;sync();};
  binding.onchange=()=>{draft.skillApiId=binding.value;sync();};
  find('#bp-skill-example').onclick=()=>api.rehearse(draft,BattlePractice.example());
  for(const [index,actor] of [sample.player,sample.enemy].entries()){
   const value=document.createElement('b');value.textContent=actor.hp;
   root.querySelectorAll('.bp-duel span')[index].append(actor.name+' · 气血 ',value);
  }
  if(api.pending){
   const block=find('#bp-pending');block.hidden=false;
   find('#battle-enabled').disabled=saved.enabled;
   const resume=block.querySelector('button');
   resume.textContent=api.pending==='active'?'继续对战':'处理战报';
   resume.onclick=()=>{if(typeof closeSettings==='function')closeSettings();api.open();};
  }
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  find('#bp-reduced').hidden=!reduced;
  function sync(){
   find('.bp-forge .bp-known').textContent=mode.selectedOptions[0].textContent;
   find('#bp-skill-binding').hidden=mode.value!=='custom';
   find('#bp-skill-help').textContent=mode.value==='off'?'本地制作和演武不调用模型。':mode.value==='inline'?'每轮最多附带一招，增加正文长度。格式错误不补发。':'有新招才额外发一次，最多三招，输出上限 1800 tokens。发送习得原句、相关描述、已知片段、功法与已收服异火名称及角色境界、属性。失败不自动重试。';
   find('h2').textContent=draft.showIntent&&sample.charging?'这一刀，挡还是断？':'试试你的第一招';
   updateSummary();
   root.querySelectorAll('button[data-key]').forEach(el=>{
    const {key,value}=el.dataset;
    el.setAttribute('aria-pressed',String(draft[key])===value?'true':'false');
    el.disabled=key==='playback'&&(draft.mode==='static'||reduced);
   });
   root.querySelectorAll('input').forEach(el=>{
    const key=el.dataset.key;el.checked=key==='style'?draft.style==='race':draft[key];
   });
   root.querySelectorAll('[data-pin]').forEach(el=>{
    const active=el.dataset.pin===draft.preferredSkill;
    el.setAttribute('aria-pressed',String(active));
    el.textContent=active?'已设常用':'设为常用';
   });
   save.disabled=JSON.stringify(saved)===JSON.stringify(BattleCore.settings(draft));
   status.textContent=save.disabled?'已保存':'有未保存更改';
  }
  root.querySelectorAll('button[data-key],input').forEach(el=>{
   el.onclick=()=>{
    const {key,value}=el.dataset;
    if(key==='style')draft.style=el.checked?'race':'duel';
    else if(key==='playback')draft.playback=Number(value);
    else draft[key]=value??el.checked;
    sync();
   };
  });
  save.onclick=()=>{
   try{
    if(mode.value==='custom'&&!binding.value)throw Error('请选择有效的制作接口');
    const next=BattleCore.settings(draft);
    api.save(next);saved=next;sync();
   }catch(e){status.textContent=e.message;}
  };
  find('#battle-practice').onclick=()=>api.rehearse(draft);
  const audit=find('details');
  let updateSummary;
  function refresh(){
   updateSummary=ledger(audit,api,draft,sync,refresh);
   sync();
  }
  refresh();
 }
 return {render};
})();
