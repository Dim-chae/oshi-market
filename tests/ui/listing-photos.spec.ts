import { test, expect } from '@playwright/test';

test('listing photos expose totals, navigate with arrows, scroll and keyboard, and fit the viewport', async ({ page }, info) => {
  await page.goto('/listings/photo-multiple');
  const gallery = page.getByRole('region', { name: '매물 사진' });
  const previous = gallery.getByRole('button', { name: '이전 사진' });
  const next = gallery.getByRole('button', { name: '다음 사진' });
  const counter = gallery.getByRole('status');
  const track = gallery.getByLabel('사진 넘기기');
  const frame = gallery.locator('..');
  const frameStyle = await frame.evaluate(element => ({
    width: element.getBoundingClientRect().width,
    columnWidth: element.parentElement!.getBoundingClientRect().width / 2 - 20,
    radius: getComputedStyle(element).borderTopLeftRadius,
  }));
  if (info.project.name === 'desktop') {
    expect(frameStyle.width / frameStyle.columnWidth).toBeCloseTo(0.8, 2);
    expect(frameStyle.radius).toBe('12px');
  } else {
    expect(frameStyle.width).toBe(390);
    expect(frameStyle.radius).toBe('0px');
  }
  await expect(counter).toHaveText('1 / 3');
  await expect(previous).toBeDisabled();
  await expect(next).toBeEnabled();
  await page.screenshot({ path: info.outputPath('listing-photos.png'), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await next.click();
  await expect(counter).toHaveText('2 / 3');
  await next.click();
  await expect(counter).toHaveText('3 / 3');
  await expect(next).toBeDisabled();
  await previous.click();
  await expect(counter).toHaveText('2 / 3');
  await track.evaluate(element => element.scrollTo({ left: 0 }));
  await expect(counter).toHaveText('1 / 3');
  await track.focus();
  await page.keyboard.press('ArrowRight');
  await expect(counter).toHaveText('2 / 3');
  await page.keyboard.press('ArrowLeft');
  await expect(counter).toHaveText('1 / 3');
  await page.setViewportSize({ width: 820, height: 900 });
  await expect(counter).toHaveText('1 / 3');
  await next.click();
  await expect(counter).toHaveText('2 / 3');
  await expect.poll(() => track.evaluate(element => Math.round(element.scrollLeft / element.clientWidth))).toBe(1);
});

for (const kind of ['single', 'empty']) {
  test(`${kind} listing photos omit navigation and counter`, async ({ page }) => {
    await page.goto(`/listings/photo-${kind}`);
    await expect(page.getByText('사진 테스트 매물', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /이전 사진|다음 사진/ })).toHaveCount(0);
    await expect(page.getByRole('status')).toHaveCount(0);
    await expect(page.getByRole('img', { name: '매물 사진 1' })).toHaveCount(kind === 'single' ? 1 : 0);
  });
}
