# CSS 样式指南

## 基本原则

- 优先复用现有类、CSS 变量和 Tailwind 工具类。
- 新样式不得依赖新增 `!important`。
- 作用域样式优先于全局覆盖；全局样式必须有明确适用范围。
- 暗色主题使用现有 CSS 变量和主题机制。

## Tailwind v4 重要修饰符

重要修饰符应使用后缀：

```html
<div class="bg-white! text-black!">内容</div>
```

旧的前缀写法仅为迁移兼容保留，不应在新代码中使用。

## `!important` 债务

仓库现有 `!important` 是冻结的历史债务，逐文件记录在根目录的 [`quality-baseline.json`](../../quality-baseline.json)。当前总量为 488 处。

- 允许保留已有例外，但不得增加。
- `pnpm check:styles` 会按文件和总量检查。
- 减少债务后运行 `pnpm check:styles --update` 收紧基线。
- 覆盖第三方组件时先尝试作用域、提高选择器优先级和设计令牌；仍确有必要时，必须在提交说明中写明原因。

## 验证

```powershell
pnpm lint
pnpm check:styles
pnpm build
```
