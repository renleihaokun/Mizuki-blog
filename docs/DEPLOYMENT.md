# 部署指南

## 当前拓扑

同一份静态产物分发到多个域名：

| 域名 | 平台 | 定位 |
| --- | --- | --- |
| `blog.haokun.me` | 腾讯云 EdgeOne | 主站 |
| `esa.blog.haokun.me` | 阿里云 ESA | 国内备用 |
| `cf.blog.haokun.me` | Cloudflare | 全球镜像 |
| `6.blog.haokun.me` | 自部署 | 纯 IPv6 线路（仅 AAAA） |
| `vercel.blog.haokun.me` | Vercel | 备份与构建源 |
| `netlify.blog.haokun.me` | Netlify | 备份 |
| `render.blog.haokun.me` | Render | 备份 |

页面中的 canonical 使用 `src/config.ts` 的 `siteConfig.siteURL`。镜像站点不应把自己声明为 canonical。

## 运行环境

- Node.js `>=22.23.4`
- pnpm `10.22.0`
- 安装：`pnpm install --frozen-lockfile`
- 构建：`pnpm build`
- 产物校验：`pnpm verify`

## 站点地址

修改 `src/config.ts`：

```ts
export const siteConfig: SiteConfig = {
  siteURL: "https://your-domain.com/",
  // ...
};
```

不要到 `astro.config.mjs` 中寻找站点地址配置。

## 内容同步

默认不访问远程内容。需要独立内容仓库时配置：

```dotenv
ENABLE_CONTENT_SYNC=true
CONTENT_REPO_URL=https://github.com/your-name/your-content.git
SYNC_CONTENT_ALLOW_STALE=0
```

`prebuild` 会自动执行同步。缺少仓库地址或同步失败时，构建默认失败。

## 各平台

### Vercel

- Framework Preset：Astro
- Install Command：`pnpm install --frozen-lockfile`
- Build Command：`pnpm build`
- Node.js：22.23.4 或 24.x
- 如启用内容分离，在项目环境变量中设置上节三个变量。

### Netlify

- Build command：`pnpm build`
- Publish directory：`dist`
- 环境中明确设置 Node `22.23.4` 或更高，pnpm `10.22.0`。

示例 `netlify.toml`：

```toml
[build]
  command = "pnpm build"
  publish = "dist"

[build.environment]
  NODE_VERSION = "22.23.4"
  PNPM_VERSION = "10.22.0"
```

### Cloudflare Pages

- Build command：`pnpm build`
- Output directory：`dist`
- 固定 Node 22.23.4 与 pnpm 10.22.0。
- 若使用内容同步，配置 `ENABLE_CONTENT_SYNC`、`CONTENT_REPO_URL` 和仓库认证。

### GitHub Pages

当前仓库没有 GitHub Pages 部署工作流，也不使用 `pages` 分支。GitHub Actions 负责检查、构建校验和 `oci2` 自动部署；Vercel 仍是现有托管平台构建源之一。

### oci2 自动部署

`master` 推送或手动触发 `Build and Check` 工作流时，GitHub Actions 会先执行检查、部署助手测试、ESLint、字体压缩测试、构建、产物校验、文档和样式检查。Node 22 任务把 `dist/` 打成 `mizuki-dist.tar.gz`；全部门禁通过后，`deploy-oci2` 任务才把压缩包和 SHA-256 推送到 `oci2`。

- `oci2` 不安装 Node、不执行构建，只运行 root 所有的发布助手。
- 工作流使用 `oci2-production` GitHub Environment，部署分支限制为 `master`，PR 和 fork 无法读取部署密钥。
- 发布协议固定为 `deploy <40位 commit SHA> <64位 SHA-256>`，压缩包通过 SSH 标准输入传入。
- 专用用户 `mizuki-deploy` 只有强制命令权限，不能打开 shell、PTY、端口转发或代理转发；sudo 仅允许调用 `/usr/local/sbin/mizuki-release install *`。
- 站点目录为 `/var/www/mizuki/releases/<版本>`，nginx 根目录指向 `/var/www/mizuki/current`；发布助手通过原子替换 `current` 切换版本，保留最近 5 个版本。
- 归档上限 512 MiB，解压上限 2 GiB；拒绝路径穿越、符号链接、设备文件和缺失入口文件。切换后执行 `nginx -t`、本机 IPv6 HTTPS 与 HTTP 301 冒烟检查，失败自动切回 `previous`。
- 发布日志写入 `/var/log/mizuki-deploy.log`，并由 logrotate 轮转。

一次性初始化脚本位于 `deploy/oci2/bootstrap_oci2.py`。管理员用现有 `ubuntu` SSH 登录后，以 root 身份安装发布助手、迁移当前站点并写入 GitHub Actions 公钥。发布助手测试可通过 `pnpm test:deploy` 运行。

GitHub Environment `oci2-production` 需要以下配置：

| 类型 | 名称 | 用途 |
| --- | --- | --- |
| Variable | `OCI2_DEPLOY_HOST` | 目标主机名 |
| Variable | `OCI2_DEPLOY_PORT` | SSH 端口 |
| Variable | `OCI2_DEPLOY_USER` | `mizuki-deploy` |
| Secret | `OCI2_DEPLOY_SSH_KEY` | GitHub Actions 专用私钥 |
| Secret | `OCI2_DEPLOY_KNOWN_HOSTS` | 固定后的目标主机公钥 |

手动回滚和状态查询：

```bash
sudo mizuki-release status
sudo mizuki-release rollback
```

密钥轮换时重新生成一对 Ed25519 密钥，用新公钥重新运行 `bootstrap_oci2.py`，再替换 `OCI2_DEPLOY_SSH_KEY` 和 `OCI2_DEPLOY_KNOWN_HOSTS`。旧公钥会在 bootstrap 写入新 `authorized_keys` 时失效；GitHub 部署密钥不能更新发布助手，发布助手的变更必须由管理员重新运行 bootstrap。

## 镜像仓库

本仓库默认分支是 `master`。Gitee 和 GitLab 镜像由 `.github/workflows/sync-to-gitee.yml` 和 `.github/workflows/sync-to-gitlab.yml` 每日执行。认证 token 只从仓库 Secret 读取，不写入 URL、日志或工作区凭据文件。

## 故障排查

### 环境变量看起来没有生效

仓库没有可直接检查环境变量的命令。请检查 `ENABLE_CONTENT_SYNC`、`CONTENT_REPO_URL` 与 `SYNC_CONTENT_ALLOW_STALE` 的实际值即可。

### 构建在内容同步阶段失败

- 确认 `CONTENT_REPO_URL` 已设置。
- 确认部署平台能访问内容仓库。
- 检查 token/SSH 权限。
- 仅本地调试时临时设置 `SYNC_CONTENT_ALLOW_STALE=1`。

### 构建成功但页面地址不对

检查 `src/config.ts` 的 `siteConfig.siteURL`，不要修改 `astro.config.mjs` 中的站点配置。

## 相关文档

- [内容分离指南](./CONTENT_SEPARATION.md)
- [自动构建触发](./AUTO_BUILD_TRIGGER.md)
- [人工测试清单](./MANUAL_TEST_CHECKLIST.md)
