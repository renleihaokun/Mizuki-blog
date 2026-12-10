# 内容迁移指南

目标是把文章、特殊页面、数据和图片迁到独立内容仓库，同时保持现有文章 URL 不变。

## 迁移前

- 提交或暂存主仓库所有改动。
- 备份 `src/content/`、`src/data/` 和 `public/images/`。
- 在 GitHub、GitLab 或其它 Git 服务创建内容仓库。
- 确认 Node.js 满足 `>=22.23.4`，pnpm 版本为 `10.22.0`。

## 步骤

### 1. 创建内容仓库

按 [内容仓库结构](./CONTENT_REPOSITORY.md) 建立：

```text
posts/
spec/
data/
images/
```

### 2. 复制内容

```powershell
Copy-Item -Recurse src\content\posts\* ..\your-content\posts\
Copy-Item -Recurse src\content\spec\* ..\your-content\spec\
Copy-Item -Recurse src\data\* ..\your-content\data\
Copy-Item -Recurse public\images\* ..\your-content\images\
```

提交并推送内容仓库。

### 3. 配置主仓库

创建 `.env`：

```dotenv
ENABLE_CONTENT_SYNC=true
CONTENT_REPO_URL=https://github.com/your-name/your-content.git
CONTENT_DIR=./content
SYNC_CONTENT_ALLOW_STALE=0
```

运行：

```powershell
pnpm sync-content
```

### 4. 验证

```powershell
pnpm check
pnpm dev
pnpm build
pnpm verify
```

检查文章、图片、特殊页面、分类、标签和归档是否正常。

### 5. 清理主仓库内容

只有确认从内容仓库同步成功后才执行。保留目录结构，并以实际需要为准删除已迁移文件。

## 日常更新

1. 在内容仓库编辑、提交并推送。
2. 在主仓库运行 `pnpm sync-content`。
3. 检查变更并按需提交主仓库中的生成/同步结果。

内容同步不会自动提交 Git。

## 回滚

将 `ENABLE_CONTENT_SYNC=false`，并从备份或内容仓库恢复主仓库内容。

## 常见问题

- 缺少仓库地址：开启同步后必须设置 `CONTENT_REPO_URL`。
- 远程更新失败：默认失败；仅在本地调试时允许 `SYNC_CONTENT_ALLOW_STALE=1`。
- Windows 符号链接不可用：脚本会回退为目录复制。
- 不要使用 Git Submodule 流程；当前实现是独立仓库加同步脚本。

## 相关文档

- [内容分离指南](./CONTENT_SEPARATION.md)
- [内容仓库结构](./CONTENT_REPOSITORY.md)
- [部署指南](./DEPLOYMENT.md)
