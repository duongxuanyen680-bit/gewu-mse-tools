import { describe, expect, it } from 'vitest';
import { ARROW_STYLE, arrowMetrics } from './arrow.js';

describe('箭头尺寸', () => {
  it('头长约占 18%，头径是杆径的 2.5 倍，杆不超过界线的 1.5 倍', () => {
    const parts = arrowMetrics(1, 0.2, 0.04);
    expect(parts.headLen / parts.total).toBeCloseTo(ARROW_STYLE.headFrac, 6);
    expect(parts.headRadius / parts.rodRadius).toBeCloseTo(ARROW_STYLE.headToRod, 6);
    expect(parts.rodRadius).toBeLessThanOrEqual(0.04 * 1.5 + 1e-9);
    expect(parts.shaftLen + parts.headLen).toBeCloseTo(1, 6);
  });
});
