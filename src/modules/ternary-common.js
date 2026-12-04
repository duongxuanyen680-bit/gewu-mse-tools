// 三元相图模块的公共部分：配色与描边取色、成分到图面坐标、平面图标注避让、三维视图、截面填充缓存，以及给测试用的格式化函数。
// ternary.js（侧栏与接线）、各画面文件都从这里取，这里不引用它们。
import * as THREE from 'three';
import {
  coolStages,
  legendTitle,
  regionAt,
  sectionCell,
  toXY,
  fromXY,
  contains,
  ternaryFill,
  featureMarks,
  SPACE_BOTTOM_ANCHOR,
  segmentHitsBox,
  labelSites,
  pickClearSite,
  captionPixelWidth,

  TERNARY_GRID,
  weightsFromPercent,
} from '../core/ternary.js';
import { createView } from '../scene.js';
import { cssVar, themeNow } from '../theme.js';
import { svgEl as el } from '../svg.js';
import { parseColor } from '../core/color.js';

// 匀晶只有 α、L+α、L。全站 L+α 的青绿和 α 太近，这个模型里 L+α 换成浅黄绿。
const ISO_FILL = { 'L+α': '#b8d67a' };

export function paintOf(name, modelId) {
  if (modelId === 'isomorph' && ISO_FILL[name]) return ISO_FILL[name];
  return ternaryFill(name);
}

export function gridInk() {
  return TERNARY_GRID[themeNow()] || TERNARY_GRID.light;
}

export function inkColor() {
  return cssVar('--ink');
}

// 角标：A 青绿、B 橙、C 紫。收敛到主色板语义标记色。
export function cornerInk(label) {
  if (label === 'A') return cssVar('--plane');
  if (label === 'B') return cssVar('--octa');
  return cssVar('--tetra');
}

export function featureInk() {
  return cssVar('--ink-soft');
}

// 立体图温度轴就是 A 竖棱（0→1）：每 0.1 一道短刻度，低温、特殊温度和顶端加长；刻度朝棱柱外（−x）伸，标签挨在刻度外端。
export function tempAxisLayout(marks) {
  const [x, y] = toXY([1, 0, 0]);
  const tick = (z, len) => ({ a: [x, y, z], b: [x - len, y, z] });
  const ticks = [];
  for (let i = 0; i <= 10; i += 1) ticks.push(tick(i / 10, i % 10 ? 0.02 : 0.045));
  const lx = x - 0.09;
  const labels = [{ text: '低温', x: lx - 0.02, y, z: 0, role: 'low' }];
  if (marks.specialLabel) {
    ticks.push(tick(marks.special, 0.045));
    labels.push({ text: marks.specialLabel, x: lx, y, z: marks.special, role: 'special' });
  }
  labels.push({ text: 'T', x: lx, y, z: 1, role: 'title' });
  return { line: [[x, y, 0], [x, y, 1]], ticks, labels };
}

export function directionColor() {
  return cssVar('--direction');
}

export function markInk() {
  return cssVar('--center');
}

export function xyOf(w, scale, origin) {
  const [x, y] = toXY(w);
  return [origin[0] + x * scale, origin[1] - y * scale];
}

// 侧栏选截面的小三角形，viewBox 240×218。朝向和投影一样。
export const PICK = { scale: 200, origin: [20, 192] };

// 四相字母：字色 #c54c52，字号 17。
// 红点半径约 3.4。
export const TAG_INK = '#c54c52';
const TAG_FONT = 17;
const TAG_DOT = 3.4;

export function drawPhaseTags(svg, row, scale, origin) {
  if (!row?.polygon || row.polygon.length < 3) return;
  const poly = row.polygon;
  if (row.vertexLabels && row.vertexLabels.length === poly.length) {
    const c = [0, 0, 0];
    for (const p of poly) for (let k = 0; k < 3; k += 1) c[k] += p[k];
    c[0] /= poly.length;
    c[1] /= poly.length;
    c[2] /= poly.length;
    row.vertexLabels.forEach((tag, i) => {
      const [x, y] = toXY(poly[i]);
      const [cx, cy] = toXY(c);
      const len = Math.hypot(cx - x, cy - y) || 1;
      const ux = (cx - x) / len;
      const uy = (cy - y) / len;
      if (Math.max(...poly[i]) > 0.98) return;
      const dot = fromXY(x + ux * (8 / scale), y + uy * (8 / scale));
      if (contains(dot, poly)) {
        const [dx, dy] = xyOf(dot, scale, origin);
        svg.appendChild(el('circle', { cx: dx, cy: dy, r: TAG_DOT, fill: TAG_INK }));
      }
      const at = fromXY(x + ux * (22 / scale), y + uy * (22 / scale));
      if (!contains(at, poly)) return;
      const [sx, sy] = xyOf(at, scale, origin);
      svg.appendChild(el('text', {
        x: sx, y: sy, 'text-anchor': 'middle', 'dominant-baseline': 'middle',
        'font-size': TAG_FONT, fill: TAG_INK,
      }, tag));
    });
  }
  const mark = row.interiorLabel;
  const interior = mark?.text === 'L' && !mark.point ? { text: 'E (L)', point: cOf(poly) } : mark;
  if (interior?.point && contains(interior.point, poly)) {
    const [sx, sy] = xyOf(interior.point, scale, origin);
    svg.appendChild(el('circle', { cx: sx, cy: sy, r: TAG_DOT, fill: TAG_INK }));
    // limited 在 TE 上居中标 E (L) 先向下避开 E 点；其它情况先试左右平移以离开竖直 c–p 连线。
    const shifts = interior.text === 'E (L)'
      ? [[0, 18], [28, 0], [-28, 0], [0, -18], [22, -14]]
      : [[28, 0], [-28, 0], [0, -18], [22, -14]];
    let dx = 28;
    let dy = 0;
    for (const [ox, oy] of shifts) {
      const w = fromXY((sx + ox - origin[0]) / scale, (origin[1] - (sy + oy)) / scale);
      if (contains(w, poly)) {
        dx = ox;
        dy = oy;
        break;
      }
    }
    svg.appendChild(el('text', {
      x: sx + dx, y: sy + dy, 'text-anchor': 'middle', 'dominant-baseline': 'middle',
      'font-size': TAG_FONT, fill: TAG_INK,
    }, interior.text));
  }
}

export function spaceMeta(name) {
  const phases = String(name).split(/→|\+/).filter(Boolean);
  const phase = legendTitle(name);
  let kind = '单相区';
  let freedom = 3;
  if (String(name).includes('→') || phases.length >= 4) {
    kind = '四相不变平衡面';
    freedom = 0;
  } else if (phases.length === 3) {
    kind = '三相平衡区';
    freedom = 1;
  } else if (phases.length === 2) {
    kind = '两相区';
    freedom = 2;
  }
  return { title: legendTitle(name), kind, phase, freedom };
}

export function paintColor(name, modelId, selected) {
  const color = new THREE.Color(paintOf(name, modelId));
  if (selected) color.lerp(new THREE.Color('#ffffff'), 0.18);
  return color;
}

// 平面图上的标注避让：记下已占的字框，新标注挑第一个不出界、不相压的位置。
export function labelBoard() {
  const taken = [];
  const boxOf = (cx, cy, wText, anchor) => {
    const x0 = anchor === 'start' ? cx : anchor === 'end' ? cx - wText : cx - wText / 2;
    return { x0: x0 - 3, x1: x0 + wText + 3, y0: cy - 9, y1: cy + 9 };
  };
  const free = (box) => !taken.some((b) => !(box.x1 < b.x0 || box.x0 > b.x1 || box.y1 < b.y0 || box.y0 > b.y1));
  const fits = (box, [left, right, top, bottom]) => box.x0 >= left && box.x1 <= right && box.y0 >= top && box.y1 <= bottom && free(box);
  return {
    boxOf,
    free,
    fits,
    reserve(box) {
      taken.push(box);
    },
    // candidates 是 [dx, dy, anchor]。都放不下时用第一个。返回 [x, y, anchor]，并占下这个位置。
    pick(px, py, wText, candidates, bounds) {
      const chosen = candidates.find((c) => fits(boxOf(px + c[0], py + c[1], wText, c[2]), bounds)) || candidates[0];
      const spot = [px + chosen[0], py + chosen[1], chosen[2]];
      taken.push(boxOf(spot[0], spot[1], wText, spot[2]));
      return spot;
    },
  };
}

// 正交相机。温度轴与 AB 边长之比 2.35 : 2.44。
// 视线从 C 侧看过来，目标在成分三角形重心、高度 0.5。取景框住三角柱的几个锚点。
export function createTernaryView(container) {
  const [tx, ty] = toXY([1 / 3, 1 / 3, 1 / 3]);
  const look = [tx, ty, 0.5];
  const home = [look[0] + 0.7 / 2.44, look[1] - 7 / 2.44, look[2] + (4.5 - 1.16) / 2.35];
  return createView(container, {
    label: '三元相图三维空间模型',
    projection: 'ortho',
    near: -8,
    far: 40,
    target: look,
    position: home,
    frame: frameTernary,
    background: '--stage-cool',
    exposure: { light: 1.04, dark: 1.16 },
    lights: ternaryLights(),
  });
}

// 三盏灯的强度。光太强会把青色饱和度抬得过高。
function ternaryLights() {
  const hemi = new THREE.HemisphereLight(0xffffff, 0xb8c5cb, 1.55);
  const key = new THREE.DirectionalLight(0xffffff, 2.05);
  key.position.set(4.2, -5.2, 6.2);
  const fill = new THREE.DirectionalLight(0xdff3ee, 0.72);
  fill.position.set(-4.5, 2.6, 3.3);
  return [hemi, key, fill];
}

function frameTernary(camera, w, h) {
  const aspect = w / Math.max(h, 1);
  camera.updateMatrixWorld(true);
  const inv = camera.matrixWorldInverse;
  const tri = Math.sqrt(3) / 2;
  const anchors = [
    [-0.3, tri + 0.1, 0],
    [-0.3, tri, 1.14],
    [1.2, tri + 0.1, 0],
    [1.2, tri, 1.1],
    [0.5, SPACE_BOTTOM_ANCHOR, 0],
    [0, tri, 1.1],
    [1, tri, 1.1],
    [0.5, 0, 0],
  ];
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  const v = new THREE.Vector3();
  for (const p of anchors) {
    v.set(p[0], p[1], p[2]).applyMatrix4(inv);
    minX = Math.min(minX, v.x);
    maxX = Math.max(maxX, v.x);
    minY = Math.min(minY, v.y);
    maxY = Math.max(maxY, v.y);
  }
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const pad = 1.08;
  let halfH = ((maxY - minY) / 2) * pad;
  let halfW = ((maxX - minX) / 2) * pad;
  if (halfW / Math.max(halfH, 1e-6) < aspect) halfW = halfH * aspect;
  else halfH = halfW / aspect;
  camera.left = cx - halfW;
  camera.right = cx + halfW;
  camera.top = cy + halfH;
  camera.bottom = cy - halfH;
  camera.updateProjectionMatrix();
}

export function clearPlaneLabel(poly, x, y, z, text, model, camera, viewW, viewH) {
  const world = 0.18 / 2.44;
  const width = captionPixelWidth(text);
  const perPx = (camera.top - camera.bottom) / viewH;
  const hw = (world * width / 90) / 2 / perPx;
  const hh = world / 2 / perPx;
  const planeZ = z - 0.05;
  const screen = (px, py, pz) => {
    const v = new THREE.Vector3(px, py, pz).project(camera);
    return { x: (v.x * 0.5 + 0.5) * viewW, y: (-v.y * 0.5 + 0.5) * viewH };
  };
  const segments = [];
  const pushSeg = (p, q) => {
    const [x1, y1] = toXY(p);
    const [x2, y2] = toXY(q);
    segments.push([screen(x1, y1, planeZ), screen(x2, y2, planeZ)]);
  };
  for (let i = 0; i < poly.length; i += 1) pushSeg(poly[i], poly[(i + 1) % poly.length]);
  if (poly.length === 4) {
    pushSeg(poly[0], poly[2]);
    pushSeg(poly[1], poly[3]);
  }
  const dots = [];
  for (const point of featureMarks(model)?.points || []) {
    const [px, py] = toXY(point.w);
    dots.push(screen(px, py, point.t));
  }
  const site = pickClearSite(labelSites(), (item) => {
    const center = screen(x + item.dx, y + item.dy, z);
    const box = { x0: center.x - hw, y0: center.y - hh, x1: center.x + hw, y1: center.y + hh };
    if (segments.some(([a, b]) => segmentHitsBox(a, b, box))) return true;
    return dots.some((dot) => dot.x >= box.x0 && dot.x <= box.x1 && dot.y >= box.y0 && dot.y <= box.y1);
  });
  return site ? [x + site.dx, y + site.dy] : [x, y];
}

export function cOf(poly) {
  const c = [0, 0, 0];
  for (const p of poly) for (let k = 0; k < 3; k += 1) c[k] += p[k];
  return c.map((v) => v / poly.length);
}

export function compArea(poly) {
  let area = 0;
  for (let i = 0; i < poly.length; i += 1) {
    const [x1, y1] = toXY(poly[i]);
    const [x2, y2] = toXY(poly[(i + 1) % poly.length]);
    area += x1 * y2 - x2 * y1;
  }
  return Math.abs(area) / 2;
}

export function ringCentroid(ring) {
  const s = ring.reduce((a, p) => [a[0] + p[0], a[1] + p[1], a[2] + p[2]], [0, 0, 0]);
  return s.map((v) => v / ring.length);
}

// 最大余额法取整：先取整数部分，差的几个百分点给小数部分最大的几项，三项之和恒为 100。
export function wholePercents(w) {
  const raw = w.map((v) => Math.max(0, v) * 100);
  const out = raw.map(Math.floor);
  const left = 100 - out.reduce((sum, v) => sum + v, 0);
  const order = raw.map((_, i) => i).sort((i, j) => (raw[j] - out[j]) - (raw[i] - out[i]));
  for (let k = 0; k < left && k < order.length; k += 1) out[order[k]] += 1;
  return out;
}

// A/B/C 百分数，和侧栏输入框同一顺序。
export function percentText(w) {
  return wholePercents(w).join('/');
}

export function formatCoolingSpan(t0, t1) {
  return `${Number(t0).toFixed(3)}→${Number(t1).toFixed(3)}`;
}

export function sectionProblems(p1, p2) {
  const ends = [];
  const messages = [];
  const check = (name, triple) => {
    if (!Array.isArray(triple) || triple.length !== 3 || triple.some((n) => !Number.isFinite(Number(n)))) {
      ends.push(name);
      messages.push(`${name} 要填数字`);
      return false;
    }
    const nums = triple.map(Number);
    if (Math.abs(nums[0] + nums[1] + nums[2] - 100) > 1e-6) {
      ends.push(name);
      messages.push(`${name} 三项之和要等于 100`);
      return false;
    }
    return true;
  };
  const ok1 = check('P1', p1);
  const ok2 = check('P2', p2);
  if (ok1 && ok2) {
    const a = p1.map((n) => Number(n) / 100);
    const b = p2.map((n) => Number(n) / 100);
    if (Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 0.02) {
      return { message: '两端不能是同一个点', ends: ['P1', 'P2'] };
    }
  }
  return { message: messages[0] || '', ends };
}

export function bindCompositionFields(side, apply, delay = 150) {
  let timer = 0;
  const numbers = (nodes) => nodes.map((node) => Number(node.value));
  const triple = (end) => numbers([...side.querySelectorAll(`[data-end="${end}"]`)]
    .sort((a, b) => Number(a.dataset.i) - Number(b.dataset.i)));
  const run = (target) => {
    if (!target) return;
    if (target.id === 'aa' || target.id === 'ab' || target.id === 'ac') {
      apply('alloy', numbers(['#aa', '#ab', '#ac'].map((id) => side.querySelector(id))));
    }
    if (target.dataset?.end) apply('section', [triple('p1'), triple('p2')]);
  };
  side.addEventListener('change', (event) => {
    window.clearTimeout(timer);
    run(event.target);
  });
  side.addEventListener('input', (event) => {
    const target = event.target;
    if (!(target.id === 'aa' || target.id === 'ab' || target.id === 'ac' || target.dataset?.end)) return;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => run(target), delay);
  });
}

const verticalFillCache = new Map();
const projPrimaryCache = new Map();

export function invalidateUiCaches() {
  verticalFillCache.clear();
  projPrimaryCache.clear();
}

export function verticalFillUrl(model, p1, p2, theme, tLo, tHi, wPx, hPx) {
  const key = `${model.key}:${theme}:${p1.map((v) => v.toFixed(4)).join(',')}:${p2.map((v) => v.toFixed(4)).join(',')}:${tLo.toFixed(4)}:${tHi.toFixed(4)}:${wPx}x${hPx}`;
  if (verticalFillCache.has(key)) {
    const hit = verticalFillCache.get(key);
    verticalFillCache.delete(key);
    verticalFillCache.set(key, hit);
    return hit;
  }
  const canvas = document.createElement('canvas');
  canvas.width = wPx;
  canvas.height = hPx;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const dark = theme === 'dark';
  const fallbackStage = dark ? [17, 22, 29] : [251, 252, 253];
  const bgRgb = parseColor(cssVar('--stage-cool')) ?? fallbackStage;
  const alpha = dark ? 0.34 : 0.38;
  const colorCache = new Map();
  const rgbFor = (name) => {
    if (!name || name === '无') return bgRgb;
    if (colorCache.has(name)) return colorCache.get(name);
    const fg = parseColor(paintOf(name, model.id)) ?? bgRgb;
    const out = fg.map((v, i) => Math.round(bgRgb[i] * (1 - alpha) + v * alpha));
    colorCache.set(name, out);
    return out;
  };

  const nx = Math.min(wPx, 115);
  const ny = Math.min(hPx, 125);
  const grid = new Array((nx + 1) * (ny + 1));
  for (let iy = 0; iy <= ny; iy += 1) {
    const T = tHi - (iy / ny) * (tHi - tLo);
    for (let ix = 0; ix <= nx; ix += 1) {
      grid[iy * (nx + 1) + ix] = sectionCell(model, p1, p2, ix / nx, T).name;
    }
  }

  const img = ctx.createImageData(wPx, hPx);
  const data = img.data;
  const putPx = (px, py, rgb) => {
    const idx = (py * wPx + px) * 4;
    data[idx] = rgb[0];
    data[idx + 1] = rgb[1];
    data[idx + 2] = rgb[2];
    data[idx + 3] = 255;
  };

  for (let iy = 0; iy < ny; iy += 1) {
    const x0Start = Math.floor((0 / nx) * wPx);
    const py0 = Math.floor((iy / ny) * hPx);
    const py1 = Math.min(hPx, Math.floor(((iy + 1) / ny) * hPx));
    void x0Start;
    for (let ix = 0; ix < nx; ix += 1) {
      const px0 = Math.floor((ix / nx) * wPx);
      const px1 = Math.min(wPx, Math.floor(((ix + 1) / nx) * wPx));
      const c00 = grid[iy * (nx + 1) + ix];
      const c10 = grid[iy * (nx + 1) + ix + 1];
      const c01 = grid[(iy + 1) * (nx + 1) + ix];
      const c11 = grid[(iy + 1) * (nx + 1) + ix + 1];
      if (c00 === c10 && c00 === c01 && c00 === c11) {
        const rgb = rgbFor(c00);
        for (let py = py0; py < py1; py += 1) {
          for (let px = px0; px < px1; px += 1) putPx(px, py, rgb);
        }
      } else {
        for (let py = py0; py < py1; py += 1) {
          const T = tHi - ((py + 0.5) / hPx) * (tHi - tLo);
          for (let px = px0; px < px1; px += 1) {
            const s = (px + 0.5) / wPx;
            const hit = sectionCell(model, p1, p2, s, T).name;
            putPx(px, py, rgbFor(hit));
          }
        }
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  const url = canvas.toDataURL();
  if (verticalFillCache.size >= 24) {
    verticalFillCache.delete(verticalFillCache.keys().next().value);
  }
  verticalFillCache.set(key, url);
  return url;
}

export function primaryCandidates(model) {
  if (model.id === 'isomorph') return new Map();
  if (projPrimaryCache.has(model.key)) return projPrimaryCache.get(model.key);
  const byPhase = new Map();
  const temps = [];
  for (let t = 0.96; t >= 0.10; t -= 0.03) temps.push(Number(t.toFixed(2)));
  const n = 16;
  for (let i = 1; i < n; i += 1) {
    for (let j = 1; j < n - i; j += 1) {
      const k = n - i - j;
      if (k < 1) continue;
      const w = [i / n, j / n, k / n];
      let firstSolid = null;
      for (const T of temps) {
        const hit = regionAt(model, w, T);
        if (!hit || hit.name === 'L') continue;
        firstSolid = hit.name;
        break;
      }
      if (!firstSolid || !/^L\+[αβγ]$/.test(firstSolid)) continue;
      const solid = firstSolid.slice(2);
      if (!byPhase.has(solid)) byPhase.set(solid, []);
      byPhase.get(solid).push(w);
    }
  }
  const verified = new Map();
  for (const [solid, pts] of byPhase.entries()) {
    const kept = [];
    for (const w of pts) {
      const stages = coolStages(model, w);
      const firstAfterL = stages.find((st) => st.name !== 'L');
      if (firstAfterL && firstAfterL.name === `L+${solid}`) kept.push(w);
    }
    if (kept.length) verified.set(solid, kept);
  }
  projPrimaryCache.set(model.key, verified);
  return verified;
}

export function relaxGrid(z, n) {
  const nbrs = [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1], [-1, 1], [1, -1]];
  let cur = z.map((row) => row.slice());
  const nextOf = () => cur.map((row) => row.slice());
  for (let pass = 0; pass < 2; pass += 1) {
    const next = nextOf();
    for (let i = 0; i <= n; i += 1) {
      for (let j = 0; j <= n - i; j += 1) {
        const around = [];
        for (const [di, dj] of nbrs) {
          const v = cur[i + di]?.[j + dj];
          if (v != null && (di || dj)) around.push(v);
        }
        if (around.length < 3) continue;
        around.sort((a, b) => a - b);
        const mid = around[around.length >> 1];
        if (Math.abs(cur[i][j] - mid) > 0.05) next[i][j] = mid;
      }
    }
    cur = next;
  }
  for (let pass = 0; pass < 8; pass += 1) {
    const next = nextOf();
    for (let i = 0; i <= n; i += 1) {
      for (let j = 0; j <= n - i; j += 1) {
        let sum = 0;
        let count = 0;
        for (const [di, dj] of nbrs) {
          const v = cur[i + di]?.[j + dj];
          if (v != null) {
            sum += v;
            count += 1;
          }
        }
        next[i][j] = cur[i][j] * 0.35 + (sum / count) * 0.65;
      }
    }
    cur = next;
  }
  const wide = [[-2, 0], [2, 0], [0, -2], [0, 2], [-2, 1], [2, -1], [-1, 2], [1, -2], [-1, -1], [1, 1]];
  for (let pass = 0; pass < 4; pass += 1) {
    const next = nextOf();
    for (let i = 0; i <= n; i += 1) {
      for (let j = 0; j <= n - i; j += 1) {
        let sum = 0;
        let count = 0;
        for (const [di, dj] of nbrs.concat(wide)) {
          if (!di && !dj) continue;
          const v = cur[i + di]?.[j + dj];
          if (v != null) {
            sum += v;
            count += 1;
          }
        }
        if (!count) continue;
        next[i][j] = cur[i][j] * 0.5 + (sum / count) * 0.5;
      }
    }
    cur = next;
  }
  return cur;
}

export function xyzOn(grid, n, i, j) {
  const w = [i / n, j / n, (n - i - j) / n];
  const [x, y] = toXY(w);
  return [x, y, grid[i][j]];
}

// 垂直截面两端的成分。输入框里三项之和不是 100 时返回 null，侧栏另有提示；调用方按 null 跳过，不用各自 try。
export function ends(state) {
  try {
    return {
      p1: weightsFromPercent(...state.p1),
      p2: weightsFromPercent(...state.p2),
    };
  } catch {
    return null;
  }
}

export function polyPath(points, scale, origin, closed = true) {
  return points.map((w, i) => {
    const [x, y] = xyOf(w, scale, origin);
    return `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
  }).join(' ') + (closed ? 'Z' : '');
}

export function regionD(row, scale, origin) {
  return polyPath(row.polygon, scale, origin);
}

export function alloyW(state) {
  try {
    return weightsFromPercent(...state.alloy);
  } catch {
    return null;
  }
}

// 侧栏选中的模型，带着用户调过的温度。各模型的温度分别留在 state.models 里，换模型再换回来不丢。
export function currentModel(state) {
  return state.models[state.id];
}
