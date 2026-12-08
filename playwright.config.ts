import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests run against a real Next.js server and the local dev database.
 * Prerequisites (see docs/TESTING.md):
 *   npm run dev:db                 # local MongoDB replica set
 *   npm run db:seed -- --confirm   # demo stores used by the storefront specs
 * The dev server is started automatically unless one is already running on E2E_BASE_URL.
 */
const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3000";

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: [["list"]],
  use: { baseURL, trace: "retain-on-failure", actionTimeout: 20_000, navigationTimeout: 60_000 },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: { command: "npm run dev", url: `${baseURL}/api/health`, reuseExistingServer: true, timeout: 180_000 },
});
