import { pinyin } from "pinyin-pro";

import { normalizeStationName } from "./train-rules";

/**
 * 中国铁路特殊站名官方英文/拼音表（优先全名匹配）。
 * 放置于 src/utils/ticket/ 而非 src/data/，避免被 scripts/compress-fonts.js 误扫进 UI 字体子集。
 */
const EXACT_STATION_PINYIN: Record<string, string> = {
	香港西九龙: "Hkwestkowloon",
	莘庄: "Xinzhuang",
	六安: "Liuan",
	浒墅关: "Xushuguan",
	阿房宫: "Epanggong",
	东方红: "Dongfanghong",
	卫星: "Weixing",
	亭林: "Tinglin",
	阳澄湖: "Yangchenghu",
	苏州园区: "Suzhouyuanqu",
	苏州新区: "Suzhouxinqu",
	上海虹桥: "Shanghaihongqiao",
	上海松江: "Shanghaisongjiang",
	广州白云: "Guangzhoubaiyun",
};

/**
 * 易错多音字城市/地名前缀表（用于自动匹配带东/西/南/北/新等后缀的衍生站名）。
 */
const POLYPHONE_PREFIX_PINYIN: Array<[string, string]> = [
	["香港西九龙", "Hkwestkowloon"],
	["都江堰", "Dujiangyan"],
	["重安江", "Chonganjiang"],
	["浒墅关", "Xushuguan"],
	["阿房宫", "Epanggong"],
	["重庆", "Chongqing"],
	["长沙", "Changsha"],
	["长春", "Changchun"],
	["长治", "Changzhi"],
	["长兴", "Changxing"],
	["长寿", "Changshou"],
	["长宁", "Changning"],
	["长白山", "Changbaishan"],
	["厦门", "Xiamen"],
	["蚌埠", "Bengbu"],
	["番禺", "Panyu"],
	["六安", "Liuan"],
	["六盘水", "Liupanshui"],
	["莘庄", "Xinzhuang"],
	["乐清", "Yueqing"],
	["乐山", "Leshan"],
	["乐平", "Leping"],
	["乐昌", "Lechang"],
	["乐东", "Ledong"],
	["涡阳", "Guoyang"],
	["铅山", "Yanshan"],
	["亳州", "Bozhou"],
	["台州", "Taizhou"],
	["丽水", "Lishui"],
	["穆棱", "Muling"],
	["洪洞", "Hongtong"],
	["单县", "Shanxian"],
	["大足", "Dazu"],
	["东莞", "Dongguan"],
	["佛山", "Foshan"],
	["蔚县", "Yuxian"],
	["都匀", "Duyun"],
	["浚县", "Xunxian"],
	["泌阳", "Biyang"],
	["歙县", "Shexian"],
	["黟县", "Yixian"],
	["潜山", "Qianshan"],
	["宿迁", "Suqian"],
	["宿州", "Suzhou"],
	["朝阳", "Chaoyang"],
	["句容", "Jurong"],
	["昆山", "Kunshan"],
	["株洲", "Zhuzhou"],
	["镇江", "Zhenjiang"],
	["常州", "Changzhou"],
];

function capitalizeFirst(value: string): string {
	const cleaned = value.trim().replace(/[^A-Za-z0-9']/g, "");
	if (!cleaned) {
		return "";
	}
	return cleaned.charAt(0).toUpperCase() + cleaned.slice(1).toLowerCase();
}

function toRawPinyin(text: string): string {
	if (!text) {
		return "";
	}
	const syllables = pinyin(text, {
		toneType: "none",
		type: "array",
		v: true,
	});
	return syllables.join("").replace(/[^A-Za-z0-9]/g, "");
}

/**
 * 解析中国铁路站名拼音（首字母大写、其余小写无空格，如 Shanghaihongqiao、Xinzhuang、Hkwestkowloon）。
 */
export function resolveStationPinyin(
	station: string,
	manualOverride?: string,
): string {
	if (manualOverride && manualOverride.trim()) {
		return manualOverride.trim();
	}

	const name = normalizeStationName(station);
	if (!name) {
		return "";
	}

	if (EXACT_STATION_PINYIN[name]) {
		return EXACT_STATION_PINYIN[name];
	}

	for (const [prefix, prefixPinyin] of POLYPHONE_PREFIX_PINYIN) {
		if (name.startsWith(prefix)) {
			const rest = name.slice(prefix.length);
			return capitalizeFirst(prefixPinyin + toRawPinyin(rest));
		}
	}

	return capitalizeFirst(toRawPinyin(name));
}
