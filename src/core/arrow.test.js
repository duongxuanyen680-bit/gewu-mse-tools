import { describe, expect, it } from 'vitest';
import { ARROW_STYLE, arrowMetrics } from './arrow.js';
import { PHASE, PHASE_ADJACENT } from './palette.js';

function rgb(hex) {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
}

function dist(a, b) {
  const A = rgb(a);
  const B = rgb(b);
  return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]);
}

describe('箭头尺寸', () => {
  it('头长约占 18%，头径是杆径的 2.5 倍，杆不超过界线的 1.5 倍', () => {
    const parts = arrowMetrics(1, 0.2, 0.04);
    expect(parts.headLen / parts.total).toBeCloseTo(ARROW_STYLE.headFrac, 6);
    expect(parts.headRadius / parts.rodRadius).toBeCloseTo(ARROW_STYLE.headToRod, 6);
    expect(parts.rodRadius).toBeLessThanOrEqual(0.04 * 1.5 + 1e-9);
    expect(parts.shaftLen + parts.headLen).toBeCloseTo(1, 6);
  });
});

describe('相区配色', () => {
  it('相邻相区的色差够看', () => {
    for (const [a, b] of PHASE_ADJACENT) {
      expect(dist(PHASE[a], PHASE[b]), `${a} ${b}`).toBeGreaterThan(60);
    }
  });
});
