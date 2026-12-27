/**
 * 纯净阅读模式控制器
 *
 * 设计要点：
 * - 单一事实源：html/body 上的 .reading-mode 类
 * - 原地布局重组（不克隆 DOM），保留评论、加密解密状态、Fancybox 与 TOC
 * - 切换瞬间使用视口锚点补偿 scrollTop，避免收起 Banner 与改宽造成跳屏
 * - 不持久化激活态（刷新恢复默认站点布局），仅持久化字号与宽窄偏好
 */

type WidthPreset = "standard" | "wide";

interface ReadingModePrefs {
	fontScale: number;
	widthPreset: WidthPreset;
}

interface ScrollAnchor {
	element: HTMLElement;
	top: number;
}

const STORAGE_KEY = "readingModePrefs";
const READING_CLASS = "reading-mode";
const SWITCHING_CLASS = "reading-mode-switching";
const ENTERING_CHROME_CLASS = "reading-mode-entering-chrome";
const LEAVING_CLASS = "reading-mode-leaving";
const RETURNING_CHROME_CLASS = "reading-mode-returning-chrome";
const SETTLED_CLASS = "reading-mode-settled";

const ENTER_CHROME_DURATION_MS = 195;
const LEAVE_DURATION_MS = 160;
const RETURN_CHROME_DURATION_MS = 300;
const CARD_ENTER_DURATION_MS = 360;
const CARD_EXIT_DURATION_MS = 260;
const CARD_EASING = "cubic-bezier(0.22, 1, 0.36, 1)";

const MIN_FONT_SCALE = 1.0;
const MAX_FONT_SCALE = 1.25;
const FONT_SCALE_STEP = 0.05;
const DEFAULT_PREFS: ReadingModePrefs = {
	fontScale: 1.08,
	widthPreset: "standard",
};

const BLOCK_ANCHOR_SELECTOR =
	"#post-container .markdown-content :is(h1, h2, h3, h4, h5, h6, p, pre, blockquote, table, .katex-display-container)";

let initialized = false;
let swupHooked = false;
let progressRafId: number | null = null;
let cachedShellTop: string | null = null;
let currentPrefs: ReadingModePrefs = { ...DEFAULT_PREFS };
let transitionToken = 0;
let pendingTimerId: number | null = null;
let activeCardAnimation: Animation | null = null;
let isTransitioning = false;

function clampFontScale(value: number): number {
	const rounded = Math.round(value / FONT_SCALE_STEP) * FONT_SCALE_STEP;
	return Number(
		Math.min(MAX_FONT_SCALE, Math.max(MIN_FONT_SCALE, rounded)).toFixed(2),
	);
}

function loadPrefs(): ReadingModePrefs {
	try {
		const raw = localStorage.getItem(STORAGE_KEY);
		if (!raw) {
			return { ...DEFAULT_PREFS };
		}
		const parsed = JSON.parse(raw) as Partial<ReadingModePrefs>;
		const fontScale =
			typeof parsed.fontScale === "number" &&
			Number.isFinite(parsed.fontScale)
				? clampFontScale(parsed.fontScale)
				: DEFAULT_PREFS.fontScale;
		const widthPreset: WidthPreset =
			parsed.widthPreset === "wide" ? "wide" : "standard";
		return { fontScale, widthPreset };
	} catch {
		return { ...DEFAULT_PREFS };
	}
}

function savePrefs(prefs: ReadingModePrefs): void {
	try {
		localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
	} catch {
		// 隐私模式下忽略写入失败
	}
}

function applyPrefs(prefs: ReadingModePrefs): void {
	const root = document.documentElement;
	root.style.setProperty("--reading-font-scale", String(prefs.fontScale));
	root.setAttribute("data-reading-width", prefs.widthPreset);
}

function isReadingModeActive(): boolean {
	return document.documentElement.classList.contains(READING_CLASS);
}

function hasPostContainer(): boolean {
	return document.getElementById("post-container") !== null;
}

function setReadingClasses(active: boolean): void {
	document.documentElement.classList.toggle(READING_CLASS, active);
	document.body.classList.toggle(READING_CLASS, active);
}

function findScrollAnchor(): ScrollAnchor | null {
	if (window.scrollY < 48) {
		return null;
	}
	const elements = document.querySelectorAll<HTMLElement>(
		BLOCK_ANCHOR_SELECTOR,
	);
	const anchorLine = Math.min(180, window.innerHeight * 0.3);
	for (const el of elements) {
		const rect = el.getBoundingClientRect();
		if (rect.height === 0) {
			continue;
		}
		if (rect.bottom > 48 && rect.top <= anchorLine) {
			return { element: el, top: rect.top };
		}
		if (rect.top > anchorLine) {
			return { element: el, top: rect.top };
		}
	}
	return null;
}

function restoreScrollAnchor(anchor: ScrollAnchor | null): void {
	if (!anchor) {
		return;
	}
	const newTop = anchor.element.getBoundingClientRect().top;
	const delta = newTop - anchor.top;
	if (Math.abs(delta) > 1) {
		window.scrollTo({
			top: Math.max(0, window.scrollY + delta),
			behavior: "instant",
		});
	}
}

function updateProgress(): void {
	progressRafId = null;
	const fill = document.getElementById("reading-progress-fill");
	if (!fill) {
		return;
	}
	if (!isReadingModeActive()) {
		fill.style.transform = "scaleX(0)";
		return;
	}
	const post = document.getElementById("post-container");
	if (!post) {
		fill.style.transform = "scaleX(0)";
		return;
	}
	const rect = post.getBoundingClientRect();
	const scrollable = rect.height - window.innerHeight;
	let ratio: number;
	if (scrollable <= 0) {
		ratio = 1;
	} else {
		ratio = Math.min(1, Math.max(0, -rect.top / scrollable));
	}
	fill.style.transform = `scaleX(${ratio.toFixed(4)})`;
}

function scheduleProgressUpdate(): void {
	if (!isReadingModeActive() || progressRafId !== null) {
		return;
	}
	progressRafId = requestAnimationFrame(updateProgress);
}

function syncToolbarUI(): void {
	const active = isReadingModeActive();

	const toggles = document.querySelectorAll<HTMLButtonElement>(
		"[data-reading-mode-toggle]",
	);
	toggles.forEach((btn) => {
		btn.setAttribute("aria-pressed", String(active));
	});

	const toolbar = document.getElementById("reading-toolbar");
	if (toolbar) {
		toolbar.setAttribute("aria-hidden", String(!active));
	}

	const scaleLabel = document.getElementById("reading-scale-label");
	if (scaleLabel) {
		const pct = Math.round(currentPrefs.fontScale * 100);
		scaleLabel.textContent = `${pct}%`;
	}

	const decBtn = document.querySelector<HTMLButtonElement>(
		'[data-reading-action="font-dec"]',
	);
	if (decBtn) {
		decBtn.disabled = currentPrefs.fontScale <= MIN_FONT_SCALE + 0.001;
	}

	const incBtn = document.querySelector<HTMLButtonElement>(
		'[data-reading-action="font-inc"]',
	);
	if (incBtn) {
		incBtn.disabled = currentPrefs.fontScale >= MAX_FONT_SCALE - 0.001;
	}

	const widthBtn = document.querySelector<HTMLButtonElement>(
		'[data-reading-action="width-toggle"]',
	);
	if (widthBtn) {
		const isWide = currentPrefs.widthPreset === "wide";
		const standardLabel = widthBtn.dataset.labelStandard || "";
		const wideLabel = widthBtn.dataset.labelWide || "";
		const nextLabel = isWide ? standardLabel : wideLabel;
		widthBtn.setAttribute("aria-pressed", String(isWide));
		if (nextLabel) {
			widthBtn.setAttribute("aria-label", nextLabel);
			widthBtn.setAttribute("title", nextLabel);
			const textEl = widthBtn.querySelector<HTMLElement>(
				"[data-reading-width-label]",
			);
			if (textEl) {
				textEl.textContent = isWide ? wideLabel : standardLabel;
			}
		}
	}
}

function clearLayoutInlineOverrides(): void {
	const shell = document.getElementById("main-content-shell");
	if (shell) {
		if (cachedShellTop === null) {
			cachedShellTop = shell.style.top || "";
		}
		shell.style.removeProperty("top");
	}

	const mainGrid = document.getElementById("main-grid");
	if (mainGrid && mainGrid.style.gridTemplateColumns) {
		mainGrid.style.removeProperty("grid-template-columns");
	}

	const rightSidebar = document.querySelector<HTMLElement>(
		".right-sidebar-container",
	);
	if (rightSidebar && rightSidebar.style.display) {
		rightSidebar.style.removeProperty("display");
	}
}

function restoreLayoutAfterExit(): void {
	const shell = document.getElementById("main-content-shell");
	if (shell && cachedShellTop !== null) {
		if (cachedShellTop) {
			shell.style.top = cachedShellTop;
		} else {
			shell.style.removeProperty("top");
		}
	}
	cachedShellTop = null;

	// 不再派发 wallpaper-mode-change，避免 applyWallpaperMode() 反复移除/添加 body 类并强制重排造成闪烁
	// 仅让右侧栏管理器幂等同步用户选择的 list / grid 布局
	if (typeof window.rightSidebarLayout?.syncRightSidebar === "function") {
		window.rightSidebarLayout.syncRightSidebar();
	}

	// 触发一次轻量的 scroll 同步，确保导航栏/TOC/回到顶部按钮状态与当前滚动位置一致
	window.dispatchEvent(new Event("scroll"));
}

function dispatchModeChange(active: boolean): void {
	window.dispatchEvent(
		new CustomEvent("reading-mode:change", { detail: { active } }),
	);
}

function prefersReducedMotion(): boolean {
	return (
		typeof window !== "undefined" &&
		window.matchMedia("(prefers-reduced-motion: reduce)").matches
	);
}

function clampNumber(value: number, min: number, max: number): number {
	return Math.min(max, Math.max(min, value));
}

function cancelPendingTransition(): void {
	transitionToken += 1;
	isTransitioning = false;
	if (pendingTimerId !== null) {
		window.clearTimeout(pendingTimerId);
		pendingTimerId = null;
	}
	if (activeCardAnimation) {
		activeCardAnimation.cancel();
		activeCardAnimation = null;
	}
	document.documentElement.classList.remove(
		ENTERING_CHROME_CLASS,
		LEAVING_CLASS,
		RETURNING_CHROME_CLASS,
	);
}

function animatePostCard(
	firstRect: DOMRect | null,
	duration: number,
	options: {
		minScale: number;
		maxScale: number;
		startOpacity?: number;
		fixedStartScale?: number;
		maxDy?: number;
	},
): void {
	const post = document.getElementById("post-container");
	if (!post || typeof post.animate !== "function" || prefersReducedMotion()) {
		return;
	}
	const {
		minScale,
		maxScale,
		startOpacity = 0.78,
		fixedStartScale,
		maxDy = 48,
	} = options;
	const lastRect = post.getBoundingClientRect();
	const rawDy = firstRect ? firstRect.top - lastRect.top : 18;
	const dy = clampNumber(rawDy, -maxDy, maxDy);
	const rawScale =
		firstRect && lastRect.width > 0
			? firstRect.width / lastRect.width
			: minScale;
	const startScale =
		fixedStartScale ?? clampNumber(rawScale, minScale, maxScale);

	if (activeCardAnimation) {
		activeCardAnimation.cancel();
	}
	const anim = post.animate(
		[
			{
				opacity: startOpacity,
				transform: `translate3d(0, ${dy.toFixed(1)}px, 0) scale(${startScale.toFixed(3)})`,
			},
			{
				opacity: 1,
				transform: "translate3d(0, 0, 0) scale(1)",
			},
		],
		{
			duration,
			easing: CARD_EASING,
		},
	);
	activeCardAnimation = anim;
	anim.onfinish = () => {
		if (activeCardAnimation === anim) {
			activeCardAnimation = null;
		}
	};
}

function runWithoutTransitions(fn: () => void): void {
	const root = document.documentElement;
	root.classList.add(SWITCHING_CLASS);
	fn();
	void document.body.offsetHeight;
	requestAnimationFrame(() => {
		root.classList.remove(SWITCHING_CLASS);
	});
}

function enterReadingMode(): void {
	if (!hasPostContainer() || isReadingModeActive() || isTransitioning) {
		return;
	}
	cancelPendingTransition();
	const token = transitionToken;
	const anchor = findScrollAnchor();
	const post = document.getElementById("post-container");
	const firstRect = post ? post.getBoundingClientRect() : null;
	applyPrefs(currentPrefs);

	const applyEnter = (withCardAnim: boolean) => {
		runWithoutTransitions(() => {
			clearLayoutInlineOverrides();
			setReadingClasses(true);
			syncToolbarUI();
			restoreScrollAnchor(anchor);
		});
		dispatchModeChange(true);
		updateProgress();
		if (withCardAnim) {
			animatePostCard(firstRect, CARD_ENTER_DURATION_MS, {
				minScale: 0.9,
				maxScale: 0.985,
				startOpacity: 0.78,
			});
		}
	};

	if (prefersReducedMotion()) {
		applyEnter(false);
		return;
	}

	isTransitioning = true;
	document.documentElement.classList.add(ENTERING_CHROME_CLASS);
	pendingTimerId = window.setTimeout(() => {
		if (token !== transitionToken) {
			return;
		}
		pendingTimerId = null;
		isTransitioning = false;
		document.documentElement.classList.remove(ENTERING_CHROME_CLASS);
		if (!hasPostContainer()) {
			return;
		}
		applyEnter(true);
	}, ENTER_CHROME_DURATION_MS);
}

function exitReadingMode(
	options: { restoreScroll?: boolean; immediate?: boolean } = {},
): void {
	const { restoreScroll = true, immediate = false } = options;
	if (
		!immediate &&
		isTransitioning &&
		document.documentElement.classList.contains(LEAVING_CLASS)
	) {
		return;
	}
	cancelPendingTransition();
	if (!isReadingModeActive()) {
		return;
	}

	const token = transitionToken;
	const anchor = restoreScroll ? findScrollAnchor() : null;
	const post = document.getElementById("post-container");
	const firstRect = post ? post.getBoundingClientRect() : null;

	const applyExit = (withChromeAnim: boolean) => {
		runWithoutTransitions(() => {
			// 先锁定外围元素的 onload-animation，再解除 display: none，防止子卡片闪烁重播
			document.documentElement.classList.add(SETTLED_CLASS);
			setReadingClasses(false);
			restoreLayoutAfterExit();
			syncToolbarUI();
			if (restoreScroll) {
				restoreScrollAnchor(anchor);
			}
		});
		dispatchModeChange(false);
		updateProgress();

		if (withChromeAnim) {
			document.documentElement.classList.add(RETURNING_CHROME_CLASS);
			// 从退出第一阶段结束时的 scale(0.988) / opacity(0.88) 平滑回到 1，避免先弹大到 1.05 再缩回
			animatePostCard(firstRect, CARD_EXIT_DURATION_MS, {
				minScale: 0.988,
				maxScale: 1,
				fixedStartScale: 0.988,
				startOpacity: 0.88,
				maxDy: 28,
			});
			pendingTimerId = window.setTimeout(() => {
				if (token !== transitionToken) {
					return;
				}
				pendingTimerId = null;
				document.documentElement.classList.remove(
					RETURNING_CHROME_CLASS,
				);
			}, RETURN_CHROME_DURATION_MS);
		}
	};

	if (immediate || prefersReducedMotion()) {
		applyExit(false);
		return;
	}

	isTransitioning = true;
	document.documentElement.classList.add(LEAVING_CLASS);
	pendingTimerId = window.setTimeout(() => {
		if (token !== transitionToken) {
			return;
		}
		pendingTimerId = null;
		isTransitioning = false;
		document.documentElement.classList.remove(LEAVING_CLASS);
		applyExit(true);
	}, LEAVE_DURATION_MS);
}

function toggleReadingMode(): void {
	if (isReadingModeActive()) {
		exitReadingMode();
	} else {
		enterReadingMode();
	}
}

function adjustFontScale(delta: number): void {
	const anchor = isReadingModeActive() ? findScrollAnchor() : null;
	currentPrefs = {
		...currentPrefs,
		fontScale: clampFontScale(currentPrefs.fontScale + delta),
	};
	applyPrefs(currentPrefs);
	savePrefs(currentPrefs);
	syncToolbarUI();
	if (anchor) {
		window.setTimeout(() => {
			restoreScrollAnchor(anchor);
			scheduleProgressUpdate();
		}, 190);
	}
}

function toggleWidthPreset(): void {
	currentPrefs = {
		...currentPrefs,
		widthPreset: currentPrefs.widthPreset === "wide" ? "standard" : "wide",
	};
	applyPrefs(currentPrefs);
	savePrefs(currentPrefs);
	syncToolbarUI();
	if (isReadingModeActive()) {
		window.setTimeout(scheduleProgressUpdate, 340);
	}
}

function isEditableElement(target: EventTarget | null): boolean {
	if (!(target instanceof HTMLElement)) {
		return false;
	}
	const tag = target.tagName;
	return (
		tag === "INPUT" ||
		tag === "TEXTAREA" ||
		tag === "SELECT" ||
		target.isContentEditable
	);
}

function hasBlockingOverlay(): boolean {
	const selectors = [
		".floating-toc-panel.show",
		"#search-panel:not(.float-panel-closed)",
		"#display-setting:not(.float-panel-closed)",
		"#nav-menu-panel:not(.float-panel-closed)",
		"#mobile-toc-panel:not(.float-panel-closed)",
		".fancybox__container",
		'[role="dialog"][aria-modal="true"]',
		".music-player.expanded",
		".music-player-fab-anchor",
	];
	return selectors.some((selector) => document.querySelector(selector));
}

function handleDocumentClick(event: MouseEvent): void {
	const target = event.target;
	if (!(target instanceof Element)) {
		return;
	}

	if (target.closest("[data-reading-mode-toggle]")) {
		event.preventDefault();
		toggleReadingMode();
		return;
	}

	const actionEl = target.closest<HTMLElement>("[data-reading-action]");
	if (!actionEl) {
		return;
	}

	const action = actionEl.dataset.readingAction;
	switch (action) {
		case "exit":
			exitReadingMode();
			break;
		case "font-dec":
			adjustFontScale(-FONT_SCALE_STEP);
			break;
		case "font-inc":
			adjustFontScale(FONT_SCALE_STEP);
			break;
		case "width-toggle":
			toggleWidthPreset();
			break;
	}
}

function handleKeydownCapture(event: KeyboardEvent): void {
	if (event.key !== "Escape" || !isReadingModeActive()) {
		return;
	}
	if (
		event.defaultPrevented ||
		isEditableElement(event.target) ||
		hasBlockingOverlay()
	) {
		return;
	}
	exitReadingMode();
}

function handlePageTransition(): void {
	if (isReadingModeActive()) {
		if (!hasPostContainer()) {
			exitReadingMode({ restoreScroll: false, immediate: true });
		} else {
			cancelPendingTransition();
			clearLayoutInlineOverrides();
			syncToolbarUI();
			updateProgress();
		}
	} else {
		cancelPendingTransition();
		// Swup 切换到新页面时解除锁定，保留正常的首次入场动画
		document.documentElement.classList.remove(SETTLED_CLASS);
		syncToolbarUI();
	}
}

function hookSwup(): void {
	if (swupHooked || !window.swup?.hooks) {
		return;
	}
	swupHooked = true;
	window.swup.hooks.on("content:replace", handlePageTransition);
}

export function initReadingMode(): void {
	currentPrefs = loadPrefs();
	applyPrefs(currentPrefs);
	syncToolbarUI();

	if (initialized) {
		handlePageTransition();
		return;
	}
	initialized = true;

	document.addEventListener("click", handleDocumentClick);
	document.addEventListener("keydown", handleKeydownCapture, true);
	window.addEventListener("scroll", scheduleProgressUpdate, {
		passive: true,
	});
	window.addEventListener("resize", scheduleProgressUpdate, {
		passive: true,
	});
	document.addEventListener("swup:page:view", handlePageTransition);
	document.addEventListener("astro:page-load", handlePageTransition);

	hookSwup();
	if (!swupHooked) {
		document.addEventListener("swup:enable", hookSwup);
	}

	window.readingMode = {
		enter: enterReadingMode,
		exit: exitReadingMode,
		toggle: toggleReadingMode,
		isActive: isReadingModeActive,
		adjustFontScale,
		toggleWidth: toggleWidthPreset,
	};
}
