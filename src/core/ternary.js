import { ISO_MELT, ISO_MELT_DEFAULT, isoPolygons, isoTie, resetIsoMelt, setIsoMelt } from './ternary-iso.js';
// 等边成分三角形。图8.3 的等腰坐标和图8.4 的直角坐标不另做一套。
// 屏幕方向跟原站：A 左上、B 右上、C 在下。toXY 是唯一的成分到平面映射。
// 三个核心模型是示意，温度从 0 到 1（支持自定义调节熔点与共晶温度）。

const H = Math.sqrt(3) / 2;

// 原站 ternary-textbook-models.js 的 PHASES。亮暗同一套色，不改全站 PHASE。
// 四相反应带用四相平面那一个色。
export const TERNARY_FILL = {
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
  const stage = [0, 2, 4].map((i) => parseInt(TERNARY_STAGE[theme].slice(1 + i, 3 + i), 16));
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

export function compositionGrid() {
  const lines = [];
  for (let k = 1; k <= 9; k += 1) {
    const t = k / 10;
    lines.push([[t, 0, 1 - t], [t, 1 - t, 0]]);
    lines.push([[0, t, 1 - t], [1 - t, t, 0]]);
    lines.push([[0, 1 - t, t], [1 - t, 0, t]]);
  }
  return lines;
}

export function boundaryControl(a, b, hostCentroid) {
  if (!hostCentroid) return null;
  if ([0, 1, 2].some((k) => a[k] <= 0.02 && b[k] <= 0.02)) return null;
  const [ax, ay] = toXY(a);
  const [bx, by] = toXY(b);
  const [cx, cy] = toXY(hostCentroid);
  const mx = (ax + bx) / 2;
  const my = (ay + by) / 2;
  let ox = mx - cx;
  let oy = my - cy;
  const len = Math.hypot(ox, oy) || 1;
  ox /= len;
  oy /= len;
  const q = fromXY(mx + ox * 0.012, my + oy * 0.012);
  if (q.some((v) => v < -0.02 || v > 1.02)) return null;
  return q;
}
const A = [1, 0, 0];
const B = [0, 1, 0];
const C = [0, 0, 1];
const E = [1 / 3, 1 / 3, 1 / 3];
// 原站预设和四相温度。谷线以上的形状仍用原来 0.50–0.65 那套公式，先换算再代入。
const INSOL_TE = 0.28;
const LIM_TE = 0.32;

// 旧配方把公开温度折进 0.50–0.65。formulaT 给未知 id 回退 recipe。端点是规格里的 te 和 top。
function legacyValley(T, te, top) {
  if (T <= te) return (T / te) * 0.5;
  if (T <= top) return 0.5 + ((T - te) / (top - te)) * 0.15;
  return 0.65 + ((T - top) / (1 - top)) * 0.35;
}

function formulaT(id, T) {
  const spec = id === 'insoluble' ? INSOL_SPEC : id === 'limited' ? LIM_SPEC : null;
  if (!spec) return T;
  return legacyValley(T, spec.te, spec.top);
}

export function weightsFromPercent(a, b, c) {
  if (Math.abs(a + b + c - 100) > 1e-6) throw new Error('三项之和要等于 100');
  return [a / 100, b / 100, c / 100];
}

export function toXY(w) {
  const c = w[2];
  return [w[1] + c / 2, (1 - c) * H];
}

export function fromXY(x, y) {
  const c = 1 - y / H;
  const b = x - c / 2;
  return [1 - b - c, b, c];
}

export function compositionOnFixedB(wB, param) {
  return [1 - wB - param, wB, param];
}

// 垂直截面的两种常用取法，返回百分数端点。fix：第 axis 组元含量定为 v，截线平行于对边。
// apex：从第 axis 个顶点引到对边，对边上另两组元按 v : 100−v 分。
export function sectionPreset(kind, axis, v) {
  const [y, z] = [0, 1, 2].filter((k) => k !== axis);
  const end = (main, second, third) => {
    const out = [0, 0, 0];
    out[axis] = main;
    out[y] = second;
    out[z] = third;
    return out;
  };
  if (kind === 'fix') return [end(v, 100 - v, 0), end(v, 0, 100 - v)];
  return [end(100, 0, 0), end(0, v, 100 - v)];
}

// 拖动落点：钳进三角形，取整到 1%，离边 2% 以内吸到边上，三项之和恰为 100。
export function snapPercent(w) {
  const raw = w.map((v) => Math.max(0, v));
  const sum = raw[0] + raw[1] + raw[2];
  const out = raw.map((v) => {
    const p = Math.round((v / sum) * 100);
    return p <= 2 ? 0 : p;
  });
  const big = out.indexOf(Math.max(...out));
  out[big] += 100 - out[0] - out[1] - out[2];
  return out;
}

export function freedom(phaseCount) {
  if (!Number.isInteger(phaseCount) || phaseCount < 1 || phaseCount > 4) {
    throw new Error('相数要在 1 到 4 之间');
  }
  return 4 - phaseCount;
}

export function mix(weights, points) {
  const out = [0, 0, 0];
  weights.forEach((weight, i) => {
    out[0] += weight * points[i][0];
    out[1] += weight * points[i][1];
    out[2] += weight * points[i][2];
  });
  return out;
}

export function barycentric(point, corners) {
  const p = toXY(point);
  const a = toXY(corners[0]);
  const b = toXY(corners[1]);
  const c = toXY(corners[2]);
  const v0 = [b[0] - a[0], b[1] - a[1]];
  const v1 = [c[0] - a[0], c[1] - a[1]];
  const v2 = [p[0] - a[0], p[1] - a[1]];
  const dot = (u, v) => u[0] * v[0] + u[1] * v[1];
  const d00 = dot(v0, v0);
  const d01 = dot(v0, v1);
  const d11 = dot(v1, v1);
  const d20 = dot(v2, v0);
  const d21 = dot(v2, v1);
  const denom = d00 * d11 - d01 * d01;
  const w1 = (d11 * d20 - d01 * d21) / denom;
  const w2 = (d00 * d21 - d01 * d20) / denom;
  return [1 - w1 - w2, w1, w2];
}

export function lever(origin, phaseA, phaseB) {
  const ab = [phaseA[0] - phaseB[0], phaseA[1] - phaseB[1], phaseA[2] - phaseB[2]];
  const ob = [origin[0] - phaseB[0], origin[1] - phaseB[1], origin[2] - phaseB[2]];
  const denom = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2];
  return (ob[0] * ab[0] + ob[1] * ab[1] + ob[2] * ab[2]) / denom;
}

export function collinear(p, q, r) {
  const u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
  const v = [r[0] - p[0], r[1] - p[1], r[2] - p[2]];
  const c = [
    u[1] * v[2] - u[2] * v[1],
    u[2] * v[0] - u[0] * v[2],
    u[0] * v[1] - u[1] * v[0],
  ];
  const scale = Math.max(1, Math.hypot(...u) * Math.hypot(...v));
  return Math.hypot(...c) <= 1e-9 * scale;
}

export function isConvex(poly) {
  const xy = poly.map(toXY);
  let sign = 0;
  for (let i = 0; i < xy.length; i += 1) {
    const p = xy[i];
    const q = xy[(i + 1) % xy.length];
    const r = xy[(i + 2) % xy.length];
    const cross = (q[0] - p[0]) * (r[1] - q[1]) - (q[1] - p[1]) * (r[0] - q[0]);
    if (Math.abs(cross) < 1e-12) continue;
    const next = Math.sign(cross);
    if (sign && next !== sign) return false;
    sign = next;
  }
  return sign !== 0;
}

const polyGeomCache = new WeakMap();

function polyXY(poly) {
  let g = polyGeomCache.get(poly);
  if (g && g.len === poly.length) return g;
  const n = poly.length;
  const xs = new Float64Array(n);
  const ys = new Float64Array(n);
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < n; i += 1) {
    const w = poly[i];
    const c = w[2];
    const x = w[1] + c / 2;
    const y = (1 - c) * H;
    xs[i] = x;
    ys[i] = y;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  g = { len: n, xs, ys, minX, maxX, minY, maxY };
  polyGeomCache.set(poly, g);
  return g;
}

function onBoundary(point, poly, eps = 1e-8) {
  const n = poly.length;
  if (!n) return false;
  const c = point[2];
  const px = point[1] + c / 2;
  const py = (1 - c) * H;
  const g = polyXY(poly);
  if (px < g.minX - eps || px > g.maxX + eps || py < g.minY - eps || py > g.maxY + eps) return false;
  const { xs, ys } = g;
  const eps2 = eps * eps;
  for (let i = 0; i < n; i += 1) {
    const j = i + 1 < n ? i + 1 : 0;
    const ax = xs[i];
    const ay = ys[i];
    const abx = xs[j] - ax;
    const aby = ys[j] - ay;
    const apx = px - ax;
    const apy = py - ay;
    const l2 = abx * abx + aby * aby;
    if (l2 < 1e-16) {
      if (apx * apx + apy * apy <= eps2) return true;
      continue;
    }
    const t = Math.min(1, Math.max(0, (apx * abx + apy * aby) / l2));
    const dx = ax + abx * t - px;
    const dy = ay + aby * t - py;
    if (dx * dx + dy * dy <= eps2) return true;
  }
  return false;
}

export function interior(point, poly) {
  return contains(point, poly) && !onBoundary(point, poly);
}

export function contains(point, poly) {
  const n = poly.length;
  if (!n) return false;
  const c = point[2];
  const x = point[1] + c / 2;
  const y = (1 - c) * H;
  const g = polyXY(poly);
  const eps = 1e-8;
  if (x < g.minX - eps || x > g.maxX + eps || y < g.minY - eps || y > g.maxY + eps) return false;
  if (onBoundary(point, poly)) return true;
  const { xs, ys } = g;
  let inside = false;
  for (let i = 0, j = n - 1; i < n; j = i, i += 1) {
    const xi = xs[i];
    const yi = ys[i];
    const xj = xs[j];
    const yj = ys[j];
    const hit = (yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (hit) inside = !inside;
  }
  return inside;
}

function edgeClearancePx(point, poly, scale) {
  const [x, y] = toXY(point);
  let best = Infinity;
  for (let i = 0; i < poly.length; i += 1) {
    const [ax, ay] = toXY(poly[i]);
    const [bx, by] = toXY(poly[(i + 1) % poly.length]);
    const dx = bx - ax;
    const dy = by - ay;
    const l2 = dx * dx + dy * dy || 1;
    let t = ((x - ax) * dx + (y - ay) * dy) / l2;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    best = Math.min(best, Math.hypot(x - (ax + t * dx), y - (ay + t * dy)) * scale);
  }
  return best;
}

// 标签锚点取离边界最远的候选。px 是到边界的屏幕距离，调用方用 6px 决定留在区内还是改引线。
export function labelClearance(poly, scale = 500) {
  if (!poly || poly.length < 3) return { point: null, px: 0 };
  const centroid = [0, 0, 0];
  for (const p of poly) for (let k = 0; k < 3; k += 1) centroid[k] += p[k];
  centroid[0] /= poly.length;
  centroid[1] /= poly.length;
  centroid[2] /= poly.length;
  const candidates = [];
  if (contains(centroid, poly)) candidates.push(centroid);
  for (let i = 0; i < poly.length; i += 1) {
    const next = poly[(i + 1) % poly.length];
    const mid = poly[i].map((v, k) => (v + next[k]) / 2);
    const inward = mid.map((v, k) => v * 0.65 + centroid[k] * 0.35);
    const toward = poly[i].map((v, k) => centroid[k] * 0.55 + v * 0.45);
    if (contains(inward, poly)) candidates.push(inward);
    if (contains(toward, poly)) candidates.push(toward);
  }
  let best = candidates[0] || centroid;
  let px = candidates.length ? edgeClearancePx(best, poly, scale) : 0;
  for (const p of candidates) {
    const d = edgeClearancePx(p, poly, scale);
    if (d > px) {
      px = d;
      best = p;
    }
  }
  return { point: best, px };
}

export function polygonArea(poly) {
  const xy = poly.map(toXY);
  let sum = 0;
  for (let i = 0; i < xy.length; i += 1) {
    const p = xy[i];
    const q = xy[(i + 1) % xy.length];
    sum += p[0] * q[1] - q[0] * p[1];
  }
  return Math.abs(sum) / 2;
}

function isoHalfPx(text) {
  let width = 0;
  for (const ch of text) width += ch.charCodeAt(0) > 255 ? 14 : 8;
  return Math.max(width / 2, 8);
}

function isoBoxInside(px, py, half, halfH, poly, scale) {
  const corners = [
    [px - half, py - halfH],
    [px + half, py - halfH],
    [px + half, py + halfH],
    [px - half, py + halfH],
  ];
  return corners.every(([x, y]) => {
    const w = fromXY(x / scale, y / scale);
    return w[0] > 0.004 && w[1] > 0.004 && w[2] > 0.004 && contains(w, poly);
  });
}

const CLEAR_GAP = 16;

function crowdCost(box, taken, extra = []) {
  let nearest = 999;
  for (const other of taken) nearest = Math.min(nearest, gapBoxes(box, other));
  for (const other of extra) nearest = Math.min(nearest, gapBoxes(box, other));
  return nearest >= CLEAR_GAP ? 0 : (CLEAR_GAP - nearest) * 40;
}

function isoHome(item, scale) {
  const site = labelClearance(item.row.polygon, scale);
  if (!site.point) return null;
  for (const font of [1, 0.85]) {
    const half = isoHalfPx(item.caption) * font;
    const halfH = 8 * font;
    const need = Math.min(half, 22) + 6;
    if (!(site.px >= need)) continue;
    const [x, y] = toXY(site.point);
    const px = x * scale;
    const py = y * scale;
    return { x0: px - half, y0: py - halfH, x1: px + half, y1: py + halfH };
  }
  return null;
}

function circleHitsBox(x, y, r, box) {
  const cx = Math.max(box.x0, Math.min(x, box.x1));
  const cy = Math.max(box.y0, Math.min(y, box.y1));
  return (cx - x) ** 2 + (cy - y) ** 2 <= r * r;
}

function isoOwnOrBlank(px, py, scale, own, hosts) {
  const w = fromXY(px / scale, py / scale);
  if (contains(w, own)) return true;
  if (w[0] < 0.004 || w[1] < 0.004 || w[2] < 0.004) return true;
  return !hosts.some((poly) => poly !== own && contains(w, poly));
}

// 字框跨在两个相区上。互不溶的细三角形放不下字，字要整个落在邻区里，由引线指回去。
function isoBoxSplit(box, scale, hosts) {
  const pts = [box.x0, (box.x0 + box.x1) / 2, box.x1].flatMap((x) => [box.y0, box.y1].map((y) => fromXY(x / scale, y / scale)));
  const home = hosts.find((poly) => contains(pts[0], poly));
  return !home || pts.some((w) => !contains(w, home));
}

// 横排放不下的细区，字沿最长的边转过去，和图 8.13 的 L+B+C 一样。half、halfH 是转后的外接框，别的字照旧躲它。
function turnedCaption(item, scale, site, overlaps, blocked, fonts = [1, 0.85, 0.7, 0.6]) {
  const own = item.row.polygon;
  const xy = own.map((w) => toXY(w).map((v) => v * scale));
  let deg = 0;
  let longest = 0;
  xy.forEach((p, i) => {
    const q = xy[(i + 1) % xy.length];
    const length = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (length <= longest) return;
    longest = length;
    deg = (Math.atan2(q[1] - p[1], q[0] - p[0]) * 180) / Math.PI;
  });
  if (deg > 90) deg -= 180;
  if (deg <= -90) deg += 180;
  const cos = Math.cos((deg * Math.PI) / 180);
  const sin = Math.sin((deg * Math.PI) / 180);
  const xs = xy.map((p) => p[0]);
  const ys = xy.map((p) => p[1]);
  const [sx, sy] = toXY(site.point).map((v) => v * scale);
  for (const font of fonts) {
    const along = isoHalfPx(item.caption) * font;
    const across = 8 * font;
    const half = along * Math.abs(cos) + across * Math.abs(sin);
    const halfH = along * Math.abs(sin) + across * Math.abs(cos);
    const rim = (px, py, a, b) => [[-a, -b], [0, -b], [a, -b], [a, b], [0, b], [-a, b]]
      .map(([u, v]) => [px + u * cos - v * sin, py + u * sin + v * cos]);
    let best = null;
    for (let py = Math.min(...ys); py <= Math.max(...ys); py += 1.5) {
      for (let px = Math.min(...xs); px <= Math.max(...xs); px += 1.5) {
        const key = Math.hypot(px - sx, py - sy);
        if (best && key >= best.key) continue;
        if (!rim(px, py, along + 0.5, across + 0.5).every(([x, y]) => {
          const w = fromXY(x / scale, y / scale);
          return Math.min(...w) > 0.004 && contains(w, own);
        })) continue;
        const box = { x0: px - half, y0: py - halfH, x1: px + half, y1: py + halfH };
        if (overlaps(box) || blocked(px, py)) continue;
        const corners = rim(px, py, along, across).filter((_, i) => i !== 1 && i !== 4);
        best = { key, box, px, py, corners };
      }
    }
    if (best) {
      const { box, px, py, corners } = best;
      const point = fromXY(px / scale, py / scale);
      return {
        box,
        spot: {
          caption: item.caption, point, anchor: point, leader: false,
          row: item.row, x: px, y: py, half, halfH, scale: font,
          anchorX: px, anchorY: py, rotate: deg, corners,
        },
      };
    }
  }
  return null;
}

function placeIsoCaption(item, scale, taken, hosts, reserved, anchors, leaderFirst, preferLeaderOverSmall = false) {
  const own = item.row.polygon;
  const site = labelClearance(own, scale);
  if (!site.point) return null;
  const hitsAnchor = (box) => anchors.some((dot) => circleHitsBox(dot.x, dot.y, 2.2, box));
  const overlaps = (box) => hitsAnchor(box) || taken.some((other) => gapBoxes(box, other) < 4);
  const blocked = (px, py) => taken.some((box) => circleHitsBox(px, py, 2.2, box));
  for (const font of [1, 0.85]) {
    const half = isoHalfPx(item.caption) * font;
    const halfH = 8 * font;
    const need = Math.min(half, 22) + 6;
    if (!(site.px >= need)) continue;
    const [x, y] = toXY(site.point);
    const px = x * scale;
    const py = y * scale;
    const box = { x0: px - half, y0: py - halfH, x1: px + half, y1: py + halfH };
    if (overlaps(box) || blocked(px, py)) continue;
    return {
      box,
      spot: {
        caption: item.caption, point: site.point, anchor: site.point, leader: false,
        row: item.row, x: px, y: py, half, halfH, scale: font,
        anchorX: px, anchorY: py,
      },
    };
  }
  const anchorPts = [site.point];
  const xy = own.map(toXY);
  const minX = Math.min(...xy.map((p) => p[0]));
  const maxX = Math.max(...xy.map((p) => p[0]));
  const minY = Math.min(...xy.map((p) => p[1]));
  const maxY = Math.max(...xy.map((p) => p[1]));
  for (let y = minY; y <= maxY; y += 0.05) {
    for (let x = minX; x <= maxX; x += 0.05) {
      const w = fromXY(x, y);
      if (contains(w, own)) anchorPts.push(w);
    }
  }
  for (const font of [1, 0.85]) {
    const half = isoHalfPx(item.caption) * font;
    const halfH = 8 * font;
    for (const point of anchorPts) {
      const [x, y] = toXY(point);
      const px = x * scale;
      const py = y * scale;
      if (blocked(px, py)) continue;
      const box = { x0: px - half, y0: py - halfH, x1: px + half, y1: py + halfH };
      if (overlaps(box) || !isoBoxInside(px, py, half, halfH, own, scale)) continue;
      return {
        box,
        spot: {
          caption: item.caption, point, anchor: point, leader: false,
          row: item.row, x: px, y: py, half, halfH, scale: font,
          anchorX: px, anchorY: py,
        },
      };
    }
  }
  if (leaderFirst) {
    const turned = turnedCaption(
      item,
      scale,
      site,
      overlaps,
      blocked,
      preferLeaderOverSmall ? [1, 0.85] : [1, 0.85, 0.7, 0.6],
    );
    if (turned) return turned;
  }
  // 窄带装不下一整个字框。字心留在区内；字框若盖住邻区字心，就改走引线，免得先放的窄区把邻区名字挤掉。
  if (!leaderFirst && contains(site.point, own)) {
    const neighborSites = [];
    for (const poly of hosts) {
      if (poly === own || !(polygonArea(poly) > 1e-4)) continue;
      const other = labelClearance(poly, scale);
      if (other.point) neighborSites.push(other.point);
    }
    for (const font of [1, 0.85]) {
      const half = isoHalfPx(item.caption) * font;
      const halfH = 8 * font;
      const [x, y] = toXY(site.point);
      const px = x * scale;
      const py = y * scale;
      if (blocked(px, py)) continue;
      const box = { x0: px - half, y0: py - halfH, x1: px + half, y1: py + halfH };
      if (overlaps(box)) continue;
      const buries = neighborSites.some((point) => {
        const [ox, oy] = toXY(point);
        const qx = ox * scale;
        const qy = oy * scale;
        const dx = Math.max(box.x0 - qx, 0, qx - box.x1);
        const dy = Math.max(box.y0 - qy, 0, qy - box.y1);
        return Math.hypot(dx, dy) < 4;
      });
      if (buries) continue;
      return {
        box,
        spot: {
          caption: item.caption, point: site.point, anchor: site.point, leader: false,
          row: item.row, x: px, y: py, half, halfH, scale: font,
          anchorX: px, anchorY: py,
        },
      };
    }
  }
  let best = null;
  const consider = (px, py, font, apx, apy, anchorPoint) => {
    if (blocked(apx, apy)) return;
    const half = isoHalfPx(item.caption) * font;
    const halfH = 8 * font;
    const box = { x0: px - half, y0: py - halfH, x1: px + half, y1: py + halfH };
    if (overlaps(box) || (leaderFirst && !boxInTriangle(px, py, half, halfH, scale))) return;
    const corners = [[box.x0, box.y0], [box.x1, box.y0], [box.x1, box.y1], [box.x0, box.y1]];
    if (!corners.every(([x, y]) => isoOwnOrBlank(x, y, scale, own, hosts))) return;
    if (!isoOwnOrBlank(px, py, scale, own, hosts)) return;
    const dx = px - apx;
    const dy = py - apy;
    if (dx * dx + dy * dy < 1) return;
    const fit = Math.min(half / Math.abs(dx || 1e-9), halfH / Math.abs(dy || 1e-9));
    if (fit >= 1) return;
    const tipX = px - dx * fit;
    const tipY = py - dy * fit;
    for (let k = 0; k <= 6; k += 1) {
      const u = k / 6;
      if (!isoOwnOrBlank(apx + (tipX - apx) * u, apy + (tipY - apy) * u, scale, own, hosts)) return;
    }
    const len = Math.hypot(dx, dy) * (1 - fit);
    if (len > 0.15 * scale || len < 1) return;
    const key = (font < 1 ? 10000 : 0) + crowdCost(box, taken, reserved) + len;
    if (best && key >= best.key) return;
    best = {
      key,
      box,
      spot: {
        caption: item.caption, point: fromXY(px / scale, py / scale), anchor: anchorPoint, leader: true,
        row: item.row, x: px, y: py, half, halfH, scale: font,
        anchorX: apx, anchorY: apy,
      },
    };
  };
  for (const anchorPoint of anchorPts) {
    const [ax, ay] = toXY(anchorPoint);
    const apx = ax * scale;
    const apy = ay * scale;
    if (blocked(apx, apy)) continue;
    for (const font of [1, 0.85]) {
      const half = isoHalfPx(item.caption) * font;
      const yLo = Math.max(-16, apy - 68);
      const yHi = Math.min(scale * 0.96, apy + 68);
      const xLo = Math.max(-16, apx - 68);
      const xHi = Math.min(scale + 16, apx + 68);
      for (let y = yLo; y <= yHi; y += 8) {
        for (let x = xLo; x <= xHi; x += 8) consider(x, y, font, apx, apy, anchorPoint);
      }
    }
    if (best && best.spot.scale === 1) break;
  }
  if (best) return best;
  const [sx, sy] = toXY(site.point);
  const spx = sx * scale;
  const spy = sy * scale;
  const looseAnchors = [];
  for (const anchorPoint of anchorPts) {
    const [ax, ay] = toXY(anchorPoint);
    const apx = ax * scale;
    const apy = ay * scale;
    if (blocked(apx, apy)) continue;
    looseAnchors.push({ anchorPoint, apx, apy, dist: Math.hypot(apx - spx, apy - spy) });
  }
  looseAnchors.sort((a, b) => a.dist - b.dist);
  if (looseAnchors.length > 16) looseAnchors.length = 16;
  if (!looseAnchors.length && own.length >= 3) {
    for (const v of own) {
      for (const t of [0.35, 0.5, 0.65]) {
        const p = [
          site.point[0] + (v[0] - site.point[0]) * t,
          site.point[1] + (v[1] - site.point[1]) * t,
          site.point[2] + (v[2] - site.point[2]) * t,
        ];
        if (!contains(p, own)) continue;
        const [ax, ay] = toXY(p);
        const apx = ax * scale;
        const apy = ay * scale;
        if (blocked(apx, apy)) continue;
        looseAnchors.push({ anchorPoint: p, apx, apy, dist: Math.hypot(apx - spx, apy - spy) });
      }
    }
    looseAnchors.sort((a, b) => a.dist - b.dist);
    if (looseAnchors.length > 16) looseAnchors.length = 16;
  }
  const searchLoose = (strict) => {
    for (const { anchorPoint, apx, apy } of looseAnchors) {
      for (const font of [1, 0.85]) {
        const half = isoHalfPx(item.caption) * font;
        const halfH = 8 * font;
        for (let y = apy - 64; y <= apy + 64; y += 8) {
          for (let x = apx - 64; x <= apx + 64; x += 8) {
            const box = { x0: x - half, y0: y - halfH, x1: x + half, y1: y + halfH };
            if (overlaps(box) || (leaderFirst && !boxInTriangle(x, y, half, halfH, scale))) continue;
            const dx = x - apx;
            const dy = y - apy;
            if (dx * dx + dy * dy < 1) continue;
            const fit = Math.min(half / Math.abs(dx || 1e-9), halfH / Math.abs(dy || 1e-9));
            if (fit >= 1) continue;
            const tipX = x - dx * fit;
            const tipY = y - dy * fit;
            const corners = [[box.x0, box.y0], [box.x1, box.y0], [box.x1, box.y1], [box.x0, box.y1]];
            const inside = isoBoxInside(x, y, half, halfH, own, scale);
            if (strict) {
              const margin = corners.every(([cx, cy]) => isoOwnOrBlank(cx, cy, scale, own, hosts));
              if (!inside && !margin) continue;
              if (!isoOwnOrBlank(x, y, scale, own, hosts)) continue;
              let shaftHome = true;
              for (let k = 0; k <= 6; k += 1) {
                const u = k / 6;
                if (!isoOwnOrBlank(apx + (tipX - apx) * u, apy + (tipY - apy) * u, scale, own, hosts)) shaftHome = false;
              }
              if (!shaftHome) continue;
            }
            const len = Math.hypot(dx, dy) * (1 - fit);
            if (len > 0.15 * scale || len < 1) continue;
            const key = (inside ? 0 : 5000) + len + (font < 1 ? 1000 : 0) + (leaderFirst && isoBoxSplit(box, scale, hosts) ? 2000 : 0);
            if (best && key >= best.key) continue;
            best = {
              key,
              box,
              spot: {
                caption: item.caption, point: fromXY(x / scale, y / scale), anchor: anchorPoint, leader: true,
                row: item.row, x, y, half, halfH, scale: font,
                anchorX: apx, anchorY: apy,
              },
            };
          }
        }
      }
      if (best && (!leaderFirst || !isoBoxSplit(best.box, scale, hosts))) break;
    }
  };
  searchLoose(true);
  if (!best) searchLoose(false);
  if (leaderFirst && preferLeaderOverSmall && (!best || isoBoxSplit(best.box, scale, hosts))) {
    const fallbackTurned = turnedCaption(item, scale, site, overlaps, blocked, [0.7, 0.6]);
    if (fallbackTurned) return fallbackTurned;
  }
  return best;
}

const isoCache = new Map();

function boxInTriangle(px, py, half, halfH, scale) {
  const corners = [
    [px - half, py - halfH],
    [px + half, py - halfH],
    [px + half, py + halfH],
    [px - half, py + halfH],
  ];
  return corners.every(([x, y]) => {
    const w = fromXY(x / scale, y / scale);
    return w[0] > 0.004 && w[1] > 0.004 && w[2] > 0.004;
  });
}

function spotBox(spot) {
  const halfH = spot.halfH || 8;
  return { x0: spot.x - spot.half, y0: spot.y - halfH, x1: spot.x + spot.half, y1: spot.y + halfH };
}

function pullLeaving(out, scale) {
  const overlap = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
  const dotHits = (x, y, box) => {
    const cx = Math.max(box.x0, Math.min(x, box.x1));
    const cy = Math.max(box.y0, Math.min(y, box.y1));
    return (cx - x) ** 2 + (cy - y) ** 2 <= 2.2 ** 2;
  };
  for (const spot of out) {
    if (!spot.row?.polygon || spot.row.polygon.length < 3 || spot.rotate != null) continue;
    const halfH = spot.halfH || 8;
    const pointIn = contains(spot.point, spot.row.polygon);
    const boxIn = boxInTriangle(spot.x, spot.y, spot.half, halfH, scale);
    // 细区转过去也放不下时，字留在邻区由引线指回去，不往里压小。只有字框出了三角形才挪。
    if (boxIn) continue;
    if (!contains(spot.anchor, spot.row.polygon)) continue;
    // 字心必须留在本区。薄区把字号收到放得进为止，不把字停进邻区。
    const baseHalf = isoHalfPx(spot.caption);
    let best = null;
    for (const font of [1, 0.85, 0.7, 0.55, 0.4, 0.3]) {
      const half = baseHalf * font;
      const fontH = 8 * font;
      const step = font <= 0.4 ? 1 : 2;
      const yMax = scale * H - fontH;
      for (let y = fontH; y <= yMax; y += step) {
        for (let x = half; x <= scale - half; x += step) {
          if (!boxInTriangle(x, y, half, fontH, scale)) continue;
          const w = fromXY(x / scale, y / scale);
          if (!contains(w, spot.row.polygon)) continue;
          const box = { x0: x - half, y0: y - fontH, x1: x + half, y1: y + fontH };
          if (out.some((other) => other !== spot && overlap(box, spotBox(other)))) continue;
          if (out.some((other) => other !== spot && dotHits(other.anchorX, other.anchorY, box))) continue;
          if (dotHits(spot.anchorX, spot.anchorY, box)) continue;
          const dx = x - spot.anchorX;
          const dy = y - spot.anchorY;
          if (dx * dx + dy * dy < 1) continue;
          const fit = Math.min(half / Math.abs(dx || 1e-9), fontH / Math.abs(dy || 1e-9));
          if (fit >= 1) continue;
          const len = Math.hypot(dx, dy) * (1 - fit);
          if (len > 0.15 * scale || len < 1) continue;
          const key = (1 - font) * 10000 + len;
          if (best && key >= best.key) continue;
          best = { key, x, y, half, halfH: fontH, font, w };
        }
      }
      if (best) break;
    }
    if (!best && !boxIn) {
      const yMax = scale * H - halfH;
      for (let y = halfH; y <= yMax; y += 4) {
        for (let x = spot.half; x <= scale - spot.half; x += 4) {
          if (!boxInTriangle(x, y, spot.half, halfH, scale)) continue;
          const box = { x0: x - spot.half, y0: y - halfH, x1: x + spot.half, y1: y + halfH };
          if (out.some((other) => other !== spot && overlap(box, spotBox(other)))) continue;
          if (out.some((other) => other !== spot && dotHits(other.anchorX, other.anchorY, box))) continue;
          if (dotHits(spot.anchorX, spot.anchorY, box)) continue;
          const dx = x - spot.anchorX;
          const dy = y - spot.anchorY;
          if (dx * dx + dy * dy < 1) continue;
          const fit = Math.min(spot.half / Math.abs(dx || 1e-9), halfH / Math.abs(dy || 1e-9));
          if (fit >= 1) continue;
          const len = Math.hypot(dx, dy) * (1 - fit);
          if (len > 0.15 * scale || len < 1) continue;
          if (best && len >= best.key) continue;
          best = { key: len, x, y, half: spot.half, halfH, font: spot.scale || 1, w: fromXY(x / scale, y / scale) };
        }
      }
    }
    if (!best) continue;
    spot.x = best.x;
    spot.y = best.y;
    spot.half = best.half;
    spot.halfH = best.halfH;
    spot.scale = best.font;
    spot.point = best.w;
    spot.leader = true;
  }
}

// T=te 的四相平面：三块的名字在各自重心，平面名从 E 引到虚线夹角里，不压虚线。
function planeCaptions(plane, scale) {
  const spot = (caption, point, anchor) => {
    const [x, y] = toXY(point).map((v) => v * scale);
    const [anchorX, anchorY] = toXY(anchor).map((v) => v * scale);
    return {
      caption, point, anchor, leader: point !== anchor, row: plane,
      x, y, half: isoHalfPx(caption), halfH: 8, scale: 1, anchorX, anchorY,
    };
  };
  const E = plane.parts[0].polygon[2];
  const [ex, ey] = toXY(E);
  const out = plane.parts.map(({ name, polygon: [p, q, r] }) => {
    const center = p.map((v, k) => (v + q[k] + r[k]) / 3);
    return spot(name, center, center);
  });
  out.push(spot(plane.label, fromXY(ex, ey + 36 / scale), E));
  return out;
}

// 等温截面写在区内的名字。放不下的用短引线，仍留在三角形里。图例不走这里。
export function isothermCaptions(model, T, scale = 450) {
  const key = `${model.id}|${T}|${scale}`;
  const cached = isoCache.get(key);
  if (cached) return cached;
  const rows = horizontal(model, T).filter((row) => row.polygon && row.polygon.length >= 3);
  const best = new Map();
  for (const row of rows) {
    const area = polygonArea(row.polygon);
    const caption = row.label || row.name;
    const prev = best.get(caption);
    if (!prev || area > prev.area) best.set(caption, { area, row });
  }
  const pending = [];
  for (const [caption, spot] of best) {
    if (spot.row.parts) continue;
    // 小角和细条也要名字。顶点字母不是相名，四相平面除外。
    if (!(spot.area > 1e-4) || (spot.row.vertexLabels && spot.row.kind !== '四相平面')) continue;
    pending.push({ caption, area: spot.area, row: spot.row });
  }
  pending.sort((a, b) => a.area - b.area);
  const hosts = rows.map((row) => row.polygon);
  const homes = pending.map((item) => ({ caption: item.caption, box: isoHome(item, scale) })).filter((row) => row.box);
  const plane = rows.find((row) => row.parts);
  const out = plane ? planeCaptions(plane, scale) : [];
  const taken = out.map(spotBox);
  const anchors = out.map((spot) => ({ x: spot.anchorX, y: spot.anchorY }));
  if (model.id === 'limited') {
    const fourPhase = rows.find((row) => row.kind === '四相平面' && row.interiorLabel?.point);
    if (fourPhase) {
      const [ex, ey] = toXY(fourPhase.interiorLabel.point).map((v) => v * scale);
      anchors.push({ x: ex, y: ey });
      taken.push({ x0: ex - 7, y0: ey - 7, x1: ex + 7, y1: ey + 7 });
      // drawPhaseTags 把 E (L) 写在点正下方（SVG +18px 对应数学 y -18px），预留避让框免与四相标题重叠。
      taken.push({ x0: ex - 28, y0: ey - 29, x1: ex + 28, y1: ey - 7 });
    }
  }
  for (const item of pending) {
    const reserved = homes.filter((row) => row.caption !== item.caption).map((row) => row.box);
    const placed = placeIsoCaption(item, scale, taken, hosts, reserved, anchors, model.id === 'insoluble' || model.id === 'limited', model.id === 'limited');
    if (!placed) continue;
    taken.push(placed.box);
    anchors.push({ x: placed.spot.anchorX, y: placed.spot.anchorY });
    out.push(placed.spot);
  }
  if (model.id === 'limited' || horizontal(model, T).some((row) => row.polygon && row.polygon.length < 3)) {
    pullLeaving(out, scale);
  }
  isoCache.set(key, out);
  return out;
}

export function openSegmentsCross(p, q, r, s) {
  const P = toXY(p);
  const Q = toXY(q);
  const R = toXY(r);
  const S = toXY(s);
  const side = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  return side(P, Q, R) * side(P, Q, S) < 0 && side(R, S, P) * side(R, S, Q) < 0;
}

function uOf(T) {
  if (T >= 0.65) return (T - 0.3) / 0.7;
  const t = (0.65 - T) / 0.15;
  return 0.5 - t / 6;
}

function valley(T) {
  const u = uOf(T);
  const c = 1 - 2 * u;
  return {
    ab: [u, u, c],
    bc: [c, u, u],
    ca: [u, c, u],
  };
}

function bowed(p, q, amp) {
  const mid = p.map((v, i) => (v + q[i]) / 2);
  const d = q.map((v, i) => v - p[i]);
  let nrm = [d[1] - d[2], d[2] - d[0], d[0] - d[1]];
  const toward = E.map((v, i) => v - mid[i]);
  const dot = nrm[0] * toward[0] + nrm[1] * toward[1] + nrm[2] * toward[2];
  if (dot < 0) nrm = nrm.map((v) => -v);
  const len = Math.hypot(...nrm) || 1;
  const ctrl = mid.map((v, i) => v + (nrm[i] / len) * amp);
  const out = [];
  for (let k = 1; k <= 4; k += 1) {
    const t = k / 5;
    const o = 1 - t;
    out.push([0, 1, 2].map((i) => o * o * p[i] + 2 * o * t * ctrl[i] + t * t * q[i]));
  }
  return out;
}

function smoothLoop(points, amp) {
  const out = [];
  for (let i = 0; i < points.length; i += 1) {
    const p = points[i];
    const q = points[(i + 1) % points.length];
    out.push(p);
    if (i % 2 === 1) out.push(...bowed(p, q, amp));
  }
  return out;
}

function polygonFor(recipe, T) {
  const [kind, arg] = recipe;
  if (kind === 'corners') return [A, B, C];
  if (kind === 'fixed') return arg.map((p) => p.slice());
  const u = uOf(T);
  const amp = u <= 0.5 ? 0 : 0.028 * Math.min(1, (u - 0.5) / 0.02);
  if (kind === 'hex') {
    return smoothLoop([
      [u, 1 - u, 0],
      [1 - u, u, 0],
      [0, u, 1 - u],
      [0, 1 - u, u],
      [1 - u, 0, u],
      [u, 0, 1 - u],
    ], amp);
  }
  if (kind === 'cut') {
    const ab = [u, 1 - u, 0];
    const bc = [0, u, 1 - u];
    const ca = [u, 0, 1 - u];
    if (arg === 'A') return [A, ab, ...bowed(ab, ca, amp), ca];
    if (arg === 'B') return [B, bc, ...bowed(bc, [1 - u, u, 0], amp), [1 - u, u, 0]];
    return [C, [1 - u, 0, u], ...bowed([1 - u, 0, u], [0, 1 - u, u], amp), [0, 1 - u, u]];
  }
  const v = valley(T);
  if (kind === 'liquid3') return [v.ab, v.bc, v.ca];
  if (kind === 'fan') {
    if (arg === 'A') return [A, v.ab, v.ca];
    if (arg === 'B') return [B, v.bc, v.ab];
    return [C, v.ca, v.bc];
  }
  if (kind === 'edge') {
    if (arg === 'ab') return [A, B, v.ab];
    if (arg === 'bc') return [B, C, v.bc];
    return [C, A, v.ca];
  }
  if (kind === 'solFan' || kind === 'solEdge') return solubilityPolygon(kind, arg, T);
  throw new Error(`未知相区 ${kind}`);
}

function mixPoint(p, q, t) {
  return p.map((v, i) => v + (q[i] - v) * t);
}

function solubilityPolygon(kind, arg, T) {
  const t = Math.min(1, Math.max(0, (0.65 - T) / 0.15));
  const sa = mixPoint(A, AS, t);
  const sb = mixPoint(B, BS, t);
  const sc = mixPoint(C, GS, t);
  const v = valley(T);
  if (kind === 'solFan') {
    if (arg === 'A') return [sa, v.ab, v.ca];
    if (arg === 'B') return [sb, v.bc, v.ab];
    return [sc, v.ca, v.bc];
  }
  if (arg === 'ab') return [sa, sb, v.ab];
  if (arg === 'bc') return [sb, sc, v.bc];
  return [sc, sa, v.ca];
}

function inRange(region, T) {
  if (region.exact) return Math.abs(T - region.range[0]) <= 1e-9;
  const [t0, t1] = region.range;
  const above = region.open === 'start' || region.open === 'both' ? T > t0 + 1e-12 : T >= t0 - 1e-12;
  const below = region.open === 'end' || region.open === 'both' ? T < t1 - 1e-12 : T <= t1 + 1e-12;
  return above && below;
}

const AS = [0.8, 0.1, 0.1];
const BS = [0.1, 0.8, 0.1];
const GS = [0.1, 0.1, 0.8];

function dedupPoly(poly) {
  const out = [];
  for (const p of poly) {
    const prev = out[out.length - 1];
    if (prev && p.every((v, i) => Math.abs(v - prev[i]) < 1e-7)) continue;
    out.push(p);
  }
  if (out.length > 1 && out[0].every((v, i) => Math.abs(v - out[out.length - 1][i]) < 1e-7)) out.pop();
  return out;
}


const PHASE_RANK = { L: 0, α: 1, β: 2, γ: 3 };

function orderPhases(side) {
  const parts = side.split('+').filter(Boolean);
  if (!parts.length || parts.some((part) => PHASE_RANK[part] == null)) return side;
  return parts.slice().sort((a, b) => PHASE_RANK[a] - PHASE_RANK[b]).join('+');
}

// 三元输出只认这一套：L 在前，然后 α、β、γ。加号和箭头两侧都不加空格。铁碳的 γ+α 不走这里。
export function phaseName(name) {
  const text = String(name).replace(/\s+/g, '');
  if (!text) return text;
  if (text.includes('→')) return text.split('→').map(orderPhases).join('→');
  return orderPhases(text);
}

// 取景底边再往下。-0.22 时顶点 C 的字压在底部图例上。
export const SPACE_BOTTOM_ANCHOR = -0.42;

export function segmentHitsBox(a, b, box, pad = 1) {
  const x0 = box.x0 - pad;
  const y0 = box.y0 - pad;
  const x1 = box.x1 + pad;
  const y1 = box.y1 + pad;
  const inside = (p) => p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1;
  if (inside(a) || inside(b)) return true;
  const rect = [
    [{ x: x0, y: y0 }, { x: x1, y: y0 }],
    [{ x: x1, y: y0 }, { x: x1, y: y1 }],
    [{ x: x1, y: y1 }, { x: x0, y: y1 }],
    [{ x: x0, y: y1 }, { x: x0, y: y0 }],
  ];
  const cross = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const cuts = (p, q, r, s) => {
    const d1 = cross(p, q, r);
    const d2 = cross(p, q, s);
    const d3 = cross(r, s, p);
    const d4 = cross(r, s, q);
    return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
  };
  return rect.some(([r, s]) => cuts(a, b, r, s));
}

export function captionPixelWidth(text) {
  let width = 20;
  for (const ch of String(text)) {
    if (ch === '→') width += 40;
    else if (ch === '+') width += 36;
    else width += 42;
  }
  return Math.max(32, Math.ceil(width));
}

export function labelSites(reach = 0.28, step = 0.04) {
  const sites = [{ dx: 0, dy: 0 }];
  for (let dy = -reach; dy <= reach + 1e-9; dy += step) {
    for (let dx = -reach; dx <= reach + 1e-9; dx += step) {
      if (Math.abs(dx) < 1e-9 && Math.abs(dy) < 1e-9) continue;
      if (dx * dx + dy * dy > reach * reach + 1e-9) continue;
      sites.push({ dx, dy });
    }
  }
  return sites;
}

export function pickClearSite(sites, blocked) {
  let best = null;
  for (const site of sites) {
    if (blocked(site)) continue;
    const dist = Math.hypot(site.dx || 0, site.dy || 0);
    if (!best || dist < best.dist) best = { site, dist };
  }
  return best ? best.site : null;
}

function region(row) {
  return {
    reaction: null,
    exact: false,
    open: null,
    ...row,
    name: row.name == null ? row.name : phaseName(row.name),
  };
}

const highLiquid = (prefix, shape, lo) => [
  region({
    id: `${prefix}-L`, name: 'L', phases: ['L'], kind: '单相', f: 3,
    range: [lo, 1], shape, recipe: ['hex'],
  }),
  region({
    id: `${prefix}-La`, name: 'L+α', phases: ['L', 'α'], kind: '两相', f: 2,
    range: [lo, 1], shape: '角上是初晶 α 和液相，结线从纯组元连到液相线。', recipe: ['cut', 'A'],
  }),
  region({
    id: `${prefix}-Lb`, name: 'L+β', phases: ['L', 'β'], kind: '两相', f: 2,
    range: [lo, 1], shape: '角上是初晶 β 和液相。', recipe: ['cut', 'B'],
  }),
  region({
    id: `${prefix}-Lg`, name: 'L+γ', phases: ['L', 'γ'], kind: '两相', f: 2,
    range: [lo, 1], shape: '角上是初晶 γ 和液相。', recipe: ['cut', 'C'],
  }),
];

const valleyBands = (prefix, te, top) => [
  region({
    id: `${prefix}-Lv`, name: 'L', phases: ['L'], kind: '单相', f: 3,
    range: [te, top], open: 'both',
    shape: '三条二元共晶谷之间剩下的液相三角形，随降温缩向四相点。',
    recipe: ['liquid3'],
  }),
  region({
    id: `${prefix}-fa`, name: 'L+α', phases: ['L', 'α'], kind: '两相', f: 2,
    range: [te, top], open: 'both', shape: '初晶 α 仍在析出，液相贴在两条谷之间。', recipe: ['fan', 'A'],
  }),
  region({
    id: `${prefix}-fb`, name: 'L+β', phases: ['L', 'β'], kind: '两相', f: 2,
    range: [te, top], open: 'both', shape: '初晶 β 仍在析出。', recipe: ['fan', 'B'],
  }),
  region({
    id: `${prefix}-fg`, name: 'L+γ', phases: ['L', 'γ'], kind: '两相', f: 2,
    range: [te, top], open: 'both', shape: '初晶 γ 仍在析出。', recipe: ['fan', 'C'],
  }),
  region({
    id: `${prefix}-ab`, name: 'L+α+β', phases: ['α', 'β', 'L'], kind: '三相', f: 1,
    range: [te, top], open: 'both',
    shape: '二元共晶三角形，液相顶点沿谷线走向四相点。',
    recipe: ['edge', 'ab'],
  }),
  region({
    id: `${prefix}-bc`, name: 'L+β+γ', phases: ['β', 'γ', 'L'], kind: '三相', f: 1,
    range: [te, top], open: 'both', shape: '二元共晶三角形，以液相顶点为前导。', recipe: ['edge', 'bc'],
  }),
  region({
    id: `${prefix}-ca`, name: 'L+α+γ', phases: ['γ', 'α', 'L'], kind: '三相', f: 1,
    range: [te, top], open: 'both', shape: '二元共晶三角形，以液相顶点为前导。', recipe: ['edge', 'ca'],
  }),
];

function eutecticArrows(spec) {
  const reaction = { ab: 'L→α+β', bc: 'L→β+γ', ca: 'L→α+γ' };
  return ['ab', 'bc', 'ca'].map((id) => ({
    id,
    from: spec.edges[id].e.slice(),
    to: spec.E.slice(),
    zFrom: spec.edges[id].t,
    zTo: spec.te,
    reaction: reaction[id],
    dir: '降温指向四相点',
  }));
}

let fieldSerial = 0;

function field(name, phases, kind, f, polygon, extra = {}) {
  fieldSerial += 1;
  const canon = phaseName(name);
  return {
    id: extra.id || `${canon}-${fieldSerial}`,
    name: canon,
    phases: phases.slice(),
    kind,
    f,
    shape: extra.shape || '',
    reaction: extra.reaction ? phaseName(extra.reaction) : null,
    range: extra.range || [0, 1],
    exact: Boolean(extra.exact),
    polygon: polygon.map((p) => p.slice()),
    label: phaseName(extra.label || name),
    vertexLabels: extra.vertexLabels || null,
    interiorLabel: extra.interiorLabel || null,
    parts: extra.parts || null,
  };
}

function keepArea(rows) {
  return rows.filter((row) => row.exact || polygonArea(row.polygon) > 1e-14);
}

function tableRows(model, T) {
  return keepArea(model.regions.filter((item) => inRange(item, T)).map((item) => ({
    id: item.id,
    name: item.name,
    phases: item.phases.slice(),
    kind: item.kind,
    f: item.f,
    shape: item.shape,
    reaction: item.reaction,
    range: item.range.slice(),
    exact: item.exact,
    polygon: polygonFor(item.recipe, formulaT(model.id, T)),
    label: item.kind === '四相平面' ? 'L+α+β+γ' : item.name,
    vertexLabels: item.kind === '四相平面' ? ['α', 'β', 'γ'] : null,
    interiorLabel: item.kind === '四相平面' ? { text: 'L', point: null } : null,
  })));
}


function clamp01(x) {
  return Math.min(1, Math.max(0, x));
}

// 顺序：边界上的点先归固相，再归两相区。
function isoRows(T) {
  const polys = isoPolygons(T);
  const rows = [];
  pushArea(rows, 'α', ['α'], '单相', 3, polys.α, { shape: '单相固溶体。' });
  pushArea(rows, 'L+α', ['L', 'α'], '两相', 2, polys['L+α'], {
    shape: '结线的延长线一般不过顶点，液相端偏向低熔点组元。同一温度的结线互不相交。',
  });
  pushArea(rows, 'L', ['L'], '单相', 3, polys.L, { shape: '液相。' });
  return rows;
}


const INSOL_SPEC = {
  A: 0.94, B: 0.88, C: 0.91, te: INSOL_TE, top: 0.7, E: [0.33, 0.34, 0.33], room: 0, tieTe: null, tieRoom: null,
  edges: {
    ab: { e: [0.54, 0.46, 0], t: 0.48, sFrom: 0, sTo: 0 },
    bc: { e: [0, 0.54, 0.46], t: 0.38, sFrom: 0, sTo: 0 },
    ca: { e: [0.48, 0, 0.52], t: 0.66, sFrom: 0, sTo: 0 },
  },
};

const LIM_SPEC = {
  A: 0.94, B: 0.88, C: 0.91, te: LIM_TE, top: 0.70, E: [0.34, 0.33, 0.33], room: 0.02,
  // 二元共晶最大固溶度 0.15（w_host = 0.85），三元共晶顶点总溶质 0.17（w_host = 0.83 < 0.85），
  // 固相面随降温严格外扩至 TE、无逆固相线竖墙，且在 B=10% 上四相平面截线仍为严格内弦。
  tieTe: { α: [0.83, 0.085, 0.085], β: [0.085, 0.83, 0.085], γ: [0.085, 0.085, 0.83] },
  tieRoom: { α: [0.94, 0.03, 0.03], β: [0.03, 0.94, 0.03], γ: [0.03, 0.03, 0.94] },
  edges: {
    ab: { e: [0.52, 0.48, 0], t: 0.52, sFrom: 0.15, sTo: 0.15 },
    bc: { e: [0, 0.52, 0.48], t: 0.42, sFrom: 0.15, sTo: 0.15 },
    ca: { e: [0.49, 0, 0.51], t: 0.66, sFrom: 0.15, sTo: 0.15 },
  },
};

// 共晶点由组元熔点推出。理想液相的 Schröder–van Laar 式：ln(γᵢxᵢ) = −S_LIQ·(Tᵢ − T)，
// 共晶点是各液相面的交点（Σxᵢ = 1）。https://chem.libretexts.org/Bookshelves/Physical_and_Theoretical_Chemistry_Textbook_Maps/Topics_in_Thermodynamics_of_Solutions_and_Liquid_Mixtures/01%3A_Modules/1.13%3A_Equilibrium/1.13.04%3A_Equilibrium-_Liquid-Solid-_Schroeder_-_van_Laar_Equation
// ponytail: 每个共晶点的 γᵢ 当常数，拟合到默认图；要更真得换正规溶液模型解液相面交点。
const S_LIQ = 4;
function eutecticShift(x0, dT) {
  if (dT.every((d) => d === 0)) return { x: x0.slice(), dt: 0 };
  const w = x0.map((v, k) => v * Math.exp(-S_LIQ * dT[k]));
  const sum = w.reduce((a, b) => a + b, 0);
  return { x: w.map((v) => v / sum), dt: -Math.log(sum) / S_LIQ };
}
const eutecticBase = (spec) => ({
  T: [spec.A, spec.B, spec.C],
  E: spec.E.slice(),
  te: spec.te,
  edges: Object.fromEntries(Object.entries(spec.edges).map(([k, e]) => [k, { e: e.e.slice(), t: e.t }])),
});
const EUTECTIC_BASE = { insoluble: eutecticBase(INSOL_SPEC), limited: eutecticBase(LIM_SPEC) };

function modelSummary(id, spec) {
  if (id === 'insoluble') {
    return `三个纯组元位于三角顶角。三元共晶温度 TE = ${spec.te.toFixed(2)} 以上先析出初晶，再沿二元共晶谷线共晶凝固，至 ${spec.te.toFixed(2)} 发生 L→α+β+γ 四相共晶转变。`;
  }
  if (id === 'limited') {
    const edges = [
      { label: 'e₁', t: spec.edges.ab.t },
      { label: 'e₂', t: spec.edges.bc.t },
      { label: 'e₃', t: spec.edges.ca.t },
    ].sort((a, b) => b.t - a.t);
    const list = edges.map((e) => `${e.label} (${e.t.toFixed(2)})`).join('、');
    return `固态有限互溶：三个二元共晶温度依次为 ${list}，三相区随降温逐个出现，至 TE = ${spec.te.toFixed(2)} 发生 L→α+β+γ 四相共晶反应，低温三个角保留单相固溶体。`;
  }
  return '';
}

export const MODELS = [
  {
    id: 'insoluble',
    name: '固态互不溶三元共晶',
    reaction: 'L→α+β+γ',
    te: INSOL_TE,
    summary: modelSummary('insoluble', INSOL_SPEC),
    regions: [
      region({
        id: 'solid', name: 'α+β+γ', phases: ['α', 'β', 'γ'], kind: '三相', f: 1,
        range: [0, INSOL_TE], open: 'end',
        shape: '共晶温度以下，整个成分三角形都是三个纯固相。',
        recipe: ['corners'],
      }),
      region({
        id: 'plane', name: 'L→α+β+γ', phases: ['L', 'α', 'β', 'γ'], kind: '四相平面', f: 0,
        range: [INSOL_TE, INSOL_TE], exact: true, reaction: 'L→α+β+γ',
        shape: '水平三角形。液相同时变成三个固相，自由度是 0。',
        recipe: ['corners'],
      }),
      ...highLiquid('i', '二元共晶温度以上，中间是液相，三个角是初晶和液相。', INSOL_SPEC.top),
      ...valleyBands('i', INSOL_TE, INSOL_SPEC.top),
    ],
    lines: eutecticArrows(INSOL_SPEC),
    isotherms: [0.8, 0.7, 0.6],
    buttons: [0.53, 0.44, 0.34, 0.28, 0.18],
  },
  {
    id: 'limited',
    name: '固态有限互溶三元共晶',
    reaction: 'L→α+β+γ',
    te: LIM_TE,
    summary: modelSummary('limited', LIM_SPEC),
    regions: [
      region({
        id: 'plane', name: 'L→α+β+γ', phases: ['L', 'α', 'β', 'γ'], kind: '四相平面', f: 0,
        range: [LIM_TE, LIM_TE], exact: true, reaction: 'L→α+β+γ',
        shape: '四相共晶水平三角形，E (L) 位于三角内部，发生 L→α+β+γ 恒温反应。',
        recipe: ['fixed', [LIM_SPEC.tieTe.α, LIM_SPEC.tieTe.β, LIM_SPEC.tieTe.γ]],
      }),
    ],
    lines: eutecticArrows(LIM_SPEC),
    isotherms: [0.82, 0.72, 0.58],
    buttons: [0.74, 0.58, 0.47, 0.37, 0.32, 0.2],
  },
  {
    id: 'isomorph',
    name: '三元匀晶',
    reaction: null,
    te: null,
    summary: '液态、固态都完全互溶，只有 L、L+α、α 三个相区。',
    regions: [],
    lines: [],
    isotherms: [0.8, 0.7, 0.6, 0.5],
    buttons: [0.8, 0.7, 0.6, 0.5],
  },
];


export function modelById(id) {
  const model = MODELS.find((item) => item.id === id);
  if (!model) throw new Error('没有这个模型');
  return model;
}

const sectionCache = new Map();
const SECTION_CACHE_MAX = 800;

function rememberSection(key, rows) {
  sectionCache.delete(key);
  sectionCache.set(key, rows);
  // 冷却二分会造出只查一次的温度。不封顶的话，1/50 网格把堆撑满。
  if (sectionCache.size > SECTION_CACHE_MAX) sectionCache.delete(sectionCache.keys().next().value);
}

function coolPhases(name) {
  if (name.includes('→')) {
    const [left, right] = name.split('→');
    return new Set([...left.split('+'), ...right.split('+')]);
  }
  return new Set(name.split('+'));
}

function coolDelta(a, b) {
  const left = coolPhases(a);
  const right = coolPhases(b);
  let n = 0;
  for (const phase of left) if (!right.has(phase)) n += 1;
  for (const phase of right) if (!left.has(phase)) n += 1;
  return n;
}


const CURVE_STEPS = 12;

function sameComp(p, q) {
  return Math.abs(p[0] - q[0]) < 1e-4 && Math.abs(p[1] - q[1]) < 1e-4 && Math.abs(p[2] - q[2]) < 1e-4;
}

function compKey(p) {
  return p.map((v) => v.toFixed(4)).join(',');
}

function edgeId(a, b) {
  const ka = compKey(a);
  const kb = compKey(b);
  return ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
}

function liquidCentroid(poly) {
  let area = 0;
  let x = 0;
  let y = 0;
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length];
    const cross = a[1] * b[2] - b[1] * a[2];
    area += cross;
    x += (a[1] + b[1]) * cross;
    y += (a[2] + b[2]) * cross;
  });
  if (Math.abs(area) < 1e-12) return null;
  x /= 3 * area;
  y /= 3 * area;
  return [1 - x - y, x, y];
}

function liquidusControl(start, end, center, polygon) {
  const mid = start.map((v, i) => (v + end[i]) / 2);
  const tangent = end.map((v, i) => v - start[i]);
  const length = Math.hypot(...tangent);
  if (!center || length < 1e-12) return mid;
  let normal = [tangent[2] - tangent[1], tangent[0] - tangent[2], tangent[1] - tangent[0]];
  const direction = Math.sign(normal.reduce((sum, v, i) => sum + v * (center[i] - mid[i]), 0));
  const scale = Math.hypot(...normal) || 1;
  normal = normal.map((v) => (v * direction) / scale);
  const cross = (a, b) => a[1] * b[2] - a[2] * b[1];
  const winding = Math.sign(polygon.reduce((sum, a, i) => sum + cross(a, polygon[(i + 1) % polygon.length]), 0));
  let distance = 0.08 * length;
  polygon.forEach((a, i) => {
    const edge = polygon[(i + 1) % polygon.length].map((v, j) => v - a[j]);
    const rate = winding * cross(edge, normal);
    if (rate < -1e-12) {
      const clearance = winding * cross(edge, mid.map((v, j) => v - a[j]));
      distance = Math.min(distance, Math.max(0, (clearance / -rate) * 0.9));
    }
  });
  return mid.map((v, i) => v + normal[i] * distance);
}

function quadSamples(start, control, end) {
  const out = [];
  for (let step = 0; step <= CURVE_STEPS; step += 1) {
    const u = step / CURVE_STEPS;
    const o = 1 - u;
    out.push([0, 1, 2].map((i) => o * o * start[i] + 2 * o * u * control[i] + u * u * end[i]));
  }
  return out;
}

// 只弯 L 和 L+α、L+β、L+γ 的公共边，朝液相重心，采样写进多边形。三相三角形保持直线。
function curveLiquidus(rows) {
  const liquid = rows.find((row) => row.name === 'L');
  if (!liquid || liquid.polygon.length < 3) return rows;
  // 液相区在 TE 上方整块缩向 E。顶点间距落进 sameComp 的 1e-4 后弧会接到别的边上；整块不到 1e-3 时弓高不到 1e-4，不弯。
  if ([0, 1, 2].every((k) => Math.max(...liquid.polygon.map((p) => p[k])) - Math.min(...liquid.polygon.map((p) => p[k])) < 1e-3)) return rows;
  const partners = rows.filter((row) => row.name === 'L+α' || row.name === 'L+β' || row.name === 'L+γ');
  if (!partners.length) return rows;
  const center = liquidCentroid(liquid.polygon);
  const arcs = new Map();
  for (let i = 0; i < liquid.polygon.length; i += 1) {
    const a = liquid.polygon[i];
    const b = liquid.polygon[(i + 1) % liquid.polygon.length];
    const partner = partners.find((row) => row.polygon.some((p, k) => {
      const q = row.polygon[(k + 1) % row.polygon.length];
      return (sameComp(p, a) && sameComp(q, b)) || (sameComp(p, b) && sameComp(q, a));
    }));
    if (!partner) continue;
    const forward = compKey(a) <= compKey(b);
    const start = forward ? a : b;
    const end = forward ? b : a;
    arcs.set(edgeId(a, b), quadSamples(start, liquidusControl(start, end, center, liquid.polygon), end));
  }
  if (!arcs.size) return rows;
  const rebuild = (poly) => {
    const out = [];
    for (let i = 0; i < poly.length; i += 1) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const arc = arcs.get(edgeId(a, b));
      if (!arc) {
        out.push(a.slice());
        continue;
      }
      const seq = sameComp(arc[0], a) ? arc : [...arc].reverse();
      for (let k = 0; k < seq.length - 1; k += 1) out.push(seq[k].slice());
    }
    return out;
  };
  liquid.polygon = rebuild(liquid.polygon);
  for (const row of partners) row.polygon = rebuild(row.polygon);
  return rows;
}

export function temperatureSpec(id) {
  if (id === 'insoluble') return INSOL_SPEC;
  if (id === 'limited') return LIM_SPEC;
  return null;
}

export const INSOL_DEFAULT = Object.freeze({ A: 0.94, B: 0.88, C: 0.91, ab: 0.48, bc: 0.38, ca: 0.66, te: 0.28 });
export const LIM_DEFAULT = Object.freeze({ A: 0.94, B: 0.88, C: 0.91, ab: 0.52, bc: 0.42, ca: 0.66, te: 0.32 });
const DEFAULT_ISOTHERMS = {
  insoluble: [0.8, 0.7, 0.6],
  limited: [0.82, 0.72, 0.58],
  isomorph: [0.8, 0.7, 0.6, 0.5],
};
const DEFAULT_BUTTONS = {
  insoluble: [0.53, 0.44, 0.34, 0.28, 0.18],
  limited: [0.74, 0.58, 0.47, 0.37, 0.32, 0.2],
  isomorph: [0.8, 0.7, 0.6, 0.5],
};
const MELT_MIN = 0.2;
const MELT_MAX = 0.98;
// 熔点在 0.72–0.98 内任意组合，推出的 e、E 都满足 TE+0.04 ≤ e ≤ 熔点−0.04，部分互溶的 E 留在 abc 内（见 ternary-params.test.js）。
const EUTECTIC_MELT_MIN = 0.72;
const round3 = (v) => Math.round(v * 1000) / 1000;
const clampTemp = (v, lo, hi) => Math.min(hi, Math.max(lo, round3(v)));

export function clearTernaryCaches() {
  isoCache.clear();
  sectionCache.clear();
  verticalCache.clear();
  labelCache.clear();
  regionHint = null;
}

export function getModelTemps(id) {
  if (id === 'isomorph') return { A: ISO_MELT.A, B: ISO_MELT.B, C: ISO_MELT.C };
  const spec = temperatureSpec(id);
  if (!spec) return null;
  return {
    A: spec.A,
    B: spec.B,
    C: spec.C,
    ab: spec.edges.ab.t,
    bc: spec.edges.bc.t,
    ca: spec.edges.ca.t,
    te: spec.te,
  };
}

export function isDefaultTemps(id) {
  const cur = getModelTemps(id);
  if (!cur) return true;
  const def = id === 'insoluble' ? INSOL_DEFAULT : id === 'limited' ? LIM_DEFAULT : ISO_MELT_DEFAULT;
  return Object.keys(def).every((k) => Math.abs(cur[k] - def[k]) < 1e-4);
}

export function getModelTempBounds(id) {
  if (id === 'isomorph') {
    return { A: [MELT_MIN, MELT_MAX], B: [MELT_MIN, MELT_MAX], C: [MELT_MIN, MELT_MAX] };
  }
  if (!temperatureSpec(id)) return null;
  const range = [EUTECTIC_MELT_MIN, MELT_MAX];
  return { A: range, B: range, C: range };
}

function buildDynamicIsotherms(next) {
  const maxE = Math.max(next.ab, next.bc, next.ca);
  const minE = Math.min(next.ab, next.bc, next.ca);
  const maxM = Math.max(next.A, next.B, next.C);
  const candidates = [
    +(Math.min(maxM - 0.02, maxE + (maxM - maxE) * 0.72)).toFixed(2),
    +(Math.min(maxM - 0.04, maxE + (maxM - maxE) * 0.36)).toFixed(2),
    +((minE + next.te) / 2).toFixed(2),
  ];
  const out = [];
  for (const t of candidates) {
    if (t > next.te + 0.01 && t < maxM - 0.005 && !out.some((v) => Math.abs(v - t) < 0.015)) {
      out.push(t);
    }
  }
  if (!out.length) {
    for (const u of [0.75, 0.5, 0.25]) {
      const t = +(next.te + (maxM - next.te) * u).toFixed(2);
      if (t > next.te + 0.005 && t < maxM - 0.005 && !out.includes(t)) out.push(t);
    }
  }
  return out.sort((a, b) => b - a);
}

function buildDynamicButtons(next) {
  const eDesc = [next.ab, next.bc, next.ca].sort((a, b) => b - a);
  const maxM = Math.max(next.A, next.B, next.C);
  const high = Math.min(MELT_MAX - 0.02, Math.max(eDesc[0] + 0.04, (maxM + eDesc[0]) / 2));
  const raw = [
    +high.toFixed(2),
    +((eDesc[0] + eDesc[1]) / 2).toFixed(2),
    +((eDesc[1] + eDesc[2]) / 2).toFixed(2),
    +((eDesc[2] + next.te) / 2).toFixed(2),
    +Math.max(0.04, next.te - 0.1).toFixed(2),
  ];
  const kept = [round3(next.te)];
  for (const t of raw) {
    if (t < 0.04 || t > MELT_MAX) continue;
    if (Math.abs(t - next.te) < 0.025) continue;
    if (kept.some((v) => Math.abs(v - t) < 0.025)) continue;
    kept.push(t);
  }
  return kept.sort((a, b) => b - a).slice(0, 6);
}

export function setModelTemps(id, patch = {}, changedKey = null) {
  const model = modelById(id);
  if (id === 'isomorph') {
    setIsoMelt(patch, changedKey);
    if (isDefaultTemps('isomorph')) {
      model.isotherms = DEFAULT_ISOTHERMS.isomorph.slice();
      model.buttons = DEFAULT_BUTTONS.isomorph.slice();
    } else {
      const lo = Math.min(ISO_MELT.A, ISO_MELT.B, ISO_MELT.C);
      const hi = Math.max(ISO_MELT.A, ISO_MELT.B, ISO_MELT.C);
      const levels = [];
      for (const u of [0.8, 0.6, 0.4, 0.2]) {
        const t = +(lo + (hi - lo) * u).toFixed(2);
        if (t > lo + 0.005 && t < hi - 0.005 && !levels.includes(t)) levels.push(t);
      }
      model.isotherms = levels;
      model.buttons = levels.slice();
    }
    clearTernaryCaches();
    return getModelTemps('isomorph');
  }
  const spec = temperatureSpec(id);
  if (!spec) return null;
  for (const key of ['A', 'B', 'C']) {
    if (patch[key] != null && Number.isFinite(Number(patch[key]))) {
      spec[key] = clampTemp(Number(patch[key]), EUTECTIC_MELT_MIN, MELT_MAX);
    }
  }
  const base = EUTECTIC_BASE[id];
  const dT = [spec.A, spec.B, spec.C].map((t, k) => t - base.T[k]);
  const eut = eutecticShift(base.E, dT);
  spec.E = eut.x;
  spec.te = round3(base.te + eut.dt);
  for (const [k, edge] of Object.entries(base.edges)) {
    const r = eutecticShift(edge.e, dT);
    spec.edges[k].e = r.x;
    spec.edges[k].t = round3(edge.t + r.dt);
  }
  const next = getModelTemps(id);

  const useDef = isDefaultTemps(id);
  const maxE = Math.max(next.ab, next.bc, next.ca);
  const maxC = Math.max(next.A, next.B, next.C);
  spec.top = useDef
    ? 0.7
    : round3(Math.min(0.96, Math.max(next.te + 0.04, Math.min(maxC - 0.02, maxE + 0.04))));

  model.te = spec.te;
  model.summary = modelSummary(id, spec);
  model.lines = eutecticArrows(spec);
  if (id === 'insoluble') {
    model.regions = [
      region({
        id: 'solid', name: 'α+β+γ', phases: ['α', 'β', 'γ'], kind: '三相', f: 1,
        range: [0, spec.te], open: 'end',
        shape: '共晶温度以下，整个成分三角形都是三个纯固相。',
        recipe: ['corners'],
      }),
      region({
        id: 'plane', name: 'L→α+β+γ', phases: ['L', 'α', 'β', 'γ'], kind: '四相平面', f: 0,
        range: [spec.te, spec.te], exact: true, reaction: 'L→α+β+γ',
        shape: '水平三角形。液相同时变成三个固相，自由度是 0。',
        recipe: ['corners'],
      }),
      ...highLiquid('i', '二元共晶温度以上，中间是液相，三个角是初晶和液相。', spec.top),
      ...valleyBands('i', spec.te, spec.top),
    ];
  } else if (id === 'limited') {
    model.regions[0].range = [spec.te, spec.te];
  }

  model.isotherms = useDef ? DEFAULT_ISOTHERMS[id].slice() : buildDynamicIsotherms(next);
  model.buttons = useDef ? DEFAULT_BUTTONS[id].slice() : buildDynamicButtons(next);
  clearTernaryCaches();
  return getModelTemps(id);
}

export function resetModelTemps(id) {
  if (id === 'isomorph') {
    resetIsoMelt();
    const model = modelById('isomorph');
    model.isotherms = DEFAULT_ISOTHERMS.isomorph.slice();
    model.buttons = DEFAULT_BUTTONS.isomorph.slice();
    clearTernaryCaches();
    return getModelTemps('isomorph');
  }
  const def = id === 'insoluble' ? INSOL_DEFAULT : LIM_DEFAULT;
  return setModelTemps(id, def, null);
}

export function volumeSampleKnots(model) {
  const raw = [0, 1];
  const add = (t) => {
    if (t == null || Number.isNaN(t)) return;
    raw.push(Math.min(1, Math.max(0, t)));
  };
  const marks = featureMarks(model);
  add(marks.A);
  add(marks.B);
  add(marks.C);
  add(marks.special);
  for (const point of marks.points) add(point.t);
  for (const region of model.regions) {
    add(region.range[0]);
    add(region.range[1]);
  }
  const spec = temperatureSpec(model.id);
  if (spec) add(spec.top);
  raw.sort((a, b) => a - b);
  const knots = [];
  for (const t of raw) {
    if (!knots.length || t - knots[knots.length - 1] > 1e-6) knots.push(t);
  }
  return knots;
}

function volumeTemps(model) {
  const knots = volumeSampleKnots(model);
  const temps = [];
  for (let i = 0; i < knots.length - 1; i += 1) {
    const lo = knots[i];
    const hi = knots[i + 1];
    const steps = Math.min(8, Math.max(1, Math.round((hi - lo) / 0.04)));
    for (let s = 0; s < steps; s += 1) temps.push(lo + ((hi - lo) * s) / steps);
  }
  temps.push(knots[knots.length - 1]);
  temps.sort((a, b) => a - b);
  return temps.filter((t, i) => i === 0 || t - temps[i - 1] > 1e-6);
}

function alignRing(prev, ring, closed) {
  if (!closed) {
    const forward = prev.reduce((sum, p, i) => sum + (p[0] - ring[i][0]) ** 2 + (p[1] - ring[i][1]) ** 2, 0);
    const rev = [...ring].reverse();
    const backward = prev.reduce((sum, p, i) => sum + (p[0] - rev[i][0]) ** 2 + (p[1] - rev[i][1]) ** 2, 0);
    return backward < forward ? rev : ring.map((p) => p.slice());
  }
  let best = null;
  for (const seq of [ring, [...ring].reverse()]) {
    for (let shift = 0; shift < seq.length; shift += 1) {
      let sum = 0;
      for (let k = 0; k < seq.length; k += 1) {
        const p = seq[(shift + k) % seq.length];
        sum += (p[0] - prev[k][0]) ** 2 + (p[1] - prev[k][1]) ** 2;
      }
      if (!best || sum < best.sum) best = { sum, seq, shift };
    }
  }
  const out = [];
  for (let k = 0; k < best.seq.length; k += 1) out.push(best.seq[(best.shift + k) % best.seq.length].slice());
  return out;
}

function liquidusRuns(rows, name) {
  const liquid = rows.find((row) => row.name === 'L' && row.kind !== '四相平面');
  const partner = rows.find((row) => row.name === name && row.kind !== '四相平面');
  if (!liquid || !partner) return [];
  const onLiquid = new Set(liquid.polygon.map((p) => p.map((v) => v.toFixed(4)).join(',')));
  const on = partner.polygon.map((p) => onLiquid.has(p.map((v) => v.toFixed(4)).join(',')));
  if (!on.some(Boolean)) return [];
  if (on.every(Boolean)) return [partner.polygon.map((p) => p.slice())];
  const start = on.findIndex((flag) => !flag);
  const runs = [];
  const n = on.length;
  for (let k = 0; k < n;) {
    if (!on[(start + k) % n]) {
      k += 1;
      continue;
    }
    const run = [];
    while (k < n && on[(start + k) % n]) {
      run.push(partner.polygon[(start + k) % n].slice());
      k += 1;
    }
    if (run.length >= 2) runs.push(run);
  }
  return runs;
}

// 按温度把 horizontal 的多边形挤成壳。纯液相不挤（liquidVolume 是 0）。
// 液固界单独成一条开口带，画的时候用液相面透明度，不是一整张灰色液相面。
// 匀晶的相区顶点数随温度变（相界扫过角），壳按顶点数分段。相邻两段接缝处不封口，否则立体图里多出横截面。
const SEAMLESS = new Set(['isomorph', 'limited']);
// 液相面带只取到熔点下最近的一档，顶上缺一角。这三个模型在熔点等节点两侧各加一档。其余模型立体图不动。
const EDGE_SAMPLES = new Set(['isomorph', 'insoluble', 'limited']);

export function phaseVolumes(model) {
  let temps = volumeTemps(model);
  if (EDGE_SAMPLES.has(model.id)) {
    const near = volumeSampleKnots(model).flatMap((t) => [t - 1e-4, t + 1e-4]).filter((t) => t > 0 && t < 1);
    temps = [...new Set([...temps, ...near])].sort((a, b) => a - b);
  }
  const sections = temps.map((t) => ({ t, rows: horizontal(model, t) }));
  const shells = [];
  const open = new Map();
  const finish = (key) => {
    const shell = open.get(key);
    if (!shell) return;
    open.delete(key);
    if (shell.rings.length >= 2) shells.push(shell);
  };
  sections.forEach((section, index) => {
    const seen = new Set();
    for (const row of section.rows) {
      if (row.kind === '四相平面') {
        if (!shells.some((shell) => shell.opacityRole === 'plane')) {
          shells.push({
            name: row.name,
            id: row.id || 'plane',
            opacityRole: 'plane',
            rings: [row.polygon.map((w) => [...toXY(w), section.t])],
          });
        }
        continue;
      }
      if (row.name === 'L' || row.polygon.length < 3) continue;
      const key = `v:${row.name}`;
      if (seen.has(key)) continue;
      const ring = row.polygon.map((w) => [...toXY(w), section.t]);
      const prev = open.get(key);
      if (prev && prev.len !== ring.length) {
        const next = sections[index + 1]?.rows.find((item) => item.name === row.name && item.kind !== '四相平面');
        if (next && next.polygon.length === prev.len) {
          seen.add(key);
          continue;
        }
        finish(key);
      }
      const cur = open.get(key);
      if (!cur) {
        open.set(key, { name: row.name, id: row.id || row.name, opacityRole: 'volume', rings: [ring], len: ring.length });
      } else {
        cur.rings.push(alignRing(cur.rings[cur.rings.length - 1], ring, true));
      }
      seen.add(key);
    }
    for (const key of [...open.keys()]) {
      if (key.startsWith('v:') && !seen.has(key)) finish(key);
    }
    for (const name of ['L+α', 'L+β', 'L+γ']) {
      const runs = liquidusRuns(section.rows, name);
      const sig = runs.map((run) => run.length).join(',');
      const head = open.get(`l:${name}:0`);
      if (!runs.length || (head && head.sig !== sig)) {
        for (const key of [...open.keys()]) {
          if (key.startsWith(`l:${name}:`)) finish(key);
        }
      }
      if (!runs.length) continue;
      const again = open.get(`l:${name}:0`);
      if (!again || again.sig !== sig) {
        runs.forEach((run, runIndex) => {
          open.set(`l:${name}:${runIndex}`, {
            name,
            id: name,
            opacityRole: 'liquidus',
            rings: [run.map((w) => [...toXY(w), section.t])],
            sig,
            len: run.length,
          });
        });
        continue;
      }
      runs.forEach((run, runIndex) => {
        const shell = open.get(`l:${name}:${runIndex}`);
        const ring = run.map((w) => [...toXY(w), section.t]);
        shell.rings.push(alignRing(shell.rings[shell.rings.length - 1], ring, false));
      });
    }
  });
  for (const key of [...open.keys()]) finish(key);
  return resealVolumes(model, shells);
}

function polyOf(model, name, T, n) {
  const row = horizontal(model, T).find((item) => item.name === name && item.kind !== '四相平面');
  if (!row || row.polygon.length !== n || polygonArea(row.polygon) <= 1e-8) return null;
  return row.polygon;
}

function edgeOf(model, name, n, inside, outside) {
  let inn = inside;
  let out = outside;
  for (let k = 0; k < 16; k += 1) {
    const mid = (inn + out) / 2;
    if (polyOf(model, name, mid, n)) inn = mid;
    else out = mid;
  }
  return inn;
}

function ringAt(poly, T) {
  return poly.map((w) => [...toXY(w), T]);
}

// 挤出循环在顶点数变化时丢掉一档。这里按真实存在区间重铺体积环，端点环就是相区的起止温度。
// shortcut: 0.01 扫描会漏掉寿命短于 0.01 的相，出现这种相再把步长改成二分。
function resealVolumes(model, shells) {
  const others = shells.filter((shell) => shell.opacityRole !== 'volume');
  const present = new Map();
  for (let i = 0; i <= 100; i += 1) {
    const T = i / 100;
    const seen = new Set();
    for (const row of horizontal(model, T)) {
      if (row.kind === '四相平面' || row.name === 'L' || seen.has(row.name)) continue;
      if (row.polygon.length < 3 || polygonArea(row.polygon) <= 1e-8) continue;
      seen.add(row.name);
      if (!present.has(row.name)) present.set(row.name, []);
      present.get(row.name).push({ T, n: row.polygon.length });
    }
  }
  const built = [];
  for (const name of present.keys()) {
    const groups = [];
    for (const sample of present.get(name)) {
      const prev = groups[groups.length - 1];
      if (!prev || prev.n !== sample.n || sample.T - prev.hi > 0.015) groups.push({ n: sample.n, lo: sample.T, hi: sample.T });
      else prev.hi = sample.T;
    }
    for (let gi = 0; gi < groups.length; gi += 1) {
      const group = groups[gi];
      const prevG = groups[gi - 1];
      const nextG = groups[gi + 1];
      // 顶点数只在一个温度上不同时，向两侧各搜 0.012 会跳过这个洞，把同一档接成两截，中间留下空隙。
      const loOut = prevG ? prevG.hi : Math.max(0, group.lo - 0.012);
      const hiOut = nextG ? nextG.lo : Math.min(1, group.hi + 0.012);
      const tLo = group.lo <= 0 ? 0 : edgeOf(model, name, group.n, group.lo, Math.max(loOut, group.lo - 0.012));
      const tHi = group.hi >= 1 ? 1 : edgeOf(model, name, group.n, group.hi, Math.min(hiOut, group.hi + 0.012));
      const temps = volumeTemps(model).filter((t) => t > tLo + 1e-6 && t < tHi - 1e-6);
      temps.unshift(tLo);
      temps.push(tHi);
      const rings = [];
      for (const t of temps) {
        const poly = polyOf(model, name, t, group.n) || polyOf(model, name, Math.min(tHi, Math.max(tLo, t + (t === tLo ? 1e-4 : -1e-4))), group.n);
        if (!poly) continue;
        const ring = ringAt(poly, t);
        rings.push(rings.length ? alignRing(rings[rings.length - 1], ring, true) : ring);
      }
      const shell = { name, id: name, opacityRole: 'volume', rings, len: group.n };
      if (SEAMLESS.has(model.id)) {
        shell.caps = { lo: !(prevG && group.lo - prevG.hi <= 0.015), hi: !(nextG && nextG.lo - group.hi <= 0.015), tracks: true };
      }
      if (rings.length >= 2) built.push(shell);
    }
  }
  return [...others, ...built];
}

// 侧栏温度跨度读这个并集。各壳之间的空隙也算在里面，短一档会直接显示出来。
// 四相平面不是体积壳。它的温度就是 te 这一点，不读会落到「归一化温度」。
export function volumeTemperatureSpan(shells, name) {
  let lo = Infinity;
  let hi = -Infinity;
  let any = false;
  for (const shell of shells) {
    if (shell.name !== name) continue;
    if (shell.opacityRole !== 'volume' && shell.opacityRole !== 'plane') continue;
    any = true;
    for (const ring of shell.rings) {
      for (const point of ring) {
        lo = Math.min(lo, point[2]);
        hi = Math.max(hi, point[2]);
      }
    }
  }
  return any ? [lo, hi] : null;
}

// 图例、截面、冷却文字用同一套相名。反应式留着箭头，不再拆成带空格的相加。
export function legendTitle(name) {
  return phaseName(name);
}

export function formatVolumeTemperature(span) {
  if (!span) return '';
  const lo = span[0].toFixed(2);
  const hi = span[1].toFixed(2);
  return lo === hi ? lo : `${lo}–${hi}`;
}

const EDGE_GEOM = {
  ab: { from: A, to: B, fromKey: 'A', toKey: 'B', fromName: 'α', toName: 'β', pair: 'α+β', tri: 'L+α+β', se: (edge) => edge.e[1] },
  bc: { from: B, to: C, fromKey: 'B', toKey: 'C', fromName: 'β', toName: 'γ', pair: 'β+γ', tri: 'L+β+γ', se: (edge) => edge.e[2] },
  ca: { from: C, to: A, fromKey: 'C', toKey: 'A', fromName: 'γ', toName: 'α', pair: 'γ+α', tri: 'L+γ+α', se: (edge) => edge.e[0] },
};

const CORNER_SIDES = {
  α: [['ab', 'from'], ['ca', 'to']],
  β: [['ab', 'to'], ['bc', 'from']],
  γ: [['bc', 'to'], ['ca', 'from']],
};

function pushArea(rows, name, phases, kind, freedom, poly, extra) {
  const cleaned = dedupPoly(poly);
  if (cleaned.length < 3 || polygonArea(cleaned) < 1e-10) return;
  rows.push(field(name, phases, kind, freedom, cleaned, extra));
}

function solPoint(spec, key, side, T) {
  const edge = spec.edges[key];
  const geom = EDGE_GEOM[key];
  const fromSide = side === 'from';
  const sMax = fromSide ? edge.sFrom : edge.sTo;
  const Tm = spec[fromSide ? geom.fromKey : geom.toKey];
  const corner = fromSide ? geom.from : geom.to;
  const other = fromSide ? geom.to : geom.from;
  let s = 0;
  if (sMax > 0 && T < Tm) {
    s = T >= edge.t ? sMax * (Tm - T) / (Tm - edge.t) : spec.room + (sMax - spec.room) * Math.max(0, T) / edge.t;
  }
  return mixPoint(corner, other, s);
}

function tieAt(spec, name, T) {
  const u = Math.min(1, Math.max(0, T / spec.te));
  return mixPoint(spec.tieRoom[name], spec.tieTe[name], u);
}

function valleyAt(spec, key, T) {
  const edge = spec.edges[key];
  if (T >= edge.t) return null;
  if (T <= spec.te) return spec.E.slice();
  return mixPoint(edge.e, spec.E, (edge.t - T) / (edge.t - spec.te));
}

// 中点弓高 / 温差。原站 A–B 垂直截面左支 0.175、右支 0.15–0.16，取 0.17。k < 0.25 才单调。
// shortcut: 三条二元边共用一个 k，只量过 A–B。B–C、C–A 弓高差过 0.03 再分开。
const LIQUIDUS_BOW = 0.17;

function bowedFraction(v) {
  const a = 4 * LIQUIDUS_BOW;
  const b = 1 - a;
  const disc = b * b + 4 * a * v;
  return (-b + Math.sqrt(disc)) / (2 * a);
}

function liqFrom(spec, key, T) {
  const edge = spec.edges[key];
  const geom = EDGE_GEOM[key];
  if (T >= spec[geom.fromKey]) return null;
  if (T < edge.t) return valleyAt(spec, key, T);
  const v = (spec[geom.fromKey] - T) / (spec[geom.fromKey] - edge.t);
  const s = geom.se(edge) * bowedFraction(v);
  return mixPoint(geom.from, geom.to, s);
}

function liqTo(spec, key, T) {
  const edge = spec.edges[key];
  const geom = EDGE_GEOM[key];
  if (T >= spec[geom.toKey]) return null;
  if (T < edge.t) return valleyAt(spec, key, T);
  const v = (spec[geom.toKey] - T) / (spec[geom.toKey] - edge.t);
  const dist = (1 - geom.se(edge)) * bowedFraction(v);
  return mixPoint(geom.to, geom.from, dist);
}

function triSolid(spec, key, side, T) {
  const edge = spec.edges[key];
  const geom = EDGE_GEOM[key];
  if (!spec.tieTe) return (side === 'from' ? geom.from : geom.to).slice();
  const name = side === 'from' ? geom.fromName : geom.toName;
  const atTe = solPoint(spec, key, side, edge.t);
  if (T >= edge.t) return atTe;
  if (T <= spec.te) return tieAt(spec, name, T);
  return mixPoint(atTe, spec.tieTe[name], (edge.t - T) / (edge.t - spec.te));
}

function cornerPoly(spec, name, T) {
  const corner = { α: A, β: B, γ: C }[name];
  const Tm = { α: spec.A, β: spec.B, γ: spec.C }[name];
  if (T >= Tm) return null;
  const [first, second] = CORNER_SIDES[name];
  const pts = [corner.slice(), solPoint(spec, first[0], first[1], T)];
  if (T <= spec.te) pts.push(tieAt(spec, name, T));
  else {
    if (T < spec.edges[first[0]].t) pts.push(triSolid(spec, first[0], first[1], T));
    if (T < spec.edges[second[0]].t) pts.push(triSolid(spec, second[0], second[1], T));
  }
  pts.push(solPoint(spec, second[0], second[1], T));
  return pts;
}

function solidAssembly(spec, T) {
  const rows = [];
  if (!spec.tieTe) {
    // 推论。单相只是角点，两相只是二元边，面积为 0。有面积的小条会盖住整张 α+β+γ。REVIEW-827 L1334。
    const melt = { α: spec.A, β: spec.B, γ: spec.C };
    const corner = { α: A, β: B, γ: C };
    for (const name of ['α', 'β', 'γ']) {
      if (T >= melt[name]) continue;
      rows.push(field(name, [name], '单相', 3, [corner[name]]));
    }
    for (const key of ['ab', 'bc', 'ca']) {
      const geom = EDGE_GEOM[key];
      if (T >= spec.edges[key].t) continue;
      rows.push(field(geom.pair, geom.pair.split('+'), '两相', 2, [geom.from, geom.to]));
    }
    rows.push(field('α+β+γ', ['α', 'β', 'γ'], '三相', 1, [A, B, C]));
    return rows;
  }
  const singleShape = {
    α: '靠近 A 的单相固溶体：熔点至共晶温度间溶解度随降温增大，共晶温度以下随降温减小。',
    β: '靠近 B 的单相固溶体：熔点至共晶温度间溶解度随降温增大，共晶温度以下随降温减小。',
    γ: '靠近 C 的单相固溶体：熔点至共晶温度间溶解度随降温增大，共晶温度以下随降温减小。',
  };
  const pairShape = {
    'α+β': 'A–B 侧 α 与 β 固溶体两相区，结线随降温向纯组元方向延伸。',
    'β+γ': 'B–C 侧 β 与 γ 固溶体两相区，结线随降温向纯组元方向延伸。',
    'γ+α': 'C–A 侧 α 与 γ 固溶体两相区，结线随降温向纯组元方向延伸。',
  };
  for (const name of ['α', 'β', 'γ']) {
    const poly = cornerPoly(spec, name, T);
    if (poly) pushArea(rows, name, [name], '单相', 3, poly, { shape: singleShape[name] });
  }
  for (const key of ['ab', 'bc', 'ca']) {
    const geom = EDGE_GEOM[key];
    if (T >= spec.edges[key].t) continue;
    pushArea(rows, geom.pair, geom.pair.split('+'), '两相', 2, [
      solPoint(spec, key, 'from', T), solPoint(spec, key, 'to', T), triSolid(spec, key, 'to', T), triSolid(spec, key, 'from', T),
    ], { shape: pairShape[geom.pair] });
  }
  pushArea(rows, 'α+β+γ', ['α', 'β', 'γ'], '三相', 1, [tieAt(spec, 'α', T), tieAt(spec, 'β', T), tieAt(spec, 'γ', T)], {
    shape: '三相共轭三角形，三个顶点分别落在 α、β、γ 固溶体溶解度面上。',
  });
  return rows;
}

function hotAssembly(spec, T) {
  const rows = solidAssembly(spec, T).filter((row) => row.kind !== '三相' || row.name.startsWith('L'));
  const triExtra = spec.tieTe ? { shape: '二元共晶三相区，液相沿谷线移动，固相顶点连续移向四相共晶最大固溶度点（a、b、c）。' } : undefined;
  for (const key of ['ab', 'bc', 'ca']) {
    const edge = spec.edges[key];
    if (T >= edge.t || T <= spec.te) continue;
    const geom = EDGE_GEOM[key];
    pushArea(rows, geom.tri, ['α', 'β', 'L'].includes(geom.fromName) ? [geom.fromName, geom.toName, 'L'] : [geom.fromName, geom.toName, 'L'], '三相', 1, [
      triSolid(spec, key, 'from', T), triSolid(spec, key, 'to', T), valleyAt(spec, key, T),
    ], triExtra);
  }
  const fans = [['α', 'ab', 'from', 'ca', 'to'], ['β', 'bc', 'from', 'ab', 'to'], ['γ', 'ca', 'from', 'bc', 'to']];
  const fanExtra = spec.tieTe ? { shape: '初晶固溶体与液相平衡两相区，液固边界呈弧形。' } : undefined;
  for (const [name, k1, s1, k2, s2] of fans) {
    const Tm = spec[name === 'α' ? 'A' : name === 'β' ? 'B' : 'C'];
    if (T >= Tm) continue;
    const liquid1 = s1 === 'from' ? liqFrom(spec, k1, T) : liqTo(spec, k1, T);
    const liquid2 = s2 === 'from' ? liqFrom(spec, k2, T) : liqTo(spec, k2, T);
    if (!liquid1 || !liquid2) continue;
    const solid1 = T < spec.edges[k1].t ? triSolid(spec, k1, s1, T) : solPoint(spec, k1, s1, T);
    const solid2 = T < spec.edges[k2].t ? triSolid(spec, k2, s2, T) : solPoint(spec, k2, s2, T);
    const poly = spec.tieTe ? [solid1, liquid1, liquid2, solid2] : [solid1, liquid1, liquid2];
    pushArea(rows, `L+${name}`, ['L', name], '两相', 2, poly, fanExtra);
  }
  const liquid = [];
  for (const key of ['ab', 'bc', 'ca']) {
    const edge = spec.edges[key];
    const geom = EDGE_GEOM[key];
    if (T < edge.t) {
      liquid.push(valleyAt(spec, key, T));
      continue;
    }
    if (T >= spec[geom.fromKey]) liquid.push(geom.from.slice());
    else liquid.push(liqFrom(spec, key, T));
    if (T >= spec[geom.toKey]) liquid.push(geom.to.slice());
    else liquid.push(liqTo(spec, key, T));
  }
  pushArea(rows, 'L', ['L'], '单相', 3, liquid, spec.tieTe ? { shape: '单相液相区，随降温收缩并沿三条二元共晶谷线汇向三元共晶点 E。' } : undefined);
  return rows;
}

const FAN_CORNER = { 'L+α': A, 'L+β': B, 'L+γ': C };

// 互不溶的 L+X 是从纯角发出的结线扇。图 8.13 画的就是它，杠杆也走这些线（fanLever）。
export function liquidFanTies(row, spacing = 0.03) {
  const corner = FAN_CORNER[row.name];
  if (!corner) return [];
  const chain = row.polygon.filter((p) => !sameComp(p, corner));
  const ties = [];
  let next = spacing / 2;
  for (let i = 1; i < chain.length; i += 1) {
    const [ax, ay] = toXY(chain[i - 1]);
    const [bx, by] = toXY(chain[i]);
    const length = Math.hypot(bx - ax, by - ay);
    for (; next <= length; next += spacing) ties.push([corner, mixPoint(chain[i - 1], chain[i], next / length)]);
    next -= length;
  }
  return ties;
}

// 互不溶和有限互溶投影的液相等温线，直接取 L 与 L+X 的公共液相弧。低分辨率网格追踪在角区和谷线附近会断线。
export function liquidArcs(model) {
  return (model.isotherms || []).flatMap((t) => {
    const rows = horizontal(model, t);
    return ['L+α', 'L+β', 'L+γ'].flatMap((name) => liquidusRuns(rows, name)
      .filter((run) => run.length >= 2)
      .map((run) => ({ t, line: run.map(toXY) })));
  });
}

// 有限互溶投影上的固相单变量线（二元共晶最大固溶度点到四相共晶固溶度顶点 a、b、c）。
// 注意：a、b、c 单独导出而不放进 featureMarks.points，避免与 B=10% 截面距离约束冲突。
export function limitedSolidusRidges(model) {
  if (model?.id !== 'limited') return { ridges: [], corners: [] };
  const ridges = [];
  for (const key of ['ab', 'bc', 'ca']) {
    const edge = LIM_SPEC.edges[key];
    const geom = EDGE_GEOM[key];
    for (const [side, phase] of [['from', geom.fromName], ['to', geom.toName]]) {
      ridges.push({
        key: `${key}-${side}`,
        phase,
        from: solPoint(LIM_SPEC, key, side, edge.t),
        to: LIM_SPEC.tieTe[phase].slice(),
        zFrom: edge.t,
        zTo: LIM_SPEC.te,
      });
    }
  }
  const corners = [
    { w: LIM_SPEC.tieTe.α.slice(), text: 'a', phase: 'α' },
    { w: LIM_SPEC.tieTe.β.slice(), text: 'b', phase: 'β' },
    { w: LIM_SPEC.tieTe.γ.slice(), text: 'c', phase: 'γ' },
  ];
  return { ridges, corners };
}

// parts 只给互不溶的等温图分块：图 8.13 在 T=te 用虚线把四相平面分成三块，液相在 E，一块对着一条二元边。相区仍是这一张平面。
function planeRow(spec) {
  const poly = spec.tieTe ? [spec.tieTe.α, spec.tieTe.β, spec.tieTe.γ] : [A, B, C];
  const parts = spec.tieTe ? null : [['L+α+β', 0, 1], ['L+β+γ', 1, 2], ['L+α+γ', 2, 0]].map(([name, i, j]) => ({
    name, polygon: [poly[i], poly[j], spec.E],
  }));
  return field('L→α+β+γ', ['L', 'α', 'β', 'γ'], '四相平面', 0, poly, {
    id: 'plane', exact: true, reaction: 'L→α+β+γ', range: [spec.te, spec.te], label: 'L+α+β+γ',
    vertexLabels: ['α', 'β', 'γ'],
    interiorLabel: spec.tieTe ? { text: 'E (L)', point: spec.E.slice() } : null,
    shape: spec.tieTe ? '四相共晶水平三角形，E (L) 位于三角内部，发生 L→α+β+γ 恒温反应。' : '',
    parts,
  });
}

function eutecticRows(spec, T) {
  if (T >= spec.A - 1e-12 && T >= spec.B - 1e-12 && T >= spec.C - 1e-12) {
    return [field('L', ['L'], '单相', 3, [A, B, C], spec.tieTe ? { shape: '单相液相区，高于三组元熔点。' } : undefined)];
  }
  if (Math.abs(T - spec.te) <= 1e-9) {
    const rows = solidAssembly(spec, T).filter((row) => row.name !== 'α+β+γ');
    rows.push(planeRow(spec));
    return rows;
  }
  if (T < spec.te) return solidAssembly(spec, T);
  return hotAssembly(spec, T);
}

export function horizontal(model, T) {
  const key = `${model.id}:${Math.round(T * 1e9)}`;
  const hit = sectionCache.get(key);
  if (hit) {
    rememberSection(key, hit);
    return hit;
  }
  let rows;
  if (model.id === 'insoluble') rows = eutecticRows(INSOL_SPEC, T);
  else if (model.id === 'limited') rows = eutecticRows(LIM_SPEC, T);
  else if (model.id === 'isomorph') rows = isoRows(T);
  else rows = tableRows(model, T);
  // 冷却去读这些多边形。不在单个温度上挪顶点，否则垂直截面的固溶度会折返。
  // 匀晶的相界就是理想溶液的直线，弯了结线端点就不在相界上。
  if (model.id !== 'isomorph') rows = curveLiquidus(rows);
  // 四相温度上，和平面重合的三相三角形是把同一张不变面切开，不是另一个相区。
  rows = sealInvariant(rows);
  rememberSection(key, rows);
  return rows;
}

function strictInside(point, poly) {
  return !onBoundary(point, poly) && contains(point, poly);
}

function crossOut(insidePt, outsidePt, poly) {
  let lo = insidePt;
  let hi = outsidePt;
  for (let k = 0; k < 18; k += 1) {
    const mid = lo.map((v, i) => (v + hi[i]) / 2);
    if (strictInside(mid, poly)) lo = mid;
    else hi = mid;
  }
  return hi;
}

// 三相三角形有一条边穿进四相平面时，留下平面以外的那一块。整块都在平面里则删掉。
function outsidePlane(subject, plane) {
  let cuts = false;
  for (let i = 0; i < subject.length && !cuts; i += 1) {
    const next = subject[(i + 1) % subject.length];
    for (let k = 1; k <= 8; k += 1) {
      const t = k / 9;
      const p = subject[i].map((v, j) => v * (1 - t) + next[j] * t);
      if (strictInside(p, plane)) {
        cuts = true;
        break;
      }
    }
  }
  if (!cuts) return subject;
  const out = [];
  for (let i = 0; i < subject.length; i += 1) {
    const a = subject[i];
    const b = subject[(i + 1) % subject.length];
    const ain = strictInside(a, plane);
    const bin = strictInside(b, plane);
    if (!ain) out.push(a);
    if (ain !== bin) out.push(crossOut(ain ? a : b, ain ? b : a, plane));
  }
  const cleaned = [];
  for (const p of out) {
    const prev = cleaned[cleaned.length - 1];
    if (prev && prev.every((v, k) => Math.abs(v - p[k]) < 1e-4)) continue;
    cleaned.push(p);
  }
  if (cleaned.length >= 2 && cleaned[0].every((v, k) => Math.abs(v - cleaned[cleaned.length - 1][k]) < 1e-4)) cleaned.pop();
  return cleaned.length >= 3 ? cleaned : null;
}

function sealInvariant(rows) {
  const plane = rows.find((row) => row.kind === '四相平面');
  if (!plane) return rows;
  const kept = [];
  for (const row of rows) {
    if (row === plane || row.kind !== '三相') {
      kept.push(row);
      continue;
    }
    if (row.polygon.every((point) => contains(point, plane.polygon))) continue;
    const clipped = outsidePlane(row.polygon, plane.polygon);
    if (!clipped) continue;
    kept.push(clipped === row.polygon ? row : { ...row, polygon: clipped });
  }
  return kept;
}

let regionHint = null;

function nameContaining(model, w, T) {
  if (T < 0 || T > 1) return null;
  const row = horizontal(model, T).find((item) => contains(w, item.polygon));
  return row ? row.name : null;
}

// 四相平面的边上，两相带和平面同时含这个点。点若在 te 两侧已经换成不同的相区，这一温度是不变反应，不把边让给两相带。
// 两侧名字相同的是早就凝固的角或二元边，反应不该再占一次。
function haltIndex(model, w, T, rows, index) {
  if (model.te == null || Math.abs(T - model.te) > 1e-9) return index;
  const hit = rows[index];
  if (!hit || hit.kind === '四相平面' || interior(w, hit.polygon)) return index;
  const planeIndex = rows.findIndex((row) => row.kind === '四相平面' && contains(w, row.polygon));
  if (planeIndex < 0) return index;
  const above = nameContaining(model, w, T + 1e-4);
  const below = nameContaining(model, w, T - 1e-4);
  if (above && below && above === below) return index;
  return planeIndex;
}

export function regionAt(model, w, T) {
  const rows = horizontal(model, T);
  const key = `${model.id}:${Math.round(T * 1e9)}`;
  const hinted = regionHint;
  let index = -1;
  if (hinted && hinted.key === key && hinted.index < rows.length && contains(w, rows[hinted.index].polygon)) {
    index = hinted.index;
    for (let i = 0; i < hinted.index; i += 1) {
      if (!contains(w, rows[i].polygon)) continue;
      index = i;
      break;
    }
  } else {
    index = rows.findIndex((row) => contains(w, row.polygon));
  }
  if (index < 0) {
    regionHint = { key, index: 0 };
    return null;
  }
  index = haltIndex(model, w, T, rows, index);
  regionHint = { key, index };
  return rows[index];
}

export function sectionCell(model, p1, p2, s, T) {
  const w = mix([1 - s, s], [p1, p2]);
  const hit = regionAt(model, w, T);
  return { t: T, name: hit ? hit.name : '无' };
}

// 相界是切线段和 horizontal 多边形的交点，不是网格上 regionAt 变名的地方。
const verticalCache = new Map();
const SECTION_STEP = 200;
const THIN_S = 1.5 / 460;

function lineName(a, b) {
  if (!a || a === '无') return b;
  if (!b || b === '无') return a;
  if (a === 'L') return b;
  if (b === 'L') return a;
  const weight = (name) => (name.includes('→') ? 3 : 0) + (name.match(/\+/g) || []).length;
  if (weight(a) !== weight(b)) return weight(a) > weight(b) ? a : b;
  return a.length >= b.length ? a : b;
}

function sectionTemps(model) {
  const raw = [];
  const add = (t) => {
    if (t == null || Number.isNaN(t)) return;
    raw.push(Math.min(1, Math.max(0, t)));
  };
  for (let i = 0; i <= SECTION_STEP; i += 1) add(i / SECTION_STEP);
  const marks = featureMarks(model);
  add(marks.A);
  add(marks.B);
  add(marks.C);
  add(marks.special);
  for (const point of marks.points) add(point.t);
  if (model.te != null) add(model.te);
  for (const region of model.regions) {
    add(region.range[0]);
    add(region.range[1]);
  }
  for (const t of volumeSampleKnots(model)) add(t);
  raw.sort((a, b) => a - b);
  const temps = [];
  for (const t of raw) {
    if (!temps.length || t - temps[temps.length - 1] > 1e-6) temps.push(t);
  }
  return temps;
}

function fourPhaseSpans(model, p1, p2) {
  if (model.te == null) return [];
  const plane = horizontal(model, model.te).find((row) => row.kind === '四相平面');
  if (!plane) return [];
  const poly = plane.polygon;
  // 端点落在平面里时 hitsOn 会补 s=0 或 s=1。中点仍要在内部，二元边上的弦不算反应段。
  const hits = hitsOn(p1, p2, poly);
  const spans = [];
  for (let i = 0; i + 1 < hits.length; i += 1) {
    const s0 = hits[i];
    const s1 = hits[i + 1];
    if (s1 - s0 < 1e-4) continue;
    const mid = mix([1 - (s0 + s1) / 2, (s0 + s1) / 2], [p1, p2]);
    if (interior(mid, poly)) spans.push([s0, s1]);
  }
  return spans;
}

function pinCornerMelting(model, p1, p2, lines) {
  const marks = featureMarks(model);
  const ends = [[0, p1], [1, p2]];
  for (const [sEnd, w] of ends) {
    const pure = w.findIndex((v) => v >= 1 - 1e-6);
    if (pure < 0) continue;
    const tm = [marks.A, marks.B, marks.C][pure];
    if (tm == null) continue;
    const already = lines.some((line) => line.pts.some((p) => Math.abs(p[0] - sEnd) < 0.02 && Math.abs(p[1] - tm) < 1e-3));
    if (already) continue;
    let best = null;
    for (const line of lines) {
      line.pts.forEach((p, index) => {
        const ds = Math.abs(p[0] - sEnd);
        const dt = Math.abs(p[1] - tm);
        if (ds > 0.02 || dt > 0.02) return;
        if (!best || dt < best.dt) best = { line, index, dt };
      });
    }
    if (!best) continue;
    best.line.pts.splice(best.index, 0, [sEnd, tm]);
  }
}

function pointS(p1, p2, point) {
  const ab = [p2[0] - p1[0], p2[1] - p1[1], p2[2] - p1[2]];
  const ap = [point[0] - p1[0], point[1] - p1[1], point[2] - p1[2]];
  const l2 = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2];
  if (l2 < 1e-16) return null;
  const s = (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / l2;
  if (s < -1e-5 || s > 1 + 1e-5) return null;
  const dx = ap[0] - ab[0] * s;
  const dy = ap[1] - ab[1] * s;
  const dz = ap[2] - ab[2] * s;
  if (dx * dx + dy * dy + dz * dz > 1e-10) return null;
  return Math.min(1, Math.max(0, s));
}

function edgeS(p1, p2, a, b) {
  const A = toXY(p1);
  const B = toXY(p2);
  const C = toXY(a);
  const D = toXY(b);
  const rx = B[0] - A[0];
  const ry = B[1] - A[1];
  const sx = D[0] - C[0];
  const sy = D[1] - C[1];
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-14) return null;
  const qx = C[0] - A[0];
  const qy = C[1] - A[1];
  const s = (qx * sy - qy * sx) / den;
  const u = (qx * ry - qy * rx) / den;
  if (s < -1e-7 || s > 1 + 1e-7 || u < -1e-7 || u > 1 + 1e-7) return null;
  return Math.min(1, Math.max(0, s));
}

function hitsOn(p1, p2, poly) {
  const hits = [];
  const add = (s) => {
    if (s == null) return;
    const c = Math.min(1, Math.max(0, s));
    if (hits.every((hit) => Math.abs(hit - c) > 1e-6)) hits.push(c);
  };
  for (let i = 0; i < poly.length; i += 1) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    add(pointS(p1, p2, a));
    add(edgeS(p1, p2, a, b));
  }
  if (contains(p1, poly)) add(0);
  if (contains(p2, poly)) add(1);
  hits.sort((a, b) => a - b);
  return hits;
}

function intervalsAt(model, p1, p2, T) {
  const rows = horizontal(model, T);
  const spans = [];
  const cuts = [0, 1];
  rows.forEach((row, index) => {
    if (!row.polygon || row.polygon.length < 2) return;
    if (row.polygon.length === 2) {
      // 两点是二元边本身。切线贴着它才有正长度；斜交只是点，不占区间。
      const along = hitsOn(p1, p2, row.polygon);
      if (along.length < 2) return;
      const s0 = along[0];
      const s1 = along[along.length - 1];
      if (s1 - s0 < 1e-7) return;
      const mid = mix([1 - (s0 + s1) / 2, (s0 + s1) / 2], [p1, p2]);
      if (!contains(mid, row.polygon)) return;
      spans.push({ s0, s1, index });
      cuts.push(s0, s1);
      return;
    }
    const hits = hitsOn(p1, p2, row.polygon);
    if (hits.length === 1) spans.push({ s0: hits[0], s1: hits[0], index });
    for (let i = 0; i + 1 < hits.length; i += 1) {
      const s0 = hits[i];
      const s1 = hits[i + 1];
      if (s1 - s0 < 1e-7) continue;
      const mid = mix([1 - (s0 + s1) / 2, (s0 + s1) / 2], [p1, p2]);
      if (!contains(mid, row.polygon)) continue;
      spans.push({ s0, s1, index });
      cuts.push(s0, s1);
    }
  });
  cuts.sort((a, b) => a - b);
  const uniq = [];
  for (const s of cuts) {
    if (!uniq.length || s - uniq[uniq.length - 1] > 1e-7) uniq.push(s);
  }
  const out = [];
  for (let i = 0; i + 1 < uniq.length; i += 1) {
    const s0 = uniq[i];
    const s1 = uniq[i + 1];
    const mid = (s0 + s1) / 2;
    let best = null;
    for (const span of spans) {
      if (mid < span.s0 - 1e-8 || mid > span.s1 + 1e-8) continue;
      if (best == null || span.index < best) best = span.index;
    }
    if (best == null) continue;
    const name = rows[best].name;
    const prev = out[out.length - 1];
    if (prev && prev.name === name && s0 - prev.s1 < 1e-5) prev.s1 = s1;
    else out.push({ s0, s1, name });
  }
  // 多边形只在一个点碰上切线，而且这个点比两侧相区更早。液相线从这里分开。
  for (let i = 0; i + 1 < out.length; i += 1) {
    const left = out[i];
    const right = out[i + 1];
    if (right.s0 - left.s1 > 1e-5) continue;
    const s = left.s1;
    let best = null;
    for (const span of spans) {
      if (span.s1 - span.s0 > 1e-6) continue;
      if (Math.abs(span.s0 - s) > 1e-4) continue;
      if (best == null || span.index < best.index) best = span;
    }
    if (!best) continue;
    const name = rows[best.index].name;
    if (name === left.name || name === right.name) continue;
    // 两侧已经只差一个相时，点接触不是把液相线切开，插进去会让这条界换名、垂直截面断一档。
    if (coolDelta(left.name, right.name) <= 1) continue;
    out.splice(i + 1, 0, { s0: s, s1: s, name });
    i += 1;
  }
  // 窄过 1.5px 的区间收成一条界：贴墙的留在内侧，中间的收成一个点。不把这条界抹掉。
  const kept = [];
  for (const iv of out) {
    if (iv.s1 - iv.s0 < THIN_S) {
      if (iv.s0 <= 1e-6) iv.s0 = iv.s1;
      else if (iv.s1 >= 1 - 1e-6) iv.s1 = iv.s0;
      else {
        const mid = (iv.s0 + iv.s1) / 2;
        iv.s0 = mid;
        iv.s1 = mid;
      }
    }
    const prev = kept[kept.length - 1];
    if (prev && prev.name === iv.name && iv.s0 - prev.s1 < THIN_S) prev.s1 = Math.max(prev.s1, iv.s1);
    else kept.push(iv);
  }
  // 纯组元角只被一个相区碰到、沿边没有宽度。收成贴墙的一条线，否则网格会看见换名。
  const pinch = (point, atEnd) => {
    let name = null;
    const rows = horizontal(model, T);
    for (let i = 0; i < rows.length; i += 1) {
      if (!rows[i].polygon || !contains(point, rows[i].polygon)) continue;
      name = rows[i].name;
      break;
    }
    if (!name) return;
    const edge = atEnd ? kept[kept.length - 1] : kept[0];
    if (edge && edge.name === name && (atEnd ? edge.s1 > 1 - 1e-6 : edge.s0 < 1e-6)) return;
    const dot = { s0: atEnd ? 1 : 0, s1: atEnd ? 1 : 0, name };
    if (atEnd) kept.push(dot);
    else kept.unshift(dot);
  };
  pinch(p1, false);
  pinch(p2, true);
  return kept;
}

function nameAt(intervals, s) {
  for (const iv of intervals) {
    if (s >= iv.s0 - 1e-8 && s <= iv.s1 + 1e-8) return iv.name;
  }
  return '无';
}

function eventsOf(intervals) {
  const events = [];
  let cursor = 0;
  const seq = [];
  for (const iv of intervals) {
    if (iv.s0 > cursor + THIN_S) seq.push({ s0: cursor, s1: iv.s0, name: '无' });
    seq.push(iv);
    cursor = iv.s1;
  }
  if (cursor < 1 - THIN_S) seq.push({ s0: cursor, s1: 1, name: '无' });
  for (let i = 0; i + 1 < seq.length; i += 1) {
    const a = seq[i];
    const b = seq[i + 1];
    if (a.name === b.name) continue;
    const s = b.s0 - a.s1 > 1e-6 ? (a.s1 + b.s0) / 2 : a.s1;
    events.push({ s, left: a.name, right: b.name, label: `${a.name}\0${b.name}` });
  }
  return events;
}

function covers(level, iv) {
  return Boolean(level && level.intervals.some((other) => other.name === iv.name && other.s1 > iv.s0 + 1e-4 && other.s0 < iv.s1 - 1e-4));
}

function linkBounds(model, levels) {
  const active = new Map();
  const done = [];
  const spurs = [];
  const finish = (item) => {
    if (item.pts.length >= 2) done.push(item);
  };
  for (let li = 0; li < levels.length; li += 1) {
    const level = levels[li];
    const groups = new Map();
    for (const ev of level.events) {
      const list = groups.get(ev.label) || [];
      list.push(ev);
      groups.set(ev.label, list);
    }
    const labels = new Set([...active.keys(), ...groups.keys()]);
    for (const label of labels) {
      const prevs = (active.get(label) || []).slice().sort((a, b) => a.s - b.s);
      const news = (groups.get(label) || []).slice().sort((a, b) => a.s - b.s);
      const used = new Set();
      const next = [];
      for (const prev of prevs) {
        const span = prev.t == null ? 0.005 : level.t - prev.t;
        const prevSpan = prev.prevT == null ? 0 : prev.t - prev.prevT;
        const velocity = prev.prevS == null || prevSpan <= 1e-9 ? 0 : (prev.s - prev.prevS) / prevSpan;
        const predict = prev.s + velocity * (span > 0 ? span : 0.005);
        let best = -1;
        let bestD = Infinity;
        news.forEach((ev, index) => {
          if (used.has(index)) return;
          const d = Math.abs(ev.s - predict);
          if (d < bestD) {
            bestD = d;
            best = index;
          }
        });
        const ev = best >= 0 ? news[best] : null;
        const jump = ev ? Math.abs(ev.s - prev.s) : Infinity;
        const nextLevel = levels[li + 1];
        let nextHit = null;
        if (ev && nextLevel) {
          let bestD = Infinity;
          for (const hit of nextLevel.events) {
            if (hit.label !== label) continue;
            const d = Math.abs(hit.s - ev.s);
            if (d < bestD) {
              bestD = d;
              nextHit = hit;
            }
          }
        }
        const comesBack = Boolean(nextHit && Math.abs(nextHit.s - prev.s) + 0.005 < Math.abs(nextHit.s - ev.s));
        // 折回去的大尖刺不写进主线，否则同一条固溶度线上出现超过 0.025 的缺口。
        // 尖刺本身用水平线留下，regionAt 换名的地方仍有线。
        const spike = comesBack && jump > 0.025;
        // 同一条界沿一个方向挪。斜着连 (旧 s, 旧 T)→(新 s, 新 T)。水平 spur 会把连续的边画成台阶。
        const steady = !comesBack && jump <= 0.45;
        const ok = ev && !spike && (Math.abs(ev.s - predict) <= 0.05 || jump <= 0.05 || steady || (pinT(model, level.t) && jump <= 0.12));
        const swallow = ev && !ok && comesBack && (prev.swallowed || 0) < 3;
        // 薄区把邻居换掉时，同侧的交点还在。0.18 以内斜着接上，这段就是相邻温度之间的相界。
        // 谷线两侧是两条不同的界：来向已经大于 0.02，只往回挪不到 0.02，接上会在交汇点折出缺口。
        // 三相区在这一档张开时，这一步比来向大，方向可以反过来。
        let bridged = null;
        if (!ev) {
          const [pl, pr] = label.split('\0');
          let altD = 0.18;
          for (const hit of level.events) {
            if (hit.left !== pl && hit.right !== pr) continue;
            const d = Math.abs(hit.s - prev.s);
            if (d < altD) {
              altD = d;
              bridged = hit;
            }
          }
          if (bridged && prev.prevS != null) {
            const forward = prev.s - prev.prevS;
            const step = bridged.s - prev.s;
            const returns = Math.abs(bridged.s - prev.prevS) < 0.01;
            const opening = Math.abs(step) > Math.abs(forward) + 0.02;
            if (!returns && !opening && forward * step < 0 && Math.abs(step) > 0.004 && Math.abs(forward) > 0.004) bridged = null;
          }
          // 中点在这一档和上一档都落在同一相内部，连的是这个相的两端，不是界挪过去的位置。
          if (bridged) {
            const mid = (prev.s + bridged.s) / 2;
            const inside = (sample) => sample && sample.intervals.some((iv) => (
              (iv.name === pl || iv.name === pr)
              && (iv.name === bridged.left || iv.name === bridged.right)
              && mid > iv.s0 + 0.008
              && mid < iv.s1 - 0.008
            ));
            if (inside(level) && inside(levels[li - 1])) bridged = null;
          }
          // 贴墙的点是这个相的另一头。从 0.08 以外接上去会横穿相区。
          if (bridged && (bridged.s < 0.02 || bridged.s > 0.98) && Math.abs(bridged.s - prev.s) > 0.08) bridged = null;
        }
        if (ok) {
          used.add(best);
          prev.pts.push([ev.s, level.t]);
          prev.prevS = prev.s;
          prev.prevT = prev.t;
          prev.s = ev.s;
          prev.t = level.t;
          prev.skips = 0;
          prev.swallowed = 0;
          next.push(prev);
        } else if (swallow) {
          used.add(best);
          const span = Math.abs(ev.s - prev.s);
          if (span * 460 >= 8) {
            const [left, right] = label.split('\0');
            spurs.push({ name: lineName(left, right), pts: [[Math.min(prev.s, ev.s), level.t], [Math.max(prev.s, ev.s), level.t]] });
          }
          prev.pts.push([prev.s, level.t]);
          prev.prevS = prev.s;
          prev.prevT = prev.t;
          prev.t = level.t;
          prev.swallowed = (prev.swallowed || 0) + 1;
          next.push(prev);
        } else if (bridged) {
          // 只补这一档。下一档由新标签自己的链接着画，旧标签再追会另拉一条线。
          prev.pts.push([bridged.s, level.t]);
          finish(prev);
        } else if (!ev && (prev.s < 0.02 || prev.s > 0.98) && !levels.slice(li + 1, li + 8).some((lv) => lv.events.some((hit) => hit.label === label && Math.abs(hit.s - prev.s) < 0.04))) {
          // 这条界收到纯组元角上，下一档没有交点。收到墙上，否则贴墙换名离最后一点超过 2px。
          prev.pts.push([prev.s < 0.5 ? 0 : 1, level.t]);
          finish(prev);
        } else if ((prev.skips || 0) < 2 && level.t - prev.t < 0.025) {
          prev.skips = (prev.skips || 0) + 1;
          next.push(prev);
        } else finish(prev);
      }
      news.forEach((ev, index) => {
        if (used.has(index)) return;
        const pts = [[ev.s, level.t]];
        // 0.02 现在也是室温溶解度。贴墙只收离墙不到 1.5px 的交点，避免固溶度被拉成水平短线。
        if (ev.s > 1 - THIN_S && ev.s < 1 - 1e-6) pts.unshift([1, level.t]);
        else if (ev.s < THIN_S && ev.s > 1e-6) pts.unshift([0, level.t]);
        next.push({
          s: ev.s, prevS: null, prevT: null, t: level.t, skips: 0, label, pts,
        });
      });
      if (next.length) active.set(label, next);
      else active.delete(label);
    }
  }
  for (const list of active.values()) for (const item of list) finish(item);
  return { done, spurs };
}

function fillGaps(pts) {
  if (pts.length < 2) return pts;
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i += 1) {
    const a = out[out.length - 1];
    const b = pts[i];
    const dt = b[1] - a[1];
    if (Math.abs(b[0] - a[0]) < 0.04 && Math.abs(dt) > 0.02) {
      const n = Math.ceil(Math.abs(dt) / 0.02);
      for (let k = 1; k < n; k += 1) {
        const u = k / n;
        out.push([a[0] + (b[0] - a[0]) * u, a[1] + dt * u]);
      }
    }
    out.push(b);
  }
  return out;
}

function screenLength(pts) {
  let length = 0;
  for (let i = 1; i < pts.length; i += 1) {
    length += Math.hypot((pts[i][0] - pts[i - 1][0]) * 460, (pts[i][1] - pts[i - 1][1]) * 500);
  }
  return length;
}

// 单个温度上冷却校正会把交点拽偏再回来。偏出不足 2px 的折角收成弦，长直壁的点不动。
function dropSpikes(model, pts) {
  let cur = pts;
  for (let pass = 0; pass < 4; pass += 1) {
    if (cur.length < 3) break;
    const next = [cur[0]];
    for (let i = 1; i < cur.length - 1; i += 1) {
      const a = next[next.length - 1];
      const b = cur[i];
      const c = cur[i + 1];
      const ax = a[0] * 460;
      const ay = (1 - a[1]) * 500;
      const bx = b[0] * 460;
      const by = (1 - b[1]) * 500;
      const cx = c[0] * 460;
      const cy = (1 - c[1]) * 500;
      const ab = Math.hypot(bx - ax, by - ay);
      const bc = Math.hypot(cx - bx, cy - by);
      const ac = Math.hypot(cx - ax, cy - ay) || 1;
      if (ab < 1e-3 || bc < 1e-3) continue;
      const dot = ((bx - ax) * (cx - bx) + (by - ay) * (cy - by)) / (ab * bc);
      const cross = ((bx - ax) * (cy - by) - (by - ay) * (cx - bx)) / (ab * bc);
      const turn = Math.abs(Math.atan2(cross, dot) * 180 / Math.PI);
      const dist = Math.abs((bx - ax) * (cy - ay) - (by - ay) * (cx - ax)) / ac;
      const back = (b[0] - a[0]) * (c[0] - b[0]) < 0
        && Math.abs(c[1] - a[1]) < 0.03
        && Math.abs(c[0] - a[0]) + 1e-6 < Math.abs(b[0] - a[0]);
      // 弦已经盖住 2px 的折点可以收掉。再远的是 regionAt 真会换名的角，必须留下。
      // 特征温度上的尖角要留在特征温度上，否则豁免对不上，邻点被收掉后转角落在普通温度。
      if (pinT(model, b[1])) {
        next.push(b);
        continue;
      }
      if (dist < 1.2 && (turn > 30 || back)) continue;
      next.push(b);
    }
    next.push(cur[cur.length - 1]);
    if (next.length === cur.length) break;
    cur = next;
  }
  return cur;
}

function markT(model, t) {
  const marks = featureMarks(model);
  const list = [marks.A, marks.B, marks.C, marks.special, model.te];
  for (const point of marks.points) list.push(point.t);
  return list.some((value) => value != null && Math.abs(value - t) < 1e-6);
}

function featureT(model, t) {
  if (markT(model, t)) return true;
  return model.regions.some((region) => Math.abs(region.range[0] - t) < 1e-6 || Math.abs(region.range[1] - t) < 1e-6);
}

function pinT(model, t) {
  if (featureT(model, t)) return true;
  const marks = featureMarks(model);
  const list = [marks.A, marks.B, marks.C, marks.special, model.te];
  for (const point of marks.points) list.push(point.t);
  for (const region of model.regions) list.push(region.range[0], region.range[1]);
  return list.some((value) => value != null && Math.abs(value - t) < 0.008);
}

function chordFar(drawn, s0, s1, t) {
  const mx = ((s0 + s1) / 2) * 460;
  const my = (1 - t) * 500;
  let best = Infinity;
  for (const line of drawn) {
    for (let i = 1; i < line.pts.length; i += 1) {
      const ax = line.pts[i - 1][0] * 460;
      const ay = (1 - line.pts[i - 1][1]) * 500;
      const bx = line.pts[i][0] * 460;
      const by = (1 - line.pts[i][1]) * 500;
      const dx = bx - ax;
      const dy = by - ay;
      const l2 = dx * dx + dy * dy || 1;
      let u = ((mx - ax) * dx + (my - ay) * dy) / l2;
      if (u < 0) u = 0;
      else if (u > 1) u = 1;
      const d = Math.hypot(mx - (ax + u * dx), my - (ay + u * dy));
      if (d < best) best = d;
    }
  }
  // 4px：谷线缩口的弦离交点约 2.5px，仍是台阶，丢掉。再远的短弦是开口，旁边没有斜线。
  return best > 4;
}

function lidsOf(model, levels, p1, p2, drawn) {
  const segs = [];
  for (let j = 0; j < levels.length; j += 1) {
    const cur = levels[j];
    const prev = levels[j - 1];
    const next = levels[j + 1];
    for (const iv of cur.intervals) {
      const opens = !covers(prev, iv);
      const closes = !covers(next, iv);
      if (opens && !prev) continue;
      if (closes && !next) continue;
      if (!opens && !closes) continue;
      // 弦在相邻温度里变窄并缩成一点，或从上一档的大区裂出来。这种水平段是采样台阶。
      const snapFeature = closes && !opens && next && next.t - cur.t <= 0.006 && featureT(model, next.t);
      const onWall = iv.s0 < 0.02 || iv.s1 > 0.98;
      if (!onWall && !iv.name.includes('→') && !featureT(model, cur.t) && !snapFeature) {
        const absorbed = (level) => level && level.intervals.some((other) => {
          if (other.name === iv.name) return false;
          const cover = Math.min(other.s1, iv.s1) - Math.max(other.s0, iv.s0);
          return cover > (iv.s1 - iv.s0) * 0.8;
        });
        let drop = (opens && !closes && absorbed(prev)) || (closes && !opens && absorbed(next));
        const lack = closes ? next : prev;
        if (!drop && lack && (iv.s1 - iv.s0) * 460 >= 8) {
          const midW = intervalsAt(model, p1, p2, (cur.t + lack.t) / 2)
            .filter((other) => other.name === iv.name)
            .reduce((w, other) => Math.max(w, other.s1 - other.s0), 0);
          if (midW > 0 && midW < (iv.s1 - iv.s0) * 0.8) {
            let has = cur.t;
            let gone = lack.t;
            for (let k = 0; k < 8; k += 1) {
              const w = intervalsAt(model, p1, p2, (has + gone) / 2)
                .filter((other) => other.name === iv.name)
                .reduce((acc, other) => Math.max(acc, other.s1 - other.s0), 0);
              if (w * 460 < 8) {
                drop = true;
                break;
              }
              if (w <= 0) gone = (has + gone) / 2;
              else has = (has + gone) / 2;
            }
          }
        }
        if (drop && !chordFar(drawn, iv.s0, iv.s1, cur.t)) continue;
      }
      // 区间在下一档才消失时，水平线画在消失的那个温度上，避免收成环。
      let t = cur.t;
      let other = prev;
      // 只把收口吸到真正的不变温度上。吸到 T=0 或 T=1 会在图框上多出一条横线。
      if (closes && !opens && next && next.t - cur.t <= 0.006 && featureT(model, next.t) && next.t > 1e-6 && next.t < 1 - 1e-6) {
        t = next.t;
        other = next;
      } else if (closes) other = next;
      const side = other ? nameAt(other.intervals, (iv.s0 + iv.s1) / 2) : '无';
      segs.push({ t, s0: iv.s0, s1: iv.s1, name: lineName(iv.name, side) });
    }
  }
  segs.sort((a, b) => a.t - b.t || a.s0 - b.s0);
  const merged = [];
  for (const seg of segs) {
    const prev = merged[merged.length - 1];
    const near = prev && Math.abs(prev.t - seg.t) <= 0.006 && seg.s0 <= prev.s1 + 0.004 && seg.s1 >= prev.s0 - 0.004;
    if (near) {
      const prevW = prev.s1 - prev.s0;
      const segW = seg.s1 - seg.s0;
      const name = lineName(prev.name, seg.name);
      const weight = (text) => (text && text.includes('→') ? 3 : 0) + ((text && text.match(/\+/g)) || []).length;
      const wide = prevW >= segW ? prev.name : seg.name;
      prev.s0 = Math.min(prev.s0, seg.s0);
      prev.s1 = Math.max(prev.s1, seg.s1);
      // 零宽角点与有长度的收口权重相同。点不能把整条二元共晶线改名。
      prev.name = Math.min(prevW, segW) <= 1e-6 && weight(name) === weight(wide) ? wide : name;
      if (featureT(model, seg.t)) prev.t = seg.t;
      continue;
    }
    merged.push({ ...seg });
  }
  return merged
    .filter((seg) => (seg.s1 - seg.s0) * 460 >= 8)
    .filter((seg) => seg.t > 1e-6)
    .filter((seg) => seg.t < 1 - 1e-6 || seg.s1 - seg.s0 < 0.2)
    .filter((seg) => binaryFaceLid(model, p1, p2, seg))
    .map((seg) => ({ name: seg.name, pts: [[seg.s0, seg.t], [seg.s1, seg.t]] }));
}

// 水平弦是相区在这一档的内部，不是相界。相界在弦的两端，linkBounds 已经顺着交点走。
// 二元三相线只落在那条二元边上：不变点有一个组元为 0，截面两端也是这个组元为 0。
function binaryFaceLid(model, p1, p2, seg) {
  if (model.te != null && Math.abs(seg.t - model.te) < 1e-3) return false;
  const marks = featureMarks(model);
  return marks.points.some((point) => {
    if (Math.abs(point.t - seg.t) >= 1e-3) return false;
    const k = point.w.findIndex((value) => value < 1e-3);
    return k >= 0 && p1[k] < 1e-3 && p2[k] < 1e-3;
  });
}

export function verticalLegend(model, p1, p2) {
  if (!p1 || !p2) return [];
  const names = [];
  for (const line of verticalSection(model, p1, p2).lines) {
    if (!names.includes(line.name)) names.push(line.name);
  }
  return names;
}

function specOf(model) {
  if (model.id === 'insoluble') return INSOL_SPEC;
  if (model.id === 'limited') return LIM_SPEC;
  return null;
}

function uniqueTemps(temps) {
  const sorted = temps.filter((t) => t >= -1e-8 && t <= 1 + 1e-8).sort((a, b) => a - b);
  const out = [];
  for (const t of sorted) {
    const c = Math.min(1, Math.max(0, t));
    if (!out.length || c - out[out.length - 1] > 1e-6) out.push(c);
  }
  return out;
}

// 截面和单变谷线的交点温度。两条液相线要共用这个顶点，不能停在相邻采样档上。
function valleyCrossTemps(model, p1, p2) {
  const spec = specOf(model);
  if (!spec) return [];
  const dP = p2.map((v, i) => v - p1[i]);
  const out = [];
  for (const key of ['ab', 'bc', 'ca']) {
    const edge = spec.edges[key];
    const dE = spec.E.map((v, i) => v - edge.e[i]);
    let solved = null;
    for (const [i, j] of [[0, 1], [1, 2], [0, 2]]) {
      const den = dE[i] * (-dP[j]) - (-dP[i]) * dE[j];
      if (Math.abs(den) < 1e-12) continue;
      const rx = p1[i] - edge.e[i];
      const ry = p1[j] - edge.e[j];
      solved = {
        u: (rx * (-dP[j]) - (-dP[i]) * ry) / den,
        s: (dE[i] * ry - dE[j] * rx) / den,
      };
      break;
    }
    if (!solved) continue;
    const { u, s } = solved;
    if (u < -1e-6 || u > 1 + 1e-6 || s < -1e-6 || s > 1 + 1e-6) continue;
    const point = edge.e.map((v, k) => v + u * dE[k]);
    const on = p1.map((v, k) => v + s * dP[k]);
    if (point.some((v, k) => Math.abs(v - on[k]) > 1e-5)) continue;
    const T = edge.t + u * (spec.te - edge.t);
    if (T > spec.te + 1e-6 && T < edge.t - 1e-6) out.push(T);
  }
  return out;
}

function intervalWidth(intervals, name) {
  let width = 0;
  for (const iv of intervals) {
    if (iv.name === name) width = Math.max(width, iv.s1 - iv.s0);
  }
  return width;
}

// 相区弦在一档采样里整个离开截面时，补上中间温度，两条相界才能跟到退出点。
function densifyClosures(model, p1, p2, temps) {
  const cache = new Map();
  const at = (t) => {
    const key = Math.round(t * 1e9);
    if (!cache.has(key)) cache.set(key, intervalsAt(model, p1, p2, t));
    return cache.get(key);
  };
  let guard = 0;
  while (guard < 8 && temps.length < 700) {
    guard += 1;
    const add = [];
    for (let i = 0; i + 1 < temps.length; i += 1) {
      const lo = temps[i];
      const hi = temps[i + 1];
      if (hi - lo < 1.5e-4) continue;
      const left = at(lo);
      const right = at(hi);
      const names = new Set();
      for (const iv of left) names.add(iv.name);
      for (const iv of right) names.add(iv.name);
      for (const name of names) {
        const wa = intervalWidth(left, name);
        const wb = intervalWidth(right, name);
        if ((wa < 1e-6 || wb < 1e-6) && Math.max(wa, wb) > 0.0015) add.push((lo + hi) / 2);
      }
    }
    if (!add.length) break;
    temps = uniqueTemps([...temps, ...add]);
  }
  return temps;
}

export function verticalSection(model, p1, p2) {
  const key = `${model.id}:${p1.map((v) => v.toFixed(4)).join(',')}:${p2.map((v) => v.toFixed(4)).join(',')}`;
  const cached = verticalCache.get(key);
  if (cached) return cached;
  const temps = densifyClosures(model, p1, p2, uniqueTemps([...sectionTemps(model), ...valleyCrossTemps(model, p1, p2)]));
  const levels = temps.map((t) => {
    const intervals = intervalsAt(model, p1, p2, t);
    return { t, intervals, events: eventsOf(intervals) };
  });
  const lines = [];
  const linked = linkBounds(model, levels);
  for (const item of linked.done) {
    const pts = fillGaps(dropSpikes(model, item.pts));
    if (screenLength(pts) < 8) continue;
    const [left, right] = item.label.split('\0');
    lines.push({ name: lineName(left, right), pts });
  }
  lines.push(...linked.spurs);
  lines.push(...lidsOf(model, levels, p1, p2, lines));
  if (model.te != null) {
    const plane = horizontal(model, model.te).find((row) => row.kind === '四相平面');
    if (plane) {
      for (const [s0, s1] of fourPhaseSpans(model, p1, p2)) {
        lines.push({ name: plane.name, pts: [[s0, model.te], [s1, model.te]] });
      }
    }
  }
  pinCornerMelting(model, p1, p2, lines);
  const ss = [];
  for (let i = 0; i <= SECTION_STEP; i += 1) ss.push(i / SECTION_STEP);
  const section = { plane: true, lines, ss, ts: temps };
  verticalCache.set(key, section);
  return section;
}

// 立体切面上的交线就是垂直截面的同一批 [s, T]，再映到三角形坐标。
const SECTION_W = 460;
const SECTION_H = 500;

function sectionGlyphWidth(text) {
  let width = 0;
  for (const ch of text) width += ch.charCodeAt(0) > 255 ? 11 : 6.4;
  return Math.max(width, 8);
}

// 碰撞盒比字略大一圈。drawVertical 用同一盒的中心落字。
export function sectionLabelBox(text, s, t, scale = 1) {
  const factor = scale || 1;
  const halfW = (sectionGlyphWidth(text) / 2 + 1.5) * factor;
  const halfH = 7.5 * factor;
  const x = s * SECTION_W;
  const y = (1 - t) * SECTION_H;
  return { x0: x - halfW, y0: y - halfH, x1: x + halfW, y1: y + halfH };
}

function plotPx(s, t) {
  return [s * SECTION_W, (1 - t) * SECTION_H];
}

function segmentsCross(a, b, c, d) {
  const cross = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const d1 = cross(a, b, c);
  const d2 = cross(a, b, d);
  const d3 = cross(c, d, a);
  const d4 = cross(c, d, b);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

function distPointSeg(p, a, b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy;
  if (l2 < 1e-12) return Math.hypot(p[0] - a[0], p[1] - a[1]);
  let u = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2;
  u = Math.max(0, Math.min(1, u));
  return Math.hypot(p[0] - (a[0] + u * dx), p[1] - (a[1] + u * dy));
}

function distSegBox(a, b, box) {
  const distPointAabb = (p) => Math.hypot(
    Math.max(box.x0 - p[0], 0, p[0] - box.x1),
    Math.max(box.y0 - p[1], 0, p[1] - box.y1),
  );
  let best = Math.min(distPointAabb(a), distPointAabb(b));
  const corners = [[box.x0, box.y0], [box.x1, box.y0], [box.x1, box.y1], [box.x0, box.y1]];
  for (const corner of corners) best = Math.min(best, distPointSeg(corner, a, b));
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const overlapT = (p0, d, lo, hi) => {
    if (Math.abs(d) < 1e-9) return p0 >= lo && p0 <= hi ? [0, 1] : null;
    let t0 = (lo - p0) / d;
    let t1 = (hi - p0) / d;
    if (t0 > t1) [t0, t1] = [t1, t0];
    t0 = Math.max(0, t0);
    t1 = Math.min(1, t1);
    return t0 <= t1 ? [t0, t1] : null;
  };
  const tx = overlapT(a[0], dx, box.x0, box.x1);
  if (tx) {
    const y0 = a[1] + dy * tx[0];
    const y1 = a[1] + dy * tx[1];
    const ymin = Math.min(y0, y1);
    const ymax = Math.max(y0, y1);
    if (ymax >= box.y0 && ymin <= box.y1) return 0;
    best = Math.min(best, ymax < box.y0 ? box.y0 - ymax : ymin - box.y1);
  }
  const ty = overlapT(a[1], dy, box.y0, box.y1);
  if (ty) {
    const x0 = a[0] + dx * ty[0];
    const x1 = a[0] + dx * ty[1];
    const xmin = Math.min(x0, x1);
    const xmax = Math.max(x0, x1);
    if (xmax >= box.x0 && xmin <= box.x1) return 0;
    best = Math.min(best, xmax < box.x0 ? box.x0 - xmax : xmin - box.x1);
  }
  return best;
}

function lineGeometry(lines) {
  const segs = [];
  const byLine = [];
  for (const line of lines) {
    const pts = line.pts.map((p) => plotPx(p[0], p[1]));
    const rec = { name: line.name, te: line.name.includes('→'), segs: [] };
    for (let i = 1; i < pts.length; i += 1) {
      const a = pts[i - 1];
      const b = pts[i];
      const seg = {
        a, b,
        minX: Math.min(a[0], b[0]), maxX: Math.max(a[0], b[0]),
        minY: Math.min(a[1], b[1]), maxY: Math.max(a[1], b[1]),
      };
      segs.push(seg);
      rec.segs.push(seg);
    }
    byLine.push(rec);
  }
  return { segs, byLine };
}

function boxesOverlap(a, b) {
  return a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
}

// 字只放在绘图区内。每个相名至少一处。区内放得下就直接写，否则用短引线。
const PLOT_PAD = 2;
const LINE_GAP = 3;
const TEXT_GAP = 4;
const LEADER_MAX = 0.15 * SECTION_W;
const LABEL_FAR = 0.35 * SECTION_W;
// 宽区离相界的下限。字框半高 7.5，包共晶 A=20% 的 α+β 最宽空位大约 14.7，所以取 14。
const LABEL_COMFORT = 14;
const labelCache = new Map();

function boxInPlot(box) {
  return box.x0 >= PLOT_PAD && box.y0 >= PLOT_PAD && box.x1 <= SECTION_W - PLOT_PAD && box.y1 <= SECTION_H - PLOT_PAD;
}

function gapBoxes(a, b) {
  return Math.hypot(
    Math.max(0, Math.max(a.x0 - b.x1, b.x0 - a.x1)),
    Math.max(0, Math.max(a.y0 - b.y1, b.y0 - a.y1)),
  );
}

function boxNearLine(box, segs) {
  const x0 = box.x0 - LINE_GAP;
  const y0 = box.y0 - LINE_GAP;
  const x1 = box.x1 + LINE_GAP;
  const y1 = box.y1 + LINE_GAP;
  for (const seg of segs) {
    if (seg.maxX < x0 || seg.minX > x1 || seg.maxY < y0 || seg.minY > y1) continue;
    if (distSegBox(seg.a, seg.b, box) < LINE_GAP) return true;
  }
  return false;
}

function boxFree(box, segs, taken, obstacles) {
  if (!boxInPlot(box)) return false;
  if (taken.some((other) => gapBoxes(box, other) < TEXT_GAP)) return false;
  if (obstacles.some((other) => boxesOverlap(box, other))) return false;
  return !boxNearLine(box, segs);
}

function pxDist(a, b) {
  return Math.hypot((a[0] - b[0]) * SECTION_W, (a[1] - b[1]) * SECTION_H);
}

function stitchBands(levels) {
  let open = [];
  const done = [];
  for (const level of levels) {
    const used = new Set();
    const next = [];
    for (const iv of level.intervals) {
      // 窄过 1.5px 的区间已经收成点。剩下的正宽度都有面积，细缝也要名字。点接触不标。
      if (!iv.name || iv.name === '无' || iv.name.includes('→') || iv.s1 - iv.s0 <= 1e-6) continue;
      let host = null;
      for (const band of open) {
        if (used.has(band) || band.name !== iv.name) continue;
        const prev = band.chords[band.chords.length - 1];
        if (Math.min(prev.s1, iv.s1) - Math.max(prev.s0, iv.s0) <= 0) continue;
        host = band;
        break;
      }
      if (!host) host = { name: iv.name, chords: [] };
      used.add(host);
      host.chords.push({ t: level.t, s0: iv.s0, s1: iv.s1 });
      next.push(host);
    }
    for (const band of open) if (!used.has(band)) done.push(band);
    open = next;
  }
  done.push(...open);
  return done;
}

function anchorWeight(p1, p2, s) {
  return p1.map((value, axis) => value * (1 - s) + p2[axis] * s);
}

function strictInsideBox(point, box) {
  return point[0] > box.x0 && point[0] < box.x1 && point[1] > box.y0 && point[1] < box.y1;
}

// 引线停在字框靠近锚点的那条边上，不穿进字里。
function labelTip(anchor, box) {
  const ax = anchor[0] * SECTION_W;
  const ay = (1 - anchor[1]) * SECTION_H;
  if (strictInsideBox([ax, ay], box)) return null;
  const cx = (box.x0 + box.x1) / 2;
  const cy = (box.y0 + box.y1) / 2;
  const dx = cx - ax;
  const dy = cy - ay;
  if (dx * dx + dy * dy < 1e-6) return null;
  const hx = (box.x1 - box.x0) / 2;
  const hy = (box.y1 - box.y0) / 2;
  const scale = Math.min(hx / Math.abs(dx), hy / Math.abs(dy || 1e-9));
  const px = cx - dx * scale;
  const py = cy - dy * scale;
  return [px / SECTION_W, 1 - py / SECTION_H];
}

function siteKind(model, p1, p2, name, s, t) {
  if (s < 0 || s > 1 || t < 0 || t > 1) return 'blank';
  const hit = regionAt(model, anchorWeight(p1, p2, s), t);
  if (!hit) return 'blank';
  return hit.name === name ? 'own' : 'foreign';
}

function leaderHitsTaken(anchor, tip, taken) {
  const a = plotPx(anchor[0], anchor[1]);
  const b = plotPx(tip[0], tip[1]);
  const edgesOf = (box) => [
    [[box.x0, box.y0], [box.x1, box.y0]],
    [[box.x1, box.y0], [box.x1, box.y1]],
    [[box.x1, box.y1], [box.x0, box.y1]],
    [[box.x0, box.y1], [box.x0, box.y0]],
  ];
  return taken.some((box) => {
    if (strictInsideBox(a, box) || strictInsideBox(b, box)) return true;
    return edgesOf(box).some(([c, d]) => segmentsCross(a, b, c, d));
  });
}

function leaderCrossCountPx(a, b, byLine) {
  let count = 0;
  const minX = Math.min(a[0], b[0]) - 1;
  const maxX = Math.max(a[0], b[0]) + 1;
  const minY = Math.min(a[1], b[1]) - 1;
  const maxY = Math.max(a[1], b[1]) + 1;
  for (const line of byLine) {
    const hit = line.segs.some((seg) => (
      seg.maxX >= minX && seg.minX <= maxX && seg.maxY >= minY && seg.minY <= maxY
      && segmentsCross(a, b, seg.a, seg.b)
    ));
    if (hit) count += 1;
  }
  return count;
}

function leaderCrossesTe(a, b, byLine) {
  return byLine.some((line) => line.te && line.segs.some((seg) => segmentsCross(a, b, seg.a, seg.b)));
}

function sameSideOfTe(ax, ay, box, byLine) {
  for (const line of byLine) {
    if (!line.te) continue;
    for (const seg of line.segs) {
      if (Math.max(ax, box.x1) < seg.minX || Math.min(ax, box.x0) > seg.maxX) continue;
      const mid = (seg.a[1] + seg.b[1]) / 2;
      if (box.y0 < mid && box.y1 > mid) return false;
      const side = ay - mid;
      if (side > 0.5 && box.y1 <= mid) return false;
      if (side < -0.5 && box.y0 >= mid) return false;
    }
  }
  return true;
}

function lineClearance(box, segs) {
  let best = Infinity;
  for (const seg of segs) best = Math.min(best, distSegBox(seg.a, seg.b, box));
  return best;
}

function sitInside(model, p1, p2, name, band, segs, taken, obstacles, scale) {
  const need = (sectionGlyphWidth(name) * scale + 4) / SECTION_W;
  const order = band.chords.map((chord, index) => index)
    .filter((index) => band.chords[index].s1 - band.chords[index].s0 >= need)
    .sort((a, b) => (band.chords[b].s1 - band.chords[b].s0) - (band.chords[a].s1 - band.chords[a].s0));
  // 最宽的弦常常贴着共晶线。空隙不够时换到附近更空的位置，已经够宽就留在这段，不追到相区另一头。
  let home = null;
  let best = null;
  const step = Math.max(1, Math.floor(order.length / 24));
  for (let i = 0; i < order.length; i += step) {
    const chord = band.chords[order[i]];
    for (const u of [0.5, 0.38, 0.62, 0.28, 0.72]) {
      const s = chord.s0 + (chord.s1 - chord.s0) * u;
      const t = chord.t;
      if (siteKind(model, p1, p2, name, s, t) !== 'own') continue;
      const box = sectionLabelBox(name, s, t, scale);
      if (!boxFree(box, segs, taken, obstacles)) continue;
      const gap = lineClearance(box, segs);
      const rec = { at: [s, t], anchor: [s, t], leader: false, tip: null, box, scale, gap };
      if (!home) home = rec;
      best = preferSectionSite(best, rec, home);
    }
  }
  return best;
}

function preferSectionSite(best, rec, home) {
  if (!best) return rec;
  const recOk = rec.gap >= LABEL_COMFORT;
  const bestOk = best.gap >= LABEL_COMFORT;
  if (recOk !== bestOk) return recOk ? rec : best;
  if (recOk) {
    const recFar = pxDist(rec.at, home.at);
    const bestFar = pxDist(best.at, home.at);
    if (recFar < bestFar - 1e-6) return rec;
    if (bestFar < recFar - 1e-6) return best;
  }
  return rec.gap > best.gap ? rec : best;
}

function sitEither(model, p1, p2, name, band, segs, taken, obstacles) {
  return sitInside(model, p1, p2, name, band, segs, taken, obstacles, 1)
    || sitInside(model, p1, p2, name, band, segs, taken, obstacles, 0.85);
}

function ownAnchors(model, p1, p2, name, band) {
  const sorted = band.chords.filter((chord) => chord.s1 - chord.s0 > 1e-4)
    .sort((a, b) => (b.s1 - b.s0) - (a.s1 - a.s0));
  const picks = [];
  const step = Math.max(1, Math.floor(sorted.length / 5));
  for (let i = 0; i < sorted.length && picks.length < 5; i += step) picks.push(sorted[i]);
  if (sorted[0] && picks[0] !== sorted[0]) picks.unshift(sorted[0]);
  const anchors = [];
  for (const chord of picks) {
    for (const u of [0.5, 0.35, 0.65]) {
      const s = chord.s0 + (chord.s1 - chord.s0) * u;
      if (siteKind(model, p1, p2, name, s, chord.t) !== 'own') continue;
      anchors.push([s, chord.t]);
    }
  }
  return anchors;
}

function leaderOk(model, p1, p2, name, anchor, box, byLine, taken, leaderSegs) {
  const ax = anchor[0] * SECTION_W;
  const ay = (1 - anchor[1]) * SECTION_H;
  if (strictInsideBox([ax, ay], box)) return null;
  if (!sameSideOfTe(ax, ay, box, byLine)) return null;
  const tip = labelTip(anchor, box);
  if (!tip) return null;
  const tipPx = plotPx(tip[0], tip[1]);
  const len = Math.hypot(tipPx[0] - ax, tipPx[1] - ay);
  if (len > LEADER_MAX || len < 1) return null;
  if (leaderHitsTaken(anchor, tip, taken)) return null;
  const a = [ax, ay];
  if (leaderCrossesTe(a, tipPx, byLine)) return null;
  const crosses = leaderCrossCountPx(a, tipPx, byLine);
  if (crosses > 1) return null;
  if (leaderSegs.some((seg) => segmentsCross(a, tipPx, seg.a, seg.b))) return null;
  const foreign = !leaderStaysHome(model, p1, p2, name, anchor, tip);
  return { tip, len, crosses, ax, ay, tipPx, foreign };
}

function leaderStaysHome(model, p1, p2, name, anchor, tip) {
  // 四相反应没有自己的相区，字只能贴着不变线。相区引线优先留在本区。
  if (name.includes('→')) return true;
  for (let k = 1; k <= 5; k += 1) {
    const u = k / 6;
    const s = anchor[0] + (tip[0] - anchor[0]) * u;
    const t = anchor[1] + (tip[1] - anchor[1]) * u;
    if (s < 0 || s > 1 || t < 0 || t > 1) continue;
    const hit = regionAt(model, anchorWeight(p1, p2, s), t);
    if (hit && hit.name !== name) return false;
  }
  return true;
}

function placeLeader(model, p1, p2, name, band, segs, byLine, taken, obstacles, leaderSegs) {
  const anchors = ownAnchors(model, p1, p2, name, band);
  if (!anchors.length) return null;
  let best = null;
  for (const scale of [1, 0.85]) {
    const sample = sectionLabelBox(name, 0.5, 0.5, scale);
    const halfW = (sample.x1 - sample.x0) / 2;
    const halfH = (sample.y1 - sample.y0) / 2;
    const reach = LEADER_MAX + halfW + halfH;
    const spots = [];
    const consider = (x, y) => {
      const s = x / SECTION_W;
      const t = 1 - y / SECTION_H;
      const box = sectionLabelBox(name, s, t, scale);
      if (!boxFree(box, segs, taken, obstacles)) return;
      spots.push({ s, t, box, x, y });
    };
    for (let y = halfH + PLOT_PAD; y <= SECTION_H - halfH - PLOT_PAD; y += 14) {
      for (let x = halfW + PLOT_PAD; x <= SECTION_W - halfW - PLOT_PAD; x += 14) consider(x, y);
    }
    for (const anchor of anchors) {
      const ax = anchor[0] * SECTION_W;
      const ay = (1 - anchor[1]) * SECTION_H;
      for (const dist of [14, 24, 36, 50, 64]) {
        for (let k = 0; k < 8; k += 1) {
          const ang = (k * Math.PI) / 4;
          consider(ax + Math.cos(ang) * dist, ay + Math.sin(ang) * dist);
        }
      }
      for (const spot of spots) {
        if (Math.hypot(spot.x - ax, spot.y - ay) > reach) continue;
        const ok = leaderOk(model, p1, p2, name, anchor, spot.box, byLine, taken, leaderSegs);
        if (!ok) continue;
        const key = (ok.foreign ? 80000 : 0) + (scale < 1 ? 10000 : 0) + ok.crosses * 1000 + crowdCost(spot.box, taken) + ok.len;
        if (!best || key < best.key) {
          best = { at: [spot.s, spot.t], anchor, leader: true, tip: ok.tip, box: spot.box, scale, key };
        }
      }
    }
    if (best && best.key < 80000 && scale === 1) break;
  }
  return best;
}

// 四相反应不是一个相区。字放在线旁边的空白里，锚点留在线上。
function placeReaction(model, p1, p2, text, segs, byLine, taken, obstacles, leaderSegs) {
  const line = byLine.find((row) => row.te && row.name === text.replace(/^te /, ''));
  if (!line || !line.segs.length) return null;
  let bestSeg = line.segs[0];
  let bestLen = -1;
  for (const seg of line.segs) {
    const len = Math.hypot(seg.b[0] - seg.a[0], seg.b[1] - seg.a[1]);
    if (len > bestLen) {
      bestLen = len;
      bestSeg = seg;
    }
  }
  const s0 = Math.min(bestSeg.a[0], bestSeg.b[0]) / SECTION_W;
  const s1 = Math.max(bestSeg.a[0], bestSeg.b[0]) / SECTION_W;
  const te = 1 - bestSeg.a[1] / SECTION_H;
  const anchors = [0.2, 0.4, 0.5, 0.6, 0.8].map((u) => [s0 + (s1 - s0) * u, te]);
  let best = null;
  for (const scale of [1, 0.85]) {
    for (const anchor of anchors) {
      const [ax, ay] = plotPx(anchor[0], anchor[1]);
      for (const dy of [-22, 22, -36, 36, -50, 50]) {
        for (const dx of [0, -32, 32, -60, 60]) {
          if (Math.hypot(dx, dy) > LEADER_MAX) continue;
          const s = (ax + dx) / SECTION_W;
          const t = 1 - (ay + dy) / SECTION_H;
          const box = sectionLabelBox(text, s, t, scale);
          if (!boxFree(box, segs, taken, obstacles)) continue;
          const ok = leaderOk(model, p1, p2, text, anchor, box, byLine, taken, leaderSegs);
          if (!ok) continue;
          const key = (ok.foreign ? 80000 : 0) + (scale < 1 ? 10000 : 0) + ok.crosses * 1000 + crowdCost(box, taken) + ok.len;
          if (!best || key < best.key) best = { at: [s, t], anchor, leader: true, tip: ok.tip, box, scale, key };
        }
      }
    }
    if (best && best.key < 80000) break;
  }
  return best;
}

function pushLabel(items, taken, leaderSegs, placed, name, text, spot) {
  const prev = placed.get(name) || [];
  if (prev.length) {
    if (spot.leader) return false;
    if (prev.some((row) => pxDist(row.at, spot.at) <= LABEL_FAR)) return false;
  }
  prev.push(spot);
  placed.set(name, prev);
  taken.push(spot.box);
  if (spot.leader && spot.tip) {
    leaderSegs.push({ a: plotPx(spot.anchor[0], spot.anchor[1]), b: plotPx(spot.tip[0], spot.tip[1]) });
  }
  items.push({
    name, text, anchor: spot.anchor, at: spot.at, leader: spot.leader, tip: spot.tip, scale: spot.scale || 1,
  });
  return true;
}

// 放得下的先写在自己区内。难放的再用短引线，尽量离已有的字远一点。同名再写一次只在两块都在区内、而且隔得远的时候。
function layoutSectionLabels(model, p1, p2) {
  const section = verticalSection(model, p1, p2);
  const levels = section.ts.map((t) => ({ t, intervals: intervalsAt(model, p1, p2, t) }));
  const widthOf = (band) => Math.max(...band.chords.map((chord) => chord.s1 - chord.s0));
  const bands = stitchBands(levels);
  const obstacles = [];
  const { segs, byLine } = lineGeometry(section.lines);
  const taken = [];
  const leaderSegs = [];
  const items = [];
  const placed = new Map();
  const intrinsic = new Set();
  for (const band of bands) {
    if (sitEither(model, p1, p2, band.name, band, segs, [], obstacles)) intrinsic.add(band.name);
  }
  const hardNames = [];
  const easyBands = [];
  const seenHard = new Set();
  for (const band of bands) {
    if (intrinsic.has(band.name)) easyBands.push(band);
    else if (!seenHard.has(band.name)) {
      seenHard.add(band.name);
      hardNames.push(band.name);
    }
  }
  hardNames.sort((a, b) => {
    const wa = Math.max(...bands.filter((band) => band.name === a).map(widthOf));
    const wb = Math.max(...bands.filter((band) => band.name === b).map(widthOf));
    return wa - wb;
  });
  easyBands.sort((a, b) => widthOf(b) - widthOf(a));
  const reactNames = new Set(byLine.filter((line) => line.te).map((line) => line.name));
  const placeReactions = () => {
    for (const line of byLine) {
      if (!line.te || !line.segs.length || (placed.get(line.name) || []).length) continue;
      const text = `te ${line.name}`;
      const spot = placeReaction(model, p1, p2, text, segs, byLine, taken, obstacles, leaderSegs);
      if (!spot) continue;
      pushLabel(items, taken, leaderSegs, placed, line.name, text, spot);
    }
  };
  const dropNames = (names) => {
    const keepItems = [];
    const keepTaken = [];
    for (let i = 0; i < items.length; i += 1) {
      if (names.has(items[i].name)) continue;
      keepItems.push(items[i]);
      keepTaken.push(taken[i]);
    }
    items.length = 0;
    taken.length = 0;
    items.push(...keepItems);
    taken.push(...keepTaken);
    placed.clear();
    leaderSegs.length = 0;
    for (const item of items) {
      const list = placed.get(item.name) || [];
      list.push(item);
      placed.set(item.name, list);
      if (item.leader && item.tip) {
        leaderSegs.push({ a: plotPx(item.anchor[0], item.anchor[1]), b: plotPx(item.tip[0], item.tip[1]) });
      }
    }
  };
  placeReactions();
  for (const band of easyBands) {
    const spot = sitEither(model, p1, p2, band.name, band, segs, taken, obstacles);
    if (!spot) continue;
    pushLabel(items, taken, leaderSegs, placed, band.name, band.name, spot);
  }
  const missed = easyBands.filter((band) => !(placed.get(band.name) || []).length);
  if (missed.length) {
    dropNames(reactNames);
    for (const band of missed) {
      if ((placed.get(band.name) || []).length) continue;
      const spot = sitEither(model, p1, p2, band.name, band, segs, taken, obstacles);
      if (!spot) continue;
      pushLabel(items, taken, leaderSegs, placed, band.name, band.name, spot);
    }
    placeReactions();
  }
  for (const name of hardNames) {
    const group = bands.filter((band) => band.name === name).sort((a, b) => widthOf(b) - widthOf(a));
    for (const band of group) {
      const spot = placeLeader(model, p1, p2, name, band, segs, byLine, taken, obstacles, leaderSegs);
      if (spot && pushLabel(items, taken, leaderSegs, placed, name, name, spot)) break;
    }
  }
  for (const band of easyBands) {
    if ((placed.get(band.name) || []).length) continue;
    const spot = placeLeader(model, p1, p2, band.name, band, segs, byLine, taken, obstacles, leaderSegs);
    if (spot) pushLabel(items, taken, leaderSegs, placed, band.name, band.name, spot);
  }
  return items;
}

export function sectionLabels(model, p1, p2) {
  const key = `${model.id}|${p1.join()}|${p2.join()}`;
  const cached = labelCache.get(key);
  if (cached) return cached;
  const items = layoutSectionLabels(model, p1, p2);
  labelCache.set(key, items);
  return items;
}


export function verticalPlaneLines(model, p1, p2) {
  return verticalSection(model, p1, p2).lines.map((line) => ({
    name: line.name,
    flat: line.pts,
    pts: line.pts.map(([s, T]) => {
      const w = p1.map((value, axis) => value * (1 - s) + p2[axis] * s);
      const [x, y] = toXY(w);
      return [x, y, T];
    }),
  }));
}


const SPACE_ORDER = ['L+α', 'L+β', 'L+γ', 'L+α+β', 'L+α+γ', 'L+β+γ', 'L+γ+α', 'L+α+β→γ', 'L+α→β+γ', 'L→α+β+γ', 'α', 'β', 'γ', 'α+β', 'α+γ', 'β+γ', 'γ+α', 'α+β+γ', 'L'];

export function legendNamesFor(shells) {
  const names = [];
  for (const shell of shells) {
    if (shell.opacityRole !== 'volume' && shell.opacityRole !== 'liquidus' && shell.opacityRole !== 'plane') continue;
    if (!names.includes(shell.name)) names.push(shell.name);
  }
  return names;
}

export function spaceSelection(names, current) {
  const order = [...names].sort((a, b) => {
    const ia = SPACE_ORDER.indexOf(a);
    const ib = SPACE_ORDER.indexOf(b);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  });
  if (current && order.includes(current)) return current;
  return order[0] || null;
}

// 原站底边和网格是 #78909c、不透明度 0.48。三角熔点竖线是字色、0.45。没有顶面，也没有通到 T=1 的棱柱。
export function spaceFrameLines(model) {
  const corners = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const floor = [];
  for (let i = 0; i < 3; i += 1) {
    const [x1, y1] = toXY(corners[i]);
    const [x2, y2] = toXY(corners[(i + 1) % 3]);
    floor.push({ a: [x1, y1, 0], b: [x2, y2, 0], opacity: 0.48, ink: 'grid' });
  }
  const marks = featureMarks(model);
  const posts = ['A', 'B', 'C'].map((name, i) => {
    const [x, y] = toXY(corners[i]);
    return { a: [x, y, 0], b: [x, y, marks[name]], opacity: 0.45, ink: 'ink' };
  });
  return { floor, posts, cap: [] };
}

function eutecticMarks(spec) {
  return {
    A: spec.A,
    B: spec.B,
    C: spec.C,
    special: spec.te,
    specialLabel: 'TE',
    points: [
      { w: spec.E.slice(), t: spec.te, text: 'E' },
      { w: spec.edges.ab.e.slice(), t: spec.edges.ab.t, text: 'e₁' },
      { w: spec.edges.bc.e.slice(), t: spec.edges.bc.t, text: 'e₂' },
      { w: spec.edges.ca.e.slice(), t: spec.edges.ca.t, text: 'e₃' },
    ],
  };
}

export function featureMarks(model) {
  const table = {
    insoluble: eutecticMarks(INSOL_SPEC),
    limited: eutecticMarks(LIM_SPEC),
    isomorph: { A: ISO_MELT.A, B: ISO_MELT.B, C: ISO_MELT.C, special: null, specialLabel: null, points: [] },
  };
  return table[model.id];
}

export function verticalTrace(model, p1, p2) {
  const rows = [];
  for (let i = 0; i <= 20; i += 1) {
    const t = i / 20;
    for (let s = 0; s <= 8; s += 1) rows.push(sectionCell(model, p1, p2, s / 8, t));
  }
  return rows;
}

export function tieLines(model) {
  return model.ties ? model.ties.map((seg) => seg.map((p) => p.slice())) : [];
}

// 互不溶的初晶是纯组元：结线从角穿过合金，交在射线离开相区的那条边上。弯曲液相界不能只挑离角最远的一条弦。
function fanLever(poly, corner, w, solid) {
  const origin = toXY(corner);
  const dir = toXY(w).map((v, i) => v - origin[i]);
  const hits = [];
  for (let i = 0; i < poly.length; i += 1) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const start = toXY(a);
    const span = toXY(b).map((v, k) => v - start[k]);
    const den = dir[0] * span[1] - dir[1] * span[0];
    if (Math.abs(den) < 1e-14) continue;
    const rx = start[0] - origin[0];
    const ry = start[1] - origin[1];
    const t = (rx * span[1] - ry * span[0]) / den;
    const u = (rx * dir[1] - ry * dir[0]) / den;
    if (u < -1e-6 || u > 1 + 1e-6) continue;
    hits.push({ t, u: Math.min(1, Math.max(0, u)), a, b });
  }
  const beyond = hits.filter((hit) => hit.t > 1 + 1e-6).sort((p, q) => p.t - q.t)[0];
  if (!beyond) return null;
  const liquid = mixPoint(beyond.a, beyond.b, beyond.u);
  const ws = lever(w, corner, liquid);
  if (!(ws >= -1e-6 && ws <= 1 + 1e-6)) return null;
  const clamped = Math.min(1, Math.max(0, ws));
  return { [solid]: clamped, L: 1 - clamped };
}

// 有限互溶的两相区，结线一端在多边形首尾两点间的直边（edge），一端在中间各点连成的折线（arc）。
// L+固溶体：edge 是固相线，arc 是液相弧，结线不过纯角。固固两相区：edge、arc 是两个固溶体的溶解度线。
// 两端按各自长度同比例走，u=0、u=1 正是相区两侧的极限结线（二元结线或三相三角形的边），跨界相分数连续。
// https://www.doitpoms.ac.uk/tlplib/phase3_diagrams/ties.php
function ruledTie(poly, w) {
  if (poly.length < 4) return null;
  const s0 = poly[0];
  const s1 = poly[poly.length - 1];
  const arc = poly.slice(1, -1);
  const run = [0];
  for (let i = 1; i < arc.length; i += 1) {
    const [ax, ay] = toXY(arc[i - 1]);
    const [bx, by] = toXY(arc[i]);
    run.push(run[i - 1] + Math.hypot(bx - ax, by - ay));
  }
  const tieAt = (u) => {
    const d = u * run[run.length - 1];
    let i = 1;
    while (i < arc.length - 1 && run[i] < d) i += 1;
    const step = run[i] - run[i - 1];
    return { arc: mixPoint(arc[i - 1], arc[i], step > 0 ? (d - run[i - 1]) / step : 1), edge: mixPoint(s0, s1, u) };
  };
  const [px, py] = toXY(w);
  const side = (u) => {
    const ends = tieAt(u);
    const [sx, sy] = toXY(ends.edge);
    const [lx, ly] = toXY(ends.arc);
    return (lx - sx) * (py - sy) - (ly - sy) * (px - sx);
  };
  // 二元边上的合金正落在端部结线上，叉积只剩舍入误差。
  const first = side(0);
  const last = side(1);
  if (Math.abs(first) <= 1e-12) return tieAt(0);
  if (Math.abs(last) <= 1e-12) return tieAt(1);
  if (first * last > 0) return null;
  let lo = 0;
  let hi = 1;
  for (let k = 0; k < 60; k += 1) {
    const mid = (lo + hi) / 2;
    if (side(mid) * first > 0) lo = mid;
    else hi = mid;
  }
  return tieAt((lo + hi) / 2);
}

export function amounts(model, w, T) {
  const hit = regionAt(model, w, T);
  if (!hit) return null;
  if (hit.kind === '四相平面') return { name: hit.name, reaction: hit.reaction, fractions: null };
  if (hit.phases.length === 1) return { name: hit.name, fractions: { [hit.phases[0]]: 1 } };
  if (hit.phases.length === 3 && hit.polygon.length === 3) {
    const weights = barycentric(w, hit.polygon);
    const fractions = {};
    hit.phases.forEach((phase, i) => {
      fractions[phase] = weights[i];
    });
    return { name: hit.name, fractions };
  }
  if (model.id === 'isomorph' && hit.name === 'L+α') {
    const tie = isoTie(w, T);
    return { name: hit.name, fractions: tie ? tie.fractions : null, tie: tie ? [tie.liquid, tie.alpha] : null };
  }
  if (hit.phases.length === 2 && hit.phases.includes('L')) {
    const solid = hit.phases.find((phase) => phase !== 'L');
    if (model.id === 'limited') {
      const tie = ruledTie(hit.polygon, w);
      const ws = tie ? clamp01(lever(w, tie.edge, tie.arc)) : null;
      return { name: hit.name, fractions: tie ? { [solid]: ws, L: 1 - ws } : null, tie: tie ? [tie.arc, tie.edge] : null };
    }
    const corner = { α: A, β: B, γ: C }[solid];
    const fractions = corner ? fanLever(hit.polygon, corner, w, solid) : null;
    return { name: hit.name, fractions };
  }
  // 有限互溶的固固两相区是 [二元边 from 端, to 端, 三相三角形 to 顶点, from 顶点]：edge 走 from 相的溶解度线，arc 走 to 相的。
  if (model.id === 'limited' && hit.phases.length === 2) {
    const tie = ruledTie(hit.polygon, w);
    if (!tie) return { name: hit.name, fractions: null };
    const [from, to] = hit.phases;
    const share = clamp01(lever(w, tie.edge, tie.arc));
    const fraction = { [from]: share, [to]: 1 - share };
    const end = { [from]: tie.edge, [to]: tie.arc };
    // 含量和结线两端按相区名的相序给，侧栏逐个对应。
    const order = hit.name.split('+');
    return { name: hit.name, fractions: Object.fromEntries(order.map((k) => [k, fraction[k]])), tie: order.map((k) => end[k]) };
  }
  // 互不溶的二元边两相带只剩两个纯组元端点，杠杆就在这条边上。
  if (hit.phases.length === 2 && hit.polygon.length === 2) {
    const share = lever(w, hit.polygon[0], hit.polygon[1]);
    return { name: hit.name, fractions: { [hit.phases[0]]: share, [hit.phases[1]]: 1 - share } };
  }
  return { name: hit.name, fractions: null };
}

function coolName(model, w, t) {
  const hit = regionAt(model, w, t);
  return hit ? hit.name : '无';
}

function strictName(model, w, t) {
  if (t < 0 || t > 1) return null;
  const rows = horizontal(model, t);
  for (const row of rows) {
    if (interior(w, row.polygon)) return row.name;
  }
  return null;
}

// 相差一相的 0.01 步仍可能跨过窄三角形。边界上有正宽度的相区要收下，只在一个温度上的平局不占阶段。
// shortcut: 一条路径最多补 8 段窄区，更长的夹层要加大 guard。
function bridgeTemps(model, w, hot, cold) {
  const found = [];
  const stack = [[hot, cold]];
  let guard = 0;
  const spanName = (t) => {
    const strict = strictName(model, w, t);
    if (strict) return strict;
    const rows = horizontal(model, t).filter((row) => contains(w, row.polygon) && !row.name.includes('→'));
    // 几个相区同时含这个点，是顶点上的平局，不占一段。二元边上往往只有一个相区含它，窄段要留下。
    if (rows.length !== 1) return null;
    const named = rows[0].name;
    const eps = 1e-4;
    const neighbor = (at) => {
      if (at < 0 || at > 1) return null;
      const hit = horizontal(model, at).filter((row) => contains(w, row.polygon) && !row.name.includes('→'));
      return hit.length === 1 ? hit[0].name : strictName(model, w, at);
    };
    const up = neighbor(t + eps);
    const dn = neighbor(t - eps);
    return up === named || dn === named ? named : null;
  };
  const edgeOf = (insideT, outsideT, name) => {
    let inn = insideT;
    let out = outsideT;
    for (let k = 0; k < 16; k += 1) {
      const mid = (inn + out) / 2;
      if (spanName(mid) === name) inn = mid;
      else out = mid;
    }
    return inn;
  };
  while (stack.length && guard < 8) {
    const [hi, lo] = stack.pop();
    if (hi.t - lo.t < 1e-6 || hi.name === lo.name) continue;
    // 四相反应只占一个温度。邻档里的三相区要接着找，不能因为名字里有箭头就整段跳过。
    if (hi.name.includes('→') && lo.name.includes('→')) continue;
    let left = lo.t;
    let right = hi.t;
    let midT = hi.t;
    let midName = hi.name;
    let hit = false;
    for (let k = 0; k < 24; k += 1) {
      midT = (left + right) / 2;
      const strict = spanName(midT);
      if (strict && strict !== hi.name && strict !== lo.name) {
        midName = strict;
        hit = true;
        break;
      }
      if (strict === hi.name) right = midT;
      else if (strict === lo.name) left = midT;
      else {
        const named = coolName(model, w, midT);
        if (named === hi.name) right = midT;
        else if (named === lo.name) left = midT;
        else {
          const hotS = spanName((midT + right) / 2);
          const coldS = spanName((left + midT) / 2);
          const third = (name) => name && name !== hi.name && name !== lo.name;
          if (third(hotS)) left = midT;
          else if (third(coldS)) right = midT;
          else left = midT;
        }
      }
    }
    if (!hit) continue;
    guard += 1;
    const hotT = edgeOf(midT, hi.t, midName);
    const coldT = edgeOf(midT, lo.t, midName);
    const hotPt = { t: hotT, name: midName };
    const coldPt = { t: coldT, name: midName };
    found.push(hotPt);
    if (hotT - coldT > 1e-9) found.push(coldPt);
    stack.push([hi, hotPt], [coldPt, lo]);
  }
  found.sort((a, b) => b.t - a.t);
  return found;
}

function sampleName(model, w, t) {
  const strict = strictName(model, w, t);
  if (strict) return strict;
  const named = coolName(model, w, t);
  if (named === '无' || named.includes('→')) return named === '无' ? null : named;
  const eps = 1e-4;
  const up = t + eps <= 1 ? coolName(model, w, t + eps) : null;
  const dn = t - eps >= 0 ? coolName(model, w, t - eps) : null;
  if (up === named || dn === named) return named;
  // 室温没有下侧。上侧名字就是这一侧的相区，末段才收得到 0。
  if (dn == null && up && up !== '无') return up;
  return null;
}

function crossTemp(model, w, insideT, outsideT, name) {
  let inn = insideT;
  let out = outsideT;
  for (let k = 0; k < 18; k += 1) {
    const mid = (inn + out) / 2;
    if (sampleName(model, w, mid) === name) inn = mid;
    else out = mid;
  }
  return inn;
}

// 二元三相线在不变温度缩到边上，面积过滤把它丢掉，水平截面没有反应名。
// 冷却顺序仍要这一恒温步。几何不改。宽度只比审计的零宽阈值 1e-12 略大，三位小数仍是同一个温度。
const BINARY_HOLD = 2e-12;
const BINARY_SNAP = 5e-4;

function binaryReactions(model) {
  const eutectic = (spec) => Object.entries(spec.edges).map(([key, edge]) => ({
    axis: edge.e.findIndex((v) => Math.abs(v) <= 1e-12),
    t: edge.t,
    name: key === 'ab' ? 'L→α+β' : key === 'bc' ? 'L→β+γ' : 'L→α+γ',
  }));
  if (model.id === 'insoluble') return eutectic(INSOL_SPEC);
  if (model.id === 'limited') return eutectic(LIM_SPEC);
  return [];
}

function spliceBinaryInvariant(model, w, stages) {
  const zeros = [];
  for (let axis = 0; axis < 3; axis += 1) if (Math.abs(w[axis]) <= 1e-9) zeros.push(axis);
  if (zeros.length !== 1) return stages;
  const reactions = binaryReactions(model).filter((row) => row.axis === zeros[0]);
  if (!reactions.length) return stages;
  const out = stages.map((stage) => ({ ...stage }));
  for (const reaction of reactions) {
    const need = coolPhases(reaction.name);
    for (let i = 0; i < out.length - 1; i += 1) {
      const prev = out[i];
      const next = out[i + 1];
      if (prev.name.includes('→') || next.name.includes('→')) continue;
      const lo = Math.min(prev.t1, next.t0);
      const hi = Math.max(prev.t1, next.t0);
      if (reaction.t < lo - BINARY_SNAP || reaction.t > hi + BINARY_SNAP) continue;
      const hot = coolPhases(prev.name);
      const cold = coolPhases(next.name);
      if (!hot.has('L')) continue;
      const union = new Set([...hot, ...cold]);
      if (union.size !== need.size || [...need].some((phase) => !union.has(phase))) continue;
      const t0 = reaction.t;
      const t1 = reaction.t - BINARY_HOLD;
      if (!(prev.t0 > t0 && next.t1 < t1)) continue;
      prev.t1 = t0;
      next.t0 = t1;
      out.splice(i + 1, 0, { name: reaction.name, t0, t1 });
      break;
    }
  }
  return out;
}

export function coolStages(model, w) {
  const marks = new Set([0, 1]);
  for (const item of model.regions) {
    marks.add(item.range[0]);
    marks.add(item.range[1]);
  }
  const feat = featureMarks(model);
  marks.add(feat.A);
  marks.add(feat.B);
  marks.add(feat.C);
  if (feat.special != null) marks.add(feat.special);
  for (const point of feat.points) marks.add(point.t);
  // 0.01 只用来把相界括进区间。起止温度由下面的交点二分决定，不靠把步长改细。
  for (let i = 0; i <= 100; i += 1) marks.add(i / 100);
  const temps = [...marks].sort((a, b) => b - a);
  const samples = [];
  for (const t of temps) {
    const name = sampleName(model, w, t);
    if (name) samples.push({ t, name });
  }
  const points = [samples[0]];
  for (let i = 1; i < samples.length; i += 1) {
    points.push(...bridgeTemps(model, w, points[points.length - 1], samples[i]));
    points.push(samples[i]);
  }
  const stages = [];
  for (const point of points) {
    const last = stages[stages.length - 1];
    if (!last || last.name !== point.name) stages.push({ name: point.name, t0: point.t, t1: point.t });
    else last.t1 = point.t;
  }
  for (let i = 0; i < stages.length; i += 1) {
    const stage = stages[i];
    if (stage.name.includes('→')) continue;
    const prev = stages[i - 1];
    const next = stages[i + 1];
    if (prev && prev.t1 > stage.t0 + 1e-9) stage.t0 = crossTemp(model, w, stage.t0, prev.t1, stage.name);
    if (next && stage.t1 > next.t0 + 1e-9) stage.t1 = crossTemp(model, w, stage.t1, next.t0, stage.name);
  }
  // 跨温修正把顶点平局收成同一个温度。宽度到不了 1e-9 的不占阶段。四相反应留下。
  return spliceBinaryInvariant(model, w, stages.filter((stage) => stage.name.includes('→') || stage.t0 - stage.t1 > 1e-9));
}

export function isotherms(model) {
  return (model.isotherms || []).map((t) => {
    const liquid = horizontal(model, t).find((row) => row.name === 'L');
    return { t, polygon: liquid ? liquid.polygon : [] };
  });
}

export function shells(model, regionId, n = 2) {
  const item = model.regions.find((row) => row.id === regionId);
  if (!item?.recipe) return [];
  const [t0, t1] = item.range;
  const count = item.exact ? 1 : n;
  const rings = [];
  for (let i = 0; i < count; i += 1) {
    const t = count === 1 ? t0 : t0 + ((t1 - t0) * i) / (count - 1);
    rings.push(polygonFor(item.recipe, t).map((w) => {
      const [x, y] = toXY(w);
      return [x, y, t];
    }));
  }
  return rings;
}
