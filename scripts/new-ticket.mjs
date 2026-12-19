#!/usr/bin/env node
/**
 * 快捷录入“行旅拾光”国铁车票脚本
 *
 * 支持三种录入模式：
 * 1. 粘贴 12306 订单/短信文本解析：
 *    pnpm new-ticket --parse "2026年05月02日09:06开 G9469次 苏州北站-上海虹桥站 05车06B号 二等座 票价39.0元 检票口2B"
 * 2. 一行命令行速记：
 *    pnpm new-ticket G9469 苏州北 上海虹桥 2026-05-02 09:06 05车06B号 二等座 39 --gate 2B --badge 惠
 * 3. 无参交互式问答：
 *    pnpm new-ticket
 *
 * 可选参数：
 *   --gate <文本>       检票口（如 2B、候车室12）
 *   --gate-raw          右上角原样显示检票文本，不加“检票:”前缀
 *   --badge <单字>      圆圈标识（如 惠、网、学、支）
 *   --color blue|red    手动指定蓝票/红票（覆盖 2026 车次自动规则，适用于 S/C 等特例）
 *   --boarding          非实名乘车磁票版式（如金山铁路：限乘当日当次车、底部无 JM）
 *   --refund-fee        打印“退票费”字样
 *   --seq <数字>        同日多程排序序号
 *   --dry-run           只预览解析结果与生成片段，不写入 src/data/tickets.ts
 */

import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { fileURLToPath } from "node:url";

import { pinyin } from "pinyin-pro";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const ticketsFilePath = path.join(rootDir, "src", "data", "tickets.ts");

const CR_2026_EMU_SCHEME_DATE = "2026-12-28";
const ALWAYS_BLUE = new Set(["X", "G", "D", "C", "S"]);
const ALWAYS_RED = new Set(["Z", "N", "V", "Y", "L", "A"]);

function normalizeStation(name) {
	const trimmed = name.trim();
	return trimmed.length > 1 && trimmed.endsWith("站")
		? trimmed.slice(0, -1)
		: trimmed;
}

function previewColor(train, date, manualColor) {
	if (manualColor === "blue" || manualColor === "red") {
		return manualColor;
	}
	const prefix = train.trim().toUpperCase().match(/^[A-Z]+/)?.[0] ?? "";
	if (!prefix) {
		return "red";
	}
	if (ALWAYS_BLUE.has(prefix)) {
		return "blue";
	}
	if (ALWAYS_RED.has(prefix)) {
		return "red";
	}
	if (prefix === "T" || prefix === "K") {
		return date >= CR_2026_EMU_SCHEME_DATE ? "blue" : "red";
	}
	return "red";
}

function previewPinyin(station) {
	const exact = {
		香港西九龙: "Hkwestkowloon",
		莘庄: "Xinzhuang",
		六安: "Liuan",
		浒墅关: "Xushuguan",
		阿房宫: "Epanggong",
		东方红: "Dongfanghong",
		卫星: "Weixing",
	};
	const prefixes = [
		["香港西九龙", "Hkwestkowloon"],
		["重庆", "Chongqing"],
		["长沙", "Changsha"],
		["长春", "Changchun"],
		["长治", "Changzhi"],
		["厦门", "Xiamen"],
		["蚌埠", "Bengbu"],
		["番禺", "Panyu"],
		["六安", "Liuan"],
		["莘庄", "Xinzhuang"],
		["乐清", "Yueqing"],
		["涡阳", "Guoyang"],
		["铅山", "Yanshan"],
		["亳州", "Bozhou"],
		["台州", "Taizhou"],
		["丽水", "Lishui"],
	];
	const clean = normalizeStation(station);
	if (exact[clean]) {
		return exact[clean];
	}
	for (const [prefix, py] of prefixes) {
		if (clean.startsWith(prefix)) {
			const rest = pinyin(clean.slice(prefix.length), {
				toneType: "none",
				type: "array",
				v: true,
			})
				.join("")
				.replace(/[^A-Za-z0-9]/g, "");
			const combined = py + rest;
			return combined[0].toUpperCase() + combined.slice(1).toLowerCase();
		}
	}
	const raw = pinyin(clean, { toneType: "none", type: "array", v: true })
		.join("")
		.replace(/[^A-Za-z0-9]/g, "");
	return raw ? raw[0].toUpperCase() + raw.slice(1).toLowerCase() : "";
}

/** 解析 12306 行程通知/短信/订单文本 */
function parse12306Text(rawText) {
	const text = rawText.replace(/\s+/g, " ").trim();

	const trainMatch = text.match(
		/\b([XGTKDCSZNVYL]\d{1,4}|\d{4})(?=次|\s|$)/i,
	);
	const dateMatch =
		text.match(/(\d{4})[年\-/.](\d{1,2})[月\-/.](\d{1,2})日?/) ||
		text.match(/(\d{1,2})月(\d{1,2})日/);
	const timeMatch = text.match(/(\d{1,2}:\d{2})(?=开|\s|$)/);
	const routeMatch =
		text.match(
			/([\u4e00-\u9fff]{2,6}?)站?\s*(?:[-—–→至到]|->)\s*([\u4e00-\u9fff]{2,6}?)站?(?=\s|$|[，,。])/,
		) ||
		text.match(
			/([\u4e00-\u9fff]{2,6})站\s+([\u4e00-\u9fff]{2,6})站/,
		);
	const seatMatch =
		text.match(/(\d{1,2}车\d{2,3}[A-Za-z]?号(?:[上中下]铺|\(静\))?)/) ||
		text.match(/(无座)/);
	const seatClassMatch = text.match(
		/(商务座|特等座|一等座|二等座|优选一等座|新空调\s*硬卧|新空调\s*软卧|新空调硬座|硬卧|软卧|动卧|硬座|软座|高级软卧)/,
	);
	const priceMatch = text.match(
		/(?:票价|￥|¥)\s*(\d+(?:\.\d{1,2})?)\s*元?/,
	);
	const gateMatch = text.match(
		/(?:检票口|检票)[：:\s]*([A-Za-z0-9\u4e00-\u9fff、]+)(?=\s|$|[，,。])/,
	);

	let date = "";
	if (dateMatch) {
		if (dateMatch.length === 4) {
			date = `${dateMatch[1]}-${dateMatch[2].padStart(2, "0")}-${dateMatch[3].padStart(2, "0")}`;
		} else {
			const year = new Date().getFullYear();
			date = `${year}-${dateMatch[1].padStart(2, "0")}-${dateMatch[2].padStart(2, "0")}`;
		}
	}

	const time = timeMatch
		? timeMatch[1]
				.split(":")
				.map((s) => s.padStart(2, "0"))
				.join(":")
		: "";

	return {
		train: trainMatch ? trainMatch[1].toUpperCase() : "",
		from: routeMatch ? normalizeStation(routeMatch[1]) : "",
		to: routeMatch ? normalizeStation(routeMatch[2]) : "",
		date,
		time,
		seat: seatMatch ? seatMatch[1] : "",
		seatClass: seatClassMatch ? seatClassMatch[1] : "",
		price: priceMatch ? Number.parseFloat(priceMatch[1]) : "",
		gate: gateMatch ? gateMatch[1] : "",
	};
}

function parseCliArgs(argv) {
	const flags = {};
	const positional = [];

	for (let i = 0; i < argv.length; i += 1) {
		const arg = argv[i];
		if (arg === "--dry-run") {
			flags.dryRun = true;
		} else if (arg === "--boarding") {
			flags.variant = "boarding";
		} else if (arg === "--refund-fee") {
			flags.refundFee = true;
		} else if (arg === "--gate-raw") {
			flags.gateRaw = true;
		} else if (arg.startsWith("--")) {
			const key = arg.slice(2);
			const next = argv[i + 1];
			if (next !== undefined && !next.startsWith("--")) {
				flags[key] = next;
				i += 1;
			}
		} else {
			positional.push(arg);
		}
	}

	return { flags, positional };
}

function formatEntryCode(entry) {
	const lines = ["\t{"];
	lines.push(`\t\ttrain: ${JSON.stringify(entry.train)},`);
	lines.push(`\t\tfrom: ${JSON.stringify(entry.from)},`);
	lines.push(`\t\tto: ${JSON.stringify(entry.to)},`);
	lines.push(`\t\tdate: ${JSON.stringify(entry.date)},`);
	lines.push(`\t\ttime: ${JSON.stringify(entry.time)},`);
	lines.push(`\t\tseat: ${JSON.stringify(entry.seat)},`);
	lines.push(`\t\tseatClass: ${JSON.stringify(entry.seatClass ?? "")},`);
	lines.push(`\t\tprice: ${entry.price},`);
	if (entry.gate) {
		lines.push(`\t\tgate: ${JSON.stringify(entry.gate)},`);
	}
	if (entry.gateRaw) {
		lines.push("\t\tgateRaw: true,");
	}
	if (entry.badge) {
		lines.push(`\t\tbadge: ${JSON.stringify(entry.badge)},`);
	}
	if (entry.refundFee) {
		lines.push("\t\trefundFee: true,");
	}
	if (entry.color) {
		lines.push(`\t\tcolor: ${JSON.stringify(entry.color)},`);
	}
	if (entry.variant && entry.variant !== "reimbursement") {
		lines.push(`\t\tvariant: ${JSON.stringify(entry.variant)},`);
	}
	if (entry.seq !== undefined && Number.isFinite(entry.seq)) {
		lines.push(`\t\tseq: ${entry.seq},`);
	}
	lines.push("\t},");
	return lines.join("\n");
}

function insertIntoTicketsFile(entryCode) {
	const source = fs.readFileSync(ticketsFilePath, "utf8");
	const marker = "export const ticketsData: TrainTicketInput[] = [";
	const markerIdx = source.indexOf(marker);
	if (markerIdx === -1) {
		throw new Error("在 src/data/tickets.ts 中未找到 ticketsData 数组定义");
	}
	const insertPos = markerIdx + marker.length;
	const updated = `${source.slice(0, insertPos)}\n${entryCode}${source.slice(insertPos)}`;
	fs.writeFileSync(ticketsFilePath, updated, "utf8");
}

async function promptInteractive(prefill = {}) {
	const rl = readline.createInterface({ input, output });
	try {
		const ask = async (label, defaultVal = "") => {
			const hint = defaultVal ? ` [${defaultVal}]` : "";
			const ans = (await rl.question(`${label}${hint}: `)).trim();
			return ans || defaultVal;
		};

		const pasted = await ask(
			"可直接粘贴 12306 行程文本自动解析（留空跳过逐项填写）",
			"",
		);
		const parsed = pasted ? parse12306Text(pasted) : {};
		const merged = { ...prefill, ...parsed };

		const train = (await ask("车次 (如 G9469 / K1506 / Y701 / V527)", merged.train || "")).toUpperCase();
		const from = normalizeStation(await ask("出发站 (如 苏州北)", merged.from || ""));
		const to = normalizeStation(await ask("到达站 (如 上海虹桥)", merged.to || ""));
		const date = await ask("乘车日期 YYYY-MM-DD", merged.date || new Date().toISOString().slice(0, 10));
		const time = await ask("开车时间 HH:mm", merged.time || "08:00");
		const seat = await ask("车厢席位 (如 05车06B号 / 无座)", merged.seat || "01车01A号");
		const autoColor = previewColor(train, date, merged.color);
		const defaultSeatClass = autoColor === "blue" ? "二等座" : "硬座";
		const seatClass = await ask("席别 (可留空)", merged.seatClass ?? defaultSeatClass);
		const priceStr = await ask("票价（元）", merged.price ? String(merged.price) : "0");
		const gate = await ask("检票口 (可选)", merged.gate || "");
		const badge = await ask("圆圈标识 (可选，如 惠/网/学/支)", merged.badge || "");
		const colorOverride = await ask(
			`票色覆盖 (当前自动判定：${autoColor === "blue" ? "蓝票" : "红票"}，回车保持默认，或输入 blue/red)`,
			merged.color || "",
		);
		const variantAns = await ask(
			"票面制式 (回车默认报销凭证，输入 boarding 为金山铁路非实名磁票)",
			merged.variant || "",
		);
		const seqStr = await ask("同日多程序号 seq (可选数字)", merged.seq ? String(merged.seq) : "");

		return {
			train,
			from,
			to,
			date,
			time,
			seat,
			seatClass,
			price: Number.parseFloat(priceStr),
			gate: gate || undefined,
			badge: badge || undefined,
			color:
				colorOverride === "blue" || colorOverride === "red"
					? colorOverride
					: undefined,
			variant: variantAns === "boarding" ? "boarding" : undefined,
			seq: seqStr ? Number.parseInt(seqStr, 10) : undefined,
		};
	} finally {
		rl.close();
	}
}

async function main() {
	const { flags, positional } = parseCliArgs(process.argv.slice(2));

	let entry;
	if (flags.parse) {
		const parsed = parse12306Text(flags.parse);
		entry = {
			...parsed,
			gate: flags.gate ?? parsed.gate,
			gateRaw: flags.gateRaw,
			badge: flags.badge,
			color: flags.color,
			variant: flags.variant,
			refundFee: flags.refundFee,
			seq: flags.seq ? Number.parseInt(flags.seq, 10) : undefined,
		};
	} else if (positional.length >= 6) {
		const [train, from, to, date, time, seat, seatClass, priceArg] = positional;
		entry = {
			train: train.toUpperCase(),
			from: normalizeStation(from),
			to: normalizeStation(to),
			date,
			time,
			seat,
			seatClass: priceArg !== undefined ? seatClass : "",
			price: Number.parseFloat(priceArg !== undefined ? priceArg : seatClass),
			gate: flags.gate,
			gateRaw: flags.gateRaw,
			badge: flags.badge,
			color: flags.color,
			variant: flags.variant,
			refundFee: flags.refundFee,
			seq: flags.seq ? Number.parseInt(flags.seq, 10) : undefined,
		};
	} else {
		entry = await promptInteractive({
			gate: flags.gate,
			badge: flags.badge,
			color: flags.color,
			variant: flags.variant,
		});
	}

	const required = ["train", "from", "to", "date", "time", "seat"];
	const missing = required.filter((k) => !entry[k]);
	if (missing.length > 0 || !Number.isFinite(entry.price)) {
		console.error(`✗ 缺少必要字段或票价无效：${missing.join(", ") || "price"}`);
		console.error(
			'用法示例：pnpm new-ticket G9469 苏州北 上海虹桥 2026-05-02 09:06 05车06B号 二等座 39 --gate 2B --badge 惠',
		);
		process.exit(1);
	}

	const resolvedColor = previewColor(entry.train, entry.date, entry.color);
	const codeSnippet = formatEntryCode(entry);

	console.log("\n===== 车票解析预览 =====");
	console.log(
		`车次：${entry.train}  |  底色：${resolvedColor === "blue" ? "蓝票 (高铁/动车)" : "红票 (普速/旅游)"}  |  制式：${entry.variant === "boarding" ? "非实名乘车磁票" : "报销凭证"}`,
	);
	console.log(
		`区间：${entry.from} (${previewPinyin(entry.from)}) → ${entry.to} (${previewPinyin(entry.to)})`,
	);
	console.log(
		`时间：${entry.date} ${entry.time}开  |  席位：${entry.seat} ${entry.seatClass || ""}  |  票价：￥${entry.price.toFixed(1)}元`,
	);

	if (flags.dryRun) {
		console.log("\n[dry-run] 将写入的代码片段：\n" + codeSnippet);
		return;
	}

	insertIntoTicketsFile(codeSnippet);
	console.log(`\n✓ 已写入 ${path.relative(rootDir, ticketsFilePath)}`);
	console.log("  运行 pnpm dev 即可在 /favorites/ 实时查看生成的高清车票。");
}

main().catch((err) => {
	console.error(err.message || err);
	process.exit(1);
});
