// 立体图里各相区的体：由一串等温截面拼出的壳，及其温度跨度与图例名。
import { A, B, C, polygonArea, toXY } from './ternary-geometry.js';
import { LIM_SPEC, phaseName, sameComp } from './ternary-models.js';
import { EDGE_GEOM, horizontal, mixPoint, polygonFor, solPoint, volumeSampleKnots } from './ternary-regions.js';

function volumeTemps(model) {
  const knots = volumeSampleKnots(model);
  const temps = [];
  for (let i = 0; i < knots.length - 1; i += 1) {
    const lo = knots[i];
    const hi = knots[i + 1];
    const steps = Math.min(8, Math.max(1, Math.round((hi - lo) / 0.04)));
    for (let s = 0; s < steps; s += 1) temps.push(lo + ((hi - lo) * s) / steps);
  }
  temps.push(knots[knots.length - 1]);
  temps.sort((a, b) => a - b);
  return temps.filter((t, i) => i === 0 || t - temps[i - 1] > 1e-6);
}

function alignRing(prev, ring, closed) {
  if (!closed) {
    const forward = prev.reduce((sum, p, i) => sum + (p[0] - ring[i][0]) ** 2 + (p[1] - ring[i][1]) ** 2, 0);
    const rev = [...ring].reverse();
    const backward = prev.reduce((sum, p, i) => sum + (p[0] - rev[i][0]) ** 2 + (p[1] - rev[i][1]) ** 2, 0);
    return backward < forward ? rev : ring.map((p) => p.slice());
  }
  let best = null;
  for (const seq of [ring, [...ring].reverse()]) {
    for (let shift = 0; shift < seq.length; shift += 1) {
      let sum = 0;
      for (let k = 0; k < seq.length; k += 1) {
        const p = seq[(shift + k) % seq.length];
        sum += (p[0] - prev[k][0]) ** 2 + (p[1] - prev[k][1]) ** 2;
      }
      if (!best || sum < best.sum) best = { sum, seq, shift };
    }
  }
  const out = [];
  for (let k = 0; k < best.seq.length; k += 1) out.push(best.seq[(best.shift + k) % best.seq.length].slice());
  return out;
}

function liquidusRuns(rows, name) {
  const liquid = rows.find((row) => row.name === 'L' && row.kind !== '四相平面');
  const partner = rows.find((row) => row.name === name && row.kind !== '四相平面');
  if (!liquid || !partner) return [];
  const onLiquid = new Set(liquid.polygon.map((p) => p.map((v) => v.toFixed(4)).join(',')));
  const on = partner.polygon.map((p) => onLiquid.has(p.map((v) => v.toFixed(4)).join(',')));
  if (!on.some(Boolean)) return [];
  if (on.every(Boolean)) return [partner.polygon.map((p) => p.slice())];
  const start = on.findIndex((flag) => !flag);
  const runs = [];
  const n = on.length;
  for (let k = 0; k < n;) {
    if (!on[(start + k) % n]) {
      k += 1;
      continue;
    }
    const run = [];
    while (k < n && on[(start + k) % n]) {
      run.push(partner.polygon[(start + k) % n].slice());
      k += 1;
    }
    if (run.length >= 2) runs.push(run);
  }
  return runs;
}

// 按温度把 horizontal 的多边形挤成壳。纯液相不挤（liquidVolume 是 0）。
// 液固界单独成一条开口带，画的时候用液相面透明度，不是一整张灰色液相面。
// 匀晶的相区顶点数随温度变（相界扫过角），壳按顶点数分段。相邻两段接缝处不封口，否则立体图里多出横截面。
const SEAMLESS = new Set(['isomorph', 'limited']);
// 液相面带只取到熔点下最近的一档，顶上缺一角。这三个模型在熔点等节点两侧各加一档。其余模型立体图不动。
const EDGE_SAMPLES = new Set(['isomorph', 'insoluble', 'limited']);

export function phaseVolumes(model) {
  let temps = volumeTemps(model);
  if (EDGE_SAMPLES.has(model.id)) {
    const near = volumeSampleKnots(model).flatMap((t) => [t - 1e-4, t + 1e-4]).filter((t) => t > 0 && t < 1);
    temps = [...new Set([...temps, ...near])].sort((a, b) => a - b);
  }
  const sections = temps.map((t) => ({ t, rows: horizontal(model, t) }));
  const shells = [];
  const open = new Map();
  const finish = (key) => {
    const shell = open.get(key);
    if (!shell) return;
    open.delete(key);
    if (shell.rings.length >= 2) shells.push(shell);
  };
  sections.forEach((section, index) => {
    const seen = new Set();
    for (const row of section.rows) {
      if (row.kind === '四相平面') {
        if (!shells.some((shell) => shell.opacityRole === 'plane')) {
          shells.push({
            name: row.name,
            id: row.id || 'plane',
            opacityRole: 'plane',
            rings: [row.polygon.map((w) => [...toXY(w), section.t])],
          });
        }
        continue;
      }
      if (row.name === 'L' || row.polygon.length < 3) continue;
      const key = `v:${row.name}`;
      if (seen.has(key)) continue;
      const ring = row.polygon.map((w) => [...toXY(w), section.t]);
      const prev = open.get(key);
      if (prev && prev.len !== ring.length) {
        const next = sections[index + 1]?.rows.find((item) => item.name === row.name && item.kind !== '四相平面');
        if (next && next.polygon.length === prev.len) {
          seen.add(key);
          continue;
        }
        finish(key);
      }
      const cur = open.get(key);
      if (!cur) {
        open.set(key, { name: row.name, id: row.id || row.name, opacityRole: 'volume', rings: [ring], len: ring.length });
      } else {
        cur.rings.push(alignRing(cur.rings[cur.rings.length - 1], ring, true));
      }
      seen.add(key);
    }
    for (const key of [...open.keys()]) {
      if (key.startsWith('v:') && !seen.has(key)) finish(key);
    }
    for (const name of ['L+α', 'L+β', 'L+γ']) {
      const runs = liquidusRuns(section.rows, name);
      const sig = runs.map((run) => run.length).join(',');
      const head = open.get(`l:${name}:0`);
      if (!runs.length || (head && head.sig !== sig)) {
        for (const key of [...open.keys()]) {
          if (key.startsWith(`l:${name}:`)) finish(key);
        }
      }
      if (!runs.length) continue;
      const again = open.get(`l:${name}:0`);
      if (!again || again.sig !== sig) {
        runs.forEach((run, runIndex) => {
          open.set(`l:${name}:${runIndex}`, {
            name,
            id: name,
            opacityRole: 'liquidus',
            rings: [run.map((w) => [...toXY(w), section.t])],
            sig,
            len: run.length,
          });
        });
        continue;
      }
      runs.forEach((run, runIndex) => {
        const shell = open.get(`l:${name}:${runIndex}`);
        const ring = run.map((w) => [...toXY(w), section.t]);
        shell.rings.push(alignRing(shell.rings[shell.rings.length - 1], ring, false));
      });
    }
  });
  for (const key of [...open.keys()]) finish(key);
  return resealVolumes(model, shells);
}

function polyOf(model, name, T, n) {
  const row = horizontal(model, T).find((item) => item.name === name && item.kind !== '四相平面');
  if (!row || row.polygon.length !== n || polygonArea(row.polygon) <= 1e-8) return null;
  return row.polygon;
}

export function edgeOf(model, name, n, inside, outside) {
  let inn = inside;
  let out = outside;
  for (let k = 0; k < 16; k += 1) {
    const mid = (inn + out) / 2;
    if (polyOf(model, name, mid, n)) inn = mid;
    else out = mid;
  }
  return inn;
}

function ringAt(poly, T) {
  return poly.map((w) => [...toXY(w), T]);
}

// 挤出循环在顶点数变化时丢掉一档。这里按真实存在区间重铺体积环，端点环就是相区的起止温度。
// shortcut: 0.01 扫描会漏掉寿命短于 0.01 的相，出现这种相再把步长改成二分。
function resealVolumes(model, shells) {
  const others = shells.filter((shell) => shell.opacityRole !== 'volume');
  const present = new Map();
  for (let i = 0; i <= 100; i += 1) {
    const T = i / 100;
    const seen = new Set();
    for (const row of horizontal(model, T)) {
      if (row.kind === '四相平面' || row.name === 'L' || seen.has(row.name)) continue;
      if (row.polygon.length < 3 || polygonArea(row.polygon) <= 1e-8) continue;
      seen.add(row.name);
      if (!present.has(row.name)) present.set(row.name, []);
      present.get(row.name).push({ T, n: row.polygon.length });
    }
  }
  const built = [];
  for (const name of present.keys()) {
    const groups = [];
    for (const sample of present.get(name)) {
      const prev = groups[groups.length - 1];
      if (!prev || prev.n !== sample.n || sample.T - prev.hi > 0.015) groups.push({ n: sample.n, lo: sample.T, hi: sample.T });
      else prev.hi = sample.T;
    }
    for (let gi = 0; gi < groups.length; gi += 1) {
      const group = groups[gi];
      const prevG = groups[gi - 1];
      const nextG = groups[gi + 1];
      // 顶点数只在一个温度上不同时，向两侧各搜 0.012 会跳过这个洞，把同一档接成两截，中间留下空隙。
      const loOut = prevG ? prevG.hi : Math.max(0, group.lo - 0.012);
      const hiOut = nextG ? nextG.lo : Math.min(1, group.hi + 0.012);
      const tLo = group.lo <= 0 ? 0 : edgeOf(model, name, group.n, group.lo, Math.max(loOut, group.lo - 0.012));
      const tHi = group.hi >= 1 ? 1 : edgeOf(model, name, group.n, group.hi, Math.min(hiOut, group.hi + 0.012));
      const temps = volumeTemps(model).filter((t) => t > tLo + 1e-6 && t < tHi - 1e-6);
      temps.unshift(tLo);
      temps.push(tHi);
      const rings = [];
      for (const t of temps) {
        const poly = polyOf(model, name, t, group.n) || polyOf(model, name, Math.min(tHi, Math.max(tLo, t + (t === tLo ? 1e-4 : -1e-4))), group.n);
        if (!poly) continue;
        const ring = ringAt(poly, t);
        rings.push(rings.length ? alignRing(rings[rings.length - 1], ring, true) : ring);
      }
      const shell = { name, id: name, opacityRole: 'volume', rings, len: group.n };
      if (SEAMLESS.has(model.id)) {
        shell.caps = { lo: !(prevG && group.lo - prevG.hi <= 0.015), hi: !(nextG && nextG.lo - group.hi <= 0.015), tracks: true };
      }
      if (rings.length >= 2) built.push(shell);
    }
  }
  return [...others, ...built];
}

// 侧栏温度跨度读这个并集。各壳之间的空隙也算在里面，短一档会直接显示出来。
// 四相平面不是体积壳。它的温度就是 te 这一点，不读会落到「归一化温度」。
export function volumeTemperatureSpan(shells, name) {
  let lo = Infinity;
  let hi = -Infinity;
  let any = false;
  for (const shell of shells) {
    if (shell.name !== name) continue;
    if (shell.opacityRole !== 'volume' && shell.opacityRole !== 'plane') continue;
    any = true;
    for (const ring of shell.rings) {
      for (const point of ring) {
        lo = Math.min(lo, point[2]);
        hi = Math.max(hi, point[2]);
      }
    }
  }
  return any ? [lo, hi] : null;
}

// 图例、截面、冷却文字用同一套相名。反应式留着箭头，不再拆成带空格的相加。
export function legendTitle(name) {
  return phaseName(name);
}

export function formatVolumeTemperature(span) {
  if (!span) return '';
  const lo = span[0].toFixed(2);
  const hi = span[1].toFixed(2);
  return lo === hi ? lo : `${lo}–${hi}`;
}

const FAN_CORNER = { 'L+α': A, 'L+β': B, 'L+γ': C };

// 互不溶的 L+X 是从纯角发出的结线扇。图 8.13 画的就是它，杠杆也走这些线（fanLever）。
export function liquidFanTies(row, spacing = 0.03) {
  const corner = FAN_CORNER[row.name];
  if (!corner) return [];
  const chain = row.polygon.filter((p) => !sameComp(p, corner));
  const ties = [];
  let next = spacing / 2;
  for (let i = 1; i < chain.length; i += 1) {
    const [ax, ay] = toXY(chain[i - 1]);
    const [bx, by] = toXY(chain[i]);
    const length = Math.hypot(bx - ax, by - ay);
    for (; next <= length; next += spacing) ties.push([corner, mixPoint(chain[i - 1], chain[i], next / length)]);
    next -= length;
  }
  return ties;
}

// 互不溶和有限互溶投影的液相等温线，直接取 L 与 L+X 的公共液相弧。低分辨率网格追踪在角区和谷线附近会断线。
export function liquidArcs(model) {
  return (model.isotherms || []).flatMap((t) => {
    const rows = horizontal(model, t);
    return ['L+α', 'L+β', 'L+γ'].flatMap((name) => liquidusRuns(rows, name)
      .filter((run) => run.length >= 2)
      .map((run) => ({ t, line: run.map(toXY) })));
  });
}

// 有限互溶投影上的固相单变量线（二元共晶最大固溶度点到四相共晶固溶度顶点 a、b、c）。
// 注意：a、b、c 单独导出而不放进 featureMarks.points，避免与 B=10% 截面距离约束冲突。
export function limitedSolidusRidges(model) {
  if (model?.id !== 'limited') return { ridges: [], corners: [] };
  const ridges = [];
  for (const key of ['ab', 'bc', 'ca']) {
    const edge = LIM_SPEC.edges[key];
    const geom = EDGE_GEOM[key];
    for (const [side, phase] of [['from', geom.fromName], ['to', geom.toName]]) {
      ridges.push({
        key: `${key}-${side}`,
        phase,
        from: solPoint(LIM_SPEC, key, side, edge.t),
        to: LIM_SPEC.tieTe[phase].slice(),
        zFrom: edge.t,
        zTo: LIM_SPEC.te,
      });
    }
  }
  const corners = [
    { w: LIM_SPEC.tieTe.α.slice(), text: 'a', phase: 'α' },
    { w: LIM_SPEC.tieTe.β.slice(), text: 'b', phase: 'β' },
    { w: LIM_SPEC.tieTe.γ.slice(), text: 'c', phase: 'γ' },
  ];
  return { ridges, corners };
}

export function shells(model, regionId, n = 2) {
  const item = model.regions.find((row) => row.id === regionId);
  if (!item?.recipe) return [];
  const [t0, t1] = item.range;
  const count = item.exact ? 1 : n;
  const rings = [];
  for (let i = 0; i < count; i += 1) {
    const t = count === 1 ? t0 : t0 + ((t1 - t0) * i) / (count - 1);
    rings.push(polygonFor(item.recipe, t).map((w) => {
      const [x, y] = toXY(w);
      return [x, y, t];
    }));
  }
  return rings;
}
