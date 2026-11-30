import * as site from './ternary.js';

// Fixed before the audit: fractions/composition are unitless; 1e-6 allows roundoff,
// not a visible composition error. Area is divided by the whole triangle's area.
// Geometry uses 1e-9 of a composition edge; temperatures use 1e-8 of the full range.
export const TOLERANCES = Object.freeze({
  fraction: 1e-6, composition: 1e-6, area: 1e-6,
  geometry: 1e-9, temperature: 1e-8, zero: 1e-12,
});
const E = TOLERANCES.geometry;
// One 0.01 lattice cell / 10: probe either side of a zero-width trajectory
// without changing the audited lattice or any acceptance tolerance.
export const COOLING_PROBE_DELTA = 1e-3;
// The public section is 460 px wide; only a <= 1 px endpoint closure is diagnostic.
export const ENDCAP_WIDTH = 1 / 460;
export const NEAR_H_MIN_SPAN = 0.1;
export const NEAR_H_MAX_SLOPE = 0.05;
const CORNERS = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const PHASE_CORNER = { α: CORNERS[0], β: CORNERS[1], γ: CORNERS[2] };
const apiOf = (opts) => ({ ...site, ...opts.api });
const xy = (w) => [w[1], w[2]]; // Any affine composition chart preserves intersections.
const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const distance = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
const between = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const phases = (row) => row.phases || String(row.name).split(/[+→]/).filter(Boolean);
const reaction = (row) => row.kind === '四相平面' || String(row.name).includes('→');
const fourPhaseReaction = (row) => row.kind === '四相平面'
  || (String(row.name).includes('→') && new Set(phases(row)).size === 4);
const issue = (check, model, code, where, detail) => ({ check, model: model.id, where, detail, code });

function statistics(opts, check) {
  const all = opts.stats || (opts.stats = {});
  return all[check] || (all[check] = { limitations: [] });
}
function count(stats, key, n = 1) { stats[key] = (stats[key] || 0) + n; }
function limit(stats, text) { if (!stats.limitations.includes(text)) stats.limitations.push(text); }

function grid(step) {
  const n = Math.round(1 / step);
  if (!(step > 0 && step <= 1) || Math.abs(n * step - 1) > 1e-9) {
    throw new RangeError('网格步长必须为 1/n，且 0 < step ≤ 1');
  }
  const points = [];
  for (let a = 0; a <= n; a += 1) {
    for (let b = 0; a + b <= n; b += 1) points.push([a / n, b / n, (n - a - b) / n]);
  }
  return points;
}

function onSegment(p, a, b) {
  const len = distance(a, b);
  if (len <= E) return distance(p, a) <= E;
  return Math.abs(cross(a, b, p)) <= E * len
    && p.every((v, i) => v >= Math.min(a[i], b[i]) - E && v <= Math.max(a[i], b[i]) + E);
}
function inside2(p, poly, boundary = true) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const a = poly[j];
    const b = poly[i];
    if (onSegment(p, a, b)) return boundary;
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < a[0] + (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1])) inside = !inside;
  }
  return inside;
}
const inside = (w, poly, boundary = true) => inside2(xy(w), poly.map(xy), boundary);
function signedArea(poly) {
  return poly.reduce((sum, p, i) => {
    const q = poly[(i + 1) % poly.length];
    return sum + p[0] * q[1] - q[0] * p[1];
  }, 0) / 2;
}
function properCross(a, b, c, d) {
  const ab = distance(a, b);
  const cd = distance(c, d);
  if (ab <= E || cd <= E) return false;
  const x = [cross(a, b, c), cross(a, b, d)];
  const y = [cross(c, d, a), cross(c, d, b)];
  return x[0] * x[1] < 0 && y[0] * y[1] < 0
    && x.every((v) => Math.abs(v) > E * ab) && y.every((v) => Math.abs(v) > E * cd);
}
function sharedLength(a, b, c, d) {
  const len = distance(a, b);
  if (len <= E || Math.abs(cross(a, b, c)) > E * len || Math.abs(cross(a, b, d)) > E * len) return 0;
  const axis = Math.abs(b[0] - a[0]) >= Math.abs(b[1] - a[1]) ? 0 : 1;
  const overlap = Math.min(Math.max(a[axis], b[axis]), Math.max(c[axis], d[axis]))
    - Math.max(Math.min(a[axis], b[axis]), Math.min(c[axis], d[axis]));
  return overlap > E ? overlap * len / Math.abs(b[axis] - a[axis]) : 0;
}

// Independent polygon geometry, including concave outlines: no copied site internals.
function triangles(poly) {
  let ring = poly.map(xy).filter((p, i, all) => !i || distance(p, all[i - 1]) > E);
  if (ring.length > 1 && distance(ring[0], ring.at(-1)) <= E) ring.pop();
  let changed = true;
  while (changed && ring.length > 3) {
    changed = false;
    for (let i = 0; i < ring.length; i += 1) {
      const a = ring[(i + ring.length - 1) % ring.length];
      const c = ring[(i + 1) % ring.length];
      if (onSegment(ring[i], a, c)) { ring.splice(i, 1); changed = true; break; }
    }
  }
  if (Math.abs(signedArea(ring)) <= E * E) return [];
  if (signedArea(ring) < 0) ring.reverse();
  const out = [];
  while (ring.length > 3) {
    let found = false;
    for (let i = 0; i < ring.length; i += 1) {
      const n = ring.length;
      const ids = [(i + n - 1) % n, i, (i + 1) % n];
      const tri = ids.map((id) => ring[id]);
      if (cross(...tri) <= E * E) continue;
      if (ring.some((p, j) => !ids.includes(j) && inside2(p, tri, true))) continue;
      out.push(tri);
      ring.splice(i, 1);
      found = true;
      break;
    }
    if (!found) return null;
  }
  if (ring.length === 3) out.push(ring);
  return out;
}
function clip(subject, cutter) {
  let result = subject;
  for (let i = 0; i < cutter.length && result.length; i += 1) {
    const a = cutter[i];
    const b = cutter[(i + 1) % cutter.length];
    const input = result;
    result = [];
    for (let j = 0; j < input.length; j += 1) {
      const p = input[j];
      const q = input[(j + 1) % input.length];
      const cp = cross(a, b, p);
      const cq = cross(a, b, q);
      if (cp >= -1e-14) result.push(p);
      if ((cp >= -1e-14) !== (cq >= -1e-14)) result.push(between(p, q, cp / (cp - cq)));
    }
  }
  return result;
}
function intersectionArea(a, b, planes = []) {
  let area = 0;
  for (const ta of a) for (const tb of b) {
    const poly = clip(ta, tb);
    area += Math.abs(signedArea(poly));
    for (const plane of planes) for (const tp of plane) area -= Math.abs(signedArea(clip(poly, tp)));
  }
  return Math.max(0, area) * 2; // Affine chart whole triangle has area 1/2.
}

function invariantEvents(model, api) {
  const events = [];
  const add = (T, source, edge = null, reactionPhases = null) => {
    if (!Number.isFinite(T) || T < 0 || T > 1) return;
    if (edge != null && !reactionPhases) {
      reactionPhases = ['L', ...CORNERS.filter((_, i) => i !== edge).flatMap(w => api.regionAt(model, w, 0)?.phases || [])];
    }
    if (!events.some((r) => Math.abs(r.T - T) <= TOLERANCES.temperature && r.edge === edge)) events.push({ T, source, edge, ...(reactionPhases ? { phases: [...new Set(reactionPhases)] } : {}) });
  };
  if (Number.isFinite(model.te)) add(model.te, 'model.te');
  for (const row of model.regions || []) {
    if (reaction(row) && row.exact && row.range?.[0] === row.range?.[1]) add(row.range[0], 'exact reaction');
  }
  const spec = api.temperatureSpec?.(model.id);
  for (const edge of Object.values(spec?.edges || {})) {
    const axis = edge.e?.findIndex((v) => Math.abs(v) <= E);
    if (axis >= 0) add(edge.t, 'temperatureSpec.edges', axis);
  }
  for (const line of model.lines || []) {
    if (new Set(String(line.reaction || '').split(/[+→]/).filter(Boolean)).size < 3) continue;
    for (const [w, T] of [[line.from, line.zFrom], [line.to, line.zTo]]) {
      const axis = w?.findIndex((v) => Math.abs(v) <= E);
      if (axis >= 0 && w.filter((v) => v > E).length === 2) add(T, 'binary three-phase line endpoint', axis, String(line.reaction).split(/[+→]/).filter(Boolean));
    }
  }
  // A binary three-phase horizontal has three distinct co-temperature marks on one edge.
  // A lone feature temperature (e.g. a pure-component melting point) is not evidence.
  const marks = api.featureMarks?.(model)?.points || [];
  for (const mark of marks) for (let axis = 0; axis < 3; axis += 1) {
    if (Math.abs(mark.w?.[axis] ?? 1) > E) continue;
    const same = marks.filter((p) => Math.abs(p.t - mark.t) <= TOLERANCES.temperature && Math.abs(p.w?.[axis] ?? 1) <= E);
    const distinct = new Set(same.map((p) => p.w.map((v) => v.toFixed(9)).join(',')));
    if (distinct.size >= 3) add(mark.t, 'three co-temperature binary marks', axis);
  }
  return events;
}
function temperatures(model, opts, api) {
  if (opts.temperatures) return [...new Set(opts.temperatures)].sort((a, b) => a - b);
  const n = Math.round(1 / (opts.temperatureStep ?? 0.05));
  if (n < 1 || Math.abs(n * (opts.temperatureStep ?? 0.05) - 1) > 1e-9) throw new RangeError('temperatureStep 必须为 1/n');
  const all = Array.from({ length: n + 1 }, (_, i) => i / n);
  for (const { T } of invariantEvents(model, api)) for (const d of [-1e-4, 0, 1e-4]) {
    if (T + d >= 0 && T + d <= 1) all.push(T + d);
  }
  return [...new Set(all.map((T) => Number(T.toFixed(10))))].sort((a, b) => a - b);
}

// The public amounts contract uses radial L+solid ties anchored at A/B/C. Obtain
// the containing chord by intersecting a full line and testing its intervals.
// This is conditional geometry, not an independent thermodynamic tie-field oracle.
// 模型自己给结线时（匀晶、有限互溶 amounts 的 tie 是 [液, 固]）用它；否则按径向约定。
function liquidTie(api, model, row, w, T) {
  const given = api.amounts?.(model, w, T)?.tie;
  if (!given) return radialTie(row, w);
  return { ends: [given[1], given[0]], solid: phases(row).find((p) => p !== 'L') };
}

function radialTie(row, w) {
  const solid = phases(row).find((p) => p !== 'L');
  const anchor = PHASE_CORNER[solid];
  if (!anchor || !phases(row).includes('L')) return null;
  const a = xy(anchor);
  const p = xy(w);
  const d = p.map((v, i) => v - a[i]);
  if (Math.hypot(...d) <= E) return null;
  const cuts = [0];
  const poly = row.polygon.map(xy);
  for (let i = 0; i < poly.length; i += 1) {
    const b = poly[i];
    const c = poly[(i + 1) % poly.length];
    const edge = c.map((v, k) => v - b[k]);
    const den = d[0] * edge[1] - d[1] * edge[0];
    if (Math.abs(den) <= 1e-14) continue;
    const delta = b.map((v, k) => v - a[k]);
    const t = (delta[0] * edge[1] - delta[1] * edge[0]) / den;
    const u = (delta[0] * d[1] - delta[1] * d[0]) / den;
    if (u >= -E && u <= 1 + E && t >= -E) cuts.push(Math.max(0, t));
  }
  const sorted = [...new Set(cuts.map((t) => Number(t.toFixed(12))))].sort((u, v) => u - v);
  for (let i = 0; i + 1 < sorted.length; i += 1) {
    const lo = sorted[i];
    const hi = sorted[i + 1];
    if (lo > 1 + E || hi < 1 - E || hi - lo <= E) continue;
    if (!inside2(a.map((v, k) => v + d[k] * (lo + hi) / 2), poly, false)) continue;
    return { solid, ends: [between(anchor, w, lo), between(anchor, w, hi)] };
  }
  return null;
}

// Intersect the full line through w; keep the connected chord containing w.
function chord(row, w, theta) {
  const p = xy(w), d = [Math.cos(theta), Math.sin(theta)], hits = [];
  const ring = row.polygon.map(xy);
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    const v = [b[0] - a[0], b[1] - a[1]], q = [a[0] - p[0], a[1] - p[1]];
    const den = d[0] * v[1] - d[1] * v[0];
    if (Math.abs(den) < 1e-14) continue;
    const t = (q[0] * v[1] - q[1] * v[0]) / den;
    const u = (q[0] * d[1] - q[1] * d[0]) / den;
    if (u >= -E && u <= 1 + E) hits.push(t);
  }
  const lo = Math.max(...hits.filter(t => t <= E));
  const hi = Math.min(...hits.filter(t => t >= -E));
  if (!Number.isFinite(lo) || !Number.isFinite(hi) || hi - lo <= E) return null;
  const at = t => { const x = p[0] + t * d[0], y = p[1] + t * d[1]; return [1 - x - y, x, y]; };
  if (!inside(at((lo + hi) / 2), row.polygon, false)) return null;
  return { ends: [at(lo), at(hi)], first: hi / (hi - lo) };
}

function solidTie(api, model, row, w, T, fractions) {
  const names = phases(row);
  if (!fractions || names.some(p => !Number.isFinite(fractions[p]))) return null;
  if (Math.abs(names.reduce((s, p) => s + fractions[p], 0) - 1) > TOLERANCES.fraction) return null;
  // Endpoint phase identities come from public amounts or a neighbouring single
  // phase region, not from the order/shape of the two-phase polygon.
  const singles = api.horizontal(model, T).filter(r => phases(r).length === 1);
  const endpointPhase = p => {
    const f = api.amounts(model, p, T)?.fractions;
    const pure = names.filter(n => f && Math.abs((f[n] ?? 0) - 1) <= TOLERANCES.fraction);
    if (pure.length === 1) return pure[0];
    const adjacent = names.filter(n => singles.some(r => phases(r)[0] === n && inside(p, r.polygon)));
    return adjacent.length === 1 ? adjacent[0] : null;
  };
  const evaluate = theta => {
    const c = chord(row, w, theta);
    if (!c) return null;
    const ps = c.ends.map(endpointPhase);
    if (!ps[0] || !ps[1] || ps[0] === ps[1]) return null;
    const ends = ps[0] === names[0] ? c.ends : [...c.ends].reverse();
    const weight = ps[0] === names[0] ? c.first : 1 - c.first;
    return { theta, residual: weight - fractions[names[0]], ends, names };
  };
  // Search all unoriented directions. Vertex directions delimit changes in the
  // intersected polygon edges; the regular mesh also brackets roots within them.
  const angles = Array.from({ length: 181 }, (_, i) => i * Math.PI / 180);
  for (const v of row.polygon) {
    const a = (Math.atan2(v[2] - w[2], v[1] - w[1]) + Math.PI) % Math.PI;
    angles.push(a);
  }
  angles.sort((a, b) => a - b);
  const roots = [];
  const keep = candidate => {
    if (!candidate || Math.abs(candidate.residual) > TOLERANCES.fraction) return;
    const error = Math.max(...w.map((v, k) => Math.abs(v - candidate.ends.reduce((s, p, i) => s + p[k] * fractions[names[i]], 0))));
    if (error <= TOLERANCES.composition && !roots.some(r => distance(r.ends[0], candidate.ends[0]) < E && distance(r.ends[1], candidate.ends[1]) < E)) roots.push(candidate);
  };
  let prev = null;
  for (const theta of angles) {
    const next = evaluate(theta);
    if (next && Math.abs(next.residual) <= 1e-12) keep(next);
    if (prev && next && prev.residual * next.residual < 0) {
      let a = prev, b = next;
      for (let i = 0; i < 50; i++) {
        const mid = evaluate((a.theta + b.theta) / 2);
        if (!mid) break;
        if (Math.abs(mid.residual) <= 1e-12) { keep(mid); break; }
        if (a.residual * mid.residual <= 0) b = mid; else a = mid;
      }
    }
    prev = next;
  }
  // Fractions do not always determine a unique direction. A shortest-chord
  // representative is deterministic, but its crossing is only a candidate diagnostic.
  roots.sort((a, b) => distance(...a.ends) - distance(...b.ends));
  return roots.length ? { ...roots[0], ambiguous: roots.length > 1 } : null;
}

/** Same-region, same-temperature proper crossings; boundary-only contacts are allowed. */
export function checkTieCrossings(model, opts = {}) {
  const api = apiOf(opts);
  const stats = statistics(opts, 'ties');
  const issues = [];
  const points = opts.points || grid(opts.tieStep ?? 0.1);
  const stored = api.tieLines(model) || [];
  limit(stats, '生成结线仅检验公开 amounts 的 L+固相径向约定；端点并非独立热力学数据，不能证明结线唯一或物理正确。');
  limit(stats, '固固两相按公开含量反解方向；null 含量或无可识别的两条相界时无法复原。多解取最短候选，不证明方向唯一；角度求根未找到解也不证明数学无解。');
  count(stats, 'storedSegments', stored.length);
  for (const T of temperatures(model, opts, api)) {
    count(stats, 'temperatures');
    for (const row of api.horizontal(model, T).filter((r) => phases(r).length === 2 && !reaction(r))) {
      count(stats, 'regions');
      const lines = [];
      for (const ends of stored) {
        if (Array.isArray(ends) && ends.length === 2 && [0, 0.25, 0.5, 0.75, 1].every((s) => inside(between(...ends, s), row.polygon))) {
          lines.push({ ends, source: 'tieLines' });
          count(stats, 'applicableStored');
        }
      }
      if (phases(row).includes('L')) {
        for (const w of points) {
          if (!inside(w, row.polygon, false)) continue;
          const tie = liquidTie(api, model, row, w, T);
          if (tie) { lines.push({ ...tie, source: 'radial', w }); count(stats, 'reconstructed'); }
          else count(stats, 'unreconstructable');
        }
      } else {
        for (const w of points) {
          if (!inside(w, row.polygon, false)) continue;
          count(stats, 'solidSolidSamples');
          const fractions = api.amounts(model, w, T)?.fractions;
          const tie = solidTie(api, model, row, w, T, fractions);
          if (tie) {
            lines.push({ ...tie, source: 'inverse', w }); count(stats, 'solidSolidReconstructed');
            if (tie.ambiguous) count(stats, 'ambiguousInversions');
          } else { count(stats, 'unreconstructable'); if (!fractions) count(stats, 'nullFractions'); }
        }
      }
      for (let i = 0; i < lines.length; i += 1) for (let j = i + 1; j < lines.length; j += 1) {
        count(stats, 'pairs');
        if (!properCross(...lines[i].ends.map(xy), ...lines[j].ends.map(xy))) continue;
        const ambiguous = lines[i].ambiguous || lines[j].ambiguous;
        const record = issue('ties', model, ambiguous ? 'TIE_AMBIGUOUS_CROSSING' : 'TIE_CROSSING', { T, region: row.name, lines: [lines[i], lines[j]] }, `${row.name} 同温${ambiguous ? '多解候选' : ''}结线在内部相交`);
        if (ambiguous) record.severity = 'info';
        issues.push(record);
      }
    }
  }
  return issues;
}

/** Fractions and reconstruction use the fixed tolerances at the top of this file. */
export function checkAmounts(model, opts = {}) {
  const api = apiOf(opts);
  const stats = statistics(opts, 'amounts');
  const issues = [];
  const points = opts.points || grid(opts.amountStep ?? 0.05);
  limit(stats, '单相成分等于合金成分；三相按公开 polygon 顶点与 phases 顺序对应。L+固相仅按公开径向约定独立求几何端点，非唯一物理验证。');
  limit(stats, '固固两相与结线检查使用同一方向求根器；含量为null、无法解出方向或非三角形三相区统计无法复原。多解候选复原不证明方向唯一；四相含量单独统计。');
  for (const T of temperatures(model, opts, api)) for (const w of points) {
    count(stats, 'samples');
    const row = api.regionAt(model, w, T);
    const value = api.amounts(model, w, T);
    const where = { w, T, region: row?.name || null };
    if (!row) { count(stats, 'noRegion'); continue; }
    if (reaction(row)) { count(stats, 'fourPhase'); continue; }
    if (!value?.fractions) { count(stats, 'unreconstructable'); count(stats, 'nullFractions'); continue; }
    const fs = value.fractions;
    const values = Object.values(fs);
    const ps = phases(row);
    const bad = Object.entries(fs).filter(([, v]) => !Number.isFinite(v) || v < -TOLERANCES.fraction || v > 1 + TOLERANCES.fraction);
    if (bad.length) issues.push(issue('amounts', model, 'FRACTION_RANGE', where, `含量越界或非有限数：${JSON.stringify(fs)}`));
    const sum = values.reduce((a, b) => a + b, 0);
    if (!Number.isFinite(sum) || Math.abs(sum - 1) > TOLERANCES.fraction) issues.push(issue('amounts', model, 'FRACTION_SUM', where, `含量和为 ${sum}`));
    if (Object.keys(fs).some((p) => !ps.includes(p)) || ps.some((p) => !(p in fs))) issues.push(issue('amounts', model, 'FRACTION_PHASES', where, `含量相名与相区不符：${JSON.stringify(fs)}`));
    count(stats, 'fractionChecks');
    let ends;
    let names;
    if (ps.length === 1) { ends = [w]; names = ps; }
    else if (ps.length === 3 && row.polygon.length === 3) { ends = row.polygon; names = ps; }
    else if (ps.length === 2 && ps.includes('L')) {
      const tie = liquidTie(api, model, row, w, T);
      if (tie) { ends = tie.ends; names = [tie.solid, 'L']; }
    } else if (ps.length === 2) {
      const tie = solidTie(api, model, row, w, T, fs);
      if (tie) {
        ends = tie.ends; names = tie.names; count(stats, 'solidSolidReconstructed');
        if (tie.ambiguous) count(stats, 'ambiguousInversions');
      }
    }
    if (!ends) { count(stats, 'unreconstructable'); count(stats, 'missingEndpointGeometry'); continue; }
    const restored = w.map((_, axis) => ends.reduce((s, p, i) => s + p[axis] * fs[names[i]], 0));
    const error = Math.max(...w.map((v, i) => Math.abs(v - restored[i])));
    count(stats, 'reconstructions');
    stats.maxError = Math.max(stats.maxError || 0, Number.isFinite(error) ? error : Infinity);
    if (!Number.isFinite(error) || error > TOLERANCES.composition) issues.push(issue('amounts', model, 'RECONSTRUCTION', { ...where, restored, error }, `杠杆复原最大分量误差 ${error}，含量 ${JSON.stringify(fs)}`));
  }
  return issues;
}

function sections(model, opts, api) {
  if (opts.sections) return opts.sections;
  const all = CORNERS.map((p1, i) => ({ p1, p2: CORNERS[i].map((_, k) => k === i ? 0 : 0.5) }));
  for (const axis of [0, 1, 2]) for (const value of [0.1, 0.2]) {
    const rest = [0, 1, 2].filter((k) => k !== axis);
    const p1 = [0, 0, 0]; const p2 = [0, 0, 0];
    p1[axis] = value; p2[axis] = value; p1[rest[0]] = 1 - value; p2[rest[1]] = 1 - value;
    all.push({ p1, p2 });
  }
  for (let i = 0; i < 3; i += 1) all.push({ p1: CORNERS[i], p2: CORNERS[(i + 1) % 3] });
  for (const event of invariantEvents(model, api).filter((event) => event.edge == null)) {
    for (const row of api.horizontal(model, event.T).filter((r) => r.kind === '四相平面')) for (const w of row.polygon) {
      const axis = w.indexOf(Math.min(...w));
      const denom = 1 - w[axis];
      if (denom > E) all.push({ p1: CORNERS[axis], p2: w.map((v, k) => k === axis ? 0 : v / denom) });
    }
  }
  return all.filter((s, i) => all.findIndex((p) => distance(s.p1, p.p1) <= E && distance(s.p2, p.p2) <= E) === i);
}

function chordSlope(a, b) {
  const ds = Math.abs(b[0] - a[0]);
  if (ds <= E) return null;
  return Math.abs(b[1] - a[1]) / ds;
}
function nearHorizontalRuns(pts, maxSlope) {
  const runs = [];
  let i = 0;
  while (i < pts.length - 1) {
    const first = chordSlope(pts[i], pts[i + 1]);
    if (first == null || first > maxSlope) { i += 1; continue; }
    let j = i + 1;
    while (j + 1 < pts.length) {
      const overall = chordSlope(pts[i], pts[j + 1]);
      if (overall == null || overall > maxSlope) break;
      j += 1;
    }
    runs.push([i, j]);
    i = j;
  }
  return runs;
}
function liesOnInvariant(events, p1, p2, a, b) {
  return events.some((event) => {
    if (Math.abs(a[1] - event.T) > TOLERANCES.temperature || Math.abs(b[1] - event.T) > TOLERANCES.temperature) return false;
    if (event.edge == null) return true;
    return [a[0], b[0]].every((s) => Math.abs(between(p1, p2, s)[event.edge]) <= E);
  });
}

/** Horizontal nonzero segments use temperature tolerance 1e-8; isolated nodes use 1e-9. */
export function checkSection(model, opts = {}) {
  const api = apiOf(opts);
  const stats = statistics(opts, 'section');
  const issues = [];
  const events = invariantEvents(model, api);
  const minSpan = opts.nearHMinSpan ?? NEAR_H_MIN_SPAN;
  const maxSlope = opts.nearHMaxSlope ?? NEAR_H_MAX_SLOPE;
  const planeAt = (w, T) => api.horizontal(model, T).some((r) => r.kind === '四相平面' && inside(w, r.polygon));
  limit(stats, '二元不变温度只放行相应二元边上的线段；仅有 featureMarks.special 或任意特征温度不构成不变反应证据。');
  // 课本无定量标准，仅作视觉提示。REVIEW-827.md L1165-L1185，ch08 L211、L278。
  limit(stats, '近水平非不变边：课本无定量标准，仅作视觉提示。severity 固定为 info，不计入 failureCount。NEAR_H_MIN_SPAN 与 NEAR_H_MAX_SLOPE 仍可用 nearHMinSpan、nearHMaxSlope 覆盖。');
  limit(stats, '孤立节点检查针对 verticalSection 公开的单点线；未导出或被绘图层过滤的节点无法检查。');
  stats.invariantEvents = events;
  for (const { p1, p2 } of sections(model, opts, api)) {
    count(stats, 'sections');
    const sec = api.verticalSection(model, p1, p2);
    for (const line of sec.lines || []) {
      count(stats, 'lines');
      const pts = line.pts || [];
      if (pts.length === 1 || (pts.length > 1 && pts.every((p) => distance(p, pts[0]) <= E))) {
        const [s, T] = pts[0];
        const w = between(p1, p2, s);
        if (planeAt(w, T)) count(stats, 'fourPhaseNodesAllowed');
        else if (events.some((e) => e.edge != null && Math.abs(e.T - T) <= TOLERANCES.temperature && Math.abs(w[e.edge]) <= E)) count(stats, 'invariantNodesAllowed');
        else issues.push(issue('section', model, 'ISOLATED_NODE', { p1, p2, s, T, w, line: line.name }, '截面有未落在不变反应上的单点线'));
      }
      for (let i = 1; i < pts.length; i += 1) {
        const [a, b] = [pts[i - 1], pts[i]];
        if (Math.abs(a[1] - b[1]) > TOLERANCES.temperature || Math.abs(a[0] - b[0]) <= E) continue;
        count(stats, 'horizontalSegments');
        const T = (a[1] + b[1]) / 2;
        if (Math.abs(T) <= TOLERANCES.temperature || Math.abs(T - 1) <= TOLERANCES.temperature) continue;
        const ends = [a, b].map(([s]) => between(p1, p2, s));
        // Long strict horizontals may come only from a binary three-phase edge or the four-phase plane. REVIEW-827.md L1186-L1187, ch07 L222, ch08 L278.
        const allowed = events.some((e) => Math.abs(e.T - T) <= TOLERANCES.temperature && (e.edge == null || ends.every((w) => Math.abs(w[e.edge]) <= E)));
        if (!allowed) {
          const endcap = Math.abs(a[0] - b[0]) <= ENDCAP_WIDTH
            && [a[0], b[0]].some(s => Math.abs(s) <= E || Math.abs(s - 1) <= E);
          const record = issue('section', model, endcap ? 'HORIZONTAL_ENDCAP' : 'HORIZONTAL_NONINVARIANT', { p1, p2, T, segment: [a, b], line: line.name }, endcap ? '截面端点一像素内的封口短横线' : `水平线 ${line.name} 不在有公开反应证据的不变温度上`);
          if (endcap) { record.severity = 'info'; count(stats, 'endcaps'); }
          issues.push(record);
        }
      }
      for (const [i, j] of nearHorizontalRuns(pts, maxSlope)) {
        const [a, b] = [pts[i], pts[j]];
        const ds = Math.abs(b[0] - a[0]);
        const dT = Math.abs(b[1] - a[1]);
        if (ds < minSpan || dT <= TOLERANCES.temperature || liesOnInvariant(events, p1, p2, a, b)) continue;
        const slope = dT / ds;
        const record = issue('section', model, 'NEAR_HORIZONTAL', {
          p1, p2, line: line.name, segment: [a, b], span: ds, slope, T: [a[1], b[1]],
        }, `近水平非不变边 ${line.name}，|ΔT/Δs|=${slope}，Δs=${ds}`);
        record.severity = 'info';
        count(stats, 'nearHorizontal');
        issues.push(record);
      }
    }
  }
  return issues;
}

/** Normalized area tolerance 1e-6; overlap is exact polygon intersection, plus a deterministic coverage grid. */
export function checkAreas(model, opts = {}) {
  const api = apiOf(opts);
  const stats = statistics(opts, 'areas');
  const issues = [];
  const points = opts.points || grid(opts.areaPointStep ?? 0.05);
  const whole = api.polygonArea(CORNERS);
  limit(stats, '四相平面作为覆盖层：普通相区与平面的交集只计一次；普通相区在平面外的重叠仍报错。多四相平面相互重叠单独报错。');
  limit(stats, '多边形交叠用独立三角剖分求交；覆盖采样为确定性网格，不能排除面积相抵且小于采样间距的孔洞。');
  for (const T of temperatures(model, opts, api)) {
    count(stats, 'temperatures');
    const rows = api.horizontal(model, T).filter((r) => r.polygon?.length >= 3);
    const data = rows.map((row) => ({ row, tris: triangles(row.polygon), area: api.polygonArea(row.polygon) / whole }));
    for (const d of data) if (!d.tris) issues.push(issue('areas', model, 'INVALID_POLYGON', { T, region: d.row.name }, '多边形无法独立三角剖分，可能自交或退化'));
    const planes = data.filter((d) => d.row.kind === '四相平面' && d.tris);
    const ordinary = data.filter((d) => d.row.kind !== '四相平面' && d.tris);
    count(stats, 'fourPhasePolygons', planes.length);
    let total = data.reduce((sum, d) => sum + d.area, 0);
    let overlay = 0;
    for (const p of planes) for (const r of ordinary) overlay += intersectionArea(p.tris, r.tris);
    total -= overlay;
    count(stats, 'overlayAreaRemoved', overlay);
    stats.maxAreaError = Math.max(stats.maxAreaError || 0, Math.abs(total - 1));
    if (!Number.isFinite(total) || Math.abs(total - 1) > TOLERANCES.area) issues.push(issue('areas', model, 'AREA_SUM', { T, total, overlay }, `扣除四相覆盖后面积和 ${total}，应为 1`));
    for (let i = 0; i < data.length; i += 1) for (let j = i + 1; j < data.length; j += 1) {
      const [a, b] = [data[i], data[j]];
      if (!a.tris || !b.tris || (a.row.kind === '四相平面') !== (b.row.kind === '四相平面')) continue;
      const overlap = intersectionArea(a.tris, b.tris, a.row.kind === '四相平面' ? [] : planes.map((p) => p.tris));
      count(stats, 'overlapPairs');
      if (overlap > TOLERANCES.area) issues.push(issue('areas', model, 'AREA_OVERLAP', { T, regions: [a.row.name, b.row.name], overlap }, `相区内部重叠面积 ${overlap}`));
    }
    for (const w of points) {
      if (w.some((v) => v <= E)) continue; // Outer boundary has no two-dimensional interior.
      count(stats, 'coverageSamples');
      const planeHits = planes.filter((d) => inside(w, d.row.polygon, false));
      const hits = planeHits.length ? planeHits : ordinary.filter((d) => inside(w, d.row.polygon, false));
      if (!hits.length && !rows.some((r) => inside(w, r.polygon))) issues.push(issue('areas', model, 'AREA_GAP', { T, w }, '内点不属于任何相区，存在孔洞'));
    }
  }
  return issues;
}

/** Shared collinear edges must have positive length > 1e-9; point contact is ignored. */
export function checkAdjacency(model, opts = {}) {
  const api = apiOf(opts);
  const stats = statistics(opts, 'adjacency');
  const issues = [];
  limit(stats, '只比较公开多边形共享的正长度直边；四相平面及被其覆盖的旧三相表示不适用普通相邻规则。曲线按公开折线检查。');
  for (const T of temperatures(model, opts, api)) {
    count(stats, 'temperatures');
    const all = api.horizontal(model, T);
    const planes = all.filter((r) => r.kind === '四相平面');
    const rows = all.filter((r) => !reaction(r) && api.polygonArea(r.polygon) > E * E
      && !planes.some((p) => r.polygon.every((w) => inside(w, p.polygon))));
    count(stats, 'fourPhaseSkipped', planes.length);
    for (let i = 0; i < rows.length; i += 1) for (let j = i + 1; j < rows.length; j += 1) {
      const [a, b] = [rows[i], rows[j]];
      let shared = 0;
      for (let k = 0; k < a.polygon.length; k += 1) for (let l = 0; l < b.polygon.length; l += 1) {
        const ends = [a.polygon[k], a.polygon[(k + 1) % a.polygon.length]];
        const other = [b.polygon[l], b.polygon[(l + 1) % b.polygon.length]];
        if (planes.some((p) => [...ends, ...other].every((w) => inside(w, p.polygon)))) continue;
        shared += sharedLength(...ends.map(xy), ...other.map(xy));
      }
      if (shared <= E) continue;
      count(stats, 'sharedEdges');
      const pa = new Set(phases(a)); const pb = new Set(phases(b));
      const diff = [...pa].filter((p) => !pb.has(p)).length + [...pb].filter((p) => !pa.has(p)).length;
      if (diff !== 1) issues.push(issue('adjacency', model, 'ADJACENCY_PHASES', { T, regions: [a.name, b.name], sharedLength: shared }, `${a.name} 与 ${b.name} 共享正长边，相集合差 ${diff} 个相`));
    }
  }
  return issues;
}

function phaseJump(prev, next) {
  if (fourPhaseReaction(prev) || fourPhaseReaction(next)) return false;
  const a = new Set(phases(prev)), b = new Set(phases(next));
  return [...a].filter(p => !b.has(p)).length + [...b].filter(p => !a.has(p)).length !== 1;
}
function transitionContains(prev, next, T) {
  // The plane has zero thickness, so the jump is at te. ch08 L278, L280, table 8.1 L296-L298, REVIEW-827.md L1138-L1163.
  // crossTemp publishes the two sides. On master the farther side of each of the 225 jumps is 7.63e-8 from te, while te lies in the bracket. The error is that distance.
  const lo = Math.min(prev.t1, next.t0), hi = Math.max(prev.t1, next.t0);
  return T >= lo - TOLERANCES.temperature && T <= hi + TOLERANCES.temperature;
}
function fourPhasePlanes(model, api) {
  const found = [];
  const push = (T) => {
    if (!Number.isFinite(T) || found.some((plane) => Math.abs(plane.T - T) <= TOLERANCES.temperature)) return;
    const live = api.horizontal(model, T).find((row) => row.kind === '四相平面' && row.polygon?.length >= 3);
    const names = [...new Set(live ? phases(live) : [])];
    if (names.length !== 4) return;
    found.push({ T, phases: names, polygon: live.polygon });
  };
  for (const row of model.regions || []) if (row.kind === '四相平面') push(row.range?.[0]);
  push(model.te);
  return found;
}
function fourPhaseTransition(w, prev, next, planes) {
  const union = new Set([...phases(prev), ...phases(next)]);
  return planes.some((plane) => union.size === plane.phases.length
    && plane.phases.every((name) => union.has(name))
    && transitionContains(prev, next, plane.T)
    && inside(w, plane.polygon));
}
function boundaryTransition(w, prev, next, events) {
  if (w.some(v => Math.abs(v - 1) <= E) && prev.name === 'L'
    && phases(next).length === 1 && next.name !== 'L') return true;
  // Public stages bracket the transition from both sides. Compare the event
  // with that interval, not just one approximate bisection endpoint.
  return events.some(e => e.edge != null && Math.abs(w[e.edge]) <= E
    && prev.t1 >= next.t0
    && Math.max(next.t0 - e.T, e.T - prev.t1, 0) <= TOLERANCES.temperature
    && new Set([...phases(prev), ...phases(next)]).size === 3
    && e.phases?.length === 3 && [...phases(prev), ...phases(next)].every(p => e.phases.includes(p)));
}
function interiorDegeneracy(api, model, w, events, stats, planes) {
  let legal = true;
  for (const [a, b] of [[0, 1], [1, 0], [0, 2], [2, 0], [1, 2], [2, 1]]) {
    const near = w.slice(); near[a] += COOLING_PROBE_DELTA; near[b] -= COOLING_PROBE_DELTA;
    if (near.some(v => v <= 0 || v >= 1)) { legal = false; continue; }
    count(stats, 'perturbationSamples');
    const stages = api.coolStages(model, near);
    if (!stages.length) { legal = false; continue; }
    for (let i = 1; i < stages.length; i++) {
      if (phaseJump(stages[i - 1], stages[i])
        && !boundaryTransition(near, stages[i - 1], stages[i], events)
        && !fourPhaseTransition(near, stages[i - 1], stages[i], planes)) legal = false;
    }
  }
  return legal;
}

/** Default cooling lattice is exactly 0.01: 5151 compositions. Zero means ≤1e-12. */
export function checkCooling(model, opts = {}) {
  const api = apiOf(opts);
  const stats = statistics(opts, 'cooling');
  const issues = [];
  const points = opts.points || grid(opts.step ?? 0.01);
  const events = invariantEvents(model, api);
  const planes = fourPhasePlanes(model, api);
  limit(stats, '内部跳相用六个固定方向 ±0.001 邻点区分退化与持续跳相；有限扰动不是连续域证明。二元边仅按对应边的不变温度放行。');
  limit(stats, '四相平面放行要同时满足：转变括号到 te 的距离在 TOLERANCES.temperature 内，成分在三角形内（含边界），前后相并集正好是该反应的 4 个相。');
  stats.step = opts.points ? null : opts.step ?? 0.01;
  for (const w of points) {
    count(stats, 'compositions');
    count(stats, 'samples');
    count(stats, 'pointCount');
    const stages = api.coolStages(model, w);
    const sequence = stages.map((s) => s.name).join('>');
    const where = { w, sequence };
    if (!stages.length) { issues.push(issue('cooling', model, 'COOLING_EMPTY', where, '冷却相序为空')); continue; }
    if (Math.abs(stages[0].t0 - 1) > TOLERANCES.temperature) issues.push(issue('cooling', model, 'COOLING_START', where, `首段从 ${stages[0].t0} 开始，应为 1`));
    if (Math.abs(stages.at(-1).t1) > TOLERANCES.temperature) issues.push(issue('cooling', model, 'COOLING_END', where, `末段到 ${stages.at(-1).t1} 结束，应为 0`));
    const seen = new Set(); const duplicates = new Set();
    for (let i = 0; i < stages.length; i += 1) {
      const stage = stages[i];
      count(stats, 'stages');
      if (seen.has(stage.name)) duplicates.add(stage.name);
      seen.add(stage.name);
      if (!Number.isFinite(stage.t0) || !Number.isFinite(stage.t1) || stage.t0 < stage.t1 - TOLERANCES.zero || stage.t0 > 1 + TOLERANCES.temperature || stage.t1 < -TOLERANCES.temperature) issues.push(issue('cooling', model, 'COOLING_DIRECTION', { ...where, stage: i, ...stage }, '阶段温度非有限、超界或逆向'));
      if (!fourPhaseReaction(stage) && Math.abs(stage.t0 - stage.t1) <= TOLERANCES.zero) issues.push(issue('cooling', model, 'COOLING_ZERO', { ...where, stage: i, ...stage }, '非四相反应阶段长度为零'));
      const prev = stages[i - 1];
      if (!prev || fourPhaseReaction(prev) || fourPhaseReaction(stage)) continue;
      if (phaseJump(prev, stage)) {
        if (fourPhaseTransition(w, prev, stage, planes)) { count(stats, 'fourPhaseTransitionsAllowed'); continue; }
        if (boundaryTransition(w, prev, stage, events)) { count(stats, 'boundaryTransitionsAllowed'); continue; }
        const degenerate = w.every(v => v > E) && interiorDegeneracy(api, model, w, events, stats, planes);
        const record = issue('cooling', model, degenerate ? 'COOLING_DEGENERATE' : 'COOLING_PHASES', { ...where, stage: i, T: stage.t0 }, `${prev.name}→${stage.name}：${degenerate ? '六个邻点均合法，内部退化格点' : '非豁免跳相'}`);
        if (degenerate) { record.severity = 'info'; count(stats, 'degenerateTransitions'); }
        issues.push(record);
      }
    }
    if (duplicates.size) {
      count(stats, 'repeatedCompositions');
      issues.push(issue('cooling', model, 'COOLING_REPEAT', { ...where, repeated: [...duplicates] }, `同一相区重复出现：${[...duplicates].join('、')}；${sequence}`));
    }
  }
  return issues;
}

export function auditModel(model, opts = {}) {
  const stats = opts.stats || {};
  const options = { ...opts, stats };
  const issues = [checkTieCrossings, checkAmounts, checkSection, checkAreas, checkAdjacency, checkCooling]
    .flatMap((check) => check(model, options));
  for (const [check, counts] of Object.entries(stats)) {
    counts.failureCount = issues.filter(i => i.check === check && i.severity !== 'info').length;
    counts.diagnosticCount = issues.filter(i => i.check === check && i.severity === 'info').length;
  }
  return { model: model.id, issues, stats };
}

// 基线表（AUDIT-BASELINE.md）只收这五个。匀晶的审计在 ternary-iso.test.js。
export function auditAll(opts = {}) {
  const api = apiOf(opts);
  return (opts.models || api.MODELS.filter((model) => model.id !== 'isomorph')).map((model) => auditModel(model, { ...opts, stats: {} }));
}
