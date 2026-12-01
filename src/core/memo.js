// core 里按输入算好的结果缓存。缓存都从 memo() 领，参数一变（三元模型温度改了）由 clearMemos() 一起清空，
// 不必在别处列出每一个缓存。
const memos = new Set();

export function memo() {
  const map = new Map();
  memos.add(map);
  return map;
}

export function clearMemos() {
  for (const map of memos) map.clear();
}
