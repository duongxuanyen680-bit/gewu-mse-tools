import {
  BOUNDARIES, CEM, DIAGRAM_VIEW, ISOTHERMS, POINTS, REGIONS, T_MAX, T_MIN, analyze, applyPick, compositionChrome, E_GAMMA, FERRITE_727, FERRITE_RT, formatPercent, INSET_INK, insetCursor, insetFrame, leverPercents, overlayPolys, peritecticPanels, phaseRegion, placedLabels, plotFrame, plotLayout, POINT_NUDGE, microStage, regionAt, samplesBetween, snapCarbon, structureGuides, tieLine, zoomCallout,
} from '../core/fec.js';
import { microPanel } from './fec-micro.js';
import { fecBand, fecFill } from '../core/palette.js';
import { cssVar, onTheme, themeNow } from '../theme.js';
import { stageTools, tool } from '../ui.js';
import { SVG_NS, svgEl as el } from '../svg.js';
import { mixColor } from '../core/color.js';

const LAYOUT = plotLayout(DIAGRAM_VIEW.width, 640);

// 左下角空着：横轴标题下、包晶插图左边。
const MICRO_BOX = { cx: 68, cy: 704, R: 60 };

const BOUNDARY_WIDTH = 1.6;
const CRITICAL_WIDTH = 2.6;

function fmt(n) {
  return formatPercent(n);
}

function showW(w) {
  return String(Number(w.toFixed(4)));
}

// 0.0218 是 727°C 铁素体最大溶碳量。共析归类是推论，课本未明说。2.11 才按有无共晶区分。
export const PURE_IRON_BOUNDARY = '工业纯铁与钢的分界（727°C 铁素体最大溶碳量）';
export const EUTECTIC_BOUNDARY = '碳钢和铸铁是按有无共晶转变来区分的';

export function boundaryCopy(w) {
  if (w === FERRITE_727) return PURE_IRON_BOUNDARY;
  if (w === E_GAMMA) return EUTECTIC_BOUNDARY;
  return '';
}

export function rangeNote(adopted) {
  return `输入超出 0–${CEM}%，已按 ${showW(adopted)}% 作图。`;
}

// 只有数字框里的越界才提示。拖到坐标轴留白会算出 0–6.69 以外的数，那是钳制，不是输错。
export function rangeMessage(w, source) {
  if (source !== 'num' || !(w < 0 || w > CEM)) return '';
  return rangeNote(snapCarbon(w));
}

const hintText = (inset) => `相界穿过特征点。${inset ? '左下角为定性显微组织示意。' : ''}切至「按组织」显示各组织区标注（含 1148°C 以上的 L+Fe₃CⅠ）及组织分界竖线。`;

// 宽屏和未布局（宽度 0）保持原来的字号整数，亮色基准图的几何才不动。
export function diagramFont(base, width, height, viewW = DIAGRAM_VIEW.width, viewH = DIAGRAM_VIEW.height, compact = false) {
  const w = Number(width) || 0;
  if (!(w > 0) || (!compact && w >= 600)) return base;
  const h = Number(height) || 0;
  const scale = Math.min(w / viewW, (h > 0 ? h : viewH) / viewH);
  if (!(scale > 0)) return base;
  return Math.max(base, Math.ceil(11 / scale));
}

// 375 舞台上 Chrome 量到的字宽。1.08 和 +2 盖住画布字宽和 svg 包围盒的差。
const NARROW_GLYPH = {
  '0': 16.1, '1': 16.1, '2': 16.1, '3': 16.1, '4': 16.1, '5': 16.1, '6': 16.1, '7': 16.1, '8': 16.1, '9': 16.1,
  '.': 8.1, '%': 22, ' ': 8, '/': 9, '(': 8, ')': 8, '+': 16, '′': 6,
  L: 16.1, 'γ': 15.6, 'δ': 17.9, 'α': 16.8, C: 20, w: 20, '₃': 12, 'Ⅰ': 10, 'Ⅱ': 14, 'Ⅲ': 16,
  '包': 29, '晶': 29, '区': 29, '温': 29, '度': 29, '°': 16,
  A: 19.3, B: 20, H: 21.1, J: 16, N: 21, G: 22, D: 21, E: 18, F: 16, S: 18, P: 19.3, K: 21, d: 16,
};

function narrowViewH(elemW, elemH) {
  if (!(elemW > 0) || !(elemH > 0)) return DIAGRAM_VIEW.height;
  return Math.max(DIAGRAM_VIEW.height, Math.round(DIAGRAM_VIEW.width * elemH / elemW));
}

function narrowInkWidth(text, font) {
  const k = (font / 29) * 1.08;
  let raw = 0;
  for (const ch of text) raw += NARROW_GLYPH[ch] ?? 18;
  return raw * k + 2;
}

function narrowInkBox(text, x, y, anchor, font) {
  const w = narrowInkWidth(text, font);
  const h = 42 * (font / 29);
  const ascent = 34 * (font / 29);
  let left = x;
  if (anchor === 'middle') left = x - w / 2;
  if (anchor === 'end') left = x - w;
  return { x: left, y: y - ascent, w, h };
}

function narrowBoxesHit(a, b, gap) {
  const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return ox > gap && oy > gap;
}

// 窄屏字被 11px 地板抬到约 29 用户单位，768 高的视图装不下温度列和包晶插图。
// 视图加高到舞台比例后，缩放仍由宽度决定，渲染字号不低于上一轮。
function narrowSpec(font, viewH, mode, w, slop = 1) {
  const f = narrowFrame(font, viewH);
  const texts = narrowMainTexts(f, font, mode, w);
  spreadMainTexts(texts, f.layout, font, slop);
  texts.push(placeCursorText(texts, f, font, w, slop));
  const insetTexts = narrowInsetTexts(f);
  relaxInsetTexts(insetTexts, f.frame, font, slop);
  texts.push(...insetTexts);
  return { viewH, layout: f.layout, inset: f.inset, carbonY: f.carbonY, texts };
}

// 主图和下方包晶插图的框：字号决定边距，主图高度不够时先压主图，给插图留出最低高度。
function narrowFrame(font, viewH) {
  const k = font / 29;
  const line = 42 * k;
  const ascent = 34 * k;
  const x0 = Math.ceil(narrowInkWidth('1600', font) + 12);
  const x1 = 960 - Math.ceil(narrowInkWidth('6.69', font) / 2 + 8);
  const titleY = Math.ceil(ascent + 4);
  const y0 = Math.ceil(titleY + 10 * k);
  const minPlot = Math.ceil((T_MAX - T_MIN) * (line + 4) / 79);
  let plotH = Math.max(minPlot, Math.round(600 * k));
  let y1 = y0 + plotH;
  // 550 的字盒会探到轴下方。碳含量那一行要让过这段下伸，不能沿用 11px 时的 +20。
  const carbonOff = Math.ceil(ascent + 18);
  let carbonY = y1 + carbonOff;
  let insetTop = Math.ceil(carbonY + 10 * k);
  const insetBottom = viewH - 6;
  let insetH = insetBottom - insetTop;
  const minInset = Math.round(230 * k);
  if (insetH < minInset && plotH > minPlot) {
    const cut = Math.min(plotH - minPlot, minInset - insetH);
    plotH -= cut;
    y1 = y0 + plotH;
    carbonY = y1 + carbonOff;
    insetTop = Math.ceil(carbonY + 10 * k);
    insetH = insetBottom - insetTop;
  }
  const layout = plotFrame(x0, y0, x1, y1);
  const frame = { x: 12, y: insetTop, w: 936, h: Math.max(0, insetH) };
  const gutter = Math.ceil(narrowInkWidth('1538', font) + 10);
  const foot = Math.ceil(line + 8);
  const plot = {
    x: frame.x + gutter,
    y: frame.y + 8,
    w: frame.w - gutter - 10,
    h: Math.max(40, frame.h - 8 - foot),
  };
  const zoom = peritecticPanels();
  const map = (c, t) => ({
    x: plot.x + ((c - zoom.c0) / (zoom.c1 - zoom.c0)) * plot.w,
    y: plot.y + ((zoom.t1 - t) / (zoom.t1 - zoom.t0)) * plot.h,
  });
  const inset = { ...frame, plotX: plot.x, plotY: plot.y, plotW: plot.w, plotH: plot.h, map, zoom };
  return { k, ascent, layout, carbonY, titleY, frame, plot, zoom, map, inset };
}

// 主图上的字：坐标轴标题、温度和含碳量刻度、相区名、特征点。位置先取理想处，再由 spreadMainTexts 挪开。
function narrowMainTexts({ layout, carbonY, titleY, zoom }, font, mode, w) {
  const texts = [];
  const axisX = (layout.x0 + layout.x1) / 2;
  texts.push({ role: 'axis-y', text: '温度 / °C', x: axisX, y: titleY, anchor: 'middle' });
  for (const t of [1600, 1495, 1394, 1227, 1148, 912, 727, 550]) {
    const label = String(t);
    texts.push({
      role: 'tick', key: label, text: label,
      x: layout.x0 - 8, y: layout.toXY(0, t).y + 4, anchor: 'end',
    });
  }
  const carbonText = { 0: '0', 0.77: '0.77', 2.11: '2.11', 4.3: '4.30', 6.69: '6.69' };
  const carbonBoxes = [];
  for (const c of [0, 0.77, 2.11, 4.3, 6.69]) {
    const text = carbonText[c];
    const x = layout.toXY(c, T_MIN).x;
    texts.push({ role: 'carbon', key: text, text, x, y: carbonY, anchor: 'middle' });
    carbonBoxes.push(narrowInkBox(text, x, carbonY, 'middle', font));
  }
  const titleW = narrowInkWidth('w(C) / %', font);
  let titleX = axisX;
  const gap = carbonBoxes.find((box, i) => carbonBoxes[i + 1] && carbonBoxes[i + 1].x - (box.x + box.w) > titleW + 8);
  if (gap) {
    const next = carbonBoxes[carbonBoxes.indexOf(gap) + 1];
    titleX = (gap.x + gap.w + next.x) / 2;
  }
  texts.push({ role: 'axis-x', text: 'w(C) / %', x: titleX, y: carbonY, anchor: 'middle' });
  const insetShows = new Set(zoom.labels.map((item) => item.text));
  for (const item of placedLabels(mode, w)) {
    if (item.c < 0 && insetShows.has(item.text)) continue;
    if (item.c < 0) {
      const at = layout.toXY(item.leader[0], item.leader[1]);
      const x = Math.min(layout.x1 - 8, at.x + 10);
      texts.push({ role: 'phase', text: item.text, x, y: at.y, anchor: 'start', leader: at });
      continue;
    }
    const q = layout.toXY(item.c, item.t);
    const anchor = item.anchor || 'middle';
    texts.push({ role: 'phase', text: item.text, x: q.x, y: q.y, anchor });
  }
  for (const [key, nudge] of Object.entries(POINT_NUDGE)) {
    const src = POINTS[key];
    const q = layout.toXY(src.c, src.t);
    texts.push({ role: 'point', key, text: key, x: q.x + nudge[0], y: q.y + nudge[1], anchor: 'start' });
  }
  return texts;
}

// 相区名和特征点跟前面已放好的字相压或出界时，按方形圈逐步外扩找空位。
function spreadMainTexts(texts, layout, font, slop) {
  for (let i = 0; i < texts.length; i += 1) {
    const a = texts[i];
    if (a.role !== 'point' && a.role !== 'phase') continue;
    const originX = a.x;
    const originY = a.y;
    const taken = (x, y) => {
      const box = narrowInkBox(a.text, x, y, a.anchor, font);
      if (box.x < layout.x0 || box.x + box.w > layout.x1 || box.y < layout.y0 || box.y + box.h > layout.y1) return true;
      for (let j = 0; j < i; j += 1) {
        const b = texts[j];
        if (narrowBoxesHit(box, narrowInkBox(b.text, b.x, b.y, b.anchor, font), slop)) return true;
      }
      return false;
    };
    if (!taken(originX, originY)) continue;
    let placed = false;
    for (let radius = 8; radius <= 520 && !placed; radius += 8) {
      for (let dx = -radius; dx <= radius && !placed; dx += 8) {
        for (let dy = -radius; dy <= radius; dy += 8) {
          if (Math.abs(dx) !== radius && Math.abs(dy) !== radius) continue;
          if (taken(originX + dx, originY + dy)) continue;
          a.x = originX + dx;
          a.y = originY + dy;
          placed = true;
          break;
        }
      }
    }
  }
}

// 成分线旁的「x% C」：在成分线两侧的一排候选里挑与别的字重叠面积最小的。
function placeCursorText(texts, { layout, ascent }, font, w, slop) {
  const cursorText = `${String(Number(w.toFixed(4)))}% C`;
  const cursorX = layout.toXY(w, 1000).x;
  const obstacles = texts.map((item) => narrowInkBox(item.text, item.x, item.y, item.anchor, font));
  const cursorOpts = [];
  for (let y = layout.y0 + ascent + 4; y <= layout.y1 - 8; y += 4) {
    for (const pad of [14, 36, 64, 96, 140, 190]) {
      cursorOpts.push({ x: cursorX + pad, y, anchor: 'start' });
      cursorOpts.push({ x: cursorX - pad, y, anchor: 'end' });
    }
  }
  let cursor = cursorOpts[0];
  let cursorScore = Infinity;
  for (const opt of cursorOpts) {
    const box = narrowInkBox(cursorText, opt.x, opt.y, opt.anchor, font);
    const crosses = box.x < cursorX - 1 && box.x + box.w > cursorX + 1;
    const inside = box.x >= layout.x0 + 2 && box.x + box.w <= layout.x1 - 2 && box.y >= layout.y0 && box.y + box.h <= layout.y1;
    if (crosses || !inside) continue;
    let score = 0;
    for (const other of obstacles) {
      if (!narrowBoxesHit(box, other, slop)) continue;
      const ox = Math.min(box.x + box.w, other.x + other.w) - Math.max(box.x, other.x);
      const oy = Math.min(box.y + box.h, other.y + other.h) - Math.max(box.y, other.y);
      score += ox * oy;
    }
    if (score < cursorScore) {
      cursorScore = score;
      cursor = opt;
      if (score === 0) break;
    }
  }
  return { role: 'cursor', text: cursorText, ...cursor };
}

// 包晶插图里的字：刻度、标题、相区名、特征点。
function narrowInsetTexts({ k, ascent, plot, zoom, map }) {
  const insetTexts = [];
  const pushInset = (text, x, y, anchor, kind, extra = {}) => {
    insetTexts.push({ role: 'inset', kind, text, x, y, anchor, ...extra });
  };
  for (const t of [1538, 1495, 1394]) {
    const at = map(t === 1495 ? zoom.c1 : 0, t);
    const y = t === 1538 ? plot.y + ascent : t === 1394 ? plot.y + plot.h - 8 : at.y + 4;
    pushInset(String(t), plot.x - 8, y, 'end', 'tick');
  }
  for (const c of zoom.ticksC) {
    const at = map(c, zoom.t0);
    pushInset(String(c), at.x, plot.y + plot.h + ascent + 2, 'middle', 'tick');
  }
  const titleAt = map(0.36, 1524);
  pushInset(zoom.title.text, titleAt.x, titleAt.y, 'middle', 'title');
  for (const item of zoom.labels) {
    const at = map(item.c, item.t);
    const leader = item.leader ? map(item.leader[0], item.leader[1]) : null;
    pushInset(item.text, at.x, at.y, 'middle', 'phase', leader ? { leader } : {});
  }
  for (const key of zoom.points) {
    const src = POINTS[key];
    const at = map(src.c, src.t);
    const nudge = zoom.pointNudge[key];
    pushInset(key, at.x + nudge[0] * k, at.y + nudge[1] * k, 'start', 'point', { dotX: at.x, dotY: at.y });
  }
  return insetTexts;
}

// 插图里的字收进框内、互相推开，最多 48 遍。
function relaxInsetTexts(insetTexts, frame, font, slop) {
  const bounds = { x: frame.x + 2, y: frame.y + 2, w: frame.w - 4, h: frame.h - 4 };
  for (let pass = 0; pass < 48; pass += 1) {
    let movedOne = false;
    for (let i = 0; i < insetTexts.length; i += 1) {
      const a = insetTexts[i];
      let box = narrowInkBox(a.text, a.x, a.y, a.anchor, font);
      if (box.x < bounds.x) { a.x += bounds.x - box.x; movedOne = true; }
      if (box.x + box.w > bounds.x + bounds.w) { a.x -= box.x + box.w - (bounds.x + bounds.w); movedOne = true; }
      box = narrowInkBox(a.text, a.x, a.y, a.anchor, font);
      if (box.y < bounds.y) { a.y += bounds.y - box.y; movedOne = true; }
      if (box.y + box.h > bounds.y + bounds.h) { a.y -= box.y + box.h - (bounds.y + bounds.h); movedOne = true; }
      for (let j = 0; j < i; j += 1) {
        const b = insetTexts[j];
        const ab = narrowInkBox(a.text, a.x, a.y, a.anchor, font);
        const bb = narrowInkBox(b.text, b.x, b.y, b.anchor, font);
        if (!narrowBoxesHit(ab, bb, slop)) continue;
        const pushX = bb.x + bb.w + slop - ab.x;
        const pushY = bb.y + bb.h + slop - ab.y;
        if (pushY < pushX) a.y += pushY;
        else a.x += pushX;
        movedOne = true;
      }
    }
    if (!movedOne) break;
  }
}

export function narrowInkReport(elemW, elemH, mode = 'phase', w = 0.77) {
  const font = diagramFont(11, elemW, elemH);
  const viewH = narrowViewH(elemW, elemH);
  const scale = Math.min(elemW / 960, elemH / viewH);
  const slop = 0.5 / scale;
  const spec = narrowSpec(font, viewH, mode, w, slop);
  const boxes = spec.texts.map((item) => ({
    text: item.text,
    box: narrowInkBox(item.text, item.x, item.y, item.anchor, font),
  }));
  const overlapList = [];
  const outList = [];
  for (let i = 0; i < boxes.length; i += 1) {
    const a = boxes[i].box;
    if (a.x < -slop || a.x + a.w > 960 + slop || a.y < -slop || a.y + a.h > viewH + slop) outList.push(boxes[i].text);
    for (let j = i + 1; j < boxes.length; j += 1) {
      if (narrowBoxesHit(a, boxes[j].box, slop)) overlapList.push(`${boxes[i].text}×${boxes[j].text}`);
    }
  }
  return {
    font,
    viewH,
    scale,
    renderedPx: font * scale,
    texts: boxes.length,
    overlap: overlapList.length,
    out: outList.length,
    overlapList,
    outList,
  };
}

export function story(a) {
  const { w, kind, phase, micro: m } = a;
  const phaseLine = w <= FERRITE_RT
    ? '室温处于单相铁素体区（w(C) ≤ 0.0008%），α = 100%，Fe₃C = 0%。'
    : w >= CEM
      ? '室温为单相渗碳体，Fe₃C = 100%，α = 0%。'
      : `室温相：α = (6.69 − ${showW(w)}) / (6.69 − 0.0008) × 100 = ${fmt(phase.alpha)}%，Fe₃C ${fmt(phase.cementite)}%。`;
  const rows = [phaseLine];
  if (kind === '工业纯铁') {
    rows.push('727°C 时为单相铁素体，珠光体 0%。');
    rows.push(`冷至室温析出三次渗碳体 ${fmt(m.cementiteIII)}%，等于室温渗碳体相总量。`);
    if (w === FERRITE_727) rows.push(PURE_IRON_BOUNDARY);
  } else if (kind === '亚共析钢') {
    rows.push(`先共析 α = (0.77 − ${showW(w)}) / (0.77 − 0.0218) × 100 = ${fmt(m.proeutectoidFerrite)}%。`);
    rows.push(`珠光体 ${fmt(m.pearlite)}%。`);
    rows.push(`按先共析铁素体折算，三次渗碳体为 ${fmt(m.cementiteIII)}%；珠光体内铁素体析出的部分并入珠光体，不另单列。`);
  } else if (kind === '共析钢') {
    rows.push('室温组织全部为珠光体，先共析相与二次渗碳体均为 0%。');
    rows.push('珠光体内铁素体降温析出的三次渗碳体依附于渗碳体片，仍计入珠光体，不另单列。');
  } else if (kind === '过共析钢') {
    rows.push(`二次渗碳体 = (${showW(w)} − 0.77) / (6.69 − 0.77) × 100 = ${fmt(m.cementiteII)}%。`);
    rows.push(`珠光体 ${fmt(m.pearlite)}%。`);
    if (w === E_GAMMA) rows.push(EUTECTIC_BOUNDARY);
  } else if (kind === '亚共晶白口铸铁') {
    rows.push(`1148°C：初生奥氏体 ${fmt(m.primaryAustenite)}%，其余液相 ${fmt(m.liquid)}% 转变为莱氏体。`);
    rows.push(`室温组织：珠光体 ${fmt(m.pearlite)}%，二次渗碳体 ${fmt(m.cementiteII)}%，变态莱氏体 ${fmt(m.ledeburite)}%。`);
  } else if (kind === '共晶白口铸铁') {
    rows.push('室温组织为变态莱氏体 100%。');
    rows.push(`其中共晶奥氏体析出的二次渗碳体为 ${fmt(m.cementiteIIInLedeburite)}%，计入莱氏体内部。`);
  } else if (kind === '过共晶白口铸铁') {
    rows.push(`一次渗碳体 = (${showW(w)} − 4.30) / (6.69 − 4.30) × 100 = ${fmt(m.cementiteI)}%。`);
    rows.push(`变态莱氏体 ${fmt(m.ledeburite)}%。`);
  } else {
    rows.push('成分即为渗碳体，Fe₃C 100%。');
  }
  return rows;
}

function structureRows(a) {
  const m = a.micro;
  if (a.kind === '工业纯铁') return [['铁素体', 100 - m.cementiteIII], ['三次渗碳体', m.cementiteIII]];
  if (a.kind === '亚共析钢') return [['先共析铁素体', m.proeutectoidFerrite], ['珠光体', m.pearlite]];
  if (a.kind === '共析钢') return [['珠光体', m.pearlite]];
  if (a.kind === '过共析钢') return [['珠光体', m.pearlite], ['二次渗碳体', m.cementiteII]];
  if (a.kind === '亚共晶白口铸铁') return [['珠光体', m.pearlite], ['二次渗碳体', m.cementiteII], ['变态莱氏体', m.ledeburite]];
  if (a.kind === '共晶白口铸铁') return [['变态莱氏体', m.ledeburite]];
  if (a.kind === '过共晶白口铸铁') return [['一次渗碳体', m.cementiteI], ['变态莱氏体', m.ledeburite]];
  return [['渗碳体', 100]];
}

function barBlock(title, rows, colors) {
  const body = rows.map(([name, value], i) => {
    const width = Math.max(0, Math.min(100, value)).toFixed(2);
    const color = colors[Math.min(i, colors.length - 1)];
    return `<div class="bar-row"><div><span>${name}</span><b>${fmt(value)}%</b></div><div class="bar"><i style="width:${width}%;background:${color}"></i></div></div>`;
  }).join('');
  return `<div class="bar-group"><div class="sec-title">${title}</div>${body}</div>`;
}

// 侧栏的静态骨架。模板里的缩进原样保留。
const SIDEBAR_HTML = `
    <h2>铁碳相图</h2>
    <div class="seg cols-2" id="mode">
      <button type="button" data-mode="phase" aria-pressed="true">按相</button>
      <button type="button" data-mode="structure" aria-pressed="false">按组织</button>
    </div>
    <section>
      <div class="field-head">
        <label class="sec-title" for="w">碳的质量分数 w(C) / %</label>
      </div>
      <div class="w-pair">
        <input id="w" type="number" min="0" max="6.69" step="0.0001" value="0.77" />
        <input id="slider" type="range" min="0" max="6.69" step="0.01" value="0.77" aria-label="碳的质量分数" />
      </div>
      <p class="error" id="err" role="alert"></p>
      <div class="field-head">
        <label class="sec-title" for="temp">成分线上圆点的温度 / °C</label>
        <output id="temp-out">1000</output>
      </div>
      <input id="temp" type="range" min="550" max="1600" step="1" value="1000" />
    </section>
    <section class="readout" aria-live="polite">
      <div class="stat" id="stats"></div>
      <p class="note" id="convention" hidden></p>
      <div class="bars" id="bars"></div>
    </section>
    <div class="sec-title" id="zone-title">点选的区域</div>
    <p class="callout" id="zone"></p>
    <section>
      <div class="sec-title">计算过程</div>
      <div class="steps" id="steps"></div>
    </section>
    <section>
      <div class="sec-title">相区底色</div>
      <div class="legend" id="legend"></div>
    </section>
    <p class="hint" id="fec-hint">${hintText(true)}</p>
  `;

export async function mount(stage, side) {
  const svg = el('svg');
  svg.setAttribute('class', 'stage-svg');
  svg.setAttribute('xmlns', SVG_NS);
  svg.setAttribute('viewBox', `0 0 ${DIAGRAM_VIEW.width} ${DIAGRAM_VIEW.height}`);
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', '铁碳相图');
  const tools = stageTools(tool('fec-reset', '复位', 'reset'));
  stage.append(svg, tools);

  const state = { w: 0.77, t: 1000, region: 'g', pickT: null, hover: null, mode: 'phase' };
  side.innerHTML = SIDEBAR_HTML;
  const hintEl = side.querySelector('#fec-hint');
  const num = side.querySelector('#w');
  const slider = side.querySelector('#slider');
  const err = side.querySelector('#err');
  const tempInput = side.querySelector('#temp');
  const tempOut = side.querySelector('#temp-out');
  let rangeMsg = '';

  function color(name) {
    return cssVar(name);
  }

  let fontKey = '';
  function noteFontBox() {
    const box = svg.getBoundingClientRect();
    fontKey = `${Math.round(box.width)}x${Math.round(box.height)}`;
  }

  function px(base) {
    const box = svg.getBoundingClientRect();
    return diagramFont(
      base,
      box.width,
      box.height,
      DIAGRAM_VIEW.width,
      narrowActive ? narrowActive.viewH : DIAGRAM_VIEW.height,
      Boolean(narrowActive),
    );
  }

  function paperInk() {
    return themeNow() === 'dark' ? color('--ink') : INSET_INK;
  }

  function paintMode() {
    for (const node of side.querySelectorAll('#mode button')) {
      node.setAttribute('aria-pressed', String(node.dataset.mode === state.mode));
    }
  }

  let narrowActive = null;

  function layoutNow() {
    return narrowActive ? narrowActive.layout : LAYOUT;
  }

  function syncNarrow() {
    const box = svg.getBoundingClientRect();
    const desktopView = `0 0 ${DIAGRAM_VIEW.width} ${DIAGRAM_VIEW.height}`;
    const narrow = box.width > 0 && (box.width < 600 || (window.innerWidth <= 820 && box.height > 0 && box.height < 500));
    if (narrow) {
      const viewH = narrowViewH(box.width, box.height);
      const next = `0 0 960 ${viewH}`;
      if (svg.getAttribute('viewBox') !== next) svg.setAttribute('viewBox', next);
      const font = diagramFont(11, box.width, box.height, DIAGRAM_VIEW.width, viewH, true);
      const scale = Math.min(box.width / 960, box.height / viewH);
      narrowActive = narrowSpec(font, viewH, state.mode, state.w, 0.5 / scale);
      return;
    }
    narrowActive = null;
    if (svg.getAttribute('viewBox') !== desktopView) svg.setAttribute('viewBox', desktopView);
  }

  function insetHit(p) {
    const { x, y, w, h, plotX, plotY, plotW, plotH } = narrowActive ? narrowActive.inset : insetFrame();
    if (p.x < x || p.x > x + w || p.y < y || p.y > y + h) return null;
    if (p.x < plotX || p.x > plotX + plotW || p.y < plotY || p.y > plotY + plotH) return { ignore: true };
    const callout = peritecticPanels();
    return {
      c: callout.c0 + ((p.x - plotX) / plotW) * (callout.c1 - callout.c0),
      t: callout.t1 - ((p.y - plotY) / plotH) * (callout.t1 - callout.t0),
    };
  }

  // Shared band edges are grown by 1px so crisp rasterization cannot open a hole onto the plot.
  function bandPath(poly) {
    const pts = poly.map((p) => layoutNow().toXY(p[0], p[1]));
    const cx = pts.reduce((sum, p) => sum + p.x, 0) / pts.length;
    const grown = pts.map((p, i) => {
      const prev = pts[(i + pts.length - 1) % pts.length];
      const next = pts[(i + 1) % pts.length];
      const onVertical = Math.abs(prev.x - p.x) < 0.4 || Math.abs(next.x - p.x) < 0.4;
      if (!onVertical) return p;
      const dir = p.x < cx ? -1 : 1;
      return { x: p.x + dir, y: p.y };
    });
    const d = grown.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(' ');
    return `${d} Z`;
  }

  function polyPath(poly, close) {
    const d = poly.map((p, i) => {
      const q = layoutNow().toXY(p[0], p[1]);
      return `${i ? 'L' : 'M'}${q.x.toFixed(2)} ${q.y.toFixed(2)}`;
    }).join(' ');
    return close ? `${d} Z` : d;
  }

  function arrowDown(x, y, yStart) {
    const head = 7;
    const half = 3.2;
    const lay = layoutNow();
    const cx = Math.min(lay.x1 - half - 0.6, Math.max(lay.x0 + half + 0.6, x));
    const shaft = el('line', {
      x1: cx, y1: yStart, x2: cx, y2: y - head + 1,
      stroke: color('--copper'), 'stroke-width': 1.5, 'stroke-linecap': 'round',
    });
    const tip = el('path', {
      d: `M${cx.toFixed(2)} ${y.toFixed(2)} L${(cx - half).toFixed(2)} ${(y - head).toFixed(2)} L${(cx + half).toFixed(2)} ${(y - head).toFixed(2)} Z`,
      fill: color('--copper'),
    });
    return [shaft, tip];
  }

  // 校验成分输入：合法时返回 analyze 的结果，同时更新报错行。
  function readAlloy() {
    let alloy = null;
    try {
      alloy = analyze(state.w);
      err.textContent = rangeMsg;
      if (rangeMsg) num.setAttribute('aria-invalid', 'true');
      else num.removeAttribute('aria-invalid');
    } catch (e) {
      err.textContent = e.message;
      num.setAttribute('aria-invalid', 'true');
    }
    return alloy;
  }

  // 相区底色、组织色带、相界、恒温线、6.69% 边和选中/悬停相区的粗描边。
  function drawPhaseMap(theme, colors) {
    const { ink, stageColor, critical, boundary } = colors;
    const lay = layoutNow();
    for (const region of REGIONS) {
      svg.append(el('path', {
        d: polyPath(region.poly, true),
        fill: fecFill(region.name, theme),
        'fill-opacity': 0.76,
        stroke: 'none',
      }));
    }
    for (const band of overlayPolys()) {
      svg.append(el('path', {
        d: bandPath(band.poly),
        fill: mixColor(fecBand(band.fill, theme), stageColor, 0.76),
        stroke: 'none',
        'shape-rendering': 'crispEdges',
      }));
    }
    for (const region of REGIONS) {
      if (state.region === region.id || state.hover === region.id) continue;
      svg.append(el('path', {
        d: polyPath(region.poly, true),
        fill: 'none', stroke: ink, 'stroke-width': 1.5, 'stroke-linejoin': 'round',
      }));
    }
    svg.append(el('rect', {
      x: lay.x0, y: lay.y0, width: lay.x1 - lay.x0, height: lay.y1 - lay.y0,
      fill: 'none', stroke: boundary, 'stroke-width': BOUNDARY_WIDTH,
    }));
    for (const curve of BOUNDARIES) {
      const p0 = POINTS[curve.from];
      const p1 = POINTS[curve.to];
      const t0 = Math.min(T_MAX, Math.max(T_MIN, p0.t));
      const t1 = Math.min(T_MAX, Math.max(T_MIN, p1.t));
      svg.append(el('path', {
        d: polyPath(samplesBetween(curve.id, t0, t1), false),
        fill: 'none', stroke: boundary, 'stroke-width': BOUNDARY_WIDTH, 'stroke-linejoin': 'round', 'stroke-linecap': 'round',
      }));
    }
    for (const line of ISOTHERMS) {
      const a = lay.toXY(POINTS[line.from].c, line.t);
      const b = lay.toXY(POINTS[line.to].c, line.t);
      const marked = line.id === 'PSK' || line.id === 'ECF';
      svg.append(el('line', {
        x1: a.x, y1: a.y, x2: b.x, y2: b.y,
        stroke: marked ? critical : boundary,
        'stroke-width': marked ? CRITICAL_WIDTH : BOUNDARY_WIDTH,
      }));
    }
    const wallTop = lay.toXY(6.69, POINTS.D.t);
    const wallBot = lay.toXY(6.69, T_MIN);
    svg.append(el('line', {
      x1: wallTop.x, y1: wallTop.y, x2: wallBot.x, y2: wallBot.y, stroke: boundary, 'stroke-width': BOUNDARY_WIDTH,
    }));
    for (const region of REGIONS) {
      const on = state.region === region.id;
      const over = state.hover === region.id && !on;
      if (!on && !over) continue;
      svg.append(el('path', {
        d: polyPath(region.poly, true),
        fill: 'none',
        stroke: ink,
        'stroke-width': on ? 4 : 2.4,
        'stroke-linejoin': 'round',
      }));
    }
  }

  // 温度、成分刻度和两条坐标轴标题。
  function drawAxes(colors) {
    const { ink, muted } = colors;
    const lay = layoutNow();
    const ticksT = [1600, 1495, 1394, 1227, 1148, 912, 727, 550];
    for (const t of ticksT) {
      const y = lay.toXY(0, t).y;
      svg.append(el('line', { x1: lay.x0 - 6, y1: y, x2: lay.x0, y2: y, stroke: muted }));
      const label = el('text', { x: lay.x0 - 8, y: y + 4, fill: muted, 'font-size': px(11), 'text-anchor': 'end' });
      label.textContent = String(t);
      svg.append(label);
    }
    const carbonY = narrowActive ? narrowActive.carbonY : lay.y1 + 20;
    for (const c of [0, 0.77, 2.11, 4.3, 6.69]) {
      const x = lay.toXY(c, 550).x;
      svg.append(el('line', { x1: x, y1: lay.y1, x2: x, y2: lay.y1 + 6, stroke: muted }));
      const label = el('text', { x, y: carbonY, fill: muted, 'font-size': px(11), 'text-anchor': 'middle' });
      label.textContent = c === 4.3 ? '4.30' : c === 6.69 ? '6.69' : String(c);
      if (c === E_GAMMA) {
        const tip = el('title', {});
        tip.textContent = EUTECTIC_BOUNDARY;
        label.append(tip);
      }
      svg.append(label);
    }
    const axisItem = narrowActive && narrowActive.texts.find((item) => item.role === 'axis-x');
    const axisX = el('text', {
      x: axisItem ? axisItem.x : (lay.x0 + lay.x1) / 2,
      y: axisItem ? axisItem.y : 628,
      fill: ink, 'font-size': px(13), 'text-anchor': 'middle',
    });
    axisX.textContent = 'w(C) / %';
    svg.append(axisX);
    const axisYItem = narrowActive && narrowActive.texts.find((item) => item.role === 'axis-y');
    const axisY = el('text', {
      x: axisYItem ? axisYItem.x : 16,
      y: axisYItem ? axisYItem.y : 300,
      fill: ink, 'font-size': px(13), 'text-anchor': 'middle',
    });
    if (!axisYItem) axisY.setAttribute('transform', 'rotate(-90 16 300)');
    axisY.textContent = '温度 / °C';
    svg.append(axisY);
  }

  // 按组织的分隔竖线、相区名和特征点。
  function drawLabels(colors) {
    const { ink, copper } = colors;
    const lay = layoutNow();
    for (const guide of structureGuides(state.mode)) {
      const a = lay.toXY(guide.c, guide.t0);
      const b = lay.toXY(guide.c, guide.t1);
      svg.append(el('line', {
        x1: a.x, y1: a.y, x2: b.x, y2: b.y, stroke: ink, 'stroke-width': 1.2,
      }));
    }
    if (narrowActive) {
      for (const item of narrowActive.texts) {
        if (item.role !== 'phase') continue;
        if (item.leader) {
          svg.append(el('line', {
            x1: item.x, y1: item.y - 3, x2: item.leader.x, y2: item.leader.y, stroke: ink, 'stroke-width': 1,
          }));
        }
        const label = el('text', {
          x: item.x, y: item.y, fill: ink, 'font-size': px(item.text.length > 6 ? 12 : 13),
          'text-anchor': item.anchor || 'middle', 'pointer-events': 'none',
        });
        label.textContent = item.text;
        svg.append(label);
      }
    } else {
      for (const item of placedLabels(state.mode, state.w)) {
        const q = lay.toXY(item.c, item.t);
        if (item.leader) {
          const p = lay.toXY(item.leader[0], item.leader[1]);
          svg.append(el('line', {
            x1: q.x, y1: q.y - 3, x2: p.x, y2: p.y, stroke: ink, 'stroke-width': 1,
          }));
        }
        const label = el('text', {
          x: q.x, y: q.y, fill: ink, 'font-size': px(item.text.length > 6 ? 12 : 13),
          'text-anchor': item.anchor || 'middle', 'pointer-events': 'none',
        });
        if (item.rotate) label.setAttribute('transform', `rotate(${item.rotate} ${q.x} ${q.y})`);
        label.textContent = item.text;
        svg.append(label);
      }
    }
    for (const [key, point] of Object.entries(POINT_NUDGE)) {
      const src = POINTS[key];
      const q = lay.toXY(src.c, src.t);
      svg.append(el('circle', { cx: q.x, cy: q.y, r: 2.4, fill: copper }));
      const placed = narrowActive && narrowActive.texts.find((item) => item.role === 'point' && item.key === key);
      const label = el('text', {
        x: placed ? placed.x : q.x + point[0],
        y: placed ? placed.y : q.y + point[1],
        fill: copper, 'font-size': px(12), 'pointer-events': 'none',
      });
      label.textContent = key;
      svg.append(label);
    }
  }

  // 侧栏读数：状态、杠杆、室温相与组织、计算过程、相区说明和图例。
  function paintSide(alloy, microNow, tie, theme, colors) {
    const { copper, critical } = colors;
    tempInput.value = String(Math.round(state.t));
    tempOut.textContent = String(Math.round(state.t));
    const copy = boundaryCopy(alloy.w);
    const convention = side.querySelector('#convention');
    convention.hidden = !copy;
    convention.textContent = copy;
    const region = REGIONS.find((r) => r.id === state.region);
    const tNow = Math.round(state.t);
    const onReaction = ISOTHERMS.some((line) => line.t === state.t);
    const nowPhase = (onReaction && microNow.name.includes('→'))
      ? microNow.name
      : (region ? region.title : microNow.name);
    side.querySelector('#stats').innerHTML = `
      <span>类型</span><b${copy ? ` title="${copy}"` : ''}>${alloy.kind}</b>
      <span>${tNow}°C 状态</span><b>${nowPhase}</b>
      <span>室温 α / Fe₃C</span><b>${fmt(alloy.phase.alpha)}% / ${fmt(alloy.phase.cementite)}%</b>`;
    const nowBar = tie
      ? (() => {
        const p = leverPercents(tie);
        return barBlock(`${tNow}°C 杠杆两相`, [
          [`${tie.leftName}（${showW(tie.cL)}% C）`, p.left],
          [`${tie.rightName}（${showW(tie.cR)}% C）`, p.right],
        ], [critical, copper]);
      })()
      : (onReaction && microNow.name.includes('→'))
        ? `<div class="bar-group"><div class="sec-title">${tNow}°C 恒温转变</div><p class="readout-sub">${microNow.name}（三相共存，不画两相杠杆）</p></div>`
        : barBlock(`${tNow}°C 当前相`, [[(region ? region.name.replaceAll('Fe3C', 'Fe₃C') : microNow.name), 100]], [critical]);
    side.querySelector('#bars').innerHTML = [
      nowBar,
      barBlock('室温相', [['铁素体', alloy.phase.alpha], ['渗碳体', alloy.phase.cementite]], [critical, copper]),
      barBlock('室温组织', structureRows(alloy), [critical]),
    ].join('');
    side.querySelector('#steps').innerHTML = story(alloy).map((row) => `<p>${row}</p>`).join('');
    const bits = [];
    if (onReaction && microNow.name.includes('→')) {
      bits.push(`${tNow}°C 恒温转变：${microNow.name}，${microNow.note}。`);
    } else if (region) {
      bits.push(`${region.title}。${region.blurb}`);
    }
    if (tie) {
      const pct = leverPercents(tie);
      bits.push(`${tie.t.toFixed(0)}°C 杠杆按相界交点计算：${tie.leftName} ${pct.left.toFixed(1)}%（${showW(tie.cL)}% C），${tie.rightName} ${pct.right.toFixed(1)}%（${showW(tie.cR)}% C）。`);
    }
    bits.push(`组织：${microNow.name}，${microNow.note}。`);
    side.querySelector('#zone').textContent = bits.join(' ') || '点选相区查看该区相组成与转变说明。';
    side.querySelector('#legend').innerHTML = REGIONS.map((item) => (
      `<span><i class="swatch" style="background:${fecFill(item.name, theme)}"></i>${item.name.replaceAll('Fe3C', 'Fe₃C')}</span>`
    )).join('');
  }

  function draw() {
    noteFontBox();
    const theme = themeNow();
    const alloy = readAlloy();
    const ink = color('--ink');
    const muted = color('--ink-soft');
    const copper = color('--direction');
    const stageColor = color('--plot');
    const critical = color('--plane');
    const boundary = ink;
    const colors = { ink, muted, copper, stageColor, critical, boundary };
    syncNarrow();
    // 窄屏不画左下角的组织示意，提示里那句也去掉。
    hintEl.textContent = hintText(!narrowActive);
    const lay = layoutNow();
    svg.replaceChildren();
    svg.append(el('rect', {
      x: 0, y: 0,
      width: narrowActive ? 960 : DIAGRAM_VIEW.width,
      height: narrowActive ? narrowActive.viewH : DIAGRAM_VIEW.height,
      fill: stageColor,
    }));
    drawPhaseMap(theme, colors);
    drawAxes(colors);
    drawLabels(colors);
    const tie = state.pickT == null ? null : tieLine(state.w, state.pickT);
    const chrome = alloy ? compositionChrome(alloy.w) : null;
    drawZoom();
    drawInset(stageColor);
    if (alloy) drawCursor(alloy, chrome, copper, stageColor, tie);
    if (!alloy) return;
    const microNow = microStage(alloy.w, state.t);
    svg.setAttribute('aria-label', `铁碳相图，当前含碳量 ${showW(alloy.w)}%，温度 ${Math.round(state.t)}°C`);
    const knob = lay.toXY(alloy.w, state.t);
    svg.append(el('circle', { cx: knob.x, cy: knob.y, r: 6, fill: copper, stroke: stageColor, 'stroke-width': 2 }));
    // 窄屏下方整条都给了包晶插图，组织只写进侧栏。
    if (!narrowActive) {
      const colors = {
        ink, soft: muted, plot: stageColor, liquid: fecFill('L', theme), delta: color('--octa'), gamma: color('--blue'), alpha: color('--plane'), cem: copper,
      };
      svg.append(microPanel(el, { stage: microNow, t: state.t, kind: alloy.kind, micro: alloy.micro, colors, box: MICRO_BOX }));
    }
    paintSide(alloy, microNow, tie, theme, colors);
  }

  function clientCT(ev) {
    const pt = svg.createSVGPoint();
    pt.x = ev.clientX;
    pt.y = ev.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM().inverse());
    return { svg: p, ct: layoutNow().toCT(p.x, p.y) };
  }

  function drawZoomNarrow() {
    const L = narrowActive.layout;
    const zoom = narrowActive.inset.zoom;
    const tl = L.toXY(zoom.c0, zoom.t1);
    const tr = L.toXY(zoom.c1, zoom.t1);
    const bl = L.toXY(zoom.c0, zoom.t0);
    svg.append(el('rect', {
      x: tl.x, y: tl.y, width: Math.max(0, tr.x - tl.x), height: Math.max(0, bl.y - tl.y),
      fill: 'none', stroke: themeNow() === 'dark' ? color('--muted') : '#454a52', 'stroke-width': 1, 'stroke-dasharray': '4 3',
    }));
  }

  function drawInsetNarrow(stageColor) {
    const paper = paperInk();
    const theme = themeNow();
    const zoomInk = theme === 'dark' ? color('--muted') : '#454a52';
    const frame = narrowActive.inset;
    const { x, y, w, h, plotX, plotY, plotW, plotH, map, zoom } = frame;
    svg.append(el('rect', { x, y, width: w, height: h, fill: stageColor, stroke: 'none' }));
    const clip = el('clipPath', { id: 'fec-inset-clip' });
    clip.append(el('rect', { x: plotX, y: plotY, width: plotW, height: plotH }));
    svg.append(clip);
    for (const panel of zoom.panels) {
      const d = `${panel.poly.map((pt, i) => {
        const q = map(pt[0], pt[1]);
        return `${i ? 'L' : 'M'}${q.x.toFixed(2)} ${q.y.toFixed(2)}`;
      }).join(' ')} Z`;
      svg.append(el('path', {
        d, fill: fecFill(panel.name, theme), 'fill-opacity': 0.76, stroke: 'none', 'clip-path': 'url(#fec-inset-clip)',
      }));
    }
    const boundary = { fill: 'none', stroke: paper, 'stroke-width': 1.3, 'stroke-linejoin': 'round', 'clip-path': 'url(#fec-inset-clip)' };
    for (const id of ['AB', 'AH', 'HN', 'NJ', 'JE', 'BC']) {
      svg.append(el('path', { d: insetPath(map, id), ...boundary }));
    }
    const hjbL = map(0.09, 1495);
    const hjbR = map(0.53, 1495);
    svg.append(el('line', { x1: hjbL.x, y1: hjbL.y, x2: hjbR.x, y2: hjbR.y, stroke: paper, 'stroke-width': 1.6 }));
    const rule = { fill: 'none', stroke: zoomInk, 'stroke-width': 1 };
    svg.append(el('line', { x1: x, y1: y, x2: x, y2: y + h, ...rule }));
    svg.append(el('line', { x1: x + w, y1: y, x2: x + w, y2: y + h, ...rule }));
    svg.append(el('line', { x1: x, y1: y, x2: x + w, y2: y, ...rule }));
    svg.append(el('line', { x1: x, y1: y + h, x2: x + w, y2: y + h, ...rule }));
    for (const item of narrowActive.texts) {
      if (item.role !== 'inset') continue;
      if (item.kind === 'point') {
        svg.append(el('circle', { cx: item.dotX, cy: item.dotY, r: 2.2, fill: color('--direction') }));
      }
      if (item.leader) {
        const size = px(item.text.length > 2 ? 10 : 12);
        svg.append(el('line', {
          x1: item.x, y1: item.leader.y < item.y ? item.y - size * 1.2 : item.y + size * 0.3,
          x2: item.leader.x, y2: item.leader.y, stroke: zoomInk, 'stroke-width': 1,
        }));
      }
      const size = item.kind === 'tick' ? px(10) : item.kind === 'point' ? px(11) : px(item.text.length > 2 ? 10 : 12);
      const label = el('text', {
        x: item.x, y: item.y,
        fill: item.kind === 'tick' ? color('--ink-soft') : paper,
        'font-size': size, 'text-anchor': item.anchor || 'start',
      });
      label.textContent = item.text;
      svg.append(label);
    }
  }

  function drawCursorNarrow(alloy, chrome, copper, stageColor, tie) {
    const paper = paperInk();
    const L = narrowActive.layout;
    const x = L.toXY(alloy.w, 1000).x;
    svg.append(el('line', {
      x1: x, y1: L.y0, x2: x, y2: L.y1,
      stroke: copper, 'stroke-width': 2, 'stroke-dasharray': '9 7',
    }));
    const cursor = narrowActive.texts.find((item) => item.role === 'cursor');
    const cursorText = el('text', {
      x: cursor.x, y: cursor.y, fill: themeNow() === 'dark' ? color('--ink') : chrome.ink,
      'font-size': px(12), 'text-anchor': cursor.anchor, 'pointer-events': 'none',
    });
    cursorText.textContent = cursor.text;
    svg.append(cursorText);
    svg.append(el('circle', {
      cx: x, cy: L.y1, r: 5, fill: copper, stroke: stageColor, 'stroke-width': 2,
    }));
    for (const node of arrowDown(x, L.toXY(alloy.w, 1552).y, L.y0 + 2)) svg.append(node);
    if (tie) {
      const a = L.toXY(tie.cL, tie.t);
      const b = L.toXY(tie.cR, tie.t);
      const mark = L.toXY(state.w, tie.t);
      svg.append(el('line', { x1: a.x, y1: a.y, x2: b.x, y2: b.y, stroke: copper, 'stroke-width': 1.5 }));
      svg.append(el('circle', { cx: mark.x, cy: mark.y, r: 3.2, fill: copper, stroke: paper, 'stroke-width': 0.6 }));
    }
    if (alloy.w <= 0.6) {
      const frame = narrowActive.inset;
      const localX = frame.plotX + (alloy.w / 0.6) * frame.plotW;
      svg.append(el('line', {
        x1: localX, y1: frame.plotY, x2: localX, y2: frame.plotY + frame.plotH,
        stroke: copper, 'stroke-width': 1.5, 'stroke-dasharray': '9 7',
      }));
      const dot = insetDot();
      if (dot) {
        svg.append(el('circle', {
          cx: localX, cy: dot.y, r: 4.5, fill: copper, stroke: paper, 'stroke-width': 1,
        }));
      }
    }
  }

  function drawZoom() {
    if (narrowActive) { drawZoomNarrow(); return; }
    const zoom = zoomCallout();
    const { style, source } = zoom;
    const zStroke = themeNow() === 'dark' ? color('--muted') : style.color;
    svg.append(el('rect', {
      x: source.x, y: source.y, width: source.w, height: source.h,
      fill: 'none', stroke: zStroke, 'stroke-width': style.width, 'stroke-dasharray': style.dash,
    }));
    for (const leader of zoom.leaders) {
      svg.append(el('line', {
        x1: leader.x1, y1: leader.y1, x2: leader.x2, y2: leader.y2,
        fill: 'none', stroke: zStroke, 'stroke-width': style.width, 'stroke-dasharray': style.dash,
      }));
    }
  }

  function drawInset(stageColor) {
    if (narrowActive) { drawInsetNarrow(stageColor); return; }
    const paper = paperInk();
    const theme = themeNow();
    const zoomInk = theme === 'dark' ? color('--muted') : '#454a52';
    const callout = peritecticPanels();
    const frame = insetFrame();
    const { x, y, w, h, plotX, plotY, plotW, plotH } = frame;
    const map = (c, t) => ({
      x: plotX + ((c - callout.c0) / (callout.c1 - callout.c0)) * plotW,
      y: plotY + ((callout.t1 - t) / (callout.t1 - callout.t0)) * plotH,
    });
    svg.append(el('rect', { x, y, width: w, height: h, fill: stageColor, stroke: 'none' }));
    const clip = el('clipPath', { id: 'fec-inset-clip' });
    clip.append(el('rect', { x: plotX, y: plotY, width: plotW, height: plotH }));
    svg.append(clip);
    for (const panel of callout.panels) {
      const d = `${panel.poly.map((pt, i) => {
        const q = map(pt[0], pt[1]);
        return `${i ? 'L' : 'M'}${q.x.toFixed(2)} ${q.y.toFixed(2)}`;
      }).join(' ')} Z`;
      svg.append(el('path', {
        d, fill: fecFill(panel.name, theme), 'fill-opacity': 0.76, stroke: 'none', 'clip-path': 'url(#fec-inset-clip)',
      }));
    }
    const boundary = { fill: 'none', stroke: paper, 'stroke-width': 1.3, 'stroke-linejoin': 'round', 'clip-path': 'url(#fec-inset-clip)' };
    for (const id of ['AB', 'AH', 'HN', 'NJ', 'JE', 'BC']) {
      svg.append(el('path', { d: insetPath(map, id), ...boundary }));
    }
    const hjbL = map(0.09, 1495);
    const hjbR = map(0.53, 1495);
    svg.append(el('line', { x1: hjbL.x, y1: hjbL.y, x2: hjbR.x, y2: hjbR.y, stroke: paper, 'stroke-width': 1.6 }));
    const rule = { fill: 'none', stroke: zoomInk, 'stroke-width': 1 };
    svg.append(el('line', { x1: x, y1: y, x2: x, y2: y + h, ...rule }));
    svg.append(el('line', { x1: x + w, y1: y, x2: x + w, y2: y + h, ...rule }));
    svg.append(el('line', { x1: x, y1: y, x2: x + w, y2: y, ...rule }));
    svg.append(el('line', { x1: x, y1: y + h, x2: x + w, y2: y + h, ...rule }));
    const titleAt = map(callout.title.c, callout.title.t);
    const title = el('text', {
      x: titleAt.x, y: titleAt.y, fill: paper, 'font-size': px(callout.title.font || 12), 'text-anchor': 'middle',
    });
    title.textContent = callout.title.text;
    svg.append(title);
    const tickAt = { 0.09: [0.09, 1495], 0.17: [0.17, 1495], 0.53: [0.53, 1495], 1394: [0, 1394], 1495: [0.53, 1495], 1538: [0, 1538] };
    for (const [text, nudge] of Object.entries(callout.tickNudge)) {
      const at = tickAt[text];
      const q = map(at[0], at[1]);
      const label = el('text', {
        x: q.x + nudge[0], y: q.y + nudge[1],
        // 1538 和 1394 落在插图框外的图底上。插图深色字在暗色图底上看不见。
        fill: text === '1538' || text === '1394' ? color('--ink-soft') : paper,
        'font-size': px(10), 'text-anchor': nudge[2] || 'start',
      });
      label.textContent = text;
      svg.append(label);
    }
    for (const key of callout.points) {
      const src = POINTS[key];
      const q = map(src.c, src.t);
      const nudge = callout.pointNudge[key];
      svg.append(el('circle', { cx: q.x, cy: q.y, r: 2.2, fill: color('--direction') }));
      const label = el('text', {
        x: q.x + nudge[0], y: q.y + nudge[1], fill: paper, 'font-size': px(11),
      });
      label.textContent = key;
      svg.append(label);
    }
    for (const item of callout.labels) {
      const q = map(item.c, item.t);
      const font = px(item.text.length > 2 ? 10 : 12);
      if (item.leader) {
        const p = map(item.leader[0], item.leader[1]);
        svg.append(el('line', {
          x1: q.x, y1: p.y < q.y ? q.y - font * 1.2 : q.y + font * 0.3, x2: p.x, y2: p.y,
          stroke: zoomInk, 'stroke-width': 1,
        }));
      }
      const label = el('text', {
        x: q.x, y: q.y, fill: paper, 'font-size': font, 'text-anchor': 'middle',
      });
      label.textContent = item.text;
      svg.append(label);
    }
  }

  function insetPath(map, id) {
    const curve = BOUNDARIES.find((item) => item.id === id);
    const pts = samplesBetween(id, POINTS[curve.from].t, POINTS[curve.to].t);
    return pts.map((pt, i) => {
      const q = map(pt[0], pt[1]);
      return `${i ? 'L' : 'M'}${q.x.toFixed(2)} ${q.y.toFixed(2)}`;
    }).join(' ');
  }

  function drawCursor(alloy, chrome, copper, stageColor, tie) {
    if (narrowActive) { drawCursorNarrow(alloy, chrome, copper, stageColor, tie); return; }
    const paper = paperInk();
    const x = chrome.x;
    for (const [y0, y1] of chrome.spans) {
      svg.append(el('line', {
        x1: x, y1: y0, x2: x, y2: y1,
        stroke: copper, 'stroke-width': 2, 'stroke-dasharray': '9 7',
      }));
    }
    const cursorText = el('text', {
      x: chrome.label.x, y: chrome.label.y, fill: themeNow() === 'dark' ? color('--ink') : chrome.ink, 'font-size': px(12),
      'text-anchor': chrome.label.anchor, 'pointer-events': 'none',
    });
    cursorText.textContent = chrome.text;
    svg.append(cursorText);
    svg.append(el('circle', {
      cx: x, cy: LAYOUT.y1, r: 5, fill: copper, stroke: stageColor, 'stroke-width': 2,
    }));
    if (chrome.arrow) {
      for (const node of arrowDown(x, chrome.arrow.tip, chrome.arrow.y0)) svg.append(node);
    }
    if (tie) {
      const a = LAYOUT.toXY(tie.cL, tie.t);
      const b = LAYOUT.toXY(tie.cR, tie.t);
      const mark = LAYOUT.toXY(state.w, tie.t);
      svg.append(el('line', { x1: a.x, y1: a.y, x2: b.x, y2: b.y, stroke: copper, 'stroke-width': 1.5 }));
      svg.append(el('circle', { cx: mark.x, cy: mark.y, r: 3.2, fill: copper, stroke: paper, 'stroke-width': 0.6 }));
    }
    if (alloy.w <= 0.6) {
      const frame = insetFrame();
      const local = insetCursor(alloy.w, state.t);
      svg.append(el('line', {
        x1: local.x, y1: frame.plotY, x2: local.x, y2: frame.plotY + frame.plotH,
        stroke: copper, 'stroke-width': 1.5, 'stroke-dasharray': '9 7',
      }));
      if (local.y != null) {
        svg.append(el('circle', {
          cx: local.x, cy: local.y, r: 4.5, fill: copper, stroke: paper, 'stroke-width': 1,
        }));
      }
    }
  }

  function insetDot() {
    const frame = narrowActive ? narrowActive.inset : insetFrame();
    if (!(state.w <= 0.6) || !(state.t >= 1394 && state.t <= 1538)) return null;
    return { x: frame.plotX + (state.w / 0.6) * frame.plotW, y: frame.plotY + ((1538 - state.t) / 144) * frame.plotH };
  }

  function hitRadius() {
    const box = svg.getBoundingClientRect();
    const viewW = narrowActive ? 960 : DIAGRAM_VIEW.width;
    const viewH = narrowActive ? narrowActive.viewH : DIAGRAM_VIEW.height;
    const scale = box.width > 0 && box.height > 0
      ? Math.min(box.width / viewW, box.height / viewH)
      : 1;
    return Math.max(12, Math.min(48, 16 / Math.max(scale, 0.25)));
  }

  function nearKnob(p) {
    const r = hitRadius();
    const knob = layoutNow().toXY(state.w, state.t);
    const dot = insetDot();
    if (dot && Math.hypot(p.x - dot.x, p.y - dot.y) < r) return 'inset';
    return Math.hypot(p.x - knob.x, p.y - knob.y) < r ? 't' : null;
  }

  function nearCompLine(p) {
    const layHit = layoutNow();
    const x = layHit.toXY(state.w, 1000).x;
    return Math.abs(p.x - x) < hitRadius() && p.y >= layHit.y0 && p.y <= layHit.y1 + 8;
  }

  // 区域和杠杆跟着线上的圆点走。反应线上三相共存，不画杠杆。
  function pickAtPoint(snap = false) {
    if (snap) applyPick(state, state.w, state.t);
    else {
      const region = phaseRegion(state.w, state.t);
      const tie = tieLine(state.w, state.t);
      state.region = region ? region.id : null;
      state.pickT = tie ? state.t : null;
    }
    if (ISOTHERMS.some((line) => line.t === state.t)) state.pickT = null;
  }

  // 温度取整数度，和读数、滑块一致，反应线判断才对得上。
  function clampT(t) {
    return Math.round(Math.min(T_MAX, Math.max(T_MIN, t)));
  }

  function setW(w, source) {
    if (!Number.isFinite(w)) return;
    rangeMsg = rangeMessage(w, source);
    state.w = source === 'num'
      ? Math.min(CEM, Math.max(0, Number(w.toFixed(4))))
      : snapCarbon(w);
    pickAtPoint(source !== 'num');
    if (source !== 'num' || rangeMsg) num.value = showW(state.w);
    if (source !== 'slider') slider.value = String(state.w);
    draw();
  }

  // 拖动时离反应线 4°C 以内就吸上去，好停在包晶、共晶、共析转变那一刻。滑块不吸，否则方向键走不出去。
  function setT(t, snap) {
    const clamped = clampT(t);
    const line = snap && ISOTHERMS.find((item) => Math.abs(clamped - item.t) <= 4);
    state.t = line ? line.t : Math.round(clamped);
    pickAtPoint();
    draw();
  }

  // 'w' 左右拖成分线，'t' 上下拖主图圆点，'inset' 上下拖包晶插图里的圆点。
  let drag = null;
  svg.addEventListener('pointerdown', (ev) => {
    syncNarrow();
    const { svg: p, ct } = clientCT(ev);
    const knob = nearKnob(p);
    if (knob) {
      drag = knob;
      svg.setPointerCapture(ev.pointerId);
      return;
    }
    const inset = insetHit(p);
    if (inset) {
      if (!inset.ignore) {
        applyPick(state, inset.c, inset.t);
        state.t = clampT(inset.t);
        setW(state.w, 'click');
      }
      return;
    }
    const layHit = layoutNow();
    if (nearCompLine(p)) {
      drag = 'w';
      svg.setPointerCapture(ev.pointerId);
      // 抓轴上的圆点只改成分，圆点留在原温度。
      if (p.y < layHit.y1 - 6) state.t = clampT(ct.t);
      pickAtPoint();
      draw();
      return;
    }
    applyPick(state, ct.c, ct.t);
    state.t = clampT(ct.t);
    setW(state.w, 'click');
  });
  svg.addEventListener('pointermove', (ev) => {
    syncNarrow();
    if (drag === 'w') {
      svg.style.cursor = 'ew-resize';
      setW(clientCT(ev).ct.c, 'drag');
      return;
    }
    if (drag === 't') {
      svg.style.cursor = 'ns-resize';
      setT(clientCT(ev).ct.t, true);
      return;
    }
    if (drag === 'inset') {
      svg.style.cursor = 'ns-resize';
      const frame = narrowActive ? narrowActive.inset : insetFrame();
      const y = clientCT(ev).svg.y;
      setT(Math.min(1538, Math.max(1394, 1538 - ((y - frame.plotY) / frame.plotH) * 144)), true);
      return;
    }
    const here = clientCT(ev);
    svg.style.cursor = nearKnob(here.svg) ? 'ns-resize' : nearCompLine(here.svg) ? 'ew-resize' : '';
    if (insetHit(here.svg)) {
      if (state.hover) {
        state.hover = null;
        draw();
      }
      return;
    }
    const hit = regionAt(here.ct.c, here.ct.t);
    const id = hit ? hit.id : null;
    if (id === state.hover) return;
    state.hover = id;
    draw();
  });
  svg.addEventListener('pointerleave', () => {
    svg.style.cursor = '';
    if (!state.hover) return;
    state.hover = null;
    draw();
  });
  svg.addEventListener('pointerup', () => {
    drag = null;
    svg.style.cursor = '';
  });
  svg.addEventListener('pointercancel', () => {
    drag = null;
    svg.style.cursor = '';
  });
  tools.querySelector('#fec-reset').addEventListener('click', () => {
    state.w = 0.77;
    state.t = 1000;
    state.mode = 'phase';
    rangeMsg = '';
    pickAtPoint(true);
    num.value = showW(state.w);
    slider.value = String(state.w);
    num.removeAttribute('aria-invalid');
    err.textContent = '';
    paintMode();
    draw();
  });
  side.querySelector('#mode').addEventListener('click', (ev) => {
    const button = ev.target.closest('button');
    if (!button) return;
    state.mode = button.dataset.mode;
    paintMode();
    draw();
  });
  num.addEventListener('input', () => {
    if (num.value.trim() === '') return;
    setW(Number(num.value), 'num');
  });
  num.addEventListener('blur', () => {
    if (num.value.trim() !== '') return;
    if (num.validity?.badInput) {
      num.setAttribute('aria-invalid', 'true');
      err.textContent = `请输入 0–${CEM} 的数字`;
      return;
    }
    rangeMsg = '';
    num.value = showW(state.w);
    num.removeAttribute('aria-invalid');
    err.textContent = '';
  });
  slider.addEventListener('input', () => setW(Number(slider.value), 'slider'));
  tempInput.addEventListener('input', () => setT(Number(tempInput.value), false));
  const off = onTheme(draw);
  const fontObserver = new ResizeObserver(() => {
    const box = svg.getBoundingClientRect();
    const next = `${Math.round(box.width)}x${Math.round(box.height)}`;
    if (next === fontKey) return;
    fontKey = next;
    draw();
  });
  fontObserver.observe(svg);
  paintMode();
  draw();

  return {
    destroy() {
      off();
      fontObserver.disconnect();
    },
    capture() {
      return svg;
    },
  };
}
