// ---------------------------------------------------------------------------
// UI Demo · 适配层：把 ui-kit 的组件包成 (app, ...) 签名，供 scenes.js 使用
// 这样 ui-demo 与 ui-kit 保持同一套实现，不会分叉。
// ---------------------------------------------------------------------------
import { W, H, FONT_PIXEL, FONT_BODY } from '../src/ui/framework.js';
import * as Kit from '../ui-kit/src/index.js';

export { W, H, FONT_PIXEL, FONT_BODY };
export { pixelPath, fillPixel, strokePixel, closeButton, card, tag, progressBar, scrollbar, createHost, drawToast } from '../ui-kit/src/index.js';
export { drawIcon, ICONS, MINI } from '../ui-kit/src/index.js';

/** 当前主题的只读代理：T.green 永远读取 ui-kit 当前主题 */
export const T = new Proxy({}, {
  get: (_, key) => Kit.theme()[key],
  has: (_, key) => key in Kit.theme(),
  ownKeys: () => Reflect.ownKeys(Kit.theme()),
  getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }),
});

export function panel(app, x, y, w, h, opts) { return Kit.panel(app, x, y, w, h, opts); }
export function woodPlaque(app, x, y, w, h, text, opts) { return Kit.woodPlaque(app, x, y, w, h, text, opts); }
export function button(app, opts) { return Kit.button(app, opts); }
export function sheet(app, modal, opts, drawBody) { return Kit.sheet(app, modal, opts, drawBody); }
export function dialog(app, modal, opts, drawBody) { return Kit.dialog(app, modal, opts, drawBody); }
export function toggle(app, x, y, on, opts) { return Kit.toggle(app, x, y, on, opts); }
