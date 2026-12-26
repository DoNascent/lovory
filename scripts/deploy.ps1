<#
.SYNOPSIS
  Lovory (爱物集屋) 一键本地构建 + SCP 上传 + SSH/PM2 部署脚本
.DESCRIPTION
  在本地完成前端与后端编译，打包成精简 tar.gz，通过本机 SSH 密钥 (别名 233)
  上传至 /www/wwwroot/lovory，自动切换 current 软链、使用 PM2 托管运行在 127.0.0.1:32959，
  并做健康检查。绝不提交或覆盖已有的生产 .env 与数据库。
.EXAMPLE
  pwsh -File scripts/deploy.ps1
  pwsh -File scripts/deploy.ps1 -SkipBuild
#>
param(
  [string]$SshHost = "233",
  [string]$RemoteRoot = "/www/wwwroot/lovory",
  [int]$Port = 32959,
  [switch]$SkipBuild
)

$ErrorActionPreference = "Stop"

$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
Push-Location $RepoRoot

try {
  $ReleaseId = "rel-" + (Get-Date -Format "yyyyMMdd-HHmmss")
  $LocalDir = Join-Path $RepoRoot ".local"
  $StageDir = Join-Path $LocalDir $ReleaseId
  $TarFile = Join-Path $LocalDir "$ReleaseId.tar.gz"

  Write-Host "==> [1/6] 准备发布版本: $ReleaseId (目标: ${SshHost}:${RemoteRoot})" -ForegroundColor Cyan

  if (-not $SkipBuild) {
    Write-Host "==> [2/6] 本地构建前端 (frontend) 与后端 (backend)..." -ForegroundColor Cyan
    Push-Location (Join-Path $RepoRoot "frontend")
    try {
      npm run build
      if ($LASTEXITCODE -ne 0) { throw "Frontend build failed" }
    } finally { Pop-Location }

    Push-Location (Join-Path $RepoRoot "backend")
    try {
      npm run build
      if ($LASTEXITCODE -ne 0) { throw "Backend build failed" }
    } finally { Pop-Location }
  } else {
    Write-Host "==> [2/6] 跳过本地编译 (-SkipBuild)" -ForegroundColor Yellow
  }

  Write-Host "==> [3/6] 打包精简发布产物..." -ForegroundColor Cyan
  New-Item -ItemType Directory -Force -Path $LocalDir | Out-Null
  if (Test-Path $StageDir) { Remove-Item -Recurse -Force $StageDir }
  New-Item -ItemType Directory -Force -Path (Join-Path $StageDir "frontend") | Out-Null
  New-Item -ItemType Directory -Force -Path (Join-Path $StageDir "backend") | Out-Null

  Copy-Item -Recurse -Force (Join-Path $RepoRoot "frontend/dist") (Join-Path $StageDir "frontend/dist")
  Copy-Item -Recurse -Force (Join-Path $RepoRoot "backend/dist") (Join-Path $StageDir "backend/dist")
  Copy-Item -Force (Join-Path $RepoRoot "backend/package.json") (Join-Path $StageDir "backend/package.json")
  Copy-Item -Force (Join-Path $RepoRoot "backend/package-lock.json") (Join-Path $StageDir "backend/package-lock.json")
  Copy-Item -Force (Join-Path $RepoRoot "backend/ecosystem.config.cjs") (Join-Path $StageDir "ecosystem.config.cjs")

  if (Test-Path $TarFile) { Remove-Item -Force $TarFile }
  tar -czf $TarFile -C $StageDir .
  if ($LASTEXITCODE -ne 0) { throw "tar packaging failed" }

  $TarMB = [math]::Round((Get-Item $TarFile).Length / 1MB, 2)
  Write-Host "    打包完成: $TarFile ($TarMB MB)" -ForegroundColor Green

  Write-Host "==> [4/6] 通过 SCP 上传至服务器 $SshHost ..." -ForegroundColor Cyan
  ssh -o ClearAllForwardings=yes $SshHost "mkdir -p $RemoteRoot/releases $RemoteRoot/shared/data"
  if ($LASTEXITCODE -ne 0) { throw "Remote mkdir failed" }

  scp -o ClearAllForwardings=yes $TarFile "${SshHost}:${RemoteRoot}/releases/${ReleaseId}.tar.gz"
  if ($LASTEXITCODE -ne 0) { throw "SCP upload failed" }

  Write-Host "==> [5/6] 服务器解压、安装生产依赖并切换 PM2 服务..." -ForegroundColor Cyan
  $RemoteScript = @"
set -euo pipefail
REL_DIR="$RemoteRoot/releases/$ReleaseId"
mkdir -p "`$REL_DIR"
tar -xzf "$RemoteRoot/releases/${ReleaseId}.tar.gz" -C "`$REL_DIR"
rm -f "$RemoteRoot/releases/${ReleaseId}.tar.gz"

cd "`$REL_DIR/backend"
npm ci --omit=dev --no-audit --no-fund

if [ ! -f "$RemoteRoot/shared/.env" ]; then
  echo "ERROR: $RemoteRoot/shared/.env 不存在，请先配置服务端 .env！" >&2
  exit 1
fi

ln -sfn "`$REL_DIR" "$RemoteRoot/current"
cd "$RemoteRoot/current"

if pm2 describe lovory >/dev/null 2>&1; then
  pm2 reload "$RemoteRoot/current/ecosystem.config.cjs" --update-env
else
  pm2 start "$RemoteRoot/current/ecosystem.config.cjs"
fi
pm2 save

# 保留最近 3 个发布版本，清理更旧版本
cd "$RemoteRoot/releases"
ls -1dt rel-* | tail -n +4 | xargs -r rm -rf
"@

  # Normalize to LF before piping to remote bash (avoid Windows CRLF breaking last-line args)
  $RemoteScriptLF = ($RemoteScript -replace "`r`n", "`n") -replace "`r", ""
  $RemoteScriptLF | ssh -o ClearAllForwardings=yes $SshHost "tr -d '\r' | bash -s"
  if ($LASTEXITCODE -ne 0) { throw "Remote deploy script failed" }

  Write-Host "==> [6/6] 验证线上端口 127.0.0.1:$Port 健康检查..." -ForegroundColor Cyan
  Start-Sleep -Seconds 2
  $HealthOutput = ssh -o ClearAllForwardings=yes $SshHost "curl -fsS http://127.0.0.1:$Port/api/health && echo '' && curl -fsSI http://127.0.0.1:$Port/ | head -n 1"
  if ($LASTEXITCODE -ne 0) { throw "Health check failed" }
  Write-Host $HealthOutput -ForegroundColor Green

  Write-Host ""
  Write-Host "DEPLOY_OK $ReleaseId -> http://127.0.0.1:$Port (PM2: lovory)" -ForegroundColor Green
} finally {
  Pop-Location
}
