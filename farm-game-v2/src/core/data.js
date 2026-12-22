// ---------------------------------------------------------------------------
// 溪桥小农庄 · 内容与数值配置（数据驱动，调数值/加内容优先改这里）
// 所有数值均为内部体验版起点，可大胆调整。
// ---------------------------------------------------------------------------

export const GAME = {
  title: '溪桥小农庄',
  subtitle: '慢生活农场物语',
  version: '2.11.0',
  saveKey: 'xiqiao_farm_save_v1',
  startCoins: 100,
  maxPlots: 20,
  plotsPerExpansion: 3,
  dailyFishCasts: 4, // v2.6 起钓鱼不限次数（保留字段兼容旧存档）
  dailyExpeditions: 2,
  dailyWheelSpins: 5, // 流动棋牌车：每日限转 5 次
  fishPerPondHarvest: 2,
};

// ------------------------------ 作物 ---------------------------------------
export const CROPS = {
  radish: {
    id: 'radish', name: '萝卜', seedCost: 5, sell: 7, days: 1, yield: 2, xp: 3,
    unlockLevel: 1, family: 'root', tone: '#f08a7a', leaf: '#6aa36f',
    desc: '长得最快的入门作物',
  },
  lettuce: {
    id: 'lettuce', name: '生菜', seedCost: 12, sell: 9, days: 2, yield: 3, xp: 6,
    unlockLevel: 1, family: 'leaf', tone: '#9fd06f', leaf: '#5f9c5c',
    desc: '浇过水隔天就能收',
  },
  wheat: {
    id: 'wheat', name: '小麦', seedCost: 25, sell: 12, days: 3, yield: 4, xp: 12,
    unlockLevel: 2, family: 'grain', tone: '#f2cc6b', leaf: '#c7a94e',
    desc: '金灿灿的，做便当很顶饱',
  },
  rice: {
    id: 'rice', name: '水稻', seedCost: 22, sell: 10, days: 3, yield: 4, xp: 14,
    unlockLevel: 1, family: 'grain', tone: '#e8d27a', leaf: '#7fae6a', paddy: true,
    desc: '种在水田里；水田有水稻时鱼塘每晚多长 1 天（稻鱼共生）',
  },
  strawberry: {
    id: 'strawberry', name: '草莓', seedCost: 60, sell: 18, days: 4, yield: 5, xp: 28,
    unlockLevel: 3, family: 'fruit', tone: '#ef6f6c', leaf: '#5f9c5c',
    desc: '利润高，就是要多等两天',
  },
  pumpkin: {
    id: 'pumpkin', name: '南瓜', seedCost: 130, sell: 45, days: 5, yield: 4, xp: 55,
    unlockLevel: 4, family: 'melon', tone: '#f09a3e', leaf: '#5f8f55',
    desc: '大块头，订单最爱',
  },
  starberry: {
    id: 'starberry', name: '星莓', seedCost: 0, sell: 120, days: 4, yield: 3, xp: 50,
    unlockLevel: 1, rare: true, family: 'berry', tone: '#b98cf0', leaf: '#6c8f6f',
    desc: '后山迷雾精灵掉落的稀有种子',
  },
  cloudrice: {
    id: 'cloudrice', name: '云稻', seedCost: 0, sell: 90, days: 3, yield: 4, xp: 40,
    unlockLevel: 1, rare: true, family: 'grain', tone: '#e8e2cf', leaf: '#9db884',
    desc: '像云朵一样轻的稻穗，只长在后山',
  },
};

// ------------------------------ 鱼 -----------------------------------------
export const FISH = {
  crucian: {
    id: 'crucian', name: '小鲫鱼', days: 1, sell: 14, fryCost: 20,
    rarity: 'common', rarityLabel: '普通', weight: 30, zone: 0.34,
    tone: '#9fb7c9', desc: '新手鱼，长得快',
  },
  carp: {
    id: 'carp', name: '鲤鱼', days: 2, sell: 30, fryCost: 38,
    rarity: 'common', rarityLabel: '普通', weight: 24, zone: 0.32,
    tone: '#f08a5d', desc: '红尾巴，很喜庆',
  },
  grasscarp: {
    id: 'grasscarp', name: '草鱼', days: 2, sell: 48, fryCost: 60,
    rarity: 'common', rarityLabel: '普通', weight: 18, zone: 0.28,
    tone: '#6fae7a', desc: '吃草长大的实在鱼',
  },
  silverfish: {
    id: 'silverfish', name: '银鱼', days: 2, sell: 60, fryCost: 0,
    rarity: 'uncommon', rarityLabel: '稀有', weight: 11, zone: 0.22,
    tone: '#d7e6ec', desc: '后山溪水里捞到的鱼苗',
  },
  bass: {
    id: 'bass', name: '鲈鱼', days: 3, sell: 70, fryCost: 95,
    rarity: 'uncommon', rarityLabel: '稀有', weight: 8, zone: 0.20,
    tone: '#7f9db0', desc: '刺少肉嫩，鱼贩很喜欢',
  },
  puffer: {
    id: 'puffer', name: '河豚', days: 3, sell: 130, fryCost: 0,
    rarity: 'rare', rarityLabel: '珍稀', weight: 4, zone: 0.15,
    tone: '#f2c46b', desc: '气鼓鼓的，后山才有',
  },
  koi: {
    id: 'koi', name: '锦鲤', days: 4, sell: 180, fryCost: 0,
    rarity: 'rare', rarityLabel: '珍稀', weight: 2.2, zone: 0.13,
    tone: '#ef7b6a', desc: '好运的象征，钓到就赚了',
  },
  moonfish: {
    id: 'moonfish', name: '月光鱼', days: 4, sell: 300, fryCost: 0,
    rarity: 'legend', rarityLabel: '传说', weight: 1.2, zone: 0.11,
    tone: '#c9b6f2', desc: '只有夜晚的溪边才看得见',
  },
};

// ------------------------------ 材料 ---------------------------------------
export const MATERIALS = {
  wood: { id: 'wood', name: '木材', sell: 5, desc: '后山野猪身上蹭下来的？' },
  ore: { id: 'ore', name: '铁矿', sell: 12, desc: '沉甸甸的，鱼贩也收' },
  dew: { id: 'dew', name: '露水', sell: 8, desc: '迷雾精灵留下的清甜露水' },
};

// 成品/可卖物统一索引
export const ITEMS = {};
for (const c of Object.values(CROPS)) {
  ITEMS[c.id] = { id: c.id, kind: 'crop', name: c.name, sell: c.sell, tone: c.tone, desc: c.desc };
}
for (const f of Object.values(FISH)) {
  ITEMS[f.id] = { id: f.id, kind: 'fish', name: f.name, sell: f.sell, tone: f.tone, desc: f.desc };
}
for (const m of Object.values(MATERIALS)) {
  ITEMS[m.id] = { id: m.id, kind: 'material', name: m.name, sell: m.sell, tone: '#c98a5c', desc: m.desc };
}

// ------------------------------ 加工品 / 配方 ---------------------------------
export const PRODUCTS = {
  flour: { id: 'flour', name: '面粉', sell: 40, desc: '小麦磨成的粉，村里点心铺常收。' },
  jam: { id: 'jam', name: '草莓酱', sell: 100, desc: '酸甜浓稠，抹在米糕上正好。' },
  dried_fish: { id: 'dried_fish', name: '鱼干', sell: 70, desc: '晒得香喷喷，能放很久。' },
  rice_cake: { id: 'rice_cake', name: '米糕', sell: 96, desc: '用新米蒸的，软软糯糯。' },
  ricefish: { id: 'ricefish', name: '稻花鱼', sell: 45, desc: '稻鱼共生的小惊喜：收水稻时偶尔一起带回来。' },
};
for (const pr of Object.values(PRODUCTS)) {
  ITEMS[pr.id] = { id: pr.id, kind: 'product', name: pr.name, sell: pr.sell, tone: '#f2cc6b', desc: pr.desc };
}

export const RECIPES = [
  { id: 'flour', name: '面粉', out: 'flour', qty: 1, xp: 8, needs: [{ kind: 'crop', id: 'wheat', qty: 2 }], desc: '2 小麦 → 1 面粉' },
  { id: 'dried_fish', name: '鱼干', out: 'dried_fish', qty: 1, xp: 12, needs: [{ kind: 'any_fish', qty: 2 }], desc: '2 条任意鱼 → 1 鱼干' },
  { id: 'rice_cake', name: '米糕', out: 'rice_cake', qty: 1, xp: 14, needs: [{ kind: 'crop', id: 'rice', qty: 3 }], desc: '3 水稻 → 1 米糕' },
  { id: 'jam', name: '草莓酱', out: 'jam', qty: 1, xp: 16, needs: [{ kind: 'crop', id: 'strawberry', qty: 3 }], desc: '3 草莓 → 1 罐草莓酱' },
];

export const KIND_LABEL = { crop: '作物', fish: '鱼', material: '材料', product: '加工品' };

export const FAMILY_LABEL = {
  root: '根茎', leaf: '叶菜', grain: '禾谷', fruit: '果菜', melon: '瓜类', berry: '浆果',
};

// ------------------------------ 节气 / 轮作 -----------------------------------
export let SOLAR_TERMS = [
  { id: 'chunfen', name: '春分', crops: ['radish', 'lettuce', 'rice'], desc: '宜种：萝卜、生菜、水稻（收获时金币 +15%）' },
  { id: 'guyu', name: '谷雨', crops: ['wheat', 'rice', 'strawberry'], desc: '宜种：小麦、水稻、草莓（收获时金币 +15%）' },
  { id: 'xiaoman', name: '小满', crops: ['strawberry', 'pumpkin', 'starberry', 'cloudrice'], desc: '宜种：草莓、南瓜、星莓、云稻（收获时金币 +15%）' },
];

export function solarTermForDay(day) {
  const idx = Math.floor((Math.max(1, day) - 1) / 7) % SOLAR_TERMS.length;
  return SOLAR_TERMS[idx];
}

export let VILLAGE_REP = {
  orderGain: 2,
  deliveryGain: 3,
  orderBonusThreshold: 15,
  orderBonusRate: 0.10,
  titles: [
    { min: 0, name: '溪桥新村民' },
    { min: 6, name: '热心村民' },
    { min: 15, name: '溪桥能手' },
    { min: 30, name: '荣誉村民' },
  ],
};

// ------------------------------ 钓鱼 v2（抛候起收） ---------------------------
export const BAITS = {
  worm: {
    id: 'worm', name: '蚯蚓饵', short: '蚯蚓', start: 4,
    desc: '基础饵：什么鱼都吃一点',
    bias: { crucian: 1.1, carp: 1.1, grasscarp: 1.1, silverfish: 1.0, bass: 1.0, puffer: 1.0, koi: 1.0, moonfish: 1.0 },
  },
  corn: {
    id: 'corn', name: '玉米饵', short: '玉米',
    desc: '草食鱼更爱：草鱼 / 鲤鱼 / 鲫鱼',
    bias: { crucian: 1.25, carp: 1.25, grasscarp: 1.8, silverfish: 1.05, bass: 0.85, puffer: 0.6, koi: 0.55, moonfish: 0.4 },
  },
  shrimp: {
    id: 'shrimp', name: '虾米饵', short: '虾米',
    desc: '肉食 / 稀有鱼更爱：鲈鱼、河豚、锦鲤、月光鱼',
    bias: { crucian: 0.6, carp: 0.6, grasscarp: 0.65, silverfish: 0.95, bass: 1.8, puffer: 1.9, koi: 2.0, moonfish: 2.2 },
  },
};

export const BAIT_CRAFT = {
  worm: { needs: [{ kind: 'any_crop', qty: 2 }], desc: '2 份任意作物 → 1 蚯蚓饵' },
  corn: { needs: [{ kind: 'crop', id: 'wheat', qty: 2 }], desc: '2 小麦 → 1 玉米饵' },
  shrimp: { needs: [{ kind: 'any_fish', qty: 1 }], desc: '1 条任意鱼 → 1 虾米饵' },
};

export const FISHING_DEPTHS = [
  { id: 0, name: '近岸', short: '近', desc: '小鱼多，稳妥', bias: { common: 1.5, uncommon: 0.85, rare: 0.35, legend: 0.1 } },
  { id: 1, name: '中水', short: '中', desc: '品种均衡', bias: { common: 1.0, uncommon: 1.2, rare: 0.85, legend: 0.45 } },
  { id: 2, name: '远水', short: '远', desc: '大鱼多，难度高', bias: { common: 0.55, uncommon: 1.05, rare: 1.8, legend: 2.4 } },
];

export const FISH_DIFFICULTY = {
  common: { zone: 0.28, speed: 48, patterns: ['steady', 'down', 'up'], fakeChance: 0.15, biteWindow: 1.0, wait: [0.8, 2.2] },
  uncommon: { zone: 0.22, speed: 62, patterns: ['steady', 'down', 'up', 'dash'], fakeChance: 0.3, biteWindow: 0.85, wait: [1.0, 2.7] },
  rare: { zone: 0.18, speed: 76, patterns: ['down', 'up', 'dash'], fakeChance: 0.4, biteWindow: 0.72, wait: [1.2, 3.1] },
  legend: { zone: 0.14, speed: 90, patterns: ['dash', 'up', 'dash'], fakeChance: 0.5, biteWindow: 0.6, wait: [1.4, 3.5] },
};

export const FISH_PATTERN_LABEL = { steady: '稳', down: '沉', up: '浮', dash: '冲刺' };

// ------------------------------ 棋牌 v2.1（标准规则） -------------------------
export const BLACKJACK = {
  target: 21,
  dealerStand: 17,        // 庄家软 17 停牌（S17）
  winPayout: 2,           // 普通赢：含本金 ×2（赢 1 赔 1）
  blackjackPayout: 2.5,   // 黑杰克：含本金 ×2.5（赢 3 赔 2）
  pushPayout: 1,          // 平局退本金
  note: 'A=1 或 11；J/Q/K/10=10；庄家 17 点必停；黑杰克 3:2；可双倍不可分牌；每次抽牌独立（等价无穷副牌）',
};

// 骰宝：3 颗骰子；大/小/单/双 遇围骰通吃；概率与回报率公开
export const SICBO_BETS = [
  { id: 'small', name: '小', short: '小', range: '4–10', mult: 2, wins: 105, total: 216, desc: '三颗点数和 4–10；围骰通吃' },
  { id: 'big', name: '大', short: '大', range: '11–17', mult: 2, wins: 105, total: 216, desc: '三颗点数和 11–17；围骰通吃' },
  { id: 'odd', name: '单', short: '单', range: '和为单', mult: 2, wins: 105, total: 216, desc: '点数和为单；围骰通吃' },
  { id: 'even', name: '双', short: '双', range: '和为双', mult: 2, wins: 105, total: 216, desc: '点数和为双；围骰通吃' },
  { id: 'triple', name: '围骰', short: '围骰', range: '三颗同点', mult: 34, wins: 6, total: 216, desc: '三颗骰子点数全同（1:33）' },
];

// 押庄闲（百家乐规则）：庄赢抽水 5%；和局退本金（押和另算）
export const BACCARAT_BETS = [
  { id: 'banker', name: '庄', short: '庄', payout: 1.95, prob: 0.4586, desc: '庄赢 1 赔 0.95（抽水 5%）；和局退注' },
  { id: 'player', name: '闲', short: '闲', payout: 2, prob: 0.4462, desc: '闲赢 1 赔 1；和局退注' },
  { id: 'tie', name: '和', short: '和', payout: 9, prob: 0.0952, desc: '双方点数相同 1 赔 8' },
];
export const BACCARAT = {
  dealerRule: '闲家 0–5 补牌、6–7 停牌；庄家按第三张牌规则补牌；双方 8–9 点自然停牌',
  note: '每次抽牌独立（等价无穷副牌）；押庄/押闲遇和局退本金',
};

// ------------------------------ 等级（长期成长 Lv.1–15） ----------------------
export const LEVELS = [
  { level: 1, xp: 0, unlock: '萝卜、生菜、鱼塘' },
  { level: 2, xp: 50, unlock: '小麦 · 可扩建土地（300 金币）' },
  { level: 3, xp: 150, unlock: '草莓 · 农机店：自动喷灌 / 收割机' },
  { level: 4, xp: 400, unlock: '南瓜 · 鱼塘 +1 槽 · 小货车 / 播种机' },
  { level: 5, xp: 900, unlock: '鱼塘 +1 槽' },
  { level: 6, xp: 1600, unlock: '可扩建土地（800 金币）' },
  { level: 7, xp: 2600, unlock: '鱼塘 +1 槽（第 5 槽）· 智能大棚' },
  { level: 8, xp: 4000, unlock: '南坡新田 8 块 · 冷链小卡 · 每日远征 +1' },
  { level: 9, xp: 6000, unlock: '鱼塘 +1 槽（第 6 槽）' },
  { level: 10, xp: 8500, unlock: '溪桥村荣誉村民称号' },
  { level: 11, xp: 11500, unlock: '庄园新星（解锁全部长期目标）' },
  { level: 12, xp: 15000, unlock: '家庭农场主' },
  { level: 13, xp: 19000, unlock: '乡村创业带头人' },
  { level: 14, xp: 23500, unlock: '溪桥名人' },
  { level: 15, xp: 29000, unlock: '溪桥传奇（满级）' },
];

export const EXPANSIONS = [
  { cost: 300, level: 2, add: 3, label: '东边那垄地' },
  { cost: 800, level: 6, add: 3, label: '河边的水浇地' },
  { cost: 1800, level: 8, add: 8, label: '南坡新田（8 块）' },
];

// ------------------------------ 农机工具（农机店购买） ------------------------
export const TOOLS = [
  {
    id: 'sprinkler', name: '自动喷灌', cost: 800, level: 3, icon: 'drop',
    desc: '田里铺好水管：每晚自动给所有作物浇水，不用再手动浇水（等于每晚都多长 1 天）。',
  },
  {
    id: 'harvester', name: '小型收割机', cost: 700, level: 3, icon: 'crop_wheat',
    desc: '解锁「一键收获」：在农田木牌的总览面板里一次收完所有成熟作物。',
  },
  {
    id: 'seeder', name: '手扶播种机', cost: 1000, level: 4, icon: 'seed',
    desc: '解锁「一键播种」：在农田总览里选一种作物，自动把同类型空地全部种满（种子不够自动买）。',
  },
  {
    id: 'greenhouse', name: '智能大棚', cost: 2600, level: 7, icon: 'crop_strawberry',
    desc: '棚里恒温：所有未成熟作物每晚额外再长 1 天，大规模种田更省心。',
  },
];

// ------------------------------ 车辆（送货 / 村内代步） -----------------------
export const VEHICLES = {
  trike: {
    id: 'trike', name: '三轮车', cost: 0, level: 1, cargo: 1, tipBonus: 0, villageSpeed: 188, armor: 1,
    desc: '爷爷留下的三轮车：每次送 1 单，送货稳当。',
  },
  truck: {
    id: 'truck', name: '小货车', cost: 2200, level: 4, cargo: 2, tipBonus: 0.15, villageSpeed: 230, armor: 2,
    desc: '一次装 2 单货，村内更快，小费 15%，护甲 2 次。',
  },
  coldtruck: {
    id: 'coldtruck', name: '冷链小卡', cost: 6000, level: 8, cargo: 3, tipBonus: 0.30, villageSpeed: 260, armor: 3,
    desc: '一次装 3 单货，冷链小费 30%，护甲 3 次。',
  },
};
export const VEHICLE_ORDER = ['trike', 'truck', 'coldtruck'];

// ------------------------------ 庄园评级（长期目标） --------------------------
export const ESTATE_TIERS = [
  { id: 0, name: '小农户', pts: 0, reward: 0, desc: '刚回村，地不多，慢慢来' },
  { id: 1, name: '家庭农场', pts: 350, reward: 150, desc: '一星庄园：田里有了起色' },
  { id: 2, name: '生态农庄', pts: 900, reward: 300, desc: '二星庄园：稻鱼共生、六畜兴旺' },
  { id: 3, name: '溪桥庄园', pts: 1800, reward: 600, desc: '三星庄园：村里人都来参观' },
  { id: 4, name: '现代农业园', pts: 3200, reward: 1500, desc: '四星庄园：农机齐备、送货成队' },
  { id: 5, name: '溪桥农业合作社', pts: 6000, reward: 3000, desc: '五星庄园：带着乡亲一起富' },
];

// ------------------------------ 镇上送货 / 公路驾驶 --------------------------
export const DESTINATIONS = [
  { id: 0, name: '溪桥镇口', dist: 520, mult: 1.0, desc: '最近的镇口集市' },
  { id: 1, name: '柳湾村', dist: 900, mult: 1.25, desc: '过桥再走一段的邻村' },
  { id: 2, name: '青石镇', dist: 1320, mult: 1.55, desc: '最远的山镇，弯多、障碍多' },
];
export const DRIVE = {
  baseSpeed: 46,          // 公路车速（米/秒）
  viewDist: 520,          // 可见前方距离
  steerSpeed: 2.4,        // 转向速度（路宽单位/秒）
  hitSlow: 0.55,          // 撞到障碍后的速度倍率
  slowRecover: 1.1,       // 速度恢复（每秒）
  offroadSlow: 0.55,      // 冲出路面速度倍率
  timeLimit: 95,          // 秒；超时按迟到送达处理（无速度奖励）
  cleanTipRate: 0.10,     // 货物完好无损的小费 +10%
  speedTipMax: 0.15,      // 提前到达的小费最多 +15%
  damagePerHit: 0.18,     // 超过车辆护甲后的每次碰撞扣货物完好度
  obstacleKinds: [
    { id: 'rock', name: '石块', w: 0.24, damage: true },
    { id: 'cone', name: '路锥', w: 0.20, damage: true },
    { id: 'chicken', name: '过路鸡', w: 0.22, damage: true },
    { id: 'puddle', name: '水坑', w: 0.30, damage: false },
  ],
};

// ------------------------------ 天气 ---------------------------------------
export let WEATHERS = {
  sunny: { id: 'sunny', name: '晴天', short: '订单 +10%', desc: '今天阳光很好，订单金币 +10%。' },
  rainy: { id: 'rainy', name: '雨天', short: '生长加速 · 稀有鱼↑', desc: '今晚作物和鱼塘额外生长 1 天；钓鱼时稀有鱼概率提升。' },
  windy: { id: 'windy', name: '微风', short: '远征金币 +25%', desc: '风从后山吹来，远征带回的金币 +25%。' },
};

// ------------------------------ 每日任务 / 签到 -----------------------------
export let DAILY_TASKS = [
  { id: 'harvest', name: '收获 4 次作物', target: 4, coins: 25, xp: 10 },
  { id: 'water', name: '给 3 块地浇水', target: 3, coins: 15, xp: 5 },
  { id: 'order', name: '交付 1 个订单', target: 1, coins: 30, xp: 15 },
  { id: 'fish', name: '钓 1 次鱼', target: 1, coins: 20, xp: 10 },
  { id: 'expedition', name: '后山远征 1 次', target: 1, coins: 25, xp: 15 },
];

export let SIGN_IN_REWARDS = [
  { coins: 20 }, { coins: 30 }, { coins: 40, feed: 1 }, { coins: 50 },
  { coins: 60 }, { coins: 80, feed: 2 }, { coins: 120 },
];

// ------------------------------ 远征 ---------------------------------------
export const COMPANIONS = {
  radish_pet: {
    id: 'radish_pet', name: '小萝卜精', atk: 3, hpBonus: 10, sprite: 'pet_radish',
    desc: '从菜地里蹦出来的小帮手，攻击 +3，生命 +10。',
  },
  dog: {
    id: 'dog', name: '阿黄', atk: 2, hpBonus: 18, sprite: 'pet_dog',
    desc: '守院的大黄狗，攻击 +2，生命 +18。',
  },
};

export const ENEMIES = {
  slime: {
    id: 'slime', name: '史莱姆', hp: 14, atk: 3, def: 0, xp: 5,
    desc: '黏糊糊的，没什么恶意',
    drops: [
      { type: 'coins', min: 4, max: 8, chance: 1 },
      { type: 'seed', id: 'radish', qty: 1, chance: 0.55 },
    ],
  },
  mouse: {
    id: 'mouse', name: '田鼠', hp: 18, atk: 3, def: 0, xp: 8,
    desc: '偷吃种子的惯犯',
    drops: [
      { type: 'coins', min: 5, max: 10, chance: 1 },
      { type: 'seed', id: 'lettuce', qty: 1, chance: 0.45 },
      { type: 'seed', id: 'wheat', qty: 1, chance: 0.25 },
    ],
  },
  boar: {
    id: 'boar', name: '野猪', hp: 28, atk: 5, def: 1, xp: 14,
    desc: '冲过来的时候记得躲开',
    drops: [
      { type: 'coins', min: 10, max: 18, chance: 1 },
      { type: 'seed', id: 'wheat', qty: 1, chance: 0.40 },
      { type: 'item', id: 'wood', qty: 1, chance: 0.70 },
    ],
  },
  sprite: {
    id: 'sprite', name: '迷雾精灵', hp: 24, atk: 6, def: 0, xp: 20,
    desc: '有点害羞，身上带着稀有种子',
    drops: [
      { type: 'coins', min: 15, max: 25, chance: 1 },
      { type: 'seed', id: 'starberry', qty: 1, chance: 0.28 },
      { type: 'seed', id: 'cloudrice', qty: 1, chance: 0.18 },
      { type: 'item', id: 'dew', qty: 1, chance: 0.50 },
      { type: 'fry', id: 'silverfish', qty: 1, chance: 0.16 },
      { type: 'fry', id: 'puffer', qty: 1, chance: 0.08 },
    ],
  },
  boar_king: {
    id: 'boar_king', name: '野猪王', hp: 46, atk: 8, def: 2, xp: 38,
    desc: '后山的老大，偶尔会掉好东西',
    drops: [
      { type: 'coins', min: 40, max: 65, chance: 1 },
      { type: 'seed', id: 'strawberry', qty: 1, chance: 0.50 },
      { type: 'seed', id: 'pumpkin', qty: 1, chance: 0.25 },
      { type: 'item', id: 'ore', qty: 1, chance: 1.0 },
      { type: 'item', id: 'wood', qty: 2, chance: 0.8 },
      { type: 'fry', id: 'koi', qty: 1, chance: 0.10 },
      { type: 'fry', id: 'moonfish', qty: 1, chance: 0.05 },
      { type: 'companion', id: 'dog', chance: 0.12 },
    ],
  },
};

export const REGIONS = {
  backhill: {
    id: 'backhill', name: '后山', subtitle: '林间小路',
    desc: '三个小遭遇，自动回合战斗；输了只是提前回家，战利品不会丢。',
    encounters: 3,
    weights: { slime: 35, mouse: 30, boar: 20, sprite: 15 },
    eliteChance: 0.12, eliteId: 'boar_king',
    unlockLevel: 1,
    // 亲自上山（实操模式）：通关后金币与经验 +10%，输了同样保留已得战利品
    manualBonus: 0.10,
  },
};

// 后山实操（亲自上山）战斗参数：每只敌人的走位/出手节奏；数值放在这里方便调手感
export const HILL_COMBAT = {
  // v2.4 手感调整：前摇拉长到 0.55–0.68s 给足观察/翻滚窗口，冲撞距离收短，失误不再像「被吸过去」
  slime: { speed: 44, range: 42, windup: 0.62, recover: 0.85, radius: 22, scale: 1.8, lunge: 0 },
  mouse: { speed: 86, range: 36, windup: 0.55, recover: 0.68, radius: 18, scale: 1.8, lunge: 0 },
  boar: { speed: 62, range: 48, windup: 0.66, recover: 0.98, radius: 26, scale: 2.1, lunge: 78 },
  sprite: { speed: 70, range: 42, windup: 0.58, recover: 0.84, radius: 20, scale: 1.9, lunge: 0 },
  boar_king: { speed: 58, range: 56, windup: 0.68, recover: 0.95, radius: 36, scale: 2.6, lunge: 104 },
};

// ------------------------------ 押注 / 棋牌室 -------------------------------
// 鱼群转盘 20 格：0×2, 0.2×7, 0.5×5, 1×3, 2×2, 8×1 → 返还率 94.5%
export const WHEEL_SEGMENTS = [
  0.2, 0.5, 0.2, 1, 0.2, 0, 0.5, 0.2, 2, 0.5,
  0.2, 8, 0.2, 0.5, 1, 0, 0.2, 0.5, 2, 1,
];

export const WHEEL_META = {
  0: { label: '空网', short: '×0', color: '#5c6b7a', ink: '#f4ecd8', note: '什么都没捞到' },
  0.2: { label: '小鱼', short: '×0.2', color: '#a9cfdd', ink: '#25414a', note: '净亏一点' },
  0.5: { label: '中鱼', short: '×0.5', color: '#74bcc7', ink: '#12343c', note: '回了一半' },
  1: { label: '大鱼', short: '×1', color: '#8cc084', ink: '#1f4029', note: '回本' },
  2: { label: '稀有鱼', short: '×2', color: '#f4a259', ink: '#40260f', note: '翻倍！' },
  8: { label: '鱼王', short: '×8', color: '#e8675a', ink: '#fff7e8', note: '鱼王！' },
};

export const RACE_FISH = [
  { id: 'crucian', name: '小鲫鱼', prob: 0.38, mult: 2.4, tone: '#9fb7c9', tag: '稳健' },
  { id: 'carp', name: '鲤鱼', prob: 0.25, mult: 3.7, tone: '#f08a5d', tag: '人气' },
  { id: 'grasscarp', name: '草鱼', prob: 0.18, mult: 5.1, tone: '#6fae7a', tag: '黑马' },
  { id: 'silverfish', name: '银鱼', prob: 0.12, mult: 7.6, tone: '#d7e6ec', tag: '冷门' },
  { id: 'koi', name: '锦鲤', prob: 0.07, mult: 13.0, tone: '#ef7b6a', tag: '大冷门' },
];

export const BET_AMOUNTS = [10, 50, 100, 200];
export const SAFE_BET_RATIO = 0.5;

// ------------------------------ 信用社 / 承包 -------------------------------
export const LOAN_PRODUCTS = [
  {
    id: 'emergency', name: '应急贷', amount: 200, feeRate: 0.15,
    desc: '借 200，到期多还 30（并入最近一期还款）',
  },
  {
    id: 'huinong', name: '惠农周转贷', amount: 500, feeRate: 0.10,
    desc: '借 500，到期多还 50（并入最近一期还款）',
  },
  {
    id: 'chuangye', name: '创业贷', amount: 1000, feeRate: 0.12,
    desc: '借 1000，到期多还 120（并入最近一期还款）',
  },
];

export const CHALLENGE_DEBT = [
  { dueDay: 7, amount: 500, base: 500 },
  { dueDay: 14, amount: 1000, base: 1000 },
  { dueDay: 21, amount: 1500, base: 1500 },
];

export const EXTEND_FEE_RATE = 0.10; // 展期手续费 10%
export const EXTEND_DAYS = 2;        // 展期延长 2 天
export const SAFETY_NET_THRESHOLD = 20;
export const SAFETY_NET_COINS = 30;

// ------------------------------ 文案 ---------------------------------------
export let STORY = {
  challenge: [
    '爷爷走了，留给你溪桥村的一小块田、一口鱼塘，还有一封旧信。',
    '信里说：信用社的创业贷还剩 3000 金币，分三期还——第 7 天 500、第 14 天 1000、第 21 天 1500。',
    '还不上，农场就要被收回去。',
    '听说村口老周的棋牌室最近很热闹……',
  ],
  cozy: [
    '爷爷走了，留给你溪桥村的一小块田、一口鱼塘，还有一封旧信。',
    '信里说：地不多，慢慢种，别把自己累着。',
    '溪桥村的日子很长，鱼塘的水很清。',
  ],
};

export let TIPS = [
  '点击空地播种，点成熟作物收获；睡觉进入第二天。',
  '交订单比直接卖划算，记得每天看看订单板。',
  '鱼塘放鱼苗，睡觉长大；去钓鱼记得带饵料。',
  '后山远征输赢都不亏，还会掉稀有种子。',
  '手头紧？信用社可以周转，村口棋牌室……看手气。',
];


// ------------------------------ 村庄来客 / 黑市（v2.2） ------------------------
// 行商老赵：每天换一个落脚点（spots 轮换），卖 3 样每日特供；库存与已购记录在 state.merchant
export const NPC_DEFS = {
  merchant: {
    id: 'merchant', name: '行商老赵', role: '移动商人', modal: 'merchant',
    spots: ['plaza', 'house', 'workshop'],
    greeting: '货郎担子一放，看看今天带了什么好东西？',
  },
  mobileCasino: {
    id: 'mobileCasino', name: '流动棋牌车', role: '移动棋牌室', modal: 'wheel',
    spots: ['gate', 'plaza'], everyDays: 3, // 每 3 天来一次（第 3/6/9… 天）
    greeting: '老周的流动棋牌车开进村了，只摆一台鱼群转盘，一天转 5 次。',
  },
  blackMarket: {
    id: 'blackMarket', name: '灰帽商人', role: '黑市', modal: 'blackmarket',
    spots: ['outside'],
    greeting: '河对岸野集风大，灰帽哥只认金币，不问来路。',
  },
  collector: {
    id: 'collector', name: '讨债人', role: '收债', modal: 'collector',
    spots: ['farmgate'],
    greeting: '欠灰帽哥的钱，该有个说法了。',
  },
};

// 行商老赵的每日特供池（每天按日期种子抽出 3 个）
export let MERCHANT_STOCK = [
  { id: 'seed_strawberry', kind: 'seed', refId: 'strawberry', name: '草莓种子 ×2', qty: 2, price: 100, base: 120, limit: 2, desc: '当季好苗，比种子铺便宜一点。' },
  { id: 'seed_pumpkin', kind: 'seed', refId: 'pumpkin', name: '南瓜种子 ×1', qty: 1, price: 112, base: 130, limit: 2, desc: '老赵从邻镇捎来的大瓜种。' },
  { id: 'seed_wheat', kind: 'seed', refId: 'wheat', name: '小麦种子 ×2', qty: 2, price: 42, base: 50, limit: 2, desc: '磨面粉、做玉米饵都用得上。' },
  { id: 'bait_shrimp', kind: 'bait', refId: 'shrimp', name: '虾米饵 ×2', qty: 2, price: 66, base: 80, limit: 1, desc: '远水稀有鱼的最爱。' },
  { id: 'bait_corn', kind: 'bait', refId: 'corn', name: '玉米饵 ×3', qty: 3, price: 60, base: 75, limit: 1, desc: '草食鱼的最爱，抛远水也稳。' },
  { id: 'seed_cloudrice', kind: 'seed', refId: 'cloudrice', name: '云稻种子 ×1', qty: 1, price: 150, base: 180, limit: 1, desc: '后山才有的稀罕稻种，老赵偶尔能收到。' },
];

// 黑市：灰帽商人（村外野集，过木桥往南）——黑市借贷、黑市收购、黑市尖货
export const BLACK_MARKET = {
  loans: [
    { id: 'small', name: '小笔周转', amount: 300, feeRate: 0.20, days: 3, desc: '借 300，3 天后还 360。' },
    { id: 'mid', name: '大笔周转', amount: 800, feeRate: 0.25, days: 3, desc: '借 800，3 天后还 1000。' },
    { id: 'big', name: '豪赌一把', amount: 1500, feeRate: 0.30, days: 4, desc: '借 1500，4 天后还 1950。' },
  ],
  // 逾期代价：到期日次日起，每晚结算一次
  overdueDailyRate: 0.10,   // 每晚逾期费 = 本金 × 10%，并入应还
  collectRate: 0.15,        // 讨债人抢走现有金币的比例
  collectMin: 20,           // 至少抢走这么多（金币不足则全拿）
  repLossPerNight: 2,       // 每晚村誉 -2
  trampleChance: 0.35,      // 每晚踩坏一块成长中作物的概率
  sellBonus: 1.30,          // 黑市收购价 = 市价 × 1.3（仅限当日清单）
  offersPerDay: 2,          // 每天收购 2 种货
  sellCapPerItem: 5,        // 每种货每天最多收 5 份
  goods: [
    { id: 'mystery_seeds', name: '神秘种子袋', price: 45, icon: 'seed', desc: '灰帽哥从后山收来的，里面是啥看运气（草莓/南瓜/星莓/云稻）。' },
    { id: 'shady_bait', name: '秘制饵料包', price: 68, icon: 'fish_koi', desc: '虾米饵 ×2 + 玉米饵 ×2，夜钓用着顺手。' },
  ],
  mysteryPool: [
    { id: 'strawberry', w: 34 }, { id: 'pumpkin', w: 26 }, { id: 'starberry', w: 18 },
    { id: 'cloudrice', w: 14 }, { id: 'wheat', w: 8 },
  ],
};


// ------------------------------ 黑市军火 / 枪战（v2.3） -------------------------
// 黑市可以买枪和子弹；讨债人上门时若有枪有子弹，可以选择「拔枪硬刚」
export const GUNS = {
  shotgun: {
    id: 'shotgun', name: '老式猎枪', price: 800, dmg: 2, fireCd: 0.72, mag: 2, reload: 1.25,
    tone: '#8a5a3c', desc: '声音大、威力足，就是只有两发，打完要拉栓换弹。',
  },
  revolver: {
    id: 'revolver', name: '左轮手枪', price: 1500, dmg: 2, fireCd: 0.42, mag: 6, reload: 1.15,
    tone: '#4a6a8a', desc: '六发弹巢、出手利落，均衡好用。',
  },
  rifle: {
    id: 'rifle', name: '半自动步枪', price: 3500, dmg: 3, fireCd: 0.30, mag: 10, reload: 1.4,
    tone: '#3a5a3a', desc: '十发弹匣、伤害最高，黑市压箱底的硬货。',
  },
};
export const GUN_ORDER = ['shotgun', 'revolver', 'rifle'];

export const GUNFIGHT = {
  playerHp: 5,            // 玩家 5 颗心
  bossHp: 6,              // 讨债人血量
  thugHp: 3,              // 打手血量
  bossDmg: 1,
  thugDmg: 1,
  aimTime: 1.25,          // 敌人抬手预警时间（红圈/感叹号，可被打断）
  popTimeMin: 1.2,        // 敌人露头后到抬手的随机等待
  popTimeMax: 1.8,
  hideTime: 0.85,         // 开火后缩回掩体的时间
  extraThugOverdue: 2,    // 逾期 >= 2 天时多来一个打手（共 3 人）
  winDiscount: 0.5,       // 打赢：欠款减半（封口费）
  winGraceDays: 2,        // 打赢：宽限 2 天（到期日重新计算，讨债人先撤）
  loseCoinLoss: 0.10,     // 打输：被揍一顿并抢走 10% 金币
  ammoPack: 10,           // 黑市子弹：10 发 / 包
  ammoPrice: 50,
  duckTime: 0.75,         // 躲避无敌时间
  duckCd: 1.0,            // 躲避冷却
};

// ------------------------------ 河边地笼 / 电鱼（v2.6） -----------------------
// 河边现实感网鱼：地笼（笼网）傍晚下网、睡一觉次日前收网；饵料决定渔获档次
export const RIVER_NETS = {
  readyDays: 1,
  spots: [
    { id: 'west', name: '河湾西岸' },
    { id: 'east', name: '桥东河岸' },
    { id: 'south', name: '野集河滩' },
  ],
  baits: [
    { id: 'none', name: '空笼', short: '空笼', desc: '不放饵：只抓路过的小鱼。' },
    { id: 'worm', name: '蚯蚓饵', short: '蚯蚓', desc: '基础饵：鲫鱼、鲤鱼、草鱼都可能进笼。' },
    { id: 'corn', name: '玉米饵', short: '玉米', desc: '草食鱼更爱：草鱼、鲤鱼概率更高。' },
    { id: 'shrimp', name: '虾米饵', short: '虾米', desc: '肉食鱼更爱：鲈鱼、河豚、锦鲤、月光鱼。' },
  ],
  tables: {
    none: { min: 1, max: 1, weights: { crucian: 55, carp: 25, grasscarp: 15, silverfish: 5 } },
    worm: { min: 1, max: 2, weights: { crucian: 36, carp: 28, grasscarp: 22, silverfish: 9, bass: 5 } },
    corn: { min: 1, max: 2, weights: { crucian: 22, carp: 30, grasscarp: 36, silverfish: 5, bass: 7 } },
    shrimp: { min: 2, max: 3, weights: { crucian: 14, carp: 22, grasscarp: 22, silverfish: 10, bass: 18, puffer: 8, koi: 4, moonfish: 2 } },
  },
};

// 黑市电鱼（v2.7）：亲手操作的「下河电鱼」小游戏，触电负荷拉满或急流没躲过会被河水冲走
export const ELECTRO = {
  machinePrice: 480,
  batteryPrice: 40,
  maxBatteries: 9,
  // v2.7：电鱼改为亲手操作的「下河电鱼」小游戏（见 ui/electro.js）
  sessionTime: 22,      // 一次电鱼时长（秒），可提前「收手上岸」
  loadRate: 24,         // 按住通电：触电负荷每秒 +24（约 4.2 秒拉满）
  loadDecay: 22,        // 松手泄放：负荷每秒 -22
  maxLoad: 100,
  fieldRadius: 118,     // 电场基础半径（px）
  fieldLoadBonus: 0.38, // 负荷每 1 点增加电场半径 0.38px（贪电会套得更大也更危险）
  moveSpeed: 190,       // 左右走位速度（px/s）
  safeX: 92,            // 站在这条线以左的「安全石」上可躲急流
  surgeTimes: [7, 13, 19], // 急流到来的时刻（秒）
  surgeWarn: 2.4,       // 提前预警秒数
  fishMax: 7,           // 同屏最多鱼影
  spawnMin: 0.55,       // 鱼影刷新间隔（秒）
  spawnMax: 1.15,
  weights: { crucian: 16, carp: 20, grasscarp: 24, silverfish: 14, bass: 12, puffer: 6, koi: 6, moonfish: 2 },
  fishNeed: { crucian: 0.22, carp: 0.27, grasscarp: 0.32, silverfish: 0.25, bass: 0.36, puffer: 0.40, koi: 0.46, moonfish: 0.52 },
  coinLossRate: 0.30,   // 落水：损失现有金币 30%
  coinLossMin: 50,
  repLoss: 3,           // 村誉 -3
  desc: '黑市改装的电鱼机：下河后左右走位，按住通电形成电场电鱼；触电负荷拉满，或急流来时没躲回安全石，就会被河水冲走。',
};

// ------------------------------ 游戏公告 / 版本更新记录 ------------------------
export let CHANGELOG = [
  {
    version: '2.11.0', date: '2026-12-22', title: '强制更新 + 进度条 · Android 壳工程 · 启动画面',
    items: [
      '启动时检查线上 version.json：发现新版后全屏进度条下载更新包 → 校验 sha256 → 安装 → 自动重启，更新完成前不进入旧版本（强制更新）。',
      '纯网页端若检测到新版（旧缓存），自动带 ?v=版本 刷新一次，避免反复刷新。',
      '下载失败 / 校验失败时显示错误与「重试」按钮；离线或检查超时时直接进入游戏，不阻塞游玩。',
      '新增 Android 壳工程（android/，无 Gradle 一键打包）：本地 https 虚拟域托管网页资源，注入原生热更新桥（分块接收 → 校验 → 解压 → 切版本 → 重载）。',
      '启动画面（暖木像素风）覆盖字体/内容包/更新检查阶段；更新遮罩支持演示模式（?update=demo）。',
      '新增更新模块单元测试 scripts/test_updater.mjs（69 条断言）。',
    ],
  },
  {
    version: '2.10.0', date: '2026-12-21', title: '像素 UI 全面接入 · 新主界面 · 面板/弹窗统一皮肤',
    items: [
      '正式版接入 ui-kit 像素风皮肤：面板 / 按钮 / 标签 / 进度条 / 抽屉 / 对话框统一为木框 + 奶油纸 + 切角硬边像素风。',
      '主界面全新 HUD：左上等级圆章 + 日期节气天气 + 经验条，右上金币木牌 + 方形设置钮，第二行纸签，第三行提示签 + 4 个木牌快捷图标（订单可交付时带角标）。',
      '标题页改为木牌标题 + 像素大按钮；焦点气泡与摇杆/互动键重画为像素质感。',
      '农田总览 / 公告栏 / 仓库 / 农机店 / 设置 / 图鉴 / 银行 / 播种 / 鱼塘等面板细节对齐新皮肤；设置项增加像素图标，图鉴分组增加图标与收集进度标签。',
      '可用 ?ui=classic 回退旧皮肤对比；?debug=scene&scene=<面板> 可直接打开任意面板做验收。',
    ],
  },
  {
    version: '2.9.0', date: '2026-12-21', title: '真实 BGM · 音色试听台「溪桥乐坊」· 内容平台',
    items: [
      '背景音乐从「WebAudio 合成」升级为 4 首真实循环 BGM：标题 / 村庄 / 棋牌室 / 公路驾驶（本地 ACE-Step 1.5 生成，循环裁剪 + 响度归一 + 96kbps 立体声 mp3，共 1.7MB）。',
      'BGM 改为优先播放真实音频（WebAudio 解码循环），文件缺失 / 超时自动回退到程序化合成；同时修复了合成 BGM 的旋律调度 bug（此前多小节旋律会叠到同一拍）。',
      '设置新增「音乐音量」（轻 / 标准 / 响），并去掉每次保存都会重置音量的问题。',
      '新增「溪桥乐坊」音色试听台（music-lab/）：六件民族乐器音色（古筝/竹笛/琵琶/二胡/葫芦丝/木鱼）键盘弹奏、音阶选择、演示旋律，以及四首 BGM 在线试听；局域网可给室友打开。',
      '内容平台（v2.8）：公告 / 提示 / 任务 / 天气 / 货单等外置到可校验的内容包，带管理后台与三种发布方式。',
    ],
  },
  {
    version: '2.7.1', date: '2026-12-17', title: '长屏全屏 · 切后台停音乐',
    items: [
      '长屏手机全屏显示：画面按屏幕比例拉高占满，不再上下黑边，也不拉伸变形。',
      '切到后台音乐自动停，回到游戏自动接着播；设置里关了音乐的不会被打开。',
    ],
  },
  {
    version: '2.7.0', date: '2026-12-17', title: '电鱼改成亲手操作：下河电鱼小游戏',
    items: [
      '电鱼不再一键出结果：改为全屏「下河电鱼」实操小游戏，左右走位、按住通电、松手泄放负荷。',
      '鱼在电场里电够时间才会入篓；负荷条拉满 100，或急流来时没退回左边「安全石」，就会被河水冲走（损失 30% 金币 / 村誉 -3 / 剩余电瓶）。',
      '可随时点「收手上岸」提前结算；电到什么鱼、能带几条回来，全看走位与控电节奏。',
    ],
  },
  {
    version: '2.6.0', date: '2026-12-17', title: '钓鱼不限次 · 2.5D 钓鱼 · 河边地笼 · 电鱼与游戏公告',
    items: [
      '钓鱼取消每日次数限制：只要有饵料就能一直钓，不再“今天钓累了”。',
      '钓鱼新增多段假口：浮标会先轻轻点动/假晃，真口才猛沉+水花；场景升级为 2.5D 岸钓视角。',
      '河边新增 3 处地笼（渔网）：空笼/蚯蚓/玉米/虾米可选，睡一觉次日前收网。',
      '黑市新增违禁电鱼机与电瓶（v2.7 重做为亲手操作的「下河电鱼」小游戏）。',
      '公告栏新增「游戏公告」：可查看当前与历史版本更新；版本更新后首次进入会自动弹出。',
    ],
  },
  {
    version: '2.5.0', date: '2026-12-17', title: '鱼塘钓鱼入口修复 · 手机化提示 · 跟手摇杆',
    items: [
      '修复鱼塘交互点缺失：木栈道出现「点 鱼塘」，钓鱼流程恢复正常。',
      '去掉手机端「按 A」提示：气泡与右下互动键统一改为「点」。',
      '王者荣耀式跟随手指摇杆（移动区任意位置按下拖动）。',
      '设置新增：摇杆方式、按键大小（小/标准/大）、左右镜像布局；村庄与后山通用。',
    ],
  },
  {
    version: '2.4.0', date: '2026-12-17', title: '过桥出村 · 村外野集黑市 · 后山闪避重做',
    items: [
      '地图扩到 44×48：出村口过木桥可到河对岸「村外野集」，黑市与军火搬到村外。',
      '河水不再能踩水过河，只能走木桥；新增河鲜摊、乌篷船、野集木牌。',
      '后山实操闪避重做：朝摇杆方向翻滚、无方向自动远离敌人、残影 + 无敌帧 + 冷却环。',
      '挥锄/闪避按下即触发、支持按住连挥、辅助瞄准；敌人前摇更易读。',
    ],
  },
  {
    version: '2.3.0', date: '2026-12-17', title: '黑市军火与村口枪战',
    items: [
      '黑市军火：老式猎枪 / 左轮手枪 / 半自动步枪 + 子弹。',
      '讨债人上门可「拔枪硬刚」：黄昏掩体射击，点敌人开枪、抬手红圈时躲避。',
      '赢：欠款减半 + 宽限 2 天；输：被抢 10% 金币；撤退只耗子弹。',
    ],
  },
  {
    version: '2.2.0', date: '2026-12-17', title: '村庄来客 · 黑市与讨债人 · 后山双模式',
    items: [
      '行商老赵每日轮换特供；流动棋牌车每 3 天来一次摆「鱼群转盘」。',
      '黑市借贷、黑市收购、黑市尖货；逾期讨债人上门抢金币、踩田、扣村誉。',
      '后山双模式：亲自上山实操（挥锄/闪避）与快速远征自动结算。',
    ],
  },
  {
    version: '2.1.0', date: '2026-12-17', title: '长期经营 · 公路送货 · 棋牌室重做 · BGM',
    items: [
      '农田 6→20 块、农机具、三辆车、庄园评级与 Lv.15 长期经营。',
      '送货站接单装车 + 伪 3D 公路驾驶小游戏（障碍、完好度、小费）。',
      '标准 21 点 / 骰宝 / 押庄闲重做；4 首程序化 BGM；农事手册。',
    ],
  },
  {
    version: '2.0.0', date: '2026-12-17', title: '2.5D 可操控村庄重制',
    items: [
      '3/4 斜俯视可操控溪桥村：摇杆 / 点地寻路 / 互动键。',
      '四段式钓鱼、稻鱼共生、轮作、节气、加工坊、订单、银行、村誉。',
      '像素字体与纸片木框 UI 全面翻新。',
    ],
  },
];

// ------------------------------ 可远程维护的内容包（v2.8 内容平台） ----------------
// 默认置顶公告（公告栏顶部显示；由后台/内容包开启）
export const NOTICE = {
  enabled: false,
  kind: 'info', // info | event | warning
  title: '',
  body: '',
  date: '',
};

function cloneJson(v) {
  return v === undefined ? undefined : JSON.parse(JSON.stringify(v));
}

/** 生成当前代码内置的默认内容包（导出 config/content.json 与校验用） */
export function buildDefaultContent() {
  return {
    schemaVersion: 1,
    contentVersion: `${GAME.version}-builtin`,
    updatedAt: '2026-12-21T00:00:00.000Z',
    changelog: cloneJson(CHANGELOG),
    notice: cloneJson(NOTICE),
    tips: cloneJson(TIPS),
    story: cloneJson(STORY),
    dailyTasks: cloneJson(DAILY_TASKS),
    signInRewards: cloneJson(SIGN_IN_REWARDS),
    weathers: cloneJson(WEATHERS),
    solarTerms: cloneJson(SOLAR_TERMS),
    villageRep: {
      orderGain: VILLAGE_REP.orderGain,
      deliveryGain: VILLAGE_REP.deliveryGain,
      orderBonusThreshold: VILLAGE_REP.orderBonusThreshold,
      orderBonusRate: VILLAGE_REP.orderBonusRate,
      titles: cloneJson(VILLAGE_REP.titles),
    },
    merchantStock: cloneJson(MERCHANT_STOCK),
    game: {
      title: GAME.title,
      subtitle: GAME.subtitle,
      startCoins: GAME.startCoins,
      dailyExpeditions: GAME.dailyExpeditions,
      dailyWheelSpins: GAME.dailyWheelSpins,
      fishPerPondHarvest: GAME.fishPerPondHarvest,
    },
  };
}

/**
 * 把内容包应用到 data.js 的运行时绑定（ES module live binding，所有 importer 立即生效）。
 * 只接受已知字段；未知字段忽略。版本号/存档 key 等代码级常量不允许被内容包覆盖。
 */
export function applyContent(content) {
  if (!content || typeof content !== 'object') return false;
  if (Array.isArray(content.changelog) && content.changelog.length) CHANGELOG = cloneJson(content.changelog);
  if (content.notice && typeof content.notice === 'object') {
    NOTICE.enabled = content.notice.enabled === true;
    NOTICE.kind = ['info', 'event', 'warning'].includes(content.notice.kind) ? content.notice.kind : 'info';
    NOTICE.title = String(content.notice.title || '');
    NOTICE.body = String(content.notice.body || '');
    NOTICE.date = String(content.notice.date || '');
  }
  if (Array.isArray(content.tips)) TIPS = cloneJson(content.tips);
  if (content.story && typeof content.story === 'object') {
    if (Array.isArray(content.story.challenge)) STORY.challenge = cloneJson(content.story.challenge);
    if (Array.isArray(content.story.cozy)) STORY.cozy = cloneJson(content.story.cozy);
  }
  if (Array.isArray(content.dailyTasks) && content.dailyTasks.length) DAILY_TASKS = cloneJson(content.dailyTasks);
  if (Array.isArray(content.signInRewards) && content.signInRewards.length) SIGN_IN_REWARDS = cloneJson(content.signInRewards);
  if (content.weathers && typeof content.weathers === 'object') WEATHERS = cloneJson(content.weathers);
  if (Array.isArray(content.solarTerms) && content.solarTerms.length) SOLAR_TERMS = cloneJson(content.solarTerms);
  if (content.villageRep && typeof content.villageRep === 'object') {
    const vr = content.villageRep;
    if (Number.isFinite(vr.orderGain)) VILLAGE_REP.orderGain = vr.orderGain;
    if (Number.isFinite(vr.deliveryGain)) VILLAGE_REP.deliveryGain = vr.deliveryGain;
    if (Number.isFinite(vr.orderBonusThreshold)) VILLAGE_REP.orderBonusThreshold = vr.orderBonusThreshold;
    if (Number.isFinite(vr.orderBonusRate)) VILLAGE_REP.orderBonusRate = vr.orderBonusRate;
    if (Array.isArray(vr.titles) && vr.titles.length) VILLAGE_REP.titles = cloneJson(vr.titles);
  }
  if (Array.isArray(content.merchantStock)) MERCHANT_STOCK = cloneJson(content.merchantStock);
  if (content.game && typeof content.game === 'object') {
    const g = content.game;
    if (typeof g.title === 'string' && g.title.trim()) GAME.title = g.title.trim();
    if (typeof g.subtitle === 'string' && g.subtitle.trim()) GAME.subtitle = g.subtitle.trim();
    if (Number.isFinite(g.startCoins)) GAME.startCoins = g.startCoins;
    if (Number.isFinite(g.dailyExpeditions)) GAME.dailyExpeditions = g.dailyExpeditions;
    if (Number.isFinite(g.dailyWheelSpins)) GAME.dailyWheelSpins = g.dailyWheelSpins;
    if (Number.isFinite(g.fishPerPondHarvest)) GAME.fishPerPondHarvest = g.fishPerPondHarvest;
  }
  return true;
}
