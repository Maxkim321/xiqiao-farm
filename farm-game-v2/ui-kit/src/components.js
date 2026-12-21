// ---------------------------------------------------------------------------
// ui-kit · 像素风 Canvas 组件
// 组件签名统一为 (host, ...)，host 需要提供：
//   ctx / measure / text / pixel / addHit / activeHit / beginScroll / endScroll
// （游戏里的 Framework 实例、ui-kit 的 createHost 适配器都满足）
// 所有颜色从 tokens.theme() 读取，切主题后组件立即生效。
// ---------------------------------------------------------------------------
import { theme, FONTS, SIZE } from './tokens.js';
import { drawIcon } from './icons.js';

const W = 480;
const H = 854;
/** 逻辑高度：优先取 host.H（Framework 长屏自适应会改它），否则 854 */
const hostH = (host) => (host && Number.isFinite(host.H) && host.H > 0 ? host.H : H);

// ------------------------------ 基础绘制 -----------------------------------
/** 像素切角矩形路径：切掉四角各 c 个逻辑像素（45° 斜切） */
export function pixelPath(ctx, x, y, w, h, c = 3) {
  const r = Math.min(c, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.lineTo(x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.lineTo(x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.lineTo(x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.closePath();
}

export function fillPixel(host, x, y, w, h, c, color) {
  const ctx = host.ctx;
  pixelPath(ctx, x, y, w, h, c);
  ctx.fillStyle = color;
  ctx.fill();
}

export function strokePixel(host, x, y, w, h, c, color, lw = 2) {
  const ctx = host.ctx;
  pixelPath(ctx, x, y, w, h, c);
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.stroke();
}

// 纸纹 / 木纹（按主题缓存 pattern）
const texCache = new Map();
function textures(ctx, T) {
  let e = texCache.get(ctx);
  if (e && e.key === T.paper + T.wood) return e;
  const paper = document.createElement('canvas');
  paper.width = 4; paper.height = 4;
  const pc = paper.getContext('2d');
  pc.fillStyle = T.paper;
  pc.fillRect(0, 0, 4, 4);
  pc.fillStyle = 'rgba(160,120,70,0.06)';
  pc.fillRect(1, 2, 1, 1);
  pc.fillRect(3, 0, 1, 1);
  const wood = document.createElement('canvas');
  wood.width = 16; wood.height = 8;
  const wc = wood.getContext('2d');
  wc.fillStyle = T.wood;
  wc.fillRect(0, 0, 16, 8);
  wc.fillStyle = 'rgba(90,58,30,0.18)';
  wc.fillRect(0, 2, 16, 1);
  wc.fillRect(0, 6, 16, 1);
  wc.fillStyle = 'rgba(255,244,220,0.22)';
  wc.fillRect(0, 0, 16, 1);
  e = {
    key: T.paper + T.wood,
    paper: ctx.createPattern(paper, 'repeat'),
    wood: ctx.createPattern(wood, 'repeat'),
  };
  texCache.set(ctx, e);
  return e;
}

// ------------------------------ 面板 ----------------------------------------
/**
 * 像素面板：外 2px 深墨描边 → 4px 木框（木纹+高光）→ 2px 深木内线 → 奶油纸底（纸纹）
 * opts: { fill, cut, lift, frame, shadow }
 */
export function panel(host, x, y, w, h, opts = {}) {
  const T = theme();
  const ctx = host.ctx;
  const { fill = T.paper, cut = 4, lift = SIZE.lift, frame = true, shadow = true } = opts;
  x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
  const tex = textures(ctx, T);
  if (shadow) fillPixel(host, x + 2, y + lift, w, h, cut, 'rgba(30,18,8,0.32)');
  if (frame) {
    fillPixel(host, x, y, w, h, cut, T.ink);
    fillPixel(host, x + 2, y + 2, w - 4, h - 4, Math.max(1, cut - 1), T.wood);
    ctx.save();
    pixelPath(ctx, x + 2, y + 2, w - 4, h - 4, Math.max(1, cut - 1));
    ctx.clip();
    ctx.fillStyle = tex.wood;
    ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
    ctx.fillStyle = T.woodHi;
    ctx.fillRect(x + 3, y + 2, w - 6, 2);
    ctx.fillStyle = 'rgba(94,58,30,0.5)';
    ctx.fillRect(x + 3, y + h - 4, w - 6, 2);
    ctx.restore();
    fillPixel(host, x + 6, y + 6, w - 12, h - 12, Math.max(1, cut - 2), T.woodDeep);
    fillPixel(host, x + 8, y + 8, w - 16, h - 16, Math.max(1, cut - 3), fill);
    ctx.save();
    pixelPath(ctx, x + 8, y + 8, w - 16, h - 16, Math.max(1, cut - 3));
    ctx.clip();
    ctx.fillStyle = tex.paper;
    ctx.fillRect(x + 8, y + 8, w - 16, h - 16);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillRect(x + 10, y + 9, w - 20, 1);
    ctx.fillStyle = 'rgba(160,120,70,0.16)';
    ctx.fillRect(x + 10, y + h - 10, w - 20, 1);
    ctx.restore();
  } else {
    fillPixel(host, x, y, w, h, cut, T.ink);
    fillPixel(host, x + 2, y + 2, w - 4, h - 4, Math.max(1, cut - 1), fill);
  }
}

// ------------------------------ 木牌 ----------------------------------------
/** 木牌（标题牌 / 小标签）：切角木牌 + 两枚木钉 */
export function woodPlaque(host, x, y, w, h, text, opts = {}) {
  const T = theme();
  const ctx = host.ctx;
  const { icon = null, size = 18, color = T.paper, fill = T.woodPlaque, align = 'left', font = FONTS.pixel, shadow = true, weight = 800 } = opts;
  x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
  const tex = textures(ctx, T);
  const cut = Math.min(4, Math.floor(h / 4));
  if (shadow) fillPixel(host, x + 1, y + 3, w, h, cut, 'rgba(30,18,8,0.32)');
  fillPixel(host, x, y, w, h, cut, T.ink);
  fillPixel(host, x + 2, y + 2, w - 4, h - 4, Math.max(1, cut - 1), fill);
  ctx.save();
  pixelPath(ctx, x + 2, y + 2, w - 4, h - 4, Math.max(1, cut - 1));
  ctx.clip();
  ctx.fillStyle = tex.wood;
  ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
  ctx.fillStyle = 'rgba(255,244,220,0.3)';
  ctx.fillRect(x + 4, y + 3, w - 8, 2);
  ctx.fillStyle = 'rgba(60,36,16,0.28)';
  ctx.fillRect(x + 4, y + h - 5, w - 8, 2);
  ctx.restore();
  ctx.fillStyle = T.ink;
  ctx.fillRect(x + 6, y + Math.round(h / 2) - 1, 2, 2);
  ctx.fillRect(x + w - 8, y + Math.round(h / 2) - 1, 2, 2);
  const tw = host.measure(text, size, weight, font);
  let tx = align === 'left' ? x + 14 : x + w / 2;
  if (icon) {
    const iw = 16;
    const total = tw + iw + 4;
    const startX = align === 'left' ? x + 12 : x + (w - total) / 2;
    drawIcon(ctx, icon, startX + iw / 2, y + h / 2, 1);
    tx = startX + iw + 4;
    host.text(text, tx, y + h / 2 + 1, { size, weight, color, align: 'left', baseline: 'middle', font, stroke: T.ink, strokeWidth: 3 });
  } else {
    host.text(text, tx, y + h / 2 + 1, { size, weight, color, align: align === 'left' ? 'left' : 'center', baseline: 'middle', font, stroke: T.ink, strokeWidth: 3 });
  }
}

// ------------------------------ 按钮 ----------------------------------------
/**
 * 像素按钮：深墨外框 + 底部厚唇边 + 顶部高光条；按下时整体下沉 2px
 * style: primary | secondary | accent | reward | danger | ghost | disabled
 * opts: { x,y,w,h,label,sub,icon,style,size,onClick,disabled,id,font,badge }
 */
export function button(host, opts) {
  const T = theme();
  const ctx = host.ctx;
  const {
    x: x0, y: y0, w: w0, h: h0, label = '', sub = null, icon = null, style = 'primary', size = 16,
    onClick = null, disabled = false, id = null, font = FONTS.pixel, badge = null,
    onDown = null, onUp = null, sound = 'none', noHit = false, pressed: forcePressed = false,
    weight = 800, align = 'center', iconRender = null, textColor = null,
  } = opts;
  const x = Math.round(x0), y = Math.round(y0), w = Math.round(w0), h = Math.round(h0);
  const btnId = id || `btn:${label}:${x},${y},${w}`;
  const pressed = !!(forcePressed || (host.activeHit && host.activeHit.id === btnId && !disabled));
  const th = {
    primary: { fill: T.green, hi: T.greenHi, lip: T.greenLip, border: T.ink, text: '#FFF9EA', stroke: T.greenInk },
    secondary: { fill: T.paper, hi: '#FFFFFF', lip: T.woodDark, border: T.ink, text: T.ink, stroke: null },
    accent: { fill: T.orange, hi: T.orangeHi, lip: T.orangeLip, border: T.ink, text: '#FFF9EA', stroke: T.orangeInk },
    reward: { fill: T.gold, hi: T.goldHi, lip: T.goldLip, border: T.ink, text: T.goldInk, stroke: null },
    danger: { fill: T.red, hi: '#E57660', lip: T.redLip, border: T.ink, text: T.redInk, stroke: T.redLip },
    ghost: { fill: null, hi: null, lip: null, border: null, text: T.ink, stroke: null },
    disabled: { fill: '#C9B79A', hi: '#D9CAB0', lip: '#8E7A5C', border: '#3B2614', text: '#6E5C44', stroke: null },
  }[disabled ? 'disabled' : style] || {};
  const cut = Math.min(3, Math.floor(h / 6));
  const off = pressed ? 2 : 0;
  const dy = y + off;
  if (th.fill) {
    fillPixel(host, x + 1, y + 3, w, h, cut, 'rgba(30,18,8,0.28)');
    fillPixel(host, x, dy + (pressed ? 1 : 3), w, h, cut, th.lip);
    fillPixel(host, x, dy, w, h, cut, th.border);
    fillPixel(host, x + 2, dy + 2, w - 4, h - 4, Math.max(1, cut - 1), th.fill);
    ctx.fillStyle = th.hi;
    ctx.fillRect(x + 4, dy + 3, w - 8, 2);
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fillRect(x + 4, dy + h - 5, w - 8, 2);
  } else {
    fillPixel(host, x, dy, w, h, cut, 'rgba(60,38,20,0.08)');
  }
  const fs = Math.min(size, Math.floor(h * 0.48));
  const lw = label ? host.measure(label, fs, weight, font) : 0;
  const iconScale = h >= 56 ? 2 : 1;
  const hasIcon = !!(icon || iconRender);
  const iw = hasIcon ? 12 * iconScale : 0;
  const total = lw + (hasIcon ? iw + 5 : 0);
  let sx = align === 'left' ? x + 14 : x + (w - total) / 2;
  const midY = dy + h / 2 + (sub ? -7 : 1);
  if (hasIcon) {
    if (iconRender) iconRender(ctx, sx + iw / 2, midY - 1, iw);
    else drawIcon(ctx, icon, sx + iw / 2, midY - 1, iconScale);
    sx += iw + 5;
  }
  const inkColor = textColor || th.text;
  if (label) host.text(label, sx, midY, { size: fs, weight, color: inkColor, baseline: 'middle', font, stroke: th.stroke || undefined, strokeWidth: 3 });
  if (sub) host.text(sub, x + w / 2, dy + h / 2 + 14, { size: 11.5, weight: 600, color: inkColor, align: 'center', baseline: 'middle', font: FONTS.body, alpha: 0.9 });
  if (badge) {
    const bw = Math.max(20, host.measure(String(badge), 12, 800, FONTS.pixel) + 10);
    fillPixel(host, x + w - bw + 2, dy - 8, bw, 20, 3, T.ink);
    fillPixel(host, x + w - bw + 4, dy - 6, bw - 4, 16, 2, T.orange);
    host.pixel(String(badge), x + w - bw / 2 + 2, dy + 3, { size: 12, weight: 800, color: '#FFF9EA', align: 'center', baseline: 'middle' });
  }
  if (!noHit) {
    if (disabled) host.addHit(btnId, x, y, w, h, null, { disabled: true, sound: 'none' });
    else host.addHit(btnId, x, y, w, h + 2, onClick, { sound, onDown, onUp });
  }
  return btnId;
}

// ------------------------------ 圆形关闭钮 ----------------------------------
export function closeButton(host, cx, cy, r, onClick, id = 'close') {
  const T = theme();
  const ctx = host.ctx;
  const pressed = !!(host.activeHit && host.activeHit.id === id);
  const off = pressed ? 2 : 0;
  ctx.fillStyle = 'rgba(30,18,8,0.32)';
  ctx.beginPath(); ctx.arc(cx, cy + off + 3, r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = T.ink;
  ctx.beginPath(); ctx.arc(cx, cy + off, r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = T.wood;
  ctx.beginPath(); ctx.arc(cx, cy + off, r - 2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = T.woodHi;
  ctx.beginPath(); ctx.arc(cx, cy + off - 1, r - 4, Math.PI * 1.05, Math.PI * 1.75); ctx.lineTo(cx, cy + off); ctx.fill();
  drawIcon(ctx, 'close', cx, cy + off, 1, { tint: { k: T.ink } });
  host.addHit(id, cx - r, cy - r, r * 2, r * 2, onClick, { sound: 'none' });
}

// ------------------------------ 纸卡 / 标签 / 进度条 ------------------------
/** 面板内像素纸卡：细木线描边 + 切角 + 可选左侧色条 */
export function card(host, x, y, w, h, opts = {}) {
  const T = theme();
  const { fill = '#FBF0D8', border = '#D8BF94', cut = 3, shadow = false, accent = null } = opts;
  x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
  if (shadow) fillPixel(host, x + 1, y + 3, w, h, cut, 'rgba(60,38,20,0.18)');
  fillPixel(host, x, y, w, h, cut, border);
  fillPixel(host, x + 1.5, y + 1.5, w - 3, h - 3, Math.max(1, cut - 1), fill);
  if (accent) fillPixel(host, x + 2, y + 5, 3, h - 10, 1, accent);
}

/** 小标签：像素切角胶囊（返回宽度，方便并排布局） */
export function tag(host, x, y, text, opts = {}) {
  const T = theme();
  const { bg = T.bambooPale, fg = T.greenInk, border = null, size = 11.5, icon = null, h: h0 = 20, font = FONTS.pixel, weight = 800 } = opts;
  const tw = host.measure(text, size, weight, font) + (icon ? 15 : 0) + 12;
  const px = Math.round(x), py = Math.round(y), h = Math.round(h0);
  const cut = Math.min(3, Math.floor(h / 4));
  if (border) fillPixel(host, px, py, tw, h, cut, border);
  const ins = border ? 1.5 : 0;
  fillPixel(host, px + ins, py + ins, tw - ins * 2, h - ins * 2, Math.max(1, cut - 1), bg);
  if (icon) drawIcon(host.ctx, icon, px + 11, py + h / 2, 1);
  host.text(text, px + (icon ? 17 : 6), py + h / 2 + 1, { size, weight, color: fg, baseline: 'middle', font });
  return tw;
}

/** 像素进度条：木槽 + 填充 + 顶部高光 */
export function progressBar(host, x, y, w, h, ratio, opts = {}) {
  const T = theme();
  const { fill = T.green, bg = '#E0CBA4', border = T.woodDeep, marker = null } = opts;
  x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
  if (border) fillPixel(host, x - 1, y - 1, w + 2, h + 2, 2, border);
  fillPixel(host, x, y, w, h, 1, bg);
  const r = Math.max(0, Math.min(1, ratio));
  if (r > 0.01) {
    const fw = Math.max(h, w * r);
    fillPixel(host, x, y, Math.min(w, fw), h, 1, fill);
    host.ctx.fillStyle = 'rgba(255,255,255,0.4)';
    host.ctx.fillRect(x + 2, y + 1, Math.max(0, Math.min(w, fw) - 4), Math.max(1, Math.floor(h * 0.3)));
  }
  if (marker !== null) {
    const mx = x + w * Math.max(0, Math.min(1, marker));
    host.ctx.fillStyle = T.woodDeep;
    host.ctx.fillRect(Math.round(mx) - 1, y - 3, 3, h + 6);
  }
}

/** 像素开关（设置项用）：返回 hit id */
export function toggle(host, x, y, on, opts = {}) {
  const T = theme();
  const { w = 46, h = 24, id = null, onClick = null, label = '' } = opts;
  const tid = id || `toggle:${Math.round(x)},${Math.round(y)}`;
  x = Math.round(x); y = Math.round(y);
  const cut = 3;
  fillPixel(host, x + 1, y + 2, w, h, cut, 'rgba(30,18,8,0.28)');
  fillPixel(host, x, y, w, h, cut, T.ink);
  fillPixel(host, x + 2, y + 2, w - 4, h - 4, Math.max(1, cut - 1), on ? T.green : '#C9B79A');
  if (on) {
    host.ctx.fillStyle = T.greenHi;
    host.ctx.fillRect(x + 4, y + 3, w - 8, 2);
  }
  const kx = on ? x + w - h + 2 : x + 2;
  fillPixel(host, kx, y + 2, h - 4, h - 4, 2, T.ink);
  fillPixel(host, kx + 1.5, y + 3.5, h - 7, h - 7, 1, T.paper);
  if (label) host.text(label, x + w + 8, y + h / 2 + 1, { size: 12.5, weight: 700, color: T.ink, baseline: 'middle' });
  host.addHit(tid, x, y, w, h + 2, onClick, { sound: 'none' });
  return tid;
}

/** 滚动条 */
export function scrollbar(host, x, y, h, offset, contentH) {
  const T = theme();
  if (contentH <= h) return;
  const trackH = h - 8;
  const thumbH = Math.max(30, (h / contentH) * trackH);
  const max = contentH - h;
  const ty = y + 4 + (Math.max(0, Math.min(max, offset)) / max) * (trackH - thumbH);
  host.fillRoundRect(x, y + 4, 5, trackH, 2, 'rgba(138,90,50,0.22)');
  host.fillRoundRect(x, ty, 5, thumbH, 2, 'rgba(138,90,50,0.7)');
}

// ------------------------------ 抽屉面板 / 对话框 ---------------------------
/** 底部抽屉面板（像素版）：木框 + 纸面 + 木牌标题 + 像素关闭钮 */
export function sheet(host, modal, opts, drawBody) {
  const T = theme();
  const ctx = host.ctx;
  const Hh = hostH(host);
  const anim = modal._anim ?? 1;
  const ease = 1 - Math.pow(1 - Math.max(0, Math.min(1, anim)), 3);
  ctx.fillStyle = `rgba(24,14,8,${0.62 * anim})`;
  ctx.fillRect(0, 0, W, Hh);
  const closeable = opts.closeable !== false;
  const top = opts.top ?? 80;
  const y = Math.round(top + (1 - ease) * 42);
  const tex = textures(ctx, T);

  host.addHit(`backdrop:${modal.type}`, 0, 0, W, Hh, (p) => {
    if (closeable && p.y < top) host.closeModal();
  }, { sound: 'none' });
  host.addHit(`sheetBlock:${modal.type}`, 0, top, W, Hh - top, () => {}, { sound: 'none' });

  fillPixel(host, 0, y, W, Hh - y + 24, 5, T.ink);
  fillPixel(host, 2, y + 2, W - 4, Hh - y + 24, 4, T.wood);
  ctx.save();
  pixelPath(ctx, 2, y + 2, W - 4, Hh - y + 24, 4);
  ctx.clip();
  ctx.fillStyle = tex.wood;
  ctx.fillRect(2, y + 2, W - 4, Hh - y + 24);
  ctx.fillStyle = T.woodHi;
  ctx.fillRect(3, y + 2, W - 6, 2);
  ctx.restore();
  fillPixel(host, 6, y + 6, W - 12, Hh - y + 24, 4, T.woodDeep);
  fillPixel(host, 8, y + 8, W - 16, Hh - y + 24, 3, T.paper);
  ctx.save();
  pixelPath(ctx, 8, y + 8, W - 16, Hh - y + 24, 3);
  ctx.clip();
  ctx.fillStyle = tex.paper;
  ctx.fillRect(8, y + 8, W - 16, Hh - y + 24);
  ctx.fillStyle = T.green;
  ctx.fillRect(8, y + 8, W - 16, 4);
  ctx.fillStyle = T.greenHi;
  ctx.fillRect(8, y + 8, W - 16, 1);
  ctx.restore();

  const title = opts.title || '';
  const tw = host.measurePixel(title, 20) + 36;
  woodPlaque(host, 18, y + 16, tw, 36, title, { size: 20, color: '#FFF9EA' });
  if (opts.sub) host.text(opts.sub, 18 + tw + 10, y + 35, { size: 12.5, weight: 600, color: T.muted, baseline: 'middle' });
  if (closeable) closeButton(host, W - 32, y + 34, 16, () => host.closeModal(), `sheetClose:${modal.type}`);
  const bodyY = y + 62;
  const bodyH = Hh - bodyY - 10;
  host._sheet = { y, bodyY, bodyH, ease };
  if (opts.scroll) {
    const sc = host.beginScroll(opts.scroll.id || modal.type, 0, bodyY, W, bodyH, opts.scroll.contentH);
    drawBody(bodyY, bodyH, y);
    host.endScroll();
    scrollbar(host, W - 11, bodyY, bodyH, sc.offset, opts.scroll.contentH);
  } else {
    drawBody(bodyY, bodyH, y);
  }
  host._sheet = null;
}

/** 居中对话框（像素版） */
export function dialog(host, modal, opts, drawBody) {
  const T = theme();
  const ctx = host.ctx;
  const Hh = hostH(host);
  const anim = modal._anim ?? 1;
  const ease = 1 - Math.pow(1 - Math.max(0, Math.min(1, anim)), 3);
  ctx.fillStyle = `rgba(24,14,8,${0.62 * anim})`;
  ctx.fillRect(0, 0, W, Hh);
  const w = opts.w ?? 404;
  const h = opts.h ?? 230;
  const x = Math.round((W - w) / 2);
  const y = Math.round((opts.y ?? 270) + (1 - ease) * 24);
  const closeable = opts.closeable !== false;
  host.addHit(`backdrop:${modal.type}`, 0, 0, W, Hh, () => { if (closeable) host.closeModal(); }, { sound: 'none' });
  panel(host, x, y, w, h, { fill: T.paper, cut: 5, lift: 5 });
  if (opts.title) {
    const tw = host.measurePixel(opts.title, 18) + 36;
    woodPlaque(host, x + 18, y - 14, tw, 34, opts.title, { size: 18 });
  }
  if (opts.sub) host.text(opts.sub, x + 22, y + 40, { size: 12.5, weight: 600, color: T.muted, baseline: 'middle' });
  if (closeable) closeButton(host, x + w - 26, y + 26, 14, () => host.closeModal(), `dlgClose:${modal.type}`);
  host.addHit(`dlgBlock:${modal.type}`, x, y, w, h, () => {}, { sound: 'none' });
  drawBody(x, y, w, h);
}

/** 像素 Toast（独立于 Framework，可用于任意 Canvas 页面） */
export function drawToast(host, x, y, text, opts = {}) {
  const T = theme();
  const { kind = 'info', w = null, h = 36, size = 14 } = opts;
  const tw = w ?? Math.max(120, host.measure(text, size, 700, FONTS.pixel) + 34);
  const px = Math.round(x - tw / 2), py = Math.round(y);
  const bg = kind === 'error' ? T.red : kind === 'success' ? T.green : kind === 'gold' ? T.gold : T.ink;
  const fg = kind === 'gold' ? T.goldInk : '#FFF9EA';
  fillPixel(host, px + 1, py + 3, tw, h, 4, 'rgba(30,18,8,0.32)');
  fillPixel(host, px, py, tw, h, 4, T.ink);
  fillPixel(host, px + 2, py + 2, tw - 4, h - 4, 3, bg);
  host.pixel(text, px + tw / 2, py + h / 2 + 1, { size, weight: 800, color: fg, align: 'center', baseline: 'middle', stroke: kind === 'gold' ? null : 'rgba(30,18,8,0.45)', strokeWidth: 2 });
  return { x: px, y: py, w: tw, h };
}

// ------------------------------ 独立 Host 适配器 ----------------------------
/**
 * 给非 Framework 页面用的轻量 host：
 *   const host = createHost(canvasOrCtx, { scale: 2 })
 * 提供 ctx / measure / text / pixel / addHit / activeHit / beginScroll / endScroll / closeModal
 */
export function createHost(canvasOrCtx, opts = {}) {
  const isCanvas = typeof canvasOrCtx.getContext === 'function';
  const ctx = isCanvas ? canvasOrCtx.getContext('2d') : canvasOrCtx;
  const scale = opts.scale ?? 2;
  const host = {
    ctx,
    W,
    H: opts.H ?? H,
    setH(h) { this.H = Math.max(H, Math.min(1120, Math.round(h) || H)); return this.H; },
    hits: [],
    scrollOffsets: {},
    _scroll: null,
    activeHit: null,
    _seq: 0,
    beginFrame() {
      this.hits = [];
      this._seq = 0;
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.globalAlpha = 1;
    },
    measure(str, size = 16, weight = 600, font = FONTS.body) {
      ctx.save();
      ctx.font = `${weight} ${size}px ${font}`;
      const w = ctx.measureText(String(str)).width;
      ctx.restore();
      return w;
    },
    text(str, x, y, o = {}) {
      const { size = 16, weight = 600, color = theme().ink, align = 'left', baseline = 'alphabetic', font = FONTS.body, shadow = null, stroke = null, strokeWidth = 3, alpha = 1 } = o;
      ctx.save();
      ctx.globalAlpha *= alpha;
      ctx.font = `${weight} ${size}px ${font}`;
      ctx.textAlign = align;
      ctx.textBaseline = baseline;
      if (stroke) { ctx.lineJoin = 'round'; ctx.strokeStyle = stroke; ctx.lineWidth = strokeWidth; ctx.strokeText(String(str), x, y); }
      if (shadow) { ctx.fillStyle = shadow; ctx.fillText(String(str), x + 1, y + 2); }
      ctx.fillStyle = color;
      ctx.fillText(String(str), x, y);
      ctx.restore();
    },
    pixel(str, x, y, o = {}) {
      return this.text(str, x, y, { ...o, font: FONTS.pixel });
    },
    measurePixel(str, size = 16, weight = 600) {
      return this.measure(str, size, weight, FONTS.pixel);
    },
    addHit(id, x, y, w, h, onClick, o = {}) {
      if (!id) id = `hit${++this._seq}`;
      this.hits.push({ id, x, y, w, h, onClick, disabled: !!o.disabled });
      return id;
    },
    beginScroll(id, x, y, w, h, contentH) {
      const max = Math.max(0, contentH - h);
      const off = Math.max(0, Math.min(max, this.scrollOffsets[id] || 0));
      this.scrollOffsets[id] = off;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();
      ctx.translate(0, -off);
      this._scroll = { id, x, y, w, h, contentH, offset: off, max };
      return { offset: off, max };
    },
    endScroll() {
      if (this._scroll) { ctx.restore(); this._scroll = null; }
    },
    closeModal() {},
    fillRoundRect(x, y, w, h, r, color) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
      ctx.fill();
    },
  };
  return host;
}
