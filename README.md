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

2. 首次为新项目配置 D1 时，创建数据库。已有部署使用现有数据库：

   ```powershell
   pnpm exec wrangler d1 create photoblock
   ```

3. 核对 `wrangler.jsonc` 中 `DB` 绑定的 `database_id` 与目标数据库一致。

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

## 找回后台密码

后台只有一个管理员账号，所以不提供「忘记密码」自助重置链接。
登录页的「忘记密码？」会显示账号已绑定的脱敏联系方式，真正的重置在服务器上执行：

```powershell
# 在项目目录执行，DB_PATH 与服务使用的数据库一致（默认 /srv/photoblock/shared/photoblock.sqlite）
$env:DB_PATH = '/srv/photoblock/shared/photoblock.sqlite'
pnpm run admin:reset
```

Linux 上也可以一行执行：

```bash
DB_PATH=/srv/photoblock/shared/photoblock.sqlite pnpm run admin:reset
```

脚本会提示输入两遍新密码（至少 12 个字符，输入时不回显），也可以用
`--password` 参数或 `ADMIN_NEW_PASSWORD` 环境变量免交互传入。
存在多个管理员账号时用 `--username` 指定目标账号。
重置会同时删除该账号的全部后台会话，旧密码和旧的登录状态立即失效，改完不需要重启服务。

### 绑定邮箱和电话

登录后台后进入「站点设置 → 管理员账号」，可以填写绑定邮箱和绑定电话（可留空表示不绑定），
保存时需要输入原密码。绑定后登录页的「忘记密码？」会显示脱敏后的联系方式，
例如 `s***@luye.photo`、`861****1234`，用来确认这是哪个账号，不暴露完整信息。

联系方式存放在独立的 `admin_contacts` 表（`migrations/0004_admin_contacts.sql`），
与密码表分离；查询只返回脱敏值，完整信息不通过任何公开接口输出。
部署到新环境时先应用迁移：

```powershell
node scripts/init-local-db.mjs <数据库路径>
```

## Cloudflare 生产部署

`mkrro.com` 使用 Cloudflare Workers。Worker 的 `DB` 绑定连接 D1 数据库 `photoblock`。
运行以下命令构建前端，应用待执行的远程 D1 迁移并发布 Worker。迁移失败时，发布会停止。

```powershell
pnpm run build:cf
pnpm run cf:deploy
```

Cloudflare Workers Builds 建议配置：

```text
安装命令：pnpm install --frozen-lockfile
构建命令：pnpm run build:cf
生产部署命令：pnpm run cf:deploy
```

构建使用的 Cloudflare 令牌需要目标数据库的 D1 编辑权限。

前台注册或登录返回 500 时，在生产 Worker 的 Bindings 中找到 `DB` 指向的数据库，
进入 D1 Console 检查访客账号表和会话表：

```sql
SELECT name FROM sqlite_schema
WHERE type = 'table' AND name IN ('site_users', 'site_sessions')
ORDER BY name;
```

如果缺表，在该数据库的 Console 执行 [0003_site_users.sql](migrations/0003_site_users.sql)
中的两条建表和两条建索引语句，再次运行查询，应返回两张表。已有表和数据会保留。
已登录 Wrangler 的环境也可直接运行 `pnpm run cf:migrate:remote`，应用并登记待执行的迁移。

生产密钥通过 Wrangler 配置，不要写进仓库：

```powershell
pnpm exec wrangler secret put ADMIN_BOOTSTRAP_PASSWORD
pnpm exec wrangler secret put VIEW_HASH_SECRET
pnpm exec wrangler secret put CF_ACCESS_AUD
pnpm exec wrangler secret put CF_ACCESS_TEAM_DOMAIN
pnpm exec wrangler secret put ALIYUN_OSS_ACCESS_KEY_ID
pnpm exec wrangler secret put ALIYUN_OSS_ACCESS_KEY_SECRET
```

## 可选部署到阿里云 ECS

使用 `pnpm run build:aliyun` 构建前端与 Node 适配器。将产物同步到 ECS，
为服务配置 `DB_PATH` 和 `PORT`（默认 8787）。备份现有 SQLite 后，在包含
`migrations/` 的项目目录运行 `node scripts/init-local-db.mjs <DB_PATH>`，再启动
`node dist/aliyun/server.mjs`。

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

- 核对生产 Worker 的 `DB` 绑定与 `wrangler.jsonc` 指向同一 D1 数据库。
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
