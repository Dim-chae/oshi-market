import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/ui",
  workers: 1,
  use: {
    baseURL: "http://127.0.0.1:45432",
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? {
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
    } : undefined,
  },
  projects: [
    { name: "mobile", use: { viewport: { width: 390, height: 844 } } },
    { name: "desktop", use: { viewport: { width: 1280, height: 900 } } },
  ],
  webServer: [
    { command: "node tests/ui/supabase-fixture.mjs", url: "http://127.0.0.1:45433", reuseExistingServer: false },
    {
      command: "npm run dev -- --hostname 127.0.0.1 --port 45432",
      url: "http://127.0.0.1:45432/admin", timeout: 120000, reuseExistingServer: false,
      env: { NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:45433", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "test-publishable-key", NEXT_PUBLIC_TRADE_VERIFICATION_ENABLED: process.env.NEXT_PUBLIC_TRADE_VERIFICATION_ENABLED ?? "true" },
    },
  ],
});
