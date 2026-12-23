export interface BuildInfo {
	version: string | null;
	commit: string | null;
	shortCommit: string | null;
	commitDate: string | null;
	commitDateShort: string | null;
	commitSubject: string | null;
	repoUrl: string | null;
	commitUrl: string | null;
}

declare const __BUILD_INFO__: BuildInfo;

export const buildInfo: BuildInfo = __BUILD_INFO__;
