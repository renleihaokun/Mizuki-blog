#!/usr/bin/env node
/**
 * 文档完整性检查
 *
 * 检查全部项目 Markdown 的相对链接、页内锚点、pnpm 命令、代码路径、
 * Node/pnpm 版本。负向 fixture 用于证明每类规则确实会失败。
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const packageJson = JSON.parse(fs.readFileSync(path.join(rootDir, "package.json"), "utf8"));
const packageScripts = new Set(Object.keys(packageJson.scripts));
const ignoredDirs = new Set(["node_modules", "dist", ".astro", ".git", ".lighthouseci", ".temp", ".workbuddy", "fixtures"]);
const linkPattern = /!?\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
const fencePattern = /^\s*(?:```|~~~)/;
const commandPattern = /\bpnpm(?:\s+run)?\s+([a-z][\w:.-]*)/gi;
const pathPattern = /`((?:src|scripts|docs|public|\.github)\/[^`\s]+)`/g;

function listMarkdownFiles(dir) {
	const result = [];
	const stack = [dir];
	while (stack.length > 0) {
		const current = stack.pop();
		for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
			const fullPath = path.join(current, entry.name);
			if (entry.isDirectory()) {
				if (!ignoredDirs.has(entry.name)) stack.push(fullPath);
			} else if (/\.mdx?$/i.test(entry.name)) {
				result.push(fullPath);
			}
		}
	}
	return result.sort();
}

function slugifyHeading(text) {
	return text
		.trim()
		.toLowerCase()
		.replace(/[\x60*_~]/g, "")
		.replace(/<[^>]*>/g, "")
		.replace(/[^\p{L}\p{N}\s-]/gu, "")
		.replace(/\s+/g, "-")
		.replace(/-+/g, "-")
		.replace(/^-|-$/g, "");
}

function listAnchors(filePath) {
	const anchors = new Set();
	let inFence = false;
	for (const line of fs.readFileSync(filePath, "utf8").split(/\r?\n/)) {
		if (fencePattern.test(line)) {
			inFence = !inFence;
			continue;
		}
		if (inFence) continue;
		const match = line.match(/^#{1,6}\s+(.+?)\s*#*$/);
		if (match) anchors.add(slugifyHeading(match[1]));
	}
	return anchors;
}

function checkFile(filePath) {
	const failures = [];
	const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
	const fileDir = path.dirname(filePath);
	const anchorCache = new Map();
	let inFence = false;

	lines.forEach((line, index) => {
		if (fencePattern.test(line)) {
			inFence = !inFence;
			return;
		}
		if (!inFence) {
			for (const match of line.matchAll(linkPattern)) {
			const rawTarget = match[1].trim();
			if (!rawTarget || /^[a-z][a-z0-9+.-]*:/i.test(rawTarget) || rawTarget.startsWith("/")) continue;

			const [rawPath, rawAnchor = ""] = rawTarget.split("#", 2);
			const target = decodeURIComponent((rawPath || "").split("?")[0]);
			const resolved = target ? path.resolve(fileDir, target) : filePath;
			let anchorFile = resolved;

			if (!fs.existsSync(resolved)) {
				failures.push({ file: path.relative(rootDir, filePath), line: index + 1, message: `missing path: ${rawTarget}` });
				continue;
			}
			if (fs.statSync(resolved).isDirectory()) {
				const indexFile = path.join(resolved, "index.md");
				if (fs.existsSync(indexFile)) anchorFile = indexFile;
			}
			if (rawAnchor) {
				if (!anchorCache.has(anchorFile)) anchorCache.set(anchorFile, listAnchors(anchorFile));
				if (!anchorCache.get(anchorFile).has(decodeURIComponent(rawAnchor).toLowerCase())) {
					failures.push({ file: path.relative(rootDir, filePath), line: index + 1, message: `missing anchor: ${rawTarget}` });
				}
			}
			}
		}

		for (const match of line.matchAll(commandPattern)) {
			if (["exec", "add", "install", "dlx"].includes(match[1])) continue;
			if (!packageScripts.has(match[1])) {
				failures.push({ file: path.relative(rootDir, filePath), line: index + 1, message: `unknown pnpm script: ${match[1]}` });
			}
		}

		for (const match of line.matchAll(pathPattern)) {
			const target = match[1].replace(/[/:.,]+$/, "").replace(/<[^>]+>/g, "x");
			if (target.includes("<") || target.includes(">")) continue;
			if (!fs.existsSync(path.resolve(rootDir, target))) {
				failures.push({ file: path.relative(rootDir, filePath), line: index + 1, message: `missing code path: ${target}` });
			}
		}
	});
	return failures;
}

function checkVersionFacts(filePath) {
	const text = fs.readFileSync(filePath, "utf8");
	const failures = [];
	const nodeEngine = packageJson.engines?.node || "";
	const pnpmVersion = packageJson.packageManager?.split("@").pop() || "";
	for (const match of text.matchAll(/Node(?:\.js)?\s*(?:(?:版本|version)\s*)?(?:>=?|≤|>=)?\s*(\d+(?:\.\d+){0,2})/gi)) {
		if (!nodeEngine.includes(match[1])) {
			failures.push({ file: path.relative(rootDir, filePath), line: 1, message: `stale Node version: ${match[1]} (package.json: ${nodeEngine})` });
		}
	}
	for (const match of text.matchAll(/pnpm\s*(?:@|版本\s*|version\s*|[:=]\s*)?(\d+\.\d+\.\d+)/gi)) {
		if (match[1] !== pnpmVersion) {
			failures.push({ file: path.relative(rootDir, filePath), line: 1, message: `stale pnpm version: ${match[1]} (package.json: ${pnpmVersion})` });
		}
	}
	return failures;
}

function runSelfTests() {
	const fixtureDir = path.join(rootDir, "scripts", "fixtures", "docs-check");
	const fixtures = [
		["missing-path.md", "missing path"],
		["missing-anchor.md", "missing anchor"],
		["bad-command.md", "unknown pnpm script"],
		["stale-version.md", "stale Node version"],
		["missing-code-path.md", "missing code path"],
	];
	for (const [name, expected] of fixtures) {
		const file = path.join(fixtureDir, name);
		const found = [...checkFile(file), ...checkVersionFacts(file)].some((failure) => failure.message.includes(expected));
		if (!found) throw new Error(`文档检查自测失败：${name} 未触发 ${expected}`);
	}
}

function main() {
	const files = listMarkdownFiles(rootDir).filter((file) => !file.startsWith(path.join(rootDir, "src", "content")));
	runSelfTests();
	const failures = files.flatMap((file) => [...checkFile(file), ...checkVersionFacts(file)]);
	if (failures.length === 0) {
		console.log(`✓ 文档完整性检查通过（${files.length} 个文件）`);
		return;
	}
	console.error(`✗ 发现 ${failures.length} 处文档问题：\n`);
	for (const failure of failures) console.error(`  ${failure.file}:${failure.line} -> ${failure.message}`);
	process.exitCode = 1;
}

main();
