// ---------------------------------------------------------------------------
// 溪桥小农庄 · 内容管理后台（v2.8）
// 纯静态零依赖：编辑内容包（公告/置顶通知/提示/剧情/每日任务/签到/天气/节气/村誉/行商货单/基础配置）
// 功能：schema 实时校验、草稿自动保存（localStorage，独立 key）、差异对比、游戏内只读预览、
//       三种发布适配器（静态下载 / 内容服务 API / GitHub Contents API）
// ---------------------------------------------------------------------------
import {
  validateContent, sanitizeContent, diffContent, CONTENT_SCHEMA_VERSION,
  loadDraft, saveDraft, clearDraft, loadDraftMeta, saveDraftMeta, loadContentPack,
} from '../src/core/content.js';
import { buildDefaultContent } from '../src/core/data.js';
import { PUBLISH_TARGETS, publishTo } from './publishers.js';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const SECTIONS = [
  { id: 'dashboard', group: '运营', label: '仪表盘', ico: '◈' },
  { id: 'players', group: '运营', label: '玩家数据', ico: '☺' },
  { id: 'overview', group: '内容', label: '内容概览', ico: '▦' },
  { id: 'changelog', group: '内容', label: '游戏公告', ico: '▤' },
  { id: 'notice', group: '内容', label: '置顶公告', ico: '★' },
  { id: 'tips', group: '内容', label: '提示文案', ico: '✎' },
  { id: 'story', group: '内容', label: '开场故事', ico: '✉' },
  { id: 'dailyTasks', group: '日常玩法', label: '每日任务', ico: '✓' },
  { id: 'signInRewards', group: '日常玩法', label: '签到奖励', ico: '☀' },
  { id: 'weathers', group: '高级配置', label: '天气', ico: '☁' },
  { id: 'solarTerms', group: '高级配置', label: '节气', ico: '❀' },
  { id: 'villageRep', group: '高级配置', label: '村誉', ico: '♜' },
  { id: 'merchantStock', group: '高级配置', label: '行商货单', ico: '⚖' },
  { id: 'game', group: '高级配置', label: '基础配置', ico: '⚙' },
  { id: 'json', group: '高级配置', label: '原始 JSON', ico: '{}' },
  { id: 'uikit', group: '预览与资源', label: 'UI 组件库', ico: '◧' },
  { id: 'demo', group: '预览与资源', label: '场景 Demo', ico: '▣' },
];

const state = {
  content: null,      // 正在编辑的内容包
  baseline: null,     // 已发布/加载时的基线（用于差异对比）
  section: 'dashboard',
  telemetry: { loaded: false, loading: false, ok: false, error: null, summary: null, devices: [], events: [] },
  playerQuery: '',
  playerSelected: null,
  sideTab: 'preview',
  publishTarget: 'static',
  publishCfg: { apiBase: '', token: '', owner: '', repo: '', branch: 'main', path: 'farm-game-v2/config/content.json' },
  validation: { ok: true, errors: [], warnings: [] },
  lastPublish: null,
  contentSource: 'builtin',
};

// ------------------------------ 小工具 --------------------------------------
let toastTimer = null;
function toast(msg, isErr = false) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.toggle('err', isErr);
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}
const clone = (v) => JSON.parse(JSON.stringify(v));
const fmtTime = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};
const today = () => new Date().toISOString().slice(0, 10);

function touchContent() {
  state.content.contentVersion = state.content.contentVersion || `draft-${Date.now()}`;
  saveDraft(state.content);
  saveDraftMeta({ savedAt: new Date().toISOString(), section: state.section });
  refreshMeta();
  renderSide();
}

function validateNow() {
  state.validation = validateContent(state.content);
  return state.validation;
}

// ------------------------------ 数据加载 ------------------------------------
async function initData() {
  // 1) 先尝试读远端 config/content.json 作为基线
  let remote = null;
  try {
    const res = await loadContentPack({ url: '../config/content.json', timeoutMs: 2000 });
    if (res.content) remote = res.content;
  } catch { /* ignore */ }
  if (remote) {
    state.baseline = clone(remote);
    state.contentSource = 'remote';
  } else {
    const def = buildDefaultContent();
    state.baseline = clone(def);
    state.contentSource = 'builtin';
  }
  // 2) 草稿优先（上次没发布的编辑）
  const draft = loadDraft();
  if (draft && typeof draft === 'object') {
    state.content = draft;
    state.contentSource = 'draft';
  } else {
    state.content = clone(state.baseline);
  }
  // 补齐可能缺失的顶层字段（比如老草稿）
  const def = buildDefaultContent();
  for (const k of Object.keys(def)) if (state.content[k] === undefined) state.content[k] = clone(def[k]);
  validateNow();
}

// ------------------------------ 渲染：左侧导航 --------------------------------
function renderNav() {
  const nav = $('#nav');
  let html = '';
  let lastGroup = '';
  for (const sec of SECTIONS) {
    if (sec.group !== lastGroup) {
      html += `<div class="group">${esc(sec.group)}</div>`;
      lastGroup = sec.group;
    }
    const dirty = isSectionDirty(sec.id);
    const cnt = sectionCount(sec.id);
    html += `<button class="item ${state.section === sec.id ? 'on' : ''} ${dirty ? 'dirty' : ''}" data-section="${sec.id}">
      <span class="ico">${sec.ico}</span><span>${esc(sec.label)}</span>
      ${dirty ? `<span class="cnt">●</span>` : cnt !== '' ? `<span class="cnt">${cnt}</span>` : ''}
    </button>`;
  }
  nav.innerHTML = html;
  $$('.item', nav).forEach((b) => b.addEventListener('click', () => {
    state.section = b.dataset.section;
    try { history.replaceState(null, '', '#' + state.section); } catch { /* ignore */ }
    saveDraftMeta({ savedAt: new Date().toISOString(), section: state.section });
    renderNav();
    renderMain();
  }));
}

function sectionCount(id) {
  const c = state.content;
  if (!c) return '';
  switch (id) {
    case 'changelog': return c.changelog?.length ?? 0;
    case 'tips': return c.tips?.length ?? 0;
    case 'dailyTasks': return c.dailyTasks?.length ?? 0;
    case 'signInRewards': return c.signInRewards?.length ?? 0;
    case 'weathers': return Object.keys(c.weathers || {}).length;
    case 'solarTerms': return c.solarTerms?.length ?? 0;
    case 'merchantStock': return c.merchantStock?.length ?? 0;
    default: return '';
  }
}

function isSectionDirty(id) {
  if (!state.content || !state.baseline) return false;
  const map = { changelog: 'changelog', notice: 'notice', tips: 'tips', story: 'story', dailyTasks: 'dailyTasks', signInRewards: 'signInRewards', weathers: 'weathers', solarTerms: 'solarTerms', villageRep: 'villageRep', merchantStock: 'merchantStock', game: 'game' };
  const k = map[id];
  if (!k) return false;
  return JSON.stringify(state.content[k]) !== JSON.stringify(state.baseline[k]);
}

// ------------------------------ 渲染：中间编辑区 ------------------------------
function errorsFor(prefix) {
  return state.validation.errors.filter((e) => e.path === prefix || e.path.startsWith(prefix + '.') || e.path.startsWith(prefix + '['));
}
function warningsFor(prefix) {
  return state.validation.warnings.filter((e) => e.path === prefix || e.path.startsWith(prefix + '.') || e.path.startsWith(prefix + '['));
}
function errBox(prefix) {
  const es = errorsFor(prefix);
  if (!es.length) return '';
  return `<div class="err-text" style="margin-bottom:8px">⚠ ${es.slice(0, 5).map((e) => esc(`${e.path || '根'}：${e.msg}`)).join('<br>⚠ ')}${es.length > 5 ? `<br>…共 ${es.length} 处` : ''}</div>`;
}

const EMBEDS = {
  uikit: {
    title: 'UI 组件库 · xiqiao-ui-kit',
    desc: '像素风 Canvas 组件库实时展示：左侧组件预览，右侧切换主题预设 / 调 token / 导出主题 JSON。',
    src: '../ui-kit/showcase.html',
  },
  demo: {
    title: '场景 Demo · 像素主界面',
    desc: '新像素风主界面与各面板预览（底部标签切换场景；仅演示，不影响正式存档）。',
    src: '../ui-demo/index.html',
  },
};

function renderEmbed(sec) {
  const e = EMBEDS[sec];
  return `
    <div class="embed-bar">
      <div>
        <b>${esc(e.title)}</b>
        <span class="help">${esc(e.desc)}</span>
      </div>
      <span class="spacer"></span>
      <button class="btn sm ghost" data-embed-refresh="${sec}">刷新</button>
      <a class="btn sm" href="${e.src}" target="_blank" rel="noopener">新窗口打开</a>
    </div>
    <iframe class="embed-frame" id="embedFrame" src="${e.src}" title="${esc(e.title)}"></iframe>`;
}

// ------------------------------ 运营数据：仪表盘 / 玩家数据 ----------------------
const EVENT_LABELS = {
  session_start: '进入游戏', session_resume: '继续存档', game_start: '开始新游戏',
  harvest: '收获', water: '浇水', day_advance: '过夜', order_deliver: '交订单',
  harvest_all: '一键收获', buy_tool: '买农机', buy_vehicle: '买车辆', select_vehicle: '换车',
  fish_catch: '钓鱼成功', delivery_done: '送货完成', electro_finish: '电鱼收手',
  electro_disaster: '电鱼翻车', challenge_win: '通关挑战',
};
const eventLabel = (k) => EVENT_LABELS[k] || k;
const shortId = (id) => (id ? `${id.slice(0, 8)}…${id.slice(-4)}` : '—');
const fmtAgo = (ts) => {
  if (!ts) return '—';
  const diff = Date.now() - ts;
  if (diff < 60000) return '刚刚';
  if (diff < 3600000) return `${Math.floor(diff / 60000)} 分钟前`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)} 小时前`;
  return fmtTime(new Date(ts).toISOString());
};
const modeLabel = (m) => (m === 'cozy' ? '悠闲模式' : m === 'challenge' ? '承包挑战' : (m || '—'));

async function loadTelemetry(force = false) {
  const t = state.telemetry;
  if (t.loading) return;
  if (t.loaded && !force) return;
  t.loading = true;
  t.error = null;
  try {
    const [sRes, dRes, eRes] = await Promise.all([
      fetch('../api/telemetry/summary', { cache: 'no-store' }),
      fetch('../api/telemetry/devices?limit=300', { cache: 'no-store' }),
      fetch('../api/telemetry/events?limit=150', { cache: 'no-store' }),
    ]);
    if (!sRes.ok) throw new Error(`HTTP ${sRes.status}`);
    t.summary = await sRes.json();
    t.devices = dRes.ok ? ((await dRes.json()).devices || []) : [];
    t.events = eRes.ok ? ((await eRes.json()).events || []) : [];
    t.ok = true;
  } catch (e) {
    t.ok = false;
    t.error = e && e.message ? e.message : String(e);
    t.summary = null; t.devices = []; t.events = [];
  } finally {
    t.loading = false;
    t.loaded = true;
    if (state.section === 'dashboard' || state.section === 'players') renderMain();
  }
}

function telemetryUnavailableCard() {
  const t = state.telemetry;
  return `
    <div class="card">
      <h3>玩家数据接口不可用 <span class="tag gold">静态托管模式</span></h3>
      <div class="help" style="line-height:1.8">
        当前后台是纯静态打开（没有 <code>/api/telemetry</code> 服务），所以看不到玩家数据。<br>
        • 本地查看：在 <code>farm-game-v2</code> 下运行 <code>node scripts/content_server.mjs --port 8787</code>，再打开 <code>http://127.0.0.1:8787/admin/admin.html</code>。<br>
        • 部署服务器后：把 <code>scripts/content_server.mjs</code> 的接口部署到同域名即可；游戏端也可用 <code>index.html?telemetry=&lt;url&gt;</code> 指定上报地址。<br>
        • 静态托管（GitHub Pages）时游戏端埋点会自动降级为本地排队，不报错、不影响游戏。
      </div>
      ${t.error ? `<div class="err-text" style="margin-top:6px">错误：${esc(t.error)}</div>` : ''}
      <div style="margin-top:10px"><button class="btn" data-act="telemetry-refresh">重试</button></div>
    </div>`;
}

function renderBars(days) {
  const max = Math.max(1, ...days.map((d) => d.active));
  return `<div class="bars">${days.map((d) => `
    <div class="bar-col" title="${esc(d.day)}：${d.active} 位活跃玩家">
      <div class="bar-val">${d.active}</div>
      <div class="bar" style="height:${Math.max(4, Math.round((d.active / max) * 92))}px"></div>
      <div class="bar-label">${esc(String(d.day).slice(5))}</div>
    </div>`).join('')}</div>`;
}

function renderFunnel(funnel) {
  const top = Math.max(1, ...funnel.map((f) => f.n));
  return funnel.map((f, i) => {
    const pct = Math.round((f.n / top) * 100);
    const conv = i > 0 && funnel[i - 1].n ? Math.round((f.n / funnel[i - 1].n) * 100) : null;
    return `<div class="funnel-row">
      <span class="f-step">${esc(f.step)}</span>
      <div class="funnel-bar"><div class="funnel-fill" style="width:${Math.max(2, pct)}%"></div></div>
      <span class="f-n">${f.n}</span>
      <span class="f-conv">${conv === null ? '' : `转化 ${conv}%`}</span>
    </div>`;
  }).join('');
}

function renderEventRows(events, withDevice = false) {
  if (!events.length) return '<div class="empty">还没有事件。</div>';
  return `<div class="event-list">${events.map((e) => `
    <div class="event-row">
      <span class="ev-time">${esc(fmtTime(new Date(e.t).toISOString()).slice(5))}</span>
      <span class="ev-name">${esc(eventLabel(e.event))}</span>
      ${withDevice ? `<span class="ev-dev" title="${esc(e.deviceId)}">${esc(shortId(e.deviceId))}</span>` : ''}
      <span class="ev-props">${esc(Object.entries(e.props || {}).slice(0, 3).map(([k, v]) => `${k}=${typeof v === 'object' ? JSON.stringify(v) : v}`).join(' '))}</span>
    </div>`).join('')}</div>`;
}

function renderDashboard() {
  const t = state.telemetry;
  if (!t.loaded) { loadTelemetry(); return `${head('仪表盘', '玩家活跃、留存与玩法漏斗概览（数据来自游戏端匿名埋点，上报到 <code>/api/telemetry</code>）。')}<div class="card"><div class="help">正在加载玩家数据…</div></div>`; }
  if (!t.ok) return head('仪表盘', '玩家活跃、留存与玩法漏斗概览。') + telemetryUnavailableCard() + renderContentStatusCards();
  const s = t.summary || {};
  const total = s.totalDevices || 0;
  const cards = [
    ['玩家设备总数', total, `累计 ${s.sessions || 0} 次会话`],
    ['今日活跃', s.activeToday || 0, `近 24 小时有上报`],
    ['今日新增', s.newToday || 0, `首次进入的玩家`],
    ['回访玩家', s.returning || 0, `活跃 ≥ 2 天`],
    ['平均游戏天数', s.avgDay || 0, `按最新存档快照`],
    ['平均等级', s.avgLevel || 0, `按最新存档快照`],
  ];
  return `
    ${head('仪表盘', '玩家活跃、留存与玩法漏斗概览（数据来自游戏端匿名埋点，上报到 <code>/api/telemetry</code>）。')}
    <div class="stat-grid">
      ${cards.map(([label, val, hint]) => `<div class="stat-card"><div class="stat-label">${esc(label)}</div><div class="stat-val">${esc(val)}</div><div class="stat-hint">${esc(hint)}</div></div>`).join('')}
    </div>
    <div class="card">
      <h3>近 7 天活跃玩家 <span class="hint">按天去重设备数</span> <span class="spacer"></span><button class="btn sm ghost" data-act="telemetry-refresh">刷新</button></h3>
      ${renderBars(s.days || [])}
    </div>
    <div class="row2" style="gap:14px">
      <div class="card" style="margin-bottom:14px">
        <h3>玩法漏斗 <span class="hint">出现过对应事件的设备数</span></h3>
        ${renderFunnel(s.funnel || [])}
      </div>
      <div class="card" style="margin-bottom:14px">
        <h3>模式分布 <span class="hint">最新存档快照</span></h3>
        <div class="funnel-row"><span class="f-step">承包挑战</span><div class="funnel-bar"><div class="funnel-fill" style="width:${Math.max(2, Math.round(((s.modeDist?.challenge || 0) / Math.max(1, total)) * 100))}%"></div></div><span class="f-n">${s.modeDist?.challenge || 0}</span><span class="f-conv"></span></div>
        <div class="funnel-row"><span class="f-step">悠闲模式</span><div class="funnel-bar"><div class="funnel-fill" style="width:${Math.max(2, Math.round(((s.modeDist?.cozy || 0) / Math.max(1, total)) * 100))}%"></div></div><span class="f-n">${s.modeDist?.cozy || 0}</span><span class="f-conv"></span></div>
        <div class="help" style="margin-top:8px">平均金币：${s.avgCoins || 0}　·　事件类型：${Object.keys(s.byEvent || {}).length} 种</div>
      </div>
    </div>
    <div class="card">
      <h3>最近事件 <span class="hint">最新 15 条</span></h3>
      ${renderEventRows((s.recentEvents || []).slice(0, 15), true)}
    </div>
    ${renderContentStatusCards()}`;
}

function renderContentStatusCards() {
  const c = state.content;
  const v = state.validation;
  const diffs = diffContent(state.baseline, c).filter((p) => !['updatedAt', 'contentVersion'].includes(p));
  const meta = loadDraftMeta();
  const dirtySections = SECTIONS.filter((s) => isSectionDirty(s.id));
  return `
    <div class="card">
      <h3>内容发布状态</h3>
      <div class="row3">
        <div><div class="help">内容来源</div><b>${state.contentSource === 'draft' ? '本地草稿（未发布）' : state.contentSource === 'remote' ? 'config/content.json' : '代码内置默认'}</b></div>
        <div><div class="help">内容版本</div><b>${esc(c.contentVersion || '—')}</b></div>
        <div><div class="help">草稿保存时间</div><b>${meta?.savedAt ? fmtTime(meta.savedAt) : '—'}</b></div>
      </div>
      <div class="help" style="margin-top:8px">校验：${v.ok ? '<span class="tag green">通过</span>' : `<span class="tag red">${v.errors.length} 处错误</span>`}　相对已发布版本：<b>${diffs.length}</b> 处改动${dirtySections.length ? `（${dirtySections.map((s) => esc(s.label)).join('、')}）` : ''}</div>
    </div>`;
}

function renderPlayers() {
  const t = state.telemetry;
  if (!t.loaded) { loadTelemetry(); return `${head('玩家数据', '匿名设备维度的玩家列表：等级、天数、金币与最近行为。')}<div class="card"><div class="help">正在加载玩家数据…</div></div>`; }
  if (!t.ok) return head('玩家数据', '匿名设备维度的玩家列表：等级、天数、金币与最近行为。') + telemetryUnavailableCard();
  const q = state.playerQuery.trim().toLowerCase();
  let list = t.devices || [];
  if (q) list = list.filter((d) => d.deviceId.toLowerCase().includes(q));
  const sel = state.playerSelected ? (t.devices || []).find((d) => d.deviceId === state.playerSelected) : null;
  const selEvents = sel ? (t.events || []).filter((e) => e.deviceId === sel.deviceId).slice(-20).reverse() : [];
  return `
    ${head('玩家数据', '匿名设备维度的玩家列表：等级、天数、金币与最近行为。数据只包含游戏行为与存档摘要，不含任何个人信息。')}
    <div class="card">
      <h3>玩家列表 <span class="hint">共 ${t.devices.length} 位设备</span> <span class="spacer"></span>
        <input type="text" id="playerSearch" placeholder="搜索设备 ID…" value="${esc(state.playerQuery)}" style="width:220px" />
        <button class="btn sm ghost" data-act="telemetry-refresh">刷新</button>
      </h3>
      ${list.length ? `
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>设备</th><th>最后活跃</th><th>模式</th><th>天数</th><th>等级</th><th>金币</th><th>收获</th><th>订单</th><th>会话</th><th></th></tr></thead>
          <tbody>
            ${list.slice(0, 200).map((d) => {
              const sn = d.snapshot || {};
              return `<tr class="${state.playerSelected === d.deviceId ? 'on' : ''}">
                <td title="${esc(d.deviceId)}"><code>${esc(shortId(d.deviceId))}</code></td>
                <td>${esc(fmtAgo(d.lastSeen))}</td>
                <td>${esc(modeLabel(sn.mode))}</td>
                <td>${esc(sn.day ?? '—')}</td>
                <td>Lv.${esc(sn.level ?? '—')}</td>
                <td>${esc(sn.coins ?? '—')}</td>
                <td>${esc(sn.stats?.harvests ?? '—')}</td>
                <td>${esc(sn.stats?.ordersDone ?? '—')}</td>
                <td>${esc(d.sessions || 0)}</td>
                <td><button class="btn sm" data-act="player-view" data-id="${esc(d.deviceId)}">查看</button></td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>` : '<div class="empty">没有匹配的玩家。</div>'}
    </div>
    ${sel ? `
    <div class="card">
      <h3>玩家详情 <span class="hint"><code>${esc(sel.deviceId)}</code></span> <span class="spacer"></span><button class="btn sm ghost" data-act="player-close">收起</button></h3>
      <div class="row3">
        <div><div class="help">首次进入</div><b>${esc(fmtTime(new Date(sel.firstSeen).toISOString()))}</b></div>
        <div><div class="help">最后活跃</div><b>${esc(fmtTime(new Date(sel.lastSeen).toISOString()))}</b></div>
        <div><div class="help">活跃天数 / 会话</div><b>${sel.days?.length || 0} 天 / ${sel.sessions || 0} 次</b></div>
      </div>
      <div class="row3" style="margin-top:10px">
        <div><div class="help">模式</div><b>${esc(modeLabel(sel.snapshot?.mode))}</b></div>
        <div><div class="help">第 N 天 / 等级</div><b>第 ${esc(sel.snapshot?.day ?? '—')} 天 · Lv.${esc(sel.snapshot?.level ?? '—')}</b></div>
        <div><div class="help">金币 / 庄园积分</div><b>${esc(sel.snapshot?.coins ?? '—')} 金币 · ${esc(sel.snapshot?.estatePts ?? '—')} 分</b></div>
      </div>
      <div class="row3" style="margin-top:10px">
        <div><div class="help">收获 / 订单 / 钓鱼</div><b>${esc(sel.snapshot?.stats?.harvests ?? 0)} / ${esc(sel.snapshot?.stats?.ordersDone ?? 0)} / ${esc(sel.snapshot?.stats?.fishCaught ?? 0)}</b></div>
        <div><div class="help">远征 / 送货</div><b>${esc(sel.snapshot?.stats?.expeditions ?? 0)} / ${esc(sel.snapshot?.stats?.deliveries ?? 0)}</b></div>
        <div><div class="help">已购农机 / 车辆</div><b>${esc((sel.snapshot?.tools || []).join('、') || '无')} / ${esc((sel.snapshot?.vehicles || []).join('、') || '无')}</b></div>
      </div>
      <h3 style="margin-top:14px">最近事件 <span class="hint">${selEvents.length} 条</span></h3>
      ${renderEventRows(selEvents, false)}
    </div>` : ''}`;
}

function renderMain() {
  const main = $('#main');
  const sec = state.section;
  if (EMBEDS[sec]) {
    main.classList.add('embed');
    document.body.classList.add('embed-mode');
    main.innerHTML = renderEmbed(sec);
    const rf = $('[data-embed-refresh]', main);
    if (rf) rf.addEventListener('click', () => {
      const f = $('#embedFrame', main);
      if (f) f.src = f.src.split('?')[0] + '?_=' + Date.now();
    });
    return;
  }
  main.classList.remove('embed');
  document.body.classList.remove('embed-mode');
  const renderers = {
    dashboard: renderDashboard, players: renderPlayers,
    overview: renderOverview, changelog: renderChangelog, notice: renderNotice, tips: renderTips, story: renderStory,
    dailyTasks: renderDailyTasks, signInRewards: renderSignInRewards, weathers: renderWeathers, solarTerms: renderSolarTerms,
    villageRep: renderVillageRep, merchantStock: renderMerchantStock, game: renderGame, json: renderJson,
  };
  main.innerHTML = (renderers[sec] || renderOverview)();
  bindMain();
  main.scrollTop = 0;
}

function head(title, desc) {
  return `<h1>${esc(title)}</h1><p class="desc">${desc}</p>`;
}

function renderOverview() {
  const c = state.content;
  const v = state.validation;
  const diffs = diffContent(state.baseline, c).filter((p) => !['updatedAt', 'contentVersion'].includes(p));
  const meta = loadDraftMeta();
  const dirtySections = SECTIONS.filter((s) => isSectionDirty(s.id));
  return `
    ${head('内容管理概览', '这里维护游戏内可热更新的内容与配置：公告、提示、任务、天气、货单等。游戏启动时读取 <code>config/content.json</code>，网络失败自动回退内置默认。')}
    <div class="card">
      <h3>当前状态</h3>
      <div class="row3">
        <div><div class="help">内容来源</div><b>${state.contentSource === 'draft' ? '本地草稿（未发布）' : state.contentSource === 'remote' ? 'config/content.json' : '代码内置默认'}</b></div>
        <div><div class="help">内容版本</div><b>${esc(c.contentVersion || '—')}</b></div>
        <div><div class="help">草稿保存时间</div><b>${meta?.savedAt ? fmtTime(meta.savedAt) : '—'}</b></div>
      </div>
    </div>
    <div class="card">
      <h3>校验结果 ${v.ok ? '<span class="tag green">通过</span>' : `<span class="tag red">${v.errors.length} 处错误</span>`} ${v.warnings.length ? `<span class="tag gold">${v.warnings.length} 条提醒</span>` : ''}</h3>
      ${v.ok && !v.warnings.length ? '<div class="help">没有发现问题，可以发布。</div>' : ''}
      ${v.errors.length ? `<div class="err-text">${v.errors.map((e) => `• ${esc(e.path || '根')}：${esc(e.msg)}`).join('<br>')}</div>` : ''}
      ${v.warnings.length ? `<div class="help" style="margin-top:6px">${v.warnings.map((e) => `• ${esc(e.path || '根')}：${esc(e.msg)}`).join('<br>')}</div>` : ''}
    </div>
    <div class="card">
      <h3>相对已发布版本的改动 <span class="hint">${diffs.length} 处</span></h3>
      ${diffs.length ? `<div class="diff-list">${diffs.slice(0, 60).map((p) => `<span class="add">~ ${esc(p)}</span>`).join('<br>')}${diffs.length > 60 ? `<br>…共 ${diffs.length} 处` : ''}</div>` : '<div class="help">没有改动。</div>'}
      ${dirtySections.length ? `<div class="help" style="margin-top:8px">未发布的栏目：${dirtySections.map((s) => `<span class="tag gold">${esc(s.label)}</span>`).join(' ')}</div>` : ''}
    </div>
    <div class="card">
      <h3>内容包字段</h3>
      <div class="help" style="line-height:1.9">
        <span class="tag">changelog</span> 版本更新公告（游戏公告面板 & 版本更新自动弹）<br>
        <span class="tag">notice</span> 公告栏顶部置顶通知（类型 / 标题 / 正文 / 日期）<br>
        <span class="tag">tips</span> 游戏内随机提示文案<br>
        <span class="tag">story</span> 开场引导故事（挑战 / 悠闲）<br>
        <span class="tag">dailyTasks</span> 每日任务（id / 名称 / 目标 / 金币 / 经验）<br>
        <span class="tag">signInRewards</span> 7 天签到奖励<br>
        <span class="tag">weathers</span> 天气名称 / 简述 / 说明<br>
        <span class="tag">solarTerms</span> 节气名称 / 当令作物 / 说明<br>
        <span class="tag">villageRep</span> 村誉增长与头衔<br>
        <span class="tag">merchantStock</span> 行商每日特供货单<br>
        <span class="tag">game</span> 标题 / 副标题 / 起始金币 / 每日次数等展示与运营参数
      </div>
    </div>`;
}

function renderChangelog() {
  const list = state.content.changelog || [];
  return `
    ${head('游戏公告', '对应游戏内「游戏公告」面板与版本更新自动弹窗。第一条视为当前版本；<code>version</code> 与 <code>GAME.version</code> 不一致时旧存档进入游戏会自动弹公告。')}
    ${errBox('changelog')}
    <div class="card">
      <h3>公告条目 <span class="hint">${list.length} 条，第一条为当前版本</span> <span class="spacer"></span>
        <button class="btn sm" data-act="cl-add-top">＋ 在最前添加新版本</button></h3>
      ${list.map((e, i) => `
        <div class="list-item" data-idx="${i}">
          <div class="item-head">
            <span class="idx">#${i + 1}${i === 0 ? ' · 当前版本' : ''}</span>
            <span class="spacer"></span>
            ${i > 0 ? `<button class="btn sm ghost" data-act="cl-up" data-idx="${i}">↑ 上移</button>` : ''}
            ${i < list.length - 1 ? `<button class="btn sm ghost" data-act="cl-down" data-idx="${i}">↓ 下移</button>` : ''}
            <button class="btn sm danger" data-act="cl-del" data-idx="${i}">删除</button>
          </div>
          <div class="row3">
            <div class="field"><label>版本号 <span class="req">*</span></label><input type="text" data-bind="changelog.${i}.version" value="${esc(e.version)}" placeholder="2.8.0" /></div>
            <div class="field"><label>日期</label><input type="date" data-bind="changelog.${i}.date" value="${esc(e.date || '')}" /></div>
            <div class="field"><label>标题 <span class="req">*</span></label><input type="text" data-bind="changelog.${i}.title" value="${esc(e.title)}" placeholder="这次更新了什么" /></div>
          </div>
          <div class="field"><label>更新条目 <span class="req">*</span>（每行一条）</label>
            <textarea data-bind="changelog.${i}.items" data-type="lines" placeholder="每行一条更新说明">${esc((e.items || []).join('\n'))}</textarea>
          </div>
        </div>`).join('')}
      ${!list.length ? '<div class="empty">还没有公告，点右上角「添加新版本」。</div>' : ''}
    </div>`;
}

function renderNotice() {
  const n = state.content.notice || {};
  return `
    ${head('置顶公告', '显示在游戏内「公告栏」面板最顶部（订单列表上方）。适合活动预告、维护提醒、节日祝福等临时信息；关闭后不显示。')}
    ${errBox('notice')}
    <div class="card">
      <h3>置顶通知</h3>
      <div class="field"><label class="inline"><input type="checkbox" data-bind="notice.enabled" ${n.enabled ? 'checked' : ''} /> 启用置顶公告</label></div>
      <div class="row2">
        <div class="field"><label>类型</label>
          <select data-bind="notice.kind">
            <option value="info" ${n.kind === 'info' ? 'selected' : ''}>info · 普通通知（绿）</option>
            <option value="event" ${n.kind === 'event' ? 'selected' : ''}>event · 活动（金）</option>
            <option value="warning" ${n.kind === 'warning' ? 'selected' : ''}>warning · 提醒（红）</option>
          </select>
        </div>
        <div class="field"><label>日期</label><input type="date" data-bind="notice.date" value="${esc(n.date || '')}" /></div>
      </div>
      <div class="field"><label>标题</label><input type="text" data-bind="notice.title" value="${esc(n.title || '')}" placeholder="例如：周末双倍经验" /></div>
      <div class="field"><label>正文（最多两行显示）</label><textarea data-bind="notice.body" placeholder="活动说明…">${esc(n.body || '')}</textarea></div>
      <div class="help">提示：公告栏面板里最多显示 2 行正文，超出会被截断；建议 60 字以内。</div>
    </div>`;
}

function renderTips() {
  const tips = state.content.tips || [];
  return `
    ${head('提示文案', '游戏内轮播/随机展示的小提示（读取时取一条展示）。')}
    ${errBox('tips')}
    <div class="card">
      <h3>提示列表 <span class="hint">${tips.length} 条</span> <span class="spacer"></span><button class="btn sm" data-act="tips-add">＋ 添加</button></h3>
      ${tips.map((t, i) => `
        <div class="field" data-idx="${i}">
          <label>#${i + 1} <button class="btn sm ghost" data-act="tips-del" data-idx="${i}" style="float:right">删除</button></label>
          <input type="text" data-bind="tips.${i}" value="${esc(t)}" />
        </div>`).join('')}
      ${!tips.length ? '<div class="empty">暂无提示。</div>' : ''}
    </div>`;
}

function renderStory() {
  const st = state.content.story || {};
  const block = (mode, label) => `
    <div class="card">
      <h3>${esc(label)} <span class="hint">story.${mode}</span></h3>
      <div class="field"><label>故事段落（每行一段）</label>
        <textarea data-bind="story.${mode}" data-type="lines" style="min-height:120px">${esc((st[mode] || []).join('\n'))}</textarea>
      </div>
    </div>`;
  return `
    ${head('开场故事', '新游戏「回村第一天」引导面板里的故事文字，分挑战模式与悠闲模式。')}
    ${errBox('story')}
    ${block('challenge', '承包挑战')}
    ${block('cozy', '悠闲模式')}`;
}

function renderDailyTasks() {
  const list = state.content.dailyTasks || [];
  return `
    ${head('每日任务', '公告栏「每日任务」区块与过夜重置逻辑都读取这里的定义。任务 id 是进度统计键，不能重复；<code>target</code> 为目标次数。')}
    ${errBox('dailyTasks')}
    <div class="card">
      <h3>任务列表 <span class="hint">${list.length} 个</span> <span class="spacer"></span><button class="btn sm" data-act="dt-add">＋ 添加任务</button></h3>
      ${list.map((t, i) => `
        <div class="list-item" data-idx="${i}">
          <div class="item-head">
            <span class="idx">#${i + 1}</span><span class="spacer"></span>
            <button class="btn sm danger" data-act="dt-del" data-idx="${i}">删除</button>
          </div>
          <div class="row2">
            <div class="field"><label>ID <span class="req">*</span></label><input type="text" data-bind="dailyTasks.${i}.id" value="${esc(t.id)}" placeholder="harvest" /></div>
            <div class="field"><label>名称 <span class="req">*</span></label><input type="text" data-bind="dailyTasks.${i}.name" value="${esc(t.name)}" placeholder="收获 4 次作物" /></div>
          </div>
          <div class="row3">
            <div class="field"><label>目标次数 <span class="req">*</span></label><input type="number" min="1" data-bind="dailyTasks.${i}.target" data-type="num" value="${esc(t.target)}" /></div>
            <div class="field"><label>金币 <span class="req">*</span></label><input type="number" min="0" data-bind="dailyTasks.${i}.coins" data-type="num" value="${esc(t.coins)}" /></div>
            <div class="field"><label>经验 <span class="req">*</span></label><input type="number" min="0" data-bind="dailyTasks.${i}.xp" data-type="num" value="${esc(t.xp)}" /></div>
          </div>
        </div>`).join('')}
      ${!list.length ? '<div class="empty">暂无每日任务。</div>' : ''}
      <div class="help">已有任务 id（如 harvest / water / order / fish / expedition）与代码里的进度统计绑定；新增 id 不会自动累计进度，除非代码支持。</div>
    </div>`;
}

function renderSignInRewards() {
  const list = state.content.signInRewards || [];
  return `
    ${head('签到奖励', '7 天一轮的每日签到奖励（公告栏「每日签到」区块）。')}
    ${errBox('signInRewards')}
    <div class="card">
      <h3>奖励列表 <span class="hint">${list.length} 天</span> <span class="spacer"></span><button class="btn sm" data-act="si-add">＋ 添加一天</button></h3>
      ${list.map((r, i) => `
        <div class="list-item" data-idx="${i}">
          <div class="item-head"><span class="idx">第 ${i + 1} 天</span><span class="spacer"></span><button class="btn sm danger" data-act="si-del" data-idx="${i}">删除</button></div>
          <div class="row2">
            <div class="field"><label>金币 <span class="req">*</span></label><input type="number" min="0" data-bind="signInRewards.${i}.coins" data-type="num" value="${esc(r.coins)}" /></div>
            <div class="field"><label>饵料（可选）</label><input type="number" min="0" data-bind="signInRewards.${i}.feed" data-type="num" value="${esc(r.feed ?? 0)}" /></div>
          </div>
        </div>`).join('')}
    </div>`;
}

function renderWeathers() {
  const ws = state.content.weathers || {};
  const ids = Object.keys(ws);
  return `
    ${head('天气', '顶栏天气标签与过夜结算读取这里的名称/简述/说明；<code>sunny</code> 是默认天气必须保留，其余 id 与代码逻辑绑定（rainy / windy）。')}
    ${errBox('weathers')}
    ${ids.map((id) => {
      const w = ws[id] || {};
      return `<div class="card">
        <h3>${esc(id)} ${id === 'sunny' ? '<span class="tag green">默认</span>' : ''} ${['rainy', 'windy'].includes(id) ? '<span class="tag">逻辑已绑定</span>' : '<span class="tag gold">自定义 id 仅展示</span>'}</h3>
        <div class="row2">
          <div class="field"><label>名称 <span class="req">*</span></label><input type="text" data-bind="weathers.${id}.name" value="${esc(w.name || '')}" /></div>
          <div class="field"><label>简述 <span class="req">*</span></label><input type="text" data-bind="weathers.${id}.short" value="${esc(w.short || '')}" placeholder="订单 +10%" /></div>
        </div>
        <div class="field"><label>说明</label><textarea data-bind="weathers.${id}.desc">${esc(w.desc || '')}</textarea></div>
      </div>`;
    }).join('')}`;
}

function renderSolarTerms() {
  const list = state.content.solarTerms || [];
  return `
    ${head('节气', '每 7 天切换一个节气；<code>crops</code> 为当令作物 id（收获金币 +15%），显示在顶栏与播种面板。')}
    ${errBox('solarTerms')}
    <div class="card">
      <h3>节气列表 <span class="hint">${list.length} 个</span> <span class="spacer"></span><button class="btn sm" data-act="st-add">＋ 添加节气</button></h3>
      ${list.map((t, i) => `
        <div class="list-item" data-idx="${i}">
          <div class="item-head"><span class="idx">#${i + 1}</span><span class="spacer"></span><button class="btn sm danger" data-act="st-del" data-idx="${i}">删除</button></div>
          <div class="row2">
            <div class="field"><label>ID</label><input type="text" data-bind="solarTerms.${i}.id" value="${esc(t.id || '')}" /></div>
            <div class="field"><label>名称 <span class="req">*</span></label><input type="text" data-bind="solarTerms.${i}.name" value="${esc(t.name || '')}" /></div>
          </div>
          <div class="field"><label>当令作物（逗号分隔的作物 id）</label><input type="text" data-bind="solarTerms.${i}.crops" data-type="csv" value="${esc((t.crops || []).join(', '))}" placeholder="radish, lettuce, rice" /></div>
          <div class="field"><label>说明</label><textarea data-bind="solarTerms.${i}.desc">${esc(t.desc || '')}</textarea></div>
        </div>`).join('')}
    </div>`;
}

function renderVillageRep() {
  const v = state.content.villageRep || {};
  const titles = v.titles || [];
  return `
    ${head('村誉', '订单/送货的村誉增长、高口碑加成与头衔（公告栏副标题与交单结算使用）。')}
    ${errBox('villageRep')}
    <div class="card">
      <h3>数值</h3>
      <div class="row2">
        <div class="field"><label>交单村誉</label><input type="number" data-bind="villageRep.orderGain" data-type="num" value="${esc(v.orderGain)}" /></div>
        <div class="field"><label>送货村誉</label><input type="number" data-bind="villageRep.deliveryGain" data-type="num" value="${esc(v.deliveryGain)}" /></div>
        <div class="field"><label>口碑加成门槛</label><input type="number" data-bind="villageRep.orderBonusThreshold" data-type="num" value="${esc(v.orderBonusThreshold)}" /></div>
        <div class="field"><label>口碑加成比例（0.10 = +10%）</label><input type="number" step="0.01" data-bind="villageRep.orderBonusRate" data-type="num" value="${esc(v.orderBonusRate)}" /></div>
      </div>
    </div>
    <div class="card">
      <h3>头衔 <span class="hint">${titles.length} 级</span> <span class="spacer"></span><button class="btn sm" data-act="vr-add">＋ 添加头衔</button></h3>
      ${titles.map((t, i) => `
        <div class="list-item" data-idx="${i}">
          <div class="item-head"><span class="idx">#${i + 1}</span><span class="spacer"></span><button class="btn sm danger" data-act="vr-del" data-idx="${i}">删除</button></div>
          <div class="row2">
            <div class="field"><label>最低村誉</label><input type="number" data-bind="villageRep.titles.${i}.min" data-type="num" value="${esc(t.min)}" /></div>
            <div class="field"><label>头衔名</label><input type="text" data-bind="villageRep.titles.${i}.name" value="${esc(t.name)}" /></div>
          </div>
        </div>`).join('')}
    </div>`;
}

function renderMerchantStock() {
  const list = state.content.merchantStock || [];
  return `
    ${head('行商货单', '行商老赵每日特供池（每天按日期种子抽 3 个上架）。<code>kind</code> 支持 seed / bait；<code>refId</code> 对应作物或饵料 id。')}
    ${errBox('merchantStock')}
    <div class="card">
      <h3>货品 <span class="hint">${list.length} 个</span> <span class="spacer"></span><button class="btn sm" data-act="ms-add">＋ 添加货品</button></h3>
      ${list.map((it, i) => `
        <div class="list-item" data-idx="${i}">
          <div class="item-head"><span class="idx">#${i + 1}</span><span class="spacer"></span><button class="btn sm danger" data-act="ms-del" data-idx="${i}">删除</button></div>
          <div class="row3">
            <div class="field"><label>ID <span class="req">*</span></label><input type="text" data-bind="merchantStock.${i}.id" value="${esc(it.id)}" /></div>
            <div class="field"><label>名称 <span class="req">*</span></label><input type="text" data-bind="merchantStock.${i}.name" value="${esc(it.name)}" /></div>
            <div class="field"><label>类型 <span class="req">*</span></label>
              <select data-bind="merchantStock.${i}.kind">
                <option value="seed" ${it.kind === 'seed' ? 'selected' : ''}>seed · 种子</option>
                <option value="bait" ${it.kind === 'bait' ? 'selected' : ''}>bait · 饵料</option>
              </select>
            </div>
          </div>
          <div class="row3">
            <div class="field"><label>引用 ID <span class="req">*</span></label><input type="text" data-bind="merchantStock.${i}.refId" value="${esc(it.refId)}" placeholder="strawberry / shrimp" /></div>
            <div class="field"><label>数量 <span class="req">*</span></label><input type="number" min="1" data-bind="merchantStock.${i}.qty" data-type="num" value="${esc(it.qty)}" /></div>
            <div class="field"><label>售价 <span class="req">*</span></label><input type="number" min="0" data-bind="merchantStock.${i}.price" data-type="num" value="${esc(it.price)}" /></div>
          </div>
          <div class="row2">
            <div class="field"><label>原价（展示用）</label><input type="number" min="0" data-bind="merchantStock.${i}.base" data-type="num" value="${esc(it.base ?? it.price)}" /></div>
            <div class="field"><label>每日限购</label><input type="number" min="1" data-bind="merchantStock.${i}.limit" data-type="num" value="${esc(it.limit ?? 1)}" /></div>
          </div>
          <div class="field"><label>说明</label><input type="text" data-bind="merchantStock.${i}.desc" value="${esc(it.desc || '')}" /></div>
        </div>`).join('')}
    </div>`;
}

function renderGame() {
  const g = state.content.game || {};
  return `
    ${head('基础配置', '展示与运营类参数。版本号、存档 key 等代码级常量不开放修改，避免破坏存档兼容。')}
    ${errBox('game')}
    <div class="card">
      <h3>标题与数值</h3>
      <div class="row2">
        <div class="field"><label>游戏标题</label><input type="text" data-bind="game.title" value="${esc(g.title || '')}" /></div>
        <div class="field"><label>副标题</label><input type="text" data-bind="game.subtitle" value="${esc(g.subtitle || '')}" /></div>
        <div class="field"><label>起始金币</label><input type="number" min="0" data-bind="game.startCoins" data-type="num" value="${esc(g.startCoins ?? 100)}" /></div>
        <div class="field"><label>每日远征次数</label><input type="number" min="0" data-bind="game.dailyExpeditions" data-type="num" value="${esc(g.dailyExpeditions ?? 2)}" /></div>
        <div class="field"><label>每日转盘次数</label><input type="number" min="0" data-bind="game.dailyWheelSpins" data-type="num" value="${esc(g.dailyWheelSpins ?? 5)}" /></div>
        <div class="field"><label>鱼塘每次收获条数</label><input type="number" min="0" data-bind="game.fishPerPondHarvest" data-type="num" value="${esc(g.fishPerPondHarvest ?? 2)}" /></div>
      </div>
      <div class="help">注意：起始金币只在「新开档」时生效；已有存档不受影响。</div>
    </div>`;
}

function renderJson() {
  return `
    ${head('原始 JSON', '直接编辑完整内容包（高级用法）。修改后点「应用 JSON」会做 schema 校验并刷新左侧计数。')}
    <div class="card">
      <h3>content.json</h3>
      <textarea id="jsonEditor" class="json-box" spellcheck="false">${esc(JSON.stringify(state.content, null, 2))}</textarea>
      <div style="margin-top:10px; display:flex; gap:8px">
        <button class="btn primary" data-act="json-apply">应用 JSON</button>
        <button class="btn" data-act="json-format">格式化</button>
        <button class="btn ghost" data-act="json-reset-baseline">恢复为已发布版本</button>
      </div>
    </div>`;
}

// ------------------------------ 绑定：编辑事件 ---------------------------------
function setPath(obj, path, value) {
  const parts = path.split('.');
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    const k = /^\d+$/.test(parts[i]) ? Number(parts[i]) : parts[i];
    if (cur[k] === undefined || cur[k] === null) cur[k] = {};
    cur = cur[k];
  }
  const last = parts[parts.length - 1];
  cur[/^\d+$/.test(last) ? Number(last) : last] = value;
}

function bindMain() {
  const main = $('#main');
  // 玩家搜索（输入时不重绘整页，只触发列表重绘）
  const ps = $('#playerSearch', main);
  if (ps) {
    let timer = null;
    ps.addEventListener('input', () => {
      state.playerQuery = ps.value;
      clearTimeout(timer);
      timer = setTimeout(() => {
        const pos = ps.selectionStart;
        renderMain();
        const next = $('#playerSearch');
        if (next) { next.focus(); try { next.setSelectionRange(pos, pos); } catch { /* ignore */ } }
      }, 220);
    });
  }
  // 通用 data-bind 输入
  $$('[data-bind]', main).forEach((el) => {
    const handler = () => {
      const path = el.dataset.bind;
      let v;
      if (el.type === 'checkbox') v = el.checked;
      else if (el.dataset.type === 'num') v = el.value === '' ? 0 : Number(el.value);
      else if (el.dataset.type === 'lines') v = el.value.split('\n').map((s) => s.trim()).filter(Boolean);
      else if (el.dataset.type === 'csv') v = el.value.split(',').map((s) => s.trim()).filter(Boolean);
      else v = el.value;
      setPath(state.content, path, v);
      validateNow();
      touchContent();
      // 只更新导航/侧栏/错误提示，不重绘当前输入框（保持焦点）
      renderNav();
      const box = $('#inlineErr');
      if (box) box.innerHTML = errBox(path.split('.')[0]);
    };
    el.addEventListener('input', handler);
    el.addEventListener('change', handler);
  });

  // 点击动作
  $$('[data-act]', main).forEach((btn) => btn.addEventListener('click', () => {
    const act = btn.dataset.act;
    const idx = btn.dataset.idx !== undefined ? Number(btn.dataset.idx) : -1;
    const c = state.content;
    switch (act) {
      // changelog
      case 'cl-add-top':
        c.changelog.unshift({ version: '', date: today(), title: '', items: [''] });
        break;
      case 'cl-del': c.changelog.splice(idx, 1); break;
      case 'cl-up': if (idx > 0) { const [x] = c.changelog.splice(idx, 1); c.changelog.splice(idx - 1, 0, x); } break;
      case 'cl-down': if (idx < c.changelog.length - 1) { const [x] = c.changelog.splice(idx, 1); c.changelog.splice(idx + 1, 0, x); } break;
      // tips
      case 'tips-add': c.tips.push(''); break;
      case 'tips-del': c.tips.splice(idx, 1); break;
      // dailyTasks
      case 'dt-add': c.dailyTasks.push({ id: '', name: '', target: 1, coins: 10, xp: 5 }); break;
      case 'dt-del': c.dailyTasks.splice(idx, 1); break;
      // signInRewards
      case 'si-add': c.signInRewards.push({ coins: 20 }); break;
      case 'si-del': c.signInRewards.splice(idx, 1); break;
      // solarTerms
      case 'st-add': c.solarTerms.push({ id: '', name: '', crops: [], desc: '' }); break;
      case 'st-del': c.solarTerms.splice(idx, 1); break;
      // villageRep titles
      case 'vr-add': c.villageRep.titles.push({ min: 0, name: '' }); break;
      case 'vr-del': c.villageRep.titles.splice(idx, 1); break;
      // merchantStock
      case 'ms-add': c.merchantStock.push({ id: '', kind: 'seed', refId: '', name: '', qty: 1, price: 10, base: 10, limit: 1, desc: '' }); break;
      case 'ms-del': c.merchantStock.splice(idx, 1); break;
      // 运营数据
      case 'telemetry-refresh':
        state.telemetry.loaded = false;
        loadTelemetry(true);
        return;
      case 'player-view':
        state.playerSelected = btn.dataset.id || null;
        renderMain();
        return;
      case 'player-close':
        state.playerSelected = null;
        renderMain();
        return;
      // json
      case 'json-apply': {
        try {
          const parsed = JSON.parse($('#jsonEditor').value);
          state.content = sanitizeContent(parsed);
          validateNow();
          saveDraft(state.content);
          renderNav(); renderMain(); renderSide();
          toast(validateNow().ok ? 'JSON 已应用' : 'JSON 已应用，但有校验错误', !validateNow().ok);
        } catch (e) { toast('JSON 解析失败：' + e.message, true); }
        return;
      }
      case 'json-format': {
        try { $('#jsonEditor').value = JSON.stringify(JSON.parse($('#jsonEditor').value), null, 2); toast('已格式化'); }
        catch (e) { toast('JSON 解析失败：' + e.message, true); }
        return;
      }
      case 'json-reset-baseline':
        if (confirm('放弃所有未发布的修改，恢复为已发布版本？')) {
          state.content = clone(state.baseline);
          validateNow(); saveDraft(state.content);
          renderNav(); renderMain(); renderSide();
          toast('已恢复为已发布版本');
        }
        return;
      default: return;
    }
    validateNow();
    touchContent();
    renderNav();
    renderMain();
  }));
}

// ------------------------------ 渲染：右侧预览 + 发布 -------------------------
function renderSide() {
  const side = $('#side');
  const v = state.validation;
  const dirty = diffContent(state.baseline, state.content).filter((p) => !['updatedAt', 'contentVersion'].includes(p));
  side.innerHTML = `
    <div class="side-tabs">
      <button data-tab="preview" class="${state.sideTab === 'preview' ? 'on' : ''}">游戏内预览</button>
      <button data-tab="publish" class="${state.sideTab === 'publish' ? 'on' : ''}">发布</button>
    </div>
    <div class="side-body">
      ${state.sideTab === 'preview' ? renderPreviewTab() : renderPublishTab(v, dirty)}
    </div>`;
  $$('.side-tabs button', side).forEach((b) => b.addEventListener('click', () => { state.sideTab = b.dataset.tab; renderSide(); }));
  if (state.sideTab === 'preview') bindPreview(); else bindPublish();
}

function renderPreviewTab() {
  const meta = loadDraftMeta();
  const url = `../index.html?content=preview&preview=orders&_=${meta?.savedAt ? encodeURIComponent(meta.savedAt) : Date.now()}`;
  return `
    <div class="card" style="padding:10px 12px">
      <h3 style="margin-bottom:6px">游戏内只读预览 <span class="hint">不改存档</span></h3>
      <div class="preview-tools">
        <button class="btn sm" data-pv="orders">公告栏（含置顶公告）</button>
        <button class="btn sm" data-pv="changelog">游戏公告</button>
        <button class="btn sm" data-pv="refresh">刷新</button>
      </div>
      <div class="preview-frame-wrap">
        <iframe id="previewFrame" src="${url}" title="游戏内预览"></iframe>
      </div>
      <div class="status-line">预览读取的是你浏览器里的草稿（localStorage 独立 key），不会写入游戏存档；修改后点「刷新」即可看到最新效果。</div>
      <div class="status-line">${meta?.savedAt ? `草稿保存于 ${fmtTime(meta.savedAt)}` : '尚未保存草稿'}</div>
    </div>`;
}

function bindPreview() {
  $$('[data-pv]').forEach((b) => b.addEventListener('click', () => {
    const mode = b.dataset.pv;
    const frame = $('#previewFrame');
    if (!frame) return;
    if (mode === 'refresh') { frame.src = frame.src.replace(/([?&])_=[^&]*/, '$1_=' + Date.now()); return; }
    const base = frame.src.split('?')[0];
    frame.src = `${base}?content=preview&preview=${mode}&_=${Date.now()}`;
  }));
}

function renderPublishTab(v, dirty) {
  const cfg = state.publishCfg;
  const target = PUBLISH_TARGETS.find((t) => t.id === state.publishTarget) || PUBLISH_TARGETS[0];
  return `
    <div class="card" style="padding:12px 14px">
      <h3>发布内容包</h3>
      <div class="help" style="margin-bottom:10px">相对已发布版本有 <b>${dirty.length}</b> 处改动；校验：${v.ok ? '<span class="tag green">通过</span>' : `<span class="tag red">${v.errors.length} 处错误</span>`}</div>
      ${!v.ok ? `<div class="err-text" style="margin-bottom:10px">${v.errors.slice(0, 4).map((e) => `• ${esc(e.path || '根')}：${esc(e.msg)}`).join('<br>')}</div>` : ''}
      ${PUBLISH_TARGETS.map((t) => `
        <label class="publish-opt ${state.publishTarget === t.id ? 'on' : ''}">
          <input type="radio" name="pubtarget" value="${t.id}" ${state.publishTarget === t.id ? 'checked' : ''} />
          <div><div class="t">${esc(t.name)}</div><div class="d">${esc(t.desc)}</div></div>
        </label>`).join('')}
      <div id="pubCfg" style="margin-top:10px">
        ${target.id === 'server' ? `
          <div class="field"><label>API 地址（留空 = 当前站点，例如 http://127.0.0.1:8787）</label><input type="text" id="cfgApiBase" value="${esc(cfg.apiBase)}" placeholder="http://127.0.0.1:8787" /></div>
          <div class="field"><label>访问令牌（可选，Bearer）</label><input type="text" id="cfgToken" value="${esc(cfg.token)}" placeholder="部署到公网时建议配置" /></div>` : ''}
        ${target.id === 'github' ? `
          <div class="row2">
            <div class="field"><label>owner</label><input type="text" id="cfgOwner" value="${esc(cfg.owner)}" placeholder="Maxkim321" /></div>
            <div class="field"><label>repo</label><input type="text" id="cfgRepo" value="${esc(cfg.repo)}" placeholder="xiqiao-farm" /></div>
          </div>
          <div class="row2">
            <div class="field"><label>branch</label><input type="text" id="cfgBranch" value="${esc(cfg.branch)}" /></div>
            <div class="field"><label>文件路径</label><input type="text" id="cfgPath" value="${esc(cfg.path)}" /></div>
          </div>
          <div class="field"><label>GitHub Token（只存在本机 localStorage，不会上传）</label><input type="text" id="cfgGhToken" value="${esc(cfg.token)}" placeholder="ghp_… 需要 repo 写权限" /></div>
          <div class="help">提交后 GitHub Pages 会自动重新部署（约 1 分钟）；token 仅保存在当前浏览器，不写入代码仓库。</div>` : ''}
        ${target.id === 'static' ? `<div class="help">下载后覆盖 <code>farm-game-v2/config/content.json</code> 并提交到仓库即可；不需要任何服务器。</div>` : ''}
      </div>
      <div style="margin-top:12px; display:flex; gap:8px">
        <button class="btn primary" id="publishBtn" ${v.ok ? '' : 'disabled'}>${target.id === 'static' ? '下载 content.json' : '发布到' + target.name}</button>
        <button class="btn ghost" id="discardBtn">放弃未发布改动</button>
      </div>
      <div class="status-line ${state.lastPublish ? (state.lastPublish.ok ? 'ok' : 'err') : ''}" id="pubStatus">${state.lastPublish ? esc(state.lastPublish.msg) : ''}</div>
    </div>
    <div class="card" style="padding:12px 14px">
      <h3>发布后会发生什么</h3>
      <div class="help" style="line-height:1.75">
        • 静态模式：把下载的 JSON 放到 <code>config/content.json</code>（GitHub 网页上传/本地提交均可），Pages 部署后所有玩家刷新即生效。<br>
        • 服务 API 模式：<code>PUT /api/content</code> 校验并原子写盘，保留最近 20 版历史（<code>config/revisions/</code>）。<br>
        • GitHub 模式：直接提交到仓库，适合没有服务器但想“后台点一下发布”。<br>
        • 游戏端启动时 <code>fetch('./config/content.json')</code>，失败/超时/校验不过都会回退代码内置默认，不会白屏。
      </div>
    </div>`;
}

function bindPublish() {
  $$('input[name=pubtarget]').forEach((r) => r.addEventListener('change', () => {
    state.publishTarget = r.value;
    renderSide();
  }));
  const readCfg = () => {
    const cfg = state.publishCfg;
    if ($('#cfgApiBase')) cfg.apiBase = $('#cfgApiBase').value.trim();
    if ($('#cfgOwner')) cfg.owner = $('#cfgOwner').value.trim();
    if ($('#cfgRepo')) cfg.repo = $('#cfgRepo').value.trim();
    if ($('#cfgBranch')) cfg.branch = $('#cfgBranch').value.trim() || 'main';
    if ($('#cfgPath')) cfg.path = $('#cfgPath').value.trim() || 'farm-game-v2/config/content.json';
    if ($('#cfgToken')) cfg.token = $('#cfgToken').value.trim();
    if ($('#cfgGhToken')) cfg.token = $('#cfgGhToken').value.trim();
  };
  $$('#cfgApiBase,#cfgToken,#cfgOwner,#cfgRepo,#cfgBranch,#cfgPath,#cfgGhToken').forEach((el) => el.addEventListener('change', readCfg));
  const pubBtn = $('#publishBtn');
  if (pubBtn) pubBtn.addEventListener('click', async () => {
    readCfg();
    const status = $('#pubStatus');
    pubBtn.disabled = true;
    const setStatus = (msg, ok) => { status.textContent = msg; status.className = 'status-line ' + (ok ? 'ok' : 'err'); };
    setStatus('正在发布…', true);
    try {
      const res = await publishTo(state.publishTarget, state.content, state.publishCfg);
      if (res.clean) {
        state.content = clone(res.clean);
        if (state.publishTarget !== 'static') state.baseline = clone(res.clean);
        saveDraft(state.content);
      }
      let msg;
      if (state.publishTarget === 'static') msg = '已下载 content.json，请覆盖 config/content.json 并提交到仓库。';
      else if (state.publishTarget === 'server') msg = `发布成功：${state.publishCfg.apiBase || '当前站点'}/api/content 已更新（${fmtTime(new Date().toISOString())}）。`;
      else msg = `已提交到 GitHub：${res.commit?.sha ? res.commit.sha.slice(0, 7) : ''}，Pages 将自动重新部署。`;
      state.lastPublish = { ok: true, msg };
      setStatus(msg, true);
      toast(msg);
      validateNow(); renderNav(); renderMain();
    } catch (e) {
      const msg = e.message || String(e);
      state.lastPublish = { ok: false, msg };
      setStatus(msg, false);
      toast(msg, true);
    } finally {
      pubBtn.disabled = false;
    }
  });
  const discard = $('#discardBtn');
  if (discard) discard.addEventListener('click', () => {
    if (!confirm('放弃所有未发布的修改，恢复为已发布版本？')) return;
    state.content = clone(state.baseline);
    validateNow(); saveDraft(state.content); clearDraft(); saveDraft(state.content);
    renderNav(); renderMain(); renderSide();
    toast('已恢复为已发布版本');
  });
}

// ------------------------------ 顶栏 / 元信息 ---------------------------------
function refreshMeta() {
  const v = state.validation;
  const meta = loadDraftMeta();
  const dirty = diffContent(state.baseline, state.content).filter((p) => !['updatedAt', 'contentVersion'].includes(p)).length;
  const set = (id, text, cls) => { const el = $(id); if (el) { el.textContent = text; el.className = 'badge ' + (cls || ''); } };
  set('#badgeSource', state.contentSource === 'draft' ? '草稿（未发布）' : state.contentSource === 'remote' ? 'config/content.json' : '内置默认', state.contentSource === 'draft' ? 'dot warn' : 'dot');
  set('#badgeValid', v.ok ? '校验通过' : `${v.errors.length} 处错误`, v.ok ? 'dot' : 'dot err');
  const d = $('#badgeDirty');
  if (d) { d.textContent = dirty ? `${dirty} 处未发布改动` : '无改动'; d.className = 'badge ' + (dirty ? 'warn' : ''); }
  const t = $('#badgeTime');
  if (t) t.textContent = meta?.savedAt ? `草稿 ${fmtTime(meta.savedAt)}` : '未保存草稿';
  const gv = $('#gameVer');
  if (gv) gv.textContent = `content v${state.content.contentVersion || '—'}`;
}

// ------------------------------ 启动 -----------------------------------------
async function boot() {
  await initData();
  // URL hash 直达栏目：admin.html#changelog
  const hash = (location.hash || '').replace('#', '');
  if (SECTIONS.some((s) => s.id === hash)) state.section = hash;
  else {
    const meta = loadDraftMeta();
    state.section = meta?.section && SECTIONS.some((s) => s.id === meta.section) ? meta.section : 'dashboard';
  }
  renderNav();
  renderMain();
  renderSide();
  refreshMeta();
  // 顶部按钮
  $('#btnReload').addEventListener('click', async () => {
    if (!confirm('重新从 config/content.json 加载并丢弃本地草稿？')) return;
    clearDraft();
    await initData();
    validateNow(); renderNav(); renderMain(); renderSide(); refreshMeta();
    toast('已重新加载');
  });
  $('#btnDirty').addEventListener('click', () => { state.sideTab = 'publish'; renderSide(); });
  // 快捷键 Ctrl/Cmd+S 保存草稿
  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      saveDraft(state.content);
      saveDraftMeta({ savedAt: new Date().toISOString(), section: state.section });
      refreshMeta();
      toast('草稿已保存（仅当前浏览器）');
    }
  });
  window.__admin = { state, validateNow };
}

boot();
