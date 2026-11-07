import { test, expect } from "@playwright/test";
import { login } from "./auth";

test("inactive verification keeps empty checkout accessible without requesting unpublished RPC", async ({ page }) => {
  test.skip(process.env.NEXT_PUBLIC_TRADE_VERIFICATION_ENABLED !== "false", "Run explicitly with verification disabled");
  await login(page);
  let lookups = 0;
  await page.route("**/rest/v1/rpc/my_trade_eligibility", route => {
    lookups++;
    return route.fulfill({ status: 404, json: { message: "not deployed" } });
  });
  await page.goto("/checkout");
  await expect(page.getByText("주문 가능한 매물 없음", { exact: true })).toBeVisible();
  await page.goto("/me/verification");
  await expect(page.getByRole("heading", { name: "인증 서비스 준비 중", exact: true })).toBeVisible();
  expect(lookups).toBe(0);
});
