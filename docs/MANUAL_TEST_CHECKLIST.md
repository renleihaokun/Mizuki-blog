# 人工测试清单

自动检查覆盖 Astro 检查、ESLint、文档事实、CSS 债务、构建产物和字体压缩。Lighthouse 与真实交互需要手动验证；不宣称自动 Lighthouse 已通过。

## 基线

```powershell
pnpm check
pnpm lint
pnpm check:docs
pnpm check:styles
pnpm test-font-compression
pnpm build
pnpm verify
```

构建输出的页面数和 sitemap 数以当次命令为准，不在本文硬编码；最近一次构建为 70 页、48 条 sitemap。

## 测试环境

```powershell
pnpm build
pnpm preview --port 4322
```

站内搜索依赖 Pagefind，开发模式不会提供与生产一致的索引。

## 1. 核心交互

- 首页、文章、归档、分类、标签页面可访问。
- 导航、搜索、主题切换、侧栏布局切换正常。
- 站内跳转后评论、代码块、目录、悬浮控件仍然工作。
- 移动端侧栏和抽屉可用。

## 2. 内容与图片

- 文章封面、正文图片和相册图片正常加载。
- 友链、时间线、日记、笔记等已开启页面正常。
- 已关闭功能页按当前实现返回首页、显示占位或保持可访问，不出现 404。

## 3. 镜像与线路切换

- 8 条线路全部显示。
- 延迟徽章可重测。
- IPv6-only 线路在纯 IPv4 网络显示「需 IPv6」并支持点击重试，有 IPv6 时正常测速。
- 切换线路后保留当前路径。

## 4. SEO 产物

构建后检查：

```powershell
Get-Content dist\robots.txt
Get-Content dist\sitemap-0.xml
Select-String -Path dist\bettercf\index.html -Pattern 'canonical|og:image'
```

- canonical 指向主站且页面自指。
- 非权威重复页面不进入 sitemap。
- `sitemap` 无重复 URL。
- `pnpm verify` 通过。

## 5. 性能与无障碍

```powershell
pnpm perf:lighthouse
```

然后在真实浏览器中检查：

- Tab 焦点可见。
- 可访问名与可见文本一致。
- 图片有合理尺寸，避免明显布局跳动。
- 评论和第三方脚本失败时页面主体仍可用。

Lighthouse 只在本地手动执行，不宣称自动通过。

## 6. 跨设备

- 桌面 Chrome / Edge。
- 手机真机。
- 微信内置浏览器。
- 有 IPv6 与无 IPv6 网络各一次。

## 7. 内容同步

- 默认 `ENABLE_CONTENT_SYNC=false` 时不访问远程。
- 开启但缺少 `CONTENT_REPO_URL` 时失败。
- 远程失败默认失败。
- 显式 `SYNC_CONTENT_ALLOW_STALE=1` 时才允许旧内容。
