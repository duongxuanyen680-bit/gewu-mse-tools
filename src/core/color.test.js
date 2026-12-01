import { describe, expect, it } from 'vitest';
import { mixColor, parseColor, rgbCss, withAlpha } from './color.js';

describe('颜色字符串', () => {
  it('认得 cssVar 和 getComputedStyle 会给的几种写法', () => {
    expect(parseColor('#0e7466')).toEqual([14, 116, 102]);
    expect(parseColor(' #0E7466 ')).toEqual([14, 116, 102]);
    expect(parseColor('#fff')).toEqual([255, 255, 255]);
    expect(parseColor('#0e746680')).toEqual([14, 116, 102]);
    expect(parseColor('rgb(1, 2, 3)')).toEqual([1, 2, 3]);
    expect(parseColor('rgba(1 2 3 / 0.5)')).toEqual([1, 2, 3]);
    expect(parseColor('color(srgb 1 0 0.5)')).toEqual([255, 0, 128]);
    expect(parseColor('')).toBeNull();
    expect(parseColor('var(--x)')).toBeNull();
  });

  it('混色从底色往前景走 k，结果是不透明的六位色', () => {
    expect(mixColor('#ffffff', '#000000', 0)).toBe('#000000');
    expect(mixColor('#ffffff', '#000000', 1)).toBe('#ffffff');
    expect(mixColor('#ff0000', '#0000ff', 0.5)).toBe('#800080');
    expect(mixColor('nope', '#000000', 1)).toBe('#808080');
  });

  it('透明度和 rgb() 输出', () => {
    expect(withAlpha('#141a21', 0.88, 'x')).toBe('rgba(20, 26, 33, 0.88)');
    expect(withAlpha('', 0.88, 'x')).toBe('x');
    expect(rgbCss([1.4, 2.6, 3])).toBe('rgb(1, 3, 3)');
  });
});
