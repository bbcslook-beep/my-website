import { expect, test } from "@playwright/test";

const post = "/posts/guide/hcia-07-dhcp-telnet-lab/";
const progressKey = "chronohex:reading:v1";

test.use({
	viewport: { width: 390, height: 844 },
	hasTouch: true,
	colorScheme: "light",
	reducedMotion: "reduce",
});

test.beforeEach(async ({ page }) => {
	// Keep the real cross-origin message boundary without contacting Giscus or GitHub.
	await page.route("https://**/*", (route) => {
		switch (route.request().url()) {
			case "https://giscus.app/client.js":
				return route.fulfill({
					contentType: "application/javascript",
					headers: { "access-control-allow-origin": "*" },
					body: `(() => {
						const frame = document.createElement("iframe");
						frame.className = "giscus-frame";
						frame.style.cssText = "display:block;width:100%;height:160px;border:0";
						frame.src = "https://giscus.app/test-frame";
						document.querySelector(".giscus").append(frame);
					})();`,
				});
			case "https://giscus.app/test-frame":
				return route.fulfill({
					contentType: "text/html; charset=utf-8",
					body: `<!doctype html><html><body style="margin:0">
						<form style="display:flex;justify-content:flex-end;padding:8px">
							<button style="width:166px;height:44px">使用 GitHub 登录</button>
						</form>
						<script>
							window.addEventListener("message", ({data}) => {
								const theme = data?.giscus?.setConfig?.theme;
								if (theme) document.documentElement.dataset.theme = theme;
							});
						</script>
					</body></html>`,
				});
			default:
				return route.abort();
		}
	});
});

test("手机目录能定位章节，阅读设置可保存、重置并返回顶部", async ({ page }) => {
	await page.goto(post);
	await expect(page.locator("#toc-wrapper")).toBeHidden();
	const open = page.locator("#reading-open");
	const panel = page.locator("#reading-panel");
	await open.tap();
	await expect(panel).toBeVisible();
	const section = panel.getByRole("link", { name: /拓扑与地址规划/ });
	const hash = await section.getAttribute("href");
	await section.tap();
	await expect(panel).toBeHidden();
	await expect(page).toHaveURL((url) => decodeURIComponent(url.hash) === hash);
	await expect(
		page.locator(".markdown-content h2").filter({ hasText: "拓扑与地址规划" }),
	).toBeInViewport();
	await expect(page.locator("#back-to-top-btn")).toBeVisible();
	await page.locator("#back-to-top-btn").tap();
	await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);

	await open.tap();
	await panel.locator("#reading-focus").check();
	await panel.locator("#reading-size").press("ArrowRight");
	await panel.locator("#reading-spacing").press("ArrowRight");
	await expect(page.locator("#sidebar")).toBeHidden();
	await expect(page.locator(".markdown-content")).toHaveCSS(
		"font-size",
		"17px",
	);
	await expect(page.locator(".markdown-content")).toHaveCSS(
		"line-height",
		"30.6px",
	);
	await page.keyboard.press("Escape");
	await expect(open).toBeFocused();
	await page.goto(post);
	await expect(page.locator("html")).toHaveClass(/reading-focus/);
	await expect(page.locator(".markdown-content")).toHaveCSS(
		"font-size",
		"17px",
	);
	await open.tap();
	await panel.getByRole("button", { name: "恢复默认" }).tap();
	await expect(page.locator(".markdown-content")).toHaveCSS(
		"font-size",
		"16px",
	);
	await expect(page.locator("#sidebar")).toBeVisible();
});

test("单篇和专题都能续读，直接打开锚点时保持原章节", async ({ page }) => {
	await page.goto(post);
	await expect(page.locator("#reading-open")).toBeVisible();
	const heading = await page
		.locator(".markdown-content h2")
		.first()
		.getAttribute("id");
	const progress = page.locator("#reading-progress");
	await page.locator(".markdown-content").evaluate((article) => {
		const distance =
			scrollY + article.getBoundingClientRect().bottom - innerHeight;
		window.scrollTo({ top: distance * 0.4, behavior: "instant" });
	});
	await expect(progress).toHaveAttribute("aria-valuenow", /^(39|40|41)$/);
	await expect
		.poll(() =>
			page.evaluate(
				(key) =>
					JSON.parse(localStorage.getItem(key) ?? "{}")[location.pathname]
						?.percent,
				progressKey,
			),
		)
		.toBeGreaterThan(35);
	await page.goto(post);
	await expect(page.locator("#reading-resume")).toBeVisible();
	await page.locator("#reading-resume").tap();
	await expect(progress).toHaveAttribute("aria-valuenow", /^(3[7-9]|4[0-2])$/);

	await page.goto("/series/hcia/");
	const link = page.locator("a[data-continue]");
	await expect(link).toHaveAttribute("href", `${post}?resume=1`);
	await link.tap();
	await expect(page).toHaveURL((url) => url.pathname === post && !url.search);
	await expect(progress).toHaveAttribute("aria-valuenow", /^(3[7-9]|4[0-2])$/);
	await page.goBack();
	await expect(page).toHaveURL(/\/series\/hcia\/$/);
	await page.goto(
		`${post}?resume=1&source=test#${encodeURIComponent(heading)}`,
	);
	await expect(page).toHaveURL(
		(url) =>
			url.search === "?source=test" &&
			decodeURIComponent(url.hash.slice(1)) === heading,
	);
	await expect(page.locator(".markdown-content h2").first()).toBeInViewport();
	await expect(page.locator("#reading-resume")).toBeHidden();
});

test("触屏和键盘可复制，失败时告知用户手动复制", async ({ page }) => {
	await page.addInitScript(() => {
		Object.defineProperty(navigator, "clipboard", {
			value: {
				async writeText(text) {
					if (window.denyWrite)
						throw new DOMException("Permission denied", "NotAllowedError");
					window.copiedText = text;
				},
			},
		});
	});
	await page.goto(post);
	const buttons = page.locator(".markdown-content .copy-btn");
	await expect(buttons.first()).toHaveCSS("opacity", "1");
	await buttons.first().tap();
	await expect(page.locator("[data-copy-status]")).toHaveText("代码已复制");
	const copied = await page.evaluate(() => window.copiedText);
	expect(copied).toMatch(/^左边：从 192\.168\.1\.0/);
	expect(copied.split("\n")).toHaveLength(3);
	await page.evaluate(() => {
		window.denyWrite = true;
	});
	await buttons.nth(1).press("Enter");
	await expect(page.locator("[data-copy-status]")).toHaveText(
		"复制失败，请手动复制",
	);
	await expect(buttons.nth(1)).toHaveText("复制失败，请手动复制");
});

test("窄屏评论登录按钮完整可见，切换主题和文章后继续同步", async ({ page }) => {
	await page.goto(post);
	const comments = page.locator("blog-comments");
	const frame = page.frameLocator(".giscus-frame");
	const frameRoot = frame.locator("html");
	await comments.scrollIntoViewIfNeeded();
	await expect(frameRoot).toHaveAttribute("data-theme", "light");
	for (const width of [390, 320]) {
		await page.setViewportSize({ width, height: 844 });
		await comments.evaluate((el) =>
			el.scrollIntoView({ block: "center", behavior: "instant" }),
		);
		const available = await comments.evaluate((el) => el.clientWidth);
		await expect
			.poll(() => frameRoot.evaluate((html) => html.clientWidth))
			.toBe(available);
		await expect(frame.getByRole("button")).toBeInViewport({ ratio: 0.98 });
		await comments.evaluate((el) =>
			window.scrollBy(0, el.getBoundingClientRect().top - innerHeight + 68),
		);
		await expect(page.locator("#reading-open")).toBeHidden();
		await expect(page.locator("#back-to-top-btn")).toBeHidden();
	}
	expect(
		await comments.evaluate((node) => node.scrollWidth - node.clientWidth),
	).toBeLessThanOrEqual(1);
	await page.emulateMedia({ colorScheme: "dark" });
	await expect(frameRoot).toHaveAttribute("data-theme", "dark");

	await page
		.locator(".markdown-content a[href='/posts/guide/hcia-06-dhcp-routing/']")
		.first()
		.click();
	await expect(page).toHaveURL(/\/hcia-06-dhcp-routing\/$/);
	await expect(page.locator("#post-container h1")).toContainText(
		"网络学习（六）",
	);
	await comments.scrollIntoViewIfNeeded();
	await expect(page.locator(".giscus-frame")).toHaveCount(1);
	await expect(frameRoot).toHaveAttribute("data-theme", "dark");
});
