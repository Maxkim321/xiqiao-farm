// ui-kit 冒烟测试：node ui-kit/test.mjs（零依赖，纯 Node）
import { DEFAULT_THEME, THEME_PRESETS, FONTS, SIZE, theme, setTheme, resetTheme } from './src/tokens.js';
import { ICONS, MINI, ICON_PALETTE, hasIcon, iconNames } from './src/icons.js';
import * as components from './src/components.js';

let passed = 0;
let failed = 0;
function assert(cond, msg) {
  if (cond) passed += 1;
  else { failed += 1; console.error('  ✗ FAIL:', msg); }
}
function section(name) { console.log('\n== ' + name + ' =='); }

section('tokens');
assert(typeof DEFAULT_THEME.green === 'string' && DEFAULT_THEME.green.startsWith('#'), 'DEFAULT_THEME.green is hex');
for (const key of Object.keys(DEFAULT_THEME)) {
  assert(typeof DEFAULT_THEME[key] === 'string', `DEFAULT_THEME.${key} is string`);
}
assert(Object.keys(THEME_PRESETS).length >= 3, 'has >= 3 theme presets');
for (const [name, preset] of Object.entries(THEME_PRESETS)) {
  for (const key of Object.keys(DEFAULT_THEME)) {
    if (key === 'name') continue;
    assert(typeof preset[key] === 'string' && preset[key].length > 0, `preset ${name} has ${key}`);
  }
}
assert(typeof FONTS.pixel === 'string' && typeof FONTS.body === 'string', 'FONTS has pixel/body');
assert(typeof SIZE.cut === 'number' && typeof SIZE.lift === 'number', 'SIZE has cut/lift');

section('theme switching');
resetTheme();
assert(theme().green === DEFAULT_THEME.green, 'default theme after reset');
setTheme({ green: '#123456' });
assert(theme().green === '#123456', 'setTheme overrides green');
assert(theme().paper === DEFAULT_THEME.paper, 'setTheme keeps other tokens');
resetTheme();
assert(theme().green === DEFAULT_THEME.green, 'resetTheme restores default');
setTheme(THEME_PRESETS['清夏竹青']);
assert(theme().name === '清夏竹青' && theme().wood === THEME_PRESETS['清夏竹青'].wood, 'preset applied');
resetTheme();

section('icons');
const validChars = new Set(Object.keys(ICON_PALETTE).filter((c) => c !== '.'));
for (const [name, rows] of Object.entries(ICONS)) {
  assert(Array.isArray(rows) && rows.length === 12, `ICONS.${name} has 12 rows`);
  let maxW = 0;
  for (const row of rows) maxW = Math.max(maxW, row.length);
  assert(maxW === 12, `ICONS.${name} max width 12`);
  for (const row of rows) {
    for (const ch of row) {
      assert(ch === '.' || validChars.has(ch), `ICONS.${name} char "${ch}" in palette`);
    }
  }
}
for (const [name, rows] of Object.entries(MINI)) {
  assert(Array.isArray(rows) && rows.length === 8, `MINI.${name} has 8 rows`);
  for (const row of rows) {
    for (const ch of row) {
      assert(ch === '.' || validChars.has(ch), `MINI.${name} char "${ch}" in palette`);
    }
  }
}
assert(hasIcon('barn') && hasIcon('coin') && !hasIcon('nope'), 'hasIcon works');
assert(iconNames().length === Object.keys(ICONS).length + Object.keys(MINI).length, 'iconNames count');

section('components exports');
const expected = [
  'pixelPath', 'fillPixel', 'strokePixel', 'panel', 'woodPlaque', 'button', 'closeButton',
  'card', 'tag', 'progressBar', 'toggle', 'scrollbar', 'sheet', 'dialog', 'drawToast', 'createHost',
];
for (const name of expected) {
  assert(typeof components[name] === 'function', `components exports ${name}()`);
}

console.log(`\n===== ui-kit 测试结果: ${passed} passed, ${failed} failed =====`);
if (failed > 0) process.exit(1);
