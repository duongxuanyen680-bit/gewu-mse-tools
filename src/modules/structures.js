import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { cartesian } from '../core/geom.js';
import {
  CATALOG,
  TYPICAL,
  VIEW_LIMITS,
  closedCell,
  cnSummary,
  coordination,
  fracText,
  realize,
  stickBonds,
} from '../core/structures.js';
import { meshArrow, textSprite } from '../scene.js';
import { cssVar, onTheme } from '../theme.js';
import { stageTools, tool } from '../ui.js';

function atomTag(text, fg, bg) {
  const canvas = document.createElement('canvas');
  const g = canvas.getContext('2d');
  const font = '600 32px "Segoe UI", "PingFang SC", sans-serif';
  g.font = font;
  const textW = Math.ceil(g.measureText(text).width);
  const w = Math.max(96, textW + 24);
  const h = 56;
  canvas.width = w;
  canvas.height = h;
  g.clearRect(0, 0, w, h);
  g.fillStyle = bg;
  g.beginPath();
  g.roundRect(2, 2, w - 4, h - 4, 4);
  g.fill();
  g.font = font;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = fg;
  g.fillText(text, w / 2, h / 2);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  const worldH = 0.155;
  sprite.scale.set((worldH * w) / h, worldH, 1);
  sprite.renderOrder = 25;
  sprite.userData.label = true;
  return sprite;
}

export function showGroup(group) {
  return String(group)
    .replace('（课本未给）', '')
    .replaceAll(`Fd${'\u2212'}3m`, `Fd3${'\u0304'}m`)
    .replaceAll('Fd-3m', `Fd3${'\u0304'}m`)
    .replaceAll('Fm3m', `Fm3${'\u0304'}m`)
    .replaceAll('Pm3m', `Pm3${'\u0304'}m`)
    .replaceAll('F43m', `F4${'\u0304'}3m`)
    .replaceAll('R3C', `R3${'\u0304'}c`);
}

// Shannon (1976) 有效离子半径，Å，按离子在所示结构里的配位数取值；钙钛矿的 Ca²⁺ 是 12 配位。
const ION_RADII = { Cs: 1.74, Cl: 1.81, Na: 1.02, Zn: 0.6, S: 1.84, Ca: 1.12, F: 1.31, Ti: 0.605, O: 1.4 };
const ION_RADII_IN = { perovskite: { Ca: 1.34 } };
// 离子球按同一比例缩小，阴阳离子的大小比不变，球之间留出看得见键的空隙。
const ION_SCALE = 0.14;
const ATOM_RADIUS = 0.14;

export function atomRadius(id, el) {
  if (entryOf(id).kind !== 'ionic') return ATOM_RADIUS;
  return (ION_RADII_IN[id]?.[el] ?? ION_RADII[el]) * ION_SCALE;
}

// 埃制显示尺度。金刚石按课本键长 0.154 nm 换算。其余 a 课本多半没给，只用来和原站一样大，不写进侧栏。
const SCALE = {
  diamond: 3.55648,
  graphite: 10,
  nacl: 5.64,
  cscl: 4.12,
  zincblende: 5.41,
  wurtzite: 3.82,
  fluorite: 5.46,
  perovskite: 3.82,
};

// 轴沿晶胞的三条棱，取 corners 的下标：x→(n,0,0)，y→(0,n,0)，z→(0,0,n)。
const AXES = [['x', 4], ['y', 2], ['z', 1]];

const CELL_EDGES = [
  [0, 4], [1, 5], [2, 6], [3, 7],
  [0, 2], [1, 3], [4, 6], [5, 7],
  [0, 1], [2, 3], [4, 5], [6, 7],
];

const SHOWN = TYPICAL.map((row) => ({ ...CATALOG.find((item) => item.id === row.id), ...row }));

function entryOf(id) {
  return SHOWN.find((item) => item.id === id);
}

function coordRows(id) {
  const model = realize(id);
  const ionic = entryOf(id).kind === 'ionic';
  return coordination(model.atoms, model.vectors, { factor: ionic ? 1.15 : 1.1, opposite: ionic });
}

function cnText(id) {
  const summary = cnSummary(coordRows(id));
  if (id === 'perovskite') return `Ca ${summary.Ca} · Ti ${summary.Ti} · O 6（2Ti+4Ca）`;
  return Object.entries(summary).map(([el, n]) => `${el} ${n}`).join(' · ');
}

function boxOf(points, floor = 0) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const p of points) {
    for (let i = 0; i < 3; i += 1) {
      min[i] = Math.min(min[i], p[i]);
      max[i] = Math.max(max[i], p[i]);
    }
  }
  const size = max.map((v, i) => v - min[i]);
  return {
    center: min.map((v, i) => (v + max[i]) / 2),
    radius: Math.max(floor, 0.5 * Math.hypot(...size)),
  };
}

function recenter(atoms, center) {
  return atoms.map((atom) => ({ ...atom, at: atom.at.map((v, i) => v - center[i]) }));
}

function bondsOf(id, atoms) {
  const ionic = entryOf(id).kind === 'ionic';
  const reach = {};
  for (const { el, dmin } of coordRows(id)) reach[el] = Math.min(reach[el] ?? Infinity, dmin * SCALE[id]);
  return stickBonds(atoms, { ionic, factor: ionic ? 1.15 : 1.1, reach });
}

// 比晶胞的外接球大一圈，给伸出去的坐标轴和轴名留位置。
const frustumOf = (radius) => Math.max(3.35, radius * 3);

export function sceneOf(id, n) {
  const model = realize(id);
  const scale = SCALE[id];
  const raw = closedCell(model, n).map((atom) => ({ ...atom, at: atom.at.map((v) => v * scale) }));
  const corners = [];
  for (const i of [0, n]) {
    for (const j of [0, n]) {
      for (const k of [0, n]) corners.push(cartesian([i, j, k], model.vectors).map((v) => v * scale));
    }
  }
  const box = boxOf(corners, 0);
  return {
    atoms: recenter(raw, box.center),
    corners: corners.map((p) => p.map((v, i) => v - box.center[i])),
    radius: box.radius,
  };
}

export async function mount(stage, side) {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canvas = document.createElement('canvas');
  canvas.className = 'view-canvas';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', '典型晶体结构三维模型');
  stage.appendChild(canvas);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: true });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

  const scene = new THREE.Scene();
  let cameraFrustum = 3.4;
  let appliedFrustum = 3.4;
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -100, 100);
  camera.up.set(0, 0, 1);
  camera.position.set(5.1, -6.2, 2.6);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.rotateSpeed = 0.68;
  controls.zoomSpeed = 0.82;
  controls.target.set(0, 0, 0);
  controls.update();

  const root = new THREE.Group();
  scene.add(root);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb7c3ca, 1.55));
  const key = new THREE.DirectionalLight(0xffffff, 2.0);
  key.position.set(4, -5, 7);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xdff4ee, 0.75);
  fill.position.set(-5, 3, 4);
  scene.add(fill);
  const rim = new THREE.DirectionalLight(0xeaf7ff, 0.85);
  rim.position.set(-3, 5, -2);
  scene.add(rim);

  const badge = document.createElement('div');
  badge.className = 'plate';
  badge.innerHTML = '<strong id="badge-title"></strong><span id="badge-meta"></span>';
  const legend = document.createElement('div');
  legend.className = 'stage-legend';
  legend.id = 'legend';
  const spin = tool('spin', '旋转', 'spin');
  spin.setAttribute('aria-pressed', 'false');
  spin.setAttribute('aria-label', '开始旋转');
  spin.title = '开始旋转';
  const reset = tool('reset', '复位视角', 'reset');
  const tools = stageTools(spin, reset);
  stage.append(badge, legend, tools);

  side.innerHTML = `
    <h2>典型结构</h2>
    <div class="seg cols-2" id="kind">
      <button type="button" data-kind="atomic" aria-pressed="true">原子</button>
      <button type="button" data-kind="ionic" aria-pressed="false">离子</button>
    </div>
    <section>
      <div class="sec-title">结构库</div>
      <div class="pick-list" id="list"></div>
    </section>
    <section class="readout" aria-live="polite">
      <div class="stat" id="meta"></div>
    </section>
    <section>
      <div class="sec-title">显示</div>
      <div class="row">
        <button type="button" class="choice" id="repeat">1×1×1</button>
        <button type="button" class="choice" id="bonds" aria-pressed="true">近邻连接</button>
      </div>
    </section>
    <section>
      <div class="field-head">
        <label class="sec-title" for="radius">原子显示半径</label>
        <output id="radius-out">×1.00</output>
      </div>
      <input id="radius" type="range" min="${VIEW_LIMITS.radiusMin}" max="${VIEW_LIMITS.radiusMax}" step="0.05" value="1" />
    </section>
    <section>
      <div class="field-head">
        <label class="sec-title" for="atom-pick">点选原子</label>
      </div>
      <select id="atom-pick"></select>
    </section>
    <p class="prose" id="blurb"></p>
    <p id="mp" class="note"></p>
  `;

  const state = { id: 'diamond', kind: 'atomic', n: 1, bonds: true, scale: 1, picked: null };
  let atomMeshes = [];
  let lastRadius = 3.4;
  let alive = true;
  let raf = 0;
  let coast = 0;
  let auto = false;
  let painting = false;

  function applyBackground() {
    scene.background = new THREE.Color(cssVar('--stage-cool') || '#fbfcfd');
    renderer.toneMappingExposure = document.documentElement.dataset.theme === 'dark' ? 1.18 : 1.08;
  }

  function project(aspect, height) {
    camera.left = (-height * aspect) / 2;
    camera.right = (height * aspect) / 2;
    camera.top = height / 2;
    camera.bottom = -height / 2;
    camera.updateProjectionMatrix();
  }

  function applyProjection() {
    appliedFrustum = cameraFrustum;
    const w = stage.clientWidth || 1;
    const h = stage.clientHeight || 1;
    project(w / Math.max(h, 1), appliedFrustum);
    renderer.setSize(w, h, false);
  }

  function resetCamera(radius) {
    lastRadius = radius;
    cameraFrustum = frustumOf(radius);
    applyProjection();
    const distance = Math.max(8, radius * 5);
    camera.up.set(0, 0, 1);
    camera.zoom = 1;
    camera.position.copy(new THREE.Vector3(0.82, -1, 0.42).normalize().multiplyScalar(distance));
    controls.target.set(0, 0, 0);
    camera.lookAt(controls.target);
    camera.updateProjectionMatrix();
    controls.update();
  }

  const paint = () => {
    if (painting) return;
    painting = true;
    const moving = controls.update();
    renderer.render(scene, camera);
    painting = false;
    if (moving) coast = Math.max(coast, 1);
  };

  const loop = () => {
    raf = 0;
    if (!alive) return;
    paint();
    if (auto || coast > 0) {
      if (coast > 0) coast -= 1;
      raf = requestAnimationFrame(loop);
    }
  };

  const kick = (frames = 0) => {
    coast = Math.max(coast, frames);
    if (!raf && alive) raf = requestAnimationFrame(loop);
  };

  controls.addEventListener('start', () => kick(8));
  controls.addEventListener('change', () => { if (!painting) kick(1); });
  controls.addEventListener('end', () => kick(1));

  function emptyRoot() {
    const dumped = new Set();
    root.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      const mats = obj.material ? [].concat(obj.material) : [];
      for (const mat of mats) {
        if (dumped.has(mat)) continue;
        dumped.add(mat);
        mat.map?.dispose();
        mat.dispose?.();
      }
    });
    root.clear();
  }

  function paintChrome(entry, atoms) {
    for (const button of side.querySelectorAll('#kind button')) {
      button.setAttribute('aria-pressed', String(button.dataset.kind === state.kind));
    }
    const list = side.querySelector('#list');
    const keep = list.scrollTop;
    list.innerHTML = '';
    for (const item of SHOWN.filter((row) => row.kind === state.kind)) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'pick';
      button.dataset.structure = item.id;
      button.setAttribute('aria-pressed', String(item.id === state.id));
      button.innerHTML = `<span>${item.title}</span><small>${item.formula} · ${item.lattice}</small>`;
      list.appendChild(button);
    }
    list.scrollTop = keep;
    const current = list.querySelector('[aria-pressed="true"]');
    if (current) {
      const item = current.getBoundingClientRect();
      const frame = list.getBoundingClientRect();
      if (item.top < frame.top) list.scrollTop -= frame.top - item.top;
      else if (item.bottom > frame.bottom) list.scrollTop += item.bottom - frame.bottom;
    }
    const repeat = side.querySelector('#repeat');
    const canRepeat = entry.repeatable !== false;
    repeat.disabled = !canRepeat;
    repeat.dataset.repeat = String(state.n);
    repeat.textContent = `${state.n}×${state.n}×${state.n}`;
    repeat.setAttribute('aria-pressed', String(canRepeat && state.n === 2));
    side.querySelector('#bonds').setAttribute('aria-pressed', String(state.bonds));
    const pickSel = side.querySelector('#atom-pick');
    const prevValue = state.picked === null ? '' : String(state.picked);
    pickSel.replaceChildren();
    const emptyOpt = document.createElement('option');
    emptyOpt.value = '';
    emptyOpt.textContent = '未选中（点选模型或从列表选取）';
    pickSel.appendChild(emptyOpt);
    for (const [idx, atom] of atoms.entries()) {
      const opt = document.createElement('option');
      opt.value = String(idx);
      opt.textContent = `${idx + 1}. ${atom.el} (${atom.frac.map(fracText).join(', ')})`;
      pickSel.appendChild(opt);
    }
    const pickedAtom = atoms[state.picked];
    pickSel.value = pickedAtom ? prevValue : '';
    const cn = cnText(state.id);
    const group = showGroup(entry.group);
    const pickedRow = pickedAtom
      ? `<span>选中原子</span><b>${pickedAtom.el} (${pickedAtom.frac.map(fracText).join(', ')})</b>`
      : '';
    side.querySelector('#meta').innerHTML = `
      <span>空间点阵</span><b>${entry.lattice}</b>
      <span>单位晶胞${entry.kind === 'ionic' ? '化学式' : '原子'}数</span><b>${entry.z}</b>
      <span>${entry.kind === 'ionic' ? '负离子' : ''}配位多面体</span><b>${entry.polyhedron}</b>
      <span>配位数</span><b>${cn}</b>
      ${pickedRow}`;
    side.querySelector('#blurb').textContent = entry.note;
    const link = document.createElement('a');
    link.href = `https://next-gen.materialsproject.org/materials/${entry.mpId}`;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = `在 Materials Project 查看 ${entry.mpId} ↗`;
    side.querySelector('#mp').replaceChildren(link);
    badge.querySelector('#badge-title').textContent = entry.title;
    badge.querySelector('#badge-meta').textContent = `${group} · 配位 ${cn}`;
    const elements = [...new Set(atoms.map((atom) => atom.el))];
    legend.innerHTML = elements.map((el) => `<span><i class="swatch" style="background:${cssVar(`--atom-${el}`) || cssVar('--muted') || '#141a21'}"></i>${el}</span>`).join('');
    canvas.setAttribute(
      'aria-label',
      `${entry.title}（${entry.formula}，${entry.lattice}），${state.n}×${state.n}×${state.n} 晶胞${pickedAtom ? `，选中 ${pickedAtom.el} (${pickedAtom.frac.map(fracText).join(', ')})` : ''}`,
    );
  }

  function draw(resetView) {
    const entry = entryOf(state.id);
    if (entry.repeatable === false) state.n = 1;
    const built = sceneOf(state.id, state.n);
    emptyRoot();
    applyBackground();
    if (built.corners) {
      const positions = [];
      for (const [a, b] of CELL_EDGES) {
        positions.push(...built.corners[a], ...built.corners[b]);
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      const cellColor = new THREE.Color(cssVar('--cell') || cssVar('--muted') || '#141a21');
      root.add(new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({
        color: cellColor, transparent: true, opacity: 0.45,
      })));
    }
    const pairs = state.bonds ? bondsOf(state.id, built.atoms) : [];
    if (pairs.length) {
      const bondColor = new THREE.Color(cssVar('--line-strong') || cssVar('--muted') || '#d7e3ed');
      const mat = new THREE.MeshPhysicalMaterial({
        color: bondColor, roughness: 0.38, metalness: 0.02, transparent: true, opacity: 0.72,
      });
      for (const [i, j] of pairs) {
        const start = new THREE.Vector3(...built.atoms[i].at);
        const end = new THREE.Vector3(...built.atoms[j].at);
        const dir = end.clone().sub(start);
        const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, dir.length(), 12), mat);
        mesh.position.copy(start).addScaledVector(dir, 0.5);
        mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
        root.add(mesh);
      }
    }
    const textScale = frustumOf(built.radius) / 4.2;
    const label = (text, at, color, background) => {
      const sprite = textSprite(text, color, background);
      sprite.scale.multiplyScalar(textScale * 2.6);
      sprite.position.set(...at);
      root.add(sprite);
    };
    const origin = built.corners[0];
    // 三根轴同色，彩色留给原子。
    const color = cssVar('--ink-soft') || '#141a21';
    const units = AXES.map(([, index]) => {
      const edge = built.corners[index].map((v, i) => v - origin[i]);
      return edge.map((v) => v / Math.hypot(...edge));
    });
    for (const [axis, [name, index]] of AXES.entries()) {
      const edge = built.corners[index].map((v, i) => v - origin[i]);
      const length = Math.hypot(...edge);
      const tip = origin.map((v, i) => v + units[axis][i] * (length + 0.5 * textScale));
      root.add(meshArrow(origin, tip, color, 0.009 * textScale, 0.012 * textScale, {
        headLen: 0.18 * textScale,
        headRadius: 0.055 * textScale,
      }));
      label(name, origin.map((v, i) => v + units[axis][i] * (length + 0.72 * textScale)), color);
      // 刻度往晶胞外挪，别压在棱上的原子上。
      const others = units.filter((_, i) => i !== axis);
      const out = [0, 1, 2].map((i) => -(others[0][i] + others[1][i]) * 0.2 * textScale);
      for (let t = 1; t <= state.n; t += 1) {
        label(String(t), origin.map((v, i) => v + (edge[i] * t) / state.n + out[i]), color);
      }
    }
    label('O', origin.map((v) => v - 0.14 * textScale), color);
    const geos = new Map();
    const mats = new Map();
    atomMeshes = [];
    for (const [index, atom] of built.atoms.entries()) {
      const color = new THREE.Color(cssVar(`--atom-${atom.el}`) || cssVar('--muted') || '#141a21');
      const radius = atomRadius(state.id, atom.el) * state.scale;
      const key = radius.toFixed(3);
      if (!geos.has(key)) geos.set(key, new THREE.SphereGeometry(radius, 40, 24));
      if (!mats.has(atom.el)) {
        mats.set(atom.el, new THREE.MeshPhysicalMaterial({
          color,
          roughness: 0.33,
          metalness: entry.kind === 'atomic' ? 0.08 : 0.02,
          clearcoat: 0.45,
          clearcoatRoughness: 0.36,
          emissive: color,
          emissiveIntensity: 0.012,
        }));
      }
      const mesh = new THREE.Mesh(geos.get(key), mats.get(atom.el));
      mesh.position.set(...atom.at);
      mesh.userData.index = index;
      atomMeshes.push(mesh);
      root.add(mesh);
    }
    const picked = built.atoms[state.picked];
    if (picked) {
      const radius = atomRadius(state.id, picked.el) * state.scale;
      const accent = cssVar('--accent') || cssVar('--plane') || '#0e7466';
      const accentInk = cssVar('--accent-ink') || '#fbfcfd';
      const halo = new THREE.Mesh(
        new THREE.SphereGeometry(radius * 1.45, 32, 20),
        new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.32, depthWrite: false }),
      );
      halo.position.set(...picked.at);
      root.add(halo);
      const lift = radius + 0.14 * textScale;
      const tag = atomTag(`${picked.el} (${picked.frac.map(fracText).join(', ')})`, accentInk, accent);
      tag.scale.multiplyScalar(textScale);
      tag.position.set(picked.at[0], picked.at[1], picked.at[2] + lift);
      root.add(tag);
    }
    paintChrome(entry, built.atoms);
    if (resetView) resetCamera(built.radius);
    else paint();
    kick(2);
  }

  side.querySelector('#kind').addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button || button.dataset.kind === state.kind) return;
    state.kind = button.dataset.kind;
    state.picked = null;
    const rows = SHOWN.filter((item) => item.kind === state.kind);
    if (!rows.some((item) => item.id === state.id)) state.id = rows[0].id;
    draw(true);
  });
  side.querySelector('#list').addEventListener('mousedown', (event) => {
    if (event.target.closest('button')) event.preventDefault();
  });
  side.querySelector('#list').addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    state.id = button.dataset.structure;
    state.picked = null;
    draw(true);
    side.querySelector(`#list button[data-structure="${state.id}"]`)?.focus({ preventScroll: true });
  });
  side.querySelector('#repeat').addEventListener('click', () => {
    if (entryOf(state.id).repeatable === false) return;
    state.n = state.n === 1 ? 2 : 1;
    state.picked = null;
    draw(true);
  });
  side.querySelector('#bonds').addEventListener('click', () => {
    state.bonds = !state.bonds;
    draw(false);
  });
  side.querySelector('#radius').addEventListener('input', (event) => {
    state.scale = Number(event.target.value);
    side.querySelector('#radius-out').textContent = `×${state.scale.toFixed(2)}`;
    draw(false);
  });
  side.querySelector('#atom-pick').addEventListener('change', (event) => {
    const val = event.target.value;
    state.picked = val === '' ? null : Number(val);
    draw(false);
  });
  let down = null;
  canvas.addEventListener('pointerdown', (event) => { down = [event.clientX, event.clientY]; });
  canvas.addEventListener('click', (event) => {
    // 拖动转视角松手也会触发 click，移动过就不算点选。
    if (!down || Math.hypot(event.clientX - down[0], event.clientY - down[1]) > 4) return;
    const rect = canvas.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    ), camera);
    const hit = ray.intersectObjects(atomMeshes)[0];
    state.picked = hit ? hit.object.userData.index : null;
    draw(false);
  });
  reset.addEventListener('click', () => {
    resetCamera(lastRadius);
    paint();
  });
  spin.addEventListener('click', () => {
    auto = spin.getAttribute('aria-pressed') !== 'true';
    spin.setAttribute('aria-pressed', String(auto));
    spin.setAttribute('aria-label', auto ? '停止旋转' : '开始旋转');
    spin.title = auto ? '停止旋转' : '开始旋转';
    controls.autoRotate = auto;
    controls.autoRotateSpeed = 1.2;
    if (auto) kick();
  });

  const resize = () => {
    applyProjection();
    paint();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(stage);
  const offTheme = onTheme(() => draw(false));
  draw(true);
  resize();

  return {
    destroy() {
      alive = false;
      if (raf) cancelAnimationFrame(raf);
      offTheme();
      observer.disconnect();
      emptyRoot();
      controls.dispose();
      renderer.dispose();
      canvas.remove();
      badge.remove();
      legend.remove();
      tools.remove();
      side.replaceChildren();
    },
    capture(scale = 2) {
      const w = stage.clientWidth || 800;
      const h = stage.clientHeight || 600;
      const pr = renderer.getPixelRatio();
      renderer.setPixelRatio(1);
      renderer.setSize(Math.round(w * scale), Math.round(h * scale), false);
      project(w / Math.max(h, 1), appliedFrustum);
      renderer.render(scene, camera);
      const out = document.createElement('canvas');
      out.width = renderer.domElement.width;
      out.height = renderer.domElement.height;
      out.getContext('2d').drawImage(renderer.domElement, 0, 0);
      renderer.setPixelRatio(pr);
      renderer.setSize(w, h, false);
      project(w / Math.max(h, 1), appliedFrustum);
      paint();
      return out;
    },
  };
}
