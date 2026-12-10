# 内容分离指南

本项目支持两种内容模式。默认使用仓库内内容，只有显式开启时才访问独立内容仓库。

## 模式选择

| `ENABLE_CONTENT_SYNC` | 行为 |
| --- | --- |
| 未设置或 `false` | 使用当前仓库中的 `src/content/`、`src/data/` 和 `public/images/`，不访问远程 |
| `true` | 从 `CONTENT_REPO_URL` 指向的独立仓库同步 |

## 本地模式

默认无需配置：

```powershell
pnpm install
pnpm dev
```

`.env.example` 中的默认值为：

```dotenv
ENABLE_CONTENT_SYNC=false
```

## 独立仓库模式

创建 `.env`：

```dotenv
ENABLE_CONTENT_SYNC=true
CONTENT_REPO_URL=https://github.com/your-name/your-content.git
CONTENT_DIR=./content
SYNC_CONTENT_ALLOW_STALE=0
```

然后运行：

```powershell
pnpm sync-content
```

`predev` 和 `prebuild` 会执行同一个同步脚本。

## 严格失败与降级

- 开启同步但缺少 `CONTENT_REPO_URL`：同步失败。
- 克隆、拉取、检出或映射失败：同步失败。
- 内容目录存在但不是独立 Git 仓库根目录：跳过 Git 更新，只映射本地已有内容。
- 默认不会在远程失败后继续构建。
- 仅在本地临时调试时，可显式设置 `SYNC_CONTENT_ALLOW_STALE=1`，允许远程更新失败后继续使用已存在的内容目录。

## 同步内容

同步脚本读取内容仓库的以下目录：

| 内容仓库 | 主仓库目标 | 行为 |
| --- | --- | --- |
| `posts/` | `src/content/posts/` | 原子替换 |
| `spec/` | `src/content/spec/` | 原子替换 |
| `data/` | `src/data/` | 叠加复制 |
| `images/` | `public/images/` | 叠加复制 |

脚本只同步文件，不会执行 `git add` 或 `git commit`。

## 环境变量覆盖顺序

已有的进程环境变量优先。`.env` 只补充未定义的变量，不会覆盖 CI 或部署平台注入的值。

## 常见问题

### 同步被跳过

检查 `ENABLE_CONTENT_SYNC` 是否为 `true`。脚本只把字符串 `true` 视为启用。

### 开启后提示缺少仓库地址

补充 `CONTENT_REPO_URL`。公开仓库可使用 HTTPS，私有仓库按部署平台的认证方式配置。

### 远程失败但希望先本地启动

只在确认本地内容可用时设置 `SYNC_CONTENT_ALLOW_STALE=1`。正常构建和部署应保持默认严格失败。

### 如何回到本地模式

将 `ENABLE_CONTENT_SYNC` 改为 `false` 或移除该变量。

## 相关文档

- [内容仓库结构](./CONTENT_REPOSITORY.md)
- [迁移指南](./MIGRATION_GUIDE.md)
- [部署指南](./DEPLOYMENT.md)
- [自动构建触发](./AUTO_BUILD_TRIGGER.md)
