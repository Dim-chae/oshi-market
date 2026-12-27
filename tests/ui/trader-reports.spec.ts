import { test, expect } from '@playwright/test';
import { login } from './auth';
test('seller report immediately shows suspension and external victim guidance, preserving input after failure', async ({ page }, info) => {
 await login(page);
 await page.goto('/sellers/test-report');
 await page.getByRole('button', { name: '신고', exact: true }).click();
 await page.getByLabel('신고 내용', { exact: true }).fill('입금한 이후 판매자와 연락이 끊겼습니다');
 let calls=0;
 await page.route('**/rest/v1/rpc/report_trader', r => {
  calls++;
  expect(r.request().postDataJSON()).toMatchObject({p_seller_id:'test-report',p_reason:'fraud',p_order_id:null});
  return calls===1 ? r.fulfill({status:400,json:{message:'failed'}}) : r.fulfill({json:'report-id'});
 });
 await page.getByRole('button',{name:'신고 접수',exact:true}).click();
 await expect(page.getByRole('alert').filter({hasText:'신고 접수 실패'})).toBeVisible();
 await expect(page.getByLabel('신고 내용', { exact: true })).toHaveValue('입금한 이후 판매자와 연락이 끊겼습니다');
 await page.getByRole('button',{name:'신고 접수',exact:true}).click();
 await expect(page.getByRole('heading',{name:'신고 접수 완료',exact:true})).toBeVisible();
 await expect(page.getByText('거래 일시 정지, 운영자 검토 중',{exact:true})).toBeVisible();
 await expect(page.getByRole('link',{name:'경찰 사이버범죄 신고'})).toHaveAttribute('href','https://ecrm.police.go.kr/minwon/main');
 await expect(page.getByRole('region',{name:'피해 신고 안내'})).toContainText('일반 중고물품 사기는 지급정지 대상에서 제외될 수');
 await page.screenshot({path:info.outputPath('trader-report-result.png'),fullPage:true});
});
test('seller trust facts sit in the seller link on listing details',async({page})=>{
 await page.goto('/listings/photo-trust');
 const profile=page.getByRole('link',{name:/테스트 판매자.*후기/});
 await expect(profile.locator('[data-seller-trust] > span')).toHaveText(['★ 4.5','후기 2','거래 7']);
 await expect(profile).toHaveAttribute('href','/sellers/test-trust');
 await profile.click();
 await expect(page).toHaveURL('/sellers/test-trust');
});
test('admin retains and then releases suspensions with decision history',async({page})=>{
 await login(page);
 const row={id:'report-id',target_seller_id:'test-report',order_id:null,reason:'fraud',details:'입금한 이후 판매자와 연락이 끊겼습니다',status:'pending',bank_labels:['은행, 끝 1234'],decision:null,trader_report_reviews:[] as {action:string;decision:string;created_at:string}[]};
 await page.route('**/rest/v1/trader_reports?*',r=>r.fulfill({json:row.status==='released'?[]:[row]}));
 await page.route('**/rest/v1/rpc/review_trader_report',r=>{
  const body=r.request().postDataJSON();expect(body.p_id).toBe('report-id');expect(body.p_decision).toBe('증빙 확인');
  row.status=body.p_action==='release'?'released':'maintained';row.trader_report_reviews.push({action:body.p_action,decision:body.p_decision,created_at:'2026-11-12T00:00:00Z'});
  return r.fulfill({json:null});
 });
 page.on('dialog',d=>d.accept());
 await page.goto('/admin');await page.getByRole('button',{name:'거래 신고·정지',exact:true}).click();
 await page.getByLabel('처리 사유',{exact:true}).fill('증빙 확인');await page.getByRole('button',{name:'정지 유지',exact:true}).click();
 await expect(page.getByText('유지, 증빙 확인', {exact:false})).toBeVisible();
 await page.getByLabel('처리 사유',{exact:true}).fill('증빙 확인');await page.getByRole('button',{name:'정지 해제',exact:true}).click();
 await expect(page.getByText('신고 없음',{exact:true})).toBeVisible();
});
