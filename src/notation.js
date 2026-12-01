// 页面上的指数记号：把用户敲的各种写法归一给 core 解析，把 core 的解析错误讲成人话，把 core 的上横线换成页面统一的那一个。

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
