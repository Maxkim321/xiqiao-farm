// ---------------------------------------------------------------------------
// UI Demo · 高精度像素村庄主界面场景（480×854 逻辑像素 = 1:1 艺术像素）
// 方向：Stardew / Fields of Mistria 式暖色像素农场：3-4 阶色带 + 选择性描边 + 团簇阴影
// 只在首次绘制时生成一次，缓存到离屏 canvas；之后每帧 1 次 drawImage + 轻量动态点缀。
// ---------------------------------------------------------------------------
import { W, H } from '../src/ui/framework.js';

// 色带（由深到浅，阴影偏冷/偏紫，亮部偏黄，遵循 hue shifting）
const R = {
  grass: { out: '#2F5220', deep: '#3F6A2C', dark: '#4F7F34', base: '#63983F', light: '#7BB04B', hi: '#97C75E', sun: '#B6DD7A' },
  soil: { out: '#2E1C0E', deep: '#4A2C16', dark: '#633C1E', base: '#7C4E28', light: '#966234', hi: '#B07A44' },
  wood: { out: '#3A2412', deep: '#5A3618', dark: '#7A4C24', base: '#9A6434', light: '#BC8248', hi: '#DCA868' },
  woodDark: { out: '#2A1A0C', deep: '#42260F', dark: '#5C3618', base: '#744420', light: '#8E562A', hi: '#AA6C38' },
  thatch: { out: '#3E2A14', deep: '#6E4A22', dark: '#8E642E', base: '#B8863E', light: '#D2A452', hi: '#E8C06C', sun: '#F6DA90' },
  plaster: { out: '#4A3622', deep: '#B8A47C', dark: '#D0BC94', base: '#EADCB8', light: '#F8EED2', hi: '#FFFBE8' },
  stone: { out: '#33322E', deep: '#6A6A62', dark: '#8A8A80', base: '#AAAA9E', light: '#C8C8BC', hi: '#E6E6DA' },
  water: { out: '#1E4C68', deep: '#245E7E', dark: '#2F7898', base: '#3E92B4', light: '#5FB4D2', hi: '#8ED4E8', foam: '#D2F2FA' },
  cherry: { out: '#7A3450', deep: '#A84868', dark: '#CC6A8A', base: '#E88EA8', light: '#F6B4C6', hi: '#FCDCE6', white: '#FFF2F6' },
  leaf: { out: '#25441E', deep: '#315A26', dark: '#3E7430', base: '#4F8E3A', light: '#6AAA46', hi: '#8CC658', sun: '#B2DE78' },
  red: { out: '#3E1410', deep: '#7E1E18', dark: '#B02A20', base: '#D83A2C', light: '#F05A42', hi: '#FF9070' },
  pumpkin: { out: '#4A240C', deep: '#8E4414', dark: '#C2601E', base: '#E27E2A', light: '#F49A44', hi: '#FFBE68' },
  radish: { out: '#5A1A1A', deep: '#A83232', dark: '#D24A42', base: '#EC6A5C', light: '#F89284', hi: '#FFC4B8' },
  gold: { out: '#5E3E10', deep: '#A8761E', dark: '#CC9628', base: '#E8B83C', light: '#F6D468', hi: '#FFF0A8' },
  blue: { out: '#1E2C44', deep: '#2E4466', dark: '#3C5A84', base: '#4C70A0', light: '#6A90C0', hi: '#90B4DC' },
  straw: { out: '#4A3414', deep: '#8E6A2A', dark: '#B88E3A', base: '#DCAE4C', light: '#F0CA6E', hi: '#FFE69C' },
  skin: { out: '#5A3020', deep: '#B87850', dark: '#D89A6C', base: '#F0BE90', light: '#F8D4AC', hi: '#FFE8CC' },
};

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class Painter {
  constructor(c) { this.c = c; }
  px(x, y, col, w = 1, h = 1) {
    this.c.fillStyle = col;
    this.c.fillRect(Math.round(x), Math.round(y), w, h);
  }
  span(x0, x1, y, col) {
    if (x1 <= x0) return;
    this.c.fillStyle = col;
    this.c.fillRect(Math.round(x0), Math.round(y), Math.round(x1 - x0), 1);
  }
  /** 像素椭圆：按行扫描填充 */
  ellipse(cx, cy, rx, ry, col) {
    if (rx <= 0 || ry <= 0) return;
    const y0 = Math.floor(cy - ry), y1 = Math.ceil(cy + ry);
    for (let y = y0; y <= y1; y++) {
      const dy = (y + 0.5 - cy) / ry;
      if (Math.abs(dy) > 1) continue;
      const half = rx * Math.sqrt(1 - dy * dy);
      this.span(cx - half, cx + half, y, col);
    }
  }
  rect(x, y, w, h, col) { this.px(x, y, col, w, h); }
}

/** 圆角像素矩形（切角 2px） */
function rrect(P, x, y, w, h, col, r = 2) {
  P.span(x + r, x + w - r, y, col);
  for (let i = 1; i < r; i++) {
    const inset = r - Math.floor(Math.sqrt(r * r - (r - i) * (r - i)));
    P.span(x + inset, x + w - inset, y + i, col);
    P.span(x + inset, x + w - inset, y + h - 1 - i, col);
  }
  P.span(x + r, x + w - r, y + h - 1, col);
  if (h > r * 2) P.rect(x, y + r, w, h - r * 2, col);
}

/** 树冠：多个圆团叠成，统一深色外描边 */
function canopy(P, cx, cy, R0, ramp, rnd, count = 10, squash = 0.85) {
  const list = [{ x: cx, y: cy, r: R0 * 0.6 }];
  for (let i = 0; i < count; i++) {
    const a = rnd() * Math.PI * 2;
    const d = R0 * (0.24 + rnd() * 0.44);
    list.push({ x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d * squash, r: R0 * (0.32 + rnd() * 0.22) });
  }
  for (const b of list) P.ellipse(b.x, b.y, b.r + 1.4, b.r * squash + 1.4, ramp.out);
  for (const b of list) P.ellipse(b.x, b.y, b.r, b.r * squash, ramp.deep);
  for (const b of list) P.ellipse(b.x - 0.7, b.y - 0.9, Math.max(0.5, b.r - 0.9), Math.max(0.5, b.r * squash - 0.9), ramp.base);
  for (const b of list) P.ellipse(b.x - 1.4, b.y - 1.8, Math.max(0.4, b.r - 2.4), Math.max(0.4, b.r * squash - 2.4), ramp.light);
  for (const b of list) {
    if (b.y < cy + R0 * 0.15 && b.r > 4.5) {
      P.ellipse(b.x - 2.4, b.y - 3.0, Math.max(0.6, b.r * 0.4), Math.max(0.5, b.r * 0.32), ramp.hi);
    }
  }
  // 叶丛暗缝：小簇暗色短线，打破大色块
  for (let i = 0; i < count * 3; i++) {
    const a = rnd() * Math.PI * 2, d = R0 * (0.2 + rnd() * 0.72);
    const x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d * squash;
    P.px(x, y, ramp.dark, 2 + Math.floor(rnd() * 3), 1);
    if (rnd() < 0.5) P.px(x + 1, y + 2, ramp.deep, 2, 1);
  }
  // 顶部亮点
  for (let i = 0; i < Math.round(count * 1.2); i++) {
    const a = rnd() * Math.PI * 2, d = R0 * (0.15 + rnd() * 0.5);
    const x = cx + Math.cos(a) * d - 2, y = cy - R0 * 0.25 + Math.sin(a) * d * 0.5;
    P.px(x, y, ramp.hi, 2, 1);
  }
}

/** 树干：上细下粗 + 根部外扩 + 左侧高光 */
function trunk(P, x, yBase, yTop, wBase, wTop, ramp, lean = 0) {
  for (let y = yBase; y >= yTop; y--) {
    const t = (yBase - y) / Math.max(1, yBase - yTop);
    const w = wBase + (wTop - wBase) * t;
    const cx = x + lean * t;
    P.span(cx - w / 2 - 1, cx + w / 2 + 1, y, ramp.out);
    P.span(cx - w / 2, cx + w / 2, y, ramp.base);
    P.span(cx - w / 2, cx - w / 2 + Math.max(1, w * 0.3), y, ramp.light);
    P.span(cx + w / 2 - Math.max(1, w * 0.32), cx + w / 2, y, ramp.dark);
    if ((yBase - y) % 7 === 0) P.px(cx - w * 0.1, y, ramp.deep, Math.max(1, w * 0.3), 1);
  }
  P.ellipse(x - wBase * 0.55, yBase, wBase * 0.45, 2.2, ramp.out);
  P.ellipse(x + wBase * 0.55, yBase, wBase * 0.45, 2.2, ramp.out);
  P.ellipse(x - wBase * 0.55, yBase - 1, wBase * 0.36, 1.6, ramp.base);
  P.ellipse(x + wBase * 0.55, yBase - 1, wBase * 0.36, 1.6, ramp.dark);
}

function treeGreen(P, x, baseY, R0, rnd) {
  trunk(P, x, baseY, baseY - R0 * 0.95, R0 * 0.22, R0 * 0.13, R.wood, R0 * 0.08);
  canopy(P, x, baseY - R0 * 1.45, R0, R.leaf, rnd, 11);
}

function treeCherry(P, x, baseY, R0, rnd) {
  trunk(P, x, baseY, baseY - R0 * 0.9, R0 * 0.22, R0 * 0.12, R.wood, R0 * 0.05);
  P.span(x - R0 * 0.15, x + R0 * 0.6, baseY - R0 * 1.05, R.wood.deep);
  P.span(x - R0 * 0.1, x + R0 * 0.5, baseY - R0 * 1.08, R.wood.base);
  canopy(P, x, baseY - R0 * 1.5, R0, R.cherry, rnd, 13);
  for (let i = 0; i < 18; i++) {
    const a = rnd() * Math.PI * 2, d = R0 * rnd() * 0.75;
    P.px(x + Math.cos(a) * d - 2, baseY - R0 * 1.5 + Math.sin(a) * d * 0.7 - 3, R.cherry.white, 2, 2);
  }
}

function bush(P, x, y, r, rnd) {
  canopy(P, x, y, r, R.leaf, rnd, 5, 0.72);
}

// ---------------------------------------------------------------------------
// 地面细节
// ---------------------------------------------------------------------------
function paintGrass(P, rnd) {
  // 基底：中绿 + 低对比有机小斑（不规则圆团，避免棋盘格/大圆斑）
  P.rect(0, 0, W, H, R.grass.base);
  for (let i = 0; i < 520; i++) {
    const x = rnd() * W, y = rnd() * H;
    const rx = 3 + rnd() * 6, ry = 2 + rnd() * 3;
    P.ellipse(x, y, rx, ry, rnd() < 0.5 ? '#689D43' : '#5F943C');
  }
  for (let i = 0; i < 180; i++) {
    const x = rnd() * W, y = rnd() * H;
    const rx = 2 + rnd() * 3, ry = 1.5 + rnd() * 2;
    P.ellipse(x, y, rx, ry, rnd() < 0.5 ? '#6EA248' : '#5A8F39');
  }
  // 细碎草叶纹理（稀疏、短小）
  for (let i = 0; i < 520; i++) {
    const x = Math.floor(rnd() * W), y = Math.floor(rnd() * H);
    const col = rnd() < 0.55 ? R.grass.dark : R.grass.deep;
    const lit = rnd() < 0.5 ? R.grass.hi : R.grass.sun;
    P.px(x, y, col, 1, 2);
    P.px(x + 2, y + 1, lit, 1, 2);
    if (rnd() < 0.35) P.px(x + 4, y, col, 1, 1);
  }
  // 三叶草小丛（少量）
  for (let i = 0; i < 55; i++) {
    const x = Math.floor(rnd() * W), y = Math.floor(rnd() * H);
    P.px(x, y, R.grass.dark, 2, 1); P.px(x - 1, y + 1, R.grass.dark, 4, 1); P.px(x, y + 2, R.grass.deep, 2, 1);
    P.px(x, y - 1, R.grass.hi, 1, 1);
  }
  // 小花（成簇分布，少量）
  for (let i = 0; i < 46; i++) {
    const bx = Math.floor(rnd() * W), by = Math.floor(rnd() * H);
    for (let k = 0; k < 3; k++) {
      const x = bx + Math.floor(rnd() * 14) - 7, y = by + Math.floor(rnd() * 10) - 5;
      const kind = rnd();
      if (kind < 0.4) {
        P.px(x - 1, y, '#FFF8E8', 1, 1); P.px(x + 1, y, '#FFF8E8', 1, 1); P.px(x, y - 1, '#FFF8E8', 1, 1); P.px(x, y + 1, '#FFF8E8', 1, 1);
        P.px(x, y, R.gold.base, 1, 1);
      } else if (kind < 0.7) {
        P.px(x, y, R.gold.light, 2, 2); P.px(x, y, R.gold.base, 1, 1); P.px(x - 1, y + 2, R.grass.dark, 1, 2);
      } else if (kind < 0.9) {
        P.px(x, y, R.cherry.light, 2, 2); P.px(x, y, R.cherry.hi, 1, 1); P.px(x + 1, y + 2, R.grass.dark, 1, 2);
      } else {
        P.px(x, y, '#8AB8E8', 2, 2); P.px(x, y, '#C8E4FF', 1, 1);
      }
    }
  }
}

function paintPath(P, pts, width, rnd) {
  const samples = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
    const len = Math.hypot(x1 - x0, y1 - y0);
    const n = Math.ceil(len / 2);
    for (let s = 0; s <= n; s++) {
      const t = s / n;
      samples.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t]);
    }
  }
  for (const [x, y] of samples) P.ellipse(x, y, width / 2 + 2.5, width / 2 + 1.8, '#5E7E34');
  for (const [x, y] of samples) P.ellipse(x, y, width / 2 + 1.2, width / 2 + 0.6, '#6E4A24');
  for (const [x, y] of samples) P.ellipse(x, y, width / 2, width / 2 - 0.8, '#9A6C38');
  for (const [x, y] of samples) P.ellipse(x - 1, y - 1, width / 2 - 3, width / 2 - 3.2, '#B48448');
  for (let i = 0; i < samples.length * 0.4; i++) {
    const [x, y] = samples[Math.floor(rnd() * samples.length)];
    const dx = (rnd() - 0.5) * width * 0.55, dy = (rnd() - 0.5) * width * 0.55;
    if (rnd() < 0.5) P.px(x + dx, y + dy, '#C99A5C', 2, 1);
    else P.px(x + dx, y + dy, '#8A5E30', 2, 1);
  }
  for (let i = 0; i < samples.length * 0.14; i++) {
    const [x, y] = samples[Math.floor(rnd() * samples.length)];
    const dx = (rnd() - 0.5) * width * 0.5, dy = (rnd() - 0.5) * width * 0.5;
    const w = 3 + Math.floor(rnd() * 2);
    P.px(x + dx - 1, y + dy + 1, '#7A5228', w + 2, 2);
    P.px(x + dx, y + dy, R.stone.base, w, 2);
    P.px(x + dx, y + dy, R.stone.hi, Math.max(1, w - 1), 1);
  }
  for (let i = 0; i < samples.length * 0.22; i++) {
    const [x, y] = samples[Math.floor(rnd() * samples.length)];
    const a = rnd() * Math.PI * 2;
    const px = x + Math.cos(a) * (width / 2 + 1.5), py = y + Math.sin(a) * (width / 2 + 1.5);
    P.px(px, py, R.grass.dark, 1, 2); P.px(px, py - 1, R.grass.hi, 1, 2);
  }
}

// ---------------------------------------------------------------------------
// 溪流 + 木桥
// ---------------------------------------------------------------------------
const streamCY = (x) => 714 + Math.sin(x * 0.017 + 0.6) * 9 + (x - 240) * 0.018;
const streamHW = (x) => 16 + Math.sin(x * 0.05 + 1.2) * 2.5;

function paintStream(P, rnd) {
  for (let x = 0; x < W; x++) {
    const cy = streamCY(x), hw = streamHW(x);
    P.px(x, cy - hw - 5, '#4E6E2E', 1, 3);
    P.px(x, cy + hw + 3, '#4E6E2E', 1, 3);
    P.px(x, cy - hw - 2, R.water.out, 1, hw * 2 + 4);
    P.px(x, cy - hw, R.water.deep, 1, hw * 2);
    P.px(x, cy - hw + 2, R.water.dark, 1, hw * 2 - 4);
    P.px(x, cy - hw + 4, R.water.base, 1, Math.max(2, hw * 1.1));
    P.px(x, cy - hw + 5, R.water.light, 1, Math.max(1, hw * 0.45));
  }
  for (let i = 0; i < 70; i++) {
    const x = Math.floor(rnd() * W);
    const cy = streamCY(x), hw = streamHW(x);
    const y = cy - hw + 4 + rnd() * (hw * 1.4);
    P.px(x, y, rnd() < 0.5 ? R.water.hi : R.water.foam, 3 + Math.floor(rnd() * 6), 1);
  }
  for (let x = 6; x < W; x += 13 + Math.floor(rnd() * 8)) {
    for (const side of [-1, 1]) {
      const cy = streamCY(x) + side * (streamHW(x) + 3);
      const w = 5 + Math.floor(rnd() * 5), h = 3 + Math.floor(rnd() * 3);
      P.ellipse(x, cy, w + 1, h + 1, R.stone.out);
      P.ellipse(x, cy, w, h, R.stone.dark);
      P.ellipse(x - 1, cy - 1, w - 2, h - 1.2, R.stone.base);
      P.ellipse(x - 1.5, cy - 1.5, Math.max(1, w - 3.5), Math.max(0.8, h - 2.2), R.stone.light);
    }
  }
  for (let i = 0; i < 9; i++) {
    const x = 20 + Math.floor(rnd() * (W - 40));
    const cy = streamCY(x) - streamHW(x) - 4;
    const h = 10 + Math.floor(rnd() * 8);
    P.px(x, cy - h, R.leaf.dark, 1, h); P.px(x + 2, cy - h + 2, R.leaf.base, 1, h - 2);
    P.px(x, cy - h - 1, R.wood.base, 2, 4); P.px(x + 2, cy - h - 3, R.wood.light, 2, 4);
  }
  for (const [fx, fy, fc] of [[110, 708, '#2A6E8E'], [330, 720, '#D86A2C'], [410, 706, '#2A6E8E']]) {
    P.ellipse(fx, fy, 6, 2.4, fc);
    P.px(fx + 6, fy - 1, fc, 2, 3);
  }
}

function paintBridge(P, x0, x1, y0, y1) {
  P.rect(x0 + 2, y0 + 6, x1 - x0 - 4, y1 - y0, 'rgba(10,30,40,0.28)');
  const plankH = 6;
  for (let y = y0; y < y1; y += plankH) {
    const h = Math.min(plankH, y1 - y);
    P.rect(x0 - 2, y, x1 - x0 + 4, 1, R.woodDark.out);
    P.rect(x0 - 1, y + 1, x1 - x0 + 2, h - 2, R.wood.base);
    P.rect(x0, y + 1, x1 - x0, 2, R.wood.light);
    P.px(x0 + 4, y + 1, R.wood.hi, x1 - x0 - 8, 1);
    P.rect(x0, y + h - 2, x1 - x0, 1, R.wood.dark);
    for (let i = 0; i < 4; i++) {
      const gx = x0 + 8 + ((y * 13 + i * 37) % (x1 - x0 - 16));
      P.px(gx, y + 2 + (i % 2), R.wood.dark, 3, 1);
    }
    P.px(x0 + 5, y + 2, R.woodDark.deep, 2, 2);
    P.px(x1 - 7, y + 2, R.woodDark.deep, 2, 2);
  }
  for (const px of [x0, x1 - 6]) {
    for (const py of [y0 - 4, Math.round((y0 + y1) / 2) - 4, y1 - 6]) {
      P.rect(px - 1, py - 1, 8, 10, R.woodDark.out);
      P.rect(px, py, 6, 8, R.wood.base);
      P.rect(px, py, 2, 8, R.wood.light);
      P.rect(px - 1, py - 3, 8, 3, R.woodDark.out);
      P.rect(px, py - 2, 6, 2, R.wood.hi);
    }
    P.rect(px - 1, y0 - 2, 6, 4, R.woodDark.out);
    P.rect(px, y0 - 1, 4, 2, R.wood.light);
  }
  P.rect(x0 + 4, y0 - 2, x1 - x0 - 8, 3, R.woodDark.out);
  P.rect(x0 + 4, y0 - 1, x1 - x0 - 8, 2, R.wood.base);
  P.rect(x0 + 4, y0 - 1, x1 - x0 - 8, 1, R.wood.hi);
}

// ---------------------------------------------------------------------------
// 池塘
// ---------------------------------------------------------------------------
function paintPond(P, cx, cy, rx, ry, rnd) {
  P.ellipse(cx, cy, rx + 9, ry + 8, '#4E7A30');
  P.ellipse(cx, cy, rx + 6, ry + 5, '#6E4E2A');
  const stones = [];
  const n = 34;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + 0.1;
    const sx = cx + Math.cos(a) * (rx + 3);
    const sy = cy + Math.sin(a) * (ry + 3);
    stones.push({ x: sx, y: sy, w: 6 + rnd() * 4, h: 4 + rnd() * 3 });
  }
  stones.sort((a, b) => a.y - b.y);
  for (const s of stones) {
    P.ellipse(s.x, s.y, s.w + 1, s.h + 1, R.stone.out);
    P.ellipse(s.x, s.y, s.w, s.h, R.stone.dark);
    P.ellipse(s.x - 0.8, s.y - 0.9, s.w - 1.6, s.h - 1.4, R.stone.base);
    P.ellipse(s.x - 1.4, s.y - 1.6, Math.max(0.8, s.w - 3.4), Math.max(0.6, s.h - 2.4), R.stone.light);
  }
  P.ellipse(cx, cy, rx, ry, R.water.out);
  P.ellipse(cx, cy, rx - 1.5, ry - 1.5, R.water.deep);
  P.ellipse(cx, cy, rx - 4, ry - 4, R.water.dark);
  P.ellipse(cx, cy, rx - 7, ry - 6, R.water.base);
  P.ellipse(cx - 6, cy - 5, rx * 0.62, ry * 0.52, R.water.light);
  P.ellipse(cx - 12, cy - 9, rx * 0.3, ry * 0.24, R.water.hi);
  for (let i = 0; i < 26; i++) {
    const a = rnd() * Math.PI * 2, d = rnd() * 0.8;
    const x = cx + Math.cos(a) * rx * d, y = cy + Math.sin(a) * ry * d;
    P.px(x, y, rnd() < 0.5 ? R.water.hi : R.water.foam, 3 + Math.floor(rnd() * 5), 1);
  }
  const pad = (x, y, r) => {
    P.ellipse(x, y, r + 1, r * 0.62 + 1, R.leaf.out);
    P.ellipse(x, y, r, r * 0.62, R.leaf.dark);
    P.ellipse(x - 0.6, y - 0.6, r - 1.2, r * 0.62 - 1, R.leaf.base);
    P.ellipse(x - 1.4, y - 1.2, Math.max(1, r * 0.5), Math.max(0.6, r * 0.28), R.leaf.hi);
    P.span(x, x + r * 0.8, y, R.water.base);
  };
  pad(cx - 30, cy + 6, 9); pad(cx + 16, cy - 10, 10); pad(cx + 26, cy + 10, 8); pad(cx - 8, cy + 14, 7);
  const lotus = (x, y) => {
    P.ellipse(x, y + 2, 6, 2.4, R.leaf.dark);
    P.ellipse(x, y, 4.5, 3.2, R.cherry.out);
    P.ellipse(x, y - 0.5, 3.6, 2.6, R.cherry.base);
    P.ellipse(x - 1, y - 1.2, 2.2, 1.6, R.cherry.hi);
    P.px(x - 1, y - 1, R.gold.base, 2, 2);
    P.px(x, y - 3, R.cherry.light, 1, 2);
  };
  lotus(cx - 20, cy - 8); lotus(cx + 8, cy + 4);
  const reeds = (x, y, n) => {
    for (let i = 0; i < n; i++) {
      const rx2 = x + i * 4 - n * 2, h = 14 + Math.floor(rnd() * 10);
      P.px(rx2, y - h, R.leaf.dark, 1, h);
      P.px(rx2 + 1, y - h + 3, R.leaf.base, 1, h - 3);
      P.px(rx2 + 2, y - h + 6, R.leaf.hi, 1, 3);
      if (i % 2 === 0) { P.rect(rx2 - 0.5, y - h - 5, 3, 6, R.wood.out); P.rect(rx2, y - h - 4, 2, 5, R.wood.base); P.px(rx2, y - h - 4, R.wood.hi, 1, 2); }
    }
  };
  reeds(cx - rx + 4, cy - 6, 5); reeds(cx + rx - 18, cy - 2, 4);
  const dx = cx - rx - 2, dy = cy + ry - 10;
  P.rect(dx - 1, dy - 1, 34, 9, R.woodDark.out);
  for (let i = 0; i < 4; i++) {
    P.rect(dx + i * 8, dy, 7, 7, R.wood.base);
    P.rect(dx + i * 8, dy, 7, 2, R.wood.light);
    P.px(dx + i * 8, dy + 1, R.wood.hi, 5, 1);
  }
  for (const px of [dx + 2, dx + 28]) {
    P.rect(px - 1, dy + 4, 5, 9, R.woodDark.out);
    P.rect(px, dy + 5, 3, 7, R.wood.base);
    P.rect(px, dy + 5, 1, 7, R.wood.light);
  }
}

// ---------------------------------------------------------------------------
// 农田
// ---------------------------------------------------------------------------
function soilPlot(P, x, y, w, h, rnd) {
  rrect(P, x - 2, y - 2, w + 4, h + 4, R.soil.out, 3);
  rrect(P, x, y, w, h, R.soil.base, 3);
  for (let i = 0; i < 12; i++) {
    const px = x + 4 + rnd() * (w - 8), py = y + 4 + rnd() * (h - 8);
    P.ellipse(px, py, 6 + rnd() * 10, 3 + rnd() * 4, rnd() < 0.5 ? R.soil.light : R.soil.dark);
  }
  const rows = Math.floor((h - 8) / 13);
  for (let r = 0; r < rows; r++) {
    const ry = y + 6 + r * 13;
    P.rect(x + 3, ry, w - 6, 3, R.soil.deep);
    P.rect(x + 3, ry + 3, w - 6, 5, R.soil.base);
    P.rect(x + 3, ry + 3, w - 6, 1, R.soil.hi);
    P.rect(x + 3, ry + 8, w - 6, 2, R.soil.dark);
    for (let i = 0; i < 7; i++) {
      const tx = x + 5 + rnd() * (w - 10), ty = ry + 3 + rnd() * 5;
      P.px(tx, ty, rnd() < 0.5 ? R.soil.deep : R.soil.hi, 1 + Math.floor(rnd() * 2), 1);
    }
  }
  for (let i = 0; i < 8; i++) {
    const ex = x + rnd() * w, ey = rnd() < 0.5 ? y - 1 : y + h - 2;
    P.px(ex, ey - 2, R.grass.dark, 1, 3); P.px(ex, ey - 3, R.grass.hi, 1, 2);
    P.px(ex + 2, ey - 1, R.grass.base, 1, 2);
  }
  return rows;
}

function cropRadish(P, x, y) {
  P.ellipse(x, y + 3, 5.4, 1.8, 'rgba(30,16,8,0.32)');
  P.ellipse(x, y, 4.2, 3.8, R.radish.out);
  P.ellipse(x, y, 3.4, 3.0, R.radish.base);
  P.ellipse(x - 0.8, y - 0.8, 2.2, 1.8, R.radish.light);
  P.px(x - 1.5, y - 1.5, R.radish.hi, 1.5, 1.5);
  P.px(x, y + 2.5, R.plaster.hi, 2, 2);
  const leaf = (dx, dy, col, lit) => {
    P.px(x + dx, y + dy, R.leaf.out, 2, 4); P.px(x + dx, y + dy + 1, col, 1, 3); P.px(x + dx, y + dy, lit, 1, 2);
  };
  leaf(-4, -6, R.leaf.base, R.leaf.hi); leaf(-1, -7, R.leaf.light, R.leaf.sun); leaf(2, -6, R.leaf.base, R.leaf.hi);
}

function cropCabbage(P, x, y) {
  P.ellipse(x, y + 3, 7, 2.2, 'rgba(30,16,8,0.32)');
  P.ellipse(x, y - 1, 6.6, 5.4, R.leaf.out);
  P.ellipse(x, y - 1, 5.8, 4.6, R.leaf.dark);
  P.ellipse(x - 0.6, y - 1.4, 4.6, 3.8, R.leaf.base);
  P.ellipse(x - 0.6, y - 1.8, 3.6, 2.9, R.leaf.light);
  P.ellipse(x - 1.2, y - 2.2, 2.3, 1.8, R.leaf.hi);
  P.ellipse(x - 1.6, y - 2.6, 1.2, 1.0, R.leaf.sun);
  P.px(x + 2, y - 1, R.leaf.dark, 2, 1); P.px(x - 4, y + 1, R.leaf.deep, 2, 1); P.px(x + 3, y + 2, R.leaf.dark, 2, 1);
}

function cropPumpkin(P, x, y) {
  P.ellipse(x, y + 3.5, 8.6, 2.6, 'rgba(30,16,8,0.32)');
  P.ellipse(x - 7, y - 1, 4.4, 3.2, R.leaf.out); P.ellipse(x - 7, y - 1, 3.6, 2.4, R.leaf.base); P.ellipse(x - 7.6, y - 1.8, 2.2, 1.4, R.leaf.hi);
  P.ellipse(x + 7, y, 4.4, 3.0, R.leaf.out); P.ellipse(x + 7, y, 3.6, 2.2, R.leaf.dark); P.ellipse(x + 6.4, y - 0.8, 2.0, 1.2, R.leaf.light);
  P.ellipse(x, y, 7.4, 5.6, R.pumpkin.out);
  P.ellipse(x - 3.8, y, 4.0, 5.2, R.pumpkin.deep); P.ellipse(x + 3.8, y, 4.0, 5.2, R.pumpkin.deep);
  P.ellipse(x, y, 3.9, 5.4, R.pumpkin.base);
  P.ellipse(x - 3.8, y - 0.4, 3.3, 4.6, R.pumpkin.base); P.ellipse(x + 3.8, y - 0.4, 3.3, 4.6, R.pumpkin.base);
  P.ellipse(x - 3.8, y - 0.8, 3.3, 4.4, R.pumpkin.dark);
  P.ellipse(x - 4.0, y - 1.4, 2.2, 3.2, R.pumpkin.base);
  P.ellipse(x - 0.3, y - 1.4, 2.0, 3.2, R.pumpkin.light);
  P.ellipse(x + 3.1, y - 1.6, 1.8, 2.8, R.pumpkin.base);
  P.ellipse(x - 4.8, y - 2.2, 1.2, 1.8, R.pumpkin.light);
  P.ellipse(x - 1.2, y - 2.6, 1.0, 1.5, R.pumpkin.hi);
  P.rect(x - 1.5, y - 7.5, 3.5, 3.5, R.leaf.out);
  P.rect(x - 0.5, y - 7, 2, 2.5, R.leaf.base);
  P.px(x - 0.5, y - 7, R.leaf.hi, 1, 1);
}

function cropRice(P, x, y, rnd) {
  // 矮壮稻丛：总高约 9px（秆 6 + 穗 3），不会顶出田块
  for (let i = -2; i <= 2; i++) {
    const sx = x + i * 2.2;
    const h = 6 + (i === 0 ? 1 : 0);
    P.px(sx, y - h, R.leaf.dark, 1, h);
    P.px(sx, y - h + 2, R.leaf.base, 1, h - 2);
    P.px(sx, y - h + 1, R.leaf.hi, 1, 1);
    P.px(sx - 0.5, y - h - 2, R.gold.out, 2.5, 3);
    P.px(sx, y - h - 2, R.gold.base, 1.5, 2);
    P.px(sx, y - h - 2, R.gold.hi, 1, 1);
  }
}

function paintField(P, x, y, w, h, kind, rnd) {
  if (kind === 'paddy') {
    rrect(P, x - 2, y - 2, w + 4, h + 4, R.soil.out, 3);
    rrect(P, x, y, w, h, R.water.dark, 3);
    P.rect(x + 3, y + 3, w - 6, h - 6, R.water.base);
    P.rect(x + 5, y + 5, w - 10, Math.floor(h * 0.4), R.water.light);
    for (let i = 0; i < 14; i++) P.px(x + 6 + rnd() * (w - 14), y + 5 + rnd() * (h - 12), R.water.foam, 3 + rnd() * 4, 1);
    for (let r = 0; r < 2; r++) {
      const ry = y + 12 + r * 26;
      P.rect(x + 3, ry, w - 6, 3, R.soil.deep);
      P.rect(x + 3, ry, w - 6, 1, R.soil.light);
    }
    for (let r = 0; r < 3; r++) {
      const ry = y + 16 + r * 18;
      for (let c = 0; c < 5; c++) {
        const cx = x + 14 + c * ((w - 28) / 4);
        P.ellipse(cx, ry + 2, 4.5, 1.4, 'rgba(20,60,80,0.32)');
        cropRice(P, cx, ry, rnd);
      }
    }
    return;
  }
  const rows = soilPlot(P, x, y, w, h, rnd);
  for (let r = 0; r < rows; r++) {
    const ry = y + 6 + r * 13 + 8;
    for (let c = 0; c < 4; c++) {
      const cx = x + 16 + c * ((w - 32) / 3);
      if (kind === 'radish') cropRadish(P, cx, ry);
      else if (kind === 'cabbage') cropCabbage(P, cx, ry);
      else cropPumpkin(P, cx, ry);
    }
  }
}

// ---------------------------------------------------------------------------
// 篱笆
// ---------------------------------------------------------------------------
function fenceH(P, x0, x1, y, postEvery = 26) {
  P.rect(x0, y - 8, x1 - x0, 3, R.wood.out);
  P.rect(x0, y - 7, x1 - x0, 2, R.wood.base);
  P.rect(x0, y - 7, x1 - x0, 1, R.wood.light);
  P.rect(x0, y - 3, x1 - x0, 3, R.wood.out);
  P.rect(x0, y - 2, x1 - x0, 2, R.wood.dark);
  P.rect(x0, y - 2, x1 - x0, 1, R.wood.base);
  for (let x = x0; x <= x1; x += postEvery) {
    P.rect(x - 2, y - 15, 7, 19, R.wood.out);
    P.rect(x - 1, y - 14, 5, 17, R.wood.base);
    P.rect(x - 1, y - 14, 2, 17, R.wood.light);
    P.rect(x + 2, y - 14, 2, 17, R.wood.dark);
    P.rect(x - 2, y - 18, 7, 4, R.wood.out);
    P.rect(x - 1, y - 17, 5, 2, R.wood.hi);
    P.px(x, y - 16, R.wood.light, 3, 1);
  }
}

function fenceV(P, x, y0, y1, postEvery = 26) {
  P.rect(x - 4, y0, 3, y1 - y0, R.wood.out);
  P.rect(x - 3, y0, 2, y1 - y0, R.wood.base);
  P.rect(x - 3, y0, 1, y1 - y0, R.wood.light);
  P.rect(x + 1, y0, 3, y1 - y0, R.wood.out);
  P.rect(x + 2, y0, 2, y1 - y0, R.wood.dark);
  for (let y = y0; y <= y1; y += postEvery) {
    P.rect(x - 4, y - 3, 10, 7, R.wood.out);
    P.rect(x - 3, y - 2, 8, 5, R.wood.base);
    P.rect(x - 3, y - 2, 3, 5, R.wood.light);
    P.rect(x + 2, y - 2, 3, 5, R.wood.dark);
    P.rect(x - 4, y - 5, 10, 3, R.wood.out);
    P.rect(x - 3, y - 4, 8, 2, R.wood.hi);
  }
}

// ---------------------------------------------------------------------------
// 茅屋
// ---------------------------------------------------------------------------
function paintHouse(P, rnd) {
  const wx0 = 34, wx1 = 198, wTop = 216, wBot = 268;
  const ridgeY = 120, eaveY = 214;

  // ---- 烟囱（在屋顶后面）----
  const chX = 168, chW = 22, chTop = 100;
  P.rect(chX - 1, chTop - 1, chW + 2, 46, R.stone.out);
  for (let y = chTop; y < chTop + 44; y += 8) {
    for (let i = 0; i < 2; i++) {
      const bx = chX + i * 11 + ((Math.floor((y - chTop) / 8) % 2) ? 5 : 0);
      const bw = 10;
      P.rect(bx, y, Math.min(bw, chX + chW - bx), 7, R.stone.base);
      P.rect(bx, y, Math.min(bw, chX + chW - bx), 1, R.stone.light);
      P.rect(bx, y + 6, Math.min(bw, chX + chW - bx), 1, R.stone.dark);
    }
  }
  P.rect(chX + chW - 7, chTop, 7, 44, 'rgba(60,50,40,0.25)');
  P.rect(chX - 3, chTop - 6, chW + 6, 6, R.stone.out);
  P.rect(chX - 2, chTop - 5, chW + 4, 4, R.stone.base);
  P.rect(chX - 2, chTop - 5, chW + 4, 1, R.stone.hi);
  P.ellipse(chX + 8, chTop - 14, 5, 4, 'rgba(255,250,240,0.30)');
  P.ellipse(chX + 11, chTop - 22, 6, 5, 'rgba(255,250,240,0.22)');
  P.ellipse(chX + 8, chTop - 31, 7, 5, 'rgba(255,250,240,0.16)');

  // ---- 墙体 ----
  P.rect(wx0 - 1, wTop - 1, wx1 - wx0 + 2, wBot - wTop + 2, R.plaster.out);
  P.rect(wx0, wTop, wx1 - wx0, wBot - wTop, R.plaster.base);
  P.rect(wx0, wTop, wx1 - wx0, 10, R.plaster.dark);
  P.ellipse(wx0 + 40, wTop + 40, 40, 18, R.plaster.light);
  P.ellipse(wx0 + 120, wTop + 44, 44, 16, R.plaster.light);
  P.rect(wx1 - 18, wTop, 18, wBot - wTop, R.plaster.dark);
  for (let i = 0; i < 26; i++) {
    P.px(wx0 + 4 + rnd() * (wx1 - wx0 - 8), wTop + 8 + rnd() * (wBot - wTop - 12), rnd() < 0.5 ? R.plaster.dark : R.plaster.hi, 2 + rnd() * 3, 1);
  }

  // ---- 木构架 ----
  const beam = (x, y, w, h) => {
    P.rect(x, y, w, h, R.wood.out);
    P.rect(x + 1, y + 1, w - 2, h - 2, R.wood.base);
    P.rect(x + 1, y + 1, w - 2, 1, R.wood.light);
    P.rect(x + 1, y + h - 2, w - 2, 1, R.wood.dark);
  };
  beam(wx0 - 1, wTop, wx1 - wx0 + 2, 7);
  beam(wx0 - 1, wBot - 6, wx1 - wx0 + 2, 7);
  beam(wx0, wTop + 26, wx1 - wx0, 5);
  for (const px of [wx0 - 1, wx1 - 7, 96, 132]) beam(px, wTop, 8, wBot - wTop);

  // ---- 门 ----
  const dx = 102, dw = 28, dTop = 226, dBot = 266;
  P.rect(dx - 2, dTop - 2, dw + 4, dBot - dTop + 4, R.woodDark.out);
  for (let i = 0; i < 4; i++) {
    const px = dx + i * 7;
    P.rect(px, dTop, 6, dBot - dTop, R.wood.base);
    P.rect(px, dTop, 2, dBot - dTop, R.wood.light);
    P.rect(px + 5, dTop, 1, dBot - dTop, R.woodDark.out);
    P.px(px + 2, dTop + 8 + i * 5, R.wood.dark, 3, 1);
    P.px(px + 1, dTop + 24 - i * 3, R.wood.dark, 3, 1);
  }
  P.rect(dx - 3, dTop - 4, dw + 6, 6, R.woodDark.out);
  P.rect(dx - 2, dTop - 3, dw + 4, 4, R.wood.base);
  P.rect(dx - 2, dTop - 3, dw + 4, 1, R.wood.hi);
  for (const hy of [dTop + 8, dBot - 12]) {
    P.rect(dx, hy, 11, 3, '#3A3632');
    P.rect(dx + 1, hy, 8, 1, '#6E6A62');
    P.px(dx + 1, hy + 1, '#C8C4B8', 1, 1); P.px(dx + 5, hy + 1, '#C8C4B8', 1, 1);
  }
  P.ellipse(dx + 21, dTop + 22, 3, 3, R.gold.out);
  P.ellipse(dx + 21, dTop + 22, 2, 2, R.gold.base);
  P.px(dx + 20, dTop + 21, R.gold.hi, 1, 1);
  rrect(P, dx - 8, dBot, dw + 16, 7, R.stone.out, 2);
  rrect(P, dx - 7, dBot + 1, dw + 14, 5, R.stone.base, 2);
  P.rect(dx - 6, dBot + 1, dw + 12, 1, R.stone.hi);
  P.rect(dx - 6, dBot + 5, dw + 12, 1, R.stone.dark);

  // ---- 窗 ----
  const windowBox = (x0, y0, w, h) => {
    P.rect(x0 - 2, y0 - 2, w + 4, h + 4, R.woodDark.out);
    P.rect(x0 - 1, y0 - 1, w + 2, h + 2, R.wood.base);
    P.rect(x0 - 1, y0 - 1, w + 2, 1, R.wood.hi);
    P.rect(x0, y0, w, h, '#5A4024');
    P.rect(x0 + 1, y0 + 1, w - 2, h - 2, '#F2CE78');
    P.rect(x0 + 1, y0 + 1, w - 2, Math.floor(h * 0.45), '#FFE9A8');
    P.rect(x0 + 2, y0 + 2, Math.floor(w * 0.35), 3, '#FFF8D8');
    P.px(x0 + w * 0.55, y0 + 3, '#FFF8D8', 1, 3); P.px(x0 + w * 0.62, y0 + 5, '#FFF8D8', 1, 2);
    const midX = x0 + Math.floor(w / 2), midY = y0 + Math.floor(h / 2);
    P.rect(midX - 1, y0, 2, h, R.woodDark.out);
    P.rect(x0, midY - 1, w, 2, R.woodDark.out);
    P.px(midX, y0 + 1, R.wood.base, 1, h - 2); P.px(x0 + 1, midY, w - 2, 1, R.wood.light);
    P.rect(x0 - 4, y0 + h + 1, w + 8, 4, R.woodDark.out);
    P.rect(x0 - 3, y0 + h + 2, w + 6, 2, R.wood.base);
    P.rect(x0 - 3, y0 + h + 2, w + 6, 1, R.wood.hi);
    const fbY = y0 + h + 5;
    P.rect(x0 - 2, fbY, w + 4, 9, R.woodDark.out);
    P.rect(x0 - 1, fbY + 1, w + 2, 7, R.wood.base);
    P.rect(x0 - 1, fbY + 1, w + 2, 2, R.wood.light);
    for (let i = 0; i < 5; i++) {
      const fx = x0 + 4 + i * ((w - 8) / 4);
      P.ellipse(fx, fbY - 1, 3.2, 2.6, R.leaf.out); P.ellipse(fx, fbY - 1.5, 2.4, 1.8, R.leaf.base); P.px(fx - 1, fbY - 2.5, R.leaf.hi, 1, 1);
      const fc = i % 2 === 0 ? R.cherry : R.red;
      P.ellipse(fx, fbY - 3, 2.4, 2.0, fc.out); P.ellipse(fx, fbY - 3.2, 1.6, 1.3, fc.light); P.px(fx - 0.5, fbY - 3.8, fc.hi, 1, 1);
    }
  };
  windowBox(48, 230, 38, 22);
  windowBox(144, 230, 38, 22);

  // ---- 墙基石 ----
  const fy = wBot;
  P.rect(wx0 - 4, fy - 1, wx1 - wx0 + 8, 10, R.stone.out);
  for (let x = wx0 - 2; x < wx1 + 2; x += 17) {
    const bw = Math.min(15, wx1 + 2 - x);
    P.rect(x, fy + 1, bw, 6, R.stone.base);
    P.rect(x, fy + 1, bw, 1, R.stone.light);
    P.rect(x, fy + 6, bw, 1, R.stone.dark);
    P.px(x + 2, fy + 3, R.stone.hi, 4, 1);
  }

  // ---- 茅草屋顶 ----
  for (let y = ridgeY; y <= eaveY; y++) {
    const t = (y - ridgeY) / (eaveY - ridgeY);
    const xL = Math.round(54 - t * 42);
    const xR = Math.round(178 + t * 42);
    P.span(xL - 2, xR + 2, y, R.thatch.out);
    P.span(xL, xR, y, R.thatch.base);
    P.span(xL + 2, xL + Math.round((xR - xL) * 0.34), y, R.thatch.light);
    P.span(xL + 6, xL + Math.round((xR - xL) * 0.18), y, R.thatch.hi);
    P.span(xR - Math.round((xR - xL) * 0.3), xR - 2, y, R.thatch.dark);
    P.span(xR - Math.round((xR - xL) * 0.14), xR - 1, y, R.thatch.deep);
  }
  for (let y = ridgeY + 11; y < eaveY - 4; y += 13) {
    const t = (y - ridgeY) / (eaveY - ridgeY);
    const xL = Math.round(54 - t * 42), xR = Math.round(178 + t * 42);
    P.span(xL + 2, xR - 2, y, R.thatch.deep);
    P.span(xL + 2, xR - 2, y + 1, R.thatch.dark);
    P.span(xL + 3, xR - 3, y + 2, R.thatch.light);
    P.span(xL + 4, xL + Math.round((xR - xL) * 0.4), y + 2, R.thatch.hi);
    for (let x = xL + 5 + ((y * 7) % 9); x < xR - 6; x += 9 + ((x * 3 + y) % 5)) {
      P.px(x, y + 3, R.thatch.deep, 1, 4);
      P.px(x + 1, y + 3, R.thatch.dark, 1, 3);
      P.px(x + 4, y + 2, R.thatch.hi, 1, 3);
    }
  }
  for (let i = 0; i < 220; i++) {
    const y = ridgeY + 4 + Math.floor(rnd() * (eaveY - ridgeY - 8));
    const t = (y - ridgeY) / (eaveY - ridgeY);
    const xL = Math.round(54 - t * 42), xR = Math.round(178 + t * 42);
    const x = xL + 4 + Math.floor(rnd() * (xR - xL - 8));
    const col = rnd() < 0.45 ? R.thatch.dark : rnd() < 0.6 ? R.thatch.hi : R.thatch.base;
    P.px(x, y, col, 1, 2 + Math.floor(rnd() * 3));
  }
  for (let x = 16; x < 216; x += 5) {
    const h = 3 + ((x * 7) % 3);
    P.rect(x, eaveY, 4, h + 1, R.thatch.out);
    P.rect(x, eaveY, 3, h, R.thatch.dark);
    P.px(x, eaveY, R.thatch.light, 1, 2);
  }
  P.rect(wx0, wTop, wx1 - wx0, 6, 'rgba(40,24,10,0.35)');
  P.rect(wx0, wTop + 6, wx1 - wx0, 3, 'rgba(40,24,10,0.16)');

  // 屋脊
  P.rect(48, ridgeY - 7, 136, 10, R.thatch.out);
  P.rect(50, ridgeY - 6, 132, 8, R.thatch.dark);
  P.rect(51, ridgeY - 6, 130, 5, R.thatch.base);
  P.rect(54, ridgeY - 6, 124, 2, R.thatch.hi);
  for (let x = 58; x < 180; x += 12) {
    P.rect(x, ridgeY - 5, 2, 6, R.thatch.deep);
    P.rect(x + 4, ridgeY - 4, 2, 4, R.thatch.light);
  }
  for (const [ex, dir] of [[48, -1], [184, 1]]) {
    P.rect(ex - 2, ridgeY - 9, 8, 8, R.thatch.out);
    P.rect(ex - 1, ridgeY - 8, 6, 6, R.thatch.base);
    P.rect(ex - 1, ridgeY - 8, 4, 2, R.thatch.hi);
    P.rect(dir < 0 ? ex - 4 : ex + 4, ridgeY - 12, 4, 4, R.thatch.out);
    P.rect(dir < 0 ? ex - 3 : ex + 4, ridgeY - 11, 3, 3, R.thatch.light);
  }

  // ---- 红灯笼 ----
  const lantern = (lx, ly) => {
    P.rect(lx, ly - 8, 1, 8, R.woodDark.out);
    P.rect(lx - 4, ly - 1, 9, 3, R.gold.out);
    P.rect(lx - 3, ly, 7, 1, R.gold.base);
    P.ellipse(lx, ly + 9, 7, 8, R.red.out);
    P.ellipse(lx, ly + 9, 6, 7, R.red.base);
    P.ellipse(lx - 1.5, ly + 8, 4.4, 6, R.red.light);
    P.ellipse(lx - 2.5, ly + 7, 2.2, 3.4, R.red.hi);
    P.rect(lx - 5, ly + 7, 11, 1, R.red.dark);
    P.rect(lx - 5, ly + 12, 11, 1, R.red.dark);
    P.rect(lx - 1, ly + 2, 2, 14, R.red.deep);
    P.rect(lx - 4, ly + 16, 9, 3, R.gold.out);
    P.rect(lx - 3, ly + 17, 7, 1, R.gold.light);
    P.rect(lx - 1, ly + 19, 2, 5, R.red.dark);
    P.rect(lx - 1, ly + 23, 2, 2, R.gold.base);
  };
  lantern(88, 222);
  lantern(140, 222);
}

// ---------------------------------------------------------------------------
// 小物件
// ---------------------------------------------------------------------------
function paintSignpost(P, x, y) {
  P.rect(x - 2, y, 5, 30, R.woodDark.out);
  P.rect(x - 1, y + 1, 3, 28, R.wood.base);
  P.rect(x - 1, y + 1, 1, 28, R.wood.light);
  rrect(P, x - 20, y - 16, 40, 22, R.wood.out, 3);
  rrect(P, x - 18, y - 14, 36, 18, R.wood.base, 2);
  P.rect(x - 17, y - 13, 34, 2, R.wood.light);
  P.rect(x - 17, y + 2, 34, 1, R.wood.dark);
  P.rect(x - 12, y - 8, 20, 2, R.woodDark.out);
  P.rect(x - 12, y - 3, 14, 2, R.woodDark.out);
  P.px(x + 11, y - 9, R.woodDark.out, 2, 2); P.px(x + 12, y - 8, R.woodDark.out, 2, 2); P.px(x + 11, y - 7, R.woodDark.out, 2, 2);
}

function paintMailbox(P, x, y) {
  P.rect(x - 2, y, 5, 24, R.woodDark.out);
  P.rect(x - 1, y + 1, 3, 22, R.wood.base);
  P.rect(x - 1, y + 1, 1, 22, R.wood.light);
  rrect(P, x - 11, y - 14, 22, 15, R.red.out, 4);
  rrect(P, x - 9, y - 12, 18, 11, R.red.base, 3);
  P.rect(x - 8, y - 11, 14, 2, R.red.light);
  P.rect(x - 7, y - 10, 8, 1, R.red.hi);
  P.rect(x - 11, y - 4, 22, 2, R.red.dark);
  P.rect(x + 9, y - 18, 2, 12, R.woodDark.out);
  P.rect(x + 11, y - 18, 7, 5, R.red.out);
  P.rect(x + 11, y - 17, 6, 3, R.gold.base);
  P.rect(x + 11, y - 17, 4, 1, R.gold.hi);
}

function paintWell(P, x, y) {
  P.ellipse(x, y, 15, 8, R.stone.out);
  P.ellipse(x, y, 13.5, 6.6, R.stone.base);
  P.ellipse(x, y - 1, 13, 5.4, R.stone.light);
  P.ellipse(x, y, 9.5, 4.6, R.stone.dark);
  P.ellipse(x, y, 8.2, 3.6, R.water.deep);
  P.ellipse(x - 1.5, y - 0.6, 5, 2, R.water.base);
  P.px(x - 4, y - 1, R.water.hi, 3, 1);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    P.px(x + Math.cos(a) * 11, y + Math.sin(a) * 4.5, R.stone.deep, 2, 1);
  }
  for (const px of [x - 13, x + 11]) {
    P.rect(px - 1, y - 26, 5, 24, R.woodDark.out);
    P.rect(px, y - 25, 3, 22, R.wood.base);
    P.rect(px, y - 25, 1, 22, R.wood.light);
  }
  P.rect(x - 17, y - 32, 36, 5, R.woodDark.out);
  P.rect(x - 16, y - 31, 34, 3, R.wood.base);
  P.rect(x - 16, y - 31, 34, 1, R.wood.hi);
  P.rect(x - 14, y - 35, 30, 4, R.thatch.out);
  P.rect(x - 13, y - 34, 28, 2, R.thatch.base);
  P.rect(x - 12, y - 34, 24, 1, R.thatch.hi);
  P.rect(x, y - 26, 1, 14, R.woodDark.out);
  P.rect(x - 3, y - 14, 7, 6, R.woodDark.out);
  P.rect(x - 2, y - 13, 5, 4, R.wood.base);
  P.rect(x - 2, y - 13, 5, 1, R.wood.hi);
}

function paintStoneLantern(P, x, y) {
  P.ellipse(x, y, 11, 4, R.stone.out);
  P.ellipse(x, y - 1, 10, 3, R.stone.base);
  P.ellipse(x - 1, y - 2, 8, 2, R.stone.light);
  P.rect(x - 3, y - 16, 7, 14, R.stone.out);
  P.rect(x - 2, y - 15, 5, 12, R.stone.base);
  P.rect(x - 2, y - 15, 2, 12, R.stone.light);
  P.rect(x - 6, y - 26, 13, 11, R.stone.out);
  P.rect(x - 5, y - 25, 11, 9, R.stone.base);
  P.rect(x - 3, y - 23, 7, 5, R.gold.out);
  P.rect(x - 2, y - 22, 5, 4, R.gold.light);
  P.rect(x - 1, y - 22, 2, 2, R.gold.hi);
  P.rect(x - 10, y - 30, 21, 5, R.stone.out);
  P.rect(x - 9, y - 29, 19, 3, R.stone.dark);
  P.rect(x - 8, y - 29, 17, 1, R.stone.light);
  P.rect(x - 4, y - 34, 9, 5, R.stone.out);
  P.rect(x - 3, y - 33, 7, 3, R.stone.base);
  P.rect(x - 2, y - 33, 4, 1, R.stone.hi);
  P.rect(x - 1, y - 37, 3, 4, R.stone.out);
  P.rect(x, y - 36, 1, 3, R.stone.light);
}

// ---------------------------------------------------------------------------
// 农夫
// ---------------------------------------------------------------------------
function paintFarmer(P, x, y) {
  P.ellipse(x, y + 2, 11, 4, 'rgba(24,16,8,0.32)');
  P.rect(x - 6, y - 12, 5, 11, R.blue.out); P.rect(x + 1, y - 12, 5, 11, R.blue.out);
  P.rect(x - 5, y - 11, 3, 9, R.blue.dark); P.rect(x + 2, y - 11, 3, 9, R.blue.deep);
  P.rect(x - 5, y - 11, 1, 9, R.blue.base); P.rect(x + 2, y - 11, 1, 9, R.blue.dark);
  P.rect(x - 7, y - 3, 6, 4, R.woodDark.out); P.rect(x + 1, y - 3, 6, 4, R.woodDark.out);
  P.rect(x - 6, y - 2, 4, 2, R.wood.base); P.rect(x + 2, y - 2, 4, 2, R.wood.dark);
  rrect(P, x - 8, y - 25, 16, 15, R.blue.out, 3);
  rrect(P, x - 7, y - 24, 14, 13, R.blue.base, 2);
  P.rect(x - 7, y - 24, 14, 3, R.blue.light);
  P.rect(x - 6, y - 23, 6, 2, R.blue.hi);
  P.rect(x + 3, y - 21, 4, 9, R.blue.dark);
  P.rect(x - 7, y - 14, 14, 2, R.woodDark.out);
  P.rect(x - 7, y - 14, 14, 1, R.wood.base);
  P.rect(x - 11, y - 23, 4, 9, R.blue.out); P.rect(x - 10, y - 22, 2, 7, R.blue.light);
  P.rect(x + 7, y - 23, 4, 9, R.blue.out); P.rect(x + 8, y - 22, 2, 7, R.blue.dark);
  P.rect(x - 11, y - 15, 4, 4, R.skin.out); P.rect(x - 10, y - 14, 2, 2, R.skin.base);
  P.rect(x + 7, y - 15, 4, 4, R.skin.out); P.rect(x + 8, y - 14, 2, 2, R.skin.dark);
  rrect(P, x - 7, y - 36, 14, 12, R.skin.out, 3);
  rrect(P, x - 6, y - 35, 12, 10, R.skin.base, 2);
  P.rect(x - 6, y - 35, 12, 3, R.skin.light);
  P.rect(x - 6, y - 30, 2, 5, R.skin.light);
  P.px(x - 5, y - 28, '#F0A088', 2, 1); P.px(x + 4, y - 28, '#F0A088', 2, 1);
  P.rect(x - 4, y - 30, 2, 3, '#2E2118'); P.rect(x + 2, y - 30, 2, 3, '#2E2118');
  P.px(x - 4, y - 30, '#FFFFFF', 1, 1); P.px(x + 2, y - 30, '#FFFFFF', 1, 1);
  P.px(x - 1, y - 26, R.skin.deep, 2, 1);
  P.ellipse(x, y - 36, 14, 4.4, R.straw.out);
  P.ellipse(x, y - 36.5, 13, 3.4, R.straw.base);
  P.ellipse(x - 1, y - 37, 10, 2.2, R.straw.light);
  P.ellipse(x - 2, y - 37.4, 6, 1.2, R.straw.hi);
  P.ellipse(x, y - 41, 9, 5.4, R.straw.out);
  P.ellipse(x, y - 41.5, 8, 4.4, R.straw.base);
  P.ellipse(x - 1.5, y - 42, 5.5, 2.8, R.straw.light);
  P.ellipse(x - 2.5, y - 42.6, 3, 1.4, R.straw.hi);
  P.rect(x - 8, y - 38, 16, 2, R.red.out);
  P.rect(x - 7, y - 38, 14, 1, R.red.base);
  P.px(x - 6, y - 38, R.red.light, 4, 1);
  P.rect(x - 2, y - 46, 4, 2, R.straw.out);
  P.rect(x - 1, y - 45, 2, 1, R.straw.light);
}

// ---------------------------------------------------------------------------
// 场景组装
// ---------------------------------------------------------------------------
function makeArt() {
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const c = cv.getContext('2d');
  c.imageSmoothingEnabled = false;
  const P = new Painter(c);
  const rnd = mulberry(20261220);

  // 1) 草地
  paintGrass(P, rnd);

  // 2) 溪流（横穿下半部）
  paintStream(P, rnd);

  // 3) 池塘（右下）
  paintPond(P, 392, 492, 62, 38, rnd);

  // 4) 道路
  paintPath(P, [[240, 734], [236, 790], [242, 854]], 24, rnd);
  paintPath(P, [[240, 690], [238, 640], [246, 590], [236, 540], [244, 500], [236, 456], [214, 404], [176, 356], [140, 314], [112, 286]], 26, rnd);
  paintPath(P, [[214, 404], [230, 366], [246, 340]], 16, rnd);
  paintPath(P, [[244, 494], [290, 502], [322, 514]], 14, rnd);

  // 5) 木桥
  paintBridge(P, 196, 284, 690, 734);

  // 6) 农田 + 围栏
  fenceH(P, 236, 466, 174, 30);
  fenceV(P, 236, 178, 344, 30);
  fenceV(P, 466, 178, 344, 30);
  paintField(P, 250, 186, 94, 64, 'radish', rnd);
  paintField(P, 354, 186, 98, 64, 'cabbage', rnd);
  paintField(P, 250, 262, 94, 64, 'paddy', rnd);
  paintField(P, 354, 262, 98, 64, 'pumpkin', rnd);

  // 7) 房屋 + 院子篱笆
  fenceH(P, 4, 228, 290, 28);
  fenceV(P, 228, 224, 290, 30);
  fenceV(P, 4, 224, 290, 30);
  paintHouse(P, rnd);

  // 8) 小物件
  paintWell(P, 214, 312);
  paintSignpost(P, 278, 406);
  paintMailbox(P, 184, 296);
  paintStoneLantern(P, 330, 462);

  // 9) 树木 / 灌木
  treeGreen(P, 306, 148, 38, rnd);
  treeCherry(P, 444, 158, 40, rnd);
  treeCherry(P, 24, 250, 40, rnd);
  treeGreen(P, 472, 274, 28, rnd);
  treeGreen(P, 36, 500, 36, rnd);
  treeGreen(P, 458, 462, 30, rnd);
  treeGreen(P, 30, 640, 30, rnd);
  treeGreen(P, 448, 640, 32, rnd);
  treeGreen(P, 26, 830, 44, rnd);
  treeGreen(P, 450, 838, 42, rnd);

  bush(P, 92, 322, 18, rnd);
  bush(P, 64, 566, 20, rnd);
  bush(P, 140, 620, 22, rnd);
  bush(P, 330, 612, 18, rnd);
  bush(P, 412, 588, 20, rnd);
  bush(P, 176, 690, 16, rnd);
  bush(P, 318, 760, 18, rnd);
  bush(P, 152, 812, 20, rnd);
  bush(P, 372, 700, 16, rnd);

  // 10) 农夫
  paintFarmer(P, 252, 512);

  // 11) 落花 / 石头 / 蘑菇 / 前景草
  for (let i = 0; i < 40; i++) {
    const px = rnd() * 120, py = 200 + rnd() * 200;
    P.px(px, py, rnd() < 0.5 ? R.cherry.light : R.cherry.hi, 2, 1);
  }
  for (let i = 0; i < 26; i++) {
    const px = 360 + rnd() * 120, py = 140 + rnd() * 180;
    P.px(px, py, rnd() < 0.5 ? R.cherry.light : R.cherry.hi, 2, 1);
  }
  const rock = (x, y, s = 1) => {
    P.ellipse(x, y, 7 * s + 1, 4.5 * s + 1, R.stone.out);
    P.ellipse(x, y, 7 * s, 4.5 * s, R.stone.dark);
    P.ellipse(x - 1, y - 1, 5.4 * s, 3.2 * s, R.stone.base);
    P.ellipse(x - 1.6, y - 1.6, 3.2 * s, 1.8 * s, R.stone.light);
  };
  rock(150, 380, 1.2); rock(78, 452, 1); rock(388, 384, 1.1); rock(100, 700, 1.2);
  rock(414, 770, 1.3); rock(180, 560, 1); rock(300, 560, 0.9); rock(350, 400, 0.9);
  const mush = (x, y) => {
    P.rect(x, y - 4, 2, 5, R.plaster.out); P.rect(x, y - 3, 1, 4, R.plaster.base);
    P.ellipse(x, y - 6, 5, 3.4, R.red.out); P.ellipse(x, y - 6.4, 4, 2.6, R.red.base);
    P.px(x - 2, y - 7, R.plaster.hi, 1, 1); P.px(x + 1, y - 6, R.plaster.hi, 1, 1);
  };
  mush(118, 476); mush(128, 484); mush(364, 570);
  for (let x = 0; x < W; x += 7) {
    const h = 4 + Math.floor(rnd() * 5);
    P.px(x, H - h, R.grass.dark, 2, h); P.px(x, H - h, R.grass.hi, 1, Math.max(2, h - 2));
    if (rnd() < 0.4) P.px(x + 3, H - h + 2, R.grass.sun, 1, 2);
  }

  return cv;
}

let artCanvas = null;

/** 轻量动态点缀：炊烟、飘落花瓣、水面波光（用 app.t 做缓慢动画，不重绘底图） */
function drawAmbient(app) {
  const ctx = app.ctx;
  const t = app.t || 0;
  for (let i = 0; i < 4; i++) {
    const k = ((t * 0.18 + i * 0.25) % 1);
    const sx = 178 + Math.sin((t + i * 2) * 1.1) * 5 + k * 10;
    const sy = 86 - k * 46;
    const r = 4 + k * 7;
    ctx.globalAlpha = Math.max(0, (1 - k) * 0.34);
    ctx.fillStyle = '#FFF8EE';
    ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (let i = 0; i < 10; i++) {
    const seed = i * 1.37;
    const px = ((seed * 97 + Math.sin(t * 0.5 + seed) * 26 + t * 7) % (W + 60)) - 30;
    const py = ((seed * 53 + t * 16 + Math.sin(t * 0.8 + seed) * 10) % (H - 160)) + 90;
    ctx.fillStyle = i % 3 === 0 ? '#FCDCE6' : '#F6B4C6';
    ctx.fillRect(Math.round(px), Math.round(py), 3, 2);
  }
  for (let i = 0; i < 6; i++) {
    const x = 300 + i * 28 + Math.sin(t * 0.6 + i) * 6;
    const y = 480 + Math.sin(t * 0.9 + i * 1.7) * 6 + (i % 2) * 8;
    ctx.globalAlpha = 0.45 + 0.35 * Math.sin(t * 1.4 + i);
    ctx.fillStyle = '#D2F2FA';
    ctx.fillRect(Math.round(x), Math.round(y), 7, 1);
  }
  for (let i = 0; i < 5; i++) {
    const x = ((i * 91 + t * 12) % (W + 20)) - 10;
    const y = 700 + Math.sin(x * 0.017 + 0.6) * 9 + (x - 240) * 0.018 + (i % 2 ? 6 : -5);
    ctx.globalAlpha = 0.3 + 0.3 * Math.sin(t * 1.8 + i * 2);
    ctx.fillStyle = '#D2F2FA';
    ctx.fillRect(Math.round(x), Math.round(y), 8, 1);
  }
  ctx.globalAlpha = 1;
}

export function drawBackdrop(app) {
  if (!artCanvas) artCanvas = makeArt();
  const ctx = app.ctx;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(artCanvas, 0, 0);
  ctx.restore();
  drawAmbient(app);
}
