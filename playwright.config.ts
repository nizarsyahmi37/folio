import { defineConfig, devices } from "@playwright/test";

// Smoke tests in a real browser, with axe accessibility checks:
//
//   npm run build && npm run test:e2e
//
// They run against `next start`, the build users get. Set E2E_BASE_URL to
// test a site that is already running somewhere instead.
const port = Number(process.env.E2E_PORT ?? 3100);
const baseURL = process.env.E2E_BASE_URL ?? `http://localhost:${port}`;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: {
    baseURL,
    trace: "retain-on-failure",
    // Folio's own setting is "no motion"; test what most readers get.
    reducedMotion: "no-preference",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: `npx next start -p ${port}`,
        url: `${baseURL}/docs`,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
      },
});
