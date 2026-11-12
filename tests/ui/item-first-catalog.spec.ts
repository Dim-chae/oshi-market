import { test, expect } from '@playwright/test';
const image='<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><rect width="600" height="600" fill="#ececec"/></svg>';
test.beforeEach(async ({page}) => {
  await page.route('**/storage/v1/object/public/**', route=>route.fulfill({contentType:'image/svg+xml',body:image}));
});

test('marketplace shows individual offers while catalog beta compares products', async ({page}, info) => {
  await page.goto('/');
  const recent = page.getByRole('region',{name:'최근 등록 매물',exact:true});
  for (const id of ['ready-1','ready-2','ready-3']) await expect(recent.locator(`[data-listing-id="${id}"]`)).toHaveCount(1);
  await expect(page.getByRole('link',{name:'카탈로그 베타',exact:true})).toHaveAttribute('href','/catalog');
  await expect(page.locator('a[data-catalog-key]')).toHaveCount(0);
  await page.screenshot({path:info.outputPath('listing-home.png'),fullPage:true});
  await page.goto('/search?q=테스트 인형');
  await expect(page.locator('a[data-listing-id]')).toHaveCount(4);
  await expect(page.locator('[data-listing-id="ready-1"]')).toContainText('12,000원');
  await expect(page.locator('[data-listing-id="ready-1"] img')).toHaveCount(0);
  await page.goto('/browse?f=카탈로그검증');
  await expect(page.locator('[data-listing-id="free-1"]')).toBeVisible();
  await expect(page.locator('[data-listing-id="free-2"]')).toBeVisible();
  await page.screenshot({path:info.outputPath('listing-browse.png'),fullPage:true});
  await page.goto('/catalog?q=테스트 인형');
  await expect(page.locator('a[data-catalog-key]')).toHaveCount(2);
  await expect(page.locator('a[href="/products/test-p1"]')).toContainText('9,000원~');
  await expect(page.locator('a[data-listing-id]')).toHaveCount(0);
  await page.screenshot({path:info.outputPath('catalog-beta.png'),fullPage:true});
  await page.locator('a[href="/products/test-p1"]').click();
  await expect(page.locator('[data-offer-id]')).toHaveCount(3);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('free item comparison retains the complete identity and lists offers in price order', async ({page}, info) => {
  await page.goto('/search?q=같은 이름 자유');
  await expect(page.locator('a[data-listing-id]')).toHaveCount(2);
  await page.goto('/group?f=카탈로그검증&t=같은 이름 자유 매물&c=&type=plush');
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
  await expect(page.locator('a[data-listing-id]')).toHaveCount(2);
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
  await expect(sets.locator('a[data-listing-id]')).toHaveCount(1);
  await expect(sets.locator('a[data-listing-id]')).toContainText('세트 비교 품목');
  await expect(page.getByRole('region',{name:'판매 중 매물',exact:true}).locator('a[data-listing-id]')).toHaveCount(1);
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
  await page.screenshot({path:info.outputPath('item-character-sets.png'),fullPage:true});
});


test('set-only search results do not claim that no results exist', async ({page}) => {
  await page.goto('/search?q=세트 비교 품목');
  await expect(page.getByRole('region',{name:'세트·일괄',exact:true}).locator('a[data-listing-id]')).toHaveCount(1);
  await expect(page.getByText('검색 결과 없음',{exact:true})).toHaveCount(0);
});

 test('catalog failure does not block normal marketplace search', async ({page}) => {
  await page.request.post('http://127.0.0.1:45433/fixture/fail-next-catalog');
  await page.goto('/search?q=같은 이름 자유');
  await expect(page.locator('a[data-listing-id]')).toHaveCount(2);
  await page.goto('/catalog');
  await expect(page.getByRole('alert').filter({hasText:'카탈로그 조회 실패'})).toHaveText('카탈로그 조회 실패');
  await page.getByRole('button',{name:'다시 조회',exact:true}).click();
  await expect(page.locator('a[data-catalog-key]')).not.toHaveCount(0);
});

test('ordinary genre filters work for uncatalogued listings and retain price ordering', async ({page}) => {
  await page.goto('/browse?f=카탈로그검증&c=캐릭터 A&type=plush&sort=price-asc');
  await expect(page.locator('a[data-listing-id]')).toHaveCount(1);
  await expect(page.locator('a[data-listing-id]')).toHaveAttribute('href','/listings/identity-0');
  await page.getByRole('navigation',{name:'캐릭터',exact:true}).getByRole('link',{name:'전체 캐릭터',exact:true}).click();
  await expect.poll(() => new URL(page.url()).searchParams.get('c')).toBeNull();
  await expect(page.locator('a[data-listing-id]')).toHaveCount(8);
  await expect(page.getByLabel('매물 정렬')).toHaveValue('price-asc');
  await expect(page.getByRole('navigation',{name:'굿즈 종류'}).getByRole('link',{name:'인형',exact:true})).toHaveAttribute('aria-current','page');
  const cards=page.locator('a[data-listing-id]');
  await expect(cards.first()).toHaveAttribute('data-listing-id','identity-0');
  await page.getByLabel('매물 정렬').selectOption('price-desc');
  await page.getByRole('button',{name:'정렬 적용',exact:true}).click();
  await expect(page).toHaveURL(/sort=price-desc/);
  await expect(cards.first()).toHaveAttribute('data-listing-id','ready-1');
  await page.reload();await expect(page.getByLabel('매물 정렬')).toHaveValue('price-desc');
  await page.goBack();await expect(page.getByLabel('매물 정렬')).toHaveValue('price-asc');
});
