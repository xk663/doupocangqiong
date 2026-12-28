(function(root,factory){
  'use strict';
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else{root.TitleMenu=api;if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',api.init,{once:true});else api.init();}
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const text=(value,limit=100)=>typeof value==='string'?value.trim().slice(0,limit):'';
  function unfinished(p){
    return typeof GameStore!=='undefined' ? GameStore.unfinished(p) :
      !!(p && !p.realm && (p.creationDraft || p.creationChapterId || (p.worldMode && p.creationStep!=null)));
  }
  function latestSave(slots) {
    let latest = null;
    let latestTime = -Infinity;
    for (const slot of Array.isArray(slots) ? slots : []) {
      if (!slot || slot.deletedAt || !slot.player || unfinished(slot.player) || typeof slot.id !== 'string') continue;
      const time = Number(slot.updatedAt || slot.timestamp) || 0;
      if (!latest || time > latestTime) {
        latest = slot;
        latestTime = time;
      }
    }
    return latest;
  }
  function describe(state,world,readSaves){
    const p=state?.player||{};
    if(state?.phase!=='creation'&&!unfinished(p)&&text(p.name)&&text(p.race))return {available:true,label:'继续人生',name:text(p.name,40),details:[text(p.realm)||'实力未记录',text(world?.location)||'所在地未记录'].join(' · '),source:'current'};
    try{
      const list=typeof readSaves==='function'?readSaves():[];
      const s = latestSave(list);
      if(s){return {available:true,label:'继续人生',name:text(s.player.name,40)||'未命名角色',details:[text(s.player.realm)||'实力未记录',text(s.worldState?.location)||text(s.player.location)||'所在地未记录'].join(' · '),source:'save'};}
    }catch{return {available:false,label:'继续人生',name:'存档库暂无法读取',details:'请打开存档管理检查，原数据已保留。',source:'error'};}
    return {available:false,label:'继续人生',name:'待启新卷',details:'山河尚未落笔，故事由此开始。',source:'empty'};
  }
  function render(){
    const host=document.getElementById('view-title');if(!host)return;
    const state=typeof GameState!=='undefined'?GameState:null,world=typeof WorldState!=='undefined'?WorldState:null;
    const info=describe(state,world,typeof getSaves==='function'?getSaves:null);
    const summary=host.querySelector('.title-resume');
     const sourceLabel={current:'当前自动进度 · 独立于手动存档',save:'可读取的手动存档',empty:'尚无可继续进度',error:'存档读取状态'}[info.source];
    if(summary){summary.setAttribute('aria-label',sourceLabel);let source=document.getElementById('title-resume-source');if(!source){source=document.createElement('small');source.id='title-resume-source';summary.querySelector('div')?.prepend(source);}source.textContent=sourceLabel;}
    const resume=document.getElementById('btn-continue');
    if(resume){
      resume.disabled=!info.available;
      resume.setAttribute('aria-disabled',String(!info.available));
      resume.setAttribute('data-available',String(info.available));
    }
    for(const [id,value]of [['title-continue-label',info.label],['title-resume-name',info.name],['title-resume-details',info.details]]){const e=document.getElementById(id);if(e){e.textContent=value;e.title=value;}}
  }
  function init(){
    const host=document.getElementById('view-title');if(!host)return;
    render();new MutationObserver(()=>{if(host.classList.contains('active'))render();}).observe(host,{attributes:true,attributeFilter:['class']});
    window.addEventListener('storage',e=>{if(['doupo_runtime','doupo_player','doupo_saves'].includes(e.key)||e.key===null)render();});
  }
  // Offline manifest. Keep verified source revisions separate from deployment versions.
  const releases=[
    {version:'开发版 8e251cf',date:'2026-12-26',
     changes:['偏好设置新增引擎检查器，可预览请求并检查模型回复。','独立调试页支持模拟推演和中途停止。'],
     saves:'检查器的调试会话独立保存，不会写入本次人生。'},
    {version:'开发版 47ea8f3',date:'2026-12-26',
     changes:['更新地图交互和明暗主题，调整小屏阅读布局。','推演中断后可保留已保存的行动，稍后重演。'],
     saves:'继续支持 v1 至 v3 手动存档。旧回合若缺少重演记录，可通过回溯或新行动继续。'}
  ];
  return {latestSave,describe,render,init,releases};
});
