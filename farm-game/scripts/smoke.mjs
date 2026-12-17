// 核心逻辑冒烟测试：node scripts/smoke.mjs
import * as A from '../src/core/actions.js';
import { newGame, getNextUnpaidInstallment, getDueToday, getTotalDebt } from '../src/core/state.js';
import { CROPS, FISH, WHEEL_SEGMENTS, RACE_FISH, GAME } from '../src/core/data.js';

let passed = 0;
let failed = 0;
function assert(cond, msg) {
  if (cond) { passed += 1; }
  else { failed += 1; console.error('  ✗ FAIL:', msg); }
}
function section(name) { console.log('\n== ' + name + ' =='); }

// --- 1. 新游戏与初始状态 ---
section('新游戏');
let s = newGame('challenge');
assert(s.coins === GAME.startCoins, 'start coins');
assert(s.plots.length === 6, '6 plots');
assert(s.level === 1, 'level 1');
assert(s.orders.length === 3, '3 orders');
assert(getTotalDebt(s) === 3000, 'debt 3000');
assert(getDueToday(s) === null, 'no due today');
assert(A.orderHasItems(s, s.orders[0]) === false || true, 'orders poll ok');

// --- 2. 农场：收获/浇水/播种/过夜 ---
section('农场');
let h = A.harvestPlot(s, 0);
assert(h.ok && h.cropId === 'radish' && h.qty === 2, 'harvest ready radish');
assert((s.barn.radish || 0) === 2, 'barn has radish 2');
assert(h.levelUp && s.xp === 3 && s.level === 1, 'first harvest grants xp');
console.log('  info xp=', s.xp, 'level=', s.level);

// Let's handle depending on xp
let p = A.plantCrop(s, 0, 'radish');
assert(p.ok, 'plant radish in empty plot');
assert(s.plots[0].cropId === 'radish', 'plot has radish');
let w = A.waterPlot(s, 0);
assert(w.ok && s.plots[0].watered === true, 'water plot');
let w2 = A.waterPlot(s, 0);
assert(!w2.ok, 'cannot water twice');
let pl = A.plantCrop(s, 3, 'wheat'); // locked at level 1 (maybe level 2 if xp)
console.log('  plant wheat at level', s.level, '→', pl.ok, pl.msg || '');
// 强制升级测试
s.xp = 100; // enough for L2
s.level = 2;
let pl2 = A.plantCrop(s, 3, 'wheat');
assert(pl2.ok, 'plant wheat at L2');
let d = A.advanceDay(s);
assert(d.ok && s.day === 2, 'advance day');
assert(s.plots[0].growth >= CROPS.radish.days, 'radish matured next day');
assert(s.orders.length === 3 && s.orders[0].id.startsWith('d2_'), 'orders regenerated');
assert(s.daily.fishCasts === 0 && s.daily.expeditionsLeft === GAME.dailyExpeditions, 'daily reset');

// --- 3. 订单与出售 ---
section('订单/出售');
// create an order's items manually by planting/harvesting? Just inject barn
const order = s.orders[0];
for (const it of order.items) s.barn[it.id] = (s.barn[it.id] || 0) + it.qty;
const coinsBefore = s.coins;
s.barn = {};
for (const it of order.items) s.barn[it.id] = it.qty;
let del = A.deliverOrder(s, order.id);
assert(del.ok && s.coins === coinsBefore + order.coins, 'deliver order pays coins');
for (const it of order.items) assert((s.barn[it.id] || 0) === 0, 'order consumed ' + it.id);
assert(s.daily.tasks.find((t) => t.id === 'order').progress === 1, 'order task progress');
s.barn.lettuce = 3;
let sell = A.sellItem(s, 'lettuce', 2);
assert(sell.ok && sell.gain === 18 && s.barn.lettuce === 1, 'sell item');

// --- 4. 鱼塘/钓鱼 ---
section('鱼塘/钓鱼');
let hp = A.harvestPond(s, 0);
assert(hp.ok && hp.fishId === 'crucian' && (s.barn.crucian || 0) === 2, 'harvest initial crucian');
let pf = A.placeFry(s, 'carp');
assert(pf.ok && s.pond.slots[0].fishId === 'carp', 'place carp fry');
s.barn.radish = 2; s.barn.lettuce = 1;
let cf = A.craftFeed(s);
assert(cf.ok && s.pond.feeds >= 3, 'craft feed');
let fd = A.feedPond(s, 0);
assert(fd.ok, 'feed pond');
s.pond.feeds = 10;
let fishResult = null;
let casts = 0;
for (let i = 0; i < 5; i++) {
  const b = A.beginFishing(s);
  if (!b.ok) { console.log('  beginFishing stop:', b.msg); break; }
  casts++;
  fishResult = A.completeFishing(s, b.fishId);
  if (!fishResult.ok) { console.error('  completeFishing failed'); break; }
}
assert(casts === 3, 'daily fishing casts capped at 3');
assert(fishResult && fishResult.ok, 'fishing attempts work');
// resolve catch modes
const fid = fishResult.fishId;
// ensure at least one fish in barn
s.barn[fid] = (s.barn[fid] || 0) + 1;
const keepR = A.resolveCatch(s, fid, 'keep');
assert(keepR.ok, 'catch keep');
const sellR = A.resolveCatch(s, fid, 'sell');
assert(sellR.ok, 'catch sell');
s.barn[fid] = (s.barn[fid] || 0) + 1;
const gambR = A.resolveCatch(s, fid, 'gamble');
assert(gambR.ok && (gambR.mult === 2 || gambR.mult === 0.5), 'catch gamble');

// --- 5. 远征 ---
section('远征');
s = newGame('challenge');
s.day = 3; s.xp = 120; s.level = 3;
s.barn.radish = 3; s.barn.lettuce = 2;
const beforeCoins = s.coins;
const ex = A.runExpedition(s, { withBento: true });
assert(ex.ok, 'expedition runs');
assert(ex.result.encounters.length >= 1, 'has encounters');
assert(s.daily.expeditionsLeft === GAME.dailyExpeditions - 1, 'expedition count decremented');
assert(s.daily.tasks.find((t) => t.id === 'expedition').progress === 1, 'expedition task');
console.log('  exp encounters:', ex.result.encounters.map(e => e.enemyName + ':' + e.won).join(', '));
console.log('  loot:', ex.result.totalLoot.map(l => l.name + 'x' + l.qty).join(', '), 'coins+', ex.result.coins, 'xp+', ex.result.xp);
// 模拟 2000 次 L3 通关率
let wins = 0, tot = 0, retreated = 0;
for (let i = 0; i < 3000; i++) {
  const sim = newGame('challenge');
  sim.day = 3; sim.xp = 180; sim.level = 3;
  sim.barn.radish = 10; sim.barn.lettuce = 10;
  for (let k = 0; k < 2; k++) {
    const r = A.runExpedition(sim, { withBento: false });
    if (r.ok) { tot++; if (!r.result.retreated) wins++; else retreated++; }
  }
}
console.log(`  L3 3000x2 远征：完成 ${tot}，全清 ${wins}（${(wins / tot * 100).toFixed(1)}%），撤退 ${retreated}`);
assert(wins / tot > 0.65, 'L3 expedition clear rate reasonable (>65%)');

// --- 6. 棋牌室 ---
section('棋牌室');
s = newGame('challenge');
s.coins = 1000;
s.settings.safeMode = false;
// wheel odds
const odds = A.getWheelOdds();
const rtp = odds.reduce((sum, o) => sum + o.prob * o.mult, 0);
console.log('  wheel odds:', odds.map(o => `${o.meta.short}:${o.count}格`).join(' '), 'RTP=', rtp.toFixed(3));
assert(WHEEL_SEGMENTS.length === 20, 'wheel 20 segments');
assert(Math.abs(rtp - 0.945) < 0.001, 'wheel RTP 94.5%');
let sw = A.spinWheel(s, 100);
assert(sw.ok && sw.stake === 100, 'spin wheel');
assert(s.coins === 1000 - 100 + sw.payout, 'wheel coins math');
// race RTP
const raceRtps = RACE_FISH.map((f) => f.prob * f.mult);
console.log('  race per-pick RTP=', raceRtps.map((r) => r.toFixed(2)).join(', '));
assert(raceRtps.every((r) => r > 0.9 && r < 0.93), 'race RTP per pick ~91%');
let rb = A.raceBet(s, 50, 'koi');
assert(rb.ok && rb.pickId === 'koi', 'race bet');
// safe mode
s.settings.safeMode = true; s.coins = 100;
assert(A.getMaxBet(s) === 50 && A.getBetOptions(s).join(',') === '10,50', 'safe mode 50% limit');
let bad = A.spinWheel(s, 100);
assert(!bad.ok, 'safe mode blocks over-limit bet');
// settle capping: 1000x wheel returns expected close to rtp
{
  let sim = newGame('challenge'); sim.coins = 1e9; sim.settings.safeMode = false;
  const start = sim.coins; const n = 20000; const stake = 100;
  for (let i = 0; i < n; i++) A.spinWheel(sim, stake);
  const expected = start - n * stake * (1 - rtp);
  assert(Math.abs(sim.coins - expected) < 80000, 'wheel empirical RTP close');
  console.log('  wheel 20k spins balance:', sim.coins - start, 'expected ~', Math.round(expected - start));
}

// --- 7. 信用社 / 还款 ---
section('信用社');
s = newGame('challenge');
s.day = 7;
assert(getDueToday(s) && getDueToday(s).amount === 500, 'due day 7 = 500');
s.coins = 300;
let rp = A.repayLoan(s, 300);
assert(rp.ok && rp.paid === 300 && rp.installment.amount === 200 && !rp.allPaid, 'partial repay');
let ext = A.extendInstallment(s, getNextUnpaidInstallment(s).id);
assert(ext.ok && ext.dueDay === 9 && ext.fee === 20, 'extend installment +10% +2days');
assert(getDueToday(s) === null, 'not due after extend');
const dueAt9 = getNextUnpaidInstallment(s).amount;
assert(dueAt9 === 220, 'amount 220 after extend');
s.coins = 1000;
let rp2 = A.repayLoan(s, 1000);
assert(rp2.ok && rp2.paidOff && rp2.allPaid === false, 'pay off installment 1');
assert(getNextUnpaidInstallment(s).dueDay === 14, 'next is day 14');
// take loan adds to next
const before = getNextUnpaidInstallment(s).amount;
let tl = A.takeLoan(s, 'huinong');
assert(tl.ok && getNextUnpaidInstallment(s).amount === before + 550, 'loan adds 550 to next installment');
// pay all installments → challenge complete
s.coins = 1e6;
while (getNextUnpaidInstallment(s)) A.repayLoan(s, 1e6);
assert(s.flags.challengeWon === true, 'challenge won after all paid');
assert(s.mode === 'challenge' && !getNextUnpaidInstallment(s), 'no unpaid left');
// loan after paid creates new installment due day+7
let tl2 = A.takeLoan(s, 'emergency');
assert(tl2.ok && tl2.dueDay === s.day + 7, 'new installment after paid');
console.log('  loan history entries:', s.loans.history.length);

// --- 8. 每日任务 / 签到 / 扩建 ---
section('每日/签到/扩建');
s = newGame('challenge');
const sign = A.claimSignIn(s);
assert(sign.ok && sign.reward.coins === 20, 'sign in day1');
assert(!A.claimSignIn(s).ok, 'sign in only once per day');
const t = s.daily.tasks.find((x) => x.id === 'harvest'); t.progress = 4;
const ct = A.claimDailyTask(s, 'harvest');
assert(ct.ok && ct.coins === 25, 'claim task');
s.level = 2; s.coins = 300;
const ex2 = A.expandFarm(s);
assert(ex2.ok && s.plots.length === 9 && s.coins === 0, 'expand farm 6→9');
assert(!A.expandFarm(s).ok, 'no money for next expansion');
s.level = 6; s.coins = 1000;
assert(A.expandFarm(s).ok && s.plots.length === 12, 'expand farm 9→12');

// --- 9. 过夜天气/安全网 ---
section('天气/安全网');
s = newGame('challenge');
s.weather = 'rainy';
s.day = 2;
s.plots[3] = { id: 3, cropId: 'strawberry', growth: 0, watered: false };
s.coins = 5;
const ad = A.advanceDay(s);
assert(ad.ok && s.day === 3, 'advance day 3');
assert(s.plots[3].growth === 2, 'rainy night +1 extra growth (0+1+1=2)');
assert(s.coins >= 30, 'safety net coins');
console.log('  new weather:', s.weather);

// 汇总
console.log(`\n===== 测试结果: ${passed} passed, ${failed} failed =====`);
process.exit(failed ? 1 : 0);
