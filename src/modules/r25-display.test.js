// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { assertDirection, formatMiller, hexD, interceptPlane, parseIndices, SITE_COVER_A } from '../core/crystal.js';
import { classifyPair, formatIndices, mixedJogFollowText, PRESETS } from '../core/dislocation.js';
import { analyze, E_GAMMA, FERRITE_727 } from '../core/fec.js';
import { latticeFigure } from '../core/lattice.js';
import { CATALOG } from '../core/structures.js';
import { moduleTitle } from '../main.js';
import { drawNotices, HEX_AXIS_NOTE, indexLabel, interceptText, readIndices } from './crystal.js';
import { showDislocationText } from './dislocation.js';
import { boundaryCopy, diagramFont, EUTECTIC_BOUNDARY, PURE_IRON_BOUNDARY, rangeMessage, rangeNote, story } from './fec.js';
import { fecBand, fecFill } from '../core/palette.js';
import { HCP_CLOSE_PACKED, hcpDirectionText } from './lattice.js';
import { compact } from './stereo.js';
import { showGroup } from './structures.js';
import { sectionProblems } from './ternary-common.js';
import { showBars } from '../notation.js';

function lin(channel) {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function contrast(a, b) {
  const lum = (rgb) => 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2]);
  const hi = Math.max(lum(a), lum(b));
  const lo = Math.min(lum(a), lum(b));
  return (hi + 0.05) / (lo + 0.05);
}

function hex(value) {
  return [0, 2, 4].map((i) => parseInt(value.slice(1 + i, 3 + i), 16));
}

describe('第25轮显示层', () => {
  it('HCP 密排方向印成 ⟨112̄0⟩，11-20 可读，1120 不算', () => {
    // ch03 L1135。
    const coreDirection = latticeFigure('hcp').metrics.direction;
    expect(hcpDirectionText(coreDirection)).toBe(HCP_CLOSE_PACKED);
    expect(HCP_CLOSE_PACKED).toBe('⟨112\u03040⟩');
    expect(hcpDirectionText(HCP_CLOSE_PACKED)).toBe(HCP_CLOSE_PACKED);
    expect(parseIndices('11-20')).toEqual([1, 1, -2, 0]);
    expect(() => assertDirection(parseIndices('1120'), 'hex')).toThrow(/u \+ v \+ t/);
  });

  it('截距保留负号', () => {
    const cubic = interceptPlane([-1, 1, 0]);
    expect(interceptText(cubic, cubic.level)).toBe('−1 1 ∞');
    const hex = interceptPlane([2, -1, -1, 0]);
    expect(interceptText(hex, hex.level)).toBe('1/2 −1 ∞');
  });

  it('六方截距按 a₁ a₂ a₃ c 给四个', () => {
    const prism = interceptPlane([1, 0, -1, 0]);
    expect(interceptText(prism, prism.level, true)).toBe('1 ∞ −1 ∞');
    const hex = interceptPlane([2, -1, -1, 0]);
    expect(interceptText(hex, hex.level, true)).toBe('1/2 −1 −1 ∞');
  });

  it('0.0218 与 2.11 的分界文案按成分分开', () => {
    // 0.0218：推论，课本未明说（ch07 L781、L796）。2.11：ch07 L787。
    expect(boundaryCopy(FERRITE_727)).toBe(PURE_IRON_BOUNDARY);
    expect(PURE_IRON_BOUNDARY).toBe('工业纯铁与钢的分界（727°C 铁素体最大溶碳量）');
    expect(boundaryCopy(E_GAMMA)).toBe(EUTECTIC_BOUNDARY);
    expect(EUTECTIC_BOUNDARY).toBe('碳钢和铸铁是按有无共晶转变来区分的');
    expect(boundaryCopy(0.77)).toBe('');
    const low = story(analyze(FERRITE_727)).join('\n');
    expect(low).toContain(PURE_IRON_BOUNDARY);
    expect(low).not.toContain('共晶');
    const high = story(analyze(E_GAMMA)).join('\n');
    expect(high).toContain(EUTECTIC_BOUNDARY);
    expect(story(analyze(1.2)).join('\n')).not.toContain('共晶');
  });

  it('六方说明写出 1.6，间距仍用这个轴比', () => {
    // ch02 L538。理想密排 1.633。晶面间距按式 (2.10)，不改成 1.633。
    expect(SITE_COVER_A).toBe(1.6);
    expect(HEX_AXIS_NOTE).toBe('示意轴比 c/a = 1.6；理想密排为 1.633');
    expect(hexD([0, 0, 0, 1], 1, SITE_COVER_A)).toBeCloseTo(1.6, 6);
    expect(hexD([0, 0, 0, 1], 1, Math.sqrt(8 / 3))).toBeCloseTo(Math.sqrt(8 / 3), 6);
  });

  it('只有填错的端点标红，两端重合另说', () => {
    expect(sectionProblems([40, 0, 0], [0, 100, 0])).toEqual({
      message: 'P1 三项之和要等于 100',
      ends: ['P1'],
    });
    expect(sectionProblems([100, 0, 0], [10, 10, 10])).toEqual({
      message: 'P2 三项之和要等于 100',
      ends: ['P2'],
    });
    expect(sectionProblems([Number.NaN, 0, 0], [0, 100, 0]).message).toBe('P1 要填数字');
    expect(sectionProblems([50, 50, 0], [50, 50, 0])).toEqual({
      message: '两端不能是同一个点',
      ends: ['P1', 'P2'],
    });
    expect(sectionProblems([100, 0, 0], [0, 100, 0]).message).toBe('');
  });

  it('约分和方括号给出可见说明', () => {
    expect(drawNotices('2 2 2', parseIndices('2 2 2'), 'plane')).toContain('已约成');
    expect(drawNotices('222', parseIndices('222'), 'plane')).toContain('(1 1 1)');
    expect(drawNotices('[111]', parseIndices('[111]'), 'plane')).toContain('方括号是晶向写法');
    expect(drawNotices('1 1 1', parseIndices('1 1 1'), 'plane')).toBe('');
    const pasted = showBars(formatMiller([1, -1, 0], 'plane'));
    expect(readIndices(pasted)).toEqual([1, -1, 0]);
    const over = '2\u03042\u03040';
    expect(readIndices(over)).toEqual([-1, -1, 0]);
    expect(drawNotices(over, readIndices(over), 'plane')).toContain('已约成');
    expect(drawNotices(pasted, readIndices(pasted), 'plane')).toBe('');
    const hexIdx = parseIndices('222');
    const hexLabel = indexLabel(hexIdx, 'hex', 'plane');
    expect(hexLabel).not.toBe('(1 1 1)');
    expect(drawNotices('222', hexIdx, 'plane', hexLabel)).toBe(`已约成 ${hexLabel}`);
    expect(drawNotices('2 2 2 0', null, 'plane')).toBe('');
  });

  it('窄屏才放大图内字号', () => {
    expect(diagramFont(11, 1280, 800)).toBe(11);
    expect(diagramFont(12, 0, 0)).toBe(12);
    expect(diagramFont(13, 600, 400)).toBe(13);
    const scale = Math.min(375 / 960, 300 / 768);
    expect(diagramFont(11, 375, 300)).toBe(Math.max(11, Math.ceil(11 / scale)));
    expect(diagramFont(10, 375, 300)).toBeGreaterThanOrEqual(Math.ceil(11 / scale));
  });

  it('超范围提示写出实际采用的成分', () => {
    expect(rangeNote(6.69)).toBe('输入超出 0–6.69%，已按 6.69% 作图。');
    expect(rangeNote(0)).toBe('输入超出 0–6.69%，已按 0% 作图。');
    expect(rangeMessage(7, 'num')).toBe(rangeNote(6.69));
    expect(rangeMessage(-1, 'num')).toBe(rangeNote(0));
    expect(rangeMessage(6.8, 'drag')).toBe('');
    expect(rangeMessage(0.77, 'num')).toBe('');
    expect(rangeMessage(0.022, 'num')).toBe('');
  });

  it('横线和空间群只在显示层改', () => {
    expect(showBars(`(1 ${'1'}\u0305 0)`)).toBe(`(1 ${'1'}\u0304 0)`);
    expect(compact([1, -1, 0])).toBe(`1${'1'}\u03040`);
    expect(showGroup('Fm3m')).toBe(`Fm3${'\u0304'}m`);
    expect(showGroup('Fd−3m')).toBe(`Fd3${'\u0304'}m`);
    expect(showGroup('Fd-3m')).toBe(`Fd3${'\u0304'}m`);
    expect(showGroup('Pm3m')).toBe(`Pm3${'\u0304'}m`);
    expect(CATALOG.find((item) => item.id === 'nacl').group).toBe('Fm3m');
    expect(showGroup(CATALOG.find((item) => item.id === 'diamond').group)).toBe(`Fd3${'\u0304'}m`);
    expect(showGroup(CATALOG.find((item) => item.id === 'spinel').group)).toBe(`Fd3${'\u0304'}m`);
    const d05 = PRESETS.find((item) => item.id === 'd05');
    const hit = classifyPair(d05.a, d05.b);
    const core = mixedJogFollowText(d05.a, hit.a.step);
    expect(core).toContain('[1\u03041 0]');
    const shown = showDislocationText(core);
    expect(shown).toContain('[1\u030410]');
    expect(shown).not.toContain('[1\u03041 0]');
    expect(showDislocationText(formatIndices([0, 0, -1]))).toBe(`[00${'1'}\u0304]`);
  });

  it('暗色相区填充和浅色字的对比度至少 4.5', () => {
    const plot = hex('#202329');
    const ink = hex('#f1f3f5');
    const names = ['L', 'L+δ', 'δ', 'δ+γ', 'γ', 'L+γ', 'L+Fe3C', 'γ+Fe3C', 'γ+α', 'α', 'α+Fe3C'];
    expect(fecFill('L', 'light')).toBe('#dceef6');
    expect(fecFill('γ', 'dark')).toBe(fecFill('δ+γ', 'dark'));
    expect(fecFill('L', 'dark')).not.toBe(fecFill('α', 'dark'));
    expect(fecFill('α', 'dark')).not.toBe(fecFill('L+Fe3C', 'dark'));
    for (const name of names) {
      const fg = hex(fecFill(name, 'dark'));
      const bg = fg.map((channel, i) => Math.round(channel * 0.76 + plot[i] * 0.24));
      expect(contrast(ink, bg)).toBeGreaterThanOrEqual(4.5);
    }
    for (const key of ['hypo', 'hyper', 'hypoE', 'hyperE', 'wedge']) {
      const fg = hex(fecBand(key, 'dark'));
      const bg = fg.map((channel, i) => Math.round(channel * 0.76 + plot[i] * 0.24));
      expect(contrast(ink, bg)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('标题、说明和静态资源', () => {
    expect(moduleTitle('铁碳相图')).toBe('铁碳相图 · 材科基教学网站');
    const html = readFileSync('index.html', 'utf8');
    expect(html).toContain('<title>材科基教学网站</title>');
    expect(html).toContain('name="description" content="材科基教学网站');
    expect(html).toContain('property="og:title" content="材科基教学网站"');
    expect(html).toContain('property="og:description" content="材科基教学网站');
    expect(html).toContain('property="og:type" content="website"');
    expect(html).toContain('property="og:url" content="https://mse-tools.pages.dev/"');
    const headers = readFileSync('public/_headers', 'utf8');
    expect(headers).toContain('/assets/*');
    expect(headers).toContain('Cache-Control: public, max-age=31536000, immutable');
  });
});
