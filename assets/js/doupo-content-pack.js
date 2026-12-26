(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('./content-pack-core.js'),require('./lore-catalog.js'));else root.DoupoContentPack=factory(root.ContentPackCore,root.LoreCatalog);})(typeof globalThis!=='undefined'?globalThis:this,function(contentPacks,loreCatalog){
 'use strict';
 return contentPacks.register({
  id:'doupo',version:3,
  metadata:{name:'斗破苍穹',genre:'修炼奇幻',description:'以斗气修行、势力关系与阶段性世界情报为核心的世界观内容包。'},
  rules:['角色身份与原著人物分离，玩家不自动继承原著关系与资源。','秘密按阶段和角色已知情报揭示，世界书出现不代表角色已经知晓。','突破、炼药、旅行和异火相关行动保留条件、资源与失败后果。'],
  lore:{name:'斗破苍穹世界观',catalogVersion:loreCatalog.version,catalogRevision:1,
   catalogSummary:{curated:loreCatalog.entries().length,preserved:0,retired:0,hidden:loreCatalog.entries().filter(entry=>!entry.enabled).length},entries:loreCatalog.entries()}
 });
});
