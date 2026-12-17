// ---------------------------------------------------------------------------
// 村口枪战（v2.3 表现层）：讨债人上门时「拔枪硬刚」的全屏掩体射击小游戏
// 玩法：点露头的敌人开枪（桌面 1/2/3 也能开枪）；敌人抬手（红圈+感叹号+瞄准线）
//       时点「躲避」/按空格蹲下；打空弹匣自动换弹；子弹数量来自黑市购买。
// 结算复用 core/gunfight.js 的 resolveGunfight（赢：欠款减半 + 宽限 2 天；输：掉 10% 金币）。
// ---------------------------------------------------------------------------
import { C, W, H, FONT_PIXEL } from './framework.js';
import { drawFarmer } from './world.js';
import * as Gcore from '../core/gunfight.js';
import { GUNFIGHT } from '../core/data.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const clamp01 = (v) => clamp(v, 0, 1);

/** 带颜色的矩形（Canvas rect 快捷） */
function rect(app, x, y, w, h, color) {
  app.ctx.fillStyle = color;
  app.ctx.fillRect(x, y, w, h);
}

function enemyPos(run, idx) {
  const n = run.enemies.length;
  if (n <= 1) return { x: 240, y: 500 };
  if (n === 2) return idx === 0 ? { x: 118, y: 488 } : { x: 362, y: 488 };
  return [{ x: 94, y: 498 }, { x: 244, y: 468 }, { x: 386, y: 498 }][idx] || { x: 240, y: 480 };
}

function ensureGunfight(app, modal) {
  if (modal.run) return modal.run;
  const res = Gcore.makeGunfightPlan(app.state);
  if (!res.ok) {
    modal.run = { error: res.msg || '现在打不起来' };
    return modal.run;
  }
  const plan = res.plan;
  const run = {
    plan, gun: plan.gun,
    hp: plan.playerHp, maxHp: plan.playerHp,
    ammo: plan.ammo, shots: 0, magLeft: plan.gun.mag,
    fireCd: 0, reloadT: 0, duckT: 0, duckCd: 0, invuln: 0,
    elapsed: 0, shake: 0, muzzleT: 0, emptyT: 0,
    enemies: plan.enemies.map((e, i) => ({
      id: e.id, name: e.name, boss: e.boss, dmg: e.dmg, slot: e.slot,
      hp: e.hp, maxHp: e.hp, state: 'hidden', t: 0.6 + i * 0.75, aimT: 0, flash: 0, lastTick: 0,
    })),
    particles: [], floaters: [],
    banner: { text: '讨债人：不还钱，就别怪兄弟们动手！', sub: '点露头的敌人开枪 · 他们抬手时点「躲避」', t: 0, dur: 2.6 },
    over: false, phase: 'fight', result: null, winDelay: 0, prevKeys: new Set(),
  };
  modal.run = run;
  return run;
}

function addFloater(run, x, y, text, color = '#FFF4DC', size = 18) {
  run.floaters.push({ x, y, text, color, size, t: 0, life: 0.8 });
}

function burst(run, x, y, colors, count = 8, speed = 170) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = speed * (0.3 + Math.random() * 0.8);
    run.particles.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30, g: 300,
      t: 0, life: 0.3 + Math.random() * 0.3, size: 3 + Math.random() * 3.5,
      color: colors[i % colors.length],
    });
  }
}

function shootAt(app, modal, idx) {
  const run = modal.run;
  if (!run || run.error || run.over || run.phase !== 'fight') return;
  const en = run.enemies[idx];
  if (!en || !(en.state === 'pop' || en.state === 'aim')) return;
  if (run.reloadT > 0 || run.fireCd > 0 || run.duckT > 0) return;
  const left = run.ammo - run.shots;
  if (left <= 0) {
    run.emptyT = 0.3;
    app.sfx.play('error');
    if (!run.banner || run.banner.dur - run.banner.t < 0.1) {
      run.banner = { text: '咔嚓——没子弹了！', sub: '点「撤退」先走，之后去黑市补子弹', t: 0, dur: 1.4 };
    }
    return;
  }
  run.shots += 1;
  run.fireCd = run.gun.fireCd;
  run.magLeft -= 1;
  run.muzzleT = 0.1;
  run.emptyT = 0;
  en.hp -= run.gun.dmg;
  en.flash = 0.16;
  const pos = enemyPos(run, idx);
  addFloater(run, pos.x, pos.y - 118, `-${run.gun.dmg}`, '#F2B441', 22);
  burst(run, pos.x, pos.y - 66, ['#F2B441', '#FFF4DC', '#ffb3a8'], 8, 190);
  run.shake = Math.max(run.shake, 0.1);
  app.sfx.play('hitEnemy');
  if (en.hp <= 0) {
    en.hp = 0;
    en.state = 'down';
    app.sfx.play('order');
    burst(run, pos.x, pos.y - 50, ['#F2B441', '#FFF4DC', '#8cc084'], 16, 230);
    addFloater(run, pos.x, pos.y - 134, `${en.name} 倒下了！`, '#FFE9A8', 16);
    if (run.enemies.every((e) => e.state === 'down') && run.winDelay <= 0) {
      run.winDelay = 0.9;
    }
  } else if (en.state === 'aim') {
    en.state = 'pop';
    en.t = 0.85 + Math.random() * 0.45;
    addFloater(run, pos.x, pos.y - 138, '打断！', '#FFE9A8', 16);
  }
  if (run.magLeft <= 0) {
    run.reloadT = run.gun.reload;
  }
}

function tryDuck(app, modal) {
  const run = modal.run;
  if (!run || run.error || run.over || run.phase !== 'fight') return;
  if (run.duckCd > 0) return;
  run.duckT = GUNFIGHT.duckTime;
  run.duckCd = GUNFIGHT.duckCd;
  app.sfx.play('swing');
  addFloater(run, 240, 604, '蹲下！', '#a8e6a0', 16);
}

function endGunfight(app, modal, outcome) {
  const run = modal.run;
  if (!run || run.over) return;
  run.over = true;
  run.phase = 'result';
  const res = Gcore.resolveGunfight(app.state, { outcome, shotsFired: run.shots });
  run.result = res;
  app.handleResult(res);
  if (outcome === 'win') {
    app.sfx.play(res.cleared ? 'bigwin' : 'order');
    burst(run, W / 2, 340, ['#F2B441', '#FFF4DC', '#8cc084', '#F4A259'], 46, 260);
  } else if (outcome === 'lose') {
    app.sfx.play('lose');
  } else {
    app.sfx.play('close');
  }
}

// ------------------------------ 更新 -----------------------------------------
export function updateGunfight(app, modal, dt) {
  const run = ensureGunfight(app, modal);
  if (!run || run.error) return;
  // 粒子/飘字/横幅（结算后也继续衰减）
  for (const q of run.particles) { q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vy += q.g * dt; }
  run.particles = run.particles.filter((q) => q.t < q.life);
  for (const f of run.floaters) f.t += dt;
  run.floaters = run.floaters.filter((f) => f.t < f.life);
  if (run.banner) { run.banner.t += dt; if (run.banner.t > run.banner.dur) run.banner = null; }
  if (run.phase !== 'fight') return;

  run.elapsed += dt;
  run.fireCd = Math.max(0, run.fireCd - dt);
  run.muzzleT = Math.max(0, run.muzzleT - dt);
  run.duckT = Math.max(0, run.duckT - dt);
  run.duckCd = Math.max(0, run.duckCd - dt);
  run.invuln = Math.max(0, run.invuln - dt);
  run.emptyT = Math.max(0, run.emptyT - dt);
  if (run.shake > 0) run.shake = Math.max(0, run.shake - dt);
  if (run.reloadT > 0) {
    run.reloadT -= dt;
    if (run.reloadT <= 0) {
      run.reloadT = 0;
      run.magLeft = run.gun.mag;
      app.sfx.play('flip');
    }
  }

  // 键盘：1/2/3 开枪，空格/S/Shift 躲避
  const keys = app.keys || new Set();
  const has = (...ks) => ks.some((k) => keys.has(k));
  const had = (...ks) => ks.some((k) => run.prevKeys.has(k));
  for (let i = 0; i < 3; i++) {
    if (has(String(i + 1)) && !had(String(i + 1))) shootAt(app, modal, i);
  }
  if (has(' ', 's', 'shift') && !had(' ', 's', 'shift')) tryDuck(app, modal);
  run.prevKeys = new Set(keys);

  // 敌人状态机
  for (let i = 0; i < run.enemies.length; i++) {
    const en = run.enemies[i];
    en.flash = Math.max(0, en.flash - dt);
    if (en.state === 'down') continue;
    if (en.state === 'hidden') {
      en.t -= dt;
      if (en.t <= 0) {
        en.state = 'pop';
        en.t = GUNFIGHT.popTimeMin + Math.random() * (GUNFIGHT.popTimeMax - GUNFIGHT.popTimeMin);
        en.lastTick = 0;
      }
    } else if (en.state === 'pop') {
      en.t -= dt;
      if (en.t <= 0) {
        en.state = 'aim';
        en.aimT = GUNFIGHT.aimTime;
        en.lastTick = GUNFIGHT.aimTime;
        app.sfx.play('tick');
      }
    } else if (en.state === 'aim') {
      en.aimT -= dt;
      if (en.aimT <= 0.45 && en.lastTick > 0.45) { en.lastTick = 0.3; app.sfx.play('tick'); }
      if (en.aimT <= 0) {
        // 开火
        en.state = 'hide';
        en.t = GUNFIGHT.hideTime;
        const pos = enemyPos(run, i);
        if (run.duckT > 0) {
          addFloater(run, 240, 590, '躲开了！', '#a8e6a0', 16);
          app.sfx.play('offroad');
        } else if (run.invuln <= 0) {
          run.hp = Math.max(0, run.hp - en.dmg);
          run.invuln = 0.55;
          run.shake = 0.35;
          addFloater(run, 240, 586, `-${en.dmg}`, '#ffb3a8', 24);
          burst(run, 240, 606, ['#e8675a', '#ffb3a8', '#FFF4DC'], 10, 180);
          burst(run, pos.x + 10, pos.y - 70, ['#FFF4DC', '#F2B441'], 5, 140);
          app.sfx.play('playerHurt');
          if (run.hp <= 0) { endGunfight(app, modal, 'lose'); return; }
        }
      }
    } else if (en.state === 'hide') {
      en.t -= dt;
      if (en.t <= 0) {
        en.state = 'hidden';
        en.t = 0.45 + Math.random() * 0.55;
      }
    }
  }

  // 全部击倒 → 稍等片刻结算胜利
  if (run.winDelay > 0) {
    run.winDelay -= dt;
    if (run.winDelay <= 0) { endGunfight(app, modal, 'win'); }
  }
}

// ------------------------------ 绘制 -----------------------------------------
function drawHeart(app, x, y, size, filled) {
  const ctx = app.ctx;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = filled ? '#e8675a' : 'rgba(255,244,220,0.22)';
  ctx.beginPath();
  ctx.moveTo(0, size * 0.45);
  ctx.bezierCurveTo(-size * 0.62, size * 0.05, -size * 0.5, -size * 0.45, -size * 0.2, -size * 0.36);
  ctx.bezierCurveTo(-size * 0.06, -size * 0.32, 0, -size * 0.18, 0, -size * 0.08);
  ctx.bezierCurveTo(0, -size * 0.18, size * 0.06, -size * 0.32, size * 0.2, -size * 0.36);
  ctx.bezierCurveTo(size * 0.5, -size * 0.45, size * 0.62, size * 0.05, 0, size * 0.45);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawCover(app, x, y, kind) {
  if (kind === 0) {
    // 木桶
    app.fillRoundRect(x - 34, y - 56, 68, 58, 12, '#5c3d2b');
    app.fillRoundRect(x - 30, y - 52, 60, 50, 9, '#8a5a3c');
    for (const dy of [-40, -22]) app.fillRoundRect(x - 33, y + dy, 66, 5, 2, '#c9a06a');
    rect(app, x - 3, y - 52, 6, 50);
  } else if (kind === 1) {
    // 木箱
    app.fillRoundRect(x - 36, y - 44, 72, 46, 6, '#4a3a2c');
    app.fillRoundRect(x - 32, y - 40, 64, 40, 4, '#a9794a');
    rect(app, x - 32, y - 22, 64, 4);
    rect(app, x - 4, y - 40, 8, 40);
  } else {
    // 草垛
    const ctx = app.ctx;
    ctx.fillStyle = '#b98a3c';
    ctx.beginPath(); ctx.ellipse(x, y - 26, 42, 30, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#d9b25a';
    ctx.beginPath(); ctx.ellipse(x - 6, y - 32, 26, 16, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#8a6a2c'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x - 34, y - 20); ctx.lineTo(x + 34, y - 32); ctx.stroke();
  }
}

function drawEnemyFigure(app, en, x, y, run, idx, t) {
  const ctx = app.ctx;
  const isBoss = en.boss;
  const bob = en.state === 'aim' ? Math.sin(t * 46) * 1.8 : 0;
  if (en.state === 'down') {
    // 倒地：躺在掩体旁边
    ctx.save();
    ctx.translate(x + 6, y - 12);
    ctx.rotate(en.boss ? -0.15 : 0.15);
    app.fillRoundRect(-40, -14, 80, 24, 10, en.boss ? '#2f2a2a' : '#6b5540');
    app.fillRoundRect(-46, -10, 22, 18, 8, '#e8b890');
    ctx.restore();
    app.pixel(en.boss ? 'KO' : '×_×', x + 6, y - 42, { size: 14, color: '#FFE9A8', align: 'center', baseline: 'middle', stroke: 'rgba(43,35,24,0.8)', strokeWidth: 4 });
    return;
  }
  ctx.save();
  ctx.translate(x, y + bob);
  if (isBoss) {
    app.fillRoundRect(-26, -84, 52, 74, 12, '#2f2a2a');
    app.fillRoundRect(-22, -82, 44, 16, 8, '#4a4242');
    app.fillRoundRect(-8, -72, 16, 44, 3, '#1f1a1a');
    // 头 + 红头巾
    app.fillRoundRect(-18, -114, 36, 32, 12, '#e8b890');
    app.fillRoundRect(-20, -122, 40, 12, 5, '#b84a32');
    rect(app, 16, -126, 14, 8);
    // 怒眉
    rect(app, -13, -100, 10, 4);
    rect(app, 4, -100, 10, 4);
    // 持枪（朝下指向玩家）
    app.fillRoundRect(-38, -70, 14, 34, 5, '#e8b890');
    app.fillRoundRect(-24, -52, 48, 14, 5, '#2b2320');
    app.fillRoundRect(-8, -46, 16, 30, 6, '#3a302a');
    if (en.state === 'aim') {
      ctx.fillStyle = 'rgba(232,103,90,0.75)';
      app.roundRectPath(-5, 0, 10, 12, 4);
      ctx.fill();
    }
  } else {
    app.fillRoundRect(-20, -66, 40, 58, 11, '#6b5540');
    app.fillRoundRect(-16, -64, 32, 12, 6, '#8a7050');
    app.fillRoundRect(-15, -94, 30, 30, 11, '#e8b890');
    app.fillRoundRect(-17, -100, 34, 11, 5, '#3a3348');
    rect(app, -22, -98, 8, 6);
    rect(app, -10, -82, 6, 3, '#3a2a1e');
    rect(app, 3, -82, 6, 3, '#3a2a1e');
    app.fillRoundRect(-30, -54, 12, 28, 5, '#e8b890');
    app.fillRoundRect(12, -50, 26, 11, 4, '#2b2320');
    app.fillRoundRect(28, -47, 10, 6, 2, '#3a302a');
    if (en.state === 'aim') {
      app.fillRoundRect(32, -46, 6, 5, 2, '#e8675a');
    }
  }
  if (en.flash > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = clamp01(en.flash / 0.16) * 0.5;
    ctx.fillStyle = '#FFF4DC';
    ctx.beginPath(); ctx.arc(0, isBoss ? -64 : -50, isBoss ? 46 : 34, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  // 抬手预警：红圈倒计时 + 瞄准线 + 感叹号
  if (en.state === 'aim') {
    const k = clamp01(en.aimT / GUNFIGHT.aimTime);
    const cx = x;
    const cy = y - (isBoss ? 200 : 174);
    ctx.save();
    ctx.strokeStyle = `rgba(232,103,90,${0.85})`;
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(cx, cy, 10 + k * 20, 0, Math.PI * 2); ctx.stroke();
    // 瞄准线指向玩家
    ctx.strokeStyle = `rgba(232,103,90,${0.28 + 0.35 * (1 - k)})`;
    ctx.lineWidth = 2.5;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(x + (isBoss ? 0 : 12), y - (isBoss ? 38 : 46));
    ctx.lineTo(240, 596);
    ctx.stroke();
    ctx.restore();
    app.fillRoundRect(cx - 13, cy - 32, 26, 24, 8, '#3A2A10');
    app.fillRoundRect(cx - 10, cy - 29, 20, 18, 6, '#e8675a');
    app.pixel('!', cx, cy - 19, { size: 18, color: '#FFF4DC', align: 'center', baseline: 'middle' });
  }
  // 血条 + 名字
  if (en.state === 'pop' || en.state === 'aim') {
    const bw = isBoss ? 78 : 58;
    const bx = x - bw / 2;
    const by = y - (isBoss ? 148 : 128);
    app.fillRoundRect(bx - 2, by - 2, bw + 4, 11, 5, 'rgba(30,22,16,0.72)');
    app.fillRoundRect(bx, by, Math.max(2, bw * clamp01(en.hp / en.maxHp)), 7, 3.5, isBoss ? '#e8675a' : '#f2b441');
    app.pixel(en.name, x, by - 11, { size: 12, color: '#FFF4DC', align: 'center', baseline: 'middle', stroke: 'rgba(43,35,24,0.85)', strokeWidth: 4 });
  }
  if (en.state === 'hidden' || en.state === 'hide') {
    // 躲着的时候露出一点头顶/呼吸的小点，提示这里有人
    app.pixel('…', x, y - 72, { size: 14, color: 'rgba(255,244,220,0.55)', align: 'center', baseline: 'middle' });
  }
}

export function drawGunfight(app, modal) {
  const run = ensureGunfight(app, modal);
  const ctx = app.ctx;
  if (!run || run.error) {
    ctx.fillStyle = 'rgba(20,26,20,0.82)';
    ctx.fillRect(0, 0, W, H);
    app.panel(40, 300, W - 80, 220, { fill: C.paper, border: C.border, radius: 18, line: 3, lift: 5 });
    app.pixel('拔不出枪', W / 2, 350, { size: 26, color: C.ink, align: 'center', baseline: 'middle' });
    app.paragraph(run?.error || '现在打不起来', 70, 392, W - 140, { size: 14, color: C.inkSoft, align: 'center', lineHeight: 22 });
    app.button({ x: W / 2 - 100, y: 446, w: 200, h: 48, label: '返回村子', style: 'primary', size: 17, id: 'gf:back', onClick: () => app.closeModal() });
    return;
  }
  const t = app.t;

  // 黄昏村口背景
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#3d4a6a');
  sky.addColorStop(0.32, '#9a6a6a');
  sky.addColorStop(0.52, '#d99a6a');
  sky.addColorStop(0.68, '#7a6a4a');
  sky.addColorStop(1, '#3a3226');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
  // 远山 / 村屋剪影
  ctx.fillStyle = 'rgba(43,35,40,0.72)';
  ctx.beginPath();
  ctx.moveTo(0, 400);
  for (let x = 0; x <= W; x += 30) ctx.lineTo(x, 372 - Math.sin(x * 0.02 + 1) * 22);
  ctx.lineTo(W, 400); ctx.closePath(); ctx.fill();
  // 老屋剪影 + 亮窗
  app.fillRoundRect(28, 320, 96, 96, 6, 'rgba(43,35,32,0.82)');
  ctx.fillStyle = 'rgba(43,35,32,0.82)';
  ctx.beginPath(); ctx.moveTo(14, 324); ctx.lineTo(76, 278); ctx.lineTo(138, 324); ctx.closePath(); ctx.fill();
  app.fillRoundRect(48, 350, 22, 20, 4, '#ffd27a');
  app.fillRoundRect(86, 350, 22, 20, 4, 'rgba(255,210,122,0.35)');
  // 地面
  rect(app, 0, 420, W, H - 420, '#5f5240');
  rect(app, 0, 420, W, 10, '#7a6a52');
  for (let i = 0; i < 18; i++) {
    const gx = (i * 83) % W;
    const gy = 470 + ((i * 61) % 300);
    rect(app, gx, gy, 12, 2, 'rgba(255,244,220,0.06)');
  }
  // 栅栏
  for (let x = 0; x <= W; x += 36) {
    rect(app, x, 428, 5, 34, '#3f3428');
  }
  rect(app, 0, 438, W, 5, '#4a3d2f');
  rect(app, 0, 452, W, 4, '#4a3d2f');

  // 枪口火光 / 玩家
  const ducking = run.duckT > 0;
  const shakeX = run.shake > 0 ? Math.sin(run.shake * 90) * 5 : 0;
  const shakeY = run.shake > 0 ? Math.cos(run.shake * 76) * 3 : 0;

  // 敌人 + 掩体
  const coverKinds = run.enemies.length >= 3 ? [0, 1, 2] : [0, 2];
  for (let i = 0; i < run.enemies.length; i++) {
    const en = run.enemies[i];
    const pos = enemyPos(run, i);
    ctx.save();
    ctx.translate(shakeX, shakeY);
    // 掩体在敌人前后分层：先画敌人，再把掩体盖在腿前
    if (en.state === 'pop' || en.state === 'aim') {
      drawEnemyFigure(app, en, pos.x, pos.y, run, i, t);
      drawCover(app, pos.x, pos.y + 2, coverKinds[i % coverKinds.length]);
      // 可点击区域（露头/抬手时才能打）
      const rect = en.boss
        ? { x: pos.x - 52, y: pos.y - 140, w: 104, h: 150 }
        : { x: pos.x - 42, y: pos.y - 116, w: 84, h: 124 };
      app.addHit(`gf:enemy:${i}`, rect.x, rect.y, rect.w, rect.h, () => shootAt(app, modal, i), { sound: 'none' });
    } else {
      drawCover(app, pos.x, pos.y + 2, coverKinds[i % coverKinds.length]);
      drawEnemyFigure(app, en, pos.x, pos.y, run, i, t);
    }
    ctx.restore();
  }

  // 玩家掩体 + 农夫
  ctx.save();
  ctx.translate(shakeX, shakeY);
  // 玩家（躲在木箱后）
  if (ducking) {
    // 蹲下：只露草帽
    app.fillRoundRect(212, 606, 56, 12, 6, '#d9b77a');
    app.fillRoundRect(224, 598, 32, 12, 6, '#e8c98a');
  } else {
    ctx.save();
    ctx.translate(240, 660);
    ctx.scale(1.35 * 0.74, 1.35 * 0.74);
    try { drawFarmer(app, 0, 0, 'up', false, t, false, false); } catch { /* ignore */ }
    ctx.restore();
    // 枪管
    app.fillRoundRect(247, 570, 14, 52, 5, '#2b2320');
    app.fillRoundRect(249, 574, 6, 34, 3, '#5a5048');
    if (run.muzzleT > 0) {
      const m = clamp01(run.muzzleT / 0.1);
      app.fillRoundRect(244, 550 - m * 8, 20, 22, 8, 'rgba(255,233,168,0.95)');
      app.fillRoundRect(250, 544 - m * 10, 8, 16, 4, '#FFF4DC');
    }
  }
  // 木箱掩体（挡住玩家下半身）
  app.fillRoundRect(172, 624, 136, 76, 10, '#4a3a2c');
  app.fillRoundRect(178, 630, 124, 64, 7, '#a9794a');
  rect(app, 178, 660, 124, 5, '#7a5a3a');
  rect(app, 236, 630, 7, 64, '#7a5a3a');
  rect(app, 178, 630, 124, 3, 'rgba(255,255,255,0.18)');
  ctx.restore();

  // 粒子 & 飘字
  for (const q of run.particles) {
    ctx.save(); ctx.globalAlpha = clamp01(1 - q.t / q.life); ctx.fillStyle = q.color;
    ctx.fillRect(q.x - q.size / 2, q.y - q.size / 2, q.size, q.size); ctx.restore();
  }
  for (const f of run.floaters) {
    const k = f.t / f.life;
    ctx.save(); ctx.globalAlpha = 1 - k * k;
    app.pixel(f.text, f.x, f.y - k * 30, { size: f.size, color: f.color, align: 'center', baseline: 'middle', stroke: 'rgba(43,35,24,0.85)', strokeWidth: 5 });
    ctx.restore();
  }

  // 顶部 HUD
  ctx.fillStyle = 'rgba(24,25,32,0.66)';
  app.roundRectPath(10, 10, W - 20, 106, 16);
  ctx.fill();
  app.pixel('村口枪战', 26, 34, { size: 20, color: '#FFF4DC', baseline: 'middle' });
  const alive = run.enemies.filter((e) => e.state !== 'down').length;
  app.pill(126, 21, 86, 24, { fill: 'rgba(255,244,220,0.16)', text: `对手 ${alive}/${run.enemies.length}`, color: '#FFF4DC', size: 12.5 });
  // 撤退按钮
  app.fillRoundRect(W - 78, 19, 56, 30, 9, 'rgba(255,244,220,0.18)');
  app.pixel('撤退', W - 50, 35, { size: 13, color: '#FFF4DC', align: 'center', baseline: 'middle' });
  if (run.phase === 'fight') app.addHit('gf:retreat', W - 80, 15, 62, 38, () => endGunfight(app, modal, 'retreat'), { sound: 'click' });
  // 生命
  for (let i = 0; i < run.maxHp; i++) drawHeart(app, 36 + i * 26, 76, 18, i < run.hp);
  // 子弹 & 枪
  const left = Math.max(0, run.ammo - run.shots);
  const ammoColor = run.reloadT > 0 ? '#ffb3a8' : left > 0 ? '#FFF4DC' : '#ff9a8a';
  app.pixel(run.reloadT > 0 ? '换弹中…' : `子弹 ${left}`, 190, 76, { size: 15, color: ammoColor, baseline: 'middle' });
  app.text(run.gun.name, W - 26, 76, { size: 12.5, weight: 600, color: 'rgba(255,244,220,0.8)', align: 'right', baseline: 'middle' });
  // 弹匣小格
  for (let i = 0; i < run.gun.mag; i++) {
    app.fillRoundRect(258 + i * 9, 69, 6, 13, 2, i < Math.max(0, run.magLeft) ? '#F2B441' : 'rgba(255,244,220,0.18)');
  }
  if (run.banner) {
    const b = run.banner;
    const k = clamp01(b.t / 0.16);
    const alpha = Math.min(k, clamp01((b.dur - b.t) / 0.22));
    ctx.save();
    ctx.globalAlpha = alpha;
    app.fillRoundRect(30, 126, W - 60, 54, 13, 'rgba(43,35,24,0.84)');
    app.strokeRoundRect(30, 126, W - 60, 54, 13, '#F2B441', 2.5);
    app.pixel(b.text, W / 2, 145, { size: 17, color: '#FFE9A8', align: 'center', baseline: 'middle' });
    app.text(b.sub || '', W / 2, 167, { size: 11.5, weight: 600, color: '#FFF4DC', align: 'center', baseline: 'middle' });
    ctx.restore();
  }

  // 底部提示 + 躲避按钮（战斗中）
  if (run.phase === 'fight') {
    app.fillRoundRect(20, H - 138, 280, 104, 16, 'rgba(24,25,32,0.55)');
    app.pixel('点露头的敌人开枪', 36, H - 112, { size: 15, color: '#FFF4DC', baseline: 'middle' });
    app.text('敌人头顶红圈 + 瞄准线 = 要开枪了，立刻点「躲避」', 36, H - 88, { size: 10.5, weight: 500, color: 'rgba(255,244,220,0.78)', baseline: 'middle' });
    app.text('电脑：1/2/3 开枪 · 空格/Shift 躲避', 36, H - 66, { size: 10.5, weight: 500, color: 'rgba(255,244,220,0.6)', baseline: 'middle' });
    // 躲避按钮
    const dx = 406; const dy = H - 84; const r = 46;
    const onCd = run.duckCd > 0;
    const pressed = run.duckT > 0;
    ctx.fillStyle = pressed ? '#1F3A16' : onCd ? '#5a4a3a' : '#7a4a1a';
    ctx.beginPath(); ctx.arc(dx, dy + (pressed ? 3 : 0) + 5, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = onCd ? '#8a7a66' : C.green;
    ctx.beginPath(); ctx.arc(dx, dy + (pressed ? 3 : 0), r - 4, 0, Math.PI * 2); ctx.fill();
    app.pixel('躲避', dx, dy + 1 + (pressed ? 3 : 0), { size: 21, color: onCd ? '#3a3026' : '#FFF4DC', align: 'center', baseline: 'middle' });
    if (onCd) {
      // 冷却进度环
      ctx.strokeStyle = 'rgba(255,233,168,0.85)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(dx, dy, r - 1, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp01(1 - run.duckCd / GUNFIGHT.duckCd));
      ctx.stroke();
    }
    app.addHit('gf:duck', dx - r, dy - r, r * 2, r * 2, () => tryDuck(app, modal), { sound: 'none' });
  }

  // 结算面板
  if (run.phase === 'result' && run.result) drawResult(app, modal, run);
}

function drawResult(app, modal, run) {
  const ctx = app.ctx;
  const r = run.result;
  ctx.fillStyle = 'rgba(18,18,22,0.68)';
  ctx.fillRect(0, 0, W, H);
  for (const q of run.particles) {
    ctx.save(); ctx.globalAlpha = clamp01(1 - q.t / q.life); ctx.fillStyle = q.color;
    ctx.fillRect(q.x - q.size / 2, q.y - q.size / 2, q.size, q.size); ctx.restore();
  }
  const x = 26; const y = 120; const w = W - 52; const h = 552;
  app.panel(x, y, w, h, { fill: C.paper, border: C.border, radius: 20, line: 3.5, lift: 6 });
  const win = r.outcome === 'win';
  const lose = r.outcome === 'lose';
  const title = win ? '讨债人认栽了！' : lose ? '被揍了一顿……' : '先撤了';
  const sub = win ? '“行行行，算你狠！欠款减半，宽限两天……”' : lose ? '“没钱还还敢动枪？这点金币就当医药费了。”' : '“下次带够钱再来。”';
  app.pixel(title, W / 2, y + 48, { size: 30, color: win ? '#2f5b3a' : lose ? '#9c3a28' : C.ink, align: 'center', baseline: 'middle' });
  app.text(sub, W / 2, y + 78, { size: 12.5, weight: 600, color: C.inkSoft, align: 'center', baseline: 'middle' });

  // 结果卡
  let ly = y + 104;
  if (win) {
    app.fillRoundRect(x + 20, ly, w - 40, 150, 14, '#e3f1df');
    app.text('欠款', x + 40, ly + 30, { size: 13, weight: 600, color: C.muted, baseline: 'middle' });
    app.text(`${r.dueBefore}`, x + 40, ly + 58, { size: 22, weight: 800, color: C.muted, baseline: 'middle' });
    app.text('→', x + 112, ly + 58, { size: 22, weight: 800, color: '#8a5a1c', baseline: 'middle' });
    app.text(r.cleared ? '0（一笔勾销）' : `${r.newDue}`, x + 146, ly + 58, { size: 26, weight: 900, color: r.cleared ? '#2f5b3a' : '#7a4a1a', baseline: 'middle' });
    app.text(r.cleared ? '欠款直接清零，借条当场撕了！' : `封口费减掉 ${r.discount} 金币，宽限 ${r.graceDays} 天（第 ${app.state.blackloan.dueDay} 天到期）`, x + 40, ly + 92, { size: 12.5, weight: 700, color: '#2f5b3a', baseline: 'middle' });
    app.text('“以后别让我在村口再看见你掏枪。”', x + 40, ly + 122, { size: 11.5, weight: 500, color: C.muted, baseline: 'middle' });
  } else if (lose) {
    app.fillRoundRect(x + 20, ly, w - 40, 128, 14, '#f8ddd5');
    app.text(`被抢走 ${r.coinsLost} 金币（现有金币的 10%）`, x + 40, ly + 34, { size: 14.5, weight: 800, color: '#9c3a28', baseline: 'middle' });
    app.paragraph('欠款没少，讨债人还在村口等着；下次多带点子弹，或者老实还钱。', x + 40, ly + 54, w - 80, { size: 12, weight: 600, color: '#9c3a28', lineHeight: 18, maxLines: 2 });
    app.text('被打掉的血量不会带到下一场，回村可以继续筹钱。', x + 40, ly + 104, { size: 11.5, weight: 500, color: '#6b5746', baseline: 'middle' });
  } else {
    app.fillRoundRect(x + 20, ly, w - 40, 100, 14, '#f3ead6');
    app.text('你抱着枪先撤了，讨债人还在原地叫骂。', x + 40, ly + 34, { size: 14, weight: 700, color: '#6b5746', baseline: 'middle' });
    app.text('欠款不变；已经打出去的子弹不会退。', x + 40, ly + 64, { size: 12, weight: 600, color: C.muted, baseline: 'middle' });
  }
  ly += 170;

  // 战报
  const rows = [
    ['使用枪械', `${run.gun.name}（伤害 ${run.gun.dmg}/发）`],
    ['消耗子弹', `${r.shotsFired} 发 · 剩余 ${r.ammoLeft} 发`],
    ['击倒对手', `${run.enemies.filter((e) => e.state === 'down').length}/${run.enemies.length}`],
    ['剩余生命', `${run.hp}/${run.maxHp}`],
  ];
  rows.forEach(([k, v], i) => {
    app.text(k, x + 34, ly + i * 28, { size: 13, weight: 600, color: C.muted, baseline: 'middle' });
    app.text(v, x + w - 34, ly + i * 28, { size: 13, weight: 700, color: C.ink, align: 'right', baseline: 'middle' });
  });
  ly += 130;
  app.button({
    x: W / 2 - 120, y: ly, w: 240, h: 50, label: '收场', style: 'primary', size: 20,
    id: 'gf:close',
    onClick: () => {
      app.sfx.play('click');
      app.closeModal();
      if (win) app.toastMsg(r.cleared ? '讨债人认栽，黑市借款一笔勾销！' : `讨债人认栽：欠款减半到 ${r.newDue}，宽限 ${r.graceDays} 天`, 'success');
      else if (lose) app.toastMsg(`枪战输了，被抢走 ${r.coinsLost} 金币`, 'error');
      else app.toastMsg('先撤了，欠款没变', 'info');
    },
  });
  app.text('提示：打不过就先去黑市换把好枪、多买子弹，或者老实还钱。', W / 2, y + h - 22, { size: 11, weight: 500, color: C.muted, align: 'center', baseline: 'middle' });
}
