export const EPS = 1e-8;

export function add(a, b) {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}
export function sub(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}
export function mul(a, s) {
  return [a[0] * s, a[1] * s, a[2] * s];
}
export function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
export function cross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}
export function len(a) {
  return Math.hypot(a[0], a[1], a[2]);
}
export function norm(a) {
  const L = len(a) || 1;
  return mul(a, 1 / L);
}
export function lerp(a, b, t) {
  return add(a, mul(sub(b, a), t));
}

export function gcd(a, b) {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x;
}

export function gcdAll(xs) {
  return xs.reduce((g, x) => gcd(g, x), 0) || 1;
}

export function wrap01(x) {
  let v = ((x % 1) + 1) % 1;
  if (v > 1 - 1e-9) v = 0;
  return v;
}

export function near(a, b, eps = 1e-6) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], (a[2] ?? 0) - (b[2] ?? 0)) < eps;
}

export function uniquePoints(pts, eps = 1e-6) {
  const out = [];
  for (const p of pts) {
    if (!out.some((q) => near(p, q, eps))) out.push(p);
  }
  return out;
}

export function centroid(pts) {
  const s = pts.reduce((a, p) => add(a, p), [0, 0, 0]);
  return mul(s, 1 / pts.length);
}

export function sortLoop(pts, normal) {
  if (pts.length <= 2) return pts.slice();
  const c = centroid(pts);
  const n = norm(normal);
  let t = Math.abs(n[2]) < 0.9 ? cross(n, [0, 0, 1]) : cross(n, [0, 1, 0]);
  t = norm(t);
  const b = cross(n, t);
  return pts
    .map((p) => {
      const d = sub(p, c);
      return { p, a: Math.atan2(dot(d, b), dot(d, t)) };
    })
    .sort((u, v) => u.a - v.a)
    .map((u) => u.p);
}

export const CUBE_VERTS = [
  [0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0],
  [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1],
];

export const CUBE_EDGES = [
  [0, 1], [1, 2], [2, 3], [3, 0],
  [4, 5], [5, 6], [6, 7], [7, 4],
  [0, 4], [1, 5], [2, 6], [3, 7],
];

/** Intersect the unit cube with ax+by+cz = d. Returns a CCW loop, or []. */
export function cubeSection(a, b, c, d) {
  const n = [a, b, c];
  const pts = [];
  for (const [i, j] of CUBE_EDGES) {
    const p = CUBE_VERTS[i];
    const q = CUBE_VERTS[j];
    const dp = a * p[0] + b * p[1] + c * p[2] - d;
    const dq = a * q[0] + b * q[1] + c * q[2] - d;
    if (Math.abs(dp) <= 1e-9 && Math.abs(dq) <= 1e-9) {
      pts.push(p, q);
    } else if (Math.abs(dp) <= 1e-9) pts.push(p);
    else if (Math.abs(dq) <= 1e-9) pts.push(q);
    else if (dp * dq < 0) pts.push(lerp(p, q, dp / (dp - dq)));
  }
  const uniq = uniquePoints(pts, 1e-6);
  if (uniq.length < 3) return uniq;
  return sortLoop(uniq, n);
}

function hull2(points) {
  const pts = uniquePoints(points.map((p) => [p[0], p[1], 0]), 1e-7)
    .map((p) => ({ x: p[0], y: p[1] }))
    .sort((a, b) => a.x - b.x || a.y - b.y);
  if (pts.length <= 2) return pts.map((p) => [p.x, p.y]);
  const cr = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower = [];
  for (const p of pts) {
    while (lower.length >= 2 && cr(lower[lower.length - 2], lower[lower.length - 1], p) <= 1e-12) lower.pop();
    lower.push(p);
  }
  const upper = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    while (upper.length >= 2 && cr(upper[upper.length - 2], upper[upper.length - 1], p) <= 1e-12) upper.pop();
    upper.push(p);
  }
  upper.pop();
  lower.pop();
  return lower.concat(upper).map((p) => [p.x, p.y]);
}

/**
 * Section of the convex hull of `points` by the plane n·(x - origin) = 0.
 * Returns 3D points around the cut, or null when the hull misses the plane.
 */
export function convexSection(points, origin, normal) {
  const n = norm(normal);
  const dist = points.map((p) => dot(sub(p, origin), n));
  const on = (d) => Math.abs(d) <= 1e-8;
  if (dist.every(on)) {
    let t = Math.abs(n[2]) < 0.9 ? cross(n, [0, 0, 1]) : cross(n, [0, 1, 0]);
    t = norm(t);
    const b = cross(n, t);
    const flat = points.map((p) => [dot(sub(p, origin), t), dot(sub(p, origin), b)]);
    const h = hull2(flat);
    if (h.length < 3) return null;
    return h.map(([u, v]) => add(origin, add(mul(t, u), mul(b, v))));
  }
  if (dist.every((d) => d > 1e-8) || dist.every((d) => d < -1e-8)) return null;

  const faces = [];
  const m = points.length;
  for (let i = 0; i < m; i++) {
    for (let j = i + 1; j < m; j++) {
      for (let k = j + 1; k < m; k++) {
        const nrm = cross(sub(points[j], points[i]), sub(points[k], points[i]));
        if (len(nrm) < 1e-10) continue;
        let side = 0;
        let ok = true;
        for (let t = 0; t < m; t++) {
          if (t === i || t === j || t === k) continue;
          const s = dot(sub(points[t], points[i]), nrm);
          if (Math.abs(s) <= 1e-8) continue;
          const sign = s > 0 ? 1 : -1;
          if (side === 0) side = sign;
          else if (sign !== side) {
            ok = false;
            break;
          }
        }
        if (ok && side !== 0) faces.push([i, j, k]);
      }
    }
  }
  const edgeKey = new Set();
  const hits = [];
  for (const [i, j, k] of faces) {
    for (const [a, b] of [[i, j], [j, k], [k, i]]) {
      const key = a < b ? `${a}-${b}` : `${b}-${a}`;
      if (edgeKey.has(key)) continue;
      edgeKey.add(key);
      const da = dist[a];
      const db = dist[b];
      if (on(da) && on(db)) {
        hits.push(points[a], points[b]);
      } else if (on(da)) hits.push(points[a]);
      else if (on(db)) hits.push(points[b]);
      else if (da * db < 0) hits.push(lerp(points[a], points[b], da / (da - db)));
    }
  }
  const uniq = uniquePoints(hits, 1e-6);
  if (uniq.length < 3) return null;
  return sortLoop(uniq, n);
}

export function minImageDelta(a, b) {
  return [0, 1, 2].map((i) => {
    let d = b[i] - a[i];
    d -= Math.round(d);
    return d;
  });
}

export function cartesian(frac, vectors) {
  return [0, 1, 2].map((i) => frac[0] * vectors[0][i] + frac[1] * vectors[1][i] + frac[2] * vectors[2][i]);
}

export function cellVolume(vectors) {
  return Math.abs(dot(vectors[0], cross(vectors[1], vectors[2])));
}

/** Minimum distance from fractional point `p` to a basis atom, periodic. */
export function nearestAtomDistance(p, basis, vectors) {
  let best = Infinity;
  for (const b of basis) {
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) {
        for (let k = -1; k <= 1; k++) {
          const f = [b[0] + i - p[0], b[1] + j - p[1], b[2] + k - p[2]];
          const d = len(cartesian(f, vectors));
          if (d > 1e-8 && d < best) best = d;
        }
      }
    }
  }
  return best;
}

export function solve3(columns, b) {
  const A = [
    [columns[0][0], columns[1][0], columns[2][0]],
    [columns[0][1], columns[1][1], columns[2][1]],
    [columns[0][2], columns[1][2], columns[2][2]],
  ];
  const det = (m) =>
    m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) -
    m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) +
    m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
  const D = det(A);
  const col = (c) => {
    const M = A.map((row) => row.slice());
    for (let r = 0; r < 3; r++) M[r][c] = b[r];
    return det(M) / D;
  };
  return [col(0), col(1), col(2)];
}
