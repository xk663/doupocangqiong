# 自建后端接入与函数调用方案

## 现在可以直接连接的接口

在「偏好设置 → 核心 → 模型连接」添加接口，选择协议并填写 Base URL。每次新增都默认选中「OpenAI 兼容」，编辑时保留原类型。浏览器直接访问模型服务，只有 Gemini 的固定本机通道例外。

| 渠道 | 获取模型 | 生成正文 | 填写 Key 后的鉴权 | 流式 |
| --- | --- | --- | --- | --- |
| OpenAI 兼容 | GET `/v1/models` | POST `/v1/chat/completions` | `Authorization: Bearer …` | SSE |
| OpenAI Responses | GET `/v1/models` | POST `/v1/responses` | `Authorization: Bearer …` | SSE，等待 `response.completed` |
| Anthropic 兼容 | GET `/v1/models` | POST `/v1/messages` | `x-api-key` 与 `anthropic-version` | SSE，等待 `message_stop` |
| Gemini 兼容 | GET `/v1beta/models` | POST `/v1beta/models/{model}:generateContent` | `x-goog-api-key` | `:streamGenerateContent?alt=sse` |

OpenAI 兼容示例使用 `https://example.com/v1`。前端只补 `/chat/completions`，需要 `/v1` 时请在地址中写上。若自建服务使用 `/tenant/v1` 等前缀，请把前缀也填入。也可以粘贴完整聊天或模型列表地址。切换协议保留已填地址，清空缓存的模型列表和测试结果。旧的 Ollama、KoboldCPP 配置保留原有绑定。

1. 新建独立渠道，避免沿用旧服务的密钥。只填 Key 值，免鉴权服务留空。渠道卡片展示请求路径和鉴权方式，预览省略查询参数。请勿把凭据放进 URL。浏览器本机配置会保留渠道 Key，建议只签发可撤销、有限额的访问令牌，供应商主密钥留在后端。
2. 查询模型或手填模型标识。列表接口可选，查询返回 404 时仍可手填。字段在完成输入后自动保存，展开「高级设置与请求路径」可以查看实际路径。
3. 打开「路由测试」，点击「开始测试」。再勾选「测试流式回复」测试一次。每次只发一道算术题，可能计费。收到整段 JSON 时界面会提示流式未生效。首段正文用时从发起请求开始计算，包含网络、代理和生成耗时。
4. 点击「设为默认」。若仍请求旧服务，请核对当前预设绑定的接口、模型及地图或驻地的单独渠道。路由测试使用所选渠道的模型，正式聊天可能受这些覆盖项影响。

## 最小 OpenAI 兼容契约

`GET /v1/models` 可返回以下 JSON。

```json
{"data":[{"id":"story-demo"}]}
```

`POST /v1/chat/completions` 的请求示例如下。预设还可能发送额外采样参数，后端应按目标模型能力处理。

```json
{"model":"story-demo","messages":[{"role":"user","content":"去乌坦城。"}],"stream":false,"max_tokens":1024}
```

非流式返回 `Content-Type: application/json`，正文保留游戏约定的标签。

```json
{"model":"story-demo","choices":[{"message":{"role":"assistant","content":"<maintext>城门在望。</maintext>"},"finish_reason":"stop"}]}
```

当 `stream` 为 `true` 时，返回 `Content-Type: text/event-stream`，每条事件后保留空行并及时刷新缓冲区。

```text
data: {"model":"story-demo","choices":[{"delta":{"content":"城门在望。"}}]}

data: {"choices":[{"delta":{},"finish_reason":"stop"}]}

data: [DONE]

```

跨域部署时，后端需要处理 `OPTIONS` 预检，允许实际游戏来源（本机示例为 `http://127.0.0.1:8090`）、`GET, POST, OPTIONS`、`Content-Type, Authorization`。Gemini 另需允许 `x-goog-api-key`。成功和失败响应都要带相应 CORS 头。HTTPS 网页请配合 HTTPS 后端。代理应关闭 SSE 缓冲。`401/403` 先查令牌和模型权限，`404/405` 核对预览路径，`429` 检查限额，`5xx` 查后端日志。

## 主聊天的只读工具

在「概要 → 记忆表 → 剧情助手」手动启用后，仅 OpenAI 兼容 Chat Completions 请求会声明 `get_player_state`、`list_inventory`、`get_quest_status`、`lookup_known_place`。它们以空对象为参数，从本轮快照读取人物、行囊（前 32 项）、已接剧情任务（前 12 项）或当前地点。预设的 `function_calling` 仅保留导入值，不代替玩家授权。

工具模式最多 3 轮查询、共 6 次调用、每种工具每轮剧情限查一次，整体超时 120 秒。支持 JSON 与 SSE 参数片段；为避免泄漏中间叙述，工具模式会收齐最终正文再显示。缺失结束信号、参数错误、重复工具、超预算或停止都不提交回合。未开启工具时仍拒绝未完成的函数调用。没有 MCP 或外部写入权限。

### 可选方案：由自建后端完成其他工具调用

适用于查询后端知识库、地图资料等只读数据。前端沿用上述接口，后端通过专用模型名或渠道策略决定是否启用工具。先给上游模型注册一个只读函数，示例如下。

```json
{
  "tools": [{"type":"function","function":{
    "name":"lookup_place",
    "description":"按地名查询公开地点资料",
    "parameters":{"type":"object","properties":{"name":{"type":"string","minLength":1,"maxLength":60}},"required":["name"],"additionalProperties":false}
  }}],
  "tool_choice":"auto"
}
```

1. 后端认证请求，按用户权限选取工具白名单。初版向上游发送非流式请求以简化参数解析。如果收到 `tool_calls`，原样追加该条 assistant 消息到本次临时上下文。
2. 按 `id` 逐个解析 `function.arguments` 的 JSON 字符串，验证函数名、参数结构和数据访问权限。每个调用对应一条 `role: tool` 消息，`tool_call_id` 必须和原 `id` 一致。以下是这一对消息的示例。

```json
[
  {"role":"assistant","content":null,"tool_calls":[{"id":"call_1","type":"function","function":{"name":"lookup_place","arguments":"{\"name\":\"乌坦城\"}"}}]},
  {"role":"tool","tool_call_id":"call_1","content":"{\"name\":\"乌坦城\",\"region\":\"加玛帝国\"}"}
]
```

3. 将临时上下文再次提交上游，直到模型返回最终正文。建议每次玩家请求最多 3 轮、累计 8 次工具调用，单次工具超时 5 秒。限制返回大小，拒绝未知工具、无效参数和重复调用 ID。玩家停止时取消仍在运行的请求，失败时返回明确错误，不下发成功结束标记。
4. 对浏览器只返回最终正文。初版可对流式请求也返回完整 JSON。要实时流式输出，可将工具阶段与最终写作阶段分开，最后一轮关闭工具，仅将该轮文本转成 SSE。若上游工具阶段也用 SSE，按 `index` 累积 `delta.tool_calls` 的参数片段，收到完整终止事件后再校验和执行。

### 如果工具需要访问浏览器里的存档

后端无法直接读取浏览器 IndexedDB。客户端仅通过 `assets/js/story-tools.js` 的固定查询返回必要字段，不发送整份存档。任何扣费、奖励或物品变更都需要独立校验、幂等标识和重演策略，不能靠新增一个写工具实现。

### 验收范围

使用 `node --test tests/api-connections.test.cjs tests/story-tools.test.cjs` 验证模拟协议、分片、预算及拒绝路径。使用 `node tests/turn-state.browser.cjs` 验证主页面的模拟调用、最终回复提交、摘要与回溯。真实服务商支持程度仍需按渠道核对。
