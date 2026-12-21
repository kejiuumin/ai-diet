import { defineConfig } from '@playwright/test';
import base from './playwright.config';

// 실데이터 빌드(dist-real)를 띄워 검사한다. DEMO 검사(playwright.config.ts)와 포트·폴더를 나눈다.
export default defineConfig({
  ...base,
  testDir: 'e2e-real',
  use: { ...base.use, baseURL: 'http://localhost:4182/' },
  webServer: { command: 'npx vite preview --outDir dist-real --port 4182 --strictPort', url: 'http://localhost:4182/', reuseExistingServer: false, timeout: 60_000 },
});
