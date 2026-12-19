import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const dist = new URL("../dist/", import.meta.url);

test("search finds older Chinese posts and English notes from the homepage", async (t) => {
	const html = await readFile(new URL("index.html", dist), "utf8");
	const language = html.match(/<html\b[^>]*\blang="([^"]+)"/)?.[1];
	assert.ok(language, "Missing homepage language");

	// Run the generated Pagefind module and its WASM against local build assets.
	// Only the document language and HTTP transport are substituted.
	globalThis.document = {
		currentScript: null,
		querySelector: (selector) =>
			selector === "html" ? { getAttribute: () => language } : null,
	};
	t.after(() => {
		delete globalThis.document;
	});
	t.mock.method(globalThis, "fetch", async (request) => {
		const file = new URL(request, "https://example.test");
		assert.equal(file.origin, "https://example.test");
		assert.match(file.pathname, /^\/pagefind\/[\w./-]+$/);
		return new Response(await readFile(new URL(file.pathname.slice(1), dist)));
	});
	const pagefind = await import("../dist/pagefind/pagefind.js");
	t.after(() => pagefind.destroy());
	await pagefind.options({ basePath: "/pagefind/", excerptLength: 20 });

	for (const [keyword, path] of [
		["至暗时刻", "/posts/guide/security-maintenance-2026-10/"],
		["随机背景图", "/posts/guide/chronohexbackground/"],
		["大学图书馆", "/posts/university-libraries-and-the-public/"],
		["libraries", "/posts/university-libraries-and-the-public/"],
		["DHCP", "/posts/guide/hcia-07-dhcp-telnet-lab/"],
	]) {
		const { results } = await pagefind.search(keyword);
		const firstPage = await Promise.all(
			results.slice(0, 8).map((item) => item.data()),
		);
		const hit = firstPage.find((item) => item.url === path);
		assert.ok(hit, `Missing ${path} for "${keyword}"`);
		assert.ok(hit.meta.title);
		assert.match(hit.excerpt, /<mark>/);
	}
});
