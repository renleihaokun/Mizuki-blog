# 内容仓库结构

内容仓库是一个独立 Git 仓库。本仓库当前不使用 Git Submodule。

## 推荐结构

```text
your-content/
├── posts/
│   ├── article.md
│   └── article-with-images/
│       ├── index.md
│       └── cover.webp
├── spec/
│   ├── about.md
│   └── friends.md
├── data/
│   └── ...
├── images/
│   ├── posts/
│   └── albums/
└── README.md
```

## 创建仓库

```powershell
mkdir your-content
cd your-content
git init
mkdir posts, spec, data, images
git add .
git commit -m "Initial content"
git remote add origin https://github.com/your-name/your-content.git
git push -u origin HEAD
```

## 从主仓库迁出内容

先备份并确认工作区已提交，再复制：

```powershell
Copy-Item -Recurse src\content\posts\* ..\your-content\posts\
Copy-Item -Recurse src\content\spec\* ..\your-content\spec\
Copy-Item -Recurse src\data\* ..\your-content\data\
Copy-Item -Recurse public\images\* ..\your-content\images\
```

主仓库与内容仓库的目录映射由 `scripts/sync-content.js` 固定。

## 连接主仓库

在项目根目录创建 `.env`：

```dotenv
ENABLE_CONTENT_SYNC=true
CONTENT_REPO_URL=https://github.com/your-name/your-content.git
CONTENT_DIR=./content
SYNC_CONTENT_ALLOW_STALE=0
```

运行：

```powershell
pnpm sync-content
```

`content/` 是同步目录，已被 Git 忽略。

## 文章 Frontmatter

字段以 `src/content.config.ts` 为准。常用字段包括 `title`、`published`、`description`、`image`、`tags`、`category`、`draft`、`pinned` 和 `lang`。

## 图片

- 文章专用图片可与 `index.md` 放在同一目录。
- 全站复用图片放入 `images/`，同步后映射到 `public/images/`。
- 大文件建议在内容仓库使用 Git LFS，但主仓库侧仍会正常读取同步后的文件。

## 注意

- 不在内容仓库放应用代码。
- 不提交 `.env`、Token 或私钥。
- 同步脚本不会自动提交主仓库。
- 生产环境启用同步时必须显式提供仓库地址与认证。

## 相关文档

- [内容分离指南](./CONTENT_SEPARATION.md)
- [迁移指南](./MIGRATION_GUIDE.md)
- [部署指南](./DEPLOYMENT.md)
