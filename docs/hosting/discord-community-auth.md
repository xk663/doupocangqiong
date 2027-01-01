# Discord 社区授权接入

## 已确认的规则与当前进度

整个独立前端需要 Discord 登录，并确认已加入类脑社区。目标服务器 ID 为用户提供的 `1134557553011998840`，不要求任何身份组；尚未完成社区成员筛选时需先完成筛选。这个 ID 已作为服务端默认配置，不从社区名称或邀请链接推测。

第一步已完成代码和本机真实联调：独立的授权发布入口、官方 OAuth2 回调、服务端成员查询和页面／资源拦截。用户创建的 Application ID 为 `1515373618694066176`，Secret 仅保存在忽略提交的本机 `.env.discord` 中。2026-10-31 已将 8090 开发预览切换为授权入口，真实授权完成后通过类脑成员核验并自动返回首页，原有浏览器进度可正常读取。当前没有发布到公网。

后续第二步是用户授权自己的服务器／频道作为备份目的地；现有 Webhook 备份暂时沿用。登录成功不会自动创建备份频道、上传存档或替换已保存的 Webhook。频道授权需要单独取得 `webhook.incoming`；当前登录入口仅申请 `identify guilds.members.read`。

## 启动入口

- `node tools/serve.cjs`：本机开发预览，无社区门禁。不要将这个入口或原始静态文件目录公开用于受保护站点。
- `node --env-file=.env.discord tools/serve-discord.cjs`：社区授权入口。应用配置缺失时拒绝启动，不退回匿名访问。

`tools/discord-gate.cjs` 在可信服务端处理 code、随机 state、浏览器绑定、HttpOnly 会话 Cookie；`tools/discord-access.cjs` 查询 Discord 官方 `GET /users/@me/guilds/{guild.id}/member`。确认当前用户身份后才建立会话，不信任前端 `discordConnected` 或本地存储标记。

未授权时，静态资源中仅允许通过 GET 或 HEAD 读取登录背景 `/assets/images/backgrounds/discord-moon.webp`（固定路径，不带查询参数）。游戏入口、脚本、其他图片及 Gemini 同源通道仍不放行。Node 登录后只允许 index.html、map.html 和 assets 资源，不公开 tools、tests、文档、根目录备份或隐藏文件。登录失败和取消会跳转到不含授权 code 的固定路径。登录页不引入第三方图片、脚本或字体；背景未加载时保留深色底和原生登录表单。2026-12-05 的会话恢复、限流、资源缓存和发布验收流程见[后端维护与验收](backend-operations.md)。

登录文档采用 `Referrer-Policy: same-origin`，避免 Chromium 原生表单因 `no-referrer` 将 POST Origin 变成 `null`。仍严格拒绝缺失、null 或异站 Origin；CSP 的 form-action 仅允许本站及 Discord 官方域名，以支持官方授权重定向。回调等重定向响应仍用 `no-referrer`。

回调失败会显示固定分类：会话校验、网络不可达／运行环境禁止联网、应用凭据、授权码或回调配置、Discord 服务异常等。终端诊断仅记录固定的事件名和原因枚举，不记录上游错误原文、响应体、Secret、code、Cookie 或访问令牌。如果浏览器可以打开 Discord 而 Node 返回 EACCES，需要检查启动 Node 的沙箱联网限制；浏览器与服务端的联网能力并不相同。

本机联调曾确认沙箱内 Node 请求 Discord 返回 EACCES；随后在允许联网的运行环境启动授权服务器并完成真实回调。诊断可包含固定的请求阶段（token/identity）及白名单网络错误码，不输出任意异常原文。临时网络失败时重新发起登录，旧授权码不能回放。

登录最长有效 7 天；若 Discord 返回的访问令牌有效期更短，则以令牌有效期为准。距上次核验满 5 分钟后，下次访问时重新核验成员资格，多资源并发请求共享同一次核验。复查不会延长登录期限。

Node 默认将会话及访问令牌保存在服务器内存，服务重启需重新登录；也可配置共享 Redis。Discord 临时故障时保留有效会话并返回 503，冷却后复查成功才恢复访问；资格丢失或令牌过期则撤销会话。已下载到浏览器的源码无法收回。`POST /auth/discord/logout` 要求同源 Origin；`GET /auth/discord/status` 返回登录状态和社区名称，失败时另含固定原因及必要的重试时间。

## 第一次配置（应用创建后进行）

1. 在 https://discord.com/developers/applications 创建自己的应用，记录 General Information → Application ID。
2. 在 OAuth2 页面登记准确的回调地址。本机沿用现有存档域名时为 `http://127.0.0.1:8090/auth/discord/callback`；使用 localhost 时配置和访问都应统一为 localhost。
3. 参考 `docs/hosting/discord-server.env.example` 在仓库根目录创建 `.env.discord`，填写应用 ID 和 Client Secret。这个文件已被 `.gitignore` 忽略，Secret 只保存在服务器，不写入 HTML、浏览器存储或聊天。
4. 完成真实联调时先停止占用相同端口的开发预览，再用授权入口启动。保持原来的协议、主机和端口，浏览器现有存档与预设仍保存在原位置；切换域名或端口前应先导出本地存档。

环境变量：

| 变量 | 含义 |
| --- | --- |
| DISCORD_CLIENT_ID | 自有应用的公开 Application ID，必填 |
| DISCORD_CLIENT_SECRET | 仅服务端保存的应用密钥，必填 |
| DISCORD_GUILD_ID | 默认 `1134557553011998840`，部署者可明确覆盖 |
| DISCORD_PUBLIC_ORIGIN | 默认 `http://127.0.0.1:8090`；正式部署为站点 HTTPS origin，不含路径 |
| PORT | Node 监听端口；HTTPS 站点默认 8090，由反向代理终止 TLS |

## 发布边界

所有受保护的页面、脚本和图片都必须经过 Node 服务端门禁。旧 GitHub Pages 站点和公开仓库的访问权限需要单独管理。

正式服务器部署使用 Node 授权入口。先运行 `node tools/release.cjs --require-tracked --build`，再把 `STATIC_ROOT` 指向生成的 `dist/release-*` 目录。授权服务器只监听 127.0.0.1，由反向代理终止 HTTPS，并保留与 `DISCORD_PUBLIC_ORIGIN` 一致的 Host。代理必须覆盖 X-Forwarded-For，并通过 TRUSTED_PROXY_IPS 登记其精确地址。多进程或多服务器部署配置共享 Redis，单进程可以使用内存会话。

上线前在目标服务器验收：

1. 退出登录后直接访问 `/`、`/map.html`、`/assets/js/tavern-core.js` 和地图图片，确认都返回 `401`，包括成员已经打开过的资源。
2. 用实际成员账号完成回调并进入游戏，确认页面、脚本和图片正常。测试非成员账号被拒绝，退出后直接访问资源再次被拒绝。
3. 在旧站导出一份完整备份，到新服务器的「存档」导入并读档，检查角色、聊天和地图进度。使用目标浏览器连一次已配置的远程模型，检查流式回复和停止生成。

公网授权站点禁用原来的 `localhost:8080` Gemini 通道，避免将发布服务器的本机模型服务暴露给用户；玩家仍可使用自己配置的 API。回调或登录不发送游戏存档、预设、API Key；Secret 和 Discord 用户访问令牌不会返回给前端。

## 验证

`npm run test:backend`

自动化测试使用模拟身份、令牌与 Discord 响应，覆盖回调伪造、重复使用、跨浏览器绑定、取消、权限不足、非成员拒绝、会话过期、退出、资格复查、故障恢复、损坏记录、静态文件与代理拦截，以及错误分类与凭据脱敏。2026-10-31 的真实浏览器授权记录属于此前版本，不代表本次修改已通过真实云端验收。本次验证范围见后端维护与验收文档及 2026-12-05 验证报告。

来源：
- https://github.com/discord/discord-api-docs/blob/main/developers/topics/oauth2.mdx
- https://github.com/discord/discord-api-docs/blob/main/developers/resources/user.mdx#get-current-user-guild-member
