// 站标和各模块的标志：「标本铭牌」。几何按真实比例画，24 格。
// 两档尺寸：sm 给导航 16px（只留主轮廓），lg 给 30px 以上（细节 + 细线方框 + 上沿模块色粗线，
// 和读数框上沿同一个记号）。主线条跟随文字色，class="acc" 的部分取 --mark-acc。
const f = (n) => +n.toFixed(2);
const P = (pts) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${f(x)} ${f(y)}`).join('');
const poly = (pts) => P(pts) + 'Z';
const seg = (list) => list.map(([a, b]) => P([a, b])).join('');

// 斜二测晶胞：前面 12×12，纵深 (5,−5)，居中到 (12,12)。原点 O 取后下左角 BBL。
const C = {
  FTL: [3.5, 8.5], FTR: [15.5, 8.5], FBL: [3.5, 20.5], FBR: [15.5, 20.5],
  BTL: [8.5, 3.5], BTR: [20.5, 3.5], BBL: [8.5, 15.5], BBR: [20.5, 15.5],
};
const CUBE = seg([
  [C.FTL, C.FTR], [C.FTR, C.FBR], [C.FBR, C.FBL], [C.FBL, C.FTL],
  [C.FTL, C.BTL], [C.FTR, C.BTR], [C.BTL, C.BTR], [C.BTR, C.BBR], [C.FBR, C.BBR],
]);
const CUBE_HIDDEN = seg([[C.BBL, C.BTL], [C.BBL, C.BBR], [C.BBL, C.FBL]]);

// 吴氏网（赤道视向，R=9）：经线过赤道处离中心 R·tan(φ/2)，纬线过中央经线处 R·tan(λ/2)，都是真圆弧。
const R = 9, O = 12;
function meridian(phi) {
  const d = R * Math.tan((phi * Math.PI) / 360);
  const u = (d * d - R * R) / (2 * d), r = Math.abs(d - u);
  return `M${O} ${O - R}A${f(r)} ${f(r)} 0 0 ${d > 0 ? 1 : 0} ${O} ${O + R}`;
}
function latitude(lam) {
  const l = (Math.abs(lam) * Math.PI) / 180, s = Math.sign(lam);
  const yc = O - s * R * Math.tan(l / 2), y1 = O - s * R * Math.sin(l), x1 = R * Math.cos(l);
  const k = (x1 * x1 + (y1 - O) ** 2 - (yc - O) ** 2) / (2 * ((y1 - O) - (yc - O))) + O;
  const r = Math.abs(yc - k);
  return `M${f(O - x1)} ${f(y1)}A${f(r)} ${f(r)} 0 0 ${s > 0 ? 0 : 1} ${f(O + x1)} ${f(y1)}`;
}
// [001] 标准投影里的 111 极点：与中心夹 54.74°，投影半径 R·tan(27.37°)，方位 45°。
const P111 = (() => { const rr = R * Math.tan((54.7356 / 2) * Math.PI / 180); return [O + rr / Math.SQRT2, O - rr / Math.SQRT2]; })();

// 铁碳：w(C) 0–2.4 % → x 3–21，600–1200 °C → y 21–3。G 912 °C，S (0.77 %, 727 °C)，E (2.11 %, 1148 °C)。
const fx = (w) => 3 + w * 7.5, fy = (t) => 21 - ((t - 600) / 600) * 18;
const G = [fx(0), fy(912)], S = [fx(0.77), fy(727)], E = [fx(2.11), fy(1148)];

// 八面体：从前上方看，只有底—后那条棱被挡。
const V = { t: [12, 2.8], b: [12, 21.2], l: [3.8, 12.4], r: [20.2, 11.6], fr: [9.6, 14.8], bk: [14.4, 9.2] };

// 面心立方 (001) 面：a=15，原子沿面对角线相切，r = a·√2/4。
const A0 = 4.5, A1 = 19.5, RA = (15 * Math.SQRT2) / 4;

// 吉布斯三角形：边长 18.8 的等边三角形，¼ 成分网格。
const TA = [2.6, 20.4], TB = [21.4, 20.4], TC = [12, 20.4 - (18.8 * Math.sqrt(3)) / 2];
const bary = (a, b, c) => [a * TA[0] + b * TB[0] + c * TC[0], a * TA[1] + b * TB[1] + c * TC[1]];
const TERN_GRID = seg([0.25, 0.5, 0.75].flatMap((k) => [
  [bary(k, 1 - k, 0), bary(k, 0, 1 - k)], [bary(1 - k, k, 0), bary(0, k, 1 - k)], [bary(1 - k, 0, k), bary(0, 1 - k, k)],
]));
const TIE = poly([bary(0.7, 0.15, 0.15), bary(0.15, 0.7, 0.15), bary(0.15, 0.15, 0.7)]);

const line = (d, w, extra = '') => `<path d="${d}" stroke-width="${w}"${extra}/>`;
const hidden = (d, s) => `<path d="${d}" stroke-width="${s.w2}" stroke-dasharray="${s.lg ? '1 1.3' : '1.4 1.6'}" opacity=".55"/>`;
const dot = (p, r, cls = 'fill', extra = '') => `<circle class="${cls}" cx="${f(p[0])}" cy="${f(p[1])}" r="${r}"${extra}/>`;

const PATHS = {
  // 格物：沿 [111] 看的体心立方晶胞，前后两个顶点和体心都投在中心；背面的棱用虚线。
  // 外轮廓这条 path 必须排第一（shell.test.js 锁了它的 d）。
  site: (s) => line('M12 2.6 20.4 7.3v9.4L12 21.4l-8.4-4.7V7.3z', s.w1)
    + line('M3.6 7.3 12 12l8.4-4.7M12 12v9.4', s.lg ? s.w2 * 1.3 : s.w1)
    + hidden('M12 2.6V12m-8.4 4.7L12 12l8.4 4.7', s)
    + dot([12, 12], s.lg ? 2.5 : 2.1, 'acc fill') // 第一个 circle 也被测试锁定为 acc fill
    + (s.lg ? [[12, 2.6], [20.4, 7.3], [20.4, 16.7], [12, 21.4], [3.6, 16.7], [3.6, 7.3]].map((p) => dot(p, 1.25)).join('') : ''),
  // 米勒：晶胞里的 (111) 面，截距 1 1 1 落在原点 O 的三个相邻顶点。
  crystal: (s) => {
    const tri = poly([C.FBL, C.BBR, C.BTL]);
    return hidden(CUBE_HIDDEN, s) + `<path class="tint" stroke="none" d="${tri}"/>` + line(CUBE, s.lg ? s.w2 * 1.3 : s.w2)
      + `<path class="acc" d="${tri}" stroke-width="${s.w1}"/>` + (s.lg ? dot(C.BBL, 0.9) : '');
  },
  // 吴氏：吴氏网，加 111 极点。
  stereo: (s) => line((s.lg ? [meridian(45), meridian(-45), latitude(45), latitude(-45)] : [meridian(55), meridian(-55)]).join(''), s.w2, ' opacity=".7"')
    + line('M3 12h18M12 3v18', s.w2) + `<circle cx="12" cy="12" r="9" stroke-width="${s.w1}"/>`
    + dot(P111, s.lg ? 1.6 : 2, 'acc fill'),
  // 奥氏：GS、ES 两条线交于共析点 S，落在 727 °C 线上。
  'fe-c': (s) => {
    const gs = `M${f(G[0])} ${f(G[1])}Q${f(fx(0.42))} ${f(fy(845))} ${f(S[0])} ${f(S[1])}`;
    const es = `Q${f(fx(1.52))} ${f(fy(905))} ${f(E[0])} ${f(E[1])}`;
    const ticks = s.lg ? `M${f(S[0])} 21v1.4M${f(E[0])} 21v1.4M1.6 ${f(S[1])}H3M1.6 ${f(E[1])}H3` : '';
    return line(`M3 2.6V21H21.4${ticks}`, s.w2) + (s.lg ? line(`M${f(E[0])} ${f(E[1])}H21.4`, s.w2) : '')
      + line(gs + es, s.w1) + `<path class="acc" d="M3 ${f(S[1])}H21.4" stroke-width="${s.w1}"/>`
      + dot(S, s.lg ? 1.7 : 2, 'acc fill');
  },
  // 鲍林：配位八面体，6 个顶点阴离子，中心阳离子。
  structures: (s) => {
    const vis = seg([[V.t, V.l], [V.t, V.fr], [V.t, V.r], [V.t, V.bk], [V.b, V.l], [V.b, V.fr], [V.b, V.r], [V.l, V.fr], [V.fr, V.r], [V.l, V.bk], [V.bk, V.r]]);
    return hidden(P([V.b, V.bk]), s) + line(vis, s.w1)
      + (s.lg ? [V.t, V.b, V.l, V.r, V.fr, V.bk].map((p) => dot(p, 1.15)).join('') : '')
      + dot([12, 12], s.lg ? 2.4 : 2.3, 'acc fill');
  },
  // 布拉维：面心立方 (001) 面，角上四分之一原子和面心原子沿对角线相切。
  lattice: (s) => {
    const q = (cx, cy, sx, sy) => `M${f(cx + sx * RA)} ${cy}A${f(RA)} ${f(RA)} 0 0 ${sx * sy > 0 ? 1 : 0} ${cx} ${f(cy + sy * RA)}`;
    const quarters = q(A0, A0, 1, 1) + q(A1, A0, -1, 1) + q(A0, A1, 1, -1) + q(A1, A1, -1, -1);
    const disc = `M12 ${f(12 - RA)}a${f(RA)} ${f(RA)} 0 1 0 .01 0z`;
    return line(quarters, s.w2) + `<path class="tint" stroke="none" d="${disc}"/>`
      + `<circle class="acc" cx="12" cy="12" r="${f(RA)}" stroke-width="${s.w1}"/>`
      + line(poly([[A0, A0], [A1, A0], [A1, A1], [A0, A1]]), s.w1);
  },
  // 柏氏：刃型位错，上半晶体多一层半原子面，⊥ 落在滑移面上；b 长一个面间距。
  dislocation: (s) => {
    if (!s.lg) {
      return `<path class="acc" d="M12 4v8.4M5.2 12.4h13.6" stroke-width="${s.w1}"/>`
        + `<path class="acc" d="M6.5 19h11m0 0-2.6-2.4m2.6 2.4-2.6 2.4" stroke-width="${s.w1}"/>`;
    }
    const up = [4, 8, 16, 20].map((x) => `M${x} 3.6V${f(11 - Math.abs(12 - x) * 0.05)}`).join('');
    const dn = [6, 10, 14, 18].map((x) => `M${x} 13V17.4`).join('');
    return line(up + dn, s.w2, ' opacity=".5"') + hidden('M2.6 12H21.4', s)
      + `<path class="acc" d="M12 3.6V12M8.6 12h6.8" stroke-width="${f(s.w1 * 1.25)}"/>`
      + `<path class="acc" d="M10 20.6h4m0 0-1.6-1.4m1.6 1.4-1.6 1.4" stroke-width="${s.w1}"/>`;
  },
  // 吉布斯：成分三角形和一个三相区三角形。
  ternary: (s) => (s.lg ? line(TERN_GRID, s.wh, ' opacity=".8"') : '')
    + `<path class="tint" stroke="none" d="${TIE}"/><path class="acc" d="${TIE}" stroke-width="${f(s.w2 * 1.2)}"/>`
    + line(poly([TA, TB, TC]), s.w1)
    + (s.lg ? [TA, TB, TC].map((p) => dot(p, 1.1)).join('') : ''),
};

// 贝氏：C 曲线。开始线和终了线在鼻尖最靠左，下面一条 Ms 线。
PATHS.ttt = (s) => line('M3 2.6V21H21.4', s.w2)
  + line('M21.4 5.2C10.5 6 6.6 8.4 6.6 10.8S10.5 15.4 21.4 16.2', s.w1)
  + (s.lg ? line('M21.4 7.4C15.4 7.9 12.6 9.3 12.6 10.8s2.8 2.9 8.8 3.4', s.w2) : '')
  + `<path class="acc" d="M3 18.6H21.4" stroke-width="${s.w1}"/>`
  + dot([6.6, 10.8], s.lg ? 1.6 : 2, 'acc fill');

// 更新日志：一页纸，几行字。只在导航里用，没有大号版。
PATHS.changelog = (s) => line('M6 3.5h12v17H6z', s.w1) + line('M9 8.5h6M9 12h6M9 15.5h3.5', s.w2);

const SIZE = {
  sm: { lg: false, w1: 1.6, w2: 1, wh: 0.6 },
  lg: { lg: true, w1: 1.1, w2: 0.6, wh: 0.4 },
  // 细节版不加铭牌框：给本身已有框的地方（启动页的模块卡）。
  detail: { lg: true, w1: 1.1, w2: 0.6, wh: 0.4 },
};

export const IDENTITY = {
  crystal: { name: '米勒', term: '米勒指数' },
  stereo: { name: '吴氏', term: '吴氏网' },
  'fe-c': { name: '奥氏', term: '奥氏体' },
  structures: { name: '鲍林', term: '鲍林规则' },
  lattice: { name: '布拉维', term: '布拉维点阵' },
  dislocation: { name: '柏氏', term: '柏氏矢量' },
  ternary: { name: '吉布斯', term: '吉布斯三角形' },
  ttt: { name: '贝氏', term: '贝氏体' },
};

export function markSvg(id, className = 'glyph', size = 'sm') {
  let body = PATHS[id](SIZE[size]);
  if (size === 'lg') {
    // 铭牌：细线方框，上沿一道模块色粗线，图形收进框里。
    body = `<rect x=".6" y=".6" width="22.8" height="22.8" stroke-width=".5" opacity=".55"/><rect class="acc fill" x=".6" y=".2" width="22.8" height="1.4"/><g transform="translate(12 12.6) scale(.74) translate(-12 -12)">${body}</g>`;
  }
  return `<svg class="${className}" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
}

// 给实线笔画标上 pathLength=1，CSS 才能用同一组 dash 值把它们一笔笔描出来。
// 虚线（被挡住的棱）和实心填充不标：前者的 dash 是按用户单位写的，后者没有描边。
export function drawable(svg) {
  return svg.replace(/<(path|circle|rect)\b(?![^>]*(?:stroke-dasharray|stroke="none"|class="[^"]*(?:fill|tint)))/g, '<$1 pathLength="1"');
}
