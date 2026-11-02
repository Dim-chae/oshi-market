import { expect, test } from '@playwright/test';

const searchLabel='장르명·캐릭터명·상품명으로 매물 검색';

test('search keeps accessible names without redundant helper text and supports search and history',async({page},info)=>{
 await page.goto('/search');
 const form=page.getByRole('search',{name:'매물 검색',exact:true});
 const input=form.getByRole('searchbox',{name:searchLabel});
 await expect(input).toHaveAttribute('placeholder','장르명·캐릭터명·상품명 검색');
 await expect(page.getByText(searchLabel,{exact:true})).toHaveCount(0);
 await expect(input).toHaveAccessibleName(searchLabel);
 await expect(form.getByRole('button',{name:'검색',exact:true})).toBeVisible();
 await input.fill('테스트 인형');await input.press('Tab');
 await expect(form.getByRole('button',{name:'검색',exact:true})).toBeFocused();
 await page.screenshot({path:info.outputPath('search-field.png'),fullPage:true});
 await form.getByRole('button',{name:'검색',exact:true}).click();
 await expect(page).toHaveURL(/\/search\?q=/);
 expect(new URL(page.url()).searchParams.get('q')).toBe('테스트 인형');
 await expect(page.getByRole('search',{name:'매물 검색',exact:true}).getByRole('searchbox')).toHaveValue('테스트 인형');
 await page.goto('/search');
 await expect(page.getByRole('link',{name:'테스트 인형',exact:true})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('desktop header search stays usable at tablet and wide widths',async({page},info)=>{
 test.skip(info.project.name!=='desktop','Desktop header only');
 for(const width of [768,1280]){
  await page.setViewportSize({width,height:900});await page.goto('/');
  const form=page.getByRole('search',{name:'사이트 검색',exact:true});
  const input=form.getByRole('searchbox',{name:searchLabel});
  await expect(input).toBeVisible();
  await expect(input).toHaveAttribute('placeholder','장르명·캐릭터명·상품명 검색');
  expect(await input.evaluate(el=>{
   const style=getComputedStyle(el),canvas=document.createElement('canvas');
   const context=canvas.getContext('2d')!;context.font=style.font;
   return el.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight)>=context.measureText((el as HTMLInputElement).placeholder).width;
  })).toBe(true);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.screenshot({path:info.outputPath(`header-search-${width}.png`)});
 }
 const form=page.getByRole('search',{name:'사이트 검색',exact:true});
 await form.getByRole('searchbox').fill('직접 검색');await form.getByRole('searchbox').press('Enter');
 await expect(page).toHaveURL(/\/search\?q=/);
 expect(new URL(page.url()).searchParams.get('q')).toBe('직접 검색');
});

test('recent search navigation replaces an unsent draft with the actual query',async({page})=>{
 await page.addInitScript(()=>localStorage.setItem('oshi-searches',JSON.stringify(['기록한 검색'])));
 await page.goto('/search');
 const input=page.getByRole('search',{name:'매물 검색',exact:true}).getByRole('searchbox');
 await input.fill('아직 제출하지 않은 검색');
 await page.getByRole('link',{name:'기록한 검색',exact:true}).click();
 await expect(page).toHaveURL(/q=/);
 expect(new URL(page.url()).searchParams.get('q')).toBe('기록한 검색');
 await expect(input).toHaveValue('기록한 검색');
});
