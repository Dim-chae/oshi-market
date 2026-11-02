import { test, expect } from "@playwright/test";

const links = [
  ["이용약관", "/terms"], ["개인정보처리방침", "/privacy"],
  ["운영정책", "/policy"], ["문의·신고", "/support"],
] as const;

test("footer policies are accessible without login on mobile and desktop", async ({ page }, info) => {
  await page.goto("/search");
  await expect(page.getByRole("heading", { name: "최근 등록", exact: true })).toBeVisible();
  const footer = page.getByRole("contentinfo");
  await footer.scrollIntoViewIfNeeded();
  await expect(footer.getByText("테스트 서비스 · 실제 결제·송금 금지")).toBeVisible();
  for (const [label, href] of links) {
    const link = footer.getByRole("link", { name: label, exact: true });
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute("href", href);
    const box = await link.boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(44);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath("site-footer.png"), fullPage: false, caret: "initial" });
  await footer.getByRole("link", { name: "개인정보처리방침", exact: true }).click();
  await expect(page.getByRole("heading", { name: "개인정보처리방침", exact: true })).toBeVisible();
});

for (const [title, path] of links) {
  test(`${path} has public readable draft content and a home link`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();
    await expect(page.getByRole("main")).toContainText("테스트 서비스 정책 초안");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await expect(page.getByRole("link", { name: "뒤로", exact: true })).toHaveAttribute("href", "/");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test("privacy explains actual deletion limits and support does not invent a mailbox", async ({ page }, info) => {
  await page.goto("/privacy");
  await expect(page.getByRole("main")).toContainText("신청 즉시 계정이나 모든 데이터가 삭제되지 않습니다");
  await expect(page.getByRole("main")).toContainText("국외 이전");
  await page.screenshot({ path: info.outputPath("privacy-page.png"), fullPage: true, caret: "initial" });
  await page.goto("/support");
  await expect(page.getByText("문의 채널 준비 중 · 현재 이메일 접수 불가", { exact: true })).toBeVisible();
  await expect(page.locator('a[href^="mailto:"]')).toHaveCount(0);
  await expect(page.getByRole("link", { name: "주문 내역", exact: true })).toHaveAttribute("href", "/orders");
  await expect(page.getByRole("link", { name: "회원 탈퇴 신청", exact: true })).toHaveAttribute("href", "/me/withdraw");
});
