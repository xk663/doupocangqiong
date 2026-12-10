# 斗破苍穹独立前端项目 - 架构分析报告

**分析日期**: 2024-10-29  
**分析深度**: 全面架构评估  
**项目状态**: 活跃维护中

---

## 📊 项目概览

| 指标 | 数值 |
|-----|-----|
| **项目类型** | LLM 聊天 + 角色扮演 Web 应用 |
| **技术栈** | 原生 HTML/CSS/JS + Dexie.js |
| **构建工具** | 无（零构建） |
| **代码行数** | ~6,000+ 行 JS + ~750 行 CSS |
| **文件数量** | 51 个 JS 文件 + 67 个图片资源 |
| **入口文件大小** | 355KB (index.html) |
| **浏览器存储** | IndexedDB + localStorage |
| **支持的 LLM** | OpenAI / Gemini / Ollama / Kobold |

---

## 🏗️ 架构设计

### 总体架构图

```
┌─────────────────────────────────────────────────────────┐
│                     用户界面层 (UI)                      │
├─────────────────────────────────────────────────────────┤
│  聊天 UI  │ 地图 UI  │ 角色 UI  │ 存档 UI  │ 排行榜 UI  │
├─────────────────────────────────────────────────────────┤
│                   业务逻辑层 (Core)                       │
├─────────────────────────────────────────────────────────┤
│ 聊天逻辑 │ 游戏规则 │ 存档逻辑 │ 角色管理 │ 世界规则  │
├─────────────────────────────────────────────────────────┤
│                   集成层 (Bridge/Wiring)                 │
├─────────────────────────────────────────────────────────┤
│ 模块间通信 │ 事件总线 │ 数据流协调                        │
├─────────────────────────────────────────────────────────┤
│                   数据存储层 (Data)                       │
├─────────────────────────────────────────────────────────┤
│    IndexedDB (Dexie.js)     │     localStorage            │
└─────────────────────────────────────────────────────────┘
```

### 模块化结构 (4 层设计)

#### Layer 1: Core (核心业务逻辑)
负责纯业务逻辑，独立于 UI 和存储：

```javascript
// 模块列表：
- preset-core.js (420 行)         // 预设管理核心逻辑
- tavern-core.js (420 行)         // LLM 聊天核心逻辑
- creation-rules.js               // 角色创建规则
- battle-rules.js / battle-engine.js  // 战斗规则和引擎
- lore-canon.js                   // 世界书规范
- world-core.js (179 行)          // 游戏世界核心逻辑
- residence-core.js               // 驻地系统核心
- flame-core.js                   // 异火系统核心
- summary-core.js                 // 玩家概要核心
- memory-core.js                  // 记忆系统核心
```

**特点**:
- 使用 UMD 模式 (Universal Module Definition)
- 支持 Node.js require() 和浏览器全局变量
- 易于单元测试

#### Layer 2: UI (用户界面)
处理 DOM 操作、交互和可视化：

```javascript
- preset-ui.js                    // 预设工作台
- creation-ui.js (154 行)         // 创角界面
- world-ui.js (113 行)            // 世界地图 UI
- world-renderer.js (115 行)      // 世界渲染引擎
- map-engine.js (778 行)          // 地图引擎（含 PixiJS）
- battle-core.js                  // 战斗 UI
- residence-ui.js                 // 驻地 UI
- beauty-chronicle.js             // 人物档案 UI
- summary-ui.js                   // 概要 UI
- memory-ui.js                    // 记忆 UI
- flame-ui.js                     // 异火 UI
- lore-catalog-ui.js              // 世界书 UI
- journal-panels.js               // 日志面板
```

**特点**:
- 分离关切原则（Separation of Concerns）
- 事件驱动更新
- 支持响应式设计

#### Layer 3: Bridge/Wiring (模块间集成)
协调不同模块之间的通信和数据流：

```javascript
- tavern-wiring.js (28 行)        // 聊天与游戏集成
- battle-bridge.js (44 行)        // 战斗与游戏集成
- world-bridge.js (61 行)         // 世界系统集成
- replay-guard.js                 // 重演保护机制
- open-world-runtime.js           // 开放世界运行时
```

**职责**:
- 模块间通信
- 事件总线管理
- 状态同步
- 生命周期管理

#### Layer 4: Data (数据存储)
处理持久化存储和数据管理：

```javascript
- save-manager.js (92 行)         // 存档管理
- lore-catalog-data.js (204 行)   // 世界书数据
- map-data.js (670 行)            // 地图配置数据
- world-data.js                   // 世界数据
- api-settings.js                 // API 配置
- user-flames.js (76 行)          // 用户异火数据
- background-settings.js (173 行) // 背景设置
```

**特点**:
- IndexedDB 通过 Dexie.js 封装
- localStorage 用于小型配置
- 浏览器隔离（按协议/域名/端口）

---

## 🎮 核心功能模块详解

### 1. 聊天系统 (Tavern)

**主要文件**:
- `tavern-core.js` - 核心逻辑 (420 行)
- `preset-core.js` - 预设管理
- `preset-ui.js` - 预设工作台
- `tavern-wiring.js` - 集成层
- `tavern-inspector.js` - 请求检查工具

**关键特性**:
```
✓ 多接口支持
  ├── OpenAI API 兼容
  ├── Gemini 原生接口
  ├── Ollama 本地部署
  └── Kobold 文本生成

✓ 预设管理
  ├── 采样参数（温度、Top P、Top K 等）
  ├── 系统提示词编排
  ├── 提示注入深度和顺序
  └── 酒馆 JSON 导入/导出

✓ 聊天流程
  ├── 流式和非流式响应
  ├── 停止/重演/回合管理
  ├── 历史回溯
  └── Token 用量预估

✓ 安全性
  ├── 密钥保存在当前浏览器配置中（JSON 明文持久化，未实现应用层加密）
  ├── 请求参数检查
  └── 敏感信息过滤
```

**Token 计算**:
```javascript
// 中文 3 字符约 1.5 tokens
// 英文 3 字符约 1 token
CJK: Math.ceil(count * 1.5) + (total - count) / 3 + 4
```

### 2. 角色创建系统 (Creation)

**主要文件**:
- `creation-rules.js` - 创建规则
- `creation-ui.js` - 创建界面 (154 行)

**创角流程** (6 步):
```
1️⃣ 落笔 - 输入名字和外表描述
2️⃣ 血脉 - 选择种族（人族、魔兽等）
3️⃣ 出身 - 选择背景身份
4️⃣ 根基 - 确定初始属性
5️⃣ 天赋 - 选择特殊天赋
6️⃣ 启程 - 选择出发地点和行囊
```

**特点**:
- 实时档案预览
- 手机布局支持
- 草稿自动保存
- 6 个流程完全可视化

### 3. 游戏世界系统 (Open World)

**主要文件**:
- `world-core.js` (179 行) - 世界逻辑
- `world-renderer.js` (115 行) - 渲染
- `world-navigation.js` - 导航
- `world-actor.js` (32 行) - 角色
- `map-engine.js` (778 行) - 地图引擎
- `map-data.js` (670 行) - 地图配置

**地图特点**:
```
🗺️ 地点系统
  ├── 大陆总览
  ├── 乌坦城
  ├── 青山镇
  └── 石漠城
  
📍 79 个地点节点 + 79 条连接

🚶 3 种移动方式
  ├── 徒步（基础）
  ├── 骑乘（提高速度）
  └── 化翼飞行（斗王解锁）

⏰ 日夜系统
  ├── 时间流逝
  ├── NPC 位置变化
  └── 事件触发

💰 经济系统
  ├── 货币（金币）
  ├── 补给消耗
  └── 交易系统
```

**渲染方案**:
- 主渲染：本地 PixiJS （性能优先）
- 备选：CSS 轻量模式
- 插画式固定斜俯视视角

### 4. 战斗系统 (Battle)

**主要文件**:
- `battle-rules.js` - 规则
- `battle-engine.js` - 引擎
- `battle-core.js` - 核心逻辑
- `battle-bridge.js` - 集成

**功能**:
```
⚔️ 战斗机制
  ├── 速度行动系统
  ├── 本地结算
  ├── 战报续写（LLM 生成）
  └── 技能验证

📊 统计
  ├── 伤害计算
  ├── 经验获得
  └── 战斗记录
```

### 5. 排行榜系统

**异火榜** (`flame-*.js`):
- 23 种异火独立意象图
- 搜索筛选功能
- 线索可信度评分
- 融合草稿

**美人榜** (`beauty-*.js`):
- 10 位人物立绘
- 全屏查看
- 档案动态更新
- 支持原创人物
- 独立 API 支持

### 6. 存档系统 (Save System)

**主要文件**:
- `save-manager.js` (92 行)
- `memory-core.js` 和 `memory-ui.js`

**功能**:
```
💾 存档管理
  ├── 搜索和排序
  ├── 置顶备注
  ├── 回收站
  └── 恢复点

📦 完整备份
  ├── 聊天记录
  ├── 角色信息
  ├── 游戏进度
  ├── 预设配置
  └── 世界书（自定义部分）

☁️ 云备份
  ├── Discord Webhook
  ├── 自动和手动备份
  └── 密钥过滤
```

### 7. 世界书系统 (Lore)

**主要文件**:
- `lore-canon.js` - 规范
- `lore-catalog.js` - 目录
- `lore-catalog-data.js` (204 行) - 数据
- `lore-catalog-ui.js` - UI

**特点**:
```
📚 Default 世界书
  ├── 202 条条目
  ├── 10 个分类
  ├── 关键词别名
  ├── 常驻条目
  └── 有界递归扫描

🎯 匹配机制
  ├── 命中率预览
  ├── 插入位置预览
  ├── 预算管理
  └── 实际注入显示
```

---

## 📈 代码规模分析

### 最大的 10 个文件

| 文件 | 行数 | 功能 |
|------|------|------|
| `engine/MapEngine.js` | 1,158 | 地图渲染引擎（含 PixiJS） |
| `map-engine.js` | 778 | 地图逻辑（兼容、配置） |
| `map-data.js` | 670 | 地图数据配置 |
| `tavern-core.js` | 420 | LLM 聊天核心 |
| `lore-catalog-data.js` | 204 | 世界书数据 |
| `world-core.js` | 179 | 游戏世界核心 |
| `background-settings.js` | 173 | 背景设置 UI |
| `title-motion.js` | 164 | 主界面动画 |
| `creation-ui.js` | 154 | 创角 UI |
| `map-controls.js` | 143 | 地图控制 |

**代码分布**:
```
地图系统:      2,606 行 (43%)
聊天系统:        700+ 行 (12%)
世界系统:        400+ 行 (7%)
UI 组件:       1,000+ 行 (16%)
数据配置:        500+ 行 (8%)
其他系统:        300+ 行 (5%)
```

---

## 🛠️ 技术栈详解

### 前端框架
- **无框架** - 纯 Vanilla JavaScript
- **好处**: 性能优秀、无依赖、直接控制
- **难点**: 缺乏自动 reactive 更新

### 数据存储

#### IndexedDB (通过 Dexie.js)
```javascript
// 优点：
✓ 大容量存储 (GB 级别)
✓ 结构化数据查询
✓ 异步 API
✓ 浏览器隔离

// 使用场景：
- 聊天历史记录
- 玩家档案
- 存档数据
- 游戏状态
```

#### localStorage
```javascript
// 优点：
✓ 同步 API
✓ 适合小数据
✓ 跨标签同步

// 使用场景：
- API 配置
- UI 偏好设置
- 临时状态
- 用户选择
```

### 外部库

| 库 | 版本 | 用途 |
|----|------|------|
| Dexie.js | 3.2.4 | IndexedDB ORM |
| PixiJS | ✓ | WebGL 2D 渲染 |
| Google Fonts | ✓ | 中文字体 |

### 样式系统

**CSS 变量（Custom Properties）**:
```css
主色系统：
  --bg-deep: #050508       // 深黑背景
  --bg-panel: #0a0a12
  --bg-card: #0d0d18
  --text-primary: #d4a84b  // 金色文本

强调色：
  --accent-fire: #ff6b35   // 火系
  --accent-purple: #c084fc // 紫系
  --accent-green: #88cc88  // 木系
  --accent-blue: #4488ff   // 水系
  --accent-ice: #88cccc    // 冰系
  --accent-thunder: #cccc44 // 雷系
```

**字体栈**:
```css
衬线字体: 'Noto Serif SC'    // 标题
无衬线字体: 'Noto Sans SC'    // 正文
手写字体: 'ZCOOL KuaiLe'      // 特殊标题
```

---

## 🔒 安全性设计

### 密钥管理

当前 `saveToLocalStorage()` 将包含 API 配置的运行数据序列化为 JSON，写入 `localStorage`。这属于浏览器本地持久化，未实现应用层密钥加密；IndexedDB 也不能视为应用层加密机制。导出时过滤敏感字段与本地加密是两项不同的能力。

```javascript
// 敏感字段自动过滤
const secrets = /^(api_?key|key|authorization|access_?token|...)$/i;

// 导出时自动剔除
- API 密钥
- 认证令牌
- Discord Webhook
```

### XSS 防护
```javascript
// HTML 转义
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, map);
}

// 用于 HTML 属性中的处理程序参数
function handlerArg(value) {
  return escapeHtml(JSON.stringify(String(value)));
}
```

### 数据校验
- 预设参数验证
- 请求参数范围检查
- 接口地址协议检查 (HTTP/HTTPS only)

---

## 📱 响应式设计

### 设备支持
```
Desktop:   完整功能，宽屏优化
Tablet:    自适应布局，触摸优化
Mobile:    触摸优先，竖屏支持
```

### 关键组件
- 侧边栏宽度: 72px
- 字体缩放响应
- 触摸键盘支持 (`responsive-keyboard.js`)

---

## ⚡ 性能特点

### 优势
```
✓ 零构建 - 无打包延迟
✓ 单文件部署 - GitHub Pages 友好
✓ PixiJS - WebGL 加速渲染
✓ IndexedDB - 离线支持
✓ 流式 LLM - 实时反馈
```

### 潜在瓶颈
```
⚠️ 51 个 JS 文件串行加载
⚠️ 全局作用域污染（无模块系统）
⚠️ 单入口 355KB 文件
⚠️ 缺乏代码拆分
⚠️ 大量 DOM 操作无虚拟化
```

---

## 🔄 数据流设计

### 聊天流程
```
用户输入
  ↓
[tavern-wiring.js] 构建请求
  ↓
[tavern-core.js] 组装参数
  ↓
调用 LLM API (streaming)
  ↓
[tavern-core.js] 解析响应
  ↓
[tavern-wiring.js] 更新游戏状态
  ↓
[UI] 渲染结果
  ↓
[save-manager.js] 保存到 IndexedDB
```

### 游戏状态管理
```
User Action
  ↓
Module receives event
  ↓
Core updates logic
  ↓
Bridge broadcasts change
  ↓
UI components listen and update
  ↓
State saved to IndexedDB
```

---

## 🎯 设计模式识别

### 1. UMD (Universal Module Definition)
```javascript
(function(root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./dep.js'));
  } else {
    root.ModuleName = factory(root.Dependency);
  }
})(globalThis, function(Dependency) {
  // 核心逻辑
  return {/* API */};
});
```

### 2. 观察者模式 (事件监听)
```javascript
document.addEventListener('game:state-changed', handler);
document.dispatchEvent(new CustomEvent('game:state-changed'));
```

### 3. 工厂模式 (API 实例创建)
```javascript
// preset-core.js 通过参数工厂创建不同类型的 API 请求
```

### 4. 命令模式 (回合管理)
```javascript
// 每轮聊天作为一条命令记录，支持重演和回溯
```

### 5. 门面模式 (Bridge 层)
```javascript
// tavern-wiring.js 简化不同模块间的交互
```

---

## 📚 文档和测试

### 文档位置
```
docs/
├── preset-workbench.md          # 预设工作台操作
├── tavern-request-wiring.md     # 聊天请求组装
├── gemini-native.md             # Gemini 接入
├── chat-core-optimization.md    # 聊天优化细节
├── character-creation-redesign.md # 创角设计
├── world-map.md                 # 地图架构
├── world-movement.md            # 角色移动
├── flame-atlas.md               # 异火榜
├── beauty-chronicle.md          # 人物档案
└── ...
```

### 测试套件
```bash
# 运行测试（无需外部依赖）
node --test tests/*.test.cjs

# 包含测试：
- creation.test.cjs
- tavern-core.test.cjs
- structure integrity tests
```

---

## 🚀 部署架构

### 开发模式
```bash
node tools/serve.cjs
# → http://127.0.0.1:8090/
# 包含 Gemini 原生反代通道
```

### 生产部署

#### GitHub Pages
```
Settings → Pages
选择: master 分支, 根目录
自动发布到: https://xk663.github.io/doupocangqiong/
```

#### 其他 HTTP 托管
```
复制所有静态资源到服务器
需要配置 CORS（模型服务允许浏览器来源）
```

#### 本机 Gemini 反代
```
接口类型: Gemini 原生 / AI Studio 反代
地址: http://localhost:8080 (本机服务)
勾选: 本机反代同源通道
```

---

## 💡 优化建议

### 短期优化（快速收益）

1. **代码分割** (Code Splitting)
   - 将 51 个 JS 文件按需加载
   - 推荐: 路由懒加载 + 功能模块化
   - 预期: 首屏加载时间 ↓ 50%+

2. **资源压缩**
   - gzip/brotli 压缩
   - 图片 WebP 转换
   - CSS 最小化
   - 预期: 传输大小 ↓ 40%

3. **HTTP/2 Server Push**
   - 预推送关键 JS 文件
   - 预期: 首屏时间 ↓ 20%

### 中期优化（架构改进）

1. **模块系统升级**
   - 从全局变量 → ES modules
   - 或引入轻量打包工具（esbuild）
   - 好处: 依赖管理、代码隔离、摇树优化

2. **状态管理**
   - 引入中央事件总线
   - 或轻量状态库（Signal 模式）
   - 减少 DOM 操作

3. **缓存策略**
   - Service Worker 离线支持
   - 静态资源版本控制
   - 预期: 离线可用、秒速加载

### 长期优化（体验升级）

1. **框架现代化**
   - 逐步迁移到 Web Components
   - 或评估框架（Vue/Svelte）
   - 需要: 详细 ROI 分析

2. **性能监控**
   - 集成 Web Vitals
   - 真实用户监控 (RUM)
   - 自动告警系统

---

## 📋 技术债评估

### 高优先级
```
🔴 高 - 脚本加载链太长
   - 51 个文件串行加载，无并行
   - 建议: 实施代码分割和预加载

🔴 高 - 全局作用域污染
   - 所有模块注册到 globalThis
   - 风险: 命名冲突、调试困难
   - 建议: 迁移到模块系统
```

### 中优先级
```
🟡 中 - 入口文件过大
   - 355KB index.html 包含所有 CSS
   - 建议: 分离主题、实施分割

🟡 中 - 无自动化测试框架
   - 仅有基础 Node 测试
   - 建议: 加入 E2E 测试（Playwright）
```

### 低优先级
```
🟢 低 - 缺乏类型安全
   - 纯 JS，无 TypeScript
   - 影响: 开发体验、IDE 支持
   - 可选: 逐步迁移到 JSDoc
```

---

## 🎓 学习点和最佳实践

### ✅ 项目做得好的地方

1. **架构清晰** - 4 层分离（Core/UI/Bridge/Data）
2. **零构建** - 部署简单，无依赖管理复杂性
3. **向后兼容** - 旧存档仍可恢复数据
4. **多接口支持** - LLM 抽象设计得当
5. **详细文档** - 每个功能都有对应 md 文件
6. **安全优先** - 密钥管理、XSS 防护
7. **离线优先** - IndexedDB 支持本地游戏
8. **渐进增强** - 轻量模式兼容 PixiJS

### ⚠️ 需要改进的地方

1. **没有模块系统** - 全局变量容易冲突
2. **缺乏性能监控** - 不知道哪里慢
3. **UI 组件重复** - 多个 -ui.js 可能有重复代码
4. **测试覆盖不足** - 主要是集成测试
5. **文档分散** - docs/ 目录有 20+ 文件，难以总览
6. **没有类型系统** - JSDoc 也没有

---

## 📝 总结

### 项目定位
斗破苍穹是一个**高度专业化的轻量级前端项目**，专注于创意表达和用户体验，而非工程规模。

### 核心优势
- ✅ 极低部署复杂度（纯静态 + GitHub Pages）
- ✅ 优秀的架构分离（4 层清晰）
- ✅ 丰富的功能深度（51 个 JS 文件专注于游戏逻辑）
- ✅ 用户数据隐私（全本地存储）

### 成长空间
- 🔧 性能优化（代码分割、资源压缩）
- 📦 工程化升级（模块系统、类型安全）
- 🧪 测试覆盖（E2E、性能基准）
- 📊 监控和分析（用户行为、性能指标）

### 推荐下一步
1. 建立性能基准（Core Web Vitals）
2. 实施代码分割（先分离地图引擎）
3. 引入 TypeScript + JSDoc（增强 IDE 支持）
4. 添加 E2E 测试（关键流程）
5. 建立技术债清单和优化路线图

---

**报告生成时间**: 2024-10-29  
**分析者**: Claude AI  
**状态**: ✅ 完成

