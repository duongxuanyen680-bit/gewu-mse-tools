// 垂直截面：沿两端成分连线切出的温度–成分图，相区名的排布。
import { memo } from './memo.js';
import { toXY } from './ternary-geometry.js';
import { INSOL_SPEC, LIM_SPEC } from './ternary-models.js';
import { SECTION_STEP, dropSpikes, eventsOf, featureMarks, fillGaps, fourPhaseSpans, horizontal, intervalsAt, lidsOf, lineName, linkBounds, pinCornerMelting, regionAt, screenLength, sectionCell, sectionTemps, verticalCache } from './ternary-regions.js';

const CLEAR_GAP = 16;

export function crowdCost(box, taken, extra = []) {
  let nearest = 999;
  for (const other of taken) nearest = Math.min(nearest, gapBoxes(box, other));
  for (const other of extra) nearest = Math.min(nearest, gapBoxes(box, other));
  return nearest >= CLEAR_GAP ? 0 : (CLEAR_GAP - nearest) * 40;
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
const labelCache = memo();

function boxInPlot(box) {
  return box.x0 >= PLOT_PAD && box.y0 >= PLOT_PAD && box.x1 <= SECTION_W - PLOT_PAD && box.y1 <= SECTION_H - PLOT_PAD;
}

export function gapBoxes(a, b) {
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

export function verticalTrace(model, p1, p2) {
  const rows = [];
  for (let i = 0; i <= 20; i += 1) {
    const t = i / 20;
    for (let s = 0; s <= 8; s += 1) rows.push(sectionCell(model, p1, p2, s / 8, t));
  }
  return rows;
}
