var BattleBridge=(function(){
'use strict';let practice=null,saving=false,overlay=null,frame=null,token='',openChat='',autoSent=new Set();const copy=x=>TavernCore.clone(x);
const cfg=()=>BattleCore.settings(GameState.settings.battle),chat=()=>typeof getActiveChat==='function'?getActiveChat():null,current=()=>chat()?.battle;
function unresolved(){return ['active','report-pending'].includes(current()?.status);}
function isBusy(){return saving||unresolved();}
function guard(){if(isBusy()){showToast('请先完成当前战斗并发送战报，或回到战斗界面继续','info');return true;}return false;}
function idle(){if(tavernState.isEditingMemory)throw Error('记忆正在保存，请稍后操作');if(saving||tavernState.isSending||tavernState.isLoading||!db||typeof SaveManager!=='undefined'&&SaveManager.isBusy()||typeof WorldMapBridge!=='undefined'&&WorldMapBridge.isMoving())throw Error('请先等待当前保存、推演或移动完成');}
async function commit(battle, player) {
  idle();
  const source = chat();
  if (!source) throw Error('当前没有会话');
  const previous = JSON.stringify(source.battle), owner = GameState.player;
  const fingerprint = JSON.stringify(owner);
  saving = true;
  try {
    BattleCore.validate(battle);
    const next = copy(source);
    next.battle = battle;
    next.updatedAt = Date.now();
    if (player) next.playerState = copy(player);

    // Starting or continuing a battle only edits the chat. Its historical
    // world snapshot must never replace progress made in another conversation.
    let openWorldState;
    if (battle?.status === 'report-pending' && source.battle?.status !== 'report-pending') {
      const record = BattleCore.resultRecord(battle);
      if (typeof MemoryCore !== 'undefined') {
        next.memoryTable = MemoryCore.addFact(next.memoryTable,
          '战斗记录：'+record.participants.join(' 与 ')+'，结果为'+record.result+
          '；玩家气血比例 '+Math.round(record.playerState.hpRatio*100)+'%，斗气比例 '+Math.round(record.playerState.qiRatio*100)+'%。');
      }
      if (typeof OpenWorldRuntime !== 'undefined') {
        next.openWorldState = OpenWorldRuntime.record(GameState.openWorldState || next.openWorldState, {
          id:'battle-'+battle.id, reason:'战斗结算',
          fact:{id:'battle-fact-'+battle.id,statement:'战斗发生于'+(record.locationId||'当前场景')+'，结果：'+record.result,visibility:'public'}
        });
        openWorldState = OpenWorldRuntime.normalize(next.openWorldState);
      }
    }
    const result = await GameTransactions.commit({
      chat:next, player, openWorldState,
      check() {
        if (chat()?.id !== source.id || JSON.stringify(chat().battle) !== previous ||
            GameState.player !== owner || JSON.stringify(owner) !== fingerprint || tavernState.isSending)
          throw Error('会话或角色已变化，请重新打开战斗');
      },
      checkStored(stored) {
        if (!stored || JSON.stringify(stored.battle) !== previous) throw Error('其他页面已更新战斗，请刷新后继续');
      }
    });
    if (result.mirrored === false) showToast('战斗已保存到数据库，本地备份失败','info');
    return next;
  } finally {
    saving = false;
    refresh();
  }
}
function send(type,extra={}){
 frame?.contentWindow?.postMessage({channel:'doupo-battle',token,type,...extra},location.origin);
}
function close(){
 if(saving)return;
 overlay?.close();overlay?.remove();
 overlay=null;frame=null;token='';openChat='';practice=null;
}
function reportText(b,choice){
 if(b.state.phase!=='ended'||practice)return '';
 if(b.reportUserId)return chat()?.messages.find(m=>m.id===b.reportUserId)?.content||'';
 return BattleCore.report(b,choice);
}
function deliver(type,b,play=false){
 const settings=practice?.settings||cfg(),ended=b.state.phase==='ended';
 delete settings.skillApiId;
 const battle=copy(b);
 // The frame never needs legacy snapshots, future plans or the generator position.
 delete battle.state.visualStart;delete battle.state.trace;delete battle.state.rngIndex;
 delete battle.seed;delete battle.state.seed;
 if(!settings.showIntent)delete battle.state.enemyIntent;
 send(type,{battle,settings,play,practice:!!practice,theme:document.documentElement.dataset.theme||'light',
  report:reportText(b),choices:ended&&!b.reportUserId?BattleCore.aftermath(b):[]});
}
function mount(b,play){
 token=crypto.randomUUID();
 overlay=document.createElement('dialog');overlay.className='battle-overlay';
 overlay.setAttribute('aria-label',practice?'演武场':'本地战斗');
 overlay.oncancel=e=>{e.preventDefault();close();};
 const bar=document.createElement('div');bar.className='battle-modal-bar';
 const title=document.createElement('strong');
 title.textContent=practice?'演武场 · 隔离试招':b.state.player.name+' · '+b.enemyName;
 const exit=document.createElement('button');
 exit.textContent=practice?'退出试招':'收起 · 进度已保存';exit.onclick=close;
 bar.append(title,exit);
 frame=document.createElement('iframe');frame.title=practice?'演武场试招':'本地回合制战斗';
 frame.src='assets/battle/index.html';
 const session=token;
 frame.addEventListener('load',()=>{
  if(token!==session||(!practice&&chat()?.id!==openChat))return;
  deliver('init',practice?.battle||current(),play);
  play=false;
 });
 overlay.append(bar,frame);document.body.appendChild(overlay);overlay.showModal();exit.focus();
}
function rehearse(settings,skill,scenario){
 if(saving||overlay)return;
 const initial=BattlePractice(skill,scenario);
 practice={settings:BattleCore.settings(settings),battle:initial,initial,scenario};
 mount(practice.battle,false);
}
function open(play=false){
 try{
  idle();
  const b=current();
  if(!b?.state||!['active','report-pending','reported'].includes(b.status))return;
  BattleCore.validate(b);
  close();openChat=chat().id;mount(b,play===true);
 }catch(e){showToast(e.message,'error');}
}
async function accept(){
 try{
  idle();
  if(!cfg().enabled)throw Error('请先在偏好设置中启用战斗模式');
  const b=current();
  if(!chat().messages.some(m=>m.id===b?.sourceMessageId))throw Error('遭遇来源已失效');
  const next=BattleCore.begin(b,GameState.player,undefined,chat());
  await commit(next,next.status==='report-pending'?BattleCore.settle(GameState.player,next,typeof getTimeString==='function'?getTimeString():''):null);
  open(true);
 }catch(e){showToast(e.message,'error');}
}
async function decline(){
 try{
  idle();
  if(current()?.status==='offered')await commit({...copy(current()),status:'declined'});
 }catch(e){showToast(e.message,'error');}
}
function refresh(){
 if(overlay&&!practice&&chat()?.id!==openChat)close();
 let node=document.getElementById('battle-banner');
 const input=document.getElementById('tavern-input');
 if(!node&&input){
  node=document.createElement('div');node.id='battle-banner';input.closest('.tavern-input-bar').before(node);
 }
 if(!node)return;
 node.replaceChildren();
 const b=current();
 node.hidden=!b||(!cfg().enabled&&b.status==='offered')||['declined','reported'].includes(b.status);
 if(node.hidden)return;
 const label=document.createElement('div'),head=document.createElement('strong'),hint=document.createElement('small');
 label.append(head,hint);node.append(label);
 function button(text,handler,disabled=false){
  const el=document.createElement('button');el.textContent=text;
  el.disabled=disabled||saving||tavernState.isSending;el.onclick=handler;node.append(el);
 }
 if(b.status==='offered'){
  const p=BattleCore.fighter(GameState.player);
  head.textContent='遭遇 · '+b.enemyName+' · '+b.realm;
  hint.textContent='气血 '+p.hp+'/'+p.maxHp+' · 斗气 '+p.qi+'/'+p.maxQi+
   (p.hp?'':' · 气血耗尽，请先在正文中明确恢复气血');
  const line=document.createElement('q');line.textContent=b.evidence;label.append(line);
  button('进入战斗',accept,!p.hp);button('留在正文',decline);
 }else{
  const active=b.status==='active';
  head.textContent=(active?'交战中 · ':'战报待续写 · ')+b.enemyName;
  hint.textContent=active?'本地进度已保存':'气血与斗气已结算，发送战报将调用模型';
  button(active?'继续对战':'处理战报',()=>open());
  if(b.reportUserId)button('重试战后续写',()=>sendReport());
 }
}
async function sendReport(choice){try{idle();const b=current();if(b?.status!=='report-pending')return;const id=b.id;close();if(b.reportUserId){const last=chat().messages.at(-1);if(last?.role!=='user'||last.battleReportId!==id)throw Error('战报对应楼层已变化，请通过存档回溯核对');await runTavernTurn('',true,'battle-report',{battleReportId:id});}else await runTavernTurn(BattleCore.report(b,choice),false,'battle-report',{battleReportId:id});}catch(e){showToast('战报未发送：'+e.message,'error');}finally{refresh();}}
function allowed(meta,regenerate){const b=current();if(saving)return false;if(b?.status==='active')return false;if(b?.status==='report-pending')return meta?.battleReportId===b.id||regenerate&&chat()?.messages.at(-1)?.battleReportId===b.id;return true;}
function attachReport(working,user,meta){if(meta?.battleReportId&&working.battle?.id===meta.battleReportId){user.battleReportId=meta.battleReportId;working.battle.reportUserId=user.id;}}
function completeReport(working,assistant){const last=working.messages.at(-1);if(working.battle?.status==='report-pending'&&last?.battleReportId===working.battle.id){working.battle.status='reported';working.battle.responseMessageId=assistant.id;}}
function settingsUI(body){
 BattlePreferences.render(body,{settings:cfg(),pending:unresolved()?current().status:null,open,rehearse,
  ledger:()=>({known:BattleCore.registered(GameState.player),rows:BattleCore.auditSkills(GameState.player,chat()),chat:chat()}),
  auditSkills,save(next){
   if(saving||tavernState.isSending)throw Error('请等待当前操作结束');
   if(unresolved()&&!next.enabled)throw Error('请先完成当前战斗并处理战报，再关闭战斗模式');
   const previous=GameState.settings.battle;
   GameState.settings.battle=next;
   try{if(!saveToLocalStorage())throw Error('战斗设置保存失败');}
   catch(e){GameState.settings.battle=previous;throw e;}
   refresh();
   if(!practice)send('preferences',{settings:next});
  }});
}
window.addEventListener('message',async e=>{
 const m=e.data;
 if(!frame||e.source!==frame.contentWindow||e.origin!==location.origin||
    m?.channel!=='doupo-battle'||m.token!==token)return;
 try{
  // Practice is a closed protocol. Nothing below this branch may touch the live session.
  if(practice){
   if(m.type==='close')return close();
   if(m.revision!==practice.battle.revision)return;
   if(m.type==='reset')practice.battle=practice.initial;
   else if(m.type==='action'){
    const miss=practice.scenario==='miss'&&!practice.battle.state.events.length&&m.action?.type==='skill';
    let first=true;
    const roll=()=>{if(first){first=false;return .99;}return .5;};
    practice.battle=BattleCore.transition(practice.battle,m.action,miss?roll:undefined);
   }
   else return;
   deliver('state',practice.battle,m.type==='action');
   return;
  }
  if(chat()?.id!==openChat)return;
  const b=current();
  if(m.type==='close')return close();
  if(!b||m.revision!==(b.revision||0)||saving)return;
  if(m.type==='action'){
   idle();
   const next=BattleCore.transition(b,m.action);
   await commit(next,next.status==='report-pending'?BattleCore.settle(GameState.player,next,typeof getTimeString==='function'?getTimeString():''):null);
   if(token===m.token)deliver('state',next,true);
  }else if(b.status==='report-pending'){
   if(m.type==='preview')send('preview',{report:reportText(b,m.choice),choice:m.choice});
   else if(m.type==='complete'&&cfg().autoReport&&!b.reportUserId&&!autoSent.has(b.id)){
    autoSent.add(b.id);await sendReport();
   }else if(m.type==='report')await sendReport(m.choice);
  }
 }catch(err){
  if(!practice)showToast(err.message,'error');
  send('error',{message:err.message});
 }
});
async function auditSkills(){
 const c=chat();if(!c||!GameState.player)return false;
 const rows=BattleCore.auditSkills(GameState.player,c);
 if(!rows.length){showToast('没有找到尚未收录的明确技能习得记录。可核对正文中的技能名与习得原句。','info');return;}
 const details=rows.map(x=>x.name+'：'+(x.ready?'可收录':x.reason)+'\n来源：'+x.evidence).join('\n\n');
 if(!confirm(details+'\n\n确认收录证据完整的技能，并保存其余待核对记录？'))return;
 let added=0,pending=0;
 const ok=await MemoryUI.update((current,player)=>{
  const result=BattleCore.backfillSkills(player,current);added=result.added;pending=result.pending.length;
  current.pendingBattleSkills=result.pending;return{chat:current,player:result.player};
 },{refreshMemory:false});
 if(ok)showToast('已收录 '+added+' 项，待核对 '+pending+' 项；记录已保存','success');
 return ok;
}
return{cfg,isBusy,unresolved,guard,close,open,accept,decline,refresh,sendReport,allowed,attachReport,completeReport,settingsUI,auditSkills,rehearse,isSaving:()=>saving};
})();
