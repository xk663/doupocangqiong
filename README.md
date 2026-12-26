# 斗破苍穹 · 修炼模拟

基于《斗破苍穹》世界观的独立 LLM 聊天与角色扮演前端，使用原生 HTML、CSS 和 JavaScript，无需构建即可部署。

应用按聊天核心、斗破内容和可选玩法整理。无旧进度的新环境默认关闭地图、驻地、名录及委托修炼，可在「偏好设置 → 扩展玩法」开启；旧存档沿用旧行为，关闭保留已有进度。图片和视频保持原文件与画质，当前仍有共享核心，并非已经完成通用平台改造。边界见[模块架构说明](docs/architecture/feature-modules.md)。

[![在线体验](https://img.shields.io/badge/在线体验-GitHub%20Pages-brightgreen)](https://xk663.github.io/doupocangqiong/)
![Version](https://img.shields.io/badge/version-v1.0-gold)

## 当前功能

| 模块 | 已实现内容 |
| --- | --- |
| 主界面 | 古族场景背景、两组透明书法字标、可暂停动态；继续人生提示读取浏览器中的当前进度 |
| 角色创建 | 六步流程：落笔、血脉、出身、根基、天赋、启程；出发地点和行囊进入开局，不再设置数列答题门槛 |
| LLM 聊天 | OpenAI 兼容、Gemini 原生、Ollama、Kobold；流式与非流式、停止、重演、回合状态事务和历史回溯 |
| 预设工作台 | 采样与开关、提示词编排、请求与兼容报告；酒馆 Chat Completion JSON 导入导出、复制、草稿保存、角色与插入深度 |
| 世界书 | 默认校订目录 202 条、10 类；别名、关键词、常驻、次关键词与有界递归扫描；命中、预算和实际插入可预览 |
| 交互大地图 | 大陆与乌坦城、青山镇、石漠城插画；平移缩放、道路寻路、动态角色、徒步／骑乘／化翼、镜头跟随与中途停步 |
| 地图互动 | 地点发现、距离约束、日夜人物、互动草稿和行旅记录；调查与交涉的确定结算先覆盖乌坦城三项轮换委托 |
| 驻地 | 乌坦城、青山镇、石漠城实景图、设施交互与居所登记；休整、静修、备药、研习等先写入聊天草稿，按正文核对结果 |
| 排行榜 · 异火榜 | 23 种异火独立意象图、搜索筛选、线索可信度、持有记录、调查与融合草稿；阅览资料不会授予火种 |
| 排行榜 · 美人榜 | 10 位人物立绘及全屏查看；随正文时间更新档案，可新增原创人物、排序、隐藏、纠错和锁定字段；支持独立人物 API |
| 玩家概要 | 处境、近期变化、任务与自定目标、真实资源、人物牵连和历程；有证据的正文更新及带原因的手动纠错 |
| 任务 | 乌坦行旅三项轮换案例：登记、调查、交涉、领取；选择前列明代价和结果，声望解锁凭证。正文情景任务另按天地玄黄分级 |
| 修炼 | 概要中切换自由叙事／规则修炼；委托获得历练，消耗金币、历练与时间修炼后突破，规则范围为斗之气至斗者一星 |
| 本地战斗 | 正文遭遇、速度行动、本地结算、战报续写、正文技能核对；偏好设置中启用 |
| 记忆 | 本地正文摘录、来源楼层、确认事实、未完事项与技能待核对记录 |
| 存档 | 搜索排序、置顶备注、上一版恢复、回收站、完整导入导出；所有恢复入口先留恢复点，下载期间进度变化会阻止旧备份覆盖 |

## 本地运行

安装 Node.js 24，在仓库目录执行：

```powershell
node tools/serve.cjs
```

浏览器打开 [http://127.0.0.1:8090/](http://127.0.0.1:8090/)。也可通过其他 HTTP 静态服务器运行。直接双击 `index.html` 时，地图自动使用图片与 CSS 的轻量渲染，支持地图画景、人物切换与行走；无需关闭浏览器安全限制。涉及服务端的 Discord 授权及本机反代仍需使用对应服务入口。浏览器存档按协议、域名和端口隔离，切换 file://、localhost／127.0.0.1 或端口前建议先导出备份。

1. 首页 → 偏好设置 → 核心：添加并启用自己的 API，填写地址与 Key，点击“查询模型”后从下拉框选择；服务不提供列表时可手填模型标识。查询只获取渠道返回的列表，实际生成权限以聊天请求为准。
   在「偏好设置 → 玩法 → 地图与驻地聊天 API」可为地图人物和驻地分别选择已启用的渠道并保存。默认沿用主聊天预设，指定渠道时使用该渠道的模型。地图中的「自由交谈」和驻地中的「拟定行动／邀请」会把可编辑草稿带入主聊天，发送时调用所选接口。

   场景联动能跟进人物约定、驻地事务和设施临时状况。例如人物答应来访后，约定会保留至后续正文明确完成或取消。驻地展示本地事项，地图人物卡展示与该人物相关的事项。关闭联动会暂停这些记录的读写，已有存档可以继续使用。
2. 设置 → 预设：编辑默认预设或导入酒馆对话补全 JSON，选择接口与模型，检查兼容报告后保存、启用。
3. 设置 → 世界书：启用所需世界书；可先用“预览当前请求”检查命中、插入位置与参数。
4. 开启新人生，或继续浏览器内已保存的进度。

不配置模型也可体验本地成长循环：在「扩展玩法」开启「委托与规则修炼」→ 从乌坦城启程 →「任务」办理乌坦行旅委托 → 领取金币与历练 →「概要」选择规则修炼，积累进展后突破。正文负责故事与人物反应，委托奖励、历练与规则模式的境界由本地规则结算；没有修炼模式记录的旧存档默认自由叙事。具体选择与当前范围见 [乌坦行旅与规则修炼](docs/gameplay/wutan-progression.md)。

### Discord 社区授权入口

如需要求用户加入类脑社区后才能访问整个站点，使用独立服务端入口 `node --env-file=.env.discord tools/serve-discord.cjs`。默认仅检查服务器 `1134557553011998840` 的成员资格，不检查身份组；需创建自己的 Discord 应用并在服务端配置 ID、Secret 与回调地址。原有 `serve.cjs` 仍为无门禁的本地开发预览。GitHub Pages 纯静态发布不会自动受此入口保护；详细配置及发布边界见 [Discord 社区授权](docs/hosting/discord-community-auth.md)。

当前本机已配置自有应用并通过真实 Discord 授权及类脑成员核验，8090 使用授权入口。运行此服务的 Node 进程需要能访问 Discord 官方 API；受限沙箱可能阻止联网。

正式服务器部署使用 Node 授权入口。生产环境可通过 `STATIC_ROOT` 指向已验收的本地发布目录，并配置共享 Redis 支持多进程或多服务器。更换域名或端口前，请先导出旧站存档，再到新站的「存档」中导入。

### Gemini / AI Studio 本机反代

接口类型选择 **Gemini 原生 / AI Studio 反代**，地址填写自己的本机服务（例如 http://localhost:8080），密钥仅在本机设置中输入。需要解决浏览器跨域时，使用本项目服务器并勾选“本机反代同源通道”。该通道固定转发至 localhost:8080 的 Gemini 原生路径，不是任意目标代理。GitHub Pages 等纯静态托管没有此通道。详见 [Gemini 原生接入](docs/chat/gemini-native.md)。

如需接入自己的服务，可查看[自建后端接入与函数调用方案](docs/chat/custom-backend.md)。渠道卡片显示聊天和模型列表路径，路由测试可单独验证流式回复。当前前端只接收最终正文，函数调用可由自建后端完成。

回复下的“路由检测”显示请求模型、接口报告模型及同一响应内的标识冲突。API 设置中的“路由测试”可单独发送一道算术题，查看渠道是否可用及耗时。打开面板不会发起模型调用。详见 [模型路由检测](docs/chat/model-route-check.md)。

推演失败时，聊天中会保留失败阶段、原因和可展开的已接收响应；这些未完成内容单独保存在当前标签页，不计入剧情或角色状态，也不会自动重试。详见 [流式失败记录](docs/chat/tavern-stream-failures.md)。

## 预设兼容范围

正文显示兼容 `<game>`、`<content>`、`<maintext>` 与 Markdown `## maintext`；混合格式中的长正文不会再被后面的短概述覆盖。现有保存回复刷新后即可按完整正文显示，无需重新调用模型。语义 HTML 以安全文本段落呈现。详见 [预设正文格式与显示兼容](docs/chat/preset-output-compatibility.md)。

- 对齐酒馆 Chat Completion 的主要采样字段、prompts、prompt_order、System／User／Assistant 角色、相对位置、绝对深度、注入顺序和 normal／regenerate／continue 触发类型。
- 温度、Top P、Top K、Min P、惩罚、上下文与输出容量、Seed、停止词、推理强度及高级采样均有设置入口；每种接口按其能力映射。扩展采样需要服务端明确支持，不能认为所有兼容接口都接受所有字段。
- 预览由实际请求的同一组装函数生成，可查看发送参数与消息；Token 用量是估算，预览不生成本轮随机骰池。
- 未接入的联网、工具调用、媒体输入和图片输出开关会说明原因并保留导入值；未知扩展字段保留供再次导出，不执行第三方脚本。不能把支持 JSON 预设等同于完整运行酒馆及其所有插件。
- 游戏续写仍为独立、可回溯的叙事回合；多候选回复、真正的 Assistant 预填充和原回复拼接功能尚未接入。

操作、参数映射和边界见 [预设工作台说明](docs/chat/preset-workbench.md)。

## 存储与隐私

存档保存在当前浏览器的 IndexedDB 与 localStorage，真实玩家进度不会写入仓库。自动进度与手动存档独立管理；删除手动存档不会自动清空当前人生。完整备份包含聊天、角色、世界状态、预设、世界书和模块记录，并剔除 API 密钥、认证字段及 Webhook。

LLM 请求会把组装后的聊天和启用资料发送至你选择的模型服务。Discord 备份仅在主动点击时上传至自己的 Webhook。密钥只保留在本机配置，不要提交到源码。截图、生图素材和隔离测试中的合成数据属于项目资源，不是玩家存档。

## 项目结构

```text
doupocangqiong/
├── index.html                 # 主入口与脚本加载顺序
├── map.html                   # 地图独立演示入口
├── assets/
│   ├── css/                   # 标题、地图、驻地、排行榜、概要、预设等样式
│   ├── images/                # 按用途分目录存放美术
│   │   ├── avatars/           # 地图人物动作图集
│   │   ├── world/             # 大陆与城镇底图
│   │   ├── title/             # 标题背景与书法字标
│   │   ├── residence/         # 驻地画景
│   │   ├── creation/          # 创角画景
│   │   ├── covers/            # 封面与装饰
│   │   └── …                 # 地点、地区、异火、人物立绘与可选背景
│   ├── fonts/                 # 自托管 Noto 子集字体（tools/font-subset.py 生成）
│   ├── data/                  # 地图与图集配置
│   └── js/
│       ├── game-core.js       # 页面调度、创角与回合入口
│       ├── turn-engine.js     # 请求归属、阻断、重演与回合提交
│       ├── turn-modules.js    # 玩法注册、提示词、控制块清理与结算顺序
│       ├── turn-effects.js    # 在工作副本上结算模型回复
│       ├── turn-runtime.js    # 游戏依赖、模型调用和流式显示
│       ├── game-state.js      # 运行状态、角色与回溯快照
│       ├── game-storage.js    # 自动进度、数据库和启动恢复
│       ├── game-transactions.js # 进度提交、取消与失败回滚
│       ├── game-tabs.js       # 多标签页写入权与接管
│       ├── tavern-core.js     # 提示词、上下文预算、请求与流式解析
│       ├── doupo-content.js   # 斗破静态目录与默认设定
│       ├── practice-core.js   # 静修记录规则，随驻地上下文加载
│       ├── feature-modules.js # 回合规则与页面资源的分开加载和去重
│       ├── feature-runtime.js # 玩法开关、持久化与入口衔接
│       ├── preset-core.js     # 预设导入导出、字段校验与采样映射
│       ├── preset-ui.js       # 预设草稿工作台
│       ├── tavern-wiring.js   # 世界书、预设和会话选择
│       ├── world-*.js         # 地图规则、渲染、动态移动与主游戏衔接
│       ├── residence-*.js     # 驻地与实景设施交互
│       ├── beauty-*.js        # 人物档案、互动、独立 API 与立绘
│       ├── flame-*.js         # 异火事实档案、界面与意象图
│       ├── summary-*.js       # 玩家概要与纠错
│       ├── wutan-journey-*.js # 乌坦委托规则与交涉
│       ├── cultivation-*.js  # 修炼模式与成长规则
│       ├── progression-runtime.js # 成长、自动保存与回溯衔接
│       └── save-manager.js    # 存档管理
├── tools/                     # 本地服务、资源制作、地图编辑与发布工具
├── tests/                     # Node 回归测试与隔离浏览器页面
└── docs/                      # 文档导航见 docs/README.md
    ├── architecture/          # 聊天、内容与可选玩法边界
    ├── chat/                  # 聊天、预设、世界书与模型接口
    ├── world/                 # 地图、移动与地点互动
    ├── gameplay/              # 创角、驻地、战斗与存档
    ├── art/                   # 美术来源与素材清单
    ├── hosting/               # 托管与授权配置
    ├── verification/          # 验证记录与结构说明
    └── superpowers/           # 历史设计与实施方案
```

地图优先使用本地 PixiJS 渲染，兼顾轻量模式。原生前端、IndexedDB（Dexie）与 localStorage 构成当前技术栈。game.html、sillytavern.html 等为历史入口，当前功能以 index.html 为准。

## 部署与验证

GitHub Pages：仓库 Settings → Pages，选择 **master 分支、根目录**。也可将静态资源完整部署至其他 HTTP 托管。模型服务需要允许相应浏览器来源；本机同源通道仅随 tools/serve.cjs 提供。

```powershell
node --test tests/*.test.cjs
```

测试使用模拟模型响应和合成存档，不需要真实密钥。tests/fixtures 中的页面用于隔离界面验证，不应当作玩家存档导入。测试结果说明前端行为，不能代替具体模型服务的协议和参数兼容性验证。

## 功能文档

| 内容 | 说明 |
| --- | --- |
| 架构边界 | [聊天核心、内容与可选玩法](docs/architecture/feature-modules.md) |
| 架构重构 | [第一阶段 · 状态与提交规则](docs/architecture/game-services.md) · [第二阶段 · 独立回合引擎](docs/architecture/turn-engine-plan.md) · [第三阶段 · 回合玩法模块](docs/architecture/turn-modules.md) · [第四阶段 · 上下文与页面资源](docs/architecture/feature-loading.md) · [第五阶段 · ES Modules 与类型检查](docs/architecture/es-modules.md) · [第六阶段 · 世界观内容包](docs/architecture/content-packs.md) |
| 预设与请求 | [预设工作台](docs/chat/preset-workbench.md) · [世界书与请求组装](docs/chat/tavern-request-wiring.md) |
| 模型接口 | [Gemini 原生](docs/chat/gemini-native.md) · [聊天内核](docs/chat/chat-core-optimization.md) |
| 世界与角色 | [创角](docs/gameplay/character-creation-redesign.md) · [地图架构](docs/world/world-map.md) · [动态移动](docs/world/world-movement.md) |
| 驻地 | [驻地规则](docs/gameplay/residence.md) · [实景素材](docs/art/residence-art.md) |
| 排行榜 | [异火榜](docs/gameplay/flame-atlas.md) · [人物动态](docs/gameplay/beauty-chronicle.md) · [人物立绘](docs/art/beauty-art.md) |
| 玩家与保存 | [概要](docs/gameplay/summary-dashboard.md) · [乌坦行旅与修炼](docs/gameplay/wutan-progression.md) · [存档管理](docs/gameplay/save-library.md) |
| 主界面 | [动态与字标素材](docs/art/title-motion-art.md) |

## 状态与发布准备

同一人生内的聊天共用当前角色与世界进度，聊天切换不加载旧角色副本。回溯和重演包含记忆、待核对技能和开放世界事实。详情及旧存档边界见 [结构完整性修订](docs/verification/structure-integrity.md)。

运行 `node tools/release.cjs` 检查发布引用和未跟踪文件；`node tools/release.cjs --build` 生成独立本地发布目录。发布包排除测试、旧入口和暂留本地的素材，不自动上线。Git 部署前使用 `--require-tracked` 检查是否遗漏运行文件。

源码目录可直接运行。静修和重演校验的开发源位于 `src/`，修改后运行 `npm run build:modules`，发布前运行 `npm run check:modules`。其余经典脚本仍可直接编辑。发布包由 `tools/bundle.cjs` 按入口页原有顺序把首屏脚本和样式各合并为一个文件（`assets/js/app.js`、`assets/css/app.css`，带内容指纹 `?v=`），首屏请求从约 80 个降到 8 个；懒加载模块不变。要在合并后的发布包上跑浏览器回归，给 `tests/game-tabs.browser.cjs` 加 `--root dist/release-…`。

## 历史改动记录

以下记录说明此前改动，当前功能与限制以本文前述内容及对应模块文档为准。

## 聊天内核优化（2026-10-24）

本轮参考 [tavernlike-codex](https://github.com/xk663/tavernlike-codex) 的分层与验证流程，在现有原生前端上实现修订，没有引入 React 或构建依赖。

- 统一角色、世界书、预设排序与消息角色的组装；支持上下文容量设置，超限时裁剪旧对话并为回复预留空间。Token 用量为估算。
- 统一 OpenAI 兼容、Ollama 与 Kobold 请求；停止生成不再触发额外请求，过期回复不能覆盖已重置或切换的会话。
- 重演复用当前输入与生成前状态，不重复添加玩家消息或结算变量；旧回合没有快照时明确提示。
- 世界书递归匹配遵守禁用、次关键词、递归限制及预算；启动不再覆盖用户编辑的默认世界书。
- v2 存档包含聊天、变量、角色卡、预设、世界书、时空、经济、驻地与任务进度；导出和云备份剔除密钥及 Webhook。旧版存档仍可恢复其原有数据，但无法补回原本未保存的聊天。
- 设置 → 核心中填写自己的 Discord Webhook，点击时才上传聊天进度；不需要 Discord OAuth。历史版本公开的共享 Webhook 应由其持有人在 Discord 撤销，删除源码不会撤销凭据。
- 支持 JSON 角色卡和 PNG `chara`/`ccv3` tEXt 元数据；管理界面对角色、存档及相关预设字段做转义。

详情、兼容范围与验证记录见 [本轮优化说明](docs/chat/chat-core-optimization.md)。`game.html` 和 `sillytavern.html` 为历史入口，本轮功能改动集中于 `index.html`；旧 `game.html` 仅移除了公开 Webhook。

### 界面与异火设定更新

- 首页、角色档案、聊天阅读区与推演工具栏采用新的山水、纸色与青玉视觉样式，兼顾窄屏布局。
- 按作者补充文档接入第18名风怒龙炎、第20名幽冥毒火、第21名阴阳双炎，同步异火榜和默认世界书，并修正第16–23名的错位。
- 旧默认世界书只迁移与旧版内容完全匹配的条目，保留启用状态；已编辑或导入的世界书不覆盖。详情见[异火修改说明](docs/gameplay/user-flame-supplement.md)。

### 回归验证方法

安装 Node.js 24 后，在项目目录执行：

```bash
node --test tests/creation.test.cjs tests/tavern-core.test.cjs
```

### 创角与开局更新

六步创角改为「落笔、血脉、出身、根基、天赋、启程」，采用山水插画、绢纸与青玉配色，支持实时档案预览和手机布局。移除数列答题、随机属性转盘及其奖励门槛，最后一步直接选择出发地点与行囊。

根据小说分析校正族群、炼药条件、斗气与灵魂体系及16条世界书内容。原著框架与自由演绎分开；独立角色不默认绑定药老、薰儿或萧家后院。地点、物品、属性与身份会传入实际聊天开局，创角草稿可刷新恢复。

制作方法、美术提示词、兼容范围与验证说明见[创角修订说明](docs/gameplay/character-creation-redesign.md)。

### 山河行旅 · 交互大地图

主游戏侧栏「大世界」已接入新的探索地图。也可打开 `map.html` 使用独立演示存档。固定斜俯视插画支持平移、缩放、地点目录与路线预览，大陆总览和乌坦城、青山镇、石漠城四张底图按需加载。

地图角色可在萧炎、薰儿、小医仙之间三选一并保存，不改变玩家身份。徒步、随商队骑乘、化翼飞行各有完整四向三帧动作图集；骑乘包含完整坐姿、腿部、靴子与马镫，飞行包含完整人物与翅膀，统一播放整帧以避免分层错位。区域道路支持点击改道、WASD、镜头跟随和途中停步；斗王解锁直线飞行，费用与位置由规则结算。详见 docs/world/world-movement.md。

地图规则独立处理旅行、时间、精力、补给、日夜人物位置、交易、委托、探索线索和行旅记录，并与主游戏角色、聊天、存档及回溯衔接。LLM只接收已知地图事实，行动建议须玩家确认。当前包含79个地点节点、79条连接、6名原创地方人物；深度街区互动先覆盖三个出发地，其余区域为可扩展的地点与入口网络。

运行全部回归检查：`node --test tests/*.test.cjs`。地图架构、美术来源、Tiled编辑流程及现有限制见[大地图制作说明](docs/world/world-map.md)。

### 世界书校订 V3

默认世界书由261条整理为202条，覆盖人物、地点、势力、修行、功法、资源、异火等10类。后期秘闻默认关闭，支持别名搜索和分类筛选；升级自动备份旧书，并保护自定义正文。迁移规则、资料边界及验证结果见[世界书校订说明](docs/chat/lore-catalog-v3.md)。

### 世界观内容包

第六阶段将世界观资料注册为可替换内容包。当前内置 `doupo` 包，携带斗破目录、题材说明、叙事规则摘要和世界书来源标识；其他题材可以通过 `ContentPackCore.register()` 提供自己的条目并生成标准世界书。地图、创角数值和专用结算仍由题材规则服务负责，内容包不会把它们伪装成通用规则。接口、扩展流程和兼容边界见[世界观内容包](docs/architecture/content-packs.md)。
