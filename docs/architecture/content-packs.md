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

## P3 A · 可选剧本与人生绑定

创角最后一章默认选中「原版人生」。选择「乌坦城药车」会在开场预览中加入一段坊市见闻，出生点、行囊和初始关系仍由创角选项决定。A 负责开场、资料隔离和存档绑定，B 按同一份日程和事件定义处理地图交谈。

### 从选择到提交

1. `doupo-content-pack.js` 登记 `caravan-v1` 使用的人物和地点 ID，再注册 `doupo.scenarios`。注册器只保留声明式字段，校验引用、重复 ID 和交谈条件。日程以午夜起算的分钟数记录，含起点、不含终点，跨夜分为两段。每人每天完整覆盖 1440 分钟。地图仍按需加载，确认创角时再核对实际人物和节点。
2. 选择只写入草稿的 `creationScenarioId`。确认时 `ContentPackCore.bindScenario` 为本次人生生成专属世界书，`player.scenario` 保存包标识与版本、剧本标识与修订号、规则集、人物与地点 ID、`lorebookId` 和初始为空的 `events`。剧本定义里的事件条件与未听说的消息不会写入世界书。
3. `GameTransactions.startChat` 在一次 IndexedDB 事务中新增世界书、写入首个会话和主进度，提交后才将书加入内存资料库。失败时回到原草稿，取消创角不写入剧本资料。
4. 每个新会话通过 `chat.lorebookIds` 继承本人生的专属书。通用书仍由角色卡的启用和暂停设置决定。角色卡迁移跳过带 `scenarioOwner` 的书，避免相同叙事卡跨人生合并专属资料。世界书界面单独显示本次剧本，只读且不能转挂到另一张卡。
5. `TavernWiring.scenarioBook` 在预览、发送与提交前核对 `lifeId`、会话绑定、版本和专属书。找不到对应依赖时提示恢复原包或完整存档，仍可查看聊天和导出。原版人生不添加 `scenario`。当前基础包版本为 3，药车剧本修订号为 1，存档沿用独立的 v2/v3 格式。

现有本地完整备份和 Discord 备份仍包含原有资料库。需要在设备间只转移一个人生时，使用[单人生文件](../gameplay/save-library.md)，无需云服务。

## P3 B · 地图日程与手札

在乌坦城打开地图，选择「寻访人物」查看位置。走近后点「打听」，以交谈开始的游戏时刻判定，每次花费 15 分钟。

| 游戏时刻 | 苏掌柜 | 林护卫 | 当面打听 |
| --- | --- | --- | --- |
| 06:00–09:59 | 坊市长街 | 佣兵告示处 | 苏掌柜告知招募的时间和地点 |
| 10:00–11:59 | 佣兵告示处 | 佣兵告示处 | 林护卫告知去向，不要求先见苏掌柜 |
| 12:00–19:59 | 坊市长街 | 佣兵告示处 | 普通交谈，错过的机会次日再开 |
| 20:00–次日 05:59 | 临街客栈 | 临街客栈 | 普通回访，仍可交付已有委托 |

- `WorldCore.resolveNpcSchedule(data, ctx, npcId)` 只读绑定、时钟和当日记录。原版及其他人物沿用昼夜地点。`nearbyNpcs` 以同场景、距离不超过 5 判定；同地标记只在渲染时错开。查看地图、自由交谈草稿、请求预览和未确认的建议都不推进时间或触发事件。
- `WorldCore.transition` 先确认人物在场，再结算线索和耗时。11:55 开始，12:10 结束仍能赶上。`player.scenario.events` 按事件保存首次获知的 `{id, npcId, revision, day}`，`dailyEvents` 仅在实际触发后出现。`day` 从第 1 年 1 月 1 日的 1 起算，每月 30 日、每年 12 月。跨日只清理当日触发记录，不补发错过的线索。
- `WorldMapBridge.commit` 复用 `GameTransactions.local`，保存失败时撤回玩家、时钟、手札和本次回溯点。修炼和委托也在本地提交时清理过期记录，无需先打开地图。手札保留最近 60 条，`journalView` 为界面和模型提供最近 5 条及其中未覆盖的已知线索，文字取自锁定修订，不直接使用存档提供的事件文本。
- `TurnModules` 保护剧本、地点、手札及同名状态变量。重演沿用原回合保存的地图事实，关闭场景联动不丢失这些事实；进度已变时仍由 `ReplayGuard` 拒绝重演。回溯恢复玩家和游戏时钟，不按现实时间推算。

### 回归验证

使用 Node.js 24 和 `npm ci` 安装开发依赖。首次运行浏览器测试前执行 `npx playwright install chromium firefox`。Playwright 仅用于测试，不进入静态发布包。

- `npm run check:modules`、`npm test`、`npm run check:release` 分别检查构建产物、单元测试和发布清单。
- `node --test tests/world-map.test.cjs tests/game-services.test.cjs` 检查日程边界、跨月、跨年、多日修炼、委托、每日去重及手札上限。
- `npm run test:scenarios` 在 Chromium 和 Firefox 中各创建三个独立存储环境，验证创角取消与重试、后续会话、交替读档和缺包导出。药车流程实测 09:59 与 11:55 点击打听、寻人位置更新、草稿与预览只读、重演、保存失败重试、刷新与回溯。第三套存储验证单人生导入、同 ID 资料隔离、继续打听及回溯。请求使用本地模拟响应。
- `node tools/release.cjs --require-tracked --build` 生成合并发布目录。将输出目录作为参数传给 `npm run test:scenarios -- <发布目录>`，重复浏览器验证。

## 扩展流程

1. 新增一个独立脚本并注册唯一的小写包 ID。
2. 将地点、人物、势力、规则和阶段秘密写入包的 `lore.entries`。
3. 为条目设置 `category`、`enabled`、`constant`、`noRecurse` 等世界书控制字段，避免把所有资料注入每次请求。
4. 如需专用地图、创角或结算，另外实现题材规则服务，并通过现有状态、玩法模块和事务接口接入。
5. 为新包增加校验、世界书命中、预算和旧存档兼容测试，再运行完整 Node、发布和浏览器回归。

内容包不会把整部作品的后期秘密默认注入角色视野。阶段信息仍由条目的启用状态、世界书选择和现有请求组装规则共同控制。
