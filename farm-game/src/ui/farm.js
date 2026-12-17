// ---------------------------------------------------------------------------
// 农场主场景：溪桥村手绘像素风景（天空/远山/河流/老屋/鱼塘/后山/地块）
// ---------------------------------------------------------------------------
import { C, W, H } from './framework.js';
import { drawSprite, drawFish } from './sprites.js';
import { CROPS, FISH } from '../core/data.js';
import { cropStage, cropIsReady, pondSlots } from '../core/state.js';

const GRASS_TUFTS = [
  [14, 318], [34, 386], [58, 300], [180, 372], [274, 396], [296, 380], [458, 402],
  [18, 470], [462, 520], [16, 610], [464, 660], [30, 706], [448, 730], [222, 760],
  [176, 292], [276, 314], [356, 392], [82, 390], [410, 760], [178, 748],
];
const FLOWERS = [
  [22, 344, '#fff7e8'], [42, 372, '#ffd27a'], [450, 376, '#f0a8b8'], [466, 438, '#fff7e8'],
  [12, 560, '#f0a8b8'], [468, 600, '#ffd27a'], [24, 676, '#fff7e8'], [456, 702, '#f0a8b8'],
  [228, 384, '#fff7e8'], [304, 394, '#ffd27a'], [158, 300, '#f0a8b8'], [420, 390, '#fff7e8'],
];

function px(app, x, y, w, h, color) {
  app.ctx.fillStyle = color;
  app.ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function circle(app, x, y, r, color) {
  const ctx = app.ctx;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function cloud(app, x, y, s = 1, alpha = 0.85) {
  const ctx = app.ctx;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#ffffff';
  const parts = [
    [0, 8, 64, 12], [8, 2, 20, 14], [26, 5, 24, 11], [46, 0, 16, 16], [52, 8, 18, 10],
  ];
  for (const [dx, dy, w, h] of parts) {
    ctx.fillRect(Math.round(x + dx * s), Math.round(y + dy * s), Math.round(w * s), Math.round(h * s));
  }
  ctx.restore();
}

function tree(app, x, y, s = 1, sway = 0) {
  const ctx = app.ctx;
  // 树干
  px(app, x - 4 * s, y, 8 * s, 26 * s, '#7a4c33');
  px(app, x - 4 * s, y, 3 * s, 26 * s, '#a9714b');
  // 树冠（像素圆团）
  const blobs = [
    [0, -18, 26, 26, '#3f6b4f'],
    [-16, -6, 22, 20, '#3f6b4f'],
    [14, -8, 24, 22, '#3f6b4f'],
    [-6, -24, 24, 20, '#5f9c5c'],
    [8, -20, 18, 16, '#6aa36f'],
    [-12, -12, 14, 12, '#8cc084'],
    [0, -30, 12, 10, '#8cc084'],
  ];
  for (const [dx, dy, w, h, col] of blobs) {
    const sx = Math.round(x + (dx + sway) * s);
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.ellipse(sx, y + dy * s, (w / 2) * s, (h / 2) * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawHouse(app, interactive = true) {
  const ctx = app.ctx;
  const x = 26;
  const y = 272;
  const w = 136;
  const h = 88;
  // 影子
  app.fillRoundRect(x + 4, y + h - 2, w + 4, 12, 6, 'rgba(43,35,32,0.18)');
  // 墙体
  app.fillRoundRect(x, y + 22, w, h - 22, 5, '#6f4d37');
  app.fillRoundRect(x + 3, y + 24, w - 6, h - 28, 4, '#f1e2c6');
  // 墙裙 / 砖线
  px(app, x + 3, y + h - 16, w - 6, 12, '#e3cfae');
  px(app, x + 3, y + h - 16, w - 6, 2, '#c9b28c');
  // 屋顶（梯形）
  ctx.fillStyle = '#3f5c63';
  ctx.beginPath();
  ctx.moveTo(x - 10, y + 26);
  ctx.lineTo(x + 22, y - 6);
  ctx.lineTo(x + w - 22, y - 6);
  ctx.lineTo(x + w + 10, y + 26);
  ctx.closePath();
  ctx.fill();
  // 屋顶亮面 / 瓦片线
  ctx.fillStyle = '#557a80';
  ctx.beginPath();
  ctx.moveTo(x - 4, y + 20);
  ctx.lineTo(x + 26, y - 2);
  ctx.lineTo(x + w - 26, y - 2);
  ctx.lineTo(x + w + 4, y + 20);
  ctx.closePath();
  ctx.fill();
  for (let i = 0; i < 5; i++) {
    const yy = y + 2 + i * 5;
    px(app, x + 22 + i * 3, yy, w - 44 - i * 6, 1.5, 'rgba(43,35,32,0.18)');
  }
  // 屋脊
  app.fillRoundRect(x + 20, y - 10, w - 40, 8, 3, '#2f464c');
  // 烟囱
  app.fillRoundRect(x + 100, y - 20, 14, 20, 3, '#6f4d37');
  app.fillRoundRect(x + 98, y - 24, 18, 7, 2, '#4f3728');
  // 炊烟
  const smoke = [
    { dx: 0, dy: 0, r: 5, a: 0.35 },
    { dx: 5, dy: -14, r: 6.5, a: 0.26 },
    { dx: -2, dy: -28, r: 8, a: 0.16 },
  ];
  for (const [i, s] of smoke.entries()) {
    const k = (app.t * 0.18 + i * 0.3) % 1;
    circle(app, x + 107 + s.dx + Math.sin((app.t + i) * 1.2) * 3, y - 28 + s.dy - k * 10, s.r + k * 2, `rgba(255,255,255,${s.a * (1 - k * 0.5)})`);
  }
  // 门
  app.fillRoundRect(x + 54, y + 46, 28, 42, 4, '#5c3d2b');
  app.fillRoundRect(x + 57, y + 49, 22, 38, 3, '#8a5a3c');
  circle(app, x + 74, y + 70, 2, '#ffd27a');
  // 窗
  for (const wx of [x + 18, x + 96]) {
    app.fillRoundRect(wx, y + 44, 24, 22, 3, '#5c3d2b');
    app.fillRoundRect(wx + 2, y + 46, 20, 18, 2, '#ffe2a0');
    px(app, wx + 11.5, y + 46, 2, 18, '#5c3d2b');
    px(app, wx + 2, y + 54, 20, 2, '#5c3d2b');
  }
  // 门口花盆
  px(app, x + 48, y + 84, 8, 6, '#b9653e');
  circle(app, x + 52, y + 82, 4, '#8cc084');
  circle(app, x + 52, y + 80, 2, '#ffd27a');
  // 小招牌
  app.pill(x + 100, y + 22, 44, 20, { fill: 'rgba(43,35,32,0.6)', text: '老屋', size: 11, color: C.cream, });
}

function drawPond(app, interactive = true) {
  const ctx = app.ctx;
  const cx = 372;
  const cy = 342;
  const rx = 88;
  const ry = 44;
  // 岸
  ctx.fillStyle = '#d8c59c';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 3, rx + 8, ry + 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#7a5a3e';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 4, rx + 9, ry + 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#eed9ad';
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3f6b4f';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 1, rx - 2, ry - 2, 0, 0, Math.PI * 2);
  ctx.fill();
  // 水面
  ctx.fillStyle = '#6fbfcc';
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx - 6, ry - 6, 0, 0, Math.PI * 2);
  ctx.fill();
  const grad = ctx.createLinearGradient(0, cy - ry, 0, cy + ry);
  grad.addColorStop(0, 'rgba(190,235,240,0.55)');
  grad.addColorStop(0.6, 'rgba(111,191,204,0.0)');
  grad.addColorStop(1, 'rgba(47,110,130,0.35)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx - 10, ry - 8, 0, 0, Math.PI * 2);
  ctx.fill();

  // 水波纹
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx - 10, ry - 10, 0, 0, Math.PI * 2);
  ctx.clip();
  for (let i = 0; i < 3; i++) {
    const k = (app.t * 0.25 + i * 0.42) % 1;
    const wx = cx - 60 + k * 130;
    ctx.strokeStyle = `rgba(255,255,255,${0.35 * (1 - k)})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(wx, cy - 24 + i * 22);
    ctx.quadraticCurveTo(wx + 12, cy - 28 + i * 22, wx + 24, cy - 24 + i * 22);
    ctx.stroke();
  }
  // 小鱼影子
  for (let i = 0; i < 2; i++) {
    const fx = cx - 34 + i * 54 + Math.sin(app.t * 0.7 + i * 2.1) * 16;
    const fy = cy + 8 * Math.sin(app.t * 1.1 + i * 1.7) + (i ? 8 : -4);
    ctx.fillStyle = 'rgba(38,82,96,0.25)';
    ctx.beginPath();
    ctx.ellipse(fx, fy, 9, 4, -0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 荷叶
  const pads = [
    [cx - 52, cy - 16, 9], [cx + 34, cy + 14, 10], [cx + 58, cy - 12, 7], [cx - 22, cy + 20, 8],
  ];
  for (const [lx, ly, r] of pads) {
    ctx.fillStyle = '#4f8a5c';
    ctx.beginPath();
    ctx.ellipse(lx, ly, r + 1.5, r * 0.72 + 1.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8cc084';
    ctx.beginPath();
    ctx.ellipse(lx, ly, r, r * 0.66, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6fbfcc';
    ctx.beginPath();
    ctx.moveTo(lx, ly);
    ctx.lineTo(lx + r, ly - 1);
    ctx.lineTo(lx + r * 0.7, ly + 3);
    ctx.closePath();
    ctx.fill();
  }
  // 荷花
  const lx = cx + 34;
  const ly = cy + 14;
  circle(app, lx, ly - 4, 3.5, '#f4a3b5');
  circle(app, lx - 3, ly - 2, 2.5, '#f7c1cd');
  circle(app, lx + 3, ly - 2, 2.5, '#f7c1cd');
  circle(app, lx, ly - 5, 1.5, '#ffe9a8');

  // 小木码头
  const dockX = cx - rx - 2;
  const dockY = cy - 6;
  px(app, dockX - 18, dockY, 26, 4, '#5c3d2b');
  px(app, dockX - 18, dockY + 4, 26, 3, '#a9714b');
  px(app, dockX - 14, dockY + 7, 3, 10, '#5c3d2b');
  px(app, dockX + 1, dockY + 7, 3, 10, '#5c3d2b');

  // 闪光
  for (let i = 0; i < 3; i++) {
    const phase = (app.t * 0.9 + i * 0.37) % 1;
    if (phase < 0.35) {
      const sx = cx - 30 + i * 34;
      const sy = cy - 12 + i * 10;
      const a = Math.sin((phase / 0.35) * Math.PI);
      app.text('✦', sx, sy, { size: 11, color: '#fff7e8', align: 'center', baseline: 'middle', alpha: a });
    }
  }

  // 招牌
  const signW = 74;
  const signX = cx - signW / 2;
  const signY = cy - ry - 24;
  app.fillRoundRect(signX, signY, signW, 24, 8, 'rgba(43,35,32,0.72)');
  app.text('鱼塘', signX + 30, signY + 13, { size: 13, weight: 700, color: C.cream, align: 'center', baseline: 'middle' });
  const castsLeft = 3 - (app.state?.daily?.fishCasts || 0);
  if (interactive && app.state && (app.state.daily?.fishCasts || 0) < 3) {
    circle(app, signX + signW - 10, signY + 2, 8, C.orange);
    app.text(String(castsLeft), signX + signW - 10, signY + 3, { size: 11, weight: 800, color: '#3a2614', align: 'center', baseline: 'middle' });
  }
  if (interactive) {
    app.addHit('hotspot:house', 18, 244, 168, 130, () => app.handlers?.onHouse?.(), {});
    app.addHit('hotspot:pond', cx - rx - 22, cy - ry - 30, rx * 2 + 44, ry * 2 + 46, () => app.handlers?.onPond?.(), {});
  }
}

function drawExpeditionSpot(app, interactive = true) {
  const ctx = app.ctx;
  // 通往山脚的小路 + 木牌
  const x = 212;
  const y = 306;
  // 小土坡
  ctx.fillStyle = '#9a8a62';
  ctx.beginPath();
  ctx.ellipse(x + 8, y + 42, 56, 18, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#88b876';
  ctx.beginPath();
  ctx.ellipse(x + 8, y + 38, 52, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  // 路
  ctx.fillStyle = '#e0c48a';
  ctx.beginPath();
  ctx.moveTo(x - 6, y + 22);
  ctx.quadraticCurveTo(x + 10, y + 44, x + 40, y + 58);
  ctx.lineTo(x + 56, y + 52);
  ctx.quadraticCurveTo(x + 22, y + 38, x + 8, y + 18);
  ctx.closePath();
  ctx.fill();
  // 木牌
  px(app, x + 2, y + 8, 6, 50, '#5c3d2b');
  px(app, x + 3, y + 8, 3, 50, '#a9714b');
  app.fillRoundRect(x - 22, y - 2, 70, 28, 6, '#5c3d2b');
  app.fillRoundRect(x - 20, y - 4, 66, 26, 5, '#c98a5c');
  app.fillRoundRect(x - 20, y - 4, 66, 4, 4, 'rgba(255,255,255,0.18)');
  app.text('后山', x + 13, y + 9, { size: 15, weight: 800, color: '#3a2614', align: 'center', baseline: 'middle' });
  // 小箭头
  ctx.fillStyle = '#3a2614';
  ctx.beginPath();
  ctx.moveTo(x + 36, y + 5);
  ctx.lineTo(x + 44, y + 9);
  ctx.lineTo(x + 36, y + 13);
  ctx.closePath();
  ctx.fill();
  // 剩余次数
  const left = app.state?.daily?.expeditionsLeft ?? 0;
  if (interactive) {
    app.pill(x - 16, y + 34, 58, 20, {
      fill: left > 0 ? 'rgba(43,35,32,0.62)' : 'rgba(43,35,32,0.35)',
      text: left > 0 ? `剩 ${left} 次` : '明天再来',
      size: 10, color: C.cream,
    });
  }
  // 灌木
  circle(app, x - 34, y + 42, 12, '#5f9c5c');
  circle(app, x - 26, y + 38, 9, '#8cc084');
  circle(app, x + 60, y + 46, 11, '#3f6b4f');
  circle(app, x + 54, y + 42, 7, '#6aa36f');
  if (interactive) {
    app.addHit('hotspot:expedition', x - 28, y - 10, 82, 76, () => app.handlers?.onExpedition?.(), {});
  }
}

/** 整个村庄风景（天空、山、河、草地、老屋、树、鱼塘、后山） */
export function drawLandscape(app, opts = {}) {
  const ctx = app.ctx;
  const t = app.t;
  const { showHotspots = false, interactive = true } = opts;

  // 天空
  const sky = ctx.createLinearGradient(0, 0, 0, 300);
  sky.addColorStop(0, '#8fd0df');
  sky.addColorStop(0.55, '#c7e8e2');
  sky.addColorStop(1, '#fbe7bd');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, 330);

  // 太阳
  const sunX = 396;
  const sunY = 138;
  circle(app, sunX, sunY, 46, 'rgba(255,235,170,0.22)');
  circle(app, sunX, sunY, 34, 'rgba(255,235,170,0.32)');
  circle(app, sunX, sunY, 23, '#ffe08a');
  circle(app, sunX - 5, sunY - 6, 11, '#fff2bd');

  // 云
  const c1 = ((t * 4 + 40) % (W + 160)) - 80;
  const c2 = ((t * 2.5 + 260) % (W + 160)) - 80;
  const c3 = ((t * 6 + 360) % (W + 180)) - 90;
  cloud(app, c1, 100, 0.9, 0.8);
  cloud(app, c2, 140, 0.7, 0.65);
  cloud(app, c3, 118, 0.55, 0.55);

  // 飞鸟
  for (let i = 0; i < 2; i++) {
    const bx = ((t * 14 + i * 120 + 180) % (W + 80)) - 40;
    const by = 164 + i * 16 + Math.sin(t * 2 + i) * 4;
    ctx.strokeStyle = 'rgba(58,74,90,0.55)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(bx - 6, by);
    ctx.quadraticCurveTo(bx - 2, by - 4, bx, by);
    ctx.quadraticCurveTo(bx + 2, by - 4, bx + 6, by);
    ctx.stroke();
  }

  // 远山（后山在此）
  ctx.fillStyle = '#8db5a0';
  ctx.beginPath();
  ctx.moveTo(0, 244);
  ctx.quadraticCurveTo(70, 196, 148, 232);
  ctx.quadraticCurveTo(210, 182, 286, 226);
  ctx.quadraticCurveTo(338, 168, 408, 214);
  ctx.quadraticCurveTo(452, 190, 480, 214);
  ctx.lineTo(480, 300);
  ctx.lineTo(0, 300);
  ctx.closePath();
  ctx.fill();
  // 山体亮面/暗面
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath();
  ctx.moveTo(338, 188);
  ctx.quadraticCurveTo(360, 200, 378, 224);
  ctx.lineTo(352, 232);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(43,35,32,0.12)';
  ctx.beginPath();
  ctx.moveTo(330, 220);
  ctx.lineTo(378, 224);
  ctx.lineTo(408, 214);
  ctx.lineTo(440, 250);
  ctx.lineTo(330, 262);
  ctx.closePath();
  ctx.fill();
  // 山腰雾气
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.beginPath();
  ctx.ellipse(380, 236, 90, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  // 小树点缀山脊
  for (const [tx, ty, s] of [[252, 214, 0.5], [270, 220, 0.42], [118, 226, 0.45], [140, 232, 0.38]]) {
    ctx.fillStyle = '#4f7f62';
    ctx.beginPath();
    ctx.moveTo(tx, ty - 14 * s * 2);
    ctx.lineTo(tx - 7 * s * 2, ty + 4);
    ctx.lineTo(tx + 7 * s * 2, ty + 4);
    ctx.closePath();
    ctx.fill();
  }

  // 中景田野 / 河岸
  ctx.fillStyle = '#7fb075';
  ctx.beginPath();
  ctx.moveTo(0, 262);
  ctx.quadraticCurveTo(130, 250, 260, 260);
  ctx.quadraticCurveTo(380, 268, 480, 254);
  ctx.lineTo(480, 320);
  ctx.lineTo(0, 320);
  ctx.closePath();
  ctx.fill();

  // 远处村屋剪影
  const roofs = [[176, 246, 30], [208, 240, 38], [252, 246, 26], [284, 238, 34]];
  for (const [rx, ry, rw] of roofs) {
    px(app, rx, ry + 8, rw, 14, '#e9dcc2');
    ctx.fillStyle = '#55727a';
    ctx.beginPath();
    ctx.moveTo(rx - 4, ry + 10);
    ctx.lineTo(rx + rw / 2, ry);
    ctx.lineTo(rx + rw + 4, ry + 10);
    ctx.closePath();
    ctx.fill();
    px(app, rx + rw * 0.4, ry + 13, 5, 5, '#7a5a3e');
  }

  // 河流
  const riverY = 262;
  ctx.fillStyle = '#8fc6bd';
  ctx.fillRect(0, riverY - 3, W, 26);
  ctx.fillStyle = '#74bcc7';
  ctx.fillRect(0, riverY, W, 22);
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  for (let i = 0; i < 4; i++) {
    const wx = ((t * 10 + i * 140) % (W + 80)) - 40;
    ctx.fillRect(wx, riverY + 5 + (i % 2) * 8, 34, 2);
  }
  // 远处小木桥（在河上）
  const bx = 56;
  px(app, bx, riverY - 4, 62, 5, '#a9714b');
  px(app, bx, riverY + 1, 62, 3, '#5c3d2b');
  for (const px0 of [bx + 4, bx + 26, bx + 48]) {
    px(app, px0, riverY - 12, 4, 15, '#7a4c33');
  }
  px(app, bx, riverY - 12, 62, 3, '#c98a5c');
  // 小河上的船
  const boatX = ((t * 8 + 300) % (W + 80)) - 40;
  ctx.fillStyle = '#7a4c33';
  ctx.beginPath();
  ctx.moveTo(boatX, riverY + 10);
  ctx.lineTo(boatX + 30, riverY + 10);
  ctx.lineTo(boatX + 25, riverY + 17);
  ctx.lineTo(boatX + 6, riverY + 17);
  ctx.closePath();
  ctx.fill();
  px(app, boatX + 14, riverY - 4, 3, 14, '#a9714b');
  ctx.fillStyle = '#fff7e8';
  ctx.beginPath();
  ctx.moveTo(boatX + 17, riverY - 4);
  ctx.lineTo(boatX + 28, riverY + 5);
  ctx.lineTo(boatX + 17, riverY + 6);
  ctx.closePath();
  ctx.fill();

  // 草地（前景）
  const grass = ctx.createLinearGradient(0, 282, 0, H);
  grass.addColorStop(0, '#94c37f');
  grass.addColorStop(0.5, '#83b673');
  grass.addColorStop(1, '#74a968');
  ctx.fillStyle = grass;
  ctx.fillRect(0, 282, W, H - 282);
  // 草地色带
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.fillRect(0, 290, W, 5);
  ctx.fillStyle = 'rgba(43,35,32,0.06)';
  ctx.fillRect(0, 394, W, 4);
  // 草簇 & 小花
  for (const [gx, gy] of GRASS_TUFTS) {
    ctx.strokeStyle = 'rgba(63,107,79,0.55)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(gx - 4, gy);
    ctx.lineTo(gx - 5, gy - 6);
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx, gy - 7);
    ctx.moveTo(gx + 4, gy);
    ctx.lineTo(gx + 5, gy - 6);
    ctx.stroke();
  }
  for (const [fx, fy, col] of FLOWERS) {
    circle(app, fx, fy, 2.2, col);
    circle(app, fx, fy, 1, '#e9b44c');
  }

  // 大树（屋左）
  tree(app, 12, 350, 1.0, Math.sin(t * 0.9) * 1.4);
  // 屋后树
  tree(app, 158, 310, 0.7, Math.sin(t * 0.8 + 1) * 1.2);

  // 老屋
  drawHouse(app, interactive);
  // 远征入口
  drawExpeditionSpot(app, interactive);
  // 鱼塘
  drawPond(app, interactive);

  // 右侧小树丛
  circle(app, 466, 408, 18, '#3f6b4f');
  circle(app, 458, 398, 13, '#5f9c5c');
  circle(app, 470, 392, 9, '#8cc084');
}

// ------------------------------ 农场主场景 -----------------------------------
export function drawFarmScene(app, handlers = {}) {
  app.handlers = handlers;
  drawLandscape(app, { showHotspots: true });

  const state = app.state;
  const t = app.t;

  // 木栅栏（田地上方）
  for (let i = 0; i < 20; i++) {
    const fx = 16 + i * 24;
    px(app, fx, 388, 5, 16, '#7a4c33');
    px(app, fx, 388, 2, 16, '#c98a5c');
  }
  px(app, 16, 393, 460, 3, '#a9714b');
  px(app, 16, 393, 460, 1.2, '#d9a36f');
  px(app, 16, 401, 460, 2, 'rgba(43,35,32,0.25)');

  // 地块网格
  const plotW = 104;
  const plotH = 78;
  const gapX = 10;
  const gapY = 9;
  const x0 = 74;
  const y0 = 406;
  const colOf = (idx) => idx % 3;
  const rowOf = (idx) => Math.floor(idx / 3);

  for (const plot of state.plots) {
    const col = colOf(plot.id);
    const row = rowOf(plot.id);
    const x = x0 + col * (plotW + gapX);
    const y = y0 + row * (plotH + gapY);
    drawPlot(app, plot, x, y, plotW, plotH, handlers);
  }

  // 扩建提示地块
  const nextExp = app.getNextExpansion?.();
  if (nextExp) {
    const idx = state.plots.length;
    const col = colOf(idx);
    const row = rowOf(idx);
    if (row < 4) {
      const x = x0 + col * (plotW + gapX);
      const y = y0 + row * (plotH + gapY);
      const locked = !nextExp.levelOk;
      const can = nextExp.levelOk && nextExp.canAfford;
      const ctx = app.ctx;
      ctx.save();
      ctx.setLineDash([6, 5]);
      ctx.strokeStyle = locked ? 'rgba(43,35,32,0.3)' : 'rgba(255,247,232,0.75)';
      ctx.lineWidth = 2;
      app.roundRectPath(x + 2, y + 2, plotW - 4, plotH - 4, 12);
      ctx.stroke();
      ctx.restore();
      app.fillRoundRect(x + 6, y + 6, plotW - 12, plotH - 12, 10, locked ? 'rgba(43,35,32,0.16)' : 'rgba(43,35,32,0.24)');
      app.text(locked ? `Lv.${nextExp.level} 解锁` : '＋ 扩建 3 块地', x + plotW / 2, y + 30, {
        size: 14, weight: 800, color: locked ? 'rgba(255,247,232,0.55)' : C.cream, align: 'center', baseline: 'middle',
      });
      app.text(locked ? '继续升级吧' : `🪙 ${nextExp.cost}`, x + plotW / 2, y + 52, {
        size: 13, weight: 700, color: can ? '#ffe08a' : 'rgba(255,247,232,0.75)', align: 'center', baseline: 'middle',
      });
      app.addHit(`expand:${idx}`, x, y, plotW, plotH, () => handlers.onExpand?.(), {});
    }
  }
}

function drawPlot(app, plot, x, y, w, h, handlers) {
  const ctx = app.ctx;
  const t = app.t;
  const state = app.state;
  const crop = plot.cropId ? CROPS[plot.cropId] : null;
  const ready = crop ? cropIsReady(plot, crop) : false;
  const empty = !crop;

  // 底座阴影
  app.fillRoundRect(x + 2, y + 5, w, h, 13, 'rgba(43,35,32,0.22)');
  // 边框
  app.fillRoundRect(x, y, w, h, 12, '#4f3524');
  // 土壤
  app.fillRoundRect(x + 3, y + 3, w - 6, h - 6, 10, plot.watered ? '#5b4030' : '#8a5a3c');
  // 垄沟
  const furrowColor = plot.watered ? 'rgba(43,35,32,0.25)' : 'rgba(43,35,32,0.18)';
  for (let i = 0; i < 3; i++) {
    const fy = y + 19 + i * 17;
    ctx.fillStyle = furrowColor;
    ctx.fillRect(x + 12, fy, w - 24, 2.2);
    ctx.fillStyle = plot.watered ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0.10)';
    ctx.fillRect(x + 12, fy - 2, w - 24, 1.6);
  }
  // 四角小草/装饰
  px(app, x + 7, y + 7, 4, 4, 'rgba(140,192,132,0.65)');
  px(app, x + w - 11, y + h - 11, 4, 4, 'rgba(140,192,132,0.5)');

  if (empty) {
    // 空地的加号
    const cx = x + w / 2;
    const cy = y + h / 2 - 4;
    ctx.globalAlpha = 0.55;
    circle(app, cx, cy, 15, 'rgba(43,35,32,0.35)');
    px(app, cx - 6, cy - 1.5, 12, 3, C.cream);
    px(app, cx - 1.5, cy - 6, 3, 12, C.cream);
    ctx.globalAlpha = 1;
    app.text('点击播种', cx, y + h - 12, {
      size: 11, weight: 600, color: 'rgba(255,247,232,0.72)', align: 'center', baseline: 'middle',
    });
  } else {
    // 作物
    const stage = cropStage(plot, crop);
    const cx = x + w / 2;
    const cy = y + h / 2 + (ready ? -2 : 2);
    const bounce = ready ? Math.sin(t * 3.2 + plot.id * 1.7) * 2.2 : 0;
    if (stage === 0) {
      drawSprite(ctx, 'sprout', cx, cy + 2, {
        scale: 2, override: { g: crop.leaf, l: '#d6eab0' }, anchor: 'center',
      });
    } else if (stage === 1) {
      drawSprite(ctx, 'leafy', cx, cy + 2, {
        scale: 2, override: { g: crop.leaf, l: crop.leaf === '#5f9c5c' ? '#a9d08a' : '#c9e4a5' }, anchor: 'center',
      });
    } else {
      drawSprite(ctx, `crop_${crop.id}`, cx, cy + bounce, { scale: 2.5, anchor: 'center' });
      // 成熟光点
      for (let i = 0; i < 2; i++) {
        const ph = (app.t * 1.4 + i * 0.5 + plot.id * 0.13) % 1;
        const a = Math.sin(ph * Math.PI);
        ctx.globalAlpha = a * 0.9;
        app.text('✦', x + 18 + i * (w - 36), y + 20 + (i ? 6 : -2), {
          size: 12, color: '#fff3b8', align: 'center', baseline: 'middle',
        });
        ctx.globalAlpha = 1;
      }
    }

    // 浇水标记
    if (plot.watered && !ready) {
      drawSprite(ctx, 'drop', x + w - 16, y + 16, { scale: 1.6 });
      app.text('已浇', x + w - 28, y + 16, { size: 10, weight: 700, color: '#dff4fa', align: 'right', baseline: 'middle' });
    }

    // 底部进度/状态
    if (ready) {
      const label = '可收获';
      const tw = app.measure(label, 11, 800) + 16;
      const bx = cx - tw / 2;
      const by = y + h - 22 + Math.sin(t * 4 + plot.id) * 1.2;
      app.fillRoundRect(bx, by, tw, 18, 9, '#3a2614');
      app.fillRoundRect(bx + 1.5, by + 1.5, tw - 3, 15, 7.5, C.gold);
      app.text(label, cx, by + 9.5, { size: 11, weight: 800, color: '#5a3a12', align: 'center', baseline: 'middle' });
    } else {
      const p = Math.min(1, plot.growth / crop.days);
      app.fillRoundRect(x + 14, y + h - 18, w - 28, 10, 5, 'rgba(43,35,32,0.42)');
      app.fillRoundRect(x + 16, y + h - 16, (w - 32) * p, 6, 3, '#8cc084');
      // 剩余天数
      const left = Math.max(0, crop.days - plot.growth);
      const label = `${left} 天后成熟`;
      app.text(label, cx, y + h - 13, {
        size: 9.5, weight: 700, color: C.cream, align: 'center', baseline: 'middle',
      });
    }
  }

  app.addHit(`plot:${plot.id}`, x, y, w, h, () => handlers.onPlotClick?.(plot, x + w / 2, y + h / 2), {});
}
