// ---------------------------------------------------------------------------
// 零依赖参考后端（内容平台 v2.8）
// 运行：node scripts/content_server.mjs [--port 8787] [--root .]
//
// 提供：
//   GET  /api/content            读取已发布内容包（config/content.json）
//   PUT  /api/content            发布内容包（校验 schema → 原子写盘 → 备份上一版）
//   GET  /api/content/revisions  历史版本列表（最近 20 版）
//   POST /api/telemetry          上报玩家埋点（事件 + 存档快照），写入 data/telemetry/
//   GET  /api/telemetry/summary  玩家数据汇总（仪表盘 / 玩家数据页使用）
//   GET  /api/telemetry/devices  玩家设备列表（?q= 搜索 / ?limit=）
//   GET  /api/telemetry/events   最近事件流（?limit=）
//   GET  /api/health             健康检查
//   GET  /*                      静态文件（与 python -m http.server 等价，带缓存头）
//
// 前端 admin.html 的“发布”适配器可一键切到本服务（server 模式），
// 也可以继续用静态模式（下载 JSON 手动提交到 GitHub Pages）。
// 生产部署时把 PUT 换成带鉴权的实现即可（见 docs/内容平台架构.md）。
// ---------------------------------------------------------------------------
import http from 'node:http';
import { readFile, writeFile, mkdir, readdir, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join, normalize, resolve, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateContent, sanitizeContent, CONTENT_SCHEMA_VERSION } from '../src/core/content.js';

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const arg = (name, def) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : def;
};
const ROOT = resolve(arg('--root', resolve(here, '..')));
const PORT = Number(arg('--port', 8787));
const HOST = arg('--host', '127.0.0.1');
const CONTENT_FILE = join(ROOT, 'config', 'content.json');
const REV_DIR = join(ROOT, 'config', 'revisions');
const TELEMETRY_DIR = join(ROOT, 'data', 'telemetry');
const EVENTS_FILE = join(TELEMETRY_DIR, 'events.jsonl');
const DEVICES_FILE = join(TELEMETRY_DIR, 'devices.json');
const MAX_EVENTS_KEEP = 5000;
const MAX_EVENTS_RETURN = 200;
const MAX_REVISIONS = 20;
const MAX_BODY = 2 * 1024 * 1024;

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.woff2': 'font/woff2',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8',
  '.ico': 'image/x-icon', '.md': 'text/markdown; charset=utf-8',
};

function send(res, code, body, headers = {}) {
  const buf = Buffer.isBuffer(body) ? body : Buffer.from(String(body));
  res.writeHead(code, { 'Content-Type': 'text/plain; charset=utf-8', 'Content-Length': buf.length, ...headers });
  res.end(buf);
}
function sendJson(res, code, obj, headers = {}) {
  send(res, code, JSON.stringify(obj), { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
}

async function readBody(req) {
  return new Promise((resolveBody, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) { reject(new Error('payload too large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolveBody(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

async function readContent() {
  if (!existsSync(CONTENT_FILE)) return null;
  return JSON.parse(await readFile(CONTENT_FILE, 'utf8'));
}

async function backupRevision(content) {
  await mkdir(REV_DIR, { recursive: true });
  const ts = new Date().toISOString().replace(/[:.]/g, '-');
  await writeFile(join(REV_DIR, `content-${ts}.json`), JSON.stringify(content, null, 2) + '\n', 'utf8');
  const files = (await readdir(REV_DIR)).filter((f) => f.startsWith('content-') && f.endsWith('.json')).sort();
  while (files.length > MAX_REVISIONS) {
    const old = files.shift();
    const { unlink } = await import('node:fs/promises');
    await unlink(join(REV_DIR, old)).catch(() => {});
  }
}

// ------------------------------ 玩家数据（telemetry） ----------------------
function dayKey(ts) {
  const d = new Date(ts || Date.now());
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

async function readDevices() {
  try { return JSON.parse(await readFile(DEVICES_FILE, 'utf8')); } catch { return {}; }
}

async function readEvents(limit = MAX_EVENTS_RETURN) {
  try {
    const raw = await readFile(EVENTS_FILE, 'utf8');
    const lines = raw.split('\n').filter(Boolean);
    const out = [];
    for (let i = lines.length - 1; i >= 0 && out.length < limit; i--) {
      try { out.push(JSON.parse(lines[i])); } catch { /* skip bad line */ }
    }
    return out.reverse();
  } catch { return []; }
}

async function trimEvents() {
  try {
    const raw = await readFile(EVENTS_FILE, 'utf8');
    const lines = raw.split('\n').filter(Boolean);
    if (lines.length <= MAX_EVENTS_KEEP) return;
    const keep = lines.slice(-MAX_EVENTS_KEEP).join('\n') + '\n';
    await writeFile(EVENTS_FILE, keep, 'utf8');
  } catch { /* ignore */ }
}

async function ingestTelemetry(payload) {
  if (!payload || typeof payload !== 'object') throw new Error('invalid payload');
  const deviceId = String(payload.deviceId || '').slice(0, 80);
  if (!deviceId) throw new Error('deviceId required');
  const events = Array.isArray(payload.events) ? payload.events.slice(0, 40) : [];
  const snapshot = payload.snapshot && typeof payload.snapshot === 'object' ? payload.snapshot : null;
  const now = Date.now();
  const devices = await readDevices();
  const dev = devices[deviceId] || { deviceId, firstSeen: now, lastSeen: now, days: [], sessions: 0, eventCount: 0, snapshot: null };
  const today = dayKey(now);
  if (!dev.days.includes(today)) dev.days.push(today);
  if (dev.days.length > 60) dev.days = dev.days.slice(-60);
  dev.lastSeen = now;
  dev.eventCount += events.length;
  if (snapshot) dev.snapshot = snapshot;
  for (const ev of events) {
    if (ev && ev.event === 'session_start') dev.sessions += 1;
    if (ev && ev.event === 'game_start') dev.starts = (dev.starts || 0) + 1;
  }
  if (!dev.sessions) dev.sessions = 1;
  devices[deviceId] = dev;

  await mkdir(TELEMETRY_DIR, { recursive: true });
  const lines = events.map((ev) => JSON.stringify({
    deviceId,
    event: String(ev.event || '').slice(0, 60),
    t: Number(ev.t) || now,
    props: ev.props && typeof ev.props === 'object' ? ev.props : {},
  })).join('\n');
  if (lines) {
    const { appendFile } = await import('node:fs/promises');
    await appendFile(EVENTS_FILE, lines + '\n', 'utf8');
    trimEvents().catch(() => {});
  }
  const tmp = DEVICES_FILE + '.tmp';
  await writeFile(tmp, JSON.stringify(devices, null, 2) + '\n', 'utf8');
  const { rename } = await import('node:fs/promises');
  await rename(tmp, DEVICES_FILE);
  return { devices: Object.keys(devices).length, accepted: events.length };
}

function buildSummary(devices, events) {
  const now = Date.now();
  const today = dayKey(now);
  const list = Object.values(devices);
  const activeToday = list.filter((d) => d.lastSeen >= now - 24 * 3600 * 1000).length;
  const newToday = list.filter((d) => dayKey(d.firstSeen) === today).length;
  const returning = list.filter((d) => (d.days || []).length >= 2).length;
  const sessions = list.reduce((a, d) => a + (d.sessions || 0), 0);
  const snapshots = list.map((d) => d.snapshot).filter(Boolean);
  const avg = (arr, k) => arr.length ? Math.round(arr.reduce((a, s) => a + (Number(s[k]) || 0), 0) / arr.length * 10) / 10 : 0;
  const byEvent = {};
  for (const e of events) byEvent[e.event] = (byEvent[e.event] || 0) + 1;
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const key = dayKey(now - i * 86400000);
    days.push({ day: key, active: list.filter((d) => (d.days || []).includes(key)).length });
  }
  const eventDevice = (name) => {
    const set = new Set();
    for (const e of events) if (e.event === name) set.add(e.deviceId);
    return set.size;
  };
  const funnel = [
    { step: '进入游戏', key: 'session_start', n: eventDevice('session_start') },
    { step: '开始新游戏', key: 'game_start', n: eventDevice('game_start') },
    { step: '收获作物', key: 'harvest', n: eventDevice('harvest') },
    { step: '交付订单', key: 'order_deliver', n: eventDevice('order_deliver') },
    { step: '出车送货', key: 'delivery_done', n: eventDevice('delivery_done') },
    { step: '通关挑战', key: 'challenge_win', n: eventDevice('challenge_win') },
  ];
  const modeDist = { challenge: 0, cozy: 0 };
  for (const s of snapshots) if (s.mode && modeDist[s.mode] !== undefined) modeDist[s.mode] += 1;
  return {
    generatedAt: now,
    totalDevices: list.length,
    activeToday,
    newToday,
    returning,
    sessions,
    avgDay: avg(snapshots, 'day'),
    avgLevel: avg(snapshots, 'level'),
    avgCoins: avg(snapshots, 'coins'),
    modeDist,
    byEvent,
    funnel,
    days,
    recentEvents: events.slice(-40).reverse(),
    recentDevices: list.sort((a, b) => b.lastSeen - a.lastSeen).slice(0, 20).map((d) => ({
      deviceId: d.deviceId, firstSeen: d.firstSeen, lastSeen: d.lastSeen, days: (d.days || []).length,
      sessions: d.sessions || 0, eventCount: d.eventCount || 0, snapshot: d.snapshot || null,
    })),
  };
}

async function handleApi(req, res, pathname, url) {
  if (pathname === '/api/health' && req.method === 'GET') {
    return sendJson(res, 200, { ok: true, service: 'xiqiao-content-server', schemaVersion: CONTENT_SCHEMA_VERSION, time: new Date().toISOString() });
  }
  if (pathname === '/api/content' && req.method === 'GET') {
    const content = await readContent();
    if (!content) return sendJson(res, 404, { ok: false, error: 'content.json 不存在，先运行 node scripts/export_content.mjs' });
    return sendJson(res, 200, content);
  }
  if (pathname === '/api/content' && req.method === 'PUT') {
    let data;
    try { data = JSON.parse(await readBody(req)); }
    catch (e) { return sendJson(res, 400, { ok: false, error: '请求体不是合法 JSON: ' + e.message }); }
    const v = validateContent(data);
    if (!v.ok) return sendJson(res, 422, { ok: false, error: 'schema 校验失败', errors: v.errors, warnings: v.warnings });
    const clean = sanitizeContent(data);
    clean.schemaVersion = CONTENT_SCHEMA_VERSION;
    clean.updatedAt = new Date().toISOString();
    if (!clean.contentVersion) clean.contentVersion = 'draft-' + Date.now();
    const prev = await readContent().catch(() => null);
    if (prev) await backupRevision(prev);
    await mkdir(dirname(CONTENT_FILE), { recursive: true });
    const tmp = CONTENT_FILE + '.tmp';
    await writeFile(tmp, JSON.stringify(clean, null, 2) + '\n', 'utf8');
    const { rename } = await import('node:fs/promises');
    await rename(tmp, CONTENT_FILE);
    return sendJson(res, 200, { ok: true, content: clean, warnings: v.warnings });
  }
  if (pathname === '/api/content/revisions' && req.method === 'GET') {
    if (!existsSync(REV_DIR)) return sendJson(res, 200, { ok: true, revisions: [] });
    const files = (await readdir(REV_DIR)).filter((f) => f.startsWith('content-') && f.endsWith('.json')).sort().reverse();
    return sendJson(res, 200, { ok: true, revisions: files.slice(0, MAX_REVISIONS) });
  }
  // ---- 玩家数据 / 埋点 ----
  if (pathname === '/api/telemetry' && req.method === 'POST') {
    let data;
    try { data = JSON.parse(await readBody(req)); }
    catch (e) { return sendJson(res, 400, { ok: false, error: 'invalid json' }); }
    try {
      const r = await ingestTelemetry(data);
      return sendJson(res, 200, { ok: true, ...r });
    } catch (e) {
      return sendJson(res, 422, { ok: false, error: e.message || 'invalid telemetry' });
    }
  }
  if (pathname === '/api/telemetry/summary' && req.method === 'GET') {
    const devices = await readDevices();
    const events = await readEvents(500);
    return sendJson(res, 200, { ok: true, ...buildSummary(devices, events) });
  }
  if (pathname === '/api/telemetry/devices' && req.method === 'GET') {
    const devices = await readDevices();
    const q = String(url.searchParams.get('q') || '').trim().toLowerCase();
    const limit = Math.max(1, Math.min(500, Number(url.searchParams.get('limit') || 100)));
    let list = Object.values(devices).sort((a, b) => b.lastSeen - a.lastSeen);
    if (q) list = list.filter((d) => d.deviceId.toLowerCase().includes(q));
    return sendJson(res, 200, { ok: true, total: list.length, devices: list.slice(0, limit) });
  }
  if (pathname === '/api/telemetry/events' && req.method === 'GET') {
    const limit = Math.max(1, Math.min(MAX_EVENTS_RETURN, Number(url.searchParams.get('limit') || 60)));
    const deviceId = String(url.searchParams.get('deviceId') || '').trim();
    let events = await readEvents(MAX_EVENTS_RETURN);
    if (deviceId) events = events.filter((e) => e.deviceId === deviceId);
    return sendJson(res, 200, { ok: true, events: events.slice(-limit) });
  }
  return sendJson(res, 404, { ok: false, error: 'unknown api' });
}

async function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel.endsWith('/')) rel += 'index.html';
  const file = normalize(join(ROOT, rel));
  if (file !== ROOT && !file.startsWith(ROOT + sep)) return send(res, 403, 'forbidden');
  try {
    const st = await stat(file);
    if (st.isDirectory()) {
      const idx = join(file, 'index.html');
      if (!existsSync(idx)) return send(res, 403, 'directory listing disabled');
      const buf = await readFile(idx);
      return send(res, 200, buf, { 'Content-Type': MIME['.html'] });
    }
    const buf = await readFile(file);
    const ext = extname(file).toLowerCase();
    const headers = { 'Content-Type': MIME[ext] || 'application/octet-stream' };
    if (rel.startsWith('/config/')) headers['Cache-Control'] = 'no-store';
    return send(res, 200, buf, headers);
  } catch {
    return send(res, 404, 'not found');
  }
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = url.pathname;
    if (pathname.startsWith('/api/')) return await handleApi(req, res, pathname, url);
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'method not allowed');
    return await serveStatic(req, res, pathname);
  } catch (e) {
    console.error('[content_server]', e);
    return send(res, 500, 'internal error');
  }
});

server.listen(PORT, HOST, () => {
  console.log(`[content_server] http://${HOST}:${PORT}/  root=${ROOT}`);
  console.log(`  游戏:   http://${HOST}:${PORT}/`);
  console.log(`  后台:   http://${HOST}:${PORT}/admin/admin.html`);
  console.log(`  内容:   http://${HOST}:${PORT}/api/content`);
});
