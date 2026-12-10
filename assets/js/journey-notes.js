/* Optional reading case and guided practice. Notebook choices belong to this life. */
var JourneyNotes = (() => {
  'use strict';
  const enabled = id => typeof FeatureRuntime === 'undefined' || FeatureRuntime.enabled(id);
  function available(id) {
    if (enabled(id)) return true;
    showToast('该玩法已关闭，可在偏好设置中重新开启。','info'); return false;
  }
  function caseBlocked() {
    if(typeof GameTabs!=='undefined'&&!GameTabs.canWrite())return true;
    if(typeof tavernState!=='undefined'&&(tavernState.isLoading||tavernState.isSending||tavernState.isEditingMemory||tavernState.isEditingLore))return true;
    const transactions=[
      typeof FeatureRuntime==='undefined'?null:FeatureRuntime,
      typeof SaveManager==='undefined'?null:SaveManager,
      typeof WorldMapBridge==='undefined'?null:WorldMapBridge,
      typeof BattleBridge==='undefined'?null:BattleBridge,
      typeof SummaryUI==='undefined'?null:SummaryUI,
      typeof ResidenceUI==='undefined'?null:ResidenceUI,
      typeof BeautyRoster==='undefined'?null:BeautyRoster,
      typeof PersonnelUI==='undefined'?null:PersonnelUI,
      typeof CultivationUI==='undefined'?null:CultivationUI,
      typeof WutanJourneyUI==='undefined'?null:WutanJourneyUI,
      typeof ProgressionRuntime==='undefined'?null:ProgressionRuntime
    ];
    return transactions.some(api=>api&&typeof api.isBusy==='function'&&api.isBusy());
  }
  const exhibits = [
    ['守井人的口述','“三更，南井口的青光朝上蹿了两次。我没下井，但我敢说火就在井底。”'],
    ['驼队账房的口述','“我守在北边废窑，青光贴着窑壁走。那夜起了风，井口比我这儿晚亮半刻。”'],
    ['旧窑的检修拓图','拓图上，废窑的导风孔直通南井；孔壁附有薄薄一层青釉。两处都没有留下向外扩散的灼裂纹。图角记着：逆风时，井壁可照见窑口灯色。']
  ];
  const conclusions = [
    ['井底藏着火种','守井人见到了光，却没有看到火焰的根部。再对一下风向和两处亮起的时间。'],
    ['北窑就是火源','北窑先亮是有用的证词，但青釉也能反光。还缺少能辨认热源的现场证据。'],
    ['两处可能看见同一束反光','两份口述不必有一份是假话。风孔和时差支持反光的解释。这宗旧案能排除“见光即有火”，还不能证明青莲地心火在此。']
  ];
  const methods = {
    breath:['数息收气','我把一周天拆作三段，只在换息时留意斗气散在哪一段。先试一遍，若气息不稳便停下。'],
    posture:['换势复练','我保持原来的吐纳节奏，只放松肩肘，比较同一处经脉在换势前后的滞涩。'],
    mentor:['请人听息','我先确认附近是否有愿意指点、也懂这门功法的人。如能请教，请其听我走半个周天，指出一处可复验的偏差。'],
    verify:['复验并尝试过关','我按上次观察重走原来的周天，再撤去刚才的辅助，试能否独立稳住。若仍散气，记下与上次不同之处；只有积累与身体条件确实足够，才尝试正式突破。']
  };
  function cluePanel(){
    if(!enabled('atlas'))return '';
    const note=GameState.player.flameCase||{}, seen=Array.isArray(note.seen)?note.seen:[];
    return '<section class="fire-section"><h3>沙井青光 · 旧案校读</h3><p>一份商旅抄本把两处青光都归作青莲地心火。翻查抄本，判断它究竟能证明什么。</p>'+
      exhibits.map(([title,body],i)=>seen.includes(i)?'<details open><summary>'+title+'</summary><p>'+body+'</p></details>':'<button class="text-btn" onclick="JourneyNotes.clue('+i+')">翻查'+title+'</button>').join('')+
      (seen.length===3?'<p>你的判断</p>'+conclusions.map(([title],i)=>'<button class="text-btn" onclick="JourneyNotes.conclude('+i+')">'+title+'</button>').join(''):'')+
      (conclusions[note.answer]?'<blockquote>'+conclusions[note.answer][1]+'</blockquote>':'')+
      (note.answer===2?'<button class="text-btn" onclick="FlameUI.draft(\'verifyCase\')">把待核实的问题带入正文 ↗</button>':'')+'</section>';
  }
  function updateCase(change){
    if(!available('atlas'))return;
    if(caseBlocked()){showToast('请先结束当前操作并确认此页面可写，再记入调查手记','info');return;}
    const old=GameState.player,next=TavernCore.clone(old);
    next.flameCase=change(next.flameCase||{seen:[]});
    GameState.player=next;
    if(!saveToLocalStorage()){GameState.player=old;showToast('调查手记未能保存','error');return;}
    if(typeof FlameUI!=='undefined')FlameUI.render();
  }
  function clue(i){if(Number.isInteger(i)&&exhibits[i])updateCase(n=>({...n,seen:[...new Set([...(n.seen||[]),i])]}));}
  function conclude(i){if(Number.isInteger(i)&&conclusions[i])updateCase(n=>[0,1,2].every(k=>n.seen.includes(k))?{...n,answer:i}:n);}
  function practicePanel(){
    if(!enabled('residence'))return '';
    const log=GameState.player.breathPractice||[],esc=TavernCore.escapeHtml;
    return '<section class="res-proposal"><div><h3>静修课 · 稳住一个周天</h3><p>引得气来，却未必留得住。选一种方法，只改变一个条件，再看散气发生在哪里。</p>'+
      log.slice(-3).map(r=>'<p><strong>'+esc(r.method)+'</strong> · '+esc(r.observation)+'</p>').join('')+
      Object.entries(methods).filter(([id])=>id!=='verify'||log.length).map(([id,[title]])=>'<button class="res-text-button" onclick="JourneyNotes.practice(\''+id+'\')">'+title+' ↗</button>').join('')+'</div></section>';
  }
  function practice(id){
    if(!available('residence'))return;
    if(!Object.hasOwn(methods,id))return;
    if(id==='verify'&&!GameState.player.breathPractice?.length)return;
    const log=GameState.player.breathPractice||[];
    const text='【静修课 · '+methods[id][0]+'】\n'+methods[id][1]+
      (log.length?'\n上次正文观察：'+log.at(-1).observation:'')+
      '\n请按实际境界、功法、地点与伤势描写一次可观察的结果。说明气息在哪一段稳定或散去，以及下次可验证什么。';
    if(typeof ResidenceUI!=='undefined')return ResidenceUI.draft(text);
    if(typeof SceneDialogue!=='undefined')return SceneDialogue.draft(text,'residence');
  }
  function recordPractice(player,user,body){
    if(!enabled('residence'))return;
    const method=Object.values(methods).find(([label])=>user?.content?.startsWith('【静修课 · '+label+'】'));
    if(!method)return;
    const visible=TavernCore.proseText(TavernCore.parseOutput(body.replace(/<(think|thinking|sum|vars|option|ui_sys|[a-z_]+_updates)\b[^>]*>[\s\S]*?(?:<\/\1>|$)/gi,'')).maintext);
    const sentences=visible.match(/[^。！？\n]+[。！？]?/g)||[];
    const quote=sentences.filter(s=>/周天|散气|吐纳|换息|气息|经脉|突破|指点/.test(s)).slice(-2).join('').slice(0,360);
    if(quote)player.breathPractice=(player.breathPractice||[]).filter(r=>r.turn!==user.id).concat({turn:user.id,method:method[0],observation:quote}).slice(-12);
  }
  return {cluePanel,clue,conclude,practicePanel,practice,recordPractice};
})();
