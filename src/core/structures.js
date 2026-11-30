import { cartesian, solve3, wrap01 } from './geom.js';

const PHI = (1 + Math.sqrt(5)) / 2;

export function wrapKey(p) {
  return p.map((v) => {
    let w = wrap01(v);
    if (w > 1 - 1e-8) w = 0;
    return w.toFixed(6);
  }).join(',');
}

export function dedup(atoms) {
  const seen = new Set();
  const out = [];
  for (const atom of atoms) {
    const key = `${atom.el}|${wrapKey(atom.frac)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ el: atom.el, frac: atom.frac.map(wrap01).map((v) => (v > 1 - 1e-8 ? 0 : v)) });
  }
  return out;
}

const FCC = [[0, 0, 0], [0.5, 0.5, 0], [0.5, 0, 0.5], [0, 0.5, 0.5]];

function plus(a, b) {
  return a.map((v, i) => v + b[i]);
}

function fccOf(el, origins) {
  const atoms = [];
  for (const origin of origins) {
    for (const t of FCC) atoms.push({ el, frac: plus(origin, t) });
  }
  return dedup(atoms);
}

function cubic(a = 1) {
  return [[a, 0, 0], [0, a, 0], [0, 0, a]];
}

function hex(a, c) {
  return [[a, 0, 0], [-a / 2, (a * Math.sqrt(3)) / 2, 0], [0, 0, c]];
}

function imagesOf(atom, other, vectors) {
  const found = [];
  for (let i = -1; i <= 1; i += 1) {
    for (let j = -1; j <= 1; j += 1) {
      for (let k = -1; k <= 1; k += 1) {
        if (other === atom && i === 0 && j === 0 && k === 0) continue;
        const f = [other.frac[0] + i - atom.frac[0], other.frac[1] + j - atom.frac[1], other.frac[2] + k - atom.frac[2]];
        const d = Math.hypot(...cartesian(f, vectors));
        if (d > 1e-8) found.push(d);
      }
    }
  }
  return found;
}

export function coordination(atoms, vectors, { factor = 1.1, opposite = false } = {}) {
  return atoms.map((atom) => {
    const distances = [];
    for (const other of atoms) {
      if (opposite && other.el === atom.el) continue;
      distances.push(...imagesOf(atom, other, vectors));
    }
    const dmin = Math.min(...distances);
    return { el: atom.el, n: distances.filter((d) => d <= dmin * factor + 1e-6).length, dmin };
  });
}

// reach：各元素在无限晶体里的最近距离。画闭合晶胞时必须给，否则角上缺邻居的原子会把次近邻连成键。
export function stickBonds(atoms, { ionic = false, factor = 1.1, reach } = {}) {
  const nearest = atoms.map((atom) => reach?.[atom.el] ?? Infinity);
  const rows = [];
  for (let i = 0; i < atoms.length; i += 1) {
    for (let j = i + 1; j < atoms.length; j += 1) {
      if (ionic && atoms[i].el === atoms[j].el) continue;
      const d = Math.hypot(
        atoms[j].at[0] - atoms[i].at[0],
        atoms[j].at[1] - atoms[i].at[1],
        atoms[j].at[2] - atoms[i].at[2],
      );
      if (d <= 1e-6) continue;
      if (d < nearest[i]) nearest[i] = d;
      if (d < nearest[j]) nearest[j] = d;
      rows.push([i, j, d]);
    }
  }
  return rows
    .filter(([i, j, d]) => d <= nearest[i] * factor + 1e-4 || d <= nearest[j] * factor + 1e-4)
    .map(([i, j]) => [i, j]);
}

export function cnSummary(rows) {
  const out = {};
  for (const row of rows) {
    out[row.el] = out[row.el] || [];
    out[row.el].push(row.n);
  }
  for (const el of Object.keys(out)) {
    const vals = [...new Set(out[el])];
    out[el] = vals.length === 1 ? vals[0] : vals;
  }
  return out;
}

export function neighborShells(model, el, partner) {
  const atom = model.atoms.find((row) => row.el === el);
  return shellsFrom(atom, model.atoms, model.vectors, partner);
}

function shellsFrom(atom, atoms, vectors, partner) {
  const groups = [];
  for (const other of atoms) {
    if (partner && other.el !== partner) continue;
    for (const d of imagesOf(atom, other, vectors)) {
      let g = groups.find((row) => Math.abs(row.d - d) / d < 1e-4);
      if (!g) {
        g = { d, n: 0 };
        groups.push(g);
      }
      g.n += 1;
    }
  }
  groups.sort((a, b) => a.d - b.d);
  return groups;
}

export function diamondModel(bondNm = 0.154) {
  const atoms = fccOf('C', [[0, 0, 0], [0.25, 0.25, 0.25]]);
  const a = (bondNm * 4) / Math.sqrt(3);
  return { atoms, vectors: cubic(a), bondOverA: Math.sqrt(3) / 4, a };
}

export function csclModel() {
  const atoms = dedup([
    { el: 'Cl', frac: [0, 0, 0] },
    { el: 'Cs', frac: [0.5, 0.5, 0.5] },
  ]);
  return { atoms, vectors: cubic(1), radii: { Cs: 0.169, Cl: 0.181 } };
}

export function naclModel() {
  return { atoms: [...fccOf('Cl', [[0, 0, 0]]), ...fccOf('Na', [[0.5, 0, 0]])], vectors: cubic(1) };
}

export function zincblendeModel() {
  return { atoms: [...fccOf('S', [[0, 0, 0]]), ...fccOf('Zn', [[0.25, 0.25, 0.25]])], vectors: cubic(1) };
}

export function wurtziteModel(zn) {
  const sites = zn || [[0, 0, 3 / 8], [2 / 3, 1 / 3, 7 / 8]];
  const atoms = dedup([
    { el: 'S', frac: [0, 0, 0] },
    { el: 'S', frac: [2 / 3, 1 / 3, 0.5] },
    { el: 'Zn', frac: sites[0] },
    { el: 'Zn', frac: sites[1] },
  ]);
  const a = 1;
  return { atoms, vectors: hex(a, a * Math.sqrt(8 / 3)) };
}

export function wurtziteBonds(zn) {
  const model = wurtziteModel(zn);
  const znAtom = model.atoms.find((atom) => atom.el === 'Zn');
  return shellsFrom(znAtom, model.atoms, model.vectors, 'S').slice(0, 2);
}

export function fluoriteModel() {
  const fluorines = [];
  for (const x of [0.25, 0.75]) {
    for (const y of [0.25, 0.75]) {
      for (const z of [0.25, 0.75]) fluorines.push([x, y, z]);
    }
  }
  return { atoms: [...fccOf('Ca', [[0, 0, 0]]), ...dedup(fluorines.map((frac) => ({ el: 'F', frac })))], vectors: cubic(1) };
}

export function rutileModel() {
  const u = 0.3053;
  const atoms = dedup([
    { el: 'Ti', frac: [0, 0, 0] },
    { el: 'Ti', frac: [0.5, 0.5, 0.5] },
    { el: 'O', frac: [u, u, 0] },
    { el: 'O', frac: [-u, -u, 0] },
    { el: 'O', frac: [0.5 + u, 0.5 - u, 0.5] },
    { el: 'O', frac: [0.5 - u, 0.5 + u, 0.5] },
  ]);
  return {
    atoms,
    vectors: [[4.59373, 0, 0], [0, 4.59373, 0], [0, 0, 2.95812]],
    u,
  };
}

const CORUNDUM_OPS = [
  ([x, y, z]) => [x, y, z],
  ([x, y, z]) => [-y, x - y, z],
  ([x, y, z]) => [-x + y, -x, z],
  ([x, y, z]) => [y, x, -z + 0.5],
  ([x, y, z]) => [x - y, -y, -z + 0.5],
  ([x, y, z]) => [-x, -x + y, -z + 0.5],
  ([x, y, z]) => [-x, -y, -z],
  ([x, y, z]) => [y, -x + y, -z],
  ([x, y, z]) => [x - y, x, -z],
  ([x, y, z]) => [-y, -x, z + 0.5],
  ([x, y, z]) => [-x + y, y, z + 0.5],
  ([x, y, z]) => [x, x - y, z + 0.5],
];

export function corundumModel() {
  const a = 4.759;
  const c = 12.991;
  const hexV = hex(a, c);
  const shifts = [[0, 0, 0], [2 / 3, 1 / 3, 1 / 3], [1 / 3, 2 / 3, 2 / 3]];
  const seeds = [
    { el: 'Al', frac: [0, 0, 0.352] },
    { el: 'O', frac: [0.306, 0, 0.25] },
  ];
  const hexAtoms = [];
  for (const seed of seeds) {
    for (const op of CORUNDUM_OPS) {
      const p = op(seed.frac);
      for (const s of shifts) hexAtoms.push({ el: seed.el, frac: plus(p, s) });
    }
  }
  const uniqueHex = dedup(hexAtoms);
  const r1 = cartesian([2 / 3, 1 / 3, 1 / 3], hexV);
  const r2 = cartesian([-1 / 3, 1 / 3, 1 / 3], hexV);
  const r3 = cartesian([-1 / 3, -2 / 3, 1 / 3], hexV);
  const vectors = [r1, r2, r3];
  const primitive = uniqueHex.map((atom) => ({
    el: atom.el,
    frac: solve3(vectors, cartesian(atom.frac, hexV)),
  }));
  return { atoms: dedup(primitive), vectors, hexCount: uniqueHex.length };
}

export function perovskiteModel() {
  const atoms = dedup([
    { el: 'Ca', frac: [0, 0, 0] },
    { el: 'Ti', frac: [0.5, 0.5, 0.5] },
    { el: 'O', frac: [0.5, 0.5, 0] },
    { el: 'O', frac: [0.5, 0, 0.5] },
    { el: 'O', frac: [0, 0.5, 0.5] },
  ]);
  return { atoms, vectors: cubic(1) };
}

function ohMatrices() {
  const perms = [
    [0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0],
  ];
  const mats = [];
  for (const p of perms) {
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const sign = [sx, sy, sz];
          const m = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
          for (let i = 0; i < 3; i += 1) m[i][p[i]] = sign[i];
          mats.push(m);
        }
      }
    }
  }
  return mats;
}

function applyOp(m, t, x) {
  return [0, 1, 2].map((i) => wrap01(m[i][0] * x[0] + m[i][1] * x[1] + m[i][2] * x[2] + t[i]));
}

export function spinelModel() {
  const mg = fccOf('Mg', [[1 / 8, 1 / 8, 1 / 8], [7 / 8, 7 / 8, 7 / 8]]);
  const mgKeys = new Set(mg.map((atom) => wrapKey(atom.frac)));
  const ops = [];
  const quarters = [0, 0.25, 0.5, 0.75];
  for (const m of ohMatrices()) {
    for (const tx of quarters) {
      for (const ty of quarters) {
        for (const tz of quarters) {
          const t = [tx, ty, tz];
          const keeps = mg.every((atom) => mgKeys.has(wrapKey(applyOp(m, t, atom.frac))));
          if (keeps) ops.push({ m, t });
        }
      }
    }
  }
  const orbit = (el, seed) => dedup(ops.map((op) => ({ el, frac: applyOp(op.m, op.t, seed) })));
  const al = orbit('Al', [0.5, 0.5, 0.5]);
  // 这个氧位置只用来画。侧栏不写，课本没有这个数。
  const o = orbit('O', [0.262, 0.262, 0.262]);
  return { atoms: [...mg, ...al, ...o], vectors: cubic(1), ops: ops.length };
}

export function sio4Model(bond = 0.16) {
  const raw = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]];
  const oxygens = raw.map((v) => {
    const n = Math.hypot(...v);
    return { el: 'O', cart: v.map((c) => (c / n) * bond) };
  });
  return { atoms: [{ el: 'Si', cart: [0, 0, 0] }, ...oxygens], molecule: true, bond };
}

export function grapheneModel(a = 1) {
  return {
    atoms: [
      { el: 'C', frac: [0, 0, 0] },
      { el: 'C', frac: [1 / 3, 2 / 3, 0] },
    ],
    vectors: hex(a, 4),
    molecule: true,
  };
}

export function graphiteModel() {
  // 层间距和面内键长只用来画。侧栏不写，课本没有这两个数。
  const a = 0.246;
  const c = 0.67;
  return {
    atoms: [
      { el: 'C', frac: [0, 0, 0.25] },
      { el: 'C', frac: [0, 0, 0.75] },
      { el: 'C', frac: [1 / 3, 2 / 3, 0.25] },
      { el: 'C', frac: [2 / 3, 1 / 3, 0.75] },
    ],
    vectors: hex(a, c),
    a,
    bond: a / Math.sqrt(3),
  };
}

function evenPerms(v) {
  const [x, y, z] = v;
  return [[x, y, z], [z, x, y], [y, z, x]];
}

export function c60Positions() {
  const sets = [
    [0, 1, 3 * PHI],
    [1, 2 + PHI, 2 * PHI],
    [2, 1 + 2 * PHI, PHI],
  ];
  const pts = [];
  for (const base of sets) {
    const signs = base.map((v) => (v === 0 ? [0] : [-v, v]));
    const combos = signs[0].flatMap((x) => signs[1].flatMap((y) => signs[2].map((z) => [x, y, z])));
    for (const combo of combos) {
      for (const p of evenPerms(combo)) pts.push(p);
    }
  }
  const uniq = [];
  for (const p of pts) {
    if (!uniq.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) < 1e-8)) uniq.push(p);
  }
  return uniq;
}

export function c60Graph(points = c60Positions()) {
  const dmin = points.reduce((best, p, i) => {
    for (let j = i + 1; j < points.length; j += 1) {
      const d = Math.hypot(points[j][0] - p[0], points[j][1] - p[1], points[j][2] - p[2]);
      if (d < best) best = d;
    }
    return best;
  }, Infinity);
  const adj = points.map(() => []);
  const bonds = [];
  for (let i = 0; i < points.length; i += 1) {
    for (let j = i + 1; j < points.length; j += 1) {
      const d = Math.hypot(points[j][0] - points[i][0], points[j][1] - points[i][1], points[j][2] - points[i][2]);
      if (d <= dmin * (1 + 1e-6)) {
        adj[i].push(j);
        adj[j].push(i);
        bonds.push(d);
      }
    }
  }
  return { adj, bonds, dmin };
}

function c60Faces(points, adj) {
  const key = (cycle) => {
    const turns = cycle.map((_, i) => cycle.slice(i).concat(cycle.slice(0, i)).join(','));
    const rev = [...cycle].reverse();
    const back = rev.map((_, i) => rev.slice(i).concat(rev.slice(0, i)).join(','));
    return [...turns, ...back].sort()[0];
  };
  const seen = new Set();
  const faces = [];
  for (let u = 0; u < adj.length; u += 1) {
    for (const v of adj[u]) {
      const radial = points[v];
      const incoming = [points[u][0] - points[v][0], points[u][1] - points[v][1], points[u][2] - points[v][2]];
      let w = null;
      let best = Infinity;
      for (const cand of adj[v]) {
        if (cand === u) continue;
        const outgoing = [points[cand][0] - points[v][0], points[cand][1] - points[v][1], points[cand][2] - points[v][2]];
        const cross = [
          incoming[1] * outgoing[2] - incoming[2] * outgoing[1],
          incoming[2] * outgoing[0] - incoming[0] * outgoing[2],
          incoming[0] * outgoing[1] - incoming[1] * outgoing[0],
        ];
        const ang = Math.atan2(
          cross[0] * radial[0] + cross[1] * radial[1] + cross[2] * radial[2],
          incoming[0] * outgoing[0] + incoming[1] * outgoing[1] + incoming[2] * outgoing[2],
        );
        const turn = ang <= 0 ? ang + Math.PI * 2 : ang;
        if (turn < best) {
          best = turn;
          w = cand;
        }
      }
      const cycle = [u, v];
      let prev = u;
      let cur = v;
      let guard = 0;
      while (cur !== u && guard < 12) {
        const rad = points[cur];
        const inc = [points[prev][0] - points[cur][0], points[prev][1] - points[cur][1], points[prev][2] - points[cur][2]];
        let nxt = null;
        let score = Infinity;
        for (const cand of adj[cur]) {
          if (cand === prev) continue;
          const out = [points[cand][0] - points[cur][0], points[cand][1] - points[cur][1], points[cand][2] - points[cur][2]];
          const cross = [
            inc[1] * out[2] - inc[2] * out[1],
            inc[2] * out[0] - inc[0] * out[2],
            inc[0] * out[1] - inc[1] * out[0],
          ];
          const ang = Math.atan2(cross[0] * rad[0] + cross[1] * rad[1] + cross[2] * rad[2], inc[0] * out[0] + inc[1] * out[1] + inc[2] * out[2]);
          const turn = ang <= 0 ? ang + Math.PI * 2 : ang;
          if (turn < score) {
            score = turn;
            nxt = cand;
          }
        }
        prev = cur;
        cur = nxt;
        if (cur !== u) cycle.push(cur);
        guard += 1;
      }
      if (cur === u && cycle.length >= 3) {
        const id = key(cycle);
        if (!seen.has(id)) {
          seen.add(id);
          faces.push(cycle);
        }
      }
    }
  }
  return faces;
}

export function c60Topology(points = c60Positions()) {
  const { adj, bonds } = c60Graph(points);
  const faces = c60Faces(points, adj);
  const pent = faces.filter((f) => f.length === 5).length;
  const hex = faces.filter((f) => f.length === 6).length;
  return {
    v: points.length,
    e: bonds.length,
    f: faces.length,
    pent,
    hex,
    degree: adj.map((row) => row.length),
    bonds,
  };
}

function gcd2(a, b) {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x;
}

// acc 只用来画管。侧栏不写这个键长，课本没有。
export function swcnt(n = 6, m = 6, acc = 0.142) {
  const a = acc * Math.sqrt(3);
  const a1 = [a, 0];
  const a2 = [a / 2, (a * Math.sqrt(3)) / 2];
  const g = gcd2(n, m);
  const dR = (n - m) % (3 * g) === 0 ? 3 * g : g;
  const t1 = (2 * m + n) / dR;
  const t2 = -(2 * n + m) / dR;
  const ch = [n * a1[0] + m * a2[0], n * a1[1] + m * a2[1]];
  const tv = [t1 * a1[0] + t2 * a2[0], t1 * a1[1] + t2 * a2[1]];
  const chLen = Math.hypot(...ch);
  const tLen = Math.hypot(...tv);
  const diameter = chLen / Math.PI;
  const basis = [[0, 0], [(a1[0] + a2[0]) / 3, (a1[1] + a2[1]) / 3]];
  const sheet = [];
  for (let i = -n - 4; i <= n + m + 4; i += 1) {
    for (let j = -m - 4; j <= n + m + 4; j += 1) {
      for (const b of basis) {
        const p = [i * a1[0] + j * a2[0] + b[0], i * a1[1] + j * a2[1] + b[1]];
        const along = (p[0] * ch[0] + p[1] * ch[1]) / chLen;
        const height = (p[0] * tv[0] + p[1] * tv[1]) / tLen;
        if (along >= -1e-8 && along < chLen - 1e-8 && height >= -1e-8 && height < tLen - 1e-8) {
          const theta = (2 * Math.PI * along) / chLen;
          const radius = diameter / 2;
          sheet.push({
            el: 'C',
            cart: [radius * Math.cos(theta), radius * Math.sin(theta), height],
            flat: p,
          });
        }
      }
    }
  }
  return { diameter, atoms: sheet, tLen, dR, t1, t2, acc, a };
}

export function tubeDegree(model) {
  const { atoms, acc } = model;
  return atoms.map((atom) => {
    let n = 0;
    for (const other of atoms) {
      if (other === atom) continue;
      const dz = other.cart[2] - atom.cart[2];
      const wraps = [0, model.tLen, -model.tLen];
      for (const shift of wraps) {
        const d = Math.hypot(other.cart[0] - atom.cart[0], other.cart[1] - atom.cart[1], dz + shift);
        if (Math.abs(d - acc) < 0.02) n += 1;
      }
    }
    return n;
  });
}

export const VIEW_LIMITS = { radiusMin: 0.65, radiusMax: 1.35, defaultRepeat: 2 };

export function tiled(model, n = 1) {
  const seen = new Set();
  const out = [];
  const fold = (v) => {
    let w = v - n * Math.floor(v / n);
    if (w < 1e-8 || w > n - 1e-8) w = 0;
    return w;
  };
  for (let i = 0; i < n; i += 1) {
    for (let j = 0; j < n; j += 1) {
      for (let k = 0; k < n; k += 1) {
        for (const atom of model.atoms) {
          const f = [fold(atom.frac[0] + i), fold(atom.frac[1] + j), fold(atom.frac[2] + k)];
          const key = `${atom.el}|${f.map((v) => v.toFixed(5)).join(',')}`;
          if (seen.has(key)) continue;
          seen.add(key);
          out.push({ el: atom.el, at: cartesian(f, model.vectors) });
        }
      }
    }
  }
  return out;
}

// 把 0 上的原子再放到 n 上，补全角、棱、面。上面的 tiled 按周期折叠，不补。
export function closedCell(model, n = 1) {
  const out = [];
  for (const atom of model.atoms) {
    for (let i = 0; i <= n; i += 1) {
      for (let j = 0; j <= n; j += 1) {
        for (let k = 0; k <= n; k += 1) {
          const f = plus(atom.frac, [i, j, k]);
          if (f.every((v) => v <= n + 1e-8)) out.push({ el: atom.el, frac: f, at: cartesian(f, model.vectors) });
        }
      }
    }
  }
  return out;
}

// 晶胞参数记作 1 时的坐标读法：能约成小分母就写分数。
export function fracText(v) {
  for (const d of [1, 2, 3, 4, 8]) {
    const n = Math.round(v * d);
    if (Math.abs(v - n / d) < 1e-6) return d === 1 ? String(n) : `${n}/${d}`;
  }
  return v.toFixed(3);
}

export const CATALOG = [
  { id: 'diamond', kind: 'atomic', title: '金刚石', formula: 'C', system: '立方', group: 'Fd−3m', z: 8, repeatable: true, mpId: 'mp-66', note: '碳原子按 8−N 规则与 4 个最近邻构成正四面体，C–C 键长 0.154 nm，键角由立方体体对角线确定（109.47°）。' },
  { id: 'graphite', kind: 'atomic', title: '石墨', formula: 'C', system: '六方', group: 'P6₃/mmc（课本未给）', z: 4, repeatable: false, mpId: 'mp-48', note: '层内为 sp² 共价六角网，层间按 ABAB 堆垛。图示为六方晶胞，按顶角、面心、棱心与内部份额合计 4 个碳原子。' },
  { id: 'graphene', kind: 'atomic', title: '石墨烯', formula: 'C', system: '二维', group: '二维六角网', z: 2, repeatable: false, mpId: '', note: '单层六角网，每个碳 3 个邻居，键角 120°。画面是一小片。配位数按带周期边界的原胞计算。' },
  { id: 'c60', kind: 'atomic', title: '富勒烯 C60', formula: 'C60', system: '分子', group: '分子笼', z: 1, repeatable: false, mpId: '', note: '60 个碳围成 12 个五元环和 20 个六元环（课本未给），每个碳连 3 条键。' },
  { id: 'swcnt', kind: 'atomic', title: '碳纳米管', formula: 'C', system: '管', group: '扶手椅 (6,6) 开口单壁', z: 24, repeatable: false, mpId: '', note: '扶手椅型开口单壁管，每个碳三个近邻。画面沿轴向排 6 个平移周期。' },
  { id: 'nacl', kind: 'ionic', title: '氯化钠', formula: 'NaCl', system: '立方', group: 'Fm3m', z: 4, repeatable: true, mpId: 'mp-22862', note: 'Na⁺ 与 Cl⁻ 各自构成面心立方子点阵，彼此平移半个晶胞棱长，配位数均为 6（6:6），标准空间群为 Fm3\u0304m。' },
  { id: 'cscl', kind: 'ionic', title: '氯化铯', formula: 'CsCl', system: '立方', group: 'Pm3m', z: 1, repeatable: true, mpId: 'mp-22865', note: '空间点阵为简单立方而非体心立方。Cl⁻ 位于顶角，Cs⁺ 位于体心，配位数均为 8（8:8），标准空间群为 Pm3\u0304m。' },
  { id: 'zincblende', kind: 'ionic', title: '闪锌矿', formula: 'ZnS', system: '立方', group: 'F43m', z: 4, repeatable: true, mpId: 'mp-10695', note: 'S²⁻ 构成面心立方，Zn²⁺ 占据半数四面体空隙（沿体对角线平移 1/4），配位数均为 4（4:4），标准空间群为 F4\u03043m。' },
  { id: 'wurtzite', kind: 'ionic', title: '纤锌矿', formula: 'ZnS', system: '六方', group: 'P6₃mc', z: 2, repeatable: true, mpId: 'mp-560588', note: 'S²⁻ 按密排六方排列，Zn²⁺ 占据半数四面体空隙：S 在 (0,0,0)、(2/3,1/3,1/2)，Zn 在 (0,0,5/8)、(2/3,1/3,1/8)。理想轴比下四条 Zn–S 键等长。' },
  { id: 'fluorite', kind: 'ionic', title: '萤石', formula: 'CaF₂', system: '立方', group: 'Fm3m', z: 4, repeatable: true, mpId: 'mp-2741', note: 'Ca²⁺ 构成面心立方，F⁻ 填满全部 8 个四面体空隙构成 [FCa₄] 正四面体，配位数 Ca²⁺ 为 8、F⁻ 为 4（8:4），标准空间群为 Fm3\u0304m。' },
  { id: 'rutile', kind: 'ionic', title: '金红石', formula: 'TiO₂', system: '四方', group: 'P4₂/mnm', z: 2, repeatable: true, mpId: 'mp-2657', note: '钛的配位数是 6，氧的配位数是 3。两条钛氧距离不一样，对应课本说的稍有变形，都算进配位数。课本提取稿作 P(4/m)nm，疑丢下标 2。标准写法是 P4₂/mnm（No.136）。' },
  { id: 'corundum', kind: 'ionic', title: '刚玉', formula: 'Al₂O₃', system: '三方', group: 'R3C', z: 2, repeatable: true, mpId: 'mp-1143', note: '画的是菱面体原胞，4 个铝和 6 个氧。铝的配位数是 6，氧的配位数是 4。课本把空间群印成 R3C。' },
  { id: 'perovskite', kind: 'ionic', title: '钙钛矿', formula: 'CaTiO₃', system: '立方', group: 'Pm3m', z: 1, repeatable: true, mpId: 'mp-5827', note: '图示为高温理想立方相（标准空间群 Pm3\u0304m）。Ca²⁺ 配位数 12，Ti⁴⁺ 配位数 6，O²⁻ 配位数 6（2 Ti + 4 Ca，静电价和 2×2/3 + 4×1/6 = 2）。天然 CaTiO₃ 室温为正交晶系（标准空间群 Pnma / Pbnm，No. 62）。' },
  { id: 'spinel', kind: 'ionic', title: '尖晶石', formula: 'MgAl₂O₄', system: '立方', group: 'Fd−3m', z: 8, repeatable: true, mpId: 'mp-3536', note: '镁是四面体配位 4，铝是八面体配位 6。常规晶胞里有 8 个镁、16 个铝、32 个氧。' },
  { id: 'sio4', kind: 'ionic', title: '硅氧四面体', formula: 'SiO₄', system: '分子', group: '孤立四面体', z: 1, repeatable: false, mpId: '', note: '孤立 [SiO₄] 四面体。硅氧平均距离 0.160 nm。O—Si—O 是四面体角。课本写的 145° 是四面体之间的 Si—O—Si，这里不画共顶连接。' },
];

// 页面只展示这 8 种，顺序同《固体结构》笔记。CATALOG 其余条目有测试锁定，留着但不上页面。
export const TYPICAL = [
  { id: 'diamond', lattice: '面心立方点阵', polyhedron: '[CC₄] 正四面体' },
  { id: 'graphite', lattice: '简单六方点阵', polyhedron: '层内平面三角形' },
  { id: 'cscl', lattice: '简单立方点阵', polyhedron: '[CsCl₈] 立方体' },
  { id: 'nacl', lattice: '面心立方点阵', polyhedron: '[NaCl₆] 正八面体' },
  { id: 'zincblende', lattice: '面心立方点阵', polyhedron: '[ZnS₄] 正四面体' },
  { id: 'wurtzite', lattice: '简单六方点阵', polyhedron: '[ZnS₄] 四面体' },
  { id: 'fluorite', lattice: '面心立方点阵', polyhedron: '[CaF₈] 立方体' },
  { id: 'perovskite', lattice: '简单立方点阵', polyhedron: '[TiO₆] 八面体 · [CaO₁₂] 多面体' },
];

export function realize(id) {
  if (id === 'diamond') {
    const m = diamondModel(1);
    return { atoms: m.atoms, vectors: cubic(1) };
  }
  if (id === 'graphite') {
    // 下移 1/4 让碳层落在晶胞的底、腰、顶，闭合后 ABA 看得出来。
    const m = graphiteModel();
    return { ...m, atoms: m.atoms.map(({ el, frac }) => ({ el, frac: [frac[0], frac[1], frac[2] - 0.25] })) };
  }
  if (id === 'graphene') return grapheneModel(0.246);
  if (id === 'c60') return { atoms: c60Positions().map((cart) => ({ el: 'C', cart })), molecule: true };
  if (id === 'swcnt') {
    const tube = swcnt();
    return { atoms: tube.atoms.map(({ el, cart }) => ({ el, cart })), molecule: true, tube };
  }
  if (id === 'nacl') return naclModel();
  if (id === 'cscl') return csclModel();
  if (id === 'zincblende') return zincblendeModel();
  if (id === 'wurtzite') return wurtziteModel([[0, 0, 5 / 8], [2 / 3, 1 / 3, 1 / 8]]);
  if (id === 'fluorite') return fluoriteModel();
  if (id === 'rutile') return rutileModel();
  if (id === 'corundum') return corundumModel();
  if (id === 'perovskite') return perovskiteModel();
  if (id === 'spinel') return spinelModel();
  if (id === 'sio4') return sio4Model();
  throw new Error('未知结构');
}

export function placed(model, n = 1) {
  const atoms = [];
  if (model.atoms[0]?.cart) {
    for (const atom of model.atoms) atoms.push({ el: atom.el, at: atom.cart });
    return atoms;
  }
  for (let i = 0; i < n; i += 1) {
    for (let j = 0; j < n; j += 1) {
      for (let k = 0; k < n; k += 1) {
        for (const atom of model.atoms) {
          atoms.push({ el: atom.el, at: cartesian([atom.frac[0] + i, atom.frac[1] + j, atom.frac[2] + k], model.vectors) });
        }
      }
    }
  }
  return atoms;
}


