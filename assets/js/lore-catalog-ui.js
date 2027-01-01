var LoreCatalogUI = (()=>{
  'use strict';
  const core = LorebookCore, esc = TavernCore.escapeHtml;
  const find = id => tavernState.lorebooks.find(book=>book.id===id&&!book.scenarioOwner);
  const ids = (items,id,checked) => [...new Set([...(items||[]).filter(x=>x!==id),...(checked?[id]:[])])];
  const visible = () => tavernState.lorebooks.filter(b=>!b.catalogArchive&&!b.scenarioOwner);
  const scope = () => getActiveChat()?.characterCard || tavernState.characterCard;
  const newId = () => crypto.randomUUID();
  const triggerNames = {normal:'普通生成',continue:'续写',impersonate:'代写用户',swipe:'切换回复',regenerate:'重演',quiet:'后台生成'};
  const sourceNames = {description:'角色描述',personality:'角色性格',scenario:'场景',characterNote:'角色备注',creatorNotes:'创建者备注',persona:'玩家简介'};
  const roleNames = {system:'系统',user:'用户',assistant:'助手'};
  const strategies = {constant:'常驻',keyword:'关键词触发'};
  let browse, modal, busy = false;

  function refresh() {
    const body = document.querySelector('#settings-panel #lore-library')?.parentElement;
    if (body) library(body);
    const root = modal?.querySelector('#lore-library');
    if (root) library(root.parentElement);
  }

  function open(markup) {
    modal?.remove();
    showModal('<div class="lore-browser">'+markup+'</div>');
    modal = document.querySelector('#modals-container .modal-overlay:last-child');
    const root=modal.querySelector('.lore-browser');
    const title=root.querySelector('h2');
    if (title) title.tabIndex=-1;
    requestAnimationFrame(()=>{
      const target=title||root.querySelector('h2');
      if (target?.isConnected) { target.tabIndex=-1;target.focus({preventScroll:true}); }
    });
    return root;
  }

  function closeEditor() {
    modal?.remove();
    modal=null;
  }

  function bindActions(root, callbacks) {
    root.addEventListener('click',e=>{
      const button = e.target.closest('button[data-lore-action]');
      if (!button || !root.contains(button)) return;
      callbacks[button.dataset.loreAction]?.(button);
    });
  }

  function action(name,label,extra='') {
    return '<button type="button" class="text-btn" data-lore-action="'+name+'" '+extra+'>'+label+'</button>';
  }

  async function task(button, operation) {
    if (busy || tavernState.isEditingLore) return false;
    if (!db || tavernState.isLoading) {
      showToast('世界书正在加载，请稍后再试','info');
      return false;
    }
    if (tavernState.isSending || (typeof SaveManager!=='undefined' && SaveManager.isBusy())) {
      showToast('请在本轮推演或读档完成后修改世界书','info');
      return false;
    }
    busy = tavernState.isEditingLore = true;
    if (button) button.disabled = true;
    try {
      await operation();
      return true;
    } catch(error) {
      showToast('操作未保存：'+error.message,'error');
      return false;
    } finally {
      busy = tavernState.isEditingLore = false;
      if (button) button.disabled = false;
    }
  }

  async function saveBook(book) {
    await db.lorebooks.put(book);
    const current = tavernState.lorebooks;
    tavernState.lorebooks = current.some(b=>b.id===book.id)?current.map(b=>b.id===book.id?book:b):[...current,book];
  }

  function cardChange(target, update) {
    if (!target) throw Error('请先打开或导入角色卡');
    const id=core.cardIdentity(target), selected=tavernState.characterCard;
    const apply=card=>({...card,...update,loreCardId:id});
    const card=selected&&core.cardIdentity(selected)===id?apply(selected):null;
    const chats=tavernState.chats.filter(chat=>chat.characterCard&&core.cardIdentity(chat.characterCard)===id)
      .map(chat=>({...chat,characterCard:apply(chat.characterCard)}));
    return {card,chats};
  }

  async function saveAssignment(target, update, book, deleteId) {
    const change=cardChange(target,update);
    await db.transaction('rw',[db.lorebooks,db.characterCard,db.chats],async()=>{
      if (book) await db.lorebooks.put(book);
      if (deleteId) await db.lorebooks.delete(deleteId);
      if (change.card) await db.characterCard.put(change.card);
      if (change.chats.length) await db.chats.bulkPut(change.chats);
    });
    if (book) tavernState.lorebooks=[...tavernState.lorebooks,book];
    if (deleteId) tavernState.lorebooks=tavernState.lorebooks.filter(b=>b.id!==deleteId);
    if (change.card) tavernState.characterCard=change.card;
    const updated=new Map(change.chats.map(chat=>[chat.id,chat]));
    tavernState.chats=tavernState.chats.map(chat=>updated.get(chat.id)||chat);
  }

  async function attachBook(card, book, alreadySaved=false) {
    const lorebookIds=ids(card?.lorebookIds,book.id,true);
    const pausedLorebookIds=book.enabled===false?ids(card?.pausedLorebookIds,book.id,true):card?.pausedLorebookIds||[];
    await saveAssignment(card,{lorebookIds,pausedLorebookIds},alreadySaved?null:book);
  }

  async function removeBook(card,book) {
    const owner=core.cardIdentity(card);
    const cards=[tavernState.characterCard,...tavernState.chats.map(chat=>chat.characterCard)];
    const shared=cards.some(other=>other&&core.cardIdentity(other)!==owner&&other.lorebookIds?.includes(book.id));
    await saveAssignment(card,{lorebookIds:ids(card.lorebookIds,book.id,false),pausedLorebookIds:ids(card.pausedLorebookIds,book.id,false)},null,shared?null:book.id);
  }

  function filename(book) {
    return (book.name||'世界书').replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').slice(0,120)+'.json';
  }

  function download(id) {
    const book = find(id);
    if (!book) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(book.catalogArchive?book:core.exportBook(book,TavernCore.clone),null,2)],{type:'application/json'}));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename(book);
    anchor.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }

  function convert(raw,name) {
    return core.importBook(raw,name,newId,TavernCore.clone);
  }

  async function installCard(card) {
    if (busy || tavernState.isEditingLore || tavernState.isSending || tavernState.isLoading || !db ||
        (typeof SaveManager!=='undefined' && SaveManager.isBusy())) throw Error('请在当前操作完成后导入角色卡');
    const imported = convert({character_book:card.character_book},card.name+' · 世界书');
    const next = {...card,loreCardId:newId(),lorebookIds:[imported.book.id]};
    busy = tavernState.isEditingLore = true;
    try {
      await db.transaction('rw',[db.characterCard,db.lorebooks],async()=>{
        await db.lorebooks.put(imported.book);
        await db.characterCard.put(next);
      });
      tavernState.lorebooks = [...tavernState.lorebooks,imported.book];
      tavernState.characterCard = next;
      refresh();
    } finally {
      busy = tavernState.isEditingLore = false;
    }
    return imported;
  }

  async function importFile(file,card) {
    if (file.size>20*1024*1024) throw Error('文件超过 20 MB');
    const raw = /\.png$/i.test(file.name) ?
      await TavernCore.importPngMetadata(file,['chara','ccv3','naidata']) : TavernCore.parseJSON((await file.text()).replace(/^\uFEFF/,''));
    const name=file.name.replace(/\.[^.]+$/,'')||'导入世界书';
    const imported=convert(raw,name);
    const existing=visible().find(book=>card?.lorebookIds?.includes(book.id)&&book.sourceFileName?.localeCompare(name,undefined,{sensitivity:'base'})===0);
    const record={...imported.book,sourceFileName:name};
    if (existing) {
      if (!window.confirm('用文件「'+file.name+'」覆盖当前卡的「'+existing.name+'」？')) return;
      await saveBook({...record,id:existing.id,createdAt:existing.createdAt});
    } else await attachBook(card,record);
    editor(existing?.id||record.id);
    showToast('已导入 '+imported.book.entries.length+' 条'+(imported.warnings.length?'。'+imported.warnings.join('；'):''),'success');
  }

  function checkbox(label,name,checked,disabled=false) {
    return '<label class="lore-check"><input type="checkbox" name="'+name+'" '+(checked?'checked ':'')+(disabled?'disabled':'')+'>'+esc(label)+'</label>';
  }

  function scenarioInfo(){
    if(typeof GameState==='undefined'||GameState.player?.scenario===undefined)return '';
    try {
      const book=TavernWiring.scenarioBook(GameState.player,getActiveChat(),tavernState.lorebooks);
      return `<details class="lore-backups" data-scenario-book><summary>${esc(book.name)} · 本人生专属，随会话启用</summary>
        <p>${esc(book.entries[0].content)}</p></details>`;
    } catch(error) {
      return '<p role="status">'+esc(error.message)+' 仍可在存档管理中导出。</p>';
    }
  }

  function library(body) {
    const card=scope(), books=visible().filter(book=>card?.lorebookIds?.includes(book.id));
    const selected=books.find(book=>book.id===browse?.id)||books[0];
    const assigned=new Set([tavernState.characterCard,...tavernState.chats.map(chat=>chat.characterCard)].flatMap(other=>other?.lorebookIds||[]));
    const unassigned=visible().filter(book=>!assigned.has(book.id));
    const backups=tavernState.lorebooks.filter(b=>b.catalogArchive&&!b.scenarioOwner);
    body.innerHTML = `<section id="lore-library" class="lore-library">
      <header class="lore-heading"><div><h2>世界书</h2><p>${esc(card?.name||'当前角色卡')} · ${books.length} 本</p></div>
        <div class="lore-actions">${action('import','导入文件')}${action('new-book','新建世界书')}<input type="file" data-lore-import accept=".json,.lorebook,.png" hidden></div>
      </header>
      ${scenarioInfo()}
      <div class="lore-books">${books.map(book=>{
        const paused=card.pausedLorebookIds?.includes(book.id);
        const installed=book.entries.filter(core.enabled).length;
        return `<article class="lore-book" data-book="${esc(book.id)}" ${book===selected?'data-selected':''}>
          <div class="lore-book-title"><strong>${esc(book.name)}</strong><span>${installed} / ${book.entries.length} 条启用${paused?' · 已暂停':''}</span></div>
          <div class="lore-actions">${books.length>1?action('edit-book',book===selected?'正在查看':'查看条目','aria-pressed="'+(book===selected)+'"'):''}${action('pause',paused?'恢复':'暂停')}${action('export','导出')}${action('delete-book','删除')}</div></article>`;
      }).join('')||'<p class="lore-empty">这张角色卡还没有世界书。</p>'}</div>
      ${selected?'<section class="lore-entries" aria-label="世界书条目"></section>':''}
      ${unassigned.length?`<details class="lore-backups"><summary>未归属的旧世界书 · ${unassigned.length} 本</summary>${unassigned.map(book=>
        '<div class="lore-book" data-book="'+esc(book.id)+'"><strong>'+esc(book.name)+'</strong>'+action('attach','加入当前卡')+action('export','导出')+'</div>').join('')}</details>`:''}
      ${backups.length?`<details class="lore-backups"><summary>校订前备份 · ${backups.length} 本</summary>${backups.map(book=>
        '<div class="lore-book" data-book="'+esc(book.id)+'"><strong>'+esc(book.name)+'</strong>'+action('export','导出备份')+'</div>').join('')}</details>`:''}
    </section>`;
    const root=body.querySelector('#lore-library');
    if(selected) mountEntries(root.querySelector('.lore-entries'),selected);
    const fromButton=button=>find(button.closest('[data-book]')?.dataset.book);
    bindActions(root,{
      import:()=>root.querySelector('[data-lore-import]').click(),
      'new-book':()=>editBook(null),
      'edit-book':button=>{selectBook(fromButton(button).id);library(body);},
      attach:button=>task(button,async()=>{const book=fromButton(button);await attachBook(card,book,true);editor(book.id);}),
      pause:button=>task(button,async()=>{
        const book=fromButton(button), paused=card.pausedLorebookIds?.includes(book.id);
        await saveAssignment(card,{pausedLorebookIds:ids(card.pausedLorebookIds,book.id,!paused)});
        refresh();
      }),
      export:button=>download(fromButton(button).id),
      'delete-book':button=>{
        const book=fromButton(button);
        if (window.confirm('从当前角色卡删除「'+book.name+'」？')) task(button,async()=>{await removeBook(card,book);refresh();showToast('世界书已删除');});
      }
    });
    root.querySelector('[data-lore-import]').addEventListener('change',event=>{
      const file=event.target.files[0];
      event.target.value='';
      if (file) task(null,()=>importFile(file,card));
    });
  }

  function openLibrary() {
    library(open(''));
  }

  function field(label,name,value,type='text',attrs='') {
    const html = type==='textarea'?'<textarea name="'+name+'" '+attrs+'>'+esc(value)+'</textarea>':
      '<input name="'+name+'" type="'+type+'" value="'+esc(value)+'" '+attrs+'>';
    return '<label class="lore-field">'+label+html+'</label>';
  }

  function select(label,name,options,value) {
    return '<label class="lore-field">'+label+'<select name="'+name+'">'+Object.entries(options).map(([id,title])=>
      '<option value="'+esc(id)+'" '+(String(value)===id?'selected':'')+'>'+esc(title)+'</option>').join('')+'</select></label>';
  }

  function tri(label,name,value) {
    return select(label,name,{'':'继承全局',true:'开启',false:'关闭'},value??'');
  }

  function editBook(book,duplicate=false) {
    const card=scope(), title = duplicate?'复制世界书':book?'重命名世界书':'新建世界书';
    const root = open('<h2>'+title+'</h2><form>'+field('名称','name',book?book.name+(duplicate?' · 副本':''):'','text','required maxlength="120"')+
      '<div class="lore-actions">'+action('cancel','返回')+'<button type="submit" class="summary-action-btn">保存</button></div></form>');
    bindActions(root,{cancel:()=>book?editor(book.id):document.querySelector('#settings-panel #lore-library')?closeEditor():openLibrary()});
    root.querySelector('form').addEventListener('submit',event=>{
      event.preventDefault();
      const name = event.currentTarget.elements.name.value.trim();
      if (!name) return;
      task(event.submitter,async()=>{
        const isNew = !book || duplicate;
        const record = book?TavernCore.clone(book):{entries:[],engineVersion:2,createdAt:Date.now()};
        if (isNew) record.id=newId();
        if (duplicate) {
          delete record.catalogVersion;
          delete record.catalogSummary;
          delete record.catalogArchive;
          delete record.sourceFileName;
          record.createdAt=Date.now();
        }
        record.name=name;
        if (isNew) await attachBook(card,record); else await saveBook(record);
        editor(record.id);
        showToast('世界书已保存');
      });
    });
  }

  function editor(id) {
    const book = find(id);
    if (!book || book.catalogArchive) return;
    selectBook(id);
    const body=document.querySelector('#settings-panel #lore-library')?.parentElement;
    if(body) {
      const wasEditing=!!modal?.isConnected;
      closeEditor();
      library(body);
      if(wasEditing) body.querySelector('.lore-entries h3')?.focus({preventScroll:true});
    } else {
      openLibrary();
    }
  }

  function selectBook(id) {
    if (browse?.id!==id) browse={id,query:'',category:'',state:'',order:'',page:0};
  }

  function lamp(strategy,label) {
    return '<span class="lore-strategy" data-strategy="'+strategy+'"><span class="lore-lamp" aria-hidden="true"></span>'+label+'</span>';
  }

  function mountEntries(root,book) {
    selectBook(book.id);
    const categories = ['所有分类',...[...new Set(book.entries.map(e=>e.category||'自定义'))].sort()];
    root.innerHTML = `<header class="lore-entry-heading"><div><h3 tabindex="-1">条目</h3>
      <p>${lamp('constant',book.entries.filter(e=>e.constant&&core.enabled(e)).length+' 条常驻')}${lamp('keyword',book.entries.filter(e=>!e.constant&&core.enabled(e)).length+' 条关键词触发')}${lamp('off',book.entries.filter(e=>!core.enabled(e)).length+' 条关闭')}</p></div>
      <div class="lore-actions">${action('rename','改名')}${action('duplicate','复制整本')}<button type="button" class="summary-action-btn" data-lore-action="new-entry">新增条目</button></div></header>
      <div class="lore-filter-bar">
        ${field('搜索','query',browse.query,'search','placeholder="标题、关键词或正文"')}
        ${select('分类','category',Object.fromEntries(categories.map((v,i)=>[i?v:'',v])),browse.category)}
        ${select('状态','state',{'':'全部',enabled:'已启用',disabled:'已关闭',constant:'蓝灯 · 常驻',keyword:'绿灯 · 关键词触发'},browse.state)}
        ${select('排序','order',{'':'书中顺序',high:'Order 从高到低',low:'Order 从低到高',name:'标题',size:'正文长度'},browse.order)}
      </div>
      <div class="lore-entry-list"></div>
      <div class="lore-page">${action('previous','上一页')}<span data-page aria-live="polite"></span>${action('next','下一页')}</div>
      <div class="lore-actions lore-order-actions">${action('backfill','补齐空标题')}${action('order','把排序写入 Order')}</div>`;
    const update = event=>{
      const f = event.target;
      if (!Object.hasOwn(browse,f.name)) return;
      browse[f.name]=f.value;
      browse.page=0;
      renderEntries(root,book);
    };
    root.querySelector('input[name=query]').addEventListener('input',update);
    root.querySelectorAll('.lore-filter-bar select').forEach(x=>x.addEventListener('change',update));
    bindActions(root,{
      rename:()=>editBook(book), duplicate:()=>editBook(book,true),
      order:()=>writeOrder(book),
      backfill:button=>task(button,async()=>{
        const entries=book.entries.map(e=>!e.comment&&e.keys?.length?{...e,comment:e.keys.join('、').slice(0,100)}:e);
        await saveBook({...book,entries});
        editor(book.id);
        showToast('空标题已按关键词补齐');
      }),
      'new-entry':()=>editEntry(book,null), edit:button=>editEntry(book,entryOf(book,button)),
      'clone-entry':button=>editEntry(book,entryOf(book,button),true),
      'move-entry':button=>moveEntry(book,entryOf(book,button)),
      previous:()=>{browse.page--;renderEntries(root,book);},next:()=>{browse.page++;renderEntries(root,book);},
      'delete-entry':button=>{
        const entry = entryOf(book,button);
        if (!window.confirm('删除条目「'+titleOf(entry)+'」？')) return;
        task(button,async()=>{await saveBook({...book,entries:book.entries.filter(e=>e.id!==entry.id)});editor(book.id);});
      }
    });
    root.querySelector('.lore-entry-list').addEventListener('change',async event=>{
      const input=event.target;
      if (input.name!=='entry-enabled') return;
      const entry=entryOf(book,input), checked=input.checked;
      const ok=await task(input,()=>saveBook({...book,entries:book.entries.map(e=>e.id===entry.id?{...e,enabled:checked,disable:!checked}:e)}));
      if (ok) editor(book.id); else input.checked=!checked;
    });
    renderEntries(root,book);
  }

  const titleOf = e => e.comment || (e.keys||[]).join('、') || '未命名条目';
  function entryOf(book,element) {
    return book.entries[Number(element.closest('[data-entry]').dataset.entry)];
  }

  function sortedRows(book) {
    const rows = book.entries.map((entry,index)=>({entry,index}));
    const sorters = {
      high:(a,b)=>core.priority(b.entry)-core.priority(a.entry), low:(a,b)=>core.priority(a.entry)-core.priority(b.entry),
      name:(a,b)=>titleOf(a.entry).localeCompare(titleOf(b.entry),'zh-CN'),
      size:(a,b)=>String(b.entry.content||'').length-String(a.entry.content||'').length
    };
    if (sorters[browse.order]) rows.sort(sorters[browse.order]);
    return rows;
  }

  function renderEntries(root,book) {
    const query = browse.query.trim().toLowerCase();
    const rows = sortedRows(book).filter(({entry:e})=>{
      const active=core.enabled(e);
      const stateMatch = !browse.state || (active?['enabled',e.constant?'constant':'keyword'].includes(browse.state):browse.state==='disabled');
      return stateMatch && (!browse.category || (e.category||'自定义')===browse.category) &&
        (!query || [titleOf(e),...(e.keys||[]),...(e.secondaryKeys||[]),e.content,e.group,e.outletName].join(' ').toLowerCase().includes(query));
    });
    const perPage = 12, pages = Math.max(1,Math.ceil(rows.length/perPage));
    browse.page = Math.max(0,Math.min(pages-1,browse.page));
    root.querySelector('[data-page]').textContent = rows.length+' 条 · '+(browse.page+1)+' / '+pages+' 页';
    root.querySelector('[data-lore-action=previous]').disabled = browse.page===0;
    root.querySelector('[data-lore-action=next]').disabled = browse.page+1>=pages;
    root.querySelector('.lore-entry-list').innerHTML = rows.slice(browse.page*perPage,(browse.page+1)*perPage).map(({entry:e,index})=>{
      const p=core.placement(e), content=String(e.content||'');
      const strategy=e.constant?'constant':'keyword';
      return `<article class="lore-browser-row" data-entry="${index}"><div class="lore-entry-main"><div class="lore-entry-title"><strong>${esc(titleOf(e))}</strong>${core.enabled(e)?lamp(strategy,strategies[strategy]):lamp('off','已关闭')}</div>
        <small>${esc(e.category||'自定义')} · ${core.labels[p.slot]}${p.slot==='depth'?' '+p.depth+' / '+roleNames[p.role]:''} · Order ${core.priority(e)}</small>
        <p>${esc(content.slice(0,180))}${content.length>180?'…':''}</p>
        ${e.keys?.length?'<span class="lore-aliases">'+esc(e.keys.join('、'))+'</span>':''}</div>
        <div class="lore-actions">${checkbox('启用','entry-enabled',core.enabled(e))}${action('edit','编辑')}${action('clone-entry','复制')}${action('move-entry','跨书')}${action('delete-entry','删除')}</div></article>`;
    }).join('') || '<p class="lore-empty">没有符合条件的条目。</p>';
  }

  function writeOrder(book) {
    if (!book.entries.length) return;
    const root=open('<h2>把排序写入 Order</h2><p>按当前排序给整本书的 '+book.entries.length+' 条条目重新编号。</p><form>'+
      '<div class="lore-fields">'+field('起始值','start',100,'number','min="-100000" max="100000" required')+
      field('步长','step',1,'number','min="1" max="100000" required')+
      select('方向','direction',{desc:'第一条最大',asc:'第一条最小'},'desc')+'</div>'+
      '<div class="lore-actions">'+action('cancel','返回')+'<button type="submit" class="summary-action-btn">应用</button></div></form>');
    bindActions(root,{cancel:()=>editor(book.id)});
    root.querySelector('form').addEventListener('submit',event=>{
      event.preventDefault();
      const f=event.currentTarget.elements, start=Number(f.start.value), step=Number(f.step.value)*(f.direction.value==='asc'?1:-1);
      const end=start+step*(book.entries.length-1);
      if (Math.abs(end)>100000) {showToast('最后一条 Order 超出允许范围','error');return;}
      const values=new Map(sortedRows(book).map(({entry},i)=>[entry.id,start+i*step]));
      task(event.submitter,async()=>{
        await saveBook({...book,entries:book.entries.map(entry=>({...entry,priority:values.get(entry.id)}))});
        editor(book.id);
        showToast('条目 Order 已更新');
      });
    });
  }

  function editEntry(book,entry,duplicate=false) {
    const e = entry||{enabled:true,keys:[],secondaryKeys:[],selective:true}, p=core.placement(e);
    const title = duplicate?'复制条目':entry?'编辑条目':'新增条目';
    const root = open(`<header class="lore-heading"><div><h2>${title}</h2><p>${esc(book.name)}</p></div></header>
      <form class="lore-edit-form">
        <div class="lore-fields">${field('标题','comment',e.comment||'','text','maxlength="160"')}${field('分类','category',e.category||'','text','maxlength="80"')}
          ${field('Order','priority',core.priority(e),'number','min="-100000" max="100000"')}
          ${select('插入位置','placement',core.labels,p.slot)}
          ${field('聊天深度','depth',p.depth,'number','min="0" max="999"')}
          ${select('消息角色','role',roleNames,p.role)}
          ${field('Outlet 名称','outletName',e.outletName||'','text','maxlength="160"')}
        </div>
        <fieldset class="lore-trigger-options"><legend>触发策略</legend><div class="lore-actions">
          ${Object.entries(strategies).map(([value,label])=>'<label class="lore-strategy-choice"><input type="radio" name="strategy" value="'+value+'" '+((e.constant?'constant':'keyword')===value?'checked':'')+'>'+lamp(value,label)+'</label>').join('')}
          ${checkbox('启用条目','enabled',core.enabled(e))}
        </div></fieldset>
        ${field('主关键词（逗号或换行分隔，支持 /正则/i）','keys',(e.keys||[]).join('\n'),'textarea','rows="2"')}
        <div class="lore-fields">${field('副关键词','secondaryKeys',(e.secondaryKeys||[]).join('\n'),'textarea','rows="2"')}
          ${select('副词条件','selectiveLogic',{'0':'AND ANY · 至少一个','1':'NOT ALL · 至少缺一个','2':'NOT ANY · 全部未命中','3':'AND ALL · 全部命中','off':'关闭副词条件'},e.selective===false?'off':e.selectiveLogic??0)}
          ${field('触发概率 %','probability',e.useProbability===false?100:e.probability??100,'number','min="0" max="100"')}</div>
        ${field('发送给模型的正文','content',e.content||'','textarea','rows="7" required')}
        <p data-token-count class="lore-scope-note"></p>
        <details class="lore-settings"><summary>扫描条件与递归</summary>
          <div class="lore-fields">${field('扫描历史条数（留空继承）','scanDepth',e.scanDepth??'','number','min="0" max="1000"')}
          ${tri('区分大小写','caseSensitive',e.caseSensitive)}${tri('完整单词','wholeWords',e.wholeWords)}
          ${field('递归等级（0 为初扫可用）','delayUntilRecursion',Number(e.delayUntilRecursion)||0,'number','min="0" max="8"')}</div>
          <div class="lore-actions">${checkbox('不可递归触发','excludeRecursion',e.excludeRecursion||e.exclude_recursion)}
            ${checkbox('阻止继续递归','noRecurse',e.noRecurse||e.preventRecursion||e.prevent_recursion)}
            ${checkbox('忽略世界书预算','ignoreBudget',e.ignoreBudget)}</div>
          <fieldset><legend>额外匹配来源</legend><div class="lore-actions">${core.sources.map(s=>checkbox(sourceNames[s],'source-'+s,e.matchSources?.includes(s))).join('')}</div></fieldset>
          <fieldset><legend>生成类型（全空表示不限）</legend><div class="lore-actions">${core.triggers.map(t=>checkbox(triggerNames[t],'trigger-'+t,e.triggers?.includes(t))).join('')}</div></fieldset>
          <div class="lore-fields">${field('角色名称（逗号分隔）','filterNames',(e.characterFilter?.names||[]).join(', '))}
          ${field('角色标签（逗号分隔）','filterTags',(e.characterFilter?.tags||[]).join(', '))}</div>
          ${checkbox('排除以上角色或标签','filterExclude',e.characterFilter?.isExclude)}
        </details>
        <details class="lore-settings"><summary>包含组与计时</summary><div class="lore-fields">
          ${field('包含组（逗号分隔）','group',e.group||'')}${field('组内权重','groupWeight',e.groupWeight??100,'number','min="1" max="999999"')}
          ${tri('组内关键词评分','useGroupScoring',e.useGroupScoring)}
          ${field('Delay · 最少消息条数','delay',e.delay??0,'number','min="0" max="99999"')}
          ${field('Sticky · 持续消息数','sticky',e.sticky??0,'number','min="0" max="99999"')}
          ${field('Cooldown · 冷却消息数','cooldown',e.cooldown??0,'number','min="0" max="99999"')}
          </div>${checkbox('包含组中优先','groupOverride',e.groupOverride)}</details>
        <div class="lore-actions">${action('cancel','返回')}<button type="submit" class="summary-action-btn">保存条目</button></div>
      </form>`);
    const form = root.querySelector('form'), f=form.elements;
    function update() {
      for (const key of ['depth','role','outletName']) f[key].closest('label').hidden = f.placement.value !== (key==='outletName'?'outlet':'depth');
      root.querySelector('[data-token-count]').textContent = '约 '+(f.content.value?TavernCore.estimateTokens(f.content.value):0)+' tokens';
    }
    update();
    f.placement.addEventListener('change',update);
    f.content.addEventListener('input',update);
    bindActions(root,{cancel:()=>editor(book.id)});
    form.addEventListener('submit',event=>{
      event.preventDefault();
      const keys=core.splitKeys(f.keys.value), secondaryKeys=core.splitKeys(f.secondaryKeys.value);
      const outletName=f.outletName.value.trim();
      try {
        [...keys,...secondaryKeys].forEach(core.keyPattern);
        if (!f.content.value.trim()) throw Error('请填写条目正文');
        if (f.placement.value==='outlet'&&!outletName) throw Error('请填写 Outlet 名称');
      } catch(error) { showToast(error.message,'error');return; }
      const val = key=>f[key].value, checked=key=>f[key].checked;
      const nullable = key=>val(key)===''?null:val(key)==='true';
      const n=key=>Number(val(key));
      const list=key=>val(key).split(/[,，\n]/).map(s=>s.trim()).filter(Boolean);
      const next = {...e,id:entry&&!duplicate?entry.id:newId(),comment:val('comment').trim(),category:val('category').trim(),
        content:val('content'),keys,secondaryKeys,selective:val('selectiveLogic')!=='off',selectiveLogic:n('selectiveLogic')||0,
        enabled:checked('enabled'),disable:!checked('enabled'),constant:val('strategy')==='constant',priority:n('priority'),
        placement:val('placement'),depth:n('depth'),role:val('role'),outletName,probability:n('probability'),useProbability:true,
        scanDepth:val('scanDepth')===''?null:n('scanDepth'),caseSensitive:nullable('caseSensitive'),wholeWords:nullable('wholeWords'),
        useGroupScoring:nullable('useGroupScoring'),delayUntilRecursion:n('delayUntilRecursion'),excludeRecursion:checked('excludeRecursion'),
        noRecurse:checked('noRecurse'),ignoreBudget:checked('ignoreBudget'),group:val('group').trim(),groupWeight:n('groupWeight')||100,
        groupOverride:checked('groupOverride'),delay:n('delay'),sticky:n('sticky'),cooldown:n('cooldown'),
        matchSources:core.sources.filter(s=>checked('source-'+s)),triggers:core.triggers.filter(t=>checked('trigger-'+t)),
        characterFilter:{names:list('filterNames'),tags:list('filterTags'),isExclude:checked('filterExclude')}};
      delete next.exclude_recursion;
      delete next.prevent_recursion;
      delete next.preventRecursion;
      if (entry && p.legacy && p.slot===next.placement && p.depth===next.depth && p.role===next.role) delete next.placement;
      task(event.submitter,async()=>{
        const current=find(book.id);
        if (!current) throw Error('世界书已被删除');
        const entries=entry&&!duplicate?current.entries.map(row=>row.id===entry.id?next:row):[...current.entries,next];
        await saveBook({...current,entries});
        if (!entry||duplicate) browse={id:book.id,query:'',category:'',state:'',order:'',page:Math.floor((entries.length-1)/12)};
        editor(book.id);
        showToast('条目已保存');
      });
    });
  }

  function moveEntry(book,entry) {
    const targets = visible().filter(b=>b.id!==book.id&&scope()?.lorebookIds?.includes(b.id));
    if (!targets.length) {showToast('请先新建或导入目标世界书','info');return;}
    const root=open('<h2>跨书移动或复制</h2><p>'+esc(titleOf(entry))+'</p><form>'+
      select('目标世界书','target',Object.fromEntries(targets.map(b=>[b.id,b.name])),targets[0].id)+
      '<div class="lore-actions">'+action('cancel','返回')+'<button type="submit" value="copy" class="text-btn">复制</button><button type="submit" value="move" class="summary-action-btn">移动</button></div></form>');
    bindActions(root,{cancel:()=>editor(book.id)});
    root.querySelector('form').addEventListener('submit',event=>{
      event.preventDefault();
      const target=find(event.currentTarget.elements.target.value), move=event.submitter.value==='move';
      task(event.submitter,async()=>{
        if (!target) throw Error('目标世界书不存在');
        const nextTarget={...target,entries:[...target.entries,{...TavernCore.clone(entry),id:newId()}]};
        if (move) {
          const nextBook={...book,entries:book.entries.filter(e=>e.id!==entry.id)};
          await db.transaction('rw',db.lorebooks,()=>db.lorebooks.bulkPut([nextTarget,nextBook]));
          tavernState.lorebooks=tavernState.lorebooks.map(b=>b.id===nextBook.id?nextBook:b.id===nextTarget.id?nextTarget:b);
        } else await saveBook(nextTarget);
        editor(book.id);
        showToast(move?'条目已移动':'条目已复制');
      });
    });
  }

  return {library,openLibrary,editor,download,installCard};
})();
