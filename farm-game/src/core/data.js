// ---------------------------------------------------------------------------
// 溪桥小农庄 · 内容与数值配置（数据驱动，调数值/加内容优先改这里）
// 所有数值均为内部体验版起点，可大胆调整。
// ---------------------------------------------------------------------------

export const GAME = {
  title: '溪桥小农庄',
  subtitle: '回村承包 · 内部体验版',
  version: '0.9.0',
  saveKey: 'xiqiao_farm_save_v1',
  startCoins: 100,
  maxPlots: 12,
  plotsPerExpansion: 3,
  dailyFishCasts: 3,
  dailyExpeditions: 2,
  fishPerPondHarvest: 2,
};

// ------------------------------ 作物 ---------------------------------------
export const CROPS = {
  radish: {
    id: 'radish', name: '萝卜', seedCost: 5, sell: 7, days: 1, yield: 2, xp: 3,
    unlockLevel: 1, tone: '#f08a7a', leaf: '#6aa36f',
    desc: '长得最快的入门作物',
  },
  lettuce: {
    id: 'lettuce', name: '生菜', seedCost: 12, sell: 9, days: 2, yield: 3, xp: 6,
    unlockLevel: 1, tone: '#9fd06f', leaf: '#5f9c5c',
    desc: '浇过水隔天就能收',
  },
  wheat: {
    id: 'wheat', name: '小麦', seedCost: 25, sell: 12, days: 3, yield: 4, xp: 12,
    unlockLevel: 2, tone: '#f2cc6b', leaf: '#c7a94e',
    desc: '金灿灿的，做便当很顶饱',
  },
  strawberry: {
    id: 'strawberry', name: '草莓', seedCost: 60, sell: 18, days: 4, yield: 5, xp: 28,
    unlockLevel: 3, tone: '#ef6f6c', leaf: '#5f9c5c',
    desc: '利润高，就是要多等两天',
  },
  pumpkin: {
    id: 'pumpkin', name: '南瓜', seedCost: 130, sell: 45, days: 5, yield: 4, xp: 55,
    unlockLevel: 4, tone: '#f09a3e', leaf: '#5f8f55',
    desc: '大块头，订单最爱',
  },
  starberry: {
    id: 'starberry', name: '星莓', seedCost: 0, sell: 120, days: 4, yield: 3, xp: 50,
    unlockLevel: 1, rare: true, tone: '#b98cf0', leaf: '#6c8f6f',
    desc: '后山迷雾精灵掉落的稀有种子',
  },
  cloudrice: {
    id: 'cloudrice', name: '云稻', seedCost: 0, sell: 90, days: 3, yield: 4, xp: 40,
    unlockLevel: 1, rare: true, tone: '#e8e2cf', leaf: '#9db884',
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

export const KIND_LABEL = { crop: '作物', fish: '鱼', material: '材料' };

// ------------------------------ 等级 ---------------------------------------
export const LEVELS = [
  { level: 1, xp: 0, unlock: '萝卜、生菜、鱼塘' },
  { level: 2, xp: 50, unlock: '小麦 · 可扩建土地（300 金币）' },
  { level: 3, xp: 150, unlock: '草莓' },
  { level: 4, xp: 400, unlock: '南瓜 · 鱼塘 +1 槽' },
  { level: 5, xp: 900, unlock: '鱼塘 +1 槽' },
  { level: 6, xp: 1600, unlock: '可扩建土地（800 金币）' },
  { level: 7, xp: 2600, unlock: '鱼塘 +1 槽（第 5 槽）' },
  { level: 8, xp: 4000, unlock: '每日远征次数 +1' },
  { level: 9, xp: 6000, unlock: '鱼塘 +1 槽（第 6 槽）' },
  { level: 10, xp: 8500, unlock: '溪桥村荣誉村民（满级）' },
];

export const EXPANSIONS = [
  { cost: 300, level: 2, add: 3, label: '东边那垄地' },
  { cost: 800, level: 6, add: 3, label: '河边的水浇地' },
];

// ------------------------------ 天气 ---------------------------------------
export const WEATHERS = {
  sunny: { id: 'sunny', name: '晴天', short: '订单 +10%', desc: '今天阳光很好，订单金币 +10%。' },
  rainy: { id: 'rainy', name: '雨天', short: '生长加速 · 稀有鱼↑', desc: '今晚作物和鱼塘额外生长 1 天；钓鱼时稀有鱼概率提升。' },
  windy: { id: 'windy', name: '微风', short: '远征金币 +25%', desc: '风从后山吹来，远征带回的金币 +25%。' },
};

// ------------------------------ 每日任务 / 签到 -----------------------------
export const DAILY_TASKS = [
  { id: 'harvest', name: '收获 4 次作物', target: 4, coins: 25, xp: 10 },
  { id: 'water', name: '给 3 块地浇水', target: 3, coins: 15, xp: 5 },
  { id: 'order', name: '交付 1 个订单', target: 1, coins: 30, xp: 15 },
  { id: 'fish', name: '钓 1 次鱼', target: 1, coins: 20, xp: 10 },
  { id: 'expedition', name: '后山远征 1 次', target: 1, coins: 25, xp: 15 },
];

export const SIGN_IN_REWARDS = [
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
  },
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
export const STORY = {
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

export const TIPS = [
  '点击空地播种，点成熟作物收获；睡觉进入第二天。',
  '交订单比直接卖划算，记得每天看看订单板。',
  '鱼塘放鱼苗，睡觉长大；去钓鱼记得带饵料。',
  '后山远征输赢都不亏，还会掉稀有种子。',
  '手头紧？信用社可以周转，村口棋牌室……看手气。',
];
