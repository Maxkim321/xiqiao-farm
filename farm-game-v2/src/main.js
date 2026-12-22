// v2.11 入口：启动画面 → 强制更新检查（APK 内有新版：全屏进度条下载/校验/安装/重启；Web 旧缓存：?v= 刷新）
//            → 像素/楷体字体 → 内容包（公告/任务/天气/货单等，失败降级内置默认）→ 启动 App
// 支持 URL 参数：
//   ?content=off           跳过内容包，仅用内置默认
//   ?content=<url>         指定内容包地址（后台预览用 blob: 或本地草稿）
//   ?content=preview       读取后台管理台保存在 localStorage 的草稿（不影响游戏存档）
//   ?preview=changelog|orders  启动后直接打开对应面板（后台“游戏内预览”用，禁止写存档）
//   ?update=on|off         强制开启/关闭启动更新检查（本地默认关闭）
//   ?update=force          APK 内强制检查（即使 URL 带 debug 等参数）
//   ?manifest=<url>        指定 version.json 地址（测试用）
//   ?update=demo           验收/演示：显示强制更新全屏进度条（假进度，不进入游戏）
import { App } from './ui/app.js';
import { loadContentPack, loadDraft } from './core/content.js';
import { applyContent, GAME } from './core/data.js';
import { initTelemetry, track } from './core/telemetry.js';
import {
  performUpdate, defaultManifestUrl, isLocalLocation,
} from './core/updater.js';
import { createUpdateOverlay, APK_DOWNLOAD_URL } from './ui/update_overlay.js';

const canvas = document.getElementById('game');
if (!canvas) throw new Error('找不到画布 #game');

const bootEl = document.getElementById('boot');
const bootSub = document.getElementById('boot-sub');
function setBootSub(text) { if (bootSub) bootSub.textContent = text; }
function hideBoot() {
  if (!bootEl) return;
  bootEl.classList.add('hide');
  setTimeout(() => bootEl.remove(), 320);
}

/** 验收/演示用：?update=demo 显示更新遮罩并跑一段假进度（不进入游戏） */
function runUpdateDemo() {
  const ov = createUpdateOverlay();
  const from = GAME.version;
  const to = from.replace(/(\d+)$/, (n) => String(Number(n) + 1));
  ov.show({ fromVersion: from, toVersion: to });
  setBootSub('正在更新…');
  const total = 2.4 * 1024 * 1024;
  const t0 = performance.now();
  const dur = 4200;
  const tick = () => {
    const t = performance.now() - t0;
    if (t < dur * 0.72) {
      const p = t / (dur * 0.72);
      ov.setStatus('正在下载更新包…');
      ov.setProgress(p, Math.round(total * p), total);
      requestAnimationFrame(tick);
    } else if (t < dur * 0.86) {
      ov.setStatus('正在校验更新包…');
      ov.setProgress(1, total, total);
      requestAnimationFrame(tick);
    } else if (t < dur) {
      ov.setStatus('正在安装更新…');
      ov.setProgress(1, total, total);
      requestAnimationFrame(tick);
    } else {
      ov.setDone('更新完成，正在重启游戏…');
      setTimeout(() => location.reload(), 1600);
    }
  };
  requestAnimationFrame(tick);
}

async function boot() {
  const qs = new URLSearchParams(location.search);
  const contentOpt = qs.get('content');
  const previewMode = qs.get('preview');
  const debugScene = qs.get('debug') === 'scene';
  const updateOpt = qs.get('update');
  if (updateOpt === 'demo') { runUpdateDemo(); return; }

  // 字体是本地子集（OFL 授权），与更新检查并行加载，稍后 await 避免首屏用回退字体度量
  const fontsReady = Promise.all([
    document.fonts.load('24px Fusion12'),
    document.fonts.load('24px WenKai'),
    document.fonts.load('16px WenKai'),
  ]).then(() => document.fonts.ready).catch((err) => console.warn('字体加载失败，使用系统字体兜底', err));

  // ---- 启动强制更新：有新版必须先更新，不进入游戏 ----
  const skipUpdateCheck = updateOpt !== 'on' && updateOpt !== 'force' && (
    previewMode || debugScene || contentOpt === 'preview' || contentOpt === 'off' || isLocalLocation(location)
  );
  if (!skipUpdateCheck) {
    setBootSub('正在检查更新…');
    const manifestUrl = qs.get('manifest') || defaultManifestUrl(location);
    const overlay = createUpdateOverlay();
    let shown = false;
    const result = await performUpdate({
      manifestUrl,
      // ?ver= 仅供壳工程/测试模拟“旧版本”，正常启动用 GAME.version
      currentVersion: qs.get('ver') || GAME.version,
      appBaseUrl: './',
      win: window,
      loc: location,
      onUpdateFound: (manifest) => {
        shown = true;
        overlay.show({ fromVersion: GAME.version, toVersion: manifest.version });
        setBootSub(`发现新版本 v${manifest.version}`);
      },
      onStatus: (text) => overlay.setStatus(text),
      onProgress: (p) => overlay.setProgress(p.ratio, p.loaded, p.total),
    });
    console.log('[update]', result.status, result.manifest ? `v${result.manifest.version}` : '', result.error || '');
    if (result.status === 'reloading') return; // 即将带 ?v= 刷新，保持遮罩
    if (result.status === 'applied') { overlay.setDone('更新完成，正在重启游戏…'); return; }
    if (result.status === 'error') {
      overlay.setError(`更新失败：${result.error || '未知错误'}`, { retry: () => location.reload() });
      return; // 强制更新：不进入旧版本，等待重试
    }
    if (result.status === 'unsupported') {
      // 老版本 APK 没有热更新桥接：提示下载新版安装包；允许先进入当前版本
      await new Promise((resolve) => {
        overlay.setUnsupported(`发现新版本 v${result.manifest.version}，但当前安装包不支持在线更新`, {
          note: '请下载并安装新版安装包；安装后每次启动都会自动检查更新',
          download: APK_DOWNLOAD_URL,
          onSkip: () => { overlay.hide(); resolve(); },
        });
      });
    } else if (shown) {
      overlay.hide();
    }
  }

  try {
    await fontsReady;
  } catch (err) {
    console.warn('字体加载失败，使用系统字体兜底', err);
  }
  // 内容平台：远程/静态内容包（config/content.json）优先，网络失败/超时/校验失败自动回退内置默认
  setBootSub('正在载入内容…');
  let contentInfo = { source: 'builtin', error: 'disabled' };
  if (contentOpt === 'preview') {
    const draft = loadDraft();
    if (draft) {
      applyContent(draft);
      contentInfo = { source: 'draft', contentVersion: draft.contentVersion };
    } else {
      contentInfo = { source: 'builtin', error: 'no draft' };
    }
  } else if (contentOpt !== 'off') {
    contentInfo = await loadContentPack({ url: contentOpt || './config/content.json' });
    if (contentInfo.content) applyContent(contentInfo.content);
  }
  const app = new App(canvas);
  app.contentInfo = contentInfo;
  // 调试/验收：?debug=scene&scene=<modalType> 直接进入某个面板（不写存档）
  // 例：?debug=scene&scene=farm / shop / barn / orders / settings / codex / seed / pond / bank / workshop / delivery / nets / changelog / house / guide / dayEnd / settlement / gameover / victory / casino / bj / sicbo / baccarat / fishing / expedition / merchant / blackmarket
  if (debugScene) {
    app.save = () => {};
    app.sfx.enabled = false;
    const scene = qs.get('scene') || 'farm';
    app.state = app.titleState;
    app.state.flags = { ...app.state.flags, guideSeen: true, introSeen: true };
    app.screen = 'game';
    app.centerCamera(true);
    app.modals = scene === 'none' ? [] : [{ type: scene, _anim: 1 }];
    if (scene === 'seed') app.modals[0].plotId = 0;
    if (scene === 'expand') app.modals[0].plotId = 6;
    if (scene === 'dayEnd') app.modals[0].dayEnd = true;
    if (scene === 'fishing') app.modals[0].phase = 'ready';
    if (scene === 'nets') app.modals[0].spotId = 'west';
  }
  // 玩家数据埋点：仅正式游戏启用；预览/测试模式不上报
  if (!previewMode && contentOpt !== 'off') {
    initTelemetry({ endpoint: qs.get('telemetry') || './api/telemetry' });
    track('session_start', {
      contentSource: contentInfo.source,
      hasSave: !!app.saved,
      screenW: typeof window !== 'undefined' ? window.innerWidth : 0,
      screenH: typeof window !== 'undefined' ? window.innerHeight : 0,
    });
  }
  // 后台“游戏内预览”：只读展示，不写 localStorage
  if (previewMode) {
    app.save = () => {};
    app.sfx.enabled = false;
    if (previewMode === 'orders' || previewMode === 'changelog') {
      if (previewMode === 'orders') {
        app.state = app.titleState;
        app.state.flags = { ...app.state.flags, guideSeen: true, introSeen: true };
        app.screen = 'game';
        app.centerCamera(true);
      }
      app.modals = [{ type: previewMode, _anim: 1 }];
    }
  }
  app.start();
  hideBoot();
  console.log('%c溪桥小农庄 · 慢生活农场物语 已启动', 'color:#3f6b4f;font-weight:bold', contentInfo.source === 'remote' ? '· 已加载远程内容包' : contentInfo.source === 'draft' ? '· 后台草稿预览' : '· 使用内置内容');
}

boot().catch((err) => {
  console.error('启动失败', err);
  setBootSub('启动失败：' + ((err && err.message) || err));
});
