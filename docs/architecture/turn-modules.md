# 第三阶段 · 回合玩法模块

[turn-modules.js](../../assets/js/turn-modules.js) 中的 `TurnModules.standard` 是正式页面和 Node 测试共用的注册表。它按固定顺序提供提示词、过滤显示内容、解析回复并更新回合副本。[回合引擎](turn-engine-plan.md)继续管理请求归属、阻断和两次提交。[内置玩法](feature-modules.md)由 `FeatureRuntime` 按需加载。存档没有新增模块表或版本号。

## 一轮如何执行

1. [turn-runtime.js](../../assets/js/turn-runtime.js) 在调用时装配内置规则核心与独立的战斗设置。`promptContext` 将生成前的角色、地图与场景快照传给注册表。请求预览和实际请求共用 [game-core.js](../../assets/js/game-core.js) 的 `assembleTavernPrompt`。
2. `context` 先写入 `parts`。主入口继续负责文体、变量、输出格式和玩家附加提示。纯文本元数据规则和战斗协议放在 `afterFormat`。场景上下文最后加入，超过预算时才生成短版。仅完整场景进入请求时，回复可据此更新场景事项。
3. [turn-effects.js](../../assets/js/turn-effects.js) 先处理变量，再建立候选角色、会话和通知列表。每个模块依次解析、清理和结算。后续模块只看到前面模块清理过的文本。人物档案更新沿用本次请求的信号和标识。异步等待结束后检查请求归属和进度。
4. 回复正则执行后，`protect` 恢复本地规则管理的字段。重演按新的正文证据重新结算，保留已有探索进度。完成战报标记后，候选结果经 [GameTransactions.commit](game-services.md) 一次提交。地图建议只在提交成功后根据原始回复显示。

流式预览、历史消息和只读标签页共用 `TurnRuntime.visible`。显示过滤不写存档，也不触发玩法结算。完整和未结束的控制块都会从显示内容中清除。

## 两种顺序

| 位置 | 执行顺序 |
| --- | --- |
| 提示词正文前的玩法信息 | 概要 → 委托历练与结案记录 → 记忆 → 待核对技能 → 异火 → 驻地 → 共享人物资料 → 剧情任务 → 地图 → 角色卡与开放世界 |
| 输出格式之后 | 纯文本元数据例外 → 战斗协议。场景资料在计算上下文预算时追加。 |
| 回复处理 | 地图建议清理 → 剧情任务 → 驻地与场景 → 异火 → 概要 → 战斗 → 静修 → 重演时保留探索进度 → 角色数值 → 人物档案 |

战斗使用独立设置。战报仍要保留原输入标识，重试时同时传递 `regenerate` 和 `battle-report`。人物档案的独立接口仅在玩家启用自动更新时调用。场景绑定沿用地图与驻地聊天 API 配置。[静修规则](feature-loading.md)由 `PracticeCore` 处理，推演时无需加载驻地界面。境界更新以概要模块核验过的正文事实为准，旧档模式字段不参与判断。委托账本和历练仍受本地保护。

## 接入一个模块

在 `turn-modules.js` 声明一个对象，按回复执行顺序加入 `standard` 的数组。按需在 `TurnRuntime` 接入依赖。模块只使用传入的数据与适配器，不自行加载页面、读取凭据、提交进度或显示通知。

| 字段或方法 | 约定 |
| --- | --- |
| `id` | 唯一标识，以小写字母开头，后续允许小写字母、数字和连字符。 |
| `feature`、`pausedFields` | 供单独使用注册表的调用方注入 `deps.enabled` 过滤规则。被过滤的模块在重演时保留当前角色的这些字段。游戏主入口使用全部内置规则。 |
| `contextOrder`、`context(input, deps, out)` | 提供上下文时指定整数顺序，数值相同按注册顺序。同步追加内容，输入只读。 |
| `visible(text, deps)` | 同步返回可显示文本，即使被过滤也要处理，不能改变原消息。 |
| `parse(text, deps)` | 同步返回包含 `cleaned` 的解析结果。核心缺席时可返回空值。被过滤时仍执行。 |
| `settle(turn, output, deps)` | 被过滤时跳过。可返回 Promise。更新 `turn.player`、候选会话的派生字段和 `turn.notices`。生成前状态、当前状态和历史消息均只读。 |
| `protect(turn, deps)` | 在回复正则后同步执行，始终保护本地规则管理的字段。 |

`TurnModules.create(entries)` 复制注册时的接口和保留字段。单元测试可以将独立注册表作为 `applyTurnEffects(input, { ...deps, modules })` 的依赖注入。可运行示例见[注册和顺序测试](../../tests/turn-modules.test.cjs)与[副本结算测试](../../tests/turn-effects.test.cjs)。

## 验证

在仓库根目录使用 Node.js 24。浏览器脚本中的 `$browser` 指向本机 Chromium，`$releaseDir` 使用严格构建输出的目录。

```powershell
node --test tests/turn-modules.test.cjs tests/turn-effects.test.cjs tests/turn-engine.test.cjs
node --test tests/*.test.cjs
node tools/release.cjs --require-tracked --build
node tests/game-tabs.browser.cjs $browser --modules
node tests/game-tabs.browser.cjs $browser --modules --root $releaseDir
```

[浏览器用例](../../tests/turn-modules.browser.cjs)使用隔离存档和模拟模型。先预览并发送带驻地、异火和静修证据的回复，使用不同正文重演，核对提示词、原输入标识、可见正文、会话与主进度。完整回归还应在两套目录分别执行 `--turns`、`--services`、`--journey`、`--editors`、`--boundaries`，并在源码目录执行 `--battle-fixture`。
