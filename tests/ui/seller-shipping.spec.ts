import {test,expect} from '@playwright/test';
for(const id of ['test-shipping','test-seller','test-shipping-bundle']){
 test(`seller ${id} omits default shipping guidance and keeps listings`,async({page},info)=>{
  await page.goto(`/sellers/${id}`);
  await expect(page.getByRole('heading',{name:/판매 중/})).toBeVisible();
  await expect(page.getByRole('region',{name:'배송 안내',exact:true})).toHaveCount(0);
  await expect(page.getByRole('list',{name:'배송 및 묶음 혜택'})).toHaveCount(0);
  await expect(page.getByText('일반택배',{exact:true})).toHaveCount(0);
  await expect(page.getByText('반값택배',{exact:true})).toHaveCount(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  if(id==='test-shipping')await page.screenshot({path:info.outputPath('seller-without-shipping.png'),fullPage:true});
 });
}
