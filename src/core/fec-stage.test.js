import { describe, expect, it } from 'vitest';
import { analyze, applyPick, E_GAMMA, FERRITE_RT, microStage, phaseRegion, roomPhase } from './fec.js';

const keys = (w, temps) => temps.map((t) => microStage(w, t).key);

describe('成分线上的组织（定性）', () => {
  it('各类合金按笔记的冷却顺序经过各段组织', () => {
    expect(keys(0.02, [1580, 1532, 1480, 1410, 1000, 880, 735])).toEqual(['L', 'L+d', 'd', 'd+g', 'g', 'g+a', 'a']);
    expect(keys(0.4, [1560, 1500, 1495, 1480, 1000, 760, 727, 600])).toEqual(['L', 'L+d', 'peri', 'L+g', 'g', 'g+a', 'aP', 'aP']);
    expect(keys(0.77, [1560, 1450, 1000, 727, 600])).toEqual(['L', 'L+g', 'g', 'P', 'P']);
    expect(keys(1.2, [1500, 1350, 1000, 800, 600])).toEqual(['L', 'L+g', 'g', 'g2', 'P2']);
    expect(keys(3.0, [1300, 1200, 1148, 1000, 600])).toEqual(['L', 'L+g', 'hypoLd', 'hypoLd', 'hypoLd2']);
    expect(keys(4.3, [1200, 1148, 1000, 600])).toEqual(['L', 'Ld', 'Ld', 'Ld2']);
    expect(keys(5.5, [1300, 1200, 1000, 600])).toEqual(['L', 'L+fe', 'hyperLd', 'hyperLd2']);
  });

  it('反应线上给反应本身，两相区的分数随降温变大', () => {
    expect(microStage(0.4, 727).name).toBe('γ → α + Fe₃C');
    expect(microStage(3.0, 1148).name).toBe('L → γ + Fe₃C');
    expect(microStage(0.3, 1495).name).toBe('L + δ → γ');
    expect(microStage(0.4, 780).amount).toBeLessThan(microStage(0.4, 740).amount);
    expect(microStage(1.0, 1460).amount).toBeLessThan(microStage(1.0, 1400).amount);
  });

  it('反应线两侧的分数接得上，示意图才连续', () => {
    expect(microStage(3.0, 1149).amount).toBeCloseTo(analyze(3.0).micro.primaryAustenite / 100, 2);
    expect(microStage(0.4, 728).amount).toBeCloseTo(analyze(0.4).micro.proeutectoidFerrite / 100, 2);
    expect(microStage(1.2, 728).amount).toBeCloseTo(analyze(1.2).micro.cementiteII / 100, 2);
    expect(microStage(5.5, 1149).amount).toBeCloseTo(analyze(5.5).micro.cementiteI / 100, 2);
    const peri = microStage(0.3, 1495);
    expect(peri.amount).toBeLessThan(peri.after);
    expect(microStage(3.0, 1148).progress).toBe(0);
    expect(microStage(3.0, 730).progress).toBeGreaterThan(0.95);
  });

  it('F-E1 6.69% 在渗碳体熔点 1227°C 以上是液相', () => {
    expect(microStage(6.69, 1500).name).toBe('L');
    expect(microStage(6.69, 1228).name).toBe('L');
    expect(phaseRegion(6.69, 1500).id).toBe('L');
    expect(microStage(6.69, 1227).name).toBe('Fe₃C');
    expect(microStage(6.69, 1000).name).toBe('Fe₃C');
    expect(phaseRegion(6.69, 1000)).toBeNull();
  });

  it('F-E2 恒温反应线上三相共存，不落进相邻两相区', () => {
    for (const [w, t] of [[0.3, 1495], [3, 1148], [5.5, 1148], [0.4, 727], [0.77, 727], [1.0, 727]]) {
      expect(phaseRegion(w, t), `${w} ${t}`).toBeNull();
      const state = { w: 0, region: 'g', pickT: null };
      applyPick(state, w, t);
      expect(state.region, `${w} ${t}`).toBeNull();
      expect(microStage(w, t).name).toContain('→');
    }
  });

  it('F-E12 恒温线端点 H、E、P 是单相极限成分，B 是液相', () => {
    for (const [w, t, region, name] of [[0.09, 1495, 'd', 'δ'], [2.11, 1148, 'g', 'γ'], [0.0218, 727, 'a', 'α'], [0.53, 1495, 'L', 'L']]) {
      expect(phaseRegion(w, t).id, `${w} ${t}`).toBe(region);
      const stage = microStage(w, t);
      expect(stage.name, `${w} ${t}`).toBe(name);
      expect(stage.forming).toBeNull();
    }
  });

  it('F-E7 特征成分容差内，类型、室温组织和冷却组织一致', () => {
    expect(analyze(4.3 - 1e-10).micro.cementiteIIInLedeburite).toBeCloseTo(analyze(4.3).micro.cementiteIIInLedeburite, 6);
    expect(analyze(2.11 + 1e-10).micro.primaryAustenite).toBe(0);
    expect(analyze(0.77 - 1e-10).micro.proeutectoidFerrite).toBe(0);
    const w = E_GAMMA + 5e-5;
    expect(analyze(w).kind).toBe('过共析钢');
    expect(analyze(w).micro.ledeburite).toBe(0);
    expect(microStage(w, 1148).name).not.toContain('→');
    expect(keys(w, [1000, 600])).toEqual(['g2', 'P2']);
    expect(roomPhase(FERRITE_RT).cementite).toBe(0);
  });

  it('整张图上每个点都有组织', () => {
    for (let w = 0; w <= 6.69; w += 0.0669) {
      for (let t = 550; t <= 1600; t += 5) {
        const s = microStage(w, t);
        expect(s.key, `${w} ${t}`).toBeTruthy();
        if (s.amount != null) expect(s.amount >= -1e-9 && s.amount <= 1 + 1e-9, `${w} ${t}`).toBe(true);
      }
    }
  });
});
