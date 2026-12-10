# 原子组件使用规范

优先使用已存在的组件，避免在页面里复制相同结构。

## 现有基础组件

| 组件 | 当前路径 |
| --- | --- |
| Badge | `src/components/atoms/Badge/Badge.svelte` |
| Button | `src/components/atoms/Button/Button.astro` |
| Chip | `src/components/atoms/Chip/Chip.svelte` |
| Icon | `src/components/atoms/Icon/Icon.astro` |
| Image | `src/components/atoms/Image/Image.astro` |
| Link | `src/components/atoms/Link/Link.astro` |
| Loader | `src/components/atoms/Loader/Loader.astro` |

## 通用容器

`ListContainer` 与 `ListDivider` 当前是文件而不是目录：

- `src/components/misc/ListContainer.astro`
- `src/components/misc/ListDivider.astro`

`src/components/misc/Icon.astro` 是 `atoms/Icon` 的 deprecated 包装器，新代码应从 `@components/atoms/Icon` 导入。

## 选择流程

1. 先搜索 `src/components/atoms/` 和 `src/components/misc/`。
2. 再检查目标领域是否已有组合组件。
3. 同一结构出现两处以上真实重复时才考虑提取。
4. 新通用组件放入 `atoms/` 下对应组件目录，并补 `types.ts` 与导出。

## 检查清单

- 使用现有组件前确认 props 与当前版本一致。
- 不在 `misc/` 新建业务组件。
- 新代码不使用 deprecated 包装器。
- 运行 `pnpm check` 与 `pnpm lint`。
