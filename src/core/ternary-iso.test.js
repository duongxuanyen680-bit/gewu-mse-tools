import { describe, expect, it } from 'vitest';
import { isoK, isoPath, isoPolygons, isoSpan, isoTie, isoTies } from './ternary-iso.js';
import { amounts, coolStages, modelById, regionAt, toXY } from './ternary.js';
import { auditAll } from './ternary-audit.js';

const model = modelById('isomorph');
const alloy = [0.4, 0.3, 0.3];
const sum = (p) => p[0] + p[1] + p[2];

function cross2(o, a, b) {
  return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
}

// 两条开线段在内部相交。
function segmentsCross(p, q, r, s) {
  const [P, Q, R, S] = [p, q, r, s].map(toXY);
  const d1 = cross2(P, Q, R);
  const d2 = cross2(P, Q, S);
  const d3 = cross2(R, S, P);
  const d4 = cross2(R, S, Q);
  return d1 * d2 < -1e-14 && d3 * d4 < -1e-14;
}

describe('三元匀晶', () => {
  it('熔点以上全是液相，最低熔点以下全是 α', () => {
    expect(regionAt(model, alloy, 0.95).name).toBe('L');
    expect(regionAt(model, alloy, 0.3).name).toBe('α');
    expect(isoPolygons(0.95)['L+α']).toHaveLength(0);
  });

  it('结线过合金点，两端分别在液相线和固相线上，杠杆和为 1', () => {
    const T = 0.68;
    const tie = isoTie(alloy, T);
    const K = isoK(T);
    expect(sum(tie.liquid)).toBeCloseTo(1, 9);
    expect(sum(tie.alpha)).toBeCloseTo(1, 9);
    expect(tie.liquid.reduce((s, v, i) => s + v * K[i], 0)).toBeCloseTo(1, 9);
    const back = tie.liquid.map((v, i) => v * tie.fractions.L + tie.alpha[i] * tie.fractions.α);
    back.forEach((v, i) => expect(v).toBeCloseTo(alloy[i], 9));
    expect(amounts(model, alloy, T).fractions.α).toBeCloseTo(tie.fractions.α, 9);
  });

  it('结线不过顶点，液相端偏向低熔点的 C', () => {
    for (const T of [0.8, 0.7, 0.6, 0.5]) {
      for (const [l, s] of isoTies(T)) {
        expect(l[2]).toBeGreaterThan(s[2]);
        expect(s[0]).toBeGreaterThan(l[0]);
        for (const corner of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) {
          const [o, a, b] = [corner, l, s].map(toXY);
          if (Math.max(...l, ...s) < 0.999) expect(Math.abs(cross2(o, a, b))).toBeGreaterThan(1e-4);
        }
      }
    }
  });

  it('同一温度的结线互不相交', () => {
    for (const T of [0.8, 0.7, 0.6, 0.5]) {
      const ties = isoTies(T, 15);
      for (let i = 0; i < ties.length; i += 1) {
        for (let j = i + 1; j < ties.length; j += 1) {
          expect(segmentsCross(...ties[i], ...ties[j])).toBe(false);
        }
      }
    }
  });

  it('冷却时结线绕合金点转：液相从合金出发，固相回到合金', () => {
    const path = isoPath(alloy);
    const first = path[0];
    const last = path[path.length - 1];
    first.liquid.forEach((v, i) => expect(v).toBeCloseTo(alloy[i], 6));
    last.alpha.forEach((v, i) => expect(v).toBeCloseTo(alloy[i], 6));
    const angle = ({ liquid, alpha }) => {
      const [a, b] = [toXY(liquid), toXY(alpha)];
      return Math.atan2(b[1] - a[1], b[0] - a[0]);
    };
    const turns = path.slice(1).map((row, i) => angle(row) - angle(path[i]));
    expect(turns.every((d) => d > 0) || turns.every((d) => d < 0)).toBe(true);
  });

  // 透镜在截面端点收口，追线留下不到 1.5 像素的短横线。其余检查项一条都不许有。
  it('审计：杠杆复原、结线、面积、邻接、冷却全过，水平线只有端点收口', () => {
    const [result] = auditAll({ models: [model] });
    for (const issue of result.issues) {
      expect(issue.code, JSON.stringify(issue.where)).toMatch(/^HORIZONTAL_(ENDCAP|NONINVARIANT)$/);
      const [[s0], [s1]] = issue.where.segment;
      expect(Math.abs(s1 - s0)).toBeLessThan(0.003);
      expect(Math.min(s0, s1) < 0.003 || Math.max(s0, s1) > 0.997).toBe(true);
    }
  }, 600_000);

  it('冷却顺序 L → L+α → α，起止温度是液相线和固相线温度', () => {
    const stages = coolStages(model, alloy);
    expect(stages.map((row) => row.name)).toEqual(['L', 'L+α', 'α']);
    const { start, end } = isoSpan(alloy);
    expect(stages[1].t0).toBeCloseTo(start, 2);
    expect(stages[1].t1).toBeCloseTo(end, 2);
  });
});


import { ISO_MELT_DEFAULT, isoButterfly, isoSolidus, isoStateAt, resetIsoMelt, setIsoMelt } from './ternary-iso.js';

describe('三元匀晶动态蝴蝶线与自定义熔点', () => {
  it('isoSolidus 返回固相线两边界点，超出区间为空', () => {
    resetIsoMelt();
    const seg = isoSolidus(0.66);
    expect(seg).toHaveLength(2);
    const k = isoK(0.66);
    for (const p of seg) {
      expect(Math.abs(p[0] / k[0] + p[1] / k[1] + p[2] / k[2] - 1)).toBeLessThan(1e-8);
    }
    expect(isoSolidus(0.95)).toEqual([]);
    expect(isoSolidus(0.35)).toEqual([]);
  });

  it('isoStateAt 给出液相、两相区杠杆及纯固相状态', () => {
    resetIsoMelt();
    const w = [0.3, 0.4, 0.3];
    const span = isoSpan(w);
    const hot = isoStateAt(w, span.start + 0.05);
    expect(hot.phase).toBe('L');
    expect(hot.fractions).toEqual({ L: 1, α: 0 });
    const midT = (span.start + span.end) / 2;
    const mid = isoStateAt(w, midT);
    expect(mid.phase).toBe('L+α');
    expect(mid.fractions.L + mid.fractions.α).toBeCloseTo(1, 9);
    for (let k = 0; k < 3; k += 1) {
      const rec = mid.fractions.L * mid.liquid[k] + mid.fractions.α * mid.alpha[k];
      expect(Math.abs(rec - w[k])).toBeLessThan(1e-7);
    }
    const cold = isoStateAt(w, span.end - 0.05);
    expect(cold.phase).toBe('α');
    expect(cold.fractions).toEqual({ L: 0, α: 1 });
  });

  it('isoButterfly 渐进翼面与结线偏转角连续不跳变', () => {
    resetIsoMelt();
    const w = [0.3, 0.4, 0.3];
    const full = isoButterfly(w, null, 36);
    expect(full.active).toHaveLength(full.full.length);
    expect(full.liquidWing.length).toBeGreaterThanOrEqual(4);
    expect(full.solidWing.length).toBeGreaterThanOrEqual(4);
    expect(Math.abs(full.totalRotationDeg)).toBeGreaterThan(20);

    const startSnap = isoButterfly(w, full.start + 0.02, 36);
    expect(startSnap.active).toEqual([]);
    expect(startSnap.sweepDeg).toBe(0);

    let prevAngle = null;
    for (let i = 1; i <= 10; i += 1) {
      const t = full.start - ((full.start - full.end) * i) / 10;
      const snap = isoButterfly(w, t, 36);
      expect(snap.active.length).toBeGreaterThanOrEqual(2);
      if (prevAngle != null) expect(Math.abs(snap.currentAngleDeg - prevAngle)).toBeLessThan(30);
      prevAngle = snap.currentAngleDeg;
    }
    const midSnap = isoButterfly(w, (full.start + full.end) / 2, 36);
    expect(Math.abs(midSnap.sweepDeg)).toBeGreaterThan(1);
    expect(Math.abs(midSnap.sweepDeg)).toBeLessThan(Math.abs(full.totalRotationDeg) + 1);
  });

  it('setIsoMelt 钳制边界与最小熔点跨度，resetIsoMelt 恢复默认', () => {
    try {
      const clamped = setIsoMelt({ A: 1.5, C: 0.05 });
      expect(clamped.A).toBe(0.98);
      expect(clamped.C).toBe(0.2);

      // 逼近 B=C 使其接近退化时仍保持 >= 0.04 熔点差，且被拖动键 A 不被推走
      setIsoMelt({ A: 0.66, B: 0.66, C: 0.65 }, 'A');
      const cur = setIsoMelt({ A: 0.66 }, 'A');
      expect(cur.A).toBe(0.66);
      expect(Math.max(cur.A, cur.B, cur.C) - Math.min(cur.A, cur.B, cur.C)).toBeGreaterThanOrEqual(0.04 - 1e-9);
    } finally {
      const restored = resetIsoMelt();
      expect(restored).toEqual(ISO_MELT_DEFAULT);
    }
  });
});
