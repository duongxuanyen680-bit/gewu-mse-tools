import { describe, expect, it } from 'vitest';
import {
  A1, MS, T_STOP, cctCurves, cool, criticalRates, hold, isoFraction, isoTime, kinetics, martensite, productAt,
} from './ttt.js';

const total = (parts) => parts.reduce((sum, row) => sum + row[1], 0);

describe('等温转变', () => {
  it('鼻尖在 550°C 附近，孕育期约 1 s，往上往下都变长', () => {
    let nose = 700;
    for (let T = 240; T <= 720; T += 5) if (kinetics(T).ts < kinetics(nose).ts) nose = T;
    expect(nose).toBeGreaterThanOrEqual(520);
    expect(nose).toBeLessThanOrEqual(570);
    expect(kinetics(nose).ts).toBeGreaterThan(0.5);
    expect(kinetics(nose).ts).toBeLessThan(2);
    expect(kinetics(700).ts).toBeGreaterThan(kinetics(650).ts);
    expect(kinetics(300).ts).toBeGreaterThan(kinetics(400).ts);
  });

  it('开始线是 1%，终了线是 99%，转变量随时间只增不减', () => {
    for (let T = 240; T <= 720; T += 20) {
      const { ts, tf } = kinetics(T);
      expect(tf).toBeGreaterThan(ts);
      expect(isoFraction(T, ts)).toBeCloseTo(0.01, 6);
      expect(isoFraction(T, tf)).toBeCloseTo(0.99, 6);
      expect(isoTime(T, 0.5)).toBeGreaterThan(ts);
      expect(isoTime(T, 0.5)).toBeLessThan(tf);
      expect(isoFraction(T, ts * 2)).toBeGreaterThan(isoFraction(T, ts));
    }
  });

  it('A1 以上和 Ms 以下没有扩散型转变', () => {
    expect(kinetics(A1)).toBeNull();
    expect(kinetics(MS)).toBeNull();
    expect(isoFraction(100, 1e5)).toBe(0);
  });

  it('产物按温度分：珠光体、索氏体、屈氏体、上贝氏体、下贝氏体', () => {
    expect([700, 620, 580, 450, 300].map((T) => productAt(T).name))
      .toEqual(['珠光体', '索氏体', '屈氏体', '上贝氏体', '下贝氏体']);
  });

  it('保温后淬火：各组织加起来是 100%，Ms 以下保温多久都一样', () => {
    for (const [T, t] of [[650, 30], [400, 20], [300, 1e5], [600, 0.2], [150, 10]]) {
      expect(total(hold(T, t).parts)).toBeCloseTo(100, 0);
    }
    expect(hold(600, 0.2).parts.map((row) => row[0])).toEqual(['马氏体', '残余奥氏体']);
    expect(hold(300, 1e5).parts).toEqual([['下贝氏体', expect.closeTo(100, 3)]]);
    expect(hold(150, 1).parts).toEqual(hold(150, 1e4).parts);
  });
});

describe('马氏体', () => {
  it('Ms 处为 0，越冷越多，室温还留着残余奥氏体', () => {
    expect(martensite(MS)).toBe(0);
    expect(martensite(100)).toBeGreaterThan(martensite(200));
    expect(martensite(20)).toBeGreaterThan(0.8);
    expect(martensite(20)).toBeLessThan(1);
  });
});

describe('连续冷却', () => {
  it('鼻尖以上，CCT 开始线在 TTT 开始线的右下方', () => {
    const { start, finish } = cctCurves();
    expect(start.length).toBeGreaterThan(20);
    expect(finish.length).toBeGreaterThan(20);
    for (const [t, T] of start) {
      expect(T).toBeGreaterThanOrEqual(T_STOP);
      if (T >= 550) expect(t).toBeGreaterThan(kinetics(T).ts);
    }
  });

  it('上临界冷却速度约一百多 °C/s，下临界更慢', () => {
    const { upper, lower } = criticalRates();
    expect(upper).toBeGreaterThan(80);
    expect(upper).toBeLessThan(250);
    expect(lower).toBeGreaterThan(5);
    expect(lower).toBeLessThan(upper);
  });

  it('炉冷得珠光体，空冷得索氏体，油冷得屈氏体加马氏体，水冷得马氏体加残余奥氏体', () => {
    expect(cool(0.05).parts).toEqual([['珠光体', 100]]);
    expect(cool(2).parts).toEqual([['索氏体', 100]]);
    expect(cool(40).parts.map((row) => row[0])).toEqual(['屈氏体', '马氏体', '残余奥氏体']);
    expect(cool(600).parts.map((row) => row[0])).toEqual(['马氏体', '残余奥氏体']);
    for (const rate of [0.05, 2, 40, 600]) expect(total(cool(rate).parts)).toBeCloseTo(100, 0);
  });

  it('冷得越快，开始转变的温度越低', () => {
    const temps = [0.1, 1, 10, 50].map((rate) => cool(rate).start.T);
    for (let i = 1; i < temps.length; i += 1) expect(temps[i]).toBeLessThan(temps[i - 1]);
  });
});

describe('CCT 与 K 线', () => {
  it('CCT 开始线、终了线整条都在 TTT 对应线的右侧', () => {
    const { start, finish } = cctCurves();
    for (const [t, T] of start) expect(t).toBeGreaterThan(kinetics(T).ts);
    for (const [t, T] of finish) expect(t).toBeGreaterThan(kinetics(T).tf);
  });

  it('Ps、Pf 末端都落在 K 线上，分别是 vc、v′c 冷却线到达 K 线的点', () => {
    const { start, finish } = cctCurves();
    const { upper, lower } = criticalRates();
    expect(start.at(-1)).toEqual([(A1 - T_STOP) / upper, T_STOP]);
    expect(finish.at(-1)).toEqual([(A1 - T_STOP) / lower, T_STOP]);
  });
});
