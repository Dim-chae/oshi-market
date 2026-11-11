import {test,expect,type Page} from '@playwright/test';
import {login} from './auth';
const id='00000000-0000-0000-0000-000000000100';
const user='00000000-0000-0000-0000-000000000001';
async function open(page:Page,seller=false,status='refund_pending'){
 await login(page);
 const order={id,buyer_id:seller?'other':user,status:'claimed',payment_method:'direct',test_payment_session_id:null,pg_refund_pending:false,total:13800,
 order_items:[{title:'테스트 인형',price:10000}],sellers:{user_id:seller?user:'other',nickname:'테스트 판매자'}};
 const claim={reason:'grade',detail:'상태 불일치',photos:[],status,refund_amount:3000,return_tracking:null,direct_refund_kind:'partial',refund_reported_at:null as string|null,refund_received_at:null as string|null};
 await page.route('**/rest/v1/orders?*',r=>r.fulfill({json:order}));
 await page.route('**/rest/v1/claims?*',r=>r.fulfill({json:claim}));
 await page.goto(`/orders/${id}/claim`);
 await expect(page.getByText('테스트 인형',{exact:true})).toBeVisible();
 return {order,claim};
}
test('seller refund report records notice and leaves the order awaiting buyer receipt',async({page},info)=>{
 const {order,claim}=await open(page,true);let calls=0;
 await page.route('**/rest/v1/rpc/report_direct_claim_refund',r=>{
  calls++;expect(r.request().postDataJSON()).toEqual({p_order_id:id});claim.status='refund_reported';claim.refund_reported_at='2026-11-11T00:00:00Z';return r.fulfill({json:null});
 });
 await expect(page.getByText('환불 송금 대기',{exact:true})).toBeVisible();
 page.once('dialog',d=>d.dismiss());await page.getByRole('button',{name:'환불 송금 알림',exact:true}).click();expect(calls).toBe(0);
 page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'환불 송금 알림',exact:true}).click();
 await expect(page.getByText('환불 수령 확인 대기',{exact:true})).toBeVisible();
 expect(order.status).toBe('claimed');expect(calls).toBe(1);
 await expect(page.getByRole('button',{name:'환불금 수령 확인',exact:true})).toHaveCount(0);
 await page.screenshot({path:info.outputPath('claim-refund-reported.png'),fullPage:true});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
test('buyer confirms actual receipt and sees its recorded completion',async({page})=>{
 const {order,claim}=await open(page,false,'refund_reported');
 await page.route('**/rest/v1/rpc/confirm_direct_claim_refund',r=>{
  expect(r.request().postDataJSON()).toEqual({p_order_id:id});claim.status='resolved';claim.refund_received_at='2026-11-11T00:01:00Z';order.status='completed';return r.fulfill({json:null});
 });
 await expect(page.getByRole('button',{name:'클레임 취소',exact:true})).toHaveCount(0);
 await expect(page.getByRole('button',{name:'환불 송금 알림',exact:true})).toHaveCount(0);
 page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'환불금 수령 확인',exact:true}).click();
 await expect(page.getByText('처리 완료',{exact:true})).toBeVisible();
 await expect(page.getByText(/^환불 수령 확인 /)).toBeVisible();
});
test('refund agreement requests a transfer instead of displaying transaction completion',async({page})=>{
 const {order,claim}=await open(page,false,'refund_offered');
 await page.route('**/rest/v1/rpc/answer_refund',r=>{expect(r.request().postDataJSON()).toEqual({p_order_id:id,p_accept:true});claim.status='refund_pending';return r.fulfill({json:null});});
 await page.getByRole('button',{name:'환불 합의',exact:true}).click();
 await expect(page.getByText('환불 송금 대기',{exact:true})).toBeVisible();expect(order.status).toBe('claimed');
 await expect(page.getByRole('button',{name:'클레임 취소',exact:true})).toHaveCount(0);
});
test('failed claim lookup shows retry and never looks like no claim',async({page})=>{
 await open(page);let failed=true;
 await page.route('**/rest/v1/claims?*',r=>failed?r.fulfill({status:500,json:{message:'failed'}}):r.fulfill({json:null}));
 await page.reload();await expect(page.getByRole('alert').filter({hasText:'클레임 조회 실패'})).toBeVisible();
 await expect(page.getByRole('button',{name:'클레임 접수',exact:true})).toHaveCount(0);
 failed=false;await page.getByRole('button',{name:'클레임 다시 조회',exact:true}).click();
 await expect(page.getByRole('alert').filter({hasText:'클레임 조회 실패'})).toHaveCount(0);
});
test('claim page distinguishes failed order lookup and denies unrelated or signed-out visitors',async({page})=>{
 const {order}=await open(page);let failed=true;
 await page.route('**/rest/v1/orders?*',r=>failed?r.fulfill({status:500,json:{message:'failed'}}):r.fulfill({json:{...order,buyer_id:'unrelated'}}));
 await page.reload();await expect(page.getByRole('alert').filter({hasText:'주문 조회 실패'})).toBeVisible();
 failed=false;await page.getByRole('button',{name:'다시 조회',exact:true}).click();
 await expect(page.getByText('주문을 찾을 수 없습니다',{exact:true})).toBeVisible();
 await expect(page.getByText('상태 불일치',{exact:true})).toHaveCount(0);
});
test('signed-out claim page preserves its login destination',async({page})=>{
 await page.goto(`/orders/${id}/claim`);
 await expect(page.getByRole('link',{name:'로그인 필요',exact:true})).toHaveAttribute('href',`/login?next=${encodeURIComponent(`/orders/${id}/claim`)}`);
});
