// 三元图的配色和线型：相区填色、截面描边、图例线样式。
import { parseColor } from './color.js';

// 原站 ternary-textbook-models.js 的 PHASES。亮暗同一套色，不改全站 PHASE。
// 四相反应带用四相平面那一个色。
const TERNARY_FILL = {
  L: '#94a9ba',
  α: '#219e8f',
  β: '#d29536',
  γ: '#8272b6',
  'α+β': '#72954d',
  'α+γ': '#548ca4',
  'β+γ': '#b07a81',
  'L+α': '#34b5a4',
  'L+β': '#e7b25d',
  'L+γ': '#a799ca',
  'L+α+β': '#407ea5',
  'L+α+γ': '#577a66',
  'L+β+γ': '#b97354',
  'α+β+γ': '#8c627a',
  'L+α+β+γ': '#c54c52',
};
// 原站 ternary-phase.js，教材图 curvedLiquidus。取样原样，测试锁住。
export const TERNARY_ALPHA = {
  liquidus: 0.78,
  liquidusSelected: 0.94,
  liquidusContour: 0.16,
  liquidusContourSelected: 0.36,
  volume: 0.085,
  volumeSelected: 0.34,
  volumeOnly: 0.56,
  liquidVolume: 0,
  edge: 0.3,
  edgeSelected: 0.9,
  sectionFill: 0.32,
  sectionStroke: 0.78,
  sectionPlane: 0.12,
  verticalPlane: 0.13,
  grid: 0.48,
};
// 绘制值。取样留在 TERNARY_ALPHA。截面填充放到 0.50：邻区色差 7.8→12.2，最差字对比 5.02。
// 没选中的液相面 0.78→0.3：选中相区更突出，叠在一起的薄片少一些（用户 2026-10-22 定）。其余照取样。
// 立体图里的垂直切面 0.13→0.26，加边框（用户 2026-11-07：切面不够明显）。
export const TERNARY_PAINT = { ...TERNARY_ALPHA, sectionFill: 0.5, liquidus: 0.3, verticalPlane: 0.26 };
export const TERNARY_STAGE = { light: '#fbfaf6', dark: '#1a1c20' };
export const TERNARY_INK = { light: '#25282d', dark: '#f1f3f5' };
export const TERNARY_GRID = { light: '#78909c', dark: '#46586e' };

// 原站垂直截面的灰面：字色 0.13 叠在舞台底上。亮 #263238，暗 #d7e3ed。
export function verticalPlaneColor(theme) {
  const ink = theme === 'dark' ? [0xd7, 0xe3, 0xed] : [0x26, 0x32, 0x38];
  const stage = parseColor(TERNARY_STAGE[theme]);
  const fade = TERNARY_ALPHA.verticalPlane;
  return ink.map((v, i) => Math.round(v * fade + stage[i] * (1 - fade)));
}

export function ternaryFill(name) {
  if (typeof name === 'string' && name.includes('→')) return TERNARY_FILL['L+α+β+γ'];
  // CA 边的相区名是 L+γ+α、γ+α，和 L+α+γ、α+γ 是同一套相。
  const same = { 'L+γ+α': 'L+α+γ', 'γ+α': 'α+γ' };
  return TERNARY_FILL[same[name] || name] || TERNARY_FILL['α+β'];
}

// 截面描边跟填充分开。亮底用深色，暗底用浅色，灰面上对比度至少 3:1。填充仍是 TERNARY_FILL。
const SECTION_STROKE = {
  light: {
    L: '#1a3a4a', α: '#0c5c50', β: '#7a4a00', γ: '#3c2e78',
    'α+β': '#2a5214', 'α+γ': '#0e4660', 'β+γ': '#6a2840',
    'L+α': '#0a6a5c', 'L+β': '#8a5200', 'L+γ': '#4a3880',
    'L+α+β': '#0c3d66', 'L+α+γ': '#1a4a22', 'L+β+γ': '#7a3010',
    'α+β+γ': '#4a1838', 'L+α+β+γ': '#8e1230',
  },
  dark: {
    L: '#d5e4ee', α: '#7dffe4', β: '#ffd27a', γ: '#d2c4ff',
    'α+β': '#c6f09a', 'α+γ': '#9ad4f0', 'β+γ': '#ffc0c8',
    'L+α': '#5eefd8', 'L+β': '#ffcc66', 'L+γ': '#c4b0ff',
    'L+α+β': '#8ec8ff', 'L+α+γ': '#9ee08a', 'L+β+γ': '#ffb088',
    'α+β+γ': '#f0a0c0', 'L+α+β+γ': '#ff6d88',
  },
};

export function sectionLineStyle(name, pts, theme) {
  const same = { 'L+γ+α': 'L+α+γ', 'γ+α': 'α+γ' };
  const key = name.includes('→') ? 'L+α+β+γ' : (same[name] || name);
  const palette = SECTION_STROKE[theme] || SECTION_STROKE.light;
  const color = palette[key] || palette['α+β'];
  if (name.includes('→')) return { color, width: 2.75, dash: '', role: 'four' };
  const plus = (name.match(/\+/g) || []).length;
  const horizontal = pts && pts.length >= 2 && pts.every((point) => Math.abs(point[1] - pts[0][1]) < 1e-6);
  // 整段恒温的是二元三相线。名字常是 α+β 或 L+β，不能靠加号个数辨认。
  if (horizontal) return { color, width: 2.2, dash: '', role: 'invariant' };
  if (plus >= 2) return { color, width: 1.6, dash: '7 4', role: 'three' };
  if (name === 'L' || name.startsWith('L+')) return { color, width: 1.7, dash: '', role: 'liquidus' };
  return { color, width: 1.15, dash: '', role: 'solidus' };
}

function strokePx(line) {
  let total = 0;
  for (let i = 1; i < line.pts.length; i += 1) {
    const ds = (line.pts[i][0] - line.pts[i - 1][0]) * 460;
    const dt = (line.pts[i][1] - line.pts[i - 1][1]) * 500;
    total += Math.hypot(ds, dt);
  }
  return total;
}

// 同一名字既有恒温粗线又有曲线时，图例跟较长的那条曲线。只有恒温线时才用粗线。
export function pickLegendLine(name, lines) {
  const samples = lines.filter((line) => line.name === name);
  const ranked = samples.slice().sort((a, b) => strokePx(b) - strokePx(a));
  return ranked.find((line) => {
    const role = sectionLineStyle(name, line.pts, 'light').role;
    return role !== 'invariant' && role !== 'four';
  }) || ranked[0] || null;
}

// 相区名落在恒温线附近时挪到线的另一侧，仍要是同一个相区。挪不开才不写。
export function labelTemperature(lines, T, s, name, nameAt) {
  const bar = lines.find((line) => {
    const t0 = line.pts[0][1];
    if (!line.pts.every((point) => Math.abs(point[1] - t0) < 1e-6)) return false;
    if (Math.abs(T - t0) > 0.04) return false;
    const s0 = Math.min(...line.pts.map((point) => point[0]));
    const s1 = Math.max(...line.pts.map((point) => point[0]));
    return s > s0 - 0.02 && s < s1 + 0.02;
  });
  if (!bar) return T;
  const t0 = bar.pts[0][1];
  for (const next of [t0 - 0.05, t0 + 0.05]) {
    if (next <= 0.04 || next >= 0.96) continue;
    if (nameAt(next) === name) return next;
  }
  return null;
}
