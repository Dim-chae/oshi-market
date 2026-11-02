import {test,expect,type Page} from '@playwright/test';
import {login} from './auth';
const id='00000000-0000-0000-0000-000000000100';
const user='00000000-0000-0000-0000-000000000001';
async function open(page:Page,seller=false,status='claimed',pending=true){
 await login(page);
 const order={id,buyer_id:seller?'other-buyer':user,seller_id:'seller',status,payment_method:'safe',
  test_payment_session_id:'00000000-0000-0000-0000-000000000200',pg_refund_pending:pending,pg_refunded:0,
  direct_payment_status:null,ship_method:'normal',ship_change_fee:null,items_total:10000,discount:0,shipping_fee:3800,buyer_fee:414,total:14214,
  recipient_name:'테스트 구매자',recipient_phone:'01012345678',recipient_address:'서울 중구 세종대로 110',
  created_at:'2026-11-02T00:00:00Z',accept_by:'2027-01-01T00:00:00Z',
  order_items:[{listing_id:'test-listing',title:'환불 테스트 상품',price:10000}],sellers:{nickname:'테스트 판매자',user_id:seller?user:'other-seller'}};
 await page.route('**/rest/v1/orders?*',r=>r.fulfill({json:order}));
 await page.route('**/rest/v1/claims?*',r=>r.fulfill({json:null}));
 await page.goto(`/orders/${id}`);await expect(page.getByText('환불 테스트 상품')).toBeVisible();
 return order;
}
test('pending PG refund preserves state, hides conflicting actions and recovers after failed provider lookup',async({page},info)=>{
 const order=await open(page);let attempts=0;
 await page.route('**/api/payments/refunds',r=>{
  attempts++;expect(r.request().postDataJSON()).toEqual({orderId:id});
  if(attempts===1)return r.fulfill({status:409,json:{error:'환불 확인 중'}});
  order.status='cancelled';order.pg_refund_pending=false;order.pg_refunded=14214;
  return r.fulfill({json:{ok:true}});
 });
 await expect(page.getByRole('status').filter({hasText:'환불 확인 중'})).toBeVisible();
 await expect(page.getByRole('button',{name:'클레임 접수',exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'환불 상태 다시 확인'}).click();
 await expect(page.getByRole('status').filter({hasText:'환불 확인 중'})).toBeVisible();
 await page.screenshot({path:info.outputPath('pg-refund-pending.png'),fullPage:true});
 await page.getByRole('button',{name:'환불 상태 다시 확인'}).click();
 await expect(page.getByRole('status').filter({hasText:'환불 확인 중'})).toHaveCount(0);
 await expect(page.getByRole('heading',{name:'구매자가 취소 (환불)',exact:true})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
test('seller decline queues PG refund and hides accept while pending',async({page})=>{
 const order=await open(page,true,'paid',false);
 await page.route('**/rest/v1/rpc/respond_order',r=>{
  expect(r.request().postDataJSON()).toEqual({p_order_id:id,p_accept:false});order.pg_refund_pending=true;
  return r.fulfill({json:null});
 });
 await page.route('**/api/payments/refunds',r=>r.fulfill({status:409,json:{error:'확인 중'}}));
 await page.getByRole('button',{name:'재고 없음',exact:true}).click();
 await page.getByRole('button',{name:'확인',exact:true}).click();
 await expect(page.getByRole('status').filter({hasText:'환불 확인 중'})).toBeVisible();
 await expect(page.getByRole('button',{name:'수락',exact:true})).toHaveCount(0);
});
test('buyer cancels one order through the authenticated queue instead of the complete cart',async({page})=>{
 const order=await open(page,false,'paid',false);let calls=0;
 await page.route('**/rest/v1/rpc/request_pg_refund',r=>{
  calls++;expect(r.request().postDataJSON()).toEqual({p_order_id:id,p_kind:'buyer_cancel'});
  order.pg_refund_pending=true;return r.fulfill({json:'refund-id'});
 });
 await page.route('**/api/payments/refunds',r=>r.fulfill({status:409,json:{error:'확인 중'}}));
 await page.getByRole('button',{name:'이 주문 취소 (테스트)',exact:true}).click();
 await expect(page.getByRole('status').filter({hasText:'환불 확인 중'})).toBeVisible();
 expect(calls).toBe(1);
});
