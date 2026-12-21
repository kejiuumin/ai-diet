// API 연결 준비 작업에서 바뀐 화면: 성분표 접기, 분야 검색, 검증 결과 묶음, 레시피 근거
import { expect, test } from '@playwright/test';

test('분야 식단: 휴대폰은 요약 줄 + 펼치기, PC는 성분표를 모두 펼친다', async ({ page, isMobile }) => {
  await page.goto('#/c/demo-places-cafe');
  const section = page.locator('section[aria-labelledby="labels-h"]');
  if (!isMobile) {
    await expect(section.locator('.labels .nlabel')).toHaveCount(6);
    await expect(section.locator('details')).toHaveCount(0);
    return;
  }
  const items = section.locator('details.deck-item');
  await expect(items).toHaveCount(6);
  // 접힌 상태에서도 표본·표본 수준·많이 등장한 유형이 보인다
  const first = items.first().locator('summary');
  await expect(first).toContainText(/답변 \d+개 \(인용 \d+개\)/);
  await expect(first.locator('.badge-lv')).toBeVisible();
  await expect(first.locator('.deck-top > span:not(.sr-only)')).toHaveCount(3);
  await expect(items.first().locator('.nlabel')).toBeHidden();
  // 키보드로 펼친다
  await first.focus();
  await page.keyboard.press('Enter');
  await expect(items.first().locator('.nlabel')).toBeVisible();
  // 모두 펼치기 / 접기
  const all = section.getByRole('button', { name: '모두 펼치기' });
  await all.click();
  for (let i = 0; i < 6; i++) await expect(items.nth(i).locator('.nlabel')).toBeVisible();
  await section.getByRole('button', { name: '모두 접기' }).click();
  await expect(items.nth(3).locator('.nlabel')).toBeHidden();
  // 접어도 세로 길이가 크게 줄어든다
  const h = await section.evaluate((el) => el.getBoundingClientRect().height);
  expect(h).toBeLessThan(1400);
});

test('분야 검색: 띄어쓰기 무시, 초성, 화살표 키 이동, 결과 없음', async ({ page }) => {
  await page.goto('#/explore');
  const q = page.getByLabel('분야 검색');
  await q.fill('카 페');
  await expect(page.getByRole('heading', { name: /검색 결과 \d+개/ })).toBeVisible();
  await expect(page.locator('.ccard').first()).toContainText('카페');
  await q.fill('ㅋㅍ');
  await expect(page.locator('.ccard-name').filter({ hasText: /^커피 \(예시\)$/ })).toBeVisible();
  // ↓로 첫 결과, ↓로 다음 결과
  await q.focus();
  await page.keyboard.press('ArrowDown');
  const links = page.locator('.ccards .ccard a');
  await expect(links.first()).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(links.nth(1)).toBeFocused();
  await q.fill('없는분야이름');
  await expect(page.getByText('조건에 맞는 분야가 없어요.')).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: '검색 결과 0개' })).toHaveCount(1);
  await q.press('Escape');
  await expect(q).toHaveValue('');
});

test('분야 선택 상자: 검색 결과 없음과 고른 분야 유지', async ({ page }) => {
  await page.goto('#/recipe?c=demo-places-cafe&m=full');
  const sel = page.getByLabel('분야 선택');
  await expect(sel).toHaveValue('demo-places-cafe');
  await page.getByLabel('분야 검색').fill('없는분야');
  await expect(page.getByText(/에 맞는 분야가 없어요/)).toBeVisible();
  await expect(sel).toHaveValue('demo-places-cafe'); // 검색으로 고른 값이 사라지지 않는다
});

test('검증 결과: 표시에서 뺀 자료와 주의할 점을 종류별로 나눈다', async ({ page }) => {
  await page.goto('#/c/demo-case-edge');
  const excluded = page.getByRole('note', { name: '표시에서 뺀 자료' });
  await expect(excluded).toContainText('수치 관계');
  await expect(excluded).toContainText('인용한 답변');
  const caution = page.getByRole('note', { name: '주의할 점' });
  await expect(caution).toContainText('빠진 값');
  await expect(caution).toContainText('AI 표본');
});

test('레시피: 조건 근거를 관측·사용자·목적·분야 특성·기본으로 나눠 보여 준다', async ({ page }) => {
  await page.goto('#/recipe?c=demo-places-cafe&t=public,community&x=paper&g=research');
  await page.locator('.why summary').click();
  await expect(page.locator('.why-group')).toHaveCount(5);
  await expect(page.getByRole('region', { name: '관측 데이터' })).toContainText('근거: GenRank.com 관측 · 공공 — 이 분야(카페 (예시)) · 2026-12-20 주 (DEMO)');
  await expect(page.getByRole('region', { name: '사용자 선택' })).toContainText('관측할 수 없는 조건');
  await expect(page.getByRole('region', { name: '정보 목적' })).toContainText('학술·연구');
  await expect(page.getByRole('region', { name: '분야 특성' })).toContainText('장소 탐색');
  await expect(page.locator('.disclaimer')).toContainText('아직 검증하지 않았어요');
});

test('문서 제목과 설명이 화면에 맞게 바뀐다', async ({ page }) => {
  await page.goto('#/');
  await expect(page).toHaveTitle('AI DIET · AI 정보 편식 검사소');
  await page.goto('#/explore');
  await expect(page).toHaveTitle(/^분야 탐색 · /);
  await page.goto('#/c/demo-places-cafe');
  await expect(page).toHaveTitle(/^카페 \(예시\)의 AI 정보 식단 · /);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /카페 \(예시\) 분야/);
  await page.goto('#/recipe');
  await expect(page).toHaveTitle(/^정보 레시피 · /);
});
