// ---------------------------------------------------------------------------
// 村庄来客 / 黑市 / 黑市借贷（v2.2）
// 纯逻辑模块：不依赖 actions.js（只用 ledger / data / rng），可被 actions.advanceDay 安全调用
//
// 数据驱动约定：
//   - NPC_DEFS / MERCHANT_STOCK / BLACK_MARKET 都在 data.js
//   - 具体站位坐标（spot → x,y）在 ui/world.js 的 NPC_SPOTS
// 想加新 NPC：在 data.js 的 NPC_DEFS 加定义 → 这里写排期与交互动作 → ui/npc_panels.js 加弹窗
// ---------------------------------------------------------------------------
import { GAME, CROPS, FISH, ITEMS, PRODUCTS, NPC_DEFS, MERCHANT_STOCK, BLACK_MARKET, GUNS, GUN_ORDER, GUNFIGHT } from './data.js';
import { createRng, hashString } from './rng.js';
import { ok, fail, addCoins } from './ledger.js';

function dayRng(prefix, state, extra = '') {
  return createRng(hashString(prefix + ':' + state.day + ':' + (state.mode || 'challenge') + ':' + extra));
}

function shuffle(rng, arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ------------------------------ 村庄来客排期 ---------------------------------
export function merchantSpotForDay(day) {
  const spots = NPC_DEFS.merchant.spots;
  const n = spots.length;
  return spots[(((Math.max(2, day) - 2) % n) + n) % n];
}

export function isMobileCasinoDay(day) {
  const every = NPC_DEFS.mobileCasino.everyDays || 3;
  return day >= every && day % every === 0;
}

export function mobileCasinoSpotForDay(day) {
  const spots = NPC_DEFS.mobileCasino.spots;
  const every = NPC_DEFS.mobileCasino.everyDays || 3;
  const idx = Math.max(0, Math.floor(day / every) - 1) % spots.length;
  return spots[idx];
}

/** 今天村子里有哪些可互动的来客（含常驻的灰帽商人、逾期的讨债人） */
export function getActiveNpcs(state) {
  const d = state.day || 1;
  const list = [];
  if (d >= 2) {
    list.push({
      id: 'merchant', kind: 'merchant', name: NPC_DEFS.merchant.name, role: NPC_DEFS.merchant.role,
      spot: merchantSpotForDay(d), modal: NPC_DEFS.merchant.modal,
    });
  }
  if (isMobileCasinoDay(d)) {
    list.push({
      id: 'mobileCasino', kind: 'mobileCasino', name: NPC_DEFS.mobileCasino.name, role: NPC_DEFS.mobileCasino.role,
      spot: mobileCasinoSpotForDay(d), modal: NPC_DEFS.mobileCasino.modal,
    });
  }
  list.push({
    id: 'blackMarket', kind: 'blackMarket', name: NPC_DEFS.blackMarket.name, role: NPC_DEFS.blackMarket.role,
    spot: NPC_DEFS.blackMarket.spots[0], modal: NPC_DEFS.blackMarket.modal,
  });
  const loan = getBlackLoanInfo(state);
  if (loan.active && loan.collectorOut) {
    list.push({
      id: 'collector', kind: 'collector', name: NPC_DEFS.collector.name, role: NPC_DEFS.collector.role,
      spot: NPC_DEFS.collector.spots[0], modal: NPC_DEFS.collector.modal,
      overdue: loan.overdue, urgent: loan.overdue,
    });
  }
  return list;
}

// ------------------------------ 行商老赵 -------------------------------------
export function ensureMerchantDay(state) {
  state.merchant ||= { day: state.day, bought: {} };
  if (!state.merchant.bought) state.merchant.bought = {};
  if (state.merchant.day !== state.day) {
    state.merchant.day = state.day;
    state.merchant.bought = {};
  }
  return state.merchant;
}

/** 今日 3 样特供（确定性：同一天重进不变） */
export function merchantOffers(state) {
  ensureMerchantDay(state);
  const rng = dayRng('merchant', state);
  const picked = shuffle(rng, MERCHANT_STOCK).slice(0, 3);
  return picked.map((o) => {
    const bought = state.merchant.bought[o.id] || 0;
    return { ...o, bought, remaining: Math.max(0, o.limit - bought) };
  });
}

export function buyMerchantOffer(state, offerId) {
  const offers = merchantOffers(state);
  const offer = offers.find((o) => o.id === offerId);
  if (!offer) return fail('老赵今天没带这件货');
  if (offer.remaining <= 0) return fail('今天这份已经卖完啦');
  if (state.coins < offer.price) return fail(`金币不够（需要 ${offer.price}）`);
  state.coins -= offer.price;
  if (offer.kind === 'seed') {
    state.seeds[offer.refId] = (state.seeds[offer.refId] || 0) + offer.qty;
  } else if (offer.kind === 'bait') {
    state.pond.baits = state.pond.baits || {};
    state.pond.baits[offer.refId] = (state.pond.baits[offer.refId] || 0) + offer.qty;
  }
  state.merchant.bought[offerId] = (state.merchant.bought[offerId] || 0) + 1;
  return ok({ offer, remaining: offer.remaining - 1 });
}

// ------------------------------ 流动棋牌车 · 鱼群转盘 -------------------------
export function wheelSpinsLeft(state) {
  const used = state.daily?.wheelSpins || 0;
  return Math.max(0, GAME.dailyWheelSpins - used);
}

// ------------------------------ 黑市 · 灰帽商人 --------------------------------
export function ensureBlackMarketDay(state) {
  state.blackmarket ||= { day: state.day, sold: {} };
  if (!state.blackmarket.sold) state.blackmarket.sold = {};
  if (state.blackmarket.day !== state.day) {
    state.blackmarket.day = state.day;
    state.blackmarket.sold = {};
  }
  return state.blackmarket;
}

/** 今日黑市收购清单：2 种货，收购价 = 市价 × 1.3，每种每天最多 5 份 */
export function blackMarketOffers(state) {
  ensureBlackMarketDay(state);
  const rng = dayRng('blackmarket', state);
  const pool = [];
  for (const c of Object.values(CROPS)) if (!c.rare) pool.push({ id: c.id });
  for (const f of Object.values(FISH)) pool.push({ id: f.id });
  for (const p of Object.values(PRODUCTS)) if (p.id !== 'ricefish') pool.push({ id: p.id });
  const picked = shuffle(rng, pool).slice(0, BLACK_MARKET.offersPerDay);
  return picked.map(({ id }) => {
    const item = ITEMS[id];
    const price = Math.round(item.sell * BLACK_MARKET.sellBonus);
    const sold = state.blackmarket.sold[id] || 0;
    return {
      id, name: item.name, kind: item.kind, base: item.sell, price,
      cap: BLACK_MARKET.sellCapPerItem, sold, remaining: Math.max(0, BLACK_MARKET.sellCapPerItem - sold),
    };
  });
}

export function blackSellItem(state, itemId, qty = 1) {
  const offers = blackMarketOffers(state);
  const offer = offers.find((o) => o.id === itemId);
  if (!offer) return fail('灰帽哥今天不收这个');
  const have = state.barn[itemId] || 0;
  if (have <= 0) return fail('仓库里没有这件货');
  const n = Math.max(1, Math.min(Math.max(1, qty | 0), have, offer.remaining));
  if (offer.remaining <= 0) return fail('今天这份已经收满了');
  state.barn[itemId] -= n;
  if (state.barn[itemId] <= 0) delete state.barn[itemId];
  const coins = offer.price * n;
  addCoins(state, coins);
  state.blackmarket.sold[itemId] = (state.blackmarket.sold[itemId] || 0) + n;
  return ok({ itemId, qty: n, coins, unit: offer.price, remaining: offer.remaining - n });
}

/** 黑市尖货：神秘种子袋（随机种子）/ 秘制饵料包 */
export function blackBuyGoods(state, goodsId) {
  const g = BLACK_MARKET.goods.find((x) => x.id === goodsId);
  if (!g) return fail('没有这件货');
  if (state.coins < g.price) return fail(`金币不够（需要 ${g.price}）`);
  state.coins -= g.price;
  if (goodsId === 'mystery_seeds') {
    const rng = createRng();
    const pick = rng.weighted(BLACK_MARKET.mysteryPool, (x) => x.w);
    state.seeds[pick.id] = (state.seeds[pick.id] || 0) + 1;
    const crop = CROPS[pick.id];
    return ok({ goods: g, seedId: pick.id, seedName: crop.name, text: `袋子里是「${crop.name}」种子 ×1！` });
  }
  if (goodsId === 'shady_bait') {
    state.pond.baits = state.pond.baits || {};
    state.pond.baits.shrimp = (state.pond.baits.shrimp || 0) + 2;
    state.pond.baits.corn = (state.pond.baits.corn || 0) + 2;
    return ok({ goods: g, text: '秘制饵料包：虾米饵 ×2 + 玉米饵 ×2' });
  }
  return fail('这件货还没备好');
}

// ------------------------------ 黑市借贷 & 讨债人 ------------------------------
export function getBlackLoanInfo(state) {
  const bl = state.blackloan;
  if (!bl || !bl.active) {
    return { active: false, canBorrow: true, overdue: false, dueToday: false, collectorOut: false, overdueDays: 0 };
  }
  const overdueDays = bl.overdueDays || 0;
  const daysLeft = bl.dueDay - state.day;
  const overdue = overdueDays > 0 || state.day > bl.dueDay;
  return {
    active: true, canBorrow: false,
    loanId: bl.loanId, principal: bl.principal, due: bl.due,
    borrowedDay: bl.borrowedDay, dueDay: bl.dueDay,
    overdueDays, daysLeft: Math.max(0, daysLeft),
    overdue, dueToday: !overdue && state.day === bl.dueDay,
    collectorOut: overdue || state.day >= bl.dueDay,
  };
}

export function blackBorrow(state, loanId) {
  const def = BLACK_MARKET.loans.find((l) => l.id === loanId);
  if (!def) return fail('没有这笔借款');
  if (state.blackloan?.active) return fail('上一笔黑市借款还没还清');
  state.blackloan = {
    active: true, loanId: def.id, principal: def.amount,
    due: Math.round(def.amount * (1 + def.feeRate)),
    borrowedDay: state.day, dueDay: state.day + def.days, overdueDays: 0,
  };
  addCoins(state, def.amount);
  return ok({ loan: def, info: getBlackLoanInfo(state) });
}

export function blackRepay(state, amount) {
  const bl = state.blackloan;
  if (!bl?.active) return fail('没有黑市欠款');
  const pay = Math.min(Math.max(0, amount), bl.due, state.coins);
  if (pay <= 0) return fail('金币不够，还不了一点');
  const wasOverdue = (bl.overdueDays || 0) > 0;
  const overdueDays = bl.overdueDays || 0;
  state.coins -= pay;
  bl.due -= pay;
  if (bl.due <= 0) {
    state.blackloan = { active: false, loanId: null, principal: 0, due: 0, borrowedDay: 0, dueDay: 0, overdueDays: 0 };
    return ok({ paid: pay, paidOff: true, cleared: true, wasOverdue, overdueDays });
  }
  return ok({ paid: pay, paidOff: false, cleared: false, remaining: bl.due, wasOverdue, overdueDays });
}

/**
 * 过夜结算：黑市借款到期日次日起，讨债人每晚来闹事
 *  - 逾期费：本金 × 10% 并入应还
 *  - 抢走现有金币的 15%（至少 20，金币不足则全拿）
 *  - 村誉 -2
 *  - 35% 概率踩坏一块成长中的作物
 * 由 actions.advanceDay 调用；返回事件摘要（没有事件则 null）
 */
export function processBlackLoanNight(state) {
  const bl = state.blackloan;
  if (!bl?.active) return null;
  if (state.day <= bl.dueDay) return null;
  bl.overdueDays = (bl.overdueDays || 0) + 1;
  const extra = Math.round(bl.principal * BLACK_MARKET.overdueDailyRate);
  bl.due += extra;

  const beforeCoins = state.coins;
  const confiscated = Math.min(beforeCoins, Math.max(BLACK_MARKET.collectMin, Math.floor(beforeCoins * BLACK_MARKET.collectRate)));
  if (confiscated > 0) state.coins = beforeCoins - confiscated;

  state.village = state.village || { rep: 0 };
  const repBefore = state.village.rep || 0;
  state.village.rep = Math.max(0, repBefore - BLACK_MARKET.repLossPerNight);
  const repLoss = Math.max(0, repBefore - state.village.rep);

  let trampled = null;
  const rng = createRng();
  const grow = state.plots.filter((p) => p.cropId && CROPS[p.cropId] && p.growth < CROPS[p.cropId].days);
  if (grow.length && rng.chance(BLACK_MARKET.trampleChance)) {
    const plot = rng.pick(grow);
    const crop = CROPS[plot.cropId];
    trampled = { plotId: plot.id, cropId: plot.cropId, cropName: crop.name };
    plot.cropId = null;
    plot.growth = 0;
    plot.watered = false;
    plot.rotationBonus = false;
  }
  return { day: state.day, overdueDays: bl.overdueDays, extra, confiscated, repLoss, trampled, due: bl.due };
}


// ------------------------------ 黑市军火（v2.3） ------------------------------
export function getOwnedGuns(state) {
  const owned = state.guns?.owned || [];
  return GUN_ORDER.filter((id) => owned.includes(id)).map((id) => ({ ...GUNS[id], active: state.guns.active === id }));
}

export function buyGun(state, gunId) {
  const gun = GUNS[gunId];
  if (!gun) return fail('没有这把枪');
  state.guns ||= { owned: [], active: null, ammo: 0 };
  if (!Array.isArray(state.guns.owned)) state.guns.owned = [];
  if (state.guns.owned.includes(gunId)) return fail('已经有这把枪了');
  if (state.coins < gun.price) return fail(`金币不够（需要 ${gun.price}）`);
  state.coins -= gun.price;
  state.guns.owned.push(gunId);
  state.guns.active = gunId;
  return ok({ gun });
}

export function selectGun(state, gunId) {
  state.guns ||= { owned: [], active: null, ammo: 0 };
  if (!GUNS[gunId] || !(state.guns.owned || []).includes(gunId)) return fail('还没有这把枪');
  state.guns.active = gunId;
  return ok({ gun: GUNS[gunId] });
}

/** 买子弹：默认 1 包（10 发 / 50 金） */
export function buyAmmo(state, packs = 1) {
  const n = Math.max(1, Math.min(20, packs | 0 || 1));
  const cost = GUNFIGHT.ammoPrice * n;
  if (state.coins < cost) return fail(`金币不够（需要 ${cost}）`);
  state.coins -= cost;
  state.guns ||= { owned: [], active: null, ammo: 0 };
  state.guns.ammo = (state.guns.ammo || 0) + GUNFIGHT.ammoPack * n;
  return ok({ ammo: state.guns.ammo, add: GUNFIGHT.ammoPack * n, cost });
}
