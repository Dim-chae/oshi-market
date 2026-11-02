import {test,expect} from '@playwright/test';
import {login} from './auth';
const row={id:'report-test',listing_id:'photo-none',listing_title:'사진 테스트 매물',reason:'fraud',details:'사기 의심 판매글 확인 요청',status:'pending',decision:null,created_at:'2026-11-03T00:00:00Z'};

test('listing report entry requires login with a local return path',async({page})=>{
 await page.goto('/listings/photo-none');
 await page.getByRole('link',{name:'판매글 신고',exact:true}).click();
 await expect(page.getByRole('heading',{name:'판매글 신고',exact:true})).toBeVisible();
 await expect(page.getByRole('link',{name:'로그인 후 신고'})).toHaveAttribute('href','/login?next=%2Flistings%2Fphoto-none%2Freport');
 await expect(page.getByRole('button',{name:'신고 접수',exact:true})).toHaveCount(0);
});
test('submission preserves input on failure and prevents double requests',async({page},info)=>{
 await login(page);let calls=0;let fail=true;
 await page.route('**/rest/v1/rpc/report_listing',async route=>{
  calls++;expect(route.request().postDataJSON()).toEqual({p_listing_id:'photo-none',p_reason:'fraud',p_details:row.details});
  await route.fulfill(fail?{status:400,json:{message:'report limit'}}:{json:row.id});
 });
 await page.goto('/listings/photo-none/report');
 await page.getByLabel('사기 의심',{exact:true}).check();
 await page.getByLabel('신고 내용',{exact:true}).fill(row.details);
 await page.getByRole('button',{name:'신고 접수',exact:true}).click();
 await expect(page.getByRole('alert').filter({hasText:'접수 한도 초과'})).toHaveText('접수 한도 초과 · 24시간 후 재시도');
 await expect(page.getByLabel('신고 내용',{exact:true})).toHaveValue(row.details);
 await page.evaluate(()=>document.fonts.ready);await page.screenshot({path:info.outputPath('report-form.png'),fullPage:true});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 fail=false;
 await page.getByRole('button',{name:'신고 접수',exact:true}).evaluate((b:HTMLButtonElement)=>{b.click();b.click();});
 await expect(page.getByRole('status')).toHaveText('신고 접수 완료');expect(calls).toBe(2);
 await expect(page.getByRole('link',{name:'내 신고 내역'})).toHaveAttribute('href','/support/reports');
});
test('personal report history filters by signed-in user and shows decisions',async({page})=>{
 await login(page);
 await page.route('**/rest/v1/listing_reports?*',route=>{
  expect(new URL(route.request().url()).searchParams.get('reporter_id')).toBe('eq.00000000-0000-0000-0000-000000000001');
  return route.fulfill({json:[{...row,status:'dismissed',decision:'위반 근거 부족'}]});
 });
 await page.goto('/support/reports');
 await expect(page.getByText('조치 없이 종결',{exact:true})).toBeVisible();
 await expect(page.getByText('처리 사유: 위반 근거 부족',{exact:true})).toBeVisible();
});
test('history errors support retry and empty state',async({page})=>{
 await login(page);let fail=true;
 await page.route('**/rest/v1/listing_reports?*',route=>route.fulfill(fail?{status:500,json:{message:'failure'}}:{json:[]}));
 await page.goto('/support/reports');await expect(page.getByRole('alert').filter({hasText:'신고 내역 조회 실패'})).toContainText('신고 내역 조회 실패');
 fail=false;await page.getByRole('button',{name:'다시 시도',exact:true}).click();await expect(page.getByText('신고 내역 없음',{exact:true})).toBeVisible();
});
test('admin review requires a decision, confirmation and refreshes the queue',async({page},info)=>{
 await login(page);let pending=true;let calls=0;
 await page.route('**/rest/v1/listing_reports?*',route=>route.fulfill({json:pending?[row]:[]}));
 await page.route('**/rest/v1/rpc/review_listing_report',route=>{
  calls++;expect(route.request().postDataJSON()).toEqual({p_id:row.id,p_action:'remove',p_decision:'금지 행위 확인'});pending=false;return route.fulfill({json:null});
 });
 await page.goto('/admin');await page.getByRole('button',{name:'판매글 신고',exact:true}).click();
 await expect(page.getByRole('heading',{name:row.listing_title,exact:true})).toBeVisible();
 await page.getByRole('button',{name:'접수',exact:true}).click();
 await expect(page.getByRole('heading',{name:row.listing_title,exact:true})).toBeVisible();
 await page.getByRole('button',{name:'판매글 삭제',exact:true}).click();await expect(page.getByRole('alert').filter({hasText:'처리 사유 입력'})).toHaveText('처리 사유 입력');expect(calls).toBe(0);
 await page.getByLabel('처리 사유',{exact:true}).fill('금지 행위 확인');
 await expect(page.getByText('처리 사유 입력',{exact:true})).toHaveCount(0);
 page.once('dialog',d=>d.dismiss());await page.getByRole('button',{name:'판매글 삭제',exact:true}).click();expect(calls).toBe(0);
 await page.evaluate(()=>document.fonts.ready);await page.screenshot({path:info.outputPath('report-admin.png'),fullPage:true});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'판매글 삭제',exact:true}).click();
 await expect(page.getByText('신고 없음',{exact:true})).toBeVisible();expect(calls).toBe(1);
});
test('completed admin queue has no moderation controls',async({page})=>{
 await login(page);
 await page.route('**/rest/v1/listing_reports?*',route=>route.fulfill({json:[{...row,status:'removed',decision:'금지 품목 확인'}]}));
 await page.goto('/admin');await page.getByRole('button',{name:'판매글 신고',exact:true}).click();
 await page.getByRole('button',{name:'처리 완료',exact:true}).click();
 await expect(page.getByText('처리 사유: 금지 품목 확인',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'처리 완료',exact:true}).click();
 await expect(page.getByText('처리 사유: 금지 품목 확인',{exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'판매글 삭제',exact:true})).toHaveCount(0);
});
