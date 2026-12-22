import { expect, test, type Page } from '@playwright/test';

async function openMenuIfMobile(page: Page, isMobile: boolean) {
  if (isMobile) await page.getByRole('button', { name: '메뉴' }).click();
}

test('DISCOVER 흐름: 홈 → 분야 탐색 → 분야 식단 → 출처 탐험', async ({ page }) => {
  await page.goto('#/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('무엇을 먹고 있을까');
  await expect(page.getByRole('note').first()).toContainText('DEMO');
  await page.getByRole('link', { name: /분야 탐색/ }).first().click();
  await expect(page).toHaveURL(/#\/explore/);

  // 대분류 고르기 → 카드 → 분야 식단
  await page.getByRole('button', { name: /장소/ }).click();
  await page.getByRole('link', { name: /카페 \(예시\).*제한적|카페 \(예시\).*충분/ }).first().click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('카페 (예시)의 AI 정보 식단');
  await expect(page.getByRole('heading', { name: '이 분야를 읽는 법' })).toBeVisible();
  await expect(page.getByRole('table', { name: /AI별 출처 유형 등장률|출처 유형별로/ })).toBeVisible();
  await expect(page.locator('.nlabel')).toHaveCount(6);

  // 표에서 유형을 누르면 AI별 비교 그림이 그 유형으로 바뀐다
  await page.getByRole('button', { name: '공공', exact: true }).click();
  await expect(page.getByRole('heading', { name: /공공 등장률: AI별 비교/ })).toBeVisible();
  await expect(page.locator('.dots li')).toHaveCount(6);

  // 출처 탐험: DEMO 도메인은 .example, 이동 링크 없음
  await page.getByRole('link', { name: '출처 탐험에서 모두 보기' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('실제로 인용한 사이트');
  await expect(page.getByText(/상위 50개까지만/)).toBeVisible();
  const rows = page.locator('.dtable tbody tr');
  await expect(rows.first()).toContainText('.example');
  await page.getByLabel('출처 유형').selectOption('directory');
  for (const t of await page.locator('.dtable tbody .tcell-type').allTextContents()) expect(t).toContain('지도·목록');
  await page.getByLabel('도메인 검색').fill('zzz-없음');
  await expect(page.getByText('조건에 맞는 도메인이 없어요.')).toBeVisible();
  await page.getByRole('button', { name: '조건 지우기' }).click();
  await expect(rows.first()).toBeVisible();
});

test('공유 카드: 키보드로 열고, PNG 저장, Esc로 닫으면 초점 복귀', async ({ page }) => {
  await page.goto('#/c/demo-places-cafe');
  const open = page.getByRole('button', { name: '공유 카드' });
  await open.focus();
  await page.keyboard.press('Enter');
  const dlg = page.getByRole('dialog', { name: '공유 카드' });
  await expect(dlg).toBeVisible();
  await expect(dlg).toContainText('2026-12-20 주 (DEMO)');
  await expect(dlg).toContainText('AI별 답변');
  await expect(page.locator(':focus')).toHaveText('PNG로 저장');
  for (let i = 0; i < 4; i++) await page.keyboard.press('Tab');
  expect(await page.evaluate(() => !!document.activeElement?.closest('[role=dialog]'))).toBe(true);
  const [dl] = await Promise.all([page.waitForEvent('download'), dlg.getByRole('button', { name: 'PNG로 저장' }).click()]);
  expect(dl.suggestedFilename()).toMatch(/\.png$/);
  await page.keyboard.press('Escape');
  await expect(dlg).toHaveCount(0);
  await expect(open).toBeFocused();
});

test('USE 흐름: 정보 레시피를 만들고 복사, 주소로 조건 복원', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('#/recipe?m=full');
  await expect(page.getByText('분야를 고르지 않으면')).toBeVisible();

  // 알고 싶은 것을 적으면 이름이 겹치는 분야를 후보로 보여 준다 (AI 호출 없음)
  await page.getByLabel(/무엇을 알고 싶으세요/).fill('조용한 카페 추천해 줘');
  await page.getByRole('group', { name: '관련 분야 후보' }).getByRole('button', { name: /^카페 \(예시\)/ }).click();
  await expect(page.getByLabel('분야 선택')).toHaveValue('demo-places-cafe');

  await page.getByRole('radio', { name: /업무·실무/ }).check();
  await page.getByRole('checkbox', { name: /^공공/ }).first().check();
  await page.getByRole('checkbox', { name: /^커뮤니티/ }).first().check();
  await page.getByRole('radio', { name: '상세한 설명' }).check();
  await page.getByRole('checkbox', { name: /논문·연구 자료/ }).check();

  const result = page.getByRole('region', { name: '레시피 결과' });
  await expect(result.getByRole('article', { name: '공공 관측 근거' })).toBeVisible();
  await expect(result.getByRole('article', { name: '커뮤니티 관측 근거' })).toBeVisible();
  const prompt = result.getByLabel('생성된 프롬프트');
  await expect(prompt).toContainText('조용한 카페 추천해 줘');
  await expect(prompt).toContainText('존재하지 않는 출처');
  await expect(prompt).toContainText('논문');
  await expect(prompt).toContainText('판단 근거와 비교 기준');
  await expect(prompt).toContainText('기준 날짜');
  await expect(result.getByRole('list', { name: '근거 단계별 자료' })).toBeVisible();

  await result.getByRole('button', { name: '프롬프트 복사' }).click();
  await expect(result.getByText('복사했어요').first()).toBeVisible();
  // Windows 클립보드는 줄바꿈을 \r\n으로 바꾼다
  expect((await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, '\n')).toBe(await prompt.textContent());

  // 질문 내용은 주소에 남기지 않고, 나머지 조건은 주소로 복원된다
  expect(page.url()).toContain('c=demo-places-cafe');
  expect(page.url()).toContain('g=work');
  expect(page.url()).toContain('m=full');
  expect(page.url()).not.toContain(encodeURIComponent('조용한'));
  await page.reload();
  await expect(page.getByRole('checkbox', { name: /^공공/ }).first()).toBeChecked();
  await expect(page.getByRole('radio', { name: /업무·실무/ })).toBeChecked();
  await expect(page.getByRole('radio', { name: '상세한 설명' })).toBeChecked();
  await expect(page.getByLabel(/무엇을 알고 싶으세요/)).toHaveValue('');
});

test('레시피: 원하는 출처와 줄이고 싶은 출처는 겹치지 않는다', async ({ page }) => {
  await page.goto('#/recipe?c=demo-places-cafe&t=social&v=social,shopping');
  // 주소에서도 겹친 유형은 '줄일 출처'에서 빠진다
  await expect(page).toHaveURL(/v=shopping(&|$)/);
  await expect(page.locator('.summary-chips')).toContainText('줄임 쇼핑');
  await expect(page.getByLabel('생성된 프롬프트')).toContainText('쇼핑 출처는 꼭 필요할 때만');
});

test('레시피: 같은 선택이라도 분야 관측이 다르면 조건이 달라진다', async ({ page }) => {
  const shapeOf = async (key: string) => {
    await page.goto(`#/recipe?c=${key}&t=public,community,media&m=full`);
    const items = page.locator('.why li');
    await expect(page.getByLabel('생성된 프롬프트')).toBeVisible();
    await page.locator('.why summary').click();
    const tags = await items.evaluateAll((els) => els.map((e) => `${e.closest('.why-group')?.getAttribute('aria-label')}:${e.querySelector('b')?.textContent?.replace(/공공|커뮤니티|언론/g, 'T')}`));
    return tags.sort().join('\n');
  };
  const a = await shapeOf('demo-places-cafe');
  const b = await shapeOf('demo-services-delivery');
  expect(a).not.toBe(b);
});

test('레시피: 표본 부족·데이터 없음이면 관측을 근거로 쓰지 않는다', async ({ page }) => {
  await page.goto('#/recipe?c=demo-content-drama&t=social&m=full');
  await expect(page.getByRole('article', { name: 'SNS·영상 관측 근거' })).toContainText('판단할 수 있는 관측이 없어요');
  await expect(page.locator('.warnings')).toContainText('관측을 조건에 반영하지 않았어요');
  await page.goto('#/recipe?c=demo-food-coffee-capsule&t=shopping&m=full');
  await expect(page.getByText('분야는 기준 주 관측 데이터가 없어요.').first()).toBeVisible();
  await expect(page.locator('.why summary')).toContainText('0개는 관측 데이터 반영');
});

test('상태 화면: 오류·누락·부족·불일치·없음', async ({ page }) => {
  await page.goto('#/c/demo-case-broken');
  await expect(page.getByRole('alert')).toContainText('보여 줄 수 없습니다');
  await page.goto('#/c/demo-case-error');
  await expect(page.getByRole('alert')).toContainText('불러오지 못했습니다');
  await page.goto('#/c/demo-case-sparse');
  await expect(page.locator('.readings')).toContainText('판단하지 않아요');
  await page.goto('#/c/demo-case-mismatch');
  await expect(page.locator('.dots')).toHaveCount(0);
  await expect(page.getByText('분석 기간이 달라 나란히 비교하지 않아요')).toBeVisible();
  await page.goto('#/c/demo-case-edge');
  await expect(page.locator('.nlabel.empty')).toHaveCount(2);
  await expect(page.getByRole('note').filter({ hasText: '주의할 점' })).toContainText('자료 없음');
  await page.goto('#/c/demo-case-partial');
  await expect(page.getByText('도메인 목록이 없습니다')).toBeVisible();
  await page.goto('#/c/demo-food-coffee-capsule');
  await expect(page.getByText('아직 관측 데이터가 없어요')).toBeVisible();
  await page.goto('#/c/nope');
  await expect(page.getByText('없는 분야입니다.')).toBeVisible();
});

test('분야 탐색: 검색과 표본 수준 거르기', async ({ page }) => {
  await page.goto('#/explore');
  await page.getByLabel('분야 검색').fill('커피');
  await expect(page.getByRole('heading', { name: /검색 결과 3개/ })).toBeVisible();
  await page.getByRole('button', { name: '조건 지우기' }).click();
  await page.getByRole('button', { name: /데이터 없음/ }).click();
  const cards = page.locator('.ccard');
  await expect(cards).toHaveCount(2);
  for (const t of await cards.allTextContents()) expect(t).toContain('관측 데이터 없음');
});

test('메뉴: DISCOVER와 USE로 나뉘고, 휴대폰에서는 메뉴 버튼으로 연다', async ({ page, isMobile }) => {
  await page.goto('#/');
  const nav = page.locator('#site-nav');
  if (isMobile) {
    await expect(nav.getByRole('link', { name: '답변 성분표' })).toBeHidden();
    await expect(page.getByRole('button', { name: '메뉴' })).toHaveAttribute('aria-expanded', 'false');
  }
  await openMenuIfMobile(page, isMobile);
  if (isMobile) await expect(page.getByRole('button', { name: '메뉴' })).toHaveAttribute('aria-expanded', 'true');
  await expect(nav.getByRole('group', { name: /DISCOVER/ })).toHaveCount(1);
  await expect(nav.getByRole('group', { name: /USE/ })).toHaveCount(1);
  await nav.getByRole('link', { name: '답변 성분표' }).click();
  await expect(page).toHaveURL(/#\/check/);
  // 휴대폰에서는 이동 뒤 메뉴가 닫혀 링크가 접근성 트리에서 빠지므로 선택자로 확인한다
  await expect(nav.locator('a.nav-cta')).toHaveAttribute('aria-current', 'page');
  if (isMobile) await expect(page.getByRole('button', { name: '메뉴' })).toHaveAttribute('aria-expanded', 'false');
});

test('키보드: 본문 바로가기와 분석 방법 차례', async ({ page }) => {
  await page.goto('#/method');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: '본문으로 건너뛰기' })).toBeFocused();
  await page.getByRole('link', { name: '레시피 판정' }).click();
  await expect(page.locator('#m-recipe')).toBeFocused();
  expect(page.url()).toContain('#/method');
});

test('레시피 빠른 모드: 질문 → 원하는 출처 → AI 세 단계로 프롬프트를 만들고, 자세히 모드로 이어진다', async ({ page }) => {
  await page.goto('#/recipe');
  await expect(page.getByRole('button', { name: /빠른 모드/ })).toHaveAttribute('aria-pressed', 'true');
  const form = page.getByRole('form', { name: '레시피 조건 (빠른 모드)' });
  await expect(form.getByRole('group')).toHaveCount(3); // 단계 3개 (fieldset)
  await page.getByLabel(/무엇을 알고 싶으세요/).fill('조용한 카페 추천해 줘');
  await page.getByRole('group', { name: '관련 분야 후보' }).getByRole('button', { name: /^카페 \(예시\)/ }).click();
  await expect(form).toContainText('근거로 쓸 분야: 카페 (예시)');
  await form.getByRole('checkbox', { name: '공공' }).check();
  const prompt = page.getByLabel('생성된 프롬프트');
  await expect(prompt).toContainText('조용한 카페 추천해 줘');
  await expect(prompt).toContainText('공공');
  // 빠른 모드 결과는 근거 상세를 숨기고, 버튼으로 자세히 모드를 연다
  await expect(page.locator('.why')).toHaveCount(0);
  await page.getByRole('button', { name: '근거와 세부 조건 보기' }).click();
  await expect(page.getByRole('button', { name: /자세히/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.why')).toHaveCount(1);
  // 고른 조건은 그대로 이어진다
  await expect(page.getByLabel('분야 선택')).toHaveValue('demo-places-cafe');
  await expect(page.getByRole('checkbox', { name: /^공공/ }).first()).toBeChecked();
  await expect(page).toHaveURL(/m=full/);
});

test('답변 성분표: 예시 답변을 넣으면 사이트를 유형별로 세고, 다시 물어볼 질문을 만든다 (글은 주소에 남지 않음)', async ({ page }) => {
  await page.goto('#/check');
  await page.getByRole('button', { name: '예시 답변 넣기' }).click();
  const res = page.getByRole('region', { name: '성분표 결과' });
  await expect(res.getByRole('status').first()).toContainText('사이트 5곳');
  const row = (name: string) => res.getByRole('row', { name: new RegExp(`^${name}`) });
  await expect(row('포털·블로그')).toContainText('1곳');
  await expect(row('공공')).toContainText('없음');
  await expect(row('목록에 없음')).toContainText('1곳');
  await res.getByRole('checkbox', { name: /^공공/ }).check();
  const q = res.getByLabel('다시 물어볼 질문');
  await expect(q).toContainText('공공 출처가 없었어요');
  await expect(q).toContainText('지어내지 말고');
  expect(page.url()).not.toContain('blog');
  await res.getByRole('link', { name: '정보 레시피로 더 자세히' }).click();
  await expect(page).toHaveURL(/#\/recipe\?t=public/);
});

test('홈 첫 화면에서 예시 답변으로 바로 성분표를 본다', async ({ page }) => {
  await page.goto('#/');
  const hero = page.getByRole('region', { name: /무엇을 먹고 있을까/ });
  await expect(hero.getByRole('link', { name: '답변 성분표 보기' })).toHaveAttribute('href', '#/check');
  await hero.getByRole('link', { name: '예시 답변으로 바로 보기' }).click();
  const res = page.getByRole('region', { name: '성분표 결과' });
  await expect(res.getByRole('status').first()).toContainText('사이트 5곳');
  await expect(res.getByRole('row', { name: /^포털·블로그/ })).toContainText('있음 (1곳)');
});
