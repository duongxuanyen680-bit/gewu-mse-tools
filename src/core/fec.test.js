import { describe, expect, it } from 'vitest';
import {
  BOUNDARIES,
  CEM,
  ISOTHERMS,
  POINTS,
  REACTIONS,
  REGIONS,
  analyze,
  applyPick,
  compositionAt,
  diagramLabels,
  formatPercent,
  inside,
  kindOf,
  leverPercents,
  INSET_INK,
  insetCursor,
  insetFrame,
  labelCollisions,
  paintKey,
  peritecticPanels,
  placedLabels,
  plotLayout,
  POINT_NUDGE,
  regionAt,
  roomPhase,
  snapCarbon,
  structureGuides,
  textBox,
  tieLine,
  zoomCallout,
  compositionChrome,
  insetLabelBoxes,
  rectHitsSegment,
} from './fec.js';
import { FEC_BAND, FEC_FILL } from './palette.js';

function near(actual, expected, tol = 0.0005) {
  expect(Math.abs(actual - expected)).toBeLessThan(tol);
}

describe('铁碳相图', () => {
  it('F-01 不变点和两条水平反应', () => {
    expect(POINTS.A).toEqual({ c: 0, t: 1538 });
    expect(POINTS.B).toEqual({ c: 0.53, t: 1495 });
    expect(POINTS.H).toEqual({ c: 0.09, t: 1495 });
    expect(POINTS.J).toEqual({ c: 0.17, t: 1495 });
    expect(POINTS.N).toEqual({ c: 0, t: 1394 });
    expect(POINTS.G).toEqual({ c: 0, t: 912 });
    expect(POINTS.D).toEqual({ c: 6.69, t: 1227 });
    expect(POINTS.C).toEqual({ c: 4.3, t: 1148 });
    expect(POINTS.E).toEqual({ c: 2.11, t: 1148 });
    expect(POINTS.F).toEqual({ c: 6.69, t: 1148 });
    expect(POINTS.S).toEqual({ c: 0.77, t: 727 });
    expect(POINTS.P).toEqual({ c: 0.0218, t: 727 });
    expect(POINTS.K).toEqual({ c: 6.69, t: 727 });
    expect(POINTS.Q.c).toBe(0.0008);
    expect(REACTIONS.map((r) => r.t)).toEqual([1495, 1148, 727]);
    const cem = (12.011 / (3 * 55.845 + 12.011)) * 100;
    expect(cem).toBeCloseTo(6.68965, 4);
    expect(Number(cem.toFixed(2))).toBe(6.69);
    expect(CEM).toBe(6.69);
  });

  it('F-02 分类边界', () => {
    expect(kindOf(0)).toBe('工业纯铁');
    expect(kindOf(0.01)).toBe('工业纯铁');
    // 0.0218 与 2.11 本身课本没有归类。页面上这两处写「约定：按有无共晶转变归类」。
    expect(kindOf(0.0218)).toBe('工业纯铁');
    expect(kindOf(0.03)).toBe('亚共析钢');
    expect(kindOf(0.45)).toBe('亚共析钢');
    expect(kindOf(0.77)).toBe('共析钢');
    expect(kindOf(1.2)).toBe('过共析钢');
    // 约定：按有无共晶转变归类。数值和相界不变。
    expect(kindOf(2.11)).toBe('过共析钢');
    expect(kindOf(2.12)).toBe('亚共晶白口铸铁');
    expect(kindOf(3)).toBe('亚共晶白口铸铁');
    expect(kindOf(4.3)).toBe('共晶白口铸铁');
    expect(kindOf(5)).toBe('过共晶白口铸铁');
    expect(kindOf(6.69)).toBe('渗碳体');
    expect(() => kindOf(-0.1)).toThrow(/0 到 6\.69/);
    expect(() => kindOf(6.7)).toThrow(/0 到 6\.69/);
    expect(kindOf(0.77 - 1e-10)).toBe('共析钢');
    expect(kindOf(0.77 + 1e-10)).toBe('共析钢');
    expect(kindOf(0.769)).toBe('亚共析钢');
    expect(kindOf(0.771)).toBe('过共析钢');
    expect(kindOf(0.0218 + 1e-10)).toBe('工业纯铁');
    expect(kindOf(2.11 + 1e-10)).toBe('过共析钢');
    expect(kindOf(4.3 - 1e-10)).toBe('共晶白口铸铁');
    expect(kindOf(4.31)).toBe('过共晶白口铸铁');
    expect(snapCarbon(0.766)).toBe(0.77);
    expect(kindOf(snapCarbon(0.766))).toBe('共析钢');
    expect(snapCarbon(0.774)).toBe(0.77);
    expect(snapCarbon(0.026)).toBe(0.0218);
    expect(kindOf(snapCarbon(0.026))).toBe('工业纯铁');
    expect(snapCarbon(2.114)).toBe(2.11);
    expect(kindOf(snapCarbon(2.114))).toBe('过共析钢');
    expect(snapCarbon(4.304)).toBe(4.3);
    expect(kindOf(snapCarbon(4.304))).toBe('共晶白口铸铁');
    expect(snapCarbon(0.4)).toBe(0.4);
    const picked = { w: 0.4, region: null, pickT: null };
    applyPick(picked, 0.766, 1000);
    expect(picked.w).toBe(0.77);
    expect(analyze(picked.w).kind).toBe('共析钢');
    expect(formatPercent(0)).toBe('0');
    expect(formatPercent(0.0004)).toBe('0');
    expect(formatPercent(0.155)).toBe('0.155');
    expect(formatPercent(88.500867)).toBe('88.5');
  });

  it('F-03 共析钢的相组成和组织不是 88 和 12', () => {
    const a = analyze(0.77);
    near(a.phase.alpha, 88.500867, 0.0005);
    near(a.phase.cementite, 11.499133, 0.0005);
    expect(Math.abs(a.phase.alpha - 88)).toBeGreaterThan(0.4);
    expect(Math.abs(a.phase.cementite - 12)).toBeGreaterThan(0.4);
    expect(a.phase.alpha + a.phase.cementite).toBeCloseTo(100, 6);
    expect(a.micro.pearlite).toBe(100);
    expect(a.micro.proeutectoidFerrite).toBe(0);
    expect(a.micro.cementiteII).toBe(0);
    expect(a.micro.cementiteIII).toBe(0);
    expect(a.phase.alpha.toFixed(1)).toBe('88.5');
    expect(a.phase.cementite.toFixed(1)).toBe('11.5');
  });

  it('F-04 0.45% 先共析铁素体和珠光体', () => {
    const m = analyze(0.45).micro;
    near(m.proeutectoidFerrite, 42.769, 0.001);
    near(m.pearlite, 57.231, 0.001);
    expect(m.proeutectoidFerrite + m.pearlite).toBeCloseTo(100, 6);
    expect(m.proeutectoidFerrite.toFixed(1)).toBe('42.8');
    expect(m.pearlite.toFixed(1)).toBe('57.2');
  });

  it('F-05 0.40% 先共析铁素体、珠光体、三次渗碳体和室温相', () => {
    const a = analyze(0.4);
    near(a.micro.proeutectoidFerrite, 49.452, 0.001);
    near(a.micro.pearlite, 50.548, 0.001);
    near(a.micro.cementiteIII, 0.155, 0.01);
    expect(a.micro.cementiteIII).not.toBe(0);
    near(a.phase.alpha, 94.032, 0.001);
    near(a.phase.cementite, 5.968, 0.001);
  });

  it('F-06 1.2% 二次渗碳体', () => {
    const m = analyze(1.2).micro;
    near(m.cementiteII, 7.2635, 0.0005);
    expect(Math.abs(m.cementiteII - 7.26)).toBeLessThan(0.05);
    near(m.pearlite, 92.7365, 0.001);
    expect(m.cementiteII.toFixed(1)).toBe('7.3');
    expect(m.cementiteII + m.pearlite).toBeCloseTo(100, 6);
  });

  it('F-07 4.30% 变态莱氏体和其中的二次渗碳体', () => {
    const m = analyze(4.3).micro;
    expect(m.ledeburite).toBe(100);
    near(m.cementiteIIInLedeburite, 11.812, 0.001);
    expect(Math.abs(m.cementiteIIInLedeburite - 11.81)).toBeLessThan(0.05);
    expect(m.cementiteII).toBe(0);
    expect(m.cementiteIII).toBe(0);
    expect(m.cementiteIIInLedeburite.toFixed(1)).toBe('11.8');
  });

  it('F-08 3.0% 在 1148°C 和室温组织', () => {
    const m = analyze(3).micro;
    near(m.primaryAustenite, 59.361, 0.001);
    near(m.liquid, 40.639, 0.001);
    near(m.pearlite, 45.924, 0.001);
    near(m.cementiteII, 13.436, 0.001);
    near(m.ledeburite, 40.639, 0.001);
    expect(m.pearlite + m.cementiteII + m.ledeburite).toBeCloseTo(100, 6);
    expect(m.cementiteIII).toBe(0);
  });

  it('F-09 5.0% 一次渗碳体', () => {
    const m = analyze(5).micro;
    near(m.cementiteI, 29.289, 0.001);
    near(m.ledeburite, 70.711, 0.001);
    expect(m.cementiteI + m.ledeburite).toBeCloseTo(100, 6);
  });

  it('F-10 边界合金的相组成', () => {
    const z = analyze(0);
    expect(z.phase.alpha).toBe(100);
    expect(z.phase.cementite).toBe(0);
    const a = analyze(0.01);
    expect(a.micro.pearlite).toBe(0);
    near(a.phase.cementite, 0.1375, 0.001);
    expect(Math.abs(a.phase.cementite - 0.138)).toBeLessThan(0.05);
    expect(a.micro.cementiteIII).toBeCloseTo(a.phase.cementite, 8);
    expect(a.phase.alpha + a.phase.cementite).toBeCloseTo(100, 6);
    const p = analyze(0.0218);
    expect(p.micro.pearlite).toBe(0);
    near(p.phase.cementite, 0.314, 0.001);
    const e = analyze(2.11);
    near(e.micro.cementiteII, 22.635, 0.001);
    near(e.micro.pearlite, 77.365, 0.001);
    expect(e.micro.ledeburite).toBe(0);
    const cast = analyze(2.12);
    expect(cast.kind).toBe('亚共晶白口铸铁');
    expect(cast.micro.ledeburite).toBeGreaterThan(0);
    const cem = analyze(6.69);
    expect(cem.phase.cementite).toBe(100);
    expect(cem.phase.alpha).toBe(0);
    for (const w of [0.01, 0.4, 0.77, 1.2, 3, 4.3, 5, 6.69]) {
      const phase = roomPhase(w);
      expect(phase.alpha + phase.cementite).toBeCloseTo(100, 6);
    }
  });

  it('F-11 不收录磁性线和石墨系数字', () => {
    const temps = Object.values(POINTS).map((p) => p.t);
    const comps = Object.values(POINTS).map((p) => p.c);
    for (const bad of [770, 768, 230, 1154, 738]) expect(temps).not.toContain(bad);
    for (const bad of [4.26, 2.08, 0.68]) expect(comps).not.toContain(bad);
  });

  it('特征点经作图坐标往返，点击落在对应相区', () => {
    const map = plotLayout(960, 640);
    for (const p of Object.values(POINTS)) {
      const xy = map.toXY(p.c, p.t);
      const back = map.toCT(xy.x, xy.y);
      expect(back.c).toBeCloseTo(p.c, 8);
      expect(back.t).toBeCloseTo(p.t, 6);
    }
    expect(regionAt(0.3, 1550).name).toBe('L');
    expect(regionAt(1, 1000).name).toBe('γ');
    expect(regionAt(0.4, 700).name).toBe('α+Fe3C');
    expect(regionAt(3, 1200).name).toBe('L+γ');
    expect(regionAt(0.01, 800).name).toBe('α');
  });

  it('曲线穿过特征点，书上的直线仍是直线', () => {
    for (const curve of BOUNDARIES) {
      const p0 = POINTS[curve.from];
      const p1 = POINTS[curve.to];
      expect(compositionAt(curve.id, p0.t)).toBeCloseTo(p0.c, 8);
      expect(compositionAt(curve.id, p1.t)).toBeCloseTo(p1.c, 8);
      const midT = (p0.t + p1.t) / 2;
      const chord = (p0.c + p1.c) / 2;
      const mid = compositionAt(curve.id, midT);
      const straight = ['AB', 'AH', 'HN', 'NJ', 'JE', 'GP', 'PQ'];
      if (straight.includes(curve.id)) expect(mid).toBeCloseTo(chord, 8);
      else expect(Math.abs(mid - chord)).toBeGreaterThan(0.05);
    }
    for (const line of ISOTHERMS) {
      expect(line.t).toBe(POINTS[line.from].t);
      expect(line.t).toBe(POINTS[line.to].t);
    }
    for (const t of [727, 900, 1148, 1227]) expect(compositionAt('Fe3C', t)).toBe(6.69);
  });

  it('液相线、固相线和溶解度曲线的单调性与图7.50 一致', () => {
    const walk = {
      AB: [1, -1], BC: [1, -1], CD: [1, 1], AH: [1, -1], HN: [-1, -1],
      NJ: [1, 1], JE: [1, -1], GS: [1, -1], GP: [1, -1], ES: [-1, -1], PQ: [-1, -1],
    };
    for (const curve of BOUNDARIES) {
      const [dcSign, dtSign] = walk[curve.id];
      const p0 = POINTS[curve.from];
      const p1 = POINTS[curve.to];
      let prev = compositionAt(curve.id, p0.t);
      let prevT = p0.t;
      for (let i = 1; i <= 20; i += 1) {
        const t = p0.t + ((p1.t - p0.t) * i) / 20;
        const c = compositionAt(curve.id, t);
        expect((c - prev) * dcSign).toBeGreaterThan(-1e-9);
        expect((t - prevT) * dtSign).toBeGreaterThan(0);
        prev = c;
        prevT = t;
      }
      expect((p1.c - p0.c) * dcSign).toBeGreaterThan(0);
    }
    const bow = (id) => {
      const curve = BOUNDARIES.find((item) => item.id === id);
      const p0 = POINTS[curve.from];
      const p1 = POINTS[curve.to];
      const midT = (p0.t + p1.t) / 2;
      return compositionAt(id, midT) - (p0.c + p1.c) / 2;
    };
    expect(bow('BC')).toBeGreaterThan(0.2);
    expect(bow('BC')).toBeLessThan(0.55);
    expect(bow('ES')).toBeLessThan(-0.05);
    expect(bow('GS')).toBeLessThan(-0.05);
    expect(bow('CD')).toBeLessThan(-0.2);
  });

  it('1552°C 在图内任何成分都是液相', () => {
    for (const c of [0, 0.05, 0.53, 0.77, 2.11, 4.3, 6.68]) {
      expect(regionAt(c, 1552).id).toBe('L');
    }
  });

  it('杠杆用该温度下曲线的交点', () => {
    const at1200 = tieLine(3, 1200);
    expect(at1200.id).toBe('L+g');
    const je = 0.17 + ((2.11 - 0.17) * (1495 - 1200)) / (1495 - 1148);
    const chord = 0.53 + ((4.3 - 0.53) * (1495 - 1200)) / (1495 - 1148);
    expect(at1200.cL).toBeCloseTo(je, 6);
    expect(at1200.cR).toBeGreaterThan(chord + 0.1);
    expect(at1200.leftFrac + at1200.rightFrac).toBeCloseTo(100, 6);
    expect(at1200.cL).toBeLessThan(3);
    expect(at1200.cR).toBeGreaterThan(3);
    expect(compositionAt('PQ', 727)).toBeCloseTo(0.0218, 8);
    expect(compositionAt('GS', 727)).toBeCloseTo(0.77, 8);
    expect(compositionAt('PQ', POINTS.Q.t)).toBeCloseTo(0.0008, 8);
    expect(compositionAt('JE', 1148)).toBeCloseTo(2.11, 8);
    expect(compositionAt('BC', 1148)).toBeCloseTo(4.3, 8);
    expect(tieLine(1, 1000)).toBeNull();
  });

  it('相区名字落在该相区里', () => {
    for (const region of REGIONS) {
      expect(regionAt(region.label[0], region.label[1]).id).toBe(region.id);
    }
  });

  it('点在 L+γ 的 1.60%、1300°C 后，成分是 1.60，两端是该温度的 BC 和 JE', () => {
    const state = { w: 0.77, region: 'g', pickT: null };
    const next = applyPick(state, 1.6, 1300);
    expect(regionAt(1.6, 1300).id).toBe('L+g');
    expect(state.w).toBe(1.6);
    expect(state.region).toBe('L+g');
    expect(state.pickT).toBe(1300);
    expect(next.tie.cL).toBeCloseTo(compositionAt('JE', 1300), 8);
    expect(next.tie.cR).toBeCloseTo(compositionAt('BC', 1300), 8);
    expect(next.tie.cL).toBeLessThan(1.6);
    expect(next.tie.cR).toBeGreaterThan(1.6);
    const pct = leverPercents(next.tie);
    expect(Math.round((pct.left + pct.right) * 10) / 10).toBe(100);
    expect(pct.left).toBeCloseTo(80.4, 1);
    expect(pct.right).toBeCloseTo(19.6, 1);
  });

  it('0.40% 在 780°C 落在 γ+α，在 800°C 已越过 GS 所以没有杠杆', () => {
    expect(compositionAt('GS', 800)).toBeLessThan(0.4);
    expect(regionAt(0.4, 800).id).toBe('g');
    const outside = applyPick({ w: 0.77, region: 'g', pickT: null }, 0.4, 800);
    expect(outside.w).toBe(0.4);
    expect(outside.tie).toBeNull();
    expect(outside.pickT).toBeNull();
    expect(regionAt(0.4, 780).id).toBe('g+a');
    const inside = applyPick({ w: 0.77, region: 'g', pickT: null }, 0.4, 780);
    expect(inside.w).toBe(0.4);
    expect(inside.pickT).toBe(780);
    expect(inside.tie.cL).toBeCloseTo(compositionAt('GP', 780), 8);
    expect(inside.tie.cR).toBeCloseTo(compositionAt('GS', 780), 8);
    const pct = leverPercents(inside.tie);
    expect(Math.round((pct.left + pct.right) * 10) / 10).toBe(100);
  });

  it('单相区点击不留下杠杆，四舍五入后的两相分数和为 100.0', () => {
    const state = { w: 1.6, region: 'L+g', pickT: 1300 };
    const next = applyPick(state, 0.5, 1100);
    expect(regionAt(0.5, 1100).id).toBe('g');
    expect(next.tie).toBeNull();
    expect(state.pickT).toBeNull();
    expect(state.w).toBe(0.5);
    expect(leverPercents({ leftFrac: 33.35, rightFrac: 66.65 })).toEqual({ left: 33.4, right: 66.6 });
  });

  it('按组织换成课本组织标注，按相仍是图7.50 的相区名', () => {
    const phase = diagramLabels('phase').map((item) => item.text);
    expect(phase).toContain('α+Fe₃C');
    expect(phase).toContain('γ+Fe₃C');
    expect(phase).not.toContain('α+P');
    const structure = new Set(diagramLabels('structure').map((item) => item.text));
    expect(structure.has('α+Fe₃C')).toBe(false);
    expect(structure.has('γ+Fe₃C')).toBe(false);
    expect(structure.has('L+Fe₃C')).toBe(false);
    expect(structure.has('γ+Ld')).toBe(false);
    for (const name of [
      'α+P', 'P+Fe₃CⅡ', 'P+Fe₃CⅡ+Ld′', 'Ld′+Fe₃CⅠ',
      'γ+Fe₃CⅡ', 'γ+Fe₃CⅡ+Ld', 'Ld+Fe₃CⅠ', 'L+Fe₃CⅠ',
      'α', 'α+Fe₃CⅢ', 'P', 'Ld', 'Ld′', 'L', 'γ', 'γ+α',
    ]) {
      expect(structure.has(name)).toBe(true);
    }
    expect(structure.has('F+P')).toBe(false);
    const callout = peritecticPanels();
    expect(callout.ticksC).toEqual([0.09, 0.17, 0.53]);
    expect(callout.ticksT).toEqual([1538, 1495, 1394]);
    expect(callout.points).toEqual(['A', 'H', 'J', 'B', 'N']);
    for (const label of callout.labels) {
      const at = label.leader || [label.c, label.t];
      expect(regionAt(at[0], at[1]).name, label.text).toBe(label.text);
    }
    for (const name of ['L', 'L+δ', 'δ', 'δ+γ', 'L+γ', 'γ']) {
      const panel = callout.panels.find((item) => item.name === name);
      expect(panel.poly.length).toBeGreaterThanOrEqual(3);
    }
  });

  it('主图绘图区内没有插图像素', () => {
    const layout = plotLayout();
    const frame = insetFrame();
    const plot = { x: layout.x0, y: layout.y0, w: layout.x1 - layout.x0, h: layout.y1 - layout.y0 };
    const overlap = frame.x < plot.x + plot.w && frame.x + frame.w > plot.x
      && frame.y < plot.y + plot.h && frame.y + frame.h > plot.y;
    expect(overlap).toBe(false);
    const zoom = zoomCallout();
    expect(zoom.source.y).toBeGreaterThanOrEqual(layout.y0);
    expect(zoom.source.y + zoom.source.h).toBeLessThanOrEqual(layout.y1);
  });

  it('组织标签名称与 827 意见一致', () => {
    const names = (mode) => new Set(diagramLabels(mode).map((item) => item.text));
    const structure = names('structure');
    const phase = names('phase');
    for (const text of [
      'α', 'α+Fe₃CⅢ', 'γ', 'γ+α', 'γ+Fe₃CⅡ', 'γ+Fe₃CⅡ+Ld', 'L+Fe₃CⅠ',
      'P', 'Ld', 'Ld′', 'α+P', 'P+Fe₃CⅡ', 'P+Fe₃CⅡ+Ld′', 'Ld′+Fe₃CⅠ',
      'L+δ', 'δ', 'δ+γ',
    ]) {
      expect(structure.has(text), text).toBe(true);
    }
    expect(structure.has('γ+Ld')).toBe(false);
    expect(structure.has('L+Fe₃C')).toBe(false);
    for (const text of ['L+δ', 'δ', 'δ+γ']) expect(phase.has(text), text).toBe(true);
    const alpha = diagramLabels('structure').find((item) => item.text === 'α');
    expect(alpha.leader, 'α 引线').toBeTruthy();
    const [c, t] = alpha.leader;
    expect(t).toBeGreaterThan(727);
    expect(t).toBeLessThan(1148);
    expect(c).toBeLessThan(2.11);
    expect(regionAt(c, t).name).toBe('α');
    const band = diagramLabels('structure').filter((item) => item.t > 727 && item.t < 1148);
    for (const text of ['γ', 'γ+α', 'γ+Fe₃CⅡ']) {
      expect(band.some((item) => item.text === text), text).toBe(true);
    }
  });

  it('包晶放大是虚线框，不画跨图引线，HJN 三角至少 80×60', () => {
    const zoom = zoomCallout();
    const frame = insetFrame();
    expect(zoom.box).toEqual({ c0: 0, c1: 0.6, t0: 1394, t1: 1538 });
    expect(zoom.style).toEqual({ color: '#454a52', width: 1, dash: '4 3' });
    expect(zoom.leaders).toEqual([]);
    expect((0.08 / 0.6) * frame.plotW).toBeGreaterThanOrEqual(80);
    expect((101 / 144) * frame.plotH).toBeGreaterThanOrEqual(60);
  });

  it('插图相名落在自己的相区里，离边界至少 4 像素', () => {
    const callout = peritecticPanels();
    const frame = insetFrame();
    const map = (c, t) => ({
      x: frame.plotX + (c / 0.6) * frame.plotW,
      y: frame.plotY + ((1538 - t) / 144) * frame.plotH,
    });
    const unmap = (x, y) => ({
      c: ((x - frame.plotX) / frame.plotW) * 0.6,
      t: 1538 - ((y - frame.plotY) / frame.plotH) * 144,
    });
    const edgeSegs = [];
    for (const panel of callout.panels) {
      for (let i = 0; i < panel.poly.length; i += 1) {
        edgeSegs.push([
          map(panel.poly[i][0], panel.poly[i][1]),
          map(panel.poly[(i + 1) % panel.poly.length][0], panel.poly[(i + 1) % panel.poly.length][1]),
        ]);
      }
    }
    const boxes = [];
    for (const label of callout.labels) {
      const poly = callout.panels.find((panel) => panel.name === label.text).poly;
      const font = label.text.length > 2 ? 10 : 12;
      const q = map(label.c, label.t);
      const box = textBox(label.text, q.x, q.y, font, 'middle');
      const corners = [
        [box.x + 0.4, box.y + 0.4],
        [box.x + box.w - 0.4, box.y + 0.4],
        [box.x + 0.4, box.y + box.h - 0.4],
        [box.x + box.w - 0.4, box.y + box.h - 0.4],
      ];
      const inOwn = corners.every(([x, y]) => inside(poly, unmap(x, y).c, unmap(x, y).t));
      if (!inOwn) {
        expect(label.leader, label.text).toBeTruthy();
        expect(inside(poly, label.leader[0], label.leader[1]), label.text).toBe(true);
      }
      let gap = Infinity;
      for (const [a, b] of edgeSegs) gap = Math.min(gap, rectSegGap(box, a, b));
      expect(gap, label.text).toBeGreaterThanOrEqual(4);
      expect(box.y, label.text).toBeGreaterThanOrEqual(frame.plotY);
      expect(box.y + box.h, label.text).toBeLessThanOrEqual(frame.plotY + frame.plotH);
      boxes.push({ name: label.text, box, tip: label.leader ? map(label.leader[0], label.leader[1]) : null });
    }
    for (const [text, nudge] of Object.entries(callout.tickNudge)) {
      const at = {
        0.09: [0.09, 1495], 0.17: [0.17, 1495], 0.53: [0.53, 1495],
        1394: [0, 1394], 1495: [0.53, 1495], 1538: [0, 1538],
      }[text];
      const q = map(at[0], at[1]);
      const box = textBox(String(text), q.x + nudge[0], q.y + nudge[1], 10, nudge[2] || 'start');
      for (const [a, b] of edgeSegs) expect(rectHitsSegment(box, a.x, a.y, b.x, b.y), text).toBe(false);
      boxes.push({ name: String(text), box, tip: null });
    }
    const titleAt = map(callout.title.c, callout.title.t);
    boxes.push({ name: 'title', box: textBox(callout.title.text, titleAt.x, titleAt.y, callout.title.font || 12, 'middle'), tip: null });
    const calloutLetters = [];
    for (const key of callout.points) {
      const q = map(POINTS[key].c, POINTS[key].t);
      const nudge = callout.pointNudge[key];
      const box = textBox(key, q.x + nudge[0], q.y + nudge[1], 11, 'start');
      calloutLetters.push({ name: key, box, tip: null });
      for (const [a, b] of edgeSegs) expect(rectHitsSegment(box, a.x, a.y, b.x, b.y), key).toBe(false);
    }
    const crowd = [...boxes, ...calloutLetters];
    const overlaps = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
    for (let i = 0; i < crowd.length; i += 1) {
      for (let j = i + 1; j < crowd.length; j += 1) {
        expect(overlaps(crowd[i].box, crowd[j].box), `${crowd[i].name}×${crowd[j].name}`).toBe(false);
      }
      if (!crowd[i].tip) continue;
      for (const other of crowd) {
        if (other.name === crowd[i].name) continue;
        const from = { x: crowd[i].box.x + crowd[i].box.w / 2, y: crowd[i].box.y };
        expect(rectHitsSegment(other.box, from.x, from.y, crowd[i].tip.x, crowd[i].tip.y), `引线 ${crowd[i].name}`).toBe(false);
      }
    }
    for (const w of [0.05, 0.1, 0.4]) {
      const x = map(w, 1495).x;
      for (const item of crowd) {
        const cut = item.box.x < x && item.box.x + item.box.w > x;
        expect(cut, `${item.name} @${w}`).toBe(false);
      }
    }
    const byName = Object.fromEntries(crowd.map((item) => [item.name, item.box]));
    expect(boxGap(byName.A, byName['1538']), 'A×1538').toBeGreaterThanOrEqual(4);
    expect(boxGap(byName.N, byName['1394']), 'N×1394').toBeGreaterThanOrEqual(4);
  });

  it('十一条成分线的标签不压插图，低成分在插图里有温度点', () => {
    const frame = insetFrame();
    const frameBox = { x: frame.x, y: frame.y, w: frame.w, h: frame.h };
    for (const w of [0.05, 0.1, 0.4, 0.77, 1.2, 1.6, 2.11, 3, 4.3, 5, 6]) {
      const chrome = compositionChrome(w);
      const box = textBox(chrome.text, chrome.label.x, chrome.label.y, 12, chrome.label.anchor);
      const hit = box.x < frameBox.x + frameBox.w && box.x + box.w > frameBox.x && box.y < frameBox.y + frameBox.h && box.y + box.h > frameBox.y;
      expect(hit, String(w)).toBe(false);
      expect(box.x < chrome.x && box.x + box.w > chrome.x, String(w)).toBe(false);
      expect(chrome.gap, String(w)).toBeNull();
    }
    const dot = insetCursor(0.1, 1490);
    expect(dot.y).toBeGreaterThan(frame.plotY);
    expect(dot.y).toBeLessThan(frame.plotY + frame.plotH);
    expect(insetCursor(4.3, 1490)).toBeNull();
  });

  it('按相不画组织分界，色带与原站分块一致', () => {
    expect(structureGuides('phase')).toEqual([]);
    expect(structureGuides('structure').map((guide) => guide.c)).toEqual([0.77, 2.11, 4.3]);
    expect(paintKey('phase', 1.2, 640)).toBe('band-hyper');
    expect(paintKey('phase', 3, 640)).toBe('band-hypoE');
    expect(paintKey('phase', 5, 640)).toBe('band-hyperE');
    expect(paintKey('phase', 1.5, 900)).toBe('band-wedge');
    expect(paintKey('phase', 4, 900)).toBe('γ+Fe3C');
    expect(paintKey('structure', 1.2, 640)).toBe(paintKey('phase', 1.2, 640));
    expect(paintKey('structure', 3, 640)).toBe(paintKey('phase', 3, 640));
  });

  it('成分标注离特征点、温度刻度、相区名和插图至少 4 像素', () => {
    const layout = plotLayout();
    const frame = insetFrame();
    const obstacles = [
      { name: '插图框', box: { x: frame.x, y: frame.y, w: frame.w, h: frame.h } },
      ...insetLabelBoxes().map((box, i) => ({ name: `插图字${i}`, box })),
      ...[1600, 1495, 1394, 1227, 1148, 912, 727, 550].map((t) => {
        const y = layout.toXY(0, t).y;
        return { name: String(t), box: textBox(String(t), layout.x0 - 8, y + 4, 11, 'end') };
      }),
      ...Object.entries(POINT_NUDGE).map(([key, nudge]) => {
        const q = layout.toXY(POINTS[key].c, POINTS[key].t);
        return { name: key, box: textBox(key, q.x + nudge[0], q.y + nudge[1], 12, 'start') };
      }),
    ];
    for (const mode of ['phase', 'structure']) {
      for (const w of [0.05, 0.1, 0.4, 0.77, 1.2, 2.11, 3, 4.3, 5, 6]) {
        const chrome = compositionChrome(w);
        const box = textBox(chrome.text, chrome.label.x, chrome.label.y, 12, chrome.label.anchor);
        const names = placedLabels(mode, w).map((item) => ({
          name: item.text,
          box: textBox(item.text, layout.toXY(item.c, item.t).x, layout.toXY(item.c, item.t).y, item.text.length > 6 ? 12 : 13, item.anchor || 'middle'),
        }));
        for (const other of [...obstacles, ...names]) {
          expect(boxGap(box, other.box), `${mode} ${w} × ${other.name}`).toBeGreaterThanOrEqual(4);
        }
      }
    }
  });

  it('主图成分线不穿过插图框，插图成分线只在窗口内', () => {
    const layout = plotLayout();
    const frame = insetFrame();
    const box = { x: frame.x, y: frame.y, w: frame.w, h: frame.h };
    for (const w of [2.5, 3, 4.3, 5, 6]) {
      const chrome = compositionChrome(w);
      const spans = chrome.spans ?? [[layout.y0, layout.y1]];
      expect(spans.length, String(w)).toBeGreaterThan(0);
      for (const [y0, y1] of spans) {
        expect(rectHitsSegment(box, chrome.x, y0, chrome.x, y1), `${w} 线段`).toBe(false);
      }
      const tip = layout.toXY(w, 1552).y;
      const arrow = Object.hasOwn(chrome, 'arrow') ? chrome.arrow : { y0: layout.y0 + 2, tip };
      if (arrow) {
        expect(rectHitsSegment(box, chrome.x, arrow.y0, chrome.x, arrow.tip), `${w} 箭头`).toBe(false);
      }
    }
    for (const w of [0.05, 0.1, 0.4]) {
      const local = insetCursor(w, 1490);
      expect(local, String(w)).not.toBeNull();
      expect(local.x, String(w)).toBeGreaterThan(frame.plotX);
      expect(local.x, String(w)).toBeLessThan(frame.plotX + frame.plotW);
      expect(local.y, String(w)).toBeGreaterThan(frame.plotY);
      expect(local.y, String(w)).toBeLessThan(frame.plotY + frame.plotH);
    }
    expect(insetCursor(4.3, 1490)).toBeNull();
    expect(insetCursor(5, 1490)).toBeNull();
  });

  it('冷却箭头都从绘图区上沿起笔，不进入插图', () => {
    const layout = plotLayout();
    const frame = insetFrame();
    const frameBox = { x: frame.x, y: frame.y, w: frame.w, h: frame.h };
    const head = 7;
    const half = 3.2;
    const letters = Object.entries(POINT_NUDGE).map(([key, nudge]) => {
      const q = layout.toXY(POINTS[key].c, POINTS[key].t);
      return textBox(key, q.x + nudge[0], q.y + nudge[1], 12, 'start');
    });
    for (const w of [0.05, 0.1, 0.4, 0.77, 2.11, 2.5, 3, 4.3, 5, 6]) {
      const chrome = compositionChrome(w);
      const tip = layout.toXY(w, 1552).y;
      expect(chrome.arrow, String(w)).toEqual({ y0: layout.y0 + 2, tip });
      const shaftEnd = tip - head + 1;
      expect(rectHitsSegment(frameBox, chrome.x, chrome.arrow.y0, chrome.x, shaftEnd), `${w} 杆`).toBe(false);
      const headBox = { x: chrome.x - half, y: tip - head, w: half * 2, h: head };
      expect(headBox.y + headBox.h, `${w} 头`).toBeLessThanOrEqual(frame.y);
      if (w < 2) continue;
      const shaftBox = { x: chrome.x - 0.75, y: chrome.arrow.y0, w: 1.5, h: Math.max(0, shaftEnd - chrome.arrow.y0) };
      const labelBox = textBox(chrome.text, chrome.label.x, chrome.label.y, 12, chrome.label.anchor);
      for (const other of [labelBox, ...letters]) {
        expect(boxGap(shaftBox, other), `${w} 杆`).toBeGreaterThanOrEqual(4);
        expect(boxGap(headBox, other), `${w} 头`).toBeGreaterThanOrEqual(4);
      }
    }
  });

  it('成分标注在亮暗两套图底上对比度至少 4.5', () => {
    const layout = plotLayout();
    const plots = [
      ['亮', [247, 248, 250]],
      ['暗', [32, 35, 41]],
    ];
    for (const w of [0.05, 0.1, 0.4, 0.77, 1.2, 2.11, 3, 4.3, 5, 6]) {
      const chrome = compositionChrome(w);
      expect(chrome.ink, String(w)).toMatch(/^#[0-9a-f]{6}$/i);
      const box = textBox(chrome.text, chrome.label.x, chrome.label.y, 12, chrome.label.anchor);
      const at = layout.toCT(box.x + box.w / 2, box.y + box.h / 2);
      for (const [theme, plot] of plots) {
        const fill = fillUnder(at.c, at.t, plot);
        expect(contrast(hexRgb(chrome.ink), fill), `${theme} ${w}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('两种模式的标注都不被相界、组织线和成分线穿过', () => {
    for (const mode of ['phase', 'structure']) {
      for (const w of [0.05, 0.1, 0.4, 0.77, 1.2, 1.6, 2.11, 3, 4.3, 5, 6]) {
        expect(labelCollisions(mode, w), `${mode} ${w}`).toEqual([]);
      }
    }
  });

  it('插图用深色字，压在暗色底的浅色相区上对比度至少 4.5', () => {
    const plot = [32, 35, 41];
    for (const name of ['L', 'L+δ', 'δ', 'δ+γ', 'L+γ', 'γ']) {
      const fill = hexRgb(FEC_FILL[name]);
      const mixed = fill.map((channel, i) => Math.round(channel * 0.76 + plot[i] * 0.24));
      expect(contrast(hexRgb(INSET_INK), mixed), name).toBeGreaterThanOrEqual(4.5);
    }
  });
});

function mixOver(hex, plot) {
  const fg = hexRgb(hex);
  return fg.map((channel, i) => Math.round(channel * 0.76 + plot[i] * 0.24));
}

function fillUnder(c, t, plot) {
  const key = paintKey('phase', c, t);
  if (!key) return plot;
  if (key.startsWith('band-')) return mixOver(FEC_BAND[key.slice(5)], plot);
  return mixOver(FEC_FILL[key], plot);
}

function boxGap(a, b) {
  const dx = Math.max(a.x - (b.x + b.w), b.x - (a.x + a.w));
  const dy = Math.max(a.y - (b.y + b.h), b.y - (a.y + a.h));
  if (dx >= 0 && dy >= 0) return Math.hypot(dx, dy);
  if (dx >= 0) return dx;
  if (dy >= 0) return dy;
  return 0;
}

function rectSegGap(box, a, b) {
  if (rectHitsSegment(box, a.x, a.y, b.x, b.y)) return 0;
  let gap = Math.min(
    pointSegDist(box.x, box.y, a, b),
    pointSegDist(box.x + box.w, box.y, a, b),
    pointSegDist(box.x, box.y + box.h, a, b),
    pointSegDist(box.x + box.w, box.y + box.h, a, b),
  );
  for (let step = 0; step <= 8; step += 1) {
    const x = a.x + ((b.x - a.x) * step) / 8;
    const y = a.y + ((b.y - a.y) * step) / 8;
    const dx = x < box.x ? box.x - x : x > box.x + box.w ? x - box.x - box.w : 0;
    const dy = y < box.y ? box.y - y : y > box.y + box.h ? y - box.y - box.h : 0;
    gap = Math.min(gap, Math.hypot(dx, dy));
  }
  return gap;
}

function pointSegDist(px, py, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = dx * dx + dy * dy;
  let u = len === 0 ? 0 : ((px - a.x) * dx + (py - a.y) * dy) / len;
  u = Math.max(0, Math.min(1, u));
  return Math.hypot(px - (a.x + u * dx), py - (a.y + u * dy));
}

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
