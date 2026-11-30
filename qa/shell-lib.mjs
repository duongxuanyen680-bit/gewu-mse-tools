// 本机 Chrome 的唯一出处。verify、qa 截图和 fec 接缝测试都从这里取路径和启动参数。
// CHROME_PATH 优先；没设时按平台给默认位置。
const DEFAULT_CHROME = {
  win32: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  darwin: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
};

export const CHROME = process.env.CHROME_PATH || DEFAULT_CHROME[process.platform] || '/usr/bin/google-chrome';

// WebGL 走 swiftshader，截图在没有显卡的机器上也稳定。
export function chromeArgs({ webgl = true } = {}) {
  const args = ['--no-sandbox', '--disable-dev-shm-usage'];
  if (webgl) args.push('--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader');
  return args;
}
