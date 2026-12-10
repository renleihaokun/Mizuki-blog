# 内容更新后触发构建

内容仓库推送不会自动导致主站重新构建，除非主仓库或部署平台已经配置接收通知。

## 当前事实

- 主仓库默认分支为 `master`。
- 当前实际构建源是 Vercel。
- 仓库没有 GitHub Pages 部署工作流。
- Hooks 名称和接收端工作流必须由部署者自行配置。

## 方案一：Vercel Deploy Hook

1. 在 Vercel 项目设置中创建 Deploy Hook。
2. 将 Hook URL 保存为内容仓库的 Secret，例如 `VERCEL_DEPLOY_HOOK`。
3. 在内容仓库添加工作流，在内容仓库默认分支推送后调用 Hook。

示例：

```yaml
name: Trigger Vercel
on:
  push:
    branches: [master] # 改成内容仓库实际默认分支
jobs:
  trigger:
    runs-on: ubuntu-latest
    steps:
      - name: Call deploy hook
        env:
          HOOK: ${{ secrets.VERCEL_DEPLOY_HOOK }}
        run: curl --fail --silent --show-error -X POST "$HOOK"
```

## 方案二：GitHub repository_dispatch

如果主仓库确实存在接收 `repository_dispatch` 的工作流，内容仓库可使用 PAT 触发：

```yaml
name: Dispatch site build
on:
  push:
    branches: [master] # 改成内容仓库实际默认分支
jobs:
  dispatch:
    runs-on: ubuntu-latest
    steps:
      - name: Dispatch
        env:
          TOKEN: ${{ secrets.DISPATCH_TOKEN }}
        run: |
          curl --fail --silent --show-error \
            -X POST \
            -H "Accept: application/vnd.github+json" \
            -H "Authorization: Bearer $TOKEN" \
            "https://api.github.com/repos/OWNER/REPO/dispatches" \
            -d '{"event_type":"content-updated"}'
```

主仓库需要相应工作流：

```yaml
on:
  repository_dispatch:
    types: [content-updated]
```

仅在两边都配置完成后，这条链路才成立。

## 方案三：定时构建

在部署平台或内容仓库设置每日构建。优点是配置简单，缺点是更新有延迟且会产生额外构建。

## 安全

- Hook URL 和 PAT 放入 Secrets。
- 不把 token 拼接进 Git URL。
- 不在日志中打印 token 或长度。
- 使用最小权限和可撤销的凭据。

## 验证

1. 在内容仓库提交一次测试变更。
2. 查看内容仓库 Actions 是否成功。
3. 查看部署平台是否产生新构建。
4. 检查新部署中的文章是否更新。
