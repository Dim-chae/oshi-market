import { test, expect } from '@playwright/test';

test.beforeEach(async ({page})=>{
  await page.route('**/storage/v1/object/public/**',route=>route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><rect width="600" height="600" fill="#ececec"/></svg>'}));
});

test('compact offers show normal and half fees together, no shipping checkbox, and a short view action',async({page},info)=>{
  await page.goto('/products/test-p1');
  const offers=page.getByRole('region',{name:'판매자별 매물 비교'});
  const both=offers.locator('[data-offer-id="offer-b"]');
  await expect(offers.getByRole('checkbox')).toHaveCount(0);
  await expect(both.locator('[data-offer-pricing] dt')).toHaveText(['일반택배','반값택배']);
  await expect(both.locator('[data-offer-pricing] dd')).toHaveText(['4,000원','500원']);
  const fees=await both.locator('[data-offer-pricing] dl > div').evaluateAll(elements=>elements.map(element=>{const r=element.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right};}));
  expect(fees[0].y).toBe(fees[1].y);
  expect(fees[0].right).toBeLessThan(fees[1].x);
  expect(fees[1].right).toBeLessThanOrEqual(await page.evaluate(()=>innerWidth));
  await expect(both.getByText('작은 흠집, 실물사진 확인',{exact:true})).toBeVisible();
  await expect(both.getByRole('link',{name:'판매자 2 매물 보기'})).toHaveText('보기');
  const first=offers.locator('[data-offer-id="offer-a"]');
  await expect(first.locator('[data-offer-summary] img')).toHaveCSS('height','64px');
  await expect(first.getByText('미개봉',{exact:true})).toHaveCSS('font-size','12px');
  await expect(first.locator('[data-offer-summary]')).not.toContainText('테스트 인형');
  if(info.project.name==='desktop'){
    expect((await first.boundingBox())!.height).toBeLessThanOrEqual(112);
  }
  await offers.getByLabel('매물 정렬').selectOption('delivered');
  await expect(offers.locator('[data-offer-id]').first()).toHaveAttribute('data-offer-id','offer-b');
  await expect(both.locator('[data-offer-total] > span')).toHaveText(['합계 10,500원','반값택배']);
  await expect(both.locator('[data-offer-pricing] dt')).toHaveText(['일반택배','반값택배']);
  await page.screenshot({path:info.outputPath('compact-offer-shipping.png'),fullPage:true});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('listing delivery stacks methods with colored carrier tags beside the half-price fee',async({page},info)=>{
  await page.goto('/listings/delivery-layout');
  const delivery=page.getByRole('region',{name:'배송·혜택'});
  await expect(delivery.locator('dt')).toHaveText(['일반택배','반값택배']);
  await expect(delivery.locator('dl > div > dd:first-of-type')).toHaveText(['3,800원','2,000원']);
  const regular=await delivery.locator('dl > div').first().boundingBox();
  const half=await delivery.locator('dl > div').nth(1).boundingBox();
  expect(half!.y).toBeGreaterThanOrEqual(regular!.y+regular!.height);
  expect(half!.x).toBe(regular!.x);
  for(const method of await delivery.locator('dl > div').all()){
    const label=await method.locator('dt').boundingBox(),fee=await method.locator('dd').first().boundingBox();
    expect(label!.y).toBe(fee!.y);expect(fee!.x-label!.x-label!.width).toBe(8);
    await expect(method.locator('dt')).toHaveCSS('line-height','24px');
    await expect(method.locator('dd').first()).toHaveCSS('line-height','24px');
  }
  await expect(delivery.locator('[data-carrier]')).toHaveText(['GS25','CU']);
  for(const method of await delivery.locator('dl > div').all()){
    await expect(method).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
    await expect(method).toHaveCSS('padding-top','0px');
    expect((await method.locator('dt').boundingBox())!.height).toBeLessThanOrEqual(24);
  }
  const carriers=delivery.locator('[data-shipping-carriers]');
  await expect(carriers).toContainText('반값택배 발송 편의점:');
  const carrierBox=await carriers.boundingBox(),halfLabel=await delivery.locator('dt').nth(1).boundingBox(),halfFee=await delivery.locator('dl > div > dd:first-of-type').nth(1).boundingBox();
  expect(carrierBox!.height).toBeLessThanOrEqual(20);
  expect(carrierBox!.x).toBeGreaterThanOrEqual(halfFee!.x+halfFee!.width+8);
  expect(Math.abs(carrierBox!.y+carrierBox!.height/2-halfFee!.y-halfFee!.height/2)).toBeLessThan(1);
  const colors=await carriers.locator('[data-carrier]').evaluateAll(tags=>tags.map(tag=>getComputedStyle(tag).backgroundColor));expect(new Set(colors).size).toBe(colors.length);
  const notes=await delivery.locator('[data-shipping-notes]').boundingBox();expect(notes!.y-half!.y-half!.height).toBe(6);
  await expect(delivery.locator('[data-shipping-notes] p')).toHaveText(['50,000원 이상 무료배송','2개 이상 5% 할인']);
  await expect(delivery.getByText('혜택',{exact:true})).toHaveCount(0);
  await page.screenshot({path:info.outputPath('listing-shipping.png'),fullPage:true});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

for(const [id,labels,fees] of [
  ['delivery-normal',['일반택배'],['무료']],
  ['delivery-half',['반값택배'],['2,000원']],
] as const){
  test(`delivery text preserves eligible methods and benefits for ${id}`,async({page})=>{
    await page.goto(`/listings/${id}`);
    const delivery=page.getByRole('region',{name:'배송·혜택'});
    await expect(delivery.locator('dt')).toHaveText([...labels]);
    await expect(delivery.locator('dl > div > dd:first-of-type')).toHaveText([...fees]);
    if(id==='delivery-normal'){
      await expect(delivery).not.toContainText('GS25');
      await expect(delivery).not.toContainText('할인');
    }else await expect(delivery.locator('[data-carrier]')).toHaveText(['GS25','CU','세븐일레븐']);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  });
}

test('delivery rows and carrier tags remain inline on a narrow phone',async({page},info)=>{
  await page.setViewportSize({width:320,height:844});
  await page.goto('/listings/delivery-layout');
  const delivery=page.getByRole('region',{name:'배송·혜택'});
  await expect(delivery.locator('dt')).toHaveText(['일반택배','반값택배']);
  await page.evaluate(()=>document.fonts.ready);
  const rows=await delivery.locator('dl > div').evaluateAll(elements=>elements.map(element=>element.getBoundingClientRect().toJSON()));
  expect(rows[1].y).toBeGreaterThanOrEqual(rows[0].bottom);
  expect(rows[0].x).toBe(rows[1].x);
  const carriers=await delivery.locator('[data-shipping-carriers]').boundingBox();expect(carriers!.height).toBeLessThanOrEqual(20);expect(carriers!.x).toBeGreaterThan(rows[1].x);
  await page.goto('/listings/delivery-half');
  const tags=page.locator('[data-shipping-carriers] [data-carrier]');await expect(tags).toHaveText(['GS25','CU','세븐일레븐']);await expect(tags.last()).toBeVisible();await page.evaluate(()=>document.fonts.ready);
  const tagRows=await tags.evaluateAll(items=>items.map(item=>item.getBoundingClientRect().y));expect(new Set(tagRows).size).toBe(1);
  const tagColors=await tags.evaluateAll(items=>items.map(item=>getComputedStyle(item).backgroundColor));expect(new Set(tagColors).size).toBe(3);
  await page.getByRole('region',{name:'배송·혜택'}).screenshot({path:info.outputPath('three-carrier-tags-narrow.png')});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
