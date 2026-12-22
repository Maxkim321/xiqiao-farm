// ---------------------------------------------------------------------------
// 启动强制更新 · 全屏遮罩（DOM，位于 Canvas 之上）
// 暖木像素风：木框 + 奶油纸面板 + 木槽进度条 + 像素百分比，与 ui-kit 主题一致。
// 流程：检查更新（#boot 启动画面）→ 有新版 → 本遮罩显示进度条 → 下载/校验/安装 → 自动重启。
// 用法：const ov = createUpdateOverlay(); ov.show({ fromVersion, toVersion });
//       ov.setProgress(ratio, loaded, total) / ov.setStatus(text) / ov.setError(msg, {...}) / ov.setDone()
// ---------------------------------------------------------------------------

/** 新版 APK 下载地址（GitHub Pages 托管的安装包，仅当壳缺少热更新桥接时兜底） */
export const APK_DOWNLOAD_URL = 'https://maxkim321.github.io/xiqiao-farm/download/xiqiao-farm.apk';

export function formatBytes(n) {
  const v = Number(n);
  if (!Number.isFinite(v) || v <= 0) return '0 KB';
  if (v >= 1024 * 1024) return (v / 1024 / 1024).toFixed(1) + ' MB';
  if (v >= 1024) return Math.round(v / 1024) + ' KB';
  return v + ' B';
}

const CUT = 'polygon(0 8px,4px 8px,4px 4px,8px 4px,8px 0,calc(100% - 8px) 0,calc(100% - 8px) 4px,calc(100% - 4px) 4px,calc(100% - 4px) 8px,100% 8px,100% calc(100% - 8px),calc(100% - 4px) calc(100% - 8px),calc(100% - 4px) calc(100% - 4px),calc(100% - 8px) calc(100% - 4px),calc(100% - 8px) 100%,8px 100%,8px calc(100% - 4px),4px calc(100% - 4px),4px calc(100% - 8px),0 calc(100% - 8px))';

const OVERLAY_HTML = `
  <div class="upd-frame">
    <div class="upd-paper">
      <div class="upd-top"><span class="upd-plaque">溪桥小农庄</span></div>
      <div class="upd-heading" id="upd-heading">发现新版本</div>
      <div class="upd-versions">
        <span class="upd-ver upd-old" id="upd-old"></span>
        <span class="upd-arrow">▶</span>
        <span class="upd-ver upd-new" id="upd-new"></span>
      </div>
      <div class="upd-bar" id="upd-bar"><div class="upd-fill" id="upd-fill"></div></div>
      <div class="upd-row">
        <span class="upd-status" id="upd-status">正在准备更新…</span>
        <span class="upd-pct" id="upd-pct">0%</span>
      </div>
      <div class="upd-bytes" id="upd-bytes"></div>
      <div class="upd-note" id="upd-note">本次为强制更新，完成后会自动重启游戏</div>
      <div class="upd-actions">
        <button type="button" class="upd-btn upd-btn-primary" id="upd-retry" hidden>重试</button>
        <a class="upd-btn upd-btn-primary" id="upd-download" hidden target="_blank" rel="noopener">下载新版安装包</a>
        <button type="button" class="upd-btn upd-btn-ghost" id="upd-skip" hidden>先进入当前版本</button>
      </div>
    </div>
  </div>`;

/** 创建/获取全屏更新遮罩控制器 */
export function createUpdateOverlay() {
  let el = document.getElementById('update-overlay');
  if (!el) {
    el = document.createElement('div');
    el.id = 'update-overlay';
    el.className = 'upd-overlay';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', '游戏更新');
    el.innerHTML = OVERLAY_HTML;
    document.body.appendChild(el);
  }
  const $ = (id) => el.querySelector('#' + id);
  const ui = {
    heading: $('upd-heading'), oldV: $('upd-old'), newV: $('upd-new'),
    bar: $('upd-bar'), fill: $('upd-fill'), status: $('upd-status'), pct: $('upd-pct'),
    bytes: $('upd-bytes'), note: $('upd-note'),
    retry: $('upd-retry'), download: $('upd-download'), skip: $('upd-skip'),
    actions: el.querySelector('.upd-actions'),
  };
  function syncActions() {
    const any = !ui.retry.hidden || !ui.download.hidden || !ui.skip.hidden;
    if (ui.actions) ui.actions.classList.toggle('show', any);
  }

  function reset() {
    el.classList.remove('error', 'done', 'warn');
    ui.bar.classList.remove('indet');
    ui.bar.style.display = '';
    ui.fill.style.width = '0%';
    ui.pct.textContent = '0%';
    ui.pct.style.visibility = '';
    ui.bytes.textContent = '';
    ui.retry.hidden = true; ui.retry.onclick = null;
    ui.download.hidden = true; ui.download.removeAttribute('href');
    ui.skip.hidden = true; ui.skip.onclick = null;
    syncActions();
  }

  const ctrl = {
    el,
    get visible() { return el.classList.contains('show'); },
    show({ fromVersion = '', toVersion = '' } = {}) {
      reset();
      ui.heading.textContent = '发现新版本';
      ui.oldV.textContent = fromVersion ? 'v' + fromVersion : 'v?';
      ui.newV.textContent = toVersion ? 'v' + toVersion : 'v?';
      ui.status.textContent = '正在准备更新…';
      ui.note.textContent = '本次为强制更新，完成后会自动重启游戏';
      el.classList.add('show');
      return ctrl;
    },
    setStatus(text) { if (text) ui.status.textContent = text; },
    /** ratio: 0~1；<0 表示总大小未知（不确定进度，流动条） */
    setProgress(ratio, loaded = 0, total = 0) {
      if (!(ratio >= 0)) {
        ui.bar.classList.add('indet');
        ui.pct.textContent = '…';
        if (loaded > 0) ui.bytes.textContent = formatBytes(loaded);
        return;
      }
      ui.bar.classList.remove('indet');
      const p = Math.max(0, Math.min(1, ratio));
      ui.fill.style.width = (p * 100).toFixed(1) + '%';
      ui.pct.textContent = Math.floor(p * 100) + '%';
      if (total > 0) ui.bytes.textContent = `${formatBytes(loaded)} / ${formatBytes(total)}`;
      else if (loaded > 0) ui.bytes.textContent = formatBytes(loaded);
    },
    setDone(text) {
      el.classList.remove('error');
      el.classList.add('done');
      ui.bar.classList.remove('indet');
      ui.bar.style.display = '';
      ui.fill.style.width = '100%';
      ui.pct.style.visibility = '';
      ui.pct.textContent = '100%';
      ui.status.textContent = text || '更新完成，正在重启游戏…';
    },
    setError(message, opts = {}) {
      el.classList.remove('done', 'warn');
      el.classList.add('error');
      ui.bar.classList.remove('indet');
      ui.status.textContent = message || '更新失败';
      ui.note.textContent = opts.note || '请检查网络连接后重试';
      ui.retry.hidden = true; ui.retry.onclick = null;
      ui.download.hidden = true; ui.skip.hidden = true; ui.skip.onclick = null;
      if (opts.retry) { ui.retry.hidden = false; ui.retry.onclick = opts.retry; }
      if (opts.download) { ui.download.hidden = false; ui.download.href = opts.download; }
      if (opts.onSkip) { ui.skip.hidden = false; ui.skip.onclick = opts.onSkip; }
      syncActions();
    },
    /** 壳缺少热更新能力：不显示进度条，改为提示下载新版安装包 */
    setUnsupported(message, opts = {}) {
      el.classList.remove('done', 'error');
      el.classList.add('warn');
      ui.bar.style.display = 'none';
      ui.pct.style.visibility = 'hidden';
      ui.bytes.textContent = '';
      ui.status.textContent = message || '当前安装包版本过旧，无法在线更新';
      ui.note.textContent = opts.note || '请下载并安装新版安装包，之后每次启动都会自动检查更新';
      ui.retry.hidden = true;
      ui.download.hidden = false; ui.download.href = opts.download || APK_DOWNLOAD_URL;
      ui.skip.hidden = !opts.onSkip; ui.skip.onclick = opts.onSkip || null;
      syncActions();
    },
    hide() {
      el.classList.remove('show');
    },
  };
  return ctrl;
}
