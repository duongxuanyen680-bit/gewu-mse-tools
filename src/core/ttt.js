// 共析碳钢（w(C)≈0.77%）过冷奥氏体的等温转变（TTT）和连续冷却转变（CCT）。
// 取点和出处见 qa/ttt-check.md。

export const A1 = 727;
export const MS = 230;
export const MF = -50;
export const T_ROOM = 20;
// 连续冷却时珠光体转变中止的温度（K 线）。共析碳钢连续冷却不出贝氏体。
export const T_STOP = 500;
// Koistinen–Marburger：f = 1 − exp(−0.011 (Ms − T))
const KM = 0.011;
const LN99 = Math.log(0.99);

// [温度 / °C, 转变开始(1%) / s, 转变终了(99%) / s]，温度从低到高。
const ISO = [
  [250, 300, 20000],
  [300, 80, 3000],
  [350, 22, 600],
  [400, 7, 150],
  [450, 2.8, 40],
  [500, 1.2, 12],
  [550, 0.9, 7],
  [600, 1.6, 12],
  [650, 7, 90],
  [675, 25, 350],
  [700, 150, 3000],
  [715, 1500, 60000],
];
const TS = ISO.map((r) => r[0]);
const LOG_START = ISO.map((r) => Math.log10(r[1]));
const LOG_GAP = ISO.map((r) => Math.log10(r[2] / r[1]));

export const PRODUCTS = [
  { id: 'P', name: '珠光体', lo: 650, hi: A1 },
  { id: 'S', name: '索氏体', lo: 600, hi: 650 },
  { id: 'T', name: '屈氏体', lo: 550, hi: 600 },
  { id: 'Bu', name: '上贝氏体', lo: 350, hi: 550 },
  { id: 'Bl', name: '下贝氏体', lo: MS, hi: 350 },
];

export function productAt(T) {
  return PRODUCTS.find((p) => T >= p.lo && T < p.hi) || null;
}

// 分段三次 Hermite，切线取相邻两点的割线；表外按端点斜率直线外推。
function hermite(xs, ys, x) {
  const n = xs.length;
  const slope = (j) => {
    const a = Math.max(0, j - 1);
    const b = Math.min(n - 1, j + 1);
    return (ys[b] - ys[a]) / (xs[b] - xs[a]);
  };
  if (x <= xs[0]) return ys[0] + slope(0) * (x - xs[0]);
  if (x >= xs[n - 1]) return ys[n - 1] + slope(n - 1) * (x - xs[n - 1]);
  let i = 0;
  while (x > xs[i + 1]) i += 1;
  const h = xs[i + 1] - xs[i];
  const s = (x - xs[i]) / h;
  return (2 * s ** 3 - 3 * s ** 2 + 1) * ys[i] + (s ** 3 - 2 * s ** 2 + s) * h * slope(i)
    + (-2 * s ** 3 + 3 * s ** 2) * ys[i + 1] + (s ** 3 - s ** 2) * h * slope(i + 1);
}

// Ms 与 A1 之间才有扩散型转变。Avrami 指数 n 由 1% 和 99% 两个时刻定出。
export function kinetics(T) {
  if (!(T > MS && T < A1)) return null;
  const ts = 10 ** hermite(TS, LOG_START, T);
  const gap = Math.max(0.3, hermite(TS, LOG_GAP, T));
  const n = Math.log(Math.log(0.01) / LN99) / (gap * Math.LN10);
  return { ts, tf: ts * 10 ** gap, n };
}

// 等温 t 秒后的转变量 X = 1 − exp(−k tⁿ)，写成以 ts 为基准的形式。
export function isoFraction(T, t) {
  const kin = kinetics(T);
  if (!kin || !(t > 0)) return 0;
  return 1 - 0.99 ** ((t / kin.ts) ** kin.n);
}

// 等温转变量达到 X 所需的时间。
export function isoTime(T, X) {
  const kin = kinetics(T);
  if (!kin) return null;
  return kin.ts * (Math.log(1 - X) / LN99) ** (1 / kin.n);
}

// 冷到 T 时，剩余奥氏体里变成马氏体的份额。只看温度，与时间无关。
export function martensite(T) {
  return T >= MS ? 0 : 1 - Math.exp(-KM * (MS - T));
}

// 已有 X 的扩散型产物，其余奥氏体淬到室温。
function roomParts(name, X) {
  const m = (1 - X) * martensite(T_ROOM);
  return [[name, X * 100], ['马氏体', m * 100], ['残余奥氏体', (1 - X - m) * 100]]
    .filter((row) => row[0] && row[1] >= 0.05);
}

// 淬到 T 等温 t 秒，再淬到室温。
export function hold(T, t) {
  const kin = kinetics(T);
  const product = kin ? productAt(T) : null;
  const X = isoFraction(T, t);
  return { kin, product, X, parts: roomParts(product?.name, X) };
}

// 从 A1 起以恒速 rate（°C/s）冷却。按叠加法则把等温动力学一小段一小段接起来，
// 到 K 线为止；之后剩余奥氏体一直过冷到 Ms 以下。
export function cool(rate) {
  const dT = 0.5;
  const samples = [];
  let X = 0;
  let start = null;
  let finish = null;
  for (let T = A1 - dT; T >= T_STOP; T -= dT) {
    const { ts, n } = kinetics(T);
    const done = ts * (Math.log(1 - X) / LN99) ** (1 / n);
    X = 1 - 0.99 ** (((done + dT / rate) / ts) ** n);
    const t = (A1 - T) / rate;
    samples.push([t, T, X]);
    if (!start && X >= 0.01) start = { t, T };
    if (!finish && X >= 0.99) finish = { t, T };
  }
  if (X < 0.01) X = 0;
  if (finish) X = 1;
  const half = samples.find((s) => s[2] >= X / 2);
  // 连续冷却得到的都是珠光体类组织，转变温度越低片层越细。
  const product = X > 0 ? productAt(Math.max(550, half[1])) : null;
  return { rate, X, start, finish, product, samples, parts: roomParts(product?.name, X) };
}

let cctCache = null;
// CCT 的开始线、终了线：扫一遍冷却速度，把各条冷却曲线上 1% 和 99% 的点连起来。
export function cctCurves() {
  if (cctCache) return cctCache;
  const start = [];
  const finish = [];
  for (let e = -2.5; e <= 3; e += 0.05) {
    const r = cool(10 ** e);
    if (r.start) start.push([r.start.t, r.start.T]);
    if (r.finish) finish.push([r.finish.t, r.finish.T]);
  }
  // 两条线都收在 K 线上，端点就是两个临界冷速到达 K 线的时刻。
  const { upper, lower } = criticalRates();
  start.push([(A1 - T_STOP) / upper, T_STOP]);
  finish.push([(A1 - T_STOP) / lower, T_STOP]);
  cctCache = { start, finish };
  return cctCache;
}

function rateWhere(X) {
  let lo = -2;
  let hi = 4;
  for (let i = 0; i < 40; i += 1) {
    const mid = (lo + hi) / 2;
    if (cool(10 ** mid).samples.at(-1)[2] >= X) lo = mid;
    else hi = mid;
  }
  return 10 ** lo;
}

let ratesCache = null;
// upper：再快就完全不出珠光体（上临界冷却速度 v_c）；lower：再慢就全部是珠光体（v_c′）。
export function criticalRates() {
  ratesCache ||= { upper: rateWhere(0.01), lower: rateWhere(0.99) };
  return ratesCache;
}
