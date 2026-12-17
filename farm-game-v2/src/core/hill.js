// ---------------------------------------------------------------------------
// 后山 · 亲自上山（实操模式）核心逻辑
// 与自动远征（actions.runExpedition）共用：敌人池、掉落表（loot.js）、便当、每日次数
// UI 在 ui/hill.js；这里只负责「开局生成 3 只敌人」「结束时结算战利品」
// ---------------------------------------------------------------------------
import { REGIONS, ENEMIES } from './data.js';
import { createRng } from './rng.js';
import { ok, fail, addCoins, addXp, discover } from './ledger.js';
import { rollEnemyLoot } from './loot.js';
import { playerBattleStats, consumeCheapestCrops, bumpTask, addEstate } from './actions.js';

/** 开局：扣除今日次数/便当，生成 3 只遭遇敌人与玩家战斗属性 */
export function startHillRun(state, { withBento = false } = {}) {
  if ((state.daily.expeditionsLeft || 0) <= 0) return fail('今天上山的次数用完了，明天再来');
  if (withBento) {
    if (!consumeCheapestCrops(state, 2)) return fail('作物不够做便当（需要 2 份作物）');
  }
  state.daily.expeditionsLeft -= 1;
  state.stats.expeditions = (state.stats.expeditions || 0) + 1;
  bumpTask(state, 'expedition');

  const region = REGIONS.backhill;
  const rng = createRng();
  const player = playerBattleStats(state, withBento);
  const enemyIds = Object.keys(region.weights);
  const enemies = [];
  for (let i = 0; i < region.encounters; i++) {
    let enemyId;
    if (i === region.encounters - 1 && rng.chance(region.eliteChance)) enemyId = region.eliteId;
    else enemyId = rng.weighted(enemyIds, (id) => region.weights[id] || 0);
    const enemy = ENEMIES[enemyId];
    enemies.push({ enemyId, elite: enemyId === region.eliteId, name: enemy.name, hp: enemy.hp, atk: enemy.atk, def: enemy.def, xp: enemy.xp });
  }
  return ok({
    plan: {
      enemies, hpMax: player.hpMax, hp: player.hpMax, atk: player.atk, def: player.def,
      companion: player.companion, withBento,
    },
  });
}

/**
 * 结算实操结果：
 *  - defeated：已击败的敌人 id 列表（按顺序）
 *  - 通关（三只全打败）金币/经验 +10%；中途撤退/倒下保留已得掉落
 *  - 返回与自动远征相同结构的 result，可直接复用「后山远征 · 归来」结果面板
 */
export function settleHillRun(state, {
  plan = null, defeated = [], hpLeft = 0, hpMax = 0, withBento = false,
  retreated = false, currentEnemyId = null, currentElite = false,
} = {}) {
  const region = REGIONS.backhill;
  const rng = createRng();
  const windy = state.weather === 'windy';
  const encountersOut = [];
  const totalLoot = [];
  let coinsTotal = 0;
  let xpTotal = 0;
  let companionUnlocked = null;

  for (const enemyId of defeated) {
    const enemy = ENEMIES[enemyId];
    if (!enemy) continue;
    const isFirstSeen = discover(state, 'enemies', enemy.id);
    const drop = rollEnemyLoot(state, enemy, rng, { windy });
    coinsTotal += drop.coins;
    if (drop.companionUnlocked) companionUnlocked = drop.companionUnlocked;
    xpTotal += enemy.xp;
    for (const l of drop.loot) {
      const ex = totalLoot.find((x) => x.name === l.name);
      if (ex) ex.qty += l.qty;
      else totalLoot.push({ ...l });
    }
    encountersOut.push({
      enemyId, enemyName: enemy.name, won: true, rounds: 0,
      log: [{ text: `你挥起锄头，把${enemy.name}赶跑了！` }],
      loot: drop.loot, elite: enemyId === region.eliteId, firstSeen: isFirstSeen,
    });
  }

  const allDefeated = !!(plan && plan.enemies && defeated.length >= plan.enemies.length);
  const isRetreat = retreated || !allDefeated;
  if (isRetreat) {
    const enemyId = currentEnemyId || (plan?.enemies?.[defeated.length]?.enemyId) || 'slime';
    const enemy = ENEMIES[enemyId];
    encountersOut.push({
      enemyId, enemyName: enemy.name, won: false, rounds: 0,
      log: [{ text: `被${enemy.name}逼退，你抱着战利品先下山了（已拿到的不会丢）` }],
      loot: [], elite: !!currentElite, firstSeen: false,
    });
  }

  // 亲手通关奖励（+10% 金币与经验）
  const manualBonus = region.manualBonus || 0;
  const bonusCoins = allDefeated && !isRetreat ? Math.round(coinsTotal * manualBonus) : 0;
  const bonusXp = allDefeated && !isRetreat ? Math.round(xpTotal * manualBonus) : 0;
  coinsTotal += bonusCoins;
  xpTotal += bonusXp;

  if (coinsTotal > 0) addCoins(state, coinsTotal);
  const xpInfo = xpTotal > 0 ? addXp(state, xpTotal) : { leveledUp: false, level: state.level, unlocked: [] };
  const estateUp = addEstate(state, allDefeated && !isRetreat ? 4 : 2);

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
      retreated: isRetreat,
      withBento,
      companionUnlocked,
      hpLeft: Math.max(0, Math.round(hpLeft)),
      hpMax: hpMax || 1,
      manual: true,
      manualBonus: bonusCoins > 0 || bonusXp > 0 ? manualBonus : 0,
      manualBonusCoins: bonusCoins,
      manualBonusXp: bonusXp,
    },
  });
}
