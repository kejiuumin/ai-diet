import { defineConfig } from 'vitest/config';

// 단위 테스트는 tests/만. 브라우저 테스트(e2e/)는 Playwright가 돌린다
export default defineConfig({ test: { include: ['tests/**/*.test.ts'] } });
