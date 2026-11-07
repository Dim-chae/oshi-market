import {test,expect,type Page} from '@playwright/test';
import {login} from './auth';
const listing=(id:string,seller=id)=>({id,title:`매물 ${id}`,seller_id:seller,product_id:null,price:10000,status:'active',quantity:2,body_grade:'A',box_grade:'A',goods_type:'plush',sealed:true,photos:[],ship_methods:['half'],ship_fees:{},sellers:{id:seller,nickname:`판매자 ${seller}`,store_chains:['gs'],ship_fees:{half:2000,normal:3800}}});
async function seed(page:Page,ids=['one']){
 await login(page);await page.addInitScript(ids=>{
  localStorage.setItem('oshi-cart',JSON.stringify(ids));
  localStorage.setItem('oshi-ship',JSON.stringify(Object.fromEntries(ids.map(id=>[id,'half']))));
 },ids);
}
async function fill(page:Page){
 await page.getByLabel('받는 사람',{exact:true}).fill('테스트 구매자');
 await page.getByLabel('연락처',{exact:true}).fill('01012345678');
 for(const input of await page.getByLabel('받을 점포',{exact:true}).all())await input.fill('테스트역점');
}
test('cart lookup failure keeps storage and recovers without a false empty state',async({page},info)=>{
 await seed(page);let calls=0;
 await page.route('**/rest/v1/listings?*',r=>{calls++;return calls===1?r.fulfill({status:400,json:{message:'read failed'}}):r.fulfill({json:[listing('one')]});});
 await page.goto('/cart');
 await expect(page.getByRole('alert').filter({hasText:'장바구니 조회 실패'})).toHaveText('장바구니 조회 실패');
 await expect(page.getByRole('link',{name:'결제하기',exact:true})).toHaveCount(0);
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('oshi-cart')!))).toEqual(['one']);
 await page.screenshot({path:info.outputPath('cart-retry.png'),fullPage:true});
 await page.getByRole('button',{name:'다시 조회',exact:true}).click();
 await expect(page.getByText('매물 one',{exact:true})).toBeVisible();
 await expect(page.getByRole('link',{name:'결제하기',exact:true})).toBeVisible();
});
test('removing a cart line hides stale totals until the new lookup finishes',async({page})=>{
 await seed(page,['one','two']);let release:()=>void=()=>{};
 const wait=new Promise<void>(resolve=>release=resolve);
 await page.route('**/rest/v1/listings?*',async r=>{
  const ids=new URL(r.request().url()).searchParams.get('id')??'';
  if(!ids.includes('one')){await wait;return r.fulfill({json:[listing('two')]});}
  return r.fulfill({json:[listing('one'),listing('two')]});
 });
 await page.goto('/cart');await expect(page.getByText('매물 one',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'빼기',exact:true}).first().click();
 await expect(page.getByText('매물 one',{exact:true})).toHaveCount(0);
 await expect(page.getByRole('link',{name:'결제하기',exact:true})).toHaveCount(0);
 release();await expect(page.getByText('매물 two',{exact:true})).toBeVisible();
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('oshi-cart')!))).toEqual(['two']);
});
test('sold cart entries are removable and never shown as available checkout items',async({page})=>{
 await seed(page);await page.route('**/rest/v1/listings?*',r=>r.fulfill({json:[]}));
 await page.goto('/cart');await expect(page.getByText('판매가 끝난 매물 1개')).toBeVisible();
 await page.getByRole('button',{name:'판매 종료 매물 삭제'}).click();
 await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('oshi-cart')!))).toEqual([]);
 await page.goto('/checkout');await expect(page.getByText('주문 가능한 매물 없음',{exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:/주문하기 \(테스트\)|결제하기 \(테스트\)/})).toHaveCount(0);
});
test('corrupt browser cart and pickup shapes do not crash checkout',async({page})=>{
 await login(page);await page.addInitScript(()=>{
  localStorage.setItem('oshi-cart','null');localStorage.setItem('oshi-ship','[]');localStorage.setItem('oshi-pickup','null');
 });
 await page.goto('/checkout');await expect(page.getByText('주문 가능한 매물 없음',{exact:true})).toBeVisible();
});
test('checkout loading failure is retryable and never submits an empty or stale cart',async({page})=>{
 await seed(page);let failed=true,orders=0;
 await page.route('**/rest/v1/listings?*',r=>failed?r.fulfill({status:400,json:{message:'read failed'}}):r.fulfill({json:[listing('one')]}));
 await page.route('**/rest/v1/rpc/place_cart_order',r=>{orders++;return r.fulfill({json:['order']});});
 await page.goto('/checkout');await expect(page.getByRole('alert').filter({hasText:'장바구니 조회 실패'})).toHaveText('장바구니 조회 실패');
 await expect(page.getByLabel('받는 사람',{exact:true})).toHaveCount(0);expect(orders).toBe(0);
 failed=false;await page.getByRole('button',{name:'다시 조회'}).click();await expect(page.getByLabel('받는 사람',{exact:true})).toBeVisible();
});
test('two sellers submit as one request; a lost response recovers after reload without active stock',async({page},info)=>{
 test.skip(process.env.NEXT_PUBLIC_TEST_PAYMENTS_ENABLED==='true','legacy simulation flow');
 await seed(page,['one','two']);let reserved=false,legacy=0;
 const requests:Record<string,unknown>[]=[];
 await page.route('**/rest/v1/listings?*',r=>r.fulfill({json:reserved?[]:[listing('one'),listing('two')]}));
 await page.route('**/rest/v1/rpc/place_order',r=>{legacy++;return r.fulfill({json:'old-order'});});
 await page.route('**/rest/v1/rpc/place_cart_order',r=>{
  requests.push(r.request().postDataJSON());reserved=true;
  return requests.length===1?r.fulfill({status:400,json:{code:'FETCH_ERROR',message:'response lost'}}):r.fulfill({json:['order-one','order-two']});
 });
 await page.goto('/checkout');await fill(page);
 await page.getByRole('button',{name:/결제하기 \(테스트\)/}).click();
 await expect(page.getByRole('button',{name:'같은 주문 다시 확인'})).toBeVisible();
 await expect(page.getByLabel('받는 사람',{exact:true})).toHaveCount(0);
 await page.reload();await expect(page.getByRole('button',{name:'같은 주문 다시 확인'})).toBeVisible();
 await page.screenshot({path:info.outputPath('checkout-response-recovery.png'),fullPage:true});
 await page.getByRole('button',{name:'같은 주문 다시 확인'}).click();
 await expect(page).toHaveURL(/checkout\/done/);
 expect(requests).toHaveLength(2);expect(requests[0]).toEqual(requests[1]);
 expect(requests[0].p_groups).toHaveLength(2);expect(legacy).toBe(0);
 expect(await page.evaluate(()=>localStorage.getItem('oshi-cart'))).toBe('[]');
 expect(await page.evaluate(()=>sessionStorage.getItem('oshi-cart-order-request'))).toBeNull();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
