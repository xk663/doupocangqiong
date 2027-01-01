# TavernLite Engine

`src/llm-engine/index.mts` 是项目内独立的前端 LLM 引擎。它只接收普通对象和回调，不读取 PixiJS 场景树、DOM 或游戏全局变量。构建产物是 `assets/js/llm-engine.js`，浏览器加载后提供 `globalThis.TavernLiteEngine`，Node 回归测试可以直接 `require` 同一文件。

## 游戏内的引擎检查器

「偏好设置 → 引擎」中的「下轮预览」和「预设 → 预览实际请求」共用 `TurnRuntime.previewRequest`。每次预览都通过 `TavernWiring.prepared` 和 `prepareTavernRequest` 读取当前会话，应用输入正则、预设、世界书和模型路由。预览不会调用模型、提交消息或生成骰池。正式推演的概率条目、骰池及裁剪量可能与预览不同。

检查器打开时会读取聊天草稿。在检查器里编辑或试用示例不会回写聊天框。「最近推演」读取本页内存中最近一次组装好的请求，仅在当前人生和会话均匹配时显示，刷新页面后清空。该记录不能证明服务已收到请求或成功回复。

「导出脱敏配置」下载一份 JSON 诊断摘要，仅包含接口类型、部分数值参数和统计数据，不包含地址、密钥、模型名、预设正文和聊天记录。检查器不再复制配置或历史到 `llm*` 表，已有独立调试数据保留。

## 独立引擎入口

```js
const storage = TavernLiteEngine.createMemoryStorage();
const engine = new TavernLiteEngine.TavernEngine({
  storage,
  getGameState: () => game.getPublicState(),
  getPlayer: () => game.getPlayerProfile(),
  getScene: () => game.getSceneDescription()
});

await engine.init();
const sessionId = await engine.sessions.forSave(currentSaveId);
const preview = await engine.preview({sessionId, input: playerInput});
const result = await engine.generate({
  sessionId,
  planId: preview.planId,
  onToken: text => dialogueUI.appendDraft(text)
});
```

`preview` 只编译计划，不发请求，也不写入会话。计划包含最终消息、世界书命中、宏追踪、正则追踪、预算、裁剪记录和脱敏请求体。`generate` 只有在模型完整返回、会话修订号仍匹配并通过输出处理后才提交用户消息与助手消息。

## 配置导入

```js
await engine.saveConnection({
  id: 'deepseek', name: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1',
  model: 'deepseek-chat', apiKey: key, stream: true, timeout: 120000
});
await engine.importPreset(presetJson, {id: 'story'});
await engine.importWorldbook(worldbookJson, {id: 'main-world'});
await engine.importRegexProfile({id: 'default', scripts: regexRows});
await engine.connection.use('deepseek');
await engine.preset.use('story');
await engine.worldbook.enable(['main-world']);
await engine.regex.use('default');
```

连接档案负责目标地址和模型。预设负责提示词和采样参数。导入预设不会修改连接，切换连接也不会覆盖预设。配置导出通过 `engine.exportConfig()` 自动去除 Key、授权头和其他敏感字段。

## 存储

生产页面可以复用当前 Dexie 数据库。适配器使用 `DoupocangqiongTavern`，在保留现有 `lorebooks`、`presets`、`characterCard`、`tavernSettings`、`chats` 表的前提下增加 `llm*` 表。

当前连接、预设、世界书和正则配置会写入 `llmSettings.active`，重新创建引擎后自动恢复。会话消息、变量和回合修订仍按 `saveId` 隔离。

```js
const storage = TavernLiteEngine.createDexieStorage({db});
const engine = new TavernLiteEngine({storage});
await engine.init();
```

生成期间不会保持 IndexedDB 写事务。提交阶段检查 `session.revision`，并在同一事务中写入消息、变量和世界书状态。Memory storage 用于单元测试和调试页。

## 调试页与验证

启动项目静态服务器后打开 [`demo/tavernlite-engine.html`](../demo/tavernlite-engine.html)。页面默认使用模拟 provider，可以查看完整预览和提交链路。切换为 OpenAI 兼容接口时，Key 只存在当前页面内存。

```powershell
npm.cmd run build:modules
node --test tests/llm-engine.test.cjs
```

当前首版实现了 OpenAI 兼容 Chat Completions、SSE 流式解析、取消、连接测试和模型列表、JSON 预设/世界书/正则导入导出、基础宏、关键词与递归世界书、输入/提示词/输出/显示正则、估算预算、历史裁剪、会话隔离和重新生成失败恢复。Gemini 与 Anthropic 原生协议、Worker 正则隔离、完整酒馆行为对照样本留在后续兼容阶段。
