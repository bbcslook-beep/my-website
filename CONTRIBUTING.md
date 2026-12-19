# 维护与贡献

本仓库是基于 Fuwari 定制的 ChronoHex 博客。站点内容和个人定制均可在这里提交；通用主题改进如需贡献给上游，应另行遵循上游的贡献流程。

## 开发流程

1. 从最新 `main` 创建工作分支，每个 PR 聚焦一项改动。环境升级、视觉迁移和上游功能引入分别处理。
2. 使用 `.nvmrc` 指定的 Node.js，以及 `package.json` 的 `packageManager` 指定的 pnpm。安装与启动步骤见 [README](README.md)。
3. 修改后执行相应检查，提交信息尽量使用 `feat:`、`fix:`、`docs:`、`chore:` 等 Conventional Commits 前缀。
4. 推送分支并提交 PR，说明改动原因、验证结果和已知限制。界面变更附桌面端和移动端截图，并检查明暗主题。
5. 检查 GitHub Actions 和部署预览通过后再合并。合并到 `main` 会触发 Cloudflare Pages、Vercel 和服务器正式部署。

## 提交前验证

源码、配置或依赖变更可按以下顺序验证。首次运行浏览器测试时，可用 `pnpm exec playwright install --only-shell chromium` 安装无头 Chromium。Windows 上的 [Playwright 配置](playwright.config.mjs) 会优先使用默认路径下的 Chrome，也可通过 `PLAYWRIGHT_CHANNEL` 指定浏览器通道。

```bash
pnpm install --frozen-lockfile
pnpm lint:ci
pnpm check
pnpm test:security
pnpm build
pnpm test:build
pnpm test:browser
```

`pnpm lint:ci` 只做检查。需要自动格式化时再运行 `pnpm format`，提交前检查差异。纯文档变更可核对内容、相对链接和命令，PR 的自动检查仍会执行。

`pnpm build` 生成静态页面、分享图和 Pagefind 索引。检查搜索时用 `pnpm preview` 查看最新构建。`pnpm test:build` 读取 `dist/`，检查内链、RSS、搜索结果、专题导航、年鉴和分享图等。`pnpm test:browser` 会自行在 `127.0.0.1:4386` 启动预览，运行 [tests/browser/](tests/browser/) 中的桌面与手机视口测试。测试会拦截外部请求，线上服务仍需另外核对。

[PR 检查](.github/workflows/build.yml)和 [main 分支服务器部署](.github/workflows/deploy.yml)都调用 [Verify blog](.github/actions/verify/action.yml)。调整自动验证步骤时，修改这个共用入口。

依赖变更应同步提交 `pnpm-lock.yaml` 并检查 `pnpm audit`。兼容覆盖的原因记录在[环境升级说明](docs/environment-upgrade-2026-10.md)，后续审计结果见 [Tailwind 4 迁移说明](docs/tailwind-4-migration.md)。

## 内容和兼容性

- 文章位于 `src/content/posts/`，站点配置位于 `src/config.ts`，内容集合定义位于 `src/content.config.ts`。
- 专题文章用 `series.id` 关联 [seriesInfo](src/constants/series.ts)，用专题内唯一的正整数 `series.order` 排序。新增章节时核对专题目录和前后节链接。字段示例见[中文使用说明](docs/README.zh-CN.md)。
- `tests/fixtures/published-routes.json` 保存已发布 URL。新增文章无需删除原有记录；删除或调整已有 URL 时，需明确处理重定向并同步检查清单。
- 合并前核对预览中的文章、封面、RSS 和搜索。外部评论、统计和图片服务需要联网验证。
- 上游 PR 先评估与本仓库定制功能的兼容性，再单独引入和验证。
