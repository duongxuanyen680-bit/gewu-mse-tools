import { describe, expect, it } from 'vitest';
import {
  checkAdjacency,
  checkAmounts,
  checkAreas,
  checkCooling,
  checkSection,
  checkTieCrossings,
  COOLING_PROBE_DELTA,
  ENDCAP_WIDTH,
} from './ternary-audit.js';

const corners = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const center = [1 / 3, 1 / 3, 1 / 3];
const model = (extra = {}) => ({ id: 'fixture', name: 'fixture', te: null, regions: [], lines: [], ...extra });
const opts = (api, extra = {}) => ({
  temperatures: [0.5],
  api: { temperatureSpec: () => null, featureMarks: () => ({ points: [] }), ...api },
  ...extra,
});
const codes = (issues) => issues.map((item) => item.code);
const region = (name, phaseList, polygon, kind = '相区') => ({ name, phases: phaseList, polygon, kind });

describe('手造夹具：六项物理体检', () => {
  it('G1：二元不变反应与纯组元凝固放行，非不变温度或错误反应相仍报', () => {
    const binary = model({ lines: [{ from: [0.5, 0.5, 0], zFrom: 0.7, to: center, zTo: 0.4, reaction: 'L+α+β' }] });
    const run = (T, w = [0.3, 0.7, 0], solid = 'α+β') => checkCooling(binary, opts({ coolStages: () => [
      { name: 'L+β', t0: 1, t1: T }, { name: solid, t0: T, t1: 0 },
    ] }, { points: [w] }));
    expect(run(0.7)).toEqual([]);
    expect(checkCooling(binary, opts({ coolStages: () => [
      { name: 'L+β', t0: 1, t1: 0.7000002 }, { name: 'α+β', t0: 0.6999998, t1: 0 },
    ] }, { points: [[0.3, 0.7, 0]] }))).toEqual([]);
    expect(codes(run(0.6))).toContain('COOLING_PHASES');
    expect(codes(run(0.7, [0.3, 0.7, 0], 'β+γ'))).toContain('COOLING_PHASES');
    expect(checkCooling(model(), opts({ coolStages: () => [
      { name: 'L', t0: 1, t1: 0.8 }, { name: 'α', t0: 0.8, t1: 0 },
    ] }, { points: [corners[0]] }))).toEqual([]);
  });

  it('G2：六邻点全合法才归退化，一个方向持续同样跳相仍失败', () => {
    const w = [0.3, 0.3, 0.4];
    const jump = [{ name: 'L+β', t0: 1, t1: 0.5 }, { name: 'α+β', t0: 0.5, t1: 0 }];
    const legal = [{ name: 'L+β', t0: 1, t1: 0.6 }, { name: 'L+α+β', t0: 0.6, t1: 0.4 }, { name: 'α+β', t0: 0.4, t1: 0 }];
    const run = persistent => {
      const seen = [];
      const out = checkCooling(model(), opts({ coolStages: (_, p) => {
        seen.push(p);
        return p.every((v, i) => v === w[i]) || (persistent && p[0] > w[0]) ? jump : legal;
      } }, { points: [w] }));
      expect(seen).toHaveLength(7);
      expect(new Set(seen.slice(1).map(p => JSON.stringify(p))).size).toBe(6);
      for (const p of seen.slice(1)) expect(Math.max(...p.map((v, i) => Math.abs(v - w[i])))).toBeCloseTo(COOLING_PROBE_DELTA, 12);
      return out;
    };
    expect(run(false)).toEqual([expect.objectContaining({ code: 'COOLING_DEGENERATE', severity: 'info' })]);
    expect(codes(run(true))).toContain('COOLING_PHASES');
  });

  it('G3：一像素端点封口为诊断，中间横线与过长端点线仍失败，顶底边忽略', () => {
    const run = (a, b, T = 0.6) => checkSection(model(), opts({
      horizontal: () => [], verticalSection: () => ({ lines: [{ name: '界线', pts: [[a, T], [b, T]] }] }),
    }, { sections: [{ p1: corners[0], p2: corners[1] }] }));
    expect(run(0, ENDCAP_WIDTH)).toEqual([expect.objectContaining({ code: 'HORIZONTAL_ENDCAP', severity: 'info' })]);
    expect(codes(run(0.5, 0.5 + ENDCAP_WIDTH / 2))).toContain('HORIZONTAL_NONINVARIANT');
    expect(codes(run(1 - ENDCAP_WIDTH * 1.1, 1))).toContain('HORIZONTAL_NONINVARIANT');
    expect(run(0, 1, 0)).toEqual([]);
    expect(run(0, 1, 1)).toEqual([]);
  });

  const solidFixture = () => {
    const host = region('α+β', ['α', 'β'], [[0.8, 0.1, 0.1], [0.3, 0.6, 0.1], [0.2, 0.5, 0.3], [0.6, 0.1, 0.3]]);
    const api = {
      horizontal: () => [host], regionAt: () => host, tieLines: () => [],
      amounts: (_, w) => ({ name: host.name, fractions: Math.abs(w[1] - 0.1) < 1e-8 ? { α: 1, β: 0 }
        : Math.abs(w[1] + w[2] / 2 - 0.65) < 1e-8 ? { α: 0, β: 1 } : { α: 0.75, β: 0.25 } }),
    };
    return api;
  };
  it('G5：只凭固固含量反解的交叉扇形结线必须报错，不使用预置 tieLines', () => {
    const api = solidFixture(), points = [[0.6375, 0.2025, 0.16], [0.5375, 0.2225, 0.24]], stats = {};
    expect(codes(checkTieCrossings(model(), opts(api, { points, stats })))).toContain('TIE_CROSSING');
    expect(stats.ties.solidSolidReconstructed).toBe(2);
    expect(checkAmounts(model(), opts(api, { points }))).toEqual([]);
  });
  it('G5：平行固固结线反解后不相交，杠杆使用同一组端点', () => {
    const api = solidFixture(), points = [[0.6575, 0.2225, 0.12], [0.5175, 0.2025, 0.28]], stats = {};
    expect(checkTieCrossings(model(), opts(api, { points, stats }))).toEqual([]);
    expect(stats.ties.solidSolidReconstructed).toBe(2);
    const amountStats = {};
    expect(checkAmounts(model(), opts(api, { points, stats: amountStats }))).toEqual([]);
    expect(amountStats.amounts.solidSolidReconstructed).toBe(2);
  });

  it('结线：放行不相交线，并报告同区内部交叉', () => {
    const host = region('α+β', ['α', 'β'], corners, '两相区');
    const baseApi = { horizontal: () => [host] };
    const parallel = [
      [[0.8, 0.1, 0.1], [0.2, 0.7, 0.1]],
      [[0.4, 0.1, 0.5], [0.1, 0.4, 0.5]],
    ];
    expect(checkTieCrossings(model(), opts({ ...baseApi, tieLines: () => parallel }, { points: [] }))).toEqual([]);

    const crossing = [
      [[0.8, 0.1, 0.1], [0.2, 0.7, 0.1]],
      [[0.7, 0.3, 0], [0, 0.3, 0.7]],
    ];
    expect(codes(checkTieCrossings(model(), opts({ ...baseApi, tieLines: () => crossing }, { points: [] })))).toContain('TIE_CROSSING');
  });

  it('杠杆复原：三相顶点比例正确时通过，含量和及复原错误时报告', () => {
    const host = region('α+β+γ', ['α', 'β', 'γ'], corners, '三相区');
    const w = [0.2, 0.3, 0.5];
    const api = { regionAt: () => host, amounts: () => ({ name: host.name, fractions: { α: w[0], β: w[1], γ: w[2] } }) };
    expect(checkAmounts(model(), opts(api, { points: [w] }))).toEqual([]);

    const bad = { ...api, amounts: () => ({ name: host.name, fractions: { α: 0.1, β: 0.1, γ: 0.1 } }) };
    const issues = checkAmounts(model(), opts(bad, { points: [w] }));
    expect(codes(issues)).toContain('FRACTION_SUM');
    expect(codes(issues)).toContain('RECONSTRUCTION');
  });

  it('两相杠杆：解析梯形的中点应各占一半，错误比例即使和为 1 也失败', () => {
    const host = region('L+α', ['L', 'α'], [
      [0.8, 0.2, 0], [0.2, 0.8, 0], [0.2, 0, 0.8], [0.8, 0, 0.2],
    ]);
    const w = [0.5, 0.25, 0.25];
    const check = (fractions, stats = {}) => checkAmounts(model(), opts({
      regionAt: () => host, amounts: () => ({ name: host.name, fractions }),
    }, { points: [w], stats }));
    expect(check({ α: 0.5, L: 0.5 })).toEqual([]);
    expect(codes(check({ α: 0.25, L: 0.75 }))).toContain('RECONSTRUCTION');
    expect(codes(check({ α: -0.1, L: 1.1 }))).toContain('FRACTION_RANGE');
    const stats = {};
    expect(check(null, stats)).toEqual([]);
    expect(stats.amounts.nullFractions).toBe(1);
    expect(stats.amounts.unreconstructable).toBe(1);
  });

  it('截面：四相平面内部和边界孤立点放行，同温但平面外仍报告', () => {
    const plane = region('L→α+β+γ', ['L', 'α', 'β', 'γ'], [
      [0.6, 0.2, 0.2], [0.2, 0.6, 0.2], [0.2, 0.2, 0.6],
    ], '四相平面');
    const api = {
      horizontal: () => [plane],
      verticalSection: () => ({ lines: [{ name: '孤立结点', pts: [[1, 0.5]] }] }),
    };
    const checkNode = (w) => checkSection(model({ te: 0.5 }), opts(api, {
      sections: [{ p1: corners[0], p2: w }],
    }));

    expect(checkNode(center)).toEqual([]);
    expect(checkNode([0.4, 0.4, 0.2])).toEqual([]); // 四相平面边界中点。
    expect(codes(checkNode([0.1, 0.45, 0.45]))).toContain('ISOLATED_NODE');
  });

  it('H2：同一条折线合并后近水平且够长则报 info，陡或过短不报，阈值可覆盖', () => {
    const section = [{ p1: [0.9, 0.1, 0], p2: [0, 0.1, 0.9] }];
    const run = (pts, extra = {}) => checkSection(model(), opts({
      horizontal: () => [],
      verticalSection: () => ({ lines: [{ name: 'α+β+γ/β+γ', pts }] }),
    }, { sections: section, ...extra }));
    const flat = [[0.85, 0.18], [0.75, 0.182], [0.65, 0.184]];
    const stats = {};
    expect(run(flat, { stats })).toEqual([expect.objectContaining({ code: 'NEAR_HORIZONTAL', severity: 'info' })]);
    const text = stats.section.limitations.join('\n');
    expect(text).toContain('课本无定量标准，仅作视觉提示');
    expect(text).not.toContain('待确认');
    expect(text).not.toContain('待项目方');
    expect(run([[0.85, 0.1], [0.65, 0.3]])).toEqual([]);
    expect(run([[0.85, 0.18], [0.8, 0.181]])).toEqual([]);
    const mid = [[0.8, 0.1], [0.6, 0.116]];
    expect(run(mid)).toEqual([]);
    expect(codes(run(mid, { nearHMaxSlope: 0.1 }))).toContain('NEAR_HORIZONTAL');
    expect(codes(run([[0.85, 0.18], [0.8, 0.181]], { nearHMinSpan: 0.04 }))).toContain('NEAR_HORIZONTAL');
  });

  it('H2：默认截面包含 A、B、C 各为 0.1 和 0.2 的平行边', () => {
    const seen = [];
    checkSection(model(), opts({
      horizontal: () => [],
      verticalSection: (_model, p1, p2) => { seen.push([p1, p2]); return { lines: [] }; },
    }));
    for (const axis of [0, 1, 2]) for (const value of [0.1, 0.2]) {
      expect(seen.some(([p1, p2]) => p1[axis] === value && p2[axis] === value)).toBe(true);
    }
  });

  it('水平段：真正不变温度通过，普通特征温度不作为白名单', () => {
    const checkAt = (T, sectionModel = model({ te: 0.5 })) => checkSection(sectionModel, opts({
      horizontal: () => [],
      featureMarks: () => ({ special: 0.6, points: [] }),
      verticalSection: () => ({ lines: [{ name: 'L+α', pts: [[0.2, T], [0.8, T]] }] }),
    }, { sections: [{ p1: corners[0], p2: corners[1] }] }));
    expect(checkAt(0.5)).toEqual([]);
    expect(codes(checkAt(0.6))).toEqual(['HORIZONTAL_NONINVARIANT']);
    const binary = model({ lines: [{ from: [0.5, 0.5, 0], zFrom: 0.7, to: center, zTo: 0.5, reaction: 'L+α+β' }] });
    expect(checkAt(0.7, binary)).toEqual([]);
  });

  it('面积：完整三分割通过；总面积仍为 1 但两区重叠时报告', () => {
    const parts = [[corners[0], corners[1], center], [corners[1], corners[2], center], [corners[2], corners[0], center]];
    const rows = (polygons) => polygons.map((poly, i) => region(`相区${i}`, ['α'], poly, '单相'));
    const check = (polygons, extra = {}) => checkAreas(model(), opts({ horizontal: () => rows(polygons) }, {
      points: [], ...extra,
    }));
    expect(check(parts)).toEqual([]);

    const stats = {};
    const issues = check([parts[0], parts[1], parts[1]], { stats });
    expect(stats.areas.maxAreaError).toBeLessThan(1e-6);
    expect(codes(issues)).not.toContain('AREA_SUM');
    expect(codes(issues)).toContain('AREA_OVERLAP');
  });

  it('四相平面覆盖只计一次，覆盖层不能掩盖平面外的重复相区', () => {
    const plane = region('L→α+β+γ', ['L', 'α', 'β', 'γ'], [
      [0.6, 0.2, 0.2], [0.2, 0.6, 0.2], [0.2, 0.2, 0.6],
    ], '四相平面');
    const whole = region('α+β+γ', ['α', 'β', 'γ'], corners);
    const check = rows => checkAreas(model({ te: 0.5 }), opts({ horizontal: () => rows }, { points: [center] }));
    expect(check([whole, plane])).toEqual([]);
    expect(codes(check([whole, { ...whole, name: '其他' }, plane]))).toContain('AREA_OVERLAP');
  });

  it('共边相邻：相集合差一相通过，差两相时报错，点接触不算共边', () => {
    const left = [corners[0], corners[1], center];
    const right = [corners[1], corners[2], center];
    const checkRows = (rows) => checkAdjacency(model(), opts({ horizontal: () => rows }));
    expect(checkRows([
      region('α+β', ['α', 'β'], left),
      region('α+β+γ', ['α', 'β', 'γ'], right),
    ])).toEqual([]);
    expect(codes(checkRows([
      region('α+β', ['α', 'β'], left),
      region('α+γ', ['α', 'γ'], right),
    ]))).toContain('ADJACENCY_PHASES');

    const at = (b, c) => [1 - b - c, b, c];
    const southwest = [center, at(1 / 3 - 0.1, 1 / 3 - 0.05), at(1 / 3 - 0.05, 1 / 3 - 0.1)];
    const northeast = [center, at(1 / 3 + 0.1, 1 / 3 + 0.05), at(1 / 3 + 0.05, 1 / 3 + 0.1)];
    expect(checkRows([
      region('α', ['α'], southwest),
      region('β+γ+L', ['β', 'γ', 'L'], northeast),
    ])).toEqual([]);
  });

  it('冷却相序：正常序列及四相零温宽反应通过；重复相区和三相箭头零宽报错', () => {
    const w = [0.2, 0.3, 0.5];
    const checkStages = (stages) => checkCooling(model(), opts({ coolStages: () => stages }, { points: [w] }));
    expect(checkStages([
      { name: 'L', t0: 1, t1: 0.5 },
      { name: 'L→α+β+γ', t0: 0.5, t1: 0.5 },
      { name: 'α+β+γ', t0: 0.5, t1: 0 },
    ])).toEqual([]);

    const repeated = checkStages([
      { name: 'L', t0: 1, t1: 0.8 },
      { name: 'L+α', t0: 0.8, t1: 0.6 },
      { name: 'L', t0: 0.6, t1: 0 },
    ]);
    expect(codes(repeated)).toContain('COOLING_REPEAT');

    const zeroThreePhase = checkStages([
      { name: 'L→α+β', t0: 1, t1: 1 },
      { name: 'α+β', t0: 1, t1: 0 },
    ]);
    expect(codes(zeroThreePhase)).toContain('COOLING_ZERO');
  });

  it('H1：四相平面内且转变在 te 则放行；平面外或不在 te 仍报', () => {
    const poly = [[0.6, 0.2, 0.2], [0.2, 0.6, 0.2], [0.2, 0.2, 0.6]];
    const plane = region('L→α+β+γ', ['L', 'α', 'β', 'γ'], poly, '四相平面');
    const insideW = [1 / 3, 1 / 3, 1 / 3];
    const outsideW = [0.9, 0.05, 0.05];
    const atPlane = [
      { name: 'L+α+β', t0: 1, t1: 0.32 },
      { name: 'α+β+γ', t0: 0.32, t1: 0 },
    ];
    // Master limited crossings publish each side about one 0.01/2^17 step off te.
    const straddle = [
      { name: 'L+α+β', t0: 1, t1: 0.32 + 7.62939453125e-8 },
      { name: 'α+β+γ', t0: 0.32 - 7.62939453125e-8, t1: 0 },
    ];
    const elsewhere = [
      { name: 'L+α+β', t0: 1, t1: 0.5 },
      { name: 'α+β+γ', t0: 0.5, t1: 0 },
    ];
    const fixture = model({ te: 0.32 });
    const run = (w, stages, extra = {}) => checkCooling(fixture, opts({
      horizontal: (_model, T) => (Math.abs(T - 0.32) <= 1e-9 ? [plane] : []),
      coolStages: () => stages,
    }, { points: [w], ...extra }));
    const stats = {};
    expect(run(insideW, atPlane, { stats })).toEqual([]);
    expect(run(insideW, straddle)).toEqual([]);
    expect(codes(run(outsideW, atPlane))).toContain('COOLING_PHASES');
    expect(codes(run(insideW, elsewhere))).toContain('COOLING_PHASES');
    const text = stats.cooling.limitations.join('\n');
    expect(text).not.toContain('待确认');
    expect(text).not.toContain('教师确认');
    expect(text).not.toContain('allowFourPhasePlane');
  });

  it('冷却温度：缺失两端、逆向阶段和普通零长段均能检测', () => {
    const issues = checkCooling(model(), opts({ coolStages: () => [
      { name: 'L', t0: 0.9, t1: 0.95 },
      { name: 'L+α', t0: 0.95, t1: 0.95 },
      { name: 'α', t0: 0.95, t1: 0.1 },
    ] }, { points: [center] }));
    expect(codes(issues)).toEqual(expect.arrayContaining([
      'COOLING_START', 'COOLING_END', 'COOLING_DIRECTION', 'COOLING_ZERO',
    ]));
  });
});
