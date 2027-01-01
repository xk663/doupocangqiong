/* Character creation presentation. Existing player/save IDs remain stable. */
var CreationUI=(function(){
  'use strict';
  const chapterList=CreationRules.chapters;
  const legacyChapterIds=CreationRules.legacyChapterIds;
  const chapterIndex=id=>chapterList.findIndex(x=>x.id===id);
  const chapterId=index=>chapterList[Math.max(0,Math.min(chapterList.length-1,Number(index)||0))].id;
  let creationChapterIndex=0;
  let identityFilter='全部',talentFilter='common',alchemyUndo=null;
  const seen=new Set();
  let backToReview=false,seedInput='';
  function reset(){
    identityFilter='全部';talentFilter='common';alchemyUndo=null;
    creationChapterIndex=0;seen.clear();backToReview=false;seedInput='';
    resetMap();resetContacts();customDrafts.clear();fateFilter={grade:'',tag:'',affordable:false};
    $('creation-content').innerHTML='';
    for(const id of ['creation-person-name','creation-person-meta','creation-summary-attrs','creation-summary-origin','creation-summary-talents','creation-file']){
      const node=$(id);if(node)node.textContent='';
    }
  }
  const builds={
    balanced:{name:'均衡',values:[5,5,5,5,5,5]},
    martial:{name:'近战',values:[9,6,6,3,3,3]},
    alchemy:{name:'炼药',values:[3,3,4,8,9,3]}
  };
  const $=id=>document.getElementById(id);
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const p=()=>GameState.player;
  const catalog=()=>({races:RACES,identities:IDENTITIES,tiers:TALENT_TIERS,talents:TALENTS,attrs:DOUQI_ATTRS,difficulties:DIFFICULTY});
  const name=(list,id,fallback='待选择')=>list.find(x=>x.id===id)?.name||fallback;
  const talentCount=()=>p().talents.length+Number(!!p().customChoices.talent);
  const customName=(key,fallback)=>p().customChoices?.[key]?.name||fallback;
  const identityName=()=>customName('origin',name(IDENTITIES,p().identity));
  const chapter=(id)=>chapterList.find(x=>x.id===id)||chapterList[0];
  function syncDraft(){CreationRules.syncDraft?.(p(),chapter( p().creationChapterId).id);}
  function heading(kicker,title,desc){return '<header class="creation-page-heading"><span class="creation-eyebrow">'+kicker+'</span><h2 id="creation-page-title" tabindex="-1">'+title+'</h2><p>'+desc+'</p></header>';}
  function card(id,title,desc,cost,selected,mark,action,badge='',disabled=false){
    return '<button type="button" class="creation-choice'+(selected?' selected':'')+(disabled?' choice-disabled':'')+'" data-choice="'+id+'"'+(disabled?' disabled aria-disabled="true"':'')+(action?' onclick="'+action+'"':'')+' aria-pressed="'+selected+'"><span class="choice-top"><span class="choice-mark" aria-hidden="true">'+mark+'</span><span class="choice-cost">'+(cost===null?'':(cost<0?'返还 '+(-cost):cost)+' 点')+'</span></span><span class="choice-name">'+esc(title)+'<span class="choice-check" aria-hidden="true">✓</span></span><span class="choice-desc">'+esc(desc)+'</span>'+(badge?'<span class="choice-badge">'+esc(badge)+'</span>':'')+'</button>';
  }
  function panel(title,body,extra=''){return '<section class="creation-panel '+extra+'"><h3>'+title+'</h3>'+body+'</section>';}
  function save(){CreationRules.normalizeDraft?.(p());CreationRules.syncDraft?.(p(),p().creationChapterId);recalculatePoints();updatePerformanceStats();summary();}
  function fileSummary(){
    const player=p();
    const chosen=CreationRules.draftSummary(player);
    return '<div class="creation-file-summary"><p>'+esc([player.name||'未题名',CreationRules.genderText(player),
      CreationRules.ageText(player.age)!==null?player.age+'岁':'',name(RACES,player.race),identityName(),
      '地图形象 '+chosen.avatar,chosen.family,chosen.fate,chosen.body,...chosen.traits,player.initialRealm,chosen.opportunity,chosen.relationship,
      name(CreationRules.places,player.startLocation),CreationRules.kitFor(player).name].filter(Boolean).join(' · '))+'</p>'+
      '<p>'+esc(chosen.bloodlinePurity+' · '+chosen.bloodlineAwakening+' · '+(player.douqiAttributes.map(id=>name(DOUQI_ATTRS,id)).join('、')||'待选属性')+
      (player.woodAffinity?'附木气':'')+' · 生命 '+player.performanceStats.hp+' · 斗气 '+player.performanceStats.dp)+'</p></div>'+
      '<div class="creation-ledger">'+CreationRules.ledger(player,catalog()).map(row=>
        '<button type="button" class="text-btn" data-target="'+row.chapterId+'" onclick="CreationUI.go(this.dataset.target)">'+
        esc(row.label)+'　'+(row.cost<0?'返还 '+(-row.cost):row.cost)+' 点 ↗</button>').join('')+'</div>';
  }
  function summary(){
    if(!$('creation-person-name'))return;
    $('creation-person-name').textContent=p().name||'无名修行者';
    $('creation-person-meta').textContent=name(RACES,p().race)+' · '+identityName();
    $('creation-summary-origin').textContent=name(CreationRules.places,p().startLocation);
    $('creation-summary-attrs').textContent=(p().douqiAttributes||[]).map(id=>name(DOUQI_ATTRS,id,'')).join('、')+(p().woodAffinity?' · 木气':'')||'尚未感应';
    $('creation-summary-talents').textContent=talentCount()+' 项';
    const price=p().pointsSpent<0?'净返还 '+(-p().pointsSpent)+' 点':'已用 '+p().pointsSpent+' / '+p().points+' 点';
    const file=$('creation-file');
    if(file){
      file.innerHTML=fileSummary();
      const label=$('creation-file-label');
      if(label)label.textContent='档案与点数明细 · '+(p().pointsSpent>p().points?'超出 '+(p().pointsSpent-p().points)+' 点，可回任意章减配':price);
    }
    const lock=$('creation-lock-name');if(lock)lock.textContent=p().name||'待生成';
    $('creation-budget-detail').textContent=price;
    $('creation-progress-label').textContent=String(creationChapterIndex+1).padStart(2,'0')+' / '+String(chapterList.length).padStart(2,'0');
    $('creation-step-hint').textContent=chapter(chapterId(creationChapterIndex)).hint;
    const progress=$('creation-budget-progress');if(progress)progress.style.width=Math.max(0,Math.min(100,p().pointsSpent/Math.max(1,p().points)*100))+'%';
  }
  function go(target,restore=false){
    if(target==='past')target='opportunity';
    const numeric=typeof target==='number'&&Number.isFinite(target);
    const requestedId=numeric?(legacyChapterIds[Math.max(0,Math.min(legacyChapterIds.length-1,Math.trunc(target)))]||legacyChapterIds[0]):target;
    const step=chapterIndex(requestedId)<0?0:chapterIndex(requestedId);
    if(!restore&&step>creationChapterIndex){
      const issues=CreationRules.validate(p(),catalog());
      const reducing=issues.some(x=>x.budget)&&step<chapterList.length-1;
      const error=issues.find(issue=>!issue.budget&&issue.step<step&&(!reducing||issue.step===0));
      if(error)return showError(error);
    }
    display(requestedId,restore);
  }
  function showError(error){
    display(error.chapterId||chapterId(error.step));
    const target=$('creation-content').querySelector?.(error.control);
    if(target){
      target.focus({preventScroll:true});
      target.scrollIntoView({block:'center',behavior:'instant'});
    }
    showToast(error.message,'error');
  }
  function display(id){
    const step=chapterIndex(id)<0?0:chapterIndex(id),chapterInfo=chapterList[step];
    if(creationChapterIndex===chapterList.length-1)backToReview=true;
    if(step===chapterList.length-1)backToReview=false;
    creationChapterIndex=step;
    seen.add(step);
    // Keep the numeric field as the old six-step compatibility value. The
    // visible chapter indicator uses the stable chapter id below.
    creationCurrentStep=CreationRules.legacyStepForChapter(chapterInfo.id);
    p().creationChapterId=chapterInfo.id;
    p().creationStep=CreationRules.legacyStepForChapter(chapterInfo.id);
    syncDraft();
    recalculatePoints();updatePerformanceStats();render(chapterInfo.id);updateStepIndicator();summary();
    $('creation-prev').hidden=step===0;$('creation-prev').style.display=step===0?'none':'';
    $('creation-next').textContent=backToReview?'返回核对 →':step===0&&p().creationMethod!=='custom'?'核对并入世 →':step<chapterList.length-1?'继续 · '+chapterList[step+1].title+' →':'落笔成书 · 踏入大陆';
    $('creation-next').disabled=false;
    $('creation-content').scrollTop=0;
    $('creation-page-title')?.focus({preventScroll:true});
    if(step===chapterList.length-1)refreshConnection();
  }
  function methodPanel(){
    const method=p().creationMethod;
    return '<section class="creation-method-panel"><div id="creation-methods" class="creation-mode-options">'+
      CreationRules.creationMethods.map(x=>'<button type="button" class="creation-mode'+(method===x.id?' selected':'')+'" aria-pressed="'+(method===x.id)+'" onclick="CreationUI.method(\''+x.id+'\')"><strong>'+esc(x.name)+'</strong><span>'+esc(x.desc)+'</span></button>').join('')+
      '</div><p class="creation-note">退出或刷新会放弃本次填写。确认进入聊天后才保存新人生。</p></section>';
  }
  function methodActions(){
    if(p().creationMethod==='quick'){
      const cards=CreationRules.quickBuilds.map(build=>{
        const plan=CreationRules.quickPlan(p(),build.id,catalog());
        const hint=plan.shortfall?'还差 '+plan.shortfall+' 点，可选稳健行旅':p().quickBuildId===build.id&&p().buildModified?'已微调 · 重选将还原方案':'应用并核对';
        return card(build.id,build.name,build.desc,plan.cost,p().quickBuildId===build.id&&!p().buildModified,
          build.mark,"CreationUI.quickBuild('"+build.id+"')",hint,!!plan.shortfall);
      });
      return panel('选择入门方案','<p class="creation-note">请亲自填写姓名、年龄，选择性别与难度。方案保留上述信息和地图形象，替换其余构筑。</p>'+
        '<div class="creation-grid three" id="creation-quick-builds">'+cards.join('')+'</div>');
    }
    if(p().creationMethod!=='random')return '';
    const rows=[['name','姓名',p().name||'待生成'],['race','种族',name(RACES,p().race)],['identity','出身',identityName()],
      ['familyId','家世',customName('family',name(CreationRules.familyOptions,p().familyId))],['fateId','命格',customName('fate',name(CreationRules.fateOptions,p().fateId))],
      ['initialRealm','境界',p().initialRealm],['opportunityId','机缘',CreationRules.opportunityFor(p()).name],
      ['startLocation','地点',name(CreationRules.places,p().startLocation)],['starterKit','行囊',CreationRules.kitFor(p()).name]];
    return panel('随机人生','<p class="creation-note">'+(p().randomPreview?'本签种子 '+p().randomSeed+(p().buildModified?' · 已微调':''):'尚未生成，下列是当前选择。')+
      ' 保留难度和已填年龄与性别。换签会替换未锁定的构筑与姓名。</p>'+
      '<div class="creation-random-controls"><label class="creation-label" for="creation-random-seed">种子</label><input id="creation-random-seed" class="creation-input" type="text" inputmode="numeric" value="'+esc(seedInput)+'" oninput="CreationUI.randomSeed(this.value)">'+
      '<button type="button" class="creation-nav-btn" onclick="CreationUI.randomize(true)">按种子复现</button><button type="button" class="creation-nav-btn primary" onclick="CreationUI.randomize()">换一签</button></div>'+
      '<div class="creation-random-list">'+rows.map(([key,label,value])=>'<div><span>'+label+'</span><strong id="creation-lock-'+key+'">'+esc(value)+'</strong><button type="button" class="text-btn" aria-pressed="'+p().randomLocks.includes(key)+'" onclick="CreationUI.toggleRandomLock(\''+key+'\')">'+(p().randomLocks.includes(key)?'已锁定':'锁定')+'</button></div>').join('')+'</div>');
  }
  function render(target){
    const id=typeof target==='number'?legacyChapterIds[Math.max(0,Math.min(legacyChapterIds.length-1,Math.trunc(target)))]:(chapter(target)?.id||'destiny');
    const host=$('creation-content'),focused=document.activeElement;
    const action=host.contains?.(focused)&&focused.getAttribute('onclick');
    const expanded=host.querySelector?.('.creation-file')?.open;
    const reviewOpen=host.querySelector?.('.creation-build-review')?.open;
    const bookOpen=$('contact-book')?.open;
    const kitsOpen=$('kit-options')?.open;
    const openingOpen=host.querySelector?.('.creation-opening-preview')?.open;
    const scroll=host.scrollTop;
    const view=$('birth-viewport'),map=$('creation-places');
    if(view?.clientWidth&&map?.dataset)mapPosition={scene:map.dataset.scene,width:map.style.width,
      choice:map.dataset.target,x:view.scrollLeft,y:view.scrollTop,list:host.querySelector('.birth-list')?.scrollTop||0};
    mapObserver?.disconnect();
    if(id==='destiny')basic();if(id==='bloodline')race();if(id==='family')family();if(id==='origin')identity();if(id==='foundation')stats();if(id==='talent')talents();if(id==='fate')fate();if(id==='opportunity')opportunity();if(id==='enter')departure();
    host.querySelector?.('.creation-page-heading')?.insertAdjacentHTML('afterend','<details class="creation-file"'+(expanded?' open':'')+'><summary id="creation-file-label">档案与点数明细</summary><div id="creation-file"></div></details>');
    const editors=Object.entries(CreationRules.customTypes).filter(([,type])=>type.chapter===id).reverse();
    for(const [key] of editors){
      const anchor=key==='kit'?host.querySelector?.('#kit-options'):host.querySelector?.('.creation-file');
      anchor?.insertAdjacentHTML('afterend',customEditor(key));
      if(anchor)quoteCustom(key);
    }
    if(id==='enter'){
      centerPlace();
      if(bookOpen)$('contact-book').open=true;
      if(kitsOpen)$('kit-options').open=true;
      if(reviewOpen)host.querySelector('.creation-build-review').open=true;
      if(openingOpen)host.querySelector('.creation-opening-preview').open=true;
    }
    summary();
    host.scrollTop=scroll;
    if(action&&!focused.closest?.('.birth-map')){
      const replacement=[...host.querySelectorAll('[onclick]')].find(el=>el.getAttribute('onclick')===action&&
        (!focused.dataset.lore||focused.dataset.lore===el.dataset.lore));
      (replacement||$('creation-page-title'))?.focus({preventScroll:true});
    }
  }
  const customDrafts=new Map();
  function customEditor(key){
    const type=CreationRules.customTypes[key],saved=p().customChoices[key];
    const current=customDrafts.get(key)||saved||{name:'',desc:'',effect:type.effects[0],rank:1};
    const options=type.effects.map(id=>'<option value="'+id+'"'+(current.effect===id?' selected':'')+'>'+CreationRules.customEffects[id].label+'</option>');
    const price=CreationRules.customValue(key,saved);
    const label=price?esc(saved.name)+' · '+price.benefit+' · '+price.cost+' 点':'自选效果 · '+Math.min(...type.effects.map(id=>CreationRules.customEffects[id].rate))+' 点起';
    return '<details class="creation-custom'+(saved?' selected':'')+'" id="custom-'+key+'" data-key="'+key+'"'+(customDrafts.has(key)?' open':'')+'>'+
      '<summary><strong>自定义'+type.title+'</strong><span>'+label+'</span></summary>'+
      '<form oninput="CreationUI.quoteCustom(\''+key+'\',true)" onsubmit="event.preventDefault();CreationUI.saveCustom(\''+key+'\')">'+
      '<p class="creation-note">'+type.hint+'</p>'+
      '<label>名称<input name="name" class="creation-input" required maxlength="20" placeholder="为这项'+type.title+'取名" value="'+esc(current.name)+'"></label>'+
      '<label>描述<input name="desc" class="creation-input" required maxlength="120" placeholder="写下来历或特点，效果以下方选择为准" value="'+esc(current.desc)+'"></label>'+
      '<label>效果<select name="effect" class="creation-input">'+options.join('')+'</select></label>'+
      '<label>强度<select name="rank" class="creation-input">'+[1,2,3,4,5].map(i=>'<option value="'+i+'"'+(current.rank===i?' selected':'')+'>'+i+' 级</option>').join('')+'</select></label>'+
      '<output aria-live="polite"></output><div><button class="creation-nav-btn primary" type="submit">'+(saved?'保存修改':'采用自定义')+'</button>'+
      (price?'<button type="button" class="text-btn" onclick="CreationUI.clearCustom(\''+key+'\')">清除并退回 '+price.cost+' 点</button>':'')+
      '<button type="button" class="text-btn" onclick="CreationUI.cancelCustom(\''+key+'\')">取消编辑</button></div></form></details>';
  }
  function customPatch(key,entry){
    const type=CreationRules.customTypes[key],customChoices={...p().customChoices};
    if(entry)customChoices[key]=entry;else delete customChoices[key];
    const patch={customChoices};
    if(type.field)patch[type.field]=key==='talent'?[]:type.base;
    if(key==='kit')Object.assign(patch,{kitTool:'',supplies:{}});
    if(key==='bloodline'&&!entry&&p().bloodlineAwakening==='awakened')patch.bloodlineAwakening='dormant';
    return patch;
  }
  function quoteCustom(key,editing=false){
    const form=$('custom-'+key).querySelector('form'),fields=form.elements;
    const entry={name:fields.namedItem('name').value.trim(),desc:fields.namedItem('desc').value.trim(),
      effect:fields.namedItem('effect').value,rank:Number(fields.namedItem('rank').value)};
    if(editing)customDrafts.set(key,entry);
    const quote=CreationRules.customValue(key,entry);
    if(!quote)return;
    for(const option of fields.namedItem('rank').options){
      const value=CreationRules.customValue(key,{...entry,rank:Number(option.value)});
      option.textContent=option.value+' 级 · '+value.benefit+' · '+value.cost+' 点';
    }
    const next={...p(),...customPatch(key,{...entry,name:'预览',desc:'预览'})};
    const total=CreationRules.spent(next,catalog()),delta=total-p().pointsSpent;
    form.querySelector('output').textContent=[key==='opportunity'?quote.grade:'',quote.benefit,quote.cost+' 点',
      delta<0?'退回 '+(-delta)+' 点':'本次扣 '+delta+' 点',total>p().points?'还差 '+(total-p().points)+' 点':'余 '+(p().points-total)+' 点'].filter(Boolean).join(' · ');
    return entry;
  }
  function saveCustom(key){
    const entry=quoteCustom(key,true),issue=CreationRules.customIssue(key,entry);
    if(issue){showToast(issue,'error');return;}
    customDrafts.delete(key);
    if(!applyChoice(customPatch(key,entry)))customDrafts.set(key,entry);
    else $('custom-'+key).querySelector('summary').focus({preventScroll:true});
  }
  function clearCustom(key){
    customDrafts.delete(key);
    applyChoice(customPatch(key,null));
  }
  function cancelCustom(key){
    customDrafts.delete(key);render(p().creationChapterId);
    $('custom-'+key).querySelector('summary').focus({preventScroll:true});
  }
  function basic(){
    const avatar=CreationRules.avatars.find(x=>x.id===p().mapAvatarId)||CreationRules.avatars[p().gender==='female'?1:0];
    const genders=[['male','男'],['female','女'],['custom','自定义']];
    const selected=key=>p().creationMethod!=='quick'||p().creationExplicit[key];
    const age=typeof p().age==='number'&&Number.isFinite(p().age)?String(p().age):typeof p().age==='string'?p().age:'';
    $('creation-content').innerHTML=heading('CHAPTER 01 / 初入此世','写下你的名字','从一个名字开始。山河辽阔，你的故事还未落笔。')+methodPanel()+
      panel('你的身份','<div class="creation-basic-layout"><div>'+
        '<label class="creation-label" for="input-name">姓名</label><div class="creation-name-row"><input id="input-name" class="creation-input" maxlength="20" placeholder="为这段人生取一个名字" value="'+esc(p().name)+'" oninput="CreationUI.field(\'name\',this.value)"><button type="button" class="creation-icon-button" onclick="randomName()" aria-label="随机起名">换个名字 ↻</button></div>'+
        '<span class="creation-label">性别</span><div class="creation-segments" id="gender-group">'+genders.map(([id,label])=>'<button type="button" class="'+(selected('gender')&&p().gender===id?'active':'')+'" aria-pressed="'+(selected('gender')&&p().gender===id)+'" onclick="CreationUI.pick(\'gender\',\''+id+'\')">'+label+'</button>').join('')+'</div>'+
        (p().gender==='custom'?'<label class="creation-label" for="input-gender">称谓或描述</label><input id="input-gender" class="creation-input" maxlength="40" value="'+esc(p().genderLabel)+'" oninput="CreationUI.field(\'genderLabel\',this.value)">':'')+
        '</div><div><label class="creation-label" for="creation-avatar">地图形象</label><div class="avatar-pick"><i aria-hidden="true" style="background-image:url(assets/images/avatars/avatar-'+avatar.id+'-sheet.webp)"></i><select id="creation-avatar" class="creation-input" onchange="CreationUI.pick(\'mapAvatarId\',this.value)">'+CreationRules.avatars.map(a=>'<option value="'+a.id+'"'+(a.id===avatar.id?' selected':'')+'>'+esc(a.name)+'</option>').join('')+'</select></div><small class="creation-note">只改变地图外观，姓名由你填写。</small>'+
        '<label class="creation-label" for="input-age">年龄</label><div class="creation-age-row"><input id="input-age" class="creation-input" type="text" inputmode="numeric" autocomplete="off" value="'+esc(age)+'" oninput="CreationUI.field(\'age\',this.value)"><span>岁</span></div></div></div>')+
      '<section class="creation-difficulty"><div class="creation-section-heading"><h3>选择旅程难度</h3><span>仅决定开局预算，按点数从高到低排列</span></div><div class="creation-grid three">'+[...DIFFICULTY].sort((a,b)=>b.points-a.points).map(d=>card(d.id,d.name,'开局预算 '+d.points+' 点。',d.points,selected('difficulty')&&p().difficulty===d.id,{unlimited:'∞',powerFantasy:'命',easy:'逸',normal:'衡',hard:'砺',extreme:'险',mortal:'凡'}[d.id],"CreationUI.difficulty('"+d.id+"')",d.id==='normal'?'推荐初次游玩':'')).join('')+'</div></section>'+methodActions();
  }
  function race(){
    const purity=CreationRules.bloodlinePurityOptions||[],awakening=CreationRules.bloodlineAwakeningOptions||[];
    const bloodline=CreationRules.bloodlineSummary?CreationRules.bloodlineSummary(p()):{race:name(RACES,p().race),source:'自由改编',purity:'寻常血脉',awakening:'尚未觉醒',state:'尚未显现',potential:'从修炼和经历中展开',limit:'不会直接获得高阶血脉能力'};
    const track=[['01','族群',bloodline.race,'来源已记录'],['02','纯度',bloodline.purity,bloodline.potential],['03','觉醒',bloodline.awakening,bloodline.state]];
    $('creation-content').innerHTML=heading('CHAPTER 02 / 血脉有源','你从何处而来','不同族群拥有不同起点。强大的血脉，也有需要承担的来处。')+
      '<section class="creation-bloodline-track" id="creation-bloodline-track" aria-label="血脉层次预览">'+track.map(([number,label,value,detail],index)=>'<div class="bloodline-track-node '+(index===2&&p().bloodlineAwakening==='awakened'?'revealed':index===1&&p().bloodlinePurity!=='common'?'marked':'')+'"><span>'+number+'</span><div><small>'+label+'</small><strong>'+esc(value)+'</strong><em>'+esc(detail)+'</em></div></div>').join('')+'</section>'+
      '<div class="creation-grid three">'+RACES.filter(r=>CreationRules.allowedRace(p(),r.id)).map(r=>{const m=CreationRules.races[r.id];return card(r.id,r.name,r.desc,r.cost,p().race===r.id,m?.mark||'古',"CreationUI.pick('race','"+r.id+"')",m?.tag||'');}).join('')+'</div>'+
      '<div class="creation-section-heading"><h3>血脉根基</h3><span>潜力与代价写入档案</span></div>'+
      '<div class="creation-grid two" id="creation-bloodline-purity">'+purity.map(x=>card(x.id,x.name,x.desc,x.cost,!p().customChoices.bloodline&&p().bloodlinePurity===x.id,x.mark,"CreationUI.pick('bloodlinePurity','"+x.id+"')",x.tag)).join('')+'</div>'+
      '<div class="creation-section-heading"><h3>觉醒程度</h3><span>先有证据，再有表现</span></div>'+
      '<div class="creation-grid three" id="creation-bloodline-awakening">'+awakening.map(x=>card(x.id,x.name,x.desc,x.cost,p().bloodlineAwakening===x.id,x.mark,"CreationUI.pick('bloodlineAwakening','"+x.id+"')",x.tag)).join('')+'</div>'+
      panel('血脉札记',(()=>{const r=RACES.find(r=>r.id===p().race),m=CreationRules.races[p().race];return '<div class="creation-race-detail"><div><strong>'+esc(r?.name||'选择一个族群')+'</strong><p>'+esc(m?.detail||'这是自由演绎的特殊起点，其能力仍受角色实力与具体故事条件限制。')+'</p><small>'+esc(m?.source||'自由改编')+(m?.refs?' · '+m.refs:'')+'</small></div><div class="creation-coefficients">'+[['hp','体魄'],['pa','武力'],['da','斗气']].map(([key,label])=>'<span>'+label+'<b>×'+(r?.coeff[key]||1).toFixed(1)+'</b></span>').join('')+'</div></div><div class="creation-bloodline-note"><span>当前表现</span><strong>'+esc(bloodline.state)+'</strong><p>'+esc(bloodline.limit)+'</p></div>';})(),'creation-detail-panel')+'<p class="creation-note">纯度与觉醒只写入可追查的起点。选择不会直接授予化翼、空间穿梭或高阶血脉能力。</p>';
  }
  function benefits(id,extra=0){
    const funds=getIdentityStartingFunds(id);
    const skills=getIdentityStartingSkills(id);
    return (funds.gold+extra)+' 金币'+(CreationRules.isFree(p())&&funds.spiritStones?' · '+funds.spiritStones+' 灵石':'')+
      ' · '+skills.map(skill=>skill.name+'（'+skill.mastery+'%）').join('、');
  }
  function identity(){
    $('creation-content').innerHTML=heading('CHAPTER 04 / 人间百业','选择你的出身','一门手艺、一段过往，或一条尚未走过的路。')+
      '<div class="creation-tabs" aria-label="身份分类">'+['全部','行旅','传承','技艺'].map(g=>'<button type="button" aria-pressed="'+(identityFilter===g)+'" class="'+(identityFilter===g?'active':'')+'" onclick="CreationUI.identityFilter(\''+g+'\')">'+g+'</button>').join('')+'</div>'+
      '<div class="creation-grid three">'+IDENTITIES.filter(i=>CreationRules.allowedIdentity(p(),i.id)).filter(i=>identityFilter==='全部'||(CreationRules.identities[i.id]?.group||'传承')===identityFilter).map(i=>{const m=CreationRules.identities[i.id];return card(i.id,i.name,i.desc+' '+benefits(i.id),i.cost,!p().customChoices.origin&&p().identity===i.id,m?.mark||'传',"CreationUI.pick('identity','"+i.id+"')",m?.alchemy?'需火属性夹带木气':m?.group||'');}).join('')+'</div>'+
      '<div class="creation-callout">'+(CreationRules.isAlchemy(p())?'炼药身份已选：请在第 06 章「天赋」选择火属性并附木气。你仍需学习配方与控火。':'出身提供基础盘缠与入门技能。学院、丹塔、宗门的正式资源需要后续资格与经历。')+'</div>';
  }
  function family(){
    const choices=CreationRules.familyOptions||[];
    $('creation-content').innerHTML=heading('CHAPTER 03 / 家世有根','你从怎样的屋檐下长大','家世描述成长环境与牵挂。它不会替你取得正式资格，也不会凭空建立一段关系。')+
      '<div class="creation-grid two" id="creation-family">'+choices.map(x=>card(x.id,x.name,x.desc,null,!p().customChoices.family&&p().familyId===x.id,x.mark,"CreationUI.pick('familyId','"+x.id+"')",x.tag)).join('')+'</div>'+panel('这项选择会留下什么','<p class="creation-note">'+esc(p().customChoices.family?.desc||(choices.find(x=>x.id===p().familyId)||choices[0])?.clue||'普通家世不会预设额外线索，你可以从当前地点开始认识人。')+'</p>');
  }
  let fateFilter={grade:'',tag:'',affordable:false};
  function filterFates(key,value){
    fateFilter[key]=value;
    render('fate');
    $('fate-'+key)?.focus({preventScroll:true});
  }
  function fate(){
    const active=CreationRules.fateFor(p()),left=p().points-p().pointsSpent,available=left+active.cost;
    const choices=CreationRules.fateOptions;
    const select=(key,all)=>'<select class="creation-input" id="fate-'+key+'" aria-label="'+all+'" onchange="CreationUI.filterFates(\''+key+'\',this.value)"><option value="">'+all+'</option>'+
      [...new Set(choices.map(x=>x[key]))].map(v=>'<option'+(fateFilter[key]===v?' selected':'')+'>'+v+'</option>').join('')+'</select>';
    const visible=choices.filter(x=>(!fateFilter.grade||x.grade===fateFilter.grade)&&(!fateFilter.tag||x.tag===fateFilter.tag)&&(!fateFilter.affordable||x.cost<=available));
    const signs={丹道:'M7 9h18l-2 10-7 4-7-4zM5 9h22M9 5h14M13 5l3-3 3 3M12 21l-3 6m11-6 3 6',游历:'M2 25 12 7l6 11 5-8 7 15zM9 13l3 2 3-2',修炼:'M16 3C30 17 27 27 16 28 5 27 3 19 10 12l2 5q6-5 4-14ZM12 27q-2-4 5-10 6 9 0 11',商路:'M4 16a12 12 0 1 0 24 0 12 12 0 1 0-24 0M12 12h8v8h-8z',寻迹:'M16 2l4 10 10 4-10 4-4 10-4-10-10-4 10-4z'};
    $('creation-content').innerHTML=heading('CHAPTER 07 / 命有征兆','择一命格，循迹入世','入世时结算一次。调查要从当地起步，传闻仍须查证，功法与异火需另寻。')+
      '<section class="fate-toolbar"><div aria-live="polite"><strong>'+esc(active.name)+'</strong> · 已用 '+active.cost+' 点 · 余 '+left+' 点<br><small>'+esc(active.benefit)+'</small></div>'+
      select('grade','全部品阶')+select('tag','全部方向')+'<label><input id="fate-affordable" type="checkbox" onchange="CreationUI.filterFates(\'affordable\',this.checked)"'+(fateFilter.affordable?' checked':'')+'> 只看点数足够</label></section>'+
      '<div id="creation-fate">'+(visible.map(x=>{
        const selected=active.id===x.id,delta=x.cost-active.cost;
        const price=selected?'✓ 已选':x.cost>available?'还差 '+(x.cost-available)+' 点 · 可回根骨调整':delta<0?'退回 '+(-delta)+' 点':delta?'另付 '+delta+' 点':'等价改选';
        return '<button type="button" data-choice="'+x.id+'" data-grade="'+x.grade+'" aria-pressed="'+selected+'" class="fate-card'+(selected?' selected':'')+'" onclick="CreationUI.pick(\'fateId\',\''+x.id+'\')">'+
          '<span class="fate-head"><svg aria-hidden="true" viewBox="0 0 32 32"><path d="'+signs[x.tag]+'"/></svg><span>'+x.grade+' · '+x.tag+'</span><b>'+x.cost+' 点</b></span>'+
          '<strong>'+x.name+'</strong><span>'+x.benefit+'</span><small>'+x.desc+'</small>'+
          (x.action?'<span class="fate-action">入世后 · '+CreationRules.fateLead(p(),p().startLocation,x)+'</span>':'')+
          '<span class="fate-price">'+price+'</span></button>';
      }).join('')||'<p class="creation-note">没有符合条件的命格，可放宽筛选或返回根骨调整点数。</p>')+'</div>';
  }
  const keepsakeArt={
    none:'M8 15Q32 27 56 15L52 49Q32 59 12 49ZM12 25Q32 34 52 25M32 22V38M28 38L32 44L36 38L32 33Z',
    guard_token:'M12 14L32 7L52 14V32Q50 48 32 57Q14 48 12 32ZM20 22H44L32 44ZM24 29L32 23L40 29M41 46L56 31',
    formula_fragment:'M13 10H48V31L42 36L49 40L45 45L49 53H12ZM10 10Q6 16 12 18M10 47Q4 55 13 53M23 21H38M23 27H33M23 33H29M35 44Q35 34 40 27M35 41Q28 42 29 36Q35 35 35 41Z',
    double_seal:'M10 14L27 8L52 40L33 56L8 24ZM16 19a3 3 0 1 0 6 0a3 3 0 1 0-6 0M19 19Q5 1 34 5M21 29L30 22L38 32L29 39ZM30 37L39 30L47 40L38 47Z',
    stone_rubbing:'M11 11L47 7L51 19L46 26L54 32L42 40L48 51L17 56L10 46L15 39L8 27ZM17 20L36 17M19 26L38 23M22 32L31 30M24 46L38 43M24 40L35 38',
    star_dial:'M32 7A25 25 0 1 0 32.1 7M32 7V14M32 50V57M7 32H14M50 32H57M16 48L27 27L48 16L37 37ZM27 27L37 37M20 20H21M43 44H44',
    flame_rumor:'M8 39H56L47 48H16ZM31 10V38M27 13Q14 20 14 34H27ZM35 17Q44 22 48 34H35ZM12 53Q18 50 24 53T36 53T48 53M49 5A8 8 0 1 0 57 15A9 9 0 0 1 49 5Z'
  };
  function opportunity(){
    const rows=CreationRules.opportunityOptions.map(x=>{
      const active=!p().customChoices.opportunity&&p().opportunityId===x.id;
      const status=CreationRules.rewardText(x);
      const sign=keepsakeArt[x.id]||keepsakeArt[({herbs:'double_seal',wood_core:'star_dial',storage_ring:'star_dial',skill_scroll:'stone_rubbing'})[x.id]];
      return '<button type="button" class="keepsake'+(active?' selected':'')+'" data-choice="'+x.id+'" aria-pressed="'+active+'" onclick="CreationUI.pick(\'opportunityId\',\''+x.id+'\')">'+
        '<span class="keepsake-sign"><svg aria-hidden="true" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="'+sign+'"/></svg></span>'+
        '<span class="keepsake-body"><small>'+x.grade+' · '+x.cost+' 点'+(active?'　✓ 已选':'')+'</small><strong>'+x.name+'</strong><b>'+status+'</b><span>'+x.desc+'</span></span>'+
        '<span class="keepsake-trail">'+'<b>'+(x.item?'用途与条件':x.action?'追查方向':'启程')+'</b>'+x.direction+'</span></button>';
    });
    $('creation-content').innerHTML=heading('CHAPTER 08 / 机缘未定','带上哪一份机缘','选一项随身物资或待查线索。换选时退回原价，残卷与传闻仍需查证。')+
      '<div id="creation-opportunity" role="group" aria-label="选择一项机缘">'+rows.join('')+'</div>';
  }
  function realmSelectors(){
    const groups=CreationRules.realmGroups;
    const current=CreationRules.realmChoice(p())||CreationRules.realmChoice({});
    const group=groups.find(g=>g.levels.includes(current));
    const budget=p().points-p().pointsSpent+current.cost;
    const option=(value,label,cost,selected)=>'<option value="'+value+'"'+(selected?' selected':'')+'>'+label+' · '+cost+' 点'+(cost>budget?'（差 '+(cost-budget)+'）':'')+'</option>';
    const combat=typeof BattleRules==='undefined'?null:BattleRules.deriveStats(p());
    const strength=combat?'<p class="creation-note">独立战斗 · 生命 '+combat.maxHp+' · 斗气 '+combat.maxQi+' · 攻击 '+combat.attack+' · 防御 '+combat.defense+'</p>':'';
    return '<div class="creation-realm"><h4>初始境界</h4>'+
      '<label>大境界<select id="creation-realm-major" class="creation-input" onchange="CreationUI.setRealm(this.value,true)">'+
      groups.map(g=>option(g.name,g.name,g.levels[0].cost,g===group)).join('')+'</select></label>'+
      (group.levels.length>1?'<label>小境界<select id="creation-realm-minor" class="creation-input" onchange="CreationUI.setRealm(this.value)">'+
      group.levels.map(x=>option(x.label,x.level,x.cost,x===current)).join('')+'</select></label>':'')+
      '<strong>'+current.label+' · '+current.cost+' 点</strong><small>灵魂 · 凡境，独立成长</small>'+
      '<p class="creation-note">从斗者起，每升一境起价乘 3。换选退回原价。</p>'+strength+'</div>';
  }
  function setRealm(value,major=false){
    const label=major?CreationRules.realmGroups.find(g=>g.name===value)?.levels[0].label:value;
    if(!CreationRules.realmOptions.some(x=>x.label===label))return;
    if(!applyChoice({initialRealm:label}))render('foundation');
    $(major?'creation-realm-major':'creation-realm-minor')?.focus({preventScroll:true});
  }
  function stats(){
    updatePerformanceStats();
    $('creation-content').innerHTML=heading('CHAPTER 05 / 筑下根基','让你的长处有所不同','六项根骨从零分配，每加一格消耗 1 点。也可以用预设分配 30 点。')+
      '<div class="creation-stat-layout">'+panel('基础素质','<div class="creation-stat-presets">'+Object.entries(builds).map(([id,{name:label}])=>'<button type="button" onclick="CreationUI.preset(\''+id+'\')">'+label+'</button>').join('')+'</div><p class="creation-stat-budget" id="stat-budget" role="status"></p>'+STAT_CONFIG.map(s=>'<div class="creation-stat"><div class="creation-stat-top"><label for="slider-'+s.key+'">'+s.label+'</label><div class="creation-stepper"><button type="button" id="stat-less-'+s.key+'" aria-label="减少'+s.label+'" onclick="CreationUI.nudge(\''+s.key+'\',-1)">−</button><output id="stat-val-'+s.key+'">'+p().baseStats[s.key]+'</output><button type="button" id="stat-more-'+s.key+'" aria-describedby="stat-budget stat-limit-'+s.key+'" aria-label="增加'+s.label+'" onclick="CreationUI.nudge(\''+s.key+'\',1)">＋</button></div></div><input id="slider-'+s.key+'" aria-describedby="stat-budget stat-limit-'+s.key+'" type="range" min="0" max="20" value="'+p().baseStats[s.key]+'" oninput="updateStat(\''+s.key+'\',Number(this.value))"><p>'+s.desc+' <span class="stat-limit" id="stat-limit-'+s.key+'"></span></p></div>').join(''))+
      panel('实力预览',realmSelectors()+'<div class="creation-perf-grid">'+Object.keys(PERF_STAT_LABELS).map(k=>'<div><span>'+PERF_STAT_LABELS[k]+'</span><strong id="perf-stat-'+k+'">'+p().performanceStats[k]+(k==='cr'?'%':'')+'</strong></div>').join('')+'</div><p class="creation-note">生命、斗气和攻防计入境界与种族倍率。「身强体健」增加10%生命，「精力充沛」增加10%斗气。</p>')+'</div>';
    syncStats();
  }
  function syncStats(){
    const remaining=p().points-CreationRules.spent(p(),catalog());
    const hint=$('stat-budget');
    if(hint)hint.textContent='剩余 '+remaining+' 点。'+(remaining<=0?'先降低另一项，或选择预设重新分配。':'每项最多 20 点。');
    for(const {key} of STAT_CONFIG){
      const value=p().baseStats[key], slider=$('slider-'+key);
      const less=$('stat-less-'+key), more=$('stat-more-'+key), limit=$('stat-limit-'+key);
      if($('stat-val-'+key))$('stat-val-'+key).textContent=value;
      if(less)less.disabled=value<=0;
      if(more)more.disabled=value>=20||remaining<=0;
      if(limit)limit.textContent=value>=20?'已达单项上限 20 点。':'';
      if(slider){
        slider.max=Math.min(20,value+Math.max(0,remaining));
        slider.value=value;
      }
    }
  }
  const combatLabels={maxHp:'生命',maxQi:'斗气',attack:'攻击',defense:'防御',speed:'速度',hit:'基础命中'};
  function combatChanges(player,baseline,onlyChanges=false){
    if(typeof BattleRules==='undefined')return '';
    const derive=source=>BattleRules.deriveStats(source);
    const combat=derive(player),basic=derive(baseline);
    return Object.entries(combatLabels).filter(([key])=>!onlyChanges||combat[key]!==basic[key]).map(([key,label])=>{
      const value=n=>key==='hit'?Math.round(n*100)+'%':n;
      return label+' '+(basic[key]!==combat[key]?value(basic[key])+' → ':'')+value(combat[key]);
    }).join(' · ');
  }
  function trainingChange(player,baseline,onlyChanges=false){
    if(typeof CultivationCore==='undefined')return '';
    const realm=CultivationCore.realmInfo(player.realm||player.initialRealm);
    if(!realm.supported)return onlyChanges?'':'当前境界超出规则修炼范围，采用自由叙事成长。';
    const progress=CultivationCore.trainingProgress(player),standard=CultivationCore.trainingProgress(baseline);
    if(onlyChanges&&progress===standard)return '';
    return '规则修炼 · 每次进展 '+(progress===standard?'':standard+' → ')+progress;
  }
  function choiceEffect(entry){
    const player=p();
    const selected=entry.kind?player.traitIds.includes(entry.id):player.bodyId===entry.id;
    if(!selected||entry.id==='ordinary')return '';
    if(entry.id==='blood_debt')return '开场可暗访血仇来历';
    const without=entry.kind?{...player,traitIds:player.traitIds.filter(id=>id!==entry.id)}:{...player,bodyId:'ordinary'};
    const combat=combatChanges(player,without,true);
    return [combat&&'战斗 · '+combat,trainingChange(player,without,true)].filter(Boolean).join(' · ');
  }
  function effectSummary(){
    const effects=CreationRules.creationEffects?CreationRules.creationEffects(p()):{};
    const stats=p().performanceStats||{};
    const body=effects.body||'常人体魄';
    const traits=effects.traits?.length?effects.traits.join('、'):'无';
    const baseline={...p(),talents:[],fateId:'ordinary',bodyId:'ordinary',traitIds:[],customChoices:{}};
    const base=CreationRules.performance(baseline,RACES);
    const changes=Object.keys(base).filter(k=>stats[k]!==base[k]).map(k=>PERF_STAT_LABELS[k]+' '+base[k]+' → '+stats[k]);
    const lines=['当前体质 · '+body,'已选特质 · '+traits,'生命 '+stats.hp+' · 斗气 '+stats.dp+' · 物攻 '+stats.pa,changes.join(' · ')||'面板与种族基础值一致',
      effects.hasBloodDebt?'身负血仇，开局可隐去行踪调查。':''];
    const combat=combatChanges(p(),baseline);
    if(combat)lines.push('独立战斗 · '+combat);
    lines.push(trainingChange(p(),baseline));
    return '<div class="creation-effect-summary" id="creation-effect-summary" role="status"><span class="creation-eyebrow">选择后的可见效果</span><div>'+lines.filter(Boolean).map((line,index)=>index===2?'<strong>'+esc(line)+'</strong>':'<p>'+esc(line)+'</p>').join('')+'</div></div>';
  }
  // Each element has its own enamel palette and engraved linework in a 64 × 64 field.
  const spiritArt={
    none:['#b6bdb3','#485955','M32 8A24 24 0 1 1 14 16M32 16A16 16 0 1 0 46 24M32 27a5 5 0 1 0 .1 0'],
    wind:['#73d6bb','#125d59','M6 33C20 34 26 12 43 12C55 12 55 26 46 26C41 26 40 20 45 19M10 41C26 42 34 33 48 33L58 34M16 49C30 41 48 36 48 48C48 56 37 56 36 50'],
    water:['#65d5ff','#114479','M32 6C29 18 14 26 14 39A18 18 0 0 0 50 39C50 26 35 18 32 6ZM15 36Q24 30 32 36T49 36M21 41Q22 49 31 50'],
    fire:['#ffac51','#9d2718','M31 57C11 55 8 37 18 25Q18 33 23 34C19 20 35 15 31 5Q47 15 40 32Q46 30 48 22C58 42 49 54 35 57C46 45 34 42 33 32C31 39 19 46 31 57Z'],
    earth:['#efbb71','#784531','M6 42L25 13L35 29L43 19L59 42ZM15 29L25 25L29 31L33 27M24 42L35 29M15 49H49M23 55H41'],
    wood:['#a7d86a','#30591d','M13 48Q8 20 52 10Q54 52 23 52M9 56L43 22M23 42L22 30M31 34L44 35M30 26L30 33'],
    ice:['#b7f3ff','#2b6c8d','M32 5V59M9 18L55 46M9 46L55 18M25 11L32 18L39 11M25 53L32 46L39 53M10 27L20 25L18 15M46 49L44 39L54 37M10 37L20 39L18 49M46 15L44 25L54 27M32 21L41 27V37L32 43L23 37V27Z'],
    thunder:['#c4a2ff','#443693','M38 5L12 37L29 34L23 59L53 23L34 28ZM14 15L9 24M51 48L56 38'],
    light:['#ffdf80','#a05b12','M32 5Q34 29 59 32Q35 34 32 59Q30 34 5 32Q29 30 32 5ZM14 14L21 21M50 14L43 21M14 50L21 43M50 50L43 43'],
    dark:['#8078b7','#16192e','M39 8A24 24 0 1 0 56 41A21 21 0 0 1 39 8ZM46 14L48 21L55 23L48 25L46 32L44 25L37 23L44 21Z'],
    metal:['#f4ce86','#66513d','M32 5L54 18V45L32 59L10 45V18ZM32 5L43 32L32 59L21 32ZM10 18L21 32L10 45M54 18L43 32L54 45M21 32H43'],
    poison:['#c6ea69','#405014','M32 54C18 52 11 38 10 21Q20 23 23 28Q23 18 32 7Q41 18 41 28Q44 23 54 21C53 38 46 52 32 54ZM23 28Q33 36 32 54Q31 36 41 28M19 11v1M45 11v1'],
    space:['#ea9fdb','#522962','M32 9L52 21V44L32 55L12 44V21ZM12 21L32 32L52 21M32 32V55M32 9V18M7 44C3 33 55 12 58 20Q60 25 49 32Q22 49 7 44Z']
  };
  function spiritOrb(){
    const attrs=p().douqiAttributes,ids=attrs.length?attrs:['none'];
    const layers=ids.map(id=>{
      const [light,deep,path]=spiritArt[id]||spiritArt.none;
      return '<span class="spirit-layer" data-element="'+esc(id)+'" style="--glow:'+light+';--depth:'+deep+'">'+
        '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linejoin="round" stroke-linecap="round"><path d="'+path+'"/></svg></span>';
    });
    return '<div class="creation-spirit-orb'+(ids.length===2?' dual':'')+'" aria-hidden="true">'+layers.join('')+'</div>'+
      '<h3 aria-live="polite">'+(attrs.length?attrs.map(id=>name(DOUQI_ATTRS,id)).join(' · ')+(p().woodAffinity?'　附木气':''):'感应斗气属性')+'</h3>';
  }
  function attributePanel(){
    const attrs=p().douqiAttributes;
    const hint=CreationRules.hasAlchemy(p())?'已满足炼药所需的属性条件。':
      CreationRules.isAlchemy(p())?(attrs.includes('fire')?'勾选附木气，满足炼药身份条件。':'炼药身份需要火属性附木气。'):'';
    return '<aside class="creation-panel creation-attribute-panel"><span class="creation-eyebrow">斗气 · 灵性</span>'+spiritOrb()+
      '<p class="creation-note">首选为主属性，第二属性消耗 10 点。再点可取消。</p>'+
      '<div class="creation-attr-grid" role="group" aria-label="斗气主属性" tabindex="-1">'+
      DOUQI_ATTRS.filter(a=>CreationRules.allowedAttr(p(),a.id)).map(a=>'<button type="button" class="'+(attrs.includes(a.id)?'selected':'')+'" aria-pressed="'+attrs.includes(a.id)+'" onclick="CreationUI.attribute(\''+a.id+'\')">'+a.name+'</button>').join('')+'</div>'+
      '<button type="button" class="creation-alchemy-button" onclick="CreationUI.alchemy()">切换为火属性并附木气</button>'+
      (alchemyUndo?.player===p()?'<button id="alchemy-undo" class="text-btn" type="button" onclick="CreationUI.undoAlchemy()">撤销属性切换</button>':'')+
      '<label class="creation-wood-check"><input type="checkbox" '+(p().woodAffinity?'checked':'')+' onchange="CreationUI.wood(this.checked)">火属性中夹带一丝木气</label>'+
      (hint?'<p class="creation-note">'+hint+'</p>':'')+'</aside>';
  }
  function specialChoices(){
    const bodies=CreationRules.bodyOptions.filter(x=>!x.freeOnly||CreationRules.isFree(p()));
    const bodyCards=bodies.map(x=>{
      const required=x.requires?'需'+name(DOUQI_ATTRS,x.requires)+'属性':'';
      return card(x.id,x.name,x.desc,x.cost,!p().customChoices.body&&p().bodyId===x.id,x.mark,"CreationUI.pick('bodyId','"+x.id+"')",
        [required,choiceEffect(x)].filter(Boolean).join(' · '),!CreationRules.canUseBody(p(),x.id));
    });
    const traits=(kind,label)=>'<div class="creation-section-heading"><h3>'+label+'</h3><span>选一项，再点取消</span></div>'+
      '<div class="creation-grid two" id="creation-'+kind+'-traits">'+CreationRules.traitOptions.filter(x=>x.kind===kind)
        .map(x=>card(x.id,x.name,x.desc,x.cost,p().traitIds.includes(x.id),x.mark,"CreationUI.trait('"+x.id+"')",choiceEffect(x))).join('')+'</div>';
    return panel('特殊体质与正负面特质',effectSummary()+
      '<div class="creation-section-heading"><h3>特殊体质</h3><span>选择其一</span></div><div class="creation-grid three" id="creation-body">'+bodyCards.join('')+'</div>'+
      traits('positive','正面特质')+traits('negative','负面特质')+
      '<p class="creation-note">改选会替换同类特质。取消负面特质时，需留够点数归还补偿。</p>');
  }
  function talents(){
    const tier=TALENT_TIERS.find(t=>t.key===talentFilter)||TALENT_TIERS[0];
    const talentCards=TALENTS[tier.key].filter(t=>CreationRules.allowedTalent(p(),t.id))
      .map(t=>card(t.id,t.name,t.desc,tier.cost,p().talents.includes(t.id),'赋',"CreationUI.talent('"+t.id+"')"));
    const tabs=TALENT_TIERS.map(t=>'<button type="button" class="'+(tier.key===t.key?'active':'')+'" aria-pressed="'+(tier.key===t.key)+'" onclick="CreationUI.talentFilter(\''+t.key+'\')">'+t.label+'</button>');
    $('creation-content').innerHTML=heading('CHAPTER 06 / 天赋初醒','听见体内的第一缕斗气','选择斗气属性，再搭配禀赋、体质与特质。')+
      '<div class="creation-talent-layout"><section class="creation-panel"><div class="creation-section-heading"><h3>禀赋书卷</h3><span>'+talentCount()+' 项已选</span></div>'+
      '<div class="creation-tabs">'+tabs.join('')+'</div><p class="creation-note">'+tier.label+' · 每项 '+tier.cost+' 点。未注明数值增益的条目用于角色叙事与经历。</p>'+
      '<div class="creation-grid two">'+talentCards.join('')+'</div></section>'+attributePanel()+'</div>'+specialChoices()+
      '<section class="creation-selected-bar"><span>已选禀赋</span>'+p().talents.map(id=>{const t=Object.values(TALENTS).flat().find(t=>t.id===id);return '<button type="button" onclick="CreationUI.talent(\''+id+'\')">'+esc(t?.name||id)+' ×</button>';}).join('')+(p().customChoices.talent?'<button type="button" onclick="CreationUI.clearCustom(\'talent\')">'+esc(p().customChoices.talent.name)+' ×</button>':'')+(talentCount()?'':'<small>可以不选天赋，依靠修习成长。</small>')+'</section>';
  }
  function refreshConnection(){
    const hint=$('creation-connection');
    if(!hint)return;
    const preset=TurnRuntime.openingPreset();
    const issue=TurnRuntime.connectionIssue({presetId:preset?.id});
    const hasConfiguredApi=Array.isArray(GameState.settings?.apis)&&GameState.settings.apis.some(api=>api&&api.enabled!==false&&String(api.url||'').trim());
    hint.hidden=!(issue||!hasConfiguredApi);
    $('creation-next').textContent=p().pendingLocation?'请先确认出生点':hint.hidden?'确认创建并进入聊天':'确认创建并离线入场';
  }
  function review(){
    const player=p(), stats=player.performanceStats;
    const values=STAT_CONFIG.map(s=>player.baseStats[s.key]);
    const build=Object.values(builds).find(b=>b.values.every((v,i)=>values[i]===v));
    const talents=player.talents.map(id=>name(Object.values(TALENTS).flat(),id));
    if(player.customChoices.talent)talents.push(player.customChoices.talent.name);
    const summary=[name(DIFFICULTY,player.difficulty),build?.name||'自定义分配',
      talents.length+' 项天赋','生命 '+stats.hp+' / 斗气 '+stats.dp].join(' · ');
    const blood=CreationRules.bloodlineSummary(player,catalog());
    const method=player.creationMethod==='quick'?name(CreationRules.quickBuilds,player.quickBuildId):
      player.creationMethod==='random'?'随机人生 · 种子 '+player.randomSeed:'自定义创建';
    return '<p class="creation-note">'+esc(method+(player.buildModified?' · 已微调':''))+'</p>'+
      '<p class="creation-note">'+esc(benefits(player.identity,CreationRules.bonuses(player).gold))+'</p>'+
      (CreationRules.isAlchemy(player)?'<p class="creation-note">仅获入门知识。炼制还须核实灵魂、材料、药方与训练。</p>':'')+
      '<p class="creation-note">'+esc([blood.purity,blood.awakening,blood.state,blood.limit].join(' · '))+'</p>'+
      '<details class="creation-build-review"><summary>'+esc(summary)+'</summary>'+
      '<p>'+STAT_CONFIG.map((s,i)=>esc(s.label)+' '+values[i]).join(' · ')+'</p>'+
      '<p>天赋　'+esc(talents.join('、')||'未选择')+'</p>'+effectSummary()+
      '<p class="creation-note">独立战斗按境界、装备与战斗风格另算基础值。种族生命、斗气、物攻与物防倍率分别作用于生命、斗气、攻击与防御，随后计算天赋、体质和特质。</p>'+
      '<div>'+[['bloodline','修改血脉'],['origin','修改出身'],['fate','修改命格'],['family','修改家世'],['opportunity','修改机缘'],['destiny','修改个人信息与难度'],['foundation','调整根基'],['talent','修改天赋与属性']].map(([id,label])=>
        '<button type="button" class="text-btn" onclick="CreationUI.go(\''+id+'\')">'+label+'</button>').join('')+'</div></details>';
  }
  let mapScene='',mapQuery='',mapZoom=1,mapError=false;
  let mapObserver,mapPosition;
  const failedAtlases=new Set();
  function atlasError(image){
    if(!image.isConnected)return;
    failedAtlases.add(image.parentElement.dataset.scene);
    render('enter');
  }
  function retryAtlas(){
    failedAtlases.delete(mapScene);render('enter');
  }
  function resetMap(){mapObserver?.disconnect();mapPosition=null;failedAtlases.clear();mapScene='';mapQuery='';mapZoom=1;mapError=false;}
  async function loadMap(){
    if(CreationRules.worldData())return true;
    const player=p();
    try{
      await FeatureModules.ensureShared('birthplaces');
      if(!CreationRules.worldData())throw Error('地点目录缺失');
    }catch{
      if(player!==p()||GameState.phase!=='creation')return false;
      mapError=true;
    }
    if(player!==p()||GameState.phase!=='creation')return false;
    if(player.creationChapterId==='enter')render('enter');
    return !!CreationRules.worldData();
  }
  // Always preserve the point coordinates. Show neighbouring names only when there is clear space.
  function placeLabels(map){
    const width=map.clientWidth,height=map.clientHeight;
    const points=[...map.querySelectorAll('.birth-pin')].map(pin=>({
      pin,x:pin.offsetLeft,y:pin.offsetTop,label:pin.firstElementChild
    }));
    const blocked=points.map(({x,y})=>({left:x-8,right:x+8,top:y-8,bottom:y+8}));
    const priority=({pin,label})=>pin.classList.contains('selected')?3:
      mapQuery.trim()&&label.textContent.includes(mapQuery.trim())?2:pin.classList.contains('major')?1:0;
    points.sort((a,b)=>priority(b)-priority(a));
    for(const {pin,x,y,label} of points){
      const count=points.filter(b=>Math.abs(x-b.x)<44&&Math.abs(y-b.y)<44).length;
      if(count>1){
        pin.dataset.near=count;
        pin.setAttribute('aria-description','附近有 '+count+' 处地点，按回车直接预览');
      }else{
        delete pin.dataset.near;pin.removeAttribute('aria-description');
      }
      const w=label.offsetWidth,h=label.offsetHeight;
      const left=Math.max(2,Math.min(width-w-2,x-w/2));
      const candidates=[y-h-12,y+12].filter(top=>top>=2&&top+h<=height-2);
      const free=(mapZoom>1||priority({pin,label})||points.length<=30?candidates:[]).find(top=>!blocked.some(b=>left<b.right+3&&left+w>b.left-3&&top<b.bottom+2&&top+h>b.top-2));
      const top=free??candidates[0]??0;
      if(free!=null||pin.classList.contains('selected'))blocked.push({left,right:left+w,top,bottom:top+h});
      pin.classList.toggle('labelled',free!=null);
      label.style.left=(22+left-x)+'px';
      label.style.top=(22+top-y)+'px';
    }
  }
  function centerPlace(){
    const view=$('birth-viewport'),pin=$('creation-places')?.querySelector?.('.birth-pin.selected');
    if(!view?.clientWidth)return;
    const map=$('creation-places');
    placeLabels(map);
    if(typeof ResizeObserver!=='undefined'){
      mapObserver??=new ResizeObserver(entries=>entries.forEach(e=>placeLabels(e.target)));
      mapObserver.observe(map);
    }
    if(mapPosition?.scene===mapScene){
      const list=document.querySelector('.birth-list');
      if(list)list.scrollTop=mapPosition.list;
      if(mapPosition.width===map.style.width&&mapPosition.choice===map.dataset.target){
        view.scrollLeft=mapPosition.x;view.scrollTop=mapPosition.y;return;
      }
    }
    if(!pin)return;
    view.scrollLeft=pin.offsetLeft-view.clientWidth/2;
    view.scrollTop=pin.offsetTop-view.clientHeight/2;
  }
  function previewPlace(id){
    const target=CreationRules.places.find(x=>x.id===id);
    if(!target)return;
    if(mapScene!==target.scene)mapZoom=1;
    mapScene=target.scene;
    p().pendingLocation=id===p().startLocation?'':id;
    render('enter');updateStepIndicator();
    const pin=$('creation-pin-'+id);
    (pin||$('creation-confirm-place'))?.focus({preventScroll:true});
    if(!pin)$('creation-confirm-place')?.scrollIntoView?.({block:'nearest'});
  }
  function confirmPlace(){
    if(!p().pendingLocation)return;
    pick('startLocation',p().pendingLocation);
    $('creation-pin-'+p().startLocation)?.focus({preventScroll:true});
  }
  function showMap(id,zoom=1){
    if(!CreationRules.worldData().scenes.some(s=>s.id===id))return;
    if(id!==mapScene)mapQuery='';
    mapScene=id;mapZoom=zoom;
    render('enter');
  }
  function results(){
    const query=mapQuery.trim(),places=CreationRules.places;
    const hits=places.filter(x=>query?x.name.includes(query):x.scene===mapScene);
    if(!hits.length)return '<p class="creation-note">没有匹配的地名，请换个关键词。</p>';
    const target=p().pendingLocation||p().startLocation;
    return '<small>'+(query?'全图匹配':'本图地点')+' · '+hits.length+'</small><div class="birth-list">'+hits.map(x=>
      '<button type="button" data-place="'+x.id+'" aria-pressed="'+(x.id===target)+'" onclick="CreationUI.previewPlace(this.dataset.place)">'+
      esc(x.name)+'<small>'+esc(x.region)+'</small></button>').join('')+'</div>';
  }
  function searchPlace(query){
    mapQuery=query;
    $('creation-place-results').innerHTML=results();
    const map=$('creation-places');if(map)placeLabels(map);
    if(!query){$('creation-place-search').value='';$('creation-place-search').focus({preventScroll:true});}
  }
  function mapPin(event,button){
    if(!event.detail||event.target===button.firstElementChild)return previewPlace(button.dataset.choice);
    const box=$('creation-places').getBoundingClientRect();
    const dx=x=>x.x*box.width/100,dy=x=>x.y*box.height/100;
    const distance=x=>Math.hypot(box.left+dx(x)-event.clientX,box.top+dy(x)-event.clientY);
    const points=CreationRules.places.filter(x=>x.scene===mapScene).sort((a,b)=>distance(a)-distance(b));
    const [closest]=points;
    const near=points.filter(x=>Math.abs(dx(x)-dx(closest))<44&&Math.abs(dy(x)-dy(closest))<44);
    if(near.length===1)return previewPlace(closest.id);
    const list=$('birth-near');
    list.innerHTML='<strong>附近 '+near.length+' 处 · 选择要预览的地点</strong>'+near.map(x=>
      '<button type="button" class="text-btn" data-nearby="'+x.id+'" onclick="CreationUI.previewPlace(this.dataset.nearby)">'+
      esc(x.name)+'<small>'+esc(x.region)+'</small></button>').join('')+
      '<button type="button" class="text-btn" onclick="this.parentElement.replaceChildren()">收起</button>';
    list.scrollIntoView({block:'nearest',behavior:'instant'});
  }
  function birthplace(place){
    const data=CreationRules.worldData();
    if(!data)return '<p class="creation-note">'+(mapError?'地图目录加载失败。<button type="button" class="text-btn" onclick="CreationUI.loadMap()">重新加载</button>':'正在展开山河图…')+'</p>';
    const pending=p().pendingLocation;
    const target=CreationRules.places.find(x=>x.id===pending)||place;
    if(!target)return '<p class="creation-note">出生点无效，请重新选择。</p>';
    const scene=data.scenes.find(x=>x.id===(mapScene||target.scene))||data.scenes[0];
    mapScene=scene.id;
    const failed=failedAtlases.has(scene.id);
    const pins=CreationRules.places.filter(x=>x.scene===scene.id).map(x=>{
      const active=x===target;
      return '<button type="button" id="creation-pin-'+x.id+'" data-choice="'+x.id+'" style="left:'+x.x+'%;top:'+x.y+'%" '+
        'class="birth-pin'+(active?' selected':'')+(x===place?' confirmed':'')+(active&&pending?' pending':'')+(/城$|镇$|学院$/.test(x.name)?' major':'')+'" aria-pressed="'+active+'" aria-label="'+esc(x.name)+'" title="'+esc(x.name)+'" onclick="CreationUI.mapPin(event,this)">'+
        '<span>'+esc(x.name)+'</span></button>';
    });
    const region=data.scenes.find(s=>s.id===target.id);
    const zoom=(level,title)=>'<button type="button" class="text-btn" aria-pressed="'+(mapZoom===level)+'" onclick="CreationUI.showMap(\''+scene.id+'\','+level+')">'+title+'</button>';
    return '<div class="creation-section-heading"><h3>选择出生点</h3><span>全图 '+data.nodes.length+' 处 · 选中后确认</span></div>'+
      '<section class="birth-map"><div class="birth-tools"><select aria-label="切换地区地图" class="creation-input" onchange="CreationUI.showMap(this.value)">'+
      data.scenes.map(s=>'<option value="'+s.id+'"'+(s.id===scene.id?' selected':'')+'>'+esc(s.name)+'</option>').join('')+'</select>'+
      zoom(1,'全景')+zoom(2,'放大')+zoom(4,'细看')+'</div>'+
      '<div class="birth-search"><input type="search" class="creation-input" aria-label="搜索地名" placeholder="搜索全图地名" id="creation-place-search" value="'+esc(mapQuery)+'" oninput="CreationUI.searchPlace(this.value)">'+
      '<button type="button" class="text-btn" onclick="CreationUI.searchPlace(\'\')">清空</button></div>'+
      '<div id="creation-place-results" aria-live="polite">'+results()+'</div>'+
      (failed?'<div class="birth-failure" role="status">底图加载失败，可从地名列表选择出生点。<button type="button" class="text-btn" onclick="CreationUI.retryAtlas()">重试底图</button></div>':
      '<div id="birth-viewport"><div id="creation-places" data-target="'+target.id+'" role="group" aria-label="'+esc(scene.name)+'出生地点地图" data-scene="'+scene.id+'" style="width:'+mapZoom*100+'%;aspect-ratio:'+(scene.width||data.worldWidth)+'/'+(scene.height||data.worldHeight)+'">'+
      '<img class="birth-atlas" alt="" draggable="false" onerror="CreationUI.atlasError(this)" src="'+scene.art+'">'+pins.join('')+'</div></div>')+
      '<div class="birth-info" aria-live="polite"><div id="birth-near"></div><div><span class="creation-eyebrow">'+(pending?'当前 · '+esc(place.name)+' → 待确认':'已选出生点')+' · '+esc(target.tag)+'</span>'+
      '<h3>'+esc(target.name)+'</h3><p>'+esc(target.desc)+'</p><p>当地可做 · '+esc(target.options[0])+'</p></div><div>'+
      (region&&scene.id==='world'?'<button type="button" class="text-btn" onclick="CreationUI.showMap(\''+region.id+'\')">展开地区图 ↗</button>':'')+
      (scene.id!=='world'?'<button type="button" class="text-btn" onclick="CreationUI.showMap(\'world\')">返回大陆图</button>':'')+
      '<button type="button" class="creation-nav-btn'+(pending?' primary':'')+'" id="creation-confirm-place" onclick="CreationUI.confirmPlace()"'+(pending?'':' disabled')+'>'+
      (pending?'确认为出生点 · ':'✓ 已选 ')+esc(target.name)+'</button>'+
      (pending?'<button type="button" class="text-btn" id="creation-cancel-place" onclick="CreationUI.previewPlace(\''+place.id+'\')">保留原地点 · '+esc(place.name)+'</button>':'')+
      '</div></div></section>';
  }
  function changeSupply(key,delta){
    if(p().customChoices.kit||!CreationRules.supplies.includes(key)||![-1,1].includes(delta))return;
    const count=(p().supplies?.[key]||0)+delta;
    if(count>=0)applyChoice({supplies:{...p().supplies,[key]:count}});
  }
  function changeTool(key){
    if(!p().customChoices.kit&&CreationRules.toolOptions(p()).some(x=>x.key===key)){
      applyChoice({kitTool:key});$('kit-tool')?.focus({preventScroll:true});
    }
  }
  function packing(kit){
    const {rows,inventory}=CreationRules.packingFor(p());
    const extras=CreationRules.supplies.map(key=>{
      const unit=CreationRules.customEffects[key],count=p().supplies?.[key]||0;
      const step=(n,label)=>'<button type="button" aria-label="'+label+unit.label+'" onclick="CreationUI.changeSupply(\''+key+'\','+n+')"'+(n<0&&!count?' disabled':'')+'>'+(n<0?'−':'+')+'</button>';
      return '<div class="supply-row"><span>'+unit.label+' ×'+unit.unit+' · 每组 '+unit.rate+' 点</span><div class="creation-stepper">'+step(-1,'减少')+'<output>'+count+' 组</output>'+step(1,'加购')+'</div></div>';
    }).join('');
    const totals=inventory.map(i=>'<li><strong>'+esc(i.name)+' ×'+i.qty+'</strong> <small>'+esc(rows.filter(r=>r.item.id===i.id).map(r=>r.source+' ×'+r.item.qty).join(' + '))+'</small><br>'+esc(i.desc)+'</li>').join('');
    return '<div class="creation-section-heading"><h3>初始行囊</h3><span>免费选一套 · 加购另计</span></div>'+
      '<details class="kit-options" id="kit-options"><summary>'+esc(kit.name)+' · 更换基础包（12 套）</summary><div class="creation-grid three" id="creation-kits">'+
      CreationRules.kits.map(x=>card(x.id,x.name,x.desc,0,kit.id===x.id,x.mark,"CreationUI.pick('starterKit','"+x.id+"')",x.action)).join('')+'</div></details>'+
      panel('行囊清单 · '+esc(kit.name),(kit.id==='custom'?'<p class="creation-note">已采用自定义内容。选择基础包可退回自定义费用并加购。</p>':
      '<label>普通工具 · 免费替换<select id="kit-tool" class="creation-input" onchange="CreationUI.changeTool(this.value)">'+CreationRules.toolOptions(p()).map(x=>'<option value="'+x.key+'"'+(kit.tool===x.key?' selected':'')+'>'+x.name+' · '+x.desc+'</option>').join('')+'</select></label>'+extras)+
      '<ul class="kit-items" aria-live="polite">'+totals+'</ul><p class="creation-note">启程后可尝试 · '+esc(kit.action)+'</p>','packing');
  }
  let contactDraft=null,contactUndo=null,bookQuery='';
  function resetContacts(){contactDraft=null;contactUndo=null;bookQuery='';}
  function updateContacts(rows,relationshipId=p().relationshipId){
    const previous={startContacts:p().startContacts||[],relationshipId:p().relationshipId};
    contactUndo=previous;contactDraft=null;
    applyChoice({startContacts:rows,relationshipId});
  }
  function undoContacts(){
    if(!contactUndo)return;
    const previous=contactUndo;
    if(!CreationRules.canUseRelationship(p(),previous.relationshipId)){
      previous.relationshipId='solo';showToast('原线索缺少家世或机缘，仅恢复自定联系人','info');
    }
    contactUndo=null;contactDraft=null;
    applyChoice(previous);
  }
  function removeContact(index){
    if(index===-1)return updateContacts(p().startContacts||[],'solo');
    updateContacts(p().startContacts.filter((_,i)=>i!==index));
  }
  function editContact(index=-1,loreId='',prefill=''){
    const rows=p().startContacts||[];
    const saved=loreId?rows.find(x=>x.loreId===loreId):rows[index];
    const who=CreationRules.lorePeople().find(x=>x.id===loreId);
    const old=CreationRules.relationshipOptions.find(x=>x.id===prefill)?.relationship;
    contactDraft=saved?{...saved}:{id:'rel-user-'+crypto.randomUUID(),name:who?.name||old?.name||'',role:old?.role||'',
      relation:old?.role||(CreationRules.isMinor(p())?'长辈旧交':'同乡'),attitude:old?.attitude||'友善',
      status:who?'线索待确认':'已相识',locationId:old?.locationId||p().startLocation,history:'',unfinished:'',
      loreId,mode:'canon',period:'unknown'};
    render('enter');
    const form=$('contact-editor');
    form?.scrollIntoView?.({block:'nearest',behavior:'instant'});
    form?.querySelector?.('input:not([readonly])')?.focus({preventScroll:true});
  }
  function cancelContact(){contactDraft=null;render('enter');}
  function readContact(form){
    if(!contactDraft)return;
    for(const element of form.elements)if(element.name)contactDraft[element.name]=element.value;
  }
  function saveContact(form){
    readContact(form);
    const entry=Object.fromEntries(Object.entries(contactDraft).map(([k,v])=>[k,v.trim()]));
    const issue=CreationRules.contactIssue(p(),entry);
    if(issue){form.querySelector('output').textContent=issue;return;}
    const rows=[...(p().startContacts||[])];
    const index=rows.findIndex(x=>x.id===entry.id);
    const duplicate=rows.findIndex(x=>x.id!==entry.id&&CreationRules.contactKey(x)===CreationRules.contactKey(entry));
    if(duplicate>=0){
      if(index>=0){form.querySelector('output').textContent='同名、同地、同身份的人物已在列表，请编辑原记录。';return;}
      editContact(duplicate);showToast('已打开同一人物的原记录','info');return;
    }
    if(index>=0)rows[index]=entry;
    else rows.push(entry);
    updateContacts(rows);
    $('creation-relation-detail')?.scrollIntoView?.({block:'nearest',behavior:'instant'});
  }
  function bookResults(){
    const query=bookQuery.trim();
    const people=CreationRules.lorePeople().filter(x=>x.aliases.some(s=>s.includes(query)));
    return people.map(x=>'<button type="button" class="text-btn" data-lore="'+esc(x.id)+'" onclick="CreationUI.editContact(-1,this.dataset.lore)">'+esc(x.name)+
      (p().startContacts?.some(r=>r.loreId===x.id)?' · 编辑':'')+'</button>').join('')||'<p class="creation-note">未找到人物，可按别名搜索或自定人物。</p>';
  }
  function searchPeople(value){bookQuery=value;$('contact-book-results').innerHTML=bookResults();}
  function finishContactEdit(){
    if(!contactDraft)return true;
    if(p().creationChapterId!=='enter')go('enter',true);
    $('contact-editor')?.scrollIntoView?.({block:'center',behavior:'instant'});
    showToast('这段关系尚未保存，请先保存关系或取消编辑','info');
    return false;
  }
  function contactEditor(){
    const r=contactDraft;
    if(!r)return '';
    const who=r.loreId&&CreationRules.lorePeople().find(x=>x.id===r.loreId);
    const field=(key,title,max,extra='')=>'<label>'+title+'<input class="creation-input" name="'+key+'" maxlength="'+max+'" value="'+esc(r[key])+'" '+extra+'></label>';
    const select=(key,title,list)=>'<label>'+title+'<select class="creation-input" name="'+key+'">'+list.map(item=>{
      const [value,label]=Array.isArray(item)?item:[item,item];
      return '<option value="'+esc(value)+'"'+(r[key]===value?' selected':'')+'>'+esc(label)+'</option>';
    }).join('')+'</select></label>';
    const kinds=CreationRules.isMinor(p())?['监护人','长辈旧交','亲眷',...CreationRules.contactKinds]:CreationRules.contactKinds;
    return '<section class="creation-custom"><form id="contact-editor" oninput="CreationUI.readContact(this)" onsubmit="event.preventDefault();CreationUI.saveContact(this)">'+
      (who?'<p>'+esc(who.context)+'</p>'+
        select('mode','世界书前史',[['canon','原著框架'],['free','自由演绎 · 本档设定']])+
        select('period','前史时期',[['unknown','时期待核'],['early','原著早期']])+
        '<p class="creation-note">原著框架须填写来历。仅早期有属地依据的人物可直接相识，如乌坦城的萧炎或青山镇的小医仙。其他人物请先保留为听闻或待确认。</p>':'')+
      field('name','姓名',20,who?'readonly':'required')+field('role','人物身份',40,'placeholder="如药铺伙计" required')+
      select('locationId','所在地或最后行踪',CreationRules.places.map(x=>[x.id,x.name+' · '+x.region]))+
      select('status','相识状态',CreationRules.contactStates)+
      '<label>常见关系<select class="creation-input" onchange="this.form.elements.namedItem(\'relation\').value=this.value;CreationUI.readContact(this.form)">'+
        '<option value="">自填关系</option>'+[...new Set(kinds)].map(k=>'<option'+(k===r.relation?' selected':'')+'>'+k+'</option>').join('')+'</select></label>'+
      field('relation','与我的关系 · 可自填',30,'required')+
      field('attitude','对方态度',30,'placeholder="如心有芥蒂" required')+
      field('history','共同经历或消息来历',120,'placeholder="如去年曾一起上山采药"')+
      field('unfinished','未了之事',120,'placeholder="如还欠他一次护送"')+
      '<output role="alert"></output><div><button class="creation-nav-btn primary" type="submit">保存关系</button>'+
      '<button class="text-btn" type="button" onclick="CreationUI.cancelContact()">取消编辑</button></div></form></section>';
  }
  function contactPanel(){
    const rows=CreationRules.relationshipsFor(p()),selected=CreationRules.relationshipFor(p());
    const sources=CreationRules.relationshipOptions.map(x=>{
      const check=CreationRules.relationshipRequirement(p(),x.id);
      const needs=check.missing.map(m=>m.key==='familyId'?'家世 · '+name(CreationRules.familyOptions,m.expected):'机缘 · '+name(CreationRules.opportunityOptions,m.expected));
      const badge=check.eligible?x.tag:'还需 '+needs.join('、');
      return '<div>'+card(x.id,x.name,x.desc,0,x.id==='solo'?!rows.length:p().relationshipId===x.id,x.mark,check.eligible?"CreationUI.pick('relationshipId','"+x.id+"')":'',badge,!check.eligible)+
        (!check.eligible?'<div class="contact-actions">'+check.missing.map((m,i)=>'<button type="button" class="text-btn" onclick="CreationUI.go(\''+(m.key==='familyId'?'family':'opportunity')+'\')">'+esc(needs[i])+' ↗</button>').join('')+
          '<button type="button" class="text-btn" onclick="CreationUI.editContact(-1,\'\',\''+x.id+'\')">另写相识经过</button></div>':'')+'</div>';
    }).join('');
    const summary=rows.map((r,i)=>{
      const index=i-Number(!!selected);
      return '<article><strong>'+esc(r.name)+' · '+esc(r.status)+'</strong><p>'+esc(CreationRules.contactText(r,p().startLocation))+'</p>'+
        '<p>'+esc(CreationRules.contactAction(r,p().startLocation))+'</p><div class="contact-actions">'+
        (index>=0?'<button type="button" class="text-btn" onclick="CreationUI.editContact('+index+')">编辑</button>':'')+
        '<button type="button" class="text-btn" onclick="CreationUI.removeContact('+index+')">移除</button></div></article>';
    }).join('');
    return '<div class="creation-section-heading"><h3>开局关系 · '+rows.length+' 人</h3><span>前史免费 · 不授予物资或技能</span></div>'+
      '<div id="creation-relation-detail">'+(summary||'<p class="creation-note">独自启程。也可以添加故人，或留下待查的线索。</p>')+'</div>'+
      '<div class="contact-actions"><button type="button" class="creation-nav-btn primary" id="add-contact" onclick="CreationUI.editContact()">＋ 常见关系或自定人物</button>'+
      (contactUndo?'<button type="button" class="text-btn" onclick="CreationUI.undoContacts()">撤销上次修改</button>':'')+'</div>'+
      '<details class="kit-options" id="contact-book"><summary>从世界书查找人物</summary><input class="creation-input" type="search" aria-label="搜索世界书人物" placeholder="按姓名或别名搜索" value="'+esc(bookQuery)+'" oninput="CreationUI.searchPeople(this.value)"><div id="contact-book-results" class="contact-actions">'+bookResults()+'</div></details>'+
      contactEditor()+'<div class="creation-grid three" id="creation-relationships">'+sources+'</div>';
  }
  function scenarioChoices(){
    return typeof ContentPackCore==='undefined'?[]:ContentPackCore.get('doupo')?.scenarios||[];
  }
  function selectScenario(id){
    if(GameState.phase!=='creation'||confirmCreation.pending)return;
    if(id&&!scenarioChoices().some(s=>s.scenarioId===id))return;
    if(id)p().creationScenarioId=id;
    else delete p().creationScenarioId;
    render('enter');
  }
  function scenarioPanel(choices){
    if(!choices.length)return '';
    const selected=p().creationScenarioId;
    return panel('选择剧本','<div class="creation-grid two" id="creation-scenarios">'+
      card('original','原版人生','沿用当前开场与世界书。',null,!selected,'原',"CreationUI.selectScenario('')",'默认')+
      choices.map(s=>card(s.scenarioId,s.name,s.opening,null,selected===s.scenarioId,'卷',
        "CreationUI.selectScenario('"+s.scenarioId+"')",'增加本人生专属世界书')).join('')+
      '</div><p class="creation-note">剧本随本次人生保存，出生点、行囊和初始关系保持不变。</p>');
  }
  function departure(){
    const place=CreationRules.places.find(x=>x.id===p().startLocation),kit=CreationRules.kitFor(p());
    const issues=CreationRules.validate(p(),catalog());
    const opening=CreationRules.localOpening(p(),identityName());
    const choices=scenarioChoices(),selected=choices.find(s=>s.scenarioId===p().creationScenarioId);
    if(selected)opening.opening+='\n\n'+selected.opening;
    const draft=CreationRules.draftSummary(p()),opportunity=CreationRules.opportunityFor(p());
    const custom=CreationRules.customEntries(p()).map(row=>'<p class="creation-note">'+esc(CreationRules.customText(row))+'</p>').join('');
    const traits=(CreationRules.traitOptions||[]).filter(x=>p().traitIds.includes(x.id));
    const validation=issues.length?'<div class="creation-validation" role="status">'+issues.map(i=>'<button type="button" data-error-chapter="'+esc(i.chapterId||chapterId(i.step))+'" onclick="CreationUI.go(this.dataset.errorChapter)">'+esc(i.message)+' →</button>').join('')+'</div>':'<p class="creation-ready">✓ 档案已就绪。已记录的前史将随本次人生保存，线索仍需查证。</p>';
    const details='<dl class="creation-origin-summary"><div><dt>出生点</dt><dd>'+esc(place?.spot)+'</dd></div><div><dt>命格</dt><dd>'+esc(draft.fate+' · '+CreationRules.fateFor(p()).benefit)+'</dd></div><div><dt>家世</dt><dd>'+esc(draft.family)+'</dd></div><div><dt>机缘</dt><dd>'+esc(draft.opportunity+' · '+opportunity.direction)+'</dd></div><div><dt>体质</dt><dd>'+esc(draft.body)+'</dd></div><div><dt>特质</dt><dd>'+esc(traits.map(x=>x.name).join('、')||'无')+'</dd></div><div><dt>关系</dt><dd>'+esc(draft.relationship)+'</dd></div></dl>'+custom+'<details class="creation-opening-preview"><summary>预览本地开场与行动</summary><p>预览不会保存。联网时模型会按档案重写措辞和行动，保留地点、持有物、资格与关系阶段。</p><p>'+esc(opening.opening).replaceAll('\n','<br>')+'</p><ol>'+opening.options.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ol></details>';
    $('creation-content').innerHTML=heading('CHAPTER 09 / 山河待你','选一处地方，开始你的故事','确认出生点，核对境界、机缘与行囊。')+
      '<div class="creation-callout" id="creation-connection" hidden><span>下方可预览开场。离线入场会正式保存，行动只填入草稿。</span><button type="button" class="text-btn" onclick="openConnectionSettings()">去配置</button></div>'+
      scenarioPanel(choices)+birthplace(place)+
      packing(kit)+
      contactPanel()+
      panel('你的新人生','<div class="creation-review"><div><h3>'+esc(p().name||'未填写姓名')+'</h3><p>'+esc(name(RACES,p().race)+' · '+identityName())+'</p><span>'+esc(CreationRules.genderText(p()))+' · '+esc(p().age)+'岁 · 地图形象 '+esc(draft.avatar)+' · '+esc(p().initialRealm)+' · 凡境灵魂</span></div><div><p>启程于 <strong>'+esc(place?.name)+'</strong></p><p>携带 <strong>'+esc(kit?.name)+'</strong></p><p>斗气属性 <strong>'+p().douqiAttributes.map(id=>name(DOUQI_ATTRS,id)).join('、')+(p().woodAffinity?'（夹带木气）':'')+'</strong></p><p>剩余点数 <strong>'+(p().points-p().pointsSpent)+'</strong></p></div></div>'+details+review()+validation);
    refreshConnection();
  }
  function changed(){
    if(p().quickBuildId||p().randomPreview)p().buildModified=true;
    if(p().randomPreview)for(const key of Object.keys(p().randomPreview))p().randomPreview[key]=p()[key];
  }
  function redraw(){
    save();render(p().creationChapterId);updateStepIndicator();
  }
  function applyChoice(patch,losses=[]){
    const next={...p(),...patch};
    if(!CreationRules.canUseBody(next,next.bodyId)){
      losses.push(name(CreationRules.bodyOptions,next.bodyId));next.bodyId='ordinary';
    }
    if(!CreationRules.canUseRelationship(next,next.relationshipId)){
      losses.push(name(CreationRules.relationshipOptions,next.relationshipId));next.relationshipId='solo';
    }
    const conflict=CreationRules.exclusion(next);
    if(conflict){showToast(conflict+'，请先取消原选择','error');return false;}
    const cost=CreationRules.spent(next,catalog()),delta=cost-CreationRules.spent(p(),catalog());
    if(cost>p().points&&delta>0){
      showToast('点数不足，还差 '+(cost-p().points)+' 点，请先到其他章节减配','error');return false;
    }
    if(losses.length&&!confirm('将移除「'+losses.join('、')+'」，'+(delta<=0?'退回 '+(-delta):'增加 '+delta)+' 点。继续吗？'))return false;
    Object.assign(p(),next);changed();redraw();return true;
  }
  function pick(key,id){
    const lists={race:RACES,identity:IDENTITIES,startLocation:CreationRules.places,starterKit:CreationRules.kits,
      gender:[{id:'male'},{id:'female'},{id:'custom'}],mapAvatarId:CreationRules.avatars,familyId:CreationRules.familyOptions,
      fateId:CreationRules.fateOptions,opportunityId:CreationRules.opportunityOptions,
      bloodlinePurity:CreationRules.bloodlinePurityOptions,bloodlineAwakening:CreationRules.bloodlineAwakeningOptions,
      bodyId:CreationRules.bodyOptions,relationshipId:CreationRules.relationshipOptions};
    if(!lists[key]?.some(x=>x.id===id))return;
    if(key==='race'&&!CreationRules.allowedRace(p(),id)||key==='identity'&&!CreationRules.allowedIdentity(p(),id))return;
    if(key==='bodyId'&&!CreationRules.canUseBody(p(),id)){showToast('斗气属性不满足该体质条件','error');return;}
    if(key==='relationshipId'&&id==='solo'){
      if(CreationRules.relationshipsFor(p()).length)return updateContacts([],'solo');
      return;
    }
    if(key==='relationshipId'&&!CreationRules.canUseRelationship(p(),id)){showToast('这段关系需要相应的家世与机缘来源','error');return;}
    if(key==='bloodlineAwakening'&&id==='awakened'&&p().bloodlinePurity==='common'&&!p().customChoices.bloodline){
      showToast('初步觉醒需要支脉混融或纯血根基','error');return;
    }
    if(key==='gender'||key==='mapAvatarId'){
      p()[key]=id;if(key==='gender')p().creationExplicit.gender=true;
      redraw();return;
    }
    const patch={[key]:id},losses=[];
    const replacement=Object.keys(CreationRules.customTypes).find(k=>CreationRules.customTypes[k].field===key);
    if(replacement){
      patch.customChoices={...p().customChoices};
      delete patch.customChoices[replacement];customDrafts.delete(replacement);
    }
    if(key==='starterKit'&&id!==p().starterKit)patch.kitTool='';
    if(key==='startLocation'){
      patch.pendingLocation='';mapScene=CreationRules.places.find(x=>x.id===id).scene;
    }
    if(key==='bloodlinePurity'&&id==='common'&&p().bloodlineAwakening==='awakened'){
      losses.push('初步觉醒');patch.bloodlineAwakening='dormant';
    }
    const undo=alchemyUndo;
    if(key==='bodyId')alchemyUndo=null;
    if(!applyChoice(patch,losses))alchemyUndo=undo;
  }
  function method(id){
    if(!CreationRules.creationMethods.some(x=>x.id===id))return;
    if(p().creationMethod!==id){
      p().creationMethod=id;p().quickBuildId='';p().randomPreview=null;
      backToReview=false;alchemyUndo=null;
    }
    redraw();$('creation-next').textContent=id==='custom'?'继续 · 血脉 →':'核对并入世 →';
  }
  function reviewPlan(next){
    const lists={race:RACES,identity:IDENTITIES,bloodlinePurity:CreationRules.bloodlinePurityOptions,
      bloodlineAwakening:CreationRules.bloodlineAwakeningOptions,familyId:CreationRules.familyOptions,
      fateId:CreationRules.fateOptions,opportunityId:CreationRules.opportunityOptions,
      bodyId:CreationRules.bodyOptions,relationshipId:CreationRules.relationshipOptions,startLocation:CreationRules.places,starterKit:CreationRules.kits};
    const defaults=GameStore.createGame().player;
    Object.assign(defaults,{race:'human',identity:'wanderer',startLocation:'wutan',starterKit:'traveller'});
    const losses=Object.entries(lists).filter(([k])=>p()[k]!==defaults[k]&&p()[k]!==next[k]).map(([k,list])=>name(list,p()[k]));
    for(const [key,list] of [['talents',Object.values(TALENTS).flat()],['traitIds',CreationRules.traitOptions],['douqiAttributes',DOUQI_ATTRS]]){
      for(const id of p()[key])if(!next[key].includes(id))losses.push(name(list,id));
    }
    for(const r of p().startContacts||[])if(!next.startContacts?.some(x=>x.id===r.id))losses.push(r.name);
    if(p().kitTool&&p().kitTool!==next.kitTool)losses.push('替换工具');
    if(CreationRules.supplyRows(p()).length&&!CreationRules.supplyRows(next).length)losses.push('加购物资');
    for(const row of CreationRules.customEntries(p()))if(!next.customChoices[row.key])losses.push(row.name);
    if(p().initialRealm!==CreationRules.defaultRealm&&p().initialRealm!==next.initialRealm)losses.push(p().initialRealm);
    if(p().woodAffinity&&!next.woodAffinity)losses.push('附木气');
    if(p().name&&next.name!==p().name&&p().creationExplicit.name)losses.push('姓名「'+p().name+'」');
    if(STAT_CONFIG.some(({key})=>p().baseStats[key]!==0)&&STAT_CONFIG.some(({key})=>p().baseStats[key]!==next.baseStats[key]))losses.push('自选六维');
    if(losses.length&&(!p().randomPreview||p().buildModified)&&!confirm('将替换'+losses.join('、')+'。新构筑共 '+next.pointsSpent+' 点，继续吗？'))return;
    Object.assign(p(),next);alchemyUndo=null;customDrafts.clear();resetMap();resetContacts();
    if(next.randomPreview)seedInput=String(next.randomSeed);
    save();go('enter');
  }
  function quickBuild(id){
    const issue=CreationRules.personalSelectionIssues(p())[0];
    if(issue?.control==='#input-age')return showError(issue);
    if(issue)return showError({...issue,message:'请先亲自填写姓名、年龄并选择性别和难度。'+issue.message});
    const plan=CreationRules.quickPlan(p(),id,catalog());
    if(!plan)return;
    if(plan.shortfall){showToast('还差 '+plan.shortfall+' 点，可选稳健行旅','error');return;}
    if(plan.issues.length)return showError(plan.issues[0]);
    reviewPlan(plan.next);
  }
  function randomSeed(value){seedInput=String(value);}
  function randomize(reproduce=false){
    if(!CreationRules.worldData())return loadMap().then(ready=>{
      if(ready&&p().creationMethod==='random')return randomize(reproduce);
      if(mapError)showToast('地图目录加载失败，请重新换签','error');
    });
    if(reproduce&&!/^\d+$/.test(seedInput)){showToast('请填写整数种子','error');return;}
    let seed=reproduce?Number(seedInput):Math.floor(Math.random()*4294967296);
    if(!reproduce&&seed===p().randomSeed)seed=(seed+1)>>>0;
    const plan=CreationRules.randomPlan(p(),seed,p().randomLocks,catalog());
    if(plan.issue)return showError(plan.issue);
    if(plan.error){showToast(plan.error,'error');return;}
    reviewPlan(plan.next);
  }
  function toggleRandomLock(key){
    const locks=new Set(p().randomLocks);
    if(locks.has(key))locks.delete(key);else locks.add(key);
    p().randomLocks=[...locks];redraw();
  }
  function trait(id){
    const list=CreationRules.traitOptions,selected=p().traitIds,entry=list.find(x=>x.id===id);
    if(!entry)return;
    if(selected.includes(id))return applyChoice({traitIds:selected.filter(x=>x!==id)});
    const retained=selected.filter(x=>list.find(t=>t.id===x)?.kind!==entry.kind);
    applyChoice({traitIds:retained.concat(id)});
  }
  function difficulty(id){
    const d=DIFFICULTY.find(d=>d.id===id);if(!d)return;
    p().difficulty=id;p().points=d.points;p().creationExplicit.difficulty=true;redraw();
  }
  function field(key,value){
    if(key==='genderLabel')p().genderLabel=String(value).slice(0,40);
    if(key==='name'){p().name=String(value).slice(0,20);p().creationExplicit.name=!!p().name.trim()&&p().name.length<=20&&!/[\u0000-\u001f]/.test(p().name);}
    if(key==='age'){p().ageEdited=true;p().age=String(value);p().creationExplicit.age=CreationRules.ageText(p().age)!==null;}
    if(p().randomPreview){p().randomPreview.name=p().name;p().buildModified=true;}
    summary();
  }
  function setStat(key,value){
    if(!STAT_CONFIG.some(s=>s.key===key))return;
    const old=p().baseStats[key];let val=Math.max(0,Math.min(20,Math.trunc(Number(value)||0)));
    val=Math.min(val,old+Math.max(0,p().points-CreationRules.spent(p(),catalog())));p().baseStats[key]=val;
    changed();save();syncStats();
    const realm=$('creation-content').querySelector?.('.creation-realm');
    if(realm)realm.outerHTML=realmSelectors();
    if($('custom-foundation')?.querySelector)quoteCustom('foundation');
  }
  function preset(id){
    if(!Object.hasOwn(builds,id))return;
    const baseStats=Object.fromEntries(STAT_CONFIG.map((s,i)=>[s.key,builds[id].values[i]]));
    customDrafts.delete('foundation');
    applyChoice({baseStats,...customPatch('foundation',null)});
  }
  function talent(id){
    if(!CreationRules.allowedTalent(p(),id)||!Object.values(TALENTS).flat().some(t=>t.id===id))return;
    const selected=p().talents;
    customDrafts.delete('talent');
    applyChoice({...customPatch('talent',null),talents:selected.includes(id)?selected.filter(x=>x!==id):selected.concat(id)});
  }
  function attribute(id){
    if(!DOUQI_ATTRS.some(a=>a.id===id)||!CreationRules.allowedAttr(p(),id))return;
    const old=p().douqiAttributes;
    const attrs=!CreationRules.isFree(p())?[id]:old.includes(id)?old.filter(x=>x!==id):old.concat(id);
    if(attrs.length>2){showToast('最多两种完整属性，请先取消一种','info');return;}
    const undo=alchemyUndo;alchemyUndo=null;
    if(!applyChoice({douqiAttributes:attrs,woodAffinity:attrs.includes('fire')&&p().woodAffinity}))alchemyUndo=undo;
  }
  function alchemy(){
    const player=p(), previous=player.douqiAttributes;
    if(previous[0]==='fire'&&player.woodAffinity)return;
    const next=['fire'];
    if(CreationRules.isFree(player)&&previous.length===2){
      next.push(previous[1]==='fire'?previous[0]:previous[1]);
    }
    if(previous.length&&previous[0]!=='fire'){
      const describe=ids=>ids.map(id=>name(DOUQI_ATTRS,id)).join('、');
      if(!confirm('将「'+describe(previous)+'」切换为「'+describe(next)+'」并附木气。确认切换吗？'))return;
    }
    alchemyUndo={player,attrs:[...previous],wood:player.woodAffinity};
    player.douqiAttributes=next;player.woodAffinity=true;
    changed();redraw();$('alchemy-undo')?.focus();
  }
  function undoAlchemy(){
    if(alchemyUndo?.player!==p())return;
    p().douqiAttributes=alchemyUndo.attrs;p().woodAffinity=alchemyUndo.wood;
    alchemyUndo=null;changed();redraw();
    document.querySelector('.creation-alchemy-button')?.focus();
  }
  function wood(value){
    if(value&&!p().douqiAttributes.includes('fire')){
      showToast('请先选择火属性，或使用「切换为火属性并附木气」','info');redraw();return;
    }
    alchemyUndo=null;p().woodAffinity=value;changed();redraw();
  }
  function configure(){
    RACES.forEach(r=>{const m=CreationRules.races[r.id];if(m){r.name=m.name;r.desc=m.desc;}});
    IDENTITIES.forEach(i=>{const m=CreationRules.identities[i.id];if(m){if(m.name)i.name=m.name;i.desc=m.desc;}});
    const descriptions={c2:['博闻强记','剧情线索 · 容易记住所读内容，需先获得资料。'],n5:['危机直觉','剧情线索 · 有时察觉危险征兆。'],e1:['天火亲和','剧情线索 · 对火焰敏锐，未获得异火。'],e2:['先天道体','规则修炼进展 +30%。'],r6:['剑心通明','剧情线索 · 容易领会剑法要领。'],c1:['身强体健','游戏效果：生命上限增加10%。'],c4:['精力充沛','游戏效果：斗气上限增加10%。'],c5:['耐候体质','对冷热较耐受，仍需应对极端环境。'],c6:['夜间适应','更适应昏暗环境，无法看穿完全黑暗。'],c8:['强健抗病','体质较好，不代表免疫毒药或厄难毒体。'],n1:['斗气感知','修习感知的方法，范围随境界与训练成长。'],n8:['魔兽亲和','较擅长观察魔兽；合作取决于实力、习性与关系。'],r1:['控火悟性','较容易理解控火训练，不能跳过炼药资格与配方。'],r3:['飞行斗技研习','拥有相关求学线索；获得并修成斗技前不能低阶飞行。'],r8:['丹方研习','对药材配伍有兴趣，改良仍需知识与反复试验。']};
    Object.values(TALENTS).flat().forEach(t=>{if(descriptions[t.id]){t.name=descriptions[t.id][0];t.desc=descriptions[t.id][1];}});
    TALENTS.epic.push({id:'poison-body',name:'厄难毒体',desc:'毒力与失控风险并存。需要毒丹等条件处理，不默认免毒或已掌控。'},{id:'serpent-eyes',name:'碧蛇三花瞳',desc:'与蛇类相关的罕见瞳术。控制受目标与修行条件约束。'},{id:'bloodline-trace',name:'稀薄斗帝血脉',desc:'留下族裔线索与潜力，不自动提升到高阶境界。'});
    TALENT_TIERS[0].label='素质';TALENT_TIERS[1].label='修习';TALENT_TIERS[2].label='悟性';TALENT_TIERS[3].label='禀异';TALENT_TIERS[4].label='传说';
  }
  configure();
  return {reset,selectScenario,finishContactEdit,editContact,cancelContact,saveContact,readContact,searchPeople,removeContact,undoContacts,
    changeSupply,changeTool,filterFates,loadMap,atlasError,retryAtlas,mapPin,showMap,searchPlace,setRealm,saveCustom,quoteCustom,clearCustom,cancelCustom,visited:index=>seen.has(index),returning:()=>backToReview,catalog,render,go,showError,summary,refreshConnection,previewPlace,confirmPlace,pick,method,quickBuild,randomSeed,randomize,toggleRandomLock,trait,difficulty,field,setStat,preset,talent,attribute,alchemy,undoAlchemy,wood,nudge:(key,delta)=>setStat(key,p().baseStats[key]+delta),identityFilter:value=>{identityFilter=value;render('origin');},talentFilter:value=>{talentFilter=value;render('talent');},currentIndex:()=>creationChapterIndex,currentChapter:()=>chapterId(creationChapterIndex),isLegacyNavigation:()=>false};
})();
