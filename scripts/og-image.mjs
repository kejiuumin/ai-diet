// 공유 미리보기 이미지(og:image, 1200×630) 만들기. 데이터가 바뀌면 다시 실행해 public/og.png를 갱신한다.
// 사용법: node scripts/og-image.mjs   (설치된 Chrome으로 그린다. CI에서는 돌리지 않고 결과 PNG를 저장소에 둔다)
// 숫자는 public/data/ai-profiles.json에서 바로 읽는다: AI마다 '기타'를 뺀 가장 많이 등장한 유형 하나.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { SOURCE_TYPE_INFO, SOURCE_TYPES } from '../src/domain/sourceTypes.ts';

const profiles = JSON.parse(readFileSync('public/data/ai-profiles.json', 'utf8'));
const manifest = JSON.parse(readFileSync('public/data/manifest.json', 'utf8'));
// 빈 페이지(setContent)는 file:// 글꼴을 막으므로 data URL로 넣는다
const font = `data:font/woff2;base64,${readFileSync(resolve('node_modules/pretendard/dist/web/variable/woff2/PretendardVariable.woff2')).toString('base64')}`;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const rows = profiles.profiles
  .map((p) => {
    const t = SOURCE_TYPES.filter((x) => x !== 'other').sort((a, b) => p.types[b].p - p.types[a].p)[0];
    return { name: p.name, type: t, p: p.types[t].p };
  })
  .sort((a, b) => b.p - a.p);

const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><style>
@font-face { font-family: P; src: url('${font}') format('woff2'); font-weight: 100 900; }
* { box-sizing: border-box; margin: 0; }
body { width: 1200px; height: 630px; background: #f6f3ec; color: #191919; font-family: P, sans-serif; padding: 56px 64px; display: grid; grid-template-columns: 1fr 600px; gap: 48px; word-break: keep-all; }
.kicker { font-size: 22px; font-weight: 800; letter-spacing: .02em; color: #1f6f4a; }
h1 { font-size: 64px; line-height: 1.15; font-weight: 900; letter-spacing: -0.03em; margin-top: 18px; }
.lead { font-size: 25px; line-height: 1.5; color: #555049; margin-top: 22px; }
.url { position: absolute; left: 64px; bottom: 52px; font-size: 22px; font-weight: 800; }
.card { background: #fff; border: 3px solid #191919; border-radius: 16px; padding: 26px 30px; align-self: center; }
.card h2 { font-size: 22px; font-weight: 900; border-bottom: 8px solid #191919; padding-bottom: 10px; margin-bottom: 8px; }
.row { display: grid; grid-template-columns: 220px 1fr; align-items: center; gap: 4px 16px; padding: 9px 0; border-bottom: 1px solid #e3ded3; }
.row:last-of-type { border-bottom: 0; }
.ai { font-size: 19px; font-weight: 800; line-height: 1.2; }
.val { font-size: 18px; color: #191919; display: flex; justify-content: space-between; }
.val b { font-weight: 900; }
.bar { grid-column: 2; height: 10px; background: #efebe2; border-radius: 5px; overflow: hidden; }
.bar i { display: block; height: 100%; border-radius: 5px; }
.src { font-size: 14px; color: #555049; margin-top: 12px; line-height: 1.45; }
</style></head><body>
<div>
  <p class="kicker">AI DIET · AI 정보 편식 검사소</p>
  <h1>당신의 AI는<br>무엇을 먹고<br>있을까?</h1>
  <p class="lead">AI 답변이 인용한 출처의 종류를 보고,<br>원하는 출처를 요청하는 질문을 만들어요.</p>
  <p class="url">kejiuumin.github.io/ai-diet</p>
</div>
<div class="card">
  <h2>AI마다 가장 많이 등장한 출처 유형</h2>
  ${rows
    .map(
      (r) => `<div class="row"><span class="ai">${esc(r.name)}</span><span class="val"><span>${esc(SOURCE_TYPE_INFO[r.type].label)}</span><b>${Math.round(r.p * 100)}%</b></span>
  <span class="bar"><i style="width:${(r.p * 100).toFixed(1)}%;background:${SOURCE_TYPE_INFO[r.type].color}"></i></span></div>`,
    )
    .join('\n  ')}
  <p class="src">답변 중 그 유형을 인용한 비율('기타' 제외). 출처: GenRank.com ${esc(manifest.weekStart)} 주 · AI DIET 가공(분야 ${profiles.profiles[0].scope.categories}개 합산). 답의 정확성·품질 평가가 아님</p>
</div>
</body></html>`;

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'chrome' });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(html, { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: 'public/og.png', type: 'png' });
await browser.close();
console.log('public/og.png', rows.map((r) => `${r.name} ${r.type} ${Math.round(r.p * 100)}%`).join(' / '));
