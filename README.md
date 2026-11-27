# PhotoBlock

`mkrro.com` 摄影师作品集网站。前端保留原有 React UI，后端使用
Cloudflare Workers、D1 和阿里云 OSS。

## 当前状态

- React 页面、暗房夜金视觉和交互动效保持不变。
- 首页、关于、合作和个人资料从 D1 动态读取。
- 管理后台支持作品、系列、分类、轮播图和动态文案管理。
- 图片上传至阿里云 OSS，并通过 `/media/*` 或自定义媒体域名访问。
- 管理接口支持 Cloudflare Access 与 HttpOnly Cookie 两种鉴权方式。
- Worker 提供 `/sitemap.xml`、`/robots.txt` 和安全响应头。
- 入场、页面切换和点击分别使用独立音频策略，并支持全局静音。

## Cloudflare 本地启动

1. 安装项目依赖：

   ```powershell
   pnpm install --frozen-lockfile
   ```

2. 创建 Cloudflare 资源：

   ```powershell
   pnpm exec wrangler d1 create photoblock
   ```

3. 把 D1 返回的 `database_id` 写入 `wrangler.jsonc`。

4. 创建本地配置并填写阿里云 OSS RAM 凭证：

   ```powershell
   Copy-Item .dev.vars.example .dev.vars
   ```

   本地开发使用 `.dev.vars` 中的 `ALIYUN_OSS_*` 配置。
   AccessKey 只使用 RAM 子账号，不要提交到仓库。

5. 初始化本地 D1 并启动：

   ```powershell
   pnpm run build:cf
   pnpm run cf:migrate:local
   pnpm run cf:dev
   ```

健康检查地址为 `http://localhost:8787/api/health`。

音频资源位于 `client/public/audio/`：

- `gallery-intro.mp3`：入场氛围音，并截取前段用于页面切换。
- `shutter.mp3`：所有用户点击的快门声。

浏览器可能因自动播放策略拦截首次入场音；用户首次交互后，点击和页面切换音效可正常播放。

管理页地址是 `http://localhost:8787/admin`。首次登录使用 `.dev.vars` 中的
`ADMIN_BOOTSTRAP_USERNAME` 和 `ADMIN_BOOTSTRAP_PASSWORD`。
第一次成功登录后会创建 PBKDF2 密码哈希，之后不再依赖初始密码。

## 部署

**生产环境实际运行在阿里云 ECS**（`nginx` → `node dist/aliyun/server.mjs`，
SQLite 位于 `/srv/photoblock/shared/photoblock.sqlite`）。
`scripts/aliyun-server.ts` 把 `worker/index.ts` 挂到一个 Node HTTP 适配器上，
用 `node:sqlite` 顶替 D1 绑定，因此 Cloudflare Worker 与线上跑的是同一份业务代码。

```powershell
pnpm run build:aliyun   # 构建 dist/client + dist/aliyun/server.mjs
```

产物同步到服务器后重启进程（沿用现有的 systemd / 进程守护方式）：

```text
DB_PATH=/srv/photoblock/shared/photoblock.sqlite
PORT=8787
```

数据库结构变更通过 `migrations/*.sql` 手工执行：

```powershell
# 本地
pnpm run cf:migrate:local

# 线上（先备份，再执行新的迁移文件）
node scripts/init-sqlite.mjs
```

新增迁移 `0002_login_rate_limit.sql`（登录限流表）。限流逻辑在表缺失时会自动放行并打日志，
所以「先发代码、后跑迁移」也不会把后台锁死。

Cloudflare Workers 作为备选部署目标仍然可用：

```powershell
pnpm run build:cf
pnpm run cf:migrate:remote
pnpm run cf:deploy
```

Cloudflare Workers Builds 建议配置：

```text
安装命令：pnpm install --frozen-lockfile
构建命令：pnpm run build:cf
部署命令：pnpm exec wrangler deploy
```

生产密钥通过 Wrangler 配置，不要写进仓库：

```powershell
pnpm exec wrangler secret put ADMIN_BOOTSTRAP_PASSWORD
pnpm exec wrangler secret put VIEW_HASH_SECRET
pnpm exec wrangler secret put CF_ACCESS_AUD
pnpm exec wrangler secret put CF_ACCESS_TEAM_DOMAIN
pnpm exec wrangler secret put ALIYUN_OSS_ACCESS_KEY_ID
pnpm exec wrangler secret put ALIYUN_OSS_ACCESS_KEY_SECRET
```

## Cloudflare Access

域名接入 Cloudflare 后，创建两个 Self-hosted Access 应用：

- `mkrro.com/admin*`
- `mkrro.com/api/admin/*`

只允许作者本人邮箱访问。游客访问首页、作品页和公开 API
时不会被要求登录。

`CF_ACCESS_AUD` 为 Access 应用的 Audience Tag；
`CF_ACCESS_TEAM_DOMAIN` 为 Cloudflare Zero Trust 团队域名。
未配置 Access 时，后台仍可使用安全的账号密码登录。

上线前必须完成：

- 把 `wrangler.jsonc` 中的占位 D1 ID 替换为真实 ID。
- 在阿里云 OSS 中配置 CORS、RAM 子账号和私有 Bucket。
- CDN 配置完成后，将 `MEDIA_BASE_URL` 改为
  `https://media.mkrro.com`。
- 在 Cloudflare 控制台配置 `/admin` 与 `/api/admin/*` 的 Access 策略。
- 首次登录后上传正式作品与个人资料。

## 安全

不要提交 `.env`、`.dev.vars` 或 Cloudflare API Token。
旧后端管理员密码通过 `ADMIN_BOOTSTRAP_PASSWORD` 环境变量初始化，
不再创建固定默认密码。
<!-- chore: trigger Cloudflare build -->
