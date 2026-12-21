import { defineConfig } from '@playwright/test';

// 빌드한 사이트(dist)를 로컬에서 띄워 실제 브라우저(설치된 Chrome)로 검사한다. 외부 네트워크를 쓰지 않는다.
export default defineConfig({
  testDir: 'e2e',
  timeout: 30_000,
  fullyParallel: true,
  workers: 2,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: [['list']],
  // 로컬은 설치된 Chrome, CI는 PW_CHANNEL=''로 Playwright Chromium
  use: { baseURL: 'http://localhost:4181/', channel: process.env.PW_CHANNEL === undefined ? 'chrome' : process.env.PW_CHANNEL || undefined, reducedMotion: 'reduce', acceptDownloads: true },
  webServer: { command: 'npx vite preview --port 4181 --strictPort', url: 'http://localhost:4181/', reuseExistingServer: false, timeout: 60_000 },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1366, height: 900 } } },
    { name: 'mobile', use: { viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true } },
  ],
});
