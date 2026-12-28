# 第二阶段 · 独立回合引擎

**已实施。** 引擎复用第一阶段的[状态、存储和事务服务](game-services.md)。Node.js 测试可以在没有页面、真实网络和数据库时运行完整推演，浏览器继续使用原来的按钮、存档和模型接口。

## 文件与职责

[game-core.js](../../assets/js/game-core.js) 的 `runTavernTurn` 保留业务前置检查，再把纯数据命令与输入框分别交给 `TurnRuntime.run(command, composer)`。开场、普通发送、续写、重演和战报共用同一引擎实例。入口页按玩法模块、结算、引擎、运行适配器、主入口的顺序加载脚本。

| 位置 | 第二阶段职责 |
| --- | --- |
| `game-core.js` | 保留现有调用签名、输入框、操作前置检查、回放校验值和原有的请求准备函数。 |
| [turn-engine.js](../../assets/js/turn-engine.js) | 导出 `createTurnEngine(deps)`，负责请求归属、阶段切换、取消、重演、两次提交和清理。浏览器和 Node 可加载同一份实现。 |
| [turn-effects.js](../../assets/js/turn-effects.js) | `applyTurnEffects(input, deps)` 从生成前状态、工作副本、完整回复和内置规则计算待提交结果，返回会话、角色、世界状态和提示。 |
| [turn-runtime.js](../../assets/js/turn-runtime.js) | 装配当前游戏依赖，调用模型和玩法服务，处理页面事件、草稿匹配、流式预览及清理。按需装配内置玩法的规则依赖。 |
| 复用 `tavern-core.js`、`tavern-wiring.js`、`replay-guard.js` | 继续处理请求协议、正则、上下文、重演快照和进度校验。 |
| 复用 `game-transactions.js` | `saveInput` 独立保存玩家消息，`commit` 原子保存回复和进度。引擎不直接访问 Dexie 或 localStorage。 |

[第三阶段的玩法模块](turn-modules.md)已接入提示词、正文过滤和副本结算。引擎沿用现有脚本加载方式和数据结构。

## 发送之前

主页面通过 `runTavernTurn` 调用 `TurnRuntime.preflight`。预检使用会话预设与场景路由，重演取原行动的场景。首次手输且尚无会话时，先检查再建会话。预检与流式、普通发送共用 `TavernCore.connection`，只核对本地配置，无需请求模型。预设或场景指定的接口不可用时停止发送，保留草稿。未配置时仍可生成本地开场。

输入已保存后发生的网络错误由 `TavernFailureUI` 保留，重试核对会话、输入、失败记录和 `ReplayGuard` 后走重演。旧版失败记录缺少输入标识时，只在最后一条仍为玩家行动且时间匹配的情况下提供重试。预览占位、连接提示和正文变化前分别判断玩家是否在底部，上翻阅读时仅提供定位按钮。

## 调用约定

```js
const result = await TurnRuntime.run({
  chatId, content, regenerate, generationType, sceneTarget, battleReportId
}, composer);
```

- `capture` 返回当前人生标识、会话和计算所需的状态副本。页面用 `isCurrent` 校验活动会话和请求归属，用 `stamp` 检查进度。密钥只由模型适配器读取。
- `ensureConversation`、`generate`、异步结算和两个保存入口接收同一个 `AbortSignal`。阻断按钮调用 `engine.stop()`。取消后保留请求归属，直到该请求的 `finally` 完成。
- `prepare` 复用 `TavernWiring.prepared` 和 `prepareTavernRequest`。`generate` 适配 `callLLM`、`callLLMStream`，对引擎统一返回完整回复。请求预览继续复用准备逻辑，不能发起生成或写进度。
- `emit` 交给界面处理输入已保存、流式正文、请求检查、失败记录、地图建议和模型路由提示。事件携带 `requestId` 与 `chatId`，旧请求不能清空新草稿或替换新会话的预览。
- 返回值包含 `status`、`phase`、`inputSaved`、`committed` 和 `mirrored`。`status` 可取 `busy`、`cancelled`、`failed`、`committed`。界面据此区分草稿可重发、输入可重演和已保存但本地副本失败。提交后的显示错误不能触发重试结算。

独立测试通过 CommonJS 加载 `createTurnEngine` 和 `applyTurnEffects`。可运行的依赖装配例子见 [turn-engine.test.cjs](../../tests/turn-engine.test.cjs) 的第一个用例。正式页面与测试都使用同一对调度和结算函数。测试用内存数组记录写入，正式页面通过 `GameTransactions` 写入。

## 一轮推演必须保持的顺序

| 阶段 | 行为 | 中断或失败时 |
| --- | --- | --- |
| `prepare` | 取得请求归属，等待回合规则就绪后记录基线。普通推演仅在缺少探索记录时初始化地图，重演沿用原记录。重新确认场景草稿和会话。 | 保留未提交的草稿，拒绝迟到的资源回调。 |
| 保存输入 | 新回合跑用户正则，生成 `turnBefore`，附加战报标识，调用 `saveInput`。提交后才清空匹配的输入框和记录回溯点。 | 提交前取消不留隐藏消息。提交后失败允许重演。 |
| 重演分支 | 用 `ReplayGuard.assertCurrent` 和 `TavernCore.regeneration` 还原原输入及生成前状态。跳过保存输入，保留原回复直到新回复提交。 | 进度已变化或没有快照时，在请求发出前停止。 |
| `response` | 使用最后一条玩家消息的标识稳定世界书选择。按预设走流式或普通请求。正文预览保留现有节流、滚动位置和结束标记校验。 | 保留可诊断的失败阶段，取消后不能自动补发。 |
| `process` | 在副本上依次处理变量、任务、场景与驻地、异火、概要、战斗、静修、人物档案和回复正则。最后保护本地规则管理的记录，生成重演校验值。 | 不发布临时角色、变量、技能或战斗结果。每次异步等待后重新校验请求。 |
| `save` | 一次 `commit` 提交会话、角色和世界，成功后才更新显示、清理失败记录并提示路由冲突。 | 数据库失败保持提交前状态。本地副本失败仅提示导出备份。 |
| 清理 | 仅当前请求可以释放发送状态和刷新当前会话。 | 回到可操作状态，旧请求不能解锁新请求。 |

战报重试同时具备 `regenerate: true` 和 `generationType: 'battle-report'` 两个条件，接口必须分别传递。已提交的战报输入按原消息标识复用，不再扣除生命或资源。

## 回归范围

| 验证 | 观察结果 |
| --- | --- |
| 固定时钟和标识的发送、重演、战报重试 | 首次提交玩家输入，重演复用原消息。战报两次请求均保留请求类型，结算一次。 |
| 冻结结算输入 | 检查角色、变量、消息及战斗副本。重演保护本地进度，控制标签从正文移除。异步档案操作取消后停止后续处理。 |
| 分阶段停止 | 分别暂停资源、输入处理、输入写入、请求准备、模型响应、结算、回复提交。取消后不能继续写入或遗留忙碌状态。 |
| 浏览器对照 | 使用合成角色、模拟模型和隔离数据库，检查普通发送、续写、流式阻断、重演的请求类型、消息序列、存档内容和阻断提示。 |

在[第一阶段验证命令](game-services.md#回归验证)的基础上增加以下检查。隔离战斗页位于 `tests/fixtures`，仅在源码目录运行。

```powershell
node --test tests/turn-engine.test.cjs tests/turn-effects.test.cjs
node tests/game-tabs.browser.cjs $browser --turns
node tests/game-tabs.browser.cjs $browser --turns --root $releaseDir
node tests/game-tabs.browser.cjs $browser --battle-fixture
```
