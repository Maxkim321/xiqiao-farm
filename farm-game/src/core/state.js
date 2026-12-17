// 存档结构、初始化与读档
import {
  GAME, CROPS, FISH, ITEMS, LEVELS, CHALLENGE_DEBT, DAILY_TASKS,
  WEATHERS, LOAN_PRODUCTS, COMPANIONS,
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
      let qty = p.kind === 'fish' ? rng.int(1, 2) : rng.int(2, 4);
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

export function newGame(mode = 'challenge') {
  const isChallenge = mode === 'challenge';
  const plots = [];
  for (let i = 0; i < 6; i++) plots.push({ id: i, cropId: null, growth: 0, watered: false });
  // 初始给一点“马上能玩”的东西
  plots[0] = { id: 0, cropId: 'radish', growth: 1, watered: false }; // 已成熟
  plots[1] = { id: 1, cropId: 'lettuce', growth: 0, watered: true };
  plots[2] = { id: 2, cropId: 'radish', growth: 0, watered: false };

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
    seeds: { radish: 3, lettuce: 2 },
    fry: {},
    barn: {},
    pond: {
      slots: [{ fishId: 'crucian', growth: 1 }, null, null, null, null, null],
      feeds: 2,
    },
    orders: [],
    daily: {
      day: 1,
      tasks: DAILY_TASKS.map((t) => ({ id: t.id, progress: 0, claimed: false })),
      fishCasts: 0,
      expeditionsLeft: GAME.dailyExpeditions,
    },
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
    },
    flags: {
      introSeen: false,
      challengeWon: !isChallenge,
      victoryShown: !isChallenge,
      gameOver: false,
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
    },
    settings: {
      sfx: true,
      safeMode: true,
    },
    tipIndex: 0,
  };

  state.orders = generateOrdersFor(state);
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
  state.codex ||= { crops: {}, fish: {}, enemies: {}, materials: {} };
  state.codex.crops ||= {};
  state.codex.fish ||= {};
  state.codex.enemies ||= {};
  state.codex.materials ||= {};
  state.casino ||= {};
  state.casino.achievements ||= [];
  state.settings ||= { sfx: true, safeMode: true };
  state.settings.safeMode = state.settings.safeMode !== false;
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
