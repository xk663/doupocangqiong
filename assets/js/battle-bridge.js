var BattleBridge=(function(){
'use strict';let saving=false,overlay=null,frame=null,token='',openChat='',autoSent=new Set();const esc=x=>TavernCore.escapeHtml(x),copy=x=>TavernCore.clone(x);
const cfg=()=>BattleCore.settings(GameState.settings.battle),chat=()=>typeof getActiveChat==='function'?getActiveChat():null,current=()=>chat()?.battle;
function unresolved(){return ['active','report-pending'].includes(current()?.status);}
function isBusy(){return saving||unresolved();}
function guard(){if(isBusy()){showToast('请先完成当前战斗并发送战报，或回到战斗界面继续','info');return true;}return false;}
function idle(){if(tavernState.isEditingMemory)throw Error('记忆正在保存，请稍后操作');if(saving||tavernState.isSending||tavernState.isLoading||!db||typeof SaveManager!=='undefined'&&SaveManager.isBusy()||typeof WorldMapBridge!=='undefined'&&WorldMapBridge.isMoving())throw Error('请先等待当前保存、推演或移动完成');}
function close(){if(saving)return;overlay?.remove();overlay=null;frame=null;token='';openChat='';}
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
function send(type,extra={}){frame?.contentWindow?.postMessage({channel:'doupo-battle',token,type,...extra},location.origin);}
function open(){try{idle();const b=current();if(!b||!['active','report-pending','reported'].includes(b.status))return;BattleCore.validate(b);close();openChat=chat().id;token=crypto.randomUUID();overlay=document.createElement('div');overlay.className='battle-overlay';overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');overlay.setAttribute('aria-label','斗气战斗');const bar=document.createElement('div');bar.className='battle-modal-bar';const title=document.createElement('strong');title.textContent=b.state.player.name+' · '+b.enemyName;const exit=document.createElement('button');exit.textContent='收起 · 进度已保存';exit.onclick=close;bar.append(title,exit);frame=document.createElement('iframe');frame.title='本地回合制战斗';frame.src='assets/battle/index.html';frame.addEventListener('load',()=>send('init',{battle:copy(current()),settings:cfg(),report:current()?.state?.phase==='ended'?BattleCore.report(current()):''}));overlay.append(bar,frame);document.body.appendChild(overlay);exit.focus();}catch(e){showToast(e.message,'error');}}
async function accept(){try{idle();if(!cfg().enabled)throw Error('请先在偏好设置中启用战斗模式');const b=current();if(!chat().messages.some(m=>m.id===b?.sourceMessageId))throw Error('遭遇来源已失效');const next=BattleCore.begin(b,GameState.player);await commit(next,next.status==='report-pending'?BattleCore.settle(GameState.player,next):null);open();if(next.status==='report-pending'&&cfg().autoReport)await sendReport();}catch(e){showToast(e.message,'error');}}
async function decline(){try{idle();if(current()?.status!=='offered')return;await commit({...copy(current()),status:'declined'});}catch(e){showToast(e.message,'error');}}
function refresh(){if(overlay&&chat()?.id!==openChat)close();let node=document.getElementById('battle-banner');const input=document.getElementById('tavern-input');if(!node&&input){node=document.createElement('div');node.id='battle-banner';input.closest('.tavern-input-bar').before(node);}if(!node)return;node.replaceChildren();const b=current();node.hidden=!b||(!cfg().enabled&&b.status==='offered')||['declined','reported'].includes(b.status);if(node.hidden)return;const label=document.createElement('div');const head=document.createElement('strong');head.textContent=b.status==='offered'?'遭遇 · '+b.enemyName:b.status==='active'?'战斗进行中 · '+b.enemyName:'战斗已结束 · 战报待续写';const hint=document.createElement('small');hint.textContent=b.status==='offered'?b.realm+' · 确认后进入本地战斗':b.status==='active'?'进度已保存；战斗期间无需调用模型':'结算已保存；发送战报后由模型续写正文';label.append(head,hint);node.append(label);function button(text,handler){const el=document.createElement('button');el.textContent=text;el.disabled=saving||tavernState.isSending;el.onclick=handler;node.append(el);}if(b.status==='offered'){button('进入战斗',accept);button('留在正文',decline);}else{button('查看战斗',open);if(b.status==='report-pending'){button(b.reportUserId?'重试战后续写':'发送战报并续写',()=>sendReport());if(!b.reportUserId)BattleCore.aftermath(b).forEach((label,i)=>button(label,()=>sendReport(i)));}}}
async function sendReport(choice){try{idle();const b=current();if(b?.status!=='report-pending')return;const id=b.id;close();if(b.reportUserId){const last=chat().messages.at(-1);if(last?.role!=='user'||last.battleReportId!==id)throw Error('战报对应楼层已变化，请通过存档回溯核对');await runTavernTurn('',true,'battle-report',{battleReportId:id});}else await runTavernTurn(BattleCore.report(b,choice),false,'battle-report',{battleReportId:id});}catch(e){showToast('战报未发送：'+e.message,'error');}finally{refresh();}}
function allowed(meta,regenerate){const b=current();if(saving)return false;if(b?.status==='active')return false;if(b?.status==='report-pending')return meta?.battleReportId===b.id||regenerate&&chat()?.messages.at(-1)?.battleReportId===b.id;return true;}
function attachReport(working,user,meta){if(meta?.battleReportId&&working.battle?.id===meta.battleReportId){user.battleReportId=meta.battleReportId;working.battle.reportUserId=user.id;}}
function completeReport(working,assistant){const last=working.messages.at(-1);if(working.battle?.status==='report-pending'&&last?.battleReportId===working.battle.id){working.battle.status='reported';working.battle.responseMessageId=assistant.id;}}
function settingsUI(body){const s=cfg();body.innerHTML='<div class="settings-section-title">战斗</div><div class="settings-card battle-settings"><label><input id="battle-enabled" type="checkbox" '+(s.enabled?'checked':'')+'> 启用本地战斗模式</label><p>正文提出遭遇，你确认后进入一对一战斗。关闭后继续使用正文叙事；已有战斗须先完成。</p><label><input id="battle-animation" type="checkbox" '+(s.animation?'checked':'')+'> 显示 Q 版赛跑动画</label><label>动画播放速度 <select id="battle-playback"><option value="0.5">慢速</option><option value="1">正常</option><option value="2">快速</option></select></label><p>只影响播放等待时间，不改变速度属性与出手顺序。</p><label><input id="battle-intent" type="checkbox" '+(s.showIntent?'checked':'')+'> 显示敌方行动意图</label><label><input id="battle-auto-report" type="checkbox" '+(s.autoReport?'checked':'')+'> 战斗结束后自动发送战报并续写</label><p>战斗全程本地计算。自动续写关闭时，由你点击发送战报；请求失败可重试，结算不会重复。</p><button class="settings-action-btn" id="battle-save">保存战斗设置</button></div><div class="settings-card"><h4>技能与数值</h4><button class="settings-action-btn" onclick="BattleBridge.auditSkills()">从正文核对已学技能</button><p>技能只从正文的明确习得记录收录。旧存档中只有名称、没有证据的技能不会擅自赋予战斗效果。战斗数值按境界和基础属性换算；角色立绘为通用外观示意。</p><p>气血与斗气会保留到下一场；正文明确完全恢复后同步恢复。本阶段支持一对一、普通攻击、技能、防御、放弃行动与认输。</p></div>';body.querySelector('#battle-playback').value=s.playback;body.querySelector('#battle-save').onclick=()=>{try{if(saving||tavernState.isSending)throw Error('请等待当前操作结束');const next=BattleCore.settings({enabled:body.querySelector('#battle-enabled').checked,animation:body.querySelector('#battle-animation').checked,playback:body.querySelector('#battle-playback').value,showIntent:body.querySelector('#battle-intent').checked,autoReport:body.querySelector('#battle-auto-report').checked});if(unresolved()&&!next.enabled)throw Error('请先完成当前战斗并处理战报，再关闭战斗模式');const previous=GameState.settings.battle;GameState.settings.battle=next;if(!saveToLocalStorage()){GameState.settings.battle=previous;throw Error('战斗设置保存失败');}refresh();send('preferences',{settings:next});showToast('战斗设置已保存','success');}catch(e){showToast(e.message,'error');}};}
window.addEventListener('message',async e=>{const m=e.data;if(!frame||e.source!==frame.contentWindow||e.origin!==location.origin||m?.channel!=='doupo-battle'||m.token!==token||chat()?.id!==openChat)return;try{if(m.type==='action'){idle();const b=current();if(m.revision!==b.revision)throw Error('行动已处理，请等待界面同步');const next=BattleCore.transition(b,m.action);const p=next.status==='report-pending'?BattleCore.settle(GameState.player,next):null;await commit(next,p);send('state',{battle:copy(next),report:next.state.phase==='ended'?BattleCore.report(next):''});}else if(m.type==='complete'){const b=current();if(b?.status==='report-pending'&&cfg().autoReport&&!autoSent.has(b.id)){autoSent.add(b.id);await sendReport();}}else if(m.type==='report')await sendReport();else if(m.type==='close')close();}catch(err){showToast(err.message,'error');send('error',{message:err.message,battle:copy(current())});}});
async function auditSkills(){
 const c=chat(),rows=BattleCore.auditSkills(GameState.player,c);
 if(!rows.length){showToast('没有找到尚未收录的明确技能习得记录。可核对正文中的技能名与习得原句。','info');return;}
 const details=rows.map(x=>x.name+'：'+(x.ready?'可收录':x.reason)+'\n来源：'+x.evidence).join('\n\n');
 if(!confirm(details+'\n\n确认收录证据完整的技能，并保存其余待核对记录？'))return;
 let added=0,pending=0;
 const ok=await MemoryUI.update((current,player)=>{
  const result=BattleCore.backfillSkills(player,current);added=result.added;pending=result.pending.length;
  current.pendingBattleSkills=result.pending;return{chat:current,player:result.player};
 });
 if(ok)showToast('已收录 '+added+' 项，待核对 '+pending+' 项；记录已保存','success');
}
return{cfg,isBusy,unresolved,guard,close,open,accept,decline,refresh,sendReport,allowed,attachReport,completeReport,settingsUI,auditSkills,isSaving:()=>saving};
})();


