import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

const chapter = "/posts/networklearning/hcia-01-ethernet-arp/";
const cover = readFileSync("public/favicon/favicon-light-48.png");
test.beforeEach(async ({ page }) => {
	await page.route("https://**/*", (route) =>
		route.request().url().startsWith("https://papi.bbcslook.top/")
			? route.fulfill({ contentType: "image/png", body: cover })
			: route.abort(),
	);
});

test("appearance, wallpaper controls and article selection survive navigation", async ({
	page,
}) => {
	const requests = [];
	page.on("request", (request) => requests.push(request.url()));
	await page.goto("/");
	const bg = page.locator("#my-custom-bg img");
	await expect(bg).toHaveCount(1);
	expect(
		requests.filter(
			(url) => url.includes("/pagefind/") || /photoswipe[.-].*js/.test(url),
		),
	).toHaveLength(0);
	await page.locator("#scheme-switch").click();
	await expect(page.locator("html")).toHaveClass(/dark/);
	// Keep the panel module pending while the server-rendered button is visible.
	const { promise: releasePanel, resolve } = Promise.withResolvers();
	await page.route(
		"**/_astro/DisplaySettings.*.js",
		async (route) => {
			await releasePanel;
			await route.continue();
		},
		{ times: 1 },
	);
	const settings = page.locator("#display-settings-switch");
	const loadingPanel = page.waitForRequest("**/_astro/DisplaySettings.*.js");
	await page.reload({ waitUntil: "domcontentloaded" });
	await loadingPanel;
	try {
		await expect(page.locator("html")).toHaveClass(/dark/);
		await expect(settings).toBeDisabled();
	} finally {
		resolve();
	}
	await expect(settings).toBeEnabled();
	await settings.click();
	const slider = page.locator("#colorSlider");
	await expect(slider).toBeVisible();
	await slider.focus();
	await expect(slider).toBeFocused();
	await page.keyboard.press("ArrowRight");
	await expect(page.locator("#hueValue")).toHaveText("255");
	await page.getByRole("button", { name: "切页锁定" }).click();
	await page.getByRole("button", { name: "换一张" }).click();
	await expect
		.poll(() => requests.filter((url) => url.includes("papi.")).length)
		.toBe(3);
	await expect(page.getByRole("button", { name: /赏图/ })).toBeEnabled();
	await page.getByRole("button", { name: /赏图/ }).click();
	await expect(page.locator("#wallpaper-ui")).toHaveAttribute("inert", "");
	await page.keyboard.press("Escape");
	await expect(page.locator("#wallpaper-ui")).not.toHaveAttribute("inert", "");
	await page.keyboard.press("Escape");
	await page.getByRole("link", { name: "专题", exact: true }).click();
	await page.getByRole("link", { name: /HCIA 网络学习/ }).click();
	await page.locator(`[data-chapter][href="${chapter}"]`).click();
	await expect(page.locator("h1")).toContainText("网络学习（一）");
	await page.locator("article p").first().dblclick();
	await expect(page.locator("#wallpaper-ui")).not.toHaveAttribute("inert", "");
	await page.keyboard.press("Home");
	await settings.click();
	await page.getByRole("button", { name: "省流" }).click();
	await expect(bg).toHaveCount(0);
	await page.reload();
	await expect(page.locator("#my-custom-bg")).toHaveAttribute(
		"data-wallpaper-initialized",
		"true",
	);
	await expect(bg).toHaveCount(0);
	expect(requests.filter((url) => url.includes("papi."))).toHaveLength(3);
});

test("series resumes an unfinished chapter and follows its actual next link", async ({
	page,
}) => {
	await page.addInitScript((path) => {
		localStorage.setItem(
			"chronohex:reading:v1",
			JSON.stringify({ [path]: { percent: 43, updatedAt: Date.now() } }),
		);
	}, chapter);
	await page.goto("/series/");
	await page.getByRole("link", { name: /HCIA 网络学习/ }).click();
	const next = page.locator("[data-continue]");
	await expect(next).toHaveAttribute("href", chapter + "?resume=1");
	await next.click();
	await expect(page.locator("h1")).toContainText("网络学习（一）");
	await expect(page).toHaveURL(new RegExp(chapter + "$"));
	await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(400);
	await page
		.getByRole("navigation", { name: "系列章节" })
		.getByRole("link", { name: /下一节/ })
		.click();
	await expect(page.locator("h1")).toContainText("IPv4");
	await expect(page.locator("#reading-open")).toBeVisible();
});

test("archive filters and the full archive work across Swup navigation", async ({
	page,
}) => {
	await page.goto("/archive/?tag=HCIA");
	const articles = page.locator('main a[href^="/posts/"]');
	await expect(page.locator("main h1")).toContainText("#HCIA");
	const count = await articles.count();
	expect(count).toBeGreaterThanOrEqual(7);
	await page.locator("main h1 a").click();
	await expect.poll(() => articles.count()).toBeGreaterThan(count);
	await page
		.getByRole("link", { name: "View all posts in the 网络学习 category" })
		.click();
	await expect(page.locator("main h1")).toContainText("网络学习");
	await expect(
		page.locator('main a[href*="environment-get-started"]'),
	).toHaveCount(1);
});

test("mobile layouts fit the viewport and the calendar opens a published post", async ({
	page,
}) => {
	await page.setViewportSize({ width: 390, height: 844 });
	for (const url of ["/", "/yearbook/", "/series/linux/", chapter]) {
		await page.goto(url);
		await expect(page.locator("#search-switch")).toBeVisible();
		expect(
			await page.evaluate(() => document.documentElement.scrollWidth),
		).toBeLessThanOrEqual(390);
	}
	await page.goto("/yearbook/");
	await page
		.locator('details[open] .calendar a[href^="/posts/"]')
		.first()
		.click();
	await expect(page.locator("#post-container h1")).toBeVisible();
});
