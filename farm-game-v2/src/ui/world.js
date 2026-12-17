// ---------------------------------------------------------------------------
// v2 溪桥村 · 3/4 斜俯视可操控世界
// 32px 瓦片、44×48 格世界（含 v2.4 河对岸「村外野集」）、8×8 瓦片预渲染 chunk、按落脚点 Y 排序、碰撞网格、A* 寻路
// ---------------------------------------------------------------------------
import { C, W, H, FONT_PIXEL } from './framework.js';
import { drawSprite, fishOverride } from './sprites.js';
import { CROPS, FISH, FAMILY_LABEL, GAME } from '../core/data.js';
import { cropStage, cropIsReady, deliveryCarry } from '../core/state.js';
import { getActiveNpcs } from '../core/npcs.js';

export const TS = 32;
export const COLS = 44;
export const ROWS = 48;
export const WORLD_W = COLS * TS; // 1408
export const WORLD_H = ROWS * TS; // 1536
export const SPAWN = { x: 400, y: 368 };
const CHUNK = 8;

export const TILE = { GRASS: 0, PATH: 1, WATER: 2, SAND: 3, BRIDGE: 4 };

function hash2(x, y, s = 0) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 144665)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const PLOT_X0 = 16;
const PLOT_Y0 = 3;

/** 地块坐标：0–11 是北边老田（3 列 × 4 行）；12–19 是南坡新田（4 列 × 2 行） */
export function getPlotRect(plotId) {
  let tx;
  let ty;
  if (plotId < 12) {
    const col = plotId % 3;
    const row = Math.floor(plotId / 3);
    tx = PLOT_X0 + col * 3;
    ty = PLOT_Y0 + row * 3;
  } else {
    const i = plotId - 12;
    const col = i % 4;
    const row = Math.floor(i / 4);
    tx = 3 + col * 3;
    ty = 23 + row * 3;
  }
  return { tx, ty, x: tx * TS, y: ty * TS, w: TS * 2, h: TS * 2, cx: tx * TS + TS, cy: ty * TS + TS };
}

// v2.2 村庄来客的落脚点（core/npcs.js 只给 spot 名字，坐标属于表现层）
export const NPC_SPOTS = {
  plaza: { x: 744, y: 566 },     // 公告栏东侧主路上
  house: { x: 304, y: 336 },     // 老屋门前
  workshop: { x: 744, y: 742 },  // 加工坊旁
  gate: { x: 512, y: 894 },      // 村口牌坊西侧空地（避开牌坊立柱/屋檐遮挡）
  outside: { x: 696, y: 1286 },  // 村外野集（过木桥往南，黑市摊位前）
  farmgate: { x: 704, y: 478 },  // 农田入口东侧
};

// v2.6 河边地笼（渔网）点位：x/y 玩家站立点，netX/netY 河里的网，side 决定气泡/朝向
export const NET_SPOTS = {
  west: { x: 496, y: 912, r: 56, bx: 496, by: 876, netX: 496, netY: 964, sortY: 964, side: 'north' },
  east: { x: 1120, y: 912, r: 56, bx: 1120, by: 876, netX: 1120, netY: 964, sortY: 964, side: 'north' },
  south: { x: 880, y: 1042, r: 56, bx: 880, by: 1008, netX: 880, netY: 976, sortY: 976, side: 'south' },
};

/** 是否在南坡新田区域内（用于清理树木/装饰） */
function inSouthField(tx, ty) {
  return tx >= 2 && tx <= 14 && ty >= 22 && ty <= 28;
}

// ---------------------------------------------------------------------------
// 世界构建
// ---------------------------------------------------------------------------
export function buildWorld() {
  const tiles = new Uint8Array(COLS * ROWS); // 默认草地
  const blocked = new Uint8Array(COLS * ROWS);
  const I = (x, y) => y * COLS + x;
  const inMap = (x, y) => x >= 0 && x < COLS && y >= 0 && y < ROWS;
  const setTile = (x, y, t) => { if (inMap(x, y)) tiles[I(x, y)] = t; };
  const fill = (x0, y0, x1, y1, t) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) setTile(x, y, t); };
  const block = (x, y) => { if (inMap(x, y)) blocked[I(x, y)] = 1; };
  const blockRect = (x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) block(x, y); };

  // 边界阻挡
  fill(0, 0, COLS - 1, 1, TILE.GRASS);
  blockRect(0, 0, COLS - 1, 1);
  blockRect(0, ROWS - 1, COLS - 1, ROWS - 1);
  blockRect(0, 0, 1, ROWS - 1);
  blockRect(COLS - 2, 0, COLS - 1, ROWS - 1);

  // 村道
  fill(2, 17, 41, 18, TILE.PATH);          // 主干道
  fill(7, 8, 8, 16, TILE.PATH);            // 老屋 → 主路
  fill(19, 14, 20, 16, TILE.PATH);         // 农田 → 主路
  fill(15, 8, 28, 8, TILE.PATH);           // 农田 → 鱼塘栈道
  fill(24, 9, 28, 10, TILE.PATH);          // 鱼塘栈道平台
  fill(25, 19, 26, 23, TILE.PATH);         // 加工坊支路
  fill(12, 21, 16, 22, TILE.PATH);         // 送货站空地
  fill(4, 19, 5, 24, TILE.PATH);           // 信用社支路
  fill(35, 19, 37, 24, TILE.PATH);         // 棋牌室支路
  fill(19, 19, 20, 28, TILE.PATH);         // 村口支路
  fill(19, 32, 20, 37, TILE.PATH);         // 过桥往南 → 村外野集
  fill(13, 38, 29, 41, TILE.PATH);         // 村外野集小广场
  // 后山空地
  fill(2, 2, 4, 5, TILE.PATH);
  fill(2, 6, 3, 7, TILE.PATH);
  fill(2, 8, 8, 9, TILE.PATH);

  // 鱼塘（椭圆）
  for (let ty = 3; ty <= 14; ty++) {
    for (let tx = 28; tx <= 41; tx++) {
      const dx = (tx + 0.5 - 34.5) / 5.6;
      const dy = (ty + 0.5 - 8.5) / 4.3;
      const wobble = 0.08 * Math.sin(tx * 1.7 + ty * 2.3);
      if (dx * dx + dy * dy <= 1 + wobble) {
        setTile(tx, ty, TILE.WATER);
        block(tx, ty);
      }
    }
  }
  // 河（南侧，水急不可涉水；只能走木桥过河出村）
  for (let ty = 29; ty <= 31; ty++) {
    for (let tx = 2; tx <= 41; tx++) {
      setTile(tx, ty, TILE.WATER);
      block(tx, ty);
    }
  }
  // 木桥（可通行）
  fill(18, 29, 21, 31, TILE.BRIDGE);
  for (let ty = 29; ty <= 31; ty++) for (let tx = 18; tx <= 21; tx++) blocked[I(tx, ty)] = 0;

  // 岸边沙地
  const isShore = (x, y) => {
    if (!inMap(x, y) || tiles[I(x, y)] !== TILE.GRASS) return false;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (inMap(x + dx, y + dy) && tiles[I(x + dx, y + dy)] === TILE.WATER) return true;
    }
    return false;
  };
  for (let y = 2; y < ROWS; y++) for (let x = 2; x < COLS - 2; x++) {
    if (isShore(x, y)) setTile(x, y, TILE.SAND);
  }
  // 重新盖回栈道（岸边可能被沙覆盖）
  fill(25, 8, 28, 10, TILE.PATH);
  fill(15, 8, 24, 8, TILE.PATH);

  // 建筑占地阻挡
  blockRect(4, 4, 9, 7);       // 老屋
  blockRect(24, 19, 27, 21);   // 加工坊
  blockRect(3, 20, 6, 22);     // 信用社
  blockRect(34, 20, 38, 22);   // 棋牌室
  blockRect(13, 19, 15, 20);   // 送货站
  blockRect(8, 20, 10, 21);    // 农机店
  block(20, 16);               // 公告栏
  block(18, 27); block(21, 27); // 牌坊立柱
  block(3, 3);                 // 后山木牌
  blockRect(24, 38, 25, 39);   // 村外野集 · 黑市摊位
  blockRect(15, 38, 16, 39);   // 村外野集 · 河鲜摊
  block(17, 33);               // 野集木牌
  // 锁住的扩展田地不阻挡（只是草地+木牌）

  // 树
  const treeCandidates = [
    [2, 11], [1, 13], [2, 15], [10, 2], [11, 5], [12, 6], [12, 10], [11, 12], [10, 15],
    [26, 2], [30, 2], [34, 2], [38, 2], [42, 4], [42, 10], [41, 14], [41, 16],
    [2, 20], [8, 25], [11, 25], [16, 24], [23, 25], [29, 25], [32, 26], [42, 21], [42, 26],
    [14, 26], [16, 27], [24, 27], [26, 24], [31, 24], [40, 19],
    [5, 32], [10, 32], [14, 32], [25, 32], [29, 33], [34, 32], [38, 32], [42, 32],
    [6, 14], [6, 15],
    // 村外野集（河对岸）
    [6, 34], [10, 35], [12, 37], [33, 34], [37, 36], [41, 35], [5, 42], [9, 44],
    [15, 45], [23, 45], [28, 44], [35, 43], [40, 46], [31, 46],
  ];
  const objects = [];
  let trees = 0;
  for (const [tx, ty] of treeCandidates) {
    if (!inMap(tx, ty)) continue;
    if (tiles[I(tx, ty)] !== TILE.GRASS) continue;
    if (blocked[I(tx, ty)]) continue;
    // 不要挡住 plot 区域附近
    if (tx >= 15 && tx <= 24 && ty >= 2 && ty <= 14) continue;
    if (inSouthField(tx, ty)) continue;
    block(tx, ty);
    trees += 1;
    objects.push({
      id: 'tree' + trees, type: 'tree', x: tx * TS + 16, y: ty * TS + 26, sortY: ty * TS + 26,
      variant: trees % 3, scale: 0.85 + hash2(tx, ty, 7) * 0.3,
    });
  }

  // 建筑 / 设施对象（x,y = 落脚点 / 底边中点）
  objects.push(
    { id: 'house', type: 'house', x: 224, y: 256, sortY: 256 },
    { id: 'workshop', type: 'workshop', x: 832, y: 704, sortY: 704 },
    { id: 'bank', type: 'bank', x: 160, y: 736, sortY: 736 },
    { id: 'casino', type: 'casino', x: 1168, y: 736, sortY: 736 },
    { id: 'delivery', type: 'delivery', x: 464, y: 672, sortY: 672 },
    { id: 'shop', type: 'shop', x: 300, y: 704, sortY: 704 },
    { id: 'board', type: 'board', x: 656, y: 544, sortY: 544 },
    { id: 'gate', type: 'gate', x: 640, y: 896, sortY: 896 },
    { id: 'hill', type: 'hill', x: 112, y: 128, sortY: 128 },
    { id: 'farmsign', type: 'farmsign', x: 596, y: 480, sortY: 480 },
    // 村外野集（过木桥往南）
    { id: 'wildsign', type: 'wildsign', x: 574, y: 1062, sortY: 1062 },
    { id: 'blackstall', type: 'blackstall', x: 784, y: 1272, sortY: 1272 },
    { id: 'fishstall', type: 'fishstall', x: 512, y: 1276, sortY: 1276 },
    { id: 'boat', type: 'boat', x: 372, y: 1000, sortY: 1010 },
  );

  // 可交互点（x,y 为玩家站立/交互位置；bubble 为气泡锚点）
  const pois = [
    { id: 'house', label: '老屋', x: 240, y: 300, r: 56, bubble: { x: 240, y: 214 } },
    { id: 'workshop', label: '加工坊', x: 832, y: 736, r: 58, bubble: { x: 832, y: 650 } },
    { id: 'bank', label: '信用社', x: 160, y: 768, r: 58, bubble: { x: 160, y: 678 } },
    { id: 'casino', label: '棋牌室', x: 1168, y: 768, r: 58, bubble: { x: 1168, y: 678 } },
    { id: 'delivery', label: '送货站', x: 464, y: 696, r: 56, bubble: { x: 464, y: 624 } },
    { id: 'shop', label: '农机店', x: 300, y: 738, r: 54, bubble: { x: 300, y: 628 } },
    { id: 'farm', label: '农田木牌', x: 598, y: 486, r: 44, bubble: { x: 598, y: 410 } },
    { id: 'board', label: '公告栏', x: 656, y: 566, r: 48, bubble: { x: 656, y: 498 } },
    { id: 'pond', label: '鱼塘', x: 864, y: 306, r: 64, bubble: { x: 864, y: 214 } },
    { id: 'gate', label: '村口', x: 640, y: 912, r: 56, bubble: { x: 640, y: 830 } },
    { id: 'hill', label: '后山', x: 112, y: 186, r: 54, bubble: { x: 112, y: 108 } },
    { id: 'trike', label: '三轮车', x: 384, y: 712, r: 46, bubble: { x: 384, y: 650 } },
  ];

  // 装饰：篱笆、花、石头
  const fences = [];
  for (let y = 2; y <= 14; y++) fences.push({ x: 15 * TS + 16, y: y * TS + 22, dir: 'v' }); // 左侧竖排
  for (let x = 15; x <= 24; x++) fences.push({ x: x * TS + 16, y: 2 * TS + 18, dir: 'h' });
  for (let y = 2; y <= 7; y++) fences.push({ x: 24 * TS + 16, y: y * TS + 22, dir: 'v' });
  for (let y = 9; y <= 14; y++) fences.push({ x: 24 * TS + 16, y: y * TS + 22, dir: 'v' });
  for (let x = 15; x <= 24; x++) {
    if (x === 19 || x === 20) continue;
    fences.push({ x: x * TS + 16, y: 14 * TS + 20, dir: 'h' });
  }
  // 南坡新田的篱笆（4 列 × 2 行）
  for (let y = 22; y <= 28; y++) {
    fences.push({ x: 2 * TS + 14, y: y * TS + 22, dir: 'v' });
    if (y !== 25) fences.push({ x: 14 * TS + 14, y: y * TS + 22, dir: 'v' });
  }
  for (let x = 2; x <= 14; x++) {
    if (x === 8) continue; // 北侧留出入口
    fences.push({ x: x * TS + 16, y: 22 * TS + 18, dir: 'h' });
    fences.push({ x: x * TS + 16, y: 28 * TS + 18, dir: 'h' });
  }

  const decals = [];
  for (let i = 0; i < 150; i++) {
    const tx = 2 + Math.floor(hash2(i, 1, 31) * (COLS - 4));
    const ty = 2 + Math.floor(hash2(i, 2, 47) * (ROWS - 4));
    if (tiles[I(tx, ty)] !== TILE.GRASS) continue;
    if (blocked[I(tx, ty)]) continue;
    // 田块区避免装饰
    if (tx >= 15 && tx <= 24 && ty >= 2 && ty <= 14) continue;
    if (inSouthField(tx, ty)) continue;
    const r = hash2(tx, ty, 91);
    const kind = r < 0.55 ? 'grass' : r < 0.85 ? 'flower' : 'rock';
    decals.push({ kind, x: tx * TS + 6 + hash2(tx, ty, 11) * 20, y: ty * TS + 8 + hash2(tx, ty, 13) * 18, c: Math.floor(hash2(tx, ty, 17) * 3) });
  }
  // 荷叶位置
  const lilies = [
    { x: 34.0 * TS, y: 7.4 * TS, r: 10 },
    { x: 36.3 * TS, y: 9.4 * TS, r: 11 },
    { x: 33.2 * TS, y: 10.6 * TS, r: 9 },
    { x: 37.6 * TS, y: 6.6 * TS, r: 8 },
    { x: 31.4 * TS, y: 6.0 * TS, r: 8 },
  ];

  return { tiles, blocked, objects, pois, trees, fences, decals, lilies, chunks: new Map() };
}

// ---------------------------------------------------------------------------
// 碰撞 / 寻路
// ---------------------------------------------------------------------------
export function tileType(world, tx, ty) {
  if (tx < 0 || tx >= COLS || ty < 0 || ty >= ROWS) return TILE.WATER;
  return world.tiles[ty * COLS + tx];
}

export function isBlockedTile(world, tx, ty) {
  if (tx < 0 || tx >= COLS || ty < 0 || ty >= ROWS) return true;
  return !!world.blocked[ty * COLS + tx];
}

export function isBlockedAt(world, wx, wy) {
  return isBlockedTile(world, Math.floor(wx / TS), Math.floor(wy / TS));
}

/** 脚底圆形碰撞（半径 r） */
export function canStand(world, wx, wy, r = 7) {
  const pts = [[-r, -r * 0.6], [r, -r * 0.6], [-r, r * 0.6], [r, r * 0.6], [0, 0]];
  for (const [dx, dy] of pts) {
    if (isBlockedAt(world, wx + dx, wy + dy)) return false;
  }
  return true;
}

export function nearestWalkableTile(world, tx, ty, maxR = 6) {
  tx = Math.max(2, Math.min(COLS - 3, Math.round(tx)));
  ty = Math.max(2, Math.min(ROWS - 3, Math.round(ty)));
  if (!isBlockedTile(world, tx, ty)) return { tx, ty };
  for (let r = 1; r <= maxR; r++) {
    let best = null;
    let bd = 1e9;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
      const nx = tx + dx;
      const ny = ty + dy;
      if (nx < 2 || nx >= COLS - 2 || ny < 2 || ny >= ROWS - 2) continue;
      if (isBlockedTile(world, nx, ny)) continue;
      const d = (tx + 0.5 - nx - 0.5) ** 2 + (ty + 0.5 - ny - 0.5) ** 2;
      if (d < bd) { bd = d; best = { tx: nx, ty: ny }; }
    }
    if (best) return best;
  }
  return null;
}

/** A* 四方向（返回世界坐标路径点，不含起点所在格中心） */
export function findPath(world, fromX, fromY, toX, toY) {
  const st = nearestWalkableTile(world, Math.floor(fromX / TS), Math.floor(fromY / TS));
  const goal = nearestWalkableTile(world, Math.floor(toX / TS), Math.floor(toY / TS));
  if (!st || !goal) return [];
  if (st.tx === goal.tx && st.ty === goal.ty) return [{ x: toX, y: toY }];
  const key = (x, y) => y * COLS + x;
  const open = [{ tx: st.tx, ty: st.ty, g: 0, f: 0, parent: null }];
  const visited = new Map();
  const goalKey = key(goal.tx, goal.ty);
  let iter = 0;
  while (open.length && iter++ < 8000) {
    // 取 f 最小
    let bi = 0;
    for (let i = 1; i < open.length; i++) if (open[i].f < open[bi].f) bi = i;
    const cur = open.splice(bi, 1)[0];
    const ck = key(cur.tx, cur.ty);
    if (visited.has(ck)) continue;
    visited.set(ck, true);
    if (ck === goalKey) {
      const path = [];
      let n = cur;
      while (n) { path.push({ x: n.tx * TS + TS / 2, y: n.ty * TS + TS / 2 }); n = n.parent; }
      path.reverse();
      path.shift(); // 起点格中心
      if (!path.length) path.push({ x: toX, y: toY });
      return path;
    }
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (const [dx, dy] of dirs) {
      const nx = cur.tx + dx;
      const ny = cur.ty + dy;
      if (nx < 2 || nx >= COLS - 2 || ny < 2 || ny >= ROWS - 2) continue;
      if (isBlockedTile(world, nx, ny)) continue;
      const nk = key(nx, ny);
      if (visited.has(nk)) continue;
      const g = cur.g + 1;
      const h = Math.abs(nx - goal.tx) + Math.abs(ny - goal.ty);
      open.push({ tx: nx, ty: ny, g, f: g + h * 1.15, parent: cur });
    }
  }
  return [];
}

// ---------------------------------------------------------------------------
// 地貌绘制（chunk 预渲染）
// ---------------------------------------------------------------------------
const GRASS_COLORS = ['#8fbf76', '#8cbc73', '#92c179'];
const WATER_BASE = '#69b9c8';

function drawGroundTile(c, world, tx, ty, ox, oy) {
  const t = tileType(world, tx, ty);
  const h = hash2(tx, ty, 5);
  const x = ox;
  const y = oy;
  if (t === TILE.GRASS) {
    c.fillStyle = GRASS_COLORS[Math.floor(h * 3) % 3];
    c.fillRect(x, y, TS, TS);
    // 细微色块，让草地不呆板
    if (h > 0.62) {
      c.fillStyle = 'rgba(255,255,255,0.035)';
      c.fillRect(x + 4, y + 4, 12, 9);
    }
    // 草簇
    if (h > 0.25) {
      c.strokeStyle = 'rgba(63,107,79,0.55)';
      c.lineWidth = 1.6;
      const gx = x + 6 + hash2(tx, ty, 21) * 16;
      const gy = y + 12 + hash2(tx, ty, 23) * 14;
      c.beginPath();
      c.moveTo(gx - 3, gy); c.lineTo(gx - 4, gy - 5);
      c.moveTo(gx, gy); c.lineTo(gx, gy - 6);
      c.moveTo(gx + 3, gy); c.lineTo(gx + 4, gy - 5);
      c.stroke();
    }
    if (h > 0.86) {
      const fx = x + 8 + hash2(tx, ty, 31) * 16;
      const fy = y + 8 + hash2(tx, ty, 33) * 16;
      c.fillStyle = h > 0.93 ? '#fff4dc' : '#f2b441';
      c.fillRect(fx, fy, 3, 3);
      c.fillStyle = '#c98f24';
      c.fillRect(fx + 1, fy + 1, 1, 1);
    }
  } else if (t === TILE.PATH) {
    c.fillStyle = h > 0.5 ? '#d8b475' : '#d2ac6b';
    c.fillRect(x, y, TS, TS);
    // 边缘压暗
    const nb = [
      [0, -1, x, y, TS, 2], [0, 1, x, y + TS - 2, TS, 2],
      [-1, 0, x, y, 2, TS], [1, 0, x + TS - 2, y, 2, TS],
    ];
    c.fillStyle = 'rgba(122,85,45,0.45)';
    for (const [dx, dy, rx, ry, rw, rh] of nb) {
      const nt = tileType(world, tx + dx, ty + dy);
      if (nt !== TILE.PATH && nt !== TILE.BRIDGE) c.fillRect(rx, ry, rw, rh);
    }
    // 小石子/纹理
    if (h > 0.7) {
      c.fillStyle = 'rgba(255,244,220,0.35)';
      c.fillRect(x + 8 + hash2(tx, ty, 41) * 14, y + 10 + hash2(tx, ty, 43) * 12, 3, 2);
    }
    if (h < 0.2) {
      c.fillStyle = 'rgba(120,84,45,0.25)';
      c.fillRect(x + 12, y + 20, 4, 2);
    }
  } else if (t === TILE.SAND) {
    c.fillStyle = h > 0.5 ? '#eddbb0' : '#e8d4a4';
    c.fillRect(x, y, TS, TS);
    c.fillStyle = 'rgba(160,128,80,0.22)';
    c.fillRect(x + 6 + h * 12, y + 8 + hash2(tx, ty, 53) * 12, 3, 2);
    c.fillRect(x + 18, y + 22 - h * 8, 2, 2);
  } else if (t === TILE.WATER) {
    c.fillStyle = WATER_BASE;
    c.fillRect(x, y, TS, TS);
    // 浅水边
    const nb = [
      [0, -1, x, y, TS, 3], [0, 1, x, y + TS - 3, TS, 3],
      [-1, 0, x, y, 3, TS], [1, 0, x + TS - 3, y, 3, TS],
    ];
    for (const [dx, dy, rx, ry, rw, rh] of nb) {
      const nt = tileType(world, tx + dx, ty + dy);
      if (nt !== TILE.WATER && nt !== TILE.BRIDGE) {
        c.fillStyle = 'rgba(190,235,240,0.5)';
        c.fillRect(rx, ry, rw, rh);
      }
    }
    if (h > 0.7) {
      c.fillStyle = 'rgba(255,255,255,0.18)';
      c.fillRect(x + 8 + h * 8, y + 10 + hash2(tx, ty, 61) * 10, 8, 2);
    }
    // 深色块
    if (h < 0.25) {
      c.fillStyle = 'rgba(30,86,104,0.12)';
      c.fillRect(x + 6, y + 14, 16, 10);
    }
  } else if (t === TILE.BRIDGE) {
    c.fillStyle = '#b98a52';
    c.fillRect(x, y, TS, TS);
    c.fillStyle = 'rgba(90,58,34,0.35)';
    for (let i = 0; i < 4; i++) c.fillRect(x, y + i * 8 + 7, TS, 2);
    c.fillStyle = 'rgba(255,255,255,0.12)';
    c.fillRect(x, y + 1, TS, 1.5);
    // 两侧栏杆
    if (tileType(world, tx - 1, ty) !== TILE.BRIDGE) {
      c.fillStyle = '#6b4528';
      c.fillRect(x, y, 4, TS);
      c.fillStyle = '#d3a66c';
      c.fillRect(x + 1, y, 1.5, TS);
    }
    if (tileType(world, tx + 1, ty) !== TILE.BRIDGE) {
      c.fillStyle = '#6b4528';
      c.fillRect(x + TS - 4, y, 4, TS);
      c.fillStyle = '#d3a66c';
      c.fillRect(x + TS - 2.5, y, 1.5, TS);
    }
  }
}

function getChunk(world, cx, cy) {
  const key = cx + ',' + cy;
  if (world.chunks.has(key)) return world.chunks.get(key);
  const cv = document.createElement('canvas');
  cv.width = CHUNK * TS;
  cv.height = CHUNK * TS;
  const c = cv.getContext('2d');
  c.imageSmoothingEnabled = false;
  for (let ly = 0; ly < CHUNK; ly++) {
    for (let lx = 0; lx < CHUNK; lx++) {
      const tx = cx * CHUNK + lx;
      const ty = cy * CHUNK + ly;
      if (tx < 0 || tx >= COLS || ty < 0 || ty >= ROWS) continue;
      drawGroundTile(c, world, tx, ty, lx * TS, ly * TS);
    }
  }
  const entry = { canvas: cv };
  world.chunks.set(key, entry);
  return entry;
}

// ---------------------------------------------------------------------------
// 绘制辅助
// ---------------------------------------------------------------------------
function px(app, x, y, w, h, color) {
  const ctx = app.ctx;
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function circle(app, x, y, r, color) {
  const ctx = app.ctx;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function shadow(app, x, y, rx, ry, alpha = 0.22) {
  const ctx = app.ctx;
  ctx.fillStyle = `rgba(43,35,32,${alpha})`;
  ctx.beginPath();
  ctx.ellipse(Math.round(x), Math.round(y), rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function pixelText(app, text, x, y, size, color, stroke = null) {
  app.text(text, x, y, { size, weight: 700, color, align: 'center', baseline: 'middle', font: FONT_PIXEL, stroke, strokeWidth: 3 });
}

// ---------------------------------------------------------------------------
// 建筑与物体绘制（世界坐标）
// ---------------------------------------------------------------------------
function drawHouse(app, o, t) {
  const x = o.x;
  const y = o.y;
  shadow(app, x, y, 104, 15, 0.25);
  // 墙体
  app.fillRoundRect(x - 96, y - 92, 192, 92, 6, '#6f4d37');
  app.fillRoundRect(x - 93, y - 89, 186, 86, 5, '#f3e3c4');
  px(app, x - 93, y - 22, 186, 16, '#e4cfab');
  px(app, x - 93, y - 22, 186, 2.5, '#c9b28c');
  // 木梁
  px(app, x - 48, y - 89, 6, 86, '#9a6b45');
  px(app, x + 42, y - 89, 6, 86, '#9a6b45');
  px(app, x - 93, y - 58, 186, 5, '#b98a5a');
  // 屋顶
  const ctx = app.ctx;
  ctx.fillStyle = '#3f5c63';
  ctx.beginPath();
  ctx.moveTo(x - 112, y - 86);
  ctx.lineTo(x - 74, y - 158);
  ctx.lineTo(x + 74, y - 158);
  ctx.lineTo(x + 112, y - 86);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#557a80';
  ctx.beginPath();
  ctx.moveTo(x - 106, y - 92);
  ctx.lineTo(x - 70, y - 154);
  ctx.lineTo(x + 70, y - 154);
  ctx.lineTo(x + 106, y - 92);
  ctx.closePath();
  ctx.fill();
  for (let i = 0; i < 7; i++) {
    const yy = y - 148 + i * 9;
    const inset = 70 - i * 5;
    px(app, x - inset, yy, inset * 2, 2, 'rgba(43,35,32,0.18)');
    px(app, x - inset, yy + 2, inset * 2, 1.5, 'rgba(255,255,255,0.10)');
  }
  // 屋脊
  app.fillRoundRect(x - 78, y - 166, 156, 11, 4, '#2f464c');
  // 烟囱与炊烟
  px(app, x + 48, y - 182, 18, 30, '#7a4c33');
  app.fillRoundRect(x + 44, y - 188, 26, 9, 3, '#4f3728');
  for (let i = 0; i < 3; i++) {
    const k = (t * 0.22 + i * 0.33) % 1;
    circle(app, x + 58 + Math.sin((t + i) * 1.4) * 4 + k * 8, y - 196 - k * 26, 5 + k * 6, `rgba(255,255,255,${0.34 * (1 - k * 0.6)})`);
  }
  // 门
  app.fillRoundRect(x - 20, y - 52, 40, 52, 4, '#5c3d2b');
  app.fillRoundRect(x - 16, y - 48, 32, 48, 3, '#8a5a3c');
  circle(app, x + 9, y - 24, 2.5, '#f2b441');
  px(app, x - 16, y - 28, 32, 2.5, '#6b4528');
  // 窗
  for (const wx of [x - 74, x + 54]) {
    app.fillRoundRect(wx, y - 46, 30, 28, 3, '#5c3d2b');
    app.fillRoundRect(wx + 3, y - 43, 24, 22, 2, '#ffe2a0');
    px(app, wx + 14, y - 43, 2.5, 22, '#5c3d2b');
    px(app, wx + 3, y - 33, 24, 2.5, '#5c3d2b');
  }
  // 门口花盆
  px(app, x - 34, y - 12, 10, 8, '#b9653e');
  circle(app, x - 29, y - 15, 5, '#7fae6a');
  circle(app, x - 29, y - 17, 2.4, '#f2b441');
  // 名牌
  app.fillRoundRect(x - 30, y - 76, 60, 22, 6, '#4a3626');
  app.fillRoundRect(x - 28, y - 74, 56, 18, 5, '#f2b441');
  pixelText(app, '老屋', x, y - 64, 15, '#3A2A10');
}

function drawWorkshop(app, o, t) {
  const x = o.x;
  const y = o.y;
  shadow(app, x, y, 72, 11, 0.25);
  // 木屋
  app.fillRoundRect(x - 58, y - 66, 116, 66, 5, '#5c3d2b');
  app.fillRoundRect(x - 55, y - 63, 110, 61, 4, '#d3a66c');
  px(app, x - 55, y - 30, 110, 3, '#a9714b');
  px(app, x - 55, y - 63, 110, 3, 'rgba(255,255,255,0.25)');
  // 屋顶
  const ctx = app.ctx;
  ctx.fillStyle = '#6b4a2e';
  ctx.beginPath();
  ctx.moveTo(x - 70, y - 60);
  ctx.lineTo(x - 46, y - 104);
  ctx.lineTo(x + 46, y - 104);
  ctx.lineTo(x + 70, y - 60);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#8a623c';
  ctx.beginPath();
  ctx.moveTo(x - 64, y - 64);
  ctx.lineTo(x - 42, y - 100);
  ctx.lineTo(x + 42, y - 100);
  ctx.lineTo(x + 64, y - 64);
  ctx.closePath();
  ctx.fill();
  for (let i = 0; i < 4; i++) px(app, x - 58 + i * 3, y - 94 + i * 8, 116 - i * 6, 2, 'rgba(43,35,32,0.2)');
  // 石磨
  circle(app, x + 34, y - 18, 16, '#7a6a58');
  circle(app, x + 34, y - 18, 12, '#c9bca4');
  circle(app, x + 34, y - 18, 4, '#6b5a48');
  // 门与窗
  app.fillRoundRect(x - 42, y - 42, 26, 42, 3, '#5c3d2b');
  app.fillRoundRect(x - 39, y - 39, 20, 39, 2, '#8a5a3c');
  px(app, x - 6, y - 44, 22, 18, '#5c3d2b');
  px(app, x - 3, y - 41, 16, 12, '#ffe2a0');
  // 烟囱
  px(app, x - 30, y - 118, 12, 22, '#6f4d37');
  for (let i = 0; i < 2; i++) {
    const k = (t * 0.25 + i * 0.5) % 1;
    circle(app, x - 24 + Math.sin(t * 1.3 + i) * 3, y - 126 - k * 20, 4 + k * 5, `rgba(255,255,255,${0.3 * (1 - k * 0.5)})`);
  }
  // 名牌
  app.fillRoundRect(x - 36, y - 86, 72, 20, 5, '#4a3626');
  app.fillRoundRect(x - 34, y - 84, 68, 16, 4, '#f2b441');
  pixelText(app, '加工坊', x, y - 75, 14, '#3A2A10');
}

function drawBank(app, o, t) {
  const x = o.x;
  const y = o.y;
  shadow(app, x, y, 76, 11, 0.25);
  // 白墙
  app.fillRoundRect(x - 64, y - 74, 128, 74, 4, '#3f5a4a');
  app.fillRoundRect(x - 61, y - 71, 122, 70, 3, '#f4ecd9');
  px(app, x - 61, y - 22, 122, 6, '#d9cdb4');
  // 绿顶
  const ctx = app.ctx;
  ctx.fillStyle = '#2f5a3a';
  ctx.beginPath();
  ctx.moveTo(x - 76, y - 68);
  ctx.lineTo(x - 48, y - 108);
  ctx.lineTo(x + 48, y - 108);
  ctx.lineTo(x + 76, y - 68);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#3f7a4e';
  ctx.beginPath();
  ctx.moveTo(x - 70, y - 72);
  ctx.lineTo(x - 44, y - 104);
  ctx.lineTo(x + 44, y - 104);
  ctx.lineTo(x + 70, y - 72);
  ctx.closePath();
  ctx.fill();
  app.fillRoundRect(x - 52, y - 112, 104, 9, 3, '#254a30');
  // 立柱
  for (const cx of [x - 46, x - 16, x + 16, x + 46]) {
    app.fillRoundRect(cx - 5, y - 62, 10, 46, 2, '#fff7e8');
    px(app, cx - 5, y - 62, 3, 46, '#e2d5bb');
  }
  // 门
  app.fillRoundRect(x - 14, y - 40, 28, 40, 3, '#2f5a3a');
  app.fillRoundRect(x - 11, y - 37, 22, 37, 2, '#4f8a62');
  // 金币徽标
  circle(app, x, y - 84, 10, '#b9782a');
  circle(app, x, y - 84, 8, '#f2b441');
  pixelText(app, '¥', x, y - 83, 13, '#5a3a12');
  // 名牌
  app.fillRoundRect(x - 34, y - 58, 68, 18, 5, '#2f5a3a');
  pixelText(app, '信用社', x, y - 50, 13, '#FFF4DC');
}

function drawCasino(app, o, t) {
  const x = o.x;
  const y = o.y;
  shadow(app, x, y, 92, 13, 0.25);
  // 木楼
  app.fillRoundRect(x - 78, y - 78, 156, 78, 5, '#4a2f20');
  app.fillRoundRect(x - 75, y - 75, 150, 74, 4, '#d8a66c');
  px(app, x - 75, y - 30, 150, 4, '#a9714b');
  px(app, x - 75, y - 75, 150, 3, 'rgba(255,255,255,0.22)');
  // 屋顶
  const ctx = app.ctx;
  ctx.fillStyle = '#4a3530';
  ctx.beginPath();
  ctx.moveTo(x - 94, y - 72);
  ctx.lineTo(x - 62, y - 118);
  ctx.lineTo(x + 62, y - 118);
  ctx.lineTo(x + 94, y - 72);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#6b4b40';
  ctx.beginPath();
  ctx.moveTo(x - 86, y - 76);
  ctx.lineTo(x - 58, y - 114);
  ctx.lineTo(x + 58, y - 114);
  ctx.lineTo(x + 86, y - 76);
  ctx.closePath();
  ctx.fill();
  for (let i = 0; i < 5; i++) px(app, x - 80 + i * 4, y - 108 + i * 7, 160 - i * 8, 2, 'rgba(43,35,32,0.2)');
  // 灯笼
  for (const lx of [x - 56, x + 56]) {
    px(app, lx - 1, y - 68, 2, 10, '#5c3d2b');
    circle(app, lx, y - 54, 9, '#e8675a');
    circle(app, lx - 2, y - 56, 3, '#ffb3a8');
    px(app, lx - 4, y - 44, 8, 3, '#f2b441');
  }
  // 门
  app.fillRoundRect(x - 22, y - 50, 44, 50, 4, '#4a2f20');
  app.fillRoundRect(x - 18, y - 46, 36, 46, 3, '#8a5a3c');
  px(app, x - 2, y - 46, 4, 46, '#4a2f20');
  // 窗
  for (const wx of [x - 60, x + 36]) {
    app.fillRoundRect(wx, y - 48, 24, 20, 3, '#4a2f20');
    app.fillRoundRect(wx + 2, y - 46, 20, 16, 2, '#ffe2a0');
  }
  // 名牌
  app.fillRoundRect(x - 38, y - 100, 76, 22, 6, '#2b1a12');
  app.fillRoundRect(x - 36, y - 98, 72, 18, 5, '#b84a32');
  pixelText(app, '棋牌室', x, y - 88, 15, '#FFF4DC');
}

function drawDelivery(app, o, t) {
  const x = o.x;
  const y = o.y;
  shadow(app, x, y, 54, 9, 0.22);
  // 棚子
  app.fillRoundRect(x - 44, y - 52, 6, 52, 2, '#5c3d2b');
  app.fillRoundRect(x + 38, y - 52, 6, 52, 2, '#5c3d2b');
  // 蓝白雨棚
  for (let i = 0; i < 8; i++) {
    px(app, x - 50 + i * 12.5, y - 74, 12.5, 22, i % 2 === 0 ? '#4f8fa0' : '#fff4dc');
  }
  app.fillRoundRect(x - 52, y - 76, 104, 6, 3, '#3a6c7a');
  px(app, x - 50, y - 52, 100, 5, 'rgba(43,35,32,0.25)');
  // 柜台与包裹
  app.fillRoundRect(x - 38, y - 34, 76, 34, 3, '#5c3d2b');
  app.fillRoundRect(x - 35, y - 31, 70, 31, 2, '#c98a5c');
  app.fillRoundRect(x - 26, y - 26, 20, 18, 3, '#d9b77a');
  px(app, x - 16, y - 26, 2.5, 18, '#8a5a3c');
  app.fillRoundRect(x + 2, y - 24, 22, 16, 3, '#e8d4a4');
  px(app, x + 13, y - 24, 2.5, 16, '#8a5a3c');
  // 名牌
  app.fillRoundRect(x - 30, y - 92, 60, 20, 5, '#2e4a55');
  pixelText(app, '送货站', x, y - 83, 13, '#FFF4DC');
}

function drawShop(app, o, t) {
  const x = o.x;
  const y = o.y;
  shadow(app, x, y, 62, 10, 0.24);
  // 墙体
  app.fillRoundRect(x - 52, y - 60, 104, 60, 4, '#5c3d2b');
  app.fillRoundRect(x - 49, y - 57, 98, 56, 3, '#d3ae78');
  px(app, x - 49, y - 32, 98, 3, '#a9714b');
  // 卷帘门
  app.fillRoundRect(x - 20, y - 46, 40, 46, 3, '#3a4c55');
  for (let i = 0; i < 4; i++) px(app, x - 17, y - 42 + i * 9, 34, 2.5, 'rgba(255,244,220,0.18)');
  // 橱窗
  app.fillRoundRect(x + 26, y - 48, 20, 16, 3, '#4a2f20');
  app.fillRoundRect(x + 28, y - 46, 16, 12, 2, '#ffe2a0');
  // 屋顶
  const ctx = app.ctx;
  ctx.fillStyle = '#6e3b2a';
  ctx.beginPath();
  ctx.moveTo(x - 62, y - 58);
  ctx.lineTo(x - 42, y - 90);
  ctx.lineTo(x + 42, y - 90);
  ctx.lineTo(x + 62, y - 58);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#a8553b';
  ctx.beginPath();
  ctx.moveTo(x - 56, y - 61);
  ctx.lineTo(x - 39, y - 87);
  ctx.lineTo(x + 39, y - 87);
  ctx.lineTo(x + 56, y - 61);
  ctx.closePath();
  ctx.fill();
  // 齿轮招牌
  circle(app, x, y - 74, 11, '#3a2a1e');
  circle(app, x, y - 74, 8, '#f2b441');
  circle(app, x, y - 74, 3, '#5c3d2b');
  // 名牌
  app.fillRoundRect(x - 34, y - 54, 68, 19, 5, '#3a2a1e');
  pixelText(app, '农机店', x, y - 45, 13, '#FFF4DC');
  // 门口一只小轮胎
  circle(app, x - 42, y - 8, 8, '#2b2320');
  circle(app, x - 42, y - 8, 4.5, '#a9a08c');
  circle(app, x - 42, y - 8, 2, '#5c3d2b');
}

function drawFarmSign(app, o) {
  const x = o.x;
  const y = o.y;
  shadow(app, x, y, 26, 6, 0.22);
  px(app, x - 3, y - 42, 6, 42, '#5c3d2b');
  px(app, x - 2, y - 42, 3, 42, '#a9714b');
  app.fillRoundRect(x - 34, y - 60, 68, 26, 5, '#4a2f20');
  app.fillRoundRect(x - 31, y - 57, 62, 20, 4, '#d3a66c');
  pixelText(app, '农田', x, y - 46, 15, '#3A2A10');
  // 小箭头
  px(app, x + 20, y - 50, 7, 3, '#3A2A10');
  px(app, x + 24, y - 52, 3, 8, '#3A2A10');
}

function drawBoard(app, o) {
  const x = o.x;
  const y = o.y;
  shadow(app, x, y + 2, 28, 6, 0.22);
  px(app, x - 20, y - 46, 5, 46, '#5c3d2b');
  px(app, x + 15, y - 46, 5, 46, '#5c3d2b');
  // 板子
  app.fillRoundRect(x - 28, y - 88, 56, 42, 4, '#4a2f20');
  app.fillRoundRect(x - 25, y - 85, 50, 36, 3, '#d3a66c');
  // 纸张
  for (const [px0, py0, pw, ph] of [[-20, -80, 16, 18], [-2, -82, 16, 12], [-2, -66, 16, 14], [16, -78, 6, 20]]) {
    px(app, x + px0, y + py0, pw, ph, '#fff4dc');
    px(app, x + px0 + 2, y + py0 + 4, pw - 4, 1.5, 'rgba(90,58,34,0.45)');
    px(app, x + px0 + 2, y + py0 + 8, pw - 4, 1.5, 'rgba(90,58,34,0.35)');
  }
  // 小顶棚
  px(app, x - 32, y - 94, 64, 6, '#6b4a2e');
  px(app, x - 32, y - 94, 64, 2, '#d3a66c');
  // 红色小旗
  px(app, x + 20, y - 110, 2, 18, '#5c3d2b');
  px(app, x + 22, y - 110, 12, 8, '#b84a32');
}

function drawGate(app, o) {
  const x = o.x;
  const y = o.y;
  // 立柱
  for (const dx of [-48, 48]) {
    shadow(app, x + dx, y, 14, 5, 0.22);
    app.fillRoundRect(x + dx - 9, y - 84, 18, 84, 3, '#5c4a3a');
    app.fillRoundRect(x + dx - 6, y - 82, 12, 80, 2, '#c9bca4');
    px(app, x + dx + 2, y - 82, 4, 80, '#a3957e');
    // 柱础
    app.fillRoundRect(x + dx - 13, y - 10, 26, 10, 3, '#8a7a64');
  }
  // 横梁
  app.fillRoundRect(x - 70, y - 92, 140, 12, 4, '#4a2f20');
  app.fillRoundRect(x - 68, y - 89, 136, 6, 2, '#8a5a3c');
  // 小屋顶
  const ctx = app.ctx;
  ctx.fillStyle = '#3f5c63';
  ctx.beginPath();
  ctx.moveTo(x - 82, y - 98);
  ctx.lineTo(x - 58, y - 122);
  ctx.lineTo(x + 58, y - 122);
  ctx.lineTo(x + 82, y - 98);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#557a80';
  ctx.beginPath();
  ctx.moveTo(x - 74, y - 101);
  ctx.lineTo(x - 54, y - 119);
  ctx.lineTo(x + 54, y - 119);
  ctx.lineTo(x + 74, y - 101);
  ctx.closePath();
  ctx.fill();
  // 匾额
  app.fillRoundRect(x - 36, y - 90, 72, 24, 5, '#2b1a12');
  app.fillRoundRect(x - 33, y - 87, 66, 18, 4, '#f2b441');
  pixelText(app, '溪桥村', x, y - 77, 16, '#3A2A10');
}

function drawHillSign(app, o) {
  const x = o.x;
  const y = o.y;
  shadow(app, x, y, 22, 6, 0.22);
  px(app, x - 3, y - 44, 6, 44, '#5c3d2b');
  px(app, x - 2, y - 44, 3, 44, '#a9714b');
  app.fillRoundRect(x - 30, y - 58, 60, 24, 5, '#4a2f20');
  app.fillRoundRect(x - 27, y - 56, 54, 20, 4, '#d3a66c');
  pixelText(app, '后山', x, y - 45, 15, '#3A2A10');
  // 小箭头
  px(app, x + 16, y - 48, 8, 3, '#3A2A10');
  px(app, x + 21, y - 51, 3, 9, '#3A2A10');
}

// ------------------------------ 村外野集（v2.4） -----------------------------
function drawWildSign(app, o) {
  const x = o.x;
  const y = o.y;
  shadow(app, x, y, 26, 6, 0.22);
  px(app, x - 3, y - 52, 6, 52, '#5c3d2b');
  px(app, x - 2, y - 52, 3, 52, '#a9714b');
  app.fillRoundRect(x - 38, y - 78, 76, 30, 5, '#4a2f20');
  app.fillRoundRect(x - 35, y - 75, 70, 24, 4, '#d3a66c');
  pixelText(app, '野集', x - 8, y - 62, 16, '#3A2A10');
  // 指向南边集市的箭头
  const ctx = app.ctx;
  ctx.fillStyle = '#3A2A10';
  px(app, x + 20, y - 70, 4, 11, '#3A2A10');
  ctx.beginPath();
  ctx.moveTo(x + 15, y - 60);
  ctx.lineTo(x + 29, y - 60);
  ctx.lineTo(x + 22, y - 52);
  ctx.closePath();
  ctx.fill();
}

function drawBlackStall(app, o, t) {
  const x = o.x;
  const y = o.y;
  const ctx = app.ctx;
  shadow(app, x, y + 2, 74, 15, 0.28);
  // 支杆
  for (const dx of [-60, 58]) {
    px(app, x + dx - 3, y - 104, 6, 104, '#3f2c20');
    px(app, x + dx - 3, y - 104, 2, 104, '#6b5038');
  }
  // 深色篷布（暗紫 + 墨绿条纹）
  for (let i = 0; i < 6; i++) {
    px(app, x - 72 + i * 24, y - 124, 23, 26, i % 2 === 0 ? '#3a3348' : '#463d58');
  }
  for (let i = 0; i < 6; i++) {
    // 垂边三角
    ctx.fillStyle = i % 2 === 0 ? '#3a3348' : '#463d58';
    ctx.beginPath();
    ctx.moveTo(x - 72 + i * 24, y - 98);
    ctx.lineTo(x - 49 + i * 24, y - 98);
    ctx.lineTo(x - 60.5 + i * 24, y - 86);
    ctx.closePath();
    ctx.fill();
  }
  app.fillRoundRect(x - 76, y - 130, 152, 8, 4, '#2b2538');
  app.fillRoundRect(x - 76, y - 130, 152, 3, 1.5, '#5a4f70');
  // 篷下暗影
  px(app, x - 56, y - 96, 112, 8, 'rgba(20,16,28,0.28)');
  // 柜台
  app.fillRoundRect(x - 58, y - 50, 116, 48, 5, '#4a3528');
  app.fillRoundRect(x - 58, y - 50, 116, 10, 4, '#6b4f36');
  app.fillRoundRect(x - 54, y - 38, 108, 32, 4, '#59402f');
  px(app, x - 54, y - 25, 108, 2.5, '#3a2a1e');
  // 柜台上的货：木箱、酒瓶、子弹盒、油灯
  app.fillRoundRect(x - 48, y - 68, 30, 18, 3, '#6b5540');
  px(app, x - 48, y - 60, 30, 2, '#3a2c20');
  px(app, x - 34, y - 68, 2, 18, '#3a2c20');
  // 金子弹盒
  app.fillRoundRect(x - 12, y - 62, 24, 12, 3, '#2f2a2a');
  px(app, x - 9, y - 59, 4, 6, '#F2B441');
  px(app, x - 3, y - 59, 4, 6, '#F2B441');
  px(app, x + 3, y - 59, 4, 6, '#F2B441');
  // 酒瓶
  app.fillRoundRect(x + 18, y - 72, 9, 22, 3, '#5a7a52');
  px(app, x + 21, y - 78, 3, 8, '#5a7a52');
  px(app, x + 19, y - 66, 7, 5, '#c9bca4');
  // 油灯（呼吸光）
  const glow = 0.65 + 0.25 * Math.sin(t * 3.2 + x);
  ctx.fillStyle = `rgba(242,180,65,${0.22 * glow})`;
  ctx.beginPath(); ctx.arc(x + 46, y - 66, 18, 0, Math.PI * 2); ctx.fill();
  px(app, x + 44, y - 70, 4, 14, '#3a2c20');
  circle(app, x + 46, y - 74, 5, '#F2B441');
  circle(app, x + 45, y - 75, 2, '#FFF4DC');
  // 柜台前堆的货箱与麻袋
  app.fillRoundRect(x - 74, y - 28, 22, 26, 3, '#5a4534');
  px(app, x - 74, y - 16, 22, 2, '#3a2c20');
  app.fillRoundRect(x + 54, y - 22, 20, 20, 6, '#8a7a58');
  px(app, x + 58, y - 16, 12, 2, '#6b5c40');
  // 棚顶小招牌（挂个铜铃）
  px(app, x - 2, y - 104, 4, 18, '#2b2538');
  circle(app, x, y - 84, 5, '#c9a24a');
  circle(app, x - 1, y - 85, 2, '#fff0b8');
}

function drawFishStall(app, o, t) {
  const x = o.x;
  const y = o.y;
  const ctx = app.ctx;
  shadow(app, x, y + 2, 58, 12, 0.22);
  for (const dx of [-48, 46]) {
    px(app, x + dx - 3, y - 88, 6, 88, '#6b4a2e');
    px(app, x + dx - 3, y - 88, 2, 88, '#a9714b');
  }
  // 蓝白条纹布棚
  for (let i = 0; i < 6; i++) {
    px(app, x - 58 + i * 19, y - 106, 18, 20, i % 2 === 0 ? '#4f8fa0' : '#efe6d2');
  }
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#4f8fa0' : '#efe6d2';
    ctx.beginPath();
    ctx.moveTo(x - 58 + i * 19, y - 86);
    ctx.lineTo(x - 39 + i * 19, y - 86);
    ctx.lineTo(x - 48.5 + i * 19, y - 76);
    ctx.closePath();
    ctx.fill();
  }
  // 摊桌
  app.fillRoundRect(x - 46, y - 40, 92, 40, 4, '#7a5a3c');
  app.fillRoundRect(x - 46, y - 40, 92, 9, 3, '#9a744e');
  // 碎冰与鱼
  app.fillRoundRect(x - 38, y - 48, 76, 12, 4, '#d8edf2');
  for (let i = 0; i < 4; i++) {
    const fx = x - 30 + i * 18;
    const fy = y - 48 + (i % 2) * 2;
    ctx.fillStyle = i % 2 === 0 ? '#7fa8b8' : '#c9a27a';
    ctx.beginPath();
    ctx.ellipse(fx, fy, 9, 4, -0.15, 0, Math.PI * 2);
    ctx.fill();
    px(app, fx + 7, fy - 3, 4, 6, '#5a7f8c');
    circle(app, fx - 5, fy - 1, 1.2, '#2b3038');
  }
  // 挂着的鱼干
  px(app, x - 32, y - 86, 2, 14, '#6b5540');
  px(app, x - 6, y - 86, 2, 18, '#6b5540');
  ctx.fillStyle = '#b88a56';
  ctx.beginPath(); ctx.ellipse(x - 31, y - 66, 4, 9, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(x - 5, y - 62, 4, 10, 0, 0, Math.PI * 2); ctx.fill();
  // 木箱
  app.fillRoundRect(x + 36, y - 22, 18, 20, 3, '#5a4534');
  px(app, x + 36, y - 12, 18, 2, '#3a2c20');
  // 木牌
  app.fillRoundRect(x - 19, y - 96, 38, 18, 4, '#4a2f20');
  app.fillRoundRect(x - 17, y - 94, 34, 14, 3, '#d3a66c');
  pixelText(app, '河鲜', x, y - 87, 11, '#3A2A10');
}

function drawBoat(app, o, t) {
  const x = o.x;
  const y = o.y + Math.sin(t * 1.3 + o.x) * 1.6;
  const ctx = app.ctx;
  ctx.fillStyle = 'rgba(30,52,60,0.25)';
  ctx.beginPath(); ctx.ellipse(x, y + 8, 46, 9, 0, 0, Math.PI * 2); ctx.fill();
  // 乌篷
  ctx.fillStyle = '#4a3a2c';
  ctx.beginPath();
  ctx.moveTo(x - 22, y - 12);
  ctx.quadraticCurveTo(x, y - 34, x + 22, y - 12);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#6b5540';
  ctx.beginPath();
  ctx.moveTo(x - 16, y - 12);
  ctx.quadraticCurveTo(x, y - 28, x + 16, y - 12);
  ctx.closePath();
  ctx.fill();
  // 船身
  ctx.fillStyle = '#7a4c33';
  ctx.beginPath();
  ctx.moveTo(x - 46, y - 10);
  ctx.quadraticCurveTo(x - 38, y + 10, x, y + 10);
  ctx.quadraticCurveTo(x + 38, y + 10, x + 48, y - 10);
  ctx.lineTo(x + 34, y - 6);
  ctx.lineTo(x - 34, y - 6);
  ctx.closePath();
  ctx.fill();
  px(app, x - 36, y - 8, 72, 3, '#a9714b');
  ctx.strokeStyle = 'rgba(58,42,30,0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x - 30, y - 2); ctx.lineTo(x + 32, y - 2); ctx.stroke();
  // 船桨
  ctx.strokeStyle = '#c98a5c';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x + 18, y - 16); ctx.lineTo(x + 44, y + 6); ctx.stroke();
  ctx.fillStyle = '#c98a5c';
  ctx.beginPath(); ctx.ellipse(x + 46, y + 8, 6, 3, 0.7, 0, Math.PI * 2); ctx.fill();
}

function drawTree(app, o, t) {
  const x = o.x;
  const y = o.y;
  const s = o.scale || 1;
  const sway = Math.sin(t * 0.9 + x * 0.01) * 1.4;
  shadow(app, x + 3, y + 2, 20 * s, 7 * s, 0.22);
  // 树干
  px(app, x - 5 * s, y - 26 * s, 10 * s, 26 * s, '#7a4c33');
  px(app, x - 5 * s, y - 26 * s, 4 * s, 26 * s, '#a9714b');
  // 树冠（分层圆团）
  const blobs = [
    [0, -34, 30, 26, '#3f6b4f'],
    [-16, -22, 24, 20, '#3f6b4f'],
    [15, -24, 24, 20, '#3f6b4f'],
    [-5, -42, 26, 20, '#5f9c5c'],
    [9, -38, 20, 16, '#6aa36f'],
    [-12, -32, 16, 12, '#8cc084'],
    [2, -50, 14, 10, '#8cc084'],
  ];
  for (const [dx, dy, w, h, col] of blobs) {
    const ctx = app.ctx;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.ellipse(x + (dx + sway) * s, y + dy * s, (w / 2) * s, (h / 2) * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // 高光小点
  circle(app, x - 4 + sway, y - 44 * s, 3.5 * s, 'rgba(255,255,255,0.18)');
}

// ------------------------------ 自行车 / 三轮车 ---------------------------------
export function drawTricycle(app, x, y, flip, hasCargo) {
  const ctx = app.ctx;
  shadow(app, x, y, 30, 8, 0.24);
  ctx.save();
  if (flip) {
    ctx.translate(x, y);
    ctx.scale(-1, 1);
    ctx.translate(-x, -y);
  }
  // 货斗
  app.fillRoundRect(x - 28, y - 34, 38, 24, 4, '#3a5f6e');
  app.fillRoundRect(x - 25, y - 31, 32, 18, 3, '#4f8fa0');
  px(app, x - 25, y - 24, 32, 2, 'rgba(43,35,32,0.25)');
  // 车架
  px(app, x - 2, y - 22, 4, 16, '#5c3d2b');
  px(app, x + 4, y - 26, 22, 4, '#5c3d2b');
  px(app, x + 20, y - 38, 4, 16, '#5c3d2b');
  px(app, x + 14, y - 40, 16, 4, '#5c3d2b');
  // 车座
  px(app, x + 6, y - 30, 14, 5, '#3a2a1e');
  // 车轮
  for (const [wx, wy, r] of [[x + 24, y - 8, 9], [x - 22, y - 7, 8], [x + 2, y - 6, 7]]) {
    circle(app, wx, wy, r, '#2b2320');
    circle(app, wx, wy, r - 2.5, '#a9a08c');
    circle(app, wx, wy, r - 5, '#e8dcc2');
    circle(app, wx, wy, 2, '#5c3d2b');
  }
  // 货斗里的包裹
  if (hasCargo) {
    app.fillRoundRect(x - 24, y - 46, 26, 18, 3, '#d9b77a');
    px(app, x - 11, y - 46, 3, 18, '#8a5a3c');
    px(app, x - 24, y - 39, 26, 2.5, '#8a5a3c');
  }
  ctx.restore();
}

// ------------------------------ 农夫绘制 -------------------------------------
export function drawFarmer(app, x, y, dir, moving, t, riding = false, hasParcel = false) {
  const ctx = app.ctx;
  const bob = moving ? Math.abs(Math.sin(t * 10)) * 2 : 0;
  const swing = moving ? Math.sin(t * 10) * 4 : 0;
  const baseY = y - (riding ? 10 : 0);
  if (!riding) shadow(app, x, y, 13, 5, 0.25);
  // 腿
  if (!riding) {
    px(app, x - 7, baseY - 14 + bob * 0.3, 5.5, 14 - bob * 0.3 + swing * 0.4, '#3d4a5c');
    px(app, x + 1.5, baseY - 14 + bob * 0.3, 5.5, 14 - bob * 0.3 - swing * 0.4, '#3d4a5c');
    px(app, x - 8, baseY - 3, 7.5, 4, '#5c3d2b');
    px(app, x + 0.5, baseY - 3, 7.5, 4, '#5c3d2b');
  }
  // 身体
  app.fillRoundRect(x - 10, baseY - 34 - bob, 20, 22, 6, '#4f7f9a');
  app.fillRoundRect(x - 10, baseY - 34 - bob, 8, 22, 6, '#3f6c86');
  px(app, x - 10, baseY - 18 - bob, 20, 2.5, '#2f4f63');
  // 手臂
  px(app, x - 14, baseY - 32 - bob + swing * 0.5, 5, 15, '#4f7f9a');
  px(app, x + 9, baseY - 32 - bob - swing * 0.5, 5, 15, '#4f7f9a');
  circle(app, x - 11.5, baseY - 17 - bob + swing * 0.5, 2.6, '#f2c9a0');
  circle(app, x + 11.5, baseY - 17 - bob - swing * 0.5, 2.6, '#f2c9a0');
  // 头
  circle(app, x, baseY - 41 - bob, 9.5, '#f2c9a0');
  // 头发（侧面/背面）
  if (dir === 'up') circle(app, x, baseY - 43 - bob, 9, '#3a2a1e');
  else {
    px(app, x - 9, baseY - 47 - bob, 18, 4, '#3a2a1e');
    if (dir === 'left') px(app, x - 9, baseY - 46 - bob, 4, 12, '#3a2a1e');
    if (dir === 'right') px(app, x + 5, baseY - 46 - bob, 4, 12, '#3a2a1e');
  }
  // 眼睛
  if (dir === 'down') {
    circle(app, x - 3.5, baseY - 40 - bob, 1.5, '#2b2320');
    circle(app, x + 3.5, baseY - 40 - bob, 1.5, '#2b2320');
  } else if (dir === 'left') {
    circle(app, x - 5.5, baseY - 40 - bob, 1.5, '#2b2320');
  } else if (dir === 'right') {
    circle(app, x + 5.5, baseY - 40 - bob, 1.5, '#2b2320');
  }
  // 草帽
  const hatY = baseY - 48 - bob;
  app.fillRoundRect(x - 17, hatY, 34, 6, 3, '#e0a63e');
  app.fillRoundRect(x - 16, hatY - 1, 32, 4, 2, '#f2cc6b');
  app.fillRoundRect(x - 10, hatY - 11, 20, 12, 4, '#f2cc6b');
  app.fillRoundRect(x - 10, hatY - 4, 20, 3.5, 1.5, '#b9863a');
  px(app, x - 7, hatY - 9, 6, 2, 'rgba(255,255,255,0.35)');
  // 包裹
  if (hasParcel && !riding) {
    app.fillRoundRect(x + 7, baseY - 38 - bob, 13, 12, 2, '#d9b77a');
    px(app, x + 7, baseY - 33 - bob, 13, 2, '#8a5a3c');
  }
}

// ---------------------------------------------------------------------------
// 地块与作物
// ---------------------------------------------------------------------------
function drawPlot(app, plot, rect, t) {
  const ctx = app.ctx;
  const { x, y, w, h } = rect;
  const crop = plot.cropId ? CROPS[plot.cropId] : null;
  const paddy = plot.id === 3 || plot.id === 4 || plot.id === 5;
  const ready = crop ? cropIsReady(plot, crop) : false;
  // 底座
  ctx.fillStyle = 'rgba(43,35,32,0.22)';
  app.roundRectPath(x + 2, y + 5, w, h, 10);
  ctx.fill();
  app.fillRoundRect(x, y, w, h, 9, '#4f3524');
  if (paddy) {
    // 水田：浅水 + 泥埂
    app.fillRoundRect(x + 3, y + 3, w - 6, h - 6, 7, plot.watered ? '#5c8f98' : '#6f9fa4');
    app.fillRoundRect(x + 7, y + 7, w - 14, h - 14, 6, plot.watered ? '#4f8792' : '#5f969e');
    // 水光
    ctx.strokeStyle = 'rgba(255,255,255,0.32)';
    ctx.lineWidth = 1.5;
    const off = Math.sin(t * 1.2 + plot.id) * 3;
    ctx.beginPath();
    ctx.moveTo(x + 14 + off, y + 20);
    ctx.quadraticCurveTo(x + 24 + off, y + 16, x + 34 + off, y + 20);
    ctx.moveTo(x + 30 - off, y + 46);
    ctx.quadraticCurveTo(x + 40 - off, y + 42, x + 50 - off, y + 46);
    ctx.stroke();
    // 泥埂小点
    px(app, x + 5, y + 5, 4, 4, 'rgba(120,90,50,0.55)');
    px(app, x + w - 9, y + h - 9, 4, 4, 'rgba(120,90,50,0.55)');
  } else {
    app.fillRoundRect(x + 3, y + 3, w - 6, h - 6, 7, plot.watered ? '#5b4030' : '#8a5a3c');
    for (let i = 0; i < 3; i++) {
      const fy = y + 17 + i * 14;
      px(app, x + 10, fy, w - 20, 2.2, plot.watered ? 'rgba(43,35,32,0.25)' : 'rgba(43,35,32,0.18)');
      px(app, x + 10, fy - 2, w - 20, 1.6, plot.watered ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0.12)');
    }
  }
  // 水田标记
  if (paddy) {
    app.pill(x + w / 2 - 22, y + 5, 44, 15, { fill: 'rgba(20,60,70,0.62)', text: '水田', size: 10, color: '#d9f2f6' });
  }

  if (!crop) {
    // 空地标记
    const cx = x + w / 2;
    const cy = y + h / 2 - 3;
    ctx.globalAlpha = 0.55;
    circle(app, cx, cy, 12, 'rgba(30,20,12,0.35)');
    px(app, cx - 5, cy - 1.5, 10, 3, '#FFF4DC');
    px(app, cx - 1.5, cy - 5, 3, 10, '#FFF4DC');
    ctx.globalAlpha = 1;
    // 水田 / 上茬提示
    if (paddy) {
      app.pill(cx - 37, y + h - 17, 74, 14, { fill: 'rgba(16,52,62,0.66)', text: '种水稻→共生', size: 9, color: '#d9f2f6' });
    } else if (plot.lastCropId) {
      const lc = CROPS[plot.lastCropId];
      const fam = plot.lastFamily ? (FAMILY_LABEL[plot.lastFamily] || '') : '';
      const label = lc ? `上茬 ${lc.name}` : '';
      app.pill(cx - 29, y + h - 17, 58, 14, { fill: 'rgba(43,35,24,0.58)', text: label, size: 9, color: '#FFF4DC' });
    }
    return;
  }
  const stage = cropStage(plot, crop);
  const cx = x + w / 2;
  const cy = y + h / 2 - 3;
  const bounce = ready ? Math.sin(t * 3.4 + plot.id * 1.7) * 2 : 0;
  if (stage === 0) {
    drawSprite(ctx, 'sprout', cx, cy + 3, { scale: 2.1, override: { g: crop.leaf, l: '#d6eab0' } });
  } else if (stage === 1) {
    drawSprite(ctx, 'leafy', cx, cy + 2, { scale: 2.1, override: { g: crop.leaf, l: crop.leaf === '#5f9c5c' ? '#a9d08a' : '#c9e4a5' } });
  } else {
    drawSprite(ctx, `crop_${crop.id}`, cx, cy - 2 + bounce, { scale: 2.25 });
  }
  // 浇水标记
  if (plot.watered && !ready) {
    drawSprite(ctx, 'drop', x + w - 13, y + h - 30, { scale: 1.5 });
  }
  // 可收获：金色感叹气泡
  if (ready) {
    const by = y - 13 + Math.sin(t * 4 + plot.id) * 2;
    app.fillRoundRect(cx - 11, by - 11, 22, 22, 7, '#3A2A10');
    app.fillRoundRect(cx - 9, by - 9, 18, 18, 5, '#F2B441');
    app.pixel('!', cx, by + 1, { size: 18, color: '#3A2A10', align: 'center', baseline: 'middle' });
  }
  // 轮作标记（小叶子）
  if (plot.rotationBonus && !ready) {
    circle(app, x + 13, y + h - 15, 6, 'rgba(63,107,46,0.9)');
    app.text('↻', x + 13, y + h - 14, { size: 11, weight: 800, color: '#FFF4DC', align: 'center', baseline: 'middle', font: FONT_PIXEL });
  }
}

function drawPlots(app, world, state, t) {
  const unlocked = state.plots.length;
  for (const plot of state.plots) {
    drawPlot(app, plot, getPlotRect(plot.id), t);
  }
  // 扩建木牌（下一块锁住的田）
  const nextExp = app.getNextExpansion ? app.getNextExpansion() : null;
  if (nextExp && unlocked < GAME.maxPlots) {
    const rect = getPlotRect(unlocked);
    const locked = !nextExp.levelOk;
    const ctx = app.ctx;
    ctx.save();
    ctx.setLineDash([6, 5]);
    ctx.strokeStyle = locked ? 'rgba(90,58,34,0.4)' : 'rgba(255,244,220,0.85)';
    ctx.lineWidth = 2;
    app.roundRectPath(rect.x + 4, rect.y + 4, rect.w - 8, rect.h - 8, 10);
    ctx.stroke();
    ctx.restore();
    app.fillRoundRect(rect.x + 8, rect.y + 8, rect.w - 16, rect.h - 16, 8, locked ? 'rgba(58,42,30,0.22)' : 'rgba(58,42,30,0.34)');
    app.pixel(locked ? `Lv.${nextExp.level} 解锁` : '＋ 扩建', rect.cx, rect.cy - 8, { size: 16, color: locked ? 'rgba(255,244,220,0.6)' : '#FFF4DC', align: 'center', baseline: 'middle' });
    app.pixel(locked ? '继续升级' : `${nextExp.cost} 金`, rect.cx, rect.cy + 14, { size: 13, color: locked ? 'rgba(255,244,220,0.45)' : '#F2B441', align: 'center', baseline: 'middle' });
  }
}

// ---------------------------------------------------------------------------
// 世界主绘制
// ---------------------------------------------------------------------------
export function drawWorld(app, world, cam, t) {
  const ctx = app.ctx;
  const state = app.state;
  const camX = Math.round(cam.x);
  const camY = Math.round(cam.y);

  // 地面 chunk
  const c0 = Math.max(0, Math.floor(camX / (CHUNK * TS)));
  const c1 = Math.min(Math.ceil(COLS / CHUNK) - 1, Math.floor((camX + W) / (CHUNK * TS)));
  const r0 = Math.max(0, Math.floor(camY / (CHUNK * TS)));
  const r1 = Math.min(Math.ceil(ROWS / CHUNK) - 1, Math.floor((camY + H) / (CHUNK * TS)));
  for (let cy = r0; cy <= r1; cy++) {
    for (let cx = c0; cx <= c1; cx++) {
      const ch = getChunk(world, cx, cy);
      ctx.drawImage(ch.canvas, Math.round(cx * CHUNK * TS - camX), Math.round(cy * CHUNK * TS - camY));
    }
  }

  // 水面动态波光（可见水格抽样）
  const tx0 = Math.max(0, Math.floor(camX / TS));
  const tx1 = Math.min(COLS - 1, Math.floor((camX + W) / TS));
  const ty0 = Math.max(0, Math.floor(camY / TS));
  const ty1 = Math.min(ROWS - 1, Math.floor((camY + H) / TS));
  ctx.save();
  ctx.lineWidth = 1.6;
  for (let ty = ty0; ty <= ty1; ty++) {
    for (let tx = tx0; tx <= tx1; tx++) {
      if (tileType(world, tx, ty) !== TILE.WATER) continue;
      const h = hash2(tx, ty, 77);
      if (h < 0.45) continue;
      const ph = t * 1.1 + h * 9;
      const wx = tx * TS + 8 + (h * 12) - camX + Math.sin(ph) * 3;
      const wy = ty * TS + 10 + hash2(tx, ty, 79) * 14 - camY;
      ctx.strokeStyle = `rgba(255,255,255,${0.16 + 0.14 * Math.sin(ph * 1.3)})`;
      ctx.beginPath();
      ctx.moveTo(wx, wy);
      ctx.quadraticCurveTo(wx + 5, wy - 3, wx + 10, wy);
      ctx.stroke();
    }
  }
  ctx.restore();

  // 相机允许越过世界北边界时，补一段林带背景（顶部 HUD 之外也能看到绿色）
  if (camY < 0) {
    const bandH = -camY;
    const g = ctx.createLinearGradient(0, 0, 0, bandH + 16);
    g.addColorStop(0, '#6f9f66');
    g.addColorStop(1, '#86b770');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, bandH + 4);
    for (let i = 0; i < 15; i++) {
      const tx = (((i * 47 - camX * 0.5) % (W + 120)) + W + 120) % (W + 120) - 40;
      const r = 28 + (i % 3) * 9;
      const ty = bandH - 4 + (i % 3) * 3;
      ctx.fillStyle = i % 2 ? '#4f7f56' : '#58895c';
      ctx.beginPath();
      ctx.arc(tx, ty, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.beginPath();
      ctx.arc(tx - 6, ty - 8, r * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 平移至世界坐标
  ctx.save();
  ctx.translate(-camX, -camY);

  // 地面装饰（篱笆、花、石头）
  drawDecals(app, world, cam, t);

  // 田地
  drawPlots(app, world, state, t);

  // 水中荷叶/鱼影（世界坐标）
  for (const l of world.lilies) {
    const ctx2 = app.ctx;
    ctx2.fillStyle = '#4f8a5c';
    ctx2.beginPath();
    ctx2.ellipse(l.x + 1, l.y + 1.5, l.r + 1.5, l.r * 0.7 + 1.5, 0, 0, Math.PI * 2);
    ctx2.fill();
    ctx2.fillStyle = '#8cc084';
    ctx2.beginPath();
    ctx2.ellipse(l.x, l.y, l.r, l.r * 0.66, 0, 0, Math.PI * 2);
    ctx2.fill();
    ctx2.fillStyle = '#69b9c8';
    ctx2.beginPath();
    ctx2.moveTo(l.x, l.y);
    ctx2.lineTo(l.x + l.r, l.y - 1);
    ctx2.lineTo(l.x + l.r * 0.7, l.y + 3);
    ctx2.closePath();
    ctx2.fill();
  }
  // 锦鲤影子与小花
  for (let i = 0; i < 2; i++) {
    const fx = 33 * TS + Math.sin(t * 0.6 + i * 2.1) * 28 + i * 70;
    const fy = 8.5 * TS + Math.cos(t * 0.9 + i * 1.7) * 16 + (i ? 18 : -10);
    ctx.fillStyle = i === 0 ? 'rgba(184,74,50,0.35)' : 'rgba(255,244,220,0.32)';
    ctx.beginPath();
    ctx.ellipse(fx, fy, 10, 4.5, -0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  // 码头木板
  for (const [dx, dy] of [[25, 8], [26, 8], [27, 8], [28, 8], [25, 9], [26, 9], [27, 9], [28, 9]]) {
    px(app, dx * TS + 2, dy * TS + 8, TS - 4, 10, '#c98a5c');
    px(app, dx * TS + 2, dy * TS + 8, TS - 4, 2, '#e8b77f');
    px(app, dx * TS + 2, dy * TS + 17, TS - 4, 2, 'rgba(90,58,34,0.4)');
  }

  // 实体 + 玩家 Y 排序
  const player = state.player || { x: SPAWN.x, y: SPAWN.y, dir: 'down', mode: 'walk' };
  const ents = [];
  for (const o of world.objects) {
    if (o.id === 'trike' && player.mode === 'trike') continue;
    ents.push({ sortY: o.sortY, o });
  }
  // 村庄来客（行商 / 流动棋牌车 / 灰帽商人 / 讨债人）：按当天排期出现在固定落脚点
  for (const npc of getActiveNpcs(state)) {
    const spot = NPC_SPOTS[npc.spot] || NPC_SPOTS.plaza;
    ents.push({ sortY: spot.y, npc, spot });
  }
  // v2.6 河边地笼（渔网）：空位 / 泡着等明早 / 有货可收 三种状态
  for (const [nid, nspot] of Object.entries(NET_SPOTS)) {
    ents.push({ sortY: nspot.sortY ?? nspot.y, net: { id: nid, sp: nspot, entry: state.riverNets?.[nid] || null } });
  }
  // 三轮车静态停放
  ents.push({ sortY: 704, trikeParked: true });
  const moving = app.playerMoving;
  ents.push({
    sortY: player.y,
    player: true,
    draw: () => {
      if (player.mode === 'trike') {
        drawTricycle(app, player.x, player.y, player.dir === 'left', deliveryCarry(state).length > 0);
        ctx.save();
        ctx.translate(player.x, player.y);
        // 骑手（简化：画在车上）
        drawFarmer(app, 0, 0, player.dir, moving, t, true, false);
        ctx.restore();
      } else {
        drawFarmer(app, player.x, player.y, player.dir, moving, t, false, deliveryCarry(state).length > 0);
      }
    },
  });
  ents.sort((a, b) => a.sortY - b.sortY);
  for (const e of ents) {
    if (e.player) e.draw();
    else if (e.trikeParked) {
      drawTricycle(app, 384, 704, false, false);
    } else if (e.npc) {
      drawNpc(app, e.npc, e.spot, t);
    } else if (e.net) {
      drawRiverNet(app, e.net.id, e.net.sp, e.net.entry, state, t);
    } else drawObject(app, e.o, t, state);
  }

  ctx.restore();
}

function drawObject(app, o, t, state) {
  switch (o.type) {
    case 'tree': drawTree(app, o, t); break;
    case 'house': drawHouse(app, o, t); break;
    case 'workshop': drawWorkshop(app, o, t); break;
    case 'bank': drawBank(app, o, t); break;
    case 'casino': drawCasino(app, o, t); break;
    case 'delivery': drawDelivery(app, o, t); break;
    case 'shop': drawShop(app, o, t); break;
    case 'farmsign': drawFarmSign(app, o); break;
    case 'board': drawBoard(app, o); break;
    case 'gate': drawGate(app, o); break;
    case 'hill': drawHillSign(app, o); break;
    case 'wildsign': drawWildSign(app, o); break;
    case 'blackstall': drawBlackStall(app, o, t); break;
    case 'fishstall': drawFishStall(app, o, t); break;
    case 'boat': drawBoat(app, o, t); break;
    default: break;
  }
}


// ---------------------------------------------------------------------------
// v2.2 村庄来客（NPC）绘制：每种来客有自己的小招牌标签，方便一眼认出
// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// v2.6 河边地笼（渔网）绘制
// ---------------------------------------------------------------------------
function drawRiverNet(app, id, sp, entry, state, t) {
  const ctx = app.ctx;
  const x = sp.netX;
  const y = sp.netY;
  const set = !!entry;
  const ready = set && state.day >= (entry.readyDay || 0);
  const bob = Math.sin(t * 2.1 + x * 0.03) * 1.3;
  // 两根插在水里的竹竿
  px(app, x - 54, y - 14, 4, 26, '#7a5a3c');
  px(app, x + 50, y - 14, 4, 26, '#7a5a3c');
  px(app, x - 54, y - 14, 1.5, 26, '#a9714b');
  px(app, x + 50, y - 14, 1.5, 26, '#a9714b');
  // 水里的网衣（半透明网格）
  if (set) {
    ctx.fillStyle = 'rgba(22,52,64,0.26)';
    ctx.beginPath();
    ctx.moveTo(x - 52, y - 4);
    ctx.lineTo(x + 50, y - 4);
    ctx.lineTo(x + 42, y + 24 + bob);
    ctx.lineTo(x - 42, y + 24 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(232,215,176,0.36)';
    ctx.lineWidth = 1;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(x + i * 16, y - 4);
      ctx.lineTo(x + i * 14, y + 24 + bob);
      ctx.stroke();
    }
    for (let j = 0; j < 3; j++) {
      const yy = y + 2 + j * 8 + bob * (j / 3);
      ctx.beginPath();
      ctx.moveTo(x - 50 + j * 2, yy);
      ctx.lineTo(x + 48 - j * 2, yy);
      ctx.stroke();
    }
  }
  // 浮标绳
  ctx.strokeStyle = set ? '#e8d7b0' : 'rgba(232,215,176,0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x - 52, y - 6);
  ctx.quadraticCurveTo(x, y + (set ? 3 : 9) + bob, x + 50, y - 6);
  ctx.stroke();
  // 浮子（红白相间的小浮球）
  for (let i = 0; i < 5; i++) {
    const fx = x - 40 + i * 20;
    const fy = y - 6 + Math.sin((i / 4) * Math.PI) * (set ? 8 : 6) + bob;
    circle(app, fx, fy, 4.2, i % 2 === 0 ? '#e8675a' : '#FFF4DC');
    circle(app, fx - 1, fy - 1, 1.4, 'rgba(255,255,255,0.5)');
  }
  if (ready) {
    // 有货：冒泡 + 蹦跶的鱼影 + 提示 ! 小牌
    const ph = (t * 1.3 + x * 0.01) % 1;
    ctx.strokeStyle = `rgba(255,255,255,${0.5 * (1 - ph)})`;
    ctx.lineWidth = 2;
    for (let i = 0; i < 2; i++) {
      const rx = 10 + ((t * 18 + i * 14) % 26);
      ctx.beginPath(); ctx.ellipse(x - 16 + i * 30, y + 14, rx, rx * 0.35, 0, 0, Math.PI * 2); ctx.stroke();
    }
    const jump = Math.max(0, Math.sin(t * 2.4 + x * 0.05));
    const fx = x + 12;
    const fy = y + 6 - jump * 16;
    ctx.fillStyle = '#f2b441';
    ctx.beginPath(); ctx.ellipse(fx, fy, 8, 3.5, -0.4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(fx - 6, fy + 1); ctx.lineTo(fx - 12, fy - 3); ctx.lineTo(fx - 11, fy + 5); ctx.closePath(); ctx.fill();
    // 小小的提示牌
    const by = y - 44 + Math.sin(t * 4 + x) * 2;
    app.fillRoundRect(x - 10, by - 10, 20, 20, 6, '#3A2A10');
    app.fillRoundRect(x - 8, by - 8, 16, 16, 4, '#f2b441');
    pixelText(app, '!', x, by + 1, 15, '#3A2A10');
  } else if (!set) {
    // 空位：岸边叠着一卷备用网，方便一眼找到
    const bx = sp.side === 'north' ? x + 64 : x - 70;
    const by = sp.side === 'north' ? 916 : 1044;
    shadow(app, bx, by, 13, 4, 0.18);
    circle(app, bx, by - 5, 9, '#b9a37c');
    circle(app, bx, by - 6, 6, '#d9c69c');
    circle(app, bx, by - 6, 2.5, '#8a7a58');
  }
}

function drawNpcTag(app, text, x, y, bg = '#3a2a1e', fg = '#FFF4DC') {
  const w = Math.max(24, app.measurePixel(text, 12) + 14);
  app.fillRoundRect(x - w / 2, y - 12, w, 20, 9, 'rgba(43,35,24,0.35)');
  app.fillRoundRect(x - w / 2, y - 14, w, 20, 9, bg);
  app.pixel(text, x, y - 4, { size: 12, color: fg, align: 'center', baseline: 'middle' });
}

function drawNpc(app, npc, spot, t) {
  const ctx = app.ctx;
  const x = spot.x;
  const bob = Math.sin(t * 2.2 + x * 0.05) * 1.5;
  const y = spot.y + bob;
  if (npc.kind === 'merchant') {
    shadow(app, x, y + 2, 26, 8, 0.24);
    // 货担
    app.fillRoundRect(x - 38, y - 34, 20, 28, 5, '#8a5a3c');
    app.fillRoundRect(x - 36, y - 32, 16, 12, 4, '#d9b77a');
    app.fillRoundRect(x + 18, y - 34, 20, 28, 5, '#8a5a3c');
    app.fillRoundRect(x + 20, y - 32, 16, 12, 4, '#7fae6a');
    px(app, x - 18, y - 44, 36, 4, '#6b4a2e');
    // 身体 & 头
    app.fillRoundRect(x - 11, y - 32, 22, 28, 7, '#5f7fa0');
    app.fillRoundRect(x - 9, y - 30, 18, 8, 4, '#7a9cc0');
    circle(app, x, y - 38, 10, '#f1c9a5');
    // 草帽
    app.fillRoundRect(x - 17, y - 46, 34, 5, 2.5, '#d9b77a');
    app.fillRoundRect(x - 10, y - 54, 20, 10, 4, '#e8c98a');
    px(app, x - 10, y - 48, 20, 3, '#8a5a3c');
    // 脚
    px(app, x - 8, y - 5, 6, 5, '#4a3626');
    px(app, x + 2, y - 5, 6, 5, '#4a3626');
    // 拨浪鼓
    px(app, x + 14, y - 44, 2, 12, '#6b4a2e');
    circle(app, x + 20, y - 32, 4, '#e8675a');
    drawNpcTag(app, '行商', x, y - 64, '#8a5a34', '#FFF4DC');
  } else if (npc.kind === 'mobileCasino') {
    // 流动棋牌车：小车 + 遮阳棚 + 招牌
    shadow(app, x, y + 2, 46, 10, 0.24);
    app.fillRoundRect(x - 42, y - 44, 84, 38, 8, '#3a5f6e');
    app.fillRoundRect(x - 39, y - 41, 78, 32, 6, '#4f8fa0');
    app.fillRoundRect(x - 30, y - 38, 34, 16, 4, '#2b1a12');
    pixelText(app, '棋牌', x - 13, y - 29, 12, '#f2b441');
    app.fillRoundRect(x + 10, y - 36, 22, 14, 4, '#cfe6ea');
    // 遮阳棚
    for (let i = 0; i < 5; i++) px(app, x - 44 + i * 18, y - 62, 17, 9, i % 2 === 0 ? '#e8675a' : '#FFF4DC');
    app.fillRoundRect(x - 46, y - 66, 92, 5, 2.5, '#b84a32');
    px(app, x - 44, y - 62, 3, 22, '#6b4a2e');
    px(app, x + 41, y - 62, 3, 22, '#6b4a2e');
    // 轮子
    for (const wx of [x - 26, x + 24]) {
      circle(app, wx, y - 3, 9, '#2b2320');
      circle(app, wx, y - 3, 4.5, '#c9bca4');
      circle(app, wx, y - 3, 2, '#5c3d2b');
    }
    // 骰子装饰
    app.fillRoundRect(x + 28, y - 70, 16, 16, 4, '#FFFDF5');
    circle(app, x + 32, y - 66, 1.6, '#c9473a');
    circle(app, x + 40, y - 62, 1.6, '#c9473a');
    circle(app, x + 36, y - 62, 1.6, '#c9473a');
    drawNpcTag(app, '棋牌车', x, y - 86, '#b84a32', '#FFF4DC');
  } else if (npc.kind === 'blackMarket') {
    shadow(app, x, y + 2, 24, 8, 0.26);
    // 斗篷
    app.fillRoundRect(x - 13, y - 34, 26, 32, 9, '#3a3348');
    app.fillRoundRect(x - 10, y - 30, 20, 12, 5, '#4a4160');
    // 兜帽
    ctx.fillStyle = '#2b2538';
    ctx.beginPath();
    ctx.arc(x, y - 42, 13, Math.PI, Math.PI * 2);
    ctx.lineTo(x + 13, y - 34);
    ctx.lineTo(x - 13, y - 34);
    ctx.closePath();
    ctx.fill();
    // 阴影中的眼睛
    px(app, x - 6, y - 43, 4, 3, '#f2b441');
    px(app, x + 3, y - 43, 4, 3, '#f2b441');
    // 木箱
    app.fillRoundRect(x + 14, y - 20, 20, 20, 3, '#4a3a2c');
    app.fillRoundRect(x + 16, y - 18, 16, 16, 2, '#6b5540');
    px(app, x + 16, y - 11, 16, 2, '#3a2c20');
    // 小提灯
    px(app, x - 20, y - 46, 2, 14, '#3a2c20');
    circle(app, x - 19, y - 30, 5, '#f2b441');
    circle(app, x - 20, y - 31, 2, '#ffe9a8');
    drawNpcTag(app, '黑市', x, y - 62, '#3a3348', '#f2c46b');
  } else if (npc.kind === 'collector') {
    const angry = npc.overdue ? 1 : 0;
    const tap = Math.sin(t * (angry ? 9 : 4)) * (angry ? 2.5 : 1);
    shadow(app, x, y + 2, 28, 8, 0.28);
    // 壮汉身体
    app.fillRoundRect(x - 17, y - 38, 34, 34, 8, '#2f2a2a');
    app.fillRoundRect(x - 14, y - 36, 28, 10, 5, '#4a4242');
    // 头 + 红头巾
    circle(app, x, y - 46, 11, '#e8b890');
    app.fillRoundRect(x - 12, y - 55, 24, 7, 3, '#b84a32');
    px(app, x + 8, y - 56, 8, 4, '#b84a32');
    // 怒眉
    px(app, x - 7, y - 47, 5, 2, '#3a2a1e');
    px(app, x + 2, y - 47, 5, 2, '#3a2a1e');
    // 胳膊 + 木棍
    app.fillRoundRect(x - 26, y - 32, 10, 20, 4, '#e8b890');
    px(app, x - 28, y - 22, 3, 30 + tap, '#6b4a2e');
    app.fillRoundRect(x + 16, y - 32, 10, 20, 4, '#e8b890');
    // 脚
    px(app, x - 12, y - 5, 9, 5, '#1f1a1a');
    px(app, x + 3, y - 5, 9, 5, '#1f1a1a');
    if (angry) {
      const by = y - 76 + Math.sin(t * 5) * 2;
      app.fillRoundRect(x - 11, by - 11, 22, 22, 7, '#3A2A10');
      app.fillRoundRect(x - 9, by - 9, 18, 18, 5, '#e8675a');
      app.pixel('!', x, by + 1, { size: 18, color: '#FFF4DC', align: 'center', baseline: 'middle' });
    }
    drawNpcTag(app, '讨债人', x, y - (angry ? 96 : 68), angry ? '#9c3a28' : '#4a3a34', '#FFF4DC');
  }
}

function drawDecals(app, world, cam, t) {
  const ctx = app.ctx;
  // 篱笆（田块四周）
  for (const f of world.fences) {
    if (f.x < cam.x - 40 || f.x > cam.x + W + 40 || f.y < cam.y - 40 || f.y > cam.y + H + 40) continue;
    if (f.dir === 'v') {
      px(app, f.x - 3, f.y - 18, 6, 20, '#7a4c33');
      px(app, f.x - 3, f.y - 18, 2, 20, '#c98a5c');
      px(app, f.x - 5, f.y - 20, 10, 4, '#d9a36f');
      px(app, f.x - 3, f.y - 12, 6, 2, '#8a5a3c');
    } else {
      px(app, f.x - 2, f.y - 12, 4, 14, '#7a4c33');
      px(app, f.x - 2, f.y - 12, 1.5, 14, '#c98a5c');
      px(app, f.x - 16, f.y - 8, 32, 3, '#a9714b');
      px(app, f.x - 16, f.y - 8, 32, 1.2, '#d9a36f');
      px(app, f.x - 16, f.y - 2, 32, 2.5, '#8a5a3c');
    }
  }
  // 花/草/石
  for (const d of world.decals) {
    if (d.x < cam.x - 20 || d.x > cam.x + W + 20 || d.y < cam.y - 20 || d.y > cam.y + H + 20) continue;
    if (d.kind === 'grass') {
      ctx.strokeStyle = 'rgba(63,107,79,0.5)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(d.x - 3, d.y); ctx.lineTo(d.x - 4, d.y - 5);
      ctx.moveTo(d.x, d.y); ctx.lineTo(d.x, d.y - 6);
      ctx.moveTo(d.x + 3, d.y); ctx.lineTo(d.x + 4, d.y - 5);
      ctx.stroke();
    } else if (d.kind === 'flower') {
      const col = ['#fff4dc', '#F2B441', '#f0a8b8'][d.c % 3];
      circle(app, d.x, d.y, 3, col);
      circle(app, d.x, d.y, 1.2, '#c98f24');
    } else {
      circle(app, d.x, d.y, 5, '#9a8a72');
      circle(app, d.x - 1, d.y - 2, 3, '#c9bca4');
    }
  }
  // 菜地提示小牌：池塘栈道边的小木桩
  // 无
}
