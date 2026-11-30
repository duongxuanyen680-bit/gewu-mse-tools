import { describe, expect, it } from 'vitest';
import {
  MODELS,
  amounts,
  barycentric,
  featureMarks,
  spaceFrameLines,
  spaceSelection,
  collinear,
  compositionOnFixedB,
  contains,
  coolStages,
  interior,
  freedom,
  fromXY,
  horizontal,
  isConvex,
  lever,
  mix,
  modelById,
  openSegmentsCross,
  labelClearance,
  liquidArcs,
  phaseVolumes,
  polygonArea,
  regionAt,
  TERNARY_ALPHA,
  TERNARY_INK,
  TERNARY_PAINT,
  TERNARY_STAGE,
  boundaryControl,
  compositionGrid,
  ternaryFill,
  sectionCell,
  tieLines,
  toXY,
  verticalPlaneColor,
  sectionLineStyle,
  pickLegendLine,
  labelTemperature,
  verticalSection,
  verticalTrace,
  weightsFromPercent,
} from './ternary.js';

const byId = Object.fromEntries(MODELS.map((item) => [item.id, item]));

function grid(n = 16) {
  const pts = [];
  for (let i = 0; i <= n; i += 1) {
    for (let j = 0; j <= n - i; j += 1) {
      const a = i / n;
      const b = j / n;
      pts.push([a, b, 1 - a - b]);
    }
  }
  return pts;
}

function onSharedEdge(point, poly) {
  const [x, y] = toXY(point);
  for (let i = 0; i < poly.length; i += 1) {
    const a = toXY(poly[i]);
    const b = toXY(poly[(i + 1) % poly.length]);
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const l2 = dx * dx + dy * dy || 1;
    let t = ((x - a[0]) * dx + (y - a[1]) * dy) / l2;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    if (Math.hypot(x - (a[0] + t * dx), y - (a[1] + t * dy)) < 1e-6) return true;
  }
  return false;
}

function interiors(model, T) {
  const rows = horizontal(model, T);
  const bad = [];
  for (const point of grid(12)) {
    const hits = rows.filter((row) => contains(point, row.polygon) && !onSharedEdge(point, row.polygon));
    if (hits.length <= 1) continue;
    bad.push({ point, n: hits.length, names: hits.map((row) => row.name) });
    if (bad.length > 6) break;
  }
  return bad;
}

describe('三元相图', () => {
  it('R-01 等边三角形往返', () => {
    const w = weightsFromPercent(30, 10, 60);
    const [x, y] = toXY(w);
    expect(Math.abs(x - 0.4)).toBeLessThan(1e-12);
    // 原站 A 在上、C 在下。y 用 (1-c)·√3/2，不再是 c·√3/2。
    expect(Math.abs(y - 0.346410)).toBeLessThan(5e-7);
    const topA = toXY([1, 0, 0]);
    const topB = toXY([0, 1, 0]);
    const bottomC = toXY([0, 0, 1]);
    expect(topA[1]).toBeGreaterThan(bottomC[1]);
    expect(topB[1]).toBeGreaterThan(bottomC[1]);
    expect(topA[0]).toBeLessThan(topB[0]);
    expect(Math.abs(topA[1] - topB[1])).toBeLessThan(1e-12);
    expect(Math.abs(bottomC[0] - 0.5)).toBeLessThan(1e-12);
    const back = fromXY(x, y);
    expect(Math.abs(back[0] - 0.3)).toBeLessThan(1e-9);
    expect(Math.abs(back[1] - 0.1)).toBeLessThan(1e-9);
    expect(Math.abs(back[2] - 0.6)).toBeLessThan(1e-9);
    expect(() => weightsFromPercent(30, 40, 40)).toThrow('三项之和要等于 100');
  });

  it('R-02 固定 w(B)=10% 的截面，结果不含质量分数', () => {
    expect(compositionOnFixedB(0.1, 0)).toEqual([0.9, 0.1, 0]);
    const mid = compositionOnFixedB(0.1, 0.5);
    expect(Math.abs(mid[0] - 0.4)).toBeLessThan(1e-12);
    expect(Math.abs(mid[1] - 0.1)).toBeLessThan(1e-12);
    expect(Math.abs(mid[2] - 0.5)).toBeLessThan(1e-12);
    const p1 = compositionOnFixedB(0.1, 0);
    const p2 = compositionOnFixedB(0.1, 0.9);
    const rows = verticalTrace(byId.insoluble, p1, p2);
    expect(rows.length).toBeGreaterThan(10);
    for (const row of rows) expect(Object.keys(row).sort()).toEqual(['name', 't']);
    const cell = sectionCell(byId.insoluble, p1, p2, 0.5, 0.8);
    expect(cell).toEqual({ t: 0.8, name: regionAt(byId.insoluble, compositionOnFixedB(0.1, 0.45), 0.8).name });
    expect(Object.keys(cell).sort()).toEqual(['name', 't']);
  });

  it('R-03 重心还原', () => {
    const P = [1, 0, 0];
    const Q = [0, 1, 0];
    const S = [0, 0, 1];
    const O = [0.2, 0.3, 0.5];
    const w = barycentric(O, [P, Q, S]);
    expect(Math.abs(w[0] - 0.2)).toBeLessThan(1e-9);
    expect(Math.abs(w[1] - 0.3)).toBeLessThan(1e-9);
    expect(Math.abs(w[2] - 0.5)).toBeLessThan(1e-9);
    expect(Math.abs(w[0] + w[1] + w[2] - 1)).toBeLessThan(1e-9);
    const back = mix(w, [P, Q, S]);
    expect(Math.abs(back[0] - 0.2)).toBeLessThan(1e-9);
    expect(Math.abs(back[1] - 0.3)).toBeLessThan(1e-9);
    expect(Math.abs(back[2] - 0.5)).toBeLessThan(1e-9);
  });

  it('直线法则和杠杆', () => {
    const phaseA = [0.8, 0.1, 0.1];
    const phaseB = [0.1, 0.8, 0.1];
    const origin = mix([0.25, 0.75], [phaseA, phaseB]);
    expect(origin[0]).toBeCloseTo(0.275, 12);
    expect(origin[1]).toBeCloseTo(0.625, 12);
    expect(collinear(phaseA, origin, phaseB)).toBe(true);
    expect(Math.abs(lever(origin, phaseA, phaseB) - 0.25)).toBeLessThan(1e-12);
    const parallel = [compositionOnFixedB(0.1, 0.1), compositionOnFixedB(0.1, 0.6)];
    expect(parallel[0][1]).toBeCloseTo(0.1, 12);
    expect(parallel[1][1]).toBeCloseTo(0.1, 12);
    const throughA = [0.2, 0.55].map((s) => mix([1 - s, s], [[1, 0, 0], [0, 2 / 3, 1 / 3]]));
    expect(Math.abs(throughA[0][1] / throughA[0][2] - throughA[1][1] / throughA[1][2])).toBeLessThan(1e-12);
  });

  it('相律', () => {
    expect(freedom(1)).toBe(3);
    expect(freedom(2)).toBe(2);
    expect(freedom(3)).toBe(1);
    expect(freedom(4)).toBe(0);
    expect(() => freedom(5)).toThrow('相数要在 1 到 4 之间');
  });

  it('R-04 互不溶三元共晶', () => {
    const model = byId.insoluble;
    const cold = horizontal(model, 0.2);
    const tri = cold.filter((row) => row.phases.length === 3);
    expect(tri).toHaveLength(1);
    expect(tri[0].f).toBe(1);
    expect(tri[0].polygon).toEqual([[1, 0, 0], [0, 1, 0], [0, 0, 1]]);
    // 二元边是两相带加纯角帽。整张三角形只剩一个相区，是把边上也画成三相的旧模型。
    expect(cold.filter((row) => row.kind === '单相')).toHaveLength(3);
    expect(cold.filter((row) => row.kind === '两相')).toHaveLength(3);
    expect(cold).toHaveLength(7);
    const atTe = horizontal(model, model.te);
    const plane = atTe.find((row) => row.kind === '四相平面');
    expect(atTe.filter((row) => row.kind === '四相平面')).toHaveLength(1);
    expect(plane.f).toBe(0);
    expect(plane.reaction).toBe('L→α+β+γ');
    expect(atTe.some((row) => row.f === 1)).toBe(false);
    const hot = horizontal(model, 0.8).map((row) => row.name);
    expect(hot).toContain('L');
    expect(hot).toContain('L+α');
    expect(regionAt(model, [0.2, 0.4, 0.4], 0.8).name).toBe('L');
    expect(regionAt(model, [0.9, 0.05, 0.05], 0.8).name).toBe('L+α');
    expect(polygonArea(isothermsArea(model, 0.8))).toBeLessThan(polygonArea(isothermsArea(model, 0.95)));
    // 示意合金，ch08 冷却叙述没有给出这组质量分数
    const alloy = [0.7, 0.2, 0.1];
    expect(regionAt(model, alloy, 0.85).name).toBe('L');
    expect(regionAt(model, alloy, 0.554).name).toBe('L+α');
    // 0.413 和 0.32 落在原站温度轴的谷线上，对应原来 0.60 和 0.53 的杠杆。
    const onValley = 0.28 + (0.1 / 0.15) * 0.2;
    expect(regionAt(model, alloy, onValley).name).toBe('L+α');
    expect(regionAt(model, alloy, 0.32).name).toBe('L+α+β');
    expect(regionAt(model, alloy, 0.2).name).toBe('α+β+γ');
    // 0.46/0.54 和 0.5625/0.0625/0.375 是 legacyValley 的 uOf，不是这条结线。
    const primary = amounts(model, alloy, onValley).fractions;
    expect(Math.abs(primary['α'] - 0.4657791282842855)).toBeLessThan(1e-9);
    expect(Math.abs(primary.L - 0.5342208717157144)).toBeLessThan(1e-9);
    const binary = amounts(model, alloy, 0.32).fractions;
    expect(Math.abs(binary['α'] - 0.5590909090909093)).toBeLessThan(1e-9);
    expect(Math.abs(binary['β'] - 0.062121212121212216)).toBeLessThan(1e-9);
    expect(Math.abs(binary.L - 0.3787878787878784)).toBeLessThan(1e-9);
    const room = amounts(model, alloy, 0.2).fractions;
    expect(Math.abs(room['α'] - 0.7)).toBeLessThan(1e-9);
    expect(Math.abs(room['β'] - 0.2)).toBeLessThan(1e-9);
    expect(Math.abs(room['γ'] - 0.1)).toBeLessThan(1e-9);
    expect(amounts(model, alloy, model.te).fractions).toBeNull();
    const names = coolStages(model, alloy).map((row) => row.name);
    expect(names).toEqual(['L', 'L+α', 'L+α+β', 'L→α+β+γ', 'α+β+γ']);
    for (const row of horizontal(model, 0.58)) {
      if (row.kind === '三相') expect(row.polygon).toHaveLength(3);
    }
    expect(model.lines).toHaveLength(3);
    expect(model.lines.every((line) => line.dir === '降温指向四相点')).toBe(true);
    expect(interiors(model, 0.8)).toEqual([]);
    expect(interiors(model, 0.38)).toEqual([]);
    expect(interiors(model, 0.18)).toEqual([]);
  });

  it('R-05 有限互溶三元共晶', () => {
    const model = byId.limited;
    const rows = horizontal(model, 0.25);
    const tri = rows.filter((row) => row.kind === '三相');
    expect(tri).toHaveLength(1);
    // [[0.8,0.1,0.1],…] 是旧的 AS/BS/GS。室温溶解度 0.03，四相三角形 0.08，0.25 落在两者之间。
    expect(tri[0].polygon).toHaveLength(3);
    for (const vertex of tri[0].polygon) {
      const minor = vertex.filter((value) => value < 0.5);
      expect(minor).toHaveLength(2);
      for (const value of minor) {
        expect(value).toBeGreaterThan(0.03);
        expect(value).toBeLessThan(0.08);
      }
    }
    expect(contains([1, 0, 0], tri[0].polygon)).toBe(false);
    expect(contains([0, 1, 0], tri[0].polygon)).toBe(false);
    expect(contains([0, 0, 1], tri[0].polygon)).toBe(false);
    expect(contains([1 / 3, 1 / 3, 1 / 3], tri[0].polygon)).toBe(true);
    expect(regionAt(model, [1, 0, 0], 0.25).name).toBe('α');
    expect(regionAt(model, [1, 0, 0], 0.25).f).toBe(3);
    expect(regionAt(model, [1 / 3, 1 / 3, 1 / 3], 0.25).f).toBe(1);
    const plane = horizontal(model, model.te).find((row) => row.f === 0);
    expect(plane.reaction).toBe('L→α+β+γ');
    expect(plane.polygon).toHaveLength(3);
    expect(regionAt(model, [1, 0, 0], model.te).name).toBe('α');
    expect(interiors(model, 0.25)).toEqual([]);
  });

  it('立体体积按相挤出，纯液相不占体积，液固界单独成带', () => {
    const shells = phaseVolumes(byId.insoluble);
    expect(shells.some((shell) => shell.name === 'L' && shell.opacityRole === 'volume')).toBe(false);
    expect(shells.some((shell) => shell.opacityRole === 'liquidus' && shell.name === 'L+α')).toBe(true);
    const plane = shells.find((shell) => shell.opacityRole === 'plane');
    expect(plane.rings).toHaveLength(1);
    for (const shell of shells) {
      const width = shell.rings[0].length;
      expect(shell.rings.every((ring) => ring.length === width && ring.every((p) => p.length === 3))).toBe(true);
    }
  });

  it('有限互溶三相区固相顶点连续，合金先被边扫过', () => {
    const model = byId.limited;
    const alloy = [0.7, 0.2, 0.1];
    let prev = null;
    for (let i = 0; i <= 13; i += 1) {
      // L+α+β 只在四相温度 0.32 和 AB 二元共晶 0.43 之间。旧轴把 0.62 映到约 0.46，三相区还没有。
      const T = 0.425 - (i * (0.425 - 0.325)) / 13;
      const tri = horizontal(model, T).find((row) => row.name === 'L+α+β');
      expect(tri).toBeTruthy();
      const solid = tri.polygon.slice(0, 2);
      if (prev) {
        for (let k = 0; k < 2; k += 1) {
          const step = Math.hypot(...solid[k].map((v, j) => v - prev[k][j]));
          expect(step).toBeLessThan(0.02);
        }
      }
      prev = solid;
    }
    const end = horizontal(model, 0.325).find((row) => row.name === 'L+α+β').polygon;
    expect(Math.abs(end[0][0] - 0.84)).toBeLessThan(0.02);
    expect(Math.abs(end[1][1] - 0.84)).toBeLessThan(0.02);
    const stages = coolStages(model, alloy);
    const tri = stages.find((row) => row.name === 'L+α+β');
    expect(tri).toBeTruthy();
    const after = stages[stages.indexOf(tri) + 1];
    expect(after.name).not.toBe('L+α+β');
    // 刚被三相三角形扫到的那一档，合金贴在边上。冷端已经走进三角形内部。
    const entered = tri.t0;
    const poly = horizontal(model, entered).find((row) => row.name === 'L+α+β').polygon;
    expect(contains(alloy, poly)).toBe(true);
    const weights = barycentric(alloy, poly);
    expect(Math.min(...weights)).toBeLessThan(0.08);
  });

  it('网格上每点一个相区，冷却每次只增减一个相', () => {
    const alloy = [0.7, 0.2, 0.1];
    for (const model of MODELS) {
      const sets = model.buttons.map((T) => geometrySignature(horizontal(model, T)));
      expect(new Set(sets).size).toBe(model.buttons.length);
      if (model.te != null) {
        const onPlane = model.buttons.filter((T) => Math.abs(T - model.te) < 1e-9);
        expect(onPlane).toHaveLength(1);
        expect(model.buttons.filter((T) => Math.abs(T - model.te) >= 1e-9).every((T) => Math.abs(T - model.te) > 0.04)).toBe(true);
      }
      for (let k = 0; k <= 100; k += 1) {
        const T = k / 100;
        for (let i = 0; i <= 100; i += 1) {
          for (let j = 0; j <= 100 - i; j += 1) {
            const w = [i / 100, j / 100, (100 - i - j) / 100];
            const hit = regionAt(model, w, T);
            expect(hit).toBeTruthy();
            if (T === 1) expect(hit.name).toBe('L');
            if (T === 0) expect(hit.phases.includes('L')).toBe(false);
          }
        }
      }
      expect(regionAt(model, alloy, 1).name).toBe('L');
      for (let k = 1; k <= 100; k += 1) {
        expect(regionAt(model, alloy, 1 - k / 100).name).not.toBe('无');
      }
      expect(stageJumps(model, alloy), model.id).toBe(0);
      for (let i = 0; i <= 16; i += 1) {
        for (let j = 0; j <= 16 - i; j += 1) {
          const w = [i / 16, j / 16, (16 - i - j) / 16];
          let before = regionAt(model, w, 1).name;
          let skipped = false;
          for (let k = 1; k <= 100; k += 1) {
            const T = 1 - k / 100;
            const hit = regionAt(model, w, T);
            const name = hit.name;
            const painted = horizontal(model, T).find((row) => contains(w, row.polygon));
            expect(hit).toBe(painted);
            const pack = amounts(model, w, T);
            expect(pack.name).toBe(name);
            if (hit.kind === '单相') expect(pack.fractions[hit.phases[0]]).toBe(1);
            if (hit.kind === '三相' && hit.polygon.length === 3) {
              const sum = Object.values(pack.fractions).reduce((acc, v) => acc + v, 0);
              expect(Math.abs(sum - 1)).toBeLessThan(1e-6);
            }
            if (hit.kind === '四相平面') expect(pack.fractions).toBeNull();
            const jump = phaseDelta(before, name);
            const reaction = before.includes('→') || name.includes('→');
            // 二元边上没有三元三相区可停。组元为 0 的点按二元反应变相；谷线豁免仍只给两个共晶模型。
            const edge = Math.min(...w) <= 1e-9 || ((model.id === 'insoluble' || model.id === 'limited') && onMonovariant(w));
            if (!(jump <= 1 || reaction || edge)) skipped = true;
            before = name;
          }
          if (skipped) {
            // 有限互溶三条角平分线只在溶解度顶点碰上三相三角形，射线内部没有两相区。
            const ray = model.id === 'limited' && [
              [0.0625, 0.0625, 0.875],
              [0.0625, 0.875, 0.0625],
              [0.875, 0.0625, 0.0625],
            ].some((point) => point.every((value, index) => Math.abs(value - w[index]) < 1e-12));
            expect(stageJumps(model, w), `${model.id} ${w.join(',')}`).toBe(ray ? 1 : 0);
          }
        }
      }
    }
  }, 60000);

  it('冷却路径落在相区里，内部成分不跳相', () => {
    const alloy = [0.7, 0.2, 0.1];
    for (const model of MODELS) {
      const points = [alloy];
      for (let i = 1; i < 16; i += 1) {
        for (let j = 1; j < 16 - i; j += 1) points.push([i / 16, j / 16, (16 - i - j) / 16]);
      }
      let jumps = 0;
      for (const w of points) {
        const stages = coolStages(model, w);
        expect(stages[0].name, model.id).toBe('L');
        for (let s = 0; s < stages.length; s += 1) {
          const stage = stages[s];
          for (const probe of [stage.t0, stage.t1]) {
            const hit = regionAt(model, w, probe);
            expect(hit, `${model.id} ${stage.name} @${probe}`).toBeTruthy();
            expect(hit.name).toBe(stage.name);
            expect(contains(w, hit.polygon)).toBe(true);
          }
          if (s === 0) continue;
          const prev = stages[s - 1].name;
          const reaction = prev.includes('→') || stage.name.includes('→');
          // 二元边和共晶谷线上没有三元三相区可停，跟网格冷却测试同一条豁免。
          const valley = Math.min(...w) <= 1e-9 || ((model.id === 'insoluble' || model.id === 'limited') && onMonovariant(w));
          const hidden = openBetween(model, w, stages[s - 1].t1, stage.t0, prev, stage.name);
          if (!reaction && !valley && (hidden || phaseDelta(prev, stage.name) > 1)) jumps += 1;
        }
      }
      // 有限互溶三条角平分线 [s,s,1-2s] 从单相直接进入 α+β+γ，各算一跳。
      const allowed = model.id === 'limited' ? 3 : 0;
      expect(jumps, model.id).toBe(allowed);
    }
  }, 30000);

  it('相差一相的窄区要补上，边界平局不占一个阶段', () => {
    const valley = coolStages(byId.insoluble, [0.25, 0.375, 0.375]);
    expect(valley.some((row) => row.name === 'L+β' && row.t0 - row.t1 < 1e-4)).toBe(false);
  });

  it('相律接触：相邻相区的相集合只差一个相', () => {
    const tempsOf = (model) => {
      const temps = new Set(model.buttons);
      for (let k = 1; k <= 19; k += 1) temps.add(k / 20);
      return [...temps].filter((T) => model.te == null || Math.abs(T - model.te) > 1e-9).sort((a, b) => a - b);
    };
    for (const model of MODELS) {
      for (const T of tempsOf(model)) {
        const bad = contactViolations(model, T);
        expect(bad, `${model.id} T=${T}`).toEqual([]);
      }
    }
  }, 60000);

  it('等温截面由结线三角形和贴角单相拼出', () => {
    const alloy = [0.7, 0.2, 0.1];
    const corners = { α: [1, 0, 0], β: [0, 1, 0], γ: [0, 0, 1], L: [0, 0, 1] };
    const pure = { α: corners.α, β: corners.β, γ: corners.γ };
    const binary = {
      'α+β': [corners.α, corners.β],
      'β+γ': [corners.β, corners.γ],
      'α+γ': [corners.α, corners.γ],
    };
    const close = (p, q) => p && q.every((value, index) => Math.abs(p[index] - value) < 1e-9);
    // 推论。顶点数少于 3 只允许 insoluble 的本相角点或对应二元边，其余失败。
    // REVIEW-827.md「第23轮复核 c8bf374 2026-10-20」（L1364）。ch08 L172、L207、L211、L231，ch07 L318。
    const expectDegenerate = (model, T, row) => {
      const where = `${model.id} ${T} ${row.kind} ${row.name}`;
      expect(model.id, where).toBe('insoluble');
      const point = pure[row.name];
      const edge = binary[row.name];
      if (row.kind === '单相' && point) {
        expect(row.polygon, where).toHaveLength(1);
        expect(close(row.polygon[0], point), `${where} ${JSON.stringify(row.polygon)}`).toBe(true);
        return;
      }
      if (row.kind === '两相' && edge) {
        expect(row.polygon, where).toHaveLength(2);
        const [a, b] = edge;
        const [p, q] = row.polygon;
        const match = (close(p, a) && close(q, b)) || (close(p, b) && close(q, a));
        expect(match, `${where} ${JSON.stringify(row.polygon)}`).toBe(true);
        return;
      }
      expect(`${row.kind}:${row.name}`, where).toBe('单相角点或两相二元边');
    };
    for (const model of MODELS) {
      const seen = new Set();
      for (const T of model.buttons) {
        const rows = horizontal(model, T);
        const byName = new Map();
        for (const row of rows) {
          if (row.polygon.length >= 3) {
            expect(polygonArea(row.polygon), `${model.id} ${T} ${row.name}`).toBeGreaterThan(0);
          } else {
            expectDegenerate(model, T, row);
          }
          const list = byName.get(row.name) || [];
          list.push(row);
          byName.set(row.name, list);
          if (row.kind === '三相') {
            expect(row.polygon, `${model.id} ${T} ${row.name}`).toHaveLength(3);
            expect(collinearErrorPx(row.polygon)).toBeLessThan(0.5);
          }
          if (row.kind === '单相' && row.name !== 'L' && row.polygon.length >= 3) {
            // 液相线朝液相凹进去。α、β、γ 仍保持凸。撑开二元边上的尖角会挖出空洞。
            expect(isConvex(row.polygon), `${model.id} ${T} ${row.name}`).toBe(true);
          } else if (row.kind === '单相' && row.name !== 'L') {
            expectDegenerate(model, T, row);
          }
          expect(maxShortTurn(row.polygon), `${model.id} ${T} ${row.name}`).toBeLessThan(15);
        }
        for (const [name, list] of byName) expect(list, `${model.id} ${T} ${name}`).toHaveLength(1);
        const hit = regionAt(model, alloy, T);
        const pack = amounts(model, alloy, T);
        expect(pack.name).toBe(hit.name);
        if (hit.kind === '单相') expect(pack.fractions[hit.phases[0]]).toBe(1);
        if (hit.kind === '三相' && hit.polygon.length === 3) {
          const sum = Object.values(pack.fractions).reduce((acc, v) => acc + v, 0);
          expect(Math.abs(sum - 1)).toBeLessThan(1e-6);
        }
        if (hit.kind === '四相平面') expect(pack.fractions).toBeNull();
        seen.add(geometrySignature(rows));
      }
      expect(seen.size).toBe(model.buttons.length);
      if (model.te != null) {
        const plane = horizontal(model, model.te).find((row) => row.f === 0);
        expect(plane.label).toBe('L+α+β+γ');
        expect(plane.vertexLabels).toHaveLength(plane.polygon.length);
        expect(model.buttons.some((T) => model.te - T > 0.04 && model.te - T <= 0.12)).toBe(true);
        expect(model.buttons.some((T) => T - model.te > 0.04 && T - model.te < 0.12)).toBe(true);
      }
    }
  });

  it('相色和透明度照原站源码，字和底对比度至少 4.5', () => {
    expect(ternaryFill('α')).toBe('#219e8f');
    expect(ternaryFill('L')).toBe('#94a9ba');
    expect(ternaryFill('L+α+β+γ')).toBe('#c54c52');
    expect(ternaryFill('L+α+β→γ')).toBe('#c54c52');
    expect(ternaryFill('L+α→β+γ')).toBe('#c54c52');
    // L+γ+α 和 γ+α 是同一套相，只是模型把 CA 边写成了另一种顺序。色相用已有的 L+α+γ、α+γ。
    expect(ternaryFill('L+γ+α')).toBe(ternaryFill('L+α+γ'));
    expect(ternaryFill('γ+α')).toBe(ternaryFill('α+γ'));
    expect(TERNARY_ALPHA).toMatchObject({
      liquidus: 0.78,
      liquidusSelected: 0.94,
      liquidusContour: 0.16,
      volume: 0.085,
      volumeSelected: 0.34,
      volumeOnly: 0.56,
      liquidVolume: 0,
      edge: 0.3,
      edgeSelected: 0.9,
      sectionFill: 0.32,
      sectionStroke: 0.78,
      sectionPlane: 0.12,
      verticalPlane: 0.13,
      grid: 0.48,
    });
    const names = ['L', 'α', 'β', 'γ', 'α+β', 'α+γ', 'β+γ', 'L+α', 'L+β', 'L+γ', 'L+α+β', 'L+α+γ', 'L+β+γ', 'α+β+γ', 'L+α+β+γ'];
    for (const theme of ['light', 'dark']) {
      for (const name of names) {
        const bg = composite(hexRgb(ternaryFill(name)), TERNARY_PAINT.sectionFill, hexRgb(TERNARY_STAGE[theme]));
        expect(contrast(bg, hexRgb(TERNARY_INK[theme])), `${theme} ${name}`).toBeGreaterThanOrEqual(4.5);
      }
    }
    const lines = compositionGrid();
    expect(lines).toHaveLength(27);
    for (const [p, q] of lines) {
      expect(p.reduce((s, v) => s + v, 0)).toBeCloseTo(1);
      expect(q.reduce((s, v) => s + v, 0)).toBeCloseTo(1);
      const fixed = [0, 1, 2].filter((k) => Math.abs(p[k] - q[k]) < 1e-9);
      expect(fixed.length).toBeGreaterThanOrEqual(1);
    }
    expect(boundaryControl([0.5, 0.5, 0], [0.2, 0.8, 0], [0.4, 0.4, 0.2])).toBeNull();
    const host = [0.55, 0.25, 0.2];
    const a = [0.3, 0.2, 0.5];
    const b = [0.3, 0.5, 0.2];
    const q = boundaryControl(a, b, host);
    const mid = a.map((v, i) => (v + b[i]) / 2);
    const dist = (p, c) => Math.hypot(...toXY(p).map((v, i) => v - toXY(c)[i]));
    expect(dist(q, host)).toBeGreaterThan(dist(mid, host));
  });

  it('相区标签锚点在区内，大区离边界不少于 6px', () => {
    const whole = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    const big = labelClearance(whole);
    expect(contains(big.point, whole)).toBe(true);
    expect(big.px).toBeGreaterThan(6);
    const tiny = [[0.5, 0.25, 0.25], [0.52, 0.24, 0.24], [0.51, 0.26, 0.23]];
    const small = labelClearance(tiny);
    expect(contains(small.point, tiny)).toBe(true);
    expect(small.px).toBeLessThan(6);
  });

  it('四相温度的平面是一整块，内部点不再被三相三角形切开', () => {
    for (const id of ['insoluble', 'limited']) {
      const model = byId[id];
      const at = horizontal(model, model.te);
      const marker = at.find((row) => row.kind === '四相平面');
      const inside = at.filter((row) => row.kind === '三相' && row.polygon.every((p) => contains(p, marker.polygon)));
      expect(inside, id).toEqual([]);
    }
  });

  it('垂直截面按灰面加相界画，五个模型的截面线里没有底色、越界色和跳档', () => {
    // 原站独立垂直截面是字色 0.13 的灰面，上面只描相区交线，不按相区铺色。
    // 第十、十一轮用带状采样再 padSeal 封口。补丁会涂出界，固定 B=10% 仍留白。
    // 这里按像素中心问 regionAt。离相界 2px 以外不能画到相色线。相界 2px 以内要有线。
    // 页面底色有没有露出来，这个栅格没有颜色，改在截图里数。
    const cuts = [
      ['A-B', [1, 0, 0], [0, 1, 0]],
      ['B-C', [0, 1, 0], [0, 0, 1]],
      ['A-C', [1, 0, 0], [0, 0, 1]],
      ['B=10%', [0.9, 0.1, 0], [0, 0.1, 0.9]],
      ['A=20%', [0.2, 0.8, 0], [0.2, 0, 0.8]],
    ];
    const plotW = 460;
    const plotH = 500;
    const distSeg = (px, py, ax, ay, bx, by) => {
      const dx = bx - ax;
      const dy = by - ay;
      const l2 = dx * dx + dy * dy || 1;
      let u = ((px - ax) * dx + (py - ay) * dy) / l2;
      if (u < 0) u = 0;
      else if (u > 1) u = 1;
      return Math.hypot(px - (ax + u * dx), py - (ay + u * dy));
    };
    const bucketOf = (segs) => {
      const cell = 8;
      const buckets = new Map();
      const put = (ix, iy, seg) => {
        const key = `${ix},${iy}`;
        let list = buckets.get(key);
        if (!list) buckets.set(key, list = []);
        list.push(seg);
      };
      for (const seg of segs) {
        const x0 = Math.floor(Math.min(seg[0], seg[2]) / cell) - 1;
        const x1 = Math.floor(Math.max(seg[0], seg[2]) / cell) + 1;
        const y0 = Math.floor(Math.min(seg[1], seg[3]) / cell) - 1;
        const y1 = Math.floor(Math.max(seg[1], seg[3]) / cell) + 1;
        for (let iy = y0; iy <= y1; iy += 1) {
          for (let ix = x0; ix <= x1; ix += 1) put(ix, iy, seg);
        }
      }
      return (px, py) => {
        const ix = Math.floor(px / cell);
        const iy = Math.floor(py / cell);
        let best = Infinity;
        const list = buckets.get(`${ix},${iy}`) || [];
        for (const seg of list) {
          const d = distSeg(px, py, seg[0], seg[1], seg[2], seg[3]);
          if (d < best) best = d;
        }
        return best;
      };
    };
    for (const theme of ['light', 'dark']) {
      const stage = hexRgb(TERNARY_STAGE[theme]);
      const plane = verticalPlaneColor(theme);
      expect(plane, theme).not.toEqual(stage);
      const ink = theme === 'dark' ? [0xd7, 0xe3, 0xed] : [0x26, 0x32, 0x38];
      expect(plane).toEqual(composite(ink, TERNARY_ALPHA.verticalPlane, stage));
    }
    for (const model of MODELS) {
      for (const [label, p1, p2] of cuts) {
        const section = verticalSection(model, p1, p2);
        expect(section.plane, `${model.id} ${label}`).toBe(true);
        const { ss, ts } = section;
        const names = ts.map((t) => ss.map((s) => {
          const w = mix([1 - s, s], [p1, p2]);
          return regionAt(model, w, t)?.name || '无';
        }));
        const segs = [];
        const bounds = [];
        for (const line of section.lines) {
          for (let i = 1; i < line.pts.length; i += 1) {
            const [s0, t0] = line.pts[i - 1];
            const [s1, t1] = line.pts[i];
            segs.push([s0 * plotW, (1 - t0) * plotH, s1 * plotW, (1 - t1) * plotH]);
            const ds = Math.abs(s1 - s0);
            const dt = Math.abs(t1 - t0);
            const frame = s0 < 0.002 || s0 > 0.998 || s1 < 0.002 || s1 > 0.998;
            if (frame || ds >= 0.004 || dt <= 0.021) continue;
            const prev = line.pts[i - 2];
            const next = line.pts[i + 1];
            const wall = (prev && Math.abs(prev[0] - s0) < 0.004 && Math.abs(prev[1] - t0) > 0.012)
              || (next && Math.abs(next[0] - s1) < 0.004 && Math.abs(next[1] - t1) > 0.012);
            expect(wall, `${model.id} ${label} ${line.name} 台阶 ΔT=${dt.toFixed(3)}`).toBe(true);
          }
        }
        for (let j = 0; j < ts.length; j += 1) {
          const y = (1 - ts[j]) * plotH;
          for (let i = 0; i < ss.length; i += 1) {
            if (i + 1 < ss.length && names[j][i] !== names[j][i + 1]) {
              bounds.push([ss[i] * plotW, y, ss[i + 1] * plotW, y]);
            }
            if (j + 1 < ts.length && names[j][i] !== names[j + 1][i]) {
              const x = ss[i] * plotW;
              bounds.push([x, y, x, (1 - ts[j + 1]) * plotH]);
            }
          }
        }
        const nearestLine = bucketOf(segs);
        const nearestBound = bucketOf(bounds);
        let far = 0;
        let off = 0;
        const W = 230;
        const H = 250;
        for (let y = 0; y < H; y += 1) {
          const py = ((y + 0.5) / H) * plotH;
          for (let x = 0; x < W; x += 1) {
            const px = ((x + 0.5) / W) * plotW;
            if (nearestBound(px, py) <= 2) continue;
            far += 1;
            if (nearestLine(px, py) <= 0.75) off += 1;
          }
        }
        let edges = 0;
        let missed = 0;
        for (const seg of bounds) {
          edges += 1;
          const px = (seg[0] + seg[2]) / 2;
          const py = (seg[1] + seg[3]) / 2;
          if (nearestLine(px, py) > 2) missed += 1;
        }
        expect(off / far, `${model.id} ${label} 界外相色 ${off}/${far}`).toBeLessThan(0.005);
        expect(missed / edges, `${model.id} ${label} 相界没画到 ${missed}/${edges}`).toBeLessThan(0.005);
      }
    }
  }, 60000);

  it('默认 A–B 垂直截面的相界没有同一成分上的温度台阶', () => {
    // 图 8.8 的相界随成分连续。旧画法在相名序列变化时把上一条的成分冻住，
    // 再拉到下一档温度，形成孤立竖边，ΔT = 1/36 ≈ 0.0278。
    // 取样步长是 0.02。阈值 0.021 盖住这一步的浮点，仍小于 1/36。
    // 纯组元框落在二分交点 0.002 以内。有限互溶的溶解度在共晶温度以下是竖直线，
    // 相邻边同成分，那是直线相界，不是一档台阶。四相不变线是水平的，ΔT ≈ 0，允许。
    // 单点缺口：邻居成分差 < 0.08（这段相界本来差不多直），中间点偏离弦超过 0.025。
    // 五个模型、步长 0.02 的相邻弦里，大于 0.02 的只有包晶 α+β|β。
    // 座位把顶点压到 AB 边上，T=0.58 偏离 0.046，抹平一次后 T=0.60 还留下 0.029。
    // 0.025 盖住浮点，共晶尖角两侧成分差 ≥ 0.08 不抹。两侧多边形必须共用这条界。
    const frame = (s) => s < 0.002 || s > 1 - 0.002;
    const vertical = (a, b) => Math.abs(a[0] - b[0]) < 1e-3 && Math.abs(a[1] - b[1]) > 0.021;
    const sAt = (pts, t) => {
      const hits = [];
      for (let i = 1; i < pts.length; i += 1) {
        const [s0, t0] = pts[i - 1];
        const [s1, t1] = pts[i];
        if ((t0 - t) * (t1 - t) > 0 || Math.abs(t1 - t0) < 1e-9) continue;
        const s = s0 + ((s1 - s0) * (t - t0)) / (t1 - t0);
        if (s > 0.7 && s < 0.99) hits.push(s);
      }
      return hits;
    };
    for (const model of MODELS) {
      const lines = verticalSection(model, [1, 0, 0], [0, 1, 0]).lines;
      expect(lines.length).toBeGreaterThan(0);
      for (const shape of lines) {
        const pts = shape.pts;
        for (let i = 0; i < pts.length - 1; i += 1) {
          const a = pts[i];
          const b = pts[i + 1];
          if (!vertical(a, b) || frame(a[0])) continue;
          const prev = pts[i - 1];
          const next = pts[i + 2];
          const wall = (prev && vertical(prev, a)) || (next && vertical(b, next));
          expect(wall, `${model.id} ${shape.name} 孤立竖边 ΔT=${Math.abs(a[1] - b[1])}`).toBe(true);
        }
        for (let i = 0; i < pts.length - 2; i += 1) {
          const p = pts[i];
          const q = pts[i + 1];
          const r = pts[i + 2];
          if ((q[1] - p[1]) * (r[1] - q[1]) <= 0) continue;
          const span = r[1] - p[1];
          if (Math.abs(span) < 1e-6 || Math.abs(p[0] - r[0]) >= 0.08) continue;
          const expected = p[0] + ((r[0] - p[0]) * (q[1] - p[1])) / span;
          const gap = Math.abs(q[0] - expected);
          expect(gap <= 0.025, `${model.id} ${shape.name} 缺口 ${gap.toFixed(3)}`).toBe(true);
        }
      }
    }
  }, 30000);

  it('垂直截面的相区接到四相温度，中间不留空带', () => {
    // 图 8.8 的液相面和水平不变线是相邻相区的公共边。
    // 旧画法在四相温度丢掉一档，A–B 上留下约 0.04 的空带。
    // 相名在 te 上下换掉时，交线必须经过这一点，距离不超过 0.012。
    const near = (lines, s, t) => lines.some((line) => line.pts.some((point, i) => {
      if (!i) return false;
      const [s0, t0] = line.pts[i - 1];
      const [s1, t1] = point;
      const dx = s1 - s0;
      const dy = t1 - t0;
      const l2 = dx * dx + dy * dy || 1;
      let u = ((s - s0) * dx + (t - t0) * dy) / l2;
      if (u < 0) u = 0;
      else if (u > 1) u = 1;
      return Math.hypot(s - (s0 + u * dx), t - (t0 + u * dy)) <= 0.012;
    }));
    for (const model of MODELS) {
      if (model.te == null) continue;
      const p1 = [1, 0, 0];
      const p2 = [0, 1, 0];
      const lines = verticalSection(model, p1, p2).lines;
      const holes = [];
      for (const s of [0.15, 0.5, 0.85]) {
        const above = sectionCell(model, p1, p2, s, Math.min(1, model.te + 0.02)).name;
        const at = sectionCell(model, p1, p2, s, model.te).name;
        const below = sectionCell(model, p1, p2, s, Math.max(0, model.te - 0.02)).name;
        if (at === above && at === below) continue;
        if (!near(lines, s, model.te)) holes.push(`${s} ${below}/${at}/${above}`);
      }
      expect(holes, model.id).toEqual([]);
    }
  }, 30000);

  it('垂直截面梯形内部没有背景色像素，相界相邻温度也不跳档', () => {
    // 灰面盖住整幅矩形，底色像素由上面的矩阵测试按五个截面线计数。
    // 这里锁 A–B：相界上 |Δs| < 0.04 时温度不能一次跳过 0.021。
    for (const model of MODELS) {
      const section = verticalSection(model, [1, 0, 0], [0, 1, 0]);
      expect(section.plane, model.id).toBe(true);
      expect(section.lines.length, model.id).toBeGreaterThan(0);
      let worst = 0;
      for (const shape of section.lines) {
        const chain = shape.pts;
        for (let i = 1; i < chain.length; i += 1) {
          const a = chain[i - 1];
          const b = chain[i];
          if (a[0] < 0.002 || a[0] > 0.998 || b[0] < 0.002 || b[0] > 0.998) continue;
          const jump = Math.abs(b[1] - a[1]);
          if (Math.abs(b[0] - a[0]) < 0.04) worst = Math.max(worst, jump);
        }
      }
      expect(worst <= 0.021, `${model.id} 相界温度跳变 ${worst.toFixed(3)}`).toBe(true);
    }
  }, 30000);

  it('垂直截面贴着纯组元墙没有凹口', () => {
    // 旧封口在纯组元墙留下凹口。相名贴着墙换掉时，交线要画到 s=0.004 或 0.996。
    const near = (lines, s, t) => lines.some((line) => line.pts.some((point, i) => {
      if (!i) return false;
      const [s0, t0] = line.pts[i - 1];
      const [s1, t1] = point;
      const dx = s1 - s0;
      const dy = t1 - t0;
      const l2 = dx * dx + dy * dy || 1;
      let u = ((s - s0) * dx + (t - t0) * dy) / l2;
      if (u < 0) u = 0;
      else if (u > 1) u = 1;
      return Math.hypot(s - (s0 + u * dx), t - (t0 + u * dy)) <= 0.012;
    }));
    for (const model of MODELS) {
      const p1 = [1, 0, 0];
      const p2 = [0, 1, 0];
      const lines = verticalSection(model, p1, p2).lines;
      const holes = [];
      for (const s of [0.004, 0.996]) {
        let prev = sectionCell(model, p1, p2, s, 0).name;
        for (let k = 1; k <= 100; k += 1) {
          const t = k / 100;
          const next = sectionCell(model, p1, p2, s, t).name;
          if (next !== prev && !near(lines, s, (t + (k - 1) / 100) / 2)) holes.push(`${s},${t.toFixed(2)} ${prev}/${next}`);
          prev = next;
        }
      }
      expect(holes, model.id).toEqual([]);
    }
  }, 30000);

  it('互不溶 B=10% 谷线两侧液相线在交汇点连续', () => {
    // 两条液相线在截面中点的谷线上相接。缩成一点的三相弦不该横在交汇点下面。
    // 交汇点前后的折线偏离两端弦超过 0.012，就是缺口。
    const model = modelById('insoluble');
    const lines = verticalSection(model, [0.9, 0.1, 0], [0, 0.1, 0.9]).lines;
    const bars = [];
    for (const line of lines) {
      for (let i = 1; i < line.pts.length; i += 1) {
        const a = line.pts[i - 1];
        const b = line.pts[i];
        if (Math.abs(a[1] - b[1]) > 1e-6) continue;
        const s0 = Math.min(a[0], b[0]);
        const s1 = Math.max(a[0], b[0]);
        if ((s1 - s0) * 460 < 8) continue;
        if (Math.abs(a[1] - model.te) < 1e-6) continue;
        bars.push(`${line.name}@${a[1].toFixed(3)} ${s0.toFixed(3)}-${s1.toFixed(3)}`);
      }
    }
    const lowPoint = (name) => {
      let best = null;
      for (const line of lines) {
        if (line.name !== name) continue;
        for (const p of line.pts) {
          if (p[1] < 0.35 || p[1] > 0.55) continue;
          if (!best || p[1] < best[1] - 1e-9) best = p;
        }
      }
      return best;
    };
    const left = lowPoint('L+α');
    const right = lowPoint('L+γ');
    // 交汇在 e3→E 和 B=10% 的交点，不是对称谷线的 s=0.5。
    expect(left && right && Math.abs(left[0] - right[0]) < 0.01, '两侧不在同一成分').toBe(true);
    expect(Math.abs(left[1] - right[1]) < 0.01, '两侧交汇温度').toBe(true);
    const meet = (left[0] + right[0]) / 2;
    const straddling = bars.filter((bar) => {
      const match = bar.match(/([\d.]+)-([\d.]+)$/);
      return match && Number(match[1]) < meet - 0.002 && Number(match[2]) > meet + 0.002;
    });
    expect(straddling, '交汇点下的水平弦').toEqual([]);
    const gaps = [];
    for (const line of lines) {
      const pts = line.pts;
      for (let i = 1; i < pts.length - 1; i += 1) {
        const a = pts[i - 1];
        const b = pts[i];
        const c = pts[i + 1];
        if (Math.abs(b[1] - left[1]) > 0.03) continue;
        const span = c[1] - a[1];
        if (Math.abs(span) < 1e-6 || Math.abs(span) > 0.02) continue;
        if (Math.abs(c[0] - a[0]) > 0.15) continue;
        const expected = a[0] + ((c[0] - a[0]) * (b[1] - a[1])) / span;
        const gap = Math.abs(b[0] - expected);
        if (gap > 0.012) gaps.push(`${line.name} T=${b[1].toFixed(3)} 偏离 ${gap.toFixed(3)}`);
      }
    }
    expect(gaps, '交汇点缺口').toEqual([]);
  }, 30000);

  it('互不溶和有限互溶 B=10% 液相线随降温收到谷线，折点不超过 1px', () => {
    const px = 1 / 460;
    for (const id of ['insoluble', 'limited']) {
      const lines = verticalSection(modelById(id), [0.9, 0.1, 0], [0, 0.1, 0.9]).lines;
      const lows = (name) => lines.filter((line) => line.name === name).map((line) => ({
        line,
        low: line.pts.reduce((best, point) => (point[1] < best[1] - 1e-9 ? point : best), line.pts[0]),
      }));
      // 同一名字可以有靠边的另一条界。谷线是彼此最靠近的那一对最低点。
      let pair = null;
      for (const left of lows('L+α')) {
        for (const right of lows('L+γ')) {
          const score = Math.abs(left.low[0] - right.low[0]) + Math.abs(left.low[1] - right.low[1]);
          if (!pair || score < pair.score) pair = { left, right, score };
        }
      }
      const left = pair.left.line;
      const right = pair.right.line;
      const meetL = pair.left.low;
      const meetR = pair.right.low;
      expect(Math.abs(meetL[1] - meetR[1]), `${id} 交汇温度`).toBeLessThan(1e-6);
      // s=0.5 是对称谷线留下的。两条液相线要在同一点相接，折点阈值仍是 1px。
      expect(Math.abs(meetL[0] - meetR[0]), `${id} 交汇分开`).toBeLessThan(id === 'insoluble' ? 0.002 : 0.006);
      for (const [line, end] of [[left, meetL], [right, meetR]]) {
        const pts = [...line.pts].sort((a, b) => b[1] - a[1]);
        const backs = [];
        const kinks = [];
        for (let i = 1; i < pts.length; i += 1) {
          const prev = Math.abs(pts[i - 1][0] - end[0]);
          const cur = Math.abs(pts[i][0] - end[0]);
          if (cur > prev + 1e-4) backs.push(`T=${pts[i][1].toFixed(3)} 远离 ${((cur - prev) * 460).toFixed(2)}px`);
          if (i >= pts.length - 1) continue;
          const a = pts[i - 1];
          const b = pts[i];
          const c = pts[i + 1];
          const span = c[1] - a[1];
          if (Math.abs(span) < 1e-9) continue;
          const expected = a[0] + ((c[0] - a[0]) * (b[1] - a[1])) / span;
          const gap = Math.abs(b[0] - expected);
          if (gap > px) kinks.push(`T=${b[1].toFixed(3)} 偏离 ${(gap * 460).toFixed(2)}px`);
        }
        expect(backs, `${id} ${line.name} 折返`).toEqual([]);
        expect(kinks, `${id} ${line.name} 折点`).toEqual([]);
      }
    }
  }, 30000);

  it('垂直截面折线没有碎线和小环', () => {
    // 相界是切线和 horizontal 多边形的交点。短于 8px 的碎线、两端重合的小环在这里不过。
    // 发夹、折返、锯齿和原站条数还跟着冷却顶点走，这轮不锁。
    const plotW = 460;
    const plotH = 500;
    const cuts = [
      ['A-B', [1, 0, 0], [0, 1, 0]],
      ['B-C', [0, 1, 0], [0, 0, 1]],
      ['A-C', [1, 0, 0], [0, 0, 1]],
      ['B=10%', [0.9, 0.1, 0], [0, 0.1, 0.9]],
      ['A=20%', [0.2, 0.8, 0], [0.2, 0, 0.8]],
    ];
    let shorts = 0;
    let rings = 0;
    for (const model of MODELS) {
      for (const [, p1, p2] of cuts) {
        const lines = verticalSection(model, p1, p2).lines;
        for (const line of lines) {
          const pts = line.pts;
          let length = 0;
          for (let i = 1; i < pts.length; i += 1) {
            const x0 = pts[i - 1][0] * plotW;
            const y0 = (1 - pts[i - 1][1]) * plotH;
            const x1 = pts[i][0] * plotW;
            const y1 = (1 - pts[i][1]) * plotH;
            length += Math.hypot(x1 - x0, y1 - y0);
          }
          if (length < 8) shorts += 1;
          const ends = Math.hypot((pts[0][0] - pts[pts.length - 1][0]) * plotW, (pts[0][1] - pts[pts.length - 1][1]) * plotH);
          if (pts.length > 3 && ends < 2) {
            let area = 0;
            for (let i = 1; i < pts.length; i += 1) {
              const x0 = pts[i - 1][0] * plotW;
              const y0 = (1 - pts[i - 1][1]) * plotH;
              const x1 = pts[i][0] * plotW;
              const y1 = (1 - pts[i][1]) * plotH;
              area += x0 * y1 - x1 * y0;
            }
            if (Math.abs(area) / 2 < 20) rings += 1;
          }
        }
      }
    }
    expect(shorts).toBe(0);
    expect(rings).toBe(0);
  }, 90000);

  it('立体相区列表把 L+α 放在 α+β+γ 前面，未选时默认 L+α', () => {
    const names = spaceSelection(['α+β+γ', 'L+β', 'L+α'], null);
    expect(names).toBe('L+α');
    expect(spaceSelection(['L+α', 'α+β+γ'], 'α+β+γ')).toBe('α+β+γ');
  });

  it('立体图没有通高的三棱柱棱，也没有顶面三角框', () => {
    for (const model of MODELS) {
      const frame = spaceFrameLines(model);
      const marks = featureMarks(model);
      expect(frame.cap, model.id).toEqual([]);
      expect(frame.floor, model.id).toHaveLength(3);
      for (const seg of frame.floor) {
        expect(seg.a[2]).toBe(0);
        expect(seg.b[2]).toBe(0);
        expect(seg.opacity).toBe(0.48);
        expect(seg.ink).toBe('grid');
      }
      expect(frame.posts, model.id).toHaveLength(3);
      const tops = frame.posts.map((seg) => seg.b[2]).sort((a, b) => a - b);
      expect(tops).toEqual([marks.A, marks.B, marks.C].sort((a, b) => a - b));
      for (const seg of frame.posts) {
        expect(seg.a[2]).toBe(0);
        expect(seg.opacity).toBe(0.45);
        expect(seg.ink).toBe('ink');
        expect(Math.hypot(seg.a[0] - seg.b[0], seg.a[1] - seg.b[1])).toBeLessThan(1e-9);
      }
    }
  });

  it('截面线对灰底的对比度至少 3:1，四相线独有且更粗', () => {
    const cuts = [
      [[1, 0, 0], [0, 1, 0]],
      [[0.9, 0.1, 0], [0, 0.1, 0.9]],
      [[0.2, 0.8, 0], [0.2, 0, 0.8]],
    ];
    const names = new Set();
    for (const model of MODELS) {
      for (const [p1, p2] of cuts) {
        for (const line of verticalSection(model, p1, p2).lines) names.add(line.name);
      }
    }
    const log = [];
    for (const theme of ['light', 'dark']) {
      const plane = verticalPlaneColor(theme);
      const four = new Set();
      const other = new Set();
      for (const name of names) {
        const style = sectionLineStyle(name, [[0.1, 0.2], [0.3, 0.5]], theme);
        const ratio = contrast(hexRgb(style.color), plane);
        log.push(`${theme} ${name} ${style.color} ${ratio.toFixed(2)} ${style.role} ${style.width}`);
        expect(ratio, `${theme} ${name}`).toBeGreaterThanOrEqual(3);
        if (name.includes('→')) {
          const flat = sectionLineStyle(name, [[0.1, 0.4], [0.6, 0.4]], theme);
          expect(flat.width, name).toBeGreaterThanOrEqual(2.5);
          expect(flat.width, name).toBeLessThanOrEqual(3);
          expect(flat.role, name).toBe('four');
          expect(flat.dash, name).toBe('');
          four.add(flat.color);
        } else {
          other.add(style.color);
        }
      }
      for (const color of four) expect(other.has(color), `${theme} ${color}`).toBe(false);
    }
    expect(log.length).toBeGreaterThan(0);
  }, 60000);

  it('相近色相靠线型分开', () => {
    const slope = [[0.1, 0.3], [0.2, 0.55]];
    const pairs = [['L+α+β', 'α+γ'], ['L+α+γ', 'α+β'], ['L+β+γ', 'β+γ']];
    for (const theme of ['light', 'dark']) {
      for (const [three, two] of pairs) {
        const left = sectionLineStyle(three, slope, theme);
        const right = sectionLineStyle(two, slope, theme);
        expect(left.dash, `${theme} ${three}`).toBe('7 4');
        expect(right.dash, `${theme} ${two}`).toBe('');
        expect(left.role, three).toBe('three');
        expect(right.role, two).toBe('solidus');
      }
      expect(sectionLineStyle('L+α', slope, theme).role).toBe('liquidus');
      expect(sectionLineStyle('α', slope, theme).role).toBe('solidus');
      const eutectic = sectionLineStyle('α+β', [[0.2, 0.42], [0.8, 0.42]], theme);
      expect(eutectic).toMatchObject({ role: 'invariant', width: 2.2, dash: '' });
    }
  });

  it('截面里除 te 线和二元三相线外不存在水平线段', () => {
    const cuts = [
      [[1, 0, 0], [0, 1, 0]],
      [[0, 1, 0], [0, 0, 1]],
      [[0, 0, 1], [1, 0, 0]],
      [[0.9, 0.1, 0], [0, 0.1, 0.9]],
      [[0.2, 0.8, 0], [0.2, 0, 0.8]],
    ];
    const bad = [];
    const overlap = [];
    for (const model of MODELS) {
      const marks = featureMarks(model);
      for (const [p1, p2] of cuts) {
        const horizontals = [];
        for (const line of verticalSection(model, p1, p2).lines) {
          for (let i = 1; i < line.pts.length; i += 1) {
            const a = line.pts[i - 1];
            const b = line.pts[i];
            if (Math.abs(a[1] - b[1]) > 1e-6) continue;
            const width = Math.abs(a[0] - b[0]);
            if (width <= 0.005) continue;
            const t = a[1];
            const onTe = model.te != null && Math.abs(t - model.te) < 1e-3;
            const onFace = marks.points.some((point) => {
              if (Math.abs(point.t - t) >= 1e-3) return false;
              const k = point.w.findIndex((value) => value < 1e-3);
              return k >= 0 && p1[k] < 1e-3 && p2[k] < 1e-3;
            });
            if (!onTe && !onFace) bad.push(`${model.id} ${line.name} T=${t.toFixed(4)} w=${width.toFixed(4)}`);
            const whole = line.pts.every((point) => Math.abs(point[1] - line.pts[0][1]) < 1e-6);
            if (!line.name.includes('→') && whole) {
              const style = sectionLineStyle(line.name, line.pts, 'light');
              if (style.role !== 'invariant' || style.width !== 2.2 || style.dash !== '') {
                bad.push(`${model.id} ${line.name} 样式 ${style.role}`);
              }
            }
            horizontals.push({ t, s0: Math.min(a[0], b[0]), s1: Math.max(a[0], b[0]), name: line.name });
          }
        }
        for (let i = 0; i < horizontals.length; i += 1) {
          for (let j = i + 1; j < horizontals.length; j += 1) {
            if (Math.abs(horizontals[i].t - horizontals[j].t) > 1e-3) continue;
            const cover = Math.min(horizontals[i].s1, horizontals[j].s1) - Math.max(horizontals[i].s0, horizontals[j].s0);
            if (cover > 0.002) overlap.push(`${model.id} ${horizontals[i].name}/${horizontals[j].name} @${horizontals[i].t.toFixed(3)}`);
          }
        }
      }
    }
    expect(bad, '非不变水平线').toEqual([]);
    expect(overlap, '同一温度重叠').toEqual([]);
  }, 60000);

  it('端点在四相平面内时仍画出 te 交段', () => {
    const model = byId.limited;
    const plane = horizontal(model, model.te).find((row) => row.kind === '四相平面');
    const c = [0, 1, 2].map((k) => plane.polygon.reduce((sum, point) => sum + point[k], 0) / plane.polygon.length);
    expect(interior(c, plane.polygon)).toBe(true);
    const lines = verticalSection(model, c, [1, 0, 0]).lines.filter((line) => line.name.includes('→'));
    expect(lines).toHaveLength(1);
    const s0 = Math.min(...lines[0].pts.map((point) => point[0]));
    const s1 = Math.max(...lines[0].pts.map((point) => point[0]));
    expect(Math.abs(lines[0].pts[0][1] - model.te)).toBeLessThan(1e-3);
    expect(s0).toBeLessThan(1e-3);
    expect(s1).toBeGreaterThan(0.2);
    expect(s1).toBeLessThan(0.98);
    const insol = byId.insoluble;
    const inner = verticalSection(insol, [0.6, 0.2, 0.2], [0.2, 0.6, 0.2]).lines
      .filter((line) => line.name.includes('→'));
    expect(inner).toHaveLength(1);
    expect(Math.min(...inner[0].pts.map((point) => point[0]))).toBeLessThan(1e-3);
    expect(Math.max(...inner[0].pts.map((point) => point[0]))).toBeGreaterThan(0.99);
    const face = verticalSection(insol, [1, 0, 0], [0, 1, 0]).lines.filter((line) => line.name.includes('→'));
    expect(face).toHaveLength(0);
  });

  it('靠近恒温线的相区名挪开，不删掉', () => {
    const model = byId.limited;
    const p1 = [0.9, 0.1, 0];
    const p2 = [0, 0.1, 0.9];
    const lines = verticalSection(model, p1, p2).lines;
    const s = 0.525;
    const name = 'L+α+γ';
    const drawT = labelTemperature(lines, 0.35, s, name, (t) => {
      const w = p1.map((v, k) => v * (1 - s) + p2[k] * s);
      return regionAt(model, w, t)?.name || '无';
    });
    expect(drawT).not.toBeNull();
    expect(Math.abs(drawT - model.te)).toBeGreaterThan(0.04);
    const w = p1.map((v, k) => v * (1 - s) + p2[k] * s);
    expect(regionAt(model, w, drawT).name).toBe(name);
  });

  it('图例取样用该名字最长的非恒温线', () => {
    const limited = verticalSection(byId.limited, [1, 0, 0], [0, 1, 0]).lines;
    const solidus = pickLegendLine('α+β', limited);
    expect(sectionLineStyle('α+β', solidus.pts, 'light').role).toBe('solidus');
  });

  // 三元共晶成分在 TE 以上不析出初晶，液相直接发生 L→α+β+γ。https://www2.tulane.edu/~sanelson/eens212/ternaryphasediagrams.htm
  it('恰为三元共晶成分 E 的合金冷却不报虚设初晶段（A4）', () => {
    for (const id of ['insoluble', 'limited']) {
      const model = byId[id];
      const e = featureMarks(model).points.find((p) => p.text === 'E');
      expect(coolStages(model, e.w).map((row) => row.name), id).toEqual(['L', 'L→α+β+γ', 'α+β+γ']);
      for (const dT of [1e-3, 1e-4, 3e-5, 1e-5]) expect(regionAt(model, e.w, model.te + dT)?.name, `${id} te+${dT}`).not.toMatch(/^L\+/);
    }
  });

  it('投影的每条液相等温线都切到三个初晶面（A9）', () => {
    for (const id of ['insoluble', 'limited']) {
      const model = byId[id];
      const arcs = liquidArcs(model);
      for (const t of model.isotherms) expect(arcs.filter((arc) => arc.t === t), `${id} ${t}`).toHaveLength(3);
    }
  });
});

function hexRgb(hex) {
  return [0, 2, 4].map((i) => parseInt(hex.slice(1 + i, 3 + i), 16));
}

function channelLum(v) {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

function contrast(a, b) {
  const lum = (rgb) => 0.2126 * channelLum(rgb[0]) + 0.7152 * channelLum(rgb[1]) + 0.0722 * channelLum(rgb[2]);
  const hi = Math.max(lum(a), lum(b));
  const lo = Math.min(lum(a), lum(b));
  return (hi + 0.05) / (lo + 0.05);
}

function composite(src, alpha, bg) {
  return src.map((v, i) => Math.round(v * alpha + bg[i] * (1 - alpha)));
}

function samePoint(p, q) {
  return p.every((v, i) => Math.abs(v - q[i]) < 1e-9);
}

function centroid(poly) {
  return mix([1 / 3, 1 / 3, 1 / 3], poly);
}

function blankCount(model) {
  const n = 8;
  const temps = [0, 0.1, 0.2, 0.25, 0.4, 0.5, 0.55, 0.6, 0.7, 0.8, 0.9, 1];
  let blank = 0;
  for (const T of temps) {
    for (let i = 0; i <= n; i += 1) {
      for (let j = 0; j <= n - i; j += 1) {
        const w = [i / n, j / n, (n - i - j) / n];
        if (!regionAt(model, w, T)) blank += 1;
      }
    }
  }
  return blank;
}

function isothermsArea(model, T) {
  return horizontal(model, T).find((row) => row.name === 'L').polygon;
}

function phaseSet(name) {
  if (name.includes('→')) {
    const [left, right] = name.split('→');
    return new Set([...left.split('+'), ...right.split('+')]);
  }
  return new Set(name.split('+'));
}

function phaseDelta(a, b) {
  const left = phaseSet(a);
  const right = phaseSet(b);
  let n = 0;
  for (const phase of left) if (!right.has(phase)) n += 1;
  for (const phase of right) if (!left.has(phase)) n += 1;
  return n;
}

function openBetween(model, w, hotT, coldT, a, b) {
  if (!(hotT > coldT + 1e-5)) return null;
  const rowsAt = (t) => horizontal(model, t).find((row) => interior(w, row.polygon));
  for (let k = 1; k < 8; k += 1) {
    const t = coldT + ((hotT - coldT) * k) / 8;
    const row = rowsAt(t);
    if (!row || row.name === a || row.name === b || row.name.includes('→')) continue;
    return row.name;
  }
  return null;
}

function stageJumps(model, w) {
  const stages = coolStages(model, w);
  let jumps = 0;
  for (let s = 1; s < stages.length; s += 1) {
    const prev = stages[s - 1].name;
    const name = stages[s].name;
    const reaction = prev.includes('→') || name.includes('→');
    const valley = Math.min(...w) <= 1e-9 || ((model.id === 'insoluble' || model.id === 'limited') && onMonovariant(w));
    if (reaction || valley) continue;
    const hidden = openBetween(model, w, stages[s - 1].t1, stages[s].t0, prev, name);
    if (hidden || phaseDelta(prev, name) > 1) jumps += 1;
  }
  return jumps;
}

function segmentBridge(model, T, polyA, polyB, left, right) {
  const c0 = centroid(polyA);
  const c1 = centroid(polyB);
  const rows = horizontal(model, T);
  for (let k = 1; k < 16; k += 1) {
    const t = k / 16;
    const w = c0.map((v, i) => v * (1 - t) + c1[i] * t);
    const row = rows.find((item) => interior(w, item.polygon));
    const mid = row ? row.name : null;
    if (!mid || mid === left || mid === right) continue;
    if (phaseDelta(left, mid) <= 1 && phaseDelta(mid, right) <= 1) return true;
  }
  return false;
}

function contactViolations(model, T, n = 60) {
  const tris = [];
  for (let i = 0; i < n; i += 1) {
    for (let j = 0; j < n - i; j += 1) {
      const p00 = [i / n, j / n, (n - i - j) / n];
      const p10 = [(i + 1) / n, j / n, (n - i - 1 - j) / n];
      const p01 = [i / n, (j + 1) / n, (n - i - j - 1) / n];
      tris.push([p00, p10, p01]);
      if (i + j + 1 < n) {
        const p11 = [(i + 1) / n, (j + 1) / n, (n - i - j - 2) / n];
        tris.push([p10, p11, p01]);
      }
    }
  }
  const names = tris.map((poly) => {
    const c = [0, 0, 0];
    for (const p of poly) for (let k = 0; k < 3; k += 1) c[k] += p[k];
    const hit = regionAt(model, c.map((v) => v / (c[0] + c[1] + c[2])), T);
    return hit ? hit.name : '无';
  });
  const key = (p) => p.map((v) => Math.round(v * n)).join(',');
  const buckets = new Map();
  tris.forEach((poly, idx) => {
    for (let e = 0; e < 3; e += 1) {
      const a = key(poly[e]);
      const b = key(poly[(e + 1) % 3]);
      const id = a < b ? `${a}|${b}` : `${b}|${a}`;
      if (!buckets.has(id)) buckets.set(id, []);
      buckets.get(id).push(idx);
    }
  });
  const counts = new Map();
  for (const group of buckets.values()) {
    if (group.length !== 2) continue;
    const left = names[group[0]];
    const right = names[group[1]];
    if (left === right) continue;
    if (phaseDelta(left, right) <= 1) continue;
    // 一格跨过更窄的三相三角形时，质心差两个相，三角形仍在两点之间。
    if (segmentBridge(model, T, tris[group[0]], tris[group[1]], left, right)) continue;
    const pair = [left, right].sort().join('/');
    counts.set(pair, (counts.get(pair) || 0) + 1);
  }
  // 三相三角形只在顶点碰到单相。顶点在网格上最多算 2 条接触（ch08 第 231 行，图8.13）。
  return [...counts.entries()].filter(([, n]) => n > 2).map(([pair]) => pair);
}

function geometrySignature(rows) {
  return rows
    .map((row) => `${row.name}:${row.polygon.length}:${polygonArea(row.polygon).toFixed(3)}`)
    .sort()
    .join('|');
}

function collinearErrorPx(poly) {
  if (poly.length === 3) return 0;
  let worst = 0;
  for (let i = 0; i < poly.length; i += 1) {
    const a = toXY(poly[i]);
    const b = toXY(poly[(i + 1) % poly.length]);
    const c = toXY(poly[(i + 2) % poly.length]);
    const ab = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const cross = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
    const err = ab < 1e-9 ? 0 : (cross / ab) * 500;
    if (err > worst) worst = err;
  }
  return worst;
}

function turnDeg(a, b, c) {
  const u = [b[0] - a[0], b[1] - a[1]];
  const v = [c[0] - b[0], c[1] - b[1]];
  const lu = Math.hypot(u[0], u[1]);
  const lv = Math.hypot(v[0], v[1]);
  if (lu < 1e-9 || lv < 1e-9) return 0;
  return Math.abs(Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]) * 180 / Math.PI);
}

function maxShortTurn(poly) {
  // 结线直边和少数成分点拼出的角不是阶梯。阶梯是一串相邻的短边急转。
  if (poly.length < 6) return 0;
  const xy = poly.map(toXY);
  const turns = xy.map((_, i) => {
    const a = xy[(i - 1 + xy.length) % xy.length];
    const b = xy[i];
    const c = xy[(i + 1) % xy.length];
    const len1 = Math.hypot(b[0] - a[0], b[1] - a[1]) * 500;
    const len2 = Math.hypot(c[0] - b[0], c[1] - b[1]) * 500;
    const w = poly[i];
    if (len1 >= 28 || len2 >= 28 || Math.max(...w) > 0.98) return 0;
    return turnDeg(a, b, c);
  });
  let worst = 0;
  for (let i = 0; i < turns.length; i += 1) {
    const prev = turns[(i - 1 + turns.length) % turns.length];
    const next = turns[(i + 1) % turns.length];
    if (turns[i] > 15 && (prev > 15 || next > 15) && turns[i] > worst) worst = turns[i];
  }
  return worst;
}

function minInteriorDeg(poly) {
  const xy = poly.map(toXY);
  let sum = 0;
  for (let i = 0; i < xy.length; i += 1) {
    const p = xy[i];
    const q = xy[(i + 1) % xy.length];
    sum += p[0] * q[1] - q[0] * p[1];
  }
  const ccw = sum > 0;
  let min = 360;
  for (let i = 0; i < xy.length; i += 1) {
    const a = xy[(i - 1 + xy.length) % xy.length];
    const b = xy[i];
    const c = xy[(i + 1) % xy.length];
    const incoming = [b[0] - a[0], b[1] - a[1]];
    const outgoing = [c[0] - b[0], c[1] - b[1]];
    const cross = incoming[0] * outgoing[1] - incoming[1] * outgoing[0];
    const dot = incoming[0] * outgoing[0] + incoming[1] * outgoing[1];
    let turn = Math.atan2(cross, dot);
    if (!ccw) turn = -turn;
    let interior = Math.PI - turn;
    if (interior < 0) interior += Math.PI * 2;
    const deg = interior * 180 / Math.PI;
    if (deg < min) min = deg;
  }
  return min;
}

function onMonovariant(w) {
  const eps = 1e-6;
  for (const [i, j] of [[0, 1], [1, 2], [0, 2]]) {
    if (Math.abs(w[i] - w[j]) <= eps && w[3 - i - j] <= 1 / 3 + eps) return true;
  }
  return false;
}
