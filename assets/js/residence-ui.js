var ResidenceUI=(function(){
 'use strict';
 let selected='rest',saving=false,reveal=false,artDispose=null;const esc=v=>TavernCore.escapeHtml(String(v??'')),arg=v=>TavernCore.handlerArg(v);
 const locations={rest:{x:52,y:60,title:'憩息处',symbol:'歇'},meditation:{x:53,y:78,title:'静修台',symbol:'修'},alchemy:{x:24,y:67,title:'备药处',symbol:'丹'},martial:{x:72,y:70,title:'研习案',symbol:'技'}};
 function artwork(){const place=typeof PlaceScenes!=='undefined'&&PlaceScenes.resolve(WorldState,GameState.player.exploration);if(place)return {placeId:place.id,file:place.art.replace('assets/images/',''),title:place.name,alt:place.name};const kind=ResidenceCore.scene(WorldState),where=String(WorldState.location||'')+' '+String(WorldState.specificSpot||'');if(kind==='camp')return {file:'residence/residence-desert-camp-v1.webp',title:'风沙驿歇',alt:'石漠城周边沙漠营地，写实三维风格场景'};if(kind!=='cave'&&/青山镇/.test(where))return {file:'residence/residence-qingshan-lodge-v1.webp',title:'青山客舍',alt:'青山镇山麓居所，木屋、药草与山林石院，写实三维风格场景'};if(kind==='courtyard')return {file:'residence/residence-wutan-courtyard-v1.webp',title:home()?.name||'一隅清居',alt:'加玛帝国风格的古式庭院，灰瓦木廊、药材桌与静修毯，写实三维场景'};return null;}
 function interactionScene(){return typeof PlaceInteractions!=='undefined'?PlaceInteractions.current(WorldState,GameState.player.exploration):null;}
 function positions(){const scene=interactionScene();if(scene)return Object.fromEntries(scene.points.map(p=>[p.id,p]));if(!artwork())return locations;return {...locations,rest:{...locations.rest,x:51,y:47},meditation:{...locations.meditation,x:53,y:77},alchemy:{...locations.alchemy,x:20,y:59},martial:{...locations.martial,x:82,y:64}};}
 function clock(){const label=GameState.player.beautyChronicle?.clock?.label;if(label)return label;const t=typeof GameTime==='undefined'?{}:GameTime;return Number.isFinite(Number(t.year))?`${t.year}年${t.month||'?'}月${t.day||'?'}日 ${String(t.hour??0).padStart(2,'0')}:${String(t.minute??0).padStart(2,'0')}`:'正文时间尚未明确';}
 function blocked(){return saving||(typeof PersonnelUI!=='undefined'&&PersonnelUI.isBusy())||(typeof SummaryUI!=='undefined'&&SummaryUI.isBusy())||typeof db==='undefined'||!db||tavernState.isLoading||((tavernState.isSending||tavernState.isEditingMemory)||(typeof BattleBridge!=='undefined'&&BattleBridge.isBusy()))||(typeof WorldMapBridge!=='undefined'&&WorldMapBridge.isBusy())||(typeof SaveManager!=='undefined'&&SaveManager.isBusy())||(typeof BeautyRoster!=='undefined'&&BeautyRoster.isBusy());}
 function records(){return ResidenceCore.state(GameState.player.residence);}
 function home(){return ResidenceCore.current(GameState.player.residence,WorldState);}
 function render(){
  const host=document.getElementById('game-view-studio');if(!host)return;
  const data=records(),h=home(),scene=interactionScene(),type=ResidenceCore.scene(WorldState),events=data.events.filter(e=>e.placeId===ResidenceCore.key(WorldState)).reverse(),proposals=data.proposals.filter(p=>p.id===ResidenceCore.key(WorldState));
  const {location,specificSpot,weather}=WorldState;
  const spot=scene&&specificSpot===location+' · '+scene.name?scene.name:specificSpot;
  const place=h?.name||spot||location||'此刻驻足';
  const context=[location!==place&&location,weather].filter(Boolean).join(' · ');
  const night=typeof GameTime!=='undefined'&&(GameTime.hour>=18||GameTime.hour<6),art=artwork();
  const caption=art?.title||{camp:'风沙驿歇',inn:'客舍灯暖',cave:'山中静境',courtyard:'一隅清居'}[type];
  const spots=positions();if(!Object.hasOwn(spots,selected))selected=scene?scene.points[0].id:'rest';
  artDispose?.();
  host.innerHTML=`<div class="journal-page residence-page"><header class="res-header"><div><h1>${esc(place)}</h1>${context?'<p>'+esc(context)+'</p>':''}${art?.placeId?'<button class="res-button" onclick="ResidenceUI.map()">查看地图 ↗</button>':''}</div><div class="res-clock"><strong>${esc(clock())}</strong></div></header>
   ${!scene||h?`<section class="res-home"><div>${h?'<span class="res-status">'+esc(ResidenceCore.kinds[h.kind])+'</span>':''}${h?.note?'<p>'+esc(h.note)+'</p>':''}</div><button class="res-button" onclick="ResidenceUI.editor()">${h?'编辑居所':'登记居所'}</button></section>`:''}
   ${proposals.map(p=>`<section class="res-proposal"><div><strong>确认住所变化</strong><p>${esc(p.name)} · ${esc(ResidenceCore.kinds[p.kind])}</p><blockquote>${esc(p.evidence)}</blockquote></div><div><button class="res-button primary" onclick="ResidenceUI.review(${arg(p.proposalId)})">查看并登记</button><button class="res-button" onclick="ResidenceUI.dismiss(${arg(p.proposalId)})">略过</button></div></section>`).join('')}
   <div class="res-workspace">${scene?'<div class="res-visual">':''}<section ${scene?'data-public-scene="'+scene.id+'"':''} class="res-scene ${type}${reveal?' reveal-spots':''}${art?' realistic':''}${night?' night':''}" aria-label="${scene?esc(scene.name)+'可选行动':'可交互居所示意，选择设施或点击空地移动人物'}"><div class="res-scene-art" ${art?.placeId?`data-place-art="${art.placeId}"`:""} onclick="ResidenceUI.walk(event)">${art?`<img class="res-scene-image" src="${art.placeId?PlaceScenes.url(art.placeId):`assets/images/${art.file}`}" alt="${esc(art.alt)}">`:ResidenceArt.render(type,!!h?.facilities.includes('alchemy'))}${art?.placeId?PlaceScenes.statusHTML():""}</div>${caption&&caption!==place?'<div class="res-scene-caption"><span>'+esc(caption)+'</span></div>':''}
    <button class="res-reveal" aria-pressed="${reveal}" onclick="ResidenceUI.toggleHints(this)">${reveal?'隐藏交互提示':'显示可交互处'}</button>
    ${Object.entries(spots).map(([id,p],index)=>`<button class="res-hotspot ${id}${id===selected?' selected':''}" data-edge="${p.x>=75?'right':p.x<=20?'left':'center'}" aria-label="${p.title} · ${esc(p.label||{rest:'坐下歇息',meditation:'静坐调息',alchemy:'整理药材',martial:'翻阅研习'}[id])}" style="left:${p.x}%;top:${p.y}%" aria-pressed="${id===selected}" onclick="ResidenceUI.select('${id}')">${scene?`<span class="res-hotspot-number" aria-hidden="true">${index+1}</span>`:''}<span class="res-hotspot-tip">${esc(p.label||{rest:'坐下歇息',meditation:'静坐调息',alchemy:'整理药材',martial:'翻阅研习'}[id])}<small>${scene?'查看行动':h?.facilities.includes(id)?'已登记可用':'先核对条件'}</small></span></button>`).join('')}
    <div class="res-walker" style="left:50%;top:85%" role="img" aria-label="${esc(GameState.player.name||'你')}的位置"><span class="res-position-ring"></span></div></section>${scene?actionMenu(scene)+'</div>':''}<aside class="res-action-panel" aria-label="驻地行动" id="res-action-panel">${panel()}</aside></div>
   ${typeof SceneDialogue!=='undefined'&&SceneDialogue.enabled()?SceneDialogue.relevant(GameState.player.sceneAgenda,{world:WorldState}).slice(-10).reverse().map(r=>`<section class="res-proposal"><div><strong>${esc(SceneDialogue.kinds[r.kind])} · ${esc(SceneDialogue.states[r.status])}</strong><p>${esc(r.subject)}</p><blockquote>${esc(r.evidence)}</blockquote></div></section>`).join(''):''}
   ${typeof JourneyNotes!=='undefined'?JourneyNotes.practicePanel():''}
   ${events.length?`<div class="res-bottom"><section><h2>此地经历</h2><ol class="res-timeline">${events.slice(0,12).map(e=>`<li><small>${esc(e.time)}</small><h3>${esc(e.title)}</h3><p>${esc(e.evidence)}</p></li>`).join('')}</ol></section></div>`:''}
   ${!scene?`<footer class="res-footer">${h?.facilities.length?'设施 · '+esc(h.facilities.map(f=>ResidenceCore.facilities[f]).join('、')):''}
    ${guests().length?'<button class="res-text-button" onclick="ResidenceUI.invite()">邀请来访 ↗</button>':''}
    <button class="res-text-button" onclick="ResidenceUI.prepare('expand')">筹备长期居所 ↗</button></footer>`:''}</div>`;
  artDispose=typeof PlaceScenes!=='undefined'&&PlaceScenes.bindImages?PlaceScenes.bindImages(host):null;
 }
 function actionMenu(scene){return '<nav class="res-scene-actions" aria-label="场景可选行动">'+scene.points.map((p,i)=>'<button type="button" class="res-action-choice" data-res-point="'+p.id+'" aria-label="'+esc(p.label)+'" aria-pressed="'+(p.id===selected)+'" onclick="ResidenceUI.select(\''+p.id+'\')"><span class="res-choice-number" aria-hidden="true">'+(i+1)+'</span>'+esc(p.label)+'</button>').join('')+'<button class="res-action-choice" onclick="ResidenceUI.showAlchemy()">备药处</button></nav>';}
 function alchemySelection(){
  return {fire:Number(document.getElementById('res-fire')?.value||0),recipe:document.getElementById('res-recipe')?.value||'',
   chat:typeof getActiveChat==='function'?getActiveChat():null};
 }
 function showAlchemy(){
  if(!document.getElementById('res-action-panel')||blocked())return;
  selected='alchemy';
  document.getElementById('res-action-panel').innerHTML=panel();
  document.getElementById('res-action-panel').scrollIntoView?.({block:'nearest'});
 }
 function alchemyOptions(p,h){
  const initial=ResidenceCore.alchemy({player:p,home:h,chat:alchemySelection().chat});
  const {recipes,model}=initial;
  const fires=model?.active?model.entries:[];
  return `<label class="res-field">目标丹方<select id="res-recipe" onchange="ResidenceUI.preview()"><option value="">先核对可行丹方</option>${recipes.map(i=>'<option>'+esc(i.name)+'</option>').join('')}</select></label>
   <label class="res-field">炼药火源<select id="res-fire" data-life="${esc(p.lifeId||'')}" onchange="ResidenceUI.preview()">
    <option value="0">普通火源</option>${fires.map(f=>'<option value="'+f.rank+'" '+(!f.allowed.alchemy?'disabled':'')+'>'+esc(f.name+' · '+(f.reason||f.origin))+'</option>').join('')}
   </select></label><div class="use-note" id="res-fire-preview" aria-live="polite">${alchemyNote(initial)}</div>
   `;
 }
 function alchemyNote(a){return '<strong>'+esc(a.source)+'</strong><p>'+esc(a.risk)+'</p><small>筹备 · '+esc(a.gaps.join('、'))+'</small>';}
 function preview(){
  try{document.getElementById('res-fire-preview').innerHTML=alchemyNote(ResidenceCore.alchemy({player:GameState.player,home:home(),...alchemySelection()}));}
  catch(e){showToast(e.message,'info');showAlchemy();}
 }
 function panel(){const scene=interactionScene(),point=scene?.points.find(p=>p.id===selected);if(point&&selected!=='alchemy')return '<h2>'+esc(point.title)+'</h2><p>'+esc(point.description)+'</p><label class="res-field">预留时长<select id="res-duration">'+[[15,'一刻 · 15 分钟'],[30,'半个小时'],[60,'一个小时'],[180,'三个小时']].map(([v,label])=>'<option value="'+v+'" '+(v===point.minutes?'selected':'')+'>'+label+'</option>').join('')+'</select></label><label class="res-field">这次的打算<textarea id="res-intent" rows="3" maxlength="500"></textarea></label><button class="res-button primary res-wide" onclick="ResidenceUI.prepare()">写入草稿 ↗</button>';
  const h=home(),p=GameState.player,title=ResidenceCore.actions[selected]||ResidenceCore.actions.rest;
  const skills=(p.skills||[]).filter(s=>s&&typeof s.name==='string');
  return `<h2>${esc(title)}</h2><dl class="res-conditions">${ResidenceCore.conditions(p,h,selected).map(c=>`<div><dt>${esc(c.label)}</dt><dd class="${c.ready?'ready':''}">${esc(c.value)}</dd></div>`).join('')}</dl>
   ${selected==='alchemy'?alchemyOptions(p,h):''}
   <label class="res-field">预留时长<select id="res-duration"><option value="15">一刻 · 15 分钟</option><option value="60" selected>一个小时</option><option value="180">三个小时</option><option value="720">半日 · 12 小时</option></select></label>
   ${['meditation','martial'].includes(selected)&&skills.length?`<label class="res-field">研习法门<select id="res-skill"><option value="">先依当前状况安排</option>${skills.map(s=>`<option value="${esc(s.name)}">${esc(s.name)}</option>`).join('')}</select></label>`:''}
   <label class="res-field">这次的打算<textarea id="res-intent" rows="2" maxlength="500" placeholder="例如：先调息恢复，再向店家询问安静的客房。"></textarea></label><button class="res-button primary res-wide" onclick="ResidenceUI.prepare()">写入草稿 ↗</button>`;
 }
 function select(id){const spots=positions();if(!Object.hasOwn(spots,id))return;selected=id;const host=document.getElementById('game-view-studio');host.querySelectorAll('.res-hotspot').forEach(b=>{const yes=b.getAttribute('onclick')===`ResidenceUI.select('${id}')`;b.classList.toggle('selected',yes);b.setAttribute('aria-pressed',String(yes));});host.querySelectorAll('[data-res-point]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.resPoint===id)));document.getElementById('res-action-panel').innerHTML=panel();move(positions()[id].x,positions()[id].y+7);}
 function toggleHints(button){reveal=!reveal;document.querySelector('#game-view-studio .res-scene')?.classList.toggle('reveal-spots',reveal);button.setAttribute('aria-pressed',String(reveal));button.textContent=reveal?'隐藏交互提示':'显示可交互处';}
 function move(x,y){const walker=document.querySelector('#game-view-studio .res-walker');if(walker){walker.style.left=x+'%';walker.style.top=y+'%';}}
 function walk(event){const rect=event.currentTarget.getBoundingClientRect();const x=Math.max(12,Math.min(87,(event.clientX-rect.left)/rect.width*100)),y=Math.max(60,Math.min(88,(event.clientY-rect.top)/rect.height*100));move(x,y);}
 function draft(text){if(blocked()){showToast('请先结束移动、保存或正文推演','info');return false;}if(typeof SceneDialogue!=='undefined')return SceneDialogue.draft(text,'residence');const input=document.getElementById('tavern-input');if(!input){showToast('请先打开游戏对话再拟定行动','info');return false;}if(input.value.trim()){showToast('聊天中已有草稿，请先发送或整理，再拟定新的驻地行动','info');return false;}switchGameView('tavern',document.getElementById('sidebar-tavern'));input.value=text;input.focus();showToast('行动已写入草稿，发送后再开始推演','info');return true;}
 function prepare(kind){try{const id=kind||selected,scene=interactionScene();
  if(id==='alchemy'){
   const select=document.getElementById('res-fire');
   if(!select || selected!=='alchemy')return showAlchemy();
   if(select.dataset.life!==(GameState.player.lifeId||''))throw Error('人生已变化，请重新选择火源');
   const options=alchemySelection();
   const message=ResidenceCore.plan({draft:true,kind:id,...options,minutes:Number(document.getElementById('res-duration').value),
    intent:document.getElementById('res-intent').value,player:GameState.player,world:WorldState,home:home()});
   const ok=draft(message);
   if(ok&&options.fire&&typeof FlameLinks!=='undefined')FlameLinks.bind(options.fire,'alchemy',options.recipe);
   return ok;
  }
  if(scene)return draft(PlaceInteractions.plan({draft:true,placeId:scene.id,id,world:WorldState,state:GameState.player.exploration,minutes:Number(document.getElementById('res-duration')?.value||scene.points.find(p=>p.id===id)?.minutes||15),intent:document.getElementById('res-intent')?.value||''}));return draft(ResidenceCore.plan({draft:true,kind:id,minutes:Number(document.getElementById('res-duration')?.value||60),target:document.getElementById('res-skill')?.value||'',intent:document.getElementById('res-intent')?.value||'',player:GameState.player,world:WorldState,home:home()}));}catch(e){showToast(e.message,'error');return false;}}
 function editor(proposal){const h=proposal||home()||{kind:'temporary',facilities:[]};showModal(`<div class="res-editor"><h2>${proposal?'核对正文中的住所变化':'居所档案'}</h2><p>${esc(TavernCore.placeLabel(WorldState.location,WorldState.specificSpot))}</p>${proposal?`<blockquote>${esc(proposal.evidence)}</blockquote>`:''}<label class="res-field">居所称呼<input id="res-home-name" maxlength="60" value="${esc(h.name||WorldState.specificSpot||'')}" placeholder="为当前落脚处取一个称呼"></label><label class="res-field">居住方式<select id="res-home-kind">${Object.entries(ResidenceCore.kinds).map(([k,v])=>`<option value="${k}" ${h.kind===k?'selected':''}>${v}</option>`).join('')}</select></label><fieldset class="res-facility-checks"><legend>已确认可以使用的设施</legend>${Object.entries(ResidenceCore.facilities).map(([id,title])=>`<label><input type="checkbox" id="res-facility-${id}" ${h.facilities.includes(id)?'checked':''}>${title}</label>`).join('')}</fieldset><label class="res-field">期限、限制与备注<textarea id="res-home-note" rows="3" maxlength="500" placeholder="例如：向导允许借宿一晚；不可使用私人药炉。">${esc(h.note||'')}</textarea></label><button class="res-button primary" onclick="ResidenceUI.save(${proposal?arg(proposal.proposalId):'null'})">确认并保存档案</button></div>`);}
 function review(id){const p=records().proposals.find(p=>p.proposalId===id);if(p)editor(p);else showToast('这条住所建议已不存在','info');}
 async function commit(transform){if(blocked()){showToast('请先结束移动、保存或正文推演','info');return false;}saving=true;
  try{const old=GameState.player,stamp=JSON.stringify(old),chat=tavernState.activeChatId,phase=GameState.phase,where=JSON.stringify(WorldState),next=TavernCore.clone(old);next.residence=transform(old.residence);const check=()=>{if(GameState.player!==old||JSON.stringify(old)!==stamp||tavernState.activeChatId!==chat||GameState.phase!==phase||JSON.stringify(WorldState)!==where||((tavernState.isSending||tavernState.isEditingMemory)||(typeof BattleBridge!=='undefined'&&BattleBridge.isBusy())))throw Error('当前进度或操作状态已变化，登记未保存');};
   const {mirrored:local}=await GameTransactions.commit({player:next,check});render();showToast(local?'驻地档案已保存':'已存入数据库，本地备份写入失败',local?'success':'info');return true;
  }catch(e){showToast('未保存：'+e.message,'error');return false;}finally{saving=false;}}
 async function save(id){const proposal=id?records().proposals.find(p=>p.proposalId===id):null;if(id&&!proposal){showToast('这条住所建议已不存在','info');return;}const input={name:document.getElementById('res-home-name').value,kind:document.getElementById('res-home-kind').value,facilities:Object.keys(ResidenceCore.facilities).filter(id=>document.getElementById('res-facility-'+id).checked),note:document.getElementById('res-home-note').value,evidence:proposal?.evidence||'',source:proposal?'story':'player'};const ok=await commit(value=>{let s=ResidenceCore.register(value,input,WorldState,clock());if(id)s=ResidenceCore.dismiss(s,id);return s;});if(ok)closeAllModals();}
 async function dismiss(id){await commit(value=>ResidenceCore.dismiss(value,id));}
 function guests(){return (GameState.player.relationships||[]).filter(r=>r.name&&!['线索待确认','单方听闻','失联','敌对'].includes(r.status));}
 function invite(){const rels=guests();if(!rels.length)return;showModal(`<div class="res-editor"><h2>邀请来访</h2><label class="res-field">邀请对象<select id="res-guest">${rels.map((p,i)=>`<option value="${i}">${esc(p.name)}</option>`).join('')}</select></label><button class="res-button primary" onclick="ResidenceUI.sendInvite()">写入草稿 ↗</button></div>`);}
 function sendInvite(){try{const i=Number(document.getElementById('res-guest').value),person=guests()[i];if(!person)throw Error('当前人物关系已变化');if(draft(ResidenceCore.plan({draft:true,kind:'invite',person:person.name,player:GameState.player,world:WorldState,home:home(),minutes:60})))closeAllModals();}catch(e){showToast(e.message,'error');}}
 async function map(){try{if(blocked())throw Error('请先结束当前行动');const place=typeof PlaceScenes!=='undefined'&&PlaceScenes.resolve(WorldState,GameState.player.exploration);if(!place)return;if(await switchGameView('worldmap',document.getElementById('sidebar-worldmap'))===false)return;if(typeof WorldMapUI==='undefined')throw Error('地图尚未载入，请稍后重试');await WorldMapUI.focus(document.getElementById('game-view-worldmap'),place.id);}catch(e){showToast(e.message,'info');}}
 return {render,map,draft,select,showAlchemy,preview,toggleHints,walk,prepare,editor,review,save,dismiss,invite,sendInvite,isBusy:()=>saving,clock};
})();
