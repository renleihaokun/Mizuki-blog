/**
 * 计算需要从 sitemap 剔除的「兼容路由」路径
 *
 * 文章同时存在 /posts/<文件名>/ 与 /<permalink>/ 两个可访问地址，后者是权威地址
 * （见 src/utils/permalink-utils.ts 的 getCanonicalPostPath）。sitemap 只应该收录
 * 权威地址，否则等于主动把重复内容提交给搜索引擎。
 *
 * astro.config.mjs 拿不到 content collection（sitemap 的 filter 是同步的），
 * 所以这里直接扫文件系统，只读 frontmatter 里的 permalink / alias 两个字段。
 *
 * 注意：这个扫描是「尽力而为」——如果哪天 permalink 写成块标量（permalink: >），
 * 这里会漏掉。scripts/verify-build.mjs 会拿构建产物再兜一层。
 */
import fs from "node:fs";
import path from "node:path";

import { slug as githubSlug } from "github-slugger";

const FRONTMATTER_PATTERN = /^---\r?\n([\s\S]*?)\r?\n---/;

/**
 * 复刻 Astro glob loader 的 entry id 生成规则：
 * 逐段做 github-slugger（小写、空格转连字符、去标点），再去掉末尾的 index。
 * 例：`AgentIn2026.md` -> `agentin2026`，`dir/gemini student.md` -> `dir/gemini-student`。
 */
function toEntryId(relativePath) {
	return relativePath
		.replace(/\.(md|mdx)$/i, "")
		.split("/")
		.map((segment) => githubSlug(segment))
		.join("/")
		.replace(/\/index$/, "");
}

function walk(dir) {
	const files = [];
	const stack = [dir];

	while (stack.length > 0) {
		const current = stack.pop();
		for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
			const fullPath = path.join(current, entry.name);
			if (entry.isDirectory()) {
				stack.push(fullPath);
			} else {
				files.push(fullPath);
			}
		}
	}

	return files;
}

/** 读 frontmatter 里某个单值字段（不支持块标量） */
function readField(frontmatter, field) {
	const match = frontmatter.match(
		new RegExp(`^${field}:[ \\t]*["']?(.+?)["']?[ \\t]*$`, "m"),
	);
	return match ? match[1].trim() : null;
}

function normalizeSlug(value) {
	let slug = value.replace(/^\/+/, "").replace(/\/+$/, "");
	if (slug.startsWith("posts/")) {
		slug = slug.replace(/^posts\//, "");
	}
	return slug;
}

/**
 * @param {object} options
 * @param {string} options.rootDir 仓库根目录
 * @param {boolean} [options.permalinkEnabled] 是否开启了全局 permalink
 * @returns {Set<string>} 需要从 sitemap 剔除的路径（带首尾斜杠）
 */
export function getCompatPathsWithOwnCanonical({
	rootDir,
	permalinkEnabled = false,
}) {
	const postsDir = path.join(rootDir, "src/content/posts");
	const excluded = new Set();

	if (!fs.existsSync(postsDir)) {
		return excluded;
	}

	for (const file of walk(postsDir)) {
		if (!/\.(md|mdx)$/i.test(file)) {
			continue;
		}

		const relative = path
			.relative(postsDir, file)
			.split(path.sep)
			.join("/");

		// 路由参数用的是 entry.id，不是文件名，必须按同一套规则转换
		const entryId = toEntryId(relative);

		let frontmatter = "";
		try {
			frontmatter =
				fs.readFileSync(file, "utf8").match(FRONTMATTER_PATTERN)?.[1] ??
				"";
		} catch {
			continue;
		}

		const permalink = readField(frontmatter, "permalink");
		const alias = readField(frontmatter, "alias");

		// 有 permalink，或全局 permalink 开启 → /posts/<entry id>/ 只是兼容地址
		if (permalink || permalinkEnabled) {
			excluded.add(`/posts/${entryId}/`);
		}

		// 全局 permalink 关闭时，alias 会额外生成一个 /posts/<alias>/ 兼容地址
		if (alias && !permalinkEnabled) {
			const aliasSlug = normalizeSlug(alias);
			if (aliasSlug && aliasSlug !== entryId) {
				excluded.add(`/posts/${aliasSlug}/`);
			}
		}
	}

	return excluded;
}
