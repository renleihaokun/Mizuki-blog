/**
 * 相册页加载协调器
 * 处理封面/照片骨架屏状态切换、缓存命中无闪烁显示、
 * 卡片入场后锁定状态、大相册分批渲染以及 Fancybox 全量预览。
 */

import { getDefaultFancyboxConfig } from "./core/swup-config";

type FancyboxModule = {
	Fancybox: {
		show: (
			slides: Array<{ src: string; type: "image" }>,
			options: Record<string, any>,
		) => void;
	};
};

const BATCH_SIZE = 24;

let activeObserver: IntersectionObserver | null = null;
let settleTimer: ReturnType<typeof setTimeout> | null = null;
let cachedFancybox: FancyboxModule["Fancybox"] | null = null;
let fancyboxLoadPromise: Promise<FancyboxModule["Fancybox"]> | null = null;

function isReducedMotionPreferred(): boolean {
	return (
		typeof window !== "undefined" &&
		window.matchMedia("(prefers-reduced-motion: reduce)").matches
	);
}

function loadFancybox(): Promise<FancyboxModule["Fancybox"]> {
	if (cachedFancybox) {
		return Promise.resolve(cachedFancybox);
	}
	if (!fancyboxLoadPromise) {
		fancyboxLoadPromise = (async () => {
			const mod = (await import("@fancyapps/ui")) as unknown as FancyboxModule;
			await import("@fancyapps/ui/dist/fancybox/fancybox.css");
			cachedFancybox = mod.Fancybox;
			return cachedFancybox;
		})().catch((error) => {
			fancyboxLoadPromise = null;
			throw error;
		});
	}
	return fancyboxLoadPromise;
}

/**
 * 为容器内的所有相册图片容器绑定加载状态切换
 */
export function bindAlbumMedia(root: ParentNode = document): void {
	const shells = root.querySelectorAll<HTMLElement>(".album-media-shell");

	shells.forEach((shell) => {
		if (shell.dataset.albumBound === "true") {
			return;
		}

		const img = shell.querySelector<HTMLImageElement>("img.album-media-img");
		if (!img) {
			return;
		}

		shell.dataset.albumBound = "true";

		if (img.complete && img.naturalWidth > 0) {
			shell.dataset.imgState = "instant";
			return;
		}

		if (img.complete && img.naturalWidth === 0 && img.getAttribute("src")) {
			shell.dataset.imgState = "error";
			return;
		}

		if (!shell.dataset.imgState) {
			shell.dataset.imgState = "loading";
		}

		const revealLoaded = () => {
			if (shell.isConnected) {
				shell.dataset.imgState = "loaded";
			}
		};

		const handleLoad = () => {
			if (typeof img.decode === "function") {
				img.decode().then(revealLoaded, revealLoaded);
			} else {
				revealLoaded();
			}
		};

		const handleError = () => {
			if (shell.isConnected) {
				shell.dataset.imgState = "error";
			}
		};

		img.addEventListener("load", handleLoad, { once: true });
		img.addEventListener("error", handleError, { once: true });
	});
}

/**
 * 卡片入场动画结束后锁定为 settled，避免筛选切换 display 时重播动画
 */
function bindAlbumCardSettlement(root: ParentNode = document): void {
	const cards = root.querySelectorAll<HTMLElement>(".album-card");
	if (cards.length === 0) {
		return;
	}

	const reducedMotion = isReducedMotionPreferred();

	cards.forEach((card) => {
		if (card.dataset.albumSettleBound === "true") {
			return;
		}
		card.dataset.albumSettleBound = "true";

		if (reducedMotion) {
			card.classList.add("is-settled");
			return;
		}

		card.addEventListener(
			"animationend",
			() => {
				card.classList.add("is-settled");
			},
			{ once: true },
		);
	});

	if (!reducedMotion) {
		if (settleTimer !== null) {
			clearTimeout(settleTimer);
		}
		settleTimer = setTimeout(() => {
			settleTimer = null;
			cards.forEach((card) => {
				if (card.isConnected) {
					card.classList.add("is-settled");
				}
			});
		}, 900);
	}

	const filterContainer = document.querySelector<HTMLElement>(
		"#albums-grid",
	)?.parentElement;
	const filterTabs = filterContainer?.querySelectorAll<HTMLElement>(
		".filter-tabs-item",
	);

	filterTabs?.forEach((tab) => {
		if (tab.dataset.albumSettleClickBound === "true") {
			return;
		}
		tab.dataset.albumSettleClickBound = "true";
		tab.addEventListener("click", () => {
			cards.forEach((card) => {
				card.classList.add("is-settled");
			});
		});
	});
}

function updateLoadedCount(
	counter: HTMLElement | null,
	loaded: number,
	total: number,
): void {
	if (!counter) {
		return;
	}
	counter.textContent = `${loaded} / ${total}`;
}

/**
 * 初始化大相册分批渲染（<template> + IntersectionObserver）
 */
function setupProgressiveGallery(): void {
	const gallery = document.querySelector<HTMLElement>(".gallery-masonry");
	const lazyStore = document.getElementById(
		"album-lazy-store",
	) as HTMLTemplateElement | null;
	const sentinel = document.getElementById("album-load-sentinel");

	if (!gallery || !lazyStore || !sentinel) {
		return;
	}

	if (sentinel.dataset.albumBound === "true") {
		return;
	}
	sentinel.dataset.albumBound = "true";

	const loadMoreBtn = document.getElementById("album-load-more");
	const counter = document.getElementById("album-loaded-count");
	const totalCount =
		gallery.querySelectorAll(".gallery-photo-card").length +
		lazyStore.content.children.length;

	const finishLoading = () => {
		sentinel.classList.add("hidden");
		if (activeObserver) {
			activeObserver.disconnect();
			activeObserver = null;
		}
	};

	const appendNextBatch = () => {
		if (lazyStore.content.children.length === 0) {
			finishLoading();
			return;
		}

		const fragment = document.createDocumentFragment();
		let moved = 0;
		while (lazyStore.content.firstChild && moved < BATCH_SIZE) {
			fragment.appendChild(lazyStore.content.firstChild);
			moved++;
		}

		gallery.appendChild(fragment);
		bindAlbumMedia(gallery);

		const loadedCount =
			gallery.querySelectorAll(".gallery-photo-card").length;
		updateLoadedCount(counter, loadedCount, totalCount);

		if (lazyStore.content.children.length === 0) {
			finishLoading();
		}
	};

	updateLoadedCount(
		counter,
		gallery.querySelectorAll(".gallery-photo-card").length,
		totalCount,
	);

	if (lazyStore.content.children.length === 0) {
		finishLoading();
		return;
	}

	loadMoreBtn?.addEventListener("click", () => {
		appendNextBatch();
	});

	if (typeof IntersectionObserver !== "undefined") {
		activeObserver = new IntersectionObserver(
			(entries) => {
				if (entries.some((entry) => entry.isIntersecting)) {
					appendNextBatch();
				}
			},
			{ rootMargin: "320px 0px" },
		);
		activeObserver.observe(sentinel);
	}
}

/**
 * 大相册模式下直接从已挂载节点与 <template> 收集全量照片列表，
 * 既避免 HTML 重复输出一份 JSON 清单，也确保未挂载照片可在灯箱内翻阅。
 */
function setupManifestLightbox(): void {
	const gallery = document.querySelector<HTMLElement>(".gallery-masonry");
	const lazyStore = document.getElementById(
		"album-lazy-store",
	) as HTMLTemplateElement | null;

	if (!gallery || !lazyStore) {
		return;
	}

	if (gallery.dataset.manifestLightboxBound === "true") {
		return;
	}

	const triggers = [
		...gallery.querySelectorAll<HTMLElement>("[data-album-photo-index]"),
		...lazyStore.content.querySelectorAll<HTMLElement>(
			"[data-album-photo-index]",
		),
	];

	if (triggers.length === 0) {
		return;
	}

	gallery.dataset.manifestLightboxBound = "true";

	const slides = triggers
		.map((el) => ({
			index: Number.parseInt(el.dataset.albumPhotoIndex || "0", 10),
			src: el.getAttribute("href") || "",
		}))
		.filter((item) => item.src.length > 0)
		.sort((a, b) => a.index - b.index)
		.map((item) => ({
			src: item.src,
			type: "image" as const,
		}));

	if (slides.length === 0) {
		return;
	}

	gallery.addEventListener("click", (event) => {
		const trigger = (event.target as Element | null)?.closest<HTMLElement>(
			"[data-album-photo-index]",
		);
		if (!trigger) {
			return;
		}

		event.preventDefault();
		const index = Number.parseInt(
			trigger.dataset.albumPhotoIndex || "0",
			10,
		);
		const startIndex = Number.isNaN(index) ? 0 : index;

		loadFancybox()
			.then((Fancybox) => {
				Fancybox.show(slides, {
					...getDefaultFancyboxConfig(),
					startIndex,
				});
			})
			.catch(() => {
				const href = trigger.getAttribute("href");
				if (href) {
					window.open(href, "_blank", "noopener,noreferrer");
				}
			});
	});
}

/**
 * 初始化当前页面的相册加载逻辑（幂等，非相册页会快速退出）
 */
export function initAlbumPage(): void {
	if (
		!document.querySelector(".album-media-shell") &&
		!document.getElementById("albums-grid") &&
		!document.querySelector(".gallery-masonry")
	) {
		return;
	}

	bindAlbumMedia(document);
	bindAlbumCardSettlement(document);
	setupManifestLightbox();
	setupProgressiveGallery();
}

/**
 * 清理相册页活动观察器（在 Swup 切换离开前调用）
 */
export function cleanupAlbumPage(): void {
	if (activeObserver) {
		activeObserver.disconnect();
		activeObserver = null;
	}
	if (settleTimer !== null) {
		clearTimeout(settleTimer);
		settleTimer = null;
	}
}
