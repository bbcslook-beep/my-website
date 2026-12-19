<script lang="ts">
import { onMount } from "svelte";

import I18nKey from "../i18n/i18nKey";
import { i18n } from "../i18n/translation";
import { getPostUrlBySlug, url } from "../utils/url-utils";

export let sortedPosts: Post[] = [];

interface Post {
	slug: string;
	title: string;
	tags: string[];
	category: string;
	published: string;
}

interface Group {
	year: string;
	posts: Post[];
}

// Static HTML and the initial hydration both contain the full archive.
let params = new URLSearchParams();
$: tags = params.getAll("tag").filter(Boolean);
$: categories = params.getAll("category").filter(Boolean);
$: uncategorized = params.get("uncategorized") === "true";
$: filters = [
	...categories,
	...(uncategorized ? [i18n(I18nKey.uncategorized)] : []),
	...tags.map((tag) => `#${tag}`),
];
$: groups = groupPosts(sortedPosts, tags, categories, uncategorized);

function groupPosts(
	posts: Post[],
	tags: string[],
	categories: string[],
	uncategorized: boolean,
) {
	const groups: Group[] = [];
	for (const post of posts) {
		if (tags.length && !post.tags.some((tag) => tags.includes(tag))) continue;
		if (categories.length && !categories.includes(post.category)) continue;
		if (uncategorized && post.category) continue;
		const year = post.published.slice(0, 4);
		const latest = groups.at(-1);
		if (latest?.year === year) latest.posts.push(post);
		else groups.push({ year, posts: [post] });
	}
	return groups;
}

onMount(() => {
	const update = () => {
		params = new URLSearchParams(window.location.search);
	};
	update();
	window.addEventListener("popstate", update);
	return () => window.removeEventListener("popstate", update);
});
</script>

<div class="card-base px-8 py-6">
    <h1 class="text-90 text-2xl font-bold wrap-anywhere">
        {#if filters.length}
            <a href={url("/archive/")} class="link text-[var(--primary)]">{i18n(I18nKey.archive)}</a>
            <span class="text-50"> / </span>{filters.join(" · ")}
        {:else}
            {i18n(I18nKey.archive)}
        {/if}
    </h1>
    {#each groups as group (group.year)}
        <div>
            <div class="flex flex-row w-full items-center h-[3.75rem]">
                <div class="w-[15%] md:w-[10%] transition text-2xl font-bold text-right text-75">
                    {group.year}
                </div>
                <div class="w-[15%] md:w-[10%]">
                    <div
                            class="h-3 w-3 bg-none rounded-full outline outline-[var(--primary)] mx-auto
                  -outline-offset-[2px] z-50 outline-3"
                    ></div>
                </div>
                <div class="w-[70%] md:w-[80%] transition text-left text-50">
                    {group.posts.length} {i18n(group.posts.length === 1 ? I18nKey.postCount : I18nKey.postsCount)}
                </div>
            </div>

            {#each group.posts as post (post.slug)}
                <a
                        href={getPostUrlBySlug(post.slug)}
                        aria-label={post.title}
                        class="group btn-plain block! h-10 w-full rounded-lg hover:text-[initial]"
                >
                    <div class="flex flex-row justify-start items-center h-full">
                        <!-- date -->
                        <time datetime={post.published} class="w-[15%] md:w-[10%] transition text-sm text-right text-50">
                            {post.published.slice(5)}
                        </time>

                        <!-- dot and line -->
                        <div class="w-[15%] md:w-[10%] relative dash-line h-full flex items-center">
                            <div
                                    class="transition-all mx-auto w-1 h-1 rounded-sm group-hover:h-5
                       bg-[oklch(0.5_0.05_var(--hue))] group-hover:bg-[var(--primary)]
                       outline outline-4 z-50
                       outline-[var(--card-bg)]
                       group-hover:outline-[var(--btn-plain-bg-hover)]
                       group-active:outline-[var(--btn-plain-bg-active)]"
                            ></div>
                        </div>

                        <!-- post title -->
                        <div
                                class="w-[70%] md:max-w-[65%] md:w-[65%] text-left font-bold
                     group-hover:translate-x-1 transition-all group-hover:text-[var(--primary)]
                     text-75 pr-8 whitespace-nowrap text-ellipsis overflow-hidden"
                        >
                            {post.title}
                        </div>

                        <!-- tag list -->
                        <div
                                class="hidden md:block md:w-[15%] text-left text-sm transition
                     whitespace-nowrap text-ellipsis overflow-hidden text-30"
                        >
                            {post.tags.map((tag) => `#${tag}`).join(" ")}
                        </div>
                    </div>
                </a>
            {/each}
        </div>
    {:else}
        <p class="mt-5 text-75">0 {i18n(I18nKey.postsCount)}</p>
    {/each}
</div>
