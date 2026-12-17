// ---------------------------------------------------------------------------
// 核心经济小工具：结果约定 ok/fail、金币、经验、图鉴发现
// 被 actions / npcs / loot 等核心模块共用，避免模块间循环依赖
// ---------------------------------------------------------------------------
import { LEVELS } from './data.js';
import { levelInfoForXp } from './state.js';

export const ok = (data = {}) => ({ ok: true, ...data });
export const fail = (msg) => ({ ok: false, msg });

export function addCoins(state, amount) {
  state.coins = Math.max(0, state.coins + amount);
  if (amount > 0) state.stats.coinsEarned = (state.stats.coinsEarned || 0) + amount;
  return state.coins;
}

export function addXp(state, amount) {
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

/** 图鉴发现：第一次返回 true */
export function discover(state, kind, id, qty = 1) {
  state.codex = state.codex || {};
  const cat = (state.codex[kind] ||= {});
  if (!cat[id]?.discovered) {
    cat[id] = { discovered: true, count: qty };
    return true;
  }
  cat[id].count = (cat[id].count || 0) + qty;
  return false;
}
