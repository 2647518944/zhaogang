param([switch]$Rebuild)

# 本地一键启动：Node 适配层 + 前端 Vite。
# 用法：powershell -ExecutionPolicy Bypass -File scripts\dev-local.ps1 [-Rebuild]
#
# 说明：
# - 后端沿用生产同一份 worker 代码，通过 scripts/aliyun-server.ts 挂到 Node HTTP 上；
# - Node 22 需要 --experimental-sqlite 才能使用 node:sqlite，Node 24 起不需要；
# - 依赖安装请用 pnpm，本脚本只负责构建与启动。

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$node = (Get-Command node -ErrorAction Stop).Source
$nodeVersion = [version](& $node -p "process.versions.node").Trim()
$sqliteFlag = @()
if ($nodeVersion -lt [version]'23.0.0') {
  $sqliteFlag = @('--experimental-sqlite')
}

$dbPath = Join-Path $root 'tmp\photoblock.sqlite'
$mediaDir = Join-Path $root 'tmp\media'

if ($Rebuild -or -not (Test-Path 'dist/client/index.html')) {
  Write-Output '== 构建前端 (dist/client) =='
  & (Join-Path $root 'node_modules\.bin\vite.cmd') build --config vite.config.mts | Out-Host
}

if ($Rebuild -or -not (Test-Path 'dist/aliyun/server.mjs')) {
  Write-Output '== 构建后端 (dist/aliyun/server.mjs) =='
  & (Join-Path $root 'node_modules\.bin\esbuild.cmd') scripts/aliyun-server.ts `
    --bundle --platform=node --format=esm --target=node24 `
    --outfile=dist/aliyun/server.mjs | Out-Host
}

Write-Output '== 初始化本地 SQLite =='
& $node $sqliteFlag scripts/init-local-db.mjs $dbPath | Out-Host

Write-Output '== 启动后端 (127.0.0.1:8787) =='
$env:DB_PATH = $dbPath
$env:MEDIA_DIR = $mediaDir
$env:PORT = '8787'
$env:PUBLIC_SITE_URL = 'http://localhost:8787'
$backendArgs = $sqliteFlag + @(
  '--env-file=.dev.vars'
  'dist/aliyun/server.mjs'
)
Start-Process -FilePath $node -WorkingDirectory $root -WindowStyle Hidden `
  -ArgumentList $backendArgs

Write-Output '== 启动前端 (localhost:5173) =='
$frontendArgs = @(
  'node_modules\vite\bin\vite.js'
  '--config'
  'vite.config.mts'
  '--port'
  '5173'
  '--strictPort'
)
Start-Process -FilePath $node -WorkingDirectory $root -WindowStyle Hidden `
  -ArgumentList $frontendArgs

Write-Output ''
Write-Output '站点：    http://localhost:5173'
Write-Output '健康检查：http://localhost:8787/api/health'
Write-Output '后台：    http://localhost:5173/admin（账号密码见 .dev.vars）'
