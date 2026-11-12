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
  if (!options.seller && !options.safe && (!options.status || options.status === "accepted") && (!options.state || options.state === "awaiting_payment")) await page.getByLabel("실제 입금자명", { exact: true }).fill("테스트 구매자");
  return order;
}
const report = (page: Page) => page.getByRole("button", { name: "입금했어요", exact: true });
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
  await expect(page.getByText("통장에 찍힌 입금자 이름이 구매자가 알려준 이름과 다르면 발송하지 말고 먼저 문의하세요")).toBeVisible();
  await expect(page.getByText("테스트 은행 123456789 (테스트 판매자)")).toBeVisible();
  const lookup = page.getByRole("link", { name: "더치트에서 조회 ›", exact: true });
  await expect(lookup).toHaveAttribute("href", "https://thecheat.co.kr");
  await expect(lookup).toHaveAttribute("target", "_blank");
  await expect(lookup).toHaveAttribute("rel", "noreferrer");
  await expect(report(page)).toBeVisible();
  await expect(page.getByRole("button", { name: "입금 확인" })).toHaveCount(0);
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
    expect(r.request().postDataJSON()).toEqual({ p_order_id: id, p_depositor_name: "테스트 구매자", p_depositor_reason: null, p_depositor_reason_detail: null });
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
  await page.getByRole("button", { name: "입금 확인", exact: true }).click();
  await confirm(page).click();
  await expect(page.getByRole("heading", { name: "송장 입력" })).toBeVisible();
  await expect(page.getByText("입금 확인 완료")).toBeVisible();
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
  await expect(page.getByText("계좌 미등록 · 판매자 문의")).toBeVisible();
  await expect(report(page)).toBeEnabled();
  await open(page, { seller: true, safe: true });
  await expect(page.getByRole("heading", { name: "송장 입력" })).toBeVisible();
  await expect(page.getByRole("region", { name: "직접 이체 진행" })).toHaveCount(0);
});
test("seller waiting for a report and unknown payment state fail closed", async ({ page }) => {
  await open(page, { seller: true });
  await expect(page.getByText("구매자 입금 알림 대기")).toBeVisible();
  await expect(page.getByRole("heading", { name: "송장 입력" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "입금 확인" })).toHaveCount(0);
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

test("different depositor needs a reason but family, friend and other payments are permitted", async ({ page }) => {
  const order = await open(page);
  await expect(page.getByRole("combobox", { name: "다른 이름 입금 사유", exact: true })).toHaveCount(0);
  await page.getByLabel("실제 입금자명", { exact: true }).fill("가족 이름");
  await expect(report(page)).toBeDisabled();
  for (const reason of ["family", "proxy", "name_format"]) {
    await page.getByRole("combobox", { name: "다른 이름 입금 사유", exact: true }).selectOption(reason);
    await expect(report(page)).toBeEnabled();
  }
  await page.getByRole("combobox", { name: "다른 이름 입금 사유", exact: true }).selectOption("other");
  await expect(report(page)).toBeDisabled();
  await page.getByLabel("입금 사유", { exact: true }).fill("송금 표시 이름을 별명으로 설정");
  await expect(report(page)).toBeEnabled();
  await page.getByRole("combobox", { name: "다른 이름 입금 사유", exact: true }).selectOption("family");
  await page.route("**/rest/v1/rpc/report_direct_payment", r => {
    expect(r.request().postDataJSON()).toEqual({ p_order_id: id, p_depositor_name: "가족 이름", p_depositor_reason: "family", p_depositor_reason_detail: null });
    Object.assign(order, { direct_payment_status: "payment_reported", depositor_name: "가족 이름", depositor_reason: "family" });
    return r.fulfill({ json: null });
  });
  await report(page).click(); await confirm(page).click();
  await expect(page.getByText("다른 이름으로 입금 예정 (사유: 가족 명의로 입금)", { exact: true })).toBeVisible();
});
test("seller sees a prominent reported name and reason alongside the bank statement warning", async ({ page }, info) => {
  const order = await open(page, { seller: true, state: "payment_reported" });
  Object.assign(order, { depositor_name: "친구 이름", depositor_reason: "proxy" });
  await page.reload();
  const name = page.getByLabel("구매자가 알려준 입금자명", { exact: true });
  await expect(name).toHaveText("친구 이름");
  await expect(name).toHaveCSS("font-size", "24px");
  await expect(page.getByText("다른 이름으로 입금 예정 (사유: 지인이 대신 입금)", { exact: true })).toBeVisible();
  await expect(page.getByText("통장에 찍힌 입금자 이름이 구매자가 알려준 이름과 다르면 발송하지 말고 먼저 문의하세요", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "송장 입력" })).toHaveCount(0);
  await page.screenshot({ path: info.outputPath("different-depositor-seller.png"), fullPage: true });
});

test('a suspended ongoing order keeps shipping controls available and adds a notice', async ({ page }) => {
  await page.route('**/rest/v1/rpc/order_trade_suspended', r => r.fulfill({ json: true }));
  await open(page, { seller: true, state: 'confirmed' });
  await expect(page.getByText('거래 일시 정지 · 운영자 검토 중 · 기존 주문 처리 유지', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: '송장 입력', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '신고', exact: true })).toBeVisible();
});
