import {test,expect,type Page} from '@playwright/test';
import {login} from './auth';
async function eligible(page:Page){
 await login(page);
 await page.route('**/rest/v1/rpc/withdrawal_blocker',r=>r.fulfill({json:null}));
 await page.route('**/rest/v1/withdrawal_requests?*',r=>r.fulfill({json:null}));
}
test('home recommendations follow interests while newest listings keep every genre',async({page},info)=>{
 await page.addInitScript(()=>localStorage.setItem('oshi-interests',JSON.stringify(['치이카와'])));
 await page.goto('/');const rec=page.getByRole('region',{name:'추천 매물',exact:true}),recent=page.getByRole('region',{name:'최근 등록 매물',exact:true});
 await expect(rec.locator('a[data-listing-id]').first()).toContainText('관심 장르 매물');
 await expect(recent.getByRole('link').first()).toContainText('다른 장르 새 매물');
 await rec.getByRole('button',{name:'치이카와',exact:true}).click();
 await expect(rec.locator('a[data-listing-id]')).toHaveCount(1);await expect(recent.getByRole('link').first()).toContainText('다른 장르 새 매물');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:info.outputPath('home-sections.png'),fullPage:true});
});
test('authenticated wishlist signals rank an older matching product ahead of interests',async({page})=>{
 await login(page);await page.addInitScript(()=>localStorage.setItem('oshi-interests',JSON.stringify(['치이카와'])));
 await page.route('**/rest/v1/wishes?*',r=>r.fulfill({json:[{product_id:'home-product',franchise:'보컬로이드',keyword:'위시 상품'}]}));
 await page.goto('/');await expect(page.getByRole('region',{name:'추천 매물',exact:true}).locator('a[data-listing-id]').first()).toHaveAttribute('href','/listings/home-wish');
 await expect(page.getByRole('region',{name:'최근 등록 매물',exact:true}).getByRole('link').first()).toContainText('다른 장르 새 매물');
});
test('MY opens notification settings and profile has a small withdrawal link',async({page})=>{
 await login(page);await page.goto('/me');await expect(page.getByRole('link',{name:'알림 설정',exact:true})).toHaveAttribute('href','/me/notifications');
 await expect(page.locator('a[href="/notifications"]').filter({hasText:'알림'})).toHaveCount(0);
 await page.goto('/me?v=profile');const link=page.getByRole('link',{name:'회원 탈퇴',exact:true});await expect(link).toHaveCSS('font-size','12px');await expect(link).toHaveAttribute('href','/me/withdraw');
});
test('notification settings persist actual preferences and retain changes after save failure',async({page},info)=>{
 await login(page);let value={wish_alerts:true,review_alerts:true,product_request_alerts:true,genre_request_alerts:true,unread_badge:true},fail=true;
 await page.route('**/rest/v1/notification_preferences*',async r=>{
  if(r.request().method()==='GET')return r.fulfill({json:value});
  const body=r.request().postDataJSON();expect(body.user_id).toBe('00000000-0000-0000-0000-000000000001');
  if(fail)return r.fulfill({status:400,json:{message:'failed'}});
  value=body;return r.fulfill({json:null});
 });
 await page.goto('/me/notifications');await expect(page.getByRole('switch')).toHaveCount(5);await expect(page.getByText('필수 수신',{exact:true})).toHaveCount(0);await page.getByRole('switch',{name:'위시 매물 등록',exact:true}).click();await page.getByRole('switch',{name:'미확인 알림 배지',exact:true}).click();await page.getByRole('switch',{name:'받은 후기',exact:true}).click();await page.getByRole('switch',{name:'상품 등록 요청 결과',exact:true}).click();await page.getByRole('switch',{name:'장르 등록 요청 결과',exact:true}).click();await page.getByRole('button',{name:'저장',exact:true}).click();
 const section=page.getByRole('region',{name:'알림 설정',exact:true});await expect(section.getByRole('alert')).toContainText('저장 실패');await expect(page.getByRole('switch',{name:'위시 매물 등록',exact:true})).not.toBeChecked();
 fail=false;await page.getByRole('button',{name:'저장',exact:true}).click();await expect(section.getByRole('status')).toHaveText('저장 완료');await page.reload();await expect(page.getByRole('switch',{name:'미확인 알림 배지',exact:true})).not.toBeChecked();
 for(const label of ['받은 후기','상품 등록 요청 결과','장르 등록 요청 결과'])await expect(page.getByRole('switch',{name:label,exact:true})).not.toBeChecked();
 await page.screenshot({path:info.outputPath('notification-settings.png'),fullPage:true});
});
test('notification load failure exposes retry without allowing fabricated defaults to save',async({page})=>{
 await login(page);let fail=true;await page.route('**/rest/v1/notification_preferences*',r=>r.fulfill(fail?{status:400,json:{message:'failed'}}:{json:{wish_alerts:false,unread_badge:true}}));
 await page.goto('/me/notifications');await expect(page.getByRole('region',{name:'알림 설정',exact:true}).getByRole('alert')).toContainText('설정 조회 실패');await expect(page.getByRole('button',{name:'저장',exact:true})).toHaveCount(0);fail=false;await page.getByRole('button',{name:'다시 조회',exact:true}).click();await expect(page.getByRole('switch',{name:'위시 매물 등록',exact:true})).not.toBeChecked();
});
test('disabled unread badge keeps the notification link and hides unread count',async({page})=>{
 await login(page);await page.route('**/rest/v1/notification_preferences*',r=>r.fulfill({json:{unread_badge:false,wish_alerts:true}}));
 await page.route('**/rest/v1/notifications?*',r=>r.fulfill({json:[],headers:{'content-range':'0-0/4'}}));
 await page.goto('/');const bell=page.getByRole('link',{name:'알림',exact:true}).filter({visible:true});await expect(bell).toHaveCount(1);await expect(bell.locator('span')).toHaveCount(0);
});
test('withdrawal is explicitly a request, needs consent, confirms cancellation, and restores pending request',async({page},info)=>{
 await eligible(page);let calls=0,pending=false;
 await page.route('**/rest/v1/withdrawal_requests?*',r=>r.fulfill({json:pending?{id:'test-request'}:null}));
 await page.route('**/rest/v1/rpc/request_withdrawal',r=>{calls++;expect(r.request().postDataJSON()).toEqual({p_reason:'테스트 탈퇴 사유'});pending=true;return r.fulfill({json:'test-request'});});
 await page.goto('/me/withdraw');await expect(page.getByText('운영자 확인 후 탈퇴 처리',{exact:true})).toBeVisible();const notice=page.getByText('진행 중인 거래가 있으면 거래 종료 후 신청할 수 있습니다.',{exact:true});await expect(notice).toBeVisible();
 await expect(notice).toHaveCSS('border-top-width','0px');await expect(notice).toHaveCSS('border-bottom-width','0px');
 await expect(notice.locator('..')).toHaveCSS('border-top-width','0px');await expect(notice.locator('..')).toHaveCSS('border-bottom-width','0px');await expect(page.getByText('거래·분쟁 기록은 별도 보존 검토',{exact:true})).toHaveCount(0);await page.screenshot({path:info.outputPath('withdrawal-form.png'),fullPage:true});const submit=page.getByRole('button',{name:'탈퇴 신청하기',exact:true});await expect(submit).toBeDisabled();await page.getByLabel('탈퇴 사유').fill('테스트 탈퇴 사유');await page.getByLabel('탈퇴 신청 후 처리 절차를 확인했습니다').check();
 await submit.click();await page.getByRole('dialog').getByRole('button',{name:'돌아가기',exact:true}).click();expect(calls).toBe(0);await submit.click();await page.getByRole('dialog').getByRole('button',{name:/^(탈퇴 신청|신청 취소)$/}).click();await expect(page.getByRole('status')).toHaveText('탈퇴 신청 접수 완료');await page.reload();await expect(page.getByRole('status')).toHaveText('탈퇴 신청 접수 완료');
 await expect(page.getByText('신청만으로 계정이 삭제되지는 않습니다. 처리 전까지 신청을 취소할 수 있습니다.')).toBeVisible();await page.screenshot({path:info.outputPath('withdrawal-pending.png'),fullPage:true});
});
for(const [code,label]of [['active_orders','진행 중 거래 종료 후 신청 가능'],['last_admin','운영자 권한 인계 후 신청 가능']])test(`withdrawal blocks ${code} before submission`,async({page})=>{
 await eligible(page);await page.route('**/rest/v1/rpc/withdrawal_blocker',r=>r.fulfill({json:code}));await page.goto('/me/withdraw');await expect(page.getByText(label,{exact:true})).toBeVisible();await page.getByLabel('탈퇴 신청 후 처리 절차를 확인했습니다').check();await expect(page.getByRole('button',{name:'탈퇴 신청하기',exact:true})).toBeDisabled();
});
test('failed withdrawal request preserves reason and allows retry; pending request can be cancelled',async({page})=>{
 await eligible(page);let fail=true,pending=false;
 await page.route('**/rest/v1/rpc/request_withdrawal',r=>{if(fail)return r.fulfill({status:400,json:{message:'failed'}});pending=true;return r.fulfill({json:'test-request'});});
 await page.route('**/rest/v1/withdrawal_requests?*',r=>r.fulfill({json:pending?{id:'test-request'}:null}));
 await page.route('**/rest/v1/rpc/cancel_withdrawal',r=>{expect(r.request().postDataJSON()).toEqual({p_id:'test-request'});pending=false;return r.fulfill({json:null});});
 await page.goto('/me/withdraw');await page.getByLabel('탈퇴 사유').fill('유지할 사유');await page.getByLabel('탈퇴 신청 후 처리 절차를 확인했습니다').check();await page.getByRole('button',{name:'탈퇴 신청하기',exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:/^(탈퇴 신청|신청 취소)$/}).click();
 await expect(page.getByRole('region',{name:'회원 탈퇴',exact:true}).getByRole('alert')).toContainText('처리 실패');await expect(page.getByLabel('탈퇴 사유')).toHaveValue('유지할 사유');
 fail=false;await page.getByRole('button',{name:'탈퇴 신청하기',exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:/^(탈퇴 신청|신청 취소)$/}).click();await page.getByRole('button',{name:'탈퇴 신청 취소',exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:/^(탈퇴 신청|신청 취소)$/}).click();await expect(page.getByRole('button',{name:'탈퇴 신청하기',exact:true})).toBeDisabled();
});
test('settings and withdrawal require login; admin can inspect pending requests',async({page})=>{
 await page.goto('/me/withdraw');await expect(page.getByRole('link',{name:'로그인 필요',exact:true})).toHaveAttribute('href','/login?next=/me/withdraw');
 await page.goto('/me/notifications');await expect(page.getByRole('link',{name:'로그인 필요',exact:true})).toBeVisible();await login(page);
 await page.route('**/rest/v1/rpc/admin_withdrawals',r=>r.fulfill({json:[{id:'request',user_id:'member',nickname:'테스트 회원',reason:'테스트 요청',created_at:'2026-11-02T00:00:00Z'}]}));
 await page.goto('/admin');await page.getByRole('button',{name:'탈퇴 신청',exact:true}).click();await expect(page.getByRole('region',{name:'탈퇴 신청 관리',exact:true})).toContainText('테스트 요청');
});

test('withdrawal confirmation works when browser dialogs are suppressed',async({page},info)=>{
 await eligible(page);
 await page.addInitScript(()=>{window.confirm=()=>false;});
 let calls=0;
 await page.route('**/rest/v1/rpc/request_withdrawal',async r=>{calls++;await r.fulfill({json:'test-request'});});
 await page.goto('/me/withdraw');
 await page.getByLabel('탈퇴 신청 후 처리 절차를 확인했습니다').check();
 await page.getByRole('button',{name:'탈퇴 신청하기',exact:true}).click();
 const confirmation=page.getByRole('dialog',{name:'회원 탈퇴를 신청하시겠습니까?'});
 await expect(confirmation).toBeVisible();
 await expect(confirmation.getByRole('heading')).toHaveText('회원 탈퇴를 신청하시겠습니까?');
 await expect(confirmation.getByRole('button',{name:'탈퇴 신청',exact:true})).toBeVisible();
 expect(calls).toBe(0);
 await page.screenshot({path:info.outputPath('withdrawal-confirmation.png'),fullPage:true});
 await confirmation.getByRole('button',{name:'탈퇴 신청',exact:true}).click();
 await expect(page.getByRole('status')).toHaveText('탈퇴 신청 접수 완료');
 expect(calls).toBe(1);
});

test('withdrawal modal supports keyboard dismissal and sends one request while busy',async({page})=>{
 await eligible(page);
 let calls=0;
 let complete:()=>void=()=>{};
 await page.route('**/rest/v1/rpc/request_withdrawal',async r=>{calls++;await new Promise<void>(resolve=>{complete=resolve;});await r.fulfill({json:'test-request'});});
 await page.goto('/me/withdraw');
 await page.getByLabel('탈퇴 신청 후 처리 절차를 확인했습니다').check();
 const submit=page.getByRole('button',{name:'탈퇴 신청하기',exact:true});
 await submit.click();
 const confirmation=page.getByRole('dialog',{name:'회원 탈퇴를 신청하시겠습니까?'});
 const back=confirmation.getByRole('button',{name:'돌아가기',exact:true});
 await expect(back).toBeFocused();
 expect(await confirmation.evaluate(node=>node.matches(':modal'))).toBe(true);
 await page.keyboard.press('Tab');
 await expect(confirmation.getByRole('button',{name:'탈퇴 신청',exact:true})).toBeFocused();
 await page.keyboard.press('Shift+Tab');
 await expect(back).toBeFocused();
 await page.keyboard.press('Escape');
 await expect(confirmation).toHaveCount(0);
 await expect(submit).toBeFocused();
 expect(calls).toBe(0);
 await submit.click();
 await confirmation.getByRole('button',{name:'탈퇴 신청',exact:true}).click();
 await expect(page.getByRole('button',{name:'접수 중…',exact:true})).toBeDisabled();
 await expect.poll(()=>calls).toBe(1);
 complete();
 await expect(page.getByRole('status')).toHaveText('탈퇴 신청 접수 완료');
});

test('withdrawal cancellation names the exact action in a complete confirmation question',async({page},info)=>{
 await eligible(page);let pending=true,calls=0;
 await page.route('**/rest/v1/withdrawal_requests?*',r=>r.fulfill({json:pending?{id:'test-request'}:null}));
 await page.route('**/rest/v1/rpc/cancel_withdrawal',r=>{calls++;pending=false;return r.fulfill({json:null});});
 await page.goto('/me/withdraw');await page.getByRole('button',{name:'탈퇴 신청 취소',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'탈퇴 신청을 취소하시겠습니까?'});
 await expect(dialog.getByRole('button',{name:'신청 취소',exact:true})).toBeVisible();
 await page.screenshot({path:info.outputPath('withdrawal-cancel-confirmation.png'),fullPage:true});
 await dialog.getByRole('button',{name:'돌아가기',exact:true}).click();expect(calls).toBe(0);
 await page.getByRole('button',{name:'탈퇴 신청 취소',exact:true}).click();
 await dialog.getByRole('button',{name:'신청 취소',exact:true}).click();
 await expect(page.getByRole('button',{name:'탈퇴 신청하기',exact:true})).toBeVisible();expect(calls).toBe(1);
});
