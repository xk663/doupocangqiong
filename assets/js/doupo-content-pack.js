(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('./content-pack-core.js'),require('./lore-catalog.js'));else root.DoupoContentPack=factory(root.ContentPackCore,root.LoreCatalog);})(typeof globalThis!=='undefined'?globalThis:this,function(contentPacks,loreCatalog){
 'use strict';
 const npcIds=['su-merchant','lin-guard'],placeIds=['wutan-market','wutan-guild','wutan-inn'];
 contentPacks.registerRuleSet('caravan-v1',{npcIds,placeIds});
 // Game minutes from midnight, with an exclusive end. Split nights at midnight.
 const slot=(npcId,placeId,start,end)=>({npcId,placeId,start:start*60,end:end*60});
 const nights=npcId=>[slot(npcId,'wutan-inn',0,6),slot(npcId,'wutan-inn',20,24)];
 return contentPacks.register({
  id:'doupo',version:3,
  scenarios:[{
   scenarioId:'wutan-caravan',revision:1,basePackId:'doupo',basePackVersion:3,ruleSet:'caravan-v1',
   name:'乌坦城药车',npcIds,placeIds,
   opening:'乌坦城坊市近来多了几辆罩着青布的药车。药铺门口的木牌上，收货人的落款是苏掌柜。',
   schedule:[...nights('su-merchant'),slot('su-merchant','wutan-market',6,10),
    slot('su-merchant','wutan-guild',10,12),slot('su-merchant','wutan-market',12,20),
    ...nights('lin-guard'),slot('lin-guard','wutan-guild',6,20)],
   events:[
    {id:'recruitment',action:'talk',...slot('su-merchant','wutan-market',6,10),content:'苏掌柜说，每天十时至正午，林护卫在佣兵告示处招募随车人手。'},
    {id:'destination',action:'talk',...slot('lin-guard','wutan-guild',10,12),content:'林护卫说，这趟药车要把药材送往青山镇。'}
   ]
  }],
  metadata:{name:'斗破苍穹',genre:'修炼奇幻',description:'以斗气修行、势力关系与阶段性世界情报为核心的世界观内容包。'},
  rules:['角色身份与原著人物分离，玩家不自动继承原著关系与资源。','秘密按阶段和角色已知情报揭示，世界书出现不代表角色已经知晓。','突破、炼药、旅行和异火相关行动保留条件、资源与失败后果。'],
  lore:{name:'斗破苍穹世界观',catalogVersion:loreCatalog.version,catalogRevision:1,
   catalogSummary:{curated:loreCatalog.entries().length,preserved:0,retired:0,hidden:loreCatalog.entries().filter(entry=>!entry.enabled).length},entries:loreCatalog.entries()}
 });
});
