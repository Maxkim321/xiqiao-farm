// ---------------------------------------------------------------------------
// 下河电鱼（v2.7 实操小游戏，全屏弹窗）
// 操作：左/右按钮（或 A/D/←/→）走位；按住「通电」（或空格）释放电场电鱼；
//       松手泄放「触电负荷」；负荷拉满 100 或急流来时没退回左边「安全石」→ 落水翻车。
// 逻辑结算在 core/nets.js：beginElectro（扣电瓶）/ finishElectro（渔获入仓或落水惩罚）
// ---------------------------------------------------------------------------
import { C, W, H, FONT_PIXEL } from './framework.js';
import { track } from '../core/telemetry.js';
import { drawFish } from './sprites.js';
import * as NetCore from '../core/nets.js';
import { FISH, ELECTRO } from '../core/data.js';

const SCENE = { x: 14, y: 112, w: 452, h: 526 };
const HORIZON = SCENE.y + 98;
const ANGLER_Y = SCENE.y + 448;
const FIELD_CY = SCENE.y + 292;
const LANES = [SCENE.y + 236, SCENE.y + 272, SCENE.y + 308, SCENE.y + 344];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const clamp01 = (v) => clamp(v, 0, 1);

function pickWeighted(weights) {
  let total = 0;
  for (const k of Object.keys(weights)) total += weights[k];
  let roll = Math.random() * total;
  for (const k of Object.keys(weights)) {
    roll -= weights[k];
    if (roll <= 0) return k;
  }
  return Object.keys(weights)[0];
}

function ensureElectro(app, modal) {
  if (modal.run !== undefined) return modal.run;
  const res = NetCore.beginElectro(app.state);
  if (!res.ok) {
    modal.run = { error: res.msg || '现在不能电鱼' };
    return modal.run;
  }
  const safeScreenX = SCENE.x + (res.safeX || ELECTRO.safeX);
  const run = {
    plan: res,
    duration: res.duration || ELECTRO.sessionTime,
    t: 0,
    x: SCENE.x + SCENE.w * 0.52,
    minX: SCENE.x + 44,
    maxX: SCENE.x + SCENE.w - 46,
    safeScreenX,
    load: 0,
    shocking: false,
    holdShock: false,
    holdLeft: false,
    holdRight: false,
    dir: 0,
    fish: [],
    caught: [],
    nextSpawn: 0.45,
    surges: res.surgeTimes || ELECTRO.surgeTimes,
    surgeWarn: res.surgeWarn || ELECTRO.surgeWarn,
    surgeIdx: 0,
    surgeDone: false,
    surgeAnim: 0,
    safeMsgT: 0,
    floaters: [],
    particles: [],
    over: false,
    retreated: false,
    disasterReason: null,
    result: null,
    prevKeys: new Set(),
    shake: 0,
  };
  modal.run = run;
  return run;
}

function addFloater(run, x, y, text, color = '#FFF4DC', size = 16) {
  run.floaters.push({ x, y, text, color, size, t: 0, life: 0.85 });
}

function burst(run, x, y, colors, count = 8, speed = 130) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = speed * (0.35 + Math.random() * 0.8);
    run.particles.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, g: 300,
      t: 0, life: 0.35 + Math.random() * 0.3, size: 2.5 + Math.random() * 3,
      color: colors[i % colors.length],
    });
  }
}

function spawnFish(run) {
  const fishId = pickWeighted(run.plan.weights);
  const def = FISH[fishId];
  if (!def) return;
  const lane = LANES[Math.floor(Math.random() * LANES.length)];
  const dir = Math.random() < 0.16 ? 1 : -1;
  const rareSpeed = def.rarity === 'legend' ? 10 : def.rarity === 'rare' ? 6 : def.rarity === 'uncommon' ? 3 : 0;
  const speed = 36 + Math.random() * 26 + rareSpeed;
  const need = (run.plan.fishNeed && run.plan.fishNeed[fishId]) || 0.3;
  run.fish.push({
    fishId, name: def.name, rarity: def.rarity,
    x: dir < 0 ? SCENE.x + SCENE.w + 24 : SCENE.x - 24,
    y: lane + (Math.random() * 14 - 7),
    dir, speed, need, stun: 0, wob: Math.random() * 6.28, sparkT: 0,
  });
}

function fieldRadiusOf(run) {
  return (run.plan.fieldRadius || ELECTRO.fieldRadius) + run.load * (run.plan.fieldLoadBonus || ELECTRO.fieldLoadBonus);
}

function failSession(app, modal, run, reason) {
  if (run.over) return;
  run.over = true;
  run.disasterReason = reason;
  run.shocking = false;
  run.holdShock = false;
  const res = NetCore.finishElectro(app.state, { disaster: true });
  track('electro_disaster', { reason: reason || 'unknown' });
  run.result = res.ok ? res : { disaster: true, coinsLost: 0, repLost: 0, batteriesLost: 0 };
  app.sfx.play('lose');
  run.shake = 0.4;
}

function endSession(app, modal, run, retreated = false) {
  if (run.over) return;
  run.over = true;
  run.retreated = retreated;
  run.shocking = false;
  run.holdShock = false;
  const res = NetCore.finishElectro(app.state, { catches: run.caught.slice() });
  if (res.ok) {
    track('electro_finish', { total: res.total || 0, retreated: !!retreated });
    run.result = res;
    app.handleResult(res);
    if (res.xpInfo?.leveledUp) app.onLevelUp(res.xpInfo);
    app.sfx.play(retreated ? 'click' : 'order');
  } else {
    app.toastMsg(res.msg || '结算失败', 'error');
    run.result = { disaster: false, catches: [], total: 0, xp: 0 };
  }
}

export function updateElectro(app, modal, dt) {
  const run = ensureElectro(app, modal);
  if (!run || run.error || run.over) return;
  run.t += dt;

  // 计时结束 → 安全上岸
  if (run.t >= run.duration) { endSession(app, modal, run, false); return; }

  const keys = app.keys || new Set();
  const keyLeft = keys.has('a') || keys.has('arrowleft');
  const keyRight = keys.has('d') || keys.has('arrowright');
  const keyShock = keys.has(' ') || keys.has('j');
  const dir = (run.holdLeft || keyLeft ? -1 : 0) + (run.holdRight || keyRight ? 1 : 0);
  const wantShock = run.holdShock || keyShock;
  run.dir = dir;

  // 走位
  const speed = run.plan.moveSpeed || ELECTRO.moveSpeed;
  if (dir) run.x = clamp(run.x + dir * speed * dt, run.minX, run.maxX);

  // 通电 / 泄放负荷
  const wasShock = run.shocking;
  run.shocking = wantShock;
  if (run.shocking && !wasShock) app.sfx.play('tick');
  if (run.shocking) {
    run.load = Math.min(ELECTRO.maxLoad, run.load + (run.plan.loadRate || ELECTRO.loadRate) * dt);
    if (run.load >= ELECTRO.maxLoad) { failSession(app, modal, run, 'shock'); return; }
  } else {
    run.load = Math.max(0, run.load - (run.plan.loadDecay || ELECTRO.loadDecay) * dt);
  }

  // 急流：到点必须站在左边安全石上（x <= safeScreenX）
  const surgeT = run.surges[run.surgeIdx];
  if (surgeT !== undefined) {
    if (!run.surgeDone && run.t >= surgeT) {
      run.surgeDone = true;
      run.surgeAnim = 0.8;
      if (run.x > run.safeScreenX + 6) { failSession(app, modal, run, 'wave'); return; }
      run.safeMsgT = 1.1;
      addFloater(run, run.x, ANGLER_Y - 72, '躲过急流！', '#FFE9A8', 17);
      app.sfx.play('water');
    }
    if (run.surgeDone && run.t >= surgeT + 0.85) {
      run.surgeIdx += 1;
      run.surgeDone = false;
    }
  }
  if (run.safeMsgT > 0) run.safeMsgT = Math.max(0, run.safeMsgT - dt);

  // 鱼群刷新与移动
  run.nextSpawn -= dt;
  if (run.nextSpawn <= 0 && run.fish.length < (run.plan.fishMax || ELECTRO.fishMax)) {
    spawnFish(run);
    const smin = run.plan.spawnMin || ELECTRO.spawnMin;
    const smax = run.plan.spawnMax || ELECTRO.spawnMax;
    run.nextSpawn = smin + Math.random() * (smax - smin);
  }
  const radius = fieldRadiusOf(run);
  for (const f of run.fish) {
    f.x += f.speed * f.dir * dt;
    f.wob += dt * 4.5;
    if (f.sparkT > 0) f.sparkT -= dt;
    if (run.shocking && !f.caught) {
      const dx = f.x - run.x;
      const dy = f.y - FIELD_CY;
      if (dx * dx + dy * dy <= (radius + 12) * (radius + 12)) {
        f.stun += dt;
        f.sparkT = 0.1;
        if (f.stun >= f.need) {
          f.caught = true;
          run.caught.push(f.fishId);
          addFloater(run, f.x, f.y - 22, `+${f.name}`, '#FFE9A8', 16);
          burst(run, f.x, f.y, ['#bfefff', '#FFF4DC', '#F2B441'], 10, 150);
          app.sfx.play('water');
        }
      } else {
        f.stun = Math.max(0, f.stun - dt * 1.8);
      }
    } else {
      f.stun = Math.max(0, f.stun - dt * 2.4);
    }
  }
  run.fish = run.fish.filter((f) => !f.caught && f.x > SCENE.x - 46 && f.x < SCENE.x + SCENE.w + 46);

  // 特效计时
  if (run.surgeAnim > 0) run.surgeAnim = Math.max(0, run.surgeAnim - dt);
  if (run.shake > 0) run.shake = Math.max(0, run.shake - dt);
  for (const q of run.particles) { q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vy += q.g * dt; }
  run.particles = run.particles.filter((q) => q.t < q.life);
  for (const f of run.floaters) { f.t += dt; f.y -= dt * 26; }
  run.floaters = run.floaters.filter((f) => f.t < f.life);
}

// ------------------------------ 绘制辅助 -------------------------------------
function drawAngler(app, run, t) {
  const ctx = app.ctx;
  const x = run.x;
  const feetY = ANGLER_Y + 34;
  const onSafe = x <= run.safeScreenX + 6;
  // 影子 / 水纹
  if (!onSafe) {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 2; i++) {
      const rr = 20 + ((t * 22 + i * 14) % 26);
      ctx.beginPath(); ctx.ellipse(x, feetY - 2, rr, rr * 0.34, 0, 0, Math.PI * 2); ctx.stroke();
    }
  } else {
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath(); ctx.ellipse(x, feetY, 18, 6, 0, 0, Math.PI * 2); ctx.fill();
  }
  // 双腿（雨靴踩水里）
  ctx.fillStyle = '#39485a';
  ctx.fillRect(x - 9, feetY - 30, 7, 28);
  ctx.fillRect(x + 2, feetY - 30, 7, 28);
  ctx.fillStyle = '#26384a';
  ctx.fillRect(x - 10, feetY - 7, 9, 6);
  ctx.fillRect(x + 1, feetY - 7, 9, 6);
  // 身体 / 背带裤 + 电瓶背包
  app.fillRoundRect(x - 17, feetY - 70, 34, 42, 9, '#4f7f9a');
  app.fillRoundRect(x - 17, feetY - 70, 13, 42, 9, '#3f6c86');
  // 电瓶箱（背在背上）
  app.fillRoundRect(x - 11, feetY - 64, 22, 27, 5, '#2f3038');
  app.fillRoundRect(x - 8, feetY - 61, 16, 21, 4, '#4b4d66');
  ctx.fillStyle = '#c9473a';
  ctx.fillRect(x - 6, feetY - 69, 5, 6);
  ctx.fillStyle = '#f2b441';
  ctx.beginPath();
  ctx.moveTo(x + 2, feetY - 57); ctx.lineTo(x - 3, feetY - 49); ctx.lineTo(x + 1, feetY - 49);
  ctx.lineTo(x - 2, feetY - 41); ctx.lineTo(x + 6, feetY - 52); ctx.lineTo(x + 2, feetY - 52);
  ctx.closePath(); ctx.fill();
  // 手臂（握电鱼杆）
  app.fillRoundRect(x - 25, feetY - 62, 9, 26, 4, '#4f7f9a');
  app.fillRoundRect(x + 16, feetY - 62, 9, 26, 4, '#4f7f9a');
  // 头 + 草帽（背影）
  ctx.fillStyle = '#f2c9a0';
  ctx.beginPath(); ctx.arc(x, feetY - 81, 11, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#3a2a1e';
  ctx.beginPath(); ctx.arc(x, feetY - 83, 10.5, Math.PI * 0.05, Math.PI * 0.95, true); ctx.fill();
  ctx.fillStyle = '#e8c98a';
  ctx.beginPath(); ctx.ellipse(x, feetY - 90, 21, 5.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#d9b77a';
  ctx.beginPath(); ctx.ellipse(x, feetY - 95, 11, 7.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#b98a5a';
  ctx.fillRect(x - 11, feetY - 93, 22, 2.4);
  // 两根电鱼杆（从双手斜插到水面）
  const handL = { x: x - 18, y: feetY - 47 };
  const handR = { x: x + 18, y: feetY - 47 };
  const tipL = { x: x - 46, y: feetY - 78 };
  const tipR = { x: x + 46, y: feetY - 78 };
  ctx.strokeStyle = '#6b4a2e';
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(handL.x, handL.y); ctx.lineTo(tipL.x, tipL.y); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(handR.x, handR.y); ctx.lineTo(tipR.x, tipR.y); ctx.stroke();
  // 电极圈
  ctx.strokeStyle = run.shocking ? '#d8f6ff' : '#9aa8b0';
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(tipL.x, tipL.y, 5, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(tipR.x, tipR.y, 5, 0, Math.PI * 2); ctx.stroke();
  return { tipL, tipR };
}

function drawLightning(app, x0, y0, x1, y1, color, width = 2, t = 0, seed = 0) {
  const ctx = app.ctx;
  const segs = 5;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  for (let i = 1; i < segs; i++) {
    const k = i / segs;
    const nx = x0 + (x1 - x0) * k + Math.sin(seed * 13.7 + t * 42 + i * 2.1) * 8;
    const ny = y0 + (y1 - y0) * k + Math.cos(seed * 7.3 + t * 38 + i * 1.7) * 8;
    ctx.lineTo(nx, ny);
  }
  ctx.lineTo(x1, y1);
  ctx.stroke();
}

function drawScene(app, modal, run, t) {
  const ctx = app.ctx;
  const sx = SCENE.x;
  const sy = SCENE.y;
  const sw = SCENE.w;
  const sh = SCENE.h;
  app.fillRoundRect(sx, sy, sw, sh, 16, '#254238');
  ctx.save();
  app.roundRectPath(sx + 3, sy + 3, sw - 6, sh - 6, 13);
  ctx.clip();
  const left = sx + 3;
  const top = sy + 3;
  const right = sx + sw - 3;
  const bottom = sy + sh - 3;

  // 天空 & 远岸
  const sky = ctx.createLinearGradient(0, top, 0, HORIZON);
  sky.addColorStop(0, '#7fc4d8');
  sky.addColorStop(0.7, '#cfe7da');
  sky.addColorStop(1, '#f2e8c8');
  ctx.fillStyle = sky;
  ctx.fillRect(left, top, right - left, HORIZON - top + 2);
  const sunX = right - 66;
  const sunY = top + 36;
  const glow = ctx.createRadialGradient(sunX, sunY, 3, sunX, sunY, 44);
  glow.addColorStop(0, 'rgba(255,244,206,0.95)');
  glow.addColorStop(1, 'rgba(255,226,150,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(sunX, sunY, 46, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff1c4';
  ctx.beginPath(); ctx.arc(sunX, sunY, 11, 0, Math.PI * 2); ctx.fill();
  // 云
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  for (const [cx0, cy0, cr] of [[left + 52, top + 32, 14], [left + 72, top + 27, 9], [left + 190, top + 42, 11]]) {
    ctx.beginPath(); ctx.arc(cx0, cy0, cr, 0, Math.PI * 2); ctx.fill();
  }
  // 远山
  ctx.fillStyle = '#8fb49f';
  ctx.beginPath();
  ctx.moveTo(left, HORIZON);
  ctx.quadraticCurveTo(left + sw * 0.2, HORIZON - 46, left + sw * 0.45, HORIZON - 14);
  ctx.quadraticCurveTo(left + sw * 0.7, HORIZON - 50, right, HORIZON - 8);
  ctx.lineTo(right, HORIZON + 4); ctx.lineTo(left, HORIZON + 4); ctx.closePath(); ctx.fill();
  // 对岸树丛 & 芦苇
  ctx.fillStyle = '#4f7f63';
  ctx.fillRect(left, HORIZON - 4, right - left, 12);
  for (let i = 0; i < 12; i++) {
    const tx = left + 16 + ((i * 79) % (sw - 32));
    ctx.fillStyle = i % 2 ? '#3f6b54' : '#5a8a66';
    ctx.beginPath(); ctx.arc(tx, HORIZON - 6, 13 + (i % 3) * 4, Math.PI, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = '#3a614a';
  ctx.lineWidth = 2;
  for (let i = 0; i < 10; i++) {
    const rx = left + 22 + i * 43;
    ctx.beginPath(); ctx.moveTo(rx, HORIZON + 4); ctx.quadraticCurveTo(rx + 4, HORIZON - 16, rx + 1, HORIZON - 26); ctx.stroke();
  }

  // 水面
  const water = ctx.createLinearGradient(0, HORIZON, 0, bottom);
  water.addColorStop(0, '#9bd8dd');
  water.addColorStop(0.45, '#5aabba');
  water.addColorStop(1, '#2f6f86');
  ctx.fillStyle = water;
  ctx.fillRect(left, HORIZON + 4, right - left, bottom - HORIZON);
  // 水流波纹（向右流动）
  ctx.lineCap = 'round';
  for (let i = 0; i < 12; i++) {
    const ky = (i + 0.5) / 12;
    const ry = HORIZON + 24 + ky * (bottom - HORIZON - 36);
    const drift = ((t * (18 + ky * 34) + i * 61) % (sw + 120)) - 60;
    const len = 22 + ky * 46;
    const rx = left + drift;
    ctx.strokeStyle = `rgba(255,255,255,${0.12 + ky * 0.16})`;
    ctx.lineWidth = 1.6 + ky;
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.quadraticCurveTo(rx + len * 0.5, ry - 4 - ky * 2, rx + len, ry);
    ctx.stroke();
  }
  // 水面反光
  ctx.fillStyle = 'rgba(255,244,204,0.16)';
  for (let j = 0; j < 4; j++) {
    const ry = HORIZON + 18 + j * 26;
    const ww = 16 + j * 8 + Math.sin(t * 2 + j) * 4;
    ctx.fillRect(sunX - ww / 2 - 40, ry, ww, 3);
  }

  // 左边「安全石」：伸进水里的石台（急流时站这里）
  const safeX = run.safeScreenX;
  const warn = run.surges[run.surgeIdx] !== undefined && !run.surgeDone && run.t >= run.surges[run.surgeIdx] - run.surgeWarn;
  const rockY = ANGLER_Y + 22;
  ctx.fillStyle = '#6f7168';
  ctx.beginPath();
  ctx.moveTo(sx - 10, rockY + 16);
  ctx.lineTo(safeX + 22, rockY);
  ctx.lineTo(safeX + 28, rockY + 32);
  ctx.lineTo(sx - 10, rockY + 48);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#8d9086';
  ctx.beginPath();
  ctx.moveTo(sx - 10, rockY + 4);
  ctx.lineTo(safeX + 15, rockY - 10);
  ctx.lineTo(safeX + 23, rockY + 8);
  ctx.lineTo(safeX + 13, rockY + 26);
  ctx.lineTo(sx - 10, rockY + 38);
  ctx.closePath(); ctx.fill();
  // 青苔
  ctx.fillStyle = '#6f9a62';
  ctx.beginPath(); ctx.ellipse(safeX - 20, rockY + 2, 20, 5, -0.12, 0, Math.PI * 2); ctx.fill();
  if (warn) {
    ctx.strokeStyle = `rgba(255,233,168,${0.55 + 0.4 * Math.sin(t * 9)})`;
    ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.ellipse(safeX - 14, rockY + 12, 44, 28, 0, 0, Math.PI * 2); ctx.stroke();
  }
  app.pixel('安全石', sx + 42, rockY + 14, { size: 11, color: '#FFF4DC', align: 'center', baseline: 'middle', stroke: 'rgba(30,34,30,0.7)', strokeWidth: 3 });

  // 电场（在鱼下面铺一层光，再在鱼上面画电弧）
  const radius = fieldRadiusOf(run);
  if (run.shocking) {
    const fg = ctx.createRadialGradient(run.x, FIELD_CY, 8, run.x, FIELD_CY, radius);
    fg.addColorStop(0, 'rgba(190,244,255,0.34)');
    fg.addColorStop(0.72, 'rgba(130,224,255,0.18)');
    fg.addColorStop(1, 'rgba(130,224,255,0)');
    ctx.fillStyle = fg;
    ctx.beginPath(); ctx.arc(run.x, FIELD_CY, radius, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = run.load > 75 ? 'rgba(255,150,120,0.85)' : 'rgba(190,245,255,0.72)';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([8, 6]);
    ctx.beginPath(); ctx.arc(run.x, FIELD_CY, radius, t * 1.2, t * 1.2 + Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
  }

  // 鱼群
  for (const f of run.fish) {
    const bob = Math.sin(f.wob) * 3;
    const fy = f.y + bob;
    ctx.fillStyle = 'rgba(16,42,52,0.25)';
    ctx.beginPath(); ctx.ellipse(f.x + 4, fy + 12, 18, 6, f.dir * -0.1, 0, Math.PI * 2); ctx.fill();
    if (f.dir < 0) { ctx.save(); ctx.translate(f.x, fy); ctx.scale(-1, 1); drawFish(ctx, f.fishId, 0, 0, { scale: 2.0, alpha: f.stun > 0 ? 0.65 : 1 }); ctx.restore(); }
    else drawFish(ctx, f.fishId, f.x, fy, { scale: 2.0, alpha: f.stun > 0 ? 0.65 : 1 });
    // 电麻进度
    if (f.stun > 0) {
      const k = clamp01(f.stun / f.need);
      const bw = 28;
      app.fillRoundRect(f.x - bw / 2 - 2, fy - 24, bw + 4, 8, 4, 'rgba(18,30,34,0.65)');
      app.fillRoundRect(f.x - bw / 2, fy - 22, Math.max(2, bw * k), 4, 2, '#9fe8ff');
      if (f.sparkT > 0) {
        drawLightning(app, f.x - 12, fy - 6, f.x, fy, 'rgba(220,250,255,0.9)', 2, t, f.x * 0.05);
        drawLightning(app, f.x + 12, fy + 4, f.x, fy, 'rgba(220,250,255,0.75)', 2, t, f.x * 0.07 + 2);
      }
    }
  }

  // 电场电弧（鱼和农夫之间）
  if (run.shocking) {
    for (let i = 0; i < 4; i++) {
      const ang = t * 2.2 + i * (Math.PI * 2 / 4);
      const ex = run.x + Math.cos(ang) * (radius * 0.86);
      const ey = FIELD_CY + Math.sin(ang) * (radius * 0.5);
      drawLightning(app, run.x, FIELD_CY - 10, ex, ey, i % 2 ? 'rgba(210,248,255,0.8)' : 'rgba(255,255,255,0.55)', 2, t, i + 1);
    }
  }

  // 农夫与电鱼杆
  const tips = drawAngler(app, run, t);
  // 电鱼杆尖闪烁
  if (run.shocking) {
    for (const tp of [tips.tipL, tips.tipR]) {
      const rr = 8 + Math.sin(t * 30) * 2;
      ctx.fillStyle = 'rgba(190,244,255,0.4)';
      ctx.beginPath(); ctx.arc(tp.x, tp.y, rr, 0, Math.PI * 2); ctx.fill();
      drawLightning(app, tp.x, tp.y, run.x, ANGLER_Y - 26, 'rgba(230,252,255,0.85)', 1.8, t, tp.x * 0.1);
    }
    // 高负荷闪烁
    if (run.load > 70) {
      ctx.strokeStyle = `rgba(255,120,90,${0.4 + 0.3 * Math.sin(t * 24)})`;
      ctx.lineWidth = 3;
      ctx.strokeRect(left + 3, top + 3, right - left - 6, bottom - top - 6);
      drawLightning(app, run.x - 24, ANGLER_Y - 4, run.x + 22, ANGLER_Y + 18, 'rgba(255,220,150,0.9)', 2, t, 9);
    }
  }

  // 急流预警 & 冲击
  const surgeT = run.surges[run.surgeIdx];
  if (surgeT !== undefined) {
    const leftT = surgeT - run.t;
    if (!run.surgeDone && leftT <= run.surgeWarn) {
      // 从右侧压来的浪墙预警（红色箭头 + 顶部警示条）
      ctx.fillStyle = `rgba(232,103,90,${0.10 + 0.08 * Math.sin(t * 10)})`;
      ctx.fillRect(left, HORIZON, right - left, bottom - HORIZON);
      for (let i = 0; i < 3; i++) {
        const wx = right - 20 - i * 22 + Math.sin(t * 12 + i) * 4;
        ctx.fillStyle = `rgba(255,244,220,${0.55 - i * 0.15})`;
        ctx.beginPath();
        ctx.moveTo(wx, HORIZON + 40 + i * 30);
        ctx.lineTo(wx - 14, HORIZON + 50 + i * 30);
        ctx.lineTo(wx, HORIZON + 60 + i * 30);
        ctx.closePath(); ctx.fill();
      }
      app.fillRoundRect(sx + sw / 2 - 152, sy + 16, 304, 40, 12, 'rgba(143,49,41,0.9)');
      app.pixel(`急流 ${Math.max(0, leftT).toFixed(1)}s 后来袭！快回安全石！`, sx + sw / 2, sy + 37, { size: 14, color: '#FFF4DC', align: 'center', baseline: 'middle' });
      if (run.x > run.safeScreenX + 6) {
        app.pixel('← 危险', run.x + 46, ANGLER_Y - 86 + Math.sin(t * 12) * 2, { size: 14, color: '#ffcfc5', align: 'center', baseline: 'middle', stroke: 'rgba(90,20,14,0.8)', strokeWidth: 4 });
      }
    }
    if (run.surgeDone && run.t <= surgeT + 0.85) {
      const k = clamp01((run.t - surgeT) / 0.85);
      ctx.fillStyle = `rgba(225,246,250,${0.55 * (1 - k)})`;
      const waveX = right - k * (sw + 140);
      ctx.beginPath();
      ctx.moveTo(right + 10, HORIZON);
      ctx.quadraticCurveTo(waveX + 60, HORIZON + 90, waveX, HORIZON + 180);
      ctx.quadraticCurveTo(waveX + 50, HORIZON + 290, waveX - 20, bottom + 10);
      ctx.lineTo(right + 10, bottom + 10);
      ctx.closePath(); ctx.fill();
      app.pixel('急流冲过！', sx + sw / 2, sy + 50, { size: 22, color: '#FFF4DC', align: 'center', baseline: 'middle', stroke: 'rgba(20,52,70,0.8)', strokeWidth: 5 });
    }
  }

  // 飘字 / 粒子
  for (const q of run.particles) {
    ctx.save();
    ctx.globalAlpha = clamp01(1 - q.t / q.life);
    ctx.fillStyle = q.color;
    ctx.fillRect(q.x - q.size / 2, q.y - q.size / 2, q.size, q.size);
    ctx.restore();
  }
  for (const f of run.floaters) {
    const k = f.t / f.life;
    ctx.save();
    ctx.globalAlpha = 1 - k * k;
    app.pixel(f.text, f.x, f.y - k * 12, { size: f.size, color: f.color, align: 'center', baseline: 'middle', stroke: 'rgba(14,32,36,0.85)', strokeWidth: 4 });
    ctx.restore();
  }
  // 高负荷警告
  if (run.shocking && run.load > 82 && !run.over) {
    app.pixel('负荷过高！松手泄放！', sx + sw / 2, sy + sh - 26, { size: 16, color: '#ffcfc5', align: 'center', baseline: 'middle', stroke: 'rgba(90,20,14,0.85)', strokeWidth: 4 });
  }
  ctx.restore();
  // 场景外框
  ctx.strokeStyle = 'rgba(24,40,34,0.5)';
  ctx.lineWidth = 3;
  app.roundRectPath(sx, sy, sw, sh, 16);
  ctx.stroke();
}

export function drawElectro(app, modal) {
  const ctx = app.ctx;
  const run = ensureElectro(app, modal);
  const t = app.t;

  // 背景
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#1f3330');
  bg.addColorStop(0.5, '#28443f');
  bg.addColorStop(1, '#1b2f2c');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  if (!run || run.error) {
    app.panel(40, 280, W - 80, 220, { fill: C.paper, border: C.border, radius: 18, line: 3, lift: 5 });
    app.pixel('电不了鱼', W / 2, 326, { size: 24, color: C.ink, align: 'center', baseline: 'middle' });
    app.paragraph(run?.error || '现在不能电鱼', 66, 366, W - 132, { size: 14, color: C.inkSoft, align: 'center', lineHeight: 22 });
    app.button({ x: W / 2 - 100, y: 430, w: 200, h: 46, label: '返回', style: 'primary', size: 16, id: 'electro:back', onClick: () => app.closeModal() });
    return;
  }

  // 顶部 HUD
  app.fillRoundRect(10, 10, W - 20, 92, 16, 'rgba(12,30,28,0.72)');
  app.pixel('下河电鱼', 24, 32, { size: 18, color: '#FFF4DC', baseline: 'middle' });
  const left = Math.max(0, run.duration - run.t);
  app.pill(122, 20, 92, 24, { fill: 'rgba(255,244,220,0.16)', text: `剩 ${left.toFixed(1)} 秒`, color: '#FFF4DC', size: 12.5 });
  app.pixel(`已电 ${run.caught.length} 条`, 226, 32, { size: 14, color: '#FFE9A8', baseline: 'middle' });
  // 收手按钮
  const canRetreat = !run.over;
  app.fillRoundRect(W - 74, 18, 54, 30, 9, 'rgba(255,244,220,0.2)');
  app.pixel('收手', W - 47, 34, { size: 13, color: '#FFF4DC', align: 'center', baseline: 'middle' });
  if (canRetreat) app.addHit('electro:retreat', W - 78, 14, 62, 38, () => endSession(app, modal, run, true), { sound: 'click' });

  // 负荷条
  app.text('触电负荷', 24, 66, { size: 12.5, weight: 700, color: run.load > 70 ? '#ffb3a8' : '#FFF4DC', baseline: 'middle' });
  const barX = 96;
  const barY = 57;
  const barW = 318;
  const barH = 16;
  app.fillRoundRect(barX - 2, barY - 2, barW + 4, barH + 4, 9, 'rgba(8,20,18,0.6)');
  app.fillRoundRect(barX, barY, barW, barH, 8, 'rgba(255,244,220,0.16)');
  const kLoad = clamp01(run.load / ELECTRO.maxLoad);
  const lc = kLoad > 0.75 ? '#e8675a' : kLoad > 0.45 ? '#F2B441' : '#8cc084';
  app.fillRoundRect(barX, barY, Math.max(3, barW * kLoad), barH, 8, lc);
  // 刻度（75% 警戒线）
  ctx.fillStyle = 'rgba(255,244,220,0.55)';
  ctx.fillRect(barX + barW * 0.75 - 1, barY - 2, 2, barH + 4);
  app.text(`${Math.round(run.load)}%`, W - 28, 66, { size: 12.5, weight: 700, color: lc, align: 'right', baseline: 'middle' });
  app.text(run.shocking ? '通电中…… 松手泄放负荷' : '按住右下「通电」电鱼 · 松手泄放负荷', W / 2, 90, { size: 11.5, weight: 600, color: run.shocking ? (run.load > 75 ? '#ffb3a8' : '#bfefff') : 'rgba(255,244,220,0.72)', align: 'center', baseline: 'middle' });

  // 场景（冲击时轻微震屏）
  const shake = run.shake > 0 || run.surgeAnim > 0 ? Math.sin(t * 70) * 4 : 0;
  ctx.save();
  ctx.translate(shake, 0);
  drawScene(app, modal, run, t);
  ctx.restore();

  if (run.result) {
    drawResult(app, modal, run);
    return;
  }

  // 底部提示 + 操作按钮
  app.text('左/右 走位 · 按住通电 · 松手泄放 · 急流来前回左边安全石', W / 2, H - 196, { size: 12, weight: 600, color: 'rgba(255,255,255,0.85)', align: 'center', baseline: 'middle', stroke: 'rgba(16,34,30,0.8)', strokeWidth: 3 });

  const leftPressed = run.holdLeft;
  const rightPressed = run.holdRight;
  const drawMoveBtn = (id, cx, cy, label, pressed, onDown, onUp) => {
    const r = 38;
    const off = pressed ? 3 : 0;
    ctx.fillStyle = 'rgba(12,30,28,0.55)';
    ctx.beginPath(); ctx.arc(cx, cy + 5, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2f4a42';
    ctx.beginPath(); ctx.arc(cx, cy + off, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = pressed ? '#F2D9A4' : '#e8e0cc';
    ctx.beginPath(); ctx.arc(cx, cy + off, r - 4, 0, Math.PI * 2); ctx.fill();
    app.pixel(label, cx, cy + off + 1, { size: 20, color: '#3A2A1E', align: 'center', baseline: 'middle' });
    app.addHit(id, cx - r, cy - r, r * 2, r * 2, null, { sound: 'none', onDown, onUp });
  };
  drawMoveBtn('electro:left', 84, H - 86, '左', leftPressed, () => { run.holdLeft = true; }, () => { run.holdLeft = false; });
  drawMoveBtn('electro:right', 176, H - 86, '右', rightPressed, () => { run.holdRight = true; }, () => { run.holdRight = false; });

  // 通电大按钮
  const bx = 374;
  const by = H - 90;
  const br = 58;
  const pressed = run.shocking;
  ctx.fillStyle = 'rgba(12,30,28,0.55)';
  ctx.beginPath(); ctx.arc(bx, by + 6, br, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#3a2416';
  ctx.beginPath(); ctx.arc(bx, by + (pressed ? 3 : 0), br, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = pressed ? (run.load > 75 ? '#e8675a' : '#F2B441') : '#c9473a';
  ctx.beginPath(); ctx.arc(bx, by + (pressed ? 3 : 0), br - 5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath(); ctx.ellipse(bx, by - 24 + (pressed ? 3 : 0), 30, 12, 0, 0, Math.PI * 2); ctx.fill();
  // 闪电图标
  ctx.fillStyle = pressed ? '#3A2A10' : '#FFF4DC';
  const oy = pressed ? 3 : 0;
  ctx.beginPath();
  ctx.moveTo(bx + 2, by - 34 + oy); ctx.lineTo(bx - 12, by - 12 + oy); ctx.lineTo(bx - 1, by - 12 + oy);
  ctx.lineTo(bx - 6, by + 8 + oy); ctx.lineTo(bx + 14, by - 16 + oy); ctx.lineTo(bx + 2, by - 16 + oy);
  ctx.closePath(); ctx.fill();
  app.pixel('通电', bx, by + 24 + oy, { size: 18, color: pressed ? '#3A2A10' : '#FFF4DC', align: 'center', baseline: 'middle' });
  app.addHit('electro:shock', bx - br, by - br, br * 2, br * 2, null, {
    sound: 'none',
    onDown: () => { if (!run.over) run.holdShock = true; },
    onUp: () => { run.holdShock = false; },
  });
}

function drawResult(app, modal, run) {
  const ctx = app.ctx;
  const res = run.result;
  ctx.fillStyle = 'rgba(8,18,16,0.68)';
  ctx.fillRect(0, 0, W, H);
  const py = 186;
  const ph = res.disaster ? 300 : 328;
  app.panel(34, py, W - 68, ph, { fill: C.paper, border: res.disaster ? '#9c3a28' : C.border, radius: 18, line: 3, lift: 5 });
  if (res.disaster) {
    app.pixel(run.disasterReason === 'shock' ? '触电落水！' : '被河水冲走！', W / 2, py + 44, { size: 26, color: '#9c3a28', align: 'center', baseline: 'middle' });
    app.text(
      run.disasterReason === 'shock' ? '触电负荷拉满，你被电翻在河里……' : '急流来时你还在河中间，直接被冲到了下游……',
      W / 2, py + 84, { size: 13, weight: 600, color: C.inkSoft, align: 'center', baseline: 'middle' }
    );
    app.fillRoundRect(54, py + 126, W - 108, 76, 14, '#f8ddd5');
    const parts = [`损失 ${res.coinsLost || 0} 金币`];
    if (res.repLost) parts.push(`村誉 -${res.repLost}`);
    if (res.batteriesLost) parts.push(`冲走 ${res.batteriesLost} 节电瓶`);
    app.pixel('幸好被村民捞了上来', W / 2, py + 148, { size: 15, color: '#7a2e24', align: 'center', baseline: 'middle' });
    app.text(parts.join(' · '), W / 2, py + 166, { size: 12, weight: 700, color: '#9c3a28', align: 'center', baseline: 'middle' });
    app.text('本次电到的鱼也全跑了。', W / 2, py + 187, { size: 11.5, weight: 500, color: '#9c3a28', align: 'center', baseline: 'middle' });
    app.button({ x: W / 2 - 100, y: py + 222, w: 200, h: 48, label: '狼狈上岸', style: 'primary', size: 17, id: 'electro:close', onClick: () => app.closeModal() });
  } else {
    app.pixel('上岸结算', W / 2, py + 42, { size: 26, color: C.ink, align: 'center', baseline: 'middle' });
    app.text(`${run.retreated ? '提前收手 · ' : ''}电到 ${res.total || 0} 条鱼${res.batteriesLeft !== undefined ? ` · 剩余电瓶 ${res.batteriesLeft}` : ''}`, W / 2, py + 72, { size: 13.5, weight: 600, color: C.muted, align: 'center', baseline: 'middle' });
    if (res.total > 0) {
      app.fillRoundRect(54, py + 96, W - 108, 138, 14, '#e6f1ec');
      // 鱼图标 + 名称
      const cats = res.catches || [];
      cats.slice(0, 4).forEach((c, i) => {
        const cx = 92 + i * 96;
        drawFish(ctx, c.fishId, cx, py + 138, { scale: 2.2 });
        app.pixel(`${c.name}×${c.qty}`, cx, py + 176, { size: 12, color: C.ink, align: 'center', baseline: 'middle' });
      });
      const txt = cats.map((c) => `${c.name}×${c.qty}`).join('、');
      app.text(txt, W / 2, py + 210, { size: 12.5, weight: 600, color: '#3f5b45', align: 'center', baseline: 'middle' });
    } else {
      app.fillRoundRect(54, py + 96, W - 108, 96, 14, '#f1e6cf');
      app.pixel('空手而归……', W / 2, py + 130, { size: 18, color: C.muted, align: 'center', baseline: 'middle' });
      app.text('电鱼机电了个寂寞，电瓶也耗掉了。', W / 2, py + 162, { size: 12.5, weight: 500, color: C.muted, align: 'center', baseline: 'middle' });
    }
    app.text(`${res.total > 0 ? `+${res.xp || 0} 经验${res.firsts && res.firsts.length ? ' · 新图鉴 ' + res.firsts.join('、') : ''}` : '下次看准鱼群再通电'}`, W / 2, py + 254, { size: 12.5, weight: 600, color: '#8a5a1c', align: 'center', baseline: 'middle' });
    app.button({ x: W / 2 - 100, y: py + 270, w: 200, h: 46, label: '回岸边', style: 'primary', size: 17, id: 'electro:close', onClick: () => app.closeModal() });
  }
}
