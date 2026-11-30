import * as THREE from 'three';
import {
  MODELS,
  amounts,
  coolStages,
  horizontal,
  phaseVolumes,
  volumeTemperatureSpan,
  formatVolumeTemperature,
  legendTitle,
  modelById,
  regionAt,
  sectionCell,
  toXY,
  fromXY,
  contains,
  isothermCaptions,
  liquidArcs,
  liquidFanTies,
  limitedSolidusRidges,
  getModelTemps,
  getModelTempBounds,
  setModelTemps,
  resetModelTemps,
  isDefaultTemps,
  sectionPreset,
  snapPercent,
  weightsFromPercent,
  ternaryFill,
  compositionGrid,
  verticalPlaneColor,
  verticalPlaneLines,
  sectionLabels,
  verticalSection,
  verticalLegend,
  sectionLineStyle,
  pickLegendLine,
  legendNamesFor,
  spaceSelection,
  spaceFrameLines,
  featureMarks,
  SPACE_BOTTOM_ANCHOR,
  segmentHitsBox,
  labelSites,
  pickClearSite,
  captionPixelWidth,

  TERNARY_PAINT,
  TERNARY_GRID,
} from '../core/ternary.js';
import { isoButterfly, isoLiquidus, isoPath, isoSolidus, isoTies } from '../core/ternary-iso.js';
import { svgArrowHead } from '../core/arrow.js';
import { lineGeom, meshArrow } from '../scene.js';
import { stageTools, tool } from '../ui.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { cssVar, onTheme, themeNow } from '../theme.js';

const NS = 'http://www.w3.org/2000/svg';

// 匀晶只有 α、L+α、L。全站 L+α 的青绿和 α 太近，这个模型里 L+α 换成浅黄绿。
const ISO_FILL = { 'L+α': '#b8d67a' };
let paintModel = null;

function paintOf(name) {
  if (paintModel === 'isomorph' && ISO_FILL[name]) return ISO_FILL[name];
  return ternaryFill(name);
}

function gridInk() {
  return TERNARY_GRID[themeNow()] || TERNARY_GRID.light;
}

function inkColor() {
  return cssVar('--ink') || '#141a21';
}

// 原站角标：A 青绿、B 橙、C 紫。收敛到主色板语义标记色。
function cornerInk(label) {
  if (label === 'A') return cssVar('--plane') || '#0e7466';
  if (label === 'B') return cssVar('--octa') || '#b8532c';
  return cssVar('--tetra') || '#7c5ac5';
}

function featureInk() {
  return cssVar('--ink-soft') || (themeNow() === 'dark' ? '#d7e3ed' : '#141a21');
}

function directionColor() {
  return cssVar('--direction') || '#b8532c';
}

function markInk() {
  return cssVar('--center') || TAG_INK;
}

function el(name, attrs, text) {
  const node = document.createElementNS(NS, name);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  if (text) node.textContent = text;
  return node;
}

function xyOf(w, scale, origin) {
  const [x, y] = toXY(w);
  return [origin[0] + x * scale, origin[1] - y * scale];
}

// 侧栏选截面的小三角形，viewBox 240×218。朝向和投影一样。
const PICK = { scale: 200, origin: [20, 192] };

// 原站四相字母：字色 #c54c52。c (γ) 在 586px 宽的三角形上高约 22px，对应这里字号 17。
// 红点取 makePoint 半径 0.018、AB 边长 2.44，半径约 3.4。
const TAG_INK = '#c54c52';
const TAG_FONT = 17;
const TAG_DOT = 3.4;

function drawPhaseTags(svg, row, scale, origin) {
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

function spaceMeta(name) {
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

function paintColor(name, selected) {
  const color = new THREE.Color(paintOf(name));
  if (selected) color.lerp(new THREE.Color('#ffffff'), 0.18);
  return color;
}

// 原站教材图是正交相机。AB 边长 2.44、温度轴 ×2.35，这里边长是 1，按这个比例收。
// 不改 scene.js。视线从 C 侧看过来，目标在成分三角形重心、高度 0.5。
function createTernaryView(container) {
  const canvas = document.createElement('canvas');
  canvas.className = 'view-canvas';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', '三元相图三维空间模型');
  container.appendChild(canvas);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: true });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const scene = new THREE.Scene();
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  // matterviz 的 0.9 / 0.8 / 0.375 把青色饱和度抬到 0.73，比原站 0.41 暗。校准到原站这三盏。
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb8c5cb, 1.55));
  const key = new THREE.DirectionalLight(0xffffff, 2.05);
  key.position.set(4.2, -5.2, 6.2);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xdff3ee, 0.72);
  fill.position.set(-4.5, 2.6, 3.3);
  scene.add(fill);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -8, 40);
  camera.up.set(0, 0, 1);
  const [tx, ty] = toXY([1 / 3, 1 / 3, 1 / 3]);
  const look = new THREE.Vector3(tx, ty, 0.5);
  const home = look.clone().add(new THREE.Vector3(0.7 / 2.44, -7 / 2.44, (4.5 - 1.16) / 2.35));
  camera.position.copy(home);
  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(look);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.update();
  const fit = (w, h) => {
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
  };
  let alive = true;
  let raf = 0;
  let coast = 0;
  let painting = false;
  const paint = () => {
    if (painting) return;
    painting = true;
    renderer.toneMappingExposure = themeNow() === 'dark' ? 1.16 : 1.04;
    scene.background = new THREE.Color(cssVar('--stage-cool') || '#fbfcfd');
    const moving = controls.update();
    renderer.render(scene, camera);
    painting = false;
    if (moving) coast = Math.max(coast, 1);
  };
  const loop = () => {
    raf = 0;
    if (!alive) return;
    paint();
    if (coast > 0) {
      coast -= 1;
      raf = requestAnimationFrame(loop);
    }
  };
  const kick = (frames = 0) => {
    coast = Math.max(coast, frames);
    if (!raf && alive) raf = requestAnimationFrame(loop);
  };
  controls.addEventListener('start', () => kick(8));
  controls.addEventListener('change', () => {
    if (!painting) kick(1);
  });
  controls.addEventListener('end', () => kick(1));
  const resize = () => {
    const w = container.clientWidth || 1;
    const h = container.clientHeight || 1;
    renderer.setSize(w, h, false);
    fit(w, h);
    paint();
    if (coast > 0) kick(0);
  };
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  resize();
  return {
    scene,
    camera,
    controls,
    renderer,
    paint,
    kick,
    setLabel(text) {
      canvas.setAttribute('aria-label', text);
    },
    reset() {
      camera.position.copy(home);
      controls.target.copy(look);
      controls.update();
      // 取景跟相机朝向走。只复位位置会留下上一视角的正交窗口。
      fit(container.clientWidth || 1, container.clientHeight || 1);
      paint();
    },
    capture(scale = 2) {
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 600;
      const pr = renderer.getPixelRatio();
      renderer.setPixelRatio(1);
      renderer.setSize(Math.round(w * scale), Math.round(h * scale), false);
      fit(w, h);
      paint();
      const out = document.createElement('canvas');
      out.width = renderer.domElement.width;
      out.height = renderer.domElement.height;
      out.getContext('2d').drawImage(renderer.domElement, 0, 0);
      renderer.setPixelRatio(pr);
      resize();
      return out;
    },
    dispose() {
      alive = false;
      if (raf) cancelAnimationFrame(raf);
      observer.disconnect();
      controls.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}

function clearPlaneLabel(poly, x, y, z, text, model, camera, viewW, viewH) {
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

function cOf(poly) {
  const c = [0, 0, 0];
  for (const p of poly) for (let k = 0; k < 3; k += 1) c[k] += p[k];
  return c.map((v) => v / poly.length);
}

function compArea(poly) {
  let area = 0;
  for (let i = 0; i < poly.length; i += 1) {
    const [x1, y1] = toXY(poly[i]);
    const [x2, y2] = toXY(poly[(i + 1) % poly.length]);
    area += x1 * y2 - x2 * y1;
  }
  return Math.abs(area) / 2;
}

function ringCentroid(ring) {
  const s = ring.reduce((a, p) => [a[0] + p[0], a[1] + p[1], a[2] + p[2]], [0, 0, 0]);
  return s.map((v) => v / ring.length);
}

// 最大余额法取整：先取整数部分，差的几个百分点给小数部分最大的几项，三项之和恒为 100。
function wholePercents(w) {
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

function invalidateUiCaches() {
  verticalFillCache.clear();
  projPrimaryCache.clear();
}

function hexToBytes(hex, fallback) {
  const m = /^#([0-9a-f]{6})$/i.exec(String(hex || '').trim());
  if (m) return [0, 1, 2].map((i) => parseInt(m[1].slice(i * 2, i * 2 + 2), 16));
  const rgb = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(String(hex || ''));
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  return fallback;
}

function verticalFillUrl(model, p1, p2, theme, tLo, tHi, wPx, hPx) {
  const key = `${model.id}:${theme}:${p1.map((v) => v.toFixed(4)).join(',')}:${p2.map((v) => v.toFixed(4)).join(',')}:${tLo.toFixed(4)}:${tHi.toFixed(4)}:${wPx}x${hPx}`;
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
  const bgRgb = hexToBytes(cssVar('--stage-cool'), fallbackStage);
  const alpha = dark ? 0.34 : 0.38;
  const colorCache = new Map();
  const rgbFor = (name) => {
    if (!name || name === '无') return bgRgb;
    if (colorCache.has(name)) return colorCache.get(name);
    const fg = hexToBytes(paintOf(name), bgRgb);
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

function primaryCandidates(model) {
  if (model.id === 'isomorph') return new Map();
  if (projPrimaryCache.has(model.id)) return projPrimaryCache.get(model.id);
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
  projPrimaryCache.set(model.id, verified);
  return verified;
}

export async function mount(stage, side) {
  const view = createTernaryView(stage);
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'stage-svg');
  svg.setAttribute('viewBox', '0 0 640 640');
  svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', '三元相图二维视图');
  stage.appendChild(svg);
  svg.toggleAttribute('hidden', true);
  const badge = document.createElement('div');
  badge.className = 'plate';
  badge.innerHTML = '<strong id="tern-plate-title"></strong><span id="tern-plate-meta"></span>';
  const legend = document.createElement('div');
  legend.id = 'phase-legend';
  legend.className = 'legend stage-legend wide';
  const tools = stageTools(tool('home', '复位视角', 'reset'));
  const dragHud = document.createElement('div');
  dragHud.id = 'drag-hud';
  dragHud.className = 'drag-hud';
  dragHud.hidden = true;
  stage.append(badge, legend, tools, dragHud);
  let root = null;
  const state = {
    id: 'insoluble',
    mode: 'space',
    T: 0.75,
    cut: false,
    vcut: false,
    selected: null,
    solo: false,
    exploded: false,
    alloy: [70, 20, 10],
    alloyCustom: false,
    p1: [100, 0, 0],
    p2: [0, 100, 0],
    preset: null,
    presetValue: { fix: 10, apex: 50 },
    vertPick: null,
    error: '',
    isoAnim: { playing: false, full: false, raf: 0, lastTs: 0 },
    dragHandles: [],
    activeDrag: null,
    hoveredKey: null,
    dragHalo: null,
    isoDynGroup: null,
  };
  let vertPlot = null;

  side.innerHTML = `
    <h2>三元相图</h2>
    <section>
      <label class="sec-title" for="model">模型</label>
      <select id="model"></select>
    </section>
    <div class="seg cols-4" id="modes" role="group" aria-label="视图模式">
      <button type="button" data-view="space" aria-pressed="true">立体</button>
      <button type="button" data-view="iso" aria-pressed="false">等温截面</button>
      <button type="button" data-view="vert" aria-pressed="false">垂直截面</button>
      <button type="button" data-view="proj" aria-pressed="false">投影</button>
    </div>
    <section id="vpick" hidden>
      <div class="sec-title">垂直截面的两端 P1 → P2</div>
      <svg id="vtri" class="tri-pick" viewBox="0 0 240 218" role="img" aria-label="成分三角形，拖动 P1、P2 选垂直截面"></svg>
      <div class="seg small cols-3" id="vpresets" role="group" aria-label="垂直截面预设">
        <button type="button" data-kind="fix" data-axis="0" aria-pressed="false">定 A</button>
        <button type="button" id="fixedb" data-kind="fix" data-axis="1" aria-pressed="false">定 B</button>
        <button type="button" data-kind="fix" data-axis="2" aria-pressed="false">定 C</button>
        <button type="button" data-kind="apex" data-axis="0" aria-pressed="false">过 A</button>
        <button type="button" data-kind="apex" data-axis="1" aria-pressed="false">过 B</button>
        <button type="button" data-kind="apex" data-axis="2" aria-pressed="false">过 C</button>
      </div>
      <div id="vslide-box" hidden>
        <div class="field-head">
          <label class="sec-title" for="vslide" id="vslide-name"></label>
          <output id="vslide-out"></output>
        </div>
        <input id="vslide" type="range" min="0" max="90" step="1" />
      </div>
      <div class="vec-row tri">P1
        <span class="nums">
          <input data-end="p1" data-i="0" type="number" min="0" max="100" value="100" aria-label="P1 的 A" />
          <input data-end="p1" data-i="1" type="number" min="0" max="100" value="0" aria-label="P1 的 B" />
          <input data-end="p1" data-i="2" type="number" min="0" max="100" value="0" aria-label="P1 的 C" />
        </span>
      </div>
      <div class="vec-row tri">P2
        <span class="nums">
          <input data-end="p2" data-i="0" type="number" min="0" max="100" value="0" aria-label="P2 的 A" />
          <input data-end="p2" data-i="1" type="number" min="0" max="100" value="100" aria-label="P2 的 B" />
          <input data-end="p2" data-i="2" type="number" min="0" max="100" value="0" aria-label="P2 的 C" />
        </span>
      </div>
    </section>
    <p class="hint" id="status"></p>
    <section class="readout" aria-live="polite">
      <div class="stat" id="stats"></div>
    </section>
    <p class="prose" id="blurb"></p>
    <section id="temp-box">
      <div class="field-head">
        <label class="sec-title" for="temp">温度（归一化）</label>
        <output id="temp-out">0.75</output>
      </div>
      <input id="temp" type="range" min="0" max="1" step="0.01" value="0.75" />
      <div class="seg small" id="temps" role="group" aria-label="快捷温度"></div>
      <label class="check" data-space><input id="cut" type="checkbox" />在立体图里显示等温切面</label>
      <label class="check" data-space><input id="vcut" type="checkbox" />在立体图里显示垂直切面</label>
    </section>
    <section id="param-box">
      <div class="param-head">
        <span class="sec-title">组元熔点</span>
        <button type="button" class="param-reset" id="param-reset">恢复默认</button>
      </div>
      <div class="param-list" id="param-list"></div>
      <p class="hint">立体图里可直接上下拖动 TA、TB、TC。</p>
    </section>
    <section id="iso-anim-box" hidden>
      <div class="sec-title">平衡凝固 · 蝴蝶线演进</div>
      <div class="iso-anim-btns">
        <button type="button" id="iso-play" aria-pressed="false">播放</button>
        <button type="button" id="iso-replay">重播</button>
        <button type="button" id="iso-full" aria-pressed="false">完整蝴蝶</button>
      </div>
      <div class="iso-phase-meta" id="iso-phase"></div>
      <div class="lever-bar" id="iso-lever-bar" aria-hidden="true">
        <span class="lever-bar-l"></span>
        <span class="lever-bar-a"></span>
      </div>
      <div class="lever-text" id="iso-lever-text"></div>
    </section>
    <section id="space-catalog">
      <div class="sec-title">空间相区</div>
      <div class="pick-list" id="space-list" role="group" aria-label="空间相区"></div>
    </section>
    <div class="chips" id="regions" role="group" aria-label="截面上的相区"></div>
    <div class="row" data-space>
      <button type="button" class="choice" id="solo" aria-pressed="false">单独显示</button>
      <button type="button" class="choice" id="explode">拉开</button>
    </div>
    <section>
      <div class="sec-title">冷却的合金 A / B / C（%）</div>
      <span class="nums">
        <input id="aa" type="number" min="0" max="100" value="70" aria-label="A 的百分数" />
        <input id="ab" type="number" min="0" max="100" value="20" aria-label="B 的百分数" />
        <input id="ac" type="number" min="0" max="100" value="10" aria-label="C 的百分数" />
      </span>
      <p class="callout" id="path"></p>
    </section>
    <p class="hint">液相线是平滑曲线；两相结线、三相三角形的边为直线，四相平衡面为水平面。</p>
    <p class="error" id="err" role="alert"></p>
  `;
  const modelPick = side.querySelector('#model');
  for (const item of MODELS) {
    const opt = document.createElement('option');
    opt.value = item.id;
    opt.textContent = item.name;
    modelPick.appendChild(opt);
  }

  function disposeObjectTree(node) {
    const dumped = new Set();
    node.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      const mats = obj.material ? [].concat(obj.material) : [];
      for (const mat of mats) {
        if (dumped.has(mat)) continue;
        dumped.add(mat);
        if (mat.map) mat.map.dispose();
        mat.dispose?.();
      }
    });
  }

  function clearRoot() {
    state.dragHandles = [];
    state.dragHalo = null;
    state.isoDynGroup = null;
    if (!root) return;
    view.scene.remove(root);
    disposeObjectTree(root);
    root = null;
  }

  const surfaceZ = new Map();

  function flushAllCaches() {
    invalidateUiCaches();
    surfaceZ.clear();
  }

  function boundZ(model, w, kind) {
    const key = `${model.id}:${kind}:${w.map((v) => v.toFixed(5)).join(',')}`;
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

  // caps：接缝处的一端不封口（匀晶按顶点数分段，相邻两段接着画）。
  function addPrism(rings, color, opacity, regionId, closed = true, renderOrder = 2, role = 'volume', caps = { lo: true, hi: true }) {
    const positions = [];
    const push = (a, b, c) => positions.push(...a, ...b, ...c);
    const fan = (ring, flip) => {
      const c = ringCentroid(ring);
      for (let i = 0; i < ring.length; i += 1) {
        const p = ring[i];
        const q = ring[(i + 1) % ring.length];
        if (flip) push(c, q, p);
        else push(c, p, q);
      }
    };
    if (rings.length === 1) {
      if (closed) fan(rings[0], false);
    } else {
      if (closed) {
        if (caps.lo) fan(rings[0], true);
        if (caps.hi) fan(rings[rings.length - 1], false);
      }
      for (let k = 0; k < rings.length - 1; k += 1) {
        const low = rings[k];
        const high = rings[k + 1];
        const n = closed ? low.length : low.length - 1;
        for (let i = 0; i < n; i += 1) {
          const j = i + 1;
          const jLow = closed ? j % low.length : j;
          const jHigh = closed ? j % high.length : j;
          push(low[i], high[i], high[jHigh]);
          push(low[i], high[jHigh], low[jLow]);
        }
      }
    }
    let geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom = mergeVertices(geom);
    geom.computeVertexNormals();
    const offset = role === 'plane';
    const liquid = role === 'liquidus';
    const matFor = (side) => new THREE.MeshPhysicalMaterial({
      color,
      roughness: liquid ? 0.36 : 0.48,
      metalness: liquid ? 0 : 0.03,
      clearcoat: liquid ? 0.18 : 0,
      clearcoatRoughness: 0.4,
      transparent: true,
      opacity,
      side,
      depthWrite: false,
      polygonOffset: offset,
      polygonOffsetFactor: offset ? 1 : 0,
      polygonOffsetUnits: offset ? 1 : 0,
    });
    const place = (side, order, geometry) => {
      const mesh = new THREE.Mesh(geometry, matFor(side));
      mesh.userData.regionId = regionId;
      mesh.renderOrder = order;
      root.add(mesh);
    };
    if (closed && rings.length > 1) {
      place(THREE.BackSide, renderOrder, geom);
      place(THREE.FrontSide, renderOrder + 1, geom.clone());
    } else {
      place(THREE.DoubleSide, renderOrder, geom);
    }
  }

  function addLiquidusRim(rings, opacity) {
    if (rings.length < 2 || rings[0].length < 2) return;
    const positions = [];
    const push = (a, b) => {
      if (Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1e-4) return;
      positions.push(a[0], a[1], a[2], b[0], b[1], b[2]);
    };
    const last = rings[0].length - 1;
    for (let k = 0; k < rings.length - 1; k += 1) {
      push(rings[k][0], rings[k + 1][0]);
      push(rings[k][last], rings[k + 1][last]);
    }
    for (let i = 0; i < last; i += 1) {
      push(rings[0][i], rings[0][i + 1]);
      push(rings[rings.length - 1][i], rings[rings.length - 1][i + 1]);
    }
    if (!positions.length) return;
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    const lines = new THREE.LineSegments(geom, new THREE.LineBasicMaterial({
      color: inkColor(), transparent: true, opacity, depthWrite: false, linewidth: 1,
    }));
    lines.renderOrder = 6;
    root.add(lines);
  }

  function addVolumeEdges(rings, color, opacity, caps = { lo: true, hi: true }) {
    if (!rings.length || !rings[0].length) return;
    const positions = [];
    const push = (a, b) => {
      if (!a || !b) return;
      if (Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1e-4) return;
      positions.push(a[0], a[1], a[2], b[0], b[1], b[2]);
    };
    const drawRing = (ring) => {
      for (let i = 0; i < ring.length; i += 1) push(ring[i], ring[(i + 1) % ring.length]);
    };
    if (caps.lo) drawRing(rings[0]);
    if (rings.length > 1 && caps.hi) drawRing(rings[rings.length - 1]);
    const n = rings[0].length;
    const step = n > 8 ? Math.ceil(n / 8) : 1;
    if (rings.length > 1 && caps.tracks) {
      // 顶点沿相界弯着走，逐层连；直接连首尾会在透镜里画出弦。
      for (let k = 0; k < rings.length - 1; k += 1) for (let i = 0; i < n; i += step) push(rings[k][i], rings[k + 1][i]);
    } else if (rings.length > 1) {
      const top = rings[rings.length - 1];
      for (let i = 0; i < n; i += step) push(rings[0][i], top[i % top.length]);
    }
    if (!positions.length) return;
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    const lines = new THREE.LineSegments(geom, new THREE.LineBasicMaterial({
      color, transparent: true, opacity, depthWrite: false, linewidth: 1,
    }));
    lines.renderOrder = 6;
    root.add(lines);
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

  function relaxGrid(z, n) {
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

  function xyzOn(grid, n, i, j) {
    const w = [i / n, j / n, (n - i - j) / n];
    const [x, y] = toXY(w);
    return [x, y, grid[i][j]];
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

  function labelAt(text, x, y, z, ink, siteScale = 0.18) {
    const canvas = document.createElement('canvas');
    const g = canvas.getContext('2d');
    const font = '600 64px Arial, "Microsoft YaHei", sans-serif';
    g.font = font;
    canvas.width = Math.max(32, Math.ceil(g.measureText(text).width) + 20);
    canvas.height = 90;
    g.font = font;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 5;
    g.lineJoin = 'round';
    g.strokeStyle = cssVar('--stage-cool') || (themeNow() === 'dark' ? '#141a21' : '#fbfcfd');
    g.strokeText(text, canvas.width / 2, 47);
    g.fillStyle = ink;
    g.fillText(text, canvas.width / 2, 47);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map, transparent: true, depthWrite: false, depthTest: false, toneMapped: false,
    }));
    const world = siteScale / 2.44;
    sprite.scale.set(world * canvas.width / canvas.height, world, 1);
    sprite.position.set(x, y, z);
    sprite.renderOrder = 55;
    root.add(sprite);
    return sprite;
  }

  function drawSpace() {
    const model = modelById(state.id);
    clearRoot();
    root = new THREE.Group();
    const ink = inkColor();
    const dir = directionColor();
    const shells = phaseVolumes(model);
    const names = [];
    for (const shell of shells) if (!names.includes(shell.name)) names.push(shell.name);
    // 原站列表末项是纯 L。液相顶点每档都变，接不成壳，不占体积。点选只改列表和状态栏。
    if (!names.includes('L')) names.push('L');
    if (!names.includes(state.selected)) state.selected = spaceSelection(names, null);
    state.spaceNames = names;
    const paintShell = (shell, order) => {
      const on = state.selected === shell.id || state.selected === shell.name;
      if (state.solo && state.selected && !on) return;
      const liquidus = shell.opacityRole === 'liquidus';
      let opacity = TERNARY_PAINT.volume;
      if (liquidus) opacity = on ? TERNARY_PAINT.liquidusSelected : TERNARY_PAINT.liquidus;
      else if (on) opacity = state.solo ? TERNARY_PAINT.volumeOnly : TERNARY_PAINT.volumeSelected;
      const color = paintColor(shell.name, on && !liquidus);
      const edgeOpacity = on ? TERNARY_PAINT.edgeSelected : TERNARY_PAINT.edge;
      const edgeColor = on ? ink : `#${new THREE.Color(paintOf(shell.name)).getHexString()}`;
      const role = liquidus ? 'liquidus' : (shell.opacityRole === 'plane' ? 'plane' : 'volume');
      addPrism(shell.rings, `#${color.getHexString()}`, opacity, shell.name, !liquidus, on ? 20 : order, role, shell.caps);
      if (liquidus) addLiquidusRim(shell.rings, edgeOpacity);
      else addVolumeEdges(shell.rings, edgeColor, edgeOpacity, shell.caps);
      if (!liquidus || state.solo) return;
      for (const t of model.isotherms || []) {
        let best = null;
        for (const ring of shell.rings) {
          const dz = Math.abs(ring[0][2] - t);
          if (!best || dz < best.dz) best = { dz, ring };
        }
        if (!best || best.dz > 0.03) continue;
        const pts = best.ring;
        for (let i = 0; i < pts.length - 1; i += 1) {
          const line = lineGeom([pts[i], pts[i + 1]], ink);
          line.material.transparent = true;
          line.material.opacity = TERNARY_PAINT.liquidusContour;
          line.renderOrder = 7;
          root.add(line);
        }
      }
    };
    const drawable = shells.filter((shell) => shell.opacityRole === 'volume' || shell.opacityRole === 'liquidus' || shell.opacityRole === 'plane');
    const midY = (shell) => {
      const ring = shell.rings[0] || [];
      if (!ring.length) return 0;
      return ring.reduce((sum, p) => sum + p[1], 0) / ring.length;
    };
    drawable.sort((a, b) => midY(b) - midY(a));
    drawable.forEach((shell, index) => paintShell(shell, index + 2));
    const span = volumeTemperatureSpan(shells, state.selected);
    const temps = getModelTemps(state.id);
    const lowL = model.te ?? Math.min(temps.A, temps.B, temps.C);
    state.spaceSpan = formatVolumeTemperature(span) || (state.selected === 'L' ? `${lowL.toFixed(2)}–1.00` : '');
    for (const [p, q] of compositionGrid()) {
      const [x1, y1] = toXY(p);
      const [x2, y2] = toXY(q);
      const gridLine = lineGeom([[x1, y1, 0.004], [x2, y2, 0.004]], gridInk());
      gridLine.material.transparent = true;
      gridLine.material.opacity = TERNARY_PAINT.grid;
      gridLine.material.depthWrite = false;
      root.add(gridLine);
    }
    const frame = spaceFrameLines(model);
    for (const seg of [...frame.floor, ...frame.posts]) {
      const color = seg.ink === 'grid' ? gridInk() : ink;
      const guide = lineGeom([seg.a, seg.b], color);
      guide.material.transparent = true;
      guide.material.opacity = seg.opacity;
      guide.material.depthWrite = false;
      root.add(guide);
    }
    const plane = model.regions.find((row) => row.kind === '四相平面');
    if (plane && (state.selected === plane.id || state.selected === plane.name)) {
      const section = horizontal(model, plane.range[0]).find((row) => row.id === plane.id);
      const poly = section?.polygon || [];
      if (poly.length) {
        const c = cOf(poly);
        const [x, y] = toXY(c);
        const z = plane.range[0] + 0.05;
        const spot = clearPlaneLabel(
          poly, x, y, z, section.label || plane.name, model, view.camera,
          stage.clientWidth || 1, stage.clientHeight || 1,
        );
        labelAt(section.label || plane.name, spot[0], spot[1], z, TAG_INK, 0.18);
      }
    }
    if (state.cut) {
      const rows = horizontal(model, state.T).filter((row) => !state.solo || !state.selected || row.id === state.selected || row.name === state.selected);
      rows.forEach((row, index) => {
        if (row.polygon.length < 3) return;
        const ring = row.polygon.map((w) => {
          const [x, y] = toXY(w);
          return [x, y, state.T + (state.exploded ? (index - rows.length / 2) * 0.01 : 0)];
        });
        const on = state.selected && (row.id === state.selected || row.name === state.selected);
        const fade = on && state.solo ? TERNARY_PAINT.volumeOnly : TERNARY_PAINT.sectionFill;
        addPrism([ring], paintOf(row.name), fade, row.id);
      });
      for (const row of rows) {
        if (row.polygon.length === 2) {
          const pts = row.polygon.map((w) => {
            const [x, y] = toXY(w);
            return [x, y, state.T + 0.012];
          });
          const mark = lineGeom(pts, paintOf(row.name));
          mark.renderOrder = 6;
          root.add(mark);
        } else if (row.polygon.length === 1) {
          const [x, y] = toXY(row.polygon[0]);
          const dot = new THREE.Mesh(
            new THREE.SphereGeometry(0.012, 10, 8),
            new THREE.MeshBasicMaterial({ color: paintOf(row.name) }),
          );
          dot.material.depthTest = false;
          dot.position.set(x, y, state.T + 0.012);
          dot.renderOrder = 8;
          root.add(dot);
        }
      }
      const seen = new Map();
      for (const row of rows) {
        const area = compArea(row.polygon);
        if (!seen.has(row.name) || area > seen.get(row.name).area) {
          seen.set(row.name, { area, c: ringCentroid(row.polygon.map((w) => {
            const [x, y] = toXY(w);
            return [x, y, state.T];
          })) });
        }
      }
      for (const [name, spot] of seen) {
        if (spot.area < 0.02 && !name.includes('→')) continue;
        labelAt(name, spot.c[0], spot.c[1], state.T + 0.04, featureInk(), 0.17);
      }
    }
    const te = model.te ?? 0.5;
    for (const valley of model.lines) addArrow(valley.from, valley.to, valley.zFrom ?? te, valley.zTo ?? te, dir);
    if (state.vcut) drawVerticalPlane(model, dir);
    const ay = toXY([1, 0, 0])[1];
    labelAt('A', -0.08, ay + 0.06, 0.02, cornerInk('A'), 0.24);
    labelAt('B', 1.08, ay + 0.06, 0.02, cornerInk('B'), 0.24);
    labelAt('C', 0.5, -0.12, 0.02, cornerInk('C'), 0.24);
    const marks = featureMarks(model);
    if (marks) {
      const lx = -0.18;
      const axisInk = featureInk();
      const markColor = markInk();
      const planeColor = cssVar('--plane') || '#0e7466';
      const addDragHandle = (dragKey, x, y, z, color, radius) => {
        const dot = new THREE.Mesh(
          new THREE.SphereGeometry(radius, 12, 10),
          new THREE.MeshBasicMaterial({ color, depthTest: false }),
        );
        dot.position.set(x, y, z);
        dot.renderOrder = 9;
        root.add(dot);
        const hit = new THREE.Mesh(
          new THREE.SphereGeometry(0.055, 10, 8),
          new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, depthTest: false }),
        );
        hit.position.set(x, y, z);
        hit.userData = { dragKey, dragPos: [x, y, z], dragLabel: `T${dragKey}` };
        root.add(hit);
        state.dragHandles.push(hit);
      };
      const halo = new THREE.Mesh(
        new THREE.SphereGeometry(0.031, 14, 10),
        new THREE.MeshBasicMaterial({ color: dir, transparent: true, opacity: 0.36, depthTest: false, depthWrite: false }),
      );
      halo.visible = false;
      halo.renderOrder = 10;
      root.add(halo);
      state.dragHalo = halo;

      labelAt('低温', lx, ay, 0.02, cssVar('--muted') || cssVar('--ink-soft') || '#141a21', 0.18);
      if (marks.specialLabel) labelAt(marks.specialLabel, lx, ay, marks.special, markColor, 0.18);
      labelAt('T', lx, ay, 1.02, axisInk, 0.18);
      for (const [name, w, t] of [['A', [1, 0, 0], marks.A], ['B', [0, 1, 0], marks.B], ['C', [0, 0, 1], marks.C]]) {
        const [x, y] = toXY(w);
        addDragHandle(name, x, y, t, planeColor, 0.018);
        labelAt(`T${name}`, x, y, t + 0.055, axisInk, 0.19);
      }
      for (const point of marks.points) {
        const [x, y] = toXY(point.w);
        const dot = new THREE.Mesh(
          new THREE.SphereGeometry(0.012, 10, 8),
          new THREE.MeshBasicMaterial({ color: markColor, depthTest: false }),
        );
        dot.position.set(x, y, point.t);
        dot.renderOrder = 8;
        root.add(dot);
        labelAt(point.text, x + 0.035, y + 0.02, point.t + 0.03, markColor, 0.15);
      }
      const focusKey = state.activeDrag?.key || state.hoveredKey;
      if (focusKey) {
        const match = state.dragHandles.find((h) => h.userData.dragKey === focusKey);
        if (match) {
          halo.position.set(...match.userData.dragPos);
          halo.visible = true;
        }
      }
    }
    if (model.id === 'isomorph') {
      state.isoDynGroup = new THREE.Group();
      root.add(state.isoDynGroup);
      updateSpaceIsoOverlay();
    }
    badge.querySelector('#tern-plate-title').textContent = model.name;
    badge.querySelector('#tern-plate-meta').textContent = state.solo && state.selected
      ? `三维相图 · 独显 ${state.selected}`
      : state.selected
        ? `三维相图 · 选中 ${state.selected}`
        : '三维相图';
    view.setLabel(`${model.name} 三元相图三维空间模型`);
    view.scene.add(root);
    fillLegend(legendNamesFor(shells));
    view.paint();
  }

  function addCylinderBar(group, from, to, color, radius = 0.0085) {
    const a = new THREE.Vector3(...from);
    const b = new THREE.Vector3(...to);
    const dirVec = new THREE.Vector3().subVectors(b, a);
    const len = dirVec.length();
    if (len < 1e-4) return;
    dirVec.normalize();
    const geom = new THREE.CylinderGeometry(radius, radius, len, 10);
    const mat = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0.98, depthTest: false, depthWrite: false,
    });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dirVec);
    mesh.position.addVectors(a, b).multiplyScalar(0.5);
    mesh.renderOrder = 64;
    group.add(mesh);
  }

  function updateSpaceIsoOverlay() {
    const group = state.isoDynGroup;
    if (!group) return;
    while (group.children.length) {
      const child = group.children.pop();
      disposeObjectTree(child);
    }
    const w = alloyW();
    if (!w) return;
    const dark = themeNow() === 'dark';
    const liqCol = dark ? '#7cb8e8' : '#2e6e9e';
    const solCol = cssVar('--plane') || (dark ? '#5fc6b4' : '#0e7466');
    const tieCol = directionColor();
    const isFull = state.isoAnim.full;
    const bf = isoButterfly(w, isFull ? null : state.T, 40);
    const [ox, oy] = toXY(w);

    // 合金垂直冷却柱与当前温度点（transparent + 高 renderOrder 确保穿透半透明两相壳体可见）
    const colLine = lineGeom([[ox, oy, 0.01], [ox, oy, 0.99]], cssVar('--muted') || '#56606d', { dashed: true });
    colLine.material.transparent = true;
    colLine.material.opacity = 0.55;
    colLine.material.depthTest = false;
    colLine.material.depthWrite = false;
    colLine.renderOrder = 58;
    group.add(colLine);

    const oZ = isFull ? bf.end : state.T;
    const oDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.019, 12, 10),
      new THREE.MeshBasicMaterial({ color: tieCol, transparent: true, opacity: 0.98, depthTest: false, depthWrite: false }),
    );
    oDot.position.set(ox, oy, oZ);
    oDot.renderOrder = 66;
    group.add(oDot);

    if (!isFull && bf.full.length >= 2) {
      const guideLiq = lineGeom(bf.full.map((r) => [...toXY(r.liquid), r.T]), liqCol, { dashed: true });
      guideLiq.material.transparent = true;
      guideLiq.material.opacity = 0.42;
      guideLiq.material.depthTest = false;
      guideLiq.material.depthWrite = false;
      guideLiq.renderOrder = 59;
      group.add(guideLiq);

      const guideSol = lineGeom(bf.full.map((r) => [...toXY(r.alpha), r.T]), solCol, { dashed: true });
      guideSol.material.transparent = true;
      guideSol.material.opacity = 0.42;
      guideSol.material.depthTest = false;
      guideSol.material.depthWrite = false;
      guideSol.renderOrder = 59;
      group.add(guideSol);
    }

    const active = bf.active;
    if (active.length >= 2) {
      const addPath = (pts, color, opacity, order) => {
        const line = lineGeom(pts, color);
        line.material.transparent = true;
        line.material.opacity = opacity;
        line.material.depthTest = false;
        line.material.depthWrite = false;
        line.renderOrder = order;
        group.add(line);
      };
      addPath(active.map((r) => [...toXY(r.liquid), r.T]), liqCol, 0.98, 62);
      addPath(active.map((r) => [...toXY(r.alpha), r.T]), solCol, 0.98, 62);
      // 底面同步投影，直观看三维轨迹与底面蝴蝶双翼的对应
      addPath(active.map((r) => [...toXY(r.liquid), 0.008]), liqCol, 0.72, 60);
      addPath(active.map((r) => [...toXY(r.alpha), 0.008]), solCol, 0.72, 60);
      const step = Math.max(1, Math.floor((active.length - 1) / 6));
      for (let i = 0; i < active.length; i += step) {
        addPath([[...toXY(active[i].liquid), 0.008], [...toXY(active[i].alpha), 0.008]], inkColor(), 0.34, 59);
      }
    }

    if (!isFull && bf.state?.phase === 'L+α' && bf.state.liquid && bf.state.alpha) {
      const zNow = state.T;
      for (const [seg, col] of [[isoLiquidus(zNow), liqCol], [isoSolidus(zNow), solCol]]) {
        if (seg.length !== 2) continue;
        const isoLine = lineGeom(seg.map((p) => [...toXY(p), zNow + 0.004]), col, { dashed: true });
        isoLine.material.transparent = true;
        isoLine.material.opacity = 0.85;
        isoLine.material.depthTest = false;
        isoLine.material.depthWrite = false;
        isoLine.renderOrder = 61;
        group.add(isoLine);
      }
      const pL = [...toXY(bf.state.liquid), zNow + 0.006];
      const pA = [...toXY(bf.state.alpha), zNow + 0.006];
      addCylinderBar(group, pL, pA, tieCol, 0.0085);
      for (const [pos, col] of [[pL, liqCol], [pA, solCol]]) {
        const endDot = new THREE.Mesh(
          new THREE.SphereGeometry(0.017, 12, 10),
          new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.98, depthTest: false, depthWrite: false }),
        );
        endDot.position.set(...pos);
        endDot.renderOrder = 65;
        group.add(endDot);
      }
    }
  }

  function ends() {
    return {
      p1: weightsFromPercent(...state.p1),
      p2: weightsFromPercent(...state.p2),
    };
  }

  function drawVerticalPlane(model, color) {
    let p1;
    let p2;
    try {
      ({ p1, p2 } = ends());
    } catch {
      return;
    }
    if (Math.hypot(p1[0] - p2[0], p1[1] - p2[1], p1[2] - p2[2]) < 0.02) return;
    const a = toXY(p1);
    const b = toXY(p2);
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute([
      a[0], a[1], 0, b[0], b[1], 0, b[0], b[1], 1,
      a[0], a[1], 0, b[0], b[1], 1, a[0], a[1], 1,
    ], 3));
    const mesh = new THREE.Mesh(geom, new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: TERNARY_PAINT.verticalPlane, side: THREE.DoubleSide, depthWrite: false,
    }));
    root.add(mesh);
    root.add(lineGeom([[a[0], a[1], 0.012], [b[0], b[1], 0.012]], color));
    root.add(lineGeom([[a[0], a[1], 0], [a[0], a[1], 1], [b[0], b[1], 1], [b[0], b[1], 0]], color));
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const span = Math.hypot(dx, dy) || 1;
    const nx = -dy / span * 0.004;
    const ny = dx / span * 0.004;
    for (const line of verticalPlaneLines(model, p1, p2)) {
      const style = sectionLineStyle(line.name, line.flat, themeNow());
      const drawn = lineGeom(line.pts.map(([x, y, z]) => [x + nx, y + ny, z]), style.color, { dashed: Boolean(style.dash) });
      drawn.renderOrder = 6;
      root.add(drawn);
    }
  }

  function fillLegend(names) {
    legend.hidden = state.mode !== 'space';
    let rest = [...names];
    const ordered = [];
    while (rest.length) {
      const next = spaceSelection(rest, null);
      if (!next) break;
      ordered.push(next);
      rest = rest.filter((name) => name !== next);
    }
    legend.style.fontSize = '12px';
    legend.innerHTML = ordered.map((name) => `<span style="white-space:nowrap;flex-shrink:0"><i class="swatch" style="background:${paintOf(name)}"></i>${spaceMeta(name).title}</span>`).join('');
  }

  function addArrow(fromW, toW, z0, z1, color) {
    const [x0, y0] = toXY(fromW);
    const [x1, y1] = toXY(toW);
    const arrow = meshArrow([x0, y0, z0], [x1, y1, z1], color, 0.004, 0.004, { depthTest: false });
    if (!arrow) return;
    arrow.renderOrder = 7;
    root.add(arrow);
  }

  function polyPath(points, scale, origin, closed = true) {
    return points.map((w, i) => {
      const [x, y] = xyOf(w, scale, origin);
      return `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
    }).join(' ') + (closed ? 'Z' : '');
  }

  function regionD(row, scale, origin) {
    return polyPath(row.polygon, scale, origin);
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

  function alloyW() {
    try {
      return weightsFromPercent(...state.alloy);
    } catch {
      return null;
    }
  }

  function dot(w, scale, origin, fill, text) {
    const [x, y] = xyOf(w, scale, origin);
    svg.appendChild(el('circle', { cx: x, cy: y, r: 3.4, fill }));
    if (text) svg.appendChild(el('text', { x: x + 7, y: y - 6, 'font-size': 13, 'font-weight': 700, fill }, text));
  }

  // 过合金点 O 的那条结线，两端是这一温度的液相和 α 成分。
  function drawAlloyTie(model, scale, origin, color) {
    const w = alloyW();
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
    const w = alloyW();
    if (!w) return;
    const dark = themeNow() === 'dark';
    const liqCol = dark ? '#7cb8e8' : '#2e6e9e';
    const solCol = cssVar('--plane') || (dark ? '#5fc6b4' : '#0e7466');
    const tieCol = directionColor();
    const haloCol = cssVar('--stage-cool') || (dark ? '#11151c' : '#fbfcfd');
    const isFull = state.isoAnim.full;
    const bf = isoButterfly(w, isFull ? null : state.T, 44);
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
      const liqIso = isoLiquidus(state.T);
      const solIso = isoSolidus(state.T);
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
    const model = modelById(state.id);
    const ink = inkColor();
    const muted = cssVar('--muted') || cssVar('--ink-soft') || '#141a21';
    const dir = directionColor();
    legend.hidden = true;
    svg.style.cursor = state.mode === 'vert' && !state.error ? 'crosshair' : '';
    svg.replaceChildren();
    svg.appendChild(el('rect', { x: 0, y: 0, width: 640, height: 640, fill: cssVar('--stage-cool') || '#fbfcfd' }));
    if (state.mode === 'vert') {
      drawVertical(model, ink, muted);
      return;
    }
    const origin = [70, 560];
    const scale = 500;
    let drawScale = scale;
    let drawOrigin = origin;
    const corners = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    if (state.mode === 'iso') {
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
      drawScale = isoScale;
      drawOrigin = isoOrigin;
      const drawn = [];
      for (let i = rows.length - 1; i >= 0; i -= 1) {
        const row = rows[i];
        if (row.polygon.length < 3) continue;
        const d = regionD(row, isoScale, isoOrigin);
        const path = el('path', {
          d,
          fill: paintOf(row.name),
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
        for (const [l, s] of isoTies(state.T)) segment(l, s, isoScale, isoOrigin, { stroke: tieInk, 'stroke-opacity': 0.75, 'stroke-width': 1 });
        const wIso = alloyW();
        if (wIso) {
          const darkIso = themeNow() === 'dark';
          const liqCol = darkIso ? '#7cb8e8' : '#2e6e9e';
          const solCol = cssVar('--plane') || (darkIso ? '#5fc6b4' : '#0e7466');
          const bfIso = isoButterfly(wIso, state.isoAnim.full ? null : state.T, 36);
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
      else if (alloyW()) dot(alloyW(), isoScale, isoOrigin, dir, 'O');
      for (const row of rows) {
        if (row.polygon.length === 2) {
          const a = xyOf(row.polygon[0], isoScale, isoOrigin);
          const b = xyOf(row.polygon[1], isoScale, isoOrigin);
          svg.appendChild(el('line', {
            x1: a[0], y1: a[1], x2: b[0], y2: b[1],
            stroke: paintOf(row.name), 'stroke-width': 2.6, 'stroke-linecap': 'round',
          }));
        } else if (row.polygon.length === 1) {
          const [x, y] = xyOf(row.polygon[0], isoScale, isoOrigin);
          svg.appendChild(el('circle', { cx: x, cy: y, r: 3.2, fill: paintOf(row.name) }));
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
        svg.appendChild(el('rect', { x, y: y - 8, width: 9, height: 9, fill: paintOf(spot.name) }));
        svg.appendChild(el('text', { x: x + 12, y, 'font-size': 11, fill: ink }, caption));
      });
      // 结线只画互不溶 L+X 的扇（图 8.13）。图 8.10 的结线是杠杆示例，不是相界。
      // 那两条等 C 线横贯 α+β，画成实线就是用户看见的水平缝。杠杆仍走 amounts。
    } else {
      svg.appendChild(el('path', { d: polyPath(corners, scale, origin), fill: 'none', stroke: ink, 'stroke-width': 1.4 }));
      const plane = model.regions.find((row) => row.kind === '四相平面');
      if (plane) {
        const poly = horizontal(model, plane.range[0]).find((row) => row.id === plane.id)?.polygon || [];
        if (poly.length) {
          svg.appendChild(el('path', {
            d: polyPath(poly, scale, origin),
            fill: paintOf(plane.name),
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
      const isoLines = () => (model.isotherms || []).map((t) => ({ t, line: isoLiquidus(t).map(toXY) })).filter((row) => row.line.length);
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
            stroke: cssVar('--ink-soft') || muted, 'stroke-width': model.id === 'isomorph' ? 1.1 : 1.3,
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
      else if (alloyW()) dot(alloyW(), scale, origin, ink, 'O');
      for (const line of model.lines) {
        const a = xyOf(line.from, scale, origin);
        const b = xyOf(line.to, scale, origin);
        svg.appendChild(el('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: dir, 'stroke-width': 1.6 }));
        svg.appendChild(el('path', { d: svgArrowHead(a, b, 1.6), fill: dir }));
      }
      const placedBoxes = [];
      const overlaps = (box) => placedBoxes.some((b) => !(box.x1 < b.x0 || box.x0 > b.x1 || box.y1 < b.y0 || box.y0 > b.y1));
      const pushBox = (cx, cy, wText, anchor) => {
        const x0 = anchor === 'start' ? cx : anchor === 'end' ? cx - wText : cx - wText / 2;
        return { x0: x0 - 3, x1: x0 + wText + 3, y0: cy - 9, y1: cy + 9 };
      };
      try {
        const { p1, p2 } = ends();
        const a = xyOf(p1, scale, origin);
        const b = xyOf(p2, scale, origin);
        const cutOpacity = model.id === 'isomorph' ? 0.35 : 1;
        svg.appendChild(el('line', {
          x1: a[0], y1: a[1], x2: b[0], y2: b[1],
          stroke: dir, 'stroke-width': 1.4, 'stroke-dasharray': '5 4', 'stroke-opacity': cutOpacity,
        }));
        svg.appendChild(el('text', { x: a[0], y: a[1] - 8, 'font-size': 12, fill: dir, opacity: cutOpacity }, 'P1'));
        svg.appendChild(el('text', { x: b[0], y: b[1] - 8, 'font-size': 12, fill: dir, opacity: cutOpacity }, 'P2'));
        placedBoxes.push(pushBox(a[0], a[1] - 8, 18, 'start'), pushBox(b[0], b[1] - 8, 18, 'start'));
      } catch {
        // 端点不合法时投影上不画切线，侧栏给出原因。
      }
      for (const [label, w] of [['A', corners[0]], ['B', corners[1]], ['C', corners[2]]]) {
        const [cx, cy] = xyOf(w, scale, origin);
        const above = label === 'C' ? 28 : -18;
        placedBoxes.push(pushBox(cx, cy + above, 22, 'middle'));
      }
      const ow = alloyW();
      if (ow) {
        const [ox, oy] = xyOf(ow, scale, origin);
        placedBoxes.push(pushBox(ox + 7, oy - 6, 16, 'start'));
      }

      const stageHalo = cssVar('--stage-cool') || '#fbfcfd';
      const marks = featureMarks(model);
      if (marks?.points?.length) {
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
          let chosen = candidates[0];
          for (const cand of candidates) {
            const box = pushBox(px + cand[0], py + cand[1], wEst, cand[2]);
            if (box.x0 >= 6 && box.x1 <= 634 && box.y0 >= 40 && box.y1 <= 634 && !overlaps(box)) {
              chosen = cand;
              break;
            }
          }
          const tx = px + chosen[0];
          const ty = py + chosen[1];
          placedBoxes.push(pushBox(tx, ty, wEst, chosen[2]));
          svg.appendChild(el('text', {
            x: tx, y: ty, 'text-anchor': chosen[2], 'dominant-baseline': 'middle',
            'font-size': 12, 'font-weight': 700, fill: featColor,
            stroke: stageHalo, 'stroke-width': 2.5, 'paint-order': 'stroke',
          }, point.text));
        }
      }

      if (model.id === 'limited') {
        const solidusInfo = limitedSolidusRidges(model);
        const solidusCol = cssVar('--plane') || ink;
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
          let chosen = candidates[0];
          for (const cand of candidates) {
            const box = pushBox(px + cand[0], py + cand[1], wEst, cand[2]);
            if (box.x0 >= 6 && box.x1 <= 634 && box.y0 >= 40 && box.y1 <= 634 && !overlaps(box)) {
              chosen = cand;
              break;
            }
          }
          const tx = px + chosen[0];
          const ty = py + chosen[1];
          placedBoxes.push(pushBox(tx, ty, wEst, chosen[2]));
          svg.appendChild(el('text', {
            x: tx, y: ty, 'text-anchor': chosen[2], 'dominant-baseline': 'middle',
            'font-size': 12, 'font-weight': 700, fill: solidusCol,
            stroke: stageHalo, 'stroke-width': 2.5, 'paint-order': 'stroke',
          }, pt.text));
        }
      }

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
              const box = pushBox(cx, cy, wEst, anchor);
              if (box.x0 >= 8 && box.x1 <= 632 && box.y0 >= 40 && box.y1 <= 630 && !overlaps(box)) {
                spot = { cx, cy, anchor, box };
                break;
              }
            }
            if (spot) break;
          }
          if (spot) break;
        }
        if (spot) {
          placedBoxes.push(spot.box);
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
          const box = pushBox(px, py, 44, 'middle');
          if (overlaps(box)) continue;
          const dEdge = Math.min(...triEdges.map((seg) => distToSeg(px, py, seg[0], seg[1])));
          const dVal = valleys.length ? Math.min(...valleys.map((seg) => distToSeg(px, py, seg[0], seg[1]))) : 999;
          const score = Math.min(dEdge, dVal);
          if (!best || score > best.score) best = { px, py, box, score };
        }
        if (best) {
          placedBoxes.push(best.box);
          svg.appendChild(el('text', {
            x: best.px, y: best.py, 'text-anchor': 'middle', 'dominant-baseline': 'middle',
            'font-size': 13, 'font-weight': 600, fill: ink,
            stroke: stageHalo, 'stroke-width': 3, 'paint-order': 'stroke',
          }, label));
        }
      }
    }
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
    vertBoxKey = `${Math.round(box.width)}x${Math.round(box.height)}`;
    const compact = box.width > 0 && box.width < 520;
    const scale = compact ? Math.min(box.width / 640, (box.height > 0 ? box.height : 640) / 640) : 1;
    const vpx = (base) => (compact && scale > 0 ? Math.max(base, Math.ceil(11 / scale)) : base);
    const left = compact ? 56 : 64;
    const top = compact ? 42 : 48;
    const plotW = compact ? 556 : 460;
    const plotH = compact ? 450 : 500;
    const xOf = (s) => left + s * plotW;
    const yOf = (t) => top + (1 - t) * plotH;
    vertPlot = { left, top, plotW, plotH };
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
        cx: px, cy: py, r: 4.5, fill: dc, stroke: cssVar('--stage-cool') || '#fbfcfd', 'stroke-width': 1.5, 'pointer-events': 'none',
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

  function drawPicker(model) {
    const tri = side.querySelector('#vtri');
    const { scale, origin } = PICK;
    const ink = inkColor();
    const dir = directionColor();
    tri.replaceChildren();
    const corners = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    tri.appendChild(el('path', {
      d: polyPath(corners, scale, origin), fill: cssVar('--stage-cool') || '#fbfcfd',
    }));
    drawCompositionGrid(scale, origin, tri);
    tri.appendChild(el('path', { d: polyPath(corners, scale, origin), fill: 'none', stroke: ink, 'stroke-width': 1.2 }));
    for (const line of model.lines) {
      const a = xyOf(line.from, scale, origin);
      const b = xyOf(line.to, scale, origin);
      tri.appendChild(el('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: dir, 'stroke-width': 1.2 }));
    }
    ['A', 'B', 'C'].forEach((label, i) => {
      const [x, y] = xyOf(corners[i], scale, origin);
      tri.appendChild(el('text', {
        x: x + (i === 2 ? 0 : i === 0 ? -9 : 9), y: y + (i === 2 ? 21 : -5),
        'text-anchor': 'middle', 'font-size': 14, 'font-weight': 700, fill: cornerInk(label),
      }, label));
    });
    let spots;
    try {
      const { p1, p2 } = ends();
      spots = [['P1', p1, cornerInk('A')], ['P2', p2, cornerInk('B')]];
    } catch {
      return;
    }
    const [ax, ay] = xyOf(spots[0][1], scale, origin);
    const [bx, by] = xyOf(spots[1][1], scale, origin);
    tri.appendChild(el('line', { x1: ax, y1: ay, x2: bx, y2: by, stroke: ink, 'stroke-width': 1.6, 'stroke-dasharray': '5 4' }));
    const [cx, cy] = xyOf([1 / 3, 1 / 3, 1 / 3], scale, origin);
    for (const [name, w, color] of spots) {
      const [x, y] = xyOf(w, scale, origin);
      tri.appendChild(el('circle', { cx: x, cy: y, r: 6.5, fill: color, stroke: cssVar('--panel') || '#fbfcfd', 'stroke-width': 1.5 }));
      const gap = Math.hypot(cx - x, cy - y) || 1;
      tri.appendChild(el('text', {
        x: x + ((cx - x) / gap) * 17, y: y + ((cy - y) / gap) * 17,
        'text-anchor': 'middle', 'dominant-baseline': 'middle', 'font-size': 11, 'font-weight': 700, fill: color,
      }, name));
    }
  }

  function fillCatalog() {
    const box = side.querySelector('#space-list');
    const activeName = box.contains(document.activeElement) ? document.activeElement.dataset?.name : null;
    box.innerHTML = '';
    let rest = [...(state.spaceNames || [])];
    const names = [];
    while (rest.length) {
      const next = spaceSelection(rest, null);
      if (!next) break;
      names.push(next);
      rest = rest.filter((name) => name !== next);
    }
    for (const name of names) {
      const meta = spaceMeta(name);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'pick';
      button.dataset.name = name;
      button.innerHTML = `<i class="swatch" style="background:${paintOf(name)}"></i><span>${meta.title}</span><small>${meta.kind}${meta.phase === meta.title ? '' : ` · ${meta.phase}`}</small>`;
      button.setAttribute('aria-pressed', String(name === state.selected));
      box.appendChild(button);
    }
    if (activeName) [...box.children].find((b) => b.dataset.name === activeName)?.focus({ preventScroll: true });
    const current = box.querySelector('[aria-pressed="true"]');
    if (current) {
      const boxRect = box.getBoundingClientRect();
      const itemRect = current.getBoundingClientRect();
      if (itemRect.top < boxRect.top) box.scrollTop -= boxRect.top - itemRect.top;
      else if (itemRect.bottom > boxRect.bottom) box.scrollTop += itemRect.bottom - boxRect.bottom;
    }
  }

  function syncPreset() {
    const { preset, presetValue } = state;
    for (const node of side.querySelectorAll('#vpresets button')) {
      const on = preset?.kind === node.dataset.kind && preset?.axis === Number(node.dataset.axis);
      node.setAttribute('aria-pressed', String(on));
    }
    side.querySelector('#vslide-box').hidden = !preset;
    if (!preset) return;
    const value = presetValue[preset.kind];
    const fixed = preset.kind === 'fix';
    const slider = side.querySelector('#vslide');
    slider.max = fixed ? 90 : 100;
    slider.value = String(value);
    const [y, z] = ['A', 'B', 'C'].filter((_, k) => k !== preset.axis);
    side.querySelector('#vslide-name').textContent = fixed ? `${'ABC'[preset.axis]} 的含量` : `${y} : ${z}`;
    side.querySelector('#vslide-out').textContent = fixed ? `${value}%` : `${value} : ${100 - value}`;
  }

  function syncSide() {
    const problem = sectionProblems(state.p1, state.p2);
    state.error = problem.message;
    for (const node of side.querySelectorAll('[data-end]')) {
      const name = node.dataset.end === 'p1' ? 'P1' : 'P2';
      if (problem.ends.includes(name)) node.setAttribute('aria-invalid', 'true');
      else node.removeAttribute('aria-invalid');
    }
    const model = modelById(state.id);
    const section = horizontal(model, state.T);
    const listed = new Map();
    for (const item of section) {
      const area = compArea(item.polygon);
      const prev = listed.get(item.name);
      if (!prev || area > prev.area) listed.set(item.name, { item, area });
    }
    const spaceView = state.mode === 'space' && !state.cut;
    const meta = spaceMeta(state.selected || '');
    const picked = section.find((row) => row.id === state.selected)
      || section.find((row) => row.name === state.selected)
      || [...listed.values()].sort((a, b) => b.area - a.area)[0]?.item
      || { name: '无', kind: '单相', f: 3, reaction: null, exact: false, shape: '', range: [0, 0] };
    const tempText = spaceView ? (state.spaceSpan || '归一化温度') : (picked.exact ? picked.range[0].toFixed(2) : state.T.toFixed(2));
    const statName = spaceView ? meta.title : picked.name;
    const statKind = spaceView ? meta.kind : `${picked.kind}${picked.reaction ? ` · ${picked.reaction}` : ''}`;
    const statFree = spaceView ? meta.freedom : picked.f;
    let vertHtml = '';
    if (state.mode === 'vert') {
      let p1W = [1, 0, 0];
      let p2W = [0, 1, 0];
      let labels = [];
      let hasInvariant = false;
      let binHorizT = null;
      let binarySide = '三元变温垂直截面';
      let isBinaryEdge = false;
      try {
        ({ p1: p1W, p2: p2W } = ends());
        labels = sectionLabels(model, p1W, p2W);
        const pNames = ['A', 'B', 'C'];
        const zeroAxes = [0, 1, 2].filter((k) => state.p1[k] === 0 && state.p2[k] === 0);
        if (zeroAxes.length === 1) {
          isBinaryEdge = true;
          binarySide = `${pNames.filter((_, k) => k !== zeroAxes[0]).join('–')} 二元边截面`;
        }
        const sec = verticalSection(model, p1W, p2W);
        for (const l of sec.lines) {
          if (l.name.includes('→')) hasInvariant = true;
          else if (l.pts.length >= 2 && l.pts.every((p) => Math.abs(p[1] - l.pts[0][1]) < 1e-4)) {
            if (binHorizT == null) binHorizT = l.pts[0][1];
          }
        }
      } catch {
        // 端点校验失败时保持基础信息
      }
      const pText = (arr) => arr.map((v) => `${v}%`).join('/');
      if (state.vertPick && !state.error) {
        const { s, T } = state.vertPick;
        const wPick = [0, 1, 2].map((k) => p1W[k] * (1 - s) + p2W[k] * s);
        const hit = regionAt(model, wPick, T);
        const wPct = wholePercents(wPick).map((v) => `${v}%`).join(' / ');
        const pickFree = hit
          ? (isBinaryEdge ? `f = ${Math.max(0, 3 - hit.phases.length)}（二元边）` : `f = ${hit.f}`)
          : '—';
        vertHtml = `
          <span>点选相区</span><b>${hit ? hit.name : '边界外'}</b>
          <span>成分 A/B/C</span><b>${wPct}</b>
          <span>自由度</span><b>${pickFree}</b>
          <span>归一化温度</span><b>T = ${T.toFixed(2)}</b>`;
      } else {
        const uniqRegions = new Set(labels.filter((item) => !item.name.includes('→')).map((item) => item.name)).size;
        const invInfo = hasInvariant && model.te != null
          ? `含四相共晶线 TE = ${model.te.toFixed(2)}`
          : binHorizT != null
            ? `含二元共晶线 T = ${binHorizT.toFixed(2)}`
            : '无恒温反应线';
        vertHtml = `
          <span>截面范围</span><b>P1 (${pText(state.p1)}) → P2 (${pText(state.p2)})</b>
          <span>截面类型</span><b>${binarySide}</b>
          <span>已标相区</span><b>${uniqRegions} 个（点击图内查任意点）</b>
          <span>恒温线</span><b>${invInfo}</b>`;
      }
    }
    side.querySelector('#stats').innerHTML = state.mode === 'vert' ? vertHtml : `
      <span>点选的区域</span><b>${statName}</b>
      <span>类型</span><b>${statKind}</b>
      <span>自由度</span><b>f = ${statFree}</b>
      <span>温度</span><b>${tempText}</b>`;
    side.querySelector('#blurb').textContent = (spaceView || state.mode === 'vert')
      ? model.summary
      : `${model.summary} ${picked.shape}`.trim();
    const status = side.querySelector('#status');
    if (state.mode === 'space') {
      const bits = ['空间相图'];
      if (state.cut) bits.push(`水平切面 T = ${state.T.toFixed(2)}`);
      if (state.vcut) bits.push('垂直切面');
      status.textContent = bits.length === 1 ? '' : `${bits.slice(1).join('，')}。`;
    } else if (state.mode === 'iso') {
      status.textContent = `T = ${state.T.toFixed(2)}，相区 ${listed.size} 个。`;
    } else if (state.mode === 'vert') {
      status.textContent = state.error ? '' : '点击图内任意点读取相区与自由度。三元垂直截面一般不含两相结线，不能直接用杠杆定律（二元边除外）。';
    } else {
      status.textContent = '箭头沿降温方向，虚线为垂直截面位置。';
    }
    status.hidden = !status.textContent;
    // 投影和「立体 + 垂直切面」图上也画着截面线，在这两处也能拖 P1/P2。
    side.querySelector('#vpick').hidden = !(state.mode === 'vert' || state.mode === 'proj' || (state.mode === 'space' && state.vcut));
    drawPicker(model);
    syncPreset();
    // 只在立体图里起作用的控件，别的视图里不显示；垂直截面和温度无关。
    for (const node of side.querySelectorAll('[data-space]')) node.hidden = state.mode !== 'space';
    side.querySelector('#solo').setAttribute('aria-pressed', String(state.solo));
    side.querySelector('#explode').setAttribute('aria-pressed', String(state.exploded));
    tools.hidden = state.mode !== 'space';
    side.querySelector('#temp-box').hidden = state.mode === 'vert';
    const catalog = side.querySelector('#space-catalog');
    catalog.hidden = state.mode !== 'space';
    if (state.mode === 'space') fillCatalog();
    const box = side.querySelector('#regions');
    const activeRegionId = box.contains(document.activeElement) ? document.activeElement.dataset?.id : null;
    box.hidden = state.mode !== 'iso';
    box.innerHTML = '';
    for (const { item } of listed.values()) {
      const button = document.createElement('button');
      button.type = 'button';
      button.innerHTML = `<i class="swatch" style="background:${paintOf(item.name)}"></i>${item.name}`;
      button.dataset.id = item.id;
      button.setAttribute('aria-pressed', String(item.id === state.selected || item.name === state.selected));
      box.appendChild(button);
    }
    if (activeRegionId) [...box.children].find((b) => b.dataset.id === activeRegionId)?.focus({ preventScroll: true });
    const temps = side.querySelector('#temps');
    const activeTemp = temps.contains(document.activeElement) ? document.activeElement.dataset?.t : null;
    const marks = model.buttons || [0.25, 0.5, 0.75];
    temps.classList.toggle('rows-2', marks.length >= 6);
    temps.innerHTML = '';
    for (const t of marks) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.t = String(t);
      button.setAttribute('aria-pressed', String(Math.abs(state.T - t) < 1e-3));
      button.textContent = model.te != null && Math.abs(t - model.te) < 1e-9 ? 'T = TE' : `T = ${t.toFixed(2)}`;
      temps.appendChild(button);
    }
    if (activeTemp) [...temps.children].find((b) => b.dataset.t === activeTemp)?.focus({ preventScroll: true });
    syncCoolingPath(model);
    side.querySelector('#err').textContent = state.error;
    side.querySelector('#temp').value = String(state.T);
    side.querySelector('#temp-out').textContent = state.T.toFixed(2);
    syncParamBox();
    syncIsoPanel();
  }

  function syncCoolingPath(model) {
    const alloyInputs = ['#aa', '#ab', '#ac'].map((id) => side.querySelector(id));
    const setAlloyInvalid = (bad) => {
      for (const node of alloyInputs) {
        if (bad) node.setAttribute('aria-invalid', 'true');
        else node.removeAttribute('aria-invalid');
      }
    };
    let path = '冷却顺序：';
    try {
      const w = weightsFromPercent(...state.alloy);
      setAlloyInvalid(false);
      const stages = coolStages(model, w);
      if (stages.length === 1 && stages[0].name === '无') {
        path = '这组成分不在这个模型画出的相区里。';
        side.querySelector('#path').textContent = path;
        return;
      }
      path += stages.map((row) => `${row.name}（${formatCoolingSpan(row.t0, row.t1)}）`).join('，');
      if (state.mode !== 'vert') {
        const pack = amounts(model, w, state.T);
        if (pack?.fractions) {
          path += `。T = ${state.T.toFixed(2)} 时 ` + Object.entries(pack.fractions).map(([k, v]) => `${k} ${(v * 100).toFixed(1)}%`).join('，');
          if (pack.tie) {
            const pKeys = Object.keys(pack.fractions);
            if (pKeys.includes('L')) {
              const solid = pKeys.find((k) => k !== 'L') || 'α';
              path += `；结线两端 L ${percentText(pack.tie[0])}，${solid} ${percentText(pack.tie[1])}`;
            } else {
              path += `；结线两端 ${pKeys[0] || 'α'} ${percentText(pack.tie[0])}，${pKeys[1] || 'β'} ${percentText(pack.tie[1])}`;
            }
          }
        }
      } else {
        path += '。三元垂直截面一般不含两相结线，不能直接用杠杆定律求质量分数。';
      }
    } catch (err) {
      setAlloyInvalid(true);
      path = err.message;
    }
    side.querySelector('#path').textContent = path;
  }

  function syncAlloyInputs() {
    const ids = ['#aa', '#ab', '#ac'];
    ids.forEach((sel, idx) => {
      const node = side.querySelector(sel);
      if (node) node.value = String(state.alloy[idx]);
    });
  }

  function syncParamBox() {
    const paramList = side.querySelector('#param-list');
    const resetBtn = side.querySelector('#param-reset');
    if (!paramList || !resetBtn) return;
    const temps = getModelTemps(state.id);
    if (!temps) return;
    const bounds = getModelTempBounds(state.id);
    const fields = ['A', 'B', 'C'].map((key) => ({ key, label: `${key} 熔点 T${key}`, min: bounds[key][0], max: bounds[key][1] }));
    if (paramList.dataset.model !== state.id) {
      paramList.dataset.model = state.id;
      paramList.innerHTML = fields.map((f) => `
        <div class="param-row">
          <label for="param-${f.key}">${f.label}</label>
          <input id="param-${f.key}" data-pkey="${f.key}" type="range" min="${f.min}" max="${f.max}" step="0.01" value="${temps[f.key]}" />
          <span class="param-val" data-pval="${f.key}">${temps[f.key].toFixed(2)}</span>
        </div>
      `).join('');
    } else {
      for (const f of fields) {
        const input = paramList.querySelector(`[data-pkey="${f.key}"]`);
        const val = paramList.querySelector(`[data-pval="${f.key}"]`);
        if (input) input.value = String(temps[f.key]);
        if (val) val.textContent = temps[f.key].toFixed(2);
      }
    }
    resetBtn.disabled = isDefaultTemps(state.id);
  }

  function stopIsoAnim() {
    if (state.isoAnim.raf) {
      cancelAnimationFrame(state.isoAnim.raf);
      state.isoAnim.raf = 0;
    }
    state.isoAnim.playing = false;
    const playBtn = side.querySelector('#iso-play');
    if (playBtn) {
      playBtn.textContent = '播放';
      playBtn.setAttribute('aria-pressed', 'false');
    }
  }

  function syncIsoPanel() {
    const box = side.querySelector('#iso-anim-box');
    if (!box) return;
    const show = state.id === 'isomorph' && state.mode !== 'vert';
    box.hidden = !show;
    if (!show) return;
    const playBtn = side.querySelector('#iso-play');
    const fullBtn = side.querySelector('#iso-full');
    const phaseEl = side.querySelector('#iso-phase');
    const barL = side.querySelector('.lever-bar-l');
    const barA = side.querySelector('.lever-bar-a');
    const leverText = side.querySelector('#iso-lever-text');
    if (playBtn) {
      playBtn.textContent = state.isoAnim.playing ? '暂停' : '播放';
      playBtn.setAttribute('aria-pressed', String(state.isoAnim.playing));
    }
    if (fullBtn) fullBtn.setAttribute('aria-pressed', String(state.isoAnim.full));
    const w = alloyW();
    if (!w) {
      phaseEl.textContent = '三项之和要等于 100';
      barL.style.width = '0%';
      barA.style.width = '0%';
      leverText.textContent = '';
      return;
    }
    const fmtDeg = (v) => {
      const n = Math.abs(v) < 0.05 ? 0 : v;
      return n < 0 ? `−${Math.abs(n).toFixed(1)}°` : `${n.toFixed(1)}°`;
    };
    const isFull = state.isoAnim.full;
    const bf = isoButterfly(w, isFull ? null : state.T, 44);
    if (isFull) {
      phaseEl.textContent = `完整蝴蝶 · ${bf.start.toFixed(2)} → ${bf.end.toFixed(2)} · 总偏转 ${fmtDeg(bf.totalRotationDeg)}`;
    } else {
      const pName = bf.state?.phase || 'L+α';
      phaseEl.textContent = `T = ${state.T.toFixed(2)} · ${pName} · 偏转 ${fmtDeg(bf.sweepDeg)} / ${fmtDeg(bf.totalRotationDeg)}`;
    }
    const fr = isFull ? { L: 0, α: 1 } : (bf.state?.fractions || { L: 0, α: 1 });
    barL.style.width = `${(fr.L * 100).toFixed(1)}%`;
    barA.style.width = `${(fr.α * 100).toFixed(1)}%`;
    let msg = `L ${(fr.L * 100).toFixed(1)}% · α ${(fr.α * 100).toFixed(1)}%`;
    if (!isFull && bf.state?.phase === 'L+α' && bf.state.liquid && bf.state.alpha) {
      msg += `（L ${percentText(bf.state.liquid)}，α ${percentText(bf.state.alpha)}）`;
    }
    leverText.textContent = msg;
  }

  function render() {
    paintModel = state.id;
    const flat = state.mode !== 'space';
    svg.toggleAttribute('hidden', !flat);
    view.renderer.domElement.toggleAttribute('hidden', flat);
    badge.hidden = flat;
    if (flat) {
      clearRoot();
      drawFlat();
    } else drawSpace();
    syncSide();
  }

  function pressMode(mode) {
    state.mode = mode;
    for (const node of side.querySelectorAll('#modes button')) {
      node.setAttribute('aria-pressed', String(node.dataset.view === mode));
    }
  }

  function fillEnds() {
    for (const node of side.querySelectorAll('[data-end]')) {
      node.value = String(state[node.dataset.end][Number(node.dataset.i)]);
    }
  }

  // 一次重绘要 0.1–0.5 秒。拖动时端点先动，重绘并到下一帧。
  let queued = 0;
  function queueRender() {
    if (queued) return;
    queued = requestAnimationFrame(() => {
      queued = 0;
      render();
    });
  }

  const stepIsoAnim = (ts) => {
    state.isoAnim.raf = 0;
    if (!state.isoAnim.playing || state.id !== 'isomorph' || state.mode === 'vert') {
      stopIsoAnim();
      return;
    }
    const w = alloyW();
    if (!w) {
      stopIsoAnim();
      return;
    }
    const span = isoButterfly(w, null, 24);
    const dt = state.isoAnim.lastTs ? Math.min(0.05, Math.max(0, (ts - state.isoAnim.lastTs) / 1000)) : 0.016;
    state.isoAnim.lastTs = ts;
    const totalSpan = Math.max(0.04, span.start - span.end);
    const rate = totalSpan / 6;
    const nextT = Math.max(span.end, state.T - rate * dt);
    state.T = Math.round(nextT * 10000) / 10000;
    side.querySelector('#temp').value = String(state.T);
    side.querySelector('#temp-out').textContent = state.T.toFixed(2);
    syncCoolingPath(modelById(state.id));
    if (state.mode === 'space') {
      if (state.cut) drawSpace();
      else {
        updateSpaceIsoOverlay();
        view.paint();
      }
    } else {
      drawFlat();
    }
    syncIsoPanel();
    if (state.T <= span.end + 1e-6) {
      state.T = span.end;
      if (state.mode === 'space' && !state.cut) {
        updateSpaceIsoOverlay();
        view.paint();
      } else {
        drawFlat();
      }
      stopIsoAnim();
      syncSide();
      return;
    }
    state.isoAnim.raf = requestAnimationFrame(stepIsoAnim);
  };

  function startIsoAnim(forceRestart = false) {
    if (state.id !== 'isomorph') return;
    const w = alloyW();
    if (!w) return;
    const span = isoButterfly(w, null, 24);
    state.isoAnim.full = false;
    if (forceRestart || state.T >= span.start - 1e-4 || state.T <= span.end + 1e-4) {
      state.T = span.start;
    }
    if (state.mode === 'vert') pressMode('proj');
    state.isoAnim.playing = true;
    state.isoAnim.lastTs = 0;
    if (state.isoAnim.raf) cancelAnimationFrame(state.isoAnim.raf);
    if (state.mode === 'space') drawSpace();
    else drawFlat();
    syncSide();
    state.isoAnim.raf = requestAnimationFrame(stepIsoAnim);
  }

  function applyPreset() {
    const { kind, axis } = state.preset;
    [state.p1, state.p2] = sectionPreset(kind, axis, state.presetValue[kind]);
    fillEnds();
  }

  function moveEnd(end, w) {
    const next = snapPercent(w);
    const other = state[end === 'p1' ? 'p2' : 'p1'];
    if (Math.hypot(...next.map((v, k) => v - other[k])) < 2) return;
    state[end] = next;
    state.preset = null;
    state.vertPick = null;
    fillEnds();
    drawPicker(modelById(state.id));
    syncPreset();
    queueRender();
  }

  modelPick.addEventListener('change', () => {
    stopIsoAnim();
    state.id = modelPick.value;
    state.selected = null;
    state.solo = false;
    state.exploded = false;
    state.cut = false;
    state.vcut = false;
    state.vertPick = null;
    if (state.id === 'isomorph' && !state.alloyCustom) {
      state.alloy = [30, 40, 30];
      state.T = 0.66;
      syncAlloyInputs();
    } else if (state.id !== 'isomorph' && !state.alloyCustom) {
      state.alloy = [70, 20, 10];
      state.T = 0.75;
      syncAlloyInputs();
    }
    side.querySelector('#cut').checked = false;
    side.querySelector('#vcut').checked = false;
    pressMode('space');
    view.reset();
    render();
  });
  side.querySelector('#modes').addEventListener('click', (e) => {
    const button = e.target.closest('button');
    if (!button) return;
    if (button.dataset.view === 'vert') stopIsoAnim();
    pressMode(button.dataset.view);
    render();
  });
  side.querySelector('#temp').addEventListener('input', (e) => {
    stopIsoAnim();
    state.isoAnim.full = false;
    state.T = Number(e.target.value);
    if (state.mode === 'space') {
      state.cut = true;
      side.querySelector('#cut').checked = true;
    }
    side.querySelector('#temp-out').textContent = state.T.toFixed(2);
    queueRender();
  });
  side.querySelector('#temps').addEventListener('click', (e) => {
    const button = e.target.closest('button');
    if (!button) return;
    stopIsoAnim();
    state.isoAnim.full = false;
    state.T = Number(button.dataset.t);
    state.cut = true;
    side.querySelector('#cut').checked = true;
    pressMode('iso');
    render();
  });
  side.querySelector('#param-list').addEventListener('input', (e) => {
    const input = e.target.closest('input[data-pkey]');
    if (!input) return;
    stopIsoAnim();
    const key = input.dataset.pkey;
    setModelTemps(state.id, { [key]: Number(input.value) }, key);
    flushAllCaches();
    syncParamBox();
    queueRender();
  });
  side.querySelector('#param-reset').addEventListener('click', () => {
    stopIsoAnim();
    resetModelTemps(state.id);
    flushAllCaches();
    render();
  });
  side.querySelector('#iso-play').addEventListener('click', () => {
    if (state.isoAnim.playing) {
      stopIsoAnim();
      syncIsoPanel();
    } else {
      startIsoAnim(false);
    }
  });
  side.querySelector('#iso-replay').addEventListener('click', () => {
    startIsoAnim(true);
  });
  side.querySelector('#iso-full').addEventListener('click', () => {
    stopIsoAnim();
    state.isoAnim.full = !state.isoAnim.full;
    render();
  });
  side.querySelector('#cut').addEventListener('change', (e) => {
    state.cut = e.target.checked;
    if (!state.cut) state.exploded = false;
    render();
  });
  side.querySelector('#vcut').addEventListener('change', (e) => {
    state.vcut = e.target.checked;
    if (state.vcut) {
      stopIsoAnim();
      pressMode('space');
    }
    render();
  });
  side.querySelector('#solo').addEventListener('click', () => {
    state.solo = !state.solo;
    render();
  });
  side.querySelector('#explode').addEventListener('click', () => {
    state.exploded = !state.exploded;
    if (state.exploded && !state.cut) {
      state.cut = true;
      side.querySelector('#cut').checked = true;
    }
    render();
  });
  tools.querySelector('#home').addEventListener('click', () => {
    state.exploded = false;
    state.solo = false;
    state.selected = null;
    view.reset();
    render();
  });
  side.querySelector('#regions').addEventListener('click', (e) => {
    const button = e.target.closest('button');
    if (!button) return;
    state.selected = button.dataset.id;
    render();
  });
  side.querySelector('#space-list').addEventListener('click', (e) => {
    const button = e.target.closest('button');
    if (!button) return;
    state.selected = button.dataset.name;
    state.solo = false;
    render();
  });
  side.querySelector('#vpresets').addEventListener('click', (e) => {
    const button = e.target.closest('button');
    if (!button) return;
    state.preset = { kind: button.dataset.kind, axis: Number(button.dataset.axis) };
    state.vertPick = null;
    applyPreset();
    render();
  });
  side.querySelector('#vslide').addEventListener('input', (e) => {
    state.presetValue[state.preset.kind] = Number(e.target.value);
    state.vertPick = null;
    applyPreset();
    syncPreset();
    drawPicker(modelById(state.id));
    queueRender();
  });
  const tri = side.querySelector('#vtri');
  const pointerW = (e) => {
    const box = tri.getBoundingClientRect();
    const { width, height } = tri.viewBox.baseVal;
    const x = ((e.clientX - box.left) / box.width) * width;
    const y = ((e.clientY - box.top) / box.height) * height;
    return fromXY((x - PICK.origin[0]) / PICK.scale, (PICK.origin[1] - y) / PICK.scale);
  };
  let grabbed = null;
  tri.addEventListener('pointerdown', (e) => {
    const w = pointerW(e);
    const gap = (end) => Math.hypot(...state[end].map((v, k) => v / 100 - w[k]));
    grabbed = gap('p1') <= gap('p2') ? 'p1' : 'p2';
    tri.setPointerCapture(e.pointerId);
    moveEnd(grabbed, w);
  });
  tri.addEventListener('pointermove', (e) => {
    if (grabbed) moveEnd(grabbed, pointerW(e));
  });
  for (const type of ['pointerup', 'pointercancel']) {
    tri.addEventListener(type, () => {
      grabbed = null;
    });
  }
  bindCompositionFields(side, (kind, values) => {
    if (kind === 'alloy') {
      stopIsoAnim();
      state.alloyCustom = true;
      state.alloy = values;
    }
    if (kind === 'section') {
      state.p1 = values[0];
      state.p2 = values[1];
      state.preset = null;
      state.vertPick = null;
    }
    render();
  });
  svg.addEventListener('click', (e) => {
    if (state.mode !== 'vert' || state.error) return;
    let ptX;
    let ptY;
    const ctm = svg.getScreenCTM?.();
    if (ctm) {
      const pt = svg.createSVGPoint();
      pt.x = e.clientX;
      pt.y = e.clientY;
      const mapped = pt.matrixTransform(ctm.inverse());
      ptX = mapped.x;
      ptY = mapped.y;
    } else {
      const rect = svg.getBoundingClientRect();
      if (!(rect.width > 0 && rect.height > 0)) return;
      ptX = ((e.clientX - rect.left) / rect.width) * 640;
      ptY = ((e.clientY - rect.top) / rect.height) * 640;
    }
    if (!vertPlot) return;
    const { left, top, plotW, plotH } = vertPlot;
    if (ptX < left || ptX > left + plotW || ptY < top || ptY > top + plotH) return;
    const s = Math.min(1, Math.max(0, (ptX - left) / plotW));
    const T = Math.min(1, Math.max(0, 1 - (ptY - top) / plotH));
    state.vertPick = { s, T };
    render();
  });

  const canvasEl = view.renderer.domElement;
  const raycaster = new THREE.Raycaster();
  const pointerNdc = (e) => {
    const rect = canvasEl.getBoundingClientRect();
    return {
      rect,
      ndc: new THREE.Vector2(
        ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1,
        -((e.clientY - rect.top) / Math.max(rect.height, 1)) * 2 + 1,
      ),
    };
  };
  const showDragHud = (e, text) => {
    const sr = stage.getBoundingClientRect();
    dragHud.textContent = text;
    dragHud.hidden = false;
    const x = Math.min(Math.max(8, e.clientX - sr.left + 12), Math.max(8, sr.width - 130));
    const y = Math.min(Math.max(8, e.clientY - sr.top - 28), Math.max(8, sr.height - 28));
    dragHud.style.left = `${x}px`;
    dragHud.style.top = `${y}px`;
  };
  const onCanvasPointerDownCapture = (e) => {
    if (state.mode !== 'space' || !state.dragHandles.length || e.button !== 0) return;
    const { rect, ndc } = pointerNdc(e);
    if (!(rect.width > 0 && rect.height > 0)) return;
    raycaster.setFromCamera(ndc, view.camera);
    const hit = raycaster.intersectObjects(state.dragHandles, false)[0];
    if (!hit) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    stopIsoAnim();
    const { dragKey, dragPos, dragLabel } = hit.object.userData;
    const p0 = new THREE.Vector3(dragPos[0], dragPos[1], dragPos[2]).project(view.camera);
    const p1 = new THREE.Vector3(dragPos[0], dragPos[1], dragPos[2] + 0.1).project(view.camera);
    const pxPerUpZ = ((p1.y - p0.y) * rect.height) / 2;
    const dzPerUpPx = (0.1 / Math.max(12, Math.abs(pxPerUpZ))) * Math.sign(pxPerUpZ || 1);
    const startT = getModelTemps(state.id)?.[dragKey] ?? dragPos[2];
    view.controls.enabled = false;
    state.activeDrag = { key: dragKey, label: dragLabel, startY: e.clientY, startT, dzPerUpPx, pointerId: e.pointerId };
    state.hoveredKey = dragKey;
    try { canvasEl.setPointerCapture(e.pointerId); } catch {}
    canvasEl.style.cursor = 'ns-resize';
    showDragHud(e, `${dragLabel} = ${startT.toFixed(2)}`);
  };
  const onCanvasPointerMove = (e) => {
    if (state.activeDrag) {
      e.stopImmediatePropagation();
      const drag = state.activeDrag;
      const raw = drag.startT + (drag.startY - e.clientY) * drag.dzPerUpPx;
      const res = setModelTemps(state.id, { [drag.key]: raw }, drag.key);
      flushAllCaches();
      const val = res?.[drag.key] ?? raw;
      showDragHud(e, `${drag.label} = ${val.toFixed(2)}`);
      syncParamBox();
      queueRender();
      return;
    }
    if (state.mode !== 'space' || !state.dragHandles.length || e.buttons !== 0) {
      if (state.hoveredKey) {
        state.hoveredKey = null;
        if (state.dragHalo) {
          state.dragHalo.visible = false;
          view.paint();
        }
        canvasEl.style.cursor = '';
      }
      return;
    }
    const { rect, ndc } = pointerNdc(e);
    if (!(rect.width > 0 && rect.height > 0)) return;
    raycaster.setFromCamera(ndc, view.camera);
    const hit = raycaster.intersectObjects(state.dragHandles, false)[0];
    const nextKey = hit ? hit.object.userData.dragKey : null;
    canvasEl.style.cursor = hit ? 'ns-resize' : '';
    if (nextKey !== state.hoveredKey) {
      state.hoveredKey = nextKey;
      if (state.dragHalo) {
        if (hit) {
          state.dragHalo.position.set(...hit.object.userData.dragPos);
          state.dragHalo.visible = true;
        } else {
          state.dragHalo.visible = false;
        }
        view.paint();
      }
    }
  };
  const endCanvasDrag = () => {
    if (!state.activeDrag) return;
    const pid = state.activeDrag.pointerId;
    state.activeDrag = null;
    view.controls.enabled = true;
    try { canvasEl.releasePointerCapture(pid); } catch {}
    dragHud.hidden = true;
    canvasEl.style.cursor = '';
    render();
  };
  const onCanvasSelect = (e) => {
    if (state.mode !== 'space' || !root || state.activeDrag) return;
    const { rect, ndc } = pointerNdc(e);
    if (!(rect.width > 0 && rect.height > 0)) return;
    raycaster.setFromCamera(ndc, view.camera);
    const hit = raycaster.intersectObjects(root.children, true).find((row) => row.object.userData.regionId && !String(row.object.userData.regionId).startsWith('cut-'));
    if (!hit) return;
    state.selected = hit.object.userData.regionId;
    render();
  };
  canvasEl.addEventListener('pointerdown', onCanvasPointerDownCapture, { capture: true });
  canvasEl.addEventListener('pointermove', onCanvasPointerMove, { capture: true });
  canvasEl.addEventListener('pointerup', endCanvasDrag, { capture: true });
  canvasEl.addEventListener('pointercancel', endCanvasDrag, { capture: true });
  canvasEl.addEventListener('pointerdown', onCanvasSelect);
  let vertBoxKey = '';
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => {
    if (state.mode !== 'vert') return;
    const box = svg.getBoundingClientRect();
    const next = `${Math.round(box.width)}x${Math.round(box.height)}`;
    if (next === vertBoxKey) return;
    vertBoxKey = next;
    queueRender();
  }) : null;
  ro?.observe(svg);
  const off = onTheme(render);
  render();

  return {
    destroy() {
      off();
      ro?.disconnect();
      stopIsoAnim();
      cancelAnimationFrame(queued);
      canvasEl.removeEventListener('pointerdown', onCanvasPointerDownCapture, { capture: true });
      canvasEl.removeEventListener('pointermove', onCanvasPointerMove, { capture: true });
      canvasEl.removeEventListener('pointerup', endCanvasDrag, { capture: true });
      canvasEl.removeEventListener('pointercancel', endCanvasDrag, { capture: true });
      canvasEl.removeEventListener('pointerdown', onCanvasSelect);
      clearRoot();
      view.dispose();
      svg.remove();
      dragHud.remove();
      badge.remove();
      legend.remove();
      tools.remove();
      side.replaceChildren();
    },
    capture() {
      if (state.mode === 'space') return view.capture(2);
      return svg;
    },
  };
}
