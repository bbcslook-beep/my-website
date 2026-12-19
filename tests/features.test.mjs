import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { parseFrontmatter } from "@astrojs/markdown-remark";
import sanitizeHtml from "sanitize-html";
import sharp from "sharp";

const site = "https://bbcslook.top";
const root = new URL("../dist/", import.meta.url);
const sources = new URL("../src/content/posts/", import.meta.url);
const files = (base) =>
	readdirSync(base, { recursive: true }).map((file) =>
		file.replaceAll("\\", "/"),
	);
const read = (file, base = root) => readFileSync(new URL(file, base), "utf8");
const pages = new Map(
	files(root)
		.filter((file) => file.endsWith("index.html") || file === "404.html")
		.map((file) => [`/${file.replace(/index\.html$/, "")}`, read(file)]),
);

function tags(html, name) {
	const results = [];
	sanitizeHtml(html, {
		onOpenTag(tag, attrs) {
			if (tag === name) results.push({ ...attrs });
		},
	});
	return results;
}
const hrefs = (html) => tags(html, "a").map((link) => link.href);
const main = (html) => html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)?.[1] ?? "";
const posts = new Map();
for (const [path, html] of pages) {
	if (!path.startsWith("/posts/")) continue;
	const data = JSON.parse(
		html.match(
			/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/,
		)?.[1],
	);
	const words = Number(main(html).match(/>\s*(\d+)\s+字\s*</)?.[1]);
	assert.ok(Number.isInteger(words), path);
	posts.set(path, { ...data, path, words });
}

test("series menus and chapter navigation follow frontmatter order", () => {
	const series = new Map();
	for (const file of files(sources).filter((name) =>
		/(?:^|\/)[^_/][^/]*\.mdx?$/.test(name),
	)) {
		const { frontmatter: data } = parseFrontmatter(read(file, sources));
		if (data.draft || !data.series) continue;
		const { id, order } = data.series;
		const entry = [...posts.values()].find(
			(post) =>
				post.headline === data.title &&
				post.datePublished ===
					new Date(data.published).toISOString().slice(0, 10),
		);
		assert.ok(entry, file);
		if (!series.has(id)) series.set(id, []);
		series.get(id).push({ order, path: entry.path });
	}
	assert.ok(series.has("linux") && series.has("hcia"));
	const index = hrefs(main(pages.get("/series/")));
	for (const [id, chapters] of series) {
		const directory = `/series/${id}/`;
		assert.ok(index.includes(directory), directory);
		const paths = chapters.sort((a, b) => a.order - b.order).map((c) => c.path);
		const menu = tags(main(pages.get(directory)), "a");
		assert.equal(menu.find((a) => "data-continue" in a)?.href, paths[0]);
		const chapterLinks = (links) => links.filter((a) => "data-chapter" in a);
		assert.deepEqual(
			chapterLinks(menu).map((a) => a.href),
			paths,
			directory,
		);
		for (const [i, path] of paths.entries()) {
			const html = main(pages.get(path));
			const links = chapterLinks(tags(html, "a"));
			assert.equal(posts.get(path).isPartOf?.url, site + directory, path);
			assert.deepEqual(
				links.map((a) => a.href),
				paths,
				path,
			);
			assert.deepEqual(
				links.filter((a) => a["aria-current"] === "page").map((a) => a.href),
				[path],
				path,
			);
			const nav = html.match(
				/<nav\b[^>]*aria-label="系列章节"[^>]*>([\s\S]*?)<\/nav>/,
			)?.[1];
			assert.ok(nav, path);
			assert.deepEqual(
				hrefs(nav),
				[paths[i - 1] ?? directory, paths[i + 1] ?? directory],
				path,
			);
		}
	}
});

test("yearbook summaries and calendar links agree with individual articles", () => {
	const html = main(pages.get("/yearbook/"));
	const byYear = Map.groupBy(posts.values(), (post) =>
		post.datePublished.slice(0, 4),
	);
	const details = [
		...html.matchAll(
			/<details\b[^>]*data-year="(\d{4})"[^>]*>([\s\S]*?)<\/details>/g,
		),
	];
	assert.deepEqual(
		details.map((m) => m[1]),
		[...byYear.keys()].sort().reverse(),
	);
	const wordTotal = (entries) => entries.reduce((sum, p) => sum + p.words, 0);
	for (const [, year, record] of details) {
		const entries = byYear.get(year);
		const summary = record.match(/<summary\b[^>]*>([\s\S]*?)<\/summary>/)?.[1];
		assert.equal(
			summary?.match(/\d+ 篇 · [\d,]+ 字/)?.[0],
			`${entries.length} 篇 · ${wordTotal(entries).toLocaleString("zh-CN")} 字`,
			year,
		);
		const daily = Map.groupBy(entries, (post) => post.datePublished);
		const days = tags(record, "a").filter((a) => "data-level" in a);
		assert.equal(days.length, daily.size, year);
		for (const [index, date] of [...daily.keys()].sort().entries()) {
			const articles = daily.get(date);
			const day = days[index];
			assert.equal(
				day["aria-label"],
				`${date} 发布 ${articles.length} 篇，共 ${wordTotal(articles)} 字`,
			);
			assert.equal(
				day.href,
				articles.length === 1 ? articles[0].path : `#day-${date}`,
			);
		}
		const linked = hrefs(record).filter((path) => posts.has(path));
		assert.deepEqual(linked.sort(), entries.map((p) => p.path).sort(), year);
	}
});

test("related posts are relevant, unique and outside the current series", () => {
	let recommendations = 0;
	for (const [path, post] of posts) {
		const list = main(pages.get(path)).match(
			/延伸阅读<\/h2>\s*<ul\b[^>]*>([\s\S]*?)<\/ul>/,
		)?.[1];
		if (!list) continue;
		const links = hrefs(list);
		assert.ok(links.length > 0 && links.length <= 3, path);
		assert.equal(new Set(links).size, links.length, path);
		for (const ref of links) {
			assert.notEqual(ref, path);
			const other = posts.get(ref);
			assert.ok(other, ref);
			if (post.isPartOf)
				assert.notEqual(other.isPartOf?.url, post.isPartOf.url);
			assert.ok(
				(post.articleSection && post.articleSection === other.articleSection) ||
					post.keywords.some((tag) => other.keywords.includes(tag)),
				`${path} → ${ref}`,
			);
			recommendations++;
		}
	}
	assert.ok(recommendations > 0);
});

test("the 404 page is excluded from indexing and offers working alternatives", () => {
	const html = pages.get("/404.html");
	assert.ok(
		tags(html, "meta").some(
			(a) => a.name === "robots" && a.content === "noindex",
		),
	);
	const body = main(html);
	assert.match(body, /<button\b[^>]*data-open-search\b/);
	const links = hrefs(body);
	assert.ok(links.includes("/") && links.includes("/series/"));
	const latest = [
		...read("rss.xml").matchAll(/<item>[\s\S]*?<link>(.*?)<\/link>/g),
	]
		.slice(0, 3)
		.map((match) => new URL(match[1]).pathname);
	assert.deepEqual(
		links.filter((link) => posts.has(link)),
		latest,
	);
});

test("social images are valid 1200×630 PNGs and match article JSON-LD", async () => {
	const decoded = new Set();
	const articleImages = new Set();
	for (const [path, html] of pages) {
		const meta = Object.fromEntries(
			tags(html.split("</head>")[0], "meta").map((t) => [
				t.property ?? t.name,
				t.content,
			]),
		);
		assert.ok(meta["og:image"], path);
		const image = new URL(meta["og:image"]);
		assert.equal(image.origin, site, path);
		assert.match(image.pathname, /\.png$/, path);
		assert.equal(meta["og:image:width"], "1200", path);
		assert.equal(meta["og:image:height"], "630", path);
		assert.ok(meta["og:image:alt"]?.trim(), path);
		assert.equal(meta["twitter:image:alt"], meta["og:image:alt"], path);
		assert.equal(meta["twitter:card"], "summary_large_image", path);
		assert.equal(meta["twitter:image"], image.href, path);
		if (posts.has(path)) {
			const post = posts.get(path);
			assert.equal(post.image, image.href, path);
			assert.equal(post.mainEntityOfPage, site + path, path);
			assert.ok(post.dateModified >= post.datePublished, path);
			assert.ok(!articleImages.has(image.pathname), path);
			articleImages.add(image.pathname);
		}
		if (decoded.has(image.pathname)) continue;
		const input = sharp(readFileSync(new URL(image.pathname.slice(1), root)));
		const { format, width, height } = await input.metadata();
		assert.deepEqual([format, width, height], ["png", 1200, 630], path);
		await input.resize(1, 1).raw().toBuffer();
		decoded.add(image.pathname);
	}
	assert.equal(articleImages.size, posts.size);
});
