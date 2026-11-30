import { describe, expect, it } from 'vitest';
import { auditModel } from './ternary-audit.js';
import {
  amounts,
  contains,
  featureMarks,
  fromXY,
  horizontal,
  isothermCaptions,
  modelById,
  polygonArea,
  verticalSection,
} from './ternary.js';

// 推论。REVIEW-827 L1334–L1346、L1355–L1361。
// 课本 ch08 L172、L207、L211、L231、L280，ch07 L220、L318。课本无此相图原图。

const CORNER = { α: [1, 0, 0], β: [0, 1, 0], γ: [0, 0, 1] };
const EDGE = {
  'α+β': [CORNER.α, CORNER.β],
  'β+γ': [CORNER.β, CORNER.γ],
  'α+γ': [CORNER.α, CORNER.γ],
};
const WHOLE = [CORNER.α, CORNER.β, CORNER.γ];

function near(p, q) {
  return Math.abs(p[0] - q[0]) < 1e-9 && Math.abs(p[1] - q[1]) < 1e-9 && Math.abs(p[2] - q[2]) < 1e-9;
}

function onCorners(point) {
  return Object.values(CORNER).filter((corner) => near(point, corner)).length;
}

function temps() {
  const out = [];
  for (let i = 0; i <= 20; i += 1) out.push(i / 20);
  return out;
}

describe('固态完全不互溶的退化相区', () => {
  const model = modelById('insoluble');
  const marks = featureMarks(model);
  const melt = { α: marks.A, β: marks.B, γ: marks.C };
  const edgeT = {
    'α+β': marks.points.find((p) => Math.abs(p.w[2]) < 1e-9 && p.text.startsWith('e')).t,
    'β+γ': marks.points.find((p) => Math.abs(p.w[0]) < 1e-9 && p.text.startsWith('e')).t,
    'α+γ': marks.points.find((p) => Math.abs(p.w[1]) < 1e-9 && p.text.startsWith('e')).t,
  };
  const whole = polygonArea(WHOLE);

  it('低于三元共晶温度，单相是角点，两相是二元边，α+β+γ 等于整个三角形', () => {
    for (const T of temps().filter((T) => T < model.te - 1e-9)) {
      const rows = horizontal(model, T);
      for (const name of ['α', 'β', 'γ']) {
        const row = rows.find((item) => item.name === name);
        expect(row, `T=${T} ${name}`).toBeTruthy();
        expect(polygonArea(row.polygon), `T=${T} ${name}`).toBeLessThan(1e-9);
        expect(row.polygon.every((point) => near(point, CORNER[name])), `T=${T} ${name}`).toBe(true);
      }
      for (const name of ['α+β', 'β+γ', 'α+γ']) {
        const row = rows.find((item) => item.name === name);
        expect(row, `T=${T} ${name}`).toBeTruthy();
        expect(polygonArea(row.polygon), `T=${T} ${name}`).toBeLessThan(1e-9);
        const [a, b] = EDGE[name];
        expect(row.polygon.every((point) => near(point, a) || near(point, b)), `T=${T} ${name}`).toBe(true);
        expect(row.polygon.some((point) => near(point, a)) && row.polygon.some((point) => near(point, b)), `T=${T} ${name}`).toBe(true);
      }
      const tri = rows.find((item) => item.name === 'α+β+γ');
      expect(tri, `T=${T}`).toBeTruthy();
      expect(Math.abs(polygonArea(tri.polygon) - whole), `T=${T}`).toBeLessThan(1e-9);
      expect(tri.polygon.length, `T=${T}`).toBe(3);
      expect(tri.polygon.every((point) => onCorners(point) === 1), `T=${T}`).toBe(true);
    }
  });

  it('高于三元共晶温度，固相单相仍是点，共轭三角形有两个顶点在角上', () => {
    for (const T of temps().filter((T) => T > model.te + 1e-9)) {
      const rows = horizontal(model, T);
      expect(rows.some((row) => row.name === 'α+β+γ'), `T=${T}`).toBe(false);
      for (const name of ['α', 'β', 'γ']) {
        const row = rows.find((item) => item.name === name);
        if (T >= melt[name] - 1e-12) {
          expect(row, `T=${T} ${name}`).toBeUndefined();
          continue;
        }
        expect(row, `T=${T} ${name}`).toBeTruthy();
        expect(polygonArea(row.polygon), `T=${T} ${name}`).toBeLessThan(1e-9);
        expect(row.polygon.every((point) => near(point, CORNER[name])), `T=${T} ${name}`).toBe(true);
      }
      for (const name of ['α+β', 'β+γ', 'α+γ']) {
        const row = rows.find((item) => item.name === name);
        if (T >= edgeT[name] - 1e-12) {
          expect(row, `T=${T} ${name}`).toBeUndefined();
          continue;
        }
        expect(row, `T=${T} ${name}`).toBeTruthy();
        expect(polygonArea(row.polygon), `T=${T} ${name}`).toBeLessThan(1e-9);
      }
      const liquid = rows.find((row) => row.name === 'L');
      expect(liquid, `T=${T}`).toBeTruthy();
      expect(polygonArea(liquid.polygon), `T=${T} L`).toBeGreaterThan(1e-4);
      for (const name of ['L+α', 'L+β', 'L+γ']) {
        const solid = name.slice(2);
        if (T >= melt[solid] - 1e-12) continue;
        const row = rows.find((item) => item.name === name);
        expect(row, `T=${T} ${name}`).toBeTruthy();
        expect(polygonArea(row.polygon), `T=${T} ${name}`).toBeGreaterThan(1e-4);
        expect(row.polygon.some((point) => near(point, CORNER[solid])), `T=${T} ${name}`).toBe(true);
      }
      for (const row of rows.filter((item) => item.kind === '三相' && item.phases.includes('L'))) {
        const hits = row.polygon.filter((point) => onCorners(point) === 1).length;
        expect(hits, `T=${T} ${row.name}`).toBe(2);
      }
    }
  });

  it('二元共晶水平线是固相两相名，并且盖住整条二元边', () => {
    // 推论。两相区只剩二元边，共晶水平线是这条边的收口，名字是 α+β / β+γ / α+γ。
    // REVIEW-827 L1336。课本 ch08 L211、L231，ch07 L318。课本无此相图原图。
    const faces = [
      [[1, 0, 0], [0, 1, 0], 'α+β'],
      [[0, 1, 0], [0, 0, 1], 'β+γ'],
      [[0, 0, 1], [1, 0, 0], 'α+γ'],
    ];
    for (const [p1, p2, name] of faces) {
      const tEdge = edgeT[name];
      const lines = verticalSection(model, p1, p2).lines;
      const bars = [];
      for (const line of lines) {
        const ss = line.pts.map((point) => point[0]);
        const ts = line.pts.map((point) => point[1]);
        const s0 = Math.min(...ss);
        const s1 = Math.max(...ss);
        const t0 = Math.min(...ts);
        const t1 = Math.max(...ts);
        if (t1 - t0 < 1e-6 && Math.abs(t0 - tEdge) < 1e-3 && s1 - s0 > 0.2) bars.push({ name: line.name, s0, s1 });
      }
      expect(bars, name).toHaveLength(1);
      expect(bars[0].name, name).toBe(name);
      expect(bars[0].s0, name).toBeLessThan(0.01);
      expect(bars[0].s1, name).toBeGreaterThan(0.99);
    }
  }, 60000);

  it('有面积相区的字心留在本区，字框不露出三角形', () => {
    // 推论。字心落在本区多边形里。区域比字还薄时锚点仍在本区。REVIEW-827 L1341。课本 ch08 L172、L231。
    const scale = 450;
    const seen = new Set();
    for (const T of [...temps(), 0.18, 0.28, 0.38, model.te]) {
      const key = T.toFixed(6);
      if (seen.has(key)) continue;
      seen.add(key);
      const drawn = isothermCaptions(model, T, scale);
      const rows = horizontal(model, T);
      // 图 8.13 不在二元边上写相名。
      for (const row of rows) {
        if (!row.polygon || row.polygon.length !== 2) continue;
        expect(drawn.some((spot) => spot.caption === (row.label || row.name)), `T=${T} 多 ${row.name}`).toBe(false);
      }
      for (const spot of drawn) {
        const halfH = spot.halfH || 8;
        // 沿边排的字用转过去的真实四角，不用外接框。
        const corners = spot.corners || [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => [spot.x + sx * spot.half, spot.y + sy * halfH]);
        let boxMin = Infinity;
        for (const [x, y] of corners) {
          const w = fromXY(x / scale, y / scale);
          boxMin = Math.min(boxMin, w[0], w[1], w[2]);
        }
        expect(boxMin, `T=${T} ${spot.caption} 字框`).toBeGreaterThan(0.004);
        // 走引线的字在邻区，锚点在本区。放不下字的细区不往里压小。
        if (spot.leader || !spot.row.polygon || spot.row.polygon.length < 3 || polygonArea(spot.row.polygon) <= 0.01) {
          if (spot.row.polygon && spot.row.polygon.length >= 3) {
            expect(contains(spot.anchor, spot.row.polygon), `T=${T} ${spot.caption} 锚点`).toBe(true);
          }
          continue;
        }
        expect(contains(spot.point, spot.row.polygon), `T=${T} ${spot.caption} 字心`).toBe(true);
      }
    }
  }, 60000);

  it('二元边两相带按纯组元端点给出含量（A8）', () => {
    // 互不溶的二元合金在共晶温度以下是纯 A 与纯 B 的混合，α = w_A、β = w_B。
    for (const [w, T, name, want] of [
      [[0.5, 0.5, 0], 0.2, 'α+β', { α: 0.5, β: 0.5 }],
      [[0.3, 0.7, 0], 0.4, 'α+β', { α: 0.3, β: 0.7 }],
      [[0, 0.25, 0.75], 0.2, 'β+γ', { β: 0.25, γ: 0.75 }],
      [[0.6, 0, 0.4], 0.5, 'α+γ', { α: 0.6, γ: 0.4 }],
    ]) {
      const pack = amounts(model, w, T);
      expect(pack.name, String(w)).toBe(name);
      expect(Object.keys(pack.fractions).sort()).toEqual(Object.keys(want).sort());
      for (const [phase, v] of Object.entries(want)) expect(pack.fractions[phase]).toBeCloseTo(v, 12);
    }
  });

  it('审计里 insoluble 的失败数为 0', () => {
    // 推论。点接触的共享边界长度为 0，相邻检查本来就跳过。REVIEW-827 L1359。ch07 L220。
    const result = auditModel(model);
    const fails = result.issues.filter((issue) => issue.severity !== 'info');
    const tally = {};
    for (const issue of fails) tally[issue.code] = (tally[issue.code] || 0) + 1;
    expect(tally).toEqual({});
  }, 180000);
});
