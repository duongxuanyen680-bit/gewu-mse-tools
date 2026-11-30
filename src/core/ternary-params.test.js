import { afterEach, describe, expect, it } from 'vitest';
import {
  INSOL_DEFAULT,
  LIM_DEFAULT,
  coolStages,
  featureMarks,
  getModelTempBounds,
  getModelTemps,
  horizontal,
  isDefaultTemps,
  modelById,
  phaseVolumes,
  polygonArea,
  regionAt,
  resetModelTemps,
  setModelTemps,
  verticalSection,
} from './ternary.js';
import { ISO_MELT_DEFAULT } from './ternary-iso.js';

afterEach(() => {
  resetModelTemps('insoluble');
  resetModelTemps('limited');
  resetModelTemps('isomorph');
});

describe('三元相图自定义熔点与共晶温度参数接口', () => {
  it('默认参数状态与安全边界', () => {
    expect(isDefaultTemps('insoluble')).toBe(true);
    expect(isDefaultTemps('limited')).toBe(true);
    expect(isDefaultTemps('isomorph')).toBe(true);
    expect(getModelTemps('insoluble')).toEqual(INSOL_DEFAULT);
    expect(getModelTemps('limited')).toEqual(LIM_DEFAULT);
    expect(getModelTemps('isomorph')).toEqual(ISO_MELT_DEFAULT);

    for (const id of ['insoluble', 'limited']) {
      expect(getModelTempBounds(id)).toEqual({ A: [0.72, 0.98], B: [0.72, 0.98], C: [0.72, 0.98] });
    }
  });

  it('共晶点由组元熔点推出：只认 TA/TB/TC，E 与 e 跟着液相线走', () => {
    // 共晶温度不能单独设定，传进来也不起作用。
    const ignored = setModelTemps('limited', { ab: 0.7, te: 0.1 }, 'ab');
    expect(ignored).toEqual(LIM_DEFAULT);
    expect(isDefaultTemps('limited')).toBe(true);

    // 熔点低于 0.72 夹到 0.72。
    expect(setModelTemps('limited', { A: 0.4 }, 'A').A).toBe(0.72);

    for (const id of ['insoluble', 'limited']) {
      resetModelTemps(id);
      const model = modelById(id);
      const E0 = featureMarks(model).points.find((p) => p.text === 'E').w;
      const base = getModelTemps(id);

      // 降低 TA：A 的初晶区缩小，E、e₁、e₃ 移向 A 角，TE 和 e₁、e₃ 降低；不含 A 的 e₂ 不动。
      const low = setModelTemps(id, { A: 0.8 }, 'A');
      const lowPts = featureMarks(model).points;
      const lowE = lowPts.find((p) => p.text === 'E').w;
      expect(lowE[0]).toBeGreaterThan(E0[0]);
      expect(low.te).toBeLessThan(base.te);
      expect(low.ab).toBeLessThan(base.ab);
      expect(low.ca).toBeLessThan(base.ca);
      expect(low.bc).toBe(base.bc);
      expect(lowPts.find((p) => p.text === 'e₁').w[0]).toBeGreaterThan(0.5);
      expect(lowE.reduce((a, b) => a + b)).toBeCloseTo(1, 12);

      // 升高 TA：E 远离 A 角，TE 升高。
      resetModelTemps(id);
      const high = setModelTemps(id, { A: 0.98 }, 'A');
      expect(featureMarks(model).points.find((p) => p.text === 'E').w[0]).toBeLessThan(E0[0]);
      expect(high.te).toBeGreaterThan(base.te);
    }
  });

  it('熔点取值范围内任意组合都是合理的相图', () => {
    const tri = [[0.83, 0.085, 0.085], [0.085, 0.83, 0.085], [0.085, 0.085, 0.83]];
    const inside = (w) => {
      const xy = (p) => [p[1] + p[2] / 2, (1 - p[2]) * 0.866];
      const [a, b, c] = tri.map(xy);
      const P = xy(w);
      const det = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
      const l1 = ((b[1] - c[1]) * (P[0] - c[0]) + (c[0] - b[0]) * (P[1] - c[1])) / det;
      const l2 = ((c[1] - a[1]) * (P[0] - c[0]) + (a[0] - c[0]) * (P[1] - c[1])) / det;
      return Math.min(l1, l2, 1 - l1 - l2);
    };
    const levels = [0.72, 0.8, 0.88, 0.98];
    for (const id of ['insoluble', 'limited']) {
      const model = modelById(id);
      for (const A of levels) for (const B of levels) for (const C of levels) {
        const t = setModelTemps(id, { A, B, C }, null);
        const tag = `${id} ${A}/${B}/${C}`;
        expect(t.te, tag).toBeGreaterThanOrEqual(0.08);
        for (const [k, u, v] of [['ab', 'A', 'B'], ['bc', 'B', 'C'], ['ca', 'C', 'A']]) {
          expect(t[k], tag).toBeLessThanOrEqual(Math.min(t[u], t[v]) - 0.04);
          expect(t[k], tag).toBeGreaterThanOrEqual(t.te + 0.04);
        }
        const pts = featureMarks(model).points;
        if (id === 'limited') {
          expect(inside(pts.find((p) => p.text === 'E').w), tag).toBeGreaterThanOrEqual(0.05);
          for (const e of ['e₁', 'e₂', 'e₃']) {
            const w = pts.find((p) => p.text === e).w.filter((v) => v > 0);
            expect(Math.min(...w), tag).toBeGreaterThanOrEqual(0.17);
          }
        }
      }
    }
  });

  it('修改温度后四视图核心输出同步更新', () => {
    const model = modelById('limited');
    const custom = setModelTemps('limited', { A: 0.85 }, null);
    const te = custom.te;
    expect(custom.A).toBe(0.85);
    expect(te).toBeLessThan(LIM_DEFAULT.te);
    expect(model.te).toBe(te);

    const marks = featureMarks(model);
    expect(marks.A).toBe(0.85);
    expect(marks.special).toBe(te);
    expect(marks.points.find((p) => p.text === 'e₁').t).toBe(custom.ab);
    expect(model.lines.every((l) => l.zTo === te)).toBe(true);

    // 新四相温度截面只应出现四相平面与固相区
    const atTe = horizontal(model, te);
    expect(atTe.some((r) => r.kind === '四相平面')).toBe(true);
    // 体积壳、垂直截面、冷却路径均反映新温度
    const shells = phaseVolumes(model);
    expect(shells.some((s) => s.opacityRole === 'plane' && Math.abs(s.rings[0][0][2] - te) < 1e-6)).toBe(true);
    const sec = verticalSection(model, [1, 0, 0], [0, 1, 0]);
    expect(sec.lines.some((l) => l.pts.some((p) => Math.abs(p[1] - te) < 1e-3))).toBe(true);
    const stages = coolStages(model, [0.5, 0.3, 0.2]);
    expect(stages[0].name).toBe('L');
    expect(stages.some((s) => s.name === 'L→α+β+γ' && Math.abs(s.t0 - te) < 1e-3)).toBe(true);

    // 全成分格点覆盖与面积守恒保持有效
    for (const T of [0.14, te, 0.36, 0.56, 0.72]) {
      const rows = horizontal(model, T);
      const areaSum = rows.reduce((s, r) => s + polygonArea(r.polygon), 0);
      expect(Math.abs(areaSum - Math.sqrt(3) / 4)).toBeLessThan(1e-3);
      for (let i = 0; i <= 10; i += 1) {
        for (let j = 0; j <= 10 - i; j += 1) {
          const hit = regionAt(model, [i / 10, j / 10, (10 - i - j) / 10], T);
          expect(hit.name).not.toBe('无');
        }
      }
    }

    // 恢复默认后完全还原
    resetModelTemps('limited');
    expect(isDefaultTemps('limited')).toBe(true);
    expect(model.te).toBe(LIM_DEFAULT.te);
    expect(model.buttons).toEqual([0.74, 0.58, 0.47, 0.37, 0.32, 0.2]);
  });

  it('改温度后 summary 随新温度更新，且二元共晶温度按从高到低排序', () => {
    const insol = modelById('insoluble');
    expect(insol.summary).toContain('0.28');
    const insolTe = setModelTemps('insoluble', { A: 0.72 }, 'A').te;
    expect(insol.summary).toContain(insolTe.toFixed(2));
    expect(insol.summary).not.toContain('0.28');
    resetModelTemps('insoluble');
    expect(insol.summary).toContain('0.28');

    const lim = modelById('limited');
    expect(lim.summary).toContain('低温三个角保留单相固溶体');
    expect(lim.summary).not.toContain('四角');
    expect(lim.summary).toContain('e₃ (0.66)、e₁ (0.52)、e₂ (0.42)');
    expect(lim.summary).toContain('TE = 0.32');

    // 降低 TA 后 e₁、e₃ 下降，顺序重排，仍按从高到低列出。
    const cur = setModelTemps('limited', { A: 0.72 }, 'A');
    expect(lim.summary).not.toContain('0.66');
    expect(lim.summary).toContain(`TE = ${cur.te.toFixed(2)}`);
    const matches = [...lim.summary.matchAll(/(e[₁₂₃]) \((\d+\.\d{2})\)/g)];
    expect(matches.map((m) => m[1]).sort()).toEqual(['e₁', 'e₂', 'e₃']);
    const shown = matches.map((m) => Number(m[2]));
    expect(shown).toEqual([...shown].sort((x, y) => y - x));
    expect(shown).toEqual([cur.ab, cur.bc, cur.ca].map((v) => Number(v.toFixed(2))).sort((x, y) => y - x));

    resetModelTemps('limited');
    expect(lim.summary).toContain('e₃ (0.66)、e₁ (0.52)、e₂ (0.42)');
    expect(lim.summary).toContain('TE = 0.32');
  });
});
