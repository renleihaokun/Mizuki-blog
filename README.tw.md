# 這是困的小破部落格  

 > [Mizuki][mizuki]的文檔已經是“輪椅級”的了，不要來克隆我這個倉庫直接部署，這個倉庫不是模板！！！。**嚴禁保留我的個人資訊（備案號、頭像、博文、版權實拍圖片）直接部署！**

在裝修的路上，也在學習的路上  
魔改自[Mizuki][mizuki]，由[Astro][astro]驅動  
本倉庫在[Gitee][1]和[GitLab][2]有同名備份，主倉庫在[GitHub][3]  

🌏 **README 語言:**
[**English**](./README.md) / [**日本語**](./README.ja.md) / [**中文繁體**](./README.tw.md)

---

### 站點導航  

為了應對奇奇怪怪的網絡環境，本站部署了多個鏡像線路：

| 線路名稱 | 部署平台 | 訪問鏈接 | 特點 |
| :--- | :--- | :--- | :--- |
| **官方主站** | 騰訊雲 | [blog.haokun.me](https://blog.haokun.me) | 國內首選，速度最快 |
| **國內備份** | 阿里云 | [esa.blog.haokun.me](https://esa.blog.haokun.me) | 和EO差不多速度 |  
| **海外鏡像** | Cloudflare | [cf.blog.haokun.me](https://cf.blog.haokun.me) | 全球加速 |
| **湊數的一** | Vercel | [vercel.blog.haokun.me](https://vercel.blog.haokun.me) | 純備用 |
| **湊數的二** | Netlify | [netlify.blog.haokun.me](https://netlify.blog.haokun.me) | 備用自己先超限額了 |
| **湊數的三** | Render | [render.blog.haokun.me](https://render.blog.haokun.me) | 你誰 |

---

### 魔改清單

相對於原始模板，本倉庫包含以下深度定制化功能：

- **自動主題：** 自動切換亮色暗色主題。
- **線路切換：** 線路切換組件。
- **網絡檢查：** 看看你的網組件。
- **行旅拾光：** 特色足跡展示頁。

---

## 社群

- [Issues](https://github.com/renleihaokun/Mizuki-blog/issues)
- [提交友鏈](https://github.com/renleihaokun/Mizuki-blog/tree/master/src/data/friends)

## 開發與維護

需求：Node.js `>=22.23.4`、pnpm `10.22.0`。

```powershell
pnpm install --frozen-lockfile
pnpm dev
```

提交變更前：

```powershell
pnpm check
pnpm lint
pnpm check:docs
pnpm check:styles
pnpm test-font-compression
pnpm build
pnpm verify
```

Lighthouse 是透過 `pnpm perf:lighthouse` 手動在本機執行。內容同步只有明確設定 `ENABLE_CONTENT_SYNC=true` 才會啟用。

參見：[CONTRIBUTING.md](./CONTRIBUTING.md)、[SECURITY.md](./SECURITY.md)、[文件索引](./docs/README.md)、[授權說明](./NOTICE.md)。

## 授權

本倉庫的修改與工具採用 Apache-2.0。上游模板的 MIT 授權保存在 [LICENSE.MIT](./LICENSE.MIT)。個人文章、照片與身份資訊不另行授權。詳見 [NOTICE.md](./NOTICE.md)。

[mizuki]: https://github.com/matsuzaka-yuki/Mizuki
[astro]: https://github.com/withastro/astro
[1]: https://gitee.com/renleihaokun/Mizuki-blog
[2]: https://gitlab.com/renleihaokun/Mizuki-blog
[3]: https://github.com/renleihaokun/Mizuki-blog
