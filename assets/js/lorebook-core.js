(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LorebookCore = factory();
})(globalThis, function createLorebookCore() {
  'use strict';

  const positions = ['before', 'after', 'an-top', 'an-bottom', 'depth', 'examples-before', 'examples-after', 'outlet'];
  const roles = ['system', 'user', 'assistant'];
  const triggers = ['normal', 'continue', 'impersonate', 'swipe', 'regenerate', 'quiet'];
  const sources = ['description', 'personality', 'scenario', 'characterNote', 'creatorNotes', 'persona'];
  const labels = { before:'角色定义前', after:'角色定义后', 'an-top':'作者注释前', 'an-bottom':'作者注释后',
    depth:'聊天深度', 'examples-before':'示例对话前', 'examples-after':'示例对话后', outlet:'命名出口' };
  const object = v => !!v && typeof v === 'object' && !Array.isArray(v);
  const strings = v => Array.isArray(v) ? v.filter(x => typeof x === 'string' && x.trim()).map(x => x.trim()) : [];
  const num = (v, fallback, min, max) => v == null || v === '' || !Number.isFinite(Number(v)) ? fallback : Math.min(max, Math.max(min, Math.trunc(Number(v))));
  const text = v => typeof v === 'string' ? v : '';
  const identity = (bookId, entryId) => JSON.stringify([bookId, entryId]);
  const priority = e => num(e.priority ?? e.order, 100, -100000, 100000);
  const enabled = e => e.enabled !== false && e.disable !== true;
  const isRegex = key => /^\/[\s\S]+\/[a-z]*$/.test(key);
  const sourceFields = ['matchCharacterDescription','matchCharacterPersonality','matchScenario','matchCharacterDepthPrompt','matchCreatorNotes','matchPersonaDescription'];

  const defaultCardId = 'doupo-narrator';
  const defaultCardName = '斗破苍穹';
  function defaultCard() {
    return {id:'active',loreCardId:defaultCardId,name:defaultCardName,
      description:'你是斗气大陆的叙事者，围绕玩家的独立角色、当前地点和已发生事实推进故事。',
      personality:'人物有各自目标与知情范围，尊重玩家选择，追踪条件和代价。',
      scenario:'玩家自行创角，原著人物并非预设同伴。实际状态以角色档案和后续事实为准。',
      firstMessage:'',exampleDialogue:''};
  }
  function isOldDefault(card) {
    return card?.loreCardId==='doupo-default'||(!card?.loreCardId&&card?.name==='萧薰儿'&&
      text(card.description).startsWith('古族后裔，自幼被送往萧家寄养'));
  }
  function cardIdentity(card) {
    if (isOldDefault(card)) return defaultCardId;
    if (card?.loreCardId) return card.loreCardId;
    if (card?.name==='斗气大陆' && text(card.description).startsWith('你是斗气大陆的叙事者')) return defaultCardId;
    return 'legacy-'+JSON.stringify([card?.name,card?.description,card?.personality,card?.scenario,card?.createdAt]);
  }

  function cardAssignments(card, chats, books, makeId) {
    // Legacy chat IDs are merged by card. Life-owned books must never
    // participate in that migration, even on a restored narrator card.
    const shared = books.filter(b=>!b.catalogArchive&&!b.scenarioOwner);
    const known = new Map(shared.map(b=>[b.id,b]));
    const defaultBook = shared.find(b=>b.catalogVersion>=3);
    const byCard = new Map(), pausedByCard = new Map(), changed = new Set();
    const rows = [{card},...chats.filter(c=>c.characterCard).map(chat=>({card:chat.characterCard,chat}))].filter(row=>row.card);
    const builtIns=rows.filter(row=>cardIdentity(row.card)===defaultCardId);
    const migrating=builtIns.some(row=>isOldDefault(row.card)||row.card.name==='斗气大陆');
    const aliases=new Map(), scripts=new Map();
    if(migrating){
      const catalogCopies=new Map();
      for(const {card} of builtIns){
        for(const id of card.lorebookIds||[]){
          const book=known.get(id);
          if(!book?.catalogVersion)continue;
          const signature=JSON.stringify([book.name,book.entries]);
          if(catalogCopies.has(signature))aliases.set(id,catalogCopies.get(signature));
          else catalogCopies.set(signature,id);
        }
        const rows=card.extensions?.regex_scripts;
        if(!Array.isArray(rows))continue;
        for(const script of rows){
          if(!object(script))continue;
          const {id,...fields}=script, key=JSON.stringify(fields);
          if(scripts.has(key))continue;
          const collision=[...scripts.values()].some(value=>value.id===id);
          scripts.set(key,collision?{...script,id:makeId()}:script);
        }
      }
    }
    for (const row of rows) {
      const id = cardIdentity(row.card);
      if (!byCard.has(id)) byCard.set(id,new Set());
      if (!pausedByCard.has(id)) pausedByCard.set(id,new Set());
      const values = byCard.get(id);
      const current = Array.isArray(row.card.lorebookIds)?row.card.lorebookIds:[];
      const legacy = !row.card.loreCardId&&Array.isArray(row.chat?.lorebookIds)?row.chat.lorebookIds:[];
      const builtIn = id===defaultCardId;
      for (const bookId of [...current,...legacy]) if (known.has(bookId)) values.add(aliases.get(bookId)||bookId);
      if (builtIn && defaultBook && (!row.card.loreCardId||(!migrating&&!Array.isArray(row.card.lorebookIds)))) values.add(aliases.get(defaultBook.id)||defaultBook.id);
      const paused=Array.isArray(row.card.pausedLorebookIds)?row.card.pausedLorebookIds:
        [...values].filter(bookId=>known.get(bookId)?.enabled===false);
      for (const bookId of paused) pausedByCard.get(id).add(aliases.get(bookId)||bookId);
    }
    const copies=[], owner=new Map(), replacement=new Map();
    for (const [cardId,bookIds] of byCard) {
      const ids=new Map();
      replacement.set(cardId,ids);
      for (const bookId of bookIds) {
        if (!owner.has(bookId)) owner.set(bookId,cardId);
        if (owner.get(bookId)===cardId) continue;
        const book=known.get(bookId);
        const copy={...book,id:makeId()};
        ids.set(bookId,copy.id);
        copies.push(copy);
      }
    }
    for (const row of rows) {
      const loreCardId = cardIdentity(row.card), replacements=replacement.get(loreCardId);
      const previous=[...byCard.get(loreCardId)], lorebookIds=previous.map(id=>replacements.get(id)||id);
      const pausedLorebookIds=previous.filter(id=>pausedByCard.get(loreCardId).has(id)).map(id=>replacements.get(id)||id);
      const migrate = migrating&&loreCardId===defaultCardId;
      if (!migrate&&row.card.loreCardId===loreCardId && JSON.stringify(row.card.lorebookIds)===JSON.stringify(lorebookIds) &&
          JSON.stringify(row.card.pausedLorebookIds)===JSON.stringify(pausedLorebookIds)) continue;
      const next = {...row.card,loreCardId,lorebookIds,pausedLorebookIds};
      if(migrate){
        if(isOldDefault(row.card)){
          const {id,...defaults}=defaultCard();
          Object.assign(next,defaults);
        }else next.name=defaultCardName;
        if(scripts.size)next.extensions={...next.extensions,regex_scripts:[...scripts.values()]};
      }
      if (row.chat) {
        row.chat.characterCard=next;
        if(migrate)row.chat.characterName=defaultCardName;
        changed.add(row.chat);
      } else card=next;
    }
    return {card,chats:[...changed],books:copies};
  }

  function placement(e) {
    if (positions.includes(e.placement)) return { slot:e.placement, depth:num(e.depth,4,0,999), role:roles.includes(e.role)?e.role:'system' };
    const legacy = num(e.position,0,0,1001);
    return { slot:legacy<2?positions[legacy]:'depth', depth:Math.max(0,legacy-2), role:'system', legacy:true };
  }

  function keyPattern(key) {
    const parts = /^\/([\s\S]+)\/([a-z]*)$/.exec(key);
    if (!parts) return null;
    if (key.length > 4096) throw Error('关键词正则超过 4096 字符');
    return new RegExp(parts[1], parts[2]);
  }

  function splitKeys(value) {
    const out = [];
    let rest = text(value).trim();
    while (rest) {
      const regex = /^\/(?:\\.|[^/\\\r\n])+\/[a-z]*(?=\s*[,，\r\n]|\s*$)/.exec(rest);
      const key = regex ? regex[0] : rest.split(/[,，\r\n]/, 1)[0];
      if (key.trim()) out.push(key.trim());
      rest = rest.slice(key.length).replace(/^\s*[,，\r\n]/, '').trim();
    }
    return out;
  }

  function settings(s = {}) {
    return {
      scanDepth:num(s.loreScanDepth,6,0,100), budget:num(s.loreBudget,8192,0,32768),
      contextPercent:num(s.loreContextPercent,0,0,100), maxDepth:num(s.loreRecursionDepth,3,0,8),
      minActivations:num(s.loreMinActivations,0,0,100), maxScanDepth:num(s.loreMaxScanDepth,0,0,100),
      includeNames:s.loreIncludeNames === true, caseSensitive:s.loreCaseSensitive === true,
      wholeWords:s.loreWholeWords === true, groupScoring:s.loreGroupScoring === true
    };
  }

  function expand(value, macros = {}) {
    return text(value).replace(/\{\{(user|char|location|scenario|personality|description)\}\}/g, (match, k) => Object.hasOwn(macros,k)?text(macros[k]):match);
  }

  function hash(value) {
    let n = 2166136261;
    for (let i=0; i<value.length; i++) n = Math.imul(n ^ value.charCodeAt(i),16777619);
    return n >>> 0;
  }

  function matchKey(key, corpus, e, opts, expression) {
    if (!key) return false;
    if (expression) {
      expression.lastIndex = 0;
      return expression.test(corpus);
    }
    if (!(e.caseSensitive ?? opts.caseSensitive)) {
      key = key.toLowerCase();
      corpus = corpus.toLowerCase();
    }
    if (!(e.wholeWords ?? opts.wholeWords) || /\s/.test(key)) return corpus.includes(key);
    const escaped = key.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
    return new RegExp('(?:^|\\W)'+escaped+'(?:$|\\W)').test(corpus);
  }

  function evaluate(input, books, opts, estimateTokens) {
    const trace = opts.trace, messages = opts.history || [], count = opts.messageCount ?? messages.length + Number(!!input);
    const budget = opts.budget ?? 8192, maxDepth = opts.maxDepth ?? 3;
    const currentType = opts.generationType || 'normal', macros = opts.macros || {};
    const remembered = new Map((Array.isArray(opts.effects)?opts.effects:[]).filter(x=>Array.isArray(x)&&object(x[1])));
    const existing = new Set(opts.existing || []), result = [], recursiveText = [];
    const bodyCache = new WeakMap(), keyCache = new Map();
    const candidates = books.flatMap(book => (book.entries || []).map(entry => {
      const id = identity(book.id,entry.id);
      const row = { id:book.id+':'+entry.id, bookId:book.id, bookName:book.name, entryId:entry.id,
        label:entry.comment || strings(entry.keys).join('、') || '无名称条目', status:'no-match', depth:0 };
      return { book, entry, id, row, stamp:hash(JSON.stringify(entry)) };
    })).sort((a,b) => priority(b.entry)-priority(a.entry));
    const updates = new Map([...remembered].filter(([,state])=>count<state.cooldownUntil));
    let used = 0, depth = 0, extra = 0, phase = 'initial';

    function mark(item,status) {
      if (item.row.status !== 'matched' && (status !== 'no-match' || item.row.status === 'no-match')) {
        item.row.status = status;
        item.row.depth = depth;
      }
    }

    function collect(item) {
      const { entry:e, id, row, stamp } = item;
      if (existing.has(id) || existing.has(item.book.id+':'+e.id) || existing.has(e.id) || row.status === 'probability') return null;
      if (!enabled(e)) return mark(item,'disabled');
      if (Array.isArray(e.triggers) && e.triggers.length && !e.triggers.includes(currentType)) return mark(item,'generation');
      const filter = e.characterFilter;
      if (filter) {
        const names = strings(filter.names), tags = strings(filter.tags);
        if (names.length && names.includes(opts.characterName) === !!filter.isExclude ||
            tags.length && tags.some(t => (opts.characterTags || []).includes(t)) === !!filter.isExclude) return mark(item,'character');
      }
      if (count < (e.delay || 0)) return mark(item,'delay');
      const state = remembered.get(id);
      if (state && state.stamp !== stamp) updates.delete(id);
      const sticky = state?.stamp === stamp && count < state.stickyUntil;
      if (!sticky && state?.stamp === stamp && count < state.cooldownUntil) return mark(item,'cooldown');
      if (!sticky && e.delayUntilRecursion && (phase !== 'recursive' || depth < Number(e.delayUntilRecursion))) return mark(item,'recursion');
      if (!sticky && phase === 'recursive' && (e.excludeRecursion || e.exclude_recursion)) return mark(item,'recursion');
      if (!bodyCache.has(e)) {
        const lines = text(e.content).split(/\r?\n/), decorators = [];
        while (['@@activate','@@dont_activate'].includes(lines[0]?.trim())) decorators.push(lines.shift().trim());
        bodyCache.set(e,{decorators,content:expand(lines.join('\n'),macros)});
      }
      const {decorators,content} = bodyCache.get(e);
      if (!decorators.includes('@@activate') && decorators.includes('@@dont_activate')) return mark(item,'decorator');
      if (!content.trim()) return mark(item,'empty');
      let score = 0, cause = sticky?'sticky':e.constant?'constant':'keyword';
      if (decorators.includes('@@activate')) cause = 'decorator';
      if (cause === 'keyword') {
        const window = num(e.scanDepth,(opts.scanDepth ?? messages.length)+extra,0,1000);
        const history = window ? messages.slice(-window) : [];
        const extras = strings(e.matchSources).map(s=>opts.scanSources?.[s]).filter(Boolean);
        const corpus = [...history,input,...extras,...(phase==='recursive'?recursiveText:[])].filter(Boolean).join('\n');
        const test = raw => {
          const key = expand(raw,macros);
          if (!keyCache.has(key)) keyCache.set(key,keyPattern(key));
          return matchKey(key,corpus,e,opts,keyCache.get(key));
        };
        let primary, secondary;
        try {
          primary = strings(e.keys).map(test);
          secondary = e.selective === false ? [] : strings(e.secondaryKeys).map(test);
        } catch {
          return mark(item,'invalid-regex');
        }
        const any = secondary.some(Boolean), all = secondary.every(Boolean);
        const logic = ({not_all:1,not_any:2,and:3,and_all:3})[e.selectiveLogic] ?? Number(e.selectiveLogic || 0);
        if (!primary.some(Boolean) || secondary.length && ![any,!all,!any,all][logic]) return mark(item,'no-match');
        score = primary.filter(Boolean).length + ([0,3].includes(logic)?secondary.filter(Boolean).length:0);
      }
      return { ...item, sticky, stamp, content, score, cause, groups:strings(text(e.group).split(/[,，]/)) };
    }

    const occupied = new Set();
    const random = opts.seed == null ? Math.random : key => hash(String(opts.seed)+'|'+key)/4294967296;
    function chooseGroups(items) {
      const groups = new Map(), discarded = new Set();
      items.forEach(item=>item.groups.forEach(g=>groups.set(g,[...(groups.get(g)||[]),item])));
      for (const [group, members] of groups) {
        let eligible = members.filter(x=>!discarded.has(x));
        if (!eligible.length) continue;
        if (occupied.has(group)) eligible = [];
        if (eligible.some(x=>x.sticky)) eligible = eligible.filter(x=>x.sticky);
        const max = Math.max(...eligible.map(x=>x.score));
        eligible = eligible.filter(x=>!(x.entry.useGroupScoring ?? opts.groupScoring)||x.score===max);
        if (eligible.length > 1) {
          const preferred = eligible.filter(x=>x.entry.groupOverride).sort((a,b)=>priority(b.entry)-priority(a.entry));
          let draw = random(group+'|'+depth+'|'+phase)*eligible.reduce((n,x)=>n+num(x.entry.groupWeight,100,1,999999),0);
          eligible = [preferred[0] || eligible.find(x=>(draw-=num(x.entry.groupWeight,100,1,999999))<0) || eligible.at(-1)];
        }
        members.filter(x=>!eligible.includes(x)).forEach(x=>discarded.add(x));
      }
      discarded.forEach(x=>mark(x,'group'));
      return items.filter(x=>!discarded.has(x));
    }

    function scan() {
      const eligible = candidates.map(collect).filter(Boolean).sort((a,b)=>Number(b.sticky)-Number(a.sticky));
      let added = false;
      for (const item of chooseGroups(eligible)) {
        const { book, entry:e, id, row, sticky, stamp, content, cause } = item;
        if (item.groups.some(g=>occupied.has(g))) { mark(item,'group'); continue; }
        if (!sticky && e.useProbability !== false && random(id) >= num(e.probability,100,0,100)/100) {
          mark(item,'probability'); continue;
        }
        const cost = estimateTokens(content);
        if (!e.ignoreBudget && used+cost > budget) { mark(item,'budget'); continue; }
        mark(item,'matched');
        row.cause = cause;
        row.tokens = cost;
        existing.add(id);
        item.groups.forEach(g=>occupied.add(g));
        used += cost;
        result.push({bookId:book.id,bookName:book.name,entry:e,content,position:e.position||0,placement:placement(e),isConstant:!!e.constant,isRecursive:phase==='recursive'});
        if (!sticky && (e.sticky || e.cooldown)) {
          const stickyUntil = count+num(e.sticky,0,0,99999);
          updates.set(id,{stamp,stickyUntil,cooldownUntil:stickyUntil+num(e.cooldown,0,0,99999)});
        }
        if (!(e.noRecurse || e.preventRecursion || e.prevent_recursion)) {
          recursiveText.push(content);
          added = true;
        }
      }
      return added;
    }

    function recurse(added) {
      phase = 'recursive';
      while ((added || candidates.some(x=>x.row.status==='recursion' && num(x.entry.delayUntilRecursion,0,0,8)>depth)) && depth<maxDepth) {
        depth++;
        added = scan();
      }
    }
    recurse(scan());
    const scanLimit = Math.min(messages.length,opts.maxScanDepth || messages.length);
    while (result.length < (opts.minActivations || 0) && (opts.scanDepth ?? messages.length)+extra < scanLimit) {
      extra++;
      phase = 'expanded';
      recurse(scan());
    }
    if (trace) trace.push(...candidates.map(x=>x.row));
    return { matches:result, effects:[...updates], used };
  }

  function importBook(raw, filename, makeId, clone) {
    if (!object(raw)) throw Error('文件必须包含世界书对象');
    const embedded = raw.data?.character_book || raw.character_book;
    const source = embedded || raw;
    if (source.scenarioOwner) throw Error('剧本专属世界书请随完整人生存档恢复');
    const list = source.type==='risu'?source.data:source.entries;
    if (!Array.isArray(list) && !object(list)) throw Error('缺少有效的世界书条目（entries）');
    const rows = Object.entries(list);
    if (rows.length>10000) throw Error('单本世界书最多导入 10000 条');
    const kind = !embedded && Array.isArray(list) && (source.format==='doupo-lorebook'||source.engineVersion===2)?'local':
      source.kind==='memory'?'agnai':source.type==='risu'?'risu':source.lorebookVersion!=null?'novel':
      embedded || rows.some(([,e])=>object(e)&&Array.isArray(e.keys)&&('insertion_order' in e || 'secondary_keys' in e))?'card':
      !Array.isArray(list)||rows.some(([,e])=>object(e)&&('key' in e||'uid' in e))?'st':'local';
    const warnings = new Set(), usedIds = new Set();
    const entries = rows.map(([index,row],i)=>{
      if (!object(row)) throw Error('第 '+(i+1)+' 条不是有效条目');
      const e = clone(row), x = object(e.extensions)?e.extensions:{};
      const body = kind==='novel'?e.text:kind==='agnai'?e.entry:e.content;
      if (body!=null && typeof body !== 'string') throw Error('第 '+(i+1)+' 条正文格式无效');
      const keys = kind==='st'?e.key:kind==='agnai'?e.keywords:kind==='risu'?splitKeys(e.key):e.keys;
      const secondary = kind==='st'?e.keysecondary:kind==='card'?e.secondary_keys:kind==='risu'?splitKeys(e.secondkey):e.secondaryKeys;
      for (const value of [keys,secondary]) if (value!=null && (!Array.isArray(value)||value.some(k=>typeof k!=='string'))) throw Error('第 '+(i+1)+' 条关键词格式无效');
      let id = String((kind==='local'?e.id??e.uid:e.uid??e.id) ?? (kind==='local'?makeId():index));
      if (!id || usedIds.has(id)) id = makeId();
      usedIds.add(id);
      if (e.vectorized || x.vectorized) warnings.add('向量条目保留原字段，当前使用其关键词');
      if (e.automationId || x.automation_id) warnings.add('Automation ID 已保留，当前没有 Quick Replies 执行器');
      if (kind==='novel'||kind==='agnai'||kind==='risu') warnings.add('已转换关键词、正文和已识别的排序等字段');
      const meta = kind==='card'?x:e;
      const field = (local, external=local) => meta[local] ?? meta[external] ?? x[local] ?? x[external];
      const isActive = enabled(e) && e.disabled !== true;
      const common = { id, content:body??'', keys:strings(keys), secondaryKeys:strings(secondary), enabled:isActive, disable:!isActive,
        comment:text(e.comment ?? e.displayName ?? e.name), constant:e.constant===true || e.alwaysActive===true,
        priority:num(e.priority??e.order??e.insertion_order??e.insertorder??e.weight??e.contextConfig?.budgetPriority,100,-100000,100000) };
      if (kind==='local') return {...e,...common,
        matchSources:strings(e.matchSources).filter(s=>sources.includes(s)),triggers:strings(e.triggers).filter(t=>triggers.includes(t))};
      const p = kind==='card'?(x.position??(e.position==='before_char'?0:1)):kind==='st'?e.position??x.position:0;
      const role = field('role');
      return {...e,...common,placement:positions[num(p,0,0,7)],depth:num(field('depth'),4,0,999),
        role:roles.includes(role)?role:roles[num(role,0,0,2)],selective:e.selective ?? (kind==='st'&&!!secondary?.length),
        selectiveLogic:num(field('selectiveLogic'),0,0,3),probability:num(field('probability')??e.activationPercent,100,0,100),
        useProbability:kind==='risu'?!!(e.activationPercent??true):field('useProbability')!==false,
        scanDepth:num(field('scanDepth','scan_depth'),null,0,1000),
        caseSensitive:field('caseSensitive','case_sensitive')??e.case_sensitive,wholeWords:field('matchWholeWords','match_whole_words'),
        group:text(field('group')),groupOverride:!!field('groupOverride','group_override'),groupWeight:num(field('groupWeight','group_weight'),100,1,999999),
        useGroupScoring:field('useGroupScoring','use_group_scoring'),ignoreBudget:!!field('ignoreBudget','ignore_budget'),
        excludeRecursion:!!(field('excludeRecursion','exclude_recursion')??e.exclude_recursion),noRecurse:!!field('preventRecursion','prevent_recursion'),
        delayUntilRecursion:field('delayUntilRecursion','delay_until_recursion')||0,outletName:text(field('outletName','outlet_name')),
        sticky:num(field('sticky'),0,0,99999),cooldown:num(field('cooldown'),0,0,99999),delay:num(field('delay'),0,0,99999),
        triggers:strings(field('triggers')).filter(t=>triggers.includes(t)), characterFilter:field('characterFilter','character_filter'),
        matchSources:sources.filter((s,j)=>field(sourceFields[j],
          ['match_character_description','match_character_personality','match_scenario','match_character_depth_prompt','match_creator_notes','match_persona_description'][j]))};
    });
    const book = {...clone(source),id:makeId(),name:text(source.name).trim() || filename,entries,format:'doupo-lorebook',engineVersion:2,createdAt:Date.now()};
    delete book.catalogArchive;
    if (kind==='risu') delete book.data;
    return {book,warnings:[...warnings],kind};
  }

  function exportBook(book, clone) {
    const metadata=clone(book), entries=metadata.entries;
    for (const key of ['id','entries','catalogArchive','enabled','sourceFileName','format','engineVersion','type','kind','lorebookVersion']) delete metadata[key];
    const used=new Set();
    let counter=0;
    const exported=entries.map((entry,index)=>{
      const p=placement(entry);
      const {id,keys,secondaryKeys,placement:slot,priority:rank,wholeWords,noRecurse,matchSources,
        enabled:entryEnabled,...rest}=entry;
      const original=Number(entry.uid ?? id);
      let uid=Number.isSafeInteger(original)&&original>=0&&!used.has(original)?original:null;
      if (uid===null) {
        while (used.has(counter)) counter++;
        uid=counter++;
      }
      used.add(uid);
      const row={...rest,uid,key:strings(keys),keysecondary:strings(secondaryKeys),content:text(entry.content),
        comment:text(entry.comment),addMemo:!!entry.comment,disable:!enabled(entry),
        constant:!!entry.constant,selective:entry.selective!==false,order:priority(entry),displayIndex:entry.displayIndex??index,
        position:positions.indexOf(p.slot),depth:p.depth,role:roles.indexOf(p.role),matchWholeWords:wholeWords??null,
        preventRecursion:!!(noRecurse||entry.preventRecursion||entry.prevent_recursion),
        excludeRecursion:!!(entry.excludeRecursion||entry.exclude_recursion),
        useProbability:entry.useProbability!==false,probability:entry.probability??100,
        vectorized:entry.vectorized??entry.extensions?.vectorized??false,
        automationId:entry.automationId??entry.extensions?.automation_id??'',
        selectiveLogic:({not_all:1,not_any:2,and:3,and_all:3})[entry.selectiveLogic]??Number(entry.selectiveLogic||0)};
      sources.forEach((source,i)=>{row[sourceFields[i]]=Array.isArray(matchSources)&&matchSources.includes(source);});
      return [uid,row];
    });
    return {...metadata,entries:Object.fromEntries(exported)};
  }

  function hasRegex(books, macros) {
    return books.some(b=>(b.entries||[]).some(e=>enabled(e)&&[...strings(e.keys),...strings(e.secondaryKeys)].some(k=>isRegex(expand(k,macros)))));
  }
  return {evaluate,importBook,exportBook,defaultCard,cardIdentity,cardAssignments,settings,placement,priority,enabled,expand,identity,splitKeys,keyPattern,hasRegex,positions,labels,roles,triggers,sources,createLorebookCore};
});
