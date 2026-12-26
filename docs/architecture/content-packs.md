# 第六阶段 · 世界观内容包

第六阶段把世界观资料从默认页面入口中抽成可注册的内容包。当前斗破苍穹是内置的第一个包，其他题材可以复用同一套注册、校验和世界书生成接口。

## 内容包边界

内容包负责世界观资料和叙事规则。它可以提供包名、题材、说明、规则摘要、世界书条目以及可选的创角目录元数据。内容包不直接访问 DOM、IndexedDB、模型密钥或回合提交服务。

现有 `DoupoContent` 仍保留斗破专用的地图、创角数值和玩法规则。这些规则需要专门的游戏规则实现，不能仅靠世界观条目自动替换。内容包接口让叙事资料可以复用，专用玩法可以逐步按题材拆成新的实现。

## 文件与接口

| 文件 | 职责 |
| --- | --- |
| `assets/js/content-pack-core.js` | 注册、校验、查询内容包，并将包内世界书转换为现有世界书记录。 |
| `assets/js/doupo-content-pack.js` | 把当前 202 条目录、目录版本和斗破叙事规则注册为 `doupo` 包。 |
| `assets/js/lore-catalog-data.js` | 保存斗破目录的结构化条目和异火资料。 |
| `assets/js/lore-catalog.js` | 处理斗破目录生成、旧版本迁移、编辑保留和校订摘要。 |
| `tests/content-pack.test.cjs` | 验证包校验、重复注册、世界书生成、浏览器入口和斗破目录兼容。 |

注册接口使用普通 JavaScript 对象，最小结构如下。

```js
ContentPackCore.register({
  id: 'my-setting',
  version: 1,
  metadata: {
    name: '我的题材',
    genre: '奇幻冒险',
    description: '题材范围与叙事重点'
  },
  rules: ['资料不足时保留未知'],
  lore: {
    name: '我的世界书',
    entries: [{
      id: 'city',
      keys: ['主城', '城门'],
      content: '主城由多个势力共同维护。',
      category: '地点',
      enabled: true
    }]
  }
});
```

条目 ID 在包内必须唯一，关键词和正文必须是非空字符串。注册完成后包和条目会被冻结，避免运行期间被页面状态意外修改。`createLorebook` 会把 `contentPackId`、版本、元数据和规则摘要写入世界书及条目，旧的世界书匹配、编辑和存档流程仍然可用。

## 斗破默认包

入口按 `lore-catalog-data → lore-catalog → content-pack-core → doupo-content-pack → game-core` 的顺序加载。首次启动通过 `ContentPackCore.createLorebook('doupo', ...)` 创建默认世界书，保留目录版本 3、修订号 1、202 条记录和后期秘闻的默认关闭状态。

旧测试夹具或历史入口缺少内容包注册器时，默认创建函数回退到 `LoreCatalog.create`。这只保护旧装配方式，不会改变正式入口的内容包路径。

## 扩展流程

1. 新增一个独立脚本并注册唯一的小写包 ID。
2. 将地点、人物、势力、规则和阶段秘密写入包的 `lore.entries`。
3. 为条目设置 `category`、`enabled`、`constant`、`noRecurse` 等世界书控制字段，避免把所有资料注入每次请求。
4. 如需专用地图、创角或结算，另外实现题材规则服务，并通过现有状态、玩法模块和事务接口接入。
5. 为新包增加校验、世界书命中、预算和旧存档兼容测试，再运行完整 Node、发布和浏览器回归。

内容包不会把整部作品的后期秘密默认注入角色视野。阶段信息仍由条目的启用状态、世界书选择和现有请求组装规则共同控制。
