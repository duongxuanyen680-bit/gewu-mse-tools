import { createServer } from 'vite';
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';

const only = process.argv.slice(2);
const shots = [
  { hash: 'crystal', file: 'crystal.png' },
  { hash: 'stereo', file: 'stereo.png' },
  { hash: 'fe-c', file: 'fec.png' },
  { hash: 'structures', file: 'structures.png' },
  { hash: 'lattice', file: 'lattice.png' },
  { hash: 'dislocation', file: 'dislocation.png' },
  { hash: 'ternary', file: 'ternary.png' },
].filter((s) => only.length === 0 || only.includes(s.hash) || only.includes(s.file.replace('.png', '')));

const outDir = path.resolve('qa');
await mkdir(outDir, { recursive: true });

const server = await createServer({
  server: { port: 5199, strictPort: true, host: '127.0.0.1' },
  logLevel: 'error',
});
await server.listen();
const base = 'http://127.0.0.1:5199/';

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const problems = [];
page.on('pageerror', (err) => problems.push(`pageerror ${err.message}`));
page.on('console', (msg) => {
  if (msg.type() === 'error' || msg.type() === 'warning') problems.push(`${msg.type()} ${msg.text()}`);
});
page.on('response', (res) => {
  if (res.status() >= 400) problems.push(`http ${res.status()} ${res.url()}`);
});

try {
  for (const theme of ['light', 'dark']) {
    await page.goto(base, { waitUntil: 'domcontentloaded' });
    await page.evaluate((t) => localStorage.setItem('lattice-bench-theme', t), theme);
    await page.reload({ waitUntil: 'networkidle' });
    for (const shot of shots) {
      problems.length = 0;
      await page.goto(`${base}#${shot.hash}`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(800);
      const name = shot.file.replace('.png', `-${theme}.png`);
      await page.screenshot({ path: path.join(outDir, name) });
      if (problems.length) {
        console.error(`${shot.hash} ${theme}`, problems.join('\n'));
        process.exitCode = 1;
      } else {
        console.log(`ok ${name}`);
      }
    }
  }
} finally {
  await browser.close();
  await server.close();
}
