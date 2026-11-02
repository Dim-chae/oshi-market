import { test, expect } from '@playwright/test';

test('item cards keep text compact and align prices with optional identity and wrapped names', async ({ page }, info) => {
  await page.route('**/storage/v1/object/public/**', route => route.fulfill({
    contentType: 'image/svg+xml',
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><rect width="600" height="600" fill="#ececec"/></svg>',
  }));
  await page.goto('/browse?f=카탈로그검증');
  const cards = page.getByRole('region', { name: '상품별 시세', exact: true }).locator('a[data-catalog-key]');
  await expect(cards.first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const measure = () => cards.evaluateAll(elements => elements.map(card => {
    const title = card.querySelector('h3')!;
    const price = [...card.querySelectorAll('p')].find(p => p.textContent?.includes('원~') || p.textContent === '판매 매물 없음')!;
    const count = price.nextElementSibling!;
    const details = title.nextElementSibling;
    return {
      top: card.getBoundingClientRect().top,
      titleHeight: title.getBoundingClientRect().height,
      priceTop: price.getBoundingClientRect().top,
      countTop: count.getBoundingClientRect().top,
      identityGap: details ? details.getBoundingClientRect().top - title.getBoundingClientRect().bottom : null,
    };
  }));
  const checkRows = async () => {
    const measurements = await measure();
    for (const card of measurements) {
      const row = measurements.filter(other => Math.abs(card.top - other.top) < 1);
      for (const other of row) {
        expect(Math.abs(card.priceTop - other.priceTop)).toBeLessThan(1);
        expect(Math.abs(card.countTop - other.countTop)).toBeLessThan(1);
      }
      if (card.identityGap !== null) expect(card.identityGap).toBe(4);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    return measurements;
  };
  const initial = await checkRows();
  expect(initial.some(card => card.titleHeight === 20)).toBe(true);
  // Exercise two-line clamping without changing shared catalog fixture identities.
  await cards.first().locator('h3').evaluate(title => { title.textContent = '간격 검사 상품 이름 '.repeat(12); });
  const wrapped = await checkRows();
  expect(wrapped[0].titleHeight).toBe(40);
  await page.screenshot({ path: info.outputPath('item-card-spacing.png'), fullPage: true });
});
