import { add, cross, dot, gcdAll, len, mul, norm, sub } from './geom.js';

// 投影面过球心，从南极把上半球投到赤道。
// (100) 在基圆上，所以 r/R = tan(θ/2)，θ 是极点与 [001] 的夹角。

const FOLD_FAMILY = {
  四重: '⟨100⟩',
  三重: '⟨111⟩',
  二重: '⟨110⟩',
  一般: '一般',
};

export const LOCKED_ZONE = [0, -1, 1];

export function upperPole(h, k, l) {
  const g = gcdAll([h, k, l]);
  let H = h / g;
  let K = k / g;
  let L = l / g;
  if (L < 0 || (L === 0 && (K < 0 || (K === 0 && H < 0)))) {
    H = -H;
    K = -K;
    L = -L;
  }
  return [H === 0 ? 0 : H, K === 0 ? 0 : K, L === 0 ? 0 : L];
}

export function foldOf(hkl) {
  const a = hkl.map((v) => Math.abs(v)).sort((p, q) => p - q);
  const zeros = a.filter((v) => v === 0).length;
  if (zeros === 2) return '四重';
  if (a[0] === a[1] && a[1] === a[2]) return '三重';
  if (zeros === 1 && a[1] === a[2]) return '二重';
  return '一般';
}

export function stereoProject(dir) {
  const n = len(dir);
  const x = dir[0] / n;
  const y = dir[1] / n;
  const z = dir[2] / n;
  if (z <= -1 + 1e-12) return null;
  return [x / (1 + z), y / (1 + z)];
}

export function stereoLift(xy) {
  const [X, Y] = xy;
  const r2 = X * X + Y * Y;
  const z = (1 - r2) / (1 + r2);
  const s = 1 + z;
  return [X * s, Y * s, z];
}

export function poleOf(h, k, l) {
  const hkl = upperPole(h, k, l);
  const n = Math.hypot(hkl[0], hkl[1], hkl[2]);
  const theta = (Math.acos(Math.min(1, Math.abs(hkl[2]) / n)) * 180) / Math.PI;
  const r = Math.tan(((theta * Math.PI) / 180) / 2);
  const xy = stereoProject(hkl);
  const fold = foldOf(hkl);
  return {
    hkl,
    theta,
    r,
    x: xy[0],
    y: xy[1],
    fold,
    family: FOLD_FAMILY[fold],
    thetaText: theta.toFixed(1),
    rText: r.toFixed(3),
  };
}

export function polesUpTo(limit) {
  const n = Math.floor(Math.sqrt(limit));
  const seen = new Map();
  for (let h = -n; h <= n; h += 1) {
    for (let k = -n; k <= n; k += 1) {
      for (let l = -n; l <= n; l += 1) {
        const s = h * h + k * k + l * l;
        if (s === 0 || s > limit) continue;
        const hkl = upperPole(h, k, l);
        const key = hkl.join(',');
        if (!seen.has(key)) seen.set(key, poleOf(hkl[0], hkl[1], hkl[2]));
      }
    }
  }
  return [...seen.values()];
}

export function onZone(hkl, axis) {
  return Math.abs(dot(hkl, axis)) < 1e-8;
}

export function sameAxis(a, b) {
  return len(cross(a, b)) < 1e-8;
}

export function majorZones() {
  return [
    { family: '⟨100⟩', axis: [1, 0, 0] },
    { family: '⟨100⟩', axis: [0, 1, 0] },
    { family: '⟨100⟩', axis: [0, 0, 1] },
    { family: '⟨110⟩', axis: [1, 1, 0] },
    { family: '⟨110⟩', axis: [1, -1, 0] },
    { family: '⟨110⟩', axis: [1, 0, 1] },
    { family: '⟨110⟩', axis: [1, 0, -1] },
    { family: '⟨110⟩', axis: [0, 1, 1] },
    { family: '⟨110⟩', axis: [0, -1, 1] },
    { family: '⟨111⟩', axis: [1, 1, 1] },
    { family: '⟨111⟩', axis: [1, 1, -1] },
    { family: '⟨111⟩', axis: [1, -1, 1] },
    { family: '⟨111⟩', axis: [-1, 1, 1] },
  ];
}

function zoneFrame(axis) {
  const n = axis.map((v) => v / len(axis));
  const tmp = Math.abs(n[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const e1 = cross(n, tmp);
  const u = e1.map((v) => v / len(e1));
  const e2 = cross(n, u);
  const v = e2.map((c) => c / len(e2));
  return { u, v };
}

export function zoneArcs2d(axis, count = 180) {
  const { u, v } = zoneFrame(axis);
  const A = u[2];
  const B = v[2];
  const amp = Math.hypot(A, B);
  const at = (t) => stereoProject([
    Math.cos(t) * u[0] + Math.sin(t) * v[0],
    Math.cos(t) * u[1] + Math.sin(t) * v[1],
    Math.cos(t) * u[2] + Math.sin(t) * v[2],
  ]);
  if (amp < 1e-8) {
    const ring = [];
    for (let i = 0; i <= count; i += 1) ring.push(at((i / count) * Math.PI * 2));
    return [ring];
  }
  const phi = Math.atan2(A, B);
  const arc = [];
  for (let i = 0; i <= count; i += 1) arc.push(at(-phi + (i / count) * Math.PI));
  return [arc];
}

export const GLYPH = {
  四重: 'square',
  三重: 'triangle',
  二重: 'lens',
  一般: 'circle',
};

export function symmetryText(fold) {
  return fold === '一般' ? '一般方向' : `${fold}对称轴`;
}

export const DENSITY = [
  { limit: 3, zoneLimit: 2, label: '稀疏', desktopLabels: 24, mobileLabels: 16, separation: 0.12 },
  { limit: 9, zoneLimit: 6, label: '常用', desktopLabels: 42, mobileLabels: 24, separation: 0.16 },
  { limit: 27, zoneLimit: 11, label: '密集', desktopLabels: 60, mobileLabels: 32, separation: 0.19 },
];

export const SPHERE_RADIUS = 2.45;
export const CAMERA_HOME = [0.82, -1, 0.58];
export const POLE_SHELL = 1.018;
export const CLICK_SETTLE_MS = 700;

export function poleShellPoint(hkl) {
  const n = Math.hypot(hkl[0], hkl[1], hkl[2]) || 1;
  const scale = (SPHERE_RADIUS * POLE_SHELL) / n;
  return [hkl[0] * scale, hkl[1] * scale, hkl[2] * scale];
}

export function diskMarkerPoint(record) {
  return [record.x * SPHERE_RADIUS, record.y * SPHERE_RADIUS, 0.025];
}

export function glyphHitRadius(fold, baseSize) {
  if (fold === '四重') return baseSize * 0.88;
  if (fold === '三重') return baseSize * 0.96;
  if (fold === '二重') return baseSize * 0.72 * 1.45;
  return baseSize * 0.5;
}

export function homeCamera(aspect = 960 / 640) {
  const distance = fittedDistance(aspect);
  return {
    eye: norm(CAMERA_HOME).map((value) => value * distance),
    up: [0, 0, 1],
    fovDeg: 36,
    aspect,
  };
}

function cameraBasis(camera) {
  const zaxis = norm(camera.eye);
  let xaxis = cross(camera.up, zaxis);
  if (len(xaxis) < 1e-8) xaxis = cross([1, 0, 0], zaxis);
  xaxis = norm(xaxis);
  const yaxis = cross(zaxis, xaxis);
  return { zaxis, xaxis, yaxis };
}

export function worldToNdc(point, camera) {
  const { zaxis, xaxis, yaxis } = cameraBasis(camera);
  const offset = sub(point, camera.eye);
  const viewZ = dot(offset, zaxis);
  const tan = Math.tan(((camera.fovDeg * Math.PI) / 180) / 2);
  return [
    (dot(offset, xaxis) / -viewZ) / (camera.aspect * tan),
    (dot(offset, yaxis) / -viewZ) / tan,
  ];
}

function rayFromNdc(ndc, camera) {
  const { zaxis, xaxis, yaxis } = cameraBasis(camera);
  const tan = Math.tan(((camera.fovDeg * Math.PI) / 180) / 2);
  const localX = ndc[0] * camera.aspect * tan;
  const localY = ndc[1] * tan;
  return norm(add(add(mul(xaxis, localX), mul(yaxis, localY)), mul(zaxis, -1)));
}

function markerBase(candidate) {
  if (candidate.layer === 'disk') return 0.105;
  return candidate.selected ? 0.145 : 0.1;
}

function basisFromZ(n) {
  const sum = n[2] + 1;
  let qx;
  let qy;
  let qz;
  let qw;
  if (sum < 1e-6) {
    qx = 0;
    qy = -1;
    qz = 0;
    qw = 0;
  } else {
    qx = -n[1];
    qy = n[0];
    qz = 0;
    qw = sum;
    const inv = 1 / Math.hypot(qx, qy, qz, qw);
    qx *= inv;
    qy *= inv;
    qz *= inv;
    qw *= inv;
  }
  const turn = (v) => {
    const t = mul(cross([qx, qy, qz], v), 2);
    return add(add(v, mul(t, qw)), cross([qx, qy, qz], t));
  };
  return { x: turn([1, 0, 0]), y: turn([0, 1, 0]), z: turn([0, 0, 1]) };
}

function markerFrame(candidate) {
  const origin = candidate.point;
  if (candidate.layer === 'disk') {
    const [x, y] = origin;
    if (x * x + y * y < 1e-8) return { origin, x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
    const theta = Math.atan2(y, x);
    const c = Math.cos(theta);
    const s = Math.sin(theta);
    return { origin, x: [c, s, 0], y: [-s, c, 0], z: [0, 0, 1] };
  }
  return { origin, ...basisFromZ(norm(origin)) };
}

function localRay(frame, eye, dir) {
  const offset = sub(eye, frame.origin);
  return {
    p: [dot(offset, frame.x), dot(offset, frame.y), dot(offset, frame.z)],
    d: [dot(dir, frame.x), dot(dir, frame.y), dot(dir, frame.z)],
  };
}

const SPHERE_PLANES = new Map();

function spherePlanes(width, height) {
  const key = `${width}x${height}`;
  const cached = SPHERE_PLANES.get(key);
  if (cached) return cached;
  const grid = [];
  const verts = [];
  for (let iy = 0; iy <= height; iy += 1) {
    const row = [];
    const v = iy / height;
    const theta = v * Math.PI;
    for (let ix = 0; ix <= width; ix += 1) {
      const phi = (ix / width) * Math.PI * 2;
      row.push(verts.length);
      verts.push([
        -Math.cos(phi) * Math.sin(theta),
        Math.cos(theta),
        Math.sin(phi) * Math.sin(theta),
      ]);
    }
    grid.push(row);
  }
  const planes = [];
  const addPlane = (ia, ib, ic) => {
    const a = verts[ia];
    const b = verts[ib];
    const c = verts[ic];
    let n = norm(cross(sub(b, a), sub(c, a)));
    if (dot(n, a) < 0) n = mul(n, -1);
    planes.push({ n, c: dot(n, a) });
  };
  for (let iy = 0; iy < height; iy += 1) {
    for (let ix = 0; ix < width; ix += 1) {
      const a = grid[iy][ix + 1];
      const b = grid[iy][ix];
      const c = grid[iy + 1][ix];
      const d = grid[iy + 1][ix + 1];
      if (iy !== 0) addPlane(a, b, d);
      if (iy !== height - 1) addPlane(b, c, d);
    }
  }
  SPHERE_PLANES.set(key, planes);
  return planes;
}

function rayConvex(origin, dir, planes, radius) {
  let enter = -Infinity;
  let leave = Infinity;
  for (const plane of planes) {
    const denom = plane.n[0] * dir[0] + plane.n[1] * dir[1] + plane.n[2] * dir[2];
    const dist = plane.n[0] * origin[0] + plane.n[1] * origin[1] + plane.n[2] * origin[2] - plane.c * radius;
    if (Math.abs(denom) < 1e-12) {
      if (dist > 1e-7) return null;
      continue;
    }
    const t = -dist / denom;
    if (denom < 0) enter = Math.max(enter, t);
    else leave = Math.min(leave, t);
    if (enter - leave > 1e-7) return null;
  }
  if (leave < 1e-8) return null;
  return enter > 1e-8 ? enter : leave;
}

function rayScaledSphere(p, d, scales, radius, width, height) {
  const up = [p[0] / scales[0], p[1] / scales[1], p[2] / scales[2]];
  const ud = [d[0] / scales[0], d[1] / scales[1], d[2] / scales[2]];
  return rayConvex(up, ud, spherePlanes(width, height), radius);
}

function rayBox(p, d, half) {
  const pad = half.map((value) => value + 1e-4);
  let enter = -Infinity;
  let leave = Infinity;
  for (let i = 0; i < 3; i += 1) {
    if (Math.abs(d[i]) < 1e-12) {
      if (Math.abs(p[i]) > pad[i]) return null;
      continue;
    }
    let t1 = (-pad[i] - p[i]) / d[i];
    let t2 = (pad[i] - p[i]) / d[i];
    if (t1 > t2) {
      const swap = t1;
      t1 = t2;
      t2 = swap;
    }
    enter = Math.max(enter, t1);
    leave = Math.min(leave, t2);
    if (enter > leave) return null;
  }
  if (leave < 1e-8) return null;
  return enter > 1e-8 ? enter : leave;
}

function pointInTri(x, y, verts) {
  for (let i = 0; i < 3; i += 1) {
    const a = verts[i];
    const b = verts[(i + 1) % 3];
    const cross2 = (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]);
    if (cross2 < -1e-8) return false;
  }
  return true;
}

function rayPrism(p, d, verts, halfZ) {
  let best = null;
  const keep = (t) => {
    if (t > 1e-8 && (best == null || t < best)) best = t;
  };
  if (Math.abs(d[2]) > 1e-12) {
    for (const z of [-halfZ, halfZ]) {
      const t = (z - p[2]) / d[2];
      if (pointInTri(p[0] + t * d[0], p[1] + t * d[1], verts)) keep(t);
    }
  }
  for (let i = 0; i < 3; i += 1) {
    const a = verts[i];
    const b = verts[(i + 1) % 3];
    const ex = b[0] - a[0];
    const ey = b[1] - a[1];
    const det = d[0] * ey - d[1] * ex;
    if (Math.abs(det) < 1e-12) continue;
    const t = ((a[0] - p[0]) * ey - (a[1] - p[1]) * ex) / det;
    const u = ((a[0] - p[0]) * d[1] - (a[1] - p[1]) * d[0]) / det;
    if (u < -1e-6 || u > 1 + 1e-6) continue;
    const z = p[2] + t * d[2];
    if (Math.abs(z) <= halfZ + 1e-8) keep(t);
  }
  return best;
}

function rayTorus(p, d, major, tube) {
  const dd = d[0] * d[0] + d[1] * d[1] + d[2] * d[2] || 1;
  const t0 = -(p[0] * d[0] + p[1] * d[1] + p[2] * d[2]) / dd;
  const span = major + tube + 0.05;
  const steps = 48;
  const gap = (t) => {
    const q = [p[0] + t * d[0], p[1] + t * d[1], p[2] + t * d[2]];
    return Math.hypot(Math.hypot(q[0], q[1]) - major, q[2]) - tube;
  };
  let best = null;
  let prevT = t0 - span;
  let prev = gap(prevT);
  for (let i = 1; i <= steps; i += 1) {
    const t = t0 - span + (2 * span * i) / steps;
    const g = gap(t);
    if ((prev > 0 && g <= 0) || (prev <= 0 && g > 0)) {
      let lo = prevT;
      let hi = t;
      let glo = prev;
      for (let k = 0; k < 20; k += 1) {
        const mid = (lo + hi) / 2;
        const gm = gap(mid);
        if ((glo > 0) === (gm > 0)) {
          lo = mid;
          glo = gm;
        } else hi = mid;
      }
      const root = (lo + hi) / 2;
      if (root > 1e-8 && (best == null || root < best)) best = root;
    }
    prevT = t;
    prev = g;
  }
  return best;
}

function glyphRay(eye, dir, candidate) {
  const frame = markerFrame(candidate);
  const { p, d } = localRay(frame, eye, dir);
  const base = markerBase(candidate);
  let t = null;
  if (candidate.fold === '一般') {
    t = rayScaledSphere(p, d, [1, 1, 1], base * 0.5, 16, 10);
  } else if (candidate.fold === '二重') {
    const radius = base * 0.72;
    t = rayScaledSphere(p, d, [1.45, 0.66, 0.42], radius, 18, 10);
  } else if (candidate.fold === '四重') {
    const half = (base * 0.88) / Math.SQRT2;
    t = rayBox(p, d, [half, half, base * 0.17]);
  } else {
    const radius = base * 0.96;
    const verts = [[radius, 0], [-0.5 * radius, (Math.sqrt(3) / 2) * radius], [-0.5 * radius, (-Math.sqrt(3) / 2) * radius]];
    t = rayPrism(p, d, verts, base * 0.17);
  }
  if (candidate.selected && candidate.layer === 'disk') {
    const ring = rayTorus([p[0], p[1], p[2] + 0.025], d, 0.17, 0.027);
    if (ring != null && (t == null || ring < t)) t = ring;
  }
  return t;
}

export function pickPole(candidates, ndc, camera) {
  const dir = rayFromNdc(ndc, camera);
  let best = null;
  let bestScore = Infinity;
  let bestT = Infinity;
  for (const candidate of candidates) {
    const t = glyphRay(camera.eye, dir, candidate);
    if (t == null) continue;
    const projected = worldToNdc(candidate.point, camera);
    const score = Math.hypot(projected[0] - ndc[0], projected[1] - ndc[1]);
    if (score < bestScore - 1e-8 || (Math.abs(score - bestScore) <= 1e-8 && t < bestT)) {
      best = candidate;
      bestScore = score;
      bestT = t;
    }
  }
  return best;
}

export function reduceStereoPointer(state, event) {
  const next = {
    selected: state.selected.slice(),
    snapshot: state.snapshot ? state.snapshot.slice() : null,
    resetCamera: false,
    down: !!state.down,
  };
  if (event.type === 'pointerdown') {
    next.down = true;
    const fresh = !next.snapshot || (event.gapMs ?? 0) > 500;
    if (fresh) next.snapshot = state.selected.slice();
  } else if (event.type === 'pointerup') {
    next.down = false;
    if (event.moved <= 5 && event.target) next.selected = event.target.slice();
  } else if (event.type === 'dblclick') {
    next.down = false;
    if (next.snapshot) next.selected = next.snapshot.slice();
    next.snapshot = null;
    next.resetCamera = true;
  } else if (event.type === 'settle') {
    if (!state.down) next.snapshot = null;
  } else if (event.type === 'cancel') {
    next.down = false;
    next.snapshot = null;
  }
  return next;
}

export function planeZoneArcs(axis, count = 180) {
  return zoneArcs2d(axis, count).map((arc) => arc.filter((xy) => xy));
}

export function fittedDistance(aspect, radius = SPHERE_RADIUS, fovDeg = 36) {
  const fitRadius = radius + 0.48;
  const vertical = (fovDeg * Math.PI) / 180;
  const horizontal = 2 * Math.atan(Math.tan(vertical / 2) * Math.max(0.2, aspect));
  return (fitRadius / Math.tan(Math.min(vertical, horizontal) / 2)) * 1.06;
}

function firstNonzero(h, k, l) {
  if (h) return h;
  if (k) return k;
  return l;
}

export function zonesUpTo(limit) {
  const zones = [];
  for (let h = -4; h <= 4; h += 1) {
    for (let k = -4; k <= 4; k += 1) {
      for (let l = -4; l <= 4; l += 1) {
        if (!h && !k && !l) continue;
        if (gcdAll([h, k, l]) !== 1) continue;
        if (firstNonzero(h, k, l) < 0) continue;
        const normSq = h * h + k * k + l * l;
        if (normSq > limit) continue;
        zones.push({ axis: [h, k, l], normSq });
      }
    }
  }
  return zones;
}

export function zoneLoop3d(axis, count = 128) {
  const { u, v } = zoneFrame(axis);
  const pts = [];
  for (let i = 0; i <= count; i += 1) {
    const t = (i / count) * Math.PI * 2;
    pts.push([
      Math.cos(t) * u[0] + Math.sin(t) * v[0],
      Math.cos(t) * u[1] + Math.sin(t) * v[1],
      Math.cos(t) * u[2] + Math.sin(t) * v[2],
    ]);
  }
  return pts;
}

// 立方晶系里两晶面的测量：法线夹角、晶面夹角（取锐角）、晶带轴 [uvw] = n1 × n2，以及同带的极点。
export function measurePair(a, b, records = []) {
  const cos = dot(a, b) / (len(a) * len(b));
  const angle = (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI;
  const c = cross(a, b);
  const axis = len(c) < 1e-8 ? null : upperPole(...c);
  const members = axis ? records.filter((record) => onZone(record.hkl, axis)) : [];
  return { angle, planeAngle: Math.min(angle, 180 - angle), axis, members };
}

function mirrorOver(p, a, b) {
  const n = cross(a, b);
  const k = (2 * dot(p, n)) / dot(n, n);
  return p.map((value, i) => Math.round(value - k * n[i]));
}

function toward(f, v) {
  return dot(f, v) < 0 ? v.map((x) => (x === 0 ? 0 : -x)) : v.slice();
}

// n 与 −n 是同一晶面、同一根晶向线，投影图上用上半球那一端；赤道上的（z = 0）不动。
export function upperEnd(v) {
  return toward([0, 0, 1], v);
}

const FCC_PLANES = [[1, 1, 1], [-1, 1, 1], [1, -1, 1], [1, 1, -1]];
const FCC_DIRS = [[1, 1, 0], [1, -1, 0], [1, 0, 1], [1, 0, -1], [0, 1, 1], [0, 1, -1]];

// fcc 拉伸轴 F 的标准三角形与初始滑移系（投影法的两次镜像）：
// 以 <100>–<110> 边为镜映 <111> 角得滑移面，以 <100>–<111> 边为镜映 <110> 角得滑移方向。
// 方向取与 F 夹角小于 90° 的那一端（F 朝它转），它总在上半球。
// 面法线取上半球那一端：外圈三角形（<100>–<110> 边在外圆上）的 <111> 镜像落在下半球，
// 换成对径点仍是同一晶面，φ、m 都按 |cos| 算，不变。
export function fccSlip(f) {
  const v = f[2] < 0 ? f.map((x) => -x) : f.slice();
  const order = [0, 1, 2].sort((i, j) => Math.abs(v[j]) - Math.abs(v[i]));
  const corner = (axes) => [0, 1, 2].map((i) => (axes.includes(i) ? (v[i] < 0 ? -1 : 1) : 0));
  const c100 = corner([order[0]]);
  const c110 = corner(order.slice(0, 2));
  const c111 = corner(order);
  const plane = upperEnd(mirrorOver(c111, c100, c110));
  const dir = toward(v, mirrorOver(c110, c100, c111));
  const unit = norm(v);
  const cosOf = (w) => Math.abs(dot(unit, norm(w)));
  const systems = [];
  for (const n of FCC_PLANES) {
    for (const d of FCC_DIRS) {
      if (dot(n, d) !== 0) continue;
      systems.push({ n, d, m: cosOf(n) * cosOf(d) });
    }
  }
  systems.sort((a, b) => b.m - a.m);
  // 拉伸时 F 沿大圆转向滑移方向，碰到 <100>–<111> 边后双滑移，停在 d + <110> 角。
  const edge = cross(c100, c111);
  const d = norm(dir);
  const step = sub(d, unit);
  const t = -dot(unit, edge) / dot(step, edge);
  const hit = Number.isFinite(t) && t >= 0 && t <= 1 ? norm(add(unit, mul(step, t))) : unit;
  // F 落在角上或边上时，几个滑移系的 m 一样大，会同时开动，镜像法给出的只是其中一个。
  const ties = systems.filter((row) => systems[0].m - row.m < 1e-6)
    .map((row) => ({ n: toward(v, row.n), d: toward(v, row.d), m: row.m }));
  const on = (w) => Math.abs(dot(unit, norm(cross(...w)))) < 1e-6;
  const where = len(cross(unit, norm(c100))) < 1e-6 ? '<100> 角'
    : len(cross(unit, norm(c110))) < 1e-6 ? '<110> 角'
      : len(cross(unit, norm(c111))) < 1e-6 ? '<111> 角'
        : on([c100, c110]) ? '<100>–<110> 边'
          : on([c100, c111]) ? '<100>–<111> 边'
            : on([c110, c111]) ? '<110>–<111> 边' : '三角形内部';
  return {
    where,
    ties,
    f: v, c100, c110, c111, plane, dir,
    phi: (Math.acos(cosOf(plane)) * 180) / Math.PI,
    lambda: (Math.acos(cosOf(dir)) * 180) / Math.PI,
    m: cosOf(plane) * cosOf(dir),
    systems,
    hit,
    end: add(dir, c110),
  };
}
