import {test,expect,type Page} from '@playwright/test';
import {login} from './auth';
const owner='00000000-0000-0000-0000-000000000001';
const initial={id:'test-profile',user_id:owner,nickname:'테스트 판매자',bio:'기존 소개',profile_genres:['치이카와'],avatar_url:null,ship_fees:{normal:3800,half:2000},store_chains:[],interests:['보컬로이드']};
async function mockProfile(page:Page,{failSave=false,failLoad=false}={}){
 let profile={...initial},saveFailure=failSave,loadFailure=failLoad;
 const writes:Record<string,unknown>[]=[];
 await page.route('**/rest/v1/sellers?*',async r=>{
  if(r.request().method()==='PATCH'){
   const body=r.request().postDataJSON();writes.push(body);
   expect(new URL(r.request().url()).searchParams.get('user_id')).toBe(`eq.${owner}`);
   if(saveFailure)return r.fulfill({status:400,json:{message:'failed'}});
   profile={...profile,...body};return r.fulfill({json:profile});
  }
  if(loadFailure)return r.fulfill({status:500,json:{message:'failed'}});
  return r.fulfill({json:profile});
 });
 return {writes,retrySave:()=>{saveFailure=false;},retryLoad:()=>{loadFailure=false;}};
}
test('public seller profile shows introduction and custom genres, and edit is visible only to owner',async({page},info)=>{
 await page.goto('/sellers/test-profile');
 await expect(page.getByText('소개 첫 줄\n둘째 줄',{exact:true})).toBeVisible();
 await expect(page.getByRole('list',{name:'프로필 장르'})).toContainText('직접 입력 장르');
 await expect(page.getByRole('link',{name:'프로필 설정',exact:true})).toHaveCount(0);
 await login(page);await page.reload();
 await expect(page.getByRole('link',{name:'프로필 설정',exact:true})).toHaveAttribute('href','/me?v=profile');
 const edit=page.getByRole('link',{name:'프로필 설정',exact:true});
 const genres=page.getByRole('list',{name:'프로필 장르'});
 await expect(edit).toHaveCSS('border-top-width','0px');
 await expect(edit.locator('svg')).toBeVisible();
 const editBox=await edit.boundingBox(),genresBox=await genres.boundingBox();
 expect(editBox!.y+editBox!.height).toBeLessThanOrEqual(genresBox!.y);

 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.screenshot({path:info.outputPath('seller-profile.png'),fullPage:true});
 await page.goto('/sellers/test-seller');await expect(page.getByRole('link',{name:'프로필 설정',exact:true})).toHaveCount(0);
});
test('profile editor saves only profile fields, keeps failed draft, and persists after reload',async({page},info)=>{
 await login(page);const mock=await mockProfile(page,{failSave:true});
 await page.goto('/me?v=profile');
 await page.getByLabel('닉네임',{exact:true}).fill('수정 판매자');
 await page.getByLabel('소개 문구').fill('내 소개\n둘째 줄');
 await page.getByRole('combobox',{name:/프로필 장르/}).fill('직접 입력');
 await page.getByRole('button',{name:'추가',exact:true}).click();
 await page.getByRole('button',{name:'저장',exact:true}).click();
 await expect(page.getByRole('region',{name:'프로필 설정',exact:true}).getByRole('alert')).toContainText('프로필 저장 실패');
 await expect(page.getByLabel('소개 문구')).toHaveValue('내 소개\n둘째 줄');
 expect(mock.writes[0]).toEqual({nickname:'수정 판매자',bio:'내 소개\n둘째 줄',profile_genres:['치이카와','직접 입력'],avatar_url:null});
 mock.retrySave();await page.getByRole('button',{name:'저장',exact:true}).click();
 await expect(page).toHaveURL('/sellers/test-profile');await page.goto('/me?v=profile');await page.reload();
 await expect(page.getByLabel('닉네임',{exact:true})).toHaveValue('수정 판매자');
 await expect(page.getByRole('list',{name:'선택한 프로필 장르'})).toContainText('직접 입력');
 const region=page.getByRole('region',{name:'프로필 설정',exact:true});
 const frame=await region.boundingBox(),form=await region.locator('form').boundingBox(),heading=await region.getByRole('heading').boundingBox(),nickname=await page.getByLabel('닉네임',{exact:true}).boundingBox();
 expect(frame).not.toBeNull();expect(form).not.toBeNull();expect(heading).not.toBeNull();expect(nickname).not.toBeNull();
 expect(Math.abs(frame!.x+frame!.width/2-page.viewportSize()!.width/2)).toBeLessThan(1);
 expect(frame!.width).toBeLessThanOrEqual(576);expect(form!.width).toBe(frame!.width);
 expect(Math.abs(heading!.x-nickname!.x)).toBeLessThan(1);
 const photoCenter=await region.locator('fieldset > div').first().evaluate(el=>{
  const first=el.children[0].getBoundingClientRect(),last=el.children[1].getBoundingClientRect();return (first.left+last.right)/2;
 });
 expect(Math.abs(photoCenter-(frame!.x+frame!.width/2))).toBeLessThan(1);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.screenshot({path:info.outputPath('seller-profile-editor.png'),fullPage:true});
});
test('profile load failure offers retry without a save control',async({page})=>{
 await login(page);const mock=await mockProfile(page,{failLoad:true});await page.goto('/me?v=profile');
 await expect(page.getByRole('region',{name:'프로필 설정',exact:true}).getByRole('alert')).toContainText('프로필 조회 실패');await expect(page.getByRole('button',{name:'저장',exact:true})).toHaveCount(0);
 mock.retryLoad();await page.getByRole('button',{name:'다시 조회'}).click();await expect(page.getByLabel('닉네임',{exact:true})).toHaveValue('테스트 판매자');
});
test('genre entry rejects duplicates, requires adding pending input, and supports removal and clear bio',async({page})=>{
 await login(page);const mock=await mockProfile(page);await page.goto('/me?v=profile');
 const genre=page.getByRole('combobox',{name:/프로필 장르/});await genre.fill('치이카와');await page.getByRole('button',{name:'추가',exact:true}).click();
 await expect(page.getByRole('region',{name:'프로필 설정',exact:true}).getByRole('alert')).toHaveText('이미 추가한 장르');
 await genre.fill('추가 전 장르');await page.getByRole('button',{name:'저장',exact:true}).click();await expect(page.getByRole('region',{name:'프로필 설정',exact:true}).getByRole('alert')).toContainText('입력한 장르 추가');expect(mock.writes).toHaveLength(0);
 await genre.fill('');await page.getByRole('button',{name:'치이카와 삭제',exact:true}).click();await page.getByLabel('소개 문구').fill('');
 await page.getByRole('button',{name:'저장',exact:true}).click();await expect(page).toHaveURL('/sellers/test-profile');expect(mock.writes[0]).toMatchObject({profile_genres:[],bio:''});
});
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
test('avatar upload is a draft, reused on failed-save retry and removable',async({page})=>{
 await login(page);const mock=await mockProfile(page,{failSave:true});let uploads=0;
 await page.route('**/storage/v1/object/listing-photos/**',r=>{uploads++;expect(r.request().url()).toContain(owner);return r.fulfill({json:{Key:'test.jpg'}});});
 await page.goto('/me?v=profile');await page.getByLabel('프로필 사진 변경').setInputFiles({name:'avatar.png',mimeType:'image/png',buffer:png});
 await expect(page.getByRole('button',{name:'사진 삭제',exact:true})).toBeVisible();expect(mock.writes).toHaveLength(0);
 await page.getByRole('button',{name:'저장',exact:true}).click();await expect(page.getByRole('region',{name:'프로필 설정',exact:true}).getByRole('alert')).toContainText('프로필 저장 실패');
 mock.retrySave();await page.getByRole('button',{name:'저장',exact:true}).click();await expect(page).toHaveURL('/sellers/test-profile');expect(uploads).toBe(1);
 expect(mock.writes[1].avatar_url).toContain(`/listing-photos/${owner}/`);
 await page.goto('/me?v=profile');await page.getByRole('button',{name:'사진 삭제',exact:true}).click();await page.getByRole('button',{name:'저장',exact:true}).click();await expect(page).toHaveURL('/sellers/test-profile');expect(mock.writes[2].avatar_url).toBeNull();
});
test('failed photo upload preserves biography and prevents false avatar persistence',async({page})=>{
 await login(page);const mock=await mockProfile(page);
 await page.route('**/storage/v1/object/listing-photos/**',r=>r.fulfill({status:400,json:{message:'failed'}}));
 await page.goto('/me?v=profile');await page.getByLabel('소개 문구').fill('유지할 문구');
 await page.getByLabel('프로필 사진 변경').setInputFiles({name:'avatar.png',mimeType:'image/png',buffer:png});
 await expect(page.getByRole('region',{name:'프로필 설정',exact:true}).getByRole('alert')).toContainText('사진 업로드 실패');await expect(page.getByLabel('소개 문구')).toHaveValue('유지할 문구');
 await page.getByRole('button',{name:'저장',exact:true}).click();await expect(page).toHaveURL('/sellers/test-profile');expect(mock.writes[0]).toMatchObject({avatar_url:null,bio:'유지할 문구'});
});
