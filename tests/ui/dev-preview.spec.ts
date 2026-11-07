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

test("preview recovery sends the virtual dev origin instead of the Mew host",async ({page})=>{
  await page.addInitScript(()=>{(globalThis as typeof globalThis & {__mewBrowserVirtualUrl:string}).__mewBrowserVirtualUrl="http://localhost:3001/login";});
  await page.route("**/__mew_port_preview/test/session/**",async route=>{
    const url=new URL(route.request().url());
    url.pathname=url.pathname.replace("/__mew_port_preview/test/session", "");
    await route.fulfill({response:await route.fetch({url:url.href})});
  });
  await page.addInitScript(()=>{
    Object.defineProperty(document,"URL",{get(){const url=new URL(location.href);url.pathname=url.pathname.replace("/__mew_port_preview/test/session", "");return url.href;}});
  });
  const user={id:"00000000-0000-0000-0000-000000000001",aud:"authenticated",role:"authenticated",app_metadata:{},user_metadata:{}};
  const exp=Math.floor(Date.now()/1000)+3600;
  const access_token=`${Buffer.from(JSON.stringify({alg:"HS256",typ:"JWT"})).toString("base64url")}.${Buffer.from(JSON.stringify({sub:user.id,exp})).toString("base64url")}.test`;
  await page.route("**/auth/v1/verify",route=>route.fulfill({json:{access_token,refresh_token:"recovery-refresh",expires_in:3600,token_type:"bearer",user}}));
  let saved=0;
  await page.route("**/auth/v1/user",async route=>{
    if(route.request().method()==="PUT"){saved++;expect(route.request().postDataJSON().password).toBe("changed password");}
    await route.fulfill({json:user});
  });
  let requests=0;
  await page.route("**/auth/v1/recover**",async route=>{
    requests++;
    expect(new URL(route.request().url()).pathname).toBe("/__dev/supabase/auth/v1/recover");
    expect(new URL(route.request().url()).searchParams.get("redirect_to")).toBe("http://localhost:3001/login/password?next=%2Fcheckout");
    await route.fulfill({json:{}});
  });
  await page.goto("/login?next=%2Fcheckout");
  await page.getByRole("button",{name:"비밀번호 설정·찾기",exact:true}).click();
  await page.getByRole("textbox",{name:"이메일",exact:true}).fill("buyer@example.com");
  await page.getByRole("button",{name:"재설정 메일 받기",exact:true}).click();
  await expect(page.getByLabel("재설정 링크",{exact:true})).toBeVisible();
  expect(requests).toBe(1);
  await page.getByLabel("재설정 링크",{exact:true}).fill("http://127.0.0.1:45433/auth/v1/verify?token="+"0123456789abcdef".repeat(4)+"&type=recovery&redirect_to=https%3A%2F%2Foshi.market");
  await page.getByRole("button",{name:"링크 인증",exact:true}).click();
  await expect(page.getByLabel("새 비밀번호",{exact:true})).toBeVisible();
  await page.getByLabel("새 비밀번호",{exact:true}).fill("changed password");
  await page.getByLabel("비밀번호 확인",{exact:true}).fill("changed password");
  await page.getByRole("button",{name:"비밀번호 저장",exact:true}).click();
  await expect(page).toHaveURL("http://127.0.0.1:45432/__mew_port_preview/test/session/checkout");
  expect(saved).toBe(1);
});
