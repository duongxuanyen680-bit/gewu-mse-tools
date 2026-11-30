import { initTheme, toggleTheme, themeNow, onTheme } from './theme.js';
import { BRAND_NAME, compositeStage, downloadCanvas, svgToCanvas } from './export.js';
import { IDENTITY, drawable, markSvg } from './marks.js';
import { launchView } from './launch.js';

export const MODULES = [
  { hash: 'crystal', name: '晶面与晶向', load: () => import('./modules/crystal.js') },
  { hash: 'stereo', name: '极射投影', load: () => import('./modules/stereo.js') },
  { hash: 'fe-c', name: '铁碳相图', load: () => import('./modules/fec.js') },
  { hash: 'structures', name: '典型结构', load: () => import('./modules/structures.js') },
  { hash: 'lattice', name: '点阵与间隙', load: () => import('./modules/lattice.js') },
  { hash: 'dislocation', name: '位错交割', load: () => import('./modules/dislocation.js') },
  { hash: 'ternary', name: '三元相图', load: () => import('./modules/ternary.js') },
  { hash: 'ttt', name: '奥氏体转变', load: () => import('./modules/ttt.js') },
];

// 不算教学模块：导航末尾多一项，启动页目录不收。
const NAV = [...MODULES, { hash: 'changelog', name: '更新日志', load: () => import('./modules/changelog.js') }];

export function moduleTitle(name) {
  return `${name} · 材科基教学网站`;
}

export function markNav(nav, hash) {
  for (const a of nav.querySelectorAll('a')) {
    a.setAttribute('aria-current', a.dataset.hash === hash ? 'page' : 'false');
  }
}

export const brandLink = `<a class="brand" href="#"><span class="mark">${markSvg('site', 'glyph', 'lg')}</span><span class="brand-name">${BRAND_NAME}</span><span class="brand-note">材料科学基础图解</span></a>`;

const app = document.querySelector('#app');
if (app) boot(app);

function boot(app) {
app.innerHTML = `
  <header class="topbar">
    ${brandLink}
    <div class="topbar-actions">
      <button class="theme-toggle" id="theme" type="button" aria-label="切换明暗"><svg id="themeIcon" class="theme-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"></svg></button>
      <button class="export-btn" id="export" type="button">导出 PNG</button>
    </div>
  </header>
  <div class="launch-host" id="launch"></div>
  <div class="workspace">
    <div class="rail"><nav class="nav" id="nav" aria-label="功能模块"></nav></div>
    <aside class="sidebar" id="side"></aside>
    <main class="stage" id="stage"></main>
  </div>
  <footer class="foot"><a class="hop" id="hopPrev"></a><a class="hop" id="hopNext"></a></footer>
  <div class="toast" id="toast" role="status" aria-live="polite"></div>
`;

const nav = document.querySelector('#nav');
for (const mod of NAV) {
  const a = document.createElement('a');
  a.href = `#${mod.hash}`;
  a.innerHTML = `${markSvg(mod.hash)}<span>${mod.name}</span>`;
  a.dataset.hash = mod.hash;
  nav.appendChild(a);
}

// 导航边上一根回火色条，换模块时亮的那一段滑到新页签。
const ink = document.createElement('span');
ink.className = 'nav-ink';
nav.appendChild(ink);
// 墨线是整根回火色条的亮版，用 clip-path 只露出当前页签那一段；竖轨看上下，窄屏横排看左右。
function moveInk() {
  const a = nav.querySelector('[aria-current="page"]');
  const edge = a
    ? { a: a.offsetTop, b: nav.offsetHeight - a.offsetTop - a.offsetHeight, l: a.offsetLeft, r: nav.offsetWidth - a.offsetLeft - a.offsetWidth }
    : { a: 0, b: nav.offsetHeight, l: 0, r: nav.offsetWidth };
  for (const [k, v] of Object.entries(edge)) ink.style.setProperty(`--${k}`, `${v}px`);
}
new ResizeObserver(moveInk).observe(nav);

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// 重放一段 CSS 动画：摘掉类名、强制回流、再挂上；ms 之后摘掉，免得模块重画侧栏时又播一遍。
function replay(el, cls, ms) {
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
  clearTimeout(el[`_${cls}`]);
  el[`_${cls}`] = setTimeout(() => el.classList.remove(cls), ms);
}

const MOON = '<path d="M19.5 14.6A7.8 7.8 0 1 1 9.4 4.5a6.2 6.2 0 0 0 10.1 10.1z"/>';
const SUN = '<circle cx="12" cy="12" r="4"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/>';

function paintThemeIcon() {
  const icon = document.querySelector('#themeIcon');
  const button = document.querySelector('#theme');
  if (!icon || !button) return;
  const dark = themeNow() === 'dark';
  icon.dataset.icon = dark ? 'sun' : 'moon';
  icon.innerHTML = dark ? SUN : MOON;
  button.setAttribute('aria-pressed', String(dark));
  button.title = dark ? '换成明场' : '换成暗场';
}

const toastEl = document.querySelector('#toast');
let toastTimer = 0;
function toast(text, tone = 'ok') {
  toastEl.textContent = text;
  toastEl.dataset.tone = tone;
  toastEl.setAttribute('data-show', '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.removeAttribute('data-show'), tone === 'bad' ? 4200 : 2400);
}

initTheme();
paintThemeIcon();
onTheme(paintThemeIcon);
// 明暗从按钮处一圈铺开。不支持视图过渡或用户要求少动效时直接换。
document.querySelector('#theme').addEventListener('click', (e) => {
  const root = document.documentElement;
  if (!document.startViewTransition || still()) return toggleTheme();
  const r = e.currentTarget.getBoundingClientRect();
  root.style.setProperty('--vt-x', `${r.left + r.width / 2}px`);
  root.style.setProperty('--vt-y', `${r.top + r.height / 2}px`);
  root.dataset.vt = 'theme';
  document.startViewTransition(toggleTheme).finished.finally(() => { delete root.dataset.vt; });
});

let current = null;
let token = 0;
let activeHash = 'crystal';

const topbar = document.querySelector('.topbar');
const hops = [document.querySelector('#hopPrev'), document.querySelector('#hopNext')];
function paintHops(hash) {
  const i = NAV.findIndex((m) => m.hash === hash);
  hops.forEach((a, k) => {
    const m = NAV[(i + (k ? 1 : -1) + NAV.length) % NAV.length];
    a.href = `#${m.hash}`;
    a.innerHTML = k
      ? `<span>${m.name}</span><kbd class="kbd-hint">→</kbd>`
      : `<kbd class="kbd-hint">←</kbd><span>${m.name}</span>`;
  });
}

function known(hash) {
  return NAV.some((m) => m.hash === hash);
}

// 没有 hash 就是启动页；认不出的 hash 照旧落到晶面与晶向。
function readHash() {
  const hash = location.hash.replace(/^#/, '');
  if (!hash) return '';
  if (!known(hash)) {
    if (location.hash !== '#crystal') location.replace('#crystal');
    return 'crystal';
  }
  return hash;
}

const stage = document.querySelector('#stage');
const side = document.querySelector('#side');
const exportBtn = document.querySelector('#export');

// 让“正在载入”先画出来，再做同步的重活（三元相图的建模要几百毫秒）。
const nextPaint = () => new Promise((resolve) => {
  requestAnimationFrame(() => setTimeout(resolve, 0));
  setTimeout(resolve, 80);
});

const launchHost = document.querySelector('#launch');

function showLaunch() {
  ++token;
  if (current) {
    current.destroy();
    current = null;
  }
  stage.replaceChildren();
  side.replaceChildren();
  document.title = '材科基教学网站';
  document.documentElement.dataset.view = 'launch';
  delete document.documentElement.dataset.module;
  markNav(nav, '');
  moveInk();
  activeHash = '';
  exportBtn.disabled = true;
  if (window.scrollY > 0) window.scrollTo(0, 0);
  launchHost.replaceChildren(launchView(MODULES));
}

async function show(hash) {
  if (!hash) return showLaunch();
  const my = ++token;
  const mod = NAV.find((m) => m.hash === hash);
  delete document.documentElement.dataset.view;
  launchHost.replaceChildren();
  // 往后翻内容从右边进，往前翻从左边进。
  const from = NAV.findIndex((m) => m.hash === activeHash);
  document.documentElement.style.setProperty('--dir', from > NAV.indexOf(mod) ? -1 : 1);
  activeHash = hash;
  document.title = moduleTitle(mod.name);
  document.documentElement.dataset.module = hash;
  markNav(nav, hash);
  moveInk();
  paintHops(hash);
  replay(topbar, 'swap', 800);
  nav.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  if (current) {
    current.destroy();
    current = null;
  }
  stage.replaceChildren();
  side.replaceChildren();
  side.scrollTop = 0;
  if (window.scrollY > 0) window.scrollTo(0, 0);
  stage.dataset.loading = `正在载入${mod.name}…`;
  stage.setAttribute('aria-busy', 'true');
  exportBtn.disabled = true;
  try {
    const loaded = await mod.load();
    if (my !== token) return;
    await nextPaint();
    if (my !== token) return;
    current = await loaded.mount(stage, side, { themeNow });
    brandSidebar(mod);
    [...side.children].forEach((el, i) => el.style.setProperty('--i', Math.min(i, 8)));
    replay(side, 'enter', 1100);
    replay(stage, 'enter', 1100);
  } catch (err) {
    if (my !== token) return;
    console.error(err);
    side.replaceChildren();
    stage.replaceChildren(errorPanel(mod, err));
  } finally {
    if (my === token) {
      stage.removeAttribute('aria-busy');
      exportBtn.disabled = !current?.capture;
    }
  }
}

// 侧栏标题：模块自己的名字和标志在上，课本里的说法作 h2 留在下面。
function brandSidebar(mod) {
  const h2 = side.querySelector('h2');
  const id = IDENTITY[mod.hash];
  if (!h2 || !id) return;
  const head = document.createElement('div');
  head.className = 'module-id';
  head.innerHTML = `${drawable(markSvg(mod.hash, 'glyph big', 'lg'))}<div><p class="module-name" title="取自${id.term}">${[...id.name].map((c, i) => `<span style="--i:${i}">${c}</span>`).join('')}</p></div>`;
  h2.replaceWith(head);
  head.lastElementChild.append(h2);
}

function errorPanel(mod, err) {
  const box = document.createElement('div');
  box.className = 'stage-error';
  box.setAttribute('role', 'alert');
  box.innerHTML = `<strong>${mod.name}加载失败</strong><p>模块未能载入。请检查网络后重试，或刷新页面。</p><code></code><button type="button" class="choice">重试</button>`;
  box.querySelector('code').textContent = String(err?.message || err);
  box.querySelector('button').addEventListener('click', () => show(mod.hash));
  return box;
}

exportBtn.addEventListener('click', async () => {
  if (!current?.capture) return;
  try {
    const source = await current.capture();
    const raw = source instanceof SVGElement ? await svgToCanvas(source, 2) : source;
    const canvas = compositeStage(raw, stage);
    toast(`已导出 ${downloadCanvas(canvas, activeHash)}`);
  } catch (err) {
    toast(`导出失败：${err.message}`, 'bad');
  }
});

// 读数一变，读数框上沿闪过一道光。进场动画期间不算。
new MutationObserver((list) => {
  if (side.classList.contains('enter')) return;
  for (const m of list) {
    const box = (m.target.nodeType === 1 ? m.target : m.target.parentElement)?.closest('.readout')
      || [...m.addedNodes].find((n) => n.nodeType === 1 && n.matches('.readout'));
    if (box && !box.classList.contains('tick')) replay(box, 'tick', 520);
  }
}).observe(side, { subtree: true, childList: true, characterData: true });

window.addEventListener('hashchange', () => { show(readHash()); });
window.addEventListener('keydown', (e) => {
  // 焦点在侧栏或画面里的按钮上时，方向键不切模块，免得一按就丢掉当前设定。
  if (!activeHash) return;
  if (e.target !== document.body && !nav.contains(e.target)) return;
  if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  const i = NAV.findIndex((m) => m.hash === activeHash);
  const dir = e.key === 'ArrowRight' ? 1 : -1;
  const next = i < 0
    ? NAV.at(dir > 0 ? 0 : -1)
    : NAV[(i + dir + NAV.length) % NAV.length];
  e.preventDefault();
  const fromNav = nav.contains(e.target);
  location.hash = next.hash;
  if (fromNav) nav.querySelector(`a[data-hash="${next.hash}"]`)?.focus();
});

show(readHash());
}
