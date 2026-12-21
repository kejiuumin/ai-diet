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
  "base-uri 'self'", // 분야별 정적 페이지(c/키/)가 <base>로 사이트 뿌리를 가리킨다
  "form-action 'none'",
  'upgrade-insecure-requests',
].join('; ');

const csp = (): Plugin => ({
  name: 'csp',
  apply: 'build',
  transformIndexHtml: (html) => html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />\n    <meta name="referrer" content="strict-origin-when-cross-origin" />`),
});

// 공유 미리보기 이미지: SNS·메신저는 절대 주소만 읽으므로 배포 주소를 붙인다 (이미지는 scripts/og-image.mjs로 만든 public/og.png)
const og = (): Plugin => ({
  name: 'og-image',
  transformIndexHtml: (html) =>
    html.replace(
      '<meta name="twitter:card" content="summary" />',
      [
        `<meta property="og:image" content="${SITE_URL}og.png" />`,
        '<meta property="og:image:width" content="1200" />',
        '<meta property="og:image:height" content="630" />',
        '<meta property="og:image:alt" content="AI DIET: AI 6곳의 답변에 가장 많이 등장한 출처 유형 (출처: GenRank.com, AI DIET 가공)" />',
        '<meta name="twitter:card" content="summary_large_image" />',
        `<meta name="twitter:image" content="${SITE_URL}og.png" />`,
      ].join('\n    '),
    ),
});

// GitHub Pages(/저장소이름/ 아래)에서도 그대로 열리도록 상대 경로로 빌드
// 데이터: 기본은 실데이터(public/data). `--mode demo` 빌드만 DEMO 데이터를 쓴다 (브라우저 테스트용)
// 배포 주소 (검색엔진용 기준 주소·사이트맵). 다른 곳에 배포하면 SITE_URL 환경 변수로 바꾼다
export const SITE_URL = process.env.SITE_URL ?? 'https://kejiuumin.github.io/ai-diet/';

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [react(), csp(), og()],
  define: { 'import.meta.env.VITE_DATA': JSON.stringify(mode === 'demo' ? 'demo' : 'real'), 'import.meta.env.VITE_SITE_URL': JSON.stringify(SITE_URL) },
}));
