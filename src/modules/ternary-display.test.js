import { describe, expect, it } from 'vitest';
import { amounts, modelById } from '../core/ternary.js';
import { formatCoolingSpan, percentText } from './ternary-common.js';

// REVIEW-827 L1248–1254。insoluble 90/5/5 的 L+α+γ 是 0.2828→0.2800，两位小数都写成 0.28。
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
