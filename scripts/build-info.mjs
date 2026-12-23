/**
 * 构建期版本信息
 *
 * 在 Astro 配置加载时读取当前 Git 提交与 package.json 版本，供 vite.define
 * 注入页面。只接受项目根目录自身就是 Git 仓库根目录的情况，避免在源码包或
 * 嵌套仓库中误读父目录仓库的提交。
 *
 * 读不到 Git 时回退到常见 CI 环境变量；全部失败也不抛错，由 UI 决定是否隐藏。
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DEFAULT_ROOT_DIR = path.resolve(
	path.dirname(fileURLToPath(import.meta.url)),
	"..",
);

const GIT_TIMEOUT_MS = 5000;

const COMMIT_ENV_KEYS = [
	"BUILD_COMMIT_SHA",
	"GITHUB_SHA",
	"VERCEL_GIT_COMMIT_SHA",
	"COMMIT_REF",
	"CF_PAGES_COMMIT_SHA",
	"RENDER_GIT_COMMIT",
	"CI_COMMIT_SHA",
];

function normalizePathForCompare(targetPath) {
	let resolved = path.resolve(targetPath);
	try {
		resolved = fs.realpathSync.native(resolved);
	} catch {
		// 路径不存在时保留 path.resolve 的结果
	}
	return process.platform === "win32" ? resolved.toLowerCase() : resolved;
}

function samePath(a, b) {
	return normalizePathForCompare(a) === normalizePathForCompare(b);
}

function runGit(rootDir, args) {
	return execFileSync("git", ["-C", rootDir, ...args], {
		encoding: "utf8",
		stdio: ["ignore", "pipe", "ignore"],
		timeout: GIT_TIMEOUT_MS,
		windowsHide: true,
	}).trim();
}

function isProjectGitRoot(rootDir) {
	try {
		const topLevel = runGit(rootDir, ["rev-parse", "--show-toplevel"]);
		return Boolean(topLevel) && samePath(topLevel, rootDir);
	} catch {
		return false;
	}
}

function normalizeCommit(value) {
	if (typeof value !== "string") {
		return null;
	}

	const trimmed = value.trim();
	if (!/^[0-9a-f]{7,64}$/i.test(trimmed)) {
		return null;
	}
	return trimmed.toLowerCase();
}

function normalizeRepoUrl(value) {
	if (typeof value !== "string") {
		return null;
	}

	let raw = value.trim();
	if (!raw) {
		return null;
	}

	const fromSsh = raw.startsWith("ssh://");
	if (fromSsh) {
		raw = raw.replace(/^ssh:\/\//, "https://");
	} else {
		// git@github.com:owner/repo.git -> https://github.com/owner/repo.git
		const scpLike = raw.match(/^[^@\s/:]+@([^:\s/]+):(.+)$/);
		if (scpLike) {
			raw = `https://${scpLike[1]}/${scpLike[2]}`;
		}
	}

	try {
		const url = new URL(raw);
		if (url.protocol !== "http:" && url.protocol !== "https:") {
			return null;
		}

		// 远程地址里可能包含凭据，绝不能带到页面链接中
		url.username = "";
		url.password = "";
		url.search = "";
		url.hash = "";
		if (fromSsh) {
			// ssh:// 里的端口是 SSH 端口，不能当成 Web 端口
			url.port = "";
		}
		url.pathname = url.pathname
			.replace(/\/{2,}/g, "/")
			.replace(/\/+$/, "")
			.replace(/\.git$/i, "");

		if (!url.pathname || url.pathname === "/") {
			return null;
		}
		return `${url.origin}${url.pathname}`;
	} catch {
		return null;
	}
}

function getRepoUrlFromEnv(env) {
	const explicit = normalizeRepoUrl(env.BUILD_REPO_URL);
	if (explicit) {
		return explicit;
	}

	const serverUrl = (
		env.GITHUB_SERVER_URL?.trim() || "https://github.com"
	).replace(/\/+$/, "");
	const repository = env.GITHUB_REPOSITORY?.trim();
	if (repository) {
		return normalizeRepoUrl(`${serverUrl}/${repository}`);
	}

	const gitlabProjectUrl = normalizeRepoUrl(env.CI_PROJECT_URL);
	if (gitlabProjectUrl) {
		return gitlabProjectUrl;
	}

	const owner = env.VERCEL_GIT_REPO_OWNER?.trim();
	const slug = env.VERCEL_GIT_REPO_SLUG?.trim();
	if (owner && slug) {
		return normalizeRepoUrl(`https://github.com/${owner}/${slug}`);
	}

	return normalizeRepoUrl(env.REPOSITORY_URL);
}

function buildCommitUrl(repoUrl, commit) {
	if (!repoUrl || !commit) {
		return null;
	}

	try {
		const host = new URL(repoUrl).hostname.toLowerCase();
		let commitPath;
		if (
			host === "github.com" ||
			host.endsWith(".github.com") ||
			host === "gitee.com" ||
			host === "codeberg.org"
		) {
			commitPath = `/commit/${commit}`;
		} else if (
			host === "gitlab.com" ||
			host.startsWith("gitlab.") ||
			host.includes(".gitlab.")
		) {
			commitPath = `/-/commit/${commit}`;
		} else if (host === "bitbucket.org") {
			commitPath = `/commits/${commit}`;
		} else {
			// 未知托管平台的提交链接格式无法可靠推断，宁可不生成链接
			return null;
		}
		return `${repoUrl}${commitPath}`;
	} catch {
		return null;
	}
}

function readPackageVersion(rootDir) {
	try {
		const packageJson = JSON.parse(
			fs.readFileSync(path.join(rootDir, "package.json"), "utf8"),
		);
		return typeof packageJson.version === "string" &&
			packageJson.version.trim()
			? packageJson.version.trim()
			: null;
	} catch {
		return null;
	}
}

function readGitInfo(rootDir) {
	if (!isProjectGitRoot(rootDir)) {
		return null;
	}

	try {
		const raw = execFileSync(
			"git",
			[
				"-C",
				rootDir,
				"-c",
				"i18n.logOutputEncoding=UTF-8",
				"show",
				"-s",
				"--no-show-signature",
				"--format=%H%x00%cI%x00%cs%x00%s",
				"HEAD",
			],
			{
				encoding: "utf8",
				stdio: ["ignore", "pipe", "ignore"],
				timeout: GIT_TIMEOUT_MS,
				windowsHide: true,
			},
		).replace(/\r?\n$/, "");

		const [fullCommit, commitDate, commitDateShort, commitSubject] =
			raw.split("\0");
		const commit = normalizeCommit(fullCommit);
		if (!commit) {
			return null;
		}

		let repoUrl = null;
		try {
			repoUrl = normalizeRepoUrl(
				runGit(rootDir, ["remote", "get-url", "origin"]),
			);
		} catch {
			// 没有 origin 时仍显示提交，只是不生成链接
		}

		return {
			commit,
			commitDate: commitDate?.trim() || null,
			commitDateShort: commitDateShort?.trim() || null,
			commitSubject: commitSubject?.trim() || null,
			repoUrl,
		};
	} catch {
		return null;
	}
}

function readEnvInfo(env) {
	let commit = null;
	for (const key of COMMIT_ENV_KEYS) {
		commit = normalizeCommit(env[key]);
		if (commit) {
			break;
		}
	}

	const commitDate = env.BUILD_COMMIT_DATE?.trim() || null;
	const commitDateShort =
		env.BUILD_COMMIT_DATE_SHORT?.trim() ||
		(commitDate && /^\d{4}-\d{2}-\d{2}/.test(commitDate)
			? commitDate.slice(0, 10)
			: null);

	return {
		commit,
		commitDate,
		commitDateShort,
		commitSubject: env.BUILD_COMMIT_SUBJECT?.trim() || null,
		repoUrl: getRepoUrlFromEnv(env),
	};
}

/**
 * @param {object} [options]
 * @param {string} [options.rootDir]
 * @param {NodeJS.ProcessEnv} [options.env]
 */
export function getBuildInfo({
	rootDir = DEFAULT_ROOT_DIR,
	env = process.env,
} = {}) {
	const version = readPackageVersion(rootDir);
	const gitInfo = readGitInfo(rootDir);
	const envInfo = readEnvInfo(env);
	const info = gitInfo ?? envInfo;
	const commit = info.commit ?? null;
	const repoUrl = info.repoUrl ?? envInfo.repoUrl;

	return {
		version,
		commit,
		shortCommit: commit ? commit.slice(0, 7) : null,
		commitDate: info.commitDate ?? null,
		commitDateShort: info.commitDateShort ?? null,
		commitSubject: info.commitSubject ?? null,
		repoUrl,
		commitUrl: buildCommitUrl(repoUrl, commit),
	};
}
