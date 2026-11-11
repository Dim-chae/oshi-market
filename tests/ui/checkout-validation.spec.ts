import { test, expect, type Page } from "@playwright/test";
import { login } from "./auth";

const item = {
  id: "shipping-listing", title: "테스트 배송 상품", product_id: null,
  seller_id: "shipping-seller", price: 10000, status: "active", quantity: 2,
  body_grade: "A", box_grade: "A", goods_type: "plush", sealed: true,
  photos: [], ship_methods: ["normal", "half"], ship_fees: {},
  sellers: { id: "shipping-seller", nickname: "테스트 판매자", store_chains: ["gs", "cu"], ship_fees: { normal: 3800, half: 2000 } },
};
const sdk = `window.kakao = { Postcode: class {
  constructor(options) { this.options = options; }
  embed(element) {
    element.innerHTML = '';
    const button = document.createElement('button');
    button.textContent = '테스트 검색 결과 선택'; button.type = 'button';
    button.onclick = () => this.options.oncomplete({ address: '서울 중구 세종대로 110', zonecode: '04524' });
    element.appendChild(button);
  }
} };`;
async function open(page: Page, half = false) {
  await login(page);
  await page.addInitScript(({ half }) => {
    localStorage.setItem("oshi-cart", JSON.stringify(["shipping-listing"]));
    localStorage.setItem("oshi-ship", JSON.stringify({ "shipping-seller": half ? "half" : "normal" }));
  }, { half });
  await page.route("**/rest/v1/listings?*", r => r.fulfill({ json: [item] }));
  await page.route("**/postcode.v2.js", r => r.fulfill({ contentType: "text/javascript", body: sdk }));
  await page.goto("/checkout");
  await expect(page.getByText("테스트 배송 상품")).toBeVisible();
}
const submit = (page: Page) => page.getByRole("button", { name: /주문하기 \(테스트\)/ });
async function chooseAddress(page: Page) {
  await page.getByRole("button", { name: "주소 검색", exact: true }).click();
  await page.getByRole("button", { name: "테스트 검색 결과 선택" }).click();
}
test("invalid recipient details stay on checkout, show field errors and never place an order", async ({ page }, info) => {
  let calls = 0;
  await page.route("**/rest/v1/rpc/place_cart_order", r => { calls++; return r.fulfill({ json: ["order-id"] }); });
  await open(page);
  await page.getByLabel("받는 사람", { exact: true }).fill("123");
  await page.getByLabel("연락처", { exact: true }).fill("대충");
  await submit(page).click();
  await expect(page.getByText("받는 사람 이름 1~50자 · 문자 포함 필수")).toBeVisible();
  await expect(page.getByText("연락처 형식 확인 · 국내 전화번호 입력")).toBeVisible();
  await expect(page.getByLabel("받는 사람", { exact: true })).toBeFocused();
  await expect(page.getByLabel("기본 주소")).toHaveAttribute("readonly", "");
  expect(calls).toBe(0);
  await page.screenshot({ path: info.outputPath("checkout-errors.png"), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
test("searched address and normalized phone reach RPC; server rejection preserves values and permits retry", async ({ page }, info) => {
  const requests: Record<string, unknown>[] = [];
  await page.route("**/rest/v1/rpc/place_cart_order", r => {
    requests.push(r.request().postDataJSON());
    return r.fulfill(requests.length === 1 ? { status: 400, json: { code: "P0001", message: "invalid recipient phone" } } : { json: ["order-id"] });
  });
  await open(page);
  await page.getByLabel("받는 사람", { exact: true }).fill("Anne-Marie");
  await page.getByLabel("연락처", { exact: true }).fill("010-1234-5678");
  await chooseAddress(page);
  await expect(page.getByLabel("상세 주소 (선택)")).toBeFocused();
  await page.getByLabel("상세 주소 (선택)").fill("101동 202호");
  await page.screenshot({ path: info.outputPath("checkout-address.png"), fullPage: true });
  await submit(page).click();
  await expect(page.getByRole("alert").filter({ hasText: "연락처 형식 확인" })).toBeVisible();
  await expect(page.getByLabel("연락처", { exact: true })).toHaveValue("010-1234-5678");
  expect((requests[0].p_groups as Record<string, unknown>[])[0]).toMatchObject({ p_name: "Anne-Marie", p_phone: "01012345678", p_address: "서울 중구 세종대로 110 101동 202호" });
  await submit(page).click();
  await expect(page).toHaveURL(/checkout\/done/);
  expect(requests).toHaveLength(2);
});
test("half shipping validates pickup without requiring a home address", async ({ page }) => {
  let body: Record<string, unknown> | undefined;
  await page.route("**/rest/v1/rpc/place_cart_order", r => { body = r.request().postDataJSON(); return r.fulfill({ json: ["order-id"] }); });
  await open(page, true);
  await page.getByLabel("받는 사람", { exact: true }).fill("홍길동");
  await page.getByLabel("연락처", { exact: true }).fill("02-123-4567");
  await page.getByLabel("받을 점포", { exact: true }).fill("1");
  await submit(page).click();
  await expect(page.getByText("받을 점포명 2~100자 · 문자 포함 필수")).toBeVisible();
  expect(body).toBeUndefined();
  await expect(page.getByLabel("기본 주소")).toBeHidden();
  await page.getByLabel("받을 점포", { exact: true }).fill("테스트역점");
  await submit(page).click();
  await expect(page).toHaveURL(/checkout\/done/);
  expect((body!.p_groups as Record<string, unknown>[])[0]).toMatchObject({ p_address: "", p_pickup_chain: "gs", p_pickup_store: "테스트역점" });
});
test("address SDK load failure is recoverable without losing contact input", async ({ page }) => {
  await open(page);
  let fail = true;
  await page.route("**/postcode.v2.js", r => fail ? r.abort() : r.fulfill({ contentType: "text/javascript", body: sdk }));
  await page.getByLabel("받는 사람", { exact: true }).fill("홍길동");
  await page.getByRole("button", { name: "주소 검색", exact: true }).click();
  await expect(page.getByText("주소 검색 연결 실패 · 다시 검색")).toBeVisible();
  fail = false;
  await chooseAddress(page);
  await expect(page.getByLabel("기본 주소")).toHaveValue("서울 중구 세종대로 110");
  await expect(page.getByLabel("받는 사람", { exact: true })).toHaveValue("홍길동");
});

test("shipping method switches retain the selected home address", async ({ page }) => {
  await open(page);
  await chooseAddress(page);
  await page.getByLabel("상세 주소 (선택)").fill("101호");
  await page.getByRole("button", { name: /반값택배/ }).click();
  await expect(page.getByLabel("기본 주소")).toBeHidden();
  await page.getByRole("button", { name: /일반택배/ }).click();
  await expect(page.getByLabel("기본 주소")).toHaveValue("서울 중구 세종대로 110");
  await expect(page.getByLabel("상세 주소 (선택)")).toHaveValue("101호");
});

test("shipping change uses address search and sends the selected delivery address", async ({ page }) => {
  await login(page);
  let body: Record<string, unknown> | undefined;
  const id = "00000000-0000-0000-0000-000000000100";
  await page.route("**/rest/v1/orders?*", r => r.fulfill({ json: {
    id, buyer_id: "00000000-0000-0000-0000-000000000001", seller_id: "shipping-seller",
    status: "paid", payment_method: "safe", ship_method: "half", ship_change_fee: 1800,
    items_total: 10000, shipping_fee: 2000, buyer_fee: 360, total: 12360, discount: 0,
    recipient_name: "홍길동", recipient_phone: "01012345678", recipient_address: "",
    pickup_chain: "gs", pickup_store: "테스트점", accept_by: "2026-12-01T00:00:00Z", created_at: "2026-11-02T00:00:00Z",
    order_items: [], sellers: { nickname: "테스트 판매자", user_id: "other-seller" },
  } }));
  await page.route("**/rest/v1/rpc/answer_ship_change", r => { body = r.request().postDataJSON(); return r.fulfill({ json: null }); });
  await page.route("**/postcode.v2.js", r => r.fulfill({ contentType: "text/javascript", body: sdk }));
  await page.goto(`/orders/${id}`);
  const change = page.getByRole("button", { name: "변경", exact: true });
  await expect(change).toBeDisabled();
  await chooseAddress(page);
  await change.click();
  await page.getByRole("button", { name: "확인", exact: true }).click();
  await expect.poll(() => body).toMatchObject({ p_order_id: id, p_accept: true, p_address: "서울 중구 세종대로 110" });
});
