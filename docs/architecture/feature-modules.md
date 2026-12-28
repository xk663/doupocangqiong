# 聊天核心、斗破内容与内置玩法

## 入口与旧存档

创角完成或继续旧档后，游戏导航直接提供以下入口。

| 入口 | 可用内容 | 玩法条件 |
| --- | --- | --- |
| 大世界 | 地图、人物交谈、探索与旅行 | 地点发现、人物距离和路线条件仍由地图规则判断。 |
| 修炼驻地 | 场景互动、住所记录和静修课 | 可以在当前地点拟定行动。进入页面不会自动获得住所或设施。 |
| 排行榜 | 异火榜、美人榜、调查手记与人物档案 | 异火记录依赖正文证据。独立人物档案接口仍需玩家自行配置和启用。 |
| 任务、概要 → 总览 | 乌坦行旅委托、修炼与突破 | 乌坦委托需在乌坦城街区办理。修炼仍检查金币、历练、境界和修炼模式。 |

四项玩法无需单独启用。战斗、场景联动和人物档案自动更新保留各自设置。原有的自由叙事或规则修炼模式、委托账本、人物记录、地图进度和回溯点随人生保存。

[GameStorage.currentSettings](../../assets/js/game-storage.js) 在读取本地进度、旧版设置、IndexedDB 主记录和恢复备份时，仅从设置副本中去掉旧字段 `featureModules` 与 `featureModulesUpdatedAt`。旧开关值及时间戳不参与进度选择。新建备份和后续正常保存使用当前设置，无需扫描或改写旧手动档。角色恢复仍按[进度提交规则](game-services.md)比较时间戳。

## 三层边界

| 层 | 主要文件 | 责任 |
| --- | --- | --- |
| 聊天与保存基础 | `tavern-core.js`、`tavern-wiring.js`、预设、世界书、记忆、`save-manager.js`、`game-tabs.js`、主入口回合控制 | 请求组装、模型调用、历史显示、回合提交、保存、读档、回溯和多标签写入保护 |
| 斗破内容 | `doupo-content.js`、`user-flames.js`、`lore-canon.js`、`lore-catalog-*.js`、`content-pack-core.js`、`doupo-content-pack.js` | 创角与界面静态目录、斗破默认规则、用户补充异火、世界书目录和迁移。内容包核心负责可替换的世界观资料注册与生成。 |
| 内置玩法 | `feature-modules.js`、`feature-runtime.js` 与各玩法 UI/规则模块 | 页面入口、依赖顺序、按需资源加载、操作条件与事务保护 |

`doupo-content.js` 是 UMD 模块。浏览器使用 `DoupoContent`，Node 使用 `require('./assets/js/doupo-content.js')`。浏览器必须先加载 `user-flames.js`，因为第18、20、21种异火引用其中的补充资料。

内容包当前包含16个具名属性：`DIFFICULTY`、`RACES`、`IDENTITIES`、`STAT_CONFIG`、`PERF_STAT_LABELS`、`TALENTS`、`TALENT_TIERS`、`DOUQI_ATTRS`、`REGION_DATA`、`ROOM_DATA`、`HEAVENLY_FLAMES`、`MARKET_ITEMS`、`MARKET_LOCATIONS`、`DOUQI_REALMS`、`NPC_DYNAMIC_RULES`、`DEFAULT_STYLE_GUIDE`。入口保留同名别名，调用方无需改变；这些值按原声明迁移，没有改动数值、顺序和文案。`GameState`、`StudioState` 等可变运行状态不属于内容包。

## 回合中的玩法接口

[回合玩法模块](turn-modules.md)按固定顺序提供上下文并处理回复。游戏使用全部内置规则，由各规则检查正文证据、玩家选择和操作条件。未打开驻地页面也可记录静修。重演沿用原行动，按照新回复重新核对证据，不重复结算委托奖励。

## 资源加载与页面生命周期

[第四阶段资源加载说明](feature-loading.md)列出了上下文和页面各自的就绪条件、失败重试、浏览器测量方式及对照结果。

[FeatureRuntime](../../assets/js/feature-runtime.js) 在入口注册资源目录，不触发下载或保存。通用加载器 `FeatureModules` 只接受 `assets/` 下可信的本地 JS/CSS 路径。它按依赖顺序加载脚本，对并发请求和共享文件去重。失败后可再次打开重试。游戏不向加载器传入存档里的开关。

| 资源组 | 主要按需资源 | 触发时机 |
| --- | --- | --- |
| `world` | 地图数据、飞行帧、导航、规则、桥接 | 聊天只需要左列资源。进入地图后再加载地区和地点目录、地图样式、界面与渲染器。 |
| `residence` | `practice-core.js` | 聊天可独立处理静修与场景时间。进入驻地时加载画景、页面、手记、地点目录和样式。 |
| `atlas` | `beauty-art.js`、`journey-notes.js`、`flame-ui.js` 和名录样式 | 进入名录时加载，人物立绘脚本与人员页面共享。 |
| `progression` | `cultivation-ui.js`、`wutan-journey-ui.js`、`progression-runtime.js`、对应样式 | 首次进入概要或任务页时加载，两页共用 |

`world-regions.js`、`place-scenes.js`、`place-interactions.js` 由地图和驻地共享，顺序不能颠倒。地图导航依赖 `world-flight-frames.js`，地图规则依赖导航。修炼 UI 必须在成长运行适配器配置之前可用。

切换页面时以最新导航为准。卸载地图会停止移动和渲染订阅，迟到的移动结果不能结算。地图预览、聊天中的地图事实和行动建议只读取已有探索进度。真正执行行动时，地图桥接层会重新核对状态并提交。

等待规则资源时可以阻断推演，原对话和未发送草稿会保留。共享下载仍可供后续页面使用，取消的回合不会在下载完成后恢复发送。

## 为什么仍保留部分纯核心与战斗 bridge

`ResidenceCore`、`FlameCore`、`BattleCore` 的控制标签清理必须继续处理旧聊天，避免历史元数据暴露在正文中。`CultivationCore.protectPlayer` 必须继续保护规则状态；`SummaryCore` 读取 `WutanJourneyCore` 的任务投影，因此这些纯核心常驻。

战斗核心目前在工厂初始化时捕获 `BattleEngine` 与 `BattleRules`。`BattleBridge` 同时管理保存、未结束战斗锁和战报续写，已有 `active` 或 `report-pending` 状态不能因界面关闭而绕过。当前保留这些基础脚本；实际战斗 iframe 和其中的展示资源仍在打开战斗时加载。正在进行的战斗需要先结束并处理战报，才能关闭战斗模式。

这次拆分没有压缩、转码、缩放或替换图片和视频，也没有改变原图路径。原画仍包含在发布资源中，按需加载减少的是不使用对应玩法时的请求与执行工作；不能据此宣称整个发布包更小。当前未给出首屏耗时、内存或总包体积的改善数字。

## 验证范围

- `doupo-content.test.cjs`：以迁移前的逐项摘要验证16个目录的值与顺序；检查浏览器/CommonJS结果、补充异火和内容模块无媒体处理。
- `optional-gameplay.test.cjs`、`progression-integration.test.cjs` 覆盖场景绑定、调查手记、静修、地图记录与奖励保护。
- `feature-modules.test.cjs`、`feature-runtime.test.cjs`、`feature-world-lifecycle.test.cjs` 覆盖资源顺序、共享缓存、失败重试、取消和地图卸载。
- `feature-restore.test.cjs` 覆盖新进度、旧版设置、数据库恢复、旧档导入、本地副本失败与只读标签页。

在仓库根目录执行 `npm.cmd test` 运行 Node 回归。浏览器脚本使用隔离配置，`$browser` 指向 Chromium，`$releaseDir` 指向本次严格构建目录。前两条命令不依赖旧发布包。最后一条可选，`$oldReleaseDir` 应指向新玩家默认关闭四项玩法的旧版。

```powershell
node tests/game-tabs.browser.cjs $browser --builtins
node tests/game-tabs.browser.cjs $browser --builtins --root $releaseDir
node tests/game-tabs.browser.cjs $browser --builtins --upgrade-from $oldReleaseDir --root $releaseDir
```

[升级用例](../../tests/builtin-gameplay.browser.cjs) 在同一浏览器来源中保留旧记录，再加载目标版本。核对继续人生、完整备份恢复、四项玩法入口、委托结算、规则修炼、重载和原手动档内容。另见[按需加载验收](feature-loading.md)和[历史拆分记录](../verification/feature-modules-2026-11-28.md)。
