import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

const root = new URL("../dist/", import.meta.url);
const read = (file) => readFileSync(new URL(file, root), "utf8");
const publishedRoutes = JSON.parse(
	readFileSync(
		new URL("./fixtures/published-routes.json", import.meta.url),
		"utf8",
	),
);

test("the Markdown pipeline renders inline and display formulas with updated KaTeX", async () => {
	const [
		{ createMarkdownProcessor },
		{ default: remarkMath },
		{ default: rehypeKatex },
	] = await Promise.all([
		import("@astrojs/markdown-remark"),
		import("remark-math"),
		import("rehype-katex"),
	]);
	const processor = await createMarkdownProcessor({
		remarkPlugins: [remarkMath],
		rehypePlugins: [rehypeKatex],
		syntaxHighlight: false,
	});
	const { code } = await processor.render(
		"Inline $a^2 + b^2 = c^2$.\n\n$$\n\\frac{1}{2} + \\sqrt{x}\n$$",
	);
	assert.match(code, /class="katex"/);
	assert.match(code, /class="katex-display"/);
	assert.doesNotMatch(code, /katex-error/);
});

test("all URLs published before the Astro migration remain available", () => {
	for (const route of publishedRoutes) {
		const html = read(route.slice(1));
		assert.match(html, /<html\b/, route);
		assert.match(html, /<title>[^<]+<\/title>/, route);
		if (route.startsWith("/posts/")) {
			assert.match(html, /data-pagefind-body/, route);
			assert.match(html, /class="[^"]*custom-md/, route);
		}
	}
});

function readHead(file) {
	const head = read(file).match(/<head\b[^>]*>([\s\S]*?)<\/head>/)?.[1];
	assert.ok(head, `Missing head in ${file}`);
	return head;
}

function metaContent(head, name) {
	const tags = head.match(/<meta\b[^>]*>/g) ?? [];
	const tag = tags.find(
		(item) =>
			item.includes(`name="${name}"`) || item.includes(`property="${name}"`),
	);
	assert.ok(tag, `Missing ${name} metadata`);
	return tag.match(/\scontent="([^"]*)"/)?.[1];
}

test("canonical and social URLs identify each page on the primary site", () => {
	const pages = readdirSync(root, { recursive: true }).filter(
		(file) => path.basename(file) === "index.html",
	);
	assert.ok(pages.includes("index.html"));
	for (const file of pages) {
		const relativePath = file.replaceAll(path.sep, "/");
		const head = readHead(relativePath);
		const expected = new URL(
			relativePath.replace(/index\.html$/, ""),
			"https://bbcslook.top",
		).href;
		const canonical = head.match(/<link\b[^>]*\srel="canonical"[^>]*>/g) ?? [];
		assert.equal(canonical.length, 1, file);
		assert.equal(canonical[0].match(/\shref="([^"]+)"/)?.[1], expected, file);
		assert.equal(metaContent(head, "og:url"), expected, file);
		assert.equal(metaContent(head, "twitter:url"), expected, file);
	}
});

test("the homepage has a site description and articles keep their own summaries", () => {
	const home = readHead("index.html");
	const description = metaContent(home, "description");
	assert.ok(description?.trim(), "Missing homepage description");
	assert.notEqual(description, home.match(/<title>(.*?)<\/title>/)?.[1]);
	assert.equal(metaContent(home, "og:description"), description);
	assert.equal(metaContent(home, "twitter:description"), description);

	const articleHtml = read("posts/guide/hcia-06-dhcp-routing/index.html");
	const article = readHead("posts/guide/hcia-06-dhcp-routing/index.html");
	const articleTitle = article.match(/<title>(.*?)<\/title>/)?.[1];
	const articleJsonLd = JSON.parse(
		articleHtml.match(
			/<script\b[^>]*\btype="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/,
		)?.[1] ?? "{}",
	);
	const summary = metaContent(article, "description");
	assert.equal(summary, articleJsonLd.description);
	assert.notEqual(summary, articleTitle);
	assert.notEqual(summary, articleJsonLd.headline);
	assert.notEqual(summary, description);
	assert.equal(metaContent(article, "og:description"), summary);
	assert.equal(metaContent(article, "twitter:description"), summary);
});

test("the homepage offers a default favicon and both theme variants", () => {
	const icons =
		readHead("index.html").match(/<link\b[^>]*\srel="icon"[^>]*>/g) ?? [];
	const fallback = icons.find((tag) => !/\smedia\b/.test(tag));
	assert.ok(fallback, "Missing unconditional favicon");
	assert.match(fallback, /\stype="image\/png"/);
	for (const theme of ["light", "dark"]) {
		assert.ok(
			icons.some((tag) =>
				tag.includes(`media="(prefers-color-scheme: ${theme})"`),
			),
			theme,
		);
	}
	for (const icon of icons) {
		const href = icon.match(/\shref="(\/[^"]+)"/)?.[1];
		assert.ok(href, icon);
		assert.ok(existsSync(new URL(href.slice(1), root)), href);
	}
});

test("published article pages retain valid BlogPosting structured data", () => {
	const articleRoutes = publishedRoutes.filter((route) =>
		route.startsWith("/posts/"),
	);
	assert.ok(articleRoutes.length > 0, "Published article fixtures must exist");
	for (const route of articleRoutes) {
		const html = read(route.slice(1));
		const serialized = html.match(
			/<script\b[^>]*\btype="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/,
		)?.[1];
		assert.ok(serialized, `${route}: Missing article structured data`);
		const jsonLd = JSON.parse(serialized);
		assert.equal(jsonLd["@context"], "https://schema.org", route);
		assert.equal(jsonLd["@type"], "BlogPosting", route);
		assert.equal(typeof jsonLd.headline, "string", route);
		assert.ok(jsonLd.headline.trim(), `${route}: Empty article headline`);
		assert.equal(typeof jsonLd.description, "string", route);
		assert.equal(jsonLd.author?.["@type"], "Person", route);
		assert.match(jsonLd.datePublished, /^\d{4}-\d{2}-\d{2}$/, route);
		assert.doesNotMatch(serialized, /</, route);
	}
});

test("RSS links still point to published article pages", () => {
	const rss = read("rss.xml");
	const items = [...rss.matchAll(/<item>([\s\S]*?)<\/item>/g)];
	assert.ok(items.length > 0, "RSS must contain articles");
	for (const [, item] of items) {
		const link = item.match(/<link>(.*?)<\/link>/)?.[1];
		assert.ok(link, "Each article must have an RSS link");
		const url = new URL(link);
		assert.equal(url.origin, "https://bbcslook.top");
		assert.ok(url.pathname.startsWith("/posts/"));
		assert.ok(
			existsSync(new URL(`${url.pathname.slice(1)}index.html`, root)),
			link,
		);
	}
});

test("Pagefind includes every page marked for indexing", () => {
	const entry = JSON.parse(read("pagefind/pagefind-entry.json"));
	const indexedPages = Object.values(entry.languages).reduce(
		(total, language) => total + language.page_count,
		0,
	);
	const indexablePages = readdirSync(root, { recursive: true })
		.filter((file) => file.endsWith(".html"))
		.filter((file) =>
			/data-pagefind-body/.test(read(file.replaceAll(path.sep, "/"))),
		);
	assert.ok(indexablePages.length > 0);
	assert.equal(indexedPages, indexablePages.length);
	assert.ok(existsSync(new URL("pagefind/pagefind.js", root)));
});

test("local built scripts, styles and images resolve on disk", () => {
	for (const route of publishedRoutes) {
		const html = read(route.slice(1));
		for (const [, asset] of html.matchAll(
			/(?:src|href)="(\/_astro\/[^"?#]+)(?:[?#][^"]*)?"/g,
		)) {
			assert.ok(
				existsSync(new URL(asset.slice(1), root)),
				`${route}: ${asset}`,
			);
		}
	}
	assert.ok(
		readdirSync(new URL("_astro/", root)).some(
			(file) => path.extname(file) === ".css",
		),
	);
});
