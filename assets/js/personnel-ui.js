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
    const description=[r.role,!['单方听闻','线索待确认'].includes(r.status)&&r.status,r.attitude,r.location,r.history,r.unfinished&&'未了之事 · '+r.unfinished].filter(Boolean).join(' · ');
    rows.push({...r,key:r.id,description});continue;
   }
   if(!r?.name||seen.has(r.name))continue;seen.add(r.name);const pending=['单方听闻','线索待确认'].includes(r.status);
   rows.push(pending?{...r,key:r.name,relation:r.status,source:r.source||'开局线索',
     description:[r.role,r.status==='线索待确认'&&r.attitude,r.location,r.desc||r.description,r.history,r.unfinished].filter(Boolean).join(' · ')}
     :{...r,key:r.name,source:'正文关系',description:r.desc||r.description||''});}
  const exploration=p.exploration;
  if(typeof DoupoWorldData!=='undefined')for(const npc of DoupoWorldData.npcs||[]){if(!(exploration?.trust?.[npc.id]>0)||seen.has(npc.name))continue;seen.add(npc.name);rows.push({key:npc.name,name:npc.name,source:'地图相识',relation:npc.role,description:npc.topic||'',trust:exploration.trust[npc.id]});}
  for(const note of notebook(p)){if(!note?.name||note.contactId||seen.has(note.name))continue;seen.add(note.name);rows.push({key:note.name,name:note.name,source:'手动手札',description:''});}
  return rows.map(r=>{const n=notebook(p).find(n=>(n.contactId||n.name)===r.key);return {...r,note:String(n?.note||''),tag:categories.includes(n?.tag)?n.tag:'未分类',star:!!n?.star};});
 }
 function busy(){return saving||typeof db==='undefined'||!db||tavernState.isLoading||tavernState.isSending||tavernState.isEditingMemory||(typeof WorldMapBridge!=='undefined'&&WorldMapBridge.isBusy())||(typeof SaveManager!=='undefined'&&SaveManager.isBusy())||(typeof ResidenceUI!=='undefined'&&ResidenceUI.isBusy())||(typeof BeautyRoster!=='undefined'&&BeautyRoster.isBusy())||(typeof BattleBridge!=='undefined'&&BattleBridge.isBusy());}
 function render(){
  const host=document.getElementById('game-view-personnel');if(!host)return;const p=GameState.player,all=contacts(p);
  host.innerHTML=`<div class="people-book"><header class="people-cover"><div><h1>人物</h1></div>
   <div class="people-cover-count"><strong>${all.length}</strong><span>人</span></div></header>
   <div class="people-toolbar"><input type="search" aria-label="搜索人物" placeholder="姓名、经历或笔记" value="${esc(query)}">
   <select aria-label="按分组查看"><option value="all">所有分组</option>${categories.map(t=>'<option value="'+t+'" '+(group===t?'selected':'')+'>'+t+'</option>').join('')}</select>
   <div class="people-tabs"><button data-person-filter="all" aria-pressed="${filter==='all'}">全部</button>
   <button data-person-filter="star" aria-pressed="${filter==='star'}">已关注</button>
   <button data-person-action="new">＋ 添加人物</button><button data-person-action="map">查看地图 ↗</button></div></div>
   <section><div class="people-grid"></div><div class="people-empty" hidden></div></section></div>`;
  host.querySelector('input[type=search]').addEventListener('input',e=>{query=e.target.value;list();});
  host.querySelector('select').addEventListener('change',e=>{group=e.target.value;list();});
  host.onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.personFilter){filter=b.dataset.personFilter;host.querySelectorAll('[data-person-filter]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.personFilter===filter)));list();return;}const action=b.dataset.personAction;if(action==='new')editor(null);if(action==='edit')editor(b.dataset.name);if(action==='star')star(b.dataset.name);if(action==='chat')draft(b.dataset.name);if(action==='map')switchGameView('worldmap',document.getElementById('sidebar-worldmap'));};list();
 }
 function list(){
  const host=document.getElementById('game-view-personnel'),all=contacts(GameState.player),q=query.trim().toLowerCase(),rows=all.filter(r=>(filter!=='star'||r.star)&&(group==='all'||r.tag===group)&&(!q||[r.name,r.note,r.description,r.tag,r.relation].join(' ').toLowerCase().includes(q))).sort((a,b)=>Number(b.star)-Number(a.star));
  const ties=typeof FlameLinks!=='undefined'?FlameLinks.ties(GameState.player):()=>'';
  host.querySelector('.people-grid').innerHTML=rows.map(r=>{
    const lead=['单方听闻','线索待确认'].includes(r.status);
    const art=!lead&&typeof BeautyArt!=='undefined'?BeautyArt.file(r.name):null;
    const tags=[lead?r.status:r.relation||(!String(r.id).startsWith('rel-user-')&&r.role)||r.type,r.tag!=='未分类'&&r.tag].filter(Boolean);
    const note=[r.description,r.note].filter(Boolean).map(text=>'<p>'+esc(text)+'</p>').join('');
    return `<article class="people-card"><div class="people-card-visual">${art?'<img src="'+esc(art)+'" alt="'+esc(r.name)+'" loading="lazy" decoding="async">':'<span class="people-monogram">'+esc(Array.from(r.name)[0])+'</span>'}</div>
      <div class="people-card-body"><h3>${esc(r.name)}</h3>${tags.length?'<span class="people-card-tag">'+esc(tags.join(' · '))+'</span>':''}${note}
      ${!lead&&r.trust!=null?'<p>信任 '+esc(r.trust)+'</p>':!lead&&r.affinity!=null?'<p>好感 '+esc(r.affinity)+'</p>':''}${ties(r.key)}
      <div class="people-card-actions"><button data-person-action="edit" data-name="${esc(r.key)}">编辑笔记</button>
      <button data-person-action="star" data-name="${esc(r.key)}" aria-pressed="${r.star}">${r.star?'★ 已关注':'☆ 关注'}</button>
      <button data-person-action="chat" data-name="${esc(r.key)}">${lead?'打听消息':'拟定行动'} ↗</button></div></div></article>`;
  }).join('');
  const empty=host.querySelector('.people-empty');
  empty.hidden=rows.length>0;
  empty.textContent=all.length?'没有匹配的人物':'暂无人物记录';
 }
 function editor(name){
  const r=contacts(GameState.player).find(r=>r.key===name||r.name===name);editing=r?.key||null;
  const stats=r&&!['线索待确认','单方听闻'].includes(r.status)?[['境界',r.realm],['信任',r.trust],['好感',r.affinity]].filter(([,value])=>value!=null):[];
  showModal(`<div class="people-editor"><h2>${r?'编辑笔记':'添加人物'}</h2>
    <label>姓名<input id="person-name" maxlength="60" value="${esc(r?.name||'')}" ${r?'readonly':''}></label>
    ${r?.description?'<p>'+esc(r.description)+'</p>':''}
    ${stats.length?'<dl>'+stats.map(([name,value])=>'<dt>'+name+'</dt><dd>'+esc(value)+'</dd>').join('')+'</dl>':''}
    <label>分组<select id="person-tag">${categories.map(t=>'<option '+(t===r?.tag?'selected':'')+'>'+t+'</option>').join('')}</select></label>
    <label>笔记<textarea id="person-note" maxlength="2000">${esc(r?.note||'')}</textarea></label>
    <div id="person-save-status" class="people-editor-status" role="status"></div>
    <div class="people-editor-actions"><button class="primary" onclick="PersonnelUI.save()">保存</button><button onclick="closeAllModals()">取消</button></div></div>`);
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
 function draft(name){if(busy())return showToast('请先结束当前行动','info');const r=contacts(GameState.player).find(r=>r.key===name||r.name===name),input=document.getElementById('tavern-input');if(!r||!input)return;if(input.value.trim())return showToast('聊天中已有草稿，请先整理','info');if(['线索待确认','单方听闻'].includes(r.status)||r.source==='手动手札'){
    input.value='我想打听一下'+r.name+'的消息。';
  }else if(String(r.id).startsWith('rel-user-')&&typeof CreationRules!=='undefined'){
    input.value='我想'+CreationRules.contactAction(r,GameState.player.exploration?.locationId||GameState.player.startLocation)+'。';
  }else input.value='我想找'+r.name+'聊聊，若不在附近，就先打听去向。';
  switchGameView('tavern',document.getElementById('sidebar-tavern'));input.focus();}
 function focus(key,name){
  filter='all';group='all';query=name;render();
  const target=[...document.querySelectorAll('.people-card [data-person-action="edit"]')].find(b=>b.dataset.name===key)?.closest('.people-card');
  if(target){target.querySelectorAll('.use-note').forEach(e=>e.open=true);target.scrollIntoView({block:'center'});}
 }
 return {render,focus,editor,save,star,draft,contacts,isBusy:()=>saving};
})();
