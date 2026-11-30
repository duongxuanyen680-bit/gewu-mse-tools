import { describe, expect, it } from 'vitest';
import { coolStages, modelById } from './ternary.js';

// REVIEW-827 L1206–1221、L1244。ch07 L220–222：两相区之间要以单相区或三相水平线隔开；
// L356 共晶恒温转变；L441–467 包晶恒温转变。
// 二元边上的不变反应在水平截面里退化成一条边，冷却顺序仍要留下恒温一步。
const HOLD_CASES = [
  ['insoluble', [0, 0.5, 0.5], 'L+γ', 'L→β+γ', 'β+γ', '0.380'],
  ['insoluble', [0.5, 0.5, 0], 'L+β', 'L→α+β', 'α+β', '0.480'],
  ['insoluble', [0.5, 0, 0.5], 'L+α', 'L→α+γ', 'α+γ', '0.660'],
  ['limited', [0, 0.5, 0.5], 'L+γ', 'L→β+γ', 'β+γ', '0.420'],
  ['limited', [0.5, 0, 0.5], 'L+α', 'L→α+γ', 'α+γ', '0.660'],
  ['limited', [0.5, 0.5, 0], 'L+β', 'L→α+β', 'α+β', '0.520'],
];

describe('二元边冷却补恒温步', () => {
  it.each(HOLD_CASES)('%s %j：%s → %s → %s @ %s', (id, w, hot, name, cold, temp) => {
    const rows = coolStages(modelById(id), w);
    const i = rows.findIndex((stage) => stage.name === name);
    expect(i).toBeGreaterThan(0);
    expect(rows[i - 1].name).toBe(hot);
    expect(rows[i + 1].name).toBe(cold);
    expect(rows[i].t0.toFixed(3)).toBe(temp);
    expect(rows[i].t1.toFixed(3)).toBe(temp);
    expect(rows[i].t0 - rows[i].t1).toBeGreaterThan(1e-12);
    expect(rows[i - 1].t1).toBeCloseTo(rows[i].t0, 8);
    expect(rows[i + 1].t0).toBeCloseTo(rows[i].t1, 8);
  });
});
