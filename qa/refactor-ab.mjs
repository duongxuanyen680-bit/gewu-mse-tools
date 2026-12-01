// 重构前后对照：同一串操作在「基准提交」和当前工作树上各跑一遍，逐步比较 #stage、#side 的完整 HTML，
// 加 --pixels 再比画面像素（三维模块用）。拆函数、搬代码这类不该改变行为的改动，必须逐步完全一致。
//
//   node qa/refactor-ab.mjs <脚本> [--base <提交，缺省 HEAD>] [--pixels]
//   脚本：ternary-temps、launch、stereo、dislocation、crystal、structures、lattice、ternary-space、ternary、fe-c、ttt
//
// 基准提交检出到临时 worktree，跑完删掉。页面里的 Math.random 和 Date 固定，随机出题的模块也可复现。
// 通用脚本（generic）逐个点侧栏按钮，跳过会启动动画的按钮（播放、自转），动画进度跟时间有关，无法逐步比较。
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pixelmatch from 'pixelmatch';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { CHROME, chromeArgs } from './shell-lib.mjs';

const { PNG } = createRequire(import.meta.url)('pngjs');
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const PIXELS = args.includes('--pixels');
const baseRef = args.includes('--base') ? args[args.indexOf('--base') + 1] : 'HEAD';
const mod = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--base');

const generic = (n) => [
  ['load', async () => {}],
  ...Array.from({ length: n }, (_, k) => ['btn' + k, (p) => p.evaluate((k) => {
    const b = [...document.querySelectorAll('#side button, #stage .stage-tools button')].filter((x) => !/^(play|iso-play|iso-replay|spin)$/.test(x.id))[k];
    if (b && !b.disabled) b.click();
  }, k)]),
  ...Array.from({ length: 4 }, (_, k) => ['sel' + k, (p) => p.evaluate((k) => {
    const s = [...document.querySelectorAll('#side select')][k];
    if (s && s.options.length > 1) { s.selectedIndex = (s.selectedIndex + 1) % s.options.length; s.dispatchEvent(new Event('change', { bubbles: true })); }
  }, k)]),
  ['dark', (p) => p.click('#theme')],
  ['narrow', (p) => p.setViewportSize({ width: 390, height: 800 })],
];
const SCRIPTS = {
  // 三元调温度：各模型改组元熔点后看各个画面，换模型再换回来，温度要各自留住，最后恢复默认。
  'ternary-temps': [
    ['load', async () => {}],
    ...['insoluble', 'limited', 'isomorph'].flatMap((id) => [
      ['m-' + id, (p) => p.selectOption('#model', id)],
      ...[['A', 0.8], ['B', 0.95], ['C', 0.75]].map(([key, v]) => [id + key, (p) => p.$eval(`[data-pkey="${key}"]`, (e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, v)]),
      ...['space', 'iso', 'proj', 'vert'].map((view) => [id + view, (p) => p.$eval(`#modes button[data-view="${view}"]`, (e) => e.click())]),
      [id + 'cut', (p) => p.$eval('#modes button[data-view="space"]', (e) => e.click()).then(() => p.$eval('#cut', (e) => e.click()))],
      ...[0.85, 0.5, 0.2].map((T) => [id + 'T' + T, (p) => p.$eval('#temp', (e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, T)]),
      [id + 'uncut', (p) => p.$eval('#cut', (e) => e.click())],
    ]),
    ['back-insoluble', (p) => p.selectOption('#model', 'insoluble')],
    ['back-iso', (p) => p.$eval('#modes button[data-view="iso"]', (e) => e.click())],
    ['reset', (p) => p.$eval('#param-reset', (e) => e.click())],
    ['back-limited', (p) => p.selectOption('#model', 'limited')],
    ['limited-proj', (p) => p.$eval('#modes button[data-view="proj"]', (e) => e.click())],
  ],
  // 启动页：用户要求少动效时每帧是静止的定格，逐像素可比。
  launch: [
    ['load', async () => {}],
    ...Array.from({ length: 8 }, (_, k) => ['row' + k, (p) => p.evaluate((k) => document.querySelectorAll('.launch .spot')[k]?.dispatchEvent(new Event('pointerenter')), k)]),
    ['dark', (p) => p.click('#theme')],
    ['darkRow', (p) => p.evaluate(() => document.querySelectorAll('.launch .spot')[2]?.dispatchEvent(new Event('pointerenter')))],
    ['narrow', (p) => p.setViewportSize({ width: 390, height: 800 })],
  ],
  stereo: generic(60),
  dislocation: generic(60),
  crystal: generic(50),
  structures: generic(40),
  lattice: generic(30),
  'ternary-space': [
    ['load', async () => {}],
    ...['insoluble', 'limited', 'isomorph'].flatMap((id) => [
      ['m-' + id, (p) => p.selectOption('#model', id)],
      [id + 'cut', (p) => p.$eval('#cut', (e) => e.click())],
      ...[0.85, 0.6, 0.35, 0.15].map((T) => [id + 'T' + T, (p) => p.$eval('#temp', (e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, T)]),
      ...[0, 1, 2, 3, 4].map((k) => [id + 'pick' + k, (p) => p.$eval('#space-list', (e, k) => e.querySelectorAll('button')[k]?.click(), k)]),
      [id + 'solo', (p) => p.$eval('#solo', (e) => e.click())],
      [id + 'explode', (p) => p.$eval('#explode', (e) => e.click())],
      [id + 'vcut', (p) => p.$eval('#vcut', (e) => e.click())],
      [id + 'home', (p) => p.$eval('#home', (e) => e.click())],
      [id + 'uncut', (p) => p.$eval('#cut', (e) => { if (e.checked) e.click(); })],
      [id + 'unvcut', (p) => p.$eval('#vcut', (e) => { if (e.checked) e.click(); })],
    ]),
    ['dark', (p) => p.click('#theme')],
    ['darkCut', (p) => p.$eval('#cut', (e) => e.click())],
    ['narrow', (p) => p.setViewportSize({ width: 390, height: 800 })],
  ],
  ternary: [
    ['load', async () => {}],
    ...['insoluble', 'limited', 'isomorph'].flatMap((id) => [
      ['model-' + id, (p) => p.selectOption('#model', id)],
      ...['iso', 'proj'].flatMap((view) => [
        [id + view, (p) => p.$eval('#modes button[data-view="' + view + '"]', (e) => e.click())],
        ...[0.9, 0.7, 0.55, 0.4, 0.25, 0.1].map((T) => [id + view + T, (p) => p.$eval('#temp', (e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, T)]),
        [id + view + 'click', async (p) => { const b = await p.$eval('svg.stage-svg', (s) => { const r = s.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }); await p.mouse.click(b[0] + b[2] * 0.45, b[1] + b[3] * 0.6); }],
      ]),
      [id + 'full', async (p) => { if (await p.$eval('#iso-anim-box', (e) => !e.hidden)) await p.click('#iso-full'); }],
      [id + 'vert', (p) => p.$eval('#modes button[data-view="vert"]', (e) => e.click())],
    ]),
    ['dark', (p) => p.click('#theme')],
    ['darkIso', (p) => p.$eval('#modes button[data-view="iso"]', (e) => e.click())],
    ['darkProj', (p) => p.$eval('#modes button[data-view="proj"]', (e) => e.click())],
    ['narrow', (p) => p.setViewportSize({ width: 390, height: 800 })],
    ['narrowIso', (p) => p.$eval('#modes button[data-view="iso"]', (e) => e.click())],
    // 垂直截面端点不合法（三项之和不是 100）：各画面照常画，只是不画切线。
    ['badEndVert', async (p) => { await p.$eval('#modes button[data-view="vert"]', (e) => e.click()); await p.$eval('input[data-end="p1"][data-i="0"]', (e) => { e.value = 90; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }); }],
    ['badEndProj', (p) => p.$eval('#modes button[data-view="proj"]', (e) => e.click())],
    ['badEndSpace', (p) => p.$eval('#modes button[data-view="space"]', (e) => e.click())],
    ['goodEnd', (p) => p.$eval('input[data-end="p1"][data-i="0"]', (e) => { e.value = 100; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); })],
    ['goodEndVert', (p) => p.$eval('#modes button[data-view="vert"]', (e) => e.click())],
  ],
  'fe-c': [
    ['load', async () => {}],
    ...[0.02, 0.4, 0.77, 1.2, 2.11, 3.5, 4.3, 5.5, 6.69].flatMap((w) => [
      ['w' + w, (p) => p.$eval('#slider', (e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, w)],
      ...[1500, 1200, 900, 727, 600].map((t) => ['w' + w + 't' + t, (p) => p.$eval('#temp', (e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, t)]),
    ]),
    ['structure', (p) => p.click('#mode button[data-mode="structure"]')],
    ['sw1', (p) => p.$eval('#slider', (e) => { e.value = 1.2; e.dispatchEvent(new Event('input', { bubbles: true })); })],
    ['st800', (p) => p.$eval('#temp', (e) => { e.value = 800; e.dispatchEvent(new Event('input', { bubbles: true })); })],
    ['numBad', async (p) => { await p.fill('#w', '9'); }],
    ['numBlur', (p) => p.$eval('#w', (e) => e.blur())],
    ['numOk', async (p) => { await p.fill('#w', '0.45'); }],
    ['click1', async (p) => { const b = await p.$eval('svg.stage-svg', (s) => { const r = s.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }); await p.mouse.click(b[0] + b[2] * 0.3, b[1] + b[3] * 0.35); }],
    ['hover', async (p) => { const b = await p.$eval('svg.stage-svg', (s) => { const r = s.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }); await p.mouse.move(b[0] + b[2] * 0.6, b[1] + b[3] * 0.3); }],
    ['click2', async (p) => { const b = await p.$eval('svg.stage-svg', (s) => { const r = s.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }); await p.mouse.click(b[0] + b[2] * 0.12, b[1] + b[3] * 0.75); }],
    ['phase', (p) => p.click('#mode button[data-mode="phase"]')],
    ['reset', (p) => p.click('#fec-reset')],
    ['dark', (p) => p.click('#theme')],
    ['darkStruct', (p) => p.click('#mode button[data-mode="structure"]')],
    ['narrow', (p) => p.setViewportSize({ width: 390, height: 800 })],
    ['narrowW', (p) => p.$eval('#slider', (e) => { e.value = 3.1; e.dispatchEvent(new Event('input', { bubbles: true })); })],
    ['narrowPhase', (p) => p.click('#mode button[data-mode="phase"]')],
    ...[[0.3, 1450], [0.12, 1500], [0.5, 1400], [0.3, 1200], [0.05, 1530]].flatMap(([w, t]) => [
      ['nw' + w, (p) => p.$eval('#slider', (e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, w)],
      ['nw' + w + 't' + t, (p) => p.$eval('#temp', (e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, t)],
    ]),
    ['nwide', (p) => p.setViewportSize({ width: 1280, height: 800 })],
    ['nwideT', (p) => p.$eval('#temp', (e) => { e.value = 1460; e.dispatchEvent(new Event('input', { bubbles: true })); })],
  ],
  ttt: [
    ['load', async () => {}],
    ['preset0', (p) => p.click('#ttt-presets button:nth-child(1)')],
    ['preset3', (p) => p.click('#ttt-presets button:nth-child(4)')],
    ['holdT', (p) => p.$eval('#hold-t', (e) => { e.value = 350; e.dispatchEvent(new Event('input', { bubbles: true })); })],
    ['holdS', (p) => p.$eval('#hold-s', (e) => { e.value = 3.4; e.dispatchEvent(new Event('input', { bubbles: true })); })],
    ['drag', async (p) => { const b = await p.$eval('svg.stage-svg', (s) => { const r = s.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }); await p.mouse.move(b[0] + b[2] * 0.5, b[1] + b[3] * 0.4); await p.mouse.down(); await p.mouse.move(b[0] + b[2] * 0.6, b[1] + b[3] * 0.55, { steps: 4 }); await p.mouse.up(); }],
    ['cct', (p) => p.click('#mode button[data-mode="cct"]')],
    ['cctp0', (p) => p.click('#presets button:nth-child(1)')],
    ['cctp2', (p) => p.click('#presets button:nth-child(3)')],
    ['rate', (p) => p.$eval('#rate', (e) => { e.value = 1.2; e.dispatchEvent(new Event('input', { bubbles: true })); })],
    ['ref', (p) => p.click('#ttt-ref')],
    ['ref2', (p) => p.click('#ttt-ref')],
    ['cctdrag', async (p) => { const b = await p.$eval('svg.stage-svg', (s) => { const r = s.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }); await p.mouse.click(b[0] + b[2] * 0.3, b[1] + b[3] * 0.5); }],
    ['reset', (p) => p.click('#ttt-reset')],
    ['ttt', (p) => p.click('#mode button[data-mode="ttt"]')],
    ['reset2', (p) => p.click('#ttt-reset')],
    ['dark', (p) => p.click('#theme')],
    ['cctDark', (p) => p.click('#mode button[data-mode="cct"]')],
    ['narrow', (p) => p.setViewportSize({ width: 390, height: 800 })],
    ['narrowTtt', (p) => p.click('#mode button[data-mode="ttt"]')],
  ],
};
const steps = SCRIPTS[mod];
if (!steps) {
  console.error(`不认识的脚本 ${mod}。可选：${Object.keys(SCRIPTS).join('、')}`);
  process.exit(2);
}
const baseRoot = mkdtempSync(path.join(tmpdir(), 'gewu-ab-'));
const git = (...a) => spawnSync('git', a, { cwd: repo, stdio: 'inherit' });
if (git('worktree', 'add', '--detach', baseRoot, baseRef).status !== 0) process.exit(2);
symlinkSync(path.join(repo, 'node_modules'), path.join(baseRoot, 'node_modules'));
const roots = [baseRoot, repo];
const out = [];
const cleanup = () => {
  git('worktree', 'remove', '--force', baseRoot);
  rmSync(baseRoot, { recursive: true, force: true });
};
process.on('uncaughtException', (err) => { console.error(err.message); cleanup(); process.exit(1); });
process.on('unhandledRejection', (err) => { console.error(err?.message || err); cleanup(); process.exit(1); });
const browser = await chromium.launch({ executablePath: CHROME, args: chromeArgs() });
let port = 5401;
for (const root of roots) {
  const server = await createServer({ root, configFile: false, server: { port, strictPort: true, host: '127.0.0.1' }, logLevel: 'error' });
  await server.listen();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  const p = await ctx.newPage();
  await p.addInitScript(() => {
    let seed = 20261201;
    Math.random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const fixed = 1761000000000; const N = Date;
    class D extends N { constructor(...a) { super(...(a.length ? a : [fixed])); } static now() { return fixed; } }
    D.parse = N.parse; D.UTC = N.UTC; globalThis.Date = D;
  });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(`http://127.0.0.1:${port}/`);
  await p.evaluate(() => localStorage.setItem('lattice-bench-theme', 'light'));
  await p.goto(`http://127.0.0.1:${port}/#${mod === 'launch' ? '' : mod.replace(/-(space|temps)$/, '')}`, { waitUntil: 'networkidle' });
  await p.waitForTimeout(800);
  const snaps = [];
  for (const [name, fn] of steps) {
    try {
      await fn(p);
    } catch (err) {
      throw new Error(`第 ${snaps.length + 1} 步「${name}」出错（${root === repo ? '当前' : '基准'}）：${err.message.split('\n')[0]}`);
    }
    await p.waitForTimeout(250);
    const png = PIXELS ? PNG.sync.read(await p.locator(mod === 'launch' ? '#launch' : '#stage').screenshot()) : null;
    snaps.push([name, (await p.evaluate(() => document.querySelector("#stage").outerHTML + "\n" + document.querySelector("#side").outerHTML)).replace(/ tick"/g, "\""), png]);
  }
  if (errs.length) console.log(root, 'pageerrors', errs);
  out.push(snaps);
  await ctx.close(); await server.close(); port += 1;
}
await browser.close();
cleanup();
let bad = 0;
for (let i = 0; i < steps.length; i += 1) {
  const [name, a, pa] = out[0][i]; const b = out[1][i][1]; const pb = out[1][i][2];
  if (PIXELS) {
    const n = pa.width === pb.width && pa.height === pb.height ? pixelmatch(pa.data, pb.data, null, pa.width, pa.height, { threshold: 0.1 }) : -1;
    if (n !== 0) { bad += 1; console.log('PIXELS', name, n); }
  }
  if (a !== b) { bad += 1; let k = 0; while (a[k] === b[k]) k += 1; console.log('DIFF', name, '\n  base:', a.slice(k - 80, k + 120), '\n  cur :', b.slice(k - 80, k + 120)); }
  else console.log('same', name, a.length);
}
console.log(bad ? `${bad} 步不一致` : `${steps.length} 步全部一致`);
process.exit(bad ? 1 : 0);
