import { describe, expect, it } from 'vitest';
import {
  amounts,
  contains,
  featureMarks,
  fromXY,
  horizontal,
  interior,
  isothermCaptions,
  limitedSolidusRidges,
  liquidArcs,
  modelById,
  phaseVolumes,
  regionAt,
  temperatureSpec,
  toXY,
} from './ternary.js';
import { auditModel } from './ternary-audit.js';

describe('固态有限互溶三元共晶重做验收', () => {
  const model = modelById('limited');
  const spec = temperatureSpec('limited');

  it('三个二元共晶温度依次拉开，三相三角形随降温逐个出现', () => {
    const temps = Object.values(spec.edges).map((edge) => edge.t).sort((a, b) => a - b);
    expect(temps[0]).toBeGreaterThan(spec.te + 0.05);
    expect(temps[1] - temps[0]).toBeGreaterThan(0.05);
    expect(temps[2] - temps[1]).toBeGreaterThan(0.05);
    expect(temps[2]).toBeLessThan(Math.min(spec.A, spec.B, spec.C));

    const threePhases = (T) => horizontal(model, T)
      .filter((row) => row.kind === '三相')
      .map((row) => row.name)
      .sort();
    expect(threePhases(0.74)).toEqual([]);
    expect(threePhases(0.58)).toEqual(['L+α+γ']);
    expect(threePhases(0.47)).toEqual(['L+α+β', 'L+α+γ']);
    expect(threePhases(0.37)).toEqual(['L+α+β', 'L+α+γ', 'L+β+γ']);
  });

  it('液固界呈弯曲弧，三相区仍为直边三角形', () => {
    const rows = horizontal(model, 0.47);
    const fan = rows.find((row) => row.name === 'L+α');
    expect(fan.polygon.length).toBeGreaterThan(10);
    for (const tri of rows.filter((row) => row.kind === '三相')) {
      expect(tri.polygon).toHaveLength(3);
    }
  });

  it('T=te 为单一四相平面且带 E (L) 内部标注，不分块', () => {
    const rows = horizontal(model, model.te);
    const plane = rows.find((row) => row.kind === '四相平面');
    expect(plane).toBeTruthy();
    expect(plane.parts).toBeNull();
    expect(plane.interiorLabel?.text).toBe('E (L)');
    expect(contains(plane.interiorLabel.point, plane.polygon)).toBe(true);
    expect(plane.shape).toBeTruthy();
  });

  it('投影等温线各条完整且给出 6 条单变量固相线与 a/b/c 顶点', () => {
    const arcs = liquidArcs(model);
    for (const t of model.isotherms) {
      expect(arcs.filter((arc) => arc.t === t)).toHaveLength(3);
    }
    const { ridges, corners } = limitedSolidusRidges(model);
    expect(ridges).toHaveLength(6);
    expect(corners.map((c) => c.text)).toEqual(['a', 'b', 'c']);
    for (const c of corners) {
      expect(contains(c.w, horizontal(model, model.te).find((r) => r.kind === '四相平面').polygon)).toBe(true);
    }
    // a/b/c 不应放进 featureMarks.points，避免与 B=10% 距离测试冲突。
    expect(featureMarks(model).points.map((p) => p.text).sort()).toEqual(['E', 'e₁', 'e₂', 'e₃']);
  });

  it('等温截面全部温度相名不重叠、不越界、不跨区', () => {
    const scale = 520;
    for (let k = 90; k >= 2; k -= 1) {
      const T = k / 100;
      const rows = horizontal(model, T).filter((row) => row.polygon.length >= 3);
      const drawn = isothermCaptions(model, T, scale);
      for (let i = 0; i < drawn.length; i += 1) {
        const a = drawn[i];
        const corners = a.corners || [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [a.x + u * a.half, a.y + v * (a.halfH || 8)]);
        const pts = corners.map(([x, y]) => fromXY(x / scale, y / scale));
        const home = rows.find((row) => contains(pts[0], row.polygon));
        expect(pts.every((w) => home && contains(w, home.polygon)), `T=${T} ${a.caption}`).toBe(true);
        for (let j = i + 1; j < drawn.length; j += 1) {
          const b = drawn[j];
          const apart = Math.abs(a.x - b.x) >= a.half + b.half || Math.abs(a.y - b.y) >= (a.halfH || 8) + (b.halfH || 8);
          expect(apart, `T=${T} ${a.caption} vs ${b.caption}`).toBe(true);
        }
      }
      if (Math.abs(T - model.te) < 1e-9) {
        const plane = rows.find((row) => row.kind === '四相平面');
        const cap = drawn.find((spot) => spot.caption === 'L+α+β+γ');
        expect(cap).toBeTruthy();
        const [ex, ey] = toXY(plane.interiorLabel.point).map((v) => v * scale);
        const apartFromE = Math.abs(cap.x - ex) >= cap.half + 26 || Math.abs(cap.y - (ey - 18)) >= (cap.halfH || 8) + 10;
        expect(apartFromE, 'L+α+β+γ 避让 E (L)').toBe(true);
      }
    }
  }, 60_000);

  // 固溶体初晶的结线连固相线与液相线，不过纯顶角；跨三相区边界时极限结线就是三角形的边，相分数连续。
  // https://www.doitpoms.ac.uk/tlplib/phase3_diagrams/ties.php
  it('L+固溶体杠杆跨三相区边界连续（A1）', () => {
    const across = (a, b, T) => {
      const p = amounts(model, a, T);
      const q = amounts(model, b, T);
      return { p, q, jump: Math.max(...['β', 'L'].map((k) => Math.abs((p.fractions[k] ?? 0) - (q.fractions[k] ?? 0)))) };
    };
    const reported = across([0.06843, 0.81340, 0.11817], [0.06843, 0.81370, 0.11788], 0.35);
    expect(reported.p.name).toBe('L+β+γ');
    expect(reported.q.name).toBe('L+β');
    expect(reported.jump).toBeLessThan(0.01);

    let edges = 0;
    for (const T of [0.34, 0.37, 0.4, 0.45, 0.5, 0.55, 0.6, 0.65]) {
      for (const tri of horizontal(model, T).filter((row) => row.kind === '三相' && row.phases.includes('L'))) {
        const liquid = tri.polygon[tri.phases.indexOf('L')];
        for (const solid of tri.phases.filter((phase) => phase !== 'L')) {
          const s = tri.polygon[tri.phases.indexOf(solid)];
          const other = toXY(tri.polygon[3 - tri.phases.indexOf('L') - tri.phases.indexOf(solid)]);
          const [sx, sy] = toXY(s);
          const [lx, ly] = toXY(liquid);
          const len = Math.hypot(lx - sx, ly - sy);
          let n = [-(ly - sy) / len, (lx - sx) / len];
          if (n[0] * (other[0] - sx) + n[1] * (other[1] - sy) < 0) n = n.map((v) => -v);
          for (const f of [0.1, 0.3, 0.5, 0.7, 0.9]) {
            const x = sx + (lx - sx) * f;
            const y = sy + (ly - sy) * f;
            const inTri = fromXY(x + n[0] * 1e-7, y + n[1] * 1e-7);
            const inFan = fromXY(x - n[0] * 1e-7, y - n[1] * 1e-7);
            const p = amounts(model, inTri, T);
            const q = amounts(model, inFan, T);
            expect(p.name, `T=${T} ${tri.name}`).toBe(tri.name);
            expect(q.name, `T=${T} ${tri.name}`).toBe(`L+${solid}`);
            for (const k of [solid, 'L']) expect(Math.abs(p.fractions[k] - q.fractions[k]), `T=${T} ${tri.name}|L+${solid} f=${f} ${k}`).toBeLessThan(1e-3);
            edges += 1;
          }
        }
      }
    }
    expect(edges).toBeGreaterThan(60);
  });

  it('L+固溶体结线两端落在固相线与液相线上，同温互不相交（A1）', () => {
    const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    for (const T of [0.35, 0.45, 0.55, 0.62, 0.75, 0.85]) {
      const rows = horizontal(model, T);
      const liquid = rows.find((row) => row.name === 'L');
      for (const fan of rows.filter((row) => /^L\+[αβγ]$/.test(row.name))) {
        const solid = fan.name.slice(2);
        const single = rows.find((row) => row.name === solid);
        const ties = [];
        for (let a = 0; a <= 50; a += 1) {
          for (let b = 0; a + b <= 50; b += 1) {
            const w = [a / 50, b / 50, (50 - a - b) / 50];
            if (regionAt(model, w, T) !== fan) continue;
            const pack = amounts(model, w, T);
            const [l, s] = pack.tie;
            expect(contains(s, single.polygon), `T=${T} ${fan.name} 固相端`).toBe(true);
            expect(contains(l, liquid.polygon), `T=${T} ${fan.name} 液相端`).toBe(true);
            const back = w.map((_, i) => pack.fractions[solid] * s[i] + pack.fractions.L * l[i]);
            expect(Math.max(...back.map((v, i) => Math.abs(v - w[i]))), `T=${T} ${fan.name}`).toBeLessThan(1e-9);
            ties.push([toXY(l), toXY(s)]);
          }
        }
        expect(ties.length, `T=${T} ${fan.name}`).toBeGreaterThan(0);
        for (let i = 0; i < ties.length; i += 1) {
          for (let j = i + 1; j < ties.length; j += 1) {
            const [p, q] = ties[i];
            const [r, s] = ties[j];
            const proper = cross(p, q, r) * cross(p, q, s) < -1e-18 && cross(r, s, p) * cross(r, s, q) < -1e-18;
            expect(proper, `T=${T} ${fan.name} 结线相交`).toBe(false);
          }
        }
      }
    }
  }, 60_000);

  // 固固两相区的结线一端在 α 溶解度线上，一端在 β 溶解度线上；两侧极限结线是二元结线和三相三角形的边。
  const SOLID_TEMPS = [0.64, 0.6, 0.5, 0.45, 0.4, 0.35, 0.3, 0.2, 0.1, 0.02, 0];
  const solidPairs = (T) => horizontal(model, T).filter((row) => row.kind === '两相' && !row.phases.includes('L'));

  it('固固两相区格点含量非空，结线两端落在两个单相区边界上，同温互不相交', () => {
    const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    let regions = 0;
    for (const T of [...SOLID_TEMPS, model.te]) {
      const rows = horizontal(model, T);
      for (const pair of solidPairs(T)) {
        regions += 1;
        const ties = [];
        for (let a = 0; a <= 60; a += 1) {
          for (let b = 0; a + b <= 60; b += 1) {
            const w = [a / 60, b / 60, (60 - a - b) / 60];
            if (regionAt(model, w, T) !== pair) continue;
            const pack = amounts(model, w, T);
            expect(pack.fractions, `T=${T} ${pair.name} ${w}`).not.toBeNull();
            const names = Object.keys(pack.fractions);
            expect(names.slice().sort()).toEqual(pair.phases.slice().sort());
            names.forEach((phase, i) => {
              const single = rows.find((row) => row.name === phase);
              const end = pack.tie[i];
              expect(contains(end, single.polygon) && !interior(end, single.polygon), `T=${T} ${pair.name} ${phase} 端`).toBe(true);
            });
            const back = w.map((_, k) => Object.values(pack.fractions).reduce((s, f, i) => s + f * pack.tie[i][k], 0));
            expect(Math.max(...back.map((v, k) => Math.abs(v - w[k]))), `T=${T} ${pair.name}`).toBeLessThan(1e-9);
            ties.push(pack.tie.map(toXY));
          }
        }
        expect(ties.length, `T=${T} ${pair.name}`).toBeGreaterThan(0);
        for (let i = 0; i < ties.length; i += 1) {
          for (let j = i + 1; j < ties.length; j += 1) {
            const [p, q] = ties[i];
            const [r, s] = ties[j];
            const proper = cross(p, q, r) * cross(p, q, s) < -1e-18 && cross(r, s, p) * cross(r, s, q) < -1e-18;
            expect(proper, `T=${T} ${pair.name} 结线相交`).toBe(false);
          }
        }
      }
    }
    expect(regions).toBeGreaterThan(20);
  }, 60_000);

  it('跨固固两相区边界相分数连续：溶解度线、三相三角形边两侧', () => {
    let edges = 0;
    for (const T of SOLID_TEMPS) {
      for (const pair of solidPairs(T)) {
        const poly = pair.polygon;
        const centre = toXY(poly.reduce((s, p) => s.map((v, k) => v + p[k] / poly.length), [0, 0, 0]));
        for (let e = 0; e < poly.length; e += 1) {
          const a = toXY(poly[e]);
          const b = toXY(poly[(e + 1) % poly.length]);
          const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
          let n = [-(b[1] - a[1]) / len, (b[0] - a[0]) / len];
          if (n[0] * (centre[0] - a[0]) + n[1] * (centre[1] - a[1]) < 0) n = n.map((v) => -v);
          for (const f of [0.1, 0.3, 0.5, 0.7, 0.9]) {
            const x = a[0] + (b[0] - a[0]) * f;
            const y = a[1] + (b[1] - a[1]) * f;
            const inside = fromXY(x + n[0] * 1e-7, y + n[1] * 1e-7);
            const outside = fromXY(x - n[0] * 1e-7, y - n[1] * 1e-7);
            // 二元边外面不是成分三角形。
            if (Math.min(...outside) < 0) continue;
            const p = amounts(model, inside, T);
            const q = amounts(model, outside, T);
            expect(p.name, `T=${T} ${pair.name} 边${e}`).toBe(pair.name);
            expect(q.name, `T=${T} ${pair.name} 边${e}`).not.toBe(pair.name);
            for (const k of new Set([...Object.keys(p.fractions), ...Object.keys(q.fractions)])) {
              expect(Math.abs((p.fractions[k] ?? 0) - (q.fractions[k] ?? 0)), `T=${T} ${pair.name}|${q.name} f=${f} ${k}`).toBeLessThan(1e-3);
            }
            edges += 1;
          }
        }
      }
    }
    expect(edges).toBeGreaterThan(200);
  });

  it('3D 体积完整到达纯组元熔点且固相内部接缝不封口', () => {
    const shells = phaseVolumes(model);
    const liq = shells.filter((sh) => sh.opacityRole === 'liquidus');
    expect(liq).toHaveLength(3);
    const tops = liq.map((sh) => Math.max(...sh.rings.flatMap((r) => r.map((p) => p[2])))).sort((a, b) => a - b);
    expect(tops[0]).toBeGreaterThan(0.879);
    expect(tops[1]).toBeGreaterThan(0.909);
    expect(tops[2]).toBeGreaterThan(0.939);
    const alphaParts = shells.filter((sh) => sh.opacityRole === 'volume' && sh.name === 'α').sort((a, b) => a.rings[0][0][2] - b.rings[0][0][2]);
    expect(alphaParts.length).toBeGreaterThan(1);
    expect(alphaParts[0].caps.hi).toBe(false);
    expect(alphaParts[alphaParts.length - 1].caps.lo).toBe(false);
    expect(alphaParts.every((sh) => sh.caps.tracks)).toBe(true);
  });

  it('快速审计（0.05 网格）零失败', () => {
    const res = auditModel(model, { step: 0.05, amountStep: 0.1, tieStep: 0.2, temperatureStep: 0.1 });
    const fails = res.issues.filter((item) => item.severity !== 'info');
    expect(fails).toEqual([]);
  }, 30_000);

  // 全量审计只在 npm run audit（vitest --mode audit）里跑。
  if (import.meta.env.MODE === 'audit') {
    it('5151 点全量审计零失败', () => {
      const res = auditModel(model);
      const fails = res.issues.filter((item) => item.severity !== 'info');
      expect(fails).toEqual([]);
      const counts = res.issues.reduce((acc, item) => {
        acc[item.code] = (acc[item.code] || 0) + 1;
        return acc;
      }, {});
      expect(counts.NEAR_HORIZONTAL || 0).toBeLessThanOrEqual(5);
      expect(counts.COOLING_DEGENERATE || 0).toBeLessThanOrEqual(19);
    }, 180_000);
  }
});
