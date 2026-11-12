import { test, expect } from '@playwright/test';

test('item cards show only one truncated title and a closely spaced price', async ({ page }, info) => {
  await page.route('**/storage/v1/object/public/**', route => route.fulfill({
    contentType: 'image/svg+xml',
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><rect width="600" height="600" fill="#ececec"/></svg>',
  }));
  await page.goto('/catalog?f=카탈로그검증');
  const cards = page.getByRole('region', { name: '상품별 시세', exact: true }).locator('a[data-catalog-key]');
  await expect(cards.first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const check = async () => {
    for (const card of await cards.all()) {
      await expect(card.locator('h3')).toHaveCSS('white-space', 'nowrap');
      await expect(card.locator('h3')).toHaveCSS('text-overflow', 'ellipsis');
      await expect(card.locator('h3')).toHaveCSS('overflow', 'hidden');
      await expect(card.locator('p')).toHaveCount(1);
      await expect(card.locator('p')).toHaveText(/^(?:[\d,]+원~|최근 거래 [\d,]+원|판매 매물 없음)$/);
      const metrics = await card.evaluate(element => {
        const title = element.querySelector('h3')!;
        const price = element.querySelector('p')!;
        return { titleHeight: title.getBoundingClientRect().height, gap: price.getBoundingClientRect().top - title.getBoundingClientRect().bottom };
      });
      expect(metrics.titleHeight).toBe(20);
      expect(metrics.gap).toBe(4);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  };
  await check();
  await cards.first().locator('h3').evaluate(title => { title.textContent = '긴 상품명 말줄임표 검사 '.repeat(12); });
  await check();
  expect(await cards.first().locator('h3').evaluate(title => title.scrollWidth > title.clientWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath('minimal-item-cards.png') });
});
