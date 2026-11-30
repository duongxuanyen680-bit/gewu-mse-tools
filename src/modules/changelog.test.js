// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { CHANGELOG, mount, splitItem } from './changelog.js';

const css = readFileSync('src/styles.css', 'utf8');

beforeEach(() => {
  document.head.innerHTML = `<style>${css}</style>`;
  document.body.innerHTML = `
    <header class="topbar">
      <button class="export-btn" id="export" type="button">导出 PNG</button>
    </header>
    <div class="workspace">
      <div class="rail"></div>
      <aside class="sidebar" id="side"></aside>
      <main class="stage" id="stage"></main>
    </div>
  `;
  delete document.documentElement.dataset.module;
});

describe('更新日志文案规范', () => {
  it('日期严格降序排列且无重复日期', () => {
    const dates = CHANGELOG.map((e) => e.date);
    expect(new Set(dates).size).toBe(dates.length);
    for (let i = 1; i < dates.length; i += 1) {
      expect(dates[i - 1] > dates[i], `${dates[i - 1]} vs ${dates[i]}`).toBe(true);
    }
  });

  it('每条都有模块前缀与正文，不含旧版混用写法', () => {
    for (const entry of CHANGELOG) {
      expect(entry.items.length).toBeGreaterThan(0);
      for (const item of entry.items) {
        const { scope, body } = splitItem(item);
        expect(scope.length, item).toBeGreaterThan(0);
        expect(body.length, item).toBeGreaterThan(0);
        expect(item).not.toContain('连接线');
        expect(item).not.toContain('fcc');
        expect(item).not.toContain('12 px');
        expect(item).not.toContain('不须');
      }
    }
  });
});

describe('更新日志单栏布局', () => {
  it('mount 渲染页头、日期时间轴与前缀标签，side 保持空，destroy 清理样式', async () => {
    const side = document.querySelector('#side');
    const stage = document.querySelector('#stage');
    side.innerHTML = '<span>stale</span>';

    const handle = await mount(stage, side);

    expect(side.children).toHaveLength(0);
    expect(side.textContent).toBe('');
    expect(stage.querySelector('.cl-head .cl-mark')).not.toBeNull();
    expect(stage.querySelector('.cl-head h1')?.textContent).toBe('更新日志');
    expect(stage.querySelectorAll('.cl-entry')).toHaveLength(CHANGELOG.length);
    expect(stage.querySelectorAll('.cl-tag').length).toBeGreaterThanOrEqual(CHANGELOG.length);

    handle.destroy();
    expect(document.head.querySelectorAll('style')).toHaveLength(1);
  });

  it('data-module="crystal" 时保留侧栏和导出按钮', () => {
    const side = document.querySelector('#side');
    const exportBtn = document.querySelector('#export');

    document.documentElement.dataset.module = 'crystal';
    expect(getComputedStyle(side).display).not.toBe('none');
    expect(getComputedStyle(exportBtn).display).not.toBe('none');
  });

  it('data-module="changelog" 时隐藏空侧栏和导出按钮', () => {
    const side = document.querySelector('#side');
    const exportBtn = document.querySelector('#export');

    document.documentElement.dataset.module = 'changelog';
    expect(getComputedStyle(side).display).toBe('none');
    expect(getComputedStyle(exportBtn).display).toBe('none');
  });
});
