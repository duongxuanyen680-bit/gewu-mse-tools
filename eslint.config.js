import js from '@eslint/js';
import globals from 'globals';

// 分层（见 docs/architecture/ADR.md ADR-006）：
//   src/core      纯计算。不碰 DOM，不引 three，不引 core 以外的文件。
//   src/*.js      壳层与公共基础（scene、svg、theme、ui、export、marks、registry、main、launch）。
//   src/modules   各教学模块。只引 core 和公共基础，不引壳层，不互相引用；一个模块可拆成同名前缀的几个文件。
const DOM_GLOBALS = ['window', 'document', 'localStorage', 'getComputedStyle', 'matchMedia', 'requestAnimationFrame', 'ResizeObserver']
  .map((name) => ({ name, message: 'src/core 是纯计算，不碰 DOM。' }));

export default [
  { ignores: ['dist/', 'node_modules/', 'qa/verify-out/'] },
  js.configs.recommended,
  {
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
    },
    rules: {
      'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none' }],
      'no-empty': ['error', { allowEmptyCatch: true }],
    },
  },
  // 浏览器全局只给 core 以外的代码。core 是纯计算，只认语言自带的全局；globals.browser 里有 model、name、status 这类常用词，
  // 混进 core 会让写错的变量名逃过 no-undef。
  {
    files: ['**/*.js', '**/*.mjs'],
    ignores: ['src/core/**/*.js'],
    languageOptions: { globals: { ...globals.browser } },
  },
  {
    files: ['src/core/**/*.js'],
    ignores: ['src/core/**/*.test.js'],
    languageOptions: { globals: { ...globals.es2023, structuredClone: 'readonly' } },
    rules: {
      'no-restricted-globals': ['error', ...DOM_GLOBALS],
      'no-restricted-imports': ['error', { patterns: [
        { group: ['../*', 'three', 'three/*'], message: 'src/core 只引 core 里的文件。' },
      ] }],
    },
  },
  // 模块可以拆成同名前缀的几个文件（fec.js + fec-micro.js，ternary.js + ternary-*.js）。同一家的文件互相可引，别家的不行。
  ...['fec', 'ternary', null].map((family) => ({
    files: family ? [`src/modules/${family}.js`, `src/modules/${family}-*.js`] : ['src/modules/**/*.js'],
    ignores: ['src/modules/**/*.test.js', ...(family ? [] : ['src/modules/fec.js', 'src/modules/fec-*.js', 'src/modules/ternary.js', 'src/modules/ternary-*.js'])],
    rules: {
      'no-restricted-imports': ['error', { patterns: [
        { group: ['../main.js', '../registry.js', '../launch.js', '../launch-cloud.js'], message: '模块不引壳层。' },
        { group: ['./*', ...(family ? [`!./${family}-*.js`] : [])], message: '模块之间不互相引用。' },
      ] }],
    },
  })),
  {
    files: ['src/scene.js', 'src/svg.js', 'src/theme.js', 'src/ui.js', 'src/notation.js', 'src/export.js', 'src/marks.js'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [
        { group: ['./modules/*', './main.js', './registry.js', './launch.js'], message: '公共基础不认识具体模块和壳层。' },
      ] }],
    },
  },
  {
    files: ['**/*.test.js', 'qa/**/*.mjs', '*.mjs', '*.config.js'],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
];
