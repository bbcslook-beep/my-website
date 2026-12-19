import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

const randomOrigin = "https://papi.bbcslook.top";
const fixedUrl = "https://wallpapers.example.test/mountains.png?size=wide&v=2";
const brokenUrl = "https://wallpapers.example.test/missing.png";
const wallpaper = readFileSync("public/favicon/favicon-light-48.png");
const lab = "/posts/guide/hcia-07-dhcp-telnet-lab/";

test.use({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" });

test.beforeEach(async ({ page, baseURL }) => {
	const local = new URL(baseURL).origin;
	await page.route("**/*", (route) => {
		const url = new URL(route.request().url());
		if (url.origin === local) return route.continue();
		if (url.origin === randomOrigin || url.href === fixedUrl) {
			return route.fulfill({ contentType: "image/png", body: wallpaper });
		}
		if (url.href === brokenUrl) {
			return route.fulfill({ status: 404, body: "Missing image" });
		}
		return route.abort();
	});
});

async function openPhoto(page, image, activate = () => image.click()) {
	await image.scrollIntoViewIfNeeded();
	await expect
		.poll(() => image.evaluate((img) => img.naturalWidth))
		.toBeGreaterThan(0);
	const src = await image.evaluate((img) => img.currentSrc);
	const alt = await image.getAttribute("alt");
	await activate();
	const viewer = page.locator(".pswp.pswp--open");
	await expect(viewer).toHaveCount(1);
	// PhotoSwipe briefly displays a placeholder as well as the full image.
	const full = viewer.locator("img.pswp__img:not(.pswp__img--placeholder)");
	await expect(full).toBeVisible();
	await expect(full).toHaveJSProperty("src", src);
	await expect(full).toHaveAttribute("alt", alt ?? "");
	await expect
		.poll(() => full.evaluate((img) => img.naturalWidth))
		.toBeGreaterThan(0);
}

test("首张正文图按需加载 PhotoSwipe，Swup 切页后能查看另一篇文章的封面", async ({
	page,
}) => {
	const modules = [];
	page.on("request", (request) => {
		const { pathname } = new URL(request.url());
		if (/\/photoswipe\.esm[.-].*\.js$/.test(pathname)) modules.push(pathname);
	});
	await page.goto(lab);
	await expect(page.locator("html")).toHaveClass(/swup-enabled/);
	const shell = await page.locator("#wallpaper-ui").elementHandle();
	const diagram = page.locator(
		'.custom-md img[src="/images/network/hcia-07-dhcp-telnet.svg"]',
	);
	await expect(diagram).toBeVisible();
	expect(modules).toHaveLength(0);
	await openPhoto(page, diagram);
	expect(modules).toHaveLength(1);
	await page.keyboard.press("Escape");
	await expect(page.locator(".pswp")).toHaveCount(0);
	const trigger = page.getByRole("button", {
		name: /查看大图，DHCP 与 Telnet 实验拓扑/,
	});
	await expect(trigger).toHaveCount(1);
	for (const key of ["Enter", "Space"]) {
		await openPhoto(page, diagram, () => trigger.press(key));
		await expect(page.locator(".pswp")).toBeFocused();
		await page.keyboard.press("Escape");
		await expect(page.locator(".pswp")).toHaveCount(0);
		await expect(trigger).toBeFocused();
	}

	await page.locator('#navbar a[href="/archive/"]:visible').first().click();
	await expect(page.locator("main h1")).toContainText("归档");
	await expect(page.locator("html")).not.toHaveClass(/is-changing/);
	await page.locator('main a[href="/posts/guide/gitgub-upup/"]').click();
	const cover = page.locator(
		'#post-cover img[src="/images/git-merge-success.jpg"]',
	);
	await expect(cover).toBeVisible();
	await expect(page.locator("html")).not.toHaveClass(/is-changing/);
	expect(await shell.evaluate((node) => node.isConnected)).toBe(true);
	await openPhoto(page, cover);
	await page.locator(".pswp__button--close").click();
	await expect(page.locator(".pswp")).toHaveCount(0);
	expect(modules).toHaveLength(1);
});

test("已有链接的正文图片保留原来的点击行为", async ({ page, baseURL }) => {
	// Exercise linked Markdown images using the real article and its bundled scripts.
	const article = readFileSync(`dist${lab}index.html`, "utf8");
	const linked = article.replace(
		/<img\b[^>]*src="\/images\/network\/hcia-07-dhcp-telnet\.svg"[^>]*>/,
		'<a href="/about/" data-image-link>$&</a>',
	);
	await page.route(new URL(lab, baseURL).href, (route) =>
		route.fulfill({ contentType: "text/html; charset=utf-8", body: linked }),
	);
	await page.goto(lab);
	const link = page.locator("a[data-image-link]");
	await expect(link.locator("img")).toBeVisible();
	await expect(link.locator("button")).toHaveCount(0);
	await link.locator("img").click();
	await expect(page).toHaveURL("/about/");
	await expect(page.locator(".pswp")).toHaveCount(0);
});

test("固定壁纸和模糊度在切页、刷新后保留，赏图模式临时去掉模糊", async ({
	page,
}) => {
	const requests = [];
	page.on("request", (request) => {
		const url = new URL(request.url());
		if (url.origin === randomOrigin) requests.push("random");
		if (url.href === fixedUrl) requests.push("fixed");
	});
	await page.goto("/");
	const background = page.locator("#my-custom-bg");
	const pinned = background.locator(`img[src="${fixedUrl}"]`);
	const settings = page.locator("#display-settings-switch");
	const panel = page.getByRole("region", { name: "壁纸设置" });
	const blur = panel.getByRole("slider", { name: /模糊度/ });
	const locked = panel.getByRole("button", { name: "切页锁定" });
	const input = panel.getByRole("textbox", { name: "固定图片地址" });
	await expect(background.locator("img")).toHaveCount(1);
	await expect(page.locator("#display-setting")).toBeAttached();
	await settings.click();
	await blur.press("End");
	await expect(background).toHaveCSS("filter", "blur(16px)");
	await panel.locator("summary").click();
	await input.fill(fixedUrl);
	await panel.getByRole("button", { name: "应用" }).click();
	await expect(pinned).toHaveCount(1);
	await expect(locked).toHaveAttribute("aria-pressed", "true");
	await panel.getByRole("button", { name: /赏图/ }).click();
	await expect(background).toHaveCSS("filter", "blur(0px)");
	await page.keyboard.press("Escape");
	await expect(background).toHaveCSS("filter", "blur(16px)");

	await page.locator('#navbar a[href="/about/"]:visible').first().click();
	await expect(page).toHaveURL("/about/");
	await expect(page.locator("main .custom-md")).toBeVisible();
	await expect(pinned).toHaveCount(1);
	expect(requests).toEqual(["random", "fixed"]);
	await page.reload();
	await expect(pinned).toHaveCount(1);
	await expect(background).toHaveCSS("filter", "blur(16px)");
	await expect(page.locator("#display-setting")).toBeAttached();
	await settings.click();
	await expect(blur).toHaveValue("16");
	await expect(locked).toHaveAttribute("aria-pressed", "true");
	await panel.locator("summary").click();
	await expect(input).toHaveValue(fixedUrl);
	expect(requests).toEqual(["random", "fixed", "fixed"]);
	await panel.getByRole("button", { name: "改用随机壁纸" }).click();
	await expect(pinned).toHaveCount(0);
	await expect(
		panel.getByRole("button", { name: "随机", exact: true }),
	).toHaveAttribute("aria-pressed", "true");
	await expect(input).toHaveValue("");
});

test("固定图片无法解码时提示失败并保留已显示的壁纸", async ({ page }) => {
	await page.goto("/");
	const background = page.locator("#my-custom-bg img");
	await expect(background).toHaveCount(1);
	const initial = await background.getAttribute("src");
	await expect(page.locator("#display-setting")).toBeAttached();
	await page.locator("#display-settings-switch").click();
	const panel = page.getByRole("region", { name: "壁纸设置" });
	await panel.locator("summary").click();
	await panel.getByRole("textbox", { name: "固定图片地址" }).fill(brokenUrl);
	await panel.getByRole("button", { name: "应用" }).click();
	await expect(panel.getByRole("status")).toContainText("加载失败");
	await expect(background).toHaveAttribute("src", initial);
	await expect(panel.getByRole("button", { name: /赏图/ })).toBeEnabled();
	await page.reload();
	await expect(background).toHaveAttribute(
		"src",
		/^https:\/\/papi\.bbcslook\.top\//,
	);
});
