# Changelog

## Unreleased

### Fixed

- 修复内容同步默认值、环境变量覆盖和文档漂移问题。

### Changed

- 统一使用 `astro check`，删除不可用的 `type-check`。
- `lint` 改为只检查，新增 `lint:fix`。
- 内容同步改为显式开启，远程失败默认中止；`.env` 不再覆盖已有环境变量。
- Lighthouse 改为本地手动运行，删除虚假的性能基线与回归门禁。
- 重写开发规范、内容、部署、性能与人工测试文档。
- 补齐贡献、安全、变更记录和许可说明。
- 加固 Gitee / GitLab 镜像认证。

### Added

- `pnpm check:docs`：文档命令、路径、锚点与版本事实检查。
- `pnpm check:styles`：按文件冻结 `!important` 债务。
- `quality-baseline.json`：ESLint 与 CSS 债务基线。
- `AGENTS.md`：共享协作规则。

### Removed

- 旧的性能基准脚本与命令。
- 旧的性能回归检查脚本与命令。
