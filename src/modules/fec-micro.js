// 左下角的组织示意圆。形状和个数照教材冷却组织示意图的画法：液相是长短横线，初生相是几颗星形枝晶，
// 固态是「中间一个五边形晶粒、外面五个」的晶粒网，先共析 α 是坐在晶界上的小块，珠光体是各晶粒方向不同的片层，
// Fe₃CⅡ 是双线晶界网，莱氏体是竖椭圆粒，Fe₃CⅠ 是一长一短两条板。新相大小仍随杠杆分数连续变。

function hash(a, b) {
  const x = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function rgb(value) {
  const hex = /#([0-9a-f]{6})/i.exec(value || '');
  if (hex) return [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16));
  const nums = /(\d+)\D+(\d+)\D+(\d+)/.exec(value || '');
  return nums ? [Number(nums[1]), Number(nums[2]), Number(nums[3])] : [128, 128, 128];
}

// 不透明的混色，叠在别的相上不会串色。
function mix(color, base, k) {
  const a = rgb(color);
  const b = rgb(base);
  return `rgb(${a.map((v, i) => Math.round(v * k + b[i] * (1 - k))).join(', ')})`;
}

const f2 = (p) => `${p[0].toFixed(2)} ${p[1].toFixed(2)}`;

function pathOf(poly) {
  return `${poly.map((p, i) => `${i ? 'L' : 'M'}${f2(p)}`).join(' ')} Z`;
}

// 过各边中点的圆滑闭曲线。
function roundPath(poly) {
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  let d = `M${f2(mid(poly[poly.length - 1], poly[0]))}`;
  poly.forEach((p, i) => { d += ` Q${f2(p)} ${f2(mid(p, poly[(i + 1) % poly.length]))}`; });
  return `${d} Z`;
}

// 以下坐标都以圆心为原点、半径为 1。晶粒网：五边形的五个顶点，各连一条晶界到圆外。
const PENT = [[-0.08, -0.43], [0.47, -0.15], [0.38, 0.38], [-0.24, 0.56], [-0.38, -0.04]];
const OUT = [[-0.13, -1.1], [1.08, -0.36], [0.76, 0.88], [-0.6, 1.0], [-1.1, -0.06]];
// 晶界略弯。控制点按边存一份，描边和裁剪用同一条曲线。
const bow = (a, b, k) => [(a[0] + b[0]) / 2 - (b[1] - a[1]) * k, (a[1] + b[1]) / 2 + (b[0] - a[0]) * k];
const EDGE_C = PENT.map((p, i) => bow(p, PENT[(i + 1) % 5], 0.05));
const SPOKE_C = PENT.map((p, i) => bow(p, OUT[i], i & 1 ? 0.08 : -0.08));
// 片层方向：中心晶粒，再是顶点 i 与 i+1 之间的外圈晶粒。
const HATCH = [62, 100, 150, 78, 20, 128];
// 晶界上 α 小块的位置：五边形顶点，加每条辐射晶界的中段。
const SITES = [...PENT, ...PENT.map((p, i) => [p[0] + (OUT[i][0] - p[0]) * 0.55, p[1] + (OUT[i][1] - p[1]) * 0.55])];
// 枝晶核 [x, y, 相对大小]。三颗的给 δ 和亚共晶初生 γ，六颗的给钢里的 γ。
const SEEDS3 = [[-0.2, -0.36, 1], [0.44, 0.2, 1], [-0.28, 0.5, 0.9]];
const SEEDS6 = [[-0.4, -0.38, 1], [0.4, -0.45, 0.6], [-0.45, 0.35, 1], [0.52, 0.28, 1], [0.05, 0.05, 0.45], [0.08, 0.7, 0.5]];
// 液相横线 [y, x1, x2]。
const DASHES = [
  [-0.88, -0.3, -0.05], [-0.65, -0.25, -0.15], [-0.65, -0.02, 0.28], [-0.45, -0.55, -0.45], [-0.45, -0.25, 0.05], [-0.45, 0.3, 0.4],
  [-0.35, -0.85, -0.55], [-0.35, 0.5, 0.85], [-0.22, -0.15, -0.05], [-0.12, 0.1, 0.4], [-0.03, -0.8, -0.7], [-0.03, -0.35, -0.1],
  [-0.03, 0.6, 0.7], [0.12, -0.85, -0.6], [0.12, 0.15, 0.4], [0.12, 0.5, 0.8], [0.25, -0.55, -0.45], [0.25, 0.3, 0.4], [0.35, 0.1, 0.35],
  [0.48, 0.5, 0.6], [0.58, -0.65, -0.35], [0.58, 0, 0.1], [0.58, 0.3, 0.6], [0.8, -0.2, 0.1],
];

// 星形轮廓。sharp：尖角星（δ）；否则是波浪边的枝晶（γ），竖向略长。
function star(x, y, r, seed, sharp) {
  const pts = [];
  const n = sharp ? 12 : 40;
  const rot = seed * 6.28;
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * Math.PI * 2;
    const k = sharp
      ? (i & 1 ? 0.48 : 1) * (0.8 + 0.4 * hash(i, seed * 97))
      : 0.78 + 0.2 * Math.cos(5 * a + rot) + 0.14 * Math.cos(9 * a - rot * 2);
    pts.push([x + r * k * Math.cos(a + rot) * (sharp ? 1 : 0.9), y + r * k * Math.sin(a + rot) * (sharp ? 1 : 1.12)]);
  }
  return sharp ? pathOf(pts) : roundPath(pts);
}

// 换行按宽度：U+2000 以上（汉字、箭头、下标）算 1，其余算 0.55。Fe₃CⅡ、Ld′ 这类式子不拆开。
function wrap(text, max) {
  const lines = [];
  let line = '';
  let width = 0;
  for (const token of text.match(/[A-Za-z0-9₀-₉ⅠⅡⅢ′.%]+|\s+|./gu)) {
    let tw = 0;
    for (const ch of token) tw += ch.codePointAt(0) >= 0x2000 ? 1 : 0.55;
    if (width + tw > max && line) {
      lines.push(line.trimEnd());
      line = '';
      width = 0;
      if (!token.trim()) continue;
    }
    line += token;
    width += tw;
  }
  if (line) lines.push(line.trimEnd());
  return lines;
}

const clamp01 = (v) => Math.min(1, Math.max(0, v || 0));

export function microPanel(el, { stage, t, kind, micro, colors, box }) {
  const { cx, cy, R } = box;
  const c = colors;
  const ink = {
    liquid: c.liquid,
    delta: mix(c.delta, c.plot, 0.35),
    gamma: mix(c.gamma, c.plot, 0.3),
    alpha: mix(c.alpha, c.plot, 0.13),
    cemTint: mix(c.cem, c.plot, 0.22),
    pearlDot: mix(c.soft, c.plot, 0.6),
  };
  const g = el('g', { 'data-role': 'micro', 'pointer-events': 'none' });
  const defs = el('defs', {});
  g.append(defs);
  const clip = el('clipPath', { id: 'fec-micro-clip' });
  clip.append(el('circle', { cx, cy, r: R }));
  defs.append(clip);
  const body = el('g', { 'clip-path': 'url(#fec-micro-clip)' });
  g.append(body);
  const add = (name, attrs) => {
    const node = el(name, attrs);
    body.append(node);
    return node;
  };
  let clipCount = 0;
  const clipTo = (d) => {
    clipCount += 1;
    const id = `fec-micro-c${clipCount}`;
    const node = el('clipPath', { id });
    node.append(el('path', { d }));
    defs.append(node);
    return `url(#${id})`;
  };
  const P = ([x, y]) => `${(cx + x * R).toFixed(2)} ${(cy + y * R).toFixed(2)}`;
  const fill = (color, opacity = 1) => add('rect', { x: cx - R, y: cy - R, width: 2 * R, height: 2 * R, fill: color, 'fill-opacity': opacity });

  // 晶粒网：线条一条路径，六个晶粒各一条闭合路径（裁片层用）。
  const netPath = PENT.map((p, i) => `M${P(p)}Q${P(EDGE_C[i])} ${P(PENT[(i + 1) % 5])}M${P(p)}Q${P(SPOKE_C[i])} ${P(OUT[i])}`).join('');
  const cells = [{ d: `M${P(PENT[0])}${PENT.map((_, i) => `Q${P(EDGE_C[i])} ${P(PENT[(i + 1) % 5])}`).join('')}Z`, at: [0.03, 0.06] }];
  PENT.forEach((p, i) => {
    const j = (i + 1) % 5;
    const far = [(OUT[i][0] + OUT[j][0]) * 1.5, (OUT[i][1] + OUT[j][1]) * 1.5];
    cells.push({
      d: `M${P(p)}Q${P(SPOKE_C[i])} ${P(OUT[i])}L${P(far)}L${P(OUT[j])}Q${P(SPOKE_C[j])} ${P(PENT[j])}Q${P(EDGE_C[i])} ${P(p)}Z`,
      at: [(p[0] + PENT[j][0] + OUT[i][0] + OUT[j][0]) / 4, (p[1] + PENT[j][1] + OUT[i][1] + OUT[j][1]) / 4],
    });
  });
  const net = (stroke, width, opacity = 1) => {
    if (opacity <= 0.01) return;
    add('path', { d: netPath, fill: 'none', stroke, 'stroke-width': width, 'stroke-linecap': 'round', 'stroke-opacity': opacity });
  };
  const liquid = () => {
    fill(ink.liquid);
    const d = DASHES.map(([y, x1, x2]) => `M${P([x1, y])}L${P([x2, y])}`).join('');
    add('path', { d, stroke: c.soft, 'stroke-width': 1, 'stroke-linecap': 'round' });
  };
  const lamellae = (at, region, deg) => {
    const a = (deg * Math.PI) / 180;
    const ux = Math.cos(a);
    const uy = Math.sin(a);
    let d = '';
    for (let k = -14; k <= 14; k += 1) {
      const o = [at[0] - uy * k * 0.085, at[1] + ux * k * 0.085];
      d += `M${P([o[0] - ux * 1.6, o[1] - uy * 1.6])}L${P([o[0] + ux * 1.6, o[1] + uy * 1.6])}`;
    }
    add('path', { d, stroke: c.cem, 'stroke-width': 1.1, 'clip-path': clipTo(region) });
  };
  // 枝晶：每颗核一个星形，半径按 √分数 长。lamellar 为真时里面画片层（初生 γ 变成的珠光体）。
  const stars = (seeds, frac, color, { sharp = false, grow = 0.5, lamellar = false, ...extra } = {}) => {
    const k = Math.sqrt(clamp01(frac));
    if (k <= 0) return;
    seeds.forEach(([x, y, size], i) => {
      const d = star(cx + x * R, cy + y * R, R * grow * size * k, (i + 1) * 0.37, sharp);
      add('path', { d, fill: color, stroke: c.ink, 'stroke-width': 0.8, 'stroke-linejoin': 'round', ...extra });
      if (lamellar) lamellae([x, y], d, HATCH[i + 1]);
    });
  };
  const pearliteCells = () => {
    fill(ink.alpha);
    cells.forEach((cell, i) => lamellae(cell.at, cell.d, HATCH[i]));
  };
  // 晶界上的小块新相。先整组描边再整组填色，块长大连成片时只留外轮廓。
  // ponytail: 小块只管长大不管面积守恒，极低碳时 α 该占满而这里只是连片；要定量再按面积反推半径。
  const blobs = (frac, color) => {
    const f = clamp01(frac);
    if (f <= 0) return;
    const d = SITES.map(([x, y], i) => {
      const r = R * (0.06 + 0.24 * f) * (0.8 + 0.4 * hash(i, 5));
      const pts = [];
      for (let k = 0; k < 7; k += 1) {
        const a = (k / 7) * Math.PI * 2 + i;
        const rr = r * (0.8 + 0.4 * hash(i * 7 + k, 11));
        pts.push([cx + x * R + rr * Math.cos(a), cy + y * R + rr * Math.sin(a)]);
      }
      return roundPath(pts);
    }).join('');
    add('path', { d, fill: 'none', stroke: c.ink, 'stroke-width': 1.8, 'stroke-linejoin': 'round' });
    add('path', { d, fill: color });
  };
  // 莱氏体：渗碳体基体上的竖椭圆粒。big：共晶、过共晶那种稀疏大粒；否则是亚共晶里又小又密的。
  // keepOut 是初生枝晶 [x, y, r]，椭圆不压进去。
  const ledeburite = (dot, big, scale = 1, keepOut = []) => {
    fill(ink.cemTint);
    const step = big ? 0.31 : 0.155;
    const rx = (big ? 0.058 : 0.038) * scale * R;
    const ry = (big ? 0.115 : 0.064) * scale * R;
    let d = '';
    for (let i = -7; i <= 7; i += 1) {
      for (let j = -7; j <= 7; j += 1) {
        const x = i * step + (hash(i, j) - 0.5) * step * 0.35;
        const y = (j + (i & 1 ? 0.5 : 0)) * step + (hash(j, i) - 0.5) * step * 0.35;
        if (Math.hypot(x, y) > 0.93) continue;
        if (keepOut.some(([sx, sy, sr]) => Math.hypot(x - sx, y - sy) < sr)) continue;
        const a = Math.PI / 2 + (hash(i + 5, j + 9) - 0.5) * 0.5;
        const ux = ry * Math.cos(a);
        const uy = ry * Math.sin(a);
        const arc = `a${ry.toFixed(2)} ${rx.toFixed(2)} ${((a * 180) / Math.PI).toFixed(0)} 1 0 `;
        d += `M${(cx + x * R - ux).toFixed(2)} ${(cy + y * R - uy).toFixed(2)}${arc}${(2 * ux).toFixed(2)} ${(2 * uy).toFixed(2)}${arc}${(-2 * ux).toFixed(2)} ${(-2 * uy).toFixed(2)}`;
      }
    }
    add('path', { d, fill: dot, stroke: c.ink, 'stroke-width': 0.6 });
  };
  // 一次渗碳体：一条从左下到右上横贯的长板，下侧接一条斜向右下的短板（丁字接头，长板压在上面）。
  // 板宽随分数加厚，长度随 grow 从起点长出去。
  const plates = (frac, grow) => {
    const width = 1.4 + 22 * clamp01(frac);
    const len = 0.3 + 0.7 * clamp01(grow);
    const plate = (a, b) => {
      const d = `M${P(a)}L${P([a[0] + (b[0] - a[0]) * len, a[1] + (b[1] - a[1]) * len])}`;
      add('path', { d, stroke: c.ink, 'stroke-width': width + 1.6 });
      add('path', { d, stroke: ink.cemTint, 'stroke-width': Math.max(width - 0.4, 0.6), 'stroke-linecap': 'square' });
    };
    plate([0.02, -0.18], [0.78, 0.9]);
    plate([-1.15, 0.14], [1.15, -0.5]);
  };
  const key = stage.key;
  const amount = clamp01(stage.amount);
  const progress = clamp01(stage.progress);
  const primary = micro.primaryAustenite / 100;
  const keepOut = SEEDS3.map(([x, y, size]) => [x, y, 0.58 * size * Math.sqrt(clamp01(primary)) + 0.03]);
  const rim = (p) => ({ stroke: c.cem, 'stroke-width': 0.4 + 1.6 * p });
  if (key === 'L') liquid();
  else if (key === 'L+d' || key === 'L+g') {
    liquid();
    if (key === 'L+d') stars(SEEDS3, amount, ink.delta, { sharp: true, grow: 0.46 });
    else stars(primary > 0 ? SEEDS3 : SEEDS6, amount, ink.gamma);
    // 快凝固完时整片转成固相色，晶界显出来。
    if (amount > 0.8) {
      fill(key === 'L+d' ? ink.delta : ink.gamma, (amount - 0.8) / 0.2);
      net(c.ink, 1, (amount - 0.8) / 0.2);
    }
  } else if (key === 'peri') {
    // γ 裹着 δ：外圈波浪边的 γ，里面尖角的 δ。
    liquid();
    stars(SEEDS3, Math.max(stage.after, amount), ink.gamma, { grow: 0.62 });
    stars(SEEDS3, amount, ink.delta, { sharp: true, grow: 0.46 });
  } else if (key === 'd' || key === 'g') {
    fill(key === 'd' ? ink.delta : ink.gamma);
    net(c.ink, 1);
  } else if (key === 'd+g') {
    fill(ink.delta);
    net(c.ink, 1);
    blobs(amount, ink.gamma);
  } else if (key === 'g+a') {
    fill(ink.gamma);
    net(c.ink, 1);
    blobs(amount, ink.alpha);
  } else if (key === 'aP') {
    pearliteCells();
    net(c.ink, 1);
    blobs(micro.proeutectoidFerrite / 100, ink.alpha);
  } else if (key === 'a' || key === 'a3') {
    fill(ink.alpha);
    net(c.ink, 1);
    if (key === 'a3' && progress > 0) {
      // Fe₃CⅢ 是贴在 α 晶界上的短条，从三叉晶界沿辐射晶界长出去。
      const len = 0.24 + 0.4 * progress;
      const d = PENT.map((p, i) => `M${P(p)}L${P([p[0] + (SPOKE_C[i][0] - p[0]) * len, p[1] + (SPOKE_C[i][1] - p[1]) * len])}`).join('');
      add('path', { d, stroke: c.cem, 'stroke-width': 1 + 1.6 * progress, 'stroke-linecap': 'round' });
    }
  } else if (key === 'P') {
    pearliteCells();
    net(c.ink, 1);
  } else if (key === 'g2' || key === 'P2') {
    if (key === 'g2') fill(ink.gamma);
    else pearliteCells();
    // 双线晶界网：外面一道墨线，里面填渗碳体色。
    const width = 1.2 + 26 * (key === 'g2' ? amount : micro.cementiteII / 100);
    net(c.ink, width + 1.4);
    net(ink.cemTint, width);
  } else if (key === 'Ld' || key === 'Ld2') {
    ledeburite(key === 'Ld' ? ink.gamma : ink.pearlDot, true, key === 'Ld' ? 1 - 0.25 * progress : 0.75);
  } else if (key === 'hypoLd' || key === 'hypoLd2') {
    const room = key === 'hypoLd2';
    ledeburite(room ? ink.pearlDot : ink.gamma, false, room ? 0.85 : 1 - 0.15 * progress, keepOut);
    stars(SEEDS3, primary, room ? ink.alpha : ink.gamma, { lamellar: room, ...rim(room ? 1 : progress) });
  } else if (key === 'hyperLd' || key === 'hyperLd2') {
    const room = key === 'hyperLd2';
    ledeburite(room ? ink.pearlDot : ink.gamma, true, room ? 0.75 : 1 - 0.25 * progress);
    plates(micro.cementiteI / 100, 1);
  } else if (key === 'L+fe') {
    liquid();
    plates(amount, micro.cementiteI > 0 ? amount / (micro.cementiteI / 100) : 1);
  } else fill(ink.cemTint);
  g.append(el('circle', { cx, cy, r: R, fill: 'none', stroke: c.ink, 'stroke-width': 1.3 }));

  const tx = cx + R + 12;
  let y = cy - R + 14;
  const text = (content, attrs, step) => {
    const node = el('text', { x: tx, y, ...attrs });
    node.textContent = content;
    g.append(node);
    y += step;
  };
  text(`${Math.round(t)}°C · ${kind}`, { fill: c.soft, 'font-size': 11 }, 21);
  text(stage.name, { fill: c.ink, 'font-size': 14, 'font-weight': 600 }, 19);
  if (stage.forming) text(`${stage.forming} ${(amount * 100).toFixed(1)}%`, { fill: c.cem, 'font-size': 12, 'font-weight': 600 }, 18);
  for (const line of wrap(stage.note, 11.5).slice(0, 3)) text(line, { fill: c.soft, 'font-size': 11 }, 15);
  return g;
}
