import * as THREE from 'three';
import {
  MODELS,
  amounts,
  coolStages,
  horizontal,
  phaseVolumes,
  volumeTemperatureSpan,
  formatVolumeTemperature,
  
  modelById,
  regionAt,
  
  toXY,
  fromXY,
  
  getModelTemps,
  getModelTempBounds,
  setModelTemps,
  resetModelTemps,
  isDefaultTemps,
  sectionPreset,
  snapPercent,
  weightsFromPercent,
  
  compositionGrid,
  verticalPlaneLines,
  sectionLabels,
  verticalSection,
  sectionLineStyle,
  legendNamesFor,
  spaceSelection,
  spaceFrameLines,
  featureMarks,
  
  
  
  
  

  TERNARY_PAINT,
  
} from '../core/ternary.js';
import { isoButterfly, isoLiquidus, isoSolidus } from '../core/ternary-iso.js';
import { disposeTree, lineGeom, meshArrow } from '../scene.js';
import { stageTools, tool } from '../ui.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { cssVar, onTheme, themeNow } from '../theme.js';
import { svgEl as el } from '../svg.js';
import { PICK, TAG_INK, alloyW, bindCompositionFields, cOf, clearPlaneLabel, compArea, cornerInk, createTernaryView, directionColor, ends, featureInk, formatCoolingSpan, gridInk, inkColor, invalidateUiCaches, markInk, paintColor, paintOf, percentText, polyPath, ringCentroid, sectionProblems, spaceMeta, wholePercents, xyOf } from './ternary-common.js';
import { flatPainter } from './ternary-flat.js';
// 侧栏的静态骨架。内容由 syncSide 等函数按状态填。模板里的缩进原样保留。
const SIDEBAR_HTML = `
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

export async function mount(stage, side) {
  const view = createTernaryView(stage);
  const svg = el('svg');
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

  side.innerHTML = SIDEBAR_HTML;
  const modelPick = side.querySelector('#model');
  for (const item of MODELS) {
    const opt = document.createElement('option');
    opt.value = item.id;
    opt.textContent = item.name;
    modelPick.appendChild(opt);
  }

  function clearRoot() {
    state.dragHandles = [];
    state.dragHalo = null;
    state.isoDynGroup = null;
    if (!root) return;
    view.scene.remove(root);
    disposeTree(root);
    root = null;
  }

  const surfaceZ = new Map();
  // 垂直截面的绘图区和取景尺寸：平面画面写，点选和尺寸监听读。
  const flatShared = { vertPlot: null, vertBoxKey: '' };
  const { drawFlat, drawCompositionGrid } = flatPainter({ state, svg, legend, surfaceZ, shared: flatShared });

  function flushAllCaches() {
    invalidateUiCaches();
    surfaceZ.clear();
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
    g.strokeStyle = cssVar('--stage-cool');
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
      const color = paintColor(shell.name, state.id, on && !liquidus);
      const edgeOpacity = on ? TERNARY_PAINT.edgeSelected : TERNARY_PAINT.edge;
      const edgeColor = on ? ink : `#${new THREE.Color(paintOf(shell.name, state.id)).getHexString()}`;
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
    if (state.cut) drawSpaceCut(model);
    const te = model.te ?? 0.5;
    for (const valley of model.lines) addArrow(valley.from, valley.to, valley.zFrom ?? te, valley.zTo ?? te, dir);
    if (state.vcut) drawVerticalPlane(model, dir);
    const ay = toXY([1, 0, 0])[1];
    labelAt('A', -0.08, ay + 0.06, 0.02, cornerInk('A'), 0.24);
    labelAt('B', 1.08, ay + 0.06, 0.02, cornerInk('B'), 0.24);
    labelAt('C', 0.5, -0.12, 0.02, cornerInk('C'), 0.24);
    drawSpaceMarks(model, dir, ay);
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

  // 立体图里的等温切面：按相区填色的薄片（拉开时错层）、退化成线或点的相区、面积够大的相区名。
  function drawSpaceCut(model) {
    const rows = horizontal(model, state.T).filter((row) => !state.solo || !state.selected || row.id === state.selected || row.name === state.selected);
    rows.forEach((row, index) => {
      if (row.polygon.length < 3) return;
      const ring = row.polygon.map((w) => {
        const [x, y] = toXY(w);
        return [x, y, state.T + (state.exploded ? (index - rows.length / 2) * 0.01 : 0)];
      });
      const on = state.selected && (row.id === state.selected || row.name === state.selected);
      const fade = on && state.solo ? TERNARY_PAINT.volumeOnly : TERNARY_PAINT.sectionFill;
      addPrism([ring], paintOf(row.name, state.id), fade, row.id);
    });
    for (const row of rows) {
      if (row.polygon.length === 2) {
        const pts = row.polygon.map((w) => {
          const [x, y] = toXY(w);
          return [x, y, state.T + 0.012];
        });
        const mark = lineGeom(pts, paintOf(row.name, state.id));
        mark.renderOrder = 6;
        root.add(mark);
      } else if (row.polygon.length === 1) {
        const [x, y] = toXY(row.polygon[0]);
        const dot = new THREE.Mesh(
          new THREE.SphereGeometry(0.012, 10, 8),
          new THREE.MeshBasicMaterial({ color: paintOf(row.name, state.id) }),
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

  // 立体图的温度轴标注、组元熔点拖动柄和特征点。没有特征点的模型不画。
  function drawSpaceMarks(model, dir, ay) {
    const marks = featureMarks(model);
    if (!marks) return;
    const lx = -0.18;
    const axisInk = featureInk();
    const markColor = markInk();
    const planeColor = cssVar('--plane');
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

    labelAt('低温', lx, ay, 0.02, cssVar('--muted'), 0.18);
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
      disposeTree(child);
    }
    const w = alloyW(state);
    if (!w) return;
    const dark = themeNow() === 'dark';
    const liqCol = dark ? '#7cb8e8' : '#2e6e9e';
    const solCol = cssVar('--plane');
    const tieCol = directionColor();
    const isFull = state.isoAnim.full;
    const bf = isoButterfly(w, isFull ? null : state.T, 40);
    const [ox, oy] = toXY(w);

    // 合金垂直冷却柱与当前温度点（transparent + 高 renderOrder 确保穿透半透明两相壳体可见）
    const colLine = lineGeom([[ox, oy, 0.01], [ox, oy, 0.99]], cssVar('--muted'), { dashed: true });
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

  function drawVerticalPlane(model, color) {
    let p1;
    let p2;
    try {
      ({ p1, p2 } = ends(state));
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
    legend.innerHTML = ordered.map((name) => `<span style="white-space:nowrap;flex-shrink:0"><i class="swatch" style="background:${paintOf(name, state.id)}"></i>${spaceMeta(name).title}</span>`).join('');
  }

  function addArrow(fromW, toW, z0, z1, color) {
    const [x0, y0] = toXY(fromW);
    const [x1, y1] = toXY(toW);
    const arrow = meshArrow([x0, y0, z0], [x1, y1, z1], color, 0.004, 0.004, { depthTest: false });
    if (!arrow) return;
    arrow.renderOrder = 7;
    root.add(arrow);
  }

  function drawPicker(model) {
    const tri = side.querySelector('#vtri');
    const { scale, origin } = PICK;
    const ink = inkColor();
    const dir = directionColor();
    tri.replaceChildren();
    const corners = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    tri.appendChild(el('path', {
      d: polyPath(corners, scale, origin), fill: cssVar('--stage-cool'),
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
      const { p1, p2 } = ends(state);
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
      tri.appendChild(el('circle', { cx: x, cy: y, r: 6.5, fill: color, stroke: cssVar('--panel'), 'stroke-width': 1.5 }));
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
      button.innerHTML = `<i class="swatch" style="background:${paintOf(name, state.id)}"></i><span>${meta.title}</span><small>${meta.kind}${meta.phase === meta.title ? '' : ` · ${meta.phase}`}</small>`;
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
        ({ p1: p1W, p2: p2W } = ends(state));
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
      button.innerHTML = `<i class="swatch" style="background:${paintOf(item.name, state.id)}"></i>${item.name}`;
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
    const w = alloyW(state);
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
    const w = alloyW(state);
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
    const w = alloyW(state);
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
    if (!flatShared.vertPlot) return;
    const { left, top, plotW, plotH } = flatShared.vertPlot;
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
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => {
    if (state.mode !== 'vert') return;
    const box = svg.getBoundingClientRect();
    const next = `${Math.round(box.width)}x${Math.round(box.height)}`;
    if (next === flatShared.vertBoxKey) return;
    flatShared.vertBoxKey = next;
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
    },
    capture() {
      if (state.mode === 'space') return view.capture(2);
      return svg;
    },
  };
}
