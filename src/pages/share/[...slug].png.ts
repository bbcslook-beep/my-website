import type { APIRoute, InferGetStaticPropsType } from "astro";
import { profileConfig, siteConfig } from "../../config";
import { getSortedPosts } from "../../utils/content-utils";
import { formatDateToYYYYMMDD } from "../../utils/date-utils";
import { renderShareCard } from "../../utils/share-card.mjs";

export async function getStaticPaths() {
	const entries = await getSortedPosts();
	const cards = entries.map(({ id, data }) => ({
		params: { slug: `posts/${id}` },
		props: {
			title: data.title,
			category: data.category || "随笔",
			date: formatDateToYYYYMMDD(data.published),
		},
	}));
	return [
		...cards,
		{
			params: { slug: "site" },
			props: {
				title: siteConfig.subtitle,
				category: "Linux   /   HCIA   /   Web",
				date: "",
			},
		},
	];
}

export const GET: APIRoute<
	InferGetStaticPropsType<typeof getStaticPaths>
> = async ({ props, site }) => {
	const png = await renderShareCard({
		...props,
		author: profileConfig.name,
		brand: siteConfig.title,
		domain: site?.host ?? "",
	});
	return new Response(new Uint8Array(png), {
		headers: { "Content-Type": "image/png" },
	});
};
