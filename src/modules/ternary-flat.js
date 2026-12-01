// 三元相图的平面画面：等温截面、垂直截面和液相面投影，都画进同一个 svg。
// shared 里放垂直截面的绘图区和取景尺寸，点选与尺寸监听在 ternary.js 里读。
import {
  amounts,
  horizontal,
  regionAt,
  toXY,
  isothermCaptions,
  liquidArcs,
  liquidFanTies,
  limitedSolidusRidges,
  compositionGrid,
  verticalPlaneColor,
  sectionLabels,
  verticalSection,
  verticalLegend,
  sectionLineStyle,
  pickLegendLine,
  featureMarks,

  TERNARY_PAINT,
} from '../core/ternary.js';
import { isoButterfly, isoLiquidus, isoSolidus, isoTies } from '../core/ternary-iso.js';
import { svgArrowHead } from '../core/arrow.js';
import { cssVar, themeNow } from '../theme.js';
import { svgEl as el } from '../svg.js';
import { alloyW, compArea, cornerInk, currentModel, directionColor, drawPhaseTags, ends, featureInk, gridInk, inkColor, labelBoard, markInk, paintOf, polyPath, primaryCandidates, regionD, relaxGrid, sectionProblems, verticalFillUrl, xyOf, xyzOn } from './ternary-common.js';

export function flatPainter({ state, svg, legend, surfaceZ, shared }) {
  function boundZ(model, w, kind) {
    const key = `${model.key}:${kind}:${w.map((v) => v.toFixed(5)).join(',')}`;
    const cached = surfaceZ.get(key);
    if (cached != null) return cached;
    let lo = 0;
    let hi = 1;
    for (let k = 0; k < 14; k += 1) {
      const mid = (lo + hi) / 2;
      const hit = regionAt(model, w, mid);
      const above = kind === 'liquidus' ? hit?.name === 'L' : Boolean(hit?.phases.includes('L'));
      if (above) hi = mid;
      else lo = mid;
    }
    const z = (lo + hi) / 2;
    surfaceZ.set(key, z);
    return z;
  }

  function heightGrid(model, kind, n) {
    const z = [];
    for (let i = 0; i <= n; i += 1) {
      z.push([]);
      for (let j = 0; j <= n - i; j += 1) {
        const w = [i / n, j / n, (n - i - j) / n];
        z[i].push(boundZ(model, w, kind));
      }
    }
    return z;
  }

  function contourLines(grid, n, levels) {
    const out = [];
    const cut = (p, q, t) => {
      const dz = q[2] - p[2] || 1e-9;
      const u = (t - p[2]) / dz;
      return [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u, t];
    };
    for (const t of levels) {
      const segs = [];
      for (let i = 0; i < n; i += 1) {
        for (let j = 0; j < n - i; j += 1) {
          const tris = [[xyzOn(grid, n, i, j), xyzOn(grid, n, i + 1, j), xyzOn(grid, n, i, j + 1)]];
          if (i + j + 1 < n) tris.push([xyzOn(grid, n, i + 1, j), xyzOn(grid, n, i + 1, j + 1), xyzOn(grid, n, i, j + 1)]);
          for (const tri of tris) {
            const hits = [];
            for (let e = 0; e < 3; e += 1) {
              const p = tri[e];
              const q = tri[(e + 1) % 3];
              if ((p[2] - t) * (q[2] - t) < 0) hits.push(cut(p, q, t));
            }
            if (hits.length >= 2) segs.push(hits);
          }
        }
      }
      const used = new Set();
      const tol = 2 / n;
      for (let s = 0; s < segs.length; s += 1) {
        if (used.has(s)) continue;
        used.add(s);
        const line = [segs[s][0], segs[s][1]];
        let grew = true;
        while (grew) {
          grew = false;
          const head = line[0];
          const tail = line[line.length - 1];
          for (let k = 0; k < segs.length; k += 1) {
            if (used.has(k)) continue;
            const [p, q] = segs[k];
            const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < tol;
            if (near(tail, p)) { line.push(q); used.add(k); grew = true; break; }
            if (near(tail, q)) { line.push(p); used.add(k); grew = true; break; }
            if (near(head, q)) { line.unshift(p); used.add(k); grew = true; break; }
            if (near(head, p)) { line.unshift(q); used.add(k); grew = true; break; }
          }
        }
        let minX = Infinity;
        let maxX = -Infinity;
        let minY = Infinity;
        let maxY = -Infinity;
        for (const p of line) {
          minX = Math.min(minX, p[0]);
          maxX = Math.max(maxX, p[0]);
          minY = Math.min(minY, p[1]);
          maxY = Math.max(maxY, p[1]);
        }
        if (Math.max(maxX - minX, maxY - minY) < 0.28) continue;
        out.push({ t, line });
      }
    }
    return out;
  }

  function drawCompositionGrid(scale, origin, host = svg) {
    for (const [p, q] of compositionGrid()) {
      const a = xyOf(p, scale, origin);
      const b = xyOf(q, scale, origin);
      host.appendChild(el('line', {
        x1: a[0], y1: a[1], x2: b[0], y2: b[1],
        stroke: gridInk(), 'stroke-opacity': TERNARY_PAINT.grid, 'stroke-width': 0.7,
      }));
    }
  }

  function segment(p, q, scale, origin, attrs) {
    const a = xyOf(p, scale, origin);
    const b = xyOf(q, scale, origin);
    svg.appendChild(el('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], ...attrs }));
  }

  function dot(w, scale, origin, fill, text) {
    const [x, y] = xyOf(w, scale, origin);
    svg.appendChild(el('circle', { cx: x, cy: y, r: 3.4, fill }));
    if (text) svg.appendChild(el('text', { x: x + 7, y: y - 6, 'font-size': 13, 'font-weight': 700, fill }, text));
  }

  // 过合金点 O 的那条结线，两端是这一温度的液相和 α 成分。
  function drawAlloyTie(model, scale, origin, color) {
    const w = alloyW(state);
    if (!w) return;
    const tie = amounts(model, w, state.T)?.tie;
    if (tie) {
      segment(tie[0], tie[1], scale, origin, { stroke: color, 'stroke-width': 2, 'stroke-linecap': 'round' });
      dot(tie[0], scale, origin, color);
      dot(tie[1], scale, origin, color);
    }
    dot(w, scale, origin, color, 'O');
  }

  // 平衡凝固时液相、α 成分各走一条线，结线绕 O 转，投影成蝴蝶形。
  function drawButterfly(scale, origin, ink) {
    const w = alloyW(state);
    if (!w) return;
    const dark = themeNow() === 'dark';
    const liqCol = dark ? '#7cb8e8' : '#2e6e9e';
    const solCol = cssVar('--plane');
    const tieCol = directionColor();
    const haloCol = cssVar('--stage-cool');
    const isFull = state.isoAnim.full;
    const bf = isoButterfly(currentModel(state).melt, w, isFull ? null : state.T, 44);
    const [ox, oy] = xyOf(w, scale, origin);

    const drawCurveArrow = (pts, color, opacity = 1) => {
      if (pts.length < 4) return;
      const mid = Math.floor(pts.length * 0.55);
      const b = xyOf(pts[mid], scale, origin);
      let a = xyOf(pts[mid - 1], scale, origin);
      for (let k = mid - 1; k >= 0; k -= 1) {
        const cand = xyOf(pts[k], scale, origin);
        if (Math.hypot(b[0] - cand[0], b[1] - cand[1]) >= 10) {
          a = cand;
          break;
        }
      }
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) >= 6) {
        svg.appendChild(el('path', { d: svgArrowHead(a, b, 2.2), fill: color, 'fill-opacity': opacity }));
      }
    };

    const drawHaloMarker = (ptW, r, fillCol, labelText, opacity = 1, dxBias = 0, dyBias = 0) => {
      const [px, py] = xyOf(ptW, scale, origin);
      svg.appendChild(el('circle', {
        cx: px, cy: py, r, fill: fillCol, 'fill-opacity': opacity,
        stroke: haloCol, 'stroke-width': 1.6, 'stroke-opacity': opacity,
      }));
      if (!labelText) return;
      const vx = px - ox + dxBias;
      const vy = py - oy + dyBias;
      const len = Math.hypot(vx, vy) || 1;
      const tx = px + (vx / len) * 14;
      const ty = py + (vy / len) * 13;
      const anchor = Math.abs(vx) < len * 0.25 ? 'middle' : vx >= 0 ? 'start' : 'end';
      svg.appendChild(el('text', {
        x: tx, y: ty, 'text-anchor': anchor, 'dominant-baseline': 'middle',
        'font-size': 12, 'font-weight': 700, fill: fillCol, opacity,
        stroke: haloCol, 'stroke-width': 3, 'paint-order': 'stroke',
      }, labelText));
    };

    if (!isFull && bf.full.length >= 2) {
      svg.appendChild(el('path', {
        d: polyPath(bf.full.map((r) => r.liquid), scale, origin, false),
        fill: 'none', stroke: liqCol, 'stroke-opacity': 0.3, 'stroke-width': 1.2, 'stroke-dasharray': '3 3',
      }));
      svg.appendChild(el('path', {
        d: polyPath(bf.full.map((r) => r.alpha), scale, origin, false),
        fill: 'none', stroke: solCol, 'stroke-opacity': 0.3, 'stroke-width': 1.2, 'stroke-dasharray': '3 3',
      }));
    }

    if (bf.liquidWing.length >= 3) {
      svg.appendChild(el('path', {
        d: polyPath(bf.liquidWing, scale, origin, true),
        fill: liqCol, 'fill-opacity': 0.17, stroke: 'none',
      }));
    }
    if (bf.solidWing.length >= 3) {
      svg.appendChild(el('path', {
        d: polyPath(bf.solidWing, scale, origin, true),
        fill: solCol, 'fill-opacity': 0.22, stroke: 'none',
      }));
    }

    const active = bf.active;
    if (active.length >= 2) {
      const maxFan = 8;
      const step = Math.max(1, Math.floor((active.length - 1) / maxFan));
      for (let i = 0; i < active.length; i += step) {
        const u = i / Math.max(1, active.length - 1);
        segment(active[i].liquid, active[i].alpha, scale, origin, {
          stroke: ink,
          'stroke-opacity': (0.14 + 0.28 * u).toFixed(2),
          'stroke-width': 0.9,
        });
      }
      const liqPts = active.map((r) => r.liquid);
      const solPts = active.map((r) => r.alpha);
      svg.appendChild(el('path', {
        d: polyPath(liqPts, scale, origin, false),
        fill: 'none', stroke: liqCol, 'stroke-width': 2.3, 'stroke-linecap': 'round',
      }));
      svg.appendChild(el('path', {
        d: polyPath(solPts, scale, origin, false),
        fill: 'none', stroke: solCol, 'stroke-width': 2.3, 'stroke-linecap': 'round',
      }));
      drawCurveArrow(liqPts, liqCol, 0.95);
      drawCurveArrow(solPts, solCol, 0.95);
    }

    if (!isFull && bf.state?.phase === 'L+α' && bf.state.liquid && bf.state.alpha) {
      const liqIso = isoLiquidus(currentModel(state).melt, state.T);
      const solIso = isoSolidus(currentModel(state).melt, state.T);
      if (liqIso.length === 2) {
        segment(liqIso[0], liqIso[1], scale, origin, {
          stroke: liqCol, 'stroke-width': 1.4, 'stroke-opacity': 0.65, 'stroke-dasharray': '5 3',
        });
      }
      if (solIso.length === 2) {
        segment(solIso[0], solIso[1], scale, origin, {
          stroke: solCol, 'stroke-width': 1.4, 'stroke-opacity': 0.65, 'stroke-dasharray': '5 3',
        });
      }
      segment(bf.state.liquid, bf.state.alpha, scale, origin, {
        stroke: tieCol, 'stroke-width': 2.5, 'stroke-linecap': 'round',
      });
      drawHaloMarker(bf.state.liquid, 4.4, liqCol, 'L(T)', 1, 0, -4);
      drawHaloMarker(bf.state.alpha, 4.4, solCol, 'α(T)', 1, 0, 4);
    }

    if (bf.full.length) {
      const showFinal = isFull || bf.state?.phase === 'α';
      drawHaloMarker(bf.full[0].alpha, 3.2, solCol, 'α₀', isFull || bf.state?.phase !== 'L' ? 0.92 : 0.45);
      drawHaloMarker(bf.full[bf.full.length - 1].liquid, 3.2, liqCol, 'Lₙ', showFinal ? 0.95 : 0.48);
    }

    svg.appendChild(el('circle', { cx: ox, cy: oy, r: 4.2, fill: tieCol, stroke: haloCol, 'stroke-width': 1.5 }));
    svg.appendChild(el('text', {
      x: ox + 8, y: oy - 7, 'font-size': 13, 'font-weight': 700, fill: tieCol,
      stroke: haloCol, 'stroke-width': 3, 'paint-order': 'stroke',
    }, 'O'));

    // 左下角空白区域放紧凑图例，避免遮挡成分三角形
    const items = [
      { kind: 'box', color: liqCol, label: '液相成分轨迹' },
      { kind: 'box', color: solCol, label: '固相成分轨迹' },
      { kind: 'line', color: tieCol, label: '当前结线' },
    ];
    items.forEach((item, idx) => {
      const y = 554 + idx * 18;
      if (item.kind === 'line') {
        svg.appendChild(el('line', { x1: 18, y1: y - 4, x2: 30, y2: y - 4, stroke: item.color, 'stroke-width': 2.4 }));
      } else {
        svg.appendChild(el('rect', { x: 18, y: y - 9, width: 10, height: 10, fill: item.color, rx: 1 }));
      }
      svg.appendChild(el('text', { x: 36, y, 'font-size': 11.5, fill: ink }, item.label));
    });
  }

  function drawFlat() {
    const model = currentModel(state);
    const ink = inkColor();
    const muted = cssVar('--muted');
    const dir = directionColor();
    legend.hidden = true;
    svg.style.cursor = state.mode === 'vert' && !state.error ? 'crosshair' : '';
    svg.replaceChildren();
    svg.appendChild(el('rect', { x: 0, y: 0, width: 640, height: 640, fill: cssVar('--stage-cool') }));
    if (state.mode === 'vert') {
      drawVertical(model, ink, muted);
      return;
    }
    const origin = [70, 560];
    const scale = 500;
    const corners = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    let drawScale = scale;
    let drawOrigin = origin;
    if (state.mode === 'iso') [drawScale, drawOrigin] = drawIsoSection(model, ink, muted, dir, corners);
    else drawProjection(model, ink, muted, dir, scale, origin, corners);
    const names = [['A', corners[0]], ['B', corners[1]], ['C', corners[2]]];
    for (const [label, w] of names) {
      const [x, y] = xyOf(w, drawScale, drawOrigin);
      const above = label === 'C' ? 28 : -18;
      svg.appendChild(el('text', {
        x, y: y + above, 'text-anchor': 'middle', 'font-size': 22, 'font-weight': 700, fill: cornerInk(label),
      }, label));
    }
    const projTitle = model.id === 'isomorph'
      ? (state.isoAnim.full ? '液相面投影 · 蝴蝶线' : `液相面投影 · 蝴蝶线（T = ${state.T.toFixed(2)}）`)
      : '投影 · 箭头沿降温方向';
    const titleText = state.mode === 'iso' ? `等温截面 T = ${state.T.toFixed(2)}` : projTitle;
    svg.appendChild(el('text', { x: 24, y: 32, 'font-size': 15, fill: muted }, titleText));
    svg.setAttribute('aria-label', `${model.name} ${state.mode === 'iso' ? `等温截面图，T = ${state.T.toFixed(2)}` : '投影图，箭头沿降温方向'}`);
  }

  // 等温截面：相区填色、成分网格、结线与三相三角形、相区名和等温线说明。返回取景比例与原点。
  function drawIsoSection(model, ink, muted, dir, corners) {
    const rows = horizontal(model, state.T);
    const labeled = new Map();
    for (const row of rows) {
      const area = compArea(row.polygon);
      const caption = row.label || row.name;
      const prev = labeled.get(caption);
      if (!prev || area > prev.area) labeled.set(caption, { area, poly: row.polygon, kind: row.kind, name: row.name, row });
    }
    // 三角形倒放，C 角两侧是空白。图例放左下角，两列竖排，不压三角形。
    const isoScale = 520;
    const isoOrigin = [(640 - isoScale) / 2, 84 + isoScale * (Math.sqrt(3) / 2)];
    const legendCols = 2;
    const legendPitch = 14;
    const legendRows = Math.ceil(labeled.size / legendCols);
    const legendTop = isoOrigin[1] - (legendRows - 1) * legendPitch;
    const drawn = [];
    for (let i = rows.length - 1; i >= 0; i -= 1) {
      const row = rows[i];
      if (row.polygon.length < 3) continue;
      const d = regionD(row, isoScale, isoOrigin);
      const path = el('path', {
        d,
        fill: paintOf(row.name, state.id),
        'fill-opacity': TERNARY_PAINT.sectionFill,
      });
      path.appendChild(el('title', {}, row.name));
      svg.appendChild(path);
      drawn.push(d);
    }
    drawCompositionGrid(isoScale, isoOrigin);
    if (model.id === 'insoluble') {
      for (const row of rows) {
        for (const [p, q] of liquidFanTies(row)) {
          const a = xyOf(p, isoScale, isoOrigin);
          const b = xyOf(q, isoScale, isoOrigin);
          svg.appendChild(el('line', {
            x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: ink, 'stroke-opacity': 0.42, 'stroke-width': 0.7,
          }));
        }
      }
    }
    if (model.id === 'isomorph') {
      // 结线常和网格线近乎平行，用 L+α 的描边色和网格分开。
      const tieInk = sectionLineStyle('L+α', null, themeNow()).color;
      for (const [l, s] of isoTies(currentModel(state).melt, state.T)) segment(l, s, isoScale, isoOrigin, { stroke: tieInk, 'stroke-opacity': 0.75, 'stroke-width': 1 });
      const wIso = alloyW(state);
      if (wIso) {
        const darkIso = themeNow() === 'dark';
        const liqCol = darkIso ? '#7cb8e8' : '#2e6e9e';
        const solCol = cssVar('--plane');
        const bfIso = isoButterfly(currentModel(state).melt, wIso, state.isoAnim.full ? null : state.T, 36);
        if (bfIso.liquidWing.length >= 3) {
          svg.appendChild(el('path', { d: polyPath(bfIso.liquidWing, isoScale, isoOrigin, true), fill: liqCol, 'fill-opacity': 0.13 }));
        }
        if (bfIso.solidWing.length >= 3) {
          svg.appendChild(el('path', { d: polyPath(bfIso.solidWing, isoScale, isoOrigin, true), fill: solCol, 'fill-opacity': 0.16 }));
        }
        svg.appendChild(el('path', {
          d: polyPath(bfIso.full.map((r) => r.liquid), isoScale, isoOrigin, false),
          fill: 'none', stroke: liqCol, 'stroke-opacity': 0.46, 'stroke-width': 1.3, 'stroke-dasharray': '3 3',
        }));
        svg.appendChild(el('path', {
          d: polyPath(bfIso.full.map((r) => r.alpha), isoScale, isoOrigin, false),
          fill: 'none', stroke: solCol, 'stroke-opacity': 0.46, 'stroke-width': 1.3, 'stroke-dasharray': '3 3',
        }));
        if (bfIso.full.length) {
          const [ax0, ay0] = xyOf(bfIso.full[0].alpha, isoScale, isoOrigin);
          const [lxN, lyN] = xyOf(bfIso.full[bfIso.full.length - 1].liquid, isoScale, isoOrigin);
          svg.appendChild(el('circle', { cx: ax0, cy: ay0, r: 2.8, fill: solCol, 'fill-opacity': 0.7 }));
          svg.appendChild(el('circle', { cx: lxN, cy: lyN, r: 2.8, fill: liqCol, 'fill-opacity': 0.7 }));
        }
      }
    }
    for (const d of drawn) {
      svg.appendChild(el('path', {
        d, fill: 'none', stroke: ink,
        'stroke-opacity': TERNARY_PAINT.sectionStroke,
        'stroke-width': 1.1, 'stroke-linejoin': 'round',
      }));
    }
    svg.appendChild(el('path', { d: polyPath(corners, isoScale, isoOrigin), fill: 'none', stroke: ink, 'stroke-width': 1.4 }));
    if (model.id === 'isomorph') drawAlloyTie(model, isoScale, isoOrigin, dir);
    else if (alloyW(state)) dot(alloyW(state), isoScale, isoOrigin, dir, 'O');
    for (const row of rows) {
      if (row.polygon.length === 2) {
        const a = xyOf(row.polygon[0], isoScale, isoOrigin);
        const b = xyOf(row.polygon[1], isoScale, isoOrigin);
        svg.appendChild(el('line', {
          x1: a[0], y1: a[1], x2: b[0], y2: b[1],
          stroke: paintOf(row.name, state.id), 'stroke-width': 2.6, 'stroke-linecap': 'round',
        }));
      } else if (row.polygon.length === 1) {
        const [x, y] = xyOf(row.polygon[0], isoScale, isoOrigin);
        svg.appendChild(el('circle', { cx: x, cy: y, r: 3.2, fill: paintOf(row.name, state.id) }));
      }
    }
    for (const part of rows.find((row) => row.parts)?.parts || []) {
      const e = xyOf(part.polygon[2], isoScale, isoOrigin);
      const corner = xyOf(part.polygon[0], isoScale, isoOrigin);
      svg.appendChild(el('line', {
        x1: e[0], y1: e[1], x2: corner[0], y2: corner[1], stroke: ink, 'stroke-width': 1.1, 'stroke-dasharray': '6 4',
      }));
    }
    for (const [, spot] of labeled) {
      const keep = spot.kind === '三相' || spot.kind === '四相平面' ? spot.area > 0.0015 : spot.area > 0.01;
      if (!keep) continue;
      drawPhaseTags(svg, spot.row, isoScale, isoOrigin);
    }
    for (const spot of isothermCaptions(model, state.T, isoScale)) {
      const [x, y] = xyOf(spot.point, isoScale, isoOrigin);
      if (spot.leader && spot.anchor) {
        const [ax, ay] = xyOf(spot.anchor, isoScale, isoOrigin);
        const dx = x - ax;
        const dy = y - ay;
        const halfH = spot.halfH || 8;
        const fit = Math.min(spot.half / Math.abs(dx || 1e-9), halfH / Math.abs(dy || 1e-9));
        const tipX = x - dx * fit;
        const tipY = y - dy * fit;
        svg.appendChild(el('line', {
          x1: ax, y1: ay, x2: tipX, y2: tipY, stroke: muted, 'stroke-width': 0.7,
        }));
        svg.appendChild(el('circle', { cx: ax, cy: ay, r: 2.2, fill: muted }));
      }
      svg.appendChild(el('text', {
        x, y, 'text-anchor': 'middle', 'dominant-baseline': 'middle',
        'font-size': 14 * (spot.scale || 1), fill: ink,
        ...(spot.rotate != null ? { transform: `rotate(${-spot.rotate} ${x} ${y})` } : {}),
      }, spot.caption));
    }
    [...labeled.entries()].forEach(([caption, spot], index) => {
      const x = 12 + (index % legendCols) * 84;
      const y = legendTop + Math.floor(index / legendCols) * legendPitch;
      svg.appendChild(el('rect', { x, y: y - 8, width: 9, height: 9, fill: paintOf(spot.name, state.id) }));
      svg.appendChild(el('text', { x: x + 12, y, 'font-size': 11, fill: ink }, caption));
    });
    // 结线只画互不溶 L+X 的扇（图 8.13）。图 8.10 的结线是杠杆示例，不是相界。
    // 那两条等 C 线横贯 α+β，画成实线就是用户看见的水平缝。杠杆仍走 amounts。
    return [isoScale, isoOrigin];
  }

  // 液相面投影：四相平面、等温线、谷线与降温箭头、特征点、初晶区名。
  function drawProjection(model, ink, muted, dir, scale, origin, corners) {
    const contourArcsByT = drawProjectionLines(model, ink, dir, scale, origin, corners);
    const isoOpacity = model.id === 'isomorph' ? 0.38 : 1;
    const board = labelBoard();
    const stageHalo = cssVar('--stage-cool');
    try {
      const { p1, p2 } = ends(state);
      const a = xyOf(p1, scale, origin);
      const b = xyOf(p2, scale, origin);
      const cutOpacity = model.id === 'isomorph' ? 0.35 : 1;
      svg.appendChild(el('line', {
        x1: a[0], y1: a[1], x2: b[0], y2: b[1],
        stroke: dir, 'stroke-width': 1.4, 'stroke-dasharray': '5 4', 'stroke-opacity': cutOpacity,
      }));
      svg.appendChild(el('text', { x: a[0], y: a[1] - 8, 'font-size': 12, fill: dir, opacity: cutOpacity }, 'P1'));
      svg.appendChild(el('text', { x: b[0], y: b[1] - 8, 'font-size': 12, fill: dir, opacity: cutOpacity }, 'P2'));
      board.reserve(board.boxOf(a[0], a[1] - 8, 18, 'start'));
      board.reserve(board.boxOf(b[0], b[1] - 8, 18, 'start'));
    } catch {
      // 端点不合法时投影上不画切线，侧栏给出原因。
    }
    for (const [label, w] of [['A', corners[0]], ['B', corners[1]], ['C', corners[2]]]) {
      const [cx, cy] = xyOf(w, scale, origin);
      const above = label === 'C' ? 28 : -18;
      board.reserve(board.boxOf(cx, cy + above, 22, 'middle'));
    }
    const ow = alloyW(state);
    if (ow) {
      const [ox, oy] = xyOf(ow, scale, origin);
      board.reserve(board.boxOf(ox + 7, oy - 6, 16, 'start'));
    }
    drawFeaturePoints(model, scale, origin, board, stageHalo);
    if (model.id === 'limited') drawLimitedSolidus(model, scale, origin, board, stageHalo);
    // 等温线数值标签在避开特征点、固相顶点与切线标注后放置
    for (const [t, arcs] of contourArcsByT.entries()) {
      const text = t.toFixed(2);
      const wEst = 28;
      let spot = null;
      const orderFn = (pts) => (model.id === 'isomorph'
        ? [pts[0], pts[pts.length - 1], pts[Math.floor(pts.length / 2)]]
        : [pts[Math.floor(pts.length / 2)], pts[Math.floor(pts.length * 0.25)], pts[Math.floor(pts.length * 0.75)], pts[0]]);
      for (const pts of arcs) {
        for (const pt of orderFn(pts)) {
          for (const [dx, dy, anchor] of [[0, -7, 'middle'], [5, 0, 'start'], [-5, 0, 'end'], [0, 9, 'middle']]) {
            const cx = pt[0] + dx;
            const cy = pt[1] + dy;
            const box = board.boxOf(cx, cy, wEst, anchor);
            if (board.fits(box, [8, 632, 40, 630])) {
              spot = { cx, cy, anchor, box };
              break;
            }
          }
          if (spot) break;
        }
        if (spot) break;
      }
      if (spot) {
        board.reserve(spot.box);
        svg.appendChild(el('text', {
          x: spot.cx, y: spot.cy, 'text-anchor': spot.anchor, 'dominant-baseline': 'middle',
          'font-size': 11.5, fill: muted, opacity: isoOpacity,
          stroke: stageHalo, 'stroke-width': 2.5, 'paint-order': 'stroke',
        }, text));
      }
    }

    const valleys = model.lines.map((l) => [xyOf(l.from, scale, origin), xyOf(l.to, scale, origin)]);
    const distToSeg = (px, py, [ax, ay], [bx, by]) => {
      const vx = bx - ax;
      const vy = by - ay;
      const den = vx * vx + vy * vy || 1;
      const t = Math.min(1, Math.max(0, ((px - ax) * vx + (py - ay) * vy) / den));
      return Math.hypot(px - (ax + vx * t), py - (ay + vy * t));
    };
    const triEdges = [
      [xyOf(corners[0], scale, origin), xyOf(corners[1], scale, origin)],
      [xyOf(corners[1], scale, origin), xyOf(corners[2], scale, origin)],
      [xyOf(corners[2], scale, origin), xyOf(corners[0], scale, origin)],
    ];
    for (const [solid, pts] of primaryCandidates(model).entries()) {
      const label = `初晶 ${solid}`;
      let best = null;
      for (const w of pts) {
        const [px, py] = xyOf(w, scale, origin);
        const box = board.boxOf(px, py, 44, 'middle');
        if (!board.free(box)) continue;
        const dEdge = Math.min(...triEdges.map((seg) => distToSeg(px, py, seg[0], seg[1])));
        const dVal = valleys.length ? Math.min(...valleys.map((seg) => distToSeg(px, py, seg[0], seg[1]))) : 999;
        const score = Math.min(dEdge, dVal);
        if (!best || score > best.score) best = { px, py, box, score };
      }
      if (best) {
        board.reserve(best.box);
        svg.appendChild(el('text', {
          x: best.px, y: best.py, 'text-anchor': 'middle', 'dominant-baseline': 'middle',
          'font-size': 13, 'font-weight': 600, fill: ink,
          stroke: stageHalo, 'stroke-width': 3, 'paint-order': 'stroke',
        }, label));
      }
    }
  }

  // 投影的线条：三角形边、四相平面、成分网格、液相等温线、蝴蝶线或合金点、谷线箭头。返回按温度分组的等温线像素点，给数值标签找位置。
  function drawProjectionLines(model, ink, dir, scale, origin, corners) {
    svg.appendChild(el('path', { d: polyPath(corners, scale, origin), fill: 'none', stroke: ink, 'stroke-width': 1.4 }));
    const plane = model.regions.find((row) => row.kind === '四相平面');
    if (plane) {
      const poly = horizontal(model, plane.range[0]).find((row) => row.id === plane.id)?.polygon || [];
      if (poly.length) {
        svg.appendChild(el('path', {
          d: polyPath(poly, scale, origin),
          fill: paintOf(plane.name, state.id),
          'fill-opacity': TERNARY_PAINT.sectionFill,
          stroke: ink,
          'stroke-opacity': TERNARY_PAINT.sectionStroke,
          'stroke-width': 1.1,
        }));
      }
    }
    drawCompositionGrid(scale, origin);
    const nProj = 28;
    // 匀晶的液相等温线是直线，网格追线会断成短截被滤掉，直接取精确线段。
    const isoLines = () => (model.isotherms || []).map((t) => ({ t, line: isoLiquidus(currentModel(state).melt, t).map(toXY) })).filter((row) => row.line.length);
    const contours = model.id === 'insoluble' || model.id === 'limited'
      ? liquidArcs(model)
      : model.id === 'isomorph' ? isoLines() : contourLines(relaxGrid(heightGrid(model, 'liquidus', nProj), nProj), nProj, model.isotherms || []);
    const isoOpacity = model.id === 'isomorph' ? 0.38 : 1;
    const contourArcsByT = new Map();
    for (const { t, line } of contours) {
      const pxPts = [];
      for (let i = 0; i < line.length - 1; i += 1) {
        const a = [origin[0] + line[i][0] * scale, origin[1] - line[i][1] * scale];
        const b = [origin[0] + line[i + 1][0] * scale, origin[1] - line[i + 1][1] * scale];
        if (!pxPts.length) pxPts.push(a);
        pxPts.push(b);
        svg.appendChild(el('line', {
          x1: a[0], y1: a[1], x2: b[0], y2: b[1],
          stroke: cssVar('--ink-soft'), 'stroke-width': model.id === 'isomorph' ? 1.1 : 1.3,
          'stroke-opacity': isoOpacity,
        }));
      }
      if (pxPts.length) {
        const group = contourArcsByT.get(t) || [];
        group.push(pxPts);
        contourArcsByT.set(t, group);
      }
    }
    if (model.id === 'isomorph') drawButterfly(scale, origin, ink);
    else if (alloyW(state)) dot(alloyW(state), scale, origin, ink, 'O');
    for (const line of model.lines) {
      const a = xyOf(line.from, scale, origin);
      const b = xyOf(line.to, scale, origin);
      svg.appendChild(el('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: dir, 'stroke-width': 1.6 }));
      svg.appendChild(el('path', { d: svgArrowHead(a, b, 1.6), fill: dir }));
    }
    return contourArcsByT;
  }

  // 四相点等特征点：圆点加名字，名字挑第一个不出图、不压别的标注的位置。
  function drawFeaturePoints(model, scale, origin, board, stageHalo) {
    const marks = featureMarks(model);
    if (!marks?.points?.length) return;
    const featColor = markInk();
    for (const point of marks.points) {
      const [px, py] = xyOf(point.w, scale, origin);
      svg.appendChild(el('circle', { cx: px, cy: py, r: 3.2, fill: featColor }));
      const wEst = point.text.length * 9 + 6;
      const candidates = point.w[2] < 1e-4
        ? [[0, -10, 'middle'], [0, 13, 'middle']]
        : point.w[1] < 1e-4
          ? [[-9, 4, 'end'], [10, 4, 'start']]
          : point.w[0] < 1e-4
            ? [[9, 4, 'start'], [-10, 4, 'end']]
            : [[8, -6, 'start'], [-8, -6, 'end'], [8, 12, 'start'], [-8, 12, 'end'], [0, -11, 'middle']];
      const [tx, ty, anchor] = board.pick(px, py, wEst, candidates, [6, 634, 40, 634]);
      svg.appendChild(el('text', {
        x: tx, y: ty, 'text-anchor': anchor, 'dominant-baseline': 'middle',
        'font-size': 12, 'font-weight': 700, fill: featColor,
        stroke: stageHalo, 'stroke-width': 2.5, 'paint-order': 'stroke',
      }, point.text));
    }
  }

  // 有限互溶：固相面的脊线（虚线）和三个固溶体顶点。
  function drawLimitedSolidus(model, scale, origin, board, stageHalo) {
    const solidusInfo = limitedSolidusRidges(model);
    const solidusCol = cssVar('--plane');
    for (const seg of solidusInfo.ridges) {
      const a = xyOf(seg.from, scale, origin);
      const b = xyOf(seg.to, scale, origin);
      svg.appendChild(el('line', {
        x1: a[0], y1: a[1], x2: b[0], y2: b[1],
        stroke: solidusCol, 'stroke-opacity': 0.65, 'stroke-width': 1.2, 'stroke-dasharray': '4 3',
      }));
    }
    for (const pt of solidusInfo.corners) {
      const [px, py] = xyOf(pt.w, scale, origin);
      svg.appendChild(el('circle', { cx: px, cy: py, r: 2.8, fill: solidusCol, stroke: stageHalo, 'stroke-width': 1 }));
      const wEst = 14;
      const candidates = [[8, -7, 'start'], [-8, -7, 'end'], [8, 11, 'start'], [-8, 11, 'end'], [0, -11, 'middle'], [0, 12, 'middle']];
      const [tx, ty, anchor] = board.pick(px, py, wEst, candidates, [6, 634, 40, 634]);
      svg.appendChild(el('text', {
        x: tx, y: ty, 'text-anchor': anchor, 'dominant-baseline': 'middle',
        'font-size': 12, 'font-weight': 700, fill: solidusCol,
        stroke: stageHalo, 'stroke-width': 2.5, 'paint-order': 'stroke',
      }, pt.text));
    }
  }

  function drawVertical(model, ink, muted) {
    const problem = sectionProblems(state.p1, state.p2);
    state.error = problem.message;
    svg.setAttribute('aria-label', `${model.name} 垂直截面图`);
    if (problem.message) {
      svg.appendChild(el('text', { x: 40, y: 80, 'font-size': 16, fill: ink }, problem.message));
      return;
    }
    const p1 = state.p1.map((n) => n / 100);
    const p2 = state.p2.map((n) => n / 100);
    const box = svg.getBoundingClientRect();
    shared.vertBoxKey = `${Math.round(box.width)}x${Math.round(box.height)}`;
    const compact = box.width > 0 && box.width < 520;
    const scale = compact ? Math.min(box.width / 640, (box.height > 0 ? box.height : 640) / 640) : 1;
    const vpx = (base) => (compact && scale > 0 ? Math.max(base, Math.ceil(11 / scale)) : base);
    const left = compact ? 56 : 64;
    const top = compact ? 42 : 48;
    const plotW = compact ? 556 : 460;
    const plotH = compact ? 450 : 500;
    const xOf = (s) => left + s * plotW;
    const yOf = (t) => top + (1 - t) * plotH;
    shared.vertPlot = { left, top, plotW, plotH };
    const theme = themeNow() === 'dark' ? 'dark' : 'light';
    const [red, green, blue] = verticalPlaneColor(theme);
    svg.appendChild(el('rect', {
      x: left, y: top, width: plotW, height: plotH, fill: `rgb(${red},${green},${blue})`,
    }));
    const fillHref = verticalFillUrl(model, p1, p2, theme, 0, 1, 230, 250);
    if (fillHref) {
      svg.appendChild(el('image', {
        href: fillHref, x: left, y: top, width: plotW, height: plotH, preserveAspectRatio: 'none',
      }));
    }
    const grid = {
      stroke: gridInk(), 'stroke-opacity': 0.48, 'stroke-width': 1,
    };
    svg.appendChild(el('rect', { x: left, y: top, width: plotW, height: plotH, fill: 'none', ...grid }));
    for (const frac of [0.2, 0.4, 0.6, 0.8]) {
      const y = yOf(frac);
      svg.appendChild(el('line', { x1: left, y1: y, x2: left + plotW, y2: y, ...grid }));
    }
    const mid = xOf(0.5);
    svg.appendChild(el('line', { x1: mid, y1: top, x2: mid, y2: top + plotH, ...grid }));
    const section = verticalSection(model, p1, p2);
    for (const line of section.lines) {
      const style = sectionLineStyle(line.name, line.pts, theme);
      const d = line.pts.map((p, i) => `${i ? 'L' : 'M'}${xOf(p[0]).toFixed(2)} ${yOf(p[1]).toFixed(2)}`).join(' ');
      const attrs = {
        d, fill: 'none', stroke: style.color, 'stroke-opacity': 0.96,
        'stroke-width': style.width, 'stroke-linejoin': 'round', 'stroke-linecap': 'round',
      };
      if (style.dash) attrs['stroke-dasharray'] = style.dash;
      const path = el('path', attrs);
      path.appendChild(el('title', {}, line.name));
      svg.appendChild(path);
    }
    for (const frac of [0, 0.2, 0.4, 0.6, 0.8, 1]) {
      svg.appendChild(el('text', {
        x: left - 6, y: yOf(frac) + 4, 'text-anchor': 'end', 'font-size': vpx(11), fill: muted,
      }, frac.toFixed(1)));
    }
    for (const item of sectionLabels(model, p1, p2)) {
      const x = xOf(item.at[0]);
      const y = yOf(item.at[1]);
      if (item.leader && item.tip) {
        const x1 = xOf(item.anchor[0]);
        const y1 = yOf(item.anchor[1]);
        svg.appendChild(el('line', {
          x1, y1, x2: xOf(item.tip[0]), y2: yOf(item.tip[1]),
          stroke: muted, 'stroke-width': 0.7,
        }));
        svg.appendChild(el('circle', { cx: x1, cy: y1, r: 2.2, fill: muted }));
      }
      const fill = item.name.includes('→')
        ? sectionLineStyle(item.name, [item.anchor], theme).color
        : ink;
      svg.appendChild(el('text', {
        x, y, 'text-anchor': 'middle', 'dominant-baseline': 'middle',
        'font-size': vpx(11) * (item.scale || 1), fill, opacity: 0.9,
      }, item.text));
    }
    if (state.vertPick) {
      const px = xOf(state.vertPick.s);
      const py = yOf(state.vertPick.T);
      const dc = directionColor();
      svg.appendChild(el('line', {
        x1: left, y1: py, x2: left + plotW, y2: py, stroke: dc, 'stroke-width': 1, 'stroke-dasharray': '4 3', 'pointer-events': 'none',
      }));
      svg.appendChild(el('line', {
        x1: px, y1: top, x2: px, y2: top + plotH, stroke: dc, 'stroke-width': 1, 'stroke-dasharray': '4 3', 'pointer-events': 'none',
      }));
      svg.appendChild(el('circle', {
        cx: px, cy: py, r: 4.5, fill: dc, stroke: cssVar('--stage-cool'), 'stroke-width': 1.5, 'pointer-events': 'none',
      }));
    }
    verticalLegend(model, p1, p2).forEach((name, index) => {
      const sample = pickLegendLine(name, section.lines);
      const style = sectionLineStyle(name, sample ? sample.pts : [], theme);
      if (compact) {
        const col = index % 2;
        const row = Math.floor(index / 2);
        const lx = left + col * 278;
        const ly = top + plotH + 56 + row * 24;
        const attrs = {
          x1: lx, y1: ly - 4, x2: lx + 20, y2: ly - 4, stroke: style.color, 'stroke-width': style.width,
        };
        if (style.dash) attrs['stroke-dasharray'] = style.dash;
        svg.appendChild(el('line', attrs));
        svg.appendChild(el('text', { x: lx + 26, y: ly, 'font-size': vpx(12), fill: ink }, name));
        return;
      }
      const y = 56 + index * 18;
      const attrs = {
        x1: 536, y1: y - 4, x2: 556, y2: y - 4, stroke: style.color, 'stroke-width': style.width,
      };
      if (style.dash) attrs['stroke-dasharray'] = style.dash;
      svg.appendChild(el('line', attrs));
      svg.appendChild(el('text', { x: 562, y, 'font-size': 13, fill: ink }, name));
    });
    svg.appendChild(el('text', { x: left, y: 26, 'font-size': 15, fill: muted }, `${model.name} · 垂直截面`));
    svg.appendChild(el('text', {
      x: left - 8, y: top - 6, 'text-anchor': 'end', 'font-size': vpx(16), 'font-weight': 700, fill: featureInk(),
    }, 'T'));
    svg.appendChild(el('text', {
      x: left, y: top + plotH + 22, 'font-size': vpx(16), 'font-weight': 700, fill: cornerInk('A'),
    }, 'P1'));
    svg.appendChild(el('text', {
      x: left + plotW, y: top + plotH + 22, 'text-anchor': 'end', 'font-size': vpx(16), 'font-weight': 700, fill: cornerInk('B'),
    }, 'P2'));
    svg.appendChild(el('text', {
      x: left + plotW / 2, y: compact ? top + plotH + 28 : 590, 'text-anchor': 'middle', 'font-size': vpx(14), fill: muted,
    }, '截面位置'));
  }

  return { drawFlat, drawCompositionGrid };
}
