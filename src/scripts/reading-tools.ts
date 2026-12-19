import {
	getReadingProgress,
	saveReadingProgress,
} from "../utils/reading-progress";

const preferencesKey = "chronohex:reading-settings:v1";

// Swup 只替换正文和目录。工具栏随布局保留，切页时重新绑定当前文章。
export function initReadingTools(tools: HTMLElement): void {
	function control<T extends HTMLElement = HTMLElement>(selector: string): T {
		const element = tools.querySelector<T>(selector);
		if (!element) throw new Error(`Missing reading control ${selector}`);
		return element;
	}
	const panel = control<HTMLDialogElement>("#reading-panel");
	const open = control("#reading-open");
	const resume = control("#reading-resume");
	const links = control("#reading-links");
	const outline = control("#reading-outline");
	const settings = control("#reading-options");
	const size = control<HTMLInputElement>("#reading-size");
	const spacing = control<HTMLInputElement>("#reading-spacing");
	const focus = control<HTMLInputElement>("#reading-focus");
	const progress = control("#reading-progress");
	const sizeLabel = control("output[for=reading-size]");
	const spacingLabel = control("output[for=reading-spacing]");
	const root = document.documentElement;
	let article: HTMLElement | null = null;
	let comments: HTMLElement | null = null;
	let pathname = "";
	let previous = 0;
	let furthest = 0;
	let frame = 0;
	let timer = 0;

	function applySettings() {
		root.classList.toggle(
			"reading-focus",
			!!document.querySelector("#post-container") && focus.checked,
		);
		root.style.setProperty("--reading-size", `${size.value}px`);
		root.style.setProperty("--reading-spacing", spacing.value);
		sizeLabel.textContent = `${size.value} px`;
		spacingLabel.textContent = spacing.valueAsNumber.toFixed(2);
	}

	try {
		const prefs = JSON.parse(localStorage.getItem(preferencesKey) ?? "{}");
		if (Number.isFinite(prefs.size)) size.valueAsNumber = prefs.size;
		if (Number.isFinite(prefs.spacing)) spacing.valueAsNumber = prefs.spacing;
		focus.checked = prefs.focus === true;
	} catch {
		// 隐私模式或旧版本数据异常，沿用表单中的默认值。
	}

	// 只计算正文结束前的可滚动距离，评论加载和侧栏高度不会改变进度。
	function readingDistance(content: HTMLElement) {
		const bottom = content.getBoundingClientRect().bottom + scrollY;
		return Math.max(1, bottom - innerHeight);
	}

	function changeSettings() {
		if (!article) return;
		const position = scrollY / readingDistance(article);
		applySettings();
		if (position > 0 && position < 1) {
			window.scrollTo({
				top: position * readingDistance(article),
				behavior: "instant",
			});
		}
		try {
			localStorage.setItem(
				preferencesKey,
				JSON.stringify({
					size: size.valueAsNumber,
					spacing: spacing.valueAsNumber,
					focus: focus.checked,
				}),
			);
		} catch {
			// 当前页面仍会应用用户选择。
		}
	}

	settings.addEventListener("input", changeSettings);
	settings.addEventListener("reset", (event) => {
		event.preventDefault();
		size.value = size.defaultValue;
		spacing.value = spacing.defaultValue;
		focus.checked = focus.defaultChecked;
		changeSettings();
	});
	open.addEventListener("click", () => {
		// 复用桌面目录的层级、标题和当前章节，保留原生锚点与浏览器历史。
		const anchors = document.querySelectorAll("#toc table-of-contents a");
		links.replaceChildren(
			...Array.from(anchors, (link) => link.cloneNode(true)),
		);
		outline.hidden = !anchors.length;
		open.focus({ preventScroll: true });
		panel.showModal();
		const current = links.querySelector<HTMLElement>("[aria-current]");
		if (current) {
			links.scrollTop =
				current.getBoundingClientRect().top -
				links.getBoundingClientRect().top -
				links.clientHeight / 3;
		}
	});
	panel.addEventListener("click", (event) => {
		const target = event.target;
		if (
			target === panel ||
			(target instanceof Element && target.closest("#reading-close, a"))
		) {
			panel.close();
		}
	});

	function save() {
		window.clearTimeout(timer);
		timer = 0;
		if (article && furthest > previous) {
			saveReadingProgress(pathname, furthest);
			previous = furthest;
		}
	}

	function paint() {
		frame = 0;
		if (!article) return;
		const distance = readingDistance(article);
		const ratio = Math.min(1, Math.max(0, scrollY / distance));
		const percent = scrollY >= distance - 0.5 ? 100 : Math.floor(ratio * 100);
		progress.style.transform = `scaleX(${ratio})`;
		progress.setAttribute("aria-valuenow", String(percent));
		// 在窄屏上为评论框右下角的登录、提交按钮留出空间。
		const rect = comments?.getBoundingClientRect();
		root.classList.toggle(
			"reading-over-comments",
			!!rect &&
				rect.right > innerWidth - 72 &&
				rect.top < innerHeight &&
				rect.bottom > innerHeight - 160,
		);
		if (scrollY > 80 || location.hash) resume.hidden = true;
		if (percent > furthest && scrollY > 0) {
			furthest = percent;
			if (!timer) timer = window.setTimeout(save, 500);
		}
	}

	function schedule() {
		if (article && !frame) frame = requestAnimationFrame(paint);
	}

	function continueReading() {
		if (!article || previous < 1 || previous >= 100 || location.hash) return;
		resume.hidden = true;
		window.scrollTo({
			top: (readingDistance(article) * previous) / 100,
			behavior: "instant",
		});
	}

	resume.addEventListener("click", continueReading);
	const resize = new ResizeObserver(schedule);
	function leave() {
		save();
		cancelAnimationFrame(frame);
		frame = 0;
		article = null;
		comments = null;
		root.classList.remove("reading-over-comments");
		resize.disconnect();
		panel.close();
		links.replaceChildren();
		tools.hidden = true;
	}

	function enter(event?: Event) {
		article = document.querySelector("#post-container .markdown-content");
		tools.hidden = !article;
		if (!article) return;

		comments = document.querySelector("blog-comments");
		if (comments) resize.observe(comments);
		pathname = location.pathname;
		previous = getReadingProgress(pathname)?.percent ?? 0;
		furthest = previous;
		const fromHistory =
			event instanceof CustomEvent
				? event.detail.visit.history.popstate
				: performance
						.getEntriesByType("navigation")
						.some(
							(entry) =>
								(entry as PerformanceNavigationTiming).type === "back_forward",
						);
		const url = new URL(location.href);
		resume.hidden = !previous || previous === 100 || !!url.hash || fromHistory;
		resume.textContent = `继续阅读 · ${previous}%`;
		if (url.searchParams.get("resume") === "1") {
			// 仅处理读者主动点击的续读链接，保留历史项标识和其他查询参数。
			url.searchParams.delete("resume");
			const path = url.pathname + url.search + url.hash;
			const state = history.state;
			history.replaceState(
				state?.source === "swup" ? { ...state, url: path } : state,
				"",
				path,
			);
			if (window.swup?.location) window.swup.location.search = url.search;
			if (!fromHistory && !url.hash) continueReading();
		}
		resize.observe(article);
		schedule();
	}

	window.addEventListener("scroll", schedule, { passive: true });
	window.addEventListener("resize", schedule);
	window.addEventListener("hashchange", schedule);
	window.addEventListener("pagehide", save);
	document.addEventListener("visibilitychange", () => {
		if (document.hidden) save();
	});
	document.addEventListener("swup:visit:start", leave);
	// 在 Swup 根据锚点定位之前恢复版式，避免专注模式切换造成错位。
	document.addEventListener("swup:content:replace", (event) => {
		applySettings();
		if (!(event instanceof CustomEvent)) return;
		const { visit } = event.detail;
		const url = new URL(location.href);
		if (
			visit.history.popstate ||
			url.hash ||
			url.searchParams.get("resume") !== "1" ||
			!document.querySelector("#post-container .markdown-content")
		)
			return;
		const record = getReadingProgress(url.pathname);
		// 滚动插件会在下一帧重置至页首。仅本次有效的续读请求由阅读工具定位。
		if (record && record.percent < 100) visit.scroll.reset = false;
	});
	document.addEventListener("swup:visit:end", enter);
	applySettings();
	enter();
}
