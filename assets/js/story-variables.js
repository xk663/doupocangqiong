var StoryVariables = (function() {
  'use strict';
  function render(body) {
    const active = getActiveChat();
    if (!active) { body.textContent='当前没有会话'; return; }
    const owner=GameState.player;
    const previous=body.querySelector('[data-variables]');
    const panel=document.createElement('div');
    panel.dataset.variables='';
    const search=document.createElement('input');
    search.type='search';search.className='form-input';search.placeholder='搜索变量名或值';
    search.setAttribute('aria-label',search.placeholder);
    search.value=previous?.querySelector('input[type=search]')?.value||'';
    panel.append(search);
    body.replaceChildren(panel);
    const sections=[];
    const history=Array.isArray(active.variableHistory)?active.variableHistory:[];
    if(history.length) {
      const details=document.createElement('details');
      details.className='variable-history';
      details.open=!!previous?.querySelector('.variable-history[open]');
      const title=document.createElement('summary');
      title.textContent='本会话变更记录';
      const list=document.createElement('ol');
      details.append(title,list);
      panel.append(details);
      sections.push(query=>{
        list.replaceChildren();
        for(const entry of history.slice().reverse()) {
          if(!entry || typeof entry.name!=='string')continue;
          const label=entry.name+(entry.scope==='shared'?' · 共享':'');
          const date=new Date(entry.time);
          const when=Number.isFinite(date.getTime())?date.toLocaleString():'';
          const status=entry.reason==='protected'?'受游戏规则保护，未更改':entry.blocked?'已锁定，未更改':entry.from+' → '+entry.to;
          if(![label,entry.source,status].join(' ').toLowerCase().includes(query))continue;
          const item=document.createElement('li'),meta=document.createElement('small');
          meta.textContent=[when,entry.source].filter(Boolean).join(' · ');
          item.append(meta,document.createTextNode(label+'  '+status));
          list.append(item);
        }
        details.hidden=!list.childElementCount;
      });
    }
    function section(title,values,locks,shared) {
      if(!Array.isArray(locks))locks=[];
      const host=document.createElement('section');
      host.className='summary-section';
      host.style.marginTop='12px';
      const heading=document.createElement('h4');
      heading.textContent=title;
      const rows=document.createElement('div');
      host.append(heading,rows);panel.append(host);
      function button(parent,label,action) {
        const item=document.createElement('button');
        item.type='button';item.className='summary-action-btn';item.textContent=label;
        item.onclick=action;parent.append(item);
      }
      async function change(name,action) {
        if (owner!==GameState.player || active!==getActiveChat()) {renderSummaryTab('variables');return;}
        let value;
        if(action==='new'){
          name=prompt('变量名')?.trim();
          if(!name)return;
        }
        const entry=StoryMacros.locate(values,name,locks);
        if(entry.error)return showToast(entry.error,'info');
        if(action!=='lock' && entry.locked)return showToast('该变量已锁定','info');
        if(action==='new' && (entry.exists || Object.hasOwn(values,name)))return showToast('变量已存在','info');
        // A legacy flat key may coexist with its repaired object path. The selected row owns the edit.
        if(action!=='new'){
          entry.path=[name];
          entry.value=values[name];
        }
        if(action==='edit' || action==='new'){
          const original=typeof entry.value==='string'?entry.value:JSON.stringify(entry.value)??'';
          const input=prompt('设置「'+name+'」的值',original);
          if(input===null || (action==='edit' && input===original))return;
          try{value=StoryMacros.editValue(input,entry.value);}
          catch(error){return showToast(error.message,'error');}
        }else if(action==='delete' && !confirm('删除变量「'+name+'」？'))return;
        const done=await MemoryUI.update((chat,player)=>{
          const target=shared?player:chat;
          const lockKey=shared?'storyGlobalLocks':'variableLocks';
          const table=shared?(player.storyGlobals??={}):(chat.variables??={});
          let source='手动';
          if(action==='lock'){
            const locked=new Set(locks);
            if(locked.has(name)){locked.delete(name);source='手动解锁';}
            else{locked.add(name);source='手动锁定';}
            target[lockKey]=[...locked];
            value=entry.value;
          }else{
            StoryMacros.assign(table,entry,value);
            if(action!=='delete')StoryMacros.validate(table);
          }
          StoryMacros.record(chat,[StoryMacros.change(shared?'shared':'local',entry,value,source)]);
          return shared?{chat,player}:{chat};
        },{refreshMemory:false});
        if (done && panel.isConnected) renderSummaryTab('variables');
      }
      if (shared!==undefined) button(host,'新增变量',()=>change('','new'));
      sections.push(query=>{
        rows.replaceChildren();
        for(const [name,value] of Object.entries(values)) {
          const text=typeof value==='object'?JSON.stringify(value):String(value??'');
          if (!(name+' '+text).toLowerCase().includes(query)) continue;
          const row=document.createElement('div');
          row.className='summary-kv';
          const label=document.createElement('span'),content=document.createElement('span');
          label.className='key';
          label.textContent=shared!==undefined && StoryMacros.rankField(name) ? name+'（自定义）' : name;
          content.className='val';content.textContent=text;
          row.append(label,content);
          if (shared!==undefined && StoryMacros.validName(name)) {
            const actions=document.createElement('div');
            actions.className='variable-actions';
            const locked=locks.includes(name);
            if(!locked)button(actions,'编辑',()=>change(name,'edit'));
            button(actions,locked?'解锁':'锁定',()=>change(name,'lock'));
            if(!locked)button(actions,'删除',()=>change(name,'delete'));
            row.append(actions);
          }
          rows.append(row);
        }
        if(!rows.childElementCount)rows.textContent=query?'无匹配项':'暂无变量';
      });
    }
    section('会话变量',active.variables||{},active.variableLocks||[],false);
    section('共享变量',owner.storyGlobals||{},owner.storyGlobalLocks||[],true);
    const facts=StoryMacros.facts(owner,WorldState.location,typeof Economy==='undefined'?{}:Economy);
    section('游戏状态 · 只读',Object.fromEntries(Object.entries(facts).filter(([,value])=>value!=null&&value!=='')));
    search.oninput=()=>sections.forEach(refresh=>refresh(search.value.trim().toLowerCase()));
    search.oninput();
  }
  return {render};
})();
