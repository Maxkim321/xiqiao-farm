// ---------------------------------------------------------------------------
// 游戏核心动作（纯逻辑，不依赖 DOM / Canvas / wx）
// 约定：返回 { ok: true, ... } 或 { ok: false, msg }
// ---------------------------------------------------------------------------
import {
  GAME, CROPS, FISH, ITEMS, MATERIALS, ENEMIES, REGIONS, COMPANIONS,
  EXPANSIONS, DAILY_TASKS, SIGN_IN_REWARDS, WEATHERS, LOAN_PRODUCTS,
  EXTEND_FEE_RATE, EXTEND_DAYS,
  SAFETY_NET_THRESHOLD, SAFETY_NET_COINS,
  WHEEL_SEGMENTS, WHEEL_META, RACE_FISH, BET_AMOUNTS, SAFE_BET_RATIO,
  LEVELS, PRODUCTS, RECIPES, BAITS, BAIT_CRAFT, FISHING_DEPTHS,
  FISH_DIFFICULTY, solarTermForDay, VILLAGE_REP, BLACKJACK,
  TOOLS, VEHICLES, ESTATE_TIERS, DESTINATIONS, SICBO_BETS, BACCARAT_BETS, DRIVE,
} from './data.js';
import {
  levelInfoForXp, pondSlots, weatherForDay, generateOrdersFor,
  getNextUnpaidInstallment, getTotalDebt, getActiveCompanion, isPaddyPlot,
  generateDeliveriesFor, getActiveVehicle, deliveryCarry,
} from './state.js';
import { createRng } from './rng.js';
import { drawPlayingCard, bjHand, playBaccaratRound, sicboWin } from './cards.js';

const ok = (data = {}) => ({ ok: true, ...data });
const fail = (msg) => ({ ok: false, msg });

/** 庄园积分：累积到阈值自动升星并发放一次金币奖励；返回升级后的 tier（没升则 null） */
function addEstate(state, pts) {
  state.estate = state.estate || { pts: 0, tier: 0 };
  if (state.estate.tier === undefined) state.estate.tier = 0;
  if (!pts) return null;
  state.estate.pts += pts;
  let tierUp = null;
  while (state.estate.tier + 1 < ESTATE_TIERS.length && state.estate.pts >= ESTATE_TIERS[state.estate.tier + 1].pts) {
    state.estate.tier += 1;
    const t = ESTATE_TIERS[state.estate.tier];
    if (t.reward) addCoins(state, t.reward);
    tierUp = t;
  }
  return tierUp;
}

export function hasTool(state, toolId) {
  return !!(state.tools && state.tools[toolId]);
}

// ------------------------------ 通用小工具 ---------------------------------
function addCoins(state, amount) {
  state.coins = Math.max(0, state.coins + amount);
  if (amount > 0) state.stats.coinsEarned += amount;
  return state.coins;
}

function addXp(state, amount) {
  if (!amount) return { leveledUp: false, level: state.level, unlocked: [] };
  const before = levelInfoForXp(state.xp);
  state.xp += amount;
  const after = levelInfoForXp(state.xp);
  state.level = after.level;
  const unlocked = [];
  if (after.level > before.level) {
    for (const lv of LEVELS) {
      if (lv.level > before.level && lv.level <= after.level) unlocked.push(lv);
    }
  }
  return { leveledUp: after.level > before.level, level: after.level, unlocked };
}

function bumpTask(state, id, by = 1) {
  const def = DAILY_TASKS.find((t) => t.id === id);
  const task = state.daily?.tasks?.find((t) => t.id === id);
  if (!def || !task) return;
  task.progress = Math.min(def.target, (task.progress || 0) + by);
}

function discover(state, kind, id, qty = 1) {
  const cat = (state.codex[kind] ||= {});
  if (!cat[id]?.discovered) {
    cat[id] = { discovered: true, count: qty };
    return true;
  }
  cat[id].count = (cat[id].count || 0) + qty;
  return false;
}

function cropUnitsCheapest(state, count = 2) {
  const units = [];
  for (const [id, qty] of Object.entries(state.barn)) {
    const item = ITEMS[id];
    if (!item || item.kind !== 'crop' || qty <= 0) continue;
    for (let i = 0; i < qty; i++) units.push(id);
  }
  units.sort((a, b) => ITEMS[a].sell - ITEMS[b].sell);
  return units.slice(0, count);
}

function consumeCheapestCrops(state, count = 2) {
  const picks = cropUnitsCheapest(state, count);
  if (picks.length < count) return null;
  for (const id of picks) {
    state.barn[id] = (state.barn[id] || 0) - 1;
    if (state.barn[id] <= 0) delete state.barn[id];
  }
  return picks;
}

function countCropUnits(state) {
  let n = 0;
  for (const [id, qty] of Object.entries(state.barn)) {
    const item = ITEMS[id];
    if (item && item.kind === 'crop') n += qty;
  }
  return n;
}

export function barnTotalValue(state) {
  let total = 0;
  for (const [id, qty] of Object.entries(state.barn)) {
    const item = ITEMS[id];
    if (item && qty > 0) total += item.sell * qty;
  }
  return total;
}

export function seedValue(state) {
  // 种子/鱼苗库存的估值仅供参考，不计入卖库存
  return 0;
}

export function countCropUnitsPublic(state) {
  return countCropUnits(state);
}

// ------------------------------ 农场 ---------------------------------------
export function plantCrop(state, plotId, cropId) {
  const plot = state.plots.find((p) => p.id === plotId);
  const crop = CROPS[cropId];
  if (!plot || !crop) return fail('这块地不存在');
  if (plot.cropId) return fail('这块地已经种了东西');
  if (crop.unlockLevel > state.level) return fail(`需要 Lv.${crop.unlockLevel} 解锁`);
  const paddy = isPaddyPlot(plotId);
  const isRiceType = cropId === 'rice' || cropId === 'cloudrice';
  if (paddy && !isRiceType) return fail('水田只能种水稻（或云稻），普通作物要种在旱地里');
  if (!paddy && isRiceType) return fail('水稻要种在水田里——第二排那 3 块水田');

  const seedCount = state.seeds[cropId] || 0;
  let usedSeed = false;
  if (seedCount > 0) {
    state.seeds[cropId] = seedCount - 1;
    usedSeed = true;
  } else if (crop.seedCost > 0) {
    if (state.coins < crop.seedCost) return fail(`金币不够买${crop.name}种子（需要 ${crop.seedCost}）`);
    state.coins -= crop.seedCost;
  } else {
    return fail(`没有${crop.name}种子，去后山碰碰运气吧`);
  }

  plot.cropId = cropId;
  plot.growth = 0;
  plot.watered = false;
  plot.rotationBonus = !!(crop.family && plot.lastFamily && crop.family !== plot.lastFamily);
  state.stats.planted += 1;
  return ok({ cropId, plotId, usedSeed, rotationBonus: plot.rotationBonus });
}

export function waterPlot(state, plotId) {
  const plot = state.plots.find((p) => p.id === plotId);
  if (!plot || !plot.cropId) return fail('这里还没有作物');
  const crop = CROPS[plot.cropId];
  if (!crop) return fail('这里还没有作物');
  if (plot.growth >= crop.days) return fail('已经成熟了，直接收获吧');
  if (plot.watered) return fail('今天已经浇过水了');
  plot.watered = true;
  state.stats.waterings += 1;
  bumpTask(state, 'water');
  return ok({ plotId });
}

export function waterAll(state) {
  let count = 0;
  for (const plot of state.plots) {
    if (!plot.cropId) continue;
    const crop = CROPS[plot.cropId];
    if (!crop || plot.growth >= crop.days || plot.watered) continue;
    plot.watered = true;
    state.stats.waterings += 1;
    count += 1;
    bumpTask(state, 'water');
  }
  if (!count) return fail('没有需要浇水的地');
  return ok({ count });
}

export function harvestPlot(state, plotId) {
  const plot = state.plots.find((p) => p.id === plotId);
  if (!plot || !plot.cropId) return fail('这块地是空的');
  const crop = CROPS[plot.cropId];
  if (!crop) return fail('这块地是空的');
  if (plot.growth < crop.days) return fail(`还没成熟（${Math.min(plot.growth, crop.days)}/${crop.days} 天）`);

  const qty = crop.yield;
  const bonuses = [];
  const term = solarTermForDay(state.day);
  const inSeason = term.crops.includes(crop.id);
  const baseValue = qty * crop.sell;
  let bonusCoins = 0;
  if (inSeason) { const c = Math.round(baseValue * 0.15); bonusCoins += c; bonuses.push(`节气 +${c} 金币`); }
  if (plot.rotationBonus) { const c = Math.round(baseValue * 0.15); bonusCoins += c; bonuses.push(`轮作 +${c} 金币`); }
  const paddyRice = crop.id === 'rice' && isPaddyPlot(plot.id);
  let bonusFish = 0;
  if (paddyRice) {
    const rng = createRng();
    if (rng.chance(0.25)) {
      bonusFish = 1;
      state.barn.ricefish = (state.barn.ricefish || 0) + 1;
      discover(state, 'products', 'ricefish', 1);
      bonuses.push('稻花鱼 +1');
    }
  }
  state.barn[crop.id] = (state.barn[crop.id] || 0) + qty;
  if (bonusCoins > 0) addCoins(state, bonusCoins);
  const first = discover(state, 'crops', crop.id, qty);
  plot.cropId = null;
  plot.growth = 0;
  plot.watered = false;
  plot.lastFamily = crop.family || null;
  plot.lastCropId = crop.id;
  plot.rotationBonus = false;
  state.stats.harvests += 1;
  bumpTask(state, 'harvest');
  const xp = crop.xp + (bonuses.length ? 2 : 0);
  const xpInfo = addXp(state, xp);
  let firstBonus = 0;
  if (first) {
    firstBonus = 15;
    addCoins(state, firstBonus);
  }
  const estateUp = addEstate(state, 1);
  return ok({
    cropId: crop.id, qty, xp, first, firstBonus, levelUp: xpInfo, bonuses, bonusCoins, bonusFish, paddyRice,
    solarTerm: term, estateUp,
  });
}

/** 一键收获：收完所有成熟作物，返回汇总 */
export function harvestAllReady(state) {
  const readyIds = state.plots
    .filter((p) => p.cropId && CROPS[p.cropId] && p.growth >= CROPS[p.cropId].days)
    .map((p) => p.id);
  if (!readyIds.length) return fail('现在没有成熟的作物');
  const harvested = [];
  let bonusCoins = 0;
  let firstBonus = 0;
  let xp = 0;
  let levelUp = null;
  let estateUp = null;
  let ricefish = 0;
  let bonusFish = 0;
  for (const id of readyIds) {
    const r = harvestPlot(state, id);
    if (!r.ok) continue;
    harvested.push({ plotId: id, cropId: r.cropId, qty: r.qty, bonuses: r.bonuses });
    bonusCoins += r.bonusCoins || 0;
    firstBonus += r.firstBonus || 0;
    xp += r.xp || 0;
    if (r.levelUp?.leveledUp) levelUp = r.levelUp;
    if (r.estateUp) estateUp = r.estateUp;
    bonusFish += r.bonusFish || 0;
    if (r.paddyRice) ricefish += 1;
  }
  return ok({ count: harvested.length, harvested, bonusCoins, firstBonus, xp, levelUp, estateUp, bonusFish });
}

/** 一键播种：把一种作物种到所有兼容的空地（旱地/水田自动区分），种子不够自动买 */
export function sowAll(state, cropId) {
  const crop = CROPS[cropId];
  if (!crop) return fail('没有这种作物');
  if (crop.unlockLevel > state.level) return fail(`需要 Lv.${crop.unlockLevel} 解锁`);
  const isRiceType = cropId === 'rice' || cropId === 'cloudrice';
  const empties = state.plots.filter((p) => !p.cropId && (isPaddyPlot(p.id) ? isRiceType : !isRiceType));
  if (!empties.length) return fail(isRiceType ? '水田里没有空地了' : '旱地里没有空地了');
  if (crop.seedCost <= 0 && (state.seeds[cropId] || 0) <= 0) return fail(`没有${crop.name}种子，去后山碰碰运气吧`);
  const coinsBefore = state.coins;
  let planted = 0;
  let lastErr = null;
  for (const plot of empties) {
    const r = plantCrop(state, plot.id, cropId);
    if (!r.ok) { lastErr = r; break; }
    planted += 1;
  }
  if (!planted) return lastErr || fail('没有种下去');
  return ok({ planted, cropId, cost: coinsBefore - state.coins, remaining: empties.length - planted });
}

export function getNextExpansion(state) {
  if (state.expansions >= EXPANSIONS.length) return null;
  const exp = EXPANSIONS[state.expansions];
  return {
    index: state.expansions,
    ...exp,
    canAfford: state.coins >= exp.cost,
    levelOk: state.level >= exp.level,
    nextPlots: exp.add,
  };
}

export function expandFarm(state) {
  const next = getNextExpansion(state);
  if (!next) return fail('土地已经全部开垦完了');
  if (!next.levelOk) return fail(`需要 Lv.${next.level} 才能扩建`);
  if (!next.canAfford) return fail(`金币不够（需要 ${next.cost}）`);
  state.coins -= next.cost;
  const add = next.add;
  for (let i = 0; i < add; i++) {
    state.plots.push({ id: state.plots.length, cropId: null, growth: 0, watered: false, lastFamily: null, lastCropId: null, rotationBonus: false });
  }
  state.expansions += 1;
  const estateUp = addEstate(state, 40);
  return ok({ added: add, cost: next.cost, label: next.label, estateUp, plots: state.plots.length });
}

// ------------------------------ 农机店：工具与车辆 ----------------------------
export function getToolDef(toolId) {
  return TOOLS.find((t) => t.id === toolId) || null;
}

export function buyTool(state, toolId) {
  const tool = getToolDef(toolId);
  if (!tool) return fail('没有这件农机');
  state.tools = state.tools || {};
  if (state.tools[toolId]) return fail('已经买过了');
  if (state.level < tool.level) return fail(`需要 Lv.${tool.level} 才能购买${tool.name}`);
  if (state.coins < tool.cost) return fail(`金币不够（需要 ${tool.cost}）`);
  state.coins -= tool.cost;
  state.tools[toolId] = true;
  const estateUp = addEstate(state, 15);
  return ok({ tool, estateUp });
}

export function buyVehicle(state, vehicleId) {
  const veh = VEHICLES[vehicleId];
  if (!veh) return fail('没有这辆车');
  state.vehicles = state.vehicles || { owned: ['trike'], active: 'trike' };
  if (!Array.isArray(state.vehicles.owned)) state.vehicles.owned = ['trike'];
  if (state.vehicles.owned.includes(vehicleId)) return fail('已经拥有这辆车了');
  if (state.level < veh.level) return fail(`需要 Lv.${veh.level} 才能购买${veh.name}`);
  if (state.coins < veh.cost) return fail(`金币不够（需要 ${veh.cost}）`);
  state.coins -= veh.cost;
  state.vehicles.owned.push(vehicleId);
  state.vehicles.active = vehicleId;
  const estateUp = addEstate(state, 30);
  return ok({ vehicle: veh, estateUp });
}

export function selectVehicle(state, vehicleId) {
  state.vehicles = state.vehicles || { owned: ['trike'], active: 'trike' };
  if (!Array.isArray(state.vehicles.owned)) state.vehicles.owned = ['trike'];
  if (!state.vehicles.owned.includes(vehicleId) || !VEHICLES[vehicleId]) return fail('还没有这辆车');
  state.vehicles.active = vehicleId;
  return ok({ vehicle: VEHICLES[vehicleId] });
}

// ------------------------------ 仓库 / 卖东西 ---------------------------------
export function sellItem(state, itemId, qty = 1) {
  const item = ITEMS[itemId];
  const have = state.barn[itemId] || 0;
  if (!item) return fail('没有这个物品');
  const n = Math.min(qty, have);
  if (n <= 0) return fail('仓库里没有这个物品');
  state.barn[itemId] = have - n;
  if (state.barn[itemId] <= 0) delete state.barn[itemId];
  const gain = item.sell * n;
  addCoins(state, gain);
  return ok({ itemId, qty: n, gain });
}

export function sellAll(state) {
  const gain = barnTotalValue(state);
  if (gain <= 0) return fail('仓库里没有能卖的东西');
  state.barn = {};
  addCoins(state, gain);
  return ok({ gain });
}

export function sellAllDiscounted(state, rate = 0.7) {
  const gain = Math.floor(barnTotalValue(state) * rate);
  if (gain <= 0) return fail('仓库里没有能卖的东西');
  state.barn = {};
  addCoins(state, gain);
  return ok({ gain });
}

// ------------------------------ 订单 ---------------------------------------
export function orderHasItems(state, order) {
  return order.items.every((it) => (state.barn[it.id] || 0) >= it.qty);
}

export function deliverOrder(state, orderId) {
  const order = state.orders.find((o) => o.id === orderId);
  if (!order) return fail('订单不存在');
  if (order.done) return fail('这个订单已经交付过了');
  if (!orderHasItems(state, order)) return fail('仓库里的东西还不够');
  for (const it of order.items) {
    state.barn[it.id] = (state.barn[it.id] || 0) - it.qty;
    if (state.barn[it.id] <= 0) delete state.barn[it.id];
  }
  order.done = true;
  state.stats.ordersDone += 1;
  bumpTask(state, 'order');
  let coins = order.coins;
  const repHigh = (state.village?.rep || 0) >= VILLAGE_REP.orderBonusThreshold;
  if (repHigh) coins = Math.round(coins * (1 + VILLAGE_REP.orderBonusRate));
  state.village = state.village || { rep: 0 };
  state.village.rep += VILLAGE_REP.orderGain;
  addCoins(state, coins);
  const xpInfo = addXp(state, order.xp);
  const estateUp = addEstate(state, 4);
  return ok({ order, coins, baseCoins: order.coins, xp: order.xp, levelUp: xpInfo, rep: VILLAGE_REP.orderGain, repHigh, estateUp });
}

// ------------------------------ 鱼塘 / 钓鱼 ---------------------------------
export function pondSlotCount(state) {
  return pondSlots(state.level);
}

export function getEmptyPondSlot(state) {
  const max = pondSlotCount(state);
  for (let i = 0; i < max; i++) {
    if (!state.pond.slots[i]) return i;
  }
  return -1;
}

/** 放鱼苗：优先消耗稀有鱼苗库存，否则花金币买普通鱼苗 */
export function placeFry(state, fishId) {
  const fish = FISH[fishId];
  if (!fish) return fail('没有这种鱼');
  const slotIdx = getEmptyPondSlot(state);
  if (slotIdx < 0) return fail('鱼塘满了（升级可解锁更多鱼槽）');
  const fryCount = state.fry?.[fishId] || 0;
  if (fryCount > 0) {
    state.fry[fishId] = fryCount - 1;
    if (state.fry[fishId] <= 0) delete state.fry[fishId];
  } else if (fish.fryCost > 0) {
    if (state.coins < fish.fryCost) return fail('金币不够买鱼苗');
    state.coins -= fish.fryCost;
  } else {
    return fail(`没有${fish.name}鱼苗，去后山或钓鱼碰碰运气`);
  }
  state.pond.slots[slotIdx] = { fishId, growth: 0 };
  return ok({ slotIdx, fishId });
}

export function harvestPond(state, slotIdx) {
  const slot = state.pond.slots[slotIdx];
  if (!slot) return fail('这个鱼槽是空的');
  const fish = FISH[slot.fishId];
  if (!fish) return fail('这个鱼槽是空的');
  if (slot.growth < fish.days) return fail(`还没长大（${slot.growth}/${fish.days} 天）`);
  const qty = GAME.fishPerPondHarvest;
  state.barn[fish.id] = (state.barn[fish.id] || 0) + qty;
  const first = discover(state, 'fish', fish.id, qty);
  state.pond.slots[slotIdx] = null;
  state.stats.fishHarvested += qty;
  const xp = Math.round(fish.sell * 0.15) + 3;
  const xpInfo = addXp(state, xp);
  let firstBonus = 0;
  if (first) {
    firstBonus = 15;
    addCoins(state, firstBonus);
  }
  const estateUp = addEstate(state, 1);
  return ok({ fishId: fish.id, qty, xp, first, firstBonus, levelUp: xpInfo, estateUp });
}

function countFishUnits(state) {
  let n = 0;
  for (const [id, qty] of Object.entries(state.barn || {})) {
    const item = ITEMS[id];
    if (item && item.kind === 'fish' && qty > 0) n += qty;
  }
  return n;
}

function consumeCheapestFish(state, count = 1) {
  const units = [];
  for (const [id, qty] of Object.entries(state.barn || {})) {
    const item = ITEMS[id];
    if (!item || item.kind !== 'fish' || qty <= 0) continue;
    for (let i = 0; i < qty; i++) units.push(id);
  }
  units.sort((a, b) => ITEMS[a].sell - ITEMS[b].sell);
  const picks = units.slice(0, count);
  if (picks.length < count) return null;
  for (const id of picks) {
    state.barn[id] = (state.barn[id] || 0) - 1;
    if (state.barn[id] <= 0) delete state.barn[id];
  }
  return picks;
}

export function fishUnitsPublic(state) {
  return countFishUnits(state);
}

export function canCraftBait(state, baitId) {
  const craft = BAIT_CRAFT[baitId];
  if (!craft) return false;
  for (const need of craft.needs) {
    if (need.kind === 'any_crop' && countCropUnits(state) < need.qty) return false;
    if (need.kind === 'any_fish' && countFishUnits(state) < need.qty) return false;
    if (need.kind === 'crop' && (state.barn[need.id] || 0) < need.qty) return false;
  }
  return true;
}

export function craftBait(state, baitId) {
  const bait = BAITS[baitId];
  if (!bait) return fail('没有这种饵');
  if (!canCraftBait(state, baitId)) return fail(BAIT_CRAFT[baitId]?.desc ? `材料不够（${BAIT_CRAFT[baitId].desc}）` : '材料不够');
  const craft = BAIT_CRAFT[baitId];
  for (const need of craft.needs) {
    if (need.kind === 'any_crop') consumeCheapestCrops(state, need.qty);
    else if (need.kind === 'any_fish') consumeCheapestFish(state, need.qty);
    else if (need.kind === 'crop') {
      state.barn[need.id] = (state.barn[need.id] || 0) - need.qty;
      if (state.barn[need.id] <= 0) delete state.barn[need.id];
    }
  }
  state.pond.baits = state.pond.baits || {};
  state.pond.baits[baitId] = (state.pond.baits[baitId] || 0) + 1;
  return ok({ baitId, count: state.pond.baits[baitId], desc: bait.name });
}

// 兼容旧调用：默认做蚯蚓饵
export function craftFeed(state) {
  return craftBait(state, 'worm');
}

export function feedPond(state, slotIdx) {
  const slot = state.pond.slots[slotIdx];
  if (!slot) return fail('这个鱼槽是空的');
  const fish = FISH[slot.fishId];
  if (!fish) return fail('这个鱼槽是空的');
  if (slot.growth >= fish.days) return fail('已经长大了，可以收了');
  if ((state.pond.baits?.worm || 0) < 1) return fail('没有蚯蚓饵了，可以用 2 份作物做一点');
  state.pond.baits.worm -= 1;
  slot.growth = Math.min(fish.days, slot.growth + 1);
  return ok({ growth: slot.growth, days: fish.days, slotIdx });
}

/**
 * 钓鱼 v2：抛竿时决定水深、饵与随机鱼种/难度参数；等待/提竿/收线的时机由 UI 状态机执行。
 * power: 0-100 蓄力值（<34 近岸 / <67 中水 / 其余 远水）
 */
export function beginFishingCast(state, { power = 50, baitId = 'worm' } = {}) {
  if (state.daily.fishCasts >= GAME.dailyFishCasts) return fail('今天钓累了，明天再来吧');
  const bait = BAITS[baitId];
  if (!bait) return fail('没有这种饵');
  if ((state.pond.baits?.[baitId] || 0) < 1) return fail(`没有${bait.name}了，回鱼塘做一点吧`);
  state.pond.baits[baitId] -= 1;
  state.daily.fishCasts += 1;
  state.stats.fishCasts = (state.stats.fishCasts || 0) + 1;
  bumpTask(state, 'fish');

  const depthIdx = power < 34 ? 0 : power < 67 ? 1 : 2;
  const depth = FISHING_DEPTHS[depthIdx];
  const rng = createRng();
  const rainy = state.weather === 'rainy';
  const pool = Object.values(FISH).filter((f) => f.weight > 0);
  const picked = rng.weighted(pool, (f) => {
    let w = f.weight;
    if (rainy && f.rarity !== 'common') w *= 1.5;
    w *= (depth.bias[f.rarity] || 1);
    w *= (bait.bias?.[f.id] || 1);
    return w;
  });
  const diffBase = FISH_DIFFICULTY[picked.rarity] || FISH_DIFFICULTY.common;
  const pattern = rng.pick(diffBase.patterns);
  const fakeCount = rng.chance(diffBase.fakeChance) ? 1 : 0;
  const waitTotal = diffBase.wait[0] + rng.next() * (diffBase.wait[1] - diffBase.wait[0]);
  const events = [];
  if (fakeCount > 0) events.push({ t: +(waitTotal * (0.32 + rng.next() * 0.25)).toFixed(2), type: 'fake' });
  events.push({ t: +waitTotal.toFixed(2), type: 'real' });
  return ok({
    cast: {
      fishId: picked.id,
      fishName: picked.name,
      rarity: picked.rarity,
      depth: depthIdx,
      depthName: depth.name,
      power: Math.round(power),
      pattern,
      zone: diffBase.zone,
      speed: diffBase.speed,
      biteWindow: diffBase.biteWindow,
      events,
      waitTotal,
      castsLeft: GAME.dailyFishCasts - state.daily.fishCasts,
      feed: 0,
    },
  });
}

/** 钓鱼成功：把鱼放进仓库、图鉴、加经验；perfect = 全程没让鱼离开绿区 */
export function completeFishing(state, fishId, opts = {}) {
  const fish = FISH[fishId];
  if (!fish) return fail('没有这种鱼');
  const perfect = !!opts.perfect;
  state.barn[fish.id] = (state.barn[fish.id] || 0) + 1;
  const first = discover(state, 'fish', fish.id, 1);
  state.stats.fishCaught += 1;
  if (perfect) state.stats.fishPerfect = (state.stats.fishPerfect || 0) + 1;
  const xp = Math.round(fish.sell * 0.12) + 2 + (perfect ? 4 : 0);
  const xpInfo = addXp(state, xp);
  let firstBonus = 0;
  if (first) {
    firstBonus = 15;
    addCoins(state, firstBonus);
  }
  const estateUp = addEstate(state, 2);
  return ok({ fishId: fish.id, first, firstBonus, xp, perfect, levelUp: xpInfo, estateUp });
}

/** 处理刚钓上来的鱼：keep 入库 / sell 直接卖 / gamble 加码一搏（50%×2，50%×0.5） */
export function resolveCatch(state, fishId, mode) {
  const fish = FISH[fishId];
  if (!fish) return fail('没有这种鱼');
  const have = state.barn[fishId] || 0;
  if (have < 1) return fail('仓库里没有这条鱼');
  if (mode === 'keep') return ok({ mode, fishId });
  if (mode === 'sell') {
    state.barn[fishId] = have - 1;
    if (state.barn[fishId] <= 0) delete state.barn[fishId];
    const gain = fish.sell;
    addCoins(state, gain);
    return ok({ mode, fishId, gain });
  }
  if (mode === 'gamble') {
    state.barn[fishId] = have - 1;
    if (state.barn[fishId] <= 0) delete state.barn[fishId];
    const rng = createRng();
    const mult = rng.chance(0.5) ? 2 : 0.5;
    const gain = Math.round(fish.sell * mult);
    addCoins(state, gain);
    return ok({ mode, fishId, mult, gain, base: fish.sell, net: gain - fish.sell });
  }
  return fail('未知的处理方式');
}

// ------------------------------ 远征 ---------------------------------------
export function playerBattleStats(state, withBento = false) {
  const level = state.level;
  const comp = getActiveCompanion(state);
  let hpMax = 30 + 4 * (level - 1) + (comp ? comp.hpBonus : 0);
  let atk = 6 + 2 * (level - 1) + (comp ? comp.atk : 0);
  const def = 1 + Math.floor((level - 1) / 2);
  if (withBento) {
    hpMax = Math.round(hpMax * 1.2);
    atk = Math.round(atk * 1.2 * 10) / 10;
  }
  return { hpMax, hp: hpMax, atk, def, companion: comp };
}

export function canBringBento(state) {
  return countCropUnits(state) >= 2;
}

export function runExpedition(state, { withBento = false } = {}) {
  if ((state.daily.expeditionsLeft || 0) <= 0) return fail('今天远征次数用完了，明天再来');
  if (withBento) {
    if (!consumeCheapestCrops(state, 2)) return fail('作物不够做便当（需要 2 份作物）');
  }
  state.daily.expeditionsLeft -= 1;
  state.stats.expeditions += 1;
  bumpTask(state, 'expedition');

  const region = REGIONS.backhill;
  const rng = createRng();
  const player = playerBattleStats(state, withBento);
  const windy = state.weather === 'windy';
  const encountersOut = [];
  const totalLoot = [];
  let coinsTotal = 0;
  let xpTotal = 0;
  let retreated = false;
  let companionUnlocked = null;

  const enemyIds = Object.keys(region.weights);
  for (let i = 0; i < region.encounters; i++) {
    if (player.hp <= 0) break;
    let enemyId;
    if (i === region.encounters - 1 && rng.chance(region.eliteChance)) enemyId = region.eliteId;
    else enemyId = rng.weighted(enemyIds, (id) => region.weights[id] || 0);
    const enemy = ENEMIES[enemyId];
    const isFirstSeen = discover(state, 'enemies', enemy.id);
    const log = [];
    let ehp = enemy.hp;
    let round = 0;
    while (round < 8 && player.hp > 0 && ehp > 0) {
      round += 1;
      let dmg = Math.max(1, Math.round(player.atk * (0.9 + rng.next() * 0.2)) - enemy.def);
      const crit = rng.chance(0.1);
      if (crit) dmg = Math.round(dmg * 1.5);
      ehp -= dmg;
      log.push({
        text: `第${round}回合：你${crit ? '暴击' : '出手'}，对${enemy.name}造成 ${dmg} 点伤害`,
        crit,
      });
      if (ehp <= 0) break;
      const edmg = Math.max(1, Math.round(enemy.atk * (0.9 + rng.next() * 0.2)) - player.def);
      player.hp -= edmg;
      log.push({ text: `${enemy.name}反击，你受到 ${edmg} 点伤害`, hit: true });
    }
    const won = ehp <= 0;
    if (!won) {
      retreated = true;
      // 没打赢就没有这一场的掉落，也不会扣任何已得东西
      encountersOut.push({
        enemyId, enemyName: enemy.name, won: false, rounds: round, log, loot: [], hpLeft: Math.max(0, player.hp),
      });
      break;
    }
    // 掉落
    const loot = [];
    for (const drop of enemy.drops) {
      if (!rng.chance(drop.chance)) continue;
      if (drop.type === 'coins') {
        let n = rng.int(drop.min, drop.max);
        if (windy) n = Math.round(n * 1.25);
        coinsTotal += n;
        loot.push({ kind: 'coins', name: '金币', qty: n });
      } else if (drop.type === 'seed') {
        const qty = drop.qty || 1;
        state.seeds[drop.id] = (state.seeds[drop.id] || 0) + qty;
        const crop = CROPS[drop.id];
        loot.push({ kind: 'seed', id: drop.id, name: `${crop ? crop.name : drop.id}种子`, qty });
      } else if (drop.type === 'item') {
        const qty = drop.qty || 1;
        state.barn[drop.id] = (state.barn[drop.id] || 0) + qty;
        discover(state, 'materials', drop.id, qty);
        const mat = MATERIALS[drop.id];
        loot.push({ kind: 'item', id: drop.id, name: mat ? mat.name : drop.id, qty });
      } else if (drop.type === 'fry') {
        const qty = drop.qty || 1;
        state.fry = state.fry || {};
        state.fry[drop.id] = (state.fry[drop.id] || 0) + qty;
        const f = FISH[drop.id];
        loot.push({ kind: 'fry', id: drop.id, name: `${f ? f.name : drop.id}鱼苗`, qty });
      } else if (drop.type === 'companion') {
        if (!state.companions.owned[drop.id]) {
          state.companions.owned[drop.id] = true;
          companionUnlocked = drop.id;
          loot.push({ kind: 'companion', id: drop.id, name: COMPANIONS[drop.id].name, qty: 1 });
        } else {
          coinsTotal += 20;
          loot.push({ kind: 'coins', name: '金币', qty: 20 });
        }
      }
    }
    xpTotal += enemy.xp;
    for (const l of loot) {
      const existing = totalLoot.find((x) => x.name === l.name);
      if (existing) existing.qty += l.qty;
      else totalLoot.push({ ...l });
    }
    encountersOut.push({
      enemyId, enemyName: enemy.name, won: true, rounds: round, log, loot, elite: enemyId === region.eliteId, firstSeen: isFirstSeen,
    });
  }

  if (coinsTotal > 0) addCoins(state, coinsTotal);
  const xpInfo = xpTotal > 0 ? addXp(state, xpTotal) : { leveledUp: false, level: state.level, unlocked: [] };
  const estateUp = addEstate(state, 3);

  return ok({
    estateUp,
    result: {
      regionId: region.id,
      regionName: region.name,
      encounters: encountersOut,
      totalLoot,
      coins: coinsTotal,
      xp: xpTotal,
      xpInfo,
      retreated,
      withBento,
      companionUnlocked,
      hpLeft: Math.max(0, player.hp),
      hpMax: player.hpMax,
    },
  });
}

// ------------------------------ 每日任务 / 签到 -----------------------------
export function claimDailyTask(state, taskId) {
  const def = DAILY_TASKS.find((t) => t.id === taskId);
  const task = state.daily.tasks.find((t) => t.id === taskId);
  if (!def || !task) return fail('任务不存在');
  if (task.claimed) return fail('已经领过了');
  if ((task.progress || 0) < def.target) return fail('还没完成');
  task.claimed = true;
  addCoins(state, def.coins);
  const xpInfo = addXp(state, def.xp);
  return ok({ coins: def.coins, xp: def.xp, levelUp: xpInfo });
}

export function claimSignIn(state) {
  if (state.signIn.lastClaimDay === state.day) return fail('今天已经签到过了');
  const idx = state.signIn.dayIndex % SIGN_IN_REWARDS.length;
  const reward = SIGN_IN_REWARDS[idx];
  addCoins(state, reward.coins);
  if (reward.feed) {
    state.pond.baits = state.pond.baits || {};
    state.pond.baits.worm = (state.pond.baits.worm || 0) + reward.feed;
  }
  state.signIn.lastClaimDay = state.day;
  state.signIn.dayIndex = (idx + 1) % SIGN_IN_REWARDS.length;
  return ok({ reward, dayNumber: idx + 1 });
}

// ------------------------------ 棋牌室（押注 · 内部版） -----------------------
export function getMaxBet(state) {
  if (state.coins < 10) return 0;
  if (state.settings?.safeMode === false) return state.coins;
  return Math.min(state.coins, Math.max(10, Math.floor(state.coins * SAFE_BET_RATIO)));
}

export function getBetOptions(state) {
  const all = [...BET_AMOUNTS];
  if (!state.settings?.safeMode) {
    // 无保护：除固定档位外，余额小于最小档时也允许全押（≥1）
    return all.filter((a) => a <= state.coins);
  }
  const maxBet = getMaxBet(state);
  return all.filter((a) => a <= maxBet);
}

export function validateBet(state, stake) {
  if (!Number.isFinite(stake) || stake <= 0) return fail('请选择下注金额');
  if (stake > state.coins) return fail('金币不够');
  if (stake < 10) return fail('最少下注 10 金币');
  if (state.settings?.safeMode !== false) {
    const maxBet = getMaxBet(state);
    if (stake > maxBet) return fail(`押注保护开启：单注最多 ${maxBet} 金币（可在设置里关闭）`);
  }
  return ok();
}

export function getWheelOdds() {
  const counts = new Map();
  for (const m of WHEEL_SEGMENTS) counts.set(m, (counts.get(m) || 0) + 1);
  return [...counts.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([mult, count]) => ({
      mult,
      count,
      prob: count / WHEEL_SEGMENTS.length,
      meta: WHEEL_META[String(mult)],
    }));
}

function recordCasino(state, { kind, stake, payout, extra = {} }) {
  const c = state.casino;
  if (c.todayDay !== state.day) {
    c.todayDay = state.day;
    c.todayNet = 0;
  }
  const net = payout - stake;
  c.plays += 1;
  if (payout > stake) c.wins += 1;
  c.biggestWin = Math.max(c.biggestWin || 0, payout);
  c.net = (c.net || 0) + net;
  c.todayNet = (c.todayNet || 0) + net;
  const unlocked = [];
  const grant = (id, name) => {
    if (!c.achievements.includes(id)) {
      c.achievements.push(id);
      unlocked.push(name);
    }
  };
  grant('first_bet', '初入棋牌室');
  if (kind === 'wheel') {
    c.wheelSpins += 1;
    if (extra.mult === 8) grant('wheel_king', '转出鱼王');
  }
  if (kind === 'race') {
    c.raceBets += 1;
    if (extra.winnerId === 'koi' && payout > 0) grant('longshot', '锦鲤奇迹');
    state.stats.biggestRaceWin = Math.max(state.stats.biggestRaceWin || 0, net);
  }
  if (kind === 'bj') {
    if (payout > stake) grant('bj_win', '二十一点赢家');
    if (extra.natural) grant('bj_blackjack', '黑杰克');
  }
  if (kind === 'sicbo') {
    if (payout > stake) grant('sicbo_win', '骰宝赢家');
    if (extra.triple && payout > stake) grant('sicbo_triple', '围骰通吃');
  }
  if (kind === 'baccarat') {
    if (payout > stake) {
      grant('bac_win', '庄闲赢家');
      if (extra.bet === 'tie') grant('bac_tie', '一和九倍');
    }
  }
  if (payout >= 500) grant('big_win', '单局大奖');
  return unlocked;
}

export function spinWheel(state, stake) {
  const v = validateBet(state, stake);
  if (!v.ok) return v;
  state.coins -= stake;
  const rng = createRng();
  const idx = rng.int(0, WHEEL_SEGMENTS.length - 1);
  const mult = WHEEL_SEGMENTS[idx];
  const payout = Math.round(stake * mult);
  if (payout > 0) addCoins(state, payout);
  const achievements = recordCasino(state, { kind: 'wheel', stake, payout, extra: { mult } });
  return ok({ idx, mult, stake, payout, net: payout - stake, achievements });
}

export function raceBet(state, stake, fishId) {
  const v = validateBet(state, stake);
  if (!v.ok) return v;
  const pick = RACE_FISH.find((f) => f.id === fishId);
  if (!pick) return fail('请选择一条参赛鱼');
  state.coins -= stake;
  const rng = createRng();
  const winner = rng.weighted(RACE_FISH, (f) => f.prob);
  const won = winner.id === pick.id;
  const payout = won ? Math.round(stake * winner.mult) : 0;
  if (payout > 0) addCoins(state, payout);
  const achievements = recordCasino(state, {
    kind: 'race', stake, payout, extra: { winnerId: winner.id },
  });
  return ok({
    winnerId: winner.id, winnerName: winner.name, pickId: pick.id,
    stake, payout, net: payout - stake, mult: won ? winner.mult : 0, achievements,
  });
}

// ------------------------------ 溪桥 21 点（标准规则 · 内部体验） ------------
/** 兼容旧调用：返回手牌点数（A 自动最优） */
export function bjTotal(cards) {
  return bjHand(cards).total;
}

function bjDealerPlay(state) {
  const h = state.casino.bj;
  h.dealerHidden = false;
  while (bjHand(h.dealer).total < BLACKJACK.dealerStand) h.dealer.push(drawPlayingCard());
  const p = bjHand(h.player).total;
  const d = bjHand(h.dealer).total;
  if (d > 21) return bjSettle(state, 'win', '庄家爆牌');
  if (p > d) return bjSettle(state, 'win', '点数更大');
  if (p === d) return bjSettle(state, 'push', '平局退注');
  return bjSettle(state, 'lose', '庄家更大');
}

function bjSettle(state, result, reason = '') {
  const h = state.casino.bj;
  const stake = h.stake;
  let payout = 0;
  if (result === 'blackjack') payout = Math.round(stake * BLACKJACK.blackjackPayout);
  else if (result === 'win') payout = stake * BLACKJACK.winPayout;
  else if (result === 'push') payout = stake * BLACKJACK.pushPayout;
  if (payout > 0) addCoins(state, payout);
  const achievements = recordCasino(state, {
    kind: 'bj', stake, payout, extra: { natural: result === 'blackjack' },
  });
  h.phase = 'done';
  h.active = false;
  h.dealerHidden = false;
  h.result = result;
  h.reason = reason;
  h.payout = payout;
  h.net = payout - stake;
  h.total = bjHand(h.player).total;
  h.dealerTotal = bjHand(h.dealer).total;
  h.playerBJ = bjHand(h.player).blackjack;
  h.dealerBJ = bjHand(h.dealer).blackjack;
  const estateUp = payout > stake ? addEstate(state, 1) : null;
  return ok({ bj: h, result, payout, net: payout - stake, achievements, estateUp });
}

export function bjStart(state, stake) {
  const v = validateBet(state, stake);
  if (!v.ok) return v;
  const cur = state.casino.bj;
  if (cur?.active && cur.phase === 'player') return fail('先把这一局打完');
  state.coins -= stake;
  const player = [drawPlayingCard(), drawPlayingCard()];
  const dealer = [drawPlayingCard(), drawPlayingCard()];
  state.casino.bj = {
    active: true, phase: 'player', stake, doubled: false,
    player, dealer, dealerHidden: true,
    result: null, payout: 0, net: 0, reason: '',
  };
  const ph = bjHand(player);
  const dh = bjHand(dealer);
  if (ph.blackjack || dh.blackjack) {
    if (ph.blackjack && dh.blackjack) return bjSettle(state, 'push', '双方黑杰克');
    if (ph.blackjack) return bjSettle(state, 'blackjack', '黑杰克！');
    return bjSettle(state, 'lose', '庄家黑杰克');
  }
  return ok({ bj: state.casino.bj });
}

export function bjHit(state) {
  const h = state.casino.bj;
  if (!h?.active || h.phase !== 'player') return fail('现在不能要牌');
  h.player.push(drawPlayingCard());
  const hand = bjHand(h.player);
  if (hand.bust) return bjSettle(state, 'lose', '爆牌了');
  if (hand.total === 21) return bjDealerPlay(state);
  return ok({ bj: h });
}

export function bjStand(state) {
  const h = state.casino.bj;
  if (!h?.active || h.phase !== 'player') return fail('现在不能停牌');
  return bjDealerPlay(state);
}

export function bjDouble(state) {
  const h = state.casino.bj;
  if (!h?.active || h.phase !== 'player') return fail('现在不能双倍');
  if (h.player.length !== 2) return fail('只有开局两张牌时可以双倍');
  if (state.coins < h.stake) return fail('金币不够双倍');
  state.coins -= h.stake;
  h.stake *= 2;
  h.doubled = true;
  h.player.push(drawPlayingCard());
  const hand = bjHand(h.player);
  if (hand.bust) return bjSettle(state, 'lose', '双倍后爆牌');
  return bjDealerPlay(state);
}

// ------------------------------ 骰宝（3 颗骰子） ------------------------------
function emptySicboBets() {
  const o = {};
  for (const b of SICBO_BETS) o[b.id] = 0;
  return o;
}

function ensureSicbo(state) {
  const c = state.casino;
  if (!c.sicbo) c.sicbo = { active: false, phase: 'idle', bets: emptySicboBets(), total: 0 };
  if (!c.sicbo.bets) c.sicbo.bets = emptySicboBets();
  for (const b of SICBO_BETS) if (c.sicbo.bets[b.id] === undefined) c.sicbo.bets[b.id] = 0;
  if (c.sicbo.total === undefined) c.sicbo.total = 0;
  return c.sicbo;
}

export function sicboPlaceBet(state, zone, amount) {
  const s = ensureSicbo(state);
  if (!SICBO_BETS.some((b) => b.id === zone)) return fail('没有这个投注区');
  if (!Number.isFinite(amount) || amount <= 0) return fail('筹码金额不对');
  if (s.phase === 'done') return fail('这一局已经开奖了，点「下一局」再押');
  if (state.coins < amount) return fail('金币不够');
  if (state.settings?.safeMode !== false) {
    const balance = state.coins + s.total;
    const cap = Math.max(10, Math.floor(balance * SAFE_BET_RATIO));
    if (s.total + amount > cap) return fail(`押注保护开启：本局总押注最多 ${cap} 金币`);
  }
  state.coins -= amount;
  s.bets[zone] += amount;
  s.total += amount;
  s.phase = 'betting';
  s.active = true;
  return ok({ sicbo: s });
}

export function sicboClearBets(state) {
  const s = ensureSicbo(state);
  if (s.phase === 'done') return sicboNextRound(state);
  const refund = s.total || 0;
  if (refund > 0) addCoins(state, refund);
  s.bets = emptySicboBets();
  s.total = 0;
  s.phase = 'idle';
  s.active = false;
  return ok({ refunded: refund, sicbo: s });
}

export function sicboRoll(state, forcedDice = null) {
  const s = ensureSicbo(state);
  if (s.phase === 'done') return fail('这一局已经开奖了，点「下一局」再押');
  if (!s.total || s.total <= 0) return fail('先选筹码押一个区域');
  const dice = Array.isArray(forcedDice) && forcedDice.length === 3
    ? forcedDice.map((v) => Math.min(6, Math.max(1, v | 0)))
    : [1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)];
  const sum = dice[0] + dice[1] + dice[2];
  const triple = dice[0] === dice[1] && dice[1] === dice[2];
  const hits = {};
  let payout = 0;
  for (const b of SICBO_BETS) {
    const win = sicboWin(dice, b.id);
    const bet = s.bets[b.id] || 0;
    const winCoins = win ? bet * b.mult : 0;
    hits[b.id] = { win, bet, payout: winCoins };
    payout += winCoins;
  }
  if (payout > 0) addCoins(state, payout);
  s.phase = 'done';
  s.active = false;
  s.dice = dice;
  s.sum = sum;
  s.triple = triple;
  s.result = { dice, sum, triple, hits, stake: s.total, payout, net: payout - s.total };
  const achievements = recordCasino(state, { kind: 'sicbo', stake: s.total, payout, extra: { triple } });
  const estateUp = payout > s.total ? addEstate(state, 1) : null;
  return ok({ sicbo: s, result: s.result, achievements, estateUp });
}

export function sicboNextRound(state) {
  const s = ensureSicbo(state);
  if (s.phase !== 'done') return fail('这一局还没开奖');
  s.phase = 'idle';
  s.active = false;
  s.bets = emptySicboBets();
  s.total = 0;
  s.dice = null;
  s.sum = 0;
  s.triple = false;
  s.result = null;
  return ok({ sicbo: s });
}

// ------------------------------ 押庄闲（百家乐） ------------------------------
export function bacStart(state, stake, betId) {
  const v = validateBet(state, stake);
  if (!v.ok) return v;
  const bet = BACCARAT_BETS.find((b) => b.id === betId);
  if (!bet) return fail('请选择押庄、押闲或押和');
  state.coins -= stake;
  const round = playBaccaratRound(Math.random);
  let payout = 0;
  let outcome = 'lose';
  if (round.result === 'tie') {
    if (betId === 'tie') { payout = stake * bet.payout; outcome = 'win'; }
    else { payout = stake; outcome = 'push'; }
  } else if (round.result === betId) {
    payout = Math.floor(stake * bet.payout);
    outcome = 'win';
  }
  if (payout > 0) addCoins(state, payout);
  const achievements = recordCasino(state, {
    kind: 'baccarat', stake, payout, extra: { bet: betId, result: round.result },
  });
  const estateUp = outcome === 'win' ? addEstate(state, 1) : null;
  state.casino.baccarat = {
    active: true, phase: 'done', stake, bet: betId,
    player: round.player, banker: round.banker,
    pTotal: round.pTotal, bTotal: round.bTotal, winner: round.result,
    outcome, payout, net: payout - stake,
  };
  return ok({
    baccarat: state.casino.baccarat, result: round, outcome, payout, net: payout - stake,
    achievements, estateUp,
  });
}

/** 过夜时重置牌桌（未开奖的骰宝筹码先退回） */
export function resetCasinoTables(state) {
  const s = state.casino?.sicbo;
  if (s && s.phase !== 'done' && s.total > 0) addCoins(state, s.total);
  state.casino.bj = { active: false, phase: 'idle' };
  state.casino.sicbo = { active: false, phase: 'idle', bets: emptySicboBets(), total: 0 };
  state.casino.baccarat = { active: false, phase: 'idle' };
}

// ------------------------------ 加工坊 --------------------------------------
export function craftRecipe(state, recipeId) {
  const rec = RECIPES.find((r) => r.id === recipeId);
  if (!rec) return fail('没有这个配方');
  for (const need of rec.needs) {
    if (need.kind === 'crop' && (state.barn[need.id] || 0) < need.qty) return fail(`材料不够：需要 ${need.qty} 份${ITEMS[need.id]?.name || need.id}`);
    if (need.kind === 'any_crop' && countCropUnits(state) < need.qty) return fail(`作物不够：需要 ${need.qty} 份任意作物`);
    if (need.kind === 'any_fish' && countFishUnits(state) < need.qty) return fail(`鱼不够：需要 ${need.qty} 条任意鱼`);
  }
  for (const need of rec.needs) {
    if (need.kind === 'crop') {
      state.barn[need.id] -= need.qty;
      if (state.barn[need.id] <= 0) delete state.barn[need.id];
    } else if (need.kind === 'any_crop') {
      consumeCheapestCrops(state, need.qty);
    } else if (need.kind === 'any_fish') {
      consumeCheapestFish(state, need.qty);
    }
  }
  state.barn[rec.out] = (state.barn[rec.out] || 0) + rec.qty;
  if (rec.out !== 'ricefish') discover(state, 'products', rec.out, rec.qty);
  state.stats.crafted = (state.stats.crafted || 0) + 1;
  state.workshop = state.workshop || { crafted: 0 };
  state.workshop.crafted += 1;
  const xpInfo = addXp(state, rec.xp);
  const estateUp = addEstate(state, 2);
  return ok({ recipe: rec, out: rec.out, qty: rec.qty, xp: rec.xp, levelUp: xpInfo, estateUp });
}

// ------------------------------ 镇上送货（接单 → 公路驾驶送达） ----------------
export function getDeliveryCargoCap(state) {
  return getActiveVehicle(state).cargo || 1;
}

export function acceptDelivery(state, offerId) {
  const d = state.delivery;
  if (!d) return fail('今天没有送货单');
  const carry = deliveryCarry(state);
  const cap = getDeliveryCargoCap(state);
  if (carry.length >= cap) return fail(`车上最多装 ${cap} 单货（换更大的车能多装）`);
  if (carry.some((c) => c.id === offerId)) return fail('这单已经在车上了');
  const offer = d.list.find((o) => o.id === offerId && !o.done);
  if (!offer) return fail('送货单不存在');
  if ((state.barn[offer.itemId] || 0) < offer.qty) return fail('仓库里的货不够');
  state.barn[offer.itemId] -= offer.qty;
  if (state.barn[offer.itemId] <= 0) delete state.barn[offer.itemId];
  carry.push({ ...offer });
  d.carry = carry;
  return ok({ carry, offer });
}

/** 出发前卸下一单，把货退回仓库 */
export function unloadDelivery(state, offerId) {
  const d = state.delivery;
  const carry = deliveryCarry(state);
  const idx = carry.findIndex((c) => c.id === offerId);
  if (idx < 0) return fail('车上没有这单');
  const c = carry[idx];
  state.barn[c.itemId] = (state.barn[c.itemId] || 0) + c.qty;
  carry.splice(idx, 1);
  d.carry = carry;
  return ok({ carry, returned: c });
}

/** 一次出车能覆盖的路线：按目的地距离排序、同镇合并为一站 */
export function buildDriveRoute(state) {
  const carry = deliveryCarry(state);
  const stopsMap = new Map();
  for (const c of carry) {
    const destIdx = c.dest === undefined ? 0 : c.dest;
    const dist = c.dist || (DESTINATIONS[destIdx] || DESTINATIONS[0]).dist;
    const destName = c.destName || (DESTINATIONS[destIdx] || DESTINATIONS[0]).name;
    if (!stopsMap.has(dist)) stopsMap.set(dist, { dist, destName, orders: [] });
    stopsMap.get(dist).orders.push(c);
  }
  const stops = [...stopsMap.values()].sort((a, b) => a.dist - b.dist);
  const totalDist = stops.length ? stops[stops.length - 1].dist : 0;
  return { stops, totalDist, vehicle: getActiveVehicle(state) };
}

/** 驾驶送达结算：condition 0–1 货物完好度；timeRatio 0–1 提前到达比例；clean 是否零货损 */
export function completeDeliveryRun(state, opts = {}) {
  const d = state.delivery;
  const carry = deliveryCarry(state);
  if (!carry.length) return fail('没有携带送货包裹');
  const condition = Math.max(0.2, Math.min(1, opts.condition === undefined ? 1 : opts.condition));
  const timeRatio = Math.max(0, Math.min(1, opts.timeRatio || 0));
  const clean = !!opts.clean;
  const veh = getActiveVehicle(state);
  const tipRate = (veh.tipBonus || 0) + (clean ? DRIVE.cleanTipRate : 0) + DRIVE.speedTipMax * timeRatio;
  const condMult = 0.65 + 0.35 * condition;
  let totalCoins = 0;
  let totalXp = 0;
  let totalRep = 0;
  let baseTotal = 0;
  let lastLvl = null;
  let estateUp = null;
  const orders = [];
  for (const c of carry) {
    const base = c.coins;
    const coins = Math.round(base * condMult * (1 + tipRate));
    addCoins(state, coins);
    const xp = Math.round((c.xp || 0) * (1 + 0.1 * timeRatio));
    const lv = addXp(state, xp);
    if (lv?.leveledUp) lastLvl = lv;
    const rep = (c.rep || VILLAGE_REP.deliveryGain || 3) + (clean ? 1 : 0);
    state.village = state.village || { rep: 0 };
    state.village.rep += rep;
    state.stats.deliveries = (state.stats.deliveries || 0) + 1;
    const offer = d.list.find((o) => o.id === c.id);
    if (offer) offer.done = true;
    const eu = addEstate(state, 6);
    if (eu) estateUp = eu;
    orders.push({ id: c.id, itemId: c.itemId, qty: c.qty, destName: c.destName || '', base, coins, xp, rep });
    totalCoins += coins;
    totalXp += xp;
    totalRep += rep;
    baseTotal += base;
  }
  d.carry = [];
  d.runs = (d.runs || 0) + 1;
  state.stats.drives = (state.stats.drives || 0) + 1;
  state.stats.driveHits = (state.stats.driveHits || 0) + Math.max(0, opts.hits | 0);
  return ok({
    orders, count: orders.length, coins: totalCoins, baseCoins: baseTotal, xp: totalXp, rep: totalRep,
    tipRate, condMult, condition, clean, timeRatio, vehicle: veh, levelUp: lastLvl, estateUp,
  });
}

/** 不经过驾驶直接结算（基础价，无小费无扣损；测试/兜底用） */
export function completeDelivery(state) {
  return completeDeliveryRun(state, { condition: 1, timeRatio: 0, clean: false });
}


export function hasPaddyRice(state) {
  return state.plots.some((p) => p.cropId === 'rice' && isPaddyPlot(p.id));
}

// ------------------------------ 信用社 / 贷款 --------------------------------
export function takeLoan(state, productId) {
  const product = LOAN_PRODUCTS.find((p) => p.id === productId);
  if (!product) return fail('没有这个贷款产品');
  const fee = Math.round(product.amount * product.feeRate);
  addCoins(state, product.amount);
  state.loans.totalBorrowed = (state.loans.totalBorrowed || 0) + product.amount;
  const target = getNextUnpaidInstallment(state);
  let dueDay;
  if (target) {
    target.amount += product.amount + fee;
    dueDay = target.dueDay;
  } else {
    dueDay = state.day + 7;
    state.loans.installments.push({
      id: 'inst' + Date.now(),
      dueDay,
      amount: product.amount + fee,
      base: product.amount + fee,
      paid: false,
      extended: false,
    });
  }
  state.loans.history.push({ day: state.day, type: 'borrow', name: product.name, amount: product.amount, fee });
  return ok({ product, fee, dueDay, total: product.amount + fee });
}

export function repayLoan(state, amount) {
  const target = getNextUnpaidInstallment(state);
  if (!target) return fail('没有待还的欠款');
  const pay = Math.min(amount, target.amount, state.coins);
  if (pay <= 0) return fail('金币不够');
  state.coins -= pay;
  target.amount -= pay;
  state.loans.totalPaid = (state.loans.totalPaid || 0) + pay;
  let paidOff = false;
  if (target.amount <= 0) {
    target.amount = 0;
    target.paid = true;
    target.paidDay = state.day;
    paidOff = true;
  }
  state.loans.history.push({ day: state.day, type: 'repay', amount: pay, installmentId: target.id });
  const allPaid = !getNextUnpaidInstallment(state);
  let challengeCompleted = false;
  if (allPaid && state.mode === 'challenge' && !state.flags.challengeWon) {
    state.flags.challengeWon = true;
    challengeCompleted = true;
  }
  return ok({
    paid: pay, installment: target, paidOff, allPaid, challengeCompleted,
  });
}

export function extendInstallment(state, instId) {
  const inst = state.loans.installments.find((i) => i.id === instId);
  if (!inst || inst.paid) return fail('这笔还款已经结清了');
  if (inst.extended && state.mode !== 'cozy') return fail('这一期已经展期过了');
  const fee = Math.round(inst.amount * EXTEND_FEE_RATE);
  inst.amount += fee;
  inst.dueDay += EXTEND_DAYS;
  inst.extended = true;
  state.loans.history.push({ day: state.day, type: 'extend', fee, newDueDay: inst.dueDay });
  return ok({ fee, dueDay: inst.dueDay, amount: inst.amount });
}

export function settleDueReminder(state) {
  return getNextUnpaidInstallment(state);
}

export function totalDebtOf(state) {
  return getTotalDebt(state);
}

// ------------------------------ 过夜 / 下一天 ---------------------------------
export function advanceDay(state) {
  const prevWeather = state.weather;
  const oldDay = state.day;
  state.day += 1;
  state.stats.daysPlayed = (state.stats.daysPlayed || 0) + 1;

  const rainyNight = prevWeather === 'rainy';
  const useSprinkler = hasTool(state, 'sprinkler');
  const useGreenhouse = hasTool(state, 'greenhouse');
  let maturedCrops = 0;
  let grownCrops = 0;
  let autoWatered = 0;
  for (const plot of state.plots) {
    if (!plot.cropId) continue;
    const crop = CROPS[plot.cropId];
    if (!crop) continue;
    const wasReady = plot.growth >= crop.days;
    if (!wasReady) {
      if (useSprinkler && !plot.watered) {
        plot.watered = true;
        autoWatered += 1;
      }
      const inc = 1 + (plot.watered ? 1 : 0) + (rainyNight ? 1 : 0) + (useGreenhouse ? 1 : 0);
      plot.growth = Math.min(crop.days, plot.growth + inc);
      grownCrops += 1;
      if (plot.growth >= crop.days) maturedCrops += 1;
    }
    plot.watered = false;
  }

  const paddyRice = hasPaddyRice(state);
  let maturedFish = 0;
  const maxSlots = pondSlotCount(state);
  for (let i = 0; i < maxSlots; i++) {
    const slot = state.pond.slots[i];
    if (!slot) continue;
    const fish = FISH[slot.fishId];
    if (!fish) continue;
    if (slot.growth < fish.days) {
      slot.growth = Math.min(fish.days, slot.growth + 1 + (rainyNight ? 1 : 0) + (paddyRice ? 1 : 0));
      if (slot.growth >= fish.days) maturedFish += 1;
    }
  }

  state.weather = weatherForDay(state.day);
  state.orders = generateOrdersFor(state);
  state.daily = {
    day: state.day,
    tasks: DAILY_TASKS.map((t) => ({ id: t.id, progress: 0, claimed: false })),
    fishCasts: 0,
    expeditionsLeft: GAME.dailyExpeditions + (state.level >= 8 ? 1 : 0),
  };
  state.delivery = state.delivery || { day: state.day, list: [], carry: [] };
  const carryBack = deliveryCarry(state);
  let returnedCarry = 0;
  if (carryBack.length) {
    for (const c of carryBack) {
      state.barn[c.itemId] = (state.barn[c.itemId] || 0) + c.qty;
      returnedCarry += 1;
    }
    state.delivery.carry = [];
  }
  state.delivery.day = state.day;
  state.delivery.list = generateDeliveriesFor(state);
  state.casino.todayDay = state.day;
  state.casino.todayNet = 0;
  resetCasinoTables(state);

  let safetyNet = 0;
  if (state.coins < SAFETY_NET_THRESHOLD) {
    safetyNet = SAFETY_NET_COINS;
    addCoins(state, safetyNet);
  }

  return ok({
    oldDay,
    newDay: state.day,
    weather: state.weather,
    weatherInfo: WEATHERS[state.weather],
    maturedCrops,
    maturedFish,
    grownCrops,
    autoWatered,
    greenhouse: useGreenhouse,
    returnedCarry,
    safetyNet,
    paddyRice,
    dueToday: getNextUnpaidInstallment(state),
  });
}

// 新手提示/上下文
export function tutorialHint(state) {
  if (deliveryCarry(state).length) return '货已装车！到村口牌坊或三轮车旁按 A，开车去送货';
  if (state.day === 1) {
    const ready = state.plots.find((p) => p.cropId && p.growth >= CROPS[p.cropId].days);
    if (ready) return '走到冒星星的田块旁，按 A 收获';
    if (!state.orders.some((o) => o.done)) return '村道边的公告栏可以接订单，交单更赚钱';
  }
  if (state.coins < 30) return '金币不多了：去公告栏交订单，或到村口棋牌室碰碰运气……';
  const baitTotal = (state.pond.baits?.worm || 0) + (state.pond.baits?.corn || 0) + (state.pond.baits?.shrimp || 0);
  if (state.daily.fishCasts < GAME.dailyFishCasts && baitTotal > 0) return '去鱼塘木栈道按 A 钓鱼：蓄力抛竿、辨真假口、按住收线';
  if ((state.daily.expeditionsLeft || 0) > 0) return '村西北角可以上后山远征，输了也不亏';
  return '田边木牌可看农田总览；村西农机店能买农机和车；累了回老屋睡觉';
}
