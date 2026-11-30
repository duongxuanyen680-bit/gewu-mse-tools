import { arrowMetrics } from './arrow.js';
import { add, cross, cubeSection, CUBE_EDGES, CUBE_VERTS, dot, gcdAll, len, mul, norm, sub } from './geom.js';

const EPS = 1e-8;
const HALF = 1.5;
const APPROACH = 2.2;

export const MARK = {
  kink: '不阻碍，线张力下可拉直',
  jogEdge: '可滑移，阻力较大',
  jogScrew: '阻碍滑移，小割阶拖曳点缺陷',
  jogMixed: '沿 b 滑移即可跟随，阻力较大',
};

// 割阶只能在「割阶线 + b」张成的面内滑移，这个面与主滑移面交于 b。
// https://eng.libretexts.org/Bookshelves/Materials_Science/TLP_Library_II/7%3A_Mechanisms_of_Plasticity/7.6%3A_Dislocation_Intersections_to_Form_Jogs_and_Kinks
const MIXED_A_FOLLOW = '割阶的滑移面 (100) 含 b，主位错沿 [1̄1 0] 前进时，割阶沿 b=[010] 滑移、顺线移动即可跟随，不须攀移';

function alongAxis(v) {
  const scale = Math.max(1, len(v));
  let axis = -1;
  for (let i = 0; i < 3; i += 1) {
    if (Math.abs(v[i]) <= EPS * scale) continue;
    if (axis >= 0) return -1;
    axis = i;
  }
  return axis;
}

// 这条句子只在割阶面是 (100)、主位错运动方向是 [1̄1 0] 时成立。
export function mixedJogFollowText(host, step) {
  if (!host || !step || len(step) <= EPS) return null;
  const plane = cross(step, host.b);
  const move = cross(host.n, host.xi);
  if (alongAxis(plane) !== 0 || len(move) <= EPS) return null;
  const unit = move.map((value) => value / len(move));
  const target = [-1 / Math.SQRT2, 1 / Math.SQRT2, 0];
  if (Math.abs(dot(unit, target)) <= 1 - 1e-6) return null;
  return MIXED_A_FOLLOW;
}

function parallel(a, b) {
  return len(cross(a, b)) <= EPS * Math.max(1, len(a) * len(b));
}

function perpendicular(a, b) {
  return Math.abs(dot(a, b)) <= EPS * Math.max(1, len(a) * len(b));
}

function smoothstep(t) {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
}

function characterOf(step, b) {
  if (perpendicular(step, b)) return '刃型';
  if (parallel(step, b)) return '螺型';
  return '混合型';
}

function markOf(kind, host) {
  if (kind !== '割阶') return MARK.kink;
  if (perpendicular(host.xi, host.b)) return MARK.jogEdge;
  if (parallel(host.xi, host.b)) return MARK.jogScrew;
  return MARK.jogMixed;
}

function one(host, step) {
  if (len(step) <= EPS || parallel(step, host.xi)) {
    return { kind: '线形不变', step: step.slice(), length: len(step) };
  }
  const inPlane = Math.abs(dot(step, host.n)) <= EPS * Math.max(1, len(step) * len(host.n));
  const kind = inPlane ? '扭折' : '割阶';
  return {
    kind,
    character: characterOf(step, host.b),
    step: step.slice(),
    length: len(step),
    mark: markOf(kind, host),
  };
}

export function prepare(input) {
  const xi = input.xi.map(Number);
  const b = input.b.map(Number);
  if (![...xi, ...b].every((n) => Number.isFinite(n))) throw new Error('请填写数字');
  if (len(xi) <= EPS) throw new Error('ξ 不能是零向量');
  if (len(b) <= EPS) throw new Error('b 不能是零向量');
  const screw = input.kind === 'screw';
  if (screw && !parallel(xi, b)) throw new Error('螺型的 ξ 要与 b 平行');
  if (!screw && parallel(xi, b)) throw new Error('刃型或混合型的 ξ 与 b 不能平行');
  if (input.kind === 'edge' && !perpendicular(xi, b)) throw fieldError('刃型的 ξ 要与 b 垂直', 'xi');
  if (input.kind === 'mixed' && perpendicular(xi, b)) throw fieldError('混合型的 ξ 与 b 不能垂直，垂直时是刃型', 'xi');
  let n;
  if (screw) {
    n = input.n.map(Number);
    if (len(n) <= EPS) throw new Error('法向不能是零向量');
    if (Math.abs(dot(n, xi)) > 1e-6 * len(n) * len(xi)) throw new Error('螺型的法向要垂直于 ξ');
  } else {
    n = cross(xi, b);
  }
  return { xi, b, n, kind: input.kind, name: input.name || '' };
}

export function classifyPair(a, b) {
  if (parallel(a.xi, b.xi) || parallel(a.n, b.n)) {
    return { applicable: false, label: '不适用', a: null, b: null };
  }
  return { applicable: true, label: '可交割', a: one(a, b.b), b: one(b, a.b) };
}

// 主位错前进 1 时割阶顺线滑多远。割阶只能沿 b 走（见 MIXED_A_FOLLOW 的出处），
// 混合型要顺线滑 cotθ 才跟得上；刃型为 0；螺型沿 b 跟不上，只能攀移，画成随线平移。
function jogSlide(host, info) {
  if (!info || info.kind !== '割阶' || parallel(host.xi, host.b)) return 0;
  const b = norm(host.b);
  return dot(b, norm(host.xi)) / dot(b, norm(cross(host.n, host.xi)));
}

export function polyline(host, other, progress, { moving = false } = {}) {
  const u = norm(host.xi);
  const pair = classifyPair(host, other);
  const info = pair.a;
  const grow = progress <= 0.5 ? 0 : smoothstep((progress - 0.5) / 0.5);
  const step = pair.applicable && info.kind !== '线形不变' ? mul(other.b, grow) : [0, 0, 0];
  const travel = moving ? (progress * 2 - 1) * APPROACH : 0;
  const shift = mul(norm(cross(host.n, host.xi)), travel);
  const slide = moving ? jogSlide(host, info) : 0;
  // 线段整体沿 ξ 偏到割阶全程的中点，割阶始终留在画出的这段线上。
  const center = (slide * APPROACH) / 2;
  const tail = add(mul(u, center - HALF), shift);
  const nose = add(mul(u, center + HALF), shift);
  if (len(step) <= 1e-12) return [tail, nose];
  const origin = add(shift, mul(u, slide * Math.max(0, travel)));
  return [tail, origin, add(origin, step), add(nose, step)];
}

// 运动位错扫过区域的外框：起始线、线头轨迹、当前线（含台阶）、线尾轨迹。
// 交割前线头留在原滑移面内，交割后才随台阶离开。
export function sweepOutline(host, other, progress) {
  const at = (p) => polyline(host, other, p, { moving: true });
  const marks = [0];
  if (progress > 0.5) {
    marks.push(0.5);
    for (let i = 1; i <= 12; i += 1) marks.push(0.5 + ((progress - 0.5) * i) / 12);
  } else {
    marks.push(progress);
  }
  const start = at(0);
  const now = at(progress);
  const noseTrack = marks.map((p) => at(p).at(-1));
  return [start[0], ...noseTrack, ...now.slice(0, -1).reverse(), start[0]];
}

export function planeCorners(line, size = 1.35) {
  const u = norm(line.xi);
  const v = norm(cross(line.n, line.xi));
  return [
    add(mul(u, -size), mul(v, -size)),
    add(mul(u, size), mul(v, -size)),
    add(mul(u, size), mul(v, size)),
    add(mul(u, -size), mul(v, size)),
  ];
}

export const PRESETS = [
  {
    id: 'd01',
    name: '两刃，柏氏矢量垂直',
    a: { name: 'XY', kind: 'edge', xi: [1, 0, 0], b: [0, 1, 0], n: [0, 0, 1] },
    b: { name: 'AB', kind: 'edge', xi: [0, 0, 1], b: [1, 0, 0], n: [0, 1, 0] },
  },
  {
    id: 'd02',
    name: '两刃，柏氏矢量平行',
    a: { name: 'AB', kind: 'edge', xi: [0, 1, 0], b: [1, 0, 0], n: [0, 0, -1] },
    b: { name: 'XY', kind: 'edge', xi: [0, 0, 1], b: [1, 0, 0], n: [0, 1, 0] },
  },
  {
    id: 'd03',
    name: '刃型与螺型',
    a: { name: 'AA′', kind: 'edge', xi: [1, 0, 0], b: [0, 1, 0], n: [0, 0, 1] },
    b: { name: 'BB′', kind: 'screw', xi: [0, 0, 1], b: [0, 0, 1], n: [1, 0, 0] },
  },
  {
    id: 'd04',
    name: '两螺',
    a: { name: 'AA′', kind: 'screw', xi: [1, 0, 0], b: [1, 0, 0], n: [0, 1, 0] },
    b: { name: 'BB′', kind: 'screw', xi: [0, 1, 0], b: [0, 1, 0], n: [1, 0, 0] },
  },
  {
    id: 'd05',
    name: '混合型',
    a: { name: 'A', kind: 'mixed', xi: [1, 1, 0], b: [0, 1, 0], n: [0, 0, 1] },
    b: { name: 'C', kind: 'screw', xi: [0, 0, 1], b: [0, 0, 1], n: [1, 0, 0] },
  },
  {
    id: 'd06',
    name: '滑移面平行',
    a: { name: 'L1', kind: 'edge', xi: [1, 0, 0], b: [0, 1, 0], n: [0, 0, 1] },
    b: { name: 'L2', kind: 'edge', xi: [0, 1, 0], b: [-1, 0, 0], n: [0, 0, 1] },
  },
].map((item) => ({ ...item, a: prepare(item.a), b: prepare(item.b) }));

export function sameStep(segment, burgers) {
  const d = sub(segment[1], segment[0]);
  return sub(d, burgers).every((v) => Math.abs(v) <= 1e-6) && Math.abs(len(d) - len(burgers)) <= 1e-6;
}

export function arrowPose(origin, burgers) {
  const L = len(burgers);
  if (L <= EPS) return null;
  const dir = mul(burgers, 1 / L);
  return { origin: origin.slice(), dir, tip: add(origin, burgers) };
}

export function lineAnchor(points, t = 0.62) {
  const a = points[0];
  const b = points[Math.min(1, points.length - 1)];
  return a.map((v, i) => v + (b[i] - a[i]) * t);
}

export function normalOrigin(points) {
  const a = points[points.length - 2];
  const b = points[points.length - 1];
  return a.map((v, i) => v + (b[i] - a[i]) * 0.28);
}

export const LINE_RADIUS = 0.05;

export const ARROW = {
  rodRadius: 0.018,
  headFrac: 0.18,
  headToRod: 2.5,
  normalLength: 0.7,
};

export function arrowParts(length) {
  return arrowMetrics(length, ARROW.rodRadius, LINE_RADIUS);
}

export function stepMeasure(points, burgers) {
  if (!points || points.length < 4) return null;
  const d = sub(points[2], points[1]);
  const measured = len(d);
  const ref = len(burgers);
  if (ref <= EPS) return null;
  return { measured, ref, ratio: measured / ref };
}

function boxHitsBox(a, b, gap) {
  return Math.abs(a.x - b.x) < (a.w + b.w) / 2 + gap
    && Math.abs(a.y - b.y) < (a.h + b.h) / 2 + gap;
}

function segHitsBox(box, seg, gap) {
  const g = gap + (seg.pad || 0);
  const minX = box.x - box.w / 2 - g;
  const maxX = box.x + box.w / 2 + g;
  const minY = box.y - box.h / 2 - g;
  const maxY = box.y + box.h / 2 + g;
  let t0 = 0;
  let t1 = 1;
  const dx = seg.x2 - seg.x1;
  const dy = seg.y2 - seg.y1;
  const p = [-dx, dx, -dy, dy];
  const q = [seg.x1 - minX, maxX - seg.x1, seg.y1 - minY, maxY - seg.y1];
  for (let i = 0; i < 4; i += 1) {
    if (Math.abs(p[i]) < 1e-9) {
      if (q[i] < 0) return false;
    } else {
      const r = q[i] / p[i];
      if (p[i] < 0) {
        if (r > t1) return false;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return false;
        if (r < t1) t1 = r;
      }
    }
  }
  return true;
}

function inside(box, bounds) {
  if (!bounds) return true;
  const m = bounds.margin ?? 2;
  return box.x - box.w / 2 >= m
    && box.y - box.h / 2 >= m
    && box.x + box.w / 2 <= bounds.width - m
    && box.y + box.h / 2 <= bounds.height - m;
}

const LABEL_FANS = {
  normal: [0],
  fan: [0, 35, -35, 70, -70, 110, -110, 180],
  orbit: [0, 20, -20, 45, -45, 70, -70, 90, -90, 135, -135, 180],
};

export function placeTags(tags, segments, { strategy = 'fan', gap = 4, bounds = null } = {}) {
  const angles = LABEL_FANS[strategy] || LABEL_FANS.fan;
  const placed = [];
  for (const tag of tags) {
    const rawX = Number.isFinite(tag.nx) ? tag.nx : 0;
    const rawY = Number.isFinite(tag.ny) ? tag.ny : -1;
    const nlen = Math.hypot(rawX, rawY);
    const ux = nlen ? rawX / nlen : 0;
    const uy = nlen ? rawY / nlen : -1;
    const reach = Math.hypot(tag.w, tag.h) / 2 + gap;
    const stride = Math.max(tag.h, tag.w * 0.45, 8) + gap;
    let best = null;
    let bestScore = Infinity;
    for (let step = 0; step < 9; step += 1) {
      for (const deg of angles) {
        const rad = (deg * Math.PI) / 180;
        const dx = ux * Math.cos(rad) - uy * Math.sin(rad);
        const dy = ux * Math.sin(rad) + uy * Math.cos(rad);
        const dist = reach + step * stride;
        const box = {
          id: tag.id, x: tag.x + dx * dist, y: tag.y + dy * dist, w: tag.w, h: tag.h, minGap: tag.minGap || 0,
        };
        let score = inside(box, bounds) ? 0 : 100;
        for (const seg of segments) if (segHitsBox(box, seg, gap)) score += 10;
        for (const prev of placed) {
          const need = Math.max(gap, box.minGap, prev.minGap || 0);
          if (boxHitsBox(box, prev, need)) score += 10;
        }
        score += step * 0.01 + Math.abs(deg) * 0.0001;
        if (score < bestScore) {
          bestScore = score;
          best = box;
        }
        if (score < 1) break;
      }
      if (bestScore < 1) break;
    }
    placed.push(best);
  }
  return placed;
}

// 一段动画里每个标签只取一个相对锚点的固定偏移：把同一 key 的标签在各采样帧里一起打分，
// 选总碰撞最少的位置。返回 key -> {dx, dy}。标签随锚点平移，不在中途换位。
export function placeTagsAcross(frames, { strategy = 'fan', gap = 4, bounds = null } = {}) {
  const angles = LABEL_FANS[strategy] || LABEL_FANS.fan;
  const byKey = frames.map((frame) => new Map(frame.tags.map((tag) => [tag.key, tag])));
  const keys = [];
  for (const frame of [...frames].sort((a, b) => b.tags.length - a.tags.length)) {
    for (const tag of frame.tags) if (!keys.includes(tag.key)) keys.push(tag.key);
  }
  const placed = frames.map(() => []);
  const offsets = new Map();
  for (const key of keys) {
    const ref = byKey.map((map) => map.get(key)).filter(Boolean).pop();
    const nlen = Math.hypot(ref.nx || 0, ref.ny ?? -1);
    const ux = nlen ? (ref.nx || 0) / nlen : 0;
    const uy = nlen ? (ref.ny ?? -1) / nlen : -1;
    const reach = Math.hypot(ref.w, ref.h) / 2 + gap;
    const stride = Math.max(ref.h, ref.w * 0.45, 8) + gap;
    let best = null;
    let bestScore = Infinity;
    for (let step = 0; step < 9; step += 1) {
      for (const deg of angles) {
        const rad = (deg * Math.PI) / 180;
        const dist = reach + step * stride;
        const dx = (ux * Math.cos(rad) - uy * Math.sin(rad)) * dist;
        const dy = (ux * Math.sin(rad) + uy * Math.cos(rad)) * dist;
        let score = step * 0.01 + Math.abs(deg) * 0.0001;
        frames.forEach((frame, index) => {
          const tag = byKey[index].get(key);
          if (!tag) return;
          const box = { x: tag.x + dx, y: tag.y + dy, w: tag.w, h: tag.h };
          if (!inside(box, bounds)) score += 100;
          for (const seg of frame.segments) if (segHitsBox(box, seg, gap)) score += 10;
          for (const prev of placed[index]) if (boxHitsBox(box, prev, gap)) score += 10;
        });
        if (score < bestScore) {
          bestScore = score;
          best = { dx, dy };
        }
      }
    }
    offsets.set(key, best);
    frames.forEach((frame, index) => {
      const tag = byKey[index].get(key);
      if (tag) placed[index].push({ x: tag.x + best.dx, y: tag.y + best.dy, w: tag.w, h: tag.h });
    });
  }
  return offsets;
}

export function tagsClear(labels, segments, gap = 4) {
  const hits = [];
  for (let i = 0; i < labels.length; i += 1) {
    const box = labels[i];
    for (const seg of segments) {
      if (segHitsBox(box, seg, gap)) hits.push({ id: box.id, kind: 'line' });
    }
    for (let j = i + 1; j < labels.length; j += 1) {
      if (boxHitsBox(box, labels[j], gap)) hits.push({ id: box.id, kind: 'label', other: labels[j].id });
    }
  }
  return hits;
}

export function formatIndices(vec) {
  const parts = vec.map((value) => {
    const n = Math.round(value);
    if (Math.abs(value - n) > 1e-6 || n <= -10 || n >= 10) return String(Math.round(value * 1000) / 1000);
    if (n < 0) return `${-n}\u0305`;
    return String(n);
  });
  const tight = parts.every((part) => /^\d\u0305?$/.test(part));
  return `[${parts.join(tight ? '' : ' ')}]`;
}

function cleanZero(value) {
  return Math.abs(value) < 1e-12 ? 0 : value;
}

export function reduceIndices(vec) {
  if (!Array.isArray(vec) || vec.length !== 3) throw new Error('须为三维向量');
  if (len(vec) <= EPS) return [0, 0, 0];
  for (let d = 1; d <= 72; d += 1) {
    const scaled = vec.map((v) => v * d);
    if (scaled.every((v) => Math.abs(v - Math.round(v)) < 1e-6)) {
      const ints = scaled.map((v) => Math.round(v));
      const g = gcdAll(ints);
      return ints.map((v) => cleanZero(v / g));
    }
  }
  return norm(vec).map(cleanZero);
}

export function positiveIndices(vec) {
  const reduced = reduceIndices(vec);
  const first = reduced.findIndex((v) => Math.abs(v) > EPS);
  if (first >= 0 && reduced[first] < 0) return reduced.map((v) => cleanZero(-v));
  return reduced;
}

export function formatPlaneIndices(vec) {
  const reduced = len(vec) > EPS ? reduceIndices(vec) : [0, 0, 0];
  const parts = reduced.map((value) => {
    const n = Math.round(value);
    if (Math.abs(value - n) > 1e-6 || n <= -10 || n >= 10) return String(Math.round(value * 1000) / 1000);
    if (n < 0) return `${-n}\u0305`;
    return String(n);
  });
  const tight = parts.every((part) => /^\d\u0305?$/.test(part));
  return `(${parts.join(tight ? '' : ' ')})`;
}

function fieldError(message, field) {
  const err = new Error(message);
  if (field) err.field = field;
  return err;
}

function parseScalarToken(token, label, field) {
  let t = token;
  const over = t.includes('\u0305');
  t = t.replace(/\u0305/g, '');
  const fracMatch = t.match(/^([+-]?)(\d+)\/(\d+)$/);
  if (fracMatch) {
    if (over && fracMatch[1] === '-') throw fieldError(`${label}不能同时使用负号与上横线`, field);
    const num = Number(fracMatch[2]);
    const den = Number(fracMatch[3]);
    if (!den) throw fieldError(`${label}分母不能为 0`, field);
    const sign = (fracMatch[1] === '-' || over) ? -1 : 1;
    return { value: cleanZero(sign * (num / den)), exact: true };
  }
  const decMatch = t.match(/^([+-]?)(\d+(?:\.\d+)?)$/);
  if (!decMatch) throw fieldError(`无法解析${label}中的「${token}」`, field);
  if (over && decMatch[1] === '-') throw fieldError(`${label}不能同时使用负号与上横线`, field);
  const num = Number(decMatch[2]);
  const sign = (decMatch[1] === '-' || over) ? -1 : 1;
  return { value: cleanZero(sign * num), exact: decMatch[2].includes('.') };
}

function parseRawMiller3(raw, label, field) {
  if (Array.isArray(raw)) {
    if (raw.length !== 3) throw fieldError(`${label}须包含 3 个分量`, field);
    const nums = raw.map(Number);
    if (!nums.every((n) => Number.isFinite(n))) throw fieldError(`请为${label}填写有效数字`, field);
    const exact = nums.some((n) => Math.abs(n - Math.round(n)) > 1e-6);
    return { values: nums.map(cleanZero), exact };
  }
  const str = String(raw ?? '').trim();
  if (!str) throw fieldError(`请填写${label}`, field);
  const body = str
    .replace(/[()[\]⟨⟩<>{}]/g, ' ')
    .replace(/[,，]/g, ' ')
    .replace(/[−–—¯]/g, '-')
    .replaceAll('\u0304', '\u0305')
    .trim();
  if (!body) throw fieldError(`请填写${label}`, field);
  if (/\s/.test(body)) {
    const parts = body.split(/\s+/).filter(Boolean);
    if (parts.length !== 3) throw fieldError(`${label}须填写 3 个指数分量`, field);
    const parsed = parts.map((tok) => parseScalarToken(tok, label, field));
    return {
      values: parsed.map((p) => p.value),
      exact: parsed.some((p) => p.exact),
    };
  }
  const out = [];
  let i = 0;
  while (i < body.length) {
    let sign = 1;
    if (body[i] === '-' || body[i] === '+') {
      if (body[i] === '-') sign = -1;
      i += 1;
    }
    if (!/[0-9]/.test(body[i] || '')) {
      throw fieldError(`无法解析${label}「${str}」`, field);
    }
    const digit = Number(body[i]);
    i += 1;
    let over = false;
    while (body[i] === '\u0305') {
      over = true;
      i += 1;
    }
    if (over && sign < 0) throw fieldError(`${label}不能同时使用负号与上横线`, field);
    if (body[i] === '/' || body[i] === '.') {
      throw fieldError(`${label}含分数或小数时请用空格分隔三个分量`, field);
    }
    const val = (sign < 0 || over) ? -digit : digit;
    out.push(cleanZero(val));
  }
  if (out.length !== 3) {
    throw fieldError(`${label}须为 3 个指数（多位数请用空格分隔）`, field);
  }
  return { values: out, exact: false };
}

export function parseCubicIndices(raw, { role = 'direction', label = role === 'plane' ? '滑移面 (hkl)' : '晶向 [uvw]', field = null } = {}) {
  const { values, exact } = parseRawMiller3(raw, label, field);
  if (len(values) <= EPS) {
    throw fieldError(role === 'plane' ? '滑移面指数 (hkl) 不能全为 0' : `${label}不能为零向量`, field);
  }
  if (role === 'plane' || !exact) return reduceIndices(values);
  return values;
}

export function prepareFromSlipPlane(input) {
  const kind = input.kind || 'edge';
  if (!['edge', 'screw', 'mixed'].includes(kind)) {
    throw fieldError('未知位错类型', 'kind');
  }
  const hkl = parseCubicIndices(input.plane, { role: 'plane', label: '滑移面 (hkl)', field: 'plane' });
  const burgers = parseCubicIndices(input.b, { role: 'direction', label: '柏氏矢量 b', field: 'b' });
  if (Math.abs(dot(hkl, burgers)) > 1e-6 * len(hkl) * len(burgers)) {
    throw fieldError(
      `柏氏矢量 ${formatIndices(burgers)} 不在滑移面 ${formatPlaneIndices(hkl)} 内（须满足 h·u + k·v + l·w = 0）`,
      'b',
    );
  }
  const flipXi = Boolean(input.flipXi);
  let lineXi;
  let lineN;
  if (kind === 'edge') {
    let rawXi = cross(burgers, hkl);
    if (flipXi) rawXi = mul(rawXi, -1);
    lineXi = reduceIndices(rawXi);
    lineN = cross(lineXi, burgers).map(cleanZero);
  } else if (kind === 'screw') {
    const rawXi = flipXi ? mul(burgers, -1) : burgers.slice();
    lineXi = reduceIndices(rawXi);
    lineN = hkl.slice();
  } else {
    let parsedXi = parseCubicIndices(input.xi, { role: 'direction', label: '位错线方向 ξ', field: 'xi' });
    if (flipXi) parsedXi = mul(parsedXi, -1).map(cleanZero);
    if (Math.abs(dot(hkl, parsedXi)) > 1e-6 * len(hkl) * len(parsedXi)) {
      throw fieldError(
        `位错线 ${formatIndices(parsedXi)} 不在滑移面 ${formatPlaneIndices(hkl)} 内（须满足 h·ξ₁ + k·ξ₂ + l·ξ₃ = 0）`,
        'xi',
      );
    }
    if (parallel(parsedXi, burgers)) {
      throw fieldError('混合型的位错线 ξ 不能与柏氏矢量 b 平行', 'xi');
    }
    lineXi = parsedXi;
    lineN = cross(lineXi, burgers).map(cleanZero);
  }
  const prepared = prepare({ name: input.name || '', kind, xi: lineXi, b: burgers, n: lineN });
  return { ...prepared, n: prepared.n.map(cleanZero) };
}

export function slipStateFromLine(line) {
  const plane = positiveIndices(line.n);
  const b = line.b.some((v) => Math.abs(v - Math.round(v)) > 1e-6)
    ? line.b.map(cleanZero)
    : reduceIndices(line.b);
  const xi = reduceIndices(line.xi);
  let flipXi = false;
  if (line.kind === 'edge') {
    const defaultXi = cross(b, plane);
    flipXi = dot(defaultXi, line.xi) < 0;
  } else if (line.kind === 'screw') {
    flipXi = dot(b, line.xi) < 0;
  }
  return {
    kind: line.kind,
    plane,
    b,
    xi,
    flipXi,
  };
}

export function inPlaneDirections(hkl, { excludeParallel = null, limit = 5 } = {}) {
  if (!Array.isArray(hkl) || len(hkl) <= EPS) return [];
  const posList = [];
  for (let u = -2; u <= 2; u += 1) {
    for (let v = -2; v <= 2; v += 1) {
      for (let w = -2; w <= 2; w += 1) {
        if (u === 0 && v === 0 && w === 0) continue;
        if (gcdAll([u, v, w]) !== 1) continue;
        const cand = [u, v, w];
        const first = cand.findIndex((x) => x !== 0);
        if (cand[first] < 0) continue;
        if (Math.abs(dot(hkl, cand)) > 1e-6 * len(hkl)) continue;
        if (excludeParallel && parallel(cand, excludeParallel)) continue;
        posList.push(cand);
      }
    }
  }
  posList.sort((a, b) => {
    const la = Math.abs(a[0]) + Math.abs(a[1]) + Math.abs(a[2]);
    const lb = Math.abs(b[0]) + Math.abs(b[1]) + Math.abs(b[2]);
    if (la !== lb) return la - lb;
    const ma = Math.max(Math.abs(a[0]), Math.abs(a[1]), Math.abs(a[2]));
    const mb = Math.max(Math.abs(b[0]), Math.abs(b[1]), Math.abs(b[2]));
    if (ma !== mb) return ma - mb;
    const fa = a.findIndex((x) => x !== 0);
    const fb = b.findIndex((x) => x !== 0);
    return fa - fb;
  });
  const axes = posList.filter((c) => Math.abs(c[0]) + Math.abs(c[1]) + Math.abs(c[2]) === 1);
  if (axes.length === 2 && !excludeParallel) {
    const out = [
      axes[0],
      axes[0].map((v) => cleanZero(-v)),
      axes[1],
      axes[1].map((v) => cleanZero(-v)),
    ];
    const diag = posList.find((c) => Math.abs(c[0]) + Math.abs(c[1]) + Math.abs(c[2]) === 2);
    if (diag) out.push(diag);
    return out.slice(0, limit);
  }
  return posList.slice(0, limit);
}

export function defaultMovingKey(a, b) {
  return b?.name === 'XY' ? 'b' : 'a';
}

export const CELL_HALF = 1.65;

export function unitCellGeometry(halfSize = CELL_HALF) {
  const vertices = CUBE_VERTS.map((v) => v.map((c) => (c * 2 - 1) * halfSize));
  const edges = CUBE_EDGES.map(([i, j]) => [vertices[i], vertices[j]]);
  const origin = [-halfSize, -halfSize, -halfSize];
  const ext = halfSize + 0.36;
  const axes = [
    { key: 'x', dir: [1, 0, 0], from: origin, to: [ext, -halfSize, -halfSize], label: 'x [100]' },
    { key: 'y', dir: [0, 1, 0], from: origin, to: [-halfSize, ext, -halfSize], label: 'y [010]' },
    { key: 'z', dir: [0, 0, 1], from: origin, to: [-halfSize, -halfSize, ext], label: 'z [001]' },
  ];
  return { halfSize, vertices, edges, origin, axes };
}

export function cellPlaneSection(normal, halfSize = CELL_HALF, origin = [0, 0, 0]) {
  if (!normal || len(normal) <= EPS || halfSize <= EPS) return [];
  const d = (dot(normal, origin) / halfSize + normal[0] + normal[1] + normal[2]) / 2;
  const unitLoop = cubeSection(normal[0], normal[1], normal[2], d);
  if (unitLoop.length < 3) return [];
  return unitLoop.map((u) => u.map((c) => cleanZero((c * 2 - 1) * halfSize)));
}
