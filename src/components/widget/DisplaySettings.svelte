<script lang="ts">
import I18nKey from "@i18n/i18nKey";
import { i18n } from "@i18n/translation";
import Icon from "@iconify/svelte";
import { getDefaultHue, getHue, setHue } from "@utils/setting-utils";
import { onMount } from "svelte";

let hue = getHue();
const defaultHue = getDefaultHue();

let wallpaper = { mode: "random", blur: 3, url: "", status: "", ready: false };
let fixedUrl = "";
let panel: HTMLDivElement;

function update(detail: Record<string, unknown>) {
	window.dispatchEvent(new CustomEvent("wallpaper:settings", { detail }));
}

onMount(() => {
	// The navbar renders before this client-only panel is interactive.
	const button = document.querySelector<HTMLButtonElement>(
		"#display-settings-switch",
	);
	const toggle = () => panel.classList.toggle("float-panel-closed");
	if (button) {
		button.addEventListener("click", toggle);
		button.disabled = false;
	}
	const sync = (event: Event) => {
		const next = (event as CustomEvent<typeof wallpaper>).detail;
		if (next.url !== wallpaper.url) fixedUrl = next.url;
		wallpaper = next;
	};
	window.addEventListener("wallpaper:state", sync);
	update({ action: "query" });
	return () => {
		window.removeEventListener("wallpaper:state", sync);
		if (button) {
			button.disabled = true;
			button.removeEventListener("click", toggle);
		}
	};
});

function resetHue() {
	hue = getDefaultHue();
}

$: if (hue || hue === 0) {
	setHue(hue);
}
</script>

<div id="display-setting" bind:this={panel} class="float-panel float-panel-closed absolute transition-all w-80 max-w-[calc(100vw-2rem)] max-h-[calc(100dvh-7rem)] overflow-y-auto! right-4 px-4 py-4">
    <div class="flex flex-row gap-2 mb-3 items-center justify-between">
        <div class="flex gap-2 font-bold text-lg text-neutral-900 dark:text-neutral-100 transition relative ml-3
            before:w-1 before:h-4 before:rounded-md before:bg-[var(--primary)]
            before:absolute before:-left-3 before:top-[0.33rem]"
        >
            {i18n(I18nKey.themeColor)}
            <button aria-label="Reset to Default" class="btn-regular w-7 h-7 rounded-md  active:scale-90 will-change-transform"
                    disabled={hue === defaultHue} class:opacity-0={hue === defaultHue} on:click={resetHue}>
                <div class="text-[var(--btn-content)]">
                    <Icon icon="fa6-solid:arrow-rotate-left" class="text-[0.875rem]"></Icon>
                </div>
            </button>
        </div>
        <div class="flex gap-1">
            <div id="hueValue" class="transition bg-[var(--btn-regular-bg)] w-10 h-7 rounded-md flex justify-center
            font-bold text-sm items-center text-[var(--btn-content)]">
                {hue}
            </div>
        </div>
    </div>
    <div class="w-full h-6 px-1 bg-[oklch(0.80_0.10_0)] dark:bg-[oklch(0.70_0.10_0)] rounded-sm select-none">
        <input aria-label={i18n(I18nKey.themeColor)} type="range" min="0" max="360" bind:value={hue}
               class="slider" id="colorSlider" step="5" style="width: 100%">
    </div>
    <section aria-label="壁纸设置" class="mt-5 border-t border-[var(--line-divider)] pt-4 text-75 text-sm">
        <div class="flex items-center justify-between">
            <strong class="text-90 text-lg">壁纸</strong>
            <button type="button" class="btn-plain rounded-lg px-2 py-1 text-sm disabled:opacity-40" disabled={!wallpaper.ready}
                on:click={() => update({action:"view"})}>赏图 ↗</button>
        </div>
        <div class="flex gap-1 bg-[var(--btn-regular-bg)] p-1 rounded-xl my-3">
            {#each [["random","随机"], ["locked","切页锁定"], ["off","省流"]] as option}
                <button type="button" aria-pressed={wallpaper.mode === option[0]}
                    class="flex-1 h-9 rounded-lg aria-pressed:bg-[var(--card-bg)] aria-pressed:text-[var(--btn-content)] aria-pressed:font-bold"
                    on:click={() => update({mode:option[0], ...(option[0] === "random" ? {url:""} : {})})}>{option[1]}</button>
            {/each}
        </div>
        {#if wallpaper.mode === "off"}
            <p>已停用壁纸，不再请求背景图片。</p>
        {:else}
            <label class="flex items-center gap-3 my-4">模糊度
                <input class="w-0 flex-1 accent-[var(--primary)]" type="range" min="0" max="16" value={wallpaper.blur}
                    on:input={(event) => update({blur:event.currentTarget.valueAsNumber})}>
                <span class="text-right tabular-nums w-9">{wallpaper.blur}px</span>
            </label>
            <button type="button" class="btn-regular w-full h-10 rounded-lg" on:click={() => update({action:"refresh", url:"", mode:wallpaper.url ? "random" : wallpaper.mode})}>
                {wallpaper.url ? "改用随机壁纸" : "换一张"}
            </button>
            <details class="mt-3">
                <summary class="cursor-pointer py-1">固定图片地址</summary>
                <form class="flex gap-2 mt-2" on:submit|preventDefault={() => update({mode:"locked",url:fixedUrl.trim(), action:"refresh"})}>
                    <input type="url" aria-label="固定图片地址" required pattern="https://.+" placeholder="https://…" bind:value={fixedUrl}
                        class="min-w-0 w-0 flex-1 rounded-lg px-2 bg-[var(--btn-regular-bg)]">
                    <button type="submit" class="btn-regular rounded-lg px-3 h-9">应用</button>
                </form>
            </details>
            <p role="status" class="mt-1 text-xs text-75">{wallpaper.status}</p>
        {/if}
    </section>
</div>


<style lang="stylus">
    #display-setting
      #colorSlider
        -webkit-appearance none
        height 1.5rem
        background-image var(--color-selection-bar)
        transition background-image 0.15s ease-in-out

        /* Input Thumb */
        &::-webkit-slider-thumb
          -webkit-appearance none
          height 1rem
          width 0.5rem
          border-radius 0.125rem
          background rgba(255, 255, 255, 0.7)
          box-shadow none
          &:hover
            background rgba(255, 255, 255, 0.8)
          &:active
            background rgba(255, 255, 255, 0.6)

        &::-moz-range-thumb
          -webkit-appearance none
          height 1rem
          width 0.5rem
          border-radius 0.125rem
          border-width 0
          background rgba(255, 255, 255, 0.7)
          box-shadow none
          &:hover
            background rgba(255, 255, 255, 0.8)
          &:active
            background rgba(255, 255, 255, 0.6)

        &::-ms-thumb
          -webkit-appearance none
          height 1rem
          width 0.5rem
          border-radius 0.125rem
          background rgba(255, 255, 255, 0.7)
          box-shadow none
          &:hover
            background rgba(255, 255, 255, 0.8)
          &:active
            background rgba(255, 255, 255, 0.6)

</style>
