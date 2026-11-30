// 架构约束。每条对应 docs/architecture/ADR.md 里的一条决策；要放宽先改 ADR。
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = new URL('..', import.meta.url).pathname;

function sources(dir = join(ROOT, 'src')) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...sources(path));
    else if (name.endsWith('.js') && !name.endsWith('.test.js')) out.push(relative(ROOT, path));
  }
  return out.sort();
}

const read = (file) => readFileSync(join(ROOT, file), 'utf8');

function offenders(pattern, allowed = []) {
  return sources().filter((file) => !allowed.includes(file) && pattern.test(read(file)));
}

describe('架构约束', () => {
  it('ADR-002 三维画面只由 scene.js 建渲染器和轨道控制', () => {
    expect(offenders(/new\s+THREE\.WebGLRenderer|from\s+'three\/addons\/controls\//, ['src/scene.js'])).toEqual([]);
  });

  it('ADR-002 scene.js 不按模块身份分支', () => {
    expect(read('src/scene.js')).not.toMatch(/dataset\.module/);
  });

  it('ADR-002 物体树的释放只有 disposeTree 一份', () => {
    // 模块只能释放自己共用的几何体和整个视图；材质和贴图的释放都走 disposeTree。
    expect(offenders(/\b(?:mat|material|map|texture)s?\??\.dispose\b/i, ['src/scene.js'])).toEqual([]);
  });

  it('ADR-001 本机 Chrome 的路径只在 qa/shell-lib.mjs', () => {
    const files = [...sources(), 'qa/shoot.mjs', 'qa/verify/verify.mjs', 'src/core/fec.seam.test.js', 'vite.config.js'];
    expect(files.filter((file) => /CHROME_PATH|google-chrome|chrome\.exe/.test(read(file)))).toEqual([]);
  });
});
