export const CEM = 6.69;
export const FERRITE_RT = 0.0008;
export const FERRITE_727 = 0.0218;
export const EUTECTOID = 0.77;
export const E_GAMMA = 2.11;
export const E_LIQUID = 4.3;
export const T_MIN = 550;
export const T_MAX = 1600;

export const POINTS = {
  A: { c: 0, t: 1538 },
  B: { c: 0.53, t: 1495 },
  H: { c: 0.09, t: 1495 },
  J: { c: 0.17, t: 1495 },
  N: { c: 0, t: 1394 },
  G: { c: 0, t: 912 },
  D: { c: CEM, t: 1227 },
  C: { c: E_LIQUID, t: 1148 },
  E: { c: E_GAMMA, t: 1148 },
  F: { c: CEM, t: 1148 },
  S: { c: EUTECTOID, t: 727 },
  P: { c: FERRITE_727, t: 727 },
  K: { c: CEM, t: 727 },
  Q: { c: FERRITE_RT, t: 20 },
};

export const REACTIONS = [
  { t: 1495, text: 'L(B) + δ(H) → γ(J)' },
  { t: 1148, text: 'L(C) → γ(E) + Fe3C，莱氏体' },
  { t: 727, text: 'γ(S) → α(P) + Fe3C，珠光体' },
];

const X = CEM;
const TOP = T_MAX;
const BOT = T_MIN;

function eq(a, b) {
  return Math.abs(a - b) <= 1e-4;
}

function pct(part, whole) {
  return (part / whole) * 100;
}

export const BOUNDARIES = [
  { id: 'AB', from: 'A', to: 'B' },
  { id: 'BC', from: 'B', to: 'C', bow: 1.489, tilt: -0.144 },
  { id: 'CD', from: 'C', to: 'D', bow: -1.2, tilt: -1.2 },
  { id: 'AH', from: 'A', to: 'H' },
  { id: 'HN', from: 'H', to: 'N' },
  { id: 'NJ', from: 'N', to: 'J' },
  { id: 'JE', from: 'J', to: 'E' },
  { id: 'GS', from: 'G', to: 'S', bow: -0.309, tilt: -0.238 },
  { id: 'GP', from: 'G', to: 'P' },
  { id: 'ES', from: 'E', to: 'S', bow: -0.69, tilt: 0.654 },
  { id: 'PQ', from: 'P', to: 'Q' },
];

const boundaryById = Object.fromEntries(BOUNDARIES.map((curve) => [curve.id, curve]));

export const ISOTHERMS = [
  { id: 'HJB', t: 1495, from: 'H', to: 'B' },
  { id: 'ECF', t: 1148, from: 'E', to: 'F' },
  { id: 'PSK', t: 727, from: 'P', to: 'K' },
];

export function compositionAt(id, t) {
  if (id === 'Fe3C') return CEM;
  const curve = boundaryById[id];
  const p0 = POINTS[curve.from];
  const p1 = POINTS[curve.to];
  const u = (t - p0.t) / (p1.t - p0.t);
  if (u < -1e-6 || u > 1 + 1e-6) return null;
  const uu = Math.min(1, Math.max(0, u));
  const dc = p1.c - p0.c;
  const bow = curve.bow ?? 0;
  const tilt = curve.tilt ?? 0;
  return p0.c + dc * uu + uu * (1 - uu) * (bow + tilt * uu);
}

export function samplesBetween(id, tStart, tEnd, steps = 32) {
  const curve = boundaryById[id];
  const n = curve.bow == null && curve.tilt == null ? 1 : steps;
  const out = [];
  for (let i = 0; i <= n; i += 1) {
    const t = tStart + ((tEnd - tStart) * i) / n;
    out.push([compositionAt(id, t), t]);
  }
  return out;
}

function span(id) {
  const curve = boundaryById[id];
  return samplesBetween(id, POINTS[curve.from].t, POINTS[curve.to].t);
}

function seg(...parts) {
  return parts.flat();
}

const pqClip = samplesBetween('PQ', POINTS.P.t, BOT);
const pqBack = samplesBetween('PQ', BOT, POINTS.P.t);

export const REGIONS = [
  {
    id: 'L',
    name: 'L',
    title: '液相',
    label: [0.95, 1512],
    poly: seg([[0, TOP], [X, TOP]], span('CD').slice().reverse(), span('BC').slice().reverse(), span('AB').slice().reverse()),
    blurb: '温度高于液相线，合金为均匀液相。',
  },
  {
    id: 'L+d',
    name: 'L+δ',
    title: '液相 + δ',
    label: [0.2, 1510],
    poly: seg(span('AB'), [[POINTS.B.c, POINTS.B.t], [POINTS.H.c, POINTS.H.t]], span('AH').slice().reverse()),
    blurb: '液相与高温 δ 铁素体共存两相区。',
  },
  {
    id: 'd',
    name: 'δ',
    title: 'δ 铁素体',
    label: [0.03, 1465],
    poly: seg(span('AH'), span('HN')),
    blurb: '单相高温 δ 铁素体，为体心立方固溶体，溶碳量极低。',
  },
  {
    id: 'd+g',
    name: 'δ+γ',
    title: 'δ + 奥氏体',
    label: [0.05, 1440],
    poly: seg([[POINTS.H.c, POINTS.H.t], [POINTS.J.c, POINTS.J.t]], span('NJ').slice().reverse(), span('HN').slice().reverse()),
    blurb: 'δ 铁素体与奥氏体两相区：w(C) ≤ 0.09% 经单相 δ 固态转变进入，0.09–0.17% 经包晶转变后进入。',
  },
  {
    id: 'g',
    name: 'γ',
    title: '奥氏体',
    label: [0.85, 1050],
    poly: seg(span('NJ'), span('JE'), span('ES'), span('GS').slice().reverse()),
    blurb: '单相奥氏体，碳固溶于面心立方 γ-Fe 的八面体间隙。',
  },
  {
    id: 'L+g',
    name: 'L+γ',
    title: '液相 + 奥氏体',
    label: [3.0, 1260],
    poly: seg(
      [[POINTS.J.c, POINTS.J.t], [POINTS.B.c, POINTS.B.t]],
      span('BC'),
      [[POINTS.C.c, POINTS.C.t], [POINTS.E.c, POINTS.E.t]],
      span('JE').slice().reverse(),
    ),
    blurb: '液相结晶出奥氏体两相区，两相成分分别沿液相线 BC 与固相线 JE 变化。',
  },
  {
    id: 'L+fe',
    name: 'L+Fe3C',
    title: '液相 + 渗碳体',
    label: [5.5, 1185],
    poly: seg(span('CD'), [[POINTS.D.c, POINTS.D.t], [POINTS.F.c, POINTS.F.t], [POINTS.C.c, POINTS.C.t]]),
    blurb: '过共晶液相析出一次渗碳体 Fe₃CⅠ 的两相区。',
  },
  {
    id: 'g+fe',
    name: 'γ+Fe3C',
    title: '奥氏体 + 渗碳体',
    label: [4.0, 960],
    poly: seg(
      [[POINTS.E.c, POINTS.E.t], [POINTS.F.c, POINTS.F.t], [POINTS.K.c, POINTS.K.t], [POINTS.S.c, POINTS.S.t]],
      span('ES').slice().reverse(),
    ),
    blurb: '奥氏体与渗碳体两相区，奥氏体成分沿 ES 线随降温降低。',
  },
  {
    id: 'g+a',
    name: 'γ+α',
    title: '奥氏体 + 铁素体',
    label: [0.12, 800],
    poly: seg(span('GS'), [[POINTS.S.c, POINTS.S.t], [POINTS.P.c, POINTS.P.t]], span('GP').slice().reverse()),
    blurb: '奥氏体与铁素体两相区：亚共析钢在此析出先共析铁素体，两相成分分别沿 GS、GP 线变化。',
  },
  {
    id: 'a',
    name: 'α',
    title: '铁素体',
    label: [0.006, 680],
    poly: seg(span('GP'), pqClip, [[compositionAt('PQ', BOT), BOT], [0, BOT]]),
    blurb: '单相 α 铁素体，含碳量未超过该温度下 α-Fe 的固溶度。',
  },
  {
    id: 'a+fe',
    name: 'α+Fe3C',
    title: '铁素体 + 渗碳体',
    label: [3.3, 640],
    poly: seg(
      [[POINTS.P.c, POINTS.P.t], [POINTS.S.c, POINTS.S.t], [POINTS.K.c, POINTS.K.t], [X, BOT]],
      [[compositionAt('PQ', BOT), BOT]],
      pqBack,
    ),
    blurb: '共析线以下平衡相均为铁素体与渗碳体；渗碳体按析出途径分一次、共晶、二次、共析与三次渗碳体。',
  },
];

export const TIE = {
  'L+d': { left: 'AH', right: 'AB', leftName: 'δ', rightName: 'L' },
  'd+g': { left: 'HN', right: 'NJ', leftName: 'δ', rightName: 'γ' },
  'L+g': { left: 'JE', right: 'BC', leftName: 'γ', rightName: 'L' },
  'L+fe': { left: 'CD', right: 'Fe3C', leftName: 'L', rightName: 'Fe₃C' },
  'g+fe': { left: 'ES', right: 'Fe3C', leftName: 'γ', rightName: 'Fe₃C' },
  'g+a': { left: 'GP', right: 'GS', leftName: 'α', rightName: 'γ' },
  'a+fe': { left: 'PQ', right: 'Fe3C', leftName: 'α', rightName: 'Fe₃C' },
};

export function inside(poly, c, t) {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const [ci, ti] = poly[i];
    const [cj, tj] = poly[j];
    const cross = (ti > t) !== (tj > t) && c < ((cj - ci) * (t - ti)) / (tj - ti) + ci;
    if (cross) hit = !hit;
  }
  return hit;
}

export function regionAt(c, t) {
  return REGIONS.find((r) => inside(r.poly, c, t)) || null;
}

export function leverPercents(tie) {
  const left = Math.round(tie.leftFrac * 10) / 10;
  const right = Math.round((100 - left) * 10) / 10;
  return { left, right };
}

export function applyPick(state, c, t) {
  const w = snapCarbon(c);
  const region = phaseRegion(w, t);
  const tie = tieLine(w, t);
  state.w = w;
  state.region = region ? region.id : null;
  state.pickT = tie ? t : null;
  return { w, regionId: state.region, t, tie, pickT: state.pickT };
}

const LABEL_SKIP = new Set(['L+d', 'd', 'd+g', 'a']);

// 包晶三角在主图上放不下字。引线指回各区，按相和按组织都标。
const PERITECTIC_MAIN = [
  { text: 'L+δ', c: -0.28, t: 1550, leader: [0.2, 1510], anchor: 'end' },
  { text: 'δ', c: -0.34, t: 1468, leader: [0.03, 1465], anchor: 'end' },
  { text: 'δ+γ', c: -0.28, t: 1424, leader: [0.05, 1440], anchor: 'end' },
];

export function diagramLabels(mode) {
  const phase = REGIONS.filter((region) => !LABEL_SKIP.has(region.id)).map((region) => ({
    text: region.name.replaceAll('Fe3C', 'Fe₃C'),
    c: region.label[0],
    t: region.label[1],
  }));
  if (mode !== 'structure') return [...phase, ...PERITECTIC_MAIN];
  const keep = new Set(['L', 'L+γ', 'γ', 'L+Fe₃C', 'γ+α']);
  const renamed = phase.filter((item) => keep.has(item.text)).map((item) => (
    item.text === 'L+Fe₃C' ? { ...item, text: 'L+Fe₃CⅠ' } : item
  ));
  const extra = [
    { text: 'α', c: -0.32, t: 800, leader: [0.005, 800], anchor: 'end' },
    { text: 'α+Fe₃CⅢ', c: -0.38, t: 640, leader: [0.014, 630], anchor: 'middle', rotate: -90 },
    { text: 'γ+Fe₃CⅡ', c: 1.5, t: 820 },
    { text: 'γ+Fe₃CⅡ+Ld', c: 3.2, t: 940 },
    { text: 'Ld+Fe₃CⅠ', c: 5.5, t: 940 },
    { text: 'α+P', c: 0.4, t: 640 },
    { text: 'P+Fe₃CⅡ', c: 1.44, t: 640 },
    { text: 'P+Fe₃CⅡ+Ld′', c: 3.2, t: 640 },
    { text: 'Ld′+Fe₃CⅠ', c: 5.5, t: 640 },
    { text: 'P', c: 0.86, t: 660, anchor: 'start' },
    { text: 'Ld', c: 3.9, t: 1020 },
    { text: 'Ld′', c: 3.9, t: 610 },
  ];
  return [...renamed, ...extra, ...PERITECTIC_MAIN];
}

const GLYPH = {
  '0': 7.23, '1': 7.23, '2': 7.23, '3': 7.23, '4': 7.23, '5': 7.23, '6': 7.23, '7': 7.23, '8': 7.23, '9': 7.23,
  L: 7.23, 'δ': 7.24, 'γ': 6.5, 'α': 7.52, '+': 7.59, F: 7.94, e: 7.23, '₃': 4.33, C: 9.39, 'Ⅱ': 6.4, '′': 2.44,
  d: 7.23, P: 8.67, '.': 3.61, '%': 11.56, ' ': 3.61, '包': 13, '晶': 13, '区': 13,
  H: 9.39, J: 6.5, B: 8.67, N: 9.39, A: 8.67, G: 10.11, S: 8.67, K: 8.67, Q: 10.11, E: 8.67, w: 9.39,
  '(': 4.33, ')': 4.33, '/': 3.61, '–': 7.23, '-': 4.33, 'Ⅰ': 3.83, 'Ⅲ': 8.96,
};

export const POINT_NUDGE = {
  A: [8, -8], B: [12, -8], H: [8, -36], J: [30, 40], N: [12, 14],
  G: [8, -2], D: [-10, -10], C: [0, -14], E: [0, -14], F: [-14, 12],
  S: [16, 16], P: [10, 16], K: [-12, 14],
};

export function textWidth(text, fontSize) {
  let width = 0;
  for (const ch of text) width += GLYPH[ch] ?? 13;
  return width * (fontSize / 13);
}

export function textBox(text, x, y, fontSize, anchor = 'middle') {
  const w = textWidth(text, fontSize) * 1.06;
  const asc = fontSize * 1.2;
  const desc = fontSize * 0.3;
  let left = x - w / 2;
  if (anchor === 'start') left = x;
  if (anchor === 'end') left = x - w;
  return { x: left, y: y - asc, w, h: asc + desc };
}

export function labelFont(text) {
  return text.length > 6 ? 12 : 13;
}

function boxGap(a, b) {
  const dx = Math.max(a.x - (b.x + b.w), b.x - (a.x + a.w));
  const dy = Math.max(a.y - (b.y + b.h), b.y - (a.y + a.h));
  if (dx >= 0 && dy >= 0) return Math.hypot(dx, dy);
  if (dx >= 0) return dx;
  if (dy >= 0) return dy;
  return 0;
}

function rectsOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function orient(ax, ay, bx, by, cx, cy) {
  return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
}

function segCross(ax, ay, bx, by, cx, cy, dx, dy) {
  const d1 = orient(ax, ay, bx, by, cx, cy);
  const d2 = orient(ax, ay, bx, by, dx, dy);
  const d3 = orient(cx, cy, dx, dy, ax, ay);
  const d4 = orient(cx, cy, dx, dy, bx, by);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

function pointInRect(box, x, y) {
  return x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h;
}

export function rectHitsSegment(box, x1, y1, x2, y2) {
  if (pointInRect(box, x1, y1) || pointInRect(box, x2, y2)) return true;
  const r = [box.x, box.y, box.x + box.w, box.y + box.h];
  return segCross(x1, y1, x2, y2, r[0], r[1], r[2], r[1])
    || segCross(x1, y1, x2, y2, r[2], r[1], r[2], r[3])
    || segCross(x1, y1, x2, y2, r[2], r[3], r[0], r[3])
    || segCross(x1, y1, x2, y2, r[0], r[3], r[0], r[1]);
}

function hitsVertical(box, x, y0, y1) {
  const top = Math.min(y0, y1);
  const bot = Math.max(y0, y1);
  return box.x < x && box.x + box.w > x && box.y < bot && box.y + box.h > top;
}

export const INSET_INK = '#25282d';
// 1280×860 的舞台是 960×768。加高到这个高度，主图不缩放。外框在横轴标题下，不进 plotLayout 的绘图区。
export const DIAGRAM_VIEW = { width: 960, height: 768 };
export const INSET_FRAME = { x: 304, y: 644, w: 620, h: 96, plotX: 306, plotY: 646, plotW: 616, plotH: 92 };

export function insetCursor(w, t) {
  if (!(w <= 0.6)) return null;
  const frame = insetFrame();
  const x = frame.plotX + (w / 0.6) * frame.plotW;
  const y = t != null && t >= 1394 && t <= 1538
    ? frame.plotY + ((1538 - t) / 144) * frame.plotH
    : null;
  return { x, y };
}

export function insetFrame() {
  return INSET_FRAME;
}

export function zoomCallout() {
  const frame = insetFrame();
  const layout = plotLayout();
  const tl = layout.toXY(0, 1538);
  const tr = layout.toXY(0.6, 1538);
  const bl = layout.toXY(0, 1394);
  return {
    box: { c0: 0, c1: 0.6, t0: 1394, t1: 1538 },
    source: { x: tl.x, y: tl.y, w: tr.x - tl.x, h: bl.y - tl.y },
    frame,
    leaders: [],
    style: { color: '#454a52', width: 1, dash: '4 3' },
  };
}

export function structureGuides(mode) {
  if (mode !== 'structure') return [];
  return [
    { c: 0.77, t0: 727, t1: T_MIN },
    { c: 2.11, t0: 1148, t1: T_MIN },
    { c: 4.3, t0: 1148, t1: T_MIN },
  ];
}

export function overlayPolys() {
  return [
    { key: 'band-hypo', fill: 'hypo', poly: [...samplesBetween('PQ', 727, T_MIN), [0.77, T_MIN], [0.77, 727]] },
    { key: 'band-hyper', fill: 'hyper', poly: [[0.77, 727], [2.11, 727], [2.11, T_MIN], [0.77, T_MIN]] },
    { key: 'band-hypoE', fill: 'hypoE', poly: [[2.11, 727], [4.3, 727], [4.3, T_MIN], [2.11, T_MIN]] },
    { key: 'band-hyperE', fill: 'hyperE', poly: [[4.3, 727], [6.69, 727], [6.69, T_MIN], [4.3, T_MIN]] },
    {
      key: 'band-wedge',
      fill: 'wedge',
      poly: [...samplesBetween('ES', POINTS.E.t, POINTS.S.t), [POINTS.E.c, POINTS.S.t], [POINTS.E.c, POINTS.E.t]],
    },
  ];
}

export function paintKey(mode, c, t) {
  const region = regionAt(c, t);
  if (!region) return null;
  if (mode === 'phase' || mode === 'structure') {
    const band = overlayPolys().find((item) => inside(item.poly, c, t));
    if (band) return band.key;
  }
  return region.name;
}

function boundarySegments() {
  const segs = [];
  for (const curve of BOUNDARIES) {
    const p0 = POINTS[curve.from];
    const p1 = POINTS[curve.to];
    const t0 = Math.min(T_MAX, Math.max(T_MIN, p0.t));
    const t1 = Math.min(T_MAX, Math.max(T_MIN, p1.t));
    const pts = samplesBetween(curve.id, t0, t1);
    for (let i = 0; i < pts.length - 1; i += 1) segs.push([pts[i], pts[i + 1]]);
  }
  for (const line of ISOTHERMS) {
    segs.push([[POINTS[line.from].c, line.t], [POINTS[line.to].c, line.t]]);
  }
  segs.push([[CEM, Math.min(POINTS.D.t, T_MAX)], [CEM, T_MIN]]);
  return segs;
}

function carbonText(w) {
  return `${String(Number(w.toFixed(4)))}% C`;
}

let cachedObstacles = null;
function pixelObstacles() {
  if (cachedObstacles) return cachedObstacles;
  const layout = plotLayout();
  cachedObstacles = boundarySegments().map(([a, b]) => {
    const p = layout.toXY(a[0], a[1]);
    const q = layout.toXY(b[0], b[1]);
    return [p.x, p.y, q.x, q.y];
  });
  return cachedObstacles;
}

function cursorSpans(x) {
  const layout = plotLayout();
  const frame = insetFrame();
  const y0 = layout.y0;
  const y1 = layout.y1;
  const overlapsY = frame.y < y1 && frame.y + frame.h > y0;
  if (!overlapsY || x < frame.x || x > frame.x + frame.w) return [[y0, y1]];
  const spans = [];
  const above = frame.y - 1;
  const below = frame.y + frame.h + 1;
  if (above > y0) spans.push([y0, above]);
  if (y1 > below) spans.push([below, y1]);
  return spans;
}

export function insetLabelBoxes() {
  const frame = insetFrame();
  const callout = peritecticPanels();
  const map = (c, t) => ({
    x: frame.plotX + ((c - callout.c0) / (callout.c1 - callout.c0)) * frame.plotW,
    y: frame.plotY + ((callout.t1 - t) / (callout.t1 - callout.t0)) * frame.plotH,
  });
  const boxes = [];
  const title = map(callout.title.c, callout.title.t);
  boxes.push(textBox(callout.title.text, title.x, title.y, callout.title.font || 12, 'middle'));
  const tickAt = { 0.09: [0.09, 1495], 0.17: [0.17, 1495], 0.53: [0.53, 1495], 1394: [0, 1394], 1495: [0.53, 1495], 1538: [0, 1538] };
  for (const [text, nudge] of Object.entries(callout.tickNudge)) {
    const at = tickAt[text];
    const q = map(at[0], at[1]);
    boxes.push(textBox(text, q.x + nudge[0], q.y + nudge[1], 10, nudge[2] || 'start'));
  }
  for (const key of callout.points) {
    const src = POINTS[key];
    const q = map(src.c, src.t);
    const nudge = callout.pointNudge[key];
    boxes.push(textBox(key, q.x + nudge[0], q.y + nudge[1], 11, 'start'));
  }
  for (const item of callout.labels) {
    const q = map(item.c, item.t);
    boxes.push(textBox(item.text, q.x, q.y, item.text.length > 2 ? 10 : 12, 'middle'));
  }
  return boxes;
}

export function compositionChrome(w) {
  const layout = plotLayout();
  const frame = insetFrame();
  const callout = zoomCallout();
  const x = layout.toXY(w, 1000).x;
  const text = carbonText(w);
  const options = [];
  for (let y = layout.y0 + 14; y <= layout.y1 - 8; y += 8) {
    for (const pad of [10, 28, 52]) {
      options.push({ x: x + pad, y, anchor: 'start' });
      options.push({ x: x - pad, y, anchor: 'end' });
    }
  }
  const frameBox = { x: frame.x, y: frame.y, w: frame.w, h: frame.h };
  const sourceBox = { x: callout.source.x, y: callout.source.y, w: callout.source.w, h: callout.source.h };
  const letters = Object.entries(POINT_NUDGE).map(([key, nudge]) => {
    const src = POINTS[key];
    const q = layout.toXY(src.c, src.t);
    return textBox(key, q.x + nudge[0], q.y + nudge[1], 12, 'start');
  });
  const ticks = [1600, 1495, 1394, 1227, 1148, 912, 727, 550].map((t) => {
    const y = layout.toXY(0, t).y;
    return textBox(String(t), layout.x0 - 8, y + 4, 11, 'end');
  });
  const names = ['phase', 'structure'].flatMap((mode) => placedLabels(mode, w).map((item) => {
    const q = layout.toXY(item.c, item.t);
    return textBox(item.text, q.x, q.y, labelFont(item.text), item.anchor || 'middle');
  }));
  const crowd = [...letters, ...ticks, ...names, ...insetLabelBoxes()];
  let label = null;
  for (const opt of options) {
    const box = textBox(text, opt.x, opt.y, 12, opt.anchor);
    const onCursor = box.x < x && box.x + box.w > x;
    const hitFrame = boxGap(box, frameBox) < 4 || boxGap(box, sourceBox) < 4;
    const hitLeader = callout.leaders.some((seg) => rectHitsSegment(box, seg.x1, seg.y1, seg.x2, seg.y2));
    const hitBoundary = pixelObstacles().some((seg) => rectHitsSegment(box, seg[0], seg[1], seg[2], seg[3]));
    const crowded = crowd.some((other) => boxGap(box, other) < 4);
    const insidePlot = box.y >= layout.y0 && box.y + box.h <= layout.y1 && box.x >= layout.x0 && box.x + box.w <= layout.x1;
    if (!onCursor && !hitFrame && !hitLeader && !hitBoundary && !crowded && insidePlot) {
      label = opt;
      break;
    }
  }
  if (!label) label = options[0];
  const arrow = { y0: layout.y0 + 2, tip: layout.toXY(w, 1552).y };
  return { x, text, label, gap: null, spans: cursorSpans(x), arrow, ink: INSET_INK };
}

function mainLabelBox(item, layout = plotLayout()) {
  const q = layout.toXY(item.c, item.t);
  return textBox(item.text, q.x, q.y, labelFont(item.text), item.anchor || 'middle');
}

export function placedLabels(mode, w) {
  const layout = plotLayout();
  const cursorX = layout.toXY(w, 1000).x;
  const obstacles = pixelObstacles().slice();
  for (const guide of structureGuides(mode)) {
    const p = layout.toXY(guide.c, guide.t0);
    const q = layout.toXY(guide.c, guide.t1);
    obstacles.push([p.x, p.y, q.x, q.y]);
  }
  const zoom = zoomCallout();
  const src = zoom.source;
  obstacles.push([src.x, src.y, src.x + src.w, src.y]);
  obstacles.push([src.x + src.w, src.y, src.x + src.w, src.y + src.h]);
  obstacles.push([src.x, src.y + src.h, src.x + src.w, src.y + src.h]);
  obstacles.push([src.x, src.y, src.x, src.y + src.h]);
  for (const leader of zoom.leaders) obstacles.push([leader.x1, leader.y1, leader.x2, leader.y2]);
  const frame = insetFrame();
  obstacles.push([frame.x, frame.y, frame.x + frame.w, frame.y]);
  obstacles.push([frame.x + frame.w, frame.y, frame.x + frame.w, frame.y + frame.h]);
  obstacles.push([frame.x, frame.y + frame.h, frame.x + frame.w, frame.y + frame.h]);
  obstacles.push([frame.x, frame.y, frame.x, frame.y + frame.h]);
  const letters = Object.entries(POINT_NUDGE).map(([key, nudge]) => {
    const srcPoint = POINTS[key];
    const q = layout.toXY(srcPoint.c, srcPoint.t);
    return textBox(key, q.x + nudge[0], q.y + nudge[1], 12, 'start');
  });
  const placed = [];
  const cSteps = [0];
  for (let i = 1; i <= 16; i += 1) cSteps.push(i * 0.04, -i * 0.04);
  const tSteps = [0, -16, 16, -32, 32, -48, 48, -64, 64, -80, 80];
  for (const item of diagramLabels(mode)) {
    if (item.leader) {
      placed.push(item);
      continue;
    }
    const home = regionAt(item.c, item.t);
    let chosen = item;
    let found = false;
    for (const cStep of cSteps) {
      for (const tStep of tSteps) {
        const next = { ...item, c: item.c + cStep, t: item.t + tStep };
        if (next.c <= 0 || next.c >= CEM || next.t <= T_MIN || next.t >= T_MAX) continue;
        const there = regionAt(next.c, next.t);
        if (!home || !there || there.id !== home.id) continue;
        const box = mainLabelBox(next, layout);
        const hitLine = hitsVertical(box, cursorX, layout.y0, layout.y1);
        const hitSeg = obstacles.some((seg) => rectHitsSegment(box, seg[0], seg[1], seg[2], seg[3]));
        const hitLetter = letters.some((letter) => rectsOverlap(box, letter));
        const hitLabel = placed.some((other) => rectsOverlap(box, mainLabelBox(other, layout)));
        if (!hitLine && !hitSeg && !hitLetter && !hitLabel) {
          chosen = next;
          found = true;
          break;
        }
      }
      if (found) break;
    }
    placed.push(chosen);
  }
  return placed;
}

export function labelCollisions(mode, w) {
  const layout = plotLayout();
  const cursorX = layout.toXY(w, 1000).x;
  const hits = [];
  const labels = placedLabels(mode, w);
  const segs = [];
  for (const guide of structureGuides(mode)) {
    const p = layout.toXY(guide.c, guide.t0);
    const q = layout.toXY(guide.c, guide.t1);
    segs.push([p.x, p.y, q.x, q.y, 'guide']);
  }
  for (const seg of pixelObstacles()) segs.push([...seg, 'boundary']);
  const zoom = zoomCallout();
  const src = zoom.source;
  segs.push([src.x, src.y, src.x + src.w, src.y, 'zoom']);
  segs.push([src.x + src.w, src.y, src.x + src.w, src.y + src.h, 'zoom']);
  segs.push([src.x, src.y + src.h, src.x + src.w, src.y + src.h, 'zoom']);
  segs.push([src.x, src.y, src.x, src.y + src.h, 'zoom']);
  const frame = insetFrame();
  segs.push([frame.x, frame.y, frame.x + frame.w, frame.y, 'inset']);
  segs.push([frame.x + frame.w, frame.y, frame.x + frame.w, frame.y + frame.h, 'inset']);
  segs.push([frame.x, frame.y + frame.h, frame.x + frame.w, frame.y + frame.h, 'inset']);
  segs.push([frame.x, frame.y, frame.x, frame.y + frame.h, 'inset']);
  for (const item of labels) {
    if (item.leader) continue;
    const box = mainLabelBox(item, layout);
    if (hitsVertical(box, cursorX, layout.y0, layout.y1)) hits.push(`${item.text}×cursor`);
    for (const seg of segs) {
      if (rectHitsSegment(box, seg[0], seg[1], seg[2], seg[3])) hits.push(`${item.text}×${seg[4]}`);
    }
  }
  const callout = zoom;
  const guarded = ['B', 'J', 'L+γ'];
  for (const leader of callout.leaders) {
    for (const item of labels) {
      if (!guarded.includes(item.text)) continue;
      const box = mainLabelBox(item, layout);
      if (rectHitsSegment(box, leader.x1, leader.y1, leader.x2, leader.y2)) hits.push(`leader×${item.text}`);
    }
    for (const key of ['B', 'J']) {
      const nudge = POINT_NUDGE[key];
      const q = layout.toXY(POINTS[key].c, POINTS[key].t);
      const box = textBox(key, q.x + nudge[0], q.y + nudge[1], 12, 'start');
      if (rectHitsSegment(box, leader.x1, leader.y1, leader.x2, leader.y2)) hits.push(`leader×${key}`);
    }
  }
  return hits;
}

function clipHit(a, b, value, axis) {
  const d = b[axis] - a[axis];
  const u = d === 0 ? 0 : (value - a[axis]) / d;
  return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
}

function clipPoly(poly, box) {
  const gates = [
    { inside: ([c]) => c >= box.c0 - 1e-9, edge: (a, b) => clipHit(a, b, box.c0, 0) },
    { inside: ([c]) => c <= box.c1 + 1e-9, edge: (a, b) => clipHit(a, b, box.c1, 0) },
    { inside: ([, t]) => t >= box.t0 - 1e-9, edge: (a, b) => clipHit(a, b, box.t0, 1) },
    { inside: ([, t]) => t <= box.t1 + 1e-9, edge: (a, b) => clipHit(a, b, box.t1, 1) },
  ];
  let out = poly;
  for (const gate of gates) {
    if (!out.length) return [];
    const next = [];
    for (let i = 0; i < out.length; i += 1) {
      const start = out[i];
      const end = out[(i + 1) % out.length];
      const startIn = gate.inside(start);
      const endIn = gate.inside(end);
      if (startIn && endIn) next.push(end);
      else if (startIn && !endIn) next.push(gate.edge(start, end));
      else if (!startIn && endIn) {
        next.push(gate.edge(start, end));
        next.push(end);
      }
    }
    out = next;
  }
  return out;
}

export function peritecticPanels() {
  const box = { c0: 0, c1: 0.6, t0: 1394, t1: 1538 };
  const names = ['L', 'L+δ', 'δ', 'δ+γ', 'L+γ', 'γ'];
  const panels = names.map((name) => {
    const region = REGIONS.find((item) => item.name === name);
    return { name, poly: clipPoly(region.poly, box) };
  }).filter((panel) => panel.poly.length >= 3);
  return {
    ...box,
    ticksC: [0.09, 0.17, 0.53],
    ticksT: [1538, 1495, 1394],
    points: ['A', 'H', 'J', 'B', 'N'],
    labels: [
      { text: 'δ', c: 0.024, t: 1470 },
      { text: 'L', c: 0.588, t: 1508 },
      { text: 'L+γ', c: 0.56, t: 1446 },
      { text: 'γ', c: 0.3, t: 1422 },
      { text: 'δ+γ', c: 0.124, t: 1436, leader: [0.115, 1475] },
      { text: 'L+δ', c: 0.244, t: 1454, leader: [0.24, 1502] },
    ],
    pointNudge: { A: [4, 21], H: [-4, 21], J: [0, 18], B: [0, -8], N: [4, -17] },
    tickNudge: {
      0.09: [14, -6],
      0.17: [10, 19],
      0.53: [12, -7],
      1394: [-6, 20, 'end'],
      1495: [-2, 17],
      1538: [-6, -16, 'end'],
    },
    title: { text: '包晶区', c: 0.475, t: 1512, font: 10 },
    panels,
  };
}

export function tieLine(w, t) {
  const region = regionAt(w, t);
  const spec = region && TIE[region.id];
  if (!spec) return null;
  const cL = compositionAt(spec.left, t);
  const cR = compositionAt(spec.right, t);
  if (cL == null || cR == null || !(cR > cL)) return null;
  if (w < cL - 1e-4 || w > cR + 1e-4) return null;
  const leftFrac = ((cR - w) / (cR - cL)) * 100;
  return {
    id: region.id,
    t,
    cL,
    cR,
    leftName: spec.leftName,
    rightName: spec.rightName,
    leftFrac,
    rightFrac: 100 - leftFrac,
  };
}

export function plotLayout(width = 960, height = 640) {
  const pad = { l: 64, r: 28, t: 22, b: 48 };
  return { ...plotFrame(pad.l, pad.t, width - pad.r, height - pad.b), pad, width, height };
}

// 绘图区 (x0, y0)–(x1, y1) 上，含碳量 0–6.69% 横排，温度 T_MAX 在上、T_MIN 在下。
export function plotFrame(x0, y0, x1, y1) {
  const toXY = (c, t) => ({
    x: x0 + (c / CEM) * (x1 - x0),
    y: y0 + ((T_MAX - t) / (T_MAX - T_MIN)) * (y1 - y0),
  });
  const toCT = (x, y) => ({
    c: ((x - x0) / (x1 - x0)) * CEM,
    t: T_MAX - ((y - y0) / (y1 - y0)) * (T_MAX - T_MIN),
  });
  return { toXY, toCT, x0, y0, x1, y1 };
}

export function roomPhase(w) {
  if (w <= FERRITE_RT) return { alpha: 100, cementite: 0 };
  if (w >= CEM) return { alpha: 0, cementite: 100 };
  const cementite = pct(w - FERRITE_RT, CEM - FERRITE_RT);
  return { alpha: 100 - cementite, cementite };
}

export function kindOf(w) {
  if (!(w >= 0) || w > CEM) throw new Error('成分要在 0 到 6.69% 之间');
  if (w < FERRITE_727 || eq(w, FERRITE_727)) return '工业纯铁';
  if (eq(w, EUTECTOID)) return '共析钢';
  if (w < EUTECTOID) return '亚共析钢';
  if (w < E_GAMMA || eq(w, E_GAMMA)) return '过共析钢';
  if (eq(w, E_LIQUID)) return '共晶白口铸铁';
  if (w < E_LIQUID) return '亚共晶白口铸铁';
  if (w < CEM) return '过共晶白口铸铁';
  return '渗碳体';
}

export function snapCarbon(w) {
  const clamped = Math.min(CEM, Math.max(0, w));
  for (const mark of [FERRITE_727, EUTECTOID, E_GAMMA, E_LIQUID]) {
    if (Math.abs(clamped - mark) <= 0.005) return mark;
  }
  return Math.round(clamped * 10000) / 10000;
}

export function formatPercent(n) {
  if (!Number.isFinite(n)) return '—';
  const milli = Math.round(n * 1000) / 1000;
  if (milli === 0) return '0';
  if (Math.abs(n) >= 1) return (Math.round(n * 10) / 10).toFixed(1);
  return milli.toFixed(3);
}

function blankMicro() {
  return {
    proeutectoidFerrite: 0,
    pearlite: 0,
    cementiteII: 0,
    cementiteI: 0,
    ledeburite: 0,
    cementiteIII: 0,
    cementiteIIInLedeburite: 0,
    primaryAustenite: 0,
    liquid: 0,
  };
}

// 分支跟 kindOf 走，类型名和组织数值对同一成分不会分家。
export function microstructure(w) {
  const m = blankMicro();
  const kind = kindOf(w);
  if (kind === '工业纯铁') {
    m.proeutectoidFerrite = 100;
    m.cementiteIII = roomPhase(w).cementite;
    return m;
  }
  if (kind === '共析钢') {
    m.pearlite = 100;
    return m;
  }
  if (kind === '亚共析钢') {
    m.proeutectoidFerrite = pct(EUTECTOID - w, EUTECTOID - FERRITE_727);
    m.pearlite = 100 - m.proeutectoidFerrite;
    m.cementiteIII = m.proeutectoidFerrite * (FERRITE_727 - FERRITE_RT) / (CEM - FERRITE_RT);
    return m;
  }
  if (kind === '过共析钢') {
    m.cementiteII = pct(w - EUTECTOID, CEM - EUTECTOID);
    m.pearlite = 100 - m.cementiteII;
    return m;
  }
  if (kind === '亚共晶白口铸铁') {
    const gamma = (E_LIQUID - w) / (E_LIQUID - E_GAMMA);
    m.primaryAustenite = gamma * 100;
    m.liquid = 100 - m.primaryAustenite;
    m.ledeburite = m.liquid;
    m.pearlite = gamma * pct(CEM - E_GAMMA, CEM - EUTECTOID);
    m.cementiteII = gamma * pct(E_GAMMA - EUTECTOID, CEM - EUTECTOID);
    return m;
  }
  if (kind === '共晶白口铸铁') {
    const gammaIn = (CEM - E_LIQUID) / (CEM - E_GAMMA);
    m.ledeburite = 100;
    m.cementiteIIInLedeburite = gammaIn * pct(E_GAMMA - EUTECTOID, CEM - EUTECTOID);
    return m;
  }
  m.cementiteI = pct(w - E_LIQUID, CEM - E_LIQUID);
  m.ledeburite = 100 - m.cementiteI;
  return m;
}

export function analyze(w) {
  const kind = kindOf(w);
  const phase = roomPhase(w);
  const micro = microstructure(w);
  return { w, kind, phase, micro };
}

// 降温中正在长的那一相：取杠杆哪一端、叫什么。
const FORMING = {
  'L+d': ['left', 'δ'], 'd+g': ['right', 'γ'], 'L+g': ['left', 'γ'], 'L+fe': ['right', 'Fe₃CⅠ'],
  'g+fe': ['right', 'Fe₃CⅡ'], 'g+a': ['left', 'α'], 'a+fe': ['right', 'Fe₃CⅢ'],
};

// 室温组织，按 kindOf 的类型。
const ROOM = {
  工业纯铁: { key: 'a3', name: 'α + Fe₃CⅢ', note: 'α 晶界上析出三次渗碳体' },
  共析钢: { key: 'P', name: 'P', note: '全部珠光体，α 与 Fe₃C 片层相间' },
  亚共析钢: { key: 'aP', name: 'α + P', note: '先共析 α 加珠光体（Fe₃CⅢ 忽略）' },
  过共析钢: { key: 'P2', name: 'P + Fe₃CⅡ', note: '二次渗碳体沿原 γ 晶界成网' },
  共晶白口铸铁: { key: 'Ld2', name: 'Ld′', note: '变态莱氏体：珠光体粒嵌在渗碳体基体中' },
  亚共晶白口铸铁: { key: 'hypoLd2', name: 'P + Fe₃CⅡ + Ld′', note: '初生 γ 变 P，Ld 变 Ld′' },
  过共晶白口铸铁: { key: 'hyperLd2', name: 'Ld′ + Fe₃CⅠ', note: '一次渗碳体板条 + Ld′' },
};

// 铸铁在 1148–727°C 的组织，按类型。也是共晶转变那一刻的示意图。
const CAST_HOT = {
  共晶白口铸铁: { key: 'Ld', name: 'Ld', note: '莱氏体：奥氏体粒嵌在渗碳体基体中，降温时奥氏体析出 Fe₃CⅡ' },
  亚共晶白口铸铁: { key: 'hypoLd', name: 'γ + Fe₃CⅡ + Ld', note: '初生 γ 边上析出 Fe₃CⅡ' },
  过共晶白口铸铁: { key: 'hyperLd', name: 'Ld + Fe₃CⅠ', note: '一次渗碳体板条加莱氏体' },
};

const onLine = (t, lineT) => Math.abs(t - lineT) < 0.5;

// (w, t) 正好在 1495/1148/727 上并参加该恒温反应时给反应线 id，否则 null。共晶、共析按 kindOf 归类。
function reactionAt(w, t) {
  if (!(w >= 0 && w < CEM)) return null;
  if (onLine(t, 1495) && w > POINTS.H.c && w < POINTS.B.c) return 'HJB';
  const kind = kindOf(w);
  if (onLine(t, 1148) && kind in CAST_HOT) return 'ECF';
  if (onLine(t, 727) && kind !== '工业纯铁') return 'PSK';
  return null;
}

// 恒温线左端点 H、E、P 是 δ、γ、α 在该温度的极限成分。
const LINE_ENDS = [[1495, POINTS.H.c, 'd'], [1148, E_GAMMA, 'g'], [727, FERRITE_727, 'a']];
const regionById = (id) => REGIONS.find((region) => region.id === id);

// (w, t) 的平衡相区。regionAt 只做多边形命中，水平线上的点归上方的两相区、6.69% 竖线不归任何区。
// 这里按相平衡改：反应线上三相共存，不归哪个两相区，给 null；左端点 H、E、P 给单相区；6.69% 在 D 点以上是液相。
export function phaseRegion(w, t) {
  if (w >= CEM) return t > POINTS.D.t ? regionById('L') : null;
  if (reactionAt(w, t)) return null;
  const end = LINE_ENDS.find(([lineT, c]) => onLine(t, lineT) && eq(w, c));
  return end ? regionById(end[2]) : regionAt(w, t);
}

// 成分线上 (w, t) 的组织，只求定性。key 选示意图。
// amount 是正在长的相 forming 按杠杆算的分数（0–1）；progress 是没有单独杠杆的过程走到哪了（0–1），
// 比如 1148→727 之间 γ 沿 ES 析出 Fe₃CⅡ。正好落在 1495/1148/727 上时给反应本身。
// 依据：课本冷却曲线和 DoITPoMS 显微组织库。
export function microStage(w, t) {
  const plain = { forming: null, amount: null, progress: null };
  // 渗碳体在 D 点 1227°C 熔化，以上是液相。
  if (w >= CEM && t <= POINTS.D.t) return { ...plain, key: 'cem', name: 'Fe₃C', note: '成分就是渗碳体' };
  const { B, H, J } = POINTS;
  const c = Math.min(CEM - 1e-4, Math.max(1e-4, w));
  const kind = kindOf(c);
  const reaction = reactionAt(w, t);
  if (reaction === 'HJB') {
    // 反应进行到一半：δ 取反应前后的中间值，γ 外壳长到反应后的固相分数。
    const before = (B.c - w) / (B.c - H.c);
    const deltaAfter = w < J.c ? (J.c - w) / (J.c - H.c) : 0;
    const after = w <= J.c ? 1 : (B.c - w) / (B.c - J.c);
    return {
      ...plain, key: 'peri', name: 'L + δ → γ', note: '包晶转变，γ 裹住 δ 长出来', amount: (before + deltaAfter) / 2, after,
    };
  }
  if (reaction === 'ECF') {
    return {
      ...plain,
      key: CAST_HOT[kind].key,
      name: 'L → γ + Fe₃C',
      note: kind === '共晶白口铸铁' ? '共晶转变，全部液相转变为莱氏体 Ld' : '共晶转变，剩余液相转变为莱氏体 Ld',
      progress: 0,
    };
  }
  if (reaction === 'PSK') {
    return { ...plain, key: ROOM[kind].key, name: 'γ → α + Fe₃C', note: '共析转变，γ 变成珠光体' };
  }
  const tt = Math.min(TOP - 0.01, Math.max(BOT + 0.01, t));
  const region = phaseRegion(c, tt) || regionAt(c, tt - 0.5) || regionAt(c, tt + 0.5);
  const id = region ? region.id : 'L';
  const spec = FORMING[id];
  const tie = spec ? tieLine(c, tt) : null;
  const lever = tie ? { forming: spec[1], amount: tie[`${spec[0]}Frac`] / 100, progress: null } : plain;
  const pure = kind === '工业纯铁';
  const stage = {
    L: { key: 'L', name: 'L', note: '均匀液相' },
    'L+d': { key: 'L+d', name: 'L + δ', note: 'L → δ，δ 枝晶长大' },
    d: { key: 'd', name: 'δ', note: '凝固完成，δ 晶粒' },
    'd+g': { key: 'd+g', name: 'δ + γ', note: 'δ → γ，γ 在 δ 晶界形核长大' },
    g: { key: 'g', name: 'γ', note: '单相奥氏体晶粒' },
    'L+g': { key: 'L+g', name: 'L + γ', note: 'L → γ，γ 枝晶长大' },
    'L+fe': { key: 'L+fe', name: 'L + Fe₃CⅠ', note: 'L → Fe₃CⅠ，一次渗碳体成板条' },
    'g+a': pure
      ? { key: 'g+a', name: 'γ + α', note: 'γ → α，α 在晶界形核' }
      : { key: 'g+a', name: 'γ + α', note: 'γ → α，先共析 α 沿 γ 晶界析出' },
    a: { key: 'a', name: 'α', note: '单相铁素体晶粒' },
  }[id];
  if (stage) return { ...stage, ...lever };
  if (id === 'g+fe') {
    if (!(kind in CAST_HOT)) return { ...lever, key: 'g2', name: 'γ + Fe₃CⅡ', note: 'γ → Fe₃CⅡ，沿 γ 晶界析出' };
    const es = compositionAt('ES', tt);
    const progress = es == null ? 0 : Math.min(1, Math.max(0, (E_GAMMA - es) / (E_GAMMA - EUTECTOID)));
    return { ...plain, progress, ...CAST_HOT[kind] };
  }
  // 三次渗碳体量太小，只当进度用，不报百分数。
  const room = ROOM[kind];
  if (room.key === 'a3' && tie) return { ...plain, ...room, progress: Math.min(1, tie.rightFrac * 10) };
  return { ...plain, ...room };
}
