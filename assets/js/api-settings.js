(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('./tavern-core.js'));else root.ApiSettings=factory(root.TavernCore);})(typeof globalThis!=='undefined'?globalThis:this,function(core){
 'use strict';const jobs=new Map();
 const types={openai:'OpenAI 兼容',responses:'OpenAI Responses',anthropic:'Anthropic 兼容',gemini:'Gemini 兼容'};
 const checks=new Map();
 function modelsURL(api){
  if(api.backend==='gemini')return core.endpoint(String(api.url||'').trim(),'gemini')+'/models';
  const address=new URL(core.endpoint(String(api.url||'').trim(),api.backend||'openai'));
  address.pathname=address.pathname.replace(/\/(chat\/completions|messages|responses)$/,'/models').replace(/\/api\/chat$/,'/api/tags').replace(/\/api\/v1\/generate$/,'/api/v1/model');
  return address.href;
 }
 function cancelQueries(){
  for(const controller of jobs.values())controller.abort();
  jobs.clear();
 }
 function modelNames(data){const a=Array.isArray(data)?data:Array.isArray(data?.data)?data.data:Array.isArray(data?.models)?data.models:data?.result?[data.result]:[];return [...new Set(a.map(x=>typeof x==='string'?x:x?.id||x?.name||x?.model).filter(x=>typeof x==='string'&&x.trim()).map(x=>x.trim().slice(0,200)))].slice(0,1000);}
 async function fetchModels(api,fetcher=fetch,signal){
  const headers={Accept:'application/json',...core.authHeaders(api)};
  const r=await fetcher(core.transportURL(api,modelsURL(api)),{method:'GET',headers,signal});
  if(!r.ok)throw Error(r.status===401||r.status===403?'认证失败，请检查 Key':r.status===404?'接口不提供模型列表，可直接手填模型':'模型查询失败：HTTP '+r.status);
  let data;try{data=await r.json();}catch{throw Error('模型列表响应不是有效 JSON，请检查接口地址；当前模型已保留');}
  if(api.backend==='gemini'&&Array.isArray(data?.models))data={...data,models:data.models.filter(m=>!Array.isArray(m?.supportedGenerationMethods)||m.supportedGenerationMethods.some(method=>['generateContent','streamGenerateContent'].includes(method)))};
  const rows=[...new Set(modelNames(data).map(m=>api.backend==='gemini'?m.replace(/^models\//,''):m))];
  if(!rows.length)throw Error('未返回可用的聊天模型，可直接手填模型名称');return rows;
 }
 const esc=v=>core.escapeHtml(v??'');const arg=v=>core.handlerArg(v);
 function commit(next){
  const before=GameState.settings;
  GameState.settings=next;
  try{if(saveToLocalStorage())return true;}catch{}
  GameState.settings=before;
  showToast('保存失败，请检查本机存储后重试','error');
  return false;
 }
 function connectionPreview(a){
  if(!a.url?.trim())return '填写服务根地址或完整聊天地址后，可在这里核对请求路径。';
  try {
   const model=a.backend==='gemini'&&!a.model?'MODEL':a.model;
   const path=url=>core.transportURL(a,url).split('?')[0];
   const chat=path(core.endpoint(a.url,a.backend,model));
   const list=path(modelsURL(a));
   const auth=(a.apiKey||a.key)?(a.backend==='gemini'?'x-goog-api-key':a.backend==='anthropic'?'x-api-key':'Bearer'):'未填 Key';
   return '聊天 POST '+chat+'\n模型 GET '+list+'\n'+auth+' · 路径预览省略查询参数';
  } catch(e){return e instanceof TypeError?'请填写完整的 HTTP 或 HTTPS 地址':e.message;}
 }
 function reflectModel(id){
  const a=(GameState.settings.apis||[]).find(x=>x.id===id);if(!a)return;
  const input=document.getElementById('api-model-input-'+id),picker=document.getElementById('api-model-select-'+id);
  if(input)input.value=a.model||'';
  if(picker)picker.value=modelNames(a.models||[]).includes(a.model)?a.model:'';
 }
 function change(id,field,value){
  if(field==='enabled'&&value===false){
   const api=GameState.settings.apis?.find(item=>item.id===id);
   if(!api||!confirm(impact(api,'停用')))return false;
  }
  return saveChanges(id,{[field]:value});
 }
 function saveChanges(id,changes){
  const allowed=['name','url','apiKey','model','backend','enabled','thinkingLevel','localRelay','allowUnmarkedEOF','idleTimeoutSeconds'];
  const next=core.clone(GameState.settings),a=(next.apis||[]).find(x=>x.id===id);if(!a)return false;
  const changed=new Set();
  for(let [field,value] of Object.entries(changes)){
   if(!allowed.includes(field))return false;
   if(field==='idleTimeoutSeconds'){value=Number(value);if(!Number.isFinite(value)||value<0||value>3600)return false;}
   if(field==='backend'&&!Object.hasOwn(types,value))return false;
   if(['enabled','localRelay','allowUnmarkedEOF'].includes(field)&&typeof value!=='boolean')return false;
   if(field==='thinkingLevel'&&!['default','minimal','low','medium','high'].includes(value))return false;
   if(['url','model','apiKey'].includes(field))value=String(value??'').trim();
   if(a[field]!==value)changed.add(field);
   a[field]=value;if(field==='apiKey')a.key=value;
  }
  const invalidate=['url','backend','apiKey','localRelay'].some(field=>changed.has(field));
  if(invalidate){a.models=[];a.lastSync=null;}
  if(!commit(next)){if(changed.has('model')&&!document.getElementById('api-save-status'))reflectModel(id);return false;}
  if(invalidate||changed.has('enabled')||changed.has('model'))checks.delete(id);
  if(invalidate){
   jobs.get(id)?.abort();jobs.delete(id);queryState(id,false);
   const picker=document.getElementById('api-model-select-'+id),status=document.getElementById('sync-status-'+id);
   if(picker){picker.innerHTML='<option value="">连接配置已更新，请重新查询</option>';picker.disabled=true;}
   if(status)status.textContent='连接配置已更新，请重新查询模型；当前模型已保留。';
  }
  if(Object.hasOwn(changes,'model'))reflectModel(id);
  const preview=document.getElementById('api-preview-'+id);
  if(preview)preview.textContent=connectionPreview(a);
  if(changed.has('enabled')||changed.has('backend')){
   cancelQueries();render(id);
  }
  return true;
 }
 function pickModel(id,model){const a=(GameState.settings.apis||[]).find(x=>x.id===id);if(!a||!modelNames(a.models||[]).includes(model))return false;return change(id,'model',model);}
 function select(id){
  const api=(GameState.settings.apis||[]).find(item=>item.id===id);
  if(!api||api.enabled===false){showToast('请先启用此接口','info');return;}
  if(problem(api)){showToast(problem(api),'error');return;}
  if(commit({...GameState.settings,activeApi:id})){cancelQueries();render();showToast('主聊天默认接口已保存到本机','success');}
 }
 function add(){
  const next=core.clone(GameState.settings);
  next.apis=next.apis||[];
  const api={id:'api-'+crypto.randomUUID(),name:'新接口',url:'',apiKey:'',key:'',model:'',backend:'openai',enabled:true,models:[]};
  next.apis.push(api);
  if(!next.activeApi)next.activeApi=api.id;
  if(commit(next))edit(api.id);
 }
 function impact(api,action){
  const settings=GameState.settings, notes=[];
  if(core.apiFor(settings)?.id===api.id){
   const fallback=settings.apis.find(item=>item.id!==api.id&&item.enabled!==false);
   notes.push(fallback?'主聊天将改用「'+(fallback.name||fallback.id)+'」。':'主聊天将没有可用接口。');
  }
  if(settings.activeSecondaryApi===api.id)notes.push('辅助聊天使用此接口。');
  for(const [key,label] of [['map','地图交谈'],['residence','驻地行动']])if(settings.sceneDialogue?.[key]===api.id)notes.push(label+'需重新选择接口。');
  if(typeof tavernState!=='undefined')for(const preset of tavernState.presets||[]){
   if(core.presetOptions(preset).apiId===api.id)notes.push('预设「'+preset.name+'」需重新选择接口。');
  }
  return [action+'接口「'+(api.name||api.id)+'」？',...notes].join('\n');
 }
 function remove(id){
  const next=core.clone(GameState.settings),api=next.apis.find(item=>item.id===id);
  if(!api||!confirm(impact(api,'删除')))return;
  next.apis=next.apis.filter(item=>item.id!==id);
  if(next.activeApi===id)next.activeApi=next.apis.find(item=>item.enabled!==false)?.id||null;
  if(next.activeSecondaryApi===id)next.activeSecondaryApi=null;
  if(commit(next)){checks.delete(id);back();}
 }
 function validate(id){const a=(GameState.settings.apis||[]).find(x=>x.id===id);try{if(!a)throw Error('接口不存在');core.transportURL(a,core.endpoint(a.url,a.backend,a.model));if(!a.model?.trim()&&a.backend!=='kobold')throw Error('请填写或选择模型');if(!saveToLocalStorage())return;showToast('配置已保存，地址格式正确；模型服务连通性以实际请求为准','success');}catch(e){showToast(e.message,'error');}}
 function queryState(id,busy){const button=document.getElementById('api-model-query-'+id),status=document.getElementById('sync-status-'+id);if(button){button.disabled=busy;button.textContent=busy?'查询中…':'查询模型';}status?.setAttribute?.('aria-busy',String(busy));}
 async function sync(id){
  const a=(GameState.settings.apis||[]).find(x=>x.id===id);if(!a)return;
  const message=text=>{const node=document.getElementById('sync-status-'+id);if(node)node.textContent=text;};
  if(!String(a.url||'').trim()){message('请先填写接口地址，再查询模型。');return;}
  jobs.get(id)?.abort();const ctl=new AbortController(),url=a.url,backend=a.backend,key=a.apiKey||a.key,relay=!!a.localRelay;
  jobs.set(id,ctl);message('正在查询模型…');queryState(id,true);const timeout=setTimeout(()=>ctl.abort(),15000);
  try{
   const models=await fetchModels(core.clone(a),fetch,ctl.signal),next=core.clone(GameState.settings),current=(next.apis||[]).find(x=>x.id===id);
   if(ctl.signal.aborted||jobs.get(id)!==ctl||!current||current.url!==url||current.backend!==backend||(current.apiKey||current.key)!==key||!!current.localRelay!==relay)return;
   current.models=models;current.lastSync=Date.now();if(!current.model)current.model=models[0];
   if(commit(next)){
    const picker=document.getElementById('api-model-select-'+id);
    if(picker?.isConnected){
     picker.innerHTML=optionsHTML(current);picker.disabled=false;
     if(document.activeElement!==document.getElementById('api-model-input-'+id))reflectModel(id);
     message(modelStatus(current));
     const preview=document.getElementById('api-preview-'+id);
     if(preview)preview.textContent=connectionPreview(current);
    }else {jobs.delete(id);render(id);}
    showToast('已同步 '+models.length+' 个模型，请在下拉列表中选择','success');
   }
   else message('模型列表未能保存，请检查浏览器存储；原配置已保留。');
  }catch(e){if(jobs.get(id)===ctl)message(ctl.signal.aborted?'查询已取消或超时；当前模型已保留':e instanceof TypeError?'无法查询：请检查地址、网络及服务端 CORS；当前模型已保留':e.message);}
  finally{clearTimeout(timeout);if(jobs.get(id)===ctl){jobs.delete(id);queryState(id,false);}}
 }
 function streamSettings(api) {
   if (!['openai','ollama'].includes(api.backend || 'openai')) return '';
   return `<label class="core-check"><input type="checkbox" data-field="allowUnmarkedEOF" ${api.allowUnmarkedEOF === true ? 'checked' : ''}>接受无结束标记的流式回复</label>
     <p class="wiring-help">仅在此渠道从不发送结束标记时开启。提前关闭的连接可能被当作完整正文。</p>`;
 }
 function optionsHTML(api){
  const models=modelNames(api.models);
  return `<option value="" ${models.includes(api.model)?'':'selected'} disabled>${models.length?'请选择渠道返回的模型':'请先查询模型列表'}</option>`+
    models.map(name=>`<option value="${esc(name)}" ${api.model===name?'selected':''}>${esc(name)}</option>`).join('');
 }
 function modelStatus(api){
  const models=modelNames(api.models);
  if(!models.length)return '只获取模型列表，不发送聊天。若渠道不提供列表，可直接手填。';
  return '已保存 '+models.length+' 个模型，可直接下拉选择。'+(api.model&&!models.includes(api.model)?' 当前手填模型已保留。':'');
 }
 function problem(api){
  if(!api.url?.trim())return '请填写 Base URL';
  if(!api.model?.trim()&&api.backend!=='kobold')return '请填写或选择模型';
  try{core.connection({apis:[{...api,enabled:true}]});return '';}
  catch(error){return error.message;}
 }
 function routeNotice(){
  if(GameState.phase!=='game'||typeof tavernState==='undefined')return '';
  const input=document.getElementById('tavern-input');
  const target=input?.sceneDraft||input?.retryTarget;
  const preset=TavernWiring.presetFor(getActiveChat(),tavernState.presets,tavernState.tavernSettings);
  const options=core.presetOptions(preset);
  const scene=target&&typeof SceneDialogue!=='undefined'&&SceneDialogue.enabled()&&GameState.settings.sceneDialogue?.[target.source];
  if(!scene&&!options.apiId&&!options.model)return '';
  const source=scene?(target.source==='map'?'地图交谈':'驻地行动'):'预设「'+(preset.name||'当前预设')+'」';
  let message;
  try{
   if(scene)SceneDialogue.route(options,{target});
   const {api,model}=core.connection(GameState.settings,options);
   const current=core.apiFor(GameState.settings);
   if(current?.id===api.id&&model===core.modelFor(current))return '';
   message='本次使用 '+(api.name||'未命名')+' · '+model+'，由'+source+'指定。';
  }catch(error){message=source+' · '+error.message;}
  const destination=scene?'depth':'presets';
  return `<div class="core-notice">${esc(message)} <button onclick="switchSettingsTab('${destination}')">${scene?'场景设置':'预设管理'}</button></div>`;
 }
 function checkLabel(api){
  return checks.get(api.id)||'尚未测试';
 }
 function recordTest(api,result){
  const current=GameState.settings.apis?.find(item=>item.id===api.id);
  if(!current||['url','backend','apiKey','key','model','localRelay','enabled'].some(key=>current[key]!==api[key]))return;
  const clock=new Date().toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'});
  checks.set(api.id,clock+' · '+result);
  document.querySelectorAll('[data-probe-status]').forEach(node=>{
   if(node.dataset.probeStatus===api.id)node.textContent=checkLabel(api);
  });
 }
 function actions(api){
  const id=arg(api.id),issue=problem(api),legacy=!Object.hasOwn(types,api.backend||'openai');
  if(legacy)return '<small>旧配置 · 仅保留原绑定</small>';
  return `<div class="core-actions">
   <button data-edit-id="${esc(api.id)}" ${issue?'data-repair':''} onclick="ApiSettings.edit(${id})">${issue?'继续配置':'编辑接口'}</button>
   ${api.enabled!==false&&api.id!==GameState.settings.activeApi?`<button ${issue?'disabled':''} onclick="ApiSettings.select(${id})">设为默认</button>`:''}
   ${api.enabled!==false&&!issue?`<button onclick="ModelProbeUI.openApi(${id})">路由测试</button>`:''}
  </div>`;
 }
 function listHTML(apis){
  const current=core.apiFor(GameState.settings);
  const addButton='<button class="core-primary" onclick="ApiSettings.add()">＋ 添加接口</button>';
  const hero=current?`<div class="core-kicker">${current.id===GameState.settings.activeApi?'主聊天默认':'主聊天 · 回退接口'}</div>
   <h4>${esc(current.model||'待选择模型')}</h4><p>${esc(current.name||'未命名')} · ${esc(types[current.backend||'openai']||'旧配置')}</p>
   <p data-probe-status="${esc(current.id)}">${esc(problem(current)||checkLabel(current))}</p>${actions(current)}`:
   `<div class="core-kicker">主聊天默认</div><h4>${apis.length?'暂无启用的接口':'尚未添加接口'}</h4><p>可以先离线创建角色。连接模型后即可推演新剧情。</p><div class="core-actions">${addButton}</div>`;
  const rows=apis.filter(api=>api!==current).map(api=>`<article class="core-row"><div><h4>${esc(api.name||'未命名')}</h4>
    <p>${esc(types[api.backend||'openai']||'旧配置')} · ${esc(api.model||'待选择模型')}</p>
    <small data-probe-status="${esc(api.id)}">${esc(api.enabled===false?'已停用':problem(api)||checkLabel(api))}</small></div>${actions(api)}</article>`).join('');
  return `<div class="core-hero" id="connection-heading" tabindex="-1">${hero}</div>${routeNotice()}
    ${current?`<div class="core-row core-list-heading"><h4>其他接口</h4>${addButton}</div>`:''}${rows}`;
 }
 function edit(id){
  const host=document.getElementById('api-cards-container');if(!host)return;
  const body=document.getElementById('settings-body');
  if(body)host.listScroll=body.scrollTop;
  host.editingId=id;
  cancelQueries();render(id);
  if(body)body.scrollTop=0;
  host.querySelector?.('[data-field="url"]')?.focus({preventScroll:true});
 }
 function back(){
  const host=document.getElementById('api-cards-container');if(!host)return;
  if(!canLeave())return;
  cancelQueries();render();
  const body=document.getElementById('settings-body');
  if(body)body.scrollTop=host.listScroll||0;
  const trigger=Array.from(host.querySelectorAll('[data-edit-id]')).find(node=>node.dataset.editId===host.editingId);
  (trigger||document.getElementById('connection-heading'))?.focus({preventScroll:true});
 }
 function canLeave(){
  const active=document.activeElement;
  if(active?.matches('#api-cards-container input[data-field]'))active.blur();
  const status=document.getElementById('api-save-status');
  if(!status?.dataset?.failed)return true;
  if(!confirm('有修改未保存，放弃这些修改并离开？'))return false;
  delete status.dataset.failed;
  return true;
 }
 function editorHTML(api){
  const id=esc(api.id),call=arg(api.id),busy=jobs.has(api.id),type=api.backend||'openai';
  return `<section class="core-editor" data-api-id="${id}">
   <div class="core-row"><div><h4>编辑接口</h4><small id="api-save-status" role="status">完成输入后自动保存到本机</small></div><button onclick="ApiSettings.back()">返回列表</button></div>
   <label class="core-field">接口名称<input data-field="name" value="${esc(api.name)}" placeholder="给这条连接起个名字"></label>
   <div class="core-url"><label for="api-url-${id}">Base URL</label><div class="core-types" role="group" aria-label="接口类型">
    ${Object.entries(types).map(([key,label])=>`<button type="button" data-backend="${key}" aria-pressed="${type===key}">${label}</button>`).join('')}
   </div></div>
   <input id="api-url-${id}" data-field="url" type="url" autocomplete="off" spellcheck="false" placeholder="https://服务地址/${type==='gemini'?'v1beta':'v1'}" value="${esc(api.url)}">
   <label class="core-field">API Key<input type="password" autocomplete="off" data-field="apiKey" placeholder="按服务要求填写" value="${esc(api.apiKey||api.key||'')}"></label>
   <div class="core-model"><label class="core-field">可用模型<select id="api-model-select-${id}" data-field="model" aria-label="选择可用模型" ${api.models?.length?'':'disabled'}>${optionsHTML(api)}</select></label>
    <button id="api-model-query-${id}" data-requires-save ${busy?'disabled':''} onclick="ApiSettings.sync(${call})">${busy?'查询中…':'查询模型'}</button></div>
   <p role="status" id="sync-status-${id}" aria-busy="${busy}">${busy?'正在查询模型…':modelStatus(api)}</p>
   <label class="core-field">当前模型标识（可手填）<input id="api-model-input-${id}" data-field="model" value="${esc(api.model)}" placeholder="填写服务商给出的模型标识"></label>
   <details><summary>高级设置与请求路径</summary>
     <p id="api-preview-${id}" class="api-preview" aria-live="polite">${esc(connectionPreview(api))}</p>
     <label class="core-field">无数据等待时限（秒，0 表示手动停止）<input data-field="idleTimeoutSeconds" type="number" min="0" max="3600" value="${esc(api.idleTimeoutSeconds??300)}"></label>
     ${streamSettings(api)}${geminiSettings(api)}
   </details>
   <div class="core-actions"><button class="core-primary" onclick="ApiSettings.back()">完成</button>
     <button data-requires-save ${api.enabled===false?'disabled':''} onclick="ModelProbeUI.openApi(${call})">路由测试</button>
     ${api.id!==GameState.settings.activeApi?`<button data-requires-save ${api.enabled===false?'disabled':''} onclick="ApiSettings.select(${call})">设为默认</button>`:''}
     <small data-probe-status="${id}">${esc(checkLabel(api))}</small></div>
   <div class="core-row"><label class="core-check"><input type="checkbox" data-field="enabled" ${api.enabled===false?'':'checked'}>启用接口</label>
     <button data-requires-save class="core-danger" onclick="ApiSettings.remove(${call})">删除接口</button></div>
  </section>`;
 }
 function render(openId){
  const host=document.getElementById('api-cards-container');if(!host)return;
  const apis=GameState.settings.apis||[];
  const api=apis.find(item=>item.id===openId&&Object.hasOwn(types,item.backend||'openai'));
  host.innerHTML=api?editorHTML(api):listHTML(apis);
  host.onchange=host.onclick=null;
  if(!api)return;
  const pending={};
  function save(){
   const ok=saveChanges(api.id,pending);
   const status=document.getElementById('api-save-status');
   if(!status)return;
   if(!ok){
    if(jobs.has(api.id)){
     cancelQueries();queryState(api.id,false);
     document.getElementById('sync-status-'+api.id).textContent='查询已取消，请先保存修改。';
    }
    host.querySelectorAll('[data-requires-save]:enabled').forEach(button=>{
     button.dataset.blocked='true';button.disabled=true;
    });
    status.dataset.failed='true';
    status.textContent=host.querySelector('[data-field="idleTimeoutSeconds"]:invalid')?'等待时限需在 0 到 3600 秒之间。':'保存失败，原设置仍然生效。';
    const retry=document.createElement('button');retry.textContent='重试保存';
    retry.onclick=save;
    status.appendChild(retry);return;
   }
   host.querySelectorAll('[data-blocked]').forEach(button=>{button.disabled=false;delete button.dataset.blocked;});
   delete status.dataset.failed;status.textContent='已保存到本机';
   const info=host.querySelector('[data-probe-status]');if(info)info.textContent=checkLabel(api);
   if(pending.backend)host.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
   Object.keys(pending).forEach(field=>delete pending[field]);
  }
  host.onchange=event=>{
   const control=event.target,field=control.dataset.field;
   if(!field)return;
   if(field==='enabled'&&!control.checked&&!confirm(impact(api,'停用'))){control.checked=true;return;}
   pending[field]=control.type==='checkbox'?control.checked:control.value;
   save();
  };
  host.onclick=event=>{
   const type=event.target.dataset.backend;
   if(!type||type===(pending.backend||api.backend||'openai'))return;
   pending.backend=type;
   host.querySelectorAll('[data-backend]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.backend===type)));
   save();
  };
 }
 function geminiSettings(api){
  if(api.backend!=='gemini')return '';
  const levels=[['default','模型默认'],['low','低'],['medium','中'],['high','高'],['minimal','极低（仅部分模型支持）']];
  return `<label class="core-check"><input type="checkbox" data-field="localRelay" ${api.localRelay?'checked':''}>本机反代同源通道（localhost:8080）</label>
    <p>反代未允许跨域时开启。页面需由 node tools/serve.cjs 启动。</p>
    <label class="core-field">Gemini 思考级别<select data-field="thinkingLevel">
     ${levels.map(([value,label])=>`<option value="${value}" ${(api.thinkingLevel||'default')===value?'selected':''}>${label}</option>`).join('')}
    </select></label><p>地址填反代根地址或 /v1beta，系统自动补齐原生端点。Gemini 2.5 请选择模型默认。</p>`;
 }
 function backup(body){
  body.innerHTML=`<div class="core-hero"><div class="core-kicker">本地存档</div><h4>保存与迁移</h4>
    <p>进度文件包含角色与聊天记录，不含接口密钥。导入 JSON 后，在存档管理中加载。</p>
    <div class="core-actions"><button class="core-primary" onclick="ApiSettings.exportProgress()">导出当前进度</button>
      <button onclick="document.getElementById('core-import').click()">导入存档</button>
      <input type="file" id="core-import" accept=".json" hidden onchange="if(this.files[0])importSave(this.files[0]);this.value=''">
      <button onclick="openSaveManager()">管理与加载</button></div></div>
    <details><summary>Discord 云备份</summary><p>使用自己的 Webhook 上传聊天与角色档案，不含接口密钥。</p>
      <label class="core-field">Webhook 地址<input id="discord-webhook-input" type="password" autocomplete="off" placeholder="https://discord.com/api/webhooks/…"></label>
      <div class="core-actions"><button onclick="saveDiscordConfig()">保存地址</button><button data-cloud="upload">备份到云端</button>
        <button data-cloud="restore">从云端恢复</button><button onclick="restoreFromLocal()">恢复上次备份副本</button></div></details>
    <details><summary>接口配置备份 · 仅限本机</summary><p>含 API 密钥，仅保存在当前浏览器，不随存档上传。</p>
      <div class="core-actions"><button onclick="if(confirm('将接口配置和密钥备份到本机？已有配置副本将被替换。'))backupApiConfig()">备份配置</button>
        <button data-restore-api>恢复配置</button></div></details>`;
  const input=body.querySelector('#discord-webhook-input');
  input.value=GameState.settings.discordWebhook||'';
  body.querySelectorAll('[data-cloud]').forEach(button=>button.onclick=()=>{
   if(input.value.trim()!==(GameState.settings.discordWebhook||'')){showToast('请先保存修改后的地址','info');return;}
   if(button.dataset.cloud==='restore')restoreFromCloud();
   else if(confirm('将角色档案和聊天记录上传到已保存的 Discord Webhook？不含接口密钥。'))syncToCloud();
  });
  body.querySelector('[data-restore-api]').onclick=()=>{
   if(input.value.trim()!==(GameState.settings.discordWebhook||'')){showToast('请先保存修改后的地址','info');return;}
   if(confirm('用本机副本覆盖当前接口、密钥和默认接口？游戏进度保持不变。')){checks.clear();restoreApiConfig();}
  };
 }
 function exportProgress(){try{const data=buildGameSnapshot(),url=URL.createObjectURL(new Blob([SaveManager.serialize(data)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='doupo-save-'+Date.now()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(e){showToast('无法导出：'+e.message,'error');}}
 return {modelsURL,modelNames,fetchModels,commit,change,pickModel,select,add,remove,validate,sync,render,backup,exportProgress,edit,back,canLeave,cancelQueries,recordTest};
});
