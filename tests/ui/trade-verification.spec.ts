import { test, expect } from "@playwright/test";
import { login } from "./auth";

test("unverified buyer cannot reach order submission and has an authentication path", async ({ page }) => {
  await login(page);
  let orders = 0;
  await page.route("**/rest/v1/rpc/my_trade_eligibility", route => route.fulfill({ json: { identity_verified: false, bank_verified: false } }));
  await page.route("**/rest/v1/rpc/place_order", route => { orders++; return route.fulfill({ json: null }); });
  await page.goto("/checkout");
  await expect(page.getByRole("heading", { name: "본인인증 필요", exact: true })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "받는 사람", exact: true })).toHaveCount(0);
  await page.getByRole("link", { name: "본인인증", exact: true }).click();
  await expect(page).toHaveURL(/\/me\/verification\?next=%2Fcheckout$/);
  await expect(page.getByRole("heading", { name: "인증 서비스 준비 중", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "뒤로", exact: true })).toHaveAttribute("href", "/checkout");
  expect(orders).toBe(0);
});
test("seller needs both identity and bank verification, and unavailable lookup is retriable", async ({ page }) => {
  await login(page);
  let fail = true;
  await page.route("**/rest/v1/rpc/my_trade_eligibility", route => fail
    ? route.fulfill({ status: 500, json: { message: "fixture failure" } })
    : route.fulfill({ json: { identity_verified: true, bank_verified: false } }));
  await page.goto("/sell");
  await expect(page.getByRole("alert").filter({ hasText: "인증 상태 조회 실패" })).toBeVisible();
  fail = false;
  await page.getByRole("button", { name: "다시 조회", exact: true }).click();
  await expect(page.getByRole("heading", { name: "본인 명의 계좌 검증 필요", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "등록하기", exact: true })).toHaveCount(0);
});
test("unknown status fails closed, missing service never offers a fake certification", async ({ page }, info) => {
  await login(page);
  await page.route("**/rest/v1/rpc/my_trade_eligibility", route => route.fulfill({ json: {} }));
  await page.goto("/checkout");
  await expect(page.getByRole("alert").filter({ hasText: "인증 상태 조회 실패" })).toBeVisible();
  await page.route("**/rest/v1/rpc/my_trade_eligibility", route => route.fulfill({ json: { identity_verified: false, bank_verified: false } }));
  await page.goto("/me/verification");
  await expect(page.getByRole("heading", { name: "인증 서비스 준비 중", exact: true })).toBeVisible();
  await expect(page.getByText("현재 신규 인증 진행 불가 · 서비스 연동 후 이용 가능", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /인증 완료|본인인증 시작/ })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath("verification-status.png"), fullPage: true });
});
test("signed out visitors must log in before accessing verification status", async ({ page }) => {
  await page.goto("/me/verification");
  await expect(page.getByRole("link", { name: "로그인 필요", exact: true })).toHaveAttribute("href", "/login?next=%2Fme%2Fverification");
});

test("MY offers verification before a purchase or sale, including profile settings", async ({ page }, info) => {
  await login(page);
  await page.route("**/rest/v1/rpc/my_trade_eligibility", route => route.fulfill({ json: { identity_verified: false, bank_verified: false } }));
  for (const path of ["/me", "/me?v=profile"]) {
    await page.goto(path);
    const notice = page.getByRole("region", { name: "본인인증 안내", exact: true });
    await expect(notice).toContainText("구매, 판매를 하려면 본인인증이 필요합니다.");
    await expect(notice.getByRole("link")).toHaveAttribute("href", "/me/verification");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath(path.includes("profile") ? "profile-verification-entry.png" : "my-verification-entry.png"), fullPage: true });
    await notice.getByRole("link").click();
    await expect(page.getByRole("heading", { name: "인증 서비스 준비 중", exact: true })).toBeVisible();
  }
});

test("identity verification replaces the reminder even if bank verification is incomplete", async ({ page }) => {
  await login(page);
  await page.route("**/rest/v1/rpc/my_trade_eligibility", route => route.fulfill({ json: { identity_verified: true, bank_verified: false } }));
  await page.goto("/me");
  const notice = page.getByRole("region", { name: "본인인증 안내", exact: true });
  await expect(notice).toContainText("본인인증 완료");
  await expect(notice).not.toContainText("본인인증이 필요합니다");
  await expect(notice).not.toContainText("계좌 인증 완료");
});

test("unavailable MY status stays unknown and the entry opens a retriable status page", async ({ page }) => {
  await login(page);
  let fail = true;
  await page.route("**/rest/v1/rpc/my_trade_eligibility", route => route.fulfill(fail
    ? { status: 500, json: { message: "fixture failure" } }
    : { json: { identity_verified: false, bank_verified: false } }));
  await page.goto("/me");
  const notice = page.getByRole("region", { name: "본인인증 안내", exact: true });
  await expect(notice).toContainText("인증 상태 확인 필요");
  await expect(notice).not.toContainText("본인인증 완료");
  await expect(notice).not.toContainText("본인인증이 필요합니다");
  await notice.getByRole("link").click();
  await expect(page.getByRole("alert").filter({ hasText: "인증 상태 조회 실패" })).toBeVisible();
  fail = false;
  await page.getByRole("button", { name: "다시 조회", exact: true }).click();
  await expect(page.getByText("미완료", { exact: true })).toHaveCount(2);
});

test("unverified seller has the same verification entry before listing registration", async ({ page }) => {
  await login(page);
  await page.route("**/rest/v1/rpc/my_trade_eligibility", route => route.fulfill({ json: { identity_verified: false, bank_verified: false } }));
  await page.goto("/sell");
  await expect(page.getByText("구매, 판매를 하려면 본인인증이 필요합니다.", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "본인인증", exact: true })).toHaveAttribute("href", "/me/verification?next=%2Fsell");
  await expect(page.getByRole("button", { name: "등록하기", exact: true })).toHaveCount(0);
});

test("verification keeps the seller product destination through a login round trip", async ({ page }) => {
  const destination = "/sell?product=catalog-product";
  const path = `/me/verification?next=${encodeURIComponent(destination)}`;
  await page.goto(path);
  await expect(page.getByRole("link", { name: "뒤로", exact: true })).toHaveAttribute("href", destination);
  await expect(page.getByRole("link", { name: "로그인 필요", exact: true })).toHaveAttribute("href", `/login?next=${encodeURIComponent(path)}`);
  await login(page);
  await page.route("**/rest/v1/rpc/my_trade_eligibility", route => route.fulfill({ json: { identity_verified: true, bank_verified: true } }));
  await page.goto(`/login?next=${encodeURIComponent(path)}`);
  await expect(page).toHaveURL(path);
  await expect(page.getByRole("link", { name: "돌아가기", exact: true })).toHaveAttribute("href", destination);
});

test("verification rejects external, looping and repeated return destinations", async ({ page }) => {
  for (const next of ["https://example.com", "//example.com", "/login", "/me/verification", "/sell\\@example.com"]) {
    await page.goto(`/me/verification?next=${encodeURIComponent(next)}`);
    await expect(page.getByRole("link", { name: "뒤로", exact: true })).toHaveAttribute("href", "/me");
  }
  await page.goto("/me/verification?next=%2Fsell&next=%2Fcheckout");
  await expect(page.getByRole("link", { name: "뒤로", exact: true })).toHaveAttribute("href", "/me");
});
