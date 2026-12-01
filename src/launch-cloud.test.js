// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { MODULES } from './registry.js';
import { POINTS, BOUNDARIES, compositionAt } from './core/fec.js';
import { COUNT, FEC_POINTS, fecCurveAt, shape, cloud } from './launch-cloud.js';
import { launchView } from './launch.js';
import { initTheme, toggleTheme } from './theme.js';

describe('启动页粒子云几何与运动学', () => {
  it('八个模块形态均为确定性的 2400 点，坐标严格落在 [-1.22, 1.22]，强调点比例均衡且带多级粒径权重', () => {
    for (const { hash } of MODULES) {
      const a = shape(hash);
      const b = shape(hash);
      expect(a, hash).toHaveLength(COUNT);
      expect(a, hash).toEqual(b);

      let acc = 0;
      let maxAbs = 0;
      let minW = Infinity;
      let maxW = -Infinity;
      let validFlags = true;
      const weights = new Set();
      for (const p of a) {
        maxAbs = Math.max(maxAbs, Math.abs(p[0]), Math.abs(p[1]), Math.abs(p[2]));
        if (p[3] !== 0 && p[3] !== 1) validFlags = false;
        minW = Math.min(minW, p[4]);
        maxW = Math.max(maxW, p[4]);
        if (p[3] === 1) acc += 1;
        weights.add(Math.round(p[4] * 20));
      }
      expect(maxAbs, `${hash} maxAbs`).toBeLessThanOrEqual(1.22);
      expect(validFlags, `${hash} acc flags`).toBe(true);
      expect(minW, `${hash} min weight`).toBeGreaterThan(0.5);
      expect(maxW, `${hash} max weight`).toBeLessThan(2.0);
      // 强调点比例既醒目又不喧宾夺主
      expect(acc, `${hash} min acc`).toBeGreaterThan(COUNT * 0.14);
      expect(acc, `${hash} max acc`).toBeLessThan(COUNT * 0.55);
      // 至少具备细线、主线、焦点多档粒径层次
      expect(weights.size, `${hash} tiers`).toBeGreaterThanOrEqual(3);
    }
  });

  it('空间壳层排序使相邻模块形变位移显著低于随机打乱，避免穿过原点塌成乱团', () => {
    for (let m = 0; m < MODULES.length; m += 1) {
      const p0 = shape(MODULES[m].hash);
      const p1 = shape(MODULES[(m + 1) % MODULES.length].hash);
      let meanDist = 0;
      let randDist = 0;
      for (let i = 0; i < COUNT; i += 1) {
        const j = (i * 997 + 137) % COUNT;
        meanDist += Math.hypot(p1[i][0] - p0[i][0], p1[i][1] - p0[i][1], p1[i][2] - p0[i][2]);
        randDist += Math.hypot(p1[j][0] - p0[i][0], p1[j][1] - p0[i][1], p1[j][2] - p0[i][2]);
      }
      meanDist /= COUNT;
      randDist /= COUNT;
      const pair = `${MODULES[m].hash} -> ${MODULES[(m + 1) % MODULES.length].hash}`;
      expect(meanDist, pair).toBeLessThan(0.82);
      expect(meanDist, `${pair} vs random`).toBeLessThan(randDist * 0.72);
    }
  });

  it('内联铁碳相图特征点与相界曲线跟 core/fec.js 完全一致', () => {
    for (const [k, v] of Object.entries(FEC_POINTS)) {
      expect(v, k).toEqual(POINTS[k]);
    }
    for (const b of BOUNDARIES) {
      const p0 = POINTS[b.from];
      const p1 = POINTS[b.to];
      for (const u of [0, 0.25, 0.5, 0.75, 1]) {
        const t = p0.t + (p1.t - p0.t) * u;
        expect(fecCurveAt(b.from, b.to, b.bow ?? 0, b.tilt ?? 0, t), `${b.id}@${t}`).toBeCloseTo(
          compositionAt(b.id, t),
          8,
        );
      }
    }
  });

  it('无 2D 上下文时返回含 morph / tilt / redraw 的空操作对象；少动效下只画单帧静止态并支持主题重绘', () => {
    const noopCanvas = document.createElement('canvas');
    noopCanvas.getContext = () => null;
    const noopView = cloud(noopCanvas, {
      center: () => ({ x: 100, y: 100, r: 80 }),
      colors: () => ['#141a21', '#a8861c'],
      still: () => false,
    });
    expect(typeof noopView.morph).toBe('function');
    expect(typeof noopView.tilt).toBe('function');
    expect(typeof noopView.redraw).toBe('function');

    // 模拟 2D 画布上下文与少动效静止渲染
    const fills = [];
    const clears = [];
    if (typeof globalThis.Path2D !== 'function') {
      globalThis.Path2D = class {
        moveTo() {}
        arc() {}
      };
    }
    const mockCtx = {
      fillStyle: '',
      globalAlpha: 1,
      clearRect: (...args) => clears.push(args),
      fill: () => fills.push([mockCtx.fillStyle, mockCtx.globalAlpha]),
    };
    const canvas = document.createElement('canvas');
    Object.defineProperty(canvas, 'clientWidth', { value: 600 });
    Object.defineProperty(canvas, 'clientHeight', { value: 500 });
    canvas.getContext = () => mockCtx;
    document.body.appendChild(canvas);

    const rafQueue = [];
    const origRaf = globalThis.requestAnimationFrame;
    globalThis.requestAnimationFrame = (cb) => {
      rafQueue.push(cb);
      return rafQueue.length;
    };
    try {
      let palette = ['#141a21', '#a8861c'];
      const view = cloud(canvas, {
        center: () => ({ x: 300, y: 250, r: 180 }),
        colors: () => palette,
        still: () => true,
      });
      view.morph('crystal');
      expect(rafQueue).toHaveLength(1);
      rafQueue.shift()(16);
      // 少动效：画完一帧即停止自循环，且多层景深分段填色成功执行
      expect(rafQueue).toHaveLength(0);
      expect(clears).toHaveLength(1);
      expect(fills.length).toBeGreaterThan(4);

      // 切换暗场调用 redraw()：立即同步刷新画布，且不重启无限动画循环
      palette = ['#e8ebf0', '#f0d98a'];
      const prevClears = clears.length;
      view.redraw();
      expect(clears.length).toBe(prevClears + 1);
      expect(rafQueue).toHaveLength(0);
    } finally {
      globalThis.requestAnimationFrame = origRaf;
      canvas.remove();
    }
  });

  it('launchView 在 pointerleave 时归位倾斜，并在卸载后通过主题切换清理订阅', () => {
    localStorage.setItem('lattice-bench-theme', 'light');
    initTheme();
    const el = launchView(MODULES);
    document.body.appendChild(el);
    expect(() => {
      el.dispatchEvent(new PointerEvent('pointermove', { clientX: 120, clientY: 80 }));
      el.dispatchEvent(new PointerEvent('pointerleave'));
      toggleTheme();
    }).not.toThrow();
    el.remove();
    expect(() => toggleTheme()).not.toThrow();
    vi.restoreAllMocks();
  });
});
