import type { CollectionEntry } from "astro:content";
import { type SeriesId, seriesInfo } from "../constants/series";
import { getPostUrlBySlug, url } from "./url-utils";

type Post = CollectionEntry<"posts">;

function link(post: Post) {
	return { title: post.data.title, href: getPostUrlBySlug(post.id) };
}

export function listSeries(posts: Post[]) {
	return (Object.keys(seriesInfo) as SeriesId[])
		.map((id) => {
			const info = seriesInfo[id];
			const chapters = posts
				.flatMap((post) =>
					post.data.series?.id === id
						? [{ ...link(post), order: post.data.series.order }]
						: [],
				)
				.sort((a, b) => a.order - b.order);
			for (let i = 1; i < chapters.length; i++) {
				if (chapters[i - 1].order === chapters[i].order) {
					throw new Error(
						`${info.name} 第 ${chapters[i].order} 节序号重复：${chapters[i - 1].href} 和 ${chapters[i].href}`,
					);
				}
			}
			const preparation = posts.find((post) => post.id === info.preparation);
			return {
				...info,
				id,
				href: url(`/series/${id}/`),
				chapters,
				preparation: preparation ? link(preparation) : null,
			};
		})
		.filter((series) => series.chapters.length);
}

export type Series = ReturnType<typeof listSeries>[number];

export function relatedPosts(current: Post, posts: Post[], excluded: string[]) {
	const tags = new Set(current.data.tags);
	const omit = new Set([getPostUrlBySlug(current.id), ...excluded]);
	return posts
		.filter((p) => !omit.has(getPostUrlBySlug(p.id)))
		.map((post) => {
			const common = post.data.tags.filter((tag) => tags.has(tag)).length;
			const category =
				current.data.category && current.data.category === post.data.category;
			return { ...link(post), score: common * 2 + (category ? 1 : 0) };
		})
		.filter((item) => item.score > 0)
		.sort((a, b) => b.score - a.score)
		.slice(0, 3);
}
