import type { TicketColor } from "@/types/ticket";

/**
 * 2026 版《列车车次编排规定》第二批（高速与动车组字头 X/G/T/K/D/C/S）生效日期。
 * 2026-11-25 起普速已启用 Z/N/V/Y；2026-12-28 0时起 T（300km/h 动车组）与 K（200-250km/h 动车组）转归动车组蓝票体系。
 */
export const CR_2026_EMU_SCHEME_DATE = "2026-12-28";

/**
 * 兼容新旧两版国铁编排规则的车次匹配正则：
 * - 新旧高速/动车/城际/市域：X / G / T / K / D / C / S
 * - 新旧普速/旅游/临客：Z / N / V / Y / L / 纯四位数字
 */
export const TRAIN_CODE_REGEX = /^([XGTKDCSZNVYL]\d{1,4}|\d{4})$/i;

const ALWAYS_BLUE_PREFIXES = new Set(["X", "G", "D", "C", "S"]);
const ALWAYS_RED_PREFIXES = new Set(["Z", "N", "V", "Y", "L", "A"]);
const TRANSITION_TK_PREFIXES = new Set(["T", "K"]);

export function normalizeTrainCode(train: string): string {
	return train.trim().toUpperCase().replace(/\s+/g, "");
}

export function normalizeStationName(station: string): string {
	const trimmed = station.trim();
	if (trimmed.length > 1 && trimmed.endsWith("站")) {
		return trimmed.slice(0, -1);
	}
	return trimmed;
}

/**
 * 按规则判定车票底色（高铁动车蓝票，普速与旅游列车红票）：
 * 1. 若单张车票显式指定 color，优先采用（用于 S/C 特例或动集手动判定）；
 * 2. 纯数字车次固定红票；
 * 3. X/G/D/C/S 默认蓝票；Z/N/V/Y/L 固定红票；
 * 4. T/K 按乘车日期自动分界：< 2026-12-28 为普速红票，>= 2026-12-28 为新规动车组蓝票。
 */
export function resolveTicketColor(
	train: string,
	date: string,
	manualColor?: TicketColor,
): TicketColor {
	if (manualColor === "blue" || manualColor === "red") {
		return manualColor;
	}

	const normalized = normalizeTrainCode(train);
	const prefixMatch = normalized.match(/^[A-Z]+/);
	const prefix = prefixMatch ? prefixMatch[0] : "";

	if (!prefix) {
		return "red";
	}

	if (ALWAYS_BLUE_PREFIXES.has(prefix)) {
		return "blue";
	}

	if (ALWAYS_RED_PREFIXES.has(prefix)) {
		return "red";
	}

	if (TRANSITION_TK_PREFIXES.has(prefix)) {
		return date >= CR_2026_EMU_SCHEME_DATE ? "blue" : "red";
	}

	return "red";
}
