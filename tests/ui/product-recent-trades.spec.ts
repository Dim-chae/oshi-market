import {test,expect} from '@playwright/test';

test('unavailable catalog products show dated recent trades while active offers keep their price',async({page},info)=>{
 await page.route('**/storage/v1/object/public/**', route=>route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><rect width="600" height="600" fill="#ececec"/></svg>'}));
 await page.goto('/catalog?f=카탈로그검증');
 const historical=page.locator('a[data-catalog-key="product:test-p3"]');
 await expect(historical).toContainText('최근 거래 10,000원');
 await expect(historical).not.toContainText('10,000원~');
 await expect(historical.locator('time')).toHaveText('2026. 10. 28.');
 await expect(historical.locator('time')).toHaveAttribute('dateTime','2026-10-27T23:30:00Z');
 const active=page.locator('a[data-catalog-key="product:test-p1"]');
 await expect(active).toContainText('9,000원~');await expect(active.locator('time')).toHaveCount(0);
 await expect(page.locator('a[data-catalog-key="product:test-p2"]')).toContainText('8,000원~');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.screenshot({path:info.outputPath('recent-trade-catalog.png'),fullPage:true});
 await historical.click();
 await expect(page.getByText('최근 거래 10,000원', {exact:true})).toBeVisible();
 await expect(page.locator('time')).toHaveText('2026. 10. 28.');
 await expect(page.getByText('판매 매물 없음', {exact:true})).toBeVisible();
 await page.screenshot({path:info.outputPath('recent-trade-detail.png'),fullPage:true});
 await page.goto('/catalog?q=테스트 피규어');
 await expect(page.locator('a[data-catalog-key="product:test-p3"]')).toContainText('최근 거래 10,000원');
 await page.goto('/products/test-p1');
 await expect(page.getByText('판매 최저가',{exact:true})).toBeVisible();
 await expect(page.getByText('최근 거래 7,000원',{exact:true})).toHaveCount(0);
 await expect(page.locator('time')).toHaveCount(0);
});

test('trade history lookup failure keeps browsing and the empty state available',async({page,request})=>{
 await request.get('http://127.0.0.1:45433/fixture/fail-next-trade');
 await page.goto('/catalog?f=카탈로그검증');
 await expect(page.locator('a[data-catalog-key="product:test-p3"]')).toContainText('판매 매물 없음');
 await expect(page.locator('a[data-catalog-key="product:test-p1"]')).toContainText('9,000원~');
});
