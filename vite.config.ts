import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

// 배포판에만 보안 정책(CSP)을 넣는다. 개발 서버는 인라인 스크립트를 써서 제외
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "font-src 'self'",
  "img-src 'self' data: blob:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  'upgrade-insecure-requests',
].join('; ');

const csp = (): Plugin => ({
  name: 'csp',
  apply: 'build',
  transformIndexHtml: (html) => html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />\n    <meta name="referrer" content="strict-origin-when-cross-origin" />`),
});

// GitHub Pages(/저장소이름/ 아래)에서도 그대로 열리도록 상대 경로로 빌드
export default defineConfig({
  base: './',
  plugins: [react(), csp()],
});
