import { expect, test } from "@playwright/test";
import { login } from "./auth";

test("login options fit the viewport", async ({ page }, testInfo) => {
  await page.goto("/login");
  await expect(page.getByRole("button", { name: "카카오로 로그인", exact: true })).toBeEnabled();
  await expect(page.getByRole("button", { name: "Google로 로그인", exact: true })).toBeEnabled();
  await expect(page.getByRole("textbox", { name: "이메일", exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath("login.png") });
});

test("inactive providers are omitted and settings changes take effect on reload", async ({page},info) => {
  let google=false;
  await page.route("**/auth/v1/settings", route=>route.fulfill({json:{external:{google,kakao:true,email:true}}}));
  await page.goto("/login?next=%2Fcheckout");
  await expect(page.getByRole("button",{name:"카카오로 로그인",exact:true})).toBeEnabled();
  await expect(page.getByRole("button",{name:"Google로 로그인",exact:true})).toHaveCount(0);
  await expect(page.getByRole("textbox",{name:"이메일",exact:true})).toBeVisible();
  await page.evaluate(()=>document.fonts.ready);
  await page.screenshot({path:info.outputPath("login-active-methods.png"),fullPage:true});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  google=true;await page.reload();
  await expect(page.getByRole("button",{name:"Google로 로그인",exact:true})).toBeEnabled();
});

test("settings load failure does not offer unavailable actions and supports retry", async ({page}) => {
  let fail=true;
  await page.route("**/auth/v1/settings",route=>route.fulfill(fail?{status:503,json:{message:"failure"}}:{json:{external:{google:false,kakao:true,email:false}}}));
  await page.goto("/login");
  await expect(page.getByRole("alert",{name:"로그인 설정 오류"})).toContainText("로그인 설정 조회 실패");
  await expect(page.getByRole("button",{name:"Google로 로그인",exact:true})).toHaveCount(0);
  await expect(page.getByRole("textbox",{name:"이메일",exact:true})).toHaveCount(0);
  fail=false;await page.getByRole("button",{name:"다시 시도",exact:true}).click();
  await expect(page.getByRole("button",{name:"카카오로 로그인",exact:true})).toBeEnabled();
  await expect(page.getByRole("alert",{name:"로그인 설정 오류"})).toHaveCount(0);
  await expect(page.getByRole("textbox",{name:"이메일",exact:true})).toHaveCount(0);
});

test("malformed or fully disabled settings never guess a working provider", async ({page}) => {
  await page.route("**/auth/v1/settings",route=>route.fulfill({json:{external:{google:"false",kakao:true,email:true}}}));
  await page.goto("/login");await expect(page.getByRole("alert",{name:"로그인 설정 오류"})).toBeVisible();
  await page.route("**/auth/v1/settings",route=>route.fulfill({json:{external:{google:false,kakao:false,email:false}}}));
  await page.getByRole("button",{name:"다시 시도",exact:true}).click();
  await expect(page.getByText("이용 가능한 로그인 수단 없음",{exact:true})).toBeVisible();
  await expect(page.getByRole("button",{name:/로 로그인$/})).toHaveCount(0);
});

test("pending settings show no login action", async ({page}) => {
  let finish!:()=>void;const gate=new Promise<void>(resolve=>{finish=resolve;});
  await page.route("**/auth/v1/settings",async route=>{await gate;await route.fulfill({json:{external:{google:false,kakao:true,email:true}}});});
  await page.goto("/login");await expect(page.getByText("로그인 수단 확인 중",{exact:true})).toBeVisible();
  await expect(page.getByRole("button",{name:/로 로그인$/})).toHaveCount(0);
  finish();await expect(page.getByRole("button",{name:"카카오로 로그인",exact:true})).toBeEnabled();
});

for (const provider of ["google", "kakao"] as const) {
  test(`${provider} sends the original destination to Supabase`, async ({ page }) => {
    const next = "/orders?tab=sell";
    await page.route("http://127.0.0.1:45433/auth/v1/authorize**", (route) => route.fulfill({
      contentType: "text/html", body: "<p>OAuth provider</p>",
    }));
    await page.goto(`/login?next=${encodeURIComponent(next)}`);
    await page.getByRole("button", { name: provider === "kakao" ? "카카오로 로그인" : "Google로 로그인", exact: true }).click();
    await page.waitForURL("http://127.0.0.1:45433/auth/v1/authorize**");
    const url = new URL(page.url());
    expect(url.searchParams.get("provider")).toBe(provider);
    expect(url.searchParams.get("scope")).toBe(provider === "kakao" ? "profile_nickname profile_image" : null);
    expect(url.searchParams.has("scopes")).toBe(false);
    expect(url.searchParams.get("redirect_to")).toBe(`http://127.0.0.1:45432/login?next=${encodeURIComponent(next)}`);
  });
}

test("password login keeps the local destination without sending mail", async ({ page }) => {
  let finish!: () => void;
  const pending = new Promise<void>(resolve => { finish = resolve; });
  let mailRequests = 0;
  await page.route("**/auth/v1/otp**", route => { mailRequests++; return route.fulfill({json:{}}); });
  await page.route("**/auth/v1/token**", async route => {
    expect(new URL(route.request().url()).searchParams.get("grant_type")).toBe("password");
    expect(route.request().postDataJSON()).toMatchObject({email:"buyer@example.com",password:"correct password"});
    await pending;
    const expires = Math.floor(Date.now()/1000)+3600;
    const access_token = `${Buffer.from(JSON.stringify({alg:"HS256",typ:"JWT"})).toString("base64url")}.${Buffer.from(JSON.stringify({sub:"00000000-0000-0000-0000-000000000001",exp:expires})).toString("base64url")}.test`;
    await route.fulfill({json:{access_token,refresh_token:"test-refresh",token_type:"bearer",expires_in:3600,user:{id:"00000000-0000-0000-0000-000000000001",aud:"authenticated",role:"authenticated",email:"buyer@example.com",app_metadata:{},user_metadata:{}}}});
  });
  await page.goto("/login?next=%2Forders%3Ftab%3Dsell");
  await page.getByRole("textbox",{name:"이메일",exact:true}).fill("buyer@example.com");
  await page.getByLabel("비밀번호",{exact:true}).fill("correct password");
  await page.getByRole("button",{name:"로그인",exact:true}).click();
  await expect(page.getByRole("button",{name:"카카오로 로그인",exact:true})).toBeDisabled();
  await expect(page.getByRole("button",{name:"처리 중",exact:true})).toBeDisabled();
  finish();
  await expect(page).toHaveURL("http://127.0.0.1:45432/orders?tab=sell");
  expect(mailRequests).toBe(0);
});

for (const suffix of ["#error=access_denied&error_description=private-provider-message", "?error=access_denied&error_description=private-provider-message"]) {
  test(`OAuth failure supports retry (${suffix[0]})`, async ({ page }) => {
    await page.goto(`/login${suffix}`);
    await expect(page.getByRole("alert", { name: "로그인 오류" })).toHaveText("로그인 취소 또는 실패 · 다시 시도");
    await expect(page.getByRole("button", { name: "카카오로 로그인", exact: true })).toBeEnabled();
    expect(page.url()).not.toContain("private-provider-message");
    await expect(page.locator("body")).not.toContainText("private-provider-message");
  });
}

test("authenticated users return to their original page", async ({ page }) => {
  await login(page);
  await page.goto("/login?next=%2Forders%3Ftab%3Dsell");
  await expect(page).toHaveURL("/orders?tab=sell");
});

for (const next of ["https://example.com", "//example.com", "/\\example.com", "javascript:alert(1)", "/login", "/login/password", "/\n/example.com"]) {
  test(`unsafe or looping destination returns home (${JSON.stringify(next)})`, async ({ page }) => {
    await login(page);
    await page.goto(`/login?next=${encodeURIComponent(next)}`);
    await expect(page).toHaveURL("/");
  });
}

test("a password failure allows retry without disclosing upstream details", async ({ page }) => {
  await page.goto("/login");
  await page.route("**/auth/v1/token**", route => route.fulfill({status:400,json:{error_code:"invalid_credentials",msg:"private-details"}}));
  await page.getByRole("textbox",{name:"이메일",exact:true}).fill("buyer@example.com");
  await page.getByLabel("비밀번호",{exact:true}).fill("wrong password");
  await page.getByRole("button",{name:"로그인",exact:true}).click();
  await expect(page.getByRole("alert",{name:"이메일 로그인 오류"})).toHaveText("로그인 실패 · 이메일·비밀번호 확인");
  await expect(page.getByRole("button",{name:"Google로 로그인",exact:true})).toBeEnabled();
  await expect(page.getByRole("button",{name:"로그인",exact:true})).toBeEnabled();
  await expect(page.locator("body")).not.toContainText("private-details");
});

for (const provider of ["google", "kakao"] as const) {
test(`${provider} callback accepts a user without email and returns to the destination`, async ({ page }) => {
  const userId = "00000000-0000-0000-0000-000000000001";
  await page.route("**/auth/v1/user", (route) => route.fulfill({ json: {
    id: userId, aud: "authenticated", role: "authenticated", app_metadata: { provider }, user_metadata: {},
  } }));
  const expires = Math.floor(Date.now() / 1000) + 3600;
  const token = `${Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url")}.${Buffer.from(JSON.stringify({ sub: userId, exp: expires })).toString("base64url")}.test`;
  const hash = new URLSearchParams({ access_token: token, refresh_token: "test-refresh", expires_in: "3600", token_type: "bearer" });
  await page.goto(`/login?next=%2Forders%3Ftab%3Dsell#${hash}`);
  await expect(page).toHaveURL("/orders?tab=sell");
  const session = await page.evaluate(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find((key) => /^sb-.*-auth-token$/.test(key)) ?? "") ?? "null"));
  expect(session?.user.id).toBe(userId);
});
}
