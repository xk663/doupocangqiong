var RegexUI=(()=>{
  'use strict';
  const esc=TavernCore.escapeHtml, wiring=TavernWiring;
  const sources={1:'用户输入',2:'AI 回复',3:'斜杠命令（保留）',5:'世界书',6:'推理（保留）'};
  const scopes={global:'全局脚本',card:'角色卡脚本',preset:'预设脚本'};
  let body, busy=false;

  function context() {
    const chat=getActiveChat();
    return {card:chat?.characterCard||tavernState.characterCard,
      preset:wiring.presetFor(chat,tavernState.presets,tavernState.tavernSettings)};
  }
  function list(scope,ctx) {
    const rows=scope==='global'?regexScripts:scope==='card'?ctx.card?.extensions?.regex_scripts:
      ctx.preset.st_fields?.extensions?.regex_scripts??ctx.preset.extensions?.regex_scripts;
    return Array.isArray(rows)?rows:[];
  }
  async function write(scope,ctx,rows) {
    if(rows.length>256)throw Error('每个作用域最多保存 256 条规则');
    if(scope==='global'){
      const previous=regexScripts;
      regexScripts=rows;
      if(!saveToLocalStorage()){regexScripts=previous;throw Error('浏览器未能保存规则');}
      return;
    }
    if(!db)throw Error('数据库尚未就绪');
    if(scope==='preset'){
      const p=ctx.preset, fields=p.st_fields||{};
      const next={...p,st_fields:{...fields,extensions:{...p.extensions,...fields.extensions,regex_scripts:rows}}};
      await db.presets.put(next);
      tavernState.presets=tavernState.presets.map(item=>item.id===next.id?next:item);
      return;
    }
    const owner=LorebookCore.cardIdentity(ctx.card);
    const matches=card=>card&&LorebookCore.cardIdentity(card)===owner;
    const update=card=>({...card,extensions:{...card.extensions,regex_scripts:rows}});
    const selected=matches(tavernState.characterCard)?update(tavernState.characterCard):null;
    const chats=tavernState.chats.filter(c=>matches(c.characterCard)).map(c=>({...c,characterCard:update(c.characterCard)}));
    await db.transaction('rw',[db.characterCard,db.chats],async()=>{
      if(selected)await db.characterCard.put(selected);
      if(chats.length)await db.chats.bulkPut(chats);
    });
    if(selected)tavernState.characterCard=selected;
    const updates=new Map(chats.map(c=>[c.id,c]));
    tavernState.chats=tavernState.chats.map(c=>updates.get(c.id)||c);
  }
  async function change(scope,ctx,rows) {
    if(busy)return false;
    if(tavernState.isSending||tavernState.isLoading||tavernState.isEditingLore||
      (typeof SaveManager!=='undefined'&&SaveManager.isBusy())){
      showToast('当前操作结束后再修改正则','info');return false;
    }
    busy=tavernState.isEditingLore=true;
    try {
      await write(scope,ctx,rows);
      if(body?.isConnected&&body.querySelector('.regex-library'))render(body);
      if(document.getElementById('tavern-messages'))renderTavernMessages();
      return true;
    }catch(e){showToast('正则未保存：'+e.message,'error');return false;}
    finally{busy=tavernState.isEditingLore=false;}
  }
  function button(action,label,extra='') {
    return '<button type="button" class="text-btn" data-regex-action="'+action+'" '+extra+'>'+label+'</button>';
  }
  function download(rule) {
    const data=wiring.nativeScript(rule,rule.id);
    delete data.targetRole;
    const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
    const a=document.createElement('a');
    a.href=url;a.download=(data.scriptName||'regex').replace(/[<>:"/\\|?*]/g,'_')+'.json';
    a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function move(rows,from,to) {
    const next=rows.slice();
    next.splice(to,0,next.splice(from,1)[0]);
    return next;
  }
  function render(target) {
    body=target;
    const ctx=context();
    target.innerHTML=`<section class="regex-library"><header class="lore-heading"><h2>正则脚本</h2></header>
    ${Object.entries(scopes).map(([scope,title])=>{
      const available=scope==='global'||(scope==='card'?ctx.card:ctx.preset.id);
      const rows=list(scope,ctx), name=scope==='card'?ctx.card?.name:scope==='preset'?ctx.preset.name:'';
      const heading=scope==='card'&&ctx.card?.loreCardId==='doupo-narrator'?'项目脚本':title;
      return `<section class="regex-scope" data-scope="${scope}"><header class="lore-entry-heading"><div><h3>${heading}</h3>${name?'<p>'+esc(name)+'</p>':''}</div>
        ${available?`<div class="lore-actions">${button('new','新建')}${button('import','导入 JSON')}<input type="file" accept=".json,application/json" multiple hidden></div>`:''}</header>
        ${rows.map((r,i)=>`<article class="lore-book regex-row" data-index="${i}" data-disabled="${!!r.disabled}">
          <span class="regex-grip" draggable="true" title="拖动调整执行顺序" aria-hidden="true">⠿</span>
          <label class="lore-check"><input type="checkbox" aria-label="启用 ${esc(r.scriptName)}" ${r.disabled?'':'checked'}></label>
          <div class="lore-book-title"><strong>${esc(r.scriptName||'未命名')}</strong><span>${esc(wiring.nativeScript(r,r.id).placement.map(p=>sources[p]).filter(Boolean).join('、')||'无执行位置')}</span></div>
          <div class="lore-actions">${button('up','↑','aria-label="上移" '+(i===0?'disabled':''))}${button('down','↓','aria-label="下移" '+(i===rows.length-1?'disabled':''))}
            ${button('edit','编辑')}${button('export','导出')}${button('delete','删除')}</div>
        </article>`).join('')||`<p class="lore-empty">${available?'暂无脚本':scope==='card'?'请先选择角色卡':'请先选择预设'}</p>`}</section>`;
    }).join('')}</section>`;
    const root=target.querySelector('.regex-library');
    let dragged;
    root.addEventListener('dragstart',event=>{
      if(!event.target.matches('.regex-grip'))return;
      const row=event.target.closest('.regex-row');
      dragged={scope:row.closest('[data-scope]').dataset.scope,index:Number(row.dataset.index)};
      event.dataTransfer.setData('text/plain',String(dragged.index));
      event.dataTransfer.effectAllowed='move';
    });
    root.addEventListener('dragover',event=>{
      if(dragged&&event.target.closest('.regex-row')?.closest('[data-scope]').dataset.scope===dragged.scope)event.preventDefault();
    });
    root.addEventListener('drop',event=>{
      const row=event.target.closest('.regex-row');
      if(!dragged||row?.closest('[data-scope]').dataset.scope!==dragged.scope)return;
      event.preventDefault();
      const {scope,index}=dragged, to=Number(row.dataset.index);
      if(index!==to)change(scope,ctx,move(list(scope,ctx),index,to));
      dragged=null;
    });
    root.addEventListener('dragend',()=>{dragged=null;});
    root.addEventListener('click',event=>{
      const b=event.target.closest('button[data-regex-action]');
      if(!b)return;
      const section=b.closest('[data-scope]'), scope=section.dataset.scope, rows=list(scope,ctx);
      const i=Number(b.closest('[data-index]')?.dataset.index), rule=rows[i];
      switch(b.dataset.regexAction){
        case 'import':section.querySelector('input[type=file]').click();break;
        case 'new':edit(scope,ctx,rows,-1);break;
        case 'edit':edit(scope,ctx,rows,i);break;
        case 'export':download(rule);break;
        case 'up':case 'down':change(scope,ctx,move(rows,i,i+(b.dataset.regexAction==='up'?-1:1)));break;
        case 'delete':if(window.confirm('删除「'+rule.scriptName+'」？'))change(scope,ctx,rows.filter((_,index)=>index!==i));break;
      }
    });
    root.addEventListener('change',async event=>{
      const input=event.target, scope=input.closest('[data-scope]').dataset.scope, rows=list(scope,ctx);
      if(input.type==='checkbox'){
        const i=Number(input.closest('[data-index]').dataset.index), checked=input.checked;
        if(!await change(scope,ctx,rows.map((r,index)=>index===i?{...r,disabled:!checked}:r)))input.checked=!checked;
      }else if(input.type==='file'){
        const files=[...input.files];input.value='';
        try {
          const imported=[];
          for(const file of files){
            if(file.size>1024*1024)throw Error('单个正则文件不能超过 1 MB');
            imported.push(...wiring.importScripts(TavernCore.parseJSON((await file.text()).replace(/^\uFEFF/,'')),()=>crypto.randomUUID()));
          }
          if(imported.length&&await change(scope,ctx,[...list(scope,ctx),...imported]))showToast('已导入 '+imported.length+' 条脚本');
        }catch(e){showToast('导入失败：'+e.message,'error');}
      }
    });
  }
  function edit(scope,ctx,rows,i) {
    const original=rows[i], r=wiring.nativeScript(original||{scriptName:'',findRegex:'',placement:[2]},original?.id||crypto.randomUUID());
    const checked=(name,label,value)=>`<label class="lore-check"><input type="checkbox" name="${name}" ${value?'checked':''}>${label}</label>`;
    showModal(`<form class="lore-browser regex-editor"><h2>${original?'编辑正则':'新建正则'}</h2>
      <label class="lore-field">脚本名称<input name="scriptName" required value="${esc(r.scriptName)}"></label>
      <label class="lore-field">查找正则<textarea name="findRegex" rows="2" required placeholder="/pattern/gi">${esc(r.findRegex)}</textarea></label>
      <label class="lore-field">替换为<textarea name="replaceString" rows="3">${esc(r.replaceString)}</textarea></label>
      <label class="lore-field">从匹配中移除（每行一项）<textarea name="trimStrings" rows="2">${esc(r.trimStrings.join('\n'))}</textarea></label>
      <fieldset class="lore-trigger-options"><legend>执行位置</legend><div class="lore-actions">
        ${Object.entries(sources).map(([n,label])=>checked('source-'+n,label,r.placement.includes(Number(n)))).join('')}</div></fieldset>
      <fieldset class="lore-trigger-options"><legend>执行选项</legend><div class="lore-actions">
        ${checked('markdownOnly','格式化显示',r.markdownOnly)}${checked('promptOnly','修改发出的提示词',r.promptOnly)}
        ${checked('runOnEdit','编辑消息时执行',r.runOnEdit)}${checked('disabled','停用',r.disabled)}</div></fieldset>
      <div class="lore-fields"><label class="lore-field">查找式中的宏<select name="substituteRegex">
      ${['不替换','直接替换','转义后替换'].map((label,n)=>`<option value="${n}" ${r.substituteRegex===n?'selected':''}>${label}</option>`).join('')}</select></label>
      <label class="lore-field">最小深度<input name="minDepth" type="number" min="-1" value="${esc(r.minDepth??'')}"></label>
      <label class="lore-field">最大深度<input name="maxDepth" type="number" min="0" value="${esc(r.maxDepth??'')}"></label></div>
      <details class="lore-settings"><summary>测试模式</summary><label class="lore-field">输入<textarea name="testInput"></textarea></label>
      <label class="lore-field">输出<textarea name="testOutput" readonly></textarea></label></details>
      <div class="lore-actions"><button type="submit" class="summary-action-btn">保存</button></div></form>`);
    const form=document.querySelector('#modals-container .modal-overlay:last-child .regex-editor'), f=form.elements;
    function read(){
      return {...r,scriptName:f.scriptName.value.trim(),findRegex:f.findRegex.value,replaceString:f.replaceString.value,
        trimStrings:f.trimStrings.value.split(/\r?\n/).filter(Boolean),
        placement:[...r.placement.filter(n=>!Object.hasOwn(sources,n)),...Object.keys(sources).map(Number).filter(n=>f['source-'+n].checked)],
        markdownOnly:f.markdownOnly.checked,promptOnly:f.promptOnly.checked,runOnEdit:f.runOnEdit.checked,disabled:f.disabled.checked,
        substituteRegex:Number(f.substituteRegex.value),minDepth:f.minDepth.value===''?null:Number(f.minDepth.value),
        maxDepth:f.maxDepth.value===''?null:Number(f.maxDepth.value)};
    }
    let timer,version=0;
    form.addEventListener('input',()=>{
      clearTimeout(timer);
      const current=++version;
      if(!form.querySelector('details').open)return;
      timer=setTimeout(async()=>{
        const rule=read();
        let value;
        try {
          if(rule.substituteRegex===0&&rule.findRegex)wiring.pattern(rule.findRegex);
          [value]=await wiring.run([{text:f.testInput.value,layer:'test',params:wiring.parameters(GameState.player,ctx.card,WorldState.location)}],[{...rule,disabled:false}]);
        }catch(e){value=e.message;}
        if(current===version&&form.isConnected)f.testOutput.value=value;
      },150);
    });
    form.addEventListener('submit',async event=>{
      event.preventDefault();
      const next=read();
      try {
        if(!next.scriptName)throw Error('请填写脚本名称');
        if(next.substituteRegex===0)wiring.pattern(next.findRegex);
        if(next.minDepth!=null&&next.maxDepth!=null&&next.minDepth>next.maxDepth)throw Error('最小深度不能大于最大深度');
      }catch(e){showToast(e.message,'error');return;}
      if(await change(scope,ctx,i<0?[...rows,next]:rows.map((r,index)=>index===i?next:r))){
        closeModal(form.closest('.modal-overlay').id);showToast('正则脚本已保存');
      }
    });
  }
  return {render};
})();
