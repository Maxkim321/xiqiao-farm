// v2.8 入口：先加载像素/楷体字体 → 拉取内容包（公告/任务/天气/货单等，失败降级内置默认）→ 启动 App
// 支持 URL 参数：
//   ?content=off           跳过内容包，仅用内置默认
//   ?content=<url>         指定内容包地址（后台预览用 blob: 或本地草稿）
//   ?content=preview       读取后台管理台保存在 localStorage 的草稿（不影响游戏存档）
//   ?preview=changelog|orders  启动后直接打开对应面板（后台“游戏内预览”用，禁止写存档）
import { App } from './ui/app.js';
import { loadContentPack, loadDraft } from './core/content.js';
import { applyContent } from './core/data.js';
import { initTelemetry, track } from './core/telemetry.js';

const canvas = document.getElementById('game');
if (!canvas) throw new Error('找不到画布 #game');

async function boot() {
  try {
    // 字体是本地子集（OFL 授权），先 await 避免首屏用回退字体度量
    await Promise.all([
      document.fonts.load('24px Fusion12'),
      document.fonts.load('24px WenKai'),
      document.fonts.load('16px WenKai'),
    ]);
    await document.fonts.ready;
  } catch (err) {
    console.warn('字体加载失败，使用系统字体兜底', err);
  }
  // 内容平台：远程/静态内容包（config/content.json）优先，网络失败/超时/校验失败自动回退内置默认
  const qs = new URLSearchParams(location.search);
  const contentOpt = qs.get('content');
  const previewMode = qs.get('preview');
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
  if (qs.get('debug') === 'scene') {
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
  console.log('%c溪桥小农庄 · 慢生活农场物语 已启动', 'color:#3f6b4f;font-weight:bold', contentInfo.source === 'remote' ? '· 已加载远程内容包' : contentInfo.source === 'draft' ? '· 后台草稿预览' : '· 使用内置内容');
}

boot();
