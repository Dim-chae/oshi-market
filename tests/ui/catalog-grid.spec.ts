import {test,expect} from '@playwright/test';

test('genre catalog uses image grids with prices and preserves filters across ordering and history',async({page},info)=>{
 await page.goto('/catalog?f=카탈로그격자');
 const catalog=page.getByRole('region',{name:'상품별 시세',exact:true});
 await expect(catalog.getByRole('link')).toHaveCount(5);
 await expect(catalog.getByRole('link').first()).toContainText('50,000원~');
 await expect(catalog.getByRole('link').first().locator('img')).toHaveCSS('object-fit','contain');
 await page.getByLabel('캐릭터',{exact:true}).selectOption('우사기');
 await expect(page.getByLabel('캐릭터',{exact:true})).toHaveValue('우사기');
 const kinds=page.getByLabel('굿즈 종류');
 await kinds.selectOption('mascot');
 await expect(catalog.getByRole('link')).toHaveCount(3);
 await page.getByLabel('상품 정렬').selectOption('price-asc');
 await expect(page).toHaveURL(/c=.*&type=mascot&sort=price-asc/);
 await expect(catalog.getByRole('link').first()).toHaveAttribute('href','/products/grid-2');
 await page.reload();await expect(page.getByLabel('상품 정렬')).toHaveValue('price-asc');
 await kinds.selectOption('figure');
 await expect(catalog.getByRole('link')).toHaveCount(1);
 await page.goBack();await expect(catalog.getByRole('link')).toHaveCount(3);
 await page.screenshot({path:info.outputPath('catalog-grid.png'),fullPage:true});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await catalog.getByRole('link').first().click();await expect(page).toHaveURL(/\/products\/grid-2/);await expect(page.getByRole('heading',{name:'화면 검사 상품 3',exact:true})).toBeVisible();
});

test('empty goods filter recovers all products and invalid parameters fall back to the full catalog',async({page})=>{
 await page.goto('/catalog?f=카탈로그격자&type=badge');
 await expect(page.getByText('조건에 맞는 상품 없음')).toBeVisible();
 await page.getByRole('button',{name:'전체 상품 보기',exact:true}).click();
 await expect(page.getByRole('region',{name:'상품별 시세',exact:true}).getByRole('link')).toHaveCount(5);
 await page.goto('/catalog?f=카탈로그격자&type=oops&sort=price-asc&sort=price-desc');
 await expect(page.getByLabel('상품 정렬')).toHaveValue('offers');
 await expect(page.getByLabel('굿즈 종류')).toHaveValue('');
});
