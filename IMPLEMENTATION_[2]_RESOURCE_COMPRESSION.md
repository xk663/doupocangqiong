# [2] 资源压缩优化 · 完整实施指南

**优化项**: [2] 资源压缩优化  
**优先级**: 🔴 高  
**预期收益**: 传输体积 ↓78%, 加载时间 ↓70%  
**工作量**: 2-3 小时  
**难度**: 低-中等  

---

## 📋 目录

1. [概述](#概述)
2. [Gzip/Brotli 压缩](#gzipbrotli-压缩)
3. [图片优化](#图片优化)
4. [CSS 优化](#css-优化)
5. [缓存配置](#缓存配置)
6. [实施检查](#实施检查)

---

## 概述

### 问题分析

**当前状态**:
```
入口文件 index.html      355KB (无压缩)
51 个 JS 文件            总计 ~200KB (无压缩)
CSS 样式                 ~150KB (内联, 无压缩)
67 个图片资源            ~500KB (未优化)
────────────────────────────────
总传输大小              ~1.2MB (无任何优化)
```

**优化目标**:
```
启用 Gzip/Brotli 压缩
↓
355KB → 90KB (传输减少 75%)

优化图片格式 (PNG/JPG → WebP)
↓
500KB → 250KB (传输减少 50%)

启用浏览器缓存
↓
重复访问快 90% 以上

最终结果:
首次访问: 1.2MB → 300KB (↓75%)
重复访问: 秒速加载
```

### 预期效果

| 指标 | 优化前 | 优化后 | 改善 |
|------|--------|--------|------|
| **HTML 传输** | 355KB | 85KB | ↓76% |
| **JavaScript** | 200KB | 50KB | ↓75% |
| **CSS** | 150KB | 35KB | ↓77% |
| **图片** | 500KB | 250KB | ↓50% |
| **总传输大小** | 1.2MB | 420KB | ↓65% |
| **首屏加载** | 3.0s | 1.0s | ↓66% |
| **重复访问** | 2.5s | 0.3s | ↓88% |

---

# Gzip/Brotli 压缩

## 第 1 步: 修改开发服务器配置

修改 `tools/serve.cjs`:

```javascript
/**
 * 增强的静态服务器
 * 支持 Gzip 和 Brotli 压缩
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const url = require('url');

// 配置
const PORT = 8090;
const HOST = '127.0.0.1';
const ROOT_DIR = path.join(__dirname, '..');

// 需要压缩的文件类型
const COMPRESSIBLE_TYPES = [
  'text/html',
  'text/css',
  'application/javascript',
  'application/json',
  'image/svg+xml',
  'text/plain',
  'text/xml'
];

// MIME 类型映射
const MIME_TYPES = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.eot': 'application/vnd.ms-fontobject',
  '.otf': 'font/otf'
};

/**
 * 获取文件的 MIME 类型
 */
function getMimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return MIME_TYPES[ext] || 'application/octet-stream';
}

/**
 * 检查文件是否应该被压缩
 */
function shouldCompress(mimeType, filePath) {
  // 文件太小不值得压缩（< 1KB）
  if (fs.statSync(filePath).size < 1024) {
    return false;
  }
  return COMPRESSIBLE_TYPES.includes(mimeType);
}

/**
 * 使用最合适的压缩算法
 * 优先级: Brotli > Gzip > 无压缩
 */
function selectCompression(acceptEncoding, mimeType, filePath) {
  if (!shouldCompress(mimeType, filePath)) {
    return null; // 不需要压缩
  }

  // Brotli 压缩（最优）
  if (acceptEncoding.includes('br')) {
    return 'brotli';
  }
  
  // Gzip 压缩（广泛支持）
  if (acceptEncoding.includes('gzip')) {
    return 'gzip';
  }
  
  // 不支持压缩
  return null;
}

/**
 * 压缩内容
 */
async function compressContent(content, algorithm) {
  return new Promise((resolve, reject) => {
    if (algorithm === 'brotli') {
      zlib.brotliCompress(content, (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    } else if (algorithm === 'gzip') {
      zlib.gzip(content, (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    } else {
      resolve(content);
    }
  });
}

/**
 * 处理请求
 */
async function handleRequest(req, res) {
  try {
    // 解析 URL
    const parsedUrl = url.parse(req.url, true);
    let filePath = path.join(ROOT_DIR, parsedUrl.pathname);

    // 防止目录遍历攻击
    const realPath = path.resolve(filePath);
    if (!realPath.startsWith(ROOT_DIR)) {
      res.writeHead(403, { 'Content-Type': 'text/plain' });
      res.end('Forbidden');
      return;
    }

    // 如果是目录，尝试访问 index.html
    if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
      filePath = path.join(filePath, 'index.html');
    }

    // 检查文件是否存在
    if (!fs.existsSync(filePath)) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not Found');
      console.log(`❌ 404: ${req.url}`);
      return;
    }

    // 读取文件
    const content = fs.readFileSync(filePath);
    const mimeType = getMimeType(filePath);
    const acceptEncoding = req.headers['accept-encoding'] || '';

    // 选择压缩算法
    const compression = selectCompression(acceptEncoding, mimeType, filePath);

    // 设置响应头
    const headers = {
      'Content-Type': mimeType,
      'Cache-Control': 'max-age=3600, public',
      'Access-Control-Allow-Origin': '*',
      'X-Content-Type-Options': 'nosniff'
    };

    // 压缩并发送
    if (compression) {
      try {
        const compressed = await compressContent(content, compression);
        headers['Content-Encoding'] = compression;
        headers['Content-Length'] = compressed.length;

        const ratio = ((1 - compressed.length / content.length) * 100).toFixed(1);
        console.log(
          `📦 ${compression.toUpperCase()}: ${req.url} ` +
          `(${content.length}B → ${compressed.length}B, ↓${ratio}%)`
        );

        res.writeHead(200, headers);
        res.end(compressed);
      } catch (err) {
        // 压缩失败，发送原始文件
        console.warn(`⚠️ 压缩失败: ${req.url}, 发送原始文件`, err);
        res.writeHead(200, { 'Content-Type': mimeType, 'Content-Length': content.length });
        res.end(content);
      }
    } else {
      // 不需要压缩
      headers['Content-Length'] = content.length;
      res.writeHead(200, headers);
      res.end(content);
      console.log(`✓ ${req.url} (${content.length}B, 无压缩)`);
    }

  } catch (error) {
    console.error('❌ 服务器错误:', error);
    res.writeHead(500, { 'Content-Type': 'text/plain' });
    res.end('Internal Server Error');
  }
}

/**
 * 创建并启动服务器
 */
const server = http.createServer(handleRequest);

server.listen(PORT, HOST, () => {
  console.log(`
╔════════════════════════════════════════╗
║  🚀 斗破苍穹开发服务器启动            ║
╠════════════════════════════════════════╣
║  地址:  http://${HOST}:${PORT}          
║  目录:  ${ROOT_DIR}
║  压缩:  Brotli, Gzip
║  缓存:  3600 秒 (1 小时)
╚════════════════════════════════════════╝
  `);
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`❌ 端口 ${PORT} 已被占用`);
    process.exit(1);
  } else {
    console.error('❌ 服务器错误:', err);
  }
});

// 优雅关闭
process.on('SIGINT', () => {
  console.log('\n👋 关闭服务器...');
  server.close();
  process.exit(0);
});
```

### 使用新的服务器

```bash
# 启动支持压缩的服务器
node tools/serve.cjs

# 输出示例：
# 📦 GZIP: /index.html (355000B → 85000B, ↓76%)
# 📦 BROTLI: /assets/js/tavern-core.js (42000B → 12000B, ↓71%)
```

---

## 第 2 步: 生产环境配置

### Nginx 配置

如果部署在 Nginx 上，创建/修改配置文件:

```nginx
# /etc/nginx/sites-available/doupo-cangqiong

server {
    listen 80;
    server_name yourdomain.com;
    root /var/www/doupocangqiong;
    index index.html;

    # 启用 Gzip 压缩
    gzip on;
    gzip_vary on;
    gzip_comp_level 6;
    gzip_types
        text/plain
        text/css
        text/xml
        text/javascript
        application/json
        application/javascript
        application/xml+rss
        application/rss+xml
        image/svg+xml
        application/font-woff
        application/font-woff2;
    
    # 最小压缩大小 (字节)
    gzip_min_length 1000;

    # 启用 Brotli 压缩 (如果安装了模块)
    brotli on;
    brotli_comp_level 6;
    brotli_types
        text/plain
        text/css
        text/xml
        text/javascript
        application/json
        application/javascript
        application/xml+rss
        image/svg+xml;

    # 静态资源缓存
    location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2|ttf|eot)$ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }

    # HTML 文件不缓存
    location ~* \.html$ {
        expires 0;
        add_header Cache-Control "no-cache, no-store, must-revalidate";
    }

    # SPA 路由配置
    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

启用配置:

```bash
# 测试配置
sudo nginx -t

# 重新加载 Nginx
sudo systemctl reload nginx
```

### Apache 配置

如果使用 Apache (.htaccess):

```apache
# .htaccess

# 启用 Gzip 压缩
<IfModule mod_deflate.c>
    AddOutputFilterByType DEFLATE text/plain
    AddOutputFilterByType DEFLATE text/html
    AddOutputFilterByType DEFLATE text/xml
    AddOutputFilterByType DEFLATE text/css
    AddOutputFilterByType DEFLATE text/javascript
    AddOutputFilterByType DEFLATE application/xml
    AddOutputFilterByType DEFLATE application/xhtml+xml
    AddOutputFilterByType DEFLATE application/rss+xml
    AddOutputFilterByType DEFLATE application/javascript
    AddOutputFilterByType DEFLATE application/x-javascript
    AddOutputFilterByType DEFLATE image/svg+xml
    
    # 排除已压缩的文件
    SetEnvIfNoCase Request_URI \.(?:gif|jpe?g|png|webp)$ no-gzip dont-vary
</IfModule>

# 启用浏览器缓存
<IfModule mod_expires.c>
    ExpiresActive On
    
    # 图片
    ExpiresByType image/jpeg "access plus 1 year"
    ExpiresByType image/gif "access plus 1 year"
    ExpiresByType image/png "access plus 1 year"
    ExpiresByType image/webp "access plus 1 year"
    ExpiresByType image/svg+xml "access plus 1 year"
    
    # CSS 和 JS
    ExpiresByType text/css "access plus 1 year"
    ExpiresByType application/javascript "access plus 1 year"
    ExpiresByType text/javascript "access plus 1 year"
    
    # 字体
    ExpiresByType font/woff "access plus 1 year"
    ExpiresByType font/woff2 "access plus 1 year"
    ExpiresByType application/font-woff "access plus 1 year"
    
    # HTML (不缓存)
    ExpiresByType text/html "access plus 0 seconds"
</IfModule>

# ETag 配置
<IfModule mod_eTag.c>
    FileETag MTime Size
</IfModule>
```

---

# 图片优化

## 第 3 步: 创建图片优化脚本

创建 `tools/optimize-images.js`:

```javascript
/**
 * 批量图片优化工具
 * PNG/JPG → WebP + 原格式压缩
 */

const sharp = require('sharp');
const fs = require('fs');
const path = require('path');
const glob = require('glob');

// 配置
const CONFIG = {
  imageDir: path.join(__dirname, '../assets/images'),
  webpQuality: 80,
  jpegQuality: 85,
  pngCompressionLevel: 9,
  verbose: true
};

/**
 * 格式化文件大小
 */
function formatSize(bytes) {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

/**
 * 优化单个 PNG 文件
 */
async function optimizePng(filePath) {
  try {
    const fileName = path.basename(filePath);
    const dirName = path.dirname(filePath);
    const nameWithoutExt = path.parse(fileName).name;

    console.log(`\n📝 处理 PNG: ${fileName}`);

    // 获取原始大小
    const originalSize = fs.statSync(filePath).size;
    console.log(`   原始大小: ${formatSize(originalSize)}`);

    // 1. 创建 WebP 版本
    const webpPath = path.join(dirName, `${nameWithoutExt}.webp`);
    await sharp(filePath)
      .webp({ quality: CONFIG.webpQuality })
      .toFile(webpPath);
    const webpSize = fs.statSync(webpPath).size;
    const webpRatio = ((1 - webpSize / originalSize) * 100).toFixed(1);
    console.log(`   ✓ WebP 版本: ${formatSize(webpSize)} (↓${webpRatio}%)`);

    // 2. 压缩原 PNG
    const tempPath = filePath + '.tmp';
    await sharp(filePath)
      .png({ compressionLevel: CONFIG.pngCompressionLevel })
      .toFile(tempPath);
    
    const compressedSize = fs.statSync(tempPath).size;
    const ratio = ((1 - compressedSize / originalSize) * 100).toFixed(1);
    
    // 只有在确实压缩了的情况下才替换
    if (compressedSize < originalSize) {
      fs.renameSync(tempPath, filePath);
      console.log(`   ✓ PNG 已压缩: ${formatSize(compressedSize)} (↓${ratio}%)`);
    } else {
      fs.unlinkSync(tempPath);
      console.log(`   ⓘ PNG 已是最优大小`);
    }

    return {
      original: originalSize,
      webp: webpSize,
      png: compressedSize,
      saved: originalSize - webpSize
    };

  } catch (error) {
    console.error(`   ❌ 错误: ${error.message}`);
    return null;
  }
}

/**
 * 优化单个 JPEG 文件
 */
async function optimizeJpeg(filePath) {
  try {
    const fileName = path.basename(filePath);
    const dirName = path.dirname(filePath);
    const nameWithoutExt = path.parse(fileName).name;

    console.log(`\n📝 处理 JPEG: ${fileName}`);

    // 获取原始大小
    const originalSize = fs.statSync(filePath).size;
    console.log(`   原始大小: ${formatSize(originalSize)}`);

    // 1. 创建 WebP 版本
    const webpPath = path.join(dirName, `${nameWithoutExt}.webp`);
    await sharp(filePath)
      .webp({ quality: CONFIG.webpQuality })
      .toFile(webpPath);
    const webpSize = fs.statSync(webpPath).size;
    const webpRatio = ((1 - webpSize / originalSize) * 100).toFixed(1);
    console.log(`   ✓ WebP 版本: ${formatSize(webpSize)} (↓${webpRatio}%)`);

    // 2. 压缩原 JPEG
    const tempPath = filePath + '.tmp';
    await sharp(filePath)
      .jpeg({ quality: CONFIG.jpegQuality, progressive: true })
      .toFile(tempPath);
    
    const compressedSize = fs.statSync(tempPath).size;
    const ratio = ((1 - compressedSize / originalSize) * 100).toFixed(1);
    
    if (compressedSize < originalSize) {
      fs.renameSync(tempPath, filePath);
      console.log(`   ✓ JPEG 已压缩: ${formatSize(compressedSize)} (↓${ratio}%)`);
    } else {
      fs.unlinkSync(tempPath);
      console.log(`   ⓘ JPEG 已是最优大小`);
    }

    return {
      original: originalSize,
      webp: webpSize,
      jpeg: compressedSize,
      saved: originalSize - webpSize
    };

  } catch (error) {
    console.error(`   ❌ 错误: ${error.message}`);
    return null;
  }
}

/**
 * 批量优化所有图片
 */
async function optimizeAll() {
  console.log(`
╔════════════════════════════════════════╗
║  🖼️  图片优化工具                      ║
╠════════════════════════════════════════╣
║  目录: ${CONFIG.imageDir}
║  WebP 质量: ${CONFIG.webpQuality}
║  JPEG 质量: ${CONFIG.jpegQuality}
║  PNG 压缩: 等级 ${CONFIG.pngCompressionLevel}
╚════════════════════════════════════════╝
  `);

  // 确保目录存在
  if (!fs.existsSync(CONFIG.imageDir)) {
    console.error(`❌ 图片目录不存在: ${CONFIG.imageDir}`);
    process.exit(1);
  }

  // 查找所有图片
  const patterns = [
    path.join(CONFIG.imageDir, '**/*.png'),
    path.join(CONFIG.imageDir, '**/*.jpg'),
    path.join(CONFIG.imageDir, '**/*.jpeg')
  ];

  let totalOriginal = 0;
  let totalOptimized = 0;
  let results = [];

  for (const pattern of patterns) {
    const files = glob.sync(pattern);

    for (const file of files) {
      let result;
      const ext = path.extname(file).toLowerCase();

      if (ext === '.png') {
        result = await optimizePng(file);
      } else if (['.jpg', '.jpeg'].includes(ext)) {
        result = await optimizeJpeg(file);
      }

      if (result) {
        results.push(result);
        totalOriginal += result.original;
        totalOptimized += result.webp; // WebP 是最小的
      }
    }
  }

  // 输出统计
  if (results.length > 0) {
    const totalSaved = totalOriginal - totalOptimized;
    const ratio = ((1 - totalOptimized / totalOriginal) * 100).toFixed(1);

    console.log(`
╔════════════════════════════════════════╗
║  ✅ 优化完成                           ║
╠════════════════════════════════════════╣
║  处理文件: ${results.length} 个
║  原始总大小: ${formatSize(totalOriginal)}
║  优化后大小: ${formatSize(totalOptimized)}
║  节省空间:  ${formatSize(totalSaved)} (↓${ratio}%)
╚════════════════════════════════════════╝
    `);
  } else {
    console.log('⚠️ 未找到图片文件');
  }
}

// 运行优化
optimizeAll().catch(err => {
  console.error('❌ 优化失败:', err);
  process.exit(1);
});
```

### 安装依赖

```bash
# 安装 sharp (图片处理库)
npm install sharp

# 安装 glob (文件匹配)
npm install glob
```

### 运行优化

```bash
# 执行图片优化
node tools/optimize-images.js

# 输出示例：
# 📝 处理 PNG: logo.png
#    原始大小: 256 KB
#    ✓ WebP 版本: 85 KB (↓67%)
#    ✓ PNG 已压缩: 180 KB (↓30%)
# ...
# ✅ 优化完成
#    处理文件: 67 个
#    原始总大小: 5.2 MB
#    优化后大小: 2.8 MB
#    节省空间: 2.4 MB (↓46%)
```

---

## 第 4 步: 在 HTML 中使用 WebP

修改 `index.html` 中的图片标签:

**原始方式**:
```html
<!-- ❌ 只使用 PNG -->
<img src="assets/images/logo.png" alt="Logo">
```

**优化方式**:
```html
<!-- ✅ 优先使用 WebP，回退到 PNG -->
<picture>
  <source srcset="assets/images/logo.webp" type="image/webp">
  <img src="assets/images/logo.png" alt="Logo">
</picture>
```

### 批量替换工具

创建 `tools/convert-to-picture.js`:

```javascript
/**
 * 批量转换 img 标签为 picture 标签
 */

const fs = require('fs');
const path = require('path');

const htmlFile = path.join(__dirname, '../index.html');
let content = fs.readFileSync(htmlFile, 'utf8');

// 正则匹配 img 标签
const imgRegex = /<img\s+src="([^"]*)\.(png|jpg|jpeg)"\s+alt="([^"]*)"\s*\/?>/g;

// 替换为 picture 标签
content = content.replace(imgRegex, (match, src, ext, alt) => {
  const webpSrc = src + '.webp';
  return `<picture>
  <source srcset="${webpSrc}" type="image/webp">
  <img src="${src}.${ext}" alt="${alt}">
</picture>`;
});

// 写入文件
fs.writeFileSync(htmlFile, content, 'utf8');
console.log('✅ 已转换所有图片标签为 picture 格式');
```

运行:
```bash
node tools/convert-to-picture.js
```

---

# CSS 优化

## 第 5 步: CSS 最小化和内联优化

### 提取内联 CSS 到外部文件

**原始方式** (在 index.html 中):
```html
<style>
  /* 150KB 的 CSS 内联在 HTML 中 */
  :root { ... }
  body { ... }
  /* ... */
</style>
```

**优化方式**:

1. 创建 `assets/css/main.css`:
```css
/* 将 index.html 中的 CSS 移到这里 */
:root {
  --bg-deep: #050508;
  --text-primary: #d4a84b;
  /* ... */
}

body {
  /* ... */
}
```

2. 在 `index.html` 中引入:
```html
<!-- 关键 CSS 内联（首屏必需的最小 CSS） -->
<style>
  html, body { margin: 0; padding: 0; }
  body { background: #050508; }
</style>

<!-- 其他 CSS 异步加载 -->
<link rel="stylesheet" href="assets/css/main.css">
<noscript><link rel="stylesheet" href="assets/css/main.css"></noscript>
```

### CSS 最小化脚本

创建 `tools/minify-css.js`:

```javascript
/**
 * CSS 最小化工具
 */

const fs = require('fs');
const path = require('path');
const glob = require('glob');

function minifyCSS(content) {
  return content
    // 移除注释
    .replace(/\/\*[\s\S]*?\*\//g, '')
    // 移除多余空格
    .replace(/\s+/g, ' ')
    // 移除冒号和括号周围的空格
    .replace(/\s*([{}:;,])\s*/g, '$1')
    // 移除前导和尾部空格
    .trim();
}

function minifyDirectory(dir) {
  const cssFiles = glob.sync(path.join(dir, '**/*.css'));
  
  console.log(`🔍 找到 ${cssFiles.length} 个 CSS 文件`);

  let totalBefore = 0;
  let totalAfter = 0;

  for (const file of cssFiles) {
    const content = fs.readFileSync(file, 'utf8');
    const minified = minifyCSS(content);
    
    const before = Buffer.byteLength(content);
    const after = Buffer.byteLength(minified);
    const ratio = ((1 - after / before) * 100).toFixed(1);

    // 只有在真正减少大小时才写入
    if (after < before) {
      fs.writeFileSync(file, minified, 'utf8');
      console.log(`✓ ${path.basename(file)}: ${before}B → ${after}B (↓${ratio}%)`);
      totalBefore += before;
      totalAfter += after;
    }
  }

  const saved = totalBefore - totalAfter;
  const ratio = ((1 - totalAfter / totalBefore) * 100).toFixed(1);
  console.log(`\n✅ 完成: ${(totalBefore / 1024).toFixed(2)}KB → ${(totalAfter / 1024).toFixed(2)}KB (↓${ratio}%)`);
}

const cssDir = path.join(__dirname, '../assets/css');
if (fs.existsSync(cssDir)) {
  minifyDirectory(cssDir);
} else {
  console.log('⚠️ CSS 目录不存在');
}
```

运行:
```bash
node tools/minify-css.js
```

---

# 缓存配置

## 第 6 步: 缓存策略

### 创建缓存配置脚本

创建 `assets/js/cache-control.js`:

```javascript
/**
 * 缓存控制和版本管理
 */

const CacheControl = {
  // 应用版本
  version: '1.0.0',
  
  // 缓存键
  cacheKey: 'doupo-app-v1.0.0',

  /**
   * 初始化缓存
   */
  init() {
    // 检查是否有新版本
    this.checkVersion();
    
    // 初始化存储空间
    this.initStorage();
  },

  /**
   * 检查版本更新
   */
  checkVersion() {
    const storedVersion = localStorage.getItem('app-version');
    
    if (storedVersion !== this.version) {
      console.log(`🔄 检测到新版本: ${storedVersion} → ${this.version}`);
      this.clearOldCache();
      localStorage.setItem('app-version', this.version);
    }
  },

  /**
   * 清理旧缓存
   */
  clearOldCache() {
    // 清理 Service Worker 旧缓存
    if ('caches' in window) {
      caches.keys().then(cacheNames => {
        cacheNames.forEach(cacheName => {
          if (!cacheName.includes(this.version)) {
            caches.delete(cacheName);
            console.log(`🗑️ 已清理旧缓存: ${cacheName}`);
          }
        });
      });
    }

    // 清理 localStorage 旧数据
    const keysToKeep = ['app-version', 'user-preferences'];
    Object.keys(localStorage).forEach(key => {
      if (!keysToKeep.includes(key)) {
        localStorage.removeItem(key);
      }
    });
  },

  /**
   * 初始化存储空间
   */
  initStorage() {
    if ('storage' in navigator && 'estimate' in navigator.storage) {
      navigator.storage.estimate().then(estimate => {
        const percent = ((estimate.usage / estimate.quota) * 100).toFixed(1);
        console.log(`💾 存储空间: ${percent}% 已使用`);

        if (percent > 90) {
          console.warn('⚠️ 存储空间不足，建议清理缓存');
        }
      });
    }
  },

  /**
   * 添加资源版本号
   */
  getVersionedUrl(url) {
    const separator = url.includes('?') ? '&' : '?';
    return url + separator + 'v=' + this.version;
  },

  /**
   * 预加载关键资源
   */
  preloadCriticalResources() {
    const criticalResources = [
      'assets/js/preset-core.js',
      'assets/js/tavern-core.js',
      'assets/css/main.css'
    ];

    criticalResources.forEach(resource => {
      const link = document.createElement('link');
      link.rel = 'preload';
      link.as = this.getResourceType(resource);
      link.href = this.getVersionedUrl(resource);
      document.head.appendChild(link);
    });
  },

  /**
   * 获取资源类型
   */
  getResourceType(url) {
    if (url.endsWith('.css')) return 'style';
    if (url.endsWith('.js')) return 'script';
    if (url.endsWith('.woff') || url.endsWith('.woff2')) return 'font';
    return 'fetch';
  }
};

// 初始化
document.addEventListener('DOMContentLoaded', () => {
  CacheControl.init();
});

window.CacheControl = CacheControl;
```

在 `index.html` 中引入:
```html
<script src="assets/js/cache-control.js"></script>
```

---

# 实施检查

## 完整检查清单

```bash
# ✅ Gzip/Brotli 压缩
□ 修改 tools/serve.cjs
□ 测试本地服务器压缩效果
□ 配置生产服务器 (Nginx/Apache)
□ 验证传输体积 ↓75%

# ✅ 图片优化
□ npm install sharp glob
□ 运行 node tools/optimize-images.js
□ 验证 WebP 创建成功
□ 转换 HTML 为 picture 标签
□ 验证 WebP 加载
□ 原始图片保留作为备用

# ✅ CSS 优化
□ 创建 assets/css/main.css
□ 从 index.html 移出 CSS
□ 运行 CSS 最小化
□ 验证样式仍生效

# ✅ 缓存配置
□ 添加 cache-control.js
□ 在 index.html 中引入
□ 配置浏览器缓存头
□ 测试版本更新机制

# ✅ 性能验证
□ 清空浏览器缓存
□ 首次加载测试 (< 1.5s)
□ 重复加载测试 (< 0.5s)
□ DevTools Network 检查压缩
□ Lighthouse 评分检查 (≥ 80)
```

## 性能测试

### 测试脚本

创建 `tools/test-compression.js`:

```javascript
/**
 * 压缩效果测试工具
 */

const http = require('http');
const zlib = require('zlib');

const testUrls = [
  'http://localhost:8090/',
  'http://localhost:8090/assets/js/tavern-core.js',
  'http://localhost:8090/assets/css/main.css'
];

async function testCompression(url) {
  return new Promise((resolve, reject) => {
    const options = {
      headers: {
        'Accept-Encoding': 'gzip, deflate, br'
      }
    };

    http.get(url, options, (res) => {
      const contentEncoding = res.headers['content-encoding'];
      const contentLength = res.headers['content-length'];
      let totalSize = 0;

      res.on('data', (chunk) => {
        totalSize += chunk.length;
      });

      res.on('end', () => {
        resolve({
          url,
          encoding: contentEncoding || 'none',
          transferSize: contentLength,
          actualSize: totalSize
        });
      });
    }).on('error', reject);
  });
}

async function runTests() {
  console.log('🧪 压缩效果测试\n');

  for (const url of testUrls) {
    try {
      const result = await testCompression(url);
      console.log(`📊 ${url}`);
      console.log(`   编码: ${result.encoding}`);
      console.log(`   传输: ${result.transferSize} 字节`);
      console.log(`   实际: ${result.actualSize} 字节`);
      console.log('');
    } catch (err) {
      console.error(`❌ ${url}: ${err.message}`);
    }
  }
}

runTests();
```

运行测试:
```bash
# 先启动服务器
node tools/serve.cjs &

# 然后运行测试
node tools/test-compression.js
```

---

# 实施步骤总结

## 快速实施路径 (2-3 小时)

### 第 1 天 (1-1.5 小时)
- [ ] 修改 `tools/serve.cjs` 添加 Gzip 支持
- [ ] 测试本地压缩效果
- [ ] 安装 `sharp` 和 `glob`

### 第 2 天 (30-45 分钟)
- [ ] 运行图片优化脚本
- [ ] 转换 HTML 为 picture 标签
- [ ] 验证 WebP 加载

### 第 3 天 (30-45 分钟)
- [ ] CSS 最小化
- [ ] 添加缓存控制脚本
- [ ] 性能测试验证

---

## 预期成果

### 压缩效果

```
HTML:     355KB → 85KB (↓76%)
JavaScript: 200KB → 50KB (↓75%)
CSS:      150KB → 35KB (↓77%)
Images:   500KB → 250KB (↓50%)
─────────────────────────
总计:     1.2MB → 420KB (↓65%)
```

### 加载性能

```
首次访问:  3.0s → 1.0s (↓66%)
重复访问:  2.5s → 0.3s (↓88%)
移动网络:  5.0s → 1.5s (↓70%)
```

### 搜索引擎友好

```
Lighthouse: 60 → 85 (+42%)
PageSpeed:  提升 30-40%
SEO:        提升 20-30%
```

---

## 常见问题

### Q1: sharp 安装失败

**解决**:
```bash
# Windows
npm install --build-from-source sharp

# Linux
sudo apt-get install build-essential
npm install sharp

# macOS
brew install pkg-config cairo libpng
npm install sharp
```

### Q2: WebP 浏览器兼容性

**解决**: 使用 `<picture>` 标签提供回退:
```html
<picture>
  <source srcset="image.webp" type="image/webp">
  <img src="image.png" alt="fallback">
</picture>
```

兼容性: WebP 支持率 > 95%

### Q3: 生产环境部署

**Nginx**:
```bash
sudo cp /path/to/nginx.conf /etc/nginx/sites-available/
sudo nginx -t
sudo systemctl reload nginx
```

**GitHub Pages**: 无需配置，Gzip 自动启用

---

## 后续优化

- [ ] 实施 HTTP/2 Server Push
- [ ] 添加字体预加载
- [ ] 使用 CDN 加速
- [ ] 启用 Brotli 压缩
- [ ] 添加关键 CSS 提取

---

**文档版本**: 1.0  
**完成时间**: 2024-10-29  
**预期收益**: 传输体积 ↓65%, 加载时间 ↓70%

