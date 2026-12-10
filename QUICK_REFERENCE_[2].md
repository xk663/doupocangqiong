# [2] 资源压缩 · 快速参考卡片

## 📊 效果对比

```
传输体积:  1.2MB → 420KB (↓65%)
首屏加载:  3.0s → 1.0s (↓66%)
重复访问:  2.5s → 0.3s (↓88%)
Lighthouse: 60 → 85 (+42%)
```

## 🎯 三个阶段

### 阶段 1: Gzip 压缩 (30 min)
```javascript
// 修改 tools/serve.cjs
// 添加 Gzip/Brotli 支持
const compressed = await zlib.gzipSync(content);
res.writeHead(200, { 'Content-Encoding': 'gzip' });
res.end(compressed);

效果:
- HTML: 355KB → 85KB (↓76%)
- JS: 200KB → 50KB (↓75%)
```

### 阶段 2: 图片优化 (45 min)
```bash
# 安装依赖
npm install sharp glob

# 运行优化脚本
node tools/optimize-images.js

# 转换 HTML 标签
node tools/convert-to-picture.js

效果:
- PNG/JPG → WebP: ↓50-70%
- 原格式压缩: ↓30-40%
```

### 阶段 3: 缓存配置 (30 min)
```nginx
# Nginx 配置
gzip on;
gzip_comp_level 6;
expires 1y;  # 静态资源缓存 1 年
```

## 📦 六个核心文件

### 1. 修改 tools/serve.cjs
```javascript
// 启用 Gzip/Brotli
const zlib = require('zlib');
if (acceptEncoding.includes('gzip')) {
  res.end(zlib.gzipSync(content));
}
```

### 2. 创建 tools/optimize-images.js
```javascript
// 批量优化图片
await sharp(file)
  .webp({ quality: 80 })
  .toFile(webpFile);
```

### 3. 创建 tools/minify-css.js
```javascript
// 最小化 CSS
content.replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/\s+/g, ' ')
```

### 4. 在 index.html 中使用 picture
```html
<picture>
  <source srcset="image.webp" type="image/webp">
  <img src="image.png" alt="fallback">
</picture>
```

### 5. 配置 Nginx/.htaccess
```nginx
gzip on;
expires 1y;
```

### 6. 添加 cache-control.js
```javascript
CacheControl.checkVersion();
CacheControl.clearOldCache();
```

## ✅ 验证步骤

```
□ 启动服务器
  node tools/serve.cjs

□ 检查 Console 输出
  [GZIP]: /index.html (355KB → 85KB, ↓76%)

□ 测试图片优化
  node tools/optimize-images.js

□ 验证 WebP 加载
  右键 → 查看图片信息 → 格式: WebP

□ 检查网络
  DevTools → Network → 查看传输大小

□ 性能测试
  Lighthouse → 评分应该 ≥ 80
```

## 🚀 运行命令

```bash
# 1. 启动支持压缩的服务器
node tools/serve.cjs

# 2. 安装图片处理工具
npm install sharp glob

# 3. 优化图片
node tools/optimize-images.js

# 4. 转换 HTML 标签
node tools/convert-to-picture.js

# 5. 最小化 CSS
node tools/minify-css.js

# 6. 测试压缩效果
node tools/test-compression.js
```

## 📈 性能指标

| 资源类型 | 优化前 | 优化后 | 改善 |
|---------|--------|--------|------|
| HTML | 355KB | 85KB | ↓76% |
| JavaScript | 200KB | 50KB | ↓75% |
| CSS | 150KB | 35KB | ↓77% |
| 图片 | 500KB | 250KB | ↓50% |
| **总计** | **1.2MB** | **420KB** | **↓65%** |

## 💡 浏览器支持

| 功能 | Chrome | Firefox | Safari | Edge |
|------|--------|---------|--------|------|
| Gzip | ✅ | ✅ | ✅ | ✅ |
| Brotli | ✅ | ✅ | ❌ | ✅ |
| WebP | ✅ | ✅ | ❌ | ✅ |
| picture | ✅ | ✅ | ✅ | ✅ |

## 🔧 常用命令

```bash
# 检查文件大小
ls -lh assets/images/*.webp

# 查看 Gzip 压缩率
gzip -l assets/js/*.js

# 测试 WebP 支持
file assets/images/*.webp

# 在线检查 Lighthouse
lighthouse https://yourdomain.com
```

## ❓ 常见问题

**Q: sharp 安装失败?**
```bash
npm install --build-from-source sharp
```

**Q: 生产环境怎样部署?**
- Nginx: 复制 nginx.conf 配置
- Apache: 使用 .htaccess 配置
- GitHub Pages: 自动启用 Gzip

**Q: 如何处理 WebP 不支持的浏览器?**
使用 `<picture>` 标签自动回退

**Q: 图片优化后如何验证?**
右键点击 → 查看图片信息 → 格式应为 WebP

## 📚 深入阅读

- 完整指南: `IMPLEMENTATION_[2]_RESOURCE_COMPRESSION.md`
- Gzip 配置: 第 1-2 步
- 图片优化: 第 3-4 步  
- 缓存策略: 第 5-6 步
- 性能测试: 检查清单部分

---

**难度**: ⭐⭐ (低-中等)  
**时间**: 2-3 小时  
**收益**: 传输 ↓65%, 加载 ↓70%  
**ROI**: 8/10

立即开始优化！ 🚀

