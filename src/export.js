import { cssVar, themeNow } from './theme.js';
import { SVG_NS } from './svg.js';

export const BRAND_NAME = '格物';

function withAlpha(hex, alpha, fallback) {
  const m = /^#([0-9a-f]{6})$/i.exec((hex || '').trim());
  if (!m) return fallback;
  const r = parseInt(m[1].slice(0, 2), 16);
  const g = parseInt(m[1].slice(2, 4), 16);
  const b = parseInt(m[1].slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function stamp(canvas) {
  const g = canvas.getContext('2d');
  const pad = Math.max(10, canvas.width * 0.012);
  const dark = themeNow() === 'dark';
  const stage = cssVar('--stage') || (dark ? '#11151c' : '#fbfcfd');
  const ink = cssVar('--ink') || (dark ? '#e8ebf0' : '#141a21');
  g.save();
  g.font = `600 ${Math.round(canvas.width * 0.02)}px "Gewu Serif", "Noto Serif SC", "Songti SC", serif`;
  g.textAlign = 'right';
  g.textBaseline = 'bottom';
  g.lineWidth = Math.max(2, canvas.width * 0.003);
  g.strokeStyle = withAlpha(stage, 0.85, dark ? 'rgba(17, 21, 28, 0.85)' : 'rgba(251, 252, 253, 0.85)');
  g.strokeText(BRAND_NAME, canvas.width - pad, canvas.height - pad);
  g.fillStyle = withAlpha(ink, 0.88, dark ? 'rgba(232, 235, 240, 0.88)' : 'rgba(20, 26, 33, 0.88)');
  g.fillText(BRAND_NAME, canvas.width - pad, canvas.height - pad);
  g.restore();
  return canvas;
}

function filename(moduleId) {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  const stamp = `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
  return `${moduleId}-${stamp}.png`;
}

export function downloadCanvas(canvas, moduleId) {
  stamp(canvas);
  const a = document.createElement('a');
  a.href = canvas.toDataURL('image/png');
  a.download = filename(moduleId);
  a.click();
  return a.download;
}

export function compositeStage(canvas, stage) {
  if (!canvas || !stage) return canvas;
  const g = canvas.getContext('2d');
  const stageRect = stage.getBoundingClientRect();
  if (!g || !(stageRect.width > 0) || !(stageRect.height > 0)) return canvas;
  const sx = canvas.width / stageRect.width;
  const sy = canvas.height / stageRect.height;

  const isVisible = (el) => {
    if (!el || el.hidden) return false;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };

  const plate = stage.querySelector('.plate');
  if (isVisible(plate)) {
    const r = plate.getBoundingClientRect();
    const cs = getComputedStyle(plate);
    const x = (r.left - stageRect.left) * sx;
    const y = (r.top - stageRect.top) * sy;
    const w = r.width * sx;
    const h = r.height * sy;
    g.save();
    g.fillStyle = cs.backgroundColor || 'rgba(248, 249, 251, 0.92)';
    g.fillRect(x, y, w, h);
    const borderBottom = cs.borderBottomColor;
    if (borderBottom) {
      g.fillStyle = borderBottom;
      const bw = Math.max(1.5, parseFloat(cs.borderBottomWidth) || 1) * sy;
      g.fillRect(x, y + h - bw, w, bw);
    }
    for (const child of plate.children) {
      if (child.hidden) continue;
      const text = child.textContent?.trim();
      if (!text) continue;
      const cr = child.getBoundingClientRect();
      if (!(cr.width > 0 && cr.height > 0)) continue;
      const ccs = getComputedStyle(child);
      if (ccs.display === 'none' || ccs.visibility === 'hidden') continue;
      const fs = (parseFloat(ccs.fontSize) || 12) * sy;
      g.font = `${ccs.fontWeight || 600} ${fs.toFixed(1)}px ${ccs.fontFamily || 'sans-serif'}`;
      g.fillStyle = ccs.color;
      g.textBaseline = 'top';
      g.textAlign = 'left';
      g.fillText(text, (cr.left - stageRect.left) * sx, (cr.top - stageRect.top) * sy);
    }
    g.restore();
  }

  const legend = stage.querySelector('.stage-legend');
  if (isVisible(legend)) {
    const r = legend.getBoundingClientRect();
    const cs = getComputedStyle(legend);
    const avoidWatermark = !legend.classList.contains('wide')
      && r.right > stageRect.right - 140
      && r.bottom > stageRect.bottom - 80
      && (r.left - stageRect.left) > 24;
    const shiftX = avoidWatermark ? 12 - (r.left - stageRect.left) : 0;
    const x = (r.left - stageRect.left + shiftX) * sx;
    const y = (r.top - stageRect.top) * sy;
    const w = r.width * sx;
    const h = r.height * sy;
    g.save();
    g.fillStyle = cs.backgroundColor || 'rgba(248, 249, 251, 0.92)';
    g.fillRect(x, y, w, h);
    g.strokeStyle = cs.borderTopColor || '#cfd5dc';
    g.lineWidth = Math.max(1, (parseFloat(cs.borderTopWidth) || 1) * sx);
    g.strokeRect(x, y, w, h);
    for (const span of legend.querySelectorAll('span')) {
      const sr = span.getBoundingClientRect();
      if (!(sr.width > 0 && sr.height > 0)) continue;
      const scs = getComputedStyle(span);
      const icon = span.querySelector('i');
      let tx = (sr.left - stageRect.left + shiftX) * sx;
      if (icon) {
        const ir = icon.getBoundingClientRect();
        const ics = getComputedStyle(icon);
        const ix = (ir.left - stageRect.left + shiftX) * sx;
        const iy = (ir.top - stageRect.top) * sy;
        const iw = ir.width * sx;
        const ih = ir.height * sy;
        const btw = parseFloat(ics.borderTopWidth) || 0;
        if (btw > 0 && ir.height <= 4) {
          g.save();
          g.strokeStyle = ics.borderTopColor;
          g.lineWidth = Math.max(1.5, btw * sy);
          if (ics.borderTopStyle === 'dashed') g.setLineDash([4 * sx, 3 * sx]);
          g.beginPath();
          g.moveTo(ix, iy + ih / 2);
          g.lineTo(ix + iw, iy + ih / 2);
          g.stroke();
          g.restore();
        } else if ((ics.clipPath || '').includes('polygon')) {
          g.fillStyle = ics.backgroundColor;
          g.beginPath();
          g.moveTo(ix + iw / 2, iy);
          g.lineTo(ix + iw, iy + ih);
          g.lineTo(ix, iy + ih);
          g.closePath();
          g.fill();
        } else if ((ics.backgroundImage || '').includes('linear-gradient')) {
          const docCs = getComputedStyle(document.documentElement);
          const latColor = docCs.getPropertyValue('--lattice').trim() || '#0e7466';
          const ctrColor = docCs.getPropertyValue('--center').trim() || '#d94f79';
          const cx = ix + iw / 2;
          const cy = iy + ih / 2;
          const rad = Math.min(iw, ih) / 2;
          g.save();
          g.beginPath();
          g.arc(cx, cy, rad, 0, Math.PI * 2);
          g.clip();
          g.fillStyle = latColor;
          g.beginPath();
          g.moveTo(ix, iy);
          g.lineTo(ix + iw, iy);
          g.lineTo(ix, iy + ih);
          g.closePath();
          g.fill();
          g.fillStyle = ctrColor;
          g.beginPath();
          g.moveTo(ix + iw, iy);
          g.lineTo(ix + iw, iy + ih);
          g.lineTo(ix, iy + ih);
          g.closePath();
          g.fill();
          g.restore();
        } else {
          const br = parseFloat(ics.borderRadius) || 0;
          const isCircle = (ics.borderRadius || '').includes('%') || br >= Math.min(ir.width, ir.height) / 2 - 0.5;
          g.fillStyle = ics.backgroundColor;
          if (isCircle) {
            g.beginPath();
            g.arc(ix + iw / 2, iy + ih / 2, Math.min(iw, ih) / 2, 0, Math.PI * 2);
            g.fill();
            if ((ics.boxShadow && ics.boxShadow !== 'none') || (parseFloat(ics.borderWidth) || 0) > 0) {
              g.strokeStyle = 'rgba(20, 26, 33, 0.32)';
              g.lineWidth = Math.max(1, sx);
              g.stroke();
            }
          } else {
            g.fillRect(ix, iy, iw, ih);
          }
        }
        const gap = Math.max(4, parseFloat(scs.columnGap) || 5);
        tx = (ir.right - stageRect.left + shiftX + gap) * sx;
      }
      const text = span.textContent?.trim();
      if (!text) continue;
      const fs = (parseFloat(scs.fontSize) || 12) * sy;
      const ty = (sr.top + sr.height / 2 - stageRect.top) * sy;
      g.font = `${scs.fontWeight || 500} ${fs.toFixed(1)}px ${scs.fontFamily || 'sans-serif'}`;
      g.fillStyle = scs.color;
      g.textBaseline = 'middle';
      g.textAlign = 'left';
      g.fillText(text, tx, ty);
    }
    g.restore();
  }
  return canvas;
}

export function svgToCanvas(svg, scale = 2) {
  const rect = svg.getBoundingClientRect();
  const w = Math.max(1, Math.round(rect.width || Number(svg.getAttribute('width')) || 800));
  const h = Math.max(1, Math.round(rect.height || Number(svg.getAttribute('height')) || 600));
  const clone = svg.cloneNode(true);
  if (!clone.style.fontFamily) clone.style.fontFamily = getComputedStyle(svg).fontFamily;
  clone.setAttribute('width', String(w));
  clone.setAttribute('height', String(h));
  if (!clone.getAttribute('xmlns')) clone.setAttribute('xmlns', SVG_NS);
  const xml = new XMLSerializer().serializeToString(clone);
  const url = URL.createObjectURL(new Blob([xml], { type: 'image/svg+xml;charset=utf-8' }));
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = w * scale;
      canvas.height = h * scale;
      const g = canvas.getContext('2d');
      const fallback = themeNow() === 'dark' ? '#11151c' : '#fbfcfd';
      g.fillStyle = getComputedStyle(svg).backgroundColor || cssVar('--stage') || fallback;
      g.fillRect(0, 0, canvas.width, canvas.height);
      g.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('SVG 栅格化失败'));
    };
    img.src = url;
  });
}
