import { test, expect, type Page } from "@playwright/test";
import { login } from "./auth";

const image = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64");
const name = "미등록 테스트 상품";
const requestButton = (page: Page) => page.getByRole("button", { name: "상품 등록 요청", exact: true });

async function draft(page: Page) {
  await login(page);
  await page.route("**/storage/v1/object/public/**", (route) => route.fulfill({ contentType: "image/png", body: image }));
  await page.goto("/sell");
  await page.getByPlaceholder("장르", { exact: true }).fill("치이");
  await page.getByRole("button", { name: "치이카와", exact: true }).click();
  await page.getByRole("button", { name: "직접 입력", exact: true }).click();
  await page.getByPlaceholder("상품 이름", { exact: true }).fill(name);
  await page.getByPlaceholder("가격", { exact: true }).fill("12000");
  await page.getByPlaceholder("설명 (선택)").fill("판매 메모 유지");
}
async function attachPhoto(page: Page) {
  await page.locator('input[type="file"]').first().setInputFiles({ name: "test.png", mimeType: "image/png", buffer: image });
}

test("seller requests a pending product without losing the draft or linking the pending id to a listing", async ({ page }, info) => {
  let uploads = 0;
  let requests = 0;
  let listings = 0;
  await page.route("**/storage/v1/object/listing-photos/**", async (route) => {
    uploads++;
    await route.fulfill({ json: { Key: "listing-photos/test.jpg" } });
  });
  await page.route("**/rest/v1/products", async (route) => {
    requests++;
    const body = route.request().postDataJSON();
    expect(body).toMatchObject({ name, franchise_id: "chiikawa", type: "plush", character: null,
      created_by: "00000000-0000-0000-0000-000000000001", status: "pending" });
    expect(body.photo).toContain("/storage/v1/object/public/listing-photos/00000000-0000-0000-0000-000000000001/");
    await route.fulfill({ status: 201, json: null });
  });
  await page.route("**/rest/v1/listings?*", async (route) => {
    listings++;
    expect(route.request().postDataJSON()).toMatchObject({ product_id: null, title: name, price: 12000, memo: "판매 메모 유지" });
    // Verify the independent listing payload while keeping this test on the draft screen.
    await route.fulfill({ status: 500, json: { message: "listing test failure" } });
  });
  await draft(page);
  await expect(requestButton(page)).toBeDisabled();
  await attachPhoto(page);
  await expect(requestButton(page)).toBeEnabled();
  await page.screenshot({ path: info.outputPath("product-request.png"), fullPage: true });
  await requestButton(page).click();
  await expect(page.getByText("상품 등록 요청 완료 · 검토 중")).toBeVisible();
  expect(requests).toBe(1);
  expect(listings).toBe(0);
  await expect(page.getByPlaceholder("상품 이름", { exact: true })).toHaveValue(name);
  await expect(page.getByPlaceholder("가격", { exact: true })).toHaveValue("12,000");
  await expect(page.getByPlaceholder("설명 (선택)")).toHaveValue("판매 메모 유지");
  await page.screenshot({ path: info.outputPath("product-request-complete.png"), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole("button", { name: "등록 완료", exact: true }).click();
  await expect(page.getByText("저장 실패", { exact: true })).toBeVisible();
  expect(listings).toBe(1);
  expect(uploads).toBe(1);
});

test("known product names, custom genres and sets do not create invalid catalog requests", async ({ page }) => {
  await draft(page);
  await page.getByPlaceholder("상품 이름", { exact: true }).fill(" 테 스트 인 형 ");
  await expect(requestButton(page)).toHaveCount(0);
  await page.getByPlaceholder("상품 이름", { exact: true }).fill(name);
  await expect(requestButton(page)).toBeVisible();
  await page.getByRole("button", { name: "바꾸기", exact: true }).first().click();
  await page.getByPlaceholder("장르", { exact: true }).fill("테스트 장르");
  await page.getByRole("button", { name: /테스트 장르.*직접 입력/ }).click();
  await expect(requestButton(page)).toHaveCount(0);
  await page.getByRole("button", { name: /세트·일괄로 올리기/ }).click();
  await expect(requestButton(page)).toHaveCount(0);
});

test("failed photo upload creates no product and can be retried", async ({ page }) => {
  let failUpload = true;
  let requests = 0;
  await page.route("**/storage/v1/object/listing-photos/**", (route) => route.fulfill(failUpload
    ? { status: 400, json: { message: "storage test failure" } }
    : { json: { Key: "listing-photos/test.jpg" } }));
  await page.route("**/rest/v1/products", async (route) => { requests++; await route.fulfill({ status: 201, json: null }); });
  await draft(page);
  await attachPhoto(page);
  await requestButton(page).click();
  await expect(page.getByText("사진 업로드 실패 · 다시 시도")).toBeVisible();
  expect(requests).toBe(0);
  failUpload = false;
  await requestButton(page).click();
  await expect(page.getByText("상품 등록 요청 완료 · 검토 중")).toBeVisible();
  expect(requests).toBe(1);
});

for (const code of ["23505", "XX000"]) {
  test(`product rejection ${code} preserves inputs and reuses the uploaded photo on retry`, async ({ page }) => {
    let uploads = 0;
    let failRequest = true;
    await page.route("**/storage/v1/object/listing-photos/**", async (route) => { uploads++; await route.fulfill({ json: { Key: "listing-photos/test.jpg" } }); });
    await page.route("**/rest/v1/products", (route) => route.fulfill(failRequest
      ? { status: code === "23505" ? 409 : 500, json: { code, message: "product test failure" } }
      : { status: 201, json: null }));
    await draft(page);
    await attachPhoto(page);
    await requestButton(page).click();
    await expect(page.getByText(code === "23505" ? "같은 이름의 상품이 이미 있거나 요청 중" : "등록 요청 실패 · 다시 시도")).toBeVisible();
    await expect(page.getByPlaceholder("상품 이름", { exact: true })).toHaveValue(name);
    await expect(page.getByRole("button", { name: "등록 완료", exact: true })).toBeEnabled();
    failRequest = false;
    await requestButton(page).click();
    await expect(page.getByText("상품 등록 요청 완료 · 검토 중")).toBeVisible();
    expect(uploads).toBe(1);
  });
}

test("an in-flight request blocks listing submission and keeps its original product snapshot", async ({ page }) => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  let requests = 0;
  let listings = 0;
  await page.route("**/storage/v1/object/listing-photos/**", (route) => route.fulfill({ json: { Key: "listing-photos/test.jpg" } }));
  await page.route("**/rest/v1/products", async (route) => {
    requests++;
    expect(route.request().postDataJSON().name).toBe(name);
    await gate;
    await route.fulfill({ status: 201, json: null });
  });
  await page.route("**/rest/v1/listings?*", async (route) => { listings++; await route.fulfill({ json: null }); });
  await draft(page);
  await attachPhoto(page);
  await requestButton(page).evaluate((button: HTMLButtonElement) => { button.click(); button.click(); });
  await expect(page.getByRole("button", { name: "등록 요청 중…", exact: true })).toBeDisabled();
  await expect(page.getByRole("button", { name: "등록 완료", exact: true })).toBeDisabled();
  await page.getByPlaceholder("가격", { exact: true }).press("Enter");
  await page.getByPlaceholder("상품 이름", { exact: true }).fill("수정한 테스트 상품");
  release();
  await expect(requestButton(page)).toBeEnabled();
  await expect(page.getByText("상품 등록 요청 완료 · 검토 중")).toHaveCount(0);
  expect(requests).toBe(1);
  expect(listings).toBe(0);
});
