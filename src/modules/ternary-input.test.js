// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { weightsFromPercent } from '../core/ternary.js';
import { bindCompositionFields } from './ternary-common.js';

// REVIEW-827 L1296–1300。三项之和已经是 100 时，不等到失焦就要清掉错误并给出冷却顺序。
describe('合金和截面输入', () => {
  it('input 防抖后按当前三个框刷新', async () => {
    document.body.innerHTML = `
      <input id="aa" value="70"><input id="ab" value="20"><input id="ac" value="10">
      <input data-end="p1" data-i="0" value="80">
      <input data-end="p1" data-i="1" value="10">
      <input data-end="p1" data-i="2" value="10">
      <input data-end="p2" data-i="0" value="0">
      <input data-end="p2" data-i="1" value="40">
      <input data-end="p2" data-i="2" value="60">
      <p id="path"></p><p id="err"></p>`;
    const side = document.body;
    const path = side.querySelector('#path');
    const err = side.querySelector('#err');
    path.textContent = '三项之和要等于 100';
    err.textContent = '三项之和要等于 100';
    bindCompositionFields(side, (kind, values) => {
      if (kind !== 'alloy') return;
      try {
        const w = weightsFromPercent(...values);
        path.textContent = `冷却顺序：${w.map((v) => v.toFixed(2)).join('/')}`;
        err.textContent = '';
      } catch (error) {
        path.textContent = error.message;
      }
    });
    const aa = side.querySelector('#aa');
    aa.value = '60';
    side.querySelector('#ab').value = '30';
    aa.dispatchEvent(new Event('input', { bubbles: true }));
    expect(path.textContent).toBe('三项之和要等于 100');
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(err.textContent).toBe('');
    expect(path.textContent.startsWith('冷却顺序：')).toBe(true);
    const ac = side.querySelector('#ac');
    ac.value = '5';
    ac.dispatchEvent(new Event('change', { bubbles: true }));
    expect(path.textContent).toBe('三项之和要等于 100');
  });
});
