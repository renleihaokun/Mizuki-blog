#!/usr/bin/env node
/**
 * CSS debt baseline.
 *
 * Tracks !important by file. Existing debt is frozen; additions fail the check.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceDir = path.join(rootDir, "src");
const baselinePath = path.join(rootDir, "quality-baseline.json");
const extensions = new Set([".css", ".styl", ".scss", ".sass", ".astro", ".svelte"]);
const update = process.argv.includes("--update");

function walk(dir, result = []) {
	for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
		const fullPath = path.join(dir, entry.name);
		if (entry.isDirectory()) walk(fullPath, result);
		else if (extensions.has(path.extname(entry.name))) result.push(fullPath);
	}
	return result;
}

function currentCounts() {
	const counts = {};
	for (const file of walk(sourceDir)) {
		const count = (fs.readFileSync(file, "utf8").match(/!important/g) || []).length;
		if (count > 0) counts[file.slice(rootDir.length + 1).replaceAll("\\", "/")] = count;
	}
	return counts;
}

function loadBaseline() {
	if (!fs.existsSync(baselinePath)) throw new Error("缺少 quality-baseline.json");
	return JSON.parse(fs.readFileSync(baselinePath, "utf8"));
}

const current = currentCounts();
const currentTotal = Object.values(current).reduce((sum, count) => sum + count, 0);

if (update) {
	const baseline = fs.existsSync(baselinePath) ? loadBaseline() : {};
	baseline.updatedAt = "2026-12-09";
	baseline.eslintWarnings = 93;
	baseline.important = { total: currentTotal, files: current };
	fs.writeFileSync(baselinePath, JSON.stringify(baseline, null, 2) + "\n");
	console.log(`已更新样式债务基线：${currentTotal} 处 !important，${Object.keys(current).length} 个文件`);
	process.exit(0);
}

const baseline = loadBaseline();
const expected = baseline.important?.files || {};
const increases = [];
const decreases = [];

for (const [file, count] of Object.entries(current)) {
	const allowed = expected[file] || 0;
	if (count > allowed) increases.push(`${file}: ${count} > ${allowed}`);
	if (count < allowed) decreases.push(`${file}: ${count} < ${allowed}`);
}
for (const [file, count] of Object.entries(expected)) {
	if (!(file in current)) decreases.push(`${file}: 0 < ${count}`);
}
const totalLimit = baseline.important?.total ?? 0;
if (currentTotal > totalLimit) increases.push(`总计 ${currentTotal} > ${totalLimit}`);
if (currentTotal < totalLimit) decreases.push(`总计 ${currentTotal} < ${totalLimit}`);

if (increases.length > 0) {
	console.error("✗ CSS 债务增加了：");
	for (const failure of increases) console.error(`  - ${failure}`);
	console.error("删除新增的 !important；若确实无法避免，不得直接提高基线。");
	process.exit(1);
}
if (decreases.length > 0) {
	console.warn("样式债务已下降，可运行 pnpm check:styles --update 收紧基线：");
	for (const item of decreases) console.warn(`  - ${item}`);
}
console.log(`✓ CSS 债务基线通过（当前 ${currentTotal}，上限 ${totalLimit}）`);
