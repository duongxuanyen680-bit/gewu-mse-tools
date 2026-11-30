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

// 都走顶栏的导出，导出结果只在一处提示。
export function exportPng() {
  document.querySelector('#export')?.click();
}

// core 的密勒指数用 U+0305。页面统一印成 U+0304，core 字符串不动。
export function showBars(text) {
  return String(text).replaceAll('\u0305', '\u0304');
}

export function normalizeIndexText(text) {
  return String(text ?? '')
    .replace(/\u3000/g, ' ')
    .replace(/[\uFF01-\uFF5E]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0))
    .replace(/[【〔「]/g, '[')
    .replace(/[】〕」]/g, ']')
    .replace(/[〈《]/g, '⟨')
    .replace(/[〉》]/g, '⟩')
    .replace(/[,，、;；]/g, ' ')
    .replace(/[−–—¯]/g, '-')
    .replaceAll('\u0304', '\u0305');
}

export function explainIndexError(raw, normalized, err) {
  const msg = err?.message || '无法解析指数';
  if (msg !== '无法解析指数') return msg;
  const s = String(normalized ?? '').trim();
  if (/\d\.\d|\.\d/.test(s)) return '指数请写整数或分数（如 1/2），不要写小数';
  if (/-\s*\d+(?:\/\d+)?\u0305/.test(s)) return '负号「-」和上横线不能同时写在同一个数字上';
  if (/(?:^|\s)\/|\/(?:\s|$)|\/[^\d]|\d+\/\d+\//.test(s)) return '分数写法不完整，请写成如 1/2 的形式';
  // eslint-disable-next-line no-misleading-character-class -- 上横线 U+0305 在这里是单独要删掉的字符，不是跟前一个字组合。
  const bad = s.replace(/[()[\]⟨⟩<>{}\s0-9+\-/\u0305]/g, '')[0];
  if (bad) return `含无法识别的字符「${bad}」，请只输入数字、负号或分数`;
  return `无法解析「${String(raw ?? '').trim()}」，请用空格或逗号分隔整数或分数，例如 1 1 1 或 1 -1 0`;
}
