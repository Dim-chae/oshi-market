import { test, expect, type Page } from "@playwright/test";
import { login } from "./auth";

const id = "00000000-0000-0000-0000-000000000200";
const requestedName = "테스트 장르 요청";
async function customGenre(page: Page) {
  await login(page);
  await page.goto("/me?v=wish");
  await page.getByPlaceholder("장르", { exact: true }).fill(requestedName);
  await page.getByRole("button", { name: /테스트 장르 요청.*직접 입력/ }).click();
}
const submit = (page: Page) => page.getByRole("button", { name: `‘${requestedName}’ 장르 등록 요청`, exact: true });

test("wishlist sends one genre request and restores pending status after reload", async ({ page }, info) => {
  let pending = false;
  let calls = 0;
  await page.route("**/rest/v1/genre_requests?*", (route) => route.fulfill({ json: pending ? { id, status: "pending", franchise_id: null } : null }));
  await page.route("**/rest/v1/rpc/request_genre", async (route) => {
    calls++;
    expect(route.request().postDataJSON()).toEqual({ p_name: requestedName });
    pending = true;
    await route.fulfill({ json: id });
  });
  await customGenre(page);
  await expect(page.getByPlaceholder("상품 이름", { exact: true })).toBeDisabled();
  await expect(submit(page)).toBeEnabled();
  await page.screenshot({ path: info.outputPath("genre-request.png"), fullPage: true });
  await submit(page).evaluate((button: HTMLButtonElement) => { button.click(); button.click(); });
  await expect(page.getByText("장르 검토 중")).toBeVisible();
  expect(calls).toBe(1);
  await page.reload();
  await page.getByPlaceholder("장르", { exact: true }).fill(requestedName);
  await page.getByRole("button", { name: /테스트 장르 요청.*직접 입력/ }).click();
  await expect(page.getByText("장르 검토 중")).toBeVisible();
  await expect(submit(page)).toHaveCount(0);
});

test("approved genre selection refreshes the canonical list and enables product wishes", async ({ page }) => {
  await page.route("**/rest/v1/genre_requests?*", (route) => route.fulfill({ json: { id, status: "approved", franchise_id: "approved-test" } }));
  await page.route("**/rest/v1/franchises?*", (route) => route.fulfill({ json: [
    { id: "chiikawa", name: "치이카와", aliases: [] },
    { id: "approved-test", name: "테스트 정식 장르", aliases: [requestedName] },
  ] }));
  await customGenre(page);
  await page.getByRole("button", { name: "등록된 장르 선택" }).click();
  await expect(page.getByText("테스트 정식 장르", { exact: true })).toBeVisible();
  await expect(page.getByPlaceholder("상품 이름", { exact: true })).toBeEnabled();
  await page.getByPlaceholder("상품 이름", { exact: true }).fill("테스트 상품 요청");
  await expect(page.getByRole("button", { name: /테스트 상품 요청.*상품 등록 요청/ })).toBeVisible();
});

test("request errors retain the genre and permit retry; rejected requests can be sent again", async ({ page }) => {
  let fail = true;
  await page.route("**/rest/v1/genre_requests?*", (route) => route.fulfill({ json: { id, status: "rejected", franchise_id: null } }));
  await page.route("**/rest/v1/rpc/request_genre", (route) => route.fulfill(fail
    ? { status: 500, json: { message: "test error" } } : { json: id }));
  await customGenre(page);
  await expect(page.getByText("장르 등록 요청 거절", { exact: true })).toBeVisible();
  await submit(page).click();
  await expect(page.getByText("장르 요청 실패 · 다시 시도")).toBeVisible();
  await expect(submit(page)).toBeEnabled();
  fail = false;
  await submit(page).click();
  await expect(page.getByText("장르 검토 중")).toBeVisible();
});

test("request status lookup failure exposes retry instead of claiming a successful request", async ({ page }) => {
  let fail = true;
  await page.route("**/rest/v1/genre_requests?*", (route) => route.fulfill(fail
    ? { status: 500, json: { message: "test error" } } : { json: { id, status: "pending", franchise_id: null } }));
  await customGenre(page);
  await expect(page.getByText("요청 상태 조회 실패")).toBeVisible();
  await expect(page.getByText("장르 검토 중")).toHaveCount(0);
  fail = false;
  await page.getByRole("button", { name: "다시 조회", exact: true }).click();
  await expect(page.getByText("장르 검토 중")).toBeVisible();
});

for (const action of ["approve", "link", "reject"] as const) {
  test(`admin genre ${action} requires confirmation and removes the reviewed request`, async ({ page }, info) => {
    await login(page);
    let done = false;
    let calls = 0;
    await page.route("**/rest/v1/genre_requests?*", (route) => route.fulfill({ json: done ? [] : [{ id, name: requestedName, created_at: "2026-11-02T00:00:00Z" }] }));
    await page.route("**/rest/v1/rpc/review_genre_request", async (route) => {
      calls++;
      expect(route.request().postDataJSON()).toEqual({ p_id: id, p_action: action,
        p_name: action === "approve" ? "테스트 정식 장르" : null,
        p_into: action === "link" ? "chiikawa" : null });
      done = true;
      await route.fulfill({ json: action === "reject" ? null : "chiikawa" });
    });
    await page.goto("/admin");
    await page.getByRole("button", { name: "장르 등록 요청", exact: true }).click();
    await expect(page.getByText(`요청 이름: ${requestedName}`)).toBeVisible();
    await page.getByLabel("정식 장르 이름").fill("테스트 정식 장르");
    if (action === "link") await page.getByLabel("기존 장르에 연결").fill("치이");
    const button = action === "approve" ? page.getByRole("button", { name: "장르 승인", exact: true })
      : action === "reject" ? page.getByRole("button", { name: "거절", exact: true })
      : page.getByRole("button", { name: /치이카와.*연결/ });
    if (action === "link") {
      await page.screenshot({ path: info.outputPath("admin-genre-review.png"), fullPage: true });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
    page.once("dialog", (dialog) => dialog.dismiss());
    await button.click();
    expect(calls).toBe(0);
    page.once("dialog", (dialog) => dialog.accept());
    await button.click();
    await expect(page.getByText("장르 요청 없음", { exact: true })).toBeVisible();
    expect(calls).toBe(1);
  });
}

test("admin genre conflict keeps the request and points to existing-genre linking", async ({ page }) => {
  await login(page);
  await page.route("**/rest/v1/genre_requests?*", (route) => route.fulfill({ json: [{ id, name: requestedName, created_at: "2026-11-02T00:00:00Z" }] }));
  await page.route("**/rest/v1/rpc/review_genre_request", (route) => route.fulfill({ status: 400, json: { message: "genre exists" } }));
  await page.goto("/admin");
  await page.getByRole("button", { name: "장르 등록 요청", exact: true }).click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "장르 승인", exact: true }).click();
  await expect(page.getByText("이미 등록된 이름 · 기존 장르에 연결")).toBeVisible();
  await expect(page.getByRole("button", { name: "장르 승인", exact: true })).toBeEnabled();
  await expect(page.getByLabel("기존 장르에 연결")).toBeVisible();
});
