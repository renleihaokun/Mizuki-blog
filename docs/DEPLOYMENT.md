# 部署指南

## 当前拓扑

同一份静态产物分发到多个域名：

| 域名 | 平台 | 定位 |
| --- | --- | --- |
| `blog.haokun.me` | 腾讯云 EdgeOne | 主站 |
| `esa.blog.haokun.me` | 阿里云 ESA | 国内备用 |
| `cf.blog.haokun.me` | Cloudflare | 全球镜像 |
| `6.blog.haokun.me` | Cloudflare | 纯 IPv6 线路（仅 AAAA） |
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
- `cf.blog.haokun.me` 与 `6.blog.haokun.me` 绑定在同一个 Pages 项目上，由 Pages Git 集成自动构建部署。
- `6.blog.haokun.me` 在 DNS 中对中国大陆和境外线路返回纯 AAAA 的优选 CNAME（如 `ipv6.icanhazip.com`），默认线路保留指向 `*.pages.dev` 供 Cloudflare 验证与续签证书。

### GitHub Pages

当前仓库没有 GitHub Pages 部署工作流，也不使用 `pages` 分支。GitHub Actions 只做检查和构建校验；Vercel 与 Cloudflare Pages 从 Git 仓库各自构建。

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
