import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startApp } from '../../qa/shell-lib.mjs';

const PORT = 5196;
let app;
let browser;

function de(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

beforeAll(async () => {
  app = await startApp({ port: PORT });
  browser = app.browser;
}, 40000);

afterAll(async () => {
  await app?.close();
});

async function columnColors(page, carbons) {
  const shot = await page.screenshot();
  const locs = await page.evaluate((carbons) => {
    const svg = document.querySelector('svg.stage-svg');
    const pt = svg.createSVGPoint();
    const ctm = svg.getScreenCTM();
    const yOf = (t) => {
      pt.x = 64;
      pt.y = 22 + ((1600 - t) / 1050) * 570;
      return pt.matrixTransform(ctm).y;
    };
    const blocked = [1148, 727].map(yOf);
    const temps = [];
    for (let t = 1120; t >= 560; t -= 40) {
      const y = yOf(t);
      if (blocked.some((line) => Math.abs(y - line) <= 3)) continue;
      temps.push(t);
    }
    return carbons.flatMap((c) => temps.map((t) => {
      pt.x = 64 + (c / 6.69) * 868;
      pt.y = 22 + ((1600 - t) / 1050) * 570;
      const s = pt.matrixTransform(ctm);
      return { c, t, x: s.x, y: s.y };
    }));
  }, carbons);
  const colors = await page.evaluate(async ({ png, locs }) => {
    const img = new Image();
    img.src = `data:image/png;base64,${png}`;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);
    return locs.map((loc) => {
      const x = Math.round(loc.x);
      const y = Math.round(loc.y);
      const read = (dx) => {
        const px = ctx.getImageData(x + dx, y, 1, 1).data;
        return [px[0], px[1], px[2]];
      };
      return { ...loc, x, left: read(-4), seam: [-1, 0, 1].map(read), right: read(4) };
    });
  }, { png: shot.toString('base64'), locs });
  return colors;
}

describe('按相竖线', () => {
  it('2.11 和 4.30 两列没有比两侧更暗或更亮的缝', async () => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
    const failures = [];
    for (const theme of ['light', 'dark']) {
      await page.goto(`http://127.0.0.1:${PORT}/#fe-c`, { waitUntil: 'networkidle' });
      await page.evaluate((theme) => localStorage.setItem('lattice-bench-theme', theme), theme);
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForSelector('svg.stage-svg');
      const rows = await columnColors(page, [2.11, 4.3]);
      expect(rows.length).toBeGreaterThanOrEqual(20);
      for (const row of rows) {
        for (const [dx, rgb] of row.seam.entries()) {
          const dL = de(rgb, row.left);
          const dR = de(rgb, row.right);
          const ok = (dL < 2 && dR < 2) || Math.min(dL, dR) < 1;
          if (!ok) failures.push(`${theme} ${row.c}% ${row.t}°C dx${dx - 1} ${rgb} L${dL.toFixed(1)} R${dR.toFixed(1)}`);
        }
      }
    }
    expect(failures).toEqual([]);
    await page.close();
  }, 60000);
});
