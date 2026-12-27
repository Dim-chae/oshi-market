import { test, expect, type Page } from '@playwright/test';
import { login } from './auth';

test.beforeEach(async ({ page }) => {
  await page.route('**/storage/v1/object/public/**', route => route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><rect width="600" height="600" fill="#ececec"/></svg>'}));
});

async function actionHierarchy(page: Page) {
  const wish = page.getByRole('link', { name:'위시 추가', exact:true }).or(page.getByRole('button', { name:/^위시 (추가|✓)$/ }));
  const sell = page.getByRole('link', { name:'이 상품 판매', exact:true });
  await expect(wish).toBeVisible();
  await expect.poll(async()=>{
    const icon=await wish.boundingBox();
    return icon && {height:icon.height,width:icon.width};
  }).toEqual({height:44,width:44});
  await expect(sell).toBeVisible();
  const sale = await sell.boundingBox();
  expect(sale!.height).toBe(44);expect(sale!.width).toBeGreaterThan(44);
  await expect(wish.locator('../..').locator('h1')).toHaveCount(1);
  await expect(wish.locator('svg')).toBeVisible();
  const offers=page.getByRole('region',{name:'판매자별 매물 비교'});
  await expect(offers.getByRole('link',{name:'이 상품 판매',exact:true})).toHaveCount(1);
  const heading=await offers.getByRole('heading').boundingBox();
  expect(Math.abs(sale!.y+sale!.height/2-heading!.y-heading!.height/2)).toBeLessThan(1);
  expect(sale!.x).toBeGreaterThan(heading!.x+heading!.width);
  await expect(sell).toHaveAttribute('href',/\/sell\?product=test-p[12]$/);
}

test('product header omits empty metadata and divider and separates the signed-out wish icon from the selling action', async ({ page }, info) => {
  await page.goto('/products/test-p2');
  await expect(page.getByRole('heading', {name:'테스트 인형 2',exact:true})).toBeVisible();
  await expect(page.getByRole('heading', {name:'테스트 인형 2',exact:true}).locator('../..').locator('dl')).toHaveCount(0);
  const price = page.getByRole('heading', {name:'테스트 인형 2',exact:true}).locator('../..').getByText(/^(판매 최저가|판매 중인 매물 없음|판매 매물 없음)$/);
  await expect(price.locator('..')).toHaveCSS('border-top-width','0px');
  const gap = await price.evaluate(element=>element.getBoundingClientRect().top-element.parentElement!.parentElement!.querySelector('h1')!.getBoundingClientRect().bottom);
  expect(gap).toBe(12);
  await actionHierarchy(page);
  await expect(page.getByRole('link',{name:'위시 추가',exact:true})).toHaveAttribute('href','/login?next=/products/test-p2');
  await page.screenshot({path:info.outputPath('compact-product-header.png')});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('offer photos center actual condition details without repeating the product name', async ({ page }, info) => {
  await page.goto('/products/test-p1');
  await expect(page.getByText('TEST-001',{exact:true})).toBeVisible();
  await actionHierarchy(page);
  const offers=page.getByRole('region',{name:'판매자별 매물 비교'});
  const first=offers.locator('[data-offer-id="offer-a"]');
  const photoLink=first.getByRole('link',{name:'판매자 1 매물 실물·상태',exact:true});
  await expect(photoLink).not.toContainText('테스트 인형');
  await expect(first.getByText('미개봉',{exact:true})).toBeVisible();
  await expect(photoLink.locator('img')).toHaveCSS('width','64px');
  const centered = await first.locator('[data-offer-summary]').evaluate(element=>{
    const photo=element.querySelector('img')!.getBoundingClientRect();
    const details=element.children[1].getBoundingClientRect();
    return Math.abs((photo.top+photo.bottom)/2-(details.top+details.bottom)/2);
  });
  expect(centered).toBeLessThan(1);
  await expect(offers.locator('[data-offer-id="offer-b"]')).toContainText('작은 흠집, 실물사진 확인');
  await page.screenshot({path:info.outputPath('centered-offer-details.png')});
});

test('wish loading, adding and selected states preserve the same action dimensions', async ({ page }) => {
  await login(page);
  let finishLookup!:()=>void;
  const gate=new Promise<void>(resolve=>{finishLookup=resolve;});
  await page.route('**/rest/v1/wishes*', async route=>{
    if(route.request().method()==='GET'){await gate;await route.fulfill({json:null});}
    else await route.fulfill({json:{id:'test-wish'}});
  });
  await page.goto('/products/test-p2');
  await expect(page.getByRole('button',{name:'위시 추가',exact:true})).toBeDisabled();
  await actionHierarchy(page);
  finishLookup();
  await expect(page.getByRole('button',{name:'위시 추가',exact:true})).toBeEnabled();
  await page.getByRole('button',{name:'위시 추가',exact:true}).click();
  await expect(page.getByRole('button',{name:'위시 ✓',exact:true})).toBeVisible();
  await actionHierarchy(page);
});

test('product classification shows identical franchise and character only once',async({page})=>{
  await page.goto('/products/test-p2');
  await expect(page.locator('[data-product-classification] > span')).toHaveText(['치이카와','인형']);
});
