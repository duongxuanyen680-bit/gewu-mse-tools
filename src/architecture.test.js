// 架构约束。每条对应 docs/architecture/ADR.md 里的一条决策；要放宽先改 ADR。
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, normalize, relative } from 'node:path/posix';
import { fileURLToPath } from 'node:url';
import { parse } from 'espree';
import { describe, expect, it } from 'vitest';
import { MODULES, NAV } from './registry.js';
import { markSvg } from './marks.js';
import { shape } from './launch-cloud.js';
import { THEME_KEY } from './theme.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url)).replaceAll('\\', '/');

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

  it('ADR-003 每个注册的模块都有标志、粒子形态和配色', () => {
    const css = read('src/styles.css');
    for (const { hash } of NAV) {
      expect(() => markSvg(hash), hash).not.toThrow();
      // 第一个模块用 :root 上的 --heat 缺省值。
      if (hash === MODULES[0].hash) continue;
      expect(css, hash).toMatch(new RegExp(`html\\[data-module="${hash}"\\][^{]*\\{[^}]*--heat:`));
    }
    for (const { hash } of MODULES) expect(shape(hash).length, hash).toBeGreaterThan(0);
  });

  it('ADR-003 人名代号只用 Gewu Serif 子集里的字，且只写在注册表里', () => {
    const subset = new Set('格物米勒吴氏奥氏鲍林布拉维柏氏吉布斯贝氏');
    for (const { persona } of MODULES) {
      for (const ch of persona) expect(subset.has(ch), persona).toBe(true);
    }
    const names = MODULES.map((mod) => mod.persona);
    const elsewhere = sources()
      .filter((file) => file !== 'src/registry.js')
      .filter((file) => names.some((name) => read(file).includes(`'${name}'`)));
    expect(elsewhere).toEqual([]);
  });

  it('ADR-004 SVG 元素只由 svg.js 建', () => {
    expect(offenders(/createElementNS|http:\/\/www\.w3\.org\/2000\/svg/, ['src/svg.js'])).toEqual([]);
  });

  it('ADR-005 颜色字符串只由 core/color.js 解析', () => {
    expect(offenders(/parseInt\([^)]*,\s*16\)|rgba\?\\\(|\[0-9a-f\]\{6\}/, ['src/core/color.js'])).toEqual([]);
  });

  it('ADR-007 设计变量只在 styles.css 取值，JS 不写回退色', () => {
    expect(offenders(/(?:cssVar\([^)]*\)|getPropertyValue\([^)]*\)(?:\.trim\(\))?)\s*\|\|\s*(?:'#|\()/)).toEqual([]);
  });

  it('ADR-009 样式只写在 styles.css，运行时不往 head 里塞样式表', () => {
    expect(offenders(/createElement\(\s*'style'\s*\)|document\.head\.append/)).toEqual([]);
  });

  it('ADR-010 首帧前的明暗脚本和 theme.js 读同一个存储键', () => {
    expect(read('index.html')).toContain(`localStorage.getItem('${THEME_KEY}')`);
  });

  it('ADR-011 测试不按 npm 脚本名决定跑什么', () => {
    const tests = [];
    const walk = (dir) => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) walk(path);
        else if (name.endsWith('.test.js')) tests.push(relative(ROOT, path));
      }
    };
    walk(join(ROOT, 'src'));
    expect(tests.filter((file) => file !== 'src/architecture.test.js' && read(file).includes('npm_lifecycle_event'))).toEqual([]);
  });

  it('ADR-006 源码的静态引用没有环', () => {
    const graph = new Map(sources().map((file) => [file, [...read(file).matchAll(/^import[^'"]*from\s+'(\.[^']+)'/gm)]
      .map((m) => normalize(join(dirname(file), m[1])))]));
    const cycles = [];
    const state = new Map();
    const visit = (file, path) => {
      if (state.get(file) === 'done') return;
      if (state.get(file) === 'open') {
        cycles.push([...path.slice(path.indexOf(file)), file].join(' → '));
        return;
      }
      state.set(file, 'open');
      for (const dep of graph.get(file) || []) visit(dep, [...path, file]);
      state.set(file, 'done');
    };
    for (const file of graph.keys()) visit(file, []);
    expect(cycles).toEqual([]);
  });

  it('ADR-012 每个导出都有别的文件在用', () => {
    const everything = (dir) => readdirSync(dir).flatMap((name) => {
      const path = join(dir, name);
      return statSync(path).isDirectory() ? everything(path) : [relative(ROOT, path)];
    });
    const readers = [...everything(join(ROOT, 'src')), ...everything(join(ROOT, 'qa')).filter((f) => f.endsWith('.mjs')), 'run-audit.mjs']
      .filter((file) => file.endsWith('.js') || file.endsWith('.mjs'));
    const texts = new Map(readers.map((file) => [file, read(file)]));
    const unused = [];
    for (const file of sources()) {
      for (const [, name] of read(file).matchAll(/^export (?:async )?(?:function|const|let|class) (\w+)/gm)) {
        const word = new RegExp(`\\b${name}\\b`);
        if (![...texts].some(([other, text]) => other !== file && word.test(text))) unused.push(`${file} ${name}`);
      }
    }
    expect(unused).toEqual([]);
  });

  it('ADR-013 styles.css 里的类和变量都有读者', () => {
    const css = read('src/styles.css').replace(/\/\*[\s\S]*?\*\//g, '');
    const code = sources().map(read).join('\n') + read('index.html');
    const used = (name) => new RegExp(`(?<![\\w-])${name}(?![\\w-])`).test(code)
      // 按前缀拼出来的类名或变量名，如 lat-swatch-\${kind}、--atom-\${el}、--h\${i}。
      || name.split('-').some((_, i, parts) => i > 0 && code.includes(`${parts.slice(0, i).join('-')}-\${`))
      || code.includes(`${name.replace(/\d+$/, '')}\${`);
    const selectors = css.replace(/\{[^{}]*\}/g, '{}');
    const classes = [...new Set([...selectors.matchAll(/\.([a-zA-Z][\w-]*)/g)].map((m) => m[1]))];
    expect(classes.filter((name) => !used(name))).toEqual([]);
    const vars = [...new Set([...css.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]))];
    const read_ = (name) => css.includes(`var(${name})`) || css.includes(`var(${name},`) || used(name);
    expect(vars.filter((name) => !read_(name))).toEqual([]);
  });

  it('ADR-015 函数自身不超过上限（嵌套函数各算各的）', () => {
    // 上限随拆分逐步收紧，只降不升。
    const LIMIT = 170;
    const tooLong = [];
    for (const file of sources()) {
      const fns = [];
      const visit = (node) => {
        if (!node || typeof node.type !== 'string') return;
        if (/Function/.test(node.type)) fns.push(node);
        for (const [key, value] of Object.entries(node)) {
          if (key === 'loc') continue;
          if (Array.isArray(value)) value.forEach(visit);
          else if (value && typeof value === 'object') visit(value);
        }
      };
      visit(parse(read(file), { ecmaVersion: 2023, sourceType: 'module', loc: true }));
      const lines = (fn) => fn.loc.end.line - fn.loc.start.line + 1;
      const inside = (inner, outer) => inner !== outer && inner.loc.start.line >= outer.loc.start.line && inner.loc.end.line <= outer.loc.end.line;
      for (const fn of fns) {
        const nested = fns.filter((other) => inside(other, fn));
        const direct = nested.filter((other) => !nested.some((mid) => inside(other, mid)));
        const own = lines(fn) - direct.reduce((sum, other) => sum + lines(other), 0);
        if (own > LIMIT) tooLong.push(`${file}:${fn.loc.start.line} ${fn.id?.name || '(匿名)'} ${own} 行`);
      }
    }
    expect(tooLong).toEqual([]);
  });

  it('ADR-016 三元 core 各层只引下层', () => {
    const layers = ['geometry', 'models', 'regions', 'volumes', 'vertical', 'amounts', 'labels', 'style'];
    const upward = [];
    layers.forEach((layer, i) => {
      const text = read(`src/core/ternary-${layer}.js`);
      for (const [, dep] of text.matchAll(/from '\.\/ternary-(\w+)\.js'/g)) {
        if (layers.includes(dep) && layers.indexOf(dep) >= i) upward.push(`${layer} → ${dep}`);
      }
    });
    expect(upward).toEqual([]);
    const facade = read('src/core/ternary.js');
    expect(facade.split('\n').filter((line) => line && !line.startsWith('//') && !line.startsWith('export {'))).toEqual([]);
  });

  it('ADR-018 core 没有模块级可变状态：温度在模型值里，不在全局里', () => {
    // 放行的只有「首次用到才算、之后不变」的无参常量，以及相区 id 的流水号。
    const allowed = {
      'src/core/fec.js': ['cachedObstacles'],
      'src/core/ttt.js': ['cctCache', 'ratesCache'],
      'src/core/ternary-regions.js': ['fieldSerial'],
    };
    const found = sources()
      .filter((file) => file.startsWith('src/core/'))
      .flatMap((file) => [...read(file).matchAll(/^(?:export )?let (\w+)/gm)].map((m) => [file, m[1]]))
      .filter(([file, name]) => !(allowed[file] || []).includes(name))
      .map(([file, name]) => `${file} ${name}`);
    expect(found).toEqual([]);
    for (const file of ['src/core/ternary-models.js', 'src/core/ternary-iso.js']) {
      expect(read(file), file).not.toMatch(/setModelTemps|resetModelTemps|setIsoMelt|resetIsoMelt|ISO_MELT\b(?!_DEFAULT)/);
    }
  });
});
