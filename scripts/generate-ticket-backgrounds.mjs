/**
 * 从开源车票生成器 elpwc/simticket（https://github.com/elpwc/simticket）同步并加工
 * 博客构建阶段使用的空白蓝磁票 / 红软纸票底图与专用票面字体（仅限个人非商用展示）：
 *
 * - 蓝磁票底图（blue-bg.png）：基于 `src/assets/tickets/cr_mag_blue.png`（3876×2391），
 *   按 simticket HD 5× 规格（1600×985）高质量缩放，完整保留真实斜侧动车视角、精细菱形防伪网纹、
 *   底部连续 CR 微缩带、圆角轮廓与左右四处外凸梯形撕裂耳。
 * - 红软纸票底图（red-bg.png）：基于 `src/assets/tickets/cr_red.png`（3876×2504），
 *   按 simticket HD 5× 软纸票内芯区域（1610×1100 扣除左右 4% / 上下 7% 白边 => 1482×946）
 *   高质量缩放，渲染时由 Canvas 2D 原样叠加白边与细灰框。
 * - 票面字体（fonts/*.woff2）：同步 `LXGWNeoZhiSong.woff2`（宋体）、`NimbusRomNo9L-Regu.woff2`（拼音衬线）、
 *   `traincode.woff2`（国铁车次专用字体）、`simhei.woff2`（站名与数字黑体）。
 *
 * 运行方式：
 *   node scripts/generate-ticket-backgrounds.mjs --simticket-dir <path-to-elpwc-simticket>
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const outDir = path.join(rootDir, "src", "assets", "ticket");
const fontsOutDir = path.join(outDir, "fonts");

const FONT_FILES = [
	"LXGWNeoZhiSong.woff2",
	"NimbusRomNo9L-Regu.woff2",
	"traincode.woff2",
	"simhei.woff2",
	"JF-Dot-Ayu20.woff2",
];

function parseSimticketDir(argv) {
	const idx = argv.indexOf("--simticket-dir");
	if (idx !== -1 && argv[idx + 1]) {
		return path.resolve(argv[idx + 1]);
	}
	if (process.env.SIMTICKET_DIR) {
		return path.resolve(process.env.SIMTICKET_DIR);
	}
	throw new Error(
		"请通过 --simticket-dir <dir> 或环境变量 SIMTICKET_DIR 指定 elpwc/simticket 本地路径",
	);
}

async function buildBlueBackground(simticketDir) {
	const W = 1600;
	const H = 985;
	const srcPath = path.join(
		simticketDir,
		"src",
		"assets",
		"tickets",
		"cr_mag_blue.png",
	);
	const outPath = path.join(outDir, "blue-bg.png");

	await sharp(srcPath)
		.resize(W, H, { kernel: sharp.kernel.lanczos3, fit: "fill" })
		.ensureAlpha()
		.png({ compressionLevel: 9 })
		.toFile(outPath);

	const sizeKb = (fs.statSync(outPath).size / 1024).toFixed(1);
	console.log(`Generated ${outPath} (${W}x${H}, ${sizeKb} KB)`);
}

async function buildRedBackground(simticketDir) {
	const W = 1482;
	const H = 946;
	const srcPath = path.join(
		simticketDir,
		"src",
		"assets",
		"tickets",
		"cr_red.png",
	);
	const outPath = path.join(outDir, "red-bg.png");

	await sharp(srcPath)
		.resize(W, H, { kernel: sharp.kernel.lanczos3, fit: "fill" })
		.png({ compressionLevel: 9 })
		.toFile(outPath);

	const sizeKb = (fs.statSync(outPath).size / 1024).toFixed(1);
	console.log(`Generated ${outPath} (${W}x${H}, ${sizeKb} KB)`);
}

async function buildJrCentralBackground(simticketDir) {
	// JR MARS 85mm×57.5mm（simticket 5× HD: 310×5 × 210×5 = 1550×1050）
	const W = 1550;
	const H = 1050;
	const srcPath = path.join(
		simticketDir,
		"src",
		"assets",
		"tickets",
		"jr_c.jpg",
	);
	const outPath = path.join(outDir, "jr-c-bg.png");

	await sharp(srcPath)
		.resize(W, H, { kernel: sharp.kernel.lanczos3, fit: "fill" })
		.png({ compressionLevel: 9 })
		.toFile(outPath);

	const sizeKb = (fs.statSync(outPath).size / 1024).toFixed(1);
	console.log(`Generated ${outPath} (${W}x${H}, ${sizeKb} KB)`);
}

function copyFonts(simticketDir) {
	fs.mkdirSync(fontsOutDir, { recursive: true });
	const srcFontsDir = path.join(simticketDir, "src", "assets", "fonts");

	for (const fileName of FONT_FILES) {
		const src = path.join(srcFontsDir, fileName);
		const dest = path.join(fontsOutDir, fileName);
		fs.copyFileSync(src, dest);
		const sizeKb = (fs.statSync(dest).size / 1024).toFixed(1);
		console.log(`Copied ${dest} (${sizeKb} KB)`);
	}
}

async function main() {
	fs.mkdirSync(outDir, { recursive: true });
	const simticketDir = parseSimticketDir(process.argv.slice(2));
	await buildBlueBackground(simticketDir);
	await buildRedBackground(simticketDir);
	await buildJrCentralBackground(simticketDir);
	copyFonts(simticketDir);
}

main().catch((err) => {
	console.error(err);
	process.exit(1);
});
