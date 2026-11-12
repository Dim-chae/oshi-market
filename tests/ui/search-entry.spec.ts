import { test, expect } from '@playwright/test';

test('search entry offers recent searches and genres without duplicating the home feed', async ({page},info) => {
  await page.addInitScript(()=>localStorage.setItem('oshi-searches',JSON.stringify(['테스트 인형'])));
  await page.goto('/search');
  await expect(page.getByRole('heading',{name:'최근 검색',exact:true})).toBeVisible();
  const genres=page.getByRole('navigation',{name:'장르 탐색',exact:true});
  await expect(genres.getByRole('link',{name:'치이카와',exact:true})).toHaveAttribute('href',`/browse?f=${encodeURIComponent('치이카와')}`);
  await expect(page.locator('[data-listing-id]')).toHaveCount(0);
  await expect(page.getByRole('navigation',{name:'매물 정렬'})).toHaveCount(0);
  await expect(page.getByText('검색 결과 없음',{exact:true})).toHaveCount(0);
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
  await page.screenshot({path:info.outputPath('search-entry.png'),fullPage:true});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.getByRole('link',{name:'테스트 인형',exact:true}).click();
  await expect(page.locator('[data-listing-id]').first()).toBeVisible();
  await expect(page.getByRole('navigation',{name:'매물 정렬'})).toBeVisible();
  await page.goBack(); await genres.getByRole('link',{name:'치이카와',exact:true}).click();
  await expect(page).toHaveURL(/\/browse\?f=/);
  await expect(page.getByRole('heading',{name:'치이카와',exact:true})).toBeVisible();
});

test('empty, whitespace and sort-only entry never reads marketplace listings', async ({page}) => {
  await page.request.post('http://127.0.0.1:45433/fixture/fail-next-marketplace');
  for(const path of ['/search?sort=price-asc','/search?q=%20%20']) {
    await page.goto(path);
    await expect(page.getByRole('heading',{name:'장르',exact:true})).toBeVisible();
    await expect(page.getByRole('heading',{name:'최근 검색',exact:true})).toHaveCount(0);
    await expect(page.locator('[data-listing-id]')).toHaveCount(0);
    await expect(page.getByRole('navigation',{name:'매물 정렬'})).toHaveCount(0);
  }
  await page.goto('/search?q=매물');
  await expect(page.getByRole('alert').filter({hasText:'검색 조회 실패'})).toBeVisible();
  await page.getByRole('button',{name:'다시 조회',exact:true}).click();
  await expect(page.locator('[data-listing-id]').first()).toBeVisible();
});
