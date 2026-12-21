// 存档结构、初始化与读档
import {
  GAME, CROPS, FISH, ITEMS, LEVELS, CHALLENGE_DEBT, DAILY_TASKS,
  WEATHERS, LOAN_PRODUCTS, COMPANIONS, PRODUCTS, BAITS, solarTermForDay,
  VILLAGE_REP, TOOLS, VEHICLES, VEHICLE_ORDER, ESTATE_TIERS, DESTINATIONS,
} from './data.js';
import { createRng, hashString, mulberry32 } from './rng.js';

export const STATE_VERSION = 1;

export function levelInfoForXp(xp) {
  let current = LEVELS[0];
  let next = null;
  for (let i = 0; i < LEVELS.length; i++) {
    if (xp >= LEVELS[i].xp) {
      current = LEVELS[i];
      next = LEVELS[i + 1] || null;
    }
  }
  const base = current.xp;
  const nextXp = next ? next.xp : base;
  const progress = next ? Math.min(1, Math.max(0, (xp - base) / (nextXp - base))) : 1;
  return {
    level: current.level,
    current,
    next,
    progress,
    xpInto: xp - base,
    xpNeed: next ? nextXp - base : 0,
  };
}

export function pondSlots(level) {
  return 2 + (level >= 4 ? 1 : 0) + (level >= 5 ? 1 : 0) + (level >= 7 ? 1 : 0) + (level >= 9 ? 1 : 0);
}

// 水田：第二排的 3 块地（id 3,4,5）靠近鱼塘，适合种水稻
export const PADDY_PLOT_IDS = [3, 4, 5];
export function isPaddyPlot(plotId) {
  return plotId === 3 || plotId === 4 || plotId === 5;
}

export function getSolarTerm(state) {
  return solarTermForDay(state.day || 1);
}

export function villageTitle(rep) {
  let t = VILLAGE_REP.titles[0].name;
  for (const x of VILLAGE_REP.titles) if (rep >= x.min) t = x.name;
  return t;
}

export function fishCount(state) {
  let n = 0;
  for (const [id, qty] of Object.entries(state.barn || {})) {
    const item = ITEMS[id];
    if (item && item.kind === 'fish') n += qty;
  }
  return n;
}

export function weatherForDay(day) {
  if (day === 1) return 'sunny';
  const r = mulberry32(hashString('weather:' + day))();
  if (r < 0.5) return 'sunny';
  if (r < 0.8) return 'rainy';
  return 'windy';
}

export function cropStage(plot, crop) {
  if (!crop || !plot.cropId) return 0;
  const ratio = Math.min(1, plot.growth / crop.days);
  if (ratio >= 1) return 2;
  if (ratio >= 0.5) return 1;
  return 0;
}

export function cropIsReady(plot, crop) {
  return !!(plot.cropId && crop && plot.growth >= crop.days);
}

/** 确定性生成当天订单（同一天重进不会变） */
export function generateOrdersFor(state) {
  const rng = createRng(hashString('orders:' + state.day + ':' + state.mode + ':' + state.level));
  const pool = [];
  for (const c of Object.values(CROPS)) {
    if (!c.rare && c.unlockLevel <= state.level) pool.push({ kind: 'crop', id: c.id });
  }
  if (state.day >= 2) {
    for (const f of Object.values(FISH)) {
      if (f.rarity === 'common') pool.push({ kind: 'fish', id: f.id });
    }
  }
  if (state.level >= 2) pool.push({ kind: 'material', id: 'wood' });
  if (state.day >= 3) {
    for (const p of Object.values(PRODUCTS)) {
      if (p.id !== 'ricefish') pool.push({ kind: 'product', id: p.id });
    }
  }

  // 打乱物品池，让 3 个订单尽量不重样
  const shuffled = [...pool];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  let cursor = 0;
  const nextFromPool = () => {
    const item = shuffled[cursor % shuffled.length];
    cursor += 1;
    return item;
  };

  const orders = [];
  for (let i = 0; i < 3; i++) {
    const items = [];
    const used = new Set();
    let base = 0;
    const addItem = (p) => {
      if (!p || used.has(p.id)) return;
      used.add(p.id);
      const item = ITEMS[p.id];
      let qty = p.kind === 'fish' || p.kind === 'product' ? rng.int(1, 2) : rng.int(2, 4);
      if (item.sell >= 50) qty = Math.min(qty, 2);
      if (item.sell >= 100) qty = 1;
      items.push({ kind: p.kind, id: p.id, qty });
      base += item.sell * qty;
    };
    const wantTwo = i === 2 ? state.level >= 2 : rng.next() < 0.6;
    addItem(nextFromPool());
    if (wantTwo) {
      const firstId = items[0]?.id;
      let second = nextFromPool();
      if (second?.id === firstId) second = nextFromPool();
      addItem(second);
    }
    if (!items.length) {
      items.push({ kind: 'crop', id: 'radish', qty: 2 });
      base = ITEMS.radish.sell * 2;
    }
    const sunnyBonus = state.weather === 'sunny' ? 1.1 : 1;
    orders.push({
      id: `d${state.day}_${i}`,
      items,
      coins: Math.round((base * 1.4 + 5) * sunnyBonus),
      xp: Math.max(8, Math.round(base * 0.25) + 10),
      done: false,
    });
  }
  return orders;
}

/** 每日镇上送货单（确定性生成；接单后开着车沿公路送到对应镇子） */
export function generateDeliveriesFor(state) {
  const rng = createRng(hashString('delivery:' + state.day + ':' + state.mode));
  const pool = [];
  for (const c of Object.values(CROPS)) {
    if (!c.rare && c.unlockLevel <= state.level) pool.push({ kind: 'crop', id: c.id });
  }
  if (state.day >= 3) {
    for (const p of Object.values(PRODUCTS)) {
      if (p.id !== 'ricefish') pool.push({ kind: 'product', id: p.id });
    }
  }
  const shuffled = [...pool];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  const list = [];
  for (let i = 0; i < 2; i++) {
    const p = shuffled[i % shuffled.length];
    if (!p) continue;
    const item = ITEMS[p.id];
    let qty = p.kind === 'product' ? rng.int(1, 2) : rng.int(2, 4);
    if (item.sell >= 45 && p.kind === 'crop') qty = Math.min(qty, 3);
    const destIdx = i === 0 ? rng.int(0, 1) : rng.int(1, 2);
    const dest = DESTINATIONS[destIdx];
    const base = item.sell * qty;
    list.push({
      id: `del${state.day}_${i}`,
      kind: p.kind,
      itemId: p.id,
      qty,
      coins: Math.round((base * 1.7 + 18) * dest.mult),
      xp: Math.round((14 + base * 0.1) * (1 + 0.15 * dest.id)),
      rep: 3,
      dest: dest.id,
      destName: dest.name,
      dist: dest.dist,
      done: false,
    });
  }
  return list;
}

export function newGame(mode = 'challenge') {
  const isChallenge = mode === 'challenge';
  const plots = [];
  for (let i = 0; i < 6; i++) plots.push({ id: i, cropId: null, growth: 0, watered: false, lastFamily: null, lastCropId: null, rotationBonus: false });
  // 初始给一点“马上能玩”的东西
  plots[0] = { id: 0, cropId: 'radish', growth: 1, watered: false, lastFamily: null, lastCropId: null, rotationBonus: false }; // 已成熟
  plots[1] = { id: 1, cropId: 'lettuce', growth: 0, watered: true, lastFamily: 'root', lastCropId: 'radish', rotationBonus: true };
  plots[2] = { id: 2, cropId: 'radish', growth: 0, watered: false, lastFamily: null, lastCropId: null, rotationBonus: false };

  const state = {
    schema: STATE_VERSION,
    mode: isChallenge ? 'challenge' : 'cozy',
    day: 1,
    weather: 'sunny',
    coins: GAME.startCoins,
    xp: 0,
    level: 1,
    plots,
    expansions: 0,
    seeds: { radish: 3, lettuce: 2, rice: 2 },
    fry: {},
    barn: {},
    pond: {
      slots: [{ fishId: 'crucian', growth: 1 }, null, null, null, null, null],
      baits: { worm: 4, corn: 1, shrimp: 0 },
      feeds: 0,
    },
    player: { x: 400, y: 368, dir: 'down', mode: 'walk' },
    village: { rep: 0 },
    delivery: { day: 1, list: [], carry: [], runs: 0 },
    tools: { sprinkler: false, harvester: false, seeder: false, greenhouse: false },
    vehicles: { owned: ['trike'], active: 'trike' },
    estate: { pts: 0, tier: 0 },
    workshop: { crafted: 0 },
    orders: [],
    daily: {
      day: 1,
      tasks: DAILY_TASKS.map((t) => ({ id: t.id, progress: 0, claimed: false })),
      fishCasts: 0,
      expeditionsLeft: GAME.dailyExpeditions,
      wheelSpins: 0,
    },
    // v2.2 村庄来客 / 黑市（按天重置的已购/已售记录 + 黑市借贷状态）
    merchant: { day: 1, bought: {} },
    blackmarket: { day: 1, sold: {} },
    blackloan: { active: false, loanId: null, principal: 0, due: 0, borrowedDay: 0, dueDay: 0, overdueDays: 0 },
    guns: { owned: [], active: null, ammo: 0 },
    riverNets: {},
    electro: { owned: false, batteries: 0 },
    signIn: { dayIndex: 0, lastClaimDay: 0 },
    companions: { owned: { radish_pet: true }, active: 'radish_pet' },
    codex: {
      crops: {},
      fish: {},
      enemies: {},
      materials: {},
    },
    loans: {
      installments: isChallenge
        ? CHALLENGE_DEBT.map((d, i) => ({
            id: 'inst' + i,
            dueDay: d.dueDay,
            amount: d.amount,
            base: d.base,
            paid: false,
            extended: false,
          }))
        : [],
      history: [],
      totalBorrowed: isChallenge ? CHALLENGE_DEBT.reduce((a, d) => a + d.amount, 0) : 0,
      totalPaid: 0,
    },
    casino: {
      plays: 0,
      wins: 0,
      biggestWin: 0,
      net: 0,
      wheelSpins: 0,
      raceBets: 0,
      achievements: [],
      todayNet: 0,
      todayDay: 1,
      bj: { active: false, phase: 'idle' },
      sicbo: { active: false, phase: 'idle', bets: { small: 0, big: 0, odd: 0, even: 0, triple: 0 }, total: 0 },
      baccarat: { active: false, phase: 'idle' },
    },
    flags: {
      introSeen: false,
      guideSeen: false,
      challengeWon: !isChallenge,
      victoryShown: !isChallenge,
      gameOver: false,
      seenVersion: GAME.version,
    },
    stats: {
      harvests: 0,
      ordersDone: 0,
      fishCaught: 0,
      fishHarvested: 0,
      expeditions: 0,
      daysPlayed: 1,
      coinsEarned: 0,
      waterings: 0,
      planted: 0,
      biggestRaceWin: 0,
      deliveries: 0,
      crafted: 0,
      fishCasts: 0,
      fishPerfect: 0,
      drives: 0,
      driveHits: 0,
      gunfights: 0,
      gunfightWins: 0,
    },
    settings: {
      sfx: true,
      safeMode: true,
      bgm: true,
      bgmVolume: 0.45,      // 0.25 轻 / 0.45 标准 / 0.65 响
      joyMode: 'dynamic',   // dynamic = 跟随手指（王者荣耀式）；fixed = 固定角落
      controlScale: 1,      // 0.86 小 / 1 标准 / 1.16 大
      mirrorControls: false, // true = 摇杆换到右侧、互动键换到左侧（左撇子）
    },
    tipIndex: 0,
  };

  state.orders = generateOrdersFor(state);
  state.delivery.list = generateDeliveriesFor(state);
  return state;
}

// ------------------------------ 存档 ---------------------------------------
export function saveGame(state) {
  try {
    state.updatedAt = Date.now();
    localStorage.setItem(GAME.saveKey, JSON.stringify(state));
    return true;
  } catch (err) {
    console.warn('[save] failed', err);
    return false;
  }
}

export function loadGame() {
  try {
    const raw = localStorage.getItem(GAME.saveKey);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object') return null;
    const migrated = migrateState(data);
    if (!migrated) return null;
    return migrated;
  } catch (err) {
    console.warn('[load] failed', err);
    return null;
  }
}

export function clearSave() {
  try {
    localStorage.removeItem(GAME.saveKey);
  } catch {
    /* ignore */
  }
}

/** 以后加字段在这里补齐默认值；保持只增不删 */
export function migrateState(state) {
  if (!state || typeof state !== 'object') return null;
  if (!state.schema) state.schema = 1;
  if (state.schema > STATE_VERSION) return null;
  state.seeds ||= {};
  state.fry ||= {};
  state.barn ||= {};
  for (const p of state.plots || []) {
    if (p.lastFamily === undefined) p.lastFamily = null;
    if (p.lastCropId === undefined) p.lastCropId = null;
    if (p.rotationBonus === undefined) p.rotationBonus = false;
  }
  if (state.flags && state.flags.guideSeen === undefined) state.flags.guideSeen = false;
  if (state.flags && state.flags.introSeen === undefined) state.flags.introSeen = false;
  if (!state.pond) state.pond = { slots: [], baits: { worm: 4, corn: 1, shrimp: 0 } };
  if (!state.pond.baits) state.pond.baits = { worm: 4, corn: 1, shrimp: 0 };
  for (const b of Object.keys(BAITS)) if (state.pond.baits[b] === undefined) state.pond.baits[b] = 0;
  state.player ||= { x: 400, y: 368, dir: 'down', mode: 'walk' };
  state.village ||= { rep: 0 };
  if (typeof state.village.rep !== 'number') state.village.rep = 0;
  state.delivery ||= { day: state.day, list: [], carry: [] };
  if (!Array.isArray(state.delivery.list)) state.delivery.list = [];
  // v2.0 的 carry 是单个包裹或 null；v2.1 起改为数组（可多单一起送）
  if (state.delivery.carry === undefined || state.delivery.carry === null) state.delivery.carry = [];
  else if (!Array.isArray(state.delivery.carry)) state.delivery.carry = [state.delivery.carry];
  if (state.delivery.runs === undefined) state.delivery.runs = 0;
  // 旧存档的送货单没有目的地：补上最近镇口
  for (const o of state.delivery.list) {
    if (o.dest === undefined) {
      o.dest = 0;
      o.destName = DESTINATIONS[0].name;
      o.dist = DESTINATIONS[0].dist;
    }
  }
  state.tools ||= {};
  for (const t of TOOLS) if (state.tools[t.id] === undefined) state.tools[t.id] = false;
  state.vehicles ||= { owned: ['trike'], active: 'trike' };
  if (!Array.isArray(state.vehicles.owned) || !state.vehicles.owned.length) state.vehicles.owned = ['trike'];
  if (!state.vehicles.owned.includes('trike')) state.vehicles.owned.unshift('trike');
  if (!VEHICLES[state.vehicles.active] || !state.vehicles.owned.includes(state.vehicles.active)) state.vehicles.active = 'trike';
  state.estate ||= { pts: 0, tier: 0 };
  if (typeof state.estate.pts !== 'number') state.estate.pts = 0;
  if (typeof state.estate.tier !== 'number') state.estate.tier = 0;
  // v2.2：村庄来客 / 黑市 / 黑市借贷
  state.daily ||= { day: state.day, tasks: [], fishCasts: 0, expeditionsLeft: GAME.dailyExpeditions, wheelSpins: 0 };
  if (state.daily.wheelSpins === undefined) state.daily.wheelSpins = 0;
  state.merchant ||= { day: state.day, bought: {} };
  state.merchant.bought ||= {};
  if (state.merchant.day === undefined) state.merchant.day = state.day;
  state.blackmarket ||= { day: state.day, sold: {} };
  state.blackmarket.sold ||= {};
  if (state.blackmarket.day === undefined) state.blackmarket.day = state.day;
  state.blackloan ||= { active: false, loanId: null, principal: 0, due: 0, borrowedDay: 0, dueDay: 0, overdueDays: 0 };
  state.riverNets = (state.riverNets && typeof state.riverNets === 'object' && !Array.isArray(state.riverNets)) ? state.riverNets : {};
  state.electro ||= { owned: false, batteries: 0 };
  state.electro.owned = !!state.electro.owned;
  state.electro.batteries = Math.max(0, state.electro.batteries | 0);
  if (state.blackloan.overdueDays === undefined) state.blackloan.overdueDays = 0;
  // v2.3：黑市军火（买的枪、当前用枪、子弹数）
  state.guns ||= { owned: [], active: null, ammo: 0 };
  if (!Array.isArray(state.guns.owned)) state.guns.owned = [];
  if (state.guns.active === undefined) state.guns.active = state.guns.owned[0] || null;
  if (state.guns.ammo === undefined) state.guns.ammo = 0;
  state.stats.gunfights = state.stats.gunfights || 0;
  state.stats.gunfightWins = state.stats.gunfightWins || 0;
  state.workshop ||= { crafted: 0 };
  state.codex ||= { crops: {}, fish: {}, enemies: {}, materials: {} };
  state.codex.crops ||= {};
  state.codex.fish ||= {};
  state.codex.enemies ||= {};
  state.codex.materials ||= {};
  state.casino ||= {};
  state.casino.achievements ||= [];
  state.casino.bj ||= { active: false, phase: 'idle' };
  state.casino.sicbo ||= { active: false, phase: 'idle', bets: {}, total: 0 };
  state.casino.sicbo.bets ||= {};
  for (const z of ['small', 'big', 'odd', 'even', 'triple']) if (state.casino.sicbo.bets[z] === undefined) state.casino.sicbo.bets[z] = 0;
  if (state.casino.sicbo.total === undefined) state.casino.sicbo.total = 0;
  state.casino.baccarat ||= { active: false, phase: 'idle' };
  if (state.casino.dice !== undefined) delete state.casino.dice; // v2.0 五骰扑克已下线，由骰宝替代
  state.settings ||= { sfx: true, safeMode: true, bgm: true };
  state.settings.safeMode = state.settings.safeMode !== false;
  state.settings.bgm = state.settings.bgm !== false;
  {
    const bv = Number(state.settings.bgmVolume);
    state.settings.bgmVolume = (bv === 0.25 || bv === 0.45 || bv === 0.65) ? bv : 0.45;
  }
  state.settings.joyMode = state.settings.joyMode === 'fixed' ? 'fixed' : 'dynamic';
  {
    const cs = Number(state.settings.controlScale);
    state.settings.controlScale = (cs === 0.86 || cs === 1 || cs === 1.16) ? cs : 1;
  }
  state.settings.mirrorControls = state.settings.mirrorControls === true;
  if (!state.pond) state.pond = { slots: [], feeds: 2 };
  if (!Array.isArray(state.pond.slots)) state.pond.slots = [];
  while (state.pond.slots.length < 6) state.pond.slots.push(null);
  state.companions ||= { owned: { radish_pet: true }, active: 'radish_pet' };
  state.companions.owned ||= { radish_pet: true };
  if (!state.companions.active) state.companions.active = 'radish_pet';
  state.loans ||= { installments: [], history: [], totalBorrowed: 0, totalPaid: 0 };
  state.stats ||= {};
  state.flags ||= {};
  if (state.settings.sfx === undefined) state.settings.sfx = true;
  // 确保 level 与 xp 同步
  state.level = levelInfoForXp(state.xp || 0).level;
  return state;
}

// ------------------------------ 派生辅助 ------------------------------------
export function getLevelInfo(state) {
  return levelInfoForXp(state.xp);
}

export function getWeather(state) {
  return WEATHERS[state.weather] || WEATHERS.sunny;
}

export function getNextUnpaidInstallment(state) {
  return (state.loans?.installments || []).find((i) => !i.paid) || null;
}

export function getDueToday(state) {
  const next = getNextUnpaidInstallment(state);
  if (!next) return null;
  return next.dueDay <= state.day ? next : null;
}

export function getTotalDebt(state) {
  return (state.loans?.installments || []).reduce((sum, i) => sum + (i.paid ? 0 : i.amount), 0);
}

export function getBarnCount(state, itemId) {
  return state.barn[itemId] || 0;
}

export function getSeedCount(state, cropId) {
  return state.seeds[cropId] || 0;
}

export function getPondUnlockedSlots(state) {
  return pondSlots(state.level);
}

export function getActiveCompanion(state) {
  const id = state.companions?.active;
  return COMPANIONS[id] ? { ...COMPANIONS[id], id } : null;
}

export function getLoanProduct(productId) {
  return LOAN_PRODUCTS.find((p) => p.id === productId) || null;
}

/** 当前使用的车辆配置（默认三轮车） */
export function getActiveVehicle(state) {
  const id = state.vehicles?.active || 'trike';
  return VEHICLES[id] || VEHICLES.trike;
}

/** 手上已接的送货单数组（兼容旧存档的单包裹） */
export function deliveryCarry(state) {
  const c = state.delivery?.carry;
  if (Array.isArray(c)) return c;
  return c ? [c] : [];
}

/** 庄园评级信息：当前等级、积分、下一级进度 */
export function estateInfo(state) {
  const pts = state.estate?.pts || 0;
  let idx = 0;
  for (let i = 0; i < ESTATE_TIERS.length; i++) if (pts >= ESTATE_TIERS[i].pts) idx = i;
  const tier = ESTATE_TIERS[idx];
  const next = ESTATE_TIERS[idx + 1] || null;
  const base = tier.pts;
  const need = next ? next.pts - base : 0;
  const progress = next ? Math.min(1, Math.max(0, (pts - base) / need)) : 1;
  return { tier, idx, next, pts, progress, into: pts - base };
}
