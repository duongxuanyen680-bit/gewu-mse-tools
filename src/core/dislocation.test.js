import { describe, expect, it } from 'vitest';
import { dot, len } from './geom.js';
import {
  ARROW, CELL_HALF, LINE_RADIUS, PRESETS, arrowParts, arrowPose, cellPlaneSection, classifyPair,
  defaultMovingKey, formatIndices, formatPlaneIndices, inPlaneDirections, lineAnchor,
  mixedJogFollowText, normalOrigin, parseCubicIndices, placeTags, placeTagsAcross, polyline,
  prepare, prepareFromSlipPlane, slipStateFromLine, stepMeasure, sweepOutline, tagsClear, unitCellGeometry,
} from './dislocation.js';

const byId = Object.fromEntries(PRESETS.map((item) => [item.id, item]));

function lineAt(host, other, progress) {
  return polyline(host, other, progress);
}

describe('位错交割', () => {
  it('D-01 两刃柏氏矢量垂直', () => {
    const { a: xy, b: ab } = byId.d01;
    const hit = classifyPair(xy, ab);
    expect(hit.applicable).toBe(true);
    expect(hit.a.kind).toBe('线形不变');
    expect(hit.b.kind).toBe('割阶');
    expect(hit.b.character).toBe('刃型');
    expect(hit.b.step).toEqual([0, 1, 0]);
    expect(Math.abs(hit.b.length - 1)).toBeLessThan(1e-6);
    expect(hit.b.mark).toBe('可滑移，阻力较大');
    const early = lineAt(ab, xy, 0.25);
    expect(early).toEqual([[0, 0, -1.5], [0, 0, 1.5]]);
    const done = lineAt(ab, xy, 1);
    expect(done[0]).toEqual([0, 0, -1.5]);
    expect(done[1]).toEqual([0, 0, 0]);
    expect(done[2]).toEqual([0, 1, 0]);
    expect(done[3]).toEqual([0, 1, 1.5]);
    const xyDone = lineAt(xy, ab, 1);
    expect(xyDone).toEqual([[-1.5, 0, 0], [1.5, 0, 0]]);
  });

  it('D-02 两刃柏氏矢量平行', () => {
    const { a: ab, b: xy } = byId.d02;
    const hit = classifyPair(ab, xy);
    expect(hit.a.kind).toBe('扭折');
    expect(hit.a.character).toBe('螺型');
    expect(hit.a.step).toEqual([1, 0, 0]);
    expect(hit.a.mark).toBe('不阻碍，线张力下可拉直');
    expect(hit.b.kind).toBe('扭折');
    expect(hit.b.character).toBe('螺型');
    expect(hit.b.mark).toBe('不阻碍，线张力下可拉直');
    expect(dot(ab.b, ab.n)).toBe(0);
  });

  it('D-03 刃型产生割阶，螺型产生扭折', () => {
    const { a: edge, b: screw } = byId.d03;
    const hit = classifyPair(edge, screw);
    expect(hit.a.kind).toBe('割阶');
    expect(hit.a.character).toBe('刃型');
    expect(hit.a.step).toEqual([0, 0, 1]);
    expect(hit.a.mark).toBe('可滑移，阻力较大');
    expect(hit.b.kind).toBe('扭折');
    expect(hit.b.character).toBe('刃型');
    expect(hit.b.step).toEqual([0, 1, 0]);
    expect(hit.b.mark).toBe('不阻碍，线张力下可拉直');
    const bad = { ...screw, n: [0, 1, 0] };
    expect(classifyPair(edge, bad).b.kind).toBe('割阶');
  });

  it('D-04 两螺都产生刃型割阶', () => {
    const { a, b } = byId.d04;
    const hit = classifyPair(a, b);
    expect(hit.a.kind).toBe('割阶');
    expect(hit.a.character).toBe('刃型');
    expect(hit.a.mark).toBe('阻碍滑移，小割阶拖曳点缺陷');
    expect(hit.b.kind).toBe('割阶');
    expect(hit.b.character).toBe('刃型');
    expect(hit.b.mark).toBe('阻碍滑移，小割阶拖曳点缺陷');
    const done = lineAt(a, b, 1);
    expect(done[1]).toEqual([0, 0, 0]);
    expect(done[2]).toEqual([0, 1, 0]);
    expect(Math.abs(len([done[2][0] - done[1][0], done[2][1] - done[1][1], done[2][2] - done[1][2]]) - 1)).toBeLessThan(1e-6);
  });

  it('D-05 混合型宿主的割阶', () => {
    const { a, b } = byId.d05;
    expect(dot(a.xi, a.b)).toBe(1);
    expect(Math.abs(len(a.xi) - Math.SQRT2)).toBeLessThan(1e-12);
    const hit = classifyPair(a, b);
    expect(hit.a.kind).toBe('割阶');
    expect(hit.a.character).toBe('刃型');
    expect(hit.a.step).toEqual([0, 0, 1]);
    expect(Math.abs(hit.a.length - 1)).toBeLessThan(1e-6);
    expect(hit.a.mark).toBe('沿 b 滑移即可跟随，阻力较大');
    // 用户批准解锁 L5。割阶滑移面 (100) 与 (001) 交于 b=[010]，割阶沿 b 滑移即可跟随，见 DoITPoMS TLP Jogs。
    expect(mixedJogFollowText(a, hit.a.step)).toBe('割阶的滑移面 (100) 含 b，主位错沿 [1̄1 0] 前进时，割阶沿 b=[010] 滑移、顺线移动即可跟随，不须攀移');
    expect(mixedJogFollowText(b, hit.b.step)).toBeNull();
  });

  it('D-06 滑移面平行时不适用', () => {
    const { a, b } = byId.d06;
    const hit = classifyPair(a, b);
    expect(hit.applicable).toBe(false);
    expect(hit.label).toBe('不适用');
    expect(hit.a).toBeNull();
    expect(lineAt(a, b, 1)).toEqual([[-1.5, 0, 0], [1.5, 0, 0]]);
    const parallelLines = classifyPair(
      { xi: [1, 0, 0], b: [0, 1, 0], n: [0, 0, 1] },
      { xi: [2, 0, 0], b: [0, 0, 1], n: [0, 1, 0] },
    );
    expect(parallelLines.label).toBe('不适用');
  });

  it('交割前直线平移，法向反向不改变扭折或割阶', () => {
    const { a: xy, b: ab } = byId.d01;
    const apart = polyline(xy, ab, 0, { moving: true });
    const past = polyline(xy, ab, 1, { moving: true });
    expect(apart.map((point) => point.map((value) => Math.abs(value) < 1e-9 ? 0 : value))).toEqual([[-1.5, -2.2, 0], [1.5, -2.2, 0]]);
    expect(past.map((point) => point.map((value) => Math.abs(value) < 1e-9 ? 0 : value))).toEqual([[-1.5, 2.2, 0], [1.5, 2.2, 0]]);
    const flipped = { ...ab, n: [0, -1, 0] };
    expect(classifyPair(xy, flipped).b.kind).toBe(classifyPair(xy, ab).b.kind);
  });

  it('运动位错的中心随进度单调移动', () => {
    const { a: xy, b: ab } = byId.d01;
    let prev = -Infinity;
    for (let i = 0; i <= 8; i += 1) {
      const line = polyline(xy, ab, i / 8, { moving: true });
      const y = line.reduce((sum, point) => sum + point[1], 0) / line.length;
      expect(y).toBeGreaterThan(prev);
      prev = y;
    }
    expect(polyline(xy, ab, 0.5, { moving: true })[0][1]).toBeCloseTo(0, 8);
    expect(polyline(ab, xy, 0.5)).toEqual([[0, 0, -1.5], [0, 0, 1.5]]);
    const growing = polyline(ab, xy, 0.65);
    const step = growing[2].map((value, index) => value - growing[1][index]);
    expect(step[1]).toBeGreaterThan(0);
    expect(step[1]).toBeLessThan(1);
  });

  it('箭头沿 b，刃型垂直位错线，螺型与位错线平行', () => {
    const xy = byId.d01.a;
    const pose = arrowPose(lineAnchor(polyline(xy, byId.d01.b, 1)), xy.b);
    expect(pose.dir).toEqual([0, 1, 0]);
    expect(pose.tip[0]).toBeCloseTo(pose.origin[0], 9);
    expect(pose.tip[1] - pose.origin[1]).toBeCloseTo(1, 9);
    expect(Math.abs(dot(pose.dir, xy.xi))).toBe(0);
    for (const preset of PRESETS) {
      for (const line of [preset.a, preset.b]) {
        const along = arrowPose([0, 0, 0], line.b);
        const unit = line.b.map((v) => v / len(line.b));
        expect(along.dir.map((v, i) => Math.abs(v - unit[i])).every((v) => v < 1e-9)).toBe(true);
        const align = Math.abs(dot(line.xi, line.b));
        if (line.kind === 'edge') expect(align).toBeLessThan(1e-9);
        if (line.kind === 'screw') expect(Math.abs(align - len(line.xi) * len(line.b))).toBeLessThan(1e-8);
      }
    }
    const before = lineAnchor(polyline(xy, byId.d01.b, 0, { moving: true }));
    const after = lineAnchor(polyline(xy, byId.d01.b, 1, { moving: true }));
    expect(after[1] - before[1]).toBeGreaterThan(1);
  });

  it('交割后台阶长度等于对方柏氏矢量的模', () => {
    const rows = [];
    for (const preset of PRESETS) {
      const pair = classifyPair(preset.a, preset.b);
      for (const [host, other, info] of [[preset.a, preset.b, pair.a], [preset.b, preset.a, pair.b]]) {
        const points = polyline(host, other, 1);
        if (!pair.applicable || !info || info.kind === '线形不变') {
          expect(points).toHaveLength(2);
          rows.push({ id: preset.id, host: host.name, ratio: null });
          continue;
        }
        const measured = stepMeasure(points, other.b);
        expect(measured.ratio).toBeCloseTo(1, 6);
        expect(measured.measured).toBeCloseTo(len(other.b), 6);
        rows.push({ id: preset.id, host: host.name, ratio: measured.ratio });
      }
    }
    expect(rows.filter((row) => row.ratio != null).every((row) => Math.abs(row.ratio - 1) < 1e-6)).toBe(true);
  });

  it('刃型法向取 ξ×b，螺型 b 与 ξ 同向', () => {
    for (const preset of PRESETS) {
      for (const line of [preset.a, preset.b]) {
        if (line.kind === 'screw') {
          expect(dot(line.xi, line.b)).toBeGreaterThan(0);
          expect(Math.abs(dot(line.xi, line.n))).toBeLessThan(1e-6);
        } else {
          const n = [line.xi[1] * line.b[2] - line.xi[2] * line.b[1], line.xi[2] * line.b[0] - line.xi[0] * line.b[2], line.xi[0] * line.b[1] - line.xi[1] * line.b[0]];
          expect(n.map((value, index) => Math.abs(value - line.n[index])).every((value) => value < 1e-6)).toBe(true);
        }
      }
    }
  });

  it('细杆小箭头头长占 15% 到 20%，头径是杆径的 2.5 倍', () => {
    const parts = arrowParts(1);
    expect(parts.headLen / parts.total).toBeGreaterThanOrEqual(0.15);
    expect(parts.headLen / parts.total).toBeLessThanOrEqual(0.2);
    expect(parts.headRadius / parts.rodRadius).toBeCloseTo(ARROW.headToRod, 6);
    expect(parts.rodRadius * 2).toBeLessThanOrEqual(LINE_RADIUS * 2 * 1.5);
    expect(parts.shaftLen + parts.headLen).toBeCloseTo(parts.total, 6);
  });

  it('标签沿法向离开线段，互相也不重叠', () => {
    const segments = [{ x1: 0, y1: 0, x2: 220, y2: 0, pad: 2 }];
    const tags = [
      { id: 'jog', x: 80, y: 0, w: 48, h: 18, nx: 0, ny: -1 },
      { id: 'b', x: 80, y: 0, w: 18, h: 16, nx: 0, ny: -1 },
      { id: 'n', x: 110, y: 0, w: 18, h: 16, nx: 0, ny: -1 },
    ];
    for (const strategy of ['normal', 'fan', 'orbit']) {
      const placed = placeTags(tags, segments, { strategy, gap: 4 });
      expect(tagsClear(placed, segments, 4)).toEqual([]);
      expect(placed[0].y).toBeLessThan(0);
    }
  });

  it('法向正好沿着线段时，扇形和环绕还能让开', () => {
    const segments = [{ x1: -30, y1: 0, x2: 400, y2: 0 }];
    const tags = [{ id: 'b', x: 0, y: 0, w: 24, h: 14, nx: 1, ny: 0 }];
    const normal = placeTags(tags, segments, { strategy: 'normal', gap: 4 })[0];
    const fan = placeTags(tags, segments, { strategy: 'fan', gap: 4 })[0];
    const orbit = placeTags(tags, segments, { strategy: 'orbit', gap: 4 })[0];
    expect(tagsClear([normal], segments, 4).length).toBeGreaterThan(0);
    expect(tagsClear([fan], segments, 4)).toEqual([]);
    expect(tagsClear([orbit], segments, 4)).toEqual([]);
    expect(Math.abs(fan.y)).toBeGreaterThan(0);
  });

  it('多帧共用一个偏移，每帧都不压线', () => {
    const tag = (x) => ({ key: 'b', x, y: 100, w: 24, h: 14, nx: 0, ny: -1 });
    const frames = [
      { tags: [tag(100)], segments: [] },
      { tags: [tag(140)], segments: [{ x1: 140, y1: 0, x2: 140, y2: 98 }] },
    ];
    const offset = placeTagsAcross(frames, { gap: 4 }).get('b');
    for (const frame of frames) {
      const t = frame.tags[0];
      const box = { id: 'b', x: t.x + offset.dx, y: t.y + offset.dy, w: t.w, h: t.h };
      expect(tagsClear([box], frame.segments, 4)).toEqual([]);
    }
  });

  it('法线从位错线末段上的一点出发', () => {
    const { a: xy, b: ab } = byId.d01;
    const done = lineAt(ab, xy, 1);
    const at = normalOrigin(done);
    const tail = done[done.length - 2];
    const head = done[done.length - 1];
    const span = head.map((value, index) => value - tail[index]);
    const along = at.map((value, index) => value - tail[index]);
    expect(Math.hypot(...along) / Math.hypot(...span)).toBeCloseTo(0.28, 5);
    const cross = [
      along[1] * span[2] - along[2] * span[1],
      along[2] * span[0] - along[0] * span[2],
      along[0] * span[1] - along[1] * span[0],
    ];
    expect(Math.hypot(...cross)).toBeLessThan(1e-6);
  });

  it('两个靠得很近的 b 标签按更大间隙分开', () => {
    const tags = [
      { id: 'b-0', text: 'b', x: 100, y: 100, w: 20, h: 16, nx: 1, ny: 0, minGap: 52 },
      { id: 'b-1', text: 'b', x: 112, y: 106, w: 20, h: 16, nx: -1, ny: 0, minGap: 52 },
    ];
    const placed = placeTags(tags, [], { strategy: 'fan', gap: 5, bounds: { width: 480, height: 320, margin: 4 } });
    const dx = placed[0].x - placed[1].x;
    const dy = placed[0].y - placed[1].y;
    expect(Math.hypot(dx, dy)).toBeGreaterThan(20 + 52);
    expect(tagsClear(placed, [], 52)).toEqual([]);
  });

  it('负指数用横线', () => {
    expect(formatIndices([1, 0, 0])).toBe('[100]');
    expect(formatIndices([0, 0, -1])).toBe(`[00${'1'}\u0305]`);
    expect(formatIndices([-1, 0, 0])).toBe(`[${'1'}\u030500]`);
    expect(formatIndices(byId.d02.a.n)).toBe(`[00${'1'}\u0305]`);
    expect(formatIndices(byId.d06.b.b)).toBe(`[${'1'}\u030500]`);
  });

  it('\u8fd0\u52a8\u4f4d\u9519\u5782\u76f4\u4e8e\u81ea\u8eab\u4f4d\u9519\u7ebf\u5e73\u79fb\uff0c\u6df7\u5408\u578b\u4e5f\u4e00\u6837', () => {
    for (const preset of PRESETS) {
      for (const [host, other] of [[preset.a, preset.b], [preset.b, preset.a]]) {
        const before = polyline(host, other, 0, { moving: true })[0];
        const after = polyline(host, other, 1, { moving: true })[0];
        const moved = after.map((value, index) => value - before[index]);
        expect(Math.abs(dot(moved, host.xi))).toBeLessThan(1e-9);
        expect(Math.abs(dot(moved, host.n))).toBeLessThan(1e-9);
        expect(len(moved)).toBeCloseTo(4.4, 9);
      }
    }
  });

  it('\u6df7\u5408\u578b A \u4e0a\u7684\u5272\u9636\u6cbf b=[010] \u6ed1\u79fb\u3001\u987a\u7ebf\u79fb\u52a8\uff0c\u4e00\u76f4\u7559\u5728\u81ea\u8eab\u6ed1\u79fb\u9762 (100) \u5185', () => {
    const { a, b } = byId.d05;
    for (const progress of [0.6, 0.8, 1]) {
      const [tail, jog, top, nose] = polyline(a, b, progress, { moving: true });
      expect(Math.abs(jog[0])).toBeLessThan(1e-9);
      expect(Math.abs(top[0])).toBeLessThan(1e-9);
      const along = (point) => dot(point.map((value, index) => value - tail[index]), a.xi) / len(a.xi);
      expect(along(jog)).toBeGreaterThan(0.2);
      expect(along(nose) - along(jog)).toBeGreaterThan(0.2);
    }
    const [, jog] = polyline(a, b, 1, { moving: true });
    expect(jog[1]).toBeCloseTo(2.2 * Math.SQRT2, 9);
    const edgeJog = polyline(byId.d03.a, byId.d03.b, 1, { moving: true })[1];
    expect(edgeJog.map((value) => Math.abs(value) < 1e-9 ? 0 : value)).toEqual([0, 2.2, 0]);
  });

  it('\u5203\u578b\u8981\u6c42 \u03be\u22a5b\uff0c\u6df7\u5408\u578b\u4e0d\u8bb8 \u03be\u22a5b', () => {
    expect(() => prepare({ kind: 'edge', xi: [1, 1, 0], b: [0, 1, 0] })).toThrow(/\u5203\u578b\u7684 \u03be \u8981\u4e0e b \u5782\u76f4/);
    expect(() => prepare({ kind: 'mixed', xi: [1, 0, 0], b: [0, 1, 0] })).toThrow(/\u6df7\u5408\u578b\u7684 \u03be \u4e0e b \u4e0d\u80fd\u5782\u76f4/);
    let caught = null;
    try {
      prepareFromSlipPlane({ kind: 'mixed', plane: '(001)', b: '[010]', xi: '[100]' });
    } catch (err) {
      caught = err;
    }
    expect(caught?.field).toBe('xi');
    expect(prepare({ kind: 'mixed', xi: [1, 1, 0], b: [0, 1, 0] }).n).toEqual([0, 0, 1]);
  });

  it('\u626b\u8fc7\u533a\u57df\u5916\u6846\uff1a\u4ea4\u5272\u524d\u7559\u5728\u539f\u6ed1\u79fb\u9762\uff0c\u4ea4\u5272\u540e\u6cbf\u5e26\u5272\u9636\u7684\u5f53\u524d\u7ebf\u8d70', () => {
    const { a: edge, b: screw } = byId.d03;
    const outline = sweepOutline(edge, screw, 1);
    const now = polyline(edge, screw, 1, { moving: true });
    const same = (p, q) => p.every((value, index) => Math.abs(value - q[index]) < 1e-9);
    const crossing = outline.findIndex((point) => same(point, [1.5, 0, 0]));
    expect(crossing).toBeGreaterThan(1);
    expect(outline.slice(0, crossing + 1).every((point) => Math.abs(point[2]) < 1e-9)).toBe(true);
    expect(outline.some((point) => same(point, now[1]))).toBe(true);
    expect(outline.some((point) => same(point, now[2]))).toBe(true);
    expect(same(outline.at(-1), outline[0])).toBe(true);
    const early = sweepOutline(edge, screw, 0.4);
    expect(early.every((point) => Math.abs(point[2]) < 1e-9)).toBe(true);
  });
});

describe('按滑移面与柏氏矢量设定及考题核验', () => {
  it('支持括号、连写、空格、负号与上横线等多种立方指数写法，并区分晶面圆括号与晶向方括号', () => {
    expect(parseCubicIndices('(100)', { role: 'plane' })).toEqual([1, 0, 0]);
    expect(parseCubicIndices('2 0 0', { role: 'plane' })).toEqual([1, 0, 0]);
    expect(parseCubicIndices('1 1 -1', { role: 'plane' })).toEqual([1, 1, -1]);
    expect(parseCubicIndices(`11\u03040`, { role: 'plane' })).toEqual([1, -1, 0]);
    expect(parseCubicIndices(`[01\u03040]`, { role: 'direction' })).toEqual([0, -1, 0]);
    expect(parseCubicIndices('0 −1 0', { role: 'direction' })).toEqual([0, -1, 0]);
    expect(parseCubicIndices('1/2 -1/2 0', { role: 'direction' })).toEqual([0.5, -0.5, 0]);
    expect(formatPlaneIndices([1, 0, 0])).toBe('(100)');
    expect(formatPlaneIndices([0, 0, -2])).toBe(`(001\u0305)`);
    expect(() => parseCubicIndices('000', { role: 'plane' })).toThrow(/不能全为 0/);
    expect(() => parseCubicIndices('1 0', { role: 'direction' })).toThrow(/3 个/);
  });

  it('校验柏氏矢量必须在滑移面内（n · b = 0），出错时指明具体字段', () => {
    let caught = null;
    try {
      prepareFromSlipPlane({ kind: 'edge', plane: '(100)', b: '[100]' });
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeTruthy();
    expect(caught.field).toBe('b');
    expect(caught.message).toContain('不在滑移面 (100) 内');
    expect(caught.message).toContain('h·u + k·v + l·w = 0');
  });

  it('自动推导刃型与螺型位错线 ξ，翻转 ±ξ 正负向不改变扭折或割阶判定', () => {
    const edgePos = prepareFromSlipPlane({ name: 'L1', kind: 'edge', plane: '(100)', b: `[01\u03040]` });
    const edgeNeg = prepareFromSlipPlane({ name: 'L1', kind: 'edge', plane: '(100)', b: `[01\u03040]`, flipXi: true });
    expect(edgePos.xi).toEqual([0, 0, 1]);
    expect(edgePos.n).toEqual([1, 0, 0]);
    expect(edgeNeg.xi).toEqual([0, 0, -1]);
    expect(edgeNeg.n).toEqual([-1, 0, 0]);

    const fccEdge = prepareFromSlipPlane({ kind: 'edge', plane: '(111)', b: `[11\u03040]` });
    expect(fccEdge.xi).toEqual([-1, -1, 2]);
    expect(dot(fccEdge.xi, fccEdge.b)).toBe(0);
    expect(dot(fccEdge.xi, [1, 1, 1])).toBe(0);

    const screw = prepareFromSlipPlane({ name: 'L2', kind: 'screw', plane: '(001)', b: '[100]' });
    expect(screw.xi).toEqual([1, 0, 0]);
    expect(dot(screw.xi, screw.b)).toBeGreaterThan(0);
    expect(screw.n).toEqual([0, 0, 1]);

    expect(classifyPair(edgePos, screw).a.kind).toBe(classifyPair(edgeNeg, screw).a.kind);
    expect(classifyPair(edgePos, screw).b.kind).toBe(classifyPair(edgeNeg, screw).b.kind);
  });

  it('混合型校验位错线 ξ 在滑移面内且不与柏氏矢量 b 平行', () => {
    const mixed = prepareFromSlipPlane({ kind: 'mixed', plane: '(001)', b: '[010]', xi: '[110]' });
    expect(mixed.xi).toEqual([1, 1, 0]);
    expect(mixed.b).toEqual([0, 1, 0]);
    expect(mixed.n).toEqual([0, 0, 1]);

    expect(() => prepareFromSlipPlane({ kind: 'mixed', plane: '(001)', b: '[010]', xi: '[001]' }))
      .toThrow(/不在滑移面/);
    expect(() => prepareFromSlipPlane({ kind: 'mixed', plane: '(001)', b: '[010]', xi: '[010]' }))
      .toThrow(/不能与柏氏矢量 b 平行/);
  });

  it('考题 1(a)：(100) 面 b=[01̄0] 刃型位错与 (001) 面 b=[010] 刃型位错交割，运动通过时发生螺型扭折', () => {
    const l1 = prepareFromSlipPlane({ name: 'L1', kind: 'edge', plane: '(100)', b: '[0 -1 0]' });
    const l2 = prepareFromSlipPlane({ name: 'L2', kind: 'edge', plane: '(001)', b: '[0 1 0]' });
    expect(l1.xi).toEqual([0, 0, 1]);
    expect(l2.xi).toEqual([1, 0, 0]);

    const res = classifyPair(l1, l2);
    expect(res.applicable).toBe(true);
    // 第二条位错通过第一条位错：台阶为 b1=[0,-1,0]，落在 (001) 面内且平行于 b2=[0,1,0] → 螺型扭折
    expect(res.b.kind).toBe('扭折');
    expect(res.b.character).toBe('螺型');
    expect(res.b.step).toEqual([0, -1, 0]);
    expect(res.b.mark).toBe('不阻碍，线张力下可拉直');
    // 第一条位错同理获得 b2=[0,1,0]，落在 (100) 面内且反平行于 b1 → 螺型扭折
    expect(res.a.kind).toBe('扭折');
    expect(res.a.character).toBe('螺型');
    expect(res.a.step).toEqual([0, 1, 0]);

    // 指定第二条位错作为运动切过方，沿滑移方向单调运动并在交割后形成台阶
    const before = polyline(l2, l1, 0, { moving: true });
    const after = polyline(l2, l1, 1, { moving: true });
    expect(before).toHaveLength(2);
    expect(after).toHaveLength(4);
    expect(stepMeasure(after, l1.b).ratio).toBeCloseTo(1, 6);
  });

  it('考题 2(b)：(100) 面 b=[01̄0] 刃型位错与 (001) 面 b=[100] 螺型位错交割，螺型发生刃型扭折、刃型发生刃型割阶', () => {
    const l1 = prepareFromSlipPlane({ name: 'L1', kind: 'edge', plane: '(100)', b: `[01\u03040]` });
    const l2 = prepareFromSlipPlane({ name: 'L2', kind: 'screw', plane: '(001)', b: '[100]' });
    expect(l1.xi).toEqual([0, 0, 1]);
    expect(l2.xi).toEqual([1, 0, 0]);

    const res = classifyPair(l1, l2);
    expect(res.applicable).toBe(true);
    // 运动通过的螺型位错 L2：获得台阶 b1=[0,-1,0]，位于 (001) 面内且垂直于 b2=[1,0,0] → 刃型扭折
    expect(res.b.kind).toBe('扭折');
    expect(res.b.character).toBe('刃型');
    expect(res.b.step).toEqual([0, -1, 0]);
    expect(res.b.mark).toBe('不阻碍，线张力下可拉直');
    // 原刃型位错 L1：获得台阶 b2=[1,0,0]，垂直离开 (100) 滑移面 → 刃型割阶
    expect(res.a.kind).toBe('割阶');
    expect(res.a.character).toBe('刃型');
    expect(res.a.step).toEqual([1, 0, 0]);
    expect(res.a.mark).toBe('可滑移，阻力较大');
  });

  it('全部预设均可无损往返「按滑移面 + b」表示，且预设默认运动位错保持不变', () => {
    for (const preset of PRESETS) {
      for (const line of [preset.a, preset.b]) {
        const slip = slipStateFromLine(line);
        const rebuilt = prepareFromSlipPlane({
          name: line.name,
          kind: slip.kind,
          plane: slip.plane,
          b: slip.b,
          xi: slip.xi,
          flipXi: slip.flipXi,
        });
        expect(rebuilt).toEqual({ ...line, n: line.n.map((v) => (v === 0 ? 0 : v)) });
      }
    }
    expect(defaultMovingKey(byId.d01.a, byId.d01.b)).toBe('a');
    expect(defaultMovingKey(byId.d02.a, byId.d02.b)).toBe('b');
    expect(defaultMovingKey(byId.d03.a, byId.d03.b)).toBe('a');
  });

  it('枚举面内低指数晶向，并生成立方晶胞参考线框与晶胞滑移切面', () => {
    const on100 = inPlaneDirections([1, 0, 0]);
    expect(on100).toContainEqual([0, -1, 0]);
    expect(on100).toContainEqual([0, 1, 0]);
    expect(on100.every((d) => dot([1, 0, 0], d) === 0)).toBe(true);

    const on111 = inPlaneDirections([1, 1, 1]);
    expect(on111.length).toBeGreaterThanOrEqual(3);
    expect(on111.every((d) => dot([1, 1, 1], d) === 0)).toBe(true);

    const cell = unitCellGeometry(CELL_HALF);
    expect(cell.vertices).toHaveLength(8);
    expect(cell.edges).toHaveLength(12);
    expect(cell.axes.map((a) => a.label)).toEqual(['x [100]', 'y [010]', 'z [001]']);

    const sec100 = cellPlaneSection([1, 0, 0], CELL_HALF, [0, 0, 0]);
    expect(sec100).toHaveLength(4);
    expect(sec100.every((p) => Math.abs(p[0]) < 1e-9)).toBe(true);

    const sec111 = cellPlaneSection([1, 1, 1], CELL_HALF, [0, 0, 0]);
    expect(sec111).toHaveLength(6);
    expect(sec111.every((p) => Math.abs(p[0] + p[1] + p[2]) < 1e-9)).toBe(true);
  });
});

