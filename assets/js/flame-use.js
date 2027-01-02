/* Read-only projections shared by the live panels and by snapshots at the start of a fight. */
(function(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(
    require('./flame-core.js'), require('./flame-bonds.js'), require('./doupo-content.js').HEAVENLY_FLAMES);
  else root.FlameUse = factory(root.FlameCore, root.FlameBonds, root.DoupoContent.HEAVENLY_FLAMES);
})(globalThis, function(core, bonds, catalog) {
  'use strict';
  const list = value => Array.isArray(value) ? value : [];
  const enabled = () => typeof FeatureModules === 'undefined' || FeatureModules.isEnabled('atlas');
  const scopes = {battle:['战斗','实战'], alchemy:['炼药'], training:['修炼','控火练习'], fusion:['融合']};
  const aims = {control:'控火练习', body:'异火淬体', aid:'辅助修炼'};
  function turnOf(chat) {
    const messages = list(chat?.messages), last = messages.at(-1);
    const user = messages.findLast(m=>m?.role==='user');
    return last?.role==='assistant' && !last.error && !last.incomplete && chat.id && user?.id ? chat.id+'|'+user.id : '';
  }
  function itemInfo(item) {
    const name = String(item?.name || '');
    let fire = catalog.find(f=>name.includes(f.name)), type = '火种形态待核实';
    if (/^(?:青莲)?(?:空?莲台|莲座|地火莲子|青莲座)$/.test(name) || fire && /莲[台座子]/.test(name)) {
      fire ||= catalog.find(f=>f.rank===19);
      type = '伴生物';
    } else if (/^(血莲丹|冰灵寒泉|纳灵)$/.test(name)) {
      fire = catalog.find(f=>f.rank===19);
      type = '护持材料';
    }
    if (!fire) return;
    const info = [name,item.status,item.type,item.category].join(' ');
    if (/线索|残迹|气息|余烬|残留|图纸|丹方|抄本|残页|假货/.test(info)) type='线索或残迹';
    else if (/子火|分火/.test(info)) type='子火';
    else if (/幼火|幼生/.test(info)) type='幼生火种';
    else if (/本体|本源/.test(info)) type='本体';
    const {sealed,qty,usable} = core.supply(item);
    const protection = sealed?'需先解封再用于护持':usable?'可作收服筹备，使用前核实效力':'无法确认为有效护持材料';
    return {rank:fire.rank, name, type:(sealed?'封存 · ':'')+type, qty:qty??'待核实',
      reason:qty===null?'数量待核实':!qty?'数量不足':type==='护持材料'?protection:
        sealed?'需先解封并确认控火能力':'物品记录不能证明可调动本源'};
  }
  function inspect(player={}, {chat,turn=turnOf(chat),active=enabled()}={}) {
    const state = core.state(player.flameChronicle);
    const current = !chat?.lifeId || chat.lifeId===player.lifeId;
    const model = bonds.inspect({...player, flameChronicle:state},catalog,current?turn:'');
    const items = list(player.inventory).map(itemInfo).filter(Boolean);
    const burden = /重伤|经脉(?:受损|断裂)|魂力枯竭|灵魂受创|走火入魔/.test(player.condition||'');
    for (const f of Object.values(model.fires)) {
      const record = state.records[f.rank];
      const raw = list(record?.events);
      const events = record?.control && !raw.some(e=>e.id===record.control.id) ? [record.control,...raw] : raw;
      f.events = core.eventsFor(f,events);
      f.items = items.filter(i=>i.rank===f.rank);
      f.relevant = !!(record || f.gift || f.items.length);
      f.ever = f.owned || f.events.some(e=>core.eventFact(f,e,player.name).result==='owned');
      const fact = record?.control && core.eventFact(f,record.control,player.name);
      const direct = f.held && (f.owned ? fact?.result==='owned' : fact?.result==='partial');
      const loan = f.granted && ['本体','子火','幼生火种'].includes(f.form);
      const reason=!active?'异火模块已关闭':!current?'人生不符':f.blocked ||
        (f.stage==='lost'?'已经失去':direct||loan?'':f.owned?'收服形态或控火证据待核实':
          f.loan && !f.granted?'借用已结束':f.gift?'礼包技能保留，尚无控火实证':
          f.items.length?'仅有物品记录，未证实控火':'尚无可调动的火种');
      f.reason = reason || (f.form==='形态未明'?'火种形态待核实':'');
      f.origin = loan?'本场借火 · 仅限'+f.scope:direct?(f.owned?'此生收服':'分火炼化')+' · '+(f.stable?'稳定控火':'控火稳定性待核实'):core.stages[f.stage];
      f.allowed = Object.fromEntries(Object.entries(scopes).map(([use,names])=>[use,
        !f.reason && (loan?names.includes(f.scope):direct && f.usable)]));
      f.available = Object.values(f.allowed).some(Boolean);
      if (!f.available && !f.reason) f.reason='控火能力待核实';
      f.key = String(f.rank);
    }
    const fires = Object.values(model.fires).filter(f=>f.relevant);
    const groups = model.groups.filter(g=>g.ready && g.members.every(rank=>model.fires[rank]?.allowed.fusion));
    return {...model,active:active&&current,items,entries:fires,ready:groups,burden,turn};
  }
  function requireUse(model,rank,use) {
    const f=model.fires[rank];
    if (!f?.allowed[use]) throw Error(f?.reason || (f?.granted?'借火许可不含此用途':'请重新核对火种'));
    return f;
  }
  function train(model,rank,goal) {
    const f=requireUse(model,rank,'training');
    if (!Object.hasOwn(aims,goal)) throw Error('请重新选择修炼目标');
    if (model.burden) throw Error('当前身体负担过重，先调养复查');
    if (goal!=='control' && (!f.stable || !f.owned)) throw Error('须先证实本体可稳定控火');
    if (goal==='aid' && f.rank!==14 && !model.method.learned) throw Error('尚缺辅助修炼的法门依据');
    return f.name+'（'+f.form+' · '+f.origin+'） · '+aims[goal];
  }
  function matchesForm(proof, fire) {
    for (const name of [fire.name,'异火']) {
      for (const tail of proof.split(name).slice(1)) {
        const stated=tail.match(/^的?(本体|本源|成熟火|子火|分火|幼生火种|幼火)/)?.[1];
        if (stated && bonds.formOf(stated)!==fire.form) return false;
      }
    }
    return true;
  }
  // Only the registered technique's description is evidence for affinity.
  function equip(player,skills,chat,verify,active=enabled()) {
    const model=inspect(player,{chat,active});
    const singles=model.entries.filter(f=>f.allowed.battle).map(f=>({
      key:f.key, members:[f.rank], name:f.name, source:f.form+' · '+f.origin,...(f.granted?{loanId:f.loan.id}:{})
    }));
    const groups=model.ready.map(g=>({key:g.key,members:g.members,
      name:g.members.map(rank=>model.fires[rank].name).join('＋'),source:'此生稳定融合'}));
    const sources=[...singles,...groups];
    const reasons=model.entries.filter(f=>!f.allowed.battle).map(f=>f.name+' · '+(f.reason||f.origin));
    const moves=skills.map(sk=>{
      const proof=sk.evidence.split(sk.name).join('');
      const named=catalog.filter(f=>proof.includes(f.name)).map(f=>f.rank);
      const fusion=/佛怒火莲/.test(sk.name)||/融合异火|异火融合|融合.{0,16}(?:种火焰|种异火)|多火合招/.test(proof)||named.length>1;
      const required=fusion || named.length>0 || /须用异火|需(?:要)?异火|以异火|借助异火|依赖异火|异火的?(?:本体|本源|成熟火|子火|分火|幼生火种|幼火)/.test(proof);
      const adaptable=required || /火属性|火系|火球|火焰|火浪|灼烧|持续燃烧|附(?:着|加)异火/.test(proof);
      if (!adaptable || !required && (!model.active || !model.entries.length)) return sk;
      const reason = !model.active?'异火模块关闭或人生不符':
        !verify(sk,player)||/不能|无法|不支持|不得|研究|理论|设想|尝试|临时|只见|并未|尚未|未能|原理|不可|不适合|不适配/.test(proof)?'需核实斗技习得与附火依据':
        !sk.power || sk.effect==='haste'?'仅攻击招式可附火':'';
      const candidates=reason?[]:(fusion?groups:singles).filter(s=>!named.length ||
        named.every(rank=>s.members.includes(rank)) && (named.length<2 || named.length===s.members.length));
      const options=candidates.filter(s=>s.members.every(rank=>matchesForm(proof,model.fires[rank])));
      return {...sk,requiresFire:required,fireKeys:options.map(s=>s.key),
        fireNote:reason || (options.length?'':candidates.length?'火种形态与本招要求不符':fusion?'须有仍可调用的稳定融合记录':'缺少可用于本招的火种')};
    });
    if (!singles.length && !reasons.length && moves.some(sk=>/火焰|火属性|灼烧|异火|火球|火浪/.test(sk.evidence))) reasons.push('暂无经证实可用于实战的异火');
    if (singles.length && !moves.some(sk=>sk.fireKeys?.length)) reasons.push('尚无适配的已登记火系攻击斗技');
    return {skills:moves, ...(model.active && (sources.length||reasons.length)?{flames:sources,fireReasons:reasons}:{})};
  }
  function record(player, row) {
    const logs=list(player.flameActions);
    if (logs.some(e=>e?.id===row.id)) return;
    const {loans,...entry}=row;
    for(const loan of list(player.flameChronicle?.bonds)){
      if(loan?.result==='borrowed' && list(loans).includes(loan.id))loan.expired=true;
    }
    player.flameActions=logs.concat(entry);
  }

  function atNode(model,node,known) {
    if (!model.active || !node || !list(known).includes(node.id)) return [];
    return model.entries.flatMap(f=>f.events.filter(e=>core.nodeFor({...e,usable:e.usable||e.refuted||e.expired},[node],known)
      && e.source!=='refuted' && e.evidence.includes(f.name)).map(e=>({...e,rank:f.rank})));
  }
  function contacts(player,model,npcs=[]) {
    if (!model.active) return [];
    const known=list(player.relationships).filter(r=>r?.name);
    for(const npc of npcs) if(player.exploration?.trust?.[npc.id]>0 && !known.some(r=>r.name===npc.name)) known.push(npc);
    const rows=[];
    for(const r of known) {
      if (r.name===player.name || ['单方听闻','线索待确认'].includes(r.status) || /未知|不明|未确认|陌生人/.test(r.name) ||
          known.filter(o=>o.name===r.name).length!==1) continue;
      for(const f of model.entries) for(const e of f.events) {
        if(!e.usable || e.source==='rumor' || /据说|听说|传闻|打算|否认|尚未|未能|并未|没有|或许|假如|可能|准备|如果|[?？]/.test(e.evidence)) continue;
        const clause=e.evidence.split(/[，。；！？\n]/).find(s=>s.trim().startsWith(r.name))?.trim();
        const verb=clause?.slice(r.name.length).replace(/^(?:已经|正在|目前|成功|现在|已|曾|正|现)+/,'');
        if(e.source!=='told' && player.name && e.evidence.startsWith(player.name) &&
            ['借用','借得','获准借用'].some(v=>e.evidence.includes(v+r.name+'的'+f.name))){
          rows.push({key:String(r.id||'').startsWith('rel-user-')?r.id:r.name,name:r.name,role:'借火',rank:f.rank,event:e});
          continue;
        }
        if(!verb) continue;
        let role='';
        if(/^(?:告诉|告知|说|提供|指出|提到|透露|带路|指引|提醒)/.test(verb)) role='提供线索';
        else if(e.source!=='told') {
          if(/^(?:在.{1,16})?(?:为|替|给).{0,18}护法/.test(verb) && clause.includes(player.name)) role='护法';
          else if(clause.includes(f.name)) {
            if(/^(?:持有|掌控|收服|炼化了)/.test(verb) && !/失败|尝试/.test(verb)) role='曾证实持有';
            if(/^(?:借给|借出|将.+借给|允许.+借用)/.test(verb)) role='借火';
            if(/^(?:与.{1,16})?(?:争夺|争抢|竞争|抢夺)/.test(verb)) role='竞争争夺';
          }
        }
        if(role) rows.push({key:String(r.id||'').startsWith('rel-user-')?r.id:r.name,name:r.name,role,rank:f.rank,event:e});
      }
    }
    return rows;
  }
  const factLabels={owned:'亲自收服',lost:'失去火种',partial:'炼化分火',attempt:'尝试收服',contact:'亲自接触',failed:'炼化失败',interrupted:'炼化中断'};
  function involvesFire(event) {
    return event?.source==='story' && ['alchemy','meditation'].includes(event.kind) &&
      typeof event.evidence==='string' && catalog.some(f=>event.evidence.includes(f.name));
  }
  function history(player,model) {
    if (!model.active) return [];
    const rows=new Map(), links=new Map(model.rows.map(row=>[row.id,row]));
    function add(e,members,label) {
      const id=e.turn?JSON.stringify([e.turn,e.evidence.replace(/[。；;]$/,'')]):e.id||JSON.stringify([e.time,e.evidence]);
      const prior=rows.get(id);
      const ranks=bonds.members([...(prior?.members||[]),...members]);
      rows.set(id,{id,members:ranks,time:e.time||'时间未明',text:e.evidence,label,turn:e.turn||'',local:!!e.local});
    }
    for(const f of model.entries) for(const e of f.events) {
      if(links.has(e.id)) continue;
      const fact=core.eventFact(f,e,player.name);
      const label=e.expired?'已过期':e.refuted?'已推翻':factLabels[fact.result]||
        (['rumor','told'].includes(e.source)?core.sources[e.source]:
          e.kind==='contest'?'争夺记录':e.kind==='control'?'控火记录':
          /持有|掌控|炼化|收服|失去/.test(e.evidence)?'他人或待核实':'寻火线索');
      add(e,[f.rank],label);
    }
    for(const e of model.rows) {
      const label=e.result==='borrowed'?(model.fires[e.order[0]]?.granted && model.fires[e.order[0]].loan?.id===e.id?'本场借火':'借火已结束'):
        e.result==='pending' && ['told','rumor','refuted'].includes(e.source)?core.sources[e.source]:bonds.labels[e.result];
      add(e,e.order,label);
    }
    for(const e of list(player.residence?.events)) {
      if(!involvesFire(e)) continue;
      const ranks=catalog.filter(f=>e.evidence.includes(f.name)).map(f=>f.rank);
      const actor=[player.name,'你'].some(name=>name && e.evidence.startsWith(name) &&
        /^(?:已|成功|亲自|开始|尝试|使用|动用|调动|用|以|借助|催动|运转|引导|控制)/.test(e.evidence.slice(name.length)));
      const label=/听说|传闻|据说/.test(e.evidence)?'传闻':actor?'本人经过':'他人或待核实';
      add(e,ranks,(e.kind==='alchemy'?'炼药':'修炼')+' · '+label);
    }
    for(const e of list(player.flameActions)) {
      if(!e?.id||!e.text||!['battle','training'].includes(e.kind))continue;
      add({id:e.id,evidence:e.text,time:e.time,local:true},list(e.members),e.kind==='battle'?'实战结算':'修行记录');
    }
    return [...rows.values()].reverse();
  }
  return {inspect,turnOf,requireUse,train,aims,equip,record,atNode,contacts,history,itemInfo,involvesFire,enabled};
});
