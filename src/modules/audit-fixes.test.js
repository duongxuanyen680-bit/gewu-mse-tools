import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, test } from 'vitest';
import { cellOf, cellPoint, interceptPlane, planeCut, SITE_COVER_A, trainingPool } from '../core/crystal.js';
import { explainIndexError, normalizeIndexText } from '../notation.js';
import { drawNotices, frameAxes, interceptFracs, readIndices } from './crystal.js';

function rootDir() {
  return path.resolve(import.meta.dirname, '../..');
}

function readSrc(rel) {
  return fs.readFileSync(path.join(rootDir(), rel), 'utf8');
}

function hexToRgb(hex) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) throw new Error(`Invalid hex: ${hex}`);
  return [0, 1, 2].map((i) => parseInt(m[1].slice(i * 2, i * 2 + 2), 16));
}

function relLuminance([r, g, b]) {
  const lin = [r, g, b].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

function contrastRatio(hexA, hexB) {
  const l1 = relLuminance(hexToRgb(hexA));
  const l2 = relLuminance(hexToRgb(hexB));
  const [hi, lo] = l1 > l2 ? [l1, l2] : [l2, l1];
  return (hi + 0.05) / (lo + 0.05);
}

function cssVarValue(css, name) {
  const m = new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})`).exec(css);
  if (!m) throw new Error(`Missing CSS token ${name}`);
  return m[1];
}

describe('指数输入规整与错误原因提示', () => {
  test('normalizeIndexText 与 readIndices 支持逗号与全角输入', () => {
    expect(readIndices('1,1,1')).toEqual([1, 1, 1]);
    expect(readIndices('1，-1，0')).toEqual([1, -1, 0]);
    expect(readIndices('１ １ １')).toEqual([1, 1, 1]);
    expect(readIndices('１／２ １ ０')).toEqual([1, 2, 0]);
    expect(readIndices('（１ １ １）')).toEqual([1, 1, 1]);
    expect(normalizeIndexText('【1，-1，0】')).toBe('[1 -1 0]');
  });

  test('readIndices 与 explainIndexError 为非法指数给出明确原因', () => {
    expect(() => readIndices('0.5 1 1')).toThrow(/不要写小数/);
    expect(() => readIndices('1 a 1')).toThrow(/「a」/);
    expect(() => readIndices('-1\u0304 1 0')).toThrow(/负号.*上横线/);
    expect(() => readIndices('1/ 1 0')).toThrow(/分数写法不完整/);
    expect(explainIndexError('??', '??', new Error('无法解析指数'))).toMatch(/「\?」/);
  });

  test('drawNotices 能对逗号输入正确提示约化结果', () => {
    const notice = drawNotices('2,2,2', [1, 1, 1], 'plane', '(111)');
    expect(notice).toContain('已约成 (111)');
  });
});

describe('识图训练按图读数（knowledge-audit C-E1、C-E2）', () => {
  // 截距沿正向晶轴读，落在反向即为负值，指数取倒数：
  // https://www.classe.cornell.edu/~dms79/xrd/xtallography/Miller%20Indices.htm
  // 六方 a₃ = −(a₁ + a₂)，i = −(h + k)：
  // https://community.wvu.edu/~miholcomb/more%20on%20hcp%20and%20fcc%20planes.pdf
  const AXES = {
    cubic: { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] },
    hex: { 'a₁': [1, 0, 0], 'a₂': [0, 1, 0], 'a₃': [-1, -1, 0], c: [0, 0, 1] },
  };
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

  test('从 O 沿画出的晶轴箭头读截距，倒数就是题目指数', () => {
    for (const system of ['cubic', 'hex']) {
      const cell = cellOf(system, 1, SITE_COVER_A);
      const arrows = frameAxes(cell);
      const names = Object.keys(AXES[system]);
      expect(arrows.map((a) => a.name).sort()).toEqual([...names].sort());
      for (const idx of trainingPool(system, 'plane')) {
        const plane = interceptPlane(idx, system);
        const face = planeCut(cell, plane.idx, plane.level).points;
        const normal = face.reduce((s, p, n) => cross(p, face[(n + 1) % face.length]).map((v, k) => v + s[k]), [0, 0, 0]);
        const O = cellPoint(cell, plane.origin);
        const reach = dot(normal, face[0].map((v, k) => v - O[k]));
        names.forEach((name, n) => {
          const arrow = arrows.find((a) => a.name === name).vector;
          expect(dot(normal, arrow) / reach, `${system} ${idx.join(' ')} 沿 ${name}`).toBeCloseTo(idx[n], 6);
        });
      }
    }
  });

  test('每个非零截点都有标记：截点球或晶胞顶点，六方含 a₃', () => {
    for (const system of ['cubic', 'hex']) {
      const cell = cellOf(system, 1, SITE_COVER_A);
      const axes = Object.values(AXES[system]);
      for (const idx of trainingPool(system, 'plane')) {
        const plane = interceptPlane(idx, system);
        const marks = [...interceptFracs(cell, plane, plane.level), ...cell.vertices.map((v) => v.frac)];
        axes.forEach((axis, n) => {
          if (idx[n] === 0) return;
          const at = plane.origin.map((o, k) => o + axis[k] / idx[n]);
          const hit = marks.some((m) => m.every((c, k) => Math.abs(c - at[k]) < 1e-6));
          expect(hit, `${system} ${idx.join(' ')} 轴 ${n}`).toBe(true);
        });
      }
    }
  });
});

describe('样式对比度、字阶与排布约束', () => {
  const css = readSrc('src/styles.css');

  test('亮色主题文字用铜色与割阶紫满足 WCAG AA ≥ 4.5:1', () => {
    const panelSoft = cssVarValue(css, '--panel-soft');
    const panel = cssVarValue(css, '--panel');
    const dirInk = cssVarValue(css, '--direction-ink');
    const jogInk = cssVarValue(css, '--jog-ink');

    expect(contrastRatio(dirInk, panelSoft)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(dirInk, panel)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(jogInk, panelSoft)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(jogInk, panel)).toBeGreaterThanOrEqual(4.5);
  });

  test('styles.css 无越界旧字号且所有 px 字号均落在字阶上', () => {
    const matches = [...css.matchAll(/font-size:\s*([0-9.]+)px/g)].map((m) => Number(m[1]));
    const forbidden = [11, 11.5, 12.5, 15, 17, 19, 26, 40];
    for (const size of forbidden) {
      expect(matches).not.toContain(size);
    }
    const allowed = new Set([12, 13, 14, 16, 20, 24, 36]);
    for (const size of matches) {
      expect(allowed.has(size)).toBe(true);
    }
  });

  test('三元快捷温度条保持单行等分，不折成 4+1', () => {
    expect(css).toMatch(/#temps\.seg\s*\{[^}]*grid-auto-flow:\s*column/);
  });
});

describe('模块接口与文案一致性静态校验', () => {
  test('所有教学模块均已移除画面重复「导出 PNG」按钮并统一复位名称', () => {
    const modules = ['crystal.js', 'stereo.js', 'structures.js', 'lattice.js', 'dislocation.js', 'ternary.js', 'fec.js', 'ttt.js'];
    for (const name of modules) {
      const code = readSrc(`src/modules/${name}`);
      expect(code).not.toContain("'导出 PNG'");
      expect(code).not.toContain('"导出 PNG"');
    }
    expect(readSrc('src/modules/stereo.js')).not.toContain('复位取向');
  });

  test('三元垂直截面读数框不再包含占位文本', () => {
    const ternaryCode = readSrc('src/modules/ternary.js');
    expect(ternaryCode).not.toContain('自由度 见图');
    expect(ternaryCode).not.toContain('见图');
    expect(ternaryCode).not.toContain('相区名在图内');
  });
});
