# CocoPi Portal 部署说明

项目版本：1.0.22

适用环境：Ubuntu 22.04/24.04 或其他 Debian 系 Linux 服务器。

本次交付范围：

- 部署前端静态页面
- 部署 Node.js AI 代理
- 配置 Nginx 反向代理、gzip 和静态资源缓存
- 使用 HTTPS 支持浏览器 WebUSB
- 无线 SSH 连接本次不纳入部署验收范围；后续需要服务端能够访问设备的私有 IPv4 地址后再配置

## 1. 前置条件

服务器需要安装：

- Node.js 20 LTS 或更高版本
- npm
- Nginx
- unzip

检查命令：

```bash
node -v
npm -v
nginx -v
unzip -v
```

建议 Node.js 安装在 `/usr/bin/node`。如果使用 nvm，请将 systemd 服务中的 `ExecStart` 改成实际的 Node.js 绝对路径。

服务器端口要求：

- 对浏览器开放 `80` 和 `443`
- Node.js 的 `8787` 端口只监听本机，不要对公网开放

## 2. 解压项目

以下命令假设压缩包中的顶层目录名为 `cocopi-portal`。

```bash
sudo mkdir -p /opt
sudo unzip /tmp/cocopi-portal-deploy.zip -d /opt
sudo chown -R root:root /opt/cocopi-portal
```

创建 Node.js 服务运行用户：

```bash
sudo useradd --system --home /opt/cocopi-portal --shell /usr/sbin/nologin cocopi 2>/dev/null || true
sudo chown -R cocopi:cocopi /opt/cocopi-portal
sudo mkdir -p /opt/cocopi-portal/logs
sudo chown -R cocopi:cocopi /opt/cocopi-portal/logs
```

## 3. 安装生产依赖

压缩包已经包含构建后的 `dist/`，服务器只运行 Node.js 代理时不需要重新构建前端。

```bash
cd /opt/cocopi-portal
sudo -u cocopi npm ci --omit=dev
```

如果需要重新构建前端，则安装全部依赖并执行构建：

```bash
cd /opt/cocopi-portal
sudo -u cocopi npm ci
sudo -u cocopi npm run build
sudo -u cocopi npm test
```

## 4. 配置环境变量

压缩包不包含本地 `.env.local` 和 AI 密钥。部署负责人需要单独、安全地获取 `AI_API_KEY`，不要通过公开聊天群或普通邮件明文发送。

```bash
cd /opt/cocopi-portal
sudo -u cocopi cp .env.example .env.local
sudo -u cocopi nano .env.local
sudo chmod 600 .env.local
```

生产配置示例：

```dotenv
AI_BASE_URL=https://onehub.cocorobo.cn/v1
AI_API_KEY=替换为实际服务端密钥
AI_MODEL=deepseek-chat
AI_PROXY_HOST=127.0.0.1
AI_PROXY_PORT=8787
AI_TRUST_PROXY=1

# 应用广场
APP_SQUARE_ADMIN_TOKEN=替换为随机长令牌
APP_SQUARE_DATABASE_URL=postgresql://user:password@host:5432/database
# 本地文件模式可省略 APP_SQUARE_DATABASE_URL，数据默认写入 .data/app-square.json
# APP_SQUARE_DATA_FILE=/opt/cocopi-portal/.data/app-square.json
# APP_SQUARE_AUTO_APPROVE_SAFE=0

# 无线 SSH 本次不配置时可以不填
COCOPI_SSH_USER=root
# COCOPI_SSH_PASSWORD=替换为设备密码
```

注意事项：

- 不要使用 `VITE_AI_API_KEY` 等前端变量保存密钥。
- 修改 `.env.local` 后必须重启 `cocopi-portal` 服务。
- `.env.local` 权限应为 `600`，不要提交到 Git 或重新打包进交付文件。
- `APP_SQUARE_ADMIN_TOKEN` 应使用至少 32 字节随机值，例如 `openssl rand -hex 32`。
- 正式公网部署建议使用 PostgreSQL；如果用自托管 JSON 文件模式，应定期备份 `.data/app-square.json`。

应用广场管理员入口：

```text
https://cocopi.your-school.edu.cn/#square-admin
```

匿名用户不需要账号。所有新项目默认进入待审核队列，管理员批准后才会公开。Vercel 部署不能使用本地文件模式，必须配置 `APP_SQUARE_DATABASE_URL`。
连接 PostgreSQL 后，服务端会在首次请求时自动创建 `app_square_projects` 表和索引；数据库账号需要具备建表权限。

## 5. 启动 Node.js 服务

创建 systemd 服务：

```bash
sudo tee /etc/systemd/system/cocopi-portal.service >/dev/null <<'EOF'
[Unit]
Description=CocoPi Portal API
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=cocopi
Group=cocopi
WorkingDirectory=/opt/cocopi-portal
Environment=NODE_ENV=production
ExecStart=/usr/bin/node /opt/cocopi-portal/server/index.js
Restart=always
RestartSec=3
TimeoutStopSec=20

[Install]
WantedBy=multi-user.target
EOF
```

如果 `which node` 不是 `/usr/bin/node`，请修改上面的 `ExecStart`。

启动并设置开机自启：

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now cocopi-portal
sudo systemctl status cocopi-portal --no-pager
```

检查 Node.js 服务：

```bash
curl http://127.0.0.1:8787/api/ai/health
```

预期返回：

```json
{"ok":true,"service":"cocopi-ai-proxy"}
```

查看日志：

```bash
sudo journalctl -u cocopi-portal -f
```

## 6. 部署 Nginx 静态文件

部署前端文件：

```bash
sudo mkdir -p /var/www/cocopi-portal/dist
sudo mkdir -p /var/www/cocopi-portal/downloads
sudo cp -a /opt/cocopi-portal/dist/. /var/www/cocopi-portal/dist/
sudo chown -R www-data:www-data /var/www/cocopi-portal
```

安装 HTTP 配置：

```bash
sudo cp /opt/cocopi-portal/nginx.conf /etc/nginx/sites-available/cocopi-portal.conf
sudo nano /etc/nginx/sites-available/cocopi-portal.conf
sudo ln -sfn /etc/nginx/sites-available/cocopi-portal.conf /etc/nginx/sites-enabled/cocopi-portal.conf
sudo nginx -t
sudo systemctl reload nginx
```

需要将配置中的：

```nginx
server_name cocopi.your-school.edu.cn;
```

改成实际域名或服务器 IP。

如果默认站点占用了请求，可以禁用默认站点：

```bash
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl reload nginx
```

## 7. 配置 HTTPS

WebUSB 要求安全上下文。正式使用有线 USB 连接时，必须使用 HTTPS 或浏览器认可的 localhost。

使用项目提供的 HTTPS 模板：

```bash
sudo cp /opt/cocopi-portal/nginx.https.conf.example /etc/nginx/sites-available/cocopi-portal.conf
sudo nano /etc/nginx/sites-available/cocopi-portal.conf
```

至少修改：

- `server_name`
- `ssl_certificate`
- `ssl_certificate_key`

如果证书尚未申请，可以在域名解析完成后使用 Certbot：

```bash
sudo apt update
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d cocopi.your-school.edu.cn
sudo nginx -t
sudo systemctl reload nginx
```

安装 HTTPS 配置后检查：

```bash
curl -I https://cocopi.your-school.edu.cn/
curl https://cocopi.your-school.edu.cn/api/ai/health
```

## 8. 防火墙

如果服务器使用 UFW：

```bash
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw status
```

不要开放 `8787`：

```text
浏览器 -> Nginx -> 127.0.0.1:8787
```

## 9. 本次验收项

1. 首页可通过 HTTPS 域名打开。
2. `https://域名/api/ai/health` 返回 `ok: true`。
3. 中文、繁体中文、English 可以切换。
4. 3D 硬件展示和仿真工作台可以正常加载。
5. 积木编辑器可以打开、保存和导出。
6. 配置正确的 AI 密钥后，AI 代码生成可用。
7. 如测试有线设备，使用 Chrome 或 Edge，并通过 HTTPS 访问后连接 CocoPi。
8. 无线 SSH 本次不作为验收项，除非部署服务器与设备处于可互通的私有网络。
9. 匿名提交应用后进入待审核状态，管理员批准后可在 `#square` 查看和载入积木区。

## 10. 更新部署

只更新前端：

```bash
cd /opt/cocopi-portal
sudo -u cocopi npm run build
sudo cp -a dist/. /var/www/cocopi-portal/dist/
sudo chown -R www-data:www-data /var/www/cocopi-portal
sudo systemctl reload nginx
```

更新服务端代码或环境变量：

```bash
cd /opt/cocopi-portal
sudo -u cocopi npm ci --omit=dev
sudo systemctl restart cocopi-portal
sudo journalctl -u cocopi-portal -n 100 --no-pager
```

## 11. 常见问题

页面打不开：

- 检查 `sudo nginx -t`
- 检查 `sudo systemctl status nginx`
- 检查 `/var/www/cocopi-portal/dist/index.html` 是否存在

AI 请求失败：

- 检查 `.env.local`
- 检查 `sudo systemctl status cocopi-portal`
- 检查 `curl http://127.0.0.1:8787/api/ai/health`
- 检查服务器能否访问 `AI_BASE_URL`

浏览器看不到 WebUSB：

- 确认使用 Chrome 或 Edge
- 确认页面是 HTTPS，不能直接使用服务器 IP 的 HTTP 页面
- 确认 USB-C 数据线支持数据传输，并在设备上允许调试

无线 SSH 连接失败：

- 本次不纳入验收范围
- 只有 Node.js 服务端能够访问设备的私有 IPv4 和 `22` 端口时才可使用
- 云服务器通常无法直接访问学校局域网内的 `192.168.x.x`，需要内网部署、VPN 或安全隧道
