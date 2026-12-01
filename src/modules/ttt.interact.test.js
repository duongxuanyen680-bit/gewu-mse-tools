// 在真浏览器里操作奥氏体转变模块：读数必须跟 core/ttt.js 的结论一致。截图对照不覆盖这个模块，这里按语义查。
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startApp } from '../../qa/shell-lib.mjs';
import { cool, criticalRates, hold, MS } from '../core/ttt.js';
import { TTT_PRESETS } from './ttt.js';

const PORT = 5197;
let app;
let page;

const text = (sel) => page.$eval(sel, (el) => el.textContent.replace(/\s+/g, ' ').trim());
const pressed = (sel) => page.$$eval(sel, (els) => els.filter((el) => el.getAttribute('aria-pressed') === 'true').map((el) => el.textContent.trim()));

beforeAll(async () => {
  app = await startApp({ port: PORT });
  page = await app.browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(`${app.base}`, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => localStorage.setItem('lattice-bench-theme', 'light'));
  await page.goto(`${app.base}#ttt`, { waitUntil: 'networkidle' });
  await page.waitForSelector('svg.stage-svg [class="ttt-knob-hit"]');
}, 40000);

afterAll(async () => {
  await app?.close();
});

describe('奥氏体转变：真浏览器操作', () => {
  it('等温预设：读数的产物和室温组织跟 core 一致，预设按钮亮起', async () => {
    for (const [name, T, t] of TTT_PRESETS) {
      await page.click(`#ttt-presets button[data-t="${T}"][data-s="${t}"]`);
      const res = hold(T, t);
      expect(await pressed('#ttt-presets button')).toEqual([name]);
      expect(await text('#hold-t-out')).toBe(`${T}°C`);
      const stats = await text('#stats');
      if (res.kin) expect(stats).toContain(res.product.name);
      else expect(stats).toContain('马氏体');
      const bars = await text('#bars');
      for (const [part] of res.parts) expect(bars).toContain(part);
    }
  });

  it('切到 CCT：控件互换，冷速预设的区间跟临界冷速一致', async () => {
    await page.click('#mode button[data-mode="cct"]');
    expect(await page.$eval('#ttt-ctl', (el) => el.hidden)).toBe(true);
    expect(await page.$eval('#cct-ctl', (el) => el.hidden)).toBe(false);
    expect(await text('#ttt-plate-title')).toContain('CCT');
    const crit = criticalRates();
    for (const rate of [0.05, 600]) {
      await page.click(`#presets button[data-rate="${rate}"]`);
      const run = cool(rate);
      const stats = await text('#stats');
      if (rate > crit.upper) expect(stats).toContain('完全淬火');
      if (rate < crit.lower) expect(stats).toContain('珠光体型');
      const bars = await text('#bars');
      for (const [part] of run.parts) expect(bars).toContain(part);
    }
  });

  it('参考冷速开关和复位', async () => {
    const refs = () => page.$$eval('svg.stage-svg .ttt-ref-hit', (els) => els.length);
    expect(await refs()).toBeGreaterThan(0);
    await page.click('#ttt-ref');
    expect(await refs()).toBe(0);
    await page.click('#ttt-reset');
    expect(await refs()).toBeGreaterThan(0);
    expect(await text('#rate-out')).toContain('40');
    await page.click('#mode button[data-mode="ttt"]');
    await page.click('#ttt-reset');
    expect(await text('#hold-t-out')).toBe('600°C');
    expect(await text('#stats')).toContain(hold(600, 3).product.name);
  });

  it('等温温度拖到 Ms 以下，读数改讲马氏体非扩散转变', async () => {
    await page.$eval('#hold-t', (el, v) => { el.value = String(v); el.dispatchEvent(new Event('input', { bubbles: true })); }, MS - 30);
    expect(await text('#stats')).toContain('马氏体非扩散型转变');
  });
});
