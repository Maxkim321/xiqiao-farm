// ---------------------------------------------------------------------------
// 极简 Canvas 游戏 UI 框架：坐标系、点击命中、滚动容器、绘制基元、按钮、飘字/粒子、Toast
// 逻辑分辨率 480×854，内部按 RENDER_SCALE 放大绘制以保证文字和像素都清晰。
// ---------------------------------------------------------------------------
import { drawSprite } from './sprites.js';

export const W = 480;
export const H = 854;
export const FONT = '"PingFang SC", "Microsoft YaHei", "Noto Sans SC", system-ui, sans-serif';

export const C = {
  ink: '#3a2b20',
  inkSoft: '#6b5746',
  muted: '#9a8672',
  cream: '#fff7e8',
  creamDark: '#f3e6cf',
  border: '#7a5a3e',
  borderSoft: '#d8c2a0',
  orange: '#f4a259',
  orangeDark: '#c97a34',
  orangeLip: '#b96a28',
  green: '#3f6b4f',
  greenDark: '#2b4d38',
  greenLip: '#234030',
  leaf: '#8cc084',
  leafDark: '#5f9c5c',
  red: '#e8675a',
  redDark: '#b9473e',
  gold: '#ffd27a',
  goldDark: '#e0a63e',
  blue: '#74bcc7',
  blueDark: '#4f96a6',
  navy: '#2e4a55',
  white: '#ffffff',
  disabled: '#d8cfc0',
  disabledDark: '#bfb3a0',
  disabledText: '#9b9184',
};

export class Framework {
  constructor(canvas, renderScale = 2) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.renderScale = renderScale;
    canvas.width = W * renderScale;
    canvas.height = H * renderScale;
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
    this.hoverHit = null;
    this.pointer = {
      x: -999, y: -999, down: false, downX: 0, downY: 0,
      startX: 0, startY: 0, moved: false, scrollRegion: null, scrollStartOffset: 0,
    };
    this.toasts = [];
    this.floaters = [];
    this.particles = [];
    this.clickHook = null; // (hit) => void
    this.hitBlockers = 0;
    this.modalBlocker = null; // full-screen hit that blocks scene hits

    this._bindEvents();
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
      this.pointer.x = p.x;
      this.pointer.y = p.y;
      this.pointer.down = true;
      this.pointer.startX = p.x;
      this.pointer.startY = p.y;
      this.pointer.moved = false;
      this.pointer.scrollRegion = null;
      // 找到指针下的最上层滚动区域（用于拖动滚动）
      for (let i = this.scrollRegions.length - 1; i >= 0; i--) {
        const r = this.scrollRegions[i];
        if (p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) {
          this.pointer.scrollRegion = r;
          this.pointer.scrollStartOffset = this.scrollOffsets[r.id] || 0;
          break;
        }
      }
      const hit = this.pickHit(p.x, p.y);
      this.activeHit = hit
        ? { hit, id: hit.id, x: p.x, y: p.y, startX: p.x, startY: p.y }
        : null;
      try {
        cv.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
    });

    cv.addEventListener('pointermove', (e) => {
      const p = this.toLogical(e);
      this.pointer.x = p.x;
      this.pointer.y = p.y;
      if (!this.pointer.down) {
        const hit = this.pickHit(p.x, p.y);
        this.hoverHit = hit || null;
        cv.style.cursor = hit && !hit.disabled ? 'pointer' : 'default';
        return;
      }
      const dx = p.x - this.pointer.startX;
      const dy = p.y - this.pointer.startY;
      if (!this.pointer.moved && Math.hypot(dx, dy) > 8) {
        this.pointer.moved = true;
        this.activeHit = null;
      }
      if (this.pointer.moved && this.pointer.scrollRegion) {
        const r = this.pointer.scrollRegion;
        const max = Math.max(0, r.contentH - r.h);
        const next = Math.max(0, Math.min(max, this.pointer.scrollStartOffset - dy));
        this.scrollOffsets[r.id] = next;
      }
    });

    const endPointer = (e) => {
      if (!this.pointer.down) return;
      const p = this.toLogical(e);
      const wasClick = !this.pointer.moved;
      const active = this.activeHit;
      this.pointer.down = false;
      this.activeHit = null;
      this.pointer.scrollRegion = null;
      if (wasClick && active) {
        const hit = this.pickHit(p.x, p.y);
        if (hit && hit.id === active.id && !hit.disabled) {
          if (this.clickHook && hit.sound !== 'none') this.clickHook(hit);
          try {
            hit.onClick?.(p);
          } catch (err) {
            console.error('[hit handler]', err);
          }
        }
      }
    };
    cv.addEventListener('pointerup', endPointer);
    cv.addEventListener('pointercancel', (e) => {
      this.pointer.down = false;
      this.activeHit = null;
      this.pointer.scrollRegion = null;
    });
    cv.addEventListener(
      'wheel',
      (e) => {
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
      },
      { passive: false }
    );
  }

  pickHit(x, y) {
    for (let i = this.hits.length - 1; i >= 0; i--) {
      const h = this.hits[i];
      if (h.clip) {
        const c = h.clip;
        if (x < c.x || x > c.x + c.w || y < c.y || y > c.y + c.h) continue;
      }
      if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) {
        return h;
      }
    }
    return null;
  }

  /** 注册点击区域。坐标基于当前绘制坐标系（滚动容器内会自动换算） */
  addHit(id, x, y, w, h, onClick, opts = {}) {
    if (!id) id = `hit${++this._hitSeq}`;
    let hx = x;
    let hy = y;
    let clip = opts.clip || null;
    if (this._scroll) {
      const sc = this._scroll;
      hy = y - sc.offset;
      clip = { x: sc.x, y: sc.y, w: sc.w, h: sc.h };
      hx = x;
    }
    const hit = {
      id, x: hx, y: hy, w, h, onClick,
      disabled: !!opts.disabled,
      sound: opts.sound,
      clip,
      cursor: opts.cursor,
    };
    this.hits.push(hit);
    return hit;
  }

  addBlocker() {
    this.hits.push({ id: 'blocker' + ++this._hitSeq, x: 0, y: 0, w: W, h: H, blocker: true, clip: null, onClick: () => {} });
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

  roundRectPath(x, y, w, h, r = 12) {
    const ctx = this.ctx;
    let rr = r;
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
    rr = Math.min(r, w / 2, h / 2);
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

  /** 卡片 / 面板：底边厚阴影 + 描边 + 填充 */
  panel(x, y, w, h, opts = {}) {
    const ctx = this.ctx;
    const {
      fill = C.cream, border = C.border, radius = 16, line = 2.5,
      shadow = 'rgba(43,35,32,0.20)', lift = 4, shadowBlur = 0,
    } = opts;
    if (shadow) {
      ctx.fillStyle = shadow;
      this.roundRectPath(x, y + lift, w, h, radius);
      ctx.fill();
    }
    this.fillRoundRect(x, y, w, h, radius, border);
    this.fillRoundRect(x + line, y + line, w - line * 2, h - line * 2, Math.max(2, radius - line), fill);
  }

  text(str, x, y, opts = {}) {
    const ctx = this.ctx;
    const {
      size = 16, weight = 500, color = C.ink, align = 'left', baseline = 'alphabetic',
      font = FONT, shadow = null, stroke = null, strokeWidth = 3, alpha = 1,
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

  measure(str, size = 16, weight = 500) {
    const ctx = this.ctx;
    ctx.save();
    ctx.font = `${weight} ${size}px ${FONT}`;
    const w = ctx.measureText(String(str)).width;
    ctx.restore();
    return w;
  }

  /** 自动换行绘制段落（中文按字宽折行），返回占用高度 */
  paragraph(str, x, y, maxW, opts = {}) {
    const { size = 15, weight = 500, color = C.ink, lineHeight = Math.round(size * 1.55), maxLines = 99 } = opts;
    const ctx = this.ctx;
    ctx.save();
    ctx.font = `${weight} ${size}px ${FONT}`;
    const chars = String(str).split('');
    const lines = [];
    let cur = '';
    for (const ch of chars) {
      if (ch === '\n') {
        lines.push(cur);
        cur = '';
        continue;
      }
      const test = cur + ch;
      if (ctx.measureText(test).width > maxW && cur) {
        lines.push(cur);
        cur = ch;
      } else {
        cur = test;
      }
    }
    if (cur || !lines.length) lines.push(cur);
    ctx.restore();
    const shown = lines.slice(0, maxLines);
    shown.forEach((line, i) => {
      this.text(line, x, y + i * lineHeight + size, { size, weight, color });
    });
    return shown.length * lineHeight;
  }

  pill(x, y, w, h, opts = {}) {
    const {
      fill = 'rgba(43,35,32,0.55)', text = '', color = C.cream, size = 13, weight = 600,
      align = 'center', border = null, icon = null, iconScale = 1, iconGap = 4,
    } = opts;
    if (fill) this.fillRoundRect(x, y, w, h, h / 2, fill);
    if (border) this.strokeRoundRect(x, y, w, h, h / 2, border, 1.5);
    let tx = x + w / 2;
    let totalW = this.measure(text, size, weight);
    if (icon) totalW += 8 * iconScale + iconGap;
    if (align === 'left') tx = x + 10 + (icon ? 8 * iconScale + iconGap : 0);
    else if (align === 'center' && icon) {
      const startX = x + (w - totalW) / 2;
      drawSprite(this.ctx, icon, startX + 4 * iconScale, y + h / 2, { scale: iconScale });
      tx = startX + 8 * iconScale + iconGap + this.measure(text, size, weight) / 2;
    }
    if (text) this.text(text, tx, y + h / 2 + 1, { size, weight, color, align: 'center', baseline: 'middle' });
  }

  progressBar(x, y, w, h, ratio, opts = {}) {
    const { bg = 'rgba(43,35,32,0.15)', fill = C.leaf, radius = h / 2, border = null } = opts;
    this.fillRoundRect(x, y, w, h, radius, bg);
    const clamped = Math.max(0, Math.min(1, ratio));
    if (clamped > 0.01) {
      const fw = Math.max(h * 0.6, w * clamped);
      this.fillRoundRect(x, y, Math.min(w, fw), h, radius, fill);
      // 高光
      this.fillRoundRect(x + 2, y + 2, Math.max(0, Math.min(w, fw) - 4), Math.max(1, h * 0.28), radius, 'rgba(255,255,255,0.25)');
    }
    if (border) this.strokeRoundRect(x, y, w, h, radius, border, 1.5);
  }

  icon(name, cx, cy, scale = 2, opts = {}) {
    drawSprite(this.ctx, name, cx, cy, { scale, ...opts });
  }

  /**
   * 通用按钮（边画边注册 hit）
   * style: primary | green | secondary | ghost | danger | light
   */
  button(opts) {
    const ctx = this.ctx;
    const {
      x, y, w, h, label = '', sub = null, icon = null, iconScale = 1.5,
      style = 'primary', size = 17, weight = 700, onClick, disabled = false,
      radius = Math.min(16, h / 2), sound = undefined, id = null, badge = null,
      align = 'center',
    } = opts;
    const btnId = id || `btn:${label}:${Math.round(x)},${Math.round(y)},${Math.round(w)}`;
    const isPressed = this.activeHit && this.activeHit.id === btnId && !disabled;

    const theme = {
      primary: { fill: C.orange, lip: C.orangeLip, text: '#3a2614', border: '#8f5a2a' },
      green: { fill: C.green, lip: C.greenLip, text: C.cream, border: '#1f392b' },
      secondary: { fill: C.cream, lip: '#dcc29a', text: C.ink, border: C.border },
      light: { fill: '#fff1d8', lip: '#e2c69c', text: C.ink, border: C.border },
      ghost: { fill: 'rgba(255,247,232,0.0)', lip: null, text: C.ink, border: null },
      textDanger: { fill: 'rgba(232,103,90,0.08)', lip: null, text: '#a8473d', border: null },
      danger: { fill: C.red, lip: C.redDark, text: C.cream, border: '#7a2c26' },
      disabled: { fill: C.disabled, lip: C.disabledDark, text: C.disabledText, border: '#a89a87' },
    }[disabled ? 'disabled' : style] || {};

    const pressOffset = isPressed ? 2 : 0;
    const drawY = y + pressOffset;

    if (theme.lip) {
      // 底部厚边
      this.fillRoundRect(x, drawY + (isPressed ? 1 : 4), w, h, radius, theme.lip);
      this.fillRoundRect(x, drawY, w, h, radius, theme.border);
      this.fillRoundRect(x + 2, drawY + 2, w - 4, h - 4, Math.max(2, radius - 2), theme.fill);
      // 顶部高光
      this.fillRoundRect(x + 6, drawY + 4, w - 12, Math.max(2, h * 0.18), radius, 'rgba(255,255,255,0.18)');
    } else {
      this.fillRoundRect(x, drawY, w, h, radius, theme.fill);
    }

    let contentW = 0;
    const labelW = label ? this.measure(label, size, weight) : 0;
    const iconW = icon ? 8 * iconScale : 0;
    contentW = labelW + (icon ? iconW + 6 : 0);
    let startX = align === 'center' ? x + (w - contentW) / 2 : x + 16;
    const midY = drawY + h / 2 + (sub ? -7 : 1);
    if (icon) {
      drawSprite(ctx, icon, startX + iconW / 2, midY, { scale: iconScale });
      startX += iconW + 6;
    }
    if (label) {
      this.text(label, startX, midY, { size, weight, color: theme.text, baseline: 'middle' });
    }
    if (sub) {
      this.text(sub, x + w / 2, drawY + h / 2 + 14, {
        size: 11, weight: 500, color: disabled ? C.disabledText : theme.text, align: 'center', baseline: 'middle', alpha: 0.8,
      });
    }
    if (badge) {
      const bw = Math.max(18, this.measure(String(badge), 11, 700) + 10);
      this.fillRoundRect(x + w - bw + 4, drawY - 5, bw, 18, 9, C.red);
      this.text(String(badge), x + w - bw / 2 + 4, drawY + 4, { size: 11, weight: 700, color: C.cream, align: 'center', baseline: 'middle' });
    }

    if (disabled) {
      this.addHit(btnId, x, y, w, h, null, { disabled: true, sound: 'none' });
    } else {
      this.addHit(btnId, x, y, w, h + 2, onClick, { sound });
    }
    return btnId;
  }

  /** 圆形图标按钮（关闭等） */
  roundButton(opts) {
    const { x, y, r = 22, label = '×', onClick, style = 'secondary', size = 22, sound = undefined } = opts;
    const isPressed = this.activeHit && this.activeHit.id === `rb:${Math.round(x)},${Math.round(y)}`;
    const off = isPressed ? 2 : 0;
    const fill = style === 'primary' ? C.orange : style === 'danger' ? C.red : C.cream;
    const lip = style === 'primary' ? C.orangeLip : style === 'danger' ? C.redDark : '#d9c29c';
    const ink = style === 'primary' ? '#3a2614' : style === 'danger' ? C.cream : C.ink;
    this.ctx.fillStyle = lip;
    this.ctx.beginPath();
    this.ctx.arc(x, y + off + 3, r, 0, Math.PI * 2);
    this.ctx.fill();
    this.ctx.fillStyle = C.border;
    this.ctx.beginPath();
    this.ctx.arc(x, y + off, r, 0, Math.PI * 2);
    this.ctx.fill();
    this.ctx.fillStyle = fill;
    this.ctx.beginPath();
    this.ctx.arc(x, y + off, r - 2.5, 0, Math.PI * 2);
    this.ctx.fill();
    this.text(label, x, y + off + 1, { size, weight: 700, color: ink, align: 'center', baseline: 'middle' });
    this.addHit(`rb:${Math.round(x)},${Math.round(y)}`, x - r, y - r, r * 2, r * 2, onClick, { sound });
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

  /** 滚动容器内的裁剪（用于列表项渐隐/绘制，不改滚动状态） */
  clipRect(x, y, w, h, fn) {
    const ctx = this.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    fn();
    ctx.restore();
  }

  // ------------------------------ 特效：Toast / 飘字 / 粒子 -------------------
  toast(text, opts = {}) {
    const { kind = 'info', duration = 2.2 } = opts;
    this.toasts.push({ text, kind, t: 0, duration, id: Math.random() });
    if (this.toasts.length > 3) this.toasts.shift();
  }

  floatText(x, y, text, opts = {}) {
    this.floaters.push({
      x, y, text, t: 0, life: opts.life || 1.1, rise: opts.rise || 38,
      color: opts.color || C.cream, size: opts.size || 17, weight: opts.weight || 800,
      stroke: opts.stroke || 'rgba(43,35,32,0.85)', drift: opts.drift || 0,
    });
  }

  burst(x, y, color, count = 10, opts = {}) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (opts.speed || 90) * (0.4 + Math.random() * 0.8);
      this.particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (opts.up || 40),
        g: opts.gravity ?? 220, life: 0.5 + Math.random() * 0.45, t: 0,
        size: opts.size || 3 + Math.random() * 3, color,
        shape: opts.shape || 'square',
      });
    }
  }

  confetti(x, y, count = 36, colors = ['#ffd27a', '#f4a259', '#8cc084', '#74bcc7', '#ef6f6c']) {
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
    // 粒子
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
    // 飘字
    for (const f of this.floaters) {
      const k = f.t / f.life;
      const ease = 1 - Math.pow(1 - k, 2.2);
      const alpha = k < 0.7 ? 1 : Math.max(0, 1 - (k - 0.7) / 0.3);
      this.text(f.text, f.x + f.drift * k, f.y - f.rise * ease, {
        size: f.size, weight: f.weight, color: f.color, align: 'center', baseline: 'middle',
        stroke: f.stroke, strokeWidth: 3, alpha,
      });
    }
  }

  drawToasts() {
    const ctx = this.ctx;
    // Toast
    let ty = 62;
    for (const t of this.toasts) {
      const fadeIn = Math.min(1, t.t / 0.18);
      const fadeOut = Math.min(1, Math.max(0, (t.duration - t.t) / 0.25));
      const a = Math.min(fadeIn, fadeOut);
      const w = Math.min(400, this.measure(t.text, 14, 600) + 36);
      const x = (W - w) / 2;
      const y = ty - (1 - fadeIn) * 8;
      ctx.save();
      ctx.globalAlpha = a;
      const bg = t.kind === 'error' ? '#8f3129' : t.kind === 'success' ? '#2f5a43' : t.kind === 'gold' ? '#7a5a1e' : 'rgba(43,35,32,0.88)';
      this.fillRoundRect(x, y, w, 34, 12, bg);
      this.text(t.text, W / 2, y + 18, { size: 14, weight: 600, color: C.cream, align: 'center', baseline: 'middle' });
      ctx.restore();
      ty += 40;
    }
  }

  drawFx() {
    this.drawWorldFx();
    this.drawToasts();
  }
}
