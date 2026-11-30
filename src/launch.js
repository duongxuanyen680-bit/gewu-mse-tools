import { IDENTITY, markSvg } from './marks.js';
import { cloud } from './launch-cloud.js';
import { onTheme } from './theme.js';

const G = 124;
const BAR = '̄';

export const BLURBS = {
  crystal: '输入米勒指数，在立方与六方晶胞中绘出晶面和晶向，并以识图训练自测。',
  stereo: '(001) 标准极射投影。在参考球与投影面上观察极点、晶带、夹角和 FCC 滑移系。',
  'fe-c': '选定含碳量，从液相冷至室温，核对各相区杠杆与室温平衡组织。',
  structures: '典型共价与离子晶体结构，旋转晶胞观察空间点阵、配位多面体与近邻键合。',
  lattice: 'BCC、FCC 与 HCP 点阵，独立切换阵点、八面体/四面体间隙与密排面方向。',
  dislocation: '两条位错交割，拖动进度观察台阶属于扭折还是割阶及其滑移阻力。',
  ternary: '三元共晶与三元匀晶相图，同步对照立体模型、等温截面、垂直截面与液相面投影。',
  ttt: '共析钢等温转变（TTT）与连续冷却转变（CCT）图，观察保温与冷速对室温组织的影响。',
};

// 六方点阵：g = h·a1* + k·a2*，两基矢夹 60°。
function at(h, k) {
  const x = h + k * 0.5;
  const y = k * Math.sqrt(3) / 2;
  return [-y * G, -x * G];
}

function hkil(h, k) {
  const show = (n) => (n < 0 ? `${-n}${BAR}` : String(n));
  return `(${[h, k, -(h + k), 0].map(show).join(' ')})`;
}

// 前六个在第一圈，第八个模块落到第二圈的 (1 1 2̄ 0)。
const RING = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1], [1, 1]];

export function spots(modules) {
  const [first, ...rest] = modules;
  return [
    { mod: first, hk: [0, 0], xy: [0, 0], index: '(0 0 0 0)' },
    ...rest.map((mod, i) => {
      const [h, k] = RING[i];
      return { mod, hk: [h, k], xy: at(h, k), index: hkil(h, k) };
    }),
  ];
}

const ARROW = '<svg class="row-arrow" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h15m-5-5 5 5-5 5"/></svg>';

export function launchView(modules) {
  const list = spots(modules);
  const el = document.createElement('section');
  el.className = 'launch';
  el.setAttribute('aria-labelledby', 'launch-title');
  el.innerHTML = `
    <canvas class="launch-canvas" aria-hidden="true"></canvas>
    <div class="launch-hero">
      <h1 id="launch-title" class="launch-title"><span>格</span><span>物</span></h1>
      <p class="launch-sub">材料科学基础图解</p>
    </div>
    <div class="launch-stage">
      <div class="launch-pick">
        <p class="pick-id"></p>
        <p class="pick-name"></p>
        <a class="launch-cta" href="#crystal"></a>
      </div>
    </div>
    <nav class="launch-index" aria-label="模块目录">
      <ol>${list.map((s, i) => `<li style="--i:${i}"><a class="spot" href="#${s.mod.hash}" data-hash="${s.mod.hash}" style="--heat:var(--h${i + 1})">
        ${markSvg(s.mod.hash, 'glyph row-mark')}
        <span class="row-id">${IDENTITY[s.mod.hash]?.name || ''}</span>
        <span class="row-name">${s.mod.name}</span>${ARROW}</a></li>`).join('')}</ol>
    </nav>`;

  const cta = el.querySelector('.launch-cta');
  const rows = [...el.querySelectorAll('.spot')];
  const pickBox = el.querySelector('.launch-pick');
  const stage = el.querySelector('.launch-stage');
  const canvas = el.querySelector('.launch-canvas');
  const still = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  let geom = null;
  let palette = null;

  const view = cloud(canvas, {
    still,
    // 形态落在中间那一栏上方净空区，精确避开底部的名字与进入按钮，按 ResizeObserver 缓存免除逐帧回流。
    center() {
      if (!geom) {
        const a = el.getBoundingClientRect();
        const b = stage.getBoundingClientRect();
        const p = pickBox.getBoundingClientRect();
        const skyBottom = p.height > 0 ? p.top - b.top : b.height - pickBox.offsetHeight;
        const skyTop = Math.min(32, Math.max(b.width < 500 ? 12 : 0, skyBottom * 0.06));
        const room = Math.max(0, skyBottom - skyTop);
        const next = {
          x: b.left - a.left + b.width / 2,
          y: b.top - a.top + skyTop + room / 2,
          r: Math.min(b.width * 0.36, room * (b.width < 500 ? 0.35 : 0.37)),
        };
        if (b.width > 0 && b.height > 0) geom = next;
        else return next;
      }
      return geom;
    },
    colors() {
      if (!palette) {
        const cs = getComputedStyle(el);
        const ink = cs.getPropertyValue('--ink').trim();
        const heat = cs.getPropertyValue('--heat').trim();
        if (el.isConnected && ink && heat && !heat.startsWith('var(')) {
          palette = [ink, heat];
        } else {
          return [ink || '#888888', (!heat || heat.startsWith('var(')) ? '#888888' : heat];
        }
      }
      return palette;
    },
  });
  let current = '';
  let touched = false;

  const pick = (hash) => {
    const i = Math.max(0, list.findIndex((x) => x.mod.hash === hash));
    const s = list[i];
    if (s.mod.hash === current) return;
    current = s.mod.hash;
    for (const a of rows) a.classList.toggle('on', a.dataset.hash === current);
    el.style.setProperty('--heat', `var(--h${i + 1})`);
    palette = null;
    geom = null;
    pickBox.classList.remove('swap');
    void pickBox.offsetWidth;
    pickBox.classList.add('swap');
    const idInfo = IDENTITY[current];
    const pickId = el.querySelector('.pick-id');
    pickId.textContent = idInfo?.name || '';
    if (idInfo?.term) pickId.title = `取自${idInfo.term}`;
    else pickId.removeAttribute('title');
    el.querySelector('.pick-name').textContent = s.mod.name;
    cta.href = `#${current}`;
    cta.textContent = `进入${s.mod.name}`;
    view.morph(current);
  };
  const choose = (hash) => {
    touched = true;
    pick(hash);
  };
  rows.forEach((a, i) => {
    a.addEventListener('pointerenter', () => choose(a.dataset.hash));
    a.addEventListener('focus', () => choose(a.dataset.hash));
    a.addEventListener('keydown', (e) => {
      const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
      if (!step) return;
      e.preventDefault();
      e.stopPropagation();
      rows[(i + step + rows.length) % rows.length].focus();
    });
  });
  // 指针左右上下带着形态偏一点，移出视场平缓归位。
  el.addEventListener('pointermove', (e) => {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      view.tilt((e.clientX - r.left) / r.width - 0.5, (e.clientY - r.top) / r.height - 0.5);
    }
  });
  el.addEventListener('pointerleave', () => view.tilt(0, 0));
  el.addEventListener('pointercancel', () => view.tilt(0, 0));

  // 没人动的时候自己一个个轮过去；一碰就停。页面被换走也停。
  let seen = false;
  let waits = 0;
  const cleanup = () => {
    clearInterval(tour);
    offTheme();
    ro?.disconnect();
  };
  const offTheme = onTheme(() => {
    if (el.isConnected) {
      seen = true;
      palette = null;
      view.redraw();
    } else if (seen) cleanup();
  });
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => {
    if (el.isConnected) {
      seen = true;
      geom = null;
      view.redraw();
    } else if (seen) cleanup();
  }) : null;
  ro?.observe(el);
  ro?.observe(stage);
  ro?.observe(pickBox);
  const tour = setInterval(() => {
    if (el.isConnected) seen = true;
    else waits += 1;
    if ((seen && !el.isConnected) || (!seen && waits > 3)) { cleanup(); return; }
    if (touched || !seen || still()) return;
    pick(list[(list.findIndex((x) => x.mod.hash === current) + 1) % list.length].mod.hash);
  }, 4200);
  pick(list[0].mod.hash);
  return el;
}
