// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { brandLink, markNav } from './main.js';
import { MODULES } from './registry.js';
import { downloadCanvas } from './export.js';
import { cssVar, initTheme, toggleTheme } from './theme.js';

const css = readFileSync('src/styles.css', 'utf8');

function paint(color) {
  const c = color.trim().toLowerCase().replace(/\s+/g, '');
  if (c === 'transparent' || c === 'rgba(0,0,0,0)') return 'transparent';
  if (c.startsWith('#')) return c.slice(0, 7);
  const m = c.match(/^rgba?\(([^)]+)\)$/);
  if (!m) return c;
  const bits = m[1].split(',');
  const hex = '#' + bits.slice(0, 3).map((n) => Number(n).toString(16).padStart(2, '0')).join('');
  if (bits.length < 4 || bits[3] === '1') return hex;
  return `${hex}/${bits[3]}`;
}

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

beforeEach(() => {
  localStorage.clear();
  document.head.innerHTML = '<meta name="theme-color" content=""><style>' + css + '</style>';
  document.body.innerHTML = `
    <header class="topbar">
      <a class="brand" href="#crystal"><span class="mark"></span><span class="brand-name">格物</span></a>
      <div class="topbar-actions">
        <button class="theme-toggle" id="theme" type="button" aria-label="切换明暗"><span>☾</span></button>
        <button class="export-btn" id="export" type="button">导出 PNG</button>
        <button class="export-btn" id="exportOff" type="button" disabled>导出 PNG</button>
      </div>
      <nav class="nav" id="nav"></nav>
    </header>
    <aside class="sidebar">
      <h2>铁碳相图</h2>
      <div class="seg"><button type="button" aria-pressed="true">按相</button><button type="button" aria-pressed="false">按组织</button></div>
      <input id="w" type="number" value="0.77" />
      <input id="slider" type="range" />
      <label class="check"><input type="checkbox" checked /></label>
    </aside>
  `;
  const nav = document.querySelector('#nav');
  for (const mod of MODULES) {
    const a = document.createElement('a');
    a.href = `#${mod.hash}`;
    a.dataset.hash = mod.hash;
    a.textContent = mod.name;
    nav.appendChild(a);
  }
  markNav(nav, 'crystal');
  localStorage.setItem('lattice-bench-theme', 'light');
  initTheme();
});

describe('外壳导航', () => {
  it('八个模块：前七个按原站顺序，奥氏体转变排最后，没有周边领取', () => {
    expect(MODULES.map((m) => m.hash)).toEqual([
      'crystal', 'stereo', 'fe-c', 'structures', 'lattice', 'dislocation', 'ternary', 'ttt',
    ]);
    expect(MODULES.map((m) => m.name).join(' ')).not.toContain('周边领取');
    const labels = [...document.querySelectorAll('.nav a')].map((a) => a.textContent);
    expect(labels).toEqual(MODULES.map((m) => m.name));
  });

  it('当前模块高亮用晶面色字和底边束线，不是整颗实心药丸', () => {
    const on = document.querySelector('.nav a[aria-current="page"]');
    const off = document.querySelector('.nav a[data-hash="stereo"]');
    const onCs = getComputedStyle(on);
    const offCs = getComputedStyle(off);
    // 只锁关系：选中页签取晶面色、未选中取弱字色，圆角跟外壳圆角走。具体色值留给主题改。
    expect(paint(onCs.color)).toBe(paint(cssVar('--plane')));
    expect(onCs.borderRadius).toBe(cssVar('--shell-radius'));
    expect(paint(offCs.color)).toBe(paint(cssVar('--muted')));
    expect(paint(offCs.backgroundColor)).toBe('transparent');
    expect(onCs.boxShadow).toContain('inset');
  });
});

describe('外壳控件', () => {
  it('导出按钮是线框按钮，禁用时字色变淡', () => {
    const on = getComputedStyle(document.querySelector('#export'));
    const off = getComputedStyle(document.querySelector('#exportOff'));
    expect(paint(on.backgroundColor)).toBe(paint(cssVar('--panel')));
    expect(paint(on.color)).toBe(paint(cssVar('--ink-soft')));
    expect(on.borderRadius).toBe(cssVar('--shell-radius'));
    expect(paint(off.color)).toMatch(/\/0\.66$/);
  });

  it('分段选中、输入框、侧栏和明暗按钮都取外壳变量', () => {
    const seg = getComputedStyle(document.querySelector('.seg button[aria-pressed="true"]'));
    const input = getComputedStyle(document.querySelector('#w'));
    const theme = getComputedStyle(document.querySelector('#theme'));
    const side = getComputedStyle(document.querySelector('.sidebar'));
    expect(paint(seg.backgroundColor)).toBe(paint(cssVar('--panel')));
    expect(paint(seg.color)).toBe(paint(cssVar('--ink')));
    expect(getComputedStyle(document.querySelector('.seg button')).transition).toContain('160ms');
    expect(getComputedStyle(document.querySelector('.brand')).fontWeight).toBe('600');
    expect(getComputedStyle(document.querySelector('.topbar')).height).toBe(cssVar('--topbar-h'));
    expect(paint(input.backgroundColor)).toBe(paint(cssVar('--input-bg')));
    expect(input.borderRadius).toBe(cssVar('--shell-radius'));
    expect(theme.fontWeight).toBe('500');
    expect(theme.width).toBe(cssVar('--theme-size'));
    expect(theme.height).toBe(cssVar('--theme-size'));
    expect(theme.borderRadius).toBe(cssVar('--shell-radius'));
    expect(side.width).toBe(cssVar('--side'));
    expect(side.padding).toBe(cssVar('--side-pad'));
  });

  it('窄屏断点是 820px', () => {
    expect(css).toContain('#app { height: 100vh;');
    expect(css).toContain('flex: 1 1 auto');
    expect(css).not.toContain('100vh - var(--topbar-h)');
    expect(css).toContain('grid-template-rows: minmax(0, 1fr)');
    expect(css).toContain('position: sticky');
    expect(css).toContain('max-height: none');
    expect(css).toContain('max-width: 820px');
    expect(css).not.toContain('max-width: 768px');
  });
});

describe('明暗切换后的外壳变量', () => {
  it('切到暗色后顶栏、输入框和主按钮变量整套换掉，底色变暗', () => {
    const names = ['--bg', '--topbar', '--input-bg', '--active-bg', '--active-ink', '--panel-soft', '--plane', '--ink'];
    const light = Object.fromEntries(names.map((n) => [n, cssVar(n)]));
    const side = cssVar('--side');
    toggleTheme();
    expect(document.documentElement.dataset.theme).toBe('dark');
    // 暗色一套变量每个都要换掉，尺寸不跟着明暗变。
    for (const n of names) expect(cssVar(n), n).not.toBe(light[n]);
    expect(cssVar('--side')).toBe(side);
    expect(luminance(cssVar('--bg'))).toBeLessThan(luminance(light['--bg']));
    expect(luminance(cssVar('--ink'))).toBeGreaterThan(luminance(cssVar('--bg')));
    const meta = document.querySelector('meta[name="theme-color"]');
    expect(meta.content).toBe(cssVar('--bg'));
    const on = getComputedStyle(document.querySelector('.nav a[aria-current="page"]'));
    expect(paint(on.color)).toBe(paint(cssVar('--plane')));
  });
});

describe('站点品牌', () => {
  it('页头显示格物与「材料科学基础图解」，导出角标为格物', () => {
    const host = document.createElement('div');
    host.innerHTML = brandLink;
    document.body.append(host);
    const name = host.querySelector('.brand-name');
    const note = host.querySelector('.brand-note');
    expect(name.textContent).toBe('格物');
    expect(name.children).toHaveLength(0);
    expect(note.textContent).toBe('材料科学基础图解');
    expect(paint(getComputedStyle(name).color)).toBe(paint(cssVar('--ink')));
    expect(paint(getComputedStyle(note).color)).toBe(paint(cssVar('--muted')));
    expect(host.querySelector('.mark svg path').getAttribute('d')).toBe('M12 2.6 20.4 7.3v9.4L12 21.4l-8.4-4.7V7.3z');
    expect(host.querySelector('.mark circle').getAttribute('class')).toBe('acc fill');
    toggleTheme();
    expect(paint(getComputedStyle(name).color)).toBe(paint(cssVar('--ink')));
    expect(paint(getComputedStyle(note).color)).toBe(paint(cssVar('--muted')));
    const drawn = [];
    downloadCanvas({
      width: 800,
      height: 600,
      getContext() {
        return {
          save() {},
          restore() {},
          strokeText(text) { drawn.push(text); },
          fillText(text) { drawn.push(text); },
        };
      },
      toDataURL() { return 'data:image/png;base64,AA=='; },
    }, 'crystal');
    expect(drawn).toEqual(['格物', '格物']);
    expect(readFileSync('src/main.js', 'utf8')).toContain('${brandLink}');
    const html = readFileSync('index.html', 'utf8');
    expect(html).toContain('格物');
    expect(html).toContain('%23168f7e');
    expect(html).not.toContain('0f6e68');
  });
});

describe('启动页', () => {
  it('八个模块各占一个衍射斑：中心是透射斑，接着六个在第一圈，都是 {10̄1 0} 一族，第八个在第二圈', async () => {
    const { spots, launchView } = await import('./launch.js');
    const list = spots(MODULES);
    expect(list.map((s) => s.mod.hash)).toEqual(MODULES.map((m) => m.hash));
    expect(list[0].xy).toEqual([0, 0]);
    const r = list.slice(1, 7).map((s) => Math.hypot(...s.xy));
    for (const d of r) expect(d).toBeCloseTo(r[0], 6);
    expect(Math.hypot(...list[7].xy)).toBeGreaterThan(r[0]);
    expect(new Set(list.map((s) => s.index)).size).toBe(8);
    for (const s of list.slice(1, 7)) {
      const [h, k] = s.hk;
      expect(Math.max(Math.abs(h), Math.abs(k), Math.abs(h + k))).toBe(1);
      expect(s.index.slice(1, -1).split(' ')).toHaveLength(4);
    }
    for (const m of MODULES) expect(m.blurb).toBeTruthy();
    const el = launchView(MODULES);
    expect([...el.querySelectorAll('.spot')].map((a) => a.getAttribute('href'))).toEqual(MODULES.map((m) => `#${m.hash}`));
    expect(el.querySelector('.launch-cta').getAttribute('href')).toBe('#crystal');
    el.querySelector('.spot[data-hash="ternary"]').dispatchEvent(new Event('pointerenter'));
    expect(el.querySelector('.launch-cta').textContent).toBe('进入三元相图');
    expect(el.querySelector('.pick-id').textContent).toBe('吉布斯');
  });
});
