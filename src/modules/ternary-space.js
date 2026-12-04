// 三元相图的立体画面：相区的体与壳、等温与垂直切面、特征点、拖动柄和匀晶的动态浮层。
// root 是当前画出的物体组，只在这里换。
import * as THREE from 'three';
import {
  horizontal,
  phaseVolumes,
  volumeTemperatureSpan,
  formatVolumeTemperature,
  toXY,
  modelTemps,
  compositionGrid,
  verticalPlaneLines,
  sectionLineStyle,
  legendNamesFor,
  spaceSelection,
  spaceFrameLines,
  featureMarks,

  TERNARY_PAINT,
} from '../core/ternary.js';
import { isoButterfly, isoLiquidus, isoSolidus } from '../core/ternary-iso.js';
import { disposeTree, lineGeom, meshArrow } from '../scene.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { cssVar, themeNow } from '../theme.js';
import { TAG_INK, alloyW, cOf, clearPlaneLabel, compArea, cornerInk, currentModel, directionColor, ends, featureInk, gridInk, inkColor, markInk, paintColor, paintOf, ringCentroid, spaceMeta, tempAxisLayout } from './ternary-common.js';
export function spacePainter({ state, view, stage, badge, legend, side }) {
  let root = null;

  function clearRoot() {
    state.dragHandles = [];
    state.dragHalo = null;
    state.isoDynGroup = null;
    if (!root) return;
    view.scene.remove(root);
    disposeTree(root);
    root = null;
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
    const model = currentModel(state);
    clearRoot();
    root = new THREE.Group();
    const ink = inkColor();
    const dir = directionColor();
    const shells = phaseVolumes(model);
    const names = [];
    for (const shell of shells) if (!names.includes(shell.name)) names.push(shell.name);
    // 列表末项是纯 L。液相顶点每档都变，接不成壳，不占体积。点选只改列表和状态栏。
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
    const temps = modelTemps(currentModel(state));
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
    labelAt('A', -0.04, ay + 0.04, -0.07, cornerInk('A'), 0.24);
    labelAt('B', 1.08, ay + 0.06, 0.02, cornerInk('B'), 0.24);
    labelAt('C', 0.5, -0.12, 0.02, cornerInk('C'), 0.24);
    drawSpaceMarks(model, dir);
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
  function drawSpaceMarks(model, dir) {
    const marks = featureMarks(model);
    if (!marks) return;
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

    const axis = tempAxisLayout(marks);
    const axisLines = new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints([axis.line, ...axis.ticks.map((t) => [t.a, t.b])].flat().map((p) => new THREE.Vector3(...p))),
      new THREE.LineBasicMaterial({ color: axisInk, transparent: true, opacity: 0.8, depthWrite: false }),
    );
    axisLines.renderOrder = 7;
    root.add(axisLines);
    const axisLabelInk = { low: cssVar('--muted'), special: markColor, title: axisInk };
    for (const l of axis.labels) labelAt(l.text, l.x, l.y, l.z, axisLabelInk[l.role], 0.18);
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
    const bf = isoButterfly(currentModel(state).melt, w, isFull ? null : state.T, 40);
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
      for (const [seg, col] of [[isoLiquidus(currentModel(state).melt, zNow), liqCol], [isoSolidus(currentModel(state).melt, zNow), solCol]]) {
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
    const cut = ends(state);
    if (!cut) return;
    const { p1, p2 } = cut;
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

  // 点在立体图上，返回命中的相区体（不算切面），没画或没命中返回空。
  function pickRegion(raycaster) {
    if (!root) return undefined;
    return raycaster.intersectObjects(root.children, true).find((row) => row.object.userData.regionId && !String(row.object.userData.regionId).startsWith('cut-'));
  }

  return { drawSpace, clearRoot, updateSpaceIsoOverlay, pickRegion, isDrawn: () => Boolean(root) };
}
