import { defineConfig } from "@playwright/test";

/**
 * Browser tests run against a real Next.js server and the in-memory adapter.
 *
 *   npm run test:e2e
 *
 * Uses the locally installed Google Chrome (`channel: "chrome"`) so no browser
 * download is required. Point E2E_BASE_URL at another origin if needed.
 */
export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 90_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3100",
    channel: "chrome",
    headless: true,
    trace: "retain-on-failure",
  },
  webServer: {
    command: "npm run dev -- -p 3100",
    url: "http://localhost:3100",
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
