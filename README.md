# This is renleihaokun's Humble Blog

 > The documentation for [Mizuki][mizuki] is already extremely easy to follow. Please DO NOT clone this repository for direct deployment—this is NOT a template!!! **It is strictly forbidden to deploy this with my personal information (ICP filing number, avatar, blog posts, copyrighted real-life photos) retained!**

On the way of decorating, also on the way of learning
Modified from [Mizuki][mizuki], powered by [Astro][astro]
This repository has backups on [Gitee][1] and [GitLab][2] with the same name; the main repository is on [GitHub][3]

🌏 **README Language:**
[**English**](./README.md) / [**日本語**](./README.ja.md) / [**中文繁體**](./README.tw.md)

---

### Site Navigation

To handle various network environments, this site is deployed on multiple mirror lines:

| Line Name | Platform | Link | Features |
| :--- | :--- | :--- | :--- |
| **Official Main** | Tencent Cloud | [blog.haokun.me](https://blog.haokun.me) | Best for CN, fastest speed |
| **CN Backup** | Alibaba Cloud | [esa.blog.haokun.me](https://esa.blog.haokun.me) | Same speed as EO |
| **Overseas Mirror** | Cloudflare | [cf.blog.haokun.me](https://cf.blog.haokun.me) | Global acceleration |
| **Random Backup 1** | Vercel | [vercel.blog.haokun.me](https://vercel.blog.haokun.me) | Purely for backup |
| **Random Backup 2** | Netlify | [netlify.blog.haokun.me](https://netlify.blog.haokun.me) | Reached quota before I used it |
| **Random Backup 3** | Render | [render.blog.haokun.me](https://render.blog.haokun.me) | Who are you? |

---

### Customization List

Compared to the original template, this repository includes the following deep customizations:

- **Auto Theme:** Automatic switching between light and dark themes.
- **Line Switching:** Line switching component.
- **Network Check:** "Check your network" component.
- **Footprints:** Specialized footprints display page.

---

## Development and maintenance

Requirements: Node.js `>=22.23.4`, pnpm `10.22.0`.

```powershell
pnpm install --frozen-lockfile
pnpm dev
```

Before submitting changes:

```powershell
pnpm check
pnpm lint
pnpm check:docs
pnpm check:styles
pnpm test-font-compression
pnpm build
pnpm verify
```

Performance is a local manual check: `pnpm perf:lighthouse`. Content sync is opt-in with `ENABLE_CONTENT_SYNC=true`.

See [CONTRIBUTING.md](./CONTRIBUTING.md), [SECURITY.md](./SECURITY.md), [documentation](./docs/README.md), and [license notice](./NOTICE.md).

## License

The repository modifications and tooling are Apache-2.0. The upstream template license is preserved in [LICENSE.MIT](./LICENSE.MIT). Personal articles, photos and identity information are not relicensed. See [NOTICE.md](./NOTICE.md).

## Community

- [Issues](https://github.com/renleihaokun/Mizuki-blog/issues)
- [Friend links](https://github.com/renleihaokun/Mizuki-blog/tree/master/src/data/friends)

[mizuki]: https://github.com/matsuzaka-yuki/Mizuki
[astro]: https://github.com/withastro/astro
[1]: https://gitee.com/renleihaokun/Mizuki-blog
[2]: https://gitlab.com/renleihaokun/Mizuki-blog
[3]: https://github.com/renleihaokun/Mizuki-blog
