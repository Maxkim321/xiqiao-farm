// ---------------------------------------------------------------------------
// 后山 · 亲自上山（实操模式）
// 全屏动作小游戏：摇杆/键盘走位，J/空格按住挥锄，K/Shift 朝摇杆方向翻滚闪避（无敌帧+残影）；连打 3 只敌人。
// v2.4 手感重做：按键按下即触发 + 输入缓冲 + 辅助瞄准 + 闪避远离敌人/穿招 + 前摇更易读。
// 结算复用 core/hill.js（与自动远征共用掉落表与每日次数），结果面板复用 expResult。
// ---------------------------------------------------------------------------
import { C, W, H, FONT_PIXEL } from './framework.js';
import { drawSprite } from './sprites.js';
import { drawFarmer } from './world.js';
import * as Hcore from '../core/hill.js';
import { ENEMIES, HILL_COMBAT, REGIONS } from '../core/data.js';

const ARENA = { x0: 40, x1: 440, y0: 150, y1: 630 };
const PLAYER_SPEED = 162;
const DASH_SPEED = 560;
const DASH_TIME = 0.17;
const DASH_CD = 0.62;
const DASH_IFRAME_EXTRA = 0.14;
const ATTACK_CD = 0.40;
const ATTACK_REACH = 82;
const ATK_BUFFER = 0.18;
const DASH_BUFFER = 0.14;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const clamp01 = (v) => clamp(v, 0, 1);

/** v2.5 操作布局：跟随设置里的摇杆方式 / 按键大小 / 左右镜像（与村庄操作保持一致） */
function hillLayout(app) {
  const st = app.state?.settings || {};
  const cs = Number(st.controlScale);
  const scale = (cs === 0.86 || cs === 1 || cs === 1.16) ? cs : 1;
  const mirror = st.mirrorControls === true;
  const mx = (x) => (mirror ? W - x : x);
  return {
    scale, mirror, s: scale,
    base: { x: mx(84), y: H - 84, r: 48 * scale, maxR: 46 * scale, knob: 22 * scale },
    attack: { x: mx(400), y: H - 92, r: 46 * scale },
    dodge: { x: mx(292), y: H - 64, r: 38 * scale },
  };
}

function ensureHill(app, modal) {
  if (modal.run) return modal.run;
  const res = Hcore.startHillRun(app.state, { withBento: !!modal.bento });
  if (!res.ok) {
    modal.run = { error: res.msg || '今天上不了山' };
    return modal.run;
  }
  const plan = res.plan;
  const run = {
    plan,
    wave: 0,
    enemy: null,
    defeated: [],
    seconds: 0,
    player: {
      x: W / 2, y: 430, hp: plan.hp, maxHp: plan.hpMax, atk: plan.atk, def: plan.def,
      dir: 'down', moveX: 0, moveY: 0, lastX: 0, lastY: -1, moving: false,
      atkCd: 0, atkAnim: 0, atkAngle: -Math.PI / 2, hitT: 0, iframes: 0,
      dashCd: 0, dashT: 0, dashX: 0, dashY: 0,
      attackHeld: false, bufAttack: 0, bufDash: 0, dodgeShoutCd: 0,
    },
    joy: { active: false, id: null, ox: 84, oy: H - 84, kx: 0, ky: 0, maxR: 46 },
    ghosts: [], particles: [], floaters: [], banner: null, shake: 0,
    endType: null, endDelay: 0, over: false, prevKeys: new Set(),
    started: 0,
  };
  modal.run = run;
  spawnEnemy(run, 0, true);
  modal.joy = run.joy;
  return run;
}

function spawnEnemy(run, waveIdx, first = false) {
  const def = run.plan.enemies[waveIdx];
  if (!def) return;
  const combo = HILL_COMBAT[def.enemyId] || HILL_COMBAT.slime;
  const rngX = first ? W / 2 : 120 + Math.random() * 240;
  run.wave = waveIdx;
  run.enemy = {
    enemyId: def.enemyId, name: def.name, elite: def.elite,
    hp: def.hp, maxHp: def.hp, atk: def.atk, def: def.def, xp: def.xp,
    x: rngX, y: 232 + Math.random() * 36,
    radius: combo.radius, scale: combo.scale, speed: combo.speed, range: combo.range,
    windup: combo.windup, recover: combo.recover, lunge: combo.lunge || 0,
    state: 'chase', stateT: 0, hitT: 0, kbx: 0, kby: 0, spawnT: first ? 0.35 : 0.45,
  };
  if (!first) {
    run.banner = { text: `第 ${waveIdx + 1}/${run.plan.enemies.length} 关 · ${def.name}${def.elite ? '（精英）' : ''}`, sub: def.elite ? '野猪王——小心它的冲撞！' : '来了！', t: 0, dur: 1.25 };
  }
}

function addFloater(run, x, y, text, color = '#FFF4DC', size = 18) {
  run.floaters.push({ x, y, text, color, size, t: 0, life: 0.75 });
}

function burst(run, x, y, colors, count = 8, speed = 150) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = speed * (0.35 + Math.random() * 0.8);
    run.particles.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, g: 320,
      t: 0, life: 0.4 + Math.random() * 0.35, size: 3 + Math.random() * 3.5,
      color: colors[i % colors.length],
    });
  }
}

function facing(run) {
  const p = run.player;
  let fx = p.moveX;
  let fy = p.moveY;
  if (Math.hypot(fx, fy) < 0.1 && run.enemy && run.enemy.hp > 0) {
    fx = run.enemy.x - p.x;
    fy = run.enemy.y - p.y;
  }
  if (Math.hypot(fx, fy) < 0.1) return { x: p.lastX || 0, y: p.lastY || -1 };
  const l = Math.hypot(fx, fy) || 1;
  return { x: fx / l, y: fy / l };
}

/** 闪避方向：优先摇杆/键盘方向；没推方向就自动朝远离敌人的方向翻滚 */
function dashDir(run) {
  const p = run.player;
  let dx = p.moveX;
  let dy = p.moveY;
  if (Math.hypot(dx, dy) < 0.15) {
    const en = run.enemy;
    if (en && en.hp > 0) {
      dx = p.x - en.x;
      dy = p.y - en.y;
      if (Math.hypot(dx, dy) < 1) { dx = -(p.lastX || 0); dy = -(p.lastY || -1); }
    } else {
      dx = -(p.lastX || 0);
      dy = -(p.lastY || -1);
    }
  }
  const l = Math.hypot(dx, dy) || 1;
  return { x: dx / l, y: dy / l };
}

function tryAttack(app, modal) {
  const run = modal.run;
  if (!run || run.over || run.error) return false;
  const p = run.player;
  if (p.atkCd > 0 || p.dashT > 0) return false;
  p.bufAttack = 0;
  let face = facing(run);
  const en = run.enemy;
  // 辅助瞄准：正移动时，若敌人位于前方 140px 内则自动修正挥锄方向
  if (en && en.hp > 0 && en.spawnT <= 0 && p.moving) {
    const ex = en.x - p.x;
    const ey = en.y - p.y;
    const ed = Math.hypot(ex, ey) || 1;
    if (ed < 140 && (ex * face.x + ey * face.y) / ed > 0.05) face = { x: ex / ed, y: ey / ed };
  }
  p.lastX = face.x; p.lastY = face.y;
  p.atkCd = ATTACK_CD; p.atkAnim = 0.2; p.atkAngle = Math.atan2(face.y, face.x);
  app.sfx.play('swing');
  if (!en || en.hp <= 0 || en.spawnT > 0) return true;
  const dx = en.x - p.x;
  const dy = en.y - p.y;
  const dist = Math.hypot(dx, dy) || 1;
  const dot = (dx * face.x + dy * face.y) / dist;
  const reach = ATTACK_REACH + en.radius;
  if (dist < reach && dot > 0.15) {
    let dmg = Math.max(1, Math.round(p.atk * (0.9 + Math.random() * 0.2)) - en.def);
    const crit = Math.random() < 0.12;
    if (crit) dmg = Math.round(dmg * 1.5);
    en.hp -= dmg;
    en.hitT = 0.16;
    const push = en.elite ? 8 : 14; // 轻击退，连挥不会把敌人一下打飞出攻击范围
    en.kbx += (dx / dist) * push;
    en.kby += (dy / dist) * push;
    addFloater(run, en.x, en.y - 40, `-${dmg}${crit ? '!' : ''}`, crit ? '#F2B441' : '#FFF4DC', crit ? 23 : 18);
    burst(run, en.x, en.y - 12, ['#F2B441', '#8cc084', '#FFF4DC'], crit ? 12 : 7);
    run.shake = Math.max(run.shake, crit ? 0.16 : 0.08);
    app.sfx.play('hitEnemy');
    if (en.hp <= 0) {
      run.defeated.push(en.enemyId);
      app.sfx.play('order');
      burst(run, en.x, en.y - 10, ['#F2B441', '#FFF4DC', '#8cc084', '#F4A259'], 18, 210);
      const last = run.defeated.length >= run.plan.enemies.length;
      run.banner = { text: `${en.name}被赶跑了！`, sub: last ? '三关全清，满载而归！' : '下一只马上来了…', t: 0, dur: 1.0 };
      run.enemy = null;
      run.endType = last ? 'victory' : 'next';
      run.endDelay = last ? 0.95 : 1.05;
    }
  }
  return true;
}

function requestAttack(app, modal) {
  const run = modal.run;
  if (!run || run.over || run.error) return;
  run.player.bufAttack = ATK_BUFFER;
  tryAttack(app, modal);
}

function tryDash(app, modal) {
  const run = modal.run;
  if (!run || run.over || run.error) return false;
  const p = run.player;
  if (p.dashCd > 0 || p.dashT > 0) return false;
  p.bufDash = 0;
  const d = dashDir(run);
  p.dashX = d.x; p.dashY = d.y; p.dashT = DASH_TIME; p.dashCd = DASH_CD;
  p.iframes = Math.max(p.iframes, DASH_TIME + DASH_IFRAME_EXTRA);
  p.atkAnim = 0; // 翻滚取消挥锄后摇
  p.lastX = d.x; p.lastY = d.y;
  p.dir = Math.abs(d.x) > Math.abs(d.y) ? (d.x > 0 ? 'right' : 'left') : (d.y > 0 ? 'down' : 'up');
  run.ghosts.push({ x: p.x, y: p.y, dir: p.dir, t: 0, life: 0.22 });
  app.sfx.play('jump');
  burst(run, p.x, p.y, ['#FFF4DC', '#c9e4a5'], 8, 110);
  return true;
}

function requestDash(app, modal) {
  const run = modal.run;
  if (!run || run.over || run.error) return;
  run.player.bufDash = DASH_BUFFER;
  tryDash(app, modal);
}

function hitPlayer(app, modal, run, enemy) {
  const p = run.player;
  if (run.over) return;
  if (p.iframes > 0) {
    // 翻滚无敌帧穿过攻击：给一个明确的“闪开”反馈
    if (p.dodgeShoutCd <= 0) {
      p.dodgeShoutCd = 0.45;
      addFloater(run, p.x, p.y - 58, '闪开！', '#FFE9A8', 17);
    }
    return;
  }
  let dmg = Math.max(1, Math.round(enemy.atk * (0.9 + Math.random() * 0.2)) - p.def);
  p.hp = Math.max(0, p.hp - dmg);
  p.iframes = 0.7;
  p.hitT = 0.2;
  const dx = p.x - enemy.x;
  const dy = p.y - enemy.y;
  const l = Math.hypot(dx, dy) || 1;
  const push = 26;
  p.x = clamp(p.x + (dx / l) * push, ARENA.x0, ARENA.x1);
  p.y = clamp(p.y + (dy / l) * push, ARENA.y0 + 20, ARENA.y1);
  run.shake = 0.3;
  addFloater(run, p.x, p.y - 52, `-${dmg}`, '#ffb3a8', 22);
  burst(run, p.x, p.y - 18, ['#e8675a', '#ffb3a8', '#FFF4DC'], 10);
  app.sfx.play('playerHurt');
  if (p.hp <= 0) endRun(app, modal, run, false, true);
}

function endRun(app, modal, run, victory, dead = false) {
  if (run.over) return;
  run.over = true;
  const s = app.state;
  const cur = run.enemy || run.plan.enemies[Math.min(run.wave, run.plan.enemies.length - 1)];
  const res = Hcore.settleHillRun(s, {
    plan: run.plan,
    defeated: run.defeated,
    hpLeft: run.player.hp,
    hpMax: run.player.maxHp,
    withBento: !!modal.bento,
    retreated: !victory,
    currentEnemyId: cur ? cur.enemyId : null,
    currentElite: cur ? !!cur.elite : false,
  });
  if (res.ok) {
    app.handleResult(res);
    if (res.result.xpInfo?.leveledUp) app.onLevelUp(res.result.xpInfo);
    if (res.result.companionUnlocked) {
      app.sfx.play('bigwin');
      app.confetti(W / 2, 260, 40);
    }
    if (victory) app.sfx.play('win');
    else if (dead) {
      app.sfx.play('lose');
      app.toastMsg('被抬下山了…… 好在战利品都还在', 'info');
    }
    app.replaceModal({ type: 'expResult', result: res.result });
  } else {
    app.toastMsg(res.msg || '下山失败', 'error');
    app.closeModal();
  }
}

// ------------------------------ 输入钩子（由 App 转交） ------------------------
export function onPointerDown(app, modal, p, e) {
  const run = modal.run;
  if (!run || run.error || run.over) return false;
  const L = hillLayout(app);
  const st = app.state?.settings || {};
  const dynamic = st.joyMode !== 'fixed';
  const side = L.mirror ? p.x > W - 252 : p.x < 252;
  const zone = dynamic
    ? (side && p.y > 250)
    : (side && p.y > H - 214 && (L.mirror ? p.x > W - 230 : p.x < 230));
  if (zone) {
    run.joy.active = true;
    run.joy.id = e.pointerId;
    run.joy.maxR = L.base.maxR;
    if (dynamic) {
      run.joy.ox = L.mirror ? clamp(p.x, W - 242, W - 50) : clamp(p.x, 50, 242);
      run.joy.oy = clamp(p.y, 260, H - 58);
    } else {
      run.joy.ox = L.base.x;
      run.joy.oy = L.base.y;
    }
    run.joy.kx = 0;
    run.joy.ky = 0;
    return true;
  }
  return false;
}

export function onPointerMove(app, modal, p, e) {
  const run = modal.run;
  if (!run?.joy?.active || e.pointerId !== run.joy.id) return;
  let dx = p.x - (Number.isFinite(run.joy.ox) ? run.joy.ox : 84);
  let dy = p.y - (Number.isFinite(run.joy.oy) ? run.joy.oy : H - 84);
  const len = Math.hypot(dx, dy);
  const maxR = run.joy.maxR || 46;
  if (len > maxR) { dx = (dx / len) * maxR; dy = (dy / len) * maxR; }
  run.joy.kx = dx;
  run.joy.ky = dy;
}

export function onPointerUp(app, modal, p, e) {
  const run = modal.run;
  if (run?.joy?.active && e.pointerId === run.joy.id) {
    run.joy.active = false;
    run.joy.id = null;
    run.joy.kx = 0;
    run.joy.ky = 0;
  }
}

// ------------------------------ 更新 -----------------------------------------
export function updateHill(app, modal, dt) {
  const run = ensureHill(app, modal);
  if (!run || run.error || run.over) return;
  const p = run.player;
  run.started += dt;
  run.seconds += dt;

  // 键盘边沿触发（J/空格 挥锄，K/Shift 闪避）
  const keys = app.keys || new Set();
  const has = (...ks) => ks.some((k) => keys.has(k));
  const had = (...ks) => ks.some((k) => run.prevKeys.has(k));
  if (has('j', ' ') && !had('j', ' ')) requestAttack(app, modal);
  if (has('k', 'shift') && !had('k', 'shift')) requestDash(app, modal);
  run.prevKeys = new Set(keys);

  // 输入方向
  const joyR = run.joy.maxR || 46;
  let ix = run.joy.kx / joyR;
  let iy = run.joy.ky / joyR;
  if (Math.hypot(ix, iy) < 0.15) {
    ix = 0; iy = 0;
    if (has('a', 'arrowleft')) ix -= 1;
    if (has('d', 'arrowright')) ix += 1;
    if (has('w', 'arrowup')) iy -= 1;
    if (has('s', 'arrowdown')) iy += 1;
  }
  const imag = Math.hypot(ix, iy);
  if (imag > 1) { ix /= imag; iy /= imag; }
  p.moveX = ix; p.moveY = iy;
  p.moving = imag > 0.15;

  // 玩家移动 / 冲刺
  if (p.dashT > 0) {
    p.dashT -= dt;
    p.x += p.dashX * DASH_SPEED * dt;
    p.y += p.dashY * DASH_SPEED * dt;
    const lg = run.ghosts[run.ghosts.length - 1];
    if (!lg || Math.hypot(lg.x - p.x, lg.y - p.y) > 14) {
      run.ghosts.push({ x: p.x, y: p.y, dir: p.dir, t: 0, life: 0.2 });
    }
    if (Math.random() < dt * 60) burst(run, p.x, p.y - 16, ['#FFF4DC', '#c9e4a5'], 1, 40);
  } else if (p.moving) {
    p.x += ix * PLAYER_SPEED * dt;
    p.y += iy * PLAYER_SPEED * dt;
    p.lastX = ix; p.lastY = iy;
    if (Math.abs(ix) > Math.abs(iy)) p.dir = ix > 0 ? 'right' : 'left';
    else p.dir = iy > 0 ? 'down' : 'up';
  }
  p.x = clamp(p.x, ARENA.x0 + 8, ARENA.x1 - 8);
  p.y = clamp(p.y, ARENA.y0 + 26, ARENA.y1);
  p.atkCd = Math.max(0, p.atkCd - dt);
  p.atkAnim = Math.max(0, p.atkAnim - dt);
  p.hitT = Math.max(0, p.hitT - dt);
  p.iframes = Math.max(0, p.iframes - dt);
  p.dashCd = Math.max(0, p.dashCd - dt);
  p.dodgeShoutCd = Math.max(0, p.dodgeShoutCd - dt);
  for (const g of run.ghosts) g.t += dt;
  run.ghosts = run.ghosts.filter((g) => g.t < g.life);

  // 输入缓冲 + 按住连挥：触屏/键盘都不再“按了没反应”
  if (p.bufAttack > 0) {
    p.bufAttack = Math.max(0, p.bufAttack - dt);
    if (p.atkCd <= 0 && p.dashT <= 0) tryAttack(app, modal);
  }
  if (p.bufDash > 0) {
    p.bufDash = Math.max(0, p.bufDash - dt);
    if (p.dashCd <= 0 && p.dashT <= 0) tryDash(app, modal);
  }
  if ((p.attackHeld || has('j', ' ')) && p.atkCd <= 0 && p.dashT <= 0) tryAttack(app, modal);

  // 敌人 AI
  const en = run.enemy;
  if (en) {
    en.spawnT = Math.max(0, en.spawnT - dt);
    en.hitT = Math.max(0, en.hitT - dt);
    if (en.kbx || en.kby) {
      en.x += en.kbx; en.y += en.kby;
      en.kbx *= 0.58; en.kby *= 0.58;
      if (Math.abs(en.kbx) < 0.4) en.kbx = 0;
      if (Math.abs(en.kby) < 0.4) en.kby = 0;
    }
    en.x = clamp(en.x, ARENA.x0 + 20, ARENA.x1 - 20);
    en.y = clamp(en.y, ARENA.y0 + 24, ARENA.y1 - 12);
    if (en.spawnT <= 0) {
      const dx = p.x - en.x;
      const dy = p.y - en.y;
      const dist = Math.hypot(dx, dy) || 1;
      if (en.state === 'chase') {
        if (dist > en.range + 6) {
          en.x += (dx / dist) * en.speed * dt;
          en.y += (dy / dist) * en.speed * dt;
        }
        // 保持一点距离感：距离过近也停一下
        if (dist <= en.range + 6) { en.state = 'windup'; en.stateT = en.windup; app.sfx.play('tick'); }
      } else if (en.state === 'windup') {
        en.stateT -= dt;
        if (en.stateT <= 0) {
          // 出手：带冲撞的敌人先往前顶一段
          if (en.lunge > 0) {
            const step = Math.min(en.lunge, Math.max(0, dist - en.radius - 14));
            en.x += (dx / dist) * step;
            en.y += (dy / dist) * step;
          }
          const dx2 = p.x - en.x;
          const dy2 = p.y - en.y;
          if (Math.hypot(dx2, dy2) < en.range + 18) hitPlayer(app, modal, run, en);
          en.state = 'recover';
          en.stateT = en.recover;
        }
      } else if (en.state === 'recover') {
        en.stateT -= dt;
        if (en.stateT <= 0) en.state = 'chase';
      }
    }
  } else if (run.endDelay > 0) {
    run.endDelay -= dt;
    if (run.endDelay <= 0) {
      if (run.endType === 'victory') { endRun(app, modal, run, true, false); return; }
      if (run.endType === 'next') spawnEnemy(run, run.wave + 1, false);
    }
  }

  // 横幅 / 粒子 / 飘字
  if (run.banner) {
    run.banner.t += dt;
    if (run.banner.t > run.banner.dur) run.banner = null;
  }
  if (run.shake > 0) run.shake = Math.max(0, run.shake - dt);
  for (const q of run.particles) {
    q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vy += q.g * dt;
  }
  run.particles = run.particles.filter((q) => q.t < q.life);
  for (const f of run.floaters) f.t += dt;
  run.floaters = run.floaters.filter((f) => f.t < f.life);
}

// ------------------------------ 绘制 -----------------------------------------
export function drawHill(app, modal) {
  const run = ensureHill(app, modal);
  const ctx = app.ctx;
  if (!run || run.error) {
    ctx.fillStyle = 'rgba(20,26,20,0.8)';
    ctx.fillRect(0, 0, W, H);
    app.panel(40, 300, W - 80, 220, { fill: C.paper, border: C.border, radius: 18, line: 3, lift: 5 });
    app.pixel('上不了山', W / 2, 350, { size: 26, color: C.ink, align: 'center', baseline: 'middle' });
    app.paragraph(run?.error || '今天远征次数用完了', 70, 392, W - 140, { size: 14, color: C.inkSoft, align: 'center', lineHeight: 22 });
    app.button({ x: W / 2 - 100, y: 446, w: 200, h: 48, label: '返回村子', style: 'primary', size: 17, id: 'hill:back', onClick: () => app.closeModal() });
    return;
  }
  const p = run.player;
  const t = app.t;

  // 背景：林间空地
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#2f4a36');
  bg.addColorStop(0.5, '#33553a');
  bg.addColorStop(1, '#263f2e');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  // 四周树冠
  for (let i = 0; i < 16; i++) {
    const side = i % 4;
    let cx; let cy;
    if (side === 0) { cx = 30 + i * 28; cy = 134 + (i % 2) * 10; }
    else if (side === 1) { cx = 30 + i * 28; cy = 648 + (i % 2) * 12; }
    else if (side === 2) { cx = 18 + (i % 2) * 8; cy = 170 + i * 30; }
    else { cx = 462 - (i % 2) * 8; cy = 170 + i * 30; }
    ctx.fillStyle = i % 2 ? '#3f6b4f' : '#4a7a57';
    ctx.beginPath(); ctx.arc(cx, cy, 30 + (i % 3) * 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.beginPath(); ctx.arc(cx - 8, cy - 8, 12, 0, Math.PI * 2); ctx.fill();
  }
  // 草地空地椭圆
  ctx.fillStyle = '#6fa062';
  ctx.beginPath(); ctx.ellipse(W / 2, 396, 222, 262, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#7fb06c';
  ctx.beginPath(); ctx.ellipse(W / 2, 392, 204, 242, 0, 0, Math.PI * 2); ctx.fill();
  // 草地纹理
  ctx.strokeStyle = 'rgba(47,91,67,0.35)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 26; i++) {
    const gx = 60 + ((i * 73) % 360);
    const gy = 170 + ((i * 97) % 440);
    ctx.beginPath();
    ctx.moveTo(gx, gy); ctx.lineTo(gx - 3, gy - 5);
    ctx.moveTo(gx + 4, gy); ctx.lineTo(gx + 4, gy - 6);
    ctx.moveTo(gx + 8, gy); ctx.lineTo(gx + 11, gy - 5);
    ctx.stroke();
  }
  // 场地边界虚线圈
  ctx.save();
  ctx.setLineDash([8, 8]);
  ctx.strokeStyle = 'rgba(255,244,220,0.16)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(W / 2, 392, 214, 252, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();

  const sx = run.shake > 0 ? Math.sin(run.shake * 95) * 5 : 0;
  const sy = run.shake > 0 ? Math.cos(run.shake * 80) * 3 : 0;
  ctx.save();
  ctx.translate(sx, sy);

  // 敌人
  const en = run.enemy;
  if (en) {
    const spawnK = clamp01(1 - en.spawnT / 0.45);
    const wob = en.state === 'windup' ? Math.sin(t * 46) * 2.5 : 0;
    ctx.save();
    ctx.globalAlpha = spawnK;
    // 影子
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath(); ctx.ellipse(en.x, en.y + 4, en.radius * 1.25, en.radius * 0.45, 0, 0, Math.PI * 2); ctx.fill();
    // 预警圈
    if (en.state === 'windup') {
      const k = 1 - clamp01(en.stateT / en.windup);
      const R = en.radius + 16 + (1 - k) * 12;
      ctx.fillStyle = `rgba(232,103,90,${0.04 + 0.11 * k})`;
      ctx.beginPath(); ctx.arc(en.x, en.y, R, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = `rgba(232,103,90,${0.35 + 0.45 * k})`;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(en.x, en.y, R, 0, Math.PI * 2); ctx.stroke();
      app.pixel('!', en.x, en.y - en.radius * 2.2 - 10, { size: 26, color: '#ffb3a8', align: 'center', baseline: 'middle', stroke: 'rgba(43,35,24,0.85)', strokeWidth: 5 });
    }
    const sc = en.scale * (en.elite ? 1.05 : 1);
    drawSprite(ctx, `enemy_${en.enemyId}`, en.x + wob, en.y - 6, {
      scale: sc * (0.9 + 0.1 * spawnK),
      alpha: en.hitT > 0 ? 0.55 : 1,
    });
    // 受击白闪
    if (en.hitT > 0) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.35 * (en.hitT / 0.16);
      ctx.fillStyle = '#FFF4DC';
      ctx.beginPath(); ctx.arc(en.x, en.y - en.radius * 0.9, en.radius * 1.15, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    // 敌人血条
    const bw = en.elite ? 96 : 76;
    const bx = en.x - bw / 2;
    const by = en.y - en.radius * 2.3 - 26;
    app.fillRoundRect(bx - 2, by - 2, bw + 4, 12, 6, 'rgba(30,22,16,0.72)');
    app.fillRoundRect(bx, by, Math.max(2, bw * clamp01(en.hp / en.maxHp)), 8, 4, en.elite ? '#e8675a' : '#f2b441');
    app.pixel(`${en.name}${en.elite ? ' · 精英' : ''}  ${Math.max(0, Math.ceil(en.hp))}/${en.maxHp}`, en.x, by - 12, { size: 13, color: '#FFF4DC', align: 'center', baseline: 'middle', stroke: 'rgba(30,22,16,0.8)', strokeWidth: 4 });
    ctx.restore();
  }

  // 闪避残影
  for (const g of run.ghosts) {
    const k = clamp01(1 - g.t / g.life);
    ctx.save();
    ctx.globalAlpha = 0.34 * k;
    ctx.translate(g.x, g.y);
    ctx.scale(1.32 * 0.76, 1.32 * 0.76);
    try { drawFarmer(app, 0, 0, g.dir, true, 0, false, false); } catch (e) { /* ignore */ }
    ctx.restore();
  }

  // 玩家
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath(); ctx.ellipse(p.x, p.y + 6, 22, 8, 0, 0, Math.PI * 2); ctx.fill();
  // 无敌闪白 / 受伤闪红
  const blink = p.iframes > 0 && p.dashT <= 0 && Math.floor(t * 18) % 2 === 0;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(1.32 * 0.76, 1.32 * 0.76); // drawFarmer 本身约 1x，放大一点
  ctx.globalAlpha = blink ? 0.5 : 1;
  try {
    drawFarmer(app, 0, 0, p.dir, p.moving || p.dashT > 0, t, false, false);
  } catch (e) { /* ignore */ }
  ctx.restore();
  if (p.hitT > 0) {
    ctx.strokeStyle = `rgba(232,103,90,${0.7 * (p.hitT / 0.28)})`;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(p.x, p.y - 22, 26, 0, Math.PI * 2); ctx.stroke();
  }
  // 挥锄弧光
  if (p.atkAnim > 0) {
    const k = clamp01(p.atkAnim / 0.2);
    ctx.save();
    ctx.translate(p.x, p.y - 20);
    ctx.rotate(p.atkAngle);
    ctx.globalAlpha = 0.85 * k;
    ctx.strokeStyle = '#FFF4DC';
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, 62 + (1 - k) * 12, -0.95, 0.95);
    ctx.stroke();
    ctx.strokeStyle = '#F2B441';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(0, 0, 70 + (1 - k) * 12, -0.8, 0.8);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  // 粒子
  for (const q of run.particles) {
    ctx.save();
    ctx.globalAlpha = clamp01(1 - q.t / q.life);
    ctx.fillStyle = q.color;
    ctx.fillRect(q.x - q.size / 2, q.y - q.size / 2, q.size, q.size);
    ctx.restore();
  }
  // 飘字
  for (const f of run.floaters) {
    const k = f.t / f.life;
    ctx.save();
    ctx.globalAlpha = 1 - k * k;
    app.pixel(f.text, f.x, f.y - k * 34, { size: f.size, color: f.color, align: 'center', baseline: 'middle', stroke: 'rgba(43,35,24,0.85)', strokeWidth: 5 });
    ctx.restore();
  }
  ctx.restore();

  // 顶部 HUD
  ctx.fillStyle = 'rgba(24,32,24,0.6)';
  app.roundRectPath(10, 10, W - 20, 112, 16);
  ctx.fill();
  app.pixel(`后山 · 亲自上山`, 26, 32, { size: 16, color: '#FFF4DC', baseline: 'middle' });
  app.pill(166, 20, 68, 24, { fill: 'rgba(255,244,220,0.18)', text: `第 ${Math.min(run.wave + 1, 3)}/${run.plan.enemies.length} 关`, color: '#FFF4DC', size: 12.5 });
  app.text(`用时 ${run.seconds.toFixed(0)} 秒`, W - 90, 32, { size: 12.5, weight: 600, color: 'rgba(255,244,220,0.82)', align: 'right', baseline: 'middle' });
  // 撤退按钮
  app.fillRoundRect(W - 72, 18, 52, 30, 9, 'rgba(255,244,220,0.18)');
  app.pixel('撤退', W - 46, 34, { size: 13, color: '#FFF4DC', align: 'center', baseline: 'middle' });
  if (!run.over) app.addHit('hill:retreat', W - 74, 14, 58, 38, () => endRun(app, modal, run, false, false), { sound: 'click' });

  // 生命条
  app.text('你', 26, 64, { size: 13, weight: 700, color: '#FFF4DC', baseline: 'middle' });
  app.fillRoundRect(48, 57, 190, 13, 6.5, 'rgba(255,244,220,0.18)');
  const hpK = clamp01(p.hp / p.maxHp);
  app.fillRoundRect(48, 57, Math.max(6, 190 * hpK), 13, 6.5, hpK > 0.5 ? '#8cc084' : hpK > 0.25 ? '#F2B441' : '#e8675a');
  app.text(`${p.hp}/${p.maxHp}`, 246, 64, { size: 12.5, weight: 700, color: '#FFF4DC', baseline: 'middle' });
  // 伙伴
  if (run.plan.companion) {
    drawSprite(ctx, run.plan.companion.sprite || 'pet_radish', 322, 64, { scale: 1.6 });
    app.text(run.plan.companion.name, 344, 64, { size: 12.5, weight: 600, color: '#FFE9A8', baseline: 'middle' });
  }
  // 便当 / 攻击
  app.text(`攻击 ${run.plan.atk}${modal.bento ? ' · 吃饱了' : ''}`, 26, 96, { size: 12, weight: 600, color: 'rgba(255,244,220,0.78)', baseline: 'middle' });
  // 当前敌人
  if (en) {
    app.text(`${en.name}${en.elite ? '（精英）' : ''}`, 190, 96, { size: 12.5, weight: 700, color: en.elite ? '#ffb3a8' : '#FFF4DC', baseline: 'middle' });
    app.fillRoundRect(300, 90, 130, 10, 5, 'rgba(255,244,220,0.18)');
    app.fillRoundRect(300, 90, Math.max(4, 130 * clamp01(en.hp / en.maxHp)), 10, 5, en.elite ? '#e8675a' : '#F2B441');
  } else if (run.endDelay > 0) {
    app.text(run.endType === 'victory' ? '全部击退！' : '下一只正在靠近…', 190, 96, { size: 12.5, weight: 700, color: '#FFE9A8', baseline: 'middle' });
  }

  // 操作提示
  app.text('摇杆移动 · 按住挥锄 · 闪避朝摇杆方向翻滚（无敌）', W / 2, 676, { size: 12, weight: 600, color: 'rgba(255,255,255,0.85)', align: 'center', baseline: 'middle', stroke: 'rgba(24,32,24,0.7)', strokeWidth: 3 });

  // 横幅
  if (run.banner) {
    const b = run.banner;
    const k = clamp01(b.t / 0.16);
    const alpha = Math.min(k, clamp01((b.dur - b.t) / 0.22));
    ctx.save();
    ctx.globalAlpha = alpha;
    app.fillRoundRect(W / 2 - 150, 172, 300, 54, 14, 'rgba(43,35,24,0.86)');
    app.strokeRoundRect(W / 2 - 150, 172, 300, 54, 14, '#F2B441', 2.5);
    app.pixel(b.text, W / 2, 191, { size: 18, color: '#FFE9A8', align: 'center', baseline: 'middle' });
    app.text(b.sub || '', W / 2, 213, { size: 11.5, weight: 600, color: '#FFF4DC', align: 'center', baseline: 'middle' });
    ctx.restore();
  }

  // 底部控件：摇杆 + 挥锄 + 闪避（跟随设置里的摇杆方式 / 按键大小 / 左右镜像）
  const L = hillLayout(app);
  const sc = L.s;
  const jx = run.joy.active && Number.isFinite(run.joy.ox) ? run.joy.ox : L.base.x;
  const jy = run.joy.active && Number.isFinite(run.joy.oy) ? run.joy.oy : L.base.y;
  const jr = L.base.r;
  ctx.fillStyle = 'rgba(43,35,24,0.3)';
  ctx.beginPath(); ctx.arc(jx, jy, jr, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = run.joy.active ? 'rgba(255,233,168,0.62)' : 'rgba(255,244,220,0.35)';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(jx, jy, Math.max(6, jr - 2 * sc), 0, Math.PI * 2); ctx.stroke();
  const kx = jx + (run.joy.active ? run.joy.kx : 0);
  const ky = jy + (run.joy.active ? run.joy.ky : 0);
  const knob = L.base.knob;
  ctx.fillStyle = '#3a2a1a';
  ctx.beginPath(); ctx.arc(kx, ky + 4, knob, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = C.border;
  ctx.beginPath(); ctx.arc(kx, ky, knob, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = run.joy.active ? '#F2D9A4' : C.paper;
  ctx.beginPath(); ctx.arc(kx, ky, Math.max(4, knob - 5 * sc), 0, Math.PI * 2); ctx.fill();

  // 挥锄键（按下即出招，按住自动连挥）
  const ax = L.attack.x; const ay = L.attack.y; const ar = L.attack.r;
  const aPressed = app.activeHit && app.activeHit.id === 'hill:attack';
  const aCd = p.atkCd > 0;
  ctx.fillStyle = aCd ? '#5a4a3a' : '#1F3A16';
  ctx.beginPath(); ctx.arc(ax, ay + (aPressed ? 3 : 0) + 5, ar, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#182c11';
  ctx.beginPath(); ctx.arc(ax, ay + (aPressed ? 3 : 0), ar, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = aCd ? '#8a7a66' : C.green;
  ctx.beginPath(); ctx.arc(ax, ay + (aPressed ? 3 : 0), ar - 4, 0, Math.PI * 2); ctx.fill();
  app.pixel('挥锄', ax, ay + (aPressed ? 3 : 0) + 1, { size: Math.round(22 * sc), color: '#FFF4DC', align: 'center', baseline: 'middle' });
  app.addHit('hill:attack', ax - ar, ay - ar + 4, ar * 2, ar * 2, null, {
    sound: 'none',
    onDown: () => {
      if (run && !run.over) run.player.attackHeld = true;
      requestAttack(app, modal);
    },
    onUp: () => { if (run) run.player.attackHeld = false; },
  });
  // 闪避键（按下立即翻滚，冷却环显示剩余时间）
  const dx = L.dodge.x; const dy = L.dodge.y; const dr = L.dodge.r;
  const dCd = p.dashCd > 0;
  ctx.fillStyle = dCd ? '#5a4a3a' : '#7a4a1a';
  ctx.beginPath(); ctx.arc(dx, dy + 4, dr, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = dCd ? '#8a7a66' : C.orange;
  ctx.beginPath(); ctx.arc(dx, dy, dr - 3 * sc, 0, Math.PI * 2); ctx.fill();
  if (dCd) {
    const ratio = clamp01(p.dashCd / DASH_CD);
    ctx.strokeStyle = 'rgba(255,244,220,0.28)';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(dx, dy, dr - 1, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#FFE9A8';
    ctx.beginPath(); ctx.arc(dx, dy, dr - 1, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - ratio)); ctx.stroke();
  } else {
    ctx.strokeStyle = 'rgba(255,233,168,0.65)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(dx, dy, dr + 2 * sc, 0, Math.PI * 2); ctx.stroke();
  }
  app.pixel('闪避', dx, dy + 1, { size: Math.max(13, Math.round(17 * sc)), color: dCd ? '#3a3026' : '#3A2410', align: 'center', baseline: 'middle' });
  app.addHit('hill:dash', dx - dr - 4, dy - dr - 4, dr * 2 + 8, dr * 2 + 8, null, {
    sound: 'none',
    onDown: () => requestDash(app, modal),
  });
}
