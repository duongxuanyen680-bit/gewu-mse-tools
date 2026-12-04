// @vitest-environment happy-dom
// 对外契约：用户浏览器、收藏的链接、导出的文件和部署都依赖它们，改了会悄悄伤到已有用户。
// 要改先在 docs/architecture/ADR.md 说明迁移办法，再改这里。
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { downloadCanvas } from './export.js';
import { NAV } from './registry.js';
import { THEME_KEY } from './theme.js';

describe('对外契约', () => {
  it('地址栏 hash：收藏的链接都还能打开', () => {
    expect(NAV.map((mod) => mod.hash)).toEqual(['crystal', 'stereo', 'fe-c', 'structures', 'lattice', 'dislocation', 'ternary', 'ttt', 'changelog']);
  });

  it('明暗偏好存在 localStorage 的这个键里，改名会丢掉所有用户记住的明暗', () => {
    expect(THEME_KEY).toBe('lattice-bench-theme');
  });

  it('导出的 PNG 文件名是「模块-年月日-时分秒.png」', () => {
    const canvas = {
      width: 800,
      height: 600,
      getContext: () => ({ save() {}, restore() {}, strokeText() {}, fillText() {} }),
      toDataURL: () => 'data:image/png;base64,AA==',
    };
    expect(downloadCanvas(canvas, 'fe-c')).toMatch(/^fe-c-\d{8}-\d{6}\.png$/);
  });

  it('部署：带内容哈希的 /assets/* 长期缓存', () => {
    const headers = readFileSync('public/_headers', 'utf8');
    expect(headers).toMatch(/^\/assets\/\*\n\s+Cache-Control: public, max-age=31536000, immutable/m);
  });

  it('分享预览图：og:image 指向的文件在 public/ 里，构建后随站点发布', () => {
    const html = readFileSync('index.html', 'utf8');
    const file = html.match(/<meta property="og:image" content="https:\/\/mse-tools\.pages\.dev\/([^"]+)"/)?.[1];
    expect(file).toBeTruthy();
    expect(existsSync(`public/${file}`)).toBe(true);
  });
});
