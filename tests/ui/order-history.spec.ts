import {test,expect} from '@playwright/test';
import {login} from './auth';
for(const tab of ['buy','sell']){
 test(`${tab} history separates expired and completed orders while keeping pending refunds visible`,async({page},info)=>{
  await login(page);
  const rows=[['active','paid'],['expired','expired'],['cancelled','cancelled'],['declined','declined'],['returned','returned'],['done','completed'],['refund','expired']].map(([id,status])=>({id,buyer_id:'00000000-0000-0000-0000-000000000001',seller_id:'seller',status,payment_method:'direct',direct_payment_status:null,ship_change_fee:null,total:10000,pg_refund_pending:id==='refund',order_items:[{title:`검사 ${id}`}],sellers:{nickname:'판매자',seller_verifications:null}}));
  await page.route('**/rest/v1/orders?*',r=>r.fulfill({json:rows}));
  await page.route('**/rest/v1/sellers?*',r=>r.fulfill({json:{id:'seller'}}));
  await page.goto(`/orders?tab=${tab}`);
  const filters=page.getByRole('group',{name:'주문 상태'});
  await expect(filters.getByRole('button',{name:'진행 중2'})).toHaveAttribute('aria-pressed','true');
  await expect(page.getByRole('link',{name:/검사 active/})).toBeVisible();
  await expect(page.getByRole('link',{name:/검사 refund/})).toContainText('환불 처리 중');
  await expect(page.getByRole('link',{name:/검사 expired/})).toHaveCount(0);
  await filters.getByRole('button',{name:'취소·만료4'}).click();
  const expired=page.getByRole('link',{name:/검사 expired/});await expect(expired).toContainText('기한 만료');await expect(expired).toHaveAttribute('href','/orders/expired');
  await expect(expired).toHaveCSS('color','rgb(115, 115, 115)');
  await expect(page.getByRole('link',{name:/검사 active/})).toHaveCount(0);
  await expect(page.getByRole('link',{name:/검사 refund/})).toHaveCount(0);
  await page.screenshot({path:info.outputPath(`orders-${tab}-closed.png`),fullPage:true});
  await filters.getByRole('button',{name:'완료1',exact:true}).click();await expect(page.getByRole('link',{name:/검사 done/})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 });
}
test('empty filtered history keeps all status filters available',async({page})=>{
 await login(page);await page.route('**/rest/v1/orders?*',r=>r.fulfill({json:[]}));await page.goto('/orders');
 await expect(page.getByText('진행 중인 주문 없음',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'취소·만료0'}).click();await expect(page.getByText('취소·만료 내역 없음',{exact:true})).toBeVisible();
});
