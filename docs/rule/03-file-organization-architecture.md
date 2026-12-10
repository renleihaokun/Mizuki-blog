# 文件组织现状

## 当前目录

```text
src/
├── components/       # UI 组件
├── content/          # 文章与特殊页面
├── data/             # 站点数据
├── layouts/          # 页面布局
├── pages/            # Astro 路由
├── styles/           # 全局样式
├── types/            # 共享类型
└── utils/            # 工具函数
```

组件目录中，`atoms/`、`features/`、`organisms/`、`widgets/`、`layout/`、`misc/` 以及历史分类 `common/`、`comment/`、`control/` 并存。当前没有全局 molecules 目录，也没有全局 layouts 目录。

## 命名与边界

- 新基础组件使用 PascalCase 文件名放入 `atoms/<Name>/`。
- 新领域组件放入 `features/` 下的领域子目录，不要按文件扩展名分目录。
- 侧栏组件目录使用 kebab-case，例如 `widgets/card-toc/`。
- `misc/` 是兼容与暂存区，不应继续堆积新的业务组件。

## 变更原则

- 不为目录整齐执行批量 `mv`。
- 每次移动都单独更新导入并运行 `pnpm check`、`pnpm build`。
- 目录调整方案与迁移阶段写入 [架构蓝图](../ARCHITECTURE_BLUEPRINT.md)。
