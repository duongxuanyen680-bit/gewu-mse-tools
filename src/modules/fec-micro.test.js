import { describe, expect, it } from 'vitest';
import { analyze, microStage } from '../core/fec.js';
import { microPanel } from './fec-micro.js';

const el = (name, attrs = {}) => {
  const node = { name, attrs, children: [], append: (...kids) => node.children.push(...kids) };
  return node;
};
const flat = (node) => [node, ...node.children.flatMap(flat)];
const colors = {
  ink: '#111111', soft: '#666666', plot: '#ffffff', liquid: '#ddeeff', delta: '#aa3344', gamma: '#3355aa', alpha: '#55aa33', cem: '#aa7733',
};

// L+γ 示意里填了色的 path 就是 γ 枝晶。
function dendrites(w, t) {
  const { kind, micro } = analyze(w);
  const stage = microStage(w, t);
  expect(stage.key).toBe('L+g');
  const g = microPanel(el, { stage, t, kind, micro, colors, box: { cx: 68, cy: 704, R: 60 } });
  return flat(g).filter((n) => n.name === 'path' && n.attrs.fill && n.attrs.fill !== 'none').length;
}

describe('铁碳组织示意', () => {
  it('F-E8 钢里的初生 γ 画六颗枝晶，亚共晶白口铸铁画三颗', () => {
    expect(dendrites(1.0, 1440)).toBe(6);
    expect(dendrites(0.4, 1480)).toBe(6);
    expect(dendrites(3.0, 1200)).toBe(3);
  });
});
