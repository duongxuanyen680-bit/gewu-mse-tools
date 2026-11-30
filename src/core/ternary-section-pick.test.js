import { describe, expect, it } from 'vitest';
import {
  contains,
  fromXY,
  horizontal,
  isothermCaptions,
  liquidArcs,
  liquidFanTies,
  modelById,
  regionAt,
  sectionPreset,
  snapPercent,
  temperatureSpec,
  toXY,
} from './ternary.js';

describe('垂直截面的取法', () => {
  it('定含量的截线平行对边，两端落在另两条边上', () => {
    expect(sectionPreset('fix', 1, 10)).toEqual([[90, 10, 0], [0, 10, 90]]);
    expect(sectionPreset('fix', 0, 30)).toEqual([[30, 70, 0], [30, 0, 70]]);
    expect(sectionPreset('fix', 2, 0)).toEqual([[100, 0, 0], [0, 100, 0]]);
  });

  it('过顶点的截线从顶点引到对边，比值只分对边上的两组元', () => {
    expect(sectionPreset('apex', 0, 30)).toEqual([[100, 0, 0], [0, 30, 70]]);
    expect(sectionPreset('apex', 2, 50)).toEqual([[0, 0, 100], [50, 50, 0]]);
  });

  it('落点取整后三项之和是 100，靠边和出界都收到边上', () => {
    expect(snapPercent([0.204, 0.316, 0.48])).toEqual([20, 32, 48]);
    expect(snapPercent([0.6, 0.41, -0.01])).toEqual([59, 41, 0]);
    expect(snapPercent([0.985, 0.01, 0.005])).toEqual([100, 0, 0]);
    for (let a = 0; a <= 1; a += 0.0713) {
      for (let b = 0; b <= 1 - a; b += 0.0713) {
        const out = snapPercent([a, b, 1 - a - b]);
        expect(out[0] + out[1] + out[2]).toBe(100);
        expect(Math.min(...out)).toBeGreaterThanOrEqual(0);
      }
    }
  });
});

describe('互不溶模型的温度层次', () => {
  const spec = temperatureSpec('insoluble');
  const edges = Object.values(spec.edges);

  it('三个二元共晶温度拉开，都低于熔点，都高于三元共晶', () => {
    const temps = edges.map((edge) => edge.t).sort((a, b) => a - b);
    expect(temps[1] - temps[0]).toBeGreaterThan(0.05);
    expect(temps[2] - temps[1]).toBeGreaterThan(0.05);
    expect(temps[0]).toBeGreaterThan(spec.te);
    expect(temps[2]).toBeLessThan(Math.min(spec.A, spec.B, spec.C));
  });

  it('温度夹在两个二元共晶之间时，只有较高的那条谷线已经析出两种固相', () => {
    const model = modelById('insoluble');
    const nearE3 = [0.47, 0.03, 0.5];
    const nearE1 = [0.5, 0.47, 0.03];
    expect(regionAt(model, nearE3, 0.57).name).toBe('L+α+γ');
    expect(regionAt(model, nearE1, 0.57).name).not.toBe('L+α+β');
    expect(regionAt(model, nearE1, 0.44).name).toBe('L+α+β');
  });
});

describe('互不溶等温截面按图 8.13', () => {
  const model = modelById('insoluble');
  const threePhase = (T) => horizontal(model, T).filter((row) => row.kind === '三相').map((row) => row.name).sort();

  it('三相三角形随降温逐个出现', () => {
    expect(threePhase(0.7)).toEqual([]);
    expect(threePhase(0.53)).toEqual(['L+α+γ']);
    expect(threePhase(0.44)).toEqual(['L+α+β', 'L+α+γ']);
    expect(threePhase(0.34)).toEqual(['L+α+β', 'L+α+γ', 'L+β+γ']);
  });

  it('L+α 的结线都从纯角发出，落在和 L 共用的弧上', () => {
    const rows = horizontal(model, 0.75);
    const row = rows.find((item) => item.name === 'L+α');
    const liquid = rows.find((item) => item.name === 'L');
    const ties = liquidFanTies(row);
    expect(ties.length).toBeGreaterThan(5);
    for (const [from, to] of ties) {
      expect(from).toEqual([1, 0, 0]);
      expect(contains(to, liquid.polygon)).toBe(true);
    }
    expect(liquidFanTies(liquid)).toEqual([]);
  });

  it('投影的液相等温线三个角各一条弧', () => {
    const arcs = liquidArcs(model);
    expect(arcs.filter((arc) => arc.t === 0.7)).toHaveLength(3);
    expect(arcs.filter((arc) => arc.t === 0.8)).toHaveLength(3);
    expect(arcs.every((arc) => arc.line.length > 5)).toBe(true);
  });

  it('液相界弓向液相，三相三角形仍是三个顶点', () => {
    const rows = horizontal(model, 0.44);
    const fan = rows.find((row) => row.name === 'L+α');
    const arc = fan.polygon.slice(1);
    const [ax, ay] = toXY(arc[0]);
    const [bx, by] = toXY(arc[arc.length - 1]);
    const [mx, my] = toXY(arc[Math.floor(arc.length / 2)]);
    const [cx, cy] = toXY(fan.polygon[0]);
    const side = (x, y) => (bx - ax) * (y - ay) - (by - ay) * (x - ax);
    expect(arc.length).toBeGreaterThan(5);
    expect(side(mx, my) * side(cx, cy)).toBeLessThan(0);
    expect(rows.find((row) => row.name === 'L+α+β').polygon).toHaveLength(3);
  });

  it('T=te 分成三块，各块有名字，字框互不相压；有限互溶不分块', () => {
    const plane = horizontal(model, model.te).find((row) => row.parts);
    expect(plane.parts.map((part) => part.name)).toEqual(['L+α+β', 'L+β+γ', 'L+α+γ']);
    const drawn = isothermCaptions(model, model.te, 520);
    for (const name of ['L+α+β', 'L+β+γ', 'L+α+γ', 'L+α+β+γ']) {
      expect(drawn.some((spot) => spot.caption === name), name).toBe(true);
    }
    for (const a of drawn) {
      for (const b of drawn) {
        if (a === b) continue;
        const apart = Math.abs(a.x - b.x) >= a.half + b.half || Math.abs(a.y - b.y) >= (a.halfH || 8) + (b.halfH || 8);
        expect(apart, `${a.caption} 压 ${b.caption}`).toBe(true);
      }
    }
    const limited = modelById('limited');
    expect(horizontal(limited, limited.te).some((row) => row.parts)).toBe(false);
  });

  it('每个温度的相名都不跨相区，细三角形的字沿边排', () => {
    const scale = 520;
    for (let k = 90; k >= 2; k -= 1) {
      const T = k / 100;
      const rows = horizontal(model, T).filter((row) => row.polygon.length >= 3);
      for (const spot of isothermCaptions(model, T, scale)) {
        const corners = spot.corners || [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [spot.x + u * spot.half, spot.y + v * spot.halfH]);
        const pts = corners.map(([x, y]) => fromXY(x / scale, y / scale));
        const home = rows.find((row) => contains(pts[0], row.polygon));
        expect(pts.every((w) => home && contains(w, home.polygon)), `T=${T} ${spot.caption}`).toBe(true);
        expect(spot.scale, `T=${T} ${spot.caption}`).toBeGreaterThanOrEqual(0.6);
      }
    }
    const turned = isothermCaptions(model, 0.6, scale).find((spot) => spot.caption === 'L+α+γ');
    expect(Math.round(turned.rotate)).toBe(-60);
    expect(turned.leader).toBe(false);
  });
});
