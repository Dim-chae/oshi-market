import {test,expect} from '@playwright/test';
import {login} from './auth';
const id='00000000-0000-0000-0000-000000000246';
const sdk=`window.TossPayments=(key)=>({payment:()=>({requestPayment:async(input)=>{window.__payment=input;}})});`;
test('payment session opens test SDK with server amount and survives provider approval recovery',async({page},info)=>{
 await login(page);let state='ready';const calls:Record<string,unknown>[]=[];
 await page.route('**/v2/standard',r=>r.fulfill({contentType:'text/javascript',body:sdk}));
 await page.route('**/api/payments',async r=>{
  const body=r.request().postDataJSON();calls.push(body);
  if(body.action==='confirm')state='confirmed';
  await r.fulfill({json:{id,state,amount:14214,clientKey:'test_ck_fixture',expiresAt:'2026-12-01T00:00:00Z'}});
 });
 await page.goto(`/checkout/payment?session=${id}`);
 await page.getByRole('button',{name:'테스트 결제창 열기'}).click();
 const input=await page.evaluate(()=> (window as unknown as {__payment:unknown}).__payment);
 expect(input).toMatchObject({amount:{currency:'KRW',value:14214},orderId:id,method:'CARD'});
 await page.goto(`/checkout/payment?session=${id}&paymentKey=pg-key&amount=14214`);
 await expect(page.getByText(/결제 승인 완료/)).toBeVisible();
 expect(calls.at(-1)).toMatchObject({action:'confirm',id,paymentKey:'pg-key',amount:14214});
 await expect(page).toHaveURL(`/checkout/payment?session=${id}`);
 await page.screenshot({path:info.outputPath('test-payment-approved.png'),fullPage:true});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
test('uncertain payment retains retry, and cancellation only displays completion after server confirmation',async({page},info)=>{
 await login(page);let attempts=0;
 await page.route('**/api/payments',async r=>{
  const body=r.request().postDataJSON();attempts++;
  if(attempts===1)return r.fulfill({status:409,json:{error:'결제 상태 확인 필요 · 다시 시도'}});
  return r.fulfill({json:{id,state:body.action==='cancel'?'cancelled':'confirming',amount:14214,clientKey:'test_ck_fixture'}});
 });
 await page.goto(`/checkout/payment?session=${id}`);
 await expect(page.getByRole('alert').filter({hasText:'결제 상태 확인 필요'})).toBeVisible();
 await page.getByRole('button',{name:'결제 상태 다시 확인'}).click();
 await expect(page.getByText(/승인 확인 중/)).toBeVisible();
 await expect(page.getByRole('button',{name:'테스트 결제창 열기'})).toHaveCount(0);
 await page.getByRole('button',{name:'테스트 결제 취소',exact:true}).click();
 await expect(page.getByText(/결제 취소 완료/)).toBeVisible();
 await page.screenshot({path:info.outputPath('test-payment-cancelled.png'),fullPage:true});
});
test('new checkout uses direct orders even when the old PG flag is enabled',async({page})=>{
 await login(page);const calls:Record<string,unknown>[]=[];let legacy=0;let direct:Record<string,unknown>|undefined;
 await page.addInitScript(()=>{
  localStorage.setItem('oshi-cart',JSON.stringify(['payment-listing']));
  localStorage.setItem('oshi-ship',JSON.stringify({'payment-seller':'half'}));
 });
 await page.route('**/rest/v1/listings?*',r=>r.fulfill({json:[{
  id:'payment-listing',title:'테스트 결제 상품',seller_id:'payment-seller',price:10000,status:'active',quantity:1,
  body_grade:'A',box_grade:'A',goods_type:'plush',sealed:true,photos:[],ship_methods:['half'],ship_fees:{},
  sellers:{id:'payment-seller',nickname:'테스트 판매자',store_chains:['gs'],ship_fees:{normal:3800,half:2000}},
 }]}));
 await page.route('**/rest/v1/rpc/place_order',r=>{legacy++;return r.fulfill({json:'legacy-order'});});
 await page.route('**/v2/standard',r=>r.fulfill({contentType:'text/javascript',body:sdk}));
 await page.route('**/api/payments',r=>{
  calls.push(r.request().postDataJSON());return r.fulfill({json:{id,state:'ready',amount:12360,clientKey:'test_ck_fixture'}});
 });
 await page.route('**/rest/v1/rpc/place_cart_order',r=>{direct=r.request().postDataJSON();return r.fulfill({json:['direct-order']});});
 await page.goto('/checkout');
 await page.getByLabel('받는 사람',{exact:true}).fill('홍길동');
 await page.getByLabel('연락처',{exact:true}).fill('01012345678');
 await page.getByLabel('받을 점포',{exact:true}).fill('테스트역점');
 await expect(page.getByRole('button',{name:/안전결제/})).toHaveCount(0);
 await expect(page.getByText('안전결제 수수료',{exact:true})).toHaveCount(0);
 await expect(page.getByText('오시마켓은 거래 당사자가 아니며, 직접 계좌이체 거래는 안전거래 보호가 없어요',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:/12,000원 주문하기/}).click();
 await expect(page).toHaveURL('/checkout/done');
 expect(legacy).toBe(0);
 expect(calls).toHaveLength(0);
 expect(direct).toMatchObject({p_payment_method:'direct',p_groups:[{p_listing_ids:['payment-listing'],p_name:'홍길동',p_phone:'01012345678'}]});
 expect(direct).not.toHaveProperty('amount');
});
for(const terminal of ['confirmed','cancelled']){
 test(`terminal ${terminal} cleans only its checkout request and confirmed cart items`,async({page})=>{
  await login(page);
  await page.addInitScript(({id})=>{
   localStorage.setItem('oshi-cart',JSON.stringify(['paid-item','later-item']));
   sessionStorage.setItem('oshi-payment-session',id);
   sessionStorage.setItem('oshi-cart-order-request',JSON.stringify({id:'00000000-0000-0000-0000-000000000001',fingerprint:JSON.stringify(['00000000-0000-0000-0000-000000000001',{payment:'safe',pg:true,groups:[{p_seller_id:'seller',p_listing_ids:['paid-item']}]}])}));
  },{id});
  await page.route('**/api/payments',r=>r.fulfill({json:{id,state:terminal,amount:12360,clientKey:'test_ck_fixture'}}));
  await page.goto(`/checkout/payment?session=${id}`);
  await expect.poll(()=>page.evaluate(()=>sessionStorage.getItem('oshi-cart-order-request'))).toBeNull();
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('oshi-cart')!))).toEqual(terminal==='confirmed'?['later-item']:['paid-item','later-item']);
 });
}
