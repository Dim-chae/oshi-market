import { test, expect, type Page } from '@playwright/test';
import { login } from './auth';
const row = { id: '00000000-0000-0000-0000-000000001000', name: '테스트 판매글', nickname: '테스트 판매자', status: 'active', removed_at: null, product_id: null, franchise_name: '치이카와', character: null, goods_type: 'plush', is_set: false, set_franchises: [], set_characters: [] };
async function open(page: Page, overrides = {}) {
  await login(page);
  await page.route('**/rest/v1/rpc/admin_listings', r => r.fulfill({json:[{...row,...overrides}]}));
  await page.goto('/admin');
  await page.getByRole('button',{name:'판매글 관리',exact:true}).click();
  await page.getByRole('button',{name:'판매글 관리 열기'}).click();
}

test('removal requires reason and confirmation, sends exactly one request, then refreshes',async({page},info)=>{
  let calls=0;
  await page.route('**/rest/v1/rpc/moderate_listing', async r=>{
    calls++;const body=r.request().postDataJSON();expect(body.p_action).toBe('remove');expect(body.p_id).toBe(row.id);expect(body.p_reason).toBe('테스트 운영 삭제 사유');
    await page.route('**/rest/v1/rpc/admin_listings', route=>route.fulfill({json:[]}));await r.fulfill({json:null});
  });
  await open(page);
  await expect(page.getByRole('button',{name:'판매글 삭제',exact:true})).toBeDisabled();
  await page.getByLabel('처리 사유').fill('테스트 운영 삭제 사유');
  page.once('dialog',d=>d.dismiss());await page.getByRole('button',{name:'판매글 삭제',exact:true}).click();expect(calls).toBe(0);
  await page.screenshot({path:info.outputPath('listing-moderation.png'),fullPage:true});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'판매글 삭제',exact:true}).click();
  await expect(page.getByText('판매글 없음',{exact:true})).toBeVisible();expect(calls).toBe(1);
});
test('free listing classification submits genre, character, type, and rationale',async({page})=>{
  let body: Record<string,unknown> | undefined;
  await page.route('**/rest/v1/characters?*',r=>r.fulfill({json:[{franchise_id:'chiikawa',name:'테스트 캐릭터'}]}));
  await page.route('**/rest/v1/rpc/moderate_listing',r=>{body=r.request().postDataJSON();return r.fulfill({json:null});});
  await open(page);await page.getByRole('combobox',{name:'캐릭터',exact:true}).selectOption('테스트 캐릭터');await page.getByRole('combobox',{name:'종류',exact:true}).selectOption('figure');await page.getByLabel('처리 사유').fill('분류 오류 수정');
  page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'분류 변경',exact:true}).click();
  await expect.poll(()=>body).toMatchObject({p_action:'classify',p_product_id:null,p_franchise_name:'치이카와',p_character:'테스트 캐릭터',p_goods_type:'figure',p_reason:'분류 오류 수정'});
});
test('catalog classification links approved product and shows derived-field guidance',async({page})=>{
  let body:Record<string,unknown>|undefined;
  await page.route('**/rest/v1/rpc/moderate_listing',r=>{body=r.request().postDataJSON();return r.fulfill({json:null});});
  await open(page);await page.getByLabel('카탈로그 상품').selectOption('test-p3');
  await expect(page.getByRole('link',{name:row.name,exact:true})).toHaveAttribute('href',`/listings/${row.id}`);
  await expect(page.getByText('캐릭터·종류는 선택한 상품 기준')).toBeVisible();await expect(page.getByRole('combobox',{name:'종류',exact:true})).toHaveCount(0);
  await page.getByLabel('처리 사유').fill('카탈로그 연결');page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'분류 변경',exact:true}).click();await expect.poll(()=>body?.p_product_id).toBe('test-p3');
});
test('set classification uses selected genre and character tags',async({page})=>{
  let body:Record<string,unknown>|undefined;
  await page.route('**/rest/v1/characters?*',r=>r.fulfill({json:[{franchise_id:'chiikawa',name:'테스트 캐릭터'}]}));
  await page.route('**/rest/v1/rpc/moderate_listing',r=>{body=r.request().postDataJSON();return r.fulfill({json:null});});
  await open(page,{is_set:true,set_franchises:['치이카와']});await page.getByLabel('테스트 캐릭터',{exact:true}).check();await page.getByLabel('처리 사유').fill('세트 분류');
  page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'분류 변경',exact:true}).click();await expect.poll(()=>body).toMatchObject({p_product_id:null,p_set_franchises:['치이카와'],p_set_characters:['테스트 캐릭터']});
});
test('failed moderation preserves reason and permits retry',async({page})=>{
  let calls=0;await page.route('**/rest/v1/rpc/moderate_listing',r=>{calls++;return r.fulfill(calls===1?{status:400,json:{message:'listing unavailable'}}:{json:null});});
  await open(page);await page.getByLabel('처리 사유').fill('유지할 사유');page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'판매글 삭제',exact:true}).click();
  await expect(page.getByRole('region',{name:'판매글 관리',exact:true}).getByRole('alert')).toContainText('처리 실패');await expect(page.getByLabel('처리 사유')).toHaveValue('유지할 사유');
  page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'판매글 삭제',exact:true}).click();await expect.poll(()=>calls).toBe(2);
});
test('listing lookup failure can be retried and removed listings have no destructive controls',async({page})=>{
  await login(page);let fail=true;await page.route('**/rest/v1/rpc/admin_listings',r=>r.fulfill(fail?{status:400,json:{message:'failed'}}:{json:[{...row,removed_at:'2026-11-02T00:00:00Z'}]}));
  await page.goto('/admin');await page.getByRole('button',{name:'판매글 관리',exact:true}).click();await expect(page.getByRole('region',{name:'판매글 관리',exact:true}).getByRole('alert')).toContainText('판매글 조회 실패');
  fail=false;await page.getByLabel('삭제된 판매글').check();await page.getByRole('button',{name:'조회',exact:true}).click();await expect(page.getByText(/테스트 판매자 · 치이카와 · 인형 · 운영 삭제/)).toBeVisible();await expect(page.getByRole('button',{name:'판매글 관리 열기'})).toHaveCount(0);
});
for(const verified of [true,false])test(`seller badge is ${verified?'visible for verified seller':'absent for ordinary seller'}`,async({page},info)=>{
  await login(page);await page.route('**/rest/v1/sellers?*',r=>r.fulfill({json:{id:'test-seller',nickname:'테스트 판매자',ship_fees:{normal:3800,half:2000},store_chains:[],seller_verifications:verified?{seller_id:'test-seller'}:null}}));
  await page.goto('/me');await expect(page.getByRole('button',{name:/테스트 판매자/})).toBeVisible();await expect(page.getByRole('img',{name:'운영자 인증',exact:true})).toHaveCount(verified?1:0);
  if(verified)await page.screenshot({path:info.outputPath('verified-seller.png'),fullPage:true});
});
test('seller notification displays complete multiline removal rationale',async({page},info)=>{
  await login(page);const reason='테스트 삭제 사유 '.repeat(25)+'마지막 안내';await page.route('**/rest/v1/notifications?*',r=>r.fulfill({json:r.request().method()==='GET'?[{id:'test-notice',title:'판매글 삭제',body:`테스트 판매글\n사유: ${reason}`,created_at:new Date().toISOString(),read_at:null,order_id:null,listing_id:null}]:[]}));
  await page.goto('/notifications');const body=page.getByText(`테스트 판매글\n사유: ${reason}`,{exact:true});await expect(body).toBeVisible();await expect(body).toHaveCSS('white-space','pre-wrap');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:info.outputPath('removal-notice.png'),fullPage:true});
});

test('public seller profile renders server-loaded verification beside nickname',async({page},info)=>{
  await page.goto('/sellers/test-verified');await expect(page.getByRole('img',{name:'운영자 인증',exact:true})).toBeVisible();await page.screenshot({path:info.outputPath('public-verified-seller.png'),fullPage:true});
});
