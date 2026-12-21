// ---------------------------------------------------------------------------
// v2 玩法面板：后山远征 / 棋牌室（21点、五骰扑克）/ 钓鱼（抛候起收）
// 内部体验版：押注只用游戏内金币，不涉及真实货币。
// ---------------------------------------------------------------------------
import { C, W, H, FONT_PIXEL, FONT_BODY } from './framework.js';
import { drawSprite, drawFish, fishOverride } from './sprites.js';
import * as A from '../core/actions.js';
import {
  GAME, CROPS, FISH, ITEMS, ENEMIES, REGIONS, COMPANIONS,
  WHEEL_SEGMENTS, WHEEL_META, RACE_FISH, BET_AMOUNTS, WEATHERS,
  BLACKJACK, SICBO_BETS, BACCARAT_BETS, BACCARAT, BAITS, FISH_DIFFICULTY,
  FISHING_DEPTHS, FISH_PATTERN_LABEL, VILLAGE_REP,
} from '../core/data.js';
import { getActiveCompanion, getNextUnpaidInstallment, pondSlots, getLevelInfo } from '../core/state.js';
import { track } from '../core/telemetry.js';

const TAU = Math.PI * 2;

function fmt(n) {
  return String(n);
}

function achievementName(id) {
  return {
    first_bet: '初入棋牌室', bj_win: '二十一点赢家', bj_blackjack: '黑杰克', sicbo_win: '骰宝赢家',
    sicbo_triple: '围骰通吃', bac_win: '庄闲赢家', bac_tie: '一和九倍',
    wheel_king: '转出鱼王', longshot: '锦鲤奇迹', big_win: '单局大奖',
  }[id] || id;
}

// ------------------------------ 后山远征 ------------------------------------
export function drawExpedition(app, modal) {
  const s = app.state;
  const region = REGIONS.backhill;
  const comp = getActiveCompanion(s);
  const bento = !!modal.bento;
  const stats = A.playerBattleStats(s, bento);
  const left = s.daily.expeditionsLeft || 0;
  const cropCount = A.countCropUnitsPublic(s);
  const canBento = cropCount >= 2;

  // ---------- 第一步：选择玩法（亲自上山 · 实操 / 快速远征 · 自动） ----------
  if (!modal.stage) {
    app.sheet(modal, { title: '后山 · 林间小路', sub: '今天怎么上山？' }, (bodyY) => {
      let y = bodyY + 8;
      // 队伍卡
      app.panel(14, y, 452, 118, { fill: '#eaf3e2', border: '#a9c29a', radius: 16, line: 2, lift: 3, shadow: 'rgba(43,35,32,0.10)' });
      app.fillRoundRect(28, y + 16, 84, 84, 18, '#fff7e8');
      if (comp) drawSprite(app.ctx, comp.sprite || 'pet_radish', 70, y + 58, { scale: 3.6 });
      app.text(`${comp?.name || '独自出发'}${bento ? '（吃饱了）' : ''}`, 124, y + 28, { size: 16.5, weight: 800, color: C.ink, baseline: 'middle' });
      app.text(comp ? comp.desc : '没有伙伴，只能自己上了。', 124, y + 50, { size: 11, weight: 500, color: C.inkSoft, baseline: 'middle' });
      const pills = [['生命', `${stats.hpMax}`], ['攻击', `${stats.atk}`], ['防御', `${stats.def}`]];
      pills.forEach(([k, v], i) => {
        const bx = 124 + i * 106;
        app.fillRoundRect(bx, y + 68, 98, 30, 10, 'rgba(255,247,232,0.85)');
        app.text(k, bx + 12, y + 84, { size: 11, weight: 600, color: C.inkSoft, baseline: 'middle' });
        app.text(v, bx + 86, y + 84, { size: 14, weight: 800, color: '#2f5b43', align: 'right', baseline: 'middle' });
      });
      y += 128;

      // 实操模式
      app.panel(14, y, 452, 150, { fill: '#eaf3e2', border: '#8fb07e', radius: 16, line: 2.5, lift: 3, shadow: 'rgba(43,35,32,0.10)' });
      app.fillRoundRect(26, y + 18, 72, 72, 16, '#fff7e8');
      drawSprite(app.ctx, 'enemy_boar', 62, y + 54, { scale: 2.0 });
      app.pixel('亲自上山 · 实操', 112, y + 28, { size: 21, color: C.ink, baseline: 'middle' });
      app.paragraph('自己走位、挥锄、闪避，连打 3 只；通关金币与经验 +10%，输了战利品也不丢。', 112, y + 42, 336, { size: 12, weight: 500, color: C.inkSoft, lineHeight: 17.5, maxLines: 2 });
      app.text('摇杆/键盘走位 · 挥锄 · 闪避 · 3 关', 112, y + 94, { size: 11.5, weight: 700, color: '#3f6b4f', baseline: 'middle' });
      app.button({
        x: 306, y: y + 102, w: 146, h: 40, label: left > 0 ? '上山实操' : '今天打完了', style: 'primary', size: 17,
        disabled: left <= 0, id: 'exp:manual',
        onClick: () => {
          if (bento && !canBento) { app.toastMsg('作物不够做便当，先取消便当吧', 'error'); return; }
          app.sfx.play('jump');
          app.replaceModal({ type: 'hill', bento });
        },
      });
      y += 162;

      // 快速模式
      app.panel(14, y, 452, 126, { fill: '#fff1d8', border: '#d3ad7d', radius: 16, line: 2.5, lift: 3, shadow: 'rgba(43,35,32,0.10)' });
      app.fillRoundRect(26, y + 16, 72, 72, 16, '#fff7e8');
      drawSprite(app.ctx, 'enemy_slime', 62, y + 51, { scale: 2.2 });
      app.pixel('快速远征 · 自动', 112, y + 28, { size: 21, color: C.ink, baseline: 'middle' });
      app.paragraph('自动回合战斗，几秒看完结果；适合每天顺手刷两次。', 112, y + 42, 336, { size: 12, weight: 500, color: C.inkSoft, lineHeight: 17.5, maxLines: 2 });
      app.button({
        x: 306, y: y + 76, w: 146, h: 40, label: '快速出发', style: 'accent', size: 17,
        disabled: left <= 0, id: 'exp:quick',
        onClick: () => { modal.stage = 'auto'; app.sfx.play('click'); },
      });
      y += 138;

      // 便当（两种模式通用）
      app.panel(14, y, 452, 74, { fill: '#fff1d8', border: '#d3ad7d', radius: 14, line: 2, lift: 2, shadow: 'rgba(43,35,32,0.08)' });
      app.text('带便当', 30, y + 24, { size: 14.5, weight: 800, color: C.ink, baseline: 'middle' });
      app.text(`消耗 2 份作物（现有 ${cropCount} 份）→ 全队攻击、生命 +20%`, 30, y + 48, { size: 11, weight: 500, color: C.inkSoft, baseline: 'middle' });
      app.button({
        x: 356, y: y + 18, w: 96, h: 38, label: bento ? '带便当 ✓' : '不带', style: bento ? 'green' : 'secondary', size: 13,
        disabled: !bento && !canBento,
        onClick: () => { modal.bento = !modal.bento; app.sfx.play('click'); },
      });
      y += 86;
      app.text(`今日剩余远征 ${left} 次 · 最多 3 场遭遇 · 输了不扣金币不扣装备`, W / 2, y + 6, { size: 11.5, weight: 600, color: C.muted, align: 'center', baseline: 'middle' });
    });
    return;
  }

  // ---------- 第二步（快速模式）：原自动远征详情 ----------
  app.sheet(modal, { title: '后山远征', sub: '自动回合战斗 · 输了也能安全回家' }, (bodyY, bodyH) => {
    let y = bodyY + 8;
    // 队伍卡
    app.panel(14, y, 452, 118, { fill: '#eaf3e2', border: '#a9c29a', radius: 16, line: 2, lift: 3, shadow: 'rgba(43,35,32,0.10)' });
    app.fillRoundRect(28, y + 16, 84, 84, 18, '#fff7e8');
    if (comp) drawSprite(app.ctx, comp.sprite || 'pet_radish', 70, y + 58, { scale: 3.6 });
    app.text(`${comp?.name || '独自出发'}${bento ? '（吃饱了）' : ''}`, 124, y + 28, { size: 16.5, weight: 800, color: C.ink, baseline: 'middle' });
    app.text(comp ? comp.desc : '没有伙伴，只能自己上了。', 124, y + 50, { size: 11, weight: 500, color: C.inkSoft, baseline: 'middle' });
    // 属性药丸
    const pills = [
      ['生命', `${stats.hpMax}`],
      ['攻击', `${stats.atk}`],
      ['防御', `${stats.def}`],
    ];
    pills.forEach(([k, v], i) => {
      const bx = 124 + i * 106;
      app.fillRoundRect(bx, y + 68, 98, 30, 10, 'rgba(255,247,232,0.85)');
      app.text(k, bx + 12, y + 84, { size: 11, weight: 600, color: C.inkSoft, baseline: 'middle' });
      app.text(v, bx + 86, y + 84, { size: 14, weight: 800, color: '#2f5b43', align: 'right', baseline: 'middle' });
    });
    y += 128;

    // 区域卡
    app.panel(14, y, 452, 148, { fill: C.cream, border: C.borderSoft, radius: 16, line: 2, lift: 2, shadow: 'rgba(43,35,32,0.08)' });
    app.text(`${region.name} · ${region.subtitle}`, 30, y + 24, { size: 15.5, weight: 800, color: C.ink, baseline: 'middle' });
    app.text('三个小遭遇，最多 8 回合一场；输了提前回家，已拿到的战利品不丢。', 30, y + 44, { size: 11, weight: 500, color: C.inkSoft, baseline: 'middle' });
    const previews = ['slime', 'mouse', 'boar', 'sprite'];
    previews.forEach((id, i) => {
      const bx = 30 + i * 104;
      app.fillRoundRect(bx, y + 54, 94, 64, 12, '#f4ecd8');
      drawSprite(app.ctx, `enemy_${id}`, bx + 47, y + 78, { scale: 1.75 });
      app.text(ENEMIES[id].name, bx + 47, y + 108, { size: 10.5, weight: 700, color: C.inkSoft, align: 'center', baseline: 'middle' });
    });
    app.text(`可掉落稀有种子 / 稀有鱼苗 / 材料 · ${Math.round(region.eliteChance * 100)}% 概率遇到野猪王`, 30, y + 134, { size: 9.5, weight: 500, color: C.muted, baseline: 'middle' });
    y += 158;

    // 便当卡
    app.panel(14, y, 452, 74, { fill: '#fff1d8', border: '#d3ad7d', radius: 14, line: 2, lift: 2, shadow: 'rgba(43,35,32,0.08)' });
    app.text('带便当', 30, y + 24, { size: 14.5, weight: 800, color: C.ink, baseline: 'middle' });
    app.text(`消耗 2 份作物（现有 ${cropCount} 份）→ 全队攻击、生命 +20%`, 30, y + 48, { size: 11, weight: 500, color: C.inkSoft, baseline: 'middle' });
    app.button({
      x: 356, y: y + 18, w: 96, h: 38, label: bento ? '带便当 ✓' : '不带', style: bento ? 'green' : 'secondary', size: 13,
      disabled: !bento && !canBento,
      onClick: () => { modal.bento = !modal.bento; app.sfx.play('click'); },
    });
    y += 88;

    // 出发
    app.button({
      x: 70, y: y, w: 340, h: 54, label: left > 0 ? `出发！（今日还剩 ${left} 次）` : '今天远征完了，明天再来', style: 'primary', size: 18,
      disabled: left <= 0,
      onClick: () => {
        const res = A.runExpedition(s, { withBento: bento });
        if (!app.handleResult(res)) return;
        if (res.result.xpInfo?.leveledUp) app.onLevelUp(res.result.xpInfo);
        app.sfx.play('jump');
        if (res.result.companionUnlocked) {
          app.sfx.play('bigwin');
          app.confetti(W / 2, 260, 40);
        }
        app.replaceModal({ type: 'expResult', result: res.result });
      },
      id: 'exp:start',
    });
    app.text('输了不扣金币、不扣装备、不影响农场。放心去。', W / 2, y + 76, { size: 11.5, weight: 600, color: C.muted, align: 'center', baseline: 'middle' });
  });
}

export function drawExpResult(app, modal) {
  const r = modal.result;
  if (!r) { app.closeModal(); return; }
  const s = app.state;
  // 计算内容高度
  let contentH = 12;
  const cards = r.encounters.map((enc) => {
    const logLines = enc.log.length;
    const height = 54 + logLines * 18 + 40;
    return { enc, height };
  });
  for (const c of cards) contentH += c.height + 10;
  contentH += 148; // 汇总卡
  contentH += 70; // 按钮
  contentH += 20;

  app.sheet(modal, {
    title: r.manual ? '后山 · 亲自上山归来' : '后山远征 · 归来',
    sub: r.manual ? `生命 ${r.hpLeft}/${r.hpMax}` : `${r.regionName} · ${r.withBento ? '带了便当' : '空手出发'} · 剩余生命 ${r.hpLeft}/${r.hpMax}`,
    scroll: { id: 'expScroll', contentH },
  }, (bodyY) => {
    let y = bodyY + 8;
    for (const { enc, height } of cards) {
      app.panel(14, y, 452, height, {
        fill: enc.won ? C.cream : '#f6ebdf', border: enc.won ? C.borderSoft : '#d3b9a5', radius: 14, line: 2, lift: 2, shadow: 'rgba(43,35,32,0.08)',
      });
      drawSprite(app.ctx, `enemy_${enc.enemyId}`, 48, y + 32, { scale: 2.1, alpha: enc.won ? 1 : 0.35 });
      app.text(enc.enemyName + (enc.elite ? ' · 精英' : ''), 82, y + 22, { size: 14.5, weight: 800, color: C.ink, baseline: 'middle' });
      app.pill(82 + app.measure(enc.enemyName, 14.5, 800) + (enc.elite ? 46 : 0) + 8, y + 11, enc.won ? 56 : 64, 22, {
        fill: enc.won ? 'rgba(63,107,79,0.16)' : 'rgba(232,103,90,0.14)',
        text: enc.won ? (r.manual ? '胜利' : `胜利 · ${enc.rounds}回合`) : '撤退',
        color: enc.won ? '#3f7a53' : '#a8473d', size: 9.5,
      });
      if (enc.firstSeen) app.text('图鉴 +1', 440, y + 22, { size: 10, weight: 700, color: '#8a5a1c', align: 'right', baseline: 'middle' });
      // 战斗日志
      let ly = y + 48;
      for (const line of enc.log) {
        app.text(line.text, 30, ly, {
          size: 10.5, weight: 500, color: line.crit ? '#a85a1c' : line.hit ? '#a8473d' : C.inkSoft, baseline: 'middle',
        });
        ly += 18;
      }
      // 掉落行
      const dropY = y + height - 16;
      if (enc.won) {
        const txt = enc.loot.length ? enc.loot.map((l) => `${l.name}×${l.qty}`).join('  ') : '这次什么也没掉';
        app.text(`掉落：${txt}`, 30, dropY, { size: 11.5, weight: 700, color: enc.loot.length ? '#7a4a1a' : C.muted, baseline: 'middle' });
      } else {
        app.text('没打赢，空手而回——没有损失，下次再来。', 30, dropY, { size: 11, weight: 600, color: C.muted, baseline: 'middle' });
      }
      y += height + 10;
    }

    // 汇总
    app.panel(14, y, 452, 138, { fill: '#eaf3e2', border: '#a9c29a', radius: 16, line: 2, lift: 3, shadow: 'rgba(43,35,32,0.10)' });
    app.text(r.retreated ? '提前回家，也有收获' : '满载而归！', 30, y + 26, { size: 16, weight: 800, color: '#2f5b43', baseline: 'middle' });
    let sy = y + 48;
    if (r.totalLoot.length) {
      for (const l of r.totalLoot) {
        app.text(`· ${l.name} ×${l.qty}${l.kind === 'companion' ? '（新伙伴！）' : ''}`, 32, sy, { size: 12, weight: 600, color: C.inkSoft, baseline: 'middle' });
        sy += 19;
      }
    } else {
      app.text('· 这次没带回东西', 32, sy, { size: 12, weight: 600, color: C.muted, baseline: 'middle' });
      sy += 19;
    }
    app.text(`金币 +${r.coins}${r.manualBonus ? '（含实操 +10%）' : (s.weather === 'windy' ? '（微风加成）' : '')}  ·  经验 +${r.xp}${r.manualBonus ? '（+10%）' : ''}`, 32, Math.min(sy + 4, y + 118), {
      size: 13, weight: 800, color: '#7a4a1a', baseline: 'middle',
    });
    if (r.companionUnlocked) {
      const c = COMPANIONS[r.companionUnlocked];
      app.fillRoundRect(300, y + 14, 150, 108, 12, 'rgba(255,247,232,0.85)');
      drawSprite(app.ctx, c.sprite || 'pet_dog', 375, y + 48, { scale: 2.8 });
      app.text(`新伙伴：${c.name}`, 375, y + 84, { size: 11.5, weight: 800, color: '#3f6b4f', align: 'center', baseline: 'middle' });
      app.text('（已加入队伍）', 375, y + 102, { size: 9.5, weight: 600, color: C.muted, align: 'center', baseline: 'middle' });
    }
    y += 148;

    // 按钮
    const left = s.daily.expeditionsLeft || 0;
    const bw = (W - 60) / 2;
    app.button({ x: 24, y, w: bw, h: 46, label: '回到农场', style: 'secondary', size: 15, onClick: () => app.closeModal() });
    app.button({
      x: 36 + bw, y, w: bw, h: 46, label: left > 0 ? `再去一次（剩 ${left}）` : '今天远征完了', style: 'primary', size: 15, disabled: left <= 0,
      onClick: () => app.replaceModal({ type: 'expedition', bento: false }),
    });
  });
}

// ------------------------------ 棋牌室公共绘制 / 特效 -------------------------
const clamp01 = (v) => Math.max(0, Math.min(1, v));

function ensureFx(modal) {
  if (!modal.fx) modal.fx = {};
  const fx = modal.fx;
  if (!fx.parts) fx.parts = [];
  return fx;
}

function spawnModalParticles(modal, x, y, colors, count = 24, opts = {}) {
  const fx = ensureFx(modal);
  const speed = opts.speed || 190;
  const up = opts.up || 120;
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = speed * (0.35 + Math.random() * 0.85);
    fx.parts.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - up,
      g: opts.gravity ?? 420, t: 0, life: 0.55 + Math.random() * 0.5,
      size: (opts.size || 4) + Math.random() * 3.5,
      color: colors[i % colors.length], shape: opts.shape || 'square',
      rot: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 10,
    });
  }
}

function updateModalParticles(modal, dt) {
  const fx = modal.fx;
  if (!fx || !fx.parts || !fx.parts.length) return;
  for (const p of fx.parts) {
    p.t += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += p.g * dt;
    p.rot += p.vr * dt;
  }
  fx.parts = fx.parts.filter((p) => p.t < p.life);
}

/** 在弹窗内部坐标系绘制粒子（弹窗内容层，不会被遮挡） */
function drawModalParticles(app, modal, ox = 0, oy = 0) {
  const fx = modal.fx;
  if (!fx || !fx.parts || !fx.parts.length) return;
  const ctx = app.ctx;
  for (const p of fx.parts) {
    const a = clamp01(1 - p.t / p.life);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(p.x - ox, p.y - oy);
    ctx.rotate(p.rot);
    ctx.fillStyle = p.color;
    if (p.shape === 'circle') {
      ctx.beginPath();
      ctx.arc(0, 0, p.size * 0.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.shape === 'diamond') {
      ctx.beginPath();
      ctx.moveTo(0, -p.size * 0.7);
      ctx.lineTo(p.size * 0.6, 0);
      ctx.lineTo(0, p.size * 0.7);
      ctx.lineTo(-p.size * 0.6, 0);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.75);
    }
    ctx.restore();
  }
}

function drawMiniCardBack(app, cx, cy, w = 34, h = 46) {
  app.fillRoundRect(cx - w / 2, cy - h / 2 + 2, w, h, 6, 'rgba(0,0,0,0.25)');
  app.fillRoundRect(cx - w / 2, cy - h / 2, w, h, 6, '#2f4f63');
  app.fillRoundRect(cx - w / 2 + 3, cy - h / 2 + 3, w - 6, h - 6, 4, '#4f7f9a');
  app.text('?', cx, cy + 1, { size: Math.round(h * 0.42), weight: 800, color: '#cfe3ea', align: 'center', baseline: 'middle', font: FONT_PIXEL });
}

/** 画花色符号（用 Canvas 路径，避免字体缺字） */
function drawSuit(ctx, si, cx, cy, size, color) {
  const s = size;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = color;
  ctx.beginPath();
  if (si === 0) {
    // ♠ 黑桃：倒心 + 柄
    ctx.moveTo(0, -s * 0.52);
    ctx.bezierCurveTo(s * 0.2, -s * 0.28, s * 0.58, -s * 0.02, s * 0.46, s * 0.24);
    ctx.bezierCurveTo(s * 0.36, s * 0.42, s * 0.1, s * 0.38, s * 0.05, s * 0.2);
    ctx.lineTo(s * 0.14, s * 0.5);
    ctx.lineTo(-s * 0.14, s * 0.5);
    ctx.lineTo(-s * 0.05, s * 0.2);
    ctx.bezierCurveTo(-s * 0.1, s * 0.38, -s * 0.36, s * 0.42, -s * 0.46, s * 0.24);
    ctx.bezierCurveTo(-s * 0.58, -s * 0.02, -s * 0.2, -s * 0.28, 0, -s * 0.52);
  } else if (si === 1) {
    // ♥ 红心
    ctx.moveTo(0, s * 0.48);
    ctx.bezierCurveTo(-s * 0.62, s * 0.06, -s * 0.5, -s * 0.44, -s * 0.2, -s * 0.36);
    ctx.bezierCurveTo(-s * 0.06, -s * 0.32, 0, -s * 0.18, 0, -s * 0.08);
    ctx.bezierCurveTo(0, -s * 0.18, s * 0.06, -s * 0.32, s * 0.2, -s * 0.36);
    ctx.bezierCurveTo(s * 0.5, -s * 0.44, s * 0.62, s * 0.06, 0, s * 0.48);
  } else if (si === 2) {
    // ♣ 梅花：三圆 + 柄
    const r = s * 0.24;
    ctx.arc(0, -s * 0.22, r, 0, Math.PI * 2);
    ctx.arc(-s * 0.28, s * 0.1, r, 0, Math.PI * 2);
    ctx.arc(s * 0.28, s * 0.1, r, 0, Math.PI * 2);
    ctx.rect(-s * 0.06, s * 0.1, s * 0.12, s * 0.36);
    ctx.rect(-s * 0.16, s * 0.38, s * 0.32, s * 0.1);
  } else {
    // ♦ 方块
    ctx.moveTo(0, -s * 0.52);
    ctx.quadraticCurveTo(s * 0.12, -s * 0.16, s * 0.42, 0);
    ctx.quadraticCurveTo(s * 0.12, s * 0.16, 0, s * 0.52);
    ctx.quadraticCurveTo(-s * 0.12, s * 0.16, -s * 0.42, 0);
    ctx.quadraticCurveTo(-s * 0.12, -s * 0.16, 0, -s * 0.52);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** 扑克牌：card = { rank, si, red }；支持翻牌 scaleX 与高亮 */
function drawPokerCard(app, cx, cy, card, opts = {}) {
  const { faceDown = false, w = 54, h = 76, scaleX = 1, lift = 0, glow = null, dim = false } = opts;
  const ctx = app.ctx;
  const sx = Math.max(0.04, Math.abs(scaleX));
  ctx.save();
  ctx.translate(cx, cy - lift);
  ctx.scale(scaleX < 0 ? -sx : sx, 1);
  if (glow) {
    app.fillRoundRect(-w / 2 - 5, -h / 2 - 5, w + 10, h + 10, 12, glow);
  }
  // 阴影
  app.fillRoundRect(-w / 2, -h / 2 + 3, w, h, 7, 'rgba(0,0,0,0.28)');
  if (faceDown || sx < 0.2) {
    drawMiniCardBack(app, 0, 0, w, h);
    if (dim) { ctx.fillStyle = 'rgba(20,20,20,0.25)'; app.roundRectPath(-w / 2, -h / 2, w, h, 7); ctx.fill(); }
    ctx.restore();
    return;
  }
  app.fillRoundRect(-w / 2, -h / 2, w, h, 7, C.border);
  app.fillRoundRect(-w / 2 + 2.5, -h / 2 + 2.5, w - 5, h - 5, 5, '#FFFDF5');
  const ink = card.red ? '#c9473a' : '#2f2a26';
  const rs = Math.max(11, Math.round(h * 0.25));
  app.pixel(card.rank, -w / 2 + 10, -h / 2 + 14, { size: card.rank.length > 1 ? rs - 4 : rs, color: ink, baseline: 'middle' });
  drawSuit(ctx, card.si, -w / 2 + 10, -h / 2 + 14 + rs * 0.72, rs * 0.62, ink);
  if (w >= 44) {
    drawSuit(ctx, card.si, 0, 2, h * 0.42, ink);
    app.pixel(card.rank, w / 2 - 10, h / 2 - 14, { size: card.rank.length > 1 ? rs - 5 : rs - 1, color: ink, align: 'center', baseline: 'middle', alpha: 0.85 });
  }
  if (dim) { ctx.fillStyle = 'rgba(240,230,215,0.45)'; app.roundRectPath(-w / 2, -h / 2, w, h, 7); ctx.fill(); }
  ctx.restore();
}

/** 兼容小卡片（Hub 图标用） */
function drawMiniCard(app, cx, cy, card, faceDown) {
  drawPokerCard(app, cx, cy, card, { faceDown, w: 30, h: 42 });
}

/** 扑克牌横排：返回每张的屏幕中心 x；自动缩窄避免超出 440 宽 */
function drawCardFan(app, cards, cy, opts = {}) {
  const { gap = 8, maxW = 64, h = 78, hiddenIndex = -1, hiddenFace = false, draws = null, glowIndex = -1, glowColor = '#F2B441' } = opts;
  const n = cards.length;
  if (!n) return [];
  let w = maxW;
  const avail = 430;
  if (n * w + (n - 1) * gap > avail) {
    w = Math.max(34, Math.floor((avail - (n - 1) * Math.max(4, gap * 0.6)) / n));
  }
  const g = w < maxW ? Math.max(4, Math.round(gap * 0.65)) : gap;
  const totalW = n * w + (n - 1) * g;
  const start = W / 2 - totalW / 2 + w / 2;
  const centers = [];
  ctxRotTilt(app, cards, cy, start, w, g, h, hiddenIndex, hiddenFace, draws, glowIndex, glowColor, centers);
  return centers;
}

function ctxRotTilt(app, cards, cy, start, w, g, h, hiddenIndex, hiddenFace, draws, glowIndex, glowColor, centers) {
  const ctx = app.ctx;
  cards.forEach((card, i) => {
    const cx = start + i * (w + g);
    centers.push(cx);
    const d = draws ? draws[i] : null; // { p: 0..1, fromX }
    let scaleX = 1;
    let offsetX = 0;
    let offsetY = 0;
    let faceDown = hiddenFace && i === hiddenIndex;
    let skip = false;
    if (d) {
      if (d.p <= 0) skip = true;
      else if (d.p < 1) {
        const p = clamp01(d.p);
        offsetX = (1 - p) * (d.fromX ?? 150);
        offsetY = -(1 - p) * 26;
        scaleX = Math.cos(Math.PI * (1 - p));
        faceDown = p < 0.5 ? true : false;
      }
    }
    if (skip) return;
    ctx.save();
    const rot = (i - (cards.length - 1) / 2) * 0.025;
    ctx.translate(cx + offsetX, cy + offsetY);
    ctx.rotate(rot);
    drawPokerCard(app, 0, 0, card, {
      faceDown, w, h, scaleX,
      glow: i === glowIndex ? glowColor : null,
    });
    ctx.restore();
  });
}

function drawDie(app, cx, cy, size, value, opts = {}) {
  const { rotate = 0, dim = false, glow = null } = opts;
  const ctx = app.ctx;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rotate);
  const s = size;
  if (glow) app.fillRoundRect(-s / 2 - 4, -s / 2 - 4, s + 8, s + 8, 14, glow);
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  app.roundRectPath(-s / 2, -s / 2 + 3, s, s, 11);
  ctx.fill();
  app.fillRoundRect(-s / 2, -s / 2, s, s, 11, '#5A3A22');
  app.fillRoundRect(-s / 2 + 2.5, -s / 2 + 2.5, s - 5, s - 5, 9, '#FFFDF5');
  app.fillRoundRect(-s / 2 + 5, -s / 2 + 5, s - 10, s * 0.16, 6, 'rgba(255,255,255,0.6)');
  const r = s * 0.082;
  const pts = {
    1: [[0, 0]],
    2: [[-1, -1], [1, 1]],
    3: [[-1, -1], [0, 0], [1, 1]],
    4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
    5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
    6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
  }[value] || [];
  ctx.fillStyle = value === 1 ? '#c9473a' : '#2f2a26';
  for (const [px0, py0] of pts) {
    ctx.beginPath();
    ctx.arc(px0 * s * 0.24, py0 * s * 0.24, r, 0, Math.PI * 2);
    ctx.fill();
  }
  if (dim) {
    ctx.fillStyle = 'rgba(30,30,30,0.3)';
    app.roundRectPath(-s / 2, -s / 2, s, s, 11);
    ctx.fill();
  }
  ctx.restore();
}

function drawCoinPill(app, x, y, w, h, text, opts = {}) {
  const { bg = '#4a3626', color = '#F2B441', size = 20, align = 'left' } = opts;
  app.fillRoundRect(x, y, w, h, 11, bg);
  app.fillRoundRect(x + 3, y + 3, w - 6, h * 0.36, 8, 'rgba(255,255,255,0.08)');
  drawSprite(app.ctx, 'coin', x + 18, y + h / 2, { scale: (size / 20) * 1.9 });
  app.pixel(text, x + 34, y + h / 2 + 1, { size, color, baseline: 'middle', align });
}

function drawTodayLine(app, y) {
  const s = app.state;
  const today = s.casino.todayDay === s.day ? s.casino.todayNet || 0 : 0;
  app.text(`今日 ${today === 0 ? '持平' : today > 0 ? `+${today}` : `${today}`}`, 118, y, {
    size: 13.5, weight: 600, color: today > 0 ? '#3f7a53' : today < 0 ? C.red : C.muted, baseline: 'middle',
  });
  app.text(s.settings.safeMode !== false ? '押注保护：开' : '押注保护：关', W - 22, y, { size: 12.5, weight: 500, color: C.muted, align: 'right', baseline: 'middle' });
}

function drawCasinoTopBar(app, bodyY) {
  const s = app.state;
  drawSprite(app.ctx, 'coin', 30, bodyY + 12, { scale: 1.9 });
  app.pixel(`${s.coins}`, 46, bodyY + 13, { size: 19, color: '#7a4a1a', baseline: 'middle' });
  drawTodayLine(app, bodyY + 13);
}

// ------------------------------ 棋牌室 Hub（v2.1） -----------------------------
export function drawCasino(app, modal) {
  const s = app.state;
  const c = s.casino;
  const today = c.todayDay === s.day ? c.todayNet || 0 : 0;
  const safeOn = s.settings.safeMode !== false;
  const contentH = 8 + 96 + 3 * 152 + 16 + 230 + 24;
  app.sheet(modal, { title: '村口棋牌室', sub: '老周：小赌怡情，概率都写在桌上', scroll: { id: 'casinoScroll', contentH } }, (bodyY) => {
    let y = bodyY + 8;
    // 状态条
    app.panel(14, y, 452, 86, { fill: '#fff1d4', border: C.borderSoft, radius: 12, line: 2.5, lift: 3, shadow: 'rgba(58,42,30,0.18)' });
    drawSprite(app.ctx, 'coin', 38, y + 28, { scale: 2.2 });
    app.pixel(`${s.coins}`, 56, y + 29, { size: 24, color: '#7a4a1a', baseline: 'middle' });
    app.text(`今日${today === 0 ? '持平' : today > 0 ? `净赢 +${today}` : `净输 ${today}`}`, 38, y + 60, {
      size: 13.5, weight: 600, color: today > 0 ? '#3f7a53' : today < 0 ? C.red : C.muted, baseline: 'middle',
    });
    app.button({
      x: 262, y: y + 24, w: 190, h: 38, label: safeOn ? '押注保护：开（≤50%）' : '押注保护：关（可押大）',
      style: safeOn ? 'primary' : 'secondary', size: 13.5,
      onClick: () => {
        s.settings.safeMode = !safeOn;
        app.save();
        app.sfx.play('click');
        app.toastMsg(s.settings.safeMode ? '押注保护已开启（单注≤余额50%）' : '押注保护已关闭，请理性游戏', 'info');
      },
    });
    y += 98;

    // 21 点卡片
    app.panel(14, y, 452, 142, { fill: C.paper, border: C.border, radius: 14, line: 3, lift: 4 });
    app.fillRoundRect(28, y + 22, 104, 98, 12, '#2f5a3a');
    app.strokeRoundRect(28, y + 22, 104, 98, 12, 'rgba(255,244,220,0.22)', 2);
    drawPokerCard(app, 64, y + 82, { rank: 'A', si: 0, red: false }, { w: 36, h: 50 });
    drawPokerCard(app, 96, y + 68, { rank: 'K', si: 1, red: true }, { w: 36, h: 50 });
    app.pixel('溪桥 21 点', 146, y + 32, { size: 22, color: C.ink, baseline: 'middle' });
    app.text('标准 21 点 · 黑杰克 3:2 · 要牌/停牌/双倍', 146, y + 58, { size: 13.5, weight: 500, color: C.inkSoft, baseline: 'middle' });
    app.text('庄家 17 点必停，基本策略回报约 99%', 146, y + 79, { size: 12.5, weight: 500, color: C.muted, baseline: 'middle' });
    app.button({
      x: 322, y: y + 92, w: 128, h: 40, label: '坐下玩', style: 'accent', size: 18,
      id: 'casino:open:bj',
      onClick: () => app.openModal({ type: 'bj' }),
    });
    y += 152;

    // 骰宝卡片
    app.panel(14, y, 452, 142, { fill: C.paper, border: C.border, radius: 14, line: 3, lift: 4 });
    app.fillRoundRect(28, y + 22, 104, 98, 12, '#5a3a22');
    drawDie(app, 54, y + 62, 34, 5);
    drawDie(app, 86, y + 52, 34, 3);
    drawDie(app, 104, y + 88, 34, 6);
    app.pixel('骰宝', 146, y + 32, { size: 22, color: C.ink, baseline: 'middle' });
    app.text('摇 3 颗骰子 · 押大/小/单/双/围骰', 146, y + 58, { size: 13.5, weight: 500, color: C.inkSoft, baseline: 'middle' });
    app.text('大/小 命中 48.6% 赔 1:1 · 回报率约 97%', 146, y + 79, { size: 12.5, weight: 500, color: C.muted, baseline: 'middle' });
    app.button({
      x: 322, y: y + 92, w: 128, h: 40, label: '摇一把', style: 'primary', size: 18,
      id: 'casino:open:sicbo',
      onClick: () => app.openModal({ type: 'sicbo' }),
    });
    y += 152;

    // 押庄闲卡片
    app.panel(14, y, 452, 142, { fill: C.paper, border: C.border, radius: 14, line: 3, lift: 4 });
    app.fillRoundRect(28, y + 22, 104, 98, 12, '#2f5a3a');
    drawPokerCard(app, 62, y + 84, { rank: '9', si: 3, red: true }, { w: 36, h: 50 });
    drawPokerCard(app, 98, y + 68, { rank: '8', si: 2, red: false }, { w: 36, h: 50 });
    app.pill(44, y + 28, 30, 20, { fill: '#f2b441', text: '庄', color: '#3A2A10', size: 12 });
    app.pill(88, y + 28, 30, 20, { fill: '#FFF4DC', text: '闲', color: '#5a3a12', size: 12 });
    app.pixel('押庄闲', 146, y + 32, { size: 22, color: C.ink, baseline: 'middle' });
    app.text('百家乐规则 · 押庄 / 押闲 / 押和', 146, y + 58, { size: 13.5, weight: 500, color: C.inkSoft, baseline: 'middle' });
    app.text('庄 45.9%（抽水5%）· 闲 44.6% · 和 9.5%', 146, y + 79, { size: 12.5, weight: 500, color: C.muted, baseline: 'middle' });
    app.button({
      x: 322, y: y + 92, w: 128, h: 40, label: '去押注', style: 'accent', size: 18,
      id: 'casino:open:baccarat',
      onClick: () => app.openModal({ type: 'baccarat' }),
    });
    y += 152;

    // 规矩与战绩
    app.panel(14, y, 452, 214, { fill: '#eef3e4', border: '#a9c29a', radius: 12, line: 2.5, lift: 3, shadow: 'rgba(58,42,30,0.16)' });
    app.pixel('老周的规矩', 30, y + 24, { size: 18, color: '#2f5b3f', baseline: 'middle' });
    const rules = [
      '· 小赌怡情：只用游戏内金币，图个乐子，别上头。',
      '· 21 点：A=1或11，庄家 17+ 停牌，黑杰克 3:2，平局退注。',
      '· 骰宝：大/小/单/双 遇围骰通吃，命中率 48.6%，赔 1:1。',
      '· 押庄闲：庄赢抽水 5%，和局退注，押和 1 赔 8。',
      '· 概率公开、长期小亏，图个乐子，别把买种子的钱押进去。',
    ];
    rules.forEach((t, i) => app.text(t, 30, y + 50 + i * 21, { size: 12.5, weight: 500, color: C.inkSoft, baseline: 'middle' }));
    const unlocked = c.achievements || [];
    app.paragraph(`成就：${unlocked.length ? unlocked.map(achievementName).join(' · ') : '还没有解锁'}`, 30, y + 160, 416, {
      size: 12, weight: 600, color: '#8a5a1c', lineHeight: 18, maxLines: 2,
    });
  });
}

// ------------------------------ 溪桥 21 点（标准规则 + 发牌动画） --------------
function ensureBJ(app, modal) {
  const s = app.state;
  if (modal.stake === undefined) {
    const opts = A.getBetOptions(s);
    modal.stake = opts.length ? opts[0] : 0;
  }
  const opts = A.getBetOptions(s);
  if (!opts.includes(modal.stake)) modal.stake = opts.length ? opts[0] : 0;
}

function finishBJ(app, modal, res) {
  if (!res?.ok) return;
  const h = res.bj;
  const fx = ensureFx(modal);
  const cx = W / 2;
  if (h.result === 'win' || h.result === 'blackjack') {
    app.sfx.play(h.result === 'blackjack' || h.payout >= 200 ? 'bigwin' : 'win');
    spawnModalParticles(modal, cx, 330, ['#F2B441', '#FFF4DC', '#8cc084', '#F4A259'], h.result === 'blackjack' ? 44 : 28, { shape: 'diamond' });
    fx.resultT = 0.4;
  } else if (h.result === 'push') {
    app.sfx.play('coin');
  } else {
    app.sfx.play('lose');
    fx.shake = 0.22;
  }
  for (const a of res.achievements || []) app.toastMsg(`成就解锁：${a}`, 'gold');
}

/** 21 点发牌/翻牌的可见性：返回每张牌绘制参数 { p, fromX } 或 null（跳过） */
function bjDrawsFor(cards, anim, kind) {
  // kind: 'player' | 'dealer'
  if (!anim) return null;
  if (anim.type === 'deal') {
    // 发牌顺序：玩家0、庄家0、玩家1、庄家1
    const order = kind === 'player' ? [0, 2] : [1, 3];
    return cards.map((_, i) => {
      const k = order.indexOf(i);
      if (k < 0) return null;
      const t0 = k * 0.11;
      const p = clamp01((anim.t - t0) / 0.18);
      return p > 0 ? { p, fromX: kind === 'player' ? 60 : 120 } : { p: 0 };
    });
  }
  if (anim.type === 'deal1' && kind === 'player') {
    return cards.map((_, i) => {
      if (i < cards.length - 1) return null;
      const p = clamp01(anim.t / 0.24);
      return p > 0 ? { p, fromX: 120 } : { p: 0 };
    });
  }
  return null;
}

export function drawBJ(app, modal) {
  const s = app.state;
  ensureBJ(app, modal);
  const h = s.casino.bj || { active: false, phase: 'idle' };
  const anim = modal.anim || null;
  const busy = !!anim;
  const playing = h.active && h.phase === 'player';
  const done = h.phase === 'done';
  const showResult = done && !busy;
  app.sheet(modal, { title: '溪桥 21 点', sub: 'A=1/11 · 庄17停 · 黑杰克3:2' }, (bodyY) => {
    const ctx = app.ctx;
    const fx = ensureFx(modal);
    const shakeX = fx.shake > 0 ? Math.sin(fx.shake * 90) * 4 : 0;
    drawCasinoTopBar(app, bodyY);

    // 牌桌
    ctx.save();
    ctx.translate(shakeX, 0);
    app.fillRoundRect(20, bodyY + 30, W - 40, 294, 18, '#2f5a3a');
    app.fillRoundRect(24, bodyY + 34, W - 48, 286, 15, '#356544');
    app.strokeRoundRect(24, bodyY + 34, W - 48, 286, 15, 'rgba(255,244,220,0.18)', 2);
    // 桌面弧线装饰
    ctx.strokeStyle = 'rgba(255,244,220,0.08)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(W / 2, bodyY + 178, 140, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
    // 发牌动画时把牌面裁剪在牌桌内，避免飞到表单外
    ctx.beginPath();
    ctx.rect(22, bodyY + 32, W - 44, 290);
    ctx.clip();

    const dealerCards = h.dealer || [];
    const playerCards = h.player || [];
    // 发牌动画：在动画前中期不显示最终点数
    const dealerHidden = playing; // 玩家回合时庄家第二张暗牌
    let revealT = null;
    if (anim && (anim.type === 'reveal')) revealT = anim.t;
    const holeRevealed = revealT === null ? !dealerHidden : revealT > 0.28;
    const dealerDraws = bjDrawsFor(dealerCards, anim, 'dealer');
    const playerDraws = bjDrawsFor(playerCards, anim, 'player');

    // 庄家
    app.pixel('庄家', 34, bodyY + 52, { size: 19, color: '#FFF4DC', baseline: 'middle' });
    if (dealerCards.length) {
      let dTxt = '明牌 ?';
      if (playing) {
        dTxt = `明牌 ${A.bjTotal([dealerCards[0]])}`;
      } else if (showResult) {
        const dh = bjHandOf(dealerCards);
        dTxt = dh.bust ? `${dh.total} 点 · 爆牌` : `${dh.total} 点`;
      } else if (anim && anim.type === 'reveal' && !holeRevealed) {
        dTxt = '揭牌中…';
      } else if (anim) {
        dTxt = '发牌中…';
      } else {
        dTxt = '';
      }
      if (dTxt) {
        app.pill(86, bodyY + 41, 108, 24, {
          fill: (showResult && bjHandOf(dealerCards).bust) ? '#f3c9bf' : 'rgba(255,244,220,0.22)',
          text: dTxt, color: (showResult && bjHandOf(dealerCards).bust) ? C.red : '#FFF4DC', size: 13.5,
        });
      }
      // 翻牌阶段的可见牌数
      const visDealer = dealerCards.length;
      // 庄家暗牌：结果未揭晓前都扣着（发牌/玩家回合/揭牌前半段）
      let hiddenIdx = -1;
      if (!showResult) {
        if (anim && anim.type === 'reveal') hiddenIdx = holeRevealed ? -1 : 1;
        else hiddenIdx = 1;
      }
      const drawArr = [];
      const drawInfo = [];
      for (let i = 0; i < visDealer; i++) {
        drawArr.push(dealerCards[i]);
        if (anim && anim.type === 'reveal' && i === 1) {
          const p = clamp01((anim.t - 0.05) / 0.23);
          drawInfo.push({ p: 1, hiddenFace: !holeRevealed, flip: p });
        } else if (anim && anim.type === 'reveal' && i >= 2) {
          const t0 = 0.36 + (i - 2) * 0.13;
          const p = clamp01((anim.t - t0) / 0.16);
          drawInfo.push({ p, fromX: 160 });
        } else if (dealerDraws && dealerDraws[i]) {
          drawInfo.push(dealerDraws[i]);
        } else {
          drawInfo.push({ p: 1 });
        }
      }
      // 自定义绘制（支持翻牌）
      const n = drawArr.length;
      let cw = 56; const ch = 78; const gap = 8;
      if (n * cw + (n - 1) * gap > 410) cw = Math.max(36, Math.floor((410 - (n - 1) * 6) / n));
      const cg = cw < 56 ? 6 : gap;
      const totalW = n * cw + (n - 1) * cg;
      const startX = W / 2 - totalW / 2 + cw / 2;
      drawArr.forEach((card, i) => {
        const info = drawInfo[i] || { p: 1 };
        if (info.p <= 0) return;
        const cx = startX + i * (cw + cg);
        let faceDown = false;
        let scaleX = 1;
        let offX = 0;
        if (info.hiddenFace) { faceDown = true; if (info.flip !== undefined) scaleX = Math.cos(Math.PI * info.flip); }
        else if (info.flip !== undefined) { scaleX = -Math.cos(Math.PI * info.flip); }
        if (info.p !== undefined && info.p < 1 && info.fromX !== undefined) {
          offX = (1 - info.p) * info.fromX;
          scaleX = Math.cos(Math.PI * (1 - info.p));
          faceDown = info.p < 0.5;
        }
        if (i === hiddenIdx && info.flip === undefined) faceDown = true;
        ctx.save();
        ctx.translate(cx + offX, bodyY + 118 - (info.p !== undefined && info.p < 1 ? (1 - info.p) * 24 : 0));
        const rot = (i - (n - 1) / 2) * 0.025;
        ctx.rotate(rot);
        drawPokerCard(app, 0, 0, card, { faceDown, w: cw, h: ch, scaleX });
        ctx.restore();
      });
    } else {
      app.text('庄家还没发牌', W / 2, bodyY + 118, { size: 15, weight: 500, color: 'rgba(255,244,220,0.75)', align: 'center', baseline: 'middle' });
    }

    // 玩家
    app.pixel('你', 34, bodyY + 208, { size: 19, color: '#FFF4DC', baseline: 'middle' });
    if (playerCards.length) {
      const ph = bjHandOf(playerCards);
      const showPlayerPoints = !(anim && (anim.type === 'deal' || anim.type === 'deal1'));
      if (showPlayerPoints) {
        const label = ph.bust ? `${ph.total} 点 · 爆牌` : (ph.blackjack && !h.doubled ? `黑杰克！${ph.total} 点` : `${ph.total} 点${ph.soft ? ' · 软' : ''}`);
        app.pill(58, bodyY + 197, ph.blackjack && !h.doubled ? 132 : (ph.bust ? 112 : 96), 24, {
          fill: ph.bust ? '#f3c9bf' : (ph.blackjack && !h.doubled ? '#ffe9a8' : '#FFF4DC'),
          text: label, color: ph.bust ? C.red : '#7a4a1a', size: 13.5,
        });
      }
      const n = playerCards.length;
      let cw = 56; const ch = 78; const gap = 8;
      if (n * cw + (n - 1) * gap > 410) cw = Math.max(36, Math.floor((410 - (n - 1) * 6) / n));
      const cg = cw < 56 ? 6 : gap;
      const totalW = n * cw + (n - 1) * cg;
      const startX = W / 2 - totalW / 2 + cw / 2;
      playerCards.forEach((card, i) => {
        const info = playerDraws ? playerDraws[i] : { p: 1 };
        if (!info || info.p <= 0) return;
        const cx = startX + i * (cw + cg);
        let faceDown = false;
        let scaleX = 1;
        let offX = 0;
        let offY = 0;
        if (info.p < 1) {
          offX = (1 - info.p) * (info.fromX || 120);
          offY = -(1 - info.p) * 24;
          scaleX = Math.cos(Math.PI * (1 - info.p));
          faceDown = info.p < 0.5;
        }
        ctx.save();
        ctx.translate(cx + offX, bodyY + 264 + offY);
        const rot = (i - (n - 1) / 2) * 0.025;
        ctx.rotate(rot);
        drawPokerCard(app, 0, 0, card, { faceDown, w: cw, h: ch, scaleX });
        ctx.restore();
      });
    } else {
      app.text('选好押注，发两张牌开始', W / 2, bodyY + 268, { size: 15, weight: 500, color: 'rgba(255,244,220,0.75)', align: 'center', baseline: 'middle' });
    }
    ctx.restore();

    // 粒子（弹窗内容层坐标：bodyY 为基准，粒子用的屏幕坐标）
    drawModalParticles(app, modal);

    const infoY = bodyY + 336;
    if (playing && !busy) {
      app.button({
        x: 22, y: infoY, w: 140, h: 54, label: '要牌', style: 'primary', size: 22,
        id: 'bj:hit',
        onClick: () => {
          if (modal.anim) return;
          const res = A.bjHit(s);
          if (!app.handleResult(res)) return;
          app.sfx.play('card');
          const doneNow = res.bj.phase === 'done';
          modal.anim = {
            type: 'deal1', t: 0, dur: 0.26,
            onDone: () => {
              if (doneNow) {
                modal.anim = { type: 'reveal', t: 0, dur: 0.72, onDone: () => finishBJ(app, modal, res) };
              }
            },
          };
        },
      });
      app.button({
        x: 170, y: infoY, w: 140, h: 54, label: '停牌', style: 'secondary', size: 22,
        id: 'bj:stand',
        onClick: () => {
          if (modal.anim) return;
          const res = A.bjStand(s);
          if (!app.handleResult(res)) return;
          modal.anim = { type: 'reveal', t: 0, dur: 0.72, onDone: () => finishBJ(app, modal, res) };
        },
      });
      app.button({
        x: 318, y: infoY, w: 140, h: 54, label: '双倍', style: 'accent', size: 22,
        disabled: playerCards.length !== 2 || s.coins < h.stake,
        sub: '再押一份 · 只发一张',
        id: 'bj:double',
        onClick: () => {
          if (modal.anim) return;
          const res = A.bjDouble(s);
          if (!app.handleResult(res)) return;
          app.sfx.play('card');
          modal.anim = {
            type: 'deal1', t: 0, dur: 0.26,
            onDone: () => {
              modal.anim = { type: 'reveal', t: 0, dur: 0.72, onDone: () => finishBJ(app, modal, res) };
            },
          };
        },
      });
      app.text('看庄家明牌决定：要牌、停牌，还是双倍搏一张？', W / 2, infoY + 78, { size: 13.5, weight: 500, color: C.muted, align: 'center', baseline: 'middle' });
      return;
    }
    if (busy) {
      const txt = anim.type === 'reveal' ? '庄家揭牌中…' : (anim.type === 'deal' ? '正在发牌…' : '发牌中…');
      app.fillRoundRect(90, infoY + 8, 300, 46, 12, '#f3ead6');
      app.text(txt, W / 2, infoY + 31, { size: 15, weight: 700, color: C.inkSoft, align: 'center', baseline: 'middle' });
      return;
    }

    // 下注 / 结果
    let y = infoY;
    if (showResult) {
      const won = h.result === 'win' || h.result === 'blackjack';
      const push = h.result === 'push';
      const bg = won ? '#e3f1df' : push ? '#f3ead6' : '#f8ddd5';
      const fg = won ? '#2f5b3a' : push ? '#6b5746' : '#9c3a28';
      app.fillRoundRect(40, y, W - 80, 66, 14, bg);
      const title = h.result === 'blackjack' ? `黑杰克！+${h.payout} 金币` : won ? `你赢了！+${h.payout} 金币` : push ? '平局，退回本金' : (h.total > 21 ? '爆牌了……' : (h.dealerBJ ? '庄家黑杰克' : '庄家更大'));
      app.pixel(title, W / 2, y + 24, { size: 22, color: fg, align: 'center', baseline: 'middle' });
      app.text(`${won ? `押 ${h.stake} → 净赢 +${h.net}` : `押 ${h.stake}${h.doubled ? '（已双倍）' : ''}${push ? '' : ' → 净亏 ' + (-h.net)}`} · 你 ${h.total} 点 vs 庄家 ${h.dealerTotal} 点${h.reason ? ' · ' + h.reason : ''}`, W / 2, y + 49, { size: 12.5, weight: 600, color: fg, align: 'center', baseline: 'middle' });
      y += 76;
    } else if (!playing) {
      app.fillRoundRect(40, y, W - 80, 46, 12, '#f3ead6');
      app.text(h.doubled && h.phase === 'idle' ? '' : '选好押注，发牌后可以要牌、停牌或双倍。', W / 2, y + 24, { size: 14, weight: 500, color: C.muted, align: 'center', baseline: 'middle' });
      y += 56;
    }

    const opts = A.getBetOptions(s);
    if (opts.length) {
      const bw = 92;
      const gap = 8;
      const total = opts.length * bw + (opts.length - 1) * gap;
      const x0 = (W - total) / 2;
      opts.forEach((amt, i) => {
        app.button({
          x: x0 + i * (bw + gap), y, w: bw, h: 40, label: `押 ${amt}`,
          style: modal.stake === amt ? 'accent' : 'secondary', size: 17,
          onClick: () => { modal.stake = amt; app.sfx.play('click'); },
        });
      });
      y += 48;
    } else {
      app.text('金币不足 10，或超出押注保护上限。', W / 2, y + 20, { size: 14, weight: 600, color: C.red, align: 'center', baseline: 'middle' });
      y += 48;
    }
    app.button({
      x: 100, y, w: 280, h: 54, label: showResult ? `再来一局（押 ${modal.stake}）` : `开始发牌（押 ${modal.stake}）`, style: 'primary', size: 22,
      disabled: !opts.includes(modal.stake) || modal.stake <= 0,
      id: 'bj:deal',
      onClick: () => {
        if (modal.anim) return;
        const res = A.bjStart(s, modal.stake);
        if (!app.handleResult(res)) return;
        app.sfx.play('card');
        const settledNow = res.bj.phase === 'done';
        modal.anim = {
          type: 'deal', t: 0, dur: 0.62,
          onDone: () => {
            if (settledNow) {
              modal.anim = { type: 'reveal', t: 0, dur: 0.72, onDone: () => finishBJ(app, modal, res) };
            }
          },
        };
      },
    });
    app.text('规则：A=1或11，J/Q/K=10；庄家 17 点必停；黑杰克 3:2；可双倍不可分牌。', W / 2, y + 72, {
      size: 11.5, weight: 500, color: C.muted, align: 'center', baseline: 'middle',
    });
  });
}

/** 本地轻量点数（与 A.bjTotal 一致；用于 UI 显示） */
function bjHandOf(cards) {
  let total = 0;
  let aces = 0;
  for (const c of cards || []) {
    if (c.rank === 'A') { aces += 1; total += 1; }
    else if (c.rank === '10' || c.rank === 'J' || c.rank === 'Q' || c.rank === 'K') total += 10;
    else total += Number(c.rank) || 0;
  }
  const soft = aces > 0 && total + 10 <= 21;
  if (soft) total += 10;
  return { total, soft, bust: total > 21, blackjack: (cards || []).length === 2 && total === 21 };
}

// ------------------------------ 骰宝 -----------------------------------------
function finishSicBo(app, modal, res) {
  if (!res?.ok) return;
  const r = res.result;
  const fx = ensureFx(modal);
  app.sfx.play('diceSettle');
  if (r.payout > 0) {
    const big = r.payout >= r.stake * 3;
    app.sfx.play(big ? 'bigwin' : 'win');
    spawnModalParticles(modal, W / 2, 250, ['#F2B441', '#FFF4DC', '#8cc084'], big ? 46 : 26, { shape: 'diamond' });
    fx.resultT = 0.4;
  } else {
    app.sfx.play('lose');
    fx.shake = 0.2;
  }
  for (const a of res.achievements || []) app.toastMsg(`成就解锁：${a}`, 'gold');
}

export function drawSicBo(app, modal) {
  const s = app.state;
  const sb = s.casino.sicbo || { phase: 'idle', bets: {}, total: 0 };
  const bets = sb.bets || {};
  const anim = modal.anim || null;
  const busy = !!anim;
  const done = sb.phase === 'done' && !busy;
  const rolling = anim && anim.type === 'roll';
  if (modal.chip === undefined) modal.chip = BET_AMOUNTS.includes(50) ? 50 : BET_AMOUNTS[0];
  app.sheet(modal, { title: '骰宝', sub: '3 颗骰子 · 概率与赔率公开' }, (bodyY) => {
    const ctx = app.ctx;
    const fx = ensureFx(modal);
    drawCasinoTopBar(app, bodyY);
    const shakeX = fx.shake > 0 ? Math.sin(fx.shake * 90) * 4 : 0;
    ctx.save();
    ctx.translate(shakeX, 0);

    // 牌桌
    const tx = 20; const ty = bodyY + 30; const tw = W - 40; const th = 304;
    app.fillRoundRect(tx, ty, tw, th, 18, '#2f5a3a');
    app.fillRoundRect(tx + 4, ty + 4, tw - 8, th - 8, 15, '#356544');
    app.strokeRoundRect(tx + 4, ty + 4, tw - 8, th - 8, 15, 'rgba(255,244,220,0.18)', 2);

    // 骰子
    const finalDice = done && sb.dice ? sb.dice : null;
    const dieY = ty + 50;
    for (let i = 0; i < 3; i++) {
      const cx = W / 2 + (i - 1) * 72;
      if (rolling) {
        const t = anim.t;
        const face = 1 + Math.floor(Math.abs(Math.sin(t * 26 + i * 2.3)) * 5.99);
        const bounce = Math.sin(Math.min(1, t / anim.dur) * Math.PI) * 14;
        drawDie(app, cx, dieY - bounce, 56, face, { rotate: Math.sin(t * 22 + i) * 0.22 });
      } else if (finalDice) {
        const glowP = 0.55 + 0.45 * Math.sin(app.t * 6 + i);
        const glow = sb.result && sb.result.payout > 0 ? `rgba(242,180,65,${0.25 + 0.3 * glowP})` : null;
        drawDie(app, cx, dieY, 56, finalDice[i], { glow });
      } else {
        drawDie(app, cx, dieY, 56, [1, 1, 1][i], { dim: true });
      }
    }

    // 结果行
    let line1 = '选筹码，在下面区域押注';
    if (rolling) line1 = '骰子滚动中…';
    else if (done && sb.result) {
      const r = sb.result;
      const bigSmall = r.triple ? '围骰（大小单双通吃）' : (r.sum <= 10 ? '小' : '大');
      const oddEven = r.triple ? '' : (r.sum % 2 === 1 ? ' · 单' : ' · 双');
      line1 = `${r.sum} 点 · ${bigSmall}${oddEven}`;
    }
    app.pixel(line1, W / 2, ty + 93, { size: 18, color: done && sb.result?.payout > 0 ? '#FFE9A8' : '#FFF4DC', align: 'center', baseline: 'middle' });

    // 四个基本区
    const zones = SICBO_BETS.filter((b) => b.id !== 'triple');
    const zw = 98; const zh = 62; const zgap = 8;
    const zx0 = (W - (4 * zw + 3 * zgap)) / 2;
    zones.forEach((b, i) => {
      const x = zx0 + i * (zw + zgap);
      const y = ty + 118;
      const bet = bets[b.id] || 0;
      const hit = done && sb.result && sb.result.hits[b.id]?.win;
      const lostBet = done && !hit && bet > 0;
      const pulse = hit ? 0.5 + 0.5 * Math.sin(app.t * 7) : 0;
      app.fillRoundRect(x, y, zw, zh, 10, hit ? `rgba(242,180,65,${0.75 + 0.2 * pulse})` : (lostBet ? 'rgba(255,244,220,0.06)' : 'rgba(255,244,220,0.12)'));
      app.strokeRoundRect(x, y, zw, zh, 10, hit ? '#FFF4DC' : (lostBet ? 'rgba(255,244,220,0.2)' : 'rgba(255,244,220,0.35)'), hit ? 2.5 : 1.5);
      app.pixel(b.name, x + zw / 2, y + 17, { size: 21, color: hit ? '#3A2410' : '#FFF4DC', align: 'center', baseline: 'middle' });
      app.text(`${b.range} · ×${b.mult}`, x + zw / 2, y + 36, { size: 10.5, weight: 600, color: hit ? '#5a3a12' : 'rgba(255,244,220,0.75)', align: 'center', baseline: 'middle' });
      app.text(`${(b.wins / b.total * 100).toFixed(1)}%`, x + zw / 2, y + 50, { size: 10.5, weight: 600, color: hit ? '#5a3a12' : 'rgba(255,244,220,0.6)', align: 'center', baseline: 'middle' });
      if (bet > 0) {
        const chipTxt = `${bet}`;
        const cw = Math.max(38, app.measure(chipTxt, 12, 800, FONT_PIXEL) + 18);
        app.fillRoundRect(x + zw - cw - 4, y - 9, cw, 20, 9, '#f2b441');
        app.strokeRoundRect(x + zw - cw - 4, y - 9, cw, 20, 9, '#7a4a1a', 2);
        app.pixel(chipTxt, x + zw - cw / 2 - 4, y + 2, { size: 12.5, color: '#3A2410', align: 'center', baseline: 'middle' });
      }
      if (!busy && !done) {
        app.addHit(`sicbo:zone:${b.id}`, x, y, zw, zh, () => {
          if (modal.anim) return;
          const res = A.sicboPlaceBet(s, b.id, modal.chip);
          if (!app.handleResult(res)) return;
          app.sfx.play('chip');
          ensureFx(modal).chipPop = { zone: b.id, x: x + zw / 2, y: y + 8, amount: modal.chip, t: 0 };
        }, { sound: 'none' });
      }
    });

    // 围骰区
    const tb = SICBO_BETS.find((b) => b.id === 'triple');
    {
      const x = zx0; const y = ty + 190; const w = 4 * zw + 3 * zgap; const h = 60;
      const bet = bets.triple || 0;
      const hit = done && sb.result && sb.result.hits.triple?.win;
      const lostBet = done && !hit && bet > 0;
      const pulse = hit ? 0.5 + 0.5 * Math.sin(app.t * 7) : 0;
      app.fillRoundRect(x, y, w, h, 10, hit ? `rgba(242,180,65,${0.75 + 0.2 * pulse})` : (lostBet ? 'rgba(255,244,220,0.06)' : 'rgba(255,244,220,0.12)'));
      app.strokeRoundRect(x, y, w, h, 10, hit ? '#FFF4DC' : (lostBet ? 'rgba(255,244,220,0.2)' : 'rgba(255,244,220,0.35)'), hit ? 2.5 : 1.5);
      app.pixel('围骰', x + 20, y + 20, { size: 20, color: hit ? '#3A2410' : '#FFE9A8', baseline: 'middle' });
      app.text('三颗同点', x + 74, y + 20, { size: 12, weight: 600, color: hit ? '#5a3a12' : 'rgba(255,244,220,0.8)', baseline: 'middle' });
      app.text(`×${tb.mult}（1 赔 ${tb.mult - 1}）· 命中 ${(tb.wins / tb.total * 100).toFixed(1)}% · 回报 ${(tb.mult * tb.wins / tb.total * 100).toFixed(0)}%`, x + 142, y + 20, { size: 11, weight: 600, color: hit ? '#5a3a12' : 'rgba(255,244,220,0.75)', baseline: 'middle' });
      app.text('三颗骰子点数全部相同即中（如 4-4-4）', x + 20, y + 43, { size: 11, weight: 500, color: hit ? '#5a3a12' : 'rgba(255,244,220,0.6)', baseline: 'middle' });
      if (bet > 0) {
        const chipTxt = `${bet}`;
        const cw = Math.max(38, app.measure(chipTxt, 12, 800, FONT_PIXEL) + 18);
        app.fillRoundRect(x + w - cw - 8, y + h / 2 - 10, cw, 20, 9, '#f2b441');
        app.strokeRoundRect(x + w - cw - 8, y + h / 2 - 10, cw, 20, 9, '#7a4a1a', 2);
        app.pixel(chipTxt, x + w - cw / 2 - 8, y + h / 2 + 1, { size: 12.5, color: '#3A2410', align: 'center', baseline: 'middle' });
      }
      if (!busy && !done) {
        app.addHit('sicbo:zone:triple', x, y, w, h, () => {
          if (modal.anim) return;
          const res = A.sicboPlaceBet(s, 'triple', modal.chip);
          if (!app.handleResult(res)) return;
          app.sfx.play('chip');
          ensureFx(modal).chipPop = { zone: 'triple', x: x + w / 2, y: y + 6, amount: modal.chip, t: 0 };
        }, { sound: 'none' });
      }
    }
    app.text('大/小/单/双 命中 48.6%（回报 97.2%）· 围骰 命中 2.8%（回报 94.4%）', W / 2, ty + 268, { size: 11, weight: 500, color: 'rgba(255,244,220,0.65)', align: 'center', baseline: 'middle' });

    // 筹码弹出小动画
    if (fx.chipPop) {
      const p = fx.chipPop;
      const k = clamp01(p.t / 0.45);
      ctx.save();
      ctx.globalAlpha = 1 - k;
      app.pixel(`+${p.amount}`, p.x, p.y - 6 - k * 18, { size: 15, color: '#FFE9A8', align: 'center', baseline: 'middle', stroke: 'rgba(43,35,24,0.85)', strokeWidth: 4 });
      ctx.restore();
    }
    ctx.restore();

    drawModalParticles(app, modal);

    // 筹码选择
    let y = bodyY + 344;
    app.text('筹码', 22, y + 19, { size: 13.5, weight: 700, color: C.inkSoft, baseline: 'middle' });
    const cw = 76; const cgap = 7; const cx0 = 62;
    BET_AMOUNTS.forEach((amt, i) => {
      app.button({
        x: cx0 + i * (cw + cgap), y, w: cw, h: 38, label: `${amt}`, style: modal.chip === amt ? 'accent' : 'secondary', size: 16,
        disabled: busy,
        onClick: () => { modal.chip = amt; app.sfx.play('click'); },
      });
    });
    y += 46;

    // 操作按钮
    if (done) {
      const r = sb.result;
      const net = r.net;
      const bg = r.payout > r.stake ? '#e3f1df' : r.payout >= r.stake ? '#f3ead6' : r.payout > 0 ? '#fff1d4' : '#f8ddd5';
      const fg = r.payout > r.stake ? '#2f5b3a' : r.payout >= r.stake ? '#6b5746' : r.payout > 0 ? '#8a5a1c' : '#9c3a28';
      app.fillRoundRect(24, y, W - 48, 56, 12, bg);
      const hitNames = SICBO_BETS.filter((b) => r.hits[b.id]?.win && r.hits[b.id].bet > 0).map((b) => b.name).join('、');
      const title = r.payout > r.stake ? `中奖！返还 ${r.payout} 金币（净 +${net}）`
        : r.payout >= r.stake ? `保本返还 ${r.payout} 金币`
          : r.payout > 0 ? `命中返还 ${r.payout} 金币（净 ${net}）` : `没中…… ${r.sum} 点`;
      app.pixel(title, W / 2, y + 20, { size: 19, color: fg, align: 'center', baseline: 'middle' });
      app.text(r.payout > 0 ? `押注 ${r.stake}${hitNames ? ' · 命中：' + hitNames : ''} · 按倍率派彩（含本金）` : `押注 ${r.stake} · 下局再来`, W / 2, y + 41, { size: 12, weight: 600, color: fg, align: 'center', baseline: 'middle' });
      y += 64;
      app.button({
        x: 110, y, w: 260, h: 50, label: '下一局', style: 'primary', size: 21,
        id: 'sicbo:next',
        onClick: () => {
          if (modal.anim) return;
          A.sicboNextRound(s);
          app.save();
          app.sfx.play('click');
        },
      });
    } else {
      app.button({
        x: 22, y, w: 112, h: 50, label: '清空', style: 'secondary', size: 17,
        disabled: busy || !(sb.total > 0),
        id: 'sicbo:clear',
        onClick: () => {
          if (modal.anim) return;
          const res = A.sicboClearBets(s);
          if (!app.handleResult(res)) return;
          if (res.refunded > 0) { app.sfx.play('coin'); app.toastMsg(`已退回 ${res.refunded} 金币`, 'info'); }
        },
      });
      app.button({
        x: 144, y, w: 314, h: 50, label: busy ? '骰子滚动中…' : (sb.total > 0 ? `掷骰子（已押 ${sb.total}）` : '先押注再掷骰子'), style: 'primary', size: 20,
        disabled: busy || !(sb.total > 0),
        id: 'sicbo:roll',
        onClick: () => {
          if (modal.anim) return;
          const res = A.sicboRoll(s);
          if (!app.handleResult(res)) return;
          modal.anim = {
            type: 'roll', t: 0, dur: 1.05,
            onDone: () => finishSicBo(app, modal, res),
          };
        },
      });
    }
    app.text('押注即扣筹码，开奖前可清空退回；命中按倍率返还（含本金），每次摇骰独立随机。', W / 2, y + 66, { size: 11, weight: 500, color: C.muted, align: 'center', baseline: 'middle' });
  });
}

// ------------------------------ 押庄闲（百家乐规则 + 发牌动画） ----------------
function finishBac(app, modal, res) {
  if (!res?.ok) return;
  const fx = ensureFx(modal);
  if (res.outcome === 'win') {
    app.sfx.play(res.payout >= res.stake * 4 ? 'bigwin' : 'win');
    spawnModalParticles(modal, W / 2, 290, ['#F2B441', '#FFF4DC', '#8cc084', '#e8675a'], res.payout >= res.stake * 4 ? 44 : 26, { shape: 'diamond' });
    fx.resultT = 0.4;
  } else if (res.outcome === 'push') {
    app.sfx.play('coin');
  } else {
    app.sfx.play('lose');
    fx.shake = 0.2;
  }
  for (const a of res.achievements || []) app.toastMsg(`成就解锁：${a}`, 'gold');
}

/** 庄闲发牌可见性：按 闲0、庄0、闲1、庄1、闲2、庄2 顺序 */
function bacRevealTime(side, idx) {
  const k = idx * 2 + (side === 'player' ? 0 : 1);
  return 0.05 + k * 0.13;
}

export function drawBaccarat(app, modal) {
  const s = app.state;
  const b = s.casino.baccarat || { active: false, phase: 'idle' };
  const anim = modal.anim || null;
  const busy = !!anim;
  const done = b.phase === 'done' && !busy;
  if (modal.chip === undefined) modal.chip = BET_AMOUNTS.includes(50) ? 50 : BET_AMOUNTS[0];
  app.sheet(modal, { title: '押庄闲', sub: '百家乐规则 · 庄赢抽水 5%' }, (bodyY) => {
    const ctx = app.ctx;
    const fx = ensureFx(modal);
    drawCasinoTopBar(app, bodyY);
    const shakeX = fx.shake > 0 ? Math.sin(fx.shake * 90) * 4 : 0;
    ctx.save();
    ctx.translate(shakeX, 0);

    // 牌桌
    const ty = bodyY + 30; const th = 268;
    app.fillRoundRect(20, ty, W - 40, th, 18, '#2f5a3a');
    app.fillRoundRect(24, ty + 4, W - 48, th - 8, 15, '#356544');
    app.strokeRoundRect(24, ty + 4, W - 48, th - 8, 15, 'rgba(255,244,220,0.18)', 2);
    ctx.save();
    ctx.beginPath();
    ctx.rect(24, ty + 4, W - 48, th - 8);
    ctx.clip();

    const visP = (i) => !anim || anim.type !== 'bacDeal' || anim.t >= bacRevealTime('player', i);
    const visB = (i) => !anim || anim.type !== 'bacDeal' || anim.t >= bacRevealTime('banker', i);
    drawBacSide(app, modal, 'banker', b.banker || [], ty + 30, ty + 92, visB, anim, b, done);
    drawBacSide(app, modal, 'player', b.player || [], ty + 150, ty + 212, visP, anim, b, done);

    // 中间结果徽标
    if (busy) {
      app.pill(W / 2 - 48, ty + 136, 96, 24, { fill: 'rgba(18,42,28,0.6)', text: '发牌中…', color: '#FFF4DC', size: 13 });
    } else if (done) {
      const txt = b.winner === 'banker' ? '庄赢' : b.winner === 'player' ? '闲赢' : '和局';
      const bg = b.winner === 'banker' ? '#e8675a' : b.winner === 'player' ? '#f2b441' : '#FFF4DC';
      const col = b.winner === 'tie' ? '#7a4a1a' : '#FFF4DC';
      app.pill(W / 2 - 42, ty + 138, 84, 28, { fill: bg, text: txt, color: col, size: 16 });
    } else if (!b.player || !b.player.length) {
      app.text('选好筹码，点下方「庄 / 闲 / 和」下注发牌', W / 2, ty + 134, { size: 14.5, weight: 600, color: 'rgba(255,244,220,0.72)', align: 'center', baseline: 'middle' });
    }
    ctx.restore();
    ctx.restore();

    // 粒子
    drawModalParticles(app, modal);

    // 三个下注区
    const zy = bodyY + 310;
    const zw = 140; const zg = 10; const zx0 = (W - (3 * zw + 2 * zg)) / 2;
    BACCARAT_BETS.forEach((bet, i) => {
      const x = zx0 + i * (zw + zg);
      const isWinner = done && b.winner === bet.id;
      const isPush = done && b.winner === 'tie' && bet.id !== 'tie' && b.bet === bet.id;
      const lostOnMe = done && b.bet === bet.id && b.outcome === 'lose';
      const pulse = isWinner ? 0.5 + 0.5 * Math.sin(app.t * 7) : 0;
      app.fillRoundRect(x, zy, zw, 102, 13, isWinner ? `rgba(242,180,65,${0.8 + 0.18 * pulse})` : (b.bet === bet.id && !done ? '#fff1d4' : (lostOnMe ? '#f3ddd6' : C.paper)));
      app.strokeRoundRect(x, zy, zw, 102, 13, isWinner ? '#7a4a1a' : C.border, isWinner ? 3 : 2.5);
      app.pixel(bet.name, x + zw / 2, zy + 22, { size: 24, color: C.ink, align: 'center', baseline: 'middle' });
      const payTxt = bet.id === 'banker' ? '1 赔 0.95（抽水5%）' : bet.id === 'player' ? '1 赔 1' : '1 赔 8';
      app.text(payTxt, x + zw / 2, zy + 46, { size: 12, weight: 700, color: '#8a5a1c', align: 'center', baseline: 'middle' });
      const rtp = bet.payout * bet.prob + (bet.id === 'tie' ? 0 : 0.0952);
      app.text(`胜率 ${(bet.prob * 100).toFixed(1)}% · 回报率 ${(rtp * 100).toFixed(0)}%`, x + zw / 2, zy + 66, { size: 10.5, weight: 600, color: C.muted, align: 'center', baseline: 'middle' });
      if (isPush) app.text('和局退注', x + zw / 2, zy + 86, { size: 11.5, weight: 800, color: '#6b5746', align: 'center', baseline: 'middle' });
      else app.text(`点这里押 ${modal.chip}`, x + zw / 2, zy + 86, { size: 11.5, weight: 700, color: busy ? C.muted : '#2f5b3f', align: 'center', baseline: 'middle' });
      if (!busy) {
        app.addHit(`bac:bet:${bet.id}`, x, zy, zw, 102, () => {
          if (modal.anim) return;
          const res = A.bacStart(s, modal.chip, bet.id);
          if (!app.handleResult(res)) return;
          app.sfx.play('chip');
          modal.anim = { type: 'bacDeal', t: 0, dur: 1.12, onDone: () => finishBac(app, modal, res) };
        }, { sound: 'none' });
      }
    });

    // 筹码选择
    let y = zy + 110;
    app.text('筹码', 22, y + 19, { size: 13.5, weight: 700, color: C.inkSoft, baseline: 'middle' });
    const cw = 76; const cgap = 7; const cx0 = 62;
    BET_AMOUNTS.forEach((amt, i) => {
      app.button({
        x: cx0 + i * (cw + cgap), y, w: cw, h: 38, label: `${amt}`, style: modal.chip === amt ? 'accent' : 'secondary', size: 16,
        disabled: busy,
        onClick: () => { modal.chip = amt; app.sfx.play('click'); },
      });
    });
    y += 46;

    if (done) {
      const bg = b.outcome === 'win' ? '#e3f1df' : b.outcome === 'push' ? '#f3ead6' : '#f8ddd5';
      const fg = b.outcome === 'win' ? '#2f5b3a' : b.outcome === 'push' ? '#6b5746' : '#9c3a28';
      app.fillRoundRect(24, y, W - 48, 58, 12, bg);
      const betName = BACCARAT_BETS.find((x) => x.id === b.bet)?.name || '';
      const title = b.outcome === 'win' ? `押${betName}赢了！返还 ${b.payout} 金币（净赢 +${b.net}）` : b.outcome === 'push' ? `和局，押${betName}退回本金` : `押${betName}没中……（-${-b.net}）`;
      app.pixel(title, W / 2, y + 20, { size: 18.5, color: fg, align: 'center', baseline: 'middle' });
      app.text(`押 ${b.stake} · 庄 ${b.bTotal} 点 vs 闲 ${b.pTotal} 点 · ${b.winner === 'banker' ? '庄赢' : b.winner === 'player' ? '闲赢' : '和局'}`, W / 2, y + 42, { size: 12, weight: 600, color: fg, align: 'center', baseline: 'middle' });
      y += 66;
    }
    app.paragraph('规则：闲家 0–5 补牌、6–7 停牌；庄家按第三张牌规则补牌；双方 8–9 点自然停牌。押庄/押闲遇和局退本金。每次抽牌独立（等价无穷副牌）。', 24, y + 2, W - 48, { size: 11, weight: 500, color: C.muted, lineHeight: 16, maxLines: 2 });
  });
}

function drawBacSide(app, modal, side, cards, labelY, cardY, visibleFn, anim, b, done) {
  const ctx = app.ctx;
  const isBanker = side === 'banker';
  app.pixel(isBanker ? '庄家' : '闲家', 34, labelY + 10, { size: 17, color: '#FFF4DC', baseline: 'middle' });
  const total = isBanker ? b.bTotal : b.pTotal;
  const showTotal = cards.length > 0 && (!anim || (anim.type === 'bacDeal' && anim.t > anim.dur - 0.25));
  if (cards.length && (done || showTotal)) {
    app.pill(86, labelY - 2, 64, 24, { fill: 'rgba(255,244,220,0.22)', text: `${total} 点`, color: '#FFF4DC', size: 13.5 });
  }
  const n = cards.length;
  const w = 54; const h = 74; const gap = 8;
  const totalW = n * w + (n - 1) * gap;
  const startX = W / 2 - totalW / 2 + w / 2;
  cards.forEach((card, i) => {
    const rt = bacRevealTime(side, i);
    let skip = false;
    let p = 1;
    if (anim && anim.type === 'bacDeal') {
      if (anim.t < rt) skip = true;
      else p = clamp01((anim.t - rt) / 0.14);
    }
    if (skip) return;
    const cx = startX + i * (w + gap);
    let offX = 0; let scaleX = 1; let faceDown = false;
    if (p < 1) {
      offX = (1 - p) * (isBanker ? 130 : -40);
      scaleX = Math.cos(Math.PI * (1 - p));
      faceDown = p < 0.5;
    }
    ctx.save();
    ctx.translate(cx + offX, cardY);
    const rot = (i - (n - 1) / 2) * 0.03;
    ctx.rotate(rot);
    drawPokerCard(app, 0, 0, card, { faceDown, w, h, scaleX });
    ctx.restore();
  });
}

/** 棋牌室弹窗动画驱动：发牌/翻牌/滚骰/粒子 */
export function updateCasino(app, modal, dt) {
  const fx = ensureFx(modal);
  if (fx.shake > 0) fx.shake = Math.max(0, fx.shake - dt);
  if (fx.resultT > 0) fx.resultT = Math.max(0, fx.resultT - dt);
  if (fx.chipPop) {
    fx.chipPop.t += dt;
    if (fx.chipPop.t > 0.45) fx.chipPop = null;
  }
  updateModalParticles(modal, dt);
  const anim = modal.anim;
  if (!anim) return;
  anim.t += dt;
  const prev = anim.t - dt;
  // 音效节奏
  const beat = (interval) => Math.floor(anim.t / interval) !== Math.floor(prev / interval);
  if (anim.type === 'roll') {
    if (!anim.shook) { anim.shook = true; app.sfx.play('diceShake'); }
    if (anim.t < anim.dur - 0.18 && beat(0.14)) app.sfx.play('tick');
  } else if (anim.type === 'deal' || anim.type === 'deal1' || anim.type === 'bacDeal') {
    if (beat(0.11)) app.sfx.play('card');
  } else if (anim.type === 'reveal') {
    if (anim.t > 0.28 && prev <= 0.28) app.sfx.play('flip');
  }
  if (anim.t >= anim.dur) {
    const cb = anim.onDone;
    modal.anim = null;
    if (cb) cb();
  }
}

// ------------------------------ 钓鱼 v2：抛候起收 -----------------------------
function baitTotal(s) {
  return (s.pond.baits?.worm || 0) + (s.pond.baits?.corn || 0) + (s.pond.baits?.shrimp || 0);
}

export function openFishing(app) {
  const s = app.state;
  // v2.6：不再限制每日钓鱼次数，只要还有饵料就能一直钓
  if (baitTotal(s) <= 0) { app.toastMsg('没有饵料了，先回鱼塘做一点', 'error'); app.sfx.play('error'); return; }
  let baitId = app.lastBait && (s.pond.baits?.[app.lastBait] || 0) > 0 ? app.lastBait : (BAITS.worm && (s.pond.baits?.worm || 0) > 0 ? 'worm' : (s.pond.baits?.corn || 0) > 0 ? 'corn' : 'shrimp');
  const modal = {
    type: 'fishing',
    phase: 'ready', // ready | wait | bite | reel | caught | gambled | fail
    baitId,
    power: 0,
    charging: false,
    cast: null,
    waitT: 0,
    eventIdx: 0,
    biteT: 0,
    shakeT: 0,
    shakeFake: false,
    nibbleT: 0,
    nibbleStrength: 0,
    // 收线
    zoneH: 0.24,
    greenPos: 0.5,
    greenVel: 0,
    fishPos: 0.5,
    fishTarget: 0.5,
    fishPhase: Math.random() * 6,
    dashT: 1.2,
    progress: 0.36,
    missed: false,
    holding: false,
    reelT: 0,
    caught: null,
    gamble: null,
    failReason: '',
  };
  app.openModal(modal);
  app.sfx.play('open');
}

function castFishing(app, modal) {
  const s = app.state;
  const power = Math.max(8, Math.min(100, modal.power));
  const res = A.beginFishingCast(s, { power, baitId: modal.baitId });
  if (!res.ok) {
    app.toastMsg(res.msg || '现在不能抛竿', 'error');
    app.sfx.play('error');
    return;
  }
  app.lastBait = modal.baitId;
  app.handleResult({ ok: true });
  modal.cast = res.cast;
  modal.power = 0;
  modal.charging = false;
  modal.phase = 'wait';
  modal.waitT = 0;
  modal.eventIdx = 0;
  modal.biteT = 0;
  modal.shakeT = 0;
  app.sfx.play('cast');
}

function failFishing(app, modal, reason) {
  modal.phase = 'fail';
  modal.failReason = reason || '鱼跑掉了……';
  modal.holding = false;
  app.sfx.play('lose');
}

function startReel(app, modal) {
  const c = modal.cast;
  modal.phase = 'reel';
  modal.zoneH = c.zone;
  modal.greenPos = 0.5;
  modal.greenVel = 0;
  modal.fishPos = 0.5;
  modal.fishTarget = 0.5;
  modal.fishPhase = Math.random() * 6;
  modal.dashT = 0.8 + Math.random() * 0.6;
  modal.progress = 0.36;
  modal.missed = false;
  modal.holding = false;
  modal.reelT = 0;
  app.sfx.play('jump');
}

function finishReel(app, modal, success) {
  const s = app.state;
  if (success) {
    const res = A.completeFishing(s, modal.cast.fishId, { perfect: !modal.missed });
    if (!res.ok) { failFishing(app, modal, res.msg); return; }
    track('fish_catch', { fish: modal.cast.fishId, perfect: !modal.missed });
    app.handleResult(res, { silentError: true });
    modal.caught = res;
    modal.phase = 'caught';
    app.sfx.play('win');
    app.confetti(W / 2, 260, 28);
  } else {
    failFishing(app, modal, '鱼挣脱了鱼钩……');
  }
}

export function updateFishing(app, modal, dt) {
  const s = app.state;
  if (modal.phase === 'ready') {
    if (modal.charging) modal.power = Math.min(100, modal.power + dt * 92);
    return;
  }
  if (!modal.cast) return;
  const c = modal.cast;
  if (modal.phase === 'wait' || modal.phase === 'bite') {
    modal.waitT += dt;
    if (modal.shakeT > 0) modal.shakeT -= dt;
    if (modal.nibbleT > 0) modal.nibbleT -= dt;
    if (modal.phase === 'wait') {
      const evs = c.events || [];
      while (modal.eventIdx < evs.length && modal.waitT >= evs[modal.eventIdx].t) {
        const ev = evs[modal.eventIdx];
        modal.eventIdx += 1;
        if (ev.type === 'fake') {
          // v2.6：假口 = 浮标轻点/假晃（不弹提竿提示，骗你提前提竿）
          modal.shakeT = 0.55;
          modal.nibbleT = 0.55;
          modal.nibbleStrength = ev.strength || 1;
          modal.shakeFake = true;
          app.sfx.play('water');
        } else {
          modal.phase = 'bite';
          modal.biteT = c.biteWindow;
          modal.shakeT = 0.7;
          modal.shakeFake = false;
          modal.nibbleT = 0;
          app.sfx.play('bite');
        }
        break;
      }
    } else if (modal.phase === 'bite') {
      modal.biteT -= dt;
      if (modal.biteT <= 0) failFishing(app, modal, '没抓住提竿时机，鱼跑了……');
    }
    return;
  }
  if (modal.phase === 'reel') {
    modal.reelT += dt;
    // 绿带物理：按住上升，松开下落（略带惯性）
    const targetV = modal.holding ? -0.62 : 0.52;
    modal.greenVel += (targetV - modal.greenVel) * Math.min(1, dt * 10);
    modal.greenPos += modal.greenVel * dt;
    const half = modal.zoneH / 2;
    if (modal.greenPos < half) { modal.greenPos = half; modal.greenVel = Math.max(0, modal.greenVel); }
    if (modal.greenPos > 1 - half) { modal.greenPos = 1 - half; modal.greenVel = Math.min(0, modal.greenVel); }
    // 鱼的运动
    const t = modal.reelT;
    const baseSpeed = 0.05 + c.speed / 1400; // 速度因子
    if (c.pattern === 'steady') {
      modal.fishTarget = 0.5 + 0.15 * Math.sin(t * 2.1 + modal.fishPhase);
    } else if (c.pattern === 'down') {
      modal.fishTarget = 0.62 + 0.14 * Math.sin(t * 1.6 + modal.fishPhase);
    } else if (c.pattern === 'up') {
      modal.fishTarget = 0.36 + 0.14 * Math.sin(t * 1.8 + modal.fishPhase);
    } else {
      // dash：周期性突然换目标
      modal.dashT -= dt;
      if (modal.dashT <= 0) {
        modal.fishTarget = 0.2 + Math.random() * 0.6;
        modal.dashT = 0.9 + Math.random() * 0.7;
        modal.dashBurst = 0.28;
      }
      if (modal.dashBurst > 0) modal.dashBurst -= dt;
    }
    const follow = c.pattern === 'dash' && modal.dashBurst > 0 ? 7.5 : 2.2 + baseSpeed * 8;
    modal.fishPos += (modal.fishTarget - modal.fishPos) * Math.min(1, dt * follow);
    modal.fishPos = Math.max(0.05, Math.min(0.95, modal.fishPos));

    const inZone = Math.abs(modal.fishPos - modal.greenPos) <= half;
    if (inZone) {
      modal.progress = Math.min(1, modal.progress + dt * 0.34);
    } else {
      modal.missed = true;
      modal.progress = Math.max(0, modal.progress - dt * 0.19);
    }
    if (modal.progress >= 1) finishReel(app, modal, true);
    else if (modal.progress <= 0) finishReel(app, modal, false);
  }
}

function drawFishingScene25D(app, modal, x, y, w, h, t) {
  const ctx = app.ctx;
  const phase = modal.phase;
  const c = modal.cast;
  app.fillRoundRect(x, y, w, h, 16, '#5A3A22');
  app.fillRoundRect(x + 3, y + 3, w - 6, h - 6, 13, '#3a6c7a');
  const sx = x + 3;
  const sy = y + 3;
  const sw = w - 6;
  const sh = h - 6;
  ctx.save();
  app.roundRectPath(sx, sy, sw, sh, 13);
  ctx.clip();

  const horizon = sy + sh * 0.34;
  const bottom = sy + sh;
  const bankY = sy + sh * 0.86;

  // 天空 & 夕阳
  const sky = ctx.createLinearGradient(0, sy, 0, horizon);
  sky.addColorStop(0, '#86c9dc');
  sky.addColorStop(0.62, '#cfe8dd');
  sky.addColorStop(1, '#f6ebc9');
  ctx.fillStyle = sky;
  ctx.fillRect(sx, sy, sw, horizon - sy + 2);
  const sunX = sx + sw * 0.83;
  const sunY = sy + sh * 0.115;
  const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 54);
  glow.addColorStop(0, 'rgba(255,244,206,0.98)');
  glow.addColorStop(0.35, 'rgba(255,226,150,0.42)');
  glow.addColorStop(1, 'rgba(255,226,150,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(sunX, sunY, 56, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff1c4';
  ctx.beginPath(); ctx.arc(sunX, sunY, 13, 0, Math.PI * 2); ctx.fill();
  // 云
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  for (const [cx0, cy0, cr] of [[sx + sw * 0.17, sy + sh * 0.1, 15], [sx + sw * 0.25, sy + sh * 0.085, 10], [sx + sw * 0.52, sy + sh * 0.14, 12], [sx + sw * 0.60, sy + sh * 0.13, 8]]) {
    ctx.beginPath(); ctx.arc(cx0, cy0, cr, 0, Math.PI * 2); ctx.fill();
  }
  // 远山两层（2.5D 纵深）
  ctx.fillStyle = '#9bbfa9';
  ctx.beginPath();
  ctx.moveTo(sx, horizon);
  ctx.quadraticCurveTo(sx + sw * 0.18, horizon - sh * 0.10, sx + sw * 0.4, horizon - sh * 0.035);
  ctx.quadraticCurveTo(sx + sw * 0.62, horizon - sh * 0.13, sx + sw, horizon - sh * 0.03);
  ctx.lineTo(sx + sw, horizon + 4); ctx.lineTo(sx, horizon + 4); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#7ba892';
  ctx.beginPath();
  ctx.moveTo(sx, horizon);
  ctx.quadraticCurveTo(sx + sw * 0.26, horizon - sh * 0.075, sx + sw * 0.52, horizon - sh * 0.02);
  ctx.quadraticCurveTo(sx + sw * 0.78, horizon - sh * 0.09, sx + sw, horizon - sh * 0.015);
  ctx.lineTo(sx + sw, horizon + 5); ctx.lineTo(sx, horizon + 5); ctx.closePath(); ctx.fill();
  // 对岸芦苇带
  ctx.fillStyle = '#4f7f63';
  ctx.fillRect(sx, horizon - 1, sw, 5);
  ctx.fillStyle = '#3f6b54';
  for (let i = 0; i < 12; i++) {
    const rx = sx + 14 + i * 38 + (i % 3) * 5;
    ctx.fillRect(rx, horizon - 9 - (i % 3) * 3, 2, 10 + (i % 3) * 3);
  }

  // 透视水面（上窄下宽的反光/波纹表现纵深）
  const water = ctx.createLinearGradient(0, horizon, 0, bottom);
  water.addColorStop(0, '#a6dfe2');
  water.addColorStop(0.42, '#64b4c3');
  water.addColorStop(1, '#357b90');
  ctx.fillStyle = water;
  ctx.fillRect(sx, horizon, sw, bottom - horizon);
  // 水波（越靠近画面下方越宽）
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 7; i++) {
    const k = (i + 0.4) / 7;
    const ry = horizon + 6 + k * k * (bottom - horizon - 6);
    const half = 16 + k * 82;
    const rx = sx + sw * 0.58 + Math.sin(i * 2.1 + t * 0.6) * 14;
    ctx.strokeStyle = `rgba(255,255,255,${0.16 + 0.16 * k})`;
    ctx.beginPath();
    ctx.moveTo(rx - half, ry);
    ctx.quadraticCurveTo(rx, ry + 3.5, rx + half, ry);
    ctx.stroke();
  }
  // 夕阳倒影
  ctx.strokeStyle = 'rgba(255,240,190,0.42)';
  ctx.lineWidth = 2.2;
  for (let j = 0; j < 4; j++) {
    const ry = horizon + 12 + j * 17;
    const ww = 16 + j * 9 + Math.sin(t * 2 + j) * 4;
    ctx.beginPath(); ctx.moveTo(sunX - ww / 2, ry); ctx.lineTo(sunX + ww / 2, ry); ctx.stroke();
  }

  // 近岸草地与左侧木栈道（透视梯形，农夫站在栈道尽头）
  ctx.fillStyle = '#6b9a5f';
  ctx.fillRect(sx, bankY, sw, bottom - bankY);
  ctx.fillStyle = '#7fb06c';
  ctx.fillRect(sx, bankY, sw, 4);
  // 右侧近岸芦苇 & 荷叶（增加 2.5D 前景）
  ctx.fillStyle = '#4f8a5c';
  for (const [lx, ly, lr] of [[sx + sw * 0.80, bankY + 12, 13], [sx + sw * 0.90, bankY + 20, 10], [sx + sw * 0.62, bankY + 5, 9]]) {
    ctx.beginPath(); ctx.ellipse(lx, ly, lr, lr * 0.5, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#8cc084';
  for (const [lx, ly, lr] of [[sx + sw * 0.80, bankY + 11, 10], [sx + sw * 0.90, bankY + 19, 7.5], [sx + sw * 0.62, bankY + 4, 6.5]]) {
    ctx.beginPath(); ctx.ellipse(lx, ly, lr, lr * 0.45, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = '#3f6b4a';
  ctx.lineWidth = 2;
  for (let i = 0; i < 5; i++) {
    const rx = sx + sw * 0.72 + i * 15;
    ctx.beginPath(); ctx.moveTo(rx, bankY + 4); ctx.quadraticCurveTo(rx + 4, bankY - 12 - (i % 2) * 5, rx + 1, bankY - 24 - (i % 3) * 4); ctx.stroke();
  }
  // 木栈道（近大远小）
  const topL = sx + sw * 0.015;
  const topR = sx + sw * 0.30;
  const botL = sx - 6;
  const botR = sx + sw * 0.40;
  const topY = bankY - 16;
  ctx.fillStyle = '#7a5232';
  ctx.beginPath(); ctx.moveTo(topL - 3, topY - 2); ctx.lineTo(topR + 3, topY - 2); ctx.lineTo(botR + 4, bottom + 2); ctx.lineTo(botL - 4, bottom + 2); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#c98a5c';
  ctx.beginPath(); ctx.moveTo(topL, topY); ctx.lineTo(topR, topY); ctx.lineTo(botR, bottom); ctx.lineTo(botL, bottom); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(90,58,34,0.42)';
  ctx.lineWidth = 1.4;
  for (let i = 1; i < 5; i++) {
    const k = i / 5;
    const yy = topY + (bottom - topY) * k;
    const xl = topL + (botL - topL) * k;
    const xr = topR + (botR - topR) * k;
    ctx.beginPath(); ctx.moveTo(xl, yy); ctx.lineTo(xr, yy); ctx.stroke();
  }

  // 农夫背影（站在栈道上，朝水面举竿）
  const ax = sx + sw * 0.165;
  const ay = sy + sh * 0.93;
  ctx.save();
  ctx.translate(ax, ay);
  ctx.scale(1.28, 1.28);
  ctx.fillStyle = 'rgba(20,30,26,0.22)';
  ctx.beginPath(); ctx.ellipse(0, 2, 14, 5, 0, 0, Math.PI * 2); ctx.fill();
  // 腿/身体/手臂/草帽（简化背影）
  ctx.fillStyle = '#3d4a5c';
  ctx.fillRect(-7, -14, 5.5, 14);
  ctx.fillRect(1.5, -14, 5.5, 14);
  ctx.fillStyle = '#5c3d2b';
  ctx.fillRect(-8, -3, 7.5, 4);
  ctx.fillRect(0.5, -3, 7.5, 4);
  app.fillRoundRect(-10, -36, 20, 24, 6, '#4f7f9a');
  app.fillRoundRect(-10, -36, 8, 24, 6, '#3f6c86');
  ctx.fillStyle = '#4f7f9a';
  ctx.fillRect(-15, -33, 5, 17);
  ctx.fillRect(10, -36, 5, 14);
  ctx.fillStyle = '#f2c9a0';
  ctx.beginPath(); ctx.arc(-12.5, -17, 2.6, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(12.5, -22, 2.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f2c9a0';
  ctx.beginPath(); ctx.arc(0, -44, 9.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#3a2a1e';
  ctx.beginPath(); ctx.arc(0, -45, 9, Math.PI * 0.05, Math.PI * 0.95, true); ctx.fill();
  // 草帽
  ctx.fillStyle = '#e8c98a';
  ctx.beginPath(); ctx.ellipse(0, -52, 17, 4.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#d9b77a';
  ctx.beginPath(); ctx.ellipse(0, -56, 9.5, 6.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#b98a5a';
  ctx.fillRect(-9, -54, 18, 2);
  ctx.restore();

  // 鱼竿（蓄力时抬起后拉，松手后前伸）
  const charging = phase === 'ready' && modal.charging;
  const pwr = Math.max(0, Math.min(1, (modal.power || 0) / 100));
  const handX = ax + 11;
  const handY = ay - 30;
  const tipX = ax + 50 + (charging ? pwr * 22 : 14);
  const tipY = ay - 86 - (charging ? pwr * 22 : 8);
  ctx.strokeStyle = '#4a3324';
  ctx.lineWidth = 3.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(handX, handY);
  ctx.quadraticCurveTo(ax + 30, ay - 72, tipX, tipY);
  ctx.stroke();
  ctx.strokeStyle = '#a9714b';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(handX + 1, handY - 1);
  ctx.quadraticCurveTo(ax + 31, ay - 73, tipX, tipY);
  ctx.stroke();

  // 浮标位置（按水深映射到透视水面；ready 蓄力时展示落点）
  let bobX = null;
  let bobY = null;
  let dip = 0;
  let jitter = 0;
  let fakeWiggle = 0;
  let isBite = false;
  if (phase === 'ready') {
    if (charging) {
      const depthIdx = pwr < 0.34 ? 0 : pwr < 0.67 ? 1 : 2;
      bobX = sx + sw * (0.52 + depthIdx * 0.14);
      bobY = horizon + (bankY - horizon) * (depthIdx === 0 ? 0.66 : depthIdx === 1 ? 0.48 : 0.30);
      bobY += Math.sin(t * 3) * 1.5;
    }
  } else if (phase === 'wait' || phase === 'bite') {
    const depthIdx = c ? c.depth : 1;
    bobX = sx + sw * (0.52 + depthIdx * 0.14) + Math.sin(t * 1.2 + depthIdx) * 3;
    bobY = horizon + (bankY - horizon) * (depthIdx === 0 ? 0.66 : depthIdx === 1 ? 0.48 : 0.30) + Math.sin(t * 2.4) * 1.6;
    if (phase === 'bite') {
      isBite = true;
      dip = 11 + Math.sin(t * 30) * 1.5;
    } else if (modal.shakeFake) {
      const sh = modal.shakeT > 0 ? modal.shakeT / 0.55 : 0;
      const nib = modal.nibbleT > 0 ? Math.sin((0.55 - modal.nibbleT) * 36) * modal.nibbleStrength : 0;
      dip = nib * 4 + sh * 1.5;
      jitter = nib * 2.5;
      fakeWiggle = ModalFakeAmount(modal);
    }
  }
  if (bobX !== null) {
    const bx = bobX + jitter;
    const by = bobY + dip;
    // 鱼线
    if (!(phase === 'ready' && charging)) {
      ctx.strokeStyle = 'rgba(255,255,255,0.72)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(tipX, tipY);
      ctx.quadraticCurveTo((tipX + bx) / 2, Math.max(tipY, by) - 22, bx, by - 4);
      ctx.stroke();
    }
    // 涟漪
    const rip = isBite ? 2 : (fakeWiggle > 0 ? 2 : 1);
    for (let i = 0; i < rip; i++) {
      const ph = (t * 1.6 + i * 0.35) % 1;
      const rr = (isBite ? 10 : 6) + ph * (isBite ? 26 : 14);
      ctx.strokeStyle = `rgba(255,255,255,${(isBite ? 0.6 : 0.42) * (1 - ph)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.ellipse(bx, bobY + 5, rr, rr * 0.34, 0, 0, Math.PI * 2); ctx.stroke();
    }
    // 浮标（红白）
    if (isBite) {
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      for (let i = 0; i < 5; i++) {
        const ang = -Math.PI * 0.9 + i * 0.36 + Math.sin(t * 20) * 0.1;
        const sp = 12 + i * 3;
        ctx.beginPath(); ctx.arc(bx + Math.cos(ang) * sp, by - 4 + Math.sin(ang) * sp * 0.7, 2.2, 0, Math.PI * 2); ctx.fill();
      }
    }
    const sub = isBite ? 5 : 0;
    app.fillRoundRect(bx - 4, by - 12 + sub, 8, 26, 4, '#FFF4DC');
    app.fillRoundRect(bx - 4, by - 12 + sub, 8, 9, 4, '#c9473a');
    app.fillRoundRect(bx - 3, by - 20 + sub, 6, 10, 3, '#F2B441');
    ctx.strokeStyle = 'rgba(58,42,30,0.45)';
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(bx, by + 14 + sub); ctx.lineTo(bx + Math.sin(t * 3) * 3, by + 25 + sub); ctx.stroke();
    if (isBite) {
      // 真口：浮标上方的红色感叹号
      const ey = by - 36 + Math.sin(t * 18) * 2;
      ctx.fillStyle = '#3A2A1E';
      ctx.beginPath(); ctx.arc(bx, ey, 14, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#c9473a';
      ctx.beginPath(); ctx.arc(bx, ey - 1, 12, 0, Math.PI * 2); ctx.fill();
      app.pixel('!', bx, ey + 1, { size: 20, color: '#FFF4DC', align: 'center', baseline: 'middle' });
    }
    if (charging) {
      // 蓄力落点提示
      ctx.strokeStyle = 'rgba(255,233,168,0.85)';
      ctx.setLineDash([5, 4]);
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(bx, bobY + 4, 22, 7, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  ctx.restore();
}

function ModalFakeAmount(modal) {
  if (!modal.nibbleT || modal.nibbleT <= 0) return 0;
  return Math.max(0, Math.sin((0.55 - modal.nibbleT) * 36)) * (modal.nibbleStrength || 1);
}

export function drawFishing(app, modal) {
  const s = app.state;
  const c = modal.cast;
  app.sheet(modal, { title: '溪边钓鱼', sub: '抛竿 · 辨真假口 · 提竿 · 收线' }, (bodyY) => {
    const ctx = app.ctx;

    // ------------------------------ ready：选饵 + 蓄力抛竿 ----------------------
    if (modal.phase === 'ready') {
      // 饵料选择
      app.text('选饵料', 20, bodyY + 20, { size: 15, weight: 600, color: C.inkSoft, baseline: 'middle' });
      Object.values(BAITS).forEach((b, i) => {
        const bx = 86 + i * 128;
        const count = s.pond.baits?.[b.id] || 0;
        const sel = modal.baitId === b.id;
        app.button({
          x: bx, y: bodyY + 2, w: 122, h: 36, label: `${b.short} ×${count}`,
          style: sel ? 'accent' : 'secondary', size: 15, disabled: count <= 0,
          onClick: () => { modal.baitId = b.id; modal.power = 0; app.sfx.play('click'); },
        });
      });
      // 2.5D 岸钓场景
      const px0 = 14;
      const py0 = bodyY + 50;
      const pw = 452;
      const ph = 226;
      drawFishingScene25D(app, modal, px0, py0, pw, ph, app.t + (modal.charging ? 2 : 0));
      app.fillRoundRect(W / 2 - 128, py0 + 14, 256, 58, 14, 'rgba(30,40,34,0.34)');
      app.pixel('按住蓄力，松手抛竿', W / 2, py0 + 32, { size: 22, color: '#FFF4DC', align: 'center', baseline: 'middle', stroke: 'rgba(30,40,34,0.65)', strokeWidth: 4 });
      app.text('抛得越远，稀有鱼越多，但鱼也越难收线', W / 2, py0 + 56, { size: 13, weight: 500, color: 'rgba(255,244,220,0.95)', align: 'center', baseline: 'middle' });
      // 力度条
      const barX = 54;
      const barY = bodyY + 300;
      const barW = 372;
      const barH = 28;
      app.fillRoundRect(barX - 3, barY - 3, barW + 6, barH + 6, 14, C.border);
      app.fillRoundRect(barX, barY, barW, barH, 11, '#ead9ba');
      // 三段
      const zones = [
        { from: 0, to: 0.34, color: '#8cc084', name: '近岸', desc: '小鱼多' },
        { from: 0.34, to: 0.67, color: '#74bcc7', name: '中水', desc: '均衡' },
        { from: 0.67, to: 1, color: '#F2B441', name: '远水', desc: '大鱼多 · 难' },
      ];
      zones.forEach((z) => {
        const zx = barX + z.from * barW;
        const zw = (z.to - z.from) * barW;
        app.fillRoundRect(zx + 2, barY + 3, zw - 4, barH - 6, 7, z.color);
        app.pixel(z.name, zx + zw / 2, barY + barH / 2 + 1, { size: 15, color: '#2B2318', align: 'center', baseline: 'middle' });
      });
      // 力度指针
      const ppx = barX + (modal.power / 100) * barW;
      ctx.fillStyle = '#3A2A1E';
      ctx.beginPath();
      ctx.moveTo(ppx, barY - 14);
      ctx.lineTo(ppx - 9, barY - 26);
      ctx.lineTo(ppx + 9, barY - 26);
      ctx.closePath();
      ctx.fill();
      app.fillRoundRect(ppx - 2.5, barY - 4, 5, barH + 8, 2.5, '#3A2A1E');
      // 档位说明
      app.text('近岸：小鱼多 · 稳妥', 22, bodyY + 352, { size: 13, weight: 500, color: C.inkSoft, baseline: 'middle' });
      app.text('远水：河豚/锦鲤/月光鱼概率↑', W - 22, bodyY + 352, { size: 13, weight: 500, color: C.inkSoft, align: 'right', baseline: 'middle' });

      const baitCount = s.pond.baits?.[modal.baitId] || 0;
      const canCast = baitCount > 0;
      app.button({
        x: 90, y: bodyY + 380, w: 300, h: 62,
        label: !canCast ? '这种饵没了，换一种或回鱼塘做饵' : (modal.charging ? `蓄力中 ${Math.round(modal.power)}%` : '按住蓄力 · 松手抛竿'),
        style: 'primary', size: canCast ? 23 : 15, disabled: !canCast, pressed: modal.charging,
        id: 'fishing:cast',
        onDown: () => { if (modal.phase === 'ready' && canCast) { modal.charging = true; } },
        onUp: () => {
          if (modal.phase === 'ready' && modal.charging) {
            modal.charging = false;
            castFishing(app, modal);
          }
        },
      });
      app.text(`不限次数 · 今日已钓 ${s.daily.fishCasts} 次 · 每次抛竿消耗 1 份饵料（当前 ${baitCount} 份）`, W / 2, bodyY + 468, {
        size: 12.5, weight: 500, color: C.muted, align: 'center', baseline: 'middle',
      });
      return;
    }

    // ------------------------------ wait / bite：等待与辨口 ----------------------
    if (modal.phase === 'wait' || modal.phase === 'bite') {
      const px0 = 14;
      const py0 = bodyY + 6;
      const pw = 452;
      const ph = 280;
      drawFishingScene25D(app, modal, px0, py0, pw, ph, app.t);
      app.fillRoundRect(W / 2 - 118, py0 + 14, 236, 60, 14, 'rgba(30,40,34,0.34)');
      app.pixel(modal.phase === 'bite' ? '真口！快提竿！' : '盯紧浮标……', W / 2, py0 + 34, {
        size: 26, color: modal.phase === 'bite' ? '#FFF4DC' : '#FFF4DC', align: 'center', baseline: 'middle', stroke: 'rgba(30,40,34,0.65)', strokeWidth: 5,
      });
      app.text(modal.phase === 'bite' ? '浮标猛沉 + 水花 = 真口，窗口很短！' : '小抖动是假口，别急；猛沉 + 水花才是真口', W / 2, py0 + 64, {
        size: 14, weight: 500, color: 'rgba(255,244,220,0.95)', align: 'center', baseline: 'middle',
      });
      // 深度/鱼影提示
      app.text(`水深：${c.depthName} · 手感：${FISH_PATTERN_LABEL[c.pattern] || c.pattern}型 · 不限次数（每次抛竿 1 份饵）`, W / 2, py0 + ph + 22, {
        size: 13.5, weight: 500, color: C.muted, align: 'center', baseline: 'middle',
      });
      const btnLabel = modal.phase === 'bite' ? '提竿！' : '提竿（别急）';
      app.button({
        x: 110, y: py0 + ph + 40, w: 260, h: 60, label: btnLabel,
        style: modal.phase === 'bite' ? 'accent' : 'secondary', size: 24,
        onClick: () => {
          if (modal.phase === 'bite') startReel(app, modal);
          else failFishing(app, modal, '提早提竿，鱼被吓跑了……');
        },
        id: 'fishing:lift',
      });
      // 点击水面也可提竿
      app.addHit('fishing:scene', px0, py0, pw, ph, () => {
        if (modal.phase === 'bite') startReel(app, modal);
        else failFishing(app, modal, '提早提竿，鱼被吓跑了……');
      }, { sound: 'none' });
      app.text('浮标轻点/假晃都是假口，提前提竿会惊鱼；真口猛沉+水花+感叹号才提竿。', W / 2, py0 + ph + 118, {
        size: 12.5, weight: 500, color: C.muted, align: 'center', baseline: 'middle',
      });
      if (modal.phase === 'bite') {
        // 窗口倒计时条
        const ratio = Math.max(0, modal.biteT / c.biteWindow);
        app.progressBar(140, py0 + ph + 136, 200, 10, ratio, { fill: C.red, bg: 'rgba(58,42,30,0.15)' });
      }
      return;
    }

    // ------------------------------ reel：收线 ------------------------------
    if (modal.phase === 'reel') {
      const c2 = modal.cast;
      const barX = 212;
      const barW = 56;
      const barTop = bodyY + 48;
      const barH = 322;
      const cxBar = barX + barW / 2;
      app.text('按住按钮让绿带上升，松开让它下落', W / 2, bodyY + 20, { size: 15, weight: 600, color: C.inkSoft, align: 'center', baseline: 'middle' });
      app.panel(barX - 10, barTop - 10, barW + 20, barH + 20, { fill: '#d9eef2', border: C.border, radius: 16, line: 3, lift: 4 });
      // 内槽
      app.fillRoundRect(barX, barTop, barW, barH, 12, '#eef8fa');
      // 绿区
      const zh = modal.zoneH * barH;
      const gy = barTop + modal.greenPos * barH - zh / 2;
      app.fillRoundRect(barX - 4, gy, barW + 8, zh, 10, '#3f6b2e');
      app.fillRoundRect(barX, gy + 3, barW, zh - 6, 8, '#8cc084');
      app.fillRoundRect(barX + 8, gy + 6, barW - 16, Math.max(3, zh * 0.22), 5, 'rgba(255,255,255,0.38)');
      // 鱼标
      const fy = barTop + modal.fishPos * barH;
      ctx.fillStyle = 'rgba(184,74,50,0.2)';
      ctx.beginPath(); ctx.arc(cxBar, fy, 20, 0, Math.PI * 2); ctx.fill();
      drawFish(ctx, c2.fishId, cxBar, fy, { scale: 2.5 });
      // 左右说明
      const patDesc = { steady: '稳：小幅晃动', down: '沉：偏向下方', up: '浮：偏向上方', dash: '冲刺：突然加速变向' }[c2.pattern] || '';
      app.text(`鱼：${c2.rarity === 'legend' ? '传说' : c2.rarity === 'rare' ? '珍稀' : c2.rarity === 'uncommon' ? '稀有' : '普通'}`, 28, bodyY + 86, { size: 15, weight: 600, color: C.inkSoft, baseline: 'middle' });
      app.text(`手感：${patDesc}`, 28, bodyY + 112, { size: 14, weight: 500, color: C.inkSoft, baseline: 'middle' });
      app.text(`水深：${c2.depthName}`, 28, bodyY + 136, { size: 14, weight: 500, color: C.muted, baseline: 'middle' });
      app.text(modal.holding ? '收线中 ↑' : '松线中 ↓', W - 28, bodyY + 86, { size: 15, weight: 600, color: modal.holding ? C.green : C.muted, align: 'right', baseline: 'middle' });
      // 右侧进度（竖条）
      const pbarX = W - 38;
      const pbarY = barTop + 10;
      const pbarH = barH - 20;
      app.fillRoundRect(pbarX - 9, barTop, 18, barH, 9, 'rgba(58,42,30,0.15)');
      const ph2 = pbarH * modal.progress;
      app.fillRoundRect(pbarX - 6, pbarY + pbarH - ph2, 12, ph2, 6, modal.progress > 0.66 ? '#3f6b2e' : modal.progress > 0.33 ? '#b9782a' : '#B84A32');
      // 底部进度条
      app.progressBar(90, barTop + barH + 24, 300, 16, modal.progress, { fill: '#3f6b2e', bg: 'rgba(58,42,30,0.16)', border: C.border });
      app.pixel('收线进度', 90, barTop + barH + 58, { size: 13, color: C.muted, baseline: 'middle' });
      app.pixel(`${Math.round(modal.progress * 100)}%`, 390, barTop + barH + 58, { size: 13, color: C.muted, align: 'right', baseline: 'middle' });
      if (modal.missed) {
        app.text('已错过完美', 240, barTop + barH + 58, { size: 13, weight: 500, color: C.muted, baseline: 'middle' });
      } else {
        app.text('完美保持中 ✦', 240, barTop + barH + 58, { size: 13, weight: 600, color: '#3f6b2e', baseline: 'middle' });
      }
      app.button({
        x: 90, y: barTop + barH + 76, w: 300, h: 58, label: modal.holding ? '收线中…（松开下落）' : '按住收线（松开下落）',
        style: 'primary', size: 22, pressed: modal.holding, id: 'fishing:reel',
        onDown: () => { if (modal.phase === 'reel') modal.holding = true; },
        onUp: () => { modal.holding = false; },
      });
      // 整个条区域也可按住
      app.addHit('fishing:reelArea', barX - 20, barTop - 10, barW + 40, barH + 20, null, {
        sound: 'none',
        onDown: () => { if (modal.phase === 'reel') modal.holding = true; },
        onUp: () => { modal.holding = false; },
      });
      app.text('鱼在绿区里 → 进度上涨；离开绿区 → 进度回落；进度归零或鱼出绿区太久则脱钩。', W / 2, barTop + barH + 148, {
        size: 11.5, weight: 500, color: C.muted, align: 'center', baseline: 'middle',
      });
      return;
    }

    // ------------------------------ caught / gambled / fail ----------------------
    const fish = modal.cast ? FISH[modal.cast.fishId] : null;
    if (!fish) return;
    const panelY = bodyY + 8;
    const canCastAgain = baitTotal(s) > 0;
    if (modal.phase === 'caught' || modal.phase === 'gambled') {
      const caught = modal.caught || {};
      app.panel(30, panelY, 420, 218, { fill: '#e3f2f4', border: '#5A8f9a', radius: 16, line: 3, lift: 4, shadow: 'rgba(58,42,30,0.2)' });
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath(); ctx.arc(W / 2, panelY + 96, 64, 0, Math.PI * 2); ctx.fill();
      drawFish(ctx, modal.cast.fishId, W / 2, panelY + 96, { scale: 4.4 });
      const titleTxt = modal.phase === 'gambled' ? `钓到了！${fish.name}` : `钓到了！${fish.name}`;
      const tw = app.measurePixel(titleTxt, 24);
      app.pixel(titleTxt, W / 2 - 24, panelY + 174, { size: 24, color: C.ink, align: 'center', baseline: 'middle' });
      app.pill(W / 2 - 24 + tw / 2 + 8, panelY + 161, 48, 24, {
        fill: fish.rarity === 'common' ? '#d9e6ec' : fish.rarity === 'uncommon' ? '#d7ecd5' : fish.rarity === 'rare' ? '#ffe4bd' : '#efe0ff',
        text: fish.rarityLabel, color: '#4a3a2a', size: 13,
      });
      app.text(`单价 ${fish.sell} 金币 · 经验 +${caught.xp || 4}${caught.perfect ? ' · 完美收线 +4' : ''}${caught.first ? ` · 首次捕获 +${caught.firstBonus}` : ''}`, W / 2, panelY + 198, {
        size: 13, weight: 500, color: C.inkSoft, align: 'center', baseline: 'middle',
      });
      if (modal.phase === 'caught') {
        app.text('怎么处理这条鱼？加码只影响这一条（50% ×2 / 50% ×0.5），不押本金。', W / 2, panelY + 238, {
          size: 13.5, weight: 500, color: C.inkSoft, align: 'center', baseline: 'middle',
        });
        app.button({
          x: 40, y: panelY + 260, w: 195, h: 50, label: '收进仓库', style: 'secondary', size: 20,
          onClick: () => {
            A.resolveCatch(s, modal.cast.fishId, 'keep');
            app.handleResult({ ok: true });
            app.closeModal();
            app.toastMsg(`${fish.name}已经放进仓库`, 'success');
          },
        });
        app.button({
          x: 245, y: panelY + 260, w: 195, h: 50, label: `卖掉 +${fish.sell}`, style: 'light', size: 20,
          onClick: () => {
            const res = A.resolveCatch(s, modal.cast.fishId, 'sell');
            if (!app.handleResult(res)) return;
            app.sfx.play('coin');
            app.floatText(W / 2, panelY + 24, `+${res.gain} 金币`, { color: C.orange, size: 22 });
            app.closeModal();
            app.toastMsg(`卖掉了${fish.name}，+${res.gain} 金币`, 'success');
          },
        });
        app.button({
          x: 90, y: panelY + 322, w: 300, h: 54, label: '加码一搏 · 50% ×2 / 50% ×0.5', style: 'primary', size: 20,
          onClick: () => {
            const res = A.resolveCatch(s, modal.cast.fishId, 'gamble');
            if (!app.handleResult(res)) return;
            modal.gamble = res;
            modal.phase = 'gambled';
            if (res.mult >= 2) { app.sfx.play('win'); app.confetti(W / 2, panelY + 120, 32); } else app.sfx.play('lose');
          },
          id: 'fishing:gamble',
        });
        app.text('稳妥收下也是一种选择，不丢人。', W / 2, panelY + 398, { size: 13, weight: 500, color: C.muted, align: 'center', baseline: 'middle' });
      } else {
        const g = modal.gamble;
        const won = g && g.mult >= 2;
        app.fillRoundRect(50, panelY + 238, 380, 74, 14, won ? '#e3f1df' : '#f8ddd5');
        app.pixel(won ? `翻倍！+${g.gain} 金币` : `减半… +${g.gain} 金币`, W / 2, panelY + 264, { size: 24, color: won ? '#2f5b3a' : '#9c3a28', align: 'center', baseline: 'middle' });
        app.text(won ? `这条${fish.name}卖出 ${g.gain} 金币（原价 ${g.base}）` : `这条${fish.name}只卖了 ${g.gain} 金币（原价 ${g.base}）`, W / 2, panelY + 294, { size: 14, weight: 500, color: won ? '#3f6b2e' : '#9c3a28', align: 'center', baseline: 'middle' });
        app.button({ x: 140, y: panelY + 330, w: 200, h: 50, label: '见好就收', style: 'primary', size: 20, onClick: () => app.closeModal() });
        if (canCastAgain) {
          app.button({
            x: 120, y: panelY + 390, w: 240, h: 44, label: `再钓一杆（饵料 ${baitTotal(s)} 份）`, style: 'secondary', size: 17,
            onClick: () => { app.closeModal(); openFishing(app); },
          });
        } else {
          app.text('没有饵料了。回鱼塘做点饵料，马上就能继续钓。', W / 2, panelY + 404, { size: 13.5, weight: 500, color: C.muted, align: 'center', baseline: 'middle' });
        }
      }
      return;
    }

    // fail
    if (modal.phase === 'fail') {
      app.panel(40, panelY + 10, 400, 210, { fill: '#f3ead6', border: C.borderSoft, radius: 16, line: 3, lift: 4, shadow: 'rgba(58,42,30,0.18)' });
      drawFish(ctx, modal.cast.fishId, W / 2, panelY + 100, { scale: 4, alpha: 0.28 });
      app.pixel('鱼跑掉了……', W / 2, panelY + 172, { size: 24, color: C.inkSoft, align: 'center', baseline: 'middle' });
      app.text(modal.failReason || '没关系，饵料已消耗，下次手稳一点。', W / 2, panelY + 198, { size: 14, weight: 500, color: C.muted, align: 'center', baseline: 'middle' });
      if (canCastAgain) {
        app.button({
          x: 100, y: panelY + 244, w: 280, h: 52, label: `再来一杆（饵料 ${baitTotal(s)} 份）`, style: 'primary', size: 19,
          onClick: () => { app.closeModal(); openFishing(app); },
        });
      } else {
        app.text('没有饵料了。回鱼塘做点饵料，马上就能继续钓。', W / 2, panelY + 250, { size: 14, weight: 500, color: C.muted, align: 'center', baseline: 'middle' });
      }
      app.button({ x: 160, y: panelY + (canCastAgain ? 308 : 286), w: 160, h: 44, label: '回鱼塘', style: 'secondary', size: 17, onClick: () => app.closeModal() });
    }
  });
}
