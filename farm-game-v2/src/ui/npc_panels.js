// ---------------------------------------------------------------------------
// v2.2 村庄来客 / 黑市 面板：行商老赵、流动棋牌车（鱼群转盘）、灰帽商人、讨债人
// 每个 NPC 一个导出 draw 函数 + 共用弹窗内粒子；逻辑全部来自 core/npcs.js
// 新增 NPC 时：在 core/npcs.js 加数据/动作 → 这里加 drawXxx → app.js 的 drawModal 注册
// ---------------------------------------------------------------------------
import { C, W, H, FONT_PIXEL } from './framework.js';
import { drawSprite, drawFish } from './sprites.js';
import * as A from '../core/actions.js';
import * as N from '../core/npcs.js';
import {
  WHEEL_SEGMENTS, WHEEL_META, BET_AMOUNTS, BLACK_MARKET, NPC_DEFS, GAME, GUNS, GUN_ORDER, GUNFIGHT, ELECTRO,
} from '../core/data.js';
import * as Gcore from '../core/gunfight.js';
import * as NetCore from '../core/nets.js';

const clamp01 = (v) => Math.max(0, Math.min(1, v));

function ensureFx(modal) {
  if (!modal.fx) modal.fx = {};
  if (!modal.fx.parts) modal.fx.parts = [];
  return modal.fx;
}

function spawnParts(modal, x, y, colors, count = 22, opts = {}) {
  const fx = ensureFx(modal);
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = (opts.speed || 200) * (0.35 + Math.random() * 0.8);
    fx.parts.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (opts.up || 110),
      g: opts.gravity ?? 420, t: 0, life: 0.55 + Math.random() * 0.45,
      size: 4 + Math.random() * 3.5, color: colors[i % colors.length], shape: opts.shape || 'square',
      rot: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 9,
    });
  }
}

function updateParts(modal, dt) {
  const fx = modal.fx;
  if (!fx?.parts?.length) return;
  for (const p of fx.parts) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.g * dt; p.rot += p.vr * dt; }
  fx.parts = fx.parts.filter((p) => p.t < p.life);
}

function drawParts(app, modal) {
  const fx = modal.fx;
  if (!fx?.parts?.length) return;
  const ctx = app.ctx;
  for (const p of fx.parts) {
    ctx.save();
    ctx.globalAlpha = clamp01(1 - p.t / p.life);
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.fillStyle = p.color;
    if (p.shape === 'circle') { ctx.beginPath(); ctx.arc(0, 0, p.size * 0.5, 0, Math.PI * 2); ctx.fill(); }
    else if (p.shape === 'diamond') { ctx.beginPath(); ctx.moveTo(0, -p.size * 0.7); ctx.lineTo(p.size * 0.6, 0); ctx.lineTo(0, p.size * 0.7); ctx.lineTo(-p.size * 0.6, 0); ctx.closePath(); ctx.fill(); }
    else ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.75);
    ctx.restore();
  }
}

function drawTopBar(app, bodyY, today = false) {
  const s = app.state;
  drawSprite(app.ctx, 'coin', 30, bodyY + 12, { scale: 1.9 });
  app.pixel(`${s.coins}`, 46, bodyY + 13, { size: 19, color: '#7a4a1a', baseline: 'middle' });
  if (today) {
    const tn = s.casino.todayDay === s.day ? s.casino.todayNet || 0 : 0;
    app.text(`今日 ${tn === 0 ? '持平' : tn > 0 ? `+${tn}` : `${tn}`}`, 128, bodyY + 13, {
      size: 13, weight: 600, color: tn > 0 ? '#3f7a53' : tn < 0 ? C.red : C.muted, baseline: 'middle',
    });
  }
  app.text(s.settings.safeMode !== false ? '押注保护：开' : '押注保护：关', W - 22, bodyY + 13, { size: 12.5, weight: 500, color: C.muted, align: 'right', baseline: 'middle' });
}

// ------------------------------ 行商老赵 -------------------------------------
export function drawMerchant(app, modal) {
  const s = app.state;
  const offers = N.merchantOffers(s);
  const contentH = 8 + 62 + 34 + offers.length * 108 + 46;
  app.sheet(modal, {
    title: NPC_DEFS.merchant.name,
    sub: '游走四乡的货郎 · 每日特供',
    scroll: { id: 'merchantScroll', contentH },
  }, (bodyY) => {
    let y = bodyY + 8;
    app.panel(14, y, 452, 54, { fill: '#fff1d4', border: C.borderSoft, radius: 12, line: 2.5, lift: 3, shadow: 'rgba(58,42,30,0.16)' });
    drawSprite(app.ctx, 'coin', 36, y + 27, { scale: 2.0 });
    app.pixel(`${s.coins}`, 54, y + 28, { size: 22, color: '#7a4a1a', baseline: 'middle' });
    app.text('“货郎担子一放，看看今天带了什么好东西？”', 158, y + 27, { size: 13, weight: 600, color: C.inkSoft, baseline: 'middle' });
    y += 68;
    app.pixel('今日特供', 22, y + 10, { size: 19, color: C.ink, baseline: 'middle' });
    app.text('比平时便宜一点 · 每样有限购', 118, y + 11, { size: 12, weight: 500, color: C.muted, baseline: 'middle' });
    y += 28;
    offers.forEach((o) => {
      const can = o.remaining > 0 && s.coins >= o.price;
      const soldOut = o.remaining <= 0;
      app.panel(14, y, 452, 98, { fill: soldOut ? '#f0e9dc' : C.paper, border: C.borderSoft, radius: 12, line: 2.5, lift: 3, shadow: 'rgba(58,42,30,0.16)' });
      app.fillRoundRect(24, y + 17, 64, 64, 12, '#eef3df');
      if (o.kind === 'seed') drawSprite(app.ctx, 'seed', 56, y + 49, { scale: 2.1 });
      else if (o.kind === 'bait') drawFish(app.ctx, 'crucian', 56, y + 49, { scale: 2.2 });
      else drawSprite(app.ctx, 'coin', 56, y + 49, { scale: 2.0 });
      app.pixel(o.name, 100, y + 26, { size: 19, color: soldOut ? C.muted : C.ink, baseline: 'middle' });
      app.pill(100 + app.measurePixel(o.name, 19) + 8, y + 15, 46, 21, { fill: '#ffe9a8', text: '特供', color: '#7a4a1a', size: 11 });
      app.paragraph(o.desc, 100, y + 38, 240, { size: 12, weight: 500, color: C.inkSoft, lineHeight: 17, maxLines: 2 });
      app.text(`特供价 ${o.price} 金（平时约 ${o.base}） · 今日还剩 ${o.remaining}/${o.limit}`, 100, y + 82, { size: 11.5, weight: 700, color: can ? '#8a5a1c' : C.muted, baseline: 'middle' });
      app.button({
        x: 354, y: y + 26, w: 100, h: 44, label: soldOut ? '卖完了' : '买下', style: can ? 'primary' : 'secondary', size: 17,
        disabled: !can, id: `merchant:buy:${o.id}`,
        onClick: () => {
          const res = N.buyMerchantOffer(s, o.id);
          if (!app.handleResult(res)) return;
          app.sfx.play('coin');
          app.toastMsg(`买到「${res.offer.name}」！`, 'success');
        },
      });
      y += 108;
    });
    app.text('老赵每天换一个落脚点（公告栏旁 / 老屋前 / 加工坊旁），明天带的东西也会换。', W / 2, y + 14, { size: 12, weight: 500, color: C.muted, align: 'center', baseline: 'middle' });
  });
}

// ------------------------------ 流动棋牌车 · 鱼群转盘 -------------------------
export function drawWheel(app, modal) {
  const s = app.state;
  const seg = (Math.PI * 2) / WHEEL_SEGMENTS.length;
  const spinsLeft = N.wheelSpinsLeft(s);
  const anim = modal.anim && modal.anim.type === 'wheel' ? modal.anim : null;
  const busy = !!anim;
  if (modal.chip === undefined) modal.chip = BET_AMOUNTS.includes(50) ? 50 : BET_AMOUNTS[0];
  const opts = A.getBetOptions(s);
  if (!opts.includes(modal.chip)) modal.chip = opts.length ? opts[0] : 0;

  app.sheet(modal, { title: '鱼群转盘', sub: '流动棋牌车 · 20 格鱼篓 · 今日限转 5 次' }, (bodyY) => {
    const ctx = app.ctx;
    const fx = ensureFx(modal);
    drawTopBar(app, bodyY, true);
    // 牌桌
    const ty = bodyY + 30;
    app.fillRoundRect(20, ty, W - 40, 340, 18, '#2f5a3a');
    app.fillRoundRect(24, ty + 4, W - 48, 332, 15, '#356544');
    app.strokeRoundRect(24, ty + 4, W - 48, 332, 15, 'rgba(255,244,220,0.18)', 2);

    const cx = W / 2;
    const cy = ty + 150;
    const R = 116;
    // 当前角度
    let rot = modal.wheelBase || 0;
    if (anim) {
      const k = clamp01(anim.t / anim.dur);
      const e = 1 - Math.pow(1 - k, 3);
      rot = anim.from + (anim.to - anim.from) * e;
    }
    // 转盘阴影
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.arc(cx, cy + 6, R + 10, 0, Math.PI * 2); ctx.fill();
    // 外圈
    ctx.fillStyle = '#3a2a1e';
    ctx.beginPath(); ctx.arc(cx, cy, R + 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f2b441';
    ctx.beginPath(); ctx.arc(cx, cy, R + 4, 0, Math.PI * 2); ctx.fill();
    // 扇形
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    for (let i = 0; i < WHEEL_SEGMENTS.length; i++) {
      const mult = WHEEL_SEGMENTS[i];
      const meta = WHEEL_META[String(mult)] || WHEEL_META['0'];
      const a0 = i * seg;
      const a1 = a0 + seg;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, R, a0, a1);
      ctx.closePath();
      ctx.fillStyle = meta.color;
      ctx.fill();
      ctx.strokeStyle = 'rgba(43,35,24,0.35)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      // 标签
      ctx.save();
      ctx.rotate(a0 + seg / 2);
      app.pixel(meta.short, R * 0.68, 1, { size: 12.5, color: meta.ink, align: 'center', baseline: 'middle' });
      ctx.restore();
    }
    ctx.restore();
    // 中心轴
    ctx.fillStyle = '#2b1a12';
    ctx.beginPath(); ctx.arc(cx, cy, 34, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f2b441';
    ctx.beginPath(); ctx.arc(cx, cy, 27, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff1d4';
    ctx.beginPath(); ctx.arc(cx, cy, 20, 0, Math.PI * 2); ctx.fill();
    app.pixel('鱼', cx, cy + 1, { size: 19, color: '#7a4a1a', align: 'center', baseline: 'middle' });
    // 指针（顶部朝下）
    ctx.fillStyle = '#2b1a12';
    ctx.beginPath();
    ctx.moveTo(cx - 14, cy - R - 24); ctx.lineTo(cx + 14, cy - R - 24); ctx.lineTo(cx, cy - R + 8);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#FFF4DC';
    ctx.beginPath();
    ctx.moveTo(cx - 9, cy - R - 20); ctx.lineTo(cx + 9, cy - R - 20); ctx.lineTo(cx, cy - R + 2);
    ctx.closePath(); ctx.fill();

    // 结果行
    let line1 = '选筹码，转动转盘试试手气';
    let lineColor = '#FFF4DC';
    const wr = modal.wheelResult;
    if (busy) { line1 = '转盘飞快转动中…'; }
    else if (wr) {
      const meta = WHEEL_META[String(wr.mult)] || WHEEL_META['0'];
      if (wr.payout > 0) {
        line1 = `停在 ${meta.short} · ${meta.label}！返还 ${wr.payout} 金币（净 ${wr.net >= 0 ? '+' : ''}${wr.net}）`;
        lineColor = wr.net > 0 ? '#FFE9A8' : '#FFF4DC';
      } else { line1 = `停在 ×0 · 空网…… 下次好运`; lineColor = '#ffb3a8'; }
    }
    app.pixel(line1, W / 2, ty + 288, { size: 17, color: lineColor, align: 'center', baseline: 'middle' });
    app.text('20 格：空网×2 · ×0.2×7 · ×0.5×5 · ×1×3 · ×2×2 · 鱼王×8×1 · 长期回报率约 94.5%', W / 2, ty + 316, { size: 10.5, weight: 500, color: 'rgba(255,244,220,0.65)', align: 'center', baseline: 'middle' });

    drawParts(app, modal);

    // 筹码
    let y = ty + 354;
    app.text('筹码', 22, y + 19, { size: 13.5, weight: 700, color: C.inkSoft, baseline: 'middle' });
    const cw = 76; const cgap = 7; const cx0 = 62;
    BET_AMOUNTS.forEach((amt, i) => {
      app.button({
        x: cx0 + i * (cw + cgap), y, w: cw, h: 38, label: `${amt}`, style: modal.chip === amt ? 'accent' : 'secondary', size: 16,
        disabled: busy, onClick: () => { modal.chip = amt; app.sfx.play('click'); },
      });
    });
    y += 46;
    app.button({
      x: 92, y, w: 296, h: 52,
      label: busy ? '转盘转动中…' : (spinsLeft <= 0 ? '今天转盘转完了，明天再来' : `转一转（押 ${modal.chip} · 今日还剩 ${spinsLeft} 次）`),
      style: 'primary', size: 18, disabled: busy || spinsLeft <= 0 || !opts.includes(modal.chip) || modal.chip <= 0,
      id: 'wheel:spin',
      onClick: () => {
        if (modal.anim) return;
        const res = A.spinWheel(s, modal.chip);
        if (!app.handleResult(res)) return;
        const base = modal.wheelBase || 0;
        const target = -Math.PI / 2 - (res.idx + 0.5) * seg;
        let delta = (target - base) % (Math.PI * 2);
        if (delta < 0) delta += Math.PI * 2;
        const to = base + delta + Math.PI * 2 * 5;
        modal.wheelResult = res;
        modal.anim = { type: 'wheel', t: 0, dur: 2.4, from: base, to, idx: res.idx, res };
        app.sfx.play('diceShake');
      },
    });
    app.text('押注即扣筹码，停在对应格按倍率返还（含本金）；每日 5 次，次日重置。', W / 2, y + 70, { size: 11, weight: 500, color: C.muted, align: 'center', baseline: 'middle' });
  });
}

// ------------------------------ 黑市 · 灰帽商人 ---------------------------------
export function drawBlackMarket(app, modal) {
  const s = app.state;
  const info = N.getBlackLoanInfo(s);
  const offers = N.blackMarketOffers(s);
  const goods = BLACK_MARKET.goods;
  const loanH = info.active ? 122 : 34 + BLACK_MARKET.loans.length * 96 + 8;
  const contentH = 8 + 52 + 12 + loanH + 12 + 30 + offers.length * 78 + 12 + 30 + goods.length * 88 + 12 + 30 + GUN_ORDER.length * 96 + 76 + 12 + 184 + 36;
  app.sheet(modal, {
    title: '黑市',
    sub: '灰帽商人 · 村外野集 · 借钱收货，只认金币',
    scroll: { id: 'bmScroll', contentH },
  }, (bodyY) => {
    let y = bodyY + 8;
    // 顶部
    app.panel(14, y, 452, 46, { fill: '#e9e2ee', border: '#9a8aa8', radius: 12, line: 2.5, lift: 3, shadow: 'rgba(58,42,30,0.16)' });
    drawSprite(app.ctx, 'coin', 36, y + 23, { scale: 1.9 });
    app.pixel(`${s.coins}`, 54, y + 24, { size: 21, color: '#7a4a1a', baseline: 'middle' });
    app.text('“有钱捧个钱场，没钱……我借你。”', 160, y + 23, { size: 13, weight: 600, color: '#4a3a56', baseline: 'middle' });
    y += 62;

    // 借贷区
    if (info.active) {
      const overdue = info.overdue;
      app.panel(14, y, 452, 112, { fill: overdue ? '#f8ddd5' : '#fff1d4', border: overdue ? '#d3978a' : C.borderSoft, radius: 12, line: 2.5, lift: 3, shadow: 'rgba(58,42,30,0.16)' });
      app.pixel(`黑市借款 · 应还 ${info.due} 金币`, 30, y + 24, { size: 18, color: overdue ? '#9c3a28' : C.ink, baseline: 'middle' });
      app.text(`本金 ${info.principal} · 借于第 ${info.borrowedDay} 天 · 第 ${info.dueDay} 天到期`, 30, y + 48, { size: 12, weight: 600, color: C.inkSoft, baseline: 'middle' });
      const line2 = overdue
        ? `已逾期 ${info.overdueDays} 天！今晚讨债人还会来：抢 15% 金币、村誉 -2、可能踩田`
        : `还有 ${info.daysLeft} 天到期；逾期后讨债人每晚都会上门闹事`;
      app.text(line2, 30, y + 68, { size: 11.5, weight: 600, color: overdue ? '#9c3a28' : '#8a5a1c', baseline: 'middle' });
      const payAll = s.coins >= info.due;
      const bw = 212;
      app.button({
        x: 26, y: y + 80, w: bw, h: 28, label: payAll ? `还清 ${info.due}` : `金币不够（还差 ${info.due - s.coins}）`, style: payAll ? 'primary' : 'secondary', size: 13,
        disabled: !payAll, id: 'bm:repay:all',
        onClick: () => {
          const res = N.blackRepay(s, info.due);
          if (!app.handleResult(res)) return;
          app.sfx.play('bank');
          app.toastMsg(res.cleared ? '还清了黑市借款，讨债人骂骂咧咧地走了' : `还了 ${res.paid}，还差 ${res.remaining}`, res.cleared ? 'success' : 'info');
        },
      });
      app.button({
        x: 244, y: y + 80, w: 212, h: 28, label: s.coins > 0 && !payAll ? `先还 ${s.coins}` : '先还一部分', style: 'secondary', size: 13,
        disabled: s.coins <= 0 || payAll, id: 'bm:repay:part',
        onClick: () => {
          const res = N.blackRepay(s, s.coins);
          if (!app.handleResult(res)) return;
          app.sfx.play('coin');
          app.toastMsg(res.cleared ? '还清了黑市借款！' : `先还了 ${res.paid}，还差 ${res.remaining}`, 'info');
        },
      });
      y += 122;
    } else {
      app.pixel('黑市借贷', 22, y + 10, { size: 19, color: C.ink, baseline: 'middle' });
      app.text('不上征信，但逾期讨债人真的会上门', 116, y + 11, { size: 12, weight: 500, color: '#8a4a6a', baseline: 'middle' });
      y += 30;
      BLACK_MARKET.loans.forEach((l) => {
        const due = Math.round(l.amount * (1 + l.feeRate));
        app.panel(14, y, 452, 88, { fill: C.paper, border: '#b9a7c8', radius: 12, line: 2.5, lift: 3, shadow: 'rgba(58,42,30,0.16)' });
        app.pixel(l.name, 30, y + 25, { size: 18, color: C.ink, baseline: 'middle' });
        app.pill(30 + app.measurePixel(l.name, 18) + 8, y + 15, 92, 21, { fill: '#efe2f5', text: `借 ${l.amount} 金`, color: '#5a3a6a', size: 11 });
        app.text(`第 ${s.day + l.days} 天到期应还 ${due} 金 · ${l.desc}`, 30, y + 48, { size: 11.5, weight: 600, color: '#8a5a1c', baseline: 'middle' });
        app.text('逾期：每晚 +10% 逾期费、抢 15% 金币、村誉 -2、35% 踩田', 30, y + 68, { size: 10, weight: 500, color: C.muted, baseline: 'middle' });
        app.button({
          x: 356, y: y + 22, w: 98, h: 44, label: `借 ${l.amount}`, style: 'accent', size: 15, id: `bm:borrow:${l.id}`,
          onClick: () => {
            const res = N.blackBorrow(s, l.id);
            if (!app.handleResult(res)) return;
            app.sfx.play('coin');
            app.toastMsg(`借到 ${l.amount} 金币！第 ${res.info.dueDay} 天前要还 ${res.info.due}`, 'gold');
          },
        });
        y += 96;
      });
      y += 8;
    }
    y += 12;

    // 黑市收购
    app.pixel('今日黑市收购', 22, y + 10, { size: 18, color: C.ink, baseline: 'middle' });
    app.text('比市价高 30% · 每种每天最多收 5 份', 170, y + 11, { size: 11.5, weight: 500, color: C.muted, baseline: 'middle' });
    y += 28;
    offers.forEach((o) => {
      const have = s.barn[o.id] || 0;
      const canSell = have > 0 && o.remaining > 0;
      app.panel(14, y, 452, 70, { fill: C.paper, border: C.borderSoft, radius: 11, line: 2.2, lift: 2, shadow: 'rgba(58,42,30,0.12)' });
      app.fillRoundRect(24, y + 11, 48, 48, 10, '#eef3df');
      app.drawItemIcon(o.id, 48, y + 35, 1.8);
      app.pixel(o.name, 82, y + 23, { size: 17, color: C.ink, baseline: 'middle' });
      app.text(`${o.price} 金/份（市价 ${o.base}）· 今日还剩 ${o.remaining}/${o.cap}`, 82, y + 42, { size: 11, weight: 600, color: '#8a5a1c', baseline: 'middle' });
      app.text(`仓库 ${have} 份`, 82, y + 59, { size: 11, weight: 600, color: have > 0 ? C.inkSoft : C.muted, baseline: 'middle' });
      app.button({
        x: 318, y: y + 14, w: 62, h: 42, label: '卖 1', style: canSell ? 'primary' : 'secondary', size: 14, disabled: !canSell, id: `bm:sell:${o.id}:1`,
        onClick: () => {
          const res = N.blackSellItem(s, o.id, 1);
          if (!app.handleResult(res)) return;
          app.sfx.play('coin');
          app.toastMsg(`卖出 1 份${o.name}，+${res.coins} 金币`, 'success');
        },
      });
      app.button({
        x: 386, y: y + 14, w: 68, h: 42, label: '全卖', style: canSell ? 'accent' : 'secondary', size: 14, disabled: !canSell, id: `bm:sell:${o.id}:all`,
        onClick: () => {
          const qty = Math.min(have, o.remaining);
          const res = N.blackSellItem(s, o.id, qty);
          if (!app.handleResult(res)) return;
          app.sfx.play('coin');
          app.toastMsg(`卖出 ${res.qty} 份${o.name}，+${res.coins} 金币`, 'success');
        },
      });
      y += 78;
    });
    y += 12;

    // 黑市尖货
    app.pixel('黑市尖货', 22, y + 10, { size: 18, color: C.ink, baseline: 'middle' });
    app.text('来路不明，但好用', 118, y + 11, { size: 11.5, weight: 500, color: C.muted, baseline: 'middle' });
    y += 28;
    goods.forEach((g) => {
      const can = s.coins >= g.price;
      app.panel(14, y, 452, 80, { fill: '#f3edf7', border: '#b9a7c8', radius: 11, line: 2.2, lift: 2, shadow: 'rgba(58,42,30,0.12)' });
      app.fillRoundRect(24, y + 12, 56, 56, 11, 'rgba(255,255,255,0.6)');
      if (g.icon === 'fish_koi') drawFish(app.ctx, 'koi', 52, y + 41, { scale: 2.0 });
      else drawSprite(app.ctx, g.icon || 'seed', 52, y + 40, { scale: 2.0 });
      app.pixel(g.name, 92, y + 24, { size: 17, color: C.ink, baseline: 'middle' });
      app.paragraph(g.desc, 92, y + 35, 250, { size: 11, weight: 500, color: C.inkSoft, lineHeight: 15.5, maxLines: 2 });
      app.button({
        x: 356, y: y + 20, w: 98, h: 42, label: `${g.price} 金`, style: can ? 'primary' : 'secondary', size: 14, disabled: !can, id: `bm:goods:${g.id}`,
        onClick: () => {
          const res = N.blackBuyGoods(s, g.id);
          if (!app.handleResult(res)) return;
          app.sfx.play('order');
          app.toastMsg(res.text || `买到 ${g.name}`, 'success');
        },
      });
      y += 88;
    });
    y += 12;

    // 军火（v2.3）：买枪 + 买子弹，用来和讨债人硬刚
    const ammo = s.guns?.ammo || 0;
    app.pixel('军火', 22, y + 10, { size: 18, color: C.ink, baseline: 'middle' });
    app.text(`子弹 ${ammo} 发 · 讨债人上门时能拔枪硬刚（赢：欠款减半 + 宽限 2 天）`, 86, y + 11, { size: 11, weight: 500, color: '#8a4a6a', baseline: 'middle' });
    y += 28;
    GUN_ORDER.forEach((gid) => {
      const g = GUNS[gid];
      const owned = (s.guns?.owned || []).includes(gid);
      const active = s.guns?.active === gid;
      const canBuy = !owned && s.coins >= g.price;
      app.panel(14, y, 452, 88, { fill: owned ? '#eef3e4' : C.paper, border: owned ? '#a9c29a' : '#b9a7c8', radius: 12, line: 2.5, lift: 3, shadow: 'rgba(58,42,30,0.16)' });
      app.fillRoundRect(24, y + 14, 64, 60, 11, owned ? '#dcebcf' : '#ece4f2');
      drawGunIcon(app, 56, y + 44, gid);
      app.pixel(g.name, 100, y + 24, { size: 18, color: C.ink, baseline: 'middle' });
      if (active) app.pill(100 + app.measurePixel(g.name, 18) + 8, y + 14, 50, 21, { fill: '#7fae6a', text: '使用中', color: '#1c3818', size: 11 });
      else if (owned) app.pill(100 + app.measurePixel(g.name, 18) + 8, y + 14, 44, 21, { fill: '#e6dcc4', text: '已拥有', color: '#6b5746', size: 11 });
      app.text(`伤害 ${g.dmg} · 射速 ${g.fireCd}s/发 · 弹匣 ${g.mag} 发 · 换弹 ${g.reload}s`, 100, y + 48, { size: 11.5, weight: 700, color: '#8a5a1c', baseline: 'middle' });
      app.paragraph(g.desc, 100, y + 58, 250, { size: 10.8, weight: 500, color: C.inkSoft, lineHeight: 15, maxLines: 2 });
      let label = `买 ${g.price}`;
      let style = 'primary';
      if (active) { label = '使用中'; style = 'secondary'; }
      else if (owned) { label = '装备'; style = 'accent'; }
      else if (!canBuy) { label = '金币不足'; style = 'secondary'; }
      app.button({
        x: 356, y: y + 24, w: 98, h: 42, label, style, size: 14, disabled: !(canBuy || (owned && !active)), id: `bm:gun:${gid}`,
        onClick: () => {
          const res = owned ? N.selectGun(s, gid) : N.buyGun(s, gid);
          if (!app.handleResult(res)) return;
          app.sfx.play('order');
          app.toastMsg(owned ? `换上了${g.name}` : `买到${g.name}！记得再买点子弹`, 'success');
        },
      });
      y += 96;
    });
    // 子弹
    app.panel(14, y, 452, 64, { fill: '#f3edf7', border: '#b9a7c8', radius: 11, line: 2.2, lift: 2, shadow: 'rgba(58,42,30,0.12)' });
    app.fillRoundRect(24, y + 10, 56, 44, 10, 'rgba(255,255,255,0.6)');
    drawAmmoIcon(app, 52, y + 32);
    app.pixel(`子弹 ×${GUNFIGHT.ammoPack}`, 92, y + 22, { size: 17, color: C.ink, baseline: 'middle' });
    app.text(`${GUNFIGHT.ammoPrice} 金 / 包 · 现有 ${ammo} 发 · 打赢讨债人要省着打`, 92, y + 44, { size: 11, weight: 600, color: C.inkSoft, baseline: 'middle' });
    app.button({
      x: 356, y: y + 11, w: 98, h: 42, label: `买 1 包`, style: s.coins >= GUNFIGHT.ammoPrice ? 'primary' : 'secondary', size: 14, disabled: s.coins < GUNFIGHT.ammoPrice, id: 'bm:ammo',
      onClick: () => {
        const res = N.buyAmmo(s, 1);
        if (!app.handleResult(res)) return;
        app.sfx.play('coin');
        app.toastMsg(`买了 ${res.add} 发子弹（现有 ${res.ammo} 发）`, 'success');
      },
    });
    y += 76;

    // 违禁渔具（v2.6）：电鱼机 + 电瓶；河边渔具面板使用，有落水风险
    const el = NetCore.electroInfo(s);
    app.pixel('违禁渔具', 22, y + 10, { size: 18, color: '#8f3129', baseline: 'middle' });
    app.text('电鱼机 · 黑市不保修 · 下河有风险', 112, y + 11, { size: 11.5, weight: 500, color: '#8a4a3a', baseline: 'middle' });
    y += 28;
    app.panel(14, y, 452, 92, { fill: '#fbe9e3', border: '#d3978a', radius: 12, line: 2.2, lift: 2, shadow: 'rgba(58,42,30,0.12)' });
    app.fillRoundRect(24, y + 14, 64, 62, 11, 'rgba(255,255,255,0.55)');
    drawElectroIcon(app, 56, y + 45);
    if (!el.owned) {
      app.pixel('电鱼机', 100, y + 24, { size: 18, color: C.ink, baseline: 'middle' });
      app.text(`${ELECTRO.machinePrice} 金 · 附送 0 电瓶（另买 ${ELECTRO.batteryPrice} 金/节）`, 100, y + 46, { size: 11.2, weight: 600, color: '#8a5a1c', baseline: 'middle' });
      app.paragraph('下河亲手操作（走位/按住通电）；负荷拉满或急流没躲过会被冲走，损失 30% 金币 + 村誉 -3 + 剩余电瓶。', 100, y + 55, 248, { size: 10.2, weight: 500, color: C.inkSoft, lineHeight: 14, maxLines: 2 });
      app.button({
        x: 356, y: y + 24, w: 98, h: 44, label: s.coins >= ELECTRO.machinePrice ? `买 ${ELECTRO.machinePrice}` : '金币不足',
        style: s.coins >= ELECTRO.machinePrice ? 'danger' : 'secondary', size: 14,
        disabled: s.coins < ELECTRO.machinePrice, id: 'bm:electro:machine',
        onClick: () => {
          const res = NetCore.buyElectroMachine(s);
          if (!app.handleResult(res)) return;
          app.sfx.play('order');
          app.toastMsg('买到电鱼机！再去河边渔网点（地笼面板）下河电鱼；记得配几节电瓶', 'success');
        },
      });
    } else {
      app.pixel('电鱼机（已拥有）', 100, y + 22, { size: 16, color: C.ink, baseline: 'middle' });
      app.pill(100 + app.measurePixel('电鱼机（已拥有）', 16) + 6, y + 11, 64, 21, { fill: '#e6dcc4', text: `电瓶×${el.batteries}`, color: '#5a3a2a', size: 10.5 });
      app.text(`电瓶 ${el.batteries}/${el.maxBatteries} · ${ELECTRO.batteryPrice} 金/节（河边渔具面板使用）`, 100, y + 44, { size: 11.2, weight: 600, color: '#7a3a2e', baseline: 'middle' });
      app.text('负荷满/急流没躲过 → 被河水冲走：', 100, y + 62, { size: 10.0, weight: 600, color: '#9c3a28', baseline: 'middle' });
      app.text(`损失 ${Math.round(ELECTRO.coinLossRate * 100)}% 金币 + 村誉 -${ELECTRO.repLoss} + 剩余电瓶`, 100, y + 76, { size: 10.0, weight: 600, color: '#9c3a28', baseline: 'middle' });
      const canBat = el.batteries < el.maxBatteries && s.coins >= ELECTRO.batteryPrice;
      app.button({
        x: 356, y: y + 24, w: 98, h: 44, label: el.batteries >= el.maxBatteries ? '带满了' : `电瓶 ${ELECTRO.batteryPrice}`,
        style: canBat ? 'primary' : 'secondary', size: 13.5, disabled: !canBat, id: 'bm:electro:battery',
        onClick: () => {
          const res = NetCore.buyElectroBattery(s, 1);
          if (!app.handleResult(res)) return;
          app.sfx.play('coin');
          app.toastMsg(`买了 1 节电瓶（现有 ${res.batteries} 节）`, 'success');
        },
      });
    }
    y += 104;
    app.paragraph('电鱼机买好后，到河边任意「河边地笼」点位打开河边渔具面板即可使用。电鱼是黑市违禁渔具，翻车了灰帽哥可不负责。', 22, y, 436, { size: 10.5, weight: 500, color: C.muted, lineHeight: 15, maxLines: 2, align: 'center' });
    y += 40;
    app.text('灰帽哥常驻村外野集（过木桥往南），下雨也摆摊。', W / 2, y + 8, { size: 11.5, weight: 500, color: C.muted, align: 'center', baseline: 'middle' });
  });
}

// ------------------------------ 电鱼机小图标（v2.6） --------------------------
function drawElectroIcon(app, cx, cy) {
  const ctx = app.ctx;
  // 电瓶箱
  app.fillRoundRect(cx - 22, cy - 6, 28, 24, 5, '#3a3a44');
  app.fillRoundRect(cx - 19, cy - 3, 22, 18, 4, '#52546a');
  ctx.fillStyle = '#c9473a';
  ctx.fillRect(cx - 15, cy - 12, 5, 7);
  ctx.fillStyle = '#c9473a';
  ctx.beginPath(); ctx.arc(cx + 3, cy - 9, 3.5, 0, Math.PI * 2); ctx.fill();
  // 电线与电极杆
  ctx.strokeStyle = '#e8b84a';
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(cx + 6, cy + 4); ctx.quadraticCurveTo(cx + 22, cy + 10, cx + 28, cy - 12); ctx.stroke();
  ctx.strokeStyle = '#8a8a9a';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(cx + 28, cy - 12); ctx.lineTo(cx + 28, cy - 24); ctx.stroke();
  // 电火花
  ctx.strokeStyle = '#ffe36b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx + 22, cy - 28); ctx.lineTo(cx + 28, cy - 22); ctx.lineTo(cx + 23, cy - 20); ctx.lineTo(cx + 32, cy - 14);
  ctx.stroke();
}

// ------------------------------ 军火小图标 -----------------------------------
function drawGunIcon(app, cx, cy, gid) {
  const ctx = app.ctx;
  if (gid === 'shotgun') {
    app.fillRoundRect(cx - 26, cy - 6, 44, 8, 3, '#5c3d2b');
    app.fillRoundRect(cx + 12, cy - 9, 18, 6, 3, '#3a302a');
    app.fillRoundRect(cx - 22, cy + 2, 18, 8, 3, '#8a5a3c');
    app.fillRoundRect(cx - 10, cy + 1, 8, 10, 3, '#4a3626');
  } else if (gid === 'revolver') {
    app.fillRoundRect(cx - 18, cy - 12, 34, 10, 4, '#4a6a8a');
    app.fillRoundRect(cx - 10, cy - 10, 14, 12, 5, '#2f4a63');
    app.fillRoundRect(cx - 12, cy - 2, 10, 16, 4, '#5c3d2b');
    ctx.fillStyle = '#2b2320'; ctx.beginPath(); ctx.arc(cx - 7, cy + 3, 3, 0, Math.PI * 2); ctx.fill();
  } else {
    app.fillRoundRect(cx - 28, cy - 8, 50, 8, 3, '#3a5a3a');
    app.fillRoundRect(cx + 20, cy - 6, 12, 5, 2, '#2b2320');
    app.fillRoundRect(cx - 12, cy, 12, 14, 3, '#4a3626');
    app.fillRoundRect(cx - 20, cy - 12, 14, 6, 3, '#2f4a2f');
    app.fillRoundRect(cx + 2, cy - 13, 16, 6, 3, '#2f4a2f');
  }
}

function drawAmmoIcon(app, cx, cy) {
  const ctx = app.ctx;
  for (let i = 0; i < 3; i++) {
    const x = cx - 14 + i * 11;
    app.fillRoundRect(x, cy - 12, 8, 22, 3, '#c9a06a');
    app.fillRoundRect(x, cy - 14, 8, 8, 4, '#d9b25a');
    app.ctx.fillStyle = '#e8675a';
    app.ctx.fillRect(x + 2, cy - 20, 4, 8);
  }
}

// ------------------------------ 讨债人 ---------------------------------------
export function drawCollector(app, modal) {
  const s = app.state;
  const info = N.getBlackLoanInfo(s);
  if (!info.active) {
    app.dialog(modal, { w: 380, h: 190, title: '讨债人', closeable: true }, (x, y, w, h) => {
      app.paragraph('人已经走了——账清了。', x + 26, y + 72, w - 52, { size: 15, color: C.inkSoft });
      app.button({ x: x + 90, y: y + h - 64, w: w - 180, h: 44, label: '好的', style: 'primary', size: 16, onClick: () => app.closeModal() });
    });
    return;
  }
  const overdue = info.overdue;
  const payAll = s.coins >= info.due;
  const gunChk = Gcore.canStartGunfight(s);
  app.dialog(modal, {
    w: 412, h: 412, y: 190, title: '讨债人上门',
    sub: overdue ? `已逾期 ${info.overdueDays} 天 · 灰帽哥的人` : '今天是还款日 · 灰帽哥的人',
    closeable: true,
  }, (x, y, w, h) => {
    app.fillRoundRect(x + 22, y + 88, w - 44, 108, 14, overdue ? '#fbe3dc' : '#fff1d4');
    const line = overdue
      ? '“欠灰帽哥的钱拖了这么久，利息又涨了。今天还清，还是一会儿让兄弟们再去田里转转？”'
      : '“今天到期了，连本带利，一分不能少。识相的赶紧拿出来。”';
    app.paragraph(line, x + 36, y + 98, w - 72, { size: 13, weight: 600, color: overdue ? '#9c3a28' : C.inkSoft, lineHeight: 19, maxLines: 2 });
    app.text(`应还 ${info.due} 金币 · 你带 ${s.coins} 金币`, x + 36, y + 174, { size: 12.5, weight: 800, color: payAll ? '#2f5b3a' : '#9c3a28', baseline: 'middle' });
    app.text(overdue ? '今晚不还：抢走约 15% 金币 + 村誉 -2 + 可能踩田' : '今晚不还：从明天起每晚都会上门闹事', x + 26, y + 212, { size: 11.5, weight: 600, color: overdue ? '#9c3a28' : '#8a5a1c', baseline: 'middle' });
    app.button({
      x: x + 24, y: y + 228, w: w - 48, h: 46, label: payAll ? `还清 ${info.due} 金币` : `金币不够（还差 ${info.due - s.coins}）`, style: payAll ? 'primary' : 'secondary', size: 16,
      disabled: !payAll, id: 'collector:payAll',
      onClick: () => {
        const res = N.blackRepay(s, info.due);
        if (!app.handleResult(res)) return;
        app.sfx.play('bank');
        app.closeModal();
        app.toastMsg(res.cleared ? '还清了黑市借款，讨债人骂骂咧咧地走了' : `还了 ${res.paid}，还差 ${res.remaining}`, res.cleared ? 'success' : 'info');
      },
    });
    const canPart = s.coins > 0 && !payAll;
    const bw = (w - 60) / 2;
    app.button({
      x: x + 24, y: y + 284, w: bw, h: 42, label: canPart ? `先还 ${s.coins}` : '先还一部分', style: 'accent', size: 14, disabled: !canPart, id: 'collector:payPart',
      onClick: () => {
        const res = N.blackRepay(s, s.coins);
        if (!app.handleResult(res)) return;
        app.sfx.play('coin');
        app.closeModal();
        app.toastMsg(res.cleared ? '还清了黑市借款！' : `先还了 ${res.paid}，还差 ${res.remaining}，今晚他们还会来`, res.cleared ? 'success' : 'info');
      },
    });
    app.button({
      x: x + 36 + bw, y: y + 284, w: bw, h: 42, label: '今天先不还', style: 'secondary', size: 14, id: 'collector:later',
      onClick: () => app.closeModal(),
    });
    if (gunChk.ok) {
      app.fillRoundRect(x + 22, y + 332, w - 44, 72, 14, '#fbe9e3');
      app.text(`有枪有子弹（${s.guns.ammo} 发 · ${gunChk.gun.name}）：拔枪硬刚！`, x + 36, y + 346, { size: 11.5, weight: 700, color: '#9c3a28', baseline: 'middle' });
      app.text('赢：欠款减半 + 宽限 2 天（减到 0 一笔勾销）；输：被抢走 10% 金币', x + 36, y + 361, { size: 10.5, weight: 600, color: '#8a4a3a', baseline: 'middle' });
      app.button({
        x: x + 24, y: y + 371, w: w - 48, h: 28, label: '拔枪硬刚（进入枪战）', style: 'danger', size: 13.5, id: 'collector:gunfight',
        onClick: () => app.replaceModal({ type: 'gunfight' }),
      });
    } else {
      app.text(`想硬刚？${gunChk.reason}（黑市过桥往南）`, x + 26, y + 350, { size: 11.5, weight: 600, color: C.muted, baseline: 'middle' });
    }
  });
}

// ------------------------------ 动画驱动 -------------------------------------
export function updateNpcPanels(app, modal, dt) {
  updateParts(modal, dt);
  const anim = modal.anim;
  if (!anim) return;
  anim.t += dt;
  if (anim.type === 'wheel') {
    const prev = anim.t - dt;
    if (anim.t < anim.dur - 0.25) {
      const i0 = Math.floor(prev / 0.11);
      const i1 = Math.floor(anim.t / 0.11);
      if (i1 !== i0) app.sfx.play('tick');
    }
    if (anim.t > anim.dur * 0.72 && !anim.slowSfx) {
      anim.slowSfx = true;
      app.sfx.play('diceSettle');
    }
    if (anim.t >= anim.dur) {
      modal.anim = null;
      modal.wheelBase = anim.to;
      const r = anim.res;
      if (r) {
        if (r.payout > r.stake * 2) app.sfx.play('bigwin');
        else if (r.payout > 0) app.sfx.play('win');
        else app.sfx.play('lose');
        if (r.payout > 0) {
          spawnParts(modal, W / 2, 356, ['#F2B441', '#FFF4DC', '#8cc084', '#74bcc7'], r.mult >= 2 ? 42 : 22, { shape: 'diamond' });
        }
        for (const a of r.achievements || []) app.toastMsg(`成就解锁：${a}`, 'gold');
      }
    }
  }
}
