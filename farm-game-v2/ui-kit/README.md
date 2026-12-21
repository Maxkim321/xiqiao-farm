# xiqiao-ui-kit

像素风 Canvas UI 组件库（零依赖，纯原生 Canvas 2D）。为《溪桥小农庄》的像素界面而做，也可单独用于任意 Canvas 2D 项目。

- **风格**：暖木像素（Stardew 式硬边切角 + 木框纸面 + 粗描边 + 像素图标）
- **主题**：所有颜色/字体/尺寸集中在 `src/tokens.js`，运行时可用 `setTheme()` 换肤
- **零依赖**：不引入任何框架；游戏里的 `Framework` 实例和独立页面用的 `createHost()` 都能直接驱动组件
- **可演示**：打开 `showcase.html` 实时看组件、换主题预设、调 token、导出 JSON

## 文件结构

```
ui-kit/
├── src/
│   ├── tokens.js       # 设计令牌：DEFAULT_THEME / THEME_PRESETS / FONTS / SIZE / setTheme()
│   ├── components.js   # 组件：panel / woodPlaque / button / closeButton / card / tag /
│   │                   #       progressBar / toggle / scrollbar / sheet / dialog / drawToast / createHost
│   ├── icons.js        # 像素图标：ICONS(12×12) / MINI(8×8) / drawIcon / drawIconAt
│   └── index.js        # 统一出口
├── showcase.html       # 组件展示 + 主题控制台（左侧 Canvas 预览，右侧调色）
├── showcase.js
└── test.mjs            # Node 冒烟测试（node ui-kit/test.mjs）
```

## 快速使用

### 1) 在游戏 Framework 里（现有 `farm-game-v2/src/ui/`）

```js
import { panel, button, woodPlaque, tag, progressBar, sheet, dialog } from '../ui-kit/src/index.js';

panel(app, 14, 100, 452, 120, { fill: theme().paper });
woodPlaque(app, 26, 88, 120, 32, '农田总览', { size: 18 });
button(app, { x: 14, y: 240, w: 216, h: 50, label: '一键收获', icon: 'ear', style: 'primary', onClick: () => {} });
tag(app, 30, 300, '当令 +15%', { bg: '#F5C542', fg: '#4A300C' });
```

`app` 只需要有：`ctx / measure / text / pixel / addHit / activeHit / beginScroll / endScroll / closeModal`，`Framework` 全部满足。

### 2) 在任意 Canvas 页面（不依赖游戏）

```js
import { createHost, panel, button, drawToast } from './ui-kit/src/index.js';

const host = createHost(document.getElementById('game'), { scale: 2 });
function frame() {
  host.beginFrame();
  panel(host, 20, 20, 300, 120);
  button(host, { x: 20, y: 160, w: 160, h: 44, label: '点我', onClick: () => drawToast(host, 240, 40, '你好') });
  requestAnimationFrame(frame);
}
frame();
```

## 组件一览

| 组件 | 签名 | 说明 |
|---|---|---|
| `panel` | `(host, x, y, w, h, opts)` | 双层木框面板：外 2px 墨线 + 4px 木框(木纹) + 内线 + 奶油纸(纸纹)，切角硬边 |
| `woodPlaque` | `(host, x, y, w, h, text, opts)` | 木牌标题/标签，带两枚木钉，可带图标 |
| `button` | `(host, opts)` | `style`: `primary` / `secondary` / `accent` / `reward` / `danger` / `ghost` / `disabled`；支持 `icon`、`sub`、`badge`；按下下沉 2px |
| `closeButton` | `(host, cx, cy, r, onClick, id)` | 圆形木钮关闭键 |
| `card` | `(host, x, y, w, h, opts)` | 面板内纸卡，可加左侧色条 `accent` |
| `tag` | `(host, x, y, text, opts)` | 切角胶囊标签，返回宽度便于并排 |
| `progressBar` | `(host, x, y, w, h, ratio, opts)` | 木槽进度条，支持 `marker` |
| `toggle` | `(host, x, y, on, opts)` | 像素开关 |
| `scrollbar` | `(host, x, y, h, offset, contentH)` | 细木条滚动条 |
| `sheet` | `(host, modal, opts, drawBody)` | 底部抽屉：木框 + 纸面 + 木牌标题 + 滚动区 + 关闭钮 |
| `dialog` | `(host, modal, opts, drawBody)` | 居中对话框 |
| `drawToast` | `(host, x, y, text, opts)` | 像素 Toast（`kind`: info / success / gold / error） |
| `drawIcon` | `(ctx, name, cx, cy, scale, opts)` | 像素图标绘制（`scale=2` → 24px），支持 `tint` |

图标：`barn / order / codex / guide / gear / sun / close / lock / leaf / ear / drop / seed / fish / truck / star / hammer / house / heart / check / clock`（12×12），`coin / sun / drop / leaf / heart`（8×8）。

## 主题与 Token

- 默认主题 `DEFAULT_THEME`（暖木像素）；预设 `THEME_PRESETS`：`暖木像素`、`清夏竹青`、`夜灯暖棕`
- 运行时换肤：

```js
import { setTheme, resetTheme, theme } from './ui-kit/src/index.js';
setTheme({ green: '#4E8A5E', wood: '#8FA86A' }); // 覆盖任意 token
resetTheme();
```

- 在 `showcase.html` 右侧控制台可以直接用取色器改 token，点「复制 JSON」拿到完整主题对象，再 `setTheme(JSON.parse(...))`。
- 新增组件时只从 `theme()` 取色、从 `FONTS` 取字体、从 `SIZE` 取尺寸，不要写死颜色。

## 测试

```bash
node ui-kit/test.mjs
```

校验：主题预设完整性、`setTheme/resetTheme` 行为、图标字符画只含合法色键、`ICONS`/`MINI` 尺寸、组件导出齐全。
