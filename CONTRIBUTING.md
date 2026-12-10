# 贡献指南

## 环境

- Node.js `>=22.23.4`
- pnpm `10.22.0`
- 安装依赖：`pnpm install --frozen-lockfile`

## 工作流

1. 从 `master` 创建分支。
2. 修改代码或文档。
3. 本地通过检查。
4. 提交 Pull Request。

## 必须通过的检查

```powershell
pnpm check
pnpm lint
pnpm check:docs
pnpm check:styles
pnpm test-font-compression
pnpm build
pnpm verify
```

- ESLint 必须零错误，warning 不超过 93。
- 不新增 `!important`。
- 文档中只写真实存在的命令、路径和版本。
- 不恢复裸 `tsc` 或自动 Lighthouse 门禁。

## 内容与个人数据

本仓库是个人博客，不是可直接套用的模板。不要提交或重新分发作者的文章、照片、头像、备案号或其它个人信息。

## 许可

提交代码前阅读 [许可证说明](./NOTICE.md)。仓库修改整体按 Apache-2.0 分发，上游模板部分保留 MIT；个人创作内容不在代码许可范围内。

## 提交信息

建议使用 Conventional Commits：

```text
feat: add ...
fix: correct ...
docs: update ...
chore: maintain ...
```

每个 PR 应聚焦一个主题，并说明验证命令与结果。
