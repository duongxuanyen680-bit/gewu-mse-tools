// 存在用户浏览器里的键名，改了会丢掉所有人记住的明暗。index.html 首帧前的脚本读同一个键。
export const THEME_KEY = 'lattice-bench-theme';
const listeners = new Set();

export function themeNow() {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

function apply(theme) {
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', getComputedStyle(document.documentElement).getPropertyValue('--bg').trim());
  for (const fn of listeners) fn(theme);
}

export function initTheme() {
  let saved = null;
  try { saved = localStorage.getItem(THEME_KEY); } catch {}
  const theme = saved === 'light' || saved === 'dark'
    ? saved
    : (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  apply(theme);
}

export function toggleTheme() {
  const next = themeNow() === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem(THEME_KEY, next); } catch {}
  apply(next);
}

export function onTheme(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function cssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}
