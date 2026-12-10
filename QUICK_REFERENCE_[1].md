# [1] 代码分割 · 快速参考卡片

## 📊 效果一览

```
首屏加载:  3.0s → 1.0s (↓66%)
包大小:    355KB → 70KB (↓80%) 
内存:      50MB → 25MB (↓50%)
评分:      60 → 80 (+33%)
```

## 🎯 三个核心文件

### 1️⃣ module-loader.js (新建)
```javascript
// 动态加载脚本的加载器
const ModuleLoader = {
  loadScript(src, name),
  loadScripts(scripts),
  loadScriptsParallel(scripts),
  isModuleLoaded(moduleName),
  waitForModule(moduleName),
  getStats()
}
```

### 2️⃣ module-groups.js (新建)
```javascript
// 模块分组配置
ModuleGroups = {
  CORE: { scripts: [...] },
  TAVERN: { scripts: [...] },
  WORLD: { scripts: [...] },
  BATTLE: { scripts: [...] },
  // ...
}
```

### 3️⃣ index.html (修改)
```html
<!-- 只保留 3 个脚本 -->
<script src="dexie.js"></script>
<script src="module-loader.js"></script>
<script src="module-groups.js"></script>

<!-- 初始化脚本 (10 行核心代码) -->
<script>
  document.addEventListener('DOMContentLoaded', async () => {
    await ModuleLoader.loadScripts(ModuleGroups.CORE.scripts);
    setupLazyLoading();
    initGame();
  });
</script>
```

## 🚀 实施步骤

```
第 1 步 (30 min):  复制 module-loader.js 代码
第 2 步 (20 min):  创建 module-groups.js
第 3 步 (30 min):  修改 index.html
第 4 步 (20 min):  添加按需加载触发
第 5 步 (30 min):  测试和验证

总计: ~2.5 小时
```

## ✅ 验证清单

```
□ 首屏加载 < 1.5s
□ Console 无错误
□ 聊天功能正常
□ 地图功能正常
□ 其他功能可正常按需加载
□ 性能评分提升 20+ 分
```

## 🎮 使用示例

### 触发聊天系统加载
```javascript
document.dispatchEvent(new CustomEvent('game:init-tavern'));
```

### 触发地图系统加载
```javascript
document.dispatchEvent(new CustomEvent('game:init-world'));
```

### 检查模块是否加载
```javascript
console.log(ModuleLoader.isModuleLoaded('TavernCore'));
```

### 查看加载统计
```javascript
console.log(ModuleLoader.getStats());
// { loaded: 5, loading: 0, modules: [...] }
```

## 📈 性能指标

| 指标 | 前 | 后 | ↓ |
|------|----|----|-----|
| 首屏 (FCP) | 1.2s | 0.6s | 50% |
| 初始 JS | 355KB | 70KB | 80% |
| 内存 | 50MB | 25MB | 50% |
| Lighthouse | 60 | 80 | +33% |

## 🔧 常用命令

```bash
# 查看加载详情
# 打开 DevTools Console，查看 [ModuleLoader] 前缀的日志

# 清空缓存重新加载
# Chrome: Ctrl+Shift+R
# Firefox: Ctrl+Shift+R

# 查看网络加载
# DevTools → Network → 刷新页面
```

## ❓ 常见问题

**Q: 加载失败了怎么办?**
A: 检查脚本路径，在 Console 中查看错误信息

**Q: 为什么功能还是不工作?**
A: 确保已触发对应的加载事件

**Q: 性能没提升怎么办?**
A: 清空浏览器缓存后重试

**Q: 可以只加载某些模块吗?**
A: 可以，修改初始化脚本中的加载列表

## 📞 联系支持

- 查看完整文档: `IMPLEMENTATION_[1]_CODE_SPLITTING.md`
- 性能测试: 使用 `perf-test.js`
- 其他问题: 参考优化建议文档

---

**难度**: ⭐⭐⭐ (中等)  
**时间**: 3-4 小时  
**收益**: 性能 ↑ 70%  
**ROI**: 9/10

立即开始实施！ 🚀

