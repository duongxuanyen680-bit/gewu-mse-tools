import { beforeAll, describe, expect, it, vi } from 'vitest';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { auditAll } from './ternary-audit.js';
import { printAudit } from '../../run-audit.mjs';

const baseline = {
  "insoluble": {
    "COOLING_DEGENERATE": 2,
  },
  "limited": {
    "NEAR_HORIZONTAL": 5,
    "COOLING_DEGENERATE": 19,
  },
};
const repeatSnapshot = {
  "insoluble": [],
  "limited": [],
};

const countsOf = issues => issues.reduce((out, i) => { out[i.code] = (out[i.code] || 0) + 1; return out; }, {});
const increasedCodes = (actual, budget) => Object.keys(actual).filter(code => actual[code] > (budget[code] || 0));
const newCompositions = (actual, saved) => actual.filter(key => !saved.includes(key));
const compositionKey = w => w.map(v => Math.round(v * 100)).join('/');

it('G4 基线单元：数量下降通过、数量增加或新增 code 失败', () => {
  expect(increasedCodes({ A: 1 }, { A: 2 })).toEqual([]);
  expect(increasedCodes({ A: 3 }, { A: 2 })).toEqual(['A']);
  expect(increasedCodes({ B: 1 }, { A: 2 })).toEqual(['B']);
});
it('G4 快照单元：只许删除旧成分，不许等量替换成新成分', () => {
  expect(newCompositions(['17/35/48'], ['17/35/48', '18/33/49'])).toEqual([]);
  expect(newCompositions(['19/31/50'], ['17/35/48'])).toEqual(['19/31/50']);
});

// package.json changes only the audit line. npm's lifecycle distinguishes the
// fast default unit suite from npm run audit; no tests are skipped or marked todo.
if (process.env.npm_lifecycle_event !== 'test') {
  let results;
  beforeAll(() => { results = auditAll(); }, 1_200_000);
  describe('G4 共晶模型按 code 的只减基线', () => {
    for (const [model, budget] of Object.entries(baseline)) {
      it(`${model}: 每个 code 不得增加，未知 code 的预算为零`, () => {
        const result = results.find(row => row.model === model);
        const counts = countsOf(result.issues);
        for (const code of new Set([...Object.keys(budget), ...Object.keys(counts)])) {
          expect(counts[code] || 0, `${model}/${code}`).toBeLessThanOrEqual(budget[code] || 0);
          if ((counts[code] || 0) < (budget[code] || 0)) process.stdout.write(`更新基线提示 ${model}/${code}: ${budget[code]} -> ${counts[code] || 0}\n`);
        }
      });
      it(`${model}: COOLING_REPEAT 成分只许减少`, () => {
        const repeated = results.find(row => row.model === model).issues.filter(i => i.code === 'COOLING_REPEAT');
        const actual = repeated.map(i => compositionKey(i.where.w));
        expect(new Set(actual).size).toBe(actual.length);
        expect(newCompositions(actual, repeatSnapshot[model])).toEqual([]);
        expect(actual.length).toBeLessThanOrEqual(repeatSnapshot[model].length);
      });
    }
    it('共晶模型冷却默认仍是 0.01 网格的 5151 点', () => {
      expect(results.map(r => r.model)).toEqual(Object.keys(baseline));
      for (const r of results) {
        expect(r.stats.cooling.step).toBe(0.01);
        expect(r.stats.cooling.pointCount).toBe(5151);
        expect(r.stats.cooling.failureCount).toBe(r.issues.filter(i => i.check === 'cooling' && i.severity !== 'info').length);
      }
    });
    it('杠杆统计保留无法复原项，诊断不混入失败数', () => {
      for (const row of results) {
        const s = row.stats.amounts;
        expect((s.reconstructions || 0) + (s.unreconstructable || 0) + (s.fourPhase || 0) + (s.noRegion || 0)).toBe(s.samples);
        for (const [check, stats] of Object.entries(row.stats)) {
          expect(stats.failureCount + stats.diagnosticCount).toBe(row.issues.filter(i => i.check === check).length);
        }
      }
    });
  });
}

it('CLI 正式输出末行给记录总数', () => {
  const output = [];
  const spy = vi.spyOn(console, 'log').mockImplementation(line => output.push(line));
  try {
    printAudit([{ model: 'fixture', issues: [{ check: 'cooling', model: 'fixture', where: {}, detail: '例子' }], stats: {} }]);
    expect(output.at(-1)).toBe('总数: 1');
  } finally { spy.mockRestore(); }
});
it('CLI 拒绝未知参数', () => {
  const run = spawnSync(process.execPath, [fileURLToPath(new URL('../../run-audit.mjs', import.meta.url)), '--unknown'], { encoding: 'utf8' });
  expect(run.status).toBe(2);
  expect(run.stderr).toContain('用法');
});
