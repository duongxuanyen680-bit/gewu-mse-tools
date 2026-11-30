import js from '@eslint/js';
import globals from 'globals';

// 分层（见 docs/architecture/ADR.md ADR-006）：
//   src/core      纯计算。不碰 DOM，不引 three，不引 core 以外的文件。
//   src/*.js      壳层与公共基础（scene、svg、theme、ui、export、marks、registry、main、launch）。
//   src/modules   各教学模块。只引 core 和公共基础，不引壳层，不互相引用。
const DOM_GLOBALS = ['window', 'document', 'localStorage', 'getComputedStyle', 'matchMedia', 'requestAnimationFrame', 'ResizeObserver']
  .map((name) => ({ name, message: 'src/core 是纯计算，不碰 DOM。' }));

export default [
  { ignores: ['dist/', 'node_modules/', 'qa/verify-out/'] },
  js.configs.recommended,
  {
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      globals: { ...globals.browser },
    },
    rules: {
      'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none' }],
      'no-empty': ['error', { allowEmptyCatch: true }],
    },
  },
  {
    files: ['src/core/**/*.js'],
    ignores: ['src/core/**/*.test.js'],
    languageOptions: { globals: { ...globals.es2023 } },
    rules: {
      'no-restricted-globals': ['error', ...DOM_GLOBALS],
      'no-restricted-imports': ['error', { patterns: [
        { group: ['../*', 'three', 'three/*'], message: 'src/core 只引 core 里的文件。' },
      ] }],
    },
  },
  {
    files: ['src/modules/**/*.js'],
    ignores: ['src/modules/**/*.test.js'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [
        { group: ['../main.js', '../registry.js', '../launch.js', '../launch-cloud.js'], message: '模块不引壳层。' },
        { group: ['./*', '!./fec-micro.js'], message: '模块之间不互相引用。' },
      ] }],
    },
  },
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
