import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';

// 실데이터(public/data) 빌드 점검: 접근성 위반 0, 가로 넘침 0, 콘솔 오류 0, (휴대폰) 터치 영역 44px.
// 값 자체(몇 %인지)는 주마다 바뀌므로 확인하지 않고, 화면의 규칙(표본 부족은 개수만, 상태별 안내 등)을 확인한다.
const PAGES = [
  '#/recipe?t=public,media', // 빠른 모드
  '#/check',
  '#/',
  '#/ai',
  '#/explore',
  '#/method',
  '#/c/products-food', // 등급을 매기는 2단계 분야
  '#/c/products-food-coffee', // 답변이 적은 세부 분야
  '#/c/activities-fitness', // 예전 AI 구성으로만 관측
  '#/c/content-music-jpop', // 이번 주 관측 없음
  '#/c/products-food/sources',
  '#/recipe',
  '#/recipe?c=products-food-coffee&t=public,community,media&v=shopping&g=research&d=1',
  '#/recipe?ai=openai/gpt-6-luna',
  '#/recipe?a=serpapi/naver-ai-overview&t=public',
];

async function check(page: Page, isMobile: boolean) {
  await expect(page.locator('main')).not.toContainText('불러오는 중');
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(axe.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  if (isMobile) {
    const small = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('button, .btn, select, input, .chip, .toc a, .nav a, .ccard a, .opt, summary')]
        .filter((e) => e.offsetParent !== null)
        .map((e) => (e.matches('input[type=checkbox], input[type=radio]') && e.closest('label') ? (e.closest('label') as HTMLElement) : e))
        .map((e) => ({ e, r: e.getBoundingClientRect() }))
        .filter(({ r }) => r.width > 0 && r.height < 44)
        .map(({ e, r }) => `${(e.textContent ?? e.getAttribute('aria-label') ?? e.tagName).trim().slice(0, 16)}(${Math.round(r.height)}px)`),
    );
    expect(small).toEqual([]);
  }
}

for (const path of PAGES) {
  test(`실데이터 화면 ${path}`, async ({ page, isMobile }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await page.goto(path);
    await check(page, isMobile);
    // DEMO 표시가 섞이지 않는다
    await expect(page.locator('main')).not.toContainText('DEMO');
    expect(errors).toEqual([]);
  });
}

test('홈: 출처 표기와 AI 6곳 요약', async ({ page }) => {
  await page.goto('#/');
  await expect(page.getByText('GenRank.com의 공식 발표가 아님').first()).toBeVisible();
  await expect(page.locator('.habits li')).toHaveCount(6);
});

test('세부 분야: 답변이 적으면 비율·등급 대신 개수와 상위 분야 안내', async ({ page }) => {
  await page.goto('#/c/products-food-coffee');
  await expect(page.getByText(/\d+\/\d+/).first()).toBeVisible();
  await expect(page.getByRole('link', { name: /식품 및 음료/ }).first()).toBeVisible();
});

test('상태 안내: 예전 구성만 관측된 분야와 관측 없는 분야', async ({ page }) => {
  await page.goto('#/c/activities-fitness');
  await expect(page.locator('main')).toContainText('2026-12-06');
  await page.goto('#/c/content-music-jpop');
  await expect(page.locator('main')).toContainText('관측');
});

test('AI 식습관 → 보완 레시피: AI가 미리 골라지고 덜 인용한 유형을 채울 수 있다', async ({ page }) => {
  await page.goto('#/ai');
  await page.getByRole('link', { name: /GPT-6 Luna.*보완 레시피|보완 레시피.*GPT-6 Luna/ }).click();
  await expect(page).toHaveURL(/#\/recipe/);
  await expect(page.getByLabel('붙여 넣을 AI')).toHaveValue('openai/gpt-6-luna');
  await page.getByRole('button', { name: '이 유형들을 더 원하는 출처로 넣기' }).click();
  await expect(page.locator('.summary-chips')).not.toContainText('더 원함 고르지 않음');
  await expect(page.getByLabel('생성된 프롬프트')).toContainText('[원하는 출처]');
});

test('레시피: 세부 분야는 상위 분야 관측을 근거로 쓰고 그 사실을 알린다', async ({ page }) => {
  await page.goto('#/recipe?c=products-food-coffee&t=public&m=full');
  await expect(page.locator('.warnings')).toContainText('상위 분야(식품 및 음료)');
  const levels = page.getByRole('list', { name: '근거 단계별 자료' });
  await expect(levels).toContainText('판단에 쓰지 않아요');
  await expect(levels).toContainText('판단에 쓸 수 있어요');
});

test('레시피: 분야 없이도 AI 전체 성향으로 만들고, 검색형 AI는 기준에서 뺀다', async ({ page }) => {
  await page.goto('#/recipe?t=public&m=full');
  await expect(page.getByRole('article', { name: '공공 관측 근거' })).toContainText('AI 전체 성향');
  await expect(page.getByRole('article', { name: '공공 관측 근거' })).not.toContainText('네이버');
  await expect(page.getByText('검색형 AI는 프롬프트를 넣는 방식이 아니라 기준에서 뺐어요')).toBeVisible();
});

test('관측된 사이트만 프롬프트에 넣는다 (원문 URL은 공개하지 않음)', async ({ page }) => {
  await page.goto('#/recipe?c=products-food&t=media&d=1');
  const prompt = (await page.getByLabel('생성된 프롬프트').textContent()) ?? '';
  expect(prompt).not.toMatch(/https?:\/\//);
});

test('검색엔진용 정적 페이지: 자바스크립트 없이도 요약·기준 주소·GenRank 링크가 있다', async ({ browser }) => {
  const ctx = await browser.newContext({ javaScriptEnabled: false });
  const page = await ctx.newPage();
  await page.goto('c/products-food-coffee/');
  await expect(page).toHaveTitle(/^커피의 AI 정보 식단 · /);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://kejiuumin.github.io/ai-diet/c/products-food-coffee/');
  await expect(page.locator('main')).toContainText('8개 중');
  await expect(page.getByRole('link', { name: /GenRank.com에서 '커피'/ })).toHaveAttribute('href', 'https://www.genrank.com/ko-kr/c/products-food-coffee');
  // 관측 없는 분야는 색인하지 않는다
  await page.goto('c/content-music-jpop/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  await ctx.close();
});

test('정적 페이지 주소로 들어와도 앱 화면이 뜨고, 앱 안 링크가 동작한다', async ({ page }) => {
  await page.goto('c/products-food-coffee/');
  await expect(page.getByRole('heading', { level: 1, name: '커피의 AI 정보 식단' })).toBeVisible();
  await expect(page.locator('.nutri, .label-deck, table').first()).toBeVisible();
  await expect(page.getByRole('link', { name: /GenRank.com에서 '커피' (AI 추천 브랜드 순위|전체 순위) 보기/ })).toHaveAttribute('href', 'https://www.genrank.com/ko-kr/c/products-food-coffee');
  await page.getByRole('link', { name: '이 분야로 레시피 만들기' }).click();
  await expect(page).toHaveURL(/#\/recipe\?c=products-food-coffee/);
  await expect(page.getByRole('form', { name: '레시피 조건 (빠른 모드)' })).toContainText('근거로 쓸 분야: 커피');
  await page.goto('method/');
  await expect(page.getByRole('heading', { level: 1, name: /어떻게 재나요/ })).toBeVisible();
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://kejiuumin.github.io/ai-diet/method/');
});

test('사이트맵과 robots', async ({ request }) => {
  const sm = await (await request.get('sitemap.xml')).text();
  expect(sm).toContain('<loc>https://kejiuumin.github.io/ai-diet/c/products-food-coffee/</loc>');
  expect(sm).not.toContain('content-music-jpop');
  expect(await (await request.get('robots.txt')).text()).toContain('Sitemap: https://kejiuumin.github.io/ai-diet/sitemap.xml');
});

test('분야 탐색: 전체 분야 수와 이번 주 관측 분야 수를 구분한다', async ({ page }) => {
  await page.goto('#/explore');
  await expect(page.locator('.explore .fine').first()).toContainText(/분야 622개 중 .*주 관측이 있는 분야 561개/);
});

test('공유 미리보기: 모든 페이지에 큰 이미지(og:image)와 그 파일이 있다', async ({ page, request }) => {
  for (const path of ['', 'c/products-food-coffee/', 'ai/']) {
    await page.goto(path);
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', 'https://kejiuumin.github.io/ai-diet/og.png');
    await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute('content', 'summary_large_image');
  }
  const img = await request.get('og.png');
  expect(img.status()).toBe(200);
  expect(img.headers()['content-type']).toContain('image/png');
});

test('분야 화면: GenRank.com 브랜드 순위 상위 3개를 발표 그대로 보여 주고, 전체 순위로 연결한다', async ({ page }) => {
  const rk = JSON.parse(readFileSync('public/data/rankings.json', 'utf8'));
  const key = 'products-food';
  const entry = rk.categories[key];
  test.skip(!entry, '이 분야 순위가 아직 없음');
  await page.goto(`#/c/${key}`);
  const sec = page.getByRole('region', { name: 'GenRank.com AI 추천 브랜드 순위' });
  await expect(sec.getByRole('listitem')).toHaveCount(entry.top.length);
  for (const r of entry.top) await expect(sec.getByRole('listitem').nth(r.rank - 1)).toContainText(r.name);
  await expect(sec).toContainText('그대로 옮겼어요');
  await expect(sec.getByRole('link', { name: /전체 순위 보기/ })).toHaveAttribute('href', `https://www.genrank.com/ko-kr/c/${key}`);
});

test('답변 성분표: 실제 분류표로 유형을 붙이고, AI를 고르면 평소 관측과 나란히 보여 준다', async ({ page }) => {
  await page.goto('#/check');
  await page.getByLabel(/AI 답변 \(링크/).fill('추천: https://m.blog.naver.com/a https://www.youtube.com/b https://www.kca.go.kr/c https://www.mois.go.kr/d');
  const res = page.getByRole('region', { name: '성분표 결과' });
  await expect(res.getByRole('status').first()).toContainText('사이트 4곳');
  await expect(res.getByRole('row', { name: /^공공/ })).toContainText('2곳');
  await expect(res).toContainText('주소 규칙(정부 주소)');
  await page.getByLabel('답변한 AI').selectOption({ label: 'GPT-6 Luna' });
  await expect(res.getByRole('columnheader', { name: /평소 GPT-6 Luna/ })).toContainText('AI 전체 성향');
  await expect(res).toContainText('AI DIET 가공');
});
