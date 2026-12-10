# 困の小さなブログ  

 > [Mizuki][mizuki] のドキュメントはすでに非常に分かりやすくなっています（「車椅子級」）。このリポジトリをクローンして直接デプロイしないでください。これはテンプレートではありません！！！ **私の個人情報（届出番号、アイコン、ブログ記事、著作権のある実写画像）を保持したまま直接デプロイすることは固く禁じます！**

改善の途上であり、学習の途上でもあります。  
[Mizuki][mizuki] を魔改造し、[Astro][astro] で駆動しています。  
このリポジトリは [Gitee][1] と [GitLab][2] に同名のバックアップがあり、メインリポジトリは [GitHub][3] にあります。  

🌏 **README 言語:**
[**English**](./README.md) / [**日本語**](./README.ja.md) / [**中文繁體**](./README.tw.md)

---

### サイトナビゲーション

様々なネットワーク環境に対応するため、本サイトは複数のミラーラインにデプロイされています：

| ライン名 | プラットフォーム | リンク | 特徴 |
| :--- | :--- | :--- | :--- |
| **公式メイン** | 騰訊雲 (Tencent Cloud) | [blog.haokun.me](https://blog.haokun.me) | 国内推奨、最速スピード |
| **国内バックアップ** | 阿里雲 (Alibaba Cloud) | [esa.blog.haokun.me](https://esa.blog.haokun.me) | EOとほぼ同等の速度 |  
| **海外ミラー** | Cloudflare | [cf.blog.haokun.me](https://cf.blog.haokun.me) | グローバル加速 |
| **数合わせ 1** | Vercel | [vercel.blog.haokun.me](https://vercel.blog.haokun.me) | 純粋なバックアップ |
| **数合わせ 2** | Netlify | [netlify.blog.haokun.me](https://netlify.blog.haokun.me) | 自分で使う前に制限に達した |
| **数合わせ 3** | Render | [render.blog.haokun.me](https://render.blog.haokun.me) | どちら様？ |

---

### 魔改造リスト

オリジナルのテンプレートと比較して、本リポジトリには以下の高度なカスタマイズ機能が含まれています：

- **自動テーマ：** ライト/ダークテーマの自動切り替え。
- **ライン切り替え：** ライン切り替えコンポーネント。
- **ネットワークチェック：** 「あなたのネットワークをチェック」コンポーネント。
- **行旅拾光：** 特設フットプリント（足跡）展示ページ。

---

## コミュニティ

- [Issues](https://github.com/renleihaokun/Mizuki-blog/issues)
- [友鏈の申請](https://github.com/renleihaokun/Mizuki-blog/tree/master/src/data/friends)

## 開発と保守

必要な環境：Node.js `>=22.23.4`、pnpm `10.22.0`。

```powershell
pnpm install --frozen-lockfile
pnpm dev
```

変更前の確認：

```powershell
pnpm check
pnpm lint
pnpm check:docs
pnpm check:styles
pnpm test-font-compression
pnpm build
pnpm verify
```

Lighthouse は `pnpm perf:lighthouse` によるローカル手動確認です。コンテンツ同期は `ENABLE_CONTENT_SYNC=true` を明示した場合のみ有効です。

詳細：[CONTRIBUTING.md](./CONTRIBUTING.md)、[SECURITY.md](./SECURITY.md)、[ドキュメント](./docs/README.md)、[ライセンス通知](./NOTICE.md)。

## ライセンス

本リポジトリの改修とツールは Apache-2.0 です。上流テンプレートの MIT ライセンスは [LICENSE.MIT](./LICENSE.MIT) に保持しています。個人の記事、写真、識別情報は再許諾されません。詳細は [NOTICE.md](./NOTICE.md) を参照してください。

[mizuki]: https://github.com/matsuzaka-yuki/Mizuki
[astro]: https://github.com/withastro/astro
[1]: https://gitee.com/renleihaokun/Mizuki-blog
[2]: https://gitlab.com/renleihaokun/Mizuki-blog
[3]: https://github.com/renleihaokun/Mizuki-blog
