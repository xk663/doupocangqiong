# 第一阶段 · 状态与提交规则

同一人生里的会话共用当前角色和世界进度。聊天记录中的 `playerState` 和 `openWorldState` 只描述当时的状态。切换会话、接受战斗或处理普通战斗行动时，旧副本不能覆盖当前进度。

## 修改进度时选哪个入口

| 操作 | 提交入口 | 成功与失败的边界 |
| --- | --- | --- |
| 地图移动、委托、修炼、调查、使用道具 | `GameTransactions.local(changes, options)` | 同步写入 `doupo_runtime`。写入失败撤回本次替换、保存标记和本次新增的回溯点，包括恢复被挤出的最旧回溯点。 |
| 从游戏返回首页 | `SaveManager.saveProgress()` | 用 `GameTransactions.write` 一起保存当前会话、活动 ID、主进度和本人生回溯记录。数据库提交后才更新本地副本。两者成功后才离开游戏。 |
| 玩家输入 | `saveInput(chat, check, signal)` | 单独提交到 `chats`。提交前取消会保留草稿。提交后遇到模型失败，玩家消息留在会话中，可直接重演。 |
| 模型回复、战斗、角色档案、记忆 | `commit({chat, player, openWorldState, check, checkStored, signal})` | 涉及角色或世界时，在同一个 IndexedDB 事务中更新主记录和相关会话。只改聊天时不重写角色。 |
| 新会话、删除、重置 | `startChat`、`deleteChat`、`resetChat` | 开场与活动会话指针一起提交。删除时只更新必要的指针。重置时保留其他会话的回溯点。 |
| 读档、回溯、跨表迁移 | `restore` 或 `write(tables, persist, options)` | 读档和回溯把主进度与对应人生的回溯记录一起提交。完整读档合并资料库，保留无关会话。仅角色存档也同步替换回溯记录。 |

### 两条调用示例

本地操作先计算新值。传入原对象并在调用前修改它，会让回滚失去原值。需要回溯的操作传入 `snapshot: true`。

```js
GameTransactions.local(
  {player: nextPlayer, economy: nextEconomy, gameTime: nextTime},
  {snapshot: true, failure: '修炼未保存，本次消耗已撤回'}
);
```

数据库操作先构造工作副本，用 `check` 校验请求和当前状态，用可选的 `checkStored` 校验库中的原会话。取消信号一直有效到事务结束。业务计算、网络请求和界面更新都应放在数据库事务之外。

```js
const result = await GameTransactions.commit({
  chat: nextChat, player: nextPlayer, openWorldState: nextWorld,
  signal: controller.signal, check: ensureCurrent
});
if (result.mirrored === false) showToast('进度已保存到数据库，请导出备份', 'info');
```

数据库失败会抛错，界面保留旧状态。成功时 `committed` 为真，`mirrored` 表示本地副本写入结果。只保存会话时该值为 `null`。副本失败时保留已提交的结果，不能重复生成、消耗资源或结算战斗。

## 服务分工

| 文件 | 职责 |
| --- | --- |
| [game-state.js](../../assets/js/game-state.js) | `GameStore` 创建角色和会话默认值。`read()` 返回实时引用，`apply()` 只替换允许的字段。`snapshot()` 深拷贝回溯所需数据，不复制本机连接配置。 |
| [game-storage.js](../../assets/js/game-storage.js) | `GameStorage` 打开 Dexie 数据库、读取资料库、生成主进度、写入自动进度并在启动时恢复。 |
| [game-transactions.js](../../assets/js/game-transactions.js) | `GameTransactions` 检查写入权，阻止并发提交，管理事务、取消、发布和失败回滚。 |
| [game-tabs.js](../../assets/js/game-tabs.js) | `GameTabs` 用 Web Locks 协调页面。只读页读取已保存的角色和剧情，保存期间不能接管。 |
| [save-manager.js](../../assets/js/save-manager.js) | `SaveManager` 继续管理手动存档库、可携带备份、恢复点和回溯压缩。 |

入口按 `game-state → game-storage → game-transactions → game-tabs → game-core` 的相对顺序加载。合并包沿用相同顺序。旧界面仍能使用 `GameState`、`tavernState`、`saveToLocalStorage()` 和 `takeSnapshot()`。世界书、预设和正则编辑器仍有各自的资料库事务。

## 返回与手动存档

“存档”使用 `SaveManager.create()` 新增一份完整快照。“返回”只更新可继续进度，保留全部手动档，包括同名和同日的快照。数据库事务失败时留在游戏内。若只有本地副本失败，提示数据库已保存，允许导出备份。在当前进度未变化时再次返回，只重试本地写入。

创角期间 `GameStore.persistedRead()` 只向设置保存提供原有正式人生。创角选择、锁定、撤销和章节不进入自动进度、手动档、会话与回溯。返回首页放弃临时内容。确认后先将候选角色和会话绑定至实际聊天界面，等待导航成功，再用 `GameTransactions.startChat` 在同一事务内写入会话与主进度。事务失败恢复原会话、回溯和世界，页面保留输入供重试。数据库提交成功后才更新本地副本并请求联网开场。

`GameStore.restoreWorld` 保留原记录中可选的 `spaceLayer` 和 `timeline` 字段的有无。缺失时由提示词显示逻辑提供默认文案，避免刷新后改变重演校验值。

## 刷新后从哪里恢复

主游戏新建的 `DoupocangqiongTavern` 使用 Dexie v1。引擎适配器可以将同名库扩展到 v2。遇到 `VersionError` 时，写入页按现有版本打开，检查五张游戏表的主键和 `chats.updatedAt` 索引后再恢复进度。额外的引擎表保持原样。结构不兼容时停止启动，显示版本提示，不降级或重建存档库。正常的多标签冲突仍通过「只读阅览」和接管处理。

1. 优先读取本地 `doupo_runtime` v2。缺少该记录时兼容 `doupo_settings`、`doupo_player` 和 `doupo_phase`。本地写入成功后才更新保存时间。兼容副本写入失败不会撤销主记录。
2. 从 `DoupocangqiongTavern` 的 `tavernSettings/main` 读取角色和世界。以本地 `settings.playerSavedAt` 为基准，分别采用时间更新的 `playerStateAt` 和 `runtimeStateAt` 对应的数据。只读页用同一规则选取角色。
3. 新时间戳至少比已知进度大一，即使连续操作发生在同一毫秒。数据库事务未完成时，旧版保存入口返回失败，避免把旧角色写成更新的进度。旧版玩法开关及其时间戳在[读取设置时](feature-modules.md)被忽略，不参与进度选择。
4. 按恢复出的 `lifeId` 加载 `rewind:<lifeId>`，再从同一人生中选取活动会话。手动存档仍兼容 v1 至 v3，无需升级 IndexedDB 表结构。

## 回归验证

在仓库根目录使用 Node.js 24。浏览器脚本接收本机 Chromium 可执行文件路径，每次使用隔离配置和合成存档。

```powershell
node --test tests/*.test.cjs
node tools/release.cjs --require-tracked --build
node tests/game-tabs.browser.cjs $browser --player-flow
node tests/game-tabs.browser.cjs $browser --player-flow --root $releaseDir
node tests/game-tabs.browser.cjs $browser --services
node tests/game-tabs.browser.cjs $browser --services --root $releaseDir
```

`--player-flow` 使用独立临时配置，从标题页创建角色，检查键盘焦点、创角校验、离线开场、指定接口配置、失败后的滚动、恢复旧行动、十次进出和存储故障。该用例使用模拟响应与合成存档，覆盖 360×800、390×844 和 1366×768 下的失败卡布局。

`$browser` 是浏览器路径，`$releaseDir` 是构建命令输出的目录。`--services` 验证真实 IndexedDB 中的输入取消、重试、本地副本失败、只读页刷新和主页面重载。将该选项依次换成 `--journey`、`--editors`、`--boundaries` 可复测玩法、编辑器和大存档。每组都会检查多标签页接管及草稿恢复。

回合调用和提交次序见[第二阶段独立回合引擎](turn-engine-plan.md)。
