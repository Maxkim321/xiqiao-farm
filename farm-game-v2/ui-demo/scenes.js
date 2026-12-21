// ---------------------------------------------------------------------------
// UI Demo · 场景绘制（像素风）：主界面 HUD / 农田总览 / 公告栏 / 仓库 / 农机店 / 设置 / 图鉴 / 对话框 / 标题
// 复用真实游戏数据与精灵，只替换 UI 绘制语言。
// ---------------------------------------------------------------------------
import { T, W, H, FONT_PIXEL, FONT_BODY, panel, woodPlaque, button, closeButton, card, tag, progressBar, sheet, dialog, fillPixel, pixelPath } from './theme.js';
import { drawIcon } from './icons.js';
import { drawBackdrop } from './backdrop.js';
import { drawSprite, drawFish } from '../src/ui/sprites.js';
import { drawTricycle } from '../src/ui/world.js';
import { CROPS, FISH, ITEMS, TOOLS, VEHICLE_ORDER, VEHICLES, DAILY_TASKS, SIGN_IN_REWARDS, VILLAGE_REP, GAME } from '../src/core/data.js';
import { getLevelInfo, getWeather, getSolarTerm, getNextUnpaidInstallment, estateInfo, isPaddyPlot, villageTitle } from '../src/core/state.js';
import { drawItemIcon } from './items.js';

// ------------------------------ 主界面：像素 HUD -----------------------------------
export function drawHud(app) {
  const s = app.demoState;
  const ctx = app.ctx;
  const lvl = getLevelInfo(s);
  const term = getSolarTerm(s);
  const w = getWeather(s);

  // ---- 左上：木牌（等级 + 日期 + 节气 + 天气 + 经验条）----
  panel(app, 8, 8, 218, 62, { fill: T.paper, cut: 4, lift: 3 });
  // 等级圆章（像素圆）
  ctx.fillStyle = T.ink;
  ctx.beginPath(); ctx.arc(38, 39, 22, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = T.greenDeep;
  ctx.beginPath(); ctx.arc(38, 39, 20, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = T.green;
  ctx.beginPath(); ctx.arc(38, 39, 17, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = T.greenHi;
  ctx.beginPath(); ctx.arc(38, 34, 12, 0, Math.PI * 2); ctx.fill();
  app.pixel('Lv', 38, 29, { size: 10, color: '#E7F0DC', align: 'center', baseline: 'middle' });
  app.pixel(String(lvl.level), 38, 44, { size: 18, color: '#FFF9EA', align: 'center', baseline: 'middle', stroke: T.greenInk, strokeWidth: 3 });
  // 日期
  app.pixel(`第 ${s.day} 天`, 68, 25, { size: 18, color: T.ink, baseline: 'middle' });
  const dayW = app.measurePixel(`第 ${s.day} 天`, 18);
  // 节气签
  const termW = tag(app, 68 + dayW + 6, 14, term.name, { bg: T.green, fg: '#FFF9EA', border: T.greenInk, size: 11, h: 19 });
  // 天气
  const wx = 68 + dayW + 6 + termW + 6;
  drawIcon(ctx, w.id === 'rainy' ? 'drop' : w.id === 'sunny' ? 'sun' : 'leaf', wx + 6, 24, 1);
  app.text(w.name, wx + 15, 25, { size: 11.5, weight: 700, color: T.muted, baseline: 'middle' });
  // 经验条
  progressBar(app, 68, 43, 96, 9, lvl.progress, { fill: T.greenHi, bg: '#DCC59C', border: T.woodDeep });
  app.pixel(lvl.next ? `${lvl.xpInto}/${lvl.xpNeed}` : '满', 168, 48, { size: 10, color: T.muted, baseline: 'middle' });

  // ---- 右上：金币木牌 + 设置 ----
  woodPlaque(app, 230, 10, 192, 44, '', { fill: T.woodPlaque });
  fillPixel(app, 238, 16, 176, 32, 3, T.ink);
  fillPixel(app, 240, 18, 172, 28, 2, '#6B4422');
  fillPixel(app, 240, 18, 172, 6, 2, 'rgba(255,244,220,0.12)');
  drawSprite(ctx, 'coin', 258, 32, { scale: 2.0 });
  app.pixel(String(s.coins), 276, 33, { size: 21, color: T.gold, baseline: 'middle', stroke: T.goldInk, strokeWidth: 3 });

  // 设置按钮（方形木钮）
  const gx = 428, gy = 13, gw = 42, gh = 38;
  const gp = app.activeHit && app.activeHit.id === 'hud:gear';
  const goff = gp ? 2 : 0;
  fillPixel(app, gx + 1, gy + 4, gw, gh, 3, 'rgba(30,18,8,0.32)');
  fillPixel(app, gx, gy + goff, gw, gh, 3, T.ink);
  fillPixel(app, gx + 2, gy + 2 + goff, gw - 4, gh - 4, 2, T.wood);
  ctx.fillStyle = T.woodHi; ctx.fillRect(gx + 4, gy + 3 + goff, gw - 8, 2);
  fillPixel(app, gx + 7, gy + 6 + goff, gw - 14, gh - 12, 2, T.paper);
  drawIcon(ctx, 'gear', gx + gw / 2, gy + gh / 2 + goff, 2, { tint: { b: T.ink, B: T.woodDark, k: T.ink } });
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
  } else {
    const en = estateInfo(s);
    leftTxt = `${en.tier.name} · 庄园 ${en.pts} 分`;
  }
  const lw = app.measure(leftTxt, 12, 700) + 34;
  const chipBg = tone === 'red' ? '#F6D2C4' : '#FBEBC4';
  const chipFg = tone === 'red' ? T.redDeep : '#6B4A12';
  fillPixel(app, 8, 78, lw, 26, 3, T.ink);
  fillPixel(app, 10, 80, lw - 4, 22, 2, chipBg);
  drawIcon(ctx, tone === 'red' ? 'clock' : 'coin', 24, 91, 1);
  app.text(leftTxt, 34, 92, { size: 12, weight: 700, color: chipFg, baseline: 'middle' });

  const wtxt = `${w.name} · ${w.short}`;
  const ww = app.measure(wtxt, 12, 700) + 36;
  const wx2 = W - 8 - ww;
  fillPixel(app, wx2, 78, ww, 26, 3, T.ink);
  fillPixel(app, wx2 + 2, 80, ww - 4, 22, 2, '#E3EED0');
  drawIcon(ctx, w.id === 'rainy' ? 'drop' : w.id === 'sunny' ? 'sun' : 'leaf', wx2 + 15, 91, 1);
  app.text(wtxt, wx2 + 25, 92, { size: 12, weight: 700, color: T.greenInk, baseline: 'middle' });

  // ---- 第三行：快捷木牌（右侧）+ 提示纸签（左侧）----
  const quick = [
    { id: 'barn', label: '仓库', icon: 'barn' },
    { id: 'orders', label: '订单', icon: 'order', badge: 2 },
    { id: 'codex', label: '图鉴', icon: 'codex' },
    { id: 'guide', label: '手册', icon: 'guide' },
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
    fillPixel(app, bx, qy + off, qw, 48, 3, T.ink);
    fillPixel(app, bx + 2, qy + 2 + off, qw - 4, 44, 2, T.wood);
    ctx.fillStyle = T.woodHi; ctx.fillRect(bx + 4, qy + 3 + off, qw - 8, 2);
    drawIcon(ctx, q.icon, bx + qw / 2, qy + 20 + off, 2);
    app.pixel(q.label, bx + qw / 2, qy + 39 + off, { size: 12, color: '#FFF9EA', align: 'center', baseline: 'middle', stroke: T.woodDeep, strokeWidth: 3 });
    if (q.badge) {
      fillPixel(app, bx + qw - 17, qy - 5 + off, 19, 19, 3, T.ink);
      fillPixel(app, bx + qw - 15, qy - 3 + off, 15, 15, 2, T.orange);
      app.pixel(String(q.badge), bx + qw - 7.5, qy + 4.5 + off, { size: 12, color: '#FFF9EA', align: 'center', baseline: 'middle' });
    }
    app.addHit(id, bx, qy, qw, 52, () => { app.openModal({ type: q.id === 'guide' ? 'codex' : q.id }); }, { sound: 'none' });
  });

  // 提示纸签
  const hint = app.demoHint || '田块冒星了：点右下互动键收获';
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
  fillPixel(app, hbx, 110, hbw, 32, 3, T.ink);
  fillPixel(app, hbx + 2, 112, hbw - 4, 28, 2, T.paper);
  ctx.fillStyle = T.orange; ctx.fillRect(hbx + 3, 114, 3, 24);
  drawIcon(ctx, 'leaf', hbx + 19, 126, 1);
  app.text(shown, hbx + 30, 127, { size: hs, weight: 600, color: T.ink, baseline: 'middle' });
}

// ------------------------------ 主界面：操作控件（像素质感）--------------------------
export function drawControls(app) {
  const ctx = app.ctx;
  const cx = 84, cy = 762, R = 46;
  ctx.fillStyle = 'rgba(30,18,8,0.34)';
  ctx.beginPath(); ctx.arc(cx, cy + 2, R + 2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,244,220,0.20)';
  ctx.beginPath(); ctx.arc(cx, cy, R - 2, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,244,220,0.6)';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cx, cy, R - 4, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([4, 6]);
  ctx.strokeStyle = 'rgba(255,244,220,0.3)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, R - 12, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(30,18,8,0.4)';
  ctx.beginPath(); ctx.arc(cx, cy + 4, 22, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = T.ink;
  ctx.beginPath(); ctx.arc(cx, cy, 22, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = T.wood;
  ctx.beginPath(); ctx.arc(cx, cy, 19, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = T.woodHi;
  ctx.beginPath(); ctx.arc(cx, cy - 2, 15, Math.PI, Math.PI * 2); ctx.fill();
  ctx.fillStyle = T.paper;
  ctx.beginPath(); ctx.arc(cx, cy, 13, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.beginPath(); ctx.arc(cx - 4, cy - 5, 4, 0, Math.PI * 2); ctx.fill();

  const ax = 406, ay = 758, r = 44;
  const pressed = app.activeHit && app.activeHit.id === 'btn:A';
  const off = pressed ? 2 : 0;
  ctx.fillStyle = 'rgba(30,18,8,0.4)';
  ctx.beginPath(); ctx.arc(ax, ay + off + 5, r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = T.ink;
  ctx.beginPath(); ctx.arc(ax, ay + off, r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = T.greenLip;
  ctx.beginPath(); ctx.arc(ax, ay + off, r - 2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = T.green;
  ctx.beginPath(); ctx.arc(ax, ay + off, r - 5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = T.greenHi;
  ctx.beginPath(); ctx.ellipse(ax, ay + off - 18, 26, 10, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,249,234,0.5)';
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(ax, ay + off, r - 9, 0, Math.PI * 2); ctx.stroke();
  app.pixel('收获', ax, ay + off + 1, { size: 22, color: '#FFF9EA', align: 'center', baseline: 'middle', stroke: T.greenInk, strokeWidth: 4 });
  const bbx = ax + 30, bby = ay - 30 + off;
  ctx.fillStyle = T.ink;
  ctx.beginPath(); ctx.arc(bbx, bby, 13, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = T.orange;
  ctx.beginPath(); ctx.arc(bbx, bby, 10.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = T.orangeHi;
  ctx.beginPath(); ctx.arc(bbx, bby - 3, 6, 0, Math.PI * 2); ctx.fill();
  app.pixel('点', bbx, bby + 1, { size: 12, color: '#FFF9EA', align: 'center', baseline: 'middle', stroke: T.orangeInk, strokeWidth: 2 });
  app.addHit('btn:A', ax - r, ay - r, r * 2, r * 2, () => { app.demoHint = '收获成功！+2 萝卜 · +14 金币'; }, { sound: 'none' });
}

// ------------------------------ 农田总览 -------------------------------------------
export function drawFarm(app, modal) {
  const s = app.demoState;
  const plots = s.plots;
  const ready = plots.filter((p) => p.cropId && CROPS[p.cropId] && p.growth >= CROPS[p.cropId].days).length;
  const needWater = plots.filter((p) => p.cropId && CROPS[p.cropId] && p.growth < CROPS[p.cropId].days && !p.watered).length;
  const growing = plots.filter((p) => p.cropId && CROPS[p.cropId] && p.growth < CROPS[p.cropId].days).length;
  const emptyDry = plots.filter((p) => !p.cropId && !isPaddyPlot(p.id)).length;
  const emptyPaddy = plots.filter((p) => !p.cropId && isPaddyPlot(p.id)).length;
  const hasSprinkler = s.tools.sprinkler;
  const hasHarvester = s.tools.harvester;
  const hasSeeder = s.tools.seeder;
  const hasGreenhouse = s.tools.greenhouse;
  const est = estateInfo(s);
  const pickable = Object.values(CROPS).filter((c) => c.unlockLevel <= s.level && !c.rare);
  if (!modal.pickCrop || !CROPS[modal.pickCrop]) modal.pickCrop = 'radish';
  if (!pickable.some((c) => c.id === modal.pickCrop)) modal.pickCrop = pickable[0].id;
  const pickRows = Math.ceil(pickable.length / 5);
  const rows = Math.ceil(plots.length / 10);
  const seedH = Math.max(118, 34 + pickRows * 46 + 48);
  const contentH = 10 + 78 + 54 + 62 + (hasSeeder ? seedH + 10 : 56) + 126 + 30 + rows * 44 + 44;

  sheet(app, modal, { title: '农田总览', sub: '木牌上的农活账本 · 一键农活', scroll: { id: 'farmScroll', contentH } }, (bodyY) => {
    let y = bodyY + 12;
    const cells = [
      ['可收获', `${ready} 块`, ready > 0 ? T.bambooPale : '#F4E9D5', ready > 0 ? T.greenInk : T.muted, ready > 0 ? T.green : T.wood],
      ['需浇水', `${needWater} 块`, needWater > 0 ? '#D8E8EC' : '#F4E9D5', needWater > 0 ? '#2F6470' : T.muted, needWater > 0 ? T.blue : T.wood],
      ['生长中', `${growing} 块`, '#F4E9D5', T.inkSoft, T.gold],
      ['空地', `${emptyDry + emptyPaddy} 块`, '#F4E9D5', T.inkSoft, T.wood],
    ];
    const cw = 106;
    cells.forEach(([k, v, bg, fg, acc], i) => {
      const cx = 14 + i * 113;
      card(app, cx, y, cw, 66, { fill: bg, border: T.woodDark, accent: acc, cut: 3, shadow: true });
      app.text(k, cx + 14, y + 20, { size: 11.5, weight: 700, color: T.muted, baseline: 'middle' });
      app.text(v, cx + 14, y + 45, { size: 19, weight: 800, color: fg, baseline: 'middle' });
    });
    y += 78;

    card(app, 14, y, 452, 42, { fill: '#FBF0D8', border: '#D8BF94', cut: 3 });
    const status = [
      ['田地', `${plots.length}/${GAME.maxPlots}`, true],
      ['自动喷灌', hasSprinkler ? '已装' : '未装', hasSprinkler],
      ['智能大棚', hasGreenhouse ? '已装' : '未装', hasGreenhouse],
    ];
    status.forEach(([k, v, on], i) => {
      const sx = 28 + i * 148;
      fillPixel(app, sx, y + 17, 8, 8, 2, on ? T.green : '#C9BBA2');
      app.text(k, sx + 14, y + 21, { size: 12, weight: 700, color: T.muted, baseline: 'middle' });
      app.text(v, sx + 72, y + 21, { size: 12.5, weight: 800, color: on ? T.greenInk : T.muted, baseline: 'middle' });
    });
    y += 54;

    const bw = 216;
    button(app, {
      x: 14, y, w: bw, h: 50, label: `全部浇水（需浇 ${needWater} 块）`, icon: 'drop', style: 'secondary', size: 14.5,
      disabled: needWater <= 0, id: 'farm:waterAll',
      onClick: () => { app.demoHint = '全部浇水完成！'; },
    });
    button(app, {
      x: 250, y, w: bw, h: 50, label: hasHarvester ? `一键收获（${ready} 块）` : '一键收获（未装收割机）', icon: 'ear',
      style: hasHarvester ? 'primary' : 'secondary', size: 14.5, disabled: !hasHarvester || ready <= 0, id: 'farm:harvestAll',
      onClick: () => { app.demoHint = '一键收获 3 块：萝卜×2、生菜×3'; app.sfx?.play?.('harvest'); },
    });
    y += 62;

    if (hasSeeder) {
      card(app, 14, y, 452, seedH, { fill: T.paper, border: '#D8BF94', cut: 3, shadow: true });
      drawIcon(app.ctx, 'seed', 32, y + 20, 1);
      app.text('一键播种：先选作物', 46, y + 20, { size: 13, weight: 800, color: T.inkSoft, baseline: 'middle' });
      pickable.forEach((c, i) => {
        const col = i % 5;
        const row = Math.floor(i / 5);
        const bx = 26 + col * 86;
        const by = y + 32 + row * 46;
        const sel = modal.pickCrop === c.id;
        button(app, {
          x: bx, y: by, w: 80, h: 38, label: c.name, style: sel ? 'reward' : 'secondary', size: 13.5,
          id: `farm:pick:${c.id}`, onClick: () => { modal.pickCrop = c.id; },
        });
      });
      const pc = CROPS[modal.pickCrop];
      const riceType = pc.id === 'rice' || pc.id === 'cloudrice';
      const emptyN = riceType ? emptyPaddy : emptyDry;
      const byBtn = y + seedH - 42;
      button(app, {
        x: 26, y: byBtn, w: 428, h: 36, label: `一键播种：${pc.name}（${emptyN} 块空${riceType ? '水田' : '旱地'} · ${pc.seedCost > 0 ? `约 ${pc.seedCost} 金/颗` : '用库存种子'}）`,
        style: 'primary', size: 13, disabled: emptyN <= 0, id: 'farm:sowAll',
        onClick: () => { app.demoHint = `一键播种 ${pc.name} 完成`; },
      });
      y += seedH + 10;
    } else {
      card(app, 14, y, 452, 46, { fill: '#F4E9D5', border: '#D8BF94', cut: 3 });
      drawIcon(app.ctx, 'lock', 34, y + 23, 1);
      app.text('手扶播种机（未购买）：在农机店购买后可一键播种', 48, y + 24, { size: 12.5, weight: 600, color: T.muted, baseline: 'middle' });
      y += 56;
    }

    card(app, 14, y, 452, 120, { fill: '#EDF2E3', border: '#A9BF8E', accent: T.bamboo, cut: 3, shadow: true });
    app.pixel(`庄园评级：${est.tier.name}`, 30, y + 25, { size: 18, color: T.greenInk, baseline: 'middle' });
    app.text(`${'★'.repeat(est.idx)}${'☆'.repeat(Math.max(0, 5 - 1 - est.idx))}`, 448, y + 25, { size: 15, weight: 700, color: T.goldDeep, align: 'right', baseline: 'middle' });
    progressBar(app, 30, y + 44, 420, 10, est.progress, { fill: T.green, bg: '#DDE6CC', border: '#7E9862' });
    app.text(est.next ? `升到「${est.next.name}」还差 ${est.next.pts - est.pts} 分` : '已经是最高五星庄园，溪桥的骄傲！', 30, y + 72, { size: 12.5, weight: 700, color: T.inkSoft, baseline: 'middle' });
    app.text('积分：收获+1 · 加工+2 · 订单+4 · 送货+6 · 远征+3 · 扩建+40 · 农机+15 · 换车+30', 30, y + 98, { size: 10.5, weight: 500, color: T.muted, baseline: 'middle' });
    y += 130;

    app.text('地块一览（点一下跑过去）', 22, y + 8, { size: 13, weight: 800, color: T.inkSoft, baseline: 'middle' });
    y += 22;
    plots.forEach((plot, i) => {
      const col = i % 10;
      const row = Math.floor(i / 10);
      const bx = 22 + col * 44;
      const by = y + row * 44;
      const crop = plot.cropId ? CROPS[plot.cropId] : null;
      const isReady = crop && plot.growth >= crop.days;
      const paddy = isPaddyPlot(plot.id);
      const bg = isReady ? '#F9E6B4' : paddy && !crop ? '#D4E6EA' : !crop ? '#E9DFCF' : '#E8F0DC';
      fillPixel(app, bx, by, 40, 38, 3, isReady ? T.goldLip : T.woodDark);
      fillPixel(app, bx + 2, by + 2, 36, 34, 2, bg);
      if (crop) drawSprite(app.ctx, `crop_${crop.id}`, bx + 20, by + 20, { scale: 1.4 });
      else app.text(paddy ? '水' : '＋', bx + 20, by + 20, { size: 13, weight: 700, color: 'rgba(73,56,43,0.45)', align: 'center', baseline: 'middle' });
      if (isReady) {
        fillPixel(app, bx + 27, by - 4, 16, 16, 3, T.goldLip);
        fillPixel(app, bx + 29, by - 2, 12, 12, 2, T.gold);
        app.pixel('!', bx + 35, by + 5, { size: 10, color: T.goldInk, align: 'center', baseline: 'middle' });
      } else if (plot.watered && crop) {
        fillPixel(app, bx + 30, by + 2, 7, 7, 2, T.blue);
      }
      app.addHit(`farm:go:${plot.id}`, bx, by, 40, 40, () => { app.closeModal(); }, { sound: 'none' });
    });
    y += rows * 44 + 10;
    app.text('提示：装自动喷灌后每晚自动浇水；智能大棚让作物每晚多长 1 天。', W / 2, y + 6, { size: 11, weight: 500, color: T.muted, align: 'center', baseline: 'middle' });
  });
}

// ------------------------------ 公告栏（订单/任务/签到）-----------------------------
export function drawOrders(app, modal) {
  const s = app.demoState;
  const rep = s.village.rep;
  const idx = s.signIn.dayIndex % 7;
  const contentH = 64 + 30 + 3 * 116 + 16 + 32 + DAILY_TASKS.length * 56 + 16 + 32 + 78 + 52 + 30;
  sheet(app, modal, { title: '公告栏', sub: `村誉 ${rep} · ${villageTitle(rep)}`, scroll: { id: 'ordersScroll', contentH } }, (bodyY) => {
    let y = bodyY + 12;
    card(app, 14, y, 452, 52, { fill: '#EDF2E3', border: '#A9BF8E', accent: T.bamboo, cut: 3 });
    drawIcon(app.ctx, 'guide', 38, y + 26, 1);
    app.pixel('游戏公告', 54, y + 26, { size: 17, color: T.greenInk, baseline: 'middle' });
    app.text(`v${GAME.version} · 当前与历史更新`, 140, y + 27, { size: 11.5, weight: 600, color: '#5A6E52', baseline: 'middle' });
    button(app, { x: 346, y: y + 9, w: 108, h: 34, label: '查看公告', style: 'primary', size: 12.5, id: 'board:changelog', onClick: () => app.demoHint = '（Demo 中不跳转）' });
    y += 64;

    app.pixel('今日订单', 20, y + 16, { size: 19, color: T.ink, baseline: 'middle' });
    app.text(`每天收工后刷新 · 交单 +${VILLAGE_REP.orderGain} 村誉`, 116, y + 17, { size: 12.5, weight: 500, color: T.muted, baseline: 'middle' });
    y += 30;
    s.orders.forEach((order, oi) => {
      const h = 106;
      const x = 14;
      card(app, x, y, 452, h, { fill: order.done ? '#EFE6D3' : T.paper, border: order.done ? '#C9B593' : '#C99A56', accent: order.done ? null : T.gold, cut: 3, shadow: true });
      app.text(order.done ? '已交付' : '村里人的订单', x + 20, y + 21, { size: 13.5, weight: 800, color: order.done ? T.muted : T.inkSoft, baseline: 'middle' });
      order.items.forEach((it, i2) => {
        const item = ITEMS[it.id];
        if (!item) return;
        const iy = y + 45 + i2 * 29;
        drawItemIcon(app, it.id, x + 36, iy, 1.4);
        app.text(item.name, x + 54, iy, { size: 15, weight: 700, color: T.ink, baseline: 'middle' });
        const have = s.barn[it.id] || 0;
        const enough = have >= it.qty;
        app.pixel(`${have}/${it.qty}`, x + 150, iy, { size: 15, color: enough ? T.green : T.red, align: 'right', baseline: 'middle' });
      });
      drawSprite(app.ctx, 'coin', x + 248, y + 30, { scale: 1.7 });
      app.pixel(`+${order.coins}`, x + 262, y + 31, { size: 19, color: T.goldLip, baseline: 'middle' });
      app.text(`+${order.xp} 经验`, x + 248, y + 56, { size: 12.5, weight: 600, color: T.muted, baseline: 'middle' });
      if (order.done) {
        tag(app, x + 342, y + 60, '已完成', { bg: T.bambooPale, fg: T.greenInk, border: T.greenDeep, icon: 'check', size: 13, h: 28 });
      } else {
        const can = oi !== 2;
        button(app, {
          x: x + 334, y: y + 56, w: 100, h: 40, label: '交付', style: can ? 'primary' : 'secondary', size: 17, disabled: !can,
          id: `order:${order.id}`, onClick: () => { app.demoHint = `订单完成！+${order.coins} 金币 · +${order.xp} 经验`; },
        });
      }
      y += 116;
    });
    y += 8;

    app.pixel('每日任务', 20, y + 16, { size: 19, color: T.ink, baseline: 'middle' });
    app.text('漏做不惩罚 · 每天收工后刷新', 116, y + 17, { size: 12.5, weight: 500, color: T.muted, baseline: 'middle' });
    y += 32;
    DAILY_TASKS.forEach((def) => {
      const task = s.daily.tasks.find((t) => t.id === def.id) || { progress: 0, claimed: false };
      card(app, 14, y, 452, 50, { fill: T.paper, border: '#D8BF94', cut: 3 });
      app.text(def.name, 28, y + 19, { size: 14.5, weight: 700, color: T.ink, baseline: 'middle' });
      app.text(`奖励 ${def.coins} 金币 + ${def.xp} 经验`, 28, y + 38, { size: 11.5, weight: 500, color: T.muted, baseline: 'middle' });
      const done = task.progress >= def.target;
      progressBar(app, 224, y + 15, 88, 9, Math.min(1, task.progress / def.target), { fill: done ? T.green : T.gold, bg: '#E0CBA4', border: T.woodDeep });
      app.pixel(`${Math.min(task.progress, def.target)}/${def.target}`, 320, y + 20, { size: 13, color: T.inkSoft, baseline: 'middle' });
      if (task.claimed) {
        tag(app, 350, y + 12, '已领取', { bg: '#EFE6D3', fg: T.muted, border: '#C9B593', size: 12, h: 26 });
      } else if (done) {
        button(app, { x: 350, y: y + 9, w: 96, h: 32, label: '领取', style: 'reward', size: 14.5, id: `task:${def.id}`, onClick: () => { app.demoHint = `任务完成：+${def.coins} 金币`; } });
      } else {
        tag(app, 350, y + 12, '未完成', { bg: '#EFE6D3', fg: T.muted, border: '#C9B593', size: 12, h: 26 });
      }
      y += 56;
    });
    y += 8;

    app.pixel('每日签到', 20, y + 16, { size: 19, color: T.ink, baseline: 'middle' });
    app.text('7 天一轮 · 断签不惩罚', 116, y + 17, { size: 12.5, weight: 500, color: T.muted, baseline: 'middle' });
    y += 32;
    const claimedToday = s.signIn.lastClaimDay === s.day;
    for (let i = 0; i < 7; i++) {
      const bw = 58;
      const bx = 19 + i * 63.5;
      const reward = SIGN_IN_REWARDS[i];
      const isPast = i < idx;
      const isCurrent = i === idx;
      card(app, bx, y, bw, 66, { fill: isPast ? '#E9DCC3' : isCurrent ? '#F8E4AE' : T.paper, border: isCurrent ? T.goldLip : '#D8BF94', cut: 3, shadow: isCurrent });
      app.pixel(`第${i + 1}天`, bx + bw / 2, y + 14, { size: 11, color: isPast ? T.muted : T.inkSoft, align: 'center', baseline: 'middle' });
      drawSprite(app.ctx, 'coin', bx + bw / 2, y + 34, { scale: 1.5 });
      app.pixel(`${reward.coins}`, bx + bw / 2, y + 54, { size: 13, color: isPast ? T.muted : T.goldLip, align: 'center', baseline: 'middle' });
      if (isPast) drawIcon(app.ctx, 'check', bx + bw - 12, y + 12, 1);
    }
    y += 76;
    const reward = SIGN_IN_REWARDS[idx];
    button(app, {
      x: 130, y, w: 220, h: 44, label: claimedToday ? '今天已签到' : `签到 +${reward.coins} 金币`, style: claimedToday ? 'secondary' : 'reward',
      size: 17, disabled: claimedToday, icon: 'star', id: 'signin',
      onClick: () => { app.demoHint = `签到成功：+${reward.coins} 金币`; },
    });
    y += 52;
  });
}

// ------------------------------ 仓库 ----------------------------------------------
export function drawBarn(app, modal) {
  const s = app.demoState;
  const entries = Object.entries(s.barn).filter(([, q]) => q > 0);
  const cellW = 140, cellH = 116, gap = 10, x0 = 20;
  const rows = Math.max(1, Math.ceil(entries.length / 3));
  const contentH = 64 + rows * (cellH + gap) + 16;
  sheet(app, modal, { title: '仓库', sub: '总价值 284 金币', scroll: { id: 'barnScroll', contentH } }, (bodyY) => {
    let y = bodyY + 12;
    button(app, { x: 14, y, w: 150, h: 42, label: '一键卖出全部', icon: 'ear', style: 'secondary', size: 14, id: 'barn:sellAll', onClick: () => { app.demoHint = '卖出全部库存，获得 284 金币'; } });
    app.text('种子：萝卜×3 生菜×2 水稻×2', 176, y + 21, { size: 12.5, weight: 600, color: T.muted, baseline: 'middle' });
    y += 58;
    entries.forEach(([id, qty], i) => {
      const item = ITEMS[id];
      if (!item) return;
      const col = i % 3, row = Math.floor(i / 3);
      const x = x0 + col * (cellW + gap);
      const yy = y + row * (cellH + gap);
      card(app, x, yy, cellW, cellH, { fill: T.paper, border: '#C99A56', cut: 3, shadow: true });
      fillPixel(app, x + 14, yy + 12, 54, 48, 2, '#EFE0C2');
      drawItemIcon(app, id, x + 41, yy + 36, 2.0);
      fillPixel(app, x + cellW - 54, yy + 8, 46, 22, 3, T.ink);
      fillPixel(app, x + cellW - 52, yy + 10, 42, 18, 2, T.woodDeep);
      app.pixel(`×${qty}`, x + cellW - 31, yy + 20, { size: 12, color: T.gold, align: 'center', baseline: 'middle' });
      app.text(item.name, x + cellW / 2, yy + 78, { size: 15.5, weight: 700, color: T.ink, align: 'center', baseline: 'middle' });
      app.text(`单价 ${item.sell}`, x + cellW / 2, yy + 99, { size: 12, weight: 500, color: T.muted, align: 'center', baseline: 'middle' });
      app.addHit(`barn:${id}`, x, yy, cellW, cellH, () => app.demoHint = `${item.name} · 单价 ${item.sell} 金币`, { sound: 'none' });
    });
  });
}

// ------------------------------ 农机店 ---------------------------------------------
export function drawShop(app, modal) {
  const s = app.demoState;
  const est = estateInfo(s);
  const contentH = 12 + 56 + 34 + TOOLS.length * 112 + 44 + VEHICLE_ORDER.length * 128 + 60;
  sheet(app, modal, { title: '农机店', sub: '买农机、换新车，把农场做大', scroll: { id: 'shopScroll', contentH } }, (bodyY) => {
    let y = bodyY + 12;
    card(app, 14, y, 452, 50, { fill: '#FBF0D8', border: '#D8BF94', accent: T.gold, cut: 3 });
    drawSprite(app.ctx, 'coin', 38, y + 25, { scale: 1.9 });
    app.pixel(String(s.coins), 56, y + 26, { size: 19, color: T.goldLip, baseline: 'middle' });
    app.text(`当前车辆：${VEHICLES[s.vehicles.active].name}`, 180, y + 26, { size: 13, weight: 700, color: T.inkSoft, baseline: 'middle' });
    app.text(`${est.tier.name} · ${est.pts} 分`, 448, y + 26, { size: 12.5, weight: 700, color: T.muted, align: 'right', baseline: 'middle' });
    y += 64;

    app.pixel('农机具', 20, y + 16, { size: 19, color: T.ink, baseline: 'middle' });
    app.text('一次性买断，永久生效', 96, y + 17, { size: 12.5, weight: 500, color: T.muted, baseline: 'middle' });
    y += 30;
    TOOLS.forEach((tool) => {
      const owned = s.tools[tool.id];
      const can = !owned && s.coins >= tool.cost && s.level >= tool.level;
      card(app, 14, y, 452, 102, { fill: owned ? '#EDF2E3' : T.paper, border: owned ? '#A9BF8E' : '#C99A56', accent: owned ? T.bamboo : T.gold, cut: 3, shadow: true });
      fillPixel(app, 26, y + 14, 74, 74, 3, owned ? '#DDE9C8' : '#EFE0C2');
      drawSprite(app.ctx, tool.icon, 63, y + 51, { scale: 2.4 });
      app.pixel(tool.name, 112, y + 26, { size: 19, color: T.ink, baseline: 'middle' });
      tag(app, 112 + app.measurePixel(tool.name, 19) + 8, y + 15, `Lv.${tool.level}`, { bg: T.bambooPale, fg: T.greenInk, border: T.greenDeep, size: 11, h: 20 });
      app.paragraph(tool.desc, 112, y + 38, 240, { size: 11.5, weight: 500, color: T.inkSoft, lineHeight: 17, maxLines: 3 });
      if (owned) {
        const tw = app.measurePixel('已拥有', 13) + 12;
        tag(app, 364 + (90 - tw) / 2, y + 36, '已拥有', { bg: '#EFE6D3', fg: T.muted, border: '#C9B593', size: 13, h: 30 });
      } else {
        button(app, { x: 364, y: y + 28, w: 90, h: 40, label: `${tool.cost} 金`, style: can ? 'reward' : 'secondary', size: 13, disabled: !can, id: `tool:${tool.id}`, onClick: () => { app.demoHint = `购买了${tool.name}`; } });
      }
      y += 112;
    });
    y += 6;

    app.pixel('车辆', 20, y + 16, { size: 19, color: T.ink, baseline: 'middle' });
    app.text('同时只能开一辆；影响送货载货量、小费与村内车速', 88, y + 17, { size: 12.5, weight: 500, color: T.muted, baseline: 'middle' });
    y += 30;
    VEHICLE_ORDER.forEach((vid) => {
      const v = VEHICLES[vid];
      const active = s.vehicles.active === vid;
      const owned = s.vehicles.owned.includes(vid);
      card(app, 14, y, 452, 118, { fill: active ? '#EDF2E3' : T.paper, border: active ? '#A9BF8E' : '#C99A56', accent: active ? T.bamboo : T.wood, cut: 3, shadow: true });
      fillPixel(app, 26, y + 16, 84, 84, 3, active ? '#DDE9C8' : '#EFE0C2');
      drawTricycle(app, 68, y + 82, false, false);
      app.pixel(v.name, 124, y + 26, { size: 19, color: T.ink, baseline: 'middle' });
      if (active) tag(app, 124 + app.measurePixel(v.name, 19) + 8, y + 15, '使用中', { bg: T.green, fg: '#FFF9EA', border: T.greenInk, size: 11, h: 20 });
      else if (owned) tag(app, 124 + app.measurePixel(v.name, 19) + 8, y + 15, '已拥有', { bg: T.bambooPale, fg: T.greenInk, border: T.greenDeep, size: 11, h: 20 });
      app.text(`载货 ${v.cargo} 单 · 小费 +${Math.round(v.tipBonus * 100)}% · 车速 ${v.villageSpeed} · 护甲 ${v.armor}`, 124, y + 52, { size: 11.5, weight: 700, color: T.inkSoft, baseline: 'middle' });
      app.paragraph(v.desc, 124, y + 64, 236, { size: 11, weight: 500, color: T.muted, lineHeight: 16, maxLines: 2 });
      if (active) {
        const tw = app.measurePixel('使用中', 13) + 12;
        tag(app, 362 + (92 - tw) / 2, y + 42, '使用中', { bg: '#EFE6D3', fg: T.muted, border: '#C9B593', size: 13, h: 30 });
      } else if (owned) {
        button(app, { x: 362, y: y + 36, w: 92, h: 38, label: '换上', style: 'primary', size: 13.5, id: `veh:${vid}`, onClick: () => { app.demoHint = `换上${v.name}`; } });
      } else {
        button(app, { x: 362, y: y + 36, w: 92, h: 38, label: `${v.cost} 金`, style: s.level >= v.level && s.coins >= v.cost ? 'reward' : 'secondary', size: 13, disabled: s.level < v.level || s.coins < v.cost, id: `veh:${vid}`, onClick: () => { app.demoHint = `购买了${v.name}`; } });
      }
      y += 128;
    });
    y += 6;
  });
}

// ------------------------------ 设置 -----------------------------------------------
export function drawSettings(app, modal) {
  const s = app.demoState;
  const contentH = 12 + 2 * 80 + 3 * 120 + 92 + 150 + 60 + 20;
  sheet(app, modal, { title: '设置', sub: '声音、操作与存档', scroll: { id: 'settingsScroll', contentH } }, (bodyY) => {
    let y = bodyY + 12;
    const row = (iconName, title, desc, btnLabel, on, onToggle) => {
      card(app, 14, y, 452, 70, { fill: '#FBF0D8', border: '#D8BF94', accent: on ? T.bamboo : null, cut: 3 });
      fillPixel(app, 26, y + 16, 38, 38, 2, on ? '#DDE9C8' : '#EFE6D3');
      drawIcon(app.ctx, iconName, 45, y + 35, 2);
      app.text(title, 76, y + 24, { size: 14.5, weight: 800, color: T.ink, baseline: 'middle' });
      app.paragraph(desc, 76, y + 33, 268, { size: 10.5, weight: 500, color: T.muted, lineHeight: 15, maxLines: 2 });
      button(app, { x: 354, y: y + 18, w: 98, h: 36, label: btnLabel, style: on ? 'primary' : 'secondary', size: 12.5, id: `set:${title}`, onClick: onToggle });
      y += 80;
    };
    const choiceRow = (title, desc, choices, current, onPick) => {
      card(app, 14, y, 452, 110, { fill: '#FBF0D8', border: '#D8BF94', cut: 3 });
      app.text(title, 30, y + 22, { size: 14.5, weight: 800, color: T.ink, baseline: 'middle' });
      app.paragraph(desc, 30, y + 32, 424, { size: 10.5, weight: 500, color: T.muted, lineHeight: 15, maxLines: 2 });
      const gap = 8;
      const bw = (424 - gap * (choices.length - 1)) / choices.length;
      choices.forEach((ch, i) => {
        const on = ch.value === current;
        button(app, { x: 30 + i * (bw + gap), y: y + 68, w: bw, h: 34, label: ch.label, style: on ? 'primary' : 'secondary', size: 13, id: `choice:${title}:${ch.label}`, onClick: () => onPick(ch.value) });
      });
      y += 120;
    };
    row('gear', '音效', '点击、种植、收获、开奖的合成音效（无需下载）', s.settings.sfx ? '已开启' : '已关闭', s.settings.sfx, () => { s.settings.sfx = !s.settings.sfx; });
    row('star', '背景音乐', '程序化合成的村庄 / 棋牌室 / 公路驾驶 BGM，按场景自动切换', s.settings.bgm ? '已开启' : '已关闭', s.settings.bgm, () => { s.settings.bgm = !s.settings.bgm; });
    choiceRow('摇杆方式', '跟随手指：在移动区任意位置按下都会出现摇杆；固定摇杆：老式角落摇杆。', [
      { label: '跟随手指', value: 'dynamic' }, { label: '固定摇杆', value: 'fixed' },
    ], s.settings.joyMode, (v) => { s.settings.joyMode = v; });
    choiceRow('按键大小', '同时调整摇杆与互动键的大小（村庄与后山实操都生效）。', [
      { label: '小', value: 0.86 }, { label: '标准', value: 1 }, { label: '大', value: 1.16 },
    ], s.settings.controlScale, (v) => { s.settings.controlScale = v; });
    choiceRow('按键位置', '镜像布局适合左撇子：互动键换到左边，摇杆换到右边。', [
      { label: '默认：左摇杆', value: false }, { label: '镜像：右摇杆', value: true },
    ], s.settings.mirrorControls, (v) => { s.settings.mirrorControls = v; });

    card(app, 14, y, 452, 84, { fill: '#FBF0D8', border: '#D8BF94', cut: 3 });
    app.text('存档', 30, y + 24, { size: 14.5, weight: 800, color: T.ink, baseline: 'middle' });
    app.text(`第 ${s.day} 天 · 金币 ${s.coins} · Lv.${s.level} · 自动保存在本机浏览器`, 30, y + 48, { size: 11, weight: 500, color: T.muted, baseline: 'middle' });
    button(app, { x: 354, y: y + 24, w: 98, h: 36, label: '重置存档', style: 'danger', size: 12.5, id: 'set:reset', onClick: () => app.openModal({ type: 'confirm' }) });
    y += 92;

    card(app, 14, y, 452, 142, { fill: '#EDF2E3', border: '#A9BF8E', accent: T.bamboo, cut: 3 });
    app.text('关于这个版本', 30, y + 22, { size: 13.5, weight: 800, color: T.greenInk, baseline: 'middle' });
    app.paragraph(`溪桥小农庄 v${GAME.version} · 慢生活农场物语\n种田 + 鱼塘钓鱼 + 后山远征 + 银行周转 + 农机店 + 公路送货 + 村口棋牌室。\n存档保存在当前浏览器；清缓存或换设备会丢失。`, 30, y + 34, 416, { size: 11, weight: 500, color: '#4F6049', lineHeight: 18 });
    y += 152;
    button(app, { x: 140, y: y + 2, w: 200, h: 42, label: '回到游戏', style: 'primary', size: 15, id: 'set:back', onClick: () => app.closeModal() });
  });
}

// ------------------------------ 图鉴 -----------------------------------------------
export function drawCodex(app, modal) {
  const s = app.demoState;
  const sections = [
    { key: 'crops', title: '作物', icon: 'seed', ids: Object.keys(CROPS).slice(0, 8), draw: (id, cx, cy) => drawSprite(app.ctx, `crop_${id}`, cx, cy, { scale: 2.2 }) },
    { key: 'fish', title: '鱼', icon: 'fish', ids: Object.keys(FISH).slice(0, 8), draw: (id, cx, cy) => drawFish(app.ctx, id, cx, cy, { scale: 2.3 }) },
  ];
  const rowsPer = (n) => Math.ceil(n / 4);
  let contentH = 16;
  for (const sec of sections) contentH += 34 + rowsPer(sec.ids.length) * 104 + 8;
  contentH += 20;
  sheet(app, modal, { title: '溪桥图鉴', sub: '首次收获 / 捕获 / 击败有金币奖励', scroll: { id: 'codexScroll', contentH } }, (bodyY) => {
    let y = bodyY + 14;
    for (const sec of sections) {
      const got = sec.ids.filter((id) => s.codex[sec.key]?.[id]?.discovered).length;
      drawIcon(app.ctx, sec.icon, 28, y + 12, 1);
      app.pixel(sec.title, 42, y + 13, { size: 17, color: T.ink, baseline: 'middle' });
      const tw = app.measurePixel(`${got}/${sec.ids.length}`, 11.5) + 12;
      tag(app, 448 - tw, y + 1, `${got}/${sec.ids.length}`, { bg: T.bambooPale, fg: T.greenInk, border: T.greenDeep, size: 11.5, h: 22 });
      y += 28;
      sec.ids.forEach((id, i) => {
        const col = i % 4, row = Math.floor(i / 4);
        const x = 14 + col * 114;
        const cy = y + row * 104;
        const entry = s.codex[sec.key]?.[id];
        const found = !!entry?.discovered;
        card(app, x, cy, 106, 96, { fill: found ? T.paper : '#EDE3D0', border: found ? '#C99A56' : '#D0BC96', cut: 3, shadow: found });
        const cx = x + 53;
        if (found) sec.draw(id, cx, cy + 40);
        else {
          app.ctx.save(); app.ctx.globalAlpha = 0.14; sec.draw(id, cx, cy + 40); app.ctx.restore();
          app.text('?', cx, cy + 40, { size: 20, weight: 900, color: 'rgba(73,56,43,0.4)', align: 'center', baseline: 'middle' });
        }
        const name = found ? (sec.key === 'crops' ? CROPS[id].name : FISH[id].name) : '？？？';
        app.text(name, cx, cy + 78, { size: 11.5, weight: 700, color: found ? T.ink : T.muted, align: 'center', baseline: 'middle' });
      });
      y += rowsPer(sec.ids.length) * 104 + 8;
    }
  });
}

// ------------------------------ 对话框 ---------------------------------------------
export function drawConfirm(app, modal) {
  dialog(app, modal, { w: 396, h: 224, title: '重置存档？', closeable: true }, (x, y, w, h) => {
    app.paragraph('当前进度会被删除，无法恢复。', x + 26, y + 52, w - 52, { size: 14, weight: 600, color: T.inkSoft, lineHeight: 22 });
    const by = y + h - 64;
    const bw = (w - 60) / 2;
    button(app, { x: x + 24, y: by, w: bw, h: 42, label: '取消', style: 'secondary', size: 15, id: 'confirm:cancel', onClick: () => app.closeModal() });
    button(app, { x: x + 36 + bw, y: by, w: bw, h: 42, label: '重置', style: 'danger', size: 15, id: 'confirm:ok', onClick: () => { app.closeModal(); app.demoHint = '（Demo 中不会真的删除）'; } });
  });
}

// ------------------------------ 标题页 ---------------------------------------------
export function drawTitle(app) {
  drawBackdrop(app, 'title');
  const ctx = app.ctx;
  const g = ctx.createLinearGradient(0, 360, 0, H);
  g.addColorStop(0, 'rgba(40,28,16,0)');
  g.addColorStop(0.55, 'rgba(40,28,16,0.34)');
  g.addColorStop(1, 'rgba(34,22,12,0.72)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 360, W, H - 360);
  const cx = W / 2;

  const px = 36, py = 128, pw = 408, ph = 150;
  fillPixel(app, px + 2, py + 7, pw, ph, 5, 'rgba(30,18,8,0.36)');
  fillPixel(app, px, py, pw, ph, 5, T.ink);
  fillPixel(app, px + 3, py + 3, pw - 6, ph - 6, 4, T.wood);
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = 'rgba(94,58,30,0.22)';
    ctx.fillRect(px + 12, py + 18 + i * 28, pw - 24, 2);
  }
  fillPixel(app, px + 6, py + 6, pw - 12, 4, 2, T.woodHi);
  fillPixel(app, px + 22, py + 24, pw - 44, ph - 48, 4, T.woodDeep);
  fillPixel(app, px + 25, py + 27, pw - 50, ph - 54, 3, T.paper);
  ctx.fillStyle = T.green; ctx.fillRect(px + 25, py + 27, pw - 50, 5);
  ctx.fillStyle = T.greenHi; ctx.fillRect(px + 25, py + 27, pw - 50, 1.5);
  drawSprite(ctx, 'crop_radish', px + 46, py + 56, { scale: 2.0 });
  drawSprite(ctx, 'crop_strawberry', px + 48, py + 112, { scale: 1.8 });
  drawSprite(ctx, 'crop_pumpkin', px + pw - 46, py + 58, { scale: 1.9 });
  drawSprite(ctx, 'crop_rice', px + pw - 48, py + 112, { scale: 1.8 });
  app.pixel('溪桥小农庄', cx, py + 66, { size: 46, color: '#3B2614', align: 'center', baseline: 'middle', stroke: '#FFF4DC', strokeWidth: 8 });
  app.pixel('溪桥小农庄', cx, py + 66, { size: 46, color: '#D97A34', align: 'center', baseline: 'middle' });
  app.text('慢生活农场物语', cx, py + 108, { size: 17, weight: 700, color: T.inkSoft, align: 'center', baseline: 'middle' });
  ctx.strokeStyle = T.woodDeep;
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(px + 70, py); ctx.lineTo(px + 96, py - 22); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(px + pw - 70, py); ctx.lineTo(px + pw - 96, py - 22); ctx.stroke();

  let y = 420;
  button(app, {
    x: 76, y, w: 328, h: 72, label: '回村承包', style: 'primary', size: 26, icon: 'barn',
    sub: '接手爷爷的田和鱼塘 · 21 天还清 3000 金币', id: 'title:challenge', onClick: () => app.demoHint = '（Demo：请用下方标签切换场景）',
  });
  y += 92;
  button(app, {
    x: 76, y, w: 328, h: 60, label: '悠闲模式', style: 'secondary', size: 21, icon: 'leaf',
    sub: '没有欠款 · 按自己的节奏慢慢种', id: 'title:cozy', onClick: () => app.demoHint = '（Demo：请用下方标签切换场景）',
  });
  y += 78;
  const swatches = [[T.paper, '奶油纸'], [T.wood, '木质棕'], [T.green, '稻田绿'], [T.gold, '麦穗金'], [T.orange, '柿子橙'], [T.red, '赤陶红'], [T.blue, '水蓝'], [T.ink, '深木棕']];
  const sw = 46, gap = 8;
  const sx0 = (W - (swatches.length * sw + (swatches.length - 1) * gap)) / 2;
  swatches.forEach(([col, name], i) => {
    const sx = sx0 + i * (sw + gap);
    fillPixel(app, sx, 700, sw, sw, 3, T.ink);
    fillPixel(app, sx + 2, 702, sw - 4, sw - 4, 2, col);
    app.text(name, sx + sw / 2, 760, { size: 10.5, weight: 700, color: '#FFF9EA', align: 'center', baseline: 'middle', stroke: T.ink, strokeWidth: 3 });
  });
  app.text(`v${GAME.version} · UI 视觉升级 Demo`, cx, H - 52, { size: 12, weight: 600, color: 'rgba(255,249,234,0.9)', align: 'center', baseline: 'middle', stroke: T.ink, strokeWidth: 3 });
}
