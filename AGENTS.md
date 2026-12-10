# Repository Working Agreement

This file is shared by maintainers and coding agents.

## Source of truth

- Commands come from `package.json`; do not document unverified scripts.
- Current architecture lives in `docs/rule/`.
- Future architecture lives in `docs/ARCHITECTURE_BLUEPRINT.md`.
- Quality debt is frozen in `quality-baseline.json`.

## Required checks

```powershell
pnpm check
pnpm lint
pnpm check:docs
pnpm check:styles
pnpm build
pnpm verify
pnpm test-font-compression
```

Use `pnpm lint:fix` only when intentionally changing source files.

## Constraints

- Do not add `!important`; reduce the per-file baseline over time.
- Do not restore raw `tsc` checks; `astro check` is the type/template gate.
- Lighthouse is a local manual check via `pnpm perf:lighthouse`.
- Content sync is opt-in through `ENABLE_CONTENT_SYNC=true`.
- Do not commit personal content, photos, secrets, or the existing `$null` file.
