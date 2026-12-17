// ---------------------------------------------------------------------------
// 核心面板：引导 / 选种 / 扩建 / 鱼塘 / 鱼苗 / 物品 / 银行 / 图鉴 / 设置 / 过夜 / 还款 / 结算
// ---------------------------------------------------------------------------
import { C, W, H } from './framework.js';
import { drawSprite, drawFish, fishOverride } from './sprites.js';
import * as A from '../core/actions.js';
import {
  GAME, CROPS, FISH, ITEMS, MATERIALS, ENEMIES, COMPANIONS, LEVELS,
  DAILY_TASKS, SIGN_IN_REWARDS, WEATHERS, LOAN_PRODUCTS, STORY, KIND_LABEL,
} from '../core/data.js';
import {
  getLevelInfo, getWeather, getNextUnpaidInstallment, getDueToday, getTotalDebt,
  pondSlots, getActiveCompanion,
} from '../core/state.js';
import { openFishing } from './panels_play.js';

function fmt(n) {
  return String(n);
}

// ------------------------------ 引导 / 确认 ---------------------------------
export function drawIntro(app, modal) {
  const s = app.state;
  app.sheet(modal, { title: '回村第一天', sub: '溪桥村 · 内部体验版' }, (bodyY, bodyH) => {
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
    app.text('点空地播种 · 点成熟作物收获 · 点鱼塘养鱼钓鱼', 32, y + 42, { size: 12, weight: 600, color: '#4a5a48', baseline: 'middle' });
    app.text('点后山远征 · 村口有棋牌室和信用社 · 收工睡觉进下一天', 32, y + 62, { size: 12, weight: 600, color: '#4a5a48', baseline: 'middle' });

    // 开始按钮
    const btnY = Math.min(H - 72, y + 104);
    app.button({
      x: 60, y: btnY, w: 360, h: 52, label: '开始经营', style: 'primary', size: 19,
      onClick: () => {
        s.flags.introSeen = true;
        app.closeModal();
        app.save();
        app.sfx.play('coin');
        app.toastMsg('先点那块冒星星的萝卜地，把它收下来吧！', 'gold');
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
  const list = Object.values(CROPS).filter((crop) => {
    if (crop.seedCost > 0) return crop.unlockLevel <= s.level;
    return (s.seeds[crop.id] || 0) > 0 || (s.codex.crops[crop.id]?.discovered);
  }).sort((a, b) => (a.seedCost || 0) - (b.seedCost || 0));
  const contentH = 20 + list.length * 110 + 56;
  app.sheet(modal, {
    title: '选择种子', sub: '播种后会占用这块地',
    scroll: { id: 'seedScroll', contentH },
  }, (bodyY) => {
    let y = bodyY + 8;
    list.forEach((crop) => {
      const stock = s.seeds[crop.id] || 0;
      const cost = stock > 0 ? 0 : crop.seedCost;
      const canAfford = cost === 0 || s.coins >= cost;
      const profit = crop.sell * crop.yield - (crop.seedCost || 0);
      app.panel(14, y, 452, 100, { fill: C.cream, border: C.borderSoft, radius: 14, line: 2, lift: 2, shadow: 'rgba(43,35,32,0.10)' });
      // 图标底
      app.fillRoundRect(24, y + 14, 72, 72, 14, crop.rare ? '#efe4ff' : '#e9f1dd');
      drawSprite(app.ctx, `crop_${crop.id}`, 60, y + 50, { scale: 2.6 });
      app.text(crop.name, 108, y + 26, { size: 17, weight: 800, color: C.ink, baseline: 'middle' });
      let tagX = 108 + app.measure(crop.name, 17, 800) + 8;
      if (crop.rare) {
        app.pill(tagX, y + 15, 40, 20, { fill: '#b98cf0', text: '稀有', color: '#fff', size: 10 });
        tagX += 46;
      }
      app.text(`生长 ${crop.days} 天 · 收 ${crop.yield} 个 · 单价 ${crop.sell}`, 108, y + 48, { size: 11.5, weight: 600, color: C.inkSoft, baseline: 'middle' });
      if (stock > 0) {
        app.text(`有种子 ×${stock} · 免费种`, 108, y + 70, { size: 11.5, weight: 700, color: '#3f7a53', baseline: 'middle' });
      } else if (crop.seedCost > 0) {
        app.text(`种子 ${crop.seedCost} 金币 · 单次利润约 +${profit}`, 108, y + 70, {
          size: 11.5, weight: 700, color: canAfford ? '#8a5a1c' : C.red, baseline: 'middle',
        });
      } else {
        app.text('稀有种子：后山远征掉落', 108, y + 70, { size: 11.5, weight: 600, color: C.muted, baseline: 'middle' });
      }
      app.button({
        x: 356, y: y + 30, w: 96, h: 40,
        label: stock > 0 ? '种下' : canAfford ? '种下' : '缺金币',
        style: stock > 0 ? 'green' : 'primary', size: 15, disabled: !canAfford,
        onClick: () => {
          const res = A.plantCrop(s, plotId, crop.id);
          if (!app.handleResult(res)) return;
          app.sfx.play('plant');
          app.closeModal();
          if (modal.cx !== undefined) {
            app.floatText(modal.cx, modal.cy - 22, `种下 ${crop.name}`, { color: '#eaf7df', size: 14 });
            app.burst(modal.cx, modal.cy, '#8cc084', 7, { up: 20, speed: 55 });
          }
        },
      });
      y += 110;
    });
    app.text('稀有种子只有后山和极少数订单能给，别浪费哦。', W / 2, y + 14, { size: 11.5, weight: 600, color: C.muted, align: 'center', baseline: 'middle' });
  });
}

// ------------------------------ 扩建土地 ------------------------------------
export function drawExpand(app, modal) {
  const s = app.state;
  const next = A.getNextExpansion(s);
  app.dialog(modal, { w: 408, h: 270, title: '扩建土地' }, (x, y, w, h) => {
    if (!next) {
      app.paragraph('土地已经全部开垦完了。', x + 26, y + 62, w - 52, { size: 14, color: C.inkSoft });
      app.button({ x: x + 60, y: y + h - 64, w: w - 120, h: 44, label: '好的', style: 'primary', onClick: () => app.closeModal() });
      return;
    }
    const can = next.levelOk && next.canAfford;
    app.text(`开垦 3 块新地`, x + 26, y + 84, { size: 22, weight: 800, color: C.ink, baseline: 'middle' });
    app.text(`花费 ${next.cost} 金币`, x + 26, y + 112, { size: 15, weight: 700, color: '#8a5a1c', baseline: 'middle' });
    let note = next.label;
    if (!next.levelOk) note = `需要 Lv.${next.level} 才能扩建`;
    else if (!next.canAfford) note = `金币不够，还差 ${next.cost - s.coins}`;
    app.paragraph(`「${next.label}」能再开出 3 块地。${note}`, x + 26, y + 128, w - 52, { size: 12.5, color: !can ? C.red : C.inkSoft, lineHeight: 20 });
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
        app.toastMsg(`开垦了 3 块新地！`, 'success');
      },
    });
  });
}

// ------------------------------ 鱼塘 / 鱼苗 ---------------------------------
function fishSlotCard(app, slot, i, y) {
  const s = app.state;
  const ctx = app.ctx;
  app.panel(14, y, 452, 92, { fill: C.cream, border: C.borderSoft, radius: 14, line: 2, lift: 2, shadow: 'rgba(43,35,32,0.10)' });
  if (!slot) {
    app.fillRoundRect(26, y + 14, 64, 64, 14, 'rgba(116,188,199,0.18)');
    app.text('＋', 58, y + 46, { size: 26, weight: 700, color: 'rgba(79,150,166,0.6)', align: 'center', baseline: 'middle' });
    app.text('空鱼槽', 104, y + 32, { size: 15, weight: 800, color: C.inkSoft, baseline: 'middle' });
    app.text('放一对鱼苗，睡觉长大', 104, y + 54, { size: 11.5, weight: 500, color: C.muted, baseline: 'middle' });
    app.button({
      x: 348, y: y + 26, w: 102, h: 40, label: '放鱼苗', style: 'secondary', size: 14,
      onClick: () => app.openModal({ type: 'fry', from: 'pond' }),
    });
    return;
  }
  const fish = FISH[slot.fishId];
  if (!fish) return;
  const ready = slot.growth >= fish.days;
  app.fillRoundRect(26, y + 14, 64, 64, 14, '#d5edf2');
  drawFish(ctx, fish.id, 58, y + 46, { scale: 2.6 });
  app.text(fish.name, 104, y + 26, { size: 15.5, weight: 800, color: C.ink, baseline: 'middle' });
  app.pill(104 + app.measure(fish.name, 15.5, 800) + 8, y + 15, 40, 20, {
    fill: fish.rarity === 'common' ? '#d9e6ec' : fish.rarity === 'uncommon' ? '#d7ecd5' : fish.rarity === 'rare' ? '#ffe4bd' : '#efe0ff',
    text: fish.rarityLabel, color: '#4a3a2a', size: 10,
  });
  app.text(`单价 ${fish.sell} · 成熟收 2 条`, 104, y + 46, { size: 11, weight: 500, color: C.muted, baseline: 'middle' });
  if (ready) {
    app.text('已经长大了，可以收鱼！', 104, y + 70, { size: 12.5, weight: 800, color: '#3f7a53', baseline: 'middle' });
    app.button({
      x: 356, y: y + 26, w: 94, h: 40, label: '收鱼', style: 'primary', size: 15,
      onClick: () => {
        const res = A.harvestPond(s, i);
        if (!app.handleResult(res)) return;
        app.sfx.play('harvest');
        app.floatText(W / 2, y + 10, `+${res.qty} ${fish.name}`, { color: C.gold, size: 18 });
        app.burst(W / 2, y + 50, '#74bcc7', 12);
        app.toastMsg(`收了 ${res.qty} 条${fish.name}！`, 'success');
      },
    });
  } else {
    const p = slot.growth / fish.days;
    app.progressBar(104, y + 62, 150, 8, p, { fill: C.blue });
    app.text(`${slot.growth}/${fish.days} 天`, 262, y + 67, { size: 10.5, weight: 700, color: C.inkSoft, baseline: 'middle' });
    app.button({
      x: 344, y: y + 26, w: 106, h: 40, label: '喂饵料 +1天', style: 'light', size: 12.5,
      disabled: (s.pond.feeds || 0) < 1,
      onClick: () => {
        const res = A.feedPond(s, i);
        if (!app.handleResult(res)) return;
        app.sfx.play('water');
        app.floatText(W / 2, y + 14, '鱼长大了一天', { color: '#bfe9f2', size: 14 });
      },
    });
  }
}

export function drawPond(app, modal) {
  const s = app.state;
  const unlocked = pondSlots(s.level);
  const contentH = 92 + unlocked * 100 + 70;
  const castsLeft = GAME.dailyFishCasts - s.daily.fishCasts;
  app.sheet(modal, {
    title: '鱼塘', sub: '鱼苗长大收 2 条 · 去订单或卖钱',
    scroll: { id: 'pondScroll', contentH },
  }, (bodyY) => {
    let y = bodyY + 6;
    // 顶部操作条
    app.panel(14, y, 452, 76, { fill: '#eaf3f4', border: '#9dc6ce', radius: 14, line: 2, lift: 2, shadow: 'rgba(43,35,32,0.08)' });
    drawSprite(app.ctx, 'feed', 40, y + 30, { scale: 2 });
    app.text(`饵料 ×${s.pond.feeds || 0}`, 56, y + 30, { size: 13.5, weight: 800, color: '#2f5b66', baseline: 'middle' });
    app.text(`可用作物 ${A.countCropUnitsPublic(s)} 份`, 40, y + 55, { size: 11, weight: 600, color: C.inkSoft, baseline: 'middle' });
    app.button({
      x: 176, y: y + 20, w: 126, h: 38, label: '做饵料（2 作物）', style: 'secondary', size: 11.5,
      onClick: () => {
        const res = A.craftFeed(s);
        if (!app.handleResult(res)) return;
        app.sfx.play('click');
        app.toastMsg('做好 1 份饵料（消耗 2 份作物）', 'success');
      },
    });
    app.button({
      x: 314, y: y + 18, w: 138, h: 42, label: castsLeft > 0 ? `去钓鱼 · 剩${castsLeft}` : '今天钓过了', style: 'primary', size: 13.5,
      disabled: castsLeft <= 0,
      onClick: () => {
        if (castsLeft <= 0) { app.toastMsg('今天钓累了，明天再来吧', 'info'); return; }
        openFishing(app);
      },
    });
    y += 88;
    for (let i = 0; i < unlocked; i++) {
      fishSlotCard(app, s.pond.slots[i], i, y);
      y += 100;
    }
    app.text(`鱼塘槽位 ${unlocked}/4 · Lv.4 和 Lv.5 各解锁 1 个新槽`, W / 2, y + 18, { size: 11.5, weight: 600, color: C.muted, align: 'center', baseline: 'middle' });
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
        x, y: y + 82, w, h: 32, label, style, size: 10.5, disabled: !canAny,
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
      app.text('提前还款会先抵扣最近一期；全部还清后就不再欠钱。', 30, y + 116, { size: 10, weight: 500, color: C.muted, baseline: 'middle' });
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
      app.text(sec.title, 20, y + 14, { size: 16, weight: 800, color: C.ink, baseline: 'middle' });
      app.text(`${got}/${sec.ids.length}`, 460, y + 14, { size: 12, weight: 700, color: C.muted, align: 'right', baseline: 'middle' });
      y += 28;
      sec.ids.forEach((id, i) => {
        const col = i % 4;
        const row = Math.floor(i / 4);
        const x = 14 + col * 114;
        const cy = y + row * 108;
        const entry = s.codex[sec.key]?.[id];
        const found = !!entry?.discovered;
        app.panel(x, cy, 106, 100, { fill: found ? C.cream : '#eee4d2', border: found ? C.borderSoft : '#d5c6ae', radius: 13, line: 2, lift: 2, shadow: 'rgba(43,35,32,0.08)' });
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
  app.sheet(modal, { title: '设置', sub: '内部体验版' }, (bodyY) => {
    let y = bodyY + 12;
    const row = (title, desc, btnLabel, activeStyle, onToggle) => {
      app.panel(14, y, 452, 74, { fill: C.cream, border: C.borderSoft, radius: 14, line: 2, lift: 2, shadow: 'rgba(43,35,32,0.08)' });
      app.text(title, 30, y + 26, { size: 15, weight: 800, color: C.ink, baseline: 'middle' });
      app.paragraph(desc, 30, y + 36, 300, { size: 10.5, weight: 500, color: C.muted, lineHeight: 16, maxLines: 2 });
      app.button({ x: 346, y: y + 18, w: 106, h: 38, label: btnLabel, style: activeStyle, size: 12.5, onClick: onToggle });
      y += 84;
    };
    row('音效', '点击、种植、收获、开奖的合成音效（无需下载）', s.settings.sfx !== false ? '已开启' : '已关闭', s.settings.sfx !== false ? 'green' : 'secondary', () => {
      s.settings.sfx = !(s.settings.sfx !== false);
      app.sfx.enabled = s.settings.sfx;
      app.save();
      if (s.settings.sfx) app.sfx.play('coin');
      app.toastMsg(s.settings.sfx ? '音效已开启' : '音效已关闭', 'info');
    });
    row('押注保护', '开启后单注最多为余额的 50%；关闭后可以押得更大。', s.settings.safeMode !== false ? '保护中' : '已关闭', s.settings.safeMode !== false ? 'green' : 'secondary', () => {
      s.settings.safeMode = !(s.settings.safeMode !== false);
      app.save();
      app.sfx.play('click');
      app.toastMsg(s.settings.safeMode ? '押注保护已开启' : '押注保护已关闭，请理性游戏', 'info');
    });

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
    app.panel(14, y, 452, 188, { fill: '#eef3e4', border: '#b8c9aa', radius: 14, line: 2, lift: 2, shadow: 'rgba(43,35,32,0.08)' });
    app.text('关于这个版本', 30, y + 24, { size: 14, weight: 800, color: '#3f6b4f', baseline: 'middle' });
    app.paragraph(
      `溪桥小农庄 v${GAME.version}（内部体验版）。\n· 种田 + 鱼塘钓鱼 + 后山远征 + 银行周转 + 村口棋牌室押注。\n· 押注玩法仅使用游戏内金币，不涉及真实货币、不可提现；正式上架前会改为合规形式。\n· 存档保存于当前浏览器；清缓存/换设备会丢失。`,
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
      '3000 金币的创业贷全部还清。地是你的，塘是你的，老屋也是你的了。爷爷的旧信里写着：地不多，慢慢种。',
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
      x: x + 50, y: y + h - 84, w: w - 100, h: 46, label: '继续悠闲经营', style: 'primary', size: 16,
      onClick: () => {
        app.closeModal();
        app.toastMsg('从今天起，农场属于你。慢慢经营吧！', 'gold');
      },
    });
    app.text('之后不会再有还款日，可以继续种田、钓鱼、去棋牌室。', x + w / 2, y + h - 22, { size: 10.5, weight: 600, color: C.muted, align: 'center', baseline: 'middle' });
  });
}
