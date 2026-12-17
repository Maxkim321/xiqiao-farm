// 入口：创建应用并启动主循环
import { App } from './ui/app.js';

const canvas = document.getElementById('game');
if (!canvas) throw new Error('找不到画布 #game');

const app = new App(canvas);
app.start();

// 方便调试：控制台里可以访问 window.__farm
console.log('%c溪桥小农庄 · 内部体验版已启动', 'color:#3f6b4f;font-weight:bold');
