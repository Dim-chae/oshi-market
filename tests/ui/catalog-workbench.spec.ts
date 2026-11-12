import {test,expect} from "@playwright/test";
import {login} from "./auth";
const image=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=","base64");

test('product-code search exposes one catalog entry leading to seller comparisons',async({page})=>{
 await page.goto('/catalog?q=TEST-001');
 const catalog=page.getByRole('region',{name:'상품별 시세',exact:true});
 await expect(catalog.locator('a[data-catalog-key]')).toContainText('테스트 인형');
 await expect(catalog.locator('a[data-catalog-key]')).toContainText('9,000원~');
 await catalog.locator('a[data-catalog-key]').click();
 await expect(page).toHaveURL(/\/products\/test-p1$/);
 await expect(page.getByRole('region',{name:'판매자별 매물 비교'})).toBeVisible();
 await page.goto('/search?q=TEST-001');
 await expect(page.locator('a[data-listing-id]')).toHaveCount(3);
 await expect(page.locator('a[data-catalog-key]')).toHaveCount(0);
});

test('product comparison filters conditions, sorts delivered prices and recovers an empty filter',async({page},info)=>{
 await page.route('**/storage/v1/object/public/**',r=>r.fulfill({contentType:'image/png',body:image}));
 await page.goto('/products/test-p1');
 const offers=page.getByRole('region',{name:'판매자별 매물 비교'});
 await expect(page.getByText('TEST-001',{exact:true})).toBeVisible();
 await expect(offers.locator('[data-offer-id]').first()).toHaveAttribute('data-offer-id','offer-a');
 await offers.getByLabel('매물 정렬').selectOption('delivered');
 await expect(offers.locator('[data-offer-id]').first()).toHaveAttribute('data-offer-id','offer-b');
 await expect(offers.locator('[data-offer-id="offer-b"]')).toContainText('합계 10,500원');
 await expect(offers.getByRole('checkbox',{name:'일반택배만'})).toHaveCount(0);
 await expect(offers.locator('[data-offer-id="offer-b"] [data-offer-pricing]')).toContainText('일반택배4,000원');
 await expect(offers.locator('[data-offer-id="offer-b"] [data-offer-pricing]')).toContainText('반값택배500원');
 await offers.getByRole('button',{name:'미개봉',exact:true}).click();
 await expect(offers.locator('[data-offer-id]')).toHaveCount(1);
 await offers.getByRole('button',{name:'개봉 A',exact:true}).click();
 await expect(offers.getByText('조건에 맞는 매물 없음')).toBeVisible();
 await offers.getByRole('button',{name:'조건 초기화'}).click();
 await expect(offers.locator('[data-offer-id]')).toHaveCount(3);
 await page.screenshot({path:info.outputPath('product-comparison.png'),fullPage:true});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('selling from a catalog page preselects the product but still requires seller photographs',async({page})=>{
 await login(page);await page.goto('/products/test-p1');
 await page.getByRole('link',{name:'이 상품 판매',exact:true}).click();
 await expect(page).toHaveURL(/\/sell\?product=test-p1/);
 await expect(page.getByRole('button',{name:'테스트 인형 7명이 찾는 중'})).toBeVisible();
 await page.getByPlaceholder('가격',{exact:true}).fill('10000');
 await expect(page.getByRole('button',{name:'등록 완료',exact:true})).toBeDisabled();
});

test('operator connects explicitly selected matching listings and keeps selection after stale-data failure',async({page},info)=>{
 await login(page);
 const rows=[{id:'00000000-0000-0000-0000-000000001000',title:'확인할 인형',franchise_name:'치이카와',character:null,goods_type:'plush',price:9000,photos:[],nickname:'판매자',version:'version-one'},
 {id:'00000000-0000-0000-0000-000000001001',title:'확인할 인형 두 번째',franchise_name:'치이카와',character:null,goods_type:'plush',price:10000,photos:[],nickname:'판매자',version:'version-two'}];
 let writes=0,linked=false;
 await page.route('**/rest/v1/rpc/catalog_candidates',r=>r.fulfill({json:linked?[]:rows.map(row=>({...row,version:writes?`${row.version}-fresh`:row.version}))}));
 await page.route('**/rest/v1/rpc/link_catalog_listings',r=>{
  writes++;expect(r.request().postDataJSON()).toMatchObject({p_product:'test-p1',p_reason:'상품코드·실물 확인',p_selection:rows.map(row=>({id:row.id,version:writes===1?row.version:`${row.version}-fresh`}))});
  if(writes>1)linked=true;
  return r.fulfill(writes===1?{status:400,json:{message:'listing changed; reload'}}:{json:2});
 });
 await page.goto('/admin');await page.getByRole('button',{name:'카탈로그 관리',exact:true}).click();
 await page.getByLabel('관리할 상품').selectOption('test-p1');
 for(const row of rows)await page.getByRole('checkbox',{name:`${row.title} 선택`,exact:true}).check();
 await page.getByLabel('연결 사유').fill('상품코드·실물 확인');
 const submit=page.getByRole('button',{name:'2개 매물 연결',exact:true});await expect(submit).toBeDisabled();
 await page.getByLabel('실물·크기·버전이 같은 상품임을 확인').check();
 await page.screenshot({path:info.outputPath('catalog-workbench.png'),fullPage:true});
 await submit.click();await expect(page.getByRole('region',{name:'카탈로그 관리',exact:true}).getByRole('alert')).toHaveText('매물 변경 감지 · 다시 조회 후 선택');
 await expect(page.getByLabel('연결 사유')).toHaveValue('상품코드·실물 확인');
 await expect(submit).toBeDisabled();
 await page.getByRole('button',{name:'다시 조회',exact:true}).click();
 for(const row of rows)await page.getByRole('checkbox',{name:`${row.title} 선택`,exact:true}).check();
 await page.getByLabel('실물·크기·버전이 같은 상품임을 확인').check();
 await submit.click();await expect(page.getByText('2개 매물 연결 완료')).toBeVisible();
 await expect(page.getByRole('checkbox',{name:'확인할 인형 선택',exact:true})).toHaveCount(0);
 expect(writes).toBe(2);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('verified starter fills metadata without publishing or importing an external image',async({page},info)=>{
 await login(page);
 await page.route('**/rest/v1/rpc/catalog_candidates',r=>r.fulfill({json:[]}));
 await page.goto('/admin');await page.getByRole('button',{name:'카탈로그 관리',exact:true}).click();
 await page.getByText('확인된 상품 정보 · PUN. 마스코트 5종',{exact:true}).click();
 await page.getByRole('button',{name:'정보 불러오기 · 우사기',exact:true}).click();
 await expect(page.getByLabel('상품코드 (선택)',{exact:true})).toHaveValue('4571609339748');
 await expect(page.getByLabel('원문 상품명 (선택)',{exact:true})).toHaveValue('ちいかわ PUN。マスコット（うさぎ）');
 await expect(page.getByLabel('출처 URL (선택)',{exact:true})).toHaveValue('https://chiikawamarket.jp/products/4571609339748');
 await expect(page.getByRole('button',{name:'검토 목록에 추가',exact:true})).toBeDisabled();
 await page.screenshot({path:info.outputPath('catalog-starter.png'),fullPage:true});
});

test('catalog metadata retry retains fields and reuses the existing representative photo',async({page})=>{
 await login(page);let writes=0,uploads=0;
 await page.route('**/rest/v1/rpc/catalog_candidates',r=>r.fulfill({json:[]}));
 await page.route('**/storage/v1/object/listing-photos/**',r=>{uploads++;return r.fulfill({json:{Key:'unexpected'}});});
 await page.route('**/rest/v1/rpc/save_catalog_product',r=>{
  writes++;expect(r.request().postDataJSON()).toMatchObject({p_id:'test-p1',p_code:'TEST-NEW',p_variant:'M',p_image_confirmed:false});
  expect(r.request().postDataJSON().p_photo).toContain('catalog-ready');
  return r.fulfill(writes===1?{status:409,json:{code:'23505',message:'duplicate'}}:{json:'test-p1'});
 });
 await page.goto('/admin');await page.getByRole('button',{name:'카탈로그 관리',exact:true}).click();
 await page.getByLabel('관리할 상품').selectOption('test-p1');await page.getByRole('button',{name:'상품 정보 수정',exact:true}).click();
 await page.getByLabel('상품코드 (선택)',{exact:true}).fill('TEST-NEW');await page.getByLabel('크기·색상·버전 (선택)',{exact:true}).fill('M');
 await page.getByRole('button',{name:'변경 저장',exact:true}).click();
 await expect(page.getByRole('region',{name:'카탈로그 수정'}).getByRole('alert')).toHaveText('같은 이름·상품코드 존재 · 기존 상품 확인');
 await expect(page.getByLabel('상품코드 (선택)',{exact:true})).toHaveValue('TEST-NEW');
 await page.getByRole('button',{name:'변경 저장',exact:true}).click();await expect(page.getByText('변경 저장 완료')).toBeVisible();
 expect([writes,uploads]).toEqual([2,0]);
});

test('operator search queries older matching candidates instead of only filtering the loaded page',async({page})=>{
 await login(page);let searched=false;
 await page.route('**/rest/v1/rpc/catalog_candidates',r=>{
  const {p_query}=r.request().postDataJSON();if(p_query==='옛 상품')searched=true;
  return r.fulfill({json:p_query==='옛 상품'?[{id:'old-listing',title:'옛 상품',franchise_name:'치이카와',character:null,goods_type:'plush',price:9000,photos:[],nickname:'판매자',version:'old-version'}]:[]});
 });
 await page.goto('/admin');await page.getByRole('button',{name:'카탈로그 관리',exact:true}).click();await page.getByLabel('관리할 상품').selectOption('test-p1');
 await page.getByLabel('매물 검색',{exact:true}).fill('옛 상품');await page.getByRole('region',{name:'카탈로그 관리',exact:true}).getByRole('button',{name:'검색',exact:true}).click();
 await expect(page.getByRole('checkbox',{name:'옛 상품 선택',exact:true})).toBeEnabled();expect(searched).toBe(true);
});
