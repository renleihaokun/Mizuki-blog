# 质量基线

质量基线记录在仓库根目录的 [`quality-baseline.json`](../quality-baseline.json)，冻结日期为 2026-12-09。CSS 债务可运行 `pnpm check:styles --update` 收紧。

## 当前债务

- ESLint：93 warnings / 0 errors。
- `!important`：488 处，分布在 28 个源文件。
- 未新增自动 Lighthouse 或性能基线门禁。

## 维护规则

- `pnpm lint` 只检查；自动修复使用 `pnpm lint:fix`。
- `pnpm check:styles` 按文件比较基线；新增 `!important` 或新增债务文件会失败。旧债务下降时只提示，不阻断。
- 债务下降后运行 `pnpm check:styles --update` 收紧基线。
- ESLint warning 下降后同步修改 CI 的 `--max-warnings` 与 `quality-baseline.json`。
- 不以提高阈值的方式让门禁变绿。
