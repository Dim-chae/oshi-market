import { test, expect } from '@playwright/test';
const image='<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><rect width="600" height="600" fill="#ececec"/></svg>';
test.beforeEach(async ({page}) => {
  await page.route('**/storage/v1/object/public/**', route=>route.fulfill({contentType:'image/svg+xml',body:image}));
});

test('home, search and genre show a product once and open its offers rather than an individual listing', async ({page}, info) => {
  await page.goto('/');
  const recent = page.getByRole('region',{name:'최근 매물 등록 상품',exact:true});
  await expect(recent.locator('a[href="/products/test-p1"]')).toHaveCount(1);
  await expect(recent.locator('a[href="/products/test-p1"]')).toContainText('9,000원~');
  await expect(recent.locator('a[href^="/listings/"]')).toHaveCount(0);
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
  await page.screenshot({path:info.outputPath('item-home.png'),fullPage:true});
  await page.goto('/search?q=테스트 인형');
  const items=page.locator('a[data-catalog-key]');
  await expect(items).toHaveCount(2);
  await expect(page.locator('a[href="/products/test-p2"]')).toContainText('8,000원~');
  await expect(page.locator('a[href^="/listings/"]')).toHaveCount(0);
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
  await page.screenshot({path:info.outputPath('item-search.png'),fullPage:true});
  await page.locator('a[href="/products/test-p1"]').click();
  await expect(page.getByRole('heading',{name:'테스트 인형',exact:true})).toBeVisible();
  await expect(page.locator('[data-offer-id]')).toHaveCount(3);
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
  await page.screenshot({path:info.outputPath('item-offers.png'),fullPage:true});
  await page.goto('/browse?f=카탈로그검증');
  await expect(page.locator('a[href="/products/test-p1"]')).toHaveCount(1);
  await expect(page.locator('a[href="/products/test-p2"]')).toHaveCount(1);
  await expect(page.locator('a[data-catalog-key^="group:"]').filter({hasText:'같은 이름 자유 매물'})).toHaveCount(1);
  await expect(page.locator('a[data-catalog-key^="group:"]').filter({hasText:'같은 이름 자유 매물'})).toContainText('6,000원~');
  await expect(page.getByRole('heading',{name:'카탈로그검증',exact:true})).toBeVisible();
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
  await page.screenshot({path:info.outputPath('item-browse.png'),fullPage:true});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('free item comparison retains the complete identity and lists offers in price order', async ({page}, info) => {
  await page.goto('/search?q=같은 이름 자유');
  const item=page.locator('a[data-catalog-key]');
  await expect(item).toHaveCount(1); await expect(item).toContainText('6,000원~');
  await item.click();
  await expect(page).toHaveURL(/\/group\?/);
  const url=new URL(page.url());
  expect(url.searchParams.get('f')).toBe('카탈로그검증'); expect(url.searchParams.get('type')).toBe('plush'); expect(url.searchParams.get('c')).toBe('');
  await expect(page.locator('[data-offer-id]')).toHaveCount(2);
  await expect(page.locator('[data-offer-id]').first()).toHaveAttribute('data-offer-id','free-2');
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
  await page.screenshot({path:info.outputPath('item-free-offers.png'),fullPage:true});
  await page.getByRole('button',{name:'개봉 C',exact:true}).click();
  await expect(page.getByText('조건에 맞는 매물 없음')).toBeVisible();
  await page.getByRole('button',{name:'조건 초기화',exact:true}).click();
  await expect(page.locator('[data-offer-id]')).toHaveCount(2);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});


test('matching titles in different characters stay separate and legacy group URLs require a choice', async ({page}) => {
  await page.goto('/search?q=분류 비교 품목');
  await expect(page.locator('a[data-catalog-key]')).toHaveCount(2);
  await expect(page.locator('a[data-catalog-key]').first()).toHaveAttribute('href', /c=.*A/);
  await expect(page.locator('a[data-catalog-key]').nth(1)).toHaveAttribute('href', /c=.*B/);
  await page.locator('a[data-catalog-key]').first().click();
  await expect(page.locator('[data-offer-id]')).toHaveCount(1);
  expect(new URL(page.url()).searchParams.get('c')).toBeTruthy();
  await page.goto('/group?f=카탈로그검증&t=분류 비교 품목');
  const choice=page.getByRole('region',{name:'품목 선택',exact:true});
  await expect(choice.getByRole('link')).toHaveCount(2);
  await expect(page.locator('[data-offer-id]')).toHaveCount(0);
  await choice.getByRole('link',{name:'캐릭터 B · 인형',exact:true}).click();
  await expect(page.locator('[data-offer-id]')).toHaveCount(1);
  await expect(page.locator('[data-offer-id]')).toHaveAttribute('data-offer-id','identity-1');
});


test('character-filtered genres retain sets containing the selected character', async ({page},info) => {
  await page.goto('/browse?f=카탈로그격자&c=하치와레');
  const sets=page.getByRole('region',{name:'세트·일괄',exact:true});
  await expect(sets.locator('a[data-catalog-key]')).toHaveCount(1);
  await expect(sets.locator('a[data-catalog-key]')).toContainText('세트 비교 품목');
  await expect(page.getByRole('region',{name:'상품별 시세',exact:true}).locator('a[data-catalog-key]')).toHaveCount(1);
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
  await page.screenshot({path:info.outputPath('item-character-sets.png'),fullPage:true});
});


test('set-only search results do not claim that no results exist', async ({page}) => {
  await page.goto('/search?q=세트 비교 품목');
  await expect(page.getByRole('region',{name:'세트·일괄',exact:true}).locator('a[data-catalog-key]')).toHaveCount(1);
  await expect(page.getByText('검색 결과 없음',{exact:true})).toHaveCount(0);
});
