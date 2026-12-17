// ---------------------------------------------------------------------------
// 河边地笼（渔网）与黑市电鱼（v2.6；v2.7 电鱼改为实操小游戏，核心只负责开局与结算）
//  - 地笼：河边 3 个点位；不放饵/蚯蚓/玉米/虾米 可下网，睡一觉次日前收网
//  - 电鱼：黑市买「电鱼机 + 电瓶」，下河进入实操小游戏（v2.7），结束后结算
// 表现层在 ui/world.js（河边网）与 ui/panels_core.js（河边渔具面板）
// ---------------------------------------------------------------------------
import { RIVER_NETS, ELECTRO, FISH, BAITS } from './data.js';
import { createRng } from './rng.js';
import { ok, fail, addXp, discover } from './ledger.js';

export function netSpotDef(spotId) {
  return RIVER_NETS.spots.find((s) => s.id === spotId) || null;
}

export function ensureGear(state) {
  state.riverNets ||= {};
  state.electro ||= { owned: false, batteries: 0 };
  if (typeof state.electro.owned !== 'boolean') state.electro.owned = !!state.electro.owned;
  state.electro.batteries = Math.max(0, state.electro.batteries | 0);
  return state;
}

/** 地笼状态：empty（空位）/ soaking（已下网等明早）/ ready（可以收网） */
export function netStatus(state, spotId) {
  const entry = state.riverNets?.[spotId];
  if (!entry) return { state: 'empty', baitId: null, readyDay: null };
  const ready = state.day >= (entry.readyDay || 0);
  return {
    state: ready ? 'ready' : 'soaking',
    baitId: entry.baitId || 'none',
    baitName: baitLabel(entry.baitId).name,
    setDay: entry.setDay,
    readyDay: entry.readyDay,
  };
}

export function baitLabel(baitId) {
  if (!baitId || baitId === 'none') return { id: 'none', name: '空笼', short: '空笼' };
  return BAITS[baitId] || { id: 'none', name: '空笼', short: '空笼' };
}

/** 已成熟待收的地笼 id 列表 */
export function readyNetIds(state) {
  const out = [];
  for (const sp of RIVER_NETS.spots) {
    if (netStatus(state, sp.id).state === 'ready') out.push(sp.id);
  }
  return out;
}

/**
 * 下网：spotId + baitId（'none' 或 worm/corn/shrimp）
 * 不放饵也能下（空笼只抓 1 条小鱼）；放饵消耗 1 份对应饵料。
 */
export function setRiverNet(state, spotId, baitId = 'none') {
  ensureGear(state);
  const spot = netSpotDef(spotId);
  if (!spot) return fail('这里不能下地笼');
  if (state.riverNets[spotId]) return fail(`${spot.name}已经放着地笼了，明早来收吧`);
  const bid = baitId || 'none';
  if (bid !== 'none') {
    if (!BAITS[bid]) return fail('没有这种饵料');
    if ((state.pond.baits?.[bid] || 0) < 1) return fail(`${BAITS[bid].name}不够了，回鱼塘做一点吧`);
    state.pond.baits[bid] -= 1;
  }
  state.riverNets[spotId] = {
    setDay: state.day,
    readyDay: state.day + (RIVER_NETS.readyDays || 1),
    baitId: bid,
  };
  state.stats.netsSet = (state.stats.netsSet || 0) + 1;
  return ok({
    spotId, spotName: spot.name, baitId: bid,
    baitName: baitLabel(bid).name, readyDay: state.day + (RIVER_NETS.readyDays || 1),
  });
}

/** 收网：隔天早上后可用；渔获直接进仓库并解锁图鉴 */
export function collectRiverNet(state, spotId) {
  ensureGear(state);
  const spot = netSpotDef(spotId);
  if (!spot) return fail('这里没有地笼');
  const entry = state.riverNets[spotId];
  if (!entry) return fail('这里还没下网');
  if (state.day < entry.readyDay) {
    return fail(`地笼才刚下，第 ${entry.readyDay} 天早上再来收`);
  }
  const cfg = RIVER_NETS.tables[entry.baitId] || RIVER_NETS.tables.none;
  const rng = createRng();
  const count = rng.int(cfg.min, cfg.max);
  const pool = Object.values(FISH).filter((f) => (cfg.weights[f.id] || 0) > 0);
  const map = new Map();
  const firsts = [];
  let xp = 0;
  for (let i = 0; i < count; i++) {
    const fish = rng.weighted(pool, (f) => cfg.weights[f.id] || 0);
    state.barn[fish.id] = (state.barn[fish.id] || 0) + 1;
    if (discover(state, 'fish', fish.id, 1)) firsts.push(fish.name);
    xp += Math.round(fish.sell * 0.1) + 2;
    const cur = map.get(fish.id) || { fishId: fish.id, name: fish.name, qty: 0, sell: fish.sell };
    cur.qty += 1;
    map.set(fish.id, cur);
  }
  xp += 4; // 收网基础经验
  const catches = [...map.values()];
  delete state.riverNets[spotId];
  state.stats.netsCollected = (state.stats.netsCollected || 0) + 1;
  state.stats.netFish = (state.stats.netFish || 0) + count;
  const xpInfo = addXp(state, xp);
  return ok({
    spotId, spotName: spot.name, baitId: entry.baitId || 'none',
    baitName: baitLabel(entry.baitId).name,
    catches, total: count, xp, xpInfo, firsts,
  });
}

// ------------------------------ 黑市电鱼 --------------------------------------
export function electroInfo(state) {
  ensureGear(state);
  const e = state.electro;
  return {
    owned: !!e.owned,
    batteries: e.batteries || 0,
    maxBatteries: ELECTRO.maxBatteries,
    canElectro: !!e.owned && (e.batteries || 0) > 0,
    sessionTime: ELECTRO.sessionTime,
  };
}

export function buyElectroMachine(state) {
  ensureGear(state);
  if (state.electro.owned) return fail('已经有一台电鱼机了');
  if (state.coins < ELECTRO.machinePrice) return fail(`金币不够（需要 ${ELECTRO.machinePrice} 金）`);
  state.coins -= ELECTRO.machinePrice;
  state.electro.owned = true;
  state.stats.electroBought = (state.stats.electroBought || 0) + 1;
  return ok({ owned: true, cost: ELECTRO.machinePrice });
}

export function buyElectroBattery(state, qty = 1) {
  ensureGear(state);
  if (!state.electro.owned) return fail('先去黑市买电鱼机，再配电瓶');
  const room = ELECTRO.maxBatteries - (state.electro.batteries || 0);
  if (room <= 0) return fail(`电瓶带不下了（最多 ${ELECTRO.maxBatteries} 节）`);
  const n = Math.max(1, Math.min(room, qty | 0));
  const cost = ELECTRO.batteryPrice * n;
  if (state.coins < cost) return fail(`金币不够（需要 ${cost} 金）`);
  state.coins -= cost;
  state.electro.batteries += n;
  state.stats.electroBatteries = (state.stats.electroBatteries || 0) + n;
  return ok({ added: n, cost, batteries: state.electro.batteries });
}

/**
 * 开始一次「下河电鱼」小游戏：校验电鱼机与电瓶，扣 1 节电瓶并累计使用次数。
 * 具体电到多少鱼/是否翻车由小游戏过程决定，结束后调用 finishElectro 结算。
 */
export function beginElectro(state) {
  ensureGear(state);
  const e = state.electro;
  if (!e.owned) return fail('还没有电鱼机，黑市有卖（过桥往南）');
  if ((e.batteries || 0) < 1) return fail('没有电瓶了，去黑市买几节电瓶');
  e.batteries -= 1;
  state.stats.electroUses = (state.stats.electroUses || 0) + 1;
  return ok({
    duration: ELECTRO.sessionTime,
    batteriesLeft: e.batteries,
    loadRate: ELECTRO.loadRate,
    loadDecay: ELECTRO.loadDecay,
    fieldRadius: ELECTRO.fieldRadius,
    fieldLoadBonus: ELECTRO.fieldLoadBonus,
    moveSpeed: ELECTRO.moveSpeed,
    safeX: ELECTRO.safeX,
    surgeTimes: ELECTRO.surgeTimes,
    surgeWarn: ELECTRO.surgeWarn,
    fishMax: ELECTRO.fishMax,
    spawnMin: ELECTRO.spawnMin,
    spawnMax: ELECTRO.spawnMax,
    weights: ELECTRO.weights,
    fishNeed: ELECTRO.fishNeed,
  });
}

/**
 * 结算「下河电鱼」：
 *  - disaster=true（负荷拉满触电 / 急流冲走）：损失 30% 金币（至少 50）、村誉 -3、剩余电瓶全丢，本次渔获作废
 *  - 正常上岸（时间到 / 收手上岸）：catches 形如 [{ fishId, qty }] 或 fishId 列表，直接入仓并解锁图鉴
 */
export function finishElectro(state, { catches = [], disaster = false } = {}) {
  ensureGear(state);
  const e = state.electro;
  if (disaster) {
    const batteriesLost = e.batteries || 0;
    e.batteries = 0;
    const coinsLost = Math.min(state.coins || 0, Math.max(ELECTRO.coinLossMin, Math.floor((state.coins || 0) * ELECTRO.coinLossRate)));
    if (coinsLost > 0) state.coins -= coinsLost;
    const repBefore = state.village?.rep || 0;
    const repLost = Math.min(repBefore, ELECTRO.repLoss);
    if (state.village) state.village.rep = repBefore - repLost;
    state.stats.electroDisasters = (state.stats.electroDisasters || 0) + 1;
    return ok({
      disaster: true, coinsLost, repLost, batteriesLost,
      batteriesLeft: 0, catches: [], total: 0, xp: 0,
    });
  }
  const counts = new Map();
  for (const entry of Array.isArray(catches) ? catches : []) {
    const id = typeof entry === 'string' ? entry : entry && entry.fishId;
    const qty = (typeof entry === 'object' && entry && entry.qty) ? Math.max(1, entry.qty | 0) : 1;
    if (!id || !FISH[id]) continue;
    counts.set(id, (counts.get(id) || 0) + qty);
  }
  const map = [];
  const firsts = [];
  let xp = 0;
  let total = 0;
  for (const [id, qty] of counts) {
    const fish = FISH[id];
    state.barn[id] = (state.barn[id] || 0) + qty;
    if (discover(state, 'fish', id, qty)) firsts.push(fish.name);
    xp += (Math.round(fish.sell * 0.1) + 1) * qty;
    total += qty;
    map.push({ fishId: id, name: fish.name, qty, sell: fish.sell });
  }
  state.stats.electroFish = (state.stats.electroFish || 0) + total;
  const xpInfo = total > 0 ? addXp(state, xp) : { leveledUp: false, level: state.level, unlocked: [] };
  return ok({
    disaster: false, catches: map, total, xp, xpInfo, firsts,
    batteriesLeft: e.batteries || 0,
  });
}
