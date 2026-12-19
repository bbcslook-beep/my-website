import { expect, test } from "@playwright/test";

const phone = { width: 390, height: 844 };
const desktop = { width: 1280, height: 800 };
const library = "/posts/university-libraries-and-the-public/";
const olderPost = "/posts/guide/security-maintenance-2026-10/";

test.beforeEach(async ({ page }) => {
	await page.route("https://**/*", (route) => {
		if (new URL(route.request().url()).pathname === "/ping.txt") {
			return route.fulfill({ contentType: "text/plain", body: "ok" });
		}
		return route.abort();
	});
});

test("桌面搜索按需加载，支持清空、空结果和键盘打开文章", async ({ page }) => {
	await page.setViewportSize(desktop);
	const scripts = [];
	page.on("request", (request) => {
		if (request.url().endsWith("/pagefind/pagefind.js")) {
			scripts.push(request.method());
		}
	});
	await page.goto("/");
	const input = page.locator("#search-bar input");
	const panel = page.locator("#search-panel");
	await expect(input).toBeVisible();
	expect(scripts).toHaveLength(0);
	await page.keyboard.press("/");
	await expect(input).toBeFocused();
	await input.fill("至暗时刻");
	await expect(panel.locator(`a[href="${olderPost}"]`)).toBeVisible();
	expect(scripts).toEqual(["GET"]);
	await input.clear();
	await expect(panel.locator("a")).toHaveCount(0);
	await expect(panel).toBeHidden();
	await input.fill('"no-such-chronohex-entry-qvz8205"');
	await expect(panel.getByRole("status")).toContainText("没有找到");
	await input.fill("大学图书馆");
	const result = panel.locator(`a[href="${library}"]`);
	await expect(result).toBeVisible();
	await input.press("ArrowDown");
	await expect(result).toBeFocused();
	await page.keyboard.press("Enter");
	await expect(page).toHaveURL(library);
	await expect(panel).toBeHidden();
	expect(scripts).toEqual(["GET"]);
});

test("手机搜索和 404 入口可直接输入，关闭后焦点回到触发按钮", async ({
	page,
}) => {
	await page.setViewportSize(phone);
	await page.goto("/missing-search-regression-page/");
	const button = page.locator("[data-open-search]");
	const toggle = page.locator("#search-switch");
	const panel = page.locator("#search-panel");
	const input = panel.locator("input");
	await expect(toggle).toBeVisible();
	await button.click();
	await expect(input).toBeFocused();
	await input.fill("libraries");
	await expect(panel.locator(`a[href="${library}"]`)).toBeVisible();
	await input.clear();
	await expect(panel.locator("a")).toHaveCount(0);
	await expect(input).toBeFocused();
	await input.press("Escape");
	await expect(panel).toBeHidden();
	await expect(button).toBeFocused();
	await toggle.click();
	await expect(input).toBeFocused();
	await input.fill("至暗时刻");
	await expect(panel.locator(`a[href="${olderPost}"]`)).toBeVisible();
	await panel.getByRole("button", { name: "关闭搜索" }).click();
	await expect(toggle).toBeFocused();
});

test("旧查询的摘要迟到时，不覆盖新结果或重新打开已清空的面板", async ({
	page,
}) => {
	await page.setViewportSize(desktop);
	// Delay one excerpt deterministically without changing the search component.
	await page.route("**/pagefind/pagefind.js", (route) =>
		route.fulfill({
			contentType: "text/javascript",
			body: `
				export function createInstance() { return { search, destroy() {} }; }
				async function search(keyword) {
					return { results: [{ data: async () => {
						if (keyword === "slow") {
							await new Promise(resolve => { window.releaseExcerpt = resolve });
						}
						return { meta: { title: keyword }, url: "/posts/" + keyword + "/", excerpt: "" };
					} }] };
				}
			`,
		}),
	);
	await page.goto("/");
	const input = page.locator("#search-bar input");
	const panel = page.locator("#search-panel");
	for (const next of ["latest", ""]) {
		await input.fill("slow");
		await page.waitForFunction(() => !!window.releaseExcerpt);
		await input.fill(next);
		if (next) await expect(panel.locator("a")).toHaveText(next);
		await page.evaluate(async () => {
			window.releaseExcerpt();
			delete window.releaseExcerpt;
			await new Promise(requestAnimationFrame);
		});
		if (next) await expect(panel.locator("a")).toHaveText(next);
		else await expect(panel.locator("a")).toHaveCount(0);
	}
	await expect(panel).toBeHidden();
});

test("首次下载搜索脚本失败后，手动重试可查询真实索引", async ({ page }) => {
	await page.setViewportSize(desktop);
	let downloads = 0;
	await page.route(/\/pagefind\/pagefind\.js(?:\?.*)?$/, (route) => {
		downloads++;
		return downloads === 1 ? route.abort() : route.continue();
	});
	await page.goto("/");
	const panel = page.locator("#search-panel");
	await page.locator("#search-bar input").fill("至暗时刻");
	const retry = panel.getByRole("button", { name: "重试" });
	await expect(retry).toBeVisible();
	expect(downloads).toBe(1);
	await retry.click();
	await expect(panel.locator(`a[href="${olderPost}"]`)).toBeVisible();
	expect(downloads).toBe(2);
});

test("加载下一批结果后保留原查询和首批文章", async ({ page }) => {
	await page.goto("/");
	const input = page.locator("#search-bar input");
	const panel = page.locator("#search-panel");
	await input.fill("Linux");
	const links = panel.locator("a");
	await expect(links).toHaveCount(8);
	const first = await links.first().getAttribute("href");
	await panel.getByRole("button", { name: "显示更多结果" }).click();
	await expect(links.nth(8)).toBeVisible();
	await expect(links.first()).toHaveAttribute("href", first);
	await expect(input).toHaveValue("Linux");
});

test("重试使用新索引实例，旧查询完成后才释放原实例", async ({ page }) => {
	await page.setViewportSize(desktop);
	await page.route("**/pagefind/pagefind.js", (route) =>
		route.fulfill({
			contentType: "text/javascript",
			body: `
				window.sessions = 0;
				window.released = [];
				export function createInstance() {
					const id = ++window.sessions;
					return {
						destroy() { window.released.push(id); },
						async search(term) {
							if (term === "slow") {
								await new Promise(resolve => { window.finishOld = resolve; });
							}
							if (id === 1) throw new Error("Index unavailable");
							return { results: [{ data: async () => ({
								meta: { title: term }, url: "/posts/recovered/", excerpt: ""
							}) }] };
						}
					};
				}
			`,
		}),
	);
	await page.goto("/");
	const input = page.locator("#search-bar input");
	const panel = page.locator("#search-panel");
	await input.fill("slow");
	await page.waitForFunction(() => !!window.finishOld);
	await input.fill("latest");
	const retry = panel.getByRole("button", { name: "重试" });
	await expect(retry).toBeVisible();
	expect(await page.evaluate(() => window.sessions)).toBe(1);
	await retry.click();
	await expect(panel.locator("a")).toHaveText("latest");
	expect(await page.evaluate(() => window.released)).toEqual([]);
	await page.evaluate(() => window.finishOld());
	await expect.poll(() => page.evaluate(() => window.released)).toEqual([1]);
	await expect(panel.locator("a")).toHaveText("latest");
	await input.fill("next");
	await expect(panel.locator("a")).toHaveText("next");
	expect(await page.evaluate(() => window.sessions)).toBe(2);
});

test("线路面板进入视口才测速，短期内刷新复用结果", async ({ page }) => {
	await page.setViewportSize(phone);
	const probes = [];
	page.on("request", (request) => {
		if (request.url().endsWith("/ping.txt")) probes.push(request.url());
	});
	await page.goto("/");
	const widget = page.locator("#network-status");
	await expect(widget).toHaveAttribute("data-initialized", "true");
	await expect(widget).not.toBeInViewport();
	expect(probes).toHaveLength(0);
	const labels = widget.locator(".latency-text");
	const expected = Array(await labels.count()).fill(/^\d+ ms$/);
	await widget.scrollIntoViewIfNeeded();
	await expect(labels).toHaveText(expected);
	expect(probes).toHaveLength(expected.length);
	await page.reload();
	await widget.scrollIntoViewIfNeeded();
	await expect(labels).toHaveText(expected);
	expect(probes).toHaveLength(expected.length);
});

test("切换线路保留筛选和锚点，Swup 切页后同步文章地址", async ({ page }) => {
	await page.setViewportSize(desktop);
	const archive = "/archive/?tag=Linux#content-wrapper";
	const post = "/posts/linuxlernen/filemanagement/";
	const mirror = "https://tx.bbcslook.top";
	await page.goto("/archive/?tag=Linux&giscus=example#content-wrapper");
	const link = page.locator(`#network-status a[data-url="${mirror}"]`);
	await expect(link).toHaveAttribute("href", mirror + archive);
	await expect(page.locator("html")).toHaveClass(/swup-enabled/);
	// Keep a handle to the original sidebar to distinguish a Swup visit from a reload.
	const persistent = await link.elementHandle();
	await page.locator(`main a[href="${post}"]`).click();
	await expect(page).toHaveURL(post);
	await expect(link).toHaveAttribute("href", mirror + post);
	expect(await persistent.evaluate((node) => node.isConnected)).toBe(true);
});
