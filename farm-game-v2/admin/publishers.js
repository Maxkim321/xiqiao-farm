// ---------------------------------------------------------------------------
// 后台发布适配器（v2.8 内容平台）
// 三种发布方式，共用同一份内容包 JSON：
//   static  : 下载 content.json（手动放到 config/content.json / GitHub 提交，静态托管即生效）
//   server  : PUT 到参考后端（scripts/content_server.mjs）或任意实现同协议的 API
//   github  : 通过 GitHub Contents API 直接提交 config/content.json 到仓库（Pages 自动重新部署）
// 发布前统一走 validateContent；失败抛出带 errors 的 Error。
// ---------------------------------------------------------------------------
import { validateContent, sanitizeContent, CONTENT_SCHEMA_VERSION } from '../src/core/content.js';

export const PUBLISH_TARGETS = [
  { id: 'static', name: '静态文件', desc: '下载 content.json，放到 config/content.json（或提交到 GitHub Pages 仓库）' },
  { id: 'server', name: '内容服务 API', desc: 'PUT /api/content 到参考后端或你自己的服务器' },
  { id: 'github', name: 'GitHub 仓库', desc: '用 GitHub Contents API 直接提交 config/content.json，Pages 自动重新部署' },
];

function prepare(content) {
  const v = validateContent(content);
  if (!v.ok) {
    const err = new Error(`内容校验失败（${v.errors.length} 处）：` + v.errors.slice(0, 3).map((e) => `${e.path || '根'} ${e.msg}`).join('；'));
    err.errors = v.errors;
    throw err;
  }
  const clean = sanitizeContent(content);
  clean.schemaVersion = CONTENT_SCHEMA_VERSION;
  clean.updatedAt = new Date().toISOString();
  return { clean, warnings: v.warnings };
}

/** 静态发布：返回 JSON 字符串 + 触发浏览器下载 */
export function publishStatic(content, opts = {}) {
  const { clean } = prepare(content);
  const json = JSON.stringify(clean, null, 2) + '\n';
  if (opts.download !== false && typeof document !== 'undefined') {
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = opts.filename || 'content.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  return { clean, json };
}

/** 服务器 API 发布：PUT {apiBase}/api/content */
export async function publishServer(content, opts = {}) {
  const { clean } = prepare(content);
  const base = (opts.apiBase || '').replace(/\/+$/, '');
  const headers = { 'Content-Type': 'application/json' };
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  const res = await fetch(`${base}/api/content`, { method: 'PUT', headers, body: JSON.stringify(clean) });
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text); } catch { /* ignore */ }
  if (!res.ok || (data && data.ok === false)) {
    const err = new Error(`发布失败（HTTP ${res.status}）：${(data && (data.error || JSON.stringify(data.errors))) || text.slice(0, 200)}`);
    err.errors = data && data.errors;
    throw err;
  }
  return { clean: (data && data.content) || clean, response: data };
}

/** GitHub Contents API 发布：提交 config/content.json（单文件 commit） */
export async function publishGitHub(content, opts = {}) {
  const { clean } = prepare(content);
  const { token, owner, repo, branch = 'main', path = 'farm-game-v2/config/content.json', message = null } = opts;
  if (!token || !owner || !repo) throw new Error('GitHub 发布需要填写 token / owner / repo');
  const api = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${path.split('/').map(encodeURIComponent).join('/')}`;
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  // 取当前文件 sha（存在才更新）
  let sha = null;
  const cur = await fetch(`${api}?ref=${encodeURIComponent(branch)}`, { headers });
  if (cur.ok) { const j = await cur.json(); sha = j.sha || null; }
  else if (cur.status !== 404) throw new Error(`读取远端文件失败（HTTP ${cur.status}）`);
  const body = {
    message: message || `chore(content): 更新内容包 ${clean.contentVersion || ''}`.trim(),
    content: btoa(unescape(encodeURIComponent(JSON.stringify(clean, null, 2) + '\n'))),
    branch,
    ...(sha ? { sha } : {}),
  };
  const put = await fetch(api, { method: 'PUT', headers, body: JSON.stringify(body) });
  const text = await put.text();
  let data = null;
  try { data = JSON.parse(text); } catch { /* ignore */ }
  if (!put.ok) throw new Error(`GitHub 提交失败（HTTP ${put.status}）：${(data && data.message) || text.slice(0, 200)}`);
  return { clean, commit: data && data.commit ? { sha: data.commit.sha, url: data.commit.html_url } : null };
}

export async function publishTo(target, content, opts = {}) {
  switch (target) {
    case 'static': return publishStatic(content, opts);
    case 'server': return publishServer(content, opts);
    case 'github': return publishGitHub(content, opts);
    default: throw new Error(`未知发布目标：${target}`);
  }
}
