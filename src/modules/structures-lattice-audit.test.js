import { describe, expect, it } from 'vitest';
import { latticeFigure, DISPLAY_RADIUS, SHARE } from '../core/lattice.js';
import { CATALOG, TYPICAL, VIEW_LIMITS } from '../core/structures.js';
import { HCP_CLOSE_PACKED, hcpDirectionText, siteRadii, SITE_RADIUS_MIN } from './lattice.js';
import { atomRadius, sceneOf, showGroup } from './structures.js';

const byId = Object.fromEntries(CATALOG.map((item) => [item.id, item]));
const ionicShown = TYPICAL.map((row) => row.id).filter((id) => byId[id].kind === 'ionic');

describe('知识审核：典型结构', () => {
  it('S-E3 离子晶体阴离子画得比阳离子大，大小比按离子半径', () => {
    const r = (id, el) => atomRadius(id, el);
    expect(r('cscl', 'Cl')).toBeGreaterThan(r('cscl', 'Cs'));
    expect(r('nacl', 'Cl')).toBeGreaterThan(r('nacl', 'Na'));
    expect(r('zincblende', 'S')).toBeGreaterThan(r('zincblende', 'Zn'));
    expect(r('wurtzite', 'S')).toBeGreaterThan(r('wurtzite', 'Zn'));
    expect(r('fluorite', 'F')).toBeGreaterThan(r('fluorite', 'Ca'));
    expect(r('perovskite', 'O')).toBeGreaterThan(r('perovskite', 'Ca'));
    expect(r('perovskite', 'Ca')).toBeGreaterThan(r('perovskite', 'Ti'));
    // Shannon 有效离子半径：Ti⁴⁺(VI) 0.605 Å，O²⁻(VI) 1.40 Å。
    expect(r('perovskite', 'Ti') / r('perovskite', 'O')).toBeCloseTo(0.605 / 1.4, 6);
    expect(r('diamond', 'C')).toBe(0.14);
  });

  it('S-E3 离子球调到最大显示半径也不互相遮挡，留出一半以上的间距', () => {
    for (const id of ionicShown) {
      const { atoms } = sceneOf(id, 2);
      for (let i = 0; i < atoms.length; i += 1) {
        for (let j = i + 1; j < atoms.length; j += 1) {
          const d = Math.hypot(...atoms[i].at.map((v, k) => v - atoms[j].at[k]));
          const reach = (atomRadius(id, atoms[i].el) + atomRadius(id, atoms[j].el)) * VIEW_LIMITS.radiusMax;
          expect(reach, `${id} ${atoms[i].el}-${atoms[j].el}`).toBeLessThan(0.5 * d);
        }
      }
    }
  });

  it('S-E4 金红石链接到 Materials Project 的 mp-2657', () => {
    expect(byId.rutile.mpId).toBe('mp-2657');
  });

  it('L1/L2 空间群在页面上带反演横线', () => {
    expect(showGroup(byId.cscl.group)).toBe(`Pm3${'̄'}m`);
    expect(showGroup(byId.perovskite.group)).toBe(`Pm3${'̄'}m`);
    expect(showGroup(byId.corundum.group)).toBe(`R3${'̄'}c`);
  });
});

describe('知识审核：点阵间隙', () => {
  it('L3 HCP 密排方向横线在 2 上，页面不带多余空格', () => {
    expect(latticeFigure('hcp').metrics.direction).toBe('⟨112̅0⟩');
    expect(HCP_CLOSE_PACKED).toBe('⟨112̄0⟩');
    expect(hcpDirectionText(latticeFigure('hcp').metrics.direction)).toBe(HCP_CLOSE_PACKED);
  });

  it('L-E2 间隙小球按真实半径比画，BCC 四面体大于八面体', () => {
    const metrics = Object.fromEntries(['fcc', 'bcc', 'hcp'].map((type) => [type, latticeFigure(type).metrics]));
    for (let radius = DISPLAY_RADIUS.min; radius <= DISPLAY_RADIUS.max + 1e-9; radius += DISPLAY_RADIUS.step) {
      const bcc = siteRadii(metrics.bcc, radius);
      expect(bcc.tetra).toBeGreaterThan(bcc.octa * 1.5);
      for (const type of ['fcc', 'hcp']) {
        const sites = siteRadii(metrics[type], radius);
        expect(sites.octa).toBeGreaterThan(sites.tetra * 1.5);
        expect(sites.tetra).toBeGreaterThanOrEqual(SITE_RADIUS_MIN);
      }
    }
    const fcc = siteRadii(metrics.fcc, DISPLAY_RADIUS.value);
    expect(fcc.octa / DISPLAY_RADIUS.value).toBeCloseTo(Math.SQRT2 - 1, 6);
    expect(siteRadii(metrics.bcc, DISPLAY_RADIUS.min).octa).toBe(SITE_RADIUS_MIN);
  });

  it('L-E5 份额拆解与画出的间隙位置一一对应', () => {
    const count = (parts) => parts.reduce((sum, part) => sum + part.n, 0);
    for (const type of ['fcc', 'bcc', 'hcp']) {
      const fig = latticeFigure(type);
      expect(count(SHARE[type].atoms), `${type} atoms`).toBe(fig.counts.vertices + fig.counts.centers);
      expect(count(SHARE[type].oct), `${type} oct`).toBe(fig.counts.octaSites);
      expect(count(SHARE[type].tet), `${type} tet`).toBe(fig.counts.tetraSites);
    }
  });
});
