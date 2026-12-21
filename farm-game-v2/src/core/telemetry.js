// ---------------------------------------------------------------------------
// 玩家数据埋点（v2.9 用户数据 / 运营分析）
// 匿名、轻量、零依赖：只记录游戏行为事件与存档快照，不含任何个人信息。
//   · 静态托管（GitHub Pages）：本地排队，POST /api/telemetry 失败时静默降级，不影响游戏
//   · 参考后端（content_server）：写入 data/telemetry/，后台「玩家数据 / 仪表盘」可查看
// 隐私：deviceId 是浏览器随机生成的 UUID，仅用于区分设备；可在浏览器清 localStorage 重置。
// ---------------------------------------------------------------------------

export const DEVICE_KEY = 'xiqiao_farm_device_v1';
export const QUEUE_KEY = 'xiqiao_farm_telemetry_queue_v1';
export const MAX_QUEUE = 120;

let deviceId = null;
let endpoint = null;
let disabled = false;
let queue = [];
let snapshot = null;
let flushTimer = null;
let sending = false;
let listenersBound = false;

function storageGet(key) {
  try { return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null; } catch { return null; }
}
function storageSet(key, val) {
  try { if (typeof localStorage !== 'undefined') localStorage.setItem(key, val); } catch { /* ignore */ }
}
function storageRemove(key) {
  try { if (typeof localStorage !== 'undefined') localStorage.removeItem(key); } catch { /* ignore */ }
}

function randomId() {
  try {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  } catch { /* ignore */ }
  return 'd-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

export function getDeviceId() {
  if (deviceId) return deviceId;
  let id = storageGet(DEVICE_KEY);
  if (!id || typeof id !== 'string' || id.length > 80) {
    id = randomId();
    storageSet(DEVICE_KEY, id);
  }
  deviceId = id;
  return id;
}

function loadQueue() {
  try {
    const raw = storageGet(QUEUE_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    if (Array.isArray(arr)) queue = arr.slice(-MAX_QUEUE);
  } catch { queue = []; }
}
function saveQueue() {
  if (queue.length > MAX_QUEUE) queue = queue.slice(-MAX_QUEUE);
  if (queue.length) storageSet(QUEUE_KEY, JSON.stringify(queue));
  else storageRemove(QUEUE_KEY);
}

/** 初始化：endpoint 为 null/'' 时只做本地记录（不发送）；preview 模式下调用方不要 init */
export function initTelemetry(opts = {}) {
  endpoint = opts.endpoint || null;
  disabled = opts.disabled === true;
  loadQueue();
  getDeviceId();
  if (!listenersBound && typeof window !== 'undefined' && window.addEventListener) {
    listenersBound = true;
    const flushOnLeave = () => { flushTelemetry(true); };
    window.addEventListener('pagehide', flushOnLeave);
    window.addEventListener('visibilitychange', () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') flushOnLeave();
    });
  }
  return { deviceId: getDeviceId(), endpoint };
}

/** 记录一个行为事件（props 只放原始值，避免大对象） */
export function track(event, props = {}) {
  if (!event) return;
  const clean = { event: String(event), t: Date.now() };
  if (props && typeof props === 'object') {
    const p = {};
    for (const [k, v] of Object.entries(props)) {
      if (v === undefined || v === null) continue;
      if (typeof v === 'number' || typeof v === 'boolean' || typeof v === 'string') p[k] = typeof v === 'string' ? v.slice(0, 200) : v;
      else if (Array.isArray(v)) p[k] = v.slice(0, 20).map((x) => (typeof x === 'string' ? x.slice(0, 60) : x));
      else if (typeof v === 'object') {
        try { p[k] = JSON.parse(JSON.stringify(v)); } catch { /* ignore */ }
      }
    }
    clean.props = p;
  }
  queue.push(clean);
  saveQueue();
  scheduleFlush();
}

/** 记录玩家存档快照（只提取展示/分析所需字段） */
export function updateSnapshot(state) {
  if (!state || typeof state !== 'object') return;
  const stats = state.stats || {};
  snapshot = {
    mode: state.mode || 'challenge',
    day: Number(state.day) || 1,
    level: Number(state.level) || 1,
    xp: Number(state.xp) || 0,
    coins: Number(state.coins) || 0,
    estatePts: Number(state.estate?.pts) || 0,
    plots: Array.isArray(state.plots) ? state.plots.length : 0,
    tools: Object.entries(state.tools || {}).filter(([, v]) => v).map(([k]) => k),
    vehicles: Array.isArray(state.vehicles?.owned) ? state.vehicles.owned.slice() : [],
    stats: {
      harvests: Number(stats.harvests) || 0,
      ordersDone: Number(stats.ordersDone) || 0,
      fishCaught: Number(stats.fishCaught) || 0,
      expeditions: Number(stats.expeditions) || 0,
      deliveries: Number(stats.deliveries) || 0,
      daysPlayed: Number(stats.daysPlayed) || 1,
      coinsEarned: Number(stats.coinsEarned) || 0,
    },
    savedAt: Date.now(),
  };
}

function scheduleFlush() {
  if (!endpoint || disabled || flushTimer) return;
  flushTimer = setTimeout(() => { flushTimer = null; flushTelemetry(false); }, 900);
}

/**
 * 发送排队事件 + 最新快照。
 * useBeacon=true 用于 pagehide，优先 navigator.sendBeacon。
 * 返回 Promise<boolean>（是否发送成功）。
 */
export function flushTelemetry(useBeacon = false) {
  if (!endpoint || disabled) return Promise.resolve(false);
  if (sending) return Promise.resolve(false);
  if (!queue.length && !snapshot) return Promise.resolve(false);
  const body = JSON.stringify({
    deviceId: getDeviceId(),
    events: queue.slice(-40),
    snapshot,
  });
  const sentCount = Math.min(queue.length, 40);
  sending = true;
  const done = (ok, permanent = false) => {
    sending = false;
    if (ok) {
      queue = queue.slice(sentCount);
      saveQueue();
      snapshot = null;
    } else if (permanent) {
      // 静态托管 / 接口不存在：本次会话不再尝试，避免刷请求
      disabled = true;
    }
    return ok;
  };
  try {
    if (useBeacon && typeof navigator !== 'undefined' && navigator.sendBeacon) {
      const blob = new Blob([body], { type: 'application/json' });
      const ok = navigator.sendBeacon(endpoint, blob);
      if (ok) { queue = queue.slice(sentCount); saveQueue(); snapshot = null; }
      sending = false;
      return Promise.resolve(!!ok);
    }
    if (typeof fetch !== 'function') { sending = false; return Promise.resolve(false); }
    return fetch(endpoint, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true,
    }).then((res) => {
      if (res.status === 404 || res.status === 405 || res.status === 501) return done(false, true);
      return done(res.ok);
    }).catch(() => done(false));
  } catch {
    sending = false;
    return Promise.resolve(false);
  }
}

/** 测试/调试用：重置模块状态 */
export function __resetTelemetryForTest() {
  deviceId = null; endpoint = null; disabled = false; queue = []; snapshot = null;
  if (flushTimer) { clearTimeout(flushTimer); flushTimer = null; }
  sending = false; listenersBound = false;
}

export function getTelemetryState() {
  return { deviceId: getDeviceId(), endpoint, disabled, queueLength: queue.length, hasSnapshot: !!snapshot };
}
