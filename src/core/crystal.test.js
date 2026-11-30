import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cartesian } from './geom.js';
import {
  assertDirection,
  assertPlane,
  axisIntercepts,
  bestLayer,
  cellOf,
  cubicD,
  cubicLength,
  dir3to4,
  dir4to3,
  formatMiller,
  gradeCrystal,
  hexD,
  hexLength,
  onZone,
  parseIndices,
  placeDirection,
  plane3to4,
  plane4to3,
  planeCut,
  planeFromIntercepts,
  sameDirection,
  samePlane,
  sectionMiller,
  SITE_COVER_A,
  trainingPool,
  directionFacts,
  directionGuides,
  fracInCell,
  interceptPlane,
  weberUVW,
  zoneAxis,
} from './crystal.js';

function setEqual(actual, expected) {
  expect(actual.length).toBe(expected.length);
  for (const p of expected) {
    expect(actual.some((q) => q.every((v, i) => Math.abs(v - p[i]) < 1e-6))).toBe(true);
  }
}

describe('晶面与晶向', () => {
  it('M-01 截距 1/2、1/3、2/3 得到 (463)', () => {
    expect(planeFromIntercepts(1 / 2, 1 / 3, 2 / 3)).toEqual([4, 6, 3]);
    const d = cubicD([4, 6, 3], 1);
    expect(Math.abs(d - 0.128037) / 0.128037).toBeLessThan(1e-6);
  });

  it('M-02 立方面间距', () => {
    expect(cubicD([1, 1, 0])).toBeCloseTo(0.707107, 6);
    expect(cubicD([1, 1, 1])).toBeCloseTo(0.57735, 5);
    expect(cubicD([1, 0, 0])).toBe(1);
  });

  it('M-03 单位立方体截面顶点', () => {
    setEqual(sectionMiller(1, 0, 0, 1), [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]]);
    setEqual(sectionMiller(1, 1, 1, 1), [[1, 0, 0], [0, 1, 0], [0, 0, 1]]);
    setEqual(sectionMiller(1, 1, 0, 1), [[1, 0, 0], [1, 0, 1], [0, 1, 1], [0, 1, 0]]);
  });

  it('M-04 x+y+z=1.5 切出六边形', () => {
    setEqual(sectionMiller(1, 1, 1, 1.5), [
      [0.5, 1, 0], [0, 1, 0.5], [0, 0.5, 1], [0.5, 0, 1], [1, 0, 0.5], [1, 0.5, 0],
    ]);
  });

  it('M-05 三指数与四指数往返', () => {
    expect(plane3to4([1, 0, -1])).toEqual([1, 0, -1, -1]);
    expect(plane4to3(plane3to4([2, -1, 3]))).toEqual([2, -1, 3]);
    expect(plane3to4([1, 0, 0])).toEqual([1, 0, -1, 0]);
    expect(plane3to4([0, 1, 0])).toEqual([0, 1, -1, 0]);
    expect(plane3to4([1, -1, 0])).toEqual([1, -1, 0, 0]);
    for (const uvw of [[2, 1, 0], [1, 1, 1], [1, 0, 0], [1, 1, 0], [3, -1, 2]]) {
      expect(dir4to3(dir3to4(uvw))).toEqual(uvw);
    }
    expect(dir3to4([2, 1, 0])).toEqual([1, 0, -1, 0]);
    expect(dir3to4([1, 1, 1])).toEqual([1, 1, -2, 3]);
    expect(dir3to4([1, 0, 0])).toEqual([2, -1, -1, 0]);
    expect(dir3to4([1, 1, 0])).toEqual([1, 1, -2, 0]);
  });

  it('M-06 M-07 六方长度先约成最简三指数', () => {
    expect(hexLength([1, 1, -2, 0])).toBeCloseTo(1, 6);
    expect(hexLength([2, -1, -1, 0])).toBeCloseTo(1, 6);
    expect(hexLength([1, 0, -1, 0])).toBeCloseTo(Math.sqrt(3), 6);
    expect(hexLength([0, 0, 0, 1])).toBeCloseTo(Math.sqrt(8 / 3), 6);
    expect(hexLength([0, 0, 0, 1], 1, 1.8858)).toBeCloseTo(1.8858, 6);
    expect(hexLength([1, 1, -2, 0], 1, 1.8858)).toBeCloseTo(1, 6);
  });

  it('M-08 六方面间距', () => {
    expect(hexD([1, 0, -1, 0])).toBeCloseTo(Math.sqrt(3) / 2, 6);
    expect(hexD([0, 0, 0, 1])).toBeCloseTo(Math.sqrt(8 / 3), 6);
  });

  it('M-09 晶带轴', () => {
    const axis = zoneAxis([1, 0, 0], [1, 1, 1]);
    const ok = axis.every((v, i) => v === [0, -1, 1][i]) || axis.every((v, i) => v === [0, 1, -1][i]);
    expect(ok).toBe(true);
    for (const hkl of [[1, 0, 0], [1, 1, 1], [0, 1, 1]]) expect(onZone(hkl, [0, -1, 1])).toBe(true);
  });

  it('M-10 非法输入', () => {
    expect(() => parseIndices('')).toThrow(/请输入/);
    expect(() => parseIndices('   ')).toThrow(/请输入/);
    expect(() => assertPlane(parseIndices('(1110)'), 'hex')).toThrow(/h \+ k \+ i/);
    expect(() => assertDirection(parseIndices('[1120]'), 'hex')).toThrow(/u \+ v \+ t/);
    expect(() => assertPlane(parseIndices('0 0 0'), 'cubic')).toThrow(/全是 0/);
    expect(() => assertDirection(parseIndices('[000]'), 'cubic')).toThrow(/全是 0/);
  });

  it('M-12 截距、层位和负指数落在晶胞内', () => {
    expect(axisIntercepts([1, 1, 1])).toEqual([1, 1, 1]);
    expect(axisIntercepts([2, 1, 0])).toEqual([1 / 2, 1, Infinity]);
    expect(cubicD([1, 1, 1])).toBeCloseTo(1 / Math.sqrt(3), 6);
    expect(cubicD([1, 1, 0])).toBeCloseTo(1 / Math.sqrt(2), 6);
    const cell = cellOf('cubic');
    expect(bestLayer(cell, [1, 1, 1]).layer).toBe(1);
    expect(planeCut(cell, [1, 1, 1], 1).points).toHaveLength(3);
    const neg = planeCut(cell, [1, -1, 0], bestLayer(cell, [1, -1, 0]).layer);
    expect(neg.points.length).toBeGreaterThanOrEqual(3);
    for (const p of neg.points) {
      const frac = p.map((v) => v + 0.5);
      expect(Math.abs(frac[0] - frac[1])).toBeLessThan(1e-6);
      for (const v of frac) {
        expect(v).toBeGreaterThanOrEqual(-1e-6);
        expect(v).toBeLessThanOrEqual(1 + 1e-6);
      }
    }
    const two = planeCut(cell, [2, 1, 0], 1);
    expect(two.points.length).toBeGreaterThanOrEqual(3);
    expect(two.points.some((p) => {
      const frac = p.map((v) => v + 0.5);
      return Math.abs(frac[0] - 0.5) < 1e-6 && Math.abs(frac[1]) < 1e-6;
    })).toBe(true);
  });

  it('M-13 六方换算、校验和晶向约化', () => {
    expect(dir4to3([2, -1, -1, 0])).toEqual([1, 0, 0]);
    expect(dir4to3([1, 1, -2, 0])).toEqual([1, 1, 0]);
    expect(dir4to3([0, 0, 0, 1])).toEqual([0, 0, 1]);
    expect(weberUVW([2, -1, -1, 0])).toEqual([3, 0, 0]);
    expect(weberUVW([1, 1, -2, 0])).toEqual([3, 3, 0]);
    expect(weberUVW([0, 0, 0, 1])).toEqual([0, 0, 1]);
    const cubic = cellOf('cubic');
    const negDir = placeDirection(cubic, [-1, -1, 1]);
    const uvw = [-1, -1, 1];
    const guides = directionGuides(cubic, negDir, uvw);
    const near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 1e-6);
    expect(guides.lines).toHaveLength(3);
    expect(guides.marks).toHaveLength(3);
    for (let i = 0; i < 3; i++) {
      const foot = negDir.start.map((s, k) => s + cubic.basis[i][k] * uvw[i] * negDir.t);
      expect(guides.marks.some((m) => near(m, foot))).toBe(true);
      expect(guides.lines.some(([a, b]) => (near(a, negDir.end) && near(b, foot)) || (near(b, negDir.end) && near(a, foot)))).toBe(true);
    }
    expect(dir3to4([1, 0, 0])).toEqual([2, -1, -1, 0]);
    expect(() => assertPlane(parseIndices('1 1 -2 0'), 'hex')).not.toThrow();
    expect(parseIndices('1 1 -2 0')).toEqual([1, 1, -2, 0]);
    expect(() => assertPlane(parseIndices('1 1 -1 0'), 'hex')).toThrow(/h \+ k \+ i/);
    expect(parseIndices('1/2 1 0')).toEqual([1, 2, 0]);
    expect(samePlane([2, 2, 2], [1, 1, 1])).toBe(true);
    expect(hexD([0, 0, 0, 1], 1, SITE_COVER_A)).toBeCloseTo(1.6, 6);
    const placed = placeDirection(cellOf('cubic'), [1, -1, 0]);
    const delta = placed.end.map((v, i) => v - placed.start[i]);
    expect(delta[0] * 1 + delta[1] * -1 + delta[2] * 0).toBeGreaterThan(0);
    expect(placed.translated).toBe(true);
    const half = placeDirection(cellOf('cubic'), parseIndices('1/2 1 0'));
    const step = half.end.map((v, i) => v - half.start[i]);
    expect(step[0] * 2 - step[1]).toBeCloseTo(0, 6);
    expect(step[0]).toBeGreaterThan(0);
    const hex = cellOf('hex', 1, SITE_COVER_A);
    expect(placeDirection(hex, [1, 0, 0]).length).toBeCloseTo(1, 5);
    expect(placeDirection(hex, [0, 0, 1]).length).toBeCloseTo(1.6, 5);
    expect(planeCut(hex, [0, 0, 1], bestLayer(hex, [0, 0, 1]).layer).points).toHaveLength(6);
    expect(gradeCrystal('cubic', 'plane', [2, 2, 2], [1, 1, 1])).toBe(true);
    expect(gradeCrystal('cubic', 'direction', [2, 2, 2], [1, 1, 1])).toBe(true);
    expect(gradeCrystal('cubic', 'direction', [-1, -1, -1], [1, 1, 1])).toBe(false);
    expect(gradeCrystal('hex', 'direction', [2, -1, -1, 0], [1, 0, 0])).toBe(true);
    expect(gradeCrystal('hex', 'direction', [1, 1, -2, 0], [1, 1, 0])).toBe(true);
    expect(gradeCrystal('hex', 'direction', [0, 0, 0, 1], [0, 0, 1])).toBe(true);
  });

  function world(cell, frac) {
  return cartesian(frac.map((v, i) => v - cell.centerFrac[i]), cell.basis);
}

it('自动层位是截距面，不是面积最大的平行层', () => {
  const cubic = cellOf('cubic');
  const face = interceptPlane([4, 6, 3]);
  expect(face.level).toBe(1);
  expect(face.origin).toEqual([0, 0, 0]);
  const cut463 = planeCut(cubic, face.idx, face.level);
  expect(cut463.points).toHaveLength(3);
  setEqual(cut463.points, [
    world(cubic, [1 / 4, 0, 0]),
    world(cubic, [0, 1 / 6, 0]),
    world(cubic, [0, 0, 1 / 3]),
  ]);
  expect(bestLayer(cubic, [4, 6, 3]).layer).not.toBe(6);

  const tri = interceptPlane([2, 1, 1]);
  const cut211 = planeCut(cubic, tri.idx, tri.level);
  expect(cut211.points).toHaveLength(3);
  setEqual(cut211.points, [
    world(cubic, [1 / 2, 0, 0]),
    world(cubic, [0, 1, 0]),
    world(cubic, [0, 0, 1]),
  ]);

  for (const hkl of [[1, 0, 0], [1, 1, 0], [1, 1, 1], [2, 1, 0]]) {
    const plane = interceptPlane(hkl);
    expect(plane.level).toBe(1);
    expect(plane.origin).toEqual([0, 0, 0]);
    setEqual(planeCut(cubic, hkl, plane.level).points, planeCut(cubic, hkl, 1).points);
  }

  const faceNeg = interceptPlane([-1, 0, 0]);
  expect(faceNeg.origin).toEqual([1, 0, 0]);
  expect(faceNeg.level).toBe(0);
  const cut100 = planeCut(cubic, faceNeg.idx, faceNeg.level);
  expect(cut100.points).toHaveLength(4);
  for (const p of cut100.points) expect(p[0] + 0.5).toBeCloseTo(0, 5);

  const far = interceptPlane([-1, -1, -1]);
  expect(far.origin).toEqual([1, 1, 1]);
  expect(far.level).toBe(-2);
  setEqual(planeCut(cubic, far.idx, far.level).points, [
    world(cubic, [1, 1, 0]),
    world(cubic, [1, 0, 1]),
    world(cubic, [0, 1, 1]),
  ]);

  const skew = interceptPlane([-2, 1, 0]);
  expect(skew.origin).toEqual([1, 0, 0]);
  expect(skew.level).toBe(-1);
  expect(planeCut(cubic, skew.idx, skew.level).points.some((p) => {
    const frac = p.map((v) => v + 0.5);
    return Math.abs(frac[0]) < 1e-6 && Math.abs(frac[1]) < 1e-6;
  })).toBe(false);

  const leadNeg = interceptPlane([-1, 1, 0]);
  expect(leadNeg.origin).toEqual([1, 0, 0]);
  expect(leadNeg.idx).toEqual([-1, 1, 0]);

  const shifted = interceptPlane([1, -1, 0]);
  expect(shifted.origin).toEqual([0, 1, 0]);
  expect(Math.abs(shifted.idx[0] * shifted.origin[0] + shifted.idx[1] * shifted.origin[1] + shifted.idx[2] * shifted.origin[2] - shifted.level)).toBeGreaterThan(1e-4);
  const cutNeg = planeCut(cubic, shifted.idx, shifted.level);
  expect(cutNeg.points.length).toBeGreaterThanOrEqual(3);
  for (const p of cutNeg.points) {
    const frac = p.map((v) => v + 0.5);
    expect(Math.abs(frac[0] - frac[1])).toBeLessThan(1e-6);
    for (const v of frac) {
      expect(v).toBeGreaterThanOrEqual(-1e-6);
      expect(v).toBeLessThanOrEqual(1 + 1e-6);
    }
  }

  const hex = cellOf('hex', 1, SITE_COVER_A);
  const prism = interceptPlane([1, 0, -1, 0]);
  expect(prism.idx).toEqual([1, 0, 0]);
  expect(prism.level).toBe(1);
  const atOrigin = prism.idx[0] * 0 + prism.idx[1] * 0 + prism.idx[2] * 0;
  expect(Math.abs(atOrigin - prism.level)).toBeGreaterThan(1e-4);
  expect(planeCut(hex, prism.idx, prism.level).points.length).toBeGreaterThanOrEqual(3);

  expect(trainingPool('cubic', 'plane')).toHaveLength(133);
  expect(trainingPool('hex', 'plane')).toHaveLength(109);
  for (const system of ['cubic', 'hex']) {
    const cell = cellOf(system, 1, SITE_COVER_A);
    for (const idx of trainingPool(system, 'plane')) {
      const plane = interceptPlane(idx);
      const cut = planeCut(cell, plane.idx, plane.level);
      expect(cut.points.length).toBeGreaterThanOrEqual(3);
      const stored = idx.length === 4 ? [idx[0], idx[1], idx[3]] : idx;
      expect(plane.idx).toEqual(stored);
    }
  }
});

it('六方截点落在棱柱内，不落在包围盒的外角', () => {
  const hex = cellOf('hex', 1, SITE_COVER_A);
  expect(fracInCell(hex, [1, -1, 0])).toBe(false);
  expect(fracInCell(hex, [0, 0, 1])).toBe(true);
  expect(fracInCell(hex, [1, 0, 0])).toBe(true);
  expect(fracInCell(hex, [-1, -1, 0])).toBe(true);
  expect(fracInCell(hex, [0, 0, 1.2])).toBe(false);
  const cubic = cellOf('cubic');
  expect(fracInCell(cubic, [0.5, 0, 0])).toBe(true);
  expect(fracInCell(cubic, [1.2, 0, 0])).toBe(false);
});

it('C-E2 六方原点只沿 c 平移，a₁ a₂ a₃ c 四个截点都在六棱柱内', () => {
  // a₃ = −(a₁ + a₂)，i = −(h + k)；截距从基面中心 O 读，可取负值：
  // https://community.wvu.edu/~miholcomb/more%20on%20hcp%20and%20fcc%20planes.pdf
  const hex = cellOf('hex', 1, SITE_COVER_A);
  const side = interceptPlane([1, -1, 0, 0]);
  expect(side.origin).toEqual([0, 0, 0]);
  expect(side.level).toBe(1);
  // (1 1̄ 0 0) 是 a₁ = 1 与 a₂ = −1 两顶点之间的棱柱侧面，不是过中轴的对角面。
  setEqual(planeCut(hex, side.idx, side.level).points, [
    [1, 0, 0], [0, -1, 0], [1, 0, 1], [0, -1, 1],
  ].map((f) => world(hex, f)));
  expect(interceptPlane([1, -1, 0], 'hex').origin).toEqual([0, 0, 0]);
  expect(interceptPlane([2, -1, -1, 0]).origin).toEqual([0, 0, 0]);
  expect(interceptPlane([0, 1, -1, -1]).origin).toEqual([0, 0, 1]);
  const axes = [[1, 0, 0], [0, 1, 0], [-1, -1, 0], [0, 0, 1]];
  for (const idx of trainingPool('hex', 'plane')) {
    const plane = interceptPlane(idx);
    const scale = plane.level - plane.idx.reduce((s, v, n) => s + v * plane.origin[n], 0);
    axes.forEach((axis, n) => {
      if (idx[n] === 0) return;
      const at = plane.origin.map((o, k) => o + (axis[k] * scale) / idx[n]);
      expect(fracInCell(hex, at), `${idx.join(' ')} 轴 ${n}`).toBe(true);
    });
  }
});

it('晶向读数用约化指数的模', () => {
  const cubic210 = directionFacts('cubic', [2, 1, 0]);
  expect(cubic210.uvw).toEqual([2, 1, 0]);
  expect(cubic210.length).toBeCloseTo(Math.sqrt(5), 6);
  const hexPrism = directionFacts('hex', [1, 0, -1, 0]);
  expect(hexPrism.uvw).toEqual([2, 1, 0]);
  expect(hexPrism.length).toBeCloseTo(Math.sqrt(3), 6);
  const hexA = directionFacts('hex', [2, -1, -1, 0]);
  expect(hexA.uvw).toEqual([1, 0, 0]);
  expect(hexA.length).toBeCloseTo(1, 6);
  expect(weberUVW([2, -1, -1, 0])).toEqual([3, 0, 0]);
  const half = directionFacts('cubic', parseIndices('1/2 1 0'));
  expect(half.uvw).toEqual([1, 2, 0]);
  expect(half.length).toBeCloseTo(Math.sqrt(5), 6);
  const src = readFileSync(new URL('../modules/crystal.js', import.meta.url), 'utf8');
  expect(src.includes('weberUVW(shown)')).toBe(false);
  expect(src.includes('directionFacts')).toBe(true);
  expect(src.includes('|r|')).toBe(true);
  expect(src.includes('原点移至')).toBe(true);
  expect(src.includes('formatIntercept')).toBe(true);
});

it('识图换题放弃指定层位', () => {
    const src = readFileSync(new URL('../modules/crystal.js', import.meta.url), 'utf8');
    const ask = src.slice(src.indexOf('function ask'), src.indexOf('side.querySelector(\'#workflow\')'));
    expect(ask).toMatch(/state\.auto = true/);
    const cell = cellOf('cubic');
    expect(planeCut(cell, [1, 0, 0], 2).points.length).toBeLessThan(3);
    expect(planeCut(cell, [1, 0, 0], bestLayer(cell, [1, 0, 0]).layer).points.length).toBeGreaterThanOrEqual(4);
  });

  it('M-11 判等与最简长度', () => {
    expect(samePlane([2, 2, 2], [1, 1, 1])).toBe(true);
    expect(samePlane([-1, -1, -1], [1, 1, 1])).toBe(true);
    expect(samePlane([1, 0, 0], [0, 1, 0])).toBe(false);
    expect(sameDirection([2, 2, 2], [1, 1, 1])).toBe(true);
    expect(sameDirection([-1, -1, -1], [1, 1, 1])).toBe(false);
    expect(cubicLength([2, 0, 0])).toBeCloseTo(1, 6);
    expect(cubicLength([1, 0, 0])).toBeCloseTo(1, 6);
    expect(cubicLength([0.5, 0, 0])).toBeCloseTo(1, 6);
    expect(formatMiller([1, 0, 0], 'direction')).toBe('[1 0 0]');
    expect(formatMiller([1, -1, 0], 'plane')).toBe(`(1 ${'1'}\u0305 0)`);
    expect(formatMiller([2, -1, -1, 0], 'direction')).toBe(`[2 ${'1'}\u0305 ${'1'}\u0305 0]`);
    expect(parseIndices('11-20')).toEqual([1, 1, -2, 0]);
    expect(parseIndices('1/2 0 0')).toEqual([1, 0, 0]);
  });

  it('页面印出的上横线指数可以再读回去', () => {
    expect(parseIndices(formatMiller([1, -1, 0], 'plane'))).toEqual([1, -1, 0]);
    expect(parseIndices(formatMiller([2, -1, -1, 0], 'direction'))).toEqual([2, -1, -1, 0]);
    expect(parseIndices(`[1${'1'}\u03050]`)).toEqual([1, -1, 0]);
    expect(parseIndices('1 −1 0')).toEqual([1, -1, 0]);
  });
});
