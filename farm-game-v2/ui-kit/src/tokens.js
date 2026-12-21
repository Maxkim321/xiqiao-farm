// ---------------------------------------------------------------------------
// ui-kit · 设计令牌（Design Tokens）
// 默认主题 = 暖木像素（Stardew 式硬边像素：奶油纸 + 木质棕 + 稻田绿 + 麦穗金）
// 所有组件只从这里取色/取尺寸，改主题只需覆盖 token 或调用 setTheme({...})。
// ---------------------------------------------------------------------------

/** 默认主题：暖木像素 */
export const DEFAULT_THEME = {
  name: '暖木像素',
  // 墨色 / 文字
  ink: '#3B2614',
  inkSoft: '#5A3E26',
  muted: '#8A6B48',
  // 纸面
  paper: '#FFF4DC',
  paperHi: '#FFFBF0',
  paperDim: '#F2E0BE',
  paperLine: '#E2CBA2',
  // 木质
  wood: '#C08A52',
  woodHi: '#D9A96A',
  woodDark: '#8A5A32',
  woodDeep: '#5E3A1E',
  woodPlaque: '#B37A44',
  // 主色（稻田绿）
  green: '#5E9440',
  greenHi: '#86BC5E',
  greenDeep: '#3F6B2E',
  greenLip: '#2C4D20',
  greenInk: '#243D1A',
  // 奖励（麦穗金）
  gold: '#F5C542',
  goldHi: '#FFE58A',
  goldDeep: '#D99A2B',
  goldLip: '#8F5E16',
  goldInk: '#4A300C',
  // 强调（柿子橙）
  orange: '#E8843C',
  orangeHi: '#F7A862',
  orangeDeep: '#B85A24',
  orangeLip: '#7E3A14',
  orangeInk: '#4A240C',
  // 危险（赤陶红）
  red: '#C94F3A',
  redDeep: '#8E2F22',
  redLip: '#5E1D14',
  redInk: '#FFF4DC',
  // 辅助（水蓝 / 竹青）
  blue: '#5DB3D4',
  blueDeep: '#3E8FB5',
  blueLip: '#245A78',
  bamboo: '#8FAE6A',
  bambooPale: '#DDE9C8',
  // 阴影
  shadow: 'rgba(38,24,12,0.34)',
};

/** 内置主题预设（展示/切换用；setTheme 可叠加自定义覆盖） */
export const THEME_PRESETS = {
  '暖木像素': { ...DEFAULT_THEME },
  '清夏竹青': {
    ...DEFAULT_THEME,
    name: '清夏竹青',
    paper: '#F4F6E4',
    paperHi: '#FBFCF2',
    paperDim: '#E4E9CB',
    paperLine: '#C9D2A6',
    wood: '#8FA86A',
    woodHi: '#A9C184',
    woodDark: '#5F7844',
    woodDeep: '#3E522C',
    woodPlaque: '#7E9A5C',
    green: '#4E8A5E',
    greenHi: '#72B284',
    greenDeep: '#356644',
    greenLip: '#244A30',
    greenInk: '#1C3A26',
    ink: '#25301E',
    inkSoft: '#3E4D34',
    muted: '#6F7E62',
  },
  '夜灯暖棕': {
    ...DEFAULT_THEME,
    name: '夜灯暖棕',
    paper: '#F7E9D2',
    paperHi: '#FFF6E6',
    paperDim: '#E8D4B2',
    paperLine: '#CDB38A',
    wood: '#A8703E',
    woodHi: '#C58C56',
    woodDark: '#744A26',
    woodDeep: '#4A2C14',
    woodPlaque: '#96612F',
    orange: '#E07A2E',
    orangeHi: '#F59A4E',
    orangeDeep: '#B25A18',
    orangeLip: '#7A3A0E',
    gold: '#F2BE38',
    goldHi: '#FFDD74',
    goldDeep: '#C48E1E',
    goldLip: '#7E5610',
  },
};

/** 运行时当前主题（组件绘制时通过 theme() 读取，切主题后立即生效） */
let currentTheme = { ...DEFAULT_THEME };

export function theme() {
  return currentTheme;
}

/** 覆盖当前主题：setTheme({ green: '#...' })，传 null 重置为默认 */
export function setTheme(patch) {
  currentTheme = patch ? { ...DEFAULT_THEME, ...patch } : { ...DEFAULT_THEME };
  return currentTheme;
}

export function resetTheme() {
  currentTheme = { ...DEFAULT_THEME };
  return currentTheme;
}

/** 字体（与游戏一致的像素/楷体子集） */
export const FONTS = {
  pixel: '"Fusion12", "PingFang SC", "Microsoft YaHei", sans-serif',
  body: '"WenKai", "Fusion12", "PingFang SC", "Microsoft YaHei", sans-serif',
};

/** 尺寸规范（组件默认值集中管理） */
export const SIZE = {
  cut: 3,            // 切角像素
  panelLine: 2,      // 外描边
  panelFrame: 4,     // 木框宽度
  panelInner: 2,     // 内描边
  lift: 4,           // 面板/按钮阴影偏移
  radiusSm: 10,
  radiusMd: 14,
  radiusLg: 18,
  fontTitle: 20,
  fontBody: 14,
  fontSmall: 11.5,
};
