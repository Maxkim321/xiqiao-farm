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
  LEVELS,
} from './data.js';
import {
  levelInfoForXp, pondSlots, weatherForDay, generateOrdersFor,
  getNextUnpaidInstallment, getTotalDebt, getActiveCompanion,
} from './state.js';
import { createRng } from './rng.js';

const ok = (data = {}) => ({ ok: true, ...data });
const fail = (msg) => ({ ok: false, msg });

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
  state.stats.planted += 1;
  return ok({ cropId, plotId, usedSeed });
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
  state.barn[crop.id] = (state.barn[crop.id] || 0) + qty;
  const first = discover(state, 'crops', crop.id, qty);
  plot.cropId = null;
  plot.growth = 0;
  plot.watered = false;
  state.stats.harvests += 1;
  bumpTask(state, 'harvest');
  const xpInfo = addXp(state, crop.xp);
  let firstBonus = 0;
  if (first) {
    firstBonus = 15;
    addCoins(state, firstBonus);
  }
  return ok({
    cropId: crop.id, qty, xp: crop.xp, first, firstBonus, levelUp: xpInfo,
  });
}

export function getNextExpansion(state) {
  if (state.expansions >= EXPANSIONS.length) return null;
  const exp = EXPANSIONS[state.expansions];
  return {
    index: state.expansions,
    ...exp,
    canAfford: state.coins >= exp.cost,
    levelOk: state.level >= exp.level,
    nextPlots: GAME.plotsPerExpansion,
  };
}

export function expandFarm(state) {
  const next = getNextExpansion(state);
  if (!next) return fail('土地已经全部扩建完了');
  if (!next.levelOk) return fail(`需要 Lv.${next.level} 才能扩建`);
  if (!next.canAfford) return fail(`金币不够（需要 ${next.cost}）`);
  state.coins -= next.cost;
  const add = GAME.plotsPerExpansion;
  for (let i = 0; i < add; i++) {
    state.plots.push({ id: state.plots.length, cropId: null, growth: 0, watered: false });
  }
  state.expansions += 1;
  return ok({ added: add, cost: next.cost, label: next.label });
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
  addCoins(state, order.coins);
  const xpInfo = addXp(state, order.xp);
  return ok({ order, coins: order.coins, xp: order.xp, levelUp: xpInfo });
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
  return ok({ fishId: fish.id, qty, xp, first, firstBonus, levelUp: xpInfo });
}

export function craftFeed(state) {
  const picks = consumeCheapestCrops(state, 2);
  if (!picks) return fail('作物不够（需要 2 份作物）');
  state.pond.feeds = (state.pond.feeds || 0) + 1;
  return ok({ feeds: state.pond.feeds, used: picks });
}

export function feedPond(state, slotIdx) {
  const slot = state.pond.slots[slotIdx];
  if (!slot) return fail('这个鱼槽是空的');
  const fish = FISH[slot.fishId];
  if (!fish) return fail('这个鱼槽是空的');
  if (slot.growth >= fish.days) return fail('已经长大了，可以收了');
  if ((state.pond.feeds || 0) < 1) return fail('没有饵料了，可以用 2 份作物做饵料');
  state.pond.feeds -= 1;
  slot.growth = Math.min(fish.days, slot.growth + 1);
  return ok({ growth: slot.growth, days: fish.days, slotIdx });
}

export function beginFishing(state) {
  if (state.daily.fishCasts >= GAME.dailyFishCasts) return fail('今天钓累了，明天再来吧');
  if ((state.pond.feeds || 0) < 1) return fail('没有饵料了，可以用 2 份作物做饵料');
  state.pond.feeds -= 1;
  state.daily.fishCasts += 1;
  bumpTask(state, 'fish');
  const rng = createRng();
  const rainy = state.weather === 'rainy';
  const pool = Object.values(FISH).filter((f) => f.weight > 0);
  const picked = rng.weighted(pool, (f) => {
    let w = f.weight;
    if (rainy && f.rarity !== 'common') w *= 1.5;
    return w;
  });
  const raritySpeed = { common: 46, uncommon: 58, rare: 68, legend: 78 };
  return ok({
    fishId: picked.id,
    zone: picked.zone,
    speed: raritySpeed[picked.rarity] || 50,
    castsLeft: GAME.dailyFishCasts - state.daily.fishCasts,
  });
}

/** 钓鱼成功：把鱼放进仓库、图鉴、加经验 */
export function completeFishing(state, fishId) {
  const fish = FISH[fishId];
  if (!fish) return fail('没有这种鱼');
  state.barn[fish.id] = (state.barn[fish.id] || 0) + 1;
  const first = discover(state, 'fish', fish.id, 1);
  state.stats.fishCaught += 1;
  const xp = Math.round(fish.sell * 0.12) + 2;
  const xpInfo = addXp(state, xp);
  let firstBonus = 0;
  if (first) {
    firstBonus = 15;
    addCoins(state, firstBonus);
  }
  return ok({ fishId: fish.id, first, firstBonus, xp, levelUp: xpInfo });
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

  return ok({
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
  if (reward.feed) state.pond.feeds = (state.pond.feeds || 0) + reward.feed;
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
  let maturedCrops = 0;
  let grownCrops = 0;
  for (const plot of state.plots) {
    if (!plot.cropId) continue;
    const crop = CROPS[plot.cropId];
    if (!crop) continue;
    const wasReady = plot.growth >= crop.days;
    if (!wasReady) {
      const inc = 1 + (plot.watered ? 1 : 0) + (rainyNight ? 1 : 0);
      plot.growth = Math.min(crop.days, plot.growth + inc);
      grownCrops += 1;
      if (plot.growth >= crop.days) maturedCrops += 1;
    }
    plot.watered = false;
  }

  let maturedFish = 0;
  const maxSlots = pondSlotCount(state);
  for (let i = 0; i < maxSlots; i++) {
    const slot = state.pond.slots[i];
    if (!slot) continue;
    const fish = FISH[slot.fishId];
    if (!fish) continue;
    if (slot.growth < fish.days) {
      slot.growth = Math.min(fish.days, slot.growth + 1 + (rainyNight ? 1 : 0));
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
  state.casino.todayDay = state.day;
  state.casino.todayNet = 0;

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
    safetyNet,
    dueToday: getNextUnpaidInstallment(state),
  });
}

// 新手提示/上下文
export function tutorialHint(state) {
  if (state.day === 1) {
    const ready = state.plots.find((p) => p.cropId && p.growth >= CROPS[p.cropId].days);
    if (ready) return '点那块冒星星的萝卜地，把它收下来！';
    if (!state.orders.some((o) => o.done)) return '去「订单」看看有没有能交的单子，交单更赚钱。';
  }
  if (state.coins < 30) return '金币不多了：卖点库存、交订单，或者去村口棋牌室碰碰手气……';
  if (state.daily.fishCasts < GAME.dailyFishCasts && state.pond.feeds > 0) return '鱼塘边可以钓鱼，记得带饵料。';
  if ((state.daily.expeditionsLeft || 0) > 0) return '后山还有远征次数，输了也不亏，去转转？';
  return '点击空地播种、点成熟作物收获；忙完了就点「收工」睡觉。';
}
