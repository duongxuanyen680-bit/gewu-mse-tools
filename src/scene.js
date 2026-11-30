import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { arrowMetrics } from './core/arrow.js';
import { cssVar, onTheme, themeNow } from './theme.js';

// 三维画面的唯一运行时：渲染器、相机、轨道控制、按需渲染、取景、截图和销毁都在这里。
// 模块只描述差异：相机、取景、灯光、背景色和色调映射。
//
// frame(camera, w, h)：自定义取景。缺省时透视相机按宽高比，正交相机按 orthoSize 定高。
// background：画面底色的 CSS 变量名，每帧读一次，换明暗不用另外通知。
// exposure：{ light, dark }。给了就开 ACES 色调映射，曝光随明暗取值。
// lights：灯光数组。缺省是一盏半球光加一盏平行光。
// settle：拖动结束后再画几帧，让阻尼停稳。
export function createView(container, {
  target = [0.5, 0.5, 0.5],
  position = [2.4, -2.6, 1.8],
  projection = 'perspective',
  fov = 42,
  near = projection === 'ortho' ? -100 : 0.02,
  far = projection === 'ortho' ? 100 : 80,
  orthoSize = 3.25,
  zoom = 1,
  frame = null,
  background = '--stage',
  exposure = null,
  lights = null,
  controls: controlOptions = {},
  settle = 1,
  prepend = false,
  label = '三维交互模型',
} = {}) {
  const canvas = document.createElement('canvas');
  canvas.className = 'view-canvas';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', label);
  if (prepend) container.prepend(canvas);
  else container.appendChild(canvas);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: true });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  if (exposure) renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

  const scene = new THREE.Scene();
  const ortho = projection === 'ortho';
  const camera = ortho
    ? new THREE.OrthographicCamera(-1, 1, 1, -1, near, far)
    : new THREE.PerspectiveCamera(fov, 1, near, far);
  if (ortho) camera.zoom = zoom;
  camera.up.set(0, 0, 1);
  camera.position.set(position[0], position[1], position[2]);

  const controls = new OrbitControls(camera, canvas);
  controls.target.set(target[0], target[1], target[2]);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  Object.assign(controls, controlOptions);
  controls.update();

  scene.add(...(lights || defaultLights()));

  let alive = true;
  let raf = 0;
  let auto = false;
  let coast = 0;
  let painting = false;

  const paint = () => {
    if (painting) return;
    painting = true;
    if (exposure) renderer.toneMappingExposure = themeNow() === 'dark' ? exposure.dark : exposure.light;
    scene.background = new THREE.Color(cssVar(background) || '#fbfcfd');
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
  controls.addEventListener('change', () => {
    if (!painting) kick(1);
  });
  controls.addEventListener('end', () => kick(settle));

  const size = () => [container.clientWidth || 1, container.clientHeight || 1];

  const fit = (w, h) => {
    if (frame) return frame(camera, w, h);
    const aspect = w / Math.max(h, 1);
    if (camera.isOrthographicCamera) {
      camera.left = (-orthoSize * aspect) / 2;
      camera.right = (orthoSize * aspect) / 2;
      camera.top = orthoSize / 2;
      camera.bottom = -orthoSize / 2;
    } else {
      camera.aspect = aspect;
    }
    camera.updateProjectionMatrix();
  };

  let onResize = null;
  const resize = () => {
    const [w, h] = size();
    renderer.setSize(w, h, false);
    fit(w, h);
    paint();
    if (coast > 0) kick(0);
    onResize?.();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  resize();

  const offTheme = onTheme(() => paint());

  return {
    scene,
    camera,
    controls,
    renderer,
    canvas,
    paint,
    kick,
    // 取景依赖相机朝向或模块状态时，状态变了重新取一次景。
    refit() {
      fit(...size());
    },
    setLabel(text) {
      if (text) canvas.setAttribute('aria-label', text);
    },
    setOnResize(fn) {
      onResize = fn;
    },
    setAutoRotate(on) {
      auto = on;
      controls.autoRotate = on;
      controls.autoRotateSpeed = 1.2;
      if (on) kick();
    },
    reset() {
      camera.position.set(position[0], position[1], position[2]);
      if (camera.isOrthographicCamera) camera.zoom = zoom;
      controls.target.set(target[0], target[1], target[2]);
      controls.update();
      // 取景可能跟相机朝向走。只复位位置会留下上一视角的取景窗口。
      fit(...size());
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
      offTheme();
      controls.dispose();
      disposeTree(scene);
      renderer.dispose();
      canvas.remove();
    },
  };
}

function defaultLights() {
  const hemi = new THREE.HemisphereLight(0xfff6e8, 0x3a342c, 0.85);
  const sun = new THREE.DirectionalLight(0xffffff, 1.15);
  sun.position.set(3, -4, 6);
  return [hemi, sun];
}

// 释放一棵物体树占用的几何体、材质和贴图，然后清空它。
// keep 里的几何体是模块共用的，不释放。
export function disposeTree(node, keep = []) {
  const kept = new Set(keep);
  const geometries = new Set();
  const materials = new Set();
  node.traverse((obj) => {
    if (obj.geometry && !kept.has(obj.geometry)) geometries.add(obj.geometry);
    for (const mat of obj.material ? [].concat(obj.material) : []) materials.add(mat);
  });
  for (const mat of materials) {
    mat.map?.dispose();
    mat.dispose?.();
  }
  for (const geometry of geometries) geometry.dispose();
  node.clear();
}

export function textSprite(text, color = '#141a21', background = '') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 64;
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, 512, 64);
  g.font = '600 28px "Segoe UI", "PingFang SC", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  if (background) {
    const w = g.measureText(text).width + 28;
    g.fillStyle = background;
    g.fillRect(256 - w / 2, 8, w, 48);
  }
  g.fillStyle = color;
  g.fillText(text, 256, 32);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.1, 0.14, 1);
  sprite.userData.label = true;
  return sprite;
}

export function meshArrow(from, to, color, rodRadius, boundaryRadius, { depthTest = true, headLen, headRadius } = {}) {
  const dir = new THREE.Vector3(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  const length = dir.length();
  if (length < 1e-4) return null;
  dir.normalize();
  const m = arrowMetrics(length, rodRadius, boundaryRadius);
  if (headLen) Object.assign(m, { headLen, headRadius, shaftLen: length - headLen });
  const mat = new THREE.MeshBasicMaterial({ color, depthTest });
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(m.rodRadius, m.rodRadius, Math.max(m.shaftLen, 1e-4), 8), mat);
  stick.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  stick.position.copy(new THREE.Vector3(...from).addScaledVector(dir, m.shaftLen / 2));
  const cone = new THREE.Mesh(new THREE.ConeGeometry(m.headRadius, m.headLen, 16), mat);
  cone.quaternion.copy(stick.quaternion);
  cone.position.copy(new THREE.Vector3(...from).addScaledVector(dir, m.shaftLen + m.headLen / 2));
  const group = new THREE.Group();
  group.add(stick, cone);
  return group;
}

export function lineGeom(points, color, { dashed = false } = {}) {
  const geom = new THREE.BufferGeometry().setFromPoints(points.map((p) => new THREE.Vector3(...p)));
  const mat = dashed
    ? new THREE.LineDashedMaterial({ color, dashSize: 0.06, gapSize: 0.04, depthTest: true })
    : new THREE.LineBasicMaterial({ color });
  const line = new THREE.Line(geom, mat);
  if (dashed) line.computeLineDistances();
  return line;
}

export const narrowScreen = () => window.matchMedia('(max-width: 820px)').matches;
