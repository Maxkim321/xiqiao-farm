// ---------------------------------------------------------------------------
// 村口枪战（v2.3 核心逻辑，纯函数）
// 讨债人上门时，如果黑市买了枪和子弹，可以「拔枪硬刚」：
//   赢 → 欠款减半（封口费）+ 宽限 2 天；若减到 0 则一笔勾销
//   输 → 被揍一顿并抢走 10% 金币；撤退 → 只消耗已打出的子弹
// 表现层（点敌人开枪 / 躲避 / 换弹）在 ui/gunfight.js
// ---------------------------------------------------------------------------
import { GUNS, GUNFIGHT } from './data.js';
import { ok, fail } from './ledger.js';
import { getBlackLoanInfo } from './npcs.js';

export function getActiveGun(state) {
  const id = state.guns?.active;
  return id && GUNS[id] ? GUNS[id] : null;
}

/** 当前能不能拔枪：讨债人在场 + 有枪 + 有子弹 */
export function canStartGunfight(state) {
  const info = getBlackLoanInfo(state);
  if (!info.active || !info.collectorOut) return { ok: false, reason: '讨债人不在场' };
  const gun = getActiveGun(state);
  if (!gun) return { ok: false, reason: '还没有枪，去村外野集黑市买一把' };
  if ((state.guns?.ammo || 0) < 1) return { ok: false, reason: '没有子弹了，去黑市买点子弹' };
  return { ok: true, gun, info };
}

/**
 * 生成一场枪战的敌我配置：
 *   讨债人 1 名（boss）+ 打手 1 名；逾期满 2 天会多来 1 名打手
 */
export function makeGunfightPlan(state) {
  const chk = canStartGunfight(state);
  if (!chk.ok) return fail(chk.reason);
  const overdue = (chk.info.overdueDays || 0) >= GUNFIGHT.extraThugOverdue;
  const enemies = [
    { id: 'boss', name: '讨债人', hp: GUNFIGHT.bossHp, dmg: GUNFIGHT.bossDmg, boss: true, slot: 0 },
  ];
  const thugCount = overdue ? 2 : 1;
  for (let i = 0; i < thugCount; i++) {
    enemies.push({ id: 'thug' + i, name: `打手${i + 1}`, hp: GUNFIGHT.thugHp, dmg: GUNFIGHT.thugDmg, boss: false, slot: i + 1 });
  }
  return ok({
    plan: {
      enemies, gun: chk.gun, playerHp: GUNFIGHT.playerHp, ammo: state.guns.ammo || 0,
      overdue, overdueDays: chk.info.overdueDays || 0, due: chk.info.due,
    },
  });
}

/**
 * 结算枪战：
 * @param {{ outcome: 'win'|'lose'|'retreat', shotsFired?: number }} opts
 */
export function resolveGunfight(state, { outcome = 'retreat', shotsFired = 0 } = {}) {
  state.guns ||= { owned: [], active: null, ammo: 0 };
  state.stats.gunfights = (state.stats.gunfights || 0) + 1;
  const ammoBefore = state.guns.ammo || 0;
  const used = Math.max(0, Math.min(ammoBefore, shotsFired | 0));
  state.guns.ammo = ammoBefore - used;
  const res = {
    outcome, shotsFired: used, ammoLeft: state.guns.ammo,
    coinsLost: 0, discount: 0, dueBefore: 0, newDue: 0, cleared: false, graceDays: 0,
  };
  const bl = state.blackloan;
  if (outcome === 'win') {
    state.stats.gunfightWins = (state.stats.gunfightWins || 0) + 1;
    if (bl?.active) {
      const before = bl.due;
      const discount = Math.round(before * GUNFIGHT.winDiscount);
      res.dueBefore = before;
      res.discount = discount;
      bl.due = Math.max(0, before - discount);
      bl.overdueDays = 0;
      res.newDue = bl.due;
      if (bl.due <= 0) {
        state.blackloan = { active: false, loanId: null, principal: 0, due: 0, borrowedDay: 0, dueDay: 0, overdueDays: 0 };
        res.cleared = true;
        res.graceDays = 0;
      } else {
        bl.dueDay = state.day + GUNFIGHT.winGraceDays;
        res.graceDays = GUNFIGHT.winGraceDays;
      }
    }
  } else if (outcome === 'lose') {
    const loss = Math.floor((state.coins || 0) * GUNFIGHT.loseCoinLoss);
    if (loss > 0) state.coins -= loss;
    res.coinsLost = loss;
  }
  return ok(res);
}
