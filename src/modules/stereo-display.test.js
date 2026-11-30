import { describe, expect, it } from 'vitest';
import { SPHERE_RADIUS, fccSlip, poleOf, polesUpTo, stereoProject } from '../core/stereo.js';
import { diskArc, flatLabelSpot, mirrorDashes, standardPoles } from './stereo.js';

const R = SPHERE_RADIUS;
const radius = (p) => Math.hypot(p.x, p.y);
const near = (p, hkl) => {
  const [x, y] = stereoProject(hkl);
  return Math.hypot(p.x - x * R, p.y - y * R);
};

describe('极射投影显示层', () => {
  it('St-E1 外圈三角形的镜像虚线过外圆后从对径点接回，不出基圆', () => {
    const s = fccSlip([3, 2, 1]);
    const pieces = mirrorDashes(s);
    expect(pieces).toHaveLength(2);
    const [first, second] = pieces;
    expect(near(first[0], s.c111)).toBeLessThan(1e-9);
    expect(near(second[second.length - 1], s.plane)).toBeLessThan(1e-9);
    const out = first[first.length - 1];
    const back = second[0];
    expect(radius(out)).toBeCloseTo(R, 9);
    expect(Math.hypot(out.x + back.x, out.y + back.y)).toBeLessThan(1e-9);
    expect(mirrorDashes(fccSlip([-1, 2, 3]))).toHaveLength(1);
    const outside = [];
    for (let tilt = 1; tilt < 90; tilt += 4) {
      for (let turn = 0; turn < 360; turn += 7) {
        const t = (tilt * Math.PI) / 180;
        const p = (turn * Math.PI) / 180;
        const row = fccSlip([Math.sin(t) * Math.cos(p), Math.sin(t) * Math.sin(p), Math.cos(t)]);
        if (row.ties.length > 1) continue;
        for (const piece of mirrorDashes(row)) {
          if (piece.some((q) => radius(q) > R * (1 + 1e-9))) outside.push(`${tilt}/${turn}`);
        }
      }
    }
    expect(outside, outside.slice(0, 6).join(' | ')).toEqual([]);
  });

  it('L8 (001) 标准图外圆 8 个极点两端都标，共 17 个', () => {
    expect(polesUpTo(3)).toHaveLength(13);
    const poles = standardPoles(polesUpTo(3));
    expect(poles).toHaveLength(17);
    const keys = poles.map((record) => record.hkl.join(','));
    expect(new Set(keys).size).toBe(17);
    expect(keys).toEqual(expect.arrayContaining(['-1,0,0', '0,-1,0', '-1,-1,0', '1,-1,0']));
    for (const record of poles) {
      const [x, y] = stereoProject(record.hkl);
      expect(Math.hypot(record.x - x, record.y - y)).toBeLessThan(1e-12);
    }
    const rim = poles.filter((record) => record.hkl[2] === 0);
    expect(rim).toHaveLength(8);
    for (const record of rim) {
      expect(rim.some((other) => Math.hypot(record.x + other.x, record.y + other.y) < 1e-12)).toBe(true);
    }
  });

  it('St-E3 俯视测夹角：夹角弧画在投影面上两极点之间，晶带轴指数挨着投影面上的金环', () => {
    const arc = diskArc([1, 0, 0], [1, 1, 1]);
    expect(near(arc[0], [1, 0, 0])).toBeLessThan(1e-9);
    expect(near(arc[arc.length - 1], [1, 1, 1])).toBeLessThan(1e-9);
    for (const p of arc) expect(radius(p)).toBeLessThanOrEqual(R * (1 + 1e-9));
    // 晶带轴取圆心、圆内、外圆上各一个。
    for (const hkl of [[0, 0, 1], [0, -1, 1], [1, 1, 1], [0, 1, 0], [1, -1, 0]]) {
      const pole = poleOf(...hkl);
      const spot = flatLabelSpot(pole);
      const gap = Math.hypot(spot.x - pole.x * R, spot.y - pole.y * R);
      expect(gap).toBeGreaterThan(0.2);
      expect(gap).toBeLessThan(0.45);
      expect(radius(spot)).toBeLessThan(R);
      expect(spot.z).toBeLessThan(0.1);
    }
  });
});
