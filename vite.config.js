import { defineConfig } from 'vite';

// fec.seam.test.js 要起本机 Chrome。Windows 上给个默认位置，不用每次先设环境变量。
if (process.platform === 'win32') process.env.CHROME_PATH ||= 'C:/Program Files/Google/Chrome/Application/chrome.exe';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.js'],
  },
});
