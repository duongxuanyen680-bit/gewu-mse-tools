// 画面右上角的工具按钮。各模块共用同一套图标和样式。
const ICONS = {
  cube: '<path d="M12 3 20 7.5v9L12 21l-8-4.5v-9Z"/><path d="M12 12 20 7.5M12 12 4 7.5M12 12v9"/>',
  reset: '<path d="M4 12a8 8 0 1 0 2.3-5.6M4 4v4.5h4.5"/>',
  spin: '<path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v5h-5"/>',
  download: '<path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 19.5h14"/>',
  top: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
  curves: '<path d="M4 5c2.2 6.2 6.5 11.2 16 14M4 5c4.5 2.8 10.2 4.8 16 5.8M4 19h16"/>',
};

export function tool(id, label, icon) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'tool';
  button.id = id;
  button.title = label;
  button.setAttribute('aria-label', label);
  button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[icon]}</svg><span>${label}</span>`;
  return button;
}

export function stageTools(...buttons) {
  const bar = document.createElement('div');
  bar.className = 'stage-tools';
  bar.append(...buttons);
  return bar;
}
