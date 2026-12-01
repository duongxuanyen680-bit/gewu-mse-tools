// 按温度构造各相区的成分多边形：等温截面 horizontal 和点所在相区 regionAt。
import { memo } from './memo.js';
import { ISO_MELT, isoPolygons } from './ternary-iso.js';
import { A, B, C, E, contains, interior, mix, onBoundary, polygonArea, toXY } from './ternary-geometry.js';
import { INSOL_SPEC, LIM_SPEC, coolDelta, curveLiquidus, formulaT, phaseName, rememberSection, sectionCache, temperatureSpec } from './ternary-models.js';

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

export function polygonFor(recipe, T) {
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

export function mixPoint(p, q, t) {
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

export const EDGE_GEOM = {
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

export function solPoint(spec, key, side, T) {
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

export function tieAt(spec, name, T) {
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

// regionAt 上一次命中的相区下标，同一温度连续取点时先试它。随缓存一起清空。
const regionHint = memo();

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
  const hinted = regionHint.get('last');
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
    regionHint.set('last', { key, index: 0 });
    return null;
  }
  index = haltIndex(model, w, T, rows, index);
  regionHint.set('last', { key, index });
  return rows[index];
}

export function sectionCell(model, p1, p2, s, T) {
  const w = mix([1 - s, s], [p1, p2]);
  const hit = regionAt(model, w, T);
  return { t: T, name: hit ? hit.name : '无' };
}

// 相界是切线段和 horizontal 多边形的交点，不是网格上 regionAt 变名的地方。
export const verticalCache = memo();
export const SECTION_STEP = 200;
const THIN_S = 1.5 / 460;

export function lineName(a, b) {
  if (!a || a === '无') return b;
  if (!b || b === '无') return a;
  if (a === 'L') return b;
  if (b === 'L') return a;
  const weight = (name) => (name.includes('→') ? 3 : 0) + (name.match(/\+/g) || []).length;
  if (weight(a) !== weight(b)) return weight(a) > weight(b) ? a : b;
  return a.length >= b.length ? a : b;
}

export function sectionTemps(model) {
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

export function fourPhaseSpans(model, p1, p2) {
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

export function pinCornerMelting(model, p1, p2, lines) {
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

export function intervalsAt(model, p1, p2, T) {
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

export function nameAt(intervals, s) {
  for (const iv of intervals) {
    if (s >= iv.s0 - 1e-8 && s <= iv.s1 + 1e-8) return iv.name;
  }
  return '无';
}

export function eventsOf(intervals) {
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

export function linkBounds(model, levels) {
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

export function fillGaps(pts) {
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

export function screenLength(pts) {
  let length = 0;
  for (let i = 1; i < pts.length; i += 1) {
    length += Math.hypot((pts[i][0] - pts[i - 1][0]) * 460, (pts[i][1] - pts[i - 1][1]) * 500);
  }
  return length;
}

// 单个温度上冷却校正会把交点拽偏再回来。偏出不足 2px 的折角收成弦，长直壁的点不动。
export function dropSpikes(model, pts) {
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

export function lidsOf(model, levels, p1, p2, drawn) {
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
