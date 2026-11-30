import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { bccOctahedral100Text, coordinationEdges, latticeFigure, DISPLAY_RADIUS, HCP_CLOSE_PACKED_DIRECTION } from '../core/lattice.js';
import { meshArrow } from '../scene.js';
import { cssVar, onTheme, themeNow } from '../theme.js';
import { showBars, stageTools, tool } from '../ui.js';

export const HCP_CLOSE_PACKED = showBars(HCP_CLOSE_PACKED_DIRECTION);

export function hcpDirectionText(text) {
  return showBars(String(text));
}

export const SITE_RADIUS_MIN = 0.045;

// 间隙小球按真实半径比 r/R 画：BCC 的四面体间隙（0.291）比八面体间隙（0.155）大。
export function siteRadii(metrics, radius) {
  return {
    octa: Math.max(SITE_RADIUS_MIN, radius * metrics.rOct[0].ratio),
    tetra: Math.max(SITE_RADIUS_MIN, radius * metrics.rTet),
  };
}

const COPY = {
  bcc: {
    code: 'BCC',
    name: '体心立方',
    center: '体心原子',
    plane: '{110}',
    direction: '⟨111⟩',
    note: '最近邻配位数为 8（次近邻 6 个，间距 a）。BCC 没有真正密排面，{110} 面密度最大但顶角原子不相切，密排方向为 ⟨111⟩。八面体与四面体间隙均为不规则多面体；八面体间隙沿 ⟨100⟩ 半径比精确值 0.1547（常用取值 0.154），沿 ⟨110⟩ 为 0.633；可容纳的最大间隙球按 0.1547 计，小于四面体间隙的 0.291。',
  },
  fcc: {
    code: 'FCC',
    name: '面心立方',
    center: '面心原子',
    plane: '{111}',
    direction: '⟨110⟩',
    note: '密排面为 {111}，密排方向为 ⟨110⟩，按 ABCABC 堆垛。八面体间隙 4 个（体心 1 个与 12 条棱心各 1/4），四面体间隙 8 个（位于 1/4、3/4 处）。间隙半径比按理想刚球接触计算，不随显示半径变化。',
  },
  hcp: {
    code: 'HCP',
    name: '密排六方',
    center: '底面心与中层原子',
    plane: '(0001)',
    direction: HCP_CLOSE_PACKED,
    note: `六棱柱晶胞含 6 个原子（12×1/6 + 2×1/2 + 3），按 ABAB 堆垛。理想轴比 c/a = √(8/3) ≈ 1.633 时配位数为 12，密排面为 (0001)，密排方向为 ${HCP_CLOSE_PACKED}。八面体与四面体间隙半径比与 FCC 相同。`,
  },
};

function atomColors() {
  return {
    lattice: cssVar('--lattice') || '#0e7466',
    center: cssVar('--center') || '#b8532c',
    octa: cssVar('--octa') || '#b8532c',
    tetra: cssVar('--tetra') || '#7c5ac5',
  };
}

const TOGGLES = [
  ['vertices', 'lat', '顶点', null],
  ['centers', 'heart', '心部', null],
  ['octaOutline', 'octa', '八面体', '轮廓'],
  ['octaAtoms', 'octa', '八面体', '间隙小球'],
  ['tetraOutline', 'tetra', '四面体', '轮廓'],
  ['tetraAtoms', 'tetra', '四面体', '间隙小球'],
  ['closePlane', 'plane', '密排面', null],
  ['closeDirection', 'dir', '密排方向', null],
];

const DEFAULT_SHOW = {
  vertices: true,
  centers: true,
  octaOutline: true,
  octaAtoms: false,
  tetraOutline: true,
  tetraAtoms: false,
  closePlane: false,
  closeDirection: false,
};

function fmt(n, digits) {
  return n.toFixed(digits);
}

function cameraPlacement(distance) {
  return { fov: 34, at: [distance * 0.72, -distance, distance * 0.66] };
}

function octText(metrics) {
  if (metrics.type !== 'bcc') return fmt(metrics.rOct[0].ratio, 3);
  const along100 = metrics.rOct.find((row) => row.family === '⟨100⟩');
  const along110 = metrics.rOct.find((row) => row.family === '⟨110⟩');
  return `${bccOctahedral100Text(along100.ratio)} / ${fmt(along110.ratio, 3)}`;
}

export async function mount(stage, side) {
  const style = document.createElement('style');
  style.id = 'lat-style';
  style.textContent = LAT_CSS;
  document.head.appendChild(style);
  let type = 'bcc';
  const show = { ...DEFAULT_SHOW };
  let radius = DISPLAY_RADIUS.value;

  side.innerHTML = `
    <h2>点阵与间隙</h2>
    <div class="seg cols-3" id="lat-kind" role="group" aria-label="点阵类型"></div>
    <section class="readout" aria-live="polite">
      <b class="readout-main" id="lat-title"></b>
      <dl class="metrics cols-4" id="lat-meta"></dl>
      <dl class="metrics cols-2" id="lat-pack"></dl>
      <dl class="metrics" id="lat-ratio"></dl>
    </section>
    <section>
      <div class="sec-title" id="lat-toggles-title">显示</div>
      <div class="tiles" id="lat-toggles" role="group" aria-labelledby="lat-toggles-title"></div>
    </section>
    <section>
      <div class="field-head">
        <label class="sec-title" for="lat-radius">原子显示半径</label>
        <output id="lat-radius-out">${radius.toFixed(2)}</output>
      </div>
      <input id="lat-radius" type="range" min="${DISPLAY_RADIUS.min}" max="${DISPLAY_RADIUS.max}" step="${DISPLAY_RADIUS.step}" value="${radius}" />
    </section>
    <p class="prose" id="lat-note"></p>
  `;

  const kind = side.querySelector('#lat-kind');
  for (const id of ['bcc', 'fcc', 'hcp']) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.lattice = id;
    button.textContent = id.toUpperCase();
    button.setAttribute('aria-pressed', String(id === type));
    kind.appendChild(button);
  }
  const toggles = side.querySelector('#lat-toggles');
  for (const [key, tone, title, sub] of TOGGLES) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.toggle = key;
    button.dataset.tone = tone;
    button.className = 'tile';
    button.setAttribute('aria-pressed', String(show[key]));
    button.innerHTML = `<span class="tile-text"><b>${title}</b><small>${sub || ''}</small></span>`;
    toggles.appendChild(button);
  }

  const badge = document.createElement('div');
  badge.className = 'plate';
  badge.innerHTML = '<strong id="lat-code"></strong><span id="lat-name"></span><small id="lat-stats"></small>';
  const actions = stageTools(tool('lat-reset', '复位视角', 'reset'));
  const legend = document.createElement('div');
  legend.className = 'stage-legend';
  legend.innerHTML = `
    <span><i class="lat-swatch lat-swatch-lattice"></i>阵点</span>
    <span><i class="lat-swatch lat-swatch-octa"></i>八面体间隙</span>
    <span><i class="lat-swatch lat-swatch-tetra"></i>四面体间隙</span>
    <span><i class="lat-swatch lat-swatch-plane"></i><span id="lat-legend-plane">密排面</span></span>
    <span><i class="lat-swatch lat-swatch-dir"></i>密排方向</span>
  `;
  stage.append(badge, actions, legend);

  const canvas = document.createElement('canvas');
  canvas.className = 'view-canvas';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', '点阵与间隙三维模型');
  stage.prepend(canvas);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
  camera.up.set(0, 0, 1);
  const orbit = new OrbitControls(camera, canvas);
  orbit.enableDamping = true;
  orbit.dampingFactor = 0.075;
  orbit.rotateSpeed = 0.66;
  orbit.zoomSpeed = 0.82;
  orbit.panSpeed = 0.42;
  orbit.enablePan = true;
  orbit.minDistance = 3.2;
  orbit.maxDistance = 14;

  const root = new THREE.Group();
  scene.add(root);
  const hemisphere = new THREE.HemisphereLight(0xffffff, 0x8797a5, 1.75);
  const key = new THREE.DirectionalLight(0xffffff, 2.25);
  key.position.set(4.8, -5.6, 7.4);
  const fill = new THREE.DirectionalLight(0x86e5d5, 0.72);
  fill.position.set(-5.2, 2.8, 3.8);
  const rim = new THREE.DirectionalLight(0xc7b8ff, 0.6);
  rim.position.set(2.2, 5.6, -2.4);
  scene.add(hemisphere, key, fill, rim);

  let alive = true;
  let raf = 0;
  let coast = 0;
  let painting = false;
  const paint = () => {
    if (painting) return;
    painting = true;
    const moving = orbit.update();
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
  const kick = (frames = 1) => {
    coast = Math.max(coast, frames);
    if (!raf && alive) raf = requestAnimationFrame(loop);
  };
  orbit.addEventListener('start', () => kick(8));
  orbit.addEventListener('change', () => { if (!painting) kick(1); });
  orbit.addEventListener('end', () => kick(16));

  function resize() {
    const w = stage.clientWidth || 1;
    const h = stage.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(h, 1);
    camera.updateProjectionMatrix();
    paint();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(stage);

  function placeCamera(distance) {
    const pose = cameraPlacement(distance);
    camera.fov = pose.fov;
    camera.position.set(pose.at[0], pose.at[1], pose.at[2]);
    orbit.target.set(0, 0, 0);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    orbit.update();
  }

  function draw(resetView) {
    disposeGroup(root);
    const dark = themeNow() === 'dark';
    const colors = atomColors();
    renderer.toneMappingExposure = dark ? 1.2 : 1.08;
    scene.background = new THREE.Color(cssVar('--stage-cool') || '#fbfcfd');
    hemisphere.groundColor.set(cssVar('--muted') || '#141a21');
    const fig = latticeFigure(type, radius);
    const copy = COPY[type];
    root.add(cellLines(fig.cellEdges, dark));
    root.add(ground(fig.floorZ, dark));
    if (show.vertices) root.add(atomGroup(fig.vertices, radius, colors.lattice, dark));
    if (show.centers) root.add(atomGroup(fig.centers, radius, colors.center, dark));
    if (show.octaOutline) {
      for (const site of fig.outlines.octa) root.add(outlineGroup(site, 6, colors.octa, dark));
    }
    if (show.tetraOutline) {
      for (const site of fig.outlines.tetra) root.add(outlineGroup(site, 4, colors.tetra, dark));
    }
    const sites = siteRadii(fig.metrics, radius);
    if (show.octaAtoms) root.add(atomGroup(fig.octaSites, sites.octa, colors.octa, dark, true));
    if (show.tetraAtoms) root.add(atomGroup(fig.tetraSites, sites.tetra, colors.tetra, dark, true));
    if (show.closePlane) root.add(planeGroup(fig.plane, cssVar('--pack-plane') || '#0e7466', dark));
    if (show.closeDirection) {
      const arrow = meshArrow(
        fig.direction.from,
        fig.direction.to,
        cssVar('--pack-dir') || '#b8532c',
        0.02,
        0.02,
        { depthTest: false },
      );
      if (arrow) {
        arrow.traverse((object) => {
          object.renderOrder = 30;
          if (object.material) object.material.depthWrite = false;
        });
        root.add(arrow);
      }
    }
    fillReadout(copy, fig);
    if (resetView) placeCamera(fig.cameraDistance);
    paint();
    kick(2);
  }

  let lastReadoutType = '';
  function fillReadout(copy, fig) {
    if (lastReadoutType === type) return;
    lastReadoutType = type;
    const metrics = fig.metrics;
    const planeTitle = type === 'bcc' ? '最密排面' : '密排面';
    side.querySelector('#lat-title').textContent = `${copy.name} ${copy.code}`;
    side.querySelector('[data-toggle="centers"] small').textContent = copy.center;
    side.querySelector('[data-toggle="closePlane"] b').textContent = planeTitle;
    side.querySelector('[data-toggle="closePlane"] small').textContent = copy.plane;
    side.querySelector('[data-toggle="closeDirection"] small').textContent = copy.direction;
    legend.querySelector('#lat-legend-plane').textContent = planeTitle;
    side.querySelector('#lat-note').textContent = copy.note;
    side.querySelector('#lat-meta').innerHTML = [
      ['晶胞原子数', metrics.atoms],
      ['配位数', metrics.cn],
      ['八面体', metrics.nOct],
      ['四面体', metrics.nTet],
    ].map(([name, value]) => `<div><dt>${name}</dt><dd>${value}</dd></div>`).join('');
    const pack = [
      [planeTitle, metrics.plane],
      ['密排方向', type === 'hcp' ? hcpDirectionText(metrics.direction) : metrics.direction],
    ];
    if (type === 'hcp') pack.push(['轴比 c/a', fmt(fig.ca, 3)]);
    const packEl = side.querySelector('#lat-pack');
    packEl.classList.toggle('cols-2', type !== 'hcp');
    packEl.innerHTML = pack.map(([name, value]) => `<div><dt>${name}</dt><dd>${value}</dd></div>`).join('');
    side.querySelector('#lat-ratio').innerHTML = [
      ['八面体 r/R', octText(metrics)],
      ['四面体 r/R', fmt(metrics.rTet, 3)],
      ['致密度', fmt(metrics.apf, 2)],
    ].map(([name, value]) => `<div><dt>${name}</dt><dd>${value}</dd></div>`).join('');
    stage.querySelector('#lat-code').textContent = copy.code;
    stage.querySelector('#lat-name').textContent = copy.name;
    stage.querySelector('#lat-stats').textContent = `${metrics.atoms} 原子 · 八面体 ${metrics.nOct} · 四面体 ${metrics.nTet}`;
    canvas.setAttribute('aria-label', `${copy.name} ${copy.code} 点阵模型，晶胞 ${metrics.atoms} 原子，八面体间隙 ${metrics.nOct}，四面体间隙 ${metrics.nTet}`);
    for (const button of kind.querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button.dataset.lattice === type));
    }
  }

  kind.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button || button.dataset.lattice === type) return;
    type = button.dataset.lattice;
    draw(true);
  });
  toggles.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    const key = button.dataset.toggle;
    show[key] = !show[key];
    button.setAttribute('aria-pressed', String(show[key]));
    draw(false);
  });
  side.querySelector('#lat-radius').addEventListener('input', (event) => {
    radius = Number(event.target.value);
    side.querySelector('#lat-radius-out').textContent = radius.toFixed(2);
    draw(false);
  });
  stage.querySelector('#lat-reset').addEventListener('click', () => {
    placeCamera(latticeFigure(type, radius).cameraDistance);
    paint();
    kick(2);
  });

  const offTheme = onTheme(() => draw(false));
  resize();
  draw(true);

  function capture() {
    const w = stage.clientWidth || 800;
    const h = stage.clientHeight || 600;
    const pixelRatio = renderer.getPixelRatio();
    renderer.setPixelRatio(1);
    renderer.setSize(Math.round(w * 2), Math.round(h * 2), false);
    camera.aspect = w / Math.max(h, 1);
    camera.updateProjectionMatrix();
    paint();
    const out = document.createElement('canvas');
    out.width = renderer.domElement.width;
    out.height = renderer.domElement.height;
    out.getContext('2d').drawImage(renderer.domElement, 0, 0);
    renderer.setPixelRatio(pixelRatio);
    resize();
    return out;
  }

  return {
    destroy() {
      alive = false;
      if (raf) cancelAnimationFrame(raf);
      offTheme();
      observer.disconnect();
      orbit.dispose();
      disposeGroup(root);
      renderer.dispose();
      style.remove();
      side.replaceChildren();
      badge.remove();
      actions.remove();
      legend.remove();
      canvas.remove();
    },
    capture,
  };
}

function cellLines(edges, dark) {
  const positions = edges.flatMap(([start, end]) => [...start, ...end]);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const material = new THREE.LineBasicMaterial({
    color: cssVar('--cell') || (dark ? '#d7e3ed' : '#141a21'),
    transparent: true,
    opacity: dark ? 0.72 : 0.58,
  });
  return new THREE.LineSegments(geometry, material);
}

function ground(z, dark) {
  const color = cssVar('--line-strong') || cssVar('--muted') || '#141a21';
  const grid = new THREE.GridHelper(7.2, 18, color, color);
  grid.rotation.x = Math.PI / 2;
  grid.position.z = z;
  grid.material.transparent = true;
  grid.material.opacity = dark ? 0.2 : 0.28;
  grid.material.depthWrite = false;
  return grid;
}

function atomGroup(points, radius, color, dark, interstitial = false) {
  const group = new THREE.Group();
  const geometry = new THREE.SphereGeometry(radius, interstitial ? 34 : 38, interstitial ? 20 : 24);
  const material = new THREE.MeshPhysicalMaterial({
    color,
    roughness: interstitial ? 0.22 : 0.28,
    metalness: interstitial ? 0.02 : 0.08,
    clearcoat: interstitial ? 0.72 : 0.5,
    clearcoatRoughness: interstitial ? 0.22 : 0.28,
    emissive: color,
    emissiveIntensity: dark ? (interstitial ? 0.18 : 0.055) : (interstitial ? 0.055 : 0.018),
  });
  for (const point of points) {
    const atom = new THREE.Mesh(geometry, material);
    atom.position.set(point[0], point[1], point[2]);
    group.add(atom);
  }
  return group;
}

function nearestNeighborIndex(neighbors, point) {
  let bestIdx = 0;
  let bestD2 = Infinity;
  for (let i = 0; i < neighbors.length; i += 1) {
    const n = neighbors[i];
    const d2 = (n[0] - point[0]) ** 2 + (n[1] - point[1]) ** 2 + (n[2] - point[2]) ** 2;
    if (d2 < bestD2) {
      bestD2 = d2;
      bestIdx = i;
    }
  }
  return bestIdx;
}

function polyhedronFaceTriangles(neighbors, edges) {
  const n = neighbors.length;
  const adj = Array.from({ length: n }, () => Array(n).fill(false));
  for (const [a, b] of edges) {
    const ia = nearestNeighborIndex(neighbors, a);
    const ib = nearestNeighborIndex(neighbors, b);
    if (ia !== ib) {
      adj[ia][ib] = true;
      adj[ib][ia] = true;
    }
  }
  const positions = [];
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 1; j < n; j += 1) {
      if (!adj[i][j]) continue;
      for (let k = j + 1; k < n; k += 1) {
        if (adj[i][k] && adj[j][k]) {
          positions.push(...neighbors[i], ...neighbors[j], ...neighbors[k]);
        }
      }
    }
  }
  return positions;
}

function outlineGroup(site, coordination, color, dark) {
  const group = new THREE.Group();
  const neighbors = site.visualNeighbors;
  if (neighbors.length < coordination) return group;
  const edges = coordinationEdges(site.visualAt, neighbors);
  const facePositions = polyhedronFaceTriangles(neighbors, edges);
  if (facePositions.length) {
    const faceGeo = new THREE.BufferGeometry();
    faceGeo.setAttribute('position', new THREE.Float32BufferAttribute(facePositions, 3));
    faceGeo.computeVertexNormals();
    const faceMat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: dark ? 0.22 : 0.18,
      side: THREE.DoubleSide,
      depthTest: false,
      depthWrite: false,
    });
    const faces = new THREE.Mesh(faceGeo, faceMat);
    faces.renderOrder = 18;
    group.add(faces);
  }
  const spokePositions = neighbors.flatMap((neighbor) => [...site.visualAt, ...neighbor]);
  group.add(lineSegments(spokePositions, color, 0.28));

  const edgeMat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.92,
    depthTest: false,
    depthWrite: false,
  });
  const unitGeo = new THREE.CylinderGeometry(0.017, 0.017, 1, 10);
  const up = new THREE.Vector3(0, 1, 0);
  for (const [a, b] of edges) {
    const start = new THREE.Vector3(...a);
    const end = new THREE.Vector3(...b);
    const dir = end.clone().sub(start);
    const len = dir.length();
    if (len < 1e-4) continue;
    const rod = new THREE.Mesh(unitGeo, edgeMat);
    rod.scale.set(1, len, 1);
    rod.position.copy(start).addScaledVector(dir, 0.5);
    rod.quaternion.setFromUnitVectors(up, dir.normalize());
    rod.renderOrder = 22;
    group.add(rod);
  }

  const marker = new THREE.Mesh(
    new THREE.SphereGeometry(0.068, 24, 14),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.96, depthTest: false, depthWrite: false }),
  );
  marker.position.set(site.visualAt[0], site.visualAt[1], site.visualAt[2]);
  marker.renderOrder = 23;
  group.add(marker);
  return group;
}

function lineSegments(positions, color, opacity) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const material = new THREE.LineBasicMaterial({
    color,
    transparent: true,
    opacity,
    depthTest: false,
    depthWrite: false,
  });
  const lines = new THREE.LineSegments(geometry, material);
  lines.renderOrder = opacity > 0.5 ? 20 : 19;
  return lines;
}

function planeGroup(points, color, dark) {
  const group = new THREE.Group();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
  const indices = [];
  for (let index = 1; index < points.length - 1; index++) indices.push(0, index, index + 1);
  geometry.setIndex(indices);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: dark ? 0.24 : 0.2,
    side: THREE.DoubleSide,
    depthWrite: false,
  }));
  mesh.renderOrder = 7;
  group.add(mesh);
  const border = new THREE.BufferGeometry().setFromPoints([...points, points[0]].map((point) => new THREE.Vector3(...point)));
  const line = new THREE.Line(border, new THREE.LineBasicMaterial({
    color,
    transparent: true,
    opacity: 0.96,
    depthTest: false,
    depthWrite: false,
  }));
  line.renderOrder = 28;
  group.add(line);
  return group;
}

function disposeGroup(group) {
  const geometries = new Set();
  const materials = new Set();
  group.traverse((object) => {
    if (object.geometry) geometries.add(object.geometry);
    const mats = Array.isArray(object.material) ? object.material : [object.material].filter(Boolean);
    for (const material of mats) materials.add(material);
  });
  for (const geometry of geometries) geometry.dispose?.();
  for (const material of materials) {
    material.map?.dispose?.();
    material.dispose?.();
  }
  group.clear();
}

const LAT_CSS = `
.lat-swatch { width: 11px; height: 11px; border-radius: 50%; display: inline-block; }
.lat-swatch-lattice { background: linear-gradient(135deg, var(--lattice) 0 50%, var(--center) 50% 100%); }
.lat-swatch-octa { background: var(--octa); }
.lat-swatch-tetra { background: var(--tetra); }
.lat-swatch-plane { border-radius: 2px; background: var(--pack-plane); }
.lat-swatch-dir { width: 15px; height: 4px; border-radius: 2px; background: var(--pack-dir); }
`;
