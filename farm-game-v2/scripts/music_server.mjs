#!/usr/bin/env node
// ---------------------------------------------------------------------------
// 溪桥乐坊 / 本地音乐服务（零依赖 Node）
// 运行：node scripts/music_server.mjs [--port 5199] [--host 0.0.0.0]
//   GET /            → 自动跳转 music-lab/
//   GET /music-lab/  → 音色试听台（music-lab/index.html）
//   GET /public/audio/*、/src/* ... → 静态文件（与 python -m http.server 等价，带 Range 支持）
// 用 --host 0.0.0.0 启动后，同一局域网（宿舍 Wi-Fi）里的室友可用 http://<本机IP>:5199/music-lab/ 打开。
// 只用于开发/试听，不参与游戏构建。
// ---------------------------------------------------------------------------
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const argv = process.argv.slice(2);
function arg(name, def) {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : def;
}
const PORT = Number(arg('port', process.env.PORT || 5199));
const HOST = arg('host', process.env.HOST || '0.0.0.0');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.flac': 'audio/flac',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

function safeJoin(root, rel) {
  const target = path.resolve(root, '.' + decodeURIComponent(rel));
  if (!target.startsWith(root)) return null;
  return target;
}

const server = http.createServer((req, res) => {
  try {
    const u = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    let pathname = u.pathname;
    if (pathname === '/' || pathname === '') {
      res.writeHead(302, { Location: '/music-lab/' });
      res.end();
      return;
    }
    if (pathname === '/music-lab') {
      res.writeHead(302, { Location: '/music-lab/' });
      res.end();
      return;
    }
    let filePath = safeJoin(ROOT, pathname);
    if (!filePath) { res.writeHead(403); res.end('forbidden'); return; }
    if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
      filePath = path.join(filePath, 'index.html');
    }
    if (!fs.existsSync(filePath)) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 not found: ' + pathname);
      return;
    }
    const stat = fs.statSync(filePath);
    const ext = path.extname(filePath).toLowerCase();
    const mime = MIME[ext] || 'application/octet-stream';
    const range = req.headers.range;
    if (range) {
      const m = /bytes=(\d*)-(\d*)/.exec(range);
      let start = m && m[1] ? Number(m[1]) : 0;
      let end = m && m[2] ? Number(m[2]) : stat.size - 1;
      if (Number.isNaN(start) || start < 0) start = 0;
      if (Number.isNaN(end) || end >= stat.size) end = stat.size - 1;
      if (start > end) { res.writeHead(416); res.end(); return; }
      res.writeHead(206, {
        'Content-Type': mime,
        'Content-Range': `bytes ${start}-${end}/${stat.size}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': end - start + 1,
        'Cache-Control': 'no-cache',
      });
      fs.createReadStream(filePath, { start, end }).pipe(res);
      return;
    }
    res.writeHead(200, {
      'Content-Type': mime,
      'Content-Length': stat.size,
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'no-cache',
    });
    fs.createReadStream(filePath).pipe(res);
  } catch (e) {
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('500 ' + (e && e.message ? e.message : String(e)));
  }
});

server.listen(PORT, HOST, () => {
  console.log(`[music-lab] 本地:   http://127.0.0.1:${PORT}/music-lab/`);
  if (HOST === '0.0.0.0') {
    const nets = os.networkInterfaces();
    const ips = [];
    for (const list of Object.values(nets)) {
      for (const n of list || []) {
        if (n.family === 'IPv4' && !n.internal) ips.push(n.address);
      }
    }
    ips.forEach((ip) => console.log(`[music-lab] 局域网: http://${ip}:${PORT}/music-lab/`));
    console.log('[music-lab] 游戏本体: http://' + (ips[0] || '127.0.0.1') + ':' + PORT + '/');
  }
  console.log(`[music-lab] root=${ROOT}`);
});
