import { test, expect, type Page } from '@playwright/test';
import { login } from './auth';
const id='00000000-0000-0000-0000-000000000100';
const initial={id,user_id:'00000000-0000-0000-0000-000000000004',nickname:'신청 회원',reason:'탈퇴 사유',created_at:'2026-11-02T00:00:00Z',status:'pending',blocker:null};
async function setup(page:Page,blocker:string|null=null){
 await login(page);let row={...initial,blocker};
 await page.route('**/rest/v1/rpc/admin_withdrawals',route=>route.fulfill({json:[row]}));
 await page.goto('/admin');await page.getByRole('button',{name:'탈퇴 신청',exact:true}).click();
 return {setState:(state:string)=>{row={...row,status:state};}};
}
test('approval requires in-page confirmation, shows real completion, and submits only request id',async({page},info)=>{
 const fixture=await setup(page);let writes=0;
 await expect(page.getByRole('region',{name:'탈퇴 신청 관리'}).getByRole('button',{name:'탈퇴 승인',exact:true})).toBeVisible();
 let finishRefresh!: () => void;
 const refreshGate=new Promise<void>(resolve=>{finishRefresh=resolve;});
 await page.route('**/rest/v1/rpc/admin_withdrawals',async route=>{await refreshGate;await route.fulfill({json:[{...initial,status:'completed'}]});});
 await page.route('**/api/admin/withdrawals',route=>{writes++;expect(route.request().postDataJSON()).toEqual({id});expect(route.request().headers().authorization).toMatch(/^Bearer /);fixture.setState('completed');return route.fulfill({json:{state:'completed'}});});
 const region=page.getByRole('region',{name:'탈퇴 신청 관리'});await region.getByRole('button',{name:'탈퇴 승인',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'회원 탈퇴를 승인하고 계정 정보를 삭제하시겠습니까?'});
 await expect(dialog).toBeVisible();expect(writes).toBe(0);await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);
 await expect(region.getByRole('button',{name:'탈퇴 승인',exact:true})).toBeFocused();
 await region.getByRole('button',{name:'탈퇴 승인',exact:true}).click();
 await page.screenshot({path:info.outputPath('withdrawal-approval.png'),fullPage:true,caret:'initial'});
 await dialog.getByRole('button',{name:'탈퇴 승인',exact:true}).click();
 await expect(region.getByRole('status').filter({hasText:/^탈퇴 처리 완료$/})).toBeVisible();
 await expect(region.getByRole('status').filter({hasText:/^불러오는 중$/})).toBeVisible();
 finishRefresh();
 await expect(region.getByText('처리 완료',{exact:true})).toBeVisible();
 await expect(region.getByRole('button',{name:'탈퇴 승인',exact:true})).toHaveCount(0);expect(writes).toBe(1);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
test('partial cleanup and network failure remain retryable without a false completion',async({page})=>{
 const fixture=await setup(page);let calls=0;
 await page.route('**/api/admin/withdrawals',route=>{calls++;if(calls===1){fixture.setState('processing');return route.fulfill({json:{state:'processing'}});}if(calls===2)return route.fulfill({status:409,json:{error:'failed'}});fixture.setState('completed');return route.fulfill({json:{state:'completed'}});});
 const region=page.getByRole('region',{name:'탈퇴 신청 관리'});
 async function approve(label:string){await region.getByRole('button',{name:label,exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:'탈퇴 승인',exact:true}).click();}
 await approve('탈퇴 승인');await expect(region.getByRole('status').filter({hasText:'사진 정리 중'})).toBeVisible();
 await approve('처리 재시도');await expect(region.getByRole('alert')).toContainText('탈퇴 처리 미완료');await expect(region.getByText('처리 완료',{exact:true})).toHaveCount(0);
 await region.getByRole('button',{name:'다시 조회',exact:true}).click();await approve('처리 재시도');await expect(region.getByRole('status').filter({hasText:/^탈퇴 처리 완료$/})).toBeVisible();expect(calls).toBe(3);
});
test('active orders and last-admin blockers disable approval',async({page})=>{
 for(const blocker of ['active_orders','last_admin','pending_payment']){
  await setup(page,blocker);const region=page.getByRole('region',{name:'탈퇴 신청 관리'});
  await expect(region.getByRole('button',{name:'탈퇴 승인',exact:true})).toBeDisabled();await expect(region.locator('article .text-point')).toBeVisible();
 }
});
