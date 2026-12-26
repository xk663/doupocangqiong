# 聊天核心、斗破内容与可选玩法

主入口正在按三层整理：聊天与保存为基础，斗破静态设定集中成内容包，地图、驻地、名录和本地成长按开关加载。当前仍是以斗破世界观为中心的应用；创角、提示词和回合控制仍有专用逻辑，尚未成为可以直接替换任意世界观的通用平台。

## 默认行为与旧存档

没有旧进度或已保存偏好的新环境中，四项扩展玩法默认关闭。在「偏好设置 → 扩展玩法」可以分别开启大世界地图、驻地与场景、异火与美人名录、委托与规则修炼。聊天、角色创建、概要、任务记录、记忆和存档仍可使用。

旧环境和导入存档没有 `featureModules` 字段时，按旧版行为启用四项玩法；已有明确开关时保留原选择。新建人生沿用当前保存的偏好，不会在每次创角时重置开关。战斗继续使用原有独立设置，不属于这四项开关。

关闭只暂停对应界面入口、操作和新回合联动，不删除探索位置、住所、异火与人物档案、修炼状态或委托账本。关闭规则修炼入口也不会把已选的 `rules` 模式改成自由叙事；模型仍不能改写规则负责的境界、历练和委托结算。重新开启后从原有记录继续。

开关写入当前设置与自动进度，完整备份携带开关。恢复旧备份时保留兼容默认值，恢复含开关的备份时以该备份为准；设置时间戳用于区分本地自动进度与数据库中的较新偏好。切换与保存失败会撤回设置，不先销毁仍在使用的界面。

## 三层边界

| 层 | 主要文件 | 责任 |
| --- | --- | --- |
| 聊天与保存基础 | `tavern-core.js`、`tavern-wiring.js`、预设、世界书、记忆、`save-manager.js`、`game-tabs.js`、主入口回合控制 | 请求组装、模型调用、历史显示、回合提交、保存、读档、回溯和多标签写入保护 |
| 斗破内容 | `doupo-content.js`、`user-flames.js`、`lore-canon.js`、`lore-catalog-*.js`、`content-pack-core.js`、`doupo-content-pack.js` | 创角与界面静态目录、斗破默认规则、用户补充异火、世界书目录和迁移。内容包核心负责可替换的世界观资料注册与生成。 |
| 可选玩法 | `feature-modules.js`、`feature-runtime.js` 与各玩法 UI/规则模块 | 开关持久化、依赖顺序、按需资源加载、入口挂载、关闭后的操作守卫 |

`doupo-content.js` 是 UMD 模块。浏览器使用 `DoupoContent`，Node 使用 `require('./assets/js/doupo-content.js')`。浏览器必须先加载 `user-flames.js`，因为第18、20、21种异火引用其中的补充资料。

内容包当前包含16个具名属性：`DIFFICULTY`、`RACES`、`IDENTITIES`、`STAT_CONFIG`、`PERF_STAT_LABELS`、`TALENTS`、`TALENT_TIERS`、`DOUQI_ATTRS`、`REGION_DATA`、`ROOM_DATA`、`HEAVENLY_FLAMES`、`MARKET_ITEMS`、`MARKET_LOCATIONS`、`DOUQI_REALMS`、`NPC_DYNAMIC_RULES`、`DEFAULT_STYLE_GUIDE`。入口保留同名别名，调用方无需改变；这些值按原声明迁移，没有改动数值、顺序和文案。`GameState`、`StudioState` 等可变运行状态不属于内容包。

## 回合中的玩法接口

[回合玩法模块](turn-modules.md)按固定顺序提供上下文并处理回复。开关决定哪些玩法能提供上下文和写入候选结果。已关闭玩法的控制块仍会从正文中清除，重演时保留当前档案。资源加载和开关持久化仍由下述服务处理。

## 加载与关闭

[第四阶段资源加载说明](feature-loading.md)列出了上下文和页面各自的就绪条件、失败重试、浏览器测量方式及对照结果。

`FeatureModules` 只接受 `assets/` 下可信的本地 JS/CSS 目录，按依赖顺序加载脚本，共享资源去重。并发打开同一模块使用同一次加载；失败可以再次打开重试。模块关闭后，已请求的脚本可能仍留在页面中，因此运行操作必须检查 `FeatureRuntime.enabled(id)`，不能把“存在某个全局变量”当成开关。

| 开关 | 主要按需资源 | 保留行为 |
| --- | --- | --- |
| `world` | 地图数据、飞行帧、导航、规则、桥接 | 聊天只需要左列资源。进入地图后再加载地区和地点目录、地图样式、界面与渲染器。 |
| `residence` | `practice-core.js` | 聊天可独立处理静修与场景时间。进入驻地时加载画景、页面、手记、地点目录和样式。 |
| `atlas` | `beauty-art.js`、`journey-notes.js`、`flame-ui.js` 和名录样式 | 进入名录时加载，人物立绘脚本与人员页面共享。暂停自动归档后保留原资料。 |
| `progression` | `cultivation-ui.js`、`wutan-journey-ui.js`、`progression-runtime.js`、对应样式 | 进入概要或任务页时加载操作界面；关闭后仍展示已有目标与任务账本 |

`world-regions.js`、`place-scenes.js`、`place-interactions.js` 由地图和驻地共享，顺序不能颠倒。地图导航依赖 `world-flight-frames.js`，地图规则依赖导航。修炼 UI 必须在成长运行适配器配置之前可用。

关闭地图时停止移动与渲染订阅，之后旧的操作按钮和异步移动结果不能结算。已加载的 `WorldMapBridge.ensure()` 在关闭期间不会归一化或覆盖探索记录，未知版本字段也不会被顺手清理。关闭来源后，场景草稿文本保留，场景专用路由和绑定停止使用；普通聊天不要求地图或驻地 UI 已加载。

重演旧对话时，已关闭模块使用当前已保存的档案与探索记录，避免旧回合快照覆盖最新记录或复活已不存在的字段。推演准备阶段等待玩法资源时可以立即阻断，保留草稿与原对话；共享下载仍可供后续页面使用，但不会继续发送已取消的回合。

## 为什么仍保留部分纯核心与战斗 bridge

`ResidenceCore`、`FlameCore`、`BattleCore` 的控制标签清理必须继续处理旧聊天，避免历史元数据暴露在正文中。`CultivationCore.protectPlayer` 必须继续保护规则状态；`SummaryCore` 读取 `WutanJourneyCore` 的任务投影，因此这些纯核心常驻。

战斗核心目前在工厂初始化时捕获 `BattleEngine` 与 `BattleRules`。`BattleBridge` 同时管理保存、未结束战斗锁和战报续写，已有 `active` 或 `report-pending` 状态不能因界面关闭而绕过。当前保留这些基础脚本；实际战斗 iframe 和其中的展示资源仍在打开战斗时加载。正在进行的战斗需要先结束并处理战报，才能关闭战斗模式。

这次拆分没有压缩、转码、缩放或替换图片和视频，也没有改变原图路径。原画仍包含在发布资源中，按需加载减少的是不使用对应玩法时的请求与执行工作；不能据此宣称整个发布包更小。当前未给出首屏耗时、内存或总包体积的改善数字。

## 验证范围

- `doupo-content.test.cjs`：以迁移前的逐项摘要验证16个目录的值与顺序；检查浏览器/CommonJS结果、补充异火和内容模块无媒体处理。
- `optional-gameplay.test.cjs`：普通聊天缺少 UI 时的场景捕获、关闭后保留草稿和账本、地图途中关闭不结算、重新开启和旧按钮拒绝执行。
- `feature-modules.test.cjs`、`feature-runtime.test.cjs`、`feature-restore.test.cjs`：加载顺序、共享资源、开关、失败撤回、读档兼容与偏好恢复。
- `feature-world-lifecycle.test.cjs`、`progression-integration.test.cjs`：关闭地图的生命周期、异步加载取消、实际聊天回合中关闭玩法与重演后的档案保留。
- 现有聊天、创角、存档、修炼、驻地和地图测试继续检查原行为。

运行 `node --test tests/*.test.cjs` 可执行本地回归测试。测试使用模拟响应和合成数据；浏览器真实加载、具体模型服务兼容性与部署验收另行验证，不由这条命令证明。

本次自动化、浏览器和原画完整性核验见[可选玩法拆分与原画保护验收](../verification/feature-modules-2026-11-28.md)。
