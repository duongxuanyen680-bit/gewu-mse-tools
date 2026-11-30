import * as THREE from 'three';
import {
  assertDirection,
  assertPlane,
  basalLines,
  cellOf,
  cubicD,
  cellPoint,
  directionFacts,
  directionGuides,
  fracInCell,
  dir3to4,
  dir4to3,
  formatIndexPart,
  formatIntercept,
  formatMeasure,
  formatMiller,
  gradeCrystal,
  hexD,
  interceptPlane,
  parseIndices,
  placeDirection,
  plane3to4,
  plane4to3,
  planeCut,
  SITE_COVER_A,
  trainingPool,
} from '../core/crystal.js';
import { gcdAll } from '../core/geom.js';
import { createView, lineGeom, meshArrow } from '../scene.js';
import { explainIndexError, normalizeIndexText, showBars, stageTools, tool } from '../ui.js';
import { cssVar, onTheme, themeNow } from '../theme.js';

const POSES = {
  ref: {
    cubic: { position: [2.45, 3.05, 1.9], zoom: 1.38 },
    hex: { position: [2.45, -3.05, 1.9], zoom: 0.92 },
  },
  mirror: {
    cubic: { position: [2.45, -3.05, 1.9], zoom: 1.38 },
    hex: { position: [2.45, 3.05, 1.9], zoom: 0.92 },
  },
  normal: {
    cubic: { position: [2.15, 2.15, 2.15], zoom: 1.62 },
    hex: { position: [1.8, -2.4, 2.2], zoom: 1.05 },
  },
};

const EXAMPLES = {
  cubic: {
    plane: ['1 1 1', '1 1 0', '2 1 0', '1 -1 0'],
    direction: ['1 0 0', '1 1 0', '1 1 1', '1 -1 0'],
  },
  hex: {
    plane: ['0 0 0 1', '1 0 -1 0', '1 1 -2 0'],
    direction: ['2 -1 -1 0', '1 1 -2 0', '0 0 0 1'],
  },
};

const HINT = {
  cubic: {
    plane: '输入 3 个整数 h k l，支持空格、逗号或连写（如 1 1 1、1 -1 0）。',
    direction: '输入 3 个指数 u v w，支持分数，自动约成互质整数（如 1/2 1 0）。',
  },
  hex: {
    plane: '输入四指数 h k i l（须满足 h + k + i = 0）或三指数 h k l，空格或逗号分隔。',
    direction: '输入四指数 u v t w（须满足 u + v + t = 0）或三指数 u v w，空格或逗号分隔。',
  },
};

const ANSWER_PLACEHOLDER = {
  cubic: { plane: '例如 1 1 1', direction: '例如 1 1 0' },
  hex: { plane: '例如 1 0 -1 0', direction: '例如 2 -1 -1 0' },
};

function showMeasure(value) {
  const text = formatMeasure(value);
  if (text === '-') return '—';
  return text.startsWith('-') ? `−${text.slice(1)}` : text;
}

function fracText(value) {
  if (Math.abs(value) < 1e-6) return '0';
  const sign = value < 0 ? '−' : '';
  const abs = Math.abs(value);
  const nearest = Math.round(abs);
  if (Math.abs(abs - nearest) < 1e-6) return `${sign}${nearest}`;
  for (let den = 2; den <= 12; den++) {
    const num = Math.round(abs * den);
    if (Math.abs(abs - num / den) < 1e-6) return `${sign}${num}/${den}`;
  }
  return `${sign}${formatMeasure(abs)}`;
}

function axisDot(idx, frac) {
  return idx[0] * frac[0] + idx[1] * frac[1] + idx[2] * frac[2];
}

// 坐标轴恒为右手正向基矢，标签不随指数翻转。负指数只把原点 O 移到别的顶点，截距落在箭头反向就读作负值。
export function frameAxes(cell) {
  const hex = cell.kind === 'hex';
  const [a1, a2, c] = cell.basis;
  const axes = [
    { name: hex ? 'a₁' : 'x', vector: a1, tint: ['--pack-dir', '#6aa9e9', '#2f70b7'], nudge: [0.02, -0.01, -0.042] },
    { name: hex ? 'a₂' : 'y', vector: a2, tint: ['--plane', '#5fc6b4', '#0e7466'], nudge: [-0.01, 0.03, -0.04] },
    { name: hex ? 'c' : 'z', vector: c, tint: ['--muted', '#8a94a3', '#56606d'], nudge: [-0.07, 0.008, 0.02], up: true },
  ];
  // 六方补画 a₃ = −(a₁ + a₂)，四指数里的 i 就是它上面的截距。
  if (hex) {
    axes.push({ name: 'a₃', vector: a1.map((v, i) => -(v + a2[i])), tint: ['--tetra', '#ac88f4', '#7c5ac5'], nudge: [0.02, 0.02, -0.042] });
  }
  return axes;
}

export function interceptFracs(cell, plane, level) {
  const scale = level - axisDot(plane.idx, plane.origin);
  if (Math.abs(scale) < 1e-8) return [];
  const [h, k, l] = plane.idx;
  // 六方也标出 a₃ = −(a₁ + a₂) 上的截点，指数 i = −(h + k)。
  const axes = [[h, [1, 0, 0]], [k, [0, 1, 0]], [l, [0, 0, 1]]];
  if (cell.kind === 'hex') axes.push([-(h + k), [-1, -1, 0]]);
  const out = [];
  for (const [n, axis] of axes) {
    if (n === 0) continue;
    const frac = plane.origin.map((o, i) => o + (axis[i] * scale) / n);
    if (!fracInCell(cell, frac)) continue;
    const onVertex = cell.vertices.some((vertex) => vertex.frac.every((c, k) => Math.abs(c - frac[k]) < 1e-4));
    if (onVertex) continue;
    out.push(frac);
  }
  return out;
}

// ch02：页面注明晶面模块用的示意轴比。间距仍按式 (2.10) 用 a 和 c，不改成 1.633。
export const HEX_AXIS_NOTE = '示意轴比 c/a = 1.6；理想密排为 1.633';

// hex：按 a₁ a₂ a₃ c 给四个截距。a₃ = −(a₁ + a₂)，所以 a₃ 上的截距是 scale / i，i = −(h + k)。
export function interceptText(plane, level, hex = false) {
  const scale = level - axisDot(plane.idx, plane.origin);
  const [h, k, l] = plane.idx;
  const idx = hex ? [h, k, -(h + k), l] : plane.idx;
  return idx.map((n) => formatIntercept(n === 0 ? Infinity : scale / n)).join(' ');
}

function inputIntegers(raw) {
  const body = normalizeIndexText(raw)
    .replace(/[()[\]⟨⟩<>{}]/g, ' ')
    .trim();
  if (!body) return null;
  const token = (part) => {
    const m = part.match(/^([+-]?)(\d+)(\u0305)?$/);
    if (!m || (m[1] === '-' && m[3])) return null;
    const n = Number(m[2]);
    return (m[1] === '-' || m[3]) ? -n : n;
  };
  if (/\s/.test(body)) {
    const parts = body.split(/\s+/).filter(Boolean).map(token);
    if (parts.some((n) => n == null)) return null;
    return parts;
  }
  const parts = [];
  let i = 0;
  while (i < body.length) {
    let sign = 1;
    if (body[i] === '-' || body[i] === '+') {
      sign = body[i] === '-' ? -1 : 1;
      i += 1;
    }
    if (!/[0-9]/.test(body[i] || '')) return null;
    let n = sign * Number(body[i]);
    i += 1;
    if (body[i] === '\u0305') {
      if (sign < 0) return null;
      n = -Math.abs(n);
      i += 1;
    }
    if (body[i] === '/') return null;
    parts.push(n);
  }
  return parts;
}

// core 只把 U+0305 当负号。页面印的是 U+0304、全角字符与逗号，先规整再解析。
export function readIndices(text) {
  const normalized = normalizeIndexText(text);
  try {
    return parseIndices(normalized);
  } catch (err) {
    throw new Error(explainIndexError(text, normalized, err));
  }
}

export function indexLabel(idx, system, kind) {
  let text;
  if (system === 'hex' && kind === 'plane') {
    const four = idx.length === 4 ? idx : plane3to4(idx);
    text = formatMiller(four, 'plane');
  } else if (system === 'hex' && kind === 'direction' && idx.length === 4) {
    text = formatMiller(idx, 'direction');
  } else {
    text = formatMiller(idx, kind);
  }
  return showBars(text);
}

function wasReduced(raw, idx) {
  const parts = inputIntegers(raw);
  if (!parts || !idx || parts.length !== idx.length) return false;
  return gcdAll(parts.map((n) => Math.abs(n))) > 1;
}

export function drawNotices(raw, idx, kind, shown) {
  const bits = [];
  const trimmed = normalizeIndexText(raw).trim();
  if (kind === 'plane') {
    if (trimmed.startsWith('[')) bits.push('方括号是晶向写法，当前按晶面读取。');
    else if (/^[⟨<]/.test(trimmed)) bits.push('尖括号表示晶向族，当前按单个晶面读取。');
    else if (trimmed.startsWith('{')) bits.push('花括号表示晶面族，当前只绘出其中一个晶面。');
  }
  if (kind === 'direction') {
    if (trimmed.startsWith('(')) bits.push('圆括号是晶面写法，当前按晶向读取。');
    else if (/^[⟨<]/.test(trimmed)) bits.push('尖括号表示晶向族，当前只绘出其中一条晶向。');
    else if (trimmed.startsWith('{')) bits.push('花括号表示晶面族，当前按单个晶向读取。');
  }
  if (idx && wasReduced(trimmed, idx)) bits.push(`已约成 ${shown || showBars(formatMiller(idx, kind))}`);
  return bits.join('');
}

function componentText(uvw) {
  return showBars(uvw.map(formatIndexPart).join(' '));
}

function tag(text, color, scale) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, 128, 128);
  g.font = '600 72px Inter, "Segoe UI", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = color;
  g.fillText(text, 64, 68);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map, transparent: true, depthTest: false, depthWrite: false,
  }));
  sprite.scale.setScalar(scale);
  sprite.renderOrder = 60;
  return sprite;
}

export async function mount(stage, side) {
  const view = createView(stage, {
    target: [0, 0, 0],
    position: [2.45, 3.05, 1.9],
    projection: 'ortho',
    orthoSize: 3.25,
    zoom: 1.38,
    label: '晶面与晶向三维晶胞模型',
  });
  view.controls.enablePan = false;
  view.controls.rotateSpeed = 0.72;
  view.controls.zoomSpeed = 0.85;
  for (const child of view.scene.children) {
    if (child.isLight) child.visible = false;
  }
  const hemi = new THREE.HemisphereLight(0xffffff, 0xb7c3ca, 1.55);
  const key = new THREE.DirectionalLight(0xffffff, 2.1);
  key.position.set(3, 4, 5);
  const fill = new THREE.DirectionalLight(0xd8f2ed, 0.8);
  fill.position.set(-4, -2, 3);
  view.scene.add(hemi, key, fill);

  const dotGeom = new THREE.SphereGeometry(1, 18, 12);
  let root = null;
  const state = {
    workflow: 'draw',
    kind: 'plane',
    system: 'cubic',
    auto: true,
    pose: 'ref',
    correct: 0,
    total: 0,
    streak: 0,
    number: 0,
    secret: null,
    revealed: false,
    recent: [],
  };

  side.innerHTML = `
    <h2>晶面与晶向</h2>
    <section>
      <div class="sec-title">学习方式</div>
      <div class="seg cols-2" id="workflow">
        <button type="button" data-workflow="draw" aria-pressed="true">自由绘图</button>
        <button type="button" data-workflow="quiz" aria-pressed="false">识图训练</button>
      </div>
    </section>
    <div class="pair">
      <section>
        <div class="sec-title">对象</div>
        <div class="seg cols-2" id="kind">
          <button type="button" data-kind="plane" aria-pressed="true">晶面</button>
          <button type="button" data-kind="direction" aria-pressed="false">晶向</button>
        </div>
      </section>
      <section>
        <div class="sec-title">晶系</div>
        <div class="seg cols-2" id="system">
          <button type="button" data-system="cubic" aria-pressed="true">立方</button>
          <button type="button" data-system="hex" aria-pressed="false">六方</button>
        </div>
      </section>
    </div>
    <p class="callout" id="ca-note" hidden></p>
    <section id="quiz" class="readout" hidden>
      <div class="quiz-head">
        <div>
          <div class="readout-kicker" id="qnum">第 1 题</div>
          <strong id="qprompt">看图写出指数</strong>
        </div>
        <div class="score"><b id="score">0 / 0</b><div class="readout-sub" id="streak">连对 0</div></div>
      </div>
      <label class="sec-title" for="answer">你的答案</label>
      <div class="entry">
        <input id="answer" type="text" autocomplete="off" spellcheck="false" placeholder="例如 1 1 1" />
        <button type="button" class="primary" id="submit">提交</button>
      </div>
      <p class="hint" id="qhint"></p>
      <p class="hint" id="coords" hidden></p>
      <p class="feedback" id="feedback" data-state="idle" aria-live="polite">尚未核对</p>
      <div class="row">
        <button type="button" class="choice" id="next">换一题</button>
        <button type="button" class="choice" id="clear">清空成绩</button>
      </div>
    </section>
    <section id="draw">
      <label class="sec-title" for="idx">指数</label>
      <div class="entry">
        <input id="idx" type="text" value="1 1 1" autocomplete="off" spellcheck="false" />
        <button type="button" class="primary" id="redraw">重绘</button>
      </div>
      <p class="hint" id="hint"></p>
      <p class="callout warn" id="draw-note" hidden></p>
      <div class="chips" id="chips" aria-label="常用指数"></div>
    </section>
    <section id="layer-row">
      <label class="sec-title" for="layer">层位</label>
      <div class="entry">
        <input id="layer" type="number" step="1" value="1" />
        <button type="button" class="choice" id="auto" aria-pressed="true">自动</button>
      </div>
    </section>
    <section class="readout" id="readout" aria-live="polite">
      <div class="status"><span class="dot" id="dot"></span><span id="status">等待绘制</span></div>
      <dl class="metrics">
        <div><dt id="m1">层位</dt><dd id="v1">—</dd></div>
        <div><dt id="m2">间距</dt><dd id="v2">—</dd></div>
        <div><dt id="m3">顶点</dt><dd id="v3">—</dd></div>
        <div class="wide" id="intercept-row"><dt id="m4">截距</dt><dd id="v4">—</dd></div>
      </dl>
    </section>
    <p class="error" id="err" role="alert"></p>
  `;

  const badge = document.createElement('div');
  badge.className = 'plate';
  badge.innerHTML = '<strong id="c-plate-title"></strong><span id="c-plate-meta"></span>';
  const legend = document.createElement('div');
  legend.className = 'stage-legend';
  legend.innerHTML = `
    <span><i class="swatch" data-swatch="--cell"></i>晶胞</span>
    <span><i class="swatch" data-swatch="--plane"></i>晶面</span>
    <span><i class="swatch" data-swatch="--direction"></i>晶向</span>
  `;
  const tools = stageTools(tool('reset', '复位视角', 'reset'));
  stage.append(badge, legend, tools);

  let revealedPlate = { title: '晶面与晶向', meta: '', aria: '晶面与晶向三维晶胞模型' };
  function setPlate(title, meta, aria) {
    badge.querySelector('#c-plate-title').textContent = title;
    badge.querySelector('#c-plate-meta').textContent = meta;
    if (aria) view.setLabel(aria);
  }

  const err = side.querySelector('#err');
  const idxInput = side.querySelector('#idx');
  const layerInput = side.querySelector('#layer');

  function syncSeg(id, attr, value) {
    for (const button of side.querySelector(`#${id}`).querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button.dataset[attr] === value));
    }
  }

  function paintLegend() {
    for (const sw of legend.querySelectorAll('[data-swatch]')) sw.style.background = cssVar(sw.dataset.swatch);
  }

  function applyPose() {
    const spec = (POSES[state.pose] || POSES.ref)[state.system];
    const cam = view.camera;
    cam.up.set(0, 0, 1);
    cam.position.set(spec.position[0], spec.position[1], spec.position[2]);
    cam.zoom = spec.zoom;
    cam.lookAt(0, 0, 0);
    view.controls.target.set(0, 0, 0);
    cam.updateProjectionMatrix();
    view.controls.update();
    view.paint();
  }

  function clearRoot() {
    if (!root) return;
    view.scene.remove(root);
    root.traverse((obj) => {
      if (obj.geometry && obj.geometry !== dotGeom) obj.geometry.dispose();
      const mats = obj.material ? [].concat(obj.material) : [];
      for (const mat of mats) {
        mat.map?.dispose();
        mat.dispose?.();
      }
    });
    root = null;
  }

  function sphere(parent, at, radius, color, extra = {}) {
    const mesh = new THREE.Mesh(dotGeom, new THREE.MeshStandardMaterial({
      color, roughness: 0.44, metalness: 0.02, ...extra,
    }));
    mesh.scale.setScalar(radius);
    mesh.position.set(at[0], at[1], at[2]);
    parent.add(mesh);
    return mesh;
  }

  function metrics(a, b, c, d, e, f) {
    side.querySelector('#m1').textContent = a;
    side.querySelector('#v1').textContent = b;
    side.querySelector('#m2').textContent = c;
    side.querySelector('#v2').textContent = d;
    side.querySelector('#m3').textContent = e;
    side.querySelector('#v3').textContent = f;
  }

  function showIntercept(text) {
    const row = side.querySelector('#intercept-row');
    row.hidden = text == null;
    if (text != null) side.querySelector('#v4').textContent = text;
  }

  function setStatus(text, bad) {
    side.querySelector('#status').textContent = text;
    side.querySelector('#dot').classList.toggle('bad', bad);
  }

  function threeOf(idx) {
    if (state.system !== 'hex') return idx;
    if (state.kind === 'plane') return idx.length === 4 ? plane4to3(idx) : idx;
    return idx.length === 4 ? dir4to3(idx) : idx;
  }

  function labelOf(idx) {
    return indexLabel(idx, state.system, state.kind);
  }

  function paintNotes(raw, idx) {
    const ca = side.querySelector('#ca-note');
    const hex = state.system === 'hex';
    ca.hidden = !hex;
    ca.textContent = hex ? HEX_AXIS_NOTE : '';
    const note = side.querySelector('#draw-note');
    if (state.workflow === 'quiz') {
      note.hidden = true;
      note.textContent = '';
      return;
    }
    const text = drawNotices(raw, idx, state.kind, idx ? labelOf(idx) : undefined);
    note.hidden = !text;
    note.textContent = text;
  }

  function refreshChips() {
    const host = side.querySelector('#chips');
    host.replaceChildren();
    for (const value of EXAMPLES[state.system][state.kind]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = labelOf(parseIndices(value));
      button.addEventListener('click', () => {
        idxInput.value = value;
        state.auto = true;
        draw();
      });
      host.appendChild(button);
    }
  }

  function showSections() {
    const quiz = state.workflow === 'quiz';
    side.querySelector('#quiz').hidden = !quiz;
    side.querySelector('#draw').hidden = quiz;
    // 训练里判分后才放出读数（截距、分量），答前不剧透。
    side.querySelector('#readout').hidden = quiz && !state.revealed;
    side.querySelector('#layer-row').hidden = quiz || state.kind !== 'plane';
    side.querySelector('#hint').textContent = HINT[state.system][state.kind];
    side.querySelector('#answer').placeholder = ANSWER_PLACEHOLDER[state.system][state.kind];
  }

  function drawCell(parent, cell, frame) {
    const dark = themeNow() === 'dark';
    const edge = cssVar('--cell') || (dark ? '#d5dae2' : '#232a33');
    for (const [i, j] of cell.edges) parent.add(lineGeom([cell.vertices[i].pos, cell.vertices[j].pos], edge));
    const radius = cell.kind === 'hex' ? 0.026 : 0.024;
    for (const vertex of cell.vertices) sphere(parent, vertex.pos, radius, '#ffffff', { roughness: 0.32, metalness: 0, emissive: 0x1a1a1a, emissiveIntensity: 0.15 });
    const gridColor = cssVar(dark ? '--line-strong' : '--line') || (dark ? '#364252' : '#cfd5dc');
    for (const [a, b] of basalLines(cell)) {
      const grid = lineGeom([a, b], gridColor);
      grid.material.transparent = true;
      grid.material.opacity = dark ? 0.55 : 0.7;
      parent.add(grid);
    }
    const originFrac = frame?.origin || [0, 0, 0];
    const origin = cellPoint(cell, originFrac);
    const originLabel = tag('O', cssVar('--ink') || (dark ? '#e8ebf0' : '#141a21'), cell.kind === 'hex' ? 0.12 : 0.088);
    originLabel.position.set(origin[0] + 0.01, origin[1] + 0.018, origin[2] - 0.068);
    parent.add(originLabel);
    const scale = cell.kind === 'hex' ? 0.36 : 0.22;
    const labelScale = cell.kind === 'hex' ? 0.12 : 0.09;
    for (const axis of frameAxes(cell)) {
      const [cssName, darkColor, lightColor] = axis.tint;
      const color = cssVar(cssName) || (dark ? darkColor : lightColor);
      const dir = axis.vector.map((v) => v / (Math.hypot(...axis.vector) || 1));
      const tip = origin.map((v, i) => v + dir[i] * scale);
      const arrow = meshArrow(origin, tip, color, 0.005, 0.0065);
      if (arrow) parent.add(arrow);
      const label = tag(axis.name, color, labelScale);
      const along = axis.up ? 0.62 : 0.85;
      label.position.set(
        origin[0] + dir[0] * scale * along + axis.nudge[0],
        origin[1] + dir[1] * scale * along + axis.nudge[1],
        origin[2] + dir[2] * scale * along + axis.nudge[2],
      );
      parent.add(label);
    }
  }

  function addPlane(parent, cell, hkl, frame) {
    const plane = frame || interceptPlane(hkl, state.system);
    let picked;
    if (state.auto) {
      picked = plane.level;
      layerInput.value = String(picked);
    } else {
      const rawLayer = layerInput.value.trim();
      picked = rawLayer === '' ? Number.NaN : Number(rawLayer);
      if (!Number.isFinite(picked)) {
        const layerError = new Error('层位要是数字');
        layerError.field = 'layer';
        throw layerError;
      }
    }
    const originNote = plane.shifted ? `，原点移至 (${plane.origin.map((n) => fracText(n)).join(', ')})` : '';
    const sysName = state.system === 'cubic' ? '立方' : '六方';
    showIntercept(interceptText(plane, picked, state.system === 'hex'));
    const cut = planeCut(cell, plane.idx, picked);
    if (cut.points.length < 3) {
      setStatus(`这一层在晶胞内未切出面${originNote}`, true);
      metrics('层位', showMeasure(picked), '间距', '—', '顶点', String(cut.points.length));
      revealedPlate = {
        title: `${sysName}晶面 ${labelOf(state.system === 'hex' ? plane3to4(hkl) : hkl)}`,
        meta: `第 ${showMeasure(picked)} 层未切出面`,
        aria: `${sysName}晶面三维晶胞模型`,
      };
      return;
    }
    const geom = new THREE.BufferGeometry();
    const center = cut.points.reduce((s, p) => [s[0] + p[0], s[1] + p[1], s[2] + p[2]], [0, 0, 0]).map((v) => v / cut.points.length);
    geom.setAttribute('position', new THREE.Float32BufferAttribute([center, ...cut.points].flat(), 3));
    const index = [];
    for (let i = 1; i <= cut.points.length; i++) index.push(0, i, i === cut.points.length ? 1 : i + 1);
    geom.setIndex(index);
    geom.computeVertexNormals();
    const dark = themeNow() === 'dark';
    const planeColor = cssVar('--plane') || (dark ? '#5fc6b4' : '#0e7466');
    parent.add(new THREE.Mesh(geom, new THREE.MeshPhysicalMaterial({
      color: planeColor,
      roughness: 0.52,
      metalness: 0.03,
      transparent: true,
      opacity: 0.54,
      side: THREE.DoubleSide,
      depthWrite: false,
    })));
    parent.add(lineGeom([...cut.points, cut.points[0]], planeColor));
    const radius = cell.kind === 'hex' ? 0.026 : 0.024;
    for (const frac of interceptFracs(cell, plane, picked)) {
      sphere(parent, cellPoint(cell, frac), radius, '#ffffff', { roughness: 0.32, metalness: 0, emissive: 0x1a1a1a, emissiveIntensity: 0.15 });
    }
    const shown = state.system === 'hex' ? (hkl.length === 4 ? hkl : plane3to4(hkl)) : hkl;
    const spacing = state.system === 'hex' ? hexD(shown, 1, SITE_COVER_A) : cubicD(hkl, 1);
    const label = showBars(formatMiller(state.system === 'hex' ? plane3to4(hkl) : hkl, 'plane'));
    setStatus(`绘出晶面 ${label}${originNote}`, false);
    metrics('层位', showMeasure(picked), '间距', `${showMeasure(spacing)} a`, '顶点', String(cut.points.length));
    revealedPlate = {
      title: `${sysName}晶面 ${label}`,
      meta: `层位 ${showMeasure(picked)} · 间距 ${showMeasure(spacing)} a`,
      aria: `${sysName}晶面 ${label} 三维晶胞模型`,
    };
  }

  function addDirection(parent, cell, shown) {
    const facts = directionFacts(state.system, shown, SITE_COVER_A);
    const placed = placeDirection(cell, facts.uvw);
    const sysName = state.system === 'cubic' ? '立方' : '六方';
    showIntercept(null);
    if (!placed) {
      setStatus('该晶向无法放入晶胞', true);
      metrics('|r|', '—', '分量', '—', '起点', '—');
      revealedPlate = { title: `${sysName}晶向`, meta: '无法放入晶胞', aria: `${sysName}晶向三维晶胞模型` };
      return;
    }
    const uvw = facts.uvw;
    const dark = themeNow() === 'dark';
    const color = cssVar('--direction') || (dark ? '#e88a62' : '#b8532c');
    const arrow = meshArrow(placed.start, placed.end, color, 0.01, 0.012, { depthTest: false });
    if (arrow) {
      arrow.renderOrder = 30;
      parent.add(arrow);
    }
    const guide = cssVar('--muted') || (dark ? '#8a94a3' : '#56606d');
    const guides = directionGuides(cell, placed, uvw);
    for (const [a, b] of guides.lines) {
      const line = lineGeom([a, b], guide, { dashed: true });
      line.material.transparent = true;
      line.material.opacity = 0.62;
      parent.add(line);
    }
    for (const mark of guides.marks) {
      sphere(parent, mark, 0.018, guide, { roughness: 0.62, transparent: true, opacity: 0.78 });
    }
    const tip = sphere(parent, placed.end, 0.019, cssVar('--kink') || (dark ? '#efb95a' : '#a8790f'));
    tip.material.depthTest = false;
    const moved = placed.translated ? '，起点已移进晶胞' : '';
    const dirLabel = showBars(formatMiller(shown, 'direction'));
    setStatus(`绘出晶向 ${dirLabel}${moved}`, false);
    metrics(
      '|r|',
      `${showMeasure(facts.length)} a`,
      '分量',
      componentText(uvw),
      '起点',
      `(${placed.startFrac.map(fracText).join(', ')})`,
    );
    revealedPlate = {
      title: `${sysName}晶向 ${dirLabel}`,
      meta: `|r| = ${showMeasure(facts.length)} a`,
      aria: `${sysName}晶向 ${dirLabel} 三维晶胞模型`,
    };
    if (state.workflow === 'quiz') {
      const coords = side.querySelector('#coords');
      coords.hidden = false;
      coords.textContent = `端点坐标（${state.system === 'hex' ? 'a₁, a₂, c' : 'x, y, z'}）：从 (${placed.startFrac.map(fracText).join(', ')}) 指向 (${placed.endFrac.map(fracText).join(', ')})`;
    }
  }

  function draw(resetView = false) {
    side.querySelector('#auto').setAttribute('aria-pressed', String(state.auto));
    side.querySelector('#readout').style.borderTopColor = state.kind === 'direction' ? 'var(--direction)' : '';
    err.textContent = '';
    idxInput.removeAttribute('aria-invalid');
    layerInput.removeAttribute('aria-invalid');
    paintLegend();
    clearRoot();
    root = new THREE.Group();
    const cell = cellOf(state.system, 1, SITE_COVER_A);
    view.scene.add(root);
    let framed = false;
    let parsed = null;
    let accepted = false;
    const sysName = state.system === 'cubic' ? '立方' : '六方';
    const kindName = state.kind === 'plane' ? '晶面' : '晶向';
    const raw = state.workflow === 'quiz' ? (state.secret || []).join(' ') : idxInput.value;
    try {
      const idx = readIndices(raw);
      parsed = idx;
      if (state.kind === 'plane') assertPlane(idx, state.system);
      else assertDirection(idx, state.system);
      const hkl = threeOf(idx);
      const frame = state.kind === 'plane' ? interceptPlane(idx, state.system) : null;
      drawCell(root, cell, frame);
      framed = true;
      if (state.kind === 'plane') addPlane(root, cell, hkl, frame);
      else addDirection(root, cell, idx);
      accepted = true;
      if (state.workflow === 'quiz' && !state.revealed) {
        setPlate(`识图训练 · 第 ${state.number} 题`, `看图写出${sysName}${kindName}指数`, `${sysName}${kindName}识图训练三维晶胞模型`);
      } else {
        setPlate(revealedPlate.title, revealedPlate.meta, revealedPlate.aria);
      }
    } catch (e) {
      if (!framed) drawCell(root, cell);
      setStatus(e.message, true);
      setPlate(`${sysName}${kindName}`, '等待输入有效指数', `${sysName}${kindName}三维晶胞模型`);
      if (state.kind === 'plane') {
        metrics('层位', '—', '间距', '—', '顶点', '—');
        showIntercept('—');
      } else {
        metrics('|r|', '—', '分量', '—', '起点', '—');
        showIntercept(null);
      }
      // 自由绘图时读数里的红点已经说了原因，这里只标输入框。
      if (state.workflow === 'quiz') err.textContent = e.message;
      else if (e.field === 'layer') layerInput.setAttribute('aria-invalid', 'true');
      else idxInput.setAttribute('aria-invalid', 'true');
    }
    paintNotes(raw, state.workflow === 'quiz' || !accepted ? null : parsed);
    if (resetView) applyPose();
    else view.paint();
  }

  function ask(resetView = false) {
    state.auto = true;
    const pool = trainingPool(state.system, state.kind);
    const recent = new Set(state.recent);
    const bag = pool.filter((row) => !recent.has(row.join(',')));
    const choices = bag.length ? bag : pool;
    state.secret = choices[Math.floor(Math.random() * choices.length)];
    state.recent.push(state.secret.join(','));
    state.recent = state.recent.slice(-18);
    state.number += 1;
    state.revealed = false;
    side.querySelector('#answer').value = '';
    side.querySelector('#answer').readOnly = false;
    side.querySelector('#answer').removeAttribute('aria-invalid');
    side.querySelector('#submit').textContent = '提交';
    showSections();
    side.querySelector('#qnum').textContent = `第 ${state.number} 题 · 共 ${pool.length} 种`;
    const systemName = state.system === 'cubic' ? '立方' : '六方';
    const kindName = state.kind === 'plane' ? '晶面' : '晶向';
    side.querySelector('#qprompt').textContent = `看图写出${systemName}${kindName}指数`;
    side.querySelector('#qhint').textContent = HINT[state.system][state.kind];
    side.querySelector('#feedback').textContent = '尚未核对';
    side.querySelector('#feedback').dataset.state = 'idle';
    side.querySelector('#coords').hidden = true;
    side.querySelector('#score').textContent = `${state.correct} / ${state.total}`;
    side.querySelector('#streak').textContent = `连对 ${state.streak}`;
    draw(resetView);
  }

  side.querySelector('#workflow').addEventListener('click', (e) => {
    const button = e.target.closest('button');
    if (!button || button.dataset.workflow === state.workflow) return;
    state.workflow = button.dataset.workflow;
    syncSeg('workflow', 'workflow', state.workflow);
    showSections();
    if (state.workflow === 'quiz') ask(true);
    else {
      idxInput.value = EXAMPLES[state.system][state.kind][0];
      state.auto = true;
      refreshChips();
      draw(true);
    }
  });
  side.querySelector('#kind').addEventListener('click', (e) => {
    const button = e.target.closest('button');
    if (!button || button.dataset.kind === state.kind) return;
    state.kind = button.dataset.kind;
    syncSeg('kind', 'kind', state.kind);
    state.auto = true;
    showSections();
    refreshChips();
    if (state.workflow === 'quiz') ask();
    else {
      idxInput.value = EXAMPLES[state.system][state.kind][0];
      draw(false);
    }
  });
  side.querySelector('#system').addEventListener('click', (e) => {
    const button = e.target.closest('button');
    if (!button || button.dataset.system === state.system) return;
    state.system = button.dataset.system;
    syncSeg('system', 'system', state.system);
    state.auto = true;
    showSections();
    refreshChips();
    if (state.workflow === 'quiz') {
      ask();
      applyPose();
    } else {
      idxInput.value = EXAMPLES[state.system][state.kind][0];
      draw(true);
    }
  });
  side.querySelector('#redraw').addEventListener('click', () => draw(false));
  idxInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') draw(false); });
  idxInput.addEventListener('input', () => {
    state.auto = true;
    // 键入负号中途（如 "1 -"）不提前标红报错，等输完数字或失焦/重绘再校验。
    if (/^[\s,]*$|[-−]\s*$/.test(idxInput.value)) return;
    draw(false);
  });
  idxInput.addEventListener('change', () => draw(false));
  layerInput.addEventListener('input', () => { state.auto = false; draw(false); });
  side.querySelector('#auto').addEventListener('click', () => { state.auto = true; draw(false); });
  tools.querySelector('#reset').addEventListener('click', applyPose);
  side.querySelector('#next').addEventListener('click', () => ask());
  side.querySelector('#clear').addEventListener('click', () => {
    state.correct = 0;
    state.total = 0;
    state.streak = 0;
    state.number = 0;
    state.recent = [];
    ask();
  });
  side.querySelector('#submit').addEventListener('click', () => {
    if (!state.secret) return;
    // 判过分的这一题，再按一次（或回车）就是下一题。
    if (state.revealed) {
      ask();
      side.querySelector('#answer').focus();
      return;
    }
    let guess;
    side.querySelector('#answer').removeAttribute('aria-invalid');
    try {
      guess = readIndices(side.querySelector('#answer').value);
      if (state.kind === 'plane') assertPlane(guess, state.system);
      else assertDirection(guess, state.system);
      err.textContent = '';
    } catch (e) {
      side.querySelector('#answer').setAttribute('aria-invalid', 'true');
      side.querySelector('#feedback').textContent = e.message;
      side.querySelector('#feedback').dataset.state = 'bad';
      return;
    }
    const hit = gradeCrystal(state.system, state.kind, state.secret, guess);
    state.total += 1;
    state.streak = hit ? state.streak + 1 : 0;
    if (hit) state.correct += 1;
    state.revealed = true;
    side.querySelector('#answer').readOnly = true;
    side.querySelector('#submit').textContent = '下一题';
    side.querySelector('#feedback').dataset.state = hit ? 'ok' : 'bad';
    let why = `标准答案 ${labelOf(state.secret)}`;
    if (!hit && state.kind === 'plane') {
      const plane = interceptPlane(state.secret, state.system);
      why = `截距 ${interceptText(plane, plane.level, state.system === 'hex')}，取倒数得 ${labelOf(state.secret)}`;
    }
    side.querySelector('#feedback').textContent = `${hit ? '正确' : '有误'}。${why}`;
    setPlate(revealedPlate.title, revealedPlate.meta, revealedPlate.aria);
    showSections();
    side.querySelector('#score').textContent = `${state.correct} / ${state.total}`;
    side.querySelector('#streak').textContent = `连对 ${state.streak}`;
  });
  side.querySelector('#answer').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') side.querySelector('#submit').click();
  });

  stage.__crystal = {
    secret() { return state.secret ? state.secret.join(' ') : ''; },
    setPose(name) {
      state.pose = POSES[name] ? name : 'ref';
      applyPose();
    },
  };

  showSections();
  refreshChips();
  const off = onTheme(() => draw(false));
  draw(true);

  return {
    destroy() {
      off();
      delete stage.__crystal;
      badge.remove();
      legend.remove();
      tools.remove();
      dotGeom.dispose();
      view.dispose();
      side.replaceChildren();
    },
    capture() { return view.capture(2); },
  };
}
