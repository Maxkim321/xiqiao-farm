// ---------------------------------------------------------------------------
// 玩法面板：后山远征 / 棋牌室（鱼群转盘、鱼王大赛）/ 钓鱼小游戏
// 全部是内部体验版设计：押注只用游戏内金币，不涉及真实货币。
// ---------------------------------------------------------------------------
import { C, W, H } from './framework.js';
import { drawSprite, drawFish, fishOverride } from './sprites.js';
import * as A from '../core/actions.js';
import {
  GAME, CROPS, FISH, ITEMS, ENEMIES, REGIONS, COMPANIONS,
  WHEEL_SEGMENTS, WHEEL_META, RACE_FISH, BET_AMOUNTS, WEATHERS,
} from '../core/data.js';
import {
  getActiveCompanion, getNextUnpaidInstallment, pondSlots, getLevelInfo,
} from '../core/state.js';

const TAU = Math.PI * 2;

function fmt(n) {
  return String(n);
}

function achievementName(id) {
  return {
    first_bet: '初入棋牌室', wheel_king: '转出鱼王', longshot: '锦鲤奇迹', big_win: '单局大奖',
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
    title: '后山远征 · 归来',
    sub: `${r.regionName} · ${r.withBento ? '带了便当' : '空手出发'} · 剩余生命 ${r.hpLeft}/${r.hpMax}`,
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
        text: enc.won ? `胜利 · ${enc.rounds}回合` : '撤退',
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
    app.text(`金币 +${r.coins}${s.weather === 'windy' ? '（微风加成）' : ''}  ·  经验 +${r.xp}`, 32, Math.min(sy + 4, y + 118), {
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

// ------------------------------ 棋牌室 Hub ----------------------------------
export function drawCasino(app, modal) {
  const s = app.state;
  const c = s.casino;
  const today = c.todayDay === s.day ? c.todayNet || 0 : 0;
  const safeOn = s.settings.safeMode !== false;
  app.sheet(modal, { title: '村口棋牌室', sub: '老周：小赌怡情，别上头' }, (bodyY) => {
    let y = bodyY + 4;
    // 状态条
    app.panel(14, y, 452, 76, { fill: '#fff1d8', border: '#d3ad7d', radius: 14, line: 2, lift: 2, shadow: 'rgba(43,35,32,0.08)' });
    drawSprite(app.ctx, 'coin', 38, y + 26, { scale: 2 });
    app.text(`${s.coins}`, 54, y + 27, { size: 19, weight: 900, color: '#7a4a1a', baseline: 'middle' });
    app.text(`今日${today === 0 ? '持平' : today > 0 ? `净赢 +${today}` : `净输 ${today}`}`, 38, y + 54, {
      size: 11.5, weight: 700, color: today > 0 ? '#3f7a53' : today < 0 ? C.red : C.muted, baseline: 'middle',
    });
    app.button({
      x: 286, y: y + 20, w: 164, h: 36, label: safeOn ? '押注保护：开（≤50%）' : '押注保护：关（可押大）',
      style: safeOn ? 'green' : 'secondary', size: 11.5,
      onClick: () => {
        s.settings.safeMode = !safeOn;
        app.save();
        app.sfx.play('click');
        app.toastMsg(s.settings.safeMode ? '押注保护已开启' : '押注保护已关闭，请理性游戏', 'info');
      },
    });
    y += 88;

    // 鱼群转盘卡
    app.panel(14, y, 452, 146, { fill: C.cream, border: C.border, radius: 16, line: 2.5, lift: 4 });
    // 迷你转盘
    const wcx = 76;
    const wcy = y + 73;
    drawMiniWheel(app, wcx, wcy, 46);
    app.text('鱼群转盘', 138, y + 34, { size: 18, weight: 800, color: C.ink, baseline: 'middle' });
    app.text('20 格转盘 · 最高 ×8 鱼王', 138, y + 58, { size: 12, weight: 600, color: C.inkSoft, baseline: 'middle' });
    app.text('返还率 94.5% · 鱼王 5% 概率 · 小注也能玩', 138, y + 78, { size: 10.5, weight: 500, color: C.muted, baseline: 'middle' });
    app.button({
      x: 310, y: y + 94, w: 138, h: 40, label: '去转一把', style: 'primary', size: 14.5,
      onClick: () => {
        const m = { type: 'wheel' };
        app.openModal(m);
      },
    });
    y += 158;

    // 鱼王大赛卡
    app.panel(14, y, 452, 146, { fill: C.cream, border: C.border, radius: 16, line: 2.5, lift: 4 });
    // 迷你赛道
    app.fillRoundRect(28, y + 30, 96, 86, 13, '#dff0ec');
    drawFish(app.ctx, 'koi', 56, y + 58, { scale: 1.9 });
    drawFish(app.ctx, 'crucian', 94, y + 86, { scale: 1.9, flip: true });
    app.text('鱼王大赛', 138, y + 34, { size: 18, weight: 800, color: C.ink, baseline: 'middle' });
    app.text('5 条鱼赛跑 · 押冠军', 138, y + 58, { size: 12, weight: 600, color: C.inkSoft, baseline: 'middle' });
    app.text('小鲫鱼 ×2.4 ～ 锦鲤 ×13 · 大冷门更刺激', 138, y + 78, { size: 10.5, weight: 500, color: C.muted, baseline: 'middle' });
    app.button({
      x: 310, y: y + 94, w: 138, h: 40, label: '去看比赛', style: 'green', size: 14.5,
      onClick: () => app.openModal({ type: 'race' }),
    });
    y += 158;

    // 成就与说明
    app.panel(14, y, 452, 142, { fill: '#eef3e4', border: '#b8c9aa', radius: 14, line: 2, lift: 2, shadow: 'rgba(43,35,32,0.08)' });
    app.text('老周的规矩', 30, y + 22, { size: 12.5, weight: 800, color: '#3f6b4f', baseline: 'middle' });
    const rules = [
      '· 只用游戏内金币，不涉及真实货币，不能提现、不能交易。',
      '· 概率全部公开：转盘 94.5% 返还；赛鱼单注返还率约 91%。',
      '· 长期玩一定是小亏的，图个乐子，别把买种子的钱押进去。',
      '· 开「押注保护」时单注最多为余额的 50%。',
    ];
    rules.forEach((t, i) => {
      app.text(t, 30, y + 44 + i * 18, { size: 10.5, weight: 500, color: C.inkSoft, baseline: 'middle' });
    });
    const unlocked = c.achievements || [];
    app.text(`成就：${unlocked.length ? unlocked.map(achievementName).join(' · ') : '还没有解锁'}`, 30, y + 130, {
      size: 10.5, weight: 700, color: '#8a5a1c', baseline: 'middle',
    });
  });
}

function drawMiniWheel(app, cx, cy, R) {
  const ctx = app.ctx;
  ctx.fillStyle = '#5c4130';
  ctx.beginPath();
  ctx.arc(cx, cy, R + 4, 0, TAU);
  ctx.fill();
  const seg = TAU / WHEEL_SEGMENTS.length;
  for (let i = 0; i < WHEEL_SEGMENTS.length; i++) {
    const mult = WHEEL_SEGMENTS[i];
    const meta = WHEEL_META[String(mult)];
    const a0 = -Math.PI / 2 + i * seg + 0.2;
    const a1 = a0 + seg;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, R, a0, a1);
    ctx.closePath();
    ctx.fillStyle = meta.color;
    ctx.fill();
  }
  ctx.fillStyle = C.cream;
  ctx.beginPath();
  ctx.arc(cx, cy, R * 0.34, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = C.border;
  ctx.lineWidth = 2;
  ctx.stroke();
  // 指针
  ctx.fillStyle = C.gold;
  ctx.beginPath();
  ctx.moveTo(cx - 6, cy - R - 10);
  ctx.lineTo(cx + 6, cy - R - 10);
  ctx.lineTo(cx, cy - R + 3);
  ctx.closePath();
  ctx.fill();
}

// ------------------------------ 鱼群转盘 ------------------------------------
function ensureWheel(app, modal) {
  const s = app.state;
  if (modal.stake === undefined) {
    const opts = A.getBetOptions(s);
    modal.stake = opts.length ? opts[0] : 0;
    modal.phase = 'bet';
    modal.rot = 0.12;
    modal.result = null;
    modal.spinT = 0;
    modal.spinDur = 3.4;
    modal.spinFrom = 0;
    modal.spinTo = 0;
    modal._lastTickSound = 0;
  }
  const opts = A.getBetOptions(s);
  if (modal.phase !== 'spinning' && modal.stake !== 0 && !opts.includes(modal.stake)) {
    modal.stake = opts.length ? opts[0] : 0;
  }
}

export function updateWheel(app, modal, dt) {
  if (modal.phase !== 'spinning') return;
  modal.spinT += dt;
  const k = Math.min(1, modal.spinT / modal.spinDur);
  const eased = 1 - Math.pow(1 - k, 3);
  modal.rot = modal.spinFrom + (modal.spinTo - modal.spinFrom) * eased;
  // 经过格子时的 tick 音效（做了节流，避免爆音）
  const seg = TAU / WHEEL_SEGMENTS.length;
  const idxNow = Math.floor(modal.rot / seg);
  if (idxNow !== modal._lastIdx) {
    modal._lastIdx = idxNow;
    if (modal.spinT - (modal._lastTickSound || 0) > 0.055) {
      modal._lastTickSound = modal.spinT;
      app.sfx.play('tick');
    }
  }
  if (k >= 1) {
    modal.rot = ((modal.spinTo % TAU) + TAU) % TAU;
    modal.phase = 'result';
    const res = modal.result;
    if (res) {
      if (res.mult >= 2) {
        app.sfx.play('bigwin');
        app.confetti(W / 2, 300, 46);
      } else if (res.mult >= 1) app.sfx.play('win');
      else if (res.mult > 0) app.sfx.play('lose');
      else app.sfx.play('lose');
      for (const a of res.achievements || []) app.toastMsg(`成就解锁：${a}`, 'gold');
    }
  }
}

export function drawWheel(app, modal) {
  const s = app.state;
  ensureWheel(app, modal);
  const seg = TAU / WHEEL_SEGMENTS.length;
  app.sheet(modal, { title: '鱼群转盘', sub: '20 格 · 返还率 94.5% · 概率公示见下方' }, (bodyY) => {
    const ctx = app.ctx;
    const spinning = modal.phase === 'spinning';
    const hasResult = modal.result && (modal.phase === 'result');
    // 余额 / 今日
    const today = s.casino.todayDay === s.day ? s.casino.todayNet || 0 : 0;
    drawSprite(ctx, 'coin', 32, bodyY + 14, { scale: 1.7 });
    app.text(`${s.coins}`, 46, bodyY + 15, { size: 15, weight: 800, color: '#7a4a1a', baseline: 'middle' });
    app.text(`今日 ${today === 0 ? '持平' : today > 0 ? `+${today}` : `${today}`}`, 132, bodyY + 15, { size: 11.5, weight: 700, color: today > 0 ? '#3f7a53' : today < 0 ? C.red : C.muted, baseline: 'middle' });
    app.text(s.settings.safeMode !== false ? '押注保护：开' : '押注保护：关', W - 22, bodyY + 15, { size: 10.5, weight: 600, color: C.muted, align: 'right', baseline: 'middle' });

    // 转盘
    const cx = W / 2;
    const cy = bodyY + 196;
    const R = 128;
    // 底座阴影
    ctx.fillStyle = 'rgba(43,35,32,0.16)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + R - 10, R * 0.95, 16, 0, 0, TAU);
    ctx.fill();
    // 外圈
    ctx.fillStyle = '#5c4130';
    ctx.beginPath();
    ctx.arc(cx, cy, R + 10, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#fff1d8';
    ctx.beginPath();
    ctx.arc(cx, cy, R + 3, 0, TAU);
    ctx.fill();
    // 扇形
    for (let i = 0; i < WHEEL_SEGMENTS.length; i++) {
      const mult = WHEEL_SEGMENTS[i];
      const meta = WHEEL_META[String(mult)];
      const a0 = -Math.PI / 2 + i * seg + modal.rot;
      const a1 = a0 + seg;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, R, a0, a1);
      ctx.closePath();
      ctx.fillStyle = meta.color;
      ctx.fill();
      ctx.strokeStyle = 'rgba(43,35,32,0.22)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      // 标签
      const mid = a0 + seg / 2;
      const lr = R * 0.68;
      const lx = cx + Math.cos(mid) * lr;
      const ly = cy + Math.sin(mid) * lr;
      app.text(meta.short, lx, ly + 0.5, {
        size: mult === 8 ? 12 : 10.5, weight: 800, color: meta.ink, align: 'center', baseline: 'middle',
        stroke: mult <= 1 ? 'rgba(255,255,255,0.45)' : 'rgba(43,35,32,0.25)', strokeWidth: 2,
      });
    }
    // 中心轴
    ctx.fillStyle = '#5c4130';
    ctx.beginPath();
    ctx.arc(cx, cy, 34, 0, TAU);
    ctx.fill();
    ctx.fillStyle = C.cream;
    ctx.beginPath();
    ctx.arc(cx, cy, 29, 0, TAU);
    ctx.fill();
    drawFish(ctx, 'crucian', cx, cy, { scale: 2.2 });
    // 指针（顶部）
    ctx.fillStyle = '#5c4130';
    ctx.beginPath();
    ctx.moveTo(cx - 13, cy - R - 18);
    ctx.lineTo(cx + 13, cy - R - 18);
    ctx.lineTo(cx + 9, cy - R - 4);
    ctx.lineTo(cx, cy - R + 8);
    ctx.lineTo(cx - 9, cy - R - 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = C.gold;
    ctx.beginPath();
    ctx.moveTo(cx - 9, cy - R - 16);
    ctx.lineTo(cx + 9, cy - R - 16);
    ctx.lineTo(cx + 6, cy - R - 5);
    ctx.lineTo(cx, cy - R + 3);
    ctx.lineTo(cx - 6, cy - R - 5);
    ctx.closePath();
    ctx.fill();

    // 概率公示
    const oddsY = bodyY + 344;
    app.text('空网 10% · 小鱼(×0.2) 35% · 中鱼(×0.5) 25% · 大鱼(×1) 15% · 稀有(×2) 10% · 鱼王(×8) 5%', W / 2, oddsY, {
      size: 9.8, weight: 600, color: C.muted, align: 'center', baseline: 'middle',
    });

    // 结果条
    const resY = bodyY + 362;
    if (hasResult) {
      const res = modal.result;
      const meta = WHEEL_META[String(res.mult)];
      const netPositive = res.net > 0;
      const netZero = res.net === 0;
      const bg = netPositive ? '#eaf3e2' : netZero ? '#f3ecdf' : '#fbe6df';
      const fg = netPositive ? '#2f5b43' : netZero ? '#6b5746' : '#a8473d';
      app.fillRoundRect(40, resY, W - 80, 62, 14, bg);
      app.text(`${meta.label} ${meta.short}`, W / 2, resY + 22, { size: 17, weight: 900, color: fg, align: 'center', baseline: 'middle' });
      const detail = res.payout === 0
        ? `押 ${res.stake} → 空网，净亏 ${-res.net}`
        : `押 ${res.stake} → 返还 ${res.payout}（${netPositive ? '净赢 +' + res.net : netZero ? '正好回本' : '净亏 ' + (-res.net)}）`;
      app.text(detail, W / 2, resY + 45, { size: 11.5, weight: 700, color: fg, align: 'center', baseline: 'middle' });
    } else if (spinning) {
      app.fillRoundRect(40, resY, W - 80, 62, 14, '#f3ecdf');
      app.text('转盘转动中……', W / 2, resY + 32, { size: 14, weight: 800, color: C.muted, align: 'center', baseline: 'middle' });
    } else {
      app.fillRoundRect(40, resY, W - 80, 62, 14, '#f3ecdf');
      app.text('选好押注，点下面的按钮开转', W / 2, resY + 32, { size: 12.5, weight: 600, color: C.muted, align: 'center', baseline: 'middle' });
    }

    // 押注档位
    const opts = A.getBetOptions(s);
    const chipsY = bodyY + 440;
    if (opts.length) {
      const bw = 96;
      const gap = 8;
      const total = opts.length * bw + (opts.length - 1) * gap;
      const x0 = (W - total) / 2;
      opts.forEach((amt, i) => {
        const bx = x0 + i * (bw + gap);
        app.button({
          x: bx, y: chipsY, w: bw, h: 40, label: `押 ${amt}`,
          style: modal.stake === amt ? 'primary' : 'secondary', size: 14.5, disabled: spinning,
          onClick: () => {
            modal.stake = amt;
            if (modal.phase === 'result') modal.phase = 'bet';
            app.sfx.play('click');
          },
        });
      });
    } else {
      app.text('金币不足 10，或超出押注保护上限（可在棋牌室关闭保护）。', W / 2, chipsY + 20, {
        size: 12, weight: 600, color: C.red, align: 'center', baseline: 'middle',
      });
    }

    // 旋转按钮
    const btnY = bodyY + 496;
    const canSpin = !spinning && opts.includes(modal.stake) && modal.stake > 0;
    app.button({
      x: 90, y: btnY, w: 300, h: 50,
      label: spinning ? '转动中……' : modal.phase === 'result' ? `再转一次（押 ${modal.stake}）` : `转起来（押 ${modal.stake}）`,
      style: 'primary', size: 17, disabled: !canSpin,
      onClick: () => {
        if (spinning) return;
        const res = A.spinWheel(s, modal.stake);
        if (!app.handleResult(res)) return;
        modal.result = res;
        modal.phase = 'spinning';
        modal.spinT = 0;
        modal.spinFrom = modal.rot;
        const base = ((modal.rot % TAU) + TAU) % TAU;
        const delta = (((-(res.idx + 0.5) * seg - base) % TAU) + TAU) % TAU;
        modal.spinTo = modal.rot + TAU * 5 + delta;
        modal._lastIdx = Math.floor(modal.rot / seg);
        modal._lastTickSound = -1;
        app.sfx.play('click');
      },
      id: 'wheel:spin',
    });
    app.text('不中奖也别上头：每把都是独立随机，上一把输了不会让下一把更容易中。', W / 2, btnY + 68, {
      size: 10, weight: 500, color: C.muted, align: 'center', baseline: 'middle',
    });
  });
}

// ------------------------------ 鱼王大赛 ------------------------------------
function ensureRace(app, modal) {
  const s = app.state;
  if (modal.stake === undefined) {
    const opts = A.getBetOptions(s);
    modal.stake = opts.length ? opts[0] : 0;
    modal.pickId = null;
    modal.phase = 'bet'; // bet | racing | result
    modal.raceT = 0;
    modal.raceDur = 5.2;
    modal.result = null;
    modal.racers = null;
  }
  const opts = A.getBetOptions(s);
  if (modal.phase !== 'racing' && modal.stake !== 0 && !opts.includes(modal.stake)) {
    modal.stake = opts.length ? opts[0] : 0;
  }
}

export function updateRace(app, modal, dt) {
  if (modal.phase !== 'racing') return;
  modal.raceT += dt;
  // 途中 tick 声
  const t = modal.raceT / modal.raceDur;
  const step = Math.floor(t * 10);
  if (step !== modal._lastStep) {
    modal._lastStep = step;
    if (t < 0.85) app.sfx.play('tick');
  }
  if (modal.raceT >= modal.raceDur) {
    modal.phase = 'result';
    const res = modal.result;
    if (res) {
      if (res.net > 0) {
        app.sfx.play(res.mult >= 5 ? 'bigwin' : 'win');
        app.confetti(W / 2, 300, res.mult >= 5 ? 50 : 30);
      } else {
        app.sfx.play('lose');
      }
      for (const a of res.achievements || []) app.toastMsg(`成就解锁：${a}`, 'gold');
    }
  }
}

function racePositions(modal) {
  const map = {};
  const t = Math.min(1, modal.raceT / modal.raceDur);
  for (const r of modal.racers || []) {
    const raw = Math.min(1, t / r.fin);
    // ease slightly + wobble
    const ease = 1 - Math.pow(1 - raw, 1.35);
    const wob = r.id === modal.result?.winnerId ? 0.012 * Math.sin(t * 18 + r.phase) * (1 - t) : 0.028 * Math.sin(t * 14 * r.wob + r.phase) * (1 - t);
    let p = ease + wob;
    // 让选手名次在最后一段保持：加权保证
    p = Math.max(0, Math.min(1, p));
    map[r.id] = p;
  }
  return map;
}

function startRace(app, modal) {
  const s = app.state;
  const res = A.raceBet(s, modal.stake, modal.pickId);
  if (!app.handleResult(res)) return;
  modal.result = res;
  modal.phase = 'racing';
  modal.raceT = 0;
  modal._lastStep = -1;
  modal.racers = RACE_FISH.map((f, i) => {
    const winner = f.id === res.winnerId;
    const fin = winner ? 0.9 : 0.94 + ((i * 0.37 + (f.id.charCodeAt(0) % 5) * 0.02) % 1) * 0.06;
    return { id: f.id, fin, wob: 1.2 + (i % 3) * 0.35, phase: i * 1.3 };
  });
  app.sfx.play('jump');
}

export function drawRace(app, modal) {
  const s = app.state;
  ensureRace(app, modal);
  const racing = modal.phase === 'racing';
  app.sheet(modal, { title: '鱼王大赛', sub: '5 条鱼赛跑 · 押中冠军按倍率返金币' }, (bodyY) => {
    const ctx = app.ctx;
    // 顶部余额
    const today = s.casino.todayDay === s.day ? s.casino.todayNet || 0 : 0;
    drawSprite(ctx, 'coin', 32, bodyY + 12, { scale: 1.7 });
    app.text(`${s.coins}`, 46, bodyY + 13, { size: 15, weight: 800, color: '#7a4a1a', baseline: 'middle' });
    app.text(`今日 ${today === 0 ? '持平' : today > 0 ? `+${today}` : `${today}`}`, 132, bodyY + 13, { size: 11.5, weight: 700, color: today > 0 ? '#3f7a53' : today < 0 ? C.red : C.muted, baseline: 'middle' });
    app.text(modal.pickId ? `押：${RACE_FISH.find((f) => f.id === modal.pickId)?.name}` : '还没选鱼', W - 22, bodyY + 13, { size: 11, weight: 700, color: C.inkSoft, align: 'right', baseline: 'middle' });

    // 赛道
    const laneX = 18;
    const laneW = 444;
    const laneH = 50;
    const laneGap = 6;
    const lanesY = bodyY + 28;
    const positions = modal.racers ? racePositions(modal) : {};
    RACE_FISH.forEach((f, i) => {
      const ly = lanesY + i * (laneH + laneGap);
      const picked = modal.pickId === f.id;
      app.fillRoundRect(laneX, ly, laneW, laneH, 12, picked ? '#fff1d8' : i % 2 === 0 ? '#e3f1ee' : '#edf6f3');
      if (picked) app.strokeRoundRect(laneX, ly, laneW, laneH, 12, C.orangeDark, 2.5);
      // 水纹
      ctx.strokeStyle = 'rgba(116,188,199,0.35)';
      ctx.lineWidth = 1.5;
      const wy = ly + laneH - 12;
      ctx.beginPath();
      ctx.moveTo(laneX + 60, wy);
      ctx.quadraticCurveTo(laneX + 70, wy - 4, laneX + 80, wy);
      ctx.quadraticCurveTo(laneX + 90, wy + 4, laneX + 100, wy);
      ctx.stroke();
      // 起点/终点
      ctx.fillStyle = 'rgba(43,35,32,0.14)';
      ctx.fillRect(laneX + 58, ly + 8, 2, laneH - 16);
      // 终点格子旗
      for (let r = 0; r < 5; r++) {
        ctx.fillStyle = r % 2 === 0 ? '#3a4a5a' : '#fff7e8';
        ctx.fillRect(laneX + laneW - 18, ly + 8 + r * 7, 7, 7);
        ctx.fillStyle = r % 2 === 0 ? '#fff7e8' : '#3a4a5a';
        ctx.fillRect(laneX + laneW - 11, ly + 8 + r * 7, 7, 7);
      }
      // 鱼位置
      let p = 0;
      if (racing || modal.phase === 'result') {
        p = positions[f.id] ?? 0;
      } else if (picked) {
        p = 0.06 + 0.02 * Math.sin(app.t * 3 + i); // 选中的鱼在起点待命
      }
      const fx = laneX + 78 + p * (laneW - 150);
      const fy = ly + laneH / 2 - 2;
      drawFish(ctx, f.id, fx, fy, { scale: 2.3 });
      // 名字与倍率
      app.text(f.name, laneX + laneW - 26, ly + 14, { size: 10, weight: 800, color: C.inkSoft, align: 'right', baseline: 'middle' });
      app.text(`×${f.mult}`, laneX + 8, ly + 14, { size: 10, weight: 800, color: picked ? '#a85a1c' : C.muted, baseline: 'middle' });
    });
    const lanesBottom = lanesY + 5 * (laneH + laneGap);

    // 选鱼卡
    const cardsY = lanesBottom + 8;
    const cw = 84;
    const cgap = 5;
    const cx0 = (W - (5 * cw + 4 * cgap)) / 2;
    RACE_FISH.forEach((f, i) => {
      const x = cx0 + i * (cw + cgap);
      const picked = modal.pickId === f.id;
      app.panel(x, cardsY, cw, 88, { fill: picked ? '#fff1d8' : C.cream, border: picked ? C.orangeDark : C.borderSoft, radius: 12, line: picked ? 2.5 : 2, lift: 2, shadow: 'rgba(43,35,32,0.08)' });
      drawFish(ctx, f.id, x + cw / 2, cardsY + 26, { scale: 1.8 });
      app.text(f.name, x + cw / 2, cardsY + 50, { size: 11, weight: 800, color: C.ink, align: 'center', baseline: 'middle' });
      app.text(`×${f.mult}`, x + cw / 2, cardsY + 66, { size: 11.5, weight: 900, color: '#8a5a1c', align: 'center', baseline: 'middle' });
      app.text(`${Math.round(f.prob * 100)}%`, x + cw / 2, cardsY + 80, { size: 9, weight: 600, color: C.muted, align: 'center', baseline: 'middle' });
      if (picked) {
        ctx.fillStyle = C.orange;
        ctx.beginPath();
        ctx.moveTo(x + cw / 2 - 6, cardsY - 4);
        ctx.lineTo(x + cw / 2 + 6, cardsY - 4);
        ctx.lineTo(x + cw / 2, cardsY + 4);
        ctx.closePath();
        ctx.fill();
      }
      if (!racing) {
        app.addHit(`race:pick:${f.id}`, x, cardsY, cw, 88, () => {
          modal.pickId = f.id;
          if (modal.phase === 'result') modal.phase = 'bet';
          app.sfx.play('click');
        }, {});
      }
    });

    // 押注档位
    const opts = A.getBetOptions(s);
    const chipsY = cardsY + 96;
    if (opts.length) {
      const bw = 92;
      const gap = 8;
      const total = opts.length * bw + (opts.length - 1) * gap;
      const x0 = (W - total) / 2;
      opts.forEach((amt, i) => {
        const bx = x0 + i * (bw + gap);
        app.button({
          x: bx, y: chipsY, w: bw, h: 36, label: `押 ${amt}`,
          style: modal.stake === amt ? 'primary' : 'secondary', size: 13.5, disabled: racing,
          onClick: () => {
            modal.stake = amt;
            if (modal.phase === 'result') modal.phase = 'bet';
            app.sfx.play('click');
          },
        });
      });
    } else {
      app.text('金币不足 10 或超出押注保护上限', W / 2, chipsY + 18, { size: 12, weight: 700, color: C.red, align: 'center', baseline: 'middle' });
    }

    // 开赛按钮
    const btnY = chipsY + 44;
    const pick = RACE_FISH.find((f) => f.id === modal.pickId);
    const canStart = !racing && pick && opts.includes(modal.stake) && modal.stake > 0;
    app.button({
      x: 80, y: btnY, w: 320, h: 44,
      label: racing ? '鱼在跑……' : pick ? `开赛！（押 ${modal.stake} 在 ${pick.name} 身上）` : '先选一条看好的鱼',
      style: 'primary', size: 14.5, disabled: !canStart,
      onClick: () => startRace(app, modal),
      id: 'race:start',
    });

    // 结果/提示
    const infoY = btnY + 52;
    if (modal.phase === 'result' && modal.result) {
      const res = modal.result;
      const won = res.net > 0;
      const winFish = RACE_FISH.find((f) => f.id === res.winnerId);
      const pickFish = RACE_FISH.find((f) => f.id === res.pickId);
      const bg = won ? '#eaf3e2' : '#fbe6df';
      const fg = won ? '#2f5b43' : '#a8473d';
      app.fillRoundRect(30, infoY, W - 60, 50, 13, bg);
      app.text(
        won ? `${winFish.name}夺冠！押 ${res.stake} ×${res.mult} → 返还 ${res.payout}（净赢 +${res.net}）`
          : `${winFish.name}先到终点 · 你押的${pickFish.name}没跑赢（-${res.stake}）`,
        W / 2, infoY + 18, { size: 12.5, weight: 800, color: fg, align: 'center', baseline: 'middle' }
      );
      app.text('概率公示直接写在每张鱼卡下方；每局独立随机，长期返还率约 91%。', W / 2, infoY + 37, { size: 9.5, weight: 500, color: fg, align: 'center', baseline: 'middle' });
    } else {
      app.text('每条鱼的中奖概率和倍率都写在卡片上；每局独立随机，长期返还率约 91%。', W / 2, infoY + 16, {
        size: 10, weight: 500, color: C.muted, align: 'center', baseline: 'middle',
      });
    }
  });
}

// ------------------------------ 钓鱼小游戏 ----------------------------------
export function openFishing(app) {
  const s = app.state;
  const res = A.beginFishing(s);
  if (!res.ok) {
    app.toastMsg(res.msg, 'error');
    app.sfx.play('error');
    return;
  }
  const zoneWidth = Math.max(8, res.zone * 100);
  const zoneStart = 20 + Math.random() * Math.max(2, 80 - zoneWidth - 20);
  const modal = {
    type: 'fishing',
    fishId: res.fishId,
    zoneStart,
    zoneEnd: zoneStart + zoneWidth,
    speed: res.speed,
    pointer: Math.random() * 80,
    dir: Math.random() < 0.5 ? 1 : -1,
    hits: 0,
    attemptsUsed: 0,
    phase: 'aim', // aim | pause | caught | gambled | fail
    pauseT: 0,
    lastHit: null,
    caught: null,
    gamble: null,
    castsLeft: res.castsLeft,
  };
  app.openModal(modal);
  app.sfx.play('water');
}

function stopFishing(app, modal) {
  if (modal.phase !== 'aim') return;
  const hit = modal.pointer >= modal.zoneStart && modal.pointer <= modal.zoneEnd;
  modal.attemptsUsed += 1;
  if (hit) modal.hits += 1;
  modal.lastHit = hit;
  modal.phase = 'pause';
  modal.pauseT = 0.7;
  app.sfx.play(hit ? 'coin' : 'error');
  if (hit) app.burst(W / 2 + 34, 330, '#8cc084', 8, { up: 20, speed: 60 });
}

export function updateFishing(app, modal, dt) {
  if (modal.phase === 'aim') {
    modal.pointer += modal.dir * modal.speed * dt;
    if (modal.pointer >= 100) { modal.pointer = 100; modal.dir = -1; }
    if (modal.pointer <= 0) { modal.pointer = 0; modal.dir = 1; }
    return;
  }
  if (modal.phase === 'pause') {
    modal.pauseT -= dt;
    if (modal.pauseT <= 0) {
      if (modal.hits >= 2) {
        const res = A.completeFishing(app.state, modal.fishId);
        if (res.ok) {
          app.handleResult(res, { silentError: true });
          modal.caught = res;
        }
        modal.phase = 'caught';
        app.sfx.play('win');
        app.confetti(W / 2, 280, 28);
      } else if (modal.attemptsUsed >= 3) {
        modal.phase = 'fail';
        app.sfx.play('lose');
      } else {
        modal.phase = 'aim';
        modal.pointer = 0;
        modal.dir = 1;
      }
    }
  }
}

export function drawFishing(app, modal) {
  const s = app.state;
  const fish = FISH[modal.fishId];
  const castsLeftLive = GAME.dailyFishCasts - s.daily.fishCasts;
  const canCastAgain = castsLeftLive > 0 && (s.pond.feeds || 0) > 0;
  app.sheet(modal, {
    title: '溪边钓鱼',
    sub: `消耗 1 份饵料 · 今天还剩 ${modal.castsLeft} 次机会 · 当前饵料 ${s.pond.feeds || 0}`,
  }, (bodyY) => {
    const ctx = app.ctx;
    const cx = W / 2;
    if (modal.phase === 'aim' || modal.phase === 'pause') {
      // 说明
      app.text('有鱼咬钩了！看准绿色区域，点「停！」', cx, bodyY + 16, { size: 13.5, weight: 800, color: C.ink, align: 'center', baseline: 'middle' });
      // 机会点
      for (let i = 0; i < 3; i++) {
        let fill = '#e3d5bd';
        if (i < modal.attemptsUsed) {
          // 判断这一次是命中还是失误：用 lastHit 只对最后一次准确，其余只显示已用
          fill = i === modal.attemptsUsed - 1 ? (modal.lastHit ? '#8cc084' : '#ef8a80') : (modal.hits > i && modal.attemptsUsed <= modal.hits ? '#8cc084' : '#b8c9aa');
        }
        if (i < modal.hits) fill = '#8cc084';
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.arc(cx - 26 + i * 26, bodyY + 40, 8, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = 'rgba(43,35,32,0.25)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      app.text('3 次机会命中 2 次', 262, bodyY + 40, { size: 10.5, weight: 600, color: C.muted, baseline: 'middle' });

      // 水面背景
      app.panel(14, bodyY + 58, 452, 356, { fill: '#d9eef2', border: '#8dbcc7', radius: 18, line: 2, lift: 2, shadow: 'rgba(43,35,32,0.08)' });
      // 水波
      for (let i = 0; i < 3; i++) {
        const k = (app.t * 0.25 + i * 0.33) % 1;
        ctx.strokeStyle = `rgba(255,255,255,${0.5 * (1 - k)})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(cx - 110 + i * 90, bodyY + 90 + Math.sin(app.t * 1.5 + i) * 6, 28, 8, 0, 0, TAU);
        ctx.stroke();
      }
      // 鱼影
      const fishX = cx + Math.sin(app.t * 1.1) * 8;
      drawFish(ctx, modal.fishId, fishX + 118, bodyY + 86 + Math.cos(app.t * 1.7) * 4, { scale: 2.2, flip: true, alpha: 0.85 });
      app.text('鱼影在水下晃动……', 330, bodyY + 120, { size: 10, weight: 600, color: 'rgba(47,91,102,0.65)', align: 'center', baseline: 'middle' });

      // 竖条
      const barX = cx - 24;
      const barY = bodyY + 84;
      const barW = 48;
      const barH = 300;
      app.fillRoundRect(barX - 3, barY - 3, barW + 6, barH + 6, 15, '#5c4130');
      app.fillRoundRect(barX, barY, barW, barH, 12, '#fff7e8');
      // 绿色区
      const zy0 = barY + barH * (modal.zoneStart / 100);
      const zy1 = barY + barH * (modal.zoneEnd / 100);
      app.fillRoundRect(barX + 4, zy0, barW - 8, zy1 - zy0, 8, '#8cc084');
      app.fillRoundRect(barX + 8, zy0 + 4, barW - 16, Math.max(4, (zy1 - zy0) * 0.3), 6, 'rgba(255,255,255,0.3)');
      app.text('绿区', barX + barW / 2, (zy0 + zy1) / 2, { size: 10, weight: 800, color: '#224a2c', align: 'center', baseline: 'middle' });
      // 刻度
      for (let i = 1; i < 5; i++) {
        ctx.fillStyle = 'rgba(43,35,32,0.12)';
        ctx.fillRect(barX + barW - 10, barY + (barH * i) / 5, 7, 1.5);
      }
      // 指针
      const py = barY + barH * (modal.pointer / 100);
      ctx.fillStyle = 'rgba(232,103,90,0.25)';
      ctx.fillRect(barX, py - 5, barW, 10);
      ctx.fillStyle = C.red;
      ctx.fillRect(barX - 2, py - 2, barW + 4, 4);
      ctx.fillStyle = C.cream;
      ctx.fillRect(barX + 4, py - 1, barW - 8, 2);
      // 指针三角
      ctx.fillStyle = C.red;
      ctx.beginPath();
      ctx.moveTo(barX + barW + 6, py);
      ctx.lineTo(barX + barW + 17, py - 7);
      ctx.lineTo(barX + barW + 17, py + 7);
      ctx.closePath();
      ctx.fill();
      // 左右说明
      app.text('指针上下移动', barX - 62, barY + barH / 2 + 8, { size: 10, weight: 600, color: C.muted, align: 'center', baseline: 'middle' });
      app.text('点「停！」', barX - 62, barY + barH / 2 + 26, { size: 11, weight: 800, color: C.red, align: 'center', baseline: 'middle' });

      // 暂停时的反馈
      if (modal.phase === 'pause') {
        const hit = modal.lastHit;
        app.fillRoundRect(cx - 72, bodyY + 150, 144, 44, 16, hit ? 'rgba(63,107,79,0.92)' : 'rgba(168,71,61,0.92)');
        app.text(hit ? '命中！' : '差一点…', cx, bodyY + 172, { size: 20, weight: 900, color: C.cream, align: 'center', baseline: 'middle' });
      }

      // 停按钮
      app.button({
        x: 130, y: bodyY + 430, w: 220, h: 54, label: modal.phase === 'pause' ? '……' : '停！', style: 'primary', size: 22,
        disabled: modal.phase === 'pause',
        onClick: () => stopFishing(app, modal),
        id: 'fishing:stop',
      });
      // 整个竖条区域也可点击
      if (modal.phase === 'aim') {
        app.addHit('fishing:barTap', barX - 10, barY - 10, barW + 30, barH + 20, () => stopFishing(app, modal), {});
      }
      app.text('失败只是鱼跑掉，不扣金币；饵料已经用掉了，下次再来。', cx, bodyY + 502, { size: 10.5, weight: 500, color: C.muted, align: 'center', baseline: 'middle' });
      return;
    }

    // ------------------------------ 已钓起 / 加码结果 / 失败 --------------------
    const panelY = bodyY + 10;
    if (modal.phase === 'caught' || modal.phase === 'gambled') {
      const caught = modal.caught || {};
      app.panel(30, panelY, 420, 214, { fill: '#e6f2f4', border: '#8dbcc7', radius: 20, line: 2.5, lift: 3, shadow: 'rgba(43,35,32,0.10)' });
      // 光晕
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath();
      ctx.arc(cx, panelY + 96, 62, 0, TAU);
      ctx.fill();
      drawFish(ctx, modal.fishId, cx, panelY + 96, { scale: 4.6 });
      const titleTxt = `钓到了！${fish.name}`;
      const titleW = app.measure(titleTxt, 18, 900);
      app.text(titleTxt, cx - 26, panelY + 168, { size: 18, weight: 900, color: C.ink, align: 'center', baseline: 'middle' });
      app.pill(cx - 26 + titleW / 2 + 8, panelY + 157, 44, 20, {
        fill: fish.rarity === 'common' ? '#d9e6ec' : fish.rarity === 'uncommon' ? '#d7ecd5' : fish.rarity === 'rare' ? '#ffe4bd' : '#efe0ff',
        text: fish.rarityLabel, color: '#4a3a2a', size: 10,
      });
      app.text(`单价 ${fish.sell} 金币 · 经验 +${caught.xp || Math.round(fish.sell * 0.12) + 2}${caught.first ? ` · 首次捕获 +${caught.firstBonus} 金币` : ''}`, cx, panelY + 192, {
        size: 10.5, weight: 600, color: C.inkSoft, align: 'center', baseline: 'middle',
      });

      if (modal.phase === 'caught') {
        app.paragraph('怎么处理这条鱼？加码只影响这一条，不押本金：50% 翻倍，50% 减半。', 40, panelY + 238, 400, {
          size: 12, weight: 500, color: C.inkSoft, lineHeight: 20,
        });
        app.button({
          x: 40, y: panelY + 282, w: 195, h: 46, label: '收进仓库', style: 'secondary', size: 15,
          onClick: () => {
            A.resolveCatch(s, modal.fishId, 'keep');
            app.handleResult({ ok: true });
            app.closeModal();
            app.toastMsg(`${fish.name}已经放进仓库`, 'success');
          },
        });
        app.button({
          x: 245, y: panelY + 282, w: 195, h: 46, label: `卖掉 +${fish.sell} 金币`, style: 'light', size: 15,
          onClick: () => {
            const res = A.resolveCatch(s, modal.fishId, 'sell');
            if (!app.handleResult(res)) return;
            app.sfx.play('coin');
            app.floatText(cx, panelY + 30, `+${res.gain} 金币`, { color: C.gold, size: 20 });
            app.closeModal();
            app.toastMsg(`卖掉了${fish.name}，+${res.gain} 金币`, 'success');
          },
        });
        app.button({
          x: 100, y: panelY + 338, w: 280, h: 48, label: '加码一搏 · 50% ×2 / 50% ×0.5', style: 'primary', size: 15,
          onClick: () => {
            const res = A.resolveCatch(s, modal.fishId, 'gamble');
            if (!app.handleResult(res)) return;
            modal.gamble = res;
            modal.phase = 'gambled';
            if (res.mult >= 2) { app.sfx.play('win'); app.confetti(cx, panelY + 120, 32); } else app.sfx.play('lose');
          },
          id: 'fishing:gamble',
        });
        app.text('稳妥收下也是一种选择，不丢人。', cx, panelY + 408, { size: 11, weight: 500, color: C.muted, align: 'center', baseline: 'middle' });
      } else {
        const g = modal.gamble;
        const won = g && g.mult >= 2;
        app.fillRoundRect(50, panelY + 238, 380, 70, 16, won ? '#eaf3e2' : '#fbe6df');
        app.text(won ? `翻倍！+${g.gain} 金币` : `减半… +${g.gain} 金币`, cx, panelY + 262, {
          size: 20, weight: 900, color: won ? '#2f5b43' : '#a8473d', align: 'center', baseline: 'middle',
        });
        app.text(won ? `这条${fish.name}卖出了 ${g.gain} 金币（原价 ${g.base}）` : `这条${fish.name}只卖了 ${g.gain} 金币（原价 ${g.base}）`, cx, panelY + 290, {
          size: 11.5, weight: 600, color: won ? '#3f6b4f' : '#a8473d', align: 'center', baseline: 'middle',
        });
        app.button({
          x: 140, y: panelY + 326, w: 200, h: 46, label: '见好就收', style: 'primary', size: 15,
          onClick: () => app.closeModal(),
        });
        if (canCastAgain) {
          app.button({
            x: 150, y: panelY + 382, w: 180, h: 40, label: `再钓一杆（剩 ${castsLeftLive} 次）`, style: 'secondary', size: 13.5,
            onClick: () => { app.closeModal(); openFishing(app); },
          });
        } else {
          app.text('今天钓累了，或者饵料不够了。回鱼塘做点饵料，明天再来。', cx, panelY + 396, { size: 11, weight: 600, color: C.muted, align: 'center', baseline: 'middle' });
        }
      }
      return;
    }

    // 失败
    if (modal.phase === 'fail') {
      app.panel(40, panelY + 10, 400, 200, { fill: '#f3ecdf', border: C.borderSoft, radius: 20, line: 2.5, lift: 3, shadow: 'rgba(43,35,32,0.08)' });
      drawFish(ctx, modal.fishId, cx, panelY + 96, { scale: 4, alpha: 0.28 });
      app.text('鱼跑掉了……', cx, panelY + 168, { size: 19, weight: 900, color: C.inkSoft, align: 'center', baseline: 'middle' });
      app.text('没关系，饵料已消耗，下次手稳一点。', cx, panelY + 192, { size: 11.5, weight: 500, color: C.muted, align: 'center', baseline: 'middle' });
      if (canCastAgain) {
        app.button({
          x: 110, y: panelY + 240, w: 260, h: 48, label: `再来一杆（剩 ${castsLeftLive} 次）`, style: 'primary', size: 15.5,
          onClick: () => { app.closeModal(); openFishing(app); },
        });
      } else {
        app.text(castsLeftLive <= 0 ? '今天钓累了，明天再来。' : '没有饵料了，回鱼塘用 2 份作物做饵料。', cx, panelY + 258, {
          size: 12, weight: 600, color: C.muted, align: 'center', baseline: 'middle',
        });
      }
      app.button({
        x: 160, y: panelY + (canCastAgain ? 300 : 286), w: 160, h: 42, label: '回鱼塘', style: 'secondary', size: 14,
        onClick: () => app.closeModal(),
      });
    }
  });
}
