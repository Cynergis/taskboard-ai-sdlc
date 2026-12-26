import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.E2E_PORT ?? 4173);
// Two runs at once, such as the stop gate's and a person's, need a port and a results folder each.
const out = process.env.E2E_OUT ?? "test-results";

export default defineConfig({
  testDir: "tests/browser",
  outputDir: out,
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  reporter: [["list"], ["json", { outputFile: `${out}/browser.json` }]],
  use: { baseURL: `http://127.0.0.1:${port}`, trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    // A fresh, seeded database for every run.
    command: "npm run seed && npm start",
    url: `http://127.0.0.1:${port}/api/lists`,
    reuseExistingServer: false,
    env: { PORT: String(port), TASKBOARD_DB: `${out}/browser.db` },
  },
});
