// 物品图标：与 src/ui/app.js 的 drawItemIcon 同一套精灵映射
import { ITEMS } from '../src/core/data.js';
import { drawSprite, FISH_VISUAL, fishOverride } from '../src/ui/sprites.js';

export function drawItemIcon(app, itemId, cx, cy, scale = 2) {
  const item = ITEMS[itemId];
  if (!item) return;
  const ctx = app.ctx;
  if (item.kind === 'fish') {
    const fv = FISH_VISUAL[itemId];
    if (fv) drawSprite(ctx, fv.sprite, cx, cy, { scale: Math.max(1.2, scale * 0.95), override: fishOverride(itemId) });
  } else if (item.kind === 'crop') {
    drawSprite(ctx, `crop_${itemId}`, cx, cy, { scale: scale * 1.05 });
  } else if (item.kind === 'material') {
    drawSprite(ctx, `item_${itemId}`, cx, cy, { scale });
  } else if (item.kind === 'product') {
    drawSprite(ctx, `product_${itemId}`, cx, cy, { scale: scale * 1.05 });
  }
}
