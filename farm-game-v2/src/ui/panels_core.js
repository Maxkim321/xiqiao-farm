// ---------------------------------------------------------------------------
// 核心面板：引导 / 选种 / 扩建 / 鱼塘 / 鱼苗 / 物品 / 银行 / 图鉴 / 设置 / 过夜 / 还款 / 结算
// ---------------------------------------------------------------------------
import { C, W, H } from './framework.js';
import * as Kit from '../../ui-kit/src/index.js';
import { drawSprite, drawFish, fishOverride } from './sprites.js';
import * as A from '../core/actions.js';
import {
  GAME, CROPS, FISH, ITEMS, MATERIALS, ENEMIES, COMPANIONS, LEVELS, PRODUCTS, RECIPES,
  DAILY_TASKS, SIGN_IN_REWARDS, WEATHERS, LOAN_PRODUCTS, STORY, KIND_LABEL,
  SOLAR_TERMS, VILLAGE_REP, BAITS, BAIT_CRAFT, solarTermForDay, FAMILY_LABEL,
  TOOLS, VEHICLES, VEHICLE_ORDER, ESTATE_TIERS, DESTINATIONS,
  RIVER_NETS, ELECTRO, CHANGELOG, NOTICE,
} from '../core/data.js';
import {
  getLevelInfo, getWeather, getNextUnpaidInstallment, getDueToday, getTotalDebt,
  pondSlots, getActiveCompanion, isPaddyPlot, getSolarTerm, villageTitle, weatherForDay,
  generateDeliveriesFor, estateInfo, getActiveVehicle, deliveryCarry,
} from '../core/state.js';
import { openFishing } from './panels_play.js';
import * as NetCore from '../core/nets.js';
import { track } from '../core/telemetry.js';
import { getPlotRect, canStand } from './world.js';

function fmt(n) {
  return String(n);
}

// ------------------------------ 引导 / 确认 ---------------------------------
export function drawIntro(app, modal) {
  const s = app.state;
  app.sheet(modal, { title: '回村第一天', sub: '溪桥村 · 爷爷留下的田和鱼塘' }, (bodyY, bodyH) => {
    let y = bodyY + 10;
    const story = STORY[s.mode] || STORY.challenge;
    // 故事卡
    app.panel(16, y, 448, 154, { fill: '#fff1d8', border: C.borderSoft, radius: 16, line: 2, lift: 2, shadow: 'rgba(43,35,32,0.08)' });
    let sy = y + 16;
    for (const line of story) {
      sy += app.paragraph(line, 32, sy, 416, { size: 13.5, weight: 500, color: C.inkSoft, lineHeight: 21 }) + 2;
    }
    y += 168;

    // 你拥有什么
    app.text('你的小农场', 20, y + 10, { size: 16, weight: 800, color: C.ink, baseline: 'middle' });
    y += 24;
    app.panel(16, y, 448, 100, { fill: C.cream, border: C.borderSoft, radius: 16, line: 2, lift: 2, shadow: 'rgba(43,35,32,0.08)' });
    const perks = [
      ['crop_radish', '6 块地（可扩到 12 块）'],
      ['fish_crucian', '鱼塘 2 槽（升级扩容）'],
      ['enemy_slime', '后山远征 · 小萝卜精'],
    ];
    perks.forEach(([spriteOrFish, text], i) => {
      const px = 34 + (i % 2) * 0; // vertical list
      const py = y + 22 + i * 26;
      if (spriteOrFish.startsWith('fish_')) drawFish(app.ctx, spriteOrFish.slice(5), 42, py, { scale: 1.3, anchor: 'center' });
      else drawSprite(app.ctx, spriteOrFish, 42, py, { scale: 1.2, anchor: 'center' });
      app.text(text, 62, py, { size: 12.5, weight: 600, color: C.inkSoft, baseline: 'middle' });
    });
    y += 112;

    if (s.mode === 'challenge') {
      app.text('承包合同', 20, y + 10, { size: 16, weight: 800, color: C.ink, baseline: 'middle' });
      app.text('还不上，农场会被收回', 430, y + 10, { size: 11.5, weight: 700, color: C.red, align: 'right', baseline: 'middle' });
      y += 24;
      app.panel(16, y, 448, 106, { fill: '#ffe9d6', border: '#c98a66', radius: 16, line: 2, lift: 2, shadow: 'rgba(43,35,32,0.08)' });
      const installments = s.loans.installments;
      installments.forEach((inst, i) => {
        const bx = 34 + i * 146;
        app.fillRoundRect(bx, y + 18, 132, 60, 12, 'rgba(255,247,232,0.85)');
        app.text(`第 ${inst.dueDay} 天`, bx + 14, y + 36, { size: 12, weight: 700, color: C.inkSoft, baseline: 'middle' });
        drawSprite(app.ctx, 'coin', bx + 20, y + 58, { scale: 1.4 });
        app.text(fmt(inst.amount), bx + 32, y + 58, { size: 16, weight: 800, color: '#7a4a1a', baseline: 'middle' });
        if (i < installments.length - 1) {
          app.text('→', bx + 134, y + 48, { size: 14, weight: 800, color: '#c98a66', align: 'center', baseline: 'middle' });
        }
      });
      app.text('手头紧可以去村口棋牌室碰碰运气——但别把买种子的钱押进去。', 34, y + 96, { size: 10.5, weight: 600, color: '#8a5a3c', baseline: 'middle' });
      y += 120;
    }

    // 操作提示
    app.panel(16, y, 448, 84, { fill: '#eaf3e2', border: '#a9c29a', radius: 16, line: 2, lift: 2, shadow: 'rgba(43,35,32,0.08)' });
    app.text('怎么玩', 32, y + 20, { size: 12.5, weight: 800, color: '#3f6b4f', baseline: 'middle' });
    app.text('左下摇杆/点地走路 · 点右下互动键：播种、浇水、收获', 32, y + 42, { size: 12, weight: 600, color: '#4a5a48', baseline: 'middle' });
    app.text('公告栏接订单 · 送货站接单骑车 · 回老屋睡觉进下一天', 32, y + 62, { size: 12, weight: 600, color: '#4a5a48', baseline: 'middle' });

    // 开始按钮
    const btnY = Math.min(H - 72, y + 104);
    app.button({
      x: 60, y: btnY, w: 360, h: 52, label: '开始经营', style: 'primary', size: 19,
      onClick: () => {
        s.flags.introSeen = true;
        app.closeModal();
        app.save();
        app.sfx.play('coin');
        if (!s.flags.guideSeen) {
          s.flags.guideSeen = true;
          app.save();
          app.openModal({ type: 'guide', fromIntro: true });
        } else {
          app.toastMsg('先点那块冒星星的萝卜地，把它收下来吧！', 'gold');
        }
      },
      id: 'intro:start',
    });
  });
}

export function drawConfirm(app, modal) {
  app.dialog(modal, { w: 400, h: modal.height || 236, title: modal.title || '确认', closeable: true }, (x, y, w, h) => {
    app.paragraph(modal.message || '', x + 26, y + 58, w - 52, { size: 14, weight: 500, color: C.inkSoft, lineHeight: 22 });
    const by = y + h - 66;
    const bw = (w - 60) / 2;
    app.button({ x: x + 24, y: by, w: bw, h: 44, label: '取消', style: 'secondary', size: 15, onClick: () => app.closeModal() });
    app.button({
      x: x + 36 + bw, y: by, w: bw, h: 44, label: modal.confirmLabel || '确定',
      style: modal.danger ? 'danger' : 'primary', size: 15,
      onClick: () => {
        app.closeModal();
        modal.onConfirm?.();
      },
    });
  });
}

export function drawConfirmNew(app, modal) {
  const s = app.saved;
  app.dialog(modal, { w: 400, h: 236, title: '开始新的承包？' }, (x, y, w, h) => {
    app.paragraph(`现有的进度（第 ${s?.day ?? 1} 天）会被新的一局覆盖。`, x + 26, y + 58, w - 52, { size: 14, color: C.inkSoft, lineHeight: 22 });
    const by = y + h - 66;
    const bw = (w - 60) / 2;
    app.button({ x: x + 24, y: by, w: bw, h: 44, label: '再想想', style: 'secondary', size: 15, onClick: () => app.closeModal() });
    app.button({
      x: x + 36 + bw, y: by, w: bw, h: 44, label: '重新开始', style: 'primary', size: 15,
      onClick: () => {
        app.closeModal();
        app.startNew(modal.mode);
      },
    });
  });
}

// ------------------------------ 选种播种 ------------------------------------
export function drawSeed(app, modal) {
  const s = app.state;
  const plotId = modal.plotId;
  const plot = s.plots.find((p) => p.id === plotId);
  const term = solarTermForDay(s.day);
  const paddy = isPaddyPlot(plotId);
  const list = Object.values(CROPS).filter((crop) => {
    const isRiceType = crop.id === 'rice' || crop.id === 'cloudrice';
    if (paddy ? !isRiceType : isRiceType) return false;
    if (crop.seedCost > 0) return crop.unlockLevel <= s.level;
    return (s.seeds[crop.id] || 0) > 0 || s.codex.crops[crop.id]?.discovered;
  }).sort((a, b) => (a.seedCost || 0) - (b.seedCost || 0));
  const contentH = 96 + list.length * 112 + 70;
  app.sheet(modal, {
    title: '播种',
    sub: paddy ? '水田：只能种水稻 / 云稻' : '旱地：换科属可触发轮作',
    scroll: { id: 'seedScroll', contentH },
  }, (bodyY) => {
    let y = bodyY + 8;
    // 地块上下文提示（水田 / 轮作）
    if (paddy) {
      app.panel(14, y, 452, 74, { fill: '#e3f2ec', border: '#6fa89a', radius: 12, line: 2.5, lift: 3, shadow: 'rgba(58,42,30,0.16)' });
      app.pixel('水田 · 稻鱼共生', 30, y + 23, { size: 17, color: '#2f5b4f', baseline: 'middle' });
      app.paragraph('水田只能种水稻/云稻。水田里有水稻时，鱼塘的鱼每晚多长 1 天；收水稻 25% 概率得稻花鱼。', 30, y + 33, 420, { size: 13, weight: 500, color: C.inkSoft, lineHeight: 18, maxLines: 2 });
    } else {
      const lastCrop = plot && plot.lastCropId ? CROPS[plot.lastCropId] : null;
      const fam = plot && plot.lastFamily ? (FAMILY_LABEL[plot.lastFamily] || plot.lastFamily) : null;
      app.panel(14, y, 452, 74, { fill: '#fff1d4', border: C.borderSoft, radius: 12, line: 2.5, lift: 3, shadow: 'rgba(58,42,30,0.16)' });
      app.pixel('旱地 · 轮作', 30, y + 23, { size: 17, color: '#7a4a1a', baseline: 'middle' });
      const tip = lastCrop && fam
        ? `上茬是「${lastCrop.name}」（${fam}）。这次换不同科属的作物，收获时金币 +15%。`
        : '这块旱地还没有上茬记录：先种一茬，下一茬换不同科属就能触发轮作 +15%。';
      app.paragraph(tip, 30, y + 33, 420, { size: 13, weight: 500, color: C.inkSoft, lineHeight: 18, maxLines: 2 });
    }
    y += 86;
    list.forEach((crop) => {
      const stock = s.seeds[crop.id] || 0;
      const cost = stock > 0 ? 0 : crop.seedCost;
      const canAfford = cost === 0 || s.coins >= cost;
      const profit = crop.sell * crop.yield - (crop.seedCost || 0);
      const inSeason = term.crops.includes(crop.id);
      const rotation = !!(plot && plot.lastFamily && crop.family && crop.family !== plot.lastFamily);
      const symbiosis = crop.id === 'rice' && paddy;
      app.panel(14, y, 452, 102, { fill: C.paper, border: C.borderSoft, radius: 12, line: 2.5, lift: 3, shadow: 'rgba(58,42,30,0.18)' });
      app.fillRoundRect(24, y + 14, 74, 74, 12, crop.rare ? '#efe4ff' : symbiosis ? '#d9edf0' : '#e9efd8');
      drawSprite(app.ctx, `crop_${crop.id}`, 61, y + 51, { scale: 2.5 });
      app.pixel(crop.name, 110, y + 27, { size: 22, color: C.ink, baseline: 'middle' });
      let tx = 110 + app.measurePixel(crop.name, 22) + 8;
      const tag = (label, bg, fg) => {
        const tw = app.measurePixel(label, 13) + 14;
        app.pill(tx, y + 16, tw, 22, { fill: bg, text: label, color: fg, size: 13 });
        tx += tw + 5;
      };
      if (inSeason) tag('当令+15%', '#F2B441', '#3A2A10');
      if (rotation) tag('轮作+15%', '#8cc084', '#1F3A16');
      if (symbiosis) tag('稻鱼共生', '#74bcc7', '#12343c');
      if (crop.rare) tag('稀有', '#b98cf0', '#ffffff');
      app.text(`生长 ${crop.days} 天 · 收 ${crop.yield} 个 · 单价 ${crop.sell}`, 110, y + 52, { size: 14, weight: 500, color: C.inkSoft, baseline: 'middle' });
      if (stock > 0) {
        app.text(`有种子 ×${stock} · 免费种`, 110, y + 76, { size: 14, weight: 600, color: '#3f7a53', baseline: 'middle' });
      } else if (crop.seedCost > 0) {
        app.text(`种子 ${crop.seedCost} 金币 · 单次利润约 +${profit}`, 110, y + 76, { size: 14, weight: 600, color: canAfford ? '#8a5a1c' : C.red, baseline: 'middle' });
      } else {
        app.text('稀有种子：后山远征掉落', 110, y + 76, { size: 14, weight: 500, color: C.muted, baseline: 'middle' });
      }
      app.button({
        x: 352, y: y + 30, w: 100, h: 44,
        label: stock > 0 ? '种下' : canAfford ? '种下' : '缺金币',
        style: stock > 0 ? 'primary' : canAfford ? 'accent' : 'secondary', size: 20, disabled: !canAfford,
        onClick: () => {
          const res = A.plantCrop(s, plotId, crop.id);
          if (!app.handleResult(res)) return;
          app.sfx.play('plant');
          app.closeModal();
          const msgs = [];
          if (inSeason) msgs.push('当令');
          if (rotation) msgs.push('轮作');
          app.floatWorld(modal.wx, modal.wy - 22, `种下 ${crop.name}${msgs.length ? ' · ' + msgs.join(' ') : ''}`, { color: '#FFF4DC', size: 16 });
          app.burstWorld(modal.wx, modal.wy, '#8cc084', 8, { up: 20, speed: 55 });
        },
      });
      y += 112;
    });
    app.text(`节气「${term.name}」：${term.desc}`, W / 2, y + 18, { size: 14, weight: 500, color: C.muted, align: 'center', baseline: 'middle' });
  });
}

// ------------------------------ 扩建土地 ------------------------------------
export function drawExpand(app, modal) {
  const s = app.state;
  const next = A.getNextExpansion(s);
  app.dialog(modal, { w: 408, h: 286, title: '扩建土地' }, (x, y, w, h) => {
    if (!next) {
      app.paragraph('20 块地已经全部开垦完了！接下来可以买农机、换车，把庄园评级升到五星。', x + 26, y + 64, w - 52, { size: 14, color: C.inkSoft, lineHeight: 22 });
      app.button({ x: x + 60, y: y + h - 64, w: w - 120, h: 44, label: '好的', style: 'primary', onClick: () => app.closeModal() });
      return;
    }
    const can = next.levelOk && next.canAfford;
    app.text(`开垦 ${next.add} 块新地`, x + 26, y + 84, { size: 22, weight: 800, color: C.ink, baseline: 'middle' });
    app.text(`花费 ${next.cost} 金币  ·  需要 Lv.${next.level}`, x + 26, y + 112, { size: 14, weight: 700, color: '#8a5a1c', baseline: 'middle' });
    let note = '';
    if (!next.levelOk) note = `需要 Lv.${next.level} 才能扩建`;
    else if (!next.canAfford) note = `金币不够，还差 ${next.cost - s.coins}`;
    app.paragraph(`「${next.label}」能再开出 ${next.add} 块地（当前 ${s.plots.length}/${GAME.maxPlots} 块）。${note}`, x + 26, y + 128, w - 52, { size: 12.5, color: !can ? C.red : C.inkSoft, lineHeight: 20 });
    const by = y + h - 64;
    const bw = (w - 60) / 2;
    app.button({ x: x + 24, y: by, w: bw, h: 44, label: '再等等', style: 'secondary', size: 15, onClick: () => app.closeModal() });
    app.button({
      x: x + 36 + bw, y: by, w: bw, h: 44, label: `花 ${next.cost} 扩建`, style: 'primary', size: 15, disabled: !can,
      onClick: () => {
        const res = A.expandFarm(s);
        if (!app.handleResult(res)) return;
        app.closeModal();
        app.sfx.play('order');
        app.confetti(W / 2, H * 0.45, 30);
        app.toastMsg(`开垦了 ${res.added} 块新地！`, 'success');
        if (res.plots >= 20) app.toastMsg('全部 20 块地都开垦好了，庄园大丰收！', 'gold');
      },
    });
  });
}

// ------------------------------ 鱼塘 / 鱼苗 ---------------------------------
function fishSlotCard(app, slot, i, y) {
  const s = app.state;
  const ctx = app.ctx;
  app.panel(14, y, 452, 96, { fill: C.paper, border: C.borderSoft, radius: 12, line: 2.5, lift: 3, shadow: 'rgba(58,42,30,0.18)' });
  if (!slot) {
    app.fillRoundRect(26, y + 14, 68, 68, 12, 'rgba(116,188,199,0.22)');
    app.pixel('＋', 60, y + 48, { size: 30, color: 'rgba(58,110,124,0.6)', align: 'center', baseline: 'middle' });
    app.pixel('空鱼槽', 106, y + 32, { size: 20, color: C.inkSoft, baseline: 'middle' });
    app.text('放一对鱼苗，睡觉长大', 106, y + 56, { size: 14, weight: 500, color: C.muted, baseline: 'middle' });
    app.button({ x: 344, y: y + 26, w: 106, h: 44, label: '放鱼苗', style: 'secondary', size: 18, onClick: () => app.openModal({ type: 'fry', from: 'pond' }) });
    return;
  }
  const fish = FISH[slot.fishId];
  if (!fish) return;
  const ready = slot.growth >= fish.days;
  app.fillRoundRect(26, y + 14, 68, 68, 12, '#d5edf2');
  drawFish(ctx, fish.id, 60, y + 48, { scale: 2.6 });
  app.pixel(fish.name, 106, y + 28, { size: 20, color: C.ink, baseline: 'middle' });
  app.pill(106 + app.measurePixel(fish.name, 20) + 8, y + 17, 46, 22, {
    fill: fish.rarity === 'common' ? '#d9e6ec' : fish.rarity === 'uncommon' ? '#d7ecd5' : fish.rarity === 'rare' ? '#ffe4bd' : '#efe0ff',
    text: fish.rarityLabel, color: '#4a3a2a', size: 12,
  });
  app.text(`单价 ${fish.sell} · 成熟收 2 条`, 106, y + 52, { size: 13.5, weight: 500, color: C.muted, baseline: 'middle' });
  if (ready) {
    app.text('已经长大了，可以收鱼！', 106, y + 74, { size: 15, weight: 600, color: '#3f7a53', baseline: 'middle' });
    app.button({
      x: 350, y: y + 26, w: 100, h: 44, label: '收鱼', style: 'primary', size: 19,
      onClick: () => {
        const res = A.harvestPond(s, i);
        if (!app.handleResult(res)) return;
        app.sfx.play('harvest');
        app.floatText(W / 2, y - 10, `+${res.qty} ${fish.name}`, { color: C.orange, size: 20 });
        app.burst(W / 2, y + 40, '#74bcc7', 12);
        app.toastMsg(`收了 ${res.qty} 条${fish.name}！`, 'success');
      },
    });
  } else {
    const p = slot.growth / fish.days;
    app.progressBar(106, y + 66, 140, 9, p, { fill: C.blue });
    app.text(`${slot.growth}/${fish.days} 天`, 256, y + 71, { size: 13, weight: 600, color: C.inkSoft, baseline: 'middle' });
    app.button({
      x: 336, y: y + 26, w: 114, h: 44, label: '喂蚯蚓饵', style: 'light', size: 15,
      disabled: (s.pond.baits?.worm || 0) < 1,
      onClick: () => {
        const res = A.feedPond(s, i);
        if (!app.handleResult(res)) return;
        app.sfx.play('water');
        app.floatText(W / 2, y + 12, '鱼长大了一天', { color: '#2f6f7c', size: 15 });
      },
    });
  }
}

export function drawPond(app, modal) {
  const s = app.state;
  const unlocked = pondSlots(s.level);
  const paddyRice = A.hasPaddyRice(s);
  const contentH = 96 + 134 + 68 + unlocked * 104 + 46;
  app.sheet(modal, {
    title: '鱼塘', sub: '放鱼苗 · 做饵料 · 去钓鱼',
    scroll: { id: 'pondScroll', contentH },
  }, (bodyY) => {
    let y = bodyY + 6;
    // 共生状态
    app.panel(14, y, 452, 88, { fill: paddyRice ? '#e3f2ec' : C.paper, border: paddyRice ? '#6fa89a' : C.borderSoft, radius: 12, line: 2.5, lift: 3, shadow: 'rgba(58,42,30,0.18)' });
    app.pixel('稻鱼共生', 30, y + 26, { size: 20, color: paddyRice ? '#2f5b4f' : C.ink, baseline: 'middle' });
    app.pill(126, y + 15, paddyRice ? 56 : 68, 22, { fill: paddyRice ? '#6ab38f' : '#cdbfa6', text: paddyRice ? '生效中' : '未生效', color: paddyRice ? '#ffffff' : '#5b4a38', size: 12 });
    app.paragraph(paddyRice ? '水田里种着水稻：鱼塘里的鱼每晚多长 1 天，收水稻还有概率得稻花鱼。' : '在第二排「水田」里种上水稻，鱼塘里的鱼每晚多长 1 天，收水稻还有概率得稻花鱼。', 30, y + 34, 420, { size: 13.5, weight: 500, color: C.inkSoft, lineHeight: 19, maxLines: 2 });
    y += 98;
    // 三种饵料
    Object.values(BAITS).forEach((b, i) => {
      const bx = 14 + i * 152;
      const bw = 148;
      const count = s.pond.baits?.[b.id] || 0;
      const craft = BAIT_CRAFT[b.id];
      const canCraft = A.canCraftBait(s, b.id);
      app.panel(bx, y, bw, 126, { fill: C.paper, border: C.borderSoft, radius: 12, line: 2.5, lift: 3, shadow: 'rgba(58,42,30,0.18)' });
      app.pixel(b.name, bx + 12, y + 24, { size: 18, color: C.ink, baseline: 'middle' });
      app.pixel(`×${count}`, bx + bw - 12, y + 24, { size: 19, color: count > 0 ? '#8a5a1c' : C.muted, align: 'right', baseline: 'middle' });
      app.paragraph(b.desc, bx + 12, y + 34, bw - 24, { size: 12, weight: 500, color: C.inkSoft, lineHeight: 16, maxLines: 2 });
      app.text(craft.desc.replace(' → ', '→'), bx + 12, y + 88, { size: 11.5, weight: 500, color: C.muted, baseline: 'middle' });
      app.button({
        x: bx + 12, y: y + 96, w: bw - 24, h: 26, label: '做 1 份', style: 'secondary', size: 13, disabled: !canCraft,
        onClick: () => {
          const res = A.craftBait(s, b.id);
          if (!app.handleResult(res)) return;
          app.sfx.play('click');
          app.toastMsg(`做好 1 份${b.name}`, 'success');
        },
      });
    });
    y += 136;
    // 去钓鱼
    app.button({
      x: 14, y, w: 452, h: 54, label: '去钓鱼（不限次数）',
      style: 'primary', size: 22,
      onClick: () => {
        if ((s.pond.baits?.worm || 0) + (s.pond.baits?.corn || 0) + (s.pond.baits?.shrimp || 0) <= 0) {
          app.toastMsg('没有饵料了，先做一点饵料吧', 'error');
          app.sfx.play('error');
          return;
        }
        openFishing(app);
      },
    });
    y += 68;
    for (let i = 0; i < unlocked; i++) {
      fishSlotCard(app, s.pond.slots[i], i, y);
      y += 104;
    }
    app.text(`鱼塘槽位 ${unlocked}/6 · Lv.4 / Lv.5 / Lv.7 / Lv.9 各解锁 1 个`, W / 2, y + 16, { size: 13.5, weight: 500, color: C.muted, align: 'center', baseline: 'middle' });
  });
}

export function drawFry(app, modal) {
  const s = app.state;
  const unlocked = pondSlots(s.level);
  const hasEmpty = A.getEmptyPondSlot(s) >= 0;
  const list = Object.values(FISH).filter((f) => f.fryCost > 0 || (s.fry?.[f.id] || 0) > 0);
  const contentH = 46 + list.length * 94 + 30;
  app.sheet(modal, {
    title: '放鱼苗', sub: hasEmpty ? '普通鱼苗用金币买，稀有鱼苗来自后山' : '鱼塘满了（升级解锁更多鱼槽）',
    scroll: { id: 'fryScroll', contentH },
  }, (bodyY) => {
    let y = bodyY + 8;
    if (!hasEmpty) {
      app.fillRoundRect(14, y, 452, 32, 10, 'rgba(232,103,90,0.12)');
      app.text('没有空鱼槽了：Lv.4 解锁第 3 槽，Lv.5 解锁第 4 槽。', W / 2, y + 17, { size: 12, weight: 700, color: '#a8473d', align: 'center', baseline: 'middle' });
      y += 40;
    }
    list.forEach((fish) => {
      const stock = s.fry?.[fish.id] || 0;
      const cost = stock > 0 ? 0 : fish.fryCost;
      const can = hasEmpty && (stock > 0 || s.coins >= cost);
      app.panel(14, y, 452, 86, { fill: C.cream, border: C.borderSoft, radius: 14, line: 2, lift: 2, shadow: 'rgba(43,35,32,0.10)' });
      app.fillRoundRect(24, y + 11, 64, 64, 13, '#d5edf2');
      drawFish(app.ctx, fish.id, 56, y + 42, { scale: 2.5 });
      app.text(fish.name, 102, y + 26, { size: 15.5, weight: 800, color: C.ink, baseline: 'middle' });
      app.pill(102 + app.measure(fish.name, 15.5, 800) + 8, y + 15, 44, 20, {
        fill: fish.rarity === 'common' ? '#d9e6ec' : fish.rarity === 'uncommon' ? '#d7ecd5' : fish.rarity === 'rare' ? '#ffe4bd' : '#efe0ff',
        text: fish.rarityLabel, color: '#4a3a2a', size: 10,
      });
      app.text(`生长 ${fish.days} 天 · 收 2 条 · 单条 ${fish.sell}`, 102, y + 48, { size: 11.5, weight: 600, color: C.inkSoft, baseline: 'middle' });
      app.text(stock > 0 ? `稀有鱼苗库存 ×${stock}` : `鱼苗 ${fish.fryCost} 金币`, 102, y + 68, {
        size: 11.5, weight: 700, color: stock > 0 ? '#3f7a53' : s.coins >= fish.fryCost ? '#8a5a1c' : C.red, baseline: 'middle',
      });
      app.button({
        x: 352, y: y + 23, w: 100, h: 40,
        label: stock > 0 ? '放养' : '买入放养', style: stock > 0 ? 'green' : 'primary', size: 12.5, disabled: !can,
        onClick: () => {
          const res = A.placeFry(s, fish.id);
          if (!app.handleResult(res)) return;
          app.sfx.play('water');
          app.closeModal();
          app.toastMsg(`${fish.name}鱼苗放进鱼塘了，睡一觉就长大`, 'success');
        },
      });
      y += 94;
    });
    app.text('后山迷雾精灵会掉稀有鱼苗；雨天钓鱼更容易遇到稀有鱼。', W / 2, y + 12, { size: 11.5, weight: 600, color: C.muted, align: 'center', baseline: 'middle' });
  });
}

// ------------------------------ 物品详情 ------------------------------------
export function drawItem(app, modal) {
  const s = app.state;
  const item = ITEMS[modal.itemId];
  if (!item) { app.closeModal(); return; }
  const qty = s.barn[item.id] || 0;
  app.dialog(modal, { w: 380, h: 336, title: item.name, sub: KIND_LABEL[item.kind] || '', closeable: true }, (x, y, w, h) => {
    app.fillRoundRect(x + 26, y + 66, 86, 86, 18, '#eef3e4');
    app.drawItemIcon(item.id, x + 69, y + 109, 3.2);
    app.pill(x + w - 96, y + 74, 70, 24, { fill: '#4a3626', text: `库存 ×${qty}`, size: 11, color: '#ffe08a' });
    app.text(`单价 ${item.sell} 金币`, x + 126, y + 110, { size: 14, weight: 800, color: '#8a5a1c', baseline: 'middle' });
    app.text(`当前价值 ${item.sell * qty} 金币`, x + 126, y + 132, { size: 11.5, weight: 600, color: C.muted, baseline: 'middle' });
    app.paragraph(item.desc || '', x + 28, y + 160, w - 56, { size: 12.5, color: C.inkSoft, lineHeight: 20 });
    const by = y + h - 64;
    const bw = (w - 60) / 3;
    app.button({
      x: x + 24, y: by, w: bw, h: 42, label: '卖 1 个', style: 'secondary', size: 13,
      onClick: () => {
        const res = A.sellItem(s, item.id, 1);
        if (!app.handleResult(res)) return;
        app.sfx.play('coin');
        app.floatText(x + w / 2, y + 180, `+${res.gain} 金币`, { color: C.gold, size: 16 });
        if ((s.barn[item.id] || 0) <= 0) app.closeModal();
      },
    });
    app.button({
      x: x + 30 + bw, y: by, w: bw * 2, h: 42, label: `全部卖出 +${item.sell * qty}`, style: 'primary', size: 13.5,
      onClick: () => {
        const res = A.sellItem(s, item.id, qty);
        if (!app.handleResult(res)) return;
        app.sfx.play('coin');
        app.floatText(x + w / 2, y + 180, `+${res.gain} 金币`, { color: C.gold, size: 18 });
        app.closeModal();
      },
    });
  });
}

// ------------------------------ 信用社 -------------------------------------
export function drawBank(app, modal) {
  const s = app.state;
  const next = getNextUnpaidInstallment(s);
  const installments = s.loans.installments || [];
  const history = (s.loans.history || []).slice(-4).reverse();
  const contentH = 20 + 148 + 44 + Math.max(1, installments.length) * 42 + 50 + LOAN_PRODUCTS.length * 84 + 70 + 24 * history.length + 60;
  app.sheet(modal, {
    title: '溪桥信用社', sub: '信贷员小刘：周转可以，记得按时还',
    scroll: { id: 'bankScroll', contentH },
  }, (bodyY) => {
    let y = bodyY + 8;
    // 概要卡
    app.panel(14, y, 452, 136, {
      fill: s.flags.challengeWon ? '#eaf3e2' : '#fff1d8', border: s.flags.challengeWon ? '#a9c29a' : '#d3ad7d',
      radius: 16, line: 2, lift: 3, shadow: 'rgba(43,35,32,0.10)',
    });
    if (next) {
      const left = next.dueDay - s.day;
      app.text('下一期应还', 30, y + 24, { size: 12, weight: 700, color: C.inkSoft, baseline: 'middle' });
      app.text(`${next.amount}`, 30, y + 54, { size: 30, weight: 900, color: left <= 0 ? C.red : '#7a4a1a', baseline: 'middle' });
      app.text('金币', 30 + app.measure(`${next.amount}`, 30, 900) + 6, y + 58, { size: 12, weight: 700, color: C.inkSoft, baseline: 'middle' });
      app.text(`第 ${next.dueDay} 天到期${left > 0 ? ` · 还有 ${left} 天` : ' · 今天到期！'}${next.extended ? ' · 已展期' : ''}`, 30, y + 80, {
        size: 12, weight: 700, color: left <= 0 ? C.red : C.inkSoft, baseline: 'middle',
      });
      app.text(`当前金币 ${s.coins} · 欠款合计 ${getTotalDebt(s)}`, 30, y + 102, { size: 11.5, weight: 600, color: C.muted, baseline: 'middle' });
      // 还款按钮
      const canAny = s.coins > 0;
      const mkRepay = (amt, label, style, x, w) => app.button({
        x, y: y + 62, w, h: 32, label, style, size: 10.5, disabled: !canAny,
        onClick: () => {
          const res = A.repayLoan(s, amt);
          if (!app.handleResult(res)) return;
          app.sfx.play('bank');
          app.floatText(W / 2, y + 40, `已还 ${res.paid} 金币`, { color: '#bfe3c6', size: 16 });
          app.toastMsg(res.paidOff ? `还清了一期！${res.allPaid ? '所有欠款都结清了！' : ''}` : `已还款 ${res.paid} 金币`, 'success');
          app.maybeShowVictory(res);
        },
      });
      mkRepay(50, '还 50', 'secondary', 250, 60);
      mkRepay(100, '还 100', 'secondary', 316, 62);
      mkRepay(1e9, '全部还清', 'primary', 384, 70);
      app.text('提前还款会先抵扣最近一期；全部还清后就不再欠钱。', 30, y + 122, { size: 10, weight: 500, color: C.muted, baseline: 'middle' });
    } else {
      app.text(s.mode === 'challenge' ? '承包期结束 · 农场属于你' : '暂无欠款', 30, y + 34, { size: 18, weight: 800, color: '#3f6b4f', baseline: 'middle' });
      app.paragraph(
        s.mode === 'challenge'
          ? '3000 金币的创业贷已经全部还清。这片地、这口塘，从今天起真正属于你了。'
          : '悠闲模式没有承包压力，想扩张时再来申请周转贷就好。',
        30, y + 54, 414, { size: 12.5, weight: 500, color: C.inkSoft, lineHeight: 20 }
      );
    }
    y += 148;

    // 还款计划
    app.text('承包合同 · 还款计划', 20, y + 14, { size: 16, weight: 800, color: C.ink, baseline: 'middle' });
    y += 28;
    if (!installments.length) {
      app.panel(14, y, 452, 44, { fill: C.cream, border: C.borderSoft, radius: 12, line: 2, lift: 2 });
      app.text('暂无分期计划', W / 2, y + 23, { size: 12.5, weight: 600, color: C.muted, align: 'center', baseline: 'middle' });
      y += 52;
    } else {
      installments.forEach((inst) => {
        const done = inst.paid;
        app.panel(14, y, 452, 36, { fill: done ? '#eef1e6' : C.cream, border: C.borderSoft, radius: 11, line: 2, lift: 1, shadow: 'rgba(43,35,32,0.06)' });
        app.text(`第 ${inst.dueDay} 天`, 30, y + 19, { size: 12.5, weight: 800, color: done ? C.muted : C.ink, baseline: 'middle' });
        app.text(`${inst.amount} 金币`, 112, y + 19, { size: 12.5, weight: 700, color: done ? C.muted : '#7a4a1a', baseline: 'middle' });
        if (done) {
          app.pill(370, y + 7, 80, 22, { fill: 'rgba(63,107,79,0.14)', text: `已还清 ✓`, color: '#3f7a53', size: 10.5 });
        } else if (inst.extended) {
          app.pill(350, y + 7, 100, 22, { fill: 'rgba(244,162,89,0.2)', text: `已展期 · 余 ${inst.amount}`, color: '#8a5a1c', size: 10 });
        } else {
          app.pill(390, y + 7, 60, 22, { fill: 'rgba(43,35,32,0.07)', text: '待还', color: C.inkSoft, size: 10.5 });
        }
        y += 42;
      });
    }
    y += 8;

    // 贷款产品
    app.text('申请周转贷', 20, y + 14, { size: 16, weight: 800, color: C.ink, baseline: 'middle' });
    app.text('本金+利息并入下一期', 112, y + 15, { size: 11, weight: 600, color: C.muted, baseline: 'middle' });
    y += 28;
    LOAN_PRODUCTS.forEach((p) => {
      app.panel(14, y, 452, 76, { fill: C.cream, border: C.borderSoft, radius: 14, line: 2, lift: 2, shadow: 'rgba(43,35,32,0.08)' });
      app.text(p.name, 30, y + 24, { size: 14.5, weight: 800, color: C.ink, baseline: 'middle' });
      app.text(p.desc, 30, y + 48, { size: 11, weight: 500, color: C.inkSoft, baseline: 'middle' });
      const fee = Math.round(p.amount * p.feeRate);
      app.button({
        x: 356, y: y + 18, w: 96, h: 40, label: `借 ${p.amount}`, style: 'green', size: 13.5,
        onClick: () => {
          const res = A.takeLoan(s, p.id);
          if (!app.handleResult(res)) return;
          app.sfx.play('bank');
          app.toastMsg(`到账 ${p.amount} 金币，第 ${res.dueDay} 天前要还 ${res.total}（含利息 ${fee}）`, 'success');
          app.floatText(W / 2, y + 10, `+${p.amount} 金币`, { color: C.gold, size: 18 });
        },
      });
      y += 84;
    });

    // 流水
    if (history.length) {
      app.text('最近流水', 20, y + 12, { size: 13, weight: 800, color: C.inkSoft, baseline: 'middle' });
      y += 26;
      history.forEach((h) => {
        const text = h.type === 'borrow'
          ? `第 ${h.day} 天 · 借入 ${h.name} ${h.amount}，利息 ${h.fee}`
          : h.type === 'repay'
            ? `第 ${h.day} 天 · 还款 ${h.amount}`
            : `第 ${h.day} 天 · 展期，手续费 ${h.fee}，延至第 ${h.newDueDay} 天`;
        app.text(text, 26, y + 8, { size: 11, weight: 500, color: C.muted, baseline: 'middle' });
        y += 22;
      });
      y += 6;
    }
    if (s.mode === 'cozy') {
      app.text('悠闲模式：还不上不会收回农场，可以一直展期（每次 +10%）。', W / 2, y + 12, { size: 11, weight: 600, color: C.muted, align: 'center', baseline: 'middle' });
    }
  });
}

// ------------------------------ 图鉴 ---------------------------------------
export function drawCodex(app, modal) {
  const s = app.state;
  const sections = [
    { key: 'crops', title: '作物', ids: Object.keys(CROPS), draw: (id, cx, cy) => drawSprite(app.ctx, `crop_${id}`, cx, cy, { scale: 2.4 }) },
    { key: 'fish', title: '鱼', ids: Object.keys(FISH), draw: (id, cx, cy) => drawFish(app.ctx, id, cx, cy, { scale: 2.6 }) },
    { key: 'enemies', title: '后山生灵', ids: Object.keys(ENEMIES), draw: (id, cx, cy) => drawSprite(app.ctx, `enemy_${id}`, cx, cy, { scale: 2.3 }) },
  ];
  const rowsPer = (n) => Math.ceil(n / 4);
  let contentH = 14;
  for (const sec of sections) contentH += 34 + rowsPer(sec.ids.length) * 108 + 10;
  contentH += 20;
  app.sheet(modal, {
    title: '溪桥图鉴', sub: '首次收获 / 捕获 / 击败有金币奖励',
    scroll: { id: 'codexScroll', contentH },
  }, (bodyY) => {
    let y = bodyY + 10;
    for (const sec of sections) {
      const got = sec.ids.filter((id) => s.codex[sec.key]?.[id]?.discovered).length;
      const secIcon = sec.key === 'crops' ? 'seed' : sec.key === 'fish' ? 'fish' : 'ear';
      Kit.drawIcon(app.ctx, secIcon, 28, y + 12, 1);
      app.pixel(sec.title, 42, y + 13, { size: 17, color: C.ink, baseline: 'middle' });
      const ptw = app.measurePixel(`${got}/${sec.ids.length}`, 11.5) + 12;
      Kit.tag(app, 448 - ptw, y + 1, `${got}/${sec.ids.length}`, { bg: '#DDE9C8', fg: '#243D1A', border: '#3F6B2E', size: 11.5, h: 22 });
      y += 28;
      sec.ids.forEach((id, i) => {
        const col = i % 4;
        const row = Math.floor(i / 4);
        const x = 14 + col * 114;
        const cy = y + row * 108;
        const entry = s.codex[sec.key]?.[id];
        const found = !!entry?.discovered;
        app.panel(x, cy, 106, 100, { fill: found ? C.cream : '#EDE3D0', border: found ? '#C99A56' : '#D0BC96', radius: 13, line: 2, lift: 2, shadow: 'rgba(43,35,32,0.10)' });
        const cx = x + 53;
        if (found) {
          sec.draw(id, cx, cy + 42);
        } else {
          app.ctx.save();
          app.ctx.globalAlpha = 0.16;
          sec.draw(id, cx, cy + 42);
          app.ctx.restore();
          app.text('?', cx, cy + 42, { size: 22, weight: 900, color: 'rgba(74,58,42,0.45)', align: 'center', baseline: 'middle' });
        }
        let name = '？？？';
        if (found) {
          name = sec.key === 'crops' ? CROPS[id].name : sec.key === 'fish' ? FISH[id].name : ENEMIES[id].name;
        }
        app.text(name, cx, cy + 82, { size: 11.5, weight: 700, color: found ? C.ink : C.muted, align: 'center', baseline: 'middle' });
      });
      y += rowsPer(sec.ids.length) * 108 + 10;
    }
  });
}

// ------------------------------ 设置 ---------------------------------------
export function drawSettings(app, modal) {
  const s = app.state;
  if (!s) return;
  const contentH = 12 + 3 * 84 + 4 * 126 + 106 + 200 + 66 + 20;
  app.sheet(modal, { title: '设置', sub: '声音、操作与存档', scroll: { id: 'settingsScroll', contentH } }, (bodyY) => {
    let y = bodyY + 12;
    const row = (title, desc, btnLabel, activeStyle, onToggle, iconName = null, on = true) => {
      app.panel(14, y, 452, 74, { fill: C.cream, border: C.borderSoft, radius: 14, line: 2, lift: 2, shadow: 'rgba(43,35,32,0.08)' });
      if (iconName) {
        Kit.fillPixel(app, 26, y + 18, 38, 38, 2, on ? '#DDE9C8' : '#EFE6D3');
        Kit.drawIcon(app.ctx, iconName, 45, y + 37, 2);
        app.text(title, 76, y + 26, { size: 15, weight: 800, color: C.ink, baseline: 'middle' });
        app.paragraph(desc, 76, y + 35, 258, { size: 10.5, weight: 500, color: C.muted, lineHeight: 15, maxLines: 2 });
      } else {
        app.text(title, 30, y + 26, { size: 15, weight: 800, color: C.ink, baseline: 'middle' });
        app.paragraph(desc, 30, y + 36, 300, { size: 10.5, weight: 500, color: C.muted, lineHeight: 16, maxLines: 2 });
      }
      app.button({ x: 346, y: y + 18, w: 106, h: 38, label: btnLabel, style: activeStyle, size: 12.5, onClick: onToggle });
      y += 84;
    };
    const choiceRow = (title, desc, choices, current, onPick) => {
      app.panel(14, y, 452, 114, { fill: C.cream, border: C.borderSoft, radius: 14, line: 2, lift: 2, shadow: 'rgba(43,35,32,0.08)' });
      app.text(title, 30, y + 24, { size: 15, weight: 800, color: C.ink, baseline: 'middle' });
      app.paragraph(desc, 30, y + 34, 424, { size: 10.5, weight: 500, color: C.muted, lineHeight: 15, maxLines: 2 });
      const gap = 8;
      const bw = (424 - gap * (choices.length - 1)) / choices.length;
      choices.forEach((ch, i) => {
        const on = ch.value === current;
        app.button({
          x: 30 + i * (bw + gap), y: y + 72, w: bw, h: 34, label: ch.label,
          style: on ? 'primary' : 'secondary', size: 13.5,
          onClick: () => onPick(ch.value),
        });
      });
      y += 126;
    };

    row('音效', '点击、种植、收获、开奖的合成音效（无需下载）', s.settings.sfx !== false ? '已开启' : '已关闭', s.settings.sfx !== false ? 'green' : 'secondary', () => {
      s.settings.sfx = !(s.settings.sfx !== false);
      app.sfx.enabled = s.settings.sfx;
      app.save();
      if (s.settings.sfx) app.sfx.play('coin');
      app.toastMsg(s.settings.sfx ? '音效已开启' : '音效已关闭', 'info');
    }, 'star', s.settings.sfx !== false);
    row('背景音乐', '标题 / 村庄 / 棋牌室 / 公路驾驶 4 首真实 BGM（缺失时自动回退合成），按场景自动切换', s.settings.bgm !== false ? '已开启' : '已关闭', s.settings.bgm !== false ? 'green' : 'secondary', () => {
      s.settings.bgm = !(s.settings.bgm !== false);
      app.sfx.setBgmEnabled(s.settings.bgm);
      app.save();
      app.sfx.play('click');
      app.toastMsg(s.settings.bgm ? '背景音乐已开启' : '背景音乐已关闭', 'info');
    }, 'gear', s.settings.bgm !== false);
    choiceRow('音乐音量', '调节标题 / 村庄 / 棋牌室 / 公路驾驶 BGM 的音量；音效音量不受影响。', [
      { label: '轻', value: 0.25 },
      { label: '标准', value: 0.45 },
      { label: '响', value: 0.65 },
    ], Number(s.settings.bgmVolume) || 0.45, (v) => {
      s.settings.bgmVolume = v;
      app.sfx.setBgmVolume(v);
      app.save();
      app.sfx.play('click');
      app.toastMsg(v === 0.25 ? '音乐音量：轻' : v === 0.65 ? '音乐音量：响' : '音乐音量：标准', 'info');
    });

    // v2.5 操作设置：摇杆方式 / 按键大小 / 左右镜像
    choiceRow('摇杆方式', '跟随手指：在移动区任意位置按下都会出现摇杆（王者荣耀式），朝任意方向拖动；固定摇杆：老式角落摇杆。', [
      { label: '跟随手指', value: 'dynamic' },
      { label: '固定摇杆', value: 'fixed' },
    ], s.settings.joyMode === 'fixed' ? 'fixed' : 'dynamic', (v) => {
      s.settings.joyMode = v;
      app.save();
      app.sfx.play('click');
      app.toastMsg(v === 'dynamic' ? '摇杆：跟随手指（移动区任意位置按下拖动）' : '摇杆：固定在角落', 'info');
    });
    choiceRow('按键大小', '同时调整摇杆与互动键的大小（村庄与后山实操都生效）。', [
      { label: '小', value: 0.86 },
      { label: '标准', value: 1 },
      { label: '大', value: 1.16 },
    ], Number(s.settings.controlScale) || 1, (v) => {
      s.settings.controlScale = v;
      app.save();
      app.sfx.play('click');
      app.toastMsg(v === 0.86 ? '按键大小：小' : v === 1.16 ? '按键大小：大' : '按键大小：标准', 'info');
    });
    choiceRow('按键位置', '镜像布局适合左撇子：互动键换到左边，摇杆换到右边（村庄与后山实操都生效）。', [
      { label: '默认：左摇杆', value: false },
      { label: '镜像：右摇杆', value: true },
    ], s.settings.mirrorControls === true, (v) => {
      s.settings.mirrorControls = v;
      app.save();
      app.sfx.play('click');
      app.toastMsg(v ? '已切换为镜像布局：摇杆在右、互动键在左' : '已恢复默认布局：摇杆在左、互动键在右', 'info');
    });

    row('押注保护', '开启后单注最多为余额的 50%；关闭后可以押得更大。', s.settings.safeMode !== false ? '保护中' : '已关闭', s.settings.safeMode !== false ? 'green' : 'secondary', () => {
      s.settings.safeMode = !(s.settings.safeMode !== false);
      app.save();
      app.sfx.play('click');
      app.toastMsg(s.settings.safeMode ? '押注保护已开启' : '押注保护已关闭，请理性游戏', 'info');
    }, 'lock', s.settings.safeMode !== false);

    // 存档信息
    app.panel(14, y, 452, 96, { fill: C.cream, border: C.borderSoft, radius: 14, line: 2, lift: 2, shadow: 'rgba(43,35,32,0.08)' });
    app.text('存档', 30, y + 26, { size: 15, weight: 800, color: C.ink, baseline: 'middle' });
    app.text(`第 ${s.day} 天 · 金币 ${s.coins} · Lv.${s.level} · 自动保存在本机浏览器`, 30, y + 50, { size: 11, weight: 500, color: C.muted, baseline: 'middle' });
    app.button({
      x: 346, y: y + 32, w: 106, h: 38, label: '重置存档', style: 'danger', size: 12.5,
      onClick: () => {
        app.openModal({
          type: 'confirm', title: '重置存档？', confirmLabel: '重置', danger: true,
          message: '当前进度会被删除，无法恢复。',
          onConfirm: () => {
            app.modals = [];
            app.state = null;
            app.saved = null;
            try { localStorage.removeItem(GAME.saveKey); } catch { /* ignore */ }
            app.screen = 'title';
            app.scrollOffsets = {};
            app.toastMsg('存档已重置', 'info');
          },
        });
      },
    });
    y += 106;

    // 关于
    app.panel(14, y, 452, 190, { fill: '#eef3e4', border: '#b8c9aa', radius: 14, line: 2, lift: 2, shadow: 'rgba(43,35,32,0.08)' });
    app.text('关于这个版本', 30, y + 24, { size: 14, weight: 800, color: '#3f6b4f', baseline: 'middle' });
    app.paragraph(
      `溪桥小农庄 v${GAME.version}。\n· 种田 + 鱼塘钓鱼 + 后山远征 + 银行周转 + 农机店 + 公路送货 + 村口棋牌室（21点/骰宝/押庄闲）。\n· 棋牌室是游戏内的休闲玩法，只用游戏内金币，图个开心。\n· 存档保存在当前浏览器；清缓存或换设备会丢失。`,
      30, y + 38, 416, { size: 11.5, weight: 500, color: '#4a5a48', lineHeight: 19 }
    );
    y += 200;

    app.button({
      x: 140, y: y + 6, w: 200, h: 44, label: '回到游戏', style: 'primary', size: 15,
      onClick: () => app.closeModal(),
    });
  });
}

// ------------------------------ 过夜 / 还款 / 结算 ----------------------------
export function drawDayEnd(app, modal) {
  const s = app.state;
  const next = getNextUnpaidInstallment(s);
  const growingCrops = s.plots.filter((p) => p.cropId && p.growth < CROPS[p.cropId].days).length;
  const growingFish = s.pond.slots.slice(0, pondSlots(s.level)).filter((sl) => sl && sl.growth < FISH[sl.fishId].days).length;
  app.dialog(modal, { w: 408, h: 348, title: `第 ${s.day} 天结束`, sub: '溪桥村的灯要熄了' }, (x, y, w, h) => {
    let ly = y + 82;
    app.text('金币', x + 28, ly, { size: 12.5, weight: 600, color: C.muted, baseline: 'middle' });
    app.text(`${s.coins}`, x + w - 28, ly, { size: 13.5, weight: 800, color: '#7a4a1a', align: 'right', baseline: 'middle' });
    ly += 26;
    app.text('田里', x + 28, ly, { size: 12.5, weight: 600, color: C.muted, baseline: 'middle' });
    app.text(`${growingCrops} 块地会在夜里生长`, x + w - 28, ly, { size: 12.5, weight: 600, color: C.inkSoft, align: 'right', baseline: 'middle' });
    ly += 24;
    app.text('鱼塘', x + 28, ly, { size: 12.5, weight: 600, color: C.muted, baseline: 'middle' });
    app.text(`${growingFish} 条鱼会在夜里长大`, x + w - 28, ly, { size: 12.5, weight: 600, color: C.inkSoft, align: 'right', baseline: 'middle' });
    ly += 28;
    if (s.mode === 'challenge' && !s.flags.challengeWon && next) {
      const left = next.dueDay - s.day;
      app.fillRoundRect(x + 24, ly, w - 48, 42, 12, left <= 0 ? 'rgba(232,103,90,0.14)' : 'rgba(244,162,89,0.16)');
      app.text(
        left <= 0 ? `注意：今天要还 ${next.amount} 金币` : `下一期还款：第 ${next.dueDay} 天 · ${next.amount} 金币（还有 ${left} 天）`,
        x + w / 2, ly + 21, { size: 12, weight: 800, color: left <= 0 ? '#a8473d' : '#8a5a1c', align: 'center', baseline: 'middle' }
      );
      ly += 50;
    }
    app.text('早点睡，菜才长得快。明天订单会刷新。', x + 28, ly + 6, { size: 11.5, weight: 500, color: C.muted, baseline: 'middle' });

    const by = y + h - 64;
    const bw = (w - 60) / 2;
    app.button({ x: x + 24, y: by, w: bw, h: 44, label: '再忙一会', style: 'secondary', size: 15, onClick: () => app.closeModal() });
    app.button({
      x: x + 36 + bw, y: by, w: bw, h: 44, label: `睡觉 → 第 ${s.day + 1} 天`, style: 'primary', size: 15,
      onClick: () => app.sleepAndAdvance(),
      id: 'dayEnd:sleep',
    });
  });
}

export function declareGameOver(app) {
  app.state.flags.gameOver = true;
  app.save();
  app.modals = [];
  app.openModal({ type: 'gameover' });
  app.sfx.play('lose');
}

export function drawSettlement(app, modal) {
  const s = app.state;
  const due = getDueToday(s);
  if (!due) {
    // 已经还清/展期：只显示去睡觉
    app.dialog(modal, { w: 380, h: 200, title: '今天不欠钱了', closeable: true }, (x, y, w, h) => {
      app.paragraph('这一期已经处理好了，可以安心收工睡觉。', x + 26, y + 62, w - 52, { size: 13.5, color: C.inkSoft });
      app.button({
        x: x + 70, y: y + h - 64, w: w - 140, h: 44, label: '去睡觉', style: 'primary', size: 15,
        onClick: () => { app.closeModal(); app.openModal({ type: 'dayEnd' }); },
      });
    });
    return;
  }
  const barnVal = A.barnTotalValue(s);
  const sellGain = Math.floor(barnVal * 0.7);
  const canPay = s.coins >= due.amount;
  app.dialog(modal, { w: 412, h: 452, y: 196, title: '今天是还款日', closeable: true }, (x, y, w, h) => {
    // 金额
    app.fillRoundRect(x + 22, y + 58, w - 44, 78, 14, '#ffe9d6');
    app.text('应还', x + 38, y + 82, { size: 12, weight: 700, color: C.inkSoft, baseline: 'middle' });
    drawSprite(app.ctx, 'coin', x + 82, y + 83, { scale: 1.7 });
    app.text(`${due.amount}`, x + 96, y + 83, { size: 24, weight: 900, color: canPay ? '#7a4a1a' : C.red, baseline: 'middle' });
    app.text(canPay ? '金币够了，快还上吧' : `还差 ${due.amount - s.coins} 金币`, x + w - 38, y + 83, {
      size: 11.5, weight: 700, color: canPay ? '#3f7a53' : C.red, align: 'right', baseline: 'middle',
    });
    app.text(`当前金币 ${s.coins} · 仓库可卖约 ${sellGain} 金币（7 折）`, x + 38, y + 114, { size: 11, weight: 600, color: C.inkSoft, baseline: 'middle' });
    if (due.extended) app.text('这一期已经展期过一次了', x + w - 38, y + 114, { size: 10.5, weight: 700, color: C.red, align: 'right', baseline: 'middle' });

    app.text(`第 ${due.dueDay} 天 · 信用社等着你`, x + w - 38, y + 74, { size: 11, weight: 600, color: C.muted, align: 'right', baseline: 'middle' });
    let by = y + 150;
    const bw = w - 48;
    // 1 还清
    app.button({
      x: x + 24, y: by, w: bw, h: 44, label: canPay ? `还清 ${due.amount} 金币` : `金币不够（还差 ${due.amount - s.coins}）`,
      style: 'primary', size: 15, disabled: !canPay,
      onClick: () => {
        const res = A.repayLoan(s, due.amount);
        if (!app.handleResult(res)) return;
        app.sfx.play('bank');
        app.closeModal();
        app.toastMsg(`还清了这一期！${res.allPaid ? '所有欠款都结清了！' : ''}`, 'success');
        if (app.maybeShowVictory(res)) return;
        app.openModal({ type: 'dayEnd' });
      },
    });
    by += 52;
    // 2 去棋牌室
    app.button({
      x: x + 24, y: by, w: bw, h: 42, label: '去棋牌室碰碰运气', style: 'light', size: 14,
      onClick: () => { app.closeModal(); app.openModal({ type: 'casino' }); },
    });
    by += 50;
    // 3 卖库存
    app.button({
      x: x + 24, y: by, w: bw, h: 42, label: sellGain > 0 ? `卖库存凑钱（7 折，约 +${sellGain} 金币）` : '仓库里没有能卖的东西', style: 'secondary', size: 13.5,
      disabled: sellGain <= 0,
      onClick: () => {
        const res = A.sellAllDiscounted(s, 0.7);
        if (!app.handleResult(res)) return;
        app.sfx.play('coin');
        app.toastMsg(`清仓卖出，获得 ${res.gain} 金币`, 'success');
        app.floatText(W / 2, y + 40, `+${res.gain} 金币`, { color: C.gold, size: 18 });
      },
    });
    by += 50;
    // 4 展期
    const canExtend = s.mode === 'cozy' || !due.extended;
    app.button({
      x: x + 24, y: by, w: bw, h: 42, label: canExtend ? `申请展期（+10% 手续费，2 天后再还）` : '展期已用过', style: 'secondary', size: 13.5,
      disabled: !canExtend,
      onClick: () => {
        const res = A.extendInstallment(s, due.id);
        if (!app.handleResult(res)) return;
        app.sfx.play('bank');
        app.closeModal();
        app.toastMsg(`展期成功：第 ${res.dueDay} 天前还 ${res.amount} 金币`, 'success');
      },
    });
    by += 50;
    // 5 违约
    if (s.mode === 'challenge') {
      app.button({
        x: x + 24, y: by, w: bw, h: 38, label: '违约 · 让信用社收回农场', style: 'textDanger', size: 12.5,
        onClick: () => {
          app.openModal({
            type: 'confirm', title: '真的要放弃吗？', confirmLabel: '违约，结束这一局', danger: true,
            message: '农场会被收回，这局承包到此结束。你可以重新开始一局。',
            onConfirm: () => declareGameOver(app),
          });
        },
      });
    } else {
      app.text('悠闲模式：不会收回农场，可安心继续经营。', x + w / 2, by + 20, { size: 11, weight: 600, color: C.muted, align: 'center', baseline: 'middle' });
    }
  });
}

export function drawGameover(app, modal) {
  const s = app.state;
  if (!s) return;
  app.dialog(modal, { w: 420, h: 500, y: 170, title: '农场被收回了……', sub: `第 ${s.day} 天 · 承包失败`, closeable: false }, (x, y, w, h) => {
    // 图标
    app.fillRoundRect(x + w / 2 - 52, y + 76, 104, 88, 20, '#f6e3cf');
    drawSprite(app.ctx, 'crop_radish', x + w / 2, y + 120, { scale: 3.2, alpha: 0.55 });
    app.paragraph('信用社的人来收了地。老屋门口的小萝卜精蹲在门槛上，好像还在等你回来。', x + 28, y + 174, w - 56, { size: 12.5, weight: 500, color: C.inkSoft, lineHeight: 20 });
    // 统计
    const stats = [
      ['经营天数', `${s.day} 天`],
      ['还清借款', `${s.loans.totalPaid || 0} 金币`],
      ['最高单局', `${s.casino.biggestWin || 0} 金币`],
      ['收获次数', `${s.stats.harvests || 0} 次`],
    ];
    stats.forEach(([k, v], i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const bx = x + 26 + col * 190;
      const by = y + 232 + row * 54;
      app.fillRoundRect(bx, by, 178, 46, 12, '#f3e6cf');
      app.text(k, bx + 14, by + 23, { size: 11, weight: 600, color: C.muted, baseline: 'middle' });
      app.text(v, bx + 164, by + 23, { size: 13, weight: 800, color: C.ink, align: 'right', baseline: 'middle' });
    });
    app.text('别灰心，再来一局也许就还清了。', x + w / 2, y + 358, { size: 12, weight: 600, color: C.muted, align: 'center', baseline: 'middle' });
    const by = y + h - 112;
    app.button({
      x: x + 40, y: by, w: w - 80, h: 46, label: '重新开始承包', style: 'primary', size: 16,
      onClick: () => {
        app.modals = [];
        app.startNew('challenge');
      },
    });
    app.button({
      x: x + 40, y: by + 54, w: w - 80, h: 40, label: '回到标题', style: 'secondary', size: 14,
      onClick: () => {
        app.modals = [];
        app.state = null;
        app.screen = 'title';
        app.saved = loadGameSafe();
      },
    });
  });
}

function loadGameSafe() {
  try {
    return JSON.parse(localStorage.getItem(GAME.saveKey) || 'null');
  } catch {
    return null;
  }
}

export function drawVictory(app, modal) {
  const s = app.state;
  if (!s) return;
  app.dialog(modal, { w: 420, h: 470, y: 180, title: '无债一身轻！', sub: '承包期结束 · 农场属于你', closeable: false }, (x, y, w, h) => {
    app.fillRoundRect(x + w / 2 - 60, y + 78, 120, 90, 22, '#fff1c9');
    drawSprite(app.ctx, 'crop_pumpkin', x + w / 2 - 22, y + 122, { scale: 2.8 });
    drawSprite(app.ctx, 'crop_strawberry', x + w / 2 + 26, y + 124, { scale: 2.2 });
    app.paragraph(
      '3000 金币的创业贷全部还清。地是你的，塘是你的，老屋也是你的了。爷爷的旧信里写着：地不多，慢慢种——但往后的日子还长，可以买地、买农机、换新车，把溪桥小农庄做成五星合作社。',
      x + 28, y + 180, w - 56, { size: 12.5, weight: 500, color: C.inkSoft, lineHeight: 20 }
    );
    const stats = [
      ['承包用时', `${s.day} 天`],
      ['还清总额', `${s.loans.totalPaid || 0} 金币`],
      ['当前金币', `${s.coins} 金币`],
      ['当前等级', `Lv.${s.level}`],
    ];
    stats.forEach(([k, v], i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const bx = x + 26 + col * 190;
      const by = y + 238 + row * 54;
      app.fillRoundRect(bx, by, 178, 46, 12, '#eef3e4');
      app.text(k, bx + 14, by + 23, { size: 11, weight: 600, color: C.muted, baseline: 'middle' });
      app.text(v, bx + 164, by + 23, { size: 13, weight: 800, color: C.ink, align: 'right', baseline: 'middle' });
    });
    app.button({
      x: x + 50, y: y + h - 84, w: w - 100, h: 46, label: '继续长期经营', style: 'primary', size: 16,
      onClick: () => {
        app.closeModal();
        app.toastMsg('从今天起，农场属于你。买地、买农机、换车，冲五星庄园吧！', 'gold');
      },
    });
    app.text('之后不会再有还款日：可继续开垦南坡新田、买农机、换车、升庄园评级。', x + w / 2, y + h - 22, { size: 10.5, weight: 600, color: C.muted, align: 'center', baseline: 'middle' });
  });
}


// ------------------------------ 仓库（弹窗版） --------------------------------
export function drawBarn(app, modal) {
  const s = app.state;
  const entries = Object.entries(s.barn).filter(([, q]) => q > 0);
  const total = A.barnTotalValue(s);
  const cellW = 140;
  const cellH = 116;
  const gap = 10;
  const x0 = 20;
  const rows = Math.max(1, Math.ceil(entries.length / 3));
  const contentH = 60 + rows * (cellH + gap) + 16;
  app.sheet(modal, { title: '仓库', sub: `总价值 ${total} 金币`, scroll: { id: 'barnScroll', contentH } }, (bodyY) => {
    let y = bodyY + 8;
    app.button({
      x: 14, y, w: 156, h: 42, label: '一键卖出全部', style: 'secondary', size: 15, disabled: total <= 0,
      onClick: () => {
        if (A.barnTotalValue(s) <= 0) return;
        app.openModal({
          type: 'confirm', title: '全部卖出？', confirmLabel: '全部卖出', height: 260,
          message: `把仓库里的作物、鱼、材料和加工品全部卖掉，共 ${A.barnTotalValue(s)} 金币（不影响种子与鱼苗）。`,
          onConfirm: () => {
            const res = A.sellAll(s);
            if (app.handleResult(res)) {
              app.sfx.play('coin');
              app.toastMsg(`卖出全部库存，获得 ${res.gain} 金币`, 'success');
              app.floatText(W / 2, 360, `+${res.gain} 金币`, { color: C.orange, size: 26 });
            }
          },
        });
      },
    });
    const seedTxt = Object.entries(s.seeds).filter(([, q]) => q > 0).map(([id, q]) => `${CROPS[id]?.name || id}×${q}`).join(' ');
    app.text(`种子：${seedTxt || '无'}`, 182, y + 21, { size: 13, weight: 500, color: C.muted, baseline: 'middle' });
    y += 58;
    if (!entries.length) {
      app.panel(30, y + 20, 420, 120, { fill: C.paper, border: C.borderSoft, radius: 12, line: 2.5, lift: 3, shadow: 'rgba(58,42,30,0.14)' });
      app.text('仓库空空的，去收点菜吧', W / 2, y + 80, { size: 18, weight: 600, color: C.muted, align: 'center', baseline: 'middle' });
      return;
    }
    entries.forEach(([id, qty], i) => {
      const item = ITEMS[id];
      if (!item) return;
      const col = i % 3;
      const row = Math.floor(i / 3);
      const x = x0 + col * (cellW + gap);
      const yy = y + row * (cellH + gap);
      app.panel(x, yy, cellW, cellH, { fill: C.paper, border: C.borderSoft, radius: 12, line: 2.5, lift: 3, shadow: 'rgba(58,42,30,0.16)' });
      app.drawItemIcon(id, x + cellW / 2, yy + 38, 2.1);
      app.pill(x + cellW - 52, yy + 8, 44, 22, { fill: '#4a3626', text: `×${qty}`, size: 13, color: '#F2B441' });
      app.text(item.name, x + cellW / 2, yy + 78, { size: 16, weight: 600, color: C.ink, align: 'center', baseline: 'middle' });
      app.text(`单价 ${item.sell}`, x + cellW / 2, yy + 99, { size: 12.5, weight: 500, color: C.muted, align: 'center', baseline: 'middle' });
      app.addHit(`barn:${id}`, x, yy, cellW, cellH, () => app.openModal({ type: 'item', itemId: id }), {});
    });
  });
}

// ------------------------------ 公告栏：订单 / 任务 / 签到 ----------------------
export function drawOrders(app, modal) {
  const s = app.state;
  const term = getSolarTerm(s);
  const rep = s.village?.rep || 0;
  const idx = s.signIn.dayIndex % Math.max(1, SIGN_IN_REWARDS.length);
  const noticeOn = !!(NOTICE.enabled && (NOTICE.title || NOTICE.body));
  const noticeH = noticeOn ? 76 : 0;
  let cy = 104 + noticeH;
  cy += 30 + 3 * 118 + 16 + 32 + DAILY_TASKS.length * 58 + 16 + 32 + 80 + 52;
  const contentH = cy - 98 + 20 + 64;
  app.sheet(modal, {
    title: '公告栏',
    sub: `村誉 ${rep} · ${villageTitle(rep)}`,
    scroll: { id: 'ordersScroll', contentH },
  }, (bodyY) => {
    let y = bodyY + 8;
    // v2.8 置顶公告（后台/内容包可维护：标题 + 正文 + 类型 + 日期）
    if (noticeOn) {
      const nk = NOTICE.kind || 'info';
      const bg = nk === 'warning' ? '#fde7dc' : nk === 'event' ? '#fff3cf' : '#eef6e8';
      const bd = nk === 'warning' ? '#d79a86' : nk === 'event' ? '#d9b56a' : '#a9c29a';
      const fg = nk === 'warning' ? '#8e2f22' : nk === 'event' ? '#7a4a1a' : '#2f5b3e';
      app.panel(14, y, 452, 68, { fill: bg, border: bd, radius: 12, line: 2.2, lift: 2, shadow: 'rgba(58,42,30,0.12)' });
      app.pixel(NOTICE.title || '公告', 28, y + 22, { size: 17, color: fg, baseline: 'middle' });
      if (NOTICE.date) app.text(NOTICE.date, 448, y + 23, { size: 11, weight: 600, color: C.muted, align: 'right', baseline: 'middle' });
      if (NOTICE.body) app.paragraph(NOTICE.body, 28, y + 31, 420, { size: 11.5, weight: 500, color: C.inkSoft, lineHeight: 16, maxLines: 2 });
      y += noticeH + 6;
    }
    // v2.6 游戏公告入口（当前 + 历史版本更新记录）
    app.panel(14, y, 452, 54, { fill: '#eef6e8', border: '#a9c29a', radius: 12, line: 2.2, lift: 2, shadow: 'rgba(58,42,30,0.12)' });
    app.pixel('游戏公告', 28, y + 28, { size: 18, color: '#2f5b3e', baseline: 'middle' });
    app.text(`v${GAME.version} · 当前与历史更新`, 122, y + 28, { size: 11.5, weight: 600, color: '#4a6a52', baseline: 'middle' });
    app.button({ x: 344, y: y + 10, w: 110, h: 34, label: '查看公告', style: 'primary', size: 13, id: 'board:changelog', onClick: () => app.openModal({ type: 'changelog' }) });
    y += 64;
    app.pixel('今日订单', 20, y + 16, { size: 20, color: C.ink, baseline: 'middle' });
    app.text(`每天收工后刷新 · 交单 +${VILLAGE_REP.orderGain} 村誉`, 118, y + 17, { size: 13, weight: 500, color: C.muted, baseline: 'middle' });
    y += 30;
    s.orders.forEach((order) => {
      const h = 108;
      const x = 14;
      app.panel(x, y, 452, h, { fill: order.done ? '#f1e6cf' : C.paper, border: order.done ? C.borderSoft : C.border, radius: 12, line: 2.5, lift: 3, shadow: 'rgba(58,42,30,0.18)' });
      app.text(order.done ? '已交付' : '村里人的订单', x + 18, y + 22, { size: 14, weight: 700, color: order.done ? C.muted : C.inkSoft, baseline: 'middle' });
      order.items.forEach((it, i2) => {
        const item = ITEMS[it.id];
        if (!item) return;
        const iy = y + 46 + i2 * 30;
        app.drawItemIcon(it.id, x + 34, iy, 1.45);
        app.text(item.name, x + 52, iy, { size: 16, weight: 600, color: C.ink, baseline: 'middle' });
        const have = s.barn[it.id] || 0;
        const enough = have >= it.qty;
        app.pixel(`${have}/${it.qty}`, x + 148, iy, { size: 16, color: enough ? '#3f7a53' : C.red, align: 'right', baseline: 'middle' });
      });
      drawSprite(app.ctx, 'coin', x + 246, y + 32, { scale: 1.8 });
      app.pixel(`+${order.coins}`, x + 260, y + 33, { size: 20, color: '#8a5a1c', baseline: 'middle' });
      app.text(`+${order.xp} 经验`, x + 246, y + 58, { size: 13, weight: 500, color: C.muted, baseline: 'middle' });
      if (order.done) {
        app.pill(x + 338, y + 60, 96, 36, { fill: 'rgba(63,107,46,0.14)', text: '已完成 ✓', color: '#3f6b2e', size: 15 });
      } else {
        const can = A.orderHasItems(s, order);
        app.button({
          x: x + 332, y: y + 58, w: 102, h: 42, label: '交付', style: can ? 'primary' : 'secondary', size: 19, disabled: !can,
          onClick: () => {
            const res = A.deliverOrder(s, order.id);
            if (!app.handleResult(res)) return;
            track('order_deliver', { coins: res.coins, xp: res.xp });
            app.sfx.play('order');
            app.confetti(x + 380, y + 30, 22);
            app.toastMsg(`订单完成！+${res.coins} 金币 · +${res.xp} 经验 · 村誉 +${res.rep}${res.repHigh ? '（乡里口碑加成）' : ''}`, 'success');
          },
        });
      }
      y += 118;
    });
    y += 8;
    app.pixel('每日任务', 20, y + 16, { size: 20, color: C.ink, baseline: 'middle' });
    app.text('漏做不惩罚 · 每天收工后刷新', 116, y + 17, { size: 13, weight: 500, color: C.muted, baseline: 'middle' });
    y += 32;
    DAILY_TASKS.forEach((def) => {
      const task = s.daily.tasks.find((t) => t.id === def.id) || { progress: 0, claimed: false };
      app.panel(14, y, 452, 52, { fill: C.paper, border: C.borderSoft, radius: 10, line: 2, lift: 2, shadow: 'rgba(58,42,30,0.14)' });
      app.text(def.name, 28, y + 21, { size: 15, weight: 600, color: C.ink, baseline: 'middle' });
      app.text(`奖励 ${def.coins} 金币 + ${def.xp} 经验`, 28, y + 41, { size: 12, weight: 500, color: C.muted, baseline: 'middle' });
      const done = task.progress >= def.target;
      app.progressBar(224, y + 16, 88, 9, Math.min(1, task.progress / def.target), { fill: done ? C.green : C.orange });
      app.pixel(`${Math.min(task.progress, def.target)}/${def.target}`, 318, y + 21, { size: 14, color: C.inkSoft, baseline: 'middle' });
      if (task.claimed) {
        app.pill(350, y + 13, 96, 26, { fill: 'rgba(63,107,46,0.12)', text: '已领取', color: '#7a8a78', size: 13 });
      } else if (done) {
        app.button({
          x: 350, y: y + 10, w: 96, h: 32, label: '领取', style: 'primary', size: 16,
          onClick: () => {
            const res = A.claimDailyTask(s, def.id);
            if (!app.handleResult(res)) return;
            app.sfx.play('coin');
            app.floatText(398, y - 6, `+${res.coins}`, { color: C.orange, size: 16 });
            app.toastMsg(`任务完成：+${res.coins} 金币 · +${res.xp} 经验`, 'success');
          },
        });
      } else {
        app.pill(350, y + 13, 96, 26, { fill: 'rgba(58,42,30,0.08)', text: '未完成', color: C.muted, size: 13 });
      }
      y += 58;
    });
    y += 8;
    app.pixel('每日签到', 20, y + 16, { size: 20, color: C.ink, baseline: 'middle' });
    app.text('7 天一轮 · 断签不惩罚', 116, y + 17, { size: 13, weight: 500, color: C.muted, baseline: 'middle' });
    y += 32;
    const claimedToday = s.signIn.lastClaimDay === s.day;
    for (let i = 0; i < SIGN_IN_REWARDS.length; i++) {
      const bw = 58;
      const bx = 19 + i * 63.5;
      const reward = SIGN_IN_REWARDS[i] || { coins: 0 };
      const isPast = i < idx;
      const isCurrent = i === idx;
      app.panel(bx, y, bw, 68, { fill: isPast ? '#ead9ba' : isCurrent ? '#ffe9b8' : C.paper, border: isCurrent ? C.orangeDark : C.borderSoft, radius: 10, line: isCurrent ? 3 : 2, lift: 2, shadow: 'rgba(58,42,30,0.16)' });
      app.pixel(`第${i + 1}天`, bx + bw / 2, y + 15, { size: 12, color: isPast ? C.muted : C.inkSoft, align: 'center', baseline: 'middle' });
      drawSprite(app.ctx, 'coin', bx + bw / 2, y + 35, { scale: 1.6 });
      app.pixel(`${reward.coins}`, bx + bw / 2, y + 56, { size: 14, color: isPast ? C.muted : '#7a521c', align: 'center', baseline: 'middle' });
      if (isPast) app.pixel('✓', bx + bw - 12, y + 12, { size: 13, color: '#3f6b2e', align: 'center', baseline: 'middle' });
    }
    y += 78;
    const reward = SIGN_IN_REWARDS[idx] || { coins: 0 };
    app.button({
      x: 130, y, w: 220, h: 44, style: claimedToday ? 'secondary' : 'accent', size: 19,
      label: claimedToday ? '今天已签到' : `签到 +${reward.coins} 金币${reward.feed ? ` +${reward.feed} 饵料` : ''}`, disabled: claimedToday,
      onClick: () => {
        const res = A.claimSignIn(s);
        if (!app.handleResult(res)) return;
        app.sfx.play('coin');
        app.confetti(W / 2, y - 10, 20);
        app.toastMsg(`签到成功：第 ${res.dayNumber} 天，+${res.reward.coins} 金币`, 'success');
      },
    });
    y += 52;
  });
}

// ------------------------------ 河边渔具：地笼 + 电鱼（v2.6） ------------------
function drawNetIcon(app, cx, cy, stateName) {
  const ctx = app.ctx;
  ctx.strokeStyle = '#7a5a3c';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(cx - 18, cy - 18); ctx.lineTo(cx - 18, cy + 18); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx + 18, cy - 18); ctx.lineTo(cx + 18, cy + 18); ctx.stroke();
  ctx.strokeStyle = '#e8d7b0';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(cx - 18, cy - 8); ctx.quadraticCurveTo(cx, cy - 2, cx + 18, cy - 8); ctx.stroke();
  for (let i = 0; i < 3; i++) {
    const fx = cx - 11 + i * 11;
    const fy = cy - 7 + Math.sin((i / 2) * Math.PI) * 4;
    ctx.fillStyle = i % 2 === 0 ? '#e8675a' : '#FFF4DC';
    ctx.beginPath(); ctx.arc(fx, fy, 3.2, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(63,107,79,0.55)';
  ctx.lineWidth = 1.2;
  for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(cx + i * 9, cy - 5); ctx.lineTo(cx + i * 8, cy + 14); ctx.stroke(); }
  if (stateName === 'ready') {
    ctx.fillStyle = '#f2b441';
    ctx.beginPath(); ctx.ellipse(cx + 4, cy + 8, 8, 3.5, -0.3, 0, Math.PI * 2); ctx.fill();
  } else if (stateName === 'soaking') {
    ctx.strokeStyle = '#4f8fa0'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, cy + 6, 10, 0, Math.PI * 2); ctx.stroke();
  }
}

export function drawNets(app, modal) {
  const s = app.state;
  const info = NetCore.electroInfo(s);
  const panelH = info.owned ? 170 : 108;
  const contentH = 8 + 54 + 28 + RIVER_NETS.spots.length * 148 + 8 + 28 + panelH + 52 + 24;
  app.sheet(modal, {
    title: '河边渔具', sub: '地笼下网 · 次日收网 · 电鱼有风险',
    scroll: { id: 'netsScroll', contentH },
  }, (bodyY) => {
    let y = bodyY + 8;
    app.panel(14, y, 452, 44, { fill: '#e6f0e8', border: '#a9c2a8', radius: 12, line: 2, lift: 2, shadow: 'rgba(58,42,30,0.10)' });
    app.text('睡一觉后地笼才会进鱼；空笼也能下，放饵能多抓鱼。', W / 2, y + 22, { size: 12.5, weight: 600, color: '#3f5b45', align: 'center', baseline: 'middle' });
    y += 54;
    app.pixel('河边地笼', 20, y + 10, { size: 18, color: C.ink, baseline: 'middle' });
    app.text('下网后次日早上可收 · 3 个点位可同时下', 116, y + 11, { size: 11.5, weight: 500, color: C.muted, baseline: 'middle' });
    y += 28;
    for (const sp of RIVER_NETS.spots) {
      const st = NetCore.netStatus(s, sp.id);
      const highlight = modal.spotId === sp.id;
      app.panel(14, y, 452, 138, {
        fill: st.state === 'ready' ? '#fff1cf' : C.paper,
        border: highlight ? C.orange : (st.state === 'ready' ? '#d9b45a' : C.borderSoft),
        radius: 12, line: highlight ? 2.8 : 2.2, lift: 2, shadow: 'rgba(58,42,30,0.12)',
      });
      app.fillRoundRect(24, y + 12, 58, 58, 12, '#d9edf2');
      drawNetIcon(app, 53, y + 41, st.state);
      app.pixel(sp.name, 94, y + 24, { size: 17, color: C.ink, baseline: 'middle' });
      if (st.state === 'empty') {
        app.text('空位：选一种饵下网', 94, y + 46, { size: 11.5, weight: 500, color: C.muted, baseline: 'middle' });
        const opts = [{ id: 'none', name: '空笼' }, ...Object.values(BAITS).map((b) => ({ id: b.id, name: b.short }))];
        opts.forEach((o, i) => {
          const cnt = o.id === 'none' ? null : (s.pond.baits?.[o.id] || 0);
          const disabled = o.id !== 'none' && cnt < 1;
          app.button({
            x: 26 + i * 106, y: y + 76, w: 98, h: 40,
            label: o.id === 'none' ? '空笼下网' : `${o.name}×${cnt}`,
            style: o.id === 'none' ? 'primary' : (disabled ? 'secondary' : 'accent'), size: 13, disabled,
            id: `net:set:${sp.id}:${o.id}`,
            onClick: () => {
              const res = NetCore.setRiverNet(s, sp.id, o.id);
              if (!app.handleResult(res)) return;
              app.sfx.play('water');
              app.toastMsg(`${sp.name}下好地笼（${res.baitName}），第 ${res.readyDay} 天早上来收`, 'success');
            },
          });
        });
        app.text('空笼只抓 1 条小鱼；放饵可抓 2–3 条，虾米饵还能招来稀有大鱼。', 26, y + 124, { size: 10.5, weight: 500, color: C.muted, baseline: 'middle' });
      } else if (st.state === 'soaking') {
        app.text(`已下网 · 饵料：${st.baitName}`, 94, y + 46, { size: 12, weight: 600, color: '#8a5a1c', baseline: 'middle' });
        app.text(`第 ${st.readyDay} 天早上来收网（睡一觉就好）`, 94, y + 66, { size: 11, weight: 500, color: C.muted, baseline: 'middle' });
        app.button({ x: 310, y: y + 78, w: 136, h: 42, label: '等明早收网', style: 'secondary', size: 14, disabled: true });
        app.text('下网后不能换饵；收网后可重新下。', 26, y + 124, { size: 10.5, weight: 500, color: C.muted, baseline: 'middle' });
      } else {
        app.text(`有货！饵料：${st.baitName}，收了看看抓了啥`, 94, y + 46, { size: 12, weight: 700, color: '#9c5a14', baseline: 'middle' });
        app.text('可能有稀有鱼 / 月光鱼（虾米饵概率更高）', 94, y + 66, { size: 11, weight: 500, color: C.muted, baseline: 'middle' });
        app.button({
          x: 310, y: y + 30, w: 136, h: 46, label: '收网', style: 'primary', size: 18, id: `net:collect:${sp.id}`,
          onClick: () => {
            const res = NetCore.collectRiverNet(s, sp.id);
            if (!app.handleResult(res)) return;
            app.sfx.play('order');
            app.confetti(W / 2, 260, 22);
            const txt = res.catches.map((c) => `${c.name}×${c.qty}`).join('、');
            app.toastMsg(`收网：${txt}${res.firsts && res.firsts.length ? ' · 新图鉴 ' + res.firsts.join('、') : ''}（+${res.xp} 经验）`, 'success');
          },
        });
        app.text('收网后地笼就空出来了，可以继续下网。', 26, y + 124, { size: 10.5, weight: 500, color: C.muted, baseline: 'middle' });
      }
      y += 148;
    }
    y += 8;
    app.pixel('电鱼（黑市违禁）', 20, y + 10, { size: 18, color: '#8f3129', baseline: 'middle' });
    app.text('来鱼快，但会被河水冲走', 176, y + 11, { size: 11.5, weight: 500, color: '#8a4a3a', baseline: 'middle' });
    y += 28;
    app.panel(14, y, 452, panelH, { fill: '#fbe9e3', border: '#d3978a', radius: 12, line: 2.2, lift: 2, shadow: 'rgba(58,42,30,0.12)' });
    if (!info.owned) {
      app.text('还没买电鱼机：黑市（过桥往南）有卖，480 金/台 + 电瓶 40 金/节。', 28, y + 30, { size: 12.5, weight: 600, color: '#7a3a2e', baseline: 'middle' });
      app.paragraph('电鱼属于违禁渔具：下河亲手操作（走位/按住通电），触电负荷拉满或急流来时没回安全石，会被河水冲走——损失 30% 金币、村誉 -3、剩余电瓶全丢。', 28, y + 46, 420, { size: 11, weight: 500, color: '#8a5a4a', lineHeight: 16, maxLines: 3 });
    } else {
      app.pixel(`电鱼机 · 电瓶 ×${info.batteries}`, 28, y + 24, { size: 17, color: '#7a2e24', baseline: 'middle' });
      app.text(`每局消耗 1 节电瓶 · 限时 ${ELECTRO.sessionTime} 秒：左右走位、按住通电电鱼，松手泄放负荷`, 28, y + 46, { size: 11.2, weight: 600, color: '#7a3a2e', baseline: 'middle' });
      app.text(`负荷满 ${ELECTRO.maxLoad}/急流没躲过 → 被冲走：损失 ${Math.round(ELECTRO.coinLossRate * 100)}% 金币 + 村誉 -${ELECTRO.repLoss} + 剩余电瓶`, 28, y + 64, { size: 10.4, weight: 600, color: '#9c3a28', baseline: 'middle' });
      app.button({
        x: 28, y: y + 82, w: 190, h: 46, label: info.batteries > 0 ? '下河电鱼（消耗 1 电瓶）' : '没有电瓶了',
        style: 'danger', size: 14, disabled: info.batteries <= 0, id: 'electro:use',
        onClick: () => { app.openModal({ type: 'electro' }); },
      });
      app.button({
        x: 234, y: y + 82, w: 218, h: 46, label: '没电瓶了？黑市 40 金/节', style: 'secondary', size: 13,
        onClick: () => { app.toastMsg('去村外野集的黑市买电瓶（过木桥往南）', 'info'); app.sfx.play('click'); },
      });
      const uses = s.stats.electroUses || 0;
      const disasters = s.stats.electroDisasters || 0;
      app.text(`历史：电鱼 ${uses} 次 / 翻车 ${disasters} 次 · 电到 ${s.stats.electroFish || 0} 条鱼`, 28, y + 142, { size: 10.5, weight: 500, color: C.muted, baseline: 'middle' });
    }
    y += panelH;
    app.button({ x: 140, y: y + 4, w: 200, h: 42, label: '收好，回去看看', style: 'secondary', size: 15, onClick: () => app.closeModal() });
    y += 56;
  });
}

// ------------------------------ 游戏公告 / 版本更新记录（v2.6） ----------------
export function drawChangelog(app, modal) {
  const list = CHANGELOG || [];
  const entryH = (e) => 64 + e.items.length * 40;
  const contentH = 8 + list.reduce((a, e) => a + entryH(e) + 10, 0) + 56 + 20;
  app.sheet(modal, {
    title: '游戏公告', sub: `版本更新记录 · 当前 v${GAME.version}`,
    scroll: { id: 'changelogScroll', contentH },
  }, (bodyY) => {
    let y = bodyY + 8;
    list.forEach((e, idx) => {
      const h = entryH(e) - 10;
      const current = idx === 0;
      app.panel(14, y, 452, h, {
        fill: current ? '#eef6e8' : C.paper,
        border: current ? '#9fbe8f' : C.borderSoft,
        radius: 12, line: current ? 2.6 : 2, lift: 2, shadow: 'rgba(58,42,30,0.12)',
      });
      app.pixel(`v${e.version}`, 28, y + 24, { size: 19, color: current ? '#2f5b3e' : C.ink, baseline: 'middle' });
      app.text(e.date || '', 28 + app.measurePixel(`v${e.version}`, 19) + 10, y + 25, { size: 11, weight: 500, color: C.muted, baseline: 'middle' });
      if (current) app.pill(380, y + 13, 74, 22, { fill: C.green, text: '当前版本', color: '#FFF4DC', size: 10.5 });
      app.text(e.title, 28, y + 46, { size: 13.5, weight: 800, color: current ? '#2f5b3e' : C.inkSoft, baseline: 'middle' });
      e.items.forEach((it, i) => {
        app.paragraph(`· ${it}`, 28, y + 58 + i * 40, 418, { size: 11.5, weight: 500, color: C.inkSoft, lineHeight: 16, maxLines: 2 });
      });
      y += h + 10;
    });
    app.button({ x: 140, y: y + 4, w: 200, h: 42, label: '知道了', style: 'primary', size: 16, onClick: () => app.closeModal() });
    y += 56;
  });
}

// ------------------------------ 老屋 ----------------------------------------
export function drawHouse(app, modal) {
  const s = app.state;
  const term = getSolarTerm(s);
  const w = getWeather(s);
  const tomorrow = WEATHERS[weatherForDay(s.day + 1)];
  const next = getNextUnpaidInstallment(s);
  app.sheet(modal, { title: '老屋', sub: '先歇口气，再慢慢忙' }, (bodyY) => {
    let y = bodyY + 8;
    app.panel(14, y, 452, 118, { fill: '#fff1d4', border: C.borderSoft, radius: 12, line: 2.5, lift: 3, shadow: 'rgba(58,42,30,0.18)' });
    app.pixel(`第 ${s.day} 天 · ${term.name}`, 30, y + 28, { size: 21, color: C.ink, baseline: 'middle' });
    app.text(`今天：${w.name}（${w.short}）   明天：${tomorrow.name}（${tomorrow.short}）`, 30, y + 54, { size: 14, weight: 500, color: C.inkSoft, baseline: 'middle' });
    let line = s.mode === 'challenge' && !s.flags.challengeWon && next
      ? `下一期还款：第 ${next.dueDay} 天 · ${next.amount} 金币（还有 ${Math.max(0, next.dueDay - s.day)} 天）`
      : `庄园：${estateInfo(s).tier.name}（${estateInfo(s).pts} 分）· 村誉 ${s.village?.rep || 0} · ${villageTitle(s.village?.rep || 0)}`;
    app.text(line, 30, y + 82, { size: 13.5, weight: 600, color: next && next.dueDay - s.day <= 1 && s.mode === 'challenge' && !s.flags.challengeWon ? C.red : '#8a5a1c', baseline: 'middle' });
    const totalItems = Object.values(s.barn).reduce((a, b) => a + b, 0);
    const toolN = TOOLS.filter((t) => A.hasTool(s, t.id)).length;
    app.text(`仓库 ${totalItems} 件 · 鱼塘 ${pondSlots(s.level)} 槽 · 田地 ${s.plots.length}/${GAME.maxPlots} 块 · 农机 ${toolN}/4 · ${getActiveVehicle(s).name}`, 30, y + 102, { size: 12, weight: 500, color: C.muted, baseline: 'middle' });
    y += 132;
    app.button({
      x: 40, y, w: 400, h: 64, label: `收工睡觉 → 第 ${s.day + 1} 天`, style: 'primary', size: 24,
      sub: A.hasTool(s, 'sprinkler') ? '自动喷灌会在夜里给作物浇水；智能大棚额外 +1 天' : '作物和鱼会在夜里长大（浇过水的作物长得更快）',
      onClick: () => { app.closeModal(); app.trySleep(); },
    });
    y += 80;
    app.button({ x: 40, y, w: 400, h: 48, label: '打开仓库', style: 'secondary', size: 20, onClick: () => { app.closeModal(); app.openModal({ type: 'barn' }); } });
    y += 62;
    app.text('老屋的木门吱呀一声。门外是溪桥村的田和塘。', W / 2, y + 6, { size: 14, weight: 500, color: C.muted, align: 'center', baseline: 'middle' });
  });
}

// ------------------------------ 加工坊 --------------------------------------
export function drawWorkshop(app, modal) {
  const s = app.state;
  const contentH = 16 + RECIPES.length * 106 + 46;
  app.sheet(modal, { title: '加工坊', sub: '把原料变成更值钱的加工品', scroll: { id: 'workshopScroll', contentH } }, (bodyY) => {
    let y = bodyY + 8;
    RECIPES.forEach((rec) => {
      const outItem = ITEMS[rec.out];
      const can = rec.needs.every((n) => (
        n.kind === 'crop' ? (s.barn[n.id] || 0) >= n.qty
          : n.kind === 'any_crop' ? A.countCropUnitsPublic(s) >= n.qty
            : A.fishUnitsPublic(s) >= n.qty));
      app.panel(14, y, 452, 98, { fill: C.paper, border: C.borderSoft, radius: 12, line: 2.5, lift: 3, shadow: 'rgba(58,42,30,0.18)' });
      app.fillRoundRect(24, y + 14, 68, 68, 12, '#eef3df');
      app.drawItemIcon(rec.out, 58, y + 48, 2.2);
      app.pixel(rec.name, 104, y + 26, { size: 21, color: C.ink, baseline: 'middle' });
      app.text(rec.desc, 104, y + 50, { size: 14, weight: 500, color: C.inkSoft, baseline: 'middle' });
      const needTxt = rec.needs.map((n) => {
        if (n.kind === 'crop') return `${CROPS[n.id].name} ${Math.min(s.barn[n.id] || 0, n.qty)}/${n.qty}`;
        if (n.kind === 'any_crop') return `任意作物 ${Math.min(A.countCropUnitsPublic(s), n.qty)}/${n.qty}`;
        return `任意鱼 ${Math.min(A.fishUnitsPublic(s), n.qty)}/${n.qty}`;
      }).join(' · ');
      app.text(`${needTxt}  →  卖 ${outItem.sell} 金币/份`, 104, y + 74, { size: 13, weight: 600, color: can ? '#8a5a1c' : C.red, baseline: 'middle' });
      app.button({
        x: 346, y: y + 28, w: 104, h: 44, label: '制作', style: 'primary', size: 19, disabled: !can,
        onClick: () => {
          const res = A.craftRecipe(s, rec.id);
          if (!app.handleResult(res)) return;
          app.sfx.play('order');
          app.floatText(W / 2, y + 4, `+${res.qty} ${rec.name}`, { color: C.orange, size: 20 });
          app.burst(W / 2, y + 46, '#F2B441', 10);
          app.toastMsg(`做好 ${res.qty} 份${rec.name}！+${res.xp} 经验`, 'success');
        },
      });
      y += 106;
    });
    app.text('加工品可以卖更高价，也会出现在订单和送货单里。', W / 2, y + 16, { size: 14, weight: 500, color: C.muted, align: 'center', baseline: 'middle' });
  });
}

// ------------------------------ 送货站 --------------------------------------
export function drawDelivery(app, modal) {
  const s = app.state;
  const d = s.delivery;
  const carry = deliveryCarry(s);
  const veh = getActiveVehicle(s);
  const cap = veh.cargo || 1;
  const list = (d?.list || []).filter((o) => !o.done);
  const contentH = 64 + (carry.length ? 92 + carry.length * 54 : 0) + Math.max(1, list.length) * 128 + 76;
  app.sheet(modal, { title: '送货站', sub: '装上货，开车送到镇上去', scroll: { id: 'deliveryScroll', contentH } }, (bodyY) => {
    let y = bodyY + 8;
    // 车辆状态条
    app.panel(14, y, 452, 56, { fill: '#e3f2ec', border: '#6fa89a', radius: 12, line: 2.5, lift: 3, shadow: 'rgba(58,42,30,0.16)' });
    app.pixel(veh.name, 30, y + 20, { size: 18, color: C.ink, baseline: 'middle' });
    app.text(`可装 ${cap} 单 · 已装 ${carry.length}/${cap} · 小费 +${Math.round((veh.tipBonus || 0) * 100)}% · 可扛 ${veh.armor} 次碰撞`, 30, y + 42, { size: 12, weight: 600, color: C.inkSoft, baseline: 'middle' });
    y += 66;

    // 已装车
    if (carry.length) {
      app.panel(14, y, 452, 34 + carry.length * 54 + 44, { fill: '#fff1d4', border: C.borderSoft, radius: 12, line: 2.5, lift: 3, shadow: 'rgba(58,42,30,0.16)' });
      app.pixel(`已装车（${carry.length}/${cap}）`, 30, y + 18, { size: 16, color: '#8a5a1c', baseline: 'middle' });
      let cy = y + 32;
      carry.forEach((c) => {
        const item = ITEMS[c.itemId];
        app.fillRoundRect(26, cy, 428, 48, 9, 'rgba(255,255,255,0.55)');
        app.drawItemIcon(c.itemId, 48, cy + 24, 1.9);
        app.text(`${item.name} ×${c.qty}`, 74, cy + 17, { size: 14, weight: 800, color: C.ink, baseline: 'middle' });
        app.text(`送往 ${c.destName || '溪桥镇口'} · ${c.coins} 金币`, 74, cy + 36, { size: 12, weight: 600, color: C.inkSoft, baseline: 'middle' });
        app.button({
          x: 376, y: cy + 8, w: 68, h: 32, label: '卸下', style: 'secondary', size: 13,
          onClick: () => {
            const res = A.unloadDelivery(s, c.id);
            if (!app.handleResult(res)) return;
            app.sfx.play('click');
            app.toastMsg('已卸下并退回仓库', 'info');
          },
        });
        cy += 54;
      });
      app.button({
        x: 26, y: cy + 2, w: 428, h: 42, label: `出发送货（${carry.length} 单 · 基础 ${Math.round(carry.reduce((a, c) => a + c.coins, 0))} 金币）`, style: 'primary', size: 16,
        id: 'delivery:go',
        onClick: () => { app.closeModal(); app.openDriveModal(); },
      });
      y += 34 + carry.length * 54 + 44 + 10;
    }

    // 可接单
    if (!list.length) {
      app.panel(14, y, 452, 96, { fill: C.paper, border: C.borderSoft, radius: 12, line: 2.5, lift: 3, shadow: 'rgba(58,42,30,0.18)' });
      app.paragraph(carry.length ? '今天的送货单都接完了，点上面「出发送货」吧！' : '今天的送货单都送完了。明天收工后会有新的送货单。', 34, y + 26, 412, { size: 15, weight: 500, color: C.muted, lineHeight: 24 });
      return;
    }
    app.text('今日送货单', 22, y + 4, { size: 14, weight: 700, color: C.inkSoft, baseline: 'middle' });
    y += 14;
    list.forEach((offer) => {
      const item = ITEMS[offer.itemId];
      const have = s.barn[offer.itemId] || 0;
      const onCar = carry.some((c) => c.id === offer.id);
      const full = carry.length >= cap;
      const can = !onCar && !full && have >= offer.qty;
      app.panel(14, y, 452, 118, { fill: C.paper, border: C.borderSoft, radius: 12, line: 2.5, lift: 3, shadow: 'rgba(58,42,30,0.18)' });
      app.fillRoundRect(24, y + 18, 68, 68, 12, '#eef3df');
      app.drawItemIcon(offer.itemId, 58, y + 52, 2.3);
      app.pixel(`送 ${offer.qty} 份 ${item.name}`, 104, y + 26, { size: 19, color: C.ink, baseline: 'middle' });
      app.pill(104, y + 38, 80 + (offer.destName || '').length * 12, 20, { fill: '#d7ecd5', text: `送往 ${offer.destName || '溪桥镇口'}`, color: '#2f5b3a', size: 11.5 });
      app.text(`仓库 ${have} 份 · 路程 ${offer.dist || 520} 米`, 104, y + 74, { size: 12.5, weight: 500, color: have >= offer.qty ? C.inkSoft : C.red, baseline: 'middle' });
      app.text(`+${offer.coins} 金币 · +${offer.xp} 经验 · 村誉 +${offer.rep}`, 104, y + 94, { size: 12, weight: 600, color: '#8a5a1c', baseline: 'middle' });
      let label = '接单装车';
      if (onCar) label = '已装车';
      else if (full) label = '车满了';
      else if (have < offer.qty) label = '货不够';
      app.button({
        x: 340, y: y + 36, w: 112, h: 46, label, style: can ? 'primary' : 'secondary', size: 15, disabled: !can,
        onClick: () => {
          const res = A.acceptDelivery(s, offer.id);
          if (!app.handleResult(res)) return;
          app.sfx.play('order');
          const n = deliveryCarry(s).length;
          app.toastMsg(n >= cap ? '已装车！点上面「出发送货」或去村口牌坊出发' : '已装车，还能再装一单', 'success');
        },
      });
      y += 128;
    });
    app.text('接单后点上方「出发送货」，或到村口牌坊/车旁点右下互动键开车送货。', W / 2, y + 10, { size: 12.5, weight: 500, color: C.muted, align: 'center', baseline: 'middle' });
  });
}

// ------------------------------ 农田总览（木牌） --------------------------------
export function drawFarm(app, modal) {
  const s = app.state;
  const plots = s.plots;
  const ready = plots.filter((p) => p.cropId && CROPS[p.cropId] && p.growth >= CROPS[p.cropId].days).length;
  const needWater = plots.filter((p) => p.cropId && CROPS[p.cropId] && p.growth < CROPS[p.cropId].days && !p.watered).length;
  const growing = plots.filter((p) => p.cropId && CROPS[p.cropId] && p.growth < CROPS[p.cropId].days).length;
  const emptyDry = plots.filter((p) => !p.cropId && !isPaddyPlot(p.id)).length;
  const emptyPaddy = plots.filter((p) => !p.cropId && isPaddyPlot(p.id)).length;
  const hasSprinkler = A.hasTool(s, 'sprinkler');
  const hasHarvester = A.hasTool(s, 'harvester');
  const hasSeeder = A.hasTool(s, 'seeder');
  const hasGreenhouse = A.hasTool(s, 'greenhouse');
  const est = estateInfo(s);
  const pickable = Object.values(CROPS).filter((c) => c.unlockLevel <= s.level && !c.rare);
  if (!modal.pickCrop || !CROPS[modal.pickCrop]) modal.pickCrop = 'radish';
  if (!pickable.some((c) => c.id === modal.pickCrop)) modal.pickCrop = pickable[0].id;
  const pickRows = Math.ceil(pickable.length / 5);
  const rows = Math.ceil(plots.length / 10);
  const seedH = Math.max(124, 30 + pickRows * 46 + 50);
  const contentH = 8 + 74 + 64 + 64 + (hasSeeder ? seedH + 10 : 58) + 132 + 34 + rows * 44 + 46;
  app.sheet(modal, { title: '农田总览', sub: '木牌上的农活账本 · 一键农活', scroll: { id: 'farmScroll', contentH } }, (bodyY) => {
    let y = bodyY + 8;
    // 概览四格
    const cells = [
      ['可收获', `${ready} 块`, ready > 0 ? '#e3f1df' : C.cream, ready > 0 ? '#2f5b3a' : C.muted],
      ['需浇水', `${needWater} 块`, needWater > 0 ? '#d9edf2' : C.cream, '#2f6f7c'],
      ['生长中', `${growing} 块`, C.cream, C.inkSoft],
      ['空地', `${emptyDry + emptyPaddy} 块`, C.cream, C.inkSoft],
    ];
    const cw = 106;
    const cellAccent = [C.green, C.blue, C.gold, C.borderSoft];
    cells.forEach(([k, v, bg, fg], i) => {
      const cx = 14 + i * 113;
      Kit.card(app, cx, y, cw, 66, { fill: bg, border: '#C99A56', cut: 3, shadow: true, accent: cellAccent[i] });
      app.text(k, cx + 14, y + 20, { size: 11.5, weight: 700, color: C.muted, baseline: 'middle' });
      app.text(v, cx + 14, y + 45, { size: 19, weight: 800, color: fg, baseline: 'middle' });
    });
    y += 74;
    // 农机状态
    app.panel(14, y, 452, 54, { fill: '#fff7e6', border: C.borderSoft, radius: 11, line: 2, lift: 2, shadow: 'rgba(58,42,30,0.12)' });
    app.text(`田地 ${plots.length}/${GAME.maxPlots} 块 · 自动喷灌 ${hasSprinkler ? '已装' : '未装'} · 智能大棚 ${hasGreenhouse ? '已装' : '未装'}`, 28, y + 27, { size: 13, weight: 600, color: C.inkSoft, baseline: 'middle' });
    y += 64;
    // 全部浇水 / 一键收获
    const bw = 216;
    app.button({
      x: 14, y, w: bw, h: 52, label: `全部浇水（需浇 ${needWater} 块）`, style: 'secondary', size: 16,
      disabled: needWater <= 0,
      id: 'farm:waterAll',
      onClick: () => {
        const res = A.waterAll(s);
        if (!app.handleResult(res)) return;
        app.sfx.play('water');
        app.toastMsg(`给 ${res.count} 块地浇了水，今晚多长 1 天！`, 'success');
      },
    });
    app.button({
      x: 250, y, w: bw, h: 52, label: hasHarvester ? `一键收获（${ready} 块）` : '一键收获（未装收割机）', style: hasHarvester ? 'primary' : 'secondary', size: 15,
      disabled: !hasHarvester || ready <= 0,
      id: 'farm:harvestAll',
      onClick: () => {
        const res = A.harvestAllReady(s);
        if (!app.handleResult(res)) return;
        track('harvest_all', { count: res.count });
        app.sfx.play('harvest');
        app.confetti(W / 2, 260, 28);
        const names = {};
        for (const h of res.harvested) names[CROPS[h.cropId].name] = (names[CROPS[h.cropId].name] || 0) + h.qty;
        const txt = Object.entries(names).map(([n, q]) => `${n}×${q}`).join('、');
        app.toastMsg(`一键收获 ${res.count} 块：${txt}`, 'success');
        if (res.bonusCoins + res.firstBonus > 0) app.toastMsg(`节气/轮作/首次奖励 +${res.bonusCoins + res.firstBonus} 金币`, 'gold');
      },
    });
    y += 64;
    // 一键播种
    if (hasSeeder) {
      app.panel(14, y, 452, seedH, { fill: C.paper, border: C.borderSoft, radius: 11, line: 2.2, lift: 2, shadow: 'rgba(58,42,30,0.12)' });
      app.text('一键播种：先选作物', 28, y + 18, { size: 13, weight: 700, color: C.inkSoft, baseline: 'middle' });
      pickable.forEach((c, i) => {
        const col = i % 5;
        const row = Math.floor(i / 5);
        const bx = 26 + col * 86;
        const by = y + 30 + row * 46;
        const sel = modal.pickCrop === c.id;
        app.button({
          x: bx, y: by, w: 80, h: 38, label: c.name, style: sel ? 'reward' : 'secondary', size: 13.5,
          onClick: () => { modal.pickCrop = c.id; app.sfx.play('click'); },
        });
      });
      const pc = CROPS[modal.pickCrop];
      const riceType = pc.id === 'rice' || pc.id === 'cloudrice';
      const emptyN = riceType ? emptyPaddy : emptyDry;
      const byBtn = y + seedH - 44;
      app.button({
        x: 26, y: byBtn, w: 428, h: 36, label: `一键播种：${pc.name}（${emptyN} 块空${riceType ? '水田' : '旱地'} · ${pc.seedCost > 0 ? `约 ${pc.seedCost} 金/颗` : '用库存种子'}）`, style: 'primary', size: 13,
        disabled: emptyN <= 0 || (pc.seedCost <= 0 && (s.seeds[pc.id] || 0) <= 0),
        id: 'farm:sowAll',
        onClick: () => {
          const res = A.sowAll(s, pc.id);
          if (!app.handleResult(res)) return;
          app.sfx.play('plant');
          app.toastMsg(`一键播种 ${res.planted} 块${pc.name}${res.cost ? `，买种子花 ${res.cost} 金币` : ''}`, 'success');
          if (res.remaining > 0) app.toastMsg(`还有 ${res.remaining} 块没种上（金币不足）`, 'info');
        },
      });
      y += seedH + 10;
    } else {
      app.panel(14, y, 452, 48, { fill: C.cream, border: C.borderSoft, radius: 11, line: 2, lift: 2, shadow: 'rgba(58,42,30,0.12)' });
      app.text('手扶播种机（未购买）：在农机店购买后可一键播种', 28, y + 24, { size: 12.5, weight: 600, color: C.muted, baseline: 'middle' });
      y += 58;
    }
    // 庄园评级
    app.panel(14, y, 452, 122, { fill: '#eef3e4', border: '#a9c29a', radius: 12, line: 2.5, lift: 3, shadow: 'rgba(58,42,30,0.14)' });
    app.pixel(`庄园评级：${est.tier.name}`, 28, y + 24, { size: 19, color: '#2f5b3f', baseline: 'middle' });
    app.text(`${'★'.repeat(est.idx)}${'☆'.repeat(Math.max(0, ESTATE_TIERS.length - 1 - est.idx))}  ${est.pts} 分`, 448, y + 24, { size: 14, weight: 700, color: '#8a5a1c', align: 'right', baseline: 'middle' });
    app.progressBar(28, y + 42, 420, 10, est.progress, { fill: '#7fae6a', bg: 'rgba(58,42,30,0.12)' });
    app.text(est.next ? `升到「${est.next.name}」还差 ${est.next.pts - est.pts} 分` : '已经是最高五星庄园，溪桥的骄傲！', 28, y + 70, { size: 12.5, weight: 600, color: C.inkSoft, baseline: 'middle' });
    app.text('积分：收获+1 · 加工+2 · 订单+4 · 送货+6 · 远征+3 · 扩建+40 · 农机+15 · 换车+30', 28, y + 96, { size: 11, weight: 500, color: C.muted, baseline: 'middle' });
    y += 132;
    // 地块一览
    app.text('地块一览（点一下跑过去）', 22, y + 10, { size: 13, weight: 700, color: C.inkSoft, baseline: 'middle' });
    y += 24;
    plots.forEach((plot, i) => {
      const col = i % 10;
      const row = Math.floor(i / 10);
      const bx = 22 + col * 44;
      const by = y + row * 44;
      const crop = plot.cropId ? CROPS[plot.cropId] : null;
      const isReady = crop && plot.growth >= crop.days;
      const paddy = isPaddyPlot(plot.id);
      const bg = isReady ? '#F9E6B4' : paddy && !crop ? '#D4E6EA' : !crop ? '#E9DFCF' : '#E8F0DC';
      Kit.fillPixel(app, bx, by, 40, 38, 3, isReady ? C.goldDark : C.border);
      Kit.fillPixel(app, bx + 2, by + 2, 36, 34, 2, bg);
      if (crop) drawSprite(app.ctx, `crop_${crop.id}`, bx + 20, by + 20, { scale: 1.4 });
      else app.text(paddy ? '水' : '＋', bx + 20, by + 20, { size: 13, weight: 700, color: 'rgba(58,42,30,0.4)', align: 'center', baseline: 'middle' });
      if (isReady) {
        Kit.fillPixel(app, bx + 27, by - 4, 16, 16, 3, C.goldDark);
        Kit.fillPixel(app, bx + 29, by - 2, 12, 12, 2, C.gold);
        app.pixel('!', bx + 35, by + 5, { size: 10, color: '#3A2A10', align: 'center', baseline: 'middle' });
      } else if (plot.watered && crop) {
        Kit.fillPixel(app, bx + 30, by + 2, 7, 7, 2, C.blue);
      }
      app.addHit(`farm:go:${plot.id}`, bx, by, 40, 40, () => {
        const r = getPlotRect(plot.id);
        const p = s.player;
        if (canStand(app.world, r.cx, r.cy + 30, 7)) { p.x = r.cx; p.y = r.cy + 30; }
        app.closeModal();
        app.centerCamera(true);
        app.sfx.play('jump');
      }, { sound: 'none' });
    });
    y += rows * 44 + 12;
    app.text('提示：装自动喷灌后每晚自动浇水；智能大棚让作物每晚多长 1 天。', W / 2, y + 6, { size: 11.5, weight: 500, color: C.muted, align: 'center', baseline: 'middle' });
  });
}

// ------------------------------ 农机店 ----------------------------------------
export function drawShop(app, modal) {
  const s = app.state;
  const est = estateInfo(s);
  const contentH = 8 + 58 + 34 + TOOLS.length * 114 + 46 + VEHICLE_ORDER.length * 130 + 70;
  app.sheet(modal, { title: '农机店', sub: '买农机、换新车，把农场做大', scroll: { id: 'shopScroll', contentH } }, (bodyY) => {
    let y = bodyY + 8;
    // 状态条
    app.panel(14, y, 452, 54, { fill: '#fff1d4', border: C.borderSoft, radius: 12, line: 2.5, lift: 3, shadow: 'rgba(58,42,30,0.16)' });
    drawSprite(app.ctx, 'coin', 36, y + 27, { scale: 2.0 });
    app.pixel(`${s.coins}`, 54, y + 28, { size: 22, color: '#7a4a1a', baseline: 'middle' });
    app.text(`当前车辆：${getActiveVehicle(s).name}`, 168, y + 27, { size: 13.5, weight: 700, color: C.inkSoft, baseline: 'middle' });
    app.text(`${est.tier.name} · ${est.pts} 分`, 448, y + 27, { size: 12.5, weight: 600, color: '#8a5a1c', align: 'right', baseline: 'middle' });
    y += 68;

    app.pixel('农机具', 22, y + 12, { size: 19, color: C.ink, baseline: 'middle' });
    app.text('一次性买断，永久生效', 100, y + 13, { size: 12, weight: 500, color: C.muted, baseline: 'middle' });
    y += 28;
    TOOLS.forEach((tool) => {
      const owned = A.hasTool(s, tool.id);
      const levelOk = s.level >= tool.level;
      const afford = s.coins >= tool.cost;
      const can = !owned && levelOk && afford;
      app.panel(14, y, 452, 106, { fill: owned ? '#eef3e4' : C.paper, border: owned ? '#a9c29a' : C.borderSoft, radius: 12, line: 2.5, lift: 3, shadow: 'rgba(58,42,30,0.16)' });
      app.fillRoundRect(24, y + 21, 64, 64, 12, owned ? '#dcebcf' : '#eef3df');
      drawSprite(app.ctx, tool.icon, 56, y + 53, { scale: 2.1 });
      app.pixel(tool.name, 100, y + 26, { size: 19, color: C.ink, baseline: 'middle' });
      app.pill(100 + app.measurePixel(tool.name, 19) + 8, y + 15, 58, 22, { fill: levelOk ? '#d7ecd5' : '#f3d6cf', text: `Lv.${tool.level}`, color: levelOk ? '#2f5b3a' : '#9c3a28', size: 11.5 });
      app.paragraph(tool.desc, 100, y + 38, 242, { size: 12, weight: 500, color: C.inkSoft, lineHeight: 17, maxLines: 3 });
      let label = `买 ${tool.cost}`;
      if (owned) label = '已拥有';
      else if (!levelOk) label = `需 Lv.${tool.level}`;
      else if (!afford) label = '金币不足';
      app.button({
        x: 350, y: y + 30, w: 104, h: 44, label, style: can ? 'primary' : (owned ? 'secondary' : 'secondary'), size: 15, disabled: !can,
        onClick: () => {
          const res = A.buyTool(s, tool.id);
          if (!app.handleResult(res)) return;
          track('buy_tool', { tool: tool.id, cost: tool.cost });
          app.sfx.play('order');
          app.toastMsg(`买到了${tool.name}！${tool.id === 'sprinkler' ? '以后每晚自动浇水' : tool.id === 'harvester' ? '去农田木牌一键收获' : tool.id === 'seeder' ? '去农田木牌一键播种' : '作物每晚多长 1 天'}`, 'success');
        },
      });
      y += 114;
    });

    y += 10;
    app.pixel('车辆', 22, y + 12, { size: 19, color: C.ink, baseline: 'middle' });
    app.text('同时只能开一辆；影响送货载货量、小费与村内车速', 74, y + 13, { size: 12, weight: 500, color: C.muted, baseline: 'middle' });
    y += 30;
    VEHICLE_ORDER.forEach((vid) => {
      const veh = VEHICLES[vid];
      const owned = s.vehicles.owned.includes(vid);
      const active = s.vehicles.active === vid;
      const levelOk = s.level >= veh.level;
      const afford = s.coins >= veh.cost;
      const canBuy = !owned && levelOk && afford;
      const canUse = owned && !active;
      app.panel(14, y, 452, 120, { fill: active ? '#e3f1df' : owned ? '#eef3e4' : C.paper, border: active ? '#6f9f5f' : C.borderSoft, radius: 12, line: 2.5, lift: 3, shadow: 'rgba(58,42,30,0.16)' });
      // 车辆小图标（像素）
      app.fillRoundRect(24, y + 22, 72, 76, 12, active ? '#cfe3c2' : '#eef3df');
      drawVehicleIcon(app, 60, y + 62, vid);
      app.pixel(veh.name, 108, y + 26, { size: 19, color: C.ink, baseline: 'middle' });
      if (active) app.pill(108 + app.measurePixel(veh.name, 19) + 8, y + 15, 48, 22, { fill: '#7fae6a', text: '使用中', color: '#1c3818', size: 11.5 });
      else if (owned) app.pill(108 + app.measurePixel(veh.name, 19) + 8, y + 15, 44, 22, { fill: '#e6dcc4', text: '已拥有', color: '#6b5746', size: 11.5 });
      app.text(`载货 ${veh.cargo} 单 · 小费 +${Math.round(veh.tipBonus * 100)}% · 村速 ${veh.villageSpeed} · 护甲 ${veh.armor}`, 108, y + 50, { size: 12, weight: 700, color: '#8a5a1c', baseline: 'middle' });
      app.paragraph(veh.desc, 108, y + 62, 246, { size: 11.5, weight: 500, color: C.inkSoft, lineHeight: 16.5, maxLines: 3 });
      let label = `买 ${veh.cost}`;
      let style = 'primary';
      if (active) { label = '使用中'; style = 'secondary'; }
      else if (owned) { label = '切换开这辆'; style = 'accent'; }
      else if (!levelOk) { label = `需 Lv.${veh.level}`; style = 'secondary'; }
      else if (!afford) { label = '金币不足'; style = 'secondary'; }
      app.button({
        x: 356, y: y + 40, w: 98, h: 44, label, style, size: 14, disabled: !(canBuy || canUse),
        onClick: () => {
          const res = owned ? A.selectVehicle(s, vid) : A.buyVehicle(s, vid);
          if (!app.handleResult(res)) return;
          track(owned ? 'select_vehicle' : 'buy_vehicle', { vehicle: vid });
          app.sfx.play('order');
          app.toastMsg(owned ? `现在开${veh.name}` : `买到了${veh.name}！${veh.id === 'truck' ? '能装 2 单货' : '能装 3 单货'}`, 'success');
        },
      });
      y += 130;
    });
    app.text('大车能一次装多单货：在送货站接满后一起出发，沿公路送到各镇。', W / 2, y + 12, { size: 12, weight: 500, color: C.muted, align: 'center', baseline: 'middle' });
  });
}

/** 农机店里的车辆小图标（程序化像素） */
function drawVehicleIcon(app, cx, cy, vid) {
  const ctx = app.ctx;
  if (vid === 'trike') {
    app.fillRoundRect(cx - 24, cy - 18, 26, 18, 3, '#3a5f6e');
    app.fillRoundRect(cx - 22, cy - 16, 22, 14, 2, '#4f8fa0');
    app.fillRoundRect(cx - 8, cy + 2, 22, 4, 2, '#5c3d2b');
    app.fillRoundRect(cx + 10, cy - 8, 4, 10, 2, '#5c3d2b');
    [[cx - 14, cy + 8, 7], [cx + 6, cy + 8, 6], [cx + 18, cy + 6, 7]].forEach(([wx, wy, r]) => {
      ctx.fillStyle = '#2b2320'; ctx.beginPath(); ctx.arc(wx, wy, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e8dcc2'; ctx.beginPath(); ctx.arc(wx, wy, r - 3, 0, Math.PI * 2); ctx.fill();
    });
  } else if (vid === 'truck') {
    app.fillRoundRect(cx - 26, cy - 18, 32, 24, 3, '#c9a06a');
    app.fillRoundRect(cx - 24, cy - 22, 30, 6, 2, '#e8d4a4');
    app.fillRoundRect(cx + 4, cy - 10, 22, 16, 3, '#7f5a3a');
    app.fillRoundRect(cx + 8, cy - 7, 12, 8, 2, '#bfe3ef');
    [[cx - 16, cy + 9, 7], [cx + 14, cy + 9, 7]].forEach(([wx, wy, r]) => {
      ctx.fillStyle = '#2b2320'; ctx.beginPath(); ctx.arc(wx, wy, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#c9bca4'; ctx.beginPath(); ctx.arc(wx, wy, r - 3, 0, Math.PI * 2); ctx.fill();
    });
  } else {
    app.fillRoundRect(cx - 27, cy - 22, 38, 28, 4, '#e8eef0');
    app.fillRoundRect(cx - 24, cy - 19, 32, 8, 3, '#7fc2cf');
    app.fillRoundRect(cx - 23, cy - 4, 30, 5, 2, '#4f8fa0');
    app.fillRoundRect(cx + 9, cy - 12, 20, 18, 3, '#5a7f8c');
    app.fillRoundRect(cx + 13, cy - 8, 11, 8, 2, '#c9eef6');
    [[cx - 16, cy + 9, 7], [cx + 16, cy + 9, 7]].forEach(([wx, wy, r]) => {
      ctx.fillStyle = '#2b2320'; ctx.beginPath(); ctx.arc(wx, wy, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#c9bca4'; ctx.beginPath(); ctx.arc(wx, wy, r - 3, 0, Math.PI * 2); ctx.fill();
    });
  }
}

// ------------------------------ 农事手册（教程） ------------------------------
export function drawGuide(app, modal) {
  const s = app.state;
  const sections = [
    { icon: 'crop_radish', title: '1. 怎么走路、怎么互动', body: '移动区任意位置按住拖动就能走路（王者荣耀式跟随摇杆；设置里可改固定摇杆 / 按键大小 / 左右镜像），也可以点地面、田块或建筑自动寻路。靠近目标时右下角大按钮（带「点」标记）会变成对应动作，点它即可互动。' },
    { icon: 'crop_rice', title: '2. 水田只能种水稻', body: '农田第二排那 3 块「水田」只能种水稻或云稻，其余旱地只能种普通作物。播种面板只列出当前地块能种的种子，不会白扣种子。' },
    { icon: 'crop_rice', title: '3. 稻鱼共生（水田 + 鱼塘）', body: '水田里种着水稻（生长或成熟都算）时，鱼塘的鱼每晚额外多长 1 天；收水田水稻还有 25% 概率额外得「稻花鱼」。鱼塘面板会显示「稻鱼共生：生效中」。' },
    { icon: 'crop_lettuce', title: '4. 轮作（换科属 +15% 金币）', body: '每块地会记住上茬科属（根茎/叶菜/禾谷/果菜/瓜类/浆果）。下一茬换不同科属，收获金币 +15%；空地会显示「上茬」，播种面板给可轮作的种子标绿色「轮作+15%」。' },
    { icon: 'crop_strawberry', title: '5. 节气（当令 +15% 金币）', body: '每 7 天换一个节气：春分 → 谷雨 → 小满循环，当令作物收获金币 +15%。顶栏显示当前节气，播种面板给当令种子标金色「当令+15%」，底部列有各节气宜种。' },
    { icon: 'drop', title: '6. 浇水与过夜', body: '每块地每天可浇一次水，浇过水的作物当晚多长 1 天；雨天所有作物和鱼再 +1 天。没浇水也正常长 1 天。走到老屋门口点右下角互动键，选「收工睡觉」进入下一天。' },
    { icon: 'seed', title: '7. 加工坊、订单与送货', body: '公告栏：每天 3 个订单 + 每日任务 + 签到，顶部「游戏公告」可看当前与历史版本更新。加工坊：面粉/鱼干/米糕/草莓酱，加工后更值钱。送货站接单装车后，点「出发送货」或到村口牌坊点右下互动键，开车沿公路躲开障碍送到对应镇子。往南过木桥是村外野集，黑市在那儿。' },
    { icon: 'fish_koi', title: '8. 钓鱼（抛竿→辨口→提竿→收线）', body: '走到鱼塘木栈道，点右下角互动键打开鱼塘面板，点「去钓鱼」（不限次数，每次抛竿消耗 1 份饵料）。2.5D 岸钓：按住蓄力、松手抛竿（近岸/中水/远水）；浮标轻点/假晃都是假口别急，真口猛沉+水花才点「提竿！」；再按住/松开绿带罩住鱼标直到进度满。河边还能下地笼，睡一觉次日收网。' },
    { icon: 'coin', title: '9. 棋牌室与还贷', body: '棋牌室有「溪桥 21 点」「骰宝」「押庄闲」（仅游戏内金币，不涉真钱）。概率与赔率都写在牌桌上：21 点黑杰克 3:2，骰宝大小约 97% 回报率，押庄闲抽水 5%。' },
    { icon: 'crop_wheat', title: '10. 做大农场（长期经营）', body: '农田木牌看总览、一键浇水/收获/播种；村西农机店买自动喷灌、收割机、播种机、大棚，还能换小货车/冷链小卡多装货。Lv.8 开垦南坡新田 8 块（共 20 块）；攒庄园积分升到五星合作社。' },
  ];
  const SEC_H = 118;
  const SEC_STEP = 130;
  const contentH = 8 + 68 + sections.length * SEC_STEP + 52 + 16;
  app.sheet(modal, {
    title: '农事手册',
    sub: '种田教程 · 随时可在右上角「手册」再看',
    scroll: { id: 'guideScroll', contentH },
  }, (bodyY) => {
    let y = bodyY + 8;
    app.panel(14, y, 452, 56, { fill: '#fff1d4', border: C.borderSoft, radius: 12, line: 2.5, lift: 3, shadow: 'rgba(58,42,30,0.16)' });
    app.paragraph('10 条上手：水田种水稻触发稻鱼共生；旱地换科属触发轮作；送货要自己开车；农机店能把 20 块地做成大农场。', 30, y + 10, 420, { size: 13.5, weight: 500, color: C.inkSoft, lineHeight: 19, maxLines: 2 });
    y += 68;
    sections.forEach((sec) => {
      app.panel(14, y, 452, SEC_H, { fill: C.paper, border: C.borderSoft, radius: 12, line: 2.5, lift: 3, shadow: 'rgba(58,42,30,0.16)' });
      app.fillRoundRect(24, y + 27, 64, 64, 12, '#eef3df');
      if (String(sec.icon).startsWith('fish_')) drawFish(app.ctx, sec.icon.slice(5), 56, y + 59, { scale: 2.2 });
      else drawSprite(app.ctx, sec.icon, 56, y + 59, { scale: 2.1 });
      app.pixel(sec.title, 102, y + 29, { size: 19, color: C.ink, baseline: 'middle' });
      app.paragraph(sec.body, 102, y + 41, 346, { size: 13, weight: 500, color: C.inkSoft, lineHeight: 17.5, maxLines: 4 });
      y += SEC_STEP;
    });
    app.button({
      x: 110, y: y + 2, w: 260, h: 48, label: '知道了，去种田', style: 'primary', size: 20,
      onClick: () => {
        s.flags.guideSeen = true;
        app.save();
        app.closeModal();
        if (modal.fromIntro) app.toastMsg('先点那块冒星星的萝卜地，把它收下来吧！', 'gold');
      },
      id: 'guide:close',
    });
  });
}
