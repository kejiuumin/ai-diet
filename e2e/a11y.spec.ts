import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

// 모든 화면과 상태: 접근성 위반 0, 가로 넘침 0, 콘솔 오류 0, (휴대폰) 터치 영역 44px
const PAGES = [
  '#/',
  '#/explore',
  '#/c/demo-places-cafe',
  '#/c/demo-food-coffee',
  '#/c/demo-places-cafe/sources',
  '#/sources',
  '#/recipe',
  '#/check',
  '#/recipe?c=demo-content-film&t=public,media,community&x=paper,table',
  '#/method',
  '#/c/demo-food-coffee-capsule',
  '#/c/demo-services-telecom',
  '#/c/demo-case-edge',
  '#/c/demo-case-mismatch',
  '#/c/demo-case-sparse',
  '#/c/demo-case-partial',
  '#/c/demo-case-broken',
  '#/c/demo-case-error',
  '#/c/nope',
];

for (const path of PAGES) {
  test(`화면 점검 ${path}`, async ({ page, isMobile }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await page.goto(path);
    await expect(page.locator('main')).not.toContainText('불러오는 중');
    const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
    expect(axe.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`)).toEqual([]);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    if (isMobile) {
      const small = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('button, .btn, select, input, .chip, .toc a, .nav a, .ccard a, .opt, summary')]
          .filter((e) => e.offsetParent !== null)
          // 라벨로 감싼 체크박스·라디오는 라벨 전체가 터치 영역이다
          .map((e) => (e.matches('input[type=checkbox], input[type=radio]') && e.closest('label') ? (e.closest('label') as HTMLElement) : e))
          .map((e) => ({ e, r: e.getBoundingClientRect() }))
          .filter(({ r }) => r.width > 0 && r.height < 44)
          .map(({ e, r }) => `${(e.textContent ?? e.getAttribute('aria-label') ?? e.tagName).trim().slice(0, 16)}(${Math.round(r.height)}px)`),
      );
      expect(small).toEqual([]);
    }
    // 데모 사례 중 의도된 오류(불러오기 실패)는 콘솔 오류로 치지 않는다
    expect(errors.filter((e) => !e.includes('DEMO 불러오기 실패'))).toEqual([]);
  });
}
