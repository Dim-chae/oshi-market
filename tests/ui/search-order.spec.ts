import {test,expect} from '@playwright/test';

test('search orders prices, keeps query and selected order in URL, and restores with history',async({page},info)=>{
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
 await page.goto('/search?q=매물');
 const results=page.getByRole('heading',{name:/^매물/}).locator('..');
 const cards=results.locator('a[href^="/listings/"]');
 const ordering=page.getByRole('navigation',{name:'매물 정렬'});
 await expect(cards.first()).toHaveAttribute('href','/listings/home-new');
 await expect(page.getByText('최근 매물 300건에서 검색 · 최대 120건 표시')).toHaveCount(0);
 await expect(page.getByText('가격은 배송비 제외')).toHaveCount(0);
 const input=page.getByRole('search',{name:'매물 검색',exact:true}).getByRole('searchbox');
 await input.fill('미제출 정렬 입력');
 await ordering.getByRole('link',{name:'낮은 가격순',exact:true}).click();
 await expect(cards.first()).toHaveAttribute('href','/listings/home-interest');
 await expect(input).toHaveValue('매물');
 expect(new URL(page.url()).searchParams.get('q')).toBe('매물');
 expect(new URL(page.url()).searchParams.get('sort')).toBe('price-asc');
 await expect(ordering.getByRole('link',{name:'낮은 가격순',exact:true})).toHaveAttribute('aria-current','true');
 await page.reload();await expect(cards.first()).toHaveAttribute('href','/listings/home-interest');
 await page.screenshot({path:info.outputPath('search-price-order.png'),fullPage:true,caret:'initial'});
 await ordering.getByRole('link',{name:'높은 가격순',exact:true}).click();
 await expect.poll(()=>cards.evaluateAll(nodes=>nodes.map(node=>node.getAttribute('href')))).toEqual(['/listings/home-new','/listings/home-wish','/listings/home-interest']);
 await page.goBack();
 await expect(ordering.getByRole('link',{name:'낮은 가격순',exact:true})).toHaveAttribute('aria-current','true');
 await expect(cards.first()).toHaveAttribute('href','/listings/home-interest');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 expect(errors).toEqual([]);
});

test('unsupported and repeated sort parameters fall back safely and empty results remain usable',async({page})=>{
 await page.goto('/search?q=매물&sort=unknown');
 await expect(page.getByRole('navigation',{name:'매물 정렬'}).getByRole('link',{name:'최신순',exact:true})).toHaveAttribute('aria-current','true');
 await page.goto('/search?q=a&q=b&sort=price-asc&sort=price-desc');
 await expect(page.getByText('최근 등록 20건 내 정렬')).toHaveCount(0);
 await expect(page.getByText('가격은 배송비 제외')).toHaveCount(0);
 await expect(page.getByRole('navigation',{name:'매물 정렬'}).getByRole('link',{name:'최신순',exact:true})).toHaveAttribute('aria-current','true');
 await page.goto('/search?q=찾지못하는조건&sort=price-asc');
 await expect(page.getByText('검색 결과 없음',{exact:true})).toBeVisible();
 await expect(page.getByRole('navigation',{name:'매물 정렬'}).getByRole('link',{name:'낮은 가격순',exact:true})).toHaveAttribute('aria-current','true');
});


test('search retrieves an older match outside the recent feed',async({page})=>{
 await page.goto('/search?q=오래된 단독 매물&sort=price-asc');
 await expect(page.locator('a[href="/listings/older-match"]')).toBeVisible();
 await expect(page.locator('a[href="/listings/older-match"]')).toContainText('1,000원');
 await expect(page.getByText('검색 결과 없음',{exact:true})).toHaveCount(0);
});

test('failed server search exposes retry and fetches fresh results instead of claiming no matches',async({page},info)=>{
 await page.goto(`/search?q=${encodeURIComponent(`오류복구-${info.project.name}`)}`);
 await expect(page.getByRole('alert').filter({hasText:'검색 조회 실패'})).toBeVisible();
 await expect(page.getByText('검색 결과 없음',{exact:true})).toHaveCount(0);
 await page.screenshot({path:info.outputPath('search-retry.png'),fullPage:true,caret:'initial'});
 await page.getByRole('button',{name:'다시 조회',exact:true}).click();
 await expect(page.locator('a[href="/listings/home-new"]')).toBeVisible();
});
