import * as THREE from 'three';
import {
  ARROW, CELL_HALF, LINE_RADIUS, PRESETS, arrowParts, arrowPose, cellPlaneSection, classifyPair,
  defaultMovingKey, formatIndices, formatPlaneIndices, inPlaneDirections, lineAnchor,
  mixedJogFollowText, normalOrigin, parseCubicIndices, placeTagsAcross, planeCorners, polyline,
  positiveIndices, prepare, prepareFromSlipPlane, slipStateFromLine, unitCellGeometry,
} from '../core/dislocation.js';
import { cross, dot, len, mul, norm } from '../core/geom.js';
import { createView, lineGeom } from '../scene.js';
import { explainIndexError, normalizeIndexText, showBars, stageTools, tool } from '../ui.js';
import { cssVar, onTheme, themeNow } from '../theme.js';

export function showDislocationText(text) {
  return showBars(String(text))
    .replaceAll('[1\u03041 0]', '[1\u030410]')
    .replace(/(^|[\s[(])-(\d)/g, '$1\u2212$2');
}

const TAG_W = 0.78;
const TAG_H = 0.3;

const KINDS = [['edge', '刃型'], ['screw', '螺型'], ['mixed', '混合型']];
const COMMON_PLANES = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
  [1, 1, 0],
  [1, 1, 1],
];

function mixColor(hex, bg, strength) {
  const parse = (value) => {
    const s = String(value || '').trim();
    if (s.startsWith('#') && s.length >= 7) {
      return [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
    }
    const rgb = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(s);
    if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
    return [20, 26, 33];
  };
  const from = parse(bg);
  const to = parse(hex);
  const bytes = from.map((value, index) => Math.round(value + (to[index] - value) * strength));
  return `#${bytes.map((value) => value.toString(16).padStart(2, '0')).join('')}`;
}

function inkOf() {
  const dark = themeNow() === 'dark';
  const stage = cssVar('--stage') || (dark ? '#0d1016' : '#fbfcfd');
  const a = cssVar('--plane') || '#0e7466';
  const b = cssVar('--direction') || '#b8532c';
  const jog = cssVar('--jog') || '#7c5ac5';
  const kink = cssVar('--kink') || '#a8790f';
  // 坐标轴另用红绿蓝，不借两条位错线的青、橙，免得轴和线认混。
  const axes = dark
    ? { x: '#e07a7a', y: '#62bd82', z: '#6fa0eb' }
    : { x: '#9a3b3b', y: '#2f7d4a', z: '#2a4f8f' };
  return {
    a,
    b,
    jog,
    kink,
    stage,
    alpha: 0.07,
    axes,
  };
}

function lerp(a, b, t) {
  return a.map((value, index) => value + (b[index] - value) * t);
}

function vecSame(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  return a.every((v, i) => Math.abs(v - b[i]) <= 1e-6);
}

function lineLabel(line, key) {
  return line.name || (key === 'a' ? 'L1' : 'L2');
}

function ariaLineLabel(line, key) {
  return line.name || (key === 'a' ? '第一条位错' : '第二条位错');
}

function cardHeading(line, key, isPreset) {
  const fallback = key === 'a' ? '第一条（L1）' : '第二条（L2）';
  if (!isPreset) return fallback;
  return line.name || fallback;
}

function fields(line, key) {
  const who = ariaLineLabel(line, key);
  const slip = slipStateFromLine(line);
  const nLock = line.kind !== 'screw' ? 'disabled' : '';
  const nums = (label, vec, lock = '') => `
    <div class="vec-row">${label}
      <span class="nums">
        ${vec.map((v, i) => `<input type="number" step="0.1" data-line="${key}" data-vec="${label}" data-i="${i}" value="${v}" aria-label="${who} ${label} 第 ${i + 1} 个分量" ${lock} />`).join('')}
      </span>
    </div>`;
  const planeShown = showDislocationText(formatPlaneIndices(slip.plane));
  const bShown = showDislocationText(formatIndices(slip.b));
  const xiShown = showDislocationText(formatIndices(slip.xi));
  return `
    <fieldset class="vec-card" data-tone="${key}">
      <div class="field" data-card="${key}">
        <span data-role="card-title">${line.name || (key === 'a' ? '第一条' : '第二条')}</span>
        <select data-line="${key}" data-vec="kind" aria-label="${who} 位错类型">
          ${KINDS.map(([id, name]) => `<option value="${id}" ${line.kind === id ? 'selected' : ''}>${name}</option>`).join('')}
        </select>
      </div>
      <div class="slip-panel" data-panel="slip" data-line="${key}">
        <div class="slip-block">
          <label class="slip-row"><span>滑移面</span>
            <input type="text" class="miller-input" data-line="${key}" data-field="plane" value="${planeShown}" autocomplete="off" spellcheck="false" placeholder="如 (100) 或 1 1 1" aria-label="${who} 滑移面指数 (hkl)" />
          </label>
          <div class="mini-chips" data-chips="plane" data-line="${key}" aria-label="${who} 常用滑移面"></div>
        </div>
        <div class="slip-block">
          <label class="slip-row"><span><em>b</em> 方向</span>
            <input type="text" class="miller-input" data-line="${key}" data-field="b" value="${bShown}" autocomplete="off" spellcheck="false" placeholder="如 [01̄0] 或 0 -1 0" aria-label="${who} 柏氏矢量 [uvw]" />
          </label>
          <div class="mini-chips" data-chips="b" data-line="${key}" aria-label="${who} 滑移面内常用晶向"></div>
        </div>
        <div class="slip-block" data-xi-derived="${key}" ${line.kind === 'mixed' ? 'hidden' : ''}>
          <div class="slip-row"><span>位错线</span>
            <div class="xi-derived">
              <b data-xi-val="${key}">ξ = ${xiShown}</b>
              <small data-xi-rule="${key}">${line.kind === 'screw' ? '与 b 平行' : '面内 ⊥ b'}</small>
              <button type="button" class="xi-flip" data-action="flip-xi" data-line="${key}" aria-pressed="${String(slip.flipXi)}" title="翻转位错线 ξ 正向（不改变扭折或割阶判定）">±ξ</button>
            </div>
          </div>
        </div>
        <div class="slip-block" data-xi-edit="${key}" ${line.kind === 'mixed' ? '' : 'hidden'}>
          <label class="slip-row"><span><em>ξ</em> 方向</span>
            <input type="text" class="miller-input" data-line="${key}" data-field="xi" value="${xiShown}" autocomplete="off" spellcheck="false" placeholder="面内晶向，如 [110]" aria-label="${who} 混合型位错线方向 [uvw]" />
          </label>
          <div class="mini-chips" data-chips="xi" data-line="${key}" aria-label="${who} 面内可选位错线方向"></div>
        </div>
      </div>
      <div class="slip-panel" data-panel="line" data-line="${key}" hidden>
        ${nums('ξ', line.xi)}
        ${nums('b', line.b)}
        ${nums('n', line.n, nLock)}
      </div>
    </fieldset>`;
}

function readVectorLine(side, key, name) {
  const nums = (label) => [0, 1, 2].map((i) => {
    const node = side.querySelector(`[data-line="${key}"][data-vec="${label}"][data-i="${i}"]`);
    const raw = node.value.trim();
    return raw === '' ? Number.NaN : Number(raw);
  });
  const kind = side.querySelector(`[data-line="${key}"][data-vec="kind"]`).value;
  const n = nums('n');
  if (kind === 'screw' && n.some((v) => !Number.isFinite(v))) throw new Error('请填写数字');
  return prepare({
    name,
    kind,
    xi: nums('ξ'),
    b: nums('b'),
    n,
  });
}

function writeVectorInputs(side, key, line) {
  const who = ariaLineLabel(line, key);
  const select = side.querySelector(`[data-line="${key}"][data-vec="kind"]`);
  if (select) select.setAttribute('aria-label', `${who} 位错类型`);
  const set = (label, vec) => {
    vec.forEach((v, i) => {
      const node = side.querySelector(`[data-line="${key}"][data-vec="${label}"][data-i="${i}"]`);
      node.value = String(Math.round(v * 1000) / 1000);
      node.disabled = label === 'n' && line.kind !== 'screw';
      node.setAttribute('aria-label', `${who} ${label} 第 ${i + 1} 个分量`);
    });
  };
  set('ξ', line.xi);
  set('b', line.b);
  set('n', line.n);
}

export async function mount(stage, side) {
  const view = createView(stage, {
    target: [0, 0, 0.15],
    position: [5.2, -6.0, 3.6],
    label: '位错交割三维交互模型',
  });
  const shaft = new THREE.CylinderGeometry(1, 1, 1, 10);
  const head = new THREE.ConeGeometry(1, 1, 10);
  const dotSphere = new THREE.SphereGeometry(1, 12, 8);
  let root = null;
  let queue = [];
  let segs = [];
  const ink = document.createElement('canvas').getContext('2d');
  ink.font = '700 56px "Segoe UI", "PingFang SC", sans-serif';
  const probe = document.createElement('canvas').getContext('2d');
  probe.font = '700 52px "Segoe UI", "PingFang SC", sans-serif';
  let playing = false;
  let raf = 0;
  let last = 0;
  // 交割前、交割后各一套标签偏移。阶段内标签只随锚点平移，到交割那一刻才换一次。
  let layout = null;
  let layoutKey = '';
  const state = {
    a: PRESETS[0].a,
    b: PRESETS[0].b,
    progress: 1,
    presetId: 'd01',
    moving: defaultMovingKey(PRESETS[0].a, PRESETS[0].b),
    customMode: 'slip',
    showCell: false,
    cellTouched: false,
    flipXi: {
      a: slipStateFromLine(PRESETS[0].a).flipXi,
      b: slipStateFromLine(PRESETS[0].b).flipXi,
    },
  };

  side.innerHTML = `
    <h2>位错交割</h2>
    <section>
      <div class="sec-title">交割情形</div>
      <div class="seg" id="presets"></div>
    </section>
    <section class="readout" aria-live="polite">
      <div class="stat" id="stats"></div>
      <p class="hint" id="axes"></p>
    </section>
    <section>
      <div class="field-head">
        <label class="sec-title" for="prog">进度与运动位错</label>
        <output id="prog-out">100%</output>
      </div>
      <div class="seg small cols-2" id="mover" role="group" aria-label="选择运动切过的位错">
        <button type="button" data-move="a" aria-pressed="true">XY 运动</button>
        <button type="button" data-move="b" aria-pressed="false">AB 运动</button>
      </div>
      <div class="w-pair play-pair">
        <button type="button" class="choice" id="play" aria-pressed="false">播放</button>
        <input id="prog" type="range" min="0" max="1" step="0.001" value="1" />
      </div>
    </section>
    <p class="prose" id="blurb"></p>
    <section>
      <div class="sec-title">自己设定两条位错</div>
      <div class="seg small cols-2" id="custom-mode" role="group" aria-label="位错设定方式">
        <button type="button" data-mode="slip" aria-pressed="true">按滑移面 + b</button>
        <button type="button" data-mode="line" aria-pressed="false">按位错线 ξ + b</button>
      </div>
      <p class="hint" id="custom-hint">输入滑移面 (hkl) 与面内柏氏矢量 [uvw]，自动推导位错线 ξ。翻转 ξ 正负向不改变扭折或割阶类型。</p>
      <p class="error" id="err" role="alert"></p>
      <div id="cards" class="vec-cards">${fields(state.a, 'a')}${fields(state.b, 'b')}</div>
    </section>
  `;
  const badge = document.createElement('div');
  badge.className = 'plate';
  badge.innerHTML = '<strong>位错交割</strong><span id="disl-plate-meta"></span>';
  const legend = document.createElement('div');
  legend.className = 'stage-legend';
  legend.innerHTML = `
    <span><i class="swatch" style="background:var(--plane)"></i>位错 1</span>
    <span><i class="swatch" style="background:var(--direction)"></i>位错 2</span>
    <span><i class="swatch" style="background:var(--kink)"></i>扭折</span>
    <span><i class="swatch" style="background:var(--jog)"></i>割阶</span>
  `;
  const cellBtn = tool('cell-ref', '晶胞参考', 'cube');
  cellBtn.setAttribute('aria-pressed', 'false');
  const tools = stageTools(cellBtn, tool('reset', '复位视角', 'reset'));
  stage.append(badge, legend, tools);
  const presets = side.querySelector('#presets');
  for (const item of PRESETS) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = item.name;
    button.dataset.id = item.id;
    button.setAttribute('aria-pressed', String(item.id === 'd01'));
    presets.appendChild(button);
  }

  function clearInvalid() {
    for (const node of side.querySelectorAll('[aria-invalid="true"]')) {
      node.removeAttribute('aria-invalid');
    }
  }

  function showError(message, key = null) {
    const errEl = side.querySelector('#err');
    if (!errEl) return;
    if (!message) {
      errEl.textContent = '';
      return;
    }
    if (key) {
      const cardHead = side.querySelector(`[data-card="${key}"]`);
      if (cardHead && cardHead.nextElementSibling !== errEl) {
        cardHead.insertAdjacentElement('afterend', errEl);
      }
    }
    errEl.textContent = message;
  }

  function refreshSlipChips(key, hklOverride = null, bOverride = null, xiOverride = null) {
    const planeInput = side.querySelector(`[data-line="${key}"][data-field="plane"]`);
    const bInput = side.querySelector(`[data-line="${key}"][data-field="b"]`);
    const xiInput = side.querySelector(`[data-line="${key}"][data-field="xi"]`);
    let hkl = hklOverride;
    if (!hkl) {
      try {
        hkl = parseCubicIndices(normalizeIndexText(planeInput.value), { role: 'plane' });
      } catch {
        hkl = positiveIndices(state[key].n);
      }
    }
    let curB = bOverride;
    if (!curB) {
      try {
        curB = parseCubicIndices(normalizeIndexText(bInput.value), { role: 'direction' });
      } catch {
        curB = null;
      }
    }
    let curXi = xiOverride;
    if (!curXi && xiInput) {
      try {
        curXi = parseCubicIndices(normalizeIndexText(xiInput.value), { role: 'direction' });
      } catch {
        curXi = null;
      }
    }
    const posHkl = positiveIndices(hkl);
    const planeHost = side.querySelector(`[data-chips="plane"][data-line="${key}"]`);
    planeHost.innerHTML = COMMON_PLANES.map((p) => {
      const label = showDislocationText(formatPlaneIndices(p));
      const active = vecSame(posHkl, p);
      return `<button type="button" data-chip="plane" data-line="${key}" data-val="${label}" aria-pressed="${String(active)}">${label}</button>`;
    }).join('');

    const bDirs = inPlaneDirections(hkl, { limit: 5 });
    const bHost = side.querySelector(`[data-chips="b"][data-line="${key}"]`);
    bHost.innerHTML = bDirs.map((d) => {
      const label = showDislocationText(formatIndices(d));
      const active = curB ? vecSame(curB, d) : false;
      return `<button type="button" data-chip="b" data-line="${key}" data-val="${label}" aria-pressed="${String(active)}">${label}</button>`;
    }).join('');

    const xiHost = side.querySelector(`[data-chips="xi"][data-line="${key}"]`);
    if (xiHost) {
      // 与 b 垂直的是刃型，混合型不列。
      const xiDirs = inPlaneDirections(hkl, { excludeParallel: curB, limit: 6 })
        .filter((d) => !curB || Math.abs(dot(d, curB)) > 1e-6 * len(d) * len(curB))
        .slice(0, 5);
      xiHost.innerHTML = xiDirs.map((d) => {
        const label = showDislocationText(formatIndices(d));
        const active = curXi ? vecSame(curXi, d) : false;
        return `<button type="button" data-chip="xi" data-line="${key}" data-val="${label}" aria-pressed="${String(active)}">${label}</button>`;
      }).join('');
    }
  }

  function syncCardKindVisibility(key, kind) {
    const derivedBox = side.querySelector(`[data-xi-derived="${key}"]`);
    const editBox = side.querySelector(`[data-xi-edit="${key}"]`);
    derivedBox.hidden = kind === 'mixed';
    editBox.hidden = kind !== 'mixed';
    const rule = side.querySelector(`[data-xi-rule="${key}"]`);
    if (rule) rule.textContent = kind === 'screw' ? '与 b 平行' : '面内 ⊥ b';
  }

  function writeFullCard(key, line, { preservePlaneSign = false } = {}) {
    const slip = slipStateFromLine(line);
    let planeVec = slip.plane;
    if (preservePlaneSign) {
      const planeInput = side.querySelector(`[data-line="${key}"][data-field="plane"]`);
      try {
        planeVec = parseCubicIndices(normalizeIndexText(planeInput.value), { role: 'plane' });
      } catch {
        planeVec = slip.plane;
      }
    } else {
      state.flipXi[key] = slip.flipXi;
    }
    side.querySelector(`[data-line="${key}"][data-vec="kind"]`).value = line.kind;
    side.querySelector(`[data-line="${key}"][data-field="plane"]`).value = showDislocationText(formatPlaneIndices(planeVec));
    side.querySelector(`[data-line="${key}"][data-field="b"]`).value = showDislocationText(formatIndices(slip.b));
    side.querySelector(`[data-line="${key}"][data-field="xi"]`).value = showDislocationText(formatIndices(slip.xi));
    side.querySelector(`[data-xi-val="${key}"]`).textContent = showDislocationText(`ξ = ${formatIndices(slip.xi)}`);
    const flipBtn = side.querySelector(`[data-action="flip-xi"][data-line="${key}"]`);
    flipBtn.setAttribute('aria-pressed', String(Boolean(state.flipXi[key])));
    syncCardKindVisibility(key, line.kind);
    writeVectorInputs(side, key, line);
    refreshSlipChips(key, planeVec, slip.b, slip.xi);
  }

  function syncCustomModeUI() {
    const isSlip = state.customMode === 'slip';
    for (const btn of side.querySelectorAll('#custom-mode button')) {
      btn.setAttribute('aria-pressed', String(btn.dataset.mode === state.customMode));
    }
    for (const panel of side.querySelectorAll('[data-panel="slip"]')) panel.hidden = !isSlip;
    for (const panel of side.querySelectorAll('[data-panel="line"]')) panel.hidden = isSlip;
    side.querySelector('#custom-hint').textContent = isSlip
      ? '输入滑移面 (hkl) 与面内柏氏矢量 [uvw]，自动推导位错线 ξ。翻转 ξ 正负向不改变扭折或割阶类型。'
      : '刃型与混合型的滑移面法向 n 由 ξ × b 唯一确定；仅螺型位错需自选滑移面法向。';
  }

  function syncMoverUI() {
    const btnA = side.querySelector('#mover button[data-move="a"]');
    const btnB = side.querySelector('#mover button[data-move="b"]');
    btnA.textContent = `${lineLabel(state.a, 'a')} 运动`;
    btnB.textContent = `${lineLabel(state.b, 'b')} 运动`;
    btnA.setAttribute('aria-pressed', String(state.moving === 'a'));
    btnB.setAttribute('aria-pressed', String(state.moving === 'b'));
  }

  function syncCellBtn() {
    cellBtn.setAttribute('aria-pressed', String(state.showCell));
  }

  function clearRoot() {
    if (!root) return;
    view.scene.remove(root);
    const dumped = new Set();
    root.traverse((obj) => {
      if (obj.geometry && obj.geometry !== shaft && obj.geometry !== head && obj.geometry !== dotSphere) {
        obj.geometry.dispose();
      }
      const mats = obj.material ? [].concat(obj.material) : [];
      for (const mat of mats) {
        if (dumped.has(mat)) continue;
        dumped.add(mat);
        if (mat.map) mat.map.dispose();
        mat.dispose?.();
      }
    });
    root = null;
  }

  function depthScale(point, boost = false) {
    if (!boost) return 1;
    const camPos = view.camera.position;
    const refDist = camPos.distanceTo(new THREE.Vector3(0, 0, 0.15)) || 1;
    const ptDist = camPos.distanceTo(new THREE.Vector3(...point)) || refDist;
    return Math.min(1.45, Math.max(0.88, ptDist / refDist));
  }

  function tag(text, at, color, boost = false) {
    const hasBar = text.includes('\u0304') || text.includes('\u0305');
    const stripped = text.replace(/[\u0304\u0305]/g, '');
    const widePx = probe.measureText(stripped).width + (hasBar ? 12 : 0);
    const widthPx = widePx > 244 ? Math.ceil(widePx + 36) : 256;
    const canvas = document.createElement('canvas');
    canvas.width = widthPx;
    canvas.height = 96;
    const g = canvas.getContext('2d');
    let size = widthPx > 256 ? 52 : 56;
    g.font = `700 ${size}px "Segoe UI", "PingFang SC", sans-serif`;
    while (size > 32 && g.measureText(stripped).width > widthPx - 20) {
      size -= 4;
      g.font = `700 ${size}px "Segoe UI", "PingFang SC", sans-serif`;
    }
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = color;
    if (!hasBar) {
      g.fillText(text, widthPx / 2, 48);
    } else {
      const glyphs = [];
      for (const ch of text) {
        if ((ch === '\u0304' || ch === '\u0305') && glyphs.length) {
          glyphs[glyphs.length - 1].bar = true;
        } else {
          glyphs.push({ ch, bar: false, w: g.measureText(ch).width });
        }
      }
      const total = glyphs.reduce((sum, item) => sum + item.w, 0);
      let x = widthPx / 2 - total / 2;
      const baseY = 54;
      const barY = baseY - size * 0.62;
      g.strokeStyle = color;
      g.lineCap = 'round';
      g.lineWidth = Math.max(4, Math.round(size * 0.088));
      for (const item of glyphs) {
        const cx = x + item.w / 2;
        g.fillText(item.ch, cx, baseY);
        if (item.bar) {
          const halfBar = Math.max(8, item.w * 0.38);
          g.beginPath();
          g.moveTo(cx - halfBar, barY);
          g.lineTo(cx + halfBar, barY);
          g.stroke();
        }
        x += item.w;
      }
    }
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false }));
    const mult = depthScale(at, boost);
    sprite.scale.set((widthPx / 256) * TAG_W * mult, TAG_H * mult, 1);
    sprite.position.set(at[0], at[1], at[2]);
    sprite.renderOrder = 6;
    root.add(sprite);
  }

  function arrow(origin, vector, color) {
    const pose = arrowPose(origin, vector);
    if (!pose) return null;
    const parts = arrowParts(Math.hypot(vector[0], vector[1], vector[2]));
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.45, transparent: true, opacity: 1, depthWrite: true });
    const stick = new THREE.Mesh(shaft, mat);
    stick.scale.set(parts.rodRadius, parts.shaftLen, parts.rodRadius);
    stick.position.y = parts.shaftLen / 2;
    stick.renderOrder = 3;
    const tip = new THREE.Mesh(head, mat);
    tip.scale.set(parts.headRadius, parts.headLen, parts.headRadius);
    tip.renderOrder = 3;
    tip.position.y = parts.shaftLen + parts.headLen / 2;
    const group = new THREE.Group();
    group.add(stick, tip);
    group.position.set(...pose.origin);
    group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...pose.dir));
    root.add(group);
    segs.push({ a: pose.origin, b: pose.tip, radius: parts.rodRadius });
    return pose;
  }

  function addDot(center, radius, color, order = 3) {
    const mesh = new THREE.Mesh(dotSphere, new THREE.MeshBasicMaterial({ color }));
    mesh.scale.setScalar(radius);
    mesh.position.set(center[0], center[1], center[2]);
    mesh.renderOrder = order;
    root.add(mesh);
  }

  function addLine(points, color, order = 2) {
    const line = lineGeom(points, color);
    line.renderOrder = order;
    line.material.transparent = true;
    line.material.opacity = 1;
    line.material.depthWrite = false;
    root.add(line);
  }

  function slipPlane(corners, color, bg, alpha) {
    const data = new Float32Array([
      ...corners[0], ...corners[1], ...corners[2],
      ...corners[0], ...corners[2], ...corners[3],
    ]);
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(data, 3));
    const fill = new THREE.Mesh(geom, new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: alpha,
      depthWrite: false,
      side: THREE.DoubleSide,
    }));
    fill.renderOrder = 0;
    root.add(fill);
    const border = mixColor(color, bg, 0.62);
    const hair = mixColor(color, bg, 0.28);
    addLine([corners[0], corners[1], corners[2], corners[3], corners[0]], border);
    const cuts = 8;
    for (let i = 1; i < cuts; i += 1) {
      const t = i / cuts;
      addLine([lerp(corners[0], corners[1], t), lerp(corners[3], corners[2], t)], hair);
      addLine([lerp(corners[0], corners[3], t), lerp(corners[1], corners[2], t)], hair);
    }
  }

  function markPlane(corners, line, key, color, cornerIndex) {
    const center = [0, 1, 2].map((axis) => corners.reduce((sum, corner) => sum + corner[axis], 0) / corners.length);
    const corner = corners[cornerIndex];
    const at = lerp(center, corner, 0.78);
    const prefer = norm(corner.map((value, index) => value - center[index]));
    const name = lineLabel(line, key);
    const label = (state.showCell || !state.presetId)
      ? `${name} ${showDislocationText(formatPlaneIndices(positiveIndices(line.n)))}`
      : `滑移面 ${name}`;
    queueTag(label, at, prefer, color, `plane-${key}`);
  }

  function drawUnitCell(colors, raise) {
    const cell = unitCellGeometry(CELL_HALF);
    const cellRaw = cssVar('--cell') || (themeNow() === 'dark' ? '#d7e3ed' : '#141a21');
    const wireColor = mixColor(cellRaw, colors.stage, themeNow() === 'dark' ? 0.36 : 0.32);
    for (const [p, q] of cell.edges) {
      addLine([p, q], wireColor, 1);
    }
    const drawCut = (normal, offset, color) => {
      const loop = cellPlaneSection(normal, CELL_HALF, offset);
      if (loop.length < 3) return;
      const cutColor = mixColor(color, colors.stage, 0.86);
      addLine([...loop, loop[0]], cutColor, 2);
      for (const pt of loop) addDot(pt, 0.034, cutColor, 3);
    };
    drawCut(state.a.n, [0, 0, 0], colors.a);
    drawCut(state.b.n, raise, colors.b);

    addDot(cell.origin, 0.042, mixColor(cellRaw, colors.stage, 0.55), 3);
    for (const ax of cell.axes) {
      const axColor = colors.axes[ax.key];
      const extra = ax.key === 'y' ? 0.55 : 0.32;
      const stemEnd = ax.from.map((v, i) => v + ax.dir[i] * (CELL_HALF * 2 - 0.24 + (extra - 0.32)));
      addLine([ax.from, stemEnd], axColor, 2);
      segs.push({ a: ax.from.slice(), b: stemEnd, radius: 0.012 });
      const pose = arrow(stemEnd, mul(ax.dir, 0.6), axColor);
      const tip = pose ? pose.tip : ax.to;
      queueTag(ax.label, tip, ax.dir, axColor, `cell-axis-${ax.key}`, true);
    }
  }

  function queueTag(text, anchor, prefer, color, tagKey = null, boost = false) {
    queue.push({ text, anchor, prefer, color, tagKey, boost });
  }

  function markBurgers(points, line, key, color) {
    const end = points[points.length - 1];
    const prev = points[points.length - 2];
    const out = norm(end.map((value, index) => value - prev[index]));
    queueTag('ξ', end, out, color, `xi-${key}`);
    const origin = lineAnchor(points);
    const pose = arrow(origin, line.b, color);
    if (!pose) return;
    const sideDir = norm(cross(pose.dir, norm(line.n)));
    const prefer = len(sideDir) > 1e-6 ? sideDir : norm(cross(pose.dir, norm(line.xi)));
    queueTag('b', pose.tip, prefer, color, `b-${key}`);
  }

  function axes() {
    const { width, height } = canvasSize();
    const { axes: axColors } = inkOf();
    const arm = 0.62;
    const dirs = [[1, 0, 0, 'x', axColors.x], [0, 1, 0, 'y', axColors.y], [0, 0, 1, 'z', axColors.z]];
    let origin = [-1.2, -2.6, -1.3];
    // 臂长留在场景尺度里。贴到相机前会把字母精灵放大到画布外。
    const letter = worldSpan(origin, TAG_W, TAG_H);
    const margin = 8 + Math.max(letter.w, letter.h) / 2;
    for (let pass = 0; pass < 4; pass += 1) {
      const tips = dirs.map((d) => [origin[0] + d[0] * arm, origin[1] + d[1] * arm, origin[2] + d[2] * arm]);
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const spot of [origin, ...tips].map(project)) {
        if (!Number.isFinite(spot.x) || !Number.isFinite(spot.y)) {
          minX = NaN;
          break;
        }
        minX = Math.min(minX, spot.x);
        minY = Math.min(minY, spot.y);
        maxX = Math.max(maxX, spot.x);
        maxY = Math.max(maxY, spot.y);
      }
      if (!Number.isFinite(minX)) break;
      const roomX = width - margin * 2;
      const roomY = height - margin * 2;
      let dx = 0;
      let dy = 0;
      if (maxX - minX > roomX) dx = width / 2 - (minX + maxX) / 2;
      else if (minX < margin) dx = margin - minX;
      else if (maxX > width - margin) dx = width - margin - maxX;
      if (maxY - minY > roomY) dy = height / 2 - (minY + maxY) / 2;
      else if (minY < margin) dy = margin - minY;
      else if (maxY > height - margin) dy = height - margin - maxY;
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) break;
      const at = project(origin);
      origin = unproject(at.x + dx, at.y + dy, at.z);
    }
    for (const [x, y, z, name, color] of dirs) {
      const tip = [origin[0] + x * arm, origin[1] + y * arm, origin[2] + z * arm];
      addLine([origin, tip], color, 3);
      segs.push({ a: origin.slice(), b: tip, radius: 0.012 });
      queueTag(name, tip, [x, y, z], color, `axis-${name}`);
    }
  }

  function tube(points, color, stepColor) {
    for (let i = 0; i < points.length - 1; i += 1) {
      const a = new THREE.Vector3(...points[i]);
      const b = new THREE.Vector3(...points[i + 1]);
      const dir = b.clone().sub(a);
      const L = dir.length();
      if (L < 1e-6) continue;
      const stepped = points.length === 4 && i === 1;
      const mat = new THREE.MeshStandardMaterial({
        color: stepped ? stepColor : color,
        roughness: 0.35,
        transparent: true,
        opacity: 1,
        depthWrite: true,
      });
      const mesh = new THREE.Mesh(shaft, mat);
      const radius = LINE_RADIUS;
      mesh.renderOrder = 3;
      mesh.scale.set(radius, L, radius);
      mesh.position.copy(a).addScaledVector(dir, 0.5);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      root.add(mesh);
      segs.push({ a: points[i], b: points[i + 1], radius });
    }
  }

  function markNormal(points, line, key, color) {
    const n = norm(line.n);
    const origin = normalOrigin(points).map((value, index) => value + n[index] * LINE_RADIUS);
    const vector = n.map((value) => value * ARROW.normalLength);
    const pose = arrow(origin, vector, color);
    if (!pose) return;
    queueTag('n', pose.tip, n, color, `n-${key}`);
  }

  function markStep(points, info, line, key, color) {
    if (!info || info.kind === '线形不变' || points.length < 4) return;
    const step = points[2].map((value, index) => value - points[1][index]);
    const mid = points[1].map((value, index) => (value + points[2][index]) / 2);
    let prefer = cross(norm(step), norm(line.xi));
    if (len(prefer) < 1e-6) prefer = cross(norm(step), norm(line.n));
    const stepColor = info.kind === '割阶' ? (cssVar('--jog') || color) : info.kind === '扭折' ? (cssVar('--kink') || color) : color;
    queueTag(info.kind, mid, norm(prefer), stepColor, `step-${key}`);
  }

  function canvasSize() {
    const canvas = view.renderer.domElement;
    return { width: canvas.clientWidth || 1, height: canvas.clientHeight || 1 };
  }

  function project(point) {
    const { width, height } = canvasSize();
    const p = new THREE.Vector3(...point).project(view.camera);
    return {
      x: (p.x * 0.5 + 0.5) * width,
      y: (-p.y * 0.5 + 0.5) * height,
      z: p.z,
    };
  }

  function unproject(x, y, z) {
    const { width, height } = canvasSize();
    return new THREE.Vector3((x / width) * 2 - 1, -(y / height) * 2 + 1, z).unproject(view.camera).toArray();
  }

  function screenDir(origin, dir) {
    const a = project(origin);
    const b = project(origin.map((value, index) => value + dir[index] * 0.4));
    const x = b.x - a.x;
    const y = b.y - a.y;
    const span = Math.hypot(x, y);
    if (span < 1e-3) return { nx: 0, ny: -1 };
    return { nx: x / span, ny: y / span };
  }

  function worldSpan(anchor, worldW, worldH) {
    const cam = view.camera;
    const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
    const center = new THREE.Vector3(...anchor);
    const a = project(center.clone().addScaledVector(right, -worldW / 2).addScaledVector(up, -worldH / 2).toArray());
    const b = project(center.clone().addScaledVector(right, worldW / 2).addScaledVector(up, worldH / 2).toArray());
    return { w: Math.max(8, Math.abs(b.x - a.x)), h: Math.max(8, Math.abs(b.y - a.y)) };
  }

  function inkWorld(text) {
    const measured = ink.measureText(text).width;
    const cjk = [...text].filter((ch) => ch.charCodeAt(0) > 255).length;
    const rawPx = Math.max(measured, cjk * 56 + (text.length - cjk) * 32, 28);
    const px = measured > 244 ? measured * (52 / 56) + 20 : Math.min(240, rawPx);
    return { w: (px / 256) * TAG_W, h: (64 / 96) * TAG_H };
  }

  function measureFrame() {
    view.controls.update();
    view.camera.updateMatrixWorld();
    view.camera.updateProjectionMatrix();
    const rank = { 割阶: 0, 扭折: 0, b: 1, n: 2, ξ: 3 };
    queue.sort((a, b) => (rank[a.text] ?? 4) - (rank[b.text] ?? 4));
    const segments = segs.map((seg) => {
      const a = project(seg.a);
      const b = project(seg.b);
      const mid = seg.a.map((value, index) => (value + seg.b[index]) / 2);
      const span = worldSpan(mid, seg.radius * 2, seg.radius * 2);
      return { x1: a.x, y1: a.y, x2: b.x, y2: b.y, pad: span.w / 2 };
    });
    const tags = queue.map((item, index) => {
      const box = inkWorld(item.text);
      const mult = depthScale(item.anchor, item.boost);
      const px = worldSpan(item.anchor, box.w * mult, box.h * mult);
      const dir = screenDir(item.anchor, item.prefer);
      const at = project(item.anchor);
      return {
        id: `${item.text}-${index}`,
        key: item.tagKey || `${item.text}|${item.color}`,
        x: at.x,
        y: at.y,
        w: px.w,
        h: px.h,
        nx: dir.nx,
        ny: dir.ny,
        z: at.z,
        text: item.text,
        color: item.color,
        boost: item.boost,
      };
    });
    return { tags, segments };
  }

  function placeAcross(frames) {
    const size = canvasSize();
    return placeTagsAcross(frames, {
      strategy: window.__labelStrategy || 'fan',
      gap: 5,
      bounds: { width: size.width, height: size.height, margin: 6 },
    });
  }

  // 每个阶段取几帧一起排，选出整段都不压线、不重叠的位置。
  function phaseLayout(progress) {
    const phase = progress < 0.5 ? 0 : 1;
    const { width, height } = canvasSize();
    const key = JSON.stringify([
      phase, state.a, state.b, state.moving, state.showCell, Boolean(state.presetId), themeNow(), width, height,
    ]);
    if (layout && key === layoutKey) return layout;
    const samples = phase === 0 ? [0, 0.1, 0.2, 0.3, 0.4, 0.49] : [0.5, 0.6, 0.7, 0.8, 0.9, 1];
    const frames = samples.map((p) => {
      compose(p);
      const frame = measureFrame();
      clearRoot();
      return frame;
    });
    layout = placeAcross(frames);
    layoutKey = key;
    return layout;
  }

  function placeQueued(offsets) {
    const { tags, segments } = measureFrame();
    const fixed = tags.every((t) => offsets.has(t.key)) ? offsets : placeAcross([{ tags, segments }]);
    const labels = tags.map((t) => ({
      id: t.id,
      x: t.x + fixed.get(t.key).dx,
      y: t.y + fixed.get(t.key).dy,
      w: t.w,
      h: t.h,
      text: t.text,
      color: t.color,
      z: t.z,
      boost: t.boost,
    }));
    window.__dislocationLabels = {
      labels: labels.map(({ id, text, x, y, w, h }, index) => ({
        id, key: tags[index].key, text, x, y, w, h, ax: tags[index].x, ay: tags[index].y,
      })),
      segments,
    };
    for (const item of labels) tag(item.text, unproject(item.x, item.y, item.z), item.color, item.boost);
  }

  function stepColor(info, colors) {
    if (info && info.kind === '扭折') return colors.kink;
    if (info && info.kind === '割阶') return colors.jog;
    return colors.a;
  }

  function compose(progress) {
    const colors = inkOf();
    const pair = classifyPair(state.a, state.b);
    queue = [];
    segs = [];
    root = new THREE.Group();
    const split = !pair.applicable && Math.abs(dot(norm(state.a.n), norm(state.b.n))) > 0.99;
    const raise = split ? norm(state.b.n).map((value) => value * 1.15) : [0, 0, 0];
    const lift = (points) => points.map((point) => point.map((value, index) => value + raise[index]));
    const planeA = planeCorners(state.a, 2.55);
    const planeB = lift(planeCorners(state.b, 2.55));
    slipPlane(planeA, colors.a, colors.stage, colors.alpha);
    slipPlane(planeB, colors.b, colors.stage, colors.alpha);
    if (state.showCell) drawUnitCell(colors, raise);
    markPlane(planeA, state.a, 'a', colors.a, 1);
    markPlane(planeB, state.b, 'b', colors.b, 3);
    const moveA = state.moving === 'a';
    const left = polyline(state.a, state.b, progress, { moving: moveA && pair.applicable });
    const right = lift(polyline(state.b, state.a, progress, { moving: !moveA && pair.applicable }));
    tube(left, colors.a, stepColor(pair.a, colors));
    tube(right, colors.b, stepColor(pair.b, colors));
    markBurgers(left, state.a, 'a', colors.a);
    markBurgers(right, state.b, 'b', colors.b);
    markNormal(left, state.a, 'a', colors.a);
    markNormal(right, state.b, 'b', colors.b);
    markStep(left, pair.a, state.a, 'a', stepColor(pair.a, colors));
    markStep(right, pair.b, state.b, 'b', stepColor(pair.b, colors));
    if (!state.showCell) axes();
    return pair;
  }

  let lastStats = '';
  let lastAxes = '';
  let lastBlurb = '';
  let lastProg = '';

  function draw() {
    clearRoot();
    const offsets = phaseLayout(state.progress);
    const pair = compose(state.progress);
    view.scene.add(root);
    placeQueued(offsets);
    view.paint();
    const nextProg = `${Math.round(state.progress * 100)}%`;
    if (nextProg !== lastProg) {
      lastProg = nextProg;
      side.querySelector('#prog-out').textContent = nextProg;
    }
    const text = (info, line) => {
      if (!pair.applicable) return '不适用';
      if (info.kind === '线形不变') return '线形不变';
      const follow = mixedJogFollowText(line, info.step);
      if (follow) return `${info.character}${info.kind} · ${follow}`;
      return `${info.character}${info.kind} · ${info.mark}`;
    };
    const nameA = lineLabel(state.a, 'a');
    const nameB = lineLabel(state.b, 'b');
    const resA = showDislocationText(text(pair.a, state.a));
    const resB = showDislocationText(text(pair.b, state.b));
    const presetObj = state.presetId ? PRESETS.find((p) => p.id === state.presetId) : null;
    const modeTag = presetObj ? presetObj.name : '自定义交割';
    badge.querySelector('#disl-plate-meta').textContent = pair.applicable
      ? `${modeTag} · ${nameA} ${pair.a.kind} / ${nameB} ${pair.b.kind}`
      : `${modeTag} · 平行不交割`;
    view.setLabel(`位错交割三维模型，${nameA}：${resA}；${nameB}：${resB}`);
    const nextStats = `
      <span>${nameA}</span><b>${resA}</b>
      <span>${nameB}</span><b>${resB}</b>`;
    if (nextStats !== lastStats) {
      lastStats = nextStats;
      side.querySelector('#stats').innerHTML = nextStats;
    }
    const indexLine = (line, key) => showDislocationText(
      `${lineLabel(line, key)} 滑移面 ${formatPlaneIndices(positiveIndices(line.n))} · b=${formatIndices(line.b)} · ξ=${formatIndices(line.xi)}`,
    );
    const nextAxes = `${indexLine(state.a, 'a')}<br>${indexLine(state.b, 'b')}`;
    if (nextAxes !== lastAxes) {
      lastAxes = nextAxes;
      side.querySelector('#axes').innerHTML = nextAxes;
    }
    const nextBlurb = pair.applicable
      ? '一条位错沿自身滑移面切过另一条时，每条位错线上产生一段台阶，其方向与长度等于另一条位错的柏氏矢量（台阶与本位错线平行时线形不变）。台阶留在滑移面内为扭折，线张力下易拉直；离开滑移面为割阶。刃型位错上的割阶可随主位错滑移但阻力较大；螺型位错上的割阶无法保守滑移，运动须攀移并在后方留下空位或间隙原子。'
      : '两条位错线平行或两滑移面平行时，不发生位错交割。';
    if (nextBlurb !== lastBlurb) {
      lastBlurb = nextBlurb;
      side.querySelector('#blurb').textContent = nextBlurb;
    }
    for (const key of ['a', 'b']) {
      const title = side.querySelector(`[data-card="${key}"] [data-role="card-title"]`);
      const nextTitle = cardHeading(state[key], key, Boolean(state.presetId));
      if (title && title.textContent !== nextTitle) title.textContent = nextTitle;
    }
    syncMoverUI();
    syncCellBtn();
  }

  function applySlipCustom() {
    clearInvalid();
    const results = {};
    const errors = [];
    for (const key of ['a', 'b']) {
      const kind = side.querySelector(`[data-line="${key}"][data-vec="kind"]`).value;
      syncCardKindVisibility(key, kind);
      const planeInput = side.querySelector(`[data-line="${key}"][data-field="plane"]`);
      const bInput = side.querySelector(`[data-line="${key}"][data-field="b"]`);
      const xiInput = side.querySelector(`[data-line="${key}"][data-field="xi"]`);
      const rawPlane = planeInput.value;
      const rawB = bInput.value;
      const rawXi = xiInput.value;
      const normPlane = normalizeIndexText(rawPlane);
      const normB = normalizeIndexText(rawB);
      const normXi = normalizeIndexText(rawXi);
      refreshSlipChips(key);
      try {
        const built = prepareFromSlipPlane({
          name: key === 'a' ? 'L1' : 'L2',
          kind,
          plane: normPlane,
          b: normB,
          xi: normXi,
          flipXi: state.flipXi[key],
        });
        results[key] = built;
        side.querySelector(`[data-xi-val="${key}"]`).textContent = showDislocationText(`ξ = ${formatIndices(built.xi)}`);
        writeVectorInputs(side, key, built);
      } catch (err) {
        const targetField = err.field === 'plane' ? planeInput : err.field === 'xi' ? xiInput : bInput;
        if (targetField) targetField.setAttribute('aria-invalid', 'true');
        const prefix = key === 'a' ? '第一条位错' : '第二条位错';
        const rawVal = err.field === 'plane' ? rawPlane : err.field === 'xi' ? rawXi : rawB;
        const normVal = err.field === 'plane' ? normPlane : err.field === 'xi' ? normXi : normB;
        const msg = explainIndexError(rawVal, normVal, err);
        errors.push({ key, msg: `${prefix}：${showDislocationText(msg)}` });
      }
    }
    if (errors.length) {
      showError(errors[0].msg, errors[0].key);
      return;
    }
    state.presetId = null;
    state.a = results.a;
    state.b = results.b;
    if (!state.cellTouched) state.showCell = true;
    writeFullCard('a', state.a, { preservePlaneSign: true });
    writeFullCard('b', state.b, { preservePlaneSign: true });
    showError('');
    for (const node of presets.querySelectorAll('button')) node.setAttribute('aria-pressed', 'false');
    layout = null;
    draw();
  }

  function applyLineCustom() {
    clearInvalid();
    const results = {};
    for (const key of ['a', 'b']) {
      try {
        results[key] = readVectorLine(side, key, key === 'a' ? 'L1' : 'L2');
      } catch (err) {
        const msg = err.message || '';
        if (msg === '请填写数字') {
          for (const node of side.querySelectorAll(`[data-panel="line"][data-line="${key}"] input:not(:disabled)`)) {
            const raw = node.value.trim();
            if (raw === '' || !Number.isFinite(Number(raw))) node.setAttribute('aria-invalid', 'true');
          }
        } else {
          const vecs = msg.includes('法向') ? ['n']
            : msg.includes('ξ') && msg.includes('b') ? ['ξ', 'b', 'kind']
              : msg.includes('ξ') ? ['ξ']
                : msg.includes('b') ? ['b']
                  : ['ξ', 'b', 'n'];
          for (const v of vecs) {
            for (const node of side.querySelectorAll(`[data-line="${key}"][data-vec="${v}"]`)) {
              if (v === 'n' || !node.disabled) node.setAttribute('aria-invalid', 'true');
            }
          }
        }
        const prefix = key === 'a' ? '第一条位错' : '第二条位错';
        showError(`${prefix}：${showDislocationText(msg)}`, key);
        return;
      }
    }
    state.presetId = null;
    state.a = results.a;
    state.b = results.b;
    writeFullCard('a', state.a);
    writeFullCard('b', state.b);
    showError('');
    for (const node of presets.querySelectorAll('button')) node.setAttribute('aria-pressed', 'false');
    layout = null;
    draw();
  }

  function ensureMixedXi(key) {
    const planeInput = side.querySelector(`[data-line="${key}"][data-field="plane"]`);
    const bInput = side.querySelector(`[data-line="${key}"][data-field="b"]`);
    const xiInput = side.querySelector(`[data-line="${key}"][data-field="xi"]`);
    try {
      const hkl = parseCubicIndices(normalizeIndexText(planeInput.value), { role: 'plane' });
      const bVec = parseCubicIndices(normalizeIndexText(bInput.value), { role: 'direction' });
      let validXi = false;
      try {
        const curXi = parseCubicIndices(normalizeIndexText(xiInput.value), { role: 'direction' });
        validXi = Math.abs(dot(hkl, curXi)) <= 1e-6 * len(hkl) * len(curXi)
          && len(cross(curXi, bVec)) > 1e-6 * len(curXi) * len(bVec)
          && Math.abs(dot(curXi, bVec)) > 1e-6 * len(curXi) * len(bVec);
      } catch {
        validXi = false;
      }
      if (!validXi) {
        const cands = inPlaneDirections(hkl, { excludeParallel: bVec, limit: 8 });
        const oblique = cands.find((c) => Math.abs(dot(c, bVec)) > 1e-6) || cands[0];
        if (oblique) xiInput.value = showDislocationText(formatIndices(oblique));
      }
    } catch {
      // 滑移面或 b 尚不合法时交由后续统一校验报错
    }
  }

  function stop() {
    playing = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    side.querySelector('#play').setAttribute('aria-pressed', 'false');
    side.querySelector('#play').textContent = '播放';
  }

  function tick(now) {
    if (!playing) return;
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0);
    last = now;
    state.progress = (state.progress + dt / 8) % 1;
    side.querySelector('#prog').value = String(state.progress);
    draw();
    raf = requestAnimationFrame(tick);
  }

  presets.addEventListener('click', (e) => {
    const button = e.target.closest('button');
    if (!button) return;
    const item = PRESETS.find((row) => row.id === button.dataset.id);
    if (!item) return;
    state.presetId = item.id;
    state.a = item.a;
    state.b = item.b;
    state.moving = defaultMovingKey(item.a, item.b);
    for (const node of presets.querySelectorAll('button')) node.setAttribute('aria-pressed', String(node === button));
    clearInvalid();
    writeFullCard('a', state.a);
    writeFullCard('b', state.b);
    showError('');
    layout = null;
    draw();
  });

  side.querySelector('#mover').addEventListener('click', (e) => {
    const button = e.target.closest('button[data-move]');
    if (!button) return;
    state.moving = button.dataset.move;
    layout = null;
    draw();
  });

  side.querySelector('#custom-mode').addEventListener('click', (e) => {
    const button = e.target.closest('button[data-mode]');
    if (!button || button.dataset.mode === state.customMode) return;
    state.customMode = button.dataset.mode;
    clearInvalid();
    showError('');
    writeFullCard('a', state.a);
    writeFullCard('b', state.b);
    syncCustomModeUI();
  });

  side.querySelector('#cards').addEventListener('click', (e) => {
    const chip = e.target.closest('button[data-chip]');
    if (chip) {
      const { chip: field, line: key, val } = chip.dataset;
      const input = side.querySelector(`[data-line="${key}"][data-field="${field}"]`);
      if (input) {
        input.value = val;
        if (field === 'plane') state.flipXi[key] = false;
        applySlipCustom();
      }
      return;
    }
    const flip = e.target.closest('button[data-action="flip-xi"]');
    if (flip) {
      const key = flip.dataset.line;
      state.flipXi[key] = !state.flipXi[key];
      flip.setAttribute('aria-pressed', String(state.flipXi[key]));
      applySlipCustom();
    }
  });

  side.querySelector('#cards').addEventListener('change', (e) => {
    const target = e.target;
    if (target.matches('select[data-vec="kind"]')) {
      const key = target.dataset.line;
      state.flipXi[key] = false;
      if (state.customMode === 'slip') {
        if (target.value === 'mixed') ensureMixedXi(key);
        applySlipCustom();
      } else {
        for (const i of [0, 1, 2]) {
          const nNode = side.querySelector(`[data-line="${key}"][data-vec="n"][data-i="${i}"]`);
          if (nNode) nNode.disabled = target.value !== 'screw';
        }
        applyLineCustom();
      }
      return;
    }
    if (state.customMode === 'slip') {
      if (target.matches('[data-field="plane"]')) state.flipXi[target.dataset.line] = false;
      applySlipCustom();
    } else {
      applyLineCustom();
    }
  });

  side.querySelector('#cards').addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !e.target.matches('input')) return;
    e.preventDefault();
    if (state.customMode === 'slip') applySlipCustom();
    else applyLineCustom();
  });

  side.querySelector('#prog').addEventListener('input', (e) => {
    state.progress = Number(e.target.value);
    draw();
  });

  side.querySelector('#play').addEventListener('click', (e) => {
    playing = !playing;
    e.currentTarget.setAttribute('aria-pressed', String(playing));
    e.currentTarget.textContent = playing ? '暂停' : '播放';
    if (playing) {
      last = 0;
      raf = requestAnimationFrame(tick);
    } else if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  });

  cellBtn.addEventListener('click', () => {
    state.showCell = !state.showCell;
    state.cellTouched = true;
    layout = null;
    draw();
  });

  tools.querySelector('#reset').addEventListener('click', () => {
    view.reset();
    layout = null;
    draw();
  });

  // 转完视角，标签偏移按新视角重排。
  view.controls.addEventListener('end', () => {
    layout = null;
    draw();
  });

  const off = onTheme(draw);
  // 坐标小图的平移按当时的画布算。尺寸变了要重画，否则小图留在旧位置。
  let resizing = false;
  view.setOnResize(() => {
    if (resizing) return;
    resizing = true;
    try { draw(); } finally { resizing = false; }
  });

  writeFullCard('a', state.a);
  writeFullCard('b', state.b);
  syncCustomModeUI();
  draw();

  return {
    destroy() {
      stop();
      off();
      clearRoot();
      badge.remove();
      legend.remove();
      tools.remove();
      shaft.dispose();
      head.dispose();
      dotSphere.dispose();
      view.dispose();
      side.replaceChildren();
    },
    capture() { return view.capture(2); },
  };
}
