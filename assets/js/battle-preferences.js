var BattlePreferences=(function(){
 'use strict';
 const effects={none:'直接伤害',interrupt:'打断蓄力',haste:'加速',burn:'灼烧',slow:'减速'};
 function ledger(panel,api,draft,sync){
  const {known,rows,chat}=api.ledger();
  const ready=rows.filter(x=>x.ready),pending=rows.filter(x=>!x.ready);
  const summary=document.createElement('summary');
  summary.textContent='斗技核对 · 已收录 '+known.length+' / 可补录 '+ready.length+' / 待核对 '+pending.length;
  panel.replaceChildren(summary);
  for(const [label,items] of [['已收录',known],['可补录',ready],['待核对',pending]]){
   if(!items.length)continue;
   const h=document.createElement('h4');h.textContent=label;panel.append(h);
   for(const row of items){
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
   add.onclick=async()=>{if(await api.auditSkills()){ledger(panel,api,draft,sync);sync();}};
   panel.append(add);
  }
  if(!known.length&&!rows.length){
   const empty=document.createElement('p');
   empty.textContent='暂无习得记录。正文明确学会斗技后，可在这里核对原句、品阶和效果。';panel.append(empty);
  }
 }
 function render(body,api){
  let saved=api.settings;
  const draft={...saved};
  const toggle=(id,key,title,hint)=>'<label><span><b>'+title+'</b><small>'+hint+'</small></span>'+
   '<input type="checkbox" role="switch" id="'+id+'" data-key="'+key+'"></label>';
  const options=(name,key,values)=>'<div class="bp-options" role="group" aria-label="'+name+'">'+
   values.map(([value,text])=>'<button data-key="'+key+'" data-value="'+value+'">'+text+'</button>').join('')+'</div>';
  body.innerHTML='<section class="battle-settings">'+
   '<header><h2>演武场</h2><p>同一残局，换招再试。<br>不消耗资源，不调用模型。</p><button id="battle-practice">入场试招　→</button></header>'+
   toggle('battle-enabled','enabled','本地战斗','正文遇敌后，由你决定是否进入一对一战斗。')+
   '<div id="bp-pending" hidden>当前战斗与战报处理完成前，无法关闭。<button></button></div>'+
   '<div class="bp-columns"><section><h3>出招演出</h3>'+
   options('出招演出','mode',[['static','静态'],['simple','简洁'],['full','完整']])+
   '<div class="bp-speed"><b>播放速度</b>'+options('播放速度','playback',[[.5,'0.5×'],[1,'1×'],[2,'2×']])+'</div>'+
   toggle('battle-animation','style','Q 版跑道','关闭后使用交锋剪影')+
   '<small id="bp-reduced" hidden>系统已要求减少动态效果，当前使用静态展示。</small></section>'+
   '<section><h3>战局与正文</h3>'+toggle('battle-intent','showIntent','显示敌方意图','预告对手的下一次行动')+
   toggle('battle-auto-report','autoReport','自动发送战报','实战结束后调用模型续写正文')+
   '<small>气血与斗气会继承到下一场，需在正文中明确恢复。</small></section></div>'+
   '<details></details><footer><small role="status"></small><button id="battle-save">保存偏好</button></footer></section>';
  const root=body.querySelector('.battle-settings'),find=q=>root.querySelector(q);
  const status=find('footer small'),save=find('#battle-save');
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
   status.textContent=save.disabled?'偏好已同步':'改动未保存，可先试招';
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
    const next=BattleCore.settings(draft);
    api.save(next);saved=next;sync();status.textContent='战斗偏好已保存';
   }catch(e){status.textContent=e.message;}
  };
  find('#battle-practice').onclick=()=>api.rehearse(draft);
  const audit=find('details');
  ledger(audit,api,draft,sync);sync();
 }
 return {render};
})();
