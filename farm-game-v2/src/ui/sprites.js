// ---------------------------------------------------------------------------
// 像素美术：所有精灵用字符画定义，绘制时生成离屏缓存 canvas
// 调美术只需要改这里的字符画 / 调色板。
// ---------------------------------------------------------------------------

export const PAL = {
  '.': null,
  k: '#2b2320', // 描边 / 深墨
  w: '#fff7e8', // 奶油白
  W: '#ffffff',
  s: '#f6dcae', // 沙色
  b: '#a9714b', // 棕
  B: '#7a4c33', // 深棕
  u: '#8a5a3c', // 土
  v: '#5c3d2b', // 深土
  g: '#6aa36f', // 绿
  d: '#3f6b4f', // 深绿
  l: '#a9d08a', // 浅绿
  L: '#d6eab0', // 淡绿
  r: '#ef6f6c', // 红
  R: '#c94b4b', // 深红
  o: '#f4a259', // 橙
  y: '#ffd27a', // 黄
  Y: '#e9b44c', // 金
  p: '#b98cf0', // 紫
  P: '#7e5fb8', // 深紫
  c: '#74bcc7', // 青
  C: '#4f96a6', // 深青
  t: '#cfe3ea', // 银
  n: '#3a4a5a', // 藏青
  e: '#2b2320', // 眼
  x: '#d9c7a3', // 石
  m: '#f0a8b8', // 粉
  h: '#8fd3a8', // 史莱姆绿
  q: '#5fb58a', // 深史莱姆绿
  f: '#e8c07a', // 阿黄毛色
  F: '#c9974f', // 深毛色
};

// 六边形明暗工具
function hexToRgb(hex) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}
function rgbToHex(r, g, b) {
  const c = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}
export function shade(hex, amount) {
  const { r, g, b } = hexToRgb(hex);
  if (amount >= 0) {
    return rgbToHex(r + (255 - r) * amount, g + (255 - g) * amount, b + (255 - b) * amount);
  }
  const k = 1 + amount;
  return rgbToHex(r * k, g * k, b * k);
}

export const SPRITES = {
  // ------------------------------ 图标 --------------------------------------
  coin: [
    '..oooo..',
    '.oYYYYo.',
    'oYyyyYYo',
    'oYyYYyYo',
    'oYyYYyYo',
    'oYyyyYYo',
    '.oYYYYo.',
    '..oooo..',
  ],
  star: [
    '...yy...',
    '...yy...',
    '.yyyyyy.',
    '..yyyy..',
    '..yyyy..',
    '.yy..yy.',
    '.y....y.',
  ],
  drop: [
    '...cc...',
    '...cc...',
    '..cCCc..',
    '.cCWWCc.',
    '.cCWWCc.',
    '.cCCCCc.',
    '..cCCc..',
    '...cc...',
  ],
  seed: [
    '...gg...',
    '..glg...',
    '...g....',
    '..bBb...',
    '.bBBBb..',
    '.bBwBb..',
    '.bBBBb..',
    '..bbb...',
  ],
  feed: [
    '..BB....',
    '.BbbB...',
    '.bBbbB..',
    '.bBbbB..',
    '.bBBBB..',
    '.bBBbB..',
    '.bBBBB..',
    '..bbb...',
  ],
  gear: [
    '...kkkk...',
    '...k..k...',
    '.kkk..kkk.',
    '.k......k.',
    'k...kk...k',
    'k...kk...k',
    '.k......k.',
    '.kkk..kkk.',
    '...k..k...',
    '...kkkk...',
  ],
  heart: [
    '.rr.rr.',
    'rrrrrrr',
    'rrrrrrr',
    '.rrrrr.',
    '..rrr..',
    '...r...',
  ],

  // ------------------------------ 作物 --------------------------------------
  // 成熟形态（16×16 左右）
  crop_radish: [
    '......gg......',
    '.....glg..g...',
    '....gllgggl...',
    '.....gllllg...',
    '....gg.gllgg..',
    '...gllggggllg.',
    '....gllgwwwg..',
    '.....gwwrrww..',
    '......wrrrrw..',
    '......wrrrrrw.',
    '......wrrrrrw.',
    '.......wrrrw..',
    '........www...',
    '.........w....',
  ],
  crop_lettuce: [
    '.....gg..gg...',
    '....gllggllg..',
    '...gllllllllg.',
    '..gllLllllllg.',
    '..gllllllllllg',
    '.glllllLllllg.',
    '.glllllllllllg',
    '.gllllllLllllg',
    '..glllllllllg.',
    '..glllLllllg..',
    '...gllllllg...',
    '....ggllgg....',
    '......gg......',
  ],
  crop_wheat: [
    '..y....y....y.',
    '..Y....Y....Y.',
    '.yYy..yYy..yYy',
    '.yYy..yYy..yYy',
    '..Y....Y....Y.',
    '..Y....Y....Y.',
    '..g....g....g.',
    '..g....g....g.',
    '..g....g....g.',
    '..gg...g...gg.',
    '...g...g...g..',
    '...gg..g..gg..',
    '....ggggggg...',
    '......gBg.....',
  ],
  crop_strawberry: [
    '....gg...gg...',
    '...gllg.gllg..',
    '..gllllgllllg.',
    '..glllllllllg.',
    '.gllglllllgllg',
    '.glrrlllggrrlg',
    '.grrrrlg.rrrrg',
    '.grrrrg..grrrg',
    '..gllg....gllg',
    '..gllg.rr.gllg',
    '...gg.grrg.gg.',
    '......grrg....',
    '.......gg.....',
  ],
  crop_pumpkin: [
    '.......gg.....',
    '......gBg.....',
    '......gBg..g..',
    '.....goooog...',
    '...goooooooog.',
    '..gooYooooooog',
    '.gooYooooooYoog',
    '.goooooooooooog',
    '.goooYooooYooog',
    '.goooooooooooog',
    '..goooooooooog.',
    '...goooooooog..',
    '....ggoooogg...',
    '......gggg.....',
  ],
  crop_starberry: [
    '....gg....gg..',
    '...gllg..gllg.',
    '..gllllggllllg',
    '..gllllllllllg',
    '...gggllllggg.',
    '.....gllllg...',
    '....gppppppg..',
    '...gpPpppPppg.',
    '...gpWppPpppg.',
    '...gppppppppg.',
    '....gppppppg..',
    '.....gppppg...',
    '......ggg.....',
  ],
  crop_cloudrice: [
    '...ww..ww..ww.',
    '..wwwwwwwwwwww',
    '..wwwwwwwwwwww',
    '...ww..ww..ww.',
    '....g..g..g...',
    '....g..g..g...',
    '...gg..g..gg..',
    '....g..g..g...',
    '....g..g..g...',
    '...ggg.gggg...',
    '.....ggggg....',
    '......ggg.....',
  ],

  // 幼苗 / 生长中（用 g/l 作叶子颜色，可被调色板覆盖）
  sprout: [
    '...g...',
    '..glg..',
    '...g...',
    '..ggg..',
    '...g...',
  ],
  leafy: [
    '....gg..gg..',
    '...gllggllg.',
    '..gllllllllg',
    '...gllllllg.',
    '....ggllgg..',
    '.....gllg...',
    '.....gllg...',
    '......gg....',
  ],

  // ------------------------------ 鱼 ----------------------------------------
  // 用字符 b 作为鱼身，绘制时按鱼种覆盖颜色；d 阴影、l 肚皮、e 眼睛
  fish_normal: [
    '................',
    '......bbbbb.....',
    '...bbbbbbbbbb...',
    '..bbbbbbbbbbbb..',
    '.b.bbbbbbbbwbb..',
    '.b..bbbbbbbbebb.',
    '..bbbbbbbbbbbb..',
    '...bbblllllbb...',
    '.....bbbbbb.....',
    '................',
  ],
  fish_puffer: [
    '................',
    '.....bbbbbb.....',
    '...bbbbbbbbbb...',
    '..bbbbbbbbbbbb..',
    '.bbbwbbbbbbbbw..',
    '.bb.bbbbbbbbebe.',
    '.bbbbbbbbbbbbbb.',
    '..bbbbbbbbbbbb..',
    '...bbbbbbbbbb...',
    '.....bbbbbb.....',
  ],
  fish_koi: [
    '................',
    '.......bbbb.....',
    '....bbbbbbbbb...',
    '..bbbbbbbbbbbb..',
    '.b.bbbbbbbbwbb..',
    '.b..bbbbbbbbebb.',
    '..bbbbbbbbbbbb..',
    '...bbbbllllbb...',
    '.....bbbbb......',
    '................',
  ],

  // ------------------------------ 远征敌人 -----------------------------------
  enemy_slime: [
    '................',
    '................',
    '......hhhh......',
    '....hhhhhhhh....',
    '...hhhwhhwhhh...',
    '..hhhhhhhhhhhh..',
    '..hhhhehhehhhh..',
    '..hhhhhhhhhhhh..',
    '.hhhhhhhhhhhhhh.',
    '.hhhhlllllhhhhh.',
    '.hhhhhhhhhhhhhh.',
    '..hhhhhhhhhhhh..',
    '...hhhhhhhhhh...',
    '.....qqqqqq.....',
    '................',
    '................',
  ],
  enemy_mouse: [
    '...bb....bb.....',
    '..bBBb..bBBb....',
    '..bmlb..bmlb....',
    '.bbbbbbbbbbbb...',
    '.bbebbbbbbbeb...',
    '.bbbbbbbbbbbbm..',
    '..bbbbbbbbbbm...',
    '...bbbbbbbb.....',
    '....bbbbbb...bb.',
    '....bbbbbbbbbb..',
    '.....bB..Bb.....',
    '....bB....Bb....',
    '................',
  ],
  enemy_boar: [
    '................',
    '..BB........BB..',
    '.BbbB......BbbB.',
    '.bbbbbbbbbbbbbb.',
    '.bbebbbbbbbbbeb.',
    '.bbbbbbbbbbbbbb.',
    '.bbbbbbmmmmbbbb.',
    '.bbbbbbmwwmbbbb.',
    '..bbbbbmwwmbbb..',
    '..bbbbbbmmbbbb..',
    '...bbbbbbbbbb...',
    '...bb.bb.bb.bb..',
    '..BB.BB.BB.BB...',
    '................',
  ],
  enemy_sprite: [
    '................',
    '.......ww.......',
    '......wccw......',
    '.....wccccw.....',
    '....wccWWccw....',
    '...wcccwwcccw...',
    '...wccwe ewcw...',
    '...wccwe ewcw...',
    '...wcccccccccw..',
    '...wccccccccw...',
    '....wccccccw....',
    '...w.wccccw.w...',
    '..w...wwww...w..',
    '.......ww.......',
    '......w..w......',
    '................',
  ],
  enemy_boar_king: [
    '......y.y.y.....',
    '......yyyyy.....',
    '..BB..yYYYy..BB.',
    '.BbbB.yyyy..BbbB',
    '.bbbbbbbbbbbbbb.',
    '.bbebbbbbbbbbeb.',
    '.bbbbbbbbbbbbbb.',
    '.bbbbbbmmmmbbbb.',
    '.bbbbbbmwwmbbbb.',
    '..bbbbbmwwmbbb..',
    '..bbbbbbmmbbbb..',
    '...bbbbbbbbbb...',
    '...bb.bb.bb.bb..',
    '..BB.BB.BB.BB...',
    '................',
    '................',
  ],

  // ------------------------------ 伙伴 / 其他 --------------------------------
  pet_radish: [
    '..gg..gg..',
    '.gllggllg.',
    '..gllllg..',
    '..gwwwwg..',
    '.gwrrrrwg.',
    '.gwrwwrwg.',
    '.gwrrrrwg.',
    '..gwwwwg..',
    '...wrrw...',
    '....ww....',
  ],
  pet_dog: [
    '..FF....FF......',
    '.FffF..FffF.....',
    '.FfffffffffF....',
    '.FfefFffefFf....',
    '.Ffffffffffff...',
    '.FfffwwwwfffF...',
    '..Ffffffffff....',
    '...FffFFffF.....',
    '...Fff..ffF..F..',
    '..FFf....fFF.F..',
    '..FF......FF....',
    '................',
  ],

  // ------------------------------ 材料 / 物品 --------------------------------
  item_wood: [
    '..bbbbbbbbbb....',
    '.bBBBBBBBBBBb...',
    '.bBwwbBwwbBBb...',
    '.bBBBBBBBBBBb...',
    '..bbbbbbbbbb....',
    '...bbBBBBbb.....',
    '...bBwwbBBb.....',
    '...bBBBBBBb.....',
    '....bbbbbb......',
  ],
  item_ore: [
    '.....xxxx.......',
    '....xWWxxx......',
    '...xxWxxxxx.....',
    '..xxxxxxxxxx....',
    '..xxnxxxxxxx....',
    '..xxxxxxxxxx....',
    '...xxxxxxxx.....',
    '....xxxxxx......',
    '.....xxxx.......',
  ],
  item_dew: [
    '.....cc.....',
    '....cCCc....',
    '...cCWCc....',
    '...cCWCc....',
    '..cCCCCCc...',
    '..cCWWCCc...',
    '..cCWWCCc...',
    '..cCCCCCc...',
    '...cCCCc....',
    '....ccc.....',
  ],
  crop_rice: [
    '....y....y....',
    '...yYy..yYy...',
    '...yYy..yYy...',
    '....y....y....',
    '....g....g....',
    '...yg....gy...',
    '....g....g....',
    '....g....g....',
    '...gg....gg...',
    '....g....g....',
    '....g....g....',
    '....gg..gg....',
    '.....gggg.....',
    '......gg......',
  ],
  product_flour: [
    '.....bb.....',
    '....bBBb....',
    '...bBBBBb...',
    '..bBwwwwBb..',
    '.bBwYYYYwBb.',
    '.bBwYBBYwBb.',
    '.bBwYYYYwBb.',
    '.bBwwwwwwBb.',
    '..bBBBBBBb..',
    '...bbbbbb...',
  ],
  product_jam: [
    '...rrrrrr...',
    '..rRRRRRRr..',
    '...wwwwww...',
    '..rRRRRRRr..',
    '.rRRRwwRRRr.',
    '.rRRwrrwRRr.',
    '.rRRRwwRRRr.',
    '.rRRRRRRRRr.',
    '..rRRRRRRr..',
    '...rrrrrr...',
  ],
  product_dried_fish: [
    '............',
    '..bbbbbbb...',
    '.bwwbbbbbeb.',
    '.bwwwbbbbbb.',
    '..bbbbllbb..',
    '...bbbbbb...',
    '....bbbb....',
    '.....bb.....',
  ],
  product_rice_cake: [
    '............',
    '...wwwwww...',
    '..wWWWWWWw..',
    '.wWWWyyWWWw.',
    '.wWWWyyWWWw.',
    '.wWWWWWWWWw.',
    '..wWWWWWWw..',
    '...wwwwww...',
  ],
  product_ricefish: [
    '................',
    '......ttttt.....',
    '...ttttttttt....',
    '..ttttttttttt...',
    '.t.tttttttwtt...',
    '.t..tttttttett..',
    '..ttttttttttt...',
    '...ttttllllt....',
    '.....tttttt.....',
  ],
};

const cache = new Map();

function spriteSize(rows) {
  let w = 0;
  for (const r of rows) w = Math.max(w, r.length);
  return { w, h: rows.length };
}

function buildSpriteCanvas(name, scale, override) {
  const rows = SPRITES[name];
  if (!rows) return null;
  const { w, h } = spriteSize(rows);
  const cv = document.createElement('canvas');
  cv.width = Math.ceil(w * scale);
  cv.height = Math.ceil(h * scale);
  const c = cv.getContext('2d');
  c.imageSmoothingEnabled = false;
  for (let y = 0; y < rows.length; y++) {
    const row = rows[y];
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '.' || ch === ' ') continue;
      let col = override && override[ch] ? override[ch] : PAL[ch];
      if (!col) continue;
      c.fillStyle = col;
      c.fillRect(Math.floor(x * scale), Math.floor(y * scale), Math.ceil(scale), Math.ceil(scale));
    }
  }
  return { canvas: cv, w, h };
}

/**
 * 绘制像素精灵（以 cx,cy 为中心）
 * opts: { scale=1, override, flip, alpha, anchor:'center'|'bottom' }
 */
export function drawSprite(ctx, name, cx, cy, opts = {}) {
  const scale = opts.scale ?? 1;
  const overrideKey = opts.override ? JSON.stringify(opts.override) : '';
  const key = `${name}|${scale}|${overrideKey}`;
  let entry = cache.get(key);
  if (entry === undefined) {
    entry = buildSpriteCanvas(name, scale, opts.override || null);
    cache.set(key, entry);
  }
  if (!entry) return;
  const { canvas, w, h } = entry;
  let dx;
  let dy;
  if (opts.anchor === 'bottom') {
    dx = Math.round(cx - (w * scale) / 2);
    dy = Math.round(cy - h * scale);
  } else if (opts.anchor === 'topleft') {
    dx = Math.round(cx);
    dy = Math.round(cy);
  } else {
    dx = Math.round(cx - (w * scale) / 2);
    dy = Math.round(cy - (h * scale) / 2);
  }
  const prevAlpha = ctx.globalAlpha;
  if (opts.alpha !== undefined) ctx.globalAlpha = opts.alpha;
  if (opts.flip) {
    ctx.save();
    ctx.translate(dx + w * scale, dy);
    ctx.scale(-1, 1);
    ctx.drawImage(canvas, 0, 0);
    ctx.restore();
  } else {
    ctx.drawImage(canvas, dx, dy);
  }
  ctx.globalAlpha = prevAlpha;
}

export function getSpriteSize(name) {
  const rows = SPRITES[name];
  return rows ? spriteSize(rows) : { w: 0, h: 0 };
}

// 每种鱼的精灵与配色
export const FISH_VISUAL = {
  crucian: { sprite: 'fish_normal', body: '#8fb0c6', belly: '#e8f2f6', fin: '#6f93ab' },
  carp: { sprite: 'fish_normal', body: '#f08a5d', belly: '#ffd9a8', fin: '#c96a41' },
  grasscarp: { sprite: 'fish_normal', body: '#6fae7a', belly: '#cfe8b8', fin: '#4f8a5c' },
  silverfish: { sprite: 'fish_normal', body: '#cfe3ea', belly: '#ffffff', fin: '#9db8c4' },
  bass: { sprite: 'fish_normal', body: '#6f8ea6', belly: '#d9e6ee', fin: '#4f6f86' },
  puffer: { sprite: 'fish_puffer', body: '#f2c46b', belly: '#fff0c8', fin: '#c99a45' },
  koi: { sprite: 'fish_koi', body: '#ef7b6a', belly: '#fff1de', fin: '#c9503f' },
  moonfish: { sprite: 'fish_koi', body: '#c9b6f2', belly: '#f3ecff', fin: '#9a7fd4' },
};

export function fishOverride(fishId) {
  const v = FISH_VISUAL[fishId] || FISH_VISUAL.crucian;
  return { b: v.body, d: v.fin, l: v.belly, w: '#ffffff', e: '#2b2320' };
}

export function drawFish(ctx, fishId, cx, cy, opts = {}) {
  const v = FISH_VISUAL[fishId] || FISH_VISUAL.crucian;
  drawSprite(ctx, v.sprite, cx, cy, { ...opts, override: fishOverride(fishId) });
}
