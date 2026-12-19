export type TicketColor = "blue" | "red";

export type TicketVariant = "reimbursement" | "boarding";

export type TicketQrMode = "page-anchor" | "page-url" | "simulated";

export interface TicketDefaults {
	/** 报销凭证默认乘车人姓名 */
	passenger: string;
	/** 报销凭证默认脱敏证件号 */
	idNumber: string;
	/** 二维码内容模式：page-anchor（直达本页对应车票锚点）| page-url（本页首页）| simulated（纯仿真数字） */
	qrMode: TicketQrMode;
	/** 站点“行旅拾光”完整 URL（用于二维码链接模式） */
	favoritesUrl: string;
}

export interface TrainTicketInput {
	/** 可选稳定 ID；留空时自动按 `${date}_${train}`（含 `_seq`）生成 */
	id?: string;
	/** 车次号，如 G9469、K1506、Y701、6224、S1155、X1、N12、V527 */
	train: string;
	/** 出发站（不带“站”字；若带“站”会自动规范化） */
	from: string;
	/** 到达站（不带“站”字；若带“站”会自动规范化） */
	to: string;
	/** 乘车日期 YYYY-MM-DD */
	date: string;
	/** 开车时间 HH:mm */
	time: string;
	/** 票价（数字或字符串，如 39 或 "14.5"） */
	price: number | string;
	/** 车厢与席位号，如 "05车06B号"、"12车010号下铺"、"无座" */
	seat: string;
	/** 席别，如 "二等座"、"一等座"、"硬座"、"新空调 硬卧"；为空时不渲染席别行 */
	seatClass?: string;
	/** 同日多程排序序号（数字越大在时间轴越靠上） */
	seq?: number;
	/** 右上角检票口，如 "2B"、"二楼2B"、"候车室12" */
	gate?: string;
	/** 为 true 时右上角直接原样打印 gate，不加“检票:”前缀（如“第六候车室”） */
	gateRaw?: boolean;
	/** 中间圆圈标识单字，如 "惠"、"网"、"学"、"支"、"折" */
	badge?: string;
	/** 是否打印“退票费”字样（如 6224 退票费报销凭证） */
	refundFee?: boolean;
	/** 手动指定红/蓝票，覆盖按 2026 车次规则的自动判定（适用于 S/C 等特例） */
	color?: TicketColor;
	/** 票面制式：reimbursement（报销凭证，默认）| boarding（非实名乘车磁票，如金山铁路） */
	variant?: TicketVariant;
	/** 覆盖底部虚线框两行文案（如国庆期间“欢度国庆 祝福祖国 / 中国铁路祝您旅途愉快”） */
	noticeLines?: [string, string];
	/** 手动覆盖站名拼音（默认自动查铁路多音字表 + pinyin-pro） */
	fromPinyin?: string;
	toPinyin?: string;
	/** 覆盖单张车票乘车人姓名（仅 reimbursement 模式显示） */
	passenger?: string;
	/** 覆盖单张车票脱敏证件号（仅 reimbursement 模式显示） */
	idNumber?: string;
	/** 覆盖左上角预印红号（默认确定性生成 11 位卷号） */
	serialNo?: string;
	/** 覆盖底部 21 位售票码（默认确定性生成并与左上票号后 7 位呼应） */
	bottomCode?: string;
	/** 覆盖时间轴卡片标题（默认 `${from} → ${to}`） */
	title?: string;
}

export interface ResolvedTrainTicket {
	id: string;
	train: string;
	from: string;
	to: string;
	fromPinyin: string;
	toPinyin: string;
	date: string;
	year: string;
	month: string;
	day: string;
	time: string;
	priceText: string;
	seat: string;
	seatClass: string;
	seq: number;
	gate: string;
	gateRaw: boolean;
	badge: string;
	refundFee: boolean;
	color: TicketColor;
	variant: TicketVariant;
	noticeLines: [string, string];
	passenger: string;
	idNumber: string;
	serialNo: string;
	bottomCode: string;
	qrContent: string;
	title: string;
	caption: string;
	imageSrc: string;
}
