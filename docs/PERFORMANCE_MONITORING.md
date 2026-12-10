# 性能测试

本项目没有自动 Lighthouse CI，也没有性能基线或回归门禁。性能测试是本地手动步骤。

## 运行

```powershell
pnpm build
pnpm perf:lighthouse
```

配置位于 `lighthouserc.json`。采集和断言配置存在，但当前不是 CI 门禁。测试页面为：

- `/`
- `/about/`
- `/bettercf/`

`pnpm perf:lighthouse` 会采集并断言，报告写入 `.lighthouseci/reports/`。整个 `.lighthouseci/` 已被 Git 忽略。

## 断言

配置中的分数与 Core Web Vitals 阈值只在本地执行时用于断言：

- Performance：警告低于 0.85
- Accessibility / Best Practices / SEO：错误低于 0.9
- FCP、LCP、CLS、TBT、Speed Index：超过目标时警告（TTI 仅为兼容配置）

这些结果不进入 GitHub Actions。不同机器、网络和浏览器版本会产生波动，因此不把本地结果当作 CI 门禁。

## 查看报告

```powershell
Get-ChildItem .lighthouseci
```

如只想直接使用 Lighthouse CLI：

```powershell
pnpm build
pnpm preview
pnpm lighthouse http://localhost:4321/
```

## 常见问题

### LHCI 无法连接

先确认端口 4321 未被占用。`pnpm preview` 默认使用该端口。

### Windows 下挂起或失败

停止残留的 Node/Chrome 进程后重试。必要时直接用 Chrome DevTools 的 Lighthouse 面板。

### 如何新增页面

编辑 `lighthouserc.json` 的 `collect.url` 数组。

### 是否存在 baseline

不存在。仓库不保留性能 baseline 文件，也没有自动性能回归门禁。
