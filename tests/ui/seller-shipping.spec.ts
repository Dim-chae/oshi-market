import { test, expect } from '@playwright/test';

test('seller delivery methods sit side by side with prices and separate benefit conditions', async ({ page }, info) => {
  await page.goto('/sellers/test-shipping');
  const shipping = page.getByRole('region', { name: '배송 안내', exact: true });
  const normal = shipping.locator('dl > div').nth(0);
  const half = shipping.locator('dl > div').nth(1);
  await expect(normal).toHaveText('일반택배3,800원');
  await expect(half).toContainText('반값택배2,000원');
  for (const store of ['GS25', 'CU', '세븐일레븐']) await expect(half.getByText(store, { exact: true })).toBeVisible();
  const benefits = shipping.getByRole('list', { name: '배송 및 묶음 혜택' });
  await expect(benefits.getByRole('listitem')).toHaveText(['무료배송60,000원 이상 구매', '묶음할인3개 이상 10% 할인']);
  const normalBox = await normal.boundingBox(), halfBox = await half.boundingBox(), benefitsBox = await benefits.boundingBox();
  expect(normalBox!.y).toBe(halfBox!.y);
  expect(normalBox!.x + normalBox!.width).toBeLessThanOrEqual(halfBox!.x + 1);
  expect(benefitsBox!.y).toBeGreaterThan(halfBox!.y + halfBox!.height);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath('seller-shipping.png'), fullPage: true, caret: 'initial' });
  if (info.project.name === 'mobile') {
    await page.setViewportSize({ width: 320, height: 740 });
    await expect(half.getByText('세븐일레븐')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});

test('seller without benefits or stores has no empty benefit or store row', async ({ page }) => {
  await page.goto('/sellers/test-seller');
  const shipping = page.getByRole('region', { name: '배송 안내', exact: true });
  await expect(shipping.locator('dd')).toHaveText(['3,800원', '2,000원']);
  await expect(shipping.getByRole('list')).toHaveCount(0);
});

test('bundle-only seller does not show a free-shipping claim', async ({ page }) => {
  await page.goto('/sellers/test-shipping-bundle');
  const benefits = page.getByRole('list', { name: '배송 및 묶음 혜택' });
  await expect(benefits.getByRole('listitem')).toHaveText(['묶음할인3개 이상 10% 할인']);
  await expect(benefits.getByText('무료배송', { exact: true })).toHaveCount(0);
});
