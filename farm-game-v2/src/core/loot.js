// ---------------------------------------------------------------------------
// 敌人掉落共享逻辑：自动远征（actions.runExpedition）与亲自上山（hill）共用
// 修改 ENEMIES[*].drops 后两处自动生效
// ---------------------------------------------------------------------------
import { CROPS, FISH, MATERIALS, COMPANIONS } from './data.js';
import { discover } from './ledger.js';

/**
 * 结算一只敌人的掉落并写入 state（种子/仓库/鱼苗/伙伴）
 * @returns {{ loot: Array, coins: number, companionUnlocked: string|null }}
 */
export function rollEnemyLoot(state, enemy, rng, { windy = false } = {}) {
  const loot = [];
  let coins = 0;
  let companionUnlocked = null;
  for (const drop of enemy.drops) {
    if (!rng.chance(drop.chance)) continue;
    if (drop.type === 'coins') {
      let n = rng.int(drop.min, drop.max);
      if (windy) n = Math.round(n * 1.25);
      coins += n;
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
        coins += 20;
        loot.push({ kind: 'coins', name: '金币', qty: 20 });
      }
    }
  }
  return { loot, coins, companionUnlocked };
}
