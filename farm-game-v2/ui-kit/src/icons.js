// ---------------------------------------------------------------------------
// ui-kit · 像素图标（字符画 → 离屏 canvas 缓存；1 字符 = 1 art px，scale 控制放大倍数）
// 零依赖，浏览器/Node 均可安全导入（只在真正绘制时访问 document）。
// ---------------------------------------------------------------------------
export const ICON_PALETTE = {
  '.': null,
  k: '#2E2118', // 描边
  w: '#FFF9EA', // 亮白
  c: '#FBF0D7', // 奶油纸
  y: '#F5C542', // 麦穗金
  Y: '#D99A2B', // 深金
  o: '#E8843C', // 柿子橙
  O: '#B85A24',
  r: '#C94F3A', // 赤陶红
  R: '#8E2F22',
  g: '#6FA84A', // 稻田绿
  G: '#4A7A32', // 深绿
  l: '#9BCB6E', // 浅绿
  b: '#C08A52', // 木质棕
  B: '#8A5A32', // 深木
  d: '#54321A', // 最深木
  s: '#C8C4B8', // 石色
  S: '#8A8577',
  u: '#5DB3D4', // 水蓝
  U: '#3E8FB5', // 深蓝
  p: '#F6A9C4', // 樱粉
  P: '#E07EA3',
};

/** 12×12 图标集 */
export const ICONS = {
  barn: [
    '...kkkkkk...',
    '..kSSSSSSk..',
    '.kSsSSSSsSk.',
    '.kkkkkkkkkk.',
    'kBBBBBBBBBBk',
    'kBbBBBBBBbBk',
    'kBBBBBBBBBBk',
    'kBbBBkkBBbBk',
    'kBBBBkkBBBBk',
    'kBBBBkkBBBBk',
    'kBBBBBBBBBBk',
    'kkkkkkkkkkkk',
  ],
  order: [
    'kkkkkkkkkkkk',
    'kBBBBBBBBBBk',
    'kBccccccccBk',
    'kBcGGGGGGcBk',
    'kBccccccccBk',
    'kBcGGGGGccBk',
    'kBccccccccBk',
    'kBcGGGGGGcBk',
    'kBccccccccBk',
    'kBcGGGGcccBk',
    'kBBBBBBBBBBk',
    '.kkkkkkkkkk.',
  ],
  codex: [
    '..kkkkkkkk..',
    '.kGGGGGGGGk.',
    '.kGllllllGk.',
    '.kGlGGGGlGk.',
    '.kGllllllGk.',
    '.kGlGGGGlGk.',
    '.kGllllllGk.',
    '.kGllllllGk.',
    '.kGGGGGGGGk.',
    '.kGccccccGk.',
    '.kGccccccGk.',
    '..kkkkkkkk..',
  ],
  guide: [
    '..kkkkkkkk..',
    '.kcccccccck.',
    '.kcrrrrrrck.',
    '.kcccccccck.',
    '.kcGGGGGGck.',
    '.kcccccccck.',
    '.kcGGGGccck.',
    '.kcccccccck.',
    '.kcGGGGGGck.',
    '.kcccccccck.',
    '.kcrrrrrrck.',
    '..kkkkkkkk..',
  ],
  gear: [
    '....kkkk....',
    '..kkbBBbkk..',
    '.kBbBBBBbBk.',
    '.kBBkkkkBBk.',
    'kkBkBBBBkBkk',
    'kBkBkBBkBkBk',
    'kBkBkBBkBkBk',
    'kkBkBBBBkBkk',
    '.kBBkkkkBBk.',
    '.kBbBBBBbBk.',
    '..kkbBBbkk..',
    '....kkkk....',
  ],
  sun: [
    '.....yy.....',
    '.y...yy...y.',
    '..y.yyyy.y..',
    '...yYYYYy...',
    '..yYYyyYYy..',
    'yyYYywwyYYyy',
    'yyYYywwyYYyy',
    '..yYYyyYYy..',
    '...yYYYYy...',
    '..y.yyyy.y..',
    '.y...yy...y.',
    '.....yy.....',
  ],
  close: [
    '............',
    '.kk......kk.',
    '..kk....kk..',
    '...kk..kk...',
    '....kkkk....',
    '.....kk.....',
    '.....kk.....',
    '....kkkk....',
    '...kk..kk...',
    '..kk....kk..',
    '.kk......kk.',
    '............',
  ],
  lock: [
    '....kkkk....',
    '...kbbbbk...',
    '...kbkkbk...',
    '...kbkkbk...',
    '..kkkkkkkk..',
    '..kBBBBBBk..',
    '..kBbBBbBk..',
    '..kBBkkBBk..',
    '..kBByyBBk..',
    '..kBBBBBBk..',
    '..kkkkkkkk..',
    '............',
  ],
  leaf: [
    '............',
    '.......gg...',
    '.....ggggg..',
    '...gggggggg.',
    '..gggggggg..',
    '..ggggggg...',
    '...ggggg....',
    '....ggg.....',
    '.....g......',
    '............',
    '............',
    '............',
  ],
  ear: [
    '.........yy.',
    '........yyy.',
    '.......yyYy.',
    '......yyYy..',
    '.....yyYy...',
    '....yyYy....',
    '...yyYy.....',
    '..yyYy......',
    '..yYy.......',
    '.yYy........',
    '.yy.........',
    'y...........',
  ],
  drop: [
    '.....uu.....',
    '.....uu.....',
    '....uuuu....',
    '...uwwuuu...',
    '..uwwwwuuu..',
    '..uwwwwuuu..',
    '..uuuuuuuu..',
    '...uuuuuu...',
    '....uuuu....',
    '............',
    '............',
    '............',
  ],
  seed: [
    '.....gg.....',
    '....glgg....',
    '.....gg.....',
    '....bbbb....',
    '...bBBBBb...',
    '..bBBccBBb..',
    '..bBcggcBb..',
    '..bBcggcBb..',
    '..bBBccBBb..',
    '...bBBBBb...',
    '....bbbb....',
    '............',
  ],
  fish: [
    '............',
    '............',
    '.....uu.....',
    '...uuuuuu.u.',
    '..uuuuuuuuuu',
    '.uuwkuuuuuuu',
    '..uuuuuuuuuu',
    '...uuuuuu.u.',
    '.....uu.....',
    '............',
    '............',
    '............',
  ],
  truck: [
    '............',
    '............',
    '..kkkkkk....',
    '..kbbbbk....',
    '..kbBBbkkkk.',
    '..kbbbbBcck.',
    '..kbbbbBcck.',
    '..kbbbbBcck.',
    '..kkkkkkkkk.',
    '...k..k..k..',
    '............',
    '............',
  ],
  star: [
    '.....yy.....',
    '.....yy.....',
    '....yyyy....',
    'yyyyyyyyyyyy',
    '.yyyyyyyyyy.',
    '..yyyyyyyy..',
    '...yyyyyy...',
    '..yyyyyyyy..',
    '..yyy..yyy..',
    '.yy......yy.',
    '............',
    '............',
  ],
  hammer: [
    '............',
    '..kkkkkk....',
    '.kbbbbbbk...',
    '.kbBBBBbk...',
    '..kkbbkk....',
    '....bb......',
    '....bb......',
    '....bb......',
    '....bb......',
    '....bb......',
    '....kk......',
    '............',
  ],
  house: [
    '....kkkk....',
    '..kkrrrrkk..',
    '.krrrrrrrrk.',
    'krrrrrrrrrrk',
    'kkkkkkkkkkkk',
    '.kcccccccck.',
    '.kcBccccBck.',
    '.kcccccccck.',
    '.kcBBkkBBck.',
    '.kcBBkkBBck.',
    '.kcccccccck.',
    '..kkkkkkkk..',
  ],
  heart: [
    '............',
    '..rr..rr....',
    '.rrrrrrrrr..',
    '.rrrrrrrrr..',
    '..rrrrrrr...',
    '...rrrrr....',
    '....rrr.....',
    '.....r......',
    '............',
    '............',
    '............',
    '............',
  ],
  check: [
    '............',
    '............',
    '.........gg.',
    '........ggg.',
    '.......ggg..',
    '.gg...ggg...',
    '.ggg.ggg....',
    '..ggggg.....',
    '...ggg......',
    '....g.......',
    '............',
    '............',
  ],
  clock: [
    '...kkkkkk...',
    '..kcccccck..',
    '.kcwwkwwwck.',
    'kcwwwkwwwwck',
    'kcwwwkwwwwck',
    'kcwwwkkkwwck',
    'kcwwwwwwwwck',
    'kcwwwwwwwwck',
    '.kcwwwwwwck.',
    '..kcccccck..',
    '...kkkkkk...',
    '............',
  ],
};

/** 8×8 小图标集（用于角标、行内符号） */
export const MINI = {
  coin: [
    '..kkkk..',
    '.kyyyyk.',
    'kyYyyYyk',
    'kyYyyYyk',
    'kyYyyYyk',
    'kyYyyYyk',
    '.kyyyyk.',
    '..kkkk..',
  ],
  sun: [
    '...yy...',
    '.y.yy.y.',
    '..yyyy..',
    'yyYwwYyy',
    'yyYwwYyy',
    '..yyyy..',
    '.y.yy.y.',
    '...yy...',
  ],
  drop: [
    '...uu...',
    '...uu...',
    '..uuuu..',
    '.uwwuuu.',
    '.uwwuuu.',
    '.uuuuuu.',
    '..uuuu..',
    '........',
  ],
  leaf: [
    '........',
    '.....gg.',
    '...gggg.',
    '..ggggg.',
    '..gggg..',
    '...ggg..',
    '....g...',
    '........',
  ],
  heart: [
    '........',
    '.rr..rr.',
    'rrrrrrrr',
    'rrrrrrrr',
    '.rrrrrr.',
    '..rrrr..',
    '...rr...',
    '........',
  ],
};

const cache = new Map();

function build(rows, tint) {
  if (!rows) return null;
  let w = 0;
  for (const r of rows) w = Math.max(w, r.length);
  const h = rows.length;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const c = cv.getContext('2d');
  c.imageSmoothingEnabled = false;
  for (let y = 0; y < h; y++) {
    const row = rows[y];
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '.' || ch === ' ') continue;
      let col = ICON_PALETTE[ch];
      if (!col) continue;
      if (tint && tint[ch]) col = tint[ch];
      c.fillStyle = col;
      c.fillRect(x, y, 1, 1);
    }
  }
  return { canvas: cv, w, h };
}

export function hasIcon(name) {
  return !!(ICONS[name] || MINI[name]);
}

export function iconNames() {
  return [...Object.keys(ICONS), ...Object.keys(MINI)];
}

/** 绘制像素图标，中心对齐到 (cx, cy)。scale = 每个字符像素占几个逻辑 px */
export function drawIcon(ctx, name, cx, cy, scale = 2, opts = {}) {
  const rows = ICONS[name] || MINI[name];
  if (!rows) return;
  const tint = opts.tint || null;
  const key = `${name}|${tint ? JSON.stringify(tint) : ''}`;
  let entry = cache.get(key);
  if (entry === undefined) {
    entry = build(rows, tint);
    cache.set(key, entry);
  }
  if (!entry) return;
  const dw = entry.w * scale;
  const dh = entry.h * scale;
  const dx = Math.round(cx - dw / 2);
  const dy = Math.round(cy - dh / 2);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(entry.canvas, dx, dy, dw, dh);
  ctx.restore();
}

/** 以左上角为基准绘制图标 */
export function drawIconAt(ctx, name, x, y, scale = 2, opts = {}) {
  const rows = ICONS[name] || MINI[name];
  if (!rows) return;
  let w = 0;
  for (const r of rows) w = Math.max(w, r.length);
  drawIcon(ctx, name, x + (w * scale) / 2, y + (rows.length * scale) / 2, scale, opts);
}
