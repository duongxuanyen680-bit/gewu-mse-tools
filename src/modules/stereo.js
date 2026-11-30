import * as THREE from 'three';
import { formatMiller, parseIndices } from '../core/crystal.js';
import { CUBE_EDGES, CUBE_VERTS, cubeSection, norm } from '../core/geom.js';
import {
  CAMERA_HOME,
  CLICK_SETTLE_MS,
  DENSITY,
  SPHERE_RADIUS,
  diskMarkerPoint,
  fccSlip,
  fittedDistance,
  measurePair,
  pickPole,
  planeZoneArcs,
  poleOf,
  poleShellPoint,
  polesUpTo,
  reduceStereoPointer,
  stereoLift,
  stereoProject,
  symmetryText,
  upperEnd,
  zonesUpTo,
} from '../core/stereo.js';
import { createView, narrowScreen } from '../scene.js';
import { explainIndexError, normalizeIndexText, showBars, stageTools, tool } from '../ui.js';
import { onTheme, themeNow } from '../theme.js';

const HOME = norm(CAMERA_HOME);
const Z = new THREE.Vector3(0, 0, 1);
const SOUTH = new THREE.Vector3(0, 0, -SPHERE_RADIUS);
const CELL = 0.9;

const STEPS = [
  ['① 晶体', '① 将立方晶胞置于参考球球心。金色平面为当前选中晶面，过球心截出大圆。'],
  ['② 极点', '② 自球心作该晶面法线，与参考球面的交点即极点。两极点间的球面角对应两法线夹角（超过 90° 时取补角为晶面夹角）。'],
  ['③ 投影', '③ 连接南极与上半球极点，连线交赤道投影面于极射投影点。与 [001] 夹角为 θ 时，投影半径 r = R·tan(θ/2)：θ = 0° 在圆心，θ = 90° 在外圆。'],
  ['④ 全图', '④ 将上半球各晶面依次投影至赤道面，即得立方晶系 (001) 标准极射投影图。'],
];
const SLIP_STEPS = [
  ['① 三角形', '① 确定拉伸轴 F 所在的标准三角形，三个顶点分别属 ⟨100⟩、⟨110⟩、⟨111⟩ 晶向族。'],
  ['② 找面', '② 找主滑移面：以 ⟨100⟩–⟨110⟩ 边（粉线）为镜面对称映射 ⟨111⟩ 顶点，所得 {111} 极点即主滑移面法线。'],
  ['③ 找向', '③ 找主滑移方向：以 ⟨100⟩–⟨111⟩ 边（蓝线）为镜面对称映射 ⟨110⟩ 顶点，所得 ⟨110⟩ 极点即主滑移方向。两条镜面边均过 ⟨100⟩ 顶点。'],
  ['④ 转动', '④ 拉伸时，F 沿大圆转向主滑移方向（金色实线）；抵达 ⟨100⟩–⟨111⟩ 边后进入双滑移，沿该边移至共轭终点（金色虚线）。压缩时则转向滑移面法线。'],
];
// F 正好在角上或边上：几个滑移系的 m 并列最大，镜像法只挑出其中一个。
const SLIP_SPECIAL = {
  '<100> 角': 'F 位于 ⟨100⟩ 顶点（如 [001]）：8 个等价滑移系 m = 0.408，初始即发生多滑移。',
  '<110> 角': 'F 位于 ⟨110⟩ 顶点（如 [011]）：4 个等价滑移系 m = 0.408，初始即发生多滑移。',
  '<111> 角': 'F 位于 ⟨111⟩ 顶点（如 [111]）：6 个等价滑移系 m = 0.272，初始即发生多滑移；与 F 垂直的那个 {111} 面上所有滑移方向 λ = 90°，m = 0，不开动。',
  '<100>–<111> 边': 'F 位于 ⟨100⟩–⟨111⟩ 边上：2 个滑移系取向因子相等，直接进入双滑移，无单滑移阶段。',
  '<100>–<110> 边': 'F 位于 ⟨100⟩–⟨110⟩ 边上：2 个滑移系取向因子相等，直接进入双滑移。',
  '<110>–<111> 边': 'F 位于 ⟨110⟩–⟨111⟩ 边上：2 个滑移系取向因子相等，直接进入双滑移。',
};
const MEASURE_NOTE = '依次点选两个极点，以最近两次选中为准。金色粗弧为两极点间的球面大圆弧，弧度即两法线夹角（超过 90° 时取补角为晶面夹角）。粉色大圆为两晶面所属晶带，金环标出晶带轴 [uvw] = n₁ × n₂，距该晶带大圆处处 90°。纸面作图时，可借助吴氏网将两极点转至同一经线读角。';
// 课本 (001) 标准投影图的读法。
const READING = `
  <ul class="hint reading">
    <li><b>朝向</b>：从 +z 俯视：x [100] 朝下，y [010] 朝右，z [001] 垂直纸面朝外。</li>
    <li><b>方位看 (h, k)</b>：h 正向下、负向上；k 正向右、负向左。</li>
    <li><b>远近看 l</b>：cosθ = l / √(h² + k² + l²)，r = R·tan(θ/2)；l 占比越大越靠圆心。</li>
    <li><b>零指数线</b>：外圆为 (hk0)（晶面平行于 z 轴）；水平直径过 (010) 为 (0kl)；竖直直径过 (100) 为 (h0l)。</li>
    <li><b>晶带加法</b>：(001) + (111) → (112)，相加所得新极点必落在两极点之间的大圆上。</li>
  </ul>`;

function scenePalette(dark) {
  if (dark) {
    return {
      sphereSurface: '#8ca3ba', sphereWire: '#66758a', sphereGrid: '#69cdb9',
      sphereOpacity: 0.045, wireOpacity: 0.22, gridOpacity: 0.23,
      plane: '#aeb8c8', planeOpacity: 0.22, planeGrid: '#78899d', planeGridOpacity: 0.36,
      planeOutline: '#b5c0cf', planeOutlineOpacity: 0.62,
      standardCurve: '#69d2bd', standardCurveMajor: '#a0f4e3',
      standardCurveOpacity: 0.54, standardCurveMajorOpacity: 0.82,
      standardPole: '#7de1cf', standardPoleMajor: '#b0fff0', standardLabel: '#b2fff1',
      zone: '#65cbb8', zoneMajor: '#8cebd8', zoneOpacity: 0.32, zoneMajorOpacity: 0.62,
      pole: '#65cbb8', poleMajor: '#9cf1df', label: '#8ef0dd',
      labelStroke: 'rgba(8, 14, 24, 0.88)',
      selectedPole: '#d79a24', projection: '#ef3767', source: '#768296', slipDir: '#6fa8ec',
      guideRim: '#3cc79c', guideRow: '#a49cf0', guideCol: '#f07c50',
    };
  }
  return {
    sphereSurface: '#60798f', sphereWire: '#70859a', sphereGrid: '#238b7c',
    sphereOpacity: 0.055, wireOpacity: 0.26, gridOpacity: 0.28,
    plane: '#657486', planeOpacity: 0.17, planeGrid: '#687b8d', planeGridOpacity: 0.34,
    planeOutline: '#4f6477', planeOutlineOpacity: 0.62,
    standardCurve: '#158b79', standardCurveMajor: '#056f61',
    standardCurveOpacity: 0.52, standardCurveMajorOpacity: 0.78,
    standardPole: '#178a79', standardPoleMajor: '#075f55', standardLabel: '#075f55',
    zone: '#168b79', zoneMajor: '#087565', zoneOpacity: 0.31, zoneMajorOpacity: 0.58,
    pole: '#168b79', poleMajor: '#096f62', label: '#126f64',
    labelStroke: 'rgba(238, 243, 247, 0.94)',
    selectedPole: '#bd7c12', projection: '#d73564', source: '#697788', slipDir: '#2d6fb8',
    guideRim: '#1d9e75', guideRow: '#7f77dd', guideCol: '#d85a30',
  };
}

function keyOf(hkl) {
  return hkl.join(',');
}

function unitOf(hkl) {
  const n = Math.hypot(hkl[0], hkl[1], hkl[2]);
  return new THREE.Vector3(hkl[0] / n, hkl[1] / n, hkl[2] / n);
}

export function compact(hkl) {
  return hkl.map((value) => {
    const digits = String(Math.abs(value));
    if (value >= 0) return digits;
    return [...digits].map((digit) => `${digit}\u0304`).join('');
  }).join('');
}

function lineMaterial(color, opacity) {
  return new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
}

function lineLoop(points, material) {
  return new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(points), material);
}

function lineOf(points, material) {
  return new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), material);
}

function planarCircle(radius, z, material, segments) {
  const points = [];
  for (let i = 0; i < segments; i += 1) {
    const angle = (i / segments) * Math.PI * 2;
    points.push(new THREE.Vector3(Math.cos(angle) * radius, Math.sin(angle) * radius, z));
  }
  return lineLoop(points, material);
}

function basisOf(axis) {
  const n = new THREE.Vector3(...axis).normalize();
  const helper = Math.abs(n.z) < 0.86 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
  const a = new THREE.Vector3().crossVectors(n, helper).normalize();
  const b = new THREE.Vector3().crossVectors(n, a).normalize();
  return { a, b };
}

function greatCircle(axis, radius, material) {
  const { a, b } = basisOf(axis);
  const points = [];
  for (let i = 0; i < 192; i += 1) {
    const t = (i / 192) * Math.PI * 2;
    points.push(a.clone().multiplyScalar(Math.cos(t)).addScaledVector(b, Math.sin(t)).multiplyScalar(radius));
  }
  return lineLoop(points, material);
}

function projectedCircle(axis, radius, material) {
  const group = new THREE.Group();
  for (const arc of planeZoneArcs(axis)) {
    const points = arc.map(([x, y]) => new THREE.Vector3(x * radius, y * radius, 0.018));
    if (points.length > 1) group.add(lineOf(points, material));
  }
  return group;
}

function glyphGeometry(fold, baseSize) {
  if (fold === '四重') {
    const geometry = new THREE.CylinderGeometry(baseSize * 0.88, baseSize * 0.88, baseSize * 0.34, 4);
    geometry.rotateX(Math.PI / 2);
    geometry.rotateZ(Math.PI / 4);
    return geometry;
  }
  if (fold === '三重') {
    const geometry = new THREE.CylinderGeometry(baseSize * 0.96, baseSize * 0.96, baseSize * 0.34, 3);
    geometry.rotateX(Math.PI / 2);
    geometry.rotateZ(-Math.PI / 6);
    return geometry;
  }
  if (fold === '二重') {
    const geometry = new THREE.SphereGeometry(baseSize * 0.72, 18, 10);
    geometry.scale(1.45, 0.66, 0.42);
    return geometry;
  }
  return new THREE.SphereGeometry(baseSize * 0.5, 16, 10);
}

function glyphLayer(records, options) {
  const root = new THREE.Group();
  const grouped = new Map();
  for (const record of records) {
    if (!grouped.has(record.fold)) grouped.set(record.fold, []);
    grouped.get(record.fold).push(record);
  }
  const dummy = new THREE.Object3D();
  for (const [fold, list] of grouped) {
    const color = fold === '一般' ? options.regularColor : options.symmetryColor;
    const mesh = new THREE.InstancedMesh(
      glyphGeometry(fold, options.baseSize),
      new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.1,
        roughness: 0.28,
        metalness: 0.03,
        side: THREE.DoubleSide,
        depthTest: options.depthTest,
        depthWrite: options.depthTest,
      }),
      list.length,
    );
    list.forEach((record, index) => {
      const position = options.positionFor(record);
      dummy.position.copy(position);
      dummy.quaternion.copy(options.quaternionFor(record, position));
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(index, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.renderOrder = options.renderOrder;
    root.add(mesh);
  }
  return { root };
}

function glyphMesh(record, { position, quaternion, baseSize, color, depthTest }) {
  const mesh = new THREE.Mesh(
    glyphGeometry(record.fold, baseSize),
    new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.23,
      roughness: 0.24,
      metalness: 0.1,
      side: THREE.DoubleSide,
      depthTest,
      depthWrite: depthTest,
    }),
  );
  mesh.position.copy(position);
  mesh.quaternion.copy(quaternion);
  return mesh;
}

function makeSprite(text, color, stroke, selected, requestedHeight = null) {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 128;
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, 384, 128);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `${selected ? 800 : 700} 64px "Noto Sans CJK SC", sans-serif`;
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.strokeStyle = stroke;
  g.fillStyle = color;
  // 负号上横线自己画：组合字符 U+0304 在不同字体里位置飘，常常压到数字或偏到旁边。
  const glyphs = [];
  for (const ch of text) {
    if ((ch === '̄' || ch === '̅') && glyphs.length) glyphs[glyphs.length - 1].bar = true;
    else glyphs.push({ ch, bar: false, w: g.measureText(ch).width });
  }
  const gap = 3;
  const total = glyphs.reduce((sum, item) => sum + item.w, 0) + gap * (glyphs.length - 1);
  let x = 192 - total / 2;
  for (const item of glyphs) {
    item.x = x + item.w / 2;
    x += item.w + gap;
  }
  for (const pass of ['stroke', 'fill']) {
    for (const item of glyphs) {
      if (pass === 'stroke') {
        g.lineWidth = selected ? 13 : 11;
        g.strokeText(item.ch, item.x, 70);
      } else g.fillText(item.ch, item.x, 70);
      if (!item.bar) continue;
      g.beginPath();
      g.moveTo(item.x - item.w * 0.34, 28);
      g.lineTo(item.x + item.w * 0.34, 28);
      g.lineWidth = pass === 'stroke' ? 15 : 6;
      g.strokeStyle = pass === 'stroke' ? stroke : color;
      g.stroke();
      g.strokeStyle = stroke;
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.minFilter = THREE.LinearFilter;
  map.generateMipmaps = false;
  const material = new THREE.SpriteMaterial({
    map, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
  });
  const sprite = new THREE.Sprite(material);
  const height = requestedHeight ?? (selected ? 0.25 : 0.21);
  sprite.scale.set(height * 3, height, 1);
  return sprite;
}

function clearGroup(group) {
  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();
  group.traverse((object) => {
    if (object.geometry) geometries.add(object.geometry);
    const list = object.material ? [].concat(object.material) : [];
    for (const material of list) {
      materials.add(material);
      if (material.map) textures.add(material.map);
    }
  });
  group.clear();
  for (const texture of textures) texture.dispose();
  for (const material of materials) material.dispose();
  for (const geometry of geometries) geometry.dispose();
}

function spherePosition(record) {
  return new THREE.Vector3(...poleShellPoint(record.hkl));
}

function sphereQuaternion(record) {
  return new THREE.Quaternion().setFromUnitVectors(Z, unitOf(record.hkl));
}

function planePosition(record) {
  return new THREE.Vector3(record.x * SPHERE_RADIUS, record.y * SPHERE_RADIUS, 0.025);
}

function diskPoint(v) {
  const xy = stereoProject(v);
  return xy ? new THREE.Vector3(xy[0] * SPHERE_RADIUS, xy[1] * SPHERE_RADIUS, 0.04) : null;
}

// a、b 两极点间大圆弧在投影面上的投影。
export function diskArc(a, b) {
  const ua = unitOf(a);
  const ub = unitOf(b);
  const points = [];
  for (let i = 0; i <= 48; i += 1) {
    const p = ua.clone().lerp(ub, i / 48).normalize();
    const at = diskPoint([p.x, p.y, p.z]);
    if (at) points.push(at);
  }
  return points;
}

// ② 的镜像虚线：<111> 角连到滑移面极点。镜子 <100>–<110> 在外圆上时，镜像落在下半球，
// 虚线走到外圆的 <110> 角，再从对径点接回上半球的 s.plane。
export function mirrorDashes(s) {
  if (s.c110[2] !== 0) return [diskArc(s.c111, s.plane)];
  return [diskArc(s.c111, s.c110), diskArc(s.c110.map((x) => -x), s.plane)];
}

// 外圆上的极点两端都在投影面上。课本 (001) 标准图除 (100)(010)(110)(1̄10) 外，
// 还标对径的 (1̄00)(01̄0)(1̄1̄0)(11̄0)；polesUpTo 只留一端（计数不变），这里补上另一端。
export function standardPoles(records) {
  const rim = records
    .filter((record) => record.hkl[2] === 0)
    .map((record) => ({ ...record, hkl: record.hkl.map((v) => (v === 0 ? 0 : -v)), x: -record.x, y: -record.y }));
  return [...records, ...rim];
}

// 俯视时晶带轴指数写在投影面的金环旁，放在标准图同一极点指数的另一侧。
export function flatLabelSpot(record) {
  const at = planePosition(record);
  const u = new THREE.Vector3(record.x, record.y, 0);
  const r = u.length();
  if (r < 0.01) at.add(new THREE.Vector3(-0.3, 0.32, 0));
  else if (r > 0.95) at.addScaledVector(u.normalize(), -0.34);
  else at.add(new THREE.Vector3(u.y, -u.x, 0).normalize().multiplyScalar(0.3));
  at.z = 0.085;
  return at;
}

function rod(from, to, radius, material) {
  const dir = to.clone().sub(from);
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, dir.length(), 10), material);
  mesh.position.copy(from).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return mesh;
}

function cellPoint(p) {
  return new THREE.Vector3((p[0] - 0.5) * CELL, (p[1] - 0.5) * CELL, (p[2] - 0.5) * CELL);
}

function planeQuaternion(record) {
  if (record.x * record.x + record.y * record.y < 0.0001) return new THREE.Quaternion();
  return new THREE.Quaternion().setFromAxisAngle(Z, Math.atan2(record.y, record.x));
}

export async function mount(stage, side) {
  const aspect0 = (stage.clientWidth || 960) / Math.max(stage.clientHeight || 640, 1);
  const dist0 = fittedDistance(aspect0);
  const view = createView(stage, {
    target: [0, 0, 0],
    position: HOME.map((v) => v * dist0),
    label: '立方晶系 (001) 极射投影参考球',
  });
  view.camera.fov = 36;
  view.camera.near = 0.05;
  view.camera.far = 100;
  view.camera.updateProjectionMatrix();
  view.controls.enablePan = false;
  view.controls.rotateSpeed = 0.62;
  view.controls.zoomSpeed = 0.78;
  view.controls.dampingFactor = 0.075;
  view.renderer.toneMapping = THREE.ACESFilmicToneMapping;

  for (const child of [...view.scene.children]) {
    if (child.isLight) view.scene.remove(child);
  }
  view.scene.add(new THREE.HemisphereLight(0xffffff, 0x415064, 1.55));
  const keyLight = new THREE.DirectionalLight(0xffffff, 1.85);
  keyLight.position.set(5, -6, 8);
  const fillLight = new THREE.DirectionalLight(0x9debd9, 0.72);
  fillLight.position.set(-5, 4, 3);
  view.scene.add(keyLight, fillLight);

  const sphereRoot = new THREE.Group();
  const planeRoot = new THREE.Group();
  const planeCurveRoot = new THREE.Group();
  const planePoleRoot = new THREE.Group();
  const planeLabelRoot = new THREE.Group();
  const zoneRoot = new THREE.Group();
  const poleRoot = new THREE.Group();
  const labelRoot = new THREE.Group();
  const selectionRoot = new THREE.Group();
  const crystalRoot = new THREE.Group();
  const normalRoot = new THREE.Group();
  const measureRoot = new THREE.Group();
  const guideRoot = new THREE.Group();
  const slipRoot = new THREE.Group();
  const roots = [sphereRoot, planeRoot, planeCurveRoot, planePoleRoot, planeLabelRoot, zoneRoot, poleRoot, labelRoot, selectionRoot, crystalRoot, normalRoot, measureRoot, guideRoot, slipRoot];
  view.scene.add(...roots);
  let activeLabels = [];

  const state = {
    // 默认稀疏：常用档在 3D 下球面和投影各标一遍，约 60 个标签互相压。
    limit: 3,
    selected: [1, 1, 1],
    show: { poles: true, labels: true, zones: true, plane: true, guide: true },
    pointer: null,
    step: 4,
    mode: 'view',
    pair: [[1, 0, 0], [1, 1, 1]],
    force: [-1, 2, 3],
    flat: false,
    slipStep: 4,
  };
  let gesture = { selected: [1, 1, 1], snapshot: null, resetCamera: false, down: false };
  let settleTimer = 0;
  let frameRequest = 0;
  let lastPointerUp = 0;

  side.innerHTML = `
    <h2>极射投影</h2>
    <section>
      <div class="sec-title">点选方式</div>
      <div class="seg cols-3" id="mode">
        <button type="button" data-mode="view" aria-pressed="true">看投影</button>
        <button type="button" data-mode="measure" aria-pressed="false">测夹角·晶带</button>
        <button type="button" data-mode="slip" aria-pressed="false">求滑移系</button>
      </div>
    </section>
    <section id="slip-box" hidden>
      <label class="field"><span>拉伸轴 F</span><input id="slip-f" type="text" value="-1 2 3" spellcheck="false" aria-label="拉伸轴指数" /></label>
      <p class="error" id="slip-err" role="alert"></p>
      <div class="sec-title">常考的 F</div>
      <div class="seg cols-3" id="slip-presets">
        <button type="button" data-f="-1 2 3">[1̄23] 一般</button>
        <button type="button" data-f="0 0 1">[001] 角</button>
        <button type="button" data-f="0 1 1">[011] 角</button>
        <button type="button" data-f="1 1 1">[111] 角</button>
        <button type="button" data-f="-1 1 2">[1̄12] 边</button>
        <button type="button" data-f="0 1 2">[012] 边</button>
      </div>
      <div class="sec-title">作图步骤（FCC，{111}⟨110⟩）</div>
      <div class="seg cols-4" id="slip-steps"></div>
    </section>
    <section id="steps-box">
      <div class="sec-title">投影怎么来</div>
      <div class="seg cols-4" id="steps"></div>
    </section>
    <p class="hint" id="step-note"></p>
    <section>
      <div class="sec-title">指数密度</div>
      <div class="seg cols-3" id="density"></div>
    </section>
    <section id="pole-box">
      <div id="pole-single" class="sec">
        <label class="field"><span>选中极点</span><select id="pole-pick"></select></label>
      </div>
      <div id="pole-pair" class="sec" hidden>
        <label class="field"><span>测量极点 1</span><select id="pole-a"></select></label>
        <label class="field"><span>测量极点 2</span><select id="pole-b"></select></label>
      </div>
    </section>
    <section class="readout" id="stats" aria-live="polite"></section>
    <section>
      <div class="sec-title">显示</div>
      <div class="tiles" id="toggles"></div>
    </section>
    <section id="reading-box">
      <div class="sec-title">怎么读 (001) 标准投影图</div>
      ${READING}
    </section>
  `;
  const density = side.querySelector('#density');
  for (const row of DENSITY) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = row.label;
    button.dataset.limit = String(row.limit);
    button.setAttribute('aria-pressed', String(row.limit === state.limit));
    density.appendChild(button);
  }
  const steps = side.querySelector('#steps');
  STEPS.forEach(([label], index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.dataset.step = String(index + 1);
    button.setAttribute('aria-pressed', String(index + 1 === state.step));
    steps.appendChild(button);
  });
  const slipSteps = side.querySelector('#slip-steps');
  SLIP_STEPS.forEach(([label], index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.dataset.step = String(index + 1);
    button.setAttribute('aria-pressed', String(index + 1 === state.slipStep));
    slipSteps.appendChild(button);
  });
  const modeBox = side.querySelector('#mode');
  const toggles = side.querySelector('#toggles');
  for (const [name, label, tone] of [['poles', '极点', 'stereo-pole'], ['labels', '指数', 'stereo-pole'], ['zones', '晶带线', 'stereo-pole'], ['plane', '投影面', 'stereo-plane'], ['guide', '读图线', 'stereo-guide']]) {
    toggles.insertAdjacentHTML('beforeend', `<label class="tile" data-tone="${tone}"><input type="checkbox" data-k="${name}" checked />${label}</label>`);
  }

  const badge = document.createElement('div');
  badge.className = 'plate';
  badge.innerHTML = '<strong>立方晶系</strong><span id="stereo-plate-sub">[001] 标准取向</span>';
  const legend = document.createElement('div');
  legend.className = 'stage-legend';
  const mark = (style) => `<i aria-hidden="true" style="display:inline-block;flex:0 0 auto;${style}"></i>`;
  const LEGENDS = {
    sphere: [
      `<span>${mark('width:9px;height:9px;background:var(--g-pole);border-radius:1px')}四重</span>`,
      `<span>${mark('width:11px;height:10px;background:var(--g-pole);clip-path:polygon(50% 0,100% 100%,0 100%)')}三重</span>`,
      `<span>${mark('width:13px;height:7px;background:var(--g-pole);border-radius:50%')}二重</span>`,
      `<span>${mark('width:8px;height:8px;background:var(--g-pole-soft);border-radius:50%')}一般</span>`,
      `<span>${mark('width:15px;border-top:2px solid var(--g-zone)')}晶带大圆</span>`,
      `<span>${mark('width:9px;height:9px;background:var(--g-sel);border-radius:50%')}选中极点</span>`,
      `<span>${mark('width:15px;border-top:2px dashed var(--g-ray)')}投影射线</span>`,
    ],
    flat: [
      '<span>+x [100] 朝下</span>',
      '<span>+y [010] 朝右</span>',
      '<span>+z [001] 朝你</span>',
      `<span>${mark('width:15px;border-top:2px solid var(--g-rim)')}外圆 (hk0)</span>`,
      `<span>${mark('width:15px;border-top:2px solid var(--g-row)')}水平直径 (0kl)</span>`,
      `<span>${mark('width:15px;border-top:2px solid var(--g-col)')}竖直直径 (h0l)</span>`,
    ],
    slip: [
      `<span>${mark('width:9px;height:9px;background:var(--g-sel);border-radius:50%')}拉伸轴 F</span>`,
      `<span>${mark('width:9px;height:9px;background:var(--g-ray);border-radius:50%')}滑移面法线</span>`,
      `<span>${mark('width:9px;height:9px;background:var(--g-dir);border-radius:50%')}滑移方向</span>`,
      `<span>${mark('width:15px;border-top:2px solid var(--g-zone)')}标准三角形</span>`,
    ],
  };
  let legendKind = '';
  const tools = stageTools(tool('top', '俯视 (001)', 'top'), tool('reset', '复位视角', 'reset'));
  stage.append(badge, legend, tools);

  // 图例颜色直接取场景里用的颜色，图上是什么色，图例就是什么色。
  function paintLegend(colors) {
    legend.style.setProperty('--g-pole', colors.poleMajor);
    legend.style.setProperty('--g-pole-soft', colors.pole);
    legend.style.setProperty('--g-zone', colors.zoneMajor);
    legend.style.setProperty('--g-sel', colors.selectedPole);
    legend.style.setProperty('--g-ray', colors.projection);
    legend.style.setProperty('--g-dir', colors.slipDir);
    legend.style.setProperty('--g-rim', colors.guideRim);
    legend.style.setProperty('--g-row', colors.guideRow);
    legend.style.setProperty('--g-col', colors.guideCol);
  }

  function palette() {
    return scenePalette(themeNow() === 'dark');
  }

  let alive = true;

  function frame(keep) {
    if (!alive) return;
    if (!keep) {
      // update() 会把还没衰减完的拖动增量加回刚设好的机位。
      view.controls._sphericalDelta.set(0, 0, 0);
      view.controls._panOffset.set(0, 0, 0);
    }
    if (!keep && state.flat) {
      state.flat = false;
      applyVisibility();
    }
    const dir = keep ? view.camera.position.clone() : new THREE.Vector3(...HOME);
    if (dir.lengthSq() < 1e-6) dir.set(...HOME);
    dir.normalize().multiplyScalar(fittedDistance(view.camera.aspect || 1));
    view.camera.position.copy(dir);
    view.camera.up.set(0, 0, 1);
    view.controls.target.set(0, 0, 0);
    view.camera.lookAt(0, 0, 0);
    const distance = dir.length();
    view.controls.minDistance = distance * 0.56;
    view.controls.maxDistance = distance * 2.15;
    view.controls.update();
    view.paint();
  }

  // 从 +z 往下看：x 朝下、y 朝右，和课本上的 (001) 标准投影图一个朝向。
  // 极角留一点点，OrbitControls 在正顶上取不出朝向。
  // focus：只看投影面上的一块（求滑移系时对准标准三角形那一片）。
  function topView(focus = null) {
    if (!alive) return;
    view.controls._sphericalDelta.set(0, 0, 0);
    view.controls._panOffset.set(0, 0, 0);
    const center = focus ? focus.center : new THREE.Vector3();
    // 不对焦时留出外圆外面那圈指数的位置。
    const distance = focus ? fittedDistance(view.camera.aspect || 1, focus.half) : fittedDistance(view.camera.aspect || 1) * 1.12;
    view.controls.minDistance = Math.min(view.controls.minDistance, distance * 0.8);
    view.camera.position.set(center.x + distance * Math.sin(0.002), center.y, distance * Math.cos(0.002));
    view.camera.up.set(0, 0, 1);
    view.controls.target.copy(center);
    view.camera.lookAt(center);
    view.controls.update();
    state.flat = true;
    applyVisibility();
    view.paint();
  }

  function activeHkls() {
    return state.mode === 'measure' ? state.pair : [state.selected];
  }

  function activeColors(colors) {
    return [colors.selectedPole, colors.projection];
  }

  function effectiveStep() {
    return state.mode !== 'view' || state.flat ? 4 : state.step;
  }

  function readMeasure(m) {
    const [a, b] = state.pair;
    const others = m.members.filter((record) => ![a, b].some((hkl) => keyOf(hkl) === keyOf(record.hkl)));
    const list = others.slice(0, 6).map((record) => showBars(formatMiller(record.hkl, 'plane'))).join(' ');
    const more = others.length > 6 ? ` 等 ${others.length} 个` : '';
    const wide = m.angle > 90.05 ? `<div><dt>两法线</dt><dd>${m.angle.toFixed(1)}°</dd></div>` : '';
    side.querySelector('#stats').innerHTML = `
      <b class="readout-main">${showBars(formatMiller(a, 'plane'))} 与 ${showBars(formatMiller(b, 'plane'))}</b>
      <dl class="metrics${wide ? '' : ' cols-2'}">
        <div><dt>晶面夹角</dt><dd>${m.planeAngle.toFixed(1)}°</dd></div>
        <div><dt>晶带轴</dt><dd>${m.axis ? showBars(formatMiller(m.axis, 'direction')) : '—'}</dd></div>
        ${wide}
      </dl>
      <p class="hint">同一晶带上的其他晶面：${list || '当前密度下没有'}${more}</p>
      ${m.sum ? `<p class="hint">加法规则：${showBars(formatMiller(a, 'plane'))} + ${showBars(formatMiller(b, 'plane'))} → ${showBars(formatMiller(m.sum, 'plane'))}，新极点落在两极点之间的大圆上（图中金色小环）。</p>` : ''}`;
  }

  function readSlip(s) {
    // 指数和图上的点一致：面法线写上半球那一端。
    if (s.ties.length > 1) {
      const list = s.ties.map((row) => `${showBars(formatMiller(upperEnd(row.n), 'plane'))}${showBars(formatMiller(upperEnd(row.d), 'direction'))}`).join('　');
      const whereText = s.where.replace(/<([^>]+)>/g, '⟨$1⟩');
      side.querySelector('#stats').innerHTML = `
        <span class="readout-kicker">F 位于${whereText} · ${s.ties.length} 个滑移系同时开动</span>
        <b class="readout-main">m = ${s.ties[0].m.toFixed(3)}</b>
        <p class="hint">${list}</p>
        <p class="hint">${SLIP_SPECIAL[s.where]}</p>`;
      return;
    }
    const acute = (v) => ((s.f[0] * v[0] + s.f[1] * v[1] + s.f[2] * v[2]) < 0 ? v.map((x) => (x === 0 ? 0 : -x)) : v);
    const top = s.systems.slice(0, 3)
      .map((row) => `${showBars(formatMiller(upperEnd(row.n), 'plane'))}${showBars(formatMiller(acute(row.d), 'direction'))} ${row.m.toFixed(3)}`)
      .join('；');
    const check = s.plane.reduce((sum, value, i) => sum + value * s.dir[i], 0);
    const image = s.plane.map((x) => (x === 0 ? 0 : -x));
    const rim = s.c110[2] === 0
      ? `⟨111⟩ 顶点的镜像 ${showBars(formatMiller(image, 'plane'))} 在下半球，图上取对径点 ${showBars(formatMiller(s.plane, 'plane'))}，二者是同一晶面。`
      : '';
    side.querySelector('#stats').innerHTML = `
      <span class="readout-kicker">FCC 主滑移系</span>
      <b class="readout-main">${showBars(formatMiller(s.plane, 'plane'))}${showBars(formatMiller(s.dir, 'direction'))}</b>
      <dl class="metrics">
        <div><dt>施密特因子 m</dt><dd>${s.m.toFixed(3)}</dd></div>
        <div><dt>φ（F 与面法线）</dt><dd>${s.phi.toFixed(1)}°</dd></div>
        <div><dt>λ（F 与方向）</dt><dd>${s.lambda.toFixed(1)}°</dd></div>
      </dl>
      <p class="hint">标准三角形 ${[s.c100, s.c110, s.c111].map((c) => showBars(formatMiller(c, 'direction'))).join('–')}。${rim}点积检验：面·向 = ${check}，滑移方向在滑移面内。m = cosφ·cosλ，12 个滑移系中取向因子前三：${top}。</p>`;
  }

  // 俯视读图：方向看 (h, k) 的影子，远近看 l 占的比例。
  function guideText(record) {
    const [h, k, l] = record.hkl;
    const n = h * h + k * k + l * l;
    if (!h && !k) return '俯视读图：(h, k) 均为 0，极点位于投影圆圆心。';
    const ud = h > 0 ? '下' : h < 0 ? '上' : '';
    const lr = k > 0 ? '右' : k < 0 ? '左' : '';
    const line = l === 0 ? 'l = 0，落在外圆上，晶面平行于 z 轴。'
      : h === 0 ? 'h = 0，落在过 (010) 的水平直径上。'
        : k === 0 ? 'k = 0，落在过 (100) 的竖直直径上。' : '';
    return `俯视读图（x 朝下、y 朝右）：(h, k) 指向${lr && ud ? lr + ud : lr || ud}方；cosθ = ${l}/√${n} = ${(l / Math.sqrt(n)).toFixed(3)}，r = R·tan(θ/2) = ${record.rText} R。${line}`;
  }

  function read(record) {
    const box = side.querySelector('#stats');
    box.innerHTML = `
      <b class="readout-main">${showBars(formatMiller(record.hkl, 'plane'))}</b>
      <dl class="metrics">
        <div><dt>对称性</dt><dd>${symmetryText(record.fold)}</dd></div>
        <div><dt>与 [001] 夹角</dt><dd>${record.thetaText}°</dd></div>
        <div><dt>投影半径</dt><dd>${record.rText} R</dd></div>
      </dl>
      <p class="hint">${guideText(record)}</p>`;
  }

  function buildSphere(colors) {
    const geometry = new THREE.SphereGeometry(SPHERE_RADIUS, 40, 24);
    const surface = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
      color: colors.sphereSurface,
      transparent: true,
      opacity: colors.sphereOpacity,
      side: THREE.DoubleSide,
      depthWrite: false,
    }));
    surface.renderOrder = 0;
    sphereRoot.add(surface);
    const wire = new THREE.LineSegments(
      new THREE.WireframeGeometry(geometry),
      new THREE.LineBasicMaterial({ color: colors.sphereWire, transparent: true, opacity: colors.wireOpacity, depthWrite: false }),
    );
    wire.renderOrder = 1;
    sphereRoot.add(wire);
    const grid = lineMaterial(colors.sphereGrid, colors.gridOpacity);
    for (const latitude of [-60, -30, 0, 30, 60]) {
      const radians = THREE.MathUtils.degToRad(latitude);
      const ring = planarCircle(SPHERE_RADIUS * Math.cos(radians), SPHERE_RADIUS * Math.sin(radians), grid, 144);
      ring.renderOrder = 2;
      sphereRoot.add(ring);
    }
    for (let azimuth = 0; azimuth < 180; azimuth += 15) {
      const angle = THREE.MathUtils.degToRad(azimuth);
      const points = [];
      for (let i = 0; i < 144; i += 1) {
        const polar = (i / 144) * Math.PI * 2;
        const radial = SPHERE_RADIUS * Math.sin(polar);
        points.push(new THREE.Vector3(radial * Math.cos(angle), radial * Math.sin(angle), SPHERE_RADIUS * Math.cos(polar)));
      }
      const meridian = lineLoop(points, grid);
      meridian.renderOrder = 2;
      sphereRoot.add(meridian);
    }
  }

  function buildPlane(colors) {
    const disk = new THREE.Mesh(
      new THREE.CircleGeometry(SPHERE_RADIUS * 1.025, 128),
      new THREE.MeshBasicMaterial({
        color: colors.plane, transparent: true, opacity: colors.planeOpacity, side: THREE.DoubleSide, depthWrite: false,
      }),
    );
    disk.renderOrder = 1;
    planeRoot.add(disk);
    const grid = lineMaterial(colors.planeGrid, colors.planeGridOpacity);
    const outline = lineMaterial(colors.planeOutline, colors.planeOutlineOpacity);
    for (const colatitude of [15, 30, 45, 60, 75]) {
      const radius = Math.tan(THREE.MathUtils.degToRad(colatitude) / 2) * SPHERE_RADIUS;
      const circle = planarCircle(radius, 0.006, grid, 128);
      circle.renderOrder = 3;
      planeRoot.add(circle);
    }
    const radial = [];
    for (let angle = 0; angle < 180; angle += 15) {
      const radians = THREE.MathUtils.degToRad(angle);
      const x = Math.cos(radians) * SPHERE_RADIUS;
      const y = Math.sin(radians) * SPHERE_RADIUS;
      radial.push(new THREE.Vector3(-x, -y, 0.006), new THREE.Vector3(x, y, 0.006));
    }
    const spokes = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(radial), grid);
    spokes.renderOrder = 3;
    planeRoot.add(spokes);
    const rim = planarCircle(SPHERE_RADIUS, 0.01, outline, 192);
    rim.renderOrder = 4;
    planeRoot.add(rim);
    const cross = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-0.1, 0, 0.012), new THREE.Vector3(0.1, 0, 0.012),
      new THREE.Vector3(0, -0.1, 0.012), new THREE.Vector3(0, 0.1, 0.012),
    ]), outline);
    cross.renderOrder = 4;
    planeRoot.add(cross);
  }

  function buildStandard(colors) {
    const regular = lineMaterial(colors.standardCurve, colors.standardCurveOpacity);
    regular.depthTest = false;
    const major = lineMaterial(colors.standardCurveMajor, colors.standardCurveMajorOpacity);
    major.depthTest = false;
    for (const zone of zonesUpTo(3)) {
      const curves = projectedCircle(zone.axis, SPHERE_RADIUS, zone.normSq === 1 ? major : regular);
      curves.children.forEach((curve) => { curve.renderOrder = 10; });
      planeCurveRoot.add(curves);
    }
    const records = standardPoles(polesUpTo(3));
    const active = new Set(activeHkls().map(keyOf));
    const layer = glyphLayer(records.filter((record) => !active.has(keyOf(record.hkl))), {
      baseSize: 0.105,
      regularColor: colors.standardPole,
      symmetryColor: colors.standardPoleMajor,
      depthTest: false,
      renderOrder: 14,
      positionFor: planePosition,
      quaternionFor: planeQuaternion,
    });
    planePoleRoot.add(layer.root);
    for (const record of records) {
      const projected = planePosition(record);
      const labelPosition = projected.clone();
      // 按课本平面图排：外圆上的写在圆外，圆心的写在左下，其余的错开到直径、对角线旁边，不压线。
      const r = Math.hypot(record.x, record.y);
      const u = new THREE.Vector3(record.x, record.y, 0).normalize();
      if (r < 0.01) labelPosition.set(0.3, -0.32, 0);
      else if (r > 0.95) labelPosition.addScaledVector(u, 0.24 + 0.22 * Math.abs(u.y));
      else labelPosition.add(new THREE.Vector3(-u.y, u.x, 0).multiplyScalar(0.3));
      labelPosition.z = 0.085;
      const sprite = makeSprite(compact(record.hkl), colors.standardLabel, colors.labelStroke, false, 0.27);
      sprite.position.copy(labelPosition);
      sprite.renderOrder = 24;
      planeLabelRoot.add(sprite);
    }
  }

  function buildZones(colors, zoneLimit) {
    const regular = lineMaterial(colors.zone, colors.zoneOpacity);
    const major = lineMaterial(colors.zoneMajor, colors.zoneMajorOpacity);
    for (const zone of zonesUpTo(zoneLimit)) {
      const circle = greatCircle(zone.axis, SPHERE_RADIUS * 1.008, zone.normSq <= 2 ? major : regular);
      circle.renderOrder = 4;
      zoneRoot.add(circle);
    }
  }

  function buildPoles(colors, records) {
    const active = new Set(activeHkls().map(keyOf));
    const layer = glyphLayer(records.filter((record) => !active.has(keyOf(record.hkl))), {
      baseSize: 0.1,
      regularColor: colors.pole,
      symmetryColor: colors.poleMajor,
      depthTest: true,
      renderOrder: 6,
      positionFor: spherePosition,
      quaternionFor: sphereQuaternion,
    });
    poleRoot.add(layer.root);
  }

  function buildLabels(colors, records) {
    const preset = DENSITY.find((row) => row.limit === state.limit);
    const maxLabels = narrowScreen() ? preset.mobileLabels : preset.desktopLabels;
    const activeKeys = activeHkls().map(keyOf);
    const rank = (record) => {
      const at = activeKeys.indexOf(keyOf(record.hkl));
      return at < 0 ? activeKeys.length : at;
    };
    const extra = activeHkls()
      .filter((hkl) => !records.some((record) => keyOf(record.hkl) === keyOf(hkl)))
      .map((hkl) => poleOf(...hkl));
    const sorted = [...records, ...extra].sort((a, b) => {
      if (rank(a) !== rank(b)) return rank(a) - rank(b);
      const na = a.hkl[0] ** 2 + a.hkl[1] ** 2 + a.hkl[2] ** 2;
      const nb = b.hkl[0] ** 2 + b.hkl[1] ** 2 + b.hkl[2] ** 2;
      if (na !== nb) return na - nb;
      const za = a.hkl[2] / Math.hypot(...a.hkl);
      const zb = b.hkl[2] / Math.hypot(...b.hkl);
      if (za !== zb) return zb - za;
      return keyOf(a.hkl).localeCompare(keyOf(b.hkl));
    });
    const accepted = [];
    activeLabels = [];
    for (const record of sorted) {
      const slot = activeKeys.indexOf(keyOf(record.hkl));
      const selected = slot >= 0;
      if (accepted.length >= maxLabels && !selected) continue;
      const vector = unitOf(record.hkl);
      const tooClose = accepted.some((other) => vector.angleTo(unitOf(other.hkl)) < preset.separation);
      if (tooClose && !selected) continue;
      accepted.push(record);
      const sprite = makeSprite(
        compact(record.hkl),
        selected ? activeColors(colors)[slot] : colors.label,
        colors.labelStroke,
        selected,
      );
      sprite.position.copy(vector.multiplyScalar(SPHERE_RADIUS + 0.19));
      sprite.renderOrder = 20;
      // 选中的指数跟法线一起出现，分步图解里也看得到。
      if (selected) {
        normalRoot.add(sprite);
        activeLabels.push(sprite);
      } else labelRoot.add(sprite);
    }
  }

  function buildSelection(colors, record) {
    const polePosition = spherePosition(record);
    const projected = new THREE.Vector3(record.x * SPHERE_RADIUS, record.y * SPHERE_RADIUS, 0);
    const projectedDot = glyphMesh(record, {
      position: projected.clone().setZ(0.025),
      quaternion: planeQuaternion(record),
      baseSize: 0.105,
      color: colors.projection,
      depthTest: false,
    });
    projectedDot.renderOrder = 31;
    projectedDot.userData.flat = true;
    selectionRoot.add(projectedDot);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.17, 0.027, 12, 48),
      new THREE.MeshBasicMaterial({ color: colors.projection, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false }),
    );
    ring.position.copy(projected);
    ring.renderOrder = 32;
    ring.userData.flat = true;
    selectionRoot.add(ring);
    const source = new THREE.Mesh(
      new THREE.SphereGeometry(0.075, 20, 14),
      new THREE.MeshStandardMaterial({ color: colors.source, emissive: colors.source, emissiveIntensity: 0.08, roughness: 0.45, depthTest: false }),
    );
    source.position.copy(SOUTH);
    source.renderOrder = 30;
    selectionRoot.add(source);
    const ray = lineOf(
      [SOUTH, polePosition],
      new THREE.LineDashedMaterial({
        color: colors.projection, transparent: true, opacity: 0.94, dashSize: 0.13, gapSize: 0.08, depthTest: false, depthWrite: false,
      }),
    );
    ray.computeLineDistances();
    ray.renderOrder = 28;
    selectionRoot.add(ray);
    const segment = lineOf(
      [projected, polePosition],
      new THREE.LineBasicMaterial({ color: colors.selectedPole, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false }),
    );
    segment.renderOrder = 29;
    selectionRoot.add(segment);
    if (projected.lengthSq() > 0.0001) {
      const radiusLine = lineOf(
        [new THREE.Vector3(0, 0, 0), projected],
        new THREE.LineBasicMaterial({ color: colors.projection, transparent: true, opacity: 0.52, depthTest: false, depthWrite: false }),
      );
      radiusLine.renderOrder = 27;
      selectionRoot.add(radiusLine);
    }
  }

  function buildCrystal(colors) {
    const edges = [];
    for (const [i, j] of CUBE_EDGES) edges.push(cellPoint(CUBE_VERTS[i]), cellPoint(CUBE_VERTS[j]));
    const material = lineMaterial(colors.planeOutline, 0.9);
    material.depthTest = false;
    const cell = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(edges), material);
    cell.renderOrder = 25;
    crystalRoot.add(cell);
  }

  // 每个选中的晶面：晶胞里的截面、球心到极点的法线、球面上的极点符号。
  function buildActive(colors) {
    activeHkls().forEach((hkl, index) => {
      const color = activeColors(colors)[index];
      const loop = cubeSection(hkl[0], hkl[1], hkl[2], (hkl[0] + hkl[1] + hkl[2]) / 2).map(cellPoint);
      if (loop.length >= 3) {
        const fill = [];
        for (let i = 1; i < loop.length - 1; i += 1) fill.push(loop[0], loop[i], loop[i + 1]);
        const section = new THREE.Mesh(
          new THREE.BufferGeometry().setFromPoints(fill),
          new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthTest: false, depthWrite: false }),
        );
        section.renderOrder = 24;
        crystalRoot.add(section);
        const edge = lineLoop(loop, lineMaterial(color, 0.95));
        edge.material.depthTest = false;
        edge.renderOrder = 25;
        crystalRoot.add(edge);
      }
      const record = poleOf(...hkl);
      const pole = spherePosition(record);
      const normal = rod(new THREE.Vector3(), pole, 0.016, new THREE.MeshBasicMaterial({
        color, transparent: true, opacity: 0.9, depthTest: false, depthWrite: false,
      }));
      normal.renderOrder = 26;
      normalRoot.add(normal);
      const glyph = glyphMesh(record, {
        position: pole,
        quaternion: sphereQuaternion(record),
        baseSize: 0.145,
        color,
        depthTest: false,
      });
      glyph.renderOrder = 30;
      normalRoot.add(glyph);
    });
  }

  function ringMesh(radius, tube, material, position, quaternion, order) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 10, 40), material);
    ring.position.copy(position);
    if (quaternion) ring.quaternion.copy(quaternion);
    ring.renderOrder = order;
    return ring;
  }

  function buildMeasure(colors, records) {
    const [a, b] = state.pair;
    const m = measurePair(a, b, records);
    const ua = unitOf(a);
    const ub = unitOf(b);
    const arc = [];
    for (let i = 0; i <= 48; i += 1) arc.push(ua.clone().lerp(ub, i / 48).normalize().multiplyScalar(SPHERE_RADIUS * 1.012));
    const angleArc = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(arc), 64, 0.024, 8, false),
      new THREE.MeshBasicMaterial({ color: colors.selectedPole, depthTest: false, depthWrite: false }),
    );
    angleArc.renderOrder = 27;
    measureRoot.add(angleArc);
    // 投影面上也画这段弧：俯视 (001) 时看的是它。
    const flatArc = slipTube(diskArc(a, b), colors.selectedPole, 0.024);
    flatArc.renderOrder = 27;
    flatArc.userData.flat = true;
    measureRoot.add(flatArc);
    [a, b].forEach((hkl, index) => {
      const record = poleOf(...hkl);
      const dot = glyphMesh(record, {
        position: planePosition(record),
        quaternion: planeQuaternion(record),
        baseSize: 0.105,
        color: activeColors(colors)[index],
        depthTest: false,
      });
      dot.renderOrder = 31;
      dot.userData.flat = true;
      measureRoot.add(dot);
    });
    if (!m.axis) return m;
    // 加法规则：A + B 的极点落在 A、B 之间的大圆上。
    const sumPole = poleOf(a[0] + b[0], a[1] + b[1], a[2] + b[2]);
    m.sum = sumPole.hkl;
    const sumMaterial = new THREE.MeshBasicMaterial({ color: colors.selectedPole, depthTest: false, depthWrite: false });
    measureRoot.add(ringMesh(0.09, 0.016, sumMaterial, spherePosition(sumPole), sphereQuaternion(sumPole), 29));
    const sumFlat = ringMesh(0.08, 0.014, sumMaterial, planePosition(sumPole), null, 32);
    sumFlat.userData.flat = true;
    measureRoot.add(sumFlat);
    const zoneLine = lineMaterial(colors.projection, 0.9);
    zoneLine.depthTest = false;
    const circle = greatCircle(m.axis, SPHERE_RADIUS * 1.01, zoneLine);
    circle.renderOrder = 26;
    measureRoot.add(circle);
    const trace = projectedCircle(m.axis, SPHERE_RADIUS, zoneLine);
    trace.children.forEach((curve) => { curve.renderOrder = 26; });
    trace.userData.flat = true;
    measureRoot.add(trace);
    const member = new THREE.MeshBasicMaterial({ color: colors.projection, transparent: true, opacity: 0.9, depthWrite: false });
    for (const record of m.members) {
      if ([a, b].some((hkl) => keyOf(hkl) === keyOf(record.hkl))) continue;
      measureRoot.add(ringMesh(0.12, 0.014, member, spherePosition(record), sphereQuaternion(record), 7));
    }
    // 晶带轴：极点套金环，球心连一条虚线，赤道面上也标出它的投影。
    const axisPole = poleOf(...m.axis);
    const axisPoint = spherePosition(axisPole);
    const gold = new THREE.MeshBasicMaterial({ color: colors.selectedPole, depthTest: false, depthWrite: false });
    measureRoot.add(ringMesh(0.17, 0.024, gold, axisPoint, sphereQuaternion(axisPole), 30));
    const axisFlat = ringMesh(0.13, 0.02, gold, planePosition(axisPole), null, 32);
    axisFlat.userData.flat = true;
    measureRoot.add(axisFlat);
    const axisLine = lineOf([new THREE.Vector3(), axisPoint], new THREE.LineDashedMaterial({
      color: colors.selectedPole, transparent: true, opacity: 0.9, dashSize: 0.1, gapSize: 0.07, depthTest: false, depthWrite: false,
    }));
    axisLine.computeLineDistances();
    axisLine.renderOrder = 26;
    measureRoot.add(axisLine);
    const axisLabel = makeSprite(`[${compact(axisPole.hkl)}]`, colors.selectedPole, colors.labelStroke, true);
    axisLabel.position.copy(unitOf(axisPole.hkl).multiplyScalar(SPHERE_RADIUS + 0.42));
    axisLabel.renderOrder = 21;
    measureRoot.add(axisLabel);
    // 球面上的标签俯视时会透视到外圆外，俯视另写一个在投影面的金环旁。
    const axisFlatLabel = makeSprite(`[${compact(axisPole.hkl)}]`, colors.selectedPole, colors.labelStroke, true);
    axisFlatLabel.position.copy(flatLabelSpot(axisPole));
    axisFlatLabel.renderOrder = 33;
    axisFlatLabel.userData.topOnly = true;
    measureRoot.add(axisFlatLabel);
    return m;
  }

  // 读图线：外圆 (hk0)、竖直直径 (h0l，过 100)、水平直径 (0kl，过 010)。
  function buildGuide(colors) {
    const tint = (color) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false, toneMapped: false });
    const z = 0.02;
    for (const [from, to, color] of [[[-1, 0], [1, 0], colors.guideCol], [[0, -1], [0, 1], colors.guideRow]]) {
      const bar = rod(new THREE.Vector3(from[0] * SPHERE_RADIUS, from[1] * SPHERE_RADIUS, z), new THREE.Vector3(to[0] * SPHERE_RADIUS, to[1] * SPHERE_RADIUS, z), 0.012, tint(color));
      bar.renderOrder = 9;
      guideRoot.add(bar);
    }
    const rim = new THREE.Mesh(new THREE.TorusGeometry(SPHERE_RADIUS, 0.014, 6, 160), tint(colors.guideRim));
    rim.position.z = z;
    rim.renderOrder = 9;
    guideRoot.add(rim);
  }

  function slipTube(points, color, radius) {
    const mesh = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 64, radius, 6, false),
      new THREE.MeshBasicMaterial({ color, depthTest: false, depthWrite: false }),
    );
    mesh.renderOrder = 34;
    return mesh;
  }

  // 粗虚线：WebGL 的线宽只有 1 像素，镜像连线用一段段短管子画。
  function slipDashed(points, color) {
    const group = new THREE.Group();
    const material = new THREE.MeshBasicMaterial({ color, depthTest: false, depthWrite: false });
    for (let i = 0; i + 1 < points.length; i += 3) {
      const dash = rod(points[i], points[Math.min(i + 2, points.length - 1)], 0.013, material);
      dash.renderOrder = 35;
      group.add(dash);
    }
    return group;
  }

  function slipMark(group, v, color, text, size = 0.07) {
    const at = diskPoint(v);
    if (!at) return;
    const dot = new THREE.Mesh(new THREE.CircleGeometry(size, 24), new THREE.MeshBasicMaterial({ color, depthTest: false, depthWrite: false }));
    dot.position.copy(at).setZ(0.05);
    dot.renderOrder = 36;
    group.add(dot);
    if (!text) return;
    const sprite = makeSprite(text, color, palette().labelStroke, true, 0.19);
    const out = new THREE.Vector3(at.x, at.y, 0);
    // 圆心上没有「朝外」，F 往左上写，三角形的角往右下写，免得叠在一起。
    if (out.lengthSq() < 1e-4) out.set(text.startsWith('F') ? -1 : 1, text.startsWith('F') ? -1 : 1, 0);
    sprite.position.copy(at).addScaledVector(out.normalize(), 0.24).setZ(0.12);
    sprite.renderOrder = 37;
    group.add(sprite);
  }

  const slipParts = [];

  let slipFocus = null;

  let slipInfo = null;

  function uniqueBy(list) {
    return [...new Map(list.map((v) => [keyOf(v), v])).values()];
  }

  function buildSlip(colors) {
    const s = fccSlip(state.force);
    slipInfo = s;
    const special = s.ties.length > 1;
    const planes = uniqueBy(s.ties.map((row) => upperEnd(row.n)));
    const dirs = uniqueBy(s.ties.map((row) => upperEnd(row.d)));
    const spots = (special ? [s.c100, s.c110, s.c111, s.f, ...planes, ...dirs] : [s.c100, s.c110, s.c111, s.plane, s.dir, s.end, s.f])
      .map(diskPoint).filter(Boolean);
    // 镜像虚线过外圆时，外圆上的两个接头也要在画面里。
    if (!special) spots.push(...mirrorDashes(s).flatMap((piece) => [piece[0], piece[piece.length - 1]]));
    const box = new THREE.Box3().setFromPoints(spots);
    const size = box.getSize(new THREE.Vector3());
    slipFocus = { center: box.getCenter(new THREE.Vector3()).setZ(0), half: Math.max(size.x, size.y) / 2 + 0.2 };
    slipParts.length = 0;
    for (let i = 0; i < 4; i += 1) {
      const part = new THREE.Group();
      slipParts.push(part);
      slipRoot.add(part);
    }
    const [triangle, face, way, turn] = slipParts;
    const boundary = [...diskArc(s.c100, s.c110), ...diskArc(s.c110, s.c111), ...diskArc(s.c111, s.c100)];
    const center = boundary.reduce((sum, p) => sum.add(p), new THREE.Vector3()).multiplyScalar(1 / boundary.length);
    const fan = [];
    for (let i = 0; i < boundary.length; i += 1) fan.push(center, boundary[i], boundary[(i + 1) % boundary.length]);
    const fill = new THREE.Mesh(new THREE.BufferGeometry().setFromPoints(fan), new THREE.MeshBasicMaterial({
      color: colors.zoneMajor, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthTest: false, depthWrite: false,
    }));
    fill.renderOrder = 33;
    triangle.add(fill);
    for (const [a, b] of [[s.c100, s.c110], [s.c110, s.c111], [s.c111, s.c100]]) triangle.add(slipTube(diskArc(a, b), colors.zoneMajor, 0.014));
    // F 正好在角上时，角的指数并进 F 的标注里。
    for (const [corner, name] of [[s.c100, '<100> 角'], [s.c110, '<110> 角'], [s.c111, '<111> 角']]) {
      slipMark(triangle, corner, colors.zoneMajor, s.where === name ? '' : `[${compact(corner)}]`, 0.05);
    }
    slipMark(triangle, s.f, colors.selectedPole, s.where.endsWith('角') ? `F [${compact(s.f)}]` : 'F', 0.08);
    if (special) {
      // 角上、边上：m 并列最大的几个滑移系一起画，不走镜像作图。
      for (const n of planes) slipMark(face, n, colors.projection, `(${compact(n)})`, 0.06);
      for (const d of dirs) slipMark(way, d, colors.slipDir, `[${compact(d)}]`, 0.06);
      return s;
    }
    // ② 镜子 <100>–<110>，映 <111> 角得滑移面法线。
    face.add(slipTube(diskArc(s.c100, s.c110), colors.projection, 0.026));
    for (const dashes of mirrorDashes(s)) face.add(slipDashed(dashes, colors.projection));
    slipMark(face, s.plane, colors.projection, `(${compact(s.plane)})`);
    // ③ 镜子 <100>–<111>，映 <110> 角得滑移方向。
    way.add(slipTube(diskArc(s.c100, s.c111), colors.slipDir, 0.026));
    way.add(slipDashed(diskArc(s.c110, s.dir), colors.slipDir));
    slipMark(way, s.dir, colors.slipDir, `[${compact(s.dir)}]`);
    // ④ F 转向滑移方向，到边界后沿边转到双滑移终点。
    turn.add(slipTube(diskArc(s.f, s.hit), colors.selectedPole, 0.022));
    turn.add(slipDashed(diskArc(s.hit, s.end), colors.selectedPole));
    slipMark(turn, s.end, colors.selectedPole, `[${compact(s.end)}]`, 0.06);
    return s;
  }

  function placeForce(event) {
    const rect = canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, view.camera);
    const hit = ray.ray.intersectPlane(new THREE.Plane(Z, 0), new THREE.Vector3());
    if (!hit) return;
    const x = hit.x / SPHERE_RADIUS;
    const y = hit.y / SPHERE_RADIUS;
    if (x * x + y * y > 1) return;
    state.force = stereoLift([x, y]);
    side.querySelector('#slip-f').value = state.force.map((v) => v.toFixed(2)).join(' ');
    side.querySelector('#slip-f').removeAttribute('aria-invalid');
    side.querySelector('#slip-err').textContent = '';
    rebuild();
  }

  function onSideChange(event) {
    if (!alive) return;
    const name = event.target.dataset?.k;
    if (!name || !(name in state.show)) return;
    state.show[name] = event.target.checked;
    applyVisibility();
    view.paint();
  }

  function applyVisibility() {
    tools.querySelector('#top')?.setAttribute('aria-pressed', String(state.flat));
    const step = effectiveStep();
    const full = step >= 4;
    // 求滑移系只看投影面，球上的东西全收起来。
    // 俯视时也一样：只留平面图，免得球上的极点叠在投影图上。
    const sphere = state.mode !== 'slip' && !state.flat;
    for (const group of [selectionRoot, measureRoot]) {
      for (const child of group.children) child.visible = child.userData.topOnly ? !sphere : sphere || !!child.userData.flat;
    }
    sphereRoot.visible = sphere;
    crystalRoot.visible = sphere;
    poleRoot.visible = sphere && full && state.show.poles;
    labelRoot.visible = sphere && full && state.show.labels;
    zoneRoot.visible = sphere && full && state.show.zones;
    planeRoot.visible = step >= 3 && state.show.plane;
    planeCurveRoot.visible = full && state.show.plane && state.show.zones;
    planePoleRoot.visible = full && state.show.plane && state.show.poles;
    // 求滑移系时极点旁另有标注，标准图的指数收起来，免得同一个点写两遍。
    planeLabelRoot.visible = full && state.show.plane && state.show.labels && state.mode !== 'slip';
    guideRoot.visible = state.mode === 'view' && step >= 3 && state.show.plane && state.show.guide;
    normalRoot.visible = sphere && step >= 2;
    for (const sprite of activeLabels) sprite.visible = state.show.labels;
    selectionRoot.visible = state.mode === 'view' && step >= 3;
    measureRoot.visible = state.mode === 'measure';
    slipRoot.visible = state.mode === 'slip';
    slipParts.forEach((part, index) => { part.visible = index < state.slipStep; });
    side.querySelector('#steps-box').hidden = state.mode !== 'view';
    side.querySelector('#slip-box').hidden = state.mode !== 'slip';
    side.querySelector('#reading-box').hidden = state.mode !== 'view';
    // 开关只在它管的那层还看得见时可点，条件照抄上面各 root 的 visible。
    // 指数在第 2、3 步也管着法线旁选中极点的标注（activeLabels）。
    const activeMap = {
      poles: full && (sphere || state.show.plane),
      labels: (sphere && step >= 2) || (full && state.show.plane && state.mode !== 'slip'),
      zones: full && (sphere || state.show.plane),
      plane: step >= 3,
      guide: state.mode === 'view' && step >= 3 && state.show.plane,
    };
    for (const input of toggles.querySelectorAll('input[data-k]')) {
      input.disabled = !activeMap[input.dataset.k];
    }
    side.querySelector('#pole-box').hidden = state.mode === 'slip';
    side.querySelector('#pole-single').hidden = state.mode !== 'view';
    side.querySelector('#pole-pair').hidden = state.mode !== 'measure';
    const sub = badge.querySelector('#stereo-plate-sub');
    if (sub) {
      sub.textContent = state.mode === 'slip'
        ? '标准三角形滑移系'
        : state.mode === 'measure'
          ? '两极点夹角与晶带'
          : state.flat ? '[001] 俯视投影' : '[001] 标准取向';
    }
    const kind = state.mode === 'slip' ? 'slip' : state.mode === 'view' && state.flat ? 'flat' : 'sphere';
    if (kind !== legendKind) {
      legendKind = kind;
      legend.innerHTML = LEGENDS[kind].join('');
    }
    const special = slipInfo && slipInfo.ties.length > 1 && state.slipStep > 1;
    const specialDots = state.slipStep >= 3
      ? '图中粉点为滑移面法线，蓝点为滑移方向。'
      : '图中粉点为滑移面法线（下一步显示滑移方向）。';
    side.querySelector('#step-note').textContent = state.mode === 'measure' ? MEASURE_NOTE
      : state.mode !== 'slip' ? STEPS[state.step - 1][1]
        : special ? `${SLIP_SPECIAL[slipInfo.where]} ${specialDots}镜像作图与单滑移转动规律只适用于 F 位于三角形内部。`
          : SLIP_STEPS[state.slipStep - 1][1];
  }

  function syncPoleSelects(records) {
    const opts = records.map((r) => ({
      key: keyOf(r.hkl),
      text: showBars(formatMiller(r.hkl, 'plane')),
    }));
    const fill = (sel, currentKey) => {
      const has = opts.some((o) => o.key === currentKey);
      const items = has
        ? opts
        : [{ key: currentKey, text: showBars(formatMiller(currentKey.split(',').map(Number), 'plane')) }, ...opts];
      sel.replaceChildren(...items.map((o) => {
        const opt = document.createElement('option');
        opt.value = o.key;
        opt.textContent = o.text;
        return opt;
      }));
      sel.value = currentKey;
    };
    fill(side.querySelector('#pole-pick'), keyOf(state.selected));
    fill(side.querySelector('#pole-a'), keyOf(state.pair[0]));
    fill(side.querySelector('#pole-b'), keyOf(state.pair[1]));
  }

  function rebuild() {
    if (!alive) return;
    const colors = palette();
    view.renderer.toneMappingExposure = themeNow() === 'dark' ? 1.16 : 1.04;
    for (const group of roots) clearGroup(group);
    const preset = DENSITY.find((row) => row.limit === state.limit);
    const records = polesUpTo(state.limit);
    if (!records.some((record) => keyOf(record.hkl) === keyOf(state.selected))) state.selected = [1, 1, 1];
    const selected = records.find((record) => keyOf(record.hkl) === keyOf(state.selected)) || poleOf(1, 1, 1);
    state.selected = selected.hkl.slice();
    gesture.selected = state.selected.slice();
    buildSphere(colors);
    buildPlane(colors);
    buildStandard(colors);
    buildZones(colors, preset.zoneLimit);
    buildPoles(colors, records);
    buildLabels(colors, records);
    buildCrystal(colors);
    buildActive(colors);
    buildGuide(colors);
    if (state.mode === 'measure') {
      readMeasure(buildMeasure(colors, records));
      view.setLabel(`立方晶系极射投影，测夹角与晶带：${showBars(formatMiller(state.pair[0], 'plane'))} 与 ${showBars(formatMiller(state.pair[1], 'plane'))}`);
    } else if (state.mode === 'slip') {
      readSlip(buildSlip(colors));
      const fText = state.force.every(Number.isInteger)
        ? showBars(formatMiller(state.force, 'direction'))
        : `[${state.force.map((v) => `${v < 0 ? '−' : ''}${Math.abs(v).toFixed(2)}`).join(' ')}]`;
      view.setLabel(`立方晶系极射投影，求滑移系，拉伸轴 F = ${fText}`);
    } else {
      buildSelection(colors, selected);
      read(selected);
      view.setLabel(`立方晶系 (001) 极射投影，选中极点 ${showBars(formatMiller(state.selected, 'plane'))}`);
    }
    syncPoleSelects(records);
    applyVisibility();
    paintLegend(colors);
    view.paint();
  }

  const canvas = view.renderer.domElement;

  function cameraNow() {
    const cam = view.camera;
    return {
      eye: [cam.position.x, cam.position.y, cam.position.z],
      up: [cam.up.x, cam.up.y, cam.up.z],
      fovDeg: cam.fov,
      aspect: cam.aspect || 1,
    };
  }

  function targetAt(event) {
    if (!state.show.poles || effectiveStep() < 4) return null;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const ndc = [
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    ];
    const selectedKey = keyOf(state.selected);
    const candidates = [];
    for (const record of polesUpTo(state.limit)) {
      candidates.push({
        hkl: record.hkl,
        fold: record.fold,
        layer: 'sphere',
        point: poleShellPoint(record.hkl),
        selected: keyOf(record.hkl) === selectedKey,
      });
    }
    if (state.show.plane) {
      for (const record of polesUpTo(3)) {
        candidates.push({
          hkl: record.hkl,
          fold: record.fold,
          layer: 'disk',
          point: diskMarkerPoint(record),
          selected: keyOf(record.hkl) === selectedKey,
        });
      }
    }
    const hit = pickPole(candidates, ndc, cameraNow());
    return hit ? hit.hkl.slice() : null;
  }

  function commitGesture(next) {
    const changed = keyOf(next.selected) !== keyOf(state.selected);
    gesture = {
      selected: next.selected.slice(),
      snapshot: next.snapshot ? next.snapshot.slice() : null,
      resetCamera: false,
      down: next.down,
    };
    if (changed) {
      state.selected = next.selected.slice();
      rebuild();
    }
    if (next.resetCamera) frame(false);
  }

  canvas.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    state.pointer = { x: event.clientX, y: event.clientY };
    window.clearTimeout(settleTimer);
    settleTimer = 0;
    const gapMs = lastPointerUp ? performance.now() - lastPointerUp : 1000;
    gesture = reduceStereoPointer(gesture, { type: 'pointerdown', gapMs });
  });
  canvas.addEventListener('pointerup', (event) => {
    if (!state.pointer) return;
    const moved = Math.hypot(event.clientX - state.pointer.x, event.clientY - state.pointer.y);
    state.pointer = null;
    lastPointerUp = performance.now();
    if (state.mode === 'slip') {
      if (moved <= 5) placeForce(event);
      return;
    }
    const target = moved <= 5 ? targetAt(event) : null;
    if (state.mode === 'measure') {
      if (target && keyOf(target) !== keyOf(state.pair[1])) {
        state.pair = [state.pair[1], target];
        rebuild();
      }
      return;
    }
    commitGesture(reduceStereoPointer(gesture, { type: 'pointerup', moved, target }));
    window.clearTimeout(settleTimer);
    settleTimer = window.setTimeout(() => {
      settleTimer = 0;
      if (!alive) return;
      gesture = reduceStereoPointer(gesture, { type: 'settle' });
    }, CLICK_SETTLE_MS);
  });
  canvas.addEventListener('pointercancel', () => {
    state.pointer = null;
    gesture = reduceStereoPointer(gesture, { type: 'cancel' });
  });
  canvas.addEventListener('dblclick', (event) => {
    event.preventDefault();
    if (state.mode === 'slip') return;
    window.clearTimeout(settleTimer);
    settleTimer = 0;
    commitGesture(reduceStereoPointer(gesture, { type: 'dblclick' }));
  });

  density.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    state.limit = Number(button.dataset.limit);
    for (const item of density.querySelectorAll('button')) item.setAttribute('aria-pressed', String(item === button));
    rebuild();
  });
  steps.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    state.step = Number(button.dataset.step);
    for (const item of steps.querySelectorAll('button')) item.setAttribute('aria-pressed', String(item === button));
    applyVisibility();
    view.paint();
  });
  modeBox.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button || button.dataset.mode === state.mode) return;
    const prev = state.mode;
    state.mode = button.dataset.mode;
    for (const item of modeBox.querySelectorAll('button')) item.setAttribute('aria-pressed', String(item === button));
    if (prev === 'slip' && state.mode !== 'slip') state.flat = false;
    rebuild();
    if (state.mode === 'slip') topView(slipFocus);
    else if (prev === 'slip') {
      frame(false);
      applyVisibility();
      view.paint();
    }
  });
  const parseKey = (value) => value.split(',').map(Number);
  side.querySelector('#pole-pick').addEventListener('change', (event) => {
    const next = parseKey(event.target.value);
    if (keyOf(next) === keyOf(state.selected)) return;
    state.selected = next;
    gesture = { selected: next.slice(), snapshot: null, resetCamera: false, down: false };
    rebuild();
  });
  side.querySelector('#pole-a').addEventListener('change', (event) => {
    state.pair = [parseKey(event.target.value), state.pair[1]];
    rebuild();
  });
  side.querySelector('#pole-b').addEventListener('change', (event) => {
    state.pair = [state.pair[0], parseKey(event.target.value)];
    rebuild();
  });
  slipSteps.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    state.slipStep = Number(button.dataset.step);
    for (const item of slipSteps.querySelectorAll('button')) item.setAttribute('aria-pressed', String(item === button));
    applyVisibility();
    view.paint();
  });
  side.querySelector('#slip-f').addEventListener('change', (event) => {
    const input = event.target;
    const error = side.querySelector('#slip-err');
    const raw = input.value;
    const normalized = normalizeIndexText(raw);
    try {
      // 点选放的 F 会写成小数，指数解析不认，按数字读。
      let force;
      try {
        force = parseIndices(normalized);
      } catch (err) {
        const cleaned = normalized.replace(/[[\]()⟨⟩<>{}]/g, ' ').trim();
        const tokens = cleaned ? cleaned.split(/\s+/) : [];
        if (tokens.length === 3 && tokens.every((tok) => /^[-+]?(?:\d+\.?\d*|\.\d+)$/.test(tok))) {
          force = tokens.map(Number);
        } else {
          throw err;
        }
      }
      if (force.length !== 3 || force.every((v) => v === 0)) throw new Error('拉伸轴要写成三个指数，且不能全为 0');
      state.force = force;
      input.removeAttribute('aria-invalid');
      error.textContent = '';
      rebuild();
      topView(slipFocus);
    } catch (err) {
      input.setAttribute('aria-invalid', 'true');
      error.textContent = explainIndexError(raw, normalized, err);
    }
  });
  side.querySelector('#slip-presets').addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    const input = side.querySelector('#slip-f');
    input.value = button.dataset.f;
    input.dispatchEvent(new Event('change'));
  });
  tools.querySelector('#top').addEventListener('click', () => {
    if (state.flat && state.mode !== 'slip') frame(false);
    else topView(state.mode === 'slip' ? slipFocus : null);
  });
  // 转离正上方就回到立体视图；只缩放不算。
  view.controls.addEventListener('change', () => {
    if (!state.flat || view.camera.position.clone().normalize().z > 0.9995) return;
    state.flat = false;
    applyVisibility();
    view.paint();
  });
  side.addEventListener('change', onSideChange);
  tools.querySelector('#reset').addEventListener('click', () => {
    window.clearTimeout(settleTimer);
    settleTimer = 0;
    state.selected = [1, 1, 1];
    state.pair = [[1, 0, 0], [1, 1, 1]];
    gesture = { selected: [1, 1, 1], snapshot: null, resetCamera: false, down: false };
    frame(false);
    rebuild();
  });

  let lastAspect = 0;
  const observer = new ResizeObserver(() => {
    const aspect = (stage.clientWidth || 1) / Math.max(stage.clientHeight || 1, 1);
    const first = lastAspect === 0;
    const changed = Math.abs(lastAspect - aspect) > 0.08;
    lastAspect = aspect;
    if (first || changed) {
      frameRequest = requestAnimationFrame(() => {
        frameRequest = 0;
        frame(!first);
      });
    }
  });
  observer.observe(stage);
  const off = onTheme(rebuild);
  frame(false);
  rebuild();

  return {
    destroy() {
      alive = false;
      window.clearTimeout(settleTimer);
      if (frameRequest) cancelAnimationFrame(frameRequest);
      off();
      side.removeEventListener('change', onSideChange);
      observer.disconnect();
      for (const group of roots) clearGroup(group);
      view.dispose();
      badge.remove();
      legend.remove();
      tools.remove();
      side.replaceChildren();
    },
    capture() {
      return view.capture(2);
    },
  };
}
