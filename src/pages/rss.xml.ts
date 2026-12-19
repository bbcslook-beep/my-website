import { render } from "astro:content";
import rss from "@astrojs/rss";
import { getSortedPosts } from "@utils/content-utils";
import { getPostUrlBySlug } from "@utils/url-utils";
import type { APIContext } from "astro";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import sanitizeHtml from "sanitize-html";
import { siteConfig } from "@/config";

function stripInvalidXmlChars(str: string): string {
	return str.replace(
		// biome-ignore lint/suspicious/noControlCharactersInRegex: https://www.w3.org/TR/xml/#charsets
		/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F-\x9F\uFDD0-\uFDEF\uFFFE\uFFFF]/g,
		"",
	);
}

function feedContent(html: string, article: URL) {
	const resolveLink: sanitizeHtml.Transformer = (tagName, attribs) => {
		const attr = tagName === "img" ? "src" : "href";
		const value = attribs[attr];
		if (value && URL.canParse(value, article)) {
			return {
				tagName,
				attribs: { ...attribs, [attr]: new URL(value, article).href },
			};
		}
		return { tagName, attribs: { ...attribs, [attr]: "" } };
	};

	const content = sanitizeHtml(stripInvalidXmlChars(html), {
		allowedTags: [...sanitizeHtml.defaults.allowedTags, "img"],
		allowedAttributes: {
			a: ["href", "title"],
			img: ["src", "alt", "title", "width", "height"],
		},
		allowedClasses: {
			a: ["anchor"],
			div: ["gutter", "ec-line"],
			span: ["katex-mathml"],
		},
		transformTags: { a: resolveLink, img: resolveLink },
		exclusiveFilter({ tag, attribs }) {
			// Remove heading shortcuts, line numbers and the duplicate math fallback.
			if (["anchor", "gutter", "katex-mathml"].includes(attribs.class)) {
				return true;
			}
			if (tag === "span" || (tag === "div" && !attribs.class)) {
				return "excludeTag";
			}
			return false;
		},
	});
	// Expressive Code uses one div per line. Feed readers need literal newlines.
	return content.replace(/<div class="ec-line">([\s\S]*?)<\/div>/g, "$1\n");
}

export async function GET(context: APIContext) {
	const blog = await getSortedPosts();
	const container = await AstroContainer.create();
	const site = context.site ?? context.url.origin;
	const items = await Promise.all(
		blog.map(async (post) => {
			const link = new URL(getPostUrlBySlug(post.id), site);
			const { Content } = await render(post);
			const html = await container.renderToString(Content);
			return {
				title: post.data.title,
				pubDate: post.data.published,
				description: post.data.description,
				link: link.href,
				content: feedContent(html, link),
			};
		}),
	);

	return rss({
		title: siteConfig.title,
		description: siteConfig.description || siteConfig.subtitle,
		site,
		items,
		customData: `<language>${siteConfig.lang.replace("_", "-")}</language>`,
	});
}
