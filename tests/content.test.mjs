import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { relative } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import sanitizeHtml from "sanitize-html";

const root = new URL("../dist/", import.meta.url);
const site = "https://bbcslook.top";
const read = (name) => readFileSync(new URL(name, root), "utf8");
const files = new Set(
	readdirSync(root, { recursive: true, withFileTypes: true })
		.filter((entry) => entry.isFile())
		.map((entry) => {
			const file = relative(
				fileURLToPath(root),
				`${entry.parentPath}/${entry.name}`,
			);
			return file.replaceAll("\\", "/");
		}),
);

// Use the HTML parser so escaped code examples never count as links or headings.
function inspect(html) {
	const links = [];
	const ids = new Set();
	const titles = [];
	sanitizeHtml(html, {
		onOpenTag(tag, attrs) {
			if (attrs.id) ids.add(attrs.id);
			if (tag === "a" && attrs.href) links.push(attrs.href);
			if (tag === "img" && attrs.src) links.push(attrs.src);
			if (tag === "h1") titles.push(attrs["data-pagefind-meta"]);
		},
	});
	return { links, ids, titles };
}

const pages = new Map();
for (const file of files) {
	if (file.endsWith("index.html")) {
		pages.set(`/${file.slice(0, -"index.html".length)}`, inspect(read(file)));
	}
}
const articles = [...pages.keys()].filter((path) => path.startsWith("/posts/"));

function checkDestination(ref, from) {
	const url = new URL(ref, new URL(from, site));
	if (url.origin !== site) return;
	const path = decodeURIComponent(url.pathname);
	const page = pages.get(path);
	const message = `${from} → ${ref}`;
	assert.ok(page || files.has(path.slice(1)), message);
	if (page && url.hash) {
		assert.ok(page.ids.has(decodeURIComponent(url.hash.slice(1))), message);
	}
}

test("internal links, images and heading fragments resolve on the built site", () => {
	assert.ok(pages.has("/"));
	for (const [path, { links }] of pages) {
		for (const link of links) checkDestination(link, path);
	}
});

test("every article uses its title as the only H1", () => {
	assert.ok(articles.length > 0);
	for (const path of articles) {
		assert.deepEqual(pages.get(path).titles, ["title"], path);
	}
});

test("the archive links to all articles before client-side filtering", () => {
	const links = pages.get("/archive/").links;
	for (const path of articles) assert.ok(links.includes(path), path);
});

function decodeXml(text) {
	return text
		.replaceAll("&lt;", "<")
		.replaceAll("&gt;", ">")
		.replaceAll("&quot;", '"')
		.replaceAll("&apos;", "'")
		.replaceAll("&amp;", "&");
}

test("RSS contains rendered articles with absolute links and image sources", () => {
	const items = [...read("rss.xml").matchAll(/<item>([\s\S]*?)<\/item>/g)];
	const paths = new Set();
	for (const [, item] of items) {
		const link = new URL(item.match(/<link>(.*?)<\/link>/)?.[1]);
		paths.add(link.pathname);
		const encoded = item.match(
			/<content:encoded>([\s\S]*?)<\/content:encoded>/,
		)?.[1];
		assert.ok(encoded?.trim(), link.href);
		const html = decodeXml(encoded);
		assert.doesNotMatch(html, /<(?:script|style|button)\b/i, link.href);
		const prose = html.replace(/<code\b[^>]*>[\s\S]*?<\/code>/gi, "");
		assert.doesNotMatch(
			prose,
			/:::(?:tip|note|warning|caution|important)\b/,
			link.href,
		);
		for (const ref of inspect(html).links) {
			assert.ok(URL.canParse(ref), `${link.href} → ${ref}`);
			checkDestination(ref, link.pathname);
		}
		if (link.pathname === "/posts/guide/test-syntax/") {
			assert.match(html, /<blockquote>TIP\b/);
			assert.match(html, /<pre><code>def hello\(\):\n {4}print/);
		}
	}
	assert.deepEqual(paths, new Set(articles));
});
