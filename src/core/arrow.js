export const ARROW_STYLE = {
  headFrac: 0.18,
  headToRod: 2.5,
  maxRodToBoundary: 1.5,
};

export function arrowMetrics(length, rodRadius, boundaryRadius = rodRadius) {
  const total = Math.max(length, 1e-6);
  const limit = boundaryRadius * ARROW_STYLE.maxRodToBoundary;
  const rod = Math.min(rodRadius, limit);
  const headLen = total * ARROW_STYLE.headFrac;
  return {
    total,
    shaftLen: total - headLen,
    headLen,
    rodRadius: rod,
    headRadius: rod * ARROW_STYLE.headToRod,
  };
}

export function svgArrowHead(a, b, shaftWidth) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const head = len * ARROW_STYLE.headFrac;
  const half = (shaftWidth * ARROW_STYLE.headToRod) / 2;
  const left = [b[0] - ux * head - uy * half, b[1] - uy * head + ux * half];
  const right = [b[0] - ux * head + uy * half, b[1] - uy * head - ux * half];
  const n = (v) => v.toFixed(1);
  return `M${n(b[0])} ${n(b[1])} L${n(left[0])} ${n(left[1])} L${n(right[0])} ${n(right[1])} Z`;
}
