import * as fs from "node:fs";
import * as path from "node:path";

import { getResolvedJrTickets, getResolvedTickets } from "@/data/tickets";
import { TRAIN_CODE_REGEX } from "@/utils/ticket/train-rules";

export interface FavoriteItem {
	id: string;
	src: string;
	alt: string;
	title: string;
	caption?: string;
	date: string;
	time?: string;
	mtime: number;
	birthtime: number;
	sequence: number;
	meta?: {
		type: string; // 'TRAIN' | 'FLIGHT' | 'MOVIE' | 'COLL'
		code?: string; // 车次号或航班号
	};
}

/**
 * 智能提取文件名中的信息
 * 支持格式：G1724_2025-10-06.png, MU5678_旅行_20251006_1.jpg
 */
function parseFileInfo(fileName: string, fileMtime: Date) {
	const parts = fileName.split("_");
	let type = "COLL";
	let code = "MEMO";
	let extractedDate = "";
	let description = "";
	let sequence = 0;

	// 1. 尝试从各分段中提取信息
	for (let i = 0; i < parts.length; i++) {
		const part = parts[i];
		// 匹配日期 (YYYY-MM-DD 或 YYYYMMDD)
		const dateMatch = part.match(/(\d{4}-\d{2}-\d{2})|(\d{8})/);
		if (dateMatch && !extractedDate) {
			extractedDate = dateMatch[0].includes("-")
				? dateMatch[0]
				: `${dateMatch[0].substring(0, 4)}-${dateMatch[0].substring(4, 6)}-${dateMatch[0].substring(6, 8)}`;
			continue;
		}

		// 匹配上海磁悬浮
		if (
			part.toUpperCase() === "SMT" ||
			part.toLowerCase() === "shanghaimaglevtrain"
		) {
			type = "TRAIN";
			code = "SMT";
			description = "上海磁悬浮";
			continue;
		}

		// 匹配车次 (兼容 2026 国铁新旧两版字头：X/G/T/K/D/C/S/Z/N/V/Y/L + 数字，或纯四位数字)
		const trainMatch = part.match(TRAIN_CODE_REGEX);
		if (trainMatch) {
			type = "TRAIN";
			code = trainMatch[0].toUpperCase();
			continue;
		}

		// 匹配航班 (两个大写字母 + 3到4位数字)
		const flightMatch = part.match(/^[A-Z]{2}\d{3,4}$/i);
		if (flightMatch) {
			type = "FLIGHT";
			code = flightMatch[0].toUpperCase();
			continue;
		}

		// 如果是最后一部分且是纯数字，视为序号
		if (i === parts.length - 1 && /^\d+$/.test(part) && part.length < 4) {
			sequence = Number.parseInt(part, 10);
			continue;
		}

		// 如果不是日期也不是代号，则视为描述
		if (part && !description) {
			description = part;
		}
	}

	// 2. 匹配电影关键字
	if (fileName.includes("电影") || fileName.toUpperCase().includes("MOVIE")) {
		type = "MOVIE";
		code = "FILM";
	}

	// 3. 确定最终标题 (如果描述为空，则用代号)
	const title = description || code;

	// 4. 确定最终日期 (文件名日期优先级高于文件修改日期)
	const finalDate = extractedDate || fileMtime.toISOString().split("T")[0];

	return {
		title,
		date: finalDate,
		sequence,
		meta: { type, code },
	};
}

export async function scanFavorites(): Promise<FavoriteItem[]> {
	const items: FavoriteItem[] = [];

	// 1. 载入结构化国铁车票数据（构建期渲染为 /tickets/<id>.webp 静态图片）
	const tickets = getResolvedTickets();
	for (const ticket of tickets) {
		const dateTs = new Date(ticket.date).getTime();
		items.push({
			id: ticket.id,
			src: ticket.imageSrc,
			alt: ticket.caption,
			title: ticket.title,
			caption: ticket.caption,
			date: ticket.date,
			time: ticket.time,
			mtime: dateTs,
			birthtime: dateTs,
			sequence: ticket.seq,
			meta: {
				type: "TRAIN",
				code: ticket.train,
			},
		});
	}

	// 1.5 载入结构化 JR 新干线 MARS 磁票数据（构建期渲染为 /tickets/<id>.webp）
	const jrTickets = getResolvedJrTickets();
	for (const ticket of jrTickets) {
		const dateTs = new Date(ticket.date).getTime();
		items.push({
			id: ticket.id,
			src: ticket.imageSrc,
			alt: ticket.caption,
			title: ticket.title,
			caption: ticket.caption,
			date: ticket.date,
			time: ticket.departTime,
			mtime: dateTs,
			birthtime: dateTs,
			sequence: ticket.seq,
			meta: {
				type: "TRAIN",
				code: ticket.train,
			},
		});
	}

	// 2. 扫描 public/images/favorites/ 下的原图藏品（机票、磁悬浮、景点门票等）
	const favoritesDir = path.join(process.cwd(), "public/images/favorites");

	if (!fs.existsSync(favoritesDir)) {
		try {
			fs.mkdirSync(favoritesDir, { recursive: true });
		} catch {}
	} else {
		function walkDir(currentPath: string) {
			const files = fs.readdirSync(currentPath, { withFileTypes: true });

			for (const file of files) {
				const filePath = path.join(currentPath, file.name);
				if (file.isDirectory()) {
					walkDir(filePath);
				} else {
					const ext = path.extname(file.name).toLowerCase();
					if (
						[
							".jpg",
							".jpeg",
							".png",
							".gif",
							".webp",
							".svg",
							".avif",
							".bmp",
						].includes(ext)
					) {
						const stats = fs.statSync(filePath);
						const relativePath = path.relative(
							path.join(process.cwd(), "public"),
							filePath,
						);

						const baseName = path.basename(file.name, ext);
						const info = parseFileInfo(baseName, stats.mtime);

						items.push({
							id: baseName,
							src: `/${relativePath.replace(/\\/g, "/")}`,
							alt: info.title,
							title: info.title,
							date: info.date,
							mtime: new Date(info.date).getTime(),
							birthtime: stats.birthtimeMs || stats.ctimeMs,
							sequence: info.sequence,
							meta: info.meta,
						});
					}
				}
			}
		}

		walkDir(favoritesDir);
	}

	// 3. 综合排序逻辑
	return items.sort((a, b) => {
		// 首先按记录日期 (date) 降序排列
		if (b.mtime !== a.mtime) {
			return b.mtime - a.mtime;
		}
		// 日期相同，按同日序号 (sequence) 降序排列
		if (b.sequence !== a.sequence) {
			return b.sequence - a.sequence;
		}
		// 序号也相同，按开车时刻降序排列
		if (a.time && b.time && a.time !== b.time) {
			return b.time.localeCompare(a.time);
		}
		return b.id.localeCompare(a.id);
	});
}
