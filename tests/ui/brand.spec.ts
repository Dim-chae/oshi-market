import { expect, test } from "@playwright/test";

test("brand mark and browser icons share the collectible-card identity", async ({ page, request }, testInfo) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "추천 매물", exact: true })).toBeVisible();
  const header = page.locator("header:visible");
  await expect(header.getByText("오시마켓", { exact: true })).toBeVisible();
  const mark = header.locator('img[src="/icon.svg"]');
  await expect(mark).toBeVisible();
  await expect(mark).toHaveAttribute("alt", "");
  expect(await mark.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  const svgHref = await page.locator('link[rel="icon"][type="image/svg+xml"]').getAttribute("href");
  expect(svgHref).toBeTruthy();
  const svg = await request.get(svgHref!);
  expect(svg.ok()).toBe(true);
  const svgBody = await svg.text();
  expect(svgBody).toContain('fill="#f05283"');
  expect(svgBody).not.toContain('#c83269');
  expect(svgBody).not.toContain('#ce3862');
  for (const path of ["/favicon.ico", "/apple-icon.png"]) {
    const response = await request.get(path);
    expect(response.ok()).toBe(true);
    expect((await response.body()).length).toBeGreaterThan(100);
  }

  if (testInfo.project.name === "desktop") {
    await header.getByRole("link", { name: "오시마켓", exact: true }).click();
    await expect(page).toHaveURL("/");
    await expect(page.getByRole("heading", { name: "추천 매물", exact: true })).toBeVisible();
  }
  await page.screenshot({ path: testInfo.outputPath("brand.png") });
});
