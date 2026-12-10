# Mizuki 文档索引

## 开始使用

- [项目主 README](../README.md)
- [日本語 README](../README.ja.md)
- [繁體中文 README](../README.tw.md)

## 内容与部署

- [内容分离指南](./CONTENT_SEPARATION.md)
- [内容仓库结构](./CONTENT_REPOSITORY.md)
- [内容迁移指南](./MIGRATION_GUIDE.md)
- [部署指南](./DEPLOYMENT.md)
- [自动构建触发](./AUTO_BUILD_TRIGGER.md)

## 开发与维护

- [开发规范索引](./rule/README.md)
- [架构蓝图](./ARCHITECTURE_BLUEPRINT.md)
- [质量基线](./QUALITY_BASELINE.md)
- [性能测试](./PERFORMANCE_MONITORING.md)
- [变更记录](../CHANGELOG.md)
- [人工测试清单](./MANUAL_TEST_CHECKLIST.md)
- [贡献指南](../CONTRIBUTING.md)
- [安全策略](../SECURITY.md)

## 常用检查

```powershell
pnpm check
pnpm lint
pnpm check:docs
pnpm check:styles
pnpm build
pnpm verify
pnpm test-font-compression
```

性能测试只在本地手动运行：`pnpm perf:lighthouse`。

## 目录

```text
docs/
├── README.md
├── ARCHITECTURE_BLUEPRINT.md
├── QUALITY_BASELINE.md
├── CONTENT_SEPARATION.md
├── CONTENT_REPOSITORY.md
├── MIGRATION_GUIDE.md
├── DEPLOYMENT.md
├── AUTO_BUILD_TRIGGER.md
├── PERFORMANCE_MONITORING.md
├── MANUAL_TEST_CHECKLIST.md
├── rule/
├── editor/
└── image/
```

## 需要帮助

- [本仓库 Issues](https://github.com/renleihaokun/Mizuki-blog/issues)
