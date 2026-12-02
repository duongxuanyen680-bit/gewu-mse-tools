import { createServer } from 'vite';
import { chromium } from 'playwright';
import pixelmatch from 'pixelmatch';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CHROME, chromeArgs } from '../shell-lib.mjs';

const require = createRequire(import.meta.url);
const { PNG } = require('pngjs');

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const outDir = path.join(root, 'qa/verify-out');
const baselineDir = path.join(root, 'qa/verify-baseline');
const proofDir = path.join(outDir, 'proof');
const serverFile = path.join(outDir, 'server.json');
const PORT = 5260;
const BASE = `http://127.0.0.1:${PORT}/`;
const VIEW = { width: 1280, height: 800 };

// 比例是 1280×800 整张图里的差异像素。pixelmatch 的 0.1 是单像素色差，下面是整图比例。
// crystal、stereo、structures、lattice、dislocation 走 WebGL。swiftshader 边缘可能有零星噪声。0.003 约 3000 像素。一块材质改色是几万像素，过不了。
// fe-c 是 SVG。字体和过渡冻结后应接近 0。0.001 约 1000 像素，只留给栅格抖动。
// ternary 的立体图用 0.003。等温截面、垂直截面、投影是 SVG，用 0.001。
const MODULE_LIMIT = {
  crystal: 0.003,
  stereo: 0.003,
  'fe-c': 0.001,
  structures: 0.003,
  lattice: 0.003,
  dislocation: 0.003,
  // 奥氏体转变是 SVG，跟铁碳一样按 0.001。
  ttt: 0.001,
};
const BLANK_FLOOR = 0.008;
const MODULES = ['crystal', 'stereo', 'fe-c', 'structures', 'lattice', 'dislocation', 'ternary', 'ttt', 'shell'];

const HELP = `npm run verify
  比较 qa/verify-baseline/，不写基准。
npm run verify -- --update
  只在 src 干净时重写基准。
npm run verify -- --only <模块>
  模块：${MODULES.join('、')}
node qa/verify/verify.mjs --serve
  独占 ${PORT}，直到收到 SIGINT 或 SIGTERM。
node qa/verify/verify.mjs --doctor
node qa/verify/verify.mjs --drive crystal`;

let server = null;
let browser = null;
let browserServer = null;
let shutting = false;
let serveMode = false;

function chromePid() {
  try {
    return browserServer?.process()?.pid ?? null;
  } catch {
    return null;
  }
}

function thresholdOf(shot) {
  if (shot.module === 'ternary') return shot.surface === 'svg' ? 0.001 : 0.003;
  return MODULE_LIMIT[shot.module];
}

function parseArgs(argv) {
  const args = { update: false, only: null, serve: false, doctor: false, drive: null, help: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--update') args.update = true;
    else if (arg === '--serve') args.serve = true;
    else if (arg === '--doctor') args.doctor = true;
    else if (arg === '--help' || arg === '-h') args.help = true;
    else if (arg === '--only') {
      args.only = argv[i + 1];
      i += 1;
      if (!args.only) throw new Error('--only 需要模块名');
    } else if (arg.startsWith('--only=')) {
      args.only = arg.slice('--only='.length);
      if (!args.only) throw new Error('--only 需要模块名');
    }
    else if (arg === '--drive') {
      args.drive = argv[i + 1];
      i += 1;
      if (!args.drive) throw new Error('--drive 需要模块名');
    } else throw new Error(`不认识的参数 ${arg}`);
  }
  const modes = [args.serve, args.doctor, Boolean(args.drive)].filter(Boolean).length;
  if (modes > 1) throw new Error('--serve、--doctor、--drive 只能选一个');
  if (args.update && modes) throw new Error('--update 不能和 --serve、--doctor、--drive 一起用');
  return args;
}

function solid(width, height, rgb) {
  const png = new PNG({ width, height });
  for (let i = 0; i < width * height; i += 1) {
    png.data[i * 4] = rgb[0];
    png.data[i * 4 + 1] = rgb[1];
    png.data[i * 4 + 2] = rgb[2];
    png.data[i * 4 + 3] = 255;
  }
  return png;
}

function mismatch(a, b) {
  if (a.width !== b.width || a.height !== b.height) {
    return { ratio: 1, mismatched: a.width * a.height, diff: null, reason: `尺寸 ${a.width}×${a.height} 对 ${b.width}×${b.height}` };
  }
  const diff = new PNG({ width: a.width, height: a.height });
  const mismatched = pixelmatch(a.data, b.data, diff.data, a.width, a.height, {
    threshold: 0.1,
    includeAA: false,
    checkerboard: false,
  });
  return { ratio: mismatched / (a.width * a.height), mismatched, diff, reason: null };
}

function assertComparator() {
  const color = [220, 238, 246];
  const same = mismatch(solid(8, 8, color), solid(8, 8, color));
  const recolor = mismatch(solid(8, 8, color), solid(8, 8, [255, 0, 255]));
  const one = solid(20, 20, [10, 10, 10]);
  const two = solid(20, 20, [10, 10, 10]);
  two.data[0] = 255;
  two.data[1] = 0;
  two.data[2] = 0;
  const single = mismatch(one, two);
  if (same.mismatched !== 0) throw new Error(`相同图被看成 ${same.mismatched} 像素不同`);
  if (recolor.ratio < 0.99) throw new Error(`改色图的差异比例只有 ${recolor.ratio}`);
  if (single.mismatched !== 1) throw new Error(`单像素改动被看成 ${single.mismatched} 像素`);
}

function fmtRatio(value) {
  if (value == null || Number.isNaN(value)) return '-';
  return Number(value).toFixed(6);
}

function rel(file) {
  return path.relative(root, file);
}

function gitText(args) {
  const run = spawnSync('git', args, { cwd: root, encoding: 'utf8' });
  if (run.status !== 0) return '';
  return run.stdout.trim();
}

function contentRatio(png, box) {
  if (!box) return 0;
  const x0 = Math.max(0, Math.floor(box.x));
  const y0 = Math.max(0, Math.floor(box.y));
  const x1 = Math.min(png.width, Math.ceil(box.x + box.width));
  const y1 = Math.min(png.height, Math.ceil(box.y + box.height));
  const width = x1 - x0;
  const height = y1 - y0;
  if (width < 20 || height < 20) return 0;
  const at = (x, y) => {
    const offset = (y * png.width + x) * 4;
    return [png.data[offset], png.data[offset + 1], png.data[offset + 2]];
  };
  const bg = at(x0 + 1, y0 + 1);
  let diff = 0;
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      const [r, g, b] = at(x, y);
      if (Math.abs(r - bg[0]) + Math.abs(g - bg[1]) + Math.abs(b - bg[2]) > 30) diff += 1;
    }
  }
  return diff / (width * height);
}

function stageSelector(shot) {
  if (shot.surface === 'svg') return '#stage svg.stage-svg';
  return '#stage canvas.view-canvas';
}

async function startServer() {
  const created = await createServer({
    root,
    server: { host: '127.0.0.1', port: PORT, strictPort: true },
    logLevel: 'error',
  });
  try {
    await created.listen();
  } catch (err) {
    await created.close().catch(() => {});
    throw new Error(`端口 ${PORT} 无法独占（${err.message}）。本脚本不结束别人的进程。`);
  }
  return created;
}

async function shutdown(code) {
  if (shutting) return;
  shutting = true;
  const pid = chromePid();
  try {
    await Promise.race([
      (async () => {
        if (browser) await browser.close().catch(() => {});
        if (browserServer) await browserServer.close().catch(() => {});
        if (server) await server.close().catch(() => {});
      })(),
      new Promise((resolve) => setTimeout(resolve, 8000)),
    ]);
  } finally {
    if (pid) {
      try {
        process.kill(pid, 0);
        // Playwright 用 detached 启动，这个 pid 是自己的进程组，不会波及别的 Chrome。
        process.kill(-pid, 'SIGKILL');
      } catch {
        // 已经退出。
      }
    }
    browser = null;
    browserServer = null;
    server = null;
    if (serveMode) {
      try { unlinkSync(serverFile); } catch { /* 没有 pid 文件 */ }
    }
    shutting = false;
    if (code) process.exit(code);
  }
}

async function launchBrowser() {
  // 1.49 的 Browser 没有 process()。launchServer 才带上本次 Chrome 的 pid。
  const launchedServer = await chromium.launchServer({
    executablePath: CHROME,
    headless: true,
    args: chromeArgs(),
  });
  browserServer = launchedServer;
  const launched = await chromium.connect(launchedServer.wsEndpoint());
  const context = await launched.newContext({
    viewport: VIEW,
    deviceScaleFactor: 1,
    locale: 'zh-CN',
    timezoneId: 'Asia/Shanghai',
    reducedMotion: 'reduce',
    colorScheme: 'light',
  });
  await context.route('https://api.github.com/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' })); // star 数会变，基准里不出现
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  page.setDefaultNavigationTimeout(30000);
  await page.addInitScript(() => {
    const fixed = 1761000000000;
    const NativeDate = Date;
    class FrozenDate extends NativeDate {
      constructor(...args) {
        super(...(args.length ? args : [fixed]));
      }
      static now() { return fixed; }
    }
    FrozenDate.parse = NativeDate.parse;
    FrozenDate.UTC = NativeDate.UTC;
    globalThis.Date = FrozenDate;
    let seed = 1;
    Math.random = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const mount = () => {
      if (!document.documentElement || document.getElementById('verify-freeze')) return;
      const style = document.createElement('style');
      style.id = 'verify-freeze';
      style.textContent = '*,*::before,*::after{animation:none !important;transition:none !important;caret-color:transparent !important}';
      document.documentElement.appendChild(style);
    };
    mount();
    document.addEventListener('DOMContentLoaded', mount);
  });
  const errors = [];
  page.on('pageerror', (err) => errors.push(`pageerror ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console ${msg.text()}`);
  });
  page.on('response', (res) => {
    if (res.status() >= 400) errors.push(`http ${res.status()} ${res.url()}`);
  });
  page.on('requestfailed', (req) => {
    const text = req.failure()?.errorText || '';
    if (text.includes('ERR_ABORTED')) return;
    errors.push(`requestfailed ${text} ${req.url()}`);
  });
  return { browser: launched, page, errors };
}

async function openFresh(page, hash, theme) {
  await page.goto(`${BASE}#${hash}`, { waitUntil: 'domcontentloaded' });
  await page.evaluate((value) => localStorage.setItem('lattice-bench-theme', value), theme);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction((expected) => {
    const current = document.querySelector(`#nav a[data-hash="${expected.hash}"]`);
    return document.documentElement.dataset.theme === expected.theme
      && document.documentElement.dataset.module === expected.hash
      && current?.getAttribute('aria-current') === 'page'
      // 改版后模块先显示「正在载入」再挂载，等 #stage 的 aria-busy 撤掉才算模块就绪。
      && !document.querySelector('#stage')?.hasAttribute('aria-busy');
  }, { theme, hash });
}

async function assertChrome(page, shot) {
  const title = (await page.locator(`#nav a[data-hash="${shot.hash}"]`).innerText()).trim();
  if (title !== shot.title) throw new Error(`标题是「${title}」，要「${shot.title}」`);
  const brand = (await page.locator('.brand-name').innerText()).trim();
  if (brand !== '格物') throw new Error('找不到「格物」');
  const stage = page.locator('#stage');
  await stage.waitFor({ state: 'visible' });
  const box = await stage.boundingBox();
  if (!box || box.width < 200 || box.height < 200) throw new Error('主画面太小');
  for (const sel of shot.controls) {
    const loc = page.locator(sel).first();
    if (await loc.count() === 0) throw new Error(`缺少控件 ${sel}`);
    await loc.waitFor({ state: 'visible' });
  }
}

async function park(page) {
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.mouse.move(1, 1);
  await page.evaluate(() => {
    const el = document.activeElement;
    if (el && el !== document.body && el !== document.documentElement) el.blur();
  });
}

async function grab(page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  return page.screenshot({ type: 'png', animations: 'disabled', caret: 'hide' });
}

async function stableShot(page, selector, limit) {
  let previous = null;
  let ratio = 0;
  let last = null;
  for (let i = 0; i < 10; i += 1) {
    const box = await page.locator(selector).boundingBox();
    const buf = await grab(page);
    const png = PNG.sync.read(buf);
    last = { png, buf, box, ratio };
    if (previous) {
      ratio = mismatch(previous, png).ratio;
      last.ratio = ratio;
      if (ratio <= limit) return { ...last, unstable: false };
    }
    previous = png;
    await page.waitForTimeout(120);
  }
  return { ...last, unstable: true };
}

async function setRange(page, selector, value) {
  const loc = page.locator(selector);
  await loc.evaluate((el, next) => {
    const desc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
    desc.set.call(el, String(next));
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }, value);
  const got = Number(await loc.inputValue());
  if (!Number.isFinite(got) || Math.abs(got - Number(value)) > 0.02) {
    throw new Error(`${selector} 停在 ${got}，要 ${value}`);
  }
}

async function drawCrystal(page, { system, kind, text, layer }) {
  if (system) await page.locator(`#system button[data-system="${system}"]`).click();
  if (kind) await page.locator(`#kind button[data-kind="${kind}"]`).click();
  if (text != null) {
    await page.locator('#idx').fill(text);
    await page.locator('#idx').dispatchEvent('input');
    await page.locator('#redraw').click();
    const got = await page.locator('#idx').inputValue();
    if (got !== text) throw new Error(`指数是「${got}」，要「${text}」`);
  }
  if (layer != null) {
    await page.locator('#layer').fill(String(layer));
    await page.locator('#layer').dispatchEvent('input');
    const got = Number(await page.locator('#layer').inputValue());
    if (got !== layer) throw new Error(`层位是 ${got}，要 ${layer}`);
  }
}

async function density(page, label) {
  await page.locator('#density button', { hasText: label }).click();
  await page.waitForFunction((name) => {
    const on = document.querySelector('#density button[aria-pressed="true"]');
    return Boolean(on && on.textContent.includes(name));
  }, label);
}

async function pickStructure(page, kind, id) {
  await page.locator(`#kind button[data-kind="${kind}"]`).click();
  await page.locator(`#list button[data-structure="${id}"]`).click();
  await page.waitForFunction((key) => (
    document.querySelector(`#list button[data-structure="${key}"]`)?.getAttribute('aria-pressed') === 'true'
  ), id);
}

async function pickLattice(page, type) {
  await page.locator(`#lat-kind button[data-lattice="${type}"]`).click();
  await page.waitForFunction((key) => (
    document.querySelector(`#lat-kind button[data-lattice="${key}"]`)?.getAttribute('aria-pressed') === 'true'
  ), type);
}

async function pickPreset(page, id) {
  await page.locator(`#presets button[data-id="${id}"]`).click();
  await page.waitForFunction((key) => (
    document.querySelector(`#presets button[data-id="${key}"]`)?.getAttribute('aria-pressed') === 'true'
  ), id);
}

// 用坐标轴上看得见的 0、6.69、1600、550 反推点击位置，不调用相图内部的坐标函数。
async function clickFec(page, carbon, temp, lever) {
  await page.evaluate(() => window.scrollTo(0, 0));
  const point = await page.locator('#stage svg.stage-svg').evaluate((svg, target) => {
    const texts = [...svg.querySelectorAll('text')];
    const pick = (content) => texts.find((node) => node.textContent === content);
    const zeros = texts.filter((node) => node.textContent === '0');
    zeros.sort((a, b) => Number(b.getAttribute('y')) - Number(a.getAttribute('y')));
    const x0 = Number(zeros[0]?.getAttribute('x'));
    const x1 = Number(pick('6.69')?.getAttribute('x'));
    const yHi = Number(pick('1600')?.getAttribute('y')) - 4;
    const yLo = Number(pick('550')?.getAttribute('y')) - 4;
    if (![x0, x1, yHi, yLo].every(Number.isFinite)) return null;
    const x = x0 + (target.carbon / 6.69) * (x1 - x0);
    const y = yHi + ((1600 - target.temp) / (1600 - 550)) * (yLo - yHi);
    const pt = svg.createSVGPoint();
    pt.x = x;
    pt.y = y;
    const p = pt.matrixTransform(svg.getScreenCTM());
    return { x: p.x, y: p.y };
  }, { carbon, temp });
  if (!point) throw new Error('铁碳坐标轴刻度没有读到');
  await page.mouse.click(point.x, point.y);
  const got = Number(await page.locator('#slider').inputValue());
  if (!(got > 0.25 && got < 0.55)) throw new Error(`铁碳游标停在 ${got}，点击没有落到约 0.40%`);
  if (lever) {
    const zone = await page.locator('#zone').innerText();
    const shown = `${Number(temp).toFixed(0)}°C`;
    if (!zone.includes(shown)) throw new Error(`侧栏没有 ${shown}：${zone.slice(0, 120)}`);
  }
}

async function setTernary(page, { model, view, temp, fixedB }) {
  if (model) {
    await page.locator('#model').selectOption(model);
    if (await page.locator('#model').inputValue() !== model) throw new Error(`模型不是 ${model}`);
  }
  if (view) {
    await page.locator(`#modes button[data-view="${view}"]`).click();
    await page.waitForFunction((name) => (
      document.querySelector(`#modes button[data-view="${name}"]`)?.getAttribute('aria-pressed') === 'true'
    ), view);
  }
  if (temp != null) await setRange(page, '#temp', temp);
  if (fixedB) {
    await page.locator('#fixedb').click();
    const b1 = await page.locator('[data-end="p1"][data-i="1"]').inputValue();
    const b2 = await page.locator('[data-end="p2"][data-i="1"]').inputValue();
    if (b1 !== '10' || b2 !== '10') throw new Error(`截线 B 是 ${b1}、${b2}`);
    const vert = await page.locator('#modes button[data-view="vert"]').getAttribute('aria-pressed');
    if (vert !== 'true') throw new Error('固定 B 之后不在垂直截面');
  }
  if (view === 'iso' && temp != null) {
    const label = await page.locator('#stage svg.stage-svg').evaluate((node) => node.textContent || '');
    const shown = Number(temp).toFixed(2);
    if (!label.includes(`T = ${shown}`)) throw new Error(`等温截面没有 T = ${shown}`);
  }
}

const SHOTS = [
  { id: 'crystal-light', module: 'crystal', hash: 'crystal', theme: 'light', surface: 'webgl', title: '晶面与晶向', controls: ['#idx'] },
  { id: 'crystal-dark', module: 'crystal', hash: 'crystal', theme: 'dark', surface: 'webgl', title: '晶面与晶向', controls: ['#idx'] },
  { id: 'crystal-dir-110', module: 'crystal', hash: 'crystal', theme: 'light', surface: 'webgl', title: '晶面与晶向', controls: ['#idx'], drive: (page) => drawCrystal(page, { kind: 'direction', text: '1 1 0' }) },
  { id: 'crystal-hex-0001', module: 'crystal', hash: 'crystal', theme: 'light', surface: 'webgl', title: '晶面与晶向', controls: ['#idx'], drive: (page) => drawCrystal(page, { system: 'hex', kind: 'plane', text: '0 0 0 1' }) },
  { id: 'crystal-layer-2', module: 'crystal', hash: 'crystal', theme: 'light', surface: 'webgl', title: '晶面与晶向', controls: ['#idx', '#layer'], drive: (page) => drawCrystal(page, { layer: 2 }) },

  { id: 'stereo-light', module: 'stereo', hash: 'stereo', theme: 'light', surface: 'webgl', title: '极射投影', controls: ['#density button'] },
  { id: 'stereo-dark', module: 'stereo', hash: 'stereo', theme: 'dark', surface: 'webgl', title: '极射投影', controls: ['#density button'] },
  { id: 'stereo-sparse', module: 'stereo', hash: 'stereo', theme: 'light', surface: 'webgl', title: '极射投影', controls: ['#density button'], drive: (page) => density(page, '稀疏') },
  { id: 'stereo-dense', module: 'stereo', hash: 'stereo', theme: 'light', surface: 'webgl', title: '极射投影', controls: ['#density button'], drive: (page) => density(page, '密集') },

  { id: 'fec-light', module: 'fe-c', hash: 'fe-c', theme: 'light', surface: 'svg', title: '铁碳相图', controls: ['#slider'] },
  { id: 'fec-dark', module: 'fe-c', hash: 'fe-c', theme: 'dark', surface: 'svg', title: '铁碳相图', controls: ['#slider'] },
  { id: 'fec-w020', module: 'fe-c', hash: 'fe-c', theme: 'light', surface: 'svg', title: '铁碳相图', controls: ['#slider'], drive: (page) => setRange(page, '#slider', 0.2) },
  { id: 'fec-w430', module: 'fe-c', hash: 'fe-c', theme: 'light', surface: 'svg', title: '铁碳相图', controls: ['#slider'], drive: (page) => setRange(page, '#slider', 4.3) },
  { id: 'fec-cool-start', module: 'fe-c', hash: 'fe-c', theme: 'light', surface: 'svg', title: '铁碳相图', controls: ['#slider'], drive: (page) => clickFec(page, 0.4, 1500, true) },
  { id: 'fec-cool-mid', module: 'fe-c', hash: 'fe-c', theme: 'light', surface: 'svg', title: '铁碳相图', controls: ['#slider'], drive: (page) => clickFec(page, 0.4, 760, true) },
  { id: 'fec-cool-end', module: 'fe-c', hash: 'fe-c', theme: 'light', surface: 'svg', title: '铁碳相图', controls: ['#slider'], drive: (page) => clickFec(page, 0.4, 600, true) },

  { id: 'ttt-light', module: 'ttt', hash: 'ttt', theme: 'light', surface: 'svg', title: '奥氏体转变', controls: ['#hold-t'] },
  { id: 'ttt-dark', module: 'ttt', hash: 'ttt', theme: 'dark', surface: 'svg', title: '奥氏体转变', controls: ['#hold-t'] },
  { id: 'ttt-anneal', module: 'ttt', hash: 'ttt', theme: 'light', surface: 'svg', title: '奥氏体转变', controls: ['#hold-t'], drive: (page) => page.click('#ttt-presets button[data-t="680"]') },
  { id: 'ttt-cct', module: 'ttt', hash: 'ttt', theme: 'light', surface: 'svg', title: '奥氏体转变', controls: ['#hold-t'], drive: (page) => page.click('#mode button[data-mode="cct"]') },

  { id: 'structures-light', module: 'structures', hash: 'structures', theme: 'light', surface: 'webgl', title: '典型结构', controls: ['#radius'] },
  { id: 'structures-dark', module: 'structures', hash: 'structures', theme: 'dark', surface: 'webgl', title: '典型结构', controls: ['#radius'] },
  { id: 'structures-radius-065', module: 'structures', hash: 'structures', theme: 'light', surface: 'webgl', title: '典型结构', controls: ['#radius'], drive: (page) => setRange(page, '#radius', 0.65) },
  { id: 'structures-radius-135', module: 'structures', hash: 'structures', theme: 'light', surface: 'webgl', title: '典型结构', controls: ['#radius'], drive: (page) => setRange(page, '#radius', 1.35) },
  { id: 'structures-nacl', module: 'structures', hash: 'structures', theme: 'light', surface: 'webgl', title: '典型结构', controls: ['#radius'], drive: (page) => pickStructure(page, 'ionic', 'nacl') },

  { id: 'lattice-light', module: 'lattice', hash: 'lattice', theme: 'light', surface: 'webgl', title: '点阵与间隙', controls: ['#lat-radius'] },
  { id: 'lattice-dark', module: 'lattice', hash: 'lattice', theme: 'dark', surface: 'webgl', title: '点阵与间隙', controls: ['#lat-radius'] },
  { id: 'lattice-fcc', module: 'lattice', hash: 'lattice', theme: 'light', surface: 'webgl', title: '点阵与间隙', controls: ['#lat-radius'], drive: (page) => pickLattice(page, 'fcc') },
  { id: 'lattice-hcp', module: 'lattice', hash: 'lattice', theme: 'light', surface: 'webgl', title: '点阵与间隙', controls: ['#lat-radius'], drive: (page) => pickLattice(page, 'hcp') },
  { id: 'lattice-radius-026', module: 'lattice', hash: 'lattice', theme: 'light', surface: 'webgl', title: '点阵与间隙', controls: ['#lat-radius'], drive: (page) => setRange(page, '#lat-radius', 0.26) },
  { id: 'lattice-radius-048', module: 'lattice', hash: 'lattice', theme: 'light', surface: 'webgl', title: '点阵与间隙', controls: ['#lat-radius'], drive: (page) => setRange(page, '#lat-radius', 0.48) },

  { id: 'dislocation-light', module: 'dislocation', hash: 'dislocation', theme: 'light', surface: 'webgl', title: '位错交割', controls: ['#prog'] },
  { id: 'dislocation-dark', module: 'dislocation', hash: 'dislocation', theme: 'dark', surface: 'webgl', title: '位错交割', controls: ['#prog'] },
  { id: 'dislocation-progress-0', module: 'dislocation', hash: 'dislocation', theme: 'light', surface: 'webgl', title: '位错交割', controls: ['#prog'], drive: (page) => setRange(page, '#prog', 0) },
  { id: 'dislocation-progress-05', module: 'dislocation', hash: 'dislocation', theme: 'light', surface: 'webgl', title: '位错交割', controls: ['#prog'], drive: (page) => setRange(page, '#prog', 0.5) },
  { id: 'dislocation-d03', module: 'dislocation', hash: 'dislocation', theme: 'light', surface: 'webgl', title: '位错交割', controls: ['#prog'], drive: (page) => pickPreset(page, 'd03') },

  { id: 'ternary-space-light', module: 'ternary', hash: 'ternary', theme: 'light', surface: 'webgl', title: '三元相图', controls: ['#model'] },
  { id: 'ternary-space-dark', module: 'ternary', hash: 'ternary', theme: 'dark', surface: 'webgl', title: '三元相图', controls: ['#model'] },
  { id: 'ternary-space-limited', module: 'ternary', hash: 'ternary', theme: 'light', surface: 'webgl', title: '三元相图', controls: ['#model'], drive: (page) => setTernary(page, { model: 'limited' }) },
  { id: 'ternary-iso-040', module: 'ternary', hash: 'ternary', theme: 'light', surface: 'svg', title: '三元相图', controls: ['#model', '#temp'], drive: (page) => setTernary(page, { view: 'iso', temp: 0.4 }) },
  { id: 'ternary-vert', module: 'ternary', hash: 'ternary', theme: 'light', surface: 'svg', title: '三元相图', controls: ['#model'], drive: (page) => setTernary(page, { view: 'vert' }) },
  { id: 'ternary-vert-b10', module: 'ternary', hash: 'ternary', theme: 'light', surface: 'svg', title: '三元相图', controls: ['#model'], drive: (page) => setTernary(page, { view: 'vert', fixedB: true }) },
  { id: 'ternary-proj', module: 'ternary', hash: 'ternary', theme: 'light', surface: 'svg', title: '三元相图', controls: ['#model'], drive: (page) => setTernary(page, { view: 'proj' }) },
];

async function runShot(page, shot, errors, update) {
  const started = Date.now();
  const limit = thresholdOf(shot);
  const row = {
    id: shot.id,
    module: shot.module,
    status: 'fail',
    threshold: limit,
    mismatchRatio: null,
    stabilityRatio: null,
    blankRatio: null,
    actual: null,
    expected: rel(path.join(baselineDir, `${shot.id}.png`)),
    diff: null,
    reason: null,
    ms: 0,
  };
  errors.length = 0;
  try {
    await openFresh(page, shot.hash, shot.theme);
    await assertChrome(page, shot);
    if (shot.drive) await shot.drive(page);
    // 三元默认是立体，SVG 在切到截面之后才显示。
    const surface = page.locator(stageSelector(shot));
    await surface.waitFor({ state: 'visible' });
    const surfaceBox = await surface.boundingBox();
    if (!surfaceBox || surfaceBox.width < 200 || surfaceBox.height < 200) throw new Error('主画面太小');
    await park(page);
    const stable = await stableShot(page, stageSelector(shot), limit);
    row.stabilityRatio = stable.ratio;
    row.blankRatio = contentRatio(stable.png, stable.box);
    const actualPath = path.join(outDir, 'actual', `${shot.id}.png`);
    await mkdir(path.dirname(actualPath), { recursive: true });
    await writeFile(actualPath, stable.buf);
    row.actual = rel(actualPath);
    if (stable.png.width !== VIEW.width || stable.png.height !== VIEW.height) {
      throw new Error(`截图尺寸 ${stable.png.width}×${stable.png.height}`);
    }
    if (errors.length) throw new Error(errors.join('；'));
    if (row.blankRatio < BLANK_FLOOR) throw new Error(`画布接近空白，非背景像素比例 ${fmtRatio(row.blankRatio)}`);
    if (stable.unstable) throw new Error(`画面不稳定，自比对 ${fmtRatio(stable.ratio)}，阈值 ${fmtRatio(limit)}`);
    const baselinePath = path.join(baselineDir, `${shot.id}.png`);
    const diff = existsSync(baselinePath) ? mismatch(stable.png, PNG.sync.read(await readFile(baselinePath))) : null;
    if (update) {
      // 只重写缺失或超阈值的基准。本来就通过的原样不动，git 里不会多出无关的图。
      if (!diff || diff.reason || diff.ratio > limit) {
        await mkdir(baselineDir, { recursive: true });
        await writeFile(baselinePath, stable.buf);
        row.updated = true;
      }
      row.mismatchRatio = 0;
      row.status = 'pass';
    } else {
      if (!diff) throw new Error(`缺少基准 ${row.expected}`);
      row.mismatchRatio = diff.ratio;
      if (diff.reason) throw new Error(diff.reason);
      if (diff.ratio > limit) {
        const diffPath = path.join(outDir, 'diff', `${shot.id}.png`);
        await mkdir(path.dirname(diffPath), { recursive: true });
        await writeFile(diffPath, PNG.sync.write(diff.diff));
        row.diff = rel(diffPath);
        throw new Error(`差异 ${fmtRatio(diff.ratio)} 超过阈值 ${fmtRatio(limit)}，${diff.mismatched} 像素`);
      }
      row.status = 'pass';
    }
  } catch (err) {
    row.status = 'fail';
    row.reason = err.message;
  }
  row.ms = Date.now() - started;
  // 终端只报失败和重写了的基准，通过的项在 report.md 里。
  if (row.updated) console.log(`updated ${row.expected}`);
  if (row.status !== 'pass') console.log(`FAIL ${row.id} stable=${fmtRatio(row.stabilityRatio)} blank=${fmtRatio(row.blankRatio)} diff=${fmtRatio(row.mismatchRatio)} ${row.reason || ''}`);
  if (row.status !== 'pass' && row.diff) {
    console.log(`  actual ${row.actual}`);
    console.log(`  expected ${row.expected}`);
    console.log(`  diff ${row.diff}`);
  }
  return row;
}

async function runShell(page, errors) {
  const rows = [];
  const started = Date.now();
  const themeRow = {
    id: 'shell-theme', module: 'shell', status: 'fail', threshold: null,
    mismatchRatio: null, stabilityRatio: null, blankRatio: null,
    actual: null, expected: null, diff: null, reason: null, ms: 0,
  };
  errors.length = 0;
  try {
    await openFresh(page, 'crystal', 'light');
    if (await page.evaluate(() => document.documentElement.dataset.theme) !== 'light') throw new Error('初始主题不是亮色');
    await page.locator('#theme').click();
    const dark = await page.evaluate(() => ({
      theme: document.documentElement.dataset.theme,
      saved: localStorage.getItem('lattice-bench-theme'),
      icon: document.querySelector('#themeIcon')?.dataset.icon,
      pressed: document.querySelector('#theme')?.getAttribute('aria-pressed'),
    }));
    if (dark.theme !== 'dark' || dark.saved !== 'dark' || dark.pressed !== 'true' || dark.icon !== 'sun') {
      throw new Error(`切到暗色失败 ${JSON.stringify(dark)}`);
    }
    await page.locator('#theme').click();
    const back = await page.evaluate(() => document.documentElement.dataset.theme);
    if (back !== 'light') throw new Error(`切回亮色失败，停在 ${back}`);
    if (errors.length) throw new Error(errors.join('；'));
    themeRow.status = 'pass';
  } catch (err) {
    themeRow.reason = err.message;
  }
  themeRow.ms = Date.now() - started;
  if (themeRow.status !== 'pass') console.log(`FAIL shell-theme ${themeRow.reason || ''}`);
  rows.push(themeRow);

  const exportStarted = Date.now();
  const exportRow = {
    id: 'shell-export', module: 'shell', status: 'fail', threshold: null,
    mismatchRatio: null, stabilityRatio: null, blankRatio: null,
    actual: null, expected: null, diff: null, reason: null, ms: 0,
  };
  errors.length = 0;
  try {
    await openFresh(page, 'crystal', 'light');
    const downloadDir = path.join(outDir, 'downloads');
    await mkdir(downloadDir, { recursive: true });
    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 20000 }),
      page.locator('#export').click(),
    ]);
    const file = path.join(downloadDir, download.suggestedFilename());
    await download.saveAs(file);
    const size = (await readFile(file)).length;
    exportRow.actual = rel(file);
    if (!download.suggestedFilename().endsWith('.png') || size < 1000) {
      throw new Error(`导出文件异常 ${download.suggestedFilename()} ${size} 字节`);
    }
    if (errors.length) throw new Error(errors.join('；'));
    exportRow.status = 'pass';
    exportRow.reason = `${download.suggestedFilename()} ${size} 字节`;
  } catch (err) {
    exportRow.reason = err.message;
  }
  exportRow.ms = Date.now() - exportStarted;
  if (exportRow.status !== 'pass') console.log(`FAIL shell-export ${exportRow.reason || ''}`);
  rows.push(exportRow);
  return rows;
}

function reportText(info) {
  const lines = [
    '# 回归检查',
    '',
    `模式 ${info.mode}。提交 ${info.head}。耗时 ${(info.ms / 1000).toFixed(1)} 秒。`,
    `共 ${info.total} 项，通过 ${info.passed} 项，失败 ${info.failed} 项。`,
    '',
    '| 项 | 状态 | 阈值 | 差异比例 | 自比对 | 非空白 | 原因 |',
    '| --- | --- | --- | --- | --- | --- | --- |',
  ];
  for (const row of info.rows) {
    const reason = (row.reason || '').replaceAll('|', '/').replaceAll('\n', ' ');
    lines.push(`| ${row.id} | ${row.status} | ${fmtRatio(row.threshold)} | ${fmtRatio(row.mismatchRatio)} | ${fmtRatio(row.stabilityRatio)} | ${fmtRatio(row.blankRatio)} | ${reason} |`);
  }
  const failed = info.rows.filter((row) => row.status !== 'pass');
  if (failed.length) {
    lines.push('', '## 失败路径', '');
    for (const row of failed) {
      lines.push(`- ${row.id}：${row.reason || '失败'}`);
      if (row.actual) lines.push(`  actual ${row.actual}`);
      if (row.expected) lines.push(`  expected ${row.expected}`);
      if (row.diff) lines.push(`  diff ${row.diff}`);
    }
  }
  lines.push('');
  return lines.join('\n');
}

async function writeReport(info) {
  await mkdir(outDir, { recursive: true });
  const text = reportText(info);
  await writeFile(path.join(outDir, 'report.md'), text);
  await writeFile(path.join(outDir, 'report.json'), JSON.stringify(info, null, 2));
  console.log(`共 ${info.total} 项，通过 ${info.passed} 项，失败 ${info.failed} 项，${(info.ms / 1000).toFixed(0)} 秒。整表在 qa/verify-out/report.md`);
}

async function doctor() {
  if (!existsSync(serverFile)) {
    console.error('doctor fail: 没有 qa/verify-out/server.json。不要驱动不是这次 --serve 启动的实例。');
    process.exitCode = 1;
    return false;
  }
  const info = JSON.parse(readFileSync(serverFile, 'utf8'));
  try {
    process.kill(info.pid, 0);
  } catch {
    console.error(`doctor fail: pid ${info.pid} 不在。`);
    process.exitCode = 1;
    return false;
  }
  let cmd = '';
  try {
    cmd = readFileSync(`/proc/${info.pid}/cmdline`, 'utf8');
  } catch {
    cmd = '';
  }
  if (!cmd.includes('verify.mjs')) {
    console.error(`doctor fail: pid ${info.pid} 不是 qa/verify/verify.mjs。`);
    process.exitCode = 1;
    return false;
  }
  let res;
  try {
    res = await fetch(BASE);
  } catch (err) {
    console.error(`doctor fail: ${BASE} 没有响应。${err.message}`);
    process.exitCode = 1;
    return false;
  }
  const text = await res.text();
  if (res.status !== 200 || !text.includes('格物')) {
    console.error(`doctor fail: HTTP ${res.status}`);
    process.exitCode = 1;
    return false;
  }
  console.log(`doctor ok ${BASE} pid ${info.pid}`);
  return true;
}

async function serve() {
  serveMode = true;
  server = await startServer();
  await mkdir(outDir, { recursive: true });
  writeFileSync(serverFile, JSON.stringify({ pid: process.pid, port: PORT, url: BASE }));
  console.log(`ready ${BASE}`);
  console.log(`server pid ${process.pid}`);
  await new Promise((resolve) => {
    const done = () => resolve();
    process.once('SIGINT', done);
    process.once('SIGTERM', done);
  });
  await shutdown();
}

async function driveCrystal() {
  const ok = await doctor();
  if (!ok) return;
  const launched = await launchBrowser();
  browser = launched.browser;
  console.log(`chrome pid ${chromePid() ?? 'n/a'}`);
  const page = launched.page;
  try {
    const shot = SHOTS.find((item) => item.id === 'crystal-light');
    await openFresh(page, 'crystal', 'light');
    await assertChrome(page, shot);
    await park(page);
    const before = await grab(page);
    await drawCrystal(page, { kind: 'direction', text: '1 1 0' });
    await park(page);
    const after = await grab(page);
    await mkdir(proofDir, { recursive: true });
    const beforePath = path.join(proofDir, 'crystal-before.png');
    const afterPath = path.join(proofDir, 'crystal-after.png');
    await writeFile(beforePath, before);
    await writeFile(afterPath, after);
    const diff = mismatch(PNG.sync.read(before), PNG.sync.read(after));
    const value = await page.locator('#idx').inputValue();
    const info = {
      feature: 'crystal',
      action: '对象改成晶向，指数填 1 1 0，点重绘',
      index: value,
      mismatchRatio: diff.ratio,
      before: rel(beforePath),
      after: rel(afterPath),
    };
    await writeFile(path.join(proofDir, 'crystal-drive.json'), `${JSON.stringify(info, null, 2)}\n`);
    if (value !== '1 1 0') throw new Error(`指数是 ${value}`);
    if (diff.ratio < 0.002) throw new Error(`操作前后画面几乎一样，比例 ${diff.ratio}`);
    if (launched.errors.length) throw new Error(launched.errors.join('；'));
    console.log(`drive ok ratio ${fmtRatio(diff.ratio)}`);
    console.log(`proof ${rel(beforePath)}`);
    console.log(`proof ${rel(afterPath)}`);
  } finally {
    await shutdown();
  }
}

async function verify(args) {
  if (args.only && !MODULES.includes(args.only)) {
    throw new Error(`不认识的模块 ${args.only}。可选 ${MODULES.join('、')}`);
  }
  if (args.update) {
    const dirty = gitText(['status', '--porcelain', '--', 'src']);
    if (dirty) {
      throw new Error(`拒绝 --update：src 有改动。\n${dirty}`);
    }
  }
  const mode = args.update ? 'update' : 'compare';
  const head = gitText(['rev-parse', '--short', 'HEAD']) || 'unknown';
  console.log(`mode ${mode} head ${head} port ${PORT}`);
  const shots = SHOTS.filter((shot) => !args.only || shot.module === args.only);
  const started = Date.now();
  const rows = [];
  server = await startServer();
  const launched = await launchBrowser();
  browser = launched.browser;
  console.log(`verify pid ${process.pid} chrome pid ${chromePid() ?? 'n/a'}`);
  try {
    for (const shot of shots) {
      rows.push(await runShot(launched.page, shot, launched.errors, args.update));
    }
    if (!args.only || args.only === 'shell') {
      rows.push(...await runShell(launched.page, launched.errors));
    }
  } finally {
    const failed = rows.filter((row) => row.status !== 'pass').length;
    const info = {
      mode,
      head,
      port: PORT,
      ms: Date.now() - started,
      total: rows.length,
      passed: rows.length - failed,
      failed,
      rows,
    };
    await writeReport(info);
    await shutdown();
    process.exitCode = failed === 0 && rows.length > 0 ? 0 : 1;
  }
}

process.on('SIGINT', () => { shutdown(130); });
process.on('SIGTERM', () => { shutdown(143); });

try {
  assertComparator();
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log(HELP);
  } else if (args.doctor) {
    const ok = await doctor();
    if (!ok) process.exit(process.exitCode || 1);
  } else if (args.serve) {
    await serve();
  } else if (args.drive) {
    if (args.drive !== 'crystal') throw new Error('--drive 目前只跑 crystal。整模块用 npm run verify -- --only <模块>');
    await driveCrystal();
  } else {
    await verify(args);
  }
} catch (err) {
  console.error(err.message || err);
  await shutdown();
  process.exit(1);
}
