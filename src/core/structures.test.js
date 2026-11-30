import { describe, expect, it } from 'vitest';
import { cartesian } from './geom.js';
import {
  CATALOG,
  VIEW_LIMITS,
  TYPICAL,
  c60Topology,
  closedCell,
  cnSummary,
  stickBonds,
  coordination,
  corundumModel,
  fracText,
  csclModel,
  diamondModel,
  fluoriteModel,
  grapheneModel,
  graphiteModel,
  naclModel,
  neighborShells,
  perovskiteModel,
  realize,
  rutileModel,
  sio4Model,
  spinelModel,
  swcnt,
  tiled,
  tubeDegree,
  wurtziteBonds,
  wurtziteModel,
  zincblendeModel,
} from './structures.js';

function cn(model, factor, opposite = false) {
  return cnSummary(coordination(model.atoms, model.vectors, { factor, opposite }));
}

describe('典型结构', () => {
  it('S-01 金刚石 8 个原子、配位 4、键长对应的晶格常数', () => {
    const model = diamondModel(0.154);
    expect(model.atoms).toHaveLength(8);
    expect(cn(model, 1.1).C).toBe(4);
    expect(cn({ ...model, vectors: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] }, 1.1).C).toBe(4);
    expect(model.bondOverA).toBeCloseTo(0.433013, 6);
    expect(model.a).toBeCloseTo(0.355648, 6);
    expect(cn(diamondModel(1), 1.2).C).toBe(4);
    const scaled = diamondModel(1);
    const unit = { atoms: scaled.atoms, vectors: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] };
    const origin = unit.atoms[0];
    const neighbors = [];
    for (const other of unit.atoms) {
      for (let i = -1; i <= 1; i += 1) {
        for (let j = -1; j <= 1; j += 1) {
          for (let k = -1; k <= 1; k += 1) {
            if (other === origin && i === 0 && j === 0 && k === 0) continue;
            const f = [
              other.frac[0] + i - origin.frac[0],
              other.frac[1] + j - origin.frac[1],
              other.frac[2] + k - origin.frac[2],
            ];
            const d = Math.hypot(...cartesian(f, unit.vectors));
            if (Math.abs(d - Math.sqrt(3) / 4) < 1e-6) neighbors.push(f);
          }
        }
      }
    }
    expect(neighbors).toHaveLength(4);
    const ang = (u, v) => {
      const dot = u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
      return (Math.acos(dot / (Math.hypot(...u) * Math.hypot(...v))) * 180) / Math.PI;
    };
    expect(ang(neighbors[0], neighbors[1])).toBeCloseTo(109.47, 2);
    expect(Math.abs(ang(neighbors[0], neighbors[1]) - (Math.acos(-1 / 3) * 180) / Math.PI)).toBeLessThan(0.05);
  });

  it('S-02 CsCl 是简单立方，8:8，半径比 0.934 以内', () => {
    const model = csclModel();
    expect(model.atoms).toHaveLength(2);
    const got = cn(model, 1.15, true);
    expect(got.Cs).toBe(8);
    expect(got.Cl).toBe(8);
    expect(Math.abs(model.radii.Cs / model.radii.Cl - 0.933702)).toBeLessThan(0.001);
  });

  it('S-03 NaCl 的 Z=4，6:6，最近距离是 a/2', () => {
    const model = naclModel();
    expect(model.atoms.filter((a) => a.el === 'Na')).toHaveLength(4);
    expect(model.atoms.filter((a) => a.el === 'Cl')).toHaveLength(4);
    const got = cn(model, 1.15, true);
    expect(got.Na).toBe(6);
    expect(got.Cl).toBe(6);
    const shells = neighborShells(model, 'Na', 'Cl');
    expect(shells[0].d).toBeCloseTo(0.5, 6);
    expect(shells[0].n).toBe(6);
  });

  it('S-04 闪锌矿 Z=4，4:4', () => {
    const model = zincblendeModel();
    expect(model.atoms.filter((a) => a.el === 'Zn')).toHaveLength(4);
    expect(model.atoms.filter((a) => a.el === 'S')).toHaveLength(4);
    const got = cn(model, 1.15, true);
    expect(got.Zn).toBe(4);
    expect(got.S).toBe(4);
  });

  it('S-05 纤锌矿四条键相等，印错的锌高度则不相等', () => {
    const model = wurtziteModel();
    expect(model.atoms).toHaveLength(4);
    const got = cn(model, 1.15, true);
    expect(got.Zn).toBe(4);
    expect(got.S).toBe(4);
    const good = wurtziteBonds();
    expect(good[0].n).toBe(4);
    expect(Math.abs(good[0].d - 0.612372) / 0.612372).toBeLessThan(1e-4);
    const bad = wurtziteBonds([[0, 0, 7 / 8], [2 / 3, 1 / 3, 3 / 8]]);
    expect(bad[0].d).toBeLessThan(0.3);
    expect(bad[1].d).toBeGreaterThan(0.7);
  });

  it('S-06 萤石钙 8、氟 4', () => {
    const model = fluoriteModel();
    expect(model.atoms.filter((a) => a.el === 'Ca')).toHaveLength(4);
    expect(model.atoms.filter((a) => a.el === 'F')).toHaveLength(8);
    const got = cn(model, 1.15, true);
    expect(got.Ca).toBe(8);
    expect(got.F).toBe(4);
  });

  it('S-07 金红石 Z=2，配位 6:3，两条钛氧距离', () => {
    const model = rutileModel();
    expect(model.atoms.filter((a) => a.el === 'Ti')).toHaveLength(2);
    expect(model.atoms.filter((a) => a.el === 'O')).toHaveLength(4);
    const got = cn(model, 1.15, true);
    expect(got.Ti).toBe(6);
    expect(got.O).toBe(3);
    const shells = neighborShells(model, 'Ti', 'O');
    expect(shells[0].d).toBeCloseTo(1.9462, 3);
    expect(shells[0].n).toBe(4);
    expect(shells[1].d).toBeCloseTo(1.9834, 3);
    expect(shells[1].n).toBe(2);
    expect(shells[2].d).toBeCloseTo(3.4858, 3);
  });

  it('S-08 刚玉用菱面体原胞，铝 6、氧 4', () => {
    const model = corundumModel();
    expect(model.hexCount).toBe(30);
    expect(model.atoms.filter((a) => a.el === 'Al')).toHaveLength(4);
    expect(model.atoms.filter((a) => a.el === 'O')).toHaveLength(6);
    const got = cn(model, 1.15, true);
    expect(got.Al).toBe(6);
    expect(got.O).toBe(4);
    const shells = neighborShells(model, 'Al', 'O');
    expect(shells[0].n).toBe(3);
    expect(shells[1].n).toBe(3);
    expect(shells[0].d).toBeLessThan(shells[1].d);
  });

  it('S-09 钙钛矿配位和鲍林键强', () => {
    const model = perovskiteModel();
    expect(model.atoms).toHaveLength(5);
    const got = cn(model, 1.15, true);
    expect(got.Ca).toBe(12);
    expect(got.Ti).toBe(6);
    const strength = (2 / 3) * 2 + (1 / 6) * 4;
    expect(strength).toBeCloseTo(2, 8);
    const atoms = tiled(model, 2);
    const bonds = stickBonds(atoms, { ionic: true, factor: 1.15 });
    const degree = atoms.map(() => 0);
    for (const [i, j] of bonds) {
      degree[i] += 1;
      degree[j] += 1;
    }
    const center = atoms.findIndex((atom) => atom.el === 'Ca' && atom.at.every((v) => Math.abs(v - 1) < 1e-6));
    expect(degree[center]).toBe(12);
    const titanium = atoms.findIndex((atom) => atom.el === 'Ti' && atom.at.every((v) => Math.abs(v - 0.5) < 1e-6));
    expect(degree[titanium]).toBe(6);
    const corner = atoms.findIndex((atom) => atom.el === 'Ti' && atom.at.every((v) => Math.abs(v - 1.5) < 1e-6));
    expect(degree[corner]).toBe(3);
    const el = atoms.map((atom) => atom.el);
    expect(bonds.some(([i, j]) => el[i] === 'Ca' && el[j] === 'Ti' || el[i] === 'Ti' && el[j] === 'Ca')).toBe(false);
  });

  it('S-10 尖晶石 8、16、32，镁 4、铝 6', () => {
    const model = spinelModel();
    expect(model.ops).toBe(192);
    expect(model.atoms.filter((a) => a.el === 'Mg')).toHaveLength(8);
    expect(model.atoms.filter((a) => a.el === 'Al')).toHaveLength(16);
    expect(model.atoms.filter((a) => a.el === 'O')).toHaveLength(32);
    const got = cn(model, 1.15, true);
    expect(got.Mg).toBe(4);
    expect(got.Al).toBe(6);
  });

  it('S-11 孤立硅氧四面体的键角', () => {
    const model = sio4Model(0.16);
    expect(model.atoms).toHaveLength(5);
    const oxy = model.atoms.filter((a) => a.el === 'O').map((a) => a.cart);
    for (const p of oxy) expect(Math.hypot(...p)).toBeCloseTo(0.16, 6);
    const angle = (u, v) => {
      const d = (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (Math.hypot(...u) * Math.hypot(...v));
      return (Math.acos(d) * 180) / Math.PI;
    };
    expect(angle(oxy[0], oxy[1])).toBeCloseTo(109.471, 3);
    expect(Math.abs(angle(oxy[0], oxy[1]) - (Math.acos(-1 / 3) * 180) / Math.PI)).toBeLessThan(0.05);
  });

  it('S-12 石墨、石墨烯、C60 和 (6,6) 管', () => {
    const sheet = grapheneModel(1);
    expect(sheet.atoms).toHaveLength(2);
    expect(cn(sheet, 1.1).C).toBe(3);
    const shells = neighborShells(sheet, 'C', 'C');
    expect(shells[0].d).toBeCloseTo(1 / Math.sqrt(3), 6);
    expect(shells[0].n).toBe(3);
    const graphite = graphiteModel();
    expect(graphite.atoms).toHaveLength(4);
    expect(cn(graphite, 1.1).C).toBe(3);
    expect(graphite.bond * Math.sqrt(3)).toBeCloseTo(graphite.a, 6);
    const ball = c60Topology();
    expect(ball.v).toBe(60);
    expect(ball.e).toBe(90);
    expect(ball.f).toBe(32);
    expect(ball.pent).toBe(12);
    expect(ball.hex).toBe(20);
    expect(ball.v - ball.e + ball.f).toBe(2);
    expect(ball.degree.every((n) => n === 3)).toBe(true);
    const shortest = Math.min(...ball.bonds);
    const longest = Math.max(...ball.bonds);
    expect(Math.abs(longest - shortest) / shortest).toBeLessThan(1e-6);
    const tube = swcnt(6, 6, 1);
    expect(tube.diameter).toBeCloseTo((3 * 6) / Math.PI, 5);
    expect(tube.atoms).toHaveLength(24);
    expect(tube.dR).toBe(18);
    expect(tube.t1).toBe(1);
    expect(tube.t2).toBe(-1);
    expect(tubeDegree(tube).every((n) => n === 3)).toBe(true);
    const diamondScale = swcnt(6, 6, 0.154);
    expect(diamondScale.diameter / tube.diameter).toBeCloseTo(0.154, 5);
  });

  it('2×2×2 扩胞把边界上的同一原子只算一次', () => {
    expect(tiled(diamondModel(1), 2)).toHaveLength(64);
    const salt = naclModel();
    const packed = tiled(salt, 2);
    expect(packed.filter((atom) => atom.el === 'Na')).toHaveLength(32);
    expect(packed.filter((atom) => atom.el === 'Cl')).toHaveLength(32);
    expect(tiled(csclModel(), 2)).toHaveLength(16);
    const doubled = {
      ...salt,
      atoms: [...salt.atoms, { el: 'Cl', frac: [1, 0, 0] }],
    };
    expect(tiled(doubled, 1).filter((atom) => atom.el === 'Cl')).toHaveLength(4);
    const outer = {
      atoms: [{ el: 'Cs', frac: [0, 0, 0] }, { el: 'Cs', frac: [2, 0, 0] }],
      vectors: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
    };
    expect(tiled(outer, 2)).toHaveLength(8);
  });

  it('目录分开原子和离子，并标出谁能扩胞、谁有外链', () => {
    const byId = Object.fromEntries(CATALOG.map((item) => [item.id, item]));
    expect(VIEW_LIMITS.radiusMin).toBe(0.65);
    expect(VIEW_LIMITS.radiusMax).toBe(1.35);
    expect(VIEW_LIMITS.defaultRepeat).toBe(2);
    expect(byId.diamond.kind).toBe('atomic');
    expect(byId.diamond.repeatable).toBe(true);
    expect(byId.diamond.mpId).toBe('mp-66');
    expect(byId.nacl.kind).toBe('ionic');
    expect(byId.nacl.mpId).toBe('mp-22862');
    expect(byId.cscl.group).toBe('Pm3m');
    expect(byId.nacl.group).toBe('Fm3m');
    expect(byId.zincblende.group).toBe('F43m');
    expect(byId.fluorite.group).toBe('Fm3m');
    expect(byId.corundum.group).toBe('R3C');
    expect(byId.rutile.group).toBe('P4₂/mnm');
    expect(byId.rutile.note).toContain('课本提取稿作 P(4/m)nm，疑丢下标 2');
    expect(byId.rutile.note).toContain('标准写法是 P4₂/mnm（No.136）');
    expect(byId.rutile.note).not.toContain('按课本写作');
    for (const id of ['graphene', 'c60', 'swcnt', 'sio4']) {
      expect(byId[id].repeatable).toBe(false);
      expect(byId[id].mpId).toBe('');
    }
    expect(byId.graphite.repeatable).toBe(false);
    expect(byId.graphite.mpId).toBe('mp-48');
    // REVIEW-827 L1289–1292。ch09 没有石墨空间群，也没有 C60 的环数。
    expect(byId.graphite.group).toContain('P6₃/mmc');
    expect(byId.graphite.group).toContain('课本未给');
    expect(byId.c60.note).toContain('12 个五元环');
    expect(byId.c60.note).toContain('20 个六元环');
    expect(byId.c60.note).toContain('课本未给');
  });

  it('闭合晶胞按份额加权还原单位晶胞原子数，连线只连真近邻', () => {
    const byId = Object.fromEntries(CATALOG.map((item) => [item.id, item]));
    const atomsPerFormula = { diamond: 1, graphite: 1, cscl: 2, nacl: 2, zincblende: 2, wurtzite: 2, fluorite: 3, perovskite: 5 };
    const shown = { diamond: 18, graphite: 15, cscl: 9, nacl: 27, zincblende: 18, wurtzite: 14, fluorite: 22, perovskite: 15 };
    expect(TYPICAL.map((row) => row.id)).toEqual(Object.keys(shown));
    for (const { id } of TYPICAL) {
      const model = realize(id);
      expect(closedCell(model, 1), id).toHaveLength(shown[id]);
      expect(model.atoms, id).toHaveLength(byId[id].z * atomsPerFormula[id]);
    }
    const atoms = closedCell(realize('diamond'), 1);
    const reach = { C: Math.sqrt(3) / 4 };
    const bonds = stickBonds(atoms, { reach });
    expect(bonds).toHaveLength(16);
    for (const [i, j] of bonds) {
      const d = Math.hypot(...atoms[i].at.map((v, axis) => v - atoms[j].at[axis]));
      expect(d).toBeCloseTo(Math.sqrt(3) / 4, 6);
    }
  });

  it('原子坐标按晶胞参数为 1 读，分数不写成小数', () => {
    expect([0, 1, 0.5, 2 / 3, 0.25, 5 / 8, 1.5].map(fracText)).toEqual(['0', '1', '1/2', '2/3', '1/4', '5/8', '3/2']);
    expect(fracText(0.3053)).toBe('0.305');
    const zn = closedCell(realize('zincblende'), 1).filter((atom) => atom.el === 'Zn');
    expect(zn.map((atom) => atom.frac.map(fracText).join(','))).toContain('1/4,1/4,1/4');
    const c = closedCell(realize('graphite'), 1).map((atom) => atom.frac.map(fracText).join(','));
    expect(c).toContain('1/3,2/3,0');
    expect(c).toContain('2/3,1/3,1/2');
    expect(c).toContain('1,1,1');
  });

  it('页面不出现课本没给的键长和氧参数', () => {
    const page = CATALOG.map((item) => `${item.title}\n${item.note}`).join('\n');
    for (const banned of ['0.189', '0.193', '0.335', '0.142', '0.262', '0.814', '0.246']) {
      expect(page, banned).not.toContain(banned);
    }
    expect(page).toContain('0.160');
    expect(page).toContain('0.154');
  });
});
