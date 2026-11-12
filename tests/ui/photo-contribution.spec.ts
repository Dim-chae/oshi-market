import {test,expect,type Page} from '@playwright/test';
import {login} from './auth';
const image=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
async function state(page:Page,first:string|null='contribution-listing'){
 let allowed:boolean|null=null;let fail=false;let writes=0;
 await page.route('**/rest/v1/rpc/my_photo_contribution',r=>r.fulfill({json:{allowed,first_listing_id:first,policy_version:1}}));
 await page.route('**/rest/v1/rpc/set_photo_contribution',r=>{
  writes++;const data=r.request().postDataJSON();expect(data.p_expected_user).toBe('00000000-0000-0000-0000-000000000001');
  if(fail)return r.fulfill({status:400,json:{message:'failed'}});allowed=data.p_allowed;return r.fulfill({json:null});
 });
 await page.route('**/storage/v1/object/public/**',r=>r.fulfill({contentType:'image/png',body:image}));
 return {get allowed(){return allowed;},get writes(){return writes;},set fail(value:boolean){fail=value;}};
}
test('first completion explains actual photo use, saves participation, and MY changes it without seller-form clutter',async({page},info)=>{
 await login(page);const preference=await state(page);
 await page.goto('/sell/complete?listing=contribution-listing');
 const prompt=page.getByRole('region',{name:'상품 대표사진 제공 안내'});await expect(prompt).toBeVisible();
 const mark=page.locator('[data-completion-mark]');
 await expect(mark).toBeVisible();await expect(mark).toHaveCSS('width','36px');await expect(mark).toHaveAttribute('aria-hidden','true');
 const heading=page.getByRole('heading',{name:'매물 등록 완료',exact:true});await expect(heading).toHaveCSS('font-size','20px');
 const iconBox=await mark.boundingBox(),titleBox=await heading.boundingBox();
 expect(Math.abs(iconBox!.y+iconBox!.height/2-titleBox!.y-titleBox!.height/2)).toBeLessThan(1);
 expect(iconBox!.x+iconBox!.width).toBeLessThan(titleBox!.x);
 await expect(page.getByRole('link',{name:'매물 보기',exact:true})).toHaveAttribute('href','/listings/contribution-listing');
 await expect(prompt.getByRole('img',{name:'등록한 매물 사진',exact:true})).toBeVisible();
 await expect(prompt).toContainText('이번 매물과 앞으로 등록할 사진');
 await expect(prompt).toContainText('판매 종료 후에도 표시');
 await expect(prompt).toContainText('오시마켓 카탈로그의 상품 대표 이미지');
 await page.screenshot({path:info.outputPath('photo-contribution-first.png'),fullPage:true});
 await prompt.getByRole('button',{name:'사진 제공에 참여',exact:true}).click();
 await expect(page.getByRole('status')).toHaveText('사진 제공 참여 중');expect(preference.allowed).toBe(true);
 const settingsLink=page.getByRole('link',{name:'참여 설정',exact:true});await expect(settingsLink).toHaveAttribute('href','/me/photo-contribution');
 const statusBox=await page.getByRole('status').boundingBox(),linkBox=await settingsLink.boundingBox();expect(Math.abs(statusBox!.y+statusBox!.height/2-linkBox!.y-linkBox!.height/2)).toBeLessThan(1);
 await page.screenshot({path:info.outputPath('photo-contribution-selected.png'),fullPage:true});
 await page.reload();await expect(prompt).toHaveCount(0);
 await page.goto('/me');
 await page.getByRole('link',{name:'상품 대표사진 제공',exact:true}).click();
 await expect(page.getByRole('button',{name:'참여',exact:true})).toHaveAttribute('aria-pressed','true');
 const description=page.getByText('상품마다 대표사진을 모으고 있습니다.',{exact:true});
 await expect(description).toHaveCSS('display','block');
 if(info.project.name==='desktop'){const bounds=await page.getByRole('region',{name:'대표사진 제공 설정',exact:true}).boundingBox();expect(bounds!.width).toBeLessThanOrEqual(576);const sentence=page.getByText('같은 굿즈를 찾고, 매물별 가격과 상태를 비교하는 데 쓰입니다.',{exact:true});expect((await sentence.boundingBox())!.height).toBeLessThanOrEqual(24);}
 await page.getByRole('button',{name:'미참여',exact:true}).click();
 await expect(page.getByRole('button',{name:'미참여',exact:true})).toHaveAttribute('aria-pressed','true');await expect(page.getByText('설정 저장 완료',{exact:true})).toHaveCount(0);expect(preference.allowed).toBe(false);
 await page.reload();await expect(page.getByRole('button',{name:'미참여',exact:true})).toHaveAttribute('aria-pressed','true');
 await page.screenshot({path:info.outputPath('photo-contribution-my.png'),fullPage:true});
 await page.goto('/sell');await expect(page.getByText('앞·뒤·전체 사진 필수',{exact:true})).toBeVisible();
 await expect(page.getByText(/상품 대표사진 제공 중|등록한 사진은 판매 종료 후에도/)).toHaveCount(0);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
test('declining is saved and a failed save never becomes participation',async({page})=>{
 await login(page);const preference=await state(page);
 await page.goto('/sell/complete?listing=contribution-listing');
 preference.fail=true;await page.getByRole('button',{name:'사진 제공에 참여',exact:true}).click();
 await expect(page.getByRole('alert').filter({hasText:/설정 (조회|저장) 실패/})).toHaveText('설정 저장 실패 · 다시 시도');expect(preference.allowed).toBeNull();
 preference.fail=false;await page.getByRole('button',{name:'참여 안 함',exact:true}).click();
 await expect(page.getByRole('status')).toHaveText('사진 제공 미참여');
 await page.reload();await expect(page.getByRole('region',{name:'상품 대표사진 제공 안내'})).toHaveCount(0);expect(preference.allowed).toBe(false);
});
test('MY loads fail closed and signed-out users cannot choose',async({page})=>{
 await page.goto('/me/photo-contribution');await expect(page.getByRole('link',{name:'로그인 필요'})).toBeVisible();
 await login(page);await page.route('**/rest/v1/rpc/my_photo_contribution',r=>r.fulfill({status:400,json:{message:'unavailable'}}));
 await page.reload();await expect(page.getByRole('alert').filter({hasText:/설정 (조회|저장) 실패/})).toHaveText('설정 조회 실패');await expect(page.getByRole('button',{name:'참여',exact:true})).toHaveCount(0);
});
test('a saved new listing offers the one-time choice; later listings use the remembered choice',async({page})=>{
 await login(page);const preference=await state(page);
 await page.route('**/rest/v1/rpc/offer_photo_contribution',r=>r.fulfill({json:preference.allowed===null}));
 await page.route('**/storage/v1/object/listing-photos/**',r=>r.fulfill({json:{Key:'saved.jpg'}}));
 await page.route('**/rest/v1/listings?*',async r=>r.request().method()==='POST'?r.fulfill({json:{id:'contribution-listing'}}):r.continue());
 const register=async()=>{
  await page.goto('/sell');await page.getByPlaceholder('장르',{exact:true}).fill('치이');await page.getByRole('button',{name:'치이카와',exact:true}).click();
  await page.getByRole('button',{name:'직접 입력',exact:true}).click();await page.getByPlaceholder('상품 이름',{exact:true}).fill('하치와레 캔뱃지');await page.getByPlaceholder('가격',{exact:true}).fill('2500');
  await page.locator('input[type=file]').first().setInputFiles({name:'photo.png',mimeType:'image/png',buffer:image});
  await page.getByRole('button',{name:'등록 완료',exact:true}).click();
 };
 await register();await expect(page).toHaveURL(/\/sell\/complete\?listing=contribution-listing/);
 await page.getByRole('button',{name:'참여 안 함',exact:true}).click();await expect(page.getByRole('status')).toHaveText('사진 제공 미참여');
 await register();await expect(page).toHaveURL(/\/listings\/contribution-listing$/);
});
