import { test, expect, type Locator } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('**/storage/v1/object/public/**', route => route.fulfill({
    contentType: 'image/svg+xml',
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><rect width="600" height="600" fill="#ececec"/></svg>',
  }));
});

async function checkCards(cards: Locator, showGenre: boolean) {
  await expect(cards.first()).toBeVisible();
  const count = await cards.count();
  await expect(cards.locator('[data-item-franchise]')).toHaveCount(showGenre ? count : 0);
  for (const card of await cards.all()) {
    await expect(card.locator('p')).toHaveCount(showGenre ? 2 : 1);
    await expect(card.locator('h3')).toHaveCSS('white-space', 'nowrap');
    await expect(card.locator('h3')).toHaveCSS('text-overflow', 'ellipsis');
    const gap = await card.evaluate(element => {
      const title = element.querySelector('h3')!;
      const price = title.nextElementSibling!;
      return price.getBoundingClientRect().top - title.getBoundingClientRect().bottom;
    });
    expect(gap).toBe(4);
    if (showGenre) {
      await expect(card.locator('[data-item-franchise]')).toHaveCSS('height', '16px');
      await expect(card.locator('[data-item-franchise]')).toHaveCSS('white-space', 'nowrap');
    }
  }
}

test('mixed home lists show genre labels uniformly and selecting a genre hides them only on recommendations', async ({ page }, info) => {
  await page.addInitScript(() => localStorage.setItem('oshi-interests', JSON.stringify(['치이카와'])));
  await page.goto('/');
  const recommended = page.getByRole('region', { name: '추천 상품', exact: true });
  const cards = recommended.locator('a[data-catalog-key]');
  const newest = page.getByRole('region', { name: '최근 매물 등록 상품', exact: true }).locator('a[data-catalog-key]');
  await checkCards(cards, true);
  await checkCards(newest, true);
  await page.screenshot({ path: info.outputPath('home-genre-labels.png') });
  await recommended.getByRole('button', { name: '치이카와', exact: true }).click();
  await checkCards(cards, false);
  await checkCards(newest, true);
  await recommended.getByRole('button', { name: '전체', exact: true }).click();
  await checkCards(cards, true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('all-genre search shows labels while genre browsing and character filters omit them', async ({ page }, info) => {
  await page.goto('/search?q=테스트 인형');
  const searchCards = page.getByRole('region', { name: '상품', exact: true }).locator('a[data-catalog-key]');
  await checkCards(searchCards, true);
  await expect(searchCards.first().locator('[data-item-franchise]')).toHaveText('카탈로그검증');
  await page.goto('/search?q=세트 비교 품목');
  await checkCards(page.getByRole('region', { name: '세트·일괄', exact: true }).locator('a[data-catalog-key]'), true);
  await page.goto('/browse?f=카탈로그검증');
  await checkCards(page.locator('a[data-catalog-key]'), false);
  await page.goto('/browse?f=카탈로그격자&c=하치와레');
  await checkCards(page.locator('a[data-catalog-key]'), false);
  await page.screenshot({ path: info.outputPath('browse-no-genre-labels.png') });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
