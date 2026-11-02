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
  await page.getByRole("link", { name: "인증 상태 확인", exact: true }).click();
  await expect(page.getByRole("heading", { name: "인증 서비스 준비 중", exact: true })).toBeVisible();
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
