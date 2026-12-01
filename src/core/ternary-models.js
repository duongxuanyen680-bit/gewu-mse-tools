// 三个示意模型的规格和可调温度：组元熔点、共晶温度、谷线与反应，以及调温度时的约束。
import { clearMemos, memo } from './memo.js';
import { ISO_MELT_DEFAULT, nextIsoMelt } from './ternary-iso.js';

// 原站预设和四相温度。谷线以上的形状仍用原来 0.50–0.65 那套公式，先换算再代入。
const INSOL_TE = 0.28;
const LIM_TE = 0.32;

// 旧配方把公开温度折进 0.50–0.65。formulaT 给未知 id 回退 recipe。端点是规格里的 te 和 top。
function legacyValley(T, te, top) {
  if (T <= te) return (T / te) * 0.5;
  if (T <= top) return 0.5 + ((T - te) / (top - te)) * 0.15;
  return 0.65 + ((T - top) / (1 - top)) * 0.35;
}

export function formulaT(model, T) {
  const spec = model.spec;
  if (!spec) return T;
  return legacyValley(T, spec.te, spec.top);
}


const PHASE_RANK = { L: 0, α: 1, β: 2, γ: 3 };

function orderPhases(side) {
  const parts = side.split('+').filter(Boolean);
  if (!parts.length || parts.some((part) => PHASE_RANK[part] == null)) return side;
  return parts.slice().sort((a, b) => PHASE_RANK[a] - PHASE_RANK[b]).join('+');
}

// 三元输出只认这一套：L 在前，然后 α、β、γ。加号和箭头两侧都不加空格。铁碳的 γ+α 不走这里。
export function phaseName(name) {
  const text = String(name).replace(/\s+/g, '');
  if (!text) return text;
  if (text.includes('→')) return text.split('→').map(orderPhases).join('→');
  return orderPhases(text);
}

export function region(row) {
  return {
    reaction: null,
    exact: false,
    open: null,
    ...row,
    name: row.name == null ? row.name : phaseName(row.name),
  };
}

const highLiquid = (prefix, shape, lo) => [
  region({
    id: `${prefix}-L`, name: 'L', phases: ['L'], kind: '单相', f: 3,
    range: [lo, 1], shape, recipe: ['hex'],
  }),
  region({
    id: `${prefix}-La`, name: 'L+α', phases: ['L', 'α'], kind: '两相', f: 2,
    range: [lo, 1], shape: '角上是初晶 α 和液相，结线从纯组元连到液相线。', recipe: ['cut', 'A'],
  }),
  region({
    id: `${prefix}-Lb`, name: 'L+β', phases: ['L', 'β'], kind: '两相', f: 2,
    range: [lo, 1], shape: '角上是初晶 β 和液相。', recipe: ['cut', 'B'],
  }),
  region({
    id: `${prefix}-Lg`, name: 'L+γ', phases: ['L', 'γ'], kind: '两相', f: 2,
    range: [lo, 1], shape: '角上是初晶 γ 和液相。', recipe: ['cut', 'C'],
  }),
];

const valleyBands = (prefix, te, top) => [
  region({
    id: `${prefix}-Lv`, name: 'L', phases: ['L'], kind: '单相', f: 3,
    range: [te, top], open: 'both',
    shape: '三条二元共晶谷之间剩下的液相三角形，随降温缩向四相点。',
    recipe: ['liquid3'],
  }),
  region({
    id: `${prefix}-fa`, name: 'L+α', phases: ['L', 'α'], kind: '两相', f: 2,
    range: [te, top], open: 'both', shape: '初晶 α 仍在析出，液相贴在两条谷之间。', recipe: ['fan', 'A'],
  }),
  region({
    id: `${prefix}-fb`, name: 'L+β', phases: ['L', 'β'], kind: '两相', f: 2,
    range: [te, top], open: 'both', shape: '初晶 β 仍在析出。', recipe: ['fan', 'B'],
  }),
  region({
    id: `${prefix}-fg`, name: 'L+γ', phases: ['L', 'γ'], kind: '两相', f: 2,
    range: [te, top], open: 'both', shape: '初晶 γ 仍在析出。', recipe: ['fan', 'C'],
  }),
  region({
    id: `${prefix}-ab`, name: 'L+α+β', phases: ['α', 'β', 'L'], kind: '三相', f: 1,
    range: [te, top], open: 'both',
    shape: '二元共晶三角形，液相顶点沿谷线走向四相点。',
    recipe: ['edge', 'ab'],
  }),
  region({
    id: `${prefix}-bc`, name: 'L+β+γ', phases: ['β', 'γ', 'L'], kind: '三相', f: 1,
    range: [te, top], open: 'both', shape: '二元共晶三角形，以液相顶点为前导。', recipe: ['edge', 'bc'],
  }),
  region({
    id: `${prefix}-ca`, name: 'L+α+γ', phases: ['γ', 'α', 'L'], kind: '三相', f: 1,
    range: [te, top], open: 'both', shape: '二元共晶三角形，以液相顶点为前导。', recipe: ['edge', 'ca'],
  }),
];

function eutecticArrows(spec) {
  const reaction = { ab: 'L→α+β', bc: 'L→β+γ', ca: 'L→α+γ' };
  return ['ab', 'bc', 'ca'].map((id) => ({
    id,
    from: spec.edges[id].e.slice(),
    to: spec.E.slice(),
    zFrom: spec.edges[id].t,
    zTo: spec.te,
    reaction: reaction[id],
    dir: '降温指向四相点',
  }));
}


const INSOL_SPEC = {
  A: 0.94, B: 0.88, C: 0.91, te: INSOL_TE, top: 0.7, E: [0.33, 0.34, 0.33], room: 0, tieTe: null, tieRoom: null,
  edges: {
    ab: { e: [0.54, 0.46, 0], t: 0.48, sFrom: 0, sTo: 0 },
    bc: { e: [0, 0.54, 0.46], t: 0.38, sFrom: 0, sTo: 0 },
    ca: { e: [0.48, 0, 0.52], t: 0.66, sFrom: 0, sTo: 0 },
  },
};

const LIM_SPEC = {
  A: 0.94, B: 0.88, C: 0.91, te: LIM_TE, top: 0.70, E: [0.34, 0.33, 0.33], room: 0.02,
  // 二元共晶最大固溶度 0.15（w_host = 0.85），三元共晶顶点总溶质 0.17（w_host = 0.83 < 0.85），
  // 固相面随降温严格外扩至 TE、无逆固相线竖墙，且在 B=10% 上四相平面截线仍为严格内弦。
  tieTe: { α: [0.83, 0.085, 0.085], β: [0.085, 0.83, 0.085], γ: [0.085, 0.085, 0.83] },
  tieRoom: { α: [0.94, 0.03, 0.03], β: [0.03, 0.94, 0.03], γ: [0.03, 0.03, 0.94] },
  edges: {
    ab: { e: [0.52, 0.48, 0], t: 0.52, sFrom: 0.15, sTo: 0.15 },
    bc: { e: [0, 0.52, 0.48], t: 0.42, sFrom: 0.15, sTo: 0.15 },
    ca: { e: [0.49, 0, 0.51], t: 0.66, sFrom: 0.15, sTo: 0.15 },
  },
};

// 共晶点由组元熔点推出。理想液相的 Schröder–van Laar 式：ln(γᵢxᵢ) = −S_LIQ·(Tᵢ − T)，
// 共晶点是各液相面的交点（Σxᵢ = 1）。https://chem.libretexts.org/Bookshelves/Physical_and_Theoretical_Chemistry_Textbook_Maps/Topics_in_Thermodynamics_of_Solutions_and_Liquid_Mixtures/01%3A_Modules/1.13%3A_Equilibrium/1.13.04%3A_Equilibrium-_Liquid-Solid-_Schroeder_-_van_Laar_Equation
// ponytail: 每个共晶点的 γᵢ 当常数，拟合到默认图；要更真得换正规溶液模型解液相面交点。
const S_LIQ = 4;
function eutecticShift(x0, dT) {
  if (dT.every((d) => d === 0)) return { x: x0.slice(), dt: 0 };
  const w = x0.map((v, k) => v * Math.exp(-S_LIQ * dT[k]));
  const sum = w.reduce((a, b) => a + b, 0);
  return { x: w.map((v) => v / sum), dt: -Math.log(sum) / S_LIQ };
}
const eutecticBase = (spec) => ({
  T: [spec.A, spec.B, spec.C],
  E: spec.E.slice(),
  te: spec.te,
  edges: Object.fromEntries(Object.entries(spec.edges).map(([k, e]) => [k, { e: e.e.slice(), t: e.t }])),
});
const EUTECTIC_BASE = { insoluble: eutecticBase(INSOL_SPEC), limited: eutecticBase(LIM_SPEC) };

function modelSummary(id, spec) {
  if (id === 'insoluble') {
    return `三个纯组元位于三角顶角。三元共晶温度 TE = ${spec.te.toFixed(2)} 以上先析出初晶，再沿二元共晶谷线共晶凝固，至 ${spec.te.toFixed(2)} 发生 L→α+β+γ 四相共晶转变。`;
  }
  if (id === 'limited') {
    const edges = [
      { label: 'e₁', t: spec.edges.ab.t },
      { label: 'e₂', t: spec.edges.bc.t },
      { label: 'e₃', t: spec.edges.ca.t },
    ].sort((a, b) => b.t - a.t);
    const list = edges.map((e) => `${e.label} (${e.t.toFixed(2)})`).join('、');
    return `固态有限互溶：三个二元共晶温度依次为 ${list}，三相区随降温逐个出现，至 TE = ${spec.te.toFixed(2)} 发生 L→α+β+γ 四相共晶反应，低温三个角保留单相固溶体。`;
  }
  return '';
}

export const MODELS = [
  {
    id: 'insoluble',
    name: '固态互不溶三元共晶',
    reaction: 'L→α+β+γ',
    te: INSOL_TE,
    summary: modelSummary('insoluble', INSOL_SPEC),
    regions: [
      region({
        id: 'solid', name: 'α+β+γ', phases: ['α', 'β', 'γ'], kind: '三相', f: 1,
        range: [0, INSOL_TE], open: 'end',
        shape: '共晶温度以下，整个成分三角形都是三个纯固相。',
        recipe: ['corners'],
      }),
      region({
        id: 'plane', name: 'L→α+β+γ', phases: ['L', 'α', 'β', 'γ'], kind: '四相平面', f: 0,
        range: [INSOL_TE, INSOL_TE], exact: true, reaction: 'L→α+β+γ',
        shape: '水平三角形。液相同时变成三个固相，自由度是 0。',
        recipe: ['corners'],
      }),
      ...highLiquid('i', '二元共晶温度以上，中间是液相，三个角是初晶和液相。', INSOL_SPEC.top),
      ...valleyBands('i', INSOL_TE, INSOL_SPEC.top),
    ],
    lines: eutecticArrows(INSOL_SPEC),
    isotherms: [0.8, 0.7, 0.6],
    buttons: [0.53, 0.44, 0.34, 0.28, 0.18],
    spec: INSOL_SPEC,
  },
  {
    id: 'limited',
    name: '固态有限互溶三元共晶',
    reaction: 'L→α+β+γ',
    te: LIM_TE,
    summary: modelSummary('limited', LIM_SPEC),
    regions: [
      region({
        id: 'plane', name: 'L→α+β+γ', phases: ['L', 'α', 'β', 'γ'], kind: '四相平面', f: 0,
        range: [LIM_TE, LIM_TE], exact: true, reaction: 'L→α+β+γ',
        shape: '四相共晶水平三角形，E (L) 位于三角内部，发生 L→α+β+γ 恒温反应。',
        recipe: ['fixed', [LIM_SPEC.tieTe.α, LIM_SPEC.tieTe.β, LIM_SPEC.tieTe.γ]],
      }),
    ],
    lines: eutecticArrows(LIM_SPEC),
    isotherms: [0.82, 0.72, 0.58],
    buttons: [0.74, 0.58, 0.47, 0.37, 0.32, 0.2],
    spec: LIM_SPEC,
  },
  {
    id: 'isomorph',
    name: '三元匀晶',
    reaction: null,
    te: null,
    summary: '液态、固态都完全互溶，只有 L、L+α、α 三个相区。',
    regions: [],
    lines: [],
    isotherms: [0.8, 0.7, 0.6, 0.5],
    buttons: [0.8, 0.7, 0.6, 0.5],
    spec: null,
    melt: ISO_MELT_DEFAULT,
  },
].map((model) => Object.freeze({ ...model, key: modelKey(model) }));


// 模型是不可变的值：温度在 spec（共晶）或 melt（匀晶）里。调温度用 withTemps 得到新模型，这里永远给默认的那个。
export function modelById(id) {
  const model = MODELS.find((item) => item.id === id);
  if (!model) throw new Error('没有这个模型');
  return model;
}

// 缓存键：模型 id 加上当前温度。同一个 id 不同温度的结果互不串。
function modelKey(model) {
  const temps = modelTemps(model);
  return temps ? `${model.id}@${Object.values(temps).map((v) => v.toFixed(4)).join(',')}` : model.id;
}

export const sectionCache = memo();
const SECTION_CACHE_MAX = 800;

export function rememberSection(key, rows) {
  sectionCache.delete(key);
  sectionCache.set(key, rows);
  // 冷却二分会造出只查一次的温度。不封顶的话，1/50 网格把堆撑满。
  if (sectionCache.size > SECTION_CACHE_MAX) sectionCache.delete(sectionCache.keys().next().value);
}

export function coolPhases(name) {
  if (name.includes('→')) {
    const [left, right] = name.split('→');
    return new Set([...left.split('+'), ...right.split('+')]);
  }
  return new Set(name.split('+'));
}

export function coolDelta(a, b) {
  const left = coolPhases(a);
  const right = coolPhases(b);
  let n = 0;
  for (const phase of left) if (!right.has(phase)) n += 1;
  for (const phase of right) if (!left.has(phase)) n += 1;
  return n;
}


const CURVE_STEPS = 12;

export function sameComp(p, q) {
  return Math.abs(p[0] - q[0]) < 1e-4 && Math.abs(p[1] - q[1]) < 1e-4 && Math.abs(p[2] - q[2]) < 1e-4;
}

function compKey(p) {
  return p.map((v) => v.toFixed(4)).join(',');
}

function edgeId(a, b) {
  const ka = compKey(a);
  const kb = compKey(b);
  return ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
}

function liquidCentroid(poly) {
  let area = 0;
  let x = 0;
  let y = 0;
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length];
    const cross = a[1] * b[2] - b[1] * a[2];
    area += cross;
    x += (a[1] + b[1]) * cross;
    y += (a[2] + b[2]) * cross;
  });
  if (Math.abs(area) < 1e-12) return null;
  x /= 3 * area;
  y /= 3 * area;
  return [1 - x - y, x, y];
}

function liquidusControl(start, end, center, polygon) {
  const mid = start.map((v, i) => (v + end[i]) / 2);
  const tangent = end.map((v, i) => v - start[i]);
  const length = Math.hypot(...tangent);
  if (!center || length < 1e-12) return mid;
  let normal = [tangent[2] - tangent[1], tangent[0] - tangent[2], tangent[1] - tangent[0]];
  const direction = Math.sign(normal.reduce((sum, v, i) => sum + v * (center[i] - mid[i]), 0));
  const scale = Math.hypot(...normal) || 1;
  normal = normal.map((v) => (v * direction) / scale);
  const cross = (a, b) => a[1] * b[2] - a[2] * b[1];
  const winding = Math.sign(polygon.reduce((sum, a, i) => sum + cross(a, polygon[(i + 1) % polygon.length]), 0));
  let distance = 0.08 * length;
  polygon.forEach((a, i) => {
    const edge = polygon[(i + 1) % polygon.length].map((v, j) => v - a[j]);
    const rate = winding * cross(edge, normal);
    if (rate < -1e-12) {
      const clearance = winding * cross(edge, mid.map((v, j) => v - a[j]));
      distance = Math.min(distance, Math.max(0, (clearance / -rate) * 0.9));
    }
  });
  return mid.map((v, i) => v + normal[i] * distance);
}

function quadSamples(start, control, end) {
  const out = [];
  for (let step = 0; step <= CURVE_STEPS; step += 1) {
    const u = step / CURVE_STEPS;
    const o = 1 - u;
    out.push([0, 1, 2].map((i) => o * o * start[i] + 2 * o * u * control[i] + u * u * end[i]));
  }
  return out;
}

// 只弯 L 和 L+α、L+β、L+γ 的公共边，朝液相重心，采样写进多边形。三相三角形保持直线。
export function curveLiquidus(rows) {
  const liquid = rows.find((row) => row.name === 'L');
  if (!liquid || liquid.polygon.length < 3) return rows;
  // 液相区在 TE 上方整块缩向 E。顶点间距落进 sameComp 的 1e-4 后弧会接到别的边上；整块不到 1e-3 时弓高不到 1e-4，不弯。
  if ([0, 1, 2].every((k) => Math.max(...liquid.polygon.map((p) => p[k])) - Math.min(...liquid.polygon.map((p) => p[k])) < 1e-3)) return rows;
  const partners = rows.filter((row) => row.name === 'L+α' || row.name === 'L+β' || row.name === 'L+γ');
  if (!partners.length) return rows;
  const center = liquidCentroid(liquid.polygon);
  const arcs = new Map();
  for (let i = 0; i < liquid.polygon.length; i += 1) {
    const a = liquid.polygon[i];
    const b = liquid.polygon[(i + 1) % liquid.polygon.length];
    const partner = partners.find((row) => row.polygon.some((p, k) => {
      const q = row.polygon[(k + 1) % row.polygon.length];
      return (sameComp(p, a) && sameComp(q, b)) || (sameComp(p, b) && sameComp(q, a));
    }));
    if (!partner) continue;
    const forward = compKey(a) <= compKey(b);
    const start = forward ? a : b;
    const end = forward ? b : a;
    arcs.set(edgeId(a, b), quadSamples(start, liquidusControl(start, end, center, liquid.polygon), end));
  }
  if (!arcs.size) return rows;
  const rebuild = (poly) => {
    const out = [];
    for (let i = 0; i < poly.length; i += 1) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const arc = arcs.get(edgeId(a, b));
      if (!arc) {
        out.push(a.slice());
        continue;
      }
      const seq = sameComp(arc[0], a) ? arc : [...arc].reverse();
      for (let k = 0; k < seq.length - 1; k += 1) out.push(seq[k].slice());
    }
    return out;
  };
  liquid.polygon = rebuild(liquid.polygon);
  for (const row of partners) row.polygon = rebuild(row.polygon);
  return rows;
}

export const INSOL_DEFAULT = Object.freeze({ A: 0.94, B: 0.88, C: 0.91, ab: 0.48, bc: 0.38, ca: 0.66, te: 0.28 });
export const LIM_DEFAULT = Object.freeze({ A: 0.94, B: 0.88, C: 0.91, ab: 0.52, bc: 0.42, ca: 0.66, te: 0.32 });
const DEFAULT_ISOTHERMS = {
  insoluble: [0.8, 0.7, 0.6],
  limited: [0.82, 0.72, 0.58],
  isomorph: [0.8, 0.7, 0.6, 0.5],
};
const DEFAULT_BUTTONS = {
  insoluble: [0.53, 0.44, 0.34, 0.28, 0.18],
  limited: [0.74, 0.58, 0.47, 0.37, 0.32, 0.2],
  isomorph: [0.8, 0.7, 0.6, 0.5],
};
const MELT_MIN = 0.2;
const MELT_MAX = 0.98;
// 熔点在 0.72–0.98 内任意组合，推出的 e、E 都满足 TE+0.04 ≤ e ≤ 熔点−0.04，部分互溶的 E 留在 abc 内（见 ternary-params.test.js）。
const EUTECTIC_MELT_MIN = 0.72;
const round3 = (v) => Math.round(v * 1000) / 1000;
const clampTemp = (v, lo, hi) => Math.min(hi, Math.max(lo, round3(v)));

export function modelTemps(model) {
  if (model.melt) return { A: model.melt.A, B: model.melt.B, C: model.melt.C };
  const spec = model.spec;
  if (!spec) return null;
  return {
    A: spec.A,
    B: spec.B,
    C: spec.C,
    ab: spec.edges.ab.t,
    bc: spec.edges.bc.t,
    ca: spec.edges.ca.t,
    te: spec.te,
  };
}

export function isDefaultTemps(model) {
  const cur = modelTemps(model);
  if (!cur) return true;
  const id = model.id;
  const def = id === 'insoluble' ? INSOL_DEFAULT : id === 'limited' ? LIM_DEFAULT : ISO_MELT_DEFAULT;
  return Object.keys(def).every((k) => Math.abs(cur[k] - def[k]) < 1e-4);
}

export function getModelTempBounds(id) {
  if (id === 'isomorph') {
    return { A: [MELT_MIN, MELT_MAX], B: [MELT_MIN, MELT_MAX], C: [MELT_MIN, MELT_MAX] };
  }
  if (id !== 'insoluble' && id !== 'limited') return null;
  const range = [EUTECTIC_MELT_MIN, MELT_MAX];
  return { A: range, B: range, C: range };
}

function buildDynamicIsotherms(next) {
  const maxE = Math.max(next.ab, next.bc, next.ca);
  const minE = Math.min(next.ab, next.bc, next.ca);
  const maxM = Math.max(next.A, next.B, next.C);
  const candidates = [
    +(Math.min(maxM - 0.02, maxE + (maxM - maxE) * 0.72)).toFixed(2),
    +(Math.min(maxM - 0.04, maxE + (maxM - maxE) * 0.36)).toFixed(2),
    +((minE + next.te) / 2).toFixed(2),
  ];
  const out = [];
  for (const t of candidates) {
    if (t > next.te + 0.01 && t < maxM - 0.005 && !out.some((v) => Math.abs(v - t) < 0.015)) {
      out.push(t);
    }
  }
  if (!out.length) {
    for (const u of [0.75, 0.5, 0.25]) {
      const t = +(next.te + (maxM - next.te) * u).toFixed(2);
      if (t > next.te + 0.005 && t < maxM - 0.005 && !out.includes(t)) out.push(t);
    }
  }
  return out.sort((a, b) => b - a);
}

function buildDynamicButtons(next) {
  const eDesc = [next.ab, next.bc, next.ca].sort((a, b) => b - a);
  const maxM = Math.max(next.A, next.B, next.C);
  const high = Math.min(MELT_MAX - 0.02, Math.max(eDesc[0] + 0.04, (maxM + eDesc[0]) / 2));
  const raw = [
    +high.toFixed(2),
    +((eDesc[0] + eDesc[1]) / 2).toFixed(2),
    +((eDesc[1] + eDesc[2]) / 2).toFixed(2),
    +((eDesc[2] + next.te) / 2).toFixed(2),
    +Math.max(0.04, next.te - 0.1).toFixed(2),
  ];
  const kept = [round3(next.te)];
  for (const t of raw) {
    if (t < 0.04 || t > MELT_MAX) continue;
    if (Math.abs(t - next.te) < 0.025) continue;
    if (kept.some((v) => Math.abs(v - t) < 0.025)) continue;
    kept.push(t);
  }
  return kept.sort((a, b) => b - a).slice(0, 6);
}

// 调温度：返回带新温度的新模型，原模型不动。共晶模型由熔点推出三元、二元共晶点和温度，再重排相区、等温线和按钮。
// 旧温度算出的缓存键里带着旧温度，不会被新模型读到；这里顺手清掉，免得拖动滑块时缓存越积越多。
export function withTemps(model, patch = {}, changedKey = null) {
  const id = model.id;
  if (id === 'isomorph') {
    const melt = Object.freeze(nextIsoMelt(model.melt, patch, changedKey));
    const next = { ...model, melt };
    if (isDefaultTemps(next)) {
      next.isotherms = DEFAULT_ISOTHERMS.isomorph.slice();
      next.buttons = DEFAULT_BUTTONS.isomorph.slice();
    } else {
      const lo = Math.min(melt.A, melt.B, melt.C);
      const hi = Math.max(melt.A, melt.B, melt.C);
      const levels = [];
      for (const u of [0.8, 0.6, 0.4, 0.2]) {
        const t = +(lo + (hi - lo) * u).toFixed(2);
        if (t > lo + 0.005 && t < hi - 0.005 && !levels.includes(t)) levels.push(t);
      }
      next.isotherms = levels;
      next.buttons = levels.slice();
    }
    clearMemos();
    return Object.freeze({ ...next, key: modelKey(next) });
  }
  if (!model.spec) return model;
  const spec = structuredClone(model.spec);
  for (const key of ['A', 'B', 'C']) {
    if (patch[key] != null && Number.isFinite(Number(patch[key]))) {
      spec[key] = clampTemp(Number(patch[key]), EUTECTIC_MELT_MIN, MELT_MAX);
    }
  }
  const base = EUTECTIC_BASE[id];
  const dT = [spec.A, spec.B, spec.C].map((t, k) => t - base.T[k]);
  const eut = eutecticShift(base.E, dT);
  spec.E = eut.x;
  spec.te = round3(base.te + eut.dt);
  for (const [k, edge] of Object.entries(base.edges)) {
    const r = eutecticShift(edge.e, dT);
    spec.edges[k].e = r.x;
    spec.edges[k].t = round3(edge.t + r.dt);
  }
  const next = { ...model, spec };
  const temps = modelTemps(next);
  const useDef = isDefaultTemps(next);
  const maxE = Math.max(temps.ab, temps.bc, temps.ca);
  const maxC = Math.max(temps.A, temps.B, temps.C);
  spec.top = useDef
    ? 0.7
    : round3(Math.min(0.96, Math.max(temps.te + 0.04, Math.min(maxC - 0.02, maxE + 0.04))));

  next.te = spec.te;
  next.summary = modelSummary(id, spec);
  next.lines = eutecticArrows(spec);
  if (id === 'insoluble') {
    next.regions = [
      region({
        id: 'solid', name: 'α+β+γ', phases: ['α', 'β', 'γ'], kind: '三相', f: 1,
        range: [0, spec.te], open: 'end',
        shape: '共晶温度以下，整个成分三角形都是三个纯固相。',
        recipe: ['corners'],
      }),
      region({
        id: 'plane', name: 'L→α+β+γ', phases: ['L', 'α', 'β', 'γ'], kind: '四相平面', f: 0,
        range: [spec.te, spec.te], exact: true, reaction: 'L→α+β+γ',
        shape: '水平三角形。液相同时变成三个固相，自由度是 0。',
        recipe: ['corners'],
      }),
      ...highLiquid('i', '二元共晶温度以上，中间是液相，三个角是初晶和液相。', spec.top),
      ...valleyBands('i', spec.te, spec.top),
    ];
  } else if (id === 'limited') {
    next.regions = [{ ...model.regions[0], range: [spec.te, spec.te] }, ...model.regions.slice(1)];
  }

  next.isotherms = useDef ? DEFAULT_ISOTHERMS[id].slice() : buildDynamicIsotherms(temps);
  next.buttons = useDef ? DEFAULT_BUTTONS[id].slice() : buildDynamicButtons(temps);
  clearMemos();
  return Object.freeze({ ...next, key: modelKey(next) });
}
