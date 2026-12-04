import { describe, expect, it } from 'vitest';
import { amounts, featureMarks, modelById, toXY } from '../core/ternary.js';
import { formatCoolingSpan, percentText, tempAxisLayout } from './ternary-common.js';

// insoluble 90/5/5 的 L+α+γ 是 0.2828→0.2800，两位小数都写成 0.28。
describe('冷却顺序温度', () => {
  it('短温度段显示 3 位小数，两端不再挤成同一个数', () => {
    const text = formatCoolingSpan(0.2828, 0.2800);
    expect(text).toBe('0.283→0.280');
    expect(text).not.toBe('0.28→0.28');
  });
});

describe('成分百分数', () => {
  it('A/B/C 取整后三项之和恒为 100（A10）', () => {
    expect(percentText([0.14404, 0.24457, 0.61139])).toBe('14/25/61');
    expect(percentText([0.29, 0.71, 0])).toBe('29/71/0');
    const model = modelById('isomorph');
    let ends = 0;
    for (const T of [0.5, 0.55, 0.6, 0.64, 0.7, 0.75, 0.8]) {
      for (let a = 0; a <= 20; a += 1) {
        for (let b = 0; a + b <= 20; b += 1) {
          const tie = amounts(model, [a / 20, b / 20, (20 - a - b) / 20], T)?.tie;
          if (!tie) continue;
          for (const end of tie) {
            const parts = percentText(end).split('/').map(Number);
            expect(parts.reduce((sum, v) => sum + v, 0), percentText(end)).toBe(100);
            parts.forEach((v, i) => expect(Math.abs(v - end[i] * 100)).toBeLessThan(1));
            ends += 1;
          }
        }
      }
    }
    expect(ends).toBeGreaterThan(500);
  });
});

describe('立体图温度轴', () => {
  it('轴、刻度和温度标签都贴在 A 竖棱上，特殊温度刻度跟着模型走', () => {
    const [ax, ay] = toXY([1, 0, 0]);
    for (const id of ['insoluble', 'limited', 'isomorph']) {
      const marks = featureMarks(modelById(id));
      const axis = tempAxisLayout(marks);
      expect(axis.line).toEqual([[ax, ay, 0], [ax, ay, 1]]);
      // TA 标签画在 A 顶点 TA+0.055 处；轴标签不能和它挤在同一高度。
      for (const l of axis.labels) expect(Math.abs(l.z - (marks.A + 0.055)), `${id} ${l.text} 与 TA 同高`).toBeGreaterThan(0.08);
      for (const t of axis.ticks) expect(t.a.slice(0, 2)).toEqual([ax, ay]);
      for (const l of axis.labels) {
        expect(Math.abs(l.x - ax), `${id} ${l.text}`).toBeLessThan(0.12);
        expect(l.y).toBeCloseTo(ay, 6);
      }
      const special = axis.labels.find((l) => l.role === 'special');
      if (marks.specialLabel) {
        expect(special.z).toBe(marks.special);
        expect(axis.ticks.some((t) => t.a[2] === marks.special)).toBe(true);
      } else expect(special).toBeUndefined();
    }
    const moved = tempAxisLayout({ ...featureMarks(modelById('insoluble')), special: 0.4 });
    expect(moved.labels.find((l) => l.role === 'special').z).toBe(0.4);
  });
});
