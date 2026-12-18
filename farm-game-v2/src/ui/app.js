// ---------------------------------------------------------------------------
// 溪桥小农庄 v2 · 应用主体：标题、可操控村庄、HUD、摇杆/交互、弹窗栈
// ---------------------------------------------------------------------------
import { Framework, W, H, C, FONT_PIXEL, UI_THEME } from './framework.js';
import { Sfx } from './audio.js';
import { drawSprite, FISH_VISUAL, fishOverride } from './sprites.js';
import {
  buildWorld, drawWorld, findPath, canStand, nearestWalkableTile,
  getPlotRect, SPAWN, WORLD_W, WORLD_H, TS, COLS, ROWS, NPC_SPOTS, NET_SPOTS,
} from './world.js';
import * as A from '../core/actions.js';
import {
  newGame, saveGame, loadGame, clearSave, getLevelInfo, getWeather,
  getNextUnpaidInstallment, getDueToday, getTotalDebt, getSolarTerm,
  villageTitle, getActiveCompanion, pondSlots, isPaddyPlot, generateDeliveriesFor,
  estateInfo, getActiveVehicle, deliveryCarry,
} from '../core/state.js';
import {
  GAME, CROPS, FISH, ITEMS, PRODUCTS, RECIPES, ENEMIES, COMPANIONS, LEVELS,
  DAILY_TASKS, SIGN_IN_REWARDS, WEATHERS, LOAN_PRODUCTS, STORY, TIPS,
  SOLAR_TERMS, VILLAGE_REP, BAITS, RIVER_NETS,
} from '../core/data.js';
import * as P1 from './panels_core.js';
import * as P2 from './panels_play.js';
import * as P3 from './drive.js';
import * as NpcUI from './npc_panels.js';
import * as HillUI from './hill.js';
import * as GunUI from './gunfight.js';
import * as ElectroUI from './electro.js';
import { getActiveNpcs } from '../core/npcs.js';
import * as NetCore from '../core/nets.js';

const easeOutCubic = (t) => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const CAM_TOP = -170;

export class App extends Framework {
  constructor(canvas) {
    super(canvas);
    this.sfx = new Sfx();
    this.clickHook = () => this.sfx.play('click');
    this.world = buildWorld();
    this.state = null;
    this.saved = loadGame();
    this.titleState = newGame('challenge');
    this.titleCam = { x: 128, y: 14 };
    this.screen = 'title';
    this.modals = [];
    this.cam = { x: 0, y: 0 };
    this.joy = { active: false, id: null, dx: 0, dy: 0, kx: 0, ky: 0, ox: 84, oy: H - 92, maxR: 46 };
    this.keys = new Set();
    this.path = null;
    this.pendingInteract = null;
    this.focus = null;
    this.playerMoving = false;
    this.walkT = 0;
    this._lastTs = 0;
    this._posSaveT = 0;

    this.onPointerDown = (p, e) => this.handleWorldDown(p, e);
    this.onPointerMove = (p, e) => this.handleWorldMove(p, e);
    this.onPointerUp = (p, e) => this.handleWorldUp(p, e);
    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      this.keys.add(k);
      if (this.screen === 'game' && !this.topModal() && (k === 'e' || k === ' ' || k === 'enter')) {
        this.interact();
      }
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => { this.keys.clear(); this.sfx.suspend(); });
    window.addEventListener('focus', () => this.sfx.resume());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { this.keys.clear(); this.sfx.suspend(); }
      else this.sfx.resume();
    });
    window.addEventListener('pagehide', () => this.sfx.suspend());
    window.addEventListener('pageshow', () => this.sfx.resume());
    // 安卓壳 onPause/onResume 双保险钩子
    window.__farmAudioPause = () => this.sfx.suspend();
    window.__farmAudioResume = () => this.sfx.resume();
    this.onResize = () => { if (this.state?.player) this.centerCamera(true); };
    // 热更新可见提示：启动后异步查新版，只提示一次，不阻塞游玩
    setTimeout(() => this.checkUpdateToast(), 1800);
  }

  // ------------------------------ 状态与存档 ---------------------------------
  save() {
    if (!this.state) return;
    this.sfx.enabled = this.state.settings?.sfx !== false;
    this.sfx.setBgmEnabled(this.state.settings?.bgm !== false);
    saveGame(this.state);
    this.saved = this.state;
  }

  /** 查线上 version.json，有新版时 toast 提示（同版本只提示一次，失败静默） */
  async checkUpdateToast() {
    try {
      const url = location.hostname === 'appassets.androidplatform.net'
        ? 'https://maxkim321.github.io/xiqiao-farm/version.json'
        : 'version.json';
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      const remote = String(data?.version || '').trim();
      if (!remote || remote === GAME.version) return;
      const cmp = (a, b) => {
        const pa = a.split('.').map(Number); const pb = b.split('.').map(Number);
        for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
          if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
        }
        return 0;
      };
      if (cmp(remote, GAME.version) <= 0) return;
      const key = 'xiqiao_update_toast_' + remote;
      if (localStorage.getItem(key)) return;
      localStorage.setItem(key, '1');
      this.toast(`发现新版 v${remote}，正在后台下载，重启游戏后生效`, { kind: 'gold', duration: 4.5 });
    } catch { /* 离线或无更新文件：静默 */ }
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
    if (result.estateUp) {
      const t = result.estateUp;
      this.toastMsg(`庄园评级升级：${t.name}！${t.reward ? `奖励 +${t.reward} 金币` : ''}`, 'gold');
      this.sfx.play('levelup');
      this.confetti(W / 2, 200, 40);
    }
    this.save();
    return true;
  }

  onLevelUp(info) {
    const unlocks = (info.unlocked || []).map((u) => u.unlock).filter(Boolean);
    this.toastMsg(`升级到 Lv.${info.level}！${unlocks.length ? '解锁：' + unlocks.join('、') : ''}`, 'gold');
    this.sfx.play('levelup');
    this.confetti(W / 2, 200, 44);
  }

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

  getNextExpansion() {
    return A.getNextExpansion(this.state);
  }

  // ------------------------------ 标题 / 新游戏 -------------------------------
  requestNewGame(mode) {
    if (this.saved) this.openModal({ type: 'confirmNew', mode });
    else this.startNew(mode);
  }

  startNew(mode) {
    this.state = newGame(mode);
    this.screen = 'game';
    this.modals = [];
    this.scrollOffsets = {};
    this.path = null;
    this.pendingInteract = null;
    this.joy.active = false;
    this.centerCamera(true);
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
    if (!this.state.player) this.state.player = { x: SPAWN.x, y: SPAWN.y, dir: 'down', mode: 'walk' };
    this.screen = 'game';
    this.modals = [];
    this.scrollOffsets = {};
    this.path = null;
    this.pendingInteract = null;
    this.joy.active = false;
    this.centerCamera(true);
    this.sfx.enabled = this.state.settings?.sfx !== false;
    this.sfx.play('open');
    const unseenVersion = this.state.flags?.seenVersion !== GAME.version;
    if (this.state.flags?.gameOver) this.openModal({ type: 'gameover', reason: 'continue' });
    else if (!this.state.flags?.guideSeen) {
      // 自动弹一次手册即视为已看过；之后可从右上角「手册」随时再看
      this.state.flags.guideSeen = true;
      this.save();
      this.openModal({ type: 'guide' });
    } else if (unseenVersion) {
      // v2.6：旧版本存档刷新后自动弹一次「游戏公告」，看过即记下当前版本
      this.state.flags.seenVersion = GAME.version;
      this.save();
      this.openModal({ type: 'changelog' });
    }
  }

  centerCamera(instant = false) {
    const pl = this.state.player;
    const tx = clamp(pl.x - W / 2, 0, WORLD_W - W);
    const ty = clamp(pl.y - H * 0.56, CAM_TOP, WORLD_H - H);
    if (instant) { this.cam.x = tx; this.cam.y = ty; }
  }

  drawItemIcon(itemId, cx, cy, scale = 2) {
    const item = ITEMS[itemId];
    if (!item) return;
    const ctx = this.ctx;
    if (item.kind === 'fish') {
      const fv = FISH_VISUAL[itemId];
      if (fv) drawSprite(ctx, fv.sprite, cx, cy, { scale: Math.max(1.2, scale * 0.95), override: fishOverride(itemId) });
    } else if (item.kind === 'crop') {
      drawSprite(ctx, `crop_${itemId}`, cx, cy, { scale: scale * 1.05 });
    } else if (item.kind === 'material') {
      drawSprite(ctx, `item_${itemId}`, cx, cy, { scale });
    } else if (item.kind === 'product') {
      drawSprite(ctx, `product_${itemId}`, cx, cy, { scale: scale * 1.05 });
    }
  }

  // ------------------------------ 世界输入 -----------------------------------
  getPois() {
    const s = this.state;
    const list = [...this.world.pois];
    const nextExp = A.getNextExpansion(s);
    if (nextExp && s.plots.length < GAME.maxPlots) {
      const rect = getPlotRect(s.plots.length);
      list.push({ id: 'expand', label: '扩建', x: rect.cx, y: rect.cy + 30, r: 50, bubble: { x: rect.cx, y: rect.y - 10 }, dynamic: true });
    }
    // v2.2 村庄来客：行商 / 流动棋牌车 / 灰帽商人 / 讨债人（按当天排期与落脚点）
    for (const npc of getActiveNpcs(s)) {
      const spot = NPC_SPOTS[npc.spot] || NPC_SPOTS.plaza;
      list.push({
        id: 'npc:' + npc.id, label: npc.name, x: spot.x, y: spot.y + 16, r: 50,
        bubble: { x: spot.x, y: spot.y - 66 }, npc, dynamic: true,
      });
    }
    // v2.6 河边地笼（渔网）三个点位
    for (const sp of RIVER_NETS.spots) {
      const cfg = NET_SPOTS[sp.id];
      if (!cfg) continue;
      const st = NetCore.netStatus(s, sp.id);
      const label = st.state === 'ready' ? '收网' : st.state === 'soaking' ? '地笼·等明早' : '河边地笼';
      list.push({
        id: 'net:' + sp.id, label, x: cfg.x, y: cfg.y, r: cfg.r,
        bubble: { x: cfg.bx, y: cfg.by }, dynamic: true, netSpot: sp.id, netState: st.state,
      });
    }
    return list;
  }

  // ------------------------------ 操作布局（v2.5） ----------------------------
  /** 读取设置里的摇杆方式 / 按键大小 / 左右镜像 */
  controlCfg() {
    const st = this.state?.settings || {};
    const cs = Number(st.controlScale);
    const scale = (cs === 0.86 || cs === 1 || cs === 1.16) ? cs : 1;
    return {
      scale,
      mirror: st.mirrorControls === true,
      joyMode: st.joyMode === 'fixed' ? 'fixed' : 'dynamic',
    };
  }

  joyBase() {
    const cfg = this.controlCfg();
    return { x: cfg.mirror ? W - 84 : 84, y: H - 92, r: 48 * cfg.scale, maxR: 46 * cfg.scale, knob: 22 * cfg.scale };
  }

  interactButton() {
    const cfg = this.controlCfg();
    return { x: cfg.mirror ? 74 : 406, y: H - 96, r: 44 * cfg.scale };
  }

  /** 手指落点是否属于“移动区”：跟随模式下左下半区任意位置都算（镜像时换到右侧） */
  inJoyZone(p) {
    const cfg = this.controlCfg();
    if (cfg.joyMode === 'dynamic') {
      const side = cfg.mirror ? p.x > W - 280 : p.x < 280;
      return side && p.y > 360;
    }
    const side = cfg.mirror ? p.x > W - 210 : p.x < 210;
    return side && p.y > H - 254;
  }

  startJoy(p, pointerId) {
    const cfg = this.controlCfg();
    const base = this.joyBase();
    const j = this.joy;
    j.active = true; j.id = pointerId;
    j.dx = 0; j.dy = 0; j.kx = 0; j.ky = 0;
    j.maxR = base.maxR;
    if (cfg.joyMode === 'dynamic') {
      // 王者荣耀式：摇杆盘直接出现在手指按下的地方（贴边时夹回屏幕内）
      const r = base.r;
      j.ox = Math.max(r + 6, Math.min(W - r - 6, p.x));
      j.oy = Math.max(r + 6, Math.min(H - r - 12, p.y));
    } else {
      j.ox = base.x; j.oy = base.y;
    }
  }

  handleWorldDown(p, e) {
    const topM = this.topModal();
    if (this.screen === 'game' && this.state && topM && topM.type === 'hill') {
      return HillUI.onPointerDown(this, topM, p, e) === true;
    }
    if (this.screen !== 'game' || !this.state || topM) return false;
    if (this.pickHit(p.x, p.y)) return false;
    const wx = p.x + this.cam.x;
    const wy = p.y + this.cam.y;
    // 点中田地/POI → 走过去并交互（优先于摇杆，避免点气泡/田块时误触移动区）
    const s = this.state;
    let target = null;
    let bestD = 1e9;
    for (const plot of s.plots) {
      const rect = getPlotRect(plot.id);
      const d = Math.hypot(wx - rect.cx, wy - (rect.cy + 8));
      if (d < 46 && d < bestD) { bestD = d; target = { stand: { x: rect.cx, y: rect.cy + 30 }, interact: () => this.performFocus({ kind: 'plot', id: plot.id }) }; }
    }
    for (const poi of this.getPois()) {
      const db = Math.hypot(wx - poi.bubble.x, wy - poi.bubble.y);
      const dp = Math.hypot(wx - poi.x, wy - (poi.y - 10));
      const d = Math.min(db, dp);
      if (d < 46 && d < bestD) { bestD = d; target = { stand: { x: poi.x, y: poi.y }, interact: () => this.performFocus({ kind: 'poi', id: poi.id }) }; }
    }
    if (target) {
      const dist = Math.hypot(s.player.x - target.stand.x, s.player.y - target.stand.y);
      if (dist < 34) { target.interact(); return true; }
      this.walkTo(target.stand.x, target.stand.y, target.interact);
      return true;
    }
    if (this.inJoyZone(p)) {
      this.startJoy(p, e.pointerId);
      this.path = null;
      this.pendingInteract = null;
      return true;
    }
    this.walkTo(wx, wy, null);
    return true;
  }

  handleWorldMove(p, e) {
    const topM = this.topModal();
    if (topM && topM.type === 'hill') { HillUI.onPointerMove(this, topM, p, e); return; }
    if (!this.joy.active || e.pointerId !== this.joy.id) return;
    const base = this.joyBase();
    const cx = Number.isFinite(this.joy.ox) ? this.joy.ox : base.x;
    const cy = Number.isFinite(this.joy.oy) ? this.joy.oy : base.y;
    let dx = p.x - cx;
    let dy = p.y - cy;
    const len = Math.hypot(dx, dy);
    const maxR = this.joy.maxR || base.maxR;
    if (len > maxR) { dx = (dx / len) * maxR; dy = (dy / len) * maxR; }
    this.joy.kx = dx; this.joy.ky = dy;
    this.joy.dx = dx / maxR;
    this.joy.dy = dy / maxR;
  }

  handleWorldUp(p, e) {
    const topM = this.topModal();
    if (topM && topM.type === 'hill') { HillUI.onPointerUp(this, topM, p, e); return; }
    if (!this.joy.active || e.pointerId !== this.joy.id) return;
    this.joy.active = false;
    this.joy.id = null;
    this.joy.dx = 0; this.joy.dy = 0; this.joy.kx = 0; this.joy.ky = 0;
  }

  walkTo(wx, wy, onArrive = null) {
    const s = this.state;
    const path = findPath(this.world, s.player.x, s.player.y, wx, wy);
    this.pendingInteract = onArrive;
    if (!path.length) {
      const d = Math.hypot(s.player.x - wx, s.player.y - wy);
      if (d < 26 && onArrive) { this.pendingInteract = null; onArrive(); }
      return;
    }
    this.path = path;
    this.joy.dx = 0; this.joy.dy = 0; this.joy.kx = 0; this.joy.ky = 0;
  }

  // ------------------------------ 世界更新 -----------------------------------
  updateWorld(dt) {
    const s = this.state;
    const pl = s.player;
    if (!pl) return;

    // 输入向量：摇杆优先，其次键盘 WASD/方向键
    let ix = 0;
    let iy = 0;
    const joyMag = Math.hypot(this.joy.dx, this.joy.dy);
    if (joyMag > 0.15) { ix = this.joy.dx; iy = this.joy.dy; this.path = null; this.pendingInteract = null; }
    if (!ix && !iy && this.keys.size) {
      if (this.keys.has('a') || this.keys.has('arrowleft')) ix -= 1;
      if (this.keys.has('d') || this.keys.has('arrowright')) ix += 1;
      if (this.keys.has('w') || this.keys.has('arrowup')) iy -= 1;
      if (this.keys.has('s') || this.keys.has('arrowdown')) iy += 1;
      if (ix || iy) { this.path = null; this.pendingInteract = null; }
    }
    const speed = pl.mode === 'trike' ? (getActiveVehicle(s).villageSpeed || 188) : 112;
    let moving = false;

    if (ix || iy) {
      const len = Math.hypot(ix, iy);
      ix /= len; iy /= len;
      this.movePlayer(ix * speed * dt, iy * speed * dt);
      moving = true;
      if (Math.abs(ix) > Math.abs(iy)) pl.dir = ix > 0 ? 'right' : 'left';
      else pl.dir = iy > 0 ? 'down' : 'up';
    } else if (this.path && this.path.length) {
      const wp = this.path[0];
      const dx = wp.x - pl.x;
      const dy = wp.y - pl.y;
      const d = Math.hypot(dx, dy);
      if (d < 4) {
        this.path.shift();
        if (!this.path.length) {
          this.path = null;
          const cb = this.pendingInteract;
          this.pendingInteract = null;
          if (cb) cb();
        }
      } else {
        const step = Math.min(d, speed * dt);
        this.movePlayer((dx / d) * step, (dy / d) * step);
        moving = true;
        if (Math.abs(dx) > Math.abs(dy)) pl.dir = dx > 0 ? 'right' : 'left';
        else pl.dir = dy > 0 ? 'down' : 'up';
      }
    }
    this.playerMoving = moving;
    if (moving) this.walkT += dt;

    // 相机跟随（帧率无关阻尼）
    const tx = clamp(pl.x - W / 2, 0, WORLD_W - W);
    const ty = clamp(pl.y - H * 0.56, CAM_TOP, WORLD_H - H);
    const k = 1 - Math.exp(-6 * dt);
    this.cam.x += (tx - this.cam.x) * k;
    this.cam.y += (ty - this.cam.y) * k;

    // 当前焦点
    this.focus = this.computeFocus();

    // 定期保存玩家位置
    this._posSaveT += dt;
    if (this._posSaveT > 2) {
      this._posSaveT = 0;
      this.save();
    }
  }

  movePlayer(dx, dy) {
    const pl = this.state.player;
    const nx = pl.x + dx;
    if (canStand(this.world, nx, pl.y, 7)) pl.x = nx;
    const ny = pl.y + dy;
    if (canStand(this.world, pl.x, ny, 7)) pl.y = ny;
  }

  plotLabel(plot) {
    if (!plot.cropId) return '播种';
    const crop = CROPS[plot.cropId];
    if (!crop) return '播种';
    if (plot.growth >= crop.days) return '收获';
    if (!plot.watered) return '浇水';
    return '查看';
  }

  computeFocus() {
    const s = this.state;
    const pl = s.player;
    let best = null;
    let bestScore = 1e9;
    for (const plot of s.plots) {
      const rect = getPlotRect(plot.id);
      const d = Math.hypot(pl.x - rect.cx, pl.y - (rect.cy + 20));
      if (d < 54 && d < bestScore) {
        bestScore = d;
        best = { kind: 'plot', id: plot.id, label: this.plotLabel(plot), bx: rect.cx, by: rect.y - 24 };
      }
    }
    for (const poi of this.getPois()) {
      const d = Math.hypot(pl.x - poi.x, pl.y - poi.y);
      let r = poi.r;
      if (d < r && d < bestScore) {
        let label = poi.label;
        const carryN = deliveryCarry(s).length;
        if (poi.id === 'trike') label = pl.mode === 'trike' ? '下车' : (carryN ? '出车送货' : '上车');
        else if (poi.id === 'gate') label = carryN ? '出发送货' : '村口';
        else if (poi.id === 'delivery' && carryN) label = '送货站·已装车';
        else if (poi.id === 'expand') label = '扩建';
        else if (poi.id === 'farm') label = '农田总览';
        else if (poi.id === 'shop') label = '农机店';
        else if (poi.id === 'npc:merchant') label = '行商老赵';
        else if (poi.id === 'npc:mobileCasino') label = '流动棋牌车';
        else if (poi.id === 'npc:blackMarket') label = '黑市';
        else if (poi.id === 'npc:collector') label = '讨债人';
        else if (poi.id === 'pond' && A.hasPaddyRice(s)) label = '鱼塘·共生中';
        bestScore = d;
        best = { kind: 'poi', id: poi.id, label, bx: poi.bubble.x, by: poi.bubble.y };
      }
    }
    return best;
  }

  interact() {
    if (!this.focus) {
      this.toastMsg('附近没有可以互动的东西，走近一点吧', 'info');
      return;
    }
    this.performFocus(this.focus);
  }

  performFocus(f) {
    if (!f) return;
    const s = this.state;
    if (f.kind === 'plot') {
      const plot = s.plots.find((p) => p.id === f.id);
      if (plot) this.handlePlot(plot);
    } else if (f.kind === 'poi') {
      this.handlePoi(f.id);
    }
  }

  // ------------------------------ 田地互动 -----------------------------------
  handlePlot(plot) {
    const s = this.state;
    const rect = getPlotRect(plot.id);
    if (!plot.cropId) {
      this.openModal({ type: 'seed', plotId: plot.id, wx: rect.cx, wy: rect.cy });
      return;
    }
    const crop = CROPS[plot.cropId];
    if (!crop) return;
    if (plot.growth >= crop.days) {
      const res = A.harvestPlot(s, plot.id);
      if (!this.handleResult(res)) return;
      this.sfx.play('harvest');
      this.floatWorld(rect.cx, rect.cy - 26, `+${res.qty} ${crop.name}`, { color: '#FFF4DC', size: 19 });
      this.burstWorld(rect.cx, rect.cy, '#8cc084', 10);
      if (res.bonuses?.length) {
        this.floatWorld(rect.cx, rect.cy - 54, res.bonuses.join(' · '), { color: C.orange, size: 15 });
      }
      if (res.first) this.floatWorld(rect.cx, rect.cy - 78, `首次收获 +${res.firstBonus} 金币`, { color: C.orange, size: 14 });
      this.save();
    } else if (!plot.watered) {
      const res = A.waterPlot(s, plot.id);
      if (!this.handleResult(res)) return;
      this.sfx.play('water');
      this.floatWorld(rect.cx, rect.cy - 20, '浇水 ✓', { color: '#c9eef6', size: 16 });
      this.burstWorld(rect.cx, rect.cy, '#74bcc7', 6, { up: 10, speed: 50 });
      this.save();
    } else {
      this.toastMsg(`还要 ${crop.days - plot.growth} 天成熟，今天已经浇过水啦`, 'info');
      this.sfx.play('click');
    }
  }

  handlePoi(id) {
    const s = this.state;
    const pl = s.player;
    switch (id) {
      case 'house': this.openModal({ type: 'house' }); break;
      case 'pond': this.openModal({ type: 'pond' }); break;
      case 'board': this.openModal({ type: 'orders' }); break;
      case 'workshop': this.openModal({ type: 'workshop' }); break;
      case 'delivery': this.openModal({ type: 'delivery' }); break;
      case 'shop': this.openModal({ type: 'shop' }); break;
      case 'farm': this.openModal({ type: 'farm' }); break;
      case 'bank': this.openModal({ type: 'bank' }); break;
      case 'casino': this.openModal({ type: 'casino' }); break;
      case 'hill': this.openModal({ type: 'expedition', bento: false }); break;
      case 'expand': this.openModal({ type: 'expand' }); break;
      case 'trike':
        if (pl.mode === 'trike') {
          pl.mode = 'walk';
          this.toastMsg('下了车，慢慢走吧', 'info');
          this.sfx.play('click');
        } else if (deliveryCarry(s).length) {
          this.openDriveModal();
          return;
        } else {
          pl.mode = 'trike';
          const veh = getActiveVehicle(s);
          this.toastMsg(`开上${veh.name}！移动更快，去送货站接单后可以出车送货`, 'success');
          this.sfx.play('jump');
        }
        this.save();
        break;
      case 'gate':
        if (deliveryCarry(s).length) {
          this.openDriveModal();
        } else {
          this.toastMsg('村口通往镇上：去送货站接单装车后回这儿出车；往南过木桥是村外野集，黑市在那儿。', 'info');
          this.sfx.play('click');
        }
        break;
      default:
        if (id && id.startsWith('net:')) {
          this.openModal({ type: 'nets', spotId: id.slice(4) });
          this.sfx.play('click');
          break;
        }
        if (id && id.startsWith('npc:')) {
          const npc = getActiveNpcs(s).find((n) => n.id === id.slice(4));
          if (!npc) { this.toastMsg('人已经走了', 'info'); break; }
          if (npc.modal === 'merchant') this.openModal({ type: 'merchant' });
          else if (npc.modal === 'wheel') this.openModal({ type: 'wheel' });
          else if (npc.modal === 'blackmarket') this.openModal({ type: 'blackmarket' });
          else if (npc.modal === 'collector') this.openModal({ type: 'collector' });
          else if (npc.modal === 'hill') this.openModal({ type: 'expedition', bento: false });
        }
        break;
    }
  }

  openDriveModal() {
    const s = this.state;
    if (!deliveryCarry(s).length) {
      this.toastMsg('先去送货站接单装车，再出发送货', 'info');
      return;
    }
    const veh = getActiveVehicle(s);
    this.openModal({ type: 'drive', vehicle: veh.id });
  }

  floatWorld(wx, wy, text, opts = {}) {
    this.floatText(wx - Math.round(this.cam.x), wy - Math.round(this.cam.y), text, opts);
  }

  burstWorld(wx, wy, color, count, opts = {}) {
    this.burst(wx - Math.round(this.cam.x), wy - Math.round(this.cam.y), color, count, opts);
  }

  // ------------------------------ 过夜 / 店铺 ---------------------------------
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
    this.modals = [];
    this.joy.active = false;
    this.path = null;
    this.pendingInteract = null;
    this.save();
    this.sfx.play('open');
    const w = res.weatherInfo;
    this.toastMsg(`第 ${res.newDay} 天 · ${getSolarTerm(s).name} · ${w.name}`, 'success');
    this.toastMsg(`${w.name}：${w.desc}`, 'info');
    if (res.maturedCrops > 0) this.toastMsg(`夜里 ${res.maturedCrops} 块地成熟了，去看看！`, 'gold');
    if (res.paddyRice) this.toastMsg('稻鱼共生：鱼塘里的鱼多长了 1 天', 'info');
    if (res.autoWatered > 0) this.toastMsg(`自动喷灌：给 ${res.autoWatered} 块地浇了水`, 'info');
    if (res.greenhouse) this.toastMsg('智能大棚：作物今晚多长了 1 天', 'info');
    if (res.returnedCarry > 0) this.toastMsg(`昨天没送完的 ${res.returnedCarry} 单货已退回仓库`, 'info');
    if (res.netsReady > 0) this.toastMsg(`河边有 ${res.netsReady} 个地笼有动静了，去收网看看！`, 'gold');
    if (res.safetyNet > 0) this.toastMsg(`村委会送来补助 +${res.safetyNet} 金币`, 'gold');
    if (res.dueToday && res.dueToday.dueDay === res.newDay) {
      this.toastMsg(`今天是还款日：应还 ${res.dueToday.amount} 金币`, 'error');
    }
    if (res.blackLoan) {
      const bl = res.blackLoan;
      this.toastMsg(`讨债人夜里来闹事！抢走 ${bl.confiscated} 金币${bl.repLoss ? `、村誉 -${bl.repLoss}` : ''}${bl.trampled ? `，还踩坏了${bl.trampled.cropName}田` : ''}（逾期第 ${bl.overdueDays} 天，欠款涨到 ${bl.due}）`, 'error');
      this.sfx.play('lose');
    }
    // 今日来客提示
    const npcs = getActiveNpcs(s);
    if (npcs.some((n) => n.id === 'mobileCasino')) this.toastMsg('流动棋牌车开进村了！带了一台鱼群转盘（今日限 5 次）', 'gold');
    if (npcs.some((n) => n.id === 'collector') && !res.blackLoan) this.toastMsg('讨债人堵在农田口了：今天是黑市借款到期日，赶紧去还钱！', 'error');
    else if (npcs.some((n) => n.id === 'merchant') && res.newDay === 2) this.toastMsg('行商老赵来村里了：每天换一个落脚点，卖些便宜特供', 'info');
  }

  // ------------------------------ 弹窗栈 -------------------------------------
  openModal(modal) {
    modal._anim = 0;
    this.modals.push(modal);
    this.joy.active = false;
    this.joy.id = null;
    this.joy.dx = 0; this.joy.dy = 0; this.joy.kx = 0; this.joy.ky = 0;
    this.path = null;
    this.pendingInteract = null;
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

  sheet(modal, opts, drawBody) {
    const ctx = this.ctx;
    const anim = modal._anim ?? 1;
    const ease = easeOutCubic(anim);
    ctx.fillStyle = `rgba(24,18,12,${0.6 * anim})`;
    ctx.fillRect(0, 0, W, H);
    const closeable = opts.closeable !== false;
    const top = opts.top ?? 92;
    const y = top + (1 - ease) * 44;

    this.addHit(`backdrop:${modal.type}`, 0, 0, W, H, (p) => {
      if (closeable && p.y < top) this.closeModal();
    }, { sound: 'none' });
    this.addHit(`sheetBlock:${modal.type}`, 0, top, W, H - top, () => {}, { sound: 'none' });

    this.fillRoundRect(0, y, W, H - y + 16, [24, 24, 0, 0], C.border);
    this.fillRoundRect(4, y + 4, W - 8, H - y + 16, [20, 20, 0, 0], C.paper);
    this.fillRoundRect(W / 2 - 24, y + 10, 48, 5, 2.5, 'rgba(90,58,34,0.35)');
    // 标题（像素字）
    this.pixel(opts.title || '', 22, y + 48, { size: 26, color: C.ink });
    if (opts.sub) {
      const tw = opts.title ? this.measurePixel(opts.title, 26) : 0;
      this.text(opts.sub, 22 + tw + 12, y + 48, { size: 15, weight: 500, color: C.muted });
    }
    if (closeable) {
      this.roundButton({ x: W - 36, y: y + 36, r: 18, label: '×', size: 22, onClick: () => this.closeModal() });
    }
    const bodyY = y + 66;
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

  dialog(modal, opts, drawBody) {
    const ctx = this.ctx;
    const anim = modal._anim ?? 1;
    const ease = easeOutCubic(anim);
    ctx.fillStyle = `rgba(24,18,12,${0.64 * anim})`;
    ctx.fillRect(0, 0, W, H);
    const w = opts.w ?? 408;
    const h = opts.h ?? 230;
    const x = (W - w) / 2;
    const y = (opts.y ?? 280) + (1 - ease) * 26;
    const closeable = opts.closeable !== false;
    this.addHit(`backdrop:${modal.type}`, 0, 0, W, H, () => {
      if (closeable) this.closeModal();
    }, { sound: 'none' });
    this.panel(x, y, w, h, { fill: C.paper, border: C.border, radius: 16, line: 3, lift: 5 });
    if (opts.title) this.pixel(opts.title, x + 24, y + 46, { size: 26, color: C.ink });
    if (opts.sub) this.text(opts.sub, x + 24, y + 70, { size: 15, weight: 500, color: C.muted });
    if (closeable) {
      this.roundButton({ x: x + w - 30, y: y + 32, r: 16, label: '×', size: 20, onClick: () => this.closeModal() });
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
      case 'guide': P1.drawGuide(this, modal); break;
      case 'confirmNew': P1.drawConfirmNew(this, modal); break;
      case 'confirm': P1.drawConfirm(this, modal); break;
      case 'seed': P1.drawSeed(this, modal); break;
      case 'barn': P1.drawBarn(this, modal); break;
      case 'expand': P1.drawExpand(this, modal); break;
      case 'pond': P1.drawPond(this, modal); break;
      case 'nets': P1.drawNets(this, modal); break;
      case 'changelog': P1.drawChangelog(this, modal); break;
      case 'fry': P1.drawFry(this, modal); break;
      case 'orders': P1.drawOrders(this, modal); break;
      case 'house': P1.drawHouse(this, modal); break;
      case 'workshop': P1.drawWorkshop(this, modal); break;
      case 'delivery': P1.drawDelivery(this, modal); break;
      case 'farm': P1.drawFarm(this, modal); break;
      case 'shop': P1.drawShop(this, modal); break;
      case 'item': P1.drawItem(this, modal); break;
      case 'bank': P1.drawBank(this, modal); break;
      case 'codex': P1.drawCodex(this, modal); break;
      case 'settings': P1.drawSettings(this, modal); break;
      case 'dayEnd': P1.drawDayEnd(this, modal); break;
      case 'settlement': P1.drawSettlement(this, modal); break;
      case 'gameover': P1.drawGameover(this, modal); break;
      case 'victory': P1.drawVictory(this, modal); break;
      case 'expedition': P2.drawExpedition(this, modal); break;
      case 'expResult': P2.drawExpResult(this, modal); break;
      case 'casino': P2.drawCasino(this, modal); break;
      case 'bj': P2.drawBJ(this, modal); break;
      case 'sicbo': P2.drawSicBo(this, modal); break;
      case 'baccarat': P2.drawBaccarat(this, modal); break;
      case 'fishing': P2.drawFishing(this, modal); break;
      case 'drive': P3.drawDrive(this, modal); break;
      case 'hill': HillUI.drawHill(this, modal); break;
      case 'gunfight': GunUI.drawGunfight(this, modal); break;
      case 'electro': ElectroUI.drawElectro(this, modal); break;
      case 'merchant': NpcUI.drawMerchant(this, modal); break;
      case 'wheel': NpcUI.drawWheel(this, modal); break;
      case 'blackmarket': NpcUI.drawBlackMarket(this, modal); break;
      case 'collector': NpcUI.drawCollector(this, modal); break;
      default: break;
    }
  }

  // ------------------------------ 标题绘制 -----------------------------------
  drawTitle() {
    const prevState = this.state;
    this.state = this.titleState;
    this.playerMoving = false;
    drawWorld(this, this.world, this.titleCam, this.t);
    this.state = prevState;

    const ctx = this.ctx;
    const g = ctx.createLinearGradient(0, 380, 0, H);
    g.addColorStop(0, 'rgba(24,32,24,0)');
    g.addColorStop(0.55, 'rgba(24,32,24,0.42)');
    g.addColorStop(1, 'rgba(20,26,20,0.78)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 380, W, H - 380);

    const cx = W / 2;
    // 标题木牌
    ctx.fillStyle = 'rgba(58,42,30,0.72)';
    this.roundRectPath(34, 136, 412, 148, 22);
    ctx.fill();
    this.strokeRoundRect(34, 136, 412, 148, 22, '#8a5a34', 5);
    this.strokeRoundRect(40, 142, 400, 136, 18, 'rgba(255,244,220,0.25)', 2);
    drawSprite(ctx, 'crop_radish', 66, 180, { scale: 2.2 });
    drawSprite(ctx, 'crop_strawberry', 68, 248, { scale: 2.0 });
    drawSprite(ctx, 'crop_pumpkin', 414, 182, { scale: 2.1 });
    drawSprite(ctx, 'crop_rice', 414, 248, { scale: 2.0 });
    this.pixel('溪桥小农庄', cx, 196, { size: 54, color: '#FFF4DC', align: 'center', baseline: 'middle', stroke: '#2B2318', strokeWidth: 12 });
    this.pixel('溪桥小农庄', cx, 196, { size: 54, color: '#F2B441', align: 'center', baseline: 'middle' });
    this.pixel(GAME.subtitle || '慢生活农场物语', cx, 256, { size: 20, color: '#FFF4DC', align: 'center', baseline: 'middle', stroke: 'rgba(43,35,24,0.8)', strokeWidth: 4 });

    const saved = this.saved;
    let y = 470;
    if (saved) {
      this.button({
        x: 78, y, w: 324, h: 68, label: `继续经营 · 第 ${saved.day} 天`, style: 'primary', size: 24,
        sub: saved.mode === 'challenge' ? '承包挑战 · 21 天还清 3000' : '悠闲模式 · 慢慢种田', onClick: () => this.continueGame(),
      });
      y += 86;
      this.button({ x: 78, y, w: 324, h: 52, label: '新的承包挑战', style: 'secondary', size: 19, onClick: () => this.requestNewGame('challenge') });
      y += 64;
      this.button({ x: 78, y, w: 324, h: 48, label: '新的悠闲模式', style: 'secondary', size: 18, onClick: () => this.requestNewGame('cozy') });
    } else {
      this.button({
        x: 70, y, w: 340, h: 78, label: '回村承包', style: 'primary', size: 28,
        sub: '接手爷爷的田和鱼塘 · 21 天还清 3000 金币', onClick: () => this.requestNewGame('challenge'),
      });
      y += 96;
      this.button({
        x: 70, y, w: 340, h: 64, label: '悠闲模式', style: 'secondary', size: 23,
        sub: '没有欠款 · 按自己的节奏慢慢种', onClick: () => this.requestNewGame('cozy'),
      });
    }
    this.text(`v${GAME.version} · 慢慢种，慢慢生活`, cx, H - 24, {
      size: 13, weight: 500, color: 'rgba(255,244,220,0.85)', align: 'center', baseline: 'middle',
    });
  }

  // ------------------------------ HUD 与操作控件 -------------------------------
  drawHud() {
    const s = this.state;
    const ctx = this.ctx;
    const lvl = getLevelInfo(s);
    // 顶栏
    this.panel(8, 8, 464, 56, { fill: C.paper, border: C.border, radius: 14, line: 3, lift: 3 });
    // 等级
    this.fillRoundRect(14, 14, 48, 42, 10, C.green);
    this.fillRoundRect(16, 16, 44, 20, 8, '#54803f');
    this.pixel('Lv', 38, 25, { size: 11, color: '#d6e6c9', align: 'center', baseline: 'middle' });
    this.pixel(String(lvl.level), 38, 43, { size: 20, color: '#FFF4DC', align: 'center', baseline: 'middle' });
    // 天数 + 节气
    const term = getSolarTerm(s);
    this.pixel(`第 ${s.day} 天`, 70, 30, { size: 21, color: C.ink, baseline: 'middle' });
    const dayW = this.measurePixel(`第 ${s.day} 天`, 21);
    this.pill(70 + dayW + 6, 19, 44, 22, { fill: '#a9c99a', text: term.name, color: '#233d1c', size: 13 });
    // 经验条
    this.progressBar(70, 44, 68, 8, lvl.progress, { bg: 'rgba(58,42,30,0.16)', fill: C.leafDark });
    this.pixel(lvl.next ? `${lvl.xpInto}/${lvl.xpNeed}` : '满', 144, 49, { size: 11, color: C.muted, baseline: 'middle' });
    // 金币
    this.fillRoundRect(238, 16, 156, 40, 12, '#4a3626');
    this.fillRoundRect(241, 19, 150, 16, 9, 'rgba(255,255,255,0.08)');
    drawSprite(ctx, 'coin', 260, 36, { scale: 2.2 });
    this.pixel(String(s.coins), 280, 37, { size: 23, color: '#F2B441', baseline: 'middle' });
    // 设置
    this.roundButton({ x: 436, y: 36, r: 19, label: '⚙', size: 20, onClick: () => this.openModal({ type: 'settings' }) });

    // 第二行信息条
    this.fillRoundRect(8, 70, 464, 28, 10, UI_THEME.borderDark);
    this.fillRoundRect(10.5, 72.5, 459, 23, 8, 'rgba(255,246,229,0.92)');
    let leftTxt = '';
    let leftColor = UI_THEME.ink;
    if (s.mode === 'challenge' && !s.flags.challengeWon) {
      const next = getNextUnpaidInstallment(s);
      if (next) {
        const left = next.dueDay - s.day;
        if (left <= 0) { leftTxt = `今天还款日 · 应还 ${next.amount} 金币`; leftColor = UI_THEME.danger; }
        else { leftTxt = `第${next.dueDay}天还款 ${next.amount} 金币 · 还有 ${left} 天`; leftColor = UI_THEME.accentDark; }
      } else leftTxt = '承包期结束 · 农场属于你';
    } else if (s.mode === 'challenge') {
      leftTxt = `农场已属于你 · 庄园：${estateInfo(s).tier.name}`;
      leftColor = UI_THEME.primaryDark;
    } else {
      const en = estateInfo(s);
      leftTxt = `${en.tier.name} · 庄园 ${en.pts} 分${en.next ? `（距下一级 ${en.next.pts - en.pts}）` : ''}`;
      leftColor = UI_THEME.primaryDark;
    }
    this.pixel(leftTxt, 20, 85, { size: 14, color: leftColor, baseline: 'middle' });
    const w = getWeather(s);
    this.text(`${w.name}：${w.short}`, 460, 85, { size: 14, weight: 600, color: UI_THEME.muted, align: 'right', baseline: 'middle' });

    // 快捷入口（右上方）：木牌底板 + 程序化像素图标 + 短文字 + 角标
    const qx = 216;
    const qy = 106;
    const quick = [
      { id: 'barn', label: '仓库', icon: 'barn', fn: () => this.openModal({ type: 'barn' }) },
      { id: 'orders', label: '订单', icon: 'scroll', badge: (s.orders || []).length || null, fn: () => this.openModal({ type: 'orders' }) },
      { id: 'codex', label: '图鉴', icon: 'book', fn: () => this.openModal({ type: 'codex' }) },
      { id: 'guide', label: '手册', icon: 'guide', fn: () => this.openModal({ type: 'guide' }) },
    ];
    quick.forEach((q, i) => {
      const bx = qx + i * 64;
      const pressed = this.activeHit && this.activeHit.id === 'quick:' + q.id;
      const by = qy + (pressed ? 2 : 0);
      this.fillRoundRect(bx, by + 3, 58, 52, 10, UI_THEME.borderDark);
      this.fillRoundRect(bx + 2.5, by + 2.5, 53, 47, 8, pressed ? UI_THEME.paperDark : UI_THEME.paper);
      this.drawQuickIcon(q.icon, bx + 29, by + 20);
      this.pixel(q.label, bx + 29, by + 42, { size: 14, color: UI_THEME.ink, align: 'center', baseline: 'middle' });
      if (q.badge) {
        this.ctx.fillStyle = UI_THEME.accent;
        this.ctx.beginPath(); this.ctx.arc(bx + 52, by + 4, 10, 0, Math.PI * 2); this.ctx.fill();
        this.pixel(String(q.badge), bx + 52, by + 5, { size: 12, color: '#FFF6E5', align: 'center', baseline: 'middle' });
      }
      this.addHit('quick:' + q.id, bx, qy, 58, 56, q.fn);
    });

    // 提示（纸条 toast 风格，不常驻压画面：左上角小纸条）
    if (!this.toasts.length) {
      const hint = A.tutorialHint(s);
      let hs = 13;
      let hw = this.measure(hint, hs, 500);
      if (hw > 176) { hs = 11.5; hw = this.measure(hint, hs, 500); }
      let shown = hint;
      while (hw > 176 && shown.length > 4) {
        shown = shown.slice(0, -1);
        hw = this.measure(shown + '…', hs, 500);
      }
      if (shown !== hint) shown += '…';
      const tw = Math.min(196, hw + 26);
      this.fillRoundRect(10, 109, tw, 30, 8, UI_THEME.borderDark);
      this.fillRoundRect(12.5, 111.5, tw - 5, 25, 6, UI_THEME.paper);
      this.fillRoundRect(16, 115, 4, 18, 2, UI_THEME.primary);
      this.text(shown, 26, 125, { size: hs, weight: 500, color: UI_THEME.ink, baseline: 'middle' });
    }
  }

  /** 快捷入口程序化像素图标（零素材）：仓库箱/订单卷轴/图鉴书/手册 */
  drawQuickIcon(kind, cx, cy) {
    const ctx = this.ctx;
    const px = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(cx + x, cy + y, w, h); };
    if (kind === 'barn') {
      px(-11, -4, 22, 14, '#A9714B'); px(-11, -4, 22, 3, '#7A4C33');
      px(-2, -4, 4, 14, '#7A4C33'); px(-11, 2, 22, 2, '#8A5A3C');
      px(-13, -9, 26, 5, UI_THEME.primary);
    } else if (kind === 'scroll') {
      px(-8, -11, 16, 22, '#FFF6E5'); px(-8, -11, 16, 3, UI_THEME.harvest);
      px(-5, -4, 10, 2, UI_THEME.muted); px(-5, 0, 10, 2, UI_THEME.muted); px(-5, 4, 6, 2, UI_THEME.accent);
    } else if (kind === 'book') {
      px(-11, -10, 22, 20, UI_THEME.primaryDark); px(-9, -8, 18, 16, '#FFF6E5');
      px(-1, -8, 2, 16, UI_THEME.bamboo); px(-7, -4, 4, 4, UI_THEME.harvest); px(3, -4, 4, 4, UI_THEME.accent);
    } else {
      px(-9, -11, 18, 22, UI_THEME.accentDark); px(-7, -9, 14, 18, '#FFF6E5');
      px(-4, -5, 8, 2, UI_THEME.muted); px(-4, -1, 8, 2, UI_THEME.muted); px(-4, 3, 5, 2, UI_THEME.primary);
    }
  }

  drawFocusBubble() {
    if (!this.focus || this.topModal()) return;
    const f = this.focus;
    const sx = Math.round(f.bx - this.cam.x);
    const sy = Math.round(f.by - this.cam.y + Math.sin(this.t * 3.2) * 2);
    if (sx < -40 || sx > W + 40 || sy < -20 || sy > H + 20) return;
    const label = f.label;
    const tw = this.measurePixel(label, 17) + 44;
    const x = sx - tw / 2;
    const y = sy - 34;
    this.fillRoundRect(x, y + 3, tw, 30, 12, 'rgba(43,35,24,0.35)');
    this.fillRoundRect(x, y, tw, 30, 12, '#3A2A1E');
    this.fillRoundRect(x + 2, y + 2, tw - 4, 26, 10, '#FFF4DC');
    // 小三角
    this.ctx.fillStyle = '#3A2A1E';
    this.ctx.beginPath();
    this.ctx.moveTo(sx - 6, y + 29);
    this.ctx.lineTo(sx + 6, y + 29);
    this.ctx.lineTo(sx, y + 38);
    this.ctx.closePath();
    this.ctx.fill();
    // 点击提示（手机端没有 A 键，统一用「点」表示可以点它）
    this.ctx.fillStyle = C.green;
    this.ctx.beginPath();
    this.ctx.arc(x + 17, y + 15, 10, 0, Math.PI * 2);
    this.ctx.fill();
    this.pixel('点', x + 17, y + 16, { size: 11, color: '#FFF4DC', align: 'center', baseline: 'middle' });
    this.pixel(label, x + 31, y + 16, { size: 17, color: C.ink, baseline: 'middle' });
  }

  drawControls() {
    const ctx = this.ctx;
    const cfg = this.controlCfg();
    const sc = cfg.scale;
    const base = this.joyBase();
    // 摇杆：跟随模式按住时底盘出现在手指处；固定模式留在角落；镜像时换到右侧
    const active = this.joy.active;
    const cx = active && Number.isFinite(this.joy.ox) ? this.joy.ox : base.x;
    const cy = active && Number.isFinite(this.joy.oy) ? this.joy.oy : base.y;
    const R = base.r;
    ctx.fillStyle = 'rgba(43,35,24,0.28)';
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = active ? 'rgba(255,233,168,0.62)' : 'rgba(255,244,220,0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx, cy, R - 2, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = 'rgba(255,244,220,0.12)';
    ctx.beginPath(); ctx.arc(cx, cy, 34 * sc, 0, Math.PI * 2); ctx.fill();
    // 方向小点
    for (const [dx, dy] of [[0, -16], [0, 16], [-16, 0], [16, 0]]) {
      ctx.fillStyle = 'rgba(255,244,220,0.35)';
      ctx.beginPath();
      ctx.arc(cx + dx * 1.5 * sc, cy + dy * 1.5 * sc, 2.5 * sc, 0, Math.PI * 2);
      ctx.fill();
    }
    const kx = cx + (active ? this.joy.kx : 0);
    const ky = cy + (active ? this.joy.ky : 0);
    const knob = base.knob;
    ctx.fillStyle = '#3a2a1a';
    ctx.beginPath(); ctx.arc(kx, ky + 4, knob, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = C.border;
    ctx.beginPath(); ctx.arc(kx, ky, knob, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = active ? '#F2D9A4' : C.paper;
    ctx.beginPath(); ctx.arc(kx, ky, Math.max(4, knob - 5 * sc), 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.arc(kx - 5 * sc, ky - 6 * sc, Math.max(2.5, 5 * sc), 0, Math.PI * 2); ctx.fill();

    // 互动键（小徽标改为「点」，手机端不再出现键盘字母）
    const ab = this.interactButton();
    const ax = ab.x;
    const ay = ab.y;
    const r = ab.r;
    const label = this.focus ? this.focus.label : '交互';
    const on = !!this.focus;
    const pressed = this.activeHit && this.activeHit.id === 'btn:A';
    const off = pressed ? 2 : 0;
    const harvestLike = on && /收获|收网|领取|出售/.test(label);
    ctx.fillStyle = harvestLike ? '#8A6420' : on ? UI_THEME.primaryLip : '#3a3226';
    ctx.beginPath(); ctx.arc(ax, ay + off + 5, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#182c11';
    ctx.beginPath(); ctx.arc(ax, ay + off, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = harvestLike ? UI_THEME.harvest : on ? UI_THEME.primary : '#B8A88F';
    ctx.beginPath(); ctx.arc(ax, ay + off, r - 4 * sc, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath(); ctx.ellipse(ax, ay + off - 20 * sc, 24 * sc, 10 * sc, 0, 0, Math.PI * 2); ctx.fill();
    let fs = Math.round((label.length >= 3 ? 20 : 24) * sc);
    while (fs > 11 && this.measurePixel(label, fs) > r * 1.52) fs -= 1;
    this.pixel(label, ax, ay + off + 1, { size: fs, color: harvestLike ? UI_THEME.ink : on ? '#FFF6E5' : 'rgba(73,56,43,0.65)', align: 'center', baseline: 'middle' });
    // 小「点」徽标：表示可以点它互动
    const bbx = ax + (cfg.mirror ? -30 : 30) * sc;
    const bby = ay - 30 * sc + off;
    ctx.fillStyle = '#3A2A1E';
    ctx.beginPath(); ctx.arc(bbx, bby, 13 * sc, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = C.orange;
    ctx.beginPath(); ctx.arc(bbx, bby, 10.5 * sc, 0, Math.PI * 2); ctx.fill();
    this.pixel('点', bbx, bby + 1, { size: Math.max(9, Math.round(12 * sc)), color: '#3A2A10', align: 'center', baseline: 'middle' });
    this.addHit('btn:A', ax - r, ay - r, r * 2, r * 2, () => this.interact(), { id: 'btn:A' });
  }

  // ------------------------------ 更新 / 绘制 --------------------------------
  update(dt) {
    this.dt = dt;
    for (const m of this.modals) {
      if (m._anim === undefined) m._anim = 1;
      m._anim = Math.min(1, m._anim + dt * 5.5);
    }
    const top = this.topModal();
    if (top) {
      if (top.type === 'fishing') P2.updateFishing(this, top, dt);
      else if (top.type === 'bj' || top.type === 'sicbo' || top.type === 'baccarat') P2.updateCasino(this, top, dt);
      else if (top.type === 'drive') P3.updateDrive(this, top, dt);
      else if (top.type === 'hill') HillUI.updateHill(this, top, dt);
      else if (top.type === 'gunfight') GunUI.updateGunfight(this, top, dt);
      else if (top.type === 'electro') ElectroUI.updateElectro(this, top, dt);
      else if (['merchant', 'wheel', 'blackmarket', 'collector'].includes(top.type)) NpcUI.updateNpcPanels(this, top, dt);
    }
    if (this.screen === 'game' && this.state) {
      if (!top) this.updateWorld(dt);
      else this.focus = null;
    }
    this.updateFx(dt);
    this.updateBgm(top);
  }

  /** 按当前场景切换背景音乐：标题 / 村庄 / 棋牌室 / 公路驾驶 */
  updateBgm(top = this.topModal()) {
    if (!this.sfx || !this.sfx.setTrack) return;
    let track = 'village';
    if (this.screen === 'title' || !this.state) track = 'title';
    else if (top && ['drive', 'hill', 'gunfight', 'electro'].includes(top.type)) track = 'drive';
    else if (top && ['casino', 'bj', 'sicbo', 'baccarat', 'wheel'].includes(top.type)) track = 'casino';
    this.sfx.setTrack(track);
  }

  draw() {
    if (this.screen === 'title' || !this.state) {
      this.drawTitle();
      this.drawWorldFx();
      this.drawModals();
      this.drawToasts();
      return;
    }
    // 世界
    drawWorld(this, this.world, this.cam, this.t);
    // 世界空间气泡（屏幕坐标）
    this.drawFocusBubble();
    // HUD 与操作
    this.drawHud();
    this.drawControls();
    // 世界飘字/粒子 → 弹窗 → Toast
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
    window.__farm = this;
  }
}
