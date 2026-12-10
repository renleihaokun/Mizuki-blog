# 组件架构现状

本文只描述当前实现。未来调整见 [架构蓝图](../ARCHITECTURE_BLUEPRINT.md)。

## 当前分层

- `src/components/atoms/`：通用基础组件，如 Button、Chip、Icon、Image、Link、Loader、Badge。
- 领域功能放在 `src/components/features/` 下的子目录，如 `posts/`、`toc/`、`notes/`、`albums/`、`auth/`。
- `src/components/organisms/`：全站壳层组件，如导航与页脚。
- `src/components/widgets/`：侧栏及其它独立小部件。
- `src/components/layout/`：共享布局组件，目录名当前为单数。
- `src/components/misc/`：兼容包装器、通用容器和暂未归类组件。
- `src/components/control/`、`comment/`、`common/`：当前仍存在的历史分类。

当前没有全局的 molecules 目录。`widgets/music-player/` 内部的 `atoms/molecules/organisms` 是该领域的局部结构。

## 组件边界

- 原子组件不含业务数据获取和页面路由逻辑。
- 领域组件应放进 `features/` 下的领域子目录，不要复制到多个顶层目录。
- 侧栏组件通过 `src/components/layout/SidebarColumn.astro` 的统一 `componentMap` 渲染。
- 所有组件 API 变更需同时更新引用方和对应规范。

## 检查

修改组件后至少运行：

```powershell
pnpm check
pnpm lint
pnpm build
```
