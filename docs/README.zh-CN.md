# ChronoHex 中文使用说明

本仓库是基于 [Fuwari](https://github.com/saicaca/fuwari) 定制的个人博客，线上地址为 [bbcslook.top](https://bbcslook.top)。当前环境使用 Astro 7、Svelte 5 和 Tailwind CSS 4。

## 安装与预览

使用 `.nvmrc` 指定的 Node.js 24 安全补丁版本和 `package.json` 指定的 pnpm 10.34.7，在仓库根目录执行：

```bash
npm install --global pnpm@10.34.7
pnpm install --frozen-lockfile
pnpm dev
```

运行 `pnpm dev` 后，在本机打开 [http://127.0.0.1:4321/](http://127.0.0.1:4321/)。如果端口被占用，以终端输出的端口为准。项目默认绑定 IPv4 回环地址，避免部分环境中 `localhost` 优先解析到 IPv6 导致连接失败。

`pnpm dev` 下搜索面板只显示提示。测试真实搜索时，先执行 `pnpm build` 生成 Pagefind 索引，再用 `pnpm preview` 打开构建产物。改完文章后要重新构建才能搜到更新。

按 `/` 或点导航栏的搜索图标，输入「随机背景图」或 `DHCP`。可以用 ↑、↓ 选择结果，Enter 打开，Esc 关闭。每批最多显示 8 条，点「显示更多结果」继续浏览。

完整克隆步骤、部署环境和维护流程见 [项目 README](../README.md) 与 [贡献指南](../CONTRIBUTING.md)。

## 站点与文章

- `src/config.ts`：站点标题、导航、头像、主题色等设置。
- `astro.config.mjs`：站点 URL、构建集成和 Markdown 处理。
- `src/content.config.ts`：文章与特殊页面的内容集合及字段定义。
- `src/content/posts/`：博客文章和随文资源。
- `src/content/spec/`：关于页等特殊内容。

创建文章：

```bash
pnpm new-post my-first-post
```

脚本会生成 `src/content/posts/my-first-post.md`。文章开头的 Frontmatter 示例：

```yaml
---
title: 我的第一篇文章
published: 2026-10-16
description: 文章摘要
image: ./cover.jpg
tags: [随笔]
category: 日常
draft: false
lang: zh_CN
---
```

封面可使用相对文章目录的路径。`draft: true` 用于草稿，发布前改为 `false`。`lang` 仅在文章语言需要单独指定时填写。

已有文章路径会影响公开 URL；移动或重命名文章前，应处理旧地址的重定向，并检查 `tests/fixtures/published-routes.json`。新增文章不应移除清单中的已有地址。

## 把文章加入专题

在文章开头的两个 `---` 之间加入可选的 `series` 字段。例如，给 HCIA 专题增加第八节时，可填入以下内容。

```yaml
series:
  id: hcia
  order: 8
```

`id` 取自 [src/constants/series.ts](../src/constants/series.ts) 的 `seriesInfo`，当前有 `hcia` 和 `linux`。`order` 是同一专题内唯一的正整数，重复会导致构建失败。目录和上一节、下一节按该值升序生成，文章可以放在不同目录中。

新增专题时，在 `seriesInfo` 中加入一个新键，例如 `docker`。参照已有条目填写 `name`、`description`、`icon` 和 `preparation`。准备篇可填文章 ID（如 `networklearning/environment-get-started`），没有准备篇就填 `null`。给至少一篇已发布文章设置对应的 `series.id` 和 `order` 后，构建会自动生成专题目录和 `/series/docker/`。

## 年鉴与分享图

- 从「专题」或页脚进入「写作年鉴」。年鉴按 `published` 汇总每年的文章数、字数和分类。点有颜色的日期可打开文章，同日有多篇时会跳转到当天的文章列表。
- 构建时根据标题、分类和发布日期为每篇文章生成 1200 × 630 的 PNG，供 Open Graph、Twitter Card 和文章结构化数据使用。比如 `/posts/guide/hcia-07-dhcp-telnet-lab/` 对应 `/share/posts/guide/hcia-07-dhcp-telnet-lab.png`。其他页面共用 `/share/site.png`。文章的 `image` 字段单独控制页面封面。

## 阅读与显示

- 在文章右下角点「目录」可跳到章节、调整字号和行距，或开启专注阅读。再次打开没读完的文章时，点「继续阅读」回到上次读到的最远位置。带章节锚点的链接优先定位到该章节。
- 专题页优先续读最近读过的未完成章节。进度、阅读设置和壁纸偏好保存在当前域名的浏览器本地存储中。清除站点数据会清除这些记录。
- 点顶部调色盘进入「壁纸」。「随机」随站内切页换图，同页跳转章节时保留原图。快速切页时，加载较慢的旧请求不会覆盖新图。「切页锁定」只在站内切页时保留当前图片，刷新后仍想看同一张图可设置固定的 HTTPS 图片地址。「省流」关闭壁纸请求。
- 图片加载后，点「赏图」或双击正文外的空白处查看清晰壁纸，点击画面或按 Esc 返回。
- 侧栏的「线路切换」会保留当前路径、查询参数和锚点。面板进入视口后才测速，测得的毫秒数是浏览器请求各站点 `/ping.txt` 的耗时。数值在当前标签页缓存 5 分钟，跨域请求无法确认 HTTP 状态。

## 常用命令

| 命令 | 用途 |
| --- | --- |
| `pnpm install --frozen-lockfile` | 按锁文件安装依赖 |
| `pnpm dev` | 启动本地开发服务器 |
| `pnpm check` | 检查 Astro 与类型错误 |
| `pnpm format` | 格式化源文件，会写入修改 |
| `pnpm lint:ci` | 检查代码质量，不写入修改 |
| `pnpm test:security` | 验证结构化数据和 GitHub 卡片的脚本输出安全 |
| `pnpm build` | 构建页面、分享图和搜索索引至 `dist/` |
| `pnpm test:build` | 检查已构建页面、内链、RSS、真实搜索、专题、年鉴、分享图和壁纸等 |
| `pnpm test:browser` | 在构建后自动启动预览，用 Playwright 测试桌面与手机视口 |
| `pnpm preview` | 预览已构建的网站 |
| `pnpm new-post <filename>` | 创建文章 |

首次运行浏览器测试的准备步骤和 CI 入口见[贡献指南](../CONTRIBUTING.md)。

## 当前维护范围

Tailwind CSS 4 通过官方 Vite 插件接入，主题配置与样式导入位于 `src/styles/tailwind.css`。支持 Safari 16.4、Chrome 111、Firefox 128 及以上版本。环境历史见 [2026-10 环境与依赖升级](environment-upgrade-2026-10.md)，最新样式迁移与审计结果见 [Tailwind 4 迁移说明](tailwind-4-migration.md)。上游 PR 引入另行处理。
