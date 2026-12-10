后端维护与验收（2026-12-05）

运行环境统一为 Node.js 24。`npm ci` 按锁文件安装依赖。游戏进度继续保存在浏览器，后端仅管理站点访问认证、静态资源和本机 Gemini 转发。

1. **已实现的认证行为**

   会话必须通过对象类型、版本、用户 ID、令牌长度及时间字段校验。旧的无版本合法记录仍可读取，新记录写入版本 1。损坏记录拒绝认证。成员复查返回 401/403/404 等明确失效结果时撤销会话；超时、429、5xx 或异常响应时保留尚未过期的会话，但当前请求返回 503，恢复核验成功后才放行。

   临时故障的冷却时间写入共享会话，同一会话的并发请求合并复查。429 读取 Retry-After/retry_after，冷却限制在 1～300 秒；其他暂时故障默认 5 秒。会话总有效期仍最多一小时，复查不会延长到期时间。

   登录限流为每 IP 每分钟 60 次、每浏览器每分钟 5 次。浏览器标识由 HttpOnly Cookie 保存；IP 限流同时约束清除 Cookie 的请求。该限流是访问保护，不将浏览器标识作为登录凭证。

2. **Node 与 Vercel 入口**

   本地预览：`npm start`。本地认证：`npm run start:auth`，读取被 Git 忽略的 `.env.discord`。公开 Node 站点先运行 `npm run build:vercel`，默认从 `dist/vercel` 服务静态文件，也可用 STATIC_ROOT 指向一个已验收的发布目录。只监听 127.0.0.1，由反向代理终止 HTTPS。

   可信代理使用 TRUSTED_PROXY_IPS 指定精确 IP，例如 `127.0.0.1,::1`。只有连接来自可信代理时才解析 X-Forwarded-For，并从右往左排除可信代理节点。代理必须覆盖外部传入的该头；不信任 X-Forwarded-Host/Proto。Vercel 使用平台 ipAddress()，忽略 Node 的代理名单。无法识别地址时登录返回 503，不把所有人归入 unknown。

   Node 默认使用单进程内存会话，重启后需重新登录；配置完整的 UPSTASH_REDIS_REST_URL 和 UPSTASH_REDIS_REST_TOKEN 后使用共享存储。Vercel 必须使用共享存储。命名空间由站点 origin、应用 ID、社区 ID 组成；正式站和测试站隔离。

   Redis 会话读取使用 EVAL 包装 GET，不使用可能读取副本的普通 GET 或 EVAL_RO。OAuth state 以 Lua 比较并删除；刷新使用租约锁；会话更新使用 XX/KEEPTTL，不能重建已退出的会话。单条 Redis 请求最多 3.5 秒，复查预算 20 秒、释放锁最多另 1 秒，租约 30 秒，认证请求总预算 25 秒。存储故障拒绝访问。

3. **资源与转发**

   所有条件请求和范围请求都先经过认证。HTML、认证和错误响应 no-store；受保护资源 private, no-cache，使用 ETag/Last-Modified 重新验证。Vercel 同时关闭共享 CDN 缓存，避免覆盖私有策略。退出后新请求不会通过 304 绕过认证；已经下载的浏览器内容无法远程收回。

   Node 使用流读取大文件，支持单段视频范围、后缀范围、HEAD、If-Range 日期及 416。弱 ETag 不接受为 If-Range 强验证器。多段范围返回整个表示。补全视频/字体 MIME。压缩按权重协商，q=0 不使用；压缩异步执行，结果缓存最多 32 MiB，单文件最多 4 MiB，同时压缩最多 4 项，避免无界内存和同步压缩阻塞。

   本机 Gemini 转发固定指向 localhost:8080，公网入口禁用。默认上传 15 秒、首包 30 秒、流空闲 60 秒、总时长 600 秒，最大请求体 2 MiB、并发 4。可通过示例配置中的 RELAY_* 调整。上传、流读取、客户端断开和超时都会清理请求及上游连接；不自动重发生成请求。

4. **日志与本地验证**

   BACKEND_LOG_LEVEL 默认为 errors；设为 info 输出请求编号、路由类别、状态、耗时、Redis 命令数、成员复查/锁等待、压缩缓存命中和 Node RSS/连接数。日志不记录完整 URL、Cookie、访问令牌、授权码、IP、模型请求正文或上游原始异常。请求响应带 X-Request-ID，可关联日志。Node 收到 SIGTERM/SIGINT 后停止接收新连接，最多等待 10 秒关闭剩余连接。

   `npm run test:backend`：认证、Redis 模拟、协议和转发回归。

   `npm test`：完整项目测试。

   `npm run bench:backend`：隔离回环服务器上的 200 次请求、10 并发资源传输基线。授权为合成成功结果，未包含真实 Discord/Redis/公网延迟，不能据此推断在线用户容量。

   `npm run check:release`：检查引用和前后端运行文件是否纳入 Git；未跟踪的必需文件会导致检查失败。它不会暂存、提交或推送文件。

   `npm run build:vercel`：生成发布目录，不上线。GitHub Actions 执行完整测试、发布审计与构建；只有 workflow_dispatch 手动触发的 Redis 验收任务会读取专用测试密钥，缺失时明确失败。

5. **真实 Redis 验收**

   在独立测试数据库配置 REDIS_TEST_REST_URL 与 REDIS_TEST_REST_TOKEN，可保存到被忽略的 `.env.backend-test`。运行 `node --env-file=.env.backend-test --test tests/integration/redis.integration.cjs`。

   验收使用随机测试命名空间和合成用户，测试 state 单次消费、跨实例退出、退出与刷新并发、过期及锁异常释放。显式清理合成会话；剩余限流/state/锁记录具有短 TTL。不读取玩家存档，不使用生产 Redis 环境变量，不执行 FLUSHDB。未提供专用配置时显示 SKIP，不能视为真实服务验收通过。

6. **Preview 验收与上线**

   用 PREVIEW_ORIGIN 配置固定 HTTPS 测试域名，运行 `node --env-file=.env.backend-test tools/check-preview.cjs`。默认只验证匿名页面、脚本、视频均被拦截。可通过 PREVIEW_SESSION_COOKIE 提供专用测试会话，追加验证资源缓存重验证和视频范围读取。Cookie 仅写在忽略提交的本地配置中，不能放进聊天、源码或 CI 输出。

   脚本不执行用户登录或退出。仍需在浏览器完成真实成员登录、非成员拒绝、退出后原资源被拒绝、页面加载和存档正常等验收。实际平台缓存头、Cookie 和路由覆盖必须在 Preview 上确认。没有 Preview 配置时不自动创建云资源或发布到生产。

   上线前先保存当前已验收发布版本和配置，确认发布审计通过；在 Preview 验收后再切换正式版本。回滚时恢复同一版本的后端代码与静态发布目录，保留原 origin 和会话命名空间；不要只回滚某个认证模块。若会话版本发生不兼容升级，应明确让旧会话重新登录。

参考依据：

- https://upstash.com/docs/redis/features/consistency
- https://upstash.com/docs/redis/sdks/ts/commands/scripts/eval_ro
- https://vercel.com/docs/routing-middleware
- https://vercel.com/docs/functions/runtimes/node-js/node-js-versions
- https://docs.discord.com/developers/topics/rate-limits
- https://www.rfc-editor.org/rfc/rfc9110.html
