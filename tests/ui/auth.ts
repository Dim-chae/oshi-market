import type { Page } from "@playwright/test";

export async function login(page: Page) {
  await page.addInitScript(() => {
    const expiry = Math.floor(Date.now() / 1000) + 3600;
    const token = `${btoa(JSON.stringify({ alg: "HS256", typ: "JWT" }))}.${btoa(JSON.stringify({ sub: "00000000-0000-0000-0000-000000000001", exp: expiry }))}.test`;
    localStorage.setItem("sb-127-auth-token", JSON.stringify({
      access_token: token, refresh_token: "test-refresh", token_type: "bearer", expires_at: expiry,
      user: { id: "00000000-0000-0000-0000-000000000001", aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {} },
    }));
  });
}
