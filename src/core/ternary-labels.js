// 平面图上的字：等温截面说明、相区名的落点和避让。
import { memo } from './memo.js';
import { H, contains, fromXY, labelClearance, polygonArea, toXY } from './ternary-geometry.js';
import { horizontal } from './ternary-regions.js';
import { crowdCost, gapBoxes } from './ternary-vertical.js';

function isoHalfPx(text) {
  let width = 0;
  for (const ch of text) width += ch.charCodeAt(0) > 255 ? 14 : 8;
  return Math.max(width / 2, 8);
}

function isoBoxInside(px, py, half, halfH, poly, scale) {
  const corners = [
    [px - half, py - halfH],
    [px + half, py - halfH],
    [px + half, py + halfH],
    [px - half, py + halfH],
  ];
  return corners.every(([x, y]) => {
    const w = fromXY(x / scale, y / scale);
    return w[0] > 0.004 && w[1] > 0.004 && w[2] > 0.004 && contains(w, poly);
  });
}

function isoHome(item, scale) {
  const site = labelClearance(item.row.polygon, scale);
  if (!site.point) return null;
  for (const font of [1, 0.85]) {
    const half = isoHalfPx(item.caption) * font;
    const halfH = 8 * font;
    const need = Math.min(half, 22) + 6;
    if (!(site.px >= need)) continue;
    const [x, y] = toXY(site.point);
    const px = x * scale;
    const py = y * scale;
    return { x0: px - half, y0: py - halfH, x1: px + half, y1: py + halfH };
  }
  return null;
}

function circleHitsBox(x, y, r, box) {
  const cx = Math.max(box.x0, Math.min(x, box.x1));
  const cy = Math.max(box.y0, Math.min(y, box.y1));
  return (cx - x) ** 2 + (cy - y) ** 2 <= r * r;
}

function isoOwnOrBlank(px, py, scale, own, hosts) {
  const w = fromXY(px / scale, py / scale);
  if (contains(w, own)) return true;
  if (w[0] < 0.004 || w[1] < 0.004 || w[2] < 0.004) return true;
  return !hosts.some((poly) => poly !== own && contains(w, poly));
}

// 字框跨在两个相区上。互不溶的细三角形放不下字，字要整个落在邻区里，由引线指回去。
function isoBoxSplit(box, scale, hosts) {
  const pts = [box.x0, (box.x0 + box.x1) / 2, box.x1].flatMap((x) => [box.y0, box.y1].map((y) => fromXY(x / scale, y / scale)));
  const home = hosts.find((poly) => contains(pts[0], poly));
  return !home || pts.some((w) => !contains(w, home));
}

// 横排放不下的细区，字沿最长的边转过去，和图 8.13 的 L+B+C 一样。half、halfH 是转后的外接框，别的字照旧躲它。
function turnedCaption(item, scale, site, overlaps, blocked, fonts = [1, 0.85, 0.7, 0.6]) {
  const own = item.row.polygon;
  const xy = own.map((w) => toXY(w).map((v) => v * scale));
  let deg = 0;
  let longest = 0;
  xy.forEach((p, i) => {
    const q = xy[(i + 1) % xy.length];
    const length = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (length <= longest) return;
    longest = length;
    deg = (Math.atan2(q[1] - p[1], q[0] - p[0]) * 180) / Math.PI;
  });
  if (deg > 90) deg -= 180;
  if (deg <= -90) deg += 180;
  const cos = Math.cos((deg * Math.PI) / 180);
  const sin = Math.sin((deg * Math.PI) / 180);
  const xs = xy.map((p) => p[0]);
  const ys = xy.map((p) => p[1]);
  const [sx, sy] = toXY(site.point).map((v) => v * scale);
  for (const font of fonts) {
    const along = isoHalfPx(item.caption) * font;
    const across = 8 * font;
    const half = along * Math.abs(cos) + across * Math.abs(sin);
    const halfH = along * Math.abs(sin) + across * Math.abs(cos);
    const rim = (px, py, a, b) => [[-a, -b], [0, -b], [a, -b], [a, b], [0, b], [-a, b]]
      .map(([u, v]) => [px + u * cos - v * sin, py + u * sin + v * cos]);
    let best = null;
    for (let py = Math.min(...ys); py <= Math.max(...ys); py += 1.5) {
      for (let px = Math.min(...xs); px <= Math.max(...xs); px += 1.5) {
        const key = Math.hypot(px - sx, py - sy);
        if (best && key >= best.key) continue;
        if (!rim(px, py, along + 0.5, across + 0.5).every(([x, y]) => {
          const w = fromXY(x / scale, y / scale);
          return Math.min(...w) > 0.004 && contains(w, own);
        })) continue;
        const box = { x0: px - half, y0: py - halfH, x1: px + half, y1: py + halfH };
        if (overlaps(box) || blocked(px, py)) continue;
        const corners = rim(px, py, along, across).filter((_, i) => i !== 1 && i !== 4);
        best = { key, box, px, py, corners };
      }
    }
    if (best) {
      const { box, px, py, corners } = best;
      const point = fromXY(px / scale, py / scale);
      return {
        box,
        spot: {
          caption: item.caption, point, anchor: point, leader: false,
          row: item.row, x: px, y: py, half, halfH, scale: font,
          anchorX: px, anchorY: py, rotate: deg, corners,
        },
      };
    }
  }
  return null;
}

function placeIsoCaption(item, scale, taken, hosts, reserved, anchors, leaderFirst, preferLeaderOverSmall = false) {
  const own = item.row.polygon;
  const site = labelClearance(own, scale);
  if (!site.point) return null;
  const hitsAnchor = (box) => anchors.some((dot) => circleHitsBox(dot.x, dot.y, 2.2, box));
  const overlaps = (box) => hitsAnchor(box) || taken.some((other) => gapBoxes(box, other) < 4);
  const blocked = (px, py) => taken.some((box) => circleHitsBox(px, py, 2.2, box));
  for (const font of [1, 0.85]) {
    const half = isoHalfPx(item.caption) * font;
    const halfH = 8 * font;
    const need = Math.min(half, 22) + 6;
    if (!(site.px >= need)) continue;
    const [x, y] = toXY(site.point);
    const px = x * scale;
    const py = y * scale;
    const box = { x0: px - half, y0: py - halfH, x1: px + half, y1: py + halfH };
    if (overlaps(box) || blocked(px, py)) continue;
    return {
      box,
      spot: {
        caption: item.caption, point: site.point, anchor: site.point, leader: false,
        row: item.row, x: px, y: py, half, halfH, scale: font,
        anchorX: px, anchorY: py,
      },
    };
  }
  const anchorPts = [site.point];
  const xy = own.map(toXY);
  const minX = Math.min(...xy.map((p) => p[0]));
  const maxX = Math.max(...xy.map((p) => p[0]));
  const minY = Math.min(...xy.map((p) => p[1]));
  const maxY = Math.max(...xy.map((p) => p[1]));
  for (let y = minY; y <= maxY; y += 0.05) {
    for (let x = minX; x <= maxX; x += 0.05) {
      const w = fromXY(x, y);
      if (contains(w, own)) anchorPts.push(w);
    }
  }
  for (const font of [1, 0.85]) {
    const half = isoHalfPx(item.caption) * font;
    const halfH = 8 * font;
    for (const point of anchorPts) {
      const [x, y] = toXY(point);
      const px = x * scale;
      const py = y * scale;
      if (blocked(px, py)) continue;
      const box = { x0: px - half, y0: py - halfH, x1: px + half, y1: py + halfH };
      if (overlaps(box) || !isoBoxInside(px, py, half, halfH, own, scale)) continue;
      return {
        box,
        spot: {
          caption: item.caption, point, anchor: point, leader: false,
          row: item.row, x: px, y: py, half, halfH, scale: font,
          anchorX: px, anchorY: py,
        },
      };
    }
  }
  if (leaderFirst) {
    const turned = turnedCaption(
      item,
      scale,
      site,
      overlaps,
      blocked,
      preferLeaderOverSmall ? [1, 0.85] : [1, 0.85, 0.7, 0.6],
    );
    if (turned) return turned;
  }
  // 窄带装不下一整个字框。字心留在区内；字框若盖住邻区字心，就改走引线，免得先放的窄区把邻区名字挤掉。
  if (!leaderFirst && contains(site.point, own)) {
    const neighborSites = [];
    for (const poly of hosts) {
      if (poly === own || !(polygonArea(poly) > 1e-4)) continue;
      const other = labelClearance(poly, scale);
      if (other.point) neighborSites.push(other.point);
    }
    for (const font of [1, 0.85]) {
      const half = isoHalfPx(item.caption) * font;
      const halfH = 8 * font;
      const [x, y] = toXY(site.point);
      const px = x * scale;
      const py = y * scale;
      if (blocked(px, py)) continue;
      const box = { x0: px - half, y0: py - halfH, x1: px + half, y1: py + halfH };
      if (overlaps(box)) continue;
      const buries = neighborSites.some((point) => {
        const [ox, oy] = toXY(point);
        const qx = ox * scale;
        const qy = oy * scale;
        const dx = Math.max(box.x0 - qx, 0, qx - box.x1);
        const dy = Math.max(box.y0 - qy, 0, qy - box.y1);
        return Math.hypot(dx, dy) < 4;
      });
      if (buries) continue;
      return {
        box,
        spot: {
          caption: item.caption, point: site.point, anchor: site.point, leader: false,
          row: item.row, x: px, y: py, half, halfH, scale: font,
          anchorX: px, anchorY: py,
        },
      };
    }
  }
  let best = null;
  const consider = (px, py, font, apx, apy, anchorPoint) => {
    if (blocked(apx, apy)) return;
    const half = isoHalfPx(item.caption) * font;
    const halfH = 8 * font;
    const box = { x0: px - half, y0: py - halfH, x1: px + half, y1: py + halfH };
    if (overlaps(box) || (leaderFirst && !boxInTriangle(px, py, half, halfH, scale))) return;
    const corners = [[box.x0, box.y0], [box.x1, box.y0], [box.x1, box.y1], [box.x0, box.y1]];
    if (!corners.every(([x, y]) => isoOwnOrBlank(x, y, scale, own, hosts))) return;
    if (!isoOwnOrBlank(px, py, scale, own, hosts)) return;
    const dx = px - apx;
    const dy = py - apy;
    if (dx * dx + dy * dy < 1) return;
    const fit = Math.min(half / Math.abs(dx || 1e-9), halfH / Math.abs(dy || 1e-9));
    if (fit >= 1) return;
    const tipX = px - dx * fit;
    const tipY = py - dy * fit;
    for (let k = 0; k <= 6; k += 1) {
      const u = k / 6;
      if (!isoOwnOrBlank(apx + (tipX - apx) * u, apy + (tipY - apy) * u, scale, own, hosts)) return;
    }
    const len = Math.hypot(dx, dy) * (1 - fit);
    if (len > 0.15 * scale || len < 1) return;
    const key = (font < 1 ? 10000 : 0) + crowdCost(box, taken, reserved) + len;
    if (best && key >= best.key) return;
    best = {
      key,
      box,
      spot: {
        caption: item.caption, point: fromXY(px / scale, py / scale), anchor: anchorPoint, leader: true,
        row: item.row, x: px, y: py, half, halfH, scale: font,
        anchorX: apx, anchorY: apy,
      },
    };
  };
  for (const anchorPoint of anchorPts) {
    const [ax, ay] = toXY(anchorPoint);
    const apx = ax * scale;
    const apy = ay * scale;
    if (blocked(apx, apy)) continue;
    for (const font of [1, 0.85]) {
      const yLo = Math.max(-16, apy - 68);
      const yHi = Math.min(scale * 0.96, apy + 68);
      const xLo = Math.max(-16, apx - 68);
      const xHi = Math.min(scale + 16, apx + 68);
      for (let y = yLo; y <= yHi; y += 8) {
        for (let x = xLo; x <= xHi; x += 8) consider(x, y, font, apx, apy, anchorPoint);
      }
    }
    if (best && best.spot.scale === 1) break;
  }
  if (best) return best;
  const [sx, sy] = toXY(site.point);
  const spx = sx * scale;
  const spy = sy * scale;
  const looseAnchors = [];
  for (const anchorPoint of anchorPts) {
    const [ax, ay] = toXY(anchorPoint);
    const apx = ax * scale;
    const apy = ay * scale;
    if (blocked(apx, apy)) continue;
    looseAnchors.push({ anchorPoint, apx, apy, dist: Math.hypot(apx - spx, apy - spy) });
  }
  looseAnchors.sort((a, b) => a.dist - b.dist);
  if (looseAnchors.length > 16) looseAnchors.length = 16;
  if (!looseAnchors.length && own.length >= 3) {
    for (const v of own) {
      for (const t of [0.35, 0.5, 0.65]) {
        const p = [
          site.point[0] + (v[0] - site.point[0]) * t,
          site.point[1] + (v[1] - site.point[1]) * t,
          site.point[2] + (v[2] - site.point[2]) * t,
        ];
        if (!contains(p, own)) continue;
        const [ax, ay] = toXY(p);
        const apx = ax * scale;
        const apy = ay * scale;
        if (blocked(apx, apy)) continue;
        looseAnchors.push({ anchorPoint: p, apx, apy, dist: Math.hypot(apx - spx, apy - spy) });
      }
    }
    looseAnchors.sort((a, b) => a.dist - b.dist);
    if (looseAnchors.length > 16) looseAnchors.length = 16;
  }
  const searchLoose = (strict) => {
    for (const { anchorPoint, apx, apy } of looseAnchors) {
      for (const font of [1, 0.85]) {
        const half = isoHalfPx(item.caption) * font;
        const halfH = 8 * font;
        for (let y = apy - 64; y <= apy + 64; y += 8) {
          for (let x = apx - 64; x <= apx + 64; x += 8) {
            const box = { x0: x - half, y0: y - halfH, x1: x + half, y1: y + halfH };
            if (overlaps(box) || (leaderFirst && !boxInTriangle(x, y, half, halfH, scale))) continue;
            const dx = x - apx;
            const dy = y - apy;
            if (dx * dx + dy * dy < 1) continue;
            const fit = Math.min(half / Math.abs(dx || 1e-9), halfH / Math.abs(dy || 1e-9));
            if (fit >= 1) continue;
            const tipX = x - dx * fit;
            const tipY = y - dy * fit;
            const corners = [[box.x0, box.y0], [box.x1, box.y0], [box.x1, box.y1], [box.x0, box.y1]];
            const inside = isoBoxInside(x, y, half, halfH, own, scale);
            if (strict) {
              const margin = corners.every(([cx, cy]) => isoOwnOrBlank(cx, cy, scale, own, hosts));
              if (!inside && !margin) continue;
              if (!isoOwnOrBlank(x, y, scale, own, hosts)) continue;
              let shaftHome = true;
              for (let k = 0; k <= 6; k += 1) {
                const u = k / 6;
                if (!isoOwnOrBlank(apx + (tipX - apx) * u, apy + (tipY - apy) * u, scale, own, hosts)) shaftHome = false;
              }
              if (!shaftHome) continue;
            }
            const len = Math.hypot(dx, dy) * (1 - fit);
            if (len > 0.15 * scale || len < 1) continue;
            const key = (inside ? 0 : 5000) + len + (font < 1 ? 1000 : 0) + (leaderFirst && isoBoxSplit(box, scale, hosts) ? 2000 : 0);
            if (best && key >= best.key) continue;
            best = {
              key,
              box,
              spot: {
                caption: item.caption, point: fromXY(x / scale, y / scale), anchor: anchorPoint, leader: true,
                row: item.row, x, y, half, halfH, scale: font,
                anchorX: apx, anchorY: apy,
              },
            };
          }
        }
      }
      if (best && (!leaderFirst || !isoBoxSplit(best.box, scale, hosts))) break;
    }
  };
  searchLoose(true);
  if (!best) searchLoose(false);
  if (leaderFirst && preferLeaderOverSmall && (!best || isoBoxSplit(best.box, scale, hosts))) {
    const fallbackTurned = turnedCaption(item, scale, site, overlaps, blocked, [0.7, 0.6]);
    if (fallbackTurned) return fallbackTurned;
  }
  return best;
}

const isoCache = memo();

function boxInTriangle(px, py, half, halfH, scale) {
  const corners = [
    [px - half, py - halfH],
    [px + half, py - halfH],
    [px + half, py + halfH],
    [px - half, py + halfH],
  ];
  return corners.every(([x, y]) => {
    const w = fromXY(x / scale, y / scale);
    return w[0] > 0.004 && w[1] > 0.004 && w[2] > 0.004;
  });
}

function spotBox(spot) {
  const halfH = spot.halfH || 8;
  return { x0: spot.x - spot.half, y0: spot.y - halfH, x1: spot.x + spot.half, y1: spot.y + halfH };
}

function pullLeaving(out, scale) {
  const overlap = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
  const dotHits = (x, y, box) => {
    const cx = Math.max(box.x0, Math.min(x, box.x1));
    const cy = Math.max(box.y0, Math.min(y, box.y1));
    return (cx - x) ** 2 + (cy - y) ** 2 <= 2.2 ** 2;
  };
  for (const spot of out) {
    if (!spot.row?.polygon || spot.row.polygon.length < 3 || spot.rotate != null) continue;
    const halfH = spot.halfH || 8;
    const boxIn = boxInTriangle(spot.x, spot.y, spot.half, halfH, scale);
    // 细区转过去也放不下时，字留在邻区由引线指回去，不往里压小。只有字框出了三角形才挪。
    if (boxIn) continue;
    if (!contains(spot.anchor, spot.row.polygon)) continue;
    // 字心必须留在本区。薄区把字号收到放得进为止，不把字停进邻区。
    const baseHalf = isoHalfPx(spot.caption);
    let best = null;
    for (const font of [1, 0.85, 0.7, 0.55, 0.4, 0.3]) {
      const half = baseHalf * font;
      const fontH = 8 * font;
      const step = font <= 0.4 ? 1 : 2;
      const yMax = scale * H - fontH;
      for (let y = fontH; y <= yMax; y += step) {
        for (let x = half; x <= scale - half; x += step) {
          if (!boxInTriangle(x, y, half, fontH, scale)) continue;
          const w = fromXY(x / scale, y / scale);
          if (!contains(w, spot.row.polygon)) continue;
          const box = { x0: x - half, y0: y - fontH, x1: x + half, y1: y + fontH };
          if (out.some((other) => other !== spot && overlap(box, spotBox(other)))) continue;
          if (out.some((other) => other !== spot && dotHits(other.anchorX, other.anchorY, box))) continue;
          if (dotHits(spot.anchorX, spot.anchorY, box)) continue;
          const dx = x - spot.anchorX;
          const dy = y - spot.anchorY;
          if (dx * dx + dy * dy < 1) continue;
          const fit = Math.min(half / Math.abs(dx || 1e-9), fontH / Math.abs(dy || 1e-9));
          if (fit >= 1) continue;
          const len = Math.hypot(dx, dy) * (1 - fit);
          if (len > 0.15 * scale || len < 1) continue;
          const key = (1 - font) * 10000 + len;
          if (best && key >= best.key) continue;
          best = { key, x, y, half, halfH: fontH, font, w };
        }
      }
      if (best) break;
    }
    if (!best && !boxIn) {
      const yMax = scale * H - halfH;
      for (let y = halfH; y <= yMax; y += 4) {
        for (let x = spot.half; x <= scale - spot.half; x += 4) {
          if (!boxInTriangle(x, y, spot.half, halfH, scale)) continue;
          const box = { x0: x - spot.half, y0: y - halfH, x1: x + spot.half, y1: y + halfH };
          if (out.some((other) => other !== spot && overlap(box, spotBox(other)))) continue;
          if (out.some((other) => other !== spot && dotHits(other.anchorX, other.anchorY, box))) continue;
          if (dotHits(spot.anchorX, spot.anchorY, box)) continue;
          const dx = x - spot.anchorX;
          const dy = y - spot.anchorY;
          if (dx * dx + dy * dy < 1) continue;
          const fit = Math.min(spot.half / Math.abs(dx || 1e-9), halfH / Math.abs(dy || 1e-9));
          if (fit >= 1) continue;
          const len = Math.hypot(dx, dy) * (1 - fit);
          if (len > 0.15 * scale || len < 1) continue;
          if (best && len >= best.key) continue;
          best = { key: len, x, y, half: spot.half, halfH, font: spot.scale || 1, w: fromXY(x / scale, y / scale) };
        }
      }
    }
    if (!best) continue;
    spot.x = best.x;
    spot.y = best.y;
    spot.half = best.half;
    spot.halfH = best.halfH;
    spot.scale = best.font;
    spot.point = best.w;
    spot.leader = true;
  }
}

// T=te 的四相平面：三块的名字在各自重心，平面名从 E 引到虚线夹角里，不压虚线。
function planeCaptions(plane, scale) {
  const spot = (caption, point, anchor) => {
    const [x, y] = toXY(point).map((v) => v * scale);
    const [anchorX, anchorY] = toXY(anchor).map((v) => v * scale);
    return {
      caption, point, anchor, leader: point !== anchor, row: plane,
      x, y, half: isoHalfPx(caption), halfH: 8, scale: 1, anchorX, anchorY,
    };
  };
  const E = plane.parts[0].polygon[2];
  const [ex, ey] = toXY(E);
  const out = plane.parts.map(({ name, polygon: [p, q, r] }) => {
    const center = p.map((v, k) => (v + q[k] + r[k]) / 3);
    return spot(name, center, center);
  });
  out.push(spot(plane.label, fromXY(ex, ey + 36 / scale), E));
  return out;
}

// 等温截面写在区内的名字。放不下的用短引线，仍留在三角形里。图例不走这里。
export function isothermCaptions(model, T, scale = 450) {
  const key = `${model.id}|${T}|${scale}`;
  const cached = isoCache.get(key);
  if (cached) return cached;
  const rows = horizontal(model, T).filter((row) => row.polygon && row.polygon.length >= 3);
  const best = new Map();
  for (const row of rows) {
    const area = polygonArea(row.polygon);
    const caption = row.label || row.name;
    const prev = best.get(caption);
    if (!prev || area > prev.area) best.set(caption, { area, row });
  }
  const pending = [];
  for (const [caption, spot] of best) {
    if (spot.row.parts) continue;
    // 小角和细条也要名字。顶点字母不是相名，四相平面除外。
    if (!(spot.area > 1e-4) || (spot.row.vertexLabels && spot.row.kind !== '四相平面')) continue;
    pending.push({ caption, area: spot.area, row: spot.row });
  }
  pending.sort((a, b) => a.area - b.area);
  const hosts = rows.map((row) => row.polygon);
  const homes = pending.map((item) => ({ caption: item.caption, box: isoHome(item, scale) })).filter((row) => row.box);
  const plane = rows.find((row) => row.parts);
  const out = plane ? planeCaptions(plane, scale) : [];
  const taken = out.map(spotBox);
  const anchors = out.map((spot) => ({ x: spot.anchorX, y: spot.anchorY }));
  if (model.id === 'limited') {
    const fourPhase = rows.find((row) => row.kind === '四相平面' && row.interiorLabel?.point);
    if (fourPhase) {
      const [ex, ey] = toXY(fourPhase.interiorLabel.point).map((v) => v * scale);
      anchors.push({ x: ex, y: ey });
      taken.push({ x0: ex - 7, y0: ey - 7, x1: ex + 7, y1: ey + 7 });
      // drawPhaseTags 把 E (L) 写在点正下方（SVG +18px 对应数学 y -18px），预留避让框免与四相标题重叠。
      taken.push({ x0: ex - 28, y0: ey - 29, x1: ex + 28, y1: ey - 7 });
    }
  }
  for (const item of pending) {
    const reserved = homes.filter((row) => row.caption !== item.caption).map((row) => row.box);
    const placed = placeIsoCaption(item, scale, taken, hosts, reserved, anchors, model.id === 'insoluble' || model.id === 'limited', model.id === 'limited');
    if (!placed) continue;
    taken.push(placed.box);
    anchors.push({ x: placed.spot.anchorX, y: placed.spot.anchorY });
    out.push(placed.spot);
  }
  if (model.id === 'limited' || horizontal(model, T).some((row) => row.polygon && row.polygon.length < 3)) {
    pullLeaving(out, scale);
  }
  isoCache.set(key, out);
  return out;
}

// 取景底边再往下。-0.22 时顶点 C 的字压在底部图例上。
export const SPACE_BOTTOM_ANCHOR = -0.42;

export function segmentHitsBox(a, b, box, pad = 1) {
  const x0 = box.x0 - pad;
  const y0 = box.y0 - pad;
  const x1 = box.x1 + pad;
  const y1 = box.y1 + pad;
  const inside = (p) => p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1;
  if (inside(a) || inside(b)) return true;
  const rect = [
    [{ x: x0, y: y0 }, { x: x1, y: y0 }],
    [{ x: x1, y: y0 }, { x: x1, y: y1 }],
    [{ x: x1, y: y1 }, { x: x0, y: y1 }],
    [{ x: x0, y: y1 }, { x: x0, y: y0 }],
  ];
  const cross = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const cuts = (p, q, r, s) => {
    const d1 = cross(p, q, r);
    const d2 = cross(p, q, s);
    const d3 = cross(r, s, p);
    const d4 = cross(r, s, q);
    return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
  };
  return rect.some(([r, s]) => cuts(a, b, r, s));
}

export function captionPixelWidth(text) {
  let width = 20;
  for (const ch of String(text)) {
    if (ch === '→') width += 40;
    else if (ch === '+') width += 36;
    else width += 42;
  }
  return Math.max(32, Math.ceil(width));
}

export function labelSites(reach = 0.28, step = 0.04) {
  const sites = [{ dx: 0, dy: 0 }];
  for (let dy = -reach; dy <= reach + 1e-9; dy += step) {
    for (let dx = -reach; dx <= reach + 1e-9; dx += step) {
      if (Math.abs(dx) < 1e-9 && Math.abs(dy) < 1e-9) continue;
      if (dx * dx + dy * dy > reach * reach + 1e-9) continue;
      sites.push({ dx, dy });
    }
  }
  return sites;
}

export function pickClearSite(sites, blocked) {
  let best = null;
  for (const site of sites) {
    if (blocked(site)) continue;
    const dist = Math.hypot(site.dx || 0, site.dy || 0);
    if (!best || dist < best.dist) best = { site, dist };
  }
  return best ? best.site : null;
}
