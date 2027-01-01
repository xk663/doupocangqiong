/* The notebook augments this life's real contacts; canon references never grant relationships. */
var PersonnelUI=(function(){
 'use strict';
 const esc=v=>TavernCore.escapeHtml(String(v??''));let filter='all',group='all',query='',saving=false,editing=null;
 const categories=['未分类','同行','交易','师友','牵挂','待了解'];
 function notebook(p){const v=p.personnelNotebook;return v?.version===1&&Array.isArray(v.entries)?v.entries:[];}
 function contacts(p){
  const rows=[],seen=new Set();
  for(const r of p.relationships||[]){
   if(String(r?.id).startsWith('rel-user-')){
    if(!r.name||rows.some(x=>x.key===r.id))continue;
    const description=[r.role,r.status,r.attitude,r.location,r.history,r.unfinished&&'未了之事 · '+r.unfinished].filter(Boolean).join(' · ');
    rows.push({...r,key:r.id,description});continue;
   }
   if(!r?.name||seen.has(r.name))continue;seen.add(r.name);const pending=r.status==='线索待确认';
   rows.push(pending?{...r,key:r.name,relation:r.status,source:r.source||'开局线索',
     description:[r.role,r.attitude,r.location,'好感未知'].filter(Boolean).join(' · ')}
     :{...r,key:r.name,source:'正文关系',description:r.desc||r.description||''});}
  const exploration=p.exploration;
  if(typeof DoupoWorldData!=='undefined')for(const npc of DoupoWorldData.npcs||[]){if(!(exploration?.trust?.[npc.id]>0)||seen.has(npc.name))continue;seen.add(npc.name);rows.push({key:npc.name,name:npc.name,source:'地图相识',relation:npc.role,description:npc.topic||'',trust:exploration.trust[npc.id]});}
  for(const note of notebook(p)){if(!note?.name||note.contactId||seen.has(note.name))continue;seen.add(note.name);rows.push({key:note.name,name:note.name,source:'手动手札',description:'由你记下的人物，关系以故事进展为准。'});}
  return rows.map(r=>{const n=notebook(p).find(n=>(n.contactId||n.name)===r.key);return {...r,note:String(n?.note||''),tag:categories.includes(n?.tag)?n.tag:'未分类',star:!!n?.star};});
 }
 function busy(){return saving||typeof db==='undefined'||!db||tavernState.isLoading||tavernState.isSending||tavernState.isEditingMemory||(typeof WorldMapBridge!=='undefined'&&WorldMapBridge.isBusy())||(typeof SaveManager!=='undefined'&&SaveManager.isBusy())||(typeof ResidenceUI!=='undefined'&&ResidenceUI.isBusy())||(typeof BeautyRoster!=='undefined'&&BeautyRoster.isBusy())||(typeof BattleBridge!=='undefined'&&BattleBridge.isBusy());}
 function render(){
  const host=document.getElementById('game-view-personnel');if(!host)return;const p=GameState.player,all=contacts(p);
  const canon=typeof DoupoPanels!=='undefined'?DoupoPanels.people:[];
  host.innerHTML='<div class="people-book"><header class="people-cover"><div><span class="people-cover-label">交 游 手 札 · 此 生 相 逢</span><h1>山河之间，故人可寻</h1><p>记得相遇，也留下你自己的理解。将同行、交易与牵挂慢慢整理成这一次人生的交游簿。</p></div><div class="people-cover-count"><strong>'+all.length+'</strong><span>此生记下的人</span></div></header><div class="people-toolbar"><input type="search" aria-label="搜索交游手札" placeholder="寻名字、经历或手札…" value="'+esc(query)+'"><select aria-label="按分组查看"><option value="all">所有分组</option>'+categories.map(t=>'<option value="'+t+'" '+(group===t?'selected':'')+'>'+t+'</option>').join('')+'</select><div class="people-tabs"><button data-person-filter="all" aria-pressed="'+(filter==='all')+'">全部相识</button><button data-person-filter="star" aria-pressed="'+(filter==='star')+'">我的牵挂</button><button data-person-action="new">＋ 记下一人</button></div></div><div class="people-layout"><aside class="people-self"><span>执笔之人</span><h2>'+esc(p.name||'修炼者')+'</h2><p>'+esc(p.realm||'境界未记')+'<br>灵魂 · '+esc(p.soulRealm||'尚未记录')+'</p><p>'+esc((p.skills||[]).map(s=>s.name).join('、')||'修行之路，尚待落笔')+'</p><div class="people-tip"><strong>让交游有自己的模样</strong><p>为人物留手札、分组或标记牵挂。地图中打听过消息的人，也会出现在这里。</p><p>分组与手札是你的记忆，人物态度仍由故事与实际互动决定。</p></div><button data-person-action="map">去山河中寻人 ↗</button></aside><section><div class="people-grid"></div><div class="people-empty" hidden></div></section></div><details class="people-canon"><summary>翻阅原著人物索引 · 含全书线索</summary><p>以下是原著参考，只有在本次人生中实际相识才会计入交游。</p><div class="journal-grid">'+canon.map(c=>'<article class="journal-card"><h3>'+esc(c[0])+'</h3><p>'+esc(c[1])+'</p><p>'+esc(c[3])+'</p></article>').join('')+'</div></details></div>';
  host.querySelector('input[type=search]').addEventListener('input',e=>{query=e.target.value;list();});
  host.querySelector('select').addEventListener('change',e=>{group=e.target.value;list();});
  host.onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.personFilter){filter=b.dataset.personFilter;host.querySelectorAll('[data-person-filter]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.personFilter===filter)));list();return;}const action=b.dataset.personAction;if(action==='new')editor(null);if(action==='edit')editor(b.dataset.name);if(action==='star')star(b.dataset.name);if(action==='chat')draft(b.dataset.name);if(action==='map')switchGameView('worldmap',document.getElementById('sidebar-worldmap'));};list();
 }
 function list(){
  const host=document.getElementById('game-view-personnel'),all=contacts(GameState.player),q=query.trim().toLowerCase(),rows=all.filter(r=>(filter!=='star'||r.star)&&(group==='all'||r.tag===group)&&(!q||[r.name,r.note,r.description,r.tag,r.relation].join(' ').toLowerCase().includes(q))).sort((a,b)=>Number(b.star)-Number(a.star));
  const ties=typeof FlameLinks!=='undefined'?FlameLinks.ties(GameState.player):()=>'';
  host.querySelector('.people-grid').innerHTML=rows.map(r=>{const art=typeof BeautyArt!=='undefined'?BeautyArt.file(r.name):null;return '<article class="people-card"><div class="people-card-visual">'+(art?'<img src="'+esc(art)+'" alt="'+esc(r.name)+'形象参考" loading="lazy" decoding="async">':'<span class="people-monogram">'+esc(Array.from(r.name)[0])+'</span>')+'</div><div class="people-card-body"><span class="people-card-source">'+esc(r.source)+' · '+esc(r.relation||r.type||'相识')+'</span><h3>'+esc(r.name)+'</h3><span class="people-card-tag">'+esc(r.tag)+'</span><p>'+esc(r.status==='线索待确认'||String(r.id).startsWith('rel-user-')?[r.description,r.note].filter(Boolean).join(' · '):r.note||r.description||'此间故事，待你慢慢记下。')+'</p>'+(r.trust!=null?'<p>地图信任 · '+esc(r.trust)+'</p>':r.affinity!=null?'<p>关系记录 · '+esc(r.affinity)+'</p>':'')+ties(r.key)+'<div class="people-card-actions"><button data-person-action="edit" data-name="'+esc(r.key)+'">翻阅手札</button><button data-person-action="star" data-name="'+esc(r.key)+'" aria-pressed="'+r.star+'">'+(r.star?'★ 已牵挂':'☆ 牵挂')+'</button><button data-person-action="chat" data-name="'+esc(r.key)+'">'+(r.status==='线索待确认'?'核实线索':'拟一段相逢')+'</button></div></div></article>';}).join('');
  const empty=host.querySelector('.people-empty');empty.hidden=rows.length>0;empty.innerHTML='<h2>'+(all.length?'此页暂无线索':'第一位故人，或许就在转角')+'</h2><p>'+(all.length?'换个名字或分组，再翻翻这本交游簿。':'去坊市与行商打听消息，或把故事中刚相识的人亲手记下。')+'</p><button data-person-action="new">记下一次相遇</button>';
 }
 function editor(name){
  const r=contacts(GameState.player).find(r=>r.key===name||r.name===name);editing=r?.key||null;
  showModal('<div class="people-editor"><span>交游手札 · '+esc(r?.source||'由你亲手记下')+'</span><h2>'+esc(r?.name||'记下一位相逢之人')+'</h2><label>姓名<input id="person-name" maxlength="60" value="'+esc(r?.name||'')+'" '+(r?'readonly':'')+'></label>'+(r?'<p>'+esc(r.description||'这段相识尚待补全')+'</p><dl><dt>境界</dt><dd>'+esc(r.realm||'尚未记录')+'</dd><dt>关系记录</dt><dd>'+esc(r.affinity??r.trust??'尚未记录')+'</dd></dl>':'')+'<label>我的分组<select id="person-tag">'+categories.map(t=>'<option '+(t===r?.tag?'selected':'')+'>'+t+'</option>').join('')+'</select></label><label>相逢手札<textarea id="person-note" maxlength="2000" placeholder="记下相遇经过、未尽之言，或下一次想问的话。">'+esc(r?.note||'')+'</textarea></label><p>手札随当前人生保存；不会改写对方的境界、好感或故事事实。</p><div id="person-save-status" class="people-editor-status" role="status"></div><div class="people-editor-actions"><button class="primary" onclick="PersonnelUI.save()">保存手札</button><button onclick="closeAllModals()">合上</button></div></div>');
 }
 async function commit(name,patch){
  if(busy()){showToast('请先结束推演、行走或保存，再整理手札','info');return false;}saving=true;
  try{
   if(GameState.player.personnelNotebook&&(GameState.player.personnelNotebook.version!==1||!Array.isArray(GameState.player.personnelNotebook.entries)))throw Error('当前手札格式暂不支持，已保留原数据');
   const old=GameState.player,stamp=JSON.stringify(old),chat=tavernState.activeChatId,phase=GameState.phase,next=TavernCore.clone(old),entries=notebook(next).map(n=>({...n}));
   const contact=contacts(old).find(r=>r.key===name);
   const i=entries.findIndex(n=>(n.contactId||n.name)===name);
   const entry={...(i>=0?entries[i]:{}),name:contact?.name||name,...(contact&&contact.key!==contact.name?{contactId:contact.key}:{}),...patch};if(i>=0)entries[i]=entry;else{if(entries.length>=200)throw Error('手札最多记录 200 人');entries.push(entry);}next.personnelNotebook={...next.personnelNotebook,version:1,entries};
   const check=()=>{if(GameState.player!==old||JSON.stringify(old)!==stamp||tavernState.activeChatId!==chat||GameState.phase!==phase||tavernState.isSending||tavernState.isEditingMemory)throw Error('当前人生已变化，本次手札未保存');};
   const {mirrored:local}=await GameTransactions.commit({player:next,check});render();showToast(local?'手札已保存':'手札已存入数据库，本地备份未写入',local?'success':'info');return true;
  }catch(e){const status=document.getElementById('person-save-status');if(status)status.textContent='未保存：'+e.message;showToast('未保存：'+e.message,'error');return false;}finally{saving=false;}
 }
 async function save(){const name=(editing||document.getElementById('person-name')?.value||'').trim(),note=String(document.getElementById('person-note')?.value||'').slice(0,2000),tag=document.getElementById('person-tag')?.value;if(!name||name.length>60){document.getElementById('person-save-status').textContent='请填写 1 至 60 字的姓名';return;}if(!categories.includes(tag))return;if(await commit(name,{note,tag}))closeAllModals();}
 async function star(name){const r=contacts(GameState.player).find(r=>r.key===name||r.name===name);if(r)await commit(r.key,{star:!r.star});}
 function draft(name){if(busy())return showToast('请先结束当前行动','info');const r=contacts(GameState.player).find(r=>r.key===name||r.name===name),input=document.getElementById('tavern-input');if(!r||!input)return;if(input.value.trim())return showToast('聊天中已有草稿，请先整理后再拟定相逢','info');if(String(r.id).startsWith('rel-user-')&&typeof CreationRules!=='undefined'){
   const location=GameState.player.exploration?.locationId||GameState.player.startLocation;
   input.value='我想'+CreationRules.contactAction(r,location)+'。先核对实际情况，尚未确认的线索不能视作相识。'+(r.note?'手札记录：'+r.note:'');
  }else if(r.status==='线索待确认'){
   const local=(GameState.player.exploration?.locationId||GameState.player.startLocation)===r.locationId;
   input.value=(local?'我想试着联系':'我想先打听远在'+r.location+'的')+r.name+'，核对'+r.source+'留下的线索，暂不认定彼此相识。';
  }else input.value='我想在符合当前地点、时间与双方意愿的前提下，与'+r.name+'再聊一聊。'+(r.note?'我记得：'+r.note:'')+'若对方不在附近，先了解其行踪，不直接跨越路程。';switchGameView('tavern',document.getElementById('sidebar-tavern'));input.focus();showToast('相逢已拟入草稿，发送后再推演','info');}
 function focus(key,name){
  filter='all';group='all';query=name;render();
  const target=[...document.querySelectorAll('.people-card [data-person-action="edit"]')].find(b=>b.dataset.name===key)?.closest('.people-card');
  if(target){target.querySelectorAll('.use-note').forEach(e=>e.open=true);target.scrollIntoView({block:'center'});}
 }
 return {render,focus,editor,save,star,draft,contacts,isBusy:()=>saving};
})();
