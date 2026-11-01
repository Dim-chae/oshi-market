import { test, expect } from "@playwright/test";

async function login(page: import("@playwright/test").Page) {
  await page.addInitScript(() => {
    const expiry = Math.floor(Date.now() / 1000) + 3600;
    const token = `${btoa(JSON.stringify({ alg: "HS256", typ: "JWT" }))}.${btoa(JSON.stringify({ sub: "00000000-0000-0000-0000-000000000001", exp: expiry }))}.test`;
    localStorage.setItem("sb-127-auth-token", JSON.stringify({
      access_token: token, refresh_token: "test-refresh", token_type: "bearer", expires_at: expiry,
      user: { id: "00000000-0000-0000-0000-000000000001", aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {} },
    }));
  });
}
test("sell candidates show demand, handle filters, and retain direct input", async ({ page }, info) => {
  await login(page);
  await page.goto("/sell");
  await page.getByPlaceholder("장르", { exact: true }).fill("치이");
  await page.getByRole("button", { name: "치이카와", exact: true }).click();
  await expect(page.getByText("7명이 찾는 중")).toBeVisible();
  await page.getByRole("button", { name: "테스트 인형 7명이 찾는 중" }).click();
  await expect(page.getByRole("button", { name: "테스트 인형 7명이 찾는 중" })).toHaveAttribute("aria-pressed", "true");
  await page.screenshot({ path: info.outputPath("sell.png"), fullPage: true });
  await page.getByRole("button", { name: "피규어", exact: true }).click();
  await expect(page.getByText("7명이 찾는 중")).toHaveCount(0);
  await page.getByRole("button", { name: "직접 입력", exact: true }).click();
  await expect(page.getByPlaceholder("상품 이름", { exact: true })).toBeVisible();
});
test("wish lookup failure leaves product selection usable", async ({ page }) => {
  await login(page);
  await page.route("**/rest/v1/rpc/product_wish_counts", (route) => route.fulfill({ status: 500, json: { message: "test failure" } }));
  await page.goto("/sell");
  await page.getByPlaceholder("장르", { exact: true }).fill("치이");
  await page.getByRole("button", { name: "치이카와", exact: true }).click();
  await expect(page.getByText("위시 수 조회 실패")).toBeVisible();
  await page.getByRole("button", { name: "테스트 인형", exact: true }).click();
  await expect(page.getByRole("button", { name: "테스트 인형", exact: true })).toHaveAttribute("aria-pressed", "true");
});
test("admin decision requires rationale and confirmation, submits expected RPC, and refreshes", async ({ page }, info) => {
  await login(page);
  let calls = 0;
  await page.route("**/rest/v1/rpc/resolve_claim", async (route) => {
    calls++;
    expect(route.request().postDataJSON()).toEqual({ p_order_id: "00000000-0000-0000-0000-000000000100", p_action: "return", p_note: "사진 확인 후 반품" });
    await page.route("**/rest/v1/rpc/admin_claims", (next) => next.fulfill({ json: [] }));
    await route.fulfill({ json: null });
  });
  await page.goto("/admin");
  await page.getByRole("button", { name: "클레임 관리", exact: true }).click();
  await expect(page.getByText("테스트 파손 내용")).toBeVisible();
  await expect(page.getByRole("button", { name: "반품 진행", exact: true })).toBeDisabled();
  await page.getByLabel("처리 사유").fill("사진 확인 후 반품");
  await page.screenshot({ path: info.outputPath("admin-claims.png"), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  page.once("dialog", (dialog) => dialog.dismiss());
  await page.getByRole("button", { name: "반품 진행", exact: true }).click();
  expect(calls).toBe(0);
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "반품 진행", exact: true }).click();
  await expect(page.getByText("확인할 클레임 없음")).toBeVisible();
  expect(calls).toBe(1);
});
test("signed-out and non-admin visitors cannot open claim management", async ({ page }) => {
  await page.goto("/admin");
  await expect(page.getByText("운영자만 볼 수 있음")).toBeVisible();
  await login(page);
  await page.route("**/rest/v1/rpc/is_admin", (route) => route.fulfill({ json: false }));
  await page.reload();
  await expect(page.getByText("운영자만 볼 수 있음")).toBeVisible();
  await expect(page.getByRole("button", { name: "클레임 관리", exact: true })).toHaveCount(0);
});
test("queue failure shows retry action instead of an empty queue", async ({ page }) => {
  await login(page);
  await page.route("**/rest/v1/rpc/admin_claims", (route) => route.fulfill({ status: 500, json: { message: "test failure" } }));
  await page.goto("/admin");
  await page.getByRole("button", { name: "클레임 관리", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "클레임 조회 실패" })).toBeVisible();
  await expect(page.getByText("확인할 클레임 없음")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "새로고침" })).toBeEnabled();
});
