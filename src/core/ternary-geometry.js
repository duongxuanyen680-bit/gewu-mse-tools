// 成分三角形的几何：成分与平面坐标互换、重心坐标、杠杆、多边形的包含与面积。


// 等边成分三角形。图8.3 的等腰坐标和图8.4 的直角坐标不另做一套。
// 屏幕方向跟原站：A 左上、B 右上、C 在下。toXY 是唯一的成分到平面映射。
// 三个核心模型是示意，温度从 0 到 1（支持自定义调节熔点与共晶温度）。

export const H = Math.sqrt(3) / 2;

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
export const A = [1, 0, 0];
export const B = [0, 1, 0];
export const C = [0, 0, 1];
export const E = [1 / 3, 1 / 3, 1 / 3];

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

export function onBoundary(point, poly, eps = 1e-8) {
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
