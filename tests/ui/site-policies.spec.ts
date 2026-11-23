import { test, expect } from "@playwright/test";

const links = [
  ["이용약관", "/terms"], ["개인정보처리방침", "/privacy"],
  ["운영정책", "/policy"], ["문의·신고", "/support"],
] as const;

test("footer policies are accessible without login on mobile and desktop", async ({ page }, info) => {
  await page.goto("/search");
  await expect(page.getByRole("heading", { name: "장르", exact: true })).toBeVisible();
  const footer = page.getByRole("contentinfo");
  await footer.scrollIntoViewIfNeeded();
  await expect(footer.getByText("테스트 서비스 · 실제 결제·송금 금지")).toBeVisible();
  const business = footer.getByRole("definition");
  await expect(business).toHaveText(["솔팅", "김채원", "669-17-02538", "전북특별자치도 전주시 덕진구 동부대로 737, 2층 201-가10호 (우아동3가)", process.env.SITE_SUPPORT_EMAIL || "문의·신고 안내"]);
  await expect(footer.getByRole("term")).toHaveText(["상호", "대표자", "사업자등록번호", "사업장 주소", "연락처"]);
  await expect(footer.getByText("오시마켓", { exact: true })).toBeVisible();
  await expect(footer.getByText("이용자 간 거래 중개 · 거래 당사자 아님", { exact: true })).toBeVisible();
  await expect(footer).not.toContainText("정책 초안 공개");
  await expect(footer).not.toContainText("거래 관련 문의·분쟁");
  await expect(footer).not.toContainText("011115");
  const terms=footer.locator('dt'),values=footer.locator('dd');
  for(let i=0;i<5;i++){
    const label=await terms.nth(i).boundingBox(),value=await values.nth(i).boundingBox();
    const gap=value!.x-label!.x-label!.width;
    expect(gap).toBeGreaterThanOrEqual(6);
    expect(gap).toBeLessThanOrEqual(10);
    expect(value!.y).toBe(label!.y);
  }
  const dl=footer.locator('dl');
  await expect(dl).toHaveCSS('line-height','24px');
  // compact: business rows pack together (desktop 2 rows, mobile at most 5)
  expect((await dl.boundingBox())!.height).toBeLessThanOrEqual(info.project.name === "desktop" ? 30 : 130);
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

test("privacy explains deletion limits and support respects configured contact", async ({ page }, info) => {
  await page.goto("/privacy");
  const privacy = page.getByRole("main");
  await expect(privacy).toContainText("탈퇴 신청만으로 계정이 삭제되지 않으며");
  await expect(privacy).toContainText("상태를 확인한 뒤 승인합니다");
  await expect(privacy).toContainText("계정 접근과 공개 프로필·판매글을 차단");
  await expect(privacy).toContainText("주문 참조를 위한 내부 계정 식별자는 남습니다");
  await expect(privacy).toContainText("거래 당사자 정보·관련 증빙은 비공개 보존 영역으로 분리");
  await expect(privacy).toContainText("자동 파기를 실행하지 않습니다");
  await expect(page.getByRole("main")).toContainText("국외 이전");
  await page.screenshot({ path: info.outputPath("privacy-page.png"), fullPage: true, caret: "initial" });
  await page.goto("/support");
  const email = process.env.SITE_SUPPORT_EMAIL;
  if (email) {
    await expect(page.getByRole("main").getByRole("link", { name: email, exact: true })).toHaveAttribute("href", `mailto:${encodeURIComponent(email)}`);
    await expect(page.getByText("문의 채널 준비 중 · 현재 이메일 접수 불가", { exact: true })).toHaveCount(0);
  } else {
    await expect(page.getByText("문의 채널 준비 중 · 현재 이메일 접수 불가", { exact: true })).toBeVisible();
    await expect(page.locator('a[href^="mailto:"]')).toHaveCount(0);
  }
  await page.screenshot({ path: info.outputPath("support-contact.png"), fullPage: true });
  await expect(page.getByRole("link", { name: "주문 내역", exact: true })).toHaveAttribute("href", "/orders");
  await expect(page.getByRole("link", { name: "회원 탈퇴 신청", exact: true })).toHaveAttribute("href", "/me/withdraw");
});
