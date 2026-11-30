import { cartesian, cellVolume, gcdAll, len, wrap01 } from './geom.js';

const CUBIC = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

export function hcpVectors(a = 1, coverA = Math.sqrt(8 / 3)) {
  const c = a * coverA;
  return [[a, 0, 0], [-a / 2, (a * Math.sqrt(3)) / 2, 0], [0, 0, c]];
}

function dedup(pts, eps = 1e-6) {
  const out = [];
  for (const p of pts) {
    const w = p.map(wrap01);
    if (!out.some((q) => q.every((v, i) => Math.abs(v - w[i]) < eps))) out.push(w);
  }
  return out;
}

function images(basis) {
  const out = [];
  for (const b of basis) {
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) {
        for (let k = -1; k <= 1; k++) out.push([b[0] + i, b[1] + j, b[2] + k]);
      }
    }
  }
  return out;
}

export function neighborDistances(basis, vectors) {
  const origin = basis[0];
  const dists = [];
  for (const f of images(basis)) {
    const d = len(cartesian([f[0] - origin[0], f[1] - origin[1], f[2] - origin[2]], vectors));
    if (d < 1e-6) continue;
    if (!dists.some((x) => Math.abs(x - d) < 1e-4)) dists.push(d);
  }
  dists.sort((a, b) => a - b);
  return dists;
}

export function coordination(basis, vectors, factor) {
  const origin = basis[0];
  const nn = neighborDistances(basis, vectors)[0];
  let n = 0;
  for (const f of images(basis)) {
    const d = len(cartesian([f[0] - origin[0], f[1] - origin[1], f[2] - origin[2]], vectors));
    if (d > 1e-6 && d <= nn * factor + 1e-6) n += 1;
  }
  return n;
}

function cubicFamily(v) {
  const scaled = v.map((x) => Math.round(x * 12));
  const g = gcdAll(scaled);
  const idx = scaled.map((x) => Math.round(x / g));
  const a = idx.map(Math.abs).sort((p, q) => p - q);
  if (a[0] === 0 && a[1] === 0) return '⟨100⟩';
  if (a[0] === 0 && a[1] === a[2]) return '⟨110⟩';
  if (a[0] === a[1] && a[1] === a[2]) return '⟨111⟩';
  return `⟨${idx.join('')}⟩`;
}

export function voidShells(site, basis, vectors, R) {
  const groups = [];
  for (const f of images(basis)) {
    const delta = [f[0] - site[0], f[1] - site[1], f[2] - site[2]];
    const d = len(cartesian(delta, vectors));
    if (d < 1e-6) continue;
    let g = groups.find((row) => Math.abs(row.d - d) < 1e-4);
    if (!g) {
      g = { d, sample: delta };
      groups.push(g);
    }
  }
  groups.sort((a, b) => a.d - b.d);
  return groups.map((g) => ({
    family: cubicFamily(g.sample),
    ratio: (g.d - R) / R,
    d: g.d,
  }));
}

export function planarDensity(basis, vectors, normal) {
  const n = normal.map((v, i, arr) => v / Math.hypot(...arr));
  const radius = 3.4;
  const seen = new Set();
  let count = 0;
  for (let i = -5; i <= 5; i++) {
    for (let j = -5; j <= 5; j++) {
      for (let k = -5; k <= 5; k++) {
        for (const b of basis) {
          const p = cartesian([b[0] + i, b[1] + j, b[2] + k], vectors);
          const key = p.map((v) => v.toFixed(4)).join(',');
          if (seen.has(key)) continue;
          const height = Math.abs(p[0] * n[0] + p[1] * n[1] + p[2] * n[2]);
          if (height > 1e-4) continue;
          if (Math.hypot(p[0], p[1], p[2]) <= radius) {
            seen.add(key);
            count += 1;
          }
        }
      }
    }
  }
  return count / (Math.PI * radius * radius);
}

function bestPlane(basis, vectors, candidates) {
  let best = candidates[0];
  let bestD = -1;
  for (const c of candidates) {
    const d = planarDensity(basis, vectors, c.normal);
    if (d > bestD) {
      bestD = d;
      best = c;
    }
  }
  return best.label;
}

// u + v + t = 0，横线在 2 上。
export const HCP_CLOSE_PACKED_DIRECTION = '⟨112̅0⟩';

function hcpFamily(frac) {
  const u = 2 * frac[0] - frac[1];
  const v = 2 * frac[1] - frac[0];
  const t = -(u + v);
  const rough = [u, v, t].map((x) => Math.round(x * 6));
  const g = gcdAll(rough) || 1;
  const idx = rough.map((x) => Math.round(x / g));
  const abs = idx.map(Math.abs).sort((a, b) => a - b);
  if (abs[0] === 1 && abs[1] === 1 && abs[2] === 2) return HCP_CLOSE_PACKED_DIRECTION;
  if (abs[0] === 0 && abs[1] === 0) return '⟨0001⟩';
  return `⟨${idx.join(',')}⟩`;
}

function closePackedDirection(kind, basis, vectors, nn) {
  const origin = basis[0];
  const options = [];
  for (const f of images(basis)) {
    const delta = [f[0] - origin[0], f[1] - origin[1], f[2] - origin[2]];
    if (Math.abs(len(cartesian(delta, vectors)) - nn) < 1e-4) options.push(delta);
  }
  if (kind === 'hcp') {
    const basal = options.filter((f) => Math.abs(f[2]) < 1e-6);
    return hcpFamily(basal[0] || options[0]);
  }
  return cubicFamily(options[0]);
}

function fccTet() {
  const s = [];
  for (const x of [0.25, 0.75]) for (const y of [0.25, 0.75]) for (const z of [0.25, 0.75]) s.push([x, y, z]);
  return s;
}
function fccOct() {
  return [[0.5, 0.5, 0.5], [0.5, 0, 0], [0, 0.5, 0], [0, 0, 0.5]];
}
function bccTet() {
  return dedup([
    [0.5, 0.25, 0], [0.5, 0.75, 0], [0.25, 0.5, 0], [0.75, 0.5, 0],
    [0.5, 0, 0.25], [0.5, 0, 0.75], [0.25, 0, 0.5], [0.75, 0, 0.5],
    [0, 0.5, 0.25], [0, 0.5, 0.75], [0, 0.25, 0.5], [0, 0.75, 0.5],
  ]);
}
function bccOct() {
  return [[0.5, 0.5, 0], [0.5, 0, 0.5], [0, 0.5, 0.5], [0.5, 0, 0], [0, 0.5, 0], [0, 0, 0.5]];
}

const HCP_BASIS = [[0, 0, 0], [2 / 3, 1 / 3, 1 / 2]];
const HCP_OCT = [[1 / 3, 2 / 3, 1 / 4], [1 / 3, 2 / 3, 3 / 4]];
const HCP_TET = [[0, 0, 3 / 8], [0, 0, 5 / 8], [2 / 3, 1 / 3, 1 / 8], [2 / 3, 1 / 3, 7 / 8]];
const PRISM_SHIFT = [[0, 0, 0], [-1, 0, 0], [-1, -1, 0]];

export function expandPrism(sites) {
  const out = [];
  for (const site of sites) {
    for (const shift of PRISM_SHIFT) {
      const point = [site[0] + shift[0], site[1] + shift[1], site[2] + shift[2]];
      if (!out.some((other) => other.every((value, index) => Math.abs(value - point[index]) < 1e-6))) out.push(point);
    }
  }
  return out;
}

function modelOf(type, a) {
  if (type === 'bcc') {
    return {
      basis: [[0, 0, 0], [0.5, 0.5, 0.5]],
      vectors: CUBIC.map((v) => v.map((x) => x * a)),
      oct: bccOct(),
      tet: bccTet(),
      planes: [
        { label: '{100}', normal: [1, 0, 0] },
        { label: '{110}', normal: [1, 1, 0] },
        { label: '{111}', normal: [1, 1, 1] },
      ],
    };
  }
  if (type === 'fcc') {
    return {
      basis: [[0, 0, 0], [0.5, 0.5, 0], [0.5, 0, 0.5], [0, 0.5, 0.5]],
      vectors: CUBIC.map((v) => v.map((x) => x * a)),
      oct: fccOct(),
      tet: fccTet(),
      planes: [
        { label: '{100}', normal: [1, 0, 0] },
        { label: '{110}', normal: [1, 1, 0] },
        { label: '{111}', normal: [1, 1, 1] },
      ],
    };
  }
  if (type === 'hcp') {
    return {
      basis: HCP_BASIS,
      vectors: hcpVectors(a),
      oct: HCP_OCT,
      tet: HCP_TET,
      planes: [
        { label: '(0001)', normal: [0, 0, 1] },
        { label: '(10-10)', normal: [Math.sqrt(3) / 2, 0.5, 0] },
        { label: '(11-20)', normal: [1, 0, 0] },
      ],
      prism: true,
    };
  }
  throw new Error(`未知点阵 ${type}`);
}

export function latticeModel(type, a = 1) {
  const m = modelOf(type, a);
  const shells = neighborDistances(m.basis, m.vectors);
  const nn = shells[0];
  const R = nn / 2;
  const octShells = voidShells(m.oct[0], m.basis, m.vectors, R);
  const tetShells = voidShells(m.tet[0], m.basis, m.vectors, R);
  const atoms = m.prism ? expandPrism(m.basis) : m.basis;
  const oct = m.prism ? expandPrism(m.oct) : m.oct;
  const tet = m.prism ? expandPrism(m.tet) : m.tet;
  const primVol = cellVolume(m.vectors);
  const apf = (m.basis.length * (4 / 3) * Math.PI * R ** 3) / primVol;
  return {
    type,
    a,
    basis: m.basis,
    vectors: m.vectors,
    oct,
    tet,
    shells,
    nn,
    R,
    cn: coordination(m.basis, m.vectors, 1.1),
    atoms: atoms.length,
    nOct: oct.length,
    nTet: tet.length,
    rOct: octShells,
    rTet: tetShells[0].ratio,
    apf,
    plane: bestPlane(m.basis, m.vectors, m.planes),
    direction: closePackedDirection(type, m.basis, m.vectors, nn),
  };
}

export const DISPLAY_RADIUS = { min: 0.26, max: 0.48, step: 0.01, value: 0.34 };

// ch02 L630 把 (2−√3)/√3 ≈ 0.1547 截成 0.154，不四舍五入。
export function bccOctahedral100Text(ratio) {
  return (Math.floor(Number(ratio) * 1000 + 1e-9) / 1000).toFixed(3);
}

export const SHARE = {
  fcc: {
    atoms: [{ n: 8, w: 1 / 8 }, { n: 6, w: 1 / 2 }],
    oct: [{ n: 1, w: 1 }, { n: 12, w: 1 / 4 }],
    tet: [{ n: 8, w: 1 }],
  },
  bcc: {
    atoms: [{ n: 8, w: 1 / 8 }, { n: 1, w: 1 }],
    oct: [{ n: 6, w: 1 / 2 }, { n: 12, w: 1 / 4 }],
    tet: [{ n: 24, w: 1 / 2 }],
  },
  hcp: {
    atoms: [{ n: 12, w: 1 / 6 }, { n: 2, w: 1 / 2 }, { n: 3, w: 1 }],
    oct: [{ n: 6, w: 1 }],
    tet: [{ n: 12, w: 1 / 3 }, { n: 8, w: 1 }],
  },
};

function partSum(parts) {
  return parts.reduce((sum, part) => sum + part.n * part.w, 0);
}

function vsub(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function vscale(a, s) {
  return [a[0] * s, a[1] * s, a[2] * s];
}

function vdot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function vlen(a) {
  return Math.hypot(a[0], a[1], a[2]);
}

function vnorm(a) {
  return vscale(a, 1 / vlen(a));
}

function apart(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

export function coordinationEdges(center, neighbors) {
  const pairs = [];
  for (let a = 0; a < neighbors.length; a++) {
    for (let b = a + 1; b < neighbors.length; b++) {
      const left = vnorm(vsub(neighbors[a], center));
      const right = vnorm(vsub(neighbors[b], center));
      if (vdot(left, right) < -0.85) continue;
      const delta = vsub(neighbors[a], neighbors[b]);
      pairs.push({ a, b, distance: vdot(delta, delta) });
    }
  }
  pairs.sort((left, right) => left.distance - right.distance);
  const edgeCount = neighbors.length === 4 ? 6 : 12;
  return pairs.slice(0, edgeCount).map(({ a, b }) => [neighbors[a], neighbors[b]]);
}

function uniqueFrac(sites) {
  const seen = new Set();
  return sites.filter((site) => {
    const key = site.map((value) => value.toFixed(3)).join('-');
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function cubeCorners() {
  return [
    [0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0],
    [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1],
  ];
}

function cubicFaceCenters() {
  return [
    [0.5, 0.5, 0], [0.5, 0.5, 1],
    [0.5, 0, 0.5], [0.5, 1, 0.5],
    [0, 0.5, 0.5], [1, 0.5, 0.5],
  ];
}

function cubicEdgeCenters() {
  const sites = [];
  for (const fixedA of [0, 1]) {
    for (const fixedB of [0, 1]) {
      sites.push([0.5, fixedA, fixedB], [fixedA, 0.5, fixedB], [fixedA, fixedB, 0.5]);
    }
  }
  return uniqueFrac(sites);
}

function bccTetraSites() {
  const sites = [];
  for (const boundary of [0, 1]) {
    for (const quarter of [0.25, 0.75]) {
      sites.push(
        [0.5, quarter, boundary], [quarter, 0.5, boundary],
        [boundary, 0.5, quarter], [boundary, quarter, 0.5],
        [0.5, boundary, quarter], [quarter, boundary, 0.5],
      );
    }
  }
  return uniqueFrac(sites);
}

function fccTetraSites() {
  const sites = [];
  for (const x of [0.25, 0.75]) {
    for (const y of [0.25, 0.75]) {
      for (const z of [0.25, 0.75]) sites.push([x, y, z]);
    }
  }
  return sites;
}

function toVisualCube(frac) {
  return frac.map((value) => (value - 0.5) * 2);
}

function cubicHosts(basis) {
  const out = [];
  for (let i = -2; i <= 2; i++) {
    for (let j = -2; j <= 2; j++) {
      for (let k = -2; k <= 2; k++) {
        for (const site of basis) out.push([site[0] + i, site[1] + j, site[2] + k]);
      }
    }
  }
  return out;
}

function nearestUnique(origin, points, count) {
  const ranked = points
    .map((point) => ({ point, d: apart(origin, point) }))
    .sort((a, b) => a.d - b.d);
  const unique = [];
  for (const item of ranked) {
    if (unique.length >= count) break;
    if (item.d < 1e-8) continue;
    if (unique.some((kept) => apart(kept, item.point) < 1e-6)) continue;
    unique.push(item.point);
  }
  return unique;
}

function minPlaneGap(hosts, origin, normal) {
  const n = vnorm(normal);
  const pts = hosts.filter((point) => Math.abs(vdot(vsub(point, origin), n)) < 1e-4);
  let best = Infinity;
  for (let i = 0; i < pts.length; i++) {
    for (let j = i + 1; j < pts.length; j++) {
      const gap = apart(pts[i], pts[j]);
      if (gap > 1e-4 && gap < best) best = gap;
    }
  }
  return best;
}

function minLineGap(hosts, origin, direction) {
  const axis = vnorm(direction);
  const along = [];
  for (const point of hosts) {
    const delta = vsub(point, origin);
    const proj = vdot(delta, axis);
    const perp = vlen(vsub(delta, vscale(axis, proj)));
    if (perp < 1e-4) along.push(proj);
  }
  along.sort((a, b) => a - b);
  let best = Infinity;
  for (let i = 1; i < along.length; i++) {
    const gap = along[i] - along[i - 1];
    if (gap > 1e-4 && gap < best) best = gap;
  }
  return best;
}

function cubeEdges(visualCorners) {
  const index = [
    [0, 1], [1, 3], [3, 2], [2, 0],
    [4, 5], [5, 7], [7, 6], [6, 4],
    [0, 4], [1, 5], [2, 6], [3, 7],
  ];
  return index.map(([a, b]) => [visualCorners[a], visualCorners[b]]);
}

function outlineRecord(at, hosts, count, toVisual) {
  const neighbors = nearestUnique(at, hosts, count);
  return {
    at,
    neighbors,
    visualAt: toVisual(at),
    visualNeighbors: neighbors.map(toVisual),
  };
}

function shareOf(type) {
  const row = SHARE[type];
  return {
    atoms: partSum(row.atoms),
    oct: partSum(row.oct),
    tet: partSum(row.tet),
  };
}

function cubicFigure(type) {
  const corners = cubeCorners();
  const faces = cubicFaceCenters();
  const edges = cubicEdgeCenters();
  const basis = type === 'bcc' ? [[0, 0, 0], [0.5, 0.5, 0.5]] : [[0, 0, 0], [0.5, 0.5, 0], [0.5, 0, 0.5], [0, 0.5, 0.5]];
  const centers = type === 'bcc' ? [[0.5, 0.5, 0.5]] : faces;
  const octa = type === 'bcc' ? [...faces, ...edges] : [[0.5, 0.5, 0.5], ...edges];
  const tetra = type === 'bcc' ? bccTetraSites() : fccTetraSites();
  const outlineOcta = type === 'bcc' ? [[0.5, 0.5, 0], [0.5, 0, 0]] : [[0.5, 0.5, 0.5], [0.5, 0, 0]];
  const outlineTetra = type === 'bcc' ? [[0.5, 0.25, 0], [0.25, 0.5, 0]] : [[0.25, 0.25, 0.25], [0.75, 0.75, 0.75]];
  const hosts = cubicHosts(basis);
  const plane = type === 'fcc'
    ? [[1, 0, 0], [0, 1, 0], [0, 0, 1]]
    : [[0, 0, 0], [1, 1, 0], [1, 1, 1], [0, 0, 1]];
  const direction = type === 'fcc' ? [[0, 1, 0], [1, 0, 0]] : [[0, 0, 0], [1, 1, 1]];
  const planeGap = type === 'fcc'
    ? minPlaneGap(hosts, [1, 0, 0], [1, 1, 1])
    : minPlaneGap(hosts, [0, 0, 0], [1, -1, 0]);
  const directionGap = type === 'fcc'
    ? minLineGap(hosts, [0, 1, 0], [1, -1, 0])
    : minLineGap(hosts, [0, 0, 0], [1, 1, 1]);
  const visualCorners = corners.map(toVisualCube);
  return {
    vertices: corners.map(toVisualCube),
    centers: centers.map(toVisualCube),
    octaSites: octa.map(toVisualCube),
    tetraSites: tetra.map(toVisualCube),
    tetraFrac: type === 'fcc' ? tetra : [],
    outlines: {
      octa: outlineOcta.map((at) => outlineRecord(at, hosts, 6, toVisualCube)),
      tetra: outlineTetra.map((at) => outlineRecord(at, hosts, 4, toVisualCube)),
    },
    plane: plane.map(toVisualCube),
    direction: { from: toVisualCube(direction[0]), to: toVisualCube(direction[1]) },
    cellEdges: cubeEdges(visualCorners),
    planeGap,
    directionGap,
    floorZ: -1.22,
    cameraDistance: 6.75,
  };
}

function hcpCrystal(frac) {
  const layer = Math.sqrt(2 / 3);
  const point = cartesian(frac, hcpVectors(1));
  return [point[0], point[1], point[2] - layer];
}

function hcpInPrism(sites) {
  const layer = Math.sqrt(2 / 3);
  const out = [];
  for (let i = -3; i <= 3; i++) {
    for (let j = -3; j <= 3; j++) {
      for (let k = -1; k <= 2; k++) {
        for (const site of sites) {
          const placed = hcpCrystal([site[0] + i, site[1] + j, site[2] + k]);
          if (Math.hypot(placed[0], placed[1]) > 1 + 1e-4) continue;
          if (Math.abs(placed[2]) > layer + 1e-4) continue;
          if (!out.some((other) => apart(other, placed) < 1e-4)) out.push(placed);
        }
      }
    }
  }
  return out;
}

function hcpHosts() {
  const hosts = [];
  for (let i = -4; i <= 4; i++) {
    for (let j = -4; j <= 4; j++) {
      for (let k = -4; k <= 4; k++) {
        for (const site of HCP_BASIS) hosts.push(hcpCrystal([site[0] + i, site[1] + j, site[2] + k]));
      }
    }
  }
  return hosts;
}

function byAngle(points) {
  return [...points].sort((a, b) => Math.atan2(a[1], a[0]) - Math.atan2(b[1], b[0]));
}

function hcpFigure() {
  const layer = Math.sqrt(2 / 3);
  const scale = 1.32;
  const atoms = hcpInPrism(HCP_BASIS);
  const vertices = atoms.filter((point) => Math.hypot(point[0], point[1]) > 0.8);
  const centers = atoms.filter((point) => Math.hypot(point[0], point[1]) <= 0.8);
  const bottom = byAngle(vertices.filter((point) => point[2] < 0));
  const top = byAngle(vertices.filter((point) => point[2] > 0));
  const hosts = hcpHosts();
  const cellEdges = [];
  for (let index = 0; index < bottom.length; index++) {
    const next = (index + 1) % bottom.length;
    cellEdges.push([bottom[index], bottom[next]], [top[index], top[next]], [bottom[index], top[index]]);
  }
  const grow = (point) => vscale(point, scale);
  const wire = (frac, count) => outlineRecord(hcpCrystal(frac), hosts, count, grow);
  return {
    vertices: vertices.map(grow),
    centers: centers.map(grow),
    octaSites: hcpInPrism(HCP_OCT).map(grow),
    tetraSites: hcpInPrism(HCP_TET).map(grow),
    tetraFrac: [],
    outlines: {
      octa: [[1 / 3, 2 / 3, 1 / 4], [-2 / 3, -1 / 3, 3 / 4]].map((frac) => wire(frac, 6)),
      tetra: [[2 / 3, 1 / 3, 1 / 8], [0, 0, 3 / 8], [0, 0, 5 / 8], [-1 / 3, 1 / 3, 7 / 8]].map((frac) => wire(frac, 4)),
    },
    plane: bottom.map(grow),
    direction: { from: grow(hcpCrystal([-1, 0, 0])), to: grow(hcpCrystal([1, 0, 0])) },
    cellEdges: cellEdges.map(([a, b]) => [grow(a), grow(b)]),
    planeGap: minPlaneGap(hosts, [0, 0, -layer], [0, 0, 1]),
    directionGap: minLineGap(hosts, [0, 0, -layer], [1, 0, 0]),
    floorZ: -layer * scale - 0.28,
    cameraDistance: 7.75,
    ca: Math.sqrt(8 / 3),
  };
}

export function latticeFigure(type, displayRadius = DISPLAY_RADIUS.value) {
  const metrics = latticeModel(type, 1);
  const drawn = type === 'hcp' ? hcpFigure() : cubicFigure(type);
  return {
    ...drawn,
    displayRadius,
    ca: drawn.ca ?? null,
    nn: metrics.nn,
    metrics,
    share: shareOf(type),
    counts: {
      vertices: drawn.vertices.length,
      centers: drawn.centers.length,
      octaSites: drawn.octaSites.length,
      tetraSites: drawn.tetraSites.length,
    },
  };
}
