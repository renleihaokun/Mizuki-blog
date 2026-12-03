#!/usr/bin/env node
/**
 * 构建产物校验：canonical 与 sitemap 的一致性
 *
 * 背景：文章同时存在 `/posts/<文件名>/`（兼容路由）与自定义 permalink 两个可访问地址。
 * 修复前两条路由各自 canonical 自己，sitemap 也把两份都提交给搜索引擎，
 * 等于主动制造重复内容。这个脚本把修复结果固定下来，防止回归：
 *
 *   1. 每个 HTML 都有且只有一个 canonical，且指向本站；
 *   2. canonical 指向的页面在产物里真实存在，并且自己 canonical 自己；
 *   3. 非权威页面（P != canonical）不得出现在 sitemap 里；
 *   4. sitemap 无重复 URL，且每个 URL 都有对应产物。
 *
 * 用法：node scripts/verify-build.mjs [dist]
 * 退出码：0 = 通过，1 = 有问题
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const distDir = path.resolve(rootDir, process.argv[2] || "dist");

const CANONICAL_PATTERN = /<link\b[^>]*\brel="canonical"[^>]*>/gi;
const HREF_PATTERN = /\bhref="([^"]+)"/i;
const LOC_PATTERN = /<loc>([^<]+)<\/loc>/g;

// 这些页面本来就不进 sitemap：404、以及 featurePages 关掉后只剩跳转占位页的板块
const SITEMAP_ALLOWLIST = new Set([
	"/404/",
	"/anime/",
	"/projects/",
	"/skills/",
]);

const errors = [];
const warnings = [];

function fail(message) {
	errors.push(message);
}

function readSiteUrl() {
	const configPath = path.join(rootDir, "src/config.ts");
	if (!fs.existsSync(configPath)) {
		fail("找不到 src/config.ts，无法确定站点域名");
		return null;
	}

	const match = fs
		.readFileSync(configPath, "utf8")
		.match(/siteURL:\s*["']([^"']+)["']/);
	if (!match) {
		fail("src/config.ts 里找不到 siteURL");
		return null;
	}

	return new URL(match[1]);
}

function listHtmlFiles(dir) {
	const result = [];
	const stack = [dir];

	while (stack.length > 0) {
		const current = stack.pop();
		for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
			const fullPath = path.join(current, entry.name);
			if (entry.isDirectory()) {
				stack.push(fullPath);
			} else if (entry.name.endsWith(".html")) {
				result.push(fullPath);
			}
		}
	}

	return result.sort();
}

/** 由产物文件路径反推它对外暴露的 URL 路径 */
function toPagePath(filePath) {
	const relative = path.relative(distDir, filePath).split(path.sep).join("/");
	if (relative === "index.html") {
		return "/";
	}
	// 404.html 在静态托管上对外就是 /404/
	if (relative === "404.html") {
		return "/404/";
	}
	if (relative.endsWith("/index.html")) {
		return `/${relative.slice(0, -"index.html".length)}`;
	}
	return `/${relative}`;
}

/** canonical 路径是否能在产物里落地（兼容 /x/ 与 /x.html） */
function canonicalExists(pathname) {
	const clean = pathname.replace(/^\/+/, "");
	if (!clean) {
		return fs.existsSync(path.join(distDir, "index.html"));
	}

	return [
		path.join(distDir, clean, "index.html"),
		path.join(distDir, `${clean.replace(/\/+$/, "")}.html`),
		path.join(distDir, clean),
	].some((candidate) => fs.existsSync(candidate));
}

/** canonical / sitemap 里的 URL 路径要先解码，才能和文件系统里的中文、空格路径对上 */
function decodePath(pathname) {
	try {
		return decodeURIComponent(pathname);
	} catch {
		return pathname;
	}
}

function normalizePath(pathname) {
	const decoded = decodePath(pathname);
	if (decoded === "/") {
		return decoded;
	}
	return decoded.endsWith("/") ? decoded : `${decoded}/`;
}

function readSitemapUrls() {
	// @astrojs/sitemap 会按 45000 条分片，这里把所有分片都读进来
	const names = fs
		.readdirSync(distDir)
		.filter((name) => /^sitemap-\d+\.xml$/.test(name))
		.sort();

	if (names.length === 0) {
		fail("dist 里没有 sitemap-*.xml，无法校验");
		return [];
	}

	const urls = [];
	for (const name of names) {
		const content = fs.readFileSync(path.join(distDir, name), "utf8");
		for (const match of content.matchAll(LOC_PATTERN)) {
			urls.push(match[1]);
		}
	}

	return urls;
}

function main() {
	if (!fs.existsSync(distDir)) {
		console.error(`✗ 找不到构建产物目录：${distDir}`);
		process.exit(1);
	}

	const siteUrl = readSiteUrl();
	if (!siteUrl) {
		report();
		return;
	}

	const htmlFiles = listHtmlFiles(distDir);
	if (htmlFiles.length === 0) {
		fail("dist 里没有任何 HTML，构建可能失败了");
		report();
		return;
	}

	/** 页面路径 -> canonical 路径 */
	const pages = new Map();
	/** canonical 路径 -> 声称它是权威地址的页面 */
	const authorities = new Map();

	for (const file of htmlFiles) {
		const pagePath = normalizePath(toPagePath(file));
		const html = fs.readFileSync(file, "utf8");
		const canonicalTags = [...html.matchAll(CANONICAL_PATTERN)];

		if (canonicalTags.length === 0) {
			fail(`${pagePath} 没有 canonical 标签`);
			continue;
		}
		if (canonicalTags.length > 1) {
			fail(`${pagePath} 有 ${canonicalTags.length} 个 canonical 标签`);
			continue;
		}

		const href = canonicalTags[0][0].match(HREF_PATTERN)?.[1];
		if (!href) {
			fail(`${pagePath} 的 canonical 标签里没有 href`);
			continue;
		}

		let canonical;
		try {
			canonical = new URL(href.replace(/&amp;/g, "&"));
		} catch {
			fail(`${pagePath} 的 canonical 不是合法 URL：${href}`);
			continue;
		}

		if (canonical.origin !== siteUrl.origin) {
			fail(
				`${pagePath} 的 canonical 域名不对：${canonical.origin}（应为 ${siteUrl.origin}，镜像域名不该把自己声明成权威地址）`,
			);
		}

		const canonicalPath = normalizePath(canonical.pathname);
		pages.set(pagePath, canonicalPath);

		if (!canonicalExists(decodePath(canonical.pathname))) {
			fail(`${pagePath} 的 canonical 指向不存在的页面：${canonical.pathname}`);
		}

		if (canonicalPath === pagePath) {
			authorities.set(canonicalPath, pagePath);
		}
	}

	// 每个 canonical 都必须有一个「自己 canonical 自己」的页面接住
	for (const [pagePath, canonicalPath] of pages) {
		if (canonicalPath !== pagePath && !authorities.has(canonicalPath)) {
			fail(
				`${pagePath} 指向 ${canonicalPath}，但没有任何页面把这个地址当作自己的 canonical`,
			);
		}
	}

	const sitemapUrls = readSitemapUrls();
	const sitemapPaths = new Set();
	for (const url of sitemapUrls) {
		let pathname;
		try {
			pathname = normalizePath(new URL(url).pathname);
		} catch {
			fail(`sitemap 里有非法 URL：${url}`);
			continue;
		}

		if (sitemapPaths.has(pathname)) {
			fail(`sitemap 里有重复 URL：${pathname}`);
		}
		sitemapPaths.add(pathname);

		if (!canonicalExists(pathname)) {
			fail(`sitemap 里的 ${pathname} 在产物里不存在`);
		}
	}

	// 非权威页面不得进 sitemap（这是本次修复的核心）
	for (const [pagePath, canonicalPath] of pages) {
		if (pagePath !== canonicalPath && sitemapPaths.has(pagePath)) {
			fail(
				`重复页面进了 sitemap：${pagePath}（权威地址是 ${canonicalPath}）`,
			);
		}
	}

	// 反向检查：权威页面漏出 sitemap 会静默丢收录，必须 fail。
	// 这是给 sitemap filter 兜底的——排除集合算错时不能悄悄少收文章。
	for (const [pagePath, canonicalPath] of pages) {
		if (pagePath !== canonicalPath) {
			continue;
		}
		if (SITEMAP_ALLOWLIST.has(pagePath)) {
			continue;
		}
		if (!sitemapPaths.has(pagePath)) {
			fail(`权威页面没有进 sitemap：${pagePath}`);
		}
	}

	// 权威页面漏进 sitemap 只算提醒：功能页被主动排除是合法的
	for (const pathname of sitemapPaths) {
		if (!pages.has(pathname)) {
			warnings.push(`sitemap 里的 ${pathname} 不是本次构建出的页面`);
		}
	}

	console.log(`  页面数：${htmlFiles.length}，sitemap：${sitemapPaths.size}`);
	report();
}

function report() {
	for (const warning of warnings) {
		console.warn(`  ⚠ ${warning}`);
	}

	if (errors.length === 0) {
		console.log("✓ 构建产物校验通过：canonical 唯一、sitemap 无重复内容");
		process.exit(0);
	}

	console.error(`\n✗ 构建产物校验失败（${errors.length} 项）：\n`);
	for (const error of errors) {
		console.error(`  - ${error}`);
	}
	process.exit(1);
}

main();
