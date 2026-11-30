// 三元匀晶：液态、固态都完全互溶，只有 L、L+α、α。
// 液、固都按理想溶液：分配比 k_i = x_i(α)/x_i(L) = exp(c·(T_i − T))，T_i 是纯组元熔点。
// 于是等温截面的液相线 Σk_i·x_i = 1、固相线 Σx_i/k_i = 1 都是直线，结线从液相点 x 连到 k⊙x。
// ponytail: 理想溶液，等温线是直线。要弯的液相等温线得加相互作用项，结线改数值求解。
export const ISO_MELT_DEFAULT = Object.freeze({ A: 0.9, B: 0.66, C: 0.42 });
export const ISO_MELT = { ...ISO_MELT_DEFAULT };
const ISO_MIN = 0.2;
const ISO_MAX = 0.98;
const ISO_MIN_SPAN = 0.04;
const STEEP = 4;
const CORNERS = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const SQRT3_2 = Math.sqrt(3) / 2;
const xy2d = (w) => [w[1] + w[2] / 2, (1 - w[2]) * SQRT3_2];
const round3 = (v) => Math.round(v * 1000) / 1000;
const clampIso = (v) => Math.min(ISO_MAX, Math.max(ISO_MIN, round3(v)));

function tm() {
  return [ISO_MELT.A, ISO_MELT.B, ISO_MELT.C];
}

export function setIsoMelt(patch = {}, changedKey = null) {
  const next = { A: ISO_MELT.A, B: ISO_MELT.B, C: ISO_MELT.C };
  for (const key of ['A', 'B', 'C']) {
    if (patch[key] != null && Number.isFinite(Number(patch[key]))) {
      next[key] = clampIso(Number(patch[key]));
    }
  }
  const spanOf = () => Math.max(next.A, next.B, next.C) - Math.min(next.A, next.B, next.C);
  if (spanOf() < ISO_MIN_SPAN - 1e-9) {
    const others = ['A', 'B', 'C'].filter((k) => k !== changedKey);
    others.sort((u, v) => next[v] - next[u]);
    const hiKey = others[0];
    const loKey = others[others.length - 1];
    const maxAll = Math.max(next.A, next.B, next.C);
    const minAll = Math.min(next.A, next.B, next.C);
    const tryLo = round3(maxAll - ISO_MIN_SPAN);
    if (tryLo >= ISO_MIN - 1e-9) {
      next[loKey] = clampIso(tryLo);
    } else {
      next[hiKey] = clampIso(minAll + ISO_MIN_SPAN);
    }
  }
  ISO_MELT.A = next.A;
  ISO_MELT.B = next.B;
  ISO_MELT.C = next.C;
  return { A: ISO_MELT.A, B: ISO_MELT.B, C: ISO_MELT.C };
}

export function resetIsoMelt() {
  ISO_MELT.A = ISO_MELT_DEFAULT.A;
  ISO_MELT.B = ISO_MELT_DEFAULT.B;
  ISO_MELT.C = ISO_MELT_DEFAULT.C;
  return { A: ISO_MELT.A, B: ISO_MELT.B, C: ISO_MELT.C };
}

export function isoK(T) {
  return tm().map((t) => Math.exp(STEEP * (t - T)));
}

// 线性函数 g ≤ 0 那一侧，Sutherland–Hodgman 切一刀。重心坐标里线性函数仍是线性的。
function clip(poly, g) {
  const out = [];
  for (let i = 0; i < poly.length; i += 1) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    const gp = g(p);
    const gq = g(q);
    if (gp <= 0) out.push(p);
    if ((gp < 0 && gq > 0) || (gp > 0 && gq < 0)) {
      const u = gp / (gp - gq);
      out.push(p.map((v, k) => v + (q[k] - v) * u));
    }
  }
  return out;
}

const liquidSide = (K) => (x) => K[0] * x[0] + K[1] * x[1] + K[2] * x[2] - 1;
const solidSide = (K) => (x) => x[0] / K[0] + x[1] / K[1] + x[2] / K[2] - 1;

// 三块凸多边形。Cauchy–Schwarz 保证 L 和 α 不重叠，中间就是 L+α。
export function isoPolygons(T) {
  const K = isoK(T);
  const gl = liquidSide(K);
  const gs = solidSide(K);
  return {
    L: clip(CORNERS, gl),
    'L+α': clip(clip(CORNERS, (x) => -gl(x)), (x) => -gs(x)),
    α: clip(CORNERS, gs),
  };
}

// 过合金 w 的结线：Rachford–Rice 方程 Σ w_i(k_i−1)/(1+f(k_i−1)) = 0 对固相分数 f 单调，二分。
// 不在 L+α 里返回 null。
export function isoTie(w, T) {
  const K = isoK(T);
  const rr = (f) => w.reduce((sum, v, i) => sum + (v * (K[i] - 1)) / (1 + f * (K[i] - 1)), 0);
  if (!(rr(0) > 0 && rr(1) < 0)) return null;
  let lo = 0;
  let hi = 1;
  for (let n = 0; n < 50; n += 1) {
    const mid = (lo + hi) / 2;
    if (rr(mid) > 0) lo = mid;
    else hi = mid;
  }
  const solid = (lo + hi) / 2;
  const liquid = w.map((v, i) => v / (1 + solid * (K[i] - 1)));
  return { liquid, alpha: liquid.map((v, i) => v * K[i]), fractions: { L: 1 - solid, α: solid } };
}

// 这一温度的液相等温线段，两端在三角形边上。T 不在熔点之间时没有。
export function isoLiquidus(T) {
  const g = liquidSide(isoK(T));
  const ends = isoPolygons(T).L.filter((x) => Math.abs(g(x)) < 1e-9);
  return ends.length === 2 ? ends : [];
}

// 这一温度的固相等温线段，两端在三角形边上。T 不在熔点之间时没有。
export function isoSolidus(T) {
  const g = solidSide(isoK(T));
  const ends = isoPolygons(T)['α'].filter((x) => Math.abs(g(x)) < 1e-9);
  return ends.length === 2 ? ends : [];
}

// 等温截面上画的一组结线：液相线段上等距取点，连到对应的固相点。
export function isoTies(T, count = 9) {
  const liquidus = isoLiquidus(T);
  if (!liquidus.length) return [];
  const [p, q] = liquidus;
  const K = isoK(T);
  const ties = [];
  for (let i = 0; i < count; i += 1) {
    const u = (i + 0.5) / count;
    const l = p.map((v, k) => v + (q[k] - v) * u);
    ties.push([l, l.map((v, k) => v * K[k])]);
  }
  return ties;
}

// below(T) 在界面温度以下为正，二分找界面温度。
function crossing(below) {
  let lo = 0;
  let hi = 1;
  for (let n = 0; n < 50; n += 1) {
    const mid = (lo + hi) / 2;
    if (below(mid) > 0) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

// 液相线温度（开始凝固）和固相线温度（凝固完）。
export function isoSpan(w) {
  return {
    start: crossing((T) => liquidSide(isoK(T))(w)),
    end: crossing((T) => -solidSide(isoK(T))(w)),
  };
}

// 平衡凝固时液相、固相成分沿各自的线走，结线绕合金点转，投影成蝴蝶形。
export function isoPath(w, steps = 24) {
  const { start, end } = isoSpan(w);
  const out = [];
  for (let i = 0; i <= steps; i += 1) {
    const T = start - ((start - end) * i) / steps;
    const K = isoK(T);
    if (i === 0) out.push({ T, liquid: w.slice(), alpha: w.map((v, k) => v * K[k]) });
    else if (i === steps) out.push({ T, liquid: w.map((v, k) => v / K[k]), alpha: w.slice() });
    else {
      const tie = isoTie(w, T);
      if (tie) out.push({ T, liquid: tie.liquid, alpha: tie.alpha });
    }
  }
  return out;
}

export function isoStateAt(w, T) {
  const { start, end } = isoSpan(w);
  if (T >= start - 1e-9) {
    return { phase: 'L', T, start, end, progress: 0, liquid: w.slice(), alpha: null, fractions: { L: 1, α: 0 } };
  }
  if (T <= end + 1e-9) {
    return { phase: 'α', T, start, end, progress: 1, liquid: null, alpha: w.slice(), fractions: { L: 0, α: 1 } };
  }
  const progress = Math.min(1, Math.max(0, (start - T) / Math.max(start - end, 1e-9)));
  let tie = isoTie(w, T);
  if (!tie) {
    const K = isoK(T);
    if (progress < 0.5) {
      tie = { liquid: w.slice(), alpha: w.map((v, k) => v * K[k]), fractions: { L: 1, α: 0 } };
    } else {
      tie = { liquid: w.map((v, k) => v / K[k]), alpha: w.slice(), fractions: { L: 0, α: 1 } };
    }
  }
  return { phase: 'L+α', T, start, end, progress, liquid: tie.liquid, alpha: tie.alpha, fractions: tie.fractions };
}

function tieAngleDeg(liquid, alpha) {
  const a = xy2d(liquid);
  const b = xy2d(alpha);
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  if (Math.hypot(dx, dy) < 1e-9) return null;
  return (Math.atan2(dy, dx) * 180) / Math.PI;
}

function wrapDeltaDeg(next, prev) {
  let d = next - prev;
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  return d;
}

function dedupLoopPoints(w, pts) {
  const out = [w.slice()];
  for (const p of pts) {
    const last = out[out.length - 1];
    if (Math.hypot(p[0] - last[0], p[1] - last[1], p[2] - last[2]) > 1e-7) out.push(p.slice());
  }
  return out;
}

// 蝴蝶双翼及动态凝固演化快照：T=null 时给出完整蝴蝶，指定 T 时给出截至 T 的扫掠翼面与结线偏转角。
export function isoButterfly(w, T = null, steps = 40) {
  const { start, end } = isoSpan(w);
  const full = isoPath(w, steps);
  const state = T == null ? null : isoStateAt(w, T);
  const rawAngles = full.map((row) => tieAngleDeg(row.liquid, row.alpha));
  const unwrapped = [];
  let prevRaw = null;
  let acc = 0;
  for (let i = 0; i < rawAngles.length; i += 1) {
    const raw = rawAngles[i];
    if (raw == null) {
      unwrapped.push(prevRaw == null ? 0 : acc);
      continue;
    }
    if (prevRaw == null) acc = raw;
    else acc += wrapDeltaDeg(raw, prevRaw);
    prevRaw = raw;
    unwrapped.push(acc);
  }
  const startAngleDeg = unwrapped.length ? unwrapped[0] : 0;
  const endAngleDeg = unwrapped.length ? unwrapped[unwrapped.length - 1] : 0;
  const totalRotationDeg = endAngleDeg - startAngleDeg;

  let active = [];
  if (T == null || T <= end + 1e-9) {
    active = full.map((row) => ({ T: row.T, liquid: row.liquid.slice(), alpha: row.alpha.slice() }));
  } else if (T < start - 1e-9) {
    active = full.filter((row) => row.T > T + 1e-9).map((row) => ({ T: row.T, liquid: row.liquid.slice(), alpha: row.alpha.slice() }));
    if (state?.liquid && state?.alpha) {
      active.push({ T, liquid: state.liquid.slice(), alpha: state.alpha.slice() });
    }
  }

  let currentAngleDeg = null;
  let sweepDeg = 0;
  if (T == null || (state && state.phase === 'α')) {
    currentAngleDeg = endAngleDeg;
    sweepDeg = totalRotationDeg;
  } else if (state && state.phase === 'L') {
    currentAngleDeg = startAngleDeg;
    sweepDeg = 0;
  } else if (state?.liquid && state?.alpha) {
    const rawNow = tieAngleDeg(state.liquid, state.alpha);
    if (rawNow != null) {
      let refIdx = 0;
      for (let i = 0; i < full.length; i += 1) {
        if (full[i].T >= T - 1e-9 && rawAngles[i] != null) refIdx = i;
      }
      if (rawAngles[refIdx] != null) {
        currentAngleDeg = unwrapped[refIdx] + wrapDeltaDeg(rawNow, rawAngles[refIdx]);
        sweepDeg = currentAngleDeg - startAngleDeg;
      }
    }
  }

  const fullLiquidWing = dedupLoopPoints(w, full.map((row) => row.liquid));
  const fullSolidWing = dedupLoopPoints(w, full.map((row) => row.alpha));
  const liquidWing = active.length ? dedupLoopPoints(w, active.map((row) => row.liquid)) : [];
  const solidWing = active.length ? dedupLoopPoints(w, active.map((row) => row.alpha)) : [];

  return {
    w: w.slice(),
    start,
    end,
    full,
    active,
    state,
    liquidWing,
    solidWing,
    fullLiquidWing,
    fullSolidWing,
    startAngleDeg,
    endAngleDeg,
    totalRotationDeg,
    currentAngleDeg,
    sweepDeg,
  };
}
