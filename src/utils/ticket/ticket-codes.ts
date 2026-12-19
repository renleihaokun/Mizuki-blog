import { createHash } from "node:crypto";

import type {
	ResolvedTrainTicket,
	TicketDefaults,
	TicketVariant,
	TrainTicketInput,
} from "@/types/ticket";

import { resolveStationPinyin } from "./station-pinyin";
import {
	normalizeStationName,
	normalizeTrainCode,
	resolveTicketColor,
} from "./train-rules";

const SERIAL_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ"; // 排除易混淆的 I / O

const DEFAULT_NOTICE_LINES: [string, string] = [
	"报销凭证 遗失不补",
	"退票改签时须交回车站",
];

function sha256Hex(seed: string): string {
	return createHash("sha256").update(seed).digest("hex");
}

function hashDigits(seed: string, length: number): string {
	let result = "";
	let counter = 0;
	while (result.length < length) {
		const hex = sha256Hex(`${seed}#${counter}`);
		for (let i = 0; i < hex.length && result.length < length; i += 2) {
			const byte = Number.parseInt(hex.slice(i, i + 2), 16);
			result += String(byte % 10);
		}
		counter += 1;
	}
	return result.slice(0, length);
}

function hashLetter(seed: string): string {
	const hex = sha256Hex(seed);
	const value = Number.parseInt(hex.slice(0, 8), 16);
	return SERIAL_ALPHABET[value % SERIAL_ALPHABET.length];
}

export function buildTicketId(input: TrainTicketInput): string {
	if (input.id && input.id.trim()) {
		return input.id.trim();
	}
	const train = normalizeTrainCode(input.train);
	const seqPart = input.seq !== undefined ? `_${input.seq}` : "";
	return `${input.date}_${train}${seqPart}`;
}

export function formatTicketPrice(price: number | string): string {
	if (typeof price === "number") {
		return price.toFixed(1);
	}
	const trimmed = price.trim().replace(/^[¥￥]/, "").replace(/元$/, "");
	const numeric = Number.parseFloat(trimmed);
	if (Number.isFinite(numeric)) {
		return numeric.toFixed(1);
	}
	return trimmed || "0.0";
}

function parseDateParts(date: string): {
	year: string;
	month: string;
	day: string;
} {
	const match = date.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
	if (!match) {
		return { year: "2026", month: "01", day: "01" };
	}
	return {
		year: match[1],
		month: match[2].padStart(2, "0"),
		day: match[3].padStart(2, "0"),
	};
}

function buildQrContent(
	id: string,
	seed: string,
	defaults: TicketDefaults,
): string {
	const base = defaults.favoritesUrl.endsWith("/")
		? defaults.favoritesUrl
		: `${defaults.favoritesUrl}/`;

	if (defaults.qrMode === "page-anchor") {
		return `${base}#${id}`;
	}
	if (defaults.qrMode === "page-url") {
		return base;
	}
	return hashDigits(`qr:${seed}`, 144);
}

/**
 * 将极简车票输入解析为完整的渲染对象：
 * - 左上角 11 位预印红号：[卷组字母][3位数字][核心字母][6位数字]（对照真实车票 D187V053151 结构）
 * - 底部 21 位黑码：[5位站码][5位窗机码 3xxxx][4位MMDD][同核心7位票号]（报销凭证附 " JM"，乘车磁票无 JM）
 */
export function resolveTrainTicket(
	input: TrainTicketInput,
	defaults: TicketDefaults,
): ResolvedTrainTicket {
	const train = normalizeTrainCode(input.train);
	const from = normalizeStationName(input.from);
	const to = normalizeStationName(input.to);
	const id = buildTicketId({ ...input, train, from, to });
	const { year, month, day } = parseDateParts(input.date);
	const normalizedDate = `${year}-${month}-${day}`;
	const color = resolveTicketColor(train, normalizedDate, input.color);
	const variant: TicketVariant = input.variant ?? "reimbursement";

	const seed = [
		id,
		train,
		from,
		to,
		normalizedDate,
		input.time.trim(),
		input.seat.trim(),
		formatTicketPrice(input.price),
	].join("|");

	// 核心 7 位票号：1 位大写字母 + 6 位数字（如 V053151），使左上红号与底部黑码前后严格呼应
	const coreLetter = hashLetter(`core-letter:${seed}`);
	const coreDigits = hashDigits(`core-digits:${seed}`, 6);
	const coreTicketNo = `${coreLetter}${coreDigits}`;

	const rollLetter = hashLetter(`roll-letter:${from}|${year}`);
	const rollDigits = hashDigits(`roll-digits:${from}|${year}|${month}`, 3);
	const serialNo =
		input.serialNo?.trim() || `${rollLetter}${rollDigits}${coreTicketNo}`;

	const stationCode = `3${hashDigits(`station:${from}`, 4)}`;
	const machineCode = `3${hashDigits(`tvm:${from}|${variant}`, 4)}`;
	const mmdd = `${month}${day}`;
	const rawBottom21 = `${stationCode}${machineCode}${mmdd}${coreTicketNo}`;
	const defaultBottomCode =
		variant === "reimbursement" ? `${rawBottom21} JM` : rawBottom21;
	const bottomCode = input.bottomCode?.trim() || defaultBottomCode;

	const title = input.title?.trim() || `${from} → ${to}`;
	const caption = `${train} · ${from} → ${to} (${normalizedDate})`;

	return {
		id,
		train,
		from,
		to,
		fromPinyin: resolveStationPinyin(from, input.fromPinyin),
		toPinyin: resolveStationPinyin(to, input.toPinyin),
		date: normalizedDate,
		year,
		month,
		day,
		time: input.time.trim(),
		priceText: formatTicketPrice(input.price),
		seat: input.seat.trim(),
		seatClass: input.seatClass?.trim() ?? "",
		seq: input.seq ?? 0,
		gate: input.gate?.trim() ?? "",
		gateRaw: input.gateRaw ?? false,
		badge: input.badge?.trim() ?? "",
		refundFee: input.refundFee ?? false,
		remark: input.remark?.trim() ?? "",
		color,
		variant,
		noticeLines: input.noticeLines ?? DEFAULT_NOTICE_LINES,
		passenger: input.passenger?.trim() || defaults.passenger,
		idNumber: input.idNumber?.trim() || defaults.idNumber,
		serialNo,
		bottomCode,
		qrContent: buildQrContent(id, seed, defaults),
		title,
		caption,
		imageSrc: `/tickets/${id}.webp`,
	};
}
