import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ATOM_FIXED, FEC_BAND, FEC_FILL, PHASE, UI } from './palette.js';
import { CATALOG, TYPICAL, realize } from './structures.js';

const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');

function hexToLab(hex) {
  const n = parseInt(hex.slice(1), 16);
  const lin = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const [r, g, b] = lin;
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f((0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047);
  const fy = f((0.2126729 * r + 0.7151522 * g + 0.072175 * b) / 1.0);
  const fz = f((0.0193339 * r + 0.119192 * g + 0.9503041 * b) / 1.08883);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

function deltaE00(hexA, hexB) {
  const [L1, a1, b1] = hexToLab(hexA);
  const [L2, a2, b2] = hexToLab(hexB);
  const rad = (d) => (d * Math.PI) / 180;
  const deg = (r) => (r * 180) / Math.PI;
  const C1 = Math.hypot(a1, b1);
  const C2 = Math.hypot(a2, b2);
  const Cb = (C1 + C2) / 2;
  const G = 0.5 * (1 - Math.sqrt(Cb ** 7 / (Cb ** 7 + 25 ** 7)));
  const a1p = (1 + G) * a1;
  const a2p = (1 + G) * a2;
  const C1p = Math.hypot(a1p, b1);
  const C2p = Math.hypot(a2p, b2);
  const h1p = C1p ? (deg(Math.atan2(b1, a1p)) + 360) % 360 : 0;
  const h2p = C2p ? (deg(Math.atan2(b2, a2p)) + 360) % 360 : 0;
  const dLp = L2 - L1;
  const dCp = C2p - C1p;
  let dhp = 0;
  if (C1p * C2p) {
    if (Math.abs(h2p - h1p) <= 180) dhp = h2p - h1p;
    else if (h2p - h1p > 180) dhp = h2p - h1p - 360;
    else dhp = h2p - h1p + 360;
  }
  const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin(rad(dhp / 2));
  const Lbp = (L1 + L2) / 2;
  const Cbp = (C1p + C2p) / 2;
  let hbp = h1p + h2p;
  if (C1p * C2p) {
    if (Math.abs(h1p - h2p) <= 180) hbp = (h1p + h2p) / 2;
    else if (h1p + h2p < 360) hbp = (h1p + h2p + 360) / 2;
    else hbp = (h1p + h2p - 360) / 2;
  }
  const T = 1
    - 0.17 * Math.cos(rad(hbp - 30))
    + 0.24 * Math.cos(rad(2 * hbp))
    + 0.32 * Math.cos(rad(3 * hbp + 6))
    - 0.2 * Math.cos(rad(4 * hbp - 63));
  const dth = 30 * Math.exp(-(((hbp - 275) / 25) ** 2));
  const RC = 2 * Math.sqrt(Cbp ** 7 / (Cbp ** 7 + 25 ** 7));
  const SL = 1 + (0.015 * ((Lbp - 50) ** 2)) / Math.sqrt(20 + ((Lbp - 50) ** 2));
  const SC = 1 + 0.045 * Cbp;
  const SH = 1 + 0.015 * Cbp * T;
  const RT = -Math.sin(rad(2 * dth)) * RC;
  return Math.sqrt((dLp / SL) ** 2 + (dCp / SC) ** 2 + (dHp / SH) ** 2 + RT * (dCp / SC) * (dHp / SH));
}

describe('界面色写进样式表', () => {
  it('亮暗两套和原子色都出现在 styles.css', () => {
    for (const theme of [UI.light, UI.dark]) {
      for (const hex of Object.values(theme)) expect(css.toLowerCase()).toContain(hex.toLowerCase());
    }
    for (const hex of Object.values(ATOM_FIXED)) expect(css.toLowerCase()).toContain(hex.toLowerCase());
    for (const hex of new Set(Object.values(PHASE))) expect(hex).toMatch(/^#[0-9a-f]{6}$/);
    for (const hex of Object.values(FEC_FILL)) expect(hex).toMatch(/^#[0-9a-f]{6}$/);
    for (const hex of Object.values(FEC_BAND)) expect(hex).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('典型结构同图原子在亮暗主题下均有足够色差', () => {
    const rootBlock = css.match(/:root\s*\{([\s\S]*?)\}/)?.[1] ?? '';
    const darkBlock = css.match(/html\[data-theme="dark"\]\s*\{([\s\S]*?)\}/)?.[1] ?? '';
    const themes = {
      light: { ...ATOM_FIXED, C: UI.light.atomC, Si: UI.light.atomSi, Ti: UI.light.atomTi },
      dark: { ...ATOM_FIXED, C: UI.dark.atomC, Si: UI.dark.atomSi, Ti: UI.dark.atomTi },
    };
    for (const [el, hex] of Object.entries(themes.light)) {
      expect(rootBlock.toLowerCase(), `light --atom-${el}`).toContain(`--atom-${el.toLowerCase()}: ${hex.toLowerCase()}`);
    }
    for (const [el, hex] of Object.entries({ C: UI.dark.atomC, Si: UI.dark.atomSi, Ti: UI.dark.atomTi })) {
      expect(darkBlock.toLowerCase(), `dark --atom-${el}`).toContain(`--atom-${el.toLowerCase()}: ${hex.toLowerCase()}`);
    }

    const assertDistinct = (ids, minDeltaE) => {
      for (const id of ids) {
        const els = [...new Set(realize(id).atoms.map((a) => a.el))];
        for (const [mode, pal] of Object.entries(themes)) {
          for (let i = 0; i < els.length; i += 1) {
            for (let j = i + 1; j < els.length; j += 1) {
              const de = deltaE00(pal[els[i]], pal[els[j]]);
              expect(de, `${mode} ${id} ${els[i]}-${els[j]}`).toBeGreaterThanOrEqual(minDeltaE);
            }
          }
        }
      }
    };

    assertDistinct(TYPICAL.map((row) => row.id), 35);
    assertDistinct(['rutile', 'corundum', 'spinel', 'sio4'], 24);
    expect(CATALOG.some((item) => item.id === 'spinel')).toBe(true);
  });
});
