# 侧栏组件开发指南

侧栏统一通过 `src/components/layout/SidebarColumn.astro` 渲染。左右侧栏和抽屉共享同一个 `componentMap`。

## 接入步骤

1. 在 `src/types/config.ts` 的 `WidgetComponentType` 中加入类型。
2. 在 `src/config.ts` 的 `sidebarLayoutConfig` 中配置组件属性、位置和展示顺序。
3. 在 `src/components/layout/SidebarColumn.astro` 的统一 `componentMap` 中注册组件。
4. 如组件需要标题、折叠或统一样式，使用 `src/components/widgets/common/WidgetLayout.astro`。

## 当前已注册类型

`componentMap` 当前包含：

`profile`、`announcement`、`categories`、`tags`、`toc`、`card-toc`、`music-player`、`music-sidebar`、`site-stats`、`calendar`、`line-switch`、`network-check`。

## 不要这样做

- 不要在 `SideBar.astro` 和 `RightSideBar.astro` 中分别维护映射；实际入口是 `SidebarColumn`。
- 不要在未更新 `WidgetComponentType` 时直接写配置。
- 不要在 Svelte 客户端组件服务端渲染阶段访问 `window`。

## 排查顺序

1. 类型是否加入 `WidgetComponentType`。
2. `sidebarLayoutConfig` 是否包含该组件及正确位置。
3. `SidebarColumn.astro` 的统一 `componentMap` 是否注册。
4. 当前设备断点和 `showMobile/showTablet/showDesktop` 是否允许显示。
5. 组件自身的功能开关是否开启。

## 验证

```powershell
pnpm check
pnpm lint
pnpm build
```
