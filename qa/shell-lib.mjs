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

// 测试用：在 port 上起本仓库的 Vite 开发服务器，再起一个 Chrome。返回地址、浏览器和收尾函数。
// 端口被占用时 Vite 直接失败（--strictPort），不会碰别人的进程。
export async function startApp({ port, webgl = false }) {
  const { spawn } = await import('node:child_process');
  const { fileURLToPath } = await import('node:url');
  const { chromium } = await import('playwright');
  const root = fileURLToPath(new URL('..', import.meta.url));
  const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--port', String(port), '--strictPort', '--host', '127.0.0.1'], {
    cwd: root,
    detached: process.platform !== 'win32',
    stdio: 'ignore',
  });
  const base = `http://127.0.0.1:${port}/`;
  const close = async (browser) => {
    await browser?.close();
    if (server.pid) {
      try { process.kill(-server.pid, 'SIGTERM'); } catch { server.kill('SIGTERM'); }
    }
  };
  for (let i = 0; ; i += 1) {
    try {
      if ((await fetch(base)).ok) break;
    } catch {
      // 服务器还在起
    }
    if (i >= 50) {
      await close();
      throw new Error('vite did not start');
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  const browser = await chromium.launch({ executablePath: CHROME, args: chromeArgs({ webgl }) });
  return { base, browser, close: () => close(browser) };
}
