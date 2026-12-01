// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { MODULES } from './registry.js';
import { launchView } from './launch.js';
import { COUNT, shape } from './launch-cloud.js';
import { drawable, markSvg } from './marks.js';
import { cssVar, initTheme, toggleTheme } from './theme.js';

const css = readFileSync('src/styles.css', 'utf8');
const heats = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `--h${n}`);

beforeEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset.module;
  document.head.innerHTML = '<meta name="theme-color" content=""><style>' + css + '</style>';
  document.body.innerHTML = '';
  localStorage.setItem('lattice-bench-theme', 'light');
  initTheme();
});

describe('笔画描边标记', () => {
  it('实线笔画带 pathLength，虚线和填充不带，元素个数不变', () => {
    for (const { hash } of MODULES) {
      const src = markSvg(hash, 'glyph', 'lg');
      const host = document.createElement('div');
      host.innerHTML = drawable(src);
      const before = document.createElement('div');
      before.innerHTML = src;
      const els = [...host.querySelectorAll('path, circle, rect')];
      let solid = 0;
      for (const el of els) {
        const cls = el.getAttribute('class') || '';
        const plain = !el.hasAttribute('stroke-dasharray') && el.getAttribute('stroke') !== 'none' && !/fill|tint/.test(cls);
        expect(el.getAttribute('pathLength'), `${hash} ${el.outerHTML}`).toBe(plain ? '1' : null);
        if (plain) solid += 1;
      }
      expect(solid, hash).toBeGreaterThan(0);
      expect(host.querySelectorAll('*').length, hash).toBe(before.querySelectorAll('*').length);
    }
  });
});

describe('启动页', () => {
  const spotsOf = (el) => [...el.querySelectorAll('.spot')];

  it('八行目录按序带 --heat，八个形态都是 COUNT 个点且有强调点', () => {
    const el = launchView(MODULES);
    const spots = spotsOf(el);
    expect(spots).toHaveLength(8);
    spots.forEach((s, i) => expect(s.style.getPropertyValue('--heat')).toBe(`var(--h${i + 1})`));
    for (const { hash } of MODULES) {
      const pts = shape(hash);
      expect(pts, hash).toHaveLength(COUNT);
      const acc = pts.filter((p) => p[3]).length;
      expect(acc, hash).toBeGreaterThan(0);
      expect(acc, hash).toBeLessThan(COUNT);
      expect(pts.every((p) => p.slice(0, 3).every((n) => Math.abs(n) <= 1.3)), hash).toBe(true);
    }
  });

  it('指向某个斑后只有它选中，回火色、名称和入口跟着换', () => {
    const el = launchView(MODULES);
    const spots = spotsOf(el);
    const i = 4;
    spots[i].dispatchEvent(new Event('pointerenter'));
    expect(spots.map((s) => s.classList.contains('on'))).toEqual(spots.map((_, j) => j === i));
    expect(el.style.getPropertyValue('--heat')).toBe(`var(--h${i + 1})`);
    expect(el.querySelector('.pick-name').textContent).toBe(MODULES[i].name);
    expect(el.querySelector('.launch-cta').getAttribute('href')).toBe(`#${MODULES[i].hash}`);
  });

  it('方向键在斑之间移动焦点，首尾循环', () => {
    const el = launchView(MODULES);
    document.body.append(el);
    const spots = spotsOf(el);
    const press = (i, key) => {
      spots[i].dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
      return document.activeElement;
    };
    expect(press(2, 'ArrowDown')).toBe(spots[3]);
    expect(press(2, 'ArrowRight')).toBe(spots[3]);
    expect(press(2, 'ArrowUp')).toBe(spots[1]);
    expect(press(2, 'ArrowLeft')).toBe(spots[1]);
    expect(press(7, 'ArrowDown')).toBe(spots[0]);
    expect(press(0, 'ArrowUp')).toBe(spots[7]);
  });
});

describe('回火色', () => {
  it('九个回火色互不相同，暗色下整套换掉，--heat-ink 和 --field 也换', () => {
    const names = [...heats, '--heat-ink', '--field'];
    const light = names.map((n) => cssVar(n));
    expect(new Set(light.slice(0, 9)).size).toBe(9);
    toggleTheme();
    expect(document.documentElement.dataset.theme).toBe('dark');
    names.forEach((n, i) => expect(cssVar(n), n).not.toBe(light[i]));
    expect(new Set(heats.map((n) => cssVar(n))).size).toBe(9);
  });

  it('各模块页的 --heat 依次取 --h2 到 --h9，没有 module 时取 --h1', () => {
    const root = document.documentElement;
    const heat = () => getComputedStyle(root).getPropertyValue('--heat').trim();
    // happy-dom 不解析嵌套 var()，--heat 返回的是 "var(--hN)" 原串；已解析时则与 --hN 的值相等。
    const is = (n) => {
      const v = heat();
      return v === `var(${n})` || v === cssVar(n);
    };
    expect(is('--h1')).toBe(true);
    ['stereo', 'fe-c', 'structures', 'lattice', 'dislocation', 'ternary', 'ttt', 'changelog'].forEach((m, i) => {
      root.dataset.module = m;
      expect(is(`--h${i + 2}`), m).toBe(true);
    });
  });
});

describe('少动效', () => {
  it('prefers-reduced-motion 块把动画和过渡都关掉', () => {
    const at = css.indexOf('@media (prefers-reduced-motion: reduce)');
    expect(at).toBeGreaterThan(-1);
    let depth = 0;
    let end = at;
    for (let i = css.indexOf('{', at); i < css.length; i += 1) {
      if (css[i] === '{') depth += 1;
      if (css[i] === '}' && --depth === 0) { end = i; break; }
    }
    const block = css.slice(at, end);
    expect(block).toMatch(/animation:\s*none\s*!important/);
    expect(block).toMatch(/transition:\s*none\s*!important/);
  });
});
