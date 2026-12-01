// 颜色字符串的唯一解析和混色。输入通常来自 cssVar()，也可能是 getComputedStyle 给的 rgb() 或 color(srgb …)。

// 认 #rgb、#rrggbb、rgb()/rgba()、color(srgb r g b)。认不出返回 null。
export function parseColor(text) {
  const c = String(text ?? '').trim().toLowerCase();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})(?:[0-9a-f]{2})?$/.exec(c);
  if (hex) {
    const h = hex[1].length === 3 ? [...hex[1]].map((d) => d + d).join('') : hex[1];
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  }
  const fn = /^rgba?\(([^)]+)\)$/.exec(c);
  if (fn) {
    const nums = fn[1].trim().split(/[\s,/]+/).slice(0, 3).map(Number);
    if (nums.length === 3 && nums.every(Number.isFinite)) return nums;
  }
  const srgb = /^color\(srgb\s+([^\s)]+)\s+([^\s)]+)\s+([^\s)/]+)/.exec(c);
  if (srgb) {
    const nums = srgb.slice(1, 4).map((v) => Math.round(Number(v) * 255));
    if (nums.every(Number.isFinite)) return nums;
  }
  return null;
}

export function rgbCss(rgb) {
  return `rgb(${Math.round(rgb[0])}, ${Math.round(rgb[1])}, ${Math.round(rgb[2])})`;
}

// 不透明混色：从 base 往 color 走 k（0 是 base，1 是 color）。认不出的颜色按中灰算。
export function mixColor(color, base, k) {
  const a = parseColor(color) ?? GRAY;
  const b = parseColor(base) ?? GRAY;
  const bytes = a.map((v, i) => Math.round(v * k + b[i] * (1 - k)));
  return `#${bytes.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

// 带透明度的 rgba()。认不出时返回 fallback。
export function withAlpha(color, alpha, fallback) {
  const rgb = parseColor(color);
  return rgb ? `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})` : fallback;
}

const GRAY = [128, 128, 128];
