/* Request inspection stays in memory; never stores keys or makes network calls. */
var TavernInspector=(()=>{
 const esc=v=>escapeHtml(String(v??''));
 async function inspect(){
  try{const chat=getActiveChat()||{},input=document.getElementById('tavern-input')?.value||'';
   const prepared=await TavernWiring.prepared(prepareTavernRequest,[chat,input,chat.messages||[],true],regexScripts);
   show(prepared,'下次请求预览（未发送）');
  }catch(e){showToast('无法组装预览：'+e.message,'error');}
 }
 async function inspectPreset(preset){try{const chat=getActiveChat()||{},input=document.getElementById('tavern-input')?.value||'';show(await TavernWiring.prepared(prepareTavernRequest,[chat,input,chat.messages||[],true,undefined,'normal',preset],regexScripts),'草稿请求预览（未保存、未发送）');}catch(e){showToast('无法组装预览：'+e.message,'error');}}
 function show(p,title){const names={'disabled':'条目已关闭','no-match':'关键词／副关键词未满足','budget':'命中但超出世界书预算','included':'已进入请求','preset-disabled':'已激活，但插入位置未进入请求','matched':'已命中','generation':'本次生成类型未启用','character':'角色或标签条件未满足','delay':'聊天消息还不够','cooldown':'冷却中','recursion':'递归阶段未满足','decorator':'装饰器阻止激活','empty':'正文为空','invalid-regex':'关键词正则无效','group':'包含组未选中','probability':'本轮概率未通过'};
  showModal(`<div class="request-inspector"><h2>${esc(title)}</h2><p>玩家：${esc(p.selection.userName)} · 预设：${esc(p.selection.preset.name||'默认')}</p><p>已选世界书 ${p.selection.books.length} 本 · 注入 ${p.selection.trace.filter(x=>x.status==='included').length} 条 · 世界书约 ${p.selection.used??0} / ${p.selection.options?.budget??0} tokens · 整体估算 ${p.result.estimatedTokens} tokens · 裁去历史 ${p.result.removedMessages} 条</p><p>Token 为估算。预览不生成随机骰池；实际请求还会加入本轮骰池。</p><details><summary>实际请求参数与兼容报告</summary><pre>${esc(JSON.stringify(p.parameterReport||{},null,2))}</pre><p>以下为发送体，不含密钥或认证头。</p><pre>${esc(JSON.stringify(p.wire||{},null,2))}</pre></details><details open><summary>世界书选择与命中记录</summary><p>当前参与：${p.selection.books.map(b=>esc(b.name)).join('、')||'无'}</p><p>未参与：${p.selection.inactiveBooks.map(b=>esc(b.name)).join('、')||'无'}</p>${p.selection.missingIds.length?'<p>存在失效的世界书绑定，请重新选择。</p>':''}<div class="request-trace">${p.selection.trace.map(t=>`<div><strong>${esc(t.bookName)} · ${esc(t.label)}</strong><span>${names[t.status]||esc(t.status)}${t.depth?' · 递归 '+t.depth:' '}</span></div>`).join('')||'<p>没有参与扫描的条目。请先在世界书管理中启用。</p>'}</div></details><details><summary>最终 messages 正文（仅本地查看）</summary><pre>${esc(JSON.stringify(p.result.messages,null,2))}</pre></details></div>`);
 }
 function last(){const p=tavernState.lastRequestInspection;if(!p||p.chatId!==tavernState.activeChatId){showToast('当前会话尚无请求记录','info');return;}show(p,'最近一次实际请求');}
 return {inspect,inspectPreset,last,show};
})();
