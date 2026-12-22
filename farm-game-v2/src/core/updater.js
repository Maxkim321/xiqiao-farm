// ---------------------------------------------------------------------------
// 热更新 / 强制更新（v2.11）
// 启动时检查 version.json：有新版 → 全屏进度条下载 bundle → 校验 sha256 → 交给原生壳安装 → 重启。
// 本文件是纯逻辑（不碰 DOM），浏览器与 Node 测试均可直接导入。
//
// version.json 约定（deploy.yml 生成）：
//   { "version": "2.11.0", "bundleUrl": "https://.../bundle-2.11.0.zip", "sha256": "..." }
//
// 原生壳（android/ 壳工程）提供的桥接（window.XiqiaoUpdater）：
//   beginBundle(version, sha256, byteLength)   // 开始接收更新包
//   appendBundle(base64Chunk)                  // 分块追加（避免一次性传几 MB 字符串）
//   finishBundle() -> JSON 字符串 {"ok":true} | {"ok":false,"error":"..."}  // 校验 sha256 + 解压 + 切换资源
//   restart()                                  // 重新加载 WebView（切到新资源）
// 兼容其它桥接：XiqiaoUpdater.applyBundle(base64, version, sha256)、
//   Capacitor.Plugins.XiqiaoUpdater.applyBundle({base64,version,sha256})、AndroidUpdater.applyBundle(...)、
//   Capacitor.Plugins.CapacitorUpdater（@capgo/capacitor-updater）。
//
// 纯 Web（GitHub Pages）：页面文件本身就是最新版；若仍检测到新版只可能是旧缓存 → 用 ?v=版本 刷新一次。
// ---------------------------------------------------------------------------

/** 比较两个语义化版本号：a > b 返回 1，a < b 返回 -1，相等返回 0 */
export function compareVersions(a, b) {
  const norm = (v) => String(v || '0').trim().replace(/^[^\d]+/, '');
  const pa = norm(a).split('.').map((x) => parseInt(x, 10) || 0);
  const pb = norm(b).split('.').map((x) => parseInt(x, 10) || 0);
  const n = Math.max(pa.length, pb.length);
  for (let i = 0; i < n; i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d !== 0) return d > 0 ? 1 : -1;
  }
  return 0;
}

/** 默认 manifest 地址：APK 内（本地资源域）指向线上；其它情况用同目录 version.json */
export function defaultManifestUrl(loc = typeof location !== 'undefined' ? location : null) {
  if (loc?.hostname === 'appassets.androidplatform.net') return 'https://maxkim321.github.io/xiqiao-farm/version.json';
  return './version.json';
}

/** 是否本地/离线调试环境（不做启动更新检查，除非显式 ?update=on） */
export function isLocalLocation(loc = typeof location !== 'undefined' ? location : null) {
  if (!loc) return true;
  const host = loc.hostname || '';
  if (host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]') return true;
  if (loc.protocol === 'file:' || loc.protocol === 'blob:' || loc.protocol === 'data:') return true;
  return false;
}

/** 拉取 version.json（带超时；失败不抛错，返回 { ok:false, error }） */
export async function fetchManifest(url, opts = {}) {
  const { timeoutMs = 2500, fetchImpl = typeof fetch === 'function' ? fetch : null } = opts;
  if (!fetchImpl) return { ok: false, error: 'no fetch' };
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
  try {
    const isLocal = /^(blob:|data:)/.test(url);
    const reqUrl = isLocal ? url : `${url}${url.includes('?') ? '&' : '?'}t=${Date.now()}`;
    const res = await fetchImpl(reqUrl, { cache: 'no-store', signal: ctrl ? ctrl.signal : undefined });
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
    const data = await res.json();
    if (!data || typeof data.version !== 'string' || !data.version.trim()) {
      return { ok: false, error: 'invalid manifest' };
    }
    return {
      ok: true,
      manifest: {
        version: data.version.trim(),
        bundleUrl: typeof data.bundleUrl === 'string' ? data.bundleUrl : null,
        sha256: typeof data.sha256 === 'string' ? data.sha256 : null,
      },
    };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** 检查是否有新版：{ updateAvailable, manifest?, error? } */
export async function checkForUpdate(opts = {}) {
  const { manifestUrl, currentVersion, timeoutMs = 2500, fetchImpl } = opts;
  if (!manifestUrl) return { updateAvailable: false, error: 'no manifestUrl' };
  const r = await fetchManifest(manifestUrl, { timeoutMs, fetchImpl });
  if (!r.ok) return { updateAvailable: false, error: r.error };
  const updateAvailable = compareVersions(r.manifest.version, currentVersion) > 0;
  return { updateAvailable, manifest: r.manifest };
}

export function bytesToHex(buf) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < b.length; i++) s += b[i].toString(16).padStart(2, '0');
  return s;
}

export async function sha256Hex(buf) {
  const subtle = typeof crypto !== 'undefined' && crypto.subtle;
  if (!subtle) return null;
  const data = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const digest = await subtle.digest('SHA-256', data);
  return bytesToHex(digest);
}

/** ArrayBuffer 或 Uint8Array 视图 → base64（兼容 subarray 视图的 byteOffset） */
export function arrayBufferToBase64(input) {
  const bytes = input instanceof Uint8Array
    ? input
    : (ArrayBuffer.isView(input) ? new Uint8Array(input.buffer, input.byteOffset, input.byteLength) : new Uint8Array(input));
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  if (typeof btoa === 'function') return btoa(binary);
  return Buffer.from(binary, 'binary').toString('base64');
}

/**
 * 下载更新包，边下边回报进度：onProgress({ loaded, total, ratio })
 * total 未知时 total=0、ratio=-1（不确定进度）。提供 sha256 时下载后校验，不匹配抛错。
 */
export async function downloadBundle(url, opts = {}) {
  const {
    sha256 = null, onProgress = null, onVerify = null, timeoutMs = 180000,
    fetchImpl = typeof fetch === 'function' ? fetch : null,
  } = opts;
  if (!fetchImpl) throw new Error('no fetch');
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
  try {
    const res = await fetchImpl(url, { cache: 'no-store', signal: ctrl ? ctrl.signal : undefined });
    if (!res.ok) throw new Error(`下载更新包失败（HTTP ${res.status}）`);
    const total = Number(res.headers?.get?.('content-length') || 0) || 0;
    const chunks = [];
    let loaded = 0;
    let lastReport = 0;
    const report = (force = false) => {
      if (!onProgress) return;
      const now = Date.now();
      if (!force && now - lastReport < 80) return;
      lastReport = now;
      const ratio = total > 0 ? Math.min(1, loaded / total) : -1;
      onProgress({ loaded, total, ratio });
    };
    if (res.body && typeof res.body.getReader === 'function') {
      const reader = res.body.getReader();
      report(true);
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          loaded += value.byteLength || value.length || 0;
          report();
        }
      }
    } else {
      const ab = await res.arrayBuffer();
      chunks.push(new Uint8Array(ab));
      loaded = ab.byteLength;
    }
    report(true);
    const out = new Uint8Array(loaded);
    let off = 0;
    for (const c of chunks) { out.set(c, off); off += c.length; }
    if (sha256) {
      if (onVerify) onVerify();
      const got = await sha256Hex(out);
      if (got && got.toLowerCase() !== String(sha256).toLowerCase()) {
        throw new Error('更新包校验失败（sha256 不匹配）');
      }
    }
    return out.buffer;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** 探测原生壳提供的热更新桥接 */
export function detectUpdateBridge(win = typeof window !== 'undefined' ? window : globalThis) {
  try {
    if (win?.XiqiaoUpdater && (typeof win.XiqiaoUpdater.beginBundle === 'function' || typeof win.XiqiaoUpdater.applyBundle === 'function')) {
      return { type: 'xiqiao', bridge: win.XiqiaoUpdater };
    }
    const plugins = win?.Capacitor?.Plugins;
    if (plugins?.XiqiaoUpdater && typeof plugins.XiqiaoUpdater.applyBundle === 'function') {
      return { type: 'capacitor-xiqiao', bridge: plugins.XiqiaoUpdater };
    }
    if (win?.AndroidUpdater && typeof win.AndroidUpdater.applyBundle === 'function') {
      return { type: 'android', bridge: win.AndroidUpdater };
    }
    if (plugins?.CapacitorUpdater && typeof plugins.CapacitorUpdater.download === 'function') {
      return { type: 'capgo', bridge: plugins.CapacitorUpdater };
    }
  } catch { /* ignore */ }
  return { type: 'none', bridge: null };
}

function parseBridgeResult(r) {
  if (r == null) return { ok: true };
  if (typeof r === 'string') {
    try {
      const j = JSON.parse(r);
      if (j && typeof j === 'object') return { ok: j.ok !== false, error: j.error || '' };
    } catch { /* 非 JSON 字符串按成功处理 */ }
    return { ok: true };
  }
  if (typeof r === 'object') return { ok: r.ok !== false, error: r.error || '' };
  return { ok: true };
}

async function restartBridge(bridge, loc) {
  try {
    if (bridge && typeof bridge.reload === 'function') { await bridge.reload(); return; }
    if (bridge && typeof bridge.restart === 'function') { await bridge.restart(); return; }
  } catch { /* ignore */ }
  if (loc && typeof loc.reload === 'function') loc.reload();
}

/** 调用原生桥接应用更新（传入 zip 字节）；分块桥接会回报安装进度 onProgress({phase,loaded,total,ratio}) */
export async function applyBundle(bridgeInfo, arrayBuffer, manifest, opts = {}) {
  const { type, bridge } = bridgeInfo || {};
  const { onProgress = null, loc = typeof location !== 'undefined' ? location : null } = opts;
  if (!bridge || type === 'none') return { ok: false, error: 'no native bridge' };
  const version = manifest?.version || '';
  const sha256 = manifest?.sha256 || '';
  try {
    if (type === 'capgo') {
      // capgo 自己下载与解压；这里只负责触发
      const dl = await bridge.download({ url: manifest.bundleUrl, version });
      const id = (dl && (dl.id || dl.version)) || version;
      if (typeof bridge.set === 'function') await bridge.set({ id });
      await restartBridge(bridge, loc);
      return { ok: true };
    }
    // 分块桥接（android/ 壳工程）：begin → append × N → finish
    if (typeof bridge.beginBundle === 'function' && typeof bridge.appendBundle === 'function' && typeof bridge.finishBundle === 'function') {
      const bytes = arrayBuffer instanceof Uint8Array ? arrayBuffer : new Uint8Array(arrayBuffer);
      const total = bytes.length;
      const begin = parseBridgeResult(bridge.beginBundle(version, sha256, total));
      if (!begin.ok) return { ok: false, error: begin.error || 'beginBundle failed' };
      const chunk = 384 * 1024;
      let off = 0;
      let lastReport = 0;
      while (off < total) {
        const end = Math.min(total, off + chunk);
        const res = parseBridgeResult(bridge.appendBundle(arrayBufferToBase64(bytes.subarray(off, end))));
        if (!res.ok) return { ok: false, error: res.error || 'appendBundle failed' };
        off = end;
        const now = Date.now();
        if (onProgress && (now - lastReport >= 80 || off >= total)) {
          lastReport = now;
          onProgress({ phase: 'install', loaded: off, total, ratio: total > 0 ? off / total : 1 });
        }
      }
      const fin = parseBridgeResult(bridge.finishBundle());
      if (!fin.ok) return { ok: false, error: fin.error || 'finishBundle failed' };
      await restartBridge(bridge, loc);
      return { ok: true };
    }
    const base64 = arrayBufferToBase64(arrayBuffer);
    if (type === 'xiqiao' || type === 'android') {
      const res = parseBridgeResult(await bridge.applyBundle(base64, version, sha256));
      if (!res.ok) return { ok: false, error: res.error || 'apply failed' };
      await restartBridge(bridge, loc);
      return { ok: true };
    }
    if (type === 'capacitor-xiqiao') {
      const res = parseBridgeResult(await bridge.applyBundle({ base64, version, sha256 }));
      if (!res.ok) return { ok: false, error: res.error || 'apply failed' };
      await restartBridge(bridge, loc);
      return { ok: true };
    }
    return { ok: false, error: `unknown bridge type: ${type}` };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
}

/**
 * 启动时的强制更新流程（检查 → 下载 → 校验 → 安装 → 重启）。
 * 返回 { status, manifest?, error? }：
 *   none        没有新版 / 检查失败或超时 → 正常启动（离线也能玩）
 *   reloading   纯 Web 旧缓存：已触发 ?v=版本 刷新（页面即将跳转）
 *   stale       纯 Web 已带 ?v= 刷新过一次仍是旧版（防死循环）→ 正常启动
 *   applied     原生壳已安装并重启
 *   unsupported APK 内没有原生桥接，无法在线更新（调用方提示重装 APK）
 *   error       下载 / 校验 / 安装失败（调用方显示重试）
 */
export async function performUpdate(opts = {}) {
  const {
    manifestUrl, currentVersion, appBaseUrl = './',
    win = typeof window !== 'undefined' ? window : globalThis,
    loc = typeof location !== 'undefined' ? location : null,
    fetchImpl = typeof fetch === 'function' ? fetch : null,
    timeoutMs = 2500, downloadTimeoutMs = 180000,
    onUpdateFound = null, onStatus = null, onProgress = null,
  } = opts;
  if (!manifestUrl || !currentVersion || !fetchImpl) return { status: 'none' };
  const chk = await checkForUpdate({ manifestUrl, currentVersion, timeoutMs, fetchImpl });
  if (!chk.updateAvailable) return { status: 'none', error: chk.error };
  const manifest = chk.manifest;
  if (onUpdateFound) onUpdateFound(manifest);

  const isApk = loc?.hostname === 'appassets.androidplatform.net';

  // 纯 Web：页面本身就是最新版，检测到新版只可能是页面被缓存 → 用 ?v= 刷新一次
  if (!isApk) {
    try {
      const href = loc?.href || '';
      const u = new URL(href, 'https://placeholder.local');
      if (u.searchParams.get('v') === manifest.version) return { status: 'stale', manifest };
      if (onStatus) onStatus(`正在刷新到 v${manifest.version}…`);
      if (loc && typeof loc.replace === 'function') {
        const next = new URL(href);
        next.searchParams.set('v', manifest.version);
        loc.replace(next.toString());
        return { status: 'reloading', manifest };
      }
    } catch { /* ignore */ }
    return { status: 'none', manifest };
  }

  // APK 内：没有原生桥接就无法替换安装包内资源，交由调用方提示重装
  const bridgeInfo = detectUpdateBridge(win);
  if (bridgeInfo.type === 'none') return { status: 'unsupported', manifest };

  try {
    if (onStatus) onStatus('正在下载更新包…');
    if (bridgeInfo.type === 'capgo') {
      if (onStatus) onStatus('正在下载并安装更新…');
      const r = await applyBundle(bridgeInfo, null, manifest, { loc });
      if (!r.ok) throw new Error(r.error || 'apply failed');
      return { status: 'applied', manifest };
    }
    const base = new URL(appBaseUrl, loc?.href || 'https://placeholder.local');
    const bundleUrl = new URL(manifest.bundleUrl || `bundle-${manifest.version}.zip`, base).toString();
    const buf = await downloadBundle(bundleUrl, {
      sha256: manifest.sha256, fetchImpl, timeoutMs: downloadTimeoutMs,
      onProgress: (p) => { if (onProgress) onProgress(p); },
      onVerify: () => { if (onStatus) onStatus('正在校验更新包…'); },
    });
    if (onStatus) onStatus('正在安装更新…');
    if (onProgress) onProgress({ loaded: buf.byteLength, total: buf.byteLength, ratio: 1 });
    const r = await applyBundle(bridgeInfo, buf, manifest, { onProgress, loc });
    if (!r.ok) throw new Error(r.error || 'apply failed');
    return { status: 'applied', manifest };
  } catch (e) {
    return { status: 'error', manifest, error: String((e && e.message) || e) };
  }
}
