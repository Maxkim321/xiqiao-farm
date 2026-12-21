// ---------------------------------------------------------------------------
// v2 Canvas UI 框架：像素/楷体双字体、木框/纸片面板、硬阴影、大触控、多指输入、按住检测
// 逻辑宽固定 480，逻辑高按屏幕比例自适应（854~1120），内部按 2x 渲染。
// ---------------------------------------------------------------------------
import { drawSprite } from './sprites.js';
import * as Kit from '../../ui-kit/src/index.js';

export const W = 480;
export const BASE_H = 854;
export const MAX_H = 1120;
export let H = BASE_H;

/** 设置逻辑高度（长屏手机自适应）；各 UI 模块 import 的 H 是 live binding，会同步更新 */
export function setLogicalHeight(h) {
  H = Math.max(BASE_H, Math.min(MAX_H, Math.round(h) || BASE_H));
  return H;
}

/** 按窗口比例计算逻辑高度：普通/桌面比例保持 854，长屏拉高填满 */
export function logicalHeightForViewport(vw, vh) {
  if (!vw || !vh) return BASE_H;
  return setLogicalHeight((W * vh) / vw);
}
export const FONT_PIXEL = '"Fusion12", "PingFang SC", "Microsoft YaHei", sans-serif';
export const FONT_BODY = '"WenKai", "Fusion12", "PingFang SC", "Microsoft YaHei", sans-serif';
export const FONT = FONT_BODY;

// 皮肤开关（v2.10）：默认使用 ui-kit 像素风皮肤；?ui=classic 回退旧皮肤
export const UI_MODE = (() => {
  try {
    if (typeof location !== 'undefined' && new URLSearchParams(location.search).get('ui') === 'classic') return 'classic';
  } catch { /* ignore */ }
  return 'pixel';
})();

// 色板（旧键保留兼容；像素皮肤下直接取 ui-kit 当前主题）
const LEGACY_C = {
  ink: '#3A2A1E', inkSoft: '#5B4330', muted: '#8a735c',
  cream: '#F8E8C6', paper: '#FFF4DC', paperDark: '#F0DDB8', creamDark: '#EAD7B2',
  border: '#5A3A22', borderSoft: '#b99668',
  orange: '#F2B441', orangeDark: '#b9782a', orangeLip: '#8f5a1e',
  green: '#3F6B2E', greenDark: '#2B4D1F', greenLip: '#1F3A16',
  leaf: '#7fae6a', leafDark: '#5f8c4e',
  red: '#B84A32', redDark: '#8f3524', redLip: '#6e271b',
  gold: '#F2B441', goldDark: '#c98f24',
  blue: '#4f8fa0', blueDark: '#3a6c7a', navy: '#2e4a55',
  white: '#ffffff', disabled: '#cdbfa6', disabledDark: '#b3a288', disabledText: '#8b7a66',
};
const PIXEL_C = {
  ink: '#3B2614', inkSoft: '#5A3E26', muted: '#8A6B48',
  cream: '#FBF0D8', paper: '#FFF4DC', paperDark: '#F2E0BE', creamDark: '#EAD7B2',
  border: '#8A5A32', borderSoft: '#B08A5E',
  orange: '#E8843C', orangeDark: '#B85A24', orangeLip: '#7E3A14',
  green: '#5E9440', greenDark: '#3F6B2E', greenLip: '#2C4D20',
  leaf: '#7BB04B', leafDark: '#4F8F3A',
  red: '#C94F3A', redDark: '#8E2F22', redLip: '#5E1D14',
  gold: '#F5C542', goldDark: '#D99A2B',
  blue: '#5DB3D4', blueDark: '#3E8FB5', navy: '#2e4a55',
  white: '#ffffff', disabled: '#C9B79A', disabledDark: '#9C8A6E', disabledText: '#6E5C44',
};
// 旧代码 import { C } 后直接读 C.xxx —— 导出对象按皮肤取色
export const C = UI_MODE === 'pixel' ? PIXEL_C : LEGACY_C;

// 旧按钮 style → ui-kit style 映射
const KIT_STYLE = {
  primary: 'primary', green: 'primary', secondary: 'secondary', light: 'secondary',
  accent: 'accent', reward: 'reward', danger: 'danger', ghost: 'ghost', textDanger: 'ghost',
};

// 把旧 C.* 颜色值映射到像素主题里的语义色（面板内联 fill/border 的兼容层）
const COLOR_MAP = {
  [LEGACY_C.paper]: PIXEL_C.paper, [LEGACY_C.cream]: PIXEL_C.cream, [LEGACY_C.creamDark]: PIXEL_C.creamDark,
  [LEGACY_C.paperDark]: PIXEL_C.paperDark, [LEGACY_C.border]: PIXEL_C.border, [LEGACY_C.borderSoft]: PIXEL_C.borderSoft,
  [LEGACY_C.ink]: PIXEL_C.ink, [LEGACY_C.inkSoft]: PIXEL_C.inkSoft, [LEGACY_C.muted]: PIXEL_C.muted,
  [LEGACY_C.green]: PIXEL_C.green, [LEGACY_C.red]: PIXEL_C.red, [LEGACY_C.orange]: PIXEL_C.orange,
  [LEGACY_C.gold]: PIXEL_C.gold, [LEGACY_C.blue]: PIXEL_C.blue, [LEGACY_C.leaf]: PIXEL_C.leaf,
};
function mapColor(v) {
  if (UI_MODE !== 'pixel' || typeof v !== 'string') return v;
  return COLOR_MAP[v] || v;
}

export class Framework {
  constructor(canvas, renderScale = 2) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.renderScale = renderScale;
    this.fitToWindow();
    this.ctx.setTransform(renderScale, 0, 0, renderScale, 0, 0);
    this.ctx.imageSmoothingEnabled = false;
    this.ctx.textBaseline = 'alphabetic';

    this.t = 0;
    this.dt = 0;
    this.hits = [];
    this.scrollRegions = [];
    this.scrollOffsets = {};
    this._scroll = null;
    this._hitSeq = 0;
    this.activeHit = null;
    this.pointer = { x: -999, y: -999, down: false, downX: 0, downY: 0, startX: 0, startY: 0, moved: false, scrollRegion: null, scrollStartOffset: 0 };
    this._ptr = new Map();
    this.hoverHit = null;
    this.toasts = [];
    this.floaters = [];
    this.particles = [];
    this.clickHook = null;
    this.onPointerDown = null;
    this.onPointerMove = null;
    this.onPointerUp = null;

    this._bindEvents();
    const onResize = () => this.fitToWindow();
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', onResize);
  }

  /** 按窗口比例适配逻辑高度并同步 canvas 像素尺寸与 CSS 尺寸（不拉伸、不裁切） */
  fitToWindow() {
    const vw = window.innerWidth || W;
    const vh = window.innerHeight || BASE_H;
    logicalHeightForViewport(vw, vh);
    this.H = H;
    const scale = Math.min(vw / W, vh / H);
    this.canvas.width = W * this.renderScale;
    this.canvas.height = H * this.renderScale;
    this.canvas.style.width = `${Math.floor(W * scale)}px`;
    this.canvas.style.height = `${Math.floor(H * scale)}px`;
    this.canvas.style.aspectRatio = `${W} / ${H}`;
    const fills = Math.abs(W * scale - vw) < 2 && Math.abs(H * scale - vh) < 2;
    this.canvas.classList.toggle('fullscreen-fill', fills);
    if (this.ctx) {
      this.ctx.setTransform(this.renderScale, 0, 0, this.renderScale, 0, 0);
      this.ctx.imageSmoothingEnabled = false;
    }
    if (this.onResize) this.onResize(H);
  }

  // ------------------------------ 输入 --------------------------------------
  toLogical(e) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * W,
      y: ((e.clientY - rect.top) / rect.height) * H,
    };
  }

  _bindEvents() {
    const cv = this.canvas;
    cv.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      const p = this.toLogical(e);
      if (this.onPointerDown && this.onPointerDown(p, e) === true) {
        this._ptr.set(e.pointerId, { hook: true, startX: p.x, startY: p.y });
        try { cv.setPointerCapture(e.pointerId); } catch { /* ignore */ }
        return;
      }
      const hit = this.pickHit(p.x, p.y);
      const state = { hit, startX: p.x, startY: p.y, moved: false, scrollRegion: null, scrollStartOffset: 0 };
      for (let i = this.scrollRegions.length - 1; i >= 0; i--) {
        const r = this.scrollRegions[i];
        if (p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) {
          state.scrollRegion = r;
          state.scrollStartOffset = this.scrollOffsets[r.id] || 0;
          break;
        }
      }
      this._ptr.set(e.pointerId, state);
      this.pointer.x = p.x;
      this.pointer.y = p.y;
      this.pointer.down = true;
      this.pointer.startX = p.x;
      this.pointer.startY = p.y;
      this.activeHit = hit ? { hit, id: hit.id, x: p.x, y: p.y } : null;
      if (hit && !hit.disabled) {
        try { hit.onDown?.(p, e); } catch (err) { console.error('[onDown]', err); }
      }
      try { cv.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    });

    cv.addEventListener('pointermove', (e) => {
      const p = this.toLogical(e);
      this.pointer.x = p.x;
      this.pointer.y = p.y;
      const st = this._ptr.get(e.pointerId);
      if (st?.hook) {
        this.onPointerMove?.(p, e);
        return;
      }
      if (!st) {
        const hit = this.pickHit(p.x, p.y);
        this.hoverHit = hit || null;
        cv.style.cursor = hit && !hit.disabled ? 'pointer' : 'default';
        return;
      }
      const dx = p.x - st.startX;
      const dy = p.y - st.startY;
      if (!st.moved && Math.hypot(dx, dy) > 9) {
        st.moved = true;
        if (this.activeHit && this.activeHit.hit === st.hit) this.activeHit = null;
      }
      if (st.moved && st.scrollRegion) {
        const r = st.scrollRegion;
        const max = Math.max(0, r.contentH - r.h);
        this.scrollOffsets[r.id] = Math.max(0, Math.min(max, st.scrollStartOffset - dy));
      }
    });

    const endPointer = (e) => {
      const p = this.toLogical(e);
      const st = this._ptr.get(e.pointerId);
      this._ptr.delete(e.pointerId);
      if (!this._ptr.size) {
        this.pointer.down = false;
        this.activeHit = null;
      }
      if (st?.hook) {
        this.onPointerUp?.(p, e);
        return;
      }
      if (!st) return;
      if (st.hit && !st.hit.disabled) {
        try { st.hit.onUp?.(p, e); } catch (err) { console.error('[onUp]', err); }
      }
      if (!st.moved && st.hit && !st.hit.disabled) {
        const hitNow = this.pickHit(p.x, p.y);
        if (hitNow && hitNow.id === st.hit.id) {
          if (this.clickHook && st.hit.sound !== 'none') this.clickHook(st.hit);
          try { st.hit.onClick?.(p); } catch (err) { console.error('[hit handler]', err); }
        }
      }
    };
    cv.addEventListener('pointerup', endPointer);
    cv.addEventListener('pointercancel', (e) => {
      const st = this._ptr.get(e.pointerId);
      this._ptr.delete(e.pointerId);
      const p = this.toLogical(e);
      if (st?.hook) this.onPointerUp?.(p, e);
      else if (st?.hit && !st.hit.disabled) {
        try { st.hit.onUp?.(p, e); } catch { /* ignore */ }
      }
      if (!this._ptr.size) {
        this.pointer.down = false;
        this.activeHit = null;
      }
    });
    cv.addEventListener('wheel', (e) => {
      e.preventDefault();
      const p = this.toLogical(e);
      for (let i = this.scrollRegions.length - 1; i >= 0; i--) {
        const r = this.scrollRegions[i];
        if (p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) {
          const max = Math.max(0, r.contentH - r.h);
          const cur = this.scrollOffsets[r.id] || 0;
          this.scrollOffsets[r.id] = Math.max(0, Math.min(max, cur + e.deltaY * 0.55));
          break;
        }
      }
    }, { passive: false });
  }

  pickHit(x, y) {
    for (let i = this.hits.length - 1; i >= 0; i--) {
      const h = this.hits[i];
      if (h.clip) {
        const c = h.clip;
        if (x < c.x || x > c.x + c.w || y < c.y || y > c.y + c.h) continue;
      }
      if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) return h;
    }
    return null;
  }

  addHit(id, x, y, w, h, onClick, opts = {}) {
    if (!id) id = `hit${++this._hitSeq}`;
    let hx = x;
    let hy = y;
    let clip = opts.clip || null;
    if (this._scroll) {
      const sc = this._scroll;
      hy = y - sc.offset;
      clip = { x: sc.x, y: sc.y, w: sc.w, h: sc.h };
    }
    const hit = {
      id, x: hx, y: hy, w, h,
      onClick, onDown: opts.onDown || null, onUp: opts.onUp || null,
      disabled: !!opts.disabled, sound: opts.sound, clip, cursor: opts.cursor,
    };
    this.hits.push(hit);
    return hit;
  }

  // ------------------------------ 绘制基元 ----------------------------------
  beginFrame() {
    this.hits = [];
    this.scrollRegions = [];
    this._scroll = null;
    this._hitSeq = 0;
    const ctx = this.ctx;
    ctx.setTransform(this.renderScale, 0, 0, this.renderScale, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  roundRectPath(x, y, w, h, r = 10) {
    const ctx = this.ctx;
    if (Array.isArray(r)) {
      const [tl, tr, br, bl] = r;
      ctx.beginPath();
      ctx.moveTo(x + tl, y);
      ctx.lineTo(x + w - tr, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + tr);
      ctx.lineTo(x + w, y + h - br);
      ctx.quadraticCurveTo(x + w, y + h, x + w - br, y + h);
      ctx.lineTo(x + bl, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - bl);
      ctx.lineTo(x, y + tl);
      ctx.quadraticCurveTo(x, y, x + tl, y);
      ctx.closePath();
      return;
    }
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  }

  fillRoundRect(x, y, w, h, r, color) {
    const ctx = this.ctx;
    this.roundRectPath(x, y, w, h, r);
    ctx.fillStyle = color;
    ctx.fill();
  }

  strokeRoundRect(x, y, w, h, r, color, lineWidth = 2) {
    const ctx = this.ctx;
    this.roundRectPath(x, y, w, h, r);
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }

  /** 纸片/木框面板：像素皮肤下 line>=3 用 ui-kit 木框面板，其余用切角纸卡；classic 回退旧实现 */
  panel(x, y, w, h, opts = {}) {
    const ctx = this.ctx;
    const { fill = C.paper, border = C.border, radius = 12, line = 3, shadow = 'rgba(58,42,30,0.32)', lift = 4 } = opts;
    if (UI_MODE === 'pixel') {
      const f = mapColor(fill);
      const b = mapColor(border);
      if (line >= 3) {
        Kit.panel(this, x, y, w, h, { fill: f, cut: 4, lift: Math.max(3, lift) });
      } else {
        Kit.card(this, x, y, w, h, {
          fill: f, border: b, cut: 3,
          shadow: !!shadow && lift >= 3,
          accent: opts.accent || null,
        });
      }
      return;
    }
    if (shadow) {
      ctx.fillStyle = shadow;
      this.roundRectPath(x, y + lift, w, h, radius);
      ctx.fill();
    }
    this.fillRoundRect(x, y, w, h, radius, border);
    this.fillRoundRect(x + line, y + line, w - line * 2, h - line * 2, Math.max(2, radius - line), fill);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    this.roundRectPath(x + line + 2, y + line, w - (line + 2) * 2, 2, 1);
    ctx.fill();
  }

  text(str, x, y, opts = {}) {
    const ctx = this.ctx;
    const {
      size = 18, weight = 500, color = C.ink, align = 'left', baseline = 'alphabetic',
      font = FONT_BODY, shadow = null, stroke = null, strokeWidth = 3, alpha = 1,
    } = opts;
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.font = `${weight} ${size}px ${font}`;
    ctx.textAlign = align;
    ctx.textBaseline = baseline;
    if (stroke) {
      ctx.lineJoin = 'round';
      ctx.strokeStyle = stroke;
      ctx.lineWidth = strokeWidth;
      ctx.strokeText(String(str), x, y);
    }
    if (shadow) {
      ctx.fillStyle = shadow;
      ctx.fillText(String(str), x + 1, y + 2);
    }
    ctx.fillStyle = color;
    ctx.fillText(String(str), x, y);
    ctx.restore();
  }

  pixel(str, x, y, opts = {}) {
    return this.text(str, x, y, { ...opts, font: FONT_PIXEL });
  }

  measure(str, size = 18, weight = 500, font = FONT_BODY) {
    const ctx = this.ctx;
    ctx.save();
    ctx.font = `${weight} ${size}px ${font}`;
    const w = ctx.measureText(String(str)).width;
    ctx.restore();
    return w;
  }

  measurePixel(str, size = 18, weight = 500) {
    return this.measure(str, size, weight, FONT_PIXEL);
  }

  paragraph(str, x, y, maxW, opts = {}) {
    const { size = 17, weight = 500, color = C.ink, lineHeight = Math.round(size * 1.5), maxLines = 99, font = FONT_BODY } = opts;
    const ctx = this.ctx;
    ctx.save();
    ctx.font = `${weight} ${size}px ${font}`;
    const chars = String(str).split('');
    const lines = [];
    let cur = '';
    for (const ch of chars) {
      if (ch === '\n') { lines.push(cur); cur = ''; continue; }
      const test = cur + ch;
      if (ctx.measureText(test).width > maxW && cur) { lines.push(cur); cur = ch; } else cur = test;
    }
    if (cur || !lines.length) lines.push(cur);
    ctx.restore();
    const shown = lines.slice(0, maxLines);
    shown.forEach((line, i) => {
      this.text(line, x, y + i * lineHeight + size, { size, weight, color, font });
    });
    return shown.length * lineHeight;
  }

  pill(x, y, w, h, opts = {}) {
    const {
      fill = 'rgba(58,42,30,0.62)', text = '', color = C.paper, size = 14, weight = 600,
      align = 'center', border = null, icon = null, iconScale = 1, iconGap = 4, font = FONT_PIXEL,
    } = opts;
    if (UI_MODE === 'pixel') {
      const cut = Math.min(3, Math.floor(h / 4));
      const px = Math.round(x), py = Math.round(y), hh = Math.round(h);
      if (border) Kit.fillPixel(this, px, py, w, hh, cut, mapColor(border));
      const ins = border ? 1.5 : 0;
      if (fill) Kit.fillPixel(this, px + ins, py + ins, w - ins * 2, hh - ins * 2, Math.max(1, cut - 1), fill);
      const tw = this.measure(text, size, weight, font);
      const totalW = tw + (icon ? 8 * iconScale + iconGap : 0);
      let tx = px + w / 2;
      if (align === 'left') tx = px + 10 + (icon ? 8 * iconScale + iconGap : 0);
      else if (icon) {
        const startX = px + (w - totalW) / 2;
        drawSprite(this.ctx, icon, startX + 4 * iconScale, py + hh / 2, { scale: iconScale });
        tx = startX + 8 * iconScale + iconGap + tw / 2;
      }
      if (text) this.text(text, tx, py + hh / 2 + 1, { size, weight, color, align: 'center', baseline: 'middle', font });
      return;
    }
    if (fill) this.fillRoundRect(x, y, w, h, h / 2, fill);
    if (border) this.strokeRoundRect(x, y, w, h, h / 2, border, 2);
    let tx = x + w / 2;
    const totalW = this.measure(text, size, weight, font) + (icon ? 8 * iconScale + iconGap : 0);
    if (align === 'left') tx = x + 12 + (icon ? 8 * iconScale + iconGap : 0);
    else if (align === 'center' && icon) {
      const startX = x + (w - totalW) / 2;
      drawSprite(this.ctx, icon, startX + 4 * iconScale, y + h / 2, { scale: iconScale });
      tx = startX + 8 * iconScale + iconGap + this.measure(text, size, weight, font) / 2;
    }
    if (text) this.text(text, tx, y + h / 2 + 1, { size, weight, color, align: 'center', baseline: 'middle', font });
  }

  progressBar(x, y, w, h, ratio, opts = {}) {
    const { bg = 'rgba(58,42,30,0.18)', fill = C.leaf, radius = h / 2, border = null } = opts;
    if (UI_MODE === 'pixel') {
      const T = Kit.theme();
      // 半透明深色槽在像素皮肤下会透出深木描边，统一换成实心浅木槽
      const bgMapped = typeof bg === 'string' && bg.startsWith('rgba(') ? '#E0CBA4' : mapColor(bg);
      Kit.progressBar(this, x, y, w, h, ratio, {
        fill: mapColor(fill), bg: bgMapped,
        border: border ? mapColor(border) : T.woodDeep,
      });
      return;
    }
    this.fillRoundRect(x, y, w, h, radius, bg);
    const clamped = Math.max(0, Math.min(1, ratio));
    if (clamped > 0.01) {
      const fw = Math.max(h * 0.6, w * clamped);
      this.fillRoundRect(x, y, Math.min(w, fw), h, radius, fill);
      this.fillRoundRect(x + 2, y + 2, Math.max(0, Math.min(w, fw) - 4), Math.max(1, h * 0.28), radius, 'rgba(255,255,255,0.28)');
    }
    if (border) this.strokeRoundRect(x, y, w, h, radius, border, 1.5);
  }

  icon(name, cx, cy, scale = 2, opts = {}) {
    drawSprite(this.ctx, name, cx, cy, { scale, ...opts });
  }

  /**
   * style: primary(深绿) | accent(金黄) | secondary(奶油纸) | light | ghost | danger | textDanger
   */
  button(opts) {
    const ctx = this.ctx;
    const {
      x, y, w, h, label = '', sub = null, icon = null, iconScale = 1.5,
      style = 'primary', size = 20, weight = 800, onClick, disabled = false,
      radius = Math.min(10, h / 2), sound = undefined, id = null, badge = null,
      align = 'center', font = FONT_PIXEL, onDown = null, onUp = null, noHit = false, pressed = false,
    } = opts;
    if (UI_MODE === 'pixel') {
      const spriteIcon = icon && typeof icon === 'string' && !Kit.hasIcon(icon) ? icon : null;
      const kitIcon = icon && !spriteIcon ? icon : null;
      return Kit.button(this, {
        x, y, w, h, label, sub, icon: kitIcon,
        iconRender: spriteIcon ? (c, cx, cy, iw) => drawSprite(c, spriteIcon, cx, cy, { scale: iw / 8 }) : null,
        style: KIT_STYLE[style] || 'primary', size, weight, disabled,
        onClick: noHit ? null : onClick, onDown, onUp,
        sound: sound === undefined ? 'none' : sound,
        id, badge, font, align, noHit, pressed,
        textColor: style === 'textDanger' ? C.red : null,
      });
    }
    const btnId = id || `btn:${label}:${Math.round(x)},${Math.round(y)},${Math.round(w)}`;
    const isPressed = pressed || (this.activeHit && this.activeHit.id === btnId && !disabled);
    const theme = {
      primary: { fill: C.green, lip: C.greenLip, border: '#182c11', text: '#FFF6E0' },
      green: { fill: C.green, lip: C.greenLip, border: '#182c11', text: '#FFF6E0' },
      accent: { fill: C.orange, lip: C.orangeLip, border: '#6b4212', text: '#3A2410' },
      secondary: { fill: C.paper, lip: '#c9ab7c', border: C.border, text: C.ink },
      light: { fill: '#fff1d4', lip: '#d6bd91', border: C.border, text: C.ink },
      ghost: { fill: 'rgba(255,244,220,0.0)', lip: null, text: C.ink, border: null },
      textDanger: { fill: 'rgba(184,74,50,0.10)', lip: null, text: C.red, border: null },
      danger: { fill: C.red, lip: C.redLip, border: '#4f1a11', text: '#FFF4DC' },
      disabled: { fill: C.disabled, lip: C.disabledDark, border: '#8f7f68', text: C.disabledText },
    }[disabled ? 'disabled' : style] || {};
    const off = isPressed ? 2 : 0;
    const drawY = y + off;
    if (theme.lip) {
      this.fillRoundRect(x, drawY + (isPressed ? 1 : 4), w, h, radius, theme.lip);
      this.fillRoundRect(x, drawY, w, h, radius, theme.border);
      this.fillRoundRect(x + 3, drawY + 3, w - 6, h - 6, Math.max(2, radius - 2), theme.fill);
      this.fillRoundRect(x + 8, drawY + 5, w - 16, Math.max(2, h * 0.16), radius, 'rgba(255,255,255,0.18)');
    } else {
      this.fillRoundRect(x, drawY, w, h, radius, theme.fill);
    }
    const labelSize = Math.min(size, Math.floor(h * 0.52));
    const labelW = label ? this.measure(label, labelSize, weight, font) : 0;
    const iconW = icon ? 8 * iconScale : 0;
    const contentW = labelW + (icon ? iconW + 6 : 0);
    let startX = align === 'center' ? x + (w - contentW) / 2 : x + 16;
    const midY = drawY + h / 2 + (sub ? -8 : 1);
    if (icon) {
      drawSprite(ctx, icon, startX + iconW / 2, midY, { scale: iconScale });
      startX += iconW + 6;
    }
    if (label) this.text(label, startX, midY, { size: labelSize, weight, color: theme.text, baseline: 'middle', font });
    if (sub) {
      this.text(sub, x + w / 2, drawY + h / 2 + 16, {
        size: 13, weight: 500, color: disabled ? C.disabledText : theme.text, align: 'center', baseline: 'middle', font: FONT_BODY, alpha: 0.85,
      });
    }
    if (badge) {
      const bw = Math.max(22, this.measure(String(badge), 13, 700, FONT_PIXEL) + 12);
      this.fillRoundRect(x + w - bw + 4, drawY - 6, bw, 22, 11, C.red);
      this.pixel(String(badge), x + w - bw / 2 + 4, drawY + 5, { size: 13, weight: 700, color: '#FFF4DC', align: 'center', baseline: 'middle' });
    }
    if (!noHit) {
      if (disabled) this.addHit(btnId, x, y, w, h, null, { disabled: true, sound: 'none' });
      else this.addHit(btnId, x, y, w, h + 2, onClick, { sound, onDown, onUp });
    }
    return btnId;
  }

  roundButton(opts) {
    const { x, y, r = 24, label = '×', onClick, style = 'secondary', size = 24, sound = undefined, id = null } = opts;
    const rid = id || `rb:${Math.round(x)},${Math.round(y)}`;
    if (UI_MODE === 'pixel') {
      if (label === '×') {
        Kit.closeButton(this, x, y, r, onClick, rid);
        return;
      }
      const T = Kit.theme();
      const ctx = this.ctx;
      const pressed = this.activeHit && this.activeHit.id === rid;
      const off = pressed ? 2 : 0;
      const fill = style === 'primary' ? T.green : style === 'accent' ? T.orange : style === 'danger' ? T.red : T.wood;
      const ink = style === 'secondary' ? T.ink : '#FFF9EA';
      ctx.fillStyle = 'rgba(30,18,8,0.32)';
      ctx.beginPath(); ctx.arc(x, y + off + 3, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = T.ink;
      ctx.beginPath(); ctx.arc(x, y + off, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = fill;
      ctx.beginPath(); ctx.arc(x, y + off, r - 2.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,249,234,0.28)';
      ctx.beginPath(); ctx.arc(x, y + off - r * 0.28, r * 0.46, 0, Math.PI * 2); ctx.fill();
      this.text(label, x, y + off + 1, { size, weight: 800, color: ink, align: 'center', baseline: 'middle', font: FONT_PIXEL });
      this.addHit(rid, x - r, y - r, r * 2, r * 2, onClick, { sound });
      return;
    }
    const pressed = this.activeHit && this.activeHit.id === rid;
    const off = pressed ? 2 : 0;
    const fill = style === 'primary' ? C.green : style === 'accent' ? C.orange : style === 'danger' ? C.red : C.paper;
    const lip = style === 'primary' ? C.greenLip : style === 'accent' ? C.orangeLip : style === 'danger' ? C.redLip : '#c9ab7c';
    const ink = style === 'primary' || style === 'danger' ? '#FFF4DC' : C.ink;
    const border = style === 'primary' ? '#182c11' : style === 'danger' ? '#4f1a11' : C.border;
    this.ctx.fillStyle = lip;
    this.ctx.beginPath();
    this.ctx.arc(x, y + off + 4, r, 0, Math.PI * 2);
    this.ctx.fill();
    this.ctx.fillStyle = border;
    this.ctx.beginPath();
    this.ctx.arc(x, y + off, r, 0, Math.PI * 2);
    this.ctx.fill();
    this.ctx.fillStyle = fill;
    this.ctx.beginPath();
    this.ctx.arc(x, y + off, r - 3, 0, Math.PI * 2);
    this.ctx.fill();
    this.text(label, x, y + off + 1, { size, weight: 800, color: ink, align: 'center', baseline: 'middle', font: FONT_PIXEL });
    this.addHit(rid, x - r, y - r, r * 2, r * 2, onClick, { sound });
  }

  // ------------------------------ 滚动容器 ----------------------------------
  beginScroll(id, x, y, w, h, contentH) {
    const max = Math.max(0, contentH - h);
    const off = Math.max(0, Math.min(max, this.scrollOffsets[id] || 0));
    this.scrollOffsets[id] = off;
    this.scrollRegions.push({ id, x, y, w, h, contentH });
    const ctx = this.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.translate(0, -off);
    this._scroll = { id, x, y, w, h, contentH, offset: off, max };
    return { offset: off, max };
  }

  endScroll() {
    if (this._scroll) {
      this.ctx.restore();
      this._scroll = null;
    }
  }

  // ------------------------------ 特效 --------------------------------------
  toast(text, opts = {}) {
    const { kind = 'info', duration = 2.4 } = opts;
    this.toasts.push({ text, kind, t: 0, duration, id: Math.random() });
    if (this.toasts.length > 3) this.toasts.shift();
  }

  floatText(x, y, text, opts = {}) {
    this.floaters.push({
      x, y, text, t: 0, life: opts.life || 1.2, rise: opts.rise || 40,
      color: opts.color || C.paper, size: opts.size || 18, weight: opts.weight || 800,
      stroke: opts.stroke || 'rgba(58,42,30,0.9)', drift: opts.drift || 0, font: opts.font || FONT_PIXEL,
    });
  }

  burst(x, y, color, count = 10, opts = {}) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (opts.speed || 95) * (0.4 + Math.random() * 0.8);
      this.particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (opts.up || 45),
        g: opts.gravity ?? 230, life: 0.5 + Math.random() * 0.45, t: 0,
        size: opts.size || 3 + Math.random() * 3, color, shape: opts.shape || 'square',
      });
    }
  }

  confetti(x, y, count = 36, colors = ['#F2B441', '#F4A259', '#8cc084', '#74bcc7', '#B84A32', '#FFF4DC']) {
    for (let i = 0; i < count; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.9;
      const sp = 140 + Math.random() * 190;
      this.particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        g: 380, life: 0.9 + Math.random() * 0.6, t: 0,
        size: 3 + Math.random() * 3.5, color: colors[i % colors.length],
        shape: 'rect', rot: Math.random() * 6.28, vrot: (Math.random() - 0.5) * 10,
      });
    }
  }

  updateFx(dt) {
    this.t += dt;
    for (const t of this.toasts) t.t += dt;
    this.toasts = this.toasts.filter((t) => t.t < t.duration);
    for (const f of this.floaters) f.t += dt;
    this.floaters = this.floaters.filter((f) => f.t < f.life);
    for (const p of this.particles) {
      p.t += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.g * dt;
      if (p.vrot) p.rot += p.vrot * dt;
    }
    this.particles = this.particles.filter((p) => p.t < p.life);
  }

  drawWorldFx() {
    const ctx = this.ctx;
    for (const p of this.particles) {
      const a = Math.max(0, 1 - p.t / p.life);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      if (p.shape === 'circle') {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size / 2, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.rot) {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 1.4);
      } else {
        ctx.fillRect(Math.round(p.x - p.size / 2), Math.round(p.y - p.size / 2), p.size, p.size);
      }
      ctx.restore();
    }
    for (const f of this.floaters) {
      const k = f.t / f.life;
      const ease = 1 - Math.pow(1 - k, 2.2);
      const alpha = k < 0.7 ? 1 : Math.max(0, 1 - (k - 0.7) / 0.3);
      this.text(f.text, f.x + f.drift * k, f.y - f.rise * ease, {
        size: f.size, weight: f.weight, color: f.color, align: 'center', baseline: 'middle',
        stroke: f.stroke, strokeWidth: 4, alpha, font: f.font,
      });
    }
  }

  drawToasts() {
    if (!this.toasts.length) return;
    const ctx = this.ctx;
    const hasModal = !!(this.modals && this.modals.length);
    // 长提示自动折行（最多 3 行），避免 Toast 超出屏幕
    const items = this.toasts.map((t) => {
      let lines = [String(t.text)];
      let size = 17;
      if (this.measure(lines[0], size, 600) > 424) {
        size = 15;
        const ls = [];
        let cur = '';
        for (const ch of String(t.text)) {
          if (cur && this.measure(cur + ch, size, 600) > 424) { ls.push(cur); cur = ch; }
          else cur += ch;
        }
        if (cur) ls.push(cur);
        lines = ls.slice(0, 3);
      }
      return { t, lines, size, h: lines.length === 1 ? 40 : 14 + lines.length * 21 };
    });
    const totalH = items.reduce((a, it) => a + it.h + 6, 0) - 6;
    let ty = hasModal ? H - 20 - totalH : 100;
    for (const it of items) {
      const t = it.t;
      const fadeIn = Math.min(1, t.t / 0.18);
      const fadeOut = Math.min(1, Math.max(0, (t.duration - t.t) / 0.25));
      const a = Math.min(fadeIn, fadeOut);
      const maxW = Math.max(...it.lines.map((l) => this.measure(l, it.size, 600)));
      const w = Math.min(456, maxW + 40);
      const x = (W - w) / 2;
      const y = ty - (1 - fadeIn) * 8;
      ctx.save();
      ctx.globalAlpha = a;
      if (UI_MODE === 'pixel') {
        const Tk = Kit.theme();
        const bg = t.kind === 'error' ? Tk.red : t.kind === 'success' ? Tk.green : t.kind === 'gold' ? Tk.gold : Tk.woodDeep;
        const fg = t.kind === 'gold' ? Tk.goldInk : '#FFF9EA';
        Kit.fillPixel(this, x + 1, y + 4, w, it.h, 4, 'rgba(30,18,8,0.34)');
        Kit.fillPixel(this, x, y, w, it.h, 4, Tk.ink);
        Kit.fillPixel(this, x + 2, y + 2, w - 4, it.h - 4, 3, bg);
        if (it.lines.length === 1) {
          this.text(it.lines[0], W / 2, y + it.h / 2 + 1, { size: it.size, weight: 700, color: fg, align: 'center', baseline: 'middle' });
        } else {
          const startY = y + (it.h - (it.lines.length - 1) * 21) / 2 + 1;
          it.lines.forEach((ln, i) => {
            this.text(ln, W / 2, startY + i * 21, { size: it.size, weight: 700, color: fg, align: 'center', baseline: 'middle' });
          });
        }
        ctx.restore();
        ty += it.h + 6;
        continue;
      }
      const bg = t.kind === 'error' ? '#8f3129' : t.kind === 'success' ? '#2f5a2a' : t.kind === 'gold' ? '#7a5a1e' : 'rgba(58,42,30,0.9)';
      this.fillRoundRect(x, y + 3, w, it.h, 12, 'rgba(0,0,0,0.25)');
      this.fillRoundRect(x, y, w, it.h, 12, bg);
      if (it.lines.length === 1) {
        this.text(it.lines[0], W / 2, y + it.h / 2 + 1, { size: it.size, weight: 600, color: '#FFF4DC', align: 'center', baseline: 'middle' });
      } else {
        const startY = y + (it.h - (it.lines.length - 1) * 21) / 2 + 1;
        it.lines.forEach((ln, i) => {
          this.text(ln, W / 2, startY + i * 21, { size: it.size, weight: 600, color: '#FFF4DC', align: 'center', baseline: 'middle' });
        });
      }
      ctx.restore();
      ty += it.h + 6;
    }
  }

  drawFx() {
    this.drawWorldFx();
    this.drawToasts();
  }
}
