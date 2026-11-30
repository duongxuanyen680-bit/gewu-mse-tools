import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  MODELS,
  SPACE_BOTTOM_ANCHOR,
  captionPixelWidth,
  contains,
  coolStages,
  featureMarks,
  horizontal,
  labelSites,
  pickClearSite,
  segmentHitsBox,
  interior,
  isConvex,
  isothermCaptions,
  openSegmentsCross,
  mix,
  modelById,
  phaseVolumes,
  polygonArea,
  regionAt,
  toXY,
  verticalLegend,
  sectionLabelBox,
  sectionLabels,
  sectionLineStyle,
  legendNamesFor,
  legendTitle,
  formatVolumeTemperature,
  temperatureSpec,
  verticalPlaneLines,
  volumeSampleKnots,
  verticalSection,
  volumeTemperatureSpan,
} from './ternary.js';

const AB = [[1, 0, 0], [0, 1, 0]];
const B10 = [[0.9, 0.1, 0], [0, 0.1, 0.9]];
const A20 = [[0.2, 0.8, 0], [0.2, 0, 0.8]];
const CUTS = [['A–B', AB], ['B=10%', B10], ['A=20%', A20]];

function onEdge(w) {
  return Math.min(w[0], w[1], w[2]) <= 1e-8;
}

function glyphWidth(text) {
  let width = 0;
  for (const ch of text) width += ch.charCodeAt(0) > 255 ? 11 : 6.4;
  return Math.max(width, 8);
}

// 字框在这条带的弦上能不能整个落进本区、又不压相界。压线的碎块不要求写字。阈值不在这里。
function boxSitsInBand(model, cut, band) {
  const need = (glyphWidth(band.name) + 4) / 460;
  const lines = verticalSection(model, ...cut).lines;
  const px = (s, t) => [s * 460, (1 - t) * 500];
  const cross = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const hits = (box, a, b) => {
    const inside = (p) => p[0] >= box.x0 && p[0] <= box.x1 && p[1] >= box.y0 && p[1] <= box.y1;
    if (inside(a) || inside(b)) return true;
    const edges = [
      [[box.x0, box.y0], [box.x1, box.y0]],
      [[box.x1, box.y0], [box.x1, box.y1]],
      [[box.x1, box.y1], [box.x0, box.y1]],
      [[box.x0, box.y1], [box.x0, box.y0]],
    ];
    return edges.some(([c, d]) => {
      const d1 = cross(a, b, c);
      const d2 = cross(a, b, d);
      const d3 = cross(c, d, a);
      const d4 = cross(c, d, b);
      return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
    });
  };
  for (const chord of band.chords) {
    if (chord.s1 - chord.s0 < need) continue;
    for (const u of [0.5, 0.38, 0.62, 0.28, 0.72]) {
      const s = chord.s0 + (chord.s1 - chord.s0) * u;
      const box = sectionLabelBox(band.name, s, chord.t);
      if (box.x0 < 2 || box.y0 < 2 || box.x1 > 458 || box.y1 > 498) continue;
      if (lines.some((line) => line.pts.some((p, i) => i > 0 && hits(box, px(line.pts[i - 1][0], line.pts[i - 1][1]), px(p[0], p[1]))))) continue;
      const w = cut[0].map((v, k) => v * (1 - s) + cut[1][k] * s);
      if (regionAt(model, w, chord.t)?.name !== band.name) continue;
      return true;
    }
  }
  return false;
}

function phaseCount(name) {
  if (!name || name === '无') return 0;
  if (name.includes('→')) return 4;
  return name.split('+').length;
}

function horizontals(model, p1, p2) {
  const out = [];
  for (const line of verticalSection(model, p1, p2).lines) {
    for (let i = 1; i < line.pts.length; i += 1) {
      const a = line.pts[i - 1];
      const b = line.pts[i];
      if (Math.abs(a[1] - b[1]) > 1e-6) continue;
      const s0 = Math.min(a[0], b[0]);
      const s1 = Math.max(a[0], b[0]);
      if (s1 - s0 <= 0.005) continue;
      out.push({ name: line.name, t: a[1], s0, s1 });
    }
  }
  return out;
}

function planeHits(model, p1, p2) {
  if (model.te == null) return [];
  const plane = horizontal(model, model.te).find((row) => row.kind === '四相平面');
  if (!plane) return [];
  const hits = [];
  const add = (s) => {
    if (s == null || s < -1e-6 || s > 1 + 1e-6) return;
    const c = Math.min(1, Math.max(0, s));
    if (hits.every((hit) => Math.abs(hit - c) > 1e-6)) hits.push(c);
  };
  const pointS = (point) => {
    const ab = [p2[0] - p1[0], p2[1] - p1[1], p2[2] - p1[2]];
    const ap = [point[0] - p1[0], point[1] - p1[1], point[2] - p1[2]];
    const l2 = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2];
    const s = (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / l2;
    const dx = ap[0] - ab[0] * s;
    const dy = ap[1] - ab[1] * s;
    const dz = ap[2] - ab[2] * s;
    if (dx * dx + dy * dy + dz * dz > 1e-8) return null;
    return s;
  };
  const edgeS = (a, b) => {
    const A = toXY(p1);
    const B = toXY(p2);
    const C = toXY(a);
    const D = toXY(b);
    const rx = B[0] - A[0];
    const ry = B[1] - A[1];
    const sx = D[0] - C[0];
    const sy = D[1] - C[1];
    const den = rx * sy - ry * sx;
    if (Math.abs(den) < 1e-14) return null;
    const s = ((C[0] - A[0]) * sy - (C[1] - A[1]) * sx) / den;
    const u = ((C[0] - A[0]) * ry - (C[1] - A[1]) * rx) / den;
    if (s < -1e-6 || s > 1 + 1e-6 || u < -1e-6 || u > 1 + 1e-6) return null;
    return s;
  };
  const poly = plane.polygon;
  for (let i = 0; i < poly.length; i += 1) {
    add(pointS(poly[i]));
    add(edgeS(poly[i], poly[(i + 1) % poly.length]));
  }
  hits.sort((a, b) => a - b);
  const spans = [];
  for (let i = 0; i + 1 < hits.length; i += 1) {
    const s0 = hits[i];
    const s1 = hits[i + 1];
    if (s1 - s0 < 1e-4) continue;
    const mid = mix([1 - (s0 + s1) / 2, (s0 + s1) / 2], [p1, p2]);
    if (interior(mid, poly)) spans.push([s0, s1]);
  }
  return spans;
}

function gridPoints(step) {
  const pts = [];
  for (let i = 0; i <= step; i += 1) {
    for (let j = 0; j <= step - i; j += 1) {
      pts.push([i / step, j / step, (step - i - j) / step]);
    }
  }
  return pts;
}

function distPointPoly(point, poly) {
  let best = Infinity;
  const p = toXY(point);
  for (let i = 0; i < poly.length; i += 1) {
    const a = toXY(poly[i]);
    const b = toXY(poly[(i + 1) % poly.length]);
    const abx = b[0] - a[0];
    const aby = b[1] - a[1];
    const l2 = abx * abx + aby * aby || 1;
    let t = ((p[0] - a[0]) * abx + (p[1] - a[1]) * aby) / l2;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    best = Math.min(best, Math.hypot(p[0] - (a[0] + abx * t), p[1] - (a[1] + aby * t)));
  }
  return best;
}

describe('三元相图知识', () => {
  it('insoluble A–B 边是二元共晶', () => {
    const model = modelById('insoluble');
    const marks = featureMarks(model);
    const e1 = marks.points.find((point) => point.text === 'e₁');
    const allowed = new Set(['L', 'L+α', 'L+β', 'α+β', 'α', 'β']);
    const bad = [];
    for (let i = 0; i <= 20; i += 1) {
      const s = i / 20;
      const w = [1 - s, s, 0];
      for (let k = 0; k <= 40; k += 1) {
        const T = k / 40;
        const name = regionAt(model, w, T).name;
        if (!allowed.has(name)) bad.push(`${s.toFixed(2)}@${T.toFixed(2)} ${name}`);
      }
    }
    expect(bad.slice(0, 8), '边上出现三元相').toEqual([]);
    const bars = horizontals(model, ...AB).filter((seg) => Math.abs(seg.t - e1.t) > 1e-3);
    const teBars = horizontals(model, ...AB).filter((seg) => Math.abs(seg.t - model.te) < 1e-3);
    expect(teBars, 'A–B 边上没有 te 线').toEqual([]);
    const eut = horizontals(model, ...AB).filter((seg) => Math.abs(seg.t - e1.t) < 1e-3);
    expect(eut.length, 'e₁ 恰好一条水平线').toBe(1);
    expect(bars.filter((seg) => seg.s1 - seg.s0 > 0.2).length, '没有第二条长水平线').toBe(0);
  });

  it('limited A–B 固溶度随降温减小', () => {
    const model = modelById('limited');
    const marks = featureMarks(model);
    const e1 = marks.points.find((point) => point.text === 'e₁');
    const solB = (T) => {
      for (let i = 1; i <= 400; i += 1) {
        const s = i / 400;
        const name = regionAt(model, [1 - s, s, 0], T).name;
        if (name !== 'α') return (i - 1) / 400;
      }
      return 1;
    };
    const atM = solB(e1.t);
    expect(atM, 'M 处溶解度').toBeGreaterThan(0.05);
    let prev = atM;
    for (let k = 1; k <= 8; k += 1) {
      const T = e1.t * (1 - k / 8);
      const s = solB(T);
      expect(s, `T=${T.toFixed(3)} 溶解度 ${s} 不超过 ${prev}`).toBeLessThanOrEqual(prev + 1e-3);
      prev = s;
    }
    expect(solB(0), '室温溶解度小于 M').toBeLessThan(atM - 0.02);
  });

  it('limited A–B 有固相线且 L+α 与 α 之间是一条曲线而非一点', () => {
    const model = modelById('limited');
    const marks = featureMarks(model);
    const e1 = marks.points.find((point) => point.text === 'e₁');
    const boundary = (T) => {
      let prev = regionAt(model, [1, 0, 0], T).name;
      for (let i = 1; i <= 400; i += 1) {
        const s = i / 400;
        const name = regionAt(model, [1 - s, s, 0], T).name;
        if (name !== prev && (name === 'α' || prev === 'α') && (name === 'L+α' || prev === 'L+α')) {
          return s;
        }
        prev = name;
      }
      return null;
    };
    const samples = [];
    for (let k = 1; k <= 4; k += 1) {
      const T = marks.A - ((marks.A - e1.t) * k) / 5;
      samples.push(boundary(T));
    }
    expect(samples.every((s) => s != null), `固相线采样 ${samples}`).toBe(true);
    const span = Math.max(...samples) - Math.min(...samples);
    expect(span, '固相线不是一个点').toBeGreaterThan(0.02);
  });

  it('limited 共晶线只在 M–N 之间', () => {
    const model = modelById('limited');
    const e1 = featureMarks(model).points.find((point) => point.text === 'e₁');
    const bars = horizontals(model, ...AB).filter((seg) => Math.abs(seg.t - e1.t) < 1e-3);
    expect(bars.length).toBe(1);
    expect(bars[0].s0, '共晶线不从纯 A 拉起').toBeGreaterThan(0.02);
    expect(bars[0].s1, '共晶线不拉到纯 B').toBeLessThan(0.98);
    expect(bars[0].s1 - bars[0].s0).toBeGreaterThan(0.2);
  });

  it('limited 90/10/0 冷却析出 βⅡ，少量 B 不经过三相共晶', () => {
    const model = modelById('limited');
    const path = coolStages(model, [0.9, 0.1, 0]).map((row) => row.name);
    expect(path[0]).toBe('L');
    expect(path).toContain('L+α');
    expect(path).toContain('α');
    expect(path).toContain('α+β');
    const alpha = path.indexOf('α');
    const two = path.indexOf('α+β');
    expect(alpha).toBeGreaterThan(path.indexOf('L+α'));
    expect(two).toBeGreaterThan(alpha);
    expect(path.some((name) => phaseCount(name) >= 3)).toBe(false);
    const lean = coolStages(model, [0.95, 0.03, 0.02]).map((row) => row.name);
    expect(lean.some((name) => phaseCount(name) >= 3), lean.join('→')).toBe(false);
  });

  it('limited B=10% 的 te 线只覆盖四相平面交段', () => {
    const model = modelById('limited');
    const spans = planeHits(model, ...B10);
    const bars = horizontals(model, ...B10).filter((seg) => Math.abs(seg.t - model.te) < 1e-3);
    expect(bars.length).toBe(spans.length);
    bars.forEach((bar, index) => {
      expect(Math.abs(bar.s0 - spans[index][0])).toBeLessThan(1e-3);
      expect(Math.abs(bar.s1 - spans[index][1])).toBeLessThan(1e-3);
      expect(bar.name.includes('→') || bar.name.includes('四'), bar.name).toBe(true);
    });
    if (spans.length) {
      expect(spans[0][1] - spans[0][0]).toBeLessThan(0.95);
      expect(spans[0][1] - spans[0][0]).toBeGreaterThan(0.02);
    }
  });

  it('limited B=10% 截面没有通到底边的竖直相界', () => {
    const lines = verticalSection(modelById('limited'), ...B10).lines;
    const walls = [];
    for (const line of lines) {
      const s0 = Math.min(...line.pts.map((p) => p[0]));
      const s1 = Math.max(...line.pts.map((p) => p[0]));
      const t0 = Math.min(...line.pts.map((p) => p[1]));
      const t1 = Math.max(...line.pts.map((p) => p[1]));
      if (s1 - s0 < 1e-3 && t1 - t0 > 0.2 && t0 < 0.05) {
        walls.push(`${line.name}@s=${s0.toFixed(3)} ${t0.toFixed(2)}–${t1.toFixed(2)}`);
      }
    }
    expect(walls).toEqual([]);
  });

  it('五种模型三个纯组元熔点恒温', () => {
    const corners = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    const keys = ['A', 'B', 'C'];
    for (const model of MODELS) {
      const marks = featureMarks(model);
      corners.forEach((w, index) => {
        let prev = regionAt(model, w, 1).name;
        let leftL = null;
        for (let k = 1; k <= 4000; k += 1) {
          const T = 1 - k / 4000;
          const name = regionAt(model, w, T).name;
          if (name !== prev) {
            if (prev === 'L') leftL = T + 1 / 8000;
            prev = name;
            break;
          }
        }
        expect(leftL, `${model.id} ${keys[index]}`).not.toBeNull();
        expect(Math.abs(leftL - marks[keys[index]]), `${model.id} ${keys[index]}`).toBeLessThan(1e-3);
        const below = regionAt(model, w, leftL - 5e-4).name;
        const above = regionAt(model, w, leftL + 5e-4).name;
        expect(above, `${model.id} ${keys[index]} 熔点以上`).toBe('L');
        expect(phaseCount(below), `${model.id} ${keys[index]} 熔点以下是单相 ${below}`).toBe(1);
      });
    }
  });

  it('冷却路径不从四相平面直接进入两相区', () => {
    let bad = 0;
    const sample = [];
    for (const model of MODELS) {
      if (model.te == null) continue;
      for (const w of gridPoints(10)) {
        const stages = coolStages(model, w);
        for (let i = 1; i < stages.length; i += 1) {
          // 四相反应才要下面接着三相区。二元恒温反应（REVIEW-827 L1206–1221）的产物就是两相。
          const arrow = new Set(String(stages[i - 1].name).split(/[+→]/).filter(Boolean));
          if (arrow.size !== 4) continue;
          if (phaseCount(stages[i].name) !== 2) continue;
          const hi = stages[i - 1].t1;
          const lo = stages[i].t0;
          let bridge = false;
          for (let k = 0; k <= 24; k += 1) {
            const T = lo + ((hi - lo) * k) / 24;
            const rows = horizontal(model, T);
            if (rows.some((row) => row.kind === '三相' && interior(w, row.polygon))) {
              bridge = true;
              break;
            }
          }
          if (!bridge) {
            bad += 1;
            if (sample.length < 6) sample.push(`${model.id} ${w.map((v) => v.toFixed(2)).join('/')} ${stages[i - 1].name}→${stages[i].name}`);
          }
        }
      }
    }
    expect(bad, sample.join('; ')).toBe(0);
  }, 60000);

  it('垂直截面在纯组元和二元不变点处的温度等于 featureMarks', () => {
    const edgeOf = {
      e1: AB,
      e: AB,
      p1: AB,
      e2: [[0, 1, 0], [0, 0, 1]],
      p2: [[1, 0, 0], [0, 0, 1]],
      p3: [[0, 1, 0], [0, 0, 1]],
    };
    const alias = { e1: 'e₁', p1: 'p₁', e2: 'e₂', p2: 'p₂', p3: 'p₃', e: 'e' };
    const keyOf = Object.fromEntries(Object.entries(alias).map(([key, text]) => [text, key]));
    for (const model of MODELS) {
      const marks = featureMarks(model);
      const lines = verticalSection(model, ...AB).lines;
      const nearEnd = (s, t) => lines.some((line) => line.pts.some((point) => (
        Math.abs(point[0] - s) < 0.02 && Math.abs(point[1] - t) < 1e-3
      )));
      expect(nearEnd(0, marks.A), `${model.id} 纯 A`).toBe(true);
      expect(nearEnd(1, marks.B), `${model.id} 纯 B`).toBe(true);
      for (const point of marks.points) {
        const cut = edgeOf[keyOf[point.text]];
        if (!cut) continue;
        if (point.w[2] > 1e-6 && cut === AB) continue;
        const onAB = Math.abs(point.w[2]) <= 1e-6;
        if (!onAB) continue;
        const s = point.w[1];
        const section = verticalSection(model, ...AB);
        const hit = section.lines.some((line) => line.pts.some((p) => (
          Math.abs(p[0] - s) < 0.03 && Math.abs(p[1] - point.t) < 1e-3
        )));
        expect(hit, `${model.id} ${point.text}@${point.t}`).toBe(true);
      }
    }
  }, 30000);

  it('每个截面四相线恰好一条且端点是解析交点', () => {
    for (const model of MODELS) {
      if (model.te == null) continue;
      for (const [label, cut] of CUTS) {
        const spans = planeHits(model, ...cut);
        const bars = horizontals(model, ...cut).filter((seg) => (
          Math.abs(seg.t - model.te) < 1e-3 && (seg.name.includes('→') || seg.s1 - seg.s0 > 0.01)
        ));
        const four = bars.filter((seg) => seg.name.includes('→') || spans.some((span) => (
          Math.abs(seg.s0 - span[0]) < 0.02 && Math.abs(seg.s1 - span[1]) < 0.02
        )));
        expect(four.length, `${model.id} ${label}`).toBe(spans.length);
        four.forEach((bar, index) => {
          const span = spans[index] || spans[0];
          expect(Math.abs(bar.t - model.te)).toBeLessThan(1e-3);
          expect(Math.abs(bar.s0 - span[0]), `${model.id} ${label} 左`).toBeLessThan(1e-3);
          expect(Math.abs(bar.s1 - span[1]), `${model.id} ${label} 右`).toBeLessThan(1e-3);
        });
      }
    }
  }, 30000);

  const PRESETS = [
    ['A–B', [[1, 0, 0], [0, 1, 0]]],
    ['B–C', [[0, 1, 0], [0, 0, 1]]],
    ['C–A', [[0, 0, 1], [1, 0, 0]]],
    ['B=10%', [[0.9, 0.1, 0], [0, 0.1, 0.9]]],
    ['A=20%', [[0.2, 0.8, 0], [0.2, 0, 0.8]]],
  ];

  function knotTemps(model) {
    const marks = featureMarks(model);
    const temps = [marks.A, marks.B, marks.C, marks.special];
    for (const point of marks.points) temps.push(point.t);
    return [...new Set(temps.map((t) => Math.round(t * 1e6) / 1e6))].sort((a, b) => a - b);
  }

  function nearAnyEdge(model, w, T) {
    for (const row of horizontal(model, T)) {
      if (distPointPoly(w, row.polygon) < 0.02) return true;
    }
    return false;
  }

  // 截面线到结点的距离。0.015：比 K3 那种「顶点正好落在截面上」留出空隙。
  function distToSection(w, p1, p2) {
    const ab = [p2[0] - p1[0], p2[1] - p1[1], p2[2] - p1[2]];
    const ap = [w[0] - p1[0], w[1] - p1[1], w[2] - p1[2]];
    const l2 = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2] || 1;
    let s = (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / l2;
    if (s < 0) s = 0;
    else if (s > 1) s = 1;
    return Math.hypot(ap[0] - ab[0] * s, ap[1] - ab[1] * s, ap[2] - ab[2] * s);
  }

  function onVertex(model, p1, p2, s, T) {
    const w = p1.map((v, k) => v * (1 - s) + p2[k] * s);
    for (const row of horizontal(model, T)) {
      for (const vertex of row.polygon) {
        if (Math.hypot(vertex[0] - w[0], vertex[1] - w[1], vertex[2] - w[2]) < 0.012) return true;
      }
    }
    return false;
  }

  function coldTurn(pts, model, p1, p2) {
    let worst = 0;
    for (let i = 1; i < pts.length - 1; i += 1) {
      const b = pts[i];
      if (b[1] > 0.12) continue;
      if (onVertex(model, p1, p2, b[0], b[1])) continue;
      const a = pts[i - 1];
      const c = pts[i + 1];
      const ax = (b[0] - a[0]) * 460;
      const ay = (b[1] - a[1]) * 500;
      const bx = (c[0] - b[0]) * 460;
      const by = (c[1] - b[1]) * 500;
      const la = Math.hypot(ax, ay);
      const lb = Math.hypot(bx, by);
      if (la < 1.5 || lb < 1.5) continue;
      const cos = Math.min(1, Math.max(-1, (ax * bx + ay * by) / (la * lb)));
      worst = Math.max(worst, (Math.acos(cos) * 180) / Math.PI);
    }
    return worst;
  }

  it('结点温度两侧平面外不换区且顶点不跳', () => {
    const eps = 1e-4;
    const changed = [];
    const jumped = [];
    for (const model of MODELS) {
      for (const T of knotTemps(model)) {
        if (T <= eps || T >= 1 - eps) continue;
        const hotRows = horizontal(model, T + eps);
        const coldRows = horizontal(model, T - eps);
        for (const hot of hotRows) {
          const cold = coldRows.find((row) => row.name === hot.name && row.kind === hot.kind);
          if (!cold || hot.polygon.length !== cold.polygon.length) continue;
          let worst = 0;
          for (const point of hot.polygon) {
            const d = Math.min(...cold.polygon.map((other) => Math.hypot(
              point[0] - other[0], point[1] - other[1], point[2] - other[2],
            )));
            worst = Math.max(worst, d);
          }
          if (worst > 0.02) jumped.push(`${model.id}@${T} ${hot.name} ${worst.toFixed(3)}`);
        }
        const plane = Math.abs(T - (model.te ?? -1)) < 1e-6
          ? horizontal(model, T).find((row) => row.kind === '四相平面')
          : null;
        for (const w of gridPoints(12)) {
          if (Math.min(...w) < 0.02) continue;
          if (plane && (contains(w, plane.polygon) || distPointPoly(w, plane.polygon) < 0.02)) continue;
          if (nearAnyEdge(model, w, T + eps) || nearAnyEdge(model, w, T - eps)) continue;
          const hot = regionAt(model, w, T + eps)?.name || '无';
          const cold = regionAt(model, w, T - eps)?.name || '无';
          if (hot !== cold) changed.push(`${model.id}@${T} ${w.map((v) => v.toFixed(2)).join('/')} ${hot}→${cold}`);
        }
      }
    }
    expect(jumped, jumped.slice(0, 6).join('; ')).toEqual([]);
    expect(changed, changed.slice(0, 6).join('; ')).toEqual([]);
  }, 60000);

  it('相体积温度范围等于相区真实范围', () => {
    const step = 0.002;
    for (const model of MODELS) {
      const shells = phaseVolumes(model);
      const trueSpan = {};
      for (let i = 0; i <= 1 / step; i += 1) {
        const T = Math.round(i * step * 1e6) / 1e6;
        for (const row of horizontal(model, T)) {
          if (row.kind === '四相平面' || row.name === 'L') continue;
          if (polygonArea(row.polygon) <= 1e-8) continue;
          const rec = trueSpan[row.name] ||= { lo: T, hi: T };
          rec.lo = Math.min(rec.lo, T);
          rec.hi = Math.max(rec.hi, T);
        }
      }
      for (const [name, span] of Object.entries(trueSpan)) {
        const got = volumeTemperatureSpan(shells, name);
        expect(got, `${model.id} ${name}`).toBeTruthy();
        expect(Math.abs(got[0] - span.lo), `${model.id} ${name} 下端`).toBeLessThanOrEqual(0.005);
        expect(Math.abs(got[1] - span.hi), `${model.id} ${name} 上端`).toBeLessThanOrEqual(0.005);
        const pieces = shells
          .filter((shell) => shell.name === name && shell.opacityRole === 'volume')
          .map((shell) => {
            let lo = Infinity;
            let hi = -Infinity;
            for (const ring of shell.rings) for (const point of ring) {
              lo = Math.min(lo, point[2]);
              hi = Math.max(hi, point[2]);
            }
            return [lo, hi];
          })
          .sort((a, b) => a[0] - b[0]);
        for (let i = 1; i < pieces.length; i += 1) {
          expect(pieces[i][0] - pieces[i - 1][1], `${model.id} ${name} 空隙`).toBeLessThanOrEqual(0.005);
        }
      }
    }
  }, 60000);

  it('预设截面离开内部结点成分', () => {
    const knotsOf = (model) => {
      const pts = [];
      const push = (w) => {
        if (!w || Math.min(w[0], w[1], w[2]) < 0.02) return;
        if (pts.some((p) => Math.hypot(p[0] - w[0], p[1] - w[1], p[2] - w[2]) < 1e-4)) return;
        pts.push(w);
      };
      for (const row of horizontal(model, 0)) {
        if (row.kind === '四相平面') continue;
        for (const vertex of row.polygon) push(vertex);
      }
      for (const point of featureMarks(model).points) push(point.w);
      return pts;
    };
    const hits = [];
    for (const model of MODELS) {
      for (const w of knotsOf(model)) {
        for (const [label, cut] of PRESETS) {
          const d = distToSection(w, cut[0], cut[1]);
          if (d < 0.015) hits.push(`${model.id} ${label} ${w.map((v) => v.toFixed(3)).join('/')} d=${d.toFixed(4)}`);
        }
      }
    }
    expect(hits, hits.slice(0, 8).join('; ')).toEqual([]);
  });

  it('冷却阶段等于相界交点上的序列', () => {
    const nameAt = (model, w, t) => {
      const row = horizontal(model, t).find((item) => interior(w, item.polygon));
      return row ? row.name : null;
    };
    const exact = (model, w) => {
      const knots = new Set([0, 1]);
      if (model.te != null) knots.add(model.te);
      const feat = featureMarks(model);
      knots.add(feat.A);
      knots.add(feat.B);
      knots.add(feat.C);
      knots.add(feat.special);
      for (const point of feat.points) knots.add(point.t);
      for (const region of model.regions) {
        knots.add(region.range[0]);
        knots.add(region.range[1]);
      }
      // 0.005 只把相界括进区间。同名结点之间的夹层（路径离开后又回来）也有样品。
      // 阶段本身仍由下面的交点二分确定，不把网格点当成相界。
      for (let i = 0; i <= 200; i += 1) knots.add(i / 200);
      const temps = [...knots].filter((t) => t != null).sort((a, b) => b - a);
      const samples = temps.map((t) => ({ t, name: nameAt(model, w, t) })).filter((row) => row.name);
      const found = [];
      const stack = [];
      for (let i = 1; i < samples.length; i += 1) stack.push([samples[i - 1], samples[i]]);
      let guard = 0;
      while (stack.length && guard < 64) {
        const [hi, lo] = stack.pop();
        if (!(hi.t > lo.t + 1e-6) || hi.name === lo.name) continue;
        if (hi.name.includes('→') && lo.name.includes('→')) continue;
        let left = lo.t;
        let right = hi.t;
        let midName = null;
        for (let k = 0; k < 24; k += 1) {
          const mid = (left + right) / 2;
          const strict = horizontal(model, mid).find((item) => interior(w, item.polygon));
          const name = strict ? strict.name : null;
          if (name && name !== hi.name && name !== lo.name) {
            midName = name;
            break;
          }
          if (name === hi.name) right = mid;
          else left = mid;
        }
        if (!midName) continue;
        guard += 1;
        const edge = (insideT, outsideT) => {
          let inn = insideT;
          let out = outsideT;
          for (let k = 0; k < 16; k += 1) {
            const mid = (inn + out) / 2;
            const strict = horizontal(model, mid).find((item) => interior(w, item.polygon));
            if (strict && strict.name === midName) inn = mid;
            else out = mid;
          }
          return inn;
        };
        const hotT = edge((left + right) / 2, hi.t);
        const coldT = edge((left + right) / 2, lo.t);
        const hot = { t: hotT, name: midName };
        const cold = { t: coldT, name: midName };
        found.push(hot);
        if (hotT - coldT > 1e-9) found.push(cold);
        stack.push([hi, hot], [cold, lo]);
      }
      const points = samples.concat(found).sort((a, b) => b.t - a.t);
      const names = [];
      for (const row of points) {
        if (row.name.includes('→')) continue;
        if (names[names.length - 1] !== row.name) names.push(row.name);
      }
      return names;
    };
    const bad = [];
    for (const model of MODELS) {
      for (let i = 1; i < 12; i += 1) {
        for (let j = 1; j < 12 - i; j += 1) {
          const w = [i / 12, j / 12, (12 - i - j) / 12];
          const got = coolStages(model, w).map((row) => row.name).filter((name) => !name.includes('→'));
          const want = exact(model, w);
          if (got.join('|') !== want.join('|')) {
            bad.push(`${model.id} ${w.map((v) => v.toFixed(2)).join('/')} got ${got.join('>')} want ${want.join('>')}`);
          }
        }
      }
    }
    expect(bad, bad.slice(0, 4).join('; ')).toEqual([]);
  }, 60000);

  it('冷却阶段写到室温', () => {
    // K13。T=0 落在相界上时没有下侧样本。上侧名字就是末段，要收到 0。
    const grid = [];
    for (let i = 0; i <= 50; i += 1) {
      for (let j = 0; j <= 50 - i; j += 1) grid.push([i / 50, j / 50, (50 - i - j) / 50]);
    }
    const stopped = [];
    for (const model of MODELS) {
      for (const w of grid) {
        const last = coolStages(model, w).at(-1);
        if (last.t1 !== 0 && stopped.length < 6) {
          stopped.push(`${model.id} ${w.map((v) => v.toFixed(2)).join('/')} ${last.name}→${last.t1.toFixed(2)}`);
        }
      }
    }
    expect(stopped, stopped.join('; ')).toEqual([]);
  }, 180000);

  it('立体图例名字等于实际画出的相体积', () => {
    for (const model of MODELS) {
      const shells = phaseVolumes(model);
      const drawn = new Set();
      for (const shell of shells) {
        if (shell.opacityRole === 'volume' || shell.opacityRole === 'liquidus' || shell.opacityRole === 'plane') {
          drawn.add(shell.name);
        }
      }
      const legend = legendNamesFor(shells);
      expect(new Set(legend), model.id).toEqual(drawn);
      expect(legend, model.id).not.toContain('L');
      expect(legend.length, model.id).toBe(drawn.size);
    }
    const widest = Math.max(...MODELS.map((model) => legendNamesFor(phaseVolumes(model)).length));
    expect(widest).toBeGreaterThan(9);
  });

  it('四相平面的侧栏温度是 te，图例名字保留反应箭头', () => {
    // V4。平面不是体积壳，旧的跨度只统计 volume，侧栏落到「归一化温度」。
    // 图例标题把反应式拆成 L + α + β + γ，箭头没了。五个模型里匀晶加两共晶没有四相平面。
    for (const model of MODELS) {
      const shells = phaseVolumes(model);
      const plane = shells.find((shell) => shell.opacityRole === 'plane');
      if (!model.reaction) {
        expect(plane, model.id).toBeUndefined();
        continue;
      }
      expect(plane.name, model.id).toBe(model.reaction);
      expect(plane.name.includes('→'), model.id).toBe(true);
      const span = volumeTemperatureSpan(shells, plane.name);
      expect(span, model.id).toEqual([model.te, model.te]);
      expect(formatVolumeTemperature(span), model.id).toBe(model.te.toFixed(2));
      expect(legendNamesFor(shells), model.id).toContain(model.reaction);
      expect(legendTitle(plane.name), model.id).toBe(model.reaction);
    }
    // 图例和截面、反应式用同一套写法：不加空格。旧的「L + α」和反应式「L→α+β+γ」两侧不一致。
    expect(legendTitle('L+α')).toBe('L+α');
  });

  it('三元相名按 L、α、β、γ 排列，加号和箭头两侧都不加空格', () => {
    // V11。insoluble / limited 的 CA 边曾写成 L+γ+α、γ+α。图例又把两相、三相拆成带空格的字。
    const rank = { L: 0, α: 1, β: 2, γ: 3 };
    const bad = [];
    const check = (where, raw) => {
      const text = String(raw);
      if (/\s/.test(text)) bad.push(`${where} 有空格「${text}」`);
      for (const side of text.split('→')) {
        const parts = side.split('+').filter(Boolean);
        if (!parts.length || parts.some((part) => rank[part] == null)) continue;
        const sorted = parts.slice().sort((a, b) => rank[a] - rank[b]).join('+');
        if (parts.join('+') !== sorted) bad.push(`${where} 顺序「${text}」`);
      }
    };
    for (const model of MODELS) {
      for (const region of model.regions) check(`${model.id} 区录 ${region.id}`, region.name);
      for (const line of model.lines || []) {
        if (line.reaction) check(`${model.id} 箭头 ${line.id}`, line.reaction);
      }
      const temps = new Set([0, 0.2, 0.5, 0.8, 1, ...(model.buttons || [])]);
      if (model.te != null) temps.add(model.te);
      for (const T of temps) {
        for (const row of horizontal(model, T)) {
          check(`${model.id} T=${T}`, row.name);
          if (row.label && row.label !== row.name) check(`${model.id} T=${T} 标注`, row.label);
        }
      }
      for (const [label, cut] of CUTS) {
        for (const line of verticalSection(model, ...cut).lines) check(`${model.id} ${label} 线`, line.name);
      }
    }
    expect(bad, bad.slice(0, 10).join('; ')).toEqual([]);
    expect(legendTitle('L + γ + α')).toBe('L+α+γ');
    expect(legendTitle('L→γ+α')).toBe('L→α+γ');
  }, 90000);

  function shootCamera() {
    const stageW = 944;
    const stageH = 692;
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -8, 40);
    camera.up.set(0, 0, 1);
    const [tx, ty] = toXY([1 / 3, 1 / 3, 1 / 3]);
    const look = new THREE.Vector3(tx, ty, 0.5);
    camera.position.copy(look.clone().add(new THREE.Vector3(0.7 / 2.44, -7 / 2.44, (4.5 - 1.16) / 2.35)));
    camera.lookAt(look);
    camera.updateMatrixWorld(true);
    const aspect = stageW / stageH;
    const inv = camera.matrixWorldInverse;
    const tri = Math.sqrt(3) / 2;
    const anchors = [
      [-0.3, tri + 0.1, 0], [-0.3, tri, 1.14], [1.2, tri + 0.1, 0], [1.2, tri, 1.1],
      [0.5, SPACE_BOTTOM_ANCHOR, 0], [0, tri, 1.1], [1, tri, 1.1], [0.5, 0, 0],
    ];
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    const v = new THREE.Vector3();
    for (const p of anchors) {
      v.set(p[0], p[1], p[2]).applyMatrix4(inv);
      minX = Math.min(minX, v.x);
      maxX = Math.max(maxX, v.x);
      minY = Math.min(minY, v.y);
      maxY = Math.max(maxY, v.y);
    }
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const pad = 1.08;
    let halfH = ((maxY - minY) / 2) * pad;
    let halfW = ((maxX - minX) / 2) * pad;
    if (halfW / halfH < aspect) halfW = halfH * aspect;
    else halfH = halfW / aspect;
    camera.left = cx - halfW;
    camera.right = cx + halfW;
    camera.top = cy + halfH;
    camera.bottom = cy - halfH;
    camera.updateProjectionMatrix();
    const perPx = (camera.top - camera.bottom) / stageH;
    const screen = (x, y, z) => {
      const point = new THREE.Vector3(x, y, z).project(camera);
      return { x: (point.x * 0.5 + 0.5) * stageW, y: (-point.y * 0.5 + 0.5) * stageH };
    };
    return { stageW, stageH, perPx, screen };
  }

  it('顶点 C 落在底部图例上方', () => {
    // V9。1280×800 下舞台 944×692。图例底边 8px、两行 12px 字、行距 8px。
    const { perPx, screen, stageH } = shootCamera();
    const center = screen(0.5, -0.12, 0.02);
    const hh = (0.24 / 2.44) / 2 / perPx;
    const legendTop = stageH - (8 + 14.4 + 8 + 14.4);
    expect(center.y + hh).toBeLessThan(legendTop - 8);
  });

  it('四相平面的名字不压顶点和连线', () => {
    // V11。字心若停在重心，包共晶的 β 点和两条对角线会穿过「α」和「β」之间。
    const { perPx, screen } = shootCamera();
    for (const model of MODELS) {
      if (model.te == null) continue;
      const plane = horizontal(model, model.te).find((row) => row.kind === '四相平面');
      if (!plane) continue;
      const poly = plane.polygon;
      let sx = 0;
      let sy = 0;
      for (const point of poly) {
        const [x, y] = toXY(point);
        sx += x;
        sy += y;
      }
      sx /= poly.length;
      sy /= poly.length;
      const text = plane.label || plane.name;
      const hw = ((0.18 / 2.44) * captionPixelWidth(text) / 90) / 2 / perPx;
      const hh = (0.18 / 2.44) / 2 / perPx;
      const segments = [];
      const push = (i, j) => {
        const [x1, y1] = toXY(poly[i]);
        const [x2, y2] = toXY(poly[j]);
        segments.push([screen(x1, y1, model.te), screen(x2, y2, model.te)]);
      };
      for (let i = 0; i < poly.length; i += 1) push(i, (i + 1) % poly.length);
      if (poly.length === 4) {
        push(0, 2);
        push(1, 3);
      }
      const dots = (featureMarks(model)?.points || []).map((point) => {
        const [x, y] = toXY(point.w);
        return screen(x, y, point.t);
      });
      const site = pickClearSite(labelSites(), (item) => {
        const center = screen(sx + item.dx, sy + item.dy, model.te + 0.05);
        const box = { x0: center.x - hw, y0: center.y - hh, x1: center.x + hw, y1: center.y + hh };
        if (segments.some(([a, b]) => segmentHitsBox(a, b, box))) return true;
        return dots.some((dot) => dot.x >= box.x0 && dot.x <= box.x1 && dot.y >= box.y0 && dot.y <= box.y1);
      });
      expect(site, model.id).toBeTruthy();
      const center = screen(sx + site.dx, sy + site.dy, model.te + 0.05);
      const box = { x0: center.x - hw, y0: center.y - hh, x1: center.x + hw, y1: center.y + hh };
      for (const [a, b] of segments) expect(segmentHitsBox(a, b, box), model.id).toBe(false);
    }
  });

  it('互不溶和有限互溶的 A–B 液相线在弦的高温一侧', () => {
    // 弓高 0.17 来自原站，不是课本数。见 knowledge-audit-1019.md 第三节「k≈0.17」行。正号是比弦更热。
    const edgeLiquidusT = (model, w) => {
      let lo = 0;
      let hi = 1;
      for (let i = 0; i < 24; i += 1) {
        const mid = (lo + hi) / 2;
        const hit = regionAt(model, w, mid);
        if (hit && hit.name === 'L') hi = mid;
        else lo = mid;
      }
      return (lo + hi) / 2;
    };
    const onAb = (fromA, s) => (fromA ? [1 - s, s, 0] : [s, 1 - s, 0]);
    for (const id of ['insoluble', 'limited']) {
      const model = modelById(id);
      const spec = temperatureSpec(id);
      const edge = spec.edges.ab;
      const branches = [
        { fromA: true, Tm: spec.A, sE: edge.e[1], name: 'A' },
        { fromA: false, Tm: spec.B, sE: edge.e[0], name: 'B' },
      ];
      for (const branch of branches) {
        const { fromA, Tm, sE, name } = branch;
        const atE = edgeLiquidusT(model, onAb(fromA, sE));
        expect(Math.abs(atE - edge.t), `${id} ${name} 共晶端`).toBeLessThan(0.003);
        const near = edgeLiquidusT(model, onAb(fromA, 0.012));
        expect(near, `${id} ${name} 熔点端`).toBeGreaterThan(Tm - 0.04);
        expect(near, `${id} ${name} 熔点端`).toBeLessThanOrEqual(Tm + 1e-6);
        let prev = Tm + 0.01;
        for (const u of [0.15, 0.35, 0.55, 0.75, 0.95]) {
          const T = edgeLiquidusT(model, onAb(fromA, u * sE));
          expect(T, `${id} ${name} u=${u}`).toBeLessThan(prev - 1e-3);
          prev = T;
        }
        expect(prev, `${id} ${name} 收到共晶以上`).toBeGreaterThan(edge.t);
        const mid = edgeLiquidusT(model, onAb(fromA, 0.5 * sE));
        const chord = (Tm + edge.t) / 2;
        const k = (mid - chord) / (Tm - edge.t);
        expect(mid, `${id} ${name} 中点在弦上`).toBeGreaterThan(chord);
        expect(k, `${id} ${name} 弓高`).toBeCloseTo(0.17, 2);
      }
    }
  });

  it('温度规格改一处，特征点和体积结点一起变', () => {
    const spec = temperatureSpec('insoluble');
    const model = MODELS.find((item) => item.id === 'insoluble');
    const savedTe = spec.te;
    const savedEdge = spec.edges.ab.t;
    const limited = temperatureSpec('limited');
    const savedTop = limited.top;
    try {
      spec.te = savedTe + 0.013;
      spec.edges.ab.t = savedEdge + 0.017;
      const marks = featureMarks(model);
      expect(marks.special).toBeCloseTo(spec.te, 6);
      expect(marks.points.find((point) => point.text === 'E').t).toBeCloseTo(spec.te, 6);
      expect(marks.points.find((point) => point.text === 'e₁').t).toBeCloseTo(spec.edges.ab.t, 6);
      const knots = volumeSampleKnots(model);
      expect(knots.some((t) => Math.abs(t - spec.te) < 1e-9)).toBe(true);
      expect(knots.some((t) => Math.abs(t - spec.edges.ab.t) < 1e-9)).toBe(true);
      limited.top = savedTop + 0.011;
      const limKnots = volumeSampleKnots(MODELS.find((item) => item.id === 'limited'));
      expect(limKnots.some((t) => Math.abs(t - limited.top) < 1e-9)).toBe(true);
    } finally {
      spec.te = savedTe;
      spec.edges.ab.t = savedEdge;
      limited.top = savedTop;
    }
  });

  it('垂直截面标注锚点在自己的相区里，文字框不压相界', () => {
    const px = (s, t) => [s * 460, (1 - t) * 500];
    const cross = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
    const segHit = (a, b, box) => {
      const inside = (p) => p[0] >= box.x0 && p[0] <= box.x1 && p[1] >= box.y0 && p[1] <= box.y1;
      if (inside(a) || inside(b)) return true;
      const edges = [
        [[box.x0, box.y0], [box.x1, box.y0]],
        [[box.x1, box.y0], [box.x1, box.y1]],
        [[box.x1, box.y1], [box.x0, box.y1]],
        [[box.x0, box.y1], [box.x0, box.y0]],
      ];
      return edges.some(([c, d]) => {
        const d1 = cross(a, b, c);
        const d2 = cross(a, b, d);
        const d3 = cross(c, d, a);
        const d4 = cross(c, d, b);
        return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
      });
    };
    const bandsOf = (model, p1, p2) => {
      const ts = verticalSection(model, p1, p2).ts;
      let open = [];
      const done = [];
      for (const t of ts) {
        const ivs = [];
        let s0 = 0;
        let cur = null;
        for (let i = 0; i <= 120; i += 1) {
          const s = i / 120;
          const w = p1.map((v, k) => v * (1 - s) + p2[k] * s);
          const hit = regionAt(model, w, t);
          const name = hit ? hit.name : '无';
          if (cur == null) cur = name;
          if (name !== cur) {
            ivs.push({ s0, s1: s, name: cur });
            s0 = s;
            cur = name;
          }
        }
        ivs.push({ s0, s1: 1, name: cur });
        const used = new Set();
        const next = [];
        for (const iv of ivs) {
          if (!iv.name || iv.name === '无' || iv.name.includes('→') || iv.s1 - iv.s0 < 0.008) continue;
          let host = null;
          for (const band of open) {
            if (used.has(band) || band.name !== iv.name) continue;
            const prev = band.chords[band.chords.length - 1];
            if (Math.min(prev.s1, iv.s1) - Math.max(prev.s0, iv.s0) <= 0) continue;
            host = band;
            break;
          }
          if (!host) host = { name: iv.name, chords: [] };
          used.add(host);
          host.chords.push({ t, s0: iv.s0, s1: iv.s1 });
          next.push(host);
        }
        for (const band of open) if (!used.has(band)) done.push(band);
        open = next;
      }
      done.push(...open);
      return done.filter((band) => {
        const width = Math.max(...band.chords.map((chord) => chord.s1 - chord.s0));
        const span = band.chords[band.chords.length - 1].t - band.chords[0].t;
        return width >= 0.02 || (span >= 0.025 && width >= 0.012);
      });
    };
    const bad = [];
    for (const model of MODELS) {
      for (const [label, cut] of PRESETS) {
        const section = verticalSection(model, ...cut);
        const labels = sectionLabels(model, ...cut);
        const pool = [];
        for (const item of labels) {
          const box = sectionLabelBox(item.text, item.at[0], item.at[1], item.scale || 1);
          for (const line of section.lines) {
            for (let i = 1; i < line.pts.length; i += 1) {
              if (!segHit(px(line.pts[i - 1][0], line.pts[i - 1][1]), px(line.pts[i][0], line.pts[i][1]), box)) continue;
              bad.push(`${model.id} ${label} ${item.text} 压 ${line.name}`);
              break;
            }
          }
          const w = cut[0].map((v, k) => v * (1 - item.anchor[0]) + cut[1][k] * item.anchor[0]);
          const face = [0, 1, 2].some((k) => cut[0][k] < 1e-6 && cut[1][k] < 1e-6);
          if (item.name.includes('→')) {
            const plane = horizontal(model, model.te).find((row) => row.kind === '四相平面');
            const onPlane = plane && (interior(w, plane.polygon) || (face && contains(w, plane.polygon)));
            if (!onPlane || Math.abs(item.anchor[1] - model.te) > 1e-3) {
              bad.push(`${model.id} ${label} te 锚点不在四相平面`);
            }
          } else {
            const row = horizontal(model, item.anchor[1]).find((poly) => poly.name === item.name && interior(w, poly.polygon));
            const named = regionAt(model, w, item.anchor[1]);
            if (!row && !(face && named && named.name === item.name)) {
              bad.push(`${model.id} ${label} ${item.name} 锚点不在本区`);
            }
            pool.push(item);
          }
        }
        for (const band of bandsOf(model, ...cut)) {
          const idx = pool.findIndex((item) => item.name === band.name && band.chords.some((chord) => (
            Math.abs(chord.t - item.anchor[1]) <= 0.012
            && item.anchor[0] >= chord.s0 - 0.012
            && item.anchor[0] <= chord.s1 + 0.012
          )));
          if (idx < 0) {
            const width = Math.max(...band.chords.map((chord) => chord.s1 - chord.s0));
            const span = band.chords[band.chords.length - 1].t - band.chords[0].t;
            const need = (glyphWidth(band.name) + 8) / 460;
            // 放不进字框的碎块不要求单独一条标注。近处已有同名字时也不再写一次。0.012 的锚点窗没放宽。
            if (width < need || span < 0.05) continue;
            const wide = band.chords.reduce((best, chord) => (chord.s1 - chord.s0 > best.s1 - best.s0 ? chord : best));
            const near = labels.some((item) => item.name === band.name && Math.hypot(
              (item.at[0] - (wide.s0 + wide.s1) / 2) * 460,
              (item.at[1] - wide.t) * 500,
            ) <= 0.35 * 460);
            if (near) continue;
            if (!boxSitsInBand(model, cut, band)) continue;
            bad.push(`${model.id} ${label} 缺 ${band.name}`);
          } else pool.splice(idx, 1);
        }
      }
    }
    expect(bad, bad.slice(0, 8).join('; ')).toEqual([]);
  }, 90000);

  it('立体切面交线等于垂直截面相界', () => {
    for (const model of MODELS) {
      for (const [, cut] of PRESETS) {
        const flat = verticalSection(model, ...cut);
        const space = verticalPlaneLines(model, ...cut);
        expect(space.length).toBe(flat.lines.length);
        space.forEach((line, index) => {
          const src = flat.lines[index];
          expect(line.name).toBe(src.name);
          expect(line.pts.length).toBe(src.pts.length);
          line.pts.forEach((point, k) => {
            const [s, T] = src.pts[k];
            const w = cut[0].map((value, axis) => value * (1 - s) + cut[1][axis] * s);
            const [x, y] = toXY(w);
            expect(point[2]).toBeCloseTo(T, 6);
            expect(point[0]).toBeCloseTo(x, 6);
            expect(point[1]).toBeCloseTo(y, 6);
          });
        });
      }
    }
  });

  it('冷端三相界没有人为折角', () => {
    const names = new Set(['α+β+γ', 'α+β', 'α+γ', 'β+γ', 'γ+α']);
    const bad = [];
    for (const model of MODELS) {
      for (const [label, cut] of PRESETS) {
        for (const line of verticalSection(model, ...cut).lines) {
          if (!names.has(line.name)) continue;
          const turn = coldTurn(line.pts, model, cut[0], cut[1]);
          if (turn > 12) bad.push(`${model.id} ${label} ${line.name} ${turn.toFixed(1)}°`);
        }
      }
    }
    expect(bad, bad.slice(0, 8).join('; ')).toEqual([]);
  }, 60000);

  function cutS(p1, p2, a, b) {
    const A = toXY(p1);
    const B = toXY(p2);
    const C = toXY(a);
    const D = toXY(b);
    const rx = B[0] - A[0];
    const ry = B[1] - A[1];
    const sx = D[0] - C[0];
    const sy = D[1] - C[1];
    const den = rx * sy - ry * sx;
    if (Math.abs(den) < 1e-14) return null;
    const qx = C[0] - A[0];
    const qy = C[1] - A[1];
    const s = (qx * sy - qy * sx) / den;
    const u = (qx * ry - qy * rx) / den;
    if (s < -1e-6 || s > 1 + 1e-6 || u < -1e-6 || u > 1 + 1e-6) return null;
    return Math.min(1, Math.max(0, s));
  }

  it('截面相邻相区相数差 1', () => {
    const bad = [];
    for (const model of MODELS) {
      const avoid = knotTemps(model);
      for (const [label, cut] of PRESETS) {
        for (const T of [0.05, 0.1, 0.22, 0.33, 0.5, 0.67, 0.83]) {
          if (avoid.some((knot) => Math.abs(knot - T) < 0.008)) continue;
          const cuts = [0, 1];
          for (const row of horizontal(model, T)) {
            if (row.kind === '四相平面') continue;
            const poly = row.polygon;
            for (let i = 0; i < poly.length; i += 1) {
              const s = cutS(cut[0], cut[1], poly[i], poly[(i + 1) % poly.length]);
              if (s != null) cuts.push(s);
            }
          }
          cuts.sort((a, b) => a - b);
          const uniq = [];
          for (const s of cuts) {
            if (!uniq.length || s - uniq[uniq.length - 1] > 1e-4) uniq.push(s);
          }
          let prev = null;
          for (let i = 1; i < uniq.length; i += 1) {
            if (uniq[i] - uniq[i - 1] < 1e-3) continue;
            const s = (uniq[i] + uniq[i - 1]) / 2;
            const w = cut[0].map((v, k) => v * (1 - s) + cut[1][k] * s);
            const name = regionAt(model, w, T)?.name || '无';
            if (name === '无' || name.includes('→')) continue;
            const boundary = cut[0].map((v, k) => v * (1 - uniq[i - 1]) + cut[1][k] * uniq[i - 1]);
            let pointContact = false;
            for (const row of horizontal(model, T)) {
              for (const vertex of row.polygon) {
                if (Math.hypot(vertex[0] - boundary[0], vertex[1] - boundary[1], vertex[2] - boundary[2]) < 0.012) {
                  pointContact = true;
                }
              }
            }
            const diff = Math.abs(phaseCount(name) - phaseCount(prev));
            const allowed = pointContact ? 2 : 1;
            if (prev && prev !== name && diff !== allowed && !(pointContact && diff === 1)) {
              bad.push(`${model.id} ${label} T=${T} ${prev}/${name}`);
            }
            prev = name;
          }
        }
      }
    }
    expect(bad, bad.slice(0, 8).join('; ')).toEqual([]);
  }, 60000);

  it('垂直截面引线字落在本区或空白，线不穿字也不穿四相线和液相线', () => {
    // 827 第六次复验点名的落点都在五模型 × 五截面这条循环里：
    // peri A=20% 的 L+β+γ / L+α+β 上下颠倒，te 引线穿 L+α+β；
    // limited A=20% 的 L+α+β、L+β+γ、L+γ+α 落在 α+β+γ；
    // limited B=10% 的 L+β+γ 落在 te 下方；
    // quasi A=20% 的 L+α 落在液相里；
    // quasi B=10% 与 peri B=10% 的 L+α 引线穿 L+α+γ。
    const watched = [
      ['limited', 'A=20%', 'L+α+β'],
      ['limited', 'A=20%', 'L+β+γ'],
      ['limited', 'A=20%', 'L+α+γ'],
      ['limited', 'B=10%', 'L+β+γ'],
    ];
    const seen = new Set();
    const px = (s, t) => [s * 460, (1 - t) * 500];
    const cross = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
    const segCross = (a, b, c, d) => {
      const d1 = cross(a, b, c);
      const d2 = cross(a, b, d);
      const d3 = cross(c, d, a);
      const d4 = cross(c, d, b);
      return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
    };
    const centerName = (model, cut, s, t) => {
      if (s < 0 || s > 1 || t < 0 || t > 1) return null;
      const w = cut[0].map((v, k) => v * (1 - s) + cut[1][k] * s);
      const hit = regionAt(model, w, t);
      return hit ? hit.name : null;
    };
    const bad = [];
    for (const model of MODELS) {
      for (const [label, cut] of PRESETS) {
        const section = verticalSection(model, ...cut);
        const labels = sectionLabels(model, ...cut);
        const boxes = labels.map((item) => ({ item, box: sectionLabelBox(item.text, item.at[0], item.at[1], item.scale || 1) }));
        for (const { item, box } of boxes) {
          const key = `${model.id}|${label}|${item.name}`;
          if (watched.some(([id, cutName, name]) => id === model.id && cutName === label && name === item.name)) seen.add(key);
          const got = centerName(model, cut, item.at[0], item.at[1]);
          if (item.name.includes('→')) {
            // 反应式不是相区名。字写在四相线旁边的绘图区内，锚点仍在线上。
            if (item.at[0] < 0 || item.at[0] > 1 || item.at[1] < 0 || item.at[1] > 1) {
              bad.push(`${model.id} ${label} ${item.text} 跑出绘图区`);
            }
          } else if (got == null) {
            const anchorName = centerName(model, cut, item.anchor[0], item.anchor[1]);
            if (anchorName !== item.name) bad.push(`${model.id} ${label} ${item.text} 空白但锚点在 ${anchorName}`);
          } else if (got !== item.name) {
            if (!item.leader) bad.push(`${model.id} ${label} ${item.text} 字心在 ${got}`);
            else {
              const anchorName = centerName(model, cut, item.anchor[0], item.anchor[1]);
              if (anchorName !== item.name) bad.push(`${model.id} ${label} ${item.text} 锚点在 ${anchorName}`);
            }
          }
          if (!item.leader) continue;
          if (!item.tip) {
            bad.push(`${model.id} ${label} ${item.text} 缺引线终点`);
            continue;
          }
          const tip = px(item.tip[0], item.tip[1]);
          const anchor = px(item.anchor[0], item.anchor[1]);
          const deep = tip[0] > box.x0 + 0.8 && tip[0] < box.x1 - 0.8 && tip[1] > box.y0 + 0.8 && tip[1] < box.y1 - 0.8;
          if (deep) bad.push(`${model.id} ${label} ${item.text} 引线终点在字框内`);
          const edge = Math.min(Math.abs(tip[0] - box.x0), Math.abs(tip[0] - box.x1), Math.abs(tip[1] - box.y0), Math.abs(tip[1] - box.y1));
          const onBox = tip[0] >= box.x0 - 1.2 && tip[0] <= box.x1 + 1.2 && tip[1] >= box.y0 - 1.2 && tip[1] <= box.y1 + 1.2;
          if (!onBox || edge > 1.2) bad.push(`${model.id} ${label} ${item.text} 引线终点不在字框边缘`);
          const anchorIn = anchor[0] > box.x0 + 0.8 && anchor[0] < box.x1 - 0.8 && anchor[1] > box.y0 + 0.8 && anchor[1] < box.y1 - 0.8;
          if (anchorIn) bad.push(`${model.id} ${label} ${item.text} 锚点在字框内`);
          for (const other of boxes) {
            if (other.item === item) continue;
            const ob = other.box;
            const corners = [[[ob.x0, ob.y0], [ob.x1, ob.y0]], [[ob.x1, ob.y0], [ob.x1, ob.y1]], [[ob.x1, ob.y1], [ob.x0, ob.y1]], [[ob.x0, ob.y1], [ob.x0, ob.y0]]];
            const through = corners.some(([c, d]) => segCross(anchor, tip, c, d));
            if (through) bad.push(`${model.id} ${label} ${item.text} 引线穿过 ${other.item.text}`);
          }
          const hitsBarrier = (from, to) => section.lines.some((line) => {
            const role = sectionLineStyle(line.name, line.pts, 'light').role;
            if (role !== 'four') return false;
            for (let i = 1; i < line.pts.length; i += 1) {
              const a = px(line.pts[i - 1][0], line.pts[i - 1][1]);
              const b = px(line.pts[i][0], line.pts[i][1]);
              if (segCross(from, to, a, b)) return true;
            }
            return false;
          });
          if (!hitsBarrier(anchor, tip)) continue;
          // 16c。短引线可以穿过一条普通相界，包括液相线。穿过四相线仍然不行。
          if (got != null) {
            bad.push(`${model.id} ${label} ${item.text} 本区引线穿过四相线`);
            continue;
          }
          const halfW = (box.x1 - box.x0) / 2;
          const halfH = (box.y1 - box.y0) / 2;
          const gutter = [];
          for (const dy of [0, 28, -28, 56, -56, 90, -90]) gutter.push([-halfW - 8, anchor[1] + dy]);
          for (const dx of [-80, 0, 80]) gutter.push([anchor[0] + dx, -halfH - 6]);
          const escape = gutter.some(([gx, gy]) => {
            const gbox = { x0: gx - halfW, y0: gy - halfH, x1: gx + halfW, y1: gy + halfH };
            const clear = gbox.x1 < 2 || gbox.x0 > 458 || gbox.y1 < 2 || gbox.y0 > 498;
            // 字框要落在 svg 里。左边距只有大约 64px，宽字挤出去不算可用候选。
            if (!clear || gbox.x0 < -60 || gbox.y0 < -46 || gbox.x1 > 472) return false;
            if (boxes.some((other) => other.item !== item && gbox.x0 < other.box.x1 && gbox.x1 > other.box.x0 && gbox.y0 < other.box.y1 && gbox.y1 > other.box.y0)) return false;
            return !hitsBarrier(anchor, [gx, gy]);
          });
          if (escape) bad.push(`${model.id} ${label} ${item.text} 有不穿线的空白却穿过了四相线`);
        }
      }
    }
    for (const [id, cutName, name] of watched) {
      if (seen.has(`${id}|${cutName}|${name}`)) continue;
      // 放不进字框的碎块可以不出现。放得下的由「字留在绘图区内」要求写出来。
    }
    expect(bad, bad.slice(0, 12).join('; ')).toEqual([]);
  }, 90000);

  it('垂直截面和等温截面的字留在绘图区内', () => {
    // 16b。字框留在 460×500 的绘图区里，距边 2px。引线不超过宽度的 15%。
    // 同名只写一次，除非两块都能在区内写字并且相距超过宽度的 35%。
    const W = 460;
    const H = 500;
    const PAD = 2;
    const LEADER_MAX = 0.15 * W;
    const FAR = 0.35 * W;
    const px = (s, t) => [s * W, (1 - t) * H];
    const cross = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
    const segCross = (a, b, c, d) => {
      const d1 = cross(a, b, c);
      const d2 = cross(a, b, d);
      const d3 = cross(c, d, a);
      const d4 = cross(c, d, b);
      return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
    };
    const segHit = (a, b, box) => {
      const inside = (p) => p[0] >= box.x0 && p[0] <= box.x1 && p[1] >= box.y0 && p[1] <= box.y1;
      if (inside(a) || inside(b)) return true;
      const edges = [
        [[box.x0, box.y0], [box.x1, box.y0]],
        [[box.x1, box.y0], [box.x1, box.y1]],
        [[box.x1, box.y1], [box.x0, box.y1]],
        [[box.x0, box.y1], [box.x0, box.y0]],
      ];
      return edges.some(([c, d]) => segCross(a, b, c, d));
    };
    const hitsLine = (box, lines) => lines.some((line) => {
      for (let i = 1; i < line.pts.length; i += 1) {
        if (segHit(px(line.pts[i - 1][0], line.pts[i - 1][1]), px(line.pts[i][0], line.pts[i][1]), box)) return true;
      }
      return false;
    });
    const overlap = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
    const furniture = [];
    for (const frac of [0, 0.2, 0.4, 0.6, 0.8, 1]) {
      const baseline = (1 - frac) * H + 4;
      furniture.push({ name: `T=${frac.toFixed(1)}`, x0: -6 - 19.2, y0: baseline - 9, x1: -6, y1: baseline + 3 });
    }
    furniture.push({ name: 'T', x0: -22, y0: -19, x1: -8, y1: -2 });
    furniture.push({ name: 'P1', x0: 0, y0: 509, x1: 24, y1: 526 });
    furniture.push({ name: 'P2', x0: 436, y0: 509, x1: 460, y1: 526 });
    furniture.push({ name: '截面位置', x0: 202, y0: 530, x1: 258, y1: 545 });
    furniture.push({ name: '图例', x0: 472, y0: 0, x1: 640, y1: 640 });
    const crossCount = (anchor, tip, lines) => {
      const a = px(anchor[0], anchor[1]);
      const b = px(tip[0], tip[1]);
      let count = 0;
      for (const line of lines) {
        let hit = false;
        for (let i = 1; i < line.pts.length; i += 1) {
          const c = px(line.pts[i - 1][0], line.pts[i - 1][1]);
          const d = px(line.pts[i][0], line.pts[i][1]);
          if (segCross(a, b, c, d)) {
            hit = true;
            break;
          }
        }
        if (hit) count += 1;
      }
      return count;
    };
    const labelable = (model, p1, p2, lines) => {
      const raw = verticalSection(model, p1, p2).ts;
      const ts = [];
      for (const t of raw) {
        if (!ts.length || t - ts[ts.length - 1] >= 0.012) ts.push(t);
      }
      let open = [];
      const done = [];
      for (const t of ts) {
        const ivs = [];
        let s0 = 0;
        let cur = null;
        for (let i = 0; i <= 80; i += 1) {
          const s = i / 80;
          const w = p1.map((v, k) => v * (1 - s) + p2[k] * s);
          const name = regionAt(model, w, t)?.name || '无';
          if (cur == null) cur = name;
          if (name !== cur || i === 80) {
            const s1 = i === 80 && name === cur ? 1 : s;
            if (cur && cur !== '无' && !cur.includes('→') && s1 - s0 > 1e-4) ivs.push({ s0, s1, name: cur });
            s0 = s;
            cur = name;
          }
        }
        const used = new Set();
        const next = [];
        for (const iv of ivs) {
          let host = null;
          for (const band of open) {
            if (used.has(band) || band.name !== iv.name) continue;
            const prev = band.chords[band.chords.length - 1];
            if (Math.min(prev.s1, iv.s1) - Math.max(prev.s0, iv.s0) <= 0) continue;
            host = band;
            break;
          }
          if (!host) host = { name: iv.name, chords: [] };
          used.add(host);
          host.chords.push({ t, s0: iv.s0, s1: iv.s1 });
          next.push(host);
        }
        for (const band of open) if (!used.has(band)) done.push(band);
        open = next;
      }
      done.push(...open);
      const out = [];
      for (const band of done) {
        const span = band.chords[band.chords.length - 1].t - band.chords[0].t;
        const need = (glyphWidth(band.name) + 8) / W;
        if (span < 0.05) continue;
        const order = [...band.chords].sort((a, b) => (b.s1 - b.s0) - (a.s1 - a.s0)).slice(0, 6);
        let spot = null;
        for (const chord of order) {
          if (chord.s1 - chord.s0 < need) continue;
          for (const u of [0.5, 0.38, 0.62]) {
            const s = chord.s0 + (chord.s1 - chord.s0) * u;
            const box = sectionLabelBox(band.name, s, chord.t);
            const inside = box.x0 >= PAD && box.y0 >= PAD && box.x1 <= W - PAD && box.y1 <= H - PAD;
            const grown = { x0: box.x0 - 3, y0: box.y0 - 3, x1: box.x1 + 3, y1: box.y1 + 3 };
            if (!inside || hitsLine(grown, lines)) continue;
            const w = p1.map((v, k) => v * (1 - s) + p2[k] * s);
            if (regionAt(model, w, chord.t)?.name !== band.name) continue;
            spot = [s, chord.t];
            break;
          }
          if (spot) break;
        }
        if (spot) out.push({ name: band.name, at: spot, band });
      }
      return out;
    };
    const bad = [];
    for (const model of MODELS) {
      for (const [label, cut] of PRESETS) {
        const section = verticalSection(model, ...cut);
        const labels = sectionLabels(model, ...cut);
        const boxes = labels.map((item) => ({ item, box: sectionLabelBox(item.text, item.at[0], item.at[1], item.scale || 1) }));
        const leaders = [];
        for (const { item, box } of boxes) {
          const where = `${model.id} ${label} ${item.text}`;
          const inside = box.x0 >= PAD && box.y0 >= PAD && box.x1 <= W - PAD && box.y1 <= H - PAD;
          if (!inside) bad.push(`${where} 出绘图区`);
          const mark = furniture.find((row) => overlap(box, row));
          if (mark) bad.push(`${where} 压${mark.name}`);
          if (hitsLine(box, section.lines)) bad.push(`${where} 压相界`);
          if (!item.name.includes('→')) {
            if (!item.leader) {
              const w = cut[0].map((v, k) => v * (1 - item.at[0]) + cut[1][k] * item.at[0]);
              const got = regionAt(model, w, item.at[1])?.name;
              if (got !== item.name) bad.push(`${where} 字心在 ${got}`);
            }
            continue;
          }
          if (!item.leader || !item.tip) {
            bad.push(`${where} 缺引线`);
            continue;
          }
          const len = Math.hypot((item.tip[0] - item.anchor[0]) * W, (item.tip[1] - item.anchor[1]) * H);
          if (len > LEADER_MAX) bad.push(`${where} 引线 ${len.toFixed(0)}px`);
          const tip = px(item.tip[0], item.tip[1]);
          const edge = Math.min(Math.abs(tip[0] - box.x0), Math.abs(tip[0] - box.x1), Math.abs(tip[1] - box.y0), Math.abs(tip[1] - box.y1));
          const onBox = tip[0] >= box.x0 - 1.2 && tip[0] <= box.x1 + 1.2 && tip[1] >= box.y0 - 1.2 && tip[1] <= box.y1 + 1.2;
          if (!onBox || edge > 1.2) bad.push(`${where} 引线没停在字框边上`);
          if (crossCount(item.anchor, item.tip, section.lines) > 1) bad.push(`${where} 引线穿过的相界超过 1 条`);
          for (const other of boxes) {
            if (other.item === item) continue;
            const ob = other.box;
            const corners = [[[ob.x0, ob.y0], [ob.x1, ob.y0]], [[ob.x1, ob.y0], [ob.x1, ob.y1]], [[ob.x1, ob.y1], [ob.x0, ob.y1]], [[ob.x0, ob.y1], [ob.x0, ob.y0]]];
            if (corners.some(([c, d]) => segCross(px(item.anchor[0], item.anchor[1]), tip, c, d))) {
              bad.push(`${where} 引线穿过 ${other.item.text}`);
            }
          }
          leaders.push(item);
        }
        for (let i = 0; i < leaders.length; i += 1) {
          for (let j = i + 1; j < leaders.length; j += 1) {
            const a = leaders[i];
            const b = leaders[j];
            if (segCross(px(a.anchor[0], a.anchor[1]), px(a.tip[0], a.tip[1]), px(b.anchor[0], b.anchor[1]), px(b.tip[0], b.tip[1]))) {
              bad.push(`${model.id} ${label} ${a.text} 与 ${b.text} 引线相交`);
            }
          }
        }
        const grouped = new Map();
        for (const item of labels) {
          if (item.name.includes('→')) continue;
          const list = grouped.get(item.name) || [];
          list.push(item);
          grouped.set(item.name, list);
        }
        for (const [name, list] of grouped) {
          for (let i = 0; i < list.length; i += 1) {
            for (let j = i + 1; j < list.length; j += 1) {
              const dist = Math.hypot((list[i].at[0] - list[j].at[0]) * W, (list[i].at[1] - list[j].at[1]) * H);
              if (list[i].leader || list[j].leader || dist <= FAR) {
                bad.push(`${model.id} ${label} ${name} 重复 ${dist.toFixed(0)}px`);
              }
            }
          }
        }
        if (section.lines.some((line) => line.name.includes('→')) && !labels.some((item) => item.name.includes('→'))) {
          bad.push(`${model.id} ${label} 缺四相反应标注`);
        }
        const spots = labelable(model, ...cut, section.lines);
        const clusters = [];
        for (const spot of spots) {
          const host = clusters.find((group) => group.name === spot.name && group.items.some((item) => (
            Math.hypot((item.at[0] - spot.at[0]) * W, (item.at[1] - spot.at[1]) * H) <= FAR
          )));
          if (host) host.items.push(spot);
          else clusters.push({ name: spot.name, items: [spot] });
        }
        for (const group of clusters) {
          const hit = labels.some((item) => item.name === group.name && !item.leader && group.items.some((spot) => (
            Math.hypot((item.at[0] - spot.at[0]) * W, (item.at[1] - spot.at[1]) * H) <= FAR
          )));
          if (!hit) bad.push(`${model.id} ${label} 放得下却没写 ${group.name}`);
        }
      }
      for (const T of [0.2, 0.35, 0.5, 0.65, 0.8]) {
        const drawn = isothermCaptions(model, T, 450);
        for (const spot of drawn) {
          if (spot.leader) {
            if (!contains(spot.anchor, spot.row.polygon)) bad.push(`${model.id} 等温 ${T} ${spot.caption} 锚点不在区内`);
          } else if (!contains(spot.point, spot.row.polygon)) bad.push(`${model.id} 等温 ${T} ${spot.caption} 不在区内`);
        }
        for (let i = 0; i < drawn.length; i += 1) {
          for (let j = i + 1; j < drawn.length; j += 1) {
            const a = drawn[i];
            const b = drawn[j];
            const boxA = { x0: a.x - a.half, x1: a.x + a.half, y0: a.y - (a.halfH || 8), y1: a.y + (a.halfH || 8) };
            const boxB = { x0: b.x - b.half, x1: b.x + b.half, y0: b.y - (b.halfH || 8), y1: b.y + (b.halfH || 8) };
            if (overlap(boxA, boxB)) bad.push(`${model.id} 等温 ${T} ${a.caption} 压 ${b.caption}`);
          }
        }
      }
    }
    expect(bad, bad.slice(0, 12).join('; ')).toEqual([]);
  }, 120000);

  it('垂直截面每个相名至少标注一处，字离开相界和别的字', () => {
    // 16c。每个面积大于 0 的相名至少一处。字框离相界和四相线至少 3px，字与字至少隔 4px。
    // 区内放不下才用短引线。引线不超过绘图区宽度的 15%，锚点在本区，字不跨到 te 另一侧。
    const W = 460;
    const H = 500;
    const PAD = 2;
    const LINE_GAP = 3;
    const TEXT_GAP = 4;
    const LEADER_MAX = 0.15 * W;
    const THIN = 1.5 / W;
    const px = (s, t) => [s * W, (1 - t) * H];
    const cross = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
    const segCross = (a, b, c, d) => {
      const d1 = cross(a, b, c);
      const d2 = cross(a, b, d);
      const d3 = cross(c, d, a);
      const d4 = cross(c, d, b);
      return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
    };
    const distPointAabb = (p, box) => Math.hypot(
      Math.max(box.x0 - p[0], 0, p[0] - box.x1),
      Math.max(box.y0 - p[1], 0, p[1] - box.y1),
    );
    const distPointSeg = (p, a, b) => {
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const l2 = dx * dx + dy * dy;
      if (l2 < 1e-12) return Math.hypot(p[0] - a[0], p[1] - a[1]);
      let u = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2;
      u = Math.max(0, Math.min(1, u));
      return Math.hypot(p[0] - (a[0] + u * dx), p[1] - (a[1] + u * dy));
    };
    const distSegBox = (a, b, box) => {
      let best = Math.min(distPointAabb(a, box), distPointAabb(b, box));
      const corners = [[box.x0, box.y0], [box.x1, box.y0], [box.x1, box.y1], [box.x0, box.y1]];
      for (const corner of corners) best = Math.min(best, distPointSeg(corner, a, b));
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const overlapT = (p0, d, lo, hi) => {
        if (Math.abs(d) < 1e-9) return p0 >= lo && p0 <= hi ? [0, 1] : null;
        let t0 = (lo - p0) / d;
        let t1 = (hi - p0) / d;
        if (t0 > t1) [t0, t1] = [t1, t0];
        t0 = Math.max(0, t0);
        t1 = Math.min(1, t1);
        return t0 <= t1 ? [t0, t1] : null;
      };
      const tx = overlapT(a[0], dx, box.x0, box.x1);
      if (tx) {
        const y0 = a[1] + dy * tx[0];
        const y1 = a[1] + dy * tx[1];
        const ymin = Math.min(y0, y1);
        const ymax = Math.max(y0, y1);
        if (ymax >= box.y0 && ymin <= box.y1) best = 0;
        else best = Math.min(best, ymax < box.y0 ? box.y0 - ymax : ymin - box.y1);
      }
      const ty = overlapT(a[1], dy, box.y0, box.y1);
      if (ty) {
        const x0 = a[0] + dx * ty[0];
        const x1 = a[0] + dx * ty[1];
        const xmin = Math.min(x0, x1);
        const xmax = Math.max(x0, x1);
        if (xmax >= box.x0 && xmin <= box.x1) best = 0;
        else best = Math.min(best, xmax < box.x0 ? box.x0 - xmax : xmin - box.x1);
      }
      return best;
    };
    const lineGap = (box, lines) => {
      let best = Infinity;
      for (const line of lines) {
        for (let i = 1; i < line.pts.length; i += 1) {
          best = Math.min(best, distSegBox(px(line.pts[i - 1][0], line.pts[i - 1][1]), px(line.pts[i][0], line.pts[i][1]), box));
        }
      }
      return best;
    };
    const boxGap = (a, b) => Math.hypot(
      Math.max(0, Math.max(a.x0 - b.x1, b.x0 - a.x1)),
      Math.max(0, Math.max(a.y0 - b.y1, b.y0 - a.y1)),
    );
    const overlap = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
    const furniture = [];
    for (const frac of [0, 0.2, 0.4, 0.6, 0.8, 1]) {
      const baseline = (1 - frac) * H + 4;
      furniture.push({ name: `T=${frac.toFixed(1)}`, x0: -6 - 19.2, y0: baseline - 9, x1: -6, y1: baseline + 3 });
    }
    furniture.push({ name: 'T', x0: -22, y0: -19, x1: -8, y1: -2 });
    furniture.push({ name: 'P1', x0: 0, y0: 509, x1: 24, y1: 526 });
    furniture.push({ name: 'P2', x0: 436, y0: 509, x1: 460, y1: 526 });
    furniture.push({ name: '截面位置', x0: 202, y0: 530, x1: 258, y1: 545 });
    furniture.push({ name: '图例', x0: 472, y0: 0, x1: 640, y1: 640 });
    const cutsAt = (lines, t) => {
      const hits = [0, 1];
      for (const line of lines) {
        for (let i = 1; i < line.pts.length; i += 1) {
          const a = line.pts[i - 1];
          const b = line.pts[i];
          const d = b[1] - a[1];
          if (Math.abs(d) < 1e-12) {
            if (Math.abs(a[1] - t) < 1e-4) hits.push(a[0], b[0]);
            continue;
          }
          const u = (t - a[1]) / d;
          if (u < -1e-6 || u > 1 + 1e-6) continue;
          hits.push(a[0] + (b[0] - a[0]) * Math.min(1, Math.max(0, u)));
        }
      }
      hits.sort((x, y) => x - y);
      const uniq = [];
      for (const s of hits) {
        if (!uniq.length || s - uniq[uniq.length - 1] > 1e-4) uniq.push(s);
      }
      return uniq;
    };
    const namesOn = (model, p1, p2, lines) => {
      const ts = [];
      for (const t of verticalSection(model, p1, p2).ts) {
        if (!ts.length || t - ts[ts.length - 1] >= 0.008) ts.push(t);
      }
      const names = new Set();
      for (const t of ts) {
        const ss = cutsAt(lines, t);
        for (let i = 0; i + 1 < ss.length; i += 1) {
          if (ss[i + 1] - ss[i] < THIN) continue;
          const s = (ss[i] + ss[i + 1]) / 2;
          const w = p1.map((v, k) => v * (1 - s) + p2[k] * s);
          const name = regionAt(model, w, t)?.name;
          if (name && name !== '无' && !name.includes('→')) names.add(name);
        }
      }
      return names;
    };
    const crossCount = (anchor, tip, lines) => {
      const a = px(anchor[0], anchor[1]);
      const b = px(tip[0], tip[1]);
      let count = 0;
      for (const line of lines) {
        let hit = false;
        for (let i = 1; i < line.pts.length; i += 1) {
          if (segCross(a, b, px(line.pts[i - 1][0], line.pts[i - 1][1]), px(line.pts[i][0], line.pts[i][1]))) {
            hit = true;
            break;
          }
        }
        if (hit) count += 1;
      }
      return count;
    };
    const sameSide = (anchor, box, lines) => {
      const ax = anchor[0] * W;
      const ay = (1 - anchor[1]) * H;
      for (const line of lines) {
        if (!line.name.includes('→')) continue;
        for (let i = 1; i < line.pts.length; i += 1) {
          const a = px(line.pts[i - 1][0], line.pts[i - 1][1]);
          const b = px(line.pts[i][0], line.pts[i][1]);
          const minX = Math.min(a[0], b[0]);
          const maxX = Math.max(a[0], b[0]);
          if (Math.max(ax, box.x1) < minX || Math.min(ax, box.x0) > maxX) continue;
          const mid = (a[1] + b[1]) / 2;
          if (box.y0 < mid && box.y1 > mid) return false;
          const side = ay - mid;
          if (side > 0.5 && box.y1 <= mid) return false;
          if (side < -0.5 && box.y0 >= mid) return false;
        }
      }
      return true;
    };
    const bad = [];
    for (const model of MODELS) {
      for (const [label, cut] of PRESETS) {
        const section = verticalSection(model, ...cut);
        const labels = sectionLabels(model, ...cut);
        const names = namesOn(model, cut[0], cut[1], section.lines);
        const have = new Set(labels.filter((item) => !item.name.includes('→')).map((item) => item.name));
        for (const name of names) {
          if (!have.has(name)) bad.push(`${model.id} ${label} 缺 ${name}`);
        }
        const boxes = labels.map((item) => {
          const scale = item.scale == null ? 1 : item.scale;
          return { item, scale, box: sectionLabelBox(item.text, item.at[0], item.at[1], scale) };
        });
        const leaders = [];
        for (const { item, scale, box } of boxes) {
          const where = `${model.id} ${label} ${item.text}`;
          if (scale < 0.85 - 1e-6 || scale > 1) bad.push(`${where} 字号 ${scale}`);
          if (box.x0 < PAD || box.y0 < PAD || box.x1 > W - PAD || box.y1 > H - PAD) bad.push(`${where} 出绘图区`);
          const mark = furniture.find((row) => overlap(box, row));
          if (mark) bad.push(`${where} 压${mark.name}`);
          const gap = lineGap(box, section.lines);
          if (gap < LINE_GAP) bad.push(`${where} 距相界 ${gap.toFixed(1)}px`);
          if (!sameSide(item.anchor, box, section.lines)) bad.push(`${where} 跨过 te`);
          if (!item.name.includes('→')) {
            const anchorW = cut[0].map((v, k) => v * (1 - item.anchor[0]) + cut[1][k] * item.anchor[0]);
            const anchorName = regionAt(model, anchorW, item.anchor[1])?.name;
            if (anchorName !== item.name) bad.push(`${where} 锚点在 ${anchorName}`);
            if (!item.leader) {
              const textW = cut[0].map((v, k) => v * (1 - item.at[0]) + cut[1][k] * item.at[0]);
              const got = regionAt(model, textW, item.at[1])?.name;
              if (got !== item.name) bad.push(`${where} 字心在 ${got}`);
            }
          }
          if (!item.leader) continue;
          if (!item.tip) {
            bad.push(`${where} 缺引线终点`);
            continue;
          }
          const len = Math.hypot((item.tip[0] - item.anchor[0]) * W, (item.tip[1] - item.anchor[1]) * H);
          if (len > LEADER_MAX) bad.push(`${where} 引线 ${len.toFixed(0)}px`);
          const tip = px(item.tip[0], item.tip[1]);
          const edge = Math.min(Math.abs(tip[0] - box.x0), Math.abs(tip[0] - box.x1), Math.abs(tip[1] - box.y0), Math.abs(tip[1] - box.y1));
          const onBox = tip[0] >= box.x0 - 1.2 && tip[0] <= box.x1 + 1.2 && tip[1] >= box.y0 - 1.2 && tip[1] <= box.y1 + 1.2;
          if (!onBox || edge > 1.2) bad.push(`${where} 引线没停在字框边上`);
          if (crossCount(item.anchor, item.tip, section.lines) > 1) bad.push(`${where} 引线穿过的相界超过 1 条`);
          for (const other of boxes) {
            if (other.item === item) continue;
            const ob = other.box;
            const corners = [[[ob.x0, ob.y0], [ob.x1, ob.y0]], [[ob.x1, ob.y0], [ob.x1, ob.y1]], [[ob.x1, ob.y1], [ob.x0, ob.y1]], [[ob.x0, ob.y1], [ob.x0, ob.y0]]];
            if (corners.some(([c, d]) => segCross(px(item.anchor[0], item.anchor[1]), tip, c, d))) {
              bad.push(`${where} 引线穿过 ${other.item.text}`);
            }
          }
          leaders.push(item);
        }
        for (let i = 0; i < boxes.length; i += 1) {
          for (let j = i + 1; j < boxes.length; j += 1) {
            const g = boxGap(boxes[i].box, boxes[j].box);
            if (g < TEXT_GAP) bad.push(`${model.id} ${label} ${boxes[i].item.text} 与 ${boxes[j].item.text} 相距 ${g.toFixed(1)}px`);
          }
        }
        for (let i = 0; i < leaders.length; i += 1) {
          for (let j = i + 1; j < leaders.length; j += 1) {
            const a = leaders[i];
            const b = leaders[j];
            if (segCross(px(a.anchor[0], a.anchor[1]), px(a.tip[0], a.tip[1]), px(b.anchor[0], b.anchor[1]), px(b.tip[0], b.tip[1]))) {
              bad.push(`${model.id} ${label} ${a.text} 与 ${b.text} 引线相交`);
            }
          }
        }
      }
      for (const T of [0.2, 0.35, 0.5, 0.65, 0.8]) {
        const drawn = isothermCaptions(model, T, 450);
        const have = new Set(drawn.map((spot) => spot.caption));
        const best = new Map();
        for (const row of horizontal(model, T)) {
          if (!row.polygon || row.polygon.length < 3) continue;
          const area = polygonArea(row.polygon);
          const caption = row.label || row.name;
          const prev = best.get(caption);
          if (!prev || area > prev.area) best.set(caption, { area, row });
        }
        for (const [caption, spot] of best) {
          const keep = spot.row.kind === '三相' || spot.row.kind === '四相平面' ? spot.area > 0.0015 : spot.area > 0.01;
          if (!keep || (spot.row.vertexLabels && spot.row.kind !== '四相平面')) continue;
          if (!have.has(caption)) bad.push(`${model.id} 等温 ${T} 缺 ${caption}`);
        }
      }
    }
    expect(bad, `${bad.length} ${bad.slice(0, 6).join('; ')}`).toEqual([]);
  }, 180000);

  it('垂直截面标注不压绘图区边框和轴标', () => {
    // V2。边框和轴标的像素跟 drawVertical 一致：绘图区 460×500，原点在 svg (64, 48)。
    const W = 460;
    const H = 500;
    const frame = [
      [[0, 0], [W, 0]],
      [[W, 0], [W, H]],
      [[W, H], [0, H]],
      [[0, H], [0, 0]],
    ];
    const hitsSegment = (box, a, b) => {
      const minX = Math.min(a[0], b[0]);
      const maxX = Math.max(a[0], b[0]);
      const minY = Math.min(a[1], b[1]);
      const maxY = Math.max(a[1], b[1]);
      if (a[0] === b[0]) return a[0] >= box.x0 && a[0] <= box.x1 && maxY >= box.y0 && minY <= box.y1;
      return a[1] >= box.y0 && a[1] <= box.y1 && maxX >= box.x0 && minX <= box.x1;
    };
    const furniture = [];
    for (const frac of [0, 0.2, 0.4, 0.6, 0.8, 1]) {
      const baseline = (1 - frac) * H + 4;
      furniture.push({ name: `T=${frac.toFixed(1)}`, x0: -6 - 19.2, y0: baseline - 9, x1: -6, y1: baseline + 3 });
    }
    furniture.push({ name: 'T', x0: -22, y0: -19, x1: -8, y1: -2 });
    furniture.push({ name: 'P1', x0: 0, y0: 509, x1: 24, y1: 526 });
    furniture.push({ name: 'P2', x0: 436, y0: 509, x1: 460, y1: 526 });
    furniture.push({ name: '截面位置', x0: 202, y0: 530, x1: 258, y1: 545 });
    const overlap = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
    const bad = [];
    for (const model of MODELS) {
      for (const [label, cut] of PRESETS) {
        for (const item of sectionLabels(model, ...cut)) {
          const box = sectionLabelBox(item.text, item.at[0], item.at[1], item.scale || 1);
          const where = `${model.id} ${label} ${item.text}`;
          if (frame.some((edge) => hitsSegment(box, edge[0], edge[1]))) bad.push(`${where} 压边框`);
          const hit = furniture.find((mark) => overlap(box, mark));
          if (hit) bad.push(`${where} 压${hit.name}`);
          const inside = box.x0 >= 0 && box.y0 >= 0 && box.x1 <= W && box.y1 <= H;
          const outside = box.x1 <= 0 || box.x0 >= W || box.y1 <= 0 || box.y0 >= H;
          if (!inside && !outside) bad.push(`${where} 骑在边框上`);
        }
      }
    }
    expect(bad, bad.slice(0, 12).join('; ')).toEqual([]);
  }, 90000);

  it('垂直截面每个有面积的相区都有标注', () => {
    // V3。字框能落进本区、又不压相界的连通区要有名字。放不下的碎块不写。THIN 和 0.012 窗没放宽。
    const THIN = 1.5 / 460;
    const cutsAt = (lines, t) => {
      const hits = [0, 1];
      for (const line of lines) {
        const pts = line.pts;
        for (let i = 1; i < pts.length; i += 1) {
          const a = pts[i - 1];
          const b = pts[i];
          const d = b[1] - a[1];
          if (Math.abs(d) < 1e-12) {
            if (Math.abs(a[1] - t) < 1e-4) hits.push(a[0], b[0]);
            continue;
          }
          const u = (t - a[1]) / d;
          if (u < -1e-6 || u > 1 + 1e-6) continue;
          hits.push(a[0] + (b[0] - a[0]) * Math.min(1, Math.max(0, u)));
        }
      }
      hits.sort((x, y) => x - y);
      const uniq = [];
      for (const s of hits) {
        if (!uniq.length || s - uniq[uniq.length - 1] > 1e-4) uniq.push(s);
      }
      return uniq;
    };
    const areaBands = (model, p1, p2, lines) => {
      const ts = [];
      for (const t of verticalSection(model, p1, p2).ts) {
        if (!ts.length || t - ts[ts.length - 1] >= 0.008) ts.push(t);
      }
      let open = [];
      const done = [];
      for (const t of ts) {
        const ss = cutsAt(lines, t);
        const ivs = [];
        for (let i = 0; i + 1 < ss.length; i += 1) {
          if (ss[i + 1] - ss[i] < THIN) continue;
          const s = (ss[i] + ss[i + 1]) / 2;
          const w = p1.map((v, k) => v * (1 - s) + p2[k] * s);
          const name = regionAt(model, w, t)?.name;
          if (!name || name === '无' || name.includes('→')) continue;
          ivs.push({ s0: ss[i], s1: ss[i + 1], name });
        }
        const used = new Set();
        const next = [];
        for (const iv of ivs) {
          let host = null;
          for (const band of open) {
            if (used.has(band) || band.name !== iv.name) continue;
            const prev = band.chords[band.chords.length - 1];
            if (Math.min(prev.s1, iv.s1) - Math.max(prev.s0, iv.s0) <= 0) continue;
            host = band;
            break;
          }
          if (!host) host = { name: iv.name, chords: [] };
          used.add(host);
          host.chords.push({ t, s0: iv.s0, s1: iv.s1 });
          next.push(host);
        }
        for (const band of open) if (!used.has(band)) done.push(band);
        open = next;
      }
      done.push(...open);
      return done.filter((band) => {
        const width = Math.max(...band.chords.map((chord) => chord.s1 - chord.s0));
        const span = band.chords[band.chords.length - 1].t - band.chords[0].t;
        return width >= THIN && span >= 0.02;
      });
    };
    const bad = [];
    for (const model of MODELS) {
      for (const [label, cut] of PRESETS) {
        const section = verticalSection(model, ...cut);
        const labels = sectionLabels(model, ...cut).filter((item) => !item.name.includes('→'));
        const pool = [...labels];
        for (const band of areaBands(model, cut[0], cut[1], section.lines)) {
          const idx = pool.findIndex((item) => {
            if (item.name !== band.name) return false;
            const w = cut[0].map((v, k) => v * (1 - item.anchor[0]) + cut[1][k] * item.anchor[0]);
            if (regionAt(model, w, item.anchor[1])?.name !== band.name) return false;
            return band.chords.some((chord) => (
              Math.abs(chord.t - item.anchor[1]) <= 0.012
              && item.anchor[0] >= chord.s0 - 0.012
              && item.anchor[0] <= chord.s1 + 0.012
            ));
          });
          if (idx < 0) {
            const width = Math.max(...band.chords.map((chord) => chord.s1 - chord.s0));
            const span = band.chords[band.chords.length - 1].t - band.chords[0].t;
            const need = (glyphWidth(band.name) + 8) / 460;
            if (width < need || span < 0.05) continue;
            const wide = band.chords.reduce((best, chord) => (chord.s1 - chord.s0 > best.s1 - best.s0 ? chord : best));
            const near = labels.some((item) => (
              item.name === band.name
              && Math.hypot((item.at[0] - (wide.s0 + wide.s1) / 2) * 460, (item.at[1] - wide.t) * 500) <= 0.35 * 460
            ));
            if (near) continue;
            if (!boxSitsInBand(model, cut, band)) continue;
            bad.push(`${model.id} ${label} 缺 ${band.name} 宽${width.toFixed(4)}`);
          } else pool.splice(idx, 1);
        }
      }
    }
    expect(bad, bad.slice(0, 12).join('; ')).toEqual([]);
  }, 90000);

  it('够宽的初晶区直接标在区内，不用引线', () => {
    // V8。827 点名互不溶、有限互溶的 A–B：L+α、L+β 很宽，不该贴着共晶线拉引线。
    // B–C、C–A 上对应的初晶区用同一条规则。放不进字的纯组元角不写。
    const wide = {
      'A–B': ['L+α', 'L+β'],
      'B–C': ['L+β', 'L+γ'],
      'C–A': ['L+γ', 'L+α'],
    };
    for (const id of ['insoluble', 'limited']) {
      const model = MODELS.find((item) => item.id === id);
      for (const [label, cut] of PRESETS) {
        const names = wide[label];
        if (!names) continue;
        const labels = sectionLabels(model, ...cut);
        for (const name of names) {
          const item = labels.find((row) => row.name === name && !row.leader);
          expect(item, `${id} ${label} ${name} 仍在用引线`).toBeTruthy();
          const w = cut[0].map((v, k) => v * (1 - item.at[0]) + cut[1][k] * item.at[0]);
          expect(regionAt(model, w, item.at[1])?.name, `${id} ${label} ${name}`).toBe(name);
        }
      }
    }
  }, 30000);

  function liquidFaults(stages) {
    const faults = [];
    const left = new Set();
    let solid = false;
    for (let i = 0; i < stages.length; i += 1) {
      const row = stages[i];
      const name = row.name;
      const liquid = name.split(/[+→]/).includes('L');
      // 四相反应只落在一个温度上，不是液相重新占了一段温区。
      const point = name.includes('→') && row.t0 - row.t1 < 1e-6;
      if (solid && liquid && !point) faults.push(`液相再现 ${name}`);
      if (!liquid) solid = true;
      if (liquid && left.has(name) && !point) faults.push(`回到 ${name}`);
      if (liquid && stages[i + 1] && stages[i + 1].name !== name) left.add(name);
    }
    return faults;
  }

  function interiorGrid(step) {
    const pts = [];
    for (let i = 1; i < step; i += 1) {
      for (let j = 1; j < step - i; j += 1) pts.push([i / step, j / step, (step - i - j) / step]);
    }
    return pts;
  }

  it('冷却短段不丢，相邻阶段相数差 1', () => {
    // K16。接触规则：相邻相区相数差 1。长度约 0.01 的段也要留下。
    // 四相反应记 4 相，只占一个温度。和它相接的是顶点上的单相、边上的两相，或三角形里的三相。
    // 成分正好骑在移动顶点上时，两侧在一个温度相接，中间没有被丢掉的正宽度相区。
    const onPlane = (model, w, t) => {
      if (model.te == null || Math.abs(t - model.te) > 1e-4) return false;
      return horizontal(model, model.te).some((row) => row.kind === '四相平面' && contains(w, row.polygon));
    };
    const thirdBetween = (model, w, hot, cold, a, b) => {
      if (!(hot > cold + 1e-4)) return null;
      let name = null;
      let tHi = null;
      let tLo = null;
      for (let k = 1; k <= 8; k += 1) {
        const t = cold + ((hot - cold) * k) / 9;
        const hit = regionAt(model, w, t)?.name;
        if (!hit || hit === a || hit === b || hit.includes('→')) continue;
        if (name && hit !== name) return hit;
        name = hit;
        if (tHi == null) tHi = t;
        tLo = t;
      }
      return name && tHi - tLo >= 1e-4 ? name : null;
    };
    const bad = [];
    for (const model of MODELS) {
      for (const w of interiorGrid(50)) {
        const stages = coolStages(model, w);
        for (let i = 1; i < stages.length; i += 1) {
          const prev = stages[i - 1];
          const next = stages[i];
          const reaction = prev.name.includes('→') || next.name.includes('→');
          const other = prev.name.includes('→') ? phaseCount(next.name) : phaseCount(prev.name);
          const countOk = reaction ? other >= 1 && other <= 3 : Math.abs(phaseCount(next.name) - phaseCount(prev.name)) === 1;
          const gap = prev.t1 - next.t0;
          const dropped = thirdBetween(model, w, prev.t1, next.t0, prev.name, next.name);
          if (dropped) {
            bad.push(`${model.id} ${w.map((v) => v.toFixed(2)).join('/')} ${prev.name}→${next.name} 漏了${dropped}`);
            break;
          }
          if (countOk) continue;
          // 两侧在一个温度上相接，而且不在四相平面里：顶点轨迹，没有窄段可补。
          const plane = onPlane(model, w, (prev.t1 + next.t0) / 2);
          if (gap < 5e-4 && !plane && !reaction) continue;
          bad.push(`${model.id} ${w.map((v) => v.toFixed(2)).join('/')} ${prev.name}→${next.name}`);
          break;
        }
        if (bad.length >= 8) break;
      }
      if (bad.length >= 8) break;
    }
    expect(bad).toEqual([]);
  }, 180000);

  it('宽区的字离开相界，窄区用同一个间距', () => {
    // 宽区里存在离相界 ≥14px 的空位时，字必须用上，不能停在 LINE_GAP 旁边。
    // 14px 是字框半高 7.5 再加一条相界空隙。窄区达不到时仍只要求 3px。阈值不按截面分叉。
    const COMFORT = 14;
    const LINE_GAP = 3;
    const W = 460;
    const H = 500;
    const distSegBox = (a, b, box) => {
      const distPoint = (p) => Math.hypot(
        Math.max(box.x0 - p[0], 0, p[0] - box.x1),
        Math.max(box.y0 - p[1], 0, p[1] - box.y1),
      );
      let best = Math.min(distPoint(a), distPoint(b));
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const overlap = (p0, d, lo, hi) => {
        if (Math.abs(d) < 1e-9) return p0 >= lo && p0 <= hi ? [0, 1] : null;
        let t0 = (lo - p0) / d;
        let t1 = (hi - p0) / d;
        if (t0 > t1) [t0, t1] = [t1, t0];
        t0 = Math.max(0, t0);
        t1 = Math.min(1, t1);
        return t0 <= t1 ? [t0, t1] : null;
      };
      const tx = overlap(a[0], dx, box.x0, box.x1);
      if (tx) {
        const y0 = a[1] + dy * tx[0];
        const y1 = a[1] + dy * tx[1];
        const ymin = Math.min(y0, y1);
        const ymax = Math.max(y0, y1);
        if (ymax >= box.y0 && ymin <= box.y1) return 0;
        best = Math.min(best, ymax < box.y0 ? box.y0 - ymax : ymin - box.y1);
      }
      const ty = overlap(a[1], dy, box.y0, box.y1);
      if (ty) {
        const x0 = a[0] + dx * ty[0];
        const x1 = a[0] + dx * ty[1];
        const xmin = Math.min(x0, x1);
        const xmax = Math.max(x0, x1);
        if (xmax >= box.x0 && xmin <= box.x1) return 0;
        best = Math.min(best, xmax < box.x0 ? box.x0 - xmax : xmin - box.x1);
      }
      return best;
    };
    const gapOf = (box, lines) => {
      let gap = Infinity;
      for (const line of lines) {
        for (let i = 1; i < line.pts.length; i += 1) {
          const a = [line.pts[i - 1][0] * W, (1 - line.pts[i - 1][1]) * H];
          const b = [line.pts[i][0] * W, (1 - line.pts[i][1]) * H];
          gap = Math.min(gap, distSegBox(a, b, box));
        }
      }
      return gap;
    };
    const bad = [];
    for (const model of MODELS) {
      for (const [label, cut] of CUTS) {
        const section = verticalSection(model, ...cut);
        const labels = sectionLabels(model, ...cut);
        for (const item of labels) {
          if (item.leader || item.name.includes('→')) continue;
          const box = sectionLabelBox(item.text, item.at[0], item.at[1], item.scale || 1);
          const gap = gapOf(box, section.lines);
          if (gap + 1e-6 < LINE_GAP) bad.push(`${model.id} ${label} ${item.text} 距相界 ${gap.toFixed(1)}px`);
          if (gap + 1e-6 >= COMFORT) continue;
          let room = false;
          for (let t = 0.02; t < 0.98 && !room; t += 0.04) {
            for (let s = 0.04; s < 0.96 && !room; s += 0.08) {
              const w = cut[0].map((v, k) => v * (1 - s) + cut[1][k] * s);
              if (regionAt(model, w, t)?.name !== item.name) continue;
              const trial = sectionLabelBox(item.text, s, t, item.scale || 1);
              if (gapOf(trial, section.lines) < COMFORT) continue;
              const corners = [[trial.x0, trial.y0], [trial.x1, trial.y0], [trial.x1, trial.y1], [trial.x0, trial.y1]];
              const inside = corners.every(([x, y]) => {
                const ss = x / W;
                const tt = 1 - y / H;
                if (ss <= 0.002 || ss >= 0.998 || tt <= 0.002 || tt >= 0.998) return false;
                const ww = cut[0].map((v, k) => v * (1 - ss) + cut[1][k] * ss);
                return regionAt(model, ww, tt)?.name === item.name;
              });
              const crowded = labels.some((other) => {
                if (other === item) return false;
                const ob = sectionLabelBox(other.text, other.at[0], other.at[1], other.scale || 1);
                const gx = Math.max(0, Math.max(trial.x0 - ob.x1, ob.x0 - trial.x1));
                const gy = Math.max(0, Math.max(trial.y0 - ob.y1, ob.y0 - trial.y1));
                return Math.hypot(gx, gy) < 4;
              });
              if (inside && !crowded) room = true;
            }
          }
          if (room) bad.push(`${model.id} ${label} ${item.text} 宽区仍只离开 ${gap.toFixed(1)}px`);
        }
      }
    }
    expect(bad, bad.slice(0, 8).join('; ')).toEqual([]);
  }, 60000);

  it('等温引线锚点不压别的字', () => {
    // V8。锚点圆点半径 2.2，和 drawFlat 的 circle 一致。不查自己的字框。
    const r = 2.2;
    const bad = [];
    const hit = (x, y, box) => {
      const cx = Math.max(box.x0, Math.min(x, box.x1));
      const cy = Math.max(box.y0, Math.min(y, box.y1));
      return (cx - x) ** 2 + (cy - y) ** 2 <= r * r;
    };
    for (const model of MODELS) {
      const temps = [...model.buttons];
      if (model.te != null && !temps.some((t) => Math.abs(t - model.te) < 1e-9)) temps.push(model.te);
      for (const T of temps) {
        const drawn = isothermCaptions(model, T, 450);
        for (const spot of drawn) {
          if (!spot.leader) continue;
          for (const other of drawn) {
            if (other === spot) continue;
            const box = {
              x0: other.x - other.half, x1: other.x + other.half,
              y0: other.y - (other.halfH || 8), y1: other.y + (other.halfH || 8),
            };
            if (hit(spot.anchorX, spot.anchorY, box)) bad.push(`${model.id} ${T} ${spot.caption} 压 ${other.caption}`);
          }
        }
      }
    }
    expect(bad, bad.slice(0, 6).join('; ')).toEqual([]);
  }, 60000);

  it('等温截面每个有面积的相区都有名字', () => {
    // V10。面积 > 1e-4 的相区都要有字。更碎的角是数值尖，不是图上的一条带。
    // 字号不低于 85%，引线不超过绘图宽度的 15%，锚点在区内。
    const bad = [];
    for (const model of MODELS) {
      const temps = [...model.buttons];
      if (model.te != null && !temps.some((t) => Math.abs(t - model.te) < 1e-9)) temps.push(model.te);
      for (const T of temps) {
        const drawn = isothermCaptions(model, T, 450);
        const have = new Set(drawn.map((spot) => spot.caption));
        for (const row of horizontal(model, T)) {
          if (!row.polygon || row.polygon.length < 3) continue;
          const area = polygonArea(row.polygon);
          const caption = row.label || row.name;
          if (!(area > 1e-4) || (row.vertexLabels && row.kind !== '四相平面')) continue;
          if (!have.has(caption)) bad.push(`${model.id} ${T} 缺 ${caption}`);
        }
        for (const spot of drawn) {
          if ((spot.scale || 1) < 0.85) bad.push(`${model.id} ${T} ${spot.caption} 字号 ${spot.scale}`);
          if (spot.leader) {
            const dx = spot.x - spot.anchorX;
            const dy = spot.y - spot.anchorY;
            const fit = Math.min(spot.half / Math.abs(dx || 1e-9), (spot.halfH || 8) / Math.abs(dy || 1e-9));
            const len = Math.hypot(dx, dy) * (1 - Math.min(fit, 1));
            if (len > 0.15 * 450 + 0.5) bad.push(`${model.id} ${T} ${spot.caption} 引线 ${len.toFixed(0)}`);
            if (!contains(spot.anchor, spot.row.polygon)) bad.push(`${model.id} ${T} ${spot.caption} 锚点出区`);
          }
        }
      }
    }
    expect(bad, bad.slice(0, 8).join('; ')).toEqual([]);
  }, 60000);

  it('垂直截面图例项集合等于截面线名集合', () => {
    for (const model of MODELS) {
      for (const [label, cut] of CUTS) {
        const lines = new Set(verticalSection(model, ...cut).lines.map((line) => line.name));
        const legend = new Set(verticalLegend(model, ...cut));
        const extra = [...legend].filter((name) => !lines.has(name));
        const missing = [...lines].filter((name) => !legend.has(name));
        expect(extra, `${model.id} ${label} 多了`).toEqual([]);
        expect(missing, `${model.id} ${label} 缺了`).toEqual([]);
      }
    }
  }, 30000);

  function triVerts(poly) {
    const alpha = poly.slice().sort((p, q) => q[0] - p[0])[0];
    const beta = poly.slice().sort((p, q) => q[1] - p[1])[0];
    const gamma = poly.find((p) => p !== alpha && p !== beta);
    return [alpha, beta, gamma];
  }

  function bary3(point, poly) {
    const [a, b, c] = triVerts(poly);
    const area = (u, v, w) => {
      const U = toXY(u);
      const V = toXY(v);
      const W = toXY(w);
      return (V[0] - U[0]) * (W[1] - U[1]) - (V[1] - U[1]) * (W[0] - U[0]);
    };
    const den = area(a, b, c);
    return [area(point, b, c) / den, area(a, point, c) / den, area(a, b, point) / den];
  }

  function abgAt(model, T) {
    return horizontal(model, T).find((row) => row.name === 'α+β+γ')?.polygon;
  }

  // 宽度短于这个值的段是贴边或零长，先丢掉，不算重入。REVIEW-827.md L1072，例子是 50/16/34 末尾的 0→0。
  const SHORT_STAGE = 1e-6;
  // 1/100 网格步长的五分之一。大于顶点轨迹的宽度，小于 limited 那条逆固相线带的宽度。
  // knowledge-audit-1019.md 表：peri 该点 6 个方向都是 0，limited 的带 4–6/6 仍在。
  const DEGENERATE_DELTA = 0.002;
  const DEGENERATE_DIRS = [
    [1, -1, 0], [-1, 1, 0],
    [1, 0, -1], [-1, 0, 1],
    [0, 1, -1], [0, -1, 1],
  ];

  function keptRuns(model, w) {
    const runs = [];
    for (const row of coolStages(model, w)) {
      if (row.name.includes('→') || row.t0 - row.t1 < SHORT_STAGE) continue;
      if (runs.length && runs[runs.length - 1] === row.name) continue;
      runs.push(row.name);
    }
    return runs;
  }

  function hasReentry(runs) {
    const seen = new Set();
    let liquidGone = false;
    for (const name of runs) {
      if (seen.has(name)) return true;
      seen.add(name);
      const liquid = name.split('+').includes('L');
      if (liquidGone && liquid) return true;
      if (!liquid) liquidGone = true;
    }
    return false;
  }

  function neighborsClean(model, w) {
    let inside = 0;
    for (const dir of DEGENERATE_DIRS) {
      const next = w.map((value, index) => value + dir[index] * DEGENERATE_DELTA);
      if (next.some((value) => value < -1e-12 || value > 1 + 1e-12)) continue;
      inside += 1;
      if (hasReentry(keptRuns(model, next))) return false;
    }
    return inside === DEGENERATE_DIRS.length;
  }

  it('降温相序里任何相区都不出现两段', () => {
    // 在本站模型前提下（液/固相面单值，固溶度随降温单调减小，三相三角形以反应相为前导单向移动，四相为水平面，没有熔晶，没有逆溶），
    // 同一相区出现两段，或液相消失后再出现，都是插值缺陷。knowledge-audit-1019.md 第二节第 1 条、第四节第 1 条；REVIEW-827.md L1012–L1017、L1037–L1044、L1070–L1074。
    // 四相平面除外。零长和贴边段先过滤。六个方向的邻点都不重入的格点是退化点，单独计数。
    const limited = modelById('limited');
    const split = (model) => {
      const bad = [];
      const degenerate = [];
      for (const w of gridPoints(100)) {
        if (!hasReentry(keptRuns(model, w))) continue;
        const label = w.map((value) => value.toFixed(2)).join('/');
        if (neighborsClean(model, w)) degenerate.push(label);
        else bad.push(label);
      }
      return { bad, degenerate };
    };
    const limitedSplit = split(limited);
    expect({ limited: limitedSplit.bad.length, sample: limitedSplit.bad.slice(0, 6) }).toEqual({ limited: 0, sample: [] });
  }, 400000);

  function interiorDeg(poly) {
    const xy = poly.map(toXY);
    let sum = 0;
    for (let i = 0; i < xy.length; i += 1) {
      const p = xy[i];
      const q = xy[(i + 1) % xy.length];
      sum += p[0] * q[1] - q[0] * p[1];
    }
    const ccw = sum > 0;
    const angles = [];
    for (let index = 0; index < xy.length; index += 1) {
      const a = xy[(index - 1 + xy.length) % xy.length];
      const b = xy[index];
      const c = xy[(index + 1) % xy.length];
      const incoming = [b[0] - a[0], b[1] - a[1]];
      const outgoing = [c[0] - b[0], c[1] - b[1]];
      if (Math.hypot(...incoming) < 1e-9 || Math.hypot(...outgoing) < 1e-9) {
        angles.push(null);
        continue;
      }
      let turn = Math.atan2(
        incoming[0] * outgoing[1] - incoming[1] * outgoing[0],
        incoming[0] * outgoing[0] + incoming[1] * outgoing[1],
      );
      if (!ccw) turn = -turn;
      let interior = Math.PI - turn;
      if (interior < 0) interior += Math.PI * 2;
      angles.push(interior * 180 / Math.PI);
    }
    return angles;
  }

  // 光滑弓的采样转角最大约 1.5°，停住的多余顶点最小 2.13°。2° 落在中间。
  // 垂直截面冷端用 12°，是屏幕采样下的同一口径：非交点处的方向突变算折角。见「冷端三相界没有人为折角」。
  const KINK_TURN = 2;

  function directionTurn(poly, index) {
    const xy = poly.map(toXY);
    const a = xy[(index - 1 + xy.length) % xy.length];
    const b = xy[index];
    const c = xy[(index + 1) % xy.length];
    const ax = b[0] - a[0];
    const ay = b[1] - a[1];
    const bx = c[0] - b[0];
    const by = c[1] - b[1];
    const la = Math.hypot(ax, ay);
    const lb = Math.hypot(bx, by);
    if (la < 1e-8 || lb < 1e-8) return 0;
    const cos = Math.min(1, Math.max(-1, (ax * bx + ay * by) / (la * lb)));
    return (Math.acos(cos) * 180) / Math.PI;
  }

  function nearComp(point, other) {
    return Math.hypot(point[0] - other[0], point[1] - other[1], point[2] - other[2]) < 1e-4;
  }

  function threePhaseTemps() {
    const temps = [];
    for (let i = 0; i <= 50; i += 1) temps.push(i / 50);
    return temps;
  }

  it('三相顶点处单相区的夹角小于 180°', () => {
    // 二元「分界线的延长线不进入单相区」的三元推广（knowledge-audit-1019.md B3 p.301、第二节第 2 条 (a)）。
    // 光滑的凹相界合法。这里只查三相顶点上的 α、β、γ。
    // 等于 180° 是直线相界穿过顶点，延长线贴着相界走，不进入单相区。只有大于 180° 才算侵入。
    const STRAIGHT = 180;
    const bad = [];
    for (const id of ['limited']) {
      const model = modelById(id);
      for (const T of threePhaseTemps()) {
        const rows = horizontal(model, T);
        const tris = rows.filter((row) => row.kind === '三相' || row.kind === '四相平面');
        for (const single of rows.filter((row) => row.kind === '单相' && row.name !== 'L')) {
          const angles = interiorDeg(single.polygon);
          single.polygon.forEach((vertex, index) => {
            const onTri = tris.some((row) => row.polygon.some((other) => nearComp(other, vertex)));
            if (!onTri || angles[index] == null || angles[index] <= STRAIGHT + 1e-6) return;
            bad.push(`${id} ${single.name} T=${T.toFixed(3)} ${angles[index].toFixed(1)}`);
          });
        }
      }
    }
    expect({ n: bad.length, sample: bad.slice(0, 4) }).toEqual({ n: 0, sample: [] });
  }, 120000);

  it('两相区非交点没有折角', () => {
    // 相界只在和其他相区相交的地方折角。不随温度移动的多余顶点就是这种折角。
    // 光滑凹相界合法。knowledge-audit-1019.md C6 p.390、第二节第 2 条 (b)；和「冷端三相界没有人为折角」同一口径。
    const bad = [];
    for (const id of ['limited']) {
      const model = modelById(id);
      for (const T of threePhaseTemps()) {
        const rows = horizontal(model, T);
        const tris = rows.filter((row) => row.kind === '三相' || row.kind === '四相平面');
        for (const row of rows.filter((item) => item.kind === '两相')) {
          row.polygon.forEach((vertex, index) => {
            if (Math.min(...vertex) <= 1e-4) return;
            if (tris.some((tri) => tri.polygon.some((other) => nearComp(other, vertex)))) return;
            const turn = directionTurn(row.polygon, index);
            if (turn > KINK_TURN) bad.push(`${id} ${row.name} T=${T.toFixed(3)} ${turn.toFixed(1)}°`);
          });
        }
      }
    }
    expect({ n: bad.length, sample: bad.slice(0, 4) }).toEqual({ n: 0, sample: [] });
  }, 120000);
});
