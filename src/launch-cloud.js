import { A1, MS, MF, kinetics } from './core/ttt.js';

// 启动页的粒子云：同一批粒子，选哪个模块就重排成那个模块的形态。
// 每个形态都是 COUNT 个点，坐标落在 [-1.2, 1.2]³；第四个数是 1 表示强调点（取模块的回火色），第五个数是粒径权重。
export const COUNT = 2400;

const TAU = Math.PI * 2;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const BANDS = 7;

// 与 src/core/fec.js 完全一致的铁碳相图特征点与相界参数（内联常量，避免首屏启动页拉取整包相图计算模块）。
export const FEC_POINTS = {
  A: { c: 0, t: 1538 },
  B: { c: 0.53, t: 1495 },
  H: { c: 0.09, t: 1495 },
  J: { c: 0.17, t: 1495 },
  N: { c: 0, t: 1394 },
  G: { c: 0, t: 912 },
  D: { c: 6.69, t: 1227 },
  C: { c: 4.3, t: 1148 },
  E: { c: 2.11, t: 1148 },
  F: { c: 6.69, t: 1148 },
  S: { c: 0.77, t: 727 },
  P: { c: 0.0218, t: 727 },
  K: { c: 6.69, t: 727 },
  Q: { c: 0.0008, t: 20 },
};

const FEC_BOUNDARIES = [
  ['AB', 'A', 'B', 0, 0, 28],
  ['BC', 'B', 'C', 1.489, -0.144, 250],
  ['CD', 'C', 'D', -1.2, -1.2, 135],
  ['AH', 'A', 'H', 0, 0, 16],
  ['HN', 'H', 'N', 0, 0, 22],
  ['NJ', 'N', 'J', 0, 0, 22],
  ['JE', 'J', 'E', 0, 0, 165],
  ['GS', 'G', 'S', -0.309, -0.238, 105],
  ['GP', 'G', 'P', 0, 0, 42],
  ['ES', 'E', 'S', -0.69, 0.654, 175],
  ['PQ', 'P', 'Q', 0, 0, 48],
];

export function fecCurveAt(from, to, bow, tilt, t) {
  const p0 = FEC_POINTS[from];
  const p1 = FEC_POINTS[to];
  const u = Math.min(1, Math.max(0, (t - p0.t) / (p1.t - p0.t)));
  return p0.c + (p1.c - p0.c) * u + u * (1 - u) * (bow + tilt * u);
}

// 固定种子的随机数：同一个形态每次都长一样，测试也稳。
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function clampCoord(v) {
  return Math.max(-1.18, Math.min(1.18, v));
}

function builder(seed) {
  const rand = rng(seed);
  const pts = [];
  const put = (x, y, z, acc = 0, w = 1) => {
    pts.push([clampCoord(x), clampCoord(y), clampCoord(z), acc ? 1 : 0, w]);
  };
  // 等距排布直线段，棱线与坐标轴笔直锐利。
  const edge = (a, b, n, acc = 0, w = 1, closed = false) => {
    if (n <= 0) return;
    for (let i = 0; i < n; i += 1) {
      const t = closed ? (n > 1 ? i / (n - 1) : 0.5) : (i + 0.5) / n;
      put(
        a[0] + (b[0] - a[0]) * t,
        a[1] + (b[1] - a[1]) * t,
        a[2] + (b[2] - a[2]) * t,
        acc,
        w,
      );
    }
  };
  // 按三维弧长均匀重采样折线，保证曲率变化大的鼻尖和平直段密度一致。
  const curve = (poly, n, acc = 0, w = 1) => {
    if (!poly.length || n <= 0) return;
    if (poly.length === 1) {
      for (let i = 0; i < n; i += 1) put(poly[0][0], poly[0][1], poly[0][2], acc, w);
      return;
    }
    const cum = new Float64Array(poly.length);
    for (let i = 1; i < poly.length; i += 1) {
      const a = poly[i - 1];
      const b = poly[i];
      cum[i] = cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    }
    const total = cum[poly.length - 1];
    if (total < 1e-9) {
      for (let i = 0; i < n; i += 1) put(poly[0][0], poly[0][1], poly[0][2], acc, w);
      return;
    }
    let k = 0;
    for (let i = 0; i < n; i += 1) {
      const s = ((i + 0.5) / n) * total;
      while (k < poly.length - 2 && cum[k + 1] < s) k += 1;
      const segLen = cum[k + 1] - cum[k];
      const t = segLen > 1e-9 ? (s - cum[k]) / segLen : 0;
      const a = poly[k];
      const b = poly[k + 1];
      put(
        a[0] + (b[0] - a[0]) * t,
        a[1] + (b[1] - a[1]) * t,
        a[2] + (b[2] - a[2]) * t,
        acc,
        w,
      );
    }
  };
  // 黄金角斐波那契球面点阵：阵点与配位离子均匀饱满，无随机结块。
  const fibSphere = (c, r, n, acc = 0, w = 1) => {
    const phase = rand() * TAU;
    for (let i = 0; i < n; i += 1) {
      const u = 1 - (2 * (i + 0.5)) / n;
      const s = Math.sqrt(Math.max(0, 1 - u * u));
      const phi = phase + i * GOLDEN;
      put(c[0] + r * s * Math.cos(phi), c[1] + r * u, c[2] + r * s * Math.sin(phi), acc, w);
    }
  };
  // 平面黄金角圆盘：用于不变量特征点与正投影原子位。
  const disc = (c, r, n, acc = 1, w = 1.32) => {
    const phase = rand() * TAU;
    put(c[0], c[1], c[2], acc, w * 1.08);
    for (let i = 1; i < n; i += 1) {
      const rr = r * Math.sqrt(i / (n - 0.5));
      const phi = phase + i * GOLDEN;
      put(c[0] + rr * Math.cos(phi), c[1] + rr * Math.sin(phi), c[2], acc, w);
    }
  };
  // 细杆小头三维箭头，与全站箭头规范一致。
  const arrow = (from, to, headLen, headRad, shaftN, headN, acc = 1, w = 1.18) => {
    const dx = to[0] - from[0];
    const dy = to[1] - from[1];
    const dz = to[2] - from[2];
    const L = Math.hypot(dx, dy, dz) || 1;
    const ux = dx / L;
    const uy = dy / L;
    const uz = dz / L;
    const base = [to[0] - ux * headLen, to[1] - uy * headLen, to[2] - uz * headLen];
    edge(from, base, shaftN, acc, w);
    let rx = Math.abs(ux) < 0.8 ? 1 : 0;
    let ry = Math.abs(ux) < 0.8 ? 0 : 1;
    const dot = rx * ux + ry * uy;
    rx -= dot * ux;
    ry -= dot * uy;
    const rz = -dot * uz;
    const rl = Math.hypot(rx, ry, rz) || 1;
    const px = rx / rl;
    const py = ry / rl;
    const pz = rz / rl;
    const qx = uy * pz - uz * py;
    const qy = uz * px - ux * pz;
    const qz = ux * py - uy * px;
    put(to[0], to[1], to[2], acc, w * 1.18);
    const ribs = 4;
    const perRib = Math.max(2, Math.floor((headN - 1) / (ribs + 1)));
    const ringN = Math.max(4, headN - 1 - ribs * perRib);
    for (let r = 0; r < ribs; r += 1) {
      const ang = (r * TAU) / ribs;
      const rim = [
        base[0] + headRad * (px * Math.cos(ang) + qx * Math.sin(ang)),
        base[1] + headRad * (py * Math.cos(ang) + qy * Math.sin(ang)),
        base[2] + headRad * (pz * Math.cos(ang) + qz * Math.sin(ang)),
      ];
      edge(to, rim, perRib, acc, w * 1.04);
    }
    for (let i = 0; i < ringN; i += 1) {
      const ang = (i * TAU) / ringN;
      put(
        base[0] + headRad * (px * Math.cos(ang) + qx * Math.sin(ang)),
        base[1] + headRad * (py * Math.cos(ang) + qy * Math.sin(ang)),
        base[2] + headRad * (pz * Math.cos(ang) + qz * Math.sin(ang)),
        acc,
        w,
      );
    }
  };
  // 凑成正好 COUNT 个，再按径向壳层 + 方位角做空间对应排序，切模块时如马氏体切变般协同过渡。
  const done = () => {
    let out = pts;
    if (out.length > COUNT) {
      const trimmed = [];
      for (let i = 0; i < COUNT; i += 1) {
        trimmed.push(out[Math.floor(((i + 0.5) * out.length) / COUNT)]);
      }
      out = trimmed;
    } else if (out.length < COUNT) {
      const base = out.length;
      let k = 0;
      while (out.length < COUNT) {
        const p = out[(k * 997 + 31) % base];
        k += 1;
        out.push([
          clampCoord(p[0] + (rand() - 0.5) * 0.004),
          clampCoord(p[1] + (rand() - 0.5) * 0.004),
          clampCoord(p[2] + (rand() - 0.5) * 0.004),
          p[3],
          p[4],
        ]);
      }
    }
    // 分层分位数空间最优匹配（12 个等数方位扇区 × 5 档等数径向环带 × 纵深 z）：
    // 消除不同形态内外密度差异导致的跨象限相位滑移，使切模块形变如局域马氏体切变般平滑就近落位。
    out.sort((a, b) => Math.atan2(a[1], a[0]) - Math.atan2(b[1], b[0]));
    const secSize = COUNT / 12; // 200
    const radSize = secSize / 5; // 40
    const ordered = [];
    for (let s = 0; s < 12; s += 1) {
      const sec = out.slice(s * secSize, (s + 1) * secSize);
      sec.sort((a, b) => Math.hypot(a[0], a[1]) - Math.hypot(b[0], b[1]));
      for (let q = 0; q < 5; q += 1) {
        const ring = sec.slice(q * radSize, (q + 1) * radSize);
        ring.sort((a, b) => a[2] - b[2]);
        ordered.push(...ring);
      }
    }
    return ordered;
  };
  return { rand, put, edge, curve, fibSphere, disc, arrow, done };
}

const SHAPES = {
  // 米勒：立方晶胞、(111) 晶面（三轴等截距 + ⟨110⟩ 晶面网格线）与 [111] 法向矢量。
  crystal() {
    const b = builder(11);
    const a = 0.72;
    const corner = (i) => [(i & 1 ? a : -a), (i & 2 ? a : -a), (i & 4 ? a : -a)];
    // 12 条晶胞棱线
    for (let i = 0; i < 8; i += 1) {
      for (const bit of [1, 2, 4]) {
        if (!(i & bit)) b.edge(corner(i), corner(i | bit), 90, 0, 0.94);
      }
    }
    // 原点 O = (-a,-a,-a) 的三个相邻截距顶点：A(100)、B(010)、C(001)；配合右前俯视镜头正对 (111) 面展开
    const O = [-a, -a, -a];
    const A = [a, -a, -a];
    const B = [-a, a, -a];
    const C = [-a, -a, a];
    const interceptSet = new Set([1, 2, 4]);
    for (let i = 0; i < 8; i += 1) {
      const acc = interceptSet.has(i) ? 1 : 0;
      b.fibSphere(corner(i), acc ? 0.048 : 0.04, acc ? 32 : 24, acc, acc ? 1.24 : 1.06);
    }
    // (111) 晶面外轮廓
    b.edge(A, B, 110, 1, 1.22);
    b.edge(B, C, 110, 1, 1.22);
    b.edge(C, A, 110, 1, 1.22);
    // (111) 面内三族 ⟨110⟩ 规则晶格线
    const lerp3 = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
    const pairs = [[A, B, C], [B, C, A], [C, A, B]];
    for (const [P0, P1, P2] of pairs) {
      for (let k = 1; k <= 8; k += 1) {
        const u = k / 9;
        const n = Math.max(6, Math.round((1 - u) * 38));
        b.edge(lerp3(P0, P2, u), lerp3(P1, P2, u), n, 1, 0.76);
      }
    }
    // 第二层平行 (111) 面细迹，直观交代面间距 d111
    const A2 = [a, a, -a];
    const B2 = [-a, a, a];
    const C2 = [a, -a, a];
    b.edge(A2, B2, 32, 0, 0.72);
    b.edge(B2, C2, 32, 0, 0.72);
    b.edge(C2, A2, 32, 0, 0.72);
    // (111) 垂足重心与 [111] 晶面法线箭头
    const G = [-a / 3, -a / 3, -a / 3];
    b.fibSphere(G, 0.032, 18, 1, 1.36);
    b.arrow(O, [0.82, 0.82, 0.82], 0.14, 0.052, 96, 52, 1, 1.22);
    return b.done();
  },

  // 吴氏：[001] 极射投影——参考球经纬网、赤道基圆、赤道面吴氏网圆弧，以及 {111} 上半球极点向南极的投影射线。
  stereo() {
    const b = builder(23);
    const R = 0.9;
    // 参考球 6 条完整子午大圆
    for (let k = 0; k < 6; k += 1) {
      const phi = (k * Math.PI) / 6;
      const cp = Math.cos(phi);
      const sp = Math.sin(phi);
      for (let i = 0; i < 118; i += 1) {
        const t = ((i + 0.5) / 118) * TAU;
        b.put(R * Math.sin(t) * cp, R * Math.cos(t), R * Math.sin(t) * sp, 0, 0.82);
      }
    }
    // 参考球 4 条纬线圈
    for (const [lat, n] of [[-60, 84], [-30, 112], [30, 112], [60, 84]]) {
      const l = (lat * Math.PI) / 180;
      const rl = R * Math.cos(l);
      const yl = R * Math.sin(l);
      for (let i = 0; i < n; i += 1) {
        const t = ((i + 0.5) / n) * TAU;
        b.put(rl * Math.cos(t), yl, rl * Math.sin(t), 0, 0.78);
      }
    }
    // 赤道投影面基圆（强调）与正交主直径
    for (let i = 0; i < 268; i += 1) {
      const t = (i / 268) * TAU;
      b.put(R * Math.cos(t), 0, R * Math.sin(t), 1, 1.24);
    }
    b.edge([-R, 0, 0], [R, 0, 0], 56, 0, 0.84);
    b.edge([0, 0, -R], [0, 0, R], 56, 0, 0.84);
    // 赤道面吴氏网经线大圆弧
    for (const deg of [22.5, 45, 67.5]) {
      const a = (deg * Math.PI) / 180;
      const sa = Math.sin(a);
      const ca = Math.cos(a);
      for (const sign of [-1, 1]) {
        const arc = [];
        for (let i = 0; i <= 40; i += 1) {
          const t = (i / 40) * Math.PI;
          const st = Math.sin(t);
          const denom = 1 + st * sa;
          arc.push([(R * Math.cos(t)) / denom, 0, (sign * R * st * ca) / denom]);
        }
        b.curve(arc, 48, 0, 0.75);
      }
    }
    // 赤道面吴氏网纬线小圆弧
    for (const deg of [30, 60]) {
      const beta = (deg * Math.PI) / 180;
      const cb = Math.cos(beta);
      const sb = Math.sin(beta);
      for (const sign of [-1, 1]) {
        const arc = [];
        for (let i = 0; i <= 36; i += 1) {
          const s = ((i / 36) - 0.5) * Math.PI;
          const uy = sb * Math.cos(s);
          const uz = sb * Math.sin(s);
          const denom = 1 + uy;
          arc.push([(sign * R * cb) / denom, 0, (R * uz) / denom]);
        }
        b.curve(arc, 38, 0, 0.75);
      }
    }
    // ⟨110⟩ 晶带轴对角迹线
    const dDiag = R * Math.SQRT1_2;
    b.edge([-dDiag, 0, -dDiag], [dDiag, 0, dDiag], 48, 1, 0.82);
    b.edge([-dDiag, 0, dDiag], [dDiag, 0, -dDiag], 48, 1, 0.82);
    // [001] 北极、南极投影中心 S 与 4 个上半球 {111} 极点及投影射线（收精球径确保互不贴叠）
    const S = [0, -R, 0];
    b.fibSphere([0, R, 0], 0.026, 16, 1, 1.3);
    b.fibSphere(S, 0.032, 18, 1, 1.34);
    b.fibSphere([0, 0, 0], 0.024, 14, 1, 1.34);
    const u111 = 1 / Math.sqrt(3);
    const pProj = R / (Math.sqrt(3) + 1);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const pole3d = [sx * R * u111, R * u111, sz * R * u111];
        const proj2d = [sx * pProj, 0, sz * pProj];
        b.fibSphere(pole3d, 0.031, 20, 1, 1.38);
        b.fibSphere(proj2d, 0.028, 20, 1, 1.42);
        b.edge(pole3d, S, 45, 1, 0.9);
      }
    }
    return b.done();
  },

  // 奥氏：铁碳相图（Fe–Fe3C），精确采样全套课本相界与等温反应线，共析线 PSK 与 S/E/C/J 特征点强调。
  'fe-c'() {
    const b = builder(37);
    const T0 = 500;
    const T1 = 1600;
    const mapP = (w, t, z = 0) => [
      (w / 6.69) * 2.24 - 1.12,
      ((t - T0) / (T1 - T0)) * 1.62 - 0.81,
      z,
    ];
    // 坐标边框与特征刻度
    b.edge(mapP(0, T0), mapP(0, T1), 155, 0, 0.94);
    b.edge(mapP(6.69, T0), mapP(6.69, T1), 155, 0, 0.94);
    b.edge(mapP(0, T0), mapP(6.69, T0), 185, 0, 0.92);
    for (const wc of [0.77, 2.11, 4.3]) {
      b.edge(mapP(wc, T0), mapP(wc, T0 - 24), 7, 0, 0.85);
    }
    for (const tc of [727, 912, 1148, 1394, 1495, 1538]) {
      b.edge(mapP(0, tc), mapP(-0.1, tc), 4, 0, 0.85);
    }
    // 精确采样各条相界曲线
    for (const [id, from, to, bow, tilt, count] of FEC_BOUNDARIES) {
      const p0 = FEC_POINTS[from];
      const p1 = FEC_POINTS[to];
      const lo = Math.max(T0, Math.min(p0.t, p1.t));
      const hi = Math.min(T1, Math.max(p0.t, p1.t));
      const poly = [];
      const steps = 48;
      for (let i = 0; i <= steps; i += 1) {
        const t = lo + ((hi - lo) * i) / steps;
        poly.push(mapP(fecCurveAt(from, to, bow, tilt, t), t));
      }
      const w = ['BC', 'CD', 'JE', 'ES', 'GS'].includes(id) ? 1.06 : 0.94;
      b.curve(poly, count, 0, w);
    }
    // 三条等温反应线：包晶 HJB（1495 °C）、共晶 ECF（1148 °C）、共析 PSK（727 °C，强调）
    b.edge(mapP(FEC_POINTS.H.c, 1495), mapP(FEC_POINTS.B.c, 1495), 36, 0, 0.98);
    b.edge(mapP(FEC_POINTS.E.c, 1148), mapP(FEC_POINTS.F.c, 1148), 225, 0, 1.08);
    b.edge(mapP(FEC_POINTS.P.c, 727), mapP(FEC_POINTS.K.c, 727), 330, 1, 1.24);
    // 两相区精细水平结线（L+γ 与 γ+Fe3C）
    for (const t of [1380, 1280, 1200]) {
      const cL = fecCurveAt('J', 'E', 0, 0, t);
      const cR = fecCurveAt('B', 'C', 1.489, -0.144, t);
      b.edge(mapP(cL, t, -0.01), mapP(cR, t, -0.01), 22, 0, 0.72);
    }
    for (const t of [1040, 930, 820]) {
      const cL = fecCurveAt('E', 'S', -0.69, 0.654, t);
      b.edge(mapP(cL, t, -0.01), mapP(6.69, t, -0.01), 22, 0, 0.72);
    }
    // 关键不变量特征点：S(0.77,727)、E(2.11,1148)、C(4.30,1148)、J(0.17,1495，收细不遮包晶区)
    b.disc(mapP(FEC_POINTS.S.c, FEC_POINTS.S.t, 0.008), 0.029, 48, 1, 1.44);
    b.disc(mapP(FEC_POINTS.E.c, FEC_POINTS.E.t, 0.008), 0.024, 34, 1, 1.38);
    b.disc(mapP(FEC_POINTS.C.c, FEC_POINTS.C.t, 0.008), 0.024, 34, 1, 1.38);
    b.disc(mapP(FEC_POINTS.J.c, FEC_POINTS.J.t, 0.008), 0.015, 14, 1, 1.34);
    return b.done();
  },

  // 鲍林：配位八面体 [MX6]，6 个斐波那契顶点阴离子、12 条八面体棱、中心阳离子与 6 根中心配位键。
  structures() {
    const b = builder(41);
    const r = 0.86;
    const ra = 0.158;
    const rc = 0.205;
    const v = [[r, 0, 0], [-r, 0, 0], [0, r, 0], [0, -r, 0], [0, 0, r], [0, 0, -r]];
    // 12 条八面体棱（两端退让至阴离子球面外缘）
    for (let i = 0; i < 6; i += 1) {
      for (let j = i + 1; j < 6; j += 1) {
        if (v[i].every((n, k) => n === -v[j][k])) continue;
        const dx = v[j][0] - v[i][0];
        const dy = v[j][1] - v[i][1];
        const dz = v[j][2] - v[i][2];
        const L = Math.hypot(dx, dy, dz);
        const pad = ra / L;
        const p0 = [v[i][0] + dx * pad, v[i][1] + dy * pad, v[i][2] + dz * pad];
        const p1 = [v[j][0] - dx * pad, v[j][1] - dy * pad, v[j][2] - dz * pad];
        b.edge(p0, p1, 56, 0, 0.88);
      }
    }
    // 6 个顶点阴离子斐波那契球面
    for (const p of v) b.fibSphere(p, ra, 156, 0, 1.02);
    // 6 根中心阳离子—阴离子配位键杆
    for (const p of v) {
      const ux = p[0] / r;
      const uy = p[1] / r;
      const uz = p[2] / r;
      const s0 = [ux * (rc + 0.012), uy * (rc + 0.012), uz * (rc + 0.012)];
      const s1 = [ux * (r - ra - 0.012), uy * (r - ra - 0.012), uz * (r - ra - 0.012)];
      b.edge(s0, s1, 52, 1, 0.98);
    }
    // 中心阳离子双层斐波那契球（外球面 + 致密核心）
    b.fibSphere([0, 0, 0], rc, 360, 1, 1.16);
    b.fibSphere([0, 0, 0], 0.08, 120, 1, 1.38);
    return b.done();
  },

  // 布拉维：2×2×2 面心立方（FCC）超晶胞——细线晶胞网格、27 个顶角阵点与 36 个面心强调阵点。
  lattice() {
    const b = builder(53);
    const a = 0.72;
    const rCorner = 0.052;
    const rFace = 0.056;
    const at = [-1, 0, 1];
    // 54 段超晶胞立方网格细线
    for (const i of at) {
      for (const j of at) {
        for (const k of [-1, 0]) {
          const z0 = k * a + rCorner;
          const z1 = (k + 1) * a - rCorner;
          b.edge([i * a, j * a, z0], [i * a, j * a, z1], 15, 0, 0.74);
          b.edge([i * a, z0, j * a], [i * a, z1, j * a], 15, 0, 0.74);
          b.edge([z0, i * a, j * a], [z1, i * a, j * a], 15, 0, 0.74);
        }
      }
    }
    // 27 个顶角阵点
    for (const i of at) {
      for (const j of at) {
        for (const k of at) {
          b.fibSphere([i * a, j * a, k * a], rCorner, 24, 0, 1.1);
        }
      }
    }
    // 36 个面心阵点
    const half = [-0.5, 0.5];
    for (const i of half) {
      for (const j of half) {
        for (const k of at) {
          for (const fc of [[i * a, j * a, k * a], [k * a, i * a, j * a], [j * a, k * a, i * a]]) {
            b.fibSphere(fc, rFace, 25, 1, 1.2);
            b.put(fc[0], fc[1], fc[2], 1, 1.44);
          }
        }
      }
    }
    for (const s of [-a, a]) {
      b.put(s, 0, 0, 1, 1.46);
      b.put(0, s, 0, 1, 1.46);
      b.put(0, 0, s, 1, 1.46);
    }
    return b.done();
  },

  // 柏氏：Volterra 刃型位错（⊥）高分辨晶格畸变场——上半晶 9 列、下半晶 8 列平滑收拢，前景晶面饰清晰原子盘，多余半原子面与 b 矢量强调。
  dislocation() {
    const b = builder(67);
    const d = 0.235;
    const dy = 0.22;
    const zSpan = 0.2;
    // 紧缩核半径使位错心两侧晶面弯曲（上挤下张、下方合拢）一眼可辨
    const atomXY = (xRef, y0) => {
      const phi = Math.atan2(xRef * 0.52, -y0); // y -> -∞ 为 0，y -> +∞ 为 ±π
      const r2 = (xRef * 0.65) ** 2 + y0 * y0 + 0.022;
      const ux = (d / TAU) * (phi + (xRef * 0.55 * (-y0)) / (1.35 * r2));
      const uy = -0.042 * Math.log(r2 / 0.85) - 0.02;
      return [xRef + ux, y0 + uy];
    };
    const cols = [-3.5, -2.5, -1.5, -0.5, 0.5, 1.5, 2.5, 3.5];
    const rows = [-3, -2, -1, 0, 1, 2, 3];

    // 前后两层连续弯曲的竖向原子面（8 列连续贯通晶面）
    for (const [z, wLine] of [[zSpan, 0.92], [-zSpan, 0.72]]) {
      for (const c of cols) {
        const poly = [];
        for (let s = 0; s <= 32; s += 1) {
          const y0 = (-3 + (6 * s) / 32) * dy;
          const [x, y] = atomXY(c * d, y0);
          poly.push([x, y, z]);
        }
        b.curve(poly, 34, 0, wLine);
      }
    }
    // 前景层横向晶面键连线（上半晶穿过多余半原子面，下半晶直接跨过位错心下方）
    for (const r of rows) {
      const y0 = r * dy;
      const poly = [];
      for (const c of cols) {
        const [x, y] = atomXY(c * d, y0);
        poly.push([x, y, zSpan]);
        if (c === -0.5 && r >= 1) {
          const [, yc] = atomXY(0.001, y0);
          poly.push([0, yc + 0.015, zSpan]);
        }
      }
      b.curve(poly, 34, 0, 0.76);
    }
    // 56 个正常晶格格位：前景清晰圆原子盘 + 沿位错线方向 z 的三维原子列连杆
    for (const c of cols) {
      for (const r of rows) {
        const [x, y] = atomXY(c * d, r * dy);
        b.disc([x, y, zSpan], 0.02, 11, 0, 1.18);
        b.put(x, y, -zSpan, 0, 1.08);
        b.edge([x, y, -zSpan + 0.03], [x, y, zSpan - 0.03], 5, 0, 0.78);
      }
    }
    // 滑移面（y ≈ -0.08）水平迹线
    const ySlip = atomXY(0.5 * d, -0.42 * dy)[1];
    b.edge([-1.04, ySlip, 0], [1.04, ySlip, 0], 68, 0, 0.74);

    // 强调：多余半原子面（x = 0, r = 1, 2, 3）前后双脊、沿 z 原子列与前景亮原子盘
    const yCore = atomXY(0.001, 0.32 * dy)[1];
    const yTop = atomXY(0.001, 3 * dy)[1] + 0.015;
    b.edge([0, yCore, zSpan], [0, yTop, zSpan], 46, 1, 1.24);
    b.edge([0, yCore, -zSpan], [0, yTop, -zSpan], 38, 1, 0.96);
    for (const r of [1, 2, 3]) {
      const yr = atomXY(0.001, r * dy)[1] + 0.015;
      b.disc([0, yr, zSpan], 0.025, 18, 1, 1.38);
      b.disc([0, yr, -zSpan], 0.018, 8, 1, 1.12);
      b.edge([0, yr, -zSpan], [0, yr, zSpan], 18, 1, 1.12);
    }
    // 强调：位错心线 ξ（沿 z 轴）与鲜明的 ⊥ 刃型位错记号
    b.disc([0, yCore, zSpan], 0.028, 22, 1, 1.46);
    b.edge([0, yCore, -0.28], [0, yCore, 0.28], 58, 1, 1.38, true);
    b.edge([-0.15, yCore - 0.012, zSpan], [0.15, yCore - 0.012, zSpan], 46, 1, 1.36, true);
    // 强调：下方柏氏矢量 b 细杆箭头（长等于一个面间距 d，指向右）
    b.arrow([-0.22, -0.88, 0.08], [0.22, -0.88, 0.08], 0.085, 0.034, 52, 28, 1, 1.22);
    return b.done();
  },

  // 吉布斯：三元共晶立体相图——成分三角棱柱、等温流线液相面、二元共晶水平线、三条二元共晶界线谷（e1E/e2E/e3E）汇于三元共晶点 E 及共晶四相平面。
  ternary() {
    const b = builder(79);
    const y0 = -0.68;
    // 适度收拢半径以兼顾窄屏竖向净空；A 左前、B 右前、C 后高顶，镜头从前上方无遮挡俯视三元共晶盆地
    const V = [
      [-0.82, y0, 0.42],
      [0.82, y0, 0.42],
      [0, y0, -1.0],
    ];
    const mix = (w0, w1, w2) => [
      V[0][0] * w0 + V[1][0] * w1 + V[2][0] * w2,
      y0,
      V[0][2] * w0 + V[1][2] * w1 + V[2][2] * w2,
    ];
    const Tmelt = [0.58, 0.48, 0.72];
    const wE = [0.36, 0.38, 0.26];
    const yE = -0.22;
    const binW = [
      [0.47, 0.53, 0],
      [0, 0.56, 0.44],
      [0.54, 0, 0.46],
    ];
    const binY = [0.06, 0.11, 0.16];

    // 底面吉布斯成分三角形与 ¼ 等成分网格 + 三根纯组元温度立柱
    for (let k = 0; k < 3; k += 1) {
      b.edge(V[k], V[(k + 1) % 3], 78, 0, 1.0);
      b.edge(V[k], [V[k][0], Tmelt[k], V[k][2]], 60, 0, 0.96);
      b.fibSphere([V[k][0], Tmelt[k], V[k][2]], 0.03, 18, 0, 1.18);
    }
    for (const q of [0.25, 0.5, 0.75]) {
      b.edge(mix(q, 1 - q, 0), mix(q, 0, 1 - q), 32, 0, 0.72);
      b.edge(mix(1 - q, q, 0), mix(0, q, 1 - q), 32, 0, 0.72);
      b.edge(mix(1 - q, 0, q), mix(0, 1 - q, q), 32, 0, 0.72);
    }

    const pureW = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    const evalSheet = (k, s, t) => {
      const eR = binW[k];
      const yR = binY[k];
      const eL = binW[(k + 2) % 3];
      const yL = binY[(k + 2) % 3];
      const pW = pureW[k];
      const b00 = (1 - s) * (1 - t);
      const b10 = s * (1 - t);
      const b01 = (1 - s) * t;
      const b11 = s * t;
      const w0 = pW[0] * b00 + eR[0] * b10 + eL[0] * b01 + wE[0] * b11;
      const w1 = pW[1] * b00 + eR[1] * b10 + eL[1] * b01 + wE[1] * b11;
      const w2 = pW[2] * b00 + eR[2] * b10 + eL[2] * b01 + wE[2] * b11;
      const xy = mix(w0, w1, w2);
      const dome = 0.075 * (s * (1 - s) * (1 - t) + t * (1 - t) * (1 - s));
      const valleySag = -0.04 * (s * s * t * (1 - t) + t * t * s * (1 - s));
      const y = Tmelt[k] * b00 + yR * b10 + yL * b01 + yE * b11 + dome + valleySag;
      return [xy[0], y, xy[2]];
    };

    // 棱柱三个侧面的 6 条二元液相线 + 3 个二元共晶特征点
    for (let k = 0; k < 3; k += 1) {
      const rPoly = [];
      const lPoly = [];
      for (let i = 0; i <= 32; i += 1) {
        const u = i / 32;
        rPoly.push(evalSheet(k, u, 0));
        lPoly.push(evalSheet(k, 0, u));
      }
      b.curve(rPoly, 50, 0, 1.04);
      b.curve(lPoly, 50, 0, 1.04);
      b.fibSphere(evalSheet(k, 1, 0), 0.025, 14, 1, 1.26);
    }

    // 三片液相面上的等温截线流线（T = const）
    const isoLevels = [-0.13, -0.04, 0.05, 0.14, 0.23, 0.32, 0.41, 0.5, 0.6];
    const isoContours = [];
    let totalIsoLen = 0;
    for (let k = 0; k < 3; k += 1) {
      for (const hIso of isoLevels) {
        const arc = [];
        const rays = 36;
        for (let r = 0; r <= rays; r += 1) {
          const theta = (r / rays) * (Math.PI / 2);
          const cs = Math.cos(theta);
          const sn = Math.sin(theta);
          const uMax = 1 / Math.max(cs, sn);
          const pStart = evalSheet(k, 0, 0);
          const pEnd = evalSheet(k, cs * uMax, sn * uMax);
          if (pStart[1] < hIso || pEnd[1] > hIso) continue;
          let lo = 0;
          let hi = uMax;
          for (let it = 0; it < 14; it += 1) {
            const mid = (lo + hi) * 0.5;
            if (evalSheet(k, cs * mid, sn * mid)[1] > hIso) lo = mid;
            else hi = mid;
          }
          const u = (lo + hi) * 0.5;
          arc.push(evalSheet(k, cs * u, sn * u));
        }
        if (arc.length >= 3) {
          let L = 0;
          for (let m = 1; m < arc.length; m += 1) {
            L += Math.hypot(
              arc[m][0] - arc[m - 1][0],
              arc[m][1] - arc[m - 1][1],
              arc[m][2] - arc[m - 1][2],
            );
          }
          if (L > 0.04) {
            isoContours.push({ arc, L });
            totalIsoLen += L;
          }
        }
      }
    }
    let remIso = 760;
    isoContours.forEach((item, idx) => {
      const n = idx === isoContours.length - 1
        ? remIso
        : Math.max(8, Math.round((item.L / totalIsoLen) * 760));
      remIso = Math.max(0, remIso - n);
      b.curve(item.arc, n, 0, 0.82);
    });

    // 强调：三条二元共晶界线谷（e01->E、e12->E、e20->E）汇入三元共晶点 E，并投向底面成分三角形
    for (let k = 0; k < 3; k += 1) {
      const valley = [];
      for (let i = 0; i <= 32; i += 1) valley.push(evalSheet(k, 1, i / 32));
      b.curve(valley, 96, 1, 1.24);
      // 底面投影谷迹，呼应三元相图多面体与平面投影联动
      const proj0 = evalSheet(k, 1, 0);
      const proj1 = evalSheet(k, 1, 1);
      b.edge([proj0[0], y0, proj0[2]], [proj1[0], y0, proj1[2]], 28, 1, 0.78);
    }
    const Epos = evalSheet(0, 1, 1);
    b.fibSphere(Epos, 0.04, 38, 1, 1.46);
    b.edge(Epos, [Epos[0], y0, Epos[2]], 28, 1, 0.84);
    b.fibSphere([Epos[0], y0, Epos[2]], 0.024, 14, 1, 1.32);

    // 强调：T = yE 处的四相共晶水平结线三角形（α-β-γ，内含共晶点 E 与三条共轭结线 E-α/β/γ）
    const tie = [
      mix(0.76, 0.12, 0.12),
      mix(0.12, 0.76, 0.12),
      mix(0.12, 0.12, 0.76),
    ].map((p) => [p[0], yE, p[2]]);
    for (let k = 0; k < 3; k += 1) {
      b.edge(tie[k], tie[(k + 1) % 3], 64, 1, 0.92);
      b.edge(Epos, tie[k], 24, 1, 0.76);
      b.fibSphere(tie[k], 0.022, 10, 1, 1.2);
    }
    return b.done();
  },

  // 贝氏：共析钢过冷奥氏体等温转变 C 曲线（TTT）——弧长均匀的 ts/tf 曲线、A1、强调的 Ms 线、鼻尖焦点与带箭头的上临界冷却曲线 vc。
  ttt() {
    const b = builder(83);
    const mapT = (t, T, z = 0) => [
      ((Math.log10(t) + 1) / 6) * 2.24 - 1.12,
      ((T + 100) / 900) * 1.62 - 0.81,
      z,
    ];
    // 坐标轴与对数时间 / 温度刻度
    b.edge(mapT(0.1, -100), mapT(0.1, 800), 160, 0, 0.94);
    b.edge(mapT(0.1, -100), mapT(1e5, -100), 190, 0, 0.94);
    for (let e = 0; e <= 5; e += 1) {
      const t = 10 ** e;
      b.edge(mapT(t, -100), mapT(t, -122), 5, 0, 0.84);
    }
    for (const tc of [0, 200, 400, 600, A1]) {
      b.edge(mapT(0.1, tc), mapT(0.072, tc), 4, 0, 0.84);
    }
    // A1（727 °C）、Mf（−50 °C）与强调的 Ms（230 °C）等温线
    b.edge(mapT(0.1, A1), mapT(1e5, A1), 210, 0, 0.96);
    b.edge(mapT(0.1, MF), mapT(1e5, MF), 90, 0, 0.76);
    b.edge(mapT(0.1, MS), mapT(1e5, MS), 285, 1, 1.22);

    // 细密采样 core/ttt.js 的 ts（1%）、t50（50%）与 tf（99%），再按弧长均匀重采样
    const startPoly = [];
    const midPoly = [];
    const finishPoly = [];
    for (let T = MS + 2; T <= A1 - 3; T += 0.5) {
      const kin = kinetics(T);
      if (!kin) continue;
      if (kin.ts <= 1e5) startPoly.push(mapT(kin.ts, T));
      const t50 = Math.sqrt(kin.ts * kin.tf);
      if (t50 <= 1e5) midPoly.push(mapT(t50, T, -0.008));
      if (kin.tf <= 1e5) finishPoly.push(mapT(kin.tf, T));
    }
    b.curve(startPoly, 445, 0, 1.14);
    b.curve(finishPoly, 425, 0, 1.08);
    b.curve(midPoly, 190, 0, 0.74);

    // 珠光体 / 索氏体 / 上贝氏体 / 下贝氏体等温转变阶梯横档
    for (const T of [650, 550, 450, 330]) {
      const kin = kinetics(T);
      if (kin && kin.tf <= 1e5) b.edge(mapT(kin.ts, T, -0.01), mapT(kin.tf, T, -0.01), 25, 0, 0.74);
    }

    // 强调：C 曲线鼻尖（550 °C, 0.9 s）焦点圆盘 + 带冷却方向箭头的上临界淬火冷却曲线 vc
    const noseKin = kinetics(550);
    b.disc(mapT(noseKin.ts, 550, 0.008), 0.026, 38, 1, 1.44);
    const vc = (A1 - 550) / (noseKin.ts * 0.94);
    const coolPoly = [];
    for (let i = 0; i <= 80; i += 1) {
      const T = A1 - 12 - ((A1 - 12 - (-36)) * i) / 80;
      const t = Math.max(0.1, (A1 - T) / vc);
      coolPoly.push(mapT(t, T, 0.006));
    }
    b.curve(coolPoly, 200, 1, 1.04);
    const tailFrom = coolPoly[coolPoly.length - 1];
    const tailTip = mapT((A1 - (-72)) / vc, -72, 0.006);
    b.arrow(tailFrom, tailTip, 0.058, 0.022, 8, 18, 1, 1.12);
    return b.done();
  },
};

export function shape(hash) {
  return (SHAPES[hash] || SHAPES.crystal)();
}

// 各形态的最佳金相观察姿态：[基准偏航角, 摆动幅度, 基准俯仰角]。
// crystal 取负偏航使镜头落入 (+x,+y,+z) 象限，正对 (111) 晶面与 [111] 法向；stereo 控制偏航避免极点贴叠。
const VIEW = {
  crystal: [-0.32, 0.24, -0.28],
  stereo: [0.16, 0.26, -0.34],
  'fe-c': [0.03, 0.22, -0.07],
  structures: [0.38, 0.48, -0.28],
  lattice: [0.35, 0.42, -0.3],
  dislocation: [0.08, 0.18, -0.12],
  ternary: [0.18, 0.38, -0.34],
  ttt: [-0.03, 0.22, -0.07],
};

function parseRgb(str, fallback) {
  if (!str) return fallback;
  const c = str.trim().toLowerCase();
  if (c.startsWith('#')) {
    if (c.length >= 7) {
      const r = parseInt(c.slice(1, 3), 16);
      const g = parseInt(c.slice(3, 5), 16);
      const b = parseInt(c.slice(5, 7), 16);
      if (Number.isFinite(r + g + b)) return [r, g, b];
    } else if (c.length === 4) {
      const r = parseInt(c[1] + c[1], 16);
      const g = parseInt(c[2] + c[2], 16);
      const b = parseInt(c[3] + c[3], 16);
      if (Number.isFinite(r + g + b)) return [r, g, b];
    }
  }
  const m = c.match(/^rgba?\(([^)]+)\)$/);
  if (m) {
    const nums = m[1].trim().split(/[\s,/]+/).slice(0, 3).map(Number);
    if (nums.length === 3 && nums.every(Number.isFinite)) return nums;
  }
  const srgb = c.match(/^color\(srgb\s+([^\s)]+)\s+([^\s)]+)\s+([^\s)/]+)/);
  if (srgb) {
    const nums = srgb.slice(1, 4).map((v) => Math.round(Number(v) * 255));
    if (nums.every(Number.isFinite)) return nums;
  }
  return fallback;
}

function rgbCss(rgb) {
  return `rgb(${Math.round(rgb[0])}, ${Math.round(rgb[1])}, ${Math.round(rgb[2])})`;
}

// 在 canvas 上画粒子云。center() 给出形态中心和半径（CSS 像素），colors() 给出 [普通色, 强调色]。
// 拿不到 2D 上下文（比如测试环境）就什么都不做。
export function cloud(canvas, { center, colors, still }) {
  const g = canvas.getContext?.('2d');
  const noop = { morph() {}, tilt() {}, redraw() {} };
  if (!g) return noop;

  const pos = new Float32Array(COUNT * 3);
  const ease = new Float32Array(COUNT);
  const phase = new Float32Array(COUNT);
  const curAcc = new Float32Array(COUNT);
  const curW = new Float32Array(COUNT);
  const rand = rng(5);

  // 开场如电子衍射环散焦云团向视场中心凝聚成形。
  for (let i = 0; i < COUNT; i += 1) {
    const u = rand() * 2 - 1;
    const s = Math.sqrt(Math.max(0, 1 - u * u));
    const phi = i * GOLDEN + rand() * 0.25;
    const rad = 1.45 + Math.pow(rand(), 0.7) * 1.35;
    pos[i * 3] = rad * s * Math.cos(phi);
    pos[i * 3 + 1] = rad * u * 0.78;
    pos[i * 3 + 2] = rad * s * Math.sin(phi);
    ease[i] = 0.052 + rand() * 0.068;
    phase[i] = rand() * TAU;
    curW[i] = 1;
  }

  let target = null;
  let spin = 0;
  let tiltX = 0;
  let tiltY = 0;
  let curTiltX = 0;
  let curTiltY = 0;
  let curView = VIEW.crystal.slice();
  let goalView = VIEW.crystal;
  let rawInk = '';
  let rawHeat = '';
  let inkRgb = [20, 26, 33];
  let heatRgb = [168, 134, 28];
  let goalInkRgb = inkRgb.slice();
  let goalHeatRgb = heatRgb.slice();
  let colorReady = false;
  let seen = false;
  let running = false;
  let idle = 0;
  let lastNow = 0;

  function syncColors(snap) {
    const [inkStr, heatStr] = colors();
    if (inkStr !== rawInk) {
      rawInk = inkStr;
      goalInkRgb = parseRgb(inkStr, goalInkRgb);
    }
    if (heatStr !== rawHeat) {
      rawHeat = heatStr;
      goalHeatRgb = parseRgb(heatStr, goalHeatRgb);
    }
    if (snap || !colorReady) {
      inkRgb = goalInkRgb.slice();
      heatRgb = goalHeatRgb.slice();
      colorReady = true;
    }
  }

  function render(dt, snapColor) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const cw = Math.round(w * dpr);
    const ch = Math.round(h * dpr);
    if (cw <= 0 || ch <= 0) return;
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }

    const calm = still();
    syncColors(calm || snapColor);

    if (calm) {
      curTiltX = 0;
      curTiltY = 0;
      curView = goalView.slice();
    } else {
      spin += 0.0046 * dt;
      const kTilt = 1 - Math.pow(0.88, dt);
      curTiltX += (tiltX - curTiltX) * kTilt;
      curTiltY += (tiltY - curTiltY) * kTilt;
      const kView = 1 - Math.pow(0.91, dt);
      curView[0] += (goalView[0] - curView[0]) * kView;
      curView[1] += (goalView[1] - curView[1]) * kView;
      curView[2] += (goalView[2] - curView[2]) * kView;
      const kCol = 1 - Math.pow(0.84, dt);
      for (let c = 0; c < 3; c += 1) {
        inkRgb[c] += (goalInkRgb[c] - inkRgb[c]) * kCol;
        heatRgb[c] += (goalHeatRgb[c] - heatRgb[c]) * kCol;
      }
    }

    const { x: cx, y: cy, r } = center();
    if (!(r > 0)) return;

    const ay = curView[0] + (calm ? 0 : Math.sin(spin) * curView[1]) + curTiltX * 0.42;
    const ax = curView[2] + curTiltY * 0.3;
    const sy = Math.sin(ay);
    const cyy = Math.cos(ay);
    const sx = Math.sin(ax);
    const cxx = Math.cos(ax);

    const inkLum = (0.2126 * inkRgb[0] + 0.7152 * inkRgb[1] + 0.0722 * inkRgb[2]) / 255;
    const dark = inkLum > 0.5;
    const unitScale = dpr * Math.max(0.94, Math.min(1.36, r / 245));

    const inkPaths = Array.from({ length: BANDS }, () => new Path2D());
    const mixPaths = Array.from({ length: BANDS }, () => new Path2D());
    const heatPaths = Array.from({ length: BANDS }, () => new Path2D());
    const inkUsed = new Uint8Array(BANDS);
    const mixUsed = new Uint8Array(BANDS);
    const heatUsed = new Uint8Array(BANDS);
    const haloSoft = new Path2D();
    const haloCore = new Path2D();
    let hasHaloSoft = false;
    let hasHaloCore = false;

    const kMeta = calm ? 1 : 1 - Math.pow(0.86, dt);

    for (let i = 0; i < COUNT; i += 1) {
      const t = target[i];
      const j = i * 3;
      if (calm) {
        pos[j] = t[0];
        pos[j + 1] = t[1];
        pos[j + 2] = t[2];
        curAcc[i] = t[3];
        curW[i] = t[4] ?? 1;
      } else {
        const dx = t[0] - pos[j];
        const dy = t[1] - pos[j + 1];
        const dz = t[2] - pos[j + 2];
        const dist2 = dx * dx + dy * dy + dz * dz;
        if (dist2 > 1e-5) {
          const swirl = Math.min(dist2, 0.42) * 0.048 * dt;
          const px0 = pos[j];
          const pz0 = pos[j + 2];
          pos[j] = px0 - pz0 * swirl;
          pos[j + 2] = pz0 + px0 * swirl;
        }
        const k = 1 - Math.pow(1 - ease[i], dt);
        pos[j] += (t[0] - pos[j]) * k;
        pos[j + 1] += (t[1] - pos[j + 1]) * k;
        pos[j + 2] += (t[2] - pos[j + 2]) * k;
        curAcc[i] += (t[3] - curAcc[i]) * kMeta;
        curW[i] += ((t[4] ?? 1) - curW[i]) * kMeta;
      }

      const shimmer = calm ? 0 : Math.sin(spin * 2.3 + phase[i]) * 0.0016;
      const wx = pos[j] + shimmer;
      const wy = pos[j + 1] - shimmer * 0.7;
      const wz = pos[j + 2];

      const x1 = wx * cyy + wz * sy;
      const z1 = -wx * sy + wz * cyy;
      const y1 = wy * cxx - z1 * sx;
      const z2 = wy * sx + z1 * cxx;
      if (z2 > 3.6) continue;

      const f = 5 / (5 - z2);
      const px = (cx + x1 * f * r) * dpr;
      const py = (cy - y1 * f * r) * dpr;

      const uDepth = Math.max(0, Math.min(0.9999, (z2 + 1.15) / 2.3));
      const band = Math.floor(uDepth * BANDS);
      const tBand = band / (BANDS - 1);
      const depthScale = 0.8 + 0.34 * tBand;
      const acc = curAcc[i];
      const baseR = (1.06 + acc * 0.34) * curW[i] * depthScale * f * unitScale;

      if (acc > 0.72) {
        heatPaths[band].moveTo(px + baseR, py);
        heatPaths[band].arc(px, py, baseR, 0, TAU);
        heatUsed[band] = 1;
        if (band >= 4 || curW[i] >= 1.26) {
          const hr = baseR * 2.55;
          haloCore.moveTo(px + hr, py);
          haloCore.arc(px, py, hr, 0, TAU);
          hasHaloCore = true;
        } else if (band >= 2 && curW[i] >= 0.96) {
          const hr = baseR * 2.05;
          haloSoft.moveTo(px + hr, py);
          haloSoft.arc(px, py, hr, 0, TAU);
          hasHaloSoft = true;
        }
      } else if (acc > 0.28) {
        mixPaths[band].moveTo(px + baseR, py);
        mixPaths[band].arc(px, py, baseR, 0, TAU);
        mixUsed[band] = 1;
      } else {
        inkPaths[band].moveTo(px + baseR, py);
        inkPaths[band].arc(px, py, baseR, 0, TAU);
        inkUsed[band] = 1;
      }
    }

    g.clearRect(0, 0, cw, ch);

    const inkStyle = rgbCss(inkRgb);
    const heatStyle = rgbCss(heatRgb);
    const mixStyle = rgbCss([
      (inkRgb[0] + heatRgb[0]) * 0.5,
      (inkRgb[1] + heatRgb[1]) * 0.5,
      (inkRgb[2] + heatRgb[2]) * 0.5,
    ]);

    if (hasHaloSoft) {
      g.fillStyle = heatStyle;
      g.globalAlpha = dark ? 0.085 : 0.048;
      g.fill(haloSoft);
    }
    if (hasHaloCore) {
      g.fillStyle = heatStyle;
      g.globalAlpha = dark ? 0.135 : 0.075;
      g.fill(haloCore);
    }

    for (let b = 0; b < BANDS; b += 1) {
      const tb = b / (BANDS - 1);
      if (inkUsed[b]) {
        g.fillStyle = inkStyle;
        g.globalAlpha = dark
          ? 0.2 + 0.7 * Math.pow(tb, 1.18)
          : 0.24 + 0.68 * Math.pow(tb, 1.12);
        g.fill(inkPaths[b]);
      }
      if (mixUsed[b]) {
        g.fillStyle = mixStyle;
        g.globalAlpha = 0.34 + 0.58 * tb;
        g.fill(mixPaths[b]);
      }
      if (heatUsed[b]) {
        g.fillStyle = heatStyle;
        g.globalAlpha = dark
          ? 0.44 + 0.56 * Math.pow(tb, 0.92)
          : 0.48 + 0.5 * Math.pow(tb, 0.92);
        g.fill(heatPaths[b]);
      }
    }
    g.globalAlpha = 1;
  }

  function frame(now = 0) {
    if (!canvas.isConnected) {
      idle += 1;
      if (seen || idle > 240) { running = false; lastNow = 0; return; }
      requestAnimationFrame(frame);
      return;
    }
    seen = true;
    const dt = lastNow > 0 && now > lastNow ? Math.min((now - lastNow) / 16.6667, 2.4) : 1;
    lastNow = now;

    render(dt, false);

    if (still()) {
      running = false;
      lastNow = 0;
    } else {
      requestAnimationFrame(frame);
    }
  }

  return {
    morph(hash) {
      const first = !target;
      target = shape(hash);
      goalView = VIEW[hash] || VIEW.crystal;
      if (first) {
        curView = goalView.slice();
        for (let i = 0; i < COUNT; i += 1) {
          curAcc[i] = target[i][3];
          curW[i] = target[i][4] ?? 1;
        }
      }
      if (running || typeof requestAnimationFrame !== 'function') return;
      running = true;
      lastNow = 0;
      requestAnimationFrame(frame);
    },
    tilt(x, y) {
      tiltX = Math.max(-0.5, Math.min(0.5, x));
      tiltY = Math.max(-0.5, Math.min(0.5, y));
    },
    redraw() {
      if (!target) return;
      if (canvas.isConnected) {
        seen = true;
        render(0, true);
        if (still()) return;
      }
      if (running || typeof requestAnimationFrame !== 'function') return;
      running = true;
      lastNow = 0;
      requestAnimationFrame(frame);
    },
  };
}
