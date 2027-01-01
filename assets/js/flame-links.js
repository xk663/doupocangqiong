/* UI links resolve the active life again after lazy navigation. No resource writes here. */
var FlameLinks = (function(){
  'use strict';
  const esc=value=>TavernCore.escapeHtml(String(value??''));
  const byId=id=>document.getElementById(id);
  const chat=()=>typeof getActiveChat==='function'?getActiveChat():null;
  const inspect=(p=GameState.player)=>FlameUse.inspect(p,{chat:chat()});
  const warn=message=>showToast(message,'info');
  const who=()=>GameState.player.lifeId||'';
  const badge=(f,label=f.name)=>'<button type="button" class="use-link" onclick="FlameLinks.open('+f.rank+')">'+esc(label)+' ↗</button>';
  const reason=f=>f.reason || (f.granted&&!f.available?'借火条件失效': f.form+' · '+f.origin);
  const box=(title,body)=>'<section class="use-card"><h3>'+title+'</h3>'+body+'</section>';
  const line=(f,info)=>'<div class="use-line">'+badge(f)+'<span>'+esc(info)+'</span></div>';
  const method=m=>m.learned?'已习得 · '+(m.grade||'品阶待核实'):m.inherited?'已有传承，习得待核实':m.manual?'仅持有典籍':'无习得记录';
  async function go(view) {
    const p=GameState.player;
    return await switchGameView(view,byId('sidebar-'+view))!==false && GameState.player===p;
  }
  function refresh(){
    const view=document.querySelector?.('.game-subview.active')?.id;
    if(view==='game-view-summary')buildPlayerSummary();
    else if(view==='game-view-personnel')buildPersonnel();
    else if(view==='game-view-studio' && typeof ResidenceUI!=='undefined'){
      const intent=byId('res-intent')?.value;
      const selected=!!byId('res-fire');
      ResidenceUI.render();
      if(selected&&!byId('res-fire'))ResidenceUI.showAlchemy();
      if(intent && byId('res-intent'))byId('res-intent').value=intent;
    }else if(view==='game-view-worldmap' && typeof WorldMapUI!=='undefined')buildWorldMap();
  }
  async function open(rank) {
    if(!FlameUse.enabled())return warn('异火模块已关闭');
    DoupoPanels.rankTab='flames';
    if(await go('flames') && FlameUse.enabled())FlameUI.locate(rank);
  }
  async function studio(){
    if(await go('studio') && typeof ResidenceUI!=='undefined')ResidenceUI.showAlchemy();
  }
  function inventory(p){
    const m=inspect(p);
    if(!m.active||!m.items.length)return '';
    return box('行囊里的异火线索',m.items.map(i=>line(m.fires[i.rank],i.name+' ×'+i.qty+' · '+i.type+' · '+i.reason)).join(''));
  }
  function skills(p){
    const m=inspect(p);
    if(!m.active)return '';
    const related=m.entries.filter(f=>f.available||f.owned||f.gift||f.ever||f.loan);
    if(!related.length && !m.method.learned)return '';
    const moves=BattleCore.fighter(p,chat()).skills;
    return box('控火与法门','<p>焚诀 · '+esc(method(m.method))+'</p>'+related.map(f=>{
      const gift=(p.skills||[]).find(s=>s?.name===f.name&&s.type==='火');
      const source=gift?(gift.source||(/异火榜第/.test(gift.desc)?'礼包技能':'火系技能 · 来源待核实'))+' · ':'';
      const names=moves.filter(sk=>sk.fireKeys?.some(key=>key.split('-').includes(f.key))).map(sk=>sk.name);
      return line(f,source+reason(f)+(names.length?' · 已登记 '+names.join('、'):' · 无适配的实战斗技'));
    }).join(''));
  }
  function bind(rank,use,target){
    const editor=byId('tavern-input'), f=FlameUse.requireUse(inspect(),rank,use);
    if(!editor)return;
    const p=GameState.player;
    const preparation=use==='alchemy'?ResidenceCore.alchemy({player:p,home:ResidenceCore.current(p.residence,WorldState),
      fire:rank,recipe:target,chat:chat()}).advice:'';
    editor.flameDraft={life:who(),rank,use,target,name:f.name,proof:f.proof.id,place:ResidenceCore.key(WorldState),preparation};
  }
  function validateDraft(editor,content) {
    const b=editor?.flameDraft;
    if(!b || !content || editor.value.trim()!==content || !content.includes(b.name))return;
    if(b.use!=='fusion' && !content.includes('【异火修行') && !content.includes('【驻地行动'))return;
    const m=inspect();
    if (b.use==='fusion') {
      const unchanged=b.members.every(member=>{
        const fire=FlameUse.requireUse(m,member.rank,'fusion');
        return fire.proof?.id===member.proof && (b.target==='attempt' || !fire.granted);
      });
      if(!unchanged || b.life!==who() || ResidenceCore.key(WorldState)!==b.place ||
          (b.target!=='attempt' && !m.method.learned && !m.method.inherited)) {
        throw Error('火种、功法或所在地已变化，请重新核对融合条件');
      }
      return;
    }
    const f=FlameUse.requireUse(m,b.rank,b.use);
    if(b.life!==who() || f.proof?.id!==b.proof || ResidenceCore.key(WorldState)!==b.place)
      throw Error('火种或所在地已变化，请重新拟定行动');
    if(b.use==='training'){
      if(CultivationCore.isRules(GameState.player))throw Error('已切换到规则修炼，请在面板重新选择');
      FlameUse.train(m,b.rank,b.target);
    }else if(b.use==='alchemy'){
      const p=GameState.player;
      const a=ResidenceCore.alchemy({player:p,home:ResidenceCore.current(p.residence,WorldState),fire:b.rank,recipe:b.target,chat:chat()});
      if(b.preparation!==a.advice)throw Error('备药条件已变化，请先复核丹方、材料和火源');
    }
  }
  function draft(text){
    if(tavernState.isSending||tavernState.isLoading||BattleBridge.isBusy())return warn('请等待当前行动结束');
    if(byId('tavern-input')?.value)return warn('聊天已有草稿，请先整理');
    switchGameView('tavern',byId('sidebar-tavern'));
    const editor=byId('tavern-input');
    if(!editor||editor.value)return warn('请先整理聊天草稿');
    editor.value=text;
    delete editor.flameDraft;
    editor.focus();
    showToast('已拟入聊天草稿，尚未发送','info');
    return true;
  }
  const goals={control:'练习收放与撤火，留意魂力消耗',body:'尝试以微火淬体，防止经脉灼伤',aid:'引火辅助运气，防止内灼和反噬'};
  function practice(p,view){
    const m=inspect(p);
    if(!m.active||!m.entries.length&&!m.method.learned&&!m.method.inherited)return '';
    const options=[];
    for(const f of m.entries) for(const goal of Object.keys(goals)){
      try{
        const label=FlameUse.train(m,f.rank,goal);
        options.push('<option value="'+f.rank+'-'+goal+'">'+esc(label)+'</option>');
      }catch{ /* Restrictions are listed below the available choices. */ }
    }
    const rules=view.mode==='rules';
    return box('异火修行','<p>焚诀 · '+esc(method(m.method))+'　身体 · '+esc(p.condition||'待核实')+'</p>'+
      (options.length?'<label>用火方式<select id="use-training" data-life="'+esc(p.lifeId||'')+'" onchange="FlameLinks.goal(this)">'+
        '<option value="">依常法修炼</option>'+options.join('')+'</select></label><p id="use-goal" aria-live="polite"></p>'+
        (rules?'<small>按上方费用和进展结算一次，满段后手动突破。</small>':
          '<button type="button" class="use-link" id="use-draft" disabled onclick="FlameLinks.trainingDraft()">拟定异火修行 ↗</button>'):'')+
      (m.burden?'<p>当前负担过重，先调养复查。</p>':'')+
      '<details><summary>核对火种与限制 · '+m.entries.length+'</summary><small>淬体须稳定掌控本体。辅助修炼另需焚诀或可控的陨落心炎。</small>'+
      m.entries.map(f=>line(f,reason(f))).join('')+'</details>');
  }
  function selection(host){
    const el=host?.querySelector?.('#use-training');
    if(!el?.value)return null;
    const [rank,goal]=el.value.split('-');
    return {rank:Number(rank),goal,life:el.dataset.life};
  }
  function goal(el){
    const pick=selection(el.closest('.use-card'));
    byId('use-goal').textContent=pick?goals[pick.goal]+'。先核实身体承受力，失控立即停止。':'';
    if(byId('use-draft'))byId('use-draft').disabled=!pick;
  }
  function trainingDraft(){
    try{
      const s=selection(document);
      if(!s||s.life!==who()||CultivationCore.isRules(GameState.player))return warn('修炼记录已变化，请重新选择');
      const m=inspect(), action=FlameUse.train(m,s.rank,s.goal);
      const lines=['【异火修行 · '+action+'】',goals[s.goal]+'。','焚诀 · '+method(m.method)+'，身体 · '+(GameState.player.condition||'待核实')+'。',
        '先核对环境、魂力、经脉和代价，允许中断。不自动突破或进化。发生后按实际用火和结果记录修炼经过。'];
      if(draft(lines.join('\n')))bind(s.rank,'training',s.goal);
    }catch(e){warn(e.message);}
  }
  const status=e=>[e.time,FlameCore.sources[e.source],e.expired?'已过期':e.refuted?'已推翻':''].filter(Boolean).join(' · ');
  function location(p,node,known){
    const m=inspect(p),rows=FlameUse.atNode(m,node,known);
    if(!rows.length)return '';
    return box('当地火迹',rows.map(e=>'<article>'+badge(m.fires[e.rank])+'<small>'+esc(status(e))+'</small><p>'+esc(e.evidence)+'</p></article>').join(''));
  }
  const people=(p,m)=>FlameUse.contacts(p,m,typeof DoupoWorldData==='undefined'?[]:DoupoWorldData.npcs);
  function trail(rank){
    const p=GameState.player,m=inspect(p),f=m.fires[rank];
    if(!m.active||!f?.relevant)return '';
    const names=[...new Set(people(p,m).filter(r=>r.rank===rank).map(r=>r.name))];
    return '<div class="use-note"><strong>当前调用</strong>　'+esc(reason(f))+
      names.map(name=>'<button class="use-link" data-contact="'+esc(name)+'" onclick="FlameLinks.person(this.dataset.contact,'+rank+')">查看'+esc(name)+'的手札 ↗</button>').join('')+'</div>';
  }
  function ties(p) {
    const m=inspect(p),rows=people(p,m);
    return key=>rows.filter(r=>r.key===key).map(r=>'<details class="use-note"><summary>'+esc(m.fires[r.rank].name+' · '+r.role)+'</summary>'+
      '<small>'+esc(status(r.event))+'</small><p>'+esc(r.event.evidence)+'</p>'+badge(m.fires[r.rank])+
      ['询问','借火','求助'].map(label=>'<button class="use-link" data-contact="'+esc(key)+'" data-event="'+esc(r.event.id)+'" data-life="'+esc(p.lifeId||'')+'" onclick="FlameLinks.ask(this,'+r.rank+')">'+label+' ↗</button>').join('')+'</details>').join('');
  }
  async function person(name,rank){
    if(!await go('personnel'))return;
    const row=people(GameState.player,inspect()).find(r=>r.rank===rank&&r.name===name);
    if(row)PersonnelUI.focus(row.key,name);
  }
  function ask(button,rank){
    const data=button.dataset, m=inspect();
    const row=people(GameState.player,m).find(r=>r.key===data.contact&&r.rank===rank&&r.event.id===data.event);
    if(!row||data.life!==who())return warn('人物或线索已变化，请重新查证');
    const task=button.textContent.startsWith('借火')?'询问能否借火，先确认归属、用途、期限和代价':
      button.textContent.startsWith('求助')?'请教能否协助护法或引荐合适的人':'请教线索的出处与近况';
    draft('【异火交游 · '+m.fires[rank].name+'】\n依据「'+row.event.evidence+'」\n我想先核实能否联系'+row.name+'，'+task+'。不预设对方持有异火、愿意帮忙或已经到场，允许拒绝。');
  }
  function summary(data,source){
    if(!data?.active||!data.entries.length&&!data.history.length)return '';
    const current=data.entries.filter(f=>f.available),past=data.entries.filter(f=>f.ever&&!f.owned);
    return box('此生火迹 · '+data.history.length+' 则',
      '<p>当前可用　'+(current.map(f=>badge(f,f.name+' · '+f.origin)).join('')||'尚无')+'</p>'+
      '<p>曾经持有　'+(past.map(f=>badge(f)).join('')||'暂无已失去的火种')+'</p>'+
      data.entries.filter(f=>!f.available).map(f=>line(f,reason(f))).join('')+
      '<details><summary>查看经历与出处</summary>'+data.history.map(row=>'<article><small>'+esc(row.time)+' · '+esc(row.label)+'</small>'+
        '<p>'+esc(row.text)+'</p>'+row.members.map(rank=>badge(data.fires[rank])).join('')+(row.local?'<small>本地结算</small>':source(row.source))+'</article>').join('')+'</details>');
  }
  return {refresh,open,studio,inventory,skills,bind,validateDraft,practice,selection,goal,trainingDraft,location,trail,ties,person,ask,summary};
})();
