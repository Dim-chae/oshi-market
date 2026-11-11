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
  for (const path of ["/me", "/me?v=profile"]) {
    await page.goto(path);
    const notice = page.getByRole("region", { name: "본인인증 안내", exact: true });
    await expect(notice).toContainText("구매, 판매를 하려면 본인인증이 필요합니다.");
    await expect(notice).toContainText("인증 서비스 준비 중");
    await expect(notice).not.toContainText("본인인증 완료");
    await notice.getByRole("link").click();
    await expect(page.getByRole("heading", { name: "인증 서비스 준비 중", exact: true })).toBeVisible();
  }
  await page.goto("/me/verification");
  await expect(page.getByRole("heading", { name: "인증 서비스 준비 중", exact: true })).toBeVisible();
  await page.goto("/me/verification?next=%2Fcheckout");
  await expect(page.getByRole("link", { name: "뒤로", exact: true })).toHaveAttribute("href", "/checkout");
  expect(lookups).toBe(0);
});
