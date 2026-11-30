import {
  A1, MF, MS, PRODUCTS, T_ROOM, T_STOP, cctCurves, cool, criticalRates, hold, isoFraction, isoTime, kinetics, martensite,
} from '../core/ttt.js';
import { cssVar, onTheme, themeNow } from '../theme.js';
import { stageTools, tool } from '../ui.js';
import { SVG_NS, svgEl } from '../svg.js';

const L_MIN = -1; // 时间轴 10⁻¹ … 10⁵ s
const L_MAX = 5;
const T_TOP = 800;
const T_BOT = -130;
const SUP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵' };

const CCT_PRESETS = [
  ['炉冷', 0.05],
  ['空冷', 2],
  ['油冷', 40],
  ['水冷', 600],
];

// 马氏体分级：盐浴略高于 Ms，停留短于孕育期（ts(250°C) = 300 s），出浴后空冷过 Ms。
export const TTT_PRESETS = [
  ['等温退火', 680, 3600],
  ['索氏体化', 620, 60],
  ['下贝氏体等温', 300, 7200],
  ['马氏体分级', 250, 30],
];

// 马氏体转变带右缘：CCT 中冷速慢于 v′c 的曲线到 Ms 前已全部转成珠光体类组织，带子只铺到 v′c 冷却曲线为止。
export function martensiteEdge(T, cct) {
  return cct ? (A1 - T) / criticalRates().lower : 10 ** L_MAX;
}

// 六种转变产物与残余奥氏体在明场/暗场下各自拉开色相与明度，全视图与侧栏条形图共用。
const PALETTE = {
  light: {
    P: '#0e7466',
    S: '#358449',
    T: '#1d6aa3',
    Bu: '#bd7215',
    Bl: '#b54562',
    M: '#7251bd',
    A: '#647080',
  },
  dark: {
    P: '#58c7b4',
    S: '#78d487',
    T: '#5cb2ed',
    Bu: '#f0b04b',
    Bl: '#eb7a95',
    M: '#aa86f5',
    A: '#8c97a8',
  },
};

const NAME_TO_ID = {
  珠光体: 'P',
  索氏体: 'S',
  屈氏体: 'T',
  上贝氏体: 'Bu',
  下贝氏体: 'Bl',
  马氏体: 'M',
  残余奥氏体: 'A',
};

const COMPACT_NAME = {
  珠光体: '珠光体',
  索氏体: '索氏体',
  屈氏体: '屈氏体',
  上贝氏体: '上贝',
  下贝氏体: '下贝',
  马氏体: 'M',
  残余奥氏体: 'A′',
};

const SYMBOL_OF = {
  P: 'P',
  S: 'S',
  T: 'T',
  Bu: 'B上',
  Bl: 'B下',
  M: 'M',
  A: 'A′',
};

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function fmtTemp(T) {
  const n = Math.round(T);
  return n < 0 ? `\u2212${Math.abs(n)}` : String(n);
}

function fmtTime(s) {
  if (s < 60) return `${Number(s.toPrecision(2))} s`;
  if (s < 3600) return `${Number((s / 60).toPrecision(2))} min`;
  return `${Number((s / 3600).toPrecision(2))} h`;
}

function fmtRate(r) {
  return `${Number(r.toPrecision(2))} °C/s`;
}

function pct(x) {
  return `${x.toFixed(x > 0 && x < 10 ? 1 : 0)}%`;
}

function estimateTextWidth(str, fontSize) {
  let units = 0;
  for (const ch of String(str)) {
    units += ch.charCodeAt(0) > 255 ? 1.02 : 0.58;
  }
  return units * fontSize;
}

// 一次重画用的「笔」：布局、配色和往 svg 里写元素的助手。各图层函数只从这里取。
function makePen(svg, lay, pal) {
  const c = cssVar;
  const plotBg = c('--plot');
  const soft = c('--ink-soft');
  const fs = lay.small ? 10 : 12;
  // 坐标统一写两位小数。
  const el = (name, attrs, text) => svgEl(name, attrs, text, 2);
  const add = (name, attrs, text, parent = svg) => parent.appendChild(el(name, attrs, text));
  const haloAttrs = {
    'paint-order': 'stroke',
    stroke: plotBg,
    'stroke-width': 3.2,
    'stroke-linejoin': 'round',
  };
  const label = (x, y, text, attrs = {}, parent = svg) => add('text', {
    x, y, fill: soft, 'font-size': fs, 'pointer-events': 'none', ...attrs,
  }, text, parent);
  const haloLabel = (x, y, text, attrs = {}, parent = svg) => label(x, y, text, { ...haloAttrs, ...attrs }, parent);
  return {
    svg, lay, pal, fs, add, label, haloLabel, haloAttrs, defs: null,
    plotBg, soft,
    panelBg: c('--panel'),
    ink: c('--ink'),
    muted: c('--muted'),
    grid: c('--line'),
    lineStrong: c('--line-strong'),
    hot: c('--direction'),
  };
}

const path = (pts) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');

function isoLine(lay, X_) {
  const pts = [];
  for (let T = MS + 1; T <= A1 - 4; T += 3) {
    const t = isoTime(T, X_);
    if (t <= 10 ** L_MAX) pts.push([lay.X(Math.max(t, 10 ** L_MIN)), lay.Y(T)]);
  }
  return pts;
}

function dominantTone(parts, pal) {
  if (!parts || !parts.length) return pal.M;
  let best = parts[0];
  for (const row of parts) if (row[1] > best[1]) best = row;
  return pal[NAME_TO_ID[best[0]] || 'M'];
}

function formatPartsInline(parts, compact = false) {
  return parts.map(([name, val]) => {
    const label = compact ? (COMPACT_NAME[name] || name) : name;
    return `${label} ${pct(val)}`;
  }).join(' + ');
}

function presetShortOrg(parts) {
  if (parts.length === 1) {
    const [name] = parts[0];
    return `${name} ${SYMBOL_OF[NAME_TO_ID[name]] || ''}`.trim();
  }
  return parts.map(([name]) => SYMBOL_OF[NAME_TO_ID[name]] || COMPACT_NAME[name] || name).join(' + ');
}

function presetNameOfRate(rate) {
  const hit = CCT_PRESETS.find(([, r]) => Math.abs(Math.log10(rate / r)) < 0.02);
  return hit ? hit[0] : null;
}

// 底色、剪裁区、箭头、时间温度网格、马氏体带和 A₁ / Ms / Mf 线。
function drawFrame(pen, cct) {
  const { add, label, haloLabel, pal, fs, plotBg, ink, soft, muted, grid, lineStrong, hot } = pen;
  const { W, H, x0, x1, y0, y1, s0, s1, X, Y, small, ultraShort } = pen.lay;
  add('rect', { x: 0, y: 0, width: W, height: H, fill: plotBg });

  const defs = add('defs', {});
  pen.defs = defs;
  const plotClip = add('clipPath', { id: 'ttt-clip' }, null, defs);
  add('rect', { x: x0, y: y0, width: x1 - x0, height: y1 - y0 }, null, plotClip);

  // 箭头标记（用于冷却曲线与等温淬火折线的行进方向）
  const marker = add('marker', {
    id: 'ttt-arrow-hot',
    viewBox: '0 0 10 10',
    refX: 6.5,
    refY: 5,
    markerWidth: 5.2,
    markerHeight: 5.2,
    orient: 'auto',
  }, null, defs);
  add('path', { d: 'M1.5 1.8L8.2 5L1.5 8.2Z', fill: hot }, null, marker);

  // 时间网格贯穿主图和下方转变量图
  for (let e = L_MIN; e <= L_MAX; e += 1) {
    const x = X(10 ** e);
    add('line', { x1: x, y1: y0, x2: x, y2: y1, stroke: grid });
    add('line', { x1: x, y1: s0, x2: x, y2: s1, stroke: grid });
    const tickText = e === 0 ? '1' : e === 1 ? '10' : e === -1 ? '0.1' : `10${[...String(e)].map((d) => SUP[d]).join('')}`;
    label(x, s1 + (small ? 14 : 16), tickText, { 'text-anchor': 'middle' });
  }
  for (const [text, s] of [['1 min', 60], ['1 h', 3600], ['1 天', 86400]]) {
    add('line', { x1: X(s), y1: y0 - 5, x2: X(s), y2: y0, stroke: soft });
    label(X(s), y0 - 8, text, { 'text-anchor': 'middle' });
  }
  label((x0 + x1) / 2, s1 + (small ? 26 : 33), '时间 / s', { 'text-anchor': 'middle', fill: ink, 'font-weight': 500 });

  for (let T = 0; T <= 800; T += 100) {
    if (T === 700 || T === 200) continue;
    add('line', { x1: x0 - 4, y1: Y(T), x2: x0, y2: Y(T), stroke: soft });
    label(x0 - 7, Y(T) + 4, fmtTemp(T), { 'text-anchor': 'end' });
  }
  label(small ? 8 : 14, y0 - 8, '温度 / °C', { 'text-anchor': 'start', fill: ink, 'font-weight': 500 });

  // 马氏体转变带（Ms → Mf）与室温 20°C 基准线
  const mRight = (T) => Math.min(x1, X(martensiteEdge(T, cct)));
  const mEdge = [];
  for (let T = MS; T >= MF; T -= 10) mEdge.push([mRight(T), Y(T)]);
  add('path', {
    d: `${path([[x0, Y(MS)], ...mEdge, [x0, Y(MF)]])}Z`,
    fill: pal.M,
    'fill-opacity': themeNow() === 'dark' ? 0.14 : 0.11,
  });
  add('line', {
    x1: x0, y1: Y(T_ROOM), x2: x1, y2: Y(T_ROOM),
    stroke: lineStrong, 'stroke-width': 1, 'stroke-dasharray': '2 3',
  });
  haloLabel(x0 + 6, Y(T_ROOM) - 4, small ? '20°C' : '室温 20°C', { fill: muted, 'font-size': fs - 1 });

  haloLabel(
    mRight(135) - 8,
    Y(135) + 4,
    small ? 'M + A′' : '马氏体转变区（M + 残余奥氏体）',
    { 'text-anchor': 'end', fill: pal.M, 'font-weight': 600, 'font-size': fs - 0.5 },
  );

  for (const [name, T, dash] of [['A₁', A1, '6 4'], ['Ms', MS, ''], ['Mf', MF, '']]) {
    const right = T === A1 ? x1 : mRight(T);
    add('line', { x1: x0, y1: Y(T), x2: right, y2: Y(T), stroke: ink, 'stroke-width': 1.15, 'stroke-dasharray': dash });
    label(x0 - 7, Y(T) + 4, name, { 'text-anchor': 'end', fill: ink, 'font-weight': 600 });
  }
  haloLabel(
    x0 + 8,
    ultraShort ? (y0 + Y(A1)) / 2 + 3.5 : Y(A1) - 6,
    ultraShort ? '奥氏体' : '奥氏体（A）',
    { fill: ink, 'font-weight': 500, 'font-size': ultraShort ? 9 : fs },
  );
  haloLabel(x0 + 8, Y(cct ? 395 : 410), '过冷奥氏体', { fill: soft });

}

// 等温转变的开始、50%、终了线；TTT 模式下加产物色带，CCT 模式下退成对照虚线。
function drawIsoCurves(pen, cct) {
  const { add, haloLabel, pal, fs, ink, soft, muted } = pen;
  const { x0, x1, y0, y1, X, Y, small } = pen.lay;
  const start = isoLine(pen.lay, 0.01);
  const finish = isoLine(pen.lay, 0.99);

  if (!cct) {
    // TTT：终了线右侧按温度带划分五类等温转变产物，色相分明并带分界虚线
    for (let idx = 0; idx < PRODUCTS.length; idx += 1) {
      const p = PRODUCTS[idx];
      const tone = pal[p.id];
      const tLo = Math.max(p.lo, MS + 1);
      const tHi = Math.min(p.hi, A1 - 4);
      const edge = [];
      for (let T = tLo; T <= tHi; T += 3) {
        edge.push([Math.min(x1, X(isoTime(T, 0.99))), Y(T)]);
      }
      const top = Y(tHi);
      const bottom = Y(tLo);
      add('path', {
        d: `${path([...edge, [x1, top], [x1, bottom]])}Z`,
        fill: tone,
        'fill-opacity': themeNow() === 'dark' ? 0.22 : 0.17,
      });
      if (idx > 0) {
        const xStart = Math.min(x1, X(isoTime(tHi, 0.99)));
        add('line', {
          x1: xStart, y1: top, x2: x1, y2: top,
          stroke: tone, 'stroke-opacity': 0.55, 'stroke-width': 1, 'stroke-dasharray': '3 3',
        });
      }
      const bandPx = bottom - top;
      const tagText = bandPx < 13
        ? SYMBOL_OF[p.id]
        : small || bandPx < 19
          ? `${p.name} ${SYMBOL_OF[p.id]}`
          : `${p.name}（${SYMBOL_OF[p.id]}）`;
      haloLabel(x1 - 8, (top + bottom) / 2 + (bandPx < 13 ? 3.2 : 4), tagText, {
        'text-anchor': 'end',
        fill: bandPx < 13 ? tone : ink,
        'font-weight': 600,
        'font-size': bandPx < 13 ? 8.8 : bandPx < 17 ? Math.max(9, fs - 1.5) : fs,
      });
    }
    add('path', { d: path(isoLine(pen.lay, 0.5)), fill: 'none', stroke: soft, 'stroke-width': 1.15, 'stroke-dasharray': '3 4' });
  }

  // CCT 模式下 TTT C 曲线退为柔和虚线作位置对比（直观看出 CCT 右移下移）
  const tttLine = cct
    ? { fill: 'none', stroke: muted, 'stroke-opacity': 0.55, 'stroke-width': 1.15, 'stroke-dasharray': '5 4' }
    : { fill: 'none', stroke: ink, 'stroke-width': 2, 'stroke-linejoin': 'round' };
  add('path', { d: path(start), ...tttLine });
  add('path', { d: path(finish), ...tttLine });

  if (!cct) {
    // 下半支向右下倾斜，左外侧偏左下、右外侧偏右上，避开曲线与垂直参考线
    haloLabel(X(isoTime(385, 0.01)) - 8, Y(385) + 7, '开始 1%', { 'text-anchor': 'end', fill: ink, 'font-size': fs - 0.5 });
    if (!small) {
      haloLabel(X(isoTime(415, 0.5)), Y(415) + 4, '50%', { 'text-anchor': 'middle', fill: soft, 'font-size': fs - 1 });
    }
    haloLabel(X(isoTime(445, 0.99)) + 8, Y(445) - 4, '终了 99%', { 'text-anchor': 'start', fill: ink, 'font-size': fs - 0.5 });
  } else if (!small) {
    haloLabel(X(isoTime(330, 0.99)) + 8, Y(330) - 3, 'TTT 虚线对照', { 'text-anchor': 'start', fill: muted, 'font-size': fs - 1 });
  }

  // 供主图指针点击交互的透明命中底板
  add('rect', {
    x: x0, y: y0, width: x1 - x0, height: y1 - y0,
    fill: 'transparent', class: 'ttt-plot-hit',
  });

}

// 连续冷却：Ps–Pf–K 包络、临界冷速、参考冷却曲线和当前冷却曲线。
function drawCooling(pen, state) {
  const { add, haloLabel, pal, fs, plotBg, ink, soft, muted, hot, haloAttrs } = pen;
  const { x0, x1, X, Y, small, ultraShort } = pen.lay;
  const { defs } = pen;
  let guides = [];
  let curve = [];
  let knob = null;
  let stripTone = hot;
  let pendingOutcome = null;
  let cctZeroNote = false;
    const lines = cctCurves();
    const toXY = ([t, T]) => [X(t), Y(T)];
    const ps = lines.start.map(toXY);
    const pf = lines.finish.map(toXY);
    const zonePath = `${path([...pf, ...ps.slice().reverse()])}Z`;

    const zoneClip = add('clipPath', { id: 'cct-zone-clip' }, null, defs);
    add('path', { d: zonePath }, null, zoneClip);

    // Ps–Pf–K 包络内按转变温度分出珠光体(P)、索氏体(S)、屈氏体(T) 三层组织亚区
    const zoneGroup = add('g', { 'clip-path': 'url(#cct-zone-clip)', 'pointer-events': 'none' });
    const subBands = [
      ['P', 650, A1],
      ['S', 600, 650],
      ['T', T_STOP, 600],
    ];
    for (const [id, lo, hi] of subBands) {
      add('rect', {
        x: x0, y: Y(hi), width: x1 - x0, height: Y(lo) - Y(hi),
        fill: pal[id], 'fill-opacity': themeNow() === 'dark' ? 0.24 : 0.19,
      }, null, zoneGroup);
    }
    for (const divT of [650, 600]) {
      add('line', {
        x1: x0, y1: Y(divT), x2: x1, y2: Y(divT),
        stroke: plotBg, 'stroke-opacity': 0.75, 'stroke-width': 1, 'stroke-dasharray': '3 3',
      }, null, zoneGroup);
    }

    add('path', { d: zonePath, fill: 'none' });
    add('path', { d: path(ps), fill: 'none', stroke: ink, 'stroke-width': 2, 'stroke-linejoin': 'round', 'pointer-events': 'none' });
    add('path', { d: path(pf), fill: 'none', stroke: ink, 'stroke-width': 2, 'stroke-linejoin': 'round', 'pointer-events': 'none' });
    add('line', {
      x1: ps.at(-1)[0], y1: Y(T_STOP), x2: pf.at(-1)[0], y2: Y(T_STOP),
      stroke: ink, 'stroke-width': 2, 'pointer-events': 'none',
    });

    const curveXAt = (arr, targetT) => {
      let best = arr[0];
      for (const pt of arr) {
        if (Math.abs(pt[1] - targetT) < Math.abs(best[1] - targetT)) best = pt;
      }
      return X(best[0]);
    };

    // P 与 S 标在缓斜 Pf 下方空白处，T 标在宽阔包络腹内，均不压黑实线
    haloLabel(Math.min(x1 - 8, curveXAt(lines.finish, 680)), Y(680) + 15, small ? 'P' : '珠光体 P', {
      'text-anchor': 'middle', fill: pal.P, 'font-weight': 650, 'font-size': fs - 0.5,
    });
    haloLabel(Math.min(x1 - 8, curveXAt(lines.finish, 624) + 10), Y(624) + 15, small ? 'S' : '索氏体 S', {
      'text-anchor': 'start', fill: pal.S, 'font-weight': 650, 'font-size': fs - 0.5,
    });
    haloLabel((curveXAt(lines.start, 525) + curveXAt(lines.finish, 525)) / 2, Y(525) + 4, small ? 'T' : '屈氏体 T', {
      'text-anchor': 'middle', fill: pal.T, 'font-weight': 650, 'font-size': fs - 0.5,
    });

    haloLabel(curveXAt(lines.start, 535) - 8, Y(535) + 4, 'Ps', {
      'text-anchor': 'end', fill: ink, 'font-weight': 650,
    });
    haloLabel(curveXAt(lines.finish, 515) + 8, Y(515) + 4, 'Pf', {
      'text-anchor': 'start', fill: ink, 'font-weight': 650,
    });
    haloLabel(pf.at(-1)[0] + 7, Y(T_STOP) + 4, small ? 'K' : `K（${T_STOP}°C 中止线）`, {
      'text-anchor': 'start', fill: ink, 'font-weight': 600, 'font-size': fs - 0.5,
    });

    const coolingPts = (rate, tEnd = T_ROOM) => {
      const pts = [];
      const eMax = Math.log10((A1 - tEnd) / rate);
      const eStart = Math.max(L_MIN, -1);
      if (eStart > eMax) {
        pts.push([X(10 ** eMax), Y(tEnd)]);
        return pts;
      }
      for (let e = eStart; e <= eMax; e += 0.025) {
        const T = A1 - rate * 10 ** e;
        pts.push([X(10 ** e), Y(T)]);
      }
      pts.push([X(10 ** eMax), Y(tEnd)]);
      return pts;
    };

    const crit = criticalRates();
    for (const [sym, sub, rate, labelT] of [['v', 'c', crit.upper, 105], ['v′', 'c', crit.lower, 105]]) {
      const pts = coolingPts(rate, T_ROOM);
      add('path', {
        d: path(pts), fill: 'none', stroke: soft, 'stroke-width': 1.15,
        'stroke-dasharray': '3 4', 'clip-path': 'url(#ttt-clip)', 'pointer-events': 'none',
      });
      const tLabel = (A1 - labelT) / rate;
      if (tLabel >= 10 ** L_MIN && tLabel <= 10 ** L_MAX) {
        const tag = haloLabel(X(tLabel) + 4, Y(labelT), sym, {
          fill: ink, 'font-style': 'italic', 'font-weight': 600, 'font-size': fs - 0.5,
        });
        add('tspan', { 'font-size': fs - 2.5, dy: 3, 'font-style': 'normal' }, sub, tag);
      }
    }

    // 四条典型参考冷却曲线（炉冷 / 空冷 / 油冷 / 水冷）及其室温组织落点标注
    if (state.showRef) {
      for (const [pName, pRate] of CCT_PRESETS) {
        const logDiff = Math.abs(Math.log10(state.rate / pRate));
        if (logDiff < 0.025) continue;
        const pRun = cool(pRate);
        const shortOrg = presetShortOrg(pRun.parts);
        const pTone = dominantTone(pRun.parts, pal);
        const pts = coolingPts(pRate, T_ROOM);
        const refGroup = add('g', { class: 'ttt-ref-hit', 'data-rate': pRate });
        add('title', {}, `点击切换到${pName}（${fmtRate(pRate)}）：${formatPartsInline(pRun.parts)}`, refGroup);
        add('path', {
          d: path(pts), fill: 'none', stroke: pTone, 'stroke-width': 1.35,
          'stroke-opacity': 0.48, 'stroke-dasharray': '6 3', 'clip-path': 'url(#ttt-clip)',
        }, null, refGroup);
        add('path', {
          d: path(pts), fill: 'none', stroke: 'transparent', 'stroke-width': 10, 'clip-path': 'url(#ttt-clip)',
        }, null, refGroup);

        const footX = X((A1 - T_ROOM) / pRate);
        const footY = Y(T_ROOM);
        add('circle', {
          cx: footX, cy: footY, r: 2.8, fill: pTone, 'fill-opacity': 0.85,
        }, null, refGroup);

        if (!ultraShort && logDiff >= 0.2) {
          const tagY = footY + (small ? 11 : 13);
          add('rect', {
            x: footX - 30, y: footY - 4, width: 60, height: small ? 28 : 32,
            fill: 'transparent', class: 'ttt-ref-foot', 'data-rate': pRate,
          }, null, refGroup);
          add('text', {
            x: footX, y: tagY, 'text-anchor': 'middle', 'pointer-events': 'none',
            fill: muted, 'font-size': small ? 9 : 10, 'font-weight': 500, ...haloAttrs,
          }, pName, refGroup);
          add('text', {
            x: footX, y: tagY + (small ? 10.5 : 12), 'text-anchor': 'middle', 'pointer-events': 'none',
            fill: pTone, 'font-size': small ? 9.5 : 10.5, 'font-weight': 650, ...haloAttrs,
          }, small ? shortOrg.replace(/\s+/g, '') : shortOrg, refGroup);
        }
      }
    }

    const run = cool(state.rate);
    const activePts = coolingPts(state.rate, T_ROOM);
    const midArrowPts = coolingPts(state.rate, 330);
    add('path', {
      d: path(activePts), fill: 'none', stroke: hot, 'stroke-width': 2.5,
      'stroke-linejoin': 'round', 'clip-path': 'url(#ttt-clip)', 'pointer-events': 'none',
    });
    if (midArrowPts.length >= 2) {
      add('path', {
        d: path(midArrowPts), fill: 'none', stroke: 'none',
        'marker-end': 'url(#ttt-arrow-hot)', 'clip-path': 'url(#ttt-clip)', 'pointer-events': 'none',
      });
    }

    const tRoom = (A1 - T_ROOM) / state.rate;
    const presetHit = presetNameOfRate(state.rate);
    const kicker = presetHit
      ? `${presetHit}（${fmtRate(state.rate)}）→ 室温最终组织`
      : `冷速 ${fmtRate(state.rate)} → 室温最终组织`;
    pendingOutcome = [X(tRoom), Y(T_ROOM), run.parts, kicker];
    cctZeroNote = run.X === 0;

    stripTone = dominantTone(run.parts, pal);
    guides = [run.start, run.finish].filter(Boolean).map((p) => [p.t, p.T]);
    curve = [...run.samples.map(([t, , f]) => [t, f]), [10 ** L_MAX, run.samples.at(-1)[2]]];
    const safeKnobT = clamp(state.knobT, 120, 690);
    knob = [clamp((A1 - safeKnobT) / state.rate, 10 ** L_MIN, 10 ** L_MAX), safeKnobT];
    return { run, crit, out: { guides, curve, knob, stripTone, pendingOutcome, cctZeroNote } };
}

// 等温：先冷到保温温度、保温、再淬到室温的折线。
function drawHold(pen, state) {
  const { add, pal, hot } = pen;
  const { x0, x1, X, Y, small } = pen.lay;
  let guides = [];
  let curve = [];
  let knob = null;
  let stripTone = hot;
  let pendingOutcome = null;
  let cctZeroNote = false;
    const { T, t } = state;
    const res = hold(T, t);
    const holdStartX = X(0.13);
    const holdEndX = X(t);
    const route = t <= 0.13
      ? [[x0, Y(T_TOP - 20)], [holdEndX, Y(T)]]
      : [[x0, Y(T_TOP - 20)], [holdStartX, Y(T)], [holdEndX, Y(T)]];
    const quenchX = T > T_ROOM ? Math.min(x1 - 2, holdEndX + (small ? 8 : 12)) : holdEndX;
    if (T > T_ROOM) route.push([quenchX, Y(T_ROOM)]);

    add('path', {
      d: path(route), fill: 'none', stroke: hot, 'stroke-width': 2.5,
      'stroke-linejoin': 'round', 'clip-path': 'url(#ttt-clip)', 'pointer-events': 'none',
    });
    if (t > 0.35) {
      const midX = (Math.max(x0, holdStartX) + holdEndX) / 2;
      add('path', {
        d: `M${(midX - 6).toFixed(1)} ${Y(T).toFixed(1)}L${midX.toFixed(1)} ${Y(T).toFixed(1)}`,
        fill: 'none', stroke: 'none', 'marker-end': 'url(#ttt-arrow-hot)', 'pointer-events': 'none',
      });
    }

    const kicker = T > T_ROOM
      ? `${T}°C 保温 ${fmtTime(t)} 后淬至室温`
      : T === T_ROOM
        ? '直接淬至室温（20°C < Ms）→ 室温最终组织'
        : T === MS
          ? '230°C（Ms）→ 淬至室温最终组织'
          : `${T}°C（低于 Ms）→ 淬至室温最终组织`;
    pendingOutcome = [quenchX, Y(T_ROOM), res.parts, kicker];

    if (res.kin) {
      stripTone = pal[res.product.id];
      guides = [[res.kin.ts, T], [res.kin.tf, T]];
      for (let e = L_MIN; e <= L_MAX; e += 0.03) curve.push([10 ** e, isoFraction(T, 10 ** e)]);
    } else {
      stripTone = pal.M;
      curve = [[10 ** L_MIN, martensite(T)], [10 ** L_MAX, martensite(T)]];
    }
    knob = [t, T];
    return { res, out: { guides, curve, knob, stripTone, pendingOutcome, cctZeroNote } };
}

// 下方转变量小图（与主图共用对数时间轴）和主图外框。
function drawStrip(pen, state, cct, { guides, curve, stripTone, cctZeroNote }) {
  const { add, label, haloLabel, fs, plotBg, ink, soft, muted, grid, hot } = pen;
  const { x0, x1, y0, y1, s0, s1, X, Y, SY, small } = pen.lay;
  // 下方：转变量随时间演化曲线（与主图严格共用对数时间轴）
  add('rect', { x: x0, y: s0, width: x1 - x0, height: s1 - s0, fill: 'none', stroke: soft });
  add('line', { x1: x0, y1: SY(0.5), x2: x1, y2: SY(0.5), stroke: grid });
  for (const f of [0, 0.5, 1]) {
    label(x0 - 7, SY(f) + 4, String(f * 100), { 'text-anchor': 'end' });
  }
  const stripTitle = cct
    ? '珠光体型转变量 / %'
    : kinetics(state.T)
      ? '等温转变量 / %'
      : `${state.T}°C 马氏体转变量（非等温）/ %`;
  haloLabel(x0 + 8, s0 + (small ? 13 : 15), stripTitle, { fill: ink, 'font-size': fs - 0.5, 'font-weight': 500 });
  if (cctZeroNote && !small) {
    haloLabel((x0 + x1) / 2, SY(0.5) + 4, '冷却曲线未进入 Ps 区（珠光体型 0%，过冷至 Ms 以下生成马氏体与残余奥氏体）', {
      'text-anchor': 'middle', fill: muted, 'font-size': fs - 1,
    });
  }

  for (const [t, T] of guides) {
    if (t > 10 ** L_MAX || t < 10 ** L_MIN) continue;
    add('line', {
      x1: X(t), y1: Y(T), x2: X(t), y2: s1,
      stroke: hot, 'stroke-opacity': 0.7, 'stroke-dasharray': '3 3', 'pointer-events': 'none',
    });
    add('circle', {
      cx: X(t), cy: Y(T), r: 3.5, fill: plotBg, stroke: hot, 'stroke-width': 1.6, 'pointer-events': 'none',
    });
  }

  const shown = curve.filter(([t]) => t >= 10 ** L_MIN && t <= 10 ** L_MAX).map(([t, f]) => [X(t), SY(f)]);
  if (shown.length > 1) {
    add('path', {
      d: path(shown), fill: 'none', stroke: stripTone, 'stroke-width': 2.2,
      'stroke-linejoin': 'round', 'pointer-events': 'none',
    });
  }

  add('rect', {
    x: x0, y: y0, width: x1 - x0, height: y1 - y0,
    fill: 'none', stroke: ink, 'stroke-width': 1.35, 'pointer-events': 'none',
  });

  if (!cct) {
    const f = kinetics(state.T) ? isoFraction(state.T, state.t) : martensite(state.T);
    add('line', {
      x1: X(state.t), y1: Y(state.T), x2: X(state.t), y2: SY(f),
      stroke: hot, 'stroke-width': 1, 'stroke-opacity': 0.75, 'pointer-events': 'none',
    });
    add('circle', {
      cx: X(state.t), cy: SY(f), r: 4.5, fill: stripTone, stroke: plotBg, 'stroke-width': 2, 'pointer-events': 'none',
    });
  }

}

// 室温终点下方的最终组织标注牌（在参考虚线与边框之后画，免得虚线穿字）。
function drawOutcomeCard(pen, anchorX, anchorY, parts, kickerText) {
  const { add, pal, plotBg, panelBg, ink, muted, lineStrong, hot } = pen;
  const { x0, x1, y1, Y, small, ultraShort } = pen.lay;
  const domColor = dominantTone(parts, pal);
  const mainStr = formatPartsInline(parts, small);
  const titleFont = small ? 10 : 11.5;
  const kickerFont = small ? 9 : 10;
  const showKicker = Boolean(kickerText) && !ultraShort;
  const swatchAllowance = parts.length * (small ? 10 : 12);
  const contentW = Math.max(
    estimateTextWidth(mainStr, titleFont) + swatchAllowance,
    showKicker ? estimateTextWidth(kickerText, kickerFont) + 8 : 0,
  );
  const padX = small ? 8 : 11;
  const cardW = clamp(Math.ceil(contentW + padX * 2), 92, x1 - x0 - 12);
  const cardH = showKicker ? (small ? 32 : 36) : (small ? 20 : 24);
  const cx = clamp(anchorX, x0 + cardW / 2 + 5, x1 - cardW / 2 - 5);
  const minTop = Math.min(y1 - cardH - 2, Math.max(anchorY + (small ? 8 : 14), Y(MF) + 3));
  const cardTop = clamp(y1 - cardH - (small ? 2 : 4), minTop, y1 - cardH - 2);
  const cardLeft = cx - cardW / 2;

  add('path', {
    d: `M${anchorX.toFixed(1)} ${anchorY.toFixed(1)}L${anchorX.toFixed(1)} ${((anchorY + cardTop) / 2).toFixed(1)}L${cx.toFixed(1)} ${cardTop.toFixed(1)}`,
    fill: 'none',
    stroke: hot,
    'stroke-width': 1.25,
    'stroke-dasharray': '2.5 2.5',
    'pointer-events': 'none',
  });
  add('circle', {
    cx: anchorX, cy: anchorY, r: 4,
    fill: domColor, stroke: plotBg, 'stroke-width': 1.6, 'pointer-events': 'none',
  });

  const gCard = add('g', { 'pointer-events': 'none' });
  add('rect', {
    x: cardLeft, y: cardTop, width: cardW, height: cardH, rx: 2,
    fill: panelBg, 'fill-opacity': 0.99, stroke: lineStrong, 'stroke-width': 1,
  }, null, gCard);
  add('line', {
    x1: cardLeft + 0.5, y1: cardTop + 1, x2: cardLeft + cardW - 0.5, y2: cardTop + 1,
    stroke: domColor, 'stroke-width': 2,
  }, null, gCard);

  if (showKicker) {
    add('text', {
      x: cx, y: cardTop + (small ? 12 : 13.5),
      'text-anchor': 'middle', fill: muted, 'font-size': kickerFont, 'font-weight': 500,
    }, kickerText, gCard);
  }

  const rowY = showKicker ? cardTop + cardH - (small ? 6 : 7) : cardTop + cardH / 2 + 4;
  const textNode = add('text', {
    x: cx, y: rowY,
    'text-anchor': 'middle', fill: ink, 'font-size': titleFont, 'font-weight': 650,
  }, null, gCard);
  parts.forEach(([name, val], idx) => {
    if (idx > 0) {
      add('tspan', { fill: muted, 'font-weight': 500 }, ' + ', textNode);
    }
    const pColor = pal[NAME_TO_ID[name] || 'A'];
    add('tspan', { fill: pColor }, '● ', textNode);
    const shownName = small ? (COMPACT_NAME[name] || name) : name;
    add('tspan', { fill: ink }, `${shownName} ${pct(val)}`, textNode);
  });
}

// 可拖拽控制点（外圈微光环 + 大透明触控热区）。
function drawKnob(pen, knob) {
  const { add, plotBg, hot } = pen;
  const { x0, x1, y0, y1, X, Y } = pen.lay;
  const kx = clamp(X(knob[0]), x0, x1);
  const ky = clamp(Y(knob[1]), y0, y1);
  add('circle', {
    cx: kx, cy: ky, r: 11, fill: hot, 'fill-opacity': 0.16, 'pointer-events': 'none',
  });
  add('circle', {
    cx: kx, cy: ky, r: 6.5, fill: hot, stroke: plotBg, 'stroke-width': 2, 'pointer-events': 'none',
  });
  add('circle', {
    cx: kx, cy: ky, r: 18, fill: 'transparent', class: 'ttt-knob-hit',
  });
}

export async function mount(stage, side) {
  const plateEl = document.createElement('div');
  plateEl.className = 'plate';
  plateEl.innerHTML = '<strong id="ttt-plate-title">共析钢等温转变图（TTT）</strong><span id="ttt-plate-sub">w(C) = 0.77% · 等温保温与淬火后室温组织</span>';

  const refBtn = tool('ttt-ref', '参考冷速', 'curves');
  refBtn.setAttribute('aria-pressed', 'true');
  const resetBtn = tool('ttt-reset', '复位', 'reset');
  const toolsEl = stageTools(refBtn, resetBtn);

  const svg = svgEl('svg');
  svg.setAttribute('class', 'stage-svg');
  svg.setAttribute('xmlns', SVG_NS);
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', '共析钢过冷奥氏体转变图');
  svg.style.touchAction = 'pan-y';
  stage.append(plateEl, toolsEl, svg);

  const state = {
    mode: 'ttt',
    T: 600,
    t: 3,
    rate: 40,
    knobT: 480,
    showRef: true,
  };

  side.innerHTML = `
    <h2>过冷奥氏体转变图</h2>
    <div class="seg cols-2" id="mode" role="group" aria-label="转变图类型">
      <button type="button" data-mode="ttt">等温 TTT</button>
      <button type="button" data-mode="cct">连续冷却 CCT</button>
    </div>
    <section id="ttt-ctl">
      <div class="field-head"><label class="sec-title" for="hold-t">等温温度</label><output id="hold-t-out"></output></div>
      <input id="hold-t" type="range" min="${T_ROOM}" max="720" step="5" />
      <div class="field-head"><label class="sec-title" for="hold-s">保温时间</label><output id="hold-s-out"></output></div>
      <input id="hold-s" type="range" min="${L_MIN}" max="${L_MAX}" step="0.02" />
      <div id="ttt-presets" role="group" aria-label="典型等温热处理预设">
        ${TTT_PRESETS.map(([name, T, t]) => `<button type="button" class="choice" data-t="${T}" data-s="${t}">${name}</button>`).join('')}
      </div>
    </section>
    <section id="cct-ctl">
      <div class="field-head"><label class="sec-title" for="rate">冷却速度</label><output id="rate-out"></output></div>
      <input id="rate" type="range" min="-2" max="3" step="0.02" />
      <div class="row" id="presets" role="group" aria-label="冷却方式预设">
        ${CCT_PRESETS.map(([name, r]) => `<button type="button" class="choice" data-rate="${r}">${name}</button>`).join('')}
      </div>
    </section>
    <section class="readout" aria-live="polite">
      <div class="stat" id="stats"></div>
      <div class="bars" id="bars"></div>
    </section>
    <p class="callout" id="say"></p>
    <p class="hint">共析碳钢，w(C) = 0.77%，A₁ = 727°C，Ms = 230°C，Mf = −50°C。时间自冷至 A₁ 起算；CCT 曲线由等温动力学按叠加法则求得，末端标出冷至室温（20°C）的最终组织。</p>
  `;
  const $ = (id) => side.querySelector(id);

  function tones() {
    return themeNow() === 'dark' ? PALETTE.dark : PALETTE.light;
  }

  let lay = null;
  function layout() {
    syncPlateText();
    const box = svg.getBoundingClientRect();
    const W = Math.max(320, Math.round(box.width) || 960);
    const H = Math.max(300, Math.round(box.height) || 700);
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    const small = W < 580 || H < 460;
    const ultraShort = H < 360;
    const x0 = small ? 46 : 58;
    const x1 = W - (small ? 14 : 20);
    const stripH = ultraShort ? 44 : small ? clamp(H * 0.165, 50, 74) : clamp(H * 0.185, 86, 130);
    const s1 = H - (small ? 28 : 38);
    const s0 = s1 - stripH;
    const plateBottom = (plateEl.offsetTop || (small ? 8 : 12)) + (plateEl.offsetHeight || (small ? 42 : 52));
    const y0 = Math.max(small ? 68 : 86, Math.round(plateBottom + (small ? 18 : 20)));
    const y1 = s0 - (small ? 14 : 20);
    const X = (t) => x0 + ((Math.log10(t) - L_MIN) / (L_MAX - L_MIN)) * (x1 - x0);
    const Y = (T) => y0 + ((T_TOP - T) / (T_TOP - T_BOT)) * (y1 - y0);
    const SY = (f) => s1 - f * (s1 - s0);
    lay = {
      W, H, x0, x1, y0, y1, s0, s1, X, Y, SY, small, ultraShort,
      time: (x) => 10 ** (L_MIN + ((x - x0) / (x1 - x0)) * (L_MAX - L_MIN)),
      temp: (y) => T_TOP - ((y - y0) / (y1 - y0)) * (T_TOP - T_BOT),
    };
  }

  let lastStats = '';
  let lastBars = '';
  let lastSay = '';

  function syncReadout(statsHtml, barsHtml, sayText) {
    if (statsHtml !== lastStats) {
      lastStats = statsHtml;
      $('#stats').innerHTML = statsHtml;
    }
    if (barsHtml !== lastBars) {
      lastBars = barsHtml;
      $('#bars').innerHTML = barsHtml;
    }
    if (sayText !== lastSay) {
      lastSay = sayText;
      $('#say').textContent = sayText;
    }
  }

  function bars(parts, pal) {
    return `<div class="bar-group"><div class="sec-title">冷到室温（20°C）的最终组织</div>${parts.map(([name, value]) => {
      const hex = pal[NAME_TO_ID[name] || 'A'];
      return `<div class="bar-row"><div><span><i class="swatch" style="background:${hex}"></i>${name}</span><b>${pct(value)}</b></div><div class="bar"><i style="width:${value.toFixed(1)}%;background:${hex}"></i></div></div>`;
    }).join('')}</div>`;
  }

  function paintTtt(res, pal) {
    const { T, t } = state;
    $('#hold-t').value = String(T);
    $('#hold-s').value = String(Math.log10(t));
    $('#hold-t-out').textContent = `${T}°C`;
    $('#hold-s-out').textContent = fmtTime(t);
    for (const b of side.querySelectorAll('#ttt-presets button')) {
      const match = Math.abs(Number(b.dataset.t) - T) < 1 && Math.abs(Math.log10(t / Number(b.dataset.s))) < 0.03;
      b.setAttribute('aria-pressed', String(match));
    }
    let statsHtml;
    let sayText;
    if (res.kin) {
      statsHtml = `
        <span>等温产物</span><b>${res.product.name}（${SYMBOL_OF[res.product.id]}）</b>
        <span>转变开始 / 终了</span><b>${fmtTime(res.kin.ts)} / ${fmtTime(res.kin.tf)}</b>
        <span>保温终了已转变</span><b>${pct(res.X * 100)}</b>`;
      sayText = res.X < 0.01
        ? '尚未越过 1% 开始线（孕育期内），过冷奥氏体基本未分解；此时淬至室温，得到马氏体与残余奥氏体。'
        : res.X < 0.99
          ? `等温部分转变：已生成的${res.product.name}保留至室温，未转变的过冷奥氏体随后淬冷越过 Ms，转变为马氏体与残余奥氏体。`
          : `已越过 99% 终了线，过冷奥氏体基本全部转变为${res.product.name}，随后冷却组织不再改变。`;
    } else {
      statsHtml = `
        <span>转变类型</span><b>马氏体非扩散型转变</b>
        <span>${T}°C 马氏体转变量</span><b>${pct(martensite(T) * 100)}</b>`;
      sayText = T === MS
        ? '温度恰好位于 Ms（230°C），马氏体转变尚未开始（当前 0%）；继续冷至室温时生成马氏体与残余奥氏体。'
        : '温度低于 Ms（230°C）。马氏体为非扩散变温转变，无孕育期，转变量仅取决于所达最低温度，延长保温时间不增加马氏体量。';
    }
    syncReadout(statsHtml, bars(res.parts, pal), sayText);
  }

  function paintCct(run, crit, pal) {
    $('#rate').value = String(Math.log10(state.rate));
    $('#rate-out').textContent = fmtRate(state.rate);
    for (const b of side.querySelectorAll('#presets button')) {
      const match = Math.abs(Math.log10(state.rate / Number(b.dataset.rate))) < 0.02;
      b.setAttribute('aria-pressed', String(match));
    }
    const at = (p) => (p ? `${Math.round(p.T)}°C，${fmtTime(p.t)}` : '—');
    const regime = !run.start
      ? '高于 v<sub>c</sub>（完全淬火）'
      : !run.finish
        ? 'v′<sub>c</sub>–v<sub>c</sub>（混合组织）'
        : '低于 v′<sub>c</sub>（珠光体型）';
    const finishDesc = run.finish
      ? at(run.finish)
      : run.start
        ? `${T_STOP}°C K 线中止（${pct(run.X * 100)}）`
        : '—';
    const statsHtml = `
      <span>冷速区间</span><b>${regime}</b>
      <span>碰到 Ps</span><b>${at(run.start)}</b>
      <span>碰到 Pf / 中止</span><b>${finishDesc}</b>
      <span>临界冷速 v<sub>c</sub> / v′<sub>c</sub></span><b>${fmtRate(crit.upper)} / ${fmtRate(crit.lower)}</b>`;
    const sayText = !run.start
      ? '冷却速度高于上临界冷速 vc，冷却曲线避开 Ps 鼻尖直达 Ms 以下，室温得到马氏体与残余奥氏体。'
      : !run.finish
        ? `冷却速度介于 v′c 与 vc 之间：穿过 Ps 后生成约 ${pct(run.X * 100)} ${run.product.name}，冷至 K 线（${T_STOP}°C）转变中止，剩余过冷奥氏体冷至 Ms 以下转变为马氏体与残余奥氏体。`
        : `冷却速度低于下临界冷速 v′c，穿过 Pf 线时全部转变为${run.product.name}；冷速越慢，转变温度越高，片层间距越粗。`;
    syncReadout(statsHtml, bars(run.parts, pal), sayText);
  }

  function draw() {
    layout();
    const pal = tones();
    const cct = state.mode === 'cct';
    svg.setAttribute(
      'aria-label',
      cct
        ? `共析钢连续冷却 CCT 图，冷速 ${fmtRate(state.rate)}`
        : `共析钢等温转变 TTT 图，${state.T}°C，${fmtTime(state.t)}`,
    );
    svg.replaceChildren();
    const pen = makePen(svg, lay, pal);
    drawFrame(pen, cct);
    drawIsoCurves(pen, cct);
    let out;
    if (cct) {
      const drawn = drawCooling(pen, state);
      out = drawn.out;
      paintCct(drawn.run, drawn.crit, pal);
    } else {
      const drawn = drawHold(pen, state);
      out = drawn.out;
      paintTtt(drawn.res, pal);
    }
    drawStrip(pen, state, cct, out);
    if (out.pendingOutcome) drawOutcomeCard(pen, ...out.pendingOutcome);
    drawKnob(pen, out.knob);
  }

  function syncPlateText() {
    const cct = state.mode === 'cct';
    const narrowStage = (stage.clientWidth || 960) < 580;
    plateEl.querySelector('#ttt-plate-title').textContent = cct
      ? '共析钢连续冷却转变图（CCT）'
      : '共析钢等温转变图（TTT）';
    plateEl.querySelector('#ttt-plate-sub').textContent = narrowStage
      ? 'w(C) = 0.77% · 室温最终组织'
      : cct
        ? 'w(C) = 0.77% · 连续冷却曲线与室温最终组织'
        : 'w(C) = 0.77% · 等温保温与淬火后室温组织';
  }

  function paintMode() {
    const cct = state.mode === 'cct';
    for (const b of side.querySelectorAll('#mode button')) {
      b.setAttribute('aria-pressed', String(b.dataset.mode === state.mode));
    }
    $('#ttt-ctl').hidden = cct;
    $('#cct-ctl').hidden = !cct;
    refBtn.hidden = !cct;
    refBtn.setAttribute('aria-pressed', String(state.showRef));
    syncPlateText();
  }

  function setHold(T, t) {
    state.T = clamp(Math.round(T / 5) * 5, T_ROOM, 720);
    state.t = clamp(t, 10 ** L_MIN, 10 ** L_MAX);
    draw();
  }

  function setRate(rate, knobT = state.knobT) {
    state.rate = clamp(rate, 0.01, 1000);
    state.knobT = clamp(knobT, 120, 690);
    draw();
  }

  function pointAt(ev) {
    if (!lay) return;
    const ctm = svg.getScreenCTM();
    if (!ctm) return;
    const pt = svg.createSVGPoint();
    pt.x = ev.clientX;
    pt.y = ev.clientY;
    const p = pt.matrixTransform(ctm.inverse());
    if (p.y > lay.y1 + 10 || p.y < lay.y0 - 6) return;
    const t = lay.time(clamp(p.x, lay.x0, lay.x1));
    const T = lay.temp(p.y);
    if (state.mode === 'ttt') {
      setHold(T, t);
    } else {
      const knobT = clamp(T, 120, 690);
      setRate((A1 - knobT) / t, knobT);
    }
  }

  let dragging = false;
  svg.addEventListener('pointerdown', (ev) => {
    const refHit = ev.target.closest?.('.ttt-ref-hit');
    if (refHit) {
      const r = Number(refHit.dataset.rate);
      if (Number.isFinite(r) && r > 0) setRate(r, 480);
      return;
    }
    if (ev.pointerType === 'touch' && !ev.target.closest?.('.ttt-knob-hit')) {
      // 触屏点按画布直接定位，但不劫持整页纵向滚动；按住控制圆点时可连续拖动
      pointAt(ev);
      return;
    }
    dragging = true;
    svg.classList.add('dragging');
    svg.setPointerCapture?.(ev.pointerId);
    pointAt(ev);
  });
  svg.addEventListener('pointermove', (ev) => {
    if (dragging) pointAt(ev);
  });
  const endDrag = () => {
    if (!dragging) return;
    dragging = false;
    svg.classList.remove('dragging');
  };
  svg.addEventListener('pointerup', endDrag);
  svg.addEventListener('pointercancel', endDrag);

  $('#mode').addEventListener('click', (ev) => {
    const b = ev.target.closest('button');
    if (!b || b.dataset.mode === state.mode) return;
    state.mode = b.dataset.mode;
    paintMode();
    draw();
  });
  $('#hold-t').addEventListener('input', (ev) => setHold(Number(ev.target.value), state.t));
  $('#hold-s').addEventListener('input', (ev) => setHold(state.T, 10 ** Number(ev.target.value)));
  $('#ttt-presets').addEventListener('click', (ev) => {
    const b = ev.target.closest('button');
    if (!b) return;
    setHold(Number(b.dataset.t), Number(b.dataset.s));
  });
  $('#rate').addEventListener('input', (ev) => setRate(10 ** Number(ev.target.value)));
  $('#presets').addEventListener('click', (ev) => {
    const b = ev.target.closest('button');
    if (b) setRate(Number(b.dataset.rate), 480);
  });

  refBtn.addEventListener('click', () => {
    state.showRef = !state.showRef;
    refBtn.setAttribute('aria-pressed', String(state.showRef));
    draw();
  });

  resetBtn.addEventListener('click', () => {
    if (state.mode === 'cct') {
      state.showRef = true;
      refBtn.setAttribute('aria-pressed', 'true');
      setRate(40, 480);
    } else {
      setHold(600, 3);
    }
  });

  const off = onTheme(draw);
  let sizeKey = '';
  const observer = new ResizeObserver(() => {
    const box = svg.getBoundingClientRect();
    const key = `${Math.round(box.width)}x${Math.round(box.height)}`;
    if (key === sizeKey) return;
    sizeKey = key;
    draw();
  });
  observer.observe(svg);
  paintMode();
  draw();

  return {
    destroy() {
      off();
      observer.disconnect();
    },
    capture() {
      return svg;
    },
  };
}
