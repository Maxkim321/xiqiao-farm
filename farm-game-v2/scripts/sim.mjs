// 数值模拟：一个“认真种田但不碰赌场”的玩家能否在 21 天还清 3000？
// node scripts/sim.mjs
import * as A from '../src/core/actions.js';
import { newGame, getNextUnpaidInstallment, getDueToday, getLevelInfo, pondSlots } from '../src/core/state.js';
import { CROPS, FISH, GAME } from '../src/core/data.js';

const mode = process.argv[2] || 'farmer';

function bestCropFor(state, plot) {
  // 选择 (利润/天) 最高的可负担作物；有种子库存优先用库存
  const options = Object.values(CROPS).filter((c) => !c.rare && c.unlockLevel <= state.level);
  const effDays = (c) => Math.max(1, Math.ceil(c.days / 2)); // 每天浇水：成长 +2/夜
  const score = (c) => (c.sell * c.yield - (c.seedCost || 0)) / effDays(c);
  const affordable = options.filter((c) => (state.seeds[c.id] || 0) > 0 || state.coins >= c.seedCost);
  if (!affordable.length) return null;
  affordable.sort((a, b) => score(b) - score(a));
  return affordable[0];
}

function bestFishFor(state) {
  const options = Object.values(FISH).filter((f) => (state.fry?.[f.id] || 0) > 0 || (f.fryCost > 0 && state.coins >= f.fryCost));
  if (!options.length) return null;
  const score = (f) => (f.sell * GAME.fishPerPondHarvest - (f.fryCost || 0)) / f.days;
  options.sort((a, b) => score(b) - score(a));
  return options[0];
}

function playDay(state, log, strategy) {
  const s = state;
  // 1) 收获
  for (const plot of [...s.plots]) {
    if (!plot.cropId) continue;
    const crop = CROPS[plot.cropId];
    if (plot.growth >= crop.days) A.harvestPlot(s, plot.id);
  }
  // 2) 鱼塘收鱼
  for (let i = 0; i < pondSlots(s.level); i++) {
    const slot = s.pond.slots[i];
    if (slot && slot.growth >= FISH[slot.fishId].days) A.harvestPond(s, i);
  }
  // 3) 远征（不赌博；认真玩家打满）
  if (strategy !== 'lazy') {
    for (let k = 0; k < GAME.dailyExpeditions; k++) {
      if ((s.daily.expeditionsLeft || 0) <= 0) break;
      const bento = A.canBringBento(s) && A.countCropUnitsPublic(s) >= 6;
      A.runExpedition(s, { withBento: bento });
    }
  }
  // 4) 交订单
  for (const order of s.orders) {
    if (!order.done && A.orderHasItems(s, order)) A.deliverOrder(s, order.id);
  }
  // 5) 卖光剩余库存（留一点作物做便当？简单起见全卖）
  if (A.barnTotalValue(s) > 0) A.sellAll(s);
  // 6) 浇水 + 补种
  A.waterAll(s);
  for (const plot of s.plots) {
    if (plot.cropId) continue;
    const crop = bestCropFor(s, plot);
    if (!crop) continue;
    // 留一点钱应急：如果买完种子金币 < 10 且该种子要花钱，则跳过
    const cost = (s.seeds[crop.id] || 0) > 0 ? 0 : crop.seedCost;
    if (cost > 0 && s.coins - cost < 5) continue;
    A.plantCrop(s, plot.id, crop.id);
  }
  // 7) 放鱼苗（有钱才放，留 15 金币买种子）
  for (let i = 0; i < pondSlots(s.level); i++) {
    if (s.pond.slots[i]) continue;
    const fish = bestFishFor(s);
    if (!fish) break;
    const cost = (s.fry?.[fish.id] || 0) > 0 ? 0 : fish.fryCost;
    if (cost > 0 && s.coins - cost < 15) break;
    A.placeFry(s, fish.id);
  }
  // 8) 签到/任务奖励
  A.claimSignIn(s);
  for (const t of s.daily.tasks) {
    const def = { harvest: 4, water: 3, order: 1, fish: 1, expedition: 1 };
    // task target
    const taskDef = s.daily.tasks.find((x) => x.id === t.id);
    if (t.progress >= (t.id === 'harvest' ? 4 : t.id === 'water' ? 3 : 1) && !t.claimed) A.claimDailyTask(s, t.id);
  }
  // 9) 扩建（如果钱够，且不会挪用马上要还的钱）
  const nextExp = A.getNextExpansion(s);
  if (nextExp && nextExp.levelOk && s.coins >= nextExp.cost + 40) {
    const up = getNextUnpaidInstallment(s);
    const daysToDue = up ? up.dueDay - s.day : 99;
    // 承包期内只做小额扩建（300/800）；1800 的南坡新田是还清贷款后的长期投资
    if (nextExp.cost <= 1000 && (daysToDue > 3 || s.coins >= nextExp.cost + up.amount + 40)) {
      A.expandFarm(s);
    }
  }
  // 10) 还当天到期款
  const due = getDueToday(s);
  let paid = false;
  if (due) {
    if (s.coins >= due.amount) {
      const res = A.repayLoan(s, due.amount);
      paid = res.ok;
    }
  }
  if (log) {
    log.push(`D${s.day} end: coins=${s.coins} lv=${s.level} xp=${s.xp} plots=${s.plots.length} estate=${s.estate.pts}pts/${s.estate.tier} barnVal=${A.barnTotalValue(s)} due=${due ? due.amount + (paid ? '✓' : '✗') : '-'}`);
  }
  return { paid: due ? paid : null };
}

function runOne(strategy) {
  const s = newGame('challenge');
  const log = [];
  for (let day = 1; day <= 21; day++) {
    playDay(s, log, strategy);
    if (s.flags.gameOver) break;
    const dueNow = getDueToday(s);
    if (dueNow) {
      log.push(`  !! 第 ${s.day} 天未还清（应还 ${dueNow.amount}，金币 ${s.coins}）→ 违约`);
      return { ok: false, day: s.day, coins: s.coins, xp: s.xp, level: s.level, log };
    }
    const res = A.advanceDay(s);
  }
  return { ok: s.flags.challengeWon, day: s.day, coins: s.coins, xp: s.xp, level: s.level, log };
}

console.log(`=== 认真种田策略（mode=${mode}）===`);
for (let i = 0; i < 3; i++) {
  const r = runOne(mode);
  console.log(`run${i + 1}: ok=${r.ok} endDay=${r.day} coins=${r.coins} lv=${r.level} xp=${r.xp}`);
  if (i === 0) console.log(r.log.join('\n'));
}

// 统计 200 次
let ok = 0, failDays = {};
for (let i = 0; i < 300; i++) {
  const r = runOne(mode);
  if (r.ok) ok++;
  else failDays[r.day] = (failDays[r.day] || 0) + 1;
}
console.log(`\n300 次模拟：通关 ${ok}（${(ok / 3).toFixed(1)}%），失败日分布`, failDays);
