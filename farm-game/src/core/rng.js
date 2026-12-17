// 可复现随机数：订单/天气用日期种子；玩法用普通随机。

export function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 创建 RNG。seed 为 number（可复现）；不传则用随机种子。
 * 返回：next()、int(min,max)、chance(p)、pick(arr)、weighted(items, weightFn)
 */
export function createRng(seed) {
  const numeric =
    typeof seed === 'number'
      ? seed >>> 0
      : typeof seed === 'string'
        ? hashString(seed)
        : (Math.random() * 0xffffffff) >>> 0;
  const next = mulberry32(numeric);
  return {
    seed: numeric,
    next,
    int(min, max) {
      if (max <= min) return min;
      return Math.floor(next() * (max - min + 1)) + min;
    },
    chance(p) {
      return next() < p;
    },
    pick(arr) {
      return arr[Math.floor(next() * arr.length)];
    },
    weighted(items, weightFn) {
      let total = 0;
      for (const it of items) total += Math.max(0, weightFn(it));
      if (total <= 0) return items[0];
      let roll = next() * total;
      for (const it of items) {
        roll -= Math.max(0, weightFn(it));
        if (roll <= 0) return it;
      }
      return items[items.length - 1];
    },
    /** 返回命中下标，用于转盘等需要索引的场景 */
    weightedIndex(weights) {
      let total = 0;
      for (const w of weights) total += Math.max(0, w);
      let roll = next() * total;
      for (let i = 0; i < weights.length; i++) {
        roll -= Math.max(0, weights[i]);
        if (roll <= 0) return i;
      }
      return weights.length - 1;
    },
  };
}
