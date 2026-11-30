import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { arrowMetrics } from './core/arrow.js';
import { cssVar, onTheme } from './theme.js';

export function createView(container, {
  target = [0.5, 0.5, 0.5],
  position = [2.4, -2.6, 1.8],
  projection = 'perspective',
  orthoSize = 3.25,
  zoom = 1,
  label = '三维交互模型',
} = {}) {
  const canvas = document.createElement('canvas');
  canvas.className = 'view-canvas';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', label);
  container.appendChild(canvas);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: true });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

  const scene = new THREE.Scene();
  const ortho = projection === 'ortho';
  const camera = ortho
    ? new THREE.OrthographicCamera(-1, 1, 1, -1, -100, 100)
    : new THREE.PerspectiveCamera(42, 1, 0.02, 80);
  if (ortho) camera.zoom = zoom;
  camera.up.set(0, 0, 1);
  camera.position.set(position[0], position[1], position[2]);

  const controls = new OrbitControls(camera, canvas);
  controls.target.set(target[0], target[1], target[2]);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.update();

  const hemi = new THREE.HemisphereLight(0xfff6e8, 0x3a342c, 0.85);
  const sun = new THREE.DirectionalLight(0xffffff, 1.15);
  sun.position.set(3, -4, 6);
  scene.add(hemi, sun);

  let alive = true;
  let raf = 0;
  let auto = false;
  let coast = 0;
  let painting = false;

  const paint = () => {
    if (painting) return;
    painting = true;
    const mod = document.documentElement.dataset.module;
    const cool = mod === 'structures' || mod === 'lattice' || mod === 'ternary';
    const token = mod === 'stereo' ? '--sphere' : (cool ? '--stage-cool' : '--stage');
    scene.background = new THREE.Color(cssVar(token) || '#fbfcfd');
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
  controls.addEventListener('end', () => kick(1));

  const fit = () => {
    const w = container.clientWidth || 1;
    const h = container.clientHeight || 1;
    if (camera.isOrthographicCamera) {
      const aspect = w / Math.max(h, 1);
      camera.left = (-orthoSize * aspect) / 2;
      camera.right = (orthoSize * aspect) / 2;
      camera.top = orthoSize / 2;
      camera.bottom = -orthoSize / 2;
    } else {
      camera.aspect = w / Math.max(h, 1);
    }
    camera.updateProjectionMatrix();
  };

  let onResize = null;
  const resize = () => {
    const w = container.clientWidth || 1;
    const h = container.clientHeight || 1;
    renderer.setSize(w, h, false);
    fit();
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
    paint,
    kick,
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
      paint();
    },
    capture(scale = 2) {
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 600;
      const pr = renderer.getPixelRatio();
      renderer.setPixelRatio(1);
      renderer.setSize(Math.round(w * scale), Math.round(h * scale), false);
      fit();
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
      scene.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        const mats = obj.material ? (Array.isArray(obj.material) ? obj.material : [obj.material]) : [];
        for (const m of mats) {
          if (m.map) m.map.dispose();
          m.dispose?.();
        }
      });
      renderer.dispose();
      canvas.remove();
    },
  };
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
