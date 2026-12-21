// ---------------------------------------------------------------------------
// 出村送货 · 伪 3D 公路驾驶小游戏（弹窗内全屏）
// 玩法：自动前进，左右转向跟着弯道走；躲开石块/路锥/过路鸡/水坑；
//       到站自动卸货，抵达终点后按完好度 + 零货损 + 提前到达 + 车辆小费结算。
// 逻辑结算复用 core/actions.js 的 buildDriveRoute / completeDeliveryRun
// ---------------------------------------------------------------------------
import { C, W, H, FONT_PIXEL } from './framework.js';
import { track } from '../core/telemetry.js';
import { drawSprite } from './sprites.js';
import * as A from '../core/actions.js';
import { DRIVE, ITEMS, DESTINATIONS } from '../core/data.js';
import { createRng, hashString } from '../core/rng.js';

const HORIZON = 268;
const roadBottom = () => H - 112;
const VIEW = DRIVE.viewDist;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const clamp01 = (v) => clamp(v, 0, 1);

/** 公路中心线（道路宽度单位）：随路程变化的正弦弯道 */
function curveAt(z) {
  return Math.sin(z * 0.0042) * 0.95 + Math.sin(z * 0.0105 + 1.3) * 0.32;
}

function project(d) {
  const t = clamp01(d / VIEW);
  const s = Math.pow(1 - t, 1.5);
  return {
    s,
    y: HORIZON + (roadBottom() - HORIZON) * s,
    halfW: 250 * s,
  };
}

function screenX(worldX, playerWorldX, halfW) {
  return W / 2 + (worldX - playerWorldX) * halfW;
}

function ensureDrive(app, modal) {
  if (modal.drive) return modal.drive;
  const s = app.state;
  const route = A.buildDriveRoute(s);
  const totalDist = Math.max(200, route.totalDist || 520);
  const rng = createRng(hashString('drive:' + s.day + ':' + route.stops.map((x) => x.destName).join('|')));
  const obstacles = [];
  let z = 150;
  while (z < totalDist - 70) {
    // 障碍之间的间距随距离略变密
    const gap = 58 + rng.next() * 44;
    const kinds = DRIVE.obstacleKinds;
    const kind = kinds[Math.floor(rng.next() * kinds.length)];
    // 每个障碍选一条"车道"（留出至少半条路可过）
    const lane = [-0.62, 0, 0.62][Math.floor(rng.next() * 3)] + (rng.next() - 0.5) * 0.12;
    obstacles.push({ z, x: lane, kind: kind.id, w: kind.w, damage: kind.damage, hit: false, passed: false, prevD: null });
    z += gap;
  }
  const scenery = [];
  let sz = 20;
  let idx = 0;
  const types = ['tree', 'tree', 'house', 'pole', 'tree', 'sign', 'bush', 'tree'];
  while (sz < totalDist + VIEW) {
    for (const side of [-1, 1]) {
      if (rng.next() < 0.82) {
        scenery.push({
          z: sz + (side > 0 ? 16 : 0),
          side,
          type: types[Math.floor(rng.next() * types.length)],
          seed: Math.floor(rng.next() * 1000) + idx,
          offset: 1.45 + rng.next() * 0.9,
        });
      }
    }
    sz += 34;
    idx += 1;
  }
  modal.drive = {
    phase: 'drive',
    route, totalDist,
    dist: 0, speed: DRIVE.baseSpeed * 0.85,
    playerX: curveAt(0), // 玩家在"道路世界坐标"里的横向位置（跟随弯道）
    condition: 1, armorLeft: route.vehicle.armor || 1, hits: 0,
    time: 0, timeLeft: DRIVE.timeLimit,
    obstacles, scenery,
    stops: route.stops, nextStopIdx: 0, deliveredStops: [],
    banner: null, toasts: [], parts: [],
    shake: 0, offroadT: 0, offroadSfxT: 0, result: null,
    partT: 0, started: true, endT: 0,
  };
  modal.hold = { left: new Set(), right: new Set() };
  return modal.drive;
}

function pushParts(dr, x, y, colors, count = 14, opts = {}) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = (opts.speed || 180) * (0.3 + Math.random() * 0.8);
    dr.parts.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (opts.up || 90),
      g: opts.gravity ?? 380, t: 0, life: 0.45 + Math.random() * 0.4,
      size: 4 + Math.random() * 4, color: colors[i % colors.length],
    });
  }
}

// ------------------------------ 更新 -----------------------------------------
export function updateDrive(app, modal, dt) {
  const dr = ensureDrive(app, modal);
  if (modal.hold) {
    // 指针集合由事件维护；键盘在下面单独判断
  }
  if (dr.shake > 0) dr.shake = Math.max(0, dr.shake - dt);
  if (dr.banner) {
    dr.banner.t += dt;
    if (dr.banner.t > dr.banner.dur) dr.banner = null;
  }
  for (const t of dr.toasts) t.t += dt;
  dr.toasts = dr.toasts.filter((t) => t.t < t.dur);
  for (const p of dr.parts) {
    p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.g * dt;
  }
  dr.parts = dr.parts.filter((p) => p.t < p.life);

  if (dr.phase !== 'drive') return;
  const s = app.state;
  const k = app.keys;
  const leftHeld = (modal.hold?.left?.size || 0) > 0 || k.has('a') || k.has('arrowleft');
  const rightHeld = (modal.hold?.right?.size || 0) > 0 || k.has('d') || k.has('arrowright');
  let steer = (rightHeld ? 1 : 0) - (leftHeld ? 1 : 0);
  if (!steer && dr.nudgeT > 0) { steer = dr.nudgeDir; dr.nudgeT = Math.max(0, dr.nudgeT - dt); }
  dr.steerInput = steer;

  dr.time += dt;
  dr.timeLeft = Math.max(0, DRIVE.timeLimit - dr.time);

  // 转向
  dr.playerX += steer * DRIVE.steerSpeed * dt;
  dr.playerX = clamp(dr.playerX, -2.6, 2.6);

  // 是否冲出路面：玩家横向位置 vs 当前脚下道路中心
  const roadCenterHere = curveAt(dr.dist);
  const off = Math.abs(dr.playerX - roadCenterHere) > 0.9;
  dr.offroad = off;
  const baseSpeed = DRIVE.baseSpeed;
  const targetSpeed = off ? baseSpeed * DRIVE.offroadSlow : baseSpeed;
  if (dr.speed < targetSpeed) {
    dr.speed = Math.min(targetSpeed, dr.speed + baseSpeed * 0.55 * DRIVE.slowRecover * dt);
  } else if (!dr.slowT || dr.slowT <= 0) {
    dr.speed = Math.max(targetSpeed, dr.speed - baseSpeed * 0.5 * dt);
  }
  if (dr.slowT > 0) {
    dr.slowT -= dt;
    if (dr.slowT <= 0) dr.slowT = 0;
  }
  if (off) {
    dr.offroadT += dt;
    dr.offroadSfxT -= dt;
    if (dr.offroadSfxT <= 0) { dr.offroadSfxT = 0.45; app.sfx.play('offroad'); }
    if (Math.random() < dt * 14) pushParts(dr, W / 2 + (Math.random() - 0.5) * 90, H - 149, ['#b9a888', '#8fbf76', '#d9c9a8'], 2, { speed: 70, up: 30, gravity: 160 });
  } else {
    dr.offroadT = 0;
  }

  // 前进
  dr.dist += dr.speed * dt;

  // 障碍碰撞（检测跨过 z = dist + 10 的平面）
  const playerX = dr.playerX;
  for (const ob of dr.obstacles) {
    const d = ob.z - dr.dist;
    if (ob.hit || ob.passed) { ob.prevD = d; continue; }
    if (ob.prevD === null) { ob.prevD = d; continue; }
    if (ob.prevD > 10 && d <= 10 && d > -30) {
      const gap = Math.abs(ob.x + curveAt(ob.z) - playerX);
      const limit = ob.w / 2 + 0.16;
      if (gap < limit) {
        ob.hit = true;
        if (ob.kind === 'puddle') {
          dr.speed *= 0.62; dr.slowT = 0.9; dr.shake = 0.22;
          app.sfx.play('water');
          dr.banner = { text: '溅了一身水！', sub: '车速慢了一下（不伤货）', t: 0, dur: 1.0, color: '#9fe0ef' };
          pushParts(dr, W / 2, 650, ['#74bcc7', '#c9eef6', '#4f8792'], 16, { speed: 150, up: 100 });
        } else {
          dr.hits += 1;
          dr.speed *= DRIVE.hitSlow; dr.slowT = 1.0; dr.shake = 0.32;
          app.sfx.play('crash');
          const kindName = DRIVE.obstacleKinds.find((x) => x.id === ob.kind)?.name || '障碍';
          let sub = '';
          if (dr.armorLeft > 0) {
            dr.armorLeft -= 1;
            sub = `车身扛住了（护甲剩 ${dr.armorLeft}）`;
          } else {
            const before = dr.condition;
            dr.condition = Math.max(0.2, dr.condition - DRIVE.damagePerHit);
            sub = `货物完好度 ${Math.round(before * 100)}% → ${Math.round(dr.condition * 100)}%`;
            pushParts(dr, W / 2, 640, ['#e8675a', '#f2b441', '#FFF4DC'], 14, { speed: 170, up: 110 });
          }
          dr.banner = { text: `撞上${kindName}！`, sub, t: 0, dur: 1.25, color: '#ffb3a8' };
        }
      }
    }
    if (d < -18 && !ob.hit) ob.passed = true;
    ob.prevD = d;
  }

  // 到站卸货
  while (dr.nextStopIdx < dr.stops.length && dr.dist >= dr.stops[dr.nextStopIdx].dist) {
    const st = dr.stops[dr.nextStopIdx];
    dr.deliveredStops.push(st);
    dr.nextStopIdx += 1;
    dr.banner = { text: `送达 ${st.destName}！`, sub: `卸下 ${st.orders.length} 单货 · 继续前往下一站`, t: 0, dur: 1.6, color: '#a8e6a0' };
    pushParts(dr, W / 2, 560, ['#F2B441', '#FFF4DC', '#8cc084', '#F4A259'], 26, { speed: 230, up: 160 });
    dr.stopFlash = 0.5;
    app.sfx.play('pass');
    if (dr.nextStopIdx >= dr.stops.length) {
      finishDrive(app, modal, dr);
      return;
    }
  }
  if (dr.timeLeft <= 0 && dr.nextStopIdx < dr.stops.length) {
    // 超时：迟到送达，无速度奖励
    dr.dist = dr.totalDist;
    dr.nextStopIdx = dr.stops.length;
    dr.late = true;
    finishDrive(app, modal, dr);
  }
}

function finishDrive(app, modal, dr) {
  if (dr.phase !== 'drive') return;
  const s = app.state;
  const timeRatio = dr.late ? 0 : clamp01((DRIVE.timeLimit - dr.time) / (DRIVE.timeLimit * 0.55));
  const clean = dr.condition >= 0.999 && dr.hits === 0;
  const res = A.completeDeliveryRun(s, {
    condition: dr.condition, timeRatio, clean, hits: dr.hits,
  });
  if (res.ok) { track('delivery_done', { coins: res.coins, clean: !!res.clean, hits: dr.hits }); app.handleResult(res); }
  dr.result = res.ok ? res : { ok: false, msg: res.msg };
  dr.phase = 'result';
  dr.endT = 0;
  if (res.ok) {
    app.sfx.play(res.clean ? 'bigwin' : 'order');
    pushParts(dr, W / 2, 300, ['#F2B441', '#FFF4DC', '#8cc084', '#F4A259', '#74bcc7'], 60, { speed: 260, up: 180, gravity: 260 });
  }
}

// ------------------------------ 绘制 -----------------------------------------
export function drawDrive(app, modal) {
  const dr = ensureDrive(app, modal);
  const ctx = app.ctx;
  const s = app.state;
  const t = app.t;

  // 天空
  const sky = ctx.createLinearGradient(0, 0, 0, HORIZON + 40);
  sky.addColorStop(0, '#7fb6dd');
  sky.addColorStop(0.55, '#a9d3e6');
  sky.addColorStop(1, '#e6f1dc');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, HORIZON + 40);
  // 太阳
  ctx.fillStyle = 'rgba(255,238,190,0.9)';
  ctx.beginPath(); ctx.arc(404, 176, 34, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,246,214,0.35)';
  ctx.beginPath(); ctx.arc(404, 176, 48, 0, Math.PI * 2); ctx.fill();
  // 云
  for (let i = 0; i < 4; i++) {
    const cxp = ((i * 150 - dr.dist * (2.5 + i * 0.4) + t * 6) % 640 + 640) % 640 - 80;
    const cyp = 126 + (i % 2) * 38;
    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ctx.beginPath();
    ctx.arc(cxp, cyp, 22, 0, Math.PI * 2);
    ctx.arc(cxp + 24, cyp - 8, 26, 0, Math.PI * 2);
    ctx.arc(cxp + 52, cyp, 20, 0, Math.PI * 2);
    ctx.fill();
  }
  // 远山
  ctx.fillStyle = '#8fb89a';
  ctx.beginPath();
  ctx.moveTo(0, HORIZON + 8);
  for (let x = 0; x <= W; x += 40) {
    ctx.lineTo(x, HORIZON - 24 - Math.sin(x * 0.018 + 1.2) * 26 - Math.sin(x * 0.007) * 12);
  }
  ctx.lineTo(W, HORIZON + 8);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#a7c9aa';
  ctx.beginPath();
  ctx.moveTo(0, HORIZON + 8);
  for (let x = 0; x <= W; x += 40) {
    ctx.lineTo(x, HORIZON - 6 - Math.sin(x * 0.023 + 0.4) * 16);
  }
  ctx.lineTo(W, HORIZON + 8);
  ctx.closePath();
  ctx.fill();

  // 草地底色
  const ground = ctx.createLinearGradient(0, HORIZON, 0, H);
  ground.addColorStop(0, '#9cc27c');
  ground.addColorStop(0.5, '#86b770');
  ground.addColorStop(1, '#6f9f63');
  ctx.fillStyle = ground;
  ctx.fillRect(0, HORIZON, W, H - HORIZON);

  const shakeX = dr.shake > 0 ? Math.sin(dr.shake * 85) * 5 : 0;
  const jitterY = dr.offroad ? Math.sin(t * 46) * 2 : 0;
  ctx.save();
  ctx.translate(shakeX, jitterY);

  const playerX = dr.playerX;
  // 道路条带：从远到近画
  const SEG = 26;
  const d0 = 0;
  const dMax = VIEW;
  const segments = [];
  for (let d = d0; d < dMax; d += SEG) {
    const z0 = dr.dist + d;
    const z1 = z0 + SEG;
    const p0 = project(d);
    const p1 = project(Math.min(dMax, d + SEG));
    if (p0.s < 0.012) continue;
    segments.push({ z0, z1, p0, p1 });
  }
  for (let i = segments.length - 1; i >= 0; i--) {
    const seg = segments[i];
    const { z0, p0, p1 } = seg;
    const c0 = screenX(curveAt(z0), playerX, p0.halfW);
    const c1 = screenX(curveAt(z0 + SEG), playerX, p1.halfW);
    const even = Math.floor(z0 / SEG) % 2 === 0;
    // 草皮色带（更远处淡一点，制造纵深）
    ctx.fillStyle = even ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.03)';
    ctx.fillRect(0, p1.y, W, p0.y - p1.y + 1);
    // 路面
    ctx.fillStyle = even ? '#8a857c' : '#827d74';
    ctx.beginPath();
    ctx.moveTo(c1 - p1.halfW, p1.y);
    ctx.lineTo(c1 + p1.halfW, p1.y);
    ctx.lineTo(c0 + p0.halfW, p0.y + 1);
    ctx.lineTo(c0 - p0.halfW, p0.y + 1);
    ctx.closePath();
    ctx.fill();
    // 路肩（白线）
    const edge = (sgn) => {
      const e1 = sgn * p1.halfW * 0.94;
      const e0 = sgn * p0.halfW * 0.94;
      const w1 = Math.max(1, p1.halfW * 0.045);
      const w0 = Math.max(1.5, p0.halfW * 0.045);
      ctx.fillStyle = (Math.floor(z0 / 70) % 2 === 0) ? '#f4efe2' : '#d9534a';
      ctx.beginPath();
      ctx.moveTo(c1 + e1 - w1, p1.y);
      ctx.lineTo(c1 + e1 + w1, p1.y);
      ctx.lineTo(c0 + e0 + w0, p0.y + 1);
      ctx.lineTo(c0 + e0 - w0, p0.y + 1);
      ctx.closePath();
      ctx.fill();
    };
    edge(-1);
    edge(1);
    // 中线虚线
    if (Math.floor(z0 / 34) % 2 === 0) {
      const w1 = Math.max(1, p1.halfW * 0.03);
      const w0 = Math.max(1.6, p0.halfW * 0.03);
      ctx.fillStyle = 'rgba(255,244,220,0.85)';
      ctx.beginPath();
      ctx.moveTo(c1 - w1, p1.y);
      ctx.lineTo(c1 + w1, p1.y);
      ctx.lineTo(c0 + w0, p0.y + 1);
      ctx.lineTo(c0 - w0, p0.y + 1);
      ctx.closePath();
      ctx.fill();
    }
  }

  // 路旁景物（远→近）
  const sc = dr.scenery.filter((o) => {
    const d = o.z - dr.dist;
    return d > 4 && d < VIEW * 0.96;
  }).sort((a, b) => b.z - a.z);
  for (const o of sc) {
    const d = o.z - dr.dist;
    const p = project(d);
    const wx = curveAt(o.z) + o.side * o.offset;
    const x = screenX(wx, playerX, p.halfW);
    const y = p.y + 2;
    if (x < -70 || x > W + 70) continue;
    drawRoadside(app, o, x, y, p.s, o.side);
  }

  // 终点牌坊（最后一站前 60m 出现）
  const lastStop = dr.stops[dr.stops.length - 1];
  if (lastStop) {
    const dStop = lastStop.dist - dr.dist;
    if (dStop > 0 && dStop < VIEW * 0.95) {
      drawStopGate(app, dStop, playerX, lastStop, t);
    }
  }
  // 已过站点的路牌/卸货提示：略

  // 障碍（远→近）
  const obsDraw = dr.obstacles.filter((o) => {
    const d = o.z - dr.dist;
    return d > 2 && d < VIEW * 0.92;
  }).sort((a, b) => b.z - a.z);
  for (const ob of obsDraw) {
    if (ob.passed) continue;
    const d = ob.z - dr.dist;
    const p = project(d);
    const wx = curveAt(ob.z) + ob.x;
    const x = screenX(wx, playerX, p.halfW);
    const y = p.y + 3;
    drawObstacle(app, ob, x, y, p.s, t);
  }

  ctx.restore();

  // 玩家车辆
  drawPlayerVehicle(app, modal, dr, t);

  // 粒子
  for (const p of dr.parts) {
    const a = clamp01(1 - p.t / p.life);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    ctx.restore();
  }

  // 顶部 HUD
  drawDriveHud(app, modal, dr, s, t);

  // 到站/碰撞横幅
  if (dr.banner) {
    const b = dr.banner;
    const k = clamp01(b.t / 0.18);
    const out = clamp01((b.dur - b.t) / 0.25);
    const alpha = Math.min(k, out);
    const sc2 = 0.85 + 0.15 * k + Math.sin(Math.min(1, b.t / 0.3) * Math.PI) * 0.05;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(W / 2, 356);
    ctx.scale(sc2, sc2);
    const bw = Math.max(250, Math.max(app.measurePixel(b.text, 24), app.measure(b.sub, 12.5, 600)) + 56);
    app.fillRoundRect(-bw / 2, -38, bw, 76, 16, 'rgba(43,35,24,0.86)');
    app.strokeRoundRect(-bw / 2, -38, bw, 76, 16, b.color || '#F2B441', 3);
    app.pixel(b.text, 0, -10, { size: 24, color: b.color || '#F2B441', align: 'center', baseline: 'middle' });
    app.text(b.sub || '', 0, 19, { size: 12.5, weight: 600, color: '#FFF4DC', align: 'center', baseline: 'middle' });
    ctx.restore();
  }

  // 底部驾驶按钮（行驶中）
  if (dr.phase === 'drive') drawDriveControls(app, modal, dr, t);
  else drawDriveResult(app, modal, dr, s, t);
}

function drawRoadside(app, o, x, y, sc, side) {
  const ctx = app.ctx;
  const s = Math.max(0.12, sc);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  switch (o.type) {
    case 'tree': {
      ctx.fillStyle = 'rgba(0,0,0,0.16)';
      ctx.beginPath(); ctx.ellipse(0, 0, 26, 8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#7a4c33';
      ctx.fillRect(-5, -46, 10, 46);
      ctx.fillStyle = '#3f6b4f';
      ctx.beginPath(); ctx.arc(0, -66, 30, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(-20, -48, 20, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(18, -50, 22, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#5f9c5c';
      ctx.beginPath(); ctx.arc(-4, -74, 18, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.beginPath(); ctx.arc(-10, -80, 7, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'house': {
      ctx.fillStyle = 'rgba(0,0,0,0.15)';
      ctx.beginPath(); ctx.ellipse(0, 0, 46, 9, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e8d4b0';
      ctx.fillRect(-38, -52, 76, 52);
      ctx.strokeStyle = '#b99a6a'; ctx.lineWidth = 3;
      ctx.strokeRect(-38, -52, 76, 52);
      ctx.fillStyle = '#a8553b';
      ctx.beginPath(); ctx.moveTo(-48, -50); ctx.lineTo(-26, -82); ctx.lineTo(26, -82); ctx.lineTo(48, -50); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffe2a0';
      ctx.fillRect(-24, -34, 18, 16);
      ctx.fillStyle = '#5c3d2b';
      ctx.fillRect(8, -36, 20, 36);
      break;
    }
    case 'pole': {
      ctx.fillStyle = '#6b5a48';
      ctx.fillRect(-3, -96, 6, 96);
      ctx.fillRect(-3, -96, 38, 5);
      ctx.fillStyle = '#ffe9a8';
      ctx.beginPath(); ctx.ellipse(32, -88, 8, 5, 0, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'sign': {
      ctx.fillStyle = '#5c3d2b';
      ctx.fillRect(-3, -58, 6, 58);
      ctx.fillStyle = '#4a2f20';
      ctx.fillRect(-32, -86, 64, 34);
      ctx.fillStyle = '#d3a66c';
      ctx.fillRect(-28, -82, 56, 26);
      ctx.fillStyle = '#3A2A10';
      ctx.fillRect(-16, -74, 32, 4);
      ctx.fillRect(-16, -65, 22, 4);
      break;
    }
    case 'bush':
    default: {
      ctx.fillStyle = '#4f8a5c';
      ctx.beginPath(); ctx.arc(-14, -14, 16, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(12, -16, 18, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#6aa36f';
      ctx.beginPath(); ctx.arc(0, -22, 14, 0, Math.PI * 2); ctx.fill();
      break;
    }
  }
  ctx.restore();
}

function drawStopGate(app, d, playerX, stop, t) {
  const ctx = app.ctx;
  const p = project(d);
  const s = Math.max(0.12, p.s);
  const cx = screenX(curveAt(stop.dist), playerX, p.halfW);
  const y = p.y;
  ctx.save();
  ctx.translate(cx, y);
  ctx.scale(s, s);
  const half = 250;
  // 两条立柱 + 横幅（像终点牌坊）
  for (const dx of [-half + 16, half - 16]) {
    ctx.fillStyle = '#5c4a3a';
    ctx.fillRect(dx - 11, -150, 22, 150);
    ctx.fillStyle = '#c9bca4';
    ctx.fillRect(dx - 7, -146, 14, 144);
  }
  ctx.fillStyle = '#3f5c63';
  ctx.beginPath();
  ctx.moveTo(-half - 30, -160); ctx.lineTo(-half + 6, -204); ctx.lineTo(half - 6, -204); ctx.lineTo(half + 30, -160);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#557a80';
  ctx.beginPath();
  ctx.moveTo(-half - 16, -164); ctx.lineTo(-half + 12, -198); ctx.lineTo(half - 12, -198); ctx.lineTo(half + 16, -164);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#2b1a12';
  ctx.fillRect(-150, -156, 300, 38);
  ctx.fillStyle = '#f2b441';
  ctx.fillRect(-144, -151, 288, 28);
  app.pixel(stop.destName, 0, -136, { size: 28, color: '#3A2A10', align: 'center', baseline: 'middle' });
  ctx.restore();
}

function drawObstacle(app, ob, x, y, sc, t) {
  const ctx = app.ctx;
  const s = Math.max(0.1, sc);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  if (ob.kind === 'puddle') {
    ctx.fillStyle = 'rgba(43,74,88,0.55)';
    ctx.beginPath(); ctx.ellipse(0, -2, 44, 14, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(116,188,199,0.65)';
    ctx.beginPath(); ctx.ellipse(-4, -4, 34, 9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(8, 2, 20, 5, 0, 0, Math.PI * 2); ctx.stroke();
  } else if (ob.kind === 'rock') {
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath(); ctx.ellipse(0, 0, 30, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#6f6a62';
    ctx.beginPath();
    ctx.moveTo(-28, 0); ctx.lineTo(-20, -30); ctx.lineTo(-4, -44); ctx.lineTo(16, -36); ctx.lineTo(28, -12); ctx.lineTo(26, 0);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#8f8a80';
    ctx.beginPath();
    ctx.moveTo(-20, -30); ctx.lineTo(-4, -44); ctx.lineTo(8, -30); ctx.lineTo(-8, -20);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.beginPath(); ctx.ellipse(-8, -32, 7, 4, -0.4, 0, Math.PI * 2); ctx.fill();
  } else if (ob.kind === 'cone') {
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath(); ctx.ellipse(0, 0, 24, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e8813a';
    ctx.beginPath(); ctx.moveTo(-20, 0); ctx.lineTo(0, -48); ctx.lineTo(20, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffe9d0';
    ctx.fillRect(-12, -24, 24, 9);
    ctx.fillStyle = '#c96a28';
    ctx.fillRect(-24, -4, 48, 7);
  } else if (ob.kind === 'chicken') {
    const bob = Math.sin(t * 8 + ob.z) * 2;
    const peck = Math.max(0, Math.sin(t * 5 + ob.z * 0.1)) * 6;
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath(); ctx.ellipse(0, 0, 22, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#FFFDF5';
    ctx.beginPath(); ctx.ellipse(-2, -20 + bob, 20, 15, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(14, -34 + bob + peck, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#d9534a';
    ctx.fillRect(10, -46 + bob + peck, 8, 6);
    ctx.fillStyle = '#f2b441';
    ctx.beginPath(); ctx.moveTo(21, -34 + bob + peck); ctx.lineTo(30, -31 + bob + peck); ctx.lineTo(21, -28 + bob + peck); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f2b441';
    ctx.fillRect(-6, -6, 3, 6);
    ctx.fillRect(4, -6, 3, 6);
  }
  ctx.restore();
}

function drawPlayerVehicle(app, modal, dr, t) {
  const ctx = app.ctx;
  const s = app.state;
  const vid = dr.route.vehicle.id;
  const bob = Math.sin(t * 26) * (dr.offroad ? 2.6 : 1.1) * clamp(dr.speed / DRIVE.baseSpeed, 0.4, 1.2);
  const lean = (dr.steerInput || 0) * 0.07;
  const cx = W / 2;
  const cy = H - 178;
  // 车底阴影
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 26, 72, 15, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.translate(cx, cy + bob);
  ctx.rotate(lean);
  // 各车型（后视图）
  if (vid === 'trike') {
    // 货斗
    app.fillRoundRect(-46, -26, 92, 64, 8, '#3a5f6e');
    app.fillRoundRect(-42, -22, 84, 56, 6, '#4f8fa0');
    app.fillRoundRect(-36, -52, 72, 30, 8, '#3a5f6e');
    app.fillRoundRect(-32, -48, 64, 22, 6, '#6fa9b8');
    // 货物（有单时）
    if (dr.route.stops.some((st) => !dr.deliveredStops.includes(st))) {
      app.fillRoundRect(-22, -58, 22, 20, 4, '#d9b77a');
      app.fillRoundRect(2, -56, 24, 20, 4, '#e8d4a4');
      app.ctx.fillRect(-11, -58, 2, 20);
      app.ctx.fillRect(14, -56, 2, 20);
    }
    // 尾灯
    app.fillRoundRect(-40, 10, 14, 12, 4, '#d9534a');
    app.fillRoundRect(26, 10, 14, 12, 4, '#d9534a');
    // 轮子
    app.fillRoundRect(-46, 26, 20, 24, 5, '#2b2320');
    app.fillRoundRect(26, 26, 20, 24, 5, '#2b2320');
    // 车把/骑手
    app.pixel('三轮车', 0, -70, { size: 13, color: '#FFF4DC', align: 'center', baseline: 'middle', stroke: 'rgba(43,35,24,0.75)', strokeWidth: 4 });
  } else if (vid === 'truck') {
    app.fillRoundRect(-58, -58, 116, 84, 8, '#b08a56');
    app.fillRoundRect(-54, -54, 108, 76, 6, '#d9b77a');
    app.ctx.fillRect(-2, -54, 4, 76);
    app.fillStyle = 'rgba(90,58,34,0.35)';
    for (let i = 0; i < 3; i++) { app.ctx.fillRect(-50, -46 + i * 12, 46, 2); app.ctx.fillRect(4, -46 + i * 12, 46, 2); }
    app.fillRoundRect(-60, 16, 120, 14, 5, '#5c3d2b');
    app.fillRoundRect(-56, 10, 16, 12, 4, '#d9534a');
    app.fillRoundRect(40, 10, 16, 12, 4, '#d9534a');
    app.fillRoundRect(-60, 28, 24, 28, 6, '#2b2320');
    app.fillRoundRect(36, 28, 24, 28, 6, '#2b2320');
    app.fillRoundRect(-22, -74, 44, 18, 8, '#5c3d2b');
    app.pixel('小货车', 0, -65, { size: 12, color: '#FFF4DC', align: 'center', baseline: 'middle' });
  } else {
    app.fillRoundRect(-58, -58, 116, 84, 8, '#bfe3e6');
    app.fillRoundRect(-54, -54, 108, 76, 6, '#f4fbfb');
    app.fillRoundRect(-54, -16, 108, 16, 2, '#4f8fa0');
    app.fillRoundRect(-2, -54, 4, 76, 1, '#4f8fa0');
    // 冷藏标记
    app.fillRoundRect(-20, -42, 40, 24, 8, '#d9edf2');
    app.pixel('冷', 0, -29, { size: 19, color: '#2f6f7c', align: 'center', baseline: 'middle' });
    app.fillRoundRect(-60, 16, 120, 14, 5, '#3a5f6e');
    app.fillRoundRect(-56, 10, 16, 12, 4, '#d9534a');
    app.fillRoundRect(40, 10, 16, 12, 4, '#d9534a');
    app.fillRoundRect(-60, 28, 24, 28, 6, '#2b2320');
    app.fillRoundRect(36, 28, 24, 28, 6, '#2b2320');
    app.fillRoundRect(-24, -74, 48, 18, 8, '#3a5f6e');
    app.pixel('冷链', 0, -65, { size: 12, color: '#FFF4DC', align: 'center', baseline: 'middle' });
  }
  ctx.restore();
}

function drawDriveHud(app, modal, dr, s, t) {
  const ctx = app.ctx;
  // 顶部半透明条
  ctx.fillStyle = 'rgba(24,32,24,0.55)';
  app.roundRectPath(10, 10, W - 20, 96, 16);
  ctx.fill();
  // 路程
  app.text(`路程 ${Math.floor(Math.min(dr.dist, dr.totalDist))} / ${dr.totalDist} 米`, 26, 32, { size: 14, weight: 700, color: '#FFF4DC', baseline: 'middle' });
  app.text(`时间 ${Math.ceil(dr.timeLeft)} 秒`, W - 26, 32, { size: 14, weight: 700, color: dr.timeLeft < 20 ? '#ffb3a8' : '#FFF4DC', align: 'right', baseline: 'middle' });
  // 进度条 + 站点标记
  const bx = 26; const bw = W - 52; const by = 46;
  app.fillRoundRect(bx, by, bw, 12, 6, 'rgba(255,244,220,0.18)');
  const prog = clamp01(dr.dist / dr.totalDist);
  app.fillRoundRect(bx, by, Math.max(8, bw * prog), 12, 6, '#F2B441');
  for (const st of dr.stops) {
    const px = bx + bw * (st.dist / dr.totalDist);
    const done = dr.deliveredStops.includes(st);
    ctx.fillStyle = done ? '#8cc084' : '#FFF4DC';
    ctx.beginPath(); ctx.arc(px, by + 6, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3A2A1E';
    ctx.beginPath(); ctx.arc(px, by + 6, 3.2, 0, Math.PI * 2); ctx.fill();
  }
  // 下一站
  let nextTxt = '所有货已送完！';
  if (dr.nextStopIdx < dr.stops.length) {
    const st = dr.stops[dr.nextStopIdx];
    nextTxt = `下一站：${st.destName}（${Math.max(0, Math.round(st.dist - dr.dist))} 米）`;
  }
  app.text(nextTxt, 26, 78, { size: 13, weight: 600, color: '#FFE9A8', baseline: 'middle' });
  app.text(`${dr.route.vehicle.name} · ${Math.round(dr.speed * 2)} km/h${dr.offroad ? ' · 冲出路面！' : ''}`, W - 26, 78, { size: 12.5, weight: 600, color: dr.offroad ? '#ffb3a8' : '#FFF4DC', align: 'right', baseline: 'middle' });
  // 货物完好度 + 护甲
  app.text('货物', 26, 95, { size: 11.5, weight: 700, color: '#FFF4DC', baseline: 'middle' });
  app.fillRoundRect(58, 90, 150, 9, 4.5, 'rgba(255,244,220,0.2)');
  const condW = 150 * clamp01(dr.condition);
  app.fillRoundRect(58, 90, Math.max(5, condW), 9, 4.5, dr.condition > 0.8 ? '#8cc084' : dr.condition > 0.5 ? '#F2B441' : '#e8675a');
  app.text(`${Math.round(dr.condition * 100)}%`, 216, 95, { size: 11.5, weight: 700, color: '#FFF4DC', baseline: 'middle' });
  // 护甲小盾
  for (let i = 0; i < (dr.route.vehicle.armor || 1); i++) {
    const sx = W - 32 - i * 20;
    ctx.fillStyle = i < dr.armorLeft ? '#8cc084' : 'rgba(255,244,220,0.22)';
    ctx.beginPath(); ctx.moveTo(sx, 89); ctx.lineTo(sx + 7, 92); ctx.lineTo(sx + 7, 97); ctx.lineTo(sx, 101); ctx.lineTo(sx - 7, 97); ctx.lineTo(sx - 7, 92); ctx.closePath(); ctx.fill();
  }

  // 操作提示（HUD 下方，避免压住车辆）
  if (dr.phase === 'drive') {
    const hint = '按住左右转向（或键盘 A / D / ← / →），跟着弯道走';
    const hw = app.measure(hint, 12.5, 600) + 24;
    app.fillRoundRect(W / 2 - hw / 2, 114, hw, 26, 13, 'rgba(43,35,24,0.5)');
    app.text(hint, W / 2, 127, { size: 12.5, weight: 600, color: '#FFF4DC', align: 'center', baseline: 'middle' });
  }
}

function drawDriveControls(app, modal, dr, t) {
  const ctx = app.ctx;
  const mk = (dir, x, label) => {
    const y = H - 134; const w = 218; const h = 112;
    const held = dir === 'left' ? (modal.hold?.left?.size || 0) > 0 : (modal.hold?.right?.size || 0) > 0;
    const pressed = held || (dr.nudgeT > 0 && dr.nudgeDir === (dir === 'left' ? -1 : 1));
    ctx.fillStyle = pressed ? 'rgba(255,244,220,0.28)' : 'rgba(255,244,220,0.14)';
    app.roundRectPath(x, y + (pressed ? 3 : 0), w, h, 24);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,244,220,0.4)';
    ctx.lineWidth = 2.5;
    app.roundRectPath(x, y + (pressed ? 3 : 0), w, h, 24);
    ctx.stroke();
    app.pixel(label, x + w / 2, y + h / 2 + 2 + (pressed ? 3 : 0), { size: 30, color: '#FFF4DC', align: 'center', baseline: 'middle' });
    const pidSet = dir === 'left' ? modal.hold.left : modal.hold.right;
    app.addHit(`drive:${dir}`, x, y, w, h, () => {
      // 轻点：短暂打一下方向
      dr.nudgeDir = dir === 'left' ? -1 : 1;
      dr.nudgeT = 0.22;
    }, {
      sound: 'none',
      onDown: (p, e) => { if (pidSet) pidSet.add(e?.pointerId ?? 1); },
      onUp: (p, e) => { if (pidSet) pidSet.delete(e?.pointerId ?? 1); },
    });
  };
  mk('left', 16, '◀ 左');
  mk('right', 246, '右 ▶');
}

function drawDriveResult(app, modal, dr, s, t) {
  const ctx = app.ctx;
  const r = dr.result;
  // 暗化背景
  ctx.fillStyle = 'rgba(18,24,18,0.62)';
  ctx.fillRect(0, 0, W, H);
  // 粒子（在结果面板下层）
  for (const p of dr.parts) {
    const a = clamp01(1 - p.t / p.life);
    ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    ctx.restore();
  }
  const px = 26; const pw = W - 52; const top = 96;
  if (!r || !r.ok) {
    app.panel(px, top + 120, pw, 200, { fill: C.paper, border: C.border, radius: 18, line: 3, lift: 5 });
    app.pixel('结算出了点问题', W / 2, top + 176, { size: 24, color: C.ink, align: 'center', baseline: 'middle' });
    app.paragraph(r?.msg || '请回村后再看看送货站', px + 26, top + 206, pw - 52, { size: 14, color: C.inkSoft, lineHeight: 22 });
    app.button({ x: W / 2 - 110, y: top + 262, w: 220, h: 46, label: '返回村子', style: 'primary', size: 17, onClick: () => app.closeModal() });
    return;
  }
  // 面板高度自适应
  const ph = 556;
  app.panel(px, top, pw, ph, { fill: C.paper, border: C.border, radius: 20, line: 3.5, lift: 6 });
  // 标题
  app.pixel(dr.late ? '迟到送达！' : '送货完成！', W / 2, top + 40, { size: 30, color: dr.late ? '#8a5a1c' : '#2f5b3a', align: 'center', baseline: 'middle' });
  app.text(`${r.vehicle.name} · ${dr.deliveredStops.length} 站 · ${dr.deliveredStops.map((x) => x.destName).join(' → ')}`, W / 2, top + 68, { size: 13, weight: 600, color: C.muted, align: 'center', baseline: 'middle' });

  // 送达订单
  let y = top + 86;
  r.orders.forEach((o) => {
    const item = ITEMS[o.itemId];
    app.fillRoundRect(px + 18, y, pw - 36, 42, 10, '#f3ead6');
    if (item) app.drawItemIcon(o.itemId, px + 42, y + 21, 1.7);
    app.text(`${item?.name || o.itemId} ×${o.qty}`, px + 64, y + 14, { size: 13.5, weight: 800, color: C.ink, baseline: 'middle' });
    app.text(`送往 ${o.destName}`, px + 64, y + 31, { size: 11.5, weight: 600, color: C.inkSoft, baseline: 'middle' });
    app.text(`+${o.coins} 金币`, px + pw - 30, y + 21, { size: 13.5, weight: 800, color: '#8a5a1c', align: 'right', baseline: 'middle' });
    y += 48;
  });
  // 统计
  y += 2;
  const usedTime = Math.min(dr.time, DRIVE.timeLimit);
  const stats = [
    ['用时 / 路程', `${usedTime.toFixed(1)} 秒 · ${dr.totalDist} 米${dr.late ? '（迟到）' : ''}`],
    ['货物完好度', `${Math.round(dr.condition * 100)}%${r.clean ? ' · 零货损' : ''}`],
    ['碰撞', `${dr.hits} 次（护甲剩 ${dr.armorLeft}/${r.vehicle.armor}）`],
    ['小费加成', `+${Math.round(r.tipRate * 100)}%${r.tipRate > 0 ? `（车辆 +${Math.round((r.vehicle.tipBonus || 0) * 100)}%${r.clean ? ' / 零货损 +10%' : ''}${r.timeRatio > 0 ? ` / 提前 +${Math.round(DRIVE.speedTipMax * r.timeRatio * 100)}%` : ''}）` : ''}`],
  ];
  stats.forEach(([k, v], i) => {
    app.text(k, px + 24, y + 12 + i * 24, { size: 12.5, weight: 600, color: C.muted, baseline: 'middle' });
    app.text(v, px + pw - 24, y + 12 + i * 24, { size: 12.5, weight: 700, color: C.ink, align: 'right', baseline: 'middle' });
  });
  y += 104;
  // 总计
  app.fillRoundRect(px + 18, y, pw - 36, 58, 12, '#e3f1df');
  drawSprite(ctx, 'coin', px + 46, y + 29, { scale: 2.2 });
  app.pixel(`+${r.coins} 金币`, px + 66, y + 24, { size: 24, color: '#7a4a1a', baseline: 'middle' });
  app.text(`经验 +${r.xp} · 村誉 +${r.rep}${r.baseCoins ? `（基础 ${r.baseCoins}）` : ''}`, px + 66, y + 45, { size: 12, weight: 600, color: '#3f6b2e', baseline: 'middle' });
  y += 70;
  app.button({
    x: W / 2 - 130, y, w: 260, h: 52, label: '收下金币', style: 'primary', size: 21,
    id: 'drive:collect',
    onClick: () => {
      app.sfx.play('coin');
      app.closeModal();
      app.toastMsg(`送货完成！+${r.coins} 金币 · 村誉 +${r.rep}`, 'success');
    },
  });
  app.text('车越小费越少：去村西农机店换小货车 / 冷链小卡，能一次送更多单。', W / 2, y + 68, { size: 11.5, weight: 500, color: C.muted, align: 'center', baseline: 'middle' });
}
