import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import {
	createCanvas,
	GlobalFonts,
	type Image,
	loadImage,
	type SKRSContext2D,
} from "@napi-rs/canvas";
import QRCode from "qrcode";
import sharp from "sharp";

import type { ResolvedTrainTicket } from "@/types/ticket";

const RENDERER_VERSION = "v9-simticket-v2022-canvas";

/** elpwc/simticket V2022 物理与画布标定常数（HD 5× 输出规格） */
const PAPER_TICKET_SIZE: readonly [number, number] = [1698, 1162];
const MAG_TICKET_SIZE: readonly [number, number] = [1689, 1042];
const PAPER_TICKET_CANVAS_SIZE: readonly [number, number] = [322, 220];
const MAG_TICKET_CANVAS_SIZE: readonly [number, number] = [320, 197];
const OUTPUT_SCALE = 5; // 蓝磁票 1600×985，红软纸票 1610×1100（对应 simticket HD 5×）
const BACKGROUND_EDGE_HORI = 0.04;
const BACKGROUND_EDGE_VERT = 0.07;

const INK_BLACK = "#111111";
const INK_RED_ON_BLUE = "#de6d77";
const INK_RED_ON_RED = "#e87882";

const FONT_SONG = "TicketSimSongTi";
const FONT_SONG_EN = "TicketSimSongTiEn";
const FONT_HEI = "TicketSimHeiTi";
const FONT_TRAIN_CODE = "TicketSimTrainCode";
const FONT_SERIAL = "TicketSimSerial";

const FULLWIDTH_IGNORE_CHARS =
	"（）・ＡＢＣＤＥＦＧＨＩＪＫＬＭＮＯＰＱＲＳＴＵＶＷＸＹＺａｂｃｄｅｆｇｈｉｊｋｌｍｎｏｐｑｒｓｔｕｖｗｘｙｚ，．／＜＞？；：＋＊＠［］‘｛｝－＾＝～！。，、";

const enum TextAlignMode {
	Left,
	Center,
	Right,
	JustifyEvenly,
}

interface ScaleTools {
	w: number;
	h: number;
	isMag: boolean;
	resizedScaleX: (value: number) => number;
	resizedScaleY: (value: number) => number;
	offsetScaleX: (value: number) => number;
	offsetScaleY: (value: number) => number;
	resizedFont: (size: number, fontName: string, isBold?: boolean) => string;
}

interface ParsedSeat {
	noCarriage: boolean;
	carriage: string;
	seat1: string;
	seat2: string;
	seat3: string;
	seatStatus: string;
}

interface LoadedTicketAssets {
	blueBg: Image;
	redBg: Image;
	assetHash: string;
}

const rootDir = process.cwd();
const cacheDir = path.join(rootDir, "cache", "tickets");
const ticketAssetDir = path.join(rootDir, "src", "assets", "ticket");

let fontsRegistered = false;
let assetsPromise: Promise<LoadedTicketAssets> | null = null;

function isHalfWidth(char: string): boolean {
	const code = char.charCodeAt(0);
	if (code >= 0x20 && code <= 0x7e) {
		return true;
	}
	if (code >= 0xff61 && code <= 0xff9f) {
		return true;
	}
	return false;
}

function registerFontsOnce(): string[] {
	const fontsDir = path.join(ticketAssetDir, "fonts");
	const serialFontPath = path.join(
		rootDir,
		"node_modules",
		"@fontsource",
		"roboto-condensed",
		"files",
		"roboto-condensed-latin-400-normal.woff",
	);

	const entries: Array<[string, string]> = [
		[FONT_SONG, path.join(fontsDir, "LXGWNeoZhiSong.woff2")],
		[FONT_SONG_EN, path.join(fontsDir, "NimbusRomNo9L-Regu.woff2")],
		[FONT_HEI, path.join(fontsDir, "simhei.woff2")],
		[FONT_TRAIN_CODE, path.join(fontsDir, "traincode.woff2")],
		[FONT_SERIAL, serialFontPath],
	];

	if (!fontsRegistered) {
		for (const [alias, filePath] of entries) {
			if (!fs.existsSync(filePath)) {
				throw new Error(`Missing ticket font file: ${filePath}`);
			}
			GlobalFonts.registerFromPath(filePath, alias);
		}
		fontsRegistered = true;
	}

	return entries.map(([, filePath]) => filePath);
}

async function loadAssets(): Promise<LoadedTicketAssets> {
	if (!assetsPromise) {
		assetsPromise = (async () => {
			const fontPaths = registerFontsOnce();
			const blueBgPath = path.join(ticketAssetDir, "blue-bg.png");
			const redBgPath = path.join(ticketAssetDir, "red-bg.png");

			const blueBgBuf = fs.readFileSync(blueBgPath);
			const redBgBuf = fs.readFileSync(redBgPath);

			const hasher = createHash("sha256");
			hasher.update(blueBgBuf);
			hasher.update(redBgBuf);
			for (const fp of fontPaths) {
				hasher.update(fs.readFileSync(fp));
			}

			const [blueBg, redBg] = await Promise.all([
				loadImage(blueBgBuf),
				loadImage(redBgBuf),
			]);

			return {
				blueBg,
				redBg,
				assetHash: hasher.digest("hex").slice(0, 16),
			};
		})();
	}
	return assetsPromise;
}

function createScaleTools(isMag: boolean): ScaleTools {
	const w =
		(isMag ? MAG_TICKET_CANVAS_SIZE[0] : PAPER_TICKET_CANVAS_SIZE[0]) *
		OUTPUT_SCALE;
	const h =
		(isMag ? MAG_TICKET_CANVAS_SIZE[1] : PAPER_TICKET_CANVAS_SIZE[1]) *
		OUTPUT_SCALE;

	const scaleX = (x: number) => (x / PAPER_TICKET_SIZE[0]) * w;
	const scaleY = (y: number) => (y / PAPER_TICKET_SIZE[1]) * h;
	const font = (size: number, fontName: string, isBold = false) =>
		`${isBold ? "bold " : ""}${(size / 100) * h}px ${fontName}`;

	if (!isMag) {
		return {
			w,
			h,
			isMag,
			resizedScaleX: scaleX,
			resizedScaleY: scaleY,
			offsetScaleX: scaleX,
			offsetScaleY: scaleY,
			resizedFont: font,
		};
	}

	return {
		w,
		h,
		isMag,
		resizedScaleX: (value) =>
			scaleX((value / MAG_TICKET_SIZE[0]) * PAPER_TICKET_SIZE[0]),
		resizedScaleY: (value) =>
			scaleY((value / MAG_TICKET_SIZE[1]) * PAPER_TICKET_SIZE[1]),
		offsetScaleX: (value) =>
			scaleX(
				((value - PAPER_TICKET_SIZE[1] * BACKGROUND_EDGE_HORI) /
					MAG_TICKET_SIZE[0]) *
					PAPER_TICKET_SIZE[0],
			),
		offsetScaleY: (value) =>
			scaleY(
				((value - PAPER_TICKET_SIZE[1] * BACKGROUND_EDGE_VERT) /
					MAG_TICKET_SIZE[1]) *
					PAPER_TICKET_SIZE[1],
			),
		resizedFont: (size, fontName, isBold = false) =>
			font(
				(size / MAG_TICKET_CANVAS_SIZE[1]) * PAPER_TICKET_CANVAS_SIZE[1],
				fontName,
				isBold,
			),
	};
}

/** 1:1 移植 elpwc/simticket `drawText`（含 JustifyEvenly、自动压缩超宽与单字独立横纵缩放） */
function drawText(
	ctx: SKRSContext2D,
	text: string,
	x: number,
	y: number,
	w: number = Number.NaN,
	align: TextAlignMode = TextAlignMode.Left,
	letterSpacing = 0,
	lineHeight = 1.2,
	charHorizontalScale = 1,
	charVerticalScale = 1,
	onlyFullWidthHorizontalScale = true,
): void {
	if (!text) {
		return;
	}

	const lines = text.split("\n");
	const fontSize = Number.parseFloat(
		ctx.font.match(/\d+(\.\d+)?/g)?.[0] ?? "16",
	);
	const actualLineHeight = fontSize * lineHeight;

	const getCharHScale = (ch: string) =>
		onlyFullWidthHorizontalScale
			? isHalfWidth(ch) || FULLWIDTH_IGNORE_CHARS.includes(ch)
				? 1
				: charHorizontalScale
			: charHorizontalScale;

	ctx.save();
	ctx.translate(x, y);

	for (const line of lines) {
		const chars = [...line];
		if (chars.length === 0) {
			ctx.translate(0, actualLineHeight);
			continue;
		}
		const charWidths = chars.map(
			(ch) => ctx.measureText(ch).width * getCharHScale(ch),
		);
		const baseWidth = charWidths.reduce((a, b) => a + b, 0);
		const textWidth = baseWidth + letterSpacing * (chars.length - 1);

		let scaleX = 1;
		if (!Number.isNaN(w) && textWidth > w && textWidth > 0) {
			scaleX = w / textWidth;
		}

		ctx.save();
		ctx.scale(scaleX, 1);

		const availableWidth = Number.isNaN(w) ? textWidth : w / scaleX;

		if (
			align === TextAlignMode.JustifyEvenly &&
			!Number.isNaN(w) &&
			w > 0 &&
			chars.length > 1
		) {
			const gap = (availableWidth - baseWidth) / (chars.length + 1);
			let cursorX = gap;
			for (let i = 0; i < chars.length; i++) {
				const ch = chars[i];
				ctx.save();
				ctx.translate(cursorX, 0);
				ctx.scale(getCharHScale(ch), charVerticalScale);
				ctx.fillText(ch, 0, 0);
				ctx.restore();
				cursorX += charWidths[i] + gap;
			}
			ctx.restore();
			ctx.translate(0, actualLineHeight);
			continue;
		}

		let cursorX = 0;
		if (align === TextAlignMode.Center || align === TextAlignMode.JustifyEvenly) {
			cursorX = (availableWidth - textWidth) / 2;
		} else if (align === TextAlignMode.Right) {
			cursorX = availableWidth - textWidth;
		}

		for (let i = 0; i < chars.length; i++) {
			const ch = chars[i];
			ctx.save();
			ctx.translate(cursorX, 0);
			ctx.scale(getCharHScale(ch), charVerticalScale);
			ctx.fillText(ch, 0, 0);
			ctx.restore();
			cursorX += charWidths[i] + letterSpacing;
		}

		ctx.restore();
		ctx.translate(0, actualLineHeight);
	}

	ctx.restore();
}

/** 数字用 HeiTi、其余用 SongTi，同一行右对齐连续绘制（1:1 移植 simticket） */
function drawMixedDigitFontText(
	ctx: SKRSContext2D,
	tools: ScaleTools,
	text: string,
	x: number,
	y: number,
	maxWidth: number,
	numFontSize = 6.5,
	otherFontSize = 6,
): void {
	if (!text) {
		return;
	}
	const digitFont = tools.resizedFont(numFontSize, FONT_HEI);
	const otherFont = tools.resizedFont(otherFontSize, FONT_SONG);
	const parts = text.match(/\d+|\D+/g) ?? [];
	const widths = parts.map((seg) => {
		ctx.font = /^\d+$/.test(seg) ? digitFont : otherFont;
		return ctx.measureText(seg).width;
	});
	const totalWidth = widths.reduce((sum, item) => sum + item, 0);
	const scaleX = totalWidth > maxWidth && totalWidth > 0 ? maxWidth / totalWidth : 1;

	ctx.save();
	ctx.translate(x, y);
	ctx.scale(scaleX, 1);
	let cursorX = maxWidth / scaleX - totalWidth;
	for (let i = 0; i < parts.length; i++) {
		const seg = parts[i];
		ctx.font = /^\d+$/.test(seg) ? digitFont : otherFont;
		ctx.fillText(seg, cursorX, 0);
		cursorX += widths[i];
	}
	ctx.restore();
}

function parseSeat(rawSeat: string): ParsedSeat {
	const seat = rawSeat.trim();
	if (!seat || seat === "无座") {
		return {
			noCarriage: true,
			carriage: "",
			seat1: "",
			seat2: "",
			seat3: "",
			seatStatus: seat || "无座",
		};
	}

	const fullMatch = seat.match(/^([0-9A-Za-z加]+)\s*车\s*(\d+)([A-Za-z]?)\s*号(.*)$/);
	if (fullMatch) {
		return {
			noCarriage: false,
			carriage: fullMatch[1],
			seat1: fullMatch[2],
			seat2: fullMatch[3].toUpperCase(),
			seat3: fullMatch[4].trim(),
			seatStatus: "",
		};
	}

	const carriageStatusMatch = seat.match(/^([0-9A-Za-z加]+)\s*车\s*(.+)$/);
	if (carriageStatusMatch) {
		return {
			noCarriage: false,
			carriage: carriageStatusMatch[1],
			seat1: "",
			seat2: "",
			seat3: "",
			seatStatus: carriageStatusMatch[2].trim(),
		};
	}

	return {
		noCarriage: true,
		carriage: "",
		seat1: "",
		seat2: "",
		seat3: "",
		seatStatus: seat,
	};
}

function splitBottomCode(bottomCode: string): {
	serialCode: string;
	purchaseCertType: string;
} {
	const trimmed = bottomCode.trim();
	const certMatch = trimmed.match(/^(.+?)\s+([A-Z]{2,3})$/);
	if (certMatch) {
		return {
			serialCode: certMatch[1].trim(),
			purchaseCertType: certMatch[2],
		};
	}
	return {
		serialCode: trimmed,
		purchaseCertType: "",
	};
}

function drawNewArrow(
	ctx: SKRSContext2D,
	tools: ScaleTools,
	x: number,
	y: number,
): void {
	const { offsetScaleX, offsetScaleY, resizedScaleY } = tools;
	ctx.save();
	ctx.strokeStyle = INK_BLACK;
	ctx.fillStyle = INK_BLACK;

	ctx.beginPath();
	ctx.lineWidth = resizedScaleY(6);
	ctx.moveTo(offsetScaleX(x), offsetScaleY(y));
	ctx.lineTo(offsetScaleX(x + (1006 - 716)), offsetScaleY(y));
	ctx.stroke();
	ctx.closePath();

	ctx.beginPath();
	ctx.lineWidth = resizedScaleY(1);
	ctx.moveTo(offsetScaleX(x + (1006 - 716)), offsetScaleY(y));
	ctx.lineTo(offsetScaleX(x + (983 - 716)), offsetScaleY(y));
	ctx.lineTo(offsetScaleX(x + (964 - 716)), offsetScaleY(y + (337 - 350)));
	ctx.lineTo(offsetScaleX(x + (961 - 716)), offsetScaleY(y + (333 - 350)));
	ctx.lineTo(offsetScaleX(x + (979 - 716)), offsetScaleY(y + (337 - 350)));
	ctx.fill();
	ctx.closePath();

	ctx.restore();
}

function drawRouteIdentifier(
	ctx: SKRSContext2D,
	tools: ScaleTools,
	routeIdentifier: string,
	x: number,
	y: number,
): void {
	const { offsetScaleX, offsetScaleY, resizedScaleX, resizedFont } = tools;
	const firstChar = routeIdentifier.substring(0, 1);
	const restChars = routeIdentifier.substring(1);

	ctx.fillStyle = INK_BLACK;
	if (/^[A-Z]$/.test(firstChar)) {
		const numbersMaxWidth = 230;
		let alignCenterOffset =
			(numbersMaxWidth - 40 - 50 * restChars.length) / 2;
		if (alignCenterOffset < 0) {
			alignCenterOffset = 0;
		}
		const shiftLeft = restChars.length >= 4 ? 10 : 0;
		const numberGap = restChars.length >= 4 ? 57 : 63;
		ctx.font = resizedFont(7.1, FONT_TRAIN_CODE);
		ctx.fillText(
			firstChar,
			offsetScaleX(x - shiftLeft + alignCenterOffset),
			offsetScaleY(y - 2),
			resizedScaleX(64),
		);
		ctx.font = resizedFont(8, FONT_TRAIN_CODE);
		drawText(
			ctx,
			restChars,
			offsetScaleX(x - shiftLeft + numberGap + alignCenterOffset),
			offsetScaleY(y + 4),
			resizedScaleX(numbersMaxWidth),
			TextAlignMode.Left,
			2.2,
		);
	} else {
		ctx.font = resizedFont(8, FONT_TRAIN_CODE);
		drawText(
			ctx,
			routeIdentifier,
			offsetScaleX(x),
			offsetScaleY(y + 4),
			resizedScaleX(284),
			TextAlignMode.Center,
			1.5,
		);
	}
}

function drawQrCode(
	ctx: SKRSContext2D,
	x: number,
	y: number,
	size: number,
	content: string,
	marginModules: number,
): void {
	if (!content) {
		return;
	}
	const qr = QRCode.create(content, {
		errorCorrectionLevel: "M",
		version: content.length <= 84 ? 5 : undefined,
	});
	const count = qr.modules.size;
	const totalModules = count + marginModules * 2;
	const cellSize = size / totalModules;

	ctx.save();
	ctx.fillStyle = INK_BLACK;
	for (let row = 0; row < count; row++) {
		for (let col = 0; col < count; col++) {
			if (qr.modules.get(row, col)) {
				const rx = x + (col + marginModules) * cellSize;
				const ry = y + (row + marginModules) * cellSize;
				ctx.fillRect(rx, ry, cellSize + 0.35, cellSize + 0.35);
			}
		}
	}
	ctx.restore();
}

function computeCacheKey(
	ticket: ResolvedTrainTicket,
	assetHash: string,
): string {
	return createHash("sha256")
		.update(RENDERER_VERSION)
		.update(assetHash)
		.update(JSON.stringify(ticket))
		.digest("hex")
		.slice(0, 24);
}

/**
 * 1:1 复刻 elpwc/simticket（2022 版国铁计算机客票 / 报销凭证）离线渲染管线：
 * - 蓝磁票（MagBlue）：1600×985，透视 CRH 动车底图 + 菱形防伪网纹 + 连续 CR 微缩带 + 圆角外凸撕裂耳；
 * - 红软纸票（SoftRed）：1610×1100，4%/7% 留白直角边框 + 45° 粉红防伪纹 + 祥云 CR 水印；
 * - 全程使用 @napi-rs/canvas Canvas 2D 原生绘制，跨 Windows / Linux CI 像素一致，带内容哈希磁盘缓存。
 */
export async function renderTicketWebp(
	ticket: ResolvedTrainTicket,
): Promise<Buffer> {
	const assets = await loadAssets();
	const cacheKey = computeCacheKey(ticket, assets.assetHash);
	const cacheFile = path.join(cacheDir, `${ticket.id}_${cacheKey}.webp`);

	if (fs.existsSync(cacheFile)) {
		return fs.readFileSync(cacheFile);
	}

	const isMag = ticket.color === "blue";
	const tools = createScaleTools(isMag);
	const {
		w,
		h,
		offsetScaleX,
		offsetScaleY,
		resizedScaleX,
		resizedScaleY,
		resizedFont,
	} = tools;

	const canvas = createCanvas(w, h);
	const ctx = canvas.getContext("2d");
	ctx.clearRect(0, 0, w, h);

	// 1. 票面底图与边框（1:1 对应 simticket Ver2022Drawer）
	if (isMag) {
		ctx.drawImage(assets.blueBg, 0, 0, w, h);
	} else {
		ctx.fillStyle = "#ffffff";
		ctx.fillRect(0, 0, w, h);
		ctx.drawImage(
			assets.redBg,
			w * BACKGROUND_EDGE_HORI,
			h * BACKGROUND_EDGE_VERT,
			w * (1 - 2 * BACKGROUND_EDGE_HORI),
			h * (1 - 2 * BACKGROUND_EDGE_VERT),
		);
		ctx.strokeStyle = "#969696";
		ctx.lineWidth = resizedScaleX(2);
		ctx.strokeRect(0, 0, w, h);
	}

	const lineHeight = 84;
	const lineLeft = 140;
	const lineHeights = [0, 1, 2, 3, 4].map((idx) => idx * lineHeight + 482);

	// 2. 左上角预印红票号（基准 118, 224）
	ctx.fillStyle = isMag ? INK_RED_ON_BLUE : INK_RED_ON_RED;
	ctx.font = resizedFont(7.8, FONT_SERIAL);
	drawText(
		ctx,
		ticket.serialNo,
		offsetScaleX(118),
		offsetScaleY(224),
		resizedScaleX(650),
		TextAlignMode.Left,
		resizedScaleX(3),
	);

	// 3. 右上角检票口（基准 701, 210，右对齐）
	if (ticket.gate) {
		ctx.fillStyle = INK_BLACK;
		ctx.font = resizedFont(6, FONT_SONG);
		const gateText = ticket.gateRaw ? ticket.gate : `检票:${ticket.gate}`;
		drawText(
			ctx,
			gateText,
			offsetScaleX(701),
			offsetScaleY(210),
			resizedScaleX(900),
			TextAlignMode.Right,
		);
	}

	// 4. 左右「站」字
	ctx.fillStyle = INK_BLACK;
	ctx.font = resizedFont(5.5, FONT_SONG, true);
	ctx.fillText(
		"站",
		offsetScaleX(ticket.from.length > 4 ? 628 : 538),
		offsetScaleY(321),
	);
	ctx.fillText(
		"站",
		offsetScaleX(ticket.to.length > 4 ? 1510 : 1438),
		offsetScaleY(321),
	);

	// 5. 中文站名（黑体，2 字站名自动插全角空格，JustifyEvenly）
	ctx.fillStyle = INK_BLACK;
	ctx.font = resizedFont(8.5, FONT_HEI);
	const fromDisplay =
		ticket.from.length === 2
			? `${ticket.from[0]}\u3000${ticket.from[1]}`
			: ticket.from;
	const toDisplay =
		ticket.to.length === 2 ? `${ticket.to[0]}\u3000${ticket.to[1]}` : ticket.to;
	drawText(
		ctx,
		fromDisplay,
		offsetScaleX(167),
		offsetScaleY(335),
		resizedScaleX(ticket.from.length > 4 ? 452 : 365),
		TextAlignMode.JustifyEvenly,
	);
	drawText(
		ctx,
		toDisplay,
		offsetScaleX(1074),
		offsetScaleY(335),
		resizedScaleX(ticket.to.length > 4 ? 435 : 365),
		TextAlignMode.JustifyEvenly,
	);

	// 6. 站名英文 / 拼音（Nimbus Roman 衬线，横缩 0.75、纵拉 1.1）
	ctx.font = resizedFont(5, FONT_SONG_EN);
	drawText(
		ctx,
		ticket.fromPinyin,
		offsetScaleX(183),
		offsetScaleY(397),
		resizedScaleX(452),
		TextAlignMode.Center,
		resizedScaleX(4),
		1,
		0.75,
		1.1,
		false,
	);
	drawText(
		ctx,
		ticket.toPinyin,
		offsetScaleX(1072),
		offsetScaleY(397),
		resizedScaleX(452),
		TextAlignMode.Center,
		resizedScaleX(4),
		1,
		0.75,
		1.1,
		false,
	);

	// 7. 新版单翼指向箭头与中央车次号
	drawNewArrow(ctx, tools, 716, 350);
	drawRouteIdentifier(ctx, tools, ticket.train, 720, 324);

	// 8. 日期时间行（基准 148, 482）
	const ymdkY = lineHeights[0] - 8;
	ctx.fillStyle = INK_BLACK;
	ctx.font = resizedFont(4, FONT_SONG, true);
	ctx.fillText("年", offsetScaleX(310), offsetScaleY(ymdkY));
	ctx.fillText("月", offsetScaleX(460), offsetScaleY(ymdkY));
	ctx.fillText("日", offsetScaleX(619), offsetScaleY(ymdkY));
	ctx.fillText("开", offsetScaleX(877), offsetScaleY(ymdkY));

	ctx.font = resizedFont(6.5, FONT_HEI);
	ctx.fillText(ticket.year, offsetScaleX(148), offsetScaleY(lineHeights[0]));
	ctx.fillText(ticket.month, offsetScaleX(378), offsetScaleY(lineHeights[0]));
	ctx.fillText(ticket.day, offsetScaleX(529), offsetScaleY(lineHeights[0]));
	ctx.fillText(ticket.time, offsetScaleX(680), offsetScaleY(lineHeights[0]));

	// 9. 车厢与座位号（基准 y = 482）
	const seat = parseSeat(ticket.seat);
	if (!seat.noCarriage) {
		ctx.font = resizedFont(4, FONT_SONG, true);
		ctx.fillText("车", offsetScaleX(1171), offsetScaleY(ymdkY));
		drawMixedDigitFontText(
			ctx,
			tools,
			seat.carriage,
			offsetScaleX(1000),
			offsetScaleY(lineHeights[0]),
			resizedScaleX(165),
			6.5,
			6,
		);
	}

	if (!seat.seatStatus) {
		ctx.font = resizedFont(4, FONT_SONG, true);
		ctx.fillText("号", offsetScaleX(1345), offsetScaleY(ymdkY));
		ctx.font = resizedFont(6.5, FONT_HEI);
		drawText(
			ctx,
			seat.seat1,
			offsetScaleX(1231),
			offsetScaleY(lineHeights[0]),
			resizedScaleX(seat.seat2.length === 0 ? 100 : 79),
			TextAlignMode.Right,
		);
		if (seat.seat2) {
			ctx.font = resizedFont(5, FONT_SONG);
			ctx.fillText(
				seat.seat2,
				offsetScaleX(1308),
				offsetScaleY(lineHeights[0] - 1),
			);
		}
		if (seat.seat3) {
			ctx.font = resizedFont(5.5, FONT_SONG);
			ctx.fillText(
				seat.seat3,
				offsetScaleX(1397),
				offsetScaleY(lineHeights[0]),
			);
		}
	} else {
		ctx.font = resizedFont(6, FONT_SONG);
		ctx.fillText(
			seat.seatStatus,
			offsetScaleX(seat.noCarriage ? 1223 : 1250),
			offsetScaleY(lineHeights[0] + 2),
		);
	}

	// 10. 票价行（基准 145, 566；“元”紧随实测票价宽度，兼顾 6.0 与 361.0）
	ctx.font = resizedFont(5.5, FONT_SONG);
	drawText(
		ctx,
		"￥",
		offsetScaleX(145),
		offsetScaleY(lineHeights[1]),
		resizedScaleX(100),
		TextAlignMode.Left,
	);
	ctx.font = resizedFont(6.5, FONT_HEI);
	const priceX = offsetScaleX(203);
	const priceMaxWidth = resizedScaleX(300);
	ctx.fillText(
		ticket.priceText,
		priceX,
		offsetScaleY(lineHeights[1] + 2),
		priceMaxWidth,
	);
	const priceWidth = Math.min(
		ctx.measureText(ticket.priceText).width,
		priceMaxWidth,
	);
	ctx.font = resizedFont(4, FONT_SONG, true);
	ctx.fillText(
		"元",
		priceX + priceWidth + resizedScaleX(8),
		offsetScaleY(lineHeights[1]),
	);

	// 11. 购票 / 优惠圆圈徽章（基准 667, 566）
	if (ticket.badge) {
		const badges = [...ticket.badge.trim()];
		badges.forEach((mark, index) => {
			const cx = offsetScaleX(700 + index * 105);
			const cy = offsetScaleY(lineHeights[1] - 16);
			ctx.beginPath();
			ctx.arc(cx, cy, resizedScaleY(36), 0, Math.PI * 2);
			ctx.strokeStyle = INK_BLACK;
			ctx.lineWidth = resizedScaleX(3);
			ctx.stroke();
			ctx.closePath();

			ctx.font = resizedFont(5.2, FONT_SONG);
			ctx.fillStyle = INK_BLACK;
			const charW = ctx.measureText(mark).width;
			ctx.fillText(mark, cx - charW / 2, offsetScaleY(lineHeights[1] + 5));
		});
	}

	// 12. 席别（基准 1223, 566）
	if (ticket.seatClass) {
		ctx.fillStyle = INK_BLACK;
		ctx.font = resizedFont(5.5, FONT_SONG);
		ctx.fillText(
			ticket.seatClass,
			offsetScaleX(1223),
			offsetScaleY(lineHeights[1]),
			resizedScaleX(398),
		);
	}

	// 13. 乘车提示 / 报销状态行（info1 at lineHeights[2], info3 at lineHeights[3]）
	const info1 =
		ticket.remark ||
		(ticket.variant === "boarding"
			? "限乘当日当次车"
			: ticket.refundFee
				? "退票费"
				: "");
	const info3 = ticket.variant === "reimbursement" ? "仅供报销使用" : "";

	ctx.fillStyle = INK_BLACK;
	ctx.font = resizedFont(5.5, FONT_SONG);
	if (info1) {
		drawText(ctx, info1, offsetScaleX(lineLeft), offsetScaleY(lineHeights[2]));
	}
	if (info3) {
		drawText(ctx, info3, offsetScaleX(lineLeft), offsetScaleY(lineHeights[3]));
	}

	// 14. 实名制证件号与姓名（仅报销凭证制式显示；基准 133 / 839, lineHeights[4]）
	if (ticket.variant === "reimbursement") {
		ctx.font = resizedFont(6.5, FONT_HEI);
		ctx.fillText(
			ticket.idNumber,
			offsetScaleX(133),
			offsetScaleY(lineHeights[4]),
			resizedScaleX(690),
		);
		ctx.font = resizedFont(6, FONT_SONG);
		ctx.fillText(
			ticket.passenger,
			offsetScaleX(839),
			offsetScaleY(lineHeights[4]),
		);
	}

	// 15. 底部虚线提示框（基准 208, 850, 959×150；无三角标 ◀）
	ctx.save();
	ctx.strokeStyle = INK_BLACK;
	ctx.lineWidth = resizedScaleX(4);
	ctx.setLineDash([resizedScaleX(23), resizedScaleX(10)]);
	ctx.strokeRect(
		offsetScaleX(208),
		offsetScaleY(850),
		resizedScaleX(959),
		resizedScaleY(150),
	);
	ctx.setLineDash([]);
	ctx.fillStyle = INK_BLACK;
	ctx.font = resizedFont(4.5, FONT_SONG);
	drawText(
		ctx,
		ticket.noticeLines.join("\n"),
		offsetScaleX(216),
		offsetScaleY(908),
		resizedScaleX(942),
		TextAlignMode.Center,
		0,
		1.25,
	);
	ctx.restore();

	// 16. 右下角二维码（蓝磁票 1310, 730, 280；红软纸票 1223, 730, 380）
	if (isMag) {
		drawQrCode(
			ctx,
			offsetScaleX(1310),
			offsetScaleY(730),
			resizedScaleX(280),
			ticket.qrContent,
			1,
		);
	} else {
		drawQrCode(
			ctx,
			offsetScaleX(1223),
			offsetScaleY(730),
			resizedScaleX(380),
			ticket.qrContent,
			3,
		);
	}

	// 17. 左下角 21 位通号与 JM 证件标识（基准 133, 1080 / 930, 1080）
	const { serialCode, purchaseCertType } = splitBottomCode(ticket.bottomCode);
	ctx.fillStyle = INK_BLACK;
	ctx.font = resizedFont(5.5, FONT_SONG);
	drawText(
		ctx,
		serialCode,
		offsetScaleX(lineLeft - 7),
		offsetScaleY(1080),
		resizedScaleX(770),
		TextAlignMode.Left,
		0,
		1,
		0.8,
		1,
		false,
	);
	if (purchaseCertType) {
		drawText(
			ctx,
			purchaseCertType,
			offsetScaleX(930),
			offsetScaleY(1080),
			resizedScaleX(270),
			TextAlignMode.Left,
		);
	}

	const pngBuffer = await canvas.encode("png");
	const webpBuffer = await sharp(pngBuffer)
		.webp({ quality: 80, effort: 4 })
		.toBuffer();

	try {
		fs.mkdirSync(cacheDir, { recursive: true });
		fs.writeFileSync(cacheFile, webpBuffer);
	} catch {
		// 缓存目录不可写时忽略，不影响构建产物生成
	}

	return webpBuffer;
}
