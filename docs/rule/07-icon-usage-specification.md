# 图标使用规范

## 当前依赖

- `astro-icon` `^1.2.0`
- `@iconify/svelte` `^5.2.3`
- 依赖版本以 `package.json` 与锁文件为准。

## 使用方式

### Astro 常规图标

```astro
---
import { Icon } from "astro-icon/components";
---

<Icon name="material-symbols:arrow-back" class="text-base" />
```

### Astro 需要 loading / fallback

使用 `src/components/atoms/Icon/Icon.astro`，通过 `icon` 属性传入图标名。`src/components/misc/Icon.astro` 仅是兼容包装器。

### Svelte

```svelte
<script lang="ts">
  import Icon from "@iconify/svelte";
</script>

<Icon icon="material-symbols:pause" class="text-xl" />
```

## 原生 `iconify-icon`

业务页面不应新增原生 `<iconify-icon>`。当前 `src/components/atoms/Icon/Icon.astro` 和 `src/components/widgets/line-switch/LineSwitch.astro` 因为加载状态、Web Component 生命周期或已有集成而直接使用它；这些是现存例外。

## 图标集

优先使用 `material-symbols:`。当前依赖还包含 `fa7-brands`、`fa7-solid`、`fa7-regular`、`mdi`、`logos`、`simple-icons`。仓库没有 `eos-icons` 依赖，不应在文档或新代码中引用。

## 相关文件

- `src/components/atoms/Icon/Icon.astro`
- `src/components/atoms/Icon/types.ts`
- `src/components/misc/Icon.astro`
- `src/components/misc/IconifyLoader.astro`
- `src/utils/icon-loader.ts`
