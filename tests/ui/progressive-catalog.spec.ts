import { test, expect, type Page } from "@playwright/test";
import { login } from "./auth";

const image = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64");
const name = "미등록 테스트 상품";
const attach = (page: Page) => page.locator('input[type="file"]').first().setInputFiles({ name: "test.png", mimeType: "image/png", buffer: image });
async function draft(page: Page) {
  await login(page);
  await page.goto("/sell");
  await page.getByPlaceholder("장르", { exact: true }).fill("치이");
  await page.getByRole("button", { name: "치이카와", exact: true }).click();
  await page.getByRole("button", { name: "직접 입력", exact: true }).click();
  await page.getByPlaceholder("상품 이름", { exact: true }).fill(name);
  await page.getByPlaceholder("가격", { exact: true }).fill("12000");
  await page.getByPlaceholder("설명 (선택)").fill("유지할 판매 메모");
}

test("free listing requires real photos but no catalog request or second image upload", async ({ page }, info) => {
  let uploads = 0, writes = 0, products = 0;
  await page.route("**/storage/v1/object/listing-photos/**", r => { uploads++; return r.fulfill({ json: { Key: "test.jpg" } }); });
  await page.route("**/rest/v1/products", r => { products++; return r.fulfill({ status: 500, json: null }); });
  await page.route("**/rest/v1/listings?*", r => {
    writes++;
    expect(r.request().postDataJSON()).toMatchObject({ product_id: null, title: name, price: 12000, memo: "유지할 판매 메모" });
    expect(r.request().postDataJSON().photos).toHaveLength(1);
    return r.fulfill({ status: 500, json: { message: "test save failure" } });
  });
  await draft(page);
  const submit = page.getByRole("button", { name: "등록 완료", exact: true });
  await expect(submit).toBeDisabled();
  await expect(page.getByRole("button", { name: "상품 등록 요청", exact: true })).toHaveCount(0);
  await attach(page);
  await expect(submit).toBeEnabled();
  await page.screenshot({ path: info.outputPath("sell-free.png"), fullPage: true });
  await submit.click();
  await expect(page.getByText("저장 실패", { exact: true })).toBeVisible();
  await expect(page.getByPlaceholder("상품 이름", { exact: true })).toHaveValue(name);
  expect([uploads, writes, products]).toEqual([1, 1, 0]);
});

test("photo upload failure keeps the listing draft and allows direct retry", async ({ page }) => {
  let uploads = 0, writes = 0;
  await page.route("**/storage/v1/object/listing-photos/**", r => {
    uploads++;
    return r.fulfill(uploads === 1 ? { status: 400, json: { message: "test upload failure" } } : { json: { Key: "test.jpg" } });
  });
  await page.route("**/rest/v1/listings?*", r => { writes++; return r.fulfill({ status: 500, json: { message: "test failure" } }); });
  await draft(page); await attach(page);
  await page.getByRole("button", { name: "등록 완료", exact: true }).click();
  await expect(page.getByText("사진 업로드 실패", { exact: true })).toBeVisible();
  expect(writes).toBe(0);
  await expect(page.getByPlaceholder("설명 (선택)")).toHaveValue("유지할 판매 메모");
  await page.getByRole("button", { name: "등록 완료", exact: true }).click();
  await expect(page.getByText("저장 실패", { exact: true })).toBeVisible();
  expect([uploads, writes]).toEqual([2, 1]);
});

test("selecting an existing catalog product still requires and saves the seller's own photos", async ({ page }) => {
  let written = false;
  await page.route("**/storage/v1/object/listing-photos/**", r => r.fulfill({ json: { Key: "seller-photo.jpg" } }));
  await page.route("**/rest/v1/listings?*", r => {
    const body = r.request().postDataJSON();
    expect(body).toMatchObject({ product_id: "test-p1", title: null, price: 12000 });
    expect(body.photos).toHaveLength(1);
    expect(body.photos[0]).toContain("/listing-photos/");
    expect(body.photos[0]).not.toContain("catalog-ready");
    written = true;
    return r.fulfill({ status: 500, json: { message: "test save failure" } });
  });
  await draft(page);
  await page.getByRole("button", { name: "테스트 인형 7명이 찾는 중" }).click();
  const submit = page.getByRole("button", { name: "등록 완료", exact: true });
  await expect(submit).toBeDisabled();
  await attach(page);
  await expect(submit).toBeEnabled();
  await submit.click();
  await expect(page.getByText("저장 실패", { exact: true })).toBeVisible();
  expect(written).toBe(true);
});

test("admin adds an independently uploaded catalog image through the existing review queue", async ({ page }, info) => {
  await login(page);
  let uploads = 0, writes = 0;
  let saved: Record<string, unknown> | undefined;
  await page.route("**/rest/v1/products?*", r => r.fulfill({ json: saved ? [saved] : [] }));
  await page.route("**/storage/v1/object/listing-photos/**", r => { uploads++; return r.fulfill({ json: { Key: "catalog.jpg" } }); });
  await page.route("**/rest/v1/rpc/save_catalog_product", r => {
    writes++;
    expect(r.request().postDataJSON()).toMatchObject({ p_name:name,p_franchise:"chiikawa",p_id:null,p_image_confirmed:true });
    if (writes > 1) saved = { name,franchise_id:"chiikawa",photo:r.request().postDataJSON().p_photo,status:"pending",type:"plush",id:"admin-new-product",aliases:[] };
    return r.fulfill(writes === 1 ? { status: 409, json: { code: "23505" } } : { status: 201, json: null });
  });
  await page.goto("/admin");
  await page.getByRole("button", { name: "카탈로그 추가", exact: true }).click();
  await page.getByLabel("정식 상품명", { exact: true }).fill(name);
  await page.getByRole("combobox", { name: "상품 장르", exact: true }).selectOption("chiikawa");
  await attach(page);
  const submit = page.getByRole("button", { name: "검토 목록에 추가", exact: true });
  await expect(submit).toBeDisabled();
  await page.getByLabel("대표사진 사용 권한 확인").check();
  await page.screenshot({ path: info.outputPath("admin-catalog.png"), fullPage: true });
  await submit.click();
  await expect(page.getByRole("region", { name: "카탈로그 추가", exact: true }).getByRole("alert")).toHaveText("같은 이름·상품코드 존재 · 기존 상품 확인");
  await expect(page.getByLabel("정식 상품명", { exact: true })).toHaveValue(name);
  await submit.click();
  await expect(page.getByText("추가 완료 · 아래 목록에서 승인")).toBeVisible();
  await expect(page.getByText(`요청 이름: ${name}`)).toBeVisible();
  let approved = false;
  await page.route("**/rest/v1/rpc/approve_product", r => {
    expect(r.request().postDataJSON()).toMatchObject({ p_id: "admin-new-product", p_name: name });
    approved = true;
    saved = { ...saved, status: "approved" };
    return r.fulfill({ json: null });
  });
  await page.getByRole("button", { name: "승인", exact: true }).click();
  await expect(page.getByText(`요청 이름: ${name}`)).toHaveCount(0);
  expect(approved).toBe(true);
  expect([uploads, writes]).toEqual([1, 2]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("browse groups catalog products without photo requirements and nests matching free offers", async ({ page }, info) => {
  await page.route("**/storage/v1/object/public/**", r => r.fulfill({ contentType: "image/png", body: image }));
  await page.goto("/browse?f=카탈로그검증");
  const product = page.locator('a[href="/products/test-p1"]');
  await expect(product).toContainText("9,000원~");
  await expect(product.locator("img")).toHaveAttribute("src", /catalog-ready/);
  await expect(product.locator("img")).toHaveCSS("object-fit", "contain");
  await expect(page.locator('a[href="/products/test-p2"]')).toContainText("8,000원~");
  await expect(page.locator('a[href^="/listings/"]')).toHaveCount(0);
  const free = page.locator('a[data-catalog-key^="group:"]').filter({hasText:'같은 이름 자유 매물'});
  await expect(free).toHaveCount(1);
  await expect(free).toContainText("6,000원~");
  await free.click();
  await expect(page.getByRole('heading',{name:'같은 이름 자유 매물',exact:true})).toBeVisible();
  await expect(page.locator('[data-offer-id]')).toHaveCount(2);
  await expect(page.locator('[data-offer-id]').first()).toHaveAttribute('data-offer-id','free-2');
  await page.screenshot({ path: info.outputPath("browse-progressive.png"), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("product detail uses its stable catalog image and omits missing representative placeholders", async ({ page }, info) => {
  await page.route("**/storage/v1/object/public/**", r => r.fulfill({ contentType: "image/png", body: image }));
  await page.goto("/products/test-p1");
  await expect(page.getByRole("img", { name: "테스트 인형", exact: true })).toHaveAttribute("src", /catalog-ready/);
  await expect(page.getByRole("img", { name: "테스트 인형", exact: true })).toHaveCSS("object-fit", "contain");
  await page.screenshot({ path: info.outputPath("product-ready.png"), fullPage: true });
  await page.goto("/products/test-p2");
  await expect(page.getByText("테스트 인형 2", { exact: true })).toBeVisible();
  await expect(page.locator("main img")).toHaveCount(0);
});
