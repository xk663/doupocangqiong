(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.StoryMacros = api;
})(globalThis, function() {
  'use strict';
  const unsafe = /^(?:__proto__|prototype|constructor|api_?key|authorization|password|secret|token|key|lifeId|chatId|settings|turnBefore|playerState|lorebookId|bookId|presetId|chats|presets|snapshots|tavern|lorebooks|desireLust|desirePleasure)$/i;
  const validName = name => typeof name === 'string' && !!name.trim() && name.length <= 100 &&
    !/[\x00-\x1f{}]/.test(name) && !name.includes('::') && !unsafe.test(name.trim());
  const spelling = /^(get|set|has|add|inc|dec|delete|flush)(global)?var$/i;
  const string = value => value == null ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value);
  const escapes={'{':'L','}':'R','\uE101':'E','+':'P','-':'M','=':'Q',':':'C'};
  const symbols=Object.fromEntries(Object.entries(escapes).map(([symbol,code])=>[code,symbol]));
  const literal = value => string(value).replace(/[\uE101{}+=:\-]/g,mark=>'\uE101'+escapes[mark]);
  const decode = value => value.replace(/\uE101([LREPMQC])/g,(_,mark)=>symbols[mark]);
  function pathOf(name) {
    if (!validName(name)) return [];
    const path=[];
    const segment=/(?:^|\.)([^.[\]]+)|\[(?:"([^"]+)"|'([^']+)')\]/gy;
    let offset=0;
    while(offset<name.length) {
      const match=segment.exec(name);
      if(!match || (!offset && !match[1])) return [];
      const key=match[1]??match[2]??match[3];
      if(!validName(key) || key!==key.trim() || path.length===8) return [];
      path.push(key);
      offset=segment.lastIndex;
    }
    return path;
  }
  function locate(values,name,locks=[],meter=false) {
    const path=meter && /^(desireLust|desirePleasure)$/.test(name) ? [name] : pathOf(name);
    if(!path.length)return {error:'变量名无效或受保护'};
    const root=path[0], leaf=path.at(-1);
    const locked=locks.some(key=>{
      if(key===name || key===root)return true;
      if(typeof key!=='string' || !key.startsWith(root))return false;
      const parts=pathOf(key);
      return parts.length>0 && parts.every((part,index)=>index>=path.length || path[index]===part);
    });
    function fallback(missing) {
      if(path.length===1)return missing;
      const legacy=Object.hasOwn(values,name)?name:path.every(part=>!/[.\[\]]/.test(part)) && path.join('.');
      return legacy && Object.hasOwn(values,legacy)?{name,path:[legacy],exists:true,locked,value:values[legacy]}:missing;
    }
    let table=values;
    for (const part of path.slice(0,-1)) {
      table=Object.hasOwn(table,part)?table[part]:{};
      if(!table||typeof table!=='object'||Array.isArray(table))return fallback({error:name+' 不是对象路径'});
    }
    const exists=Object.hasOwn(table,leaf);
    const entry={name,path,exists,locked,value:exists?table[leaf]:undefined};
    return exists?entry:fallback(entry);
  }
  function assign(values,entry,value) {
    const {path}=entry;
    let table=values;
    for(const part of path.slice(0,-1)) {
      const child=Object.hasOwn(table,part)?table[part]:{};
      table=table[part]={...child};
    }
    if(value===undefined)delete table[path.at(-1)];
    else table[path.at(-1)]=value;
  }
  function validate(values) {
    if(Object.keys(values).length>512)throw Error('变量数量超过 512 个，请删减后重试');
    if(JSON.stringify(values).length>65536)throw Error('变量总长度超过限制，请删减后重试');
  }
  function rankField(name) {
    if (/^(?:境界|斗气境界|斗气实力|斗气修为|修炼境界|修为|realm)$/i.test(name)) return '境界';
    if (/^(?:灵魂境界|灵魂修为|soulRealm)$/i.test(name)) return '灵魂境界';
  }
  function facts(player,location,economy={}) {
    return {姓名:player.name,境界:player.realm,地点:location,年龄:player.age,灵魂境界:player.soulRealm,
      金币:economy.gold,银币:economy.silver,铜币:economy.copper,灵石:economy.spiritStones};
  }
  function editValue(raw,previous) {
    if(raw.length>4096)throw Error('变量值最多 4096 字符');
    if(previous===undefined || typeof previous==='string')return raw;
    let value;
    try {value=JSON.parse(raw);} catch {throw Error('请保留原值的数据格式');}
    if(typeof value!==typeof previous || Array.isArray(value)!==Array.isArray(previous) ||
      (value===null)!==(previous===null))throw Error('请保留原值的数据类型');
    function check(item,depth) {
      if(depth>8)throw Error('变量路径最多 8 层');
      if(typeof item==='number' && !Number.isFinite(item))throw Error('数值超出范围');
      if(item && typeof item==='object')for(const [key,child] of Object.entries(item)){
        if(!validName(key))throw Error('变量名无效或受保护');
        check(child,depth+1);
      }
    }
    check(value,1);
    return value;
  }
  const brief=value=>value===undefined?'—':JSON.stringify(value).slice(0,80);
  function change(scope,entry,next,source,blocked=false) {
    const row={scope,name:entry.name,source,from:brief(entry.value),to:brief(next)};
    if(blocked)row.blocked=true;
    return row;
  }
  function applyOperations(values,operations,{locks=[],changes=[],source='回复'}={}) {
    const next={...values};
    for(const op of operations||[]) {
      const name=String(op.key??'').trim();
      const entry=locate(next,name,locks,true);
      if(entry.error)continue;
      if(entry.locked) {
        changes.push(change('local',entry,entry.value,source,true));
        continue;
      }
      const old=entry.value;
      let value;
      if(op.type==='set') {
        value=op.value;
        if(string(value).length>4096)throw Error('变量值最多 4096 字符');
      } else if(op.type==='toggle')value=!(old===true||old==='true'||old===1);
      else if(op.type==='addSmallSum') {
        value=Number(old??0)+op.amount;
        if(!Number.isFinite(value))throw Error(name+' 无法进行数值运算');
      } else continue;
      if(old && typeof old==='object' && typeof value!=='object')throw Error(name+' 是对象，请指定子项');
      assign(next,entry,value);
      if(value!==old)changes.push(change('local',entry,value,source));
    }
    return next;
  }
  function settledChange(row,{before,proposed,after}) {
    if(row.scope!=='local' || row.blocked)return row;
    const value=table=>locate(table,row.name,[],true).value;
    const actual=value(after);
    if(JSON.stringify(actual)===JSON.stringify(value(proposed)))return row;
    if(JSON.stringify(actual)===JSON.stringify(value(before))) {
      return {...row,from:brief(actual),to:brief(actual),blocked:true,reason:'protected'};
    }
    return {...row,to:brief(actual)};
  }
  function record(chat,changes,turnId,settlement) {
    const history=Array.isArray(chat.variableHistory)?chat.variableHistory:[];
    const previous=turnId?history.filter(row=>row.turnId!==turnId):history;
    if(!changes.length && previous.length===history.length)return;
    const time=Date.now();
    const recent=changes.slice(-50).map(row=>settlement?settledChange(row,settlement):row);
    chat.variableHistory=previous.concat(recent.map(row=>({...row,time,...(turnId?{turnId}:{})}))).slice(-50);
  }
  const pair = (source, separator) => {
    const index = source.indexOf(separator);
    return index === -1 ? [source] : [source.slice(0,index),source.slice(index+separator.length)];
  };

  function condition(input,depth=0) {
    if(depth>20)throw Error('条件过于复杂');
    const expression=input.trim();
    let level=0,split=-1,join=-1;
    for(let index=0;index<expression.length;index++){
      if(expression[index]==='(')level++;
      if(expression[index]===')'&&--level<0)throw Error('条件括号不匹配');
      if(!level&&expression.startsWith(' or ',index))split=index;
      if(!level&&expression.startsWith(' and ',index))join=index;
    }
    if(level)throw Error('条件括号不匹配');
    const check=part=>condition(part,depth+1);
    if(split>=0)return check(expression.slice(0,split))||check(expression.slice(split+4));
    if(join>=0)return check(expression.slice(0,join))&&check(expression.slice(join+5));
    if(expression.startsWith('not '))return !check(expression.slice(4));
    if(expression.startsWith('(')&&expression.endsWith(')'))return check(expression.slice(1,-1));
    const predicate=expression.match(/^(.*?)\s+(contains|startsWith)\s+(.+)$/);
    if(predicate)return predicate[2]==='contains'?predicate[1].includes(predicate[3]):predicate[1].startsWith(predicate[3]);
    const match = expression.match(/^([\s\S]*?)\s*(==|!=|>=|<=|>|<)\s*([\s\S]*)$/);
    if (!match) return !/^(?:false|0|null|undefined|no|)$/i.test(expression.trim());
    const [,left,operator,right] = match;
    const numeric = left !== '' && right !== '' && Number.isFinite(Number(left)) && Number.isFinite(Number(right));
    const equal = numeric ? Number(left) === Number(right) : left === right;
    if (operator === '==') return equal;
    if (operator === '!=') return !equal;
    if (!numeric) throw Error('比较条件需要数值');
    if (operator === '>') return Number(left) > Number(right);
    if (operator === '<') return Number(left) < Number(right);
    return operator === '>=' ? Number(left) >= Number(right) : Number(left) <= Number(right);
  }

  function parse(source) {
    let cursor = 0;
    const tokens = /\{\{|\}\}/g;
    function sequence(depth, block) {
      if (depth > 24) throw Error('宏嵌套超过 24 层');
      const nodes = [];
      while (cursor < source.length) {
        tokens.lastIndex = cursor;
        const token = tokens.exec(source);
        if (!token) break;
        if (token.index > cursor) nodes.push(source.slice(cursor,token.index));
        cursor = tokens.lastIndex;
        if (token[0] === '}}') {
          if (block === 'macro') return {nodes};
          nodes.push('}}');
          continue;
        }
        const args = sequence(depth+1,'macro').nodes;
        const literal = source.slice(token.index,cursor);
        const head = typeof args[0] === 'string' ? args[0].trimStart() : '';
        if (block === 'if' && /^(else|\/if)$/i.test(head.trim()) && args.length === 1) {
          return {nodes,alternate:head.trim().toLowerCase() === 'else'};
        }
        if (/^if\s/i.test(head)) {
          const yes = sequence(depth+1,'if');
          const no = yes.alternate ? sequence(depth+1,'if') : {nodes:[]};
          if (no.alternate) throw Error('重复的 else');
          nodes.push({args,yes:yes.nodes,no:no.nodes});
        } else nodes.push({args,literal});
      }
      if (block) throw Error('宏缺少结束标记');
      nodes.push(source.slice(cursor));
      return {nodes};
    }
    return sequence(0,null).nodes;
  }

  const hasMacro = text => /\{\{\s*(?:[.$]|game\.|if\s|(?:get|set|inc|dec|add|has|flush|delete)?(?:global)?var(?:exists)?::)/i.test(text);
  function create({local={},shared={},localLocks=[],sharedLocks=[],game={}}={}) {
    const values = {local:{...local},shared:{...shared}};
    const locks = {local:Array.isArray(localLocks)?localLocks:[],shared:Array.isArray(sharedLocks)?sharedLocks:[]};
    const changes = [], warnings = new Set();
    let source='预设';
    let writes=0, count=0, output=0;
    function evaluate(node, readOnly) {
      if (++count > 4096) throw Error('宏数量超过限制');
      if (node.yes) {
        const predicate = decode(render(node.args,true)).trim().slice(2).trim();
        let accepted;
        try {accepted=condition(predicate);}catch(error){warnings.add(error.message);return '';}
        return render(accepted ? node.yes : node.no,readOnly);
      }
      const head = typeof node.args[0] === 'string' ? node.args[0].trimStart() : '';
      if (/^game\./i.test(head)) {
        const name = head.slice(5).trim();
        const field = rankField(name) || name;
        return Object.hasOwn(game,field) ? string(game[field]) : '';
      }
      const shorthand = /^[.$]/.test(head);
      const command = pair(head,'::')[0].trim().toLowerCase().replace(/^(global)?varexists$/, 'has$1var');
      const match = spelling.exec(command);
      if (!shorthand && !match) return node.literal;
      const scope = (shorthand ? head.startsWith('$') : match[2]) ? 'shared' : 'local';
      let op = shorthand ? 'get' : match[1];
      const raw = render(node.args,true).trim();
      let [key,argument] = shorthand ? [raw.slice(1)] : pair(pair(raw,'::')[1] || '','::');
      if(shorthand) {
        const assignment=head.slice(1).match(/^((?:\["[^"]+"\]|\['[^']+'\]|[^\[])+?)(\+\+|--|\+=|-=|(?<![=!<>])=(?!=)|\?\?=)/);
        if(assignment) {
          key=assignment[1];
          op=({'++':'inc','--':'dec','+=':'add','-=':'subtract','=':'set','??=':'default'})[assignment[2]];
          argument=raw.slice(1+assignment[0].length).trimStart();
          if(((op==='inc'||op==='dec') && argument) || ((op==='add'||op==='subtract') && !argument)) {
            warnings.add(key.trim()+'：数值运算格式无效');return '';
          }
        }
      }
      const name=decode(key).trim(), entry=locate(values[scope],name,locks[scope]);
      if(argument!==undefined)argument=decode(argument);
      if(entry.error){warnings.add(entry.error);return '';}
      // Legacy templates use both scopes for these names. Keep their custom data separate.
      const field=rankField(name);
      if(field && Object.hasOwn(game,field)) {
        if(op==='get')return string(game[field]);
        if(op==='has')return String(game[field]!=null && game[field]!=='');
      }
      if(op==='get')return string(entry.value);
      if(op==='has')return String(entry.exists);
      if(op==='default' && entry.exists)return '';
      if(readOnly || entry.locked){
        warnings.add(name+'：'+(readOnly?'只读位置不写入':'变量已锁定'));
        if(!readOnly)changes.push(change(scope,entry,entry.value,source,true));
        return '';
      }
      if(++writes>256)throw Error('单轮变量写入超过 256 次');
      let next;
      if(op==='delete'||op==='flush'){
        if(!entry.exists)return '';
      }else if(op==='set'||op==='default'){
        if(argument===undefined || argument.length>4096)throw Error(name+'：缺少值或超过 4096 字符');
        next=argument;
      }else{
        const delta=op==='inc'?1:op==='dec'?-1:op==='subtract'?-Number(argument):Number(argument);
        next=Number(entry.value??0)+delta;
        if(!Number.isFinite(next)){warnings.add(name+'：无法进行数值运算');return '';}
      }
      if(next!==undefined && entry.value && typeof entry.value==='object'){
        warnings.add(name+' 是对象，请指定子项');return '';
      }
      assign(values[scope],entry,next);
      if(next!==entry.value)changes.push(change(scope,entry,next,source));
      return '';
    }
    function render(nodes, readOnly=false) {
      let text='';
      for (const node of nodes) {
        const part=typeof node === 'string' ? node : evaluate(node,readOnly);
        output+=part.length;
        if (output > 1000000) throw Error('宏展开内容过长');
        text+=part;
      }
      return text;
    }
    function expand(text,options={}) {
      source=options.source||'预设';
      if (!hasMacro(text)) return decode(text);
      let nodes;
      try { nodes=parse(text); }
      catch (error) { warnings.add(error.message); return decode(text); }
      return decode(render(nodes,!!options.readOnly));
    }
    function result() {
      const draft={changes:changes.filter(row=>!row.blocked),warnings:[...warnings]};
      if(changes.some(row=>row.blocked))draft.blocked=changes.filter(row=>row.blocked);
      for (const scope of ['local','shared']) {
        if (draft.changes.some(row=>row.scope===scope)) {
          validate(values[scope]);
          draft[scope]=values[scope];
        }
      }
      return draft;
    }
    return {expand,result};
  }
  return {create,validName,hasMacro,literal,locate,assign,validate,facts,rankField,editValue,change,applyOperations,record};
});
