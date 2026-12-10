# 斗破苍穹项目 · 快速参考指南

## 📚 项目文档导航

### 主分析文档
| 文档 | 内容 | 适合人群 |
|------|------|---------|
| [ARCHITECTURE_ANALYSIS.md](ARCHITECTURE_ANALYSIS.md) | 完整架构解析、设计模式、性能分析 | 技术决策者、架构师 |
| [MODULE_DEPENDENCY_MAP.md](MODULE_DEPENDENCY_MAP.md) | 模块依赖关系、数据流、加载顺序 | 开发者、维护者 |
| [README.md](README.md) | 项目功能概述、使用说明、部署指南 | 所有人 |

### 官方功能文档
```
docs/
├── preset-workbench.md              预设工作台操作说明
├── tavern-request-wiring.md         聊天请求组装细节
├── gemini-native.md                 Gemini 接入指南
├── chat-core-optimization.md        聊天优化和性能
├── character-creation-redesign.md   创角系统设计
├── world-map.md                     地图架构
├── world-movement.md                角色移动系统
├── flame-atlas.md                   异火榜详解
├── beauty-chronicle.md              人物档案系统
├── save-library.md                  存档管理
├── summary-dashboard.md             玩家概要
├── title-motion-art.md              主界面设计
└── structure-integrity.md           结构完整性说明
```

---

## 🚀 快速开始

### 本地运行
```bash
# 进入项目目录
cd doupocangqiong

# 启动开发服务器（需要 Node.js 20+）
node tools/serve.cjs

# 打开浏览器
# http://127.0.0.1:8090/
```

### 首次使用步骤
```
1. 打开首页 → 左下角 ⚙️ 设置
2. 设置 → 核心 → 添加 API
   ├─ 接口类型：选择 (OpenAI / Gemini / Ollama)
   ├─ 地址：填写 API 地址
   └─ Key：填写密钥
3. 设置 → 预设 → 选择或导入预设
4. 开启新人生 或 继续上次进度
```

### 部署到 GitHub Pages
```
Settings → Pages
选择: master 分支、根目录
自动发布到: https://xk663.github.io/doupocangqiong/
```

---

## 🏗️ 项目结构一览

```
doupocangqiong/
├── 📄 index.html              主入口 (355KB)
├── 📄 map.html                地图演示
├── 📁 assets/
│   ├── css/                   样式文件 (~750 行)
│   ├── images/                美术资源 (67 个)
│   ├── data/                  配置文件
│   └── js/                    业务逻辑 (51 个文件, ~6000 行)
├── 📁 tools/
│   ├── serve.cjs              开发服务器
│   └── release.cjs            发布工具
├── 📁 tests/                  回归测试
├── 📁 docs/                   功能文档 (15+ 篇)
└── 📁 .git/                   版本管理
```

---

## 🧩 模块速查表

### 按功能查找模块

#### 🗣️ 聊天和预设
```
核心逻辑:
- tavern-core.js          LLM 请求/响应处理
- preset-core.js          预设参数标准化

用户界面:
- preset-ui.js            预设工作台

集成层:
- tavern-wiring.js        聊天与游戏集成
```

#### 👤 角色创建
```
- creation-rules.js       创角规则
- creation-ui.js          6 步创角界面
```

#### 🗺️ 游戏世界和地图
```
核心逻辑:
- world-core.js           世界系统核心
- world-navigation.js     路线计算
- map-data.js             地点和路线数据 (79+79)

渲染:
- world-renderer.js       渲染前端
- map-engine.js           地图逻辑（778 行）
- engine/MapEngine.js     PixiJS 渲染 (1,158 行)

用户界面:
- world-ui.js             世界 UI
- map-controls.js         键盘/鼠标控制
```

#### ⚔️ 战斗系统
```
- battle-rules.js         规则
- battle-engine.js        计算引擎
- battle-core.js          战斗 UI
- battle-bridge.js        与游戏集成
```

#### 📊 排行榜和人物
```
异火榜:
- flame-core.js           异火系统
- flame-ui.js             异火 UI
- user-flames.js          用户数据

美人榜:
- beauty-roster.js        人物列表
- beauty-chronicle.js     人物档案
- beauty-art.js           立绘管理
```

#### 💾 存档和记忆
```
- save-manager.js         存档管理（IndexedDB）
- memory-core.js          记忆系统
- memory-ui.js            记忆 UI
```

#### 📚 世界书
```
- lore-catalog.js         世界书管理
- lore-catalog-data.js    202 条世界书数据
- lore-catalog-ui.js      搜索和筛选
- lore-canon.js           世界书规范
- lore-legacy-signatures.js 向后兼容
```

#### 🏘️ 驻地系统
```
- residence-core.js       驻地逻辑
- residence-ui.js         驻地 UI
- residence-art.js        驻地美术配置
```

#### ⚙️ 配置和工具
```
- api-settings.js         API 配置存储
- background-settings.js  背景和主题设置
- title-menu.js           主菜单
- title-motion.js         主界面动画 (164 行)
- responsive-keyboard.js  触摸键盘
```

---

## 🎯 常见任务

### 我想修改...

#### 聊天参数或预设
📁 文件: `preset-core.js` + `tavern-core.js`
📝 步骤:
1. 修改 preset-core.js 中的参数映射
2. 在 tavern-core.js 中调整请求组装逻辑
3. 测试不同 LLM 接口的兼容性

#### 地图或地点
📁 文件: `map-data.js` + `world-core.js`
📝 步骤:
1. 在 map-data.js 中添加新地点配置
2. 在 world-core.js 中添加新逻辑
3. 可视化验证在 map.html 演示

#### 角色创建流程
📁 文件: `creation-rules.js` + `creation-ui.js`
📝 步骤:
1. 修改 creation-rules.js 中的规则
2. 在 creation-ui.js 中调整 UI 显示
3. 测试所有 6 个步骤

#### 世界书内容
📁 文件: `lore-catalog-data.js`
📝 步骤:
1. 直接编辑 lore-catalog-data.js 中的数据
2. 检查分类和别名设置
3. 测试搜索和匹配

#### 战斗系统
📁 文件: `battle-rules.js` + `battle-engine.js`
📝 步骤:
1. 修改 battle-rules.js 中的规则
2. 调整 battle-engine.js 中的计算
3. 在战斗中验证

#### UI 样式
📁 文件: `index.html` (内联 CSS) + `assets/css/`
📝 步骤:
1. 修改 :root 中的 CSS 变量
2. 修改对应的 .css 文件
3. 刷新浏览器查看效果

---

## 📊 代码统计速查

| 指标 | 数值 |
|------|------|
| **总代码行数** | ~6,000 行 JS |
| **总 CSS 行数** | ~750 行 |
| **总文件数** | 51 个 JS + 67 个图片 |
| **最大文件** | engine/MapEngine.js (1,158 行) |
| **最小文件** | world-standalone.js (11 行) |
| **平均文件大小** | ~120 行 |
| **入口文件** | index.html (355KB) |

### 模块分布
```
地图系统      43%  (2,606 行)
聊天系统      12%  (700+ 行)
世界系统       7%  (400+ 行)
UI 组件       16%  (1,000+ 行)
数据配置       8%  (500+ 行)
其他           14%  (300+ 行)
```

---

## 🔧 开发工具和命令

### 本地开发
```bash
# 启动开发服务器
node tools/serve.cjs

# 带本机 Gemini 反代
node tools/serve.cjs --gemini-proxy http://localhost:8080

# 运行测试
node --test tests/*.test.cjs
```

### 部署和发布
```bash
# 检查发布引用
node tools/release.cjs

# 生成本地发布目录
node tools/release.cjs --build

# 检查未跟踪文件
node tools/release.cjs --require-tracked
```

---

## 🐛 调试技巧

### 浏览器开发者工具
```javascript
// 在 Console 中访问全局对象
TavernCore.estimateTokens("你好")      // Token 估算
PresetCore.buildRequest(...)            // 查看请求
SaveManager.exportArchive()             // 导出存档
```

### 查看详细请求
```
设置 → 预设工作台
→ 点击"预览当前请求"
→ 查看发送的参数和消息
```

### 性能分析
```
打开 DevTools → Performance 标签
1. 点击 Record
2. 执行操作（聊天、移动等）
3. 点击 Stop
4. 分析性能瓶颈
```

### 存档问题诊断
```javascript
// 在 Console 中
// 查看所有存档
await new Dexie('doupo_local').open();
const db = new Dexie('doupo_local');
db.table('archives').toArray().then(console.log);

// 导出当前存档
SaveManager.exportArchive();
```

---

## 📖 学习路线

### 新手
1. 阅读 [README.md](README.md) - 了解功能
2. 本地运行 `node tools/serve.cjs`
3. 体验所有核心功能
4. 查看 `docs/` 中感兴趣的功能文档

### 初级开发者
1. 学习项目结构 → [MODULE_DEPENDENCY_MAP.md](MODULE_DEPENDENCY_MAP.md)
2. 修改简单配置 → `map-data.js`, `lore-catalog-data.js`
3. 自定义 UI 样式 → 修改 CSS 变量
4. 运行 `node --test tests/` 了解测试

### 中级开发者
1. 深入架构分析 → [ARCHITECTURE_ANALYSIS.md](ARCHITECTURE_ANALYSIS.md)
2. 学习模块设计 → 每个 core-*.js 文件
3. 修改核心逻辑 → tavern-core.js, world-core.js
4. 添加新功能 → 遵循 4 层架构模式

### 高级开发者
1. 性能优化建议 → Architecture 中的优化章节
2. 代码拆分方案 → 模块化升级
3. 类型系统迁移 → JSDoc → TypeScript
4. 构建工具集成 → esbuild / Vite

---

## 🎓 核心概念速查

### UMD (通用模块定义)
```javascript
// 支持 Node.js 和浏览器
(function(root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./dep.js'));
  } else {
    root.ModuleName = factory(root.Dependency);
  }
})(globalThis, function(Dependency) {
  return { /* API */ };
});
```

### IndexedDB (通过 Dexie.js)
```javascript
// 大容量本地存储
await db.table('archives').add({ /* 存档 */ });
await db.table('archives').toArray();

// 优点：GB 级容量、结构化查询、异步 API
// 用途：聊天记录、玩家数据、游戏状态
```

### CSS 变量系统
```css
/* 统一主题管理 */
:root {
  --bg-deep: #050508;
  --text-primary: #d4a84b;
  --accent-fire: #ff6b35;
  /* ...60+ 个变量 */
}

/* 任何地方使用 */
background: var(--bg-deep);
color: var(--text-primary);
```

### 设计模式

| 模式 | 用途 | 例子 |
|------|------|------|
| **UMD** | 通用模块加载 | 所有 core 模块 |
| **观察者** | 事件通信 | document.addEventListener |
| **工厂** | 对象创建 | API 实例生成 |
| **命令** | 操作记录 | 聊天回合管理 |
| **门面** | 模块隔离 | tavern-wiring.js |

---

## 🚨 常见陷阱和解决

| 问题 | 原因 | 解决 |
|------|------|------|
| 聊天无响应 | API 密钥错误 | 检查 API 配置和密钥格式 |
| 地图加载慢 | PixiJS 初始化 | 检查浏览器 GPU 支持 |
| 存档丢失 | 清空浏览器缓存 | 导出备份到本地或 Discord |
| 预设导入失败 | JSON 格式错误 | 检查 JSON 有效性 |
| 全屏不工作 | 浏览器权限 | 检查浏览器安全设置 |
| 中文显示异常 | 字体加载失败 | 检查网络连接 |

---

## 📚 相关资源

### 官方链接
- 🔗 [GitHub 仓库](https://github.com/xk663/doupocangqiong)
- 🌐 [GitHub Pages 演示](https://xk663.github.io/doupocangqiong/)
- 📖 [Tavernlike Codex](https://github.com/xk663/tavernlike-codex) - 设计参考

### 技术文档
- [IndexedDB 文档](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API)
- [Dexie.js 文档](https://dexie.org/)
- [PixiJS 文档](https://pixijs.download/release/docs/index.html)

### 相关工具
- [Node.js 20+](https://nodejs.org/) - 开发环境
- [VS Code](https://code.visualstudio.com/) - 编辑器
- [GitHub CLI](https://cli.github.com/) - 版本管理

---

## 💬 获取帮助

### 项目问题
1. 查看 [README.md](README.md) 中的故障排除
2. 搜索 [docs/](docs/) 中的相关文档
3. 查看 Git 历史了解过去的修复

### 功能实现
1. 查找相关模块文件
2. 阅读模块的 JSDoc 注释
3. 参考测试文件 `tests/` 中的用法
4. 查看 [ARCHITECTURE_ANALYSIS.md](ARCHITECTURE_ANALYSIS.md) 中的设计说明

### 性能优化
1. 使用 DevTools Performance 标签分析
2. 参考优化建议章节
3. 查看官方 `docs/chat-core-optimization.md`

---

**最后更新**: 2024-10-29  
**维护者**: Claude AI 分析团队

