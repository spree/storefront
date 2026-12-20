import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseEnv } from "node:util";
import { defineConfig, devices } from "@playwright/test";

// The bootstrap (`pnpm e2e:up` from the storefront repository) writes the
// backend's URL and publishable key to .env.e2e beside this file. Load it here
// rather than in a wrapper script: the dev server below inherits it, and the
// specs read what the bootstrap configured (e.g. whether Stripe is set up).
// Without it the dev server would fall back to .env.local and the specs would
// place orders on whatever backend that names, so a missing file is an error.
// Its values win over the shell's (process.loadEnvFile would keep the shell's),
// so an exported SPREE_API_URL cannot point the run at another backend.
const envFile = join(__dirname, ".env.e2e");
if (!existsSync(envFile)) {
  throw new Error(
    `${envFile} not found. Run \`pnpm e2e:up\` from the storefront repository first.`,
  );
}
Object.assign(process.env, parseEnv(readFileSync(envFile, "utf8")));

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
 * to respond before running tests. Set PLAYWRIGHT_WEB_SERVER_COMMAND to run
 * another server instead; CI sets it to `pnpm start` to test a production
 * build of the generated app.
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
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: process.env.PLAYWRIGHT_WEB_SERVER_COMMAND || "pnpm run dev",
    url: "http://localhost:3001/us/en",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    stdout: "pipe",
    stderr: "pipe",
  },
});
