import {test,expect} from '@playwright/test';
test.beforeEach(async({page})=>{await page.route('**/storage/v1/object/public/**',r=>r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><rect width="600" height="600" fill="#e9e3da"/></svg>'}));});

test('home groups category and marketplace modes above its banner and listings',async({page},info)=>{
 await page.goto('/');
 const nav=page.getByRole('navigation',{name:'거래 탐색',exact:true});
 await expect(nav.getByRole('link',{name:'매물',exact:true})).toHaveAttribute('aria-current','page');
 await expect(nav.getByRole('link',{name:'카탈로그 베타',exact:true})).toHaveAttribute('href','/catalog');
 const banner=page.getByRole('region',{name:'오시마켓 안내',exact:true});
 await expect(banner).toBeVisible();
 const first=page.getByRole('region',{name:'추천 매물',exact:true}).locator('[data-listing-id]').first();
 expect((await banner.boundingBox())!.y).toBeLessThan((await first.boundingBox())!.y);
 await page.screenshot({path:info.outputPath('home-navigation.png'),fullPage:true,caret:'initial'});
 await page.screenshot({path:info.outputPath('home-viewport.png'),caret:'initial'});
 await nav.getByRole('button',{name:'카테고리',exact:true}).click();
 const categories=page.getByRole('navigation',{name:'카테고리 선택',exact:true});
 await expect(categories.getByRole('link',{name:'인형',exact:true})).toBeVisible();
 await page.keyboard.press('Escape');
 await expect(categories).toHaveCount(0);
 await expect(nav.getByRole('button',{name:'카테고리',exact:true})).toBeFocused();
 await nav.getByRole('button',{name:'카테고리',exact:true}).click();
 await categories.getByRole('link',{name:'피규어',exact:true}).click();
 await expect(page).toHaveURL(/\/browse\?type=figure/);
 await expect(page.getByLabel('굿즈 종류')).toHaveValue('figure');
 await expect(page.getByLabel('장르', {exact:true})).toHaveValue('');
 await page.screenshot({path:info.outputPath('market-category.png'),fullPage:true,caret:'initial'});
});

test('catalog reveals only the selected genres characters and filters without network round trips',async({page,context},info)=>{
 await page.goto('/catalog');await page.waitForLoadState('networkidle');
 await expect(page.getByLabel('캐릭터',{exact:true})).toHaveCount(0);
 await expect(page.getByLabel('장르',{exact:true})).toBeVisible();
 await page.screenshot({path:info.outputPath('catalog-initial.png'),fullPage:true,caret:'initial'});
 await page.screenshot({path:info.outputPath('catalog-viewport.png'),caret:'initial'});
 await page.evaluate(()=>{(window as Window & {marketMarker?:string}).marketMarker='same-document';});
 await context.setOffline(true);
 await page.getByLabel('장르',{exact:true}).selectOption('카탈로그격자');
 await expect(page.getByLabel('캐릭터',{exact:true})).toBeVisible();
 await expect(page.getByLabel('캐릭터',{exact:true}).locator('option')).toHaveText(['전체 캐릭터','우사기','하치와레']);
 await page.getByLabel('캐릭터',{exact:true}).selectOption('우사기');
 await page.getByLabel('굿즈 종류').selectOption('mascot');
 await expect(page.locator('[data-catalog-key]')).toHaveCount(3);
 await page.getByLabel('상품 정렬').selectOption('price-asc');
 await expect(page.locator('[data-catalog-key]').first()).toHaveAttribute('href','/products/grid-2');
 await expect(page).toHaveURL(/f=.*&c=.*&type=mascot&sort=price-asc/);
 await page.goBack();await expect(page.getByLabel('상품 정렬')).toHaveValue('offers');
 expect(await page.evaluate(()=>(window as Window & {marketMarker?:string}).marketMarker)).toBe('same-document');
 await page.getByLabel('장르',{exact:true}).selectOption('카탈로그검증');
 await expect(page.getByLabel('캐릭터',{exact:true})).toHaveValue('');
 await expect(page.getByLabel('캐릭터',{exact:true}).locator('option')).not.toContainText(['우사기']);
 await context.setOffline(false);
 await page.getByLabel('장르',{exact:true}).selectOption('');
 await expect(page.getByLabel('캐릭터',{exact:true})).toHaveCount(0);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.screenshot({path:info.outputPath('catalog-controls.png'),fullPage:true,caret:'initial'});
});

test('catalog filters and sort sit directly above the result grid',async({page})=>{
 await page.goto('/catalog?f=카탈로그격자');
 const toolbar=page.getByTestId('results-toolbar');
 const first=page.locator('[data-catalog-key]').first();
 await expect(first).toBeVisible();
 const bar=await toolbar.boundingBox(),card=await first.boundingBox();
 expect(card!.y-(bar!.y+bar!.height)).toBeLessThanOrEqual(20);
 await expect(page.getByRole('button',{name:'정렬 적용',exact:true})).toHaveCount(0);
 expect(await page.evaluate(()=>[...document.querySelectorAll('[data-discovery-filters] *')].some(e=>e.scrollWidth>e.clientWidth+1 && getComputedStyle(e).overflowX==='auto'))).toBe(false);
});
