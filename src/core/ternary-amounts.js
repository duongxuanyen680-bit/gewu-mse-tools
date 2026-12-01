// 杠杆与冷却：给定成分和温度的相组成、结线，以及冷却经过的各阶段。
import { isoTie } from './ternary-iso.js';
import { A, B, C, barycentric, contains, interior, lever, toXY } from './ternary-geometry.js';
import { INSOL_SPEC, LIM_SPEC, coolPhases } from './ternary-models.js';
import { featureMarks, horizontal, mixPoint, regionAt } from './ternary-regions.js';

function clamp01(x) {
  return Math.min(1, Math.max(0, x));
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
