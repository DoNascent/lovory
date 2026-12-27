# Lovory 部署说明（SCP + SSH + PM2）

## 线上运行信息
- **服务器 SSH 别名**：`233`（具体 IP 配置于部署机本地 `~/.ssh/config`）
- **部署根目录**：`/www/wwwroot/lovory`
  - `current` → 当前生效发布版本的软链
  - `releases/rel-*` → 历史版本（自动保留最近 3 个）
  - `shared/.env` → 生产私密环境变量（`chmod 600`，不进 Git）
  - `shared/data/lovory.sqlite` → 持久化 SQLite 数据库（跨发布保留）
- **PM2 进程名**：`lovory`
- **本机监听端口**：`http://127.0.0.1:32959`（同时承载前端静态页面与 `/api/*` 接口）
- **绑定域名**：`https://aw.rcc320.com`（Nginx 反向代理至 `http://127.0.0.1:32959`）

## 一键发布命令
在仓库根目录运行 PowerShell：

```powershell
pwsh -File scripts/deploy.ps1
```

如果刚刚已经在本地编译过，可跳过编译直接打包上传：

```powershell
pwsh -File scripts/deploy.ps1 -SkipBuild
```

## 常用线上查看命令

```powershell
ssh -o ClearAllForwardings=yes 233 "pm2 status lovory && pm2 logs lovory --lines 30 --nostream"
ssh -o ClearAllForwardings=yes 233 "curl -s http://127.0.0.1:32959/api/health"
```
