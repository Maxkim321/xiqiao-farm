// ---------------------------------------------------------------------------
// 游戏应用：标题、HUD、四个底部页签、弹窗栈与全局交互
// ---------------------------------------------------------------------------
import { Framework, W, H, C } from './framework.js';
import { Sfx } from './audio.js';
import { drawSprite, drawFish, fishOverride } from './sprites.js';
import { drawFarmScene, drawLandscape } from './farm.js';
import * as A from '../core/actions.js';
import {
  newGame, saveGame, loadGame, clearSave, getLevelInfo, getWeather,
  getNextUnpaidInstallment, getDueToday, getTotalDebt, getActiveCompanion,
} from '../core/state.js';
import {
  GAME, CROPS, FISH, ITEMS, MATERIALS, ENEMIES, COMPANIONS, LEVELS,
  DAILY_TASKS, SIGN_IN_REWARDS, WEATHERS, LOAN_PRODUCTS, WHEEL_SEGMENTS,
  WHEEL_META, RACE_FISH, CHALLENGE_DEBT, STORY, TIPS,
} from '../core/data.js';
import * as P1 from './panels_core.js';
import * as P2 from './panels_play.js';

const easeOutCubic = (t) => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);

export class App extends Framework {
  constructor(canvas) {
    super(canvas);
    this.sfx = new Sfx();
    this.clickHook = () => this.sfx.play('click');
    this.state = null;
    this.saved = loadGame();
    this.screen = 'title';
    this.tab = 'farm';
    this.modals = [];
    this.handlers = {};
    this.hudCoinsShown = null;
    this._lastTs = 0;
    this._timeAcc = 0;
  }

  // ------------------------------ 状态与存档 ---------------------------------
  save() {
    if (!this.state) return;
    this.sfx.enabled = this.state.settings?.sfx !== false;
    saveGame(this.state);
    this.saved = this.state;
  }

  toastMsg(msg, kind = 'info') {
    this.toast(msg, { kind });
  }

  handleResult(result, { silentError = false } = {}) {
    if (!result || result.ok === false) {
      if (!silentError) {
        this.toastMsg(result?.msg || '这样做不行', 'error');
        this.sfx.play('error');
      }
      return false;
    }
    if (result.levelUp?.leveledUp) this.onLevelUp(result.levelUp);
    this.save();
    return true;
  }

  onLevelUp(info) {
    const unlocks = (info.unlocked || []).map((u) => u.unlock).filter(Boolean);
    this.toastMsg(`升级到 Lv.${info.level}！${unlocks.length ? '解锁：' + unlocks.join('、') : ''}`, 'gold');
    this.sfx.play('levelup');
    this.confetti(W / 2, 190, 44);
  }

  /** 检查是否完成承包（调用方在还款成功后调用） */
  maybeShowVictory(result) {
    if (result?.challengeCompleted && this.state.mode === 'challenge') {
      if (!this.state.flags.victoryShown) {
        this.state.flags.victoryShown = true;
        this.save();
        this.sfx.play('bigwin');
        this.confetti(W / 2, 260, 64);
        this.openModal({ type: 'victory' });
        return true;
      }
    }
    return false;
  }

  setTab(tab) {
    if (this.tab === tab) return;
    this.tab = tab;
    this.sfx.play('click');
  }

  // ------------------------------ 标题 / 新游戏 -------------------------------
  requestNewGame(mode) {
    if (this.saved) {
      this.openModal({ type: 'confirmNew', mode });
    } else {
      this.startNew(mode);
    }
  }

  startNew(mode) {
    this.state = newGame(mode);
    this.screen = 'game';
    this.modals = [];
    this.scrollOffsets = {};
    this.tab = 'farm';
    this.save();
    this.sfx.play('open');
    this.openModal({ type: 'intro' });
  }

  continueGame() {
    const data = this.saved || loadGame();
    if (!data) {
      this.toastMsg('存档读取失败', 'error');
      return;
    }
    this.state = data;
    this.screen = 'game';
    this.modals = [];
    this.scrollOffsets = {};
    this.tab = 'farm';
    this.sfx.enabled = this.state.settings?.sfx !== false;
    this.sfx.play('open');
    if (this.state.flags?.gameOver) {
      this.openModal({ type: 'gameover', reason: 'continue' });
    }
  }

  drawTitle() {
    const ctx = this.ctx;
    drawLandscape(this, { interactive: false });
    // 底部渐深，让菜单更清晰
    const g = ctx.createLinearGradient(0, 420, 0, H);
    g.addColorStop(0, 'rgba(24,40,30,0)');
    g.addColorStop(0.55, 'rgba(24,40,30,0.32)');
    g.addColorStop(1, 'rgba(20,32,26,0.72)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 420, W, H - 420);

    const cx = W / 2;
    // 标题底板
    ctx.fillStyle = 'rgba(43,35,32,0.38)';
    this.roundRectPath(40, 194, 400, 136, 28);
    ctx.fill();
    this.strokeRoundRect(40, 194, 400, 136, 28, 'rgba(255,247,232,0.22)', 2);
    // 标题
    this.text('溪桥小农庄', cx, 254, {
      size: 54, weight: 900, color: '#fff7e8', align: 'center', baseline: 'middle', stroke: '#234030', strokeWidth: 12,
    });
    this.text('溪桥小农庄', cx, 254, {
      size: 54, weight: 900, color: '#ffe08a', align: 'center', baseline: 'middle',
    });
    // 标题两侧像素装饰
    drawSprite(ctx, 'crop_radish', 74, 246, { scale: 2.2 });
    drawSprite(ctx, 'crop_strawberry', 74, 300, { scale: 1.9 });
    drawSprite(ctx, 'crop_pumpkin', 406, 248, { scale: 2.1 });
    drawSprite(ctx, 'crop_cloudrice', 406, 300, { scale: 1.9 });
    this.text('回村承包 · 内部体验版', cx, 304, {
      size: 15, weight: 700, color: '#fff7e8', align: 'center', baseline: 'middle',
    });

    const saved = this.saved;
    let y = 468;
    if (saved) {
      const label = `继续经营 · 第 ${saved.day} 天`;
      this.button({
        x: 84, y, w: 312, h: 64, label, style: 'primary', size: 20,
        sub: saved.mode === 'challenge' ? '回村承包 · 21 天还清 3000' : '悠闲模式',
        onClick: () => this.continueGame(),
      });
      y += 80;
      this.button({
        x: 84, y, w: 312, h: 50, label: '新的承包（21 天还清）', style: 'secondary', size: 16,
        onClick: () => this.requestNewGame('challenge'),
      });
      y += 60;
      this.button({
        x: 84, y, w: 312, h: 46, label: '悠闲模式（无债务）', style: 'secondary', size: 15,
        onClick: () => this.requestNewGame('cozy'),
      });
    } else {
      this.button({
        x: 84, y, w: 312, h: 74, label: '回村承包', style: 'primary', size: 24,
        sub: '21 天还清 3000 金币 · 有压力', onClick: () => this.requestNewGame('challenge'),
      });
      y += 92;
      this.button({
        x: 84, y, w: 312, h: 60, label: '悠闲模式', style: 'secondary', size: 19,
        sub: '无债务压力 · 慢慢种田', onClick: () => this.requestNewGame('cozy'),
      });
    }
    this.text(
      `内部体验版 v${GAME.version} · 所有押注仅使用游戏内金币，不涉及真实货币`,
      cx, H - 26, { size: 11, weight: 600, color: 'rgba(255,247,232,0.82)', align: 'center', baseline: 'middle' }
    );
  }

  // ------------------------------ 弹窗栈 -------------------------------------
  openModal(modal) {
    modal._anim = 0;
    this.modals.push(modal);
    this.sfx.play('open');
  }

  closeModal() {
    const m = this.modals.pop();
    if (m) this.sfx.play('close');
  }

  replaceModal(modal) {
    this.modals.pop();
    modal._anim = 0.5;
    this.modals.push(modal);
  }

  topModal() {
    return this.modals.length ? this.modals[this.modals.length - 1] : null;
  }

  /** 通用底部抽屉外框；drawBody(bodyY, bodyH) 使用绝对坐标（内容起始在 bodyY） */
  sheet(modal, opts, drawBody) {
    const ctx = this.ctx;
    const anim = modal._anim ?? 1;
    const ease = easeOutCubic(anim);
    ctx.fillStyle = `rgba(24,18,12,${0.58 * anim})`;
    ctx.fillRect(0, 0, W, H);
    const closeable = opts.closeable !== false;
    const top = opts.top ?? 92;
    const y = top + (1 - ease) * 44;

    // 点击遮罩关闭（只在上方遮罩区有效）
    this.addHit(`backdrop:${modal.type}`, 0, 0, W, H, (p) => {
      if (closeable && p.y < top) this.closeModal();
    }, { sound: 'none' });
    // 抽屉空白区拦截，避免点穿到下层
    this.addHit(`sheetBlock:${modal.type}`, 0, top, W, H - top, () => {}, { sound: 'none' });

    // 外框
    this.fillRoundRect(0, y, W, H - y + 16, [26, 26, 0, 0], '#5c4130');
    this.fillRoundRect(3, y + 3, W - 6, H - y + 16, [24, 24, 0, 0], C.cream);
    // 拖动把手
    this.fillRoundRect(W / 2 - 22, y + 10, 44, 5, 2.5, 'rgba(122,90,62,0.35)');
    // 标题
    this.text(opts.title || '', 22, y + 44, { size: 21, weight: 800, color: C.ink });
    if (opts.sub) {
      const tw = opts.title ? this.measure(opts.title, 21, 800) : 0;
      this.text(opts.sub, 22 + tw + 10, y + 44, { size: 12, weight: 600, color: C.muted });
    }
    if (closeable) {
      this.roundButton({
        x: W - 34, y: y + 32, r: 16, label: '×', size: 20,
        onClick: () => this.closeModal(),
      });
    }
    const bodyY = y + 62;
    const bodyH = H - bodyY - 10;
    this._sheet = { y, bodyY, bodyH, ease };
    if (opts.scroll) {
      this.beginScroll(opts.scroll.id || modal.type, 0, bodyY, W, bodyH, opts.scroll.contentH);
      drawBody(bodyY, bodyH, y);
      this.endScroll();
    } else {
      drawBody(bodyY, bodyH, y);
    }
    this._sheet = null;
  }

  /** 居中对话框 */
  dialog(modal, opts, drawBody) {
    const ctx = this.ctx;
    const anim = modal._anim ?? 1;
    const ease = easeOutCubic(anim);
    ctx.fillStyle = `rgba(24,18,12,${0.62 * anim})`;
    ctx.fillRect(0, 0, W, H);
    const w = opts.w ?? 400;
    const h = opts.h ?? 230;
    const x = (W - w) / 2;
    const y = (opts.y ?? 300) + (1 - ease) * 26;
    const closeable = opts.closeable !== false;
    this.addHit(`backdrop:${modal.type}`, 0, 0, W, H, () => {
      if (closeable) this.closeModal();
    }, { sound: 'none' });
    this.panel(x, y, w, h, { fill: C.cream, border: C.border, radius: 20, line: 3, lift: 5 });
    if (opts.title) this.text(opts.title, x + 24, y + 42, { size: 21, weight: 800, color: C.ink });
    if (opts.sub) this.text(opts.sub, x + 24, y + 64, { size: 12, weight: 600, color: C.muted });
    if (closeable) {
      this.roundButton({ x: x + w - 28, y: y + 30, r: 15, label: '×', size: 18, onClick: () => this.closeModal() });
    }
    this.addHit(`dlgBlock:${modal.type}`, x, y, w, h, () => {}, { sound: 'none' });
    drawBody(x, y, w, h);
  }

  drawModals() {
    const top = this.topModal();
    if (!top) return;
    this.drawModal(top);
  }

  drawModal(modal) {
    switch (modal.type) {
      case 'intro': P1.drawIntro(this, modal); break;
      case 'confirmNew': P1.drawConfirmNew(this, modal); break;
      case 'seed': P1.drawSeed(this, modal); break;
      case 'expand': P1.drawExpand(this, modal); break;
      case 'pond': P1.drawPond(this, modal); break;
      case 'fry': P1.drawFry(this, modal); break;
      case 'item': P1.drawItem(this, modal); break;
      case 'bank': P1.drawBank(this, modal); break;
      case 'codex': P1.drawCodex(this, modal); break;
      case 'settings': P1.drawSettings(this, modal); break;
      case 'dayEnd': P1.drawDayEnd(this, modal); break;
      case 'settlement': P1.drawSettlement(this, modal); break;
      case 'gameover': P1.drawGameover(this, modal); break;
      case 'victory': P1.drawVictory(this, modal); break;
      case 'confirm': P1.drawConfirm(this, modal); break;
      case 'expedition': P2.drawExpedition(this, modal); break;
      case 'expResult': P2.drawExpResult(this, modal); break;
      case 'casino': P2.drawCasino(this, modal); break;
      case 'wheel': P2.drawWheel(this, modal); break;
      case 'race': P2.drawRace(this, modal); break;
      case 'fishing': P2.drawFishing(this, modal); break;
      default: break;
    }
  }

  // ------------------------------ 图标绘制 -----------------------------------
  drawItemIcon(itemId, cx, cy, scale = 2) {
    const item = ITEMS[itemId];
    if (!item) return;
    if (item.kind === 'fish') drawFish(this.ctx, itemId, cx, cy, { scale: Math.max(1.2, scale * 0.95) });
    else if (item.kind === 'crop') drawSprite(this.ctx, `crop_${itemId}`, cx, cy, { scale: scale * 1.05 });
    else drawSprite(this.ctx, `item_${itemId}`, cx, cy, { scale });
  }

  // ------------------------------ HUD / 页签 ----------------------------------
  drawHud() {
    const s = this.state;
    const ctx = this.ctx;
    const lvl = getLevelInfo(s);
    // 顶部面板
    this.panel(8, 8, 464, 54, { fill: C.cream, border: C.border, radius: 16, line: 2.5, lift: 3 });
    // 等级徽章
    this.fillRoundRect(14, 15, 48, 40, 12, C.green);
    this.fillRoundRect(16, 17, 44, 22, 10, '#4f8061');
    this.text('Lv', 38, 26, { size: 10, weight: 700, color: '#cfe4d3', align: 'center', baseline: 'middle' });
    this.text(String(lvl.level), 38, 42, { size: 17, weight: 900, color: C.cream, align: 'center', baseline: 'middle' });
    // 天数 + 天气
    this.text(`第 ${s.day} 天`, 72, 29, { size: 16, weight: 800, color: C.ink, baseline: 'middle' });
    const wname = getWeather(s).name;
    const wx = 72 + this.measure(`第 ${s.day} 天`, 16, 800) + 8;
    this.pill(wx, 18, 40, 22, { fill: s.weather === 'sunny' ? '#ffe3a3' : s.weather === 'rainy' ? '#cfe8f3' : '#e3efd2', text: wname, color: '#4a3a28', size: 11 });
    // 经验条
    this.progressBar(72, 42, 76, 7, lvl.progress, { bg: 'rgba(43,35,32,0.14)', fill: C.leafDark });
    this.text(lvl.next ? `${lvl.xpInto}/${lvl.xpNeed}` : '满级', 154, 46, { size: 10, weight: 700, color: C.muted, baseline: 'middle' });
    // 金币
    this.fillRoundRect(242, 16, 152, 38, 19, '#4a3626');
    this.fillRoundRect(244, 18, 148, 16, 14, 'rgba(255,255,255,0.08)');
    drawSprite(ctx, 'coin', 262, 35, { scale: 2 });
    const coinsTxt = String(s.coins);
    this.text(coinsTxt, 282, 36, { size: 18, weight: 800, color: '#ffe08a', baseline: 'middle' });
    // 设置
    this.roundButton({ x: 432, y: 35, r: 17, label: '⚙', size: 18, onClick: () => this.openModal({ type: 'settings' }) });

    // 第二条：债务/天气 信息条
    this.fillRoundRect(8, 66, 464, 24, 12, 'rgba(43,35,32,0.58)');
    let leftTxt = '';
    let leftColor = C.cream;
    if (s.mode === 'challenge' && !s.flags.challengeWon) {
      const next = getNextUnpaidInstallment(s);
      if (next) {
        const left = next.dueDay - s.day;
        if (left <= 0) { leftTxt = `今天还款日 · 应还 ${next.amount} 金币`; leftColor = '#ffb3a8'; }
        else { leftTxt = `还款日 第${next.dueDay}天 · 应还 ${next.amount}（还有 ${left} 天）`; leftColor = '#ffe08a'; }
      } else { leftTxt = '承包期结束 · 农场属于你'; }
    } else if (s.mode === 'challenge') {
      leftTxt = `农场已属于你 · 当前欠款 ${getTotalDebt(s)}`;
      leftColor = '#d6eab0';
    } else {
      leftTxt = '悠闲模式 · 慢慢经营';
      leftColor = '#d6eab0';
    }
    this.text(leftTxt, 18, 79, { size: 11.5, weight: 700, color: leftColor, baseline: 'middle' });
    const w = getWeather(s);
    this.text(`${w.name}：${w.short}`, 470, 79, { size: 11, weight: 600, color: 'rgba(255,247,232,0.85)', align: 'right', baseline: 'middle' });
  }

  drawTabBar() {
    const ctx = this.ctx;
    ctx.fillStyle = '#3b2b20';
    ctx.fillRect(0, 794, W, 60);
    ctx.fillStyle = '#6b4a30';
    ctx.fillRect(0, 794, W, 3);
    const tabs = [
      { id: 'farm', label: '农场' },
      { id: 'barn', label: '仓库' },
      { id: 'orders', label: '订单' },
      { id: 'village', label: '村口' },
    ];
    const tw = W / 4;
    tabs.forEach((tab, i) => {
      const x = i * tw;
      const cx = x + tw / 2;
      const active = this.tab === tab.id;
      if (active) {
        this.fillRoundRect(x + 8, 801, tw - 16, 46, 14, '#fff1d8');
      }
      this.drawTabIcon(tab.id, cx, 819, active);
      this.text(tab.label, cx, 842, {
        size: 11.5, weight: active ? 800 : 600,
        color: active ? '#4a3320' : 'rgba(255,247,232,0.78)', align: 'center', baseline: 'middle',
      });
      // 红点：可交付订单
      if (tab.id === 'orders') {
        const n = this.state.orders.filter((o) => !o.done && A.orderHasItems(this.state, o)).length;
        if (n > 0) {
          const bx = cx + 16;
          const by = 807;
          ctx.fillStyle = C.red;
          ctx.beginPath();
          ctx.arc(bx, by, 8, 0, Math.PI * 2);
          ctx.fill();
          this.text(String(n), bx, by + 0.5, { size: 10, weight: 800, color: C.cream, align: 'center', baseline: 'middle' });
        }
      }
      this.addHit(`tab:${tab.id}`, x, 796, tw, 58, () => this.setTab(tab.id), {});
    });
  }

  drawTabIcon(tab, cx, cy, active) {
    const ctx = this.ctx;
    if (tab === 'farm') {
      drawSprite(ctx, 'crop_radish', cx, cy, { scale: 1.25 });
    } else if (tab === 'barn') {
      drawSprite(ctx, 'feed', cx, cy - 1, { scale: 1.5 });
    } else if (tab === 'orders') {
      // 小卷轴
      this.fillRoundRect(cx - 8, cy - 9, 16, 19, 3, active ? '#7a5a3e' : '#e8d8be');
      this.fillRoundRect(cx - 6, cy - 7, 12, 15, 2, '#fff7e8');
      ctx.fillStyle = active ? '#f4a259' : '#b79c7c';
      ctx.fillRect(cx - 4, cy - 4, 8, 1.6);
      ctx.fillRect(cx - 4, cy - 1, 8, 1.6);
      ctx.fillRect(cx - 4, cy + 2, 5, 1.6);
      ctx.fillStyle = C.red;
      ctx.beginPath();
      ctx.arc(cx + 3, cy + 5, 2.2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // 小房子
      ctx.fillStyle = active ? '#c96a41' : '#b79c7c';
      ctx.beginPath();
      ctx.moveTo(cx - 10, cy - 1);
      ctx.lineTo(cx, cy - 11);
      ctx.lineTo(cx + 10, cy - 1);
      ctx.closePath();
      ctx.fill();
      this.fillRoundRect(cx - 7, cy - 2, 14, 11, 1.5, active ? '#fff1d8' : '#e8d8be');
      ctx.fillStyle = active ? '#7a5a3e' : '#8f7a63';
      ctx.fillRect(cx - 2, cy + 3, 4, 6);
      ctx.fillStyle = active ? '#ffd27a' : '#c9b28c';
      ctx.fillRect(cx - 5, cy + 1, 2, 2);
      ctx.fillRect(cx + 3, cy + 1, 2, 2);
    }
  }

  // ------------------------------ 农场页 -------------------------------------
  getNextExpansion() {
    return A.getNextExpansion(this.state);
  }

  farmHandlers() {
    return {
      onPlotClick: (plot, cx, cy) => this.onPlotClick(plot, cx, cy),
      onPond: () => this.openModal({ type: 'pond' }),
      onExpedition: () => this.openModal({ type: 'expedition', bento: false }),
      onHouse: () => this.setTab('barn'),
      onExpand: () => this.openModal({ type: 'expand' }),
    };
  }

  onPlotClick(plot, cx, cy) {
    const s = this.state;
    if (!plot.cropId) {
      this.openModal({ type: 'seed', plotId: plot.id, cx, cy });
      return;
    }
    const crop = CROPS[plot.cropId];
    if (!crop) return;
    if (plot.growth >= crop.days) {
      const res = A.harvestPlot(s, plot.id);
      if (!this.handleResult(res)) return;
      this.sfx.play('harvest');
      this.floatText(cx, cy - 26, `+${res.qty} ${crop.name}`, { color: '#fff7e8', size: 16 });
      this.burst(cx, cy, '#8cc084', 9);
      if (res.first) {
        this.floatText(cx, cy - 50, `首次收获 +${res.firstBonus} 金币`, { color: C.gold, size: 13 });
      }
      this.save();
    } else if (!plot.watered) {
      const res = A.waterPlot(s, plot.id);
      if (!this.handleResult(res)) return;
      this.sfx.play('water');
      this.floatText(cx, cy - 22, '浇水 ✓', { color: '#c9eef6', size: 14 });
      this.burst(cx, cy, '#74bcc7', 6, { up: 10, speed: 50 });
      this.save();
    } else {
      this.toastMsg(`还要 ${crop.days - plot.growth} 天成熟，今天已经浇过水啦`, 'info');
      this.sfx.play('click');
    }
  }

  drawFarmTab() {
    const s = this.state;
    drawFarmScene(this, this.farmHandlers());
    // 上下文提示气泡（有 Toast 时让位）
    if (!this.toasts.length) {
      const hint = A.tutorialHint(s);
      const tw = Math.min(440, this.measure(hint, 12.5, 600) + 30);
      this.fillRoundRect((W - tw) / 2, 100, tw, 26, 13, 'rgba(43,35,32,0.62)');
      this.text(hint, W / 2, 114, { size: 12.5, weight: 600, color: C.cream, align: 'center', baseline: 'middle' });
    }

    // 浮动按钮：一键浇水 & 收工
    const hasDry = s.plots.some((p) => p.cropId && p.growth < CROPS[p.cropId].days && !p.watered);
    this.button({
      x: 74, y: 748, w: 150, h: 40, label: '一键浇水', icon: 'drop', iconScale: 1.5,
      style: hasDry ? 'light' : 'secondary', size: 14.5,
      onClick: () => {
        const res = A.waterAll(s);
        if (!res.ok) { this.toastMsg(res.msg, 'info'); this.sfx.play('click'); return; }
        this.handleResult(res);
        this.sfx.play('water');
        this.toastMsg(`给 ${res.count} 块地浇了水`, 'success');
      },
      id: 'farm:waterAll',
    });
    this.button({
      x: 268, y: 744, w: 140, h: 46, label: '收工睡觉', style: 'primary', size: 16.5,
      onClick: () => this.trySleep(), id: 'farm:sleep', badge: null,
    });
  }

  pressSleep() {
    // 保留给测试 / 快捷调用
    this.trySleep();
  }

  trySleep() {
    const s = this.state;
    const due = getDueToday(s);
    if (due) {
      this.openModal({ type: 'settlement', dueId: due.id });
      return;
    }
    this.openModal({ type: 'dayEnd' });
  }

  sleepAndAdvance() {
    const s = this.state;
    const res = A.advanceDay(s);
    if (!res.ok) {
      this.toastMsg(res.msg || '还睡不着', 'error');
      return;
    }
    // 关闭当前小结弹窗（及可能的其它弹窗）
    this.modals = [];
    this.save();
    this.sfx.play('open');
    const w = res.weatherInfo;
    this.toastMsg(`第 ${res.newDay} 天 · ${w.name}`, 'success');
    this.toastMsg(`${w.name}：${w.desc}`, 'info');
    if (res.maturedCrops > 0) this.toastMsg(`夜里 ${res.maturedCrops} 块地成熟了，去看看！`, 'gold');
    if (res.safetyNet > 0) this.toastMsg(`村委会送来补助 +${res.safetyNet} 金币`, 'gold');
    if (res.dueToday && res.dueToday.dueDay === res.newDay) {
      this.toastMsg(`今天是还款日：应还 ${res.dueToday.amount} 金币`, 'error');
    }
    // 新一天提示浮字
    this.floatText(W / 2, 300, `第 ${res.newDay} 天`, { size: 30, color: '#fff7e8', life: 1.4, rise: 24, stroke: 'rgba(43,35,32,0.8)' });
  }

  // ------------------------------ 仓库页 -------------------------------------
  drawBarnTab() {
    const s = this.state;
    const ctx = this.ctx;
    ctx.fillStyle = '#f4e7d0';
    ctx.fillRect(0, 0, W, H);
    // 顶部卡
    this.panel(12, 100, 456, 56, { fill: C.cream, border: C.border, radius: 16, lift: 3 });
    this.text('仓库', 28, 129, { size: 22, weight: 800, color: C.ink, baseline: 'middle' });
    const total = A.barnTotalValue(s);
    drawSprite(ctx, 'coin', 106, 130, { scale: 1.7 });
    this.text(`总价值 ${total}`, 118, 130, { size: 13, weight: 700, color: C.inkSoft, baseline: 'middle' });
    const entries = Object.entries(s.barn).filter(([, q]) => q > 0);
    this.button({
      x: 350, y: 111, w: 106, h: 34, label: '全部卖出', style: 'secondary', size: 13,
      disabled: total <= 0,
      onClick: () => {
        if (A.barnTotalValue(s) <= 0) return;
        this.openModal({
          type: 'confirm', title: '全部卖出？', confirmLabel: '全部卖出',
          message: `把仓库里的作物、鱼和材料全部卖掉，共 ${A.barnTotalValue(s)} 金币。\n（不会动用种子和鱼苗）`,
          onConfirm: () => {
            const res = A.sellAll(s);
            if (this.handleResult(res)) {
              this.sfx.play('coin');
              this.toastMsg(`卖出全部库存，获得 ${res.gain} 金币`, 'success');
              this.floatText(W / 2, 360, `+${res.gain} 金币`, { color: C.gold, size: 24 });
            }
          },
        });
      },
    });

    if (!entries.length) {
      this.panel(40, 300, 400, 150, { fill: C.cream, border: C.borderSoft, radius: 18, line: 2, lift: 2 });
      drawSprite(ctx, 'feed', W / 2, 342, { scale: 3 });
      this.text('仓库空空的', W / 2, 388, { size: 17, weight: 800, color: C.inkSoft, align: 'center', baseline: 'middle' });
      this.text('去农田收点菜，或者去鱼塘看看', W / 2, 414, { size: 12.5, weight: 500, color: C.muted, align: 'center', baseline: 'middle' });
      return;
    }

    const cellW = 140;
    const cellH = 116;
    const gap = 10;
    const x0 = 20;
    const rows = Math.ceil(entries.length / 3);
    const contentH = rows * (cellH + gap) + 16;
    this.beginScroll('barn', 0, 166, W, 622, contentH);
    entries.forEach(([id, qty], i) => {
      const item = ITEMS[id];
      if (!item) return;
      const col = i % 3;
      const row = Math.floor(i / 3);
      const x = x0 + col * (cellW + gap);
      const y = 166 + row * (cellH + gap);
      this.panel(x, y, cellW, cellH, { fill: C.cream, border: C.borderSoft, radius: 14, line: 2, lift: 2, shadow: 'rgba(43,35,32,0.10)' });
      this.drawItemIcon(id, x + cellW / 2, y + 38, 2.0);
      // 数量角标
      this.pill(x + cellW - 48, y + 8, 40, 20, { fill: '#4a3626', text: `×${qty}`, size: 11, color: '#ffe08a' });
      this.text(item.name, x + cellW / 2, y + 78, { size: 13.5, weight: 700, color: C.ink, align: 'center', baseline: 'middle' });
      this.text(`单价 ${item.sell}`, x + cellW / 2, y + 98, { size: 10.5, weight: 500, color: C.muted, align: 'center', baseline: 'middle' });
      this.addHit(`barn:${id}`, x, y, cellW, cellH, () => this.openModal({ type: 'item', itemId: id }), {});
    });
    this.endScroll();
  }

  // ------------------------------ 订单页 -------------------------------------
  drawOrdersTab() {
    const s = this.state;
    const ctx = this.ctx;
    ctx.fillStyle = '#f4e7d0';
    ctx.fillRect(0, 0, W, H);

    // 先算内容高度（和下面绘制逻辑保持一致）
    let cy = 104;
    cy += 28; // 标题
    cy += 3 * 126; // 三张订单卡
    cy += 16 + 28; // 任务标题
    cy += DAILY_TASKS.length * 58;
    cy += 16 + 28; // 签到标题
    cy += 74 + 50;
    const contentH = cy - 100 + 24;

    this.beginScroll('orders', 0, 100, W, 690, contentH);
    let y = 104;
    this.text('今日订单', 20, y + 16, { size: 18, weight: 800, color: C.ink, baseline: 'middle' });
    this.text('每天收工后刷新 · 交单比直接卖更赚', 108, y + 17, { size: 11.5, weight: 600, color: C.muted, baseline: 'middle' });
    y += 28;

    s.orders.forEach((order) => {
      const h = 116;
      const x = 16;
      this.panel(x, y, 448, h, { fill: C.cream, border: order.done ? C.borderSoft : C.border, radius: 16, line: 2.5, lift: 3 });
      // 订单标题
      this.text(order.done ? '已交付' : '村里人的订单', x + 18, y + 24, { size: 12.5, weight: 800, color: order.done ? C.muted : C.inkSoft, baseline: 'middle' });
      // 物品列表
      const rows = Math.min(2, order.items.length);
      order.items.forEach((it, idx) => {
        const item = ITEMS[it.id];
        if (!item) return;
        const iy = y + 48 + idx * 32;
        this.drawItemIcon(it.id, x + 32, iy, 1.35);
        this.text(item.name, x + 50, iy, { size: 14, weight: 700, color: C.ink, baseline: 'middle' });
        const have = s.barn[it.id] || 0;
        const enough = have >= it.qty;
        this.text(`${have}/${it.qty}`, x + 146, iy, {
          size: 12.5, weight: 800, color: enough ? '#3f7a53' : C.red, baseline: 'middle', align: 'right',
        });
      });
      if (order.items.length === 1) {
        this.text('订单任务 · 仓库里够数就能交', x + 18, y + 82, { size: 10.5, weight: 500, color: C.muted, baseline: 'middle' });
      }
      // 奖励
      drawSprite(ctx, 'coin', x + 250, y + 34, { scale: 1.6 });
      this.text(`+${order.coins}`, x + 262, y + 35, { size: 15, weight: 800, color: '#8a5a1c', baseline: 'middle' });
      this.text(`+${order.xp} 经验`, x + 250, y + 58, { size: 11, weight: 600, color: C.muted, baseline: 'middle' });
      // 按钮
      if (order.done) {
        this.pill(x + 340, y + 68, 88, 34, { fill: 'rgba(63,107,79,0.14)', text: '已完成 ✓', color: '#3f7a53', size: 12.5, border: 'rgba(63,107,79,0.35)' });
      } else {
        const can = A.orderHasItems(s, order);
        this.button({
          x: x + 334, y: y + 66, w: 98, h: 38, label: '交付', style: can ? 'primary' : 'secondary', size: 15,
          disabled: !can,
          onClick: () => {
            const res = A.deliverOrder(s, order.id);
            if (!this.handleResult(res)) return;
            this.sfx.play('order');
            this.confetti(x + 380, y + 50, 24);
            this.toastMsg(`订单完成！+${res.coins} 金币 · +${res.xp} 经验`, 'success');
          },
        });
      }
      y += 126;
    });

    y += 16;
    this.text('每日任务', 20, y + 16, { size: 18, weight: 800, color: C.ink, baseline: 'middle' });
    this.text('漏做不惩罚 · 每天收工后刷新', 108, y + 17, { size: 11.5, weight: 600, color: C.muted, baseline: 'middle' });
    y += 28;
    DAILY_TASKS.forEach((def) => {
      const task = s.daily.tasks.find((t) => t.id === def.id) || { progress: 0, claimed: false };
      const bh = 52;
      this.panel(16, y, 448, bh, { fill: C.cream, border: C.borderSoft, radius: 13, line: 2, lift: 2, shadow: 'rgba(43,35,32,0.10)' });
      this.text(def.name, 30, y + 24, { size: 13.5, weight: 700, color: C.ink, baseline: 'middle' });
      this.text(`奖励 ${def.coins} 金币 + ${def.xp} 经验`, 30, y + 42, { size: 10.5, weight: 500, color: C.muted, baseline: 'middle' });
      const done = task.progress >= def.target;
      this.progressBar(224, y + 16, 88, 8, Math.min(1, task.progress / def.target), { fill: done ? C.leaf : C.orange });
      this.text(`${Math.min(task.progress, def.target)}/${def.target}`, 318, y + 21, { size: 10.5, weight: 700, color: C.inkSoft, baseline: 'middle' });
      if (task.claimed) {
        this.pill(350, y + 13, 96, 26, { fill: 'rgba(63,107,79,0.12)', text: '已领取', color: '#7a8a78', size: 11.5 });
      } else if (done) {
        this.button({
          x: 350, y: y + 10, w: 96, h: 32, label: '领取', style: 'primary', size: 13,
          onClick: () => {
            const res = A.claimDailyTask(s, def.id);
            if (!this.handleResult(res)) return;
            this.sfx.play('coin');
            this.floatText(398, y, `+${res.coins} 金币`, { color: C.gold, size: 14 });
            this.toastMsg(`任务完成：+${res.coins} 金币 · +${res.xp} 经验`, 'success');
          },
        });
      } else {
        this.pill(350, y + 13, 96, 26, { fill: 'rgba(43,35,32,0.07)', text: '未完成', color: C.muted, size: 11.5 });
      }
      y += 58;
    });

    y += 16;
    this.text('每日签到', 20, y + 16, { size: 18, weight: 800, color: C.ink, baseline: 'middle' });
    this.text('7 天一轮 · 断签不惩罚', 108, y + 17, { size: 11.5, weight: 600, color: C.muted, baseline: 'middle' });
    y += 28;
    const idx = s.signIn.dayIndex % 7;
    const claimedToday = s.signIn.lastClaimDay === s.day;
    for (let i = 0; i < 7; i++) {
      const bw = 58;
      const bx = 19 + i * (bw + 5.5);
      const reward = SIGN_IN_REWARDS[i];
      const isPast = i < idx;
      const isCurrent = i === idx;
      const fill = isPast ? '#e6d5b8' : isCurrent ? '#fff1c9' : C.cream;
      this.panel(bx, y, bw, 66, { fill, border: isCurrent ? C.orangeDark : C.borderSoft, radius: 12, line: isCurrent ? 2.5 : 2, lift: 2, shadow: 'rgba(43,35,32,0.10)' });
      this.text(`第${i + 1}天`, bx + bw / 2, y + 15, { size: 9.5, weight: 700, color: isPast ? C.muted : C.inkSoft, align: 'center', baseline: 'middle' });
      drawSprite(ctx, 'coin', bx + bw / 2, y + 34, { scale: 1.5 });
      this.text(`${reward.coins}`, bx + bw / 2, y + 55, { size: 11.5, weight: 800, color: isPast ? C.muted : '#7a521c', align: 'center', baseline: 'middle' });
      if (isPast) {
        this.text('✓', bx + bw - 11, y + 12, { size: 12, weight: 800, color: '#3f7a53', align: 'center', baseline: 'middle' });
      }
    }
    y += 74;
    const reward = SIGN_IN_REWARDS[idx];
    this.button({
      x: 150, y, w: 180, h: 40, style: claimedToday ? 'secondary' : 'primary', size: 14.5,
      label: claimedToday ? '今天已签到' : `签到领取 +${reward.coins} 金币${reward.feed ? ` +${reward.feed} 饵料` : ''}`,
      disabled: claimedToday,
      onClick: () => {
        const res = A.claimSignIn(s);
        if (!this.handleResult(res)) return;
        this.sfx.play('coin');
        this.confetti(W / 2, y - 10, 20);
        this.toastMsg(`签到成功：第 ${res.dayNumber} 天，+${res.reward.coins} 金币`, 'success');
      },
    });
    y += 50;
    this.endScroll();
  }

  // ------------------------------ 村口页 -------------------------------------
  drawVillageTab() {
    const s = this.state;
    const ctx = this.ctx;
    ctx.fillStyle = '#f4e7d0';
    ctx.fillRect(0, 0, W, H);

    // 村口小景
    const hx = 16;
    const hy = 104;
    const hw = 448;
    const hh = 132;
    this.fillRoundRect(hx, hy, hw, hh, 18, '#5c4130');
    this.fillRoundRect(hx + 3, hy + 3, hw - 6, hh - 6, 15, '#a8dde0');
    // 小太阳
    const ctx2 = ctx;
    ctx2.save();
    this.roundRectPath(hx + 3, hy + 3, hw - 6, hh - 6, 15);
    ctx2.clip();
    ctx2.fillStyle = '#ffe08a';
    ctx2.beginPath();
    ctx2.arc(hx + hw - 62, hy + 36, 18, 0, Math.PI * 2);
    ctx2.fill();
    ctx2.fillStyle = '#fff2bd';
    ctx2.beginPath();
    ctx2.arc(hx + hw - 66, hy + 32, 9, 0, Math.PI * 2);
    ctx2.fill();
    // 远山
    ctx2.fillStyle = '#8db5a0';
    ctx2.beginPath();
    ctx2.moveTo(hx, hy + 92);
    ctx2.quadraticCurveTo(hx + 90, hy + 42, hx + 180, hy + 84);
    ctx2.quadraticCurveTo(hx + 300, hy + 44, hx + hw, hy + 88);
    ctx2.lineTo(hx + hw, hy + hh);
    ctx2.lineTo(hx, hy + hh);
    ctx2.closePath();
    ctx2.fill();
    // 草地
    ctx2.fillStyle = '#88b876';
    ctx2.fillRect(hx, hy + 96, hw, hh - 96);
    // 村屋
    const roofs = [
      [hx + 22, hy + 64, 54, 34, '#557a80', '#f1e2c6'],
      [hx + 86, hy + 54, 66, 46, '#6f4d37', '#f6e8cc'],
      [hx + 164, hy + 68, 52, 32, '#557a80', '#efe0c2'],
      [hx + 232, hy + 60, 58, 40, '#7a4c33', '#f6e8cc'],
      [hx + 304, hy + 70, 50, 30, '#557a80', '#efe0c2'],
      [hx + 366, hy + 62, 58, 38, '#6f4d37', '#f6e8cc'],
    ];
    for (const [rx, ry, rw, rh, roofCol, wallCol] of roofs) {
      ctx2.fillStyle = wallCol;
      ctx2.fillRect(rx, ry + rh * 0.42, rw, rh * 0.58);
      ctx2.fillStyle = roofCol;
      ctx2.beginPath();
      ctx2.moveTo(rx - 5, ry + rh * 0.45);
      ctx2.lineTo(rx + rw / 2, ry);
      ctx2.lineTo(rx + rw + 5, ry + rh * 0.45);
      ctx2.closePath();
      ctx2.fill();
      ctx2.fillStyle = '#7a5a3e';
      ctx2.fillRect(rx + rw * 0.42, ry + rh * 0.62, Math.max(5, rw * 0.16), rh * 0.38);
      ctx2.fillStyle = '#ffd98c';
      ctx2.fillRect(rx + rw * 0.14, ry + rh * 0.6, Math.max(4, rw * 0.12), Math.max(4, rh * 0.16));
      ctx2.fillRect(rx + rw * 0.72, ry + rh * 0.6, Math.max(4, rw * 0.12), Math.max(4, rh * 0.16));
    }
    ctx2.restore();
    // 标题压字
    const grad = ctx.createLinearGradient(hx, hy, hx, hy + hh);
    grad.addColorStop(0.45, 'rgba(20,30,25,0)');
    grad.addColorStop(1, 'rgba(20,30,25,0.55)');
    ctx.fillStyle = grad;
    this.roundRectPath(hx + 3, hy + 3, hw - 6, hh - 6, 15);
    ctx.fill();
    this.text('溪桥村口', hx + 22, hy + 108, { size: 24, weight: 900, color: '#fff7e8', baseline: 'middle', stroke: 'rgba(43,35,32,0.5)', strokeWidth: 4 });
    this.text('老周棋牌室 · 信用社 · 村务栏', hx + 132, hy + 110, { size: 11.5, weight: 600, color: 'rgba(255,247,232,0.86)', baseline: 'middle' });

    // 棋牌室卡
    const drawCasinoCard = () => {
      const y = 250;
      this.panel(16, y, 448, 112, { fill: C.cream, border: C.border, radius: 18, line: 2.5, lift: 4 });
      // 图标：小鱼王
      this.fillRoundRect(30, y + 20, 70, 70, 16, '#ffe6c2');
      drawSprite(ctx, 'fish_koi', 65, y + 55, { scale: 3, override: fishOverride('koi') });
      this.text('村口棋牌室', 114, y + 32, { size: 18, weight: 800, color: C.ink, baseline: 'middle' });
      this.text('鱼群转盘 · 鱼王大赛 · 渔获加码', 114, y + 56, { size: 12.5, weight: 600, color: C.inkSoft, baseline: 'middle' });
      this.pill(114, y + 70, 142, 22, { fill: 'rgba(232,103,90,0.14)', text: '内部体验版 · 仅游戏内金币', color: '#a8473d', size: 10 });
      // 今日手气
      const c = s.casino;
      const today = c.todayDay === s.day ? c.todayNet : 0;
      this.text(today === 0 ? '今日还未开张' : today > 0 ? `今日净赢 +${today}` : `今日净输 ${today}`, 440, y + 36, {
        size: 11, weight: 700, align: 'right', baseline: 'middle', color: today > 0 ? '#3f7a53' : today < 0 ? C.red : C.muted,
      });
      this.button({
        x: 322, y: y + 62, w: 124, h: 36, label: '进去看看', style: 'primary', size: 14,
        onClick: () => this.openModal({ type: 'casino' }),
      });
      this.addHit('village:casino', 16, y, 448, 108, () => this.openModal({ type: 'casino' }), { sound: 'none' });
    };
    drawCasinoCard();

    // 信用社卡
    const drawBankCard = () => {
      const y = 376;
      this.panel(16, y, 448, 112, { fill: C.cream, border: C.border, radius: 18, line: 2.5, lift: 4 });
      this.fillRoundRect(30, y + 20, 70, 70, 16, '#dcebd6');
      // 小银行图标
      ctx.fillStyle = '#3f6b4f';
      ctx.beginPath();
      ctx.moveTo(65, y + 32);
      ctx.lineTo(92, y + 46);
      ctx.lineTo(38, y + 46);
      ctx.closePath();
      ctx.fill();
      this.fillRoundRect(42, y + 48, 46, 26, 3, '#f6efd9');
      for (let i = 0; i < 3; i++) this.fillRoundRect(47 + i * 14, y + 50, 6, 20, 2, '#8cbf9a');
      this.fillRoundRect(40, y + 74, 50, 5, 2, '#3f6b4f');
      this.text('溪桥信用社', 114, y + 32, { size: 18, weight: 800, color: C.ink, baseline: 'middle' });
      const next = getNextUnpaidInstallment(s);
      let line1 = '暂无欠款 · 可申请周转贷';
      let line2 = '按时还款，信用比什么都值钱';
      let col = C.inkSoft;
      if (s.mode === 'challenge' && !s.flags.challengeWon && next) {
        const left = next.dueDay - s.day;
        line1 = `下一期：第 ${next.dueDay} 天还 ${next.amount} 金币`;
        line2 = left > 0 ? `还有 ${left} 天 · 当前欠款合计 ${getTotalDebt(s)}` : '今天到期！收工前记得还上';
        col = left <= 0 ? C.red : C.inkSoft;
      } else if (s.mode === 'challenge' && s.flags.challengeWon) {
        line1 = '承包期已结束 · 农场属于你';
        line2 = '可随时申请周转贷继续扩建';
        col = '#3f7a53';
      }
      this.text(line1, 114, y + 56, { size: 12.5, weight: 700, color: col, baseline: 'middle' });
      this.text(line2, 114, y + 78, { size: 11, weight: 500, color: C.muted, baseline: 'middle' });
      this.button({
        x: 322, y: y + 62, w: 124, h: 36, label: '去办理', style: 'green', size: 14,
        onClick: () => this.openModal({ type: 'bank' }),
      });
      this.addHit('village:bank', 16, y, 448, 108, () => this.openModal({ type: 'bank' }), { sound: 'none' });
    };
    drawBankCard();

    // 图鉴 / 设置 两个小卡
    const smallCard = (x, y, title, sub, iconDraw, onClick) => {
      this.panel(x, y, 216, 88, { fill: C.cream, border: C.border, radius: 16, line: 2.5, lift: 4 });
      this.fillRoundRect(x + 14, y + 18, 52, 52, 13, '#ffe6c2');
      iconDraw(x + 40, y + 44);
      this.text(title, x + 76, y + 34, { size: 15.5, weight: 800, color: C.ink, baseline: 'middle' });
      this.text(sub, x + 76, y + 56, { size: 10.5, weight: 600, color: C.muted, baseline: 'middle' });
      this.addHit(`village:${title}`, x, y, 216, 88, onClick, { sound: 'none' });
    };
    smallCard(16, 502, '图鉴', '看看收集进度', (cx, cy) => drawSprite(ctx, 'fish_koi', cx, cy, { scale: 2, override: fishOverride('koi') }), () => this.openModal({ type: 'codex' }));
    const codexCount = Object.values(s.codex.crops).filter((x) => x.discovered).length + Object.values(s.codex.fish).filter((x) => x.discovered).length;
    const codexTotal = Object.values(CROPS).length + Object.values(FISH).length;
    this.text(`${codexCount}/${codexTotal}`, 216, 570, { size: 10.5, weight: 700, color: '#8a5a1c', align: 'right', baseline: 'middle' });
    smallCard(248, 502, '设置', '音效 · 押注保护 · 存档', (cx, cy) => drawSprite(ctx, 'gear', cx, cy, { scale: 2.2 }), () => this.openModal({ type: 'settings' }));

    // 村口闲话
    this.panel(16, 606, 448, 96, { fill: '#fff1d8', border: C.borderSoft, radius: 16, line: 2, lift: 2, shadow: 'rgba(43,35,32,0.10)' });
    this.text('村口闲话', 30, 628, { size: 12, weight: 800, color: '#8a5a1c', baseline: 'middle' });
    const quote = this.pickQuote();
    this.paragraph(quote, 30, 640, 414, { size: 12.5, weight: 500, color: C.inkSoft, lineHeight: 21, maxLines: 2 });

    this.text(`内部体验版 v${GAME.version} · 仅游戏内金币 · 不涉及真实货币`, W / 2, 738, {
      size: 11, weight: 600, color: C.muted, align: 'center', baseline: 'middle',
    });
  }

  pickQuote() {
    const s = this.state;
    const quotes = [];
    if (s.mode === 'challenge' && !s.flags.challengeWon) {
      quotes.push('信用社小刘：还不上别硬扛，先来办个展期，利滚利可吓人了。');
      quotes.push('老周说：十赌九输，但鱼王不一样——它给八倍。');
    }
    quotes.push('村口阿花：新鲜的鱼我都收，鲤鱼红烧最香了。');
    quotes.push('老支书：地里的活儿急不得，慢慢来，日子长着呢。');
    quotes.push('小萝卜精：嘿嘿，后山的迷雾精灵身上有好种子！');
    quotes.push('路过的货郎：听说后山野猪王偶尔会带着阿黄一起溜达。');
    return quotes[(s.day + s.stats.harvests) % quotes.length];
  }

  // ------------------------------ 主循环 -------------------------------------
  update(dt) {
    this.dt = dt;
    for (const m of this.modals) {
      if (m._anim === undefined) m._anim = 1;
      m._anim = Math.min(1, m._anim + dt * 5.5);
    }
    const top = this.topModal();
    if (top) {
      if (top.type === 'fishing') P2.updateFishing(this, top, dt);
      else if (top.type === 'wheel') P2.updateWheel(this, top, dt);
      else if (top.type === 'race') P2.updateRace(this, top, dt);
    }
    this.updateFx(dt);
  }

  draw() {
    if (this.screen === 'title' || !this.state) {
      this.drawTitle();
      this.drawWorldFx();
      this.drawModals();
      this.drawToasts();
      return;
    }
    // 背景
    const ctx = this.ctx;
    ctx.fillStyle = '#f4e7d0';
    ctx.fillRect(0, 0, W, H);
    if (this.tab === 'farm') this.drawFarmTab();
    else if (this.tab === 'barn') this.drawBarnTab();
    else if (this.tab === 'orders') this.drawOrdersTab();
    else if (this.tab === 'village') this.drawVillageTab();
    this.drawHud();
    this.drawTabBar();
    this.drawWorldFx();
    this.drawModals();
    this.drawToasts();
  }

  start() {
    const loop = (ts) => {
      if (!this._lastTs) this._lastTs = ts;
      let dt = (ts - this._lastTs) / 1000;
      this._lastTs = ts;
      if (dt > 0.06) dt = 0.06;
      this.update(dt);
      this.beginFrame();
      this.draw();
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    // 调试入口（仅本地体验版）
    window.__farm = this;
  }
}
