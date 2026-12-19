<script lang="ts">
import I18nKey from "@i18n/i18nKey";
import { i18n } from "@i18n/translation";
import { url } from "@utils/url-utils.ts";
import { flushSync, onMount } from "svelte";
import type { Pagefind, SearchHit, SearchResult } from "@/global";

const pageSize = 8;
const scriptUrl = url("/pagefind/pagefind.js");
type SearchSession = { client: Promise<Pagefind>; active: number };
let engine: SearchSession | undefined;
let importAttempt = 0;
let timer: ReturnType<typeof setTimeout>;
let generation = 0;
let opener: HTMLElement | null = null;
let desktopBar: HTMLDivElement;
let panel: HTMLDivElement;
let open = $state(false);
let keyword = $state("");
let pending = $state(false);
let failed = $state(false);
let hits = $state.raw<SearchHit[]>([]);
let results = $state.raw<SearchResult[]>([]);

async function loadEngine(): Promise<Pagefind> {
	// Browsers can cache a failed module fetch. Change its URL only after an import failure.
	const src = importAttempt ? `${scriptUrl}?retry=${importAttempt}` : scriptUrl;
	const module = await import(/* @vite-ignore */ src).catch((error) => {
		importAttempt++;
		throw error;
	});
	return module.createInstance({ excerptLength: 20 });
}

function disposeIfIdle(session: SearchSession) {
	if (session === engine || session.active > 0) return;
	void session.client
		.then((client) => client.destroy())
		.catch(() => {
			// A failed import has no instance to release.
		});
}

function reset() {
	// Pagefind requests cannot be aborted. Ignore late search and excerpt results.
	++generation;
	clearTimeout(timer);
	pending = false;
	failed = false;
	hits = [];
	results = [];
}

async function loadResults(query: string, id: number) {
	pending = true;
	failed = false;
	engine ??= { client: loadEngine(), active: 0 };
	const session = engine;
	session.active++;
	try {
		const pagefind = await session.client;
		if (id !== generation) return;
		if (!hits.length) {
			const response = await pagefind.search(query);
			if (id !== generation) return;
			hits = response.results;
		}
		const batch = hits.slice(results.length, results.length + pageSize);
		const details = await Promise.all(batch.map((hit) => hit.data()));
		if (id === generation) results = [...results, ...details];
	} catch (error) {
		if (id !== generation) {
			// Clearing the field during a failed first load must not cache a rejected promise.
			if (session === engine && session.active === 1 && !hits.length) {
				engine = undefined;
			}
			return;
		}
		// Pagefind retains init errors and fragment handles per instance.
		// Wait for explicit retry or a new query before creating its replacement.
		engine = undefined;
		hits = [];
		results = [];
		failed = true;
		console.error("搜索索引加载失败", error);
	} finally {
		session.active--;
		disposeIfIdle(session);
		if (id === generation) pending = false;
	}
}

function updateSearch(value: string) {
	reset();
	keyword = value;
	panel.scrollTop = 0;
	const query = value.trim();
	if (!query) {
		open = !desktopBar.offsetWidth;
		return;
	}
	open = true;
	if (import.meta.env.DEV) return;
	pending = true;
	const id = generation;
	timer = setTimeout(() => loadResults(query, id), 180);
}

function visibleInput() {
	return (desktopBar.offsetWidth ? desktopBar : panel).querySelector("input");
}

function showSearch(trigger: HTMLElement | null) {
	opener = trigger;
	// Focus inside the original user gesture, including on mobile Safari.
	flushSync(() => {
		open = true;
	});
	visibleInput()?.focus();
}

function closeSearch(restoreFocus = false) {
	reset();
	open = false;
	keyword = "";
	if (restoreFocus) (opener ?? visibleInput())?.focus();
	opener = null;
}

function outside(event: Event) {
	const target = event.target;
	if (!(target instanceof Element)) return;
	const trigger = target.closest<HTMLElement>("[data-open-search]");
	if (trigger && event.type === "click") {
		showSearch(trigger);
	} else if (
		open &&
		// The retry/load-more button may already be detached by the time the
		// click bubbles to document. Its event path still includes the panel.
		!event.composedPath().includes(panel) &&
		!target.closest("#search-switch, #search-bar")
	) {
		closeSearch();
	}
}

function handleKey(event: KeyboardEvent) {
	if (event.isComposing || event.defaultPrevented) return;
	const target = event.target;
	if (!(target instanceof HTMLElement)) return;
	if (
		event.key === "/" &&
		!event.ctrlKey &&
		!event.metaKey &&
		!event.altKey &&
		!target.closest("input, textarea, select, [contenteditable], dialog") &&
		!document.body.classList.contains("bg-view-mode")
	) {
		event.preventDefault();
		showSearch(target);
		return;
	}
	if (!open) return;
	if (event.key === "Escape") {
		event.preventDefault();
		closeSearch(true);
		return;
	}
	const links = [...panel.querySelectorAll("a")];
	if (!links.length) return;
	if (event.key === "Enter" && target instanceof HTMLInputElement) {
		event.preventDefault();
		links[0].click();
	}
	if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
	event.preventDefault();
	const current =
		target instanceof HTMLAnchorElement ? links.indexOf(target) : -1;
	const next =
		event.key === "ArrowDown"
			? current + 1
			: (current < 0 ? links.length : current) - 1;
	(links[next] ?? visibleInput())?.focus();
}

onMount(() => {
	const onVisit = () => closeSearch();
	document.addEventListener("swup:visit:start", onVisit);
	return () => {
		document.removeEventListener("swup:visit:start", onVisit);
		reset();
		const session = engine;
		engine = undefined;
		if (session) disposeIfIdle(session);
	};
});
</script>

<svelte:document onclick={outside} onfocusin={outside} onkeydown={handleKey} />

{#snippet searchIcon()}
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
        <circle cx="10.5" cy="10.5" r="6.5" />
        <path d="m15.25 15.25 5.25 5.25" />
    </svg>
{/snippet}

{#snippet searchInput(mobile: boolean)}
    <span class="absolute pointer-events-none ml-3 text-50">{@render searchIcon()}</span>
    <input type="search" autocomplete="off" placeholder={i18n(I18nKey.search)}
        aria-label="搜索文章" aria-controls="search-results" aria-keyshortcuts="/"
        value={keyword}
        oninput={(event) => {
            if (!event.isComposing) updateSearch(event.currentTarget.value);
        }}
        oncompositionstart={reset}
        oncompositionend={(event) => updateSearch(event.currentTarget.value)}
        class="h-full min-w-0 rounded-lg bg-transparent pl-10 pr-3 text-sm text-75 transition-[width] focus-visible:outline-2 focus-visible:outline-[var(--primary)] {mobile ? 'flex-1' : 'w-40 focus:w-52'}"
    />
{/snippet}

<div bind:this={desktopBar} id="search-bar" class="hidden lg:flex relative items-center h-11 mr-2 rounded-lg bg-black/[0.04] focus-within:bg-black/[0.06] dark:bg-white/5 dark:focus-within:bg-white/10">
    {@render searchInput(false)}
</div>

<button type="button" aria-label="搜索文章" id="search-switch"
    aria-expanded={open} aria-controls="search-panel"
    onclick={(event) => open ? closeSearch() : showSearch(event.currentTarget)}
    class="btn-plain scale-animation lg:hidden! rounded-lg w-11 h-11 active:scale-90">
    {@render searchIcon()}
</button>

<div bind:this={panel} id="search-panel" inert={!open} class:float-panel-closed={!open}
    class="float-panel search-panel absolute md:w-[30rem] top-20 left-4 md:left-[unset] right-4 rounded-2xl p-2">
    <div id="search-bar-inside" class="flex relative lg:hidden items-center h-11 rounded-xl bg-black/[0.04] dark:bg-white/5">
        {@render searchInput(true)}
        <button type="button" aria-label="关闭搜索" onclick={() => closeSearch(true)} class="btn-plain h-11 w-11 rounded-lg">
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
                <path d="M6 6l12 12M6 18 18 6" />
            </svg>
        </button>
    </div>
    <div id="search-results">
        <div role="status" class="px-3 py-2 text-sm text-75">
            {#if import.meta.env.DEV}
                本地搜索需先构建站点，再运行 pnpm preview。
            {:else if !keyword.trim()}
                输入关键词搜索文章
            {:else if pending}
                正在搜索…
            {:else if failed}
                搜索暂时不可用，请稍后重试。
            {:else if !hits.length}
                没有找到相关文章，试试其他关键词。
            {:else}
                找到 {hits.length} 条结果
                <span class="hidden lg:inline text-50">　↑ ↓ 选择　回车打开　Esc 关闭</span>
            {/if}
        </div>
        {#each results as item (item.url)}
            <a href={item.url} class="block rounded-xl px-3 py-2 hover:bg-[var(--btn-plain-bg-hover)] focus:bg-[var(--btn-plain-bg-hover)]">
                <div class="text-90 font-bold">{item.meta.title || item.url}</div>
                <div class="text-sm text-75 break-words">{@html item.excerpt}</div>
            </a>
        {/each}
        {#if !pending && (failed || hits.length > results.length)}
            <button type="button" class="btn-plain w-full rounded-lg py-2" onclick={() => loadResults(keyword.trim(), generation)}>
                {failed ? "重试" : "显示更多结果"}
            </button>
        {/if}
    </div>
</div>

<style>
    .search-panel {
        /* Visibility must switch immediately for the mobile input to accept focus. */
        transition-property: opacity, translate;
        max-height: calc(100dvh - 100px);
        overflow-y: auto;
        overscroll-behavior: contain;
    }
</style>
