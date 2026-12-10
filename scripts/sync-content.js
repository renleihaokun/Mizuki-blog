/**
 * 内容同步脚本
 *
 * 作用：把独立内容仓库（或本地 content/ 目录）里的文章、图片映射到站点源码目录。
 *
 * 设计约束（2026-12 重构）：
 *   1. 只读同步，绝不产生 Git 提交。以前这里会 `git add .` + `git commit`，
 *      把整个主仓库工作区一起提交掉，属于误伤。
 *   2. Git 操作必须以 CONTENT_DIR 自己的仓库为作用域。content/ 如果只是普通目录，
 *      不加校验时 `git rev-parse` 会沿目录向上找到主仓库，命令就落到主仓库上了。
 *   3. 目录替换要原子：先在新路径准备好内容，再一次性换进去，失败回滚。
 *      旧实现先把目标目录改名，再建符号链接，中途失败会留下空站。
 *   4. src/data、public/images 用叠加复制，不做整目录替换——仓库里有
 *      src/data/myself.ts、bangumi-data.json 这类自产文件，整目录替换会把它们弄丢。
 *
 * 用法：
 *   node scripts/sync-content.js            正常同步
 *   node scripts/sync-content.js --dry-run  只打印将要做什么
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { loadEnv } from "./load-env.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

loadEnv();

const DRY_RUN =
	process.argv.includes("--dry-run") ||
	process.env.SYNC_CONTENT_DRY_RUN === "1";

// 从环境变量读取配置
const ENABLE_CONTENT_SYNC = process.env.ENABLE_CONTENT_SYNC === "true";
const ALLOW_STALE = process.env.SYNC_CONTENT_ALLOW_STALE === "1";
const CONTENT_REPO_URL = process.env.CONTENT_REPO_URL || "";
const CONTENT_DIR = path.resolve(
	process.env.CONTENT_DIR || path.join(rootDir, "content"),
);

// 源目录 -> 站点内目标目录
const contentMappings = [
	{ src: "posts", dest: "src/content/posts" },
	{ src: "spec", dest: "src/content/spec" },
	{ src: "data", dest: "src/data" },
	{ src: "images", dest: "public/images" },
];

// 这些目录只做叠加复制：仓库自己在里面也有文件
const MERGE_ONLY = new Set(["data", "images"]);

function log(message) {
	console.log(message);
}

function warn(message) {
	console.warn(message);
}

/** 删除文件/目录/符号链接，存在与否都不报错 */
function removeIfExists(targetPath) {
	if (!fs.existsSync(targetPath) && !isSymlink(targetPath)) {
		return;
	}
	fs.rmSync(targetPath, { recursive: true, force: true });
}

function isSymlink(targetPath) {
	try {
		return fs.lstatSync(targetPath).isSymbolicLink();
	} catch {
		return false;
	}
}

function realPath(targetPath) {
	try {
		return fs.realpathSync.native(targetPath);
	} catch {
		return path.resolve(targetPath);
	}
}

function samePath(a, b) {
	return realPath(a).toLowerCase() === realPath(b).toLowerCase();
}

function copyRecursive(src, dest) {
	const stat = fs.statSync(src);
	if (stat.isDirectory()) {
		fs.mkdirSync(dest, { recursive: true });
		for (const entry of fs.readdirSync(src)) {
			copyRecursive(path.join(src, entry), path.join(dest, entry));
		}
	} else {
		fs.mkdirSync(path.dirname(dest), { recursive: true });
		fs.copyFileSync(src, dest);
	}
}

/**
 * 叠加复制：把 src 里的文件复制进 dest，同名覆盖，不删除 dest 里多出来的文件。
 * 用于 src/data、public/images 这类「仓库自己和内容仓库都有文件」的目录。
 */
function mergeCopy(src, dest) {
	fs.mkdirSync(dest, { recursive: true });
	for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
		const srcPath = path.join(src, entry.name);
		const destPath = path.join(dest, entry.name);
		if (entry.isDirectory()) {
			mergeCopy(srcPath, destPath);
		} else {
			fs.copyFileSync(srcPath, destPath);
		}
	}
}

/**
 * 原子替换一个目录：优先建 junction（Windows 无需管理员），失败则整目录复制。
 * 流程：准备 staging → 旧目录改名 backup → staging 改名目标 → 失败回滚。
 */
function replaceDirectory(srcPath, destPath, label) {
	const stagingPath = `${destPath}.staging-${process.pid}`;
	const backupPath = `${destPath}.backup`;

	if (DRY_RUN) {
		log(`[dry-run] 将替换 ${label}：${srcPath} -> ${destPath}`);
		return;
	}

	removeIfExists(stagingPath);

	let usingSymlink = false;
	try {
		// junction 需要绝对路径，否则 Windows 上会直接失败退化成复制
		fs.symlinkSync(srcPath, stagingPath, "junction");
		usingSymlink = true;
	} catch (error) {
		log(`符号链接不可用（${error.code || "unknown"}），改为复制：${label}`);
		copyRecursive(srcPath, stagingPath);
	}

	let backupCreated = false;
	try {
		if (fs.existsSync(destPath) || isSymlink(destPath)) {
			removeIfExists(backupPath);
			fs.renameSync(destPath, backupPath);
			backupCreated = true;
		}
		fs.renameSync(stagingPath, destPath);
	} catch (error) {
		// 回滚：把旧目录换回来，别留下空目录
		removeIfExists(stagingPath);
		if (backupCreated && !fs.existsSync(destPath)) {
			try {
				fs.renameSync(backupPath, destPath);
				warn(`已回滚 ${label}`);
			} catch (rollbackError) {
				warn(
					`回滚 ${label} 失败，备份仍在 ${backupPath}：${rollbackError.message}`,
				);
			}
		}
		throw error;
	}

	// 成功后再清掉备份，避免 content 被存两份
	removeIfExists(backupPath);
	log(
		usingSymlink
			? `已创建符号链接：${label}`
			: `已复制内容：${label}`,
	);
}

/**
 * 判断 CONTENT_DIR 是不是一个独立 Git 仓库。
 * 关键：如果它只是主仓库里的普通目录，`rev-parse --show-toplevel` 会返回主仓库，
 * 这时必须放弃 Git 操作，否则会动到主仓库。
 */
function isStandaloneGitRepo(dir) {
	try {
		const topLevel = execFileSync(
			"git",
			["-C", dir, "rev-parse", "--show-toplevel"],
			{ encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
		).trim();
		if (!topLevel) {
			return false;
		}
		return samePath(topLevel, dir);
	} catch {
		return false;
	}
}

function runGit(dir, args) {
	execFileSync("git", ["-C", dir, ...args], { stdio: "inherit" });
}

/** 同步内容仓库到最新提交；默认失败，显式允许时才使用旧内容 */
function updateContentRepo() {
	if (DRY_RUN) {
		log("[dry-run] 跳过内容仓库的 Git 同步");
		return;
	}

	try {
		log("正在同步远程内容（强制模式）…");

		// 1. 防止本地修改丢失
		try {
			runGit(CONTENT_DIR, [
				"stash",
				"push",
				"--include-untracked",
				"-m",
				"auto-sync",
			]);
		} catch {
			warn("内容仓库没有可暂存的改动，跳过 stash");
		}

		// 2. 更新远程引用
		runGit(CONTENT_DIR, ["fetch", "--all", "--prune"]);

		// 3. 判断分支
		let branch = "main";
		try {
			execFileSync("git", [
				"-C",
				CONTENT_DIR,
				"rev-parse",
				"--verify",
				"origin/main",
			]);
		} catch {
			branch = "master";
		}

		// 4. 强制同步
		runGit(CONTENT_DIR, ["checkout", branch]);
		runGit(CONTENT_DIR, ["reset", "--hard", `origin/${branch}`]);

		log(`内容同步成功（分支：${branch}）`);
	} catch (error) {
		if (!ALLOW_STALE) {
			throw new Error(`内容更新失败：${error.message}`, { cause: error });
		}
		warn(`内容更新失败：${error.message}`);
		warn("SYNC_CONTENT_ALLOW_STALE=1，继续使用本地已有内容");
	}
}

function ensureContentDir() {
	if (fs.existsSync(CONTENT_DIR)) {
		log(`内容目录已存在：${CONTENT_DIR}`);
		if (fs.existsSync(path.join(CONTENT_DIR, ".git"))) {
			if (isStandaloneGitRepo(CONTENT_DIR)) {
				updateContentRepo();
			} else {
				warn(
					`${CONTENT_DIR} 里有 .git，但它不是独立的 Git 仓库根目录，跳过 Git 同步`,
				);
			}
		}
		return;
	}

	log(`内容目录不存在：${CONTENT_DIR}`);

	if (!CONTENT_REPO_URL) {
		throw new Error("ENABLE_CONTENT_SYNC=true，但未设置 CONTENT_REPO_URL");
	}

	log(`正在克隆内容仓库：${CONTENT_REPO_URL}`);
	try {
		if (DRY_RUN) {
			log("[dry-run] 跳过克隆");
		} else {
			execFileSync("git", [
				"clone",
				"--depth",
				"1",
				CONTENT_REPO_URL,
				CONTENT_DIR,
			], { stdio: "inherit", cwd: rootDir });
			log("内容仓库克隆成功");
		}
	} catch (error) {
		throw new Error(`克隆失败：${error.message}`, { cause: error });
	}
}

function main() {
	log("开始同步内容…\n");

	// 检查是否启用内容分离
	if (!ENABLE_CONTENT_SYNC) {
		log("内容分离功能已关闭：ENABLE_CONTENT_SYNC 未设置为 true");
		log("提示：将使用本地内容，不会从远程仓库同步");
		log("      若要启用内容分离，请在 .env 中设置：");
		log("      ENABLE_CONTENT_SYNC=true");
		log("      CONTENT_REPO_URL=<your-repo-url>\n");
		process.exit(0);
	}

	if (DRY_RUN) {
		log("（dry-run 模式：只打印，不修改任何文件）\n");
	}

	try {
		ensureContentDir();
	} catch (error) {
		console.error(error.message);
		process.exit(1);
	}

	log("\n正在建立内容链接…");

	let failed = false;
	for (const mapping of contentMappings) {
		const srcPath = path.join(CONTENT_DIR, mapping.src);

		if (!fs.existsSync(srcPath)) {
			log(`跳过不存在的源目录：${mapping.src}`);
			continue;
		}

		const destPath = path.join(rootDir, mapping.dest);

		try {
			if (MERGE_ONLY.has(mapping.src)) {
				if (DRY_RUN) {
					log(`[dry-run] 将叠加复制：${mapping.src} -> ${mapping.dest}`);
				} else {
					mergeCopy(srcPath, destPath);
					log(`已叠加复制：${mapping.dest}`);
				}
			} else {
				replaceDirectory(srcPath, destPath, mapping.dest);
			}
		} catch (error) {
			failed = true;
			console.error(`处理 ${mapping.src} 失败：${error.message}`);
		}
	}

	if (failed) {
		console.error("\n内容同步失败，构建中止。");
		console.error("请检查上面的报错；已替换成功的目录不会被回滚。");
		process.exit(1);
	}

	log("\n内容同步完成\n");
	log("（本脚本不会提交 Git；需要提交请手动执行）");
}

main();
