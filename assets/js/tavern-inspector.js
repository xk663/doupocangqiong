/* Both inspectors use the normal turn assembler. Never submit the draft. */
var TavernInspector=(()=>{
 const esc=v=>escapeHtml(String(v??''));
 const names={'disabled':'条目已关闭','no-match':'关键词／副关键词未满足','budget':'命中但超出世界书预算','included':'已进入请求','preset-disabled':'已激活，但插入位置未进入请求','matched':'已命中','generation':'本次生成类型未启用','character':'角色或标签条件未满足','delay':'聊天消息还不够','cooldown':'冷却中','recursion':'递归阶段未满足','decorator':'装饰器阻止激活','empty':'正文为空','invalid-regex':'关键词正则无效','group':'包含组未选中','probability':'本轮概率未通过'};
 const statusName = status => names[status] || status;
 async function inspectPreset(preset){
  try{
   const input=document.getElementById('tavern-input')?.value||'';
   const prepared=await TurnRuntime.previewRequest(input,preset);
   show(prepared,preset?'草稿请求预览（未保存、未发送）':'下次请求预览（未发送）');
  }catch(e){showToast('无法组装预览：'+e.message,'error');}
 }
 function recent(){
  const p=tavernState.lastRequestInspection;
  return p?.chatId && p.chatId===getActiveChat()?.id && p.lifeId===GameState.player.lifeId ? p : null;
 }
 function show(p,title){
  showModal(`<div class="request-inspector"><h2>${esc(title)}</h2><p>玩家：${esc(p.selection.userName)} · 预设：${esc(p.selection.preset.name||'默认')}</p><p>已选世界书 ${p.selection.books.length} 本 · 注入 ${p.selection.trace.filter(x=>x.status==='included').length} 条 · 世界书约 ${p.selection.used??0} / ${p.selection.options?.budget??0} tokens · 整体估算 ${p.result.estimatedTokens} tokens · 裁去历史 ${p.result.removedMessages} 条</p><p>Token 为估算。预览不生成骰池，概率条目也可能随推演变化。</p><details><summary>实际请求参数与兼容报告</summary><pre>${esc(JSON.stringify(p.parameterReport||{},null,2))}</pre><p>以下为发送体，不含密钥或认证头。</p><pre>${esc(JSON.stringify(p.wire||{},null,2))}</pre></details><details open><summary>世界书选择与命中记录</summary><p>当前参与：${p.selection.books.map(b=>esc(b.name)).join('、')||'无'}</p><p>未参与：${p.selection.inactiveBooks.map(b=>esc(b.name)).join('、')||'无'}</p>${p.selection.missingIds.length?'<p>存在失效的世界书绑定，请重新选择。</p>':''}<div class="request-trace">${p.selection.trace.map(t=>`<div><strong>${esc(t.bookName)} · ${esc(t.label)}</strong><span>${names[t.status]||esc(t.status)}${t.depth?' · 递归 '+t.depth:' '}</span></div>`).join('')||'<p>没有参与扫描的条目。请先在世界书管理中启用。</p>'}</div></details><details><summary>最终 messages 正文（仅本地查看）</summary><pre>${esc(JSON.stringify(p.result.messages,null,2))}</pre></details></div>`);
  const budget=p.result.budget, draft=p.result.macroDraft;
  const anchor=typeof document!=='undefined' && document.querySelector('.request-inspector details');
  if(anchor && budget){
    const details=document.createElement('div');
    const lines=[`上下文 ${budget.maxContext} · 回复预留 ${budget.reserve} · 召回 ${budget.memoryCost} · 工具 ${budget.toolCost} · 余量 ${budget.available}`];
    if(budget.compacted?.length)lines.push('已精简：'+budget.compacted.join('、'));
    if(budget.memoryTrace.length)lines.push('召回：'+budget.memoryTrace.map(row=>`${row.kind} ${row.start}–${row.end} 楼`).join('、'));
    if(draft?.changes.length)lines.push('拟更新：'+draft.changes.map(row=>row.name+'（'+(row.scope==='shared'?'共享':'会话')+' · '+row.source+'）').join('、'));
    if(draft?.warnings.length)lines.push(draft.warnings.join('；'));
    if(p.toolTrace?.length)lines.push('调用：'+p.toolTrace.join(' → '));
    for(const line of lines){const item=document.createElement('p');item.textContent=line;details.append(item);}
    anchor.before(details);
  }
 }
 function last(){
  const p=recent();
  if(!p){showToast('当前会话尚无请求记录','info');return;}
  show(p,'最近一次推演请求');
 }
 return {inspect:()=>inspectPreset(),inspectPreset,recent,last,show,statusName};
})();
