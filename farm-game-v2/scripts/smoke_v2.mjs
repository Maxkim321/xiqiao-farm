// v2.7 核心逻辑冒烟测试：node scripts/smoke_v2.mjs
// 用固定种子接管 Math.random，保证每次运行的断言数/结果完全一致
import * as A from '../src/core/actions.js';
import * as N from '../src/core/npcs.js';
import * as Hcore from '../src/core/hill.js';
import * as Gcore from '../src/core/gunfight.js';
import * as Net from '../src/core/nets.js';
import {
  newGame, getNextUnpaidInstallment, getDueToday, getTotalDebt, isPaddyPlot,
  generateDeliveriesFor, estateInfo, getActiveVehicle, deliveryCarry, migrateState,
} from '../src/core/state.js';
import {
  CROPS, FISH, ITEMS, BAITS, RECIPES, GAME, BLACKJACK, VILLAGE_REP, solarTermForDay,
  SICBO_BETS, BACCARAT_BETS, TOOLS, VEHICLES, ESTATE_TIERS, DESTINATIONS, DRIVE,
  WHEEL_SEGMENTS, WHEEL_META, MERCHANT_STOCK, BLACK_MARKET, NPC_DEFS, HILL_COMBAT, ENEMIES, REGIONS,
  GUNS, GUN_ORDER, GUNFIGHT, CHANGELOG, ELECTRO, RIVER_NETS,
} from '../src/core/data.js';
import {
  drawPlayingCard, bjHand, bjCardValue, playBaccaratRound, sicboWin,
} from '../src/core/cards.js';
import { mulberry32, hashString } from '../src/core/rng.js';

Math.random = mulberry32(hashString('xiqiao-smoke-v2.1'));

let passed = 0;
let failed = 0;
function assert(cond, msg) {
  if (cond) passed += 1;
  else { failed += 1; console.error('  ✗ FAIL:', msg); }
}
function section(name) { console.log('\n== ' + name + ' =='); }

// ---------- 1. 新游戏 ----------
section('新游戏');
let s = newGame('challenge');
assert(s.coins === 100 && s.level === 1, 'start coins/level');
assert(s.plots.length === 6, '6 plots');
assert(s.seeds.rice === 2, 'starts with rice seeds');
assert(s.pond.baits.worm === 4 && s.pond.baits.corn === 1, 'starts with baits');
assert(s.delivery.list.length === 2, '2 daily delivery offers');
assert(Array.isArray(s.delivery.carry) && s.delivery.carry.length === 0, 'delivery carry is empty array');
assert(s.delivery.list.every((o) => DESTINATIONS[o.dest] && o.dist === DESTINATIONS[o.dest].dist), 'delivery offers have destination + distance');
assert(s.village.rep === 0, 'rep 0');
assert(s.player && s.player.x === 400 && s.player.y === 368, 'player spawn');
assert(isPaddyPlot(3) && isPaddyPlot(4) && isPaddyPlot(5) && !isPaddyPlot(0), 'paddy plots 3,4,5');
assert(!isPaddyPlot(12) && !isPaddyPlot(19), 'new south-field plots are dry land');
assert(getTotalDebt(s) === 3000, 'debt 3000');
assert(solarTermForDay(1).name === '春分' && solarTermForDay(8).name === '谷雨' && solarTermForDay(15).name === '小满' && solarTermForDay(22).name === '春分', 'solar term cycle');
assert(s.orders.length === 3, '3 orders');
assert(s.tools.sprinkler === false && s.tools.harvester === false && s.tools.seeder === false && s.tools.greenhouse === false, 'tools default off');
assert(s.vehicles.owned.length === 1 && s.vehicles.owned[0] === 'trike' && s.vehicles.active === 'trike', 'default trike');
assert(s.estate.pts === 0 && s.estate.tier === 0, 'estate starts 0');
assert(s.settings.bgm === true, 'bgm on by default');
assert(s.settings.bgmVolume === 0.45, 'bgm volume default 0.45');
assert(s.settings.joyMode === 'dynamic' && s.settings.controlScale === 1 && s.settings.mirrorControls === false, 'v2.5 control settings defaults (dynamic joystick / standard size / default layout)');
assert(s.casino.sicbo && s.casino.sicbo.total === 0 && s.casino.baccarat, 'new casino tables present');
assert(estateInfo(s).tier.name === '小农户', 'estate tier name');

// ---------- 2. 收获 + 节气/轮作加成 ----------
section('收获/节气/轮作');
let h = A.harvestPlot(s, 0);
assert(h.ok && h.cropId === 'radish' && h.qty === 2, 'harvest ready radish');
assert(h.bonusCoins === 2, 'solar term +15% bonus on radish (2*7*0.15=2)');
assert(s.coins === 100 + 15 + 2, 'coins: first bonus + term bonus');
assert(s.plots[0].lastFamily === 'root', 'plot0 lastFamily root');
assert(s.estate.pts === 1, 'harvest adds 1 estate point');
let p = A.plantCrop(s, 0, 'lettuce');
assert(p.ok && p.rotationBonus === true, 'rotation bonus when family changes');
s.plots[0].growth = CROPS.lettuce.days;
s.plots[0].watered = false;
const cBefore = s.coins;
let h2 = A.harvestPlot(s, 0);
assert(h2.ok && h2.qty === 3, 'harvest lettuce');
assert(h2.bonuses.some((b) => b.startsWith('节气')), 'in-season lettuce bonus');
assert(h2.bonuses.some((b) => b.startsWith('轮作')), 'rotation bonus applied');
assert(s.coins === cBefore + h2.bonusCoins + h2.firstBonus, 'bonus coins added (incl. first discovery)');

// ---------- 3. 稻鱼共生 & 水田限制 ----------
section('稻鱼共生/水田限制');
s = newGame('challenge');
assert(!A.plantCrop(s, 3, 'radish').ok, 'paddy rejects radish');
assert(!A.plantCrop(s, 4, 'lettuce').ok, 'paddy rejects lettuce');
assert(!A.plantCrop(s, 0, 'rice').ok, 'dry plot rejects rice');
assert(!A.plantCrop(s, 0, 'cloudrice').ok, 'dry plot rejects cloudrice');
s.seeds.cloudrice = 1;
assert(A.plantCrop(s, 5, 'cloudrice').ok, 'paddy accepts cloudrice');
s.plots[5] = { id: 5, cropId: 'cloudrice', growth: 0, watered: false, lastFamily: null, lastCropId: null, rotationBonus: false };
s.plots[5].cropId = null; s.plots[5].growth = 0;
p = A.plantCrop(s, 3, 'rice');
assert(p.ok && s.plots[3].cropId === 'rice', 'plant rice on paddy');
assert(A.plantCrop(s, 4, 'rice').ok, 'paddy accepts rice too');
s.pond.slots[0] = { fishId: 'carp', growth: 0 }; // carp 2 天
const adv = A.advanceDay(s);
assert(adv.ok && adv.paddyRice === true, 'paddy rice detected overnight');
assert(s.plots[3].growth === 1, 'rice growth base 1 (not watered)');
assert(s.plots[4].growth === 1, 'second rice growth base 1');
assert(s.pond.slots[0].growth === 2, 'pond fish +1 extra day due to rice-fish symbiosis');
s.plots[3].growth = CROPS.rice.days;
const rh = A.harvestPlot(s, 3);
assert(rh.ok && rh.cropId === 'rice' && rh.qty === 4 && rh.paddyRice === true, 'harvest paddy rice');
assert(s.plots[3].lastCropId === 'rice' && s.plots[3].lastFamily === 'grain', 'harvest records lastCropId/family');

// ---------- 4. 饵料 / 加工 ----------
section('饵料/加工');
s = newGame('challenge');
s.barn = { radish: 4, wheat: 3, crucian: 2, carp: 1 };
assert(A.canCraftBait(s, 'worm') && A.canCraftBait(s, 'corn') && A.canCraftBait(s, 'shrimp'), 'can craft all baits');
let cb = A.craftBait(s, 'worm');
assert(cb.ok && (s.pond.baits.worm === 5), 'craft worm bait (+1 from 4)');
assert((s.barn.radish || 0) + (s.barn.wheat || 0) === 5, '2 crops consumed');
cb = A.craftBait(s, 'corn');
assert(cb.ok && s.pond.baits.corn === 2 && s.barn.wheat === 1, 'craft corn bait consumes 2 wheat');
cb = A.craftBait(s, 'shrimp');
assert(cb.ok && s.pond.baits.shrimp === 1, 'craft shrimp bait consumes 1 fish');
s.barn = { wheat: 2, strawberry: 3, crucian: 2, rice: 3 };
let cr = A.craftRecipe(s, 'flour');
assert(cr.ok && s.barn.flour === 1 && !s.barn.wheat, 'craft flour');
assert(s.estate.pts === 2, 'crafting adds 2 estate points');
cr = A.craftRecipe(s, 'jam');
assert(cr.ok && s.barn.jam === 1 && !s.barn.strawberry, 'craft jam');
cr = A.craftRecipe(s, 'dried_fish');
assert(cr.ok && s.barn.dried_fish === 1 && !s.barn.crucian, 'craft dried fish');
cr = A.craftRecipe(s, 'rice_cake');
assert(cr.ok && s.barn.rice_cake === 1 && !s.barn.rice, 'craft rice cake');
assert(!A.craftRecipe(s, 'flour').ok, 'cannot craft without materials');

// ---------- 5. 送货 / 村誉 / 驾驶结算 ----------
section('送货/村誉/驾驶结算');
s = newGame('challenge');
const offer = s.delivery.list[0];
s.barn[offer.itemId] = offer.qty;
const c0 = s.coins;
const ad = A.acceptDelivery(s, offer.id);
assert(ad.ok && deliveryCarry(s).length === 1 && deliveryCarry(s)[0].id === offer.id, 'accept delivery');
assert((s.barn[offer.itemId] || 0) === 0, 'delivery goods deducted');
assert(!A.acceptDelivery(s, s.delivery.list[1].id).ok, 'trike cargo cap 1 blocks second order');
const cd = A.completeDelivery(s);
assert(cd.ok && s.coins === c0 + offer.coins, 'trike base delivery pays offer.coins');
assert(s.village.rep === offer.rep, 'delivery adds rep');
assert(deliveryCarry(s).length === 0, 'carry cleared');
assert(s.delivery.list.find((o) => o.id === offer.id).done === true, 'offer marked done');
// 多单：买小货车后能接两单，路线按目的地合并/排序
s = newGame('challenge');
s.coins = 5000; s.level = 8; s.xp = 4800; s.settings.safeMode = false;
assert(A.buyVehicle(s, 'truck').ok, 'buy truck');
assert(A.getDeliveryCargoCap(s) === 2, 'truck cargo cap 2');
for (const o of s.delivery.list) s.barn[o.itemId] = (s.barn[o.itemId] || 0) + o.qty;
assert(A.acceptDelivery(s, s.delivery.list[0].id).ok && A.acceptDelivery(s, s.delivery.list[1].id).ok, 'truck accepts 2 orders');
const route = A.buildDriveRoute(s);
assert(route.stops.length >= 1 && route.stops.length <= 2 && route.totalDist === Math.max(s.delivery.list[0].dist, s.delivery.list[1].dist), 'drive route merges/sorts stops to farthest dest');
assert(route.stops[route.stops.length - 1].dist === route.totalDist, 'last stop is farthest');
const crun = A.completeDeliveryRun(s, { condition: 0.82, timeRatio: 1, clean: false, hits: 2 });
assert(crun.ok && crun.count === 2, 'completeDeliveryRun settles both orders');
assert(crun.tipRate === Math.round((0.15 + DRIVE.speedTipMax) * 1000) / 1000, 'tip = truck 15% + full speed 15%');
assert(crun.condMult === 0.65 + 0.35 * 0.82, 'condition multiplier 0.65+0.35*cond');
assert(crun.orders.every((o) => o.coins === Math.round(o.base * crun.condMult * (1 + crun.tipRate))), 'per-order coins formula');
assert(crun.coins === crun.orders.reduce((a, o) => a + o.coins, 0), 'total coins = sum');
assert(A.buildDriveRoute(s).stops.length === 0, 'carry cleared after run');
// 零货损 + 车辆小费
s = newGame('challenge'); s.level = 8; s.xp = 4800; s.coins = 9000; s.settings.safeMode = false;
A.buyVehicle(s, 'coldtruck');
const o2 = s.delivery.list[0]; s.barn[o2.itemId] = o2.qty;
A.acceptDelivery(s, o2.id);
const cleanRun = A.completeDeliveryRun(s, { condition: 1, timeRatio: 0, clean: true });
assert(cleanRun.tipRate === 0.30 + DRIVE.cleanTipRate, 'cold truck + clean tip rate = 40%');
assert(cleanRun.rep === o2.rep + 1, 'clean run gives +1 rep per order');
// 卸货退回
s = newGame('challenge'); const o3 = s.delivery.list[0]; s.barn[o3.itemId] = o3.qty;
A.acceptDelivery(s, o3.id);
const un = A.unloadDelivery(s, o3.id);
assert(un.ok && (s.barn[o3.itemId] || 0) === o3.qty && deliveryCarry(s).length === 0, 'unload delivery returns goods');
// 村誉 15+ 订单金币 +10%
s.village.rep = 15;
s.barn[ITEMS.radish.id] = 10;
s.orders = [{ id: 't1', items: [{ kind: 'crop', id: 'radish', qty: 2 }], coins: 100, xp: 10, done: false }];
const c1 = s.coins;
const od = A.deliverOrder(s, 't1');
assert(od.ok && od.coins === 110 && s.coins === c1 + 110 && od.repHigh === true, 'rep>=15 order +10% coins');
assert(s.village.rep === 15 + VILLAGE_REP.orderGain, 'order adds rep');

// ---------- 6. 钓鱼 v2 ----------
section('钓鱼 v2');
s = newGame('challenge');
assert(s.daily.fishCasts === 0, 'fish casts 0');
let cast = A.beginFishingCast(s, { power: 20, baitId: 'worm' });
assert(cast.ok && cast.cast.depth === 0 && cast.cast.depthName === '近岸', 'near cast depth');
assert(s.pond.baits.worm === 3 && s.daily.fishCasts === 1, 'bait & cast consumed');
assert(cast.cast.events.some((e) => e.type === 'real'), 'cast has real bite event');
assert(cast.cast.events.filter((e) => e.type === 'fake').length >= 1 && cast.cast.events[cast.cast.events.length - 1].type === 'real', 'v2.6 cast has fake nibbles before the real bite');
assert(cast.cast.biteWindow > 0 && cast.cast.zone > 0 && cast.cast.speed > 0, 'difficulty params present');
const mid = A.beginFishingCast(s, { power: 50, baitId: 'worm' });
assert(mid.ok && mid.cast.depth === 1, 'mid depth');
const far = A.beginFishingCast(s, { power: 80, baitId: 'worm' });
assert(far.ok && far.cast.depth === 2 && far.cast.depthName === '远水', 'far depth');
const fourth = A.beginFishingCast(s, { power: 50, baitId: 'worm' });
assert(fourth.ok && s.daily.fishCasts === 4, '4th cast allowed');
s.pond.baits.worm = 6;
const fifth = A.beginFishingCast(s, { power: 50, baitId: 'worm' });
const sixth = A.beginFishingCast(s, { power: 50, baitId: 'worm' });
assert(fifth.ok && sixth.ok && s.daily.fishCasts === 6, 'v2.6 unlimited daily casts (5th/6th allowed)');
assert(s.pond.baits.worm === 4, 'casts still consume 1 bait each');
s.pond.baits.worm = 0;
assert(!A.beginFishingCast(s, { power: 50, baitId: 'worm' }).ok, 'no bait fails (bait-limited, not daily limit)');
const s2 = newGame('challenge');
assert(!A.beginFishingCast(s2, { power: 50, baitId: 'shrimp' }).ok, 'no shrimp bait fails');
{
  let rareCount = 0, n = 400;
  for (let i = 0; i < n; i++) {
    const sim = newGame('challenge');
    sim.daily.fishCasts = 0; sim.pond.baits = { worm: 0, corn: 0, shrimp: 999 };
    const r = A.beginFishingCast(sim, { power: 90, baitId: 'shrimp' });
    if (r.ok && (r.cast.rarity === 'rare' || r.cast.rarity === 'legend')) rareCount++;
  }
  console.log(`  远水+虾米 400 次：稀有/传说 ${rareCount} 次（${(rareCount / n * 100).toFixed(1)}%）`);
  assert(rareCount / n > 0.2, 'far water + shrimp boosts rare fish');
}
const cf = A.completeFishing(s, far.cast.fishId, { perfect: true });
assert(cf.ok && cf.perfect === true, 'completeFishing perfect');
assert(s.stats.fishCaught === 1 && s.stats.fishPerfect === 1, 'fish stats');
const fishId2 = far.cast.fishId;
s.barn[fishId2] = (s.barn[fishId2] || 0) + 1;
const g = A.resolveCatch(s, fishId2, 'gamble');
assert(g.ok && (g.mult === 2 || g.mult === 0.5), 'gamble catch still works');

// ---------- 7. 溪桥 21 点（标准规则） ----------
section('溪桥 21 点（标准规则）');
assert(bjHand([{ rank: 'A' }, { rank: 'K' }]).total === 21 && bjHand([{ rank: 'A' }, { rank: 'K' }]).blackjack === true, 'A+K = blackjack 21');
assert(bjHand([{ rank: 'A' }, { rank: 'A' }, { rank: '9' }]).total === 21 && bjHand([{ rank: 'A' }, { rank: 'A' }, { rank: '9' }]).soft === true, 'A+A+9 soft 21');
assert(bjHand([{ rank: 'A' }, { rank: 'A' }, { rank: '9' }, { rank: '5' }]).total === 16, 'Aces flex down to 1');
assert(bjHand([{ rank: '10' }, { rank: '6' }, { rank: '9' }]).bust === true, '10+6+9 bust');
assert(bjHand([{ rank: '10' }, { rank: '6' }, { rank: '5' }]).total === 21 && !bjHand([{ rank: '10' }, { rank: '6' }, { rank: '5' }]).blackjack, '10+6+5 = 21 but not natural');
assert(bjCardValue({ rank: 'K' }) === 10 && bjCardValue({ rank: 'A' }) === 1, 'card values');
s = newGame('challenge'); s.coins = 1000; s.settings.safeMode = false;
let bj = A.bjStart(s, 50);
assert(bj.ok && s.casino.bj.player.length === 2 && s.casino.bj.dealer.length === 2, 'bj deals 2 cards each');
assert([...s.casino.bj.player, ...s.casino.bj.dealer].every((c) => c.rank && c.si >= 0 && c.si <= 3), 'cards are standard deck objects');
if (s.casino.bj.phase === 'player') {
  assert(s.coins === 950, 'bj start deducts stake');
  let hitsOk = true;
  let guard = 15;
  while (guard-- > 0 && s.casino.bj.phase === 'player') {
    const before = bjHand(s.casino.bj.player).total;
    const r = A.bjHit(s);
    if (!r.ok) hitsOk = false;
    if (before >= 21) break;
  }
  assert(hitsOk, 'bj hit ok');
}
assert(s.casino.bj.phase === 'done', 'bj finishes');
assert(['win', 'lose', 'push', 'blackjack'].includes(s.casino.bj.result), 'bj result valid');
const hBJ = s.casino.bj;
if (hBJ.result === 'win' || hBJ.result === 'lose' || hBJ.result === 'push') {
  const pt = bjHand(hBJ.player).total;
  const dt = bjHand(hBJ.dealer).total;
  if (pt <= 21) assert(dt >= BLACKJACK.dealerStand || dt > 21, 'dealer stands 17+ or busts when player stands');
}
// 双倍
s = newGame('challenge'); s.coins = 1000; s.settings.safeMode = false;
let tries = 0;
do { A.bjStart(s, 20); tries++; } while (s.casino.bj.phase !== 'player' && tries < 30);
assert(s.casino.bj.phase === 'player', 'found a non-natural opening hand');
const stakeBefore = s.casino.bj.stake;
const coinsBeforeDouble = s.coins;
const d2 = A.bjDouble(s);
assert(d2.ok && s.casino.bj.phase === 'done' && s.casino.bj.stake === stakeBefore * 2 && s.casino.bj.player.length === 3, 'bj double doubles stake, draws one card, settles');
assert(coinsBeforeDouble - stakeBefore === s.coins - (d2.ok ? s.casino.bj.payout : 0), 'bj double coin accounting');
// 基础策略模拟 RTP
function basicAction(player, dealerUp, canDouble) {
  const hd = bjHand(player);
  const up = bjCardValue(dealerUp);
  const upV = up === 1 ? 11 : up;
  if (hd.soft) {
    const t = hd.total;
    if (t >= 19) return 'stand';
    if (t === 18) { if (canDouble && upV >= 2 && upV <= 6) return 'double'; if (upV >= 9) return 'hit'; return 'stand'; }
    if (canDouble) {
      if ((t === 13 || t === 14) && upV >= 5 && upV <= 6) return 'double';
      if ((t === 15 || t === 16) && upV >= 4 && upV <= 6) return 'double';
      if (t === 17 && upV >= 3 && upV <= 6) return 'double';
    }
    return 'hit';
  }
  const t = hd.total;
  if (t >= 17) return 'stand';
  if (t >= 13) return (upV >= 2 && upV <= 6) ? 'stand' : 'hit';
  if (t === 12) return (upV >= 4 && upV <= 6) ? 'stand' : 'hit';
  if (t === 11) return canDouble ? 'double' : 'hit';
  if (t === 10) return (canDouble && upV <= 9) ? 'double' : 'hit';
  if (t === 9) return (canDouble && upV >= 3 && upV <= 6) ? 'double' : 'hit';
  return 'hit';
}
{
  const sim = newGame('challenge');
  sim.settings.safeMode = false; sim.coins = 1e9;
  const startCoins = sim.coins; const rounds = 40000; const stake = 10;
  for (let i = 0; i < rounds; i++) {
    A.bjStart(sim, stake);
    let guard2 = 12;
    while (guard2-- > 0 && sim.casino.bj.phase === 'player') {
      const hd = sim.casino.bj;
      const canDouble = hd.player.length === 2 && sim.coins >= hd.stake;
      const act = basicAction(hd.player, hd.dealer[0], canDouble);
      if (act === 'hit') A.bjHit(sim);
      else if (act === 'double') A.bjDouble(sim);
      else A.bjStand(sim);
    }
  }
  const rtp = (sim.coins - startCoins) / (rounds * stake) + 1;
  console.log(`  21 点 40000 局（基本策略）回报率约 ${(rtp * 100).toFixed(2)}%`);
  assert(rtp > 0.95 && rtp < 1.03, 'blackjack basic-strategy RTP near fair (~98-100%)');
}

// ---------- 8. 骰宝 ----------
section('骰宝');
{
  const counts = { big: 0, small: 0, odd: 0, even: 0, triple: 0 };
  for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) for (let c = 1; c <= 6; c++) {
    const d = [a, b, c];
    for (const z of Object.keys(counts)) if (sicboWin(d, z)) counts[z] += 1;
  }
  assert(counts.big === 105 && counts.small === 105 && counts.odd === 105 && counts.even === 105 && counts.triple === 6, 'sicbo exact combos 105/105/105/105/6');
  assert(sicboWin([3, 3, 3], 'big') === false && sicboWin([3, 3, 3], 'odd') === false && sicboWin([3, 3, 3], 'triple') === true, 'triple beats big/small/odd/even');
  const bigBet = SICBO_BETS.find((x) => x.id === 'big'); const triBet = SICBO_BETS.find((x) => x.id === 'triple');
  assert(bigBet.mult * 105 / 216 > 0.97 && bigBet.mult * 105 / 216 < 0.975, 'big/small RTP 97.2%');
  assert(triBet.mult * 6 / 216 > 0.94 && triBet.mult * 6 / 216 < 0.95, 'triple RTP 94.4%');
}
s = newGame('challenge'); s.coins = 1000; s.settings.safeMode = false;
assert(!A.sicboRoll(s).ok, 'cannot roll without bet');
assert(A.sicboPlaceBet(s, 'big', 100).ok && A.sicboPlaceBet(s, 'triple', 50).ok, 'place sicbo bets');
assert(s.coins === 850 && s.casino.sicbo.total === 150, 'bets deducted & total tracked');
let sr = A.sicboRoll(s, [4, 5, 6]); // 15 大 单
assert(sr.ok && sr.result.sum === 15 && sr.result.triple === false, 'roll 4-5-6 sum 15');
assert(sr.result.hits.big.win === true && sr.result.hits.big.payout === 200, 'big bet pays 1:1 (200)');
assert(sr.result.hits.triple.win === false && sr.result.payout === 200, 'triple loses on 4-5-6');
assert(s.coins === 850 + 200, 'sicbo payout added to coins');
let after = s.coins;
const nxt = A.sicboNextRound(s);
assert(nxt.ok && s.casino.sicbo.phase === 'idle' && s.casino.sicbo.total === 0, 'next round resets bets');
assert(A.sicboPlaceBet(s, 'triple', 10).ok, 'place triple bet');
assert(s.coins === after - 10, 'triple bet deducted');
sr = A.sicboRoll(s, [3, 3, 3]);
assert(sr.ok && sr.result.triple === true && sr.result.hits.triple.payout === 340, 'triple pays 34x (340 on 10)');
assert(sr.result.hits.big.win === false && sr.result.hits.odd.win === false, 'triple kills big/odd');
assert(s.casino.sicbo.phase === 'done' && !A.sicboPlaceBet(s, 'big', 10).ok, 'cannot place after done');
// 清空退回
s = newGame('challenge'); s.coins = 500;
A.sicboPlaceBet(s, 'small', 50);
const beforeClear = s.coins;
const cl = A.sicboClearBets(s);
assert(cl.ok && cl.refunded === 50 && s.coins === beforeClear + 50 && s.casino.sicbo.total === 0, 'clear refunds bets');
// 押注保护：本局总押注 ≤ 余额 50%
s = newGame('challenge'); s.coins = 500; s.settings.safeMode = true;
assert(A.sicboPlaceBet(s, 'big', 200).ok, '200 bet ok with 500');
assert(!A.sicboPlaceBet(s, 'small', 100).ok, 'total 300 > 250 cap rejected by safe mode');
assert(A.sicboPlaceBet(s, 'small', 50).ok, 'total 250 within cap');

// ---------- 9. 押庄闲（百家乐） ----------
section('押庄闲（百家乐）');
{
  let P = 0, B = 0, T = 0; const N = 60000;
  let countOk = true;
  for (let i = 0; i < N; i++) {
    const r = playBaccaratRound();
    if (r.result === 'player') P++; else if (r.result === 'banker') B++; else T++;
    if (r.pTotal < 0 || r.pTotal > 9 || r.bTotal < 0 || r.bTotal > 9) countOk = false;
    if (r.player.length < 2 || r.player.length > 3 || r.banker.length < 2 || r.banker.length > 3) countOk = false;
  }
  const pP = P / N, pB = B / N, pT = T / N;
  console.log(`  押庄闲 60000 局：闲 ${(pP * 100).toFixed(2)}% · 庄 ${(pB * 100).toFixed(2)}% · 和 ${(pT * 100).toFixed(2)}%`);
  assert(countOk, 'baccarat card counts & totals valid');
  assert(pP > 0.42 && pP < 0.47, 'player win prob ~44.6%');
  assert(pB > 0.43 && pB < 0.48, 'banker win prob ~45.9%');
  assert(pT > 0.075 && pT < 0.115, 'tie prob ~9.5%');
  const rtpPlayer = 2 * pP + pT;
  const rtpBanker = 1.95 * pB + pT;
  const rtpTie = 9 * pT;
  assert(rtpPlayer > 0.97 && rtpPlayer < 1.005, 'player bet RTP ~98.8%');
  assert(rtpBanker > 0.97 && rtpBanker < 1.005, 'banker bet RTP ~98.7% (5% commission)');
  assert(rtpTie > 0.8 && rtpTie < 0.9, 'tie bet RTP ~85.5%');
}
s = newGame('challenge'); s.coins = 1000; s.settings.safeMode = false;
assert(!A.bacStart(s, 100, 'nope').ok, 'invalid bac bet rejected');
let bc = A.bacStart(s, 100, 'player');
assert(bc.ok && s.casino.baccarat.phase === 'done' && s.casino.baccarat.stake === 100, 'baccarat round settles');
if (bc.result.result === 'player') assert(bc.outcome === 'win' && bc.payout === 200 && s.coins === 900 + 200, 'player win pays 1:1');
else if (bc.result.result === 'banker') assert(bc.outcome === 'lose' && bc.payout === 0 && s.coins === 900, 'player bet loses on banker');
else assert(bc.outcome === 'push' && bc.payout === 100 && s.coins === 1000, 'tie pushes player bet');
// 庄赢抽水（用可复现的种子找到一局庄赢）
{
  let found = false;
  for (let i = 0; i < 60 && !found; i++) {
    const sim = newGame('challenge'); sim.coins = 1000; sim.settings.safeMode = false;
    const r = A.bacStart(sim, 100, 'banker');
    if (r.outcome === 'win') {
      assert(r.payout === Math.floor(100 * 1.95) && sim.coins === 900 + 195, 'banker win pays 0.95:1 (195 on 100)');
      found = true;
    }
  }
  assert(found, 'found a banker-win round');
}
// 押和命中 9 倍
{
  let found = false;
  for (let i = 0; i < 400 && !found; i++) {
    const sim = newGame('challenge'); sim.coins = 1000; sim.settings.safeMode = false;
    const r = A.bacStart(sim, 10, 'tie');
    if (r.result.result === 'tie') {
      assert(r.outcome === 'win' && r.payout === 90 && sim.coins === 990 + 90, 'tie bet pays 9x incl. stake');
      found = true;
    }
  }
  assert(found, 'found a tie round');
}

// ---------- 10. 农机店 / 工具 / 车辆 / 庄园评级 ----------
section('农机店/工具/车辆/庄园');
s = newGame('challenge');
s.coins = 20000;
assert(!A.buyTool(s, 'sprinkler').ok, 'level 1 cannot buy sprinkler (needs Lv.3)');
assert(!A.buyVehicle(s, 'truck').ok, 'level 1 cannot buy truck (needs Lv.4)');
s.level = 3; s.xp = 150;
assert(A.buyTool(s, 'sprinkler').ok && A.buyTool(s, 'harvester').ok, 'buy sprinkler + harvester at Lv.3');
assert(!A.buyTool(s, 'sprinkler').ok, 'cannot buy same tool twice');
assert(!A.buyTool(s, 'seeder').ok, 'seeder needs Lv.4');
s.level = 8; s.xp = 4000;
assert(A.buyTool(s, 'seeder').ok && A.buyTool(s, 'greenhouse').ok, 'buy seeder + greenhouse at Lv.8');
assert(A.buyVehicle(s, 'truck').ok && A.buyVehicle(s, 'coldtruck').ok, 'buy truck + cold truck');
assert(s.vehicles.owned.length === 3 && s.vehicles.active === 'coldtruck', 'new vehicle auto-equipped');
assert(!A.buyVehicle(s, 'truck').ok, 'cannot rebuy owned vehicle');
assert(A.selectVehicle(s, 'truck').ok && getActiveVehicle(s).id === 'truck', 'switch active vehicle');
assert(!A.selectVehicle(s, 'nope').ok, 'cannot select unknown vehicle');
assert(getActiveVehicle(s).cargo === 2 && getActiveVehicle(s).villageSpeed === 230, 'truck stats applied');
assert(s.estate.pts === 4 * 15 + 30 * 2, 'tools +15 / vehicles +30 estate points');
assert(estateInfo(s).idx === 0 && estateInfo(s).next.name === '家庭农场', '120 pts not yet tier 1 (needs 350)');
// 庄园升级奖励：从差 1 分开始收获一块
s = newGame('challenge');
s.estate = { pts: ESTATE_TIERS[1].pts - 1, tier: 0 };
const coinsBeforeTier = s.coins;
const ht = A.harvestPlot(s, 0);
assert(ht.ok && ht.estateUp && ht.estateUp.name === '家庭农场', 'estate tier up returned on harvest');
assert(s.estate.tier === 1 && s.coins === coinsBeforeTier + 15 + 2 + ESTATE_TIERS[1].reward, 'tier-up reward coins granted');
// 一键农活
s = newGame('challenge');
s.seeds = { radish: 10, lettuce: 0, rice: 3, cloudrice: 0 };
let hAll = A.harvestAllReady(s);
assert(hAll.ok && hAll.count === 1 && hAll.harvested[0].cropId === 'radish', 'harvestAllReady harvests only ready plot');
assert(s.barn.radish === 2, 'harvestAllReady adds crops to barn');
assert(!A.harvestAllReady(s).ok, 'harvestAllReady fails when nothing ready');
let sowDry = A.sowAll(s, 'radish');
assert(sowDry.ok && sowDry.planted === 1, 'sowAll radish plants the 1 empty dry plot (plot 0) and skips paddies');
assert(sowDry.cost === 0, 'sowAll uses seed stock first');
assert(s.plots[0].cropId === 'radish' && s.plots[2].cropId === 'radish' && s.plots[1].cropId === 'lettuce', 'dry plots planted');
assert(!A.sowAll(s, 'radish').ok, 'sowAll fails when no compatible empty plot');
let sowRice = A.sowAll(s, 'rice');
assert(sowRice.ok && sowRice.planted === 3, 'sowAll rice plants all 3 empty paddies');
assert(s.plots[3].cropId === 'rice' && s.plots[5].cropId === 'rice', 'paddy plots planted with rice');
let sowRadishMore = null;
s.plots[0] = { id: 0, cropId: null, growth: 0, watered: false, lastFamily: null, lastCropId: null, rotationBonus: false };
s.coins = 100000; s.seeds.radish = 0;
sowRadishMore = A.sowAll(s, 'radish');
assert(sowRadishMore.ok && sowRadishMore.planted === 1 && sowRadishMore.cost === CROPS.radish.seedCost, 'sowAll auto-buys seeds when stock empty');

// ---------- 11. 过夜：自动喷灌 / 智能大棚 / 退回 / 重置 ----------
section('过夜与自动化');
s = newGame('challenge');
s.tools.sprinkler = true; s.tools.greenhouse = true;
s.plots[0] = { id: 0, cropId: 'radish', growth: 0, watered: false, lastFamily: null, lastCropId: null, rotationBonus: false }; // 1 天
s.plots[1] = { id: 1, cropId: 'wheat', growth: 0, watered: false, lastFamily: null, lastCropId: null, rotationBonus: false }; // 3 天
s.plots[2] = { id: 2, cropId: null, growth: 0, watered: false, lastFamily: null, lastCropId: null, rotationBonus: false };
s.weather = 'sunny';
const advA = A.advanceDay(s);
assert(advA.autoWatered === 2, 'sprinkler auto-waters both crops');
assert(s.plots[0].growth === 1, 'radish (1 day) matures overnight');
assert(s.plots[1].growth === 3, 'wheat grows 1 base + 1 watered + 1 greenhouse = 3');
assert(s.plots[1].watered === false, 'watered resets after night');
// 没有农机：小麦一晚只长 1
s = newGame('challenge');
s.plots[1] = { id: 1, cropId: 'wheat', growth: 0, watered: false, lastFamily: null, lastCropId: null, rotationBonus: false };
s.weather = 'sunny';
A.advanceDay(s);
assert(s.plots[1].growth === 1, 'plain wheat grows 1/night without tools');
// 送货未出车：过夜退回仓库
s = newGame('challenge');
const off = s.delivery.list[0]; s.barn[off.itemId] = off.qty;
A.acceptDelivery(s, off.id);
const advB = A.advanceDay(s);
assert(advB.returnedCarry === 1 && deliveryCarry(s).length === 0, 'undelivered cargo returned overnight');
assert((s.barn[off.itemId] || 0) === off.qty, 'returned goods back in barn');
// 骰宝未开奖筹码过夜退回 + 牌桌重置
s = newGame('challenge'); s.coins = 500; s.settings.safeMode = true;
A.sicboPlaceBet(s, 'big', 100);
const coinsWithPot = s.coins; // 400
const advC = A.advanceDay(s);
assert(s.coins === coinsWithPot + 100, 'unrolled sicbo bets refunded on new day');
assert(s.casino.sicbo.total === 0 && s.casino.sicbo.phase === 'idle' && s.casino.bj.phase === 'idle' && s.casino.baccarat.phase === 'idle', 'casino tables reset on new day');

// ---------- 12. 土地扩建（南坡新田）与过夜重置 ----------
section('扩建/其他');
s = newGame('challenge');
s.day = 7;
s.coins = 600;
assert(getDueToday(s).amount === 500, 'due day7 = 500');
const rp = A.repayLoan(s, 500);
assert(rp.ok && s.coins === 100 && getNextUnpaidInstallment(s).dueDay === 14, 'repay first installment');
s.level = 8; s.xp = 4000; s.coins = 5000; s.expansions = 2;
s.plots = [];
for (let i = 0; i < 12; i++) s.plots.push({ id: i, cropId: null, growth: 0, watered: false, lastFamily: null, lastCropId: null, rotationBonus: false });
const nextExp = A.getNextExpansion(s);
assert(nextExp && nextExp.add === 8 && nextExp.cost === 1800 && nextExp.label.includes('南坡'), '3rd expansion = 8 south plots');
const ex = A.expandFarm(s);
assert(ex.ok && ex.added === 8 && s.plots.length === 20 && s.expansions === 3, 'expand to 20 plots');
assert(s.plots[19].id === 19 && s.plots[19].cropId === null, 'new plots initialized');
assert(!A.getNextExpansion(s) && !A.expandFarm(s).ok, 'no more expansions after 20 plots');
s.village.rep = 5;
s.pond.baits.worm = 0;
s.day = 1; s.weather = 'sunny';
const adv2 = A.advanceDay(s);
assert(adv2.ok && s.day === 2 && solarTermForDay(s.day).name === '春分', 'day advance works');
assert(s.delivery.list.length === 2 && s.delivery.day === 2, 'delivery regenerated');
s.day = 7; s.weather = 'sunny';
A.advanceDay(s);
assert(s.day === 8 && solarTermForDay(s.day).name === '谷雨', 'day 8 is 谷雨');
s.signIn = { dayIndex: 2, lastClaimDay: 0 };
const baitBefore = s.pond.baits.worm;
const si = A.claimSignIn(s);
assert(si.ok && s.pond.baits.worm === baitBefore + 1, 'sign-in day 3 gives worm bait');

// ---------- 13. 旧存档迁移 ----------
section('旧存档迁移');
{
  const old = newGame('challenge');
  old.day = 5; old.coins = 777;
  // 模拟 v2.0 存档形状
  old.delivery.carry = { id: 'delx', itemId: 'radish', qty: 2, coins: 30, xp: 10, rep: 3 }; // 单包裹
  old.delivery.list = [{ id: 'del5_0', kind: 'crop', itemId: 'radish', qty: 2, coins: 30, xp: 10, rep: 3, done: false }];
  delete old.tools; delete old.vehicles; delete old.estate;
  delete old.merchant; delete old.blackmarket; delete old.blackloan;
  delete old.daily.wheelSpins;
  delete old.casino.sicbo; delete old.casino.baccarat;
  old.casino.dice = { active: false, phase: 'idle' };
  delete old.settings.bgm;
  delete old.settings.bgmVolume;
  old.settings.joyMode = 'weird'; old.settings.controlScale = 2; old.settings.mirrorControls = 'x';
  const mig = migrateState(old);
  assert(Array.isArray(mig.delivery.carry) && mig.delivery.carry.length === 1 && mig.delivery.carry[0].id === 'delx', 'old single carry migrated to array');
  assert(mig.delivery.list[0].dest === 0 && mig.delivery.list[0].destName === DESTINATIONS[0].name, 'old delivery offer gets destination');
  assert(mig.tools && mig.tools.sprinkler === false && mig.tools.greenhouse === false, 'tools defaults added');
  assert(mig.vehicles && mig.vehicles.owned.includes('trike') && mig.vehicles.active === 'trike', 'vehicle defaults added');
  assert(mig.estate && mig.estate.pts === 0 && mig.estate.tier === 0, 'estate defaults added');
  assert(mig.settings.bgm === true, 'bgm setting defaults on');
  assert(mig.settings.bgmVolume === 0.45, 'bgm volume falls back to 0.45 on old saves');
  assert(mig.settings.joyMode === 'dynamic' && mig.settings.controlScale === 1 && mig.settings.mirrorControls === false, 'control settings fall back to safe defaults on old/invalid saves');
  assert(mig.casino.sicbo && mig.casino.sicbo.total === 0 && mig.casino.sicbo.bets.small === 0, 'sicbo state added');
  assert(mig.casino.baccarat && mig.casino.baccarat.phase === 'idle', 'baccarat state added');
  assert(mig.casino.dice === undefined, 'old dice state removed');
  assert(mig.merchant && mig.merchant.day === mig.day && mig.merchant.bought, 'merchant state defaults added');
  assert(mig.blackmarket && mig.blackmarket.day === mig.day && mig.blackmarket.sold, 'blackmarket state defaults added');
  assert(mig.blackloan && mig.blackloan.active === false && mig.blackloan.overdueDays === 0, 'blackloan state defaults added');
  assert(mig.daily.wheelSpins === 0, 'daily wheelSpins default added');
  assert(mig.coins === 777 && mig.day === 5, 'existing progress preserved');
}

// ---------- 14. 村庄来客：行商 / 流动棋牌车 / 鱼群转盘 ----------
section('村庄来客（行商/流动棋牌车/转盘）');
{
  // 排期
  let s0 = newGame('challenge');
  assert(!N.getActiveNpcs(s0).some((n) => n.id === 'merchant'), 'day 1 no merchant');
  assert(N.getActiveNpcs(s0).some((n) => n.id === 'blackMarket'), 'day 1 black market is always there');
  assert(NPC_DEFS.blackMarket.spots[0] === 'outside', 'v2.4 black market moved across the bridge to the outskirts market');
  assert(N.merchantSpotForDay(2) === NPC_DEFS.merchant.spots[0], 'day 2 merchant at first spot');
  assert(N.merchantSpotForDay(3) === NPC_DEFS.merchant.spots[1] && N.merchantSpotForDay(4) === NPC_DEFS.merchant.spots[2], 'merchant rotates spots daily');
  assert(N.merchantSpotForDay(5) === NPC_DEFS.merchant.spots[0], 'merchant spot cycles');
  s0.day = 2;
  assert(N.getActiveNpcs(s0).some((n) => n.id === 'merchant'), 'day 2 merchant arrives');
  assert(!N.getActiveNpcs(s0).some((n) => n.id === 'mobileCasino'), 'day 2 no mobile casino');
  s0.day = 3;
  const npcs3 = N.getActiveNpcs(s0);
  assert(npcs3.some((n) => n.id === 'mobileCasino' && n.spot === 'gate'), 'day 3 mobile casino arrives at gate');
  assert(npcs3.some((n) => n.id === 'merchant' && n.spot === NPC_DEFS.merchant.spots[1]), 'day 3 merchant at house');
  s0.day = 6;
  assert(N.getActiveNpcs(s0).some((n) => n.id === 'mobileCasino' && n.spot === 'plaza'), 'day 6 mobile casino at plaza');
  assert(!N.isMobileCasinoDay(5) && !N.isMobileCasinoDay(7), 'mobile casino only every 3 days');

  // 行商特供
  s0 = newGame('challenge'); s0.coins = 500;
  const offA = N.merchantOffers(s0);
  const offB = N.merchantOffers(s0);
  assert(offA.length === 3 && offA.every((o) => MERCHANT_STOCK.some((m) => m.id === o.id)), 'merchant offers 3 from stock pool');
  assert(offA.map((o) => o.id).join() === offB.map((o) => o.id).join(), 'merchant offers deterministic within the day');
  const first = offA[0];
  const coinsBeforeBuy = s0.coins;
  const buy1 = N.buyMerchantOffer(s0, first.id);
  assert(buy1.ok && s0.coins === coinsBeforeBuy - first.price, 'buy merchant offer deducts coins');
  if (first.kind === 'seed') assert((s0.seeds[first.refId] || 0) >= first.qty, 'merchant seed added');
  else assert((s0.pond.baits[first.refId] || 0) >= first.qty, 'merchant bait added');
  assert(N.merchantOffers(s0).find((o) => o.id === first.id).remaining === first.limit - 1, 'merchant stock decremented');
  let buys = 1;
  while (N.buyMerchantOffer(s0, first.id).ok && buys < 10) buys += 1;
  assert(buys === first.limit, 'merchant offer limited per day');
  assert(!N.buyMerchantOffer(s0, 'nope').ok, 'unknown merchant offer rejected');
  s0.weather = 'sunny'; A.advanceDay(s0);
  const offNext = N.merchantOffers(s0);
  assert(offNext.every((o) => o.remaining === o.limit), 'merchant stock resets on new day');
  s0.coins = 0;
  const failBuy = N.buyMerchantOffer(s0, offNext[0].id);
  assert(!failBuy.ok, 'merchant buy fails when broke');

  // 鱼群转盘：格子分布 / 回报率 / 每日 5 次
  const counts = new Map();
  let sumMult = 0;
  for (const m of WHEEL_SEGMENTS) { counts.set(m, (counts.get(m) || 0) + 1); sumMult += m; }
  assert(WHEEL_SEGMENTS.length === 20, 'wheel has 20 segments');
  assert(counts.get(0) === 2 && counts.get(0.2) === 7 && counts.get(0.5) === 5 && counts.get(1) === 3 && counts.get(2) === 2 && counts.get(8) === 1, 'wheel segment distribution matches meta');
  assert(Math.abs(sumMult / 20 - 0.945) < 1e-9, 'wheel RTP exactly 94.5%');
  assert(WHEEL_META['8'].label === '鱼王', 'wheel meta present');
  const sw = newGame('challenge'); sw.coins = 5000; sw.settings.safeMode = false;
  let okSpins = 0; let lastRes = null;
  for (let i = 0; i < 6; i++) {
    const r = A.spinWheel(sw, 10);
    if (r.ok) { okSpins += 1; lastRes = r; }
    else assert(i === 5 && /明天/.test(r.msg), '6th wheel spin rejected with message');
  }
  assert(okSpins === 5 && sw.daily.wheelSpins === 5 && N.wheelSpinsLeft(sw) === 0, 'wheel limited to 5 spins per day');
  assert(lastRes && ['idx', 'mult', 'payout', 'net'].every((k) => lastRes[k] !== undefined), 'wheel result fields present');
  assert(sw.casino.wheelSpins === 5, 'casino wheelSpins stat tracked');
  sw.weather = 'sunny'; A.advanceDay(sw);
  assert(sw.daily.wheelSpins === 0 && N.wheelSpinsLeft(sw) === 5 && A.spinWheel(sw, 10).ok, 'wheel spins reset on new day');
  const swSafe = newGame('challenge'); swSafe.coins = 1000;
  assert(!A.spinWheel(swSafe, 600).ok, 'wheel respects safe-mode bet cap');
}

// ---------- 15. 黑市 / 黑市借贷 / 讨债人逾期闹事 ----------
section('黑市/黑贷/讨债人');
{
  const s = newGame('challenge'); s.coins = 1000;
  const offers = N.blackMarketOffers(s);
  assert(offers.length === BLACK_MARKET.offersPerDay && offers.length === 2, 'black market has 2 daily offers');
  for (const o of offers) {
    assert(o.price === Math.round(ITEMS[o.id].sell * BLACK_MARKET.sellBonus), 'black market price = +30% of market');
    assert(o.remaining === BLACK_MARKET.sellCapPerItem, 'black market daily cap initialized');
  }
  assert(N.blackMarketOffers(s).map((o) => o.id).join() === offers.map((o) => o.id).join(), 'black market offers deterministic within day');
  const oid = offers[0].id; const price = offers[0].price;
  s.barn[oid] = 8;
  const c0 = s.coins;
  const sold1 = N.blackSellItem(s, oid, 1);
  assert(sold1.ok && sold1.qty === 1 && sold1.coins === price && s.coins === c0 + price, 'black sell 1 pays +30% price');
  assert(s.barn[oid] === 7, 'black sell deducts barn stock');
  const soldAll = N.blackSellItem(s, oid, 99);
  assert(soldAll.ok && soldAll.qty === 4 && soldAll.coins === price * 4, 'black sell all caps at daily remaining');
  assert(s.barn[oid] === 3, 'leftover stock remains after daily cap');
  assert(!N.blackSellItem(s, oid, 1).ok, 'cannot exceed daily black market cap');
  assert(!N.blackSellItem(s, 'not_an_item', 1).ok, 'unknown item rejected');
  const nonOffer = Object.values(CROPS).find((c) => !c.rare && !offers.some((o) => o.id === c.id)).id;
  s.barn[nonOffer] = 3;
  assert(!N.blackSellItem(s, nonOffer, 1).ok, 'items not on today list rejected');
  // 尖货
  const cb = s.coins;
  const g1 = N.blackBuyGoods(s, 'mystery_seeds');
  assert(g1.ok && s.coins === cb - 45 && BLACK_MARKET.mysteryPool.some((m) => m.id === g1.seedId), 'mystery seed bag gives a pool seed');
  assert((s.seeds[g1.seedId] || 0) >= 1, 'mystery seed added to inventory');
  const shrimpBefore = s.pond.baits.shrimp || 0; const cornBefore = s.pond.baits.corn || 0;
  const g2 = N.blackBuyGoods(s, 'shady_bait');
  assert(g2.ok && s.pond.baits.shrimp === shrimpBefore + 2 && s.pond.baits.corn === cornBefore + 2, 'bait pack adds shrimp x2 + corn x2');
  assert(!N.blackBuyGoods(s, 'nope').ok, 'unknown goods rejected');
  s.coins = 0;
  assert(!N.blackBuyGoods(s, 'mystery_seeds').ok, 'goods purchase fails when broke');

  // 黑市借贷 + 逾期
  const b = newGame('challenge'); b.coins = 100; b.village.rep = 10;
  b.plots[2] = { id: 2, cropId: 'wheat', growth: 0, watered: false, lastFamily: null, lastCropId: null, rotationBonus: false };
  assert(!N.blackRepay(b, 100).ok, 'repay without loan fails');
  const br = N.blackBorrow(b, 'small');
  assert(br.ok && b.coins === 400 && b.blackloan.active, 'black borrow small: +300 coins');
  assert(b.blackloan.due === 360 && b.blackloan.dueDay === 4, 'small loan due 360 on day 4 (3 days)');
  assert(!N.blackBorrow(b, 'mid').ok, 'cannot borrow second black loan while active');
  let info = N.getBlackLoanInfo(b);
  assert(info.active && !info.overdue && info.collectorOut === false, 'loan not overdue on day 1');
  A.advanceDay(b);
  assert(N.getActiveNpcs(b).every((n) => n.id !== 'collector'), 'no collector before due day');
  A.advanceDay(b);
  info = N.getBlackLoanInfo(b);
  assert(b.day === 3 && info.daysLeft === 1 && !info.overdue, 'day 3: 1 day left, not overdue');
  A.advanceDay(b);
  info = N.getBlackLoanInfo(b);
  assert(b.day === 4 && info.dueToday && info.collectorOut && !info.overdue, 'due day: collector out but not overdue yet');
  assert(N.getActiveNpcs(b).some((n) => n.id === 'collector' && n.spot === 'farmgate'), 'collector NPC appears at farmgate on due day');
  const coinsBeforeNight = b.coins;
  const adv5 = A.advanceDay(b);
  assert(adv5.blackLoan && adv5.blackLoan.overdueDays === 1, 'first overdue event on night after due day');
  assert(adv5.blackLoan.extra === 30 && b.blackloan.due === 390, 'overdue adds 10% principal (30) to due');
  const expectConf = Math.min(coinsBeforeNight, Math.max(BLACK_MARKET.collectMin, Math.floor(coinsBeforeNight * BLACK_MARKET.collectRate)));
  assert(adv5.blackLoan.confiscated === expectConf && b.coins === coinsBeforeNight - expectConf, 'collector confiscates 15% of coins');
  assert(adv5.blackLoan.repLoss === 2 && b.village.rep === 8, 'overdue night loses 2 village rep');
  if (adv5.blackLoan.trampled) {
    assert(b.plots[2].cropId === null, 'trampled crop is cleared from plot');
    assert(adv5.blackLoan.trampled.plotId === 2 && adv5.blackLoan.trampled.cropName === '小麦', 'trampled event details recorded');
  } else {
    assert(b.plots[2].cropId === 'wheat', 'no trample keeps crop');
  }
  info = N.getBlackLoanInfo(b);
  assert(info.overdue && info.overdueDays === 1 && info.collectorOut, 'loan marked overdue, collector stays');
  const part = N.blackRepay(b, 100);
  assert(part.ok && !part.cleared && part.remaining === 290 && b.blackloan.active && b.blackloan.due === 290, 'partial repay reduces due, loan stays active');
  const adv6 = A.advanceDay(b);
  assert(adv6.blackLoan && adv6.blackLoan.overdueDays === 2 && b.blackloan.due === 320, 'second overdue night stacks +30 and overdueDays=2');
  b.coins += 1000;
  const coinsBeforeClear = b.coins;
  const all = N.blackRepay(b, 100000);
  assert(all.ok && all.cleared && all.paid === 320 && b.coins === coinsBeforeClear - 320, 'full repay clears loan & deducts exact due');
  assert(b.blackloan.active === false && N.getActiveNpcs(b).every((n) => n.id !== 'collector'), 'collector leaves after full repay');
  assert(N.getBlackLoanInfo(b).canBorrow === true, 'can borrow again after clearing');
  // 金币不足时讨债人抢光金币（不低于 0）
  const poor = newGame('challenge'); poor.coins = 10; poor.village.rep = 0;
  N.blackBorrow(poor, 'small');
  A.advanceDay(poor); A.advanceDay(poor); A.advanceDay(poor);
  poor.coins = 5; // 逾期当晚前只剩 5 金币（低于保底 20）
  const poorNight = A.advanceDay(poor);
  assert(poorNight.blackLoan.confiscated === 5, 'collector takes all remaining coins when below minimum');
  assert(poor.coins === 30 && poorNight.safetyNet === 30, 'safety net kicks in after collector leaves you broke');
  assert(poor.blackloan.due === 360 + 30, 'overdue fee still applied even when broke');
  assert(poor.village.rep === 0, 'village rep never goes below 0');
}

// ---------- 16. 后山：亲自上山（实操）核心与快速远征并存 ----------
section('后山实操/快速远征');
{
  const region = REGIONS.backhill;
  const allIds = new Set([...Object.keys(region.weights), region.eliteId]);
  assert([...allIds].every((id) => ENEMIES[id] && HILL_COMBAT[id]), 'every hill enemy has HILL_COMBAT tuning');
  assert(Object.values(HILL_COMBAT).every((c) => c.windup >= 0.55), 'v2.4 hill enemies have readable windups (>= 0.55s)');
  for (const id of allIds) {
    const c = HILL_COMBAT[id];
    assert(c.speed > 0 && c.range > 0 && c.windup > 0 && c.recover > 0 && c.radius > 0, `hill combat params valid for ${id}`);
  }
  let s = newGame('challenge');
  s.barn = { radish: 3, wheat: 2 };
  const leftBefore = s.daily.expeditionsLeft;
  let st = Hcore.startHillRun(s, { withBento: true });
  assert(st.ok && st.plan.enemies.length === region.encounters, 'hill run plans 3 encounters');
  assert(st.plan.enemies.every((e) => ENEMIES[e.enemyId] && e.hp === ENEMIES[e.enemyId].hp && e.atk === ENEMIES[e.enemyId].atk), 'planned enemies use ENEMIES stats');
  assert(s.daily.expeditionsLeft === leftBefore - 1 && s.stats.expeditions >= 1, 'hill run consumes daily expedition and increments stat');
  assert(A.countCropUnitsPublic(s) === 3, 'bento consumed 2 crops');
  assert(st.plan.hpMax > 0 && st.plan.atk > 0 && st.plan.def >= 1, 'player battle plan filled');
  const plain = newGame('challenge');
  const stPlain = Hcore.startHillRun(plain, { withBento: false });
  assert(stPlain.plan.hpMax <= st.plan.hpMax && stPlain.plan.atk <= st.plan.atk, 'bento boosts hill stats');
  let guard = 10;
  while (plain.daily.expeditionsLeft > 0 && guard-- > 0) Hcore.startHillRun(plain, { withBento: false });
  assert(plain.daily.expeditionsLeft === 0 && !Hcore.startHillRun(plain, { withBento: false }).ok, 'hill rejects when daily attempts exhausted');

  s = newGame('challenge'); s.weather = 'sunny'; s.coins = 50; s.barn = {};
  const st2 = Hcore.startHillRun(s, { withBento: false });
  const ids = st2.plan.enemies.map((e) => e.enemyId);
  const xpBefore = s.xp; const coinsStart = s.coins;
  const resWin = Hcore.settleHillRun(s, { plan: st2.plan, defeated: ids, hpLeft: 21, hpMax: st2.plan.hpMax, withBento: false, retreated: false });
  assert(resWin.ok && resWin.result.manual === true && resWin.result.retreated === false, 'manual win settles with manual flag');
  assert(resWin.result.encounters.length === 3 && resWin.result.encounters.every((e) => e.won), '3 won encounters recorded');
  assert(resWin.result.hpLeft === 21 && resWin.result.hpMax === st2.plan.hpMax, 'hp carried to result');
  assert(resWin.result.manualBonusCoins === Math.round((resWin.result.coins - resWin.result.manualBonusCoins) * region.manualBonus), 'manual clear bonus = +10% coins');
  assert(resWin.result.manualBonusXp === Math.round((resWin.result.xp - resWin.result.manualBonusXp) * region.manualBonus), 'manual clear bonus = +10% xp');
  assert(resWin.result.xp > 0 && resWin.result.coins > 0, 'manual win grants coins & xp');
  assert(s.coins === coinsStart + resWin.result.coins && s.xp === xpBefore + resWin.result.xp, 'rewards applied to state');
  assert(resWin.result.totalLoot.some((l) => l.kind === 'coins'), 'loot summary includes coins');
  assert(!resWin.result.companionUnlocked || s.companions.owned[resWin.result.companionUnlocked], 'companion unlock applied if any');

  s = newGame('challenge'); s.weather = 'sunny'; s.coins = 0; s.barn = {}; s.seeds = {};
  const st3 = Hcore.startHillRun(s, { withBento: false });
  const firstId = st3.plan.enemies[0].enemyId;
  const resRet = Hcore.settleHillRun(s, { plan: st3.plan, defeated: [firstId], hpLeft: 0, hpMax: st3.plan.hpMax, retreated: true, currentEnemyId: st3.plan.enemies[1].enemyId });
  assert(resRet.ok && resRet.result.retreated === true, 'retreated flagged');
  assert(resRet.result.encounters.length === 2 && resRet.result.encounters[0].won === true && resRet.result.encounters[1].won === false, 'retreat result has 1 win + 1 retreat entry');
  assert(resRet.result.manualBonusCoins === 0 && resRet.result.manualBonusXp === 0, 'no clear bonus when retreated');
  assert(s.coins >= 0, 'retreat still keeps earned loot');

  s = newGame('challenge');
  const quick = A.runExpedition(s, { withBento: false });
  assert(quick.ok && quick.result.encounters.length >= 1 && typeof quick.result.coins === 'number' && quick.result.manual === undefined, 'quick auto expedition still works with legacy result');
  assert(s.daily.expeditionsLeft === GAME.dailyExpeditions - 1, 'quick expedition consumes one attempt');
  s = newGame('challenge');
  for (let k = 0; k < 10; k++) {
    s.daily.expeditionsLeft = 2;
    const stp = Hcore.startHillRun(s, { withBento: false });
    const rr = Hcore.settleHillRun(s, { plan: stp.plan, defeated: stp.plan.enemies.map((e) => e.enemyId), hpLeft: 5, hpMax: stp.plan.hpMax, retreated: false });
    assert(rr.ok, 'repeated manual settle ok');
  }
  assert(Object.values(s.seeds).reduce((a, b) => a + b, 0) > 0 && s.xp > 0, 'repeated hill runs accumulate seeds and xp');
}

// ---------- 17. 黑市军火 & 村口枪战（v2.3） ----------
section('黑市军火/枪战');
{
  // 买枪 / 换枪 / 买子弹
  const s = newGame('challenge');
  s.coins = 100;
  assert(!N.buyGun(s, 'shotgun').ok, 'cannot buy gun when broke');
  assert(!N.buyGun(s, 'nope').ok, 'unknown gun rejected');
  s.coins = 6000;
  const bg = N.buyGun(s, 'shotgun');
  assert(bg.ok && s.guns.owned.includes('shotgun') && s.guns.active === 'shotgun' && s.coins === 6000 - GUNS.shotgun.price, 'buy shotgun: deducts coins, owns & equips');
  assert(!N.buyGun(s, 'shotgun').ok, 'cannot buy same gun twice');
  assert(N.buyGun(s, 'revolver').ok && s.guns.active === 'revolver', 'new gun auto-equips');
  assert(N.selectGun(s, 'shotgun').ok && s.guns.active === 'shotgun', 'can switch active gun');
  assert(!N.selectGun(s, 'rifle').ok, 'cannot equip unowned gun');
  const ammo0 = s.guns.ammo;
  const cAmmo = s.coins;
  const ba = N.buyAmmo(s, 2);
  assert(ba.ok && s.guns.ammo === ammo0 + GUNFIGHT.ammoPack * 2 && s.coins === cAmmo - GUNFIGHT.ammoPrice * 2, 'buyAmmo adds 10/pack and deducts 50/pack');
  s.coins = 0;
  assert(!N.buyAmmo(s, 1).ok, 'buyAmmo fails when broke');
  assert(GUN_ORDER.length === 3 && GUNS.rifle.dmg > GUNS.revolver.dmg && GUNS.rifle.fireCd < GUNS.shotgun.fireCd, 'gun stats ordered sensibly');

  // 能否开战
  const g = newGame('challenge');
  assert(!Gcore.canStartGunfight(g).ok, 'no gunfight without loan/collector');
  g.blackloan = { active: true, loanId: 'small', principal: 300, due: 360, borrowedDay: 1, dueDay: 1, overdueDays: 0 };
  assert(!Gcore.canStartGunfight(g).ok, 'no gunfight without a gun');
  g.coins = 3000; N.buyGun(g, 'revolver');
  const noAmmo = Gcore.canStartGunfight(g);
  assert(!noAmmo.ok && /子弹/.test(noAmmo.reason), 'no gunfight without ammo');
  N.buyAmmo(g, 1);
  const okG = Gcore.canStartGunfight(g);
  assert(okG.ok && okG.gun.id === 'revolver' && g.guns.ammo === 10, 'gunfight ready with gun + ammo + collector out');

  // 计划：到期日 2 人；逾期 >= 2 天 3 人
  const plan1 = Gcore.makeGunfightPlan(g);
  assert(plan1.ok && plan1.plan.enemies.length === 2 && plan1.plan.enemies[0].boss && plan1.plan.enemies[0].hp === GUNFIGHT.bossHp, 'due-day plan: boss + 1 thug');
  assert(plan1.plan.enemies[1].hp === GUNFIGHT.thugHp && plan1.plan.ammo === 10 && plan1.plan.playerHp === GUNFIGHT.playerHp, 'thug hp / ammo / player hp in plan');
  g.blackloan.overdueDays = 2; g.day = g.blackloan.dueDay + 2;
  const plan2 = Gcore.makeGunfightPlan(g);
  assert(plan2.ok && plan2.plan.enemies.length === 3 && plan2.plan.overdue === true, 'overdue >= 2 days brings an extra thug (3 enemies)');

  // 赢：欠款减半 + 宽限 2 天 + 扣子弹
  g.day = 5; g.coins = 500;
  g.blackloan = { active: true, loanId: 'mid', principal: 800, due: 390, borrowedDay: 1, dueDay: 4, overdueDays: 2 };
  const win = Gcore.resolveGunfight(g, { outcome: 'win', shotsFired: 7 });
  assert(win.ok && win.outcome === 'win', 'gunfight win resolves');
  assert(win.discount === 195 && win.newDue === 195 && g.blackloan.due === 195 && g.blackloan.active === true, 'win halves debt (390 -> 195)');
  assert(g.blackloan.overdueDays === 0 && g.blackloan.dueDay === 7 && win.graceDays === 2, 'win resets overdue and grants 2-day grace');
  assert(win.shotsFired === 7 && g.guns.ammo === 3 && win.ammoLeft === 3, 'win consumes fired ammo');
  assert(g.stats.gunfights === 1 && g.stats.gunfightWins === 1, 'gunfight stats tracked');
  assert(N.getActiveNpcs(g).every((n) => n.id !== 'collector'), 'collector leaves during grace period after losing fight');
  g.day = 7;
  assert(N.getActiveNpcs(g).some((n) => n.id === 'collector'), 'collector returns on new due day');

  // 赢到欠款归零 → 一笔勾销
  const s2 = newGame('challenge'); s2.coins = 5000; N.buyGun(s2, 'revolver'); N.buyAmmo(s2, 1);
  s2.blackloan = { active: true, loanId: 'small', principal: 300, due: 1, borrowedDay: 1, dueDay: 1, overdueDays: 0 };
  const clear = Gcore.resolveGunfight(s2, { outcome: 'win', shotsFired: 4 });
  assert(clear.ok && clear.cleared === true && clear.newDue === 0 && s2.blackloan.active === false, 'win reduced to 0 clears the black loan');
  assert(N.getBlackLoanInfo(s2).canBorrow === true, 'can borrow again after gunfight cleared loan');
  assert(s2.guns.ammo === 6, 'clearing loan also consumes ammo');

  // 输：被抢 10% 金币，欠款不变，扣子弹
  const s3 = newGame('challenge'); s3.coins = 3000; N.buyGun(s3, 'shotgun'); N.buyAmmo(s3, 1); s3.coins = 2000;
  s3.blackloan = { active: true, loanId: 'small', principal: 300, due: 390, borrowedDay: 1, dueDay: 4, overdueDays: 1 };
  s3.day = 5;
  const lose = Gcore.resolveGunfight(s3, { outcome: 'lose', shotsFired: 3 });
  assert(lose.ok && lose.outcome === 'lose', 'gunfight lose resolves');
  assert(lose.coinsLost === 200 && s3.coins === 1800, 'lose costs 10% coins');
  assert(s3.blackloan.due === 390 && s3.blackloan.overdueDays === 1 && s3.blackloan.dueDay === 4, 'lose leaves debt unchanged');
  assert(s3.guns.ammo === 7, 'lose still consumes fired ammo');
  assert(s3.stats.gunfights === 1 && s3.stats.gunfightWins === 0, 'lose stats tracked');

  // 撤退：只扣子弹；shots 超过弹药时按剩余弹药封顶
  const s4 = newGame('challenge'); s4.coins = 3000; N.buyGun(s4, 'revolver'); N.buyAmmo(s4, 1); s4.coins = 800;
  s4.blackloan = { active: true, loanId: 'small', principal: 300, due: 360, borrowedDay: 1, dueDay: 1, overdueDays: 0 };
  const ret = Gcore.resolveGunfight(s4, { outcome: 'retreat', shotsFired: 99 });
  assert(ret.ok && ret.outcome === 'retreat' && ret.shotsFired === 10 && s4.guns.ammo === 0, 'retreat consumes fired ammo clamped to stock');
  assert(s4.coins === 800 && s4.blackloan.due === 360 && s4.blackloan.active === true, 'retreat leaves coins and debt untouched');
  assert(s4.stats.gunfights === 1 && s4.stats.gunfightWins === 0, 'retreat counts as a gunfight without win');

  // 存档迁移默认值
  const old = newGame('challenge');
  delete old.guns; delete old.stats.gunfights; delete old.stats.gunfightWins;
  const mig = migrateState(old);
  assert(mig.guns && Array.isArray(mig.guns.owned) && mig.guns.active === null && mig.guns.ammo === 0, 'old save gets default guns state');
  assert(mig.stats.gunfights === 0 && mig.stats.gunfightWins === 0, 'old save gets gunfight stats defaults');
}

// ---------- 18. 河边地笼 / 电鱼 / 游戏公告（v2.6） ----------
section('河边地笼/电鱼/游戏公告');
{
  const s = newGame('challenge');
  s.pond.baits = { worm: 2, corn: 0, shrimp: 1 };
  assert(!Net.buyElectroBattery(s, 1).ok, 'electro battery requires machine first');
  assert(!Net.collectRiverNet(s, 'west').ok, 'cannot collect an empty net spot');
  const r1 = Net.setRiverNet(s, 'west', 'none');
  assert(r1.ok && Net.netStatus(s, 'west').state === 'soaking', 'empty net can be set (soaking)');
  assert(!Net.setRiverNet(s, 'west', 'worm').ok, 'occupied net spot cannot be set again');
  const r2 = Net.setRiverNet(s, 'east', 'worm');
  assert(r2.ok && s.pond.baits.worm === 1, 'worm bait net consumes 1 bait');
  assert(!Net.setRiverNet(s, 'south', 'corn').ok, 'net rejects bait with zero stock');
  assert(!Net.collectRiverNet(s, 'east').ok, 'net cannot be collected on the same day');
  const adv = A.advanceDay(s);
  assert(adv.ok && adv.netsReady >= 2, 'advanceDay reports ready river nets');
  assert(Net.netStatus(s, 'east').state === 'ready' && Net.readyNetIds(s).length >= 2, 'nets become ready next morning');
  const beforeFish = Object.values(s.barn).reduce((a, b) => a + b, 0);
  const col = Net.collectRiverNet(s, 'east');
  assert(col.ok && col.total >= 1 && col.catches.length >= 1, 'collecting a ready net returns fish');
  const afterFish = Object.values(s.barn).reduce((a, b) => a + b, 0);
  assert(afterFish === beforeFish + col.total, 'net catch goes into barn');
  assert(!s.riverNets.east && Net.netStatus(s, 'east').state === 'empty', 'collecting clears the net spot');

  // 电鱼（v2.7 实操小游戏）：购买电鱼机/电瓶 → beginElectro（扣电瓶）→ finishElectro 正常/翻车结算
  assert(!Net.beginElectro(s).ok, 'cannot start electro without a machine');
  s.coins = 0;
  assert(!Net.buyElectroMachine(s).ok, 'cannot buy electro machine when broke');
  s.coins = 2000;
  const bm = Net.buyElectroMachine(s);
  assert(bm.ok && s.coins === 2000 - ELECTRO.machinePrice && s.electro.owned, 'buy electro machine deducts 480');
  const bbat = Net.buyElectroBattery(s, 2);
  assert(bbat.ok && s.electro.batteries === 2 && s.coins === 2000 - ELECTRO.machinePrice - ELECTRO.batteryPrice * 2, 'buy electro batteries deducts 40 each');
  const start = Net.beginElectro(s);
  assert(start.ok && s.electro.batteries === 1 && s.stats.electroUses === 1 && start.duration === ELECTRO.sessionTime, 'beginElectro consumes 1 battery and returns session plan');
  assert(start.loadRate === ELECTRO.loadRate && start.fieldRadius === ELECTRO.fieldRadius && start.surgeTimes.length >= 2 && start.fishNeed.koi > start.fishNeed.crucian, 'electro plan carries load/field/surge/fishNeed tuning');
  s.barn = {}; s.codex.fish = {}; s.coins = 2000;
  const okEnd = Net.finishElectro(s, { catches: ['crucian', 'crucian', { fishId: 'koi', qty: 1 }, 'moonfish'] });
  assert(okEnd.ok && !okEnd.disaster && okEnd.total === 4 && s.barn.crucian === 2 && s.barn.koi === 1 && s.barn.moonfish === 1, 'finishElectro stores caught fish in barn');
  assert(okEnd.firsts.includes('锦鲤') && okEnd.firsts.includes('月光鱼') && s.codex.fish.koi.discovered, 'electro catch unlocks fish codex');
  assert(okEnd.xp > 0 && s.coins === 2000 && okEnd.batteriesLeft === 1, 'electro success grants xp, no coin loss, keeps remaining batteries');
  assert(s.stats.electroFish === 4, 'electro fish stat tracks total');
  const emptyEnd = Net.finishElectro(s, { catches: [] });
  assert(emptyEnd.ok && emptyEnd.total === 0 && emptyEnd.xp === 0, 'finishElectro with empty bucket settles safely');
  const start2 = Net.beginElectro(s);
  s.electro.batteries = 3; s.coins = 2000; s.village.rep = 10;
  const dis = Net.finishElectro(s, { disaster: true });
  assert(dis.ok && dis.disaster === true && dis.coinsLost === 600 && s.coins === 1400, 'electro disaster loses 30% coins');
  assert(dis.batteriesLost === 3 && s.electro.batteries === 0 && dis.batteriesLeft === 0, 'electro disaster washes away remaining batteries');
  assert(dis.repLost === ELECTRO.repLoss && s.village.rep === 10 - ELECTRO.repLoss, 'electro disaster deducts village rep');
  assert(s.stats.electroDisasters === 1 && s.stats.electroUses === 2, 'electro usage/disaster stats tracked');
  s.coins = 20; s.electro.batteries = 1; s.village.rep = 0;
  const disPoor = Net.finishElectro(s, { disaster: true });
  assert(disPoor.coinsLost === 20 && s.coins === 0 && disPoor.repLost === 0, 'electro disaster min loss clamps to coins / rep');
  assert(start2.ok, 'second electro session starts');
  s.electro.batteries = ELECTRO.maxBatteries;
  assert(!Net.buyElectroBattery(s, 1).ok, 'electro batteries capped at max');

  // 游戏公告 & 版本提示
  assert(CHANGELOG[0].version === GAME.version, 'changelog newest entry is current version');
  assert(CHANGELOG.length >= 7 && CHANGELOG.some((e) => e.version === '2.4.0') && CHANGELOG.every((e) => e.items.length > 0), 'changelog keeps full version history');
  assert(s.flags.seenVersion === GAME.version, 'new game marks current version as seen');

  const oldSave = newGame('challenge');
  delete oldSave.riverNets; delete oldSave.electro; delete oldSave.flags.seenVersion;
  delete oldSave.stats.netsSet; delete oldSave.stats.electroUses; delete oldSave.stats.electroDisasters;
  const mig = migrateState(oldSave);
  assert(mig.riverNets && typeof mig.riverNets === 'object' && mig.electro && mig.electro.owned === false && mig.electro.batteries === 0, 'old save gets empty nets + electro defaults');
  assert(mig.flags.seenVersion === undefined, 'old save without seenVersion will trigger the update notice once');
  assert(RIVER_NETS.spots.length === 3 && RIVER_NETS.tables.shrimp.max >= 2, 'river net config: 3 spots and bait tiers');
}

// 汇总
console.log(`\n===== v2.7 测试结果: ${passed} passed, ${failed} failed =====`);
process.exit(failed ? 1 : 0);
