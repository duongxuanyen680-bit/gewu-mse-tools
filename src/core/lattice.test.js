import { describe, expect, it } from 'vitest';
import { cartesian, nearestAtomDistance } from './geom.js';
import {
  DISPLAY_RADIUS,
  coordination,
  coordinationEdges,
  expandPrism,
  latticeFigure,
  bccOctahedral100Text,
  latticeModel,
  planarDensity,
} from './lattice.js';

function near(actual, expected) {
  expect(Math.abs(actual - expected)).toBeLessThan(0.001);
}

describe('点阵读数', () => {
  it('FCC 由几何得到表中的数', () => {
    const m = latticeModel('fcc');
    expect(m.atoms).toBe(4);
    expect(m.cn).toBe(12);
    expect(m.nOct).toBe(4);
    expect(m.nTet).toBe(8);
    near(m.apf, 0.74048);
    near(m.rOct[0].ratio, 0.414214);
    expect(m.rOct[0].family).toBe('⟨100⟩');
    near(m.rTet, 0.224745);
    expect(m.plane).toBe('{111}');
    expect(m.direction).toBe('⟨110⟩');
    const R = m.nn / 2;
    const d = nearestAtomDistance(m.oct[0], m.basis, m.vectors);
    near((d - R) / R, 0.414214);
    const wide = latticeModel('fcc', 2.5);
    near(wide.rOct[0].ratio, 0.414214);
    near(wide.rTet, 0.224745);
  });

  it('BCC 配位数在 1.10 倍处是 8，八面体有两个半径比', () => {
    const m = latticeModel('bcc');
    expect(m.atoms).toBe(2);
    expect(m.cn).toBe(8);
    expect(coordination(m.basis, m.vectors, 1.2)).toBe(14);
    expect(m.shells[1] / m.shells[0]).toBeCloseTo(2 / Math.sqrt(3), 4);
    expect(m.nOct).toBe(6);
    expect(m.nTet).toBe(12);
    near(m.apf, 0.680175);
    const along100 = m.rOct.find((s) => s.family === '⟨100⟩');
    const along110 = m.rOct.find((s) => s.family === '⟨110⟩');
    near(along100.ratio, 0.154701);
    near(along110.ratio, 0.632993);
    // REVIEW-827 L1277–1279，ch02 L630。课本表写作 0.154，不取四舍五入的 0.155。
    expect(bccOctahedral100Text(along100.ratio)).toBe('0.154');
    near(m.rTet, 0.290994);
    expect(m.plane).toBe('{110}');
    expect(m.direction).toBe('⟨111⟩');
    near(latticeModel('bcc', 3).rOct[0].ratio, m.rOct[0].ratio);
  });

  it('HCP 六棱柱计数与理想半径比', () => {
    const m = latticeModel('hcp');
    expect(m.atoms).toBe(6);
    expect(expandPrism(m.basis).length).toBe(6);
    expect(m.cn).toBe(12);
    expect(m.nOct).toBe(6);
    expect(m.nTet).toBe(12);
    near(m.apf, 0.74048);
    near(m.rOct[0].ratio, 0.414214);
    near(m.rTet, 0.224745);
    expect(m.plane).toBe('(0001)');
    expect(m.direction).toBe('⟨112\u03050⟩');
    const basal = planarDensity(m.basis, m.vectors, [0, 0, 1]);
    const prism = planarDensity(m.basis, m.vectors, [1, 0, 0]);
    expect(basal).toBeGreaterThan(prism);
  });
});

function dist(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

function uniqueCount(points) {
  return new Set(points.map((p) => p.map((v) => v.toFixed(4)).join(','))).size;
}

function edgeLengths(points) {
  const out = [];
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) out.push(dist(points[i], points[j]));
  }
  return out;
}

describe('点阵画面几何', () => {
  it('显示半径滑块两端不改变半径比和致密度', () => {
    expect(DISPLAY_RADIUS).toEqual({ min: 0.26, max: 0.48, step: 0.01, value: 0.34 });
    const low = latticeFigure('fcc', DISPLAY_RADIUS.min);
    const high = latticeFigure('fcc', DISPLAY_RADIUS.max);
    expect(low.displayRadius).toBe(0.26);
    expect(high.displayRadius).toBe(0.48);
    expect(low.metrics.a).toBe(1);
    expect(high.metrics.a).toBe(1);
    expect(low.metrics.apf).toBeCloseTo(high.metrics.apf, 12);
    expect(low.metrics.rTet).toBeCloseTo(high.metrics.rTet, 12);
    expect(low.metrics.rOct[0].ratio).toBeCloseTo(high.metrics.rOct[0].ratio, 12);
    expect(low.metrics.apf).toBeCloseTo((Math.PI * Math.SQRT2) / 6, 6);
    const bcc = latticeFigure('bcc', DISPLAY_RADIUS.max);
    expect(bcc.metrics.a).toBe(1);
    expect(bcc.metrics.apf).toBeCloseTo((Math.PI * Math.sqrt(3)) / 8, 6);
    expect(bcc.metrics.rOct.find((s) => s.family === '⟨100⟩').ratio).toBeCloseTo(2 / Math.sqrt(3) - 1, 6);
    expect(bcc.metrics.rOct.find((s) => s.family === '⟨110⟩').ratio).toBeCloseTo(4 / Math.sqrt(6) - 1, 6);
    expect(bcc.metrics.rTet).toBeCloseTo(Math.sqrt(5 / 3) - 1, 6);
  });

  it('半径比不随晶格常数 a 改变', () => {
    for (const type of ['fcc', 'bcc', 'hcp']) {
      const small = latticeModel(type, 0.26);
      const large = latticeModel(type, 0.48);
      expect(small.a).toBe(0.26);
      expect(large.a).toBe(0.48);
      expect(small.rTet).toBeCloseTo(large.rTet, 8);
      expect(small.apf).toBeCloseTo(large.apf, 8);
      expect(small.rOct[0].ratio).toBeCloseTo(large.rOct[0].ratio, 8);
    }
  });

  it('FCC 共享计数、相切和等距间隙', () => {
    const fig = latticeFigure('fcc');
    expect(fig.share.atoms).toBeCloseTo(4, 8);
    expect(fig.share.oct).toBeCloseTo(1 + 12 * 0.25, 8);
    expect(fig.share.tet).toBe(8);
    expect(fig.counts).toEqual({ vertices: 8, centers: 6, octaSites: 13, tetraSites: 8 });
    expect(uniqueCount(fig.vertices)).toBe(8);
    expect(uniqueCount(fig.octaSites)).toBe(13);
    expect(uniqueCount(fig.tetraSites)).toBe(8);
    expect(fig.tetraFrac).toHaveLength(8);
    for (const p of fig.tetraFrac) {
      expect(p.every((v) => v === 0.25 || v === 0.75)).toBe(true);
    }
    expect(fig.planeGap).toBeCloseTo(fig.nn, 6);
    expect(fig.directionGap).toBeCloseTo(fig.nn, 6);
    for (const site of fig.outlines.octa) {
      expect(site.neighbors).toHaveLength(6);
      const ds = site.neighbors.map((p) => dist(site.at, p));
      expect(Math.max(...ds) - Math.min(...ds)).toBeLessThan(1e-4);
    }
    for (const site of fig.outlines.tetra) {
      expect(site.neighbors).toHaveLength(4);
      const ds = site.neighbors.map((p) => dist(site.at, p));
      expect(Math.max(...ds) - Math.min(...ds)).toBeLessThan(1e-4);
    }
  });

  it('BCC 共享计数和不对称间隙', () => {
    const fig = latticeFigure('bcc');
    expect(fig.share.atoms).toBeCloseTo(8 * 0.125 + 1, 8);
    expect(fig.share.oct).toBeCloseTo(6 * 0.5 + 12 * 0.25, 8);
    expect(fig.share.tet).toBe(12);
    expect(fig.counts).toEqual({ vertices: 8, centers: 1, octaSites: 18, tetraSites: 24 });
    expect(uniqueCount(fig.octaSites)).toBe(18);
    expect(uniqueCount(fig.tetraSites)).toBe(24);
    expect(fig.planeGap).toBeCloseTo(fig.nn, 6);
    expect(fig.directionGap).toBeCloseTo(fig.nn, 6);
    for (const site of fig.outlines.octa) {
      const ds = site.neighbors.map((p) => dist(site.at, p)).sort((a, b) => a - b);
      expect(ds).toHaveLength(6);
      expect(ds[0]).toBeCloseTo(0.5, 4);
      expect(ds[1]).toBeCloseTo(0.5, 4);
      expect(ds[2]).toBeCloseTo(Math.SQRT2 / 2, 4);
      expect(ds[5]).toBeCloseTo(Math.SQRT2 / 2, 4);
      const edges = coordinationEdges(site.at, site.neighbors);
      expect(edges).toHaveLength(12);
      const close = site.neighbors.filter((p) => dist(site.at, p) < 0.55);
      expect(close).toHaveLength(2);
      expect(edges.some((edge) => edge.every((p) => close.some((c) => dist(c, p) < 1e-6)))).toBe(false);
    }
    for (const site of fig.outlines.tetra) {
      const ds = site.neighbors.map((p) => dist(site.at, p));
      expect(ds).toHaveLength(4);
      expect(Math.max(...ds) - Math.min(...ds)).toBeLessThan(1e-4);
      const edges = edgeLengths(site.neighbors);
      expect(Math.max(...edges) - Math.min(...edges)).toBeGreaterThan(0.05);
      expect(coordinationEdges(site.at, site.neighbors)).toHaveLength(6);
    }
  });

  it('HCP 六棱柱共享、展开去重和等距间隙', () => {
    const oct = expandPrism([[1 / 3, 2 / 3, 1 / 4], [1 / 3, 2 / 3, 3 / 4]]);
    const tet = expandPrism([
      [0, 0, 3 / 8], [0, 0, 5 / 8], [2 / 3, 1 / 3, 1 / 8], [2 / 3, 1 / 3, 7 / 8],
    ]);
    expect(oct).toHaveLength(6);
    expect(tet).toHaveLength(12);
    expect(uniqueCount(oct)).toBe(6);
    expect(uniqueCount(tet)).toBe(12);
    const fig = latticeFigure('hcp');
    expect(fig.share.atoms).toBeCloseTo(12 * (1 / 6) + 2 * (1 / 2) + 3, 8);
    expect(fig.share.oct).toBe(6);
    expect(fig.share.tet).toBe(12);
    expect(fig.counts).toEqual({ vertices: 12, centers: 5, octaSites: 6, tetraSites: 20 });
    expect(uniqueCount(fig.vertices)).toBe(12);
    expect(uniqueCount(fig.centers)).toBe(5);
    expect(uniqueCount(fig.octaSites)).toBe(6);
    expect(uniqueCount(fig.tetraSites)).toBe(20);
    expect(fig.ca).toBeCloseTo(Math.sqrt(8 / 3), 8);
    expect(fig.planeGap).toBeCloseTo(fig.nn, 6);
    expect(fig.directionGap).toBeCloseTo(fig.nn, 6);
    const along = fig.direction.to.map((v, i) => v - fig.direction.from[i]);
    expect(Math.hypot(along[1], along[2])).toBeLessThan(1e-6);
    expect(fig.direction.from[2]).toBeLessThan(0);
    const drawnAtoms = [...fig.vertices, ...fig.centers];
    for (const point of fig.plane) {
      expect(drawnAtoms.some((atom) => dist(atom, point) < 1e-4)).toBe(true);
      expect(Math.abs(point[2] - fig.direction.from[2])).toBeLessThan(1e-6);
    }
    for (const site of fig.outlines.octa) {
      const ds = site.neighbors.map((p) => dist(site.at, p));
      expect(ds).toHaveLength(6);
      expect(Math.max(...ds) - Math.min(...ds)).toBeLessThan(1e-3);
    }
    for (const site of fig.outlines.tetra) {
      const ds = site.neighbors.map((p) => dist(site.at, p));
      expect(ds).toHaveLength(4);
      expect(Math.max(...ds) - Math.min(...ds)).toBeLessThan(1e-3);
    }
  });

  it('HCP 六棱柱原子和间隙都是真实等距位置', () => {
    const m = latticeModel('hcp');
    const hosts = [];
    for (let i = -3; i <= 3; i++) {
      for (let j = -3; j <= 3; j++) {
        for (let k = -2; k <= 2; k++) {
          for (const basis of m.basis) hosts.push(cartesian([basis[0] + i, basis[1] + j, basis[2] + k], m.vectors));
        }
      }
    }
    const nearest = (point, count) => hosts
      .map((host) => dist(host, point))
      .filter((gap) => gap > 1e-6)
      .sort((left, right) => left - right)
      .slice(0, count);
    const spread = (gaps) => Math.max(...gaps) - Math.min(...gaps);
    const atoms = expandPrism(m.basis).map((site) => cartesian(site, m.vectors));
    const octa = m.oct.map((site) => cartesian(site, m.vectors));
    const tetra = m.tet.map((site) => cartesian(site, m.vectors));
    expect(atoms).toHaveLength(6);
    expect(octa).toHaveLength(6);
    expect(tetra).toHaveLength(12);
    for (const atom of atoms) {
      const gaps = nearest(atom, 12);
      expect(spread(gaps)).toBeLessThan(1e-4);
      expect(gaps[0]).toBeCloseTo(m.nn, 4);
    }
    for (const site of octa) expect(spread(nearest(site, 6))).toBeLessThan(1e-4);
    for (const site of tetra) expect(spread(nearest(site, 4))).toBeLessThan(1e-4);
    const fig = latticeFigure('hcp');
    const drawn = [...fig.vertices, ...fig.centers];
    const layer = Math.sqrt(2 / 3);
    const scale = 1.32;
    const placed = (point) => [point[0] * scale, point[1] * scale, (point[2] - layer) * scale];
    for (const atom of atoms) {
      expect(drawn.some((point) => dist(point, placed(atom)) < 1e-3)).toBe(true);
    }
    for (const site of tetra) {
      expect(fig.tetraSites.some((point) => dist(point, placed(site)) < 1e-3)).toBe(true);
    }
    for (const site of fig.octaSites) {
      const crystal = [site[0] / scale, site[1] / scale, site[2] / scale + layer];
      expect(spread(nearest(crystal, 6))).toBeLessThan(1e-3);
    }
  });
});
