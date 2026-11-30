import { describe, expect, it } from 'vitest';
import { add, cross, dot, len, mul, norm, sub } from './geom.js';
import {
  DENSITY,
  GLYPH,
  LOCKED_ZONE,
  CAMERA_HOME,
  POLE_SHELL,
  SPHERE_RADIUS,
  diskMarkerPoint,
  fittedDistance,
  glyphHitRadius,
  fccSlip,
  measurePair,
  homeCamera,
  majorZones,
  onZone,
  pickPole,
  planeZoneArcs,
  poleOf,
  poleShellPoint,
  polesUpTo,
  reduceStereoPointer,
  sameAxis,
  stereoLift,
  stereoProject,
  symmetryText,
  worldToNdc,
  zonesUpTo,
  zoneArcs2d,
  zoneLoop3d,
} from './stereo.js';

const TABLE = [
  { hkl: [0, 0, 1], theta: 0, thetaText: '0.0', r: 0, rText: '0.000', fold: '四重', family: '⟨100⟩' },
  { hkl: [1, 0, 0], theta: 90, thetaText: '90.0', r: 1, rText: '1.000', fold: '四重', family: '⟨100⟩' },
  { hkl: [1, 1, 0], theta: 90, thetaText: '90.0', r: 1, rText: '1.000', fold: '二重', family: '⟨110⟩' },
  { hkl: [0, 1, 1], theta: 45, thetaText: '45.0', r: 0.414214, rText: '0.414', fold: '二重', family: '⟨110⟩' },
  { hkl: [1, 1, 1], theta: 54.735610, thetaText: '54.7', r: 0.517638, rText: '0.518', fold: '三重', family: '⟨111⟩' },
  { hkl: [1, 1, 2], theta: 35.264390, thetaText: '35.3', r: 0.317837, rText: '0.318', fold: '一般', family: '一般' },
  { hkl: [0, 1, 2], theta: 26.565051, thetaText: '26.6', r: 0.236068, rText: '0.236', fold: '一般', family: '一般' },
  { hkl: [1, 2, 2], theta: 48.189685, thetaText: '48.2', r: 0.447214, rText: '0.447', fold: '一般', family: '一般' },
  { hkl: [0, 1, 3], theta: 18.434949, thetaText: '18.4', r: 0.162278, rText: '0.162', fold: '一般', family: '一般' },
];

const POLES13 = [
  [0, 0, 1], [0, 1, 0], [1, 0, 0],
  [-1, 0, 1], [-1, 1, 0], [0, -1, 1],
  [0, 1, 1], [1, 0, 1], [1, 1, 0],
  [-1, -1, 1], [-1, 1, 1], [1, -1, 1], [1, 1, 1],
];

describe('极射投影', () => {
  it('P-01 极点表的夹角、半径和对称', () => {
    for (const row of TABLE) {
      const p = poleOf(...row.hkl);
      expect(p.hkl).toEqual(row.hkl);
      expect(Math.abs(p.theta - row.theta)).toBeLessThan(0.05);
      expect(Math.abs(p.r - row.r)).toBeLessThan(0.0005);
      expect(p.thetaText).toBe(row.thetaText);
      expect(p.rText).toBe(row.rText);
      expect(p.fold).toBe(row.fold);
      expect(p.family).toBe(row.family);
    }
    const general = poleOf(2, 1, 0);
    expect(general.fold).toBe('一般');
    expect(Math.abs(general.theta - 90)).toBeLessThan(0.05);
    expect(Math.abs(general.r - 1)).toBeLessThan(0.0005);
    const extra = poleOf(2, 2, 1);
    expect(extra.hkl).toEqual([2, 2, 1]);
    expect(Math.abs(extra.theta - 70.528779)).toBeLessThan(0.05);
    expect(Math.abs(extra.r - 0.707107)).toBeLessThan(0.0005);
    expect(poleOf(2, 2, 2).hkl).toEqual([1, 1, 1]);
    expect(poleOf(0, 0, -1).hkl).toEqual([0, 0, 1]);
    expect(poleOf(-1, -1, -2).hkl).toEqual([1, 1, 2]);
  });

  it('P-01 几个极点的投影坐标', () => {
    const c001 = poleOf(0, 0, 1);
    const c100 = poleOf(1, 0, 0);
    const c110 = poleOf(1, 1, 0);
    const c011 = poleOf(0, 1, 1);
    const c111 = poleOf(1, 1, 1);
    expect(Math.hypot(c001.x, c001.y)).toBeLessThan(1e-9);
    expect(c100.x).toBeCloseTo(1, 6);
    expect(c100.y).toBeCloseTo(0, 6);
    expect(c110.x).toBeCloseTo(0.707107, 5);
    expect(c110.y).toBeCloseTo(0.707107, 5);
    expect(c011.x).toBeCloseTo(0, 6);
    expect(c011.y).toBeCloseTo(0.414214, 5);
    expect(c111.x).toBeCloseTo(c111.y, 8);
    expect(Math.hypot(c111.x, c111.y)).toBeCloseTo(0.517638, 5);
    const back = stereoLift(stereoProject([0, 1, 1]));
    expect(back[0]).toBeCloseTo(0, 6);
    expect(back[1]).toBeCloseTo(Math.SQRT1_2, 6);
    expect(back[2]).toBeCloseTo(Math.SQRT1_2, 6);
  });

  it('P-02 上半球极点个数', () => {
    const low = polesUpTo(3);
    expect(low).toHaveLength(13);
    expect(polesUpTo(9)).toHaveLength(49);
    expect(polesUpTo(27)).toHaveLength(253);
    const keys = low.map((p) => p.hkl.join(',')).sort();
    expect(keys).toEqual(POLES13.map((p) => p.join(',')).sort());
    const again = new Set(polesUpTo(27).map((p) => p.hkl.join(',')));
    expect(again.size).toBe(253);
  });

  it('P-03 [0−11] 晶带经过 (100)(111)(011)', () => {
    for (const hkl of [[1, 0, 0], [1, 1, 1], [0, 1, 1]]) {
      expect(onZone(hkl, LOCKED_ZONE)).toBe(true);
      expect(onZone(hkl, [0, 1, -1])).toBe(true);
    }
    expect(onZone([1, 1, 1], [0, 0, 1])).toBe(false);
    const hit = majorZones().find((z) => sameAxis(z.axis, LOCKED_ZONE));
    expect(hit).toBeTruthy();
    expect(hit.family).toBe('⟨110⟩');
    const families = new Set(majorZones().map((z) => z.family));
    expect([...families].sort()).toEqual(['⟨100⟩', '⟨110⟩', '⟨111⟩']);
    const arc = zoneArcs2d(LOCKED_ZONE, 64).flat();
    expect(arc.length).toBeGreaterThan(8);
    for (const xy of arc) {
      const back = stereoLift(xy);
      expect(Math.abs(dot(back, LOCKED_ZONE))).toBeLessThan(1e-8);
      expect(back[2]).toBeGreaterThan(-1e-8);
    }
    const ends = [arc[0], arc[arc.length - 1]];
    for (const xy of ends) expect(Math.hypot(xy[0], xy[1])).toBeCloseTo(1, 5);
    for (const p of zoneLoop3d(LOCKED_ZONE, 64)) {
      expect(Math.abs(p[0] * 0 + p[1] * -1 + p[2] * 1)).toBeLessThan(1e-8);
      expect(Math.hypot(...p)).toBeCloseTo(1, 6);
    }
    const onArc = (hkl) => {
      const xy = stereoProject(hkl);
      const best = arc.reduce((m, p) => Math.min(m, Math.hypot(p[0] - xy[0], p[1] - xy[1])), Infinity);
      expect(best).toBeLessThan(0.03);
    };
    onArc([1, 0, 0]);
    onArc([1, 1, 1]);
    onArc([0, 1, 1]);
  });

  it('(123) 是一般方向，半径按 tan(θ/2)', () => {
    const p = poleOf(1, 2, 3);
    expect(p.hkl).toEqual([1, 2, 3]);
    expect(p.fold).toBe('一般');
    expect(GLYPH[p.fold]).toBe('circle');
    expect(GLYPH['四重']).toBe('square');
    expect(GLYPH['三重']).toBe('triangle');
    expect(GLYPH['二重']).toBe('lens');
    expect(symmetryText('四重')).toBe('四重对称轴');
    expect(symmetryText('一般')).toBe('一般方向');
    const theta = (Math.acos(3 / Math.sqrt(14)) * 180) / Math.PI;
    expect(p.theta).toBeCloseTo(theta, 5);
    expect(p.r).toBeCloseTo(Math.tan(((theta * Math.PI) / 180) / 2), 5);
  });

  it('密度三档的晶带上限，基础档只有 {100} 和 {110}', () => {
    expect(DENSITY.map((d) => [d.limit, d.zoneLimit])).toEqual([[3, 2], [9, 6], [27, 11]]);
    expect(DENSITY.find((d) => d.label === '常用').limit).toBe(9);
    const basic = zonesUpTo(2).map((z) => z.axis.join(','));
    expect(basic.sort()).toEqual([
      '0,0,1', '0,1,0', '1,0,0',
      '0,1,-1', '0,1,1', '1,-1,0', '1,0,-1', '1,0,1', '1,1,0',
    ].sort());
    expect(zonesUpTo(2).some((z) => z.normSq === 3)).toBe(false);
    expect(zonesUpTo(6)).toHaveLength(37);
    expect(zonesUpTo(11)).toHaveLength(73);
    for (const z of zonesUpTo(11)) expect(z.normSq).toBeLessThanOrEqual(11);
  });

  function sameHkl(a, b) {
    return a && b && a.length === b.length && a.every((value, index) => value === b[index]);
  }

  function poolAt(limit) {
    const sphere = polesUpTo(limit).map((record) => ({
      hkl: record.hkl,
      fold: record.fold,
      layer: 'sphere',
      point: poleShellPoint(record.hkl),
      selected: sameHkl(record.hkl, [1, 1, 1]),
    }));
    const disk = polesUpTo(3).map((record) => ({
      hkl: record.hkl,
      fold: record.fold,
      layer: 'disk',
      point: diskMarkerPoint(record),
      selected: sameHkl(record.hkl, [1, 1, 1]),
    }));
    return { sphere, disk, all: [...sphere, ...disk] };
  }

  it('默认相机下射线穿过极点就选中它自己', () => {
    const misses = [];
    let sphereRays = 0;
    let diskRays = 0;
    for (const aspect of [960 / 640, 1.15, 1.7]) {
      const camera = homeCamera(aspect);
      for (const limit of [3, 9, 27]) {
        const { sphere, disk, all } = poolAt(limit);
        for (const candidate of sphere) {
          sphereRays += 1;
          const hit = pickPole(all, worldToNdc(candidate.point, camera), camera);
          if (!hit || !sameHkl(hit.hkl, candidate.hkl) || hit.layer !== 'sphere') {
            misses.push(`${limit}@${aspect.toFixed(2)} S ${candidate.hkl} -> ${hit ? `${hit.hkl}/${hit.layer}` : 'none'}`);
          }
        }
        for (const candidate of disk) {
          diskRays += 1;
          const hit = pickPole(all, worldToNdc(candidate.point, camera), camera);
          if (!hit || !sameHkl(hit.hkl, candidate.hkl) || hit.layer !== 'disk') {
            misses.push(`${limit}@${aspect.toFixed(2)} D ${candidate.hkl} -> ${hit ? `${hit.hkl}/${hit.layer}` : 'none'}`);
          }
        }
      }
    }
    expect(sphereRays).toBe((13 + 49 + 253) * 3);
    expect(diskRays).toBe(13 * 3 * 3);
    expect(misses, misses.slice(0, 12).join(' | ')).toEqual([]);
  });

  it('常用档点击 (111) 和 (011) 不会选到邻近极点', () => {
    const camera = homeCamera(960 / 640);
    const { sphere, all } = poolAt(9);
    const click = (hkl) => {
      const candidate = sphere.find((item) => sameHkl(item.hkl, hkl));
      return pickPole(all, worldToNdc(candidate.point, camera), camera);
    };
    expect(click([1, 1, 1]).hkl).toEqual([1, 1, 1]);
    expect(click([0, 1, 1]).hkl).toEqual([0, 1, 1]);
    expect(glyphHitRadius('一般', 0.1)).toBeLessThan(0.15);
    expect(glyphHitRadius('二重', 0.1)).toBeLessThan(0.15);
  });

  it('点在符号表面上仍选中该极点，不会选到旁边更大的命中球', () => {
    const camera = homeCamera(960 / 640);
    const { all } = poolAt(9);
    const inside = (hkl, steps) => {
      const candidate = all.find((item) => item.layer === 'sphere' && sameHkl(item.hkl, hkl));
      const toward = norm(sub(camera.eye, candidate.point));
      const axis = Math.abs(toward[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1];
      const x = norm(cross(axis, toward));
      const y = cross(toward, x);
      return steps.map((i) => {
        const angle = (i / 8) * Math.PI * 2;
        const offset = add(mul(x, Math.cos(angle)), mul(y, Math.sin(angle)));
        const point = add(candidate.point, mul(offset, 0.05 * 0.85));
        return pickPole(all, worldToNdc(point, camera), camera);
      });
    };
    for (const hit of inside([1, 0, 2], [0, 1, 2, 3, 4])) {
      expect(hit && hit.hkl).toEqual([1, 0, 2]);
      expect(hit.layer).toBe('sphere');
    }
    for (const hit of inside([2, -1, 1], [1, 2, 3, 4, 5])) {
      expect(hit && hit.hkl).toEqual([2, -1, 1]);
      expect(hit.layer).toBe('sphere');
    }
  });

  it('双击只复位相机，不改选中极点', () => {
    const step = (state, event) => reduceStereoPointer(state, event);
    let state = { selected: [1, 1, 1], snapshot: null, resetCamera: false };
    state = step(state, { type: 'pointerdown' });
    state = step(state, { type: 'pointerup', moved: 0, target: [0, 1, 1] });
    state = step(state, { type: 'pointerdown' });
    state = step(state, { type: 'pointerup', moved: 0, target: [2, 1, 2] });
    state = step(state, { type: 'dblclick' });
    expect(state.selected).toEqual([1, 1, 1]);
    expect(state.resetCamera).toBe(true);
    expect(state.snapshot).toBe(null);

    state = { selected: [1, 1, 1], snapshot: null, resetCamera: false };
    state = step(state, { type: 'pointerdown' });
    state = step(state, { type: 'pointerup', moved: 1, target: [1, 1, 0] });
    state = step(state, { type: 'settle' });
    state = step(state, { type: 'pointerdown' });
    state = step(state, { type: 'pointerup', moved: 0, target: [0, 0, 1] });
    state = step(state, { type: 'pointerdown' });
    state = step(state, { type: 'pointerup', moved: 0, target: [0, 1, 0] });
    state = step(state, { type: 'dblclick' });
    expect(state.selected).toEqual([1, 1, 0]);
    expect(state.resetCamera).toBe(true);

    state = { selected: [1, 1, 1], snapshot: null, resetCamera: false };
    state = step(state, { type: 'pointerdown' });
    state = step(state, { type: 'pointerup', moved: 40, target: [0, 1, 1] });
    expect(state.selected).toEqual([1, 1, 1]);
    expect(state.resetCamera).toBe(false);

    state = { selected: [1, 1, 1], snapshot: null, resetCamera: false };
    state = step(state, { type: 'pointerdown', gapMs: 1000 });
    state = step(state, { type: 'pointerup', moved: 0, target: [1, 1, 0] });
    state = step(state, { type: 'pointerdown', gapMs: 800 });
    state = step(state, { type: 'pointerup', moved: 0, target: [0, 0, 1] });
    state = step(state, { type: 'pointerdown', gapMs: 40 });
    state = step(state, { type: 'pointerup', moved: 0, target: [0, 1, 0] });
    state = step(state, { type: 'dblclick' });
    expect(state.selected).toEqual([1, 1, 0]);

    state = { selected: [1, 1, 1], snapshot: null, resetCamera: false, down: false };
    state = step(state, { type: 'pointerdown', gapMs: 1000 });
    state = step(state, { type: 'pointerup', moved: 0, target: [0, 1, 1] });
    state = step(state, { type: 'pointerdown', gapMs: 600 });
    state = step(state, { type: 'settle' });
    state = step(state, { type: 'pointerup', moved: 0, target: [0, 0, 1] });
    state = step(state, { type: 'pointerdown', gapMs: 40 });
    state = step(state, { type: 'pointerup', moved: 0, target: [1, 0, 0] });
    state = step(state, { type: 'dblclick' });
    expect(state.selected).toEqual([0, 1, 1]);
  });

  it('选中标记和射线与普通极点同一壳层', () => {
    expect(POLE_SHELL).toBeCloseTo(1.018, 6);
    for (const hkl of [[1, 1, 1], [0, 1, 1], [0, 0, 1], [1, 1, 0]]) {
      expect(Math.hypot(...poleShellPoint(hkl))).toBeCloseTo(SPHERE_RADIUS * 1.018, 6);
    }
  });

  it('晶带弧端点落在基圆上，(110) 在 [1 −1 3] 弧上', () => {
    for (const axis of [[1, -1, 3], [1, 0, 0], [1, 1, 1], [0, -1, 1], [2, 1, -2]]) {
      for (const arc of planeZoneArcs(axis)) {
        expect(arc.length).toBeGreaterThan(8);
        for (const xy of [arc[0], arc[arc.length - 1]]) {
          expect(Math.hypot(xy[0], xy[1])).toBeGreaterThan(0.999);
        }
      }
    }
    const pole = stereoProject([1, 1, 0]);
    let miss = Infinity;
    for (const arc of planeZoneArcs([1, -1, 3])) {
      for (const xy of arc) miss = Math.min(miss, Math.hypot(xy[0] - pole[0], xy[1] - pole[1]));
    }
    expect(miss * SPHERE_RADIUS).toBeLessThan(0.02);
  });

  it('默认相机沿原站方向，距离随画幅收进参考球', () => {
    expect(CAMERA_HOME[0]).toBeCloseTo(0.82, 5);
    expect(CAMERA_HOME[1]).toBeCloseTo(-1, 5);
    expect(CAMERA_HOME[2]).toBeCloseTo(0.58, 5);
    const vertical = (36 * Math.PI) / 180;
    const expectDist = ((2.45 + 0.48) / Math.tan(vertical / 2)) * 1.06;
    expect(fittedDistance(1)).toBeCloseTo(expectDist, 5);
    expect(fittedDistance(1.4)).toBeCloseTo(expectDist, 5);
  });

  it('两晶面的夹角和晶带轴', () => {
    const records = polesUpTo(3);
    const m = measurePair([1, 0, 0], [1, 1, 1], records);
    expect(m.angle).toBeCloseTo(54.7356, 3);
    expect(m.axis).toEqual(LOCKED_ZONE);
    expect(m.members.map((r) => r.hkl.join(','))).toEqual(expect.arrayContaining(['1,0,0', '1,1,1', '0,1,1']));
    expect(measurePair([1, 0, 0], [1, 1, 0]).axis).toEqual([0, 0, 1]);
    const wide = measurePair([1, 0, 0], [-1, 1, 0]);
    expect(wide.angle).toBeCloseTo(135, 6);
    expect(wide.planeAngle).toBeCloseTo(45, 6);
    expect(measurePair([1, 0, 0], [2, 0, 0]).axis).toBe(null);
  });

  it('投影法求 fcc 初始滑移系：两次镜像与施密特因子最大的一致', () => {
    const s = fccSlip([-1, 2, 3]);
    expect(s.c100).toEqual([0, 0, 1]);
    expect(s.c110).toEqual([0, 1, 1]);
    expect(s.c111).toEqual([-1, 1, 1]);
    expect(s.plane).toEqual([1, 1, 1]);
    expect(s.dir).toEqual([-1, 0, 1]);
    expect(dot(s.plane, s.dir)).toBe(0);
    expect(s.m).toBeCloseTo(s.systems[0].m, 9);
    expect(len(cross(s.systems[0].n, s.plane))).toBeLessThan(1e-9);
    expect(len(cross(s.systems[0].d, s.dir))).toBeLessThan(1e-9);
    expect(dot(s.hit, cross(s.c100, s.c111))).toBeCloseTo(0, 9);
    expect(s.end).toEqual([-1, 1, 2]);
    const low = fccSlip([3, 2, 1]);
    expect(low.m).toBeCloseTo(low.systems[0].m, 9);
  });

  it('St-E1 外圈三角形：滑移面极点取上半球那一端，投影落在基圆内', () => {
    // [3 2 1] 的 <100>–<110> 边在外圆上，<111> 角镜像到下半球的 (1 1 −1)；同一晶面画成 (−1 −1 1)。
    const s = fccSlip([3, 2, 1]);
    expect(s.plane).toEqual([-1, -1, 1]);
    expect(len(cross(s.plane, [1, 1, -1]))).toBe(0);
    expect(dot(s.plane, s.dir)).toBe(0);
    expect(s.m).toBeCloseTo(s.systems[0].m, 9);
    expect(len(cross(s.systems[0].n, s.plane))).toBeLessThan(1e-9);
    const outside = [];
    for (let tilt = 1; tilt < 90; tilt += 4) {
      for (let turn = 0; turn < 360; turn += 7) {
        const t = (tilt * Math.PI) / 180;
        const p = (turn * Math.PI) / 180;
        const f = [Math.sin(t) * Math.cos(p), Math.sin(t) * Math.sin(p), Math.cos(t)];
        const row = fccSlip(f);
        for (const v of [row.plane, row.dir, row.end]) {
          if (Math.hypot(...stereoProject(v)) > 1 + 1e-9) outside.push(`${tilt}/${turn}: ${v}`);
        }
      }
    }
    expect(outside, outside.slice(0, 6).join(' | ')).toEqual([]);
  });

  it('F 在角上、边上时几个滑移系并列最大', () => {
    const general = fccSlip([-1, 2, 3]);
    expect(general.where).toBe('三角形内部');
    expect(general.ties).toHaveLength(1);
    const cases = [
      [[0, 0, 1], '<100> 角', 8, Math.sqrt(1 / 6)],
      [[0, 1, 1], '<110> 角', 4, Math.sqrt(1 / 6)],
      [[1, 1, 1], '<111> 角', 6, Math.sqrt(2 / 27)],
      [[-1, 1, 2], '<100>–<111> 边', 2, null],
      [[0, 1, 2], '<100>–<110> 边', 2, null],
    ];
    for (const [f, where, count, m] of cases) {
      const s = fccSlip(f);
      expect(s.where).toBe(where);
      expect(s.ties).toHaveLength(count);
      if (m) expect(s.ties[0].m).toBeCloseTo(m, 9);
      for (const row of s.ties) {
        expect(dot(row.n, row.d)).toBe(0);
        expect(dot(row.n, f)).toBeGreaterThan(0);
        expect(dot(row.d, f)).toBeGreaterThan(0);
      }
    }
  });
});
