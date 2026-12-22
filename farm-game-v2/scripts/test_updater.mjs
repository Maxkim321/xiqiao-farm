// v2.11 强制更新 / 热更新测试：node scripts/test_updater.mjs
import { createHash } from 'node:crypto';
import {
  compareVersions, fetchManifest, checkForUpdate, downloadBundle, performUpdate,
  detectUpdateBridge, applyBundle, defaultManifestUrl, isLocalLocation,
  arrayBufferToBase64, sha256Hex, bytesToHex,
} from '../src/core/updater.js';

let passed = 0;
let failed = 0;
function assert(cond, msg) {
  if (cond) passed += 1;
  else { failed += 1; console.error('  ✗ FAIL:', msg); }
}
function eq(a, b, msg) {
  assert(a === b, `${msg} (got ${JSON.stringify(a)}, want ${JSON.stringify(b)})`);
}

// 可控的 fetch 替身
function makeFetch(routes) {
  const calls = [];
  const fn = async (url, opts = {}) => {
    calls.push({ url: String(url), opts });
    const path = String(url).split('?')[0];
    const route = routes[path] || routes[String(url)];
    if (!route) return { ok: false, status: 404, headers: { get: () => null }, json: async () => ({}), arrayBuffer: async () => new ArrayBuffer(0) };
    if (route.throw) throw new Error(route.throw);
    const body = route.body instanceof Uint8Array ? route.body : new TextEncoder().encode(typeof route.body === 'string' ? route.body : JSON.stringify(route.body ?? {}));
    return {
      ok: route.status ? route.status < 400 : true,
      status: route.status || 200,
      headers: { get: (k) => (k.toLowerCase() === 'content-length' ? String(route.contentLength ?? body.byteLength) : null) },
      json: async () => JSON.parse(new TextDecoder().decode(body)),
      arrayBuffer: async () => body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength),
      body: null,
    };
  };
  fn.calls = calls;
  return fn;
}

function sha256(bytes) { return createHash('sha256').update(Buffer.from(bytes)).digest('hex'); }

// ---------- compareVersions ----------
eq(compareVersions('2.11.0', '2.10.0'), 1, '2.11.0 > 2.10.0');
eq(compareVersions('2.10.0', '2.10.0'), 0, '2.10.0 == 2.10.0');
eq(compareVersions('2.9.0', '2.10.0'), -1, '2.9.0 < 2.10.0 (numeric not lexical)');
eq(compareVersions('3.0.0', '2.99.99'), 1, '3.0.0 > 2.99.99');
eq(compareVersions('2.10', '2.10.0'), 0, '2.10 == 2.10.0');
eq(compareVersions('', '2.0.0'), -1, 'empty < 2.0.0');
eq(compareVersions('v2.11.0', '2.11.0'), 0, 'leading v tolerated');

// ---------- fetchManifest / checkForUpdate ----------
{
  const f = makeFetch({ '/version.json': { body: { version: '2.11.0', bundleUrl: 'https://x/b.zip', sha256: 'abc' } } });
  const r = await fetchManifest('/version.json', { fetchImpl: f });
  assert(r.ok && r.manifest.version === '2.11.0' && r.manifest.sha256 === 'abc', 'fetchManifest ok');
  assert(f.calls[0].url.includes('t='), 'fetchManifest cache-busts with t=');
  assert(f.calls[0].opts.cache === 'no-store', 'fetchManifest no-store');
  const blobUrl = 'blob:abc';
  await fetchManifest(blobUrl, { fetchImpl: makeFetch({ [blobUrl]: { body: { version: '2.12.0' } } }) });
  assert(!f.calls.some((c) => c.url.includes('blob:abc?t=')), 'blob: url not cache-busted');
}
{
  const f = makeFetch({ '/version.json': { body: { version: '2.10.0' } } });
  const c = await checkForUpdate({ manifestUrl: '/version.json', currentVersion: '2.10.0', fetchImpl: f });
  assert(c.updateAvailable === false && c.manifest.version === '2.10.0', 'same version → no update');
}
{
  const f = makeFetch({ '/version.json': { body: { version: '2.12.0' } } });
  const c = await checkForUpdate({ manifestUrl: '/version.json', currentVersion: '2.11.0', fetchImpl: f });
  assert(c.updateAvailable === true, 'newer remote → update available');
}
{
  const f = makeFetch({ '/version.json': { body: { version: '2.9.0' } } });
  const c = await checkForUpdate({ manifestUrl: '/version.json', currentVersion: '2.11.0', fetchImpl: f });
  assert(c.updateAvailable === false, 'older remote → no downgrade');
}
{
  const f = makeFetch({ '/version.json': { body: { version: '' } } });
  const c = await checkForUpdate({ manifestUrl: '/version.json', currentVersion: '2.11.0', fetchImpl: f });
  assert(c.updateAvailable === false && c.error === 'invalid manifest', 'invalid manifest reported, no throw');
}
{
  const f = makeFetch({});
  const c = await checkForUpdate({ manifestUrl: '/version.json', currentVersion: '2.11.0', fetchImpl: f });
  assert(c.updateAvailable === false && c.error === 'HTTP 404', '404 → no update + error');
}
{
  const f = makeFetch({ '/version.json': { throw: 'network down' } });
  const c = await checkForUpdate({ manifestUrl: '/version.json', currentVersion: '2.11.0', fetchImpl: f });
  assert(c.updateAvailable === false && /network down/.test(c.error), 'network error swallowed');
}

// ---------- downloadBundle ----------
{
  const payload = new Uint8Array(1000);
  for (let i = 0; i < payload.length; i++) payload[i] = i % 251;
  const hash = sha256(payload);
  const f = makeFetch({ '/bundle.zip': { body: payload } });
  const prog = [];
  const buf = await downloadBundle('/bundle.zip', { sha256: hash, fetchImpl: f, onProgress: (p) => prog.push(p) });
  eq(buf.byteLength, 1000, 'downloadBundle returns full bytes');
  assert(prog.length >= 1 && prog[prog.length - 1].ratio === 1, 'downloadBundle reports final ratio 1');
  assert(prog[prog.length - 1].loaded === 1000 && prog[prog.length - 1].total === 1000, 'downloadBundle final bytes');
}
{
  const payload = new Uint8Array(10);
  const f = makeFetch({ '/bundle.zip': { body: payload } });
  let threw = '';
  try { await downloadBundle('/bundle.zip', { sha256: 'deadbeef', fetchImpl: f }); } catch (e) { threw = e.message; }
  assert(/校验失败/.test(threw), 'sha256 mismatch throws');
}
{
  const f = makeFetch({ '/bundle.zip': { body: new Uint8Array(5) } });
  const prog = [];
  await downloadBundle('/bundle.zip', { fetchImpl: f, onProgress: (p) => prog.push(p) });
  assert(prog.length === 1 && prog[0].ratio === 1, 'no sha → no verify, progress fine');
}
{
  const f = makeFetch({ '/bundle.zip': { status: 500, body: 'x' } });
  let threw = '';
  try { await downloadBundle('/bundle.zip', { fetchImpl: f }); } catch (e) { threw = e.message; }
  assert(/HTTP 500/.test(threw), 'HTTP error throws');
}

// ---------- base64 / sha256 ----------
{
  const bytes = new Uint8Array([0, 1, 2, 253, 254, 255, 65, 66]);
  const b64 = arrayBufferToBase64(bytes);
  eq(Buffer.from(b64, 'base64').toString('hex'), Buffer.from(bytes).toString('hex'), 'arrayBufferToBase64 roundtrip');
  const view = bytes.subarray(2, 5);
  eq(Buffer.from(arrayBufferToBase64(view), 'base64').toString('hex'), '02fdfe', 'arrayBufferToBase64 respects byteOffset');
  eq(bytesToHex(new Uint8Array([0, 15, 255])), '000fff', 'bytesToHex');
  const h = await sha256Hex(bytes);
  if (h) eq(h, sha256(bytes), 'sha256Hex matches node crypto');
}

// ---------- bridge detection ----------
{
  eq(detectUpdateBridge({}).type, 'none', 'no bridge');
  const chunkBridge = { beginBundle() {}, appendBundle() {}, finishBundle() {} };
  eq(detectUpdateBridge({ XiqiaoUpdater: chunkBridge }).type, 'xiqiao', 'chunked XiqiaoUpdater');
  const oneShot = { applyBundle() {} };
  eq(detectUpdateBridge({ XiqiaoUpdater: oneShot }).type, 'xiqiao', 'one-shot XiqiaoUpdater');
  eq(detectUpdateBridge({ Capacitor: { Plugins: { XiqiaoUpdater: oneShot } } }).type, 'capacitor-xiqiao', 'capacitor xiqiao plugin');
  eq(detectUpdateBridge({ AndroidUpdater: oneShot }).type, 'android', 'AndroidUpdater');
  eq(detectUpdateBridge({ Capacitor: { Plugins: { CapacitorUpdater: { download() {} } } } }).type, 'capgo', 'capgo plugin');
  eq(detectUpdateBridge({ XiqiaoUpdater: {} }).type, 'none', 'incomplete bridge ignored');
}

// ---------- applyBundle: 分块桥接（android/ 壳工程协议） ----------
{
  const payload = new Uint8Array(900 * 1024);
  for (let i = 0; i < payload.length; i++) payload[i] = (i * 7) & 255;
  const hash = sha256(payload);
  const recv = { begin: null, chunks: [], finished: false, restarted: 0, reloaded: 0 };
  const bridge = {
    beginBundle(version, sha, len) { recv.begin = { version, sha, len }; return JSON.stringify({ ok: true }); },
    appendBundle(b64) { recv.chunks.push(Buffer.from(b64, 'base64')); return '{"ok":true}'; },
    finishBundle() {
      recv.finished = true;
      const got = Buffer.concat(recv.chunks);
      if (got.length !== recv.begin.len) return JSON.stringify({ ok: false, error: 'len mismatch' });
      const h = createHash('sha256').update(got).digest('hex');
      if (h !== recv.begin.sha) return JSON.stringify({ ok: false, error: 'sha mismatch' });
      return JSON.stringify({ ok: true });
    },
    restart() { recv.restarted += 1; },
  };
  const prog = [];
  const loc = { reload() { recv.reloaded += 1; } };
  const r = await applyBundle({ type: 'xiqiao', bridge }, payload.buffer, { version: '2.11.0', sha256: hash }, { onProgress: (p) => prog.push(p), loc });
  assert(r.ok, 'chunked applyBundle ok');
  eq(recv.begin.version, '2.11.0', 'beginBundle got version');
  eq(recv.begin.sha, hash, 'beginBundle got sha256');
  eq(recv.begin.len, payload.length, 'beginBundle got byte length');
  assert(recv.chunks.length === 3, `384KB chunks → 3 appends (got ${recv.chunks.length})`);
  assert(recv.finished, 'finishBundle called');
  assert(recv.restarted === 1 && recv.reloaded === 0, 'bridge.restart called once, no location.reload');
  assert(prog.length >= 1 && prog[prog.length - 1].phase === 'install' && prog[prog.length - 1].ratio === 1, 'install progress reported');
}
{
  // finishBundle 报错（如 sha 不匹配）→ 不重启，返回错误
  const recv = { restarted: 0, reloaded: 0 };
  const bridge = {
    beginBundle() { return '{"ok":true}'; },
    appendBundle() { return '{"ok":true}'; },
    finishBundle() { return '{"ok":false,"error":"更新包校验失败"}'; },
    restart() { recv.restarted += 1; },
  };
  const r = await applyBundle({ type: 'xiqiao', bridge }, new Uint8Array(8).buffer, { version: '2.11.0', sha256: 'x' }, { loc: { reload() { recv.reloaded += 1; } } });
  assert(!r.ok && /校验失败/.test(r.error), 'finishBundle error propagated');
  assert(recv.restarted === 0 && recv.reloaded === 0, 'no restart after failed install');
}
{
  // 一次性 applyBundle 兼容桥接
  const recv = { args: null, restarted: 0 };
  const bridge = {
    applyBundle(b64, version, sha) { recv.args = { b64, version, sha }; return JSON.stringify({ ok: true }); },
    restart() { recv.restarted += 1; },
  };
  const r = await applyBundle({ type: 'xiqiao', bridge }, new Uint8Array([1, 2, 3]).buffer, { version: '2.11.0', sha256: 'abc' }, { loc: { reload() {} } });
  assert(r.ok && recv.args.version === '2.11.0' && recv.args.sha === 'abc', 'one-shot applyBundle args');
  eq(Buffer.from(recv.args.b64, 'base64').toString('hex'), '010203', 'one-shot applyBundle base64 payload');
  eq(recv.restarted, 1, 'one-shot restart called');
}

// ---------- performUpdate: 各分支 ----------
const apkLoc = (href = 'https://appassets.androidplatform.net/assets/index.html') => ({
  hostname: 'appassets.androidplatform.net', href, replace() {}, reload() { this._reloaded = (this._reloaded || 0) + 1; },
});
{
  // 无新版 → none
  const f = makeFetch({ 'https://cdn/version.json': { body: { version: '2.11.0' } } });
  const r = await performUpdate({ manifestUrl: 'https://cdn/version.json', currentVersion: '2.11.0', fetchImpl: f, loc: apkLoc(), win: {} });
  eq(r.status, 'none', 'performUpdate none when up to date');
}
{
  // 检查失败 → none（离线也能玩）
  const f = makeFetch({});
  const r = await performUpdate({ manifestUrl: 'https://cdn/version.json', currentVersion: '2.11.0', fetchImpl: f, loc: apkLoc(), win: {} });
  eq(r.status, 'none', 'performUpdate none on manifest failure');
}
{
  // APK 无桥接 → unsupported
  const f = makeFetch({ 'https://cdn/version.json': { body: { version: '2.12.0', bundleUrl: 'https://cdn/b.zip', sha256: 'x' } } });
  let found = null;
  const r = await performUpdate({ manifestUrl: 'https://cdn/version.json', currentVersion: '2.11.0', fetchImpl: f, loc: apkLoc(), win: {}, onUpdateFound: (m) => { found = m; } });
  eq(r.status, 'unsupported', 'performUpdate unsupported without bridge');
  eq(found.version, '2.12.0', 'onUpdateFound called');
}
{
  // APK 有桥接 → 下载 → 校验 → 分块安装 → applied
  const payload = new Uint8Array(1024 * 1024 + 123);
  for (let i = 0; i < payload.length; i++) payload[i] = (i * 13 + 7) & 255;
  const hash = sha256(payload);
  const f = makeFetch({
    'https://cdn/version.json': { body: { version: '2.12.0', bundleUrl: 'https://cdn/bundle-2.12.0.zip', sha256: hash } },
    'https://cdn/bundle-2.12.0.zip': { body: payload },
  });
  const recv = { chunks: [], restarted: 0, begin: null };
  const win = {
    XiqiaoUpdater: {
      beginBundle(v, s, n) { recv.begin = { v, s, n }; return '{"ok":true}'; },
      appendBundle(b64) { recv.chunks.push(Buffer.from(b64, 'base64')); return '{"ok":true}'; },
      finishBundle() {
        const all = Buffer.concat(recv.chunks);
        return JSON.stringify({ ok: all.length === recv.begin.n && createHash('sha256').update(all).digest('hex') === recv.begin.s });
      },
      restart() { recv.restarted += 1; },
    },
  };
  const statuses = [];
  const prog = [];
  const r = await performUpdate({
    manifestUrl: 'https://cdn/version.json', currentVersion: '2.11.0', fetchImpl: f, loc: apkLoc(), win,
    onStatus: (s) => statuses.push(s), onProgress: (p) => prog.push(p),
  });
  eq(r.status, 'applied', 'performUpdate applied');
  eq(recv.begin.n, payload.length, 'installed byte length');
  assert(statuses.some((s) => /下载/.test(s)) && statuses.some((s) => /校验/.test(s)) && statuses.some((s) => /安装/.test(s)), 'statuses: download → verify → install');
  assert(prog.some((p) => p.ratio > 0 && p.ratio < 1) && prog[prog.length - 1].ratio === 1, 'download progress + final 1');
  eq(recv.restarted, 1, 'restart after install');
}
{
  // 下载校验失败 → error，不重启
  const f = makeFetch({
    'https://cdn/version.json': { body: { version: '2.12.0', bundleUrl: 'https://cdn/b.zip', sha256: 'bad' } },
    'https://cdn/b.zip': { body: new Uint8Array(16) },
  });
  let restarted = 0;
  const win = { XiqiaoUpdater: { beginBundle() { return '{"ok":true}'; }, appendBundle() { return '{"ok":true}'; }, finishBundle() { return '{"ok":true}'; }, restart() { restarted += 1; } } };
  const r = await performUpdate({ manifestUrl: 'https://cdn/version.json', currentVersion: '2.11.0', fetchImpl: f, loc: apkLoc(), win });
  eq(r.status, 'error', 'performUpdate error on bad sha');
  assert(/校验失败/.test(r.error), 'error message mentions checksum');
  eq(restarted, 0, 'no restart on checksum failure');
}
{
  // 纯 Web：有新版 → 带 ?v= 刷新一次；已带 ?v= → stale 不死循环
  const f = makeFetch({ 'https://site/version.json': { body: { version: '2.12.0' } } });
  let replaced = null;
  const loc = { hostname: 'maxkim321.github.io', href: 'https://maxkim321.github.io/xiqiao-farm/?foo=1', search: '?foo=1', replace(u) { replaced = u; }, reload() {} };
  const r = await performUpdate({ manifestUrl: 'https://site/version.json', currentVersion: '2.11.0', fetchImpl: f, loc, win: {} });
  eq(r.status, 'reloading', 'web: reloading');
  assert(replaced && replaced.includes('v=2.12.0') && replaced.includes('foo=1'), 'web: replace keeps params + adds v=2.12.0');
  const loc2 = { hostname: 'maxkim321.github.io', href: 'https://maxkim321.github.io/xiqiao-farm/?v=2.12.0', replace() { throw new Error('should not replace'); }, reload() {} };
  const r2 = await performUpdate({ manifestUrl: 'https://site/version.json', currentVersion: '2.11.0', fetchImpl: f, loc: loc2, win: {} });
  eq(r2.status, 'stale', 'web: stale after one ?v= reload (no loop)');
}
{
  // 默认地址 & 本地判断
  eq(defaultManifestUrl({ hostname: 'appassets.androidplatform.net' }), 'https://maxkim321.github.io/xiqiao-farm/version.json', 'defaultManifestUrl apk → pages');
  eq(defaultManifestUrl({ hostname: 'maxkim321.github.io' }), './version.json', 'defaultManifestUrl web → relative');
  assert(isLocalLocation({ hostname: '127.0.0.1', protocol: 'http:' }), '127.0.0.1 is local');
  assert(isLocalLocation({ hostname: 'localhost', protocol: 'http:' }), 'localhost is local');
  assert(isLocalLocation({ hostname: '', protocol: 'file:' }), 'file: is local');
  assert(!isLocalLocation({ hostname: 'maxkim321.github.io', protocol: 'https:' }), 'github.io not local');
  assert(!isLocalLocation({ hostname: 'appassets.androidplatform.net', protocol: 'https:' }), 'appassets not local');
}

console.log(`\n===== v2.11 强制更新测试结果: ${passed} passed, ${failed} failed =====`);
process.exit(failed ? 1 : 0);
