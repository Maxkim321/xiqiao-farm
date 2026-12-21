// ---------------------------------------------------------------------------
// v2.10 像素风主界面：标题页 / HUD / 焦点气泡 / 摇杆与互动键（与 ui-demo 同一套语言）
// 由 app.js 在 UI_MODE==='pixel' 时调用；classic 模式继续走 app.js 里的旧实现。
// ---------------------------------------------------------------------------
import { W, H } from './framework.js';
import * as Kit from '../../ui-kit/src/index.js';
import { drawSprite } from './sprites.js';
import { drawWorld } from './world.js';
import * as A from '../core/actions.js';
import {
  GAME, CROPS,
} from '../core/data.js';
import {
  getLevelInfo, getWeather, getSolarTerm, getNextUnpaidInstallment, estateInfo,
} from '../core/state.js';

const T = () => Kit.theme();
const fillPixel = (app, x, y, w, h, c, color) => Kit.fillPixel(app, x, y, w, h, c, color);

// ------------------------------ 标题页 -------------------------------------
export function drawTitlePixel(app) {
  const ctx = app.ctx;
  const Tk = T();
  const prevState = app.state;
  app.state = app.titleState;
  app.playerMoving = false;
  drawWorld(app, app.world, app.titleCam, app.t);
  app.state = prevState;

  const g = ctx.createLinearGradient(0, 360, 0, H);
  g.addColorStop(0, 'rgba(40,28,16,0)');
  g.addColorStop(0.55, 'rgba(40,28,16,0.34)');
  g.addColorStop(1, 'rgba(34,22,12,0.72)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 360, W, H - 360);
  const cx = W / 2;

  // 标题木牌
  const px = 36, py = 128, pw = 408, ph = 150;
  fillPixel(app, px + 2, py + 7, pw, ph, 5, 'rgba(30,18,8,0.36)');
  fillPixel(app, px, py, pw, ph, 5, Tk.ink);
  fillPixel(app, px + 3, py + 3, pw - 6, ph - 6, 4, Tk.wood);
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = 'rgba(94,58,30,0.22)';
    ctx.fillRect(px + 12, py + 18 + i * 28, pw - 24, 2);
  }
  fillPixel(app, px + 6, py + 6, pw - 12, 4, 2, Tk.woodHi);
  fillPixel(app, px + 22, py + 24, pw - 44, ph - 48, 4, Tk.woodDeep);
  fillPixel(app, px + 25, py + 27, pw - 50, ph - 54, 3, Tk.paper);
  ctx.fillStyle = Tk.green; ctx.fillRect(px + 25, py + 27, pw - 50, 5);
  ctx.fillStyle = Tk.greenHi; ctx.fillRect(25 + px, py + 27, pw - 50, 1.5);
  drawSprite(ctx, 'crop_radish', px + 46, py + 56, { scale: 2.0 });
  drawSprite(ctx, 'crop_strawberry', px + 48, py + 112, { scale: 1.8 });
  drawSprite(ctx, 'crop_pumpkin', px + pw - 46, py + 58, { scale: 1.9 });
  drawSprite(ctx, 'crop_rice', px + pw - 48, py + 112, { scale: 1.8 });
  app.pixel(GAME.title || '溪桥小农庄', cx, py + 66, { size: 46, color: '#3B2614', align: 'center', baseline: 'middle', stroke: '#FFF4DC', strokeWidth: 8 });
  app.pixel(GAME.title || '溪桥小农庄', cx, py + 66, { size: 46, color: '#D97A34', align: 'center', baseline: 'middle' });
  app.text(GAME.subtitle || '慢生活农场物语', cx, py + 108, { size: 17, weight: 700, color: Tk.inkSoft, align: 'center', baseline: 'middle' });
  // 挂绳
  ctx.strokeStyle = Tk.woodDeep;
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(px + 70, py); ctx.lineTo(px + 96, py - 22); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(px + pw - 70, py); ctx.lineTo(px + pw - 96, py - 22); ctx.stroke();

  const saved = app.saved;
  let y = 420;
  if (saved) {
    app.button({
      x: 76, y, w: 328, h: 72, label: `继续经营 · 第 ${saved.day} 天`, style: 'primary', size: 24, icon: 'barn',
      sub: saved.mode === 'challenge' ? '承包挑战 · 21 天还清 3000' : '悠闲模式 · 慢慢种田',
      onClick: () => app.continueGame(),
    });
    y += 92;
    app.button({ x: 76, y, w: 328, h: 56, label: '新的承包挑战', style: 'secondary', size: 19, icon: 'ear', onClick: () => app.requestNewGame('challenge') });
    y += 72;
    app.button({ x: 76, y, w: 328, h: 52, label: '新的悠闲模式', style: 'secondary', size: 18, icon: 'leaf', onClick: () => app.requestNewGame('cozy') });
  } else {
    app.button({
      x: 76, y, w: 328, h: 72, label: '回村承包', style: 'primary', size: 26, icon: 'barn',
      sub: '接手爷爷的田和鱼塘 · 21 天还清 3000 金币', onClick: () => app.requestNewGame('challenge'),
    });
    y += 92;
    app.button({
      x: 76, y, w: 328, h: 60, label: '悠闲模式', style: 'secondary', size: 21, icon: 'leaf',
      sub: '没有欠款 · 按自己的节奏慢慢种', onClick: () => app.requestNewGame('cozy'),
    });
  }
  app.text(`v${GAME.version} · 慢慢种，慢慢生活`, cx, H - 52, {
    size: 12, weight: 600, color: 'rgba(255,249,234,0.9)', align: 'center', baseline: 'middle', stroke: Tk.ink, strokeWidth: 3,
  });
}

// ------------------------------ 主界面 HUD ----------------------------------
export function drawHudPixel(app) {
  const s = app.state;
  const ctx = app.ctx;
  const Tk = T();
  const lvl = getLevelInfo(s);
  const term = getSolarTerm(s);
  const w = getWeather(s);

  // ---- 左上：木牌（等级 + 日期 + 节气 + 天气 + 经验条）----
  Kit.panel(app, 8, 8, 218, 62, { fill: Tk.paper, cut: 4, lift: 3 });
  // 等级圆章
  ctx.fillStyle = Tk.ink;
  ctx.beginPath(); ctx.arc(38, 39, 22, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = Tk.greenDeep;
  ctx.beginPath(); ctx.arc(38, 39, 20, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = Tk.green;
  ctx.beginPath(); ctx.arc(38, 39, 17, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = Tk.greenHi;
  ctx.beginPath(); ctx.arc(38, 34, 12, 0, Math.PI * 2); ctx.fill();
  app.pixel('Lv', 38, 29, { size: 10, color: '#E7F0DC', align: 'center', baseline: 'middle' });
  app.pixel(String(lvl.level), 38, 44, { size: 18, color: '#FFF9EA', align: 'center', baseline: 'middle', stroke: Tk.greenInk, strokeWidth: 3 });
  // 日期
  app.pixel(`第 ${s.day} 天`, 68, 25, { size: 18, color: Tk.ink, baseline: 'middle' });
  const dayW = app.measurePixel(`第 ${s.day} 天`, 18);
  // 节气签
  const termW = Kit.tag(app, 68 + dayW + 6, 14, term.name, { bg: Tk.green, fg: '#FFF9EA', border: Tk.greenInk, size: 11, h: 19 });
  // 天气
  const wx = 68 + dayW + 6 + termW + 6;
  Kit.drawIcon(ctx, w.id === 'rainy' ? 'drop' : w.id === 'sunny' ? 'sun' : 'leaf', wx + 6, 24, 1);
  app.text(w.name, wx + 15, 25, { size: 11.5, weight: 700, color: Tk.muted, baseline: 'middle' });
  // 经验条
  Kit.progressBar(app, 68, 43, 96, 9, lvl.progress, { fill: Tk.greenHi, bg: '#DCC59C', border: Tk.woodDeep });
  app.pixel(lvl.next ? `${lvl.xpInto}/${lvl.xpNeed}` : '满', 168, 48, { size: 10, color: Tk.muted, baseline: 'middle' });

  // ---- 右上：金币木牌 + 设置 ----
  Kit.woodPlaque(app, 230, 10, 192, 44, '', { fill: Tk.woodPlaque });
  fillPixel(app, 238, 16, 176, 32, 3, Tk.ink);
  fillPixel(app, 240, 18, 172, 28, 2, '#6B4422');
  fillPixel(app, 240, 18, 172, 6, 2, 'rgba(255,244,220,0.12)');
  drawSprite(ctx, 'coin', 258, 32, { scale: 2.0 });
  app.pixel(String(s.coins), 276, 33, { size: 21, color: Tk.gold, baseline: 'middle', stroke: Tk.goldInk, strokeWidth: 3 });

  // 设置按钮（方形木钮）
  const gx = 428, gy = 13, gw = 42, gh = 38;
  const gp = app.activeHit && app.activeHit.id === 'hud:gear';
  const goff = gp ? 2 : 0;
  fillPixel(app, gx + 1, gy + 4, gw, gh, 3, 'rgba(30,18,8,0.32)');
  fillPixel(app, gx, gy + goff, gw, gh, 3, Tk.ink);
  fillPixel(app, gx + 2, gy + 2 + goff, gw - 4, gh - 4, 2, Tk.wood);
  ctx.fillStyle = Tk.woodHi; ctx.fillRect(gx + 4, gy + 3 + goff, gw - 8, 2);
  fillPixel(app, gx + 7, gy + 6 + goff, gw - 14, gh - 12, 2, Tk.paper);
  Kit.drawIcon(ctx, 'gear', gx + gw / 2, gy + gh / 2 + goff, 2, { tint: { b: Tk.ink, B: Tk.woodDark, k: Tk.ink } });
  app.addHit('hud:gear', gx, gy, gw, gh + 2, () => app.openModal({ type: 'settings' }), { sound: 'none' });

  // ---- 第二行：目标 / 天气 两个像素纸签 ----
  let leftTxt = '';
  let tone = 'gold';
  if (s.mode === 'challenge' && !s.flags.challengeWon) {
    const next = getNextUnpaidInstallment(s);
    if (next) {
      const left = next.dueDay - s.day;
      if (left <= 0) { leftTxt = `今天还款日 · 应还 ${next.amount}`; tone = 'red'; }
      else { leftTxt = `第 ${next.dueDay} 天还款 ${next.amount} 金币 · 还有 ${left} 天`; tone = 'gold'; }
    } else leftTxt = '承包期结束 · 农场属于你';
  } else if (s.mode === 'challenge') {
    leftTxt = `农场已属于你 · 庄园：${estateInfo(s).tier.name}`;
  } else {
    const en = estateInfo(s);
    leftTxt = `${en.tier.name} · 庄园 ${en.pts} 分${en.next ? `（距下一级 ${en.next.pts - en.pts}）` : ''}`;
  }
  const lw = app.measure(leftTxt, 12, 700) + 34;
  const chipBg = tone === 'red' ? '#F6D2C4' : '#FBEBC4';
  const chipFg = tone === 'red' ? Tk.redDeep : '#6B4A12';
  fillPixel(app, 8, 78, lw, 26, 3, Tk.ink);
  fillPixel(app, 10, 80, lw - 4, 22, 2, chipBg);
  Kit.drawIcon(ctx, tone === 'red' ? 'clock' : 'coin', 24, 91, 1);
  app.text(leftTxt, 34, 92, { size: 12, weight: 700, color: chipFg, baseline: 'middle' });

  const wtxt = `${w.name} · ${w.short}`;
  const ww = app.measure(wtxt, 12, 700) + 36;
  const wx2 = W - 8 - ww;
  fillPixel(app, wx2, 78, ww, 26, 3, Tk.ink);
  fillPixel(app, wx2 + 2, 80, ww - 4, 22, 2, '#E3EED0');
  Kit.drawIcon(ctx, w.id === 'rainy' ? 'drop' : w.id === 'sunny' ? 'sun' : 'leaf', wx2 + 15, 91, 1);
  app.text(wtxt, wx2 + 25, 92, { size: 12, weight: 700, color: Tk.greenInk, baseline: 'middle' });

  // ---- 第三行：快捷木牌（右侧）+ 提示纸签（左侧）----
  const deliverable = (s.orders || []).filter((o) => !o.done && A.orderHasItems(s, o)).length;
  const quick = [
    { id: 'barn', label: '仓库', icon: 'barn', fn: () => app.openModal({ type: 'barn' }) },
    { id: 'orders', label: '订单', icon: 'order', badge: deliverable || null, fn: () => app.openModal({ type: 'orders' }) },
    { id: 'codex', label: '图鉴', icon: 'codex', fn: () => app.openModal({ type: 'codex' }) },
    { id: 'guide', label: '手册', icon: 'guide', fn: () => app.openModal({ type: 'guide' }) },
  ];
  const qw = 50, qgap = 5;
  const qx0 = W - 8 - (quick.length * qw + (quick.length - 1) * qgap);
  const qy = 108;
  quick.forEach((q, i) => {
    const bx = qx0 + i * (qw + qgap);
    const id = 'quick:' + q.id;
    const pressed = app.activeHit && app.activeHit.id === id;
    const off = pressed ? 2 : 0;
    fillPixel(app, bx + 1, qy + 4, qw, 48, 3, 'rgba(30,18,8,0.32)');
    fillPixel(app, bx, qy + off, qw, 48, 3, Tk.ink);
    fillPixel(app, bx + 2, qy + 2 + off, qw - 4, 44, 2, Tk.wood);
    ctx.fillStyle = Tk.woodHi; ctx.fillRect(bx + 4, qy + 3 + off, qw - 8, 2);
    Kit.drawIcon(ctx, q.icon, bx + qw / 2, qy + 20 + off, 2);
    app.pixel(q.label, bx + qw / 2, qy + 39 + off, { size: 12, color: '#FFF9EA', align: 'center', baseline: 'middle', stroke: Tk.woodDeep, strokeWidth: 3 });
    if (q.badge) {
      fillPixel(app, bx + qw - 17, qy - 5 + off, 19, 19, 3, Tk.ink);
      fillPixel(app, bx + qw - 15, qy - 3 + off, 15, 15, 2, Tk.orange);
      app.pixel(String(q.badge), bx + qw - 7.5, qy + 4.5 + off, { size: 12, color: '#FFF9EA', align: 'center', baseline: 'middle' });
    }
    app.addHit(id, bx, qy, qw, 52, q.fn);
  });

  // 提示纸签（toasts 显示时让位）
  if (!app.toasts.length) {
    const hint = A.tutorialHint(s);
    const maxHintW = qx0 - 8 - 8;
    let hs = 12.5;
    let hw = app.measure(hint, hs, 600);
    if (hw > maxHintW - 38) { hs = 11.5; hw = app.measure(hint, hs, 600); }
    let shown = hint;
    while (hw > maxHintW - 38 && shown.length > 4) {
      shown = shown.slice(0, -1);
      hw = app.measure(shown + '…', hs, 600);
    }
    if (shown !== hint) shown += '…';
    const hbx = 8;
    const hbw = Math.min(maxHintW, hw + 40);
    fillPixel(app, hbx + 1, 113, hbw, 32, 3, 'rgba(30,18,8,0.32)');
    fillPixel(app, hbx, 110, hbw, 32, 3, Tk.ink);
    fillPixel(app, hbx + 2, 112, hbw - 4, 28, 2, Tk.paper);
    ctx.fillStyle = Tk.orange; ctx.fillRect(hbx + 3, 114, 3, 24);
    Kit.drawIcon(ctx, 'leaf', hbx + 19, 126, 1);
    app.text(shown, hbx + 30, 127, { size: hs, weight: 600, color: Tk.ink, baseline: 'middle' });
  }
}

// ------------------------------ 焦点气泡 -----------------------------------
export function drawFocusBubblePixel(app) {
  if (!app.focus || app.topModal()) return;
  const Tk = T();
  const f = app.focus;
  const sx = Math.round(f.bx - app.cam.x);
  const sy = Math.round(f.by - app.cam.y + Math.sin(app.t * 3.2) * 2);
  if (sx < -40 || sx > W + 40 || sy < -20 || sy > H + 20) return;
  const label = f.label;
  const tw = app.measurePixel(label, 17) + 48;
  const x = sx - tw / 2;
  const y = sy - 36;
  const cut = 4;
  // 阴影 + 外描边 + 奶油纸
  fillPixel(app, x + 1, y + 4, tw, 32, cut, 'rgba(30,18,8,0.34)');
  fillPixel(app, x, y, tw, 32, cut, Tk.ink);
  fillPixel(app, x + 2, y + 2, tw - 4, 28, 3, Tk.paper);
  // 底部小三角（指向目标）
  app.ctx.fillStyle = Tk.ink;
  app.ctx.beginPath();
  app.ctx.moveTo(sx - 7, y + 30);
  app.ctx.lineTo(sx + 7, y + 30);
  app.ctx.lineTo(sx, y + 40);
  app.ctx.closePath();
  app.ctx.fill();
  // 「点」徽标
  app.ctx.fillStyle = Tk.ink;
  app.ctx.beginPath(); app.ctx.arc(x + 18, y + 16, 11, 0, Math.PI * 2); app.ctx.fill();
  app.ctx.fillStyle = Tk.green;
  app.ctx.beginPath(); app.ctx.arc(x + 18, y + 16, 8.5, 0, Math.PI * 2); app.ctx.fill();
  app.pixel('点', x + 18, y + 17, { size: 10.5, color: '#FFF9EA', align: 'center', baseline: 'middle' });
  app.pixel(label, x + 33, y + 17, { size: 17, color: Tk.ink, baseline: 'middle' });
}

// ------------------------------ 摇杆 / 互动键 -------------------------------
export function drawControlsPixel(app) {
  const ctx = app.ctx;
  const Tk = T();
  const cfg = app.controlCfg();
  const sc = cfg.scale;
  const base = app.joyBase();
  const active = app.joy.active;
  const cx = active && Number.isFinite(app.joy.ox) ? app.joy.ox : base.x;
  const cy = active && Number.isFinite(app.joy.oy) ? app.joy.oy : base.y;
  const R = base.r;

  // 摇杆底盘
  ctx.fillStyle = 'rgba(30,18,8,0.34)';
  ctx.beginPath(); ctx.arc(cx, cy + 2, R + 2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = active ? 'rgba(255,233,168,0.22)' : 'rgba(255,244,220,0.20)';
  ctx.beginPath(); ctx.arc(cx, cy, R - 2, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = active ? 'rgba(255,233,168,0.75)' : 'rgba(255,244,220,0.6)';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cx, cy, R - 4, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([4, 6]);
  ctx.strokeStyle = 'rgba(255,244,220,0.3)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, Math.max(6, R - 12), 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  // 方向小点
  for (const [dx, dy] of [[0, -16], [0, 16], [-16, 0], [16, 0]]) {
    ctx.fillStyle = 'rgba(255,244,220,0.4)';
    ctx.beginPath();
    ctx.arc(cx + dx * 1.5 * sc, cy + dy * 1.5 * sc, 2.5 * sc, 0, Math.PI * 2);
    ctx.fill();
  }
  // 摇杆头
  const kx = cx + (active ? app.joy.kx : 0);
  const ky = cy + (active ? app.joy.ky : 0);
  const knob = base.knob;
  ctx.fillStyle = 'rgba(30,18,8,0.4)';
  ctx.beginPath(); ctx.arc(kx, ky + 4, knob, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = Tk.ink;
  ctx.beginPath(); ctx.arc(kx, ky, knob, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = Tk.wood;
  ctx.beginPath(); ctx.arc(kx, ky, Math.max(4, knob - 3), 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = Tk.woodHi;
  ctx.beginPath(); ctx.arc(kx, ky - 2, Math.max(3, knob - 7), Math.PI, Math.PI * 2); ctx.fill();
  ctx.fillStyle = active ? '#F2D9A4' : Tk.paper;
  ctx.beginPath(); ctx.arc(kx, ky, Math.max(4, knob - 6 * sc), 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.beginPath(); ctx.arc(kx - 4 * sc, ky - 5 * sc, Math.max(2, 4 * sc), 0, Math.PI * 2); ctx.fill();

  // 互动键
  const ab = app.interactButton();
  const ax = ab.x, ay = ab.y, r = ab.r;
  const label = app.focus ? app.focus.label : '交互';
  const on = !!app.focus;
  const pressed = app.activeHit && app.activeHit.id === 'btn:A';
  const off = pressed ? 2 : 0;
  ctx.fillStyle = 'rgba(30,18,8,0.4)';
  ctx.beginPath(); ctx.arc(ax, ay + off + 5, r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = Tk.ink;
  ctx.beginPath(); ctx.arc(ax, ay + off, r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = on ? Tk.greenLip : '#6E6252';
  ctx.beginPath(); ctx.arc(ax, ay + off, r - 2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = on ? Tk.green : '#9C8A6E';
  ctx.beginPath(); ctx.arc(ax, ay + off, r - 5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = on ? Tk.greenHi : '#B3A288';
  ctx.beginPath(); ctx.ellipse(ax, ay + off - 18 * sc, 24 * sc, 10 * sc, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,249,234,0.5)';
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(ax, ay + off, r - 9 * sc, 0, Math.PI * 2); ctx.stroke();
  let fs = Math.round((label.length >= 3 ? 20 : 24) * sc);
  while (fs > 11 && app.measurePixel(label, fs) > r * 1.52) fs -= 1;
  app.pixel(label, ax, ay + off + 1, { size: fs, color: on ? '#FFF9EA' : 'rgba(255,249,234,0.78)', align: 'center', baseline: 'middle', stroke: on ? Tk.greenInk : 'rgba(60,48,32,0.8)', strokeWidth: 4 });
  // 「点」徽标
  const bbx = ax + (cfg.mirror ? -30 : 30) * sc;
  const bby = ay - 30 * sc + off;
  ctx.fillStyle = Tk.ink;
  ctx.beginPath(); ctx.arc(bbx, bby, 13 * sc, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = Tk.orange;
  ctx.beginPath(); ctx.arc(bbx, bby, 10.5 * sc, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = Tk.orangeHi;
  ctx.beginPath(); ctx.arc(bbx, bby - 3 * sc, 6 * sc, 0, Math.PI * 2); ctx.fill();
  app.pixel('点', bbx, bby + 1, { size: Math.max(9, Math.round(12 * sc)), color: '#FFF9EA', align: 'center', baseline: 'middle', stroke: Tk.orangeInk, strokeWidth: 2 });
  app.addHit('btn:A', ax - r, ay - r, r * 2, r * 2, () => app.interact(), { id: 'btn:A' });
}
