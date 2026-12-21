// ---------------------------------------------------------------------------
// ui-kit Showcase：左侧 Canvas 组件实时预览 + 右侧主题控制台（换肤 / 调 token / 导出 JSON）
// 只依赖 ui-kit 自身，不依赖游戏 Framework。
// ---------------------------------------------------------------------------
import {
  createHost, theme, setTheme, resetTheme, DEFAULT_THEME, THEME_PRESETS, FONTS,
  panel, woodPlaque, button, closeButton, card, tag, progressBar, toggle, scrollbar,
  sheet, dialog, drawToast, drawIcon, ICONS, MINI,
} from './src/index.js';

const W = 480, H = 854;
const canvas = document.getElementById('game');
const host = createHost(canvas, { scale: 2 });
const ctx = host.ctx;

// 展示用的可调 token（按语义分组，方便后台式调色）
const TOKEN_GROUPS = [
  ['基础', ['ink', 'inkSoft', 'muted', 'paper', 'paperHi', 'paperDim', 'paperLine']],
  ['木质', ['wood', 'woodHi', 'woodDark', 'woodDeep', 'woodPlaque']],
  ['主色·稻田绿', ['green', 'greenHi', 'greenDeep', 'greenLip', 'greenInk']],
  ['奖励·麦穗金', ['gold', 'goldHi', 'goldDeep', 'goldLip', 'goldInk']],
  ['强调·柿子橙', ['orange', 'orangeHi', 'orangeDeep', 'orangeLip', 'orangeInk']],
  ['危险·赤陶红', ['red', 'redDeep', 'redLip', 'redInk']],
  ['辅助', ['blue', 'blueDeep', 'blueLip', 'bamboo', 'bambooPale']],
];

let modal = null; // { type: 'sheet' | 'dialog', _anim }
let activeId = null;
let activeGroup = null;
let toastText = '';
let toastT = 0;
let lastTs = 0;
let t = 0;

function drawBackdrop() {
  const T = theme();
  // 简洁的深色背景 + 一点像素网格，突出组件本身
  ctx.fillStyle = '#1b2a22';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(255,246,229,0.035)';
  for (let y = 0; y < H; y += 24) for (let x = 0; x < W; x += 24) ctx.fillRect(x, y, 2, 2);
  ctx.fillStyle = T.greenDeep;
  ctx.fillRect(0, 0, W, 6);
  ctx.fillStyle = T.gold;
  ctx.fillRect(0, 6, W, 2);
}

// ------------------------------ 主展示页 -----------------------------------
function drawHome() {
  const T = theme();
  // 标题区
  ctx.fillStyle = '#22352b';
  ctx.fillRect(0, 16, W, 88);
  ctx.fillStyle = T.ink;
  ctx.fillRect(0, 16, W, 4);
  ctx.fillRect(0, 100, W, 4);
  host.pixel('xiqiao-ui-kit', 20, 46, { size: 28, color: T.gold, stroke: T.ink, strokeWidth: 5 });
  host.text('像素风 Canvas UI 组件库 · 零依赖 · 可换肤', 20, 70, { size: 13, weight: 600, color: '#d9d2bf' });
  host.text(`当前主题：${T.name || '自定义'}`, W - 20, 70, { size: 12, weight: 700, color: T.goldHi, align: 'right' });

  // ---- 面板 ----
  panel(host, 16, 118, 448, 96, {});
  woodPlaque(host, 30, 104, 116, 32, '面板 Panel', { size: 16 });
  host.text('外 2px 墨线 + 4px 木框 + 内线 + 奶油纸纹，切角硬边。', 32, 160, { size: 12, weight: 600, color: T.inkSoft });
  host.text('参数：fill / cut / lift / frame / shadow', 32, 182, { size: 11.5, weight: 500, color: T.muted });

  // ---- 按钮 ----
  woodPlaque(host, 16, 228, 126, 30, '按钮 Button', { size: 15 });
  const styles = [
    ['primary', '主按钮'], ['secondary', '次按钮'], ['accent', '强调'],
    ['reward', '奖励'], ['danger', '危险'], ['ghost', '幽灵'],
  ];
  styles.forEach(([st, label], i) => {
    const bx = 16 + (i % 3) * 152;
    const by = 264 + Math.floor(i / 3) * 50;
    const id = `btn:${st}`;
    button(host, {
      x: bx, y: by, w: 140, h: 40, label, style: st, size: 15, id,
      onClick: () => { activeId = id; toastText = `点击了 ${label}（${st}）`; toastT = 1.8; },
    });
  });
  button(host, { x: 16, y: 368, w: 140, h: 40, label: '禁用', style: 'primary', size: 15, disabled: true, id: 'btn:disabled' });
  button(host, { x: 168, y: 368, w: 140, h: 40, label: '带图标', icon: 'star', style: 'primary', size: 15, id: 'btn:icon', onClick: () => { activeId = 'btn:icon'; toastText = '带图标按钮'; toastT = 1.8; } });
  button(host, { x: 320, y: 368, w: 140, h: 40, label: '带角标', style: 'secondary', size: 15, badge: 3, id: 'btn:badge', onClick: () => { activeId = 'btn:badge'; toastText = '带角标按钮'; toastT = 1.8; } });
  button(host, {
    x: 16, y: 418, w: 214, h: 58, label: '回村承包', icon: 'barn', style: 'primary', size: 20,
    sub: '接手爷爷的田和鱼塘', id: 'btn:big1', onClick: () => { activeId = 'btn:big1'; toastText = '大按钮（带副标题）'; toastT = 1.8; },
  });
  button(host, {
    x: 242, y: 418, w: 214, h: 58, label: '悠闲模式', icon: 'leaf', style: 'secondary', size: 18,
    sub: '按自己的节奏慢慢种', id: 'btn:big2', onClick: () => { activeId = 'btn:big2'; toastText = '次按钮（带副标题）'; toastT = 1.8; },
  });

  // ---- 标签 / 进度条 / 开关 ----
  woodPlaque(host, 16, 492, 176, 30, '标签 / 进度条 / 开关', { size: 15 });
  let tx = 16;
  const tags = [
    ['当令 +15%', { bg: T.gold, fg: T.goldInk, border: T.goldLip }],
    ['轮作 +15%', { bg: T.bambooPale, fg: T.greenInk, border: T.greenDeep }],
    ['稻鱼共生', { bg: T.blue, fg: '#12343C', border: T.blueLip }],
    ['稀有', { bg: '#B98CF0', fg: '#FFFFFF', border: '#7E5FB8' }],
    ['已完成', { bg: T.bambooPale, fg: T.greenInk, border: T.greenDeep, icon: 'check' }],
  ];
  for (const [label, o] of tags) tx += tag(host, tx, 530, label, { ...o, size: 11.5, h: 22 }) + 6;

  host.text('经验', 16, 574, { size: 11.5, weight: 700, color: T.muted });
  progressBar(host, 52, 565, 190, 10, 0.62, { fill: T.greenHi, bg: '#DCC59C', border: T.woodDeep });
  host.pixel('124/200', 250, 570, { size: 11, color: T.muted });

  host.text('奖励', 16, 602, { size: 11.5, weight: 700, color: T.muted });
  progressBar(host, 52, 593, 190, 10, 0.86, { fill: T.gold, bg: '#E0CBA4', border: T.woodDeep, marker: 0.7 });

  toggle(host, 300, 560, true, { id: 'tg:on', onClick: () => { toastText = '开关：开'; toastT = 1.6; } });
  toggle(host, 356, 560, false, { id: 'tg:off', onClick: () => { toastText = '开关：关'; toastT = 1.6; } });

  // ---- 图标 ----
  woodPlaque(host, 16, 616, 110, 28, '图标 Icons', { size: 14.5 });
  const names = Object.keys(ICONS);
  names.forEach((name, i) => {
    const col = i % 10, row = Math.floor(i / 10);
    const bx = 12 + col * 46;
    const by = 650 + row * 42;
    card(host, bx, by, 38, 34, { fill: T.paper, border: T.woodDark, cut: 3 });
    drawIcon(ctx, name, bx + 19, by + 17, 2);
    host.text(name, bx + 19, by + 41, { size: 8, weight: 600, color: '#9fb09a', align: 'center' });
  });
  const miniY = 650 + Math.ceil(names.length / 10) * 42 + 6;
  Object.keys(MINI).forEach((name, i) => {
    drawIcon(ctx, name, 24 + i * 30, miniY + 6, 2);
  });

  // ---- 弹窗入口 ----
  button(host, { x: 16, y: 776, w: 140, h: 40, label: '打开抽屉面板', style: 'secondary', size: 12.5, id: 'open:sheet', onClick: () => { modal = { type: 'sheet', _anim: 0 }; activeId = 'open:sheet'; } });
  button(host, { x: 168, y: 776, w: 140, h: 40, label: '打开对话框', style: 'secondary', size: 12.5, id: 'open:dialog', onClick: () => { modal = { type: 'dialog', _anim: 0 }; activeId = 'open:dialog'; } });
  button(host, { x: 320, y: 776, w: 144, h: 40, label: 'Toast 提示', style: 'primary', size: 12.5, id: 'open:toast', onClick: () => { toastText = '这是一条像素风 Toast 提示'; toastT = 2.0; } });

}

function drawSheet() {
  sheet(host, modal, {
    title: '示例抽屉', sub: 'sheet(host, modal, opts, drawBody)', scroll: { id: 'demoScroll', contentH: 560 },
  }, (bodyY) => {
    const T = theme();
    let y = bodyY + 12;
    for (let i = 0; i < 4; i++) {
      card(host, 14, y, 452, 96, { fill: T.paper, border: '#C99A56', cut: 3, shadow: true, accent: i === 0 ? T.gold : null });
      host.pixel(`列表项 #${i + 1}`, 30, y + 26, { size: 16, color: T.ink });
      host.text('抽屉内部自动支持滚动区域 + 右侧滚动条；卡片用 card() 组件。', 30, y + 54, { size: 11.5, weight: 600, color: T.inkSoft });
      button(host, { x: 366, y: y + 28, w: 86, h: 36, label: '操作', style: i === 0 ? 'primary' : 'secondary', size: 12.5, id: `sheet:item:${i}`, onClick: () => { toastText = `点击列表项 #${i + 1}`; toastT = 1.6; } });
      y += 106;
    }
    button(host, { x: 140, y: y + 6, w: 200, h: 42, label: '关闭抽屉', style: 'primary', size: 14.5, id: 'sheet:close', onClick: () => { modal = null; } });
  });
}

function drawDialog() {
  dialog(host, modal, { w: 396, h: 224, title: '示例对话框', closeable: true }, (x, y, w, h) => {
    const T = theme();
    host.text('dialog() 适合确认/警告类弹窗；标题用木牌，按钮用同一套 button()。', x + 26, y + 56, { size: 13, weight: 600, color: T.inkSoft });
    const bw = (w - 60) / 2;
    button(host, { x: x + 24, y: y + h - 64, w: bw, h: 42, label: '取消', style: 'secondary', size: 14.5, id: 'dlg:cancel', onClick: () => { modal = null; } });
    button(host, { x: x + 36 + bw, y: y + h - 64, w: bw, h: 42, label: '确定', style: 'primary', size: 14.5, id: 'dlg:ok', onClick: () => { modal = null; toastText = '对话框：确定'; toastT = 1.6; } });
  });
}

function draw() {
  host.beginFrame();
  drawBackdrop();
  drawHome();
  if (modal) {
    if (modal.type === 'sheet') drawSheet();
    else drawDialog();
  }
  if (toastT > 0 && toastText) {
    const a = Math.min(1, toastT / 0.3);
    ctx.save();
    ctx.globalAlpha = a;
    drawToast(host, W / 2, modal ? H - 96 : 28, toastText, { kind: 'info' });
    ctx.restore();
  }
}

function update(dt) {
  t += dt;
  if (modal) modal._anim = Math.min(1, (modal._anim ?? 0) + dt * 5.5);
  if (toastT > 0) toastT -= dt;
}

// ------------------------------ 输入：点击/滚动（复用 canvas 指针事件）-------
function toLogical(e) {
  const r = canvas.getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
}
let down = null;
canvas.addEventListener('pointerdown', (e) => {
  const p = toLogical(e);
  const hit = [...host.hits].reverse().find((h) => p.x >= h.x && p.x <= h.x + h.w && p.y >= h.y && p.y <= h.y + h.h && !h.disabled);
  down = { hit, x: p.x, y: p.y };
  host.activeHit = hit ? { id: hit.id } : null;
  if (hit) hit.onClick?.(p);
});
canvas.addEventListener('pointerup', () => { down = null; host.activeHit = null; });
canvas.addEventListener('pointercancel', () => { down = null; host.activeHit = null; });
canvas.addEventListener('wheel', (e) => {
  if (!modal) return;
  const p = toLogical(e);
  if (p.y > 140) {
    host.scrollOffsets.demoScroll = Math.max(0, Math.min(300, (host.scrollOffsets.demoScroll || 0) + e.deltaY * 0.55));
  }
}, { passive: true });

// ------------------------------ 右侧控制台 -----------------------------------
function buildConsole() {
  const presetRow = document.getElementById('presetRow');
  presetRow.innerHTML = '';
  for (const name of Object.keys(THEME_PRESETS)) {
    const b = document.createElement('button');
    b.className = 'preset-btn';
    b.textContent = name;
    b.dataset.name = name;
    b.addEventListener('click', () => {
      setTheme(THEME_PRESETS[name]);
      syncConsole();
    });
    presetRow.appendChild(b);
  }
  const grid = document.getElementById('tokenGrid');
  grid.innerHTML = '';
  for (const [group, keys] of TOKEN_GROUPS) {
    const title = document.createElement('div');
    title.style.gridColumn = '1 / -1';
    title.style.cssText = 'font-size:11px;color:#9fb09a;margin-top:6px;';
    title.textContent = group;
    grid.appendChild(title);
    for (const key of keys) {
      const item = document.createElement('label');
      item.className = 'token-item';
      const input = document.createElement('input');
      input.type = 'color';
      input.dataset.token = key;
      input.addEventListener('input', () => {
        setTheme({ ...theme(), [key]: input.value, name: '自定义' });
        syncConsole();
      });
      const span = document.createElement('span');
      span.textContent = key;
      const code = document.createElement('code');
      code.dataset.code = key;
      item.append(input, span, code);
      grid.appendChild(item);
    }
  }
  document.getElementById('resetBtn').addEventListener('click', () => { resetTheme(); syncConsole(); });
  document.getElementById('copyBtn').addEventListener('click', async () => {
    const ta = document.getElementById('jsonOut');
    try { await navigator.clipboard.writeText(ta.value); toastText = '主题 JSON 已复制'; toastT = 1.6; }
    catch { ta.select(); document.execCommand('copy'); toastText = '主题 JSON 已复制'; toastT = 1.6; }
  });
  syncConsole();
}

function syncConsole() {
  const T = theme();
  document.querySelectorAll('#presetRow .preset-btn').forEach((b) => b.classList.toggle('on', b.dataset.name === T.name));
  document.querySelectorAll('#tokenGrid input[type=color]').forEach((inp) => {
    const v = T[inp.dataset.token];
    if (typeof v === 'string' && v.startsWith('#')) inp.value = v;
  });
  document.querySelectorAll('#tokenGrid code').forEach((c) => { c.textContent = T[c.dataset.code] || ''; });
  document.getElementById('jsonOut').value = JSON.stringify(T, null, 2);
}

// ------------------------------ 启动 ----------------------------------------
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
  buildConsole();
  const loop = (ts) => {
    if (!lastTs) lastTs = ts;
    let dt = (ts - lastTs) / 1000;
    lastTs = ts;
    if (dt > 0.06) dt = 0.06;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  window.__showcase = { host, get theme() { return theme(); }, setTheme, resetTheme };
}
boot();
