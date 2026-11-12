import { test, expect } from '@playwright/test';
import { login } from './auth';
test('legacy identity flag cannot disable beta phone protection', async ({ page }) => {
  await login(page);
  await page.route('**/rest/v1/rpc/my_phone_verified', r => r.fulfill({ json: false }));
  await page.goto('/checkout');
  await expect(page.getByText('휴대폰 문자 인증 필요', { exact: true })).toBeVisible();
});
