#!/usr/bin/env node
/**
 * 文档相对链接检查
 *
 * 背景：docs/ 下长期存在指向不存在文件的相对链接（`../README.zh.md`、
 * `./CONTENT_MIGRATION.md`、`../../demo/...`），人工读一遍根本发现不了。
 * 这个脚本把「文档断链」变成一条可重复执行的检查，接进 CI。
 *
 * 检查范围：docs/**\/*.md 中 `[文字](目标)` 形式的相对链接。
 * 跳过：代码围栏内的内容、http(s)/mailto/锚点、站点根路径（/xxx）。
 *
 * 用法：node scripts/check-doc-links.mjs
 * 退出码：0 = 无断链，1 = 有断链
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const docsDir = path.join(rootDir, "docs");

// 站点根路径（/images/posts/x.jpg 这类）是示例或发布后的 URL，不是仓库内文件
const SKIP_PREFIX = /^(?:[a-z][a-z0-9+.-]*:|\/|#)/i;
const LINK_PATTERN = /!?\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
const FENCE_PATTERN = /^\s*(?:```|~~~)/;

function listMarkdownFiles(dir) {
	const result = [];
	const stack = [dir];

	while (stack.length > 0) {
		const current = stack.pop();
		for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
			const fullPath = path.join(current, entry.name);
			if (entry.isDirectory()) {
				stack.push(fullPath);
			} else if (/\.mdx?$/i.test(entry.name)) {
				result.push(fullPath);
			}
		}
	}

	return result.sort();
}

function checkFile(filePath) {
	const failures = [];
	const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
	const fileDir = path.dirname(filePath);
	let inFence = false;

	lines.forEach((line, index) => {
		if (FENCE_PATTERN.test(line)) {
			inFence = !inFence;
			return;
		}
		if (inFence) {
			return;
		}

		for (const match of line.matchAll(LINK_PATTERN)) {
			const rawTarget = match[1].trim();
			if (!rawTarget || SKIP_PREFIX.test(rawTarget)) {
				continue;
			}

			// 去掉锚点和查询串，只校验文件本身
			const target = decodeURIComponent(
				rawTarget.split("#")[0].split("?")[0],
			);
			if (!target) {
				continue;
			}

			const resolved = path.resolve(fileDir, target);
			if (!fs.existsSync(resolved)) {
				failures.push({
					file: path.relative(rootDir, filePath),
					line: index + 1,
					target: rawTarget,
				});
			}
		}
	});

	return failures;
}

function main() {
	if (!fs.existsSync(docsDir)) {
		console.log("没有 docs/ 目录，跳过文档链接检查");
		process.exit(0);
	}

	const files = listMarkdownFiles(docsDir);
	const failures = files.flatMap(checkFile);

	if (failures.length === 0) {
		console.log(`✓ 文档链接检查通过（${files.length} 个文件）`);
		process.exit(0);
	}

	console.error(`✗ 发现 ${failures.length} 处文档断链：\n`);
	for (const failure of failures) {
		console.error(`  ${failure.file}:${failure.line}  ->  ${failure.target}`);
	}
	console.error("\n修掉这些链接，或把外部路径改成行内代码。");
	process.exit(1);
}

main();
