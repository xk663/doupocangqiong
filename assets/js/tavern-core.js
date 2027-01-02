/* Shared, framework-free chat logic. Also importable by the Node regression suite. */
(function(root, factory) {
  var api = factory(typeof module === 'object' && module.exports ? require('./preset-core.js') : root.PresetCore,typeof module === 'object' && module.exports ? require('./model-route-core.js') : root.ModelRouteCore,typeof module === 'object' && module.exports ? require('./model-profile-core.js') : root.ModelResponseProfile,typeof module === 'object' && module.exports ? require('./lorebook-core.js') : root.LorebookCore);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.TavernCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function(PresetCore,ModelRouteCore,ModelResponseProfile,LorebookCore) {
  'use strict';
  const variableRules = typeof module==='object' && module.exports ? require('./story-macros.js') : globalThis.StoryMacros;
  var blocked = new Set(['__proto__', 'prototype', 'constructor']);
  var secrets = /^(api_?key|key|authorization|access_?token|refresh_?token|token|password|secret|discordWebhook|discordAuthCode)$/i;
  function credentialParam(name) {
    return /^(?:key|api[_-]?key|token|access[_-]?token|refresh[_-]?token|client[_-]?secret|x-amz-signature|auth(?:orization)?|secret|signature|sig|x-api-key|x-goog-api-key)$/i.test(name);
  }
  function cleanAddress(value) {
    try {
      const url = new URL(value);
      const sensitive = [...url.searchParams.keys()].filter(credentialParam);
      if (!sensitive.length && !url.password && !url.username) return value;
      sensitive.forEach(k => url.searchParams.delete(k));
      url.password = ''; url.username = '';
      return url.href;
    } catch { return value; }
  }
  function clone(value, redact) {
    if (Array.isArray(value)) return value.map(function(v) { return clone(v, redact); });
    if (!value || typeof value !== 'object') return value;
    var out = {};
    Object.keys(value).forEach(function(k) {
      if (!blocked.has(k) && !(redact && secrets.test(k))) out[k] = redact && /^(?:url|endpoint|baseurl|base_url)$/i.test(k) && typeof value[k] === 'string' ? cleanAddress(value[k]) : clone(value[k], redact);
    });
    return out;
  }
  // Some starting spots include their region. Keep the stored address intact.
  function placeLabel(location,spot) {
    return [location,spot].filter(Boolean).join(' · ').split(' · ')
      .filter((part,index,parts)=>part && part!==parts[index-1]).join(' · ');
  }
  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function(c) {
      return {'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c];
    });
  }
  // For legacy inline handlers inside a double-quoted HTML attribute.
  function handlerArg(value) { return escapeHtml(JSON.stringify(String(value))); }
  function estimateTokens(text) {
    var value = String(text || '');
    var cjk = (value.match(/[\u2e80-\u9fff\uf900-\ufaff]/g) || []).length;
    return Math.ceil(cjk * 1.5 + (value.length - cjk) / 3) + 4;
  }
  function geminiBase(base) {
    var url=new URL(base);
    if(!/^https?:$/.test(url.protocol)||url.username||url.password)throw new Error('接口地址必须使用 HTTP 或 HTTPS');
    if([...url.searchParams.keys()].some(function(k){return k!=='alt';}))throw new Error('Gemini 地址不要附带查询参数，密钥请填写在 Key 栏');
    var path=url.pathname.replace(/\/+$/,'').replace(/\/models\/[^/]+:(?:streamGenerateContent|generateContent)$/,'').replace(/\/models$/,'');
    if(/\/v1$/.test(path))path=path.replace(/\/v1$/,'/v1beta');
    else if(!/\/v1beta$/.test(path))path+='/v1beta';
    url.pathname=path;url.search='';url.hash='';return url.href.replace(/\/$/,'');
  }
  function endpoint(base, backend, model, stream) {
    if (backend && !['openai','responses','anthropic','gemini','ollama','kobold'].includes(backend)) throw Error('不支持的接口类型，请检查配置');
    if(cleanAddress(base)!==base)throw Error('接口地址含认证信息，请将密钥移到 Key 栏');
    if(backend==='gemini'){
      var prefix=geminiBase(base);if(!model)return prefix;
      model=String(model).replace(/^models\//,'');
      if(!/^[A-Za-z0-9._-]+$/.test(model))throw new Error('Gemini 模型标识无效');
      return prefix+'/models/'+encodeURIComponent(model)+(stream?':streamGenerateContent?alt=sse':':generateContent');
    }
    var url = new URL(base);
    if (!/^https?:$/.test(url.protocol) || url.username || url.password) throw new Error('接口地址必须使用 HTTP 或 HTTPS');
    var suffix = {ollama:'/api/chat',kobold:'/api/v1/generate',responses:'/responses',anthropic:'/messages'}[backend] || '/chat/completions';
    var path = url.pathname.replace(/\/+$/, '');
    if (!['ollama','kobold'].includes(backend)) {
      path = path.replace(/\/(?:chat\/completions|messages|responses|models)$/,'');
      if (!path && (backend === 'anthropic' || backend === 'responses')) path = '/v1';
    }
    // A pasted listing URL and a chat URL should select the same API prefix.
    const listing = backend === 'ollama' ? '/api/tags' : backend === 'kobold' ? '/api/v1/model' : '/models';
    if (path.endsWith(listing)) path = path.slice(0, -listing.length) + suffix;
    if (!path.endsWith(suffix)) {
      if (backend === 'ollama' || backend === 'kobold') path = path.replace(/\/(?:api(?:\/v1)?|v1)$/, '');
      path += suffix;
    }
    url.pathname = path;
    url.hash = '';
    return url.href;
  }
  function abortError() { var error = new Error('推演已阻断'); error.name = 'AbortError'; return error; }
  // Select the same channel and provider defaults for previews, preflight and transport.
  function apiFor(settings, options = {}) {
    const enabled = (settings.apis || []).filter(api => api && api.enabled !== false);
    if (options.apiId) return enabled.find(api => api.id === options.apiId) || null;
    const preferred = options.purpose === 'secondary' ? settings.activeSecondaryApi : settings.activeApi;
    return enabled.find(api => api.id === preferred) || enabled[0] || null;
  }
  function modelFor(api, options = {}) {
    const model = [options.model, api.model].find(value => typeof value === 'string' && value.trim());
    if (model) return model.trim();
    if (api.backend === 'gemini') return 'gemini-3.8-flash';
    if (api.backend === 'anthropic') return 'claude-sonnet-4-6';
    const url = String(api.url || '').toLowerCase();
    if (url.includes('deepseek')) return 'deepseek-chat';
    if (url.includes('anthropic') || url.includes('claude')) return 'claude-sonnet-4-6';
    return 'gpt-4o-mini';
  }
  function connection(settings, options = {}) {
    const api = apiFor(settings, options);
    if (!api) throw Error(options.apiId ? '指定接口已停用或移除，请检查预设或场景设置。' : '尚未配置可用接口，请添加并启用接口。');
    if (typeof api.url !== 'string' || !api.url.trim()) throw Error('尚未填写接口地址。');
    const model = modelFor(api, options);
    let address;
    try { address = endpoint(api.url, api.backend || 'openai', model, options.stream); }
    catch (error) {
      if (error instanceof TypeError) throw Error('接口地址无效，请填写完整的 HTTP 或 HTTPS 地址。');
      throw error;
    }
    transportURL(api, address);
    // Only require credentials where the destination is unambiguous. Local
    // servers and custom compatible gateways can accept anonymous requests.
    const host = new URL(address).hostname;
    if (['api.openai.com','api.deepseek.com','api.anthropic.com','generativelanguage.googleapis.com'].includes(host)
        && !String(api.apiKey || api.key || '').trim()) throw Error('尚未填写所选服务的 API Key。');
    return {api, model};
  }
  function authHeaders(api) {
    const key = String(api.apiKey || api.key || '').trim();
    if (api.backend === 'anthropic') return {'anthropic-version':'2023-06-01', ...(key ? {'x-api-key':key} : {})};
    if (!key) return {};
    return api.backend === 'gemini' ? {'x-goog-api-key':key} : {Authorization:'Bearer ' + key};
  }
  function httpHint(status) {
    if (status === 401 || status === 403) return '请检查 Key 和模型权限';
    if (status === 404 || status === 405) return '请核对聊天路径、接口类型和模型名';
    if (status === 429) return '请检查额度或稍后重试';
    if (status >= 500) return '请检查后端和上游模型服务';
    if (status === 400 || status === 422) return '请检查模型名及后端支持的请求参数';
    return '';
  }
  function transportURL(api,url){
    if(api.backend!=='gemini'||!api.localRelay)return url;
    var target=new URL(url);
    if(!['localhost','127.0.0.1'].includes(target.hostname)||target.port!=='8080'||target.protocol!=='http:'||!target.pathname.startsWith('/v1beta/'))throw new Error('本机通道仅支持 http://localhost:8080 的 Gemini 原生接口');
    return '/__gemini_proxy'+target.pathname+target.search;
  }
  function checkAbort(signal) { if (signal && signal.aborted) throw abortError(); }

  function evaluateLorebooks(text, books, options) {
    return LorebookCore.evaluate(String(text || ''), books || [], options || {}, estimateTokens);
  }
  function matchLorebooks(text, books, options) {
    return evaluateLorebooks(text, books, options).matches;
  }

  function promptPlan(options) {
    const literal=options.protectText || (text=>text);
    var preset = options.preset || {}, card = options.characterCard || {};
    var groups = Object.fromEntries(['before','after','examples-before','examples-after','an-top','an-bottom'].map(k=>[k,[]]));
    var outlets = new Map(), depthInjections = [];
    var ps=PresetCore ? PresetCore.settings(preset) : {}, generationType=options.generationType||'normal';
    function format(template,text,key){return text?String(template??key).split(key).join(text):'';}
    function body(rows) { return rows.map(r=>r.content).join('\n\n'); }
    function loreIds(rows) { return rows.map(r=>r.id).filter(Boolean); }
    var lore = (options.lorebookMatches || []).slice().sort((a,b)=>LorebookCore.priority(a.entry)-LorebookCore.priority(b.entry));
    lore.forEach(function(m) {
      var p = m.placement || LorebookCore.placement({...m.entry,position:m.position ?? m.entry.position});
      const loreText=m.content ?? m.entry.content;
      var content = (p.legacy?'[' + literal(m.bookName) + '] ':'') + (m.literal ? literal(loreText) : loreText);
      var id = m.bookId==null||m.entry.id==null?null:LorebookCore.identity(m.bookId,m.entry.id);
      if (p.slot === 'depth') {
        depthInjections.push({role:p.role,content,depth:p.depth,order:LorebookCore.priority(m.entry),loreIds:id?[id]:[],worldDepth:!p.legacy});
      } else if (p.slot === 'outlet') {
        var key = String(m.entry.outletName || '').trim();
        if (key) outlets.set(key,[{content,id},...(outlets.get(key)||[])]);
      } else groups[p.slot].push({content,id});
    });
    var an = options.authorNote;
    if (an?.active) {
      var note = [...groups['an-top'],{content:literal(an.content||'')},...groups['an-bottom']];
      var noteContent = body(note.filter(r=>r.content.trim()));
      if (noteContent) depthInjections.push({role:an.role,content:noteContent,depth:an.depth,order:100,loreIds:loreIds(note),worldDepth:true});
    }
    var aliases = {system_main:'main', system_nsfw:'nsfw', world_info_before:'worldInfoBefore', world_info_after:'worldInfoAfter', char_description:'charDescription', char_personality:'charPersonality', world_info:'worldInfo'};
    function id(v) { return aliases[v] || v; }
    var dynamic = {
      main:preset.prompt_main || '', nsfw:preset.prompt_nsfw || '', jailbreak:preset.jailbreak || '',
      worldInfoBefore:body(groups.before), worldInfoAfter:body(groups.after), worldInfo:body(groups.before.concat(groups.after)),
      charDescription:literal(card.description || ''), charPersonality:literal(card.personality || ''), scenario:literal(card.scenario || ''),
      personaDescription:literal(options.persona || ''), dialogueExamples:[body(groups['examples-before']),literal(card.mes_example || card.exampleDialogue || ''),body(groups['examples-after'])].filter(Boolean).join('\n\n'), chatHistory:null, userInput:null
    };
    var loreFormat = String(ps.wi_format||'').trim() ? ps.wi_format : '{0}';
    dynamic.worldInfoBefore=format(loreFormat,dynamic.worldInfoBefore,'{0}');
    dynamic.worldInfoAfter=format(loreFormat,dynamic.worldInfoAfter,'{0}');
    dynamic.worldInfo=format(loreFormat,dynamic.worldInfo,'{0}');
    dynamic.scenario=format(ps.scenario_format,dynamic.scenario,'{{scenario}}');
    dynamic.charPersonality=format(ps.personality_format,dynamic.charPersonality,'{{personality}}');
    var prompts = (preset.prompts || []).map(function(p) { return Object.assign({}, p, {identifier:id(p.identifier)}); });
    var configured = preset.prompt_order || [];
    if (configured.some(function(p) { return Array.isArray(p.order); })) {
      var group = PresetCore.orderGroup(preset, options.characterId);
      configured = (group || {}).order || [];
    }
    if (!configured.length && !preset.st_fields && !preset.explicitOrder) configured = (preset.promptOrder || []).map(function(p) { return {identifier:id(p.id), enabled:p.enabled}; });
    if (!configured.length && !preset.st_fields && !preset.explicitOrder) configured = prompts.map(function(p) { return {identifier:p.identifier, enabled:p.enabled}; });
    if (!configured.length && !preset.st_fields && !preset.explicitOrder) configured = Object.keys(dynamic).filter(function(k) { return k !== 'worldInfo'; }).map(function(k) { return {identifier:k}; });
    var has = new Set(), blocks = [], depth = depthInjections;
    var idsByBlock = {worldInfoBefore:loreIds(groups.before),worldInfoAfter:loreIds(groups.after),
      worldInfo:loreIds(groups.before.concat(groups.after)),dialogueExamples:loreIds(groups['examples-before'].concat(groups['examples-after']))};
    if (!loreFormat.includes('{0}')) {
      idsByBlock.worldInfoBefore=[];
      idsByBlock.worldInfoAfter=[];
      idsByBlock.worldInfo=[];
    }
    function resolveOutlets(content, ids) {
      return String(content).replace(/\{\{outlet::([^{}]+)\}\}/gi, function(_, key) {
        var rows = outlets.get(key.trim()) || [];
        ids.push(...loreIds(rows));
        return body(rows);
      });
    }
    function add(config) {
      var identifier = id(config.identifier || config.id), p = prompts.find(function(v) { return v.identifier === identifier; });
      if (has.has(identifier)) return;
      has.add(identifier);
      if (config.enabled === false || (config.enabled == null && p && p.enabled === false)) return;
      p = p || {};
      if(p.injection_position!=null&&![0,1,6].includes(Number(p.injection_position)))return;
      if(Array.isArray(p.injection_trigger)&&p.injection_trigger.length&&!p.injection_trigger.includes(generationType))return;
      if (identifier === 'chatHistory' || identifier === 'userInput') { blocks.push({marker:identifier}); return; }
      var content = Object.prototype.hasOwnProperty.call(dynamic, identifier) ? dynamic[identifier] : p.content;
      if ((identifier === 'main' || identifier === 'nsfw' || identifier === 'jailbreak') && p.content) content = p.content;
      const override = !p.forbid_overrides && (identifier==='main' ? card.system_prompt :
        identifier==='jailbreak' ? card.post_history_instructions : '');
      if(override)content=override;
      if (!content) return;
      if(identifier==='dialogueExamples'&&ps.new_example_chat_prompt)content=ps.new_example_chat_prompt+'\n'+content;
      var replacements = {user:options.userName || '玩家', char:card.name || '角色', scenario:card.scenario || '', personality:card.personality || '', description:card.description || '', location:options.location || ''};
      content = String(content).replace(/\{\{(user|char|scenario|personality|description|location)\}\}/g, function(_, key) { return literal(replacements[key]); });
      var included = (idsByBlock[identifier] || []).slice();
      if (!Object.hasOwn(idsByBlock,identifier)) content = resolveOutlets(content,included);
      if (!content.trim()) return;
      var block = {role:['system','user','assistant'].includes(p.role) ? p.role : 'system',content,loreIds:included};
      if(override)block.readOnly=true;
      if(included.length && !Object.hasOwn(idsByBlock,identifier))block.mixedLore=true;
      if ([1,6].includes(Number(p.injection_position))) { block.depth = Number(p.injection_position) === 6 ? 4 : Math.max(0, Number(p.injection_depth) || 0); block.order = p.injection_order ?? 100; depth.push(block); }
      else blocks.push(block);
    }
    configured.forEach(add);
    // Newly added editor blocks absent from an old order still remain usable.
    if(!preset.st_fields&&!preset.explicitOrder)prompts.forEach(function(p) { if (!has.has(p.identifier)) add(p); });
    ['charDescription','charPersonality','scenario','worldInfoBefore','worldInfoAfter'].forEach(function(k) {
      if (!preset.st_fields && !preset.explicitOrder && !has.has(k) && !(k.startsWith('worldInfo') && has.has('worldInfo'))) add({identifier:k});
    });
    if (!preset.st_fields && !preset.explicitOrder && !has.has('dialogueExamples') &&
        (groups['examples-before'].length || groups['examples-after'].length)) {
      add({identifier:'dialogueExamples'});
      if (blocks.at(-1)?.loreIds?.some(id=>idsByBlock.dialogueExamples.includes(id))) {
        var examples = blocks.pop();
        var historyIndex = blocks.findIndex(b=>b.marker==='chatHistory'||b.marker==='userInput');
        blocks.splice(historyIndex<0?blocks.length:historyIndex,0,examples);
      }
    }
    // History/input cannot be silently disabled: they define the turn itself.
    if (!blocks.some(function(b) { return b.marker === 'chatHistory'; })) blocks.push({marker:'chatHistory'});
    if (!blocks.some(function(b) { return b.marker === 'userInput'; })) blocks.push({marker:'userInput'});
    // Depth-injected lore uses the same macros as ordinary preset blocks.
    depth.forEach(function(d){d.content=String(d.content||'').replace(/\{\{(user|char|location)\}\}/g,function(_,key){return literal(key==='user'?(options.userName||'玩家'):key==='char'?(card.name||'角色'):(options.location||''));});});
    if(ps.new_chat_prompt)blocks.splice(Math.max(0,blocks.findIndex(function(b){return b.marker==='chatHistory';})),0,{role:'system',content:String(ps.new_chat_prompt).replace(/\{\{(user|char)\}\}/g,function(_,k){return literal(k==='user'?(options.userName||'玩家'):(card.name||'角色'));})});
    return {blocks:blocks, depth:depth, settings:ps,generationType:generationType,strictDepth:!!(preset.st_fields||preset.explicitOrder)};
  }
  function composePrompt(options) {
    var plan = options.plan, history = (options.history || []).map(function(m) { return {role:m.role, content:String(m.content || '')}; });
    var maxContext = Number(options.maxContext) || 32768, reserve = Number(options.maxOutput) || 1024;
    const toolCost=options.toolCost||0;
    var limit = maxContext - reserve - toolCost;
    if (limit <= 0) throw new Error('最大回复长度必须小于上下文容量');
    var includedLore = new Set(), macroDraft;
    const templates = new Set([...plan.blocks,...plan.depth]);
    function build() {
      includedLore.clear();
      const macros = options.createMacros?.();
      function emit(out,m) {
        (m.loreIds || []).forEach(id=>includedLore.add(id));
        const content = macros && templates.has(m) ? macros.expand(m.content,{
          readOnly:m.readOnly, source:m.mixedLore?'预设与世界书':m.loreIds?.length?'世界书':'预设'
        }) : m.content;
        if (!macros || content.trim()) out.push({role:m.role,content});
      }
      var inserted = history.map(function() { return []; }); inserted.push([]);var tail=[];
      plan.depth.slice().sort(function(a,b) { return a.order - b.order; }).forEach(function(d) {
        const offset = (plan.strictDepth || d.worldDepth) && options.userInput ? 1 : 0;
        if ((plan.strictDepth || d.worldDepth) && d.depth===0) tail.push(d);
        else inserted[Math.min(history.length,Math.max(0,history.length-d.depth+offset))].push(d);
      });
      history.forEach(function(m, i) { inserted[i].push(m); });
      var result = options.system ? [{role:'system', content:options.system}] : [];
      plan.blocks.forEach(function(b) {
        if (b.marker === 'chatHistory') inserted.forEach(items=>items.forEach(m=>emit(result,m)));
        else if (b.marker === 'userInput') { if (options.userInput) result.push({role:plan.generationType==='continue'&&plan.settings.continue_prefill?'assistant':'user', content:options.userInput});tail.forEach(m=>emit(result,m)); }
        else emit(result,b);
      });
      macroDraft = macros?.result();
      if (macroDraft && options.variableText) {
        const state = options.variableText(macroDraft.local);
        if (state) result.unshift({role:'system',content:state});
      }
      if(plan.settings && (plan.settings.squash_system_messages || plan.settings.custom_prompt_post_processing==='merge'))result=result.reduce(function(out,m){var last=out[out.length-1];if(last&&last.role==='system'&&m.role==='system')last.content+='\n\n'+m.content;else out.push(Object.assign({},m));return out;},[]);
      return result;
    }
    var messages = build(), removed = 0;
    function cost() { return messages.reduce(function(n,m) { return n + estimateTokens(m.content); },0); }
    const recallTarget=options.recall && cost()>limit ? Math.min(1800,Math.floor(limit*.15)) : 0;
    while (history.length && (cost()>limit || (history.length>6 && cost()>limit-recallTarget))) {
      history.shift(); removed++;
      // Do not leave an assistant response without the user turn it belongs to.
      while (history.length && history[0].role === 'assistant') { history.shift(); removed++; }
      messages = build();
    }
    if (cost() > limit) throw new Error('角色、世界书和固定规则超出上下文预算，请减少启用内容或提高上下文容量');
    const memoryTrace=[];
    let memoryCost=0;
    if (options.recall && removed) {
      const recall = options.recall(removed,limit-cost(),memoryTrace);
      if (recall && estimateTokens(recall)<=limit-cost()) {
        memoryCost=estimateTokens(recall);
        messages.unshift({role:'system',content:recall});
      }
    }
    const budget={maxContext,reserve,toolCost,memoryCost,available:limit-cost(),memoryTrace};
    return {messages:messages, estimatedTokens:cost()+toolCost, removedMessages:removed, estimateOnly:true, includedLore:[...includedLore],macroDraft,budget};
  }

  // Content protocol parser: retain the entire accumulated response; chunks are not sections.
  function geminiBody(messages,options,api){
    var contents=[],system=[],started=false;
    (messages||[]).forEach(function(m){
      if(typeof m.content!=='string')throw new Error('Gemini 当前仅支持文本消息');
      if((m.role==='system'||m.role==='developer')&&!started){system.push({text:m.content});return;}
      if(!['system','developer','user','assistant'].includes(m.role))throw new Error('Gemini 当前不支持工具消息');
      started=true;var role=m.role==='assistant'?'model':'user',text=(m.role==='system'||m.role==='developer'?'【系统补充】\n':'')+m.content;
      if(contents.length&&contents[contents.length-1].role===role)contents[contents.length-1].parts.push({text:text});
      else contents.push({role:role,parts:[{text:text}]});
    });
    if(!contents.length)contents.push({role:'user',parts:[{text:'请根据系统设定继续。'}]});
    var config={};
    if(options.max_tokens!==undefined)config.maxOutputTokens=options.max_tokens;
    if(options.temperature!==undefined)config.temperature=options.temperature;
    if(options.top_p!==undefined)config.topP=options.top_p;
    if(PresetCore)Object.assign(config,PresetCore.sampling(options,'gemini').sent);
    var thinking=options.thinkingLevel||api.thinkingLevel;
    if(options.reasoning_effort&&options.reasoning_effort!=='auto')thinking=({min:'minimal',max:'high'}[options.reasoning_effort]||options.reasoning_effort);
    if(thinking&&thinking!=='default'){
      if(!['minimal','low','medium','high'].includes(thinking))throw new Error('Gemini 思考级别无效');
      var model=String(options.model||api.model||'');
      if(/gemini-2\.5/.test(model))throw new Error('Gemini 2.5 请使用模型默认思考级别');
      if(thinking==='minimal'&&/gemini-(?:4|3\.8)/.test(model))throw new Error('当前模型不支持 minimal 思考级别，请选择 low');
      config.thinkingConfig={thinkingLevel:thinking};
    }
    if(options.jsonMode)config.responseMimeType='application/json';
    var body={contents:contents,generationConfig:config};if(system.length){if(options.use_sysprompt===false){if(body.contents[0]?.role==='user')body.contents[0].parts=system.concat(body.contents[0].parts);else body.contents.unshift({role:'user',parts:system});}else body.systemInstruction={parts:system};}return body;
  }
  function geminiReply(data,onResponseText){
    if(data.error)throw new Error('Gemini 返回错误，请检查模型和接口配置');
    if(data.promptFeedback&&data.promptFeedback.blockReason)throw new Error('Gemini 拒绝处理本次输入');
    var c=data.candidates&&data.candidates[0];
    if(!c)return {text:'',finish:null};
    var text=((c.content&&c.content.parts)||[]).filter(function(p){return !p.thought&&typeof p.text==='string';}).map(function(p){return p.text;}).join('');
    // Retain received prose for diagnostics even when final validation rejects it.
    // This callback never commits a turn or displays provider thought fields.
    if(text&&onResponseText)onResponseText(text);
    if(c.finishReason&&c.finishReason!=='STOP')throw new Error(c.finishReason==='MAX_TOKENS'?'Gemini 输出达到 token 上限，本轮未提交；请增加预设输出额度或降低思考级别':'Gemini 回复未正常完成，本轮未提交');
    return {text:text,finish:c.finishReason};
  }
  // Display-only filtering: keep raw replies intact for option parsing and persistence.
  function visibleBranches(value, streaming) {
    var text = String(value || '').replace(/<branches>[\s\S]*?(?:<\/branches>|$)/gi, '');
    if (streaming) {
      var start = text.lastIndexOf('<');
      if (start >= 0) {
        var tail = text.slice(start).toLowerCase();
        if ('<branches>'.startsWith(tail)) text = text.slice(0, start);
      }
    }
    return text;
  }

  // Filter only the preview; parseUpstore still receives the complete raw reply.
  function visibleUpstore(value, streaming) {
    var text = String(value || '').replace(/<upstore>[\s\S]*?(?:<\/upstore>|$)/gi, '');
    if (streaming) {
      var start = text.lastIndexOf('<');
      if (start >= 0 && '<upstore>'.startsWith(text.slice(start).toLowerCase())) text = text.slice(0, start);
    }
    return text;
  }

  // The preset may wrap prose in XML before the runtime's Markdown sections.
  // Preserve those bodies instead of replacing them with a later short maintext.
  function parseOutput(value, validTags) {
    var text=String(value||''), result={maintext:'',option:[],sum:'',vars:'',thinking:'',think:''};
    var allowed=new Set(Array.isArray(validTags)?validTags:['maintext','option','sum','vars','thinking','think']);
    var markers=[],re=/(?:^|\n)##[ \t]*(\w+)[ \t]*\r?\n/g,m;
    while((m=re.exec(text))){var tag=m[1].toLowerCase();if(allowed.has(tag)&&!['__proto__','prototype','constructor'].includes(tag))markers.push({tag:tag,start:m.index,end:re.lastIndex});}
    var bodies=[];
    if(!markers.length)bodies.push(text);
    else{
      var preamble=text.slice(0,markers[0].start).trim();if(preamble)bodies.push(preamble);
      markers.forEach(function(marker,i){
        var content=text.slice(marker.end,i+1<markers.length?markers[i+1].start:text.length).trim();
        if(marker.tag==='maintext'){if(content)bodies.push(content);}
        else if(marker.tag==='option')content.split('\n').forEach(function(line){var option=line.replace(/^[-*]\s*\[?\s*[x ]?\s*\]?\s*/,'').trim();if(option)result.option.push(option);});
        else if(content)result[marker.tag]=(result[marker.tag]?result[marker.tag]+'\n\n':'')+content;
      });
    }
    var prose=bodies.join('\n\n'),wrapped=[],stack=[],start=-1,tagRE=/<\/?(content|game|maintext)\b[^>]*>/gi;
    while((m=tagRE.exec(prose))){
      var name=m[1].toLowerCase();
      if(/^<\//.test(m[0])){
        var index=stack.lastIndexOf(name);if(index<0)continue;stack.length=index;
        if(!stack.length){wrapped.push(prose.slice(start,m.index));start=-1;}
      }else if(!/\/\s*>$/.test(m[0])){if(!stack.length)start=tagRE.lastIndex;stack.push(name);}
    }
    if(start>=0)wrapped.push(prose.slice(start));
    result.maintext=(wrapped.length?wrapped.map(function(body){return body.replace(/<\/?(?:content|game|maintext)\b[^>]*>/gi,'');}).join('\n\n'):prose).trim();
    return result;
  }

  // Keep scene markers in the story only. They never authorize map travel or clock changes.
  function storyParts(raw, parsed) {
    const source = String(raw || '').replace(/<!--[\s\S]*?(?:-->|$)|<(thinking|think|sum|vars|option|branches|upstore|[a-z_]+_updates)\b[^>]*>[\s\S]*?(?:<\/\1>|$)/gi,'');
    const body = parsed ?? parseOutput(source).maintext;
    const opening = source.trimStart().match(/^<ui_sys>([^<>]+)<\/ui_sys>/i) || body.match(/^<ui_sys>([^<>]+)<\/ui_sys>/i);
    const parts = [];
    function scene(time,location,weather) {
      const date = /^(\d{1,6})年(\d{1,2})月(\d{1,2})日 ([01]?\d|2[0-3]):[0-5]\d$/.exec(time);
      if (!date || +date[2]<1 || +date[2]>12 || +date[3]<1 || +date[3]>30 ||
          !location || !weather || location.length>120 || weather.length>60 || /[\r\n<>{}]/.test(location+weather)) return null;
      return {time,location,weather};
    }
    function line(value) {
      const fields = value.trim().split(/[｜|]/).map(x=>x.trim());
      return fields.length===3 ? scene(...fields) : null;
    }
    function checkpoint(attributes) {
      const values = {};
      for (const [,key,,value] of attributes.matchAll(/\sdata-(time|location|weather)\s*=\s*(["'])([^"'<>]+)\2/gi)) {
        values[key.toLowerCase()]=value.trim();
      }
      return scene(values.time,values.location,values.weather || parts.findLast(p=>p.time)?.weather);
    }
    function addText(text) {
      const clean = proseText(text);
      if (clean) parts.push({text:clean});
    }
    let prose = body;
    const first = opening && line(opening[1]);
    if (first) {
      parts.push(first);
      prose = prose.replace(/^<ui_sys>[^<>]*<\/ui_sys>/i,'');
    }
    const markers = /<scene_checkpoint\b([^>]*)>([^<>]*)<\/scene_checkpoint>|^\d{1,6}年[^\r\n<>｜|]{1,25}[｜|][^\r\n<>｜|]{1,120}[｜|][^\r\n<>｜|]{1,60}$/gim;
    let start = 0;
    for (const marker of prose.matchAll(markers)) {
      const next = marker[1] === undefined ? line(marker[0]) : checkpoint(marker[1]);
      if (!next) continue;
      addText(prose.slice(start,marker.index));
      parts.push(next);
      const label = marker[2]?.trim();
      if (label && label !== '转场' && !next.location.endsWith(label)) parts.push({text:proseText(label)+'\n'});
      start = marker.index + marker[0].length;
    }
    addText(prose.slice(start));
    return parts;
  }

  function lastStoryScene(history, world) {
    for (let i=history.length-1; i>=0; i--) {
      const msg=history[i];
      if (msg.role!=='assistant' || msg.error || msg.incomplete) continue;
      const place=msg.turnBefore?.scene?.world;
      if (place && (place.location!==world.location || place.specificSpot!==world.specificSpot)) break;
      if (!/<ui_sys>|<scene_checkpoint\b|^\d{1,6}年.*[｜|]/im.test(msg.content)) continue;
      const scene=storyParts(msg.content).findLast(part=>part.time);
      if (scene) return scene;
    }
    return null;
  }

  // Some imported presets emit literal Unicode escapes inside ordinary prose.
  // Decode one layer for display; keep code examples, escaped backslashes and
  // malformed/unpaired surrogates intact. Never parse or execute generated code.
  function decodeProseUnicode(value,streaming){
    function decode(text){
      var out='',i=0;
      while(i<text.length){
        if(text[i]!=='\\'){out+=text[i++];continue;}
        var end=i+1;while(text[end]==='\\')end++;
        if(end-i>1){out+=text.slice(i,end);i=end;continue;}
        var hex=text.slice(i+2,i+6);
        if(text[i+1]==='u'&&hex.length===4&&/^[\da-f]{4}$/i.test(hex)){
          var code=parseInt(hex,16);
          if(code>=0xd800&&code<=0xdbff){
            var next=text.slice(i+6).match(/^\\u([\da-f]{4})/i),low=next?parseInt(next[1],16):0;
            if(low>=0xdc00&&low<=0xdfff){out+=String.fromCharCode(code,low);i+=12;continue;}
            if(streaming&&(i+6===text.length||/^\\u[\da-f]{0,3}$/i.test(text.slice(i+6))))break;
          }
          if(code>=0xd800&&code<=0xdfff||code<32&&![9,10,13].includes(code)||code>=0x7f&&code<=0x9f)out+=text.slice(i,i+6);
          else out+=String.fromCharCode(code);
          i+=6;continue;
        }
        if(streaming&&/^\\u[\da-f]{0,3}$/i.test(text.slice(i)))break;
        out+=text[i++];
      }
      return out;
    }
    return String(value||'').split(/(```[\s\S]*?(?:```|$)|`[^`\n]*`)/g).map(function(part,index){return index%2?part:decode(part);}).join('');
  }

  // Render generated semantic HTML as readable paragraphs, always through textContent.
  // The original reply remains unchanged in storage and in future prompt history.
  function proseText(value, streaming) {
    var text=String(value||'').replace(/<!--[\s\S]*?(?:-->|$)/g,'');
    if(streaming)text=text.replace(/<\/?[A-Za-z_][\w~:-]*(?:\s[^>]*)?$/,'');
    text=text.replace(/<br\b[^>]*\/?\s*>/gi,'\n').replace(/<\/(?:p|div|section|article|blockquote|aside|scene_checkpoint|h[1-6]|li)\s*>/gi,'\n\n').replace(/<\/?[A-Za-z_][\w~:-]*(?:\s[^>]*?)?\/?\s*>/g,'');
    var entities={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' '};
    text=text.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi,function(all,key){
      if(key[0]!=='#')return entities[key.toLowerCase()];
      var code=key[1].toLowerCase()==='x'?parseInt(key.slice(2),16):Number(key.slice(1));
      return Number.isInteger(code)&&code>0&&code<=0x10ffff&&!(code>=0xd800&&code<=0xdfff)?String.fromCodePoint(code):all;
    });
    // Decoded angle brackets stay inert text; do not run another HTML parse pass.
    text=decodeProseUnicode(text,streaming);
    // Remove exact duplication and narrowly recognized explicit laugh annotations; retain other explanations and code.
    text=text.split(/(```[\s\S]*?(?:```|$)|`[^`\n]*`)/g).map(function(part,i){if(i%2)return part;return part.replace(/([\u3400-\u9fff]{1,12})[（(]([\u3400-\u9fff]{1,12})[）)]/g,function(all,before,note){return before.endsWith(note)?before:all;}).replace(/([哈哈呵嘿嘻哐呱嘎咯]{2,6})[（(]笑[）)](?=了?(?:一声|起来|几声|两声))/g,'笑');}).join('');
    return text.replace(/\r\n?/g,'\n').replace(/[ \t]+\n/g,'\n').replace(/\n{3,}/g,'\n\n').trim();
  }

  function streamParser() {
    var text = '', listeners = [];
    function emit() {
      var parsed=parseOutput(text);
      Object.keys(parsed).forEach(function(tag){var content=Array.isArray(parsed[tag])?parsed[tag].join('\n'):parsed[tag];if(content||tag==='maintext')listeners.forEach(function(fn){fn(tag,content);});});
    }
    return {feed:function(chunk) { text += chunk; emit(); }, onTag:function(fn) { listeners.push(fn); }, reset:function() { text = ''; }, flushBuffer:function() { emit(); return text; }};
  }

  // Do not commit provisional prose if the backend expects a tool result.
  function checkToolCalls(data, backend) {
    const choice = data.choices?.[0];
    const message = backend === 'ollama' ? data.message : choice?.delta || choice?.message;
    if (data.content_block?.type === 'tool_use' || data.stop_reason === 'tool_use' || data.delta?.stop_reason === 'tool_use' ||
        data.content?.some?.(block => block.type === 'tool_use') || data.item?.type === 'function_call' ||
        (data.response || data).output?.some?.(item => item.type === 'function_call') ||
        message?.tool_calls?.length || message?.function_call || ['tool_calls','function_call'].includes(choice?.finish_reason) ||
        data.candidates?.[0]?.content?.parts?.some(part => part?.functionCall)) {
      const error = Error('收到未完成的函数调用，请由后端执行工具并返回最终正文，本轮未提交');
      error.code = 'PENDING_TOOL_CALL';
      throw error;
    }
  }
  // A transport sentinel confirms delivery, but cannot override a generation failure.
  function completedReply(data, backend, eventType) {
    if (backend === 'gemini' || backend === 'kobold') return false;
    const ollama = backend === 'ollama';
    const reason = ollama ? data.done_reason : data.choices?.[0]?.finish_reason;
    const response = data.response;
    if (reason === 'length' || response?.incomplete_details?.reason === 'max_output_tokens')
      throw new Error('输出达到长度上限，已接收的内容可在失败记录查看，本轮未提交');
    const failed = ['response.incomplete','response.failed','response.cancelled','error'];
    if ((reason != null && reason !== 'stop') || failed.includes(eventType) || failed.includes(data.type) ||
        ['incomplete','failed','cancelled'].includes(response?.status))
      throw new Error('模型报告回复未正常完成，本轮未提交');
    if (ollama) return data.done === true;
    return reason === 'stop' || eventType === 'response.completed' || data.type === 'response.completed';
  }

  function checkStop(reason) {
    if (reason === 'max_tokens') throw Error('输出达到长度上限，本轮未提交');
    if (!['end_turn','stop_sequence'].includes(reason)) throw Error('Anthropic 回复未正常完成，本轮未提交');
  }
  function protocolReply(data, backend) {
    checkToolCalls(data, backend);
    let text;
    if (backend === 'responses') {
      if (data.status !== 'completed' || data.error) throw Error('Responses 回复未正常完成，本轮未提交');
      text = data.output?.filter(item => item.type === 'message').flatMap(item => item.content || [])
        .filter(part => part.type === 'output_text').map(part => part.text).join('') || data.output_text;
    } else {
      checkStop(data.stop_reason);
      text = data.content?.filter(part => part.type === 'text').map(part => part.text).join('');
    }
    if (typeof text !== 'string' || !text.trim()) throw Error('模型回复缺少正文，本轮未提交');
    return text;
  }
  async function readStream(response, backend, onChunk, signal, onMetadata, onResponseText, allowUnmarkedEOF = false, activity, collectTools) {
    var reader = response.body.getReader(), decoder = new TextDecoder(), pending = '', eventData = [], eventType = '', full = '', done = false, geminiFinish=null;
    let confirmed = false;
    const structured = backend === 'responses' || backend === 'anthropic';
    let stopReason;
    function accept(payload) {
      if (backend !== 'ollama' && payload === '[DONE]') { done = true; return; }
      var data;
      try { data = JSON.parse(payload); } catch (_) { throw new Error('模型返回了无法解析的流式数据'); }
      if (structured && (data.error || data.type === 'error' || eventType === 'error')) throw Error('模型返回错误，请检查接口配置');
      if (data.error) throw new Error(backend==='gemini'?'Gemini 返回错误，请检查模型和接口配置':typeof data.error === 'string' ? data.error : data.error.message || '模型返回错误');
      if(backend==='openai' && collectTools?.(data)){
        if(data.choices?.[0]?.finish_reason==='tool_calls')confirmed=true;
        onMetadata?.(data,eventType);
        return;
      }
      checkToolCalls(data, backend);
      if(onMetadata)onMetadata(data,eventType);
      if (structured) {
        const type = data.type || eventType;
        let text = '';
        if (backend === 'responses') {
          completedReply(data,backend,eventType);
          if (type === 'response.output_text.delta') text = data.delta;
          if (type === 'response.completed') {
            if (!full) text = protocolReply(data.response || {},backend);
            if (data.response?.error || data.response?.status && data.response.status !== 'completed') throw Error('Responses 回复未正常完成，本轮未提交');
            confirmed = true;
          }
        } else {
          if (type === 'content_block_start' && data.content_block?.type === 'text') text = data.content_block.text;
          if (type === 'content_block_delta' && data.delta?.type === 'text_delta') text = data.delta.text;
          if (type === 'message_delta' && data.delta?.stop_reason) { stopReason = data.delta.stop_reason; checkStop(stopReason); }
          if (type === 'message_stop') { checkStop(stopReason); confirmed = true; }
        }
        if (typeof text === 'string' && text) { full += text; onResponseText?.(text); onChunk?.(text, full); }
        if (confirmed) done = true;
        return;
      }
      var gemini=backend==='gemini'?geminiReply(data,onResponseText):null;
      if(gemini&&gemini.finish)geminiFinish=gemini.finish;
      var content = gemini?gemini.text:backend === 'ollama' ? data.message && data.message.content : backend === 'kobold' ? data.token : data.choices && data.choices[0] && data.choices[0].delta && data.choices[0].delta.content;
      if(!gemini&&typeof content==='string'&&content&&onResponseText)onResponseText(content);
      if (completedReply(data, backend, eventType)) {
        confirmed = true;
        if (backend === 'ollama') done = true;
      }
      if (content) { full += content; if (onChunk) onChunk(content, full); }
    }
    function flushEvent() { if (eventData.length) { accept(eventData.join('\n')); eventData = []; } eventType = ''; }
    function line(value) {
      if (backend === 'ollama') { if (value.trim()) accept(value); return; }
      if (!value) { flushEvent(); return; }
      if (value.startsWith('event:')) eventType = value.slice(6).trim();
      if (value.startsWith('data:')) eventData.push(value.slice(5).replace(/^ /,''));
    }
    function drain(final) {
      var match;
      while ((match = /\r\n|\n|\r/.exec(pending))) {
        if (!final && match[0] === '\r' && match.index === pending.length - 1) break;
        var value = pending.slice(0, match.index); pending = pending.slice(match.index + match[0].length); line(value);
        if (done) return;
      }
      if (final && pending) { line(pending); pending = ''; }
      if (final) flushEvent();
    }
    var onAbort=function(){reader.cancel().catch(function(){});};
    if(signal)signal.addEventListener('abort',onAbort,{once:true});
    try {
      while (!done) {
        checkAbort(signal);
        var chunk = await reader.read();
        checkAbort(signal);
        if (chunk.done) { pending += decoder.decode(); drain(true); break; }
        if(activity)activity();
        pending += decoder.decode(chunk.value, {stream:true}); drain(false);
      }
      if(backend==='gemini'&&geminiFinish!=='STOP'){
        const error = Error('Gemini 流式回复不完整：未收到 STOP 结束标记（已接收 '+full.length+' 字符），本轮未提交');
        error.code = 'INCOMPLETE_STREAM';
        throw error;
      }
      if(backend==='gemini'&&!full.trim())throw new Error('Gemini 已结束但没有返回正文，可能仅返回了思考内容，本轮未提交');
      checkAbort(signal);
      if (structured && confirmed && !full.trim()) throw Error('模型回复缺少正文，本轮未提交');
      if (structured ? !confirmed : backend !== 'gemini' && !done && !confirmed && !allowUnmarkedEOF) {
        const error = Error('流式回复未收到结束标记，本轮未提交。可查看已接收的内容');
        error.code = 'INCOMPLETE_STREAM';
        throw error;
      }
      return full;
    } finally { if(signal)signal.removeEventListener('abort',onAbort);try { await reader.cancel(); } catch (_) {} reader.releaseLock(); }
  }

  function requestBody(api,messages,options,stream) {
    options=options||{};var backend=api.backend||'openai',body;
    if(backend==='gemini')return geminiBody(messages,options,api);
    var sampling=PresetCore?PresetCore.sampling(options,backend).sent:{};
    if (backend === 'responses') return {model:options.model||api.model,input:messages.map(({role,content})=>({role,content})),store:false,stream:!!stream,...sampling};
    if (backend === 'anthropic') {
      const system=messages.filter(row=>row.role==='system').map(row=>row.content).join('\n\n');
      const turns=messages.filter(row=>row.role!=='system' && row.content).map(({role,content})=>({role,content}));
      return {model:options.model||api.model,...(system?{system}:{}),messages:turns,stream:!!stream,max_tokens:1024,...sampling};
    }
    if(backend==='ollama')return {model:options.model||api.model,messages:messages,stream:!!stream,options:Object.assign(options.parameter_enabled?{}:{temperature:options.temperature??.7,num_predict:options.max_tokens??1024,top_p:options.top_p??1},sampling)};
    if(backend==='kobold')return Object.assign({prompt:messages.map(function(m){return m.role+': '+m.content;}).join('\n\n')+'\nassistant:'},options.parameter_enabled?{}:{temperature:options.temperature??.7,max_length:options.max_tokens??1024,top_p:options.top_p??1},sampling);
    body={model:options.model||api.model,messages:messages,stream:!!stream};
    if(backend==='openai'&&options.tools?.length)body.tools=options.tools;
    ['temperature','max_tokens','top_p','frequency_penalty','presence_penalty'].forEach(function(k){if(options[k]!==undefined)body[k]=options[k];});
    return Object.assign(body,sampling);
  }
  async function request(api, messages, options, onChunk, fetcher) {
    if(!options?.monitorIdle)return sendRequest(api,messages,options,onChunk,fetcher);
    const parent=options.signal, controller=new AbortController(), abort=()=>controller.abort();
    checkAbort(parent);
    parent?.addEventListener('abort',abort,{once:true});
    const seconds=Number(api.idleTimeoutSeconds??300);
    const limit=(Number.isFinite(seconds)?Math.min(3600,Math.max(0,seconds)):300)*1000;
    let timer, expired=false;
    function activity(){
      clearTimeout(timer);
      if(limit)timer=setTimeout(()=>{expired=true;controller.abort();},limit);
    }
    try{
      activity();
      return await sendRequest(api,messages,{...options,signal:controller.signal,activity},onChunk,fetcher);
    }catch(e){
      checkAbort(parent);
      if(expired)throw Error('渠道连续 '+seconds+' 秒未返回数据，本轮未提交。可在渠道设置调整等待时间');
      throw e;
    }finally{clearTimeout(timer);parent?.removeEventListener('abort',abort);}
  }
  async function sendRequest(api, messages, options, onChunk, fetcher) {
    options = options || {}; checkAbort(options.signal);
    var audit=ModelRouteCore.create(options.model||api.model,api.backend);
    var profile=null;
    function observe(data,eventType){audit.observe(data,eventType);if(profile)profile.observe(data);}
    function finish(text){checkAbort(options.signal);if(profile&&typeof options.onResponseProfile==='function')options.onResponseProfile(profile.result());if(typeof options.onModelAudit==='function')options.onModelAudit(audit.result());return text;}
    var backend = api.backend || 'openai', stream = !!onChunk, body=requestBody(api,messages,options,stream), headers = {'Content-Type':'application/json', ...authHeaders(api)};
    if(typeof options.onResponseProfile==='function'&&ModelResponseProfile)profile=ModelResponseProfile.create(backend,options.profileContext,body);
    if(backend==='gemini'&&!options.model&&!api.model)throw new Error('请填写 Gemini 模型标识');
    var response = await (fetcher || fetch)(transportURL(api,endpoint(api.url, backend,options.model||api.model,stream)), {method:'POST', headers:headers, body:JSON.stringify(body), signal:options.signal});
    checkAbort(options.signal);
    if (!response.ok) {
      await response.body?.cancel().catch(()=>{});
      const error = new Error('模型请求失败（HTTP ' + response.status + '）' + httpHint(response.status));
      error.status = response.status; throw error;
    }
    options.activity?.();
    audit.headers(response.headers);
    var contentType = (response.headers.get('content-type') || '').toLowerCase();
    const jsonReply = backend === 'kobold' || !stream || contentType.includes('application/json');
    options.onConnected?.({http:response.status, format:jsonReply ? 'JSON' : backend === 'ollama' ? 'NDJSON' : 'SSE'});
    if (jsonReply) {
      var data;
      if(options.activity && response.body){
        const reader=response.body.getReader(),decoder=new TextDecoder();let json='';
        try{while(true){const part=await reader.read();checkAbort(options.signal);if(part.done)break;options.activity();json+=decoder.decode(part.value,{stream:true});}}
        finally{reader.releaseLock();}
        data=JSON.parse(json+decoder.decode());
      }else data=await response.json();
      checkAbort(options.signal);
      if (data.error) throw new Error('模型返回错误，请检查模型和接口配置');
      if(backend==='openai'&&options.collectTools?.(data)){
        observe(data);
        return finish('');
      }
      checkToolCalls(data, backend);
      observe(data);
      if (backend === 'anthropic' || backend === 'responses') {
        const text = protocolReply(data, backend);
        options.onResponseText?.(text); onChunk?.(text,text); return finish(text);
      }
      if(backend==='gemini'){
        var reply=geminiReply(data,options.onResponseText);if(reply.finish!=='STOP'||!reply.text.trim())throw new Error('Gemini 回复不完整或缺少正文，本轮未提交');
        if(onChunk)onChunk(reply.text,reply.text);return finish(reply.text);
      }
      var content = backend === 'kobold' ? data.results && data.results[0] && data.results[0].text : backend === 'ollama' ? data.message && data.message.content : data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
      if (typeof content !== 'string') throw new Error('模型回复缺少正文，请检查接口协议');
      if(content&&options.onResponseText)options.onResponseText(content);
      completedReply(data, backend);
      if (backend === 'ollama' && data.done === false) throw new Error('Ollama 回复尚未完成，本轮未提交');
      if (onChunk) onChunk(content, content);
      return finish(content);
    }
    return finish(await readStream(response, backend, onChunk, options.signal,observe,options.onResponseText,api.allowUnmarkedEOF === true,options.activity,options.collectTools));
  }

  function applyOperations(current, operations, options) {
    if(variableRules)return variableRules.applyOperations(clone(current||{}),operations,options);
    var next = clone(current || {});
    (operations || []).forEach(function(op) {
      if (!op.key || blocked.has(op.key)) return;
      if (op.type === 'addSmallSum') next[op.key] = (Number(next[op.key]) || 0) + op.amount;
      else if (op.type === 'toggle') next[op.key] = !(next[op.key] === true || next[op.key] === 'true' || next[op.key] === 1);
      else if (op.type === 'set') next[op.key] = op.value;
    });
    return next;
  }
  function replaySource(chat) {
    var last = chat.messages.length - 1;
    if (last < 0) throw new Error('暂无可重演的回合');
    if (chat.messages[last].role === 'assistant') last--;
    if (last < 0 || chat.messages[last].role !== 'user') throw new Error('找不到本轮玩家输入');
    var user = chat.messages[last], before = user.turnBefore || (chat.messages[last + 1] || {}).turnBefore;
    if (!before) throw new Error('该旧回合没有状态快照，请通过时空回溯或新回合继续');
    return {last,user,before};
  }
  function regeneration(chat) {
    const {last,user,before} = replaySource(chat);
    return {content:user.content, messages:clone(chat.messages.slice(0,last + 1)), before:clone(before)};
  }
  function parseJSON(text, limit = 20 * 1024 * 1024) {
    if (String(text).length > limit) throw new Error('文件超过 20 MB 限制');
    return JSON.parse(text, function(k,v) { if (blocked.has(k)) return undefined; return v; });
  }
  async function importPngMetadata(file, keys) {
    if (file.size > 20 * 1024 * 1024) throw new Error('PNG 超过 20 MB 限制');
    const bytes = new Uint8Array(await file.arrayBuffer()), decoder = new TextDecoder();
    if ([137,80,78,71,13,10,26,10].some((n,i)=>bytes[i]!==n)) throw new Error('无效的 PNG 文件');
    const view = new DataView(bytes.buffer);
    for (let offset=8; offset+12<=bytes.length;) {
      const size = view.getUint32(offset), type = decoder.decode(bytes.subarray(offset+4,offset+8));
      if (offset+12+size>bytes.length) throw new Error('PNG 数据不完整');
      if (type==='IEND') break;
      if (type==='tEXt') {
        const chunk = bytes.subarray(offset+8,offset+8+size), zero = chunk.indexOf(0);
        const key = zero>=0?decoder.decode(chunk.subarray(0,zero)):'';
        if (keys.includes(key)) {
          const decoded = atob(decoder.decode(chunk.subarray(zero+1)));
          const body = Uint8Array.from(decoded,c=>c.charCodeAt(0));
          try { return parseJSON(new TextDecoder('utf-8',{fatal:true}).decode(body)); }
          catch (error) { if (key==='naidata') return parseJSON(decoded); throw error; }
        }
      }
      offset += size+12;
    }
    throw new Error('PNG 不包含支持的 '+keys.join('/')+' tEXt 数据');
  }
  async function importCard(file) {
    if (file.size > 20 * 1024 * 1024) throw new Error('角色卡超过 20 MB 限制');
    const json = /\.png$/i.test(file.name) || file.type==='image/png'?
      await importPngMetadata(file,['chara','ccv3']):parseJSON((await file.text()).replace(/^\uFEFF/,''));
    var data = json && (json.data || json);
    if (!data || typeof data.name !== 'string' || !data.name.trim() || typeof data.description !== 'string') throw new Error('角色卡必须包含名称和描述');
    var card = clone(data);
    card.id = 'active'; card.name = data.name.trim(); card.firstMessage = data.first_mes || data.firstMessage || '';
    ['personality','scenario','firstMessage'].forEach(function(k) { if (card[k] != null && typeof card[k] !== 'string') throw new Error('角色卡字段类型错误：' + k); });
    return card;
  }
  return {variableRules, placeLabel, storyParts, lastStoryScene, protocolReply, apiFor, modelFor, connection, replaySource, cleanAddress:cleanAddress,presetOptions:function(p){return PresetCore.options(p);}, presetReport:function(p,b){return PresetCore.report(p,b);}, requestBody:requestBody, clone:clone, redact:function(v) { return clone(v,true); }, escapeHtml:escapeHtml, handlerArg:handlerArg, estimateTokens:estimateTokens, endpoint:endpoint, authHeaders, httpHint, checkToolCalls, transportURL:transportURL, abortError:abortError, checkAbort:checkAbort, matchLorebooks:matchLorebooks, evaluateLorebooks:evaluateLorebooks, promptPlan:promptPlan, composePrompt:composePrompt, parseOutput:parseOutput, proseText:proseText, streamParser:streamParser, visibleBranches:visibleBranches, visibleUpstore:visibleUpstore, request:request, readStream:readStream, applyOperations:applyOperations, regeneration:regeneration, parseJSON:parseJSON, importCard:importCard, importPngMetadata:importPngMetadata};
});
