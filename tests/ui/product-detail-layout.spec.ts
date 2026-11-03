import { test, expect, type Page } from '@playwright/test';
import { login } from './auth';

test.beforeEach(async ({ page }) => {
  await page.route('**/storage/v1/object/public/**', route => route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><rect width="600" height="600" fill="#ececec"/></svg>'}));
});

async function sameActions(page: Page) {
  const wish = page.getByRole('link', { name:'위시 추가', exact:true }).or(page.getByRole('button', { name:/^위시 (추가|✓)$/ }));
  const sell = page.getByRole('link', { name:'이 상품 판매', exact:true });
  await expect(wish).toBeVisible();
  const {a,b} = await sell.evaluate(element=>({a:element.parentElement!.firstElementChild!.getBoundingClientRect().toJSON(),b:element.getBoundingClientRect().toJSON()}));
  expect(a.height).toBe(44);expect(b.height).toBe(44);
  expect(Math.abs(a.width-b.width)).toBeLessThan(1);
  expect(Math.abs(a.y-b.y)).toBeLessThan(1);
}

test('product header omits empty metadata and divider and uses equally sized signed-out actions', async ({ page }, info) => {
  await page.goto('/products/test-p2');
  await expect(page.getByRole('heading', {name:'테스트 인형 2',exact:true})).toBeVisible();
  await expect(page.locator('dl')).toHaveCount(0);
  const price = page.getByRole('heading', {name:'테스트 인형 2',exact:true}).locator('..').getByText(/^(판매 최저가|판매 중인 매물 없음)$/);
  await expect(price.locator('..')).toHaveCSS('border-top-width','0px');
  const gap = await price.evaluate(element=>element.getBoundingClientRect().top-element.parentElement!.parentElement!.querySelector('h1')!.getBoundingClientRect().bottom);
  expect(gap).toBe(12);
  await sameActions(page);
  await expect(page.getByRole('link',{name:'위시 추가',exact:true})).toHaveAttribute('href','/login?next=/products/test-p2');
  await page.screenshot({path:info.outputPath('compact-product-header.png')});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('offer photos center actual condition details without repeating the product name', async ({ page }, info) => {
  await page.goto('/products/test-p1');
  await expect(page.getByText('TEST-001',{exact:true})).toBeVisible();
  await sameActions(page);
  const offers=page.getByRole('region',{name:'판매자별 매물 비교'});
  const first=offers.locator('[data-offer-id="offer-a"]');
  const photoLink=first.getByRole('link',{name:'판매자 1 매물 실물·상태',exact:true});
  await expect(photoLink).not.toContainText('테스트 인형');
  await expect(photoLink.getByText('미개봉',{exact:true})).toBeVisible();
  const centered = await photoLink.evaluate(element=>{
    const photo=element.querySelector('img')!.getBoundingClientRect();
    const details=element.querySelector('div')!.getBoundingClientRect();
    return Math.abs((photo.top+photo.bottom)/2-(details.top+details.bottom)/2);
  });
  expect(centered).toBeLessThan(1);
  await expect(offers.locator('[data-offer-id="offer-b"]')).toContainText('작은 흠집 · 실물사진 확인');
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
  await sameActions(page);
  finishLookup();
  await expect(page.getByRole('button',{name:'위시 추가',exact:true})).toBeEnabled();
  await page.getByRole('button',{name:'위시 추가',exact:true}).click();
  await expect(page.getByRole('button',{name:'위시 ✓',exact:true})).toBeVisible();
  await sameActions(page);
});
