import { describe, expect, it } from 'vitest';
import { snapCarbon } from '../core/fec.js';
import { diagramFont, narrowInkReport } from './fec.js';

function carbons() {
  const values = new Set([0.77, 6.69]);
  for (let i = 0; i <= 669; i += 5) values.add(Number(snapCarbon(i / 100).toFixed(4)));
  return [...values];
}

describe('375px 铁碳图文字', () => {
  const floor = diagramFont(11, 375, 373);

  for (const mode of ['phase', 'structure']) {
    it(`${mode === 'phase' ? '相图' : '组织图'}在滑块停点上文字不重叠、不超出，渲染字号不低于 11px`, () => {
      for (const w of carbons()) {
        const report = narrowInkReport(375, 373, mode, w);
        expect(report.overlap, `${mode} ${w}`).toBe(0);
        expect(report.out, `${mode} ${w}`).toBe(0);
        expect(report.renderedPx).toBeGreaterThanOrEqual(11);
        expect(report.font).toBeGreaterThanOrEqual(floor);
      }
    });
  }
});
