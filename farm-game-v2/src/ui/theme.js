// ---------------------------------------------------------------------------
// UI 设计系统（日式治愈系 × 中国乡村绘本风）
// 全局唯一视觉规范：颜色 / 字体层级 / 间距 / 圆角 / 阴影 / 组件尺寸。
// 所有 UI 绘制应引用这里，禁止在各面板里散落硬编码色值（存量逐步迁移）。
// ---------------------------------------------------------------------------
export const UI_THEME = {
  bg: '#F5EBD5', // 温暖米白（主背景）
  paper: '#FFF6E5', // 奶油纸色（面板底色）
  paperDark: '#F0DDB8',
  primary: '#668653', // 稻田绿（主操作）
  primaryDark: '#4E6B3E',
  primaryLip: '#3A522C',
  bamboo: '#91A77A', // 竹青（辅助）
  ink: '#49382B', // 深木棕（深色文字）
  inkSoft: '#5B4330',
  muted: '#8A7965', // 灰褐（辅助文字）
  accent: '#D88B52', // 柿子橙（特殊提醒/重要操作）
  accentDark: '#B06A38',
  harvest: '#E5B85C', // 麦穗金（奖励/金币/经验）
  harvestDark: '#C2923A',
  border: '#A88A62', // 木质棕（边框）
  borderDark: '#7A5F3E',
  danger: '#B84A32',
  dangerDark: '#8F3524',
  disabled: '#D8C9AC',
  disabledText: '#9A8871',
};

export const UI_TYPOGRAPHY = {
  title: { size: 26, weight: 800 },
  heading: { size: 20, weight: 800 },
  body: { size: 16, weight: 500 },
  small: { size: 13, weight: 500 },
  caption: { size: 11, weight: 500 },
};

export const UI_SPACING = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 };
export const UI_RADIUS = { sm: 6, md: 10, lg: 14, pill: 999 };
export const UI_SHADOW = { lift: 4, color: 'rgba(73,56,43,0.28)' };
export const UI_COMPONENTS = {
  panel: { line: 3, innerLine: 2, radius: UI_RADIUS.lg },
  button: { radius: UI_RADIUS.md, lip: 4, pressOffset: 2 },
  badge: { h: 20, minW: 20 },
  toast: { radius: 12, maxW: 456 },
};

/** 按钮五状态配色：normal / pressed 由绘制偏移表达，disabled/highlight/important 在此 */
export const UI_BUTTON_STYLES = {
  primary: { fill: UI_THEME.primary, lip: UI_THEME.primaryLip, border: UI_THEME.primaryDark, text: '#FFF6E5' },
  accent: { fill: UI_THEME.accent, lip: '#8A4F24', border: UI_THEME.accentDark, text: '#FFF6E5' },
  harvest: { fill: UI_THEME.harvest, lip: UI_THEME.harvestDark, border: '#9A742A', text: UI_THEME.ink },
  secondary: { fill: UI_THEME.paper, lip: '#C9AB7C', border: UI_THEME.border, text: UI_THEME.ink },
  light: { fill: '#FFF1D4', lip: '#D6BD91', border: UI_THEME.border, text: UI_THEME.ink },
  danger: { fill: UI_THEME.danger, lip: '#6E271B', border: UI_THEME.dangerDark, text: '#FFF6E5' },
  ghost: { fill: 'rgba(255,246,229,0)', lip: null, border: null, text: UI_THEME.ink },
  textDanger: { fill: 'rgba(184,74,50,0.10)', lip: null, border: null, text: UI_THEME.danger },
  disabled: { fill: UI_THEME.disabled, lip: '#B3A288', border: '#9A8871', text: UI_THEME.disabledText },
};
