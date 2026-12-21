// ---------------------------------------------------------------------------
// UI Demo 入口：复用真实 Framework（输入/命中/滚动/弹窗栈/动画）+ 真实世界渲染与数据
// 不读写 localStorage（不会影响 5174 的正式存档）
// ---------------------------------------------------------------------------
import { Framework, W, H } from '../src/ui/framework.js';
import { Sfx } from '../src/ui/audio.js';
import { buildWorld, drawWorld } from '../src/ui/world.js';
import { newGame } from '../src/core/state.js';
import * as Scenes from './scenes.js';
import { drawBackdrop } from './backdrop.js';

const SCENES = [
  { id: 'hud', label: '主界面' },
  { id: 'farm', label: '农田总览' },
  { id: 'orders', label: '公告栏' },
  { id: 'barn', label: '仓库' },
  { id: 'shop', label: '农机店' },
  { id: 'codex', label: '图鉴' },
  { id: 'settings', label: '设置' },
  { id: 'confirm', label: '对话框' },
  { id: 'title', label: '标题页' },
];

class DemoApp extends Framework {
  constructor(canvas) {
    super(canvas);
    this.sfx = new Sfx();
    this.clickHook = () => this.sfx.play('click');
    this.world = buildWorld();
    this.state = null;
    this.demoState = newGame('challenge');
    this.titleState = newGame('challenge');
    // 演示用：多开几块地、买几样东西，让面板内容更丰富
    const s = this.demoState;
    s.level = 4;
    s.xp = 480;
    s.coins = 880;
    s.day = 1;
    s.village.rep = 7;
    s.tools.sprinkler = true;
    s.tools.harvester = true;
    s.tools.seeder = true;
    s.tools.greenhouse = false;
    s.vehicles.owned = ['trike', 'truck'];
    s.estate.pts = 13;
    s.estate.tier = 0;
    s.barn = { radish: 6, lettuce: 4, rice: 5, crucian: 2, carp: 1, wood: 3, flour: 2, dried_fish: 1 };
    s.plots[0] = { id: 0, cropId: 'radish', growth: 1, watered: true, lastFamily: null, lastCropId: null, rotationBonus: false };
    s.plots[1] = { id: 1, cropId: 'lettuce', growth: 1, watered: true, lastFamily: 'root', lastCropId: 'radish', rotationBonus: true };
    s.plots[2] = { id: 2, cropId: 'wheat', growth: 3, watered: true, lastFamily: 'leaf', lastCropId: 'lettuce', rotationBonus: true };
    s.plots[3] = { id: 3, cropId: 'rice', growth: 1, watered: true, lastFamily: null, lastCropId: null, rotationBonus: false };
    s.plots[4] = { id: 4, cropId: null, growth: 0, watered: false, lastFamily: null, lastCropId: null, rotationBonus: false };
    s.plots[5] = { id: 5, cropId: null, growth: 0, watered: false, lastFamily: null, lastCropId: null, rotationBonus: false };
    s.daily.tasks[0].progress = 2;
    s.daily.tasks[1].progress = 3;
    s.daily.tasks[2].progress = 1;
    s.daily.tasks[3].progress = 1;
    s.orders[0].done = true;
    s.signIn.dayIndex = 2;
    s.signIn.lastClaimDay = 1;
    s.codex.crops = { radish: { discovered: true }, lettuce: { discovered: true }, rice: { discovered: true }, wheat: { discovered: true }, strawberry: { discovered: true }, pumpkin: { discovered: true } };
    s.codex.fish = { crucian: { discovered: true }, carp: { discovered: true }, grasscarp: { discovered: true } };
    this.demoCam = { x: 176, y: 190 };
    this.titleCam = { x: 128, y: 14 };
    this.screen = 'demo';
    this.demoHint = '田块冒星了：点右下互动键收获';
    this.scene = 'hud';
    this.modals = [];
    this._lastTs = 0;
    this._setupBar();
    // URL hash 直达某个场景：index.html#farm
    const h = (location.hash || '').replace('#', '');
    if (SCENES.some((sc) => sc.id === h)) this.setScene(h);
    else this.setScene('hud');
  }

  _setupBar() {
    const bar = document.getElementById('demoBar');
    if (!bar) return;
    bar.innerHTML = '<span class="brand">UI Demo</span>';
    for (const sc of SCENES) {
      const b = document.createElement('button');
      b.textContent = sc.label;
      b.dataset.id = sc.id;
      b.addEventListener('click', () => this.setScene(sc.id));
      bar.appendChild(b);
    }
  }

  setScene(id) {
    this.scene = id;
    this.modals = [];
    this.scrollOffsets = {};
    this.demoHint = '田块冒星了：点右下互动键收获';
    document.querySelectorAll('#demoBar button').forEach((b) => b.classList.toggle('on', b.dataset.id === id));
    const modalTypes = { farm: 'farm', orders: 'orders', barn: 'barn', shop: 'shop', codex: 'codex', settings: 'settings', confirm: 'confirm' };
    if (modalTypes[id]) {
      this.openModal({ type: modalTypes[id], _anim: 1 });
      this.topModal()._anim = 1;
    }
  }

  update(dt) {
    this.dt = dt;
    for (const m of this.modals) {
      if (m._anim === undefined) m._anim = 1;
      m._anim = Math.min(1, m._anim + dt * 5.5);
    }
    this.updateFx(dt);
  }

  topModal() {
    return this.modals.length ? this.modals[this.modals.length - 1] : null;
  }

  openModal(modal) {
    modal._anim = 0;
    this.modals.push(modal);
    this.sfx.play('open');
  }

  closeModal() {
    const m = this.modals.pop();
    if (m) this.sfx.play('close');
  }

  drawModals() {
    const top = this.topModal();
    if (!top) return;
    this.drawModal(top);
  }

  drawModal(modal) {
    switch (modal.type) {
      case 'farm': Scenes.drawFarm(this, modal); break;
      case 'orders': Scenes.drawOrders(this, modal); break;
      case 'barn': Scenes.drawBarn(this, modal); break;
      case 'shop': Scenes.drawShop(this, modal); break;
      case 'codex': Scenes.drawCodex(this, modal); break;
      case 'settings': Scenes.drawSettings(this, modal); break;
      case 'confirm': Scenes.drawConfirm(this, modal); break;
      default: break;
    }
  }

  draw() {
    if (this.scene === 'title') {
      Scenes.drawTitle(this);
      this.drawModals();
      this.drawToasts();
      return;
    }
    if (this.scene === 'hud') {
      drawBackdrop(this, 'village');
      Scenes.drawHud(this);
      Scenes.drawControls(this);
      this.drawModals();
      this.drawToasts();
      return;
    }
    // 其他面板：世界底图 + 暗色遮罩由 sheet 画
    drawBackdrop(this, 'village');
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
    window.__demo = this;
  }
}

async function boot() {
  try {
    await Promise.all([
      document.fonts.load('24px Fusion12'),
      document.fonts.load('24px WenKai'),
      document.fonts.load('16px WenKai'),
    ]);
    await document.fonts.ready;
  } catch (err) {
    console.warn('字体加载失败，使用系统字体兜底', err);
  }
  const canvas = document.getElementById('game');
  const app = new DemoApp(canvas);
  app.start();
  // 自检钩子：?probe=1 时把当前场景的命中区域写进 DOM，方便无头浏览器检查点击区域
  if (location.search.includes('probe')) {
    setTimeout(() => {
      const el = document.createElement('pre');
      el.id = 'probe';
      el.textContent = JSON.stringify({ scene: app.scene, hits: app.hits.map((h) => ({ id: h.id, x: h.x, y: h.y, w: h.w, h: h.h, disabled: h.disabled })) });
      document.body.appendChild(el);
    }, 600);
  }
}

boot();
