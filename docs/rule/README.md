# 开发规范

这些文档只描述当前实现。未来架构与迁移触发条件见 [架构蓝图](../ARCHITECTURE_BLUEPRINT.md)。

1. [组件架构现状](./01-component-architecture.md)
2. [组件拆分指南](./02-component-split-guide.md)
3. [文件组织现状](./03-file-organization-architecture.md)
4. [CSS 样式指南](./04-css-style-guide.md)
5. [原子组件使用规范](./05-atom-component-usage.md)
6. [侧栏组件开发指南](./06-sidebar-widget-dev.md)
7. [图标使用规范](./07-icon-usage-specification.md)

## 维护规则

- 命令以 `package.json` 为准；文档事实由 `pnpm check:docs` 检查。
- 路径必须真实存在，并由 `pnpm check:docs` 校验。
- 当前架构写在本目录，未来架构写入蓝图。
- 质量债务基线见 [质量基线](../QUALITY_BASELINE.md)。

最后更新：2026-12-09。
