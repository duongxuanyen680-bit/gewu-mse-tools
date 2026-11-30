import { describe, expect, it } from 'vitest';
import { A1, MS, cool, criticalRates, hold, kinetics } from '../core/ttt.js';
import { TTT_PRESETS, martensiteEdge } from './ttt.js';

describe('奥氏体转变预设与马氏体带', () => {
  it('马氏体分级：盐浴略高于 Ms，停留短于孕育期，淬到室温只有马氏体和残余奥氏体', () => {
    const [, T, t] = TTT_PRESETS.find(([name]) => name === '马氏体分级');
    expect(T).toBeGreaterThan(MS);
    expect(T).toBeLessThan(MS + 50);
    expect(t).toBeLessThan(kinetics(T).ts);
    expect(hold(T, t).parts.map((row) => row[0])).toEqual(['马氏体', '残余奥氏体']);
  });

  it('CCT 的马氏体带只铺到 v′c 冷却线：更慢的冷却不出马氏体，更快的在带内到达 Ms', () => {
    const { lower } = criticalRates();
    const slow = lower * 0.9;
    const fast = lower * 1.1;
    expect((A1 - MS) / slow).toBeGreaterThan(martensiteEdge(MS, true));
    expect(cool(slow).parts.map((row) => row[0])).not.toContain('马氏体');
    expect((A1 - MS) / fast).toBeLessThan(martensiteEdge(MS, true));
    expect(cool(fast).parts.map((row) => row[0])).toContain('马氏体');
    expect(martensiteEdge(MS, false)).toBeGreaterThanOrEqual(1e5);
  });
});
