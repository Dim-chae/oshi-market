import { test, expect } from '@playwright/test';
import { login } from './auth';

test('unverified users can browse MY but need phone verification for order, listing and bank', async ({ page }) => {
  await login(page);
  await page.route('**/rest/v1/rpc/my_phone_verified', r => r.fulfill({ json: false }));
  for (const path of ['/checkout', '/sell', '/me?v=bank']) {
    await page.goto(path);
    await expect(page.getByText('휴대폰 문자 인증 필요', { exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: '휴대폰 인증', exact: true })).toBeVisible();
  }
  await page.goto('/me');
  await expect(page.getByRole('link', { name: '휴대폰 문자 인증', exact: true })).toBeVisible();
});
test('phone verification shows provider errors and retries without granting access', async ({ page }, info) => {
  await login(page);
  await page.goto('/me/verification?next=%2Fsell');
  await page.getByLabel('휴대폰 번호', { exact: true }).fill('01012345678');
  await page.route('**/api/phone', r => r.fulfill({ status: 503, json: { error: '문자 인증 준비 중' } }));
  await page.getByRole('button', { name: '인증번호 전송', exact: true }).click();
  await expect(page.getByRole('alert').filter({ hasText: '문자 인증 준비 중' })).toHaveText('문자 인증 준비 중');
  await page.route('**/api/phone', r => r.fulfill({ json: { sent: true, test: true } }));
  await page.getByRole('button', { name: '인증번호 전송', exact: true }).click();
  await expect(page.getByLabel('인증번호', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath('phone-verification.png'), fullPage: true });
});
test('unknown phone state fails closed and supports retry', async ({ page }) => {
  await login(page);
  await page.route('**/rest/v1/rpc/my_phone_verified', r => r.fulfill({ status: 500, json: {} }));
  await page.goto('/sell');
  await expect(page.getByText('휴대폰 문자 인증 필요', { exact: true })).toBeVisible();
  await page.route('**/rest/v1/rpc/my_phone_verified', r => r.fulfill({ json: true }));
  await page.getByRole('button', { name: '다시 확인', exact: true }).click();
  await expect(page.getByText('휴대폰 문자 인증 필요', { exact: true })).toHaveCount(0);
});
test('return destinations reject external and looping URLs', async ({ page }) => {
  for (const next of ['https://example.com', '//example.com', '/login', '/me/verification']) {
    await page.goto(`/me/verification?next=${encodeURIComponent(next)}`);
    await expect(page.getByRole('link', { name: '뒤로', exact: true })).toHaveAttribute('href', '/me');
  }
});
