import { expect, test } from "@playwright/test";
import { login } from "./auth";

test("signup validates confirmation and sends a password with the local confirmation URL", async ({page}) => {
  let requests=0;
  await page.route("**/auth/v1/signup**", async route => {
    requests++;
    expect(route.request().postDataJSON()).toMatchObject({email:"buyer@example.com",password:"new password"});
    expect(new URL(route.request().url()).searchParams.get("redirect_to")).toBe("http://127.0.0.1:45432/login?next=%2Fcheckout");
    await route.fulfill({json:{id:"test-user",aud:"authenticated",email:"buyer@example.com",identities:[]}});
  });
  await page.goto("/login?next=%2Fcheckout");
  await page.getByRole("button",{name:"회원가입",exact:true}).click();
  await page.getByRole("textbox",{name:"이메일",exact:true}).fill("buyer@example.com");
  await page.getByLabel("비밀번호",{exact:true}).fill("new password");
  await page.getByLabel("비밀번호 확인",{exact:true}).fill("wrong password");
  await page.getByRole("button",{name:"회원가입",exact:true}).click();
  await expect(page.locator("p[role=alert]")).toContainText("비밀번호 확인 불일치");
  expect(requests).toBe(0);
  await page.getByLabel("비밀번호 확인",{exact:true}).fill("new password");
  await page.getByRole("button",{name:"회원가입",exact:true}).click();
  await expect(page.getByRole("status")).toContainText("가입 확인 메일 발송");
  await expect(page.getByLabel("비밀번호",{exact:true})).toHaveValue("");
  expect(requests).toBe(1);
});

test("existing email users can request password setup on the current origin and retry failure", async ({page}) => {
  let fail=true;
  await page.route("**/auth/v1/recover**", async route => {
    expect(route.request().postDataJSON().email).toBe("buyer@example.com");
    expect(new URL(route.request().url()).searchParams.get("redirect_to")).toBe("http://127.0.0.1:45432/login/password?next=%2Fcheckout");
    await route.fulfill(fail?{status:429,json:{msg:"limit"}}:{json:{}});
  });
  await page.goto("/login?next=%2Fcheckout");
  await page.getByRole("button",{name:"비밀번호 설정·찾기",exact:true}).click();
  await expect(page.getByLabel("비밀번호",{exact:true})).toHaveCount(0);
  await page.getByRole("textbox",{name:"이메일",exact:true}).fill("buyer@example.com");
  await page.getByRole("button",{name:"재설정 메일 받기"}).click();
  await expect(page.locator("p[role=alert]")).toContainText("재설정 메일 전송 실패");
  fail=false;
  await page.getByRole("button",{name:"재설정 메일 받기"}).click();
  await expect(page).toHaveURL("http://127.0.0.1:45432/login/password?next=%2Fcheckout&sent=1");
  await expect(page.getByRole("status")).toContainText("비밀번호 재설정 메일 발송");
  await expect(page.getByLabel("재설정 링크",{exact:true})).toBeVisible();
  expect(new URL(page.url()).origin).toBe("http://127.0.0.1:45432");
});

test("password setup requires a session and never sends an unauthenticated update", async ({page}) => {
  await page.goto("/login/password");
  await expect(page.locator("p[role=alert]")).toHaveText("재설정 링크 만료 또는 인증 필요");
  await expect(page.getByLabel("새 비밀번호",{exact:true})).toHaveCount(0);
});

test("password setup preserves the recovery session until save and stays on the local origin", async ({page},info) => {
  await login(page);
  let calls=0,fail=true;
  await page.route("**/auth/v1/user", async route => {
    if(route.request().method()==="PUT") {
      calls++;
      expect(route.request().postDataJSON().password).toBe("new password");
      await route.fulfill(fail?{status:400,json:{msg:"weak password"}}:{json:{id:"00000000-0000-0000-0000-000000000001",aud:"authenticated",role:"authenticated",app_metadata:{},user_metadata:{}}});
    } else await route.fulfill({json:{id:"00000000-0000-0000-0000-000000000001",aud:"authenticated",role:"authenticated",app_metadata:{},user_metadata:{}}});
  });
  await page.goto("/login/password?next=%2Forders%3Ftab%3Dsell");
  await expect(page.getByLabel("새 비밀번호",{exact:true})).toBeVisible();
  await page.getByLabel("새 비밀번호",{exact:true}).fill("new password");
  await page.getByLabel("비밀번호 확인",{exact:true}).fill("wrong password");
  await page.getByRole("button",{name:"비밀번호 저장",exact:true}).click();
  await expect(page.locator("p[role=alert]")).toHaveText("비밀번호 확인 불일치");
  expect(calls).toBe(0);
  await page.getByLabel("비밀번호 확인",{exact:true}).fill("new password");
  await page.getByRole("button",{name:"비밀번호 저장",exact:true}).click();
  await expect(page.locator("p[role=alert]")).toContainText("비밀번호 저장 실패");
  await page.screenshot({path:info.outputPath("password-setup.png")});
  fail=false;
  await page.getByRole("button",{name:"비밀번호 저장",exact:true}).click();
  await expect(page).toHaveURL("http://127.0.0.1:45432/orders?tab=sell");
  expect(calls).toBe(2);
});

test("recovery callback displays password setup instead of redirecting away", async ({page}) => {
  const userId="00000000-0000-0000-0000-000000000001";
  const expires=Math.floor(Date.now()/1000)+3600;
  const access_token=`${Buffer.from(JSON.stringify({alg:"HS256",typ:"JWT"})).toString("base64url")}.${Buffer.from(JSON.stringify({sub:userId,exp:expires})).toString("base64url")}.test`;
  await page.route("**/auth/v1/user",route=>route.fulfill({json:{id:userId,aud:"authenticated",role:"authenticated",app_metadata:{},user_metadata:{}}}));
  const hash=new URLSearchParams({access_token,refresh_token:"test-refresh",expires_in:"3600",token_type:"bearer",type:"recovery"});
  await page.goto(`/login/password?next=%2Fcheckout#${hash}`);
  await expect(page.getByLabel("새 비밀번호",{exact:true})).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/login/password");
});

for(const callback of ["/", "/login"]) test(`recovery sent to fallback ${callback} still opens password setup`,async ({page})=>{
  const userId="00000000-0000-0000-0000-000000000001";
  const expires=Math.floor(Date.now()/1000)+3600;
  const access_token=`${Buffer.from(JSON.stringify({alg:"HS256",typ:"JWT"})).toString("base64url")}.${Buffer.from(JSON.stringify({sub:userId,exp:expires})).toString("base64url")}.test`;
  await page.route("**/auth/v1/user",route=>route.fulfill({json:{id:userId,aud:"authenticated",role:"authenticated",app_metadata:{},user_metadata:{}}}));
  const hash=new URLSearchParams({access_token,refresh_token:"test-refresh",expires_in:"3600",token_type:"bearer",type:"recovery"});
  await page.goto(`${callback}#${hash}`);
  await expect(page).toHaveURL("http://127.0.0.1:45432/login/password");
  await expect(page.getByLabel("새 비밀번호",{exact:true})).toBeVisible();
});

test("pasted recovery link ignores its production redirect, retries expiry, saves a password and permits password login",async ({page},info)=>{
  const user={id:"00000000-0000-0000-0000-000000000001",aud:"authenticated",role:"authenticated",email:"buyer@example.com",app_metadata:{},user_metadata:{}};
  const expiry=Math.floor(Date.now()/1000)+3600;
  const access_token=`${Buffer.from(JSON.stringify({alg:"HS256",typ:"JWT"})).toString("base64url")}.${Buffer.from(JSON.stringify({sub:user.id,exp:expiry})).toString("base64url")}.test`;
  const session={access_token,refresh_token:"recovery-refresh",expires_in:3600,token_type:"bearer",user};
  let verifications=0,expired=true,saves=0,logins=0;
  const token="0123456789abcdef".repeat(4);
  await page.route("**/auth/v1/verify",async route=>{
    verifications++;
    expect(route.request().method()).toBe("POST");
    expect(route.request().postDataJSON()).toMatchObject({token_hash:token,type:"recovery"});
    await route.fulfill(expired?{status:403,json:{error_code:"otp_expired",msg:"Expired"}}:{json:session});
  });
  await page.route("**/auth/v1/user",async route=>{
    if(route.request().method()==="PUT") {
      saves++;
      expect(route.request().postDataJSON().password).toBe("changed password");
    }
    await route.fulfill({json:user});
  });
  await page.route("**/auth/v1/token**",async route=>{
    logins++;
    expect(route.request().postDataJSON()).toMatchObject({email:user.email,password:"changed password"});
    await route.fulfill({json:session});
  });
  await page.goto("/login/password?next=%2Fcheckout&sent=1");
  await page.getByLabel("재설정 링크",{exact:true}).fill(`https://evil.example/auth/v1/verify?token=${token}&type=recovery`);
  await page.getByRole("button",{name:"링크 인증",exact:true}).click();
  await expect(page.locator("p[role=alert]")).toContainText("링크 주소 확인 필요");
  expect(verifications).toBe(0);
  const link=`http://127.0.0.1:45433/auth/v1/verify?token=${token}&type=recovery&redirect_to=https%3A%2F%2Foshi.market`;
  await page.getByLabel("재설정 링크",{exact:true}).fill(link);
  await page.getByRole("button",{name:"링크 인증",exact:true}).click();
  await expect(page.locator("p[role=alert]")).toContainText("만료 또는 이미 사용");
  expired=false;
  await page.getByRole("button",{name:"링크 인증",exact:true}).click();
  await expect(page.getByLabel("새 비밀번호",{exact:true})).toBeVisible();
  expect(new URL(page.url()).origin).toBe("http://127.0.0.1:45432");
  await expect(page.getByLabel("재설정 링크",{exact:true})).toHaveCount(0);
  await page.getByLabel("새 비밀번호",{exact:true}).fill("changed password");
  await page.getByLabel("비밀번호 확인",{exact:true}).fill("changed password");
  await page.screenshot({path:info.outputPath("recovered-password.png")});
  await page.getByRole("button",{name:"비밀번호 저장",exact:true}).click();
  await expect(page).toHaveURL("http://127.0.0.1:45432/checkout");
  expect(saves).toBe(1);expect(verifications).toBe(2);
  await page.evaluate(()=>localStorage.clear());
  await page.goto("/login?next=%2Forders");
  await page.getByRole("textbox",{name:"이메일",exact:true}).fill(user.email);
  await page.getByLabel("비밀번호",{exact:true}).fill("changed password");
  await page.getByRole("button",{name:"로그인",exact:true}).click();
  await expect(page).toHaveURL("http://127.0.0.1:45432/orders");
  expect(logins).toBe(1);
});
