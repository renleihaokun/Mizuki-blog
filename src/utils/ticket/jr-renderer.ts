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
import sharp from "sharp";

import type { ResolvedJrTicket } from "@/types/ticket";

const JR_RENDERER_VERSION = "v4-jr-mars-split-tickets";

/** JR MARS 85mm×57.5mm 坐标基准（1:1 对齐 elpwc/simticket JRWideTicket 5× HD 规格） */
const JR_SIZE: readonly [number, number] = [1477, 1000];
const JR_CANVAS: readonly [number, number] = [1550, 1050];

const INK_BLACK = "#16191c";
const FONT_DOT = "TicketJrDotAyu";

const MONTH_ABBR = [
	"JAN",
	"FEB",
	"MAR",
	"APR",
	"MAY",
	"JUN",
	"JUL",
	"AUG",
	"SEP",
	"OCT",
	"NOV",
	"DEC",
];

interface LoadedJrAssets {
	jrCBg: Image;
	assetHash: string;
}

const rootDir = process.cwd();
const cacheDir = path.join(rootDir, "cache", "tickets");
const ticketAssetDir = path.join(rootDir, "src", "assets", "ticket");

let jrFontRegistered = false;
let jrAssetsPromise: Promise<LoadedJrAssets> | null = null;

function registerJrFontOnce(): string {
	const fontPath = path.join(ticketAssetDir, "fonts", "JF-Dot-Ayu20.woff2");
	if (!jrFontRegistered) {
		if (!fs.existsSync(fontPath)) {
			throw new Error(`Missing JR ticket font file: ${fontPath}`);
		}
		GlobalFonts.registerFromPath(fontPath, FONT_DOT);
		jrFontRegistered = true;
	}
	return fontPath;
}

async function loadJrAssets(): Promise<LoadedJrAssets> {
	if (!jrAssetsPromise) {
		jrAssetsPromise = (async () => {
			const fontPath = registerJrFontOnce();
			const bgPath = path.join(ticketAssetDir, "jr-c-bg.png");
			const bgBuf = fs.readFileSync(bgPath);
			const fontBuf = fs.readFileSync(fontPath);
			const assetHash = createHash("sha256")
				.update(bgBuf)
				.update(fontBuf)
				.digest("hex")
				.slice(0, 16);
			const jrCBg = await loadImage(bgBuf);
			return { jrCBg, assetHash };
		})();
	}
	return jrAssetsPromise;
}

function sx(v: number): number {
	return (v / JR_SIZE[0]) * JR_CANVAS[0];
}

function sy(v: number): number {
	return (v / JR_SIZE[1]) * JR_CANVAS[1];
}

function dotFont(size: number, bold = false): string {
	return `${bold ? "bold " : ""}${(size / 100) * JR_CANVAS[1]}px ${FONT_DOT}`;
}

/** 绘制支持单字横纵压缩与字距控制的 MARS 点阵文本 */
function drawDotText(
	ctx: SKRSContext2D,
	text: string,
	x: number,
	y: number,
	options: {
		hScale?: number;
		vScale?: number;
		letterSpacing?: number;
		maxWidth?: number;
		align?: "left" | "center" | "right";
	} = {},
): void {
	if (!text) {
		return;
	}
	const {
		hScale = 1,
		vScale = 1,
		letterSpacing = 0,
		maxWidth,
		align = "left",
	} = options;

	const chars = [...text];
	const widths = chars.map((ch) => ctx.measureText(ch).width * hScale);
	const rawTotal =
		widths.reduce((a, b) => a + b, 0) +
		letterSpacing * Math.max(0, chars.length - 1);

	const fitScale =
		maxWidth && rawTotal > maxWidth && rawTotal > 0 ? maxWidth / rawTotal : 1;

	ctx.save();
	ctx.translate(x, y);
	ctx.scale(fitScale, 1);

	const containerW = maxWidth ? maxWidth / fitScale : rawTotal;
	let cursorX = 0;
	if (align === "center") {
		cursorX = (containerW - rawTotal) / 2;
	} else if (align === "right") {
		cursorX = containerW - rawTotal;
	}

	for (let i = 0; i < chars.length; i++) {
		ctx.save();
		ctx.translate(cursorX, 0);
		ctx.scale(hScale, vScale);
		ctx.fillText(chars[i], 0, 0);
		ctx.restore();
		cursorX += widths[i] + letterSpacing;
	}

	ctx.restore();
}

/** 绘制 JR MARS 实心粗箭头 */
function drawJrArrow(ctx: SKRSContext2D, x: number, y: number): void {
	ctx.save();
	ctx.strokeStyle = INK_BLACK;
	ctx.fillStyle = INK_BLACK;

	ctx.beginPath();
	ctx.lineWidth = sy(15);
	ctx.moveTo(sx(x), sy(y));
	ctx.lineTo(sx(x + 36), sy(y));
	ctx.stroke();
	ctx.closePath();

	ctx.beginPath();
	ctx.moveTo(sx(x + 28), sy(y + 22));
	ctx.lineTo(sx(x + 54), sy(y));
	ctx.lineTo(sx(x + 28), sy(y - 22));
	ctx.closePath();
	ctx.fill();

	ctx.restore();
}

/** 绘制 JR MARS 经典椭圆形禁烟图标（移植自 simticket） */
function drawNoSmokingMark(ctx: SKRSContext2D, cx: number, cy: number): void {
	ctx.save();
	ctx.strokeStyle = INK_BLACK;
	ctx.fillStyle = INK_BLACK;

	// 外椭圆
	ctx.beginPath();
	ctx.lineWidth = sx(4.5);
	ctx.ellipse(sx(cx), sy(cy), sx(42), sy(31), 0, 0, Math.PI * 2);
	ctx.stroke();

	// 斜杠
	ctx.beginPath();
	ctx.lineWidth = sx(5);
	ctx.moveTo(sx(cx - 21), sy(cy - 25));
	ctx.lineTo(sx(cx + 21), sy(cy + 25));
	ctx.stroke();

	// 香烟主体与分段烟头
	ctx.beginPath();
	ctx.lineWidth = sy(6);
	ctx.moveTo(sx(cx - 28), sy(cy + 5));
	ctx.lineTo(sx(cx + 18), sy(cy + 5));
	ctx.stroke();

	ctx.beginPath();
	ctx.lineWidth = sy(6);
	ctx.moveTo(sx(cx + 22), sy(cy + 5));
	ctx.lineTo(sx(cx + 26), sy(cy + 5));
	ctx.moveTo(sx(cx + 28), sy(cy + 5));
	ctx.lineTo(sx(cx + 31), sy(cy + 5));
	ctx.stroke();

	// 两缕烟雾
	ctx.beginPath();
	ctx.lineWidth = sy(2.2);
	ctx.moveTo(sx(cx + 28), sy(cy - 2));
	ctx.lineTo(sx(cx + 28), sy(cy - 8));
	ctx.lineTo(sx(cx + 18), sy(cy - 13));
	ctx.lineTo(sx(cx + 19), sy(cy - 19));
	ctx.lineTo(sx(cx + 13), sy(cy - 22));

	ctx.moveTo(sx(cx + 22), sy(cy - 2));
	ctx.lineTo(sx(cx + 22), sy(cy - 5));
	ctx.lineTo(sx(cx + 12), sy(cy - 9));
	ctx.lineTo(sx(cx + 8), sy(cy - 14));
	ctx.lineTo(sx(cx + 3), sy(cy - 18));
	ctx.stroke();

	ctx.restore();
}

/** 绘制双语站名（日文汉字按字符数自动散列 + 英文全大写对齐下方） */
function drawBilingualStation(
	ctx: SKRSContext2D,
	kanji: string,
	english: string,
	leftX: number,
	width: number,
): void {
	const chars = [...kanji];
	ctx.fillStyle = INK_BLACK;
	ctx.font = dotFont(7.8);

	if (chars.length === 1) {
		drawDotText(ctx, kanji, sx(leftX), sy(335), {
			maxWidth: sx(width),
			align: "center",
			hScale: 0.92,
		});
	} else if (chars.length === 2) {
		// 如「東 京」「京 都」
		drawDotText(ctx, chars[0], sx(leftX + width * 0.12), sy(335), {
			hScale: 0.92,
		});
		drawDotText(ctx, chars[1], sx(leftX + width * 0.62), sy(335), {
			hScale: 0.92,
		});
	} else if (chars.length === 3) {
		// 如「新 大 阪」
		const step = (width - 96) / 2;
		for (let i = 0; i < 3; i++) {
			drawDotText(ctx, chars[i], sx(leftX + i * step), sy(335), {
				hScale: 0.92,
			});
		}
	} else {
		drawDotText(ctx, kanji, sx(leftX), sy(335), {
			maxWidth: sx(width),
			align: "center",
			hScale: 0.85,
		});
	}

	ctx.font = dotFont(5.4);
	if (english) {
		drawDotText(ctx, english.toUpperCase(), sx(leftX - 10), sy(396), {
			maxWidth: sx(width + 20),
			align: "center",
			hScale: 0.86,
			letterSpacing: sx(2.5),
		});
	}
}

/** 绘制日文经典 MARS 特定都区市内站名（含反白黑框 [京]/[区] + 汉字均匀排布） */
function drawJapaneseZoneStation(
	ctx: SKRSContext2D,
	stationName: string,
	areaChar: string | undefined,
	leftX: number,
	width: number,
): void {
	const baseY = 368;
	let textLeft = leftX;
	let textWidth = width;

	if (areaChar) {
		// 反白黑底特定都区市内标记（1:1 对照 simticket drawJRStation）
		const boxW = Math.round(sx(72));
		const boxH = Math.round(sy(104));
		const tmp = createCanvas(boxW, boxH);
		const tctx = tmp.getContext("2d");
		tctx.fillStyle = INK_BLACK;
		tctx.fillRect(0, 0, boxW, boxH);
		tctx.globalCompositeOperation = "destination-out";
		tctx.font = dotFont(8.4, true);
		drawDotText(tctx, areaChar, sx(4), sy(83), {
			maxWidth: sx(64),
			align: "center",
			hScale: 0.9,
		});
		ctx.drawImage(tmp, sx(leftX), sy(baseY - 92));
		textLeft = leftX + 88;
		textWidth = width - 88;
	}

	const chars = [...stationName];
	ctx.fillStyle = INK_BLACK;
	ctx.font = dotFont(9.4);
	if (chars.length === 2 && !areaChar) {
		// 如「京 都」「東 京」：居中宽间距，与 MARS 自由席特急券一致
		drawDotText(ctx, chars[0], sx(textLeft + textWidth * 0.16), sy(baseY), {
			hScale: 0.92,
		});
		drawDotText(ctx, chars[1], sx(textLeft + textWidth * 0.66), sy(baseY), {
			hScale: 0.92,
		});
	} else if (chars.length <= 4) {
		const step =
			chars.length > 1 ? (textWidth - 94) / (chars.length - 1) : 0;
		for (let i = 0; i < chars.length; i++) {
			drawDotText(ctx, chars[i], sx(textLeft + i * step), sy(baseY), {
				hScale: 0.88,
			});
		}
	} else {
		drawDotText(ctx, stationName, sx(textLeft), sy(baseY), {
			maxWidth: sx(textWidth),
			align: "left",
			hScale: 0.78,
			letterSpacing: sx(2),
		});
	}
}

function formatJrJapaneseDate(isoDate: string): { month: string; day: string } {
	const match = isoDate.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
	if (!match) {
		return { month: " 1", day: " 1" };
	}
	return {
		month: String(Number.parseInt(match[2], 10)).padStart(2, " "),
		day: String(Number.parseInt(match[3], 10)).padStart(2, " "),
	};
}

function formatJrEnglishDate(isoDate: string): string {
	const match = isoDate.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
	if (!match) {
		return isoDate;
	}
	const monthIdx = Math.max(0, Math.min(11, Number.parseInt(match[2], 10) - 1));
	const day = String(Number.parseInt(match[3], 10)).padStart(2, " ");
	return `${MONTH_ABBR[monthIdx]}. ${day}`;
}

function computeJrCacheKey(ticket: ResolvedJrTicket, assetHash: string): string {
	return createHash("sha256")
		.update(JR_RENDERER_VERSION)
		.update(assetHash)
		.update(JSON.stringify(ticket))
		.digest("hex")
		.slice(0, 24);
}

/**
 * 1:1 渲染 JR 東海 smart EX 新干线 MARS 磁票（85mm×57.5mm -> 1550×1050 WebP）：
 * - 使用 elpwc/simticket 的 JR-C 绿底防伪花纹母版与 JF-Dot-Ayu20 点阵字体；
 * - 完整还原方框支付标识、smart EX、R 码、券种星号、(企)代码、新干线区间方块、
 *   双语站名、粗箭头、英日发到时刻、C 码、车次/席位、禁烟图标、票价内译与底部发行通号。
 */
export async function renderJrTicketWebp(
	ticket: ResolvedJrTicket,
): Promise<Buffer> {
	const assets = await loadJrAssets();
	const cacheKey = computeJrCacheKey(ticket, assets.assetHash);
	const cacheFile = path.join(cacheDir, `${ticket.id}_${cacheKey}.webp`);

	if (fs.existsSync(cacheFile)) {
		return fs.readFileSync(cacheFile);
	}

	const [w, h] = JR_CANVAS;
	const canvas = createCanvas(w, h);
	const ctx = canvas.getContext("2d");

	// 1. JR-C 绿底防伪底纸 + 极细外边裁切线
	ctx.drawImage(assets.jrCBg, 0, 0, w, h);
	ctx.strokeStyle = "#b7d3ca";
	ctx.lineWidth = sx(2);
	ctx.strokeRect(0, 0, w, h);

	ctx.fillStyle = INK_BLACK;

	// 2. 顶部：方框支付标识 [海C] + smart EX + 右上角 R987
	if (ticket.paymentMark) {
		ctx.strokeStyle = INK_BLACK;
		ctx.lineWidth = sx(4.5);
		ctx.strokeRect(sx(108), sy(52), sx(126), sy(68));
		ctx.font = dotFont(5.6);
		drawDotText(ctx, ticket.paymentMark, sx(112), sy(108), {
			maxWidth: sx(118),
			align: "center",
			hScale: 0.92,
		});
	}

	if (ticket.serviceLabel) {
		ctx.font = dotFont(5.5);
		drawDotText(ctx, ticket.serviceLabel, sx(250), sy(116), {
			hScale: 0.72,
			letterSpacing: sx(1),
		});
	}

	if (ticket.rCode) {
		ctx.font = dotFont(5.8);
		drawDotText(ctx, ticket.rCode, sx(1110), sy(122), {
			maxWidth: sx(260),
			align: "left",
			hScale: 0.95,
			letterSpacing: sx(2),
		});
	}

	// 3. 券种标题行（支持普通乗車券 / 自由席特急券 / 指定席 smart EX）
	if (ticket.mode === "fare") {
		// 普通乗車券（1:1 对照 simticket JRTicketTypesettingtype.Fare）
		ctx.font = dotFont(7.2);
		drawDotText(ctx, ticket.ticketTitle, sx(455), sy(166), {
			maxWidth: sx(560),
			align: "center",
			hScale: 0.85,
			letterSpacing: sx(26),
		});
		ctx.beginPath();
		ctx.strokeStyle = INK_BLACK;
		ctx.lineWidth = sy(6);
		ctx.moveTo(sx(455), sy(192));
		ctx.lineTo(sx(1015), sy(192));
		ctx.stroke();
		ctx.closePath();

		// 特定都区市内站名 + 粗箭头
		drawJapaneseZoneStation(ctx, ticket.from, ticket.fromAreaChar, 112, 540);
		drawJrArrow(ctx, 694, 332);
		drawJapaneseZoneStation(ctx, ticket.to, ticket.toAreaChar, 792, 560);

		// 经由路线
		if (ticket.via) {
			ctx.fillStyle = INK_BLACK;
			ctx.font = dotFont(5.5);
			drawDotText(ctx, `経由：${ticket.via}`, sx(112), sy(450), {
				hScale: 0.72,
				letterSpacing: sx(1.5),
			});
		}

		// 有效期（多日有效如 8月6日から8月9日まで有効）+ 右侧运价 ￥8,360
		const startDate = formatJrJapaneseDate(ticket.date);
		ctx.fillStyle = INK_BLACK;
		if (ticket.validUntilDate) {
			const endDate = formatJrJapaneseDate(ticket.validUntilDate);
			ctx.font = dotFont(6.8);
			drawDotText(ctx, startDate.month, sx(112), sy(522), { hScale: 1.05 });
			ctx.font = dotFont(5.3);
			drawDotText(ctx, "月", sx(196), sy(520), { hScale: 0.78 });
			ctx.font = dotFont(6.8);
			drawDotText(ctx, startDate.day, sx(248), sy(522), { hScale: 1.05 });
			ctx.font = dotFont(5.3);
			drawDotText(ctx, "日から", sx(332), sy(520), {
				hScale: 0.72,
				letterSpacing: sx(1),
			});
			ctx.font = dotFont(6.8);
			drawDotText(ctx, endDate.month, sx(470), sy(522), { hScale: 1.05 });
			ctx.font = dotFont(5.3);
			drawDotText(ctx, "月", sx(554), sy(520), { hScale: 0.78 });
			ctx.font = dotFont(6.8);
			drawDotText(ctx, endDate.day, sx(606), sy(522), { hScale: 1.05 });
			ctx.font = dotFont(5.3);
			drawDotText(ctx, "日まで有効", sx(690), sy(520), {
				hScale: 0.72,
				letterSpacing: sx(1),
			});
		} else {
			ctx.font = dotFont(6.8);
			drawDotText(ctx, startDate.month, sx(112), sy(522), { hScale: 1.05 });
			ctx.font = dotFont(5.3);
			drawDotText(ctx, "月", sx(196), sy(520), { hScale: 0.78 });
			ctx.font = dotFont(6.8);
			drawDotText(ctx, startDate.day, sx(248), sy(522), { hScale: 1.05 });
			ctx.font = dotFont(5.3);
			drawDotText(ctx, "日当日限り有効", sx(332), sy(520), {
				hScale: 0.72,
				letterSpacing: sx(1.2),
			});
		}

		ctx.font = dotFont(6.8);
		drawDotText(ctx, `￥${ticket.price}`, sx(1000), sy(524), {
			maxWidth: sx(365),
			align: "right",
			hScale: 0.92,
			letterSpacing: sx(1.5),
		});

		// 特定都区市内说明（绿带上方）
		if (ticket.notice) {
			ctx.font = dotFont(5.4);
			drawDotText(ctx, ticket.notice, sx(152), sy(588), {
				hScale: 0.7,
				letterSpacing: sx(1.2),
			});
		}

		// 绿带下方：发行日期端、通号、区域码与右下核验码
		ctx.font = dotFont(5.5);
		drawDotText(ctx, ticket.issueInfo, sx(112), sy(832), {
			hScale: 0.74,
			letterSpacing: sx(1),
		});

		ctx.font = dotFont(5.4);
		drawDotText(ctx, ticket.issueNo, sx(112), sy(904), {
			hScale: 0.95,
			letterSpacing: sx(1.5),
		});

		if (ticket.areaCodeText) {
			ctx.font = dotFont(5.4);
			drawDotText(ctx, ticket.areaCodeText, sx(525), sy(904), {
				hScale: 0.95,
				letterSpacing: sx(1.5),
			});
		}

		if (ticket.bottomRightCode) {
			ctx.font = dotFont(4.8);
			drawDotText(ctx, ticket.bottomRightCode, sx(1170), sy(934), {
				hScale: 0.66,
				letterSpacing: sx(1),
			});
		}
	} else if (ticket.mode === "non-reserved") {
		// 新幹線自由席特急券（1:1 对照 simticket JRTicketTypesettingtype.NonReserved）
		ctx.font = dotFont(6.8);
		drawDotText(ctx, ticket.ticketTitle, sx(210), sy(172), {
			maxWidth: sx(1050),
			align: ticket.titleAsterisks > 0 ? "left" : "center",
			hScale: 0.66,
			letterSpacing: sx(2),
		});
		if (ticket.titleAsterisks > 0) {
			ctx.font = dotFont(5.2);
			drawDotText(ctx, "*".repeat(ticket.titleAsterisks), sx(818), sy(172), {
				hScale: 1.05,
				letterSpacing: sx(6),
			});
		}
		if (ticket.shinkansenBlocks.length > 0) {
			let bx = 420;
			for (const isFilled of ticket.shinkansenBlocks) {
				if (isFilled) {
					ctx.fillStyle = INK_BLACK;
					ctx.fillRect(sx(bx), sy(196), sx(25), sy(46));
				} else {
					ctx.beginPath();
					ctx.fillStyle = INK_BLACK;
					ctx.arc(sx(bx + 12), sy(222), sx(4.5), 0, Math.PI * 2);
					ctx.fill();
				}
				bx += 42;
			}
		}

		// 新干线实际停靠站（如「京 都 → 東 京」）+ 粗箭头
		drawJapaneseZoneStation(ctx, ticket.from, ticket.fromAreaChar, 112, 540);
		drawJrArrow(ctx, 694, 332);
		drawJapaneseZoneStation(ctx, ticket.to, ticket.toAreaChar, 792, 560);

		// 有效日期 + 自由席规则
		const jpDate = formatJrJapaneseDate(ticket.date);
		ctx.fillStyle = INK_BLACK;
		ctx.font = dotFont(6.8);
		drawDotText(ctx, jpDate.month, sx(112), sy(504), { hScale: 1.05 });
		ctx.font = dotFont(5.4);
		drawDotText(ctx, "月", sx(196), sy(502), { hScale: 0.78 });
		ctx.font = dotFont(6.8);
		drawDotText(ctx, jpDate.day, sx(248), sy(504), { hScale: 1.05 });
		ctx.font = dotFont(5.4);
		drawDotText(ctx, "日当日限り有効", sx(332), sy(502), {
			hScale: 0.72,
			letterSpacing: sx(1.5),
		});

		if (ticket.nonReservedNote) {
			ctx.font = dotFont(5.3);
			drawDotText(ctx, ticket.nonReservedNote, sx(845), sy(502), {
				hScale: 0.7,
				letterSpacing: sx(1),
			});
		}

		// 自由席特急料金（￥4,960）
		ctx.font = dotFont(6.8);
		drawDotText(ctx, `￥${ticket.price}`, sx(112), sy(582), {
			hScale: 0.92,
			letterSpacing: sx(1.5),
		});
		if (ticket.expressPriceText) {
			ctx.font = dotFont(5.4);
			drawDotText(ctx, ticket.expressPriceText, sx(520), sy(580), {
				hScale: 0.72,
				letterSpacing: sx(1.2),
			});
		}

		// 绿带下方说明、发行日端与发行通号
		if (ticket.notice) {
			ctx.font = dotFont(5.3);
			drawDotText(ctx, ticket.notice, sx(112), sy(800), {
				hScale: 0.7,
				letterSpacing: sx(1.2),
			});
		}

		ctx.font = dotFont(5.5);
		drawDotText(ctx, ticket.issueInfo, sx(112), sy(858), {
			hScale: 0.74,
			letterSpacing: sx(1),
		});

		ctx.font = dotFont(5.4);
		drawDotText(ctx, ticket.issueNo, sx(112), sy(924), {
			hScale: 0.95,
			letterSpacing: sx(1.5),
		});

		if (ticket.areaCodeText) {
			ctx.font = dotFont(5.4);
			drawDotText(ctx, ticket.areaCodeText, sx(525), sy(924), {
				hScale: 0.95,
				letterSpacing: sx(1.5),
			});
		}

		if (ticket.bottomRightCode) {
			ctx.font = dotFont(4.8);
			drawDotText(ctx, ticket.bottomRightCode, sx(1170), sy(934), {
				hScale: 0.66,
				letterSpacing: sx(1),
			});
		}
	} else {
		// 指定席 / smart EX 双语版式
		ctx.font = dotFont(6.5);
		drawDotText(ctx, ticket.ticketTitle, sx(316), sy(196), {
			hScale: 0.62,
			letterSpacing: sx(1.5),
		});
		if (ticket.titleAsterisks > 0) {
			ctx.font = dotFont(5.2);
			drawDotText(ctx, "*".repeat(ticket.titleAsterisks), sx(800), sy(196), {
				hScale: 1.05,
				letterSpacing: sx(6),
			});
		}

		// 4. 企画码与新干线区间方块：(企)830  ■■■■・・
		if (ticket.planCode) {
			ctx.font = dotFont(5.5);
			drawDotText(ctx, ticket.planCode, sx(112), sy(256), {
				hScale: 0.65,
				letterSpacing: sx(0.5),
			});
		}
		if (ticket.shinkansenBlocks.length > 0) {
			let bx = 324;
			for (const isFilled of ticket.shinkansenBlocks) {
				if (isFilled) {
					ctx.fillStyle = INK_BLACK;
					ctx.fillRect(sx(bx), sy(210), sx(25), sy(46));
				} else {
					ctx.beginPath();
					ctx.fillStyle = INK_BLACK;
					ctx.arc(sx(bx + 12), sy(236), sx(4.5), 0, Math.PI * 2);
					ctx.fill();
				}
				bx += 42;
			}
		}

		// 5. 双语站名 + 中央粗箭头
		drawBilingualStation(ctx, ticket.from, ticket.fromEn ?? "", 185, 420);
		drawJrArrow(ctx, 682, 344);
		drawBilingualStation(ctx, ticket.to, ticket.toEn ?? "", 795, 480);

		// 6. 乘车日期、发到时刻与 C 码：AUG.  9 (18:21発)  (20:48着)   C20
		ctx.fillStyle = INK_BLACK;
		ctx.font = dotFont(6.6);
		drawDotText(ctx, formatJrEnglishDate(ticket.date), sx(108), sy(466), {
			hScale: 0.88,
			letterSpacing: sx(1.5),
		});

		if (ticket.departTime) {
			ctx.font = dotFont(6.0);
			drawDotText(ctx, `(${ticket.departTime}発)`, sx(398), sy(466), {
				hScale: 0.78,
				letterSpacing: sx(1),
			});
		}

		if (ticket.arriveTime) {
			ctx.font = dotFont(5.6);
			drawDotText(ctx, `(${ticket.arriveTime}着)`, sx(785), sy(466), {
				hScale: 0.68,
				letterSpacing: sx(1),
			});
		}

		if (ticket.cCode) {
			ctx.font = dotFont(6.0);
			drawDotText(ctx, ticket.cCode, sx(1152), sy(470), {
				hScale: 0.94,
				letterSpacing: sx(2),
			});
		}

		// 7. 列车号、车厢座位与禁烟图标：NOZOMI 259   CAR. 1 SEAT. 2-D   [禁烟]
		ctx.font = dotFont(6.6);
		drawDotText(ctx, ticket.train, sx(108), sy(530), {
			hScale: 0.88,
			letterSpacing: sx(1.5),
		});

		if (ticket.car && ticket.seat) {
			ctx.font = dotFont(5.6);
			drawDotText(
				ctx,
				`CAR. ${ticket.car} SEAT. ${ticket.seat}`,
				sx(722),
				sy(530),
				{
					hScale: 0.62,
					letterSpacing: sx(1),
				},
			);
		}

		if (ticket.noSmoking) {
			drawNoSmokingMark(ctx, 1205, 514);
		}

		// 8. 总票价与特急券内译：￥14,920      特6,010
		ctx.font = dotFont(6.6);
		drawDotText(ctx, `￥${ticket.price}`, sx(108), sy(592), {
			hScale: 0.9,
			letterSpacing: sx(1.5),
		});

		if (ticket.expressPriceText) {
			ctx.font = dotFont(5.6);
			drawDotText(ctx, ticket.expressPriceText, sx(782), sy(592), {
				hScale: 0.66,
				letterSpacing: sx(1),
			});
		}

		// 9. 绿带下方说明文案：Invalid for conventional lines
		if (ticket.notice) {
			ctx.font = dotFont(5.5);
			drawDotText(ctx, ticket.notice, sx(112), sy(800), {
				hScale: 0.66,
				letterSpacing: sx(0.8),
			});
		}

		// 10. 发行日期端与发行通号：2025.-8.-8海EX予約096(3-  )    44029-01
		ctx.font = dotFont(5.6);
		drawDotText(ctx, ticket.issueInfo, sx(112), sy(862), {
			hScale: 0.68,
			letterSpacing: sx(0.8),
		});

		ctx.font = dotFont(5.4);
		drawDotText(ctx, ticket.issueNo, sx(928), sy(862), {
			hScale: 0.66,
			letterSpacing: sx(0.8),
		});

		// 11. 右下角核验码：88
		if (ticket.bottomRightCode) {
			ctx.font = dotFont(4.8);
			drawDotText(ctx, ticket.bottomRightCode, sx(1170), sy(934), {
				hScale: 0.66,
				letterSpacing: sx(1),
			});
		}
	}

	const pngBuffer = await canvas.encode("png");
	const webpBuffer = await sharp(pngBuffer)
		.webp({ quality: 82, effort: 4 })
		.toBuffer();

	try {
		fs.mkdirSync(cacheDir, { recursive: true });
		fs.writeFileSync(cacheFile, webpBuffer);
	} catch {
		// 缓存目录不可写时忽略
	}

	return webpBuffer;
}
