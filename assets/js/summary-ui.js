var SummaryUI=(function(){
 'use strict';let saving=false,host=null,view=null;const esc=v=>TavernCore.escapeHtml(String(v??'')),arg=v=>TavernCore.handlerArg(String(v??''));
 function clock(){return typeof SceneDialogue!=='undefined'?SceneDialogue.clock():GameState.player.beautyChronicle?.clock?.label||'正文时间尚未明确';}
 function chat(){return typeof getActiveChat==='function'?getActiveChat():null;}
 function evidence(id){return id?'<button class="sum-link" onclick="SummaryUI.source('+arg(id)+')">查看原文 ↗</button>':'';}
 const section=(title,body,extra='')=>'<section class="sum-card"><header><h2>'+title+'</h2>'+extra+'</header>'+body+'</section>';
 function creationRecord(p){
  if(!p.initialRealm||typeof CreationRules==='undefined'||!CreationRules.customEntries)return '';
  const origin=CreationRules.draftSummary(p);
  const kit=CreationRules.kitFor(p);
  const info=[p.initialRealm,origin.family,origin.fate,CreationRules.opportunityFor(p)?.name,kit.name].filter(Boolean);
  const lead=CreationRules.fateLead(p),next={'未查':'已查','已查':'已结','已结':'未查'}[p.fateProgress];
  const trace=lead&&next?'<p>命格线索 · '+esc(p.fateProgress)+' · '+esc(lead)+'</p>'+
    '<button class="sum-link" onclick="SummaryUI.draft(\'fate\')">拟定调查 ↗</button> '+
    '<button class="sum-link" onclick="SummaryUI.commit({type:\'fate\'})">标为'+next+'</button>':'';
  const task=p.starterKit?'<p>行囊 · '+esc(kit.action)+'</p><button class="sum-link" onclick="SummaryUI.draft(\'kit\')">拟定行动 ↗</button>':'';
  return '<details class="sum-reference" id="creation-record"><summary>初始经历</summary>'+
    '<p>'+esc(info.join(' · '))+'</p>'+trace+task+CreationRules.customEntries(p).map(row=>'<p>'+esc(CreationRules.customText(row))+'</p>').join('')+'</details>';
 }
 function render(body){host=body||document.getElementById('summary-body');if(!host)return;const p=GameState.player;view=SummaryCore.model({player:p,world:WorldState,time:clock(),economy:Economy,chat:chat()||{},quests:typeof QuestSystem==='undefined'?{}:QuestSystem});const v=view,c=v.current;
  const when = time => String(time||'').replace(/^开局纪年（游戏） · /,'').replace(/^正文(?:日期|时间)尚?未明确$/,'');
  const profile = [typeof CreationRules!=='undefined' && CreationRules.ageText(p.age)!==null ?
    [CreationRules.genderText(p),p.age+'岁'].filter(Boolean).join(' · '):'', c.place].filter(Boolean);
  const inventory=(p.inventory||[]).filter(i=>i.name).slice(0,6).map(i=>i.name+' × '+(i.qty??1));
  const updates=v.changes.length?section('近期变化','<ul class="sum-changes">'+v.changes.map(e=>
    '<li><strong>'+esc(e.text)+'</strong>'+evidence(e.source)+'</li>').join('')+'</ul>'):'';
  const links=v.relationships.length?section('人物',v.relationships.map(r=>
    '<article class="sum-person"><h3>'+esc(r.name)+'</h3><p>'+esc(r.text)+'</p>'+evidence(r.source)+'</article>').join(''),
    '<button class="sum-link" onclick="SummaryUI.people()">人物记录 ↗</button>'):'';
  const clues=v.clues.length?section('异火线索',v.clues.map(e=>
    '<article class="sum-clue"><small>'+esc(typeof FlameCore!=='undefined'?FlameCore.sources[e.quality]||'待核实':e.quality)+'</small><p>'+esc(e.evidence)+'</p>'+evidence(e.source)+'</article>').join(''),
    '<button class="sum-link" onclick="SummaryUI.go(\'flames\')">异火榜 ↗</button>'):'';
  const timeline=v.events.length?section('经历','<ol class="sum-timeline">'+v.events.slice(0,25).map(e=>
    '<li><small>'+esc(when(e.time))+'</small><p>'+esc(e.text)+'</p>'+evidence(e.source)+'</li>').join('')+'</ol>'):'';
  const task=v.suggestions.findIndex(s=>s.kind==='rule-task');
  const taskLink=task<0?'<button class="sum-link" onclick="SummaryUI.go(\'quests\')">查看任务 ↗</button>':
    '<button class="sum-link" onclick="SummaryUI.draft('+task+')">前往任务页办理 ↗</button>';
  const actions=v.suggestions.map((s,i)=>s.kind==='rule-task'||(s.kind==='rest'&&!p.condition)?'':
    '<button onclick="SummaryUI.draft('+i+')">'+esc(s.text)+' · 拟为草稿 ↗</button>').join('');
  const draft=(actions?'<div class="sum-suggestions">'+actions+'</div>':'')+
    '<label class="sum-field">下一步行动<textarea id="sum-free-intent" maxlength="800" rows="2"></textarea></label>'+
    '<button class="sum-button" onclick="SummaryUI.draft(\'free\')">写入草稿 ↗</button>';
  host.innerHTML='<div class="summary-dashboard"><header class="sum-masthead"><div><h1>'+esc(c.name)+'</h1><p>'+profile.map(esc).join('<br>')+
    '</p></div><div><strong>'+esc(c.realm)+'</strong>'+(p.condition?'<small>'+esc(p.condition)+'</small>':'')+'</div></header>'+
    '<div class="sum-columns"><main>'+updates+section('目标',goals(),taskLink)+
    section('行动',draft)+'</main><aside>'+section('修炼',facts(),'<button class="sum-link" onclick="SummaryUI.tab(\'skills\')">功法与斗技 ↗</button>')+
    section('行囊','<div class="sum-gold"><strong>'+esc(c.gold)+'</strong><span>金币</span></div>'+
      (inventory.length?'<p>'+esc(inventory.join(' · '))+'</p>':''),'<button class="sum-link" onclick="SummaryUI.tab(\'inventory\')">储物袋 ↗</button>')+
    links+clues+'</aside></div>'+creationRecord(p)+(typeof FlameLinks!=='undefined'?FlameLinks.practice(p)+FlameLinks.summary(v.flames,evidence):'')+timeline+'</div>';
 }
 function goals(){
  const goals=view.goals.map(q=>'<article class="sum-goal"><h3>'+esc(q.name)+'</h3>'+
    (q.objective||q.desc?'<p>'+esc(q.objective||q.desc)+'</p>':'')+(q.progress?'<small>'+esc(q.progress)+'</small>':'')+'</article>').join('');
  const entry=g=>'<div class="sum-custom-goal"><span>'+esc(g.text)+'</span><button class="sum-link" onclick="SummaryUI.toggle('+arg(g.id)+')">'+(g.done?'重新开启':'完成')+'</button></div>';
  const done=view.customGoals.filter(g=>g.done).map(entry).join('');
  return goals+view.customGoals.filter(g=>!g.done).map(entry).join('')+
    '<label class="sum-field">新目标<input id="sum-goal-text" maxlength="300"></label><button class="sum-button" onclick="SummaryUI.addGoal()">添加目标</button>'+
    (done?'<details class="sum-reference"><summary>已完成</summary>'+done+'</details>':'');
 }
 function facts(){const p=GameState.player,s=SummaryCore.ledger(p.summaryLedger);return '<dl class="sum-facts">'+Object.entries(SummaryCore.fields).filter(([k])=>p[k]&&k!=='condition').map(([k,title])=>'<div><dt>'+title+'</dt><dd>'+esc(p[k]||'尚未明确')+'</dd></div>').join('')+'</dl><details class="sum-reference"><summary>修改角色资料</summary><label class="sum-field">项目<select id="sum-correct-field" onchange="SummaryUI.field(this.value)">'+Object.entries(SummaryCore.fields).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')+'</select></label><label class="sum-field">正确内容<input id="sum-correct-value" maxlength="180" value="'+esc(p.realm||'')+'" placeholder="留空表示未明确"></label><label class="sum-field">修改原因<textarea id="sum-correct-reason" maxlength="300" rows="2"></textarea></label><button class="sum-button" onclick="SummaryUI.correct()">保存</button>'+s.audit.slice(-5).reverse().map(a=>'<p class="sum-audit"><small>'+esc(a.time)+' · 修订</small><br>'+esc(SummaryCore.fields[a.field]||a.field)+'：'+esc(a.before||'未知')+' → '+esc(a.after||'未知')+'<br>'+esc(a.reason)+'</p>').join('')+'</details>';}
 function field(key){if(Object.hasOwn(SummaryCore.fields,key))document.getElementById('sum-correct-value').value=GameState.player[key]||'';}
 function busy(){return saving||!db||tavernState.isLoading||((tavernState.isSending||tavernState.isEditingMemory)||(typeof BattleBridge!=='undefined'&&BattleBridge.isBusy()))||(typeof WorldMapBridge!=='undefined'&&WorldMapBridge.isBusy())||(typeof SaveManager!=='undefined'&&SaveManager.isBusy())||(typeof ResidenceUI!=='undefined'&&ResidenceUI.isBusy())||(typeof BeautyRoster!=='undefined'&&BeautyRoster.isBusy());}
 async function commit(action){if(busy()){showToast('请先结束推演、移动或保存','info');return false;}saving=true;try{const old=GameState.player,stamp=JSON.stringify(old),cid=tavernState.activeChatId,phase=GameState.phase,place=JSON.stringify(WorldState),next=SummaryCore.edit(old,action,clock(),crypto.randomUUID());const check=()=>{if(GameState.player!==old||JSON.stringify(old)!==stamp||tavernState.activeChatId!==cid||GameState.phase!==phase||JSON.stringify(WorldState)!==place||((tavernState.isSending||tavernState.isEditingMemory)||(typeof BattleBridge!=='undefined'&&BattleBridge.isBusy())))throw Error('当前人生已变化，本次编辑未保存');};const {mirrored:local}=await GameTransactions.commit({player:next,check});render();showToast(local?'概要记录已保存':'已保存数据库，本地备份失败',local?'success':'info');return true;}catch(e){showToast('未保存：'+e.message,'error');return false;}finally{saving=false;}}
 function addGoal(){return commit({type:'goal',text:document.getElementById('sum-goal-text').value});}
 function toggle(id){return commit({type:'toggle',id});}
 function correct(){return commit({type:'correct',field:document.getElementById('sum-correct-field').value,value:document.getElementById('sum-correct-value').value,reason:document.getElementById('sum-correct-reason').value});}
 function tab(key){switchSummaryTab(key);}
 function go(view){switchGameView(view,document.querySelector('[data-view="'+view+'"]'));}
 function people(){go('personnel');}
 function source(id){const row=chat()?.messages?.find(m=>m.id===id);if(!row){showToast('原文不在当前会话中，记录仍保留','info');return;}go('tavern');renderTavernMessages(id);const anchor=Array.from(document.querySelectorAll('[data-summary-message]')).find(e=>e.dataset.summaryMessage===id);if(anchor)anchor.scrollIntoView({block:'start'});else showToast('已打开当前会话，请查看对应正文','info');}
 function draft(index){const s=view?.suggestions[index];if(s?.kind==='rule-task'){go('quests');return;}if(busy()){showToast('请先结束推演或移动','info');return;}const input=document.getElementById('tavern-input');if(!input)return;if(input.value.trim()){showToast('聊天中已有草稿，请先整理','info');return;}let text;if(index==='fate')text=CreationRules.fateLead(GameState.player);else if(index==='kit')text=CreationRules.kitFor(GameState.player).action;else if(index==='free'){text=document.getElementById('sum-free-intent').value.trim();if(!text){showToast('请先填写自己的打算','info');return;}}else if(s)text=s.text;else return;input.value=text;go('tavern');document.getElementById('tavern-input')?.focus();showToast('已写入草稿','info');}
 function flameHistory(){
  if(typeof FlameLinks==='undefined')return '';
  return FlameLinks.summary(SummaryCore.flameSummary(GameState.player,chat()||{}),evidence);
 }
 return {render,flameHistory,field,commit,addGoal,toggle,correct,tab,go,people,source,draft,isBusy:()=>saving};
})();
