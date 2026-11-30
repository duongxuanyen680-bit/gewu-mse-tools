import {
  add, cartesian, cross, cubeSection, CUBE_EDGES, CUBE_VERTS, dot, gcdAll, len, lerp, mul, sub, uniquePoints, sortLoop,
} from './geom.js';

const IDEAL_CA = Math.sqrt(8 / 3);
// 原站把六方轴比画成 1.6。课本 2.1.2 的间距公式把 c 当作已知量，不指定这个数。
export const SITE_COVER_A = 1.6;
const CUT_EPS = 1e-7;

export function integers(vals) {
  for (let d = 1; d <= 72; d++) {
    const scaled = vals.map((v) => v * d);
    if (scaled.every((v) => Math.abs(v - Math.round(v)) < 1e-6)) {
      let n = scaled.map((v) => Math.round(v));
      const g = gcdAll(n);
      return n.map((v) => v / g);
    }
  }
  throw new Error('指数需要能写成整数比');
}

export function positive(idx) {
  const i = idx.findIndex((v) => v !== 0);
  if (i >= 0 && idx[i] < 0) return idx.map((v) => -v);
  return idx.slice();
}

function parseToken(tok) {
  // 负的个位数印成数字加上横线。读的时候把上横线当负号，页面上的指数才能贴回输入框。
  let t = tok.replace('−', '-').replace('¯', '-');
  const over = t.includes('\u0305');
  t = t.replace(/\u0305/g, '');
  const m = t.match(/^([+-]?)(\d+)(?:\/(\d+))?$/);
  if (!m) throw new Error('无法解析指数');
  const n = Number(m[2]);
  const den = m[3] ? Number(m[3]) : 1;
  if (!den) throw new Error('分母不能为 0');
  if (over && m[1] === '-') throw new Error('无法解析指数');
  return (m[1] === '-' || over ? -1 : 1) * (n / den);
}

export function parseIndices(text) {
  const raw = String(text ?? '').trim();
  if (!raw) throw new Error('请输入指数');
  const body = raw.replace(/[()[\]⟨⟩<>{}]/g, ' ').replace(/−/g, '-').trim();
  let parts;
  if (/\s/.test(body)) {
    parts = body.split(/\s+/).filter(Boolean).map(parseToken);
  } else {
    parts = [];
    const s = body;
    let i = 0;
    while (i < s.length) {
      let sign = 1;
      if (s[i] === '-' || s[i] === '+') {
        sign = s[i] === '-' ? -1 : 1;
        i += 1;
      }
      if (!/[0-9]/.test(s[i] || '')) throw new Error('无法解析指数');
      const num = s[i];
      i += 1;
      let value;
      if (s[i] === '/') {
        i += 1;
        let den = '';
        while (/[0-9]/.test(s[i] || '')) {
          den += s[i];
          i += 1;
        }
        if (!den) throw new Error('无法解析指数');
        value = sign * (Number(num) / Number(den));
      } else value = sign * Number(num);
      if (s[i] === '\u0305') {
        if (sign < 0) throw new Error('无法解析指数');
        value = -Math.abs(value);
        i += 1;
      }
      parts.push(value);
    }
  }
  if (!parts.length) throw new Error('请输入指数');
  return integers(parts);
}

export function assertPlane(idx, system) {
  if (idx.every((v) => v === 0)) throw new Error('指数不能全是 0');
  if (system === 'hex' && idx.length === 4 && idx[0] + idx[1] + idx[2] !== 0) {
    throw new Error('六方晶面要满足 h + k + i = 0');
  }
  if (system === 'cubic' && idx.length !== 3) throw new Error('立方晶面用三个指数');
  if (system === 'hex' && idx.length !== 3 && idx.length !== 4) throw new Error('六方晶面用三个或四个指数');
}

export function assertDirection(idx, system) {
  if (idx.every((v) => v === 0)) throw new Error('指数不能全是 0');
  if (system === 'hex' && idx.length === 4 && idx[0] + idx[1] + idx[2] !== 0) {
    throw new Error('六方晶向要满足 u + v + t = 0');
  }
  if (system === 'cubic' && idx.length !== 3) throw new Error('立方晶向用三个指数');
  if (system === 'hex' && idx.length !== 3 && idx.length !== 4) throw new Error('六方晶向用三个或四个指数');
}

export function planeFromIntercepts(oa, ob, oc) {
  return integers([1 / oa, 1 / ob, 1 / oc]);
}

export function sectionMiller(h, k, l, n = 1) {
  return cubeSection(h, k, l, n);
}

export function plane3to4([h, k, l]) {
  const i = -(h + k);
  return [h, k, i === 0 ? 0 : i, l];
}

export function plane4to3(hkil) {
  const [h, k, i, l] = hkil;
  if (h + k + i !== 0) throw new Error('六方晶面要满足 h + k + i = 0');
  return [h, k, l];
}

export function dir3to4([U, V, W]) {
  return integers([(2 * U - V) / 3, (2 * V - U) / 3, -((2 * U - V) + (2 * V - U)) / 3, W]);
}

export function weberUVW([u, v, t, w]) {
  return [u - t, v - t, w];
}

export function dir4to3(uvtw) {
  const [u, v, t, w] = uvtw;
  if (u + v + t !== 0) throw new Error('六方晶向要满足 u + v + t = 0');
  return integers(weberUVW([u, v, t, w]));
}

export function cubicD(hkl, a = 1) {
  const [h, k, l] = hkl;
  return a / Math.hypot(h, k, l);
}

export function hexVectors(a = 1, coverA = IDEAL_CA) {
  const c = a * coverA;
  return [[a, 0, 0], [-a / 2, (a * Math.sqrt(3)) / 2, 0], [0, 0, c]];
}

export function hexD(indices, a = 1, coverA = IDEAL_CA) {
  const [h, k, , l] = indices.length === 4 ? indices : plane3to4(indices);
  const c = a * coverA;
  const inv = (4 / 3) * (h * h + h * k + k * k) / (a * a) + (l * l) / (c * c);
  return 1 / Math.sqrt(inv);
}

export function cubicLength(uvw, a = 1) {
  const [u, v, w] = positive(integers(uvw));
  return a * Math.hypot(u, v, w);
}

export function hexLength(indices, a = 1, coverA = IDEAL_CA) {
  const three = indices.length === 4 ? dir4to3(indices) : integers(indices);
  const [U, V, W] = positive(three);
  const c = a * coverA;
  return Math.sqrt(a * a * (U * U + V * V - U * V) + c * c * W * W);
}

export function zoneAxis(hkl1, hkl2) {
  return integers(cross(hkl1, hkl2));
}

export function samePlane(a, b) {
  const A = positive(integers(a));
  const B = positive(integers(b));
  return A.every((v, i) => v === B[i]);
}

export function sameDirection(a, b) {
  const A = integers(a);
  const B = integers(b);
  const i = A.findIndex((v) => v !== 0);
  if (i < 0 || B[i] === 0 || Math.sign(A[i]) !== Math.sign(B[i])) return false;
  const P = positive(A);
  const Q = positive(B);
  return P.every((v, k) => v === Q[k]);
}

export function randomIndices(rand = Math.random) {
  for (let n = 0; n < 80; n++) {
    const v = [0, 1, 2].map(() => Math.floor(rand() * 7) - 3);
    const span = v.reduce((s, x) => s + Math.abs(x), 0);
    if (span > 0 && span <= 6) return v;
  }
  return [1, 0, 0];
}

export function axisIntercepts(hkl) {
  return hkl.map((v) => (Math.abs(v) < CUT_EPS ? Infinity : 1 / v));
}

export function cellPoint(cell, frac) {
  return fracToPos(cell, frac);
}

export function fracInCell(cell, frac) {
  const eps = 1e-4;
  if (cell.kind !== 'hex') {
    for (let i = 0; i < 3; i++) {
      if (frac[i] < -eps || frac[i] > 1 + eps) return false;
    }
    return true;
  }
  const [u, v, w] = frac;
  if (w < -eps || w > 1 + eps) return false;
  return Math.max(Math.abs(u), Math.abs(v), Math.abs(u - v)) <= 1 + eps;
}

function fracToPos(cell, frac) {
  return cartesian(sub(frac, cell.centerFrac), cell.basis);
}

export function cellOf(system, a = 1, coverA = SITE_COVER_A) {
  if (system === 'hex') return hexCell(a, coverA);
  return cubicCell(a);
}

function cubicCell(a) {
  const basis = [[a, 0, 0], [0, a, 0], [0, 0, a]];
  const centerFrac = [0.5, 0.5, 0.5];
  const draft = { basis, centerFrac };
  return {
    kind: 'cubic',
    basis,
    centerFrac,
    vertices: CUBE_VERTS.map((frac) => ({ frac, pos: fracToPos(draft, frac) })),
    edges: CUBE_EDGES,
    faces: [
      [0, 1, 2, 3], [4, 5, 6, 7],
      [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7],
    ],
    coverA: 1,
  };
}

function hexCell(a, coverA) {
  const basis = hexVectors(a, coverA);
  const centerFrac = [0, 0, 0.5];
  const ring = [[1, 0], [1, 1], [0, 1], [-1, 0], [-1, -1], [0, -1]];
  const fracs = [...ring.map(([x, y]) => [x, y, 0]), ...ring.map(([x, y]) => [x, y, 1])];
  const draft = { basis, centerFrac };
  const edges = [];
  const faces = [[0, 1, 2, 3, 4, 5], [6, 7, 8, 9, 10, 11]];
  for (let i = 0; i < 6; i++) {
    edges.push([i, (i + 1) % 6], [i + 6, ((i + 1) % 6) + 6], [i, i + 6]);
    faces.push([i, (i + 1) % 6, ((i + 1) % 6) + 6, i + 6]);
  }
  return {
    kind: 'hex',
    basis,
    centerFrac,
    vertices: fracs.map((frac) => ({ frac, pos: fracToPos(draft, frac) })),
    edges,
    faces,
    coverA,
  };
}

function miller(hkl, frac) {
  return hkl[0] * frac[0] + hkl[1] * frac[1] + hkl[2] * frac[2];
}

function planeNormal(cell, hkl) {
  const [a, b, c] = cell.basis;
  const volume = dot(a, cross(b, c)) || 1;
  const recip = [mul(cross(b, c), 1 / volume), mul(cross(c, a), 1 / volume), mul(cross(a, b), 1 / volume)];
  return add(add(mul(recip[0], hkl[0]), mul(recip[1], hkl[1])), mul(recip[2], hkl[2]));
}

function polygonArea(points) {
  if (points.length < 3) return 0;
  let area = 0;
  for (let i = 1; i < points.length - 1; i++) {
    area += len(cross(sub(points[i], points[0]), sub(points[i + 1], points[0]))) / 2;
  }
  return area;
}

export function planeCut(cell, hkl, layer) {
  const pts = [];
  for (const [i, j] of cell.edges) {
    const a = cell.vertices[i];
    const b = cell.vertices[j];
    const s0 = miller(hkl, a.frac) - layer;
    const s1 = miller(hkl, b.frac) - layer;
    if (Math.abs(s0) < CUT_EPS && Math.abs(s1) < CUT_EPS) pts.push(a.pos, b.pos);
    else if (Math.abs(s0) < CUT_EPS) pts.push(a.pos);
    else if (Math.abs(s1) < CUT_EPS) pts.push(b.pos);
    else if (s0 * s1 < 0) pts.push(lerp(a.pos, b.pos, s0 / (s0 - s1)));
  }
  const uniq = uniquePoints(pts, 1e-5);
  if (uniq.length < 3) return { points: uniq, area: 0 };
  const points = sortLoop(uniq, planeNormal(cell, hkl));
  return { points, area: polygonArea(points) };
}

// 立方晶胞只占正向卦限，负指数把原点移到对侧顶点。六棱柱基面以 O 为中心，a₁、a₂、a₃ 两侧都在晶胞内，
// 只有 l < 0 时把原点移到顶面中心。
export function interceptPlane(indices, system = indices.length === 4 ? 'hex' : 'cubic') {
  const raw = indices.length === 4 ? plane4to3(indices) : indices;
  const idx = integers(raw);
  const origin = [0, 0, 0];
  for (let i = system === 'hex' ? 2 : 0; i < 3; i++) if (idx[i] < 0) origin[i] = 1;
  return {
    idx,
    origin,
    level: 1 + miller(idx, origin),
    shifted: origin.some((v) => v !== 0),
  };
}

export function formatIntercept(value) {
  if (!Number.isFinite(value)) return '∞';
  const sign = value < 0 ? '−' : '';
  const abs = Math.abs(value);
  const whole = Math.round(abs);
  if (Math.abs(abs - whole) < 1e-6) return sign + String(whole);
  for (let den = 2; den <= 12; den++) {
    const num = Math.round(abs * den);
    if (Math.abs(abs * den - num) < 1e-4) {
      let a = num;
      let b = den;
      while (b) {
        const t = a % b;
        a = b;
        b = t;
      }
      return `${sign}${num / a}/${den / a}`;
    }
  }
  return sign + formatMeasure(abs);
}

export function directionFacts(system, indices, coverA = SITE_COVER_A) {
  const uvw = system === 'hex' && indices.length === 4 ? dir4to3(indices) : integers(indices);
  const length = system === 'hex' ? hexLength(uvw, 1, coverA) : cubicLength(uvw);
  return { uvw, length };
}

export function bestLayer(cell, hkl) {
  const plane = interceptPlane(hkl, cell.kind);
  const cut = planeCut(cell, plane.idx, plane.level);
  return { layer: plane.level, area: cut.area };
}

function project2(point, axis) {
  if (axis === 0) return [point[1], point[2]];
  if (axis === 1) return [point[0], point[2]];
  return [point[0], point[1]];
}

function pointInPoly(point, polygon, normal) {
  const abs = normal.map((v) => Math.abs(v));
  const axis = abs[0] >= abs[1] && abs[0] >= abs[2] ? 0 : abs[1] >= abs[2] ? 1 : 2;
  const p = project2(point, axis);
  const poly = polygon.map((q) => project2(q, axis));
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i++) {
    const a = poly[i];
    const b = poly[j];
    const onEdge = Math.abs((p[1] - a[1]) * (b[0] - a[0]) - (p[0] - a[0]) * (b[1] - a[1])) < 1e-5
      && p[0] <= Math.max(a[0], b[0]) + 1e-5 && p[0] >= Math.min(a[0], b[0]) - 1e-5
      && p[1] <= Math.max(a[1], b[1]) + 1e-5 && p[1] >= Math.min(a[1], b[1]) - 1e-5;
    if (onEdge) return true;
    if ((a[1] > p[1]) !== (b[1] > p[1])) {
      const x = ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0];
      if (p[0] < x + 1e-5) inside = !inside;
    }
  }
  return inside;
}

function rayExit(cell, origin, direction) {
  let best = null;
  for (const face of cell.faces) {
    const pts = face.map((i) => cell.vertices[i].pos);
    const normal = cross(sub(pts[1], pts[0]), sub(pts[2], pts[0]));
    const denom = dot(normal, direction);
    if (Math.abs(denom) < 1e-8) continue;
    const t = dot(normal, sub(pts[0], origin)) / denom;
    if (t < 1e-5) continue;
    const point = add(origin, mul(direction, t));
    if (!pointInPoly(point, pts, normal)) continue;
    if (!best || t > best.t) best = { point, t };
  }
  return best;
}

export function placeDirection(cell, uvw) {
  if (cell.kind === 'cubic') {
    const startFrac = [0, 0, 0];
    for (let i = 0; i < 3; i++) if (uvw[i] < -CUT_EPS) startFrac[i] = 1;
    let scale = Infinity;
    for (let i = 0; i < 3; i++) {
      const c = uvw[i];
      if (c > CUT_EPS) scale = Math.min(scale, (1 - startFrac[i]) / c);
      else if (c < -CUT_EPS) scale = Math.min(scale, (0 - startFrac[i]) / c);
    }
    if (!Number.isFinite(scale) || scale < CUT_EPS) return null;
    const endFrac = startFrac.map((s, i) => s + uvw[i] * scale);
    const start = fracToPos(cell, startFrac);
    const end = fracToPos(cell, endFrac);
    return {
      start, end, startFrac, endFrac, t: scale,
      translated: startFrac.some((v) => Math.abs(v) > CUT_EPS),
      length: len(sub(end, start)),
    };
  }
  const startFrac = [0, 0, uvw[2] < -CUT_EPS ? 1 : 0];
  const start = fracToPos(cell, startFrac);
  const hit = rayExit(cell, start, cartesian(uvw, cell.basis));
  if (!hit) return null;
  const endFrac = startFrac.map((s, i) => s + uvw[i] * hit.t);
  return {
    start,
    end: hit.point,
    startFrac,
    endFrac,
    t: hit.t,
    translated: startFrac.some((v) => Math.abs(v) > CUT_EPS),
    length: len(sub(hit.point, start)),
  };
}

export function directionGuides(cell, placed, uvw) {
  const lines = [];
  const marks = [];
  for (let i = 0; i < 3; i++) {
    const component = uvw[i] * placed.t;
    if (Math.abs(component) < CUT_EPS) continue;
    const foot = add(placed.start, mul(cell.basis[i], component));
    lines.push([placed.end.slice(), foot]);
    marks.push(foot);
  }
  return { lines, marks };
}

export function basalLines(cell) {
  if (cell.kind === 'cubic') {
    const lines = [];
    const z = -0.5 * (cell.basis[2][2] || 1);
    const h = 0.5 * (cell.basis[0][0] || 1);
    for (let i = 0; i <= 4; i++) {
      const t = -h + (2 * h * i) / 4;
      lines.push([[-h, t, z], [h, t, z]], [[t, -h, z], [t, h, z]]);
    }
    return lines;
  }
  const z = cell.vertices[0].pos[2];
  return cell.vertices.slice(0, 6).map((v) => [[0, 0, z], [v.pos[0], v.pos[1], z]]);
}

export function formatMeasure(value) {
  if (!Number.isFinite(value)) return '-';
  const fixed = Math.abs(value) >= 10 ? value.toFixed(2) : value.toFixed(3);
  return fixed.replace(/\.?0+$/, '');
}

export function trainingPool(system, kind) {
  const limit = 3;
  const out = [];
  const seen = new Set();
  const push = (values) => {
    let reduced = integers(values);
    if (kind === 'plane') reduced = positive(reduced);
    const key = reduced.join(',');
    if (seen.has(key)) return;
    seen.add(key);
    out.push(reduced);
  };
  if (system === 'cubic') {
    for (let x = -limit; x <= limit; x++) {
      for (let y = -limit; y <= limit; y++) {
        for (let z = -limit; z <= limit; z++) {
          const values = [x, y, z];
          if (values.every((v) => v === 0)) continue;
          if (values.reduce((s, v) => s + Math.abs(v), 0) > 7) continue;
          push(values);
        }
      }
    }
    return out;
  }
  for (let h = -limit; h <= limit; h++) {
    for (let k = -limit; k <= limit; k++) {
      const i = -(h + k);
      if (Math.abs(i) > limit) continue;
      for (let l = -limit; l <= limit; l++) {
        const values = [h, k, i, l];
        if (values.every((v) => v === 0)) continue;
        if (values.reduce((s, v) => s + Math.abs(v), 0) > 9) continue;
        if (kind === 'direction') {
          const [u, v, t, w] = values;
          const span = [u - t, v - t, (u - t) - (v - t), w];
          if (Math.max(...span.map((n) => Math.abs(n))) > limit) continue;
        }
        push(values);
      }
    }
  }
  return out;
}

export function gradeCrystal(system, kind, secret, guess) {
  const three = (idx) => {
    if (system !== 'hex') return idx;
    if (kind === 'plane') return idx.length === 4 ? plane4to3(idx) : idx;
    return idx.length === 4 ? dir4to3(idx) : idx;
  };
  return kind === 'plane' ? samePlane(three(secret), three(guess)) : sameDirection(three(secret), three(guess));
}

export function directionEnds(uvw) {
  const start = [0, 0, 0];
  const end = uvw.map((v) => v);
  for (let i = 0; i < 3; i++) {
    if (end[i] < 0) {
      start[i] = -end[i];
      end[i] = 0;
    }
  }
  return { start, end };
}

export function drawPlane(indices, system, a = 1, coverA = SITE_COVER_A) {
  const cell = cellOf(system, a, coverA);
  const plane = interceptPlane(indices, system);
  return planeCut(cell, plane.idx, plane.level).points;
}

export function drawDirection(indices, system, a = 1, coverA = SITE_COVER_A) {
  const uvw = system === 'hex'
    ? (indices.length === 4 ? dir4to3(indices) : integers(indices))
    : integers(indices);
  const cell = cellOf(system, a, coverA);
  const placed = placeDirection(cell, uvw);
  return {
    start: placed.start,
    end: placed.end,
    uvw,
    length: placed.length,
    startFrac: placed.startFrac,
    translated: placed.translated,
  };
}

export function formatIndexPart(n) {
  const whole = Math.round(n);
  if (Math.abs(n - whole) > 1e-6 || whole <= -10 || whole >= 10) return String(Math.round(n * 1000) / 1000);
  if (whole < 0) return `${-whole}\u0305`;
  return String(whole);
}

export function formatMiller(idx, kind) {
  const body = idx.map(formatIndexPart).join(' ');
  return kind === 'direction' ? `[${body}]` : `(${body})`;
}

export function onZone(hkl, axis) {
  return Math.abs(dot(hkl, axis)) < 1e-8;
}

export const idealCoverA = IDEAL_CA;
export { len };
