import { defineConfig } from "@playwright/test";

// Tests of the website in a real browser: pnpm --filter bangla-kit --filter bangla-kit-banglish build && pnpm e2e
export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: "list",
  use: { viewport: { width: 1180, height: 900 } },
});
