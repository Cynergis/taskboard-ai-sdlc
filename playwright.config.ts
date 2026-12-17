import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.E2E_PORT ?? 4173);

export default defineConfig({
  testDir: "tests/browser",
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  reporter: [["list"], ["json", { outputFile: "test-results/browser.json" }]],
  use: { baseURL: `http://127.0.0.1:${port}`, trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    // A fresh, seeded database for every run.
    command: "npm run seed && npm start",
    url: `http://127.0.0.1:${port}/api/lists`,
    reuseExistingServer: false,
    env: { PORT: String(port), TASKBOARD_DB: "test-results/browser.db" },
  },
});
