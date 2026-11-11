import { test, expect, type Page } from "@playwright/test";
import { login } from "./auth";

const user = "00000000-0000-0000-0000-000000000001";
const id = "00000000-0000-0000-0000-000000000100";
function makeOrder(state: string | null = "awaiting_payment", seller = false) {
  return {
    id, buyer_id: seller ? "other-buyer" : user, seller_id: "test-seller", status: "accepted",
    payment_method: "direct", direct_payment_status: state, direct_payment_due_at: "2027-01-01T00:00:00Z",
    direct_payment_reported_at: state === "payment_reported" ? "2026-11-02T00:00:00Z" : null,
    direct_payment_confirmed_at: null, ship_method: "normal", ship_change_fee: null,
    items_total: 10000, discount: 0, shipping_fee: 3800, buyer_fee: 0, total: 13800,
    recipient_name: "테스트 구매자", recipient_phone: "01012345678", recipient_address: "서울 중구 세종대로 110",
    pickup_chain: null, pickup_store: null, tracking_company: null, tracking_number: null,
    created_at: "2026-11-02T00:00:00Z", accept_by: "2027-01-01T00:00:00Z",
    order_items: [{ listing_id: "test-listing", title: "입금 단계 테스트 상품", price: 10000 }],
    sellers: { nickname: "테스트 판매자", user_id: seller ? user : "other-seller" },
  };
}
async function open(page: Page, options: { state?: string | null; seller?: boolean; safe?: boolean; status?: string; bankMissing?: boolean; bankFailure?: boolean } = {}) {
  await login(page);
  const order = { ...makeOrder(options.state === undefined ? "awaiting_payment" : options.state, options.seller),
    ...(options.safe ? { payment_method: "safe", direct_payment_status: null } : {}),
    ...(options.status ? { status: options.status } : {}) };
  await page.route("**/rest/v1/orders?*", r => r.fulfill({ json: order }));
  await page.route("**/rest/v1/rpc/order_bank", r => options.bankFailure
    ? r.fulfill({ status: 500, json: { message: "test failure" } })
    : r.fulfill({ json: options.bankMissing ? [] : [{ bank: "테스트 은행", account: "123456789", holder: "테스트 판매자" }] }));
  await page.goto(`/orders/${id}`);
  await expect(page.getByText("입금 단계 테스트 상품")).toBeVisible();
  return order;
}
const report = (page: Page) => page.getByRole("button", { name: "입금 알림 (테스트)", exact: true });
const confirm = (page: Page) => page.getByRole("button", { name: "확인", exact: true });

test("signed out order visitors get a login destination instead of a blank page", async ({ page }) => {
  let reads = 0;
  await page.route("**/rest/v1/orders?*", route => { reads++; return route.fulfill({ json: null }); });
  await page.goto(`/orders/${id}`);
  await expect(page.getByRole("link", { name: "로그인 필요", exact: true })).toHaveAttribute("href", `/login?next=${encodeURIComponent(`/orders/${id}`)}`);
  expect(reads).toBe(0);
});

test("buyer sees payment wait and test warning, never shipment permission", async ({ page }, info) => {
  await open(page);
  await expect(page.getByRole("heading", { name: "입금 대기", exact: true })).toBeVisible();
  await expect(page.getByText("테스트 주문 · 실제 송금 금지")).toBeVisible();
  await expect(page.getByText("테스트 은행 123456789 (테스트 판매자)")).toBeVisible();
  const lookup = page.getByRole("link", { name: "더치트에서 조회 ›", exact: true });
  await expect(lookup).toHaveAttribute("href", "https://thecheat.co.kr");
  await expect(lookup).toHaveAttribute("target", "_blank");
  await expect(lookup).toHaveAttribute("rel", "noreferrer");
  await expect(report(page)).toBeVisible();
  await expect(page.getByRole("button", { name: "입금 확인 (테스트)" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "송장 입력" })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath("buyer-payment-wait.png"), fullPage: true });
});
test("report requires confirmation and blocks duplicate submissions while pending", async ({ page }) => {
  const order = await open(page);
  let calls = 0;
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/rest/v1/rpc/report_direct_payment", async r => {
    calls++;
    expect(r.request().postDataJSON()).toEqual({ p_order_id: id });
    await pending;
    order.direct_payment_status = "payment_reported";
    await r.fulfill({ json: null });
  });
  await report(page).click();
  await page.getByRole("button", { name: "취소", exact: true }).click();
  expect(calls).toBe(0);
  await report(page).click();
  await confirm(page).click();
  await expect(page.getByRole("button", { name: "처리 중", exact: true })).toBeDisabled();
  await expect.poll(() => calls).toBe(1);
  release();
  await expect(page.getByRole("heading", { name: "입금 확인 대기", exact: true })).toBeVisible();
  await expect(report(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "주문 취소", exact: true })).toHaveCount(0);
});
test("seller cannot ship on buyer report and gets shipping controls only after confirmation", async ({ page }, info) => {
  const order = await open(page, { seller: true, state: "payment_reported" });
  await expect(page.getByRole("heading", { name: "송장 입력" })).toHaveCount(0);
  await expect(page.getByText("구매자 입금 알림 접수 · 실제 입금 확인 전")).toBeVisible();
  await page.screenshot({ path: info.outputPath("seller-payment-report.png"), fullPage: true });
  await page.route("**/rest/v1/rpc/confirm_direct_payment", r => {
    expect(r.request().postDataJSON()).toEqual({ p_order_id: id });
    order.direct_payment_status = "confirmed";
    return r.fulfill({ json: null });
  });
  await page.getByRole("button", { name: "입금 확인 (테스트)", exact: true }).click();
  await confirm(page).click();
  await expect(page.getByRole("heading", { name: "송장 입력" })).toBeVisible();
  await expect(page.getByText("입금 확인 완료 (테스트)")).toBeVisible();
});
test("failed report keeps current state and allows retry", async ({ page }) => {
  const order = await open(page);
  let calls = 0;
  await page.route("**/rest/v1/rpc/report_direct_payment", r => {
    calls++;
    if (calls === 1) return r.fulfill({ status: 400, json: { message: "cannot report payment" } });
    order.direct_payment_status = "payment_reported";
    return r.fulfill({ json: null });
  });
  await report(page).click(); await confirm(page).click();
  await expect(page.getByRole("alert").filter({ hasText: "처리 실패" })).toBeVisible();
  await expect(report(page)).toBeEnabled();
  await report(page).click(); await confirm(page).click();
  await expect(page.getByRole("heading", { name: "입금 확인 대기", exact: true })).toBeVisible();
  expect(calls).toBe(2);
});
test("missing bank still supports simulation and safe orders keep existing shipping flow", async ({ page }) => {
  await open(page, { bankMissing: true });
  await expect(page.getByText("계좌 미등록 · 테스트 단계 진행 가능")).toBeVisible();
  await expect(report(page)).toBeEnabled();
  await open(page, { seller: true, safe: true });
  await expect(page.getByRole("heading", { name: "송장 입력" })).toBeVisible();
  await expect(page.getByRole("region", { name: "직접 이체 진행" })).toHaveCount(0);
});
test("seller waiting for a report and unknown payment state fail closed", async ({ page }) => {
  await open(page, { seller: true });
  await expect(page.getByText("구매자 입금 알림 대기")).toBeVisible();
  await expect(page.getByRole("heading", { name: "송장 입력" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "입금 확인 (테스트)" })).toHaveCount(0);
  await open(page, { seller: true, state: null });
  await expect(page.getByRole("heading", { name: "입금 상태 확인 필요" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "송장 입력" })).toHaveCount(0);
});
test("pre-acceptance buyer has no bank details or report action; cancellation uses its own RPC", async ({ page }) => {
  const order = await open(page, { status: "paid" });
  await expect(page.getByRole("heading", { name: "입금 계좌" })).toHaveCount(0);
  await expect(report(page)).toHaveCount(0);
  await page.route("**/rest/v1/rpc/cancel_direct_order", r => {
    expect(r.request().postDataJSON()).toEqual({ p_order_id: id });
    order.status = "cancelled";
    return r.fulfill({ json: null });
  });
  await page.getByRole("button", { name: "주문 취소", exact: true }).click(); await confirm(page).click();
  await expect(page.getByRole("heading", { name: "주문 취소", exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "직접 이체 진행" })).toHaveCount(0);
});
test("payment account lookup failure is retriable", async ({ page }) => {
  await open(page, { bankFailure: true });
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("alert").filter({ hasText: "계좌 조회 실패" })).toBeVisible();
  await page.route("**/rest/v1/rpc/order_bank", r => r.fulfill({ json: [{ bank: "테스트 은행", account: "123456789", holder: "테스트 판매자" }] }));
  await page.getByRole("button", { name: "다시 조회", exact: true }).click();
  await expect(page.getByText("테스트 은행 123456789 (테스트 판매자)")).toBeVisible();
});
