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
	/** 乘车券有效截止日期 YYYY-MM-DD（多日有效普通乘车券使用，如 4 日有效） */
	validUntilDate?: string;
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
	/** 附加票面状态备注（打印于“仅供报销使用”上方，如“始发改签”“变更到站”） */
	remark?: string;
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
	remark: string;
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

export interface JrTicketInput {
	/** 可选稳定 ID；留空按 `${date}_${trainSlug}` 生成 */
	id?: string;
	/** 票种排版模式：reserved（指定席/smart EX，默认）| fare（普通乗車券）| non-reserved（新幹線自由席特急券） */
	mode?: "reserved" | "fare" | "non-reserved";
	/** 发行公司底纸（目前支持 JR東海 JR-C） */
	company: "JR-C";
	/** 左上角方框支付标识，如 "海C"（现金购票留空） */
	paymentMark?: string;
	/** 方框右侧预约服务名，如 "smart EX" */
	serviceLabel?: string;
	/** 右上角 R 编号，如 "R987" */
	rCode?: string;
	/** 券种标题，如 "乗車券・新幹線特急券" 或 "乗車券・新幹線自由席特急券" */
	ticketTitle: string;
	/** 标题右侧星号个数（默认 7） */
	titleAsterisks?: number;
	/** 企画/特企编号，如 "(企)830" */
	planCode?: string;
	/** 新干线经由方块标识（true = 实心 ■，false = 小点 ・） */
	shinkansenBlocks?: boolean[];
	/** 出发站（日文 / 英文 / 卡片展示中文名） */
	from: string;
	fromEn?: string;
	fromZh: string;
	/** 出发站特定都区市内反白单字，如 "京" */
	fromAreaChar?: string;
	/** 到达站（日文 / 英文 / 卡片展示中文名） */
	to: string;
	toEn?: string;
	toZh: string;
	/** 到达站特定都区市内反白单字，如 "区" */
	toAreaChar?: string;
	/** 乘车日期 YYYY-MM-DD */
	date: string;
	/** 乘车券有效截止日期 YYYY-MM-DD（多日有效普通乘车券使用，如 4 日有效） */
	validUntilDate?: string;
	/** 发车与到达时间 HH:mm（自由席可省略或仅用于排序） */
	departTime?: string;
	arriveTime?: string;
	/** 经由路线，如 "新幹線"（自由席一叶券使用） */
	via?: string;
	/** 自由席有效期右侧提示，如 "途中出場できません。" */
	nonReservedNote?: string;
	/** 右侧 C 编号，如 "C20" */
	cCode?: string;
	/** 列车名与车次，如 "NOZOMI 259" 或时间轴徽章 "新幹線自由席" */
	train: string;
	/** 车厢与座位，如 "1" / "2-D"（自由席留空） */
	car?: string;
	seat?: string;
	/** 禁烟图标（默认指定席 true，自由席 false） */
	noSmoking?: boolean;
	/** 票面总价（不含 ￥），如 "14,920"、"13,320" */
	price: string;
	/** 特急券或运价内译，如 "特6,010" 或 "内訳：乗8,360・特4,960" */
	expressPriceText?: string;
	/** 绿带下方说明行，如 "Invalid for conventional lines" 或 "券面表示の都区市内各駅下車前途無効" */
	notice?: string;
	/** 发行日期与发行端信息，如 "2025.-8.-8海EX予約096(3-  )" 或 "2025.-8.-6   京都駅ＭＶ発行" */
	issueInfo: string;
	/** 发行序号，如 "44029-01" */
	issueNo: string;
	/** 自由席/常规券底部区域与代码行，如 "(3- ) R012 C50" */
	areaCodeText?: string;
	/** 右下角两位数核验码，如 "88" */
	bottomRightCode?: string;
	/** 同日排序序号 */
	seq?: number;
}

export interface ResolvedJrTicket extends JrTicketInput {
	id: string;
	mode: "reserved" | "fare" | "non-reserved";
	titleAsterisks: number;
	shinkansenBlocks: boolean[];
	noSmoking: boolean;
	seq: number;
	title: string;
	caption: string;
	imageSrc: string;
}
