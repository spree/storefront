import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";

// The specs read what the bootstrap configured (e.g. whether Stripe is set
// up), so load the same file the dev server boots with.
if (existsSync(".env.e2e")) process.loadEnvFile(".env.e2e");

/**
 * Playwright config for the storefront E2E suite.
 *
 * Prerequisites (run once before `pnpm run test:e2e`):
 *   pnpm run e2e:up     # boots Docker + bootstraps Spree via @spree/cli
 *
 * That seeds Spree with sample data and writes `.env.e2e` with the
 * publishable key the storefront needs.
 *
 * The `webServer` block boots `next dev` against `.env.e2e` and waits for it
 * to respond before running tests.
 */
export default defineConfig({
  testDir: "./e2e",
  // The guest checkout walks home → PDP → cart → checkout → Stripe against
  // dev-mode Next.js + dockerized Spree, which blows well past Playwright's
  // 30s default on CI runners — each retry was dying mid-flow wherever it
  // happened to be standing.
  timeout: 120_000,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: "http://localhost:3001",
    // Every spec starts as a shopper who refused optional cookies, so the
    // banner is not in the way and no vendor loads. consent.spec.ts starts
    // without a choice.
    storageState: {
      cookies: [
        {
          name: "_spree_consent",
          value: "v=1&analytics=no&marketing=no",
          domain: "localhost",
          path: "/",
          expires: -1,
          httpOnly: false,
          secure: false,
          sameSite: "Lax",
        },
      ],
      origins: [],
    },
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "chromium",
      testIgnore: "storefront-access.spec.ts",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      // Closes the store to guests, so it waits for every other spec.
      name: "storefront-access",
      testMatch: "storefront-access.spec.ts",
      dependencies: ["chromium"],
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: "./scripts/e2e/dev-with-env.sh",
    url: "http://localhost:3001/us/en",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    stdout: "pipe",
    stderr: "pipe",
  },
});
