// v2 入口：先加载像素/楷体字体，再创建 App 并启动主循环
import { App } from './ui/app.js';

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
  const app = new App(canvas);
  app.start();
  console.log('%c溪桥小农庄 v2 · 内部体验版已启动', 'color:#3f6b4f;font-weight:bold');
}

boot();
