# 斗破苍穹 · 模块依赖关系图

## 🗺️ 完整依赖关系

```
index.html (入口)
│
├─ 基础库
│  └─ dexie-3.2.4.min.js (IndexedDB)
│
├─ Layer 1: 核心逻辑 (Core)
│  ├─ preset-core.js ⭐
│  │  └── 预设参数标准化、字段映射
│  │
│  ├─ tavern-core.js ⭐ (依赖: preset-core)
│  │  ├── LLM 请求组装
│  │  ├── 流式/非流式解析
│  │  ├── Token 估算
│  │  ├── 多接口支持（OpenAI/Gemini/Ollama/Kobold）
│  │  └── 密钥管理
│  │
│  ├─ creation-rules.js
│  │  └── 角色创建规则、属性计算
│  │
│  ├─ battle-rules.js
│  ├─ battle-engine.js
│  │  └── 战斗计算、伤害、经验
│  │
│  ├─ lore-canon.js
│  │  └── 世界书规范、匹配算法
│  │
│  ├─ world-core.js (179 行)
│  │  ├── 地理系统
│  │  ├── 时间系统
│  │  ├── 经济系统
│  │  └── 事件触发
│  │
│  ├─ residence-core.js
│  │  └── 驻地逻辑、设施交互
│  │
│  ├─ flame-core.js
│  │  └── 异火数据、融合逻辑
│  │
│  ├─ summary-core.js
│  │  └── 玩家概要统计
│  │
│  └─ memory-core.js
│     └── 记忆系统、事实存储
│
├─ Layer 2: 用户界面 (UI)
│  ├─ preset-ui.js
│  │  ├── 依赖: preset-core.js
│  │  └── 预设工作台、采样编辑
│  │
│  ├─ creation-ui.js (154 行)
│  │  ├── 依赖: creation-rules.js
│  │  └── 创角流程、6 步界面
│  │
│  ├─ world-ui.js (113 行)
│  │  ├── 依赖: world-core.js, world-renderer.js
│  │  └── 地图控制 UI、地点面板
│  │
│  ├─ world-renderer.js (115 行)
│  │  ├── 依赖: world-core.js, map-engine.js
│  │  └── 2D/3D 渲染前端
│  │
│  ├─ map-engine.js (778 行) ⭐⭐
│  │  ├── 依赖: map-data.js, engine/MapEngine.js
│  │  ├── 平移、缩放、路线
│  │  ├── 角色动画
│  │  └── 性能优化（PixiJS）
│  │
│  ├─ battle-core.js
│  │  ├── 依赖: battle-engine.js, battle-rules.js
│  │  └── 战斗 UI 和报告
│  │
│  ├─ residence-ui.js
│  │  ├── 依赖: residence-core.js, residence-art.js
│  │  └── 驻地交互界面
│  │
│  ├─ beauty-chronicle.js
│  │  ├── 依赖: beauty-roster.js
│  │  └── 人物档案、动态更新
│  │
│  ├─ beauty-roster.js
│  │  └── 人物列表、筛选、排序
│  │
│  ├─ summary-ui.js
│  │  ├── 依赖: summary-core.js
│  │  └── 玩家概要面板
│  │
│  ├─ memory-ui.js
│  │  ├── 依赖: memory-core.js
│  │  └── 记忆面板、编辑
│  │
│  ├─ flame-ui.js
│  │  ├── 依赖: flame-core.js, user-flames.js
│  │  └── 异火榜、意象图展示
│  │
│  ├─ lore-catalog-ui.js
│  │  ├── 依赖: lore-catalog-data.js
│  │  └── 世界书搜索、筛选
│  │
│  ├─ journal-panels.js
│  │  └── 日志面板组件
│  │
│  ├─ title-menu.js (39 行)
│  │  └── 主菜单 UI
│  │
│  ├─ title-motion.js (164 行)
│  │  └── 主界面动画和特效
│  │
│  ├─ responsive-keyboard.js
│  │  └── 触摸键盘支持
│  │
│  ├─ background-settings.js (173 行)
│  │  └── 背景和主题设置
│  │
│  └─ beauty-art.js
│     └── 人物立绘、预览
│
├─ Layer 3: 集成层 (Bridge/Wiring)
│  ├─ replay-guard.js
│  │  ├── 重演保护
│  │  └── 防止错误重复
│  │
│  ├─ open-world-runtime.js
│  │  ├── 依赖: world-core.js, tavern-core.js
│  │  ├── 游戏运行时管理
│  │  ├── 模块生命周期
│  │  └── 事件总线
│  │
│  ├─ tavern-wiring.js (28 行) ⭐
│  │  ├── 依赖: tavern-core.js, lore-catalog.js
│  │  ├── 聊天 ↔ 游戏集成
│  │  ├── 世界书注入
│  │  ├── 状态更新
│  │  └── 存档触发
│  │
│  ├─ battle-bridge.js (44 行)
│  │  ├── 依赖: battle-core.js, world-core.js
│  │  ├── 战斗 ↔ 游戏集成
│  │  └── 战报写入
│  │
│  ├─ world-bridge.js (61 行)
│  │  ├── 依赖: world-core.js, world-ui.js
│  │  ├── 世界 ↔ 主游戏集成
│  │  └── 状态同步
│  │
│  ├─ story-quests.js (30 行)
│  │  ├── 依赖: tavern-wiring.js
│  │  └── 情景任务触发
│  │
│  └─ tavern-inspector.js (24 行)
│     ├── 依赖: tavern-core.js, preset-core.js
│     └── 请求检查工具（调试）
│
├─ Layer 4: 数据存储 (Data)
│  ├─ save-manager.js (92 行)
│  │  ├── IndexedDB 操作
│  │  ├── 存档 CRUD
│  │  ├── 备份导出
│  │  └── 恢复恢复
│  │
│  ├─ lore-catalog-data.js (204 行) ⭐
│  │  ├── 202 条世界书
│  │  ├── 分类和索引
│  │  └── 默认配置
│  │
│  ├─ lore-catalog.js
│  │  ├── 依赖: lore-catalog-data.js, lore-catalog-ui.js
│  │  └── 世界书管理
│  │
│  ├─ map-data.js (670 行) ⭐
│  │  ├── 79 个地点配置
│  │  ├── 79 条路线
│  │  ├── NPC 时间表
│  │  ├── 交易配置
│  │  └── 事件数据
│  │
│  ├─ world-data.js
│  │  └── 游戏世界配置
│  │
│  ├─ world-navigation.js (44 行)
│  │  ├── 依赖: world-data.js
│  │  └── 路线查询、距离计算
│  │
│  ├─ world-actor.js (32 行)
│  │  ├── 依赖: world-data.js
│  │  └── 角色对象模型
│  │
│  ├─ api-settings.js
│  │  └── LLM API 配置存储
│  │
│  ├─ user-flames.js (76 行)
│  │  └── 用户异火数据
│  │
│  ├─ residence-art.js
│  │  └── 驻地美术配置
│  │
│  ├─ lore-legacy-signatures.js
│  │  └── 向后兼容支持
│  │
│  └─ engine/MapEngine.js (1,158 行) ⭐⭐⭐
│     ├── PixiJS 2D 渲染
│     ├── 精灵管理
│     ├── 效果渲染
│     └── 性能优化
│
├─ 辅助和独立模块
│  ├─ map-controls.js (143 行)
│  │  └── 地图键盘/鼠标控制
│  │
│  ├─ preset-manager.js
│  │  ├── 依赖: preset-core.js
│  │  └── 预设导入/导出
│  │
│  └─ world-standalone.js (11 行)
│     └── map.html 独立演示模式
│
└─ 样式 (内联在 index.html)
   ├── CSS 变量定义（60+ 个）
   ├── 响应式布局
   ├── 深色主题
   ├── 动画和过渡
   └── Scrollbar 自定义
```

---

## 📊 依赖关系统计

### 按层级的文件数
```
Layer 1 (Core):        16 个文件 (~1,000 行)  [纯逻辑]
Layer 2 (UI):          20 个文件 (~2,000 行)  [交互呈现]
Layer 3 (Bridge):       8 个文件 (~200 行)    [模块集成]
Layer 4 (Data):         9 个文件 (~2,000 行)  [存储配置]
Utilities:              5 个文件 (~200 行)    [工具函数]
───────────────────────────────────────────────────
总计:                  51 个文件 (~6,000 行)
```

### 最高依赖度的模块 (被引用最多)

```
1. tavern-core.js ⭐⭐⭐
   被依赖: tavern-wiring, tavern-inspector, open-world-runtime
   依赖度: 高 (5+ 个模块依赖)

2. preset-core.js ⭐⭐⭐
   被依赖: tavern-core, preset-ui, preset-manager
   依赖度: 高 (4+ 个模块依赖)

3. map-data.js ⭐⭐⭐
   被依赖: map-engine, map-controls, world-navigation
   依赖度: 高 (3+ 个模块依赖)

4. lore-catalog-data.js ⭐⭐
   被依赖: tavern-wiring, lore-catalog, lore-catalog-ui
   依赖度: 中 (3 个模块依赖)

5. engine/MapEngine.js ⭐⭐⭐
   被依赖: map-engine, world-renderer
   依赖度: 高 (2 个模块依赖，但本身 1,158 行)
```

### 最独立的模块 (零依赖)

```
✓ title-motion.js     - 独立动画
✓ responsive-keyboard.js - 独立工具
✓ beauty-art.js       - 美术独立
✓ residence-art.js    - 驻地美术独立
✓ background-settings.js - 设置独立
✓ journal-panels.js   - 日志面板独立
```

---

## 🔄 关键数据流

### 1. 聊天流程
```
用户输入
  ↓
[tavern-wiring] 收集上下文
  ├─ 角色信息
  ├─ 世界书 [lore-catalog-data]
  ├─ 历史消息
  └─ 游戏状态 [world-core]
  ↓
[tavern-core] 构建 API 请求
  ├─ 预设参数 [preset-core]
  ├─ 消息组装
  └─ Token 预算
  ↓
LLM API (streaming)
  ↓
[tavern-core] 解析流
  └─ 实时显示
  ↓
[tavern-wiring] 提取游戏变量
  ├─ 世界更新
  ├─ 属性变化
  └─ 事件触发
  ↓
[battle-bridge] 如需战斗
[story-quests] 如需任务
[world-bridge] 更新地点
  ↓
[save-manager] 存档
  ↓
UI 渲染完成
```

### 2. 地图交互流程
```
用户操作 (键盘/鼠标/触摸)
  ↓
[map-controls] 捕获事件
  ↓
[world-navigation] 计算路线
  ├─ 依赖: map-data.js [79 个节点]
  └─ 距离、费用计算
  ↓
[world-core] 更新位置
  ├─ 时间流逝
  ├─ 精力消耗
  └─ NPC 位置
  ↓
[world-renderer] 准备渲染
  ↓
[engine/MapEngine] PixiJS 渲染
  ├─ 背景图
  ├─ 角色精灵
  └─ 效果层
  ↓
[world-ui] 更新面板信息
  └─ 地点、距离、时间
  ↓
如需驻地互动
  └─ [residence-ui] + [residence-core]
  ↓
[save-manager] 自动存档
```

### 3. 角色创建流程
```
用户开始新人生
  ↓
[creation-ui] 显示 6 步流程
  ├─ 步骤 1-5: 收集信息
  └─ 步骤 6: 选择出发地
  ↓
每步使用
  └─ [creation-rules] 验证规则
  ↓
[world-data] 检查地点配置
  ↓
最后一步完成
  ├─ 角色档案创建
  ├─ 初始属性计算
  ├─ 出发地设置
  └─ 行囊配置
  ↓
[save-manager] 创建新档案
  ↓
[open-world-runtime] 初始化游戏
  ├─ 启动聊天系统
  ├─ 加载地图
  └─ 启动异火/排行榜
  ↓
游戏开始
```

---

## 🎯 模块设计特点

### 核心模块特性

**tavern-core.js** (420 行)
```javascript
导出: {
  estimateTokens(),      // Token 计算
  endpoint(),           // API 端点生成
  buildRequest(),       // 请求组装
  parseStream(),        // 流解析
  ... API 20+ 个方法
}

兼容接口:
- OpenAI /chat/completions
- Gemini /models/:generateContent
- Ollama /api/chat
- Kobold /api/v1/generate
```

**preset-core.js** (字段映射)
```javascript
参数映射:
temperature → tau/temp/temperature
top_p → nucleus_sampling/top_p
top_k → top_k/typical_p
...

预设格式:
- 酒馆 JSON (Character)
- OpenAI JSON
- 本地二进制 (Dexie)
```

**map-data.js** (670 行)
```javascript
导出数据:
- locations[79]  // 地点配置
- routes[79]     // 连接关系
- npc_schedule   // NPC 时间表
- trade_config   // 交易配置
- terrain_data   // 地形数据
```

**engine/MapEngine.js** (1,158 行)
```javascript
PixiJS 渲染管理:
- stage 创建
- sprite 管理
- 动画循环
- 事件处理
- 性能优化

支持:
- 缩放 (1x - 4x)
- 平移
- 图层管理
- 效果渲染
```

---

## 🚀 加载顺序的重要性

```
1️⃣  dexie.js (defer) → 数据库准备
     ↓
2️⃣  preset-core.js → 预设系统初始化
     ↓
3️⃣  tavern-core.js → 聊天系统初始化
     ├─ 依赖: preset-core ✓
     ↓
4️⃣  其他核心模块 → 游戏逻辑
     ├─ 依赖: preset-core, tavern-core ✓
     ↓
5️⃣  UI 模块 → 界面组件
     ├─ 依赖: 对应 Core 模块 ✓
     ↓
6️⃣  Bridge 模块 → 集成层
     ├─ 依赖: 所有 Core + UI ✓
     ↓
7️⃣  数据模块 → 配置和存储
     └─ 可独立加载 ✓
     
✅ 加载顺序正确，无循环依赖
```

---

## ⚠️ 依赖关系问题和改进

### 现有问题

```
🔴 全局污染
   所有模块注册到 globalThis 空间
   问题: 可能命名冲突、调试困难
   解决: 迁移到 ES modules 或命名空间

🟡 隐式依赖
   UI 模块依赖加载顺序（没有显式 import）
   问题: 难以追踪、容易遗漏
   解决: 显式依赖声明

🟡 双向依赖可能
   example: A.js 中可能有对 B.js 的引用
            B.js 中也可能有对 A.js 的引用
   问题: 难以拆分、重构困难
   解决: 建立明确的依赖方向 (UI → Core → Data)
```

### 改进建议

#### 短期
```javascript
// 1. 显式依赖注入
function initUI(coreModule) {
  this.core = coreModule;
}

// 2. 依赖检查工具
npm install --save-dev depcheck
```

#### 长期
```javascript
// 3. 迁移到 ES modules
export class TavernCore { ... }
import { PresetCore } from './preset-core.js';

// 4. 模块打包 (可选)
// 使用 esbuild / Rollup 进行代码分割
```

---

## 📈 模块复杂度分析

```
高复杂度 (1000+ 行):
  ⭐⭐⭐ engine/MapEngine.js        [1,158 行] 渲染引擎
  ⭐⭐⭐ map-engine.js              [778 行]   地图逻辑

中等复杂度 (400-700 行):
  ⭐⭐ map-data.js                 [670 行]   数据配置
  ⭐⭐ tavern-core.js              [420 行]   聊天引擎
  ⭐⭐ background-settings.js      [173 行]   设置 UI

低复杂度 (100-200 行):
  ⭐ lore-catalog-data.js         [204 行]   世界书
  ⭐ title-motion.js              [164 行]   动画
  ⭐ creation-ui.js               [154 行]   创角
  ⭐ map-controls.js              [143 行]   控制

极低复杂度 (<50 行):
  ✓ tavern-wiring.js             [28 行]    集成
  ✓ battle-bridge.js             [44 行]    集成
  ✓ world-navigation.js          [44 行]    导航
  ...等

优化建议:
- 将 1000+ 行文件拆分为 200-300 行子模块
- 例如: engine/MapEngine.js → engine/{renderer, sprite-manager, event-handler}.js
- 提高可读性和可维护性
```

---

**最后更新**: 2024-10-29

