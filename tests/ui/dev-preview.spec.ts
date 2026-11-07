import { expect, test } from "@playwright/test";

test.beforeEach(async ({page}) => {
  await page.addInitScript(() => {
    Object.defineProperty(globalThis,"__MEW_PORT_PREVIEW_BASE_PATH__",{value:"/__mew_port_preview/test/session",configurable:true});
    Object.defineProperty(navigator,"locks",{value:{request(){throw new DOMException("Access denied in sandbox","SecurityError");}},configurable:true});
  });
});

test("preview login initializes despite denied browser locks and uses the local auth gateway",async ({page}) => {
  const errors:string[]=[];page.on("pageerror",e=>errors.push(e.message));
  let requests=0;
  await page.route("**/auth/v1/token**",async route=>{
    requests++;
    expect(new URL(route.request().url()).pathname).toBe("/__dev/supabase/auth/v1/token");
    expect(new URL(route.request().url()).origin).toBe("http://127.0.0.1:45432");
    await route.fulfill({status:400,json:{error_code:"invalid_credentials",msg:"Invalid login credentials"}});
  });
  await page.goto("/login");
  await page.getByRole("textbox",{name:"이메일",exact:true}).fill("buyer@example.com");
  await page.getByLabel("비밀번호",{exact:true}).fill("wrong password");
  await page.getByRole("button",{name:"로그인",exact:true}).click();
  await expect(page.getByRole("alert",{name:"이메일 로그인 오류"})).toHaveText("로그인 실패 · 이메일·비밀번호 확인");
  expect(requests).toBe(1);expect(errors).toEqual([]);
});

test("preview MY and selling show the login entry instead of an empty screen",async ({page}) => {
  for(const [path,label] of [["/me","로그인하기"],["/sell","로그인 필요"]]){
    await page.goto(path);
    await expect(page.getByRole("link",{name:label,exact:true})).toBeVisible();
  }
});

test("uploaded photos decode through the local development gateway",async ({page},info) => {
  await page.route("**/storage/v1/object/public/contribution.jpg",route=>route.fulfill({contentType:"image/svg+xml",body:'<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="pink"/></svg>'}));
  await page.goto("/listings/contribution-listing");
  const photo=page.getByRole("img",{name:"매물 사진 1",exact:true});
  await expect(photo).toHaveAttribute("src","/__dev/supabase/storage/v1/object/public/contribution.jpg");
  await expect.poll(()=>photo.evaluate((img:HTMLImageElement)=>img.complete&&img.naturalWidth>0)).toBe(true);
  await page.screenshot({path:info.outputPath("dev-uploaded-photo.png")});
});
