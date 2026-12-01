export const SVG_NS = 'http://www.w3.org/2000/svg';

// 建一个 SVG 元素。值为 null 或 undefined 的属性不写。
// digits：数值属性保留几位小数（data-* 不动）。缺省原样写出。
export function svgEl(name, attrs = {}, text = null, digits = null) {
  const node = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attrs)) {
    if (value == null) continue;
    const round = digits != null && typeof value === 'number' && !key.startsWith('data-');
    node.setAttribute(key, round ? value.toFixed(digits) : String(value));
  }
  if (text != null) node.textContent = text;
  return node;
}
