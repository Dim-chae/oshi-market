import { test, expect } from '@playwright/test';
import { login } from './auth';

test('unknown pages provide Korean search and home recovery', async ({ page }, info) => {
  await page.goto('/missing-launch-check');
  await expect(page.getByRole('heading', { name: '페이지 없음', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: '상품 검색', exact: true })).toHaveAttribute('href', '/search');
  await page.getByRole('link', { name: '홈으로', exact: true }).click();
  await expect(page).toHaveURL('/');
  await page.screenshot({ path: info.outputPath('recovered-home.png') });
});

test('server lookup failure offers recovery without leaking the exception', async ({ page }, info) => {
  await page.request.post('http://127.0.0.1:45433/fixture/fail-next-marketplace');
  await page.goto('/');
  await expect(page.getByRole('heading', { name: '화면 조회 실패', exact: true })).toBeVisible();
  await expect(page.getByRole('main', { name: '오류 복구' }).getByRole('link', { name: '문의·신고', exact: true })).toHaveAttribute('href', '/support');
  await expect(page.getByRole('main', { name: '오류 복구' })).not.toContainText('fixture marketplace failure');
  await page.screenshot({ path: info.outputPath('recovery.png') });
  await page.getByRole('button', { name: '다시 조회', exact: true }).click();
  await expect(page.getByRole('heading', { name: '화면 조회 실패', exact: true })).toHaveCount(0);
  await expect(page.locator('[data-listing-id]').first()).toBeVisible();
});

for (const tab of ['buy', 'sell']) {
  test(`${tab} order failures remain distinct from empty history and allow retry`, async ({ page }) => {
    await login(page);
    let failed = true;
    await page.route('**/rest/v1/sellers?*', r => r.fulfill({ json: { id: 'seller' } }));
    await page.route('**/rest/v1/orders?*', r => r.fulfill(failed ? { status: 503, json: { message: 'private database detail' } } : { json: [] }));
    await page.goto(`/orders?tab=${tab}`);
    await expect(page.locator('p[role="alert"]')).toHaveText('주문 내역 조회 실패');
    await expect(page.getByText('진행 중인 주문 없음', { exact: true })).toHaveCount(0);
    failed = false;
    await page.getByRole('button', { name: '다시 조회', exact: true }).click();
    await expect(page.getByText('진행 중인 주문 없음', { exact: true })).toBeVisible();
    await expect(page.locator('p[role="alert"]')).toHaveCount(0);
  });
}

test('seller lookup failure never runs an unfiltered order query', async ({ page }) => {
  await login(page);
  let orders = 0;
  await page.route('**/rest/v1/sellers?*', r => r.fulfill({ status: 503, json: { message: 'unavailable' } }));
  await page.route('**/rest/v1/orders?*', r => { orders++; return r.fulfill({ json: [] }); });
  await page.goto('/orders?tab=sell');
  await expect(page.locator('p[role="alert"]')).toHaveText('주문 내역 조회 실패');
  expect(orders).toBe(0);
});

test('notifications retry failed queries without marking unseen notifications read', async ({ page }) => {
  await login(page);
  let failed = true;
  const writes: URL[] = [];
  await page.route('**/rest/v1/notifications?*', r => {
    if (r.request().method() === 'PATCH') { writes.push(new URL(r.request().url())); return r.fulfill({ status: 204 }); }
    return r.fulfill(failed ? { status: 503, json: { message: 'unavailable' } } : { json: [
      { id: 'unread', title: '새 주문', order_id: 'order', read_at: null, created_at: new Date().toISOString() },
      { id: 'already-read', title: '기존 알림', order_id: 'old-order', read_at: '2026-11-01T00:00:00Z', created_at: '2026-11-01T00:00:00Z' },
    ] });
  });
  await page.goto('/notifications');
  await expect(page.locator('p[role="alert"]')).toHaveText('알림 조회 실패');
  await expect(page.getByText('알림 없음', { exact: true })).toHaveCount(0);
  expect(writes).toHaveLength(0);
  failed = false;
  await page.getByRole('button', { name: '다시 조회', exact: true }).click();
  await expect(page.getByRole('link', { name: /새 주문/ })).toBeVisible();
  await expect.poll(() => writes.length).toBe(1);
  expect(writes[0].searchParams.get('id')).toBe('in.(unread)');
  expect(writes[0].searchParams.get('read_at')).toBe('is.null');
});

test('read receipt failures preserve notifications and provide retry', async ({ page }) => {
  await login(page);
  let failed = true;
  await page.route('**/rest/v1/notifications?*', r => {
    if (r.request().method() === 'PATCH') return r.fulfill(failed ? { status: 503, json: { message: 'unavailable' } } : { status: 204 });
    return r.fulfill({ json: [{ id: 'unread', title: '새 주문', order_id: 'order', read_at: null, created_at: new Date().toISOString() }] });
  });
  await page.goto('/notifications');
  await expect(page.locator('p[role="alert"]')).toHaveText('읽음 처리 실패');
  await expect(page.getByRole('link', { name: /새 주문/ })).toBeVisible();
  failed = false;
  await page.getByRole('button', { name: '다시 조회', exact: true }).click();
  await expect(page.locator('p[role="alert"]')).toHaveCount(0);
  await expect(page.getByRole('link', { name: /새 주문/ })).toBeVisible();
});

test('older unread notifications remain reachable beyond the first fifty', async ({ page }) => {
  await login(page);
  const writes: string[] = [];
  await page.route('**/rest/v1/notifications?*', r => {
    const url = new URL(r.request().url());
    if (r.request().method() === 'PATCH') { writes.push(url.searchParams.get('id') ?? ''); return r.fulfill({ status: 204 }); }
    const rows = Number(url.searchParams.get('offset')) >= 50 ? [{ id: 'older', title: '이전 미확인 주문', order_id: 'older-order', read_at: null, created_at: '2026-11-01T00:00:00Z' }] : Array.from({ length: 50 }, (_, i) => ({ id: `read-${i}`, title: `기존 알림 ${i}`, order_id: `order-${i}`, read_at: '2026-11-02T00:00:00Z', created_at: '2026-11-02T00:00:00Z' }));
    return r.fulfill({ json: rows });
  });
  await page.goto('/notifications');
  await expect(page.getByRole('link', { name: /기존 알림 0 / })).toBeVisible();
  expect(writes).toHaveLength(0);
  await page.getByRole('button', { name: '이전 알림', exact: true }).click();
  await expect(page.getByRole('link', { name: /이전 미확인 주문/ })).toBeVisible();
  await expect.poll(() => writes).toEqual(['in.(older)']);
  await page.getByRole('button', { name: '최근 알림', exact: true }).click();
  await expect(page.getByRole('link', { name: /기존 알림 0 / })).toBeVisible();
});

test('unsupported or empty photos preserve the existing listing draft', async ({ page }) => {
  await login(page);
  await page.goto('/sell');
  await page.getByPlaceholder('설명 (선택)').fill('유지할 메모');
  const input = page.locator('input[type="file"]').first();
  await input.setInputFiles({ name: 'vector.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg/>') });
  await expect(page.getByText('JPG·PNG·WebP·AVIF·GIF 사진 선택', { exact: true })).toBeVisible();
  await input.setInputFiles({ name: 'empty.png', mimeType: 'image/png', buffer: Buffer.alloc(0) });
  await expect(page.getByText('빈 사진 파일', { exact: true })).toBeVisible();
  await expect(page.getByPlaceholder('설명 (선택)')).toHaveValue('유지할 메모');
  await expect(page.getByRole('button', { name: '등록 완료', exact: true })).toBeDisabled();
});
